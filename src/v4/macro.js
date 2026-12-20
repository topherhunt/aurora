// Layer 1: a central cone in the sea under octaves of jitter, finer and finer (pocket-game src/v16/world.js `macro`, with the cone twice as tall).
// The jitter runs on under the sea, so the coast is wherever the land crosses y = 0.
import { noise2, lerp, smoothstep } from './noise.js'

const HALF = 2300 // the massif's own square; past it there is only open sea bed
const R0 = 1150 // mean metres from the centre to where the bare cone meets the sea
const OCT = [[820, 210], [410, 120], [205, 55], [102, 20], [51, 7], [25.6, 3.2], [12.8, 1.6], [6.4, 0.8]] // [metres from one bump to the next, height]; finer bumps are the runtime's (src/v3/fine.js)
const PEAK = 300 // the bare cone's height, twice Pocket's
const APRON = 0.35 // how far up the cone (0 the sea, 1 the centre) its foot is bent down to lowland
const SHELF = [6, 30, 120, 1 / 9], DEEP = 40 // the sea bed: a shelf [depth, the run it is reached in, its width, the slope it leaves by] falling toward DEEP below it
const OUT = [400, 900, 250, 0.8] // the jitter fades over [0] m of sea, or where it stands taller holds at [3] of itself to [2] m out and is gone by [1]
const ISLES = [120, 420, 0.45, 1] // between [0] and [1] m out the two broadest octaves win back [2] and the third gains [3], for islets
const SOUND = [1.5, 12] // water is deepened by up to [0] of itself, falling off over [1] m of depth, so a sound parts an islet from the shore

/** The massif's height (m) at (x, z), negative under the sea. */
export function makeMacro(seed) {
  const S = seed * 1000
  const rot = OCT.map((_, o) => [Math.cos(o * 2.39996), Math.sin(o * 2.39996)])
  return (x, z) => {
    const wx = x + 70 * noise2(x / 380, z / 380, S + 4), wz = z + 70 * noise2(x / 380, z / 380, S + 5)
    const r = Math.hypot(wx, wz) + 1e-9, cx = wx / r, cz = wz / r, edge = smoothstep(HALF - 300, HALF - 60, Math.max(Math.abs(x), Math.abs(z)))
    // 1 at the centre, 0 where the bare cone meets the sea, negative beyond.
    const c = 1 - r / (R0 * (1 + 0.15 * noise2(cx * 1.1, cz * 1.1, S + 2) + 0.07 * noise2(cx * 2.9, cz * 2.9, S + 3))) - 1.2 * edge, d = -c * R0
    const cone = c > 0 ? PEAK * Math.min(c, 1.3) ** 1.2 * (0.25 + 0.75 * smoothstep(0, APRON, c)) : -SHELF[0] * smoothstep(0, SHELF[1], d) - (d > SHELF[2] ? DEEP * (1 - Math.exp((-SHELF[3] * (d - SHELF[2])) / DEEP)) : 0)
    const isles = c > 0 ? 0 : smoothstep(ISLES[0], ISLES[1], d)
    const out = (c > 0 ? 1 : Math.max(smoothstep(OUT[0], 0, d), OUT[3] * smoothstep(OUT[1], OUT[2], d))) * (1 - edge)
    const ease = out * (c > 0 ? 0.3 + 0.7 * smoothstep(0, 0.28, c) : 0.3 + ISLES[2] * isles), mid = 1 + ISLES[3] * isles
    let fine = 0, broad = 0
    if (out > 0) for (let o = 0; o < OCT.length; o++) {
      const [l, a] = OCT[o], [co, si] = rot[o], v = a * noise2((x * co - z * si) / l, (x * si + z * co) / l, S + 20 + o)
      if (o < 2) broad += ease * v; else fine += out * (o === 2 ? mid : 1) * v
    }
    // Inland, hollows bottom out on a floor that rises with the cone, so the sea never stands inland. The floor keeps a share of the fine jitter.
    const base = 6 + 30 * Math.max(c, 0), held = smoothstep(0.05, 0.22, c), v = cone + broad + fine, u = v - base
    const h = lerp(v, base + 0.5 * (u + Math.sqrt(u * u + 144)), held)
    const top = h + fine * (0.5 - 0.25 * smoothstep(0.2, 0.4, c)) * smoothstep(0, 20, h - v)
    return top < 0 ? top * (1 + SOUND[0] * Math.exp(top / SOUND[1])) : top
  }
}
