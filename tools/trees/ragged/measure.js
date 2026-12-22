import THREE from '../../../src/three-instance.js'

/** A leaf triangle this thin (metres, its height over its longest side) is a sliver: the GPU shades mostly pixels it throws away. */
export const SLIVER = 0.06

// What the Quest 2 would shade, by rasterising in software: 16.2 px/deg, two samples a pixel, whole 2x2 quads. `shaded` counts every layer, `shadedZ` what passes the depth test in index order.
const FOCAL = 16.2 * 180 / Math.PI
const SAMPLES = [[0.25, 0.25], [0.75, 0.75]]
function raster(geo, dist, yaw) {
  const mid = geo.boundingBox.max.y / 2
  const pos = geo.attributes.position, ix = geo.index.array, eye = [0, 1.6, dist], cx = Math.cos(yaw), sx = Math.sin(yaw)
  const pitch = Math.atan2(mid - 1.6, dist), cp = Math.cos(pitch), sp = Math.sin(pitch)
  const P = []
  for (let i = 0; i < pos.count; i++) {
    const x0 = pos.getX(i), y = pos.getY(i) - eye[1], z0 = pos.getZ(i), x = x0 * cx + z0 * sx, z = eye[2] - (z0 * cx - x0 * sx)
    const f = z * cp + y * sp, u = y * cp - z * sp
    if (f < 0.1) throw new Error('raster: a vertex is behind the eye')
    P.push([x / f * FOCAL, -u / f * FOCAL, 1 / f])
  }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]) }
  x0 = 2 * Math.floor(x0 / 2) - 2; y0 = 2 * Math.floor(y0 / 2) - 2
  const W = 2 * Math.ceil((x1 - x0) / 2) + 4, H = 2 * Math.ceil((y1 - y0) / 2) + 4
  const zb = new Float32Array(W * H * 2)
  let quads = 0, quadsZ = 0
  for (let t = 0; t < ix.length; t += 3) {
    const a = P[ix[t]], b = P[ix[t + 1]], c = P[ix[t + 2]]
    const ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (Math.abs(ar) < 1e-9) continue
    const qx0 = Math.floor((Math.min(a[0], b[0], c[0]) - x0) / 2), qx1 = Math.floor((Math.max(a[0], b[0], c[0]) - x0) / 2)
    const qy0 = Math.floor((Math.min(a[1], b[1], c[1]) - y0) / 2), qy1 = Math.floor((Math.max(a[1], b[1], c[1]) - y0) / 2)
    for (let qy = qy0; qy <= qy1; qy++) for (let qx = qx0; qx <= qx1; qx++) {
      let hit = false, pass = false
      for (let k = 0; k < 8; k++) {
        const X = qx * 2 + (k & 1), Y = qy * 2 + ((k >> 1) & 1), s = SAMPLES[k >> 2], px = X + s[0] + x0, py = Y + s[1] + y0
        const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / ar, w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / ar, w2 = 1 - w0 - w1
        if (w0 < 0 || w1 < 0 || w2 < 0) continue
        hit = true
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2], o = (Y * W + X) * 2 + (k >> 2)
        if (z > zb[o]) { zb[o] = z; pass = true }
      }
      if (hit) quads++; if (pass) quadsZ++
    }
  }
  let covered = 0
  for (let i = 0; i < W * H; i++) if (zb[i * 2] !== 0 || zb[i * 2 + 1] !== 0) covered++
  return { covered, shaded: quads * 4, shadedZ: quadsZ * 4 }
}

/** The foliage's own shape: slivers, connected pieces (vertices at one place are one vertex), leaf area. */
export function shape(foliage) {
  const p = foliage.attributes.position, ix = foliage.index.array
  const at = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i)), key = at.map((v) => v.toArray().map((x) => Math.round(x * 1000)).join())
  const parent = new Map(key.map((k) => [k, k])), find = (k) => { while (parent.get(k) !== k) k = parent.get(k); return k }
  let slivers = 0, area = 0
  for (let t = 0; t < ix.length; t += 3) {
    const [a, b, c] = [at[ix[t]], at[ix[t + 1]], at[ix[t + 2]]], twice = b.clone().sub(a).cross(c.clone().sub(a)).length()
    area += twice / 2
    if (twice / Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) < SLIVER) slivers++
    for (const [i, j] of [[0, 1], [1, 2]]) parent.set(find(key[ix[t + i]]), find(key[ix[t + j]]))
  }
  return { slivers: slivers / (ix.length / 3), pieces: new Set(Array.from(ix, (i) => find(key[i]))).size, area }
}

/** What one tree shades from `dist` metres, averaged over four sides. */
export function shading(geometry, dist) {
  const sides = [0, 1, 2, 3].map((k) => raster(geometry, dist, k * Math.PI / 2 + 0.3))
  return Object.fromEntries(['covered', 'shaded', 'shadedZ'].map((k) => [k, sides.reduce((s, r) => s + r[k], 0) / 4]))
}
