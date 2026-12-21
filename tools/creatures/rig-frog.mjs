/**
 * The frog's rig: the bogpip's 1000-triangle mesh on sixteen bones of its own, for ship-frog.mjs to bake clips on.
 *
 * The source rig (work/bogpip/rigged.glb) binds the thighs to the hips, so its hind legs cannot unfold; only its mesh is
 * used. The mesh was modelled sitting: a thigh is a relief on the flank, open on its inner side, so a hind leg must unfold
 * in its own upright plane, which keeps the relief facing out (ship-frog.mjs `pitch`).
 *
 * A bone is `{ name, parent, at, path, r }`: it turns about `at`, and holds the skin near `path` (a polyline) of radius `r`.
 * All in the shipped frame: facing +X, feet on y = 0, centred over the origin.
 */

import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { readAccessor, readGlb } from './apply-rig-edit.mjs'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'work/bogpip/rigged.glb')
const TIER = 'tier1000'

// Right-side limbs (+Z); the left ones mirror them.
const LIMBS = {
  Thigh: { parent: 'Hips', at: [-0.27, 0.25, 0.17], path: [[-0.25, 0.25, 0.18], [-0.12, 0.23, 0.22]], r: 0.07 },
  Shin: { parent: 'Thigh', at: [-0.1, 0.18, 0.23], path: [[-0.12, 0.17, 0.24], [-0.44, 0.14, 0.23]], r: 0.05 },
  Foot: { parent: 'Shin', at: [-0.46, 0.13, 0.22], path: [[-0.44, 0.07, 0.23], [-0.36, 0.02, 0.24], [-0.15, 0.02, 0.27]], r: 0.035 },
  Arm: { parent: 'Chest', at: [0.16, 0.36, 0.16], path: [[0.16, 0.33, 0.18], [0.13, 0.19, 0.22]], r: 0.06 },
  Forearm: { parent: 'Arm', at: [0.13, 0.16, 0.22], path: [[0.14, 0.14, 0.22], [0.23, 0.06, 0.2]], r: 0.045 },
  Hand: { parent: 'Forearm', at: [0.25, 0.05, 0.2], path: [[0.27, 0.03, 0.2], [0.34, 0.02, 0.25]], r: 0.035 },
}
const mirror = ([x, y, z]) => [x, y, -z]
export const BONES = [
  { name: 'Hips', parent: null, at: [-0.15, 0.28, 0], path: [[-0.3, 0.26, 0], [-0.05, 0.3, 0]], r: 0.19 },
  { name: 'Chest', parent: 'Hips', at: [0.02, 0.33, 0], path: [[0.05, 0.32, 0], [0.22, 0.38, 0]], r: 0.17 },
  { name: 'Head', parent: 'Chest', at: [0.24, 0.46, 0], path: [[0.32, 0.5, 0], [0.42, 0.47, 0]], r: 0.12 },
  { name: 'Throat', parent: 'Chest', at: [0.27, 0.38, 0], path: [[0.3, 0.33, 0]], r: 0.1 },
  ...['R', 'L'].flatMap((side) => Object.entries(LIMBS).map(([name, b]) => ({
    ...b,
    name: `${name}.${side}`,
    parent: b.parent in LIMBS ? `${b.parent}.${side}` : b.parent,
    at: side === 'R' ? b.at : mirror(b.at),
    path: side === 'R' ? b.path : b.path.map(mirror),
  }))),
]

/** How much further than its nearest bone's skin another bone's may be and still hold a share of a vertex, metres in mesh units. */
const BAND = 0.05

function distTo(p, line) {
  if (line.length === 1) return p.distanceTo(new THREE.Vector3(...line[0]))
  let best = Infinity
  for (let i = 0; i + 1 < line.length; i++) {
    best = Math.min(best, new THREE.Line3(new THREE.Vector3(...line[i]), new THREE.Vector3(...line[i + 1])).closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p))
  }
  return best
}

/** Four influences for a vertex: each bone by how near its skin is, within BAND of the nearest. */
function weigh(p) {
  const gaps = BONES.map((b, i) => ({ i, gap: distTo(p, b.path) - b.r }))
  const least = Math.min(...gaps.map((g) => g.gap))
  const held = gaps.map((g) => ({ i: g.i, w: Math.max(0, 1 - (g.gap - least) / BAND) ** 2 })).filter((g) => g.w > 0).sort((a, b) => b.w - a.w).slice(0, 4)
  const total = held.reduce((sum, g) => sum + g.w, 0)
  return held.map((g) => ({ i: g.i, w: g.w / total }))
}

/** `{ json, bin, prim, mesh }`: the source file (for its colour map) and the mesh in the shipped frame on BONES. */
export function loadFrog() {
  const { json, bin } = readGlb(SRC)
  const node = json.nodes.find((n) => n.name === TIER)
  if (!node) throw new Error(`${SRC}: no node ${TIER}`)
  const prim = json.meshes[node.mesh].primitives[0]
  const read = (name) => Float32Array.from(readAccessor(json, bin, prim.attributes[name]))
  const positions = read('POSITION')
  const box = new THREE.Box3().setFromArray(positions)
  const shift = [-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2]
  const n = positions.length / 3
  const joints = new Uint16Array(n * 4), weights = new Float32Array(n * 4)
  for (let v = 0; v < n; v++) {
    for (let a = 0; a < 3; a++) positions[v * 3 + a] += shift[a]
    weigh(new THREE.Vector3().fromArray(positions, v * 3)).forEach(({ i, w }, k) => { joints[v * 4 + k] = i; weights[v * 4 + k] = w })
  }
  return { json, bin, prim, mesh: { positions, normals: read('NORMAL'), uvs: read('TEXCOORD_0'), indices: Uint32Array.from(readAccessor(json, bin, prim.indices)), joints, weights } }
}
