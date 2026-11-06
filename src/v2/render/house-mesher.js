// The house builders' pure half: mesh buffers, frames, the shape kit and the bed. The castle worker draws its beds with these, and a
// worker's three is a stub that throws on use (vite.config.js noThreeInWorkers), so nothing here or below it may import three.
const TAU = 2 * Math.PI
// Texture metres per repeat on carved wood.
export const WOOD_M = 0.6
export const FLAT = [0.5, 0.5]
// The speckle every surface carries on top of its texture: `px` square, one repeat `m` metres on the plane its normal faces most, whole on the flat-coloured (FLAT) and `textured` of it on the rest.
export const SPECK = { px: 64, m: 0.3, textured: 0.35 }

/** One merged mesh's buffers. `tri` winds each triangle to face its vertices' normals, so no builder has to. */
class Mesher {
  constructor() {
    this.pos = []
    this.nrm = []
    this.uv = []
    this.tint = []
    this.speck = []
    this.shine = []
    this.idx = []
    this.lit = null
  }

  get count() { return this.pos.length / 3 }

  v(p, n, uv, tint) {
    this.pos.push(p[0], p[1], p[2])
    this.nrm.push(n[0], n[1], n[2])
    const k = tint.shine || 0
    if (k) uv = FLAT
    this.uv.push(uv[0], uv[1])
    this.tint.push(tint[0], tint[1], tint[2])
    this.speck.push(k ? tint.mottle : uv === FLAT ? 1 : SPECK.textured)
    this.shine.push(k)
    return this.count - 1
  }

  tri(a, b, c) {
    const P = this.pos, N = this.nrm
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2]
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx
    const nx = N[a * 3] + N[b * 3] + N[c * 3], ny = N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1], nz = N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]
    if (fx * nx + fy * ny + fz * nz < 0) this.idx.push(a, c, b)
    else this.idx.push(a, b, c)
  }

  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d) }

  /** A (cols+1) x (rows+1) grid of `at(i, j)` -> { p, uv, n?, tint? }; normals by finite difference where not given, faced the way `sign` says (+1: Tu x Tv). */
  grid(cols, rows, at, tint, sign, wrap = false) {
    const pts = []
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) pts.push(at(i, j))
    const P = (i, j) => pts[j * (cols + 1) + i].p
    const base = this.count
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const q = pts[j * (cols + 1) + i]
        let n = q.n
        if (!n) {
          const il = i > 0 ? i - 1 : wrap ? cols - 1 : 0, ir = i < cols ? i + 1 : wrap ? 1 : cols
          const jd = Math.max(0, j - 1), ju = Math.min(rows, j + 1)
          n = cross(sub(P(ir, j), P(il, j)), sub(P(i, ju), P(i, jd)))
          const len = Math.hypot(n[0], n[1], n[2])
          n = len < 1e-9 ? [0, 1, 0] : [(n[0] / len) * sign, (n[1] / len) * sign, (n[2] / len) * sign]
        }
        this.v(q.p, n, q.uv, q.tint ?? tint)
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = base + j * (cols + 1) + i
        this.quad(a, a + 1, a + cols + 2, a + cols + 1)
      }
    }
  }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** `v` turned `ang` about the unit axis `k`. */
const rot = (v, k, ang) => {
  const c = Math.cos(ang), s = Math.sin(ang), d = dot(k, v) * (1 - c), x = cross(k, v)
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]
}

/** Local -> room frame: an origin and an orthonormal basis with az = ax x ay. `frame` stands it upright at a yaw (three's rotation.y: +Z looks along (sin yaw, cos yaw)). */
const frame = (x, y, z, yaw = 0) => { const c = Math.cos(yaw), s = Math.sin(yaw); return { x, y, z, ax: [c, 0, -s], ay: [0, 1, 0], az: [s, 0, c] } }
/** A frame at `p` whose y runs along `up`, turned `spin` about it. */
const along = (p, up, spin = 0) => {
  const ay = norm(up), ax = rot(norm(cross(ay, Math.abs(ay[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])), ay, spin)
  return { x: p[0], y: p[1], z: p[2], ax, ay, az: cross(ax, ay) }
}
/** `F` turned `ang` about its own axis `key` ('ax', 'ay' or 'az'), about its origin. */
const tip = (F, key, ang) => { const k = F[key]; return { ...F, ax: rot(F.ax, k, ang), ay: rot(F.ay, k, ang), az: rot(F.az, k, ang) } }
const put = (F, lx, ly, lz) => [F.x + lx * F.ax[0] + ly * F.ay[0] + lz * F.az[0], F.y + lx * F.ax[1] + ly * F.ay[1] + lz * F.az[1], F.z + lx * F.ax[2] + ly * F.ay[2] + lz * F.az[2]]
const turn = (F, nx, ny, nz) => [nx * F.ax[0] + ny * F.ay[0] + nz * F.az[0], nx * F.ax[1] + ny * F.ay[1] + nz * F.az[1], nx * F.ax[2] + ny * F.ay[2] + nz * F.az[2]]
/** Signed power: the superellipse's corner. */
const sp = (t, e) => Math.sign(t) * Math.abs(t) ** e

/** The build kit: every call adds to `m`, in frame `F`, jittered by `rng`. */
function kit(rng) {
  const j = (a) => (rng() * 2 - 1) * a
  /** `F` knocked a little off true, as nothing hand-made stands square. */
  const crook = (F, a) => tip(tip(F, 'ax', j(a)), 'az', j(a))

  /** A profile of [r, y] or [r, y, shade] revolved about the frame's y; a repeated point is a hard edge, and `shade` darkens the tint (and its shine) there, as for the shadowed inside of a vessel. `sx`/`sz` squash it, `rough` wobbles its radius, `lobes` [n, depth] ribs it like a gourd. */
  function lathe(m, F, prof, tint, { segs = 16, rough = 0, sx = 1, sz = 1, uvM = WOOD_M, flat = false, phase = 0, lobes = null } = {}) {
    prof = prof.map((p) => [p[0], p[1], p[2] ?? 1])
    if (tint.shine) { prof = chaikin(chaikin(prof)); segs = Math.max(segs, 24) }
    const tints = prof.map((p) => (p[2] === 1 ? tint : Object.assign(tint.map((c) => c * p[2]), tint.shine ? { shine: tint.shine * p[2], mottle: tint.mottle } : {})))
    const wob = Array.from({ length: segs }, () => prof.map(() => 1 + j(rough)))
    const len = [0]
    for (let k = 1; k < prof.length; k++) len.push(len[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]))
    const around = Math.max(1, Math.round((TAU * Math.max(...prof.map((p) => p[0]))) / uvM))
    const base = m.count
    for (let i = 0; i <= segs; i++) {
      const q = phase + (i / segs) * TAU, cq = Math.cos(q), sq = Math.sin(q)
      // The lobes' radius factor and its slope round the axis, which tips the normal into the grooves.
      const L = lobes ? 1 - lobes[1] * (0.5 - 0.5 * Math.cos(lobes[0] * q)) : 1
      const dL = lobes ? -lobes[1] * 0.5 * lobes[0] * Math.sin(lobes[0] * q) : 0
      for (let k = 0; k < prof.length; k++) {
        const [r0, y] = prof[k], r = r0 * wob[i % segs][k] * L
        const prev = prof[Math.max(0, k - 1)], next = prof[Math.min(prof.length - 1, k + 1)]
        const same = (a, b) => a[0] === b[0] && a[1] === b[1]
        const t = same(prev, prof[k]) ? sub2(next, prof[k]) : same(next, prof[k]) ? sub2(prof[k], prev) : sub2(next, prev)
        const tl = Math.hypot(t[0], t[1]) || 1
        const nr = t[1] / tl, ny = -t[0] / tl, nt = (-nr * dL) / L
        const n = turn(F, (cq * nr - sq * nt) / sx, ny, (sq * nr + cq * nt) / sz)
        m.v(put(F, cq * r * sx, y, sq * r * sz), norm(n), flat ? FLAT : [(i / segs) * around, len[k] / uvM], tints[k])
      }
    }
    const K = prof.length
    for (let i = 0; i < segs; i++) {
      for (let k = 0; k < K - 1; k++) {
        const a = base + i * K + k
        m.quad(a, a + K, a + K + 1, a + 1)
      }
    }
  }
  const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]]
  /** One corner-cutting pass over a profile, ends kept and repeated points (hard edges) merged, so a highlight never breaks on a crease. */
  const chaikin = (p) => {
    p = p.filter((q, k) => !k || q[0] !== p[k - 1][0] || q[1] !== p[k - 1][1])
    const out = [p[0]]
    for (let k = 0; k < p.length - 1; k++) {
      const [a, b] = [p[k], p[k + 1]]
      out.push(a.map((v, i) => 0.75 * v + 0.25 * b[i]), a.map((v, i) => 0.25 * v + 0.75 * b[i]))
    }
    return [...out, p[p.length - 1]]
  }

  /** A rounded box centred at local (cx, cy, cz), half-sizes h: a superellipsoid, `round` 0 square to 1 round, its eight corners pushed about `crook` so no two are alike. Grain runs across each face. */
  function box(m, F, cx, cy, cz, hx, hy, hz, tint, { round = 0.3, segs = 16, rows = 8, crook: cj = 0.01, uvM = WOOD_M, flat = false } = {}) {
    const e = Math.max(0.08, round), jit = Array.from({ length: 8 }, () => [j(cj), j(cj) * 0.5, j(cj)])
    const off = [rng(), rng()], base = m.count
    for (let k = 0; k <= rows; k++) {
      const v = -Math.PI / 2 + (k / rows) * Math.PI, cv = Math.cos(v), sv = Math.sin(v)
      for (let i = 0; i <= segs; i++) {
        const u = (i / segs) * TAU, cu = Math.cos(u), su = Math.sin(u)
        const ux = sp(cv, e) * sp(cu, e), uy = sp(sv, e), uz = sp(cv, e) * sp(su, e)
        const n = [sp(cv, 2 - e) * sp(cu, 2 - e) / hx, sp(sv, 2 - e) / hy, sp(cv, 2 - e) * sp(su, 2 - e) / hz]
        // Trilinear in the corners' pushes.
        const fx = (ux + 1) / 2, fy = (uy + 1) / 2, fz = (uz + 1) / 2
        let d = [0, 0, 0]
        for (let c = 0; c < 8; c++) {
          const w = (c & 1 ? fx : 1 - fx) * (c & 2 ? fy : 1 - fy) * (c & 4 ? fz : 1 - fz)
          d = add(d, jit[c], w)
        }
        const lx = ux * hx + d[0], ly = uy * hy + d[1], lz = uz * hz + d[2]
        const an = [Math.abs(n[0] * hx), Math.abs(n[1] * hy), Math.abs(n[2] * hz)]
        const uv = flat ? FLAT : an[1] >= an[0] && an[1] >= an[2] ? [lx / uvM + off[0], lz / uvM + off[1]] : an[0] >= an[2] ? [lz / uvM + off[0], ly / uvM + off[1]] : [lx / uvM + off[0], ly / uvM + off[1]]
        m.v(put(F, cx + lx, cy + ly, cz + lz), norm(turn(F, ...n)), uv, tint)
      }
    }
    for (let k = 0; k < rows; k++) for (let i = 0; i < segs; i++) {
      const a = base + k * (segs + 1) + i
      m.quad(a, a + 1, a + segs + 2, a + segs + 1)
    }
  }

  /** Rings strung into a tube: each { c, u, v, a, b } is an ellipse about c with semi-axes a along u and b along v. */
  function rings(m, list, tint, { segs = 8, uvM = WOOD_M, flat = false } = {}) {
    const base = m.count
    let len = 0
    for (let k = 0; k < list.length; k++) {
      const R = list[k]
      if (k > 0) len += Math.hypot(...sub(R.c, list[k - 1].c))
      for (let i = 0; i <= segs; i++) {
        const q = (i / segs) * TAU, cq = Math.cos(q), sq = Math.sin(q)
        const p = add(add(R.c, R.u, cq * R.a), R.v, sq * R.b)
        const n = norm(add(R.u.map((x) => (x * cq) / Math.max(R.a, 1e-4)), R.v, sq / Math.max(R.b, 1e-4)))
        m.v(p, n, flat ? FLAT : [(i / segs) * Math.max(1, Math.round((TAU * R.a) / uvM + 0.5)), len / uvM], tint)
      }
    }
    for (let k = 0; k < list.length - 1; k++) for (let i = 0; i < segs; i++) {
      const a = base + k * (segs + 1) + i
      m.quad(a, a + 1, a + segs + 2, a + segs + 1)
    }
  }

  /** A round tube through `pts` with radius `rads[k]` at each, its ends domed shut. */
  function tube(m, pts, rads, tint, { segs = 8, uvM = WOOD_M, flat = false, caps = true } = {}) {
    const T = pts.map((p, k) => norm(sub(pts[Math.min(pts.length - 1, k + 1)], pts[Math.max(0, k - 1)])))
    let u = norm(cross(T[0], Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
    const list = []
    for (let k = 0; k < pts.length; k++) {
      u = norm(sub(u, T[k].map((x) => x * dot(u, T[k]))))
      list.push({ c: pts[k], u, v: cross(T[k], u), a: rads[k], b: rads[k] })
    }
    if (caps) {
      const end = (R, t, s) => [0.45, 0.8, 1].map((o, k) => ({ ...R, c: add(R.c, t, s * o * R.a), a: R.a * [0.85, 0.5, 0.02][k], b: R.b * [0.85, 0.5, 0.02][k] }))
      list.unshift(...end(list[0], T[0], -1).reverse())
      list.push(...end(list[list.length - 1], T[T.length - 1], 1))
    }
    rings(m, list, tint, { segs, uvM, flat })
  }

  /** A tapered open rod from p0 to p1. */
  function rod(m, p0, p1, r0, r1, tint, { segs = 8, rough = 0, flat = false, uvM = WOOD_M } = {}) {
    const w = norm(sub(p1, p0)), L = Math.hypot(...sub(p1, p0))
    const u = norm(cross(Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], w)), v = cross(w, u)
    const base = m.count
    for (let i = 0; i <= segs; i++) {
      const q = (i / segs) * TAU, dir = [u[0] * Math.cos(q) + v[0] * Math.sin(q), u[1] * Math.cos(q) + v[1] * Math.sin(q), u[2] * Math.cos(q) + v[2] * Math.sin(q)]
      for (const [t, r] of [[0, r0], [1, r1]]) {
        const rr = r * (1 + (i % segs === 0 ? 0 : j(rough)))
        m.v(add(t === 0 ? p0 : p1, dir, rr), dir, flat ? FLAT : [i / segs, (t * L) / uvM], tint)
      }
    }
    for (let i = 0; i < segs; i++) m.quad(base + i * 2, base + i * 2 + 2, base + i * 2 + 3, base + i * 2 + 1)
  }

  /** A crooked tube from p0 to p1 bowed `bow` sideways at its middle: a leg, a handle, a post. */
  function limb(m, p0, p1, r0, r1, tint, { bow = 0.01, segs = 8, uvM = WOOD_M } = {}) {
    const d = sub(p1, p0), side = norm(cross(d, [j(1), j(1), j(1)]))
    const pts = [0, 0.25, 0.5, 0.75, 1].map((t) => add(lerp3(p0, p1, t), side, bow * Math.sin(Math.PI * t) + j(bow * 0.3) * (t > 0 && t < 1 ? 1 : 0)))
    tube(m, pts, [0, 0.25, 0.5, 0.75, 1].map((t) => r0 + (r1 - r0) * t), tint, { segs, uvM })
  }

  /** An ellipsoid at local c with radii rx, ry, rz. */
  function blob(m, F, c, rx, ry, rz, tint, { segs = 12, rows = 8, rough = 0, flat = true } = {}) {
    const base = m.count
    for (let k = 0; k <= rows; k++) {
      const phi = (k / rows) * Math.PI - Math.PI / 2
      for (let i = 0; i <= segs; i++) {
        const q = (i / segs) * TAU, w = 1 + (k === 0 || k === rows || i === segs ? 0 : j(rough))
        const d = [Math.cos(phi) * Math.cos(q), Math.sin(phi), Math.cos(phi) * Math.sin(q)]
        m.v(put(F, c[0] + d[0] * rx * w, c[1] + d[1] * ry * w, c[2] + d[2] * rz * w), norm(turn(F, d[0] / rx, d[1] / ry, d[2] / rz)), flat ? FLAT : [i / segs, k / rows], tint)
      }
    }
    for (let k = 0; k < rows; k++) for (let i = 0; i < segs; i++) {
      const a = base + k * (segs + 1) + i
      m.quad(a, a + 1, a + segs + 2, a + segs + 1)
    }
  }

  /** A flat disc of radius r facing `n` at `c`, textured once across (the floor's tree rings on a log's end) or tiled by `uvM`. */
  function disc(m, c, n, r, tint, { segs = 14, uvM = 0, mound = 0 } = {}) {
    const u = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(n, u)
    const uv = (x, y) => (uvM ? [x / uvM, y / uvM] : [0.5 + (0.45 * x) / r, 0.5 + (0.45 * y) / r])
    const mid = m.v(add(c, n, mound), n, uv(0, 0), tint), ring = []
    for (let i = 0; i <= segs; i++) {
      const q = (i / segs) * TAU, rr = r * (i === segs ? 1 : 1 + j(0.04)), x = Math.cos(q) * rr, y = Math.sin(q) * rr
      ring.push(m.v(add(add(c, u, x), v, y), n, uv(x, y), tint))
    }
    for (let i = 0; i < segs; i++) m.tri(mid, ring[i], ring[i + 1])
  }

  /** A leaf: a two-sided pointed quad from `at` along `dir`, `w` wide, facing `face`. */
  function leaf(m, at, dir, len, w, face, tint) {
    const side = norm(cross(dir, face)), n = norm(face)
    const tip2 = add(at, dir, len), mid = add(at, dir, len * 0.45)
    const l = add(mid, side, w), r = add(mid, side, -w)
    for (const s of [1, -1]) {
      const nn = [n[0] * s, n[1] * s, n[2] * s]
      const ids = [at, l, tip2, r].map((p) => m.v(p, nn, FLAT, tint))
      m.quad(...ids)
    }
  }

  return { j, crook, lathe, box, rings, tube, rod, limb, blob, disc, leaf }
}

/** A square block in `F` from lo to hi, one quad a face, uv by `uvOf(p, n)` in local metres. */
function slab(m, F, lo, hi, tint, uvOf) {
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const a = (ax + 1) % 3, b = (ax + 2) % 3, n = [0, 0, 0]
    n[ax] = s
    m.quad(...[[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, k]) => {
      const p = [0, 0, 0]
      p[ax] = s < 0 ? lo[ax] : hi[ax]; p[a] = i ? hi[a] : lo[a]; p[b] = k ? hi[b] : lo[b]
      return m.v(put(F, ...p), turn(F, ...n), uvOf(p, n), tint)
    }))
  }
}

const woodUV = (p, n) => (n[0] ? [p[2] / WOOD_M, p[1] / WOOD_M] : n[1] ? [p[0] / WOOD_M, p[2] / WOOD_M] : [p[0] / WOOD_M, p[1] / WOOD_M])
/** A hewn block in `F` from lo to hi, knocked `a` off square. */
const hewn = (m, K, F, lo, hi, tint, a = 0.008) => slab(m, K.crook(F, a), lo, hi, tint, woodUV)

/** A bed in frame F, its headboard at +z: `it` gives wid, len, top, posts, pillows and `coarse` (a quarter of the linen's facets), `col` its wood, mattress, blanket and linen. Castles draw theirs with it too. */
export function bedMesh(M, K, F, it, col) {
  const tint = col.wood, hw = it.wid / 2, hl = it.len / 2, T = it.top, fine = it.coarse ? { segs: 8, rows: 4 } : {}
  const post = it.posts ? 1.7 : 0.95
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) hewn(M.grain, K, F, [sx * hw - 0.045, 0, sz * hl - 0.045], [sx * hw + 0.045, sz > 0 ? post : 0.7, sz * hl + 0.045], tint, 0.004)
  for (const s of [-1, 1]) hewn(M.grain, K, F, [s * hw - 0.03, 0.2, -hl], [s * hw + 0.03, T - 0.12, hl], tint, 0.004)
  hewn(M.grain, K, F, [-hw, 0.2, hl - 0.04], [hw, 0.9, hl], tint, 0.004)
  hewn(M.grain, K, F, [-hw, 0.2, -hl], [hw, 0.62, -hl + 0.04], tint, 0.004)
  if (it.posts) for (const s of [-1, 1]) hewn(M.grain, K, F, [-hw - 0.03, 1.62, s * hl - 0.03], [hw + 0.03, 1.7, s * hl + 0.03], tint, 0.004)
  K.box(M.linen, F, 0, T - 0.08, 0, hw - 0.04, 0.08, hl - 0.05, col.mattress, { round: 0.5, uvM: 0.4, ...fine })
  K.box(M.linen, F, 0, T - 0.02, -0.18, hw - 0.01, 0.06, hl - 0.25, col.blanket, { round: 0.5, uvM: 0.4, ...fine })
  K.box(M.linen, F, 0, T + 0.035, hl - 0.48, hw - 0.01, 0.015, 0.1, col.linen, { round: 0.6, uvM: 0.4, ...fine })
  for (let p = 0; p < it.pillows; p++) {
    const x = it.pillows === 1 ? 0 : (p - 0.5) * (hw - 0.05)
    K.blob(M.linen, F, [x + K.j(0.02), T + 0.03, hl - 0.24], it.pillows === 1 ? hw - 0.12 : hw / 2 - 0.06, 0.06, 0.15, col.linen, { rough: 0.04, ...fine })
  }
}

export { Mesher, add, along, cross, dot, frame, hewn, kit, lerp3, norm, put, rot, slab, sp, sub, tip, turn, woodUV }
