// Small things between the purse's brown cells and a hand (design/42-valuables.md, A fistful), decided here and done by main.js.

// Seconds a press is held before it counts as a hold, and between one thing and the next while it is.
export const FIST = { holdS: 0.35, everyS: 0.2 }

export class Fistful {
  /** `take(key, kind)`: one of the kind into that hand, false when it cannot be; `stow(key)`: what small things that hand has, back in the purse. */
  constructor({ take, stow }) {
    this.take = take
    this.stow = stow
    this.on = null
  }

  /** Hand `key`, with `small` (the small kind in it, or null), presses the cell of `kind`, which has `left` in it. A fistful goes back, but on its own kind's cell, where a hold would add to it, only at the release. */
  press(key, kind, small, left) {
    this.on = null
    if (small !== null && (small !== kind || left === 0)) this.stow(key)
    else if (small !== null || this.take(key, kind)) this.on = { key, kind, t: 0, next: FIST.holdS, back: small !== null }
  }

  /** Each frame: whether the press is still `down`, and the kind whose cell it points at, or null. */
  step(dt, down, kind) {
    const on = this.on
    if (on === null) return
    if (!down && on.back) this.stow(on.key)
    if (!down || kind !== on.kind) { this.on = null; return }
    on.t += dt
    if (on.t < on.next) return
    on.next += FIST.everyS
    on.back = false
    if (!this.take(on.key, on.kind)) this.on = null
  }
}
