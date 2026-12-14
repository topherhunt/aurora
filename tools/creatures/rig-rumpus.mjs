/**
 * Author the Rumpus's skeleton by eye and bind its 4000-triangle tier to it.
 *
 *   node tools/creatures/rig-rumpus.mjs            writes rig-fixed.glb and rig-map.json
 *   node tools/creatures/rig-rumpus.mjs --probe    prints what it found, writes nothing
 *
 * Every joint is STATED, read off cross-sections of `meshes/1-lod1.glb`: the sealed TRELLIS.2 tier
 * (design/43-remesh.md) with its texture snapped to the concept's flat palette by
 * tools/mesh/palette-snap.mjs. The trunk's midline sits at x = 0.09. The tail curves left from
 * z 0.18 and its feather fan hooks further left at the base; `unbend` straightens both before binding.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadMesh, skinWeights, writeRig } from './rig-spider.mjs'
import { rigTier, workDir } from './workspace.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const ID = 'rumpus'
// Bound to the adaptive tier once built: it shares the sealed tier's frame, so the stated joints hold.
const SOURCE = rigTier(ID)

// --- what is stated ---------------------------------------------------------

/** TRELLIS faced the snout +z; turned 180 degrees so it points -z and +x is the creature's right. */
const YAW_DEGREES = 180

/**
 * The tail's midline (x, z) from the rump to the fan's centroid, read off section midpoints. `unbend`
 * undoes each turn at the point where the mesh makes it, so the tail comes out straight with no kink;
 * a turn spread over a stretch it was not made in bends the tube to make up for it.
 */
const TAIL_LINE = [[0.09, 0.14], [0.088, 0.18], [0.081, 0.2], [0.0725, 0.22], [0.066, 0.24], [0.0545, 0.26], [-0.11, 0.39]]
const TAIL_BLEND = 0.015

/**
 * The concept turns its face to the camera, so the mesh's head looks 43 degrees to its left and
 * rolls 4 degrees onto its left cheek, measured off the painted eyes. `unturn` turns the head and
 * its frill back about the neck (NECK, x and z) and slides it HEAD_SHIFT onto the trunk's midline, so
 * the rest pose looks straight ahead; left in, every clip inherits the turn and the jaw and crest cuts
 * fall across the face unevenly.
 */
const NECK = [0.09, -0.29], HEAD_YAW = (43.4 * Math.PI) / 180, HEAD_ROLL = (3.7 * Math.PI) / 180, ROLL_Y = 0.25, HEAD_SHIFT = -0.018

/** Body joints, root first. `tip` ends a bone whose joint has several children. */
const BODY = [
  { name: 'Hips', parent: null, at: [0.09, 0.17, -0.04] },
  { name: 'Spine', parent: 'Hips', at: [0.09, 0.18, -0.14] },
  { name: 'Chest', parent: 'Spine', at: [0.09, 0.19, -0.25], tip: [0.09, 0.21, -0.3] },
  { name: 'Neck', parent: 'Chest', at: [0.09, 0.22, -0.3] },
  { name: 'Head', parent: 'Neck', at: [0.09, 0.28, -0.36], tip: [0.09, 0.28, -0.53] },
  { name: 'Tail', parent: 'Hips', at: [0.09, 0.15, 0.03] },
  { name: 'Tail1', parent: 'Tail', at: [0.09, 0.12, 0.1] },
  { name: 'Tail2', parent: 'Tail1', at: [0.09, 0.09, 0.16] },
  { name: 'Tail3', parent: 'Tail2', at: [0.09, 0.065, 0.21] },
  { name: 'Tail4', parent: 'Tail3', at: [0.09, 0.05, 0.26], tip: [0.09, 0.04, 0.47] },
]

/**
 * Extras that pose clips drive by name. The jaw hinges at the mouth corners and the cut follows the
 * painted tooth band, JAW_LINE (z, y), which dips to the snout and drops behind the corners. The crest is the feather
 * ruff above CREST_Y; its left and right thirds hang off CrestL and CrestR so a clip can fan them.
 */
const EXTRAS = [
  { name: 'Jaw', parent: 'Head', at: [0.09, 0.245, -0.37], tip: [0.09, 0.235, -0.53], group: 'jaw' },
  { name: 'Crest', parent: 'Head', at: [0.09, 0.34, -0.31], tip: [0.09, 0.48, -0.31], group: 'crest' },
  { name: 'CrestL', parent: 'Crest', at: [0.04, 0.37, -0.31], tip: [-0.07, 0.44, -0.31], group: 'crest' },
  { name: 'CrestR', parent: 'Crest', at: [0.14, 0.37, -0.31], tip: [0.25, 0.44, -0.31], group: 'crest' },
]
const JAW_LINE = [[-0.34, 0.215], [-0.38, 0.27], [-0.44, 0.272], [-0.5, 0.26], [-0.53, 0.252]], JAW_BACK = -0.33
const CREST_Y = 0.35

/** Each leg body to toes: shoulder/hip inside the flank, elbow/knee, wrist/ankle near the floor, foot under the palm, `toe` the front of the paw. The legs stand as near-vertical columns. */
const LEGS = [
  { id: 'frontLeft', tag: 'FL', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[0.03, 0.18, -0.28], [-0.005, 0.115, -0.26], [-0.005, 0.045, -0.275], [-0.02, 0.015, -0.33]], toe: [-0.03, 0.01, -0.385] },
  { id: 'frontRight', tag: 'FR', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[0.15, 0.18, -0.28], [0.185, 0.115, -0.26], [0.185, 0.045, -0.275], [0.2, 0.015, -0.33]], toe: [0.21, 0.01, -0.385] },
  { id: 'hindLeft', tag: 'HL', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[0.03, 0.17, -0.04], [-0.01, 0.11, -0.04], [-0.015, 0.045, 0.0], [-0.035, 0.015, -0.03]], toe: [-0.05, 0.01, -0.085] },
  { id: 'hindRight', tag: 'HR', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[0.15, 0.17, -0.04], [0.19, 0.11, -0.04], [0.195, 0.045, 0.0], [0.215, 0.015, -0.03]], toe: [0.23, 0.01, -0.083] },
]

/** A vertex is fully leg once it is LEG_INSET + FADE out past its shoulder/hip (along that leg's outward heading) and within LEG_REACH of the leg's bones. */
const LEG_INSET = -0.01, LEG_REACH = 0.05, FADE = 0.03
/**
 * The paws spread wider than their bones reach and under the body, whose belly never dips below
 * y 0.087: anything under PAW_Y within PAW_R of a foot is that leg's. Below SOLE_Y it is rigidly the
 * Foot's, so the planted sole cannot shear between wrist and elbow.
 */
const PAW_Y = 0.06, PAW_R = 0.1, SOLE_Y = 0.025

// --- the skeleton -----------------------------------------------------------

const mean = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length)
const r6 = (v) => Math.round(v * 1e6) / 1e6
const legJoint = (leg, i) => `${leg.parts[i]}.${leg.tag}`

function buildJoints() {
  const joints = [...BODY.map((j) => ({ ...j, group: 'body' })), ...EXTRAS]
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

const toLeg = (p, leg) => Math.min(...[...leg.at, leg.toe].slice(1).map((b, i) => toSegment(p, leg.at[i], b)))
/** The horizontal unit heading from a leg's top joint out to its elbow or knee. */
const outward = (leg) => { const d = sub3(leg.at[1], leg.at[0]); d[1] = 0; const n = Math.hypot(...d); return d.map((x) => x / n) }

const pawOf = (p) => LEGS.find((l) => Math.hypot(p[0] - l.at[3][0], p[2] - l.at[3][2]) < PAW_R)

function legShare(p) {
  const [leg, d] = LEGS.map((l) => [l, toLeg(p, l)]).sort((a, b) => a[1] - b[1])[0]
  const out = dot3(sub3(p, leg.at[0]), outward(leg))
  const share = smooth((out - LEG_INSET) / FADE) * smooth((LEG_REACH + FADE - d) / FADE)
  const paw = pawOf(p)
  const pawShare = paw ? smooth((PAW_Y + 0.01 - p[1]) / 0.02) : 0
  return pawShare > share ? [`leg.${paw.tag}`, pawShare] : [`leg.${leg.tag}`, share]
}

function jawLineAt(z) {
  const k = JAW_LINE.findIndex(([lz]) => lz <= z)
  if (k <= 0) return JAW_LINE[k < 0 ? JAW_LINE.length - 1 : 0][1]
  const [[z0, y0], [z1, y1]] = [JAW_LINE[k - 1], JAW_LINE[k]]
  return y0 + ((z - z0) / (z1 - z0)) * (y1 - y0)
}
const jawShare = ([, y, z]) => smooth((JAW_BACK - z) / 0.03) * smooth((jawLineAt(z) - y) / 0.012 + 0.5) * smooth((y - 0.12) / 0.03)
/** [Crest, CrestL, CrestR] shares, summing to how much of the vertex is crest. */
function crestShares([x, y]) {
  const c = smooth((y - CREST_Y) / 0.03), l = smooth((0.05 - x) / 0.06), r = smooth((x - 0.13) / 0.06)
  return [c * (1 - l - r), c * l, c * r]
}

function skin(V, joints) {
  const shares = V.map(legShare)
  const body = skinWeights(V, joints, () => 'body')
  const limb = skinWeights(V, joints, (v) => (shares[v][1] > 0 ? shares[v][0] : 'body'))
  const J = new Uint8Array(V.length * 4)
  const Wt = new Float32Array(V.length * 4)
  const at = (name) => joints.findIndex((j) => j.name === name)
  const jaw = at('Jaw'), crest = ['Crest', 'CrestL', 'CrestR'].map(at)
  for (let v = 0; v < V.length; v++) {
    const w = shares[v][1]
    const mix = new Map()
    const add = (src, x) => { for (let k = 0; k < 4; k++) mix.set(src.J[v * 4 + k], (mix.get(src.J[v * 4 + k]) ?? 0) + src.Wt[v * 4 + k] * x) }
    const paw = pawOf(V[v]), sole = paw ? smooth((SOLE_Y + 0.02 - V[v][1]) / 0.02) : 0
    const extra = w > 0 ? [0, 0, 0, 0] : [jawShare(V[v]), ...crestShares(V[v])]
    const rest = 1 - extra.reduce((s, x) => s + x, 0)
    add(body, (1 - w) * (1 - sole) * rest)
    add(limb, w * (1 - sole))
    if (sole) { const f = at(legJoint(paw, 3)); mix.set(f, (mix.get(f) ?? 0) + sole) }
    ;[jaw, ...crest].forEach((j, k) => { if (extra[k]) mix.set(j, (mix.get(j) ?? 0) + extra[k]) })
    const top = [...mix].filter(([, x]) => x > 0.005).sort((a, b) => b[1] - a[1]).slice(0, 4)
    const total = top.reduce((s, [, x]) => s + x, 0)
    top.forEach(([j, x], k) => { J[v * 4 + k] = j; Wt[v * 4 + k] = x / total })
  }
  return { J, Wt, shares, jaw: V.filter((p) => jawShare(p) > 0.5).length, crest: V.filter((p) => crestShares(p).reduce((s, x) => s + x) > 0.5).length }
}

/** Straightens the tail along TAIL_LINE, positions and normals; each turn blends over TAIL_BLEND either side of its point. */
function unbend(V, N) {
  const line = TAIL_LINE.map((p) => [...p])
  const heading = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1])
  const turn = (p, a, about) => {
    const c = Math.cos(a), s = Math.sin(a), x = p[0] - about[0], z = p[2] - about[1]
    p[0] = about[0] + x * c + z * s
    p[2] = about[1] - x * s + z * c
  }
  for (let k = 1; k < line.length - 1; k++) {
    const undo = heading(line[k - 1], line[k]) - heading(line[k], line[k + 1])
    const [cx, cz] = line[k]
    const h = heading(line[k - 1], line[k]), dir = [Math.sin(h), Math.cos(h)]
    const past = (x, z) => smooth(((x - cx) * dir[0] + (z - cz) * dir[1] + TAIL_BLEND) / (2 * TAIL_BLEND))
    V.forEach((p, i) => {
      const a = p[2] > 0.1 ? undo * past(p[0], p[2]) : 0
      if (!a) return
      turn(p, a, line[k])
      turn(N[i], a, [0, 0])
    })
    for (const q of line.slice(k + 1)) { const p = [q[0], 0, q[1]]; turn(p, undo, line[k]); q[0] = p[0]; q[1] = p[2] }
  }
}

/** How much of a vertex turns with the head: past the neck above the throat, or the frill above the back behind it. The frill's blend is tall because its rear swings ~6 cm. */
const headShare = ([, y, z]) => Math.max(
  smooth((NECK[1] + 0.03 - z) / 0.06) * smooth((y - 0.13) / 0.03),
  smooth((y - 0.24) / 0.1) * smooth((-0.06 - z) / 0.08),
)

/** Turns the head and frill back to face -z and levels the eyes, positions and normals. */
function unturn(V, N) {
  const cy = Math.cos(-HEAD_YAW), sy = Math.sin(-HEAD_YAW), cr = Math.cos(HEAD_ROLL), sr = Math.sin(HEAD_ROLL)
  V.forEach((p, i) => {
    const w = headShare(p)
    if (!w) return
    for (const [v, o] of [[p, [NECK[0], ROLL_Y, NECK[1]]], [N[i], [0, 0, 0]]]) {
      const [x, y, z] = [v[0] - o[0], v[1] - o[1], v[2] - o[2]]
      const tx = x * cy + z * sy, tz = -x * sy + z * cy
      const t = [o[0] + tx * cr + y * sr + (v === p ? HEAD_SHIFT : 0), o[1] - tx * sr + y * cr, o[2] + tz]
      for (let k = 0; k < 3; k++) v[k] += (t[k] - v[k]) * w
    }
    const n = Math.hypot(...N[i])
    for (let k = 0; k < 3; k++) N[i][k] /= n
  })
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
    unclaimed: EXTRAS.map((j) => j.name),
    ...(existing?.clipTweaks ? { clipTweaks: existing.clipTweaks } : {}),
  }
}

// --- main -------------------------------------------------------------------

/** The source tier in the rig's frame, tail straightened and head turned to the front: what binds. */
export function restMesh() {
  const mesh = loadMesh(path.join(workDir(ID), SOURCE))
  const c = Math.cos((YAW_DEGREES * Math.PI) / 180), s = Math.sin((YAW_DEGREES * Math.PI) / 180)
  for (const arr of [mesh.V, mesh.N]) {
    for (const p of arr) [p[0], p[2]] = [p[0] * c + p[2] * s, -p[0] * s + p[2] * c]
  }
  unbend(mesh.V, mesh.N)
  unturn(mesh.V, mesh.N)
  return mesh
}

export function rigRumpus({ write = true } = {}) {
  const dir = workDir(ID)
  const mesh = restMesh()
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
  const { joints, map, skin: { shares, jaw, crest }, vertices } = rigRumpus({ write: !probe })
  const tally = new Map()
  for (const [g, w] of shares) if (w > 0.5) tally.set(g, (tally.get(g) ?? 0) + 1)
  console.log(`${ID}: ${vertices} vertices, ${joints.length} joints`)
  console.log(`  mostly-leg vertices ${[...tally].map(([g, n]) => `${g}:${n}`).join(' ')}  jaw ${jaw}  crest ${crest}`)
  console.log(`  ground ${map.ground}  height ${map.height}  wheelbase ${map.wheelbase}`)
  if (probe) console.log('\n(nothing written; drop --probe to write rig-fixed.glb and rig-map.json)')
  else console.log(`\nwrote ${path.relative(ROOT, path.join(workDir(ID), 'rig-fixed.glb'))} and rig-map.json`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
