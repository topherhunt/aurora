/**
 * Lays a pose clip onto one creature's own body. A fall is written on one body; on another the belly is thicker, so the same handles sink the chest into the floor or leave it lying on air.
 * A spec with `fit: { limp: [from, to] }` is solved, measured against this creature's skin and corrected:
 *
 *   the root rises wherever the torso would go under the ground, and each leg's foot target likewise for its own skin;
 *   over `limp` (seconds) the body comes down and tips over until the torso lies steady on its `restHeight`, so a few stray vertices pass under the ground instead of propping it up;
 *   over the same time the neck and the tail sink until each bone lies along the ground, its skin's thickness over it;
 *   and the wings go slack into their `fold` shape.
 *
 * A body that lies down of its own accord sets `awake: true`, which leaves the lean and the wings to the spec, keeps the neck and tail from rolling over, and gives `limp` two more times between which it gets up again.
 *
 * The torso is the skin of the map's `spine` joints. Wings may pass under the ground.
 */

import { readAccessor, readGlb } from '../apply-rig-edit.mjs'
import { poseClip } from './pose.mjs'
import { compose, cross, len, mul, qAxisAngle, qMul, qRotate, sub, xform } from './skeleton.mjs'

/** The share of its torso's surface a body lying down may sink under the ground. */
export const REST_SHARE = 0.05
/** Least drop of the torso's middle, in heights a radian, that tips a limp body further over. */
const TOPPLE = 0.05
const PASSES = 4

const ramp = (t, [from, to]) => {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)))
  return u * u * (3 - 2 * u)
}

/** The largest value within `r` frames, then a blur of the same width: never much under a peak, and no step. */
function envelope(v, r) {
  const at = (a, i) => a[Math.min(a.length - 1, Math.max(0, i))]
  const peak = v.map((_, i) => { let m = v[i]; for (let k = -r; k <= r; k++) m = Math.max(m, at(v, i + k)); return m })
  return peak.map((_, i) => {
    let sum = 0, w = 0
    for (let k = -2 * r; k <= 2 * r; k++) { const g = Math.exp(-(k * k) / (r * r)); sum += g * at(peak, i + k); w += g }
    return sum / w
  })
}

/** The mesh and its weights: `owner` is each vertex's heaviest joint, `area` its share of the surface. */
export function readSkin(file) {
  const { json, bin } = readGlb(file)
  const { joints: slots, inverseBindMatrices } = json.skins[0]
  const { attributes, indices } = json.meshes[0].primitives[0]
  const rest = readAccessor(json, bin, attributes.POSITION)
  const joints = readAccessor(json, bin, attributes.JOINTS_0)
  const weights = readAccessor(json, bin, attributes.WEIGHTS_0)
  if (!(weights instanceof Float32Array)) throw new Error(`${file}: weights are not floats`)
  const raw = readAccessor(json, bin, inverseBindMatrices)
  const ibm = slots.map((_, k) => [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14].map((c) => raw[k * 16 + c]))
  const count = rest.length / 3
  const owner = Array.from({ length: count }, (_, i) => {
    let best = 0
    for (let k = 1; k < 4; k++) if (weights[i * 4 + k] > weights[i * 4 + best]) best = k
    return slots[joints[i * 4 + best]]
  })
  const faces = readAccessor(json, bin, indices)
  const area = new Float64Array(count)
  const p = (v) => [rest[v * 3], rest[v * 3 + 1], rest[v * 3 + 2]]
  for (let f = 0; f < faces.length; f += 3) {
    const tri = [faces[f], faces[f + 1], faces[f + 2]]
    const a = len(cross(sub(p(tri[1]), p(tri[0])), sub(p(tri[2]), p(tri[0])))) / 6
    for (const v of tri) area[v] += a
  }
  return { rest, joints, weights, ibm, slots, owner, area }
}

/** Every vertex's world place in frame `i` of a solved clip. */
export function skinAt({ skel, tracks, root, rootTranslations }, skin, i) {
  const worlds = new Map()
  const visit = (j, parent) => {
    const q = tracks.get(j)
    const local = skel.restLocal(j).slice()
    const m = q ? compose(local.slice(9), q.slice(i * 4, i * 4 + 4), [1, 1, 1]) : local
    if (j === root) for (let k = 0; k < 3; k++) m[9 + k] = rootTranslations[i * 3 + k]
    const world = parent ? mul(parent, m) : m
    worlds.set(j, world)
    for (const c of skel.childrenOf(j)) visit(c, world)
  }
  for (const j of skel.joints) {
    const p = skel.parent.get(j)
    if (!skel.isJoint.has(p)) visit(j, p === undefined ? null : skel.world(p))
  }
  const bones = skin.slots.map((j, k) => mul(worlds.get(j), skin.ibm[k]))
  const out = new Float32Array(skin.rest.length)
  for (let v = 0; v < skin.owner.length; v++) {
    const p = [skin.rest[v * 3], skin.rest[v * 3 + 1], skin.rest[v * 3 + 2]]
    for (let k = 0; k < 4; k++) {
      const w = skin.weights[v * 4 + k]
      if (!w) continue
      const q = xform(bones[skin.joints[v * 4 + k]], p)
      for (let c = 0; c < 3; c++) out[v * 3 + c] += w * q[c]
    }
  }
  return out
}

/** The vertices whose heaviest joint is one of `names` or below it. */
function skinOf(skel, skin, names) {
  const mine = new Set(names.map((n) => skel.joints.find((j) => skel.name(j) === n)))
  if (mine.has(undefined)) throw new Error(`the rig lacks one of ${names.join(', ')}`)
  for (const j of mine) for (const c of skel.childrenOf(j)) mine.add(c)
  return skin.owner.flatMap((j, v) => (mine.has(j) ? [v] : []))
}

/** What a body lies on. */
export function torsoOf(skel, map, skin) {
  const mine = new Set(map.spine.map((n) => skel.joints.find((j) => skel.name(j) === n)))
  return skin.owner.flatMap((j, v) => (mine.has(j) ? [v] : []))
}

/** How far each bone of a chain lies over the ground: the middle distance of its own skin from it. */
function thickness(skel, skin, names) {
  return names.map((n, k) => {
    const joint = skel.joints.find((j) => skel.name(j) === n)
    const next = names[k + 1] && skel.joints.find((j) => skel.name(j) === names[k + 1])
    const from = skel.pos(joint)
    const along = next ? sub(skel.pos(next), from) : sub(from, skel.pos(skel.parent.get(joint)))
    const off = skin.owner.flatMap((j, v) => (j === joint ? [len(cross(sub([skin.rest[v * 3], skin.rest[v * 3 + 1], skin.rest[v * 3 + 2]], from), along)) / len(along)] : [])).sort((a, b) => a - b)
    if (!off.length) throw new Error(`no skin on ${n}`)
    return off[off.length >> 1]
  })
}

/** The height under which the lowest REST_SHARE of these vertices' surface lies: where a body laid on them rests. `ys[k]` is the height of `verts[k]`. */
export function restHeight(ys, verts, area) {
  const order = verts.map((v, k) => ({ y: ys[k], a: area[v] })).sort((m, n) => m.y - n.y)
  const total = order.reduce((s, o) => s + o.a, 0)
  let sum = 0
  for (const o of order) if ((sum += o.a) >= REST_SHARE * total) return o.y
  throw new Error('restHeight: no surface')
}

/** How far a body laid like this tips over, about forward and then sideways, before it lies steady: downhill from here, its middle as low over what it rests on as it will go. */
function steady(at, verts, area, map) {
  const { forward, lateral } = map.frame
  const pts = verts.map((v) => [at[v * 3], at[v * 3 + 1], at[v * 3 + 2]])
  const high = ([tip, dip]) => {
    const q = qMul(qAxisAngle(forward, tip), qAxisAngle(lateral, dip))
    const ys = pts.map((p) => qRotate(q, p)[1])
    return ys.reduce((m, y) => m + y, 0) / ys.length - restHeight(ys, verts, area) + TOPPLE * map.height * Math.hypot(tip, dip)
  }
  const step = 0.04
  let lean = [0, 0]
  let best = high(lean)
  for (let round = 0; round < 30; round++) {
    const next = Array.from({ length: 8 }, (_, k) => [lean[0] + step * Math.cos((k * Math.PI) / 4), lean[1] + step * Math.sin((k * Math.PI) / 4)])
      .map((l) => ({ l, h: high(l) })).sort((a, b) => a.h - b.h)[0]
    if (next.h >= best) break
    lean = next.l
    best = next.h
  }
  return lean
}

export function fitClip(file, map, spec) {
  const { limp, awake = false } = spec.fit
  if (limp.length !== (awake ? 4 : 2)) throw new Error('fit.limp is [from, to], and with `awake` [from, to, up from, up to]')
  const down = (t) => ramp(t, limp) * (awake ? 1 - ramp(t, limp.slice(2)) : 1)
  const skin = readSkin(file)
  const { skel, times: solvedTimes } = poseClip(file, map, spec)
  const zeros = () => new Array((spec.samples ?? 30) + 1).fill(0)
  const nudge = { lift: zeros(), tilt: zeros().map(() => [0, 0]), legs: Object.fromEntries(map.legs.map((l) => [l.id, zeros()])), limp: zeros(), drape: { awake, weight: solvedTimes.map(down), head: thickness(skel, skin, map.head), tail: thickness(skel, skin, map.tail) } }
  let solved = poseClip(file, map, spec, nudge)
  const torso = torsoOf(skel, map, skin)
  const heights = (at, verts) => verts.map((v) => at[v * 3 + 1])
  const lowest = (at, verts) => heights(at, verts).reduce((m, y) => Math.min(m, y), Infinity)
  const groups = [
    { into: nudge.lift, low: (at) => restHeight(heights(at, torso), torso, skin.area) },
    ...map.legs.map((l) => { const verts = skinOf(skel, skin, [l.chain[0]]); return { into: nudge.legs[l.id], low: (at) => lowest(at, verts) } }),
  ]
  if (!awake) {
    solved.times.forEach((t, i) => { nudge.limp[i] = down(t) })
    solved = poseClip(file, map, spec, nudge)
    const lean = steady(skinAt(solved, skin, solved.times.length - 1), torso, skin.area, map)
    solved.times.forEach((t, i) => { nudge.tilt[i] = lean.map((a) => a * down(t)) })
  }
  for (let pass = 0; pass < PASSES; pass++) {
    solved = poseClip(file, map, spec, nudge)
    const frames = solved.times.map((_, i) => skinAt(solved, skin, i))
    for (const { into, low } of groups) {
      const lows = frames.map(low)
      // A sole a little under the ground in the standing pose is the mesh's own.
      const floor = Math.min(0, lows[0])
      const hover = Math.max(0, Math.min(...lows.filter((_, i) => down(solved.times[i]) === 1)))
      envelope(lows.map((y) => Math.max(0, floor - y)), 2).forEach((u, i) => { into[i] += u - hover * down(solved.times[i]) })
    }
  }
  return poseClip(file, map, spec, nudge)
}
