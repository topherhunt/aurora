/**
 * Shift a glb's base-colour texture toward a palette.
 *
 *   node tools/mesh/palette-snap.mjs <in.glb> <out.glb> <from=to,...> [strength]   colours as 6-digit hex
 *
 * TRELLIS.2 bakes a concept's colours dark and desaturated (coral as crimson, teal as grey-green).
 * FROM is what the bake actually holds (`magick tex.webp -kmeans 8` lists it) and TO the concept's
 * colour. Each texel moves by `strength` (default 0.5) of a blend of the pairs' TO - FROM offsets,
 * weighted by its nearness to each FROM, so the bake's grain survives; strength 1 moves each
 * cluster's mean all the way, and the hard nearest-FROM replace is gone. Writes lossless WebP.
 */

/** RGB distance over which a FROM colour's pull fades. */
const SIGMA = 40

import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const hex = (h) => {
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`not a 6-digit hex colour: "${h}"`)
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
}

function readGlb(file) {
  const b = fs.readFileSync(file)
  if (b.toString('ascii', 0, 4) !== 'glTF') throw new Error(`${file}: not a glb`)
  const jl = b.readUInt32LE(12)
  return { json: JSON.parse(b.subarray(20, 20 + jl)), bin: b.subarray(20 + jl + 8) }
}

function writeGlb(file, json, bin) {
  const pad = (buf, fill) => Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4, fill)])
  const js = pad(Buffer.from(JSON.stringify(json)), 0x20), bn = pad(bin, 0)
  const chunk = (n, t) => { const c = Buffer.alloc(8); c.writeUInt32LE(n, 0); c.writeUInt32LE(t, 4); return c }
  const head = Buffer.alloc(12)
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bn.length, 8)
  fs.writeFileSync(file, Buffer.concat([head, chunk(js.length, 0x4e4f534a), js, chunk(bn.length, 0x004e4942), bn]))
}

/** `rgb` (8-bit RGB triples) shifted toward the palette in place, and returned. */
export function snapRgb(rgb, pairs, strength = 0.5) {
  for (let i = 0; i < rgb.length; i += 3) {
    const d2 = pairs.map((p) => (rgb[i] - p.from[0]) ** 2 + (rgb[i + 1] - p.from[1]) ** 2 + (rgb[i + 2] - p.from[2]) ** 2)
    // Measured from the nearest FROM, so a texel far from every pair still takes its nearest's offset.
    const near = Math.min(...d2)
    const w = d2.map((d) => Math.exp(-(d - near) / SIGMA ** 2))
    const total = w.reduce((a, b) => a + b, 0)
    for (let c = 0; c < 3; c++) {
      const shift = pairs.reduce((a, p, k) => a + (w[k] / total) * (p.to[c] - p.from[c]), 0)
      rgb[i + c] = Math.max(0, Math.min(255, Math.round(rgb[i + c] + strength * shift)))
    }
  }
  return rgb
}

/** `from=to,...` as 6-digit hex pairs. */
export const parsePairs = (spec) => spec.split(',').map((s) => { const [from, to] = s.split('='); return { from: hex(from), to: hex(to) } })

export function paletteSnap(src, out, pairs, strength = 0.5) {
  const { json, bin } = readGlb(src)
  if (json.images?.length !== 1) throw new Error(`${src}: expected one image, found ${json.images?.length ?? 0}`)
  const view = json.bufferViews[json.images[0].bufferView]
  const start = view.byteOffset ?? 0, end = start + view.byteLength
  const img = bin.subarray(start, end)
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', '-'], { input: img }).toString().split(' ').map(Number)
  const rgb = snapRgb(execFileSync('magick', ['-', '-depth', '8', 'rgb:-'], { input: img, maxBuffer: 1 << 28 }), pairs, strength)
  const webp = execFileSync('magick', ['-size', `${w}x${h}`, '-depth', '8', 'rgb:-', '-define', 'webp:lossless=true', 'webp:-'], { input: rgb, maxBuffer: 1 << 28 })
  // Padded to the old length mod 4, so every later view keeps its 4-byte alignment.
  const padded = Buffer.concat([webp, Buffer.alloc((((view.byteLength - webp.length) % 4) + 4) % 4)])
  const shift = padded.length - view.byteLength
  for (const v of json.bufferViews) if ((v.byteOffset ?? 0) >= end) v.byteOffset += shift
  json.images[0].mimeType = 'image/webp'
  view.byteLength = webp.length
  const outBin = Buffer.concat([bin.subarray(0, start), padded, bin.subarray(end)])
  json.buffers[0].byteLength = outBin.length
  writeGlb(out, json, outBin)
  return { width: w, height: h, bytes: webp.length }
}

function main() {
  const [src, out, spec, strength = '0.5'] = process.argv.slice(2)
  if (!src || !out || !spec) throw new Error('usage: palette-snap.mjs <in.glb> <out.glb> <from=to,...> [strength]')
  const pairs = parsePairs(spec)
  const r = paletteSnap(src, out, pairs, Number(strength))
  console.log(`${out}: ${r.width}x${r.height} texture, ${pairs.length} colours at strength ${strength}, ${r.bytes} B`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
