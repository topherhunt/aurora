// Paints each species' alternate coats from its shipped GLB and plain colour map, by place on the body, with no model and no network.
//
//   node tools/creatures/skins/paint.mjs [stag|fox|hare ...]    writes public/creatures/skins/<glb name>.webp
//
// Every atlas texel is mapped to its bind-pose body point and normal (mesh.mjs); a skin is a function of that point and the original texel, so eyes,
// hooves, fur grain and antlers come through the recolour. Painted at the plain map's 512 px and box-filtered to the layer's 256.
// The table of coats (names, order, odds) is src/v2/render/skins.js.

import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SKINS, SKIN_FILES, SKIN_PX } from '../../../src/v2/render/skins.js'
import { loadBody, texelMap, writeWebp } from './mesh.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const PAINT_PX = 512

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const mix = (a, b, t) => a + (b - a) * t
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const hex = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255]

const rnd = (x, y, z) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
/** Smooth value noise in [-1, 1]. */
function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  const fx = x - ix, fy = y - iy, fz = z - iz
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz)
  const c = (a, b, d) => rnd(ix + a, iy + b, iz + d)
  const x0 = mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v)
  const x1 = mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v)
  return mix(x0, x1, w) * 2 - 1
}
/** Distance to the nearest and second-nearest of the jittered cell points around (x, y, z). */
function worley(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  let f1 = 9, f2 = 9
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const cx = ix + a, cy = iy + b, cz = iz + c
    const d = Math.hypot(cx + rnd(cx, cy, cz * 3 + 1) - x, cy + rnd(cx * 5 + 2, cy, cz) - y, cz + rnd(cx, cy * 7 + 3, cz) - z)
    if (d < f1) { f2 = f1; f1 = d } else if (d < f2) f2 = d
  }
  return [f1, f2]
}

/** A three-stop gradient map of luminance. */
const ramp = (L, dark, mid, light) => (L < 0.5 ? mix3(dark, mid, L * 2) : mix3(mid, light, (L - 0.5) * 2))
const lumOf = (o) => 0.2126 * o[0] + 0.7152 * o[1] + 0.0722 * o[2]

// ctx: p [x y z] and n [x y z] on the body, o the original texel [r g b] 0..1, L its luminance scaled so a mid coat sits near 0.5.
// Each returns the painted [r g b] 0..1, or the original where the skin leaves it.
const STAG = {
  'red-nose': ({ p, n, o }) => {
    const d = Math.hypot(p[0] - 0.447, p[1] - 0.676, p[2] - 0.01)
    const w = smooth(0.098, 0.074, d)
    if (w <= 0) return o
    const lit = clamp(0.62 + 0.5 * (n[0] * 0.3 + n[1] * 0.8 + n[2] * 0.45))
    const red = [clamp(0.95 * lit + 0.1), 0.04 * lit, 0.05 * lit]
    const hl = Math.pow(clamp(n[0] * 0.35 + n[1] * 0.8 + n[2] * 0.48), 18) * 0.85
    return mix3(o, [clamp(red[0] + hl), clamp(red[1] + hl), clamp(red[2] + hl)], w)
  },
  polka: ({ p, L }) => {
    const [f1] = worley(p[0] * 9, p[1] * 9, p[2] * 9)
    const dot = smooth(0.4, 0.34, f1)
    return mix3(ramp(L, hex(0x9a4a8a), hex(0xffb3d1), hex(0xfff0f6)), ramp(L, hex(0x2a1a8a), hex(0x5a3ad8), hex(0x9a8aff)), dot)
  },
  stripes: ({ p, L }) => {
    const s = smooth(-0.15, 0.15, Math.sin(p[0] * 34 + noise(p[0] * 4, p[1] * 4, p[2] * 4) * 1.6))
    return mix3(ramp(L, hex(0x1a4aa0), hex(0x2f8cff), hex(0x9fd0ff)), ramp(L, hex(0xb08a00), hex(0xffd21f), hex(0xfff3a0)), s)
  },
  cow: ({ p, L }) => {
    const n = noise(p[0] * 4.5, p[1] * 4.5, p[2] * 4.5) + 0.4 * noise(p[0] * 11, p[1] * 11, p[2] * 11)
    return mix3(ramp(L, hex(0xb8b8b8), hex(0xf4f4f0), hex(0xffffff)), ramp(L, hex(0x050505), hex(0x161616), hex(0x3a3a3a)), smooth(0.0, 0.1, n))
  },
  harlequin: ({ p, L }) => {
    const k = (Math.floor(p[0] * 9) + Math.floor(p[1] * 9) + Math.floor(p[2] * 9)) & 1
    return k ? ramp(L, hex(0x7a1a8a), hex(0xd23ae8), hex(0xf5b0ff)) : ramp(L, hex(0xc86a00), hex(0xff9a1f), hex(0xffe0a0))
  },
  teal: ({ p, L }) => {
    const belly = smooth(0.62, 0.3, p[1])
    return mix3(ramp(L, hex(0x006a6a), hex(0x1fd0c0), hex(0xb0fff0)), ramp(L, hex(0xa09000), hex(0xfff23a), hex(0xffffc0)), belly)
  },
  giraffe: ({ p, L }) => {
    const [f1, f2] = worley(p[0] * 7, p[1] * 7, p[2] * 7)
    const seam = smooth(0.1, 0.02, f2 - f1)
    return mix3(ramp(L, hex(0xa86a10), hex(0xf0b030), hex(0xfff0a0)), ramp(L, hex(0x3a1a05), hex(0x5a2c0a), hex(0x8a5020)), seam)
  },
  socks: ({ p, o, L }) => {
    const leg = smooth(0.42, 0.3, p[1])
    if (leg <= 0) return o
    const band = smooth(-0.1, 0.1, Math.sin(p[1] * 70))
    const c = mix3(ramp(L, hex(0x800010), hex(0xe01830), hex(0xff8090)), ramp(L, hex(0xc8c8c8), hex(0xf8f8f8), hex(0xffffff)), band)
    return mix3(o, c, leg)
  },
  sunset: ({ p, L }) => {
    const t = clamp((p[1] - 0.05) / 0.75)
    const c = t < 0.5 ? mix3(hex(0xff5aa0), hex(0xff9030), t * 2) : mix3(hex(0xff9030), hex(0x7a2fd0), (t - 0.5) * 2)
    return [clamp(c[0] * (0.45 + L * 1.1)), clamp(c[1] * (0.45 + L * 1.1)), clamp(c[2] * (0.45 + L * 1.1))]
  },
}

const patches = (p, f) => noise(p[0] * f, p[1] * f, p[2] * f) + 0.35 * noise(p[0] * f * 2.3 + 9, p[1] * f * 2.3, p[2] * f * 2.3)
const FOX = {
  white: ({ L }) => ramp(L, hex(0x7a7f8a), hex(0xe8eaef), hex(0xffffff)),
  silver: ({ L }) => ramp(L, hex(0x14161c), hex(0x5a6068), hex(0xc4cad2)),
  black: ({ L }) => ramp(L, hex(0x020202), hex(0x14141a), hex(0x4a4a52)),
  calico: ({ p, o, L }) => {
    const n = patches(p, 5)
    const dark = smooth(-0.1, -0.2, n), pale = smooth(0.25, 0.4, n)
    return mix3(mix3(o, ramp(L, hex(0x020202), hex(0x15151a), hex(0x44444c)), dark), ramp(L, hex(0xb0b0b0), hex(0xf2f2f0), hex(0xffffff)), pale)
  },
  piebald: ({ p, o, L }) => mix3(ramp(L, hex(0xb0b0b0), hex(0xf4f4f2), hex(0xffffff)), o, smooth(0.1, 0.25, patches(p, 4.5))),
}
const HARE = {
  brown: ({ L }) => ramp(L, hex(0x2a1608), hex(0x8a5a30), hex(0xd8b890)),
  grey: ({ L }) => ramp(L, hex(0x1a1c20), hex(0x70747c), hex(0xd0d4da)),
  black: ({ L }) => ramp(L, hex(0x020202), hex(0x15151a), hex(0x4a4a52)),
  calico: ({ p, o, L }) => {
    const n = patches(p, 5)
    const dark = smooth(-0.1, -0.2, n), tan = smooth(0.25, 0.4, n)
    return mix3(mix3(o, ramp(L, hex(0x020202), hex(0x15151a), hex(0x44444c)), dark), ramp(L, hex(0x8a4a10), hex(0xd8782a), hex(0xffc890)), tan)
  },
  piebald: ({ p, o, L }) => mix3(o, ramp(L, hex(0x4a2a10), hex(0x9a6a3a), hex(0xd8b890)), smooth(0.1, 0.25, patches(p, 4.5))),
}

const PAINTERS = { stag: STAG, fox: FOX, hare: HARE }
// A texel darker than this in the plain map is an eye or a hoof (or a black sock) and stays as it is, as does the stag's antler.
const KEEP_BELOW = 0.1

export function paintStrip(species) {
  const names = SKINS[species].map((s) => s.name)
  const glb = join(root, 'public', 'creatures', `${SKIN_FILES[species]}.glb`)
  const body = loadBody(glb, glb.replace(/\.glb$/, '.webp'))
  const tm = texelMap(body, PAINT_PX)
  const { map } = body
  if (map.w !== PAINT_PX) throw new Error(`skins: ${species} map is ${map.w} px, painted at ${PAINT_PX}`)
  const strip = new Uint8Array(SKIN_PX * SKIN_PX * names.length * 3)
  const full = new Float32Array(PAINT_PX * PAINT_PX * 3)
  names.forEach((name, layer) => {
    const paint = PAINTERS[species][name]
    if (!paint) throw new Error(`skins: no painter for ${species} ${name}`)
    for (let i = 0; i < PAINT_PX * PAINT_PX; i++) {
      const o = [map.rgb[i * 3] / 255, map.rgb[i * 3 + 1] / 255, map.rgb[i * 3 + 2] / 255]
      let out = o
      if (tm.cover[i] >= 0) {
        const p = [tm.P[i * 3], tm.P[i * 3 + 1], tm.P[i * 3 + 2]], n = [tm.N[i * 3], tm.N[i * 3 + 1], tm.N[i * 3 + 2]]
        const L = clamp(lumOf(o) / 0.55 * 0.5)
        const painted = paint({ p, n, o, L })
        const antler = species === 'stag' && p[1] > 0.8 && p[0] > 0.05
        const keep = antler ? 0 : smooth(KEEP_BELOW * 0.6, KEEP_BELOW * 1.4, lumOf(o))
        // The red nose is a spot on the plain coat, so its own dark texels (nostril) stay under it too.
        out = name === 'red-nose' ? painted : mix3(o, painted, keep)
      }
      full[i * 3] = out[0]; full[i * 3 + 1] = out[1]; full[i * 3 + 2] = out[2]
    }
    const f = PAINT_PX / SKIN_PX
    for (let y = 0; y < SKIN_PX; y++) for (let x = 0; x < SKIN_PX; x++) for (let k = 0; k < 3; k++) {
      let s = 0
      for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) s += full[((y * f + dy) * PAINT_PX + x * f + dx) * 3 + k]
      strip[((layer * SKIN_PX + y) * SKIN_PX + x) * 3 + k] = Math.round(clamp(s / (f * f)) * 255)
    }
  })
  return { w: SKIN_PX, h: SKIN_PX * names.length, rgb: strip, names }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv.slice(2)
  const species = which.length ? which : Object.keys(SKINS)
  mkdirSync(join(root, 'public', 'creatures', 'skins'), { recursive: true })
  for (const sp of species) {
    const s = paintStrip(sp)
    writeWebp(join(root, 'public', 'creatures', 'skins', `${SKIN_FILES[sp]}.webp`), s.w, s.h, s.rgb, 85)
    console.log(sp, s.names.length, 'layers')
  }
}
