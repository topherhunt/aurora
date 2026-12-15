// The Rumpus's paint that the sculpt lacks: a pupil on its blank right eye, the twin of its left's, its teeth, and the inside of its mouth (rumpus-mouth.mjs).
// Each texel is found through the triangles' uvs and coloured by its bind-pose position, so one painter serves the work files' map and the shipped head atlas.

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { readAccessor, readGlb } from './apply-rig-edit.mjs'
import { heading, lipY, toothDepth } from './rumpus-mouth.mjs'

const SS = 4 // samples a texel side
const BLEED = 3 // texels past each island's edge, so filtering at a seam reads the same paint

/** The pupil's middle on the eyeball, its radius, and the glint up and forward of the middle. */
const PUPIL = [0.1905, 0.3095, -0.4475], PUPIL_R = 0.0075
const GLINT = [0.1895, 0.3125, -0.4505], GLINT_R = 0.0022
const BLACK = [18, 16, 18], TEAL = [64, 120, 112]

/** Teeth run from PEARL to IVORY, tooth by tooth and toward the gum; SEAM is the line between two. TOOTH_W is a tooth in degrees of heading, EDGE metres of blend into the lip. */
const PEARL = [244, 240, 228], IVORY = [230, 221, 198], SEAM = [212, 200, 174]
const TOOTH_W = 7, SEAM_W = 0.07, EDGE = 0.0008
const GUM = [104, 30, 34], THROAT = [30, 12, 16], TONGUE = [214, 112, 118], GROOVE = [168, 74, 84]
/** The tongue, an oval in plan (x, z) with a groove down it; the mouth darkens to THROAT from DARK[0] back to DARK[1]. */
const TONGUE_AT = [0.09, -0.425], TONGUE_R = [0.06, 0.062], GROOVE_W = 0.003, DARK = [-0.43, -0.375]
const TOOTH_IN = 0.007

const mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t)
const unit = (u) => Math.min(1, Math.max(0, u))

/** The tooth at `p`: the lower row stands half a tooth off the upper. */
function toothAt(p) {
  const upper = p[1] >= lipY(p), u = heading(p) / TOOTH_W + (upper ? 0 : 0.5), n = Math.floor(u), roll = Math.sin(n * 12.9898 + (upper ? 0 : 4.1)) * 43758.5453
  const gum = unit(1 - toothDepth(p) / 0.006)
  const seam = unit(1 - Math.min(u - n, n + 1 - u) / SEAM_W)
  return mix(mix(PEARL, IVORY, 0.5 * (roll - Math.floor(roll)) + 0.5 * gum), SEAM, seam)
}

/** The paint at `p` on the shell ('shell'), or inside `lipIn` metres from the slit ('palate', 'floor', 'wall'): [r, g, b, share of it over what the map already shows], or null for none. */
function paintAt(p, where, lipIn) {
  const within = (c, r) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < r
  if (where === 'shell') {
    const tooth = unit(toothDepth(p) / EDGE)
    return within(GLINT, GLINT_R) ? TEAL : within(PUPIL, PUPIL_R) ? BLACK : tooth > 0 ? [...toothAt(p), tooth] : null
  }
  if (where === 'wall') return THROAT
  if (lipIn < TOOTH_IN) return toothAt(p)
  const back = unit((p[2] - DARK[0]) / (DARK[1] - DARK[0]))
  const dx = p[0] - TONGUE_AT[0], dz = p[2] - TONGUE_AT[1]
  if (where === 'palate' || Math.hypot(dx / TONGUE_R[0], dz / TONGUE_R[1]) > 1) return mix(GUM, THROAT, back)
  return mix(Math.abs(dx) < GROOVE_W ? GROOVE : TONGUE, THROAT, back * 0.5)
}

/** Metres from `p` to the nearest of the polyline `rim`. */
function toRim(p, rim) {
  let best = Infinity
  for (let i = 0; i + 1 < rim.length; i++) {
    const a = rim[i], ab = rim[i + 1].map((x, k) => x - a[k]), ap = p.map((x, k) => x - a[k])
    const t = unit((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2))
    best = Math.min(best, Math.hypot(...ap.map((x, k) => x - ab[k] * t)))
  }
  return best
}

/**
 * Paint `rgb` (W x H) over the flat mesh `P`, `UV`, `I`, whose last triangles are `mouth.inner`'s (cutMouth). Returns the painted
 * bytes; throws if the pupil found no eye.
 */
export function paint({ P, UV, I }, mouth, rgb, W, H) {
  const sum = new Float32Array(W * H * 3), hit = new Float32Array(W * H), cover = new Uint16Array(W * H), out = Buffer.from(rgb)
  const [palate, floor, wall] = mouth.inner, shell = I.length / 3 - palate - floor - wall
  const whereOf = (t) => (t < shell ? 'shell' : t < shell + palate ? 'palate' : t < shell + palate + floor ? 'floor' : 'wall')
  const pupil = new Set()
  for (let t = 0; t < I.length / 3; t++) {
    const v = [I[3 * t], I[3 * t + 1], I[3 * t + 2]], q = v.map((i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]]), where = whereOf(t)
    const uv = v.map((i) => [UV[2 * i] * W, UV[2 * i + 1] * H])
    const det = (uv[1][0] - uv[0][0]) * (uv[2][1] - uv[0][1]) - (uv[2][0] - uv[0][0]) * (uv[1][1] - uv[0][1])
    if (Math.abs(det) < 1e-12) continue
    const span = (k, size) => [Math.max(0, Math.floor(Math.min(...uv.map((c) => c[k])))), Math.min(size - 1, Math.floor(Math.max(...uv.map((c) => c[k]))))]
    const [x0, x1] = span(0, W), [y0, y1] = span(1, H)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let s = 0; s < SS * SS; s++) {
      const sx = x + ((s % SS) + 0.5) / SS - uv[0][0], sy = y + (Math.floor(s / SS) + 0.5) / SS - uv[0][1]
      const b1 = (sx * (uv[2][1] - uv[0][1]) - (uv[2][0] - uv[0][0]) * sy) / det, b2 = ((uv[1][0] - uv[0][0]) * sy - sx * (uv[1][1] - uv[0][1])) / det
      if (b1 < 0 || b2 < 0 || b1 + b2 > 1) continue
      const p = q[0].map((c, k) => c + b1 * (q[1][k] - c) + b2 * (q[2][k] - c)), at = y * W + x
      cover[at]++
      const c = paintAt(p, where, where === 'shell' ? null : toRim(p, mouth.rim))
      if (c === null) continue
      if (c === BLACK) pupil.add(at)
      const share = c[3] ?? 1
      hit[at] += share
      for (let k = 0; k < 3; k++) sum[3 * at + k] += c[k] * share
    }
  }
  if (pupil.size < 20) throw new Error(`rumpus-paint: only ${pupil.size} texels of pupil -- has the eye moved off PUPIL?`)
  let edge = new Uint8Array(W * H)
  for (let at = 0; at < W * H; at++) {
    if (!hit[at]) continue
    for (let k = 0; k < 3; k++) out[3 * at + k] = Math.round((sum[3 * at + k] + rgb[3 * at + k] * (cover[at] - hit[at])) / cover[at])
    edge[at] = 1
  }
  for (let pass = 0; pass < BLEED; pass++) {
    const next = Uint8Array.from(edge)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const at = y * W + x
      if (cover[at] || edge[at]) continue
      const from = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => (x + dx < 0 || x + dx >= W || y + dy < 0 || y + dy >= H ? -1 : at + dy * W + dx)).filter((n) => n >= 0 && edge[n])
      if (!from.length) continue
      for (let k = 0; k < 3; k++) out[3 * at + k] = Math.round(from.reduce((t, n) => t + out[3 * n + k], 0) / from.length)
      next[at] = 1
    }
    edge = next
  }
  return out
}

/** The image in `input` (bytes or a path) as { rgb, W, H }, on a black canvas `grow` times its side with it at the top left. */
export function readRgb(input, grow = 1) {
  const bytes = Buffer.isBuffer(input) ? input : fs.readFileSync(input)
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', '-'], { input: bytes }).toString().split(' ').map(Number)
  const W = w * grow, H = h * grow
  const rgb = execFileSync('magick', ['-', '-alpha', 'off', '-background', 'black', '-gravity', 'NorthWest', '-extent', `${W}x${H}`, '-depth', '8', 'rgb:-'], { input: bytes, maxBuffer: 1 << 26 })
  if (rgb.length !== W * H * 3) throw new Error(`rumpus-paint: decoded to ${rgb.length} bytes, not ${W}x${H} RGB`)
  return { rgb, W, H }
}

export const writeWebp = (rgb, W, H) => execFileSync('magick', ['-size', `${W}x${H}`, '-depth', '8', 'rgb:-', '-quality', '90', 'webp:-'], { input: rgb, maxBuffer: 1 << 26 })

/** Paint the Rumpus shipped as `glb` into its map `webp`, in place. */
export function paintShipped(glb, webp, mouth) {
  const { json, bin } = readGlb(glb)
  const prim = json.meshes[0].primitives[0], get = (i) => readAccessor(json, bin, i)
  const { rgb, W, H } = readRgb(webp)
  fs.writeFileSync(webp, writeWebp(paint({ P: get(prim.attributes.POSITION), UV: get(prim.attributes.TEXCOORD_0), I: get(prim.indices) }, mouth, rgb, W, H), W, H))
}
