/**
 * Author the Lithian's skeleton by eye and bind its 2000-triangle tier to it.
 *
 *   node tools/creatures/rig-lithian.mjs            writes rig-fixed.glb and rig-map.json
 *   node tools/creatures/rig-lithian.mjs --probe    prints what it found, writes nothing
 *
 * Every joint is STATED, read off orthographic renders of `meshes/0-lod1.glb` (the
 * sealed 2000 tier, design/43-remesh.md) turned by YAW_DEGREES, as rig-stag.mjs
 * does. The legs are short pillars under a wide rock shell, so a vertex is leg
 * only below the belly line: anything higher stays on the spine and the shell
 * moves as one slab, which is what lets the rest poses pass for a boulder.
 * Before binding, lithian-mouth.mjs cuts the mouth and adds its caps;
 * the lower lip goes to Jaw and the mouth's darkness rides on marker joints.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readAccessor } from './apply-rig-edit.mjs'
import { cutMouth, jawShare } from './lithian-mouth.mjs'
import { loadMesh, skinWeights, writeRig } from './rig-spider.mjs'
import { rigTier, workDir } from './workspace.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const ID = 'lithian'
// Bound to the adaptive tier once built: it shares the sealed tier's frame, so the stated joints hold.
const SOURCE = rigTier(ID)

// --- what is stated ---------------------------------------------------------

/** Turns the mesh about +y so the snout points -z and the midline sits near x = MID_X. */
const YAW_DEGREES = 222.3
const MID_X = -0.01

/** Body joints, root first. `tip` ends a bone whose joint has several children. */
const BODY = [
  { name: 'Hips', parent: null, at: [-0.01, 0.15, 0.1] },
  { name: 'Spine', parent: 'Hips', at: [-0.01, 0.17, -0.05] },
  { name: 'Chest', parent: 'Spine', at: [-0.01, 0.19, -0.25], tip: [-0.01, 0.18, -0.38] },
  { name: 'Neck', parent: 'Chest', at: [-0.01, 0.18, -0.38] },
  { name: 'Head', parent: 'Neck', at: [-0.01, 0.16, -0.46], tip: [-0.015, 0.15, -0.65] },
  { name: 'Tail', parent: 'Hips', at: [-0.01, 0.13, 0.2] },
  { name: 'Tail1', parent: 'Tail', at: [-0.01, 0.11, 0.32] },
  { name: 'Tail2', parent: 'Tail1', at: [-0.005, 0.09, 0.44] },
  { name: 'Tail3', parent: 'Tail2', at: [0, 0.065, 0.55], tip: [0.01, 0.025, 0.66] },
]

/** The jaw, hinged at the mouth corners, and markers that never move off their parent. */
const EXTRAS = [
  { name: 'Jaw', parent: 'Head', at: [-0.01, 0.14, -0.485], tip: [-0.01, 0.125, -0.64], group: 'jaw' },
  { name: 'Palate', parent: 'Head', at: [-0.01, 0.16, -0.56], group: 'mark' },
  { name: 'Tongue', parent: 'Jaw', at: [-0.01, 0.13, -0.56], group: 'mark' },
]
const MARK_PARENT = { palate: ['Palate', 'Head'], tongue: ['Tongue', 'Jaw'] }

/** Each leg body to toes: shoulder under the shell, elbow/knee where the pillar bulges out, wrist/ankle low, foot on the ground. */
const LEGS = [
  { id: 'frontLeft', tag: 'FL', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[-0.08, 0.16, -0.3], [-0.16, 0.11, -0.3], [-0.11, 0.035, -0.32], [-0.1, 0.008, -0.35]] },
  { id: 'frontRight', tag: 'FR', attach: 'Chest', parts: ['Shoulder', 'Elbow', 'Wrist', 'Foot'], at: [[0.06, 0.16, -0.3], [0.14, 0.11, -0.3], [0.12, 0.035, -0.32], [0.125, 0.008, -0.35]] },
  { id: 'hindLeft', tag: 'HL', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[-0.07, 0.15, 0.08], [-0.14, 0.1, 0.06], [-0.11, 0.035, 0.11], [-0.11, 0.008, 0.13]] },
  { id: 'hindRight', tag: 'HR', attach: 'Hips', parts: ['Hip', 'Knee', 'Ankle', 'Foot'], at: [[0.05, 0.15, 0.08], [0.12, 0.1, 0.06], [0.1, 0.035, 0.1], [0.1, 0.008, 0.12]] },
]

/** A vertex is fully leg once it is below LEG_TOP - FADE, BODY_HALF + FADE out from the midline, and within LEG_REACH of that leg's bones. */
const LEG_TOP = 0.13, BODY_HALF = 0.02, LEG_REACH = 0.05, FADE = 0.03

// --- the skeleton -----------------------------------------------------------

const mean = (pts) => [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length)
const r6 = (v) => Math.round(v * 1e6) / 1e6
const legJoint = (leg, i) => `${leg.parts[i]}.${leg.tag}`

function buildJoints() {
  const joints = [...BODY.map((j) => ({ ...j, group: 'body' })), ...EXTRAS.map((j) => ({ ...j }))]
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

/** [limb group, share] for one vertex: the nearest leg, and how much of the vertex it moves. */
function legShare(p) {
  const [leg, d] = LEGS.map((l) => [l, toLeg(p, l)]).sort((a, b) => a[1] - b[1])[0]
  const out = Math.abs(p[0] - MID_X)
  return [`leg.${leg.tag}`, smooth((LEG_TOP - p[1]) / FADE) * smooth((out - BODY_HALF) / FADE) * smooth((LEG_REACH + FADE - d) / FADE)]
}

function skin(V, joints, mouth) {
  const at = (name) => joints.findIndex((j) => j.name === name)
  const jaw = at('Jaw')
  const shares = V.map(legShare)
  const body = skinWeights(V, joints, () => 'body')
  const limb = skinWeights(V, joints, (v) => (shares[v][1] > 0 ? shares[v][0] : 'body'))
  const J = new Uint8Array(V.length * 4)
  const Wt = new Float32Array(V.length * 4)
  for (let v = 0; v < V.length; v++) {
    const w = shares[v][1]
    const mix = new Map()
    for (let k = 0; k < 4; k++) {
      mix.set(body.J[v * 4 + k], (mix.get(body.J[v * 4 + k]) ?? 0) + body.Wt[v * 4 + k] * (1 - w))
      mix.set(limb.J[v * 4 + k], (mix.get(limb.J[v * 4 + k]) ?? 0) + limb.Wt[v * 4 + k] * w)
    }
    const m = mouth.mark[v]
    if (m) {
      mix.clear()
      const [marker, parent] = MARK_PARENT[m].map(at)
      mix.set(marker, mouth.amount[v])
      mix.set(parent, 1 - mouth.amount[v])
    } else {
      const j = jawShare(V[v], mouth.part[v])
      if (j > 0) {
        for (const [k, x] of mix) mix.set(k, x * (1 - j))
        mix.set(jaw, (mix.get(jaw) ?? 0) + j)
      }
    }
    const top = [...mix].filter(([, x]) => x > 0.005).sort((a, b) => b[1] - a[1]).slice(0, 4)
    const total = top.reduce((s, [, x]) => s + x, 0)
    top.forEach(([j, x], k) => { J[v * 4 + k] = j; Wt[v * 4 + k] = x / total })
  }
  return { J, Wt, shares, jaw: V.filter((p, v) => !mouth.mark[v] && jawShare(p, mouth.part[v]) > 0.5).length }
}

// --- the rig map ------------------------------------------------------------

function buildMap(joints, existing) {
  const body = joints.filter((j) => !EXTRAS.some((e) => e.name === j.name))
  const ys = body.map((j) => j.at[1])
  const ground = Math.min(...ys), height = Math.max(...ys) - ground
  const centre = mean(body.map((j) => j.at))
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
    note: `Authored by tools/creatures/rig-lithian.mjs from ${SOURCE}, not detected. Re-run that tool to rebuild the rig and this map together.`,
    plan: 'lithian',
    frame: { forward: [0, 0, -1], lateral: [-1, 0, 0], centre: centre.map(r6), yawDegrees: -90 },
    ground: r6(ground),
    height: r6(height),
    wheelbase: r6(Math.max(...fore) - Math.min(...fore)),
    spine: ['Hips', 'Spine', 'Chest'],
    head: ['Neck', 'Head'],
    tail: ['Tail', 'Tail1', 'Tail2', 'Tail3'],
    legs,
    unclaimed: EXTRAS.map((j) => j.name),
    ...(existing?.tweakNote ? { tweakNote: existing.tweakNote } : {}),
    ...(existing?.clipTweaks ? { clipTweaks: existing.clipTweaks } : {}),
  }
}

// --- main -------------------------------------------------------------------

export function rigLithian({ write = true } = {}) {
  const dir = workDir(ID)
  const mesh = loadMesh(path.join(dir, SOURCE))
  const c = Math.cos((YAW_DEGREES * Math.PI) / 180), s = Math.sin((YAW_DEGREES * Math.PI) / 180)
  for (const arr of [mesh.V, mesh.N]) {
    for (const p of arr) [p[0], p[2]] = [p[0] * c + p[2] * s, -p[0] * s + p[2] * c]
  }
  const UV = readAccessor(mesh.json, mesh.bin, mesh.prim.attributes.TEXCOORD_0)
  const mouth = cutMouth({ V: mesh.V, N: mesh.N, UV: Array.from({ length: UV.length / 2 }, (_, i) => [UV[2 * i], UV[2 * i + 1]]), I: mesh.I }, MID_X)
  Object.assign(mesh, { V: mouth.V, N: mouth.N, UV: mouth.UV.flat(), I: mouth.I })
  const joints = buildJoints()
  const weights = skin(mesh.V, joints, mouth)
  const mapFile = path.join(dir, 'rig-map.json')
  const existing = fs.existsSync(mapFile) ? JSON.parse(fs.readFileSync(mapFile, 'utf8')) : null
  const map = buildMap(joints, existing)
  if (write) {
    writeRig(path.join(dir, 'rig-fixed.glb'), mesh, joints, weights, ID)
    fs.writeFileSync(mapFile, JSON.stringify(map, null, 2))
  }
  return { joints, map, skin: weights, vertices: mesh.V.length, mesh, mouth }
}

function main() {
  const probe = process.argv.includes('--probe')
  const { joints, map, skin: { shares, jaw }, vertices, mouth } = rigLithian({ write: !probe })
  const tally = new Map()
  for (const [g, w] of shares) if (w > 0) tally.set(g, (tally.get(g) ?? 0) + 1)
  console.log(`${ID}: ${vertices} vertices, ${joints.length} joints`)
  console.log(`  leg-weighted vertices ${[...tally].map(([g, n]) => `${g}:${n}`).join(' ')}  jaw ${jaw}`)
  console.log(`  mouth ${mouth.I.length / 3} triangles, marked ${['palate', 'tongue'].map((m) => `${m}:${mouth.mark.filter((x) => x === m).length}`).join(' ')}`)
  console.log(`  ground ${map.ground}  height ${map.height}  wheelbase ${map.wheelbase}`)
  if (probe) console.log('\n(nothing written; drop --probe to write rig-fixed.glb and rig-map.json)')
  else console.log(`\nwrote ${path.relative(ROOT, path.join(workDir(ID), 'rig-fixed.glb'))} and rig-map.json`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
