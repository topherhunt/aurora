// The human skins' shared pieces (design/27-creature-pipeline.md "Human skins"): a shipped body read from its GLB, an orthographic
// software rasteriser with a depth buffer, the body rasterised into its own UV square, the 2x2 mannequin control sheet, and PNG io via ImageMagick.

import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readAccessor, readGlb } from '../apply-rig-edit.mjs'

export const HERE = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(HERE, '../../..')
export const CREATURES_DIR = path.join(ROOT, 'public/creatures')
export const BODIES = ['human-male-a', 'human-female-a']
/** A master's side: the body's UV square at twice the shipped 256 px, so the pack's downsample antialiases it. */
export const MASTER_PX = 512
export const TILE_PX = 256
/** Front, +z side, back, -z side: the control sheet's cells, row-major in a 2x2 grid. */
export const VIEWS = [0, Math.PI / 2, Math.PI, -Math.PI / 2]

export const masterFile = (body, name) => path.join(HERE, 'masters', `${body}--${name}.webp`)

/** The shipped body's richest tier: positions, normals, uvs, indices, joints, weights. */
export function readBody(id) {
  const { json, bin } = readGlb(path.join(CREATURES_DIR, `${id}.glb`))
  const mesh = json.meshes.find((m) => m.name === id)
  if (mesh === undefined) throw new Error(`${id}: no tier named ${id} (ship-skinned.mjs names tier 0 after the creature)`)
  const p = mesh.primitives[0], a = p.attributes
  const get = (i) => readAccessor(json, bin, i)
  return { positions: get(a.POSITION), normals: get(a.NORMAL), uvs: get(a.TEXCOORD_0), joints: get(a.JOINTS_0), weights: get(a.WEIGHTS_0), indices: get(p.indices) }
}

/** Raw RGBA bytes of any image file: { width, height, data }. */
export function readRgba(file) {
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', file + '[0]']).toString().split(' ').map(Number)
  const data = execFileSync('magick', [file + '[0]', '-alpha', 'on', '-depth', '8', 'rgba:-'], { maxBuffer: 1 << 29 })
  if (data.length !== w * h * 4) throw new Error(`${file}: decoded ${data.length} bytes for ${w}x${h}`)
  return { width: w, height: h, data }
}

export function writePng(file, { width, height, data }) {
  execFileSync('magick', ['-size', `${width}x${height}`, '-depth', '8', 'rgba:-', file], { input: Buffer.from(data.buffer ?? data, data.byteOffset, data.byteLength), maxBuffer: 1 << 29 })
}

/** Bilinear sample of an RGBA image at pixel-space (x, y), clamped. Returns [r,g,b,a] 0-255. */
export function sample(img, x, y, out = [0, 0, 0, 0]) {
  const { width: W, height: H, data } = img
  x = Math.min(Math.max(x - 0.5, 0), W - 1); y = Math.min(Math.max(y - 0.5, 0), H - 1)
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(x0 + 1, W - 1), y1 = Math.min(y0 + 1, H - 1)
  const fx = x - x0, fy = y - y0
  for (let c = 0; c < 4; c++) {
    const a = data[(y0 * W + x0) * 4 + c], b = data[(y0 * W + x1) * 4 + c], d = data[(y1 * W + x0) * 4 + c], e = data[(y1 * W + x1) * 4 + c]
    out[c] = (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy
  }
  return out
}

/** Orthographic view of the figure from azimuth `az` (radians about Y; 0 looks down -x, the face side) in the body's bind space. */
export function makeView(az, W, H, { halfH = 0.56, cy = 0.5 } = {}) {
  const dir = [-Math.cos(az), 0, -Math.sin(az)]
  const right = [-Math.sin(az), 0, Math.cos(az)]
  const s = H / (2 * halfH)
  return {
    W, H, az, dir, right,
    // out = [px, py, depth]; depth grows away from the camera
    project(p, i, out) {
      out[0] = W / 2 + (p[i] * right[0] + p[i + 2] * right[2]) * s
      out[1] = H / 2 - (p[i + 1] - cy) * s
      out[2] = p[i] * dir[0] + p[i + 2] * dir[2]
      return out
    },
  }
}

/** Rasterise body `t` into `view`; `shade(a, b, c, l0, l1, l2, nrm)` returns [r,g,b]. Result: rgba + depth (Infinity where empty). */
export function rasterise(t, view, shade) {
  const { W, H } = view
  const rgba = new Uint8ClampedArray(W * H * 4), depth = new Float32Array(W * H).fill(Infinity)
  const pa = [0, 0, 0], pb = [0, 0, 0], pc = [0, 0, 0]
  for (let i = 0; i < t.indices.length; i += 3) {
    const a = t.indices[i], b = t.indices[i + 1], c = t.indices[i + 2]
    view.project(t.positions, a * 3, pa); view.project(t.positions, b * 3, pb); view.project(t.positions, c * 3, pc)
    const den = (pb[1] - pc[1]) * (pa[0] - pc[0]) + (pc[0] - pb[0]) * (pa[1] - pc[1])
    if (Math.abs(den) < 1e-9) continue
    const x0 = Math.max(0, Math.floor(Math.min(pa[0], pb[0], pc[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(pa[0], pb[0], pc[0])))
    const y0 = Math.max(0, Math.floor(Math.min(pa[1], pb[1], pc[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(pa[1], pb[1], pc[1])))
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const cx = x + 0.5, cy = y + 0.5
      const l0 = ((pb[1] - pc[1]) * (cx - pc[0]) + (pc[0] - pb[0]) * (cy - pc[1])) / den
      const l1 = ((pc[1] - pa[1]) * (cx - pc[0]) + (pa[0] - pc[0]) * (cy - pc[1])) / den
      const l2 = 1 - l0 - l1
      if (l0 < 0 || l1 < 0 || l2 < 0) continue
      const z = l0 * pa[2] + l1 * pb[2] + l2 * pc[2]
      const o = y * W + x
      if (z >= depth[o]) continue
      depth[o] = z
      const nrm = [0, 0, 0]
      for (let d = 0; d < 3; d++) nrm[d] = l0 * t.normals[a * 3 + d] + l1 * t.normals[b * 3 + d] + l2 * t.normals[c * 3 + d]
      const col = shade(a, b, c, l0, l1, l2, nrm)
      rgba[o * 4] = col[0]; rgba[o * 4 + 1] = col[1]; rgba[o * 4 + 2] = col[2]; rgba[o * 4 + 3] = 255
    }
  }
  return { width: W, height: H, data: rgba, depth }
}

/** The point l0*a + l1*b + l2*c of body t in `img`'s pixels, whatever its size. */
export function uvAt(t, a, b, c, l0, l1, l2, img) {
  return [(l0 * t.uvs[a * 2] + l1 * t.uvs[b * 2] + l2 * t.uvs[c * 2]) * img.width, (l0 * t.uvs[a * 2 + 1] + l1 * t.uvs[b * 2 + 1] + l2 * t.uvs[c * 2 + 1]) * img.height]
}

export function lambert(n, light = [-0.45, 0.65, -0.6]) {
  const l = Math.hypot(...light), len = Math.hypot(...n) || 1
  return Math.max(0, (n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / (l * len))
}

/**
 * Body `t` rasterised into its own W x H UV square: per texel its body point, normal and dominant joint. A texel centre a little outside
 * a triangle still counts (islands are tiny), so a texel on a seam has a body behind it.
 */
export function bakeTexels(t, W, H) {
  const N = W * H
  const out = { W, H, pos: new Float32Array(N * 3), nor: new Float32Array(N * 3), bone: new Int16Array(N).fill(-1), filled: new Uint8Array(N) }
  const { uvs, positions, normals, joints, weights, indices } = t
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2]
    const px = [a, b, c].map((v) => uvs[v * 2] * W)
    const py = [a, b, c].map((v) => uvs[v * 2 + 1] * H)
    const minX = Math.max(0, Math.floor(Math.min(...px)) - 1), maxX = Math.min(W - 1, Math.ceil(Math.max(...px)) + 1)
    const minY = Math.max(0, Math.floor(Math.min(...py)) - 1), maxY = Math.min(H - 1, Math.ceil(Math.max(...py)) + 1)
    const den = (py[1] - py[2]) * (px[0] - px[2]) + (px[2] - px[1]) * (py[0] - py[2])
    if (Math.abs(den) < 1e-9) continue
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const cx = x + 0.5, cy = y + 0.5
      const l0 = ((py[1] - py[2]) * (cx - px[2]) + (px[2] - px[1]) * (cy - py[2])) / den
      const l1 = ((py[2] - py[0]) * (cx - px[2]) + (px[0] - px[2]) * (cy - py[2])) / den
      const l2 = 1 - l0 - l1
      if (l0 < -0.35 || l1 < -0.35 || l2 < -0.35) continue
      const o = y * W + x
      const inside = l0 >= 0 && l1 >= 0 && l2 >= 0
      if (out.filled[o] === 2 && !inside) continue
      out.filled[o] = inside ? 2 : 1
      const bl = [l0, l1, l2], vs = [a, b, c]
      for (let d = 0; d < 3; d++) {
        let p = 0, n = 0
        for (let q = 0; q < 3; q++) { p += bl[q] * positions[vs[q] * 3 + d]; n += bl[q] * normals[vs[q] * 3 + d] }
        out.pos[o * 3 + d] = p
        out.nor[o * 3 + d] = n
      }
      const v = vs[bl.indexOf(Math.max(...bl))]
      let bw = -1
      for (let q = 0; q < 4; q++) if (weights[v * 4 + q] > bw) { bw = weights[v * 4 + q]; out.bone[o] = joints[v * 4 + q] }
    }
  }
  return out
}

const REGION = { skin: [201, 148, 110], hair: [70, 48, 34], cloth: [190, 186, 176], accent: [150, 130, 100] }

/** The mannequin colour of uv pixel (u, v) of `base`, off the region mask (red skin, green hair, blue cloth, yellow accent, black kept). */
function regionColour(mask, base, u, v) {
  const k = mask.height / base.height
  const [r, g, b] = sample(mask, u * k, v * k)
  const hi = (x) => x > 140
  if (hi(r) && hi(g) && !hi(b)) return REGION.accent
  if (hi(r) && !hi(g)) return REGION.skin
  if (hi(g) && !hi(r)) return REGION.hair
  if (hi(b)) return REGION.cloth
  return null
}

/** The four mannequin views of `id` (flat region colours over its plain map, soft lambert) that a restyle repaints. */
export function controlViews(id, cell = MASTER_PX) {
  const t = readBody(id)
  const mask = readRgba(path.join(HERE, 'regions', `${id}.webp`))
  const base = readRgba(path.join(CREATURES_DIR, `${id}.webp`))
  return VIEWS.map((az) => {
    const view = makeView(az, cell, cell)
    return rasterise(t, view, (a, b, c, l0, l1, l2, n) => {
      const [pu, pv] = uvAt(t, a, b, c, l0, l1, l2, base)
      const col = regionColour(mask, base, pu, pv) ?? sample(base, pu, pv)
      const k = 0.5 + 0.5 * lambert(n, [-view.dir[0] - 0.35 * view.right[0], 0.6, -view.dir[2] - 0.35 * view.right[2]])
      return [col[0] * k, col[1] * k, col[2] * k]
    })
  })
}

export function composeGrid(images, cols, cell, bg = [235, 235, 235]) {
  const rows = Math.ceil(images.length / cols), W = cols * cell, H = rows * cell
  const out = new Uint8ClampedArray(W * H * 4)
  for (let i = 0; i < W * H; i++) { out[i * 4] = bg[0]; out[i * 4 + 1] = bg[1]; out[i * 4 + 2] = bg[2]; out[i * 4 + 3] = 255 }
  images.forEach((im, k) => {
    const ox = (k % cols) * cell, oy = Math.floor(k / cols) * cell
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      const s = (y * im.width + x) * 4
      if (im.data[s + 3] === 0) continue
      const d = ((oy + y) * W + ox + x) * 4
      out[d] = im.data[s]; out[d + 1] = im.data[s + 1]; out[d + 2] = im.data[s + 2]
    }
  })
  return { width: W, height: H, data: out }
}
