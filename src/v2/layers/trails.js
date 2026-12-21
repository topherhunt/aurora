// The trails from the cave mouths (design/39-caves.md §2), the labyrinths' gates (DESIGN.md §41), the castles' ramps and the leafkin's hollows to the road web: the given paths (world-v4/plan.json `paths`), each set out square from its door and joined to the road or trail it ends at. Half a road wide. Three-free and a pure function of its inputs, like the roads.
import { smoothstep } from '../../sim/mathx.js'
import { MOUTH } from '../caves/sites.js'
import { TOWN, clearingY } from './towns.js'
import { ROAD, nearestOnLine } from './roads.js'

export const TRAIL = {
  width: ROAD.width / 2,
  feather: 3,
  // Metres out from the foot it runs straight, square to the arch, before it turns: past the notch's floor and the approach clefts.js keeps clear.
  straight: 10,
  // Its own points start this far past the straight, and a trail shorter than both together runs straight from its foot to its end.
  turn: 4,
  // Metres between the points it is relaxed at, over `smooth` passes, and between the points it is laid at.
  dense: 4,
  smooth: 8,
  spacing: 6,
  ySigma: 6,
}

// A cave mouth's trail is pinned from half a metre short of the wall, so the dirt runs up to the arch, and straight out across the floor to the approach, level all the way.
export const mouthFoot = (m, out) => ({ pins: [out(0.5 - MOUTH.wall), out(MOUTH.floorOut - MOUTH.wall)], level: MOUTH.floorOut - 0.5 })
/** The foot of a trail that starts at its door. */
export const doorFoot = (m, out) => ({ pins: [out(0)], level: 0 })

/**
 * The laid trails in the paths' order, `[{ kind, k, record, trail }]`. `ends` gives each path's `a` the door it leaves, `{ kind, k, prefix, id, x, z, nx, nz, y, foot }`: its foot, the unit out of it, and
 * `foot(m, out)` the pinned points it leaves from and the metres along them held level at `m.y`. `trail` is `{ mouth, record, length, onto }`, `onto` 'road', 'town' or the record it joins, which is always an earlier path's. `lines` are roadLines'.
 */
export function layTrails({ paths, ends, lines, towns, surface }) {
  const out = []
  for (const path of paths) {
    const m = ends.get(path.a)
    if (m === undefined) throw new Error(`layTrails: ${path.id} leaves ${path.a}, which is no place`)
    const given = Array.from({ length: path.pts.length / 3 }, (_, i) => path.pts.slice(i * 3, i * 3 + 3))
    const join = joinOf(given, lines, out, towns, surface)
    const line = lineOf(m, given, join.p)
    const s = [0]
    for (let i = 1; i < line.length; i++) s.push(s[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
    const ys = heightsOf(line, s, m.y, m.foot(m, () => null).level + 1e-6, join.p[1], surface)
    const id = `${m.prefix}${m.k}`
    out.push({ kind: m.kind, k: m.k, record: { id, feather: TRAIL.feather, pts: line.map(([x, z], i) => [x, ys[i], z, TRAIL.width]) }, trail: { mouth: m.id, record: id, length: s.at(-1), onto: join.onto } })
  }
  return out
}

// Where a path ends: the clearing's edge of a town whose middle it reaches, else the nearest point of the nearest road or trail laid before it.
function joinOf(given, lines, laid, towns, surface) {
  const [x, , z] = given.at(-1)
  let best = null
  const over = (pts, onto) => { const q = nearestOnLine(pts, x, z); if (best === null || q.d < best.d) best = { d: q.d, p: q.p, onto } }
  for (const { pts } of lines) over(pts, 'road')
  for (const { record } of laid) over(record.pts, record.id)
  const C = TOWN.clearing, t = towns.find((q) => Math.hypot(best.p[0] - q.x, best.p[2] - q.z) < C.r)
  if (t === undefined) return best
  const [ax, , az] = [...given].reverse().find((p) => Math.hypot(p[0] - t.x, p[2] - t.z) > C.r + 1)
  const d = Math.hypot(ax - t.x, az - t.z)
  return { p: [t.x + ((ax - t.x) / d) * C.r, clearingY(surface, t.x, t.z), t.z + ((az - t.z) / d) * C.r], onto: 'town' }
}

// The trail's plan as [x, z, pinned]: its foot, the straight, the path's own points and its end, relaxed toward the neighbours' mean with the pins held.
function lineOf(m, given, end) {
  const { pins } = m.foot(m, (s) => [m.x + m.nx * s, m.z + m.nz * s])
  const near = TRAIL.straight + TRAIL.turn, off = (p) => Math.hypot(p[0] - m.x, p[2] - m.z)
  const pts = pins.map((p) => [...p, true])
  if (off(end) > near) {
    pts.push([m.x + m.nx * TRAIL.straight, m.z + m.nz * TRAIL.straight, true])
    const from = given.findIndex((p) => off(p) > near)
    if (from >= 0) for (const p of given.slice(from, -1)) if (Math.hypot(p[0] - end[0], p[2] - end[2]) > TRAIL.spacing) pts.push([p[0], p[2], false])
  }
  pts.push([end[0], end[2], true])
  const dense = [pts[0]]
  for (let k = 1; k < pts.length; k++) {
    const [px, pz] = pts[k - 1], [qx, qz, pin] = pts[k]
    const n = Math.max(1, Math.ceil(Math.hypot(qx - px, qz - pz) / TRAIL.dense))
    for (let i = 1; i <= n; i++) dense.push([px + ((qx - px) * i) / n, pz + ((qz - pz) * i) / n, i === n && pin])
  }
  for (let it = 0; it < TRAIL.smooth; it++) {
    for (let k = 1; k < dense.length - 1; k++) {
      if (dense[k][2]) continue
      for (const c of [0, 1]) dense[k][c] = 0.5 * dense[k][c] + 0.25 * (dense[k - 1][c] + dense[k + 1][c])
    }
  }
  const laid = [dense[0]]
  let acc = 0
  for (let k = 1; k < dense.length; k++) {
    acc += Math.hypot(dense[k][0] - dense[k - 1][0], dense[k][1] - dense[k - 1][1])
    const pin = dense[k][2]
    if (!pin && acc < TRAIL.spacing) continue
    if (pin && acc < TRAIL.spacing / 2 && !laid.at(-1)[2]) laid.pop()
    laid.push(dense[k])
    acc = 0
  }
  return laid
}

// Heights off the ground at each point of `line`, `s` its arc: Gaussian-averaged along the trail, level at `y0` up to `floorEnd` and easing into `y1` at the junction.
function heightsOf(line, s, y0, floorEnd, y1, surface) {
  const last = line.length - 1, ease = 2 * TRAIL.ySigma
  const raw = line.map(([x, z], k) => (k === last ? y1 : s[k] <= floorEnd ? y0 : surface(x, z)))
  return raw.map((y, k) => {
    if (s[k] <= floorEnd || k === last) return y
    let sum = 0, wsum = 0
    for (let i = 0; i <= last; i++) {
      const d = (s[i] - s[k]) / TRAIL.ySigma
      if (Math.abs(d) > 3) continue
      const wt = Math.exp(-0.5 * d * d)
      sum += raw[i] * wt
      wsum += wt
    }
    return y1 + (sum / wsum - y1) * smoothstep(0, ease, s[last] - s[k])
  })
}
