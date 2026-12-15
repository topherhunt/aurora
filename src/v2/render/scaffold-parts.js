// What render/palisades.js draws and walks of a scaffold labyrinth's tower (layers/scaffold.js; design/41-palisade-labyrinths.md, "The scaffold tower"): its plank bays and ladders as fixtures, its nets as one mesh of rope rods, and its spans, ladders and net crossings for the walker, the teleport and the hands. All read the ground through the `ground(x, z)` they are handed.
import THREE from '../../three-instance.js'
import { POST } from '../../props/palisade.js'
import { LAYER } from '../../textures.js'
import { mulberry32 } from '../../sim/mathx.js'
import { PLANK, SCAFFOLD, SIDES, bayPoint, frameOf, inHatch, ladderSpots, levelY, postsAt, sidePoint } from '../layers/scaffold.js'

const N = SCAFFOLD.bays
const B = SCAFFOLD.bay
// The ladder's rails stand this far over the floor they serve, the handhold for stepping off (render/palisades.js LADDER_OVER).
export const OVER = 1
// Metres either side of a net wall's line that stop her, and a plank's thickness, and a net floor's.
export const WALL_R = 0.12
export const PLANK_THICK = 0.18
export const NET_THICK = 0.04
// The nets' ropes: metres between a floor's strands (a whole share of a bay, so one runs along every lattice line), the rows up a wall, a rope's radius, its sides, and its shade. A strand's middle hangs `sunk` under the floor's top, and the strands across it `cross` lower, so crossings do not fight over depth.
export const NET = { strand: 0.3, rows: 5, radius: 0.017, sides: 5, sunk: 0.016, cross: 0.008, shade: 1.15 }
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _up = new THREE.Vector3(0, 1, 0)
const _f = [0, 0, 0, 0]
const _pt = [0, 0]

// The world unit of side d of a bay, in the scaffold's frame u, v.
const sideWorld = (sc, d) => [SIDES[d][0] * sc.ux + SIDES[d][1] * sc.vx, SIDES[d][0] * sc.uz + SIDES[d][1] * sc.vz]

/** A bay's plank deck `half` square with a hatch cut at its +x edge, its top on y = 0, in the post's attributes (props/palisade.js): `hatch` = [near, far] metres in from that edge, `hatchHalf` either side of its middle. */
export function buildHatchDeck(half, hatch, hatchHalf, seed = 1) {
  const rand = mulberry32(seed * 104729 + 11)
  const thick = 0.06
  const slab = (x0, x1, z0, z1) => [new THREE.BoxGeometry(x1 - x0 - 0.012, thick, z1 - z0 - 0.012), [(x0 + x1) / 2, -thick / 2, (z0 + z1) / 2], LAYER.TIMBER_HEWN, 0.75 + 0.25 * rand()]
  const x1 = half - hatch[1], x2 = half - hatch[0]
  const parts = [slab(-half, x1, -half, half), slab(x1, x2, hatchHalf, half), slab(x1, x2, -half, -hatchHalf), slab(x2, half, -half, half), [new THREE.BoxGeometry(0.1, 0.12, 2 * half), [-half * 0.55, -thick - 0.06, 0], LAYER.TIMBER_BEAM, 0.7]]
  const pos = [], nrm = [], uv = [], layer = [], col = []
  for (const [g0, [ox, oy, oz], l, shade] of parts) {
    const g = g0.toNonIndexed()
    g.translate(ox, oy, oz)
    const p = g.getAttribute('position'), n = g.getAttribute('normal')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
      pos.push(x, y, z)
      nrm.push(n.getX(i), n.getY(i), n.getZ(i))
      if (ay >= ax && ay >= az) uv.push(x / POST.texMetres, z / POST.texMetres)
      else if (ax >= az) uv.push(z / POST.texMetres, y / POST.texMetres)
      else uv.push(x / POST.texMetres, y / POST.texMetres)
      layer.push(l)
      col.push(shade, shade * 0.95, shade * 0.9)
    }
    g0.dispose()
    g.dispose()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('uvProj', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('texLayer', new THREE.Float32BufferAttribute(layer, 1))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeBoundingSphere()
  return g
}

/** The scaffold's ladders as records for Palisades.ladderAt and rungAt: `x, z` her climbing spot, `ux, uz` the unit out of the ladder's face (toward her), `px, pz` its plane's middle, `exitX, exitZ` where the top steps her off, `bottom` and `top` the floors it joins, `ground` whether its foot is on the ground. */
export function scaffoldLadders(sc, ground) {
  return sc.ladders.map((ld) => {
    const sp = (ld.spots ??= ladderSpots(sc, ld))
    return {
      x: sp.foot[0], z: sp.foot[1], ux: -sp.face[0], uz: -sp.face[1], px: sp.plane[0], pz: sp.plane[1], exitX: sp.exit[0], exitZ: sp.exit[1],
      bottom: ld.l === 0 ? ground(sp.foot[0], sp.foot[1]) : levelY(sc, ground, ld.l), top: levelY(sc, ground, ld.l + 1), ground: ld.l === 0,
    }
  })
}

/** The height the scaffold's posts stand to: the rails' tops on the plank ladder. */
export const postTop = (sc, ground) => levelY(sc, ground, PLANK) + OVER

/** Whether (x, y, z) is on the plank: over its square, her feet no more than a stride under its top. */
export function onPlank(sc, ground, x, y, z) {
  frameOf(sc, x, z, _f)
  return Math.abs(_f[0]) <= (N * B) / 2 && Math.abs(_f[1]) <= (N * B) / 2 && y >= levelY(sc, ground, PLANK) - 0.3
}

/** Stone spans of the scaffold on (x, z), each handed to `put(bottom, top, sheer)`; `g` is the ground there and `postR` the posts' collision radius. The posts and net walls are sheer, the floors and plank are not, and a ladder's hatch is no floor. */
export function scaffoldSpans(sc, ground, x, z, g, postR, put) {
  frameOf(sc, x, z, _f)
  const a = _f[0], b = _f[1], half = (N * B) / 2
  const plank = levelY(sc, ground, PLANK)
  for (const [px, pz] of (sc._posts ??= postsAt(sc))) if ((x - px) ** 2 + (z - pz) ** 2 < postR * postR) put(g - POST.bury, plank + OVER, true)
  if (Math.abs(a) > half + WALL_R || Math.abs(b) > half + WALL_R) return
  const i = Math.min(N - 1, Math.max(0, Math.floor(a / B + N / 2))), j = Math.min(N - 1, Math.max(0, Math.floor(b / B + N / 2)))
  const inside = Math.abs(a) <= half && Math.abs(b) <= half
  const p = Math.round(a / B + N / 2), q = Math.round(b / B + N / 2)
  const onI = Math.abs(a - (p - N / 2) * B) < WALL_R, onJ = Math.abs(b - (q - N / 2) * B) < WALL_R
  for (let l = 1; l <= SCAFFOLD.floors; l++) {
    const y = levelY(sc, ground, l)
    if (inside && sc.floor[l][i * N + j] && !inHatch(sc, l, i, j, a, b)) put(y - NET_THICK, y, false)
    if ((onI && sc.walls[l][p * N + j]) || (onJ && sc.walls[l][(N + 1) * N + q * N + i])) put(y - 0.02, y + SCAFFOLD.wall, true)
  }
  if (inside && !inHatch(sc, PLANK, i, j, a, b)) put(plank - PLANK_THICK, plank, false)
}

/** The rope's places: `coil` [x, z] on the plank, `hang` [x, z] out past the plank's edge where it falls, `top` the plank's height, `bottom` the ground at `hang`. */
export function scaffoldRope(sc, ground) {
  const { i, j, d } = sc.rope
  const coil = sidePoint(sc, i, j, d, SCAFFOLD.ropeIn, [0, 0]), hang = sidePoint(sc, i, j, d, -SCAFFOLD.ropeOut, [0, 0])
  return { coil, hang, top: levelY(sc, ground, PLANK), bottom: ground(hang[0], hang[1]) }
}

/** Maze scaffold `sc`'s fixtures standing on `ground`, each handed to `put(kind, matrix)`: a plank deck per bay (the hatch bays' cut), each ladder, and the rope's coil or, once dropped (`ropeDown`), its hanging length. */
export function poseScaffold(sc, ground, put, ropeDown) {
  const plank = levelY(sc, ground, PLANK)
  const yawOf = (dx, dz) => _q.setFromAxisAngle(_up, Math.atan2(-dz, dx))
  const hatches = new Map(sc.ladders.filter((ld) => ld.l === SCAFFOLD.floors).map((ld) => [ld.i * N + ld.j, ld]))
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      bayPoint(sc, i, j, 0, 0, _pt)
      const ld = hatches.get(i * N + j)
      if (ld === undefined) put('scaffoldDecks', _m.compose(_p.set(_pt[0], plank, _pt[1]), yawOf(sc.ux, sc.uz), _s.set(1, 1, 1)))
      else {
        const [dx, dz] = sideWorld(sc, ld.d)
        put('hatchDecks', _m.compose(_p.set(_pt[0], plank, _pt[1]), yawOf(dx, dz), _s.set(1, 1, 1)))
      }
    }
  }
  for (const l of scaffoldLadders(sc, ground)) {
    _q.setFromAxisAngle(_up, Math.atan2(-l.uz, l.ux) + Math.PI / 2)
    put('rungs', _m.compose(_p.set(l.px, l.bottom, l.pz), _q, _s.set(1, (l.top + OVER - l.bottom) / (SCAFFOLD.rise + OVER), 1)))
  }
  const r = scaffoldRope(sc, ground)
  if (!ropeDown) put('coils', _m.makeTranslation(r.coil[0], plank, r.coil[1]))
  else put('ropes', _m.compose(_p.set(r.hang[0], r.bottom, r.hang[1]), _q.identity(), _s.set(1, r.top + 0.15 - r.bottom, 1)))
}

/** The scaffold's nets in its frame, by level 1..floors: `floors[l]` the netted rectangles [a0, a1, b0, b1] with the hatches' holes left out, `holes[l]` those holes, and `walls[l]` the walls { onA, line, lo, hi }, standing on a = line from b = lo to hi when `onA`, else on b = line along a. Memoized on `sc`. */
export function netPanels(sc) {
  if (sc._panels !== undefined) return sc._panels
  const floors = [[]], holes = [[]], walls = [[]]
  const h = B / 2
  for (let l = 1; l <= SCAFFOLD.floors; l++) {
    const F = sc.floor[l], W = sc.walls[l]
    floors[l] = []
    holes[l] = []
    walls[l] = []
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        if (!F[i * N + j]) continue
        const ca = (i - (N - 1) / 2) * B, cb = (j - (N - 1) / 2) * B
        const ld = sc.ladders.find((k) => k.l + 1 === l && k.i === i && k.j === j)
        if (ld === undefined) {
          floors[l].push([ca - h, ca + h, cb - h, cb + h])
          continue
        }
        const [ea, eb] = SIDES[ld.d], [near, far] = SCAFFOLD.hatch, c = SCAFFOLD.hatchHalf
        // (p, q) runs toward the hatch's edge and across it.
        const rect = (p0, p1, q0, q1) => {
          const a0 = ca + ea * p0 - eb * q0, a1 = ca + ea * p1 - eb * q1, b0 = cb + eb * p0 + ea * q0, b1 = cb + eb * p1 + ea * q1
          return [Math.min(a0, a1), Math.max(a0, a1), Math.min(b0, b1), Math.max(b0, b1)]
        }
        floors[l].push(rect(-h, h - far, -h, h), rect(h - far, h - near, c, h), rect(h - far, h - near, -h, -c), rect(h - near, h, -h, h))
        holes[l].push(rect(h - far, h - near, -c, c))
      }
    }
    for (let e = 0; e < W.length; e++) {
      if (!W[e]) continue
      const onA = e < (N + 1) * N, k = onA ? e : e - (N + 1) * N
      const lo = ((k % N) - N / 2) * B
      walls[l].push({ onA, line: (Math.floor(k / N) - N / 2) * B, lo, hi: lo + B })
    }
  }
  sc._panels = { floors, holes, walls }
  return sc._panels
}

// [lo, hi] intervals merged where they touch, so a rope runs unbroken across the bays it crosses.
function joined(spans) {
  const out = []
  for (const [lo, hi] of spans.sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1]
    if (last !== undefined && lo <= last[1] + 1e-6) last[1] = Math.max(last[1], hi)
    else out.push([lo, hi])
  }
  return out
}

/** Every rope of the scaffold's nets standing on `ground`, each handed to `put(a0, y0, b0, a1, y1, b1)` in the frame: the floors' strands both ways and round the hatches' holes, the walls' rows and uprights. */
export function netRopes(sc, ground, put) {
  const { floors, holes, walls } = netPanels(sc)
  const half = (N * B) / 2, strands = Math.round((N * B) / NET.strand), perBay = Math.round(B / NET.strand)
  const on = (v, lo, hi) => v > lo - 1e-6 && v < hi + 1e-6
  for (let l = 1; l <= SCAFFOLD.floors; l++) {
    const y = levelY(sc, ground, l), ya = y - NET.sunk, yb = ya - NET.cross
    for (let k = 0; k <= strands; k++) {
      const at = k * NET.strand - half
      for (const [lo, hi] of joined(floors[l].filter((r) => on(at, r[2], r[3])).map((r) => [r[0], r[1]]))) put(lo, ya, at, hi, ya, at)
      for (const [lo, hi] of joined(floors[l].filter((r) => on(at, r[0], r[1])).map((r) => [r[2], r[3]]))) put(at, yb, lo, at, yb, hi)
    }
    for (const [a0, a1, b0, b1] of holes[l]) {
      put(a0, ya, b0, a1, ya, b0)
      put(a0, ya, b1, a1, ya, b1)
      put(a0, yb, b0, a0, yb, b1)
      put(a1, yb, b0, a1, yb, b1)
    }
    for (const onA of [true, false]) {
      for (let k = 0; k <= N; k++) {
        const line = k * B - half, here = walls[l].filter((w) => w.onA === onA && Math.abs(w.line - line) < 1e-6)
        for (const [lo, hi] of joined(here.map((w) => [w.lo, w.hi]))) {
          for (let r = 1; r <= NET.rows; r++) {
            const yr = y + (SCAFFOLD.wall * r) / NET.rows
            if (onA) put(line, yr, lo, line, yr, hi)
            else put(lo, yr, line, hi, yr, line)
          }
        }
        // The uprights stand off the rows by the strands' own step; a post stands at each end of a wall.
        for (const w of here) {
          for (let s = 1; s < perBay; s++) {
            const t = w.lo + s * NET.strand
            if (onA) put(line + NET.cross, yb, t, line + NET.cross, y + SCAFFOLD.wall, t)
            else put(t, yb, line + NET.cross, t, y + SCAFFOLD.wall, line + NET.cross)
          }
        }
      }
    }
  }
}

/** One geometry of every net rope in `scaffolds` (their `sc`s) standing on `ground`, in the post's attributes (props/palisade.js) but indexed: an open NET.sides-sided rod each, the tile's grain along it. `{ geometry, count }` with `count` the ropes, or count 0 and no geometry. */
export function netGeometry(scaffolds, ground) {
  const pos = [], nrm = [], uv = [], index = []
  const K = NET.sides, girth = 2 * Math.PI * NET.radius
  const p = new THREE.Vector3(), q = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3(), r = new THREE.Vector3()
  let count = 0
  for (const sc of scaffolds) {
    const world = (out, a, y, b) => out.set(sc.cx + sc.ux * a + sc.vx * b, y, sc.cz + sc.uz * a + sc.vz * b)
    netRopes(sc, ground, (a0, y0, b0, a1, y1, b1) => {
      world(p, a0, y0, b0)
      world(q, a1, y1, b1)
      const len = t.subVectors(q, p).length()
      t.divideScalar(len)
      n.set(0, 1, 0)
      if (Math.abs(t.y) > 0.9) n.set(1, 0, 0)
      m.crossVectors(t, n).normalize()
      n.crossVectors(m, t)
      const base = pos.length / 3, u0 = (count * 0.37) % 1
      // K + 1 round each end: the seam's two vertices differ in v.
      for (let s = 0; s <= K; s++) {
        const a = (2 * Math.PI * s) / K
        r.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(m, Math.sin(a))
        for (const [end, u] of [[p, u0], [q, u0 + len / POST.texMetres]]) {
          pos.push(end.x + r.x * NET.radius, end.y + r.y * NET.radius, end.z + r.z * NET.radius)
          nrm.push(r.x, r.y, r.z)
          uv.push(u, (girth * s) / K / POST.texMetres)
        }
      }
      for (let s = 0; s < K; s++) {
        const k = base + 2 * s
        index.push(k, k + 1, k + 3, k, k + 3, k + 2)
      }
      count++
    })
  }
  if (count === 0) return { geometry: null, count: 0 }
  const verts = pos.length / 3, col = new Float32Array(verts * 3)
  for (let i = 0; i < verts; i++) col.set([NET.shade, NET.shade * 0.95, NET.shade * 0.9], i * 3)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  geometry.setAttribute('uvProj', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('texLayer', new THREE.Float32BufferAttribute(new Float32Array(verts).fill(LAYER.TIMBER_BEAM), 1))
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geometry.setIndex(index)
  geometry.computeBoundingSphere()
  return { geometry, count }
}

/** Where the segment from (ax, ay, az) to (bx, by, bz) first meets a net or the plank of the scaffold, as a share of it, or Infinity: each net a solid sheet between its ropes, open at the pits, the hatches' holes and over the walls' tops. */
export function scaffoldCross(sc, ground, ax, ay, az, bx, by, bz) {
  const half = (N * B) / 2
  frameOf(sc, ax, az, _f)
  const a0 = _f[0], b0 = _f[1]
  frameOf(sc, bx, bz, _f)
  const da = _f[0] - a0, db = _f[1] - b0, dy = by - ay
  if (Math.min(a0, a0 + da) > half || Math.max(a0, a0 + da) < -half || Math.min(b0, b0 + db) > half || Math.max(b0, b0 + db) < -half) return Infinity
  const bay = (v) => Math.min(N - 1, Math.max(0, Math.floor(v / B + N / 2)))
  let best = Infinity
  for (let l = 1; l <= PLANK; l++) {
    const top = levelY(sc, ground, l), under = top - (l === PLANK ? PLANK_THICK : NET_THICK)
    let t = Infinity
    if (dy < 0 && by < top && ay > under) t = Math.max(0, (top - ay) / dy)
    else if (dy > 0 && by > under && ay <= under) t = (under - ay) / dy
    if (t >= best) continue
    const a = a0 + da * t, b = b0 + db * t
    if (Math.abs(a) > half || Math.abs(b) > half) continue
    const i = bay(a), j = bay(b)
    if ((l === PLANK || sc.floor[l][i * N + j]) && !inHatch(sc, l, i, j, a, b)) best = t
  }
  for (const onA of [true, false]) {
    const from = onA ? a0 : b0, run = onA ? da : db
    if (run === 0) continue
    for (let k = 0; k <= N; k++) {
      const t = (k * B - half - from) / run
      if (t < 0 || t > 1 || t >= best) continue
      const along = onA ? b0 + db * t : a0 + da * t
      if (Math.abs(along) > half) continue
      const y = ay + dy * t, e = (onA ? 0 : (N + 1) * N) + k * N + bay(along)
      for (let l = 1; l <= SCAFFOLD.floors; l++) {
        const foot = levelY(sc, ground, l)
        if (y >= foot - NET_THICK && y <= foot + SCAFFOLD.wall && sc.walls[l][e]) best = t
      }
    }
  }
  return best
}
