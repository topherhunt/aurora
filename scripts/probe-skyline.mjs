// Skyline error in Quest pixels: how far the drawn terrain's outline against the sky sits from the true one.
//
//   node scripts/probe-skyline.mjs [cameras=40] [triDeg=5.72]
//
// Each camera (half at eye height, half 50-400 m up, random heading) traces the skyline every COL_DEG across the eye
// cone: the highest elevation angle along that bearing out to MAX_R or the world edge. Truth is field.heightAt
// band-limited to one Quest pixel at each range. Drawn, three ways:
//   cell    the split rule with roughness off
//   rough   the shipped rule (quadtree-v2.js ROUGH)
//   tin     the cell rule's selection with every leaf of TIN_MIN m and up drawn as a 512-triangle greedy TIN
// Error is drawn minus true in pixels at PX_PER_DEG; negative is a skyline drawn too low (a shaved peak). Rows are
// split by the true skyline point's distance. Only the outer skyline: a near ridge against a far one is not measured.
// Field: height.png + layers.json under RELIEF_SHIPPED; the generated towns and roads are not laid.

import { readFile } from 'node:fs/promises'
import { Heightmap } from '../src/v2/height/heightmap.js'
import { V2Height, WORLD_SEED } from '../src/v2/height/field.js'
import { RELIEF_SHIPPED } from '../src/v2/height/relief.js'
import { Layers } from '../src/v2/layers/layers.js'
import { buildChunkV2 } from '../src/v2/terrain/chunk-mesh-v2.js'
import { selectNodes, nodeKey, unpackKey, inCone, EYE_HALF_ANGLE } from '../src/v2/terrain/quadtree-v2.js'
import { WORLD_SIZE, WORLD_HALF, CHUNK_RES, MAX_DEPTH } from '../src/v2/config.js'
import { Tin, orient } from './lib/tin.mjs'

const CAMERAS = Number(process.argv[2] ?? 40)
const TRI_DEG = Number(process.argv[3] ?? 5.72)
const PX_PER_DEG = 20 // Quest 2: about 1832 px across a 97 deg eye
const PX_RAD = Math.PI / 180 / PX_PER_DEG
const COL_DEG = 0.25
const MAX_R = 6000
const STEP_FRAC = 0.003
const TIN_MIN = 256
const SUB = 16
const N = CHUNK_RES * SUB + 1
const GRID_TRIS = CHUNK_RES * CHUNK_RES * 2
const BANDS = [0, 10, 150, 1000, 3000, Infinity]
const BUILD_CAM = { x: 0, y: 5000, z: 0 }

const hm = await Heightmap.read({ path: new URL('../public/world/height.png', import.meta.url), metaPath: new URL('../public/world/height.json', import.meta.url) })
const field = new V2Height({ heightmap: hm, layers: new Layers(), seed: WORLD_SEED, relief: RELIEF_SHIPPED })
const layers = Layers.deserialize(JSON.parse(await readFile(new URL('../public/world/layers.json', import.meta.url), 'utf8')))
field.setLayers(layers)

const chunks = new Map()
const info = {
  get(key) {
    let b = chunks.get(key)
    if (b === undefined) {
      const { depth, ix, iz } = unpackKey(key)
      const size = WORLD_SIZE / (1 << depth)
      const r = buildChunkV2(field, layers, { ox: -WORLD_HALF + ix * size, oz: -WORLD_HALF + iz * size, size, res: CHUNK_RES, cam: BUILD_CAM })
      b = { minY: r.minY, maxY: r.maxY, err: r.err, positions: r.positions }
      chunks.set(key, b)
    }
    return b
  },
}

// The drawn grid surface, through the mesher's shorter-diagonal split.
function gridHeight(leaf, x, z) {
  const p = info.get(leaf.key).positions
  const step = leaf.size / CHUNK_RES
  const fx = (x - leaf.x) / step, fz = (z - leaf.z) / step
  const i = Math.min(CHUNK_RES - 1, Math.max(0, Math.floor(fx))), j = Math.min(CHUNK_RES - 1, Math.max(0, Math.floor(fz)))
  const s = fx - i, t = fz - j
  const vpr = CHUNK_RES + 1
  const ha = p[(j * vpr + i) * 3 + 1], hb = p[(j * vpr + i + 1) * 3 + 1], hc = p[((j + 1) * vpr + i) * 3 + 1], hd = p[((j + 1) * vpr + i + 1) * 3 + 1]
  if (Math.abs(ha - hd) < Math.abs(hb - hc)) return s >= t ? ha + s * (hb - ha) + t * (hd - hb) : ha + t * (hc - ha) + s * (hd - hc)
  return s + t <= 1 ? ha + s * (hb - ha) + t * (hc - ha) : hd + (1 - s) * (hc - hd) + (1 - t) * (hb - hd)
}

// A leaf's TIN: built from truth at 1/SUB of its grid cell, with triangles bucketed on a CHUNK_RES grid for lookup.
const tins = new Map()
let tinMs = 0
function tinOf(leaf) {
  let m = tins.get(leaf.key)
  if (m !== undefined) return m
  const t0 = performance.now()
  const pitch = leaf.size / (N - 1)
  const T = new Float64Array(N * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) T[j * N + i] = field.heightAt(leaf.x + i * pitch, leaf.z + j * pitch, pitch)
  const tin = new Tin(T, N)
  while (tin.tris < GRID_TRIS && tin.refine());
  const buckets = Array.from({ length: CHUNK_RES * CHUNK_RES }, () => [])
  for (let t = 0; t < tin.tris; t++) {
    const xs = [0, 1, 2].map((k) => tin.px[tin.V[3 * t + k]]), ys = [0, 1, 2].map((k) => tin.py[tin.V[3 * t + k]])
    const b0 = (v) => Math.min(CHUNK_RES - 1, Math.floor(v / SUB))
    for (let by = b0(Math.min(...ys)); by <= b0(Math.max(...ys)); by++) for (let bx = b0(Math.min(...xs)); bx <= b0(Math.max(...xs)); bx++) buckets[by * CHUNK_RES + bx].push(t)
  }
  m = { tin, T, pitch, buckets }
  tins.set(leaf.key, m)
  tinMs += performance.now() - t0
  return m
}

function tinHeight(leaf, x, z) {
  const { tin, T, pitch, buckets } = tinOf(leaf)
  const u = Math.min(N - 1, Math.max(0, (x - leaf.x) / pitch)), v = Math.min(N - 1, Math.max(0, (z - leaf.z) / pitch))
  const b = Math.min(CHUNK_RES - 1, Math.floor(v / SUB)) * CHUNK_RES + Math.min(CHUNK_RES - 1, Math.floor(u / SUB))
  for (const t of buckets[b]) {
    const a = tin.V[3 * t], c1 = tin.V[3 * t + 1], c2 = tin.V[3 * t + 2]
    const ax = tin.px[a], ay = tin.py[a], bx = tin.px[c1], by = tin.py[c1], cx = tin.px[c2], cy = tin.py[c2]
    const area = orient(ax, ay, bx, by, cx, cy)
    const w0 = orient(bx, by, cx, cy, u, v) / area, w1 = orient(cx, cy, ax, ay, u, v) / area, w2 = orient(ax, ay, bx, by, u, v) / area
    if (w0 >= -1e-9 && w1 >= -1e-9 && w2 >= -1e-9) return w0 * T[ay * N + ax] + w1 * T[by * N + bx] + w2 * T[cy * N + cx]
  }
  throw new Error(`tinHeight: ${u.toFixed(2)},${v.toFixed(2)} in leaf ${leaf.key} is in no triangle`)
}

// One skyline per column: the max elevation angle along the bearing, and the range it occurs at.
function skyline(cam, heightAt) {
  const cols = Math.round((2 * EYE_HALF_ANGLE * 180) / Math.PI / COL_DEG) + 1
  const ang = new Float64Array(cols), at = new Float64Array(cols)
  for (let c = 0; c < cols; c++) {
    const a = cam.yaw - EYE_HALF_ANGLE + (c * COL_DEG * Math.PI) / 180
    const dx = Math.sin(a), dz = Math.cos(a)
    let best = -Infinity, bestR = 0
    for (let r = 1; r < MAX_R; r += Math.max(0.25, r * STEP_FRAC)) {
      const x = cam.x + dx * r, z = cam.z + dz * r
      if (Math.abs(x) >= WORLD_HALF || Math.abs(z) >= WORLD_HALF) break
      const e = Math.atan2(heightAt(x, z, r) - cam.y, r)
      if (e > best) { best = e; bestR = r }
    }
    ang[c] = best
    at[c] = bestR
  }
  return { ang, at }
}

// The drawn surface for one selection, with `far` drawing the leaves it accepts. Leaf lookup descends the tree and
// keeps the last leaf, since consecutive march samples almost always share one.
function drawn(sel, far) {
  const byKey = new Map(sel.map((n) => [n.key, n]))
  let last = null
  return (x, z) => {
    if (last === null || x < last.x || z < last.z || x >= last.x + last.size || z >= last.z + last.size) {
      last = null
      for (let d = 0; d <= MAX_DEPTH && last === null; d++) {
        const size = WORLD_SIZE / (1 << d)
        last = byKey.get(nodeKey(d, Math.floor((x + WORLD_HALF) / size), Math.floor((z + WORLD_HALF) / size))) ?? null
      }
      if (last === null) throw new Error(`no selected leaf covers ${x.toFixed(1)},${z.toFixed(1)}`)
    }
    return far && far(last) ? tinHeight(last, x, z) : gridHeight(last, x, z)
  }
}

let seed = 20261213
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
const cams = []
for (let c = 0; c < CAMERAS; c++) {
  const x = (rnd() - 0.5) * WORLD_SIZE * 0.9, z = (rnd() - 0.5) * WORLD_SIZE * 0.9
  const air = c % 2 === 1
  cams.push({ x, z, y: field.heightAt(x, z) + (air ? 50 + rnd() * 350 : 1.7), yaw: rnd() * Math.PI * 2 })
}

const VARIANTS = [
  { name: 'cell', rough: false, far: null },
  { name: 'rough', rough: true, far: null },
  { name: 'tin', rough: false, far: (leaf) => leaf.size >= TIN_MIN },
]
const errs = VARIANTS.map(() => BANDS.slice(1).map(() => []))
const tris = VARIANTS.map(() => 0)
const t0 = performance.now()
for (const cam of cams) {
  const truth = skyline(cam, (x, z, r) => field.heightAt(x, z, r * PX_RAD))
  VARIANTS.forEach((v, k) => {
    const sel = selectNodes(cam, { triDeg: TRI_DEG, info, rough: v.rough })
    for (const n of sel) if (inCone(cam, n.x, n.z, n.size, EYE_HALF_ANGLE)) tris[k] += CHUNK_RES * CHUNK_RES * 2
    const h = drawn(sel, v.far)
    const sky = skyline(cam, (x, z) => h(x, z))
    for (let c = 0; c < sky.ang.length; c++) {
      const band = BANDS.findIndex((b, i) => truth.at[c] >= b && truth.at[c] < BANDS[i + 1])
      errs[k][band].push(((sky.ang[c] - truth.ang[c]) * 180 * PX_PER_DEG) / Math.PI)
    }
  })
}

const pct = (s, p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]
const f = (v, w = 6) => v.toFixed(1).padStart(w)
console.log(`\n${cams.length} cameras (half on foot, half 50-400 m up), triDeg ${TRI_DEG}, a column every ${COL_DEG} deg across the eye cone, ${PX_PER_DEG} px/deg.`)
console.log('Skyline error = drawn minus true, in Quest pixels; negative is drawn too low. |e| columns are absolute error.')
console.log('  skyline at     rule   surface tris |  cols  mean|e|  p95|e|  p99|e|  worst low  >2px  >5px')
BANDS.slice(1).forEach((hi, b) => {
  const lo = BANDS[b]
  VARIANTS.forEach((v, k) => {
    const e = errs[k][b]
    if (e.length === 0) return
    const a = e.map(Math.abs).sort((p, q) => p - q)
    const mean = a.reduce((s, x) => s + x, 0) / a.length
    const over = (px) => `${((100 * a.filter((x) => x > px).length) / a.length).toFixed(0)}%`.padStart(5)
    const label = k === 0 ? `${lo}-${hi === Infinity ? '' : hi} m`.padEnd(12) : ''.padEnd(12)
    console.log(`  ${label} ${v.name.padStart(6)} ${String(Math.round(tris[k] / cams.length)).padStart(12)}   | ${String(e.length).padStart(5)} ${f(mean, 8)} ${f(pct(a, 0.95), 7)} ${f(pct(a, 0.99), 7)} ${f(Math.min(...e), 10)} ${over(2)} ${over(5)}`)
  })
})
console.log(`\n${chunks.size} grid chunks, ${tins.size} TIN tiles (${(tinMs / Math.max(1, tins.size)).toFixed(0)} ms each), ${((performance.now() - t0) / 1000).toFixed(0)} s`)
