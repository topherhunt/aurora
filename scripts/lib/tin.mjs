// Greedy TIN (Garland-Heckbert insertion with Delaunay legalisation) over a square height raster; shared by probe-tin.mjs and probe-skyline.mjs.

export const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
const nxt = (e) => (e % 3 === 2 ? e - 2 : e + 1)
const prv = (e) => (e % 3 === 0 ? e + 2 : e - 1)

// Positive when d is strictly inside the circumcircle of the counter-clockwise triangle abc.
function inCircle(ax, ay, bx, by, cx, cy, dx, dy) {
  const adx = ax - dx, ady = ay - dy, bdx = bx - dx, bdy = by - dy, cdx = cx - dx, cdy = cy - dy
  const ad = adx * adx + ady * ady, bd = bdx * bdx + bdy * bdy, cd = cdx * cdx + cdy * cdy
  return adx * (bdy * cd - bd * cdy) - ady * (bdx * cd - bd * cdx) + ad * (bdx * cdy - bdy * cdx)
}

/** Greedy TIN over an n x n grid of heights T. Triangles are CCW; half-edge 3t+k runs V[3t+k] -> V[nxt(3t+k)]. */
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
