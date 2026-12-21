// Every look in looks.json wrapped onto the wreath, from its painted master: the wreath's GLB laid out afresh, and public/gen-props/items/wreath-skins.webp, one TILE_PX layer a look in that file's order.
//   node tools/props/wreath-skins/pack.mjs [--tile=128]
// The layout: what faces forward takes the front view as it stands, and every other face a scrap of plain pine kept in the ring's hole. Only the UVs are new, so it can run again on its own output.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { readGlb, writeGlb } from '../../creatures/apply-rig-edit.mjs'
import { rasterise, readRgba, sample, writePng } from '../../creatures/human-skins/lib.mjs'
import { GLB, HERE, MID_Y, SHEETS, SPAN, readWreath, wreathView } from './lib.mjs'

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')))
const TILE_PX = Number(args.tile ?? 128)
const PX = 512
const NAMES = Object.keys(JSON.parse(readFileSync(path.join(HERE, 'looks.json'), 'utf8')).looks)
const STRIP = path.join(path.dirname(GLB), 'wreath-skins.webp')
// A face leaning further than this from the front (its normal's z) is pine, not picture.
const FACING = 0.12
const SMOOTH_DEG = 8
// The pictures' needles thin out at the rim: the picture is read this far inside its outline, in widths of the ring.
const INSET = 0.05, EDGE_PX = 5

const t = readWreath()
const mesh = rasterise(t, wreathView(PX), () => [0, 0, 0])
const ringOfMesh = ringOf((x, y) => mesh.data[(y * PX + x) * 4 + 3] > 0)
// The largest square in the hole, a little short of the mesh all round.
const hole = Math.min(...ringOfMesh.inner) * Math.SQRT1_2 * 2 * 0.88
const patch = { x: ringOfMesh.cx - hole / 2, y: ringOfMesh.cy - hole / 2, w: hole }

/** A ring's middle, and by whole degree its inner and outer edge from there, px, off `solid(x, y)`. */
function ringOf(solid) {
  // Its hole: what is not solid and joins the middle of the square.
  const seen = new Uint8Array(PX * PX), stack = [[PX >> 1, PX >> 1]]
  if (solid(PX >> 1, PX >> 1)) throw new Error('wreath-skins: the middle of the ring is not open')
  let n = 0, sx = 0, sy = 0
  while (stack.length > 0) {
    const [x, y] = stack.pop()
    if (x < 0 || y < 0 || x >= PX || y >= PX) throw new Error('wreath-skins: the ring is open to the outside')
    if (seen[y * PX + x] || solid(x, y)) continue
    seen[y * PX + x] = 1
    n++; sx += x; sy += y
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
  }
  const cx = sx / n, cy = sy / n, inner = [], outer = []
  for (let d = 0; d < 360; d++) {
    const c = Math.cos(d * Math.PI / 180), s = Math.sin(d * Math.PI / 180)
    let first = null, last = null
    for (let r = 0; r < PX * 0.6; r += 0.5) {
      const x = Math.round(cx + c * r), y = Math.round(cy + s * r)
      if (x < 0 || y < 0 || x >= PX || y >= PX || !solid(x, y)) continue
      first ??= r
      last = r
    }
    inner.push(first); outer.push(last)
  }
  const smooth = (v) => v.map((_, i) => { let m = 0; for (let k = -SMOOTH_DEG; k <= SMOOTH_DEG; k++) m += v[(i + k + 360) % 360]; return m / (2 * SMOOTH_DEG + 1) })
  return { cx, cy, inner: smooth(inner), outer: smooth(outer) }
}

const edgeAt = (v, deg) => { const i = Math.floor(deg), f = deg - i; return v[i % 360] * (1 - f) + v[(i + 1) % 360] * f }

/** The background of picture `img`: the pale grey that joins a corner or the middle. */
function backdrop(img) {
  const out = new Uint8Array(PX * PX), d = img.data
  const stack = [0, PX - 1, PX * (PX - 1), PX * PX - 1, PX * (PX >> 1) + (PX >> 1)]
  while (stack.length > 0) {
    const o = stack.pop(), r = d[o * 4], g = d[o * 4 + 1], b = d[o * 4 + 2]
    if (out[o] || Math.min(r, g, b) < 200 || Math.max(r, g, b) - Math.min(r, g, b) > 16) continue
    out[o] = 1
    const x = o % PX
    if (x > 0) stack.push(o - 1)
    if (x < PX - 1) stack.push(o + 1)
    if (o >= PX) stack.push(o - PX)
    if (o < PX * (PX - 1)) stack.push(o + PX)
  }
  return out
}

/** `img` with its background, and the EDGE_PX beside it that blend into it, painted over by the nearest of the ring. */
function bled(img, back) {
  const from = new Int32Array(PX * PX).fill(-1), queue = []
  for (let o = 0; o < PX * PX; o++) {
    const x = o % PX, y = (o / PX) | 0
    let clear = true
    for (let j = -EDGE_PX; j <= EDGE_PX && clear; j++) for (let i = -EDGE_PX; i <= EDGE_PX; i++) {
      const u = x + i, v = y + j
      if (u >= 0 && v >= 0 && u < PX && v < PX && back[v * PX + u]) { clear = false; break }
    }
    if (clear) { from[o] = o; queue.push(o) }
  }
  for (let q = 0; q < queue.length; q++) {
    const o = queue[q], x = o % PX
    for (const [n, ok] of [[o - 1, x > 0], [o + 1, x < PX - 1], [o - PX, o >= PX], [o + PX, o < PX * (PX - 1)]]) if (ok && from[n] === -1) { from[n] = from[o]; queue.push(n) }
  }
  const data = new Uint8ClampedArray(PX * PX * 4)
  for (let o = 0; o < PX * PX; o++) for (let c = 0; c < 4; c++) data[o * 4 + c] = img.data[from[o] * 4 + c]
  return { width: PX, height: PX, data }
}

/** The `w` px square of the ring with the least on it but pine: its top left corner. */
function plainest(img, back, w) {
  let best = null
  for (let y = 0; y + w < PX; y += 4) for (let x = 0; x + w < PX; x += 4) {
    let score = 0
    for (let j = 0; j < w && (best === null || score < best.score); j += 2) for (let i = 0; i < w; i += 2) {
      const o = (y + j) * PX + x + i, r = img.data[o * 4], g = img.data[o * 4 + 1], b = img.data[o * 4 + 2]
      // Off green, off the ring, or lost in shadow.
      score += back[o] ? 9 : Math.max(0, r + 6 - g) + Math.max(0, b + 6 - g) > 0 ? 1 : g < 45 ? 0.3 : 0
    }
    if (best === null || score < best.score) best = { x, y, score }
  }
  return best
}

const PINE_PX = 48
mkdirSync(SHEETS, { recursive: true })
const layers = NAMES.map((name) => {
  const img = readRgba(path.join(HERE, 'masters', `${name}.webp`))
  if (img.width !== PX || img.height !== PX) throw new Error(`wreath-skins: ${name}'s master is ${img.width}x${img.height}, not ${PX}`)
  const back = backdrop(img), ring = ringOf((x, y) => back[y * PX + x] === 0), full = bled(img, back), pine = plainest(img, back, PINE_PX)
  const out = { width: PX, height: PX, data: new Uint8ClampedArray(PX * PX * 4) }, px = [0, 0, 0, 0]
  const mirror = (v) => { const m = v % (2 * PINE_PX); return m < PINE_PX ? m : 2 * PINE_PX - m }
  // The scrap runs a little past its square, so no face of it reaches the picture round it in a mip.
  const pad = PX / TILE_PX
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
    const u = x + 0.5 - patch.x + pad, v = y + 0.5 - patch.y + pad
    if (u >= 0 && v >= 0 && u < patch.w + 2 * pad && v < patch.w + 2 * pad) sample(img, pine.x + mirror(u), pine.y + mirror(v), px)
    else {
      const dx = x + 0.5 - ringOfMesh.cx, dy = y + 0.5 - ringOfMesh.cy, deg = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360
      const i = edgeAt(ringOfMesh.inner, deg), k = Math.min(1 - INSET, Math.max(INSET, (Math.hypot(dx, dy) - i) / (edgeAt(ringOfMesh.outer, deg) - i)))
      const a = edgeAt(ring.inner, deg), r = a + k * (edgeAt(ring.outer, deg) - a), c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180)
      sample(full, ring.cx + c * r, ring.cy + s * r, px)
    }
    out.data.set([px[0], px[1], px[2], 255], (y * PX + x) * 4)
  }
  const file = path.join(SHEETS, `${name}-layer.png`)
  writePng(file, out)
  console.log(`${name}: plain pine at ${pine.x},${pine.y} (${pine.score.toFixed(0)} off)`)
  return file
})
const WEBP = ['-filter', 'Lanczos', '-resize', `${TILE_PX}x${TILE_PX}`, '-alpha', 'off', '-quality', '92', '-define', 'webp:method=6', '-define', 'webp:use-sharp-yuv=1']
const first = path.join(SHEETS, 'first.webp')
execFileSync('magick', [...layers, ...WEBP, '-append', STRIP])
execFileSync('magick', [layers[0], ...WEBP, first])

// --- the mesh ---

const { positions: P, normals: N, indices: I } = t
const pos = [], nrm = [], uv = [], idx = [], at = new Map()
/** The vertex at corner `v` with texture coordinates `(x, y)`, one for every corner alike in `chart`. */
function vertex(chart, v, x, y) {
  const p = [...P.slice(v * 3, v * 3 + 3)], n = [...N.slice(v * 3, v * 3 + 3)], key = [chart, ...p, ...n].join()
  if (!at.has(key)) { at.set(key, pos.length / 3); pos.push(...p); nrm.push(...n); uv.push(x, y) }
  return at.get(key)
}
const scale = PX / SPAN, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const mid = [(ringOfMesh.cx - PX / 2) / scale, MID_Y - (ringOfMesh.cy - PX / 2) / scale]
const mean = (v) => v.reduce((a, b) => a + b) / v.length
const R = mean(ringOfMesh.inner.map((r, i) => (r + ringOfMesh.outer[i]) / 2)) / scale, TUBE = mean(ringOfMesh.outer.map((r, i) => (r - ringOfMesh.inner[i]) / 2)) / scale
/** A point's place round the ring and round its tube, radians. */
const ringAt = (v) => [Math.atan2(P[v * 3 + 1] - mid[1], P[v * 3] - mid[0]), Math.atan2(P[v * 3 + 2], Math.hypot(P[v * 3] - mid[0], P[v * 3 + 1] - mid[1]) - R)]
// The pine faces, in pieces about half the scrap across.
const CELLS = [Math.ceil(2 * Math.PI * R * scale / (patch.w * 0.55)), Math.ceil(2 * Math.PI * TUBE * scale / (patch.w * 0.55))]
const pieces = new Map()
for (let i = 0; i < I.length; i += 3) {
  const f = [I[i], I[i + 1], I[i + 2]], [a, b, c] = f.map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]])
  const e = b.map((q, k) => q - a[k]), g = c.map((q, k) => q - a[k])
  const n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]
  if (n[2] > FACING * Math.hypot(...n)) { idx.push(...f.map((v) => vertex('front', v, 0.5 + P[v * 3] / SPAN, 0.5 - (P[v * 3 + 1] - MID_Y) / SPAN))); continue }
  const w = f.map(ringAt), m = [0, 1].map((k) => w[0][k] + (wrap(w[1][k] - w[0][k]) + wrap(w[2][k] - w[0][k])) / 3)
  const cell = m.map((q, k) => Math.floor((wrap(q) + Math.PI) / (2 * Math.PI) * CELLS[k] * 0.99999)), key = cell.join(':')
  if (!pieces.has(key)) pieces.set(key, { faces: [], about: m })
  const piece = pieces.get(key)
  piece.faces.push(f.map((v, j) => [v, wrap(w[j][0] - piece.about[0]) * R * scale, wrap(w[j][1] - piece.about[1]) * TUBE * scale]))
}
let shrunk = 1
for (const [key, { faces }] of pieces) {
  const xs = faces.flat().map((q) => q[1]), ys = faces.flat().map((q) => q[2]), x0 = Math.min(...xs), y0 = Math.min(...ys)
  const k = Math.min(1, patch.w / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0))
  shrunk = Math.min(shrunk, k)
  for (const f of faces) idx.push(...f.map(([v, x, y]) => vertex(key, v, (patch.x + (x - x0) * k) / PX, (patch.y + (y - y0) * k) / PX)))
}

const { json } = readGlb(GLB)
const prim = json.meshes[0].primitives[0], image = readFileSync(first)
const parts = [Buffer.from(new Float32Array(pos).buffer), Buffer.from(new Float32Array(nrm).buffer), Buffer.from(new Float32Array(uv).buffer), Buffer.from(new Uint16Array(idx).buffer), image]
json.bufferViews = []
let offset = 0
const bin = Buffer.concat(parts.map((b, i) => {
  json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: b.length, ...(i < 3 ? { target: 34962 } : i === 3 ? { target: 34963 } : {}) })
  const padded = Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)])
  offset += padded.length
  return padded
}))
const n = pos.length / 3, axis = (f) => [0, 1, 2].map((k) => f(...Array.from({ length: n }, (_, i) => Math.fround(pos[i * 3 + k]))))
json.accessors = [
  { bufferView: 0, componentType: 5126, count: n, type: 'VEC3', min: axis(Math.min), max: axis(Math.max) },
  { bufferView: 1, componentType: 5126, count: n, type: 'VEC3' },
  { bufferView: 2, componentType: 5126, count: n, type: 'VEC2' },
  { bufferView: 3, componentType: 5123, count: idx.length, type: 'SCALAR' },
]
json.buffers = [{ byteLength: bin.length }]
json.images = [{ bufferView: 4, mimeType: 'image/webp' }]
prim.attributes = { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }
prim.indices = 3
writeGlb(GLB, json, bin)
console.log(`wreath.glb: ${idx.length / 3} triangles, ${n} vertices, ${pieces.size} pine pieces (the largest at ${(shrunk * 100).toFixed(0)}% size), scrap ${(patch.w * TILE_PX / PX).toFixed(0)} px`)
console.log(`${path.basename(STRIP)}: ${NAMES.length} layers of ${TILE_PX} px, ${(readFileSync(STRIP).length / 1024).toFixed(0)} KB`)
