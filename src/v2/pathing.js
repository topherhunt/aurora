// One pather for every creature on the shared walk contract (walk.js WalkSurface, caves/walk.js CaveWalk): design/49-pathing.md.
// A creature's gait is its capsule and its will: `radius` and `height`, the ledge it steps (`step`, m) and the rise it climbs a metre
// (`slope`), how far off it gives up (`giveUpM`), and how long it keeps at it (`persistS`) without coming `progressM` nearer.

// A cell is the radius over the fewest steps that keep it under cellMax, never under cellMin; a plan reads at most `nodes` cells,
// weighing the way left by `greed` (over 1: a little longer a way for far fewer cells read). A route replans at most every replanS,
// and once its target has moved resetM. A Pather plans one route at a time, its search carried over frames, frameMs of it a frame.
export const PATH = { cellMax: 0.6, cellMin: 0.5, nodes: 2000, greed: 1.5, replanS: 1, resetM: 2, frameMs: 1 }
const GAIT = ['radius', 'height', 'step', 'slope', 'giveUpM', 'persistS', 'progressM']
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
const ZERO = 1 << 24
const keyOf = (i, j) => (i + ZERO) * 2 * ZERO + (j + ZERO)

export class Pather {
  /** `walk` answers heightAt(x, z, y) and obstacleAt(x, z, out, skip), and ceilingAt(x, z, y, top) if it has roofs; `wet(x, z, y)` says where it may not wade. */
  constructor(walk, { wet = null, frameMs = PATH.frameMs } = {}) {
    if (typeof walk?.heightAt !== 'function' || typeof walk.obstacleAt !== 'function') throw new Error('Pather: needs a walk with heightAt and obstacleAt')
    if (wet !== null && typeof wet !== 'function') throw new Error('Pather: wet must be a function (x, z, y)')
    this.walk = walk
    this.wet = wet
    this.frameMs = frameMs
    // CaveWalk.obstacleAt reads stalagmites about its hintY: set to each probe's floor, and put back after each slice.
    this.hinted = 'hintY' in walk
    // The plan under way: { r, x, z, tx, tz, near, seen }, its search in the arrays below, then its cells as they are smoothed.
    this.job = null
    this.spent = 0
    this.spentAt = NaN
    this.stats = { plans: 0, ms: 0, worstMs: 0, probes: 0, frames: 0 }
    // One plan's reads, by cell: the floor (NaN where it may not stand), and the floor where the whole capsule fits.
    this._floor = new Map()
    this._fits = new Map()
    this._o = { x: 0, z: 0, r: 0 }
    const n = PATH.nodes
    this._idx = new Map()
    this._ni = new Int32Array(n); this._nj = new Int32Array(n); this._np = new Int32Array(n)
    this._ng = new Float64Array(n); this._ny = new Float64Array(n); this._shut = new Uint8Array(n)
    this._heap = []
    this._hf = []
    this._count = 0
    this._best = 0
    this._bestH = Infinity
  }

  /** A creature's route under `gait`; `skip` its own body, where it is one of the walk's (WalkSurface.addBody). */
  route(gait, skip = null) {
    for (const k of GAIT) if (!(gait[k] >= 0)) throw new Error(`Pather.route: gait.${k} is ${gait[k]}`)
    const cell = Math.max(PATH.cellMin, gait.radius / Math.max(1, Math.ceil(gait.radius / PATH.cellMax)))
    // The cells under its capsule round one it stands on, as [di, dj, metres], out to half a cell over its radius: rock between the cells read
    // is unseen, so it may brush up to half a cell into a wall. A whole cell over shuts it out of ways it fits.
    const span = gait.radius / cell + 0.5, n = Math.floor(span + 1e-9), stencil = []
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) if ((di || dj) && di * di + dj * dj <= span * span + 1e-9) stencil.push(di, dj, Math.hypot(di, dj) * cell)
    return { gait, skip, cell, stencil, path: [], i: 0, whole: false, direct: false, planT: -Infinity, stale: true, gx: NaN, gz: NaN, bestD: Infinity, bestT: 0, gaveUp: false }
  }

  /**
   * Where route `r`'s creature, its feet at `from` { x, y, z }, heads next to come within `near` of (tx, tz), into `out` { x, z };
   * null while it waits: given up (gait.giveUpM off, or gait.persistS without gait.progressM nearer) until the target moves resetM,
   * at the end of what it could reach, or until its first plan is done.
   */
  steer(r, from, tx, tz, near, now, out) {
    const g = r.gait, d = Math.hypot(tx - from.x, tz - from.z)
    if (Number.isNaN(r.gx) || Math.hypot(tx - r.gx, tz - r.gz) > PATH.resetM) {
      r.gx = tx; r.gz = tz; r.bestD = d; r.bestT = now; r.gaveUp = false; r.stale = true
    }
    if (d < r.bestD - g.progressM) { r.bestD = d; r.bestT = now }
    if (d > g.giveUpM || now - r.bestT > g.persistS) r.gaveUp = true
    if (r.gaveUp) { if (this.job !== null && this.job.r === r) this.job = null; return null }
    if (now !== this.spentAt) { this.spentAt = now; this.spent = 0 }
    // A plan whose creature stopped asking for it is dropped.
    if (this.job !== null && this.job.r !== r && now - this.job.seen > PATH.replanS) this.job = null
    if (this.job === null && (r.stale || r.i >= r.path.length) && now - r.planT >= PATH.replanS) this._start(r, from, tx, tz, near, now)
    if (this.job !== null && this.job.r === r) { this.job.seen = now; this._work() }
    if (r.direct) { out.x = tx; out.z = tz; return out }
    const P = r.path, pass = 0.5 * r.cell
    while (r.i < P.length && Math.hypot(P[r.i] - from.x, P[r.i + 1] - from.z) < pass && (r.i + 2 < P.length || !r.whole)) r.i += 2
    if (r.i >= P.length) return null
    out.x = P[r.i]; out.z = P[r.i + 1]
    return out
  }

  /**
   * Whether route `r`'s creature, its feet at `from` { x, y, z }, may step to (x, z): the floor there, and half a cell inside its radius
   * all round (what a plan may brush), is one it stands on. Where it already stands badly it may step anywhere no worse, to get out.
   */
  open(r, from, x, z) {
    const bad = this._bad(r, x, from.y, z)
    return bad === 0 || bad <= this._bad(r, from.x, from.y, from.z)
  }

  /** How many of the points under route `r`'s capsule at (x, z), its floor read from `y`, it may not stand on. */
  _bad(r, x, y, z) {
    const w = this.walk, g = r.gait, R = Math.max(0, g.radius - 0.5 * r.cell), hint = this.hinted ? w.hintY : 0
    let bad = 0
    for (let k = 0; k <= 8; k++) {
      const d = k === 8 ? 0 : R, a = (k * Math.PI) / 4, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      const h = w.heightAt(px, pz, y)
      if (this.hinted) w.hintY = h
      if (!(Math.abs(h - y) <= g.step + g.slope * (d + 0.1)) || w.obstacleAt(px, pz, this._o, r.skip) !== null) bad++
    }
    if (this.hinted) w.hintY = hint
    return bad
  }

  _start(r, from, tx, tz, near, now) {
    const c = r.cell
    r.planT = now
    r.stale = false
    this.job = { r, x: from.x, z: from.z, tx, tz, near, seen: now, cells: null, whole: false, k: 0, m: 1, px: from.x, pz: from.z, out: [] }
    this._floor.clear(); this._fits.clear(); this._idx.clear()
    this._heap.length = 0; this._hf.length = 0
    const i = Math.round(from.x / c), j = Math.round(from.z / c)
    this._ni[0] = i; this._nj[0] = j; this._np[0] = -1; this._ng[0] = 0; this._ny[0] = from.y; this._shut[0] = 0
    this._idx.set(keyOf(i, j), 0)
    this._count = 1
    this._best = 0
    this._bestH = Math.hypot(tx - i * c, tz - j * c)
    this._push(0, this._bestH)
  }

  /** The job for what is left of this frame's frameMs: its A* toward the first cell within `near`, else as near as PATH.nodes cells get it, then its smoothing. */
  _work() {
    const left = this.frameMs - this.spent
    if (left <= 0) return
    const t0 = performance.now(), w = this.walk, hint = this.hinted ? w.hintY : 0, J = this.job
    const busy = () => performance.now() - t0 < left
    if (J.cells === null) this._search(busy)
    if (J.cells !== null) this._pull(busy)
    if (this.hinted) w.hintY = hint
    const ms = performance.now() - t0, S = this.stats
    this.spent += ms
    S.ms += ms; S.frames++; S.worstMs = Math.max(S.worstMs, ms)
  }

  _search(busy) {
    const J = this.job, r = J.r, g = r.gait, c = r.cell
    const ni = this._ni, nj = this._nj, np = this._np, ng = this._ng, ny = this._ny, shut = this._shut, idx = this._idx
    const h = (i, j) => Math.hypot(J.tx - i * c, J.tz - j * c)
    let found = false
    while (this._heap.length > 0 && busy()) {
      const n = this._pop()
      if (shut[n]) continue
      shut[n] = 1
      const hn = h(ni[n], nj[n])
      if (hn < this._bestH) { this._best = n; this._bestH = hn }
      if (hn <= J.near) { this._best = n; found = true; break }
      for (const [di, dj] of NB) {
        const i = ni[n] + di, j = nj[n] + dj, y = this._fit(r, i, j, ny[n]), step = di && dj ? Math.SQRT2 : 1
        if (!(Math.abs(y - ny[n]) <= g.step + g.slope * step * c)) continue
        if (di && dj && !(Number.isFinite(this._fit(r, ni[n] + di, nj[n], ny[n])) && Number.isFinite(this._fit(r, ni[n], nj[n] + dj, ny[n])))) continue
        const key = keyOf(i, j), gn = ng[n] + step * c
        let m = idx.get(key)
        if (m === undefined) {
          if (this._count >= PATH.nodes) continue
          m = this._count++
          idx.set(key, m)
          ni[m] = i; nj[m] = j; shut[m] = 0
        } else if (shut[m] || ng[m] <= gn) continue
        ng[m] = gn; np[m] = n; ny[m] = y
        this._push(m, gn + PATH.greed * h(i, j))
      }
    }
    if (!found && this._heap.length > 0) return
    J.whole = found
    J.cells = []
    for (let n = this._best; n !== -1; n = np[n]) J.cells.push(n)
    J.cells.reverse()
  }

  /** The job's cells smoothed, each waypoint the furthest cell it walks straight to from the one before; done, they are its route's path. */
  _pull(busy) {
    const J = this.job, r = J.r, c = r.cell, C = J.cells, ni = this._ni, nj = this._nj, ny = this._ny
    while (J.k < C.length - 1) {
      if (!busy()) return
      if (J.m + 1 < C.length && this._line(r, J.px, J.pz, ny[C[J.k]], ni[C[J.m + 1]] * c, nj[C[J.m + 1]] * c)) { J.m++; continue }
      J.px = ni[C[J.m]] * c; J.pz = nj[C[J.m]] * c
      J.out.push(J.px, J.pz)
      J.k = J.m; J.m = J.k + 1
    }
    this.job = null
    this.stats.plans++
    this.stats.probes += this._floor.size
    r.path = J.out; r.i = 0; r.whole = J.whole
    // Straight to the end: it heads for its target where it is now, not where it was.
    r.direct = J.whole && r.path.length === 2
  }

  /** The floor of cell (i, j) read from `hint`, or NaN where it may not stand: rock, water, a trunk or a body, or a roof under its height. */
  _floorAt(r, i, j, hint) {
    const key = keyOf(i, j), had = this._floor.get(key)
    if (had !== undefined) return had
    const w = this.walk, x = i * r.cell, z = j * r.cell
    let y = w.heightAt(x, z, hint)
    if (this.hinted) w.hintY = y
    if (!Number.isFinite(y) || (this.wet !== null && this.wet(x, z, y)) || w.obstacleAt(x, z, this._o, r.skip) !== null ||
      (w.ceilingAt !== undefined && w.ceilingAt(x, z, y + 0.1, y + r.gait.height) < y + r.gait.height)) y = NaN
    this._floor.set(key, y)
    return y
  }

  /** The floor of cell (i, j) where its whole capsule stands on it, the cells under it no further off it than it steps and climbs; else NaN. */
  _fit(r, i, j, hint) {
    const key = keyOf(i, j), had = this._fits.get(key)
    if (had !== undefined) return had
    const g = r.gait, st = r.stencil, y = this._floorAt(r, i, j, hint)
    let ok = Number.isFinite(y)
    for (let s = 0; ok && s < st.length; s += 3) ok = Math.abs(this._floorAt(r, i + st[s], j + st[s + 1], y) - y) <= g.step + g.slope * st[s + 2]
    const v = ok ? y : NaN
    this._fits.set(key, v)
    return v
  }

  /** Whether it walks straight from (x0, z0) at floor y0 to (x1, z1). Its own cell is not asked. */
  _line(r, x0, z0, y0, x1, z1) {
    const c = r.cell, g = r.gait, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (0.5 * c))
    let ci = Math.round(x0 / c), cj = Math.round(z0 / c), y = y0, px = x0, pz = z0
    for (let k = 1; k <= n; k++) {
      const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n, i = Math.round(x / c), j = Math.round(z / c)
      if (i === ci && j === cj) continue
      const y2 = this._fit(r, i, j, y)
      if (!(Math.abs(y2 - y) <= g.step + g.slope * Math.hypot(x - px, z - pz))) return false
      ci = i; cj = j; y = y2; px = x; pz = z
    }
    return true
  }

  _push(n, f) {
    const H = this._heap, F = this._hf
    let i = H.length
    H.push(n); F.push(f)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (F[p] <= f) break
      H[i] = H[p]; F[i] = F[p]; i = p
    }
    H[i] = n; F[i] = f
  }

  _pop() {
    const H = this._heap, F = this._hf, top = H[0], n = H.pop(), f = F.pop()
    if (H.length === 0) return top
    let i = 0
    for (;;) {
      let l = 2 * i + 1
      if (l >= H.length) break
      if (l + 1 < H.length && F[l + 1] < F[l]) l++
      if (F[l] >= f) break
      H[i] = H[l]; F[i] = F[l]; i = l
    }
    H[i] = n; F[i] = f
    return top
  }
}
