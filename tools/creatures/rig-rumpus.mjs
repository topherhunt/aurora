/**
 * Author the Rumpus's skeleton by eye and bind its 4000-triangle tier to it.
 *
 *   node tools/creatures/rig-rumpus.mjs            writes rig-fixed.glb and rig-map.json
 *   node tools/creatures/rig-rumpus.mjs --probe    prints what it found, writes nothing
 *
 * Every joint is STATED, read off height maps and orthographic renders of `meshes/0-lod1.glb`
 * (the sealed TRELLIS.2 tier, design/43-remesh.md) as rig-chimeskink.mjs does for its sprawler.
 * The mesh is one sealed island and lopsided: the trunk's midline sits near x = 0.15, the
 * crest is a fan off the head's right side, and the tail curls left into a feather tuft on the
 * floor. Beyond a lizard's joints it has a Jaw and a two-bone Crest, driven by pose clips'
 * `joints` handle (anim/pose.mjs).
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadMesh, skinWeights, writeRig } from './rig-spider.mjs'
import { workDir } from './workspace.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const ID = 'rumpus'
const SOURCE = 'meshes/0-lod1.glb'

// --- what is stated ---------------------------------------------------------

/** TRELLIS faced the snout +z; turned 180 degrees so it points -z and +x is the creature's right. */
const YAW_DEGREES = 180

/** Body joints, root first. `tip` ends a bone whose joint has several children. */
const BODY = [
  { name: 'Hips', parent: null, at: [0.16, 0.24, 0.08] },
  { name: 'Spine', parent: 'Hips', at: [0.15, 0.25, -0.05] },
  { name: 'Chest', parent: 'Spine', at: [0.13, 0.25, -0.19], tip: [0.11, 0.28, -0.26] },
  { name: 'Neck', parent: 'Chest', at: [0.1, 0.3, -0.26] },
  { name: 'Head', parent: 'Neck', at: [0.06, 0.38, -0.33], tip: [0.03, 0.41, -0.5] },
  { name: 'Tail', parent: 'Hips', at: [0.17, 0.22, 0.18] },
  { name: 'Tail1', parent: 'Tail', at: [0.13, 0.18, 0.3] },
  { name: 'Tail2', parent: 'Tail1', at: [0.09, 0.13, 0.4] },
  { name: 'Tail3', parent: 'Tail2', at: [-0.03, 0.09, 0.44] },
  { name: 'Tail4', parent: 'Tail3', at: [-0.16, 0.07, 0.42], tip: [-0.45, 0.06, 0.34] },
]

/** Bones with a vertex set of their own, cut geometrically rather than by nearest bone. */
const JAW = { name: 'Jaw', parent: 'Head', at: [0.06, 0.33, -0.36], tip: [0.03, 0.29, -0.49] }
const CREST = [
  { name: 'Crest', parent: 'Head', at: [0.13, 0.45, -0.36] },
  { name: 'Crest1', parent: 'Crest', at: [0.25, 0.52, -0.37], tip: [0.32, 0.65, -0.38] },
]

/** Each leg body to toes: shoulder at the flank, elbow/knee out at the high bend, wrist/ankle near the floor, foot under the palm. */
const LEGS = [
  { id: 'frontLeft', tag: 'FL', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[0.05, 0.22, -0.21], [-0.05, 0.15, -0.26], [-0.05, 0.04, -0.31], [-0.04, 0.015, -0.35]] },
  { id: 'frontRight', tag: 'FR', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[0.21, 0.22, -0.21], [0.32, 0.15, -0.28], [0.34, 0.04, -0.36], [0.35, 0.015, -0.41]] },
  { id: 'hindLeft', tag: 'HL', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[0.06, 0.21, 0.08], [-0.05, 0.19, 0.07], [-0.12, 0.04, 0.07], [-0.16, 0.015, 0.07]] },
  { id: 'hindRight', tag: 'HR', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[0.26, 0.21, 0.08], [0.34, 0.17, 0.07], [0.4, 0.04, 0.08], [0.43, 0.015, 0.08]] },
]

/** A vertex is fully leg once it is LEG_INSET + FADE out past its shoulder/hip (along that leg's outward heading) and within LEG_REACH of the leg's bones. */
const LEG_INSET = -0.01, LEG_REACH = 0.06, FADE = 0.03
/** The crest: right of CREST_X forward of CREST_Z, or anything above CREST_TOP (the ruff overhangs the neck; the back peaks at 0.37). */
const CREST_Z = -0.24, CREST_X = 0.14, CREST_TOP = 0.46, CREST_FADE = 0.02
/** The lower jaw: forward of JAW_Z and below JAW_Y, left of the crest. */
const JAW_Z = -0.37, JAW_Y = 0.335, JAW_FADE = 0.015

// --- the skeleton -----------------------------------------------------------

const mean = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length)
const r6 = (v) => Math.round(v * 1e6) / 1e6
const legJoint = (leg, i) => `${leg.parts[i]}.${leg.tag}`

function buildJoints() {
  const joints = [
    ...BODY.map((j) => ({ ...j, group: 'body' })),
    { ...JAW, group: 'jaw' },
    ...CREST.map((j) => ({ ...j, group: 'crest' })),
  ]
  for (const leg of LEGS) {
    leg.parts.forEach((_, i) => joints.push({
      name: legJoint(leg, i),
      parent: i === 0 ? leg.attach : legJoint(leg, i - 1),
      at: leg.at[i],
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

const toLeg = (p, leg) => Math.min(...[0, 1, 2].map((i) => toSegment(p, leg.at[i], leg.at[i + 1])))
/** The horizontal unit heading from a leg's top joint out to its elbow or knee. */
const outward = (leg) => { const d = sub3(leg.at[1], leg.at[0]); d[1] = 0; const n = Math.hypot(...d); return d.map((x) => x / n) }

function legShare(p) {
  const [leg, d] = LEGS.map((l) => [l, toLeg(p, l)]).sort((a, b) => a[1] - b[1])[0]
  const out = dot3(sub3(p, leg.at[0]), outward(leg))
  return [`leg.${leg.tag}`, smooth((out - LEG_INSET) / FADE) * smooth((LEG_REACH + FADE - d) / FADE)]
}

const fwdOf = (p, z, fade) => smooth((z - p[2]) / fade + 0.5)
const crestShare = (p) => Math.max(fwdOf(p, CREST_Z, CREST_FADE) * smooth((p[0] - CREST_X) / CREST_FADE + 0.5), smooth((p[1] - CREST_TOP) / CREST_FADE + 0.5))
const jawShare = (p) => fwdOf(p, JAW_Z, JAW_FADE) * smooth((JAW_Y - p[1]) / JAW_FADE + 0.5) * smooth((p[1] - 0.15) / 0.04)

function skin(V, joints) {
  const shares = V.map(legShare)
  const body = skinWeights(V, joints, () => 'body')
  const limb = skinWeights(V, joints, (v) => (shares[v][1] > 0 ? shares[v][0] : 'body'))
  const crest = skinWeights(V, joints, () => 'crest')
  const jaw = joints.findIndex((j) => j.name === 'Jaw')
  const J = new Uint8Array(V.length * 4)
  const Wt = new Float32Array(V.length * 4)
  for (let v = 0; v < V.length; v++) {
    const w = shares[v][1]
    const c = w > 0 ? 0 : crestShare(V[v])
    const m = w > 0 ? 0 : jawShare(V[v]) * (1 - c)
    const rest = (1 - w) * (1 - c) * (1 - m)
    const mix = new Map([[jaw, m]])
    const add = (src, x) => { for (let k = 0; k < 4; k++) mix.set(src.J[v * 4 + k], (mix.get(src.J[v * 4 + k]) ?? 0) + src.Wt[v * 4 + k] * x) }
    add(body, rest)
    add(limb, w)
    add(crest, c * (1 - m))
    const top = [...mix].filter(([, x]) => x > 0.005).sort((a, b) => b[1] - a[1]).slice(0, 4)
    const total = top.reduce((s, [, x]) => s + x, 0)
    top.forEach(([j, x], k) => { J[v * 4 + k] = j; Wt[v * 4 + k] = x / total })
  }
  return { J, Wt, shares, crest: V.filter((p) => crestShare(p) > 0.5).length, jaw: V.filter((p) => jawShare(p) > 0.5).length }
}

// --- the rig map ------------------------------------------------------------

function buildMap(joints, existing) {
  const ys = joints.map((j) => j.at[1])
  const ground = Math.min(...ys), height = Math.max(...ys) - ground
  const centre = mean(joints.filter((j) => j.group === 'body' || j.group.startsWith('leg.')).map((j) => j.at))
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
    note: `Authored by tools/creatures/rig-rumpus.mjs from ${SOURCE}, not detected. Re-run that tool to rebuild the rig and this map together.`,
    plan: 'rumpus',
    frame: { forward: [0, 0, -1], lateral: [-1, 0, 0], centre: centre.map(r6), yawDegrees: -90 },
    ground: r6(ground),
    height: r6(height),
    wheelbase: r6(Math.max(...fore) - Math.min(...fore)),
    spine: ['Hips', 'Spine', 'Chest'],
    head: ['Neck', 'Head'],
    tail: ['Tail', 'Tail1', 'Tail2', 'Tail3', 'Tail4'],
    legs,
    unclaimed: ['Jaw', 'Crest', 'Crest1'],
    ...(existing?.clipTweaks ? { clipTweaks: existing.clipTweaks } : {}),
  }
}

// --- main -------------------------------------------------------------------

export function rigRumpus({ write = true } = {}) {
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
  const { joints, map, skin: { shares, crest, jaw }, vertices } = rigRumpus({ write: !probe })
  const tally = new Map()
  for (const [g, w] of shares) if (w > 0.5) tally.set(g, (tally.get(g) ?? 0) + 1)
  console.log(`${ID}: ${vertices} vertices, ${joints.length} joints`)
  console.log(`  mostly-leg vertices ${[...tally].map(([g, n]) => `${g}:${n}`).join(' ')}  crest ${crest}  jaw ${jaw}`)
  console.log(`  ground ${map.ground}  height ${map.height}  wheelbase ${map.wheelbase}`)
  if (probe) console.log('\n(nothing written; drop --probe to write rig-fixed.glb and rig-map.json)')
  else console.log(`\nwrote ${path.relative(ROOT, path.join(workDir(ID), 'rig-fixed.glb'))} and rig-map.json`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
