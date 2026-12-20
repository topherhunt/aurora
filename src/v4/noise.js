// Seeded gradient noise, hash and random stream: pocket-game's (src/v16/noise.js), so a seed gives the same massif in both games.
const imul = Math.imul

export function hash2(x, y, s) {
  let h = imul(x, 0x27d4eb2d) ^ imul(y, 0x165667b1) ^ imul(s, 0x9e3779b1)
  h = imul(h ^ (h >>> 15), 0x85ebca6b)
  h = imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/** A deterministic stream of numbers in [0, 1). */
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = imul(t ^ (t >>> 15), t | 1)
    t ^= t + imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)

function grad2(h, x, y) {
  switch (h & 7) {
    case 0: return x + y
    case 1: return x - y
    case 2: return -x + y
    case 3: return -x - y
    case 4: return x * 1.4142
    case 5: return -x * 1.4142
    case 6: return y * 1.4142
    default: return -y * 1.4142
  }
}

/** Gradient noise in about [-1, 1]. */
export function noise2(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
  const u = fade(xf), v = fade(yf)
  const a = grad2(hash2(xi, yi, s), xf, yf), b = grad2(hash2(xi + 1, yi, s), xf - 1, yf)
  const c = grad2(hash2(xi, yi + 1, s), xf, yf - 1), d = grad2(hash2(xi + 1, yi + 1, s), xf - 1, yf - 1)
  return (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v) * 0.72
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const lerp = (a, b, t) => a + (b - a) * t
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
