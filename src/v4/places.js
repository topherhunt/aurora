// Layer 5: where the towns, castles, dragon roosts, cave entrances, labyrinths and leafkin villages stand, the ground eased under the castles and labyrinths,
// and the roads and paths between them. The counts are Topher's (_TERRAIN_V4_PROGRESS.md); everything walked to stands on the main island.
import { castleLayout } from '../v2/castles/layout.js'
import { castleExtents, fitAt, toWorld } from '../v2/layers/castles.js'
import { refine } from '../v2/caves/sites.js'
import { Heap } from '../v2/layers/route.js'
import { rng, smoothstep } from './noise.js'
import { eachTexel } from './shape.js'
import { N, CELL, HALF, blur, sample, slopeAt, cellAt, xOf, zOf } from './grid.js'
import { snowLine } from './waters.js'

export const COUNT = { towns: 15, snowy: 0.35, castles: 8, roosts: 8, caves: 20, labyrinths: 20, leafkin: 20 }
// A site's `r` is the ground it keeps to itself; any two sites stand their radii and GAP apart, and two of a kind at least `apart`.
export const SITE = {
  town: { r: 62, apart: 260, flat: 50, range: 18, slope: 0.28 },
  castle: { r: 45, apart: 320, rise: 4, ring: 120 },
  roost: { r: 40, apart: 450, rise: 12, ring: 120 },
  cave: { r: 24, apart: 200, slope: [0.38, 0.8] },
  labyrinth: { r: 32, apart: 220, slope: 0.36 },
  leafkin: { r: 30, apart: 200, slope: 0.3, tile: 300 }, // the boulder bed (rocks.js 'hollow') throws on ground past 20 degrees over 8 m each way, or on two in one of its tiles
}
const GAP = 30
// The ground under a town, a castle and a labyrinth: region radius and fade as eachTexel, `broad` the blur that parts shape from bumps, `pull` of the way to the target, `level` of that target flat and the rest the hill's own smooth tilt.
const GROUND = {
  town: { r: 50, fall: 1, broad: 12, tilt: 40, pull: 0.7, level: 0.5, range: 10 },
  castle: { r: 30, fall: 1.1, broad: 10, tilt: 40, pull: 0.95, level: 0.85, range: 4.4 },
  labyrinth: { r: 27, fall: 1, broad: 12, tilt: 40, pull: 0.65, level: 0.4, range: 9 },
}
// The rock face a cave mouth opens in: level for `apron` m before its foot, then `rise` m up over `run` m, joining the hill again by `back` m; `half` m to each side of the mouth, fading over `side` more. `bumps` of the ground's own stay on it.
const FACE = { apron: 6, rise: 11, run: 9, back: 26, front: 18, half: 8, side: 14, bumps: 0.35 }
const ROAD = { cell: 8, grade: 0.07, steep: 0.28, reuse: 0.45, detour: 1.5, smooth: 6, crag: 6, slope: 0.13, level: 12 }
const PATH = { grade: 0.12, steep: 0.5, reuse: 0.6 }
const M = ((N - 1) * CELL) / ROAD.cell + 1 // the routing grid: 8 m cells on every fourth texel
const gx = (c) => -HALF + (c % M) * ROAD.cell, gz = (c) => -HALF + ((c / M) | 0) * ROAD.cell
const cellOf = (x, z) => Math.round((z + HALF) / ROAD.cell) * M + Math.round((x + HALF) / ROAD.cell)
const round1 = (v) => Math.round(v * 10) / 10

/** The routing grid over `h`: heights, the water and sea as blocked cells, and what each cell costs to cross, dear beside rock. */
function routing(h, wet, level, rock) {
  const H = new Float32Array(M * M), blocked = new Uint8Array(M * M), mul = new Float32Array(M * M)
  for (let c = 0; c < M * M; c++) {
    const i = (c % M) * 4, j = ((c / M) | 0) * 4, k = j * N + i
    H[c] = h[k]
    let dry = h[k] > 1.2, crag = 0
    for (let dj = -4; dj <= 4 && dry; dj += 2) for (let di = -4; di <= 4; di += 2) { const q = k + dj * N + di; if (q >= 0 && q < N * N && (wet[q] || h[q] < 0.3)) dry = false; if (q >= 0 && q < N * N && rock[q] > crag) crag = rock[q] }
    blocked[c] = dry ? 0 : 1
    if (dry) { const s = slopeAt(h, k, 3); mul[c] = 1 + (s / ROAD.slope) ** 2 + 0.7 * Math.max(-0.5, Math.min(1, (h[k] - level[k]) / 40)) + ROAD.crag * crag }
  }
  return { H, blocked, mul }
}

const STEPS = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2]]

/** One Dijkstra over the routing grid outward from `sources`, to `goal` or over everything. `used` cells cost `reuse` of their price. */
function flood({ H, blocked, mul }, sources, { grade, steep, reuse }, { goal = -1, used = null, flat = false } = {}) {
  const g = new Float64Array(M * M).fill(Infinity), came = new Int32Array(M * M).fill(-1), done = new Uint8Array(M * M), heap = new Heap(1 << 14)
  for (const s of sources) { g[s] = 0; heap.push(0, s) }
  while (heap.n > 0) {
    const c = heap.pop()
    if (done[c]) continue
    done[c] = 1
    if (c === goal) break
    const i = c % M, j = (c / M) | 0
    for (const [di, dj, w] of STEPS) {
      if (i + di < 0 || j + dj < 0 || i + di >= M || j + dj >= M) continue
      const n = c + dj * M + di
      if (blocked[n] || done[n]) continue
      const d = w * ROAD.cell, s = Math.abs(H[n] - H[c]) / d
      if (s > steep) continue
      const cost = g[c] + (flat ? d : d * 0.5 * (mul[c] + mul[n]) * (1 + (s / grade) ** 2) * (used !== null && used[n] && used[c] ? reuse : 1))
      if (cost < g[n]) { g[n] = cost; came[n] = c; heap.push(cost, n) }
    }
  }
  return { g, came }
}

/** The largest stretch of dry land joined up by slopes a road can climb. */
function mainland(grid) {
  const part = new Int32Array(M * M).fill(-1), size = []
  for (let s = 0; s < M * M; s++) {
    if (part[s] >= 0 || grid.blocked[s]) continue
    const id = size.length, stack = [s]
    part[s] = id
    let n = 0
    while (stack.length > 0) {
      const c = stack.pop()
      n++
      for (const [di, dj, w] of STEPS) { const q = c + dj * M + di; if (q < 0 || q >= M * M || part[q] >= 0 || grid.blocked[q] || Math.abs(grid.H[q] - grid.H[c]) / (w * ROAD.cell) > ROAD.steep) continue; part[q] = id; stack.push(q) }
    }
    size.push(n)
  }
  const best = size.indexOf(Math.max(...size))
  return (x, z) => part[cellOf(x, z)] === best
}

/** `n` of the candidates { x, z, q } spread evenly: each next is the one furthest from its kind, `q` (0 worst .. 1 best) breaking near ties. */
function spread(cands, n, kind, taken, start) {
  const { r, apart, tile = 0 } = SITE[kind], free = cands.filter((c) => taken.every((t) => Math.hypot(t.x - c.x, t.z - c.z) >= t.r + r + GAP)), out = [...start]
  const near = new Float64Array(free.length).fill(1400)
  const shared = (a, b) => tile > 0 && Math.floor(a.x / tile) === Math.floor(b.x / tile) && Math.floor(a.z / tile) === Math.floor(b.z / tile)
  const note = (s) => free.forEach((c, i) => { near[i] = shared(s, c) ? 0 : Math.min(near[i], Math.hypot(s.x - c.x, s.z - c.z)) })
  out.forEach(note)
  while (out.length < start.length + n) {
    let best = -1, top = -Infinity
    for (let i = 0; i < free.length; i++) { const s = Math.min(near[i], 900) / 900 + 0.35 * free[i].q; if (near[i] >= apart && s > top) { top = s; best = i } }
    if (best < 0) break
    out.push(free[best]); note(free[best])
  }
  return out.slice(start.length)
}

/** The mean height on a ring of radius r. */
function ringMean(h, x, z, r) {
  let s = 0
  for (let a = 0; a < 16; a++) s += sample(h, x + Math.cos(a * 0.3927) * r, z + Math.sin(a * 0.3927) * r) / 16
  return s
}

/** Ease the ground at (x, z) for a building: the broad shape goes most of the way to a gentler one, the bumps stay on it, scaled down only as far as `range` needs. A lake's bed is left alone. */
function easeGround(h, wet, shapes, { x, z }, { r, fall, pull, level, range }, phase) {
  const { broad, tilt } = shapes, k0 = cellAt(x, z), region = { i: k0 % N, j: (k0 / N) | 0, r, phase }
  let sum = 0, n = 0, lo = Infinity, hi = -Infinity
  eachTexel(region, 0.01, (k) => { sum += broad[k]; n++; lo = Math.min(lo, h[k] - broad[k]); hi = Math.max(hi, h[k] - broad[k]) })
  const mean = sum / n, keep = Math.min(1, range / (hi - lo))
  eachTexel(region, fall, (k, w) => {
    if (wet[k]) return
    const target = mean + (1 - level) * (tilt[k] - mean)
    h[k] += w * (pull * (target - broad[k]) + (keep - 1) * (h[k] - broad[k]))
  })
}

/** Steepen the hillside at (x, z), which rises along (dx, dz), into a rock face for a cave mouth: half dug in, half standing out. */
function carveFace(h, broad, { x, z, dx, dz }, phase) {
  const foot = sample(broad, x - dx * FACE.apron, z - dz * FACE.apron), k0 = cellAt(x, z), R = Math.ceil((FACE.back + 4) / CELL)
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const k = k0 + j * N + i, px = xOf(k) - x, pz = zOf(k) - z, t = px * dx + pz * dz, s = Math.abs(px * dz - pz * dx) + 2 * Math.sin(t * 0.35 + phase)
    const w = (1 - smoothstep(FACE.half, FACE.half + FACE.side, s)) * smoothstep(-FACE.front, -FACE.apron, t) * (1 - smoothstep(FACE.run + 2, FACE.back, t))
    if (w > 0) h[k] += w * (foot + Math.max(0, Math.min(t, FACE.run)) * (FACE.rise / FACE.run) + Math.max(0, t - FACE.run) * 0.3 + FACE.bumps * (h[k] - broad[k]) - h[k])
  }
}

/** Every place on the island, with the ground it needs eased into a copy of `h`. */
export function placeAll({ h: before, rock, wet, snow, seed }) {
  const h = Float32Array.from(before), mid = blur(h, 24), level = blur(h.map((v) => Math.max(v, 0)), 100)
  const onMain = mainland(routing(h, wet, level, rock)), rnd = rng(seed * 6151 + 29), over = (x, z) => sample(h, x, z) - snowLine(snow, x, z)
  const cands = [] // every 16 m of the main island
  for (let z = -HALF + 96; z < HALF - 96; z += 16) for (let x = -HALF + 96; x < HALF - 96; x += 16) if (onMain(x, z)) cands.push({ x: x + Math.round(rnd() * 8), z: z + Math.round(rnd() * 8) })
  const dryWithin = (x, z, r) => { for (let a = 0; a < 16; a++) for (const f of [0.4, 0.7, 1]) { const px = x + Math.cos(a * 0.3927) * r * f, pz = z + Math.sin(a * 0.3927) * r * f; if (sample(h, px, pz) < 1 || wet[cellAt(px, pz)]) return false } return true }
  const clearWithin = (x, z, r) => { for (let a = 0; a < 16; a++) for (const f of [0, 0.5, 1]) if (rock[cellAt(x + Math.cos(a * 0.3927) * r * f, z + Math.sin(a * 0.3927) * r * f)] > 0) return false; return true }
  const taken = [], keep = (kind, list) => { for (const s of list) taken.push({ x: s.x, z: s.z, r: SITE[kind].r }); return list }

  // Towns: gentle ground, the snowy ones first, so the green ones spread round them.
  const T = SITE.town, sites = []
  for (const { x, z } of cands) {
    if (!dryWithin(x, z, T.flat + 8) || slopeAt(h, cellAt(x, z), 4) > T.slope) continue
    let lo = Infinity, hi = -Infinity
    for (let a = 0; a < 24; a++) for (const q of [17, 33, 50]) { const y = sample(h, x + Math.cos(a * 0.2618) * q, z + Math.sin(a * 0.2618) * q); lo = Math.min(lo, y); hi = Math.max(hi, y) }
    if (hi - lo <= T.range) sites.push({ x, z, q: 1 - (hi - lo) / T.range, over: over(x, z) })
  }
  const white = Math.round(COUNT.towns * COUNT.snowy)
  const snowy = keep('town', spread(sites.filter((s) => s.over > 4), white, 'town', taken, []))
  const green = keep('town', spread(sites.filter((s) => s.over < -4), COUNT.towns - white, 'town', taken, snowy))
  const towns = [...snowy, ...green], under = { broad: blur(h, GROUND.town.broad), tilt: blur(h, GROUND.town.tilt) }
  for (const s of towns) easeGround(h, wet, under, s, GROUND.town, rnd() * 6.283)

  // Castles on hilltops, their ground eased until the castle's own fit test passes.
  const C = SITE.castle, hills = []
  for (const { x, z } of cands) {
    const rise = sample(mid, x, z) - ringMean(mid, x, z, C.ring)
    if (rise >= C.rise && dryWithin(x, z, 60)) hills.push({ x, z, q: Math.min(1, rise / 20) - Math.min(1, slopeAt(mid, cellAt(x, z), 8) * 2) })
  }
  const castles = [], layers = { waterLevelAt: (x, z) => (wet[cellAt(x, z)] ? 1e6 : null), paths: { nearest: () => null } }
  let pool = hills, shapes = { broad: blur(h, GROUND.castle.broad), tilt: blur(h, GROUND.castle.tilt) }
  while (castles.length < COUNT.castles) {
    const [site] = spread(pool, 1, 'castle', taken, castles)
    if (site === undefined) break
    const trial = Float32Array.from(h)
    easeGround(trial, wet, shapes, site, GROUND.castle, rnd() * 6.283)
    const fit = fitCastle(trial, site, layers, rnd)
    if (fit === null) { pool = pool.filter((c) => Math.hypot(c.x - site.x, c.z - site.z) > 24); continue }
    h.set(trial)
    castles.push(...keep('castle', [{ ...site, ...fit }]))
  }

  // Dragon roosts on the sharpest heights all round the island, most of them past walking; only ground within 100 m of walkable land counts, which leaves out the islets.
  const P = SITE.roost, peaks = []
  for (let z = -HALF + 160; z < HALF - 160; z += 16) for (let x = -HALF + 160; x < HALF - 160; x += 16) {
    if (![0, 1, 2, 3, 4, 5, 6, 7].some((a) => onMain(x + Math.cos(a * 0.7854) * 100, z + Math.sin(a * 0.7854) * 100)) || !dryWithin(x, z, 12)) continue
    const rise = sample(mid, x, z) - ringMean(mid, x, z, P.ring)
    if (rise >= P.rise) peaks.push({ x, z, q: Math.min(1, rise / 40) })
  }
  const roosts = keep('roost', spread(peaks, COUNT.roosts, 'roost', taken, []))

  // Labyrinths in the woods, on ground eased a little and left rolling.
  const L = SITE.labyrinth, glades = cands.filter(({ x, z }) => over(x, z) < 12 && dryWithin(x, z, 40) && clearWithin(x, z, 34) && slopeAt(mid, cellAt(x, z), 8) < L.slope).map((c) => ({ ...c, q: 1 - slopeAt(mid, cellAt(c.x, c.z), 8) / L.slope }))
  const labyrinths = keep('labyrinth', spread(glades, COUNT.labyrinths, 'labyrinth', taken, []))
  shapes = { broad: blur(h, GROUND.labyrinth.broad), tilt: blur(h, GROUND.labyrinth.tilt) }
  for (const s of labyrinths) easeGround(h, wet, shapes, s, GROUND.labyrinth, rnd() * 6.283)

  // Cave mouths on steep hillsides, each given a rock face that passes the game's own test of one (sites.js refine).
  const V = SITE.cave, slopes = [], caves = [], field = { heightAt: (x, z) => sample(h, x, z) }, rough = blur(h, 8)
  for (const { x, z } of cands) {
    const s = slopeAt(mid, cellAt(x, z), 4)
    if (s < V.slope[0] || s > V.slope[1] || !dryWithin(x, z, 30)) continue
    const gx = sample(mid, x + 8, z) - sample(mid, x - 8, z), gz = sample(mid, x, z + 8) - sample(mid, x, z - 8), l = Math.hypot(gx, gz)
    slopes.push({ x, z, dx: gx / l, dz: gz / l, q: (s - V.slope[0]) / (V.slope[1] - V.slope[0]) })
  }
  for (pool = slopes; caves.length < COUNT.caves; ) {
    const [site] = spread(pool, 1, 'cave', taken, caves)
    if (site === undefined) break
    const was = h.slice()
    carveFace(h, rough, site, rnd() * 6.283)
    const m = refine(field, site.x, site.z, site.dx, site.dz)
    if (m === null) { h.set(was); pool = pool.filter((c) => c !== site); continue }
    caves.push(...keep('cave', [m]))
  }
  // The leafkin's boulders stand in the green woods.
  const K = SITE.leafkin, dells = cands.filter(({ x, z }) => over(x, z) < -6 && sample(h, x, z) > 5 && dryWithin(x, z, 40) && slopeAt(mid, cellAt(x, z), 8) < K.slope && Math.hypot(sample(h, x + 8, z) - sample(h, x - 8, z), sample(h, x, z + 8) - sample(h, x, z - 8)) / 16 < K.slope).map((c) => ({ ...c, q: 0.5 }))
  const leafkin = keep('leafkin', spread(dells, COUNT.leafkin, 'leafkin', taken, []))

  const pt = (s, i, p, more = {}) => ({ id: `${p}${i}`, x: round1(s.x), z: round1(s.z), y: round1(sample(h, s.x, s.z)), ...more })
  const plan = {
    towns: towns.map((s, i) => pt(s, i, 'town', { snow: i < snowy.length })),
    castles: castles.map((s, i) => pt(s, i, 'castle', { seed: s.seed, yaw: s.yaw, court: round1(s.court), gate: s.gate.map(round1) })),
    roosts: roosts.map((s, i) => pt(s, i, 'roost')),
    caves: caves.map((s, i) => pt(s, i, 'cave', { nx: s.nx, nz: s.nz })),
    labyrinths: labyrinths.map((s, i) => pt(s, i, 'labyrinth')),
    leafkin: leafkin.map((s, i) => pt(s, i, 'leafkin')),
  }
  return { h, plan: { ...plan, ...layWays(h, wet, level, rock, plan) } }
}

/** The first castle layout and heading the ground at `site` takes, or null. */
function fitCastle(h, site, layers, rnd) {
  const surface = (x, z) => sample(h, x, z)
  for (let t = 0; t < 12; t++) {
    const lay = castleLayout(1 + Math.floor(rnd() * 1e6))
    if (!lay.stats.ok) continue
    const ext = castleExtents(lay), a0 = rnd() * Math.PI * 2
    for (let k = 0; k < 8; k++) {
      const yaw = a0 + (k * Math.PI) / 4, fit = fitAt(ext, site.x, site.z, yaw, { surface, layers })
      if (fit !== null) return { seed: lay.seed, yaw, court: fit.y, gate: toWorld({ ...site, yaw }, ext.gate[0], ext.gate[1] + fit.foot) }
    }
  }
  return null
}

/** The roads between the towns and a footpath from every other place to the nearest road. Points are [x, y, z] flat, about 8 m apart, y the ground's height smoothed along the way. */
function layWays(h, wet, level, rock, { towns, castles, caves, labyrinths, leafkin }) {
  const grid = routing(h, wet, level, rock), used = new Uint8Array(M * M), roads = [], paths = []
  // Nothing walks through a castle, a labyrinth or a leafkin's boulder.
  for (const [list, r] of [[castles, 30], [labyrinths, 30], [leafkin, 22]]) for (const s of list) for (let c = 0; c < M * M; c++) if (Math.hypot(gx(c) - s.x, gz(c) - s.z) < r) grid.blocked[c] = 1
  const trace = (came, c) => { const out = [c]; while (came[c] >= 0) { c = came[c]; out.push(c) } return out }
  // Smoothed, but a point stays on its cell wherever leaving it would cut a switchback into a steep climb.
  const line = (cells) => {
    const raw = cells.map((c) => [gx(c), gz(c)]), held = new Uint8Array(raw.length)
    held[0] = held[raw.length - 1] = 1
    for (;;) {
      let pts = raw, more = false
      for (let p = 0; p < ROAD.smooth; p++) pts = pts.map((q, i) => (held[i] ? q : [(pts[i - 1][0] + 2 * q[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * q[1] + pts[i + 1][1]) / 4]))
      for (let i = 1; i < pts.length; i++) {
        const [x, z] = pts[i], [u, v] = pts[i - 1]
        if (Math.abs(sample(h, x, z) - sample(h, u, v)) <= ROAD.steep * Math.hypot(x - u, z - v)) continue
        for (const k of [i - 1, i]) if (!held[k]) { held[k] = 1; more = true }
      }
      if (!more) return pts
    }
  }
  const raised = (pts) => {
    let y = pts.map(([x, z]) => sample(h, x, z))
    for (let p = 0; p < ROAD.level; p++) y = y.map((v, i) => (i === 0 || i === y.length - 1 ? v : (y[i - 1] + 2 * v + y[i + 1]) / 4))
    return pts.flatMap(([x, z], i) => [round1(x), Math.round(y[i] * 100) / 100, round1(z)])
  }
  const open = (x, z) => { // the nearest free cell
    const c0 = cellOf(x, z)
    let best = -1, d = Infinity
    for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) { const c = c0 + dj * M + di, e = Math.hypot(di, dj); if (c >= 0 && c < M * M && !grid.blocked[c] && e < d) { d = e; best = c } }
    return best
  }
  // Every pair of towns by distance; a pair gets a road when it is not joined yet, or only by a long way round.
  const ends = towns.map((t) => open(t.x, t.z)), pairs = []
  for (let a = 0; a < towns.length; a++) for (let b = a + 1; b < towns.length; b++) pairs.push({ a, b, d: Math.hypot(towns[a].x - towns[b].x, towns[a].z - towns[b].z) })
  pairs.sort((p, q) => p.d - q.d)
  const D = towns.map((_, a) => towns.map((_, b) => (a === b ? 0 : Infinity)))
  for (const { a, b, d } of pairs) {
    if (D[a][b] < Infinity && (d > 1000 || D[a][b] < ROAD.detour * d)) continue
    const { g, came } = flood(grid, [ends[a]], ROAD, { goal: ends[b], used })
    if (g[ends[b]] === Infinity) continue
    const cells = trace(came, ends[b]).reverse()
    let len = 0
    for (let i = 1; i < cells.length; i++) len += Math.hypot(gx(cells[i]) - gx(cells[i - 1]), gz(cells[i]) - gz(cells[i - 1]))
    if (D[a][b] < len * 1.25) continue
    for (let p = 0; p < towns.length; p++) for (let q = 0; q < towns.length; q++) D[p][q] = Math.min(D[p][q], D[p][a] + len + D[b][q], D[p][b] + len + D[a][q])
    // Only the stretches not already road are laid; each keeps the road cell at either end, so they meet.
    let run = []
    const flush = () => { if (run.length > 1) roads.push({ id: `road${roads.length}`, a: towns[a].id, b: towns[b].id, pts: raised(line(run)) }); run = [] }
    cells.forEach((c, i) => {
      if (i > 0 && used[c] && used[cells[i - 1]]) { flush(); run = [c] } else run.push(c)
    })
    flush()
    for (const c of cells) used[c] = 1
  }
  const joined = D[0].every((v) => v < Infinity)
  // Footpaths, the nearest place first, so later ones join earlier ones.
  const want = [...castles.map((s) => ({ s, at: s.gate })), ...caves.map((s) => ({ s, at: [s.x + s.nx * 8, s.z + s.nz * 8], from: [s.x, s.z] })), ...labyrinths.map((s) => ({ s, rim: 37 })), ...leafkin.map((s) => ({ s, rim: 28, from: [s.x, s.z] }))]
  const unreached = []
  while (want.length > 0) {
    const { g, came } = flood(grid, [...used.keys()].filter((c) => used[c]), PATH, {})
    let best = -1, top = Infinity, cell = -1
    want.forEach((w, i) => {
      // A labyrinth or a leafkin takes its path on whichever side is nearest; a maze turns its gate to it.
      const c = w.rim === undefined ? open(...w.at) : rim(w, g)
      if (c >= 0 && g[c] < top) { top = g[c]; best = i; cell = c }
    })
    if (best < 0) { unreached.push(...want.map((w) => w.s.id)); break }
    const [w] = want.splice(best, 1), cells = trace(came, cell), pts = cells.map((c) => [gx(c), gz(c)])
    const start = w.from ?? w.at ?? [w.s.x + (pts[0][0] - w.s.x) * 0.85, w.s.z + (pts[0][1] - w.s.z) * 0.85]
    paths.push({ id: `trail${paths.length}`, a: w.s.id, pts: raised([start, ...line(cells)]) })
    for (const c of cells) used[c] = 1
  }
  function rim({ s, rim: r }, g) {
    let best = -1
    for (let a = 0; a < 24; a++) { const c = cellOf(s.x + Math.cos(a * 0.2618) * r, s.z + Math.sin(a * 0.2618) * r); if (g[c] < (best < 0 ? Infinity : g[best])) best = c }
    return best
  }
  return { roads, paths, joined, unreached }
}
