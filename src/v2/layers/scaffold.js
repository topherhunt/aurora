// The scaffold of a tower labyrinth (design/41-palisade-labyrinths.md, "The scaffold tower"): twenty-five giant posts in a 5x5 grid 1.5 m apart round a 4x4 lattice of cells, with a 3D maze of ladders and net floors between them, a plank deck on top, the altar on the plank.
//
// Three-free and pure, a function of its seed and the labyrinth's door bearing. A scaffold is a `bays` square grid of `bay` metres' square bays seen from above, stacked in `floors` net floors `rise` apart and a plank over them all. A bay's floor may be missing (a pit: a one-way drop to the floor below) and the edge between two bays is open or a net wall; the outer edge of a floored bay is always a wall. A ladder joins one bay's floor to the next level's, through a hatch in that floor.
//
// Frame: u is the unit toward the labyrinth's door, v = (-uz, ux); bay (i, j) spans a in [(i-2) bay, (i-1) bay] along u and b in [(j-2) bay, (j-1) bay] along v. Sides d: 0 +a, 1 +b, 2 -a, 3 -b.
import { mulberry32 } from '../../sim/mathx.js'

export const SCAFFOLD = {
  // The open middle's radius of a tower labyrinth: its 6 m square (4.24 m to a corner) stands clear of the innermost ring.
  centre: 6.6,
  bay: 1.5,
  bays: 4,
  floors: 5,
  // Metres between floors, the first above the highest ground under the scaffold, and the plank `rise` over the last.
  rise: 2,
  // The net walls' height, the posts' height over the same ground (their girth a share of a palisade post's).
  wall: 1.6,
  post: 13,
  girth: 1.7,
  // A ladder hangs `ladderIn` inside its bay's edge on side d; its climber stands `foot` in, steps off at `exit`, and the hatch in the floor above spans `hatch` in from the edge and `hatchHalf` either side of the edge's middle.
  ladderIn: 0.25,
  foot: 0.58,
  exit: 1.1,
  hatch: [0.05, 0.8],
  hatchHalf: 0.35,
  // The rope's coil stands `ropeIn` inside the plank's edge; its rope hangs `ropeOut` outside, and she goes down it at `ropeSpeed` m/s.
  ropeIn: 0.35,
  ropeOut: 0.2,
  ropeSpeed: 2,
  // Metres over the highest sampled ground that the lowest floor stands above its headroom.
  margin: 0.15,
}

const B = SCAFFOLD.bay
const N = SCAFFOLD.bays
export const PLANK = SCAFFOLD.floors + 1
export const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]]
// Node ids of the walkable graph: the ground, each floored bay of each net floor, the plank.
export const GROUND = 0
export const PLANK_NODE = 1 + SCAFFOLD.floors * N * N
export const nodeOf = (l, i, j) => (l === 0 ? GROUND : l === PLANK ? PLANK_NODE : 1 + (l - 1) * N * N + i * N + j)
/** Node id back to `{ l, i, j }` (the ground and the plank have i = j = -1). */
export function placeOf(id) {
  if (id === GROUND) return { l: 0, i: -1, j: -1 }
  if (id === PLANK_NODE) return { l: PLANK, i: -1, j: -1 }
  const k = id - 1, c = k % (N * N)
  return { l: 1 + Math.floor(k / (N * N)), i: Math.floor(c / N), j: c % N }
}
const ATTEMPTS = 1000
const LOOPS = 0.12
// The floors whose mazes are cut in regions, as pairs [lower, upper], and the regions of the two pairs (either way round): an upper floor's region is left only by its pit, down onto the lower floor's next region, so the way up drops once per region but the last.
const PAIRS = [[2, 3], [4, 5]]
const REGIONS = [2, 3]
const REGION_LEAST = 4
/** The fewest one-way drops any way to the plank takes. */
export const DROPS = REGIONS.reduce((a, k) => a + k - 1, 0)
const inGrid = (i, j) => i >= 0 && j >= 0 && i < N && j < N

/** The index in a floor's `walls` of the edge on side d of bay (i, j): the i-edges (N + 1 rows of N) then the j-edges. */
export function edgeOf(i, j, d) {
  if (d === 0) return (i + 1) * N + j
  if (d === 2) return i * N + j
  if (d === 1) return (N + 1) * N + (j + 1) * N + i
  return (N + 1) * N + j * N + i
}

/** Bay (i, j)'s centre, moved `da` along u and `db` along v, into `out` as world [x, z]. */
export function bayPoint(sc, i, j, da, db, out) {
  const a = (i - (N - 1) / 2) * B + da, b = (j - (N - 1) / 2) * B + db
  out[0] = sc.cx + sc.ux * a + sc.vx * b
  out[1] = sc.cz + sc.uz * a + sc.vz * b
  return out
}

/** The point `inward` metres inside bay (i, j)'s edge on side d, on the line from the bay's middle to that edge, into `out` as world [x, z]. */
export function sidePoint(sc, i, j, d, inward, out) {
  const k = B / 2 - inward
  return bayPoint(sc, i, j, SIDES[d][0] * k, SIDES[d][1] * k, out)
}

/** The ladder's climbing spots in world space: `plane` its plane's middle, `foot` where she stands, `exit` where the upper floor steps her off, `face` the unit along which she climbs (toward the plane). */
export function ladderSpots(sc, ld) {
  const [dx, dz] = [SIDES[ld.d][0] * sc.ux + SIDES[ld.d][1] * sc.vx, SIDES[ld.d][0] * sc.uz + SIDES[ld.d][1] * sc.vz]
  return {
    plane: sidePoint(sc, ld.i, ld.j, ld.d, SCAFFOLD.ladderIn, [0, 0]),
    foot: sidePoint(sc, ld.i, ld.j, ld.d, SCAFFOLD.foot, [0, 0]),
    exit: sidePoint(sc, ld.i, ld.j, ld.d, SCAFFOLD.exit, [0, 0]),
    face: [dx, dz],
  }
}

/** World (x, z) into the frame: `out` = [a, b, i, j] with (i, j) the bay, or -1 outside the square. */
export function frameOf(sc, x, z, out) {
  const dx = x - sc.cx, dz = z - sc.cz
  const a = dx * sc.ux + dz * sc.uz, b = dx * sc.vx + dz * sc.vz
  out[0] = a
  out[1] = b
  const i = Math.floor(a / B + N / 2), j = Math.floor(b / B + N / 2)
  out[2] = inGrid(i, j) ? i : -1
  out[3] = inGrid(i, j) ? j : -1
  return out
}

/** Whether the point (a, b) of the frame, in bay (i, j), is over the hatch of a ladder arriving at `level` there. */
export function inHatch(sc, level, i, j, a, b) {
  for (const ld of sc.ladders) {
    if (ld.l + 1 !== level || ld.i !== i || ld.j !== j) continue
    const ca = (i - (N - 1) / 2) * B, cb = (j - (N - 1) / 2) * B
    const [dx, dz] = SIDES[ld.d]
    const along = B / 2 - ((a - ca) * dx + (b - cb) * dz), across = Math.abs(-(a - ca) * dz + (b - cb) * dx)
    if (along >= SCAFFOLD.hatch[0] && along <= SCAFFOLD.hatch[1] && across <= SCAFFOLD.hatchHalf) return true
  }
  return false
}

/** The posts' world [x, z]: every lattice point of the bays' corners, the footprint's rim included. */
export function postsAt(sc) {
  const out = []
  for (let p = 0; p <= N; p++) for (let q = 0; q <= N; q++) out.push(bayPoint(sc, p, q, -B / 2, -B / 2, [0, 0]))
  return out
}

/** The ground the scaffold's levels stand over: the highest of `ground`'s samples over its footprint plus `margin`, so the lowest floor clears the head wherever the ground rises under it. Memoized on `sc`. */
export function scaffoldBase(sc, ground) {
  if (sc._base !== null) return sc._base
  let top = -Infinity
  const half = (N * B) / 2 + 0.5
  for (let a = -half; a <= half + 1e-6; a += 1) {
    for (let b = -half; b <= half + 1e-6; b += 1) top = Math.max(top, ground(sc.cx + sc.ux * a + sc.vx * b, sc.cz + sc.uz * a + sc.vz * b))
  }
  sc._base = top + SCAFFOLD.margin
  return sc._base
}

/** The top of level `l` (1..floors the net floors, PLANK the deck). */
export const levelY = (sc, ground, l) => scaffoldBase(sc, ground) + SCAFFOLD.rise * l

/** The directed walkable graph as [from, to, kind] with kind `walk`, `up`, `down` (a ladder) or `drop` (off a floor's unwalled edge into a pit, to the floor below or the ground). A one-way edge is `drop`. */
export function graphOf(sc) {
  const edges = []
  for (let l = 1; l <= SCAFFOLD.floors; l++) {
    const F = sc.floor[l], W = sc.walls[l]
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        if (!F[i * N + j]) continue
        for (let d = 0; d < 4; d++) {
          const i2 = i + SIDES[d][0], j2 = j + SIDES[d][1]
          if (!inGrid(i2, j2)) continue
          if (W[edgeOf(i, j, d)]) continue
          if (F[i2 * N + j2]) edges.push([nodeOf(l, i, j), nodeOf(l, i2, j2), 'walk'])
          else if (l === 1) edges.push([nodeOf(l, i, j), GROUND, 'drop'])
          else if (sc.floor[l - 1][i2 * N + j2]) edges.push([nodeOf(l, i, j), nodeOf(l - 1, i2, j2), 'drop'])
          else edges.push([nodeOf(l, i, j), -1, 'drop'])
        }
      }
    }
  }
  for (const ld of sc.ladders) {
    const lo = nodeOf(ld.l, ld.i, ld.j), hi = nodeOf(ld.l + 1, ld.i, ld.j)
    edges.push([lo, hi, 'up'], [hi, lo, 'down'])
  }
  return edges
}

/** The nodes reached from the ground along `edges` whose kind `follow` accepts; a Set. */
export function reachFrom(edges, follow) {
  const out = new Map()
  for (const [a, b, k] of edges) {
    if (!follow(k) || b < 0) continue
    if (!out.has(a)) out.set(a, [])
    out.get(a).push(b)
  }
  const seen = new Set([GROUND]), queue = [GROUND]
  for (let q = 0; q < queue.length; q++) for (const n of out.get(queue[q]) ?? []) if (!seen.has(n)) { seen.add(n); queue.push(n) }
  return seen
}

/** The nodes of the cheapest way from the ground to the plank along graphOf, `cost(kind)` metres or seconds an edge of that kind (`walk`, `up`, `down`, `drop`; Infinity forbids it); Dijkstra over the few dozen nodes. */
export function routeOf(sc, cost) {
  const edges = graphOf(sc).filter(([, b]) => b >= 0)
  const dist = new Map([[GROUND, 0]]), prev = new Map(), done = new Set()
  for (;;) {
    let at = -1
    for (const [n, d] of dist) if (!done.has(n) && (at < 0 || d < dist.get(at))) at = n
    if (at < 0) throw new Error('routeOf: the plank is not reached')
    if (at === PLANK_NODE) break
    done.add(at)
    for (const [a, b, kind] of edges) {
      if (a !== at) continue
      const c = cost(kind)
      if (!Number.isFinite(c)) continue
      const d = dist.get(at) + c
      if (!dist.has(b) || d < dist.get(b)) { dist.set(b, d); prev.set(b, at) }
    }
  }
  const out = [PLANK_NODE]
  while (out[0] !== GROUND) out.unshift(prev.get(out[0]))
  return out
}

/** The fewest `drop` edges on any way from the ground to the plank over graphOf's `edges`; Infinity where there is none. */
export function fewestDrops(edges) {
  let front = new Set([GROUND])
  const seen = new Set()
  for (let drops = 0; front.size > 0; drops++) {
    const next = new Set(), queue = [...front]
    for (let q = 0; q < queue.length; q++) {
      if (queue[q] === PLANK_NODE) return drops
      if (seen.has(queue[q])) continue
      seen.add(queue[q])
      for (const [a, b, kind] of edges) {
        if (a !== queue[q] || b < 0 || seen.has(b)) continue
        if (kind === 'drop') next.add(b)
        else queue.push(b)
      }
    }
    front = next
  }
  return Infinity
}

// The bays split into `k` connected regions grown from random seeds, as each bay's region 0..k-1; null when one is smaller than REGION_LEAST.
function splitOf(bays, k, rand) {
  const of = new Int8Array(N * N).fill(-1), size = new Array(k).fill(1)
  for (let r = 0; r < k; r++) {
    const [i, j] = bays[Math.floor(rand() * bays.length)]
    if (of[i * N + j] >= 0) return null
    of[i * N + j] = r
  }
  for (let left = N * N - k; left > 0; left--) {
    const rim = []
    for (const [i, j] of bays) {
      if (of[i * N + j] < 0) continue
      for (const [di, dj] of SIDES) if (inGrid(i + di, j + dj) && of[(i + di) * N + j + dj] < 0) rim.push([(i + di) * N + j + dj, of[i * N + j]])
    }
    const [at, r] = rim[Math.floor(rand() * rim.length)]
    of[at] = r
    size[r]++
  }
  return size.every((n) => n >= REGION_LEAST) ? of : null
}

/**
 * One attempt at the layout, or null. Floors 2 and 3, and 4 and 5, are PAIRS: both floors of a pair share one split into regions, walled from each other. A ladder climbs from each region to the same region above it; the only way on to the next region is a pit in the upper floor, beside this region and over the next one's lower floor, walled off from any region before this. The last region's upper floor carries on up. So every way to the plank drops DROPS times, and a wrong pit or hatch sends her back.
 */
function attempt(c, rand) {
  const sc = { cx: c.cx, cz: c.cz, ux: c.ux, uz: c.uz, vx: -c.uz, vz: c.ux, floor: [null], walls: [null], ladders: [], altar: null, rope: null, _base: null }
  const bays = []
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) bays.push([i, j])
  const pickOf = (list) => (list.length === 0 ? null : list[Math.floor(rand() * list.length)])
  // Each floor's region per bay, all 0 on the unsplit one, and the last region of each.
  const split = [null], last = [0]
  for (let l = 1; l <= SCAFFOLD.floors; l++) {
    sc.floor.push(new Uint8Array(N * N).fill(1))
    split.push(new Int8Array(N * N))
    last.push(0)
  }
  const flip = rand() < 0.5
  // [level, bay, region it leads to] of each pit between regions.
  const pits = []
  for (let p = 0; p < PAIRS.length; p++) {
    const [lo, up] = PAIRS[p], k = REGIONS[flip ? REGIONS.length - 1 - p : p], of = splitOf(bays, k, rand)
    if (of === null) return null
    split[lo] = split[up] = of
    last[lo] = last[up] = k - 1
    for (let r = 1; r < k; r++) {
      const at = pickOf(bays.filter(([i, j]) => of[i * N + j] === r && SIDES.some(([di, dj]) => inGrid(i + di, j + dj) && of[(i + di) * N + j + dj] === r - 1)))
      if (at === null) return null
      sc.floor[up][at[0] * N + at[1]] = 0
      pits.push([up, at[0], at[1], r])
    }
  }
  // Wrong turns: up to two more pits in each floor under the split ones' upper floors, where nothing is meant to land.
  for (const l of [1, ...PAIRS.map(([lo]) => lo)]) {
    for (let k = Math.floor(rand() * 3); k > 0; k--) {
      const [i, j] = bays[Math.floor(rand() * bays.length)]
      if ((l > 1 && !sc.floor[l - 1][i * N + j]) || !sc.floor[l + 1][i * N + j]) continue
      sc.floor[l][i * N + j] = 0
    }
  }
  for (let l = 1; l <= SCAFFOLD.floors; l++) {
    const F = sc.floor[l], W = new Uint8Array((N + 1) * N * 2), region = split[l]
    sc.walls.push(W)
    // Every edge between floors and round the outside starts a wall; each region's carve and loops open some.
    for (const [i, j] of bays) {
      if (!F[i * N + j]) continue
      for (let d = 0; d < 4; d++) {
        const i2 = i + SIDES[d][0], j2 = j + SIDES[d][1]
        if (!inGrid(i2, j2) || F[i2 * N + j2]) W[edgeOf(i, j, d)] = 1
      }
    }
    for (const [level, i, j, r] of pits) {
      if (level !== l) continue
      for (let d = 0; d < 4; d++) {
        const i2 = i + SIDES[d][0], j2 = j + SIDES[d][1]
        if (inGrid(i2, j2) && F[i2 * N + j2] && region[i2 * N + j2] < r - 1) W[edgeOf(i, j, d)] = 1
      }
    }
    for (let reg = 0; reg <= last[l]; reg++) {
      const mine = bays.filter(([i, j]) => F[i * N + j] && region[i * N + j] === reg)
      if (mine.length === 0) return null
      const from = pickOf(mine)
      const seen = new Set([from[0] * N + from[1]]), stack = [from]
      while (stack.length > 0) {
        const [i, j] = stack[stack.length - 1]
        const next = []
        for (let d = 0; d < 4; d++) {
          const i2 = i + SIDES[d][0], j2 = j + SIDES[d][1]
          if (inGrid(i2, j2) && F[i2 * N + j2] && region[i2 * N + j2] === reg && !seen.has(i2 * N + j2)) next.push(d)
        }
        if (next.length === 0) { stack.pop(); continue }
        const d = next[Math.floor(rand() * next.length)], i2 = i + SIDES[d][0], j2 = j + SIDES[d][1]
        W[edgeOf(i, j, d)] = 0
        seen.add(i2 * N + j2)
        stack.push([i2, j2])
      }
      if (seen.size !== mine.length) return null
      for (const [i, j] of mine) {
        for (const d of [0, 1]) {
          const i2 = i + SIDES[d][0], j2 = j + SIDES[d][1]
          if (inGrid(i2, j2) && F[i2 * N + j2] && region[i2 * N + j2] === reg && W[edgeOf(i, j, d)] && rand() < LOOPS) W[edgeOf(i, j, d)] = 0
        }
      }
    }
  }
  const used = Array.from({ length: PLANK + 1 }, () => new Set())
  const perimeter = ([i, j]) => i === 0 || j === 0 || i === N - 1 || j === N - 1
  const outward = ([i, j]) => [0, 1, 2, 3].filter((d) => !inGrid(i + SIDES[d][0], j + SIDES[d][1]))
  // A ladder off a net floor hangs on a side walled on its floor and the one above: in an open side its rails would stand in the doorway, and its hatch, which covers the middle of that edge above, would cut the way through it.
  const sides = (l, [i, j]) => (l === 0 ? outward([i, j]) : [0, 1, 2, 3].filter((d) => sc.walls[l][edgeOf(i, j, d)] === 1 && (l === SCAFFOLD.floors || sc.walls[l + 1][edgeOf(i, j, d)] === 1)))
  // Place a ladder from level l, in its region `from`, up into the next level's region `to`; false when no bay is left.
  const ladder = (l, from, to) => {
    const at = pickOf(bays.filter(([i, j]) => {
      const b = i * N + j
      if (l === 0 ? !perimeter([i, j]) : !sc.floor[l][b] || split[l][b] !== from || used[l].has(b)) return false
      // Under a pit, its hatch would take whoever drops in on down another floor.
      const roofed = l + 2 > SCAFFOLD.floors || sc.floor[l + 2][b] === 1
      return !used[l + 1].has(b) && (l === SCAFFOLD.floors || (sc.floor[l + 1][b] === 1 && split[l + 1][b] === to && roofed)) && sides(l, [i, j]).length > 0
    }))
    if (at === null) return false
    const d = pickOf(sides(l, at))
    sc.ladders.push({ l, i: at[0], j: at[1], d })
    used[l + 1].add(at[0] * N + at[1])
    if (l > 0) used[l].add(at[0] * N + at[1])
    return true
  }
  if (!ladder(0, 0, 0)) return null
  ladder(0, 0, 0)
  for (let l = 1; l <= SCAFFOLD.floors; l++) {
    if (PAIRS.some(([lo]) => lo === l)) {
      for (let r = 0; r <= last[l]; r++) if (!ladder(l, r, r)) return null
    } else {
      if (!ladder(l, last[l], 0)) return null
      if (rand() < 0.5) ladder(l, last[l], 0)
    }
  }
  // The altar in an inner bay without a hatch.
  const altar = pickOf(bays.filter(([i, j]) => i > 0 && j > 0 && i < N - 1 && j < N - 1 && !used[PLANK].has(i * N + j)))
  if (altar === null) return null
  sc.altar = { i: altar[0], j: altar[1] }
  const edges = graphOf(sc)
  if (edges.some(([, b]) => b < 0)) return null
  const all = reachFrom(edges, () => true)
  for (let l = 1; l <= SCAFFOLD.floors; l++) for (const [i, j] of bays) if (sc.floor[l][i * N + j] && !all.has(nodeOf(l, i, j))) return null
  if (fewestDrops(edges) !== DROPS) return null
  // The rope's coil on a plank edge bay without a hatch, rolled last so it moves nothing else.
  const rope = pickOf(bays.filter((b) => perimeter(b) && !used[PLANK].has(b[0] * N + b[1])))
  if (rope === null) throw new Error('scaffold: no plank edge bay without a hatch for the rope')
  sc.rope = { i: rope[0], j: rope[1], d: pickOf(outward(rope)) }
  return sc
}

/** The scaffold of a tower labyrinth centred (cx, cz) with its door toward the unit (ux, uz), rolled off `seed`: the first attempt of ATTEMPTS whose graph holds (graphOf). */
export function scaffoldOf(c, seed) {
  for (let k = 0; k < ATTEMPTS; k++) {
    const sc = attempt(c, mulberry32((seed + Math.imul(k, 0x9e3779b1)) >>> 0))
    if (sc !== null) return sc
  }
  throw new Error(`scaffoldOf: no layout in ${ATTEMPTS} attempts for seed ${seed}`)
}
