// Where castle folk can walk indoors (design/44-castles.md §Garrison): a grid of standing floors read from the interior's spans, and
// routes over it that a shut ward cuts. Interior metres; three-free, built in a worker (nav-worker.js).
import { CASTLE } from './layout.js'
import { inBox, interiorSpans, SPANS } from './solids.js'

const SH = CASTLE.storey * CASTLE.tall, { LO, HI } = SPANS
/** Cell size, headroom a floor needs, the most a step between cells may rise, the cells kept clear round a body where the way
 * is wide enough, the extra a route pays a metre on a floor without that room, and how far a straight leg's floor may leave it. */
export const NAV = { cell: 0.25, head: 1.9, climb: 0.45, clear: 1, tight: 3, sag: 0.15 }
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]

/**
 * The floors of interior `it` (castleSolids) folk may stand on: columns of a `cell` grid from (x0, z0), column c's floors
 * `y[start[c]]` up to `y[start[c + 1]]`, `tight` those without room round a body, `ward` the ward whose slab stands on each, or -1.
 */
export function navGrid(it) {
  const G = NAV.cell
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const a of it.airs) {
    if (a.k < 0) continue
    for (const [x, z] of a.rect ? [[a.rect[0], a.rect[1]], [a.rect[2], a.rect[3]]] : a.poly.P) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z) }
  }
  const nx = Math.ceil((x1 - x0) / G) + 1, nz = Math.ceil((z1 - z0) / G) + 1, start = new Int32Array(nx * nz + 1), ys = []
  const open = it.open, unlocked = it.unlocked
  it.open = -1; it.unlocked = false
  // Each read is solid outside the storeys either side of its ref, so reads two storeys apart hold every flight whole; one reads
  // what stands on the storey below its window as floor, so it keeps only floors above that storey's.
  const refs = []
  for (let r = 1; r - 1 < it.storeys; r += 2) refs.push(r)
  const col = []
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * G, z = z0 + j * G
    col.length = 0
    for (const r of refs) {
      const n = interiorSpans(it, x, z, r * SH + 0.5), low = r === 1 ? -0.05 : (r - 1) * SH + 0.05
      for (let s = 0; s + 1 < n; s++) {
        const f = HI[s]
        if (f >= low && LO[s + 1] - f >= NAV.head && !col.some((g) => Math.abs(g - f) < 0.05)) col.push(f)
      }
    }
    col.sort((a, b) => a - b)
    start[j * nx + i + 1] = start[j * nx + i] + col.length
    for (const f of col) ys.push(f)
  }
  it.open = open; it.unlocked = unlocked
  const y = Float32Array.from(ys), N = y.length, ward = new Int8Array(N).fill(-1), tight = new Uint8Array(N)
  const grid = { x0, z0, nx, nz, start, y, tight, ward, colOf: new Int32Array(N) }
  for (let c = 0; c < nx * nz; c++) for (let n = start[c]; n < start[c + 1]; n++) grid.colOf[n] = c
  // Room round a body: every column within `clear` cells has a floor within a step of this one.
  for (let n = 0; n < N; n++) {
    const c = grid.colOf[n], i = c % nx, j = (c - i) / nx
    let room = true
    for (let dj = -NAV.clear; dj <= NAV.clear && room; dj++) for (let di = -NAV.clear; di <= NAV.clear && room; di++) room = floorNear(grid, i + di, j + dj, y[n], NAV.climb * Math.max(1, Math.abs(di), Math.abs(dj))) >= 0
    tight[n] = room ? 0 : 1
  }
  it.boxes.forEach((b) => {
    if (!(b.ward >= 0)) return
    const r = Math.sqrt(b.hu * b.hu + b.hv * b.hv), i0 = Math.max(0, Math.floor((b.x - r - x0) / G)), i1 = Math.min(nx - 1, Math.ceil((b.x + r - x0) / G))
    const j0 = Math.max(0, Math.floor((b.z - r - z0) / G)), j1 = Math.min(nz - 1, Math.ceil((b.z + r - z0) / G))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (!inBox(b, x0 + i * G, z0 + j * G)) continue
      for (let n = start[j * nx + i]; n < start[j * nx + i + 1]; n++) if (y[n] >= b.lo - 0.5 && y[n] <= b.hi) ward[n] = b.ward
    }
  })
  return grid
}

/** The floor of column (i, j) nearest `f` and within `tol` of it, or -1. */
function floorNear(g, i, j, f, tol) {
  if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return -1
  const c = j * g.nx + i
  let best = -1, d = tol
  for (let n = g.start[c]; n < g.start[c + 1]; n++) { const e = Math.abs(g.y[n] - f); if (e <= d) { d = e; best = n } }
  return best
}

// Math.hypot and ** are not correctly rounded everywhere, and a route's ties must break alike in every player's browser.
const passable = (g, n, mask) => g.ward[n] < 0 || (mask & (1 << g.ward[n])) !== 0

/** The standing floor folk at interior (x, y, z) are on: the nearest passable one within a metre, one with room round it first;
 * or -1. */
export function navNode(g, x, y, z, mask) {
  const i0 = Math.round((x - g.x0) / NAV.cell), j0 = Math.round((z - g.z0) / NAV.cell), R = Math.ceil(1 / NAV.cell)
  let best = -1, bd = Infinity
  for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
    const n = floorNear(g, i0 + di, j0 + dj, y, 0.6)
    if (n < 0 || !passable(g, n, mask)) continue
    const d = di * di + dj * dj + (g.y[n] - y) * (g.y[n] - y) + g.tight[n] * 64
    if (d < bd) { bd = d; best = n }
  }
  return best
}

const at = (g, n) => { const c = g.colOf[n], i = c % g.nx; return [g.x0 + i * NAV.cell, g.y[n], g.z0 + (c - i) / g.nx * NAV.cell] }

/** Passable neighbours of node `n`, by callback (node, cost); a diagonal only where one of its sides is passable. */
function around(g, n, mask, fn) {
  const c = g.colOf[n], i = c % g.nx, j = (c - i) / g.nx, f = g.y[n]
  for (let d = 0; d < 8; d++) {
    const [di, dj] = D8[d], m = floorNear(g, i + di, j + dj, f, NAV.climb)
    if (m < 0 || !passable(g, m, mask)) continue
    if (d >= 4) {
      const p = floorNear(g, i + di, j, f, NAV.climb), q = floorNear(g, i, j + dj, f, NAV.climb)
      if (!(p >= 0 && passable(g, p, mask)) && !(q >= 0 && passable(g, q, mask))) continue
    }
    fn(m, (d >= 4 ? Math.SQRT2 : 1) * NAV.cell * (1 + g.tight[m] * NAV.tight) + Math.abs(g.y[m] - f))
  }
}

/** Which of the floors joined under `mask` each node is on: a label a node, -1 where its ward is shut. Routes run only within one. */
export function navParts(g, mask) {
  const N = g.y.length, L = new Int32Array(N).fill(-1), q = []
  let k = 0
  for (let s = 0; s < N; s++) {
    if (L[s] >= 0 || !passable(g, s, mask)) continue
    L[s] = k; q.push(s)
    while (q.length) around(g, q.pop(), mask, (m) => { if (L[m] < 0) { L[m] = k; q.push(m) } })
    k++
  }
  return L
}

let SCRATCH = null
/** The way from node `a` to node `b` with the wards of `mask` open, as interior points [[x, y, z]] pulled straight where the floor
 * allows; null if there is none. */
export function navRoute(g, a, b, mask) {
  const N = g.y.length
  // A node is pushed again each time its cost falls, up to once a neighbour; a stale entry is skipped as it pops.
  if (SCRATCH === null || SCRATCH.cost.length < N) SCRATCH = { cost: new Float32Array(N), from: new Int32Array(N), seen: new Uint32Array(N), done: new Uint32Array(N), stamp: 0, heap: new Int32Array(8 * N + 1), key: new Float32Array(8 * N + 1) }
  const S = SCRATCH, stamp = ++S.stamp, [bx, , bz] = at(g, b)
  const h = (n) => { const c = g.colOf[n], i = c % g.nx; const dx = g.x0 + i * NAV.cell - bx, dz = g.z0 + (c - i) / g.nx * NAV.cell - bz; return Math.sqrt(dx * dx + dz * dz) }
  let size = 0
  const push = (n, k) => {
    let p = size++
    while (p > 0) { const q = (p - 1) >> 1; if (S.key[q] <= k) break; S.heap[p] = S.heap[q]; S.key[p] = S.key[q]; p = q }
    S.heap[p] = n; S.key[p] = k
  }
  const pop = () => {
    const top = S.heap[0], n = S.heap[--size], k = S.key[size]
    let p = 0
    for (;;) {
      let q = 2 * p + 1
      if (q >= size) break
      if (q + 1 < size && S.key[q + 1] < S.key[q]) q++
      if (S.key[q] >= k) break
      S.heap[p] = S.heap[q]; S.key[p] = S.key[q]; p = q
    }
    S.heap[p] = n; S.key[p] = k
    return top
  }
  S.seen[a] = stamp; S.cost[a] = 0; S.from[a] = -1
  push(a, h(a))
  while (size > 0) {
    const n = pop()
    if (n === b) break
    if (S.done[n] === stamp) continue
    S.done[n] = stamp
    around(g, n, mask, (m, w) => {
      const c = S.cost[n] + w
      if (S.done[m] === stamp || (S.seen[m] === stamp && S.cost[m] <= c)) return
      S.seen[m] = stamp; S.cost[m] = c; S.from[m] = n
      push(m, c + h(m))
    })
  }
  if (S.seen[b] !== stamp) return null
  const chain = []
  for (let n = b; n >= 0; n = S.from[n]) chain.push(n)
  chain.reverse()
  // Pulled straight: from each kept point, on while the next one is in plain sight along roomy floor, so a squeeze keeps its path.
  const out = [at(g, chain[0])]
  for (let k = 0; k < chain.length - 1;) {
    let far = k + 1
    while (far + 1 < chain.length && sight(g, chain[k], chain[far + 1], mask)) far++
    out.push(at(g, chain[far]))
    k = far
  }
  return out
}

/** Whether roomy passable floor runs from node `a` straight to node `b`, never rising or falling more than a step between samples. */
function sight(g, a, b, mask) {
  const [ax, ay, az] = at(g, a), [bx, by, bz] = at(g, b), L = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)), steps = Math.ceil(L / (NAV.cell / 2))
  let f = ay
  for (let s = 1; s <= steps; s++) {
    const x = ax + (bx - ax) * s / steps, z = az + (bz - az) * s / steps
    const n = floorNear(g, Math.round((x - g.x0) / NAV.cell), Math.round((z - g.z0) / NAV.cell), f, NAV.climb)
    // A body is carried in a straight line between the kept points, so the floor under it must keep to that line.
    if (n < 0 || g.tight[n] === 1 || !passable(g, n, mask) || Math.abs(g.y[n] - (ay + (by - ay) * s / steps)) > NAV.sag) return false
    f = g.y[n]
  }
  return Math.abs(f - g.y[b]) < 0.05
}

/** Length of route `pts` in metres along the ground. */
export const routeLength = (pts) => pts.reduce((s, p, i) => (i ? s + flat(p, pts[i - 1]) : 0), 0)
/** Metres along the ground between points p and q. */
export const flat = (p, q) => Math.sqrt((p[0] - q[0]) * (p[0] - q[0]) + (p[2] - q[2]) * (p[2] - q[2]))

/** What a household standing at interior points `at` ([[x, y, z]]) can walk to with the wards of `mask` open: `part` the floor each
 * stands on (navParts, -1 for none), `apart` and `joined` the same with every ward shut and every ward open, and `routes`
 * { 'i:j': navRoute from i to j } for i < j on one floor. */
export function householdWays(g, at, mask) {
  const label = (m) => { const L = navParts(g, m); return at.map(([x, y, z]) => { const n = navNode(g, x, y, z, m); return n < 0 ? -1 : L[n] }) }
  const nodes = at.map(([x, y, z]) => navNode(g, x, y, z, mask)), part = label(mask), apart = label(0), joined = label(-1), routes = {}
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
    if (part[i] < 0 || part[i] !== part[j]) continue
    const r = navRoute(g, nodes[i], nodes[j], mask)
    if (r === null) throw new Error(`householdWays: ${i} and ${j} share a floor but no route`)
    routes[`${i}:${j}`] = r
  }
  return { mask, part, apart, joined, routes }
}
