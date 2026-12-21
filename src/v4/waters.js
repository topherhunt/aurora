// Layer 3, lakes in a random half of the bowls, and Layer 4, the snowline: a flat line moved up and down by a cloud texture. 2 m window (grid.js).
import { priorityFlood } from '../sim/hydrology.js'
import { ringLake } from '../v3/hydrology.js'
import { rng, noise2 } from './noise.js'
import { N, CELL, HALF, xOf, zOf } from './grid.js'

export const LAKE = { minDepth: 1.2, minArea: 500, share: 0.5, below: 0.25, sea: 1 } // a hollow is a bowl from this deep and this many m²; a lake stands `below` m under its spill; one spilling under `sea` m is the sea's
// The line stands at a base height where the cloud texture is mid-grey; where it is white it comes `down` of the way to the sea, where black `up` of the way to the highest peak. The base is found so snow covers `share` of the land. The texture is `wave` m across, in `octaves`; `band` is the metres the ground takes to whiten.
export const SNOW = { share: 0.33, down: 0.4, up: 0.4, wave: 900, octaves: 3, band: 12 }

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

/** One body of water at `level`: the texels of a grid `n` wide joined to `from`, corners included, each under the level once the bake has rounded it. */
export function pool(h, from, level, n = N) {
  const cells = [from], mine = new Set(cells)
  for (let q = 0; q < cells.length; q++) for (const d of [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1]) if (h[cells[q] + d] < level - 0.005 && !mine.has(cells[q] + d)) { mine.add(cells[q] + d); cells.push(cells[q] + d) }
  return cells
}

/** The layers document's record of the lake at `level` whose sheet covers the texels `reach`, drawn round them. */
export function lakeOf({ level, reach }, h) {
  return ringLake({ cells: reach, level }, h, N, CELL, HALF, []).rec
}

/** The half of the bowls that hold water, as lake records of the layers document, with the texels they cover marked in `wet`. */
export function fillLakes(h, seed) {
  const bowls = findBowls(h), rnd = rng(seed * 104729 + 3), roll = new Map(bowls.map((b) => [b, rnd()]))
  const picked = [...bowls].sort((a, b) => roll.get(a) - roll.get(b)).slice(0, Math.round(bowls.length * LAKE.share))
  const wet = new Uint8Array(N * N), lakes = []
  for (const b of picked) {
    const level = Math.floor((b.spill - LAKE.below) * 100) / 100 // whole centimetres, as the record and the bake keep it
    const cells = pool(h, b.cells.reduce((m, c) => (h[c] < h[m] ? c : m)), level) // a bowl's side pools stay dry
    for (const c of cells) wet[c] = 1
    lakes.push({ id: `l${lakes.length + 2}`, ...lakeOf({ level, reach: pool(h, cells[0], level + LAKE.below * 0.9) }, h) })
  }
  const dry = bowls.filter((b) => !picked.includes(b)).map((b) => { const c = b.cells.reduce((m, k) => (h[k] < h[m] ? k : m)); return { x: xOf(c), z: zOf(c), depth: b.spill - b.floor } })
  return { lakes, wet, dry }
}

/** The snowline's record: its base, the highest peak, and the cloud texture's seed and levels (`lo`, `hi`: its darkest and lightest over the land, stretched to black and white). */
export function growSnow(h, wet, seed) {
  let top = 0, lo = 0, hi = 0
  for (let k = 0; k < h.length; k++) if (h[k] > top && !wet[k]) top = h[k]
  const snow = { seed: seed * 7919 + 11, top: Math.round(top * 10) / 10, base: 0, band: SNOW.band, lo: -1, hi: 1 }, land = []
  for (let k = N; k < N * N - N; k += 3) if (h[k] > 0) { const v = cloud(snow, xOf(k), zOf(k)); lo = Math.min(lo, v); hi = Math.max(hi, v); if (!wet[k]) land.push(k) }
  Object.assign(snow, { lo: Math.round(lo * 1e4) / 1e4, hi: Math.round(hi * 1e4) / 1e4 })
  const c = land.map((k) => cloud(snow, xOf(k), zOf(k)))
  let a = 0, b = snow.top
  for (let i = 0; i < 30; i++) {
    snow.base = (a + b) / 2
    let white = 0
    for (let n = 0; n < land.length; n++) if (h[land[n]] > lineAt(snow, c[n])) white++
    if (white / land.length > SNOW.share) a = snow.base; else b = snow.base
  }
  snow.base = Math.round(snow.base * 100) / 100
  return snow
}

/** The cloud texture over (x, z), stretched by the record's levels to [-1 black, 1 white]. */
function cloud(snow, x, z) {
  let v = 0, amp = 1, tot = 0
  for (let o = 0; o < SNOW.octaves; o++) { v += amp * noise2(x * 2 ** o / SNOW.wave, z * 2 ** o / SNOW.wave, snow.seed + o); tot += amp; amp /= 2 }
  v /= tot
  return v > 0 ? v / snow.hi : -v / snow.lo
}

/** The height the snow starts at over (x, z). */
export const snowLine = (snow, x, z) => lineAt(snow, cloud(snow, x, z))
const lineAt = (snow, c) => (c > 0 ? snow.base * (1 - SNOW.down * c) : snow.base - SNOW.up * (snow.top - snow.base) * c)

/** The line as the layers document has it: a lattice of points over the island, each exact where it stands, blended between. Close and wide enough that the engine's kernel, which flattens round each point and sags to `base` between them, keeps within the snow's band of the line. */
export function snowDoc(snow, { step = 32, half = 1920, base = Math.round(snow.base) } = {}) {
  const points = []
  for (let z = -half; z <= half; z += step) for (let x = -half; x <= half; x += step) points.push([x, z, Math.round((snowLine(snow, x, z) - base) * 100) / 100, step * 4])
  return { base, band: snow.band, points }
}

