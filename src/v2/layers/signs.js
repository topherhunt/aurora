// The signposts of the towns' road web (roads.js): one at every fork, and waymarks along the long ways. Three-free and a pure function of its inputs.
import { mulberry32 } from '../../sim/mathx.js'
import { hash32 } from '../../sim/score.js'
import { Heap } from './route.js'

// A trail that joins the road this near a post is one more way the post keeps out of.
const TRAIL_NEAR = 12

/** The signs, `{ node, way?, x, z, seed, boards: [{ town, dist, angle }] }`, each post's spur pushed onto `records` as the road after the last. */
export function planSigns({ nodes, ways, towns, trails, surface, seed, records, ROAD }) {
  const cm = (v) => Math.round(v * 100)
  // The direction a line leaves (x, z) in, read about 15 m along it.
  const leave = (pts, x, z) => {
    let k = 1
    while (k < pts.length - 1 && Math.hypot(pts[k][0] - x, pts[k][2] - z) < 15) k++
    return Math.atan2(pts[k][2] - z, pts[k][0] - x)
  }
  const trailsAt = (x, z) => trails.filter((p) => Math.hypot(p.at(-1)[0] - x, p.at(-1)[2] - z) < TRAIL_NEAR).map((p) => leave([...p].reverse(), x, z))
  // Metres through a town between two of its ports.
  const ports = nodes.filter((n) => n.port !== null)
  const inward = (n) => Math.hypot(n.x - towns[n.town].x, n.z - towns[n.town].z)
  // Shortest road distance from a node to every town but its own (unless `own`), and the way it first takes.
  const reach = (from, own = false) => {
    const dist = new Float64Array(nodes.length).fill(Infinity)
    const first = new Int32Array(nodes.length).fill(-1)
    const heap = new Heap(64)
    dist[from.id] = 0
    heap.push(0, from.id)
    const seen = new Uint8Array(nodes.length)
    while (heap.n > 0) {
      const u = heap.pop()
      if (seen[u]) continue
      seen[u] = 1
      const to = (v, d, way) => {
        if (d >= dist[v]) return
        dist[v] = d
        first[v] = u === from.id ? way : first[u]
        heap.push(d, v)
      }
      for (const wid of nodes[u].ways) to(ways[wid].a === u ? ways[wid].b : ways[wid].a, dist[u] + ways[wid].length, wid)
      if (nodes[u].port !== null) for (const n of ports) if (n.id !== u && n.town === nodes[u].town) to(n.id, dist[u] + inward(nodes[u]) + inward(n), -1)
    }
    const best = new Map()
    for (const n of ports) {
      if ((n.town === from.town && !own) || dist[n.id] === Infinity) continue
      const b = best.get(n.town)
      if (b === undefined || dist[n.id] < b.dist) best.set(n.town, { town: n.town, dist: dist[n.id], way: first[n.id] })
    }
    return [...best.values()].sort((p, q) => p.dist - q.dist)
  }
  // A trodden spur, a road record to a metre past the cairn: what keeps the verge's crowded trees (trees.js ROAD) off the post.
  const post = (x, y, z, dir) => {
    const at = (d) => [x + Math.cos(dir) * d, z + Math.sin(dir) * d]
    const [tx, tz] = at(ROAD.sign.offset + 1)
    records.push({ id: `road${records.length}`, feather: 1, pts: [[x, y, z, ROAD.width], [tx, surface(tx, tz), tz, ROAD.sign.spur]] })
    return at(ROAD.sign.offset)
  }
  const wanted = (r) => ROAD.sign.boards[0] + Math.floor(r() * (ROAD.sign.boards[1] - ROAD.sign.boards[0] + 1))
  const fill = (picked, dests, want) => {
    for (const t of dests) {
      if (picked.length >= want) break
      if (!picked.includes(t)) picked.push(t)
    }
    return picked.sort((p, q) => p.dist - q.dist)
  }

  const signs = []
  for (const node of nodes) {
    const { x, z } = node
    const dirs = node.ways.map((wid) => ({ way: wid, a: leave(ways[wid].a === node.id ? ways[wid].pts : [...ways[wid].pts].reverse(), x, z) }))
    if (node.port !== null) dirs.push({ way: -1, a: leave([...towns[node.town].roads[node.port.stub]].reverse(), x, z) })
    if (dirs.length < 3) continue
    const want = wanted(mulberry32(hash32(seed, 3571, cm(x), cm(z))))
    const dests = reach(node)
    const picked = dirs.map((d) => dests.find((t) => t.way === d.way)).filter((t) => t !== undefined).slice(0, ROAD.sign.boards[1])
    fill(picked, dests, want)
    // In the widest gap between the ways.
    const angles = [...dirs.map((d) => d.a), ...trailsAt(x, z)].sort((p, q) => p - q)
    let gap = -1
    let mid = 0
    angles.forEach((a, k) => {
      const next = k + 1 < angles.length ? angles[k + 1] : angles[0] + 2 * Math.PI
      if (next - a > gap) { gap = next - a; mid = a + gap / 2 }
    })
    const way = ways[node.ways[0]]
    const [px, pz] = post(x, (way.a === node.id ? way.pts[0] : way.pts.at(-1))[1], z, mid)
    signs.push({ node: node.id, x: px, z: pz, seed: hash32(seed, 3581, cm(x), cm(z)), boards: picked.map((t) => ({ town: t.town, dist: t.dist, angle: dirs.find((d) => d.way === t.way).a })) })
  }
  // Waymarks: on alternating verges unless a trail joins on that side, naming the nearest town each way and then the nearest overall.
  for (const w of ways) {
    if (w.length <= ROAD.link.every) continue
    const count = Math.ceil(w.length / ROAD.link.every) - 1
    const ra = reach(nodes[w.a], true)
    const rb = reach(nodes[w.b], true)
    const arc = [0]
    for (let k = 1; k < w.pts.length; k++) arc.push(arc[k - 1] + Math.hypot(w.pts[k][0] - w.pts[k - 1][0], w.pts[k][2] - w.pts[k - 1][2]))
    const r = mulberry32(hash32(seed, 3583, cm(w.pts[0][0]), cm(w.pts[0][2])))
    for (let m = 1; m <= count; m++) {
      const s = (w.length * m) / (count + 1)
      let k = 1
      while (k < w.pts.length - 1 && arc[k] < s) k++
      const [ax, ay, az] = w.pts[k - 1]
      const [bx, by, bz] = w.pts[k]
      const f = (s - arc[k - 1]) / (arc[k] - arc[k - 1])
      const px = ax + (bx - ax) * f, py = ay + (by - ay) * f, pz = az + (bz - az) * f
      const fwd = Math.atan2(bz - az, bx - ax)
      const dests = new Map()
      for (const [R, extra, angle] of [[ra, s, fwd + Math.PI], [rb, w.length - s, fwd]]) {
        for (const t of R) {
          const b = dests.get(t.town)
          if (b === undefined || t.dist + extra < b.dist) dests.set(t.town, { town: t.town, dist: t.dist + extra, angle })
        }
      }
      const sorted = [...dests.values()].sort((p, q) => p.dist - q.dist)
      const want = wanted(r)
      const picked = fill([fwd + Math.PI, fwd].map((a) => sorted.find((t) => t.angle === a)).filter((t) => t !== undefined), sorted, want)
      const turn = m % 2 === 0 ? 0.5 : -0.5
      const joined = trailsAt(px, pz).some((a) => Math.sin(a - fwd) * turn > 0)
      const [x, z] = post(px, py, pz, fwd + (joined ? -turn : turn) * Math.PI)
      signs.push({ node: -1, way: w.id, x, z, seed: hash32(seed, 3589, cm(px), cm(pz)), boards: picked.map((t) => ({ town: t.town, dist: t.dist, angle: t.angle })) })
    }
  }
  return signs
}
