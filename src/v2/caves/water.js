// Where each pool's, sump's and river's water actually lies (design/39-caves.md §5): the floor under its planned level flooded from the body's deepest point, and the shoreline as a grid the renderer and the walk both read.

// The flood grid pitch, 0.5 m; a lake of more than BIG_LAKE_M radius floods at twice that, since its shoreline is a smaller share of its cells and the flood costs its area.
const BASE = 0.5
const BIG_LAKE_M = 24
// A body's home: its node's and lobes' ellipses times HOME, and its passages and nooks widened by PAD over their floor's cove, or for a sump its line widened by SUMP_HOME and its ends' ellipses. Floor under the planned level that the flood reaches outside it is a way out (another passage, or her own past its neighbour), so the water settles GAP under the lowest such sill and never meets the home's edge in the air.
const HOME = 1.4
const SUMP_HOME = 2
const PAD = 1
const GAP = 0.15
// A room's water this shallow at its deepest, once settled, is no pool.
const SHALLOW = 0.3
// The water plane runs on to where the floor is TUCK over it, so its edge is under the shore's rock, not short of it.
const TUCK = 0.04
// Neighbouring columns are one shore only if both are air LIP over the higher floor: over a drop the water spills, under rock it is another passage.
const LIP = 0.1
const DEEP = 14

/**
 * Settles every pool and sump in `graph.pools` against the field: sets `shore` = { x0, z0, nx, nz, cell, s, floor }, s per grid corner being the floor's rise over level + TUCK: negative where the water reaches, the true rise on its shore, 0 in a wall, so the plane runs exactly into a wall corner. A pool a sump's water already covers takes the sump's level and shore null, so the two planes don't fight. Pure in the seed, so the worker and main thread settle the same water.
 */
export function settleWaters(graph, field) {
  for (const i of graph.rivers) graph.edges[i].stream = stream(graph.edges[i], field)
  graph.pools = graph.pools.filter((p) => settle(p, graph, field))
  for (const sump of graph.pools) {
    if (sump.edge === undefined) continue
    for (const p of graph.pools) {
      if (p.node === undefined || p.shore === null) continue
      const n = graph.nodes[p.node]
      if (!wetAt(sump.shore, n.x, n.z)) continue
      p.level = sump.level
      p.shore = null
    }
  }
}

// False for a pool that holds no water: a hollow or dish its cavern's shape octaves swallowed, or one too shallow once settled.
function settle(p, graph, field) {
  const homes = []
  // A drowned passage's wet stretch runs under the cavern's dry rim, so its floor is read from under the surface, not over it.
  const under = []
  let seed
  if (p.node !== undefined) {
    const n = graph.nodes[p.node]
    homes.push(ellipse(n, HOME))
    for (const i of p.drowned) under.push(line(graph.edges[i].pts.filter((q) => q.y < p.level), 0))
    homes.push(...under)
    const mine = graph.edges.filter((e) => (e.a === p.node || e.b === p.node) && e.kind !== 'drowned').map((e) => e.i)
    for (const i of mine) homes.push(line(graph.edges[i].pts, PAD))
    for (const l of graph.lobes) if (l.node === p.node) homes.push(ellipse(l, HOME))
    for (const o of graph.nooks) if (o.node === p.node || mine.includes(o.edge)) homes.push(line(o.pts, PAD))
    seed = [p.x, p.z]
  } else {
    const e = graph.edges[p.edge]
    homes.push(ellipse(graph.nodes[e.a], HOME), ellipse(graph.nodes[e.b], HOME), line(e.pts, SUMP_HOME))
    const dip = e.pts.reduce((a, b) => (b.y < a.y ? b : a))
    seed = [dip.x, dip.z]
  }
  const refAt = (x, z) => (under.some((h) => h.has(x, z)) ? p.level - 0.3 : p.level + 0.3)
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const h of homes) { x0 = Math.min(x0, h.x0); x1 = Math.max(x1, h.x1); z0 = Math.min(z0, h.z0); z1 = Math.max(z1, h.z1) }
  const CELL = p.r > BIG_LAKE_M ? 2 * BASE : BASE
  x0 -= CELL; z0 -= CELL
  const nx = Math.ceil((x1 - x0) / CELL) + 2, nz = Math.ceil((z1 - z0) / CELL) + 2
  const floor = new Float32Array(nx * nz).fill(NaN)
  const key = new Float32Array(nx * nz).fill(Infinity)
  const done = new Uint8Array(nx * nz)
  const floorOf = (c) => {
    if (!Number.isNaN(floor[c])) return floor[c]
    const x = x0 + (c % nx) * CELL, z = z0 + Math.floor(c / nx) * CELL
    floor[c] = floorUnder(field, x, z, refAt(x, z))
    return floor[c]
  }
  const home = (c) => {
    const x = x0 + (c % nx) * CELL, z = z0 + Math.floor(c / nx) * CELL
    return homes.some((h) => h.has(x, z))
  }

  // Priority flood: each corner's key is the lowest water that reaches it from the seed, the highest floor on its best path.
  const heap = new Heap()
  let s0 = Math.round((seed[1] - z0) / CELL) * nx + Math.round((seed[0] - x0) / CELL)
  // Judged at the seed's cell, not the seed: off the grid by up to a quarter metre, a hollow's seed can sit in a sliver of air its cell does not.
  if (p.node !== undefined && graph.nodes[p.node].great && !(floorOf(s0) < p.level - 0.2)) return false
  if (p.node !== undefined && !(floorOf(s0) < p.level)) {
    // A big cavern's shape octaves can stand a pillar on its dish's middle: the lowest floor of the dish with air at the surface instead.
    let low = p.level
    for (let c = 0; c < floor.length; c++) {
      const x = x0 + (c % nx) * CELL, z = z0 + Math.floor(c / nx) * CELL
      if (Math.hypot(x - p.x, z - p.z) <= p.r && field.at(x, p.level - 0.1, z) <= 0 && floorOf(c) < low) { low = floorOf(c); s0 = c }
    }
    if (low === p.level) return false
  }
  if (!(floorOf(s0) < p.level)) throw new Error(`settleWaters: sump ${p.edge} has no floor under its level at its deepest point`)
  key[s0] = floorOf(s0)
  heap.push(key[s0], s0)
  while (heap.size > 0) {
    const c = heap.pop()
    if (done[c]) continue
    if (key[c] >= p.level) break
    done[c] = 1
    if (!home(c)) { p.level = key[c] - GAP; break }
    const i = c % nx, k = Math.floor(c / nx)
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = k + dk
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue
      const d = b * nx + a
      if (done[d]) continue
      const f = floorOf(d)
      if (!(f < Infinity) || !open(field, x0 + a * CELL, z0 + b * CELL, x0 + i * CELL, z0 + k * CELL, Math.max(f, floor[c]) + LIP)) continue
      const kd = Math.max(key[c], f)
      if (kd < key[d]) { key[d] = kd; heap.push(kd, d) }
    }
  }
  const level = p.level
  if (level - key[s0] < SHALLOW) {
    if (p.node !== undefined) return false
    throw new Error(`settleWaters: sump ${p.edge} pours away above its dip`)
  }

  const s = new Float32Array(nx * nz)
  for (let c = 0; c < s.length; c++) {
    if (key[c] < level) s[c] = floor[c] - level - TUCK
    else if (Number.isNaN(floor[c])) s[c] = 1
    else if (floor[c] === Infinity) s[c] = 0
    else s[c] = Math.max(floor[c] - level - TUCK, 0)
  }
  // Refined over the wet corners' box and CROP round it, not the whole home: that runs the length of every passage off the pool, mostly dry rock, and two 0.25 m grids over it held up to 460 MB a system (per thread). Its corner is even, so shoreMesh's SHORE_STRIDE lattice keeps its phase.
  let i0 = nx, i1 = -1, k0 = nz, k1 = -1
  for (let c = 0; c < s.length; c++) {
    if (!(s[c] < 0)) continue
    const i = c % nx, k = (c - i) / nx
    i0 = Math.min(i0, i); i1 = Math.max(i1, i); k0 = Math.min(k0, k); k1 = Math.max(k1, k)
  }
  i0 = Math.max(0, i0 - CROP) & ~1; k0 = Math.max(0, k0 - CROP) & ~1
  i1 = Math.min(nx - 1, i1 + CROP); k1 = Math.min(nz - 1, k1 + CROP)
  const cx = i1 - i0 + 1, cz = k1 - k0 + 1, cs = new Float32Array(cx * cz), cf = new Float32Array(cx * cz)
  for (let k = 0; k < cz; k++) {
    const from = (k0 + k) * nx + i0
    cs.set(s.subarray(from, from + cx), k * cx)
    cf.set(floor.subarray(from, from + cx), k * cx)
  }
  p.shore = refine({ x0: x0 + i0 * CELL, z0: z0 + k0 * CELL, nx: cx, nz: cz, cell: CELL, s: cs, floor: cf }, field, level, refAt)
  return true
}
// Flood cells kept dry round the wet ones: past a refined cell's corners and a whole SHORE_STRIDE mesh cell.
const CROP = 3

// The shore at half the flood's cell: interpolated inside the water and on dry ground, sampled afresh only in the cells the shoreline crosses, where a dip between two corners would leave the plane's edge in the air.
function refine(sh, field, level, refAt) {
  const NX = 2 * sh.nx - 1, NZ = 2 * sh.nz - 1, cell = sh.cell / 2
  const s = new Float32Array(NX * NZ), floor = new Float32Array(NX * NZ)
  const corners = [0, 0, 0, 0]
  for (let K = 0; K < NZ; K++) {
    for (let I = 0; I < NX; I++) {
      const C = K * NX + I
      const c0 = (K >> 1) * sh.nx + (I >> 1), di = I & 1, dk = (K & 1) * sh.nx
      corners[0] = c0; corners[1] = c0 + di; corners[2] = c0 + dk; corners[3] = c0 + dk + di
      let wet = 0, sum = 0, fsum = 0
      for (const c of corners) { if (sh.s[c] < 0) wet++; sum += sh.s[c]; fsum += sh.floor[c] }
      if (wet === 0 || wet === 4) {
        s[C] = sum / 4
        floor[C] = fsum / 4
        continue
      }
      const x = sh.x0 + I * cell, z = sh.z0 + K * cell
      const f = floorUnder(field, x, z, refAt(x, z))
      floor[C] = f
      const reached = f < level && corners.some((c) => sh.s[c] < 0 && open(field, x, z, sh.x0 + (c % sh.nx) * sh.cell, sh.z0 + Math.floor(c / sh.nx) * sh.cell, Math.max(f, sh.floor[c]) + LIP))
      s[C] = reached ? f - level - TUCK : f === Infinity ? 0 : Math.max(f - level - TUCK, 0)
    }
  }
  return { x0: sh.x0, z0: sh.z0, nx: NX, nz: NZ, cell, s, floor }
}

// A river's lattice: a row every STATION metres along its channel, columns ACROSS apart out to REACH of its passage's half-width.
const STATION = 0.5
const ACROSS = 0.33
const REACH = 0.75
// A row's water stands BANK_TUCK under the lowest floor at its lattice's sides within BANK_RUN along: the floor's bump only ever lowers it, so a level read off the passage's line would stand the plane's edges in the air. The plane runs on until the floor is BANK_TUCK over it, deeper than a pool's TUCK since a cell this coarse misses the bump's ridges by up to a decimetre. The level climbs at most BANK_STEP a row: the clip interpolates each row's field at its own level, so a steeper step floats the edge between them.
const BANK_RUN = 0.5
const BANK_TUCK = 0.12
const BANK_STEP = 0.1

/**
 * A river edge's water as rows across its cut channel: { n, nc, x, z, nx, nz, T, level, bed, s }, row r centred at (x, z) with unit normal (nx, nz), columns at t = (2j / (nc - 1) - 1) * T[r] along it, s[r * nc + j] the field at the row's level + BANK_TUCK (negative where the water reaches). The outer columns and both end rows are dry, so every edge of the plane runs under rock.
 */
function stream(e, field) {
  const pts = e.pts
  let a = pts.findIndex((q) => q.cut > 0) - 1, b = pts.findLastIndex((q) => q.cut > 0) + 1
  a = Math.max(0, a); b = Math.min(pts.length - 1, b)
  const s0 = pts[a].s, s1 = pts[b].s
  const n = Math.max(2, Math.ceil((s1 - s0) / STATION) + 1)
  let k = a
  const along = (s) => {
    while (k > a && pts[k].s > s) k--
    while (k + 1 < b && pts[k + 1].s < s) k++
    const p = pts[k], q = pts[k + 1], u = Math.min(1, Math.max(0, (s - p.s) / (q.s - p.s)))
    return { x: p.x + (q.x - p.x) * u, z: p.z + (q.z - p.z) * u, y: p.y + (q.y - p.y) * u, w: p.w + (q.w - p.w) * u, cut: p.cut + (q.cut - p.cut) * u, ex: q.x - p.x, ez: q.z - p.z }
  }
  const x = new Float32Array(n), z = new Float32Array(n), nx = new Float32Array(n), nz = new Float32Array(n)
  const T = new Float32Array(n), level = new Float32Array(n), bed = new Float32Array(n), bank = new Float32Array(n), ref = new Float32Array(n)
  let tMax = 0
  for (let r = 0; r < n; r++) {
    const q = along(s0 + ((s1 - s0) * r) / (n - 1)), l = Math.hypot(q.ex, q.ez)
    x[r] = q.x; z[r] = q.z; nx[r] = -q.ez / l; nz[r] = q.ex / l
    T[r] = REACH * q.w
    tMax = Math.max(tMax, T[r])
    ref[r] = q.y + 0.5
    bank[r] = Infinity
    for (const t of [-T[r], T[r]]) bank[r] = Math.min(bank[r], riverFloor(field, q.x + nx[r] * t, q.z + nz[r] * t, ref[r]))
    bed[r] = riverFloor(field, q.x, q.z, ref[r])
  }
  const nc = 2 * Math.ceil(tMax / ACROSS) + 1
  const s = new Float32Array(n * nc)
  const run = Math.round(BANK_RUN / STATION)
  for (let r = 0; r < n; r++) {
    let lo = Infinity
    for (let i = Math.max(0, r - run); i <= Math.min(n - 1, r + run); i++) lo = Math.min(lo, bank[i])
    level[r] = lo - BANK_TUCK
    if (r === 0 || r === n - 1) {
      for (let j = 0; j < nc; j++) {
        const t = ((2 * j) / (nc - 1) - 1) * T[r]
        level[r] = Math.min(level[r], riverFloor(field, x[r] + nx[r] * t, z[r] + nz[r] * t, ref[r]) - BANK_TUCK)
      }
    }
  }
  for (let r = 1; r < n; r++) level[r] = Math.min(level[r], level[r - 1] + BANK_STEP)
  for (let r = n - 2; r >= 0; r--) level[r] = Math.min(level[r], level[r + 1] + BANK_STEP)
  for (let r = 0; r < n; r++) {
    const end = r === 0 || r === n - 1
    if (!Number.isFinite(level[r])) throw new Error(`settleWaters: river ${e.i} row ${r} has no floor at its banks`)
    for (let j = 0; j < nc; j++) {
      const t = ((2 * j) / (nc - 1) - 1) * T[r]
      const v = field.at(x[r] + nx[r] * t, level[r] + BANK_TUCK, z[r] + nz[r] * t)
      s[r * nc + j] = end || j === 0 || j === nc - 1 ? Math.max(1e-3, v) : v
    }
  }
  return { n, nc, x, z, nx, nz, T, level, bed, s }
}

// The floor under `ref` at (x, z), Infinity where `ref` is in rock (the passage's wall, not a floor under it).
function riverFloor(field, x, z, ref) {
  return field.at(x, ref, z) > 0 ? Infinity : floorUnder(field, x, z, ref)
}

/** Whether (x, z) is over a river's water, and its row: { r, u, level, bed } into `out`, or null. Nearest station segment, then the lattice bilinear across. */
export function streamAt(st, x, z, out) {
  let best = Infinity, br = -1, bu = 0
  for (let r = 0; r + 1 < st.n; r++) {
    const ex = st.x[r + 1] - st.x[r], ez = st.z[r + 1] - st.z[r]
    const u = Math.min(1, Math.max(0, ((x - st.x[r]) * ex + (z - st.z[r]) * ez) / (ex * ex + ez * ez)))
    const d = Math.hypot(x - st.x[r] - u * ex, z - st.z[r] - u * ez)
    if (d < best) { best = d; br = r; bu = u }
  }
  const r = br, u = bu
  const cx = st.x[r] + (st.x[r + 1] - st.x[r]) * u, cz = st.z[r] + (st.z[r + 1] - st.z[r]) * u
  const mx = st.nx[r] + (st.nx[r + 1] - st.nx[r]) * u, mz = st.nz[r] + (st.nz[r + 1] - st.nz[r]) * u
  const T = st.T[r] + (st.T[r + 1] - st.T[r]) * u
  const jf = (((x - cx) * mx + (z - cz) * mz) / Math.hypot(mx, mz) / T + 1) * 0.5 * (st.nc - 1)
  if (!(jf >= 0 && jf <= st.nc - 1)) return null
  const j = Math.min(st.nc - 2, Math.floor(jf)), f = jf - j, s = st.s, c = r * st.nc + j
  const v = (s[c] * (1 - f) + s[c + 1] * f) * (1 - u) + (s[c + st.nc] * (1 - f) + s[c + st.nc + 1] * f) * u
  if (!(v < 0)) return null
  out.r = r; out.u = u
  out.level = st.level[r] + (st.level[r + 1] - st.level[r]) * u
  out.bed = Math.min(out.level, st.bed[r] + (st.bed[r + 1] - st.bed[r]) * u)
  return out
}

/** A river's water plane, as shoreMesh's { position, index }: each row's run of wet cells merged into one quad, each cell its row crosses the shore in clipped to where its corners' field interpolates under 0, every triangle wound to face up. */
export function streamMesh(st) {
  const { n, nc, s } = st
  const pos = [], idx = []
  const P = (jf, rf) => {
    const r = Math.min(n - 2, Math.floor(rf)), u = rf - r, t = (2 * jf) / (nc - 1) - 1
    const at = (i) => [st.x[i] + st.nx[i] * t * st.T[i], st.z[i] + st.nz[i] * t * st.T[i]]
    const A = at(r), B = at(r + 1)
    pos.push(A[0] + (B[0] - A[0]) * u, st.level[r] + (st.level[r + 1] - st.level[r]) * u, A[1] + (B[1] - A[1]) * u)
  }
  // A row's normal is its run turned left, so (j, r) -> (j + 1, r) -> (j + 1, r + 1) faces up.
  const poly = []
  for (let r = 0; r + 1 < n; r++) {
    const wet = (j) => s[r * nc + j] < 0 && s[r * nc + j + 1] < 0 && s[(r + 1) * nc + j] < 0 && s[(r + 1) * nc + j + 1] < 0
    for (let j = 0; j + 1 < nc; j++) {
      if (wet(j)) {
        let w = 1
        while (j + w + 1 < nc && wet(j + w)) w++
        const base = pos.length / 3
        P(j, r); P(j + w, r); P(j + w, r + 1); P(j, r + 1)
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
        j += w - 1
        continue
      }
      const cs = [r * nc + j, r * nc + j + 1, (r + 1) * nc + j + 1, (r + 1) * nc + j]
      if (cs.every((c) => s[c] >= 0)) continue
      const js = [j, j + 1, j + 1, j], rs = [r, r, r + 1, r + 1]
      poly.length = 0
      for (let q = 0; q < 4; q++) {
        const a = s[cs[q]], b = s[cs[(q + 1) % 4]]
        if (a < 0) poly.push(js[q], rs[q])
        if (a < 0 !== b < 0) {
          const u = a / (a - b)
          poly.push(js[q] + (js[(q + 1) % 4] - js[q]) * u, rs[q] + (rs[(q + 1) % 4] - rs[q]) * u)
        }
      }
      const base = pos.length / 3
      for (let q = 0; q < poly.length; q += 2) P(poly[q], poly[q + 1])
      for (let q = 2; q < poly.length / 2; q++) idx.push(base, base + q - 1, base + q)
    }
  }
  return { position: new Float32Array(pos), index: idx }
}

function ellipse(n, k) {
  const c = Math.cos(n.rot), s = Math.sin(n.rot), rx = n.rx * k, rz = n.rz * k, r = Math.max(rx, rz)
  return {
    x0: n.x - r, x1: n.x + r, z0: n.z - r, z1: n.z + r,
    has(x, z) {
      const dx = x - n.x, dz = z - n.z
      const lx = (dx * c + dz * s) / rx, lz = (dz * c - dx * s) / rz
      return lx * lx + lz * lz <= 1
    },
  }
}

function line(pts, pad) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const q of pts) { x0 = Math.min(x0, q.x - q.w - pad); x1 = Math.max(x1, q.x + q.w + pad); z0 = Math.min(z0, q.z - q.w - pad); z1 = Math.max(z1, q.z + q.w + pad) }
  return {
    x0, x1, z0, z1,
    has(x, z) {
      for (let k = 0; k + 1 < pts.length; k++) {
        const a = pts[k], b = pts[k + 1]
        const ex = b.x - a.x, ez = b.z - a.z
        let u = ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez)
        u = u < 0 ? 0 : u > 1 ? 1 : u
        if (Math.hypot(x - a.x - u * ex, z - a.z - u * ez) <= a.w + (b.w - a.w) * u + pad) return true
      }
      return false
    },
  }
}

function open(field, xa, za, xb, zb, y) {
  return field.at(xa, y, za) <= 0 && field.at(xb, y, zb) <= 0
}

// The floor of the first air under `ref` at (x, z), down through at most DEEP of rock; Infinity for a wall. The field levels off just under a floor, so one interpolation across a long step through air lands a fifth of a metre low, and a flood testing the air over it finds rock: it is refined.
function floorUnder(field, x, z, ref) {
  let y = ref
  let v = field.at(x, y, z)
  while (v > 0) {
    y -= Math.max(0.05, v * 0.6)
    if (y < ref - DEEP) return Infinity
    v = field.at(x, y, z)
  }
  for (;;) {
    let y2 = y - Math.max(0.05, -v * 0.6)
    if (y2 < ref - 3 * DEEP) return -Infinity
    let v2 = field.at(x, y2, z)
    if (v2 <= 0) { y = y2; v = v2; continue }
    for (let i = 0; i < 3; i++) {
      const m = y2 + ((y - y2) * v2) / (v2 - v), vm = field.at(x, m, z)
      if (vm > 0) { y2 = m; v2 = vm } else { y = m; v = vm }
    }
    return y2 + ((y - y2) * v2) / (v2 - v)
  }
}

/** Whether `shore`'s plane is drawn over (x, z): its corners' rise, bilinear, under 0. */
export function wetAt(shore, x, z) {
  const u = (x - shore.x0) / shore.cell, w = (z - shore.z0) / shore.cell
  const i = Math.floor(u), k = Math.floor(w)
  if (i < 0 || k < 0 || i + 1 >= shore.nx || k + 1 >= shore.nz) return false
  const fu = u - i, fw = w - k, s = shore.s, c = k * shore.nx + i
  const v = (s[c] * (1 - fu) + s[c + 1] * fu) * (1 - fw) + (s[c + shore.nx] * (1 - fu) + s[c + shore.nx + 1] * fu) * fw
  return v < 0
}

// The widest quad (in cells) the open water is merged into, so the reflection's nearest-vertex pick stays a few metres off.
const MERGE_CELLS = 32
// The water's mesh reads every SHORE_STRIDE-th shore sample: its edge lies under the bank, so the 0.25 m grid the flood needs only multiplies the shoreline's triangles.
const SHORE_STRIDE = 4

/** The water plane over `shore` at `level`, as { position, index }: the open water as merged rectangles, each cell along the shore clipped to where its corners' rise interpolates under 0, on the shore grid thinned by SHORE_STRIDE, every triangle wound to face up. The rectangles' sides meet the shore cells in T-junctions, crack-free only because the plane is flat. */
export function shoreMesh(shore, level) {
  const { x0, z0 } = shore, st = SHORE_STRIDE, cell = shore.cell * st
  const nx = Math.floor((shore.nx - 1) / st) + 1, nz = Math.floor((shore.nz - 1) / st) + 1
  const s = new Float32Array(nx * nz)
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) s[k * nx + i] = shore.s[k * st * shore.nx + i * st]
  const pos = [], idx = []
  const wet = (i, k) => s[k * nx + i] < 0 && s[k * nx + i + 1] < 0 && s[(k + 1) * nx + i] < 0 && s[(k + 1) * nx + i + 1] < 0
  const used = new Uint8Array(nx * nz)
  for (let k = 0; k + 1 < nz; k++) {
    for (let i = 0; i + 1 < nx; i++) {
      if (used[k * nx + i] || !wet(i, k)) continue
      let w = 1, h = 1
      while (w < MERGE_CELLS && i + w + 1 < nx && !used[k * nx + i + w] && wet(i + w, k)) w++
      for (let ok = true; ok && h < MERGE_CELLS && k + h + 1 < nz; ) {
        for (let u = 0; u < w && ok; u++) ok = !used[(k + h) * nx + i + u] && wet(i + u, k + h)
        if (ok) h++
      }
      for (let v = 0; v < h; v++) used.fill(1, (k + v) * nx + i, (k + v) * nx + i + w)
      const base = pos.length / 3, xa = x0 + i * cell, xb = xa + w * cell, za = z0 + k * cell, zb = za + h * cell
      pos.push(xa, level, za, xb, level, za, xb, level, zb, xa, level, zb)
      idx.push(base, base + 2, base + 1, base, base + 3, base + 2)
    }
  }
  const poly = []
  for (let k = 0; k + 1 < nz; k++) {
    for (let i = 0; i + 1 < nx; i++) {
      const cs = [k * nx + i, k * nx + i + 1, (k + 1) * nx + i + 1, (k + 1) * nx + i]
      const xs = [i, i + 1, i + 1, i], zs = [k, k, k + 1, k + 1]
      if (used[k * nx + i] || cs.every((c) => s[c] >= 0)) continue
      poly.length = 0
      for (let j = 0; j < 4; j++) {
        const a = s[cs[j]], b = s[cs[(j + 1) % 4]]
        if (a < 0) poly.push(xs[j], zs[j])
        if (a < 0 !== b < 0) {
          const u = a / (a - b)
          poly.push(xs[j] + (xs[(j + 1) % 4] - xs[j]) * u, zs[j] + (zs[(j + 1) % 4] - zs[j]) * u)
        }
      }
      const base = pos.length / 3
      for (let j = 0; j < poly.length; j += 2) pos.push(x0 + poly[j] * cell, level, z0 + poly[j + 1] * cell)
      for (let j = 2; j < poly.length / 2; j++) idx.push(base, base + j, base + j - 1)
    }
  }
  return { position: new Float32Array(pos), index: idx }
}

// A min-heap of (key, corner) pairs, keyed by value at push: a corner is pushed again when its key drops, and the stale entry popped later is skipped as done.
class Heap {
  constructor() { this.k = []; this.c = [] }
  get size() { return this.k.length }
  push(key, v) {
    const K = this.k, C = this.c
    let i = K.length
    K.push(key); C.push(v)
    while (i > 0) {
      const j = (i - 1) >> 1
      if (K[j] <= key) break
      K[i] = K[j]; C[i] = C[j]; i = j
    }
    K[i] = key; C[i] = v
  }
  pop() {
    const K = this.k, C = this.c, top = C[0], lk = K.pop(), lc = C.pop()
    if (K.length > 0) {
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        if (l >= K.length) break
        const r = l + 1 < K.length && K[l + 1] < K[l] ? l + 1 : l
        if (K[r] >= lk) break
        K[i] = K[r]; C[i] = C[r]; i = r
      }
      K[i] = lk; C[i] = lc
    }
    return top
  }
}
