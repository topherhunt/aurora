// A software render of a body in its bind pose under an atlas, four views to one PNG, to judge a painted skin without a browser.
//   node tools/creatures/skins/preview.mjs <glb> <atlas.webp|.ppm> <out.png> [px]

import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { loadBody, readWebp } from './mesh.mjs'

/** `atlas` {w, h, rgb} on `body` from the yaw `yaw` and pitch `pitch`, into a `size` square RGB image. */
export function view(body, atlas, yaw, pitch, size, out, ox, oy, stride, bg = [232, 236, 240]) {
  const { pos, nor, uv, index } = body
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch)
  const scale = size * 0.42
  const n = pos.length / 3
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), L = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1] - 0.45, z = pos[i * 3 + 2]
    const x1 = cy * x + sy * z, z1 = -sy * x + cy * z
    const y2 = cp * y - sp * z1, z2 = sp * y + cp * z1
    X[i] = size / 2 + x1 * scale; Y[i] = size / 2 - y2 * scale; Z[i] = z2
    const nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2]
    const nz2 = sp * ny + cp * (-sy * nx + cy * nz)
    L[i] = 0.55 + 0.45 * Math.max(0, nz2 * 0.8 + ny * 0.5 * cp + 0.2)
  }
  const depth = new Float32Array(size * size).fill(-1e9)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const o = ((oy + y) * stride + ox + x) * 3; out[o] = bg[0]; out[o + 1] = bg[1]; out[o + 2] = bg[2] }
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f], b = index[f + 1], c = index[f + 2]
    const det = (Y[b] - Y[c]) * (X[a] - X[c]) + (X[c] - X[b]) * (Y[a] - Y[c])
    if (det >= 0) continue
    const x0 = Math.max(0, Math.floor(Math.min(X[a], X[b], X[c]))), x1 = Math.min(size - 1, Math.ceil(Math.max(X[a], X[b], X[c])))
    const y0 = Math.max(0, Math.floor(Math.min(Y[a], Y[b], Y[c]))), y1 = Math.min(size - 1, Math.ceil(Math.max(Y[a], Y[b], Y[c])))
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const l1 = ((Y[b] - Y[c]) * (x + 0.5 - X[c]) + (X[c] - X[b]) * (y + 0.5 - Y[c])) / det
      const l2 = ((Y[c] - Y[a]) * (x + 0.5 - X[c]) + (X[a] - X[c]) * (y + 0.5 - Y[c])) / det
      const l3 = 1 - l1 - l2
      if (l1 < 0 || l2 < 0 || l3 < 0) continue
      const z = l1 * Z[a] + l2 * Z[b] + l3 * Z[c]
      if (z <= depth[y * size + x]) continue
      depth[y * size + x] = z
      const u = l1 * uv[a * 2] + l2 * uv[b * 2] + l3 * uv[c * 2], v = l1 * uv[a * 2 + 1] + l2 * uv[b * 2 + 1] + l3 * uv[c * 2 + 1]
      const tx = Math.min(atlas.w - 1, Math.max(0, Math.floor(u * atlas.w))), ty = Math.min(atlas.h - 1, Math.max(0, Math.floor(v * atlas.h)))
      const li = l1 * L[a] + l2 * L[b] + l3 * L[c]
      const o = ((oy + y) * stride + ox + x) * 3
      for (let k = 0; k < 3; k++) out[o + k] = Math.min(255, atlas.rgb[(ty * atlas.w + tx) * 3 + k] * li)
    }
  }
}

/** Four views of `body` under each atlas of `atlases` (one row each) into a PPM buffer. */
export function sheet(body, atlases, size = 360) {
  const views = [[0, 0.1], [Math.PI, 0.1], [Math.PI / 2 + 0.5, 0.25], [-0.6, 0.2]]
  const W = size * views.length, H = size * atlases.length
  const img = new Uint8Array(W * H * 3)
  atlases.forEach((atlas, r) => views.forEach(([yaw, pitch], k) => view(body, atlas, yaw, pitch, size, img, k * size, r * size, W)))
  return { W, H, img }
}

export function writePng(path, W, H, img) {
  const ppm = path.replace(/\.png$/, '.ppm')
  writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), Buffer.from(img.buffer)]))
  execFileSync('/opt/homebrew/bin/magick', [ppm, path])
  execFileSync('/bin/rm', [ppm])
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [glb, atlasPath, out] = process.argv.slice(2)
  const body = loadBody(glb, glb.replace(/\.glb$/, '.webp'))
  const { W, H, img } = sheet(body, [readWebp(atlasPath)])
  writePng(out, W, H, img)
}
