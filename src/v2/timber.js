import THREE from '../three-instance.js'
import {
  RAISE, box, boxCentre, canLoad, chop, chopFromData, chopNew, chopToData, dragNew, dragStep, fallPose, fallSeconds, landing, lean, loadPose, overBed, raiseNew, raiseStep, slideNew, slideStep, strokeContact, worldOf,
} from './felling.js'

// The felled trees of the world (design/50-christmas.md): chopped, falling, dragged, riding a sleigh, raised, stood and slid. felling.js has the maths of each; this is
// who runs it and what the room is told. One client runs a tree that moves (the lowest id of those gripping it) and writes its pose to the lasting store at SEND_S; the
// rest ease to it. A fall and a loading are closed forms of their entry's stamp, so every client plays them alike.

// Seconds between writes of a moving tree, of a standing grip, and past which a grip unheard of has let go.
const SEND_S = 0.1
const GRIP_S = 1
const GRIP_STALE_S = 3
// A rise whose runner has gone silent this long lies down again, and a cargo whose sleigh has been gone this long is on the ground.
const LOST_S = 5
const PEER_RATE = 10
const SPRING_RATE = 6
const STILL_MPS = 0.02
// Once this far up, three pairs of hands having got it there, it goes on by itself.
const RAISE_LATCH = 0.2
/** How a hand finds a log: within this of its trunk's bark, its tip's boughs, and from where along it the tip begins. */
const PICK = { trunk: 0.2, tip: 0.35, tipFrom: 0.6, standTop: 0.9 }
export const BED_SIZE = { length: 1.4, width: 0.8 }

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3()
const _up = new THREE.Vector3(0, 1, 0)

const keyOf = (id) => id.slice(2)
const lookOf = (d) => ({ variant: d[9], scale: d[10], stretch: d[11], yaw: d[14] })
const poseOf = (d) => ({ x: d[2], y: d[3], z: d[4], qx: d[5], qy: d[6], qz: d[7], qw: d[8] })
const entryOf = (state, by, look, pose, shrink = 1, sleigh = '') => [state, by, pose.x, pose.y, pose.z, pose.qx, pose.qy, pose.qz, pose.qw, look.variant, look.scale, look.stretch, shrink, sleigh, look.yaw]

/** A tree's model frame in the world, as render/felled.js draws it: the frame its ornaments hang in. */
export function treeFrame(look, pose, shrink, out) {
  const k = look.scale * shrink
  _q.set(pose.qx, pose.qy, pose.qz, pose.qw).multiply(_q2.setFromAxisAngle(_up, look.yaw))
  out.compose(_p.set(pose.x, pose.y, pose.z), _q, _s.set(k, k * look.stretch, k))
  return out.multiply(_m.makeTranslation(0, -box(look).cutModel, 0))
}

function ease(pose, to, k) {
  for (const a of ['x', 'y', 'z']) pose[a] += (to[a] - pose[a]) * k
  _q.set(pose.qx, pose.qy, pose.qz, pose.qw).slerp(_q2.set(to.qx, to.qy, to.qz, to.qw), k)
  pose.qx = _q.x; pose.qy = _q.y; pose.qz = _q.z; pose.qw = _q.w
}

export class Timber {
  /** `store` is the Lasting, `sleighs` the Sleighs, `groundAt(x, z)` the terrain, `helpers(key)` how many townsfolk stand at a tree's tip. */
  constructor({ store, me, sleighs, groundAt, helpers = () => 0 }) {
    Object.assign(this, { store, me, sleighs, groundAt, helpers })
    // key -> { key, look, data, stamp, pose, shrink, sim, sent, speed, planted }
    this.trees = new Map()
    // Her own grip: { key, part, sentAt }.
    this.grip = null
    this.events = []
    // Counts up whenever the set of felled trees, or of the trees standing still, changes.
    this.felledRev = 0
    this.standRev = 0
    this.off = store.on('t', (id, data) => this._hear(keyOf(id), data))
  }

  dispose() { this.off(); this.release() }

  _hear(key, data) {
    if (data === null) {
      if (this.trees.delete(key)) { this.felledRev++; this.standRev++ }
      return
    }
    if (data.length !== 15) throw new Error(`timber ${key}: bad entry ${JSON.stringify(data)}`)
    const { stamp } = this.store.get(`t:${key}`)
    let t = this.trees.get(key)
    if (!t) {
      t = { key, look: lookOf(data), data, stamp, pose: poseOf(data), shrink: data[12], sim: null, sentAt: 0, quiet: 1, still: false, lost: 0 }
      this.trees.set(key, t)
      this.felledRev++
      // One heard of late is where it is; only a fall still under way is seen and heard.
      if (data[0] === 'fall' && this._age(t) < 1) this._say('crack', t)
      return
    }
    const was = t.data[0]
    t.data = data
    t.stamp = stamp
    t.lost = 0
    if (data[0] === 'load' && was !== 'load') { t.from = { ...t.pose }; t.fromShrink = t.shrink; this._say('load', t) }
    if (data[0] === 'stand' && was === 'rise') {
      this._say('stood', t)
      if (this.grip !== null && this.grip.key === key) this.release()
    }
    if (t.sim !== null && data[1] !== this.me) t.sim = null
  }

  _age(t) { return (this.store.now() - t.stamp) / 1000 }
  _say(type, t) { this.events.push({ type, key: t.key, x: t.pose.x, y: t.pose.y, z: t.pose.z, look: t.look }) }
  _write(t, state, pose, shrink = 1, sleigh = '') {
    t.sentAt = this.store.now()
    this.store.set(`t:${t.key}`, entryOf(state, this.me, t.look, pose, shrink, sleigh))
  }

  // ---- chopping ------------------------------------------------------------

  /** The chops on a standing tree, or null. */
  chops(key) {
    const e = this.store.get(`c:${key}`)
    return e === null || e.data === null ? null : chopFromData(e.data)
  }

  /** Her blade swept from `a` to `b` ([x, y, z] each) among the wild trees `near` [{ key, x, z, ground, look }]: one chop on the first it meets -- { key, x, y, z, felled }, or null. */
  strike(near, a, b) {
    for (const w of near) {
      if (this.trees.has(w.key)) continue
      const at = strokeContact(w.look, { x: w.x, y: w.ground, z: w.z }, a, b)
      if (at === null) continue
      const out = chop(this.chops(w.key) ?? chopNew(), at, w.look)
      this.store.set(`c:${w.key}`, chopToData(out.state))
      if (out.felled) this.store.set(`t:${w.key}`, entryOf('fall', this.me, w.look, landing(w.look, w.x, w.z, out.bearing, this.groundAt)))
      return { key: w.key, x: w.x, y: w.ground + at.y, z: w.z, felled: out.felled }
    }
    return null
  }

  // ---- gripping ------------------------------------------------------------

  /** Who grips `key` now, by id: [{ by, part }], herself included. */
  grips(key) {
    const out = []
    if (this.grip !== null && this.grip.key === key) out.push({ by: this.me, part: this.grip.part })
    this.store.each('g', (id, data, stamp) => {
      if (data !== null && keyOf(id) !== this.me && data[0] === key && this.store.now() - stamp < GRIP_STALE_S * 1000) out.push({ by: keyOf(id), part: data[1] })
    })
    return out
  }

  /** Whether a tree can be taken hold of: not falling, not being loaded, and not on a sleigh that moves. */
  grippable(t) {
    const s = t.data[0]
    if (s === 'fall') return this._age(t) > fallSeconds(t.look) + 0.7
    if (s === 'load') return this._age(t) > 2 && this.sleighs.canUnload(t.data[13]).ok
    return true
  }

  /** The nearest grippable trunk or tip along a ray, `maxT` metres: { key, part, t }, or null. */
  pickRay(ox, oy, oz, dx, dy, dz, maxT) {
    return this._pick((x, y, z) => {
      const t = Math.min(maxT, Math.max(0, (x - ox) * dx + (y - oy) * dy + (z - oz) * dz))
      return { t, d: Math.hypot(ox + dx * t - x, oy + dy * t - y, oz + dz * t - z) }
    }, maxT)
  }

  /** The same for a hand at a point. */
  pickNear(x, y, z, reach = 0) {
    return this._pick((px, py, pz) => ({ t: 0, d: Math.max(0, Math.hypot(px - x, py - y, pz - z) - reach) }), 0)
  }

  _pick(measure, maxT) {
    let best = null
    for (const t of this.trees.values()) {
      if (!this.grippable(t)) continue
      const b = box(t.look), stand = t.data[0] === 'stand'
      const c = boxCentre(t.look, t.pose, t.shrink)
      if (measure(c[0], c[1], c[2]).d > b.length * 0.6 + PICK.tip + 1) continue
      const top = stand ? Math.min(PICK.standTop, b.length * 0.4) : b.length
      for (let i = 0; i <= 12; i++) {
        const along = (top * i) / 12
        const part = !stand && along > b.length * PICK.tipFrom ? 'tip' : 'trunk'
        const m = measure(...worldOf(t.pose, 0, along, 0, t.shrink))
        const off = m.d - b.trunk * (1 - along / b.length) * t.shrink - (part === 'tip' ? PICK.tip : PICK.trunk)
        if (off <= 0 && m.t < Math.max(maxT, 1e-6) && (best === null || m.t < best.t - 0.2 || (m.t < best.t + 0.2 && m.d < best.d))) best = { key: t.key, part, t: m.t, d: m.d }
      }
    }
    return best
  }

  /** She takes hold of what a pick found. */
  take({ key, part }) {
    this.grip = { key, part, sentAt: 0 }
  }

  release() {
    if (this.grip === null) return
    this.grip = null
    this.store.set(`g:${this.me}`, null)
  }

  /** The relay calls her `id` from now on. */
  rename(id) {
    if (id === this.me) return
    const { grip } = this
    this.release()
    const was = this.me
    this.me = id
    for (const t of this.trees.values()) if (t.sim !== null && t.data[1] === was) t.data = t.data.with(1, id)
    this.grip = grip && { ...grip, sentAt: 0 }
  }

  // ---- each frame ------------------------------------------------------------

  /** `hand` is where on the ground her gripping hand draws the tree, { x, z }, or null with none. Returns what happened for the sounds and the talk: [{ type, key, x, y, z, look }], type 'crack', 'land', 'load', 'sprang' or 'stood'. */
  update(dt, hand) {
    const now = this.store.now()
    if (this.grip !== null && !this.trees.has(this.grip.key)) this.release()
    if (this.grip !== null && now - this.grip.sentAt > GRIP_S * 1000) {
      this.grip.sentAt = now
      this.store.set(`g:${this.me}`, [this.grip.key, this.grip.part])
    }
    for (const t of this.trees.values()) this._step(t, dt, hand)
    return this.events.splice(0)
  }

  _step(t, dt, hand) {
    const state = t.data[0]
    const mine = this.grip !== null && this.grip.key === t.key
    const grips = mine || state === 'rise' ? this.grips(t.key) : []
    const runs = mine && grips.every((g) => g.by >= this.me)
    if (state === 'fall') {
      const age = this._age(t)
      const p = fallPose(t.look, poseOf(t.data), age)
      if (age - dt < fallSeconds(t.look) && age >= fallSeconds(t.look)) this._say('land', t)
      Object.assign(t.pose, p)
    }
    if (t.sim === null && runs && this.grippable(t)) this._begin(t)
    if (t.sim !== null) { this._run(t, dt, runs ? hand : null, grips); this._still(t, false); return }
    if (state === 'load') this._ride(t, dt)
    else if (state !== 'fall') {
      const to = poseOf(t.data)
      const gap = Math.hypot(to.x - t.pose.x, to.y - t.pose.y, to.z - t.pose.z)
      ease(t.pose, to, gap > 6 ? 1 : 1 - Math.exp(-dt * PEER_RATE))
      t.shrink += (t.data[12] - t.shrink) * (1 - Math.exp(-dt * SPRING_RATE))
      if (state === 'rise' && this._age(t) > LOST_S) this._write(t, 'lie', this._laid(t, to))
    }
    this._still(t, state === 'stand' && this._age(t) > 1)
  }

  _still(t, still) {
    if (t.still === still) return
    t.still = still
    this.standRev++
  }

  /** The pose `pose`'s log lies in where it is. */
  _laid(t, pose) { return landing(t.look, pose.x, pose.z, lean(pose).bearing, this.groundAt) }

  /** The ground a dragged log lies on: a sleigh's bed where it is over one. */
  _floor = (x, z) => {
    const ground = this.groundAt(x, z)
    for (const sl of this.sleighs.list()) {
      const bed = this._bed(sl)
      const dx = x - bed.x, dz = z - bed.z, s = Math.sin(bed.yaw), c = Math.cos(bed.yaw)
      if (Math.abs(dx * s + dz * c) < bed.length / 2 && Math.abs(dx * c - dz * s) < bed.width / 2) return Math.max(ground, bed.y - 0.1)
    }
    return ground
  }

  _bed(sl) {
    const m = this.sleighs.bedPose(sl)
    return { x: m[12], y: m[13], z: m[14], yaw: sl.d.yaw, ...BED_SIZE }
  }

  _begin(t) {
    const state = t.data[0]
    if (state === 'stand') t.sim = { kind: 'slide', st: slideNew(t.look, t.pose.x, t.pose.z, t.look.yaw) }
    else {
      const off = state === 'load'
      // Taken off a sleigh it stays small until its middle is clear of the bed.
      t.sim = { kind: 'drag', st: dragNew(t.look, state === 'rise' ? this._laid(t, t.pose) : { ...t.pose }), shrink: off ? t.shrink : 1, fresh: off }
    }
    // The hand and the tree keep the gap they had when she took hold.
    t.sim.gap = null
    this._send(t, true)
  }

  _run(t, dt, hand, grips) {
    const { sim } = t
    const { st } = sim
    if (hand !== null && sim.gap === null && sim.kind !== 'raise') {
      const at = worldOf(t.pose, 0, sim.kind === 'slide' ? 0 : box(t.look).length * (this.grip.part === 'tip' ? 0.92 : 0.3), 0, t.shrink)
      sim.gap = { x: at[0] - hand.x, z: at[2] - hand.z }
    }
    const to = hand === null || sim.gap === null ? null : { x: hand.x + sim.gap.x, z: hand.z + sim.gap.z }
    const tips = grips.filter((g) => g.part === 'tip').length + this.helpers(t.key)
    if (sim.kind === 'slide') {
      Object.assign(t.pose, slideStep(st, dt, to, this.groundAt))
      if (to === null && Math.hypot(st.vx, st.vz) < STILL_MPS) { this._finish(t, 'stand', t.pose); return }
      this._send(t)
      return
    }
    if (sim.kind === 'raise') {
      if (st.u > RAISE_LATCH && tips >= RAISE.helpers) sim.latched = true
      Object.assign(t.pose, raiseStep(st, dt, sim.latched ? RAISE.helpers : tips))
      if (st.done) { this._finish(t, 'stand', { x: t.pose.x, y: this.groundAt(t.pose.x, t.pose.z), z: t.pose.z, qx: 0, qy: 0, qz: 0, qw: 1 }); return }
      if (!sim.latched && tips < 2) t.sim = { kind: 'drag', st: dragNew(t.look, this._laid(t, t.pose)), shrink: 1, fresh: false, gap: null }
      this._send(t)
      return
    }
    if (tips >= 2 && to !== null && this.grip.part === 'tip' && sim.shrink === 1) {
      t.sim = { kind: 'raise', st: raiseNew(t.look, this._laid(t, t.pose)), latched: false, gap: null }
      return
    }
    // Let go of, it coasts under the ground's drag.
    const pose = dragStep(st, dt, to, st.part, this._floor)
    if (to !== null) st.part = this.grip.part
    ease(t.pose, pose, 1 - Math.exp(-dt * PEER_RATE))
    const sl = this._over(t)
    if (sl === null && (sim.fresh || sim.shrink !== 1)) { sim.fresh = false; sim.shrink = 1; this._say('sprang', t) }
    t.shrink += (sim.shrink - t.shrink) * (1 - Math.exp(-dt * SPRING_RATE))
    if (sl !== null && (!sim.fresh || to === null) && canLoad(t.look) && this.sleighs.canLoad(sl.id).ok) {
      this.release()
      this._finish(t, 'load', t.pose, t.shrink, sl.id)
      return
    }
    if (to === null && Math.hypot(st.vx, st.vz) < STILL_MPS) { this._finish(t, 'lie', st.pose, sim.shrink); return }
    this._send(t)
  }

  /** The sleigh whose bed the middle of `t` is over, or null; while it is shrunk, also the one it would be over at full size, or springing back would put it on again. */
  _over(t) {
    for (const sl of this.sleighs.list()) {
      const bed = this._bed(sl)
      if (overBed(t.look, t.pose, bed, t.shrink) || (t.shrink < 0.99 && overBed(t.look, t.pose, bed))) return sl
    }
    return null
  }

  _send(t, now = false) {
    if (!now && this.store.now() - t.sentAt < SEND_S * 1000) return
    const { kind } = t.sim
    this._write(t, kind === 'slide' ? 'stand' : kind === 'raise' ? 'rise' : 'lie', t.pose, t.sim.shrink ?? 1)
  }

  _finish(t, state, pose, shrink = 1, sleigh = '') {
    t.sim = null
    this._write(t, state, pose, shrink, sleigh)
  }

  /** A tree on its sleigh: eased onto the bed over LOAD.seconds, then moving as one with it, in the bed's own frame so it tips with the hill. */
  _ride(t, dt) {
    const sl = this.sleighs.get(t.data[13])
    if (sl === null) {
      t.lost += dt
      if (t.lost > LOST_S) this._write(t, 'lie', this._laid(t, t.pose))
      return
    }
    t.lost = 0
    const u = Math.min(1, this._age(t) / 2)
    const bed = _bedM.fromArray(this.sleighs.bedPose(sl))
    _bedQ.setFromRotationMatrix(bed)
    _bedInv.copy(bed).invert()
    const from = t.from ?? poseOf(t.data)
    _p.set(from.x, from.y, from.z).applyMatrix4(_bedInv)
    _q.set(from.qx, from.qy, from.qz, from.qw).premultiply(_q2.copy(_bedQ).invert())
    const out = loadPose(t.look, { x: _p.x, y: _p.y, z: _p.z, qx: _q.x, qy: _q.y, qz: _q.z, qw: _q.w }, LOCAL_BED, u)
    _p.set(out.pose.x, out.pose.y, out.pose.z).applyMatrix4(bed)
    _q.set(out.pose.qx, out.pose.qy, out.pose.qz, out.pose.qw).premultiply(_bedQ)
    Object.assign(t.pose, { x: _p.x, y: _p.y, z: _p.z, qx: _q.x, qy: _q.y, qz: _q.z, qw: _q.w })
    t.shrink = u < 1 ? Math.min(t.fromShrink ?? 1, out.shrink) : out.shrink
  }

  // ---- for the drawing and the talk ------------------------------------------------

  /** The model frame of tree `key` into `out`; false for one she does not know. */
  frameOf(key, out) {
    const t = this.trees.get(key)
    if (!t) return false
    treeFrame(t.look, t.pose, t.shrink, out)
    return true
  }

  /** Where the tip is and which way along the ground it points from the cut: { x, z, back: { x, z } }, `back` from the cut to the tip. */
  tipOf(t) {
    const p = worldOf(t.pose, 0, box(t.look).length, 0, t.shrink)
    const { bearing } = lean(t.pose)
    return { x: p[0], y: p[1], z: p[2], back: { x: Math.sin(bearing), z: Math.cos(bearing) } }
  }
}

const _bedM = new THREE.Matrix4(), _bedInv = new THREE.Matrix4(), _bedQ = new THREE.Quaternion()
const LOCAL_BED = { x: 0, y: 0, z: 0, yaw: 0, ...BED_SIZE }
