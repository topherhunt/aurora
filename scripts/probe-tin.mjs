// Far-field terrain: does a greedy TIN beat the drawn 16x16 grid at the same triangle count?
//
//   node scripts/probe-tin.mjs [tilesPerSize=8]
//
// For quadtree-aligned tiles at four far-field sizes, picked across the relief distribution, compares
//   grid   the chunk buildChunkV2 draws: 512 surface triangles over vertices sampled at the band-limited cell
//   tin    Garland-Heckbert greedy insertion with Delaunay legalisation, built from the truth samples
//   fit    either mesh with its vertex heights re-solved by least squares (fitHeights), triangles unchanged
// Truth is field.heightAt at 1/16 of the grid cell, on the overworld's height.png + layers.json under RELIEF_SHIPPED
// (the generated towns and roads are not laid). Errors are vertical metres over every truth sample; SAG is the most
// the mesh sits BELOW truth, which is what eats a peak off a skyline.

import { readFile } from 'node:fs/promises'
import { Heightmap } from '../src/v2/height/heightmap.js'
import { V2Height, WORLD_SEED } from '../src/v2/height/field.js'
import { RELIEF_SHIPPED } from '../src/v2/height/relief.js'
import { Layers } from '../src/v2/layers/layers.js'
import { buildChunkV2 } from '../src/v2/terrain/chunk-mesh-v2.js'
import { WORLD_SIZE, WORLD_HALF, CHUNK_RES } from '../src/v2/config.js'

const SUB = 16
const N = CHUNK_RES * SUB + 1
const GRID_TRIS = CHUNK_RES * CHUNK_RES * 2
const SIZES = [128, 256, 512, 2048]
const PER_SIZE = Number(process.argv[2] ?? 8)
const TIN_CAP = 40000
const FAR_CAM = { x: 0, y: 5000, z: 0 }

const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
const nxt = (e) => (e % 3 === 2 ? e - 2 : e + 1)
const prv = (e) => (e % 3 === 0 ? e + 2 : e - 1)

// Positive when d is strictly inside the circumcircle of the counter-clockwise triangle abc.
function inCircle(ax, ay, bx, by, cx, cy, dx, dy) {
  const adx = ax - dx, ady = ay - dy, bdx = bx - dx, bdy = by - dy, cdx = cx - dx, cdy = cy - dy
  const ad = adx * adx + ady * ady, bd = bdx * bdx + bdy * bdy, cd = cdx * cdx + cdy * cdy
  return adx * (bdy * cd - bd * cdy) - ady * (bdx * cd - bd * cdx) + ad * (bdx * cdy - bdy * cdx)
}

/** Greedy TIN over an n x n grid of heights T. Triangles are CCW; half-edge 3t+k runs V[3t+k] -> V[nxt(3t+k)]. */
class Tin {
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
    this._scan(t0)
    this._scan(t1)
  }

  get tris() { return this.V.length / 3 }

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
    for (const tt of new Set(touched)) this._scan(tt)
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

/** For every truth sample, the triangle it falls in as three vertex indices and barycentric weights. Every sample must be covered. */
function bind(xs, ys, tris) {
  const vi = new Int32Array(N * N * 3).fill(-1)
  const w = new Float64Array(N * N * 3)
  for (let k = 0; k < tris.length; k += 3) {
    let a = tris[k], b = tris[k + 1], c = tris[k + 2]
    let area = orient(xs[a], ys[a], xs[b], ys[b], xs[c], ys[c])
    if (area < 0) { [b, c] = [c, b]; area = -area }
    if (area === 0) throw new Error('bind: degenerate triangle')
    const ax = xs[a], ay = ys[a], bx = xs[b], by = ys[b], cx = xs[c], cy = ys[c]
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const w0 = orient(bx, by, cx, cy, x, y)
        const w1 = orient(cx, cy, ax, ay, x, y)
        const w2 = orient(ax, ay, bx, by, x, y)
        if (w0 < 0 || w1 < 0 || w2 < 0) continue
        const o = (y * N + x) * 3
        vi[o] = a; vi[o + 1] = b; vi[o + 2] = c
        w[o] = w0 / area; w[o + 1] = w1 / area; w[o + 2] = w2 / area
      }
    }
  }
  for (let s = 0; s < N * N; s++) if (vi[s * 3] < 0) throw new Error(`bind: sample ${s % N},${(s / N) | 0} not covered`)
  const pinned = Uint8Array.from(xs, (x, i) => (x === 0 || x === N - 1 || ys[i] === 0 || ys[i] === N - 1 ? 1 : 0))
  return { vi, w, nv: xs.length, pinned }
}

function evalMesh({ vi, w }, zs, out = new Float64Array(N * N)) {
  for (let s = 0, o = 0; s < N * N; s++, o += 3) out[s] = w[o] * zs[vi[o]] + w[o + 1] * zs[vi[o + 1]] + w[o + 2] * zs[vi[o + 2]]
  return out
}

/** Max |error|, rms and sag (most the mesh sits below truth) of mesh heights M against truth T. */
function stats(M, T) {
  let max = 0, sum = 0, sag = 0
  for (let i = 0; i < M.length; i++) {
    const d = T[i] - M[i]
    if (Math.abs(d) > max) max = Math.abs(d)
    if (d > sag) sag = d
    sum += d * d
  }
  return { max, rms: Math.sqrt(sum / M.length), sag }
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }

/**
 * Least-squares vertex heights for a fixed triangulation: conjugate gradient on the normal equations. Tile-edge
 * vertices stay pinned to zs so neighbouring tiles could still share them; every vertex sits on a sample with
 * weight 1, so the free system is positive definite.
 */
function fitHeights(bnd, zs, T) {
  const { vi, w, nv, pinned } = bnd
  const S = N * N
  const At = (res, g) => {
    g.fill(0)
    for (let s = 0, o = 0; s < S; s++, o += 3) {
      const r = res[s]
      g[vi[o]] += w[o] * r; g[vi[o + 1]] += w[o + 1] * r; g[vi[o + 2]] += w[o + 2] * r
    }
    for (let v = 0; v < nv; v++) if (pinned[v]) g[v] = 0
    return g
  }
  const z = Float64Array.from(zs)
  const res = evalMesh(bnd, z)
  for (let s = 0; s < S; s++) res[s] = T[s] - res[s]
  const r = At(res, new Float64Array(nv))
  const p = Float64Array.from(r), q = new Float64Array(nv), Ap = new Float64Array(S)
  let rr = dot(r, r)
  const stop = rr * 1e-14
  for (let it = 0; it < 500 && rr > stop; it++) {
    evalMesh(bnd, p, Ap)
    At(Ap, q)
    const alpha = rr / dot(p, q)
    for (let v = 0; v < nv; v++) { z[v] += alpha * p[v]; r[v] -= alpha * q[v] }
    const rrNew = dot(r, r)
    const beta = rrNew / rr
    for (let v = 0; v < nv; v++) p[v] = r[v] + beta * p[v]
    rr = rrNew
  }
  return z
}

/** Errors of a mesh as given, and (when asked) after the least-squares refit of its heights. */
function measure(xs, ys, zs, tris, T, fit) {
  const bnd = bind(xs, ys, tris)
  const raw = stats(evalMesh(bnd, zs), T)
  return { raw, fit: fit ? stats(evalMesh(bnd, fitHeights(bnd, zs, T)), T) : null }
}

function tinMeasure(tin, T, fit) {
  return measure(tin.px, tin.py, tin.px.map((x, i) => T[tin.py[i] * N + x]), tin.V, T, fit)
}

const hm = await Heightmap.read({ path: new URL('../public/world/height.png', import.meta.url), metaPath: new URL('../public/world/height.json', import.meta.url) })
const field = new V2Height({ heightmap: hm, layers: new Layers(), seed: WORLD_SEED, relief: RELIEF_SHIPPED })
const layers = Layers.deserialize(JSON.parse(await readFile(new URL('../public/world/layers.json', import.meta.url), 'utf8')))
field.setLayers(layers)

function pickTiles(size) {
  const n = WORLD_SIZE / size
  const cands = []
  for (let tz = 0; tz < n; tz++) {
    for (let tx = 0; tx < n; tx++) {
      const ox = -WORLD_HALF + tx * size, oz = -WORLD_HALF + tz * size
      let lo = Infinity, hi = -Infinity
      for (let j = 0; j <= 16; j++) {
        for (let i = 0; i <= 16; i++) {
          const h = hm.sample(ox + (i * size) / 16, oz + (j * size) / 16)
          if (h < lo) lo = h
          if (h > hi) hi = h
        }
      }
      cands.push({ ox, oz, relief: hi - lo })
    }
  }
  cands.sort((a, b) => a.relief - b.relief)
  const picked = new Set()
  for (let k = 0; k < PER_SIZE; k++) {
    const q = PER_SIZE === 1 ? 1 : 1 - (1 - k / (PER_SIZE - 1)) ** 2
    picked.add(Math.round(q * (cands.length - 1)))
  }
  return [...picked].map((i) => ({ ...cands[i], pct: (100 * i) / (cands.length - 1) }))
}

const f1 = (v) => v.toFixed(1).padStart(6)
const err3 = (e) => `${f1(e.max)}${f1(e.rms)}${f1(e.sag)}`
const show = (v) => (v === null ? `>${TIN_CAP}` : String(v)).padStart(6)
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const medRatio = (rows, num, den, key) => med(rows.map((r) => r[num][key] / Math.max(r[den][key], 1e-3))).toFixed(2)

for (const size of SIZES) {
  const cell = size / CHUNK_RES
  const pitch = cell / SUB
  console.log(`\n=== ${size} m tile: ${cell} m grid cell, truth every ${pitch} m (${N}x${N}) ===`)
  console.log('   pct relief |  grid max   rms   sag |  grid fit  rms   sag |  tin512 max rms   sag | tin fit   rms   sag | tin tris to match grid: max   rms rmsFit')
  const rows = []
  for (const tile of pickTiles(size)) {
    const T = new Float64Array(N * N)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) T[j * N + i] = field.heightAt(tile.ox + i * pitch, tile.oz + j * pitch, pitch)

    const chunk = buildChunkV2(field, layers, { ox: tile.ox, oz: tile.oz, size, res: CHUNK_RES, cam: FAR_CAM })
    const vpr = CHUNK_RES + 1
    const gx = [], gy = [], gz = []
    for (let v = 0; v < vpr * vpr; v++) {
      gx.push((v % vpr) * SUB)
      gy.push(((v / vpr) | 0) * SUB)
      gz.push(chunk.positions[v * 3 + 1])
    }
    const grid = measure(gx, gy, gz, Array.from(chunk.indices.subarray(0, GRID_TRIS * 3)), T, true)

    // One greedy run: note the 512-triangle state and the first counts at which the TIN reaches the drawn grid's
    // max, rms, and rms after refitting. rms is a full raster, so it is checked every ~3% of the count.
    const tin = new Tin(T, N)
    let at512 = null, maxMatch = null, rmsMatch = null, fitMatch = null, nextRms = 8, exhausted = false
    for (;;) {
      if (at512 === null && (tin.tris >= GRID_TRIS || exhausted)) {
        at512 = tinMeasure(tin, T, true)
        if (Math.abs(at512.raw.max - tin.maxError()) > 1e-6) throw new Error(`Tin heap says max ${tin.maxError()}, full raster says ${at512.raw.max}`)
      }
      if (maxMatch === null && tin.maxError() <= grid.raw.max) maxMatch = tin.tris
      if ((rmsMatch === null || fitMatch === null) && (tin.tris >= nextRms || exhausted)) {
        const m = tinMeasure(tin, T, fitMatch === null)
        if (rmsMatch === null && m.raw.rms <= grid.raw.rms) rmsMatch = tin.tris
        if (fitMatch === null && m.fit.rms <= grid.raw.rms) fitMatch = tin.tris
        nextRms = tin.tris + Math.max(8, tin.tris >> 5)
      }
      if ((at512 !== null && maxMatch !== null && rmsMatch !== null && fitMatch !== null) || exhausted || tin.tris >= TIN_CAP) break
      exhausted = !tin.refine()
    }
    console.log(`${tile.pct.toFixed(0).padStart(6)} ${f1(tile.relief)} | ${err3(grid.raw)} | ${err3(grid.fit)} | ${err3(at512.raw)} | ${err3(at512.fit)} |                   ${show(maxMatch)}${show(rmsMatch)}${show(fitMatch)}`)
    rows.push({ grid: grid.raw, gridFit: grid.fit, tin: at512.raw, tinFit: at512.fit, maxMatch, rmsMatch, fitMatch })
  }
  const counts = (k) => med(rows.map((r) => r[k] ?? Infinity))
  console.log(`  medians, ratio of errors at 512 tris (max / rms / sag):`)
  console.log(`    grid -> tin          ${medRatio(rows, 'grid', 'tin', 'max')} / ${medRatio(rows, 'grid', 'tin', 'rms')} / ${medRatio(rows, 'grid', 'tin', 'sag')}`)
  console.log(`    grid -> tin fit      ${medRatio(rows, 'grid', 'tinFit', 'max')} / ${medRatio(rows, 'grid', 'tinFit', 'rms')} / ${medRatio(rows, 'grid', 'tinFit', 'sag')}`)
  console.log(`    grid fit -> tin fit  ${medRatio(rows, 'gridFit', 'tinFit', 'max')} / ${medRatio(rows, 'gridFit', 'tinFit', 'rms')} / ${medRatio(rows, 'gridFit', 'tinFit', 'sag')}`)
  console.log(`  median tin tris to match the drawn grid: max ${counts('maxMatch')}, rms ${counts('rmsMatch')}, rms after fit ${counts('fitMatch')}`)
}
