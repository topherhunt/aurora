// ---------------------------------------------------------------------------
// The sleigh (design/50-christmas.md): a thing she or a tame deer pulls on a
// string. Pure and three-free; render/sleighs.js draws it.
//
// MOTION. A sleigh trails a lead point like a mindless pet: it turns its front
// toward the lead and glides forward along its heading. It holds HOLD_M behind
// the lead (a hand or a deer's harness point), springs closer with a boing when
// left more than BOING_GAP_M past that, and coasts to a stop. It does not path:
// an obstacle in front of it is slid over or round, whichever is the shorter
// way (`_meet`), and only one wider than DODGE_M is gone through. It never
// RESTS inside one. It rides on the ground and the stones under its runners.
//
// SYNC. The client whose id is `data.by` moves it and writes its lasting entry
// (src/v2/lasting.js, kind `s`) at most WRITE_HZ times a second while it moves
// and once when it settles; every other client eases its drawn pose to the
// entry. The 4 newest stamps exist. A puller who is gone lets go.
//
// Fixed-step (STEP_S) and framerate independent: update(dt) accumulates.
// ---------------------------------------------------------------------------

export const STEP_S = 1 / 60
export const MAX_SLEIGHS = 4
export const WRITE_HZ = 5

/** Hold distance behind the lead, by kind of puller. */
export const HOLD_M = { p: 1.8, d: 4 }
export const BOING_GAP_M = 2.5
export const V_MAX = 9
const K_GAP = 0.9
const DEAD_M = 0.1
const FF_RAMP_M = 0.4
const TAU_LEADVEL_S = 0.2
const TAU_UP_S = 0.3
const TAU_BOING_S = 0.2
const TAU_COAST_S = 0.6
const BOING_BOOST = 0.8
const TURN_GAIN = 3
const TURN_BASE = 0.5
const TURN_PER_MPS = 0.5
const TAU_YAWRATE_S = 0.15
const FACE_MIN = 0.2
const TURN_MIN_DIST_M = 0.9

// Its body as the points asked for stone, in its frame.
const BODY_X = [-0.45, 0, 0.45]
const BODY_Z = [1.05, 0.55, 0, -0.55, -1.05]
const ROW_M = 0.5
// And for trunks, however thin: the discs of STEM.pad about its points, in rows STEM.row apart, leave no gap between them. The wide discs, far fewer, cover those, and where none of them finds a trunk there is none.
const STEM = { x: [-0.25, 0.25], long: 0.85, row: 0.425, pad: 0.35, wide: 1, wideRow: 1.2 }
// How far in front it feels for an obstacle, and how far it looks to judge the way over against the way round: past a big boulder.
const AHEAD_M = 0.5
const LOOK_M = 3.5
// A rise no higher than this is ridden over without a thought of going round.
const STEP_UP_M = 0.25
const DODGE_M = 2.6
const DODGE_STEP_M = 0.15
const DODGE_MIN_MPS = 1.2
const DODGE_PER_MPS = 1.1
const TAU_DODGE_S = 0.12
const REST_SPEED = 0.15
// With nothing in its way it looks ahead every this many steps (at V_MAX it goes less than AHEAD_M between), and standing still it feels its ground every this many.
const LOOK_STEPS = 3
const REST_STEPS = 60
const EASE_OUT_MPS = 2
const FREE_RING_M = 0.4
const FREE_RINGS = 20
const FREE_ANGLES = 16

// Runner sample points in the sleigh's frame (+z front, +x left).
export const RUNNER = { halfLong: 1, halfWide: 0.4 }
// Between the runners, this much stone passes under the bed.
const BELLY_M = 0.15
const TAU_GROUND_S = 0.12
const TAU_TILT_S = 0.15

/** Where the cargo bed's centre and the hitch ends are, in the sleigh's frame. */
export const BED = { x: 0, y: 0.29, z: -0.18 }
export const HITCH = { x: 0.35, y: 0.41, z: 1.09 }
const FRONT_PICK = { x: 0, y: 0.5, z: 1.0, r: 0.45 }
const BED_PICK = { x: 0, y: 0.45, z: -0.2, hx: 0.45, hy: 0.4, hz: 0.8 }

const SETTLE_S = 0.25
const SETTLE_EPS = 1e-4
export const STILL_MPS = 0.05
export const GLIDE_MPS = 0.3
const PEER_TAU_S = 0.1
// A puller unseen this long has gone: one whose connection was made again is back under a new id sooner.
const GONE_S = 2
const PEER_EXTRAP_MAX_S = 0.3
const PEER_STALE_S = 0.45

const TAU = Math.PI * 2
const wrap = (a) => a - TAU * Math.round(a / TAU)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const mm = (v) => Math.round(v * 1000) / 1000
const kindOf = (pulledBy) => (pulledBy === '' ? '' : pulledBy[0])

function checkData(id, data) {
  if (!Array.isArray(data) || data.length !== 8 || typeof data[0] !== 'string' || typeof data[7] !== 'string' ||
    !data.slice(1, 7).every(Number.isFinite) || !(data[7] === '' || /^[pd]:./.test(data[7]))) {
    throw new Error(`sleigh ${id}: bad entry ${JSON.stringify(data)}`)
  }
}

/** Column-major 4x4 of a pose: R = Ry(yaw) Rx(-pitch) Rz(roll), nose-up pitch, roll lifts the left (+x) side. */
export function poseMatrix(p, out = new Array(16)) {
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw)
  const cx = Math.cos(-p.pitch), sx = Math.sin(-p.pitch)
  const cz = Math.cos(p.roll), sz = Math.sin(p.roll)
  // Rx * Rz
  const a00 = cz, a01 = -sz, a02 = 0
  const a10 = cx * sz, a11 = cx * cz, a12 = -sx
  const a20 = sx * sz, a21 = sx * cz, a22 = cx
  // Ry * (Rx Rz)
  const r00 = cy * a00 + sy * a20, r01 = cy * a01 + sy * a21, r02 = cy * a02 + sy * a22
  const r10 = a10, r11 = a11, r12 = a12
  const r20 = -sy * a00 + cy * a20, r21 = -sy * a01 + cy * a21, r22 = -sy * a02 + cy * a22
  out[0] = r00; out[1] = r10; out[2] = r20; out[3] = 0
  out[4] = r01; out[5] = r11; out[6] = r21; out[7] = 0
  out[8] = r02; out[9] = r12; out[10] = r22; out[11] = 0
  out[12] = p.x; out[13] = p.y; out[14] = p.z; out[15] = 1
  return out
}

/** A point in the sleigh's frame to the world. */
export function toWorld(m, x, y, z, out = [0, 0, 0]) {
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12]
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13]
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14]
  return out
}

export class Sleighs {
  /**
   * store: { get, set, each, on } (lasting.js). playerId: this client's id.
   * groundAt(x, z) -> y of the bare ground. topAt(x, z, y) -> y of the ground or of the highest stone on it a thing at
   * height y could climb. wallAt(x, z, y) -> whether the stone there cannot be climbed from y.
   * stemAt(x, z, pad) -> whether a trunk, or anyone's body, stands within `pad` of there.
   * present(pulledBy) -> bool.
   * leadOf(pulledBy, hand) -> { x, y, z } | null (hand is the local rein hand or null).
   * ownsDeer(deerKey) -> bool. snowAt(x, z) -> bool.
   */
  constructor({ store, playerId, groundAt, topAt, wallAt, stemAt, present, leadOf, ownsDeer, snowAt }) {
    for (const [k, v] of Object.entries({ store, playerId, groundAt, topAt, wallAt, stemAt, present, leadOf, ownsDeer, snowAt })) {
      if (!v) throw new Error(`Sleighs: ${k} is required`)
    }
    Object.assign(this, { store, me: playerId, groundAt, topAt, wallAt, stemAt, present, leadOf, ownsDeer, snowAt })
    this.known = new Map()
    this.sleighs = new Map()
    this.myRein = null
    this.clock = 0
    this.cargo = new Map()
    this.events = []
    store.each('s', (id, data, stamp) => this._learn(id, data, stamp, false))
    store.each('t', (id, data) => this._learnTree(id, data))
    this._rebuild()
    // `on` tells the standing entries over again; that they are known already changes nothing.
    this.unhear = [
      store.on('s', (id, data) => this._learn(id, data, data === null ? 0 : store.get(id).stamp, true)),
      store.on('t', (id, data) => this._learnTree(id, data)),
    ]
  }

  /** The relay calls her `id` from now on: what she moved and the rein she holds go with her. */
  rename(id) {
    if (id === this.me) return
    const was = this.me, mine = this.list().filter((sl) => sl.data[0] === was)
    this.me = id
    for (const sl of mine) {
      sl.data = [id, ...sl.data.slice(1)]
      this._write(sl, { by: id, pulledBy: sl.data[7] === `p:${was}` ? `p:${id}` : sl.data[7] })
    }
  }

  dispose() { for (const stop of this.unhear) stop() }

  list() { return [...this.sleighs.values()] }
  get(id) { return this.sleighs.get(id) ?? null }

  // ---- store ---------------------------------------------------------------

  _learn(id, data, stamp, rebuild) {
    if (data === null) this.known.delete(id)
    else { checkData(id, data); this.known.set(id, { data, stamp }) }
    if (rebuild) this._rebuild()
  }

  _learnTree(id, data) {
    for (const [sid, tid] of this.cargo) if (tid === id) this.cargo.delete(sid)
    if (data && data[0] === 'load' && data[13]) this.cargo.set(data[13], id)
  }

  _rebuild() {
    const top = [...this.known].sort((a, b) => b[1].stamp - a[1].stamp || (a[0] < b[0] ? -1 : 1)).slice(0, MAX_SLEIGHS)
    const keep = new Set(top.map(([id]) => id))
    for (const id of [...this.sleighs.keys()]) {
      if (!keep.has(id)) {
        if (this.myRein?.id === id) this.myRein = null
        this.sleighs.delete(id)
      }
    }
    for (const [id, { data, stamp }] of top) {
      let sl = this.sleighs.get(id)
      if (!sl) { sl = this._make(id, data, stamp); this.sleighs.set(id, sl); continue }
      if (sl.stamp === stamp) continue
      this._apply(sl, data, stamp)
    }
    for (const sl of this.sleighs.values()) this._claimCheck(sl)
  }

  _make(id, data, stamp) {
    const [, x, y, z, yaw, pitch, roll] = data
    const sl = {
      id, data, stamp,
      s: { x, y, z, yaw, pitch, roll, speed: 0, yawRate: 0 },
      prev: null,
      d: { x, y, z, yaw, pitch, roll },
      target: { x, y, z, yaw, pitch, roll },
      vel: { x: 0, z: 0 }, leadVel: { x: 0, z: 0 }, recvAt: this.clock,
      lastLead: null, dodge: null, slide: 0, steps: 0, settle: 0, wroteAt: -1, moving: false,
      boinging: false, boing: 0, speedNow: 0,
      matrix: new Array(16),
    }
    sl.prev = { ...sl.s }
    poseMatrix(sl.d, sl.matrix)
    return sl
  }

  _apply(sl, data, stamp) {
    const wasMine = sl.data[0] === this.me
    sl.data = data
    sl.stamp = stamp
    const [by, x, y, z, yaw, pitch, roll] = data
    if (by === this.me) {
      if (!wasMine) { Object.assign(sl.s, { x: sl.d.x, y: sl.d.y, z: sl.d.z, yaw: sl.d.yaw, pitch: sl.d.pitch, roll: sl.d.roll, speed: 0, yawRate: 0 }); sl.prev = { ...sl.s }; sl.lastLead = null }
      return
    }
    if (wasMine) sl.moving = false
    const dt = this.clock - sl.recvAt
    if (dt > 0.05 && dt < 0.6) {
      sl.vel.x = (x - sl.target.x) / dt
      sl.vel.z = (z - sl.target.z) / dt
    } else { sl.vel.x = 0; sl.vel.z = 0 }
    sl.recvAt = this.clock
    Object.assign(sl.target, { x, y, z, yaw, pitch, roll })
  }

  /** A pulledBy whose puller has gone is let go, by whichever client sees it first. */
  _claimCheck(sl) {
    const pb = sl.data[7]
    if (pb === '') return
    const own = pb === `p:${this.me}`
    if (own ? this.myRein?.id === sl.id : this.present(pb)) { sl.gone = null; return }
    if (!own && this.clock - (sl.gone ??= this.clock) < GONE_S) return
    this._write(sl, { by: this.me, pulledBy: '', pose: sl.data[0] === this.me ? sl.s : sl.target })
    if (sl.data[0] === this.me) { sl.lastLead = null; sl.moving = true; sl.settle = 0 }
  }

  _write(sl, { by = sl.data[0], pulledBy = sl.data[7], pose } = {}) {
    const p = pose ?? sl.s
    const data = [by, mm(p.x), mm(p.y), mm(p.z), mm(p.yaw), mm(p.pitch), mm(p.roll), pulledBy]
    this.store.set(sl.id, data)
    const e = this.store.get(sl.id)
    if (!e) throw new Error(`sleigh ${sl.id}: store.set did not store`)
    sl.data = data
    sl.stamp = e.stamp
    sl.wroteAt = this.clock
    if (by !== this.me) {
      Object.assign(sl.target, p)
      sl.vel.x = 0; sl.vel.z = 0
      sl.recvAt = this.clock
    }
    this.known.set(sl.id, { data, stamp: e.stamp })
    this._rebuild()
  }

  /** A new sleigh at rest (the yeti's gift). The 5th-newest drops out. */
  spawn(id, x, z, yaw = 0) {
    const y = this.groundAt(x, z)
    this.store.set(id, [this.me, mm(x), mm(y), mm(z), mm(yaw), 0, 0, ''])
    const e = this.store.get(id)
    this.known.set(id, { data: e.data, stamp: e.stamp })
    this._rebuild()
    const sl = this.sleighs.get(id)
    if (sl) { sl.moving = true; sl.settle = 0 }
    return sl
  }

  // ---- harness ------------------------------------------------------------

  /**
   * Click on the front. actor: { handEmpty, hand }. Returns { ok, action } or { ok:false, refusal }.
   * Refusals: 'no-sleigh', 'pulled-by-other', 'hand-full', 'rein-held-elsewhere', 'deer-not-yours'.
   */
  clickFront(id, { handEmpty, hand }) {
    const sl = this.sleighs.get(id)
    if (!sl) return { ok: false, refusal: 'no-sleigh' }
    const pb = sl.data[7]
    if (pb === `p:${this.me}`) {
      this.myRein = null
      this._write(sl, { by: this.me, pulledBy: '' })
      this._wake(sl)
      return { ok: true, action: 'detach' }
    }
    if (kindOf(pb) === 'd') {
      if (!this.ownsDeer(pb.slice(2))) return { ok: false, refusal: 'deer-not-yours' }
      this._write(sl, { by: this.me, pulledBy: '' })
      this._wake(sl)
      return { ok: true, action: 'unharness' }
    }
    if (pb !== '') return { ok: false, refusal: 'pulled-by-other' }
    if (!handEmpty) return { ok: false, refusal: 'hand-full' }
    if (this.myRein) return { ok: false, refusal: 'rein-held-elsewhere' }
    this.myRein = { id, hand }
    this._write(sl, { by: this.me, pulledBy: `p:${this.me}` })
    this._wake(sl)
    return { ok: true, action: 'attach' }
  }

  /**
   * Click a harnessable deer while holding the rein. deer: { key, ownerId, harnessable }.
   * Refusals: 'no-rein', 'not-harnessable', 'deer-busy'.
   */
  clickDeer({ key, ownerId, harnessable }) {
    if (!this.myRein) return { ok: false, refusal: 'no-rein' }
    if (!harnessable) return { ok: false, refusal: 'not-harnessable' }
    const tag = `d:${key}`
    for (const o of this.sleighs.values()) if (o.data[7] === tag) return { ok: false, refusal: 'deer-busy' }
    const sl = this.sleighs.get(this.myRein.id)
    this.myRein = null
    this._write(sl, { by: ownerId, pulledBy: tag })
    if (ownerId === this.me) this._wake(sl)
    return { ok: true, action: 'hand-over' }
  }

  _wake(sl) { sl.lastLead = null; sl.moving = true; sl.settle = 0 }

  /** Gone from the world's hands: drop a held rein (she let go, teleported, died). */
  dropRein() {
    if (!this.myRein) return false
    const sl = this.sleighs.get(this.myRein.id)
    this.myRein = null
    if (sl && sl.data[7] === `p:${this.me}`) { this._write(sl, { by: this.me, pulledBy: '' }); this._wake(sl) }
    return true
  }

  /** The two (or one) rein segments for Ropes.add(ax, ay, az, bx, by, bz, sag), as arrays of 7. */
  reins(sl) {
    const pb = sl.data[7]
    if (pb === '') return []
    const hand = this.myRein?.id === sl.id ? this.myRein.hand : null
    const lead = this.leadOf(pb, hand)
    if (!lead) return []
    const m = sl.matrix
    const kind = pb[0]
    const ends = kind === 'd' ? [HITCH.x, -HITCH.x] : [0]
    const out = []
    for (const hx of ends) {
      const a = toWorld(m, hx, HITCH.y, HITCH.z)
      const chord = Math.hypot(lead.x - a[0], lead.y - a[1], lead.z - a[2])
      const sag = clamp((HOLD_M[kind] + 0.3 - chord) * 0.35, 0, 0.35)
      out.push([a[0], a[1], a[2], lead.x, lead.y, lead.z, sag])
    }
    return out
  }

  // ---- cargo --------------------------------------------------------------

  /** Treeless or not: the felled tree key riding on it, or null. */
  cargoOf(id) { return this.cargo.get(id) ?? null }

  /** Whether a tree may be put on or taken off it now. Refusals: 'no-sleigh', 'moving', 'full'. */
  canLoad(id) {
    const sl = this.sleighs.get(id)
    if (!sl) return { ok: false, refusal: 'no-sleigh' }
    if (!this.still(sl)) return { ok: false, refusal: 'moving' }
    if (this.cargo.has(id)) return { ok: false, refusal: 'full' }
    return { ok: true }
  }
  canUnload(id) {
    const sl = this.sleighs.get(id)
    if (!sl) return { ok: false, refusal: 'no-sleigh' }
    if (!this.still(sl)) return { ok: false, refusal: 'moving' }
    return { ok: true }
  }

  /** The matrix (column-major, 16) the cargo tree's foot sits in: it moves exactly with the drawn sleigh. */
  bedPose(sl) {
    const m = sl.matrix
    const p = toWorld(m, BED.x, BED.y, BED.z)
    const out = m.slice()
    out[12] = p[0]; out[13] = p[1]; out[14] = p[2]
    return out
  }

  speed(sl) { return sl.speedNow }
  still(sl) {
    if (sl.speedNow >= STILL_MPS) return false
    if (sl.data[0] === this.me && sl.data[7] !== '' && sl.lastLead) {
      const gap = Math.hypot(sl.lastLead.x - sl.s.x, sl.lastLead.z - sl.s.z) - HOLD_M[sl.data[7][0]]
      if (gap > DEAD_M + 0.2) return false
    }
    return true
  }

  // ---- sound --------------------------------------------------------------

  /** Each moving sleigh: { id, x, y, z, speed, snow } for the integrator's two loops. */
  gliding() {
    const out = []
    for (const sl of this.sleighs.values()) {
      if (sl.speedNow < GLIDE_MPS) continue
      out.push({ id: sl.id, x: sl.d.x, y: sl.d.y, z: sl.d.z, speed: sl.speedNow, snow: !!this.snowAt(sl.d.x, sl.d.z) })
    }
    return out
  }

  // ---- picks --------------------------------------------------------------

  /** Ray (origin, unit dir) against the fronts and beds: { id, part: 'front'|'bed', t } nearest, or null. */
  pickRay(ox, oy, oz, dx, dy, dz, maxT = 10) {
    let best = null
    for (const sl of this.sleighs.values()) {
      const m = sl.matrix
      const o = this._local(m, ox - m[12], oy - m[13], oz - m[14])
      const d = this._local(m, dx, dy, dz)
      const tf = raySphere(o, d, FRONT_PICK)
      if (tf !== null && tf <= maxT && (!best || tf < best.t)) best = { id: sl.id, part: 'front', t: tf }
      const tb = rayBox(o, d, BED_PICK)
      if (tb !== null && tb <= maxT && (!best || tb < best.t)) best = { id: sl.id, part: 'bed', t: tb }
    }
    return best
  }

  /** The nearest front or bed within `reach` m of a hand point: { id, part, dist } or null. */
  nearHand(hx, hy, hz, reach) {
    let best = null
    for (const sl of this.sleighs.values()) {
      const m = sl.matrix
      const l = this._local(m, hx - m[12], hy - m[13], hz - m[14])
      const df = Math.max(0, Math.hypot(l[0] - FRONT_PICK.x, l[1] - FRONT_PICK.y, l[2] - FRONT_PICK.z) - FRONT_PICK.r)
      const db = Math.hypot(
        Math.max(0, Math.abs(l[0] - BED_PICK.x) - BED_PICK.hx),
        Math.max(0, Math.abs(l[1] - BED_PICK.y) - BED_PICK.hy),
        Math.max(0, Math.abs(l[2] - BED_PICK.z) - BED_PICK.hz))
      if (df <= reach && (!best || df < best.dist)) best = { id: sl.id, part: 'front', dist: df }
      if (db <= reach && (!best || db < best.dist)) best = { id: sl.id, part: 'bed', dist: db }
    }
    return best
  }

  _local(m, x, y, z) {
    return [m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z]
  }

  // ---- frame --------------------------------------------------------------

  /** Advances by dt seconds. Returns the events of the frame: { type: 'boing', id, strength }. */
  update(dt) {
    if (!(dt >= 0) || !Number.isFinite(dt)) throw new Error(`Sleighs.update: bad dt ${dt}`)
    this.events.length = 0
    const dtc = Math.min(dt, 0.25)
    this.clock += dtc
    for (const sl of this.sleighs.values()) {
      if (sl.data[0] === this.me) this._moveMine(sl, dtc)
      else this._easePeer(sl, dtc)
      poseMatrix(sl.d, sl.matrix)
    }
    for (const sl of [...this.sleighs.values()]) this._claimCheck(sl)
    return this.events
  }

  _moveMine(sl, dt) {
    const pb = sl.data[7]
    const hand = this.myRein?.id === sl.id ? this.myRein.hand : null
    const mover = pb === '' || pb === `p:${this.me}` || (pb[0] === 'd' && this.ownsDeer(pb.slice(2)))
    let lead = null
    if (pb !== '' && mover && this.present(pb)) lead = this.leadOf(pb, hand)
    const from = sl.lastLead ?? lead
    sl.acc = (sl.acc ?? 0) + dt
    const frameDt = sl.acc
    if (lead && from && dt > 0) {
      const k = 1 - Math.exp(-dt / TAU_LEADVEL_S)
      sl.leadVel.x += ((lead.x - from.x) / dt - sl.leadVel.x) * k
      sl.leadVel.z += ((lead.z - from.z) / dt - sl.leadVel.z) * k
    } else { sl.leadVel.x = 0; sl.leadVel.z = 0 }
    let n = 0
    while (sl.acc >= STEP_S) {
      sl.acc -= STEP_S
      n++
      const f = frameDt > 0 ? 1 - sl.acc / frameDt : 1
      const l = lead && from ? { x: from.x + (lead.x - from.x) * f, y: lead.y, z: from.z + (lead.z - from.z) * f } : lead
      sl.prev = { ...sl.s }
      this._step(sl, l, pb)
    }
    if (n > 0 || !sl.lastLead) sl.lastLead = lead ? { x: lead.x, y: lead.y, z: lead.z } : null
    const a = sl.acc / STEP_S
    const p = sl.prev, c = sl.s
    sl.d.x = p.x + (c.x - p.x) * a
    sl.d.y = p.y + (c.y - p.y) * a
    sl.d.z = p.z + (c.z - p.z) * a
    sl.d.yaw = p.yaw + wrap(c.yaw - p.yaw) * a
    sl.d.pitch = p.pitch + (c.pitch - p.pitch) * a
    sl.d.roll = p.roll + (c.roll - p.roll) * a
    sl.speedNow = c.speed
    this._schedule(sl, dt)
  }

  _step(sl, lead, pb) {
    const s = sl.s
    const dt = STEP_S
    const kind = kindOf(pb)
    let sTarget = 0, tau = TAU_COAST_S
    let err = 0
    if (lead) {
      const dx = lead.x - s.x, dz = lead.z - s.z
      const dist = Math.hypot(dx, dz)
      const gap = dist - HOLD_M[kind]
      err = dist > TURN_MIN_DIST_M ? wrap(Math.atan2(dx, dz) - s.yaw) : 0
      // The string's own pull: a lead walking away carries the sleigh along at its pace.
      const ff = dist > 1e-3 ? Math.max(0, (sl.leadVel.x * dx + sl.leadVel.z * dz) / dist) * clamp((gap + FF_RAMP_M) / FF_RAMP_M, 0, 1) : 0
      if (gap > DEAD_M || ff > 0) {
        const face = Math.max(FACE_MIN, Math.cos(err))
        const far = gap - BOING_GAP_M
        sTarget = Math.min(V_MAX, K_GAP * Math.max(gap, 0) + ff + (far > 0 ? BOING_BOOST * far : 0)) * face
        tau = far > 0 ? TAU_BOING_S : TAU_UP_S
        if (far > 0 && !sl.boinging) {
          sl.boinging = true
          sl.boing = 1
          this.events.push({ type: 'boing', id: sl.id, strength: clamp(far / 8, 0.2, 1) })
        }
      }
      if (gap < 0.5) sl.boinging = false
    }
    s.speed += (sTarget - s.speed) * (1 - Math.exp(-dt / tau))
    if (s.speed < 1e-3) s.speed = 0
    const wMax = TURN_BASE + TURN_PER_MPS * s.speed
    const wTarget = clamp(err * TURN_GAIN, -wMax, wMax)
    s.yawRate += (wTarget - s.yawRate) * (1 - Math.exp(-dt / TAU_YAWRATE_S))
    const yaw0 = s.yaw
    s.yaw = wrap(s.yaw + s.yawRate * dt)
    const ym = yaw0 + wrap(s.yaw - yaw0) / 2
    if (s.speed === 0 && sl.groundInit && !sl.moving && ++sl.steps % REST_STEPS !== 0) return
    const ahead = s.speed > REST_SPEED ? this._meet(sl, err, dt) : 1
    s.x += Math.sin(ym) * s.speed * ahead * dt
    s.z += Math.cos(ym) * s.speed * ahead * dt
    if (s.speed <= REST_SPEED) { sl.dodge = null; sl.slide = 0; this._easeFree(sl, lead, pb, dt) }
    this._ground(sl, dt)
  }

  /** What its body would meet at (x, z), and as far as `ahead` m in front of it: Infinity for a wall, else the metres of stone it would have to climb. */
  _rise(s, x, z, ahead = 0) {
    if (this._stem(s, x, z, ahead)) return Infinity
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), up = Math.sin(s.pitch), side = Math.sin(s.roll)
    let rise = 0
    for (let i = -Math.round(ahead / ROW_M); i < BODY_Z.length; i++) {
      const lz = i < 0 ? BODY_Z[0] - i * ROW_M : BODY_Z[i]
      for (const lx of BODY_X) {
        const px = x + sy * lz + cy * lx, pz = z + cy * lz - sy * lx, y = s.y + up * lz + side * lx
        if (this.wallAt(px, pz, y)) return Infinity
        const top = this.topAt(px, pz, y), ground = this.groundAt(px, pz)
        if (top > ground + 0.05) rise = Math.max(rise, top - Math.max(y, ground))
      }
    }
    return rise
  }

  /** Whether a trunk stands in its body at (x, z), or as far as `ahead` m in front of it. */
  _stem(s, x, z, ahead) {
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), front = STEM.long + Math.ceil(ahead / STEM.row) * STEM.row
    let any = false
    for (let lz = -STEM.wideRow / 2; lz - STEM.wideRow / 2 < front + STEM.pad && !any; lz += STEM.wideRow) any = this.stemAt(x + sy * lz, z + cy * lz, STEM.wide)
    if (!any) return false
    for (let lz = -STEM.long; lz < front + 0.01; lz += STEM.row) {
      for (const lx of STEM.x) if (this.stemAt(x + sy * lz + cy * lx, z + cy * lz - sy * lx, STEM.pad)) return true
    }
    return false
  }

  /**
   * An obstacle in front: over it, or round it by whichever side is nearer, if that is less far than the climb. The choice
   * holds until it is past. Slides it sideways and returns how much of its forward step it may take (0 while it would go in).
   */
  _meet(sl, err, dt) {
    const s = sl.s
    if (sl.dodge === null && sl.slide === 0 && ++sl.steps % LOOK_STEPS !== 0) return 1
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw)
    const rise = this._rise(s, s.x, s.z, AHEAD_M)
    let side = 0
    if (rise <= STEP_UP_M) sl.dodge = null
    else {
      if (sl.dodge === null || (sl.dodge.over && rise === Infinity && !sl.dodge.through)) sl.dodge = this._choose(s, rise === Infinity, err)
      side = sl.dodge.side
    }
    const v = side * Math.max(DODGE_MIN_MPS, DODGE_PER_MPS * s.speed)
    sl.slide += (v - sl.slide) * (1 - Math.exp(-dt / TAU_DODGE_S))
    if (Math.abs(sl.slide) < 1e-3) sl.slide = 0
    s.x += cy * sl.slide * dt
    s.z -= sy * sl.slide * dt
    if (side === 0) return 1
    return this._rise(s, s.x + sy * s.speed * dt * 2, s.z + cy * s.speed * dt * 2) > STEP_UP_M ? 0 : 1
  }

  /** `side` +1 its left (+x), -1 its right, 0 straight on: `over` it, or `through` what is too wide to go round. */
  _choose(s, wall, err) {
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw)
    const first = err < 0 ? -1 : 1
    const climb = wall ? Infinity : this._rise(s, s.x, s.z, LOOK_M)
    // Among many trunks no way may be clear for the whole look: then any that is clear for the next step will do.
    for (const look of wall ? [LOOK_M, AHEAD_M] : [LOOK_M]) {
      for (let d = DODGE_STEP_M; d < Math.min(climb, DODGE_M); d += DODGE_STEP_M) {
        for (const side of [first, -first]) {
          if (this._rise(s, s.x + cy * d * side, s.z - sy * d * side, look) <= STEP_UP_M) return { side, over: false, through: false }
        }
      }
    }
    return { side: 0, over: true, through: wall }
  }

  /** At rest against a wall: ease to the nearest free spot (still within reach of the lead if one can be). */
  _easeFree(sl, lead, pb, dt) {
    const s = sl.s
    if (this._rise(s, s.x, s.z) !== Infinity) return
    const hold = pb ? HOLD_M[kindOf(pb)] + 0.08 : Infinity
    let any = null
    for (let r = 1; r <= FREE_RINGS; r++) {
      const rad = r * FREE_RING_M
      const n = FREE_ANGLES
      const a0 = (sl.id.length + r) * 0.7
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * TAU
        const x = s.x + Math.cos(a) * rad, z = s.z + Math.sin(a) * rad
        if (this._rise(s, x, z) === Infinity) continue
        if (!any) any = { x, z }
        if (!lead || Math.hypot(lead.x - x, lead.z - z) <= hold) {
          this._creep(sl, x, z, dt)
          return
        }
      }
    }
    if (!any) throw new Error(`sleigh ${sl.id}: no free spot within ${FREE_RINGS * FREE_RING_M} m of ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`)
    this._creep(sl, any.x, any.z, dt)
  }

  _creep(sl, x, z, dt) {
    const s = sl.s
    sl.moving = true
    sl.settle = 0
    const dx = x - s.x, dz = z - s.z
    const d = Math.hypot(dx, dz)
    const k = Math.min(1, (EASE_OUT_MPS * dt) / d)
    s.x += dx * k
    s.z += dz * k
  }

  /** The plane through four samples under the runners, lifted until no stone between them stands through it; each part eased. */
  _ground(sl, dt) {
    const s = sl.s
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), up = Math.sin(s.pitch), side = Math.sin(s.roll)
    const { halfLong: L, halfWide: W } = RUNNER
    const at = (lx, lz) => this.topAt(s.x + sy * lz + cy * lx, s.z + cy * lz - sy * lx, s.y + up * lz + side * lx)
    const fl = at(W, L), fr = at(-W, L), rl = at(W, -L), rr = at(-W, -L)
    const mid = (fl + fr + rl + rr) / 4
    const along = ((fl + fr) / 2 - (rl + rr) / 2) / (2 * L), across = ((fl + rl) / 2 - (fr + rr) / 2) / (2 * W)
    let lift = 0
    for (const lz of [L, 0, -L]) {
      for (const lx of lz === 0 ? [W, 0, -W] : [0]) lift = Math.max(lift, at(lx, lz) - (lx === 0 ? BELLY_M : 0) - mid - along * lz - across * lx)
    }
    const yT = mid + lift, pT = Math.atan(along), rT = Math.atan(across)
    if (sl.groundInit !== true) { s.y = yT; s.pitch = pT; s.roll = rT; sl.groundInit = true; return }
    const ky = 1 - Math.exp(-dt / TAU_GROUND_S), kt = 1 - Math.exp(-dt / TAU_TILT_S)
    s.y += (yT - s.y) * ky
    s.pitch += (pT - s.pitch) * kt
    s.roll += (rT - s.roll) * kt
  }

  /** Writes: at most WRITE_HZ while moving, once when settled. */
  _schedule(sl, dt) {
    const s = sl.s
    const moved = Math.abs(s.x - (sl.lastX ?? s.x)) + Math.abs(s.z - (sl.lastZ ?? s.z)) + Math.abs(s.y - (sl.lastY ?? s.y)) +
      Math.abs(wrap(s.yaw - (sl.lastYaw ?? s.yaw))) + Math.abs(s.pitch - (sl.lastPitch ?? s.pitch)) + Math.abs(s.roll - (sl.lastRoll ?? s.roll))
    sl.lastX = s.x; sl.lastZ = s.z; sl.lastY = s.y; sl.lastYaw = s.yaw; sl.lastPitch = s.pitch; sl.lastRoll = s.roll
    if (moved > SETTLE_EPS) { sl.moving = true; sl.settle = 0 } else if (sl.moving) sl.settle += dt
    if (!sl.moving) return
    const settled = sl.settle >= SETTLE_S
    if (settled) {
      this._write(sl, { by: this.me })
      sl.moving = false
      sl.speedNow = 0
      return
    }
    if (this.clock - sl.wroteAt >= 1 / WRITE_HZ) this._write(sl, { by: this.me })
  }

  _easePeer(sl, dt) {
    const age = this.clock - sl.recvAt
    const live = age < PEER_STALE_S && (sl.vel.x !== 0 || sl.vel.z !== 0)
    const ex = live ? Math.min(age, PEER_EXTRAP_MAX_S) : 0
    const t = sl.target
    const k = 1 - Math.exp(-dt / PEER_TAU_S)
    const d = sl.d
    const px = d.x, pz = d.z
    d.x += (t.x + (live ? sl.vel.x * ex : 0) - d.x) * k
    d.z += (t.z + (live ? sl.vel.z * ex : 0) - d.z) * k
    d.y += (t.y - d.y) * k
    d.yaw = wrap(d.yaw + wrap(t.yaw - d.yaw) * k)
    d.pitch += (t.pitch - d.pitch) * k
    d.roll += (t.roll - d.roll) * k
    sl.speedNow = live && dt > 0 ? Math.min(V_MAX, Math.hypot(d.x - px, d.z - pz) / dt) : 0
    if (!live && sl.speedNow < STILL_MPS) sl.speedNow = 0
  }
}

function raySphere(o, d, c) {
  const ox = o[0] - c.x, oy = o[1] - c.y, oz = o[2] - c.z
  const b = ox * d[0] + oy * d[1] + oz * d[2]
  const cc = ox * ox + oy * oy + oz * oz - c.r * c.r
  const disc = b * b - cc
  if (disc < 0) return null
  const t = -b - Math.sqrt(disc)
  if (t >= 0) return t
  const t2 = -b + Math.sqrt(disc)
  return t2 >= 0 ? 0 : null
}

function rayBox(o, d, c) {
  const lo = [c.x - c.hx, c.y - c.hy, c.z - c.hz], hi = [c.x + c.hx, c.y + c.hy, c.z + c.hz]
  let t0 = 0, t1 = Infinity
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return null; continue }
    let a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i]
    if (a > b) [a, b] = [b, a]
    t0 = Math.max(t0, a); t1 = Math.min(t1, b)
    if (t0 > t1) return null
  }
  return t0
}
