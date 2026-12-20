// Tree felling, three-free (design/50-christmas.md): chop marks, the fall, the heavy drag, loading, raising, sliding and ornament seats. Every function is a pure function of its arguments or a step of a plain state object, so two clients given the same entry agree.
//
// THE CUT FRAME. A felled tree's pose is { x, y, z, qx, qy, qz, qw }: the world position of its CUT POINT (the trunk axis `STUMP_H` over the ground it stood on) and the rotation of its trunk. In the cut frame +y runs up the trunk and a model point (mx, my, mz) of the bank's unscaled tree is at (mx * scale, my * scale * stretch - cut, mz * scale), `box(look).cut` being the scaled model height of the cut. `shrink` scales it all about the cut point.
//
// BEARINGS are the angle b of the horizontal direction (sin b, cos b) in (x, z).

import { PLACEMENT } from './layers/forest.js'

const TAU = Math.PI * 2

// ---- keys and units ---------------------------------------------------------

/** A trunk's place in centimetres, base 36: the id of a tree on every client. Take it from `Trees.smallTreeNear`, which keys the unrounded place. */
export const treeKey = (x, z) => `${Math.round(x * 100).toString(36)}_${Math.round(z * 100).toString(36)}`

/** The centimetre-rounded place a key names. */
export function parseTreeKey(key) {
  const m = /^(-?[0-9a-z]+)_(-?[0-9a-z]+)$/.exec(key)
  if (!m) throw new Error(`felling: bad tree key ${JSON.stringify(key)}`)
  return { x: parseInt(m[1], 36) / 100, z: parseInt(m[2], 36) / 100 }
}

let UNITS = []

/** The bank's per-variant unit tree: [{ name, height, crownBase, crownRadius, trunkRadius, profile: { y, radius } }], registered by `Trees` at construction. */
export function setUnits(list) {
  for (const u of list) {
    for (const k of ['height', 'crownBase', 'crownRadius', 'trunkRadius']) if (!(u[k] > 0)) throw new Error(`felling.setUnits: ${u.name} has no ${k}`)
    if (!u.profile || u.profile.y.length < 2 || u.profile.radius.length !== u.profile.y.length) throw new Error(`felling.setUnits: ${u.name} has no trunk profile`)
  }
  UNITS = list
}

function unit(variant) {
  const u = UNITS[variant]
  if (!u) throw new Error(`felling: no unit tree for variant ${variant}; Trees registers them`)
  return u
}

// ---- sizes -------------------------------------------------------------------

/** Pines only, one in a thousand, 2 to 4 m from the ground. */
export const SMALL = { odds: 0.001, height: [2, 4] }

/** Metres of trunk a cut leaves standing. */
export const STUMP_H = 0.15

/** An ornament counts as on a bough within this many metres of its face. */
export const SEAT_M = 0.05

/** The look of a small tree from its height draw and its stretch: { variant, scale, stretch, height }, standing with only PLACEMENT.sink of trunk buried. */
export function smallLook(variant, hRoll, stretch) {
  const height = SMALL.height[0] + hRoll * (SMALL.height[1] - SMALL.height[0])
  const scale = height / (unit(variant).height * stretch - PLACEMENT.sink)
  return { variant, scale, stretch, height }
}

/** The one agreed size of a tree of `look` { variant, scale, stretch }, all metres. */
export function box(look) {
  const u = unit(look.variant)
  const k = look.scale * look.stretch
  const foot = PLACEMENT.sink * look.scale
  const cut = foot + STUMP_H
  const length = u.height * k - cut
  const crown = u.crownRadius * look.scale
  return {
    foot, // scaled model height of the ground
    cut, // scaled model height of the cut
    cutModel: cut / k, // the same, in the unscaled model
    height: u.height * k - foot, // tip over the ground
    length, // cut to tip
    hem: u.crownBase * k - cut, // cut to the first bough (negative: the boughs reach below the cut)
    crown,
    trunk: radiusAt(look, 0),
    // The log's bounding box in the cut frame.
    cx: 0, cy: length / 2, cz: 0, hx: crown, hy: length / 2, hz: crown,
  }
}

/** The trunk's radius at `y` metres over the ground. */
export function radiusAt(look, y) {
  const u = unit(look.variant)
  const k = look.scale * look.stretch
  const m = (y + PLACEMENT.sink * look.scale) / k
  const { y: ys, radius } = u.profile
  if (m <= ys[0]) return radius[0] * look.scale
  for (let i = 1; i < ys.length; i++) {
    if (m <= ys[i]) return (radius[i - 1] + (radius[i] - radius[i - 1]) * ((m - ys[i - 1]) / (ys[i] - ys[i - 1]))) * look.scale
  }
  return radius[radius.length - 1] * look.scale
}

// ---- rotations -----------------------------------------------------------------

const qAxis = (ax, ay, az, a) => { const s = Math.sin(a / 2); return [ax * s, ay * s, az * s, Math.cos(a / 2)] }
const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
/** Rotate (vx, vy, vz) by the unit quaternion q. */
function qRot(q, vx, vy, vz) {
  const [x, y, z, w] = q
  const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx)
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)]
}
const wrap = (a) => a - TAU * Math.round(a / TAU)

/** The pose rotation of a trunk tipped `theta` from upright toward `bearing`. */
export function tilt(bearing, theta) {
  return qAxis(Math.cos(bearing), 0, -Math.sin(bearing), theta)
}

/** Yaw only: the rotation of a standing tree about its trunk. */
export const yawQ = (yaw) => qAxis(0, 1, 0, yaw)

const poseOf = (x, y, z, q) => ({ x, y, z, qx: q[0], qy: q[1], qz: q[2], qw: q[3] })
const quatOf = (p) => [p.qx, p.qy, p.qz, p.qw]

/** `{ theta, bearing }` of a pose's trunk: its angle from upright and where the tip points. */
export function lean(pose) {
  const d = qRot(quatOf(pose), 0, 1, 0)
  return { theta: Math.acos(Math.max(-1, Math.min(1, d[1]))), bearing: Math.atan2(d[0], d[2]) }
}

/** World position of cut-frame point (px, py, pz) of a tree at `pose`, scaled by `shrink` about the cut point. */
export function worldOf(pose, px, py, pz, shrink = 1) {
  const r = qRot(quatOf(pose), px * shrink, py * shrink, pz * shrink)
  return [pose.x + r[0], pose.y + r[1], pose.z + r[2]]
}

/** The log's box centre in the world. */
export function boxCentre(look, pose, shrink = 1) {
  const b = box(look)
  return worldOf(pose, b.cx, b.cy, b.cz, shrink)
}

// ---- the chop ------------------------------------------------------------------

export const CHOP = { size: 0.12, grow: 1.2, extra: 2, miss: 1.0 }

/** Chops a tree takes in total: round(its height in metres) + 2. */
export const chopsNeeded = (look) => Math.round(box(look).height) + CHOP.extra

export const chopNew = () => ({ n: 0, marks: [] })

/** The lasting entry's data: `[n, y, bearing, size, ...]` per mark. */
export function chopToData(s) {
  const d = [s.n]
  for (const m of s.marks) d.push(m.y, m.bearing, m.size)
  return d
}

export function chopFromData(d) {
  if (!Array.isArray(d) || d.length < 1 || (d.length - 1) % 3 !== 0) throw new Error('felling.chopFromData: bad chop data')
  const marks = []
  for (let i = 1; i < d.length; i += 3) marks.push({ y: d[i], bearing: d[i + 1], size: d[i + 2] })
  return { n: d[0], marks }
}

/**
 * Where a sword stroke from `a` to `b` (world points) first meets the trunk of the tree standing at `base` { x, z, y: ground }: { y over the ground, bearing from the trunk axis to the contact }, or null for a miss, or for a stroke that meets only the part under the ground or above the tip.
 */
export function strokeContact(look, base, a, b) {
  const h = box(look).height
  const STEPS = 48
  const inside = (t) => {
    const y = a[1] + (b[1] - a[1]) * t - base.y
    if (y < 0 || y > h) return false
    const dx = a[0] + (b[0] - a[0]) * t - base.x, dz = a[2] + (b[2] - a[2]) * t - base.z
    return Math.hypot(dx, dz) <= radiusAt(look, y)
  }
  let lo = -1
  for (let i = 0; i <= STEPS; i++) {
    if (inside(i / STEPS)) { lo = i; break }
  }
  if (lo < 0) return null
  let t1 = lo / STEPS, t0 = Math.max(0, (lo - 1) / STEPS)
  if (lo > 0) for (let i = 0; i < 12; i++) { const m = (t0 + t1) / 2; if (inside(m)) t1 = m; else t0 = m }
  const dx = a[0] + (b[0] - a[0]) * t1 - base.x, dz = a[2] + (b[2] - a[2]) * t1 - base.z
  return { y: a[1] + (b[1] - a[1]) * t1 - base.y, bearing: Math.atan2(dx, dz) }
}

/** Which mark a contact lands on, or -1: within one mark size in height and along the bark. */
function markAt(look, s, c) {
  let best = -1, bestD = Infinity
  const r = radiusAt(look, c.y)
  for (let i = 0; i < s.marks.length; i++) {
    const m = s.marks[i]
    const dy = Math.abs(c.y - m.y)
    const arc = Math.abs(wrap(c.bearing - m.bearing)) * r
    if (dy > m.size * CHOP.miss || arc > m.size * CHOP.miss) continue
    const d = dy * dy + arc * arc
    if (d < bestD) { bestD = d; best = i }
  }
  return best
}

/** Where a tree with these marks falls: away from the chopped side, the marks' size-weighted mean. */
export function fallBearing(s) {
  if (s.marks.length === 0) throw new Error('felling.fallBearing: no marks')
  let sx = 0, sz = 0
  for (const m of s.marks) { sx += Math.sin(m.bearing) * m.size; sz += Math.cos(m.bearing) * m.size }
  const last = s.marks[s.marks.length - 1].bearing
  return Math.hypot(sx, sz) < 1e-6 ? last + Math.PI : Math.atan2(-sx, -sz)
}

/**
 * One chop at contact { y, bearing }: a hit on a mark grows it 20%, any other opens a new mark. Returns { state, mark, grew, felled, bearing } with a new `state`; `felled` once the total reaches `chopsNeeded`, `bearing` then being the fall's.
 */
export function chop(state, contact, look) {
  const marks = state.marks.map((m) => ({ ...m }))
  let at = markAt(look, state, contact)
  const grew = at >= 0
  if (grew) marks[at].size *= CHOP.grow
  else { marks.push({ y: contact.y, bearing: contact.bearing, size: CHOP.size }); at = marks.length - 1 }
  const next = { n: state.n + 1, marks }
  const felled = next.n >= chopsNeeded(look)
  return { state: next, mark: at, grew, felled, bearing: felled ? fallBearing(next) : null }
}

// ---- the fall --------------------------------------------------------------------

const LIE = { base: 0.25, tip: 0.03, bounce: 0.1, hop: 0.35, settle: 0.7 }

/** Seconds from the first lean to the landing. */
export const fallSeconds = (look) => 0.9 + 0.22 * box(look).length

/**
 * The pose a log of `look` rests in when felled from its stump at (x, z) toward `bearing`, its butt on the boughs and its tip on the ground there: the lasting entry of a `lie`, and of a `fall` too, whose clock plays the way there. `groundAt(x, z)` is this client's ground; peers use the stored numbers.
 */
export function landing(look, x, z, bearing, groundAt) {
  const b = box(look)
  const base = groundAt(x, z) + restHeight(look)
  const fx = Math.sin(bearing), fz = Math.cos(bearing)
  const g = (th) => base + b.length * Math.cos(th) - (groundAt(x + fx * b.length * Math.sin(th), z + fz * b.length * Math.sin(th)) + LIE.tip)
  let lo = 0.3, hi = Math.PI - 0.3
  if (g(lo) <= 0) hi = lo
  else if (g(hi) >= 0) lo = hi
  else for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (g(m) > 0) lo = m; else hi = m }
  return poseOf(x, base, z, tilt(bearing, (lo + hi) / 2))
}

/** The cut point's height over the ground under it when the log lies: it rests on its lowest boughs. */
const restHeight = (look) => radiusAt(look, STUMP_H) + LIE.base * box(look).crown

/**
 * The pose `t` seconds after a `fall` began, a closed form of `t` and the landing alone: a slow start, an accelerating lean, a small bounce of the tip on landing, then still. `lying` is true once it has settled.
 */
export function fallPose(look, landed, t) {
  const { theta, bearing } = lean(landed)
  const T = fallSeconds(look)
  const L = box(look).length
  let th, u = Math.max(0, t) / T
  if (u < 1) th = theta * Math.pow(u, 2.4)
  else {
    th = theta
    const s = t - T
    const a = Math.min(LIE.bounce, 0.35 / L)
    if (s < LIE.hop) th -= a * Math.sin((Math.PI * s) / LIE.hop)
    else if (s < LIE.hop * 1.6) th -= a * 0.3 * Math.sin((Math.PI * (s - LIE.hop)) / (LIE.hop * 0.6))
  }
  const e = Math.min(1, u)
  const y0 = landed.y - restHeight(look) + STUMP_H
  const y = y0 + (landed.y - y0) * e * e * e
  return { ...poseOf(landed.x, y, landed.z, tilt(bearing, th)), lying: t >= T + LIE.hop * 1.6 }
}

// ---- the heavy drag ----------------------------------------------------------------

const DRAG = { w: 7, size: 0.35, zeta: 0.85, ground: 1.6, turn: 3, trail: 0.15, vmax: 2.2 }

/** A dragged log: `landed` is its resting pose. */
export function dragNew(look, landed) {
  const { bearing } = lean(landed)
  return { look, x: landed.x, z: landed.z, bearing, gx: 0, gz: 0, vx: 0, vz: 0, held: false, part: 'trunk', pose: landed }
}

/** Where along the log, in metres from the cut, each grip takes hold. */
function grip(look, part) {
  const b = box(look)
  return part === 'tip' ? b.length * 0.92 : b.length * 0.3
}

/** The heaviness: how slowly the log answers its hand, from the size of the log. */
export const dragRate = (look) => DRAG.w / (1 + box(look).length * DRAG.size)

/**
 * One step of dt seconds. `hand` is { x, z } the hand's ground place, or null once let go; `part` is 'trunk' or 'tip'. A damped mass: the gripped point follows the hand as a spring, slowly for a big log, the far end trails, and the log rests on `groundAt`. Call `dragRelease` when she walks or teleports.
 */
export function dragStep(st, dt, hand, part, groundAt) {
  const w = dragRate(st.look)
  const L = box(st.look).length
  const { theta } = lean(st.pose)
  const s = grip(st.look, part) * Math.sin(Math.max(0.2, theta))
  if (!st.held || st.part !== part) {
    st.gx = st.x + Math.sin(st.bearing) * s
    st.gz = st.z + Math.cos(st.bearing) * s
    st.part = part
    st.held = true
  }
  const n = Math.max(1, Math.ceil(dt / 0.02))
  const h = dt / n
  for (let i = 0; i < n; i++) {
    let ax = -2 * DRAG.zeta * w * st.vx - DRAG.ground * st.vx, az = -2 * DRAG.zeta * w * st.vz - DRAG.ground * st.vz
    if (hand) { ax += w * w * (hand.x - st.gx); az += w * w * (hand.z - st.gz) }
    st.vx += ax * h
    st.vz += az * h
    const sp = Math.hypot(st.vx, st.vz), cap = DRAG.vmax / (1 + L * DRAG.trail)
    if (sp > cap) { st.vx *= cap / sp; st.vz *= cap / sp }
    st.gx += st.vx * h
    st.gz += st.vz * h
  }
  const sp = Math.hypot(st.vx, st.vz)
  if (sp > 0.15) {
    const target = part === 'tip' ? Math.atan2(st.vx, st.vz) : Math.atan2(-st.vx, -st.vz)
    const k = 1 - Math.exp(-dt * (DRAG.turn / (1 + 0.25 * L)) * Math.min(1, sp / 0.6))
    st.bearing += wrap(target - st.bearing) * k
  }
  st.x = st.gx - Math.sin(st.bearing) * s
  st.z = st.gz - Math.cos(st.bearing) * s
  st.pose = landing(st.look, st.x, st.z, st.bearing, groundAt)
  return st.pose
}

/** She walked or teleported: let go. The log coasts to rest under `dragStep(st, dt, null, ...)`. */
export function dragRelease(st) {
  st.held = false
}

// ---- sliding a standing tree --------------------------------------------------------

/** A standing tree slid by its trunk: x, z follow the hand, y the ground. */
export function slideNew(look, x, z, yaw) {
  return { look, x, z, yaw, gx: x, gz: z, vx: 0, vz: 0, pose: poseOf(x, 0, z, yawQ(yaw)) }
}

export function slideStep(st, dt, hand, groundAt) {
  const w = DRAG.w / (1 + box(st.look).height * DRAG.size)
  const n = Math.max(1, Math.ceil(dt / 0.02))
  const h = dt / n
  for (let i = 0; i < n; i++) {
    let ax = -2 * DRAG.zeta * w * st.vx - DRAG.ground * st.vx, az = -2 * DRAG.zeta * w * st.vz - DRAG.ground * st.vz
    if (hand) { ax += w * w * (hand.x - st.gx); az += w * w * (hand.z - st.gz) }
    st.vx += ax * h
    st.vz += az * h
    st.gx += st.vx * h
    st.gz += st.vz * h
  }
  st.x = st.gx
  st.z = st.gz
  st.pose = poseOf(st.x, groundAt(st.x, st.z), st.z, yawQ(st.yaw))
  return st.pose
}

// ---- loading onto a sleigh ------------------------------------------------------------

// spill: how far past the bed's length and width a loaded tree's boughs may hang; wider and they would drag on the ground.
export const LOAD = { maxHeight: 4, seconds: 2, bedReach: 1.2, spill: { length: 1.25, width: 1.5 } }

/** Only trees under 4 m go on a sleigh. */
export const canLoad = (look) => box(look).height < LOAD.maxHeight

/** A sleigh's bed: { x, y, z (centre of its top), yaw (its heading), length, width }. Is the log's box centre over it? */
export function overBed(look, pose, bed, shrink = 1) {
  const c = boxCentre(look, pose, shrink)
  const dx = c[0] - bed.x, dz = c[2] - bed.z
  const along = dx * Math.sin(bed.yaw) + dz * Math.cos(bed.yaw)
  const across = dx * Math.cos(bed.yaw) - dz * Math.sin(bed.yaw)
  return Math.abs(along) <= bed.length / 2 && Math.abs(across) <= bed.width / 2 && Math.abs(c[1] - bed.y) <= LOAD.bedReach
}

export const loadNew = () => ({ u: 0 })

/** Eases `st.u` toward 1 while the tree is over a bed and back to 0 when it is not, over 2 s. */
export function loadStep(st, dt, over) {
  const d = dt / LOAD.seconds
  st.u = over ? Math.min(1, st.u + d) : Math.max(0, st.u - d)
  return st.u
}

const smooth = (u) => u * u * (3 - 2 * u)

/** The pose and shrink at ease `u` between the free log `pose` and its place on `bed`, tip to the rear, shrunk to fit it with LOAD.spill over. */
export function loadPose(look, pose, bed, u) {
  const b = box(look)
  const fit = Math.min(1, (bed.length * LOAD.spill.length) / b.length, (bed.width * LOAD.spill.width) / (2 * b.crown))
  const e = smooth(u)
  const shrink = 1 + (fit - 1) * e
  const bearing = bed.yaw + Math.PI
  const q1 = tilt(bearing, Math.PI / 2)
  const f = [Math.sin(bearing), 0, Math.cos(bearing)]
  const half = (b.length * fit) / 2
  const lift = b.crown * fit * 0.5
  const tx = bed.x - f[0] * half, ty = bed.y + lift, tz = bed.z - f[2] * half
  const q0 = quatOf(pose)
  let dot = q0[0] * q1[0] + q0[1] * q1[1] + q0[2] * q1[2] + q0[3] * q1[3]
  const sg = dot < 0 ? -1 : 1
  const q = [0, 1, 2, 3].map((i) => q0[i] * (1 - e) + q1[i] * sg * e)
  const m = Math.hypot(...q)
  return { pose: poseOf(pose.x + (tx - pose.x) * e, pose.y + (ty - pose.y) * e, pose.z + (tz - pose.z) * e, q.map((v) => v / m)), shrink }
}

// ---- raising -----------------------------------------------------------------------

export const RAISE = { seconds: 7, helpers: 3, lift: 0.07, back: 0.18 }

export const raiseNew = (look, landed) => ({ look, landed, u: 0, done: false })

/** One step with `helpers` hands on the tip. Three or more raise it by themselves over `RAISE.seconds`; fewer lift the tip a little and let it back. */
export function raiseStep(st, dt, helpers) {
  if (st.done) return st.pose
  if (helpers >= RAISE.helpers) st.u = Math.min(1, st.u + dt / RAISE.seconds)
  else {
    const cap = RAISE.lift * helpers
    st.u = st.u > cap ? Math.max(cap, st.u - RAISE.back * dt) : Math.min(cap, st.u + 0.3 * dt)
  }
  const e = smooth(st.u)
  const { theta, bearing } = lean(st.landed)
  const gb = st.landed.y - restHeight(st.look)
  st.pose = poseOf(st.landed.x, st.landed.y + (gb - st.landed.y) * e, st.landed.z, tilt(bearing, theta * (1 - e)))
  st.done = st.u >= 1
  return st.pose
}

/** A raised tree as `Trees.plant` takes it: its cut foot on the ground, so its boughs stand `hem` over it. `yaw` is the tree's own turn. */
export function raisedPlant(look, x, z, yaw) {
  const b = box(look)
  return { x, z, scale: look.scale, sink: b.cut - PLACEMENT.sink * look.scale, look: { variant: look.variant, yaw, stretch: look.stretch } }
}

// ---- ornaments ----------------------------------------------------------------------

/** The triangles (9 floats each) of a geometry's crown: every triangle whose texLayer is not `skipLayer`, the bark's. */
export function crownTriangles(position, index, texLayer, skipLayer) {
  const out = []
  for (let i = 0; i < index.length; i += 3) {
    if (texLayer[index[i]] === skipLayer) continue
    for (let c = 0; c < 3; c++) out.push(position[index[i + c] * 3], position[index[i + c] * 3 + 1], position[index[i + c] * 3 + 2])
  }
  return new Float32Array(out)
}

/** The height of the lowest crown face straight over (x, z) in the tree's unscaled frame, or null under open sky. */
export function crownUnder(tris, x, z) {
  let low = null
  for (let o = 0; o < tris.length; o += 9) {
    const ax = tris[o], az = tris[o + 2], bx = tris[o + 3] - ax, bz = tris[o + 5] - az, cx = tris[o + 6] - ax, cz = tris[o + 8] - az
    const det = bx * cz - cx * bz
    if (Math.abs(det) < 1e-9) continue
    const u = ((x - ax) * cz - cx * (z - az)) / det, v = (bx * (z - az) - (x - ax) * bz) / det
    if (u < 0 || v < 0 || u + v > 1) continue
    const y = tris[o + 1] + u * (tris[o + 4] - tris[o + 1]) + v * (tris[o + 7] - tris[o + 1])
    if (low === null || y < low) low = y
  }
  return low
}

const CELL = 0.3
const cellKey = (i, j, k) => `${i},${j},${k}`

/** A spatial index over crown triangles in the tree's unscaled frame. */
export function ornamentIndex(tris) {
  if (tris.length === 0 || tris.length % 9 !== 0) throw new Error('felling.ornamentIndex: triangles are 9 floats each')
  const cells = new Map()
  for (let t = 0; t < tris.length / 9; t++) {
    const o = t * 9
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    for (let v = 0; v < 3; v++) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], tris[o + v * 3 + a]); hi[a] = Math.max(hi[a], tris[o + v * 3 + a]) }
    for (let i = Math.floor(lo[0] / CELL); i <= Math.floor(hi[0] / CELL); i++) {
      for (let j = Math.floor(lo[1] / CELL); j <= Math.floor(hi[1] / CELL); j++) {
        for (let k = Math.floor(lo[2] / CELL); k <= Math.floor(hi[2] / CELL); k++) {
          const key = cellKey(i, j, k)
          const list = cells.get(key)
          if (list) list.push(t); else cells.set(key, [t])
        }
      }
    }
  }
  return { tris, cells }
}

/** Closest point to p on triangle (a, b, c), all [x, y, z] (Ericson, Real-Time Collision Detection 5.1.5). */
function closestOnTriangle(p, a, b, c) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]]
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  const at = (o, d, s) => [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s]
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a)
  const d1 = dot(ab, ap), d2 = dot(ac, ap)
  if (d1 <= 0 && d2 <= 0) return a
  const bp = sub(p, b)
  const d3 = dot(ab, bp), d4 = dot(ac, bp)
  if (d3 >= 0 && d4 <= d3) return b
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(a, ab, d1 / (d1 - d3))
  const cp = sub(p, c)
  const d5 = dot(ab, cp), d6 = dot(ac, cp)
  if (d6 >= 0 && d5 <= d6) return c
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(a, ac, d2 / (d2 - d6))
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return at(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)))
  const den = 1 / (va + vb + vc)
  return at(at(a, ab, vb * den), ac, vc * den)
}

/**
 * Is the point p (in the tree's unscaled frame) within 5 cm of a bough's face, the 5 cm measured in the world, through the tree's own scale? Returns the seat point on the face in the same frame, or null.
 */
export function ornamentSeat(index, p, look) {
  const sx = look.scale, sy = look.scale * look.stretch
  const tol = Math.min(sx, sy) > 0 ? SEAT_M / Math.min(sx, sy) : 0
  const P = [p[0] * sx, p[1] * sy, p[2] * sx]
  const { tris, cells } = index
  const seen = new Set()
  let best = null, bestD = SEAT_M * SEAT_M
  for (let i = Math.floor((p[0] - tol) / CELL); i <= Math.floor((p[0] + tol) / CELL); i++) {
    for (let j = Math.floor((p[1] - tol) / CELL); j <= Math.floor((p[1] + tol) / CELL); j++) {
      for (let k = Math.floor((p[2] - tol) / CELL); k <= Math.floor((p[2] + tol) / CELL); k++) {
        const list = cells.get(cellKey(i, j, k))
        if (!list) continue
        for (const t of list) {
          if (seen.has(t)) continue
          seen.add(t)
          const o = t * 9
          const v = (n) => [tris[o + n * 3] * sx, tris[o + n * 3 + 1] * sy, tris[o + n * 3 + 2] * sx]
          const c = closestOnTriangle(P, v(0), v(1), v(2))
          const d = (c[0] - P[0]) ** 2 + (c[1] - P[1]) ** 2 + (c[2] - P[2]) ** 2
          if (d <= bestD) { bestD = d; best = c }
        }
      }
    }
  }
  return best ? [best[0] / sx, best[1] / sy, best[2] / sx] : null
}
