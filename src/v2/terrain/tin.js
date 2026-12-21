// The baked terrain tiles (design/18 "Terrain tiles are baked"): a greedy TIN (Garland-Heckbert insertion with Delaunay legalisation) on an integer lattice over a quadtree node, baked by scripts/bake-far-tiles.mjs as the set of lattice points it chose and triangulated again by the mesher. The triangulation is a function of the point set alone (cocircular points included, see _legalize), never of heights or of insertion order, so the heights can be sampled live.

import { CHUNK_RES, CHUNK_VERTS, CHUNK_INDICES, WORLD_SIZE, WORLD_HALF } from '../config.js'
import { RELIEF_KNOBS } from '../height/relief.js'
import { cyrb53, cyrb53Words } from '../hash.js'
import { nodeKey } from './quadtree-v2.js'

// The smallest node drawn from a baked tile; the two levels under it, at her feet, are always grid.
export const FAR_MIN_SIZE = 16
export const FAR_DEPTH = Math.log2(WORLD_SIZE / FAR_MIN_SIZE)
// Down to depth FAR_WIDE (256 m) the tiles cover the world; below it only the middle FINE_HALF metres each way, the island's window (v4/grid.js HALF).
export const FAR_WIDE = 5
export const FINE_HALF = 2048
// A tile's lattice: points FAR_PITCH metres apart, or FAR_N to a side where that is coarser.
export const FAR_PITCH = 0.5
export const FAR_N = 257
export const latticeOf = (size) => Math.min(FAR_N, size / FAR_PITCH + 1)
// Every FAR_SEED_EVERY grid cells a vertex is placed before the greedy pass, so flat ground keeps some vertices to carry the per-vertex colour.
export const FAR_SEED_EVERY = 4
// Greedy insertion stops below this vertical error, metres.
export const FAR_EPS = 0.05

// Bumped when a change here or in the bake moves what a file decodes to.
const FAR_FORMAT = 2
const MAGIC = 0x4e495446 // 'FTIN'

/** What a far-tiles file was baked against: the document the terrain workers mesh, the relief, the heightmap's metres and this module's knobs. */
export function farTilesKey(doc, relief, { data, meta }) {
  const heights = cyrb53Words(new Uint32Array(data.buffer, data.byteOffset, data.length))
  return cyrb53(JSON.stringify([cyrb53(JSON.stringify(doc)), RELIEF_KNOBS.map((k) => relief[k.key]), heights, meta, FAR_FORMAT, FAR_MIN_SIZE, FAR_PITCH, FAR_N, FAR_SEED_EVERY, FAR_EPS]))
}

// The square of nodes a file holds at `depth`: `n` to a side from index `lo`, the first of them at `at` in farNodes() order.
const LEVELS = []
for (let depth = 0, at = 0; depth <= FAR_DEPTH; depth++) {
  const size = WORLD_SIZE / (1 << depth)
  const half = depth <= FAR_WIDE ? WORLD_HALF : FINE_HALF
  const n = (2 * half) / size
  LEVELS.push({ size, n, lo: (WORLD_HALF - half) / size, at })
  at += n * n
}

/** Every node a file holds, shallowest first, row-major in each depth. */
export function* farNodes() {
  for (const [depth, { size, n, lo }] of LEVELS.entries()) {
    for (let iz = lo; iz < lo + n; iz++) for (let ix = lo; ix < lo + n; ix++) yield { key: nodeKey(depth, ix, iz), depth, ix, iz, size, x: -WORLD_HALF + ix * size, z: -WORLD_HALF + iz * size }
  }
}

/** The file: magic, format, key length and ASCII key padded to a word, tile count, all u32; per-tile byte lengths, u16, padded to a word; then the tiles, all little-endian. `tiles` is each farNodes() node's packed points (packPoints), in that order, empty for a node left to the grid. */
export function packFarTiles(key, tiles) {
  const kw = Math.ceil(key.length / 4)
  const body = 16 + kw * 4 + Math.ceil(tiles.length / 2) * 4
  const out = new Uint8Array(body + tiles.reduce((n, t) => n + t.length, 0))
  const head = new Uint32Array(out.buffer, 0, 4 + kw)
  head[0] = MAGIC
  head[1] = FAR_FORMAT
  head[2] = key.length
  for (let i = 0; i < key.length; i++) out[12 + i] = key.charCodeAt(i)
  head[3 + kw] = tiles.length
  const lengths = new Uint16Array(out.buffer, 16 + kw * 4, tiles.length)
  let at = body
  tiles.forEach((t, i) => {
    if (t.length > 0xffff) throw new Error(`far tiles: a tile of ${t.length} bytes`)
    lengths[i] = t.length
    out.set(t, at)
    at += t.length
  })
  return out
}

/** The file read, or a throw naming what is wrong with the bytes. */
export function unpackFarTiles(buffer) {
  const u = new Uint32Array(buffer, 0, Math.min(3, buffer.byteLength >> 2))
  if (u[0] !== MAGIC) throw new Error('far tiles: not a far-tiles file')
  if (u[1] !== FAR_FORMAT) throw new Error(`far tiles: format ${u[1]}, this build reads ${FAR_FORMAT}`)
  const kw = Math.ceil(u[2] / 4)
  const key = String.fromCharCode(...new Uint8Array(buffer, 12, u[2]))
  const top = LEVELS.at(-1)
  const count = top.at + top.n * top.n
  const held = new Uint32Array(buffer, 12 + kw * 4, 1)[0]
  if (held !== count) throw new Error(`far tiles: ${held} tiles, this build wants ${count}`)
  const lengths = new Uint16Array(buffer, 16 + kw * 4, count)
  const starts = new Uint32Array(count + 1)
  starts[0] = 16 + kw * 4 + Math.ceil(count / 2) * 4
  for (let i = 0; i < count; i++) starts[i + 1] = starts[i] + lengths[i]
  if (starts[count] !== buffer.byteLength) throw new Error(`far tiles: ${buffer.byteLength} bytes, its tiles end at ${starts[count]}`)
  return new FarTiles(key, new Uint8Array(buffer), starts)
}

class FarTiles {
  constructor(key, bytes, starts) {
    this.key = key
    this.bytes = bytes
    this.starts = starts
  }

  /** A copy of the node's packed points, or null where the grid draws it. */
  tileOf({ depth, ix, iz }) {
    if (depth > FAR_DEPTH) return null
    const { n, lo, at } = LEVELS[depth]
    const i = ix - lo, j = iz - lo
    if (i < 0 || j < 0 || i >= n || j >= n) return null
    const k = at + j * n + i
    return this.starts[k] === this.starts[k + 1] ? null : this.bytes.slice(this.starts[k], this.starts[k + 1])
  }
}

/** Lattice points as `y * n + x`, ascending: each the gap from the one before, less one, a byte of 255 adding 255 and carrying on. The corners are implied. */
export function packPoints(points) {
  const out = []
  let prev = -1
  for (const p of points) {
    let gap = p - prev - 1
    if (gap < 0) throw new Error('packPoints: points out of order')
    for (; gap >= 255; gap -= 255) out.push(255)
    out.push(gap)
    prev = p
  }
  return Uint8Array.from(out)
}

export function unpackPoints(bytes) {
  const out = []
  let at = -1
  for (const b of bytes) {
    at += b
    if (b < 255) out.push(++at)
  }
  return out
}

export const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
const nxt = (e) => (e % 3 === 2 ? e - 2 : e + 1)
const prv = (e) => (e % 3 === 0 ? e + 2 : e - 1)

// Positive when d is strictly inside the circumcircle of the counter-clockwise triangle abc.
function inCircle(ax, ay, bx, by, cx, cy, dx, dy) {
  const adx = ax - dx, ady = ay - dy, bdx = bx - dx, bdy = by - dy, cdx = cx - dx, cdy = cy - dy
  const ad = adx * adx + ady * ady, bd = bdx * bdx + bdy * bdy, cd = cdx * cdx + cdy * cdy
  return adx * (bdy * cd - bd * cdy) - ady * (bdx * cd - bd * cdx) + ad * (bdx * cdy - bdy * cdx)
}

/** Greedy TIN over an n x n grid of heights T, or with T null a bare triangulation for replay. Triangles are CCW in (x, y); half-edge 3t+k runs V[3t+k] -> V[nxt(3t+k)]. */
export class Tin {
  constructor(T, n) {
    this.T = T
    this.n = n
    this.px = []
    this.py = []
    this.V = []
    this.H = []
    this.cx = []
    this.cy = []
    this.ce = []
    this.stamp = []
    this.heap = []
    const m = n - 1
    this._vert(0, 0); this._vert(m, 0); this._vert(m, m); this._vert(0, m)
    const t0 = this._tri(0, 1, 2)
    const t1 = this._tri(0, 2, 3)
    this._link(3 * t0 + 2, 3 * t1)
    if (T !== null) {
      this._scan(t0)
      this._scan(t1)
    }
  }

  get tris() { return this.V.length / 3 }

  /** Insert lattice point (x, y) into triangle t, which must contain it. */
  insertAt(t, x, y) { this._insert(t, this._vert(x, y)) }

  /** A triangle containing (x, y), walking from triangle t; a Delaunay triangulation has no walk that circles. */
  locate(t, x, y) {
    const { V, H, px, py } = this
    for (;;) {
      let e = 3 * t
      const end = e + 3
      while (e < end && orient(px[V[e]], py[V[e]], px[V[nxt(e)]], py[V[nxt(e)]], x, y) >= 0) e++
      if (e === end) return t
      if (H[e] < 0) throw new Error(`Tin.locate: ${x},${y} is outside the lattice`)
      t = (H[e] / 3) | 0
    }
  }

  maxError() {
    const top = this._top()
    return top === null ? 0 : top.e
  }

  refine() {
    const top = this._top()
    if (top === null) return false
    this._insert(top.t, this._vert(this.cx[top.t], this.cy[top.t]))
    return true
  }

  _vert(x, y) { this.px.push(x); this.py.push(y); return this.px.length - 1 }

  _tri(a, b, c) {
    const t = this.V.length / 3
    this.V.push(a, b, c)
    this.H.push(-1, -1, -1)
    this.stamp.push(0)
    this.cx.push(-1); this.cy.push(-1); this.ce.push(0)
    return t
  }

  _row(v) { return this.py[v] * this.n + this.px[v] }

  _set(t, a, b, c) { this.V[3 * t] = a; this.V[3 * t + 1] = b; this.V[3 * t + 2] = c }

  _link(e, o) { this.H[e] = o; if (o >= 0) this.H[o] = e }

  _orientV(a, b, p) { const { px, py } = this; return orient(px[a], py[a], px[b], py[b], px[p], py[p]) }

  _insert(t, p) {
    const { V, H } = this
    const touched = []
    const e0 = 3 * t
    let on = -1
    for (let k = 0; k < 3; k++) if (this._orientV(V[e0 + k], V[e0 + (k + 1) % 3], p) === 0) on = k
    if (on < 0) {
      const a = V[e0], b = V[e0 + 1], c = V[e0 + 2]
      const h0 = H[e0], h1 = H[e0 + 1], h2 = H[e0 + 2]
      this._set(t, a, b, p)
      const t1 = this._tri(b, c, p)
      const t2 = this._tri(c, a, p)
      this._link(3 * t + 1, 3 * t1 + 2)
      this._link(3 * t1 + 1, 3 * t2 + 2)
      this._link(3 * t2 + 1, 3 * t + 2)
      this._link(3 * t, h0); this._link(3 * t1, h1); this._link(3 * t2, h2)
      touched.push(t, t1, t2)
      for (const e of [3 * t, 3 * t1, 3 * t2]) this._legalize(e, touched)
    } else {
      const e = e0 + on
      const A = V[e], B = V[nxt(e)], C = V[prv(e)]
      const hb = H[nxt(e)], hc = H[prv(e)], o = H[e]
      this._set(t, C, A, p)
      const t1 = this._tri(B, C, p)
      this._link(3 * t + 2, 3 * t1 + 1)
      this._link(3 * t, hc); this._link(3 * t1, hb)
      touched.push(t, t1)
      const legal = [3 * t, 3 * t1]
      if (o < 0) {
        H[3 * t + 1] = -1
        H[3 * t1 + 2] = -1
      } else {
        const u = (o / 3) | 0
        const D = V[prv(o)]
        const ha = H[nxt(o)], hd = H[prv(o)]
        this._set(u, A, D, p)
        const u1 = this._tri(D, B, p)
        this._link(3 * u + 1, 3 * u1 + 2)
        this._link(3 * t + 1, 3 * u + 2)
        this._link(3 * t1 + 2, 3 * u1 + 1)
        this._link(3 * u, ha); this._link(3 * u1, hd)
        touched.push(u, u1)
        legal.push(3 * u, 3 * u1)
      }
      for (const le of legal) this._legalize(le, touched)
    }
    if (this.T !== null) for (const tt of new Set(touched)) this._scan(tt)
  }

  // Delaunator's flip loop: `a` is the edge opposite the new point, which sits at V[prv(a)]. Four points on one circle, which a lattice is full of, take the diagonal through the first of them in row order: a symbolic perturbation, which makes the triangulation unique.
  _legalize(start, touched) {
    const { V, H, px, py } = this
    const stack = [start]
    while (stack.length > 0) {
      const a = stack.pop()
      const b = H[a]
      if (b < 0) continue
      const ar = prv(a), al = nxt(a), bl = prv(b), br = nxt(b)
      const p0 = V[ar], pr = V[a], pl = V[al], p1 = V[bl]
      const d = inCircle(px[p0], py[p0], px[pr], py[pr], px[pl], py[pl], px[p1], py[p1])
      if (d < 0 || (d === 0 && Math.min(this._row(p0), this._row(p1)) > Math.min(this._row(pr), this._row(pl)))) continue
      V[a] = p1
      V[b] = p0
      const hbl = H[bl], har = H[ar]
      this._link(a, hbl)
      this._link(b, har)
      this._link(ar, bl)
      touched.push((a / 3) | 0, (b / 3) | 0)
      stack.push(a, br)
    }
  }

  _scan(t) {
    const { V, px, py, T, n } = this
    const a = V[3 * t], b = V[3 * t + 1], c = V[3 * t + 2]
    const ax = px[a], ay = py[a], bx = px[b], by = py[b], cx = px[c], cy = py[c]
    const az = T[ay * n + ax], bz = T[by * n + bx], cz = T[cy * n + cx]
    const area = orient(ax, ay, bx, by, cx, cy)
    if (!(area > 0)) throw new Error(`Tin: triangle ${t} is not counter-clockwise (area ${area})`)
    let best = 0, bxx = -1, byy = -1
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const w0 = orient(bx, by, cx, cy, x, y)
        const w1 = orient(cx, cy, ax, ay, x, y)
        const w2 = orient(ax, ay, bx, by, x, y)
        if (w0 < 0 || w1 < 0 || w2 < 0) continue
        const err = Math.abs((w0 * az + w1 * bz + w2 * cz) / area - T[y * n + x])
        if (err > best) { best = err; bxx = x; byy = y }
      }
    }
    this.stamp[t]++
    this.cx[t] = bxx; this.cy[t] = byy; this.ce[t] = best
    if (best > 1e-6) this._push({ e: best, t, s: this.stamp[t] })
  }

  _push(item) {
    const h = this.heap
    h.push(item)
    let i = h.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (h[p].e >= h[i].e) break
      ;[h[p], h[i]] = [h[i], h[p]]
      i = p
    }
  }

  _pop() {
    const h = this.heap
    const top = h[0]
    const last = h.pop()
    if (h.length > 0) {
      h[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1, r = l + 1
        let m = i
        if (l < h.length && h[l].e > h[m].e) m = l
        if (r < h.length && h[r].e > h[m].e) m = r
        if (m === i) break
        ;[h[m], h[i]] = [h[i], h[m]]
        i = m
      }
    }
    return top
  }

  _top() {
    while (this.heap.length > 0 && this.heap[0].s !== this.stamp[this.heap[0].t]) this._pop()
    return this.heap.length > 0 ? this.heap[0] : null
  }
}

/**
 * One tile's packed points from its n x n heights: the seed lattice, then the greedy pass until the error is under FAR_EPS or one more vertex would overflow the mesher's slot. A surface of V vertices, B on the rim, is 2V - B - 2 triangles; its skirts add B + 4 vertices and 2B triangles.
 */
export function bakeTile(T, n) {
  const m = n - 1
  const tin = new Tin(T, n)
  const onRim = (x, y) => x === 0 || y === 0 || x === m || y === m
  const points = []
  let V = 4
  let B = 4
  const add = (t, x, y) => {
    points.push(y * n + x)
    tin.insertAt(t, x, y)
    V++
    if (onRim(x, y)) B++
  }
  const s = (m * FAR_SEED_EVERY) / CHUNK_RES
  for (let y = 0; y <= m; y += s) {
    for (let x = 0; x <= m; x += s) if (!((x === 0 || x === m) && (y === 0 || y === m))) add(tin.locate(0, x, y), x, y)
  }
  for (;;) {
    const top = tin._top()
    if (top === null || top.e < FAR_EPS) break
    const x = tin.cx[top.t]
    const y = tin.cy[top.t]
    const b = B + (onRim(x, y) ? 1 : 0)
    if (V + 1 + b + 4 > CHUNK_VERTS || 2 * (V + 1) + b - 2 > CHUNK_INDICES / 3) break
    add(top.t, x, y)
  }
  return { points: packPoints(points.sort((a, b) => a - b)), maxError: tin.maxError(), tin }
}

/** The triangulation a packed point set describes, with no heights. */
export function replayTile(bytes, n) {
  const tin = new Tin(null, n)
  let t = 0
  for (const p of unpackPoints(bytes)) {
    const x = p % n
    const y = (p / n) | 0
    t = tin.locate(t, x, y)
    tin.insertAt(t, x, y)
  }
  return tin
}

/**
 * Height lookup on a drawn TIN chunk, for TerrainV2.groundAt: vertices in chunk-local metres and the triangles of `idx`, bucketed on a CHUNK_RES grid by bounding box. `of` does the bucketing, in the worker; the constructor takes the arrays it made.
 */
export class TinSurface {
  constructor({ xs, zs, hs, idx, start, tris, size }) {
    Object.assign(this, { xs, zs, hs, idx, start, tris, size })
    this.inv = CHUNK_RES / size
  }

  static of(xs, zs, hs, idx, size) {
    const R = CHUNK_RES
    const triCount = idx.length / 3
    const cellOf = (v) => Math.min(R - 1, Math.max(0, Math.floor((v * R) / size)))
    const start = new Uint32Array(R * R + 1)
    const each = (fn) => {
      for (let t = 0; t < triCount; t++) {
        const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2]
        const i0 = cellOf(Math.min(xs[a], xs[b], xs[c])), i1 = cellOf(Math.max(xs[a], xs[b], xs[c]))
        const j0 = cellOf(Math.min(zs[a], zs[b], zs[c])), j1 = cellOf(Math.max(zs[a], zs[b], zs[c]))
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * R + i, t)
      }
    }
    each((cell) => start[cell + 1]++)
    for (let k = 0; k < R * R; k++) start[k + 1] += start[k]
    const fill = start.slice(0, R * R)
    const tris = new Uint16Array(start[R * R])
    each((cell, t) => (tris[fill[cell]++] = t))
    return new TinSurface({ xs, zs, hs, idx, start, tris, size })
  }

  at(x, z) {
    const R = CHUNK_RES
    if (x < 0) x = 0
    else if (x > this.size) x = this.size
    if (z < 0) z = 0
    else if (z > this.size) z = this.size
    const cell = Math.min(R - 1, Math.floor(z * this.inv)) * R + Math.min(R - 1, Math.floor(x * this.inv))
    const { xs, zs, hs, idx } = this
    for (let k = this.start[cell]; k < this.start[cell + 1]; k++) {
      const t = this.tris[k]
      const a = idx[3 * t], b = idx[3 * t + 1], c = idx[3 * t + 2]
      const area = orient(xs[a], zs[a], xs[b], zs[b], xs[c], zs[c])
      const w0 = orient(xs[b], zs[b], xs[c], zs[c], x, z) / area
      const w1 = orient(xs[c], zs[c], xs[a], zs[a], x, z) / area
      const w2 = 1 - w0 - w1
      if (w0 >= -1e-6 && w1 >= -1e-6 && w2 >= -1e-6) return w0 * hs[a] + w1 * hs[b] + w2 * hs[c]
    }
    throw new Error(`TinSurface.at: ${x.toFixed(2)},${z.toFixed(2)} is in no triangle of a ${this.size} m tile`)
  }
}
