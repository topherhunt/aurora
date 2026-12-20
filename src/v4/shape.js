// Layer 2, the valleys raised into curves, and the eased regions: gentler ground that keeps its bumps. Both work on the 2 m window (grid.js).
import { rng, smoothstep } from './noise.js'
import { N, CELL, at, blur, quantile, slopeAt, xOf, zOf } from './grid.js'

export const VALLEY = { reach: 100, broad: 12, share: 1 / 3, shore: [0, 25] } // the surroundings' mean is a blur of `reach`, the valley itself one of `broad`, so the bumps ride on the raise untouched; valleys end `share` as deep below it as the mountains stand above; the raise fades in over the first `shore` m above the sea
export const EASE = {
  count: 40, radius: [45, 110], tries: 9000, gap: 1.25, maxTilt: 0.3, // regions, their radii, how far apart (times the two radii) and the steepest natural tilt one may have
  pull: 0.85, level: 0.65, fall: 1.1, // how far the broad shape goes toward the smooth one, how far that one's tilt is lowered, and how many radii the edge takes to fade out
  broad: 18, tilt: 64, // the blurs that part bumps from the broad shape, and the broad shape from the tilt it is eased to
  bumps: 1.35, // the bumps' gain inside, making good what the split takes from the middling ones
}

/** Layer 2. Ground above its surroundings' mean is left alone; ground below is raised, the deeper the more. */
export function raiseValleys(h) {
  const land = h.map((v) => Math.max(v, 0)), ref = blur(land, VALLEY.reach), broad = blur(land, VALLEY.broad)
  const up = [], down = []
  for (let k = 0; k < h.length; k += 7) if (h[k] > 1) (broad[k] > ref[k] ? up : down).push(Math.abs(broad[k] - ref[k]))
  // Depth d becomes L (1 - exp(-d / L)): the rim keeps its slope and the centre levels out. L is solved so the deep valleys stand at `share` of the tall mountains.
  const want = VALLEY.share * quantile(up, 0.95), deep = quantile(down, 0.95)
  let lo = 1, hi = 400
  for (let n = 0; n < 40; n++) { const L = (lo + hi) / 2; if (L * (1 - Math.exp(-deep / L)) < want) lo = L; else hi = L }
  const L = lo, out = new Float32Array(h.length)
  for (let k = 0; k < h.length; k++) {
    const v = h[k], d = ref[k] - broad[k]
    out[k] = v <= 0 || d <= 0 ? v : v + (d - L * (1 - Math.exp(-d / L))) * smoothstep(VALLEY.shore[0], VALLEY.shore[1], Math.min(v, broad[k]))
  }
  return { h: out, stats: { L, mountains: quantile(up, 0.95), before: deep, after: want } }
}

/** A round region's weight at texel offset (di, dj): 1 inside, fading over `fall` radii, its outline broken by `phase`. */
function weight(di, dj, r, fall, phase) {
  const a = Math.atan2(dj, di), d = (Math.hypot(di, dj) * CELL) / (r * (1 + 0.16 * Math.sin(2 * a + phase) + 0.1 * Math.sin(3 * a + 2.1 * phase)))
  return smoothstep(1 + fall, 1, d)
}

/** Calls fn(texel, weight) over a region {x, z, r} and its fading edge. */
export function eachTexel({ i, j, r, phase }, fall, fn) {
  const R = Math.ceil((r * 1.26 * (1 + fall)) / CELL)
  for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
    if (i + di < 0 || j + dj < 0 || i + di >= N || j + dj >= N) continue
    const w = weight(di, dj, r, fall, phase)
    if (w > 0) fn(at(i + di, j + dj), w)
  }
}

/** The eased regions: where the land is closest to gentle already, its broad shape is pulled toward its own smooth tilt and the bumps are left on it. */
export function easeRegions(h, seed) {
  const broad = blur(h, EASE.broad), tilt = blur(h, EASE.tilt), rnd = rng(seed * 7919 + 11), cand = []
  for (let t = 0; t < EASE.tries; t++) {
    const i = 100 + Math.floor(rnd() * (N - 200)), j = 100 + Math.floor(rnd() * (N - 200)), r = EASE.radius[0] + (EASE.radius[1] - EASE.radius[0]) * rnd(), k = at(i, j)
    if (h[k] < 2 || slopeAt(tilt, k) > EASE.maxTilt) continue
    let move = 0, wet = false
    for (let a = 0; a < 16 && !wet; a++) for (const f of [0.4, 0.75, 1]) {
      const q = at(i + Math.round((Math.cos(a * 0.3927) * r * f) / CELL), j + Math.round((Math.sin(a * 0.3927) * r * f) / CELL))
      move += Math.abs(broad[q] - tilt[q]) / 48
      if (h[q] < 2) wet = true
    }
    if (!wet) cand.push({ i, j, r, phase: rnd() * 6.283, cost: move + 40 * slopeAt(tilt, k) })
  }
  cand.sort((a, b) => a.cost - b.cost)
  const regions = []
  for (const c of cand) {
    if (regions.length >= EASE.count) break
    if (regions.every((p) => Math.hypot(p.i - c.i, p.j - c.j) * CELL > (p.r + c.r) * EASE.gap)) regions.push(c)
  }
  const mask = new Float32Array(h.length)
  for (const g of regions) eachTexel(g, EASE.fall, (k, w) => { if (w > mask[k]) mask[k] = w })
  // lean: how far the tilt stands under each region's middle, averaged by weight, so it runs on smoothly where two fading edges meet.
  const out = Float32Array.from(h), lean = new Float32Array(h.length), sum = new Float32Array(h.length)
  for (const g of regions) eachTexel(g, EASE.fall, (k, w) => { lean[k] += w * w * (tilt[at(g.i, g.j)] - tilt[k]); sum[k] += w })
  for (let k = 0; k < h.length; k++) if (mask[k] > 0 && h[k] > 0) out[k] = h[k] + smoothstep(2, 14, broad[k]) * (EASE.pull * EASE.level * lean[k] / sum[k] + mask[k] * (EASE.pull * (tilt[k] - broad[k]) + (EASE.bumps - 1) * (h[k] - broad[k])))
  return { h: out, mask, regions: regions.map((g) => ({ x: xOf(g.i), z: zOf(g.j * N), r: Math.round(g.r) })) }
}
