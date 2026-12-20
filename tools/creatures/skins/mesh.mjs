// The first tier of a shipped quadruped GLB as the painter sees it: every vertex in the body's own frame (nose along +X, feet on y = 0), and a map from each atlas texel to the body point and normal under it.

import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const ARRAYS = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array }

function readAccessor(json, bin, i) {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView]
  const n = COMPONENTS[a.type], T = ARRAYS[a.componentType]
  const start = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
  const stride = v.byteStride ?? n * T.BYTES_PER_ELEMENT
  if (stride === n * T.BYTES_PER_ELEMENT) return new T(bin.buffer.slice(start, start + a.count * n * T.BYTES_PER_ELEMENT))
  const out = new T(a.count * n), dv = new DataView(bin.buffer)
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = a.componentType === 5126 ? dv.getFloat32(start + k * stride + c * 4, true) : dv.getUint16(start + k * stride + c * 2, true)
  return out
}

/** The decoded RGB of a WebP at `path`: { w, h, rgb: Uint8Array }. */
export function readWebp(path) {
  const dir = mkdtempSync(join(tmpdir(), 'skinpaint-'))
  try {
    const out = join(dir, 'a.ppm')
    execFileSync('/opt/homebrew/bin/dwebp', ['-ppm', path, '-o', out], { stdio: 'pipe' })
    const b = readFileSync(out)
    const m = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(b.slice(0, 40).toString('latin1'))
    if (!m) throw new Error(`${path}: not a P6 PPM after dwebp`)
    return { w: +m[1], h: +m[2], rgb: new Uint8Array(b.buffer.slice(b.byteOffset + m[0].length)) }
  } finally { rmSync(dir, { recursive: true }) }
}

/** `rgba` (w x h x 4) as a WebP at `path`, its alpha lossless. */
export function writeWebp(path, w, h, rgba, quality = 88) {
  const dir = mkdtempSync(join(tmpdir(), 'skinpaint-'))
  try {
    const src = join(dir, 'a.pam')
    const head = Buffer.from(`P7\nWIDTH ${w}\nHEIGHT ${h}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`)
    execFileSync('/bin/sh', ['-c', 'cat > "$0"', src], { input: Buffer.concat([head, Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length)]), stdio: ['pipe', 'pipe', 'pipe'] })
    execFileSync('/opt/homebrew/bin/cwebp', ['-q', String(quality), '-m', '6', src, '-o', path], { stdio: 'pipe' })
  } finally { rmSync(dir, { recursive: true }) }
}

/** The quadruped at `glbPath`: its first tier in the body frame, and its colour map. */
export function loadBody(glbPath, webpPath) {
  const b = readFileSync(glbPath)
  const jl = b.readUInt32LE(12)
  const json = JSON.parse(b.slice(20, 20 + jl).toString())
  const binStart = 20 + jl + 8
  const bin = new Uint8Array(b.buffer.slice(b.byteOffset + binStart, b.byteOffset + b.length))
  const prim = json.meshes[0].primitives[0]
  const pos = readAccessor(json, bin, prim.attributes.POSITION)
  const nor = readAccessor(json, bin, prim.attributes.NORMAL)
  const uv = readAccessor(json, bin, prim.attributes.TEXCOORD_0)
  const index = readAccessor(json, bin, prim.indices)
  const q = json.scenes[0].extras.quadruped
  const c = Math.cos(q.frame.yaw), s = Math.sin(q.frame.yaw), t = q.frame.t
  const n = pos.length / 3
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]
    P[i * 3] = c * x + s * z + t[0]; P[i * 3 + 1] = y + t[1]; P[i * 3 + 2] = c * z - s * x + t[2]
    const nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2]
    N[i * 3] = c * nx + s * nz; N[i * 3 + 1] = ny; N[i * 3 + 2] = c * nz - s * nx
  }
  return { pos: P, nor: N, uv, index, size: { span: q.span, width: q.width, height: q.height }, map: readWebp(webpPath) }
}

/**
 * For each texel of a `px` square atlas: the body point (x, y, z) and normal there, from the first triangle that covers its centre, then
 * spread `pad` texels outward into the gaps so a painted pattern runs on past each island's edge. `cover` is 1 on a covered texel, 0 on a padded one, -1 on neither.
 */
export function texelMap(body, px, pad = 8) {
  const P = new Float32Array(px * px * 3), N = new Float32Array(px * px * 3), cover = new Int8Array(px * px).fill(-1)
  const { pos, nor, uv, index } = body
  for (let f = 0; f < index.length; f += 3) {
    const a = index[f], b = index[f + 1], c = index[f + 2]
    // glTF's v runs down the image, as the texture is stored.
    const ax = uv[a * 2] * px, ay = uv[a * 2 + 1] * px, bx = uv[b * 2] * px, by = uv[b * 2 + 1] * px, cx = uv[c * 2] * px, cy = uv[c * 2 + 1] * px
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (Math.abs(det) < 1e-9) continue
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(px - 1, Math.ceil(Math.max(ax, bx, cx)))
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(px - 1, Math.ceil(Math.max(ay, by, cy)))
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const tx = x + 0.5, ty = y + 0.5
      const l1 = ((by - cy) * (tx - cx) + (cx - bx) * (ty - cy)) / det
      const l2 = ((cy - ay) * (tx - cx) + (ax - cx) * (ty - cy)) / det
      const l3 = 1 - l1 - l2
      const e = -0.02
      if (l1 < e || l2 < e || l3 < e) continue
      const o = y * px + x
      if (cover[o] === 1 && !(l1 >= 0 && l2 >= 0 && l3 >= 0)) continue
      cover[o] = 1
      for (let k = 0; k < 3; k++) {
        P[o * 3 + k] = l1 * pos[a * 3 + k] + l2 * pos[b * 3 + k] + l3 * pos[c * 3 + k]
        N[o * 3 + k] = l1 * nor[a * 3 + k] + l2 * nor[b * 3 + k] + l3 * nor[c * 3 + k]
      }
    }
  }
  for (let r = 0; r < pad; r++) {
    const grown = []
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const o = y * px + x
      if (cover[o] >= 0) continue
      let best = -1
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= px || yy >= px) continue
        const q = yy * px + xx
        if (cover[q] === 1 || (cover[q] === 0 && cover[q] >= 0 && best < 0)) { best = q; if (cover[q] === 1) break }
      }
      if (best >= 0) grown.push([o, best])
    }
    for (const [o, q] of grown) {
      cover[o] = 0
      for (let k = 0; k < 3; k++) { P[o * 3 + k] = P[q * 3 + k]; N[o * 3 + k] = N[q * 3 + k] }
    }
  }
  return { px, P, N, cover }
}
