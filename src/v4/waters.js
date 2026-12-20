// Layer 3, lakes in a random half of the bowls, and Layer 4, the snowline grown from the ten highest peaks. 2 m window (grid.js).
import { priorityFlood } from '../sim/hydrology.js'
import { ringLake } from '../v3/hydrology.js'
import { rng } from './noise.js'
import { N, CELL, HALF, quantile, xOf, zOf } from './grid.js'

export const LAKE = { minDepth: 1.2, minArea: 500, share: 0.5, below: 0.25, sea: 1 } // a hollow is a bowl from this deep and this many m²; a lake stands `below` m under its spill; one spilling under `sea` m is the sea's
export const SNOW = { peaks: 10, apart: 250, fall: 0.15, share: 0.35, band: 12 } // the line climbs `fall` m for each metre from the nearest peak; `band` is the metres the ground takes to whiten

/** The bowls of the land, deepest first: { level, floor, cells }. */
export function findBowls(h) {
  const { filled } = priorityFlood(h, N), seen = new Uint8Array(N * N), bowls = []
  for (let s = 0; s < N * N; s++) {
    if (seen[s] || filled[s] - h[s] < 0.05 || filled[s] < LAKE.sea) continue
    const spill = filled[s], cells = [s]
    let floor = h[s]
    seen[s] = 1
    for (let q = 0; q < cells.length; q++) {
      const c = cells[q]
      if (h[c] < floor) floor = h[c]
      for (const n of [c - 1, c + 1, c - N, c + N, c - N - 1, c - N + 1, c + N - 1, c + N + 1]) if (!seen[n] && filled[n] - h[n] >= 0.05 && Math.abs(filled[n] - spill) < 0.01) { seen[n] = 1; cells.push(n) }
    }
    if (spill - floor >= LAKE.minDepth && cells.length * CELL * CELL >= LAKE.minArea) bowls.push({ spill, floor, cells })
  }
  return bowls.sort((a, b) => b.spill - b.floor - (a.spill - a.floor))
}

/** The half of the bowls that hold water, as lake records of the layers document, with the texels they cover marked in `wet`. */
export function fillLakes(h, seed) {
  const bowls = findBowls(h), rnd = rng(seed * 104729 + 3), roll = new Map(bowls.map((b) => [b, rnd()]))
  const picked = [...bowls].sort((a, b) => roll.get(a) - roll.get(b)).slice(0, Math.round(bowls.length * LAKE.share))
  const wet = new Uint8Array(N * N), lakes = []
  for (const b of picked) {
    const level = Math.floor((b.spill - LAKE.below) * 100) / 100 // whole centimetres, as the record and the bake keep it
    // One body: the wet texels joined to the deepest, each under the level once the bake has rounded it. A bowl's side pools stay dry.
    const deepest = b.cells.reduce((m, c) => (h[c] < h[m] ? c : m)), cells = [deepest], mine = new Set(cells)
    for (let q = 0; q < cells.length; q++) for (const n of [-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1]) if (h[cells[q] + n] < level - 0.005 && !mine.has(cells[q] + n)) { mine.add(cells[q] + n); cells.push(cells[q] + n) }
    const { rec } = ringLake({ cells, level }, h, N, CELL, HALF, [])
    for (const c of cells) wet[c] = 1
    lakes.push({ id: `l${lakes.length + 2}`, ...rec })
  }
  const dry = bowls.filter((b) => !picked.includes(b)).map((b) => { const c = b.cells.reduce((m, k) => (h[k] < h[m] ? k : m)); return { x: xOf(c), z: zOf(c), depth: b.spill - b.floor } })
  return { lakes, wet, dry }
}

/** The ten highest peaks at least `apart` m from each other, and the height `cut` at which the line from them covers `share` of the land. */
export function growSnow(h, wet) {
  const land = []
  for (let k = N; k < N * N - N; k += 3) if (h[k] > 0 && !wet[k]) land.push(k)
  const peaks = []
  for (const k of [...land].sort((a, b) => h[b] - h[a])) {
    const x = xOf(k), z = zOf(k)
    if (peaks.every((p) => Math.hypot(p.x - x, p.z - z) > SNOW.apart)) peaks.push({ x, z, y: Math.round(h[k] * 10) / 10 })
    if (peaks.length === SNOW.peaks) break
  }
  const bare = { cut: 0, fall: SNOW.fall, band: SNOW.band, peaks }
  return { ...bare, cut: Math.round(quantile(land.map((k) => h[k] - snowLine(bare, xOf(k), zOf(k))), 1 - SNOW.share) * 100) / 100 }
}

/** The height the snow starts at over (x, z). */
export function snowLine(snow, x, z) {
  let near = Infinity
  for (const p of snow.peaks) near = Math.min(near, Math.hypot(p.x - x, p.z - z))
  return snow.cut + snow.fall * near
}

/** The line as the layers document has it: a lattice of points over the island, each exact where it stands, blended between. Wide enough to overlap, or the engine's kernel sags to `base` between them; `base` is a middling height, so what sag is left stays small. */
export function snowDoc(snow, { step = 64, half = 1920, base = 40 } = {}) {
  const points = []
  for (let z = -half; z <= half; z += step) for (let x = -half; x <= half; x += step) points.push([x, z, Math.round((snowLine(snow, x, z) - base) * 100) / 100, step * 3])
  return { base, band: snow.band, points }
}

