// Eases her out of a creature or a person that has come to stand where she is. Her own walk only stops her ENTERING a body
// (Player._tryMove), so one that walks or turns into her is moved off here. Each client moves its own player alone, and her pose
// is already sent.
//
// COST: the nearer the nearest body, the sooner the next look (PUSH.farS, nearS, closeS), so a frame between looks pays one
// subtraction. Only while a push runs are the bodies asked for every frame.

export const PUSH = {
  farS: 1, // between looks with no body within nearM of her
  nearM: 4,
  nearS: 0.5, // with one within nearM
  closeM: 1,
  closeS: 0.1, // with one within closeM
  leadS: 0.5, // one whose own movement has it in her this soon pushes her already: the ease starts slow, and a walking drake's head would be through hers
  leadM: 0.5, // and she is kept ahead of it by what it walks in leadS, up to this
  jumpV: 4, // m/s; the nearest body moving faster between two looks is another body
  easeS: 1, // out of a still body in this long, smoothstep
  holdS: 0.5, // clear this long before a push ends, so a body still pressing carries her at its edge and does not pulse
  speed: 2, // m/s she is moved at most: a body 1.3 m deep in easeS, and a running strider passes over her
  gap: 0.02, // she is set down this far past a body's edge, and one starts a push this far inside it: her own walk stops her on the edge
  stepM: 0.3, // the way out is tested this far at a time, and this far ahead of her
  reachM: 4, // the longest way out
}
const TURNS = 12

const smooth = (t) => t * t * (3 - 2 * t)

/** A body layer of upright people, answering with the nearest: `each(add)` calls add(x, y, z, r, h) for every one, feet at y, r its girth and h its height. */
export function peopleLayer(each) {
  let qx, qz, qPad, qOut, qWalk, gap
  const add = (x, y, z, r, h) => {
    const g = Math.hypot(x - qx, z - qz) - r
    if (g > gap || !qWalk.level(y, y + h)) return
    gap = g
    qOut.x = x; qOut.z = z; qOut.r = r + qPad
  }
  return {
    bodyAt(x, z, pad, out, skip, walk) {
      qx = x; qz = z; qPad = pad; qOut = out; qWalk = walk; gap = pad; qOut.r = NaN
      each(add)
      return Number.isNaN(qOut.r) ? null : out
    },
  }
}

export class BodyPush {
  /** `player` is moved; the bodies are its walk's (addBody) and those of `soft`, layers that push her but do not stop her walking in. */
  constructor(player, soft = []) {
    this.player = player
    this.soft = soft
    this.wait = 0
    this.active = false
    this._t = 0
    this._clear = 0
    this._ux = this._uz = 0
    // The way out was turned off straight-from-the-body by something in the way, so it is held and not re-aimed.
    this._turned = false
    this._ob = { x: 0, z: 0, r: 0 }
    this._near = { x: 0, z: 0, r: 0 }
    // At the last look: whether a body was close, its nearest point to her, and where she was. And how far ahead of a moving one she is kept in this push.
    this._was = { near: false, x: 0, z: 0, ox: 0, oz: 0 }
    this._lead = 0
    const feet = () => player.standY, k = () => player.scale
    this._level = { level: (y0, y1) => y1 >= feet() + 0.3 * k() && y0 <= feet() + 1.9 * k() }
  }

  /** Once a frame after she has moved; `free` is whether she is on her feet to be pushed. */
  update(dt, free) {
    if (this.active) {
      if (free) this._press(dt)
      else this._end()
      return
    }
    this.wait -= dt
    if (this.wait > 0) return
    const was = this._was, since = PUSH.closeS - this.wait, known = was.near
    this.wait = PUSH.farS
    was.near = false
    if (!free) return
    const o = this.player.originPosition(), pad = this.player.th.trunkPad, k = this.player.scale
    if (this._at(o.x, o.z, pad + PUSH.nearM * k) === null) return
    this.wait = PUSH.nearS
    const close = pad + PUSH.closeM * k
    // What it moved is read from where she stood then: its nearest point slides along it as she walks by.
    this._lead = known && this._nearest(was.ox, was.oz, close) !== null ? this._coming(o, (this._ob.x - was.x) / since, (this._ob.z - was.z) / since, pad, close) : 0
    const ob = this._nearest(o.x, o.z, close)
    if (ob === null) return
    this.wait = PUSH.closeS
    was.near = true
    was.x = ob.x; was.z = ob.z; was.ox = o.x; was.oz = o.z
    if (this._lead === 0 && this._at(o.x, o.z, pad - PUSH.gap * k) === null) return
    if (!this._plan(o.x, o.z)) { this._end(); return }
    this.active = true
    this._t = this._clear = 0
  }

  _end() {
    this.active = false
    this.wait = PUSH.nearS
    this._was.near = false
  }

  /** How far ahead of the body in `_ob`, moving at (vx, vz), she is to be kept: 0 unless going that far brings it within `pad` of her; `close` is the pad `_ob` was read with. */
  _coming(o, vx, vz, pad, close) {
    const ob = this._ob, v = Math.hypot(vx, vz), k = this.player.scale
    if (!(v > 0.05 * k && v < PUSH.jumpV * k)) return 0
    const dx = o.x - ob.x, dz = o.z - ob.z, near = (dx * vx + dz * vz) / (v * v)
    if (near <= 0) return 0
    const lead = Math.min(v * PUSH.leadS, PUSH.leadM * k), t = Math.min(near, lead / v)
    return Math.hypot(dx - vx * t, dz - vz * t) < ob.r - close + pad ? lead : 0
  }

  /** Where she is set down, as a pad round a body. */
  get _line() { return this.player.th.trunkPad + PUSH.gap * this.player.scale + this._lead }

  /** A body within `pad` of (x, z) on her level, as obstacleAt answers. */
  _at(x, z, pad) {
    for (const layer of this.player.th.bodies) if (layer.bodyAt(x, z, pad, this._ob, null, this._level) !== null) return this._ob
    for (const layer of this.soft) if (layer.bodyAt(x, z, pad, this._ob, null, this._level) !== null) return this._ob
    return null
  }

  /** As _at, but of every layer's the nearest, so a led strider does not hide the one leading it. */
  _nearest(x, z, pad) {
    const ob = this._ob, n = this._near
    let gap = Infinity
    const ask = (layer) => {
      if (layer.bodyAt(x, z, pad, ob, null, this._level) === null) return
      const g = Math.hypot(x - ob.x, z - ob.z) - ob.r
      if (g < gap) { gap = g; n.x = ob.x; n.z = ob.z; n.r = ob.r }
    }
    this.player.th.bodies.forEach(ask)
    this.soft.forEach(ask)
    if (gap === Infinity) return null
    ob.x = n.x; ob.z = n.z; ob.r = n.r
    return ob
  }

  /** How far along the unit (ux, uz) from (x, z) is clear of every body, or Infinity past PUSH.reachM. */
  _exit(x, z, ux, uz) {
    const reach = PUSH.reachM * this.player.scale, pad = this._line
    let t = 0
    while (t <= reach) {
      const ob = this._at(x + ux * t, z + uz * t, pad)
      if (ob === null) return t
      const dx = x + ux * t - ob.x, dz = z + uz * t - ob.z, b = dx * ux + dz * uz, r = ob.r + 1e-5
      t += Math.sqrt(b * b + r * r - dx * dx - dz * dz) - b
    }
    return Infinity
  }

  /** Aims her at the nearest clear standing place, of TURNS ways out round her; false with none. */
  _plan(x, z) {
    const ob = this._at(x, z, this._line)
    const a0 = Math.atan2(z - ob.z, x - ob.x), ways = []
    for (let i = 0; i < TURNS; i++) {
      const a = a0 + (i / TURNS) * 2 * Math.PI, ux = Math.cos(a), uz = Math.sin(a)
      const len = this._exit(x, z, ux, uz)
      if (len < Infinity) ways.push({ ux, uz, len, turned: i !== 0 })
    }
    ways.sort((a, b) => a.len - b.len)
    const way = ways.find((w) => this._open(x, z, w))
    if (way === undefined) return false
    this._ux = way.ux
    this._uz = way.uz
    this._turned = way.turned
    return true
  }

  /** Whether she can be moved the whole of `way` from (x, z) and stands clear at its end. */
  _open(x, z, { ux, uz, len }) {
    const p = this.player, n = Math.ceil(len / (PUSH.stepM * p.scale)), d = len / n
    let y = p.standY
    for (let i = 0; i < n; i++) {
      y = p.footing(x + ux * d * i, z + uz * d * i, y, ux * d, uz * d)
      if (Number.isNaN(y)) return false
    }
    return p.th.obstacleAt(x + ux * len, z + uz * len, this._ob) === null
  }

  _press(dt) {
    const p = this.player, o = p.originPosition(), t0 = this._t
    this._t = Math.min(PUSH.easeS, t0 + dt)
    const ob = this._at(o.x, o.z, this._line)
    if (ob === null) {
      this._turned = false
      this._clear += dt
      if (this._clear >= PUSH.holdS) this._end()
      return
    }
    this._clear = 0
    // Straight off the body as it turns, unless that swings back on her: between two bodies it would push her to and fro.
    const dx = o.x - ob.x, dz = o.z - ob.z, d = Math.hypot(dx, dz)
    if (!this._turned && d > 1e-3 && dx * this._ux + dz * this._uz > 0) {
      this._ux = dx / d
      this._uz = dz / d
    }
    const left = this._exit(o.x, o.z, this._ux, this._uz)
    if (left === Infinity) { this._end(); return }
    // The share of what is left that this frame owes the ease: all of it once the ease is over.
    const s0 = smooth(t0 / PUSH.easeS), share = t0 >= PUSH.easeS ? 1 : (smooth(this._t / PUSH.easeS) - s0) / (1 - s0)
    const step = Math.min(left * share, PUSH.speed * p.scale * dt)
    if (step > 0 && !p.push(this._ux, this._uz, step, Math.min(left, PUSH.stepM * p.scale))) this._end()
  }
}
