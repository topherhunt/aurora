/**
 * Author the bone drake's skeleton by eye and bind its 4000-triangle adaptive tier to it.
 *
 *   node tools/creatures/rig-bone-drake.mjs            writes rig-fixed.glb and rig-map.json
 *   node tools/creatures/rig-bone-drake.mjs --probe    prints what it found, writes nothing
 *
 * Every joint is STATED, read off gridded orthographic renders of `meshes/0-lod1.glb`
 * (the sealed 4000 tier, design/43-remesh.md) and the leg columns' vertex centroids,
 * turned 180° so the snout points -z as rig-lithian.mjs has it. The mesh is one
 * closed shell, so bones are told apart by distance: a vertex is leg only near that
 * leg's bones and out from the midline, and the ribs and pelvis stay rigid on the spine.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadMesh, skinWeights, writeRig } from './rig-spider.mjs'
import { rigTier, workDir } from './workspace.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const ID = 'bone-drake'
// Bound to the adaptive tier once built: it shares the sealed tier's frame, so the stated joints hold.
const SOURCE = rigTier(ID)

// --- what is stated ---------------------------------------------------------

const YAW_DEGREES = 180
const MID_X = 0

/** Body joints, root first. `tip` ends a bone whose joint has several children. */
const BODY = [
  { name: 'Hips', parent: null, at: [0, 0.29, 0.05], tip: [0, 0.31, -0.05] },
  { name: 'Spine', parent: 'Hips', at: [0, 0.31, -0.05] },
  { name: 'Chest', parent: 'Spine', at: [0, 0.31, -0.16], tip: [0, 0.29, -0.22] },
  { name: 'Neck', parent: 'Chest', at: [0, 0.29, -0.22] },
  { name: 'Neck1', parent: 'Neck', at: [0, 0.305, -0.27] },
  { name: 'Head', parent: 'Neck1', at: [0, 0.32, -0.315], tip: [0, 0.3, -0.5] },
  { name: 'Tail', parent: 'Hips', at: [0, 0.255, 0.12] },
  { name: 'Tail1', parent: 'Tail', at: [0, 0.2, 0.21] },
  { name: 'Tail2', parent: 'Tail1', at: [0, 0.14, 0.29] },
  { name: 'Tail3', parent: 'Tail2', at: [0, 0.09, 0.36] },
  { name: 'Tail4', parent: 'Tail3', at: [0, 0.062, 0.43], tip: [0, 0.056, 0.5] },
]

/** Each leg body to toes: shoulder/hip at the top of the long bone, elbow/knee, wrist/ankle, foot at the centre of the toes' fan; `toe` ends the foot bone at the middle toe's tip. */
const LEGS = [
  { id: 'frontLeft', tag: 'FL', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[-0.065, 0.255, -0.22], [-0.088, 0.13, -0.175], [-0.085, 0.045, -0.2], [-0.088, 0.01, -0.255]], toe: [-0.088, 0.01, -0.3] },
  { id: 'frontRight', tag: 'FR', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[0.065, 0.255, -0.22], [0.088, 0.13, -0.175], [0.085, 0.045, -0.2], [0.088, 0.01, -0.255]], toe: [0.088, 0.01, -0.3] },
  { id: 'hindLeft', tag: 'HL', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[-0.07, 0.245, 0.06], [-0.1, 0.14, 0.03], [-0.095, 0.065, 0.08], [-0.088, 0.01, 0.035]], toe: [-0.088, 0.01, -0.015] },
  { id: 'hindRight', tag: 'HR', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[0.07, 0.245, 0.06], [0.1, 0.14, 0.03], [0.095, 0.065, 0.08], [0.088, 0.01, 0.035]], toe: [0.088, 0.01, -0.015] },
]

/**
 * A vertex is fully leg once it is below LEG_TOP - FADE, BODY_HALF + FADE out from the midline, and within LEG_REACH of that leg's bones;
 * or once it is below FOOT_TOP - FADE and within FOOT_REACH - FADE of a foot across the ground. The toes fan up to 7cm from the foot joint and
 * as near the midline as 3.5cm, so without the foot rule their tips fall to whichever body bone is nearest, the neck's for a forefoot.
 */
const LEG_TOP = 0.27, BODY_HALF = 0.025, LEG_REACH = 0.03, FADE = 0.02
const FOOT_TOP = 0.06, FOOT_REACH = 0.09

/**
 * The ribs and pelvis hang 10-15cm below the spine, as near the neck and tail bones as their own, so the body between NECK_BASE and TORSO_BACK
 * rides only the TORSO bones, and so does the ribcage's underside forward to CHEST_FRONT below TORSO_TOP.
 */
const TORSO = ['Hips', 'Spine', 'Chest'], NECK_BASE = -0.22, TORSO_BACK = 0.12, TORSO_TOP = 0.25, CHEST_FRONT = -0.27
/** The horns sweep back over the neck, so the skull forward of SKULL_BACK rides the Head alone. */
const SKULL_BACK = -0.3

// --- the skeleton -----------------------------------------------------------

const mean = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length)
const r6 = (v) => Math.round(v * 1e6) / 1e6
const legJoint = (leg, i) => `${leg.parts[i]}.${leg.tag}`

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
  for (const j of joints) {
    j.children = joints.filter((c) => c.parent === j.name)
    j.boneTo = j.tip ?? (j.children.length === 1 ? j.children[0].at : null)
  }
  return joints
}

// --- the skin ---------------------------------------------------------------

const smooth = (u) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c) }
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

function toSegment(p, a, b) {
  const ab = sub3(b, a), t = Math.min(1, Math.max(0, dot3(sub3(p, a), ab) / dot3(ab, ab)))
  return Math.hypot(...sub3(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]))
}

const toLeg = (p, leg) => Math.min(...[0, 1, 2].map((i) => toSegment(p, leg.at[i], leg.at[i + 1])), toSegment(p, leg.at[3], leg.toe))

/** [limb group, share, foot share] for one vertex: the nearest leg, how much of the vertex it moves, and how much of that its Foot alone moves. */
function legShare(p) {
  const [leg, d] = LEGS.map((l) => [l, toLeg(p, l)]).sort((a, b) => a[1] - b[1])[0]
  const out = Math.abs(p[0] - MID_X)
  const column = smooth((LEG_TOP - p[1]) / FADE) * smooth((out - BODY_HALF) / FADE) * smooth((LEG_REACH + FADE - d) / FADE)
  const foot = smooth((FOOT_TOP - p[1]) / FADE) * smooth((FOOT_REACH - Math.hypot(p[0] - leg.at[3][0], p[2] - leg.at[3][2])) / FADE)
  return [`leg.${leg.tag}`, Math.max(column, foot), foot]
}

const torsoShare = (p) => smooth((TORSO_BACK - p[2]) / FADE)
  * Math.max(smooth((p[2] - NECK_BASE) / FADE), smooth((TORSO_TOP - p[1]) / FADE) * smooth((p[2] - CHEST_FRONT) / FADE))
const skullShare = (p) => smooth((SKULL_BACK - p[2]) / FADE)

function skin(V, joints) {
  const shares = V.map(legShare)
  const body = skinWeights(V, joints, () => 'body')
  const torso = skinWeights(V, joints.map((j) => ({ ...j, group: TORSO.includes(j.name) ? 'torso' : j.group })), () => 'torso')
  const limb = skinWeights(V, joints, (v) => (shares[v][1] > 0 ? shares[v][0] : 'body'))
  const index = (name) => joints.findIndex((j) => j.name === name)
  const head = index('Head'), feet = new Map(LEGS.map((l) => [`leg.${l.tag}`, index(legJoint(l, 3))]))
  const J = new Uint8Array(V.length * 4)
  const Wt = new Float32Array(V.length * 4)
  for (let v = 0; v < V.length; v++) {
    const [leg, w, f] = shares[v], t = torsoShare(V[v]) * (1 - w), h = skullShare(V[v]) * (1 - w)
    const mix = new Map([[head, h], [feet.get(leg), f]])
    const add = (src, share) => { for (let k = 0; k < 4; k++) mix.set(src.J[v * 4 + k], (mix.get(src.J[v * 4 + k]) ?? 0) + src.Wt[v * 4 + k] * share) }
    add(body, 1 - w - t - h)
    add(torso, t)
    add(limb, w - f)
    const top = [...mix].filter(([, x]) => x > 0.005).sort((a, b) => b[1] - a[1]).slice(0, 4)
    const total = top.reduce((s, [, x]) => s + x, 0)
    top.forEach(([j, x], k) => { J[v * 4 + k] = j; Wt[v * 4 + k] = x / total })
  }
  return { J, Wt, shares }
}

// --- the rig map ------------------------------------------------------------

function buildMap(joints, existing) {
  const ys = joints.map((j) => j.at[1])
  const ground = Math.min(...ys), height = Math.max(...ys) - ground
  const centre = mean(joints.map((j) => j.at))
  const legs = LEGS.map((leg) => {
    const foot = leg.at[3]
    return {
      id: leg.id,
      foot: legJoint(leg, 3),
      chain: leg.parts.map((_, i) => legJoint(leg, i)),
      attach: leg.attach,
      restFoot: foot.map(r6),
      station: { fore: r6(-(foot[2] - centre[2])), lat: r6(-(foot[0] - centre[0])) },
    }
  })
  const fore = legs.map((l) => l.station.fore)
  return {
    source: 'rig-fixed.glb',
    note: `Authored by tools/creatures/rig-bone-drake.mjs from ${SOURCE}, not detected. Re-run that tool to rebuild the rig and this map together.`,
    plan: 'bone-drake',
    frame: { forward: [0, 0, -1], lateral: [-1, 0, 0], centre: centre.map(r6), yawDegrees: -90 },
    ground: r6(ground),
    height: r6(height),
    wheelbase: r6(Math.max(...fore) - Math.min(...fore)),
    spine: ['Hips', 'Spine', 'Chest'],
    head: ['Neck', 'Neck1', 'Head'],
    tail: ['Tail', 'Tail1', 'Tail2', 'Tail3', 'Tail4'],
    legs,
    ...(existing?.tweakNote ? { tweakNote: existing.tweakNote } : {}),
    ...(existing?.clipTweaks ? { clipTweaks: existing.clipTweaks } : {}),
  }
}

// --- main -------------------------------------------------------------------

export function rigBoneDrake({ write = true } = {}) {
  const dir = workDir(ID)
  const mesh = loadMesh(path.join(dir, SOURCE))
  const c = Math.cos((YAW_DEGREES * Math.PI) / 180), s = Math.sin((YAW_DEGREES * Math.PI) / 180)
  for (const arr of [mesh.V, mesh.N]) {
    for (const p of arr) [p[0], p[2]] = [p[0] * c + p[2] * s, -p[0] * s + p[2] * c]
  }
  const joints = buildJoints()
  const weights = skin(mesh.V, joints)
  const mapFile = path.join(dir, 'rig-map.json')
  const existing = fs.existsSync(mapFile) ? JSON.parse(fs.readFileSync(mapFile, 'utf8')) : null
  const map = buildMap(joints, existing)
  if (write) {
    writeRig(path.join(dir, 'rig-fixed.glb'), mesh, joints, weights, ID)
    fs.writeFileSync(mapFile, JSON.stringify(map, null, 2))
  }
  return { joints, map, skin: weights, vertices: mesh.V.length }
}

function main() {
  const probe = process.argv.includes('--probe')
  const { joints, map, skin: { shares }, vertices } = rigBoneDrake({ write: !probe })
  const tally = new Map()
  for (const [g, w] of shares) if (w > 0.5) tally.set(g, (tally.get(g) ?? 0) + 1)
  console.log(`${ID}: ${vertices} vertices, ${joints.length} joints`)
  console.log(`  mostly-leg vertices ${[...tally].map(([g, n]) => `${g}:${n}`).join(' ')}`)
  console.log(`  ground ${map.ground}  height ${map.height}  wheelbase ${map.wheelbase}`)
  if (probe) console.log('\n(nothing written; drop --probe to write rig-fixed.glb and rig-map.json)')
  else console.log(`\nwrote ${path.relative(ROOT, path.join(workDir(ID), 'rig-fixed.glb'))} and rig-map.json`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
