// The Lithian's eyes, painted into its shipped colour map by ship-lithian.mjs: an almond each side of the head, dark in the colour and its glow in the ALPHA, which render/lithians.js adds as electric-blue light.
// Each texel is found on tier 0 through its uvs and tested at its bind-pose position, so the eyes sit where the rig puts them whatever the atlas looks like.

import { execFileSync } from 'node:child_process'
import { readAccessor, readGlb } from './apply-rig-edit.mjs'

const EYE = [-0.01, 0.19, -0.525] // the almonds' centre line, across the head
const HALF_L = 0.018, HALF_H = 0.007, SLANT = 0.004, INSET = 0.035 // INSET keeps the mouth and palate between them unpainted
const SS = 4 // samples a texel side

/** How much eye at bind-space `p`: 0 outside, 1/3 at the rim to 1 at the core. */
function glowAt(p) {
  const dx = p[0] - EYE[0], dy = p[1] - EYE[1], dz = p[2] - EYE[2]
  if (Math.abs(dx) < INSET) return 0
  const u = dz / HALF_L
  const lens = 1 - u * u - Math.abs(dy - SLANT * u) / HALF_H
  if (lens <= 0) return 0
  const s = Math.min(1, lens / 0.7)
  return (0.5 + s * s * (3 - 2 * s)) / 1.5
}

/** Paints the eyes of the Lithian shipped as `glb` into its map `webp`, in place. */
export function paintEyes(glb, webp) {
  const { json, bin } = readGlb(glb)
  const prim = json.meshes.map((m) => m.primitives[0]).sort((a, b) => json.accessors[b.indices].count - json.accessors[a.indices].count)[0]
  const P = readAccessor(json, bin, prim.attributes.POSITION), UV = readAccessor(json, bin, prim.attributes.TEXCOORD_0), I = readAccessor(json, bin, prim.indices)
  // The mouth's caps mirror the lips' uvs inward, onto texels the head shows: they must not count as this texel's surface.
  const J = readAccessor(json, bin, prim.attributes.JOINTS_0), Wt = readAccessor(json, bin, prim.attributes.WEIGHTS_0)
  const marks = json.skins[0].joints.flatMap((n, k) => (['Palate', 'Tongue'].includes(json.nodes[n].name) ? [k] : []))
  if (marks.length !== 2) throw new Error('paintEyes: the skin has no Palate and Tongue')
  const inMouth = (i) => [0, 1, 2, 3].some((k) => marks.includes(J[4 * i + k]) && Wt[4 * i + k] > 0)
  const size = execFileSync('magick', ['identify', '-format', '%w %h', webp]).toString().split(' ').map(Number)
  const [W, H] = size
  const rgba = execFileSync('magick', [webp, '-depth', '8', 'rgba:-'], { maxBuffer: 1 << 26 })
  if (rgba.length !== W * H * 4) throw new Error(`paintEyes: ${webp} decoded to ${rgba.length} bytes, not ${W}x${H} RGBA`)
  const glow = new Float32Array(W * H), cover = new Float32Array(W * H), eye = new Float32Array(W * H)
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]]
    if (!v.some((i) => Math.hypot(P[3 * i + 1] - EYE[1], P[3 * i + 2] - EYE[2]) < 0.08) || v.some(inMouth)) continue
    const uv = v.map((i) => [UV[2 * i] * W, UV[2 * i + 1] * H])
    const det = (uv[1][0] - uv[0][0]) * (uv[2][1] - uv[0][1]) - (uv[2][0] - uv[0][0]) * (uv[1][1] - uv[0][1])
    if (Math.abs(det) < 1e-12) continue
    const x0 = Math.max(0, Math.floor(Math.min(...uv.map((q) => q[0])))), x1 = Math.min(W - 1, Math.floor(Math.max(...uv.map((q) => q[0]))))
    const y0 = Math.max(0, Math.floor(Math.min(...uv.map((q) => q[1])))), y1 = Math.min(H - 1, Math.floor(Math.max(...uv.map((q) => q[1]))))
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
        const sx = px + (i + 0.5) / SS - uv[0][0], sy = py + (j + 0.5) / SS - uv[0][1]
        const b1 = (sx * (uv[2][1] - uv[0][1]) - (uv[2][0] - uv[0][0]) * sy) / det
        const b2 = ((uv[1][0] - uv[0][0]) * sy - sx * (uv[1][1] - uv[0][1])) / det
        const b0 = 1 - b1 - b2
        if (b0 < 0 || b1 < 0 || b2 < 0) continue
        const p = [0, 1, 2].map((k) => b0 * P[3 * v[0] + k] + b1 * P[3 * v[1] + k] + b2 * P[3 * v[2] + k])
        const g = glowAt(p)
        const at = py * W + px
        cover[at]++
        glow[at] += g
        eye[at] += g > 0 ? 1 : 0
      }
    }
  }
  let painted = 0
  const out = Buffer.from(rgba)
  for (let at = 0; at < W * H; at++) {
    if (cover[at] === 0 || eye[at] === 0) continue
    const g = glow[at] / cover[at], e = eye[at] / cover[at]
    for (let k = 0; k < 3; k++) out[4 * at + k] = Math.round(rgba[4 * at + k] * (1 - e))
    out[4 * at + 3] = Math.round(255 * (1 - g))
    painted++
  }
  // Bleed two texels past each island's edge, so filtering at a seam reads eye on both sides.
  for (let pass = 0; pass < 2; pass++) {
    const next = Buffer.from(out)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const at = y * W + x
      if (cover[at] > 0 || out[4 * at + 3] < 255) continue
      let best = -1
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const n = (y + dy) * W + (x + dx)
        if (x + dx < 0 || x + dx >= W || y + dy < 0 || y + dy >= H || out[4 * n + 3] === 255) continue
        if (best < 0 || out[4 * n + 3] < out[4 * best + 3]) best = n
      }
      if (best >= 0) out.copy(next, 4 * at, 4 * best, 4 * best + 4)
    }
    out.set(next)
  }
  if (painted < 20) throw new Error(`paintEyes: only ${painted} texels of eye -- has the head moved off EYE?`)
  execFileSync('magick', ['-size', `${W}x${H}`, '-depth', '8', 'rgba:-', '-quality', '90', '-define', 'webp:alpha-quality=100', '-define', 'webp:exact=true', webp], { input: out })
  return painted
}
