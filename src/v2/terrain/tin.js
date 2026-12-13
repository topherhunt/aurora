// The far terrain's triangulated tiles (design/18 "Far tiles are baked"): a greedy TIN (Garland-Heckbert insertion with Delaunay legalisation) on the integer FAR_N x FAR_N lattice of a quadtree node, baked by scripts/bake-far-tiles.mjs as its insertion sequence and replayed by the mesher. Topology depends on lattice coordinates alone, never on heights, so a replay reproduces the bake's triangles exactly and the heights can be sampled live.

import { CHUNK_RES, CHUNK_VERTS, CHUNK_INDICES, WORLD_SIZE, WORLD_HALF } from '../config.js'
import { RELIEF_KNOBS } from '../height/relief.js'
import { cyrb53, cyrb53Words } from '../hash.js'
import { nodeKey } from './quadtree-v2.js'

// Nodes this size and up are drawn from a baked tile when one is fresh: depth FAR_DEPTH and shallower, 160 m out and beyond at the XR split.
export const FAR_MIN_SIZE = 256
export const FAR_DEPTH = Math.log2(WORLD_SIZE / FAR_MIN_SIZE)
// The lattice a tile is triangulated on, FAR_SUB points per grid cell, so a 256 m tile places vertices to the metre.
export const FAR_SUB = 16
export const FAR_N = CHUNK_RES * FAR_SUB + 1
// Every FAR_SEED_EVERY grid cells a vertex is placed before the greedy pass, so flat ground keeps some vertices to carry the per-vertex colour.
export const FAR_SEED_EVERY = 4
// Greedy insertion stops below this vertical error, metres.
export const FAR_EPS = 0.05

// Bumped when a change here or in the bake moves what a file decodes to.
const FAR_FORMAT = 1
const MAGIC = 0x4e495446 // 'FTIN'

/** What a far-tiles file was baked against: the document the terrain workers mesh, the relief, the heightmap's metres and this module's knobs. */
export function farTilesKey(doc, relief, { data, meta }) {
  const heights = cyrb53Words(new Uint32Array(data.buffer, data.byteOffset, data.length))
  return cyrb53(JSON.stringify([cyrb53(JSON.stringify(doc)), RELIEF_KNOBS.map((k) => relief[k.key]), heights, meta, FAR_FORMAT, FAR_SUB, FAR_SEED_EVERY, FAR_EPS]))
}

/** Every node a file holds, shallowest first, row-major in each depth. */
export function* farNodes() {
  for (let depth = 0; depth <= FAR_DEPTH; depth++) {
    const n = 1 << depth
    const size = WORLD_SIZE / n
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) yield { key: nodeKey(depth, ix, iz), depth, ix, iz, size, x: -WORLD_HALF + ix * size, z: -WORLD_HALF + iz * size }
  }
}

/** The file: magic, format, key length and ASCII key padded to a word, tile count, per-tile insert counts, then the inserts, all u32 little-endian. `tiles` is each farNodes() node's inserts, in that order. */
export function packFarTiles(key, tiles) {
  const kw = Math.ceil(key.length / 4)
  const total = tiles.reduce((n, t) => n + t.length, 0)
  const out = new Uint32Array(4 + kw + tiles.length + total)
  out[0] = MAGIC
  out[1] = FAR_FORMAT
  out[2] = key.length
  const kb = new Uint8Array(out.buffer, 12, kw * 4)
  for (let i = 0; i < key.length; i++) kb[i] = key.charCodeAt(i)
  out[3 + kw] = tiles.length
  let at = 4 + kw + tiles.length
  tiles.forEach((t, i) => {
    out[4 + kw + i] = t.length
    out.set(t, at)
    at += t.length
  })
  return out
}

/** `{ key, tiles }`, tiles a Map from node key to inserts, or a throw naming what is wrong with the bytes. */
export function unpackFarTiles(buffer) {
  const u = new Uint32Array(buffer)
  if (u[0] !== MAGIC) throw new Error('far tiles: not a far-tiles file')
  if (u[1] !== FAR_FORMAT) throw new Error(`far tiles: format ${u[1]}, this build reads ${FAR_FORMAT}`)
  const kw = Math.ceil(u[2] / 4)
  const key = String.fromCharCode(...new Uint8Array(buffer, 12, u[2]))
  const nodes = [...farNodes()]
  if (u[3 + kw] !== nodes.length) throw new Error(`far tiles: ${u[3 + kw]} tiles, depth ${FAR_DEPTH} wants ${nodes.length}`)
  const tiles = new Map()
  let at = 4 + kw + nodes.length
  nodes.forEach((n, i) => {
    const count = u[4 + kw + i]
    tiles.set(n.key, u.subarray(at, at + count))
    at += count
  })
  if (at !== u.length) throw new Error(`far tiles: ${u.length - at} words past the last tile`)
  return { key, tiles }
}

// One insertion: lattice u, v (9 bits each) and the triangle it split (10 bits).
export const packInsert = (u, v, t) => u | (v << 9) | (t << 18)
if (FAR_N > 512 || CHUNK_INDICES / 3 > 1024) throw new Error('tin.js: packInsert holds a 512-point lattice and 1024 triangles')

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

  /** A triangle containing (x, y), by brute force: for the bake's seed lattice only. */
  locate(x, y) {
    const { V, px, py } = this
    for (let t = 0; t < this.tris; t++) {
      const a = V[3 * t], b = V[3 * t + 1], c = V[3 * t + 2]
      if (orient(px[a], py[a], px[b], py[b], x, y) >= 0 && orient(px[b], py[b], px[c], py[c], x, y) >= 0 && orient(px[c], py[c], px[a], py[a], x, y) >= 0) return t
    }
    throw new Error(`Tin.locate: ${x},${y} is outside the lattice`)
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

  // Delaunator's flip loop: `a` is the edge opposite the new point, which sits at V[prv(a)].
  _legalize(start, touched) {
    const { V, H, px, py } = this
    const stack = [start]
    while (stack.length > 0) {
      const a = stack.pop()
      const b = H[a]
      if (b < 0) continue
      const ar = prv(a), al = nxt(a), bl = prv(b), br = nxt(b)
      const p0 = V[ar], pr = V[a], pl = V[al], p1 = V[bl]
      if (!(inCircle(px[p0], py[p0], px[pr], py[pr], px[pl], py[pl], px[p1], py[p1]) > 0)) continue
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

const onRim = (x, y) => x === 0 || y === 0 || x === FAR_N - 1 || y === FAR_N - 1

/**
 * One tile's insertion sequence from its FAR_N x FAR_N heights: the seed lattice, then the greedy pass until the error is under FAR_EPS or one more vertex would overflow the mesher's slot. A surface of V vertices, B on the rim, is 2V - B - 2 triangles; its skirts add B + 4 vertices and 2B triangles.
 */
export function bakeTile(T) {
  const m = FAR_N - 1
  const tin = new Tin(T, FAR_N)
  const out = []
  let V = 4
  let B = 4
  const add = (t, x, y) => {
    out.push(packInsert(x, y, t))
    tin.insertAt(t, x, y)
    V++
    if (onRim(x, y)) B++
  }
  const s = FAR_SEED_EVERY * FAR_SUB
  for (let y = 0; y <= m; y += s) {
    for (let x = 0; x <= m; x += s) if (!((x === 0 || x === m) && (y === 0 || y === m))) add(tin.locate(x, y), x, y)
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
  return { inserts: Uint32Array.from(out), maxError: tin.maxError(), tin }
}

/** The triangulation a baked sequence describes, with no heights. */
export function replayTile(inserts) {
  const tin = new Tin(null, FAR_N)
  for (const w of inserts) tin.insertAt(w >>> 18, w & 511, (w >>> 9) & 511)
  return tin
}

/**
 * Height lookup on a drawn TIN chunk, for TerrainV2.groundAt: vertices in chunk-local metres, the first `triCount` triangles of `idx`, bucketed on a CHUNK_RES grid by bounding box.
 */
export class TinSurface {
  constructor(xs, zs, hs, idx, triCount, size) {
    const R = CHUNK_RES
    this.xs = xs
    this.zs = zs
    this.hs = hs
    this.idx = idx
    this.size = size
    this.inv = R / size
    const cellOf = (v) => Math.min(R - 1, Math.max(0, Math.floor(v * this.inv)))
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
    this.start = start
    this.tris = tris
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
