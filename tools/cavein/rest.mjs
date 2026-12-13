// The cave-in pile's physics: tools/cavein/settle.mjs bakes the pile with it and scripts/check-cavein.mjs proves the bake with it (design/39-caves.md §3).
// Each stone is the convex hull of its finest mesh, posed by its centre of mass `c` and a row-major rotation `R`, in a passage `wide` metres wall to wall over a floor at y = 0, open along z. Settling is quasi-static: a stone takes any small slide, tip or roll that lowers its centre by more than MU times as far as the centre travels across, until none does.
import THREE from '../../src/three-instance.js'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'
import { buildRock } from '../../src/props/rock.js'
import { CAVEIN_SHAPES } from '../../src/v2/render/cavein-shapes.js'

export const HULL_DETAIL = 3
// Sliding friction: an angle of repose of about 31 degrees.
export const MU = 0.6
// The depth, of the smaller stone's size, one stone may sit inside another or the floor or a wall while settling; the gate allows twice it.
export const TOL = 0.05

/** Shape `shape` at `size` metres across (its measured width), as a hull about its centre of mass. */
export function solid(shape, size) {
  const g = buildRock({ ...CAVEIN_SHAPES[shape], detail: HULL_DETAIL })
  const k = size / g.userData.rock.measured.width
  const pos = g.getAttribute('position'), seen = new Set(), pts = []
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3(pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k)
    const key = `${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)}`
    if (!seen.has(key)) { seen.add(key); pts.push(v) }
  }
  g.dispose()
  const hull = new ConvexHull().setFromPoints(pts)
  const loops = hull.faces.map((f) => { const l = []; let e = f.edge; do { l.push(e.head().point); e = e.next } while (e !== f.edge); return l })
  // The centre of mass: the hull cut into tetrahedra from its mean vertex.
  const o = new THREE.Vector3()
  for (const v of hull.vertices) o.add(v.point)
  o.divideScalar(hull.vertices.length)
  const com = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3()
  let vol = 0
  for (const l of loops) {
    for (let i = 1; i + 1 < l.length; i++) {
      a.subVectors(l[i], l[0]); b.subVectors(l[i + 1], l[0])
      const v = t.crossVectors(a, b).dot(l[0].clone().sub(o)) / 6
      vol += v
      com.addScaledVector(o.clone().add(l[0]).add(l[i]).add(l[i + 1]), v / 4)
    }
  }
  com.divideScalar(vol)
  // The points tested against other stones: the hull's vertices, its faces' centres and its edges' midpoints.
  const probe = [...hull.vertices.map((v) => v.point)]
  for (const l of loops) {
    probe.push(l.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(l.length))
    for (let i = 0; i < l.length; i++) probe.push(l[i].clone().add(l[(i + 1) % l.length]).multiplyScalar(0.5))
  }
  const local = new Float64Array(probe.length * 3)
  let rad = 0
  probe.forEach((p, i) => { local[3 * i] = p.x - com.x; local[3 * i + 1] = p.y - com.y; local[3 * i + 2] = p.z - com.z; rad = Math.max(rad, p.distanceTo(com)) })
  const planes = new Float64Array(hull.faces.length * 4)
  hull.faces.forEach((f, i) => { planes[4 * i] = f.normal.x; planes[4 * i + 1] = f.normal.y; planes[4 * i + 2] = f.normal.z; planes[4 * i + 3] = f.constant - f.normal.dot(com) })
  return { shape, size, k, com: [com.x, com.y, com.z], local, planes, rad, n: probe.length }
}

// A placed stone: its solid, pose and its probe points in the world.
export function place(solid, c, R) {
  const w = new Float64Array(solid.n * 3)
  toWorld(solid, c, R, w)
  return { solid, c: c.slice(), R: R.slice(), w }
}

function toWorld(s, c, R, out) {
  const l = s.local
  for (let i = 0; i < s.n; i++) {
    const x = l[3 * i], y = l[3 * i + 1], z = l[3 * i + 2]
    out[3 * i] = R[0] * x + R[1] * y + R[2] * z + c[0]
    out[3 * i + 1] = R[3] * x + R[4] * y + R[5] * z + c[1]
    out[3 * i + 2] = R[6] * x + R[7] * y + R[8] * z + c[2]
  }
}

// The greatest signed distance from world point (x, y, z) to the planes of `s` posed at (c, R): negative inside, its depth.
function signed(s, c, R, x, y, z, stopAbove) {
  const dx = x - c[0], dy = y - c[1], dz = z - c[2]
  const lx = R[0] * dx + R[3] * dy + R[6] * dz, ly = R[1] * dx + R[4] * dy + R[7] * dz, lz = R[2] * dx + R[5] * dy + R[8] * dz
  const p = s.planes
  let d = -Infinity
  for (let j = 0; j < p.length; j += 4) {
    const v = p[j] * lx + p[j + 1] * ly + p[j + 2] * lz - p[j + 3]
    if (v > d) { d = v; if (d >= stopAbove) return d }
  }
  return d
}

/** Where the line through world point o along unit direction d passes through placed stone `b`: [t0, t1] along it, or null if it misses. */
export function chord(b, o, d) {
  const R = b.R, dx = o[0] - b.c[0], dy = o[1] - b.c[1], dz = o[2] - b.c[2]
  const lo = [R[0] * dx + R[3] * dy + R[6] * dz, R[1] * dx + R[4] * dy + R[7] * dz, R[2] * dx + R[5] * dy + R[8] * dz]
  const ld = [R[0] * d[0] + R[3] * d[1] + R[6] * d[2], R[1] * d[0] + R[4] * d[1] + R[7] * d[2], R[2] * d[0] + R[5] * d[1] + R[8] * d[2]]
  const p = b.solid.planes
  let t0 = -Infinity, t1 = Infinity
  for (let k = 0; k < p.length; k += 4) {
    const a = p[k] * lo[0] + p[k + 1] * lo[1] + p[k + 2] * lo[2] - p[k + 3], v = p[k] * ld[0] + p[k + 1] * ld[1] + p[k + 2] * ld[2]
    if (Math.abs(v) < 1e-12) { if (a > 0) return null; continue }
    if (v > 0) t1 = Math.min(t1, -a / v); else t0 = Math.max(t0, -a / v)
    if (t0 > t1) return null
  }
  return [t0, t1]
}

/** How deep `a` (posed c, R, world points w) and placed stone `b` sit in each other, the deeper way. */
export function depth(a, c, R, w, b) {
  if (Math.hypot(c[0] - b.c[0], c[1] - b.c[1], c[2] - b.c[2]) > a.rad + b.solid.rad) return -Infinity
  let deep = -Infinity
  for (let i = 0; i < a.n; i++) deep = Math.max(deep, -signed(b.solid, b.c, b.R, w[3 * i], w[3 * i + 1], w[3 * i + 2], Infinity))
  for (let i = 0; i < b.solid.n; i++) deep = Math.max(deep, -signed(a, c, R, b.w[3 * i], b.w[3 * i + 1], b.w[3 * i + 2], Infinity))
  return deep
}

/** How deep the points `w` of a stone sit in the floor or a wall. */
export function bedDepth(w, wide) {
  let deep = -Infinity
  for (let i = 0; i < w.length; i += 3) deep = Math.max(deep, -w[i + 1], Math.abs(w[i]) - wide / 2)
  return deep
}

function clear(world, s, c, R, w, tol) {
  toWorld(s, c, R, w)
  const lim = tol * s.size
  for (let i = 0; i < w.length; i += 3) if (w[i + 1] < -lim || Math.abs(w[i]) - world.wide / 2 > lim) return false
  for (const b of world.placed) {
    if (Math.hypot(c[0] - b.c[0], c[1] - b.c[1], c[2] - b.c[2]) > s.rad + b.solid.rad) continue
    const deep = tol * Math.min(s.size, b.solid.size), br = b.solid.rad
    for (let i = 0; i < s.n; i++) {
      const x = w[3 * i], y = w[3 * i + 1], z = w[3 * i + 2]
      if ((x - b.c[0]) ** 2 + (y - b.c[1]) ** 2 + (z - b.c[2]) ** 2 > br * br) continue
      if (signed(b.solid, b.c, b.R, x, y, z, -deep) < -deep) return false
    }
    for (let i = 0; i < b.solid.n; i++) {
      const x = b.w[3 * i], y = b.w[3 * i + 1], z = b.w[3 * i + 2]
      if ((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2 > s.rad * s.rad) continue
      if (signed(s, c, R, x, y, z, -deep) < -deep) return false
    }
  }
  return true
}

// From a clear pose, the lowest centre height it falls to straight down; from a blocked one, the least it must rise to be clear, or null past `lift`.
function fall(world, s, c, R, w, tol, lift) {
  const step = Math.min(0.04, 0.05 * s.size), y0 = c[1]
  let lo, hi
  if (clear(world, s, c, R, w, tol)) {
    hi = y0
    for (;;) { c[1] = hi - step; if (!clear(world, s, c, R, w, tol)) break; hi = c[1] }
    lo = hi - step
  } else {
    lo = y0
    for (;;) { if (lo + step - y0 > lift) { c[1] = y0; return null } c[1] = lo + step; if (clear(world, s, c, R, w, tol)) break; lo = c[1] }
    hi = lo + step
  }
  for (let k = 0; k < 12; k++) { c[1] = (lo + hi) / 2; if (clear(world, s, c, R, w, tol)) hi = c[1]; else lo = c[1] }
  c[1] = hi
  return hi
}

export function gauss(rand) { return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()) }

/** A uniformly random rotation. */
export function randomR(rand) {
  const u1 = rand(), u2 = rand() * 2 * Math.PI, u3 = rand() * 2 * Math.PI
  const a = Math.sqrt(1 - u1), b = Math.sqrt(u1)
  return fromQ([a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3)])
}

export function fromQ([x, y, z, w]) {
  return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]
}

export function toQ(R) {
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, 0, 0, 0, 1))
  return [q.x, q.y, q.z, q.w]
}

function turn(R, ax, ay, az, t) {
  const n = Math.hypot(ax, ay, az), s = Math.sin(t / 2) / n
  const q = [ax * s, ay * s, az * s, Math.cos(t / 2)]
  const D = fromQ(q), out = new Array(9)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out[3 * i + j] = D[3 * i] * R[j] + D[3 * i + 1] * R[3 + j] + D[3 * i + 2] * R[6 + j]
  return out
}

// One trial move at scale (st metres, sr radians): a slide, a tip about the centre, a roll, or a slide and tip at once.
function trial(rand, s, c, R, st, sr) {
  const kind = Math.floor(rand() * 4)
  let dx = 0, dz = 0, R2 = R
  if (kind === 0 || kind === 3) { dx = gauss(rand) * st; dz = gauss(rand) * st }
  if (kind === 1 || kind === 3) R2 = turn(R, gauss(rand), gauss(rand), gauss(rand), gauss(rand) * sr)
  if (kind === 2) {
    const a = rand() * 2 * Math.PI, t = gauss(rand) * sr, ax = Math.cos(a), az = Math.sin(a)
    R2 = turn(R, ax, 0, az, t)
    dx = -az * t * 0.6 * s.rad; dz = ax * t * 0.6 * s.rad
  }
  return { c: [c[0] + dx, c[1], c[2] + dz], R: R2, across: Math.hypot(dx, dz) }
}

// Tries the move; returns its centre height if friction lets the stone take it, else null.
function takes(world, s, y0, w, m, margin) {
  const y = fall(world, s, m.c, m.R, w, TOL, 0.3 * s.size)
  return y !== null && y < y0 - MU * m.across - margin * s.size ? y : null
}

/** Drops solid `s` at (x, z) turned R from above everything placed in `world` ({ wide, placed }), and settles it; returns its pose { c, R }, or null if it cannot start clear of the walls. */
export function drop(world, s, x, z, R, rand) {
  const w = new Float64Array(s.n * 3)
  const top = world.placed.reduce((m, b) => Math.max(m, b.c[1] + b.solid.rad), 0)
  let c = [x, top + s.rad + 0.05, z]
  if (!clear(world, s, c, R, w, TOL)) return null
  fall(world, s, c, R, w, TOL, 0)
  return roll(world, s, c, R, w, rand)
}

// The least drop, of a stone's size, the bake takes as a move; the gate's probe counts only one ten times this.
export const SETTLED = 1e-4

/** From a resting pose, settles on until no trial move at any scale lowers it, and the gate's probe (`slips`) finds none from its pose as baked (`snap`); returns that pose. */
export function roll(world, s, c, R, w, rand) {
  for (;;) {
    let st = 0.12 * s.size, sr = 0.35, fails = 0
    for (let it = 0; it < 20000 && st > 0.003 * s.size; it++) {
      const m = trial(rand, s, c, R, st, sr)
      if (takes(world, s, c[1], w, m, SETTLED) === null) { if (++fails >= 40) { st /= 2; sr /= 2; fails = 0 } continue }
      c = m.c; R = fromQ(toQ(m.R)); fails = 0
    }
    const baked = snap(s, c, R)
    ;({ c, R } = baked)
    const slip = slips(world, s, c, R, SETTLED)
    if (slip === null) return baked
    c = slip.c; R = fromQ(toQ(slip.R))
  }
}

// The gate's probe: PROBES fixed-seed trial moves at a small scale; the first one friction lets the stone take, as its pose, or null.
const PROBES = 400
export function slips(world, s, c, R, margin) {
  const w = new Float64Array(s.n * 3)
  let seed = 0x5117
  const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  for (let i = 0; i < PROBES; i++) {
    const m = trial(rand, s, c, R, (i % 2 ? 0.02 : 0.005) * s.size, i % 2 ? 0.06 : 0.015)
    if (takes(world, s, c[1], w, m, margin) !== null) return m
  }
  return null
}

/** A pose as baked: its mesh origin p to 0.1 mm and its quaternion q to 1e-6, with the { c, R } they give back. */
export function snap(s, c, R) {
  const o = s.com, p = [0, 1, 2].map((i) => Math.round((c[i] - (R[3 * i] * o[0] + R[3 * i + 1] * o[1] + R[3 * i + 2] * o[2])) * 1e4) / 1e4)
  return { ...unsnap(s, p, toQ(R).map((v) => Math.round(v * 1e6) / 1e6)) }
}

/** The pose { c, R, p, q } of solid `s` with its mesh origin at p, turned by quaternion q. */
export function unsnap(s, p, q) {
  const n = Math.hypot(...q), R = fromQ(q.map((v) => v / n)), o = s.com
  return { c: [0, 1, 2].map((i) => p[i] + R[3 * i] * o[0] + R[3 * i + 1] * o[1] + R[3 * i + 2] * o[2]), R, p, q }
}

/** The lowest point at which placed stone `a` touches placed stone `b` (within eps metres), or Infinity. */
export function lowestTouch(a, b, eps) {
  let low = Infinity
  for (let i = 0; i < a.solid.n; i++) if (signed(b.solid, b.c, b.R, a.w[3 * i], a.w[3 * i + 1], a.w[3 * i + 2], Infinity) < eps) low = Math.min(low, a.w[3 * i + 1])
  for (let i = 0; i < b.solid.n; i++) if (signed(a.solid, a.c, a.R, b.w[3 * i], b.w[3 * i + 1], b.w[3 * i + 2], Infinity) < eps) low = Math.min(low, b.w[3 * i + 1])
  return low
}
