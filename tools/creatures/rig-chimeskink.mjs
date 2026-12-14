/**
 * Author the chimeskink's skeleton by eye and bind its 2000-triangle tier to it.
 *
 *   node tools/creatures/rig-chimeskink.mjs            writes rig-fixed.glb and rig-map.json
 *   node tools/creatures/rig-chimeskink.mjs --probe    prints what it found, writes nothing
 *
 * Every joint is STATED, read off orthographic renders of `meshes/0-lod1.glb` (the
 * sealed 2000 tier, design/43-remesh.md) as rig-stag.mjs does. The mesh is one
 * sealed island standing mid-stride, so no leg mirrors another and the skin
 * cannot be split by island: a sprawler's legs leave the body SIDEWAYS, so a
 * vertex is leg by how far it sits out from the midline, not by height.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadMesh, skinWeights, writeRig } from './rig-spider.mjs'
import { rigTier, workDir } from './workspace.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const ID = 'chimeskink'
// Bound to the adaptive tier once built: it shares the sealed tier's frame, so the stated joints hold.
const SOURCE = rigTier(ID)

// --- what is stated ---------------------------------------------------------

/** Snout at -z, so +x is the creature's right. The trunk's midline sits at x = MID_X. */
const MID_X = -0.04

/** Body joints, root first. `tip` ends a bone whose joint has several children. */
const BODY = [
  { name: 'Hips', parent: null, at: [-0.035, 0.12, 0.03] },
  { name: 'Spine', parent: 'Hips', at: [-0.04, 0.13, -0.07] },
  { name: 'Chest', parent: 'Spine', at: [-0.04, 0.13, -0.2], tip: [-0.045, 0.135, -0.3] },
  { name: 'Neck', parent: 'Chest', at: [-0.045, 0.135, -0.3] },
  { name: 'Head', parent: 'Neck', at: [-0.06, 0.15, -0.38], tip: [-0.078, 0.15, -0.5] },
  { name: 'Tail', parent: 'Hips', at: [-0.03, 0.1, 0.12] },
  { name: 'Tail1', parent: 'Tail', at: [-0.03, 0.075, 0.22] },
  { name: 'Tail2', parent: 'Tail1', at: [0, 0.055, 0.32] },
  { name: 'Tail3', parent: 'Tail2', at: [0, 0.05, 0.42], tip: [-0.1, 0.04, 0.52] },
]

/** Each leg body to toes: shoulder at the flank, elbow/knee at the high bend, wrist/ankle at the ground, foot under the palm, `toes` the tips of the toe fan, middle toe first. */
const LEGS = [
  { id: 'frontLeft', tag: 'FL', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[-0.1, 0.11, -0.215], [-0.195, 0.065, -0.165], [-0.255, 0.03, -0.225], [-0.29, 0.012, -0.255]], toes: [[-0.33, 0.012, -0.27], [-0.35, 0.012, -0.21], [-0.27, 0.012, -0.3]] },
  { id: 'frontRight', tag: 'FR', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[0.02, 0.11, -0.21], [0.125, 0.07, -0.205], [0.13, 0.03, -0.31], [0.16, 0.025, -0.36]], toes: [[0.17, 0.015, -0.41], [0.1, 0.025, -0.425], [0.21, 0.015, -0.33]] },
  { id: 'hindLeft', tag: 'HL', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[-0.1, 0.1, 0.02], [-0.175, 0.065, 0.045], [-0.235, 0.03, 0.04], [-0.285, 0.017, 0.07]], toes: [[-0.34, 0.012, 0.09], [-0.31, 0.012, 0.11], [-0.35, 0.012, 0.06]] },
  { id: 'hindRight', tag: 'HR', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[0.02, 0.1, 0], [0.115, 0.065, 0], [0.175, 0.03, 0.01], [0.225, 0.017, 0.015]], toes: [[0.26, 0.012, 0.02], [0.24, 0.012, 0.06], [0.25, 0.012, -0.01]] },
]

/**
 * A vertex is fully leg once it is BODY_HALF + FADE out from the midline and within LEG_REACH of that leg's bones.
 * LEG_REACH has to cover the thick heels and the right forepaw's inner edge, or those fall to the nearest body bone (tail, head).
 */
const BODY_HALF = 0.06, LEG_REACH = 0.07, FADE = 0.03, SMOOTH_PASSES = 3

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
      ...(i === 3 ? { tip: leg.toes[0] } : {}),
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

const toLeg = (p, leg) => Math.min(...[0, 1, 2].map((i) => toSegment(p, leg.at[i], leg.at[i + 1])),
  ...leg.toes.map((t) => toSegment(p, leg.at[3], t)))

/** How much of one vertex each leg moves, in LEGS order: out from the midline and within reach of that leg's bones. */
function legShares(p) {
  const out = smooth((Math.abs(p[0] - MID_X) - BODY_HALF) / FADE)
  const w = LEGS.map((l) => out * smooth((LEG_REACH + FADE - toLeg(p, l)) / FADE))
  const sum = w.reduce((s, x) => s + x, 0)
  return sum > 1 ? w.map((x) => x / sum) : w
}

/**
 * Blur each leg's share across the surface, so the hand-off from flank to leg spans
 * a few triangles instead of one edge that tears when the shoulder swings, and a
 * flank vertex between two legs fades through the body rather than flipping from
 * one leg to the other. UV seams split vertices, so neighbours are found on the
 * position-welded surface.
 */
function smoothShares(V, I, shares, passes = SMOOTH_PASSES) {
  const weld = new Map(), id = V.map((p) => {
    const k = p.map((x) => Math.round(x * 1e5)).join()
    if (!weld.has(k)) weld.set(k, weld.size)
    return weld.get(k)
  })
  const near = Array.from({ length: weld.size }, () => new Set())
  for (let t = 0; t < I.length; t += 3) {
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { near[id[I[t + a]]].add(id[I[t + b]]); near[id[I[t + b]]].add(id[I[t + a]]) }
  }
  let at = new Array(weld.size)
  V.forEach((_, v) => { at[id[v]] = shares[v] })
  for (let pass = 0; pass < passes; pass++) {
    at = at.map((w, u) => {
      const ns = [...near[u]]
      return w.map((x, i) => (x + ns.reduce((s, n) => s + at[n][i], 0) / ns.length) / 2)
    })
  }
  return V.map((_, v) => at[id[v]])
}

function skin(V, I, joints) {
  const shares = smoothShares(V, I, V.map(legShares))
  const body = skinWeights(V, joints, () => 'body')
  const limbs = LEGS.map((l) => skinWeights(V, joints, () => `leg.${l.tag}`))
  const J = new Uint8Array(V.length * 4)
  const Wt = new Float32Array(V.length * 4)
  for (let v = 0; v < V.length; v++) {
    const parts = [[body, 1 - shares[v].reduce((s, x) => s + x, 0)], ...limbs.map((l, i) => [l, shares[v][i]])]
    const mix = new Map()
    for (const [src, w] of parts) {
      for (let k = 0; k < 4; k++) mix.set(src.J[v * 4 + k], (mix.get(src.J[v * 4 + k]) ?? 0) + src.Wt[v * 4 + k] * w)
    }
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
    note: `Authored by tools/creatures/rig-chimeskink.mjs from ${SOURCE}, not detected. Re-run that tool to rebuild the rig and this map together.`,
    plan: 'lizard',
    frame: { forward: [0, 0, -1], lateral: [-1, 0, 0], centre: centre.map(r6), yawDegrees: -90 },
    ground: r6(ground),
    height: r6(height),
    wheelbase: r6(Math.max(...fore) - Math.min(...fore)),
    spine: ['Hips', 'Spine', 'Chest'],
    head: ['Neck', 'Head'],
    tail: ['Tail', 'Tail1', 'Tail2', 'Tail3'],
    legs,
    unclaimed: [],
    ...(existing?.tweakNote ? { tweakNote: existing.tweakNote } : {}),
    ...(existing?.clipTweaks ? { clipTweaks: existing.clipTweaks } : {}),
  }
}

// --- main -------------------------------------------------------------------

export function rigChimeskink({ write = true } = {}) {
  const dir = workDir(ID)
  const mesh = loadMesh(path.join(dir, SOURCE))
  const joints = buildJoints()
  const weights = skin(mesh.V, mesh.I, joints)
  const mapFile = path.join(dir, 'rig-map.json')
  const existing = fs.existsSync(mapFile) ? JSON.parse(fs.readFileSync(mapFile, 'utf8')) : null
  const map = buildMap(joints, existing)
  if (write) {
    writeRig(path.join(dir, 'rig-fixed.glb'), mesh, joints, weights, ID)
    fs.writeFileSync(mapFile, JSON.stringify(map, null, 2))
  }
  return { joints, map, skin: weights, vertices: mesh.V.length, mesh }
}

function main() {
  const probe = process.argv.includes('--probe')
  const { joints, map, skin: { shares }, vertices } = rigChimeskink({ write: !probe })
  const tally = new Map()
  for (const w of shares) w.forEach((x, i) => { if (x > 0) tally.set(`leg.${LEGS[i].tag}`, (tally.get(`leg.${LEGS[i].tag}`) ?? 0) + 1) })
  console.log(`${ID}: ${vertices} vertices, ${joints.length} joints`)
  console.log(`  leg-weighted vertices ${[...tally].map(([g, n]) => `${g}:${n}`).join(' ')}`)
  console.log(`  ground ${map.ground}  height ${map.height}  wheelbase ${map.wheelbase}`)
  if (probe) console.log('\n(nothing written; drop --probe to write rig-fixed.glb and rig-map.json)')
  else console.log(`\nwrote ${path.relative(ROOT, path.join(workDir(ID), 'rig-fixed.glb'))} and rig-map.json`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
