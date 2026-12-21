/**
 * Author the azure dragon's skeleton by eye and bind its three tiers to it.
 *
 *   node tools/creatures/rig-azure-dragon.mjs            writes rig-fixed.glb, rig-lod1.glb, rig-lod2.glb and rig-map.json
 *   node tools/creatures/rig-azure-dragon.mjs --probe    prints what it found, writes nothing
 *
 * Every joint is STATED, read off gridded orthographic renders of the 4000 tier, turned 180° so the snout points -z.
 * The weights are a function of position alone, so one rule binds all three tiers.
 *
 * The bind pose holds the wings up like a display, so nothing wears them as they are bound: `SHAPES` states the wing
 * spread for flight, half shut for the upstroke and folded on the flank, and clips name them (anim/wing.mjs).
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cross, dot, norm, qConj, qMul, qNorm, scale, sub } from './anim/skeleton.mjs'
import { loadMesh, skinWeights, writeRig } from './rig-spider.mjs'
import { workDir } from './workspace.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const ID = 'azure-dragon'
/** Finest first. Every tier stands on the first one's floor, so they share a frame. */
export const TIERS = [
  { source: 'adaptive/t4000-h2.glb', out: 'rig-fixed.glb' },
  { source: 'adaptive/t2000-h2.glb', out: 'rig-lod1.glb' },
  { source: 'adaptive/t500.glb', out: 'rig-lod2.glb' },
]

// --- what is stated ---------------------------------------------------------

/** Body joints, root first. `tip` ends a bone whose joint has several children. */
const BODY = [
  { name: 'Hips', parent: null, at: [0, 0.185, 0.005], tip: [0, 0.195, -0.07] },
  { name: 'Spine', parent: 'Hips', at: [0, 0.195, -0.08] },
  { name: 'Chest', parent: 'Spine', at: [0, 0.2, -0.16], tip: [0, 0.205, -0.225] },
  { name: 'Neck', parent: 'Chest', at: [0, 0.225, -0.235] },
  { name: 'Neck1', parent: 'Neck', at: [0, 0.27, -0.255] },
  { name: 'Neck2', parent: 'Neck1', at: [0, 0.315, -0.27] },
  { name: 'Head', parent: 'Neck2', at: [0, 0.325, -0.305], tip: [0, 0.29, -0.405] },
  { name: 'Tail', parent: 'Hips', at: [0, 0.17, 0.045] },
  { name: 'Tail1', parent: 'Tail', at: [0, 0.135, 0.11] },
  { name: 'Tail2', parent: 'Tail1', at: [0, 0.095, 0.175] },
  { name: 'Tail3', parent: 'Tail2', at: [0, 0.06, 0.24] },
  { name: 'Tail4', parent: 'Tail3', at: [0, 0.047, 0.31], tip: [0, 0.03, 0.405] },
]

/** Each leg body to toes; `toe` ends the foot bone at the middle toe's tip. */
const LEGS = [
  { id: 'frontLeft', tag: 'FL', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[-0.046, 0.195, -0.232], [-0.045, 0.11, -0.215], [-0.041, 0.042, -0.24], [-0.045, 0.012, -0.265]], toe: [-0.048, 0.008, -0.3] },
  { id: 'frontRight', tag: 'FR', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[0.046, 0.195, -0.232], [0.046, 0.11, -0.215], [0.041, 0.042, -0.24], [0.047, 0.012, -0.265]], toe: [0.05, 0.008, -0.3] },
  { id: 'hindLeft', tag: 'HL', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[-0.045, 0.185, 0.005], [-0.051, 0.112, -0.012], [-0.056, 0.052, 0.054], [-0.062, 0.012, 0.035]], toe: [-0.066, 0.008, 0.002] },
  { id: 'hindRight', tag: 'HR', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[0.045, 0.185, 0.005], [0.049, 0.112, -0.012], [0.047, 0.052, 0.054], [0.06, 0.012, 0.035]], toe: [0.064, 0.008, 0.002] },
]

/** How readily each front wrist takes an IK turn (gait.mjs `limbSetup`): the elbow lowers the chest, or the wrist folds through the ground. */
const WRIST_GIVE = 0.15

/** Each wing as bound; the two are not mirror images. `side` +1 is the creature's left. Fingers run from the leading edge back. The left wing shows four to the right's five: its third bone lies in the membrane of its widest gap, so both take one set of shapes. */
const WINGS = [
  { id: 'wingLeft', tag: 'L', side: 1, shoulder: [-0.045, 0.245, -0.17], elbow: [-0.16, 0.272, -0.177], wrist: [-0.223, 0.378, -0.215], tips: [[-0.497, 0.408, -0.115], [-0.424, 0.332, -0.144], [-0.365, 0.305, -0.15], [-0.328, 0.253, -0.154], [-0.208, 0.197, -0.158]] },
  { id: 'wingRight', tag: 'R', side: -1, shoulder: [0.045, 0.245, -0.17], elbow: [0.158, 0.268, -0.168], wrist: [0.225, 0.378, -0.205], tips: [[0.495, 0.415, -0.277], [0.467, 0.342, -0.223], [0.4, 0.283, -0.198], [0.309, 0.215, -0.16], [0.197, 0.198, -0.163]] },
]

/** The pick's wings span barely more than the body is long, so each is grown this much about its shoulder, mesh and bones alike. */
const WING_SCALE = 1.3

const deg = Math.PI / 180
/** A direction off the shoulder in (out, up, fore), from its angle forward of straight out and its rise, in degrees. */
const flat = (fore, rise) => [Math.cos(fore * deg) * Math.cos(rise * deg), Math.sin(rise * deg), Math.sin(fore * deg) * Math.cos(rise * deg)]
/** The same for a wing on the flank: degrees above straight back, and out from the body. */
const flank = (above, out) => [Math.sin(out * deg), Math.sin(above * deg) * Math.cos(out * deg), -Math.cos(above * deg) * Math.cos(out * deg)]

/**
 * What each wing bone points along in each shape, arm to last finger, as (out, up, fore), and `dorsal`, the way the wing's upper skin faces.
 * `fly` keeps the fan's angles near the bound ones, so the membrane neither bunches nor stretches. In `fold` the lead finger lies lowest: any other order turns the membrane inside out.
 */
const SHAPES = {
  fly: { dorsal: [0, 1, 0], bones: [flat(4, 8), flat(44, 4), flat(-10, 0), flat(-26, -3), flat(-46, -5), flat(-76, -6), flat(-106, -6)] },
  flex: { dorsal: [0, 1, 0], bones: [flat(-22, 14), flat(62, 6), flat(-42, -10), flat(-54, -12), flat(-69, -12), flat(-90, -10), flat(-112, -8)] },
  fold: { dorsal: [1, 0.1, 0], bones: [flank(-12, 12), flank(158, 4), flank(-22, 0), flank(-20, -1), flank(-18, -2), flank(-16, -3), flank(-16, -5)] },
}

// --- the skeleton -----------------------------------------------------------

const mean = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length)
const r6 = (v) => Math.round(v * 1e6) / 1e6
const legJoint = (leg, i) => `${leg.parts[i]}.${leg.tag}`
const WING_PARTS = ['WingRoot', 'WingArm', 'WingFore', 'WingHand', 'WingFinger2', 'WingFinger3', 'WingFinger4', 'WingFinger5']
const wingJoint = (wing, i) => `${WING_PARTS[i]}.${wing.tag}`

const grow = (w, p, k) => w.shoulder.map((s, i) => s + (p[i] - s) * k)
const grown = (w) => ({ ...w, elbow: grow(w, w.elbow, WING_SCALE), wrist: grow(w, w.wrist, WING_SCALE), tips: w.tips.map((t) => grow(w, t, WING_SCALE)) })

/** WingRoot shares the shoulder's point and takes half its turn, so the skin at the root is never asked for the whole of it in one step. */
function wingJoints(bound) {
  const w = grown(bound)
  const at = [w.shoulder, w.shoulder, w.elbow, w.wrist, w.wrist, w.wrist, w.wrist, w.wrist]
  const to = [w.elbow, w.elbow, w.wrist, ...w.tips]
  const parent = ['Chest', 0, 1, 2, 3, 3, 3, 3]
  return at.map((p, i) => ({ name: wingJoint(w, i), parent: typeof parent[i] === 'string' ? parent[i] : wingJoint(w, parent[i]), at: p, tip: to[i], group: `wing.${w.tag}` }))
}

function buildJoints() {
  const joints = BODY.map((j) => ({ ...j, group: 'body' }))
  for (const leg of LEGS) {
    leg.parts.forEach((_, i) => joints.push({
      name: legJoint(leg, i),
      parent: i === 0 ? leg.attach : legJoint(leg, i - 1),
      at: leg.at[i],
      ...(i === 3 ? { tip: leg.toe } : {}),
      group: `leg.${leg.tag}`,
    }))
  }
  for (const w of WINGS) joints.push(...wingJoints(w))
  for (const j of joints) {
    j.children = joints.filter((c) => c.parent === j.name)
    j.boneTo = j.tip ?? (j.children.length === 1 ? j.children[0].at : null)
  }
  return joints
}

// --- the wing shapes --------------------------------------------------------

/** The rotation whose columns are the orthonormal frame on `d`, with `n` as near its second axis as `d` allows. */
function frameQuat(d, n) {
  const x = norm(d), y = norm(sub(n, scale(x, dot(n, x)))), z = cross(x, y)
  const m = [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]]
  const t = m[0][0] + m[1][1] + m[2][2]
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return qNorm([(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]) }
  const i = m[0][0] > m[1][1] && m[0][0] > m[2][2] ? 0 : m[1][1] > m[2][2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3
  const s = Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]) * 2, q = [0, 0, 0, 0]
  q[i] = s / 4; q[j] = (m[j][i] + m[i][j]) / s; q[k] = (m[k][i] + m[i][k]) / s; q[3] = (m[k][j] - m[j][k]) / s
  return qNorm(q)
}

const half = (q) => qNorm([q[0], q[1], q[2], q[3] + (q[3] < 0 ? -1 : 1)])

/** Local rotations, WingRoot first, that carry a bound wing into `shape`. The bound wing's upper skin faces the tail. */
function solveShape(w, { dorsal, bones }) {
  const world = ([out, up, fore]) => [-w.side * out, up, -fore]
  const from = [w.shoulder, w.elbow, w.wrist, w.wrist, w.wrist, w.wrist, w.wrist]
  const to = [w.elbow, w.wrist, ...w.tips]
  const turned = bones.map((d, i) => qMul(frameQuat(world(d), world(dorsal)), qConj(frameQuat(sub(to[i], from[i]), [0, 0, 1]))))
  const [arm, fore, ...hand] = turned
  const root = half(arm)
  const local = [root, qMul(qConj(root), arm), qMul(qConj(arm), fore), qMul(qConj(fore), hand[0]), ...hand.slice(1).map((q) => qMul(qConj(hand[0]), q))]
  return local.map((q) => qNorm(q).map((v) => Math.sign(q[3] || 1) * r6(v)))
}

// --- the skin ---------------------------------------------------------------

const smooth = (u) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c) }

function toSegment(p, a, b) {
  const ab = sub(b, a), t = Math.min(1, Math.max(0, dot(sub(p, a), ab) / dot(ab, ab)))
  return Math.hypot(...sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]))
}

/** How much of a vertex a leg moves: all of it below LEG_TOP - FADE, out from the midline and near the leg's bones; and the feet, whose toes fan wide. */
const LEG_TOP = 0.185, BODY_HALF = 0.012, LEG_REACH = 0.05, FADE = 0.03
const FOOT_TOP = 0.045, FOOT_REACH = 0.07, FOOT_FADE = 0.02
const toLeg = (p, leg) => Math.min(...[0, 1, 2].map((i) => toSegment(p, leg.at[i], leg.at[i + 1])), toSegment(p, leg.at[3], leg.toe))
function legShare(p) {
  const [leg, d] = LEGS.map((l) => [l, toLeg(p, l)]).sort((a, b) => a[1] - b[1])[0]
  const column = smooth((LEG_TOP - p[1]) / FADE) * smooth((Math.abs(p[0]) - BODY_HALF) / 0.02) * smooth((LEG_REACH + FADE - d) / FADE)
  const foot = smooth((FOOT_TOP - p[1]) / FOOT_FADE) * smooth((FOOT_REACH - Math.hypot(p[0] - leg.at[3][0], p[2] - leg.at[3][2])) / FOOT_FADE)
  return { leg, share: Math.max(column, foot), foot }
}

/** The wing leaves the back between these reaches from the midline, above the foreleg's shoulder. */
const WING_IN = 0.036, WING_OUT = 0.082
const wingShare = (p) => (p[2] > -0.3 && p[2] < -0.08 ? smooth((Math.abs(p[0]) - WING_IN) / (WING_OUT - WING_IN)) * smooth((p[1] - 0.17) / 0.04) : 0)

/**
 * The fingers' share of a wing vertex goes by its angle round the wrist, so the membrane between two of them is ruled straight from one to the other however they close;
 * inboard of the last finger it is shared by distance with the arm. BONE_R is how thick the arm itself is.
 */
const BONE_R = 0.018
function wingWeights(p, w, index) {
  const out = Math.abs(p[0]), q = [out, p[1], p[2]]
  const abs = (v) => [Math.abs(v[0]), v[1], v[2]]
  const shoulder = abs(w.shoulder), elbow = abs(w.elbow), wrist = abs(w.wrist), tips = w.tips.map(abs)
  const plane = (v) => [v[0], v[1], 0]
  const near = (a, b) => toSegment(plane(q), plane(a), plane(b))
  const angle = (v) => { const a = Math.atan2(v[1] - wrist[1], v[0] - wrist[0]) / deg; return a > 100 ? a - 360 : a }
  const angles = tips.map(angle), at = angle(q)
  const mix = new Map()
  const give = (i, x) => { if (x > 0) mix.set(index(wingJoint(w, i)), (mix.get(index(wingJoint(w, i))) ?? 0) + x) }
  const dArm = near(shoulder, elbow), dFore = near(elbow, wrist), dLast = near(wrist, tips[4])
  const r = Math.hypot(q[0] - wrist[0], q[1] - wrist[1])
  const inboard = smooth((angles[4] - at) / 12 + 0.5) * smooth(r / 0.02)
  // Past the wrist: the two fingers either side of the vertex.
  const fan = (1 - inboard) * smooth((r - 0.004) / 0.03 + (at < angles[0] + 20 && at > angles[4] ? 0.25 : 0))
  if (fan > 0) {
    let k = angles.findIndex((a) => at >= a)
    if (k === -1) k = 5
    if (k === 0) give(3, fan)
    else if (k === 5) give(7, fan)
    else { const s = (angles[k - 1] - at) / (angles[k - 1] - angles[k]); give(2 + k, fan * (1 - s)); give(3 + k, fan * s) }
  }
  // The arm, and the skin hung between it, the last finger and the flank.
  const rest = 1 - fan
  const pull = (d) => 1 / (Math.max(0, d - BONE_R) + 0.012) ** 2
  const skin = inboard * smooth((Math.min(dArm, dFore) - BONE_R) / 0.03)
  const a = pull(dArm), f = pull(dFore), l = pull(dLast) * skin
  const sum = a + f + l
  const root = smooth((0.115 - out) / 0.06)
  give(0, (rest * a * root) / sum)
  give(1, (rest * a * (1 - root)) / sum)
  give(2, (rest * f) / sum)
  give(7, (rest * l) / sum)
  return mix
}

/** The ribs and pelvis hang as near the neck and tail bones as their own, so between these the trunk rides only the TORSO bones. */
const TORSO = ['Hips', 'Spine', 'Chest'], NECK_BASE = -0.225, TORSO_BACK = 0.05
const torsoShare = (p) => smooth((TORSO_BACK - p[2]) / FADE) * smooth((p[2] - NECK_BASE) / 0.02) * smooth((0.29 - p[1]) / 0.02)
/** The head, and the horns that sweep back over the neck to where the wings leave the back. */
const HORN_R = 0.02
function skullShare(p) {
  const horn = toSegment([Math.abs(p[0]), p[1], p[2]], [0.025, 0.34, -0.32], [0.055, 0.395, -0.205])
  return Math.max(smooth((-0.292 - p[2]) / 0.025) * smooth((p[1] - 0.23) / 0.02), Math.abs(p[0]) > 0.02 && p[1] > 0.335 ? smooth((HORN_R + 0.012 - horn) / 0.012) : 0)
}

function skin(V, joints) {
  const index = (name) => joints.findIndex((j) => j.name === name)
  const legs = V.map(legShare)
  const body = skinWeights(V, joints, () => 'body')
  const torso = skinWeights(V, joints.map((j) => ({ ...j, group: TORSO.includes(j.name) ? 'torso' : j.group })), () => 'torso')
  const limb = skinWeights(V, joints, (v) => (legs[v].share > 0 ? `leg.${legs[v].leg.tag}` : 'body'))
  const head = index('Head')
  const J = new Uint8Array(V.length * 4), Wt = new Float32Array(V.length * 4)
  const wings = V.map((p) => wingShare(p) * (1 - skullShare(p)))
  for (let v = 0; v < V.length; v++) {
    const p = V[v], wing = wings[v], leg = legs[v].share * (1 - wing), foot = legs[v].foot * (1 - wing)
    const left = 1 - wing - leg, h = skullShare(p) * left, t = torsoShare(p) * (left - h)
    const mix = new Map()
    const put = (j, x) => { if (x > 0) mix.set(j, (mix.get(j) ?? 0) + x) }
    const add = (src, share) => { for (let k = 0; k < 4; k++) put(src.J[v * 4 + k], src.Wt[v * 4 + k] * share) }
    put(head, h)
    put(index(legJoint(legs[v].leg, 3)), foot)
    add(torso, t)
    add(body, left - h - t)
    add(limb, leg - foot)
    if (wing > 0) for (const [j, x] of wingWeights(p, WINGS[p[0] < 0 ? 0 : 1], index)) put(j, x * wing)
    const top = [...mix].filter(([, x]) => x > 0.01).sort((a, b) => b[1] - a[1]).slice(0, 4)
    const total = top.reduce((s, [, x]) => s + x, 0)
    top.forEach(([j, x], k) => { J[v * 4 + k] = j; Wt[v * 4 + k] = x / total })
  }
  return { J, Wt, legs, wings }
}

// --- the rig map ------------------------------------------------------------

function buildMap(joints, existing) {
  const stand = joints.filter((j) => !j.group.startsWith('wing'))
  const ys = stand.map((j) => j.at[1])
  const ground = Math.min(...ys), height = Math.max(...ys) - ground
  const centre = mean(stand.map((j) => j.at))
  const legs = LEGS.map((leg) => {
    const foot = leg.at[3]
    return {
      id: leg.id,
      foot: legJoint(leg, 3),
      chain: leg.parts.map((_, i) => legJoint(leg, i)),
      attach: leg.attach,
      ...(leg.attach === 'Chest' ? { give: { [legJoint(leg, 2)]: WRIST_GIVE } } : {}),
      restFoot: foot.map(r6),
      station: { fore: r6(-(foot[2] - centre[2])), lat: r6(-(foot[0] - centre[0])) },
    }
  })
  const fore = legs.map((l) => l.station.fore)
  return {
    source: 'rig-fixed.glb',
    // What ships: the rig's own tier and the far one, with the unrigged meshes the shared map is baked against.
    tier: TIERS[0].source,
    far: { rig: TIERS[2].out, tier: TIERS[2].source },
    note: `Authored by tools/creatures/rig-azure-dragon.mjs from ${TIERS[0].source}, not detected. Re-run that tool to rebuild the rig and this map together.`,
    plan: 'dragon',
    frame: { forward: [0, 0, -1], lateral: [-1, 0, 0], centre: centre.map(r6), yawDegrees: -90 },
    ground: r6(ground),
    height: r6(height),
    wheelbase: r6(Math.max(...fore) - Math.min(...fore)),
    spine: ['Hips', 'Spine', 'Chest'],
    head: ['Neck', 'Neck1', 'Neck2', 'Head'],
    tail: ['Tail', 'Tail1', 'Tail2', 'Tail3', 'Tail4'],
    legs,
    // `chain` is what beats and sweeps; `joints` is every bone a shape turns.
    wings: WINGS.map((w) => ({
      id: w.id,
      side: w.side,
      chain: [1, 2, 3].map((i) => wingJoint(w, i)),
      joints: WING_PARTS.map((_, i) => wingJoint(w, i)),
      shapes: Object.fromEntries(Object.entries(SHAPES).map(([name, s]) => [name, solveShape(w, s)])),
    })),
    ...(existing?.clipTweaks ? { clipTweaks: existing.clipTweaks } : {}),
  }
}

// --- main -------------------------------------------------------------------

export function rigAzureDragon({ write = true } = {}) {
  const dir = workDir(ID)
  const joints = buildJoints()
  const mapFile = path.join(dir, 'rig-map.json')
  const map = buildMap(joints, fs.existsSync(mapFile) ? JSON.parse(fs.readFileSync(mapFile, 'utf8')) : null)
  let floor = null
  const tiers = TIERS.map(({ source, out }) => {
    const mesh = loadMesh(path.join(dir, source))
    floor ??= mesh.floor
    for (const p of mesh.V) { p[0] = -p[0]; p[1] += mesh.floor - floor; p[2] = -p[2] }
    for (const n of mesh.N) { n[0] = -n[0]; n[2] = -n[2] }
    const weights = skin(mesh.V, joints)
    mesh.V.forEach((p, v) => {
      const at = grow(WINGS[p[0] < 0 ? 0 : 1], p, 1 + (WING_SCALE - 1) * weights.wings[v])
      p.splice(0, 3, ...at)
    })
    if (write) writeRig(path.join(dir, out), mesh, joints, weights, ID)
    return { out, vertices: mesh.V.length, skin: weights }
  })
  if (write) fs.writeFileSync(mapFile, JSON.stringify(map, null, 2))
  return { joints, map, tiers }
}

function main() {
  const probe = process.argv.includes('--probe')
  const { joints, map, tiers } = rigAzureDragon({ write: !probe })
  console.log(`${ID}: ${joints.length} joints, ground ${map.ground}, height ${map.height}, wheelbase ${map.wheelbase}`)
  for (const t of tiers) {
    const legs = LEGS.map((l) => `${l.tag} ${t.skin.legs.filter((s) => s.leg === l && s.share > 0.5).length}`)
    console.log(`  ${t.out}: ${t.vertices} vertices; wing ${t.skin.wings.filter((w) => w > 0.5).length}, ${legs.join(', ')}`)
  }
  console.log(probe ? '\n(nothing written; drop --probe to write the rigs and the map)' : `\nwrote ${path.relative(ROOT, workDir(ID))}/{${tiers.map((t) => t.out).join(',')},rig-map.json}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
