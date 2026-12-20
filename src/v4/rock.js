// Cliffs and peaks: masses of rock standing on the eased floor, each its region's own skyline, after pocket-game v6.1 (_TERRAIN_V4_PROGRESS.md "Cliffs and peaks"). 2 m window (grid.js).
import { hash2, noise2, rng, clamp, lerp, smoothstep } from './noise.js'
import { N, HALF, CELL, blur, quantile, sample, xOf, zOf } from './grid.js'

// Per region: `from`, the score a cell must reach to be rock; `wall`, the cliff at a mass's edge, metres [least, more]; `sheer`, the share of that edge with a cliff and not a slope; `step`, how far (m) neighbouring cells of one mass stand apart; `chips`, the gain on the broken facets; `blocks`, how far its faces break into ledged blocks.
export const STYLE = {
  crags: { from: 0.36, wall: [3, 8], sheer: 0.45, step: 3, chips: 0.65, blocks: 0.9 },
  alps: { from: -0.08, wall: [4, 12], sheer: 0.4, step: 0, chips: 1.1, blocks: 0.35 },
  mesas: { from: 0.12, wall: [0, 0], sheer: 0.55, step: 6, chips: 0.4, blocks: 1 },
}
const KINDS = Object.keys(STYLE)
// The patches of alps and mesas: how many, their radii, how far apart and how high (m, the broad floor's) they may lie. The first alps are the massif's own heart; what is in no patch is crags.
const PATCH = { alps: { count: 4, r: [230, 330], floor: [25, 700] }, mesas: { count: 4, r: [210, 310], floor: [12, 200] }, heart: 520, apart: 1.15, edge: 60 }
const STEEP = { way: 0.82, cliff: 2.7, wander: 0.15, ledge: 36, fine: [0.45, 1] } // the most a mass climbs to the metre where its edge has no cliff (the ways up: she can walk 50 degrees, 1.19) and where it has one, give or take `wander`; metres of height from one ledge to the next; and the gain of the small facets laid on each
const SITES = 52 // metres between the cells a mass is made of
const CHIPS = [[44, 17], [19, 7.5], [8, 2.8]] // [metres across, height] of the broken facets
const BLOCKS = [[30, 0.5], [14, 0.6], [7, 0.55]] // [metres across, share]: each block of a face goes that share of the way to the height at its own middle, so ledges cross the slope

/** Ridged noise in [0, 1], sharp where an octave crosses zero: the crests. */
function ridged(x, z, s, oct) {
  let sum = 0, amp = 0.5, tot = 0, prev = 1
  for (let o = 0; o < oct; o++) { const r = 1 - Math.abs(noise2(x, z, s + o * 31)); sum += amp * r * r * prev; tot += amp; prev = r; x *= 2.1; z *= 2.1; amp *= 0.5 }
  return sum / tot
}

/** Broken rock in about [-1, 0.5]: the upper envelope of tilted pyramids, flat-faced and creased where they meet. */
function chips(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z)
  let top = -9
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const h = hash2(xi + a, zi + b, s), q = hash2(h, 7, s), dx = x - xi - a - (h & 255) / 255, dz = z - zi - b - ((h >>> 8) & 255) / 255, t = ((h >>> 16) & 255) * 0.0123, co = Math.cos(t), si = Math.sin(t)
    const v = ((h >>> 24) & 255) / 510 + ((q & 255) / 255 - 0.5) * 0.9 * dx + (((q >>> 8) & 255) / 255 - 0.5) * 0.9 * dz - 1.15 * Math.max(Math.abs(dx * co + dz * si), Math.abs(dz * co - dx * si))
    if (v > top) top = v
  }
  return top
}

/** The face at `h` broken into angular blocks, `mask` (0..1) how far. */
function breakBlocks(h, mask, S) {
  for (let o = 0; o < BLOCKS.length; o++) {
    const [size, share] = BLOCKS[o], was = Float32Array.from(h), s = S + o
    for (let k = 0; k < h.length; k++) {
      if (mask[k] === 0) continue
      const x = xOf(k) / size, z = zOf(k) / size, xi = Math.floor(x), zi = Math.floor(z)
      let d = Infinity, bx = 0, bz = 0, id = 0
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const q = hash2(xi + a, zi + b, s), px = xi + a + (q & 1023) / 1023, pz = zi + b + ((q >>> 10) & 1023) / 1023, e = (x - px) ** 2 + (z - pz) ** 2
        if (e < d) { d = e; bx = px; bz = pz; id = q }
      }
      const tip = ((id >>> 20) & 63) / 63 - 0.5, roll = ((id >>> 26) & 63) / 63 - 0.5
      h[k] += mask[k] * share * (sample(was, bx * size, bz * size) + 0.5 * size * (tip * (x - bx) + roll * (z - bz)) - was[k])
    }
  }
}

/** Where the alps and the mesas lie: { kind, x, z, r }. */
function patches(broad, seed) {
  const rnd = rng(seed * 3571 + 17), out = []
  let heart = 0
  for (let k = 0; k < broad.length; k += 5) if (broad[k] > broad[heart]) heart = k
  out.push({ kind: 'alps', x: xOf(heart), z: zOf(heart), r: PATCH.heart })
  for (let t = 0; t < 4000; t++) {
    const kind = t % 2 ? 'alps' : 'mesas', P = PATCH[kind], x = (rnd() * 2 - 1) * 1500, z = (rnd() * 2 - 1) * 1500, r = lerp(...P.r, rnd()), y = sample(broad, x, z)
    if (y < P.floor[0] || y > P.floor[1] || out.filter((p) => p.kind === kind).length >= P.count) continue
    if (out.every((p) => Math.hypot(p.x - x, p.z - z) > (p.r + r) * PATCH.apart)) out.push({ kind, x: Math.round(x), z: Math.round(z), r: Math.round(r) })
  }
  return out
}

/** Distance (m) of every marked texel to the nearest unmarked one, by two chamfer sweeps. */
function depthOf(mark) {
  const d = new Float32Array(N * N), D = CELL * Math.SQRT2
  for (let k = 0; k < d.length; k++) d[k] = mark[k] ? 1e4 : 0
  for (let k = N + 1; k < d.length; k++) if (d[k] > 0) d[k] = Math.min(d[k], d[k - 1] + CELL, d[k - N] + CELL, d[k - N - 1] + D, d[k - N + 1] + D)
  for (let k = d.length - N - 2; k >= 0; k--) if (d[k] > 0) d[k] = Math.min(d[k], d[k + 1] + CELL, d[k + N] + CELL, d[k + N + 1] + D, d[k + N - 1] + D)
  return d
}

/** Lowers `h` until no texel climbs more than `tan` (0: any) to the metre over a neighbour, as scree settles. */
function settle(h, tan) {
  const D = CELL * Math.SQRT2
  for (let round = 0; round < 3; round++) {
    for (let k = N + 1; k < h.length - N - 1; k++) if (tan[k] > 0) h[k] = Math.min(h[k], Math.min(h[k - 1], h[k - N]) + CELL * tan[k], Math.min(h[k - N - 1], h[k - N + 1]) + D * tan[k])
    for (let k = h.length - N - 2; k > N; k--) if (tan[k] > 0) h[k] = Math.min(h[k], Math.min(h[k + 1], h[k + N]) + CELL * tan[k], Math.min(h[k + N + 1], h[k + N - 1]) + D * tan[k])
  }
}

/** The cells of rock and the land raised on them. `open` (0..1) marks the eased regions, where none stands. */
export function raiseRock(floor, open, seed) {
  const S = seed * 1000 + 400, broad = blur(floor.map((v) => Math.max(v, 0)), 90), near = blur(floor, 14), spots = patches(broad, seed)
  const w = { crags: 0, alps: 0, mesas: 0 }
  const region = (x, z) => {
    w.alps = w.mesas = 0
    const wob = 70 * noise2(x / 260, z / 260, S) + 25 * noise2(x / 80, z / 80, S + 1)
    for (const p of spots) w[p.kind] = Math.max(w[p.kind], smoothstep(-PATCH.edge, PATCH.edge, p.r + wob - Math.hypot(x - p.x, z - p.z)))
    w.mesas *= 1 - w.alps
    w.crags = 1 - w.alps - w.mesas
    return w
  }

  // Every cell's site, and whether it is rock: in clusters, on the floor's own heights before its hollows.
  const G = Math.ceil((2 * HALF) / SITES) + 4, sx = new Float32Array(G * G), sz = new Float32Array(G * G), rock = new Uint8Array(G * G), rank = new Float32Array(G * G)
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const c = j * G + i, h = hash2(i, j, S + 2), x = (sx[c] = -HALF + (i - 2 + 0.1 + (0.8 * (h & 1023)) / 1023) * SITES), z = (sz[c] = -HALF + (j - 2 + 0.1 + (0.8 * ((h >>> 10) & 1023)) / 1023) * SITES)
    rank[c] = ((h >>> 20) & 1023) / 1023
    if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 60 || sample(floor, x, z) < 3 || sample(open, x, z) > 0.35) continue
    const r = region(x, z), need = KINDS.reduce((s, k) => s + r[k] * STYLE[k].from, 0)
    rock[c] = noise2(x / 210, z / 210, S + 3) + 0.35 * noise2(x / 90, z / 90, S + 4) + 0.2 * clamp((sample(near, x, z) - sample(broad, x, z)) / 25, -1, 1) > need ? 1 : 0
  }

  // edge: metres to the nearest border between rock and none, a straight line between two sites, so it runs smoothly under the 2 m grid. seam: to the nearest border at all.
  const own = new Int32Array(N * N).fill(-1), other = new Int32Array(N * N), edge = new Float32Array(N * N), seam = new Float32Array(N * N), mark = new Uint8Array(N * N)
  for (let k = 0; k < N * N; k++) {
    if (floor[k] < -2) continue
    const x0 = xOf(k), z0 = zOf(k)
    const x = x0 + 13 * noise2(x0 / 47, z0 / 47, S + 5) + 5 * noise2(x0 / 17, z0 / 17, S + 6), z = z0 + 13 * noise2(x0 / 47, z0 / 47, S + 7) + 5 * noise2(x0 / 17, z0 / 17, S + 8)
    const gi = Math.floor((x + HALF) / SITES) + 2, gj = Math.floor((z + HALF) / SITES) + 2
    let me = -1, d = Infinity
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const c = (gj + b) * G + gi + a, e = (x - sx[c]) ** 2 + (z - sz[c]) ** 2; if (e < d) { d = e; me = c } }
    let e1 = 60, s1 = 60, far = me
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const c = (gj + b) * G + gi + a
      if (c === me || c < 0 || c >= G * G) continue
      const q = ((x - sx[c]) ** 2 + (z - sz[c]) ** 2 - d) / (2 * Math.hypot(sx[c] - sx[me], sz[c] - sz[me]))
      if (rock[c] !== rock[me]) { if (q < e1) e1 = q } else if (q < s1) { s1 = q; far = c }
    }
    own[k] = me; other[k] = far; edge[k] = e1; seam[k] = s1; mark[k] = rock[me]
  }
  const deep = depthOf(mark), out = Float32Array.from(floor), mask = new Float32Array(N * N), broken = new Float32Array(N * N), tan = new Float32Array(N * N), small = new Float32Array(N * N)

  for (let k = 0; k < N * N; k++) {
    if (own[k] < 0 || (!mark[k] && edge[k] > 34)) continue
    const x = xOf(k), z = zOf(k), r = region(x, z), mix = (f) => r.crags * f(STYLE.crags) + r.alps * f(STYLE.alps) + r.mesas * f(STYLE.mesas)
    // How far inside the mass, its line broken by creased flutes, bulges and blocks: clefts and buttresses.
    const from = mark[k] ? lerp(edge[k], Math.max(deep[k], edge[k]), smoothstep(8, 24, deep[k])) : -edge[k]
    const c = from + 3.2 * noise2(x / 27, z / 27, S + 9) + 2.6 * (0.6 - 2.2 * Math.abs(noise2(x / 12, z / 12, S + 10))) + 2 * chips(x / 9, z / 9, S + 11), inner = Math.max(from, 0)
    const rough = 0.5 + 0.5 * noise2(x / 60, z / 60, S + 12), cut = smoothstep(-0.35, 0.35, mix((s) => s.sheer) - 0.5 + 0.9 * noise2(x / 75, z / 75, S + 13))
    // Mesas are capped, each cell at its own height; their cliff is all of that.
    const step = (id) => mix((s) => s.step) * (rank[id] * 2 - 1), shelf = lerp(step(own[k]), 0.5 * (step(own[k]) + step(other[k])), 1 - smoothstep(0, 1.6, seam[k]))
    const cap = r.mesas > 0 ? r.mesas * (16 + 11 * noise2(x / 190, z / 190, S + 14)) : 0
    const wall = cut * (mix((s) => s.wall[0] + s.wall[1] * rough * rough * 1.6) + cap), talus = 0.25 * wall, reach = talus / 0.7
    let rise = talus * smoothstep(-reach, 0, c)
    if (c > 0) {
      // The cliff in two tiers, the upper set back by what this stretch gives it, then the slopes above.
      const lower = 0.45 + 0.4 * noise2(x / 50, z / 50, S + 15), back = 3 + 9 * (0.5 + 0.5 * noise2(x / 33, z / 33, S + 16))
      rise += (wall - talus) * (lower * smoothstep(0, 4.5, c) + (1 - lower) * smoothstep(back, back + 4.5, c))
      const alp = (72 * (1 - Math.exp(-inner / 80)) + 0.2 * Math.min(inner, 60)) * (2.3 * ridged(x / 170, z / 170, S + 17, 3) ** 1.25), crag = Math.min(0.45 * inner, 26) * (0.35 + 0.95 * ridged(x / 150, z / 150, S + 18, 3))
      rise += (r.alps * alp * (1 - 0.35 * smoothstep(240, 420, floor[k])) + r.crags * crag) + r.mesas * (0.06 * Math.min(c, 60)) + shelf * smoothstep(2, 14, c)
      let facets = 0
      for (let o = 1; o < CHIPS.length; o++) facets += CHIPS[o][1] * (chips(x / CHIPS[o][0], z / CHIPS[o][0], S + 20 + o) + 0.2)
      const gain = mix((s) => s.chips) * smoothstep(1, 24, c)
      rise += gain * CHIPS[0][1] * (chips(x / CHIPS[0][0], z / CHIPS[0][0], S + 20) + 0.2)
      small[k] = gain * facets
    }
    const clear = 1 - smoothstep(0.35, 0.8, open[k])
    out[k] = floor[k] + rise * clear * smoothstep(0, 3, floor[k])
    mask[k] = clear * smoothstep(-2, 2, c)
    broken[k] = mask[k] * mix((s) => s.blocks)
    if (mask[k] > 0) {
      tan[k] = lerp(STEEP.way, STEEP.cliff, cut ** 3) + STEEP.wander * noise2(x / 22, z / 22, S + 19)
      small[k] *= clear * lerp(...STEEP.fine, cut * cut)
    }
  }
  breakBlocks(out, broken, S + 30)
  // Long faces are parted by sloping ledges, at heights that wander along them.
  for (let k = 0; k < N * N; k++) if (tan[k] > STEEP.way) {
    const x = xOf(k), z = zOf(k), u = (out[k] + 22 * noise2(x / 60, z / 60, S + 26) + 7 * noise2(x / 18, z / 18, S + 27)) / STEEP.ledge, f = Math.abs(u - Math.floor(u) - 0.5) * 2
    tan[k] = lerp(STEEP.way, tan[k], smoothstep(0.3, 0.5, f))
  }
  settle(out, tan)
  for (let k = 0; k < N * N; k++) out[k] += small[k]
  let land = 0, held = 0
  for (let k = 0; k < N * N; k += 3) if (floor[k] > 0) { land++; if (mask[k] > 0.5) held++ }
  return { h: out, mask, spots, share: held / land }
}
