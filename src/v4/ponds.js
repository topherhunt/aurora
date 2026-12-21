// Layer 6, the lakes as the game has them: a broad soft brush widens and deepens every bowl's lake, then hollows more of them where land lies far from any water. It takes the ground's broad shape down toward a bed and leaves its bumps on, and only ever takes height away. It runs after the places and keeps off all of them, so it moves none.
import { Heap } from '../v2/layers/route.js'
import { noise2, rng, smoothstep } from './noise.js'
import { LAKE, lakeOf, pool } from './waters.js'
import { N, CELL, blur, cellAt, slopeAt, xOf, zOf } from './grid.js'

export const POND = {
  below: 1.5, bury: 1.4, // m the water stands under its lowest way out, and the ground its sheet runs on to: the finest bumps take up to 1 m off it
  widen: 2.2, radius: [50, 125], // a bowl's lake is made this many times as long and wide, its mean radius between these m
  depth: [4.5, 8], deepens: 0.09, least: 3, // m the bed is aimed under the water, how that grows with the radius, and the least that comes of it
  cut: 18, // m the brush may take off anywhere
  core: 0.3, fall: 1.4, long: [1.1, 1.9], tilt: [0.04, 0.17], // full inside `core` radii, nothing past `fall`; longer along the contour as the ground tilts
  soft: 24, broad: 10, // m over which it fades beside what it keeps off; the blur that parts shape from bumps
  // Then each round brings the land within `near` m of water, coast included, by lakes that each do so for `worth` m² or more, on broad ground no steeper than `slope`, of these radii and no less water.
  rounds: [{ near: 300, worth: 800, slope: 0.3, radius: [72, 60, 50], area: 4500 }, { near: 300, worth: 800, slope: 0.45, radius: [44, 36, 28], area: 1300 }, { near: 200, worth: 2000, slope: 0.3, radius: [80, 66, 54], area: 5000 }],
}
const KEEP = { towns: 85, castles: 65, roosts: 80, caves: 60, labyrinths: 48, leafkin: 48, spawn: 70, way: 13, lake: 14, shore: 1.5 } // m the brush stays off each, the last a height
const STEP = 16, T = STEP / CELL // the grid the need is counted on, m and texels

/** Metres from each texel to the nearest one marked, over the diagonals. */
export function distanceTo(marked) {
  const d = new Float32Array(N * N).fill(1e6)
  for (let k = 0; k < N * N; k++) if (marked(k)) d[k] = 0
  return spreadOut(d, N, CELL)
}
function spreadOut(d, n, a) {
  const b = a * Math.SQRT2
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; d[k] = Math.min(d[k], d[k - 1] + a, d[k - n] + a, d[k - n - 1] + b, d[k - n + 1] + b) }
  for (let j = n - 2; j > 0; j--) for (let i = n - 2; i > 0; i--) { const k = j * n + i; d[k] = Math.min(d[k], d[k + 1] + a, d[k + n] + a, d[k + n + 1] + b, d[k + n - 1] + b) }
  return d
}

/** Each texel of a grid `S` wide at the lowest of itself and its eight neighbours: a rim read off this is three texels wide, and a line drawn between two texels on it has high ground at both ends. */
function lowered(g, S) {
  const out = Float32Array.from(g)
  for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) { const q = j * S + i; for (let b = -S; b <= S; b += S) for (let a = -1; a <= 1; a++) if (g[q + a + b] < out[q]) out[q] = g[q + a + b] }
  return out
}

/** The lowest crest on any way from texel `from` of a grid `S` wide to its edge or to ground marked in `out`. */
function spillOf(g, S, from, out) {
  const done = new Uint8Array(S * S), heap = new Heap(1024)
  let spill = g[from]
  done[from] = 1
  heap.push(g[from], from)
  for (;;) {
    const c = heap.pop(), i = c % S, j = (c / S) | 0
    spill = Math.max(spill, g[c])
    if (i === 0 || j === 0 || i === S - 1 || j === S - 1 || out[c]) return spill
    for (let b = -S; b <= S; b += S) for (let a = -1; a <= 1; a++) if (!done[c + a + b]) { done[c + a + b] = 1; heap.push(g[c + a + b], c + a + b) }
  }
}

/**
 * The best lake the brush can make at texel `k` with mean radius `r` m, its long axis along (ux, uz), trying the water at each of `levels`; null if none holds `area` m² for POND.cut.
 * It looks at every other texel; `again` finds the same lake on all of them, or null, and only that one may be taken.
 * `off` marks ground to keep off: 1 always, n + 2 the water of lake n; `own` is the lake being widened. The brush also keeps off the ground that falls away under the water's level, so a lake's low side is the hill's own contour.
 */
function press(land, want, step = 2) {
  const { h, broad, off } = land, { k, r, ux, uz, long, seed, own = -1, area, goal, levels } = want
  const cell = CELL * step, R = Math.ceil((r * POND.fall * long * 1.3) / cell) + 2, S = 2 * R + 1, o = k - (R * N + R) * step, mid = R * S + R, depth = Math.min(POND.depth[1], Math.max(POND.depth[0], r * POND.deepens))
  if (Math.min(k % N, N - 1 - (k % N), (k / N) | 0, N - 1 - ((k / N) | 0)) <= R * step) return null
  const g = new Float32Array(S * S), b = new Float32Array(S * S), kept = new Float32Array(S * S).fill(1e6), brush = new Float32Array(S * S), at = (q) => o + (((q / S) | 0) * N + (q % S)) * step
  for (let q = 0; q < S * S; q++) { const c = at(q), f = off[c]; g[q] = h[c]; b[q] = broad[c]; if (f === 1) kept[q] = 0; else if (f > 1 && f !== own + 2) kept[q] = -KEEP.lake }
  spreadOut(kept, S, cell)
  if (kept[mid] <= POND.soft / 2) return null
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const q = j * S + i, x = (i - R) * cell, z = (j - R) * cell, d = Math.hypot((x * ux + z * uz) / long, z * ux - x * uz) / r
    if (d < POND.fall * 1.4 && kept[q] > 0) brush[q] = smoothstep(POND.fall, POND.core, d / (1 + 0.27 * noise2(x / (r * 1.1) + 7.3, z / (r * 1.1) - 2.9, seed) + 0.13 * noise2(x / (r * 0.45), z / (r * 0.45), seed + 1)))
  }
  let best = null
  for (const aim of levels) {
    if (b[mid] - aim + depth > POND.cut * 1.2) break // the levels come highest first
    // What lies outside: from the edge and the ground kept off, over all that is lower than the rim the water needs.
    const room = Float32Array.from(kept), out = new Uint8Array(S * S), line = []
    const mark = (q) => { if (!out[q] && (g[q] < aim + POND.below || kept[q] <= 0)) { out[q] = 1; room[q] = Math.min(0, room[q]); line.push(q) } }
    for (let i = 0; i < S; i++) { mark(i); mark((S - 1) * S + i); mark(i * S); mark(i * S + S - 1) }
    for (let q = 0; q < S * S; q++) if (kept[q] <= 0) mark(q)
    for (let n = 0; n < line.length; n++) { const q = line[n], i = q % S, j = (q / S) | 0; if (i > 0) mark(q - 1); if (i < S - 1) mark(q + 1); if (j > 0) mark(q - S); if (j < S - 1) mark(q + S) }
    if (out[mid]) continue
    spreadOut(room, S, cell)
    const bed = aim - depth, p = Float32Array.from(g)
    let cut = 0, deep = -1
    for (let q = 0; q < S * S && cut <= POND.cut; q++) {
      if (out[q] || brush[q] === 0) continue
      const w = brush[q] * smoothstep(0, POND.soft, room[q]), drop = w * Math.max(0, b[q] - bed)
      cut = Math.max(cut, drop)
      p[q] -= drop
      if (w > 0.4 && (deep < 0 || p[q] < p[deep])) deep = q
    }
    if (cut > POND.cut || deep < 0) continue
    const rim = step === 1 ? lowered(p, S) : p, level = Math.floor((spillOf(rim, S, deep, out) - POND.below) * 100) / 100
    if (level < 1 || level - p[deep] < POND.least) continue
    const reach = pool(rim, deep, level + POND.bury, S), cells = reach.filter((q) => p[q] < level - 0.005), m2 = cells.length * cell * cell
    if (m2 < area) continue
    const score = Math.min(1, m2 / goal) - (0.4 * cut) / POND.cut
    if (best === null || score > best.score) best = { score, aim, level, cut, area: m2, cells, reach, p }
  }
  if (best === null) return null
  const { p } = best
  return { ...best, again: () => press(land, { ...want, area: want.area * 0.85, levels: [best.aim] }, 1), cells: best.cells.map(at), reach: best.reach.map(at), take: () => { for (let q = 0; q < S * S; q++) if (p[q] !== g[q]) { h[at(q)] = p[q]; broad[at(q)] -= g[q] - p[q] } } }
}

/** The way the ground lies at texel k, as the brush has it: its long axis along the contour. */
function lie(mid, k) {
  const dx = mid[k + 6] - mid[k - 6], dz = mid[k + 6 * N] - mid[k - 6 * N], l = Math.hypot(dx, dz) || 1
  return { ux: -dz / l, uz: dx / l, long: POND.long[0] + (POND.long[1] - POND.long[0]) * smoothstep(...POND.tilt, slopeAt(mid, k, 6)) }
}

/** The lakes, pressed into a copy of `h`: { h, lakes, wet }: first those of the bowls `plan.bowls`, under their own ids, then the extra ones; `wet` marks all their water. */
export function addPonds({ h: before, wet: was, plan, seed }) {
  const h = Float32Array.from(before), rnd = rng(seed * 15731 + 47), mid = blur(h, 24), wide = blur(h, 60), broad = blur(h, POND.broad)
  const off = new Uint8Array(N * N), ban = (x, z, r) => {
    const R = Math.ceil(r / CELL), k0 = cellAt(x, z)
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= (r / CELL) ** 2) { const k = k0 + j * N + i; if (k >= 0 && k < N * N) off[k] = 1 }
  }
  const bowls = plan.bowls.map((l) => { let k = cellAt(l.x, l.z), at = Infinity; for (let j = -Math.ceil(l.rz / CELL); j <= l.rz / CELL; j++) for (let i = -Math.ceil(l.rx / CELL); i <= l.rx / CELL; i++) { const c = cellAt(l.x, l.z) + j * N + i; if (was[c] && h[c] < at) { at = h[c]; k = c } } return pool(h, k, l.y) })
  bowls.forEach((cells, n) => { for (const k of cells) off[k] = n + 2 })
  for (const [kind, r] of Object.entries(KEEP)) if (Array.isArray(plan[kind])) for (const s of plan[kind]) ban(s.x, s.z, r)
  ban(plan.spawn.x, plan.spawn.z, KEEP.spawn)
  for (const { pts } of [...plan.roads, ...plan.paths]) for (let i = 3; i < pts.length; i += 3) for (const f of [0, 0.5, 1]) ban(pts[i - 3] + (pts[i] - pts[i - 3]) * f, pts[i - 1] + (pts[i + 2] - pts[i - 1]) * f, KEEP.way)
  for (let k = 0; k < N * N; k++) if (h[k] < KEEP.shore) off[k] = 1

  const wet = new Uint8Array(N * N), lakes = [], land = { h, broad, off }, settle = (id, lake, n) => {
    lake.take()
    for (const k of lake.reach) off[k] = n + 2
    for (const k of lake.cells) wet[k] = 1
    lakes.push({ id, ...lakeOf(lake, h) })
  }
  plan.bowls.forEach((l, n) => {
    const cells = bowls[n], area = cells.length * CELL * CELL, goal = Math.min(POND.radius[1], Math.max(POND.radius[0], Math.sqrt(area / Math.PI) * POND.widen))
    const cx = cells.reduce((s, k) => s + xOf(k), 0) / cells.length, cz = cells.reduce((s, k) => s + zOf(k), 0) / cells.length, own = Math.floor(rnd() * 1e6), found = []
    for (const f of [1, 0.8, 0.62, 0.45]) {
      const r = goal * f
      for (let a = 0; a < 13; a++) {
        const by = r * [0, 0.4, 0.8][Math.ceil(a / 6)], k = cellAt(cx + by * Math.cos(a * 1.0472), cz + by * Math.sin(a * 1.0472)) // the middle, then two rings of six about it
        const lake = press(land, { k, r, ...lie(mid, k), seed: own, own: n, area: Math.max(900, 0.9 * area), goal: Math.PI * goal * goal, levels: [0, 1.2, 3, 5, 7.5].map((d) => l.y + LAKE.below - POND.below - d) })
        if (lake !== null) found.push(lake)
        if (lake !== null && lake.score > 0.7) break
      }
      if (found.some((lake) => lake.score > 0.45)) break
    }
    let lake = null
    for (const c of found.sort((a, b) => b.score - a.score)) if ((lake = c.again()) !== null) break
    for (const k of cells) if (off[k] === n + 2) off[k] = 0
    if (lake !== null) settle(l.id, lake, n) // or the bowl has no room for one, and is left dry
  })

  let last = plan.bowls.length + 1
  for (const { near, worth, slope: steepest, radius, area } of POND.rounds) {
    const away = distanceTo((k) => h[k] < 0 || wet[k] === 1), cands = [], count = (c) => { c.n = 0; for (const p of far) if ((c.x - p.x) ** 2 + (c.z - p.z) ** 2 < near * near) c.n++; return c.n * STEP * STEP }
    let far = []
    for (let j = 32; j < N - 32; j += T) for (let i = 32; i < N - 32; i += T) { const k = j * N + i; if (h[k] > 0 && away[k] > near) far.push({ x: xOf(k), z: zOf(k) }) }
    for (let j = 32; j < N - 32; j += 4) for (let i = 32; i < N - 32; i += 4) {
      const k = j * N + i, slope = slopeAt(mid, k, 6)
      if (off[k] || away[k] < 60 || slope > steepest) continue
      // The ground invites a lake where it is level and lies lower than what is round it.
      const c = { k, x: xOf(k), z: zOf(k), ...lie(mid, k), seed: Math.floor(rnd() * 1e6), area, invite: 1 + 0.6 * (1 - slope / steepest) + 0.3 * Math.max(-1, Math.min(1, (wide[k] - mid[k]) / 4)), lake: undefined }
      if (count(c) >= worth) cands.push(c)
    }
    const fit = (c) => { if (c.lake === undefined) { c.lake = null; const y = broad[c.k]; for (const r of radius) if ((c.lake = press(land, { ...c, r, goal: Math.PI * r * r, levels: [1, 3, 5, 7].map((d) => y - d) })) !== null) break } return c.lake }
    for (;;) {
      // Each lake only ever lowers the others' counts, so a count from an earlier turn is a ceiling, and most need no counting again.
      cands.sort((a, b) => b.n * b.invite - a.n * a.invite)
      let best = null, tried = 0
      for (const c of cands) {
        if (tried >= 10 || (best !== null && c.n * c.invite * 1.4 <= best.s) || c.n * STEP * STEP < worth) break
        if (c.lake === null || count(c) < worth || fit(c) === null) continue
        tried++
        const s = c.n * c.invite * (1 + 0.4 * (1 - c.lake.cut / POND.cut))
        if (best === null || s > best.s) best = { c, s }
      }
      if (best === null) break
      const lake = best.c.lake.again()
      if (lake === null) { best.c.lake = null; continue }
      settle(`l${++last}`, lake, last - 2)
      const shore = lake.cells.filter((_, i) => i % 5 === 0)
      far = far.filter((p) => !shore.some((k) => (xOf(k) - p.x) ** 2 + (zOf(k) - p.z) ** 2 < near * near))
      // Those whose brush would now meet this one are tried again.
      for (const c of cands) if (Math.hypot(c.x - best.c.x, c.z - best.c.z) < 400) c.lake = off[c.k] ? null : undefined
    }
  }
  return { h, wet, lakes }
}
