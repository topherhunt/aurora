// Calibrates and prices the roughness term of the v2 split rule (quadtree-v2.js ROUGH) on the real overworld.
//
//   node scripts/probe-rough.mjs [cameras=120]
//
// 1. Does buildChunkV2's err (the quad-centre estimate) rank nodes the way their true worst error does? Spearman per
//    depth, against field.heightAt at 1/8 of the cell.
// 2. The world's err / cell per depth, which is what ROUGH.rho is read from.
// 3. A camera sweep with the rule off and on at several rho: leaves, drawn leaves, and the far field's angular error
//    (err / range over leaves past farM, in degrees). Every node knows its own bounds and err, i.e. the settled answer.
// Field: height.png + layers.json under RELIEF_SHIPPED; the generated towns and roads are not laid.

import { readFile } from 'node:fs/promises'
import { Heightmap } from '../src/v2/height/heightmap.js'
import { V2Height, WORLD_SEED } from '../src/v2/height/field.js'
import { RELIEF_SHIPPED } from '../src/v2/height/relief.js'
import { Layers } from '../src/v2/layers/layers.js'
import { buildChunkV2 } from '../src/v2/terrain/chunk-mesh-v2.js'
import { selectNodes, nodeRange, inCone, unpackKey, ROUGH, ERR_MIN_CELL, EYE_HALF_ANGLE } from '../src/v2/terrain/quadtree-v2.js'
import { WORLD_SIZE, WORLD_HALF, CHUNK_RES } from '../src/v2/config.js'

const CAMERAS = Number(process.argv[2] ?? 120)
const TRIS = 640
const RHOS = [0.4, 0.6, 0.8, 1.0]
const TRI_DEGS = [3.0, 5.72]
const BUILD_CAM = { x: 0, y: 5000, z: 0 }

const hm = await Heightmap.read({ path: new URL('../public/world/height.png', import.meta.url), metaPath: new URL('../public/world/height.json', import.meta.url) })
const field = new V2Height({ heightmap: hm, layers: new Layers(), seed: WORLD_SEED, relief: RELIEF_SHIPPED })
const layers = Layers.deserialize(JSON.parse(await readFile(new URL('../public/world/layers.json', import.meta.url), 'utf8')))
field.setLayers(layers)

const cache = new Map()
let builds = 0, buildMs = 0
const info = {
  get(key) {
    let b = cache.get(key)
    if (b === undefined) {
      const { depth, ix, iz } = unpackKey(key)
      const size = WORLD_SIZE / (1 << depth)
      const t0 = performance.now()
      const r = buildChunkV2(field, layers, { ox: -WORLD_HALF + ix * size, oz: -WORLD_HALF + iz * size, size, res: CHUNK_RES, cam: BUILD_CAM })
      buildMs += performance.now() - t0
      builds++
      b = { minY: r.minY, maxY: r.maxY, err: r.err, positions: r.positions, indices: r.indices }
      cache.set(key, b)
    }
    return b
  },
}

let seed = 20261213
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)

const spearman = (a, b) => {
  const rank = (v) => { const o = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]); const r = new Array(v.length); o.forEach(([, i], k) => (r[i] = k)); return r }
  const ra = rank(a), rb = rank(b), n = a.length
  let d2 = 0
  for (let i = 0; i < n; i++) d2 += (ra[i] - rb[i]) ** 2
  return 1 - (6 * d2) / (n * (n * n - 1))
}
const pct = (v, p) => { const s = [...v].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }

// Worst |truth - drawn| over the node at 1/SUB of its cell, through the drawn surface triangles.
function trueErr(node, b, SUB = 8) {
  const { depth, ix, iz } = unpackKey(node)
  const size = WORLD_SIZE / (1 << depth)
  const step = size / CHUNK_RES
  const ox = -WORLD_HALF + ix * size, oz = -WORLD_HALF + iz * size
  const vpr = CHUNK_RES + 1
  const h = (i, j) => b.positions[(j * vpr + i) * 3 + 1]
  let worst = 0
  for (let j = 0; j < CHUNK_RES; j++) {
    for (let i = 0; i < CHUNK_RES; i++) {
      const ha = h(i, j), hb = h(i + 1, j), hc = h(i, j + 1), hd = h(i + 1, j + 1)
      const ad = Math.abs(ha - hd) < Math.abs(hb - hc)
      for (let v = 0; v <= SUB; v++) {
        for (let u = 0; u <= SUB; u++) {
          const s = u / SUB, t = v / SUB
          // Barycentric on whichever triangle of the quad (s, t) is in, matching the mesher's diagonal.
          let m
          if (ad) m = s >= t ? ha + s * (hb - ha) + t * (hd - hb) : ha + t * (hc - ha) + s * (hd - hc)
          else m = s + t <= 1 ? ha + s * (hb - ha) + t * (hc - ha) : hd + (1 - s) * (hc - hd) + (1 - t) * (hb - hd)
          const e = Math.abs(field.heightAt(ox + (i + s) * step, oz + (j + t) * step, step / SUB) - m)
          if (e > worst) worst = e
        }
      }
    }
  }
  return worst
}

// 1 and 2.
console.log('depth  cell   nodes | err/cell p10   p50   p90   max | spearman(err, true max at 1/8 cell)')
for (let depth = 2; depth <= 7; depth++) {
  const span = 1 << depth
  const size = WORLD_SIZE / span
  const cell = size / CHUNK_RES
  if (cell < ERR_MIN_CELL) break
  const keys = []
  const want = Math.min(span * span, 160)
  if (want === span * span) for (let iz = 0; iz < span; iz++) for (let ix = 0; ix < span; ix++) keys.push(depth * 2 ** 28 + iz * 2 ** 14 + ix)
  else for (let k = 0; k < want; k++) keys.push(depth * 2 ** 28 + Math.floor(rnd() * span) * 2 ** 14 + Math.floor(rnd() * span))
  const ratios = keys.map((k) => info.get(k).err / cell)
  const sub = keys.slice(0, 40)
  const rho = spearman(sub.map((k) => info.get(k).err), sub.map((k) => trueErr(k, info.get(k))))
  console.log(`${String(depth).padStart(5)} ${String(cell).padStart(5)} ${String(keys.length).padStart(7)} |        ${[0.1, 0.5, 0.9, 1].map((p) => pct(ratios, p).toFixed(3).padStart(6)).join('')} | ${rho.toFixed(2)} over ${sub.length}`)
}

// 3.
const cams = []
for (let c = 0; c < CAMERAS; c++) {
  const x = (rnd() - 0.5) * WORLD_SIZE * 0.9
  const z = (rnd() - 0.5) * WORLD_SIZE * 0.9
  const g = field.heightAt(x, z)
  const air = c % 2 === 1
  const yaw = rnd() * Math.PI * 2
  cams.push({ x, z, y: g + (air ? 50 + rnd() * 350 : 1.7), yaw })
}

function sweep(triDeg, rough) {
  let leaves = 0, drawn = 0, worstLeaves = 0
  const angs = []
  for (const cam of cams) {
    const sel = selectNodes(cam, { triDeg, info, rough })
    leaves += sel.length
    worstLeaves = Math.max(worstLeaves, sel.length)
    for (const n of sel) {
      const b = info.get(n.key)
      if (inCone(cam, n.x, n.z, n.size, EYE_HALF_ANGLE)) drawn++
      const range = Math.max(nodeRange(cam, n.x, n.z, n.size, b), n.size * 0.5)
      if (range >= ROUGH.farM && b.err !== null) angs.push((Math.atan2(b.err, range) * 180) / Math.PI)
    }
  }
  return { leaves: leaves / cams.length, drawn: (drawn / cams.length) * TRIS, worstLeaves, p50: pct(angs, 0.5), p95: pct(angs, 0.95), p99: pct(angs, 0.99), max: pct(angs, 1) }
}

const shipped = ROUGH.rho
for (const triDeg of TRI_DEGS) {
  console.log(`\ntriDeg ${triDeg}: ${cams.length} cameras, half airborne. Far-field angular error is err/range over leaves past ${ROUGH.farM} m, in degrees.`)
  console.log('  rule          leaves  worst   drawn tris |  far err p50    p95    p99    max')
  const row = (label, s) => console.log(`  ${label.padEnd(12)} ${s.leaves.toFixed(0).padStart(6)} ${String(s.worstLeaves).padStart(6)} ${s.drawn.toFixed(0).padStart(11)}  | ${[s.p50, s.p95, s.p99, s.max].map((v) => v.toFixed(3).padStart(7)).join('')}`)
  const base = sweep(triDeg, false)
  row('cell only', base)
  for (const rho of RHOS) {
    ROUGH.rho = rho
    const s = sweep(triDeg, true)
    row(`rho ${rho}${rho === shipped ? '*' : ''}`, s)
  }
  ROUGH.rho = shipped
}
console.log(`\n${builds} chunks built, ${(buildMs / builds).toFixed(2)} ms each on average (* = shipped rho)`)
