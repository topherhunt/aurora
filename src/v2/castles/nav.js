// Where castle folk can walk (design/44-castles.md §Garrison): a grid of standing floors read from the interior's spans and, beside it,
// one of the court's and wall walks' from the exterior's, joined at the doors, and routes over it that a shut ward cuts. A point is [x, y, z, out]: interior
// metres where `out` is 0, castle-local ones outdoors where it is 1. Three-free, built in a worker (nav-worker.js).
import { CASTLE } from './layout.js'
import { exteriorSpans, inBox, interiorSpans, SPANS } from './solids.js'

const SH = CASTLE.storey * CASTLE.tall, { LO, HI } = SPANS
/** Cell size, headroom a floor needs, the most a step between cells may rise, the cells kept clear round a body where the way
 * is wide enough, the extra a route pays a metre on a floor without that room, how far a straight leg's floor may leave it, the metres
 * of outdoors past its outermost doors, and the lowest floor there: the castle's own, so nobody goes out at the gate. */
export const NAV = { cell: 0.25, head: 1.9, climb: 0.45, clear: 1, tight: 3, sag: 0.15, margin: 3, ground: -0.3 }
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]

/**
 * The floors folk may stand on in a castle, from its castleSolids `{ it, ex, portals }`: columns of a `cell` grid `nx` wide, the interior's rows
 * from (x0, z0) and then, from row `jc`, the outdoors' from (cx, cz); column c's floors `y[start[c]]` up to `y[start[c + 1]]`, `tight`
 * those without room round a body, `ward` the ward whose slab stands on each, or -1; `links` the doors by the floor either side.
 */
export function navGrid({ it, ex, portals }) {
  const G = NAV.cell
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (const a of it.airs) {
    if (a.k < 0) continue
    for (const [x, z] of a.rect ? [[a.rect[0], a.rect[1]], [a.rect[2], a.rect[3]]] : a.poly.P) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z) }
  }
  // Outdoors, the court and wall walks its doors give onto.
  const ox = portals.doors.map((d) => d.out[0]), oz = portals.doors.map((d) => d.out[2]), M = NAV.margin
  const cx = Math.min(...ox) - M, cz = Math.min(...oz) - M, cnx = Math.ceil((Math.max(...ox) + M - cx) / G) + 1, cnz = Math.ceil((Math.max(...oz) + M - cz) / G) + 1
  // An empty row keeps the outdoors' floors from the interior's.
  const inz = Math.ceil((z1 - z0) / G) + 1, jc = inz + 1, nx = Math.max(cnx, Math.ceil((x1 - x0) / G) + 1), nz = jc + cnz, start = new Int32Array(nx * nz + 1), ys = []
  const open = it.open, unlocked = it.unlocked
  it.open = -1; it.unlocked = false
  // Each read is solid outside the storeys either side of its ref, so reads two storeys apart hold every flight whole; one reads
  // what stands on the storey below its window as floor, so it keeps only floors above that storey's.
  const refs = []
  for (let r = 1; r - 1 < it.storeys; r += 2) refs.push(r)
  const col = []
  const floors = (n, low, sky) => {
    for (let s = 0; s < n; s++) {
      const f = HI[s]
      if (f >= low && (s + 1 === n ? sky : LO[s + 1] - f >= NAV.head) && !col.some((g) => Math.abs(g - f) < 0.05)) col.push(f)
    }
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    col.length = 0
    // Indoors the topmost span is the roof over it, which nobody stands on.
    if (j < inz) for (const r of refs) floors(interiorSpans(it, x0 + i * G, z0 + j * G, r * SH + 0.5), r === 1 ? -0.05 : (r - 1) * SH + 0.05, false)
    else if (j >= jc && i < cnx) floors(exteriorSpans(ex, cx + i * G, cz + (j - jc) * G), NAV.ground, true)
    col.sort((a, b) => a - b)
    start[j * nx + i + 1] = start[j * nx + i] + col.length
    for (const f of col) ys.push(f)
  }
  it.open = open; it.unlocked = unlocked
  const y = Float32Array.from(ys), N = y.length, ward = new Int8Array(N).fill(-1), tight = new Uint8Array(N)
  const grid = { x0, z0, nx, nz, jc, cx, cz, start, y, tight, ward, colOf: new Int32Array(N), links: new Map() }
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
    const j0 = Math.max(0, Math.floor((b.z - r - z0) / G)), j1 = Math.min(inz - 1, Math.ceil((b.z + r - z0) / G))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (!inBox(b, x0 + i * G, z0 + j * G)) continue
      for (let n = start[j * nx + i]; n < start[j * nx + i + 1]; n++) if (y[n] >= b.lo - 0.5 && y[n] <= b.hi) ward[n] = b.ward
    }
  })
  for (const { ward: w, int, ext, in: stoodIn, out: stoodOut } of portals.doors) {
    if (stoodOut[1] < NAV.ground) continue
    const a = navNode(grid, [...stoodIn, 0], -1), b = navNode(grid, [...stoodOut, 1], -1)
    if (a < 0 || b < 0) continue
    // To the door on one side and on from it on the other, with no ground between.
    const p = [int.x, y[a], int.z, 0], q = [ext.x, y[b], ext.z, 1], cost = flat(at(grid, a), p) + flat(q, at(grid, b))
    for (const [n, link] of [[a, { to: b, ward: w, cost, via: [p, q] }], [b, { to: a, ward: w, cost, via: [q, p] }]]) grid.links.set(n, [...(grid.links.get(n) ?? []), link])
  }
  return grid
}

/** The column [i, j] point (x, z) falls in, outdoors (`out` 1) or in. */
const cellOf = (g, x, z, out) => (out === 1 ? [Math.round((x - g.cx) / NAV.cell), g.jc + Math.round((z - g.cz) / NAV.cell)] : [Math.round((x - g.x0) / NAV.cell), Math.round((z - g.z0) / NAV.cell)])

/** The floor of column (i, j) nearest `f` and within `tol` of it, or -1. */
function floorNear(g, i, j, f, tol) {
  if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return -1
  const c = j * g.nx + i
  let best = -1, d = tol
  for (let n = g.start[c]; n < g.start[c + 1]; n++) { const e = Math.abs(g.y[n] - f); if (e <= d) { d = e; best = n } }
  return best
}

// Math.hypot and ** are not correctly rounded everywhere, and a route's ties must break alike in every player's browser.
const unbarred = (ward, mask) => ward < 0 || (mask & (1 << ward)) !== 0
const passable = (g, n, mask) => unbarred(g.ward[n], mask)

/** The standing floor folk at point [x, y, z, out] are on: the nearest passable one within a metre, one with room round it first;
 * or -1. */
export function navNode(g, [x, y, z, out], mask) {
  const [i0, j0] = cellOf(g, x, z, out), R = Math.ceil(1 / NAV.cell)
  let best = -1, bd = Infinity
  for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
    const n = floorNear(g, i0 + di, j0 + dj, y, 0.6)
    if (n < 0 || !passable(g, n, mask)) continue
    const d = di * di + dj * dj + (g.y[n] - y) * (g.y[n] - y) + g.tight[n] * 64
    if (d < bd) { bd = d; best = n }
  }
  return best
}

const at = (g, n) => {
  const c = g.colOf[n], i = c % g.nx, j = (c - i) / g.nx
  return j >= g.jc ? [g.cx + i * NAV.cell, g.y[n], g.cz + (j - g.jc) * NAV.cell, 1] : [g.x0 + i * NAV.cell, g.y[n], g.z0 + j * NAV.cell, 0]
}

/** Passable neighbours of node `n`, by callback (node, cost), through a door too; a diagonal only where one of its sides is passable. */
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
  const doors = g.links.get(n)
  if (doors !== undefined) for (const l of doors) if (unbarred(l.ward, mask) && passable(g, l.to, mask)) fn(l.to, l.cost)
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
/** The ways from node `a` to each of the nodes `goals` with the wards of `mask` open, each as points pulled straight where the floor
 * allows, with the two sides of each door it goes through; null for one with none. */
export function navRoutes(g, a, goals, mask) {
  const N = g.y.length
  // A node is pushed again each time its cost falls, up to once a neighbour; a stale entry is skipped as it pops.
  if (SCRATCH === null || SCRATCH.cost.length < N) SCRATCH = { cost: new Float32Array(N), from: new Int32Array(N), seen: new Uint32Array(N), done: new Uint32Array(N), stamp: 0, heap: new Int32Array(8 * N + 1), key: new Float32Array(8 * N + 1) }
  const S = SCRATCH, stamp = ++S.stamp, want = new Set(goals)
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
  push(a, 0)
  while (size > 0 && want.size > 0) {
    const n = pop()
    if (S.done[n] === stamp) continue
    S.done[n] = stamp
    want.delete(n)
    around(g, n, mask, (m, w) => {
      const c = S.cost[n] + w
      if (S.done[m] === stamp || (S.seen[m] === stamp && S.cost[m] <= c)) return
      S.seen[m] = stamp; S.cost[m] = c; S.from[m] = n
      push(m, c)
    })
  }
  return goals.map((b) => (S.done[b] === stamp ? straight(g, b, S.from, mask) : null))
}

/** The way `from` (each node's last) leads to node `b`, pulled straight. */
function straight(g, b, from, mask) {
  const chain = []
  for (let n = b; n >= 0; n = from[n]) chain.push(n)
  chain.reverse()
  // Pulled straight: from each kept point, on while the next one is in plain sight along roomy floor, so a squeeze keeps its path.
  const out = [at(g, chain[0])]
  for (let k = 0; k < chain.length - 1;) {
    let far = k + 1
    const door = outdoors(g, chain[k]) === outdoors(g, chain[far]) ? undefined : g.links.get(chain[k]).find((l) => l.to === chain[far] && unbarred(l.ward, mask))
    if (door !== undefined) { out.push(...door.via, at(g, chain[far])); k = far; continue }
    while (far + 1 < chain.length && sight(g, chain[k], chain[far + 1], mask)) far++
    out.push(at(g, chain[far]))
    k = far
  }
  return out
}

const outdoors = (g, n) => g.colOf[n] >= g.jc * g.nx

/** Whether roomy passable floor runs from node `a` straight to node `b`, never rising or falling more than a step between samples. */
function sight(g, a, b, mask) {
  if (outdoors(g, a) !== outdoors(g, b)) return false
  const [ax, ay, az, out] = at(g, a), [bx, by, bz] = at(g, b), L = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)), steps = Math.ceil(L / (NAV.cell / 2))
  let f = ay
  for (let s = 1; s <= steps; s++) {
    const x = ax + (bx - ax) * s / steps, z = az + (bz - az) * s / steps
    const n = floorNear(g, ...cellOf(g, x, z, out), f, NAV.climb)
    // A body is carried in a straight line between the kept points, so the floor under it must keep to that line.
    if (n < 0 || g.tight[n] === 1 || !passable(g, n, mask) || Math.abs(g.y[n] - (ay + (by - ay) * s / steps)) > NAV.sag) return false
    f = g.y[n]
  }
  return Math.abs(f - g.y[b]) < 0.05
}

/** Metres along the ground between points p and q of one side of the doors. */
export const flat = (p, q) => Math.sqrt((p[0] - q[0]) * (p[0] - q[0]) + (p[2] - q[2]) * (p[2] - q[2]))

/** What a household standing at points `at` ([[x, y, z, out]]) can walk to with the wards of `mask` open: `part` the floor each
 * stands on (navParts, -1 for none), `apart` and `joined` the same with every ward shut and every ward open, and `routes`
 * { 'i:j': the route from i to j } for i < j on one floor. */
export function householdWays(g, at, mask) {
  const label = (m) => { const L = navParts(g, m); return at.map((p) => { const n = navNode(g, p, m); return n < 0 ? -1 : L[n] }) }
  const nodes = at.map((p) => navNode(g, p, mask)), part = label(mask), apart = label(0), joined = label(-1), routes = {}
  for (let i = 0; i < at.length; i++) {
    const js = at.map((_, j) => j).filter((j) => j > i && part[i] >= 0 && part[i] === part[j])
    if (js.length === 0) continue
    navRoutes(g, nodes[i], js.map((j) => nodes[j]), mask).forEach((r, k) => {
      if (r === null) throw new Error(`householdWays: ${i} and ${js[k]} share a floor but no route`)
      routes[`${i}:${js[k]}`] = r
    })
  }
  return { mask, part, apart, joined, routes }
}
