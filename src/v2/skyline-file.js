// world/skyline.bin, the baked skyline the water reflects (design/11-water.md): two probe volumes and a snow line grid, gzipped. scripts/bake-skyline.mjs writes it, src/v2/render/skyline.js draws from it.
//   near: what stands within NEAR metres, 128 directions. RGB = sqrt(albedo), A = sqrt(sine of elevation).
//   far: everything from there to FAR_REACH, 512 directions. R, G = sqrt(albedo), its snow left out; B = sqrt(mean distance / FAR_REACH), A as above.
//   snow: the snow line's height over a square of 2 * half metres about the origin, one byte each, lo + v * (hi - lo) metres.
// Each volume is W x H x D RGBA8 texels: x, y the probe's place, z its compass direction (diamondOf).
import { lakeBox } from './layers/water-bodies.js'
import { shoreKey } from './render/shoreline.js'

export const NEAR = 170
export const FAR_REACH = 4000

/** A compass bearing in [0, 1) without an atan: the arithmetic the water's shader does. */
export const diamondOf = (x, z) => { const s = x / (Math.abs(x) + Math.abs(z)); return z >= 0 ? 0.25 * (1 - s) : 0.75 + 0.25 * s }
/** The unit direction [x, z] at diamond bearing `a`. */
export function diamondDir(a) {
  const s = a < 0.5 ? 1 - 4 * a : (a - 0.75) * 4, t = (1 - Math.abs(s)) * (a < 0.5 ? 1 : -1), l = Math.hypot(s, t)
  return [s / l, t / l]
}

/** What the bake read of a lake: a lake that no longer matches its sheet's reflects no land. */
export function sheetKey(lake) {
  const b = lakeBox(lake)
  return `${shoreKey(lake)}|${[b.minX, b.minZ, b.maxX, b.maxZ].map((v) => v.toFixed(2))}`
}

/** `[scaleX, offsetX, scaleZ, offsetZ, loU, hiU, loV, hiV]`: world metres to the texel centres of grid `g` ({ x0, x1, nx, u0, z0, z1, nz, v0 }) in a W x H volume, and the bounds its probes fill. */
export function gridTransform(g, W, H) {
  const sx = (g.nx - 1) / (g.x1 - g.x0) / W, sz = (g.nz - 1) / (g.z1 - g.z0) / H
  return [sx, (g.u0 + 0.5) / W - g.x0 * sx, sz, (g.v0 + 0.5) / H - g.z0 * sz, (g.u0 + 0.5) / W, (g.u0 + g.nx - 0.5) / W, (g.v0 + 0.5) / H, (g.v0 + g.nz - 0.5) / H]
}

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())
const sizes = ({ near, far, snow }) => [near.W * near.H * near.D * 4, far.W * far.H * far.D * 4, snow.n * snow.n]

export async function packSkyline(header, near, far, snow) {
  const parts = [near, far, snow], want = sizes(header)
  parts.forEach((p, i) => { if (p.length !== want[i]) throw new Error(`packSkyline: part ${i} holds ${p.length} bytes, its header says ${want[i]}`) })
  const head = new TextEncoder().encode(JSON.stringify(header))
  const out = new Uint8Array(4 + head.length + near.length + far.length + snow.length)
  new DataView(out.buffer).setUint32(0, head.length, true)
  let o = 4
  for (const p of [head, ...parts]) { out.set(p, o); o += p.length }
  return through(out, new CompressionStream('gzip'))
}

/** `{ header, near, far, snow }`, the last three the volumes' bytes. */
export async function unpackSkyline(bytes) {
  const raw = await through(bytes, new DecompressionStream('gzip'))
  const n = new DataView(raw.buffer).getUint32(0, true)
  const header = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))), want = sizes(header)
  if (4 + n + want[0] + want[1] + want[2] !== raw.length) throw new Error(`unpackSkyline: ${raw.length} bytes, its header says ${4 + n + want[0] + want[1] + want[2]}`)
  let o = 4 + n
  const [near, far, snow] = want.map((w) => raw.subarray(o, (o += w)))
  return { header, near, far, snow }
}
