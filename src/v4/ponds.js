// Layer 6, the extra lakes: where land lies far from any water, a soft brush presses a hollow into the spot that suits one best, and it is filled. It only ever takes height away, by one smooth amount, so the ground's bumps stay on the bed and the banks. It runs after the places and keeps off all of them, so it moves none.
import { ringLake } from '../v3/hydrology.js'
import { Heap } from '../v2/layers/route.js'
import { noise2, rng, smoothstep } from './noise.js'
import { LAKE, pool } from './waters.js'
import { N, CELL, HALF, blur, cellAt, slopeAt, xOf, zOf } from './grid.js'

export const POND = {
  // Each round brings the land within `near` m of water, coast included, by lakes that each do so for `worth` m² or more, on broad ground no steeper than `slope`: first with the soft brush, then with the `firm` one where that found nothing, then more lakes where the ground invites them.
  rounds: [{ near: 300, worth: 800, slope: 0.42 }, { near: 300, worth: 800, slope: 0.42, firm: true }, { near: 200, worth: 4000, slope: 0.28 }],
  digs: [0, 1, 1.5, 2, 2.5, 3], // m the brush may take off at its middle; the least that makes a lake is used, none in a dry bowl deep enough as it is
  radius: [13, 38], small: 12, // m, and the firm brush's least
  // The brush on level ground and on a slope of `tilt[1]`, blended between: full inside `core` radii, nothing past `fall`, lengthened `long` times along the contour. A slope takes a narrow brush with a firmer edge, or the water runs out of its low side.
  level: { core: 0.3, fall: 1.45, long: 1.1 }, slope: { core: 0.5, fall: 1.3, long: 2.4 }, firm: { core: 0.55, fall: 1.27, long: 2.4 }, tilt: [0.04, 0.17],
  area: 260, swim: 1.6, pool: 60, share: 0.28, deepest: 7, // m² of water; m deep that floats her; m² that deep; water per m² pressed; m deep at most, which leaves the great dry bowls dry
}
const KEEP = { towns: 85, castles: 65, roosts: 80, caves: 60, labyrinths: 48, leafkin: 48, spawn: 70, way: 13, lake: 10, shore: 1.5 } // m the brush stays off each, the last a height
const STEP = 16, T = STEP / CELL // the grid the need is counted on, m and texels

/** Metres from each texel to the nearest one marked, over the diagonals. */
export function distanceTo(marked) {
  const d = new Float32Array(N * N).fill(1e6), a = CELL, b = CELL * Math.SQRT2
  for (let k = 0; k < N * N; k++) if (marked(k)) d[k] = 0
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; d[k] = Math.min(d[k], d[k - 1] + a, d[k - N] + a, d[k - N - 1] + b, d[k - N + 1] + b) }
  for (let j = N - 2; j > 0; j--) for (let i = N - 2; i > 0; i--) { const k = j * N + i; d[k] = Math.min(d[k], d[k + 1] + a, d[k + N] + a, d[k + N + 1] + b, d[k + N - 1] + b) }
  return d
}

/** The texels the brush touches and its weight on each: an uneven oval, its long axis along (ux, uz). Null where it would touch one marked in `off`. */
function brush(off, { k, r, ux, uz, long, core, fall, seed }) {
  const R = Math.ceil((r * fall * long * 1.42) / CELL), cells = [], ws = []
  for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
    const x = di * CELL, z = dj * CELL, u = (x * ux + z * uz) / long, v = z * ux - x * uz, d = Math.hypot(u, v) / r
    if (d > fall * 1.42) continue
    const wide = 1 + 0.28 * noise2(x / (r * 1.1) + 7.3, z / (r * 1.1) - 2.9, seed) + 0.14 * noise2(x / (r * 0.45), z / (r * 0.45), seed + 1)
    const w = smoothstep(fall, core, d / wide)
    if (w > 0.004) { if (off[k + dj * N + di]) return null; cells.push(k + dj * N + di); ws.push(w) }
  }
  return { cells, ws, R }
}

/** Whether the deepest hollow at `c` might hold water that floats her: each ray out from the middle is a way for water to leave, so the lowest of their crests is a ceiling on its level. */
function mayHold(h, { k, ux, uz, long, core, fall }, r) {
  const dig = POND.digs[POND.digs.length - 1]
  let floor = Infinity, crest = Infinity
  for (let a = 0; a < 16; a++) {
    const u = Math.cos(a * 0.3927), v = Math.sin(a * 0.3927), dx = u * long * ux - v * uz, dz = u * long * uz + v * ux
    let top = -Infinity
    for (let d = 0; d <= fall * 1.2; d += 0.12) {
      const y = h[k + Math.round((dz * r * d) / CELL) * N + Math.round((dx * r * d) / CELL)] - dig * smoothstep(fall, core, d)
      top = Math.max(top, y)
      if (d < 1) floor = Math.min(floor, y)
    }
    crest = Math.min(crest, top)
  }
  return crest - floor > POND.swim
}

/** The lake a hollow `dig` deep would hold: its level, a hand under the lowest way out, and its texels; null if it holds none. */
function filled(h, { cells, ws, R }, k, dig) {
  const S = 2 * R + 5, o = k - (R + 2) * N - (R + 2), g = new Float32Array(S * S), done = new Uint8Array(S * S), heap = new Heap(256)
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) g[j * S + i] = h[o + j * N + i]
  const local = (c) => { const d = c - o; return ((d / N) | 0) * S + (d % N) }
  let deep = -1
  cells.forEach((c, n) => { const q = local(c); g[q] -= dig * ws[n]; if (ws[n] > 0.5 && (deep < 0 || g[q] < g[deep])) deep = q })
  // The way out: climbing outward from the deepest texel by the lowest ground each time, the highest passed before the patch's edge.
  let spill = g[deep]
  done[deep] = 1
  heap.push(g[deep], deep)
  while (heap.n > 0) {
    const c = heap.pop(), i = c % S, j = (c / S) | 0
    spill = Math.max(spill, g[c])
    if (i === 0 || j === 0 || i === S - 1 || j === S - 1) break
    for (let b = -S; b <= S; b += S) for (let a = -1; a <= 1; a++) if (!done[c + a + b]) { done[c + a + b] = 1; heap.push(g[c + a + b], c + a + b) }
  }
  const level = Math.floor((spill - LAKE.below) * 100) / 100, wet = level > g[deep] ? pool(g, deep, level, S) : []
  let swim = 0, low = level
  for (const c of wet) { low = Math.min(low, g[c]); if (level - g[c] >= POND.swim) swim++ }
  const m2 = CELL * CELL
  if (wet.length * m2 < POND.area || swim * m2 < POND.pool || wet.length < POND.share * cells.length) return null
  return { dig, level, depth: level - low, cells: wet.map((c) => o + ((c / S) | 0) * N + (c % S)), area: wet.length * m2 }
}

/** How many of the points `far` lie within `near` of candidate `c`, kept on it as `n`. */
function count(c, far, near) {
  c.n = 0
  for (const p of far) if ((c.x - p.x) ** 2 + (c.z - p.z) ** 2 < near * near) c.n++
  return c.n
}

/** The extra lakes, pressed into a copy of `h`: { h, ponds, wet }, `wet` with their texels added. */
export function addPonds({ h: before, wet: was, plan, first, seed }) {
  const h = Float32Array.from(before), wet = Uint8Array.from(was), rnd = rng(seed * 15731 + 47), mid = blur(h, 24), wide = blur(h, 60)
  const off = new Uint8Array(N * N), ban = (x, z, r) => {
    const R = Math.ceil(r / CELL), k0 = cellAt(x, z)
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= (r / CELL) ** 2) { const k = k0 + j * N + i; if (k >= 0 && k < N * N) off[k] = 1 }
  }
  for (const [kind, r] of Object.entries(KEEP)) if (Array.isArray(plan[kind])) for (const s of plan[kind]) ban(s.x, s.z, r)
  ban(plan.spawn.x, plan.spawn.z, KEEP.spawn)
  for (const { pts } of [...plan.roads, ...plan.paths]) for (let i = 3; i < pts.length; i += 3) for (const f of [0, 0.5, 1]) ban(pts[i - 3] + (pts[i] - pts[i - 3]) * f, pts[i - 1] + (pts[i + 2] - pts[i - 1]) * f, KEEP.way)
  const apart = distanceTo((k) => wet[k] === 1)
  for (let k = 0; k < N * N; k++) if (h[k] < KEEP.shore || apart[k] < KEEP.lake) off[k] = 1

  const ponds = [], fit = (c) => {
    if (c.lake !== undefined) return c.lake
    c.lake = null
    for (let r = c.least + (POND.radius[1] - c.least) * c.size; c.lake === null && r >= c.least; r *= 0.8) {
      if (!mayHold(h, c, r)) continue
      const b = brush(off, { ...c, r })
      if (b === null || filled(h, b, c.k, POND.digs[POND.digs.length - 1]) === null) continue
      for (const dig of POND.digs) { const lake = filled(h, b, c.k, dig); if (lake !== null && lake.depth <= POND.deepest) { c.lake = { ...lake, b }; break } }
    }
    return c.lake
  }
  for (const { near, worth, slope: steepest, firm = false } of POND.rounds) {
    const away = distanceTo((k) => h[k] < 0 || wet[k] === 1), cands = []
    let far = []
    for (let j = 32; j < N - 32; j += T) for (let i = 32; i < N - 32; i += T) { const k = j * N + i; if (h[k] > 0 && away[k] > near) far.push({ x: xOf(k), z: zOf(k) }) }
    for (let j = 32; j < N - 32; j += 4) for (let i = 32; i < N - 32; i += 4) {
      const k = j * N + i, slope = slopeAt(mid, k, 6)
      if (off[k] || away[k] < 60 || slope > steepest) continue
      // The ground invites a lake where it is level and lies lower than what is round it.
      const f = smoothstep(...POND.tilt, slope), on = firm ? POND.firm : POND.slope, mix = (key) => POND.level[key] + (on[key] - POND.level[key]) * f
      const dx = mid[k + 6] - mid[k - 6], dz = mid[k + 6 * N] - mid[k - 6 * N], l = Math.hypot(dx, dz) || 1
      const c = { k, x: xOf(k), z: zOf(k), ux: -dz / l, uz: dx / l, long: mix('long') * (0.8 + 0.2 * rnd()), core: mix('core'), fall: mix('fall'), least: firm ? POND.small : POND.radius[0], size: rnd(), seed: Math.floor(rnd() * 1e6), invite: 1 + 0.6 * (1 - slope / steepest) + 0.3 * Math.max(-1, Math.min(1, (wide[k] - mid[k]) / 4)), lake: undefined }
      if (count(c, far, near) * STEP * STEP >= worth) cands.push(c)
    }
    for (;;) {
      // Each lake only ever lowers the others' counts, so a count from an earlier turn is a ceiling, and most need no counting again.
      cands.sort((a, b) => b.n * b.invite - a.n * a.invite)
      let best = null, tried = 0
      for (const c of cands) {
        if (tried >= 12 || (best !== null && c.n * c.invite * 1.3 <= best.s) || c.n * STEP * STEP < worth) break
        if (c.lake === null || count(c, far, near) * STEP * STEP < worth || fit(c) === null) continue
        tried++
        const s = c.n * c.invite * (1 + 0.3 * Math.min(1, c.lake.area / 1500))
        if (best === null || s > best.s) best = { c, s }
      }
      if (best === null) break
      const { b, dig, level, cells } = best.c.lake
      b.cells.forEach((k, n) => { h[k] -= dig * b.ws[n]; off[k] = 1 })
      for (const k of cells) wet[k] = 1
      const { rec } = ringLake({ cells, level }, h, N, CELL, HALF, []), [shore] = rec.ring
      ponds.push({ id: `l${first + ponds.length}`, ...rec })
      far = far.filter((p) => { for (let i = 0; i < shore.length; i += 2) if ((shore[i] - p.x) ** 2 + (shore[i + 1] - p.z) ** 2 < near * near) return false; return true })
      // Those whose brush would now meet this one are tried again.
      for (const c of cands) if (Math.hypot(c.x - best.c.x, c.z - best.c.z) < 250) c.lake = off[c.k] ? null : undefined
    }
  }
  return { h, wet, ponds }
}
