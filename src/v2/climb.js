// Climbing a watchtower's, scaffold's or castle's ladder (design/41-palisade-labyrinths.md, design/44-castles.md): on the desktop she walks into it and the walk keys climb; in the headset a hand, holding something or not, takes a rung with its trigger and pulls. Either way Player.hold keeps her height until her next walk or teleport, and reaching the top steps her off at the ladder's exit, or for a ladder with an `act` (a castle's, its head at the trap door) hands that portal to `onAct`. A scaffold's dropped rope lets her down at a steady pace (`rope`).
import { TOWER } from './layers/labyrinths.js'
import { SCAFFOLD } from './layers/scaffold.js'

// Metres a second up or down on the keys; how near the ladder's foot she must stand and how square to it she must face (her gaze along it, as a cosine) to start; how near a rung a hand must be to touch it; how far under a deck her feet may be to teleport onto it, her waist level with it.
export const CLIMB = { speed: 0.9, reach: 0.35, face: 0.5, grip: 0.15, waist: 0.9 }

export class Climb {
  /** Each of `sources` answers ladderAt, rungAt and barred (render/palisades.js, render/castles.js); `onAct(act)` takes a top's portal. */
  constructor(player, sources, onAct) {
    this.player = player
    this.sources = sources
    this.onAct = onAct
    this.ladder = null
    this._sign = 1
    this.grips = { left: null, right: null }
    this._last = null
    this._rope = null
  }

  /** Onto `rope` (Palisades.ropeAt), hanging off the plank's edge at its top. */
  startRope(rope) {
    const p = this.player
    this.ladder = null
    this.grips.left = this.grips.right = null
    this._rope = rope
    p.rig.position.x = rope.x
    p.rig.position.z = rope.z
    p.hold(rope.top)
  }

  /** The rope's descent, before player.update: she goes down at SCAFFOLD.ropeSpeed with her walk spent, and steps off at the ground; a flight or a teleport lets go. */
  rope(dt, input) {
    const r = this._rope
    if (r === null) return
    const p = this.player
    if (!p.held || p.flying) {
      this._rope = null
      return
    }
    input.move = 0
    input.strafe = 0
    const y = p.rig.position.y - SCAFFOLD.ropeSpeed * p.scale * dt
    if (y > r.bottom) {
      p.hold(y)
      return
    }
    this._rope = null
    p.teleportTo(r.x, r.z, r.bottom)
  }

  /** The desktop's move, before player.update: walking at a ladder from its foot (facing in) climbs it, from the deck (facing out) climbs down it, and on it `input.move` is spent (zeroed); a strafe lets go, as does backing off its foot. `fx, fz` her gaze's level unit. */
  desk(dt, input, fx, fz) {
    const p = this.player, o = p.rig.position
    if (this.ladder !== null && !p.held) this.ladder = null
    if (this.ladder === null) {
      if (input.move <= 0 || p.flying || p.swimming || p.travel || p.standY === null) return
      // Anywhere on the deck: its corner posts stand closer than her body is wide, so the ladder is its only way off on foot.
      const l = this._find((s) => s.ladderAt(o.x, o.z, TOWER.foot, p.standY))
      if (l === null) return
      const onDeck = Math.abs(p.standY - l.top) < 0.1
      if (!onDeck && Math.hypot(o.x - l.x, o.z - l.z) > CLIMB.reach) return
      // Down from the deck she faces from the ladder's exit toward its foot; up, against the ladder's face.
      const dx = l.x - l.exitX, dz = l.z - l.exitZ, dl = Math.hypot(dx, dz)
      if (onDeck ? (fx * dx + fz * dz) / dl < CLIMB.face : -(fx * l.ux + fz * l.uz) < CLIMB.face) return
      this.ladder = l
      this._sign = onDeck ? -1 : 1
      o.x = l.x
      o.z = l.z
      p.hold(onDeck ? l.top - 0.01 : Math.max(o.y, l.bottom))
    }
    const l = this.ladder
    if (input.strafe !== 0) {
      this.ladder = null
      return
    }
    const dy = this._sign * input.move * CLIMB.speed * p.scale * dt
    if (dy < 0 && o.y <= l.bottom + 1e-3) {
      this.ladder = null
      p.teleportTo(l.x, l.z, l.bottom)
      if (this._sign < 0) input.move = 0
      return
    }
    this._rise(dy)
    input.move = 0
  }

  /** A headset hand's trigger pressed, its world position `at`: true when it touches a ladder's rung, so whatever it holds does nothing. It takes the rung unless her feet (`body[0]`) are behind its face, something stands between it and her body (`body`, the points her reach runs through) or she is off her feet. */
  take(hand, at, body) {
    const p = this.player
    for (const s of this.sources) {
      const r = s.rungAt(at.x, at.y, at.z, CLIMB.grip)
      if (r === null) continue
      const on = p.held && this.ladder !== null && this.ladder.x === r.x && this.ladder.z === r.z && this.ladder.bottom === r.bottom
      if (!on && (body[0].x - r.px) * r.ux + (body[0].z - r.pz) * r.uz <= 0) return true
      if (!on && body.some((b, i) => s.barred(b, i + 1 < body.length ? body[i + 1] : at))) return true
      // Onto the ladder's foot line, from the ground or from the deck (out past its posts), so the climb runs up through its hatch.
      if (!p.held) {
        p.rig.position.x = r.x
        p.rig.position.z = r.z
      }
      this.grips[hand] = { y: at.y, ladder: r }
      this._last = hand
      this.ladder = r
      if (!p.held) p.hold(p.rig.position.y)
      return true
    }
    return false
  }

  /** That hand this frame, its trigger `pressed` or let go: while it holds a rung the rig moves against the hand so the hand stays on it; the last hand to take one leads. */
  pull(hand, pressed, at) {
    const g = this.grips[hand]
    if (g === null) return
    if (!pressed || !this.player.held) {
      this.grips[hand] = null
      return
    }
    if (this._last !== hand) return
    this.ladder = g.ladder
    this._rise(g.y - at.y)
  }

  /** The deck she is climbing to, { x, y, z } where the ladder comes out on it, once she is up to her waist through it; else null. */
  deck() {
    const p = this.player, l = this.ladder
    if (l === null || l.act || !p.held || p.rig.position.y < l.top - CLIMB.waist * p.scale) return null
    return { x: l.exitX, y: l.top, z: l.exitZ }
  }

  _find(ask) {
    for (const s of this.sources) {
      const l = ask(s)
      if (l !== null) return l
    }
    return null
  }

  // Up the ladder by `dy`: held between its foot and its top, and off onto its exit (or through its act) at the top.
  _rise(dy) {
    const p = this.player, l = this.ladder
    const y = Math.max(l.bottom, p.rig.position.y + dy)
    if (y < l.top) {
      p.hold(y)
      return
    }
    this.ladder = null
    this.grips.left = this.grips.right = null
    if (l.act) {
      p.hold(l.top)
      this.onAct(l.act)
    } else p.teleportTo(l.exitX, l.exitZ, l.top)
  }
}
