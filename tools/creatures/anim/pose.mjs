/**
 * Clips built from hand-authored keyframes rather than a footfall cycle.
 *
 * Sitting and lying down have no gait to synthesise -- there is no stride, no
 * duty factor, no phase offset, just a body that goes from one shape to another.
 * So they are written as a handful of key poses and interpolated.
 *
 * A pose is deliberately a SMALL VOCABULARY of body-frame scalars, not joint
 * rotations: a rig map gives the same handles on any quadruped, and a spec
 * written in `{ spine: { pitch } }` works on a fox and a stag while one written
 * in quaternions for `bone_14` works on neither. The feet still go through IK,
 * which is what keeps a sitting animal's front paws on the ground instead of
 * hovering wherever the hip rotation left them.
 *
 * Handles, all optional, all relative so they carry across body sizes:
 *   root   lift, fore, lat    fractions of height / wheelbase
 *          pitch, yaw, roll   radians, the whole body turned about its hips
 *   spine  pitch, yaw, roll   radians, spread along the chain
 *   head   pitch, yaw, roll   radians, spread along the neck
 *   tail   pitch, yaw, curl   radians, spread along the tail
 *   wings  spread, sweep      radians, mirrored across the pair
 *          left, right        { spread, sweep, tuck } for one wing, added to the pair's
 *          tuck               radians, turned about forward AFTER the sweep: rolls a
 *                             wing swept back flat against the flank, which
 *                             spread cannot, being applied before it
 *          shape              { <name>: share }, the shares summing to 1: a mix of
 *                             the map's wing shapes (wing.mjs), under the three above
 *   arms   pitch, spread      radians, mirrored across the pair
 *          left, right, both  per-arm handles for a jointed arm, see arm.mjs;
 *                             `both` is added to each side
 *   legs   <legId>: { fore, lat, lift, pitch }  foot target offset, paw tilt
 *          twist              radians, the whole leg turned about its hip-to-foot
 *                             line: the foot stays put, the knee and paw swing round
 *          under              0..1, unscaled: slides the base the offsets are
 *                             measured from, fore-aft, from the rest foot to
 *                             under the leg's top joint. A fold-down places the
 *                             foot against the shoulder; a mesh standing
 *                             mid-stride would otherwise fold each leg differently
 *          ground             0..1, unscaled: lowers that base to the rig's ground.
 *                             A no-op where the foot joint is a hoof; a hare's
 *                             hind foot joint is its ankle, 16cm up
 *   joints <JointName>: { pitch, yaw, roll }  for a rig's own extras (a jaw, a
 *                             crest) no group covers, see turnJoints in gait.mjs
 *
 * By default the body comes to rest at every key, which suits a held pose and makes a
 * fall look posed. `flow: true` runs the motion through the keys instead, stopping a
 * handle only where it turns back. A key then sets ONLY the handles it names (without
 * `flow` an omitted handle reads zero), so the head and tail can trail the body on keys
 * of their own; a handle holds its last value to the end. A key marked `hit: true` is an
 * impact: its handles reach it still speeding up, and leave it from rest.
 *
 * `crouch` drops the body by a fraction of height on every key, as a gait's
 * does, so a pose clip stands at the same height as the idle it cuts from.
 *
 * `unweighted: [legId, ...]` names feet that are not carrying the animal, which
 * is what a dig needs: the forepaws work at ground level without standing on it.
 *
 * `scale: { <group>: <number> }` dials one group of handles down (or up) for one
 * body, defaulting to 1 so a spec that omits it is unchanged. A shared spec is
 * relative, so it mostly carries across animals -- but only mostly, and where it
 * does not the mismatch is confined to a group. Foot offsets go by `wheelbase`,
 * right for a gait but too far for a fold-down on a long body: a hare does not
 * stretch its forepaws twice as far ahead as a fox just because its body is
 * twice as long, it stretches them as far as its legs go. Tail angles are the
 * same story the other way -- the fox's sit sweeps its tail 2 radians, which a
 * hare's short thick tail turns inside out at the base.
 */

import { add, cross, dot, len, loadSkeleton, norm, qAxisAngle, qBetween, qConj, qMul, qRotate, scale, sub } from './skeleton.mjs'
import { armsOf, bend, contactOf, limbSetup, namedJoints, pairsOf, poser, seed, solveLimb, turnJoints } from './gait.mjs'
import { ARM_HANDLES, poseArm } from './arm.mjs'
import { easeAt, flowAt } from './curve.mjs'
import { shapedWings, shapeWings } from './wing.mjs'

/** `sample(t, handle, pick)`: one handle's value at `t`, its knots worked out once from the keys (`pick` reads a pose, undefined where the key does not name it). */
function sampler(keys, flow) {
  const made = new Map()
  return (t, handle, pick) => {
    if (!made.has(handle)) {
      made.set(handle, keys.flatMap((k, i) => {
        const v = pick(k.pose) ?? (flow && i > 0 ? undefined : 0)
        return v === undefined ? [] : [{ t: k.t, v, hit: k.hit === true }]
      }))
    }
    return (flow ? flowAt : easeAt)(made.get(handle), t)
  }
}

/** The most one joint of a limp chain bends to bring its bone to the ground, and the most a head, a tail tip or a joint of a body awake does. */
const LAY_MAX = 0.8
const TIP_MAX = 2.4

/** Lets a chain down onto the ground, `weight` of the way: base to tip, each joint tips its bone up or down until the next joint is at its height, and the last one is laid level along the bone before it. With `yaw` (a body awake) the chain curls that far round from the way the body points, spread along it, its back uppermost. */
function lay(pose, { chain, ahead, side, base, out }, heights, weight, yaw = null) {
  if (!weight) return
  const straight = qRotate(pose.rotation(base), out)
  chain.forEach((j, k) => {
    const from = pose.pos(j)
    const bone = norm(qRotate(pose.rotation(j), ahead[k]))
    const last = k === chain.length - 1
    const heading = yaw !== null ? qRotate(qAxisAngle([0, 1, 0], (yaw * (k + 1)) / chain.length), straight) : last ? sub(from, pose.pos(chain[k - 1])) : bone
    const flat = Math.hypot(heading[0], heading[2])
    if (flat < 1e-6) return
    const rise = last ? 0 : Math.max(-1, Math.min(1, (heights[k + 1] - from[1]) / len(ahead[k])))
    const run = Math.sqrt(1 - rise * rise) / flat
    const [x, y, z, w] = qBetween(bone, [heading[0] * run, rise, heading[2] * run])
    const turn = 2 * Math.acos(Math.min(1, w))
    if (turn > 1e-6) pose.rotateWorld(j, qAxisAngle(norm([x, y, z]), Math.min(turn, last || yaw !== null ? TIP_MAX : LAY_MAX) * weight))
    if (yaw === null) return
    const along = norm(qRotate(pose.rotation(j), ahead[k]))
    const left = qRotate(pose.rotation(j), side[k])
    const level = cross([0, 1, 0], along)
    pose.rotateWorld(j, qAxisAngle(along, Math.atan2(dot(cross(left, level), along), dot(left, level)) * weight))
  })
}

/** What `lay` needs of a chain, read off the rest pose, each vector in its joint's own space: `ahead` its bone, `side` the left of the way it points, `out` that way itself in the joint the chain hangs from. `tip` is the last joint's bone in the world. */
function layable(skel, chain, tip, lat, sign) {
  const rest = poser(skel)
  const own = (j, v) => qRotate(qConj(rest.rotation(j)), v)
  return {
    chain,
    ahead: chain.map((j, k) => own(j, k === chain.length - 1 ? tip : sub(skel.pos(chain[k + 1]), skel.pos(j)))),
    base: skel.parent.get(chain[0]),
    out: own(skel.parent.get(chain[0]), tip),
    side: chain.map((j) => own(j, scale(lat, sign))),
  }
}

/** `nudge` is what fit.mjs lays over the spec, an entry a frame: `lift` and `legs[id]` in world units, `tilt` in radians the body leans about forward and then sideways, `limp` 0..1 how far the wings have gone slack into their `fold` shape, `drape` how far the neck and tail lie along the ground (`weight`, 0..1) and at what height each of their joints does (`head`, `tail`), `awake` if they curl by their `yaw` and stay back uppermost. */
export function poseClip(rigFile, map, rawSpec, nudge = null) {
  const spec = { samples: 30, crouch: 0, ...rawSpec }
  if (!Array.isArray(spec.keys) || spec.keys.length < 2) {
    throw new Error('a pose clip needs at least two keys')
  }
  const keys = spec.keys.map((k) => ({ ...k, pose: k.pose ?? {} }))
  for (let i = 1; i < keys.length; i++) {
    if (!(keys[i].t > keys[i - 1].t)) throw new Error(`pose keys must ascend in time, got ${keys[i - 1].t} then ${keys[i].t}`)
  }
  const duration = spec.duration ?? keys[keys.length - 1].t

  const skel = loadSkeleton(rigFile)
  const byName = new Map(skel.joints.map((j) => [skel.name(j), j]))
  const named = (names) => (names ?? []).map((n) => byName.get(n)).filter((j) => j !== undefined)
  const { forward: fwd, lateral: lat } = map.frame
  const up = [0, 1, 0]

  // A sit folds a hind leg further than any gait does, so a pose spec may widen
  // the IK's joint limits: `limits: { fold, straighten, hipLimit }` in radians.
  const limits = spec.limits ?? {}
  const legs = map.legs.map((l) => limbSetup(skel, l, byName))
  const spine = named(map.spine)
  const head = named(map.head)
  const tail = named(map.tail)
  const neckLay = nudge && layable(skel, head, fwd, lat, 1)
  const tailLay = nudge && layable(skel, tail, scale(fwd, -1), lat, -1)
  const wings = pairsOf(map, 'wings', named)
  const shaped = shapedWings(map, byName)
  const flow = spec.flow ?? false
  if (!flow && keys.some((k) => k.hit)) throw new Error('a `hit` key needs the spec\'s `flow: true`')
  if (shaped.length && (flow ? keys.slice(0, 1) : keys).some((k) => !k.pose.wings?.shape)) throw new Error(`this rig's wings carry shapes, so ${flow ? 'the first' : 'every'} key must name a wings.shape`)
  const shapeNames = [...new Set(keys.flatMap((k) => Object.keys(k.pose.wings?.shape ?? {})))]
  const arms = armsOf(map, skel, byName, named)
  const extras = [...new Set(keys.flatMap((k) => Object.keys(k.pose.joints ?? {})))]
  const driven = [...namedJoints(byName, extras), ...spine, ...head, ...tail, ...legs.flatMap((l) => l.chain),
    ...wings.flatMap((w) => w.chain), ...shaped.flatMap((w) => w.joints), ...arms.plain.flatMap((a) => a.chain),
    ...arms.jointed.flatMap((a) => a.chain)]
  // The whole body turns about the hips, not about the root joint: Tripo puts a
  // human's root on the ground between the feet, and a lie-down pivoted there
  // would swing the torso through the floor.
  const pivot = scale(legs.reduce((s, l) => add(s, skel.pos(l.hip)), [0, 0, 0]), 1 / Math.max(1, legs.length))

  const scaleOf = spec.scale ?? {}
  const sample = sampler(keys, flow)
  const at = (t, group, field) => sample(t, `${group}.${field}`, (p) => p[group]?.[field]) * (scaleOf[group] ?? 1)
  const legRaw = (t, id, field) => sample(t, `legs.${id}.${field}`, (p) => p.legs?.[id]?.[field])
  const legAt = (t, id, field) => legRaw(t, id, field) * (scaleOf.legs ?? 1)
  const jointAt = (t, name, field) => sample(t, `joints.${name}.${field}`, (p) => p.joints?.[name]?.[field]) * (scaleOf.joints ?? 1)
  const armAt = (t, which, field) => sample(t, `arms.${which}.${field}`, (p) => p.arms?.[which]?.[field]) * (scaleOf.arms ?? 1)
  const wingAt = (t, side, field) => {
    const which = side > 0 ? 'left' : 'right'
    return at(t, 'wings', field) + sample(t, `wings.${which}.${field}`, (p) => p.wings?.[which]?.[field]) * (scaleOf.wings ?? 1)
  }
  /** The wing shapes' shares at `t`, `slack` of the way to folded. Flowing, each share runs its own curve, so they are brought back to a sum of 1. */
  const sharesAt = (t, slack) => {
    const shares = Object.fromEntries(shapeNames.map((name) => [name, sample(t, `shape.${name}`, (p) => (p.wings?.shape ? p.wings.shape[name] ?? 0 : undefined))]))
    const total = flow ? Object.values(shares).reduce((sum, s) => sum + s, 0) : 1
    for (const name of shapeNames) shares[name] *= (1 - slack) / total
    if (slack) shares.fold = (shares.fold ?? 0) + slack
    return shares
  }
  // Feet this clip declares are not carrying the animal. A digging forepaw rakes
  // backwards through the dirt at its own rest height, so by geometry it is
  // planted -- but it bears no weight, and scoring it as stance reports the
  // intended stroke as skating. The hind feet still have to hold still.
  const unweighted = new Set(spec.unweighted ?? [])

  const n = spec.samples
  const times = []
  const tracks = new Map()
  const frames = []
  const rootTranslations = []
  let root = null

  for (let i = 0; i <= n; i++) {
    const t = (i / n) * duration
    times.push(t)
    const pose = poser(skel)
    if (root === null) root = pose.roots[0]
    // The root is a track like any other once a key turns it, so every frame
    // has to carry it, including the ones where the turn is zero.
    seed(pose, [root, ...driven])
    const slack = nudge ? nudge.limp[i] : 0
    if (shaped.length) shapeWings(pose, shaped, sharesAt(t, slack))
    const turns = {}
    for (const name of extras) turns[name] = { pitch: jointAt(t, name, 'pitch'), yaw: jointAt(t, name, 'yaw'), roll: jointAt(t, name, 'roll') }
    turnJoints(pose, byName, map.frame, turns)

    let offset = add(add(
      scale(up, (at(t, 'root', 'lift') - spec.crouch) * map.height + (nudge ? nudge.lift[i] : 0)),
      scale(fwd, at(t, 'root', 'fore') * map.wheelbase)),
      scale(lat, at(t, 'root', 'lat') * map.wheelbase))
    // Turning the root joint turns everything about the root's own origin, so
    // the offset also carries the hips back to where they were.
    let turn = qMul(qMul(
      qAxisAngle(fwd, at(t, 'root', 'roll')),
      qAxisAngle(up, at(t, 'root', 'yaw'))),
      qAxisAngle(lat, at(t, 'root', 'pitch')))
    if (nudge) turn = qMul(qMul(qAxisAngle(fwd, nudge.tilt[i][0]), qAxisAngle(lat, nudge.tilt[i][1])), turn)
    if (turn[3] < 1) {
      pose.rotateWorld(root, turn)
      const arm = sub(pivot, pose.pos(root))
      offset = add(offset, sub(arm, qRotate(turn, arm)))
    }
    pose.setOffset(offset)

    bend(pose, spine, lat, at(t, 'spine', 'pitch'))
    bend(pose, spine, up, at(t, 'spine', 'yaw'))
    bend(pose, spine, fwd, at(t, 'spine', 'roll'))
    bend(pose, head, lat, at(t, 'head', 'pitch'))
    bend(pose, head, up, at(t, 'head', 'yaw'))
    bend(pose, head, fwd, at(t, 'head', 'roll'))
    bend(pose, tail, lat, at(t, 'tail', 'pitch') + at(t, 'tail', 'curl'))
    bend(pose, tail, up, at(t, 'tail', 'yaw'))
    if (nudge) {
      lay(pose, neckLay, nudge.drape.head, nudge.drape.weight[i], nudge.drape.awake ? at(t, 'head', 'yaw') : null)
      lay(pose, tailLay, nudge.drape.tail, nudge.drape.weight[i], nudge.drape.awake ? at(t, 'tail', 'yaw') : null)
    }
    // Mirrored pairs: one number opens or sweeps both, the map's `side` negating
    // whichever has to turn the other way. See `pairsOf` in gait.mjs.
    for (const w of wings) {
      bend(pose, w.chain, fwd, wingAt(t, w.side, 'spread') * w.side * (1 - slack))
      bend(pose, w.chain, up, wingAt(t, w.side, 'sweep') * w.side * (1 - slack))
      bend(pose, w.chain, fwd, wingAt(t, w.side, 'tuck') * w.side * (1 - slack))
    }
    for (const a of arms.plain) {
      bend(pose, a.chain, lat, at(t, 'arms', 'pitch'))
      bend(pose, a.chain, fwd, at(t, 'arms', 'spread') * a.side)
    }
    for (const a of arms.jointed) {
      const which = a.side > 0 ? 'left' : 'right'
      const h = {}
      for (const f of ARM_HANDLES) h[f] = armAt(t, 'both', f) + armAt(t, which, f)
      poseArm(pose, a, h, map.frame)
    }

    const feet = []
    for (const leg of legs) {
      const under = legRaw(t, leg.id, 'under')
      const drop = legRaw(t, leg.id, 'ground') * (map.ground - leg.restFoot[1])
      const base = add(add(leg.restFoot, scale(fwd, under * dot(sub(skel.pos(leg.hip), leg.restFoot), fwd))), scale(up, drop))
      const target = add(add(add(base,
        scale(fwd, legAt(t, leg.id, 'fore') * map.wheelbase)),
        scale(lat, legAt(t, leg.id, 'lat') * map.wheelbase)),
        scale(up, legAt(t, leg.id, 'lift') * map.height + (nudge ? nudge.legs[leg.id][i] : 0)))
      solveLimb(pose, leg, target, { ...limits, pitch: legAt(t, leg.id, 'pitch'), pitchAxis: lat })
      const twist = legAt(t, leg.id, 'twist')
      if (twist) pose.rotateWorld(leg.chain[0], qAxisAngle(sub(pose.pos(leg.foot), pose.pos(leg.chain[0])), twist))
      // A pose clip has no swing, so every foot is load-bearing unless the spec
      // deliberately lifted it. Measured against the leg's OWN rest foot, lowered
      // only by the spec's `ground`, not a single ground plane: `map.ground` is
      // the lowest joint in the rig, while a foot joint sits wherever the rigger
      // put it -- the hare's hind pair are ankles 16cm up -- so against one plane
      // a leg reads permanently airborne and drops out of the slide check.
      const planted = !unweighted.has(leg.id) && target[1] - leg.restFoot[1] - drop < 1e-4
      feet.push({ id: leg.id, target, planted, actual: pose.pos(leg.foot), contact: contactOf(pose, leg), floor: leg.restContact[1] + drop })
    }

    for (const [j, q] of pose.posed()) {
      if (!tracks.has(j)) tracks.set(j, [])
      tracks.get(j).push(...q)
    }
    rootTranslations.push(...pose.localTranslation(root))
    frames.push({ u: i / n, t, bob: 0, sway: 0, feet })
  }

  for (const [j, q] of tracks) {
    if (q.length !== (n + 1) * 4) throw new Error(`joint ${skel.name(j)} got ${q.length / 4} of ${n + 1} samples`)
  }

  // `diagnose` measures against a ground that slides backward, which a pose clip
  // has none of. Zero stride zeroes that speed, and stance slide then reports
  // plain drift of a foot that was supposed to stay put.
  return {
    skel, map, frames, times, tracks, root, rootTranslations, legs,
    stride: 0, stepHeight: 0,
    spec: { ...spec, duration, duty: 1, stride: 0 },
  }
}
