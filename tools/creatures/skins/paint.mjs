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
const patches = (p, f) => noise(p[0] * f, p[1] * f, p[2] * f) + 0.35 * noise(p[0] * f * 2.3 + 9, p[1] * f * 2.3, p[2] * f * 2.3)
/** How much of the stag's nose pad, the bare grey skin round its nostrils, is at `p` where the plain map has `o`. */
const nosePad = (p, o) => smooth(1.15, 0.95, Math.hypot((p[1] - 0.6695) / 0.0165, (p[2] - 0.0103) / 0.0265)) * smooth(0.41, 0.42, p[0]) * smooth(0.17, 0.09, o[0] - o[2])

/** Its coat's own light and shade: 0.5 on the flank, less in the fur's grain and creases. */
const furOf = (L) => clamp(0.5 + (L - 0.29) * 1.5)
const STAG = {
  'red-nose': ({ p, o }) => {
    const l = lumOf(o)
    return mix3(o, [clamp(0.3 + 1.9 * l), clamp(0.01 + 0.2 * l + 1.5 * Math.max(0, l - 0.34)), clamp(0.02 + 0.2 * l + 1.5 * Math.max(0, l - 0.34))], nosePad(p, o))
  },
  pinto: ({ p, o, L }) => {
    const white = Math.max(smooth(0.0, 0.05, patches([p[0] + 1.9, p[1] + 0.35, p[2] + 0.2], 4.2) + 0.12 * noise(p[0] * 28, p[1] * 28, p[2] * 28) - 0.12 - 0.6 * smooth(0.22, 0.3, p[0])), smooth(0.25, 0.22, p[1] + 0.02 * noise(p[0] * 20, p[1] * 20, p[2] * 20)))
    return mix3(ramp(furOf(L), hex(0x2a1208), hex(0x6e3618), hex(0xa86a3c)), ramp(furOf(L), hex(0x9a9088), hex(0xe6e0d6), hex(0xfaf6ee)), white)
  },
  palomino: ({ p, L }) => {
    const cream = Math.max(smooth(0.3, 0.16, p[1]), smooth(-0.3, -0.4, p[0]) * smooth(0.4, 0.5, p[1]), smooth(0.36, 0.3, p[1]) * 0.5)
    return mix3(ramp(furOf(L), hex(0x6a4418), hex(0xbe8a48), hex(0xe8c88c)), ramp(furOf(L), hex(0x94806a), hex(0xe6d8ba), hex(0xfaf2de)), cream)
  },
  dapple: ({ p, L }) => {
    const q = p.map((v, i) => v + 0.012 * noise(p[0] * 30 + i * 7, p[1] * 30, p[2] * 30))
    const [f1, f2] = worley(q[0] * 20, q[1] * 20, q[2] * 20)
    const spot = 0.55 * smooth(0.08, 0.4, f2 - f1) * smooth(0.3, 0.42, p[1]) * smooth(0.3, 0.2, p[0])
    const dark = Math.max(smooth(0.3, 0.18, p[1]), 0)
    const coat = mix3(ramp(furOf(L), hex(0x34363a), hex(0x7c7f84), hex(0xb4b7ba)), ramp(furOf(L), hex(0x5c5f64), hex(0xb2b4b6), hex(0xdcdedf)), spot)
    return mix3(coat, ramp(furOf(L), hex(0x101114), hex(0x34363a), hex(0x64676c)), dark)
  },
}

const FOX = {
  white: ({ L }) => ramp(L, hex(0x7a7f8a), hex(0xe8eaef), hex(0xffffff)),
  silver: ({ L }) => ramp(L, hex(0x14161c), hex(0x5a6068), hex(0xc4cad2)),
  calico: ({ p, o, L }) => {
    const n = patches(p, 5)
    const dark = smooth(-0.1, -0.2, n), pale = smooth(0.25, 0.4, n)
    return mix3(mix3(o, ramp(L, hex(0x020202), hex(0x15151a), hex(0x44444c)), dark), ramp(L, hex(0xb0b0b0), hex(0xf2f2f0), hex(0xffffff)), pale)
  },
  piebald: ({ p, o, L }) => mix3(ramp(L, hex(0xb0b0b0), hex(0xf4f4f2), hex(0xffffff)), o, smooth(0.1, 0.25, patches(p, 4.5))),
}
const HARE = {
  brown: ({ L }) => ramp(L, hex(0x2a1608), hex(0x8a5a30), hex(0xd8b890)),
  black: ({ L }) => ramp(L, hex(0x020202), hex(0x15151a), hex(0x4a4a52)),
  calico: ({ p, o, L }) => {
    const n = patches(p, 5)
    const dark = smooth(-0.1, -0.2, n), tan = smooth(0.25, 0.4, n)
    return mix3(mix3(o, ramp(L, hex(0x020202), hex(0x15151a), hex(0x44444c)), dark), ramp(L, hex(0x8a4a10), hex(0xd8782a), hex(0xffc890)), tan)
  },
  piebald: ({ p, o, L }) => mix3(o, ramp(L, hex(0x4a2a10), hex(0x9a6a3a), hex(0xd8b890)), smooth(0.1, 0.25, patches(p, 4.5))),
}

// How much of a coat glows after dark at a body point, 0..1, for the coats that do.
const GLOWS = { 'red-nose': ({ p, o }) => nosePad(p, o) * smooth(0.42, 0.3, lumOf(o)) }

const PAINTERS = { stag: STAG, fox: FOX, hare: HARE }
// A texel darker than this in the plain map is an eye or a hoof (or a black sock) and stays as it is, as do the stag's antlers and nose.
const KEEP_BELOW = 0.1

export function paintStrip(species) {
  const names = SKINS[species].map((s) => s.name)
  const glb = join(root, 'public', 'creatures', `${SKIN_FILES[species]}.glb`)
  const body = loadBody(glb, glb.replace(/\.glb$/, '.webp'))
  const tm = texelMap(body, PAINT_PX)
  const { map } = body
  if (map.w !== PAINT_PX) throw new Error(`skins: ${species} map is ${map.w} px, painted at ${PAINT_PX}`)
  const strip = new Uint8Array(SKIN_PX * SKIN_PX * names.length * 4)
  const full = new Float32Array(PAINT_PX * PAINT_PX * 4)
  names.forEach((name, layer) => {
    const paint = PAINTERS[species][name]
    if (!paint) throw new Error(`skins: no painter for ${species} ${name}`)
    for (let i = 0; i < PAINT_PX * PAINT_PX; i++) {
      const o = [map.rgb[i * 3] / 255, map.rgb[i * 3 + 1] / 255, map.rgb[i * 3 + 2] / 255]
      let out = o, glow = 0
      if (tm.cover[i] >= 0) {
        const p = [tm.P[i * 3], tm.P[i * 3 + 1], tm.P[i * 3 + 2]], n = [tm.N[i * 3], tm.N[i * 3 + 1], tm.N[i * 3 + 2]]
        const L = clamp(lumOf(o) / 0.55 * 0.5)
        const painted = paint({ p, n, o, L })
        const bare = species === 'stag' ? (p[1] > 0.8 && p[0] > 0.05 ? 1 : nosePad(p, o)) : 0
        const keep = (1 - bare) * smooth(KEEP_BELOW * 0.6, KEEP_BELOW * 1.4, lumOf(o))
        // The red nose is painted on the bare skin itself, nostrils and all.
        if (GLOWS[name]) glow = GLOWS[name]({ p, o })
        out = name === 'red-nose' ? painted : mix3(o, painted, keep)
      }
      full[i * 4] = out[0]; full[i * 4 + 1] = out[1]; full[i * 4 + 2] = out[2]; full[i * 4 + 3] = 1 - glow / 2
    }
    const f = PAINT_PX / SKIN_PX
    for (let y = 0; y < SKIN_PX; y++) for (let x = 0; x < SKIN_PX; x++) for (let k = 0; k < 4; k++) {
      let s = 0
      for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) s += full[((y * f + dy) * PAINT_PX + x * f + dx) * 4 + k]
      strip[((layer * SKIN_PX + y) * SKIN_PX + x) * 4 + k] = Math.round(clamp(s / (f * f)) * 255)
    }
  })
  return { w: SKIN_PX, h: SKIN_PX * names.length, rgba: strip, names }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv.slice(2)
  const species = which.length ? which : Object.keys(SKINS)
  mkdirSync(join(root, 'public', 'creatures', 'skins'), { recursive: true })
  for (const sp of species) {
    const s = paintStrip(sp)
    writeWebp(join(root, 'public', 'creatures', 'skins', `${SKIN_FILES[sp]}.webp`), s.w, s.h, s.rgba, 85)
    console.log(sp, s.names.length, 'layers')
  }
}
