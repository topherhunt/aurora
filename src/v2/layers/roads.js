// The roads between the towns (DESIGN.md §35): the given polylines (world-v4/plan.json `roads`) joined into one web of nodes and ways, each town keeping its own stretch as its arms, and a signpost at every fork. Three-free and a pure function of its inputs.
import { smoothstep } from '../../sim/mathx.js'
import { TOWN, clearingY } from './towns.js'
import { unshared } from './paths.js'
import { planSigns } from './signs.js'

export const ROAD = {
  width: 2,
  // A given road's end within `town` m of a town's centre is that town's. Any other is a fork: snapped to the nearest point of the nearest other road, taking a vertex within `snap` m, and eased back over `ease` points.
  end: { town: 6, snap: 2, ease: 5 },
  // Past its two level points out of a clearing, a road eases to its own height over this many metres.
  rise: 20,
  // A way longer than `every` gets waymark posts evenly along it.
  link: { every: 500 },
  // Each fork's signpost names this many of the nearest towns by road, at least one down each way, and stands `offset` m off the fork on a spur of half-width `spur`.
  sign: { boards: [3, 5], offset: 3.4, spur: 1.5 },
}

// The shipped bridge's unscaled size (design/34-bridges.md §The shipped mesh): the water it spans, its half-length and the road height at its ends. check-roads holds these to the baked glb's meta.
export const STONE_BRIDGE = { span: 14, xb: 8.5, bank: 3, inner: 1.6 }

/** The nearest point to (x, z) on a polyline of [x, y, z]: `{ k, t, d, p }`, on the segment from point k, t along it. */
export function nearestOnLine(pts, x, z) {
  let best = null
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay, az] = pts[k], [bx, by, bz] = pts[k + 1]
    const vx = bx - ax, vz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)))
    const p = [ax + vx * t, ay + (by - ay) * t, az + vz * t]
    const d = Math.hypot(p[0] - x, p[2] - z)
    if (best === null || d < best.d) best = { k, t, d, p }
  }
  return best
}

/**
 * The given roads as `{ pts, ends }`: `pts` its [x, y, z] points and `ends` what each of its two ends is, `{ town }` or `{ fork }`.
 * A fork's point is one array shared by both roads, so everything after tells a junction by identity.
 */
export function roadLines({ roads, towns, surface }) {
  const raw = roads.map((r) => Array.from({ length: r.pts.length / 3 }, (_, k) => r.pts.slice(k * 3, k * 3 + 3)))
  const lines = [], busy = new Set()
  const resolve = (i) => {
    if (lines[i] !== undefined) return lines[i]
    if (busy.has(i)) throw new Error(`roadLines: ${roads[i].id} forks off a road that forks off it`)
    busy.add(i)
    let pts = raw[i].map((p) => [...p])
    const ends = []
    for (const e of [0, 1]) {
      if (e === 1) pts.reverse()
      const [x, , z] = pts[0]
      const town = towns.findIndex((t) => Math.hypot(t.x - x, t.z - z) < ROAD.end.town)
      if (town >= 0) {
        pts = leaveTown(pts, towns[town], surface)
        ends.push({ town })
      } else {
        let j = -1, bd = Infinity
        raw.forEach((q, n) => { if (n !== i) { const { d } = nearestOnLine(q, x, z); if (d < bd) { bd = d; j = n } } })
        const fork = vertexOn(resolve(j).pts, x, z)
        const by = fork.map((v, c) => v - pts[0][c])
        const n = Math.min(ROAD.end.ease, pts.length >> 1)
        for (let k = 1; k < n; k++) for (let c = 0; c < 3; c++) pts[k][c] += by[c] * (1 - k / n)
        pts[0] = fork
        ends.push({ fork })
      }
    }
    pts.reverse()
    busy.delete(i)
    return (lines[i] = { pts, ends })
  }
  roads.forEach((_, i) => resolve(i))
  return lines
}

// A road whose first point is a town's centre, set out from the clearing instead: two points level with it, then its own, eased to their height.
function leaveTown(pts, { x, z }, surface) {
  const C = TOWN.clearing, y = clearingY(surface, x, z)
  const off = ([px, , pz]) => Math.hypot(px - x, pz - z)
  const k = pts.findIndex((p) => off(p) > C.r + 5)
  const ux = (pts[k][0] - x) / off(pts[k]), uz = (pts[k][2] - z) / off(pts[k])
  const head = [C.r * 0.6, C.r + 2].map((d) => [x + ux * d, y, z + uz * d])
  const own = C.r + 2 + ROAD.rise
  // A point past the rise is kept as it is: it may be the fork at the road's other end.
  return [...head, ...pts.slice(k).map((p) => (off(p) >= own ? p : [p[0], y + (p[1] - y) * smoothstep(C.r + 2, own, off(p)), p[2]]))]
}

// The point of `pts` nearest (x, z): a vertex within ROAD.end.snap of it, else one put in.
function vertexOn(pts, x, z) {
  const { k, p } = nearestOnLine(pts, x, z)
  const near = [pts[k], pts[k + 1]].map((q) => ({ q, d: Math.hypot(q[0] - p[0], q[2] - p[2]) })).sort((a, b) => a.d - b.d)[0]
  if (near.d < ROAD.end.snap) return near.q
  pts.splice(k + 1, 0, p)
  return p
}

/** Town `t`'s arms, `{ line, end, parent, pts }`: each road that ends at it from the centre outward to TOWN.road.reach, then those that fork off an arm, after the `parent` they leave. planTowns cuts them and gives each its `stub`. */
export function townArms(lines, towns, t) {
  const { x, z } = towns[t]
  const out = (line, end) => {
    const pts = end === 0 ? line.pts : [...line.pts].reverse()
    const past = pts.findIndex((p) => Math.hypot(p[0] - x, p[2] - z) > TOWN.road.reach)
    return past < 0 ? [...pts] : pts.slice(0, past + 1)
  }
  const arms = []
  for (const line of lines) line.ends.forEach((e, end) => { if (e.town === t) arms.push({ line, end, parent: null, pts: out(line, end) }) })
  for (let k = 0; k < arms.length; k++) {
    for (const line of lines) line.ends.forEach((e, end) => {
      if (e.fork !== undefined && arms[k].pts.includes(e.fork) && !arms.some((a) => a.line === line && a.end === end)) arms.push({ line, end, parent: arms[k], pts: out(line, end) })
    })
  }
  return arms
}

/**
 * The web once the towns have cut their `arms` (every town's, as townArms gave them): the roads less the arms, cut into ways at every fork, `{ records, ways, nodes, bridges, signs }`.
 * A node is `{ id, x, z, ways, town, port }`, `port` null at a fork and `{ stub, end }` where a way leaves `towns[town].roads[stub]`. `trails` are the laid paths' points, which the signs stand clear of.
 */
export function planRoads({ lines, arms, towns, trails, surface, seed }) {
  const nodes = [], ways = [], records = []
  const at = new Map()
  const nodeAt = (p) => {
    if (!at.has(p)) { at.set(p, nodes.length); nodes.push({ id: nodes.length, x: p[0], z: p[2], ways: [], town: -1, port: null }) }
    return nodes[at.get(p)]
  }
  const kept = arms.flatMap((list, town) => list.filter((a) => a.stub >= 0).map((a) => ({ ...a, town })))
  for (const { pts, town, stub } of kept) {
    const n = nodeAt(pts.at(-1))
    if (n.port !== null) throw new Error(`planRoads: two of ${towns[town].id}'s roads end at one point`)
    n.town = town
    n.port = { stub, end: [...pts.at(-1)] }
  }
  const forks = new Set()
  lines.forEach((line) => line.ends.forEach((e, end) => { if (e.fork !== undefined && !kept.some((a) => a.line === line && a.end === end)) forks.add(e.fork) }))
  lines.forEach((line, i) => {
    const [lo, hi] = [0, line.pts.length - 1].map((edge, end) => {
      const arm = kept.find((a) => a.line === line && a.end === end)
      return arm === undefined ? edge : line.pts.indexOf(arm.pts.at(-1))
    })
    if (lo >= hi) throw new Error(`planRoads: the towns take all of road ${i}`)
    let from = lo
    for (let k = lo + 1; k <= hi; k++) {
      if (k < hi && !forks.has(line.pts[k])) continue
      const pts = line.pts.slice(from, k + 1)
      const a = nodeAt(pts[0]), b = nodeAt(pts.at(-1))
      const record = `road${records.length}`
      const length = pts.reduce((s, p, q) => (q === 0 ? 0 : s + Math.hypot(p[0] - pts[q - 1][0], p[2] - pts[q - 1][2])), 0)
      ways.push({ id: ways.length, a: a.id, b: b.id, pts: unshared(pts), length, record })
      a.ways.push(ways.length - 1)
      b.ways.push(ways.length - 1)
      records.push({ id: record, pts: pts.map(([x, y, z]) => [x, y, z, ROAD.width]) })
      from = k
    }
  })
  const signs = planSigns({ nodes, ways, towns, trails, surface, seed, records, ROAD })
  return { records, ways, nodes, bridges: [], signs }
}
