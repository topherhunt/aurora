// Small things between a stack in the backpack and a hand (design/42-valuables.md, A fistful), decided here and done by main.js.

// Seconds a press is held before it counts as a hold, and between one thing and the next while it is.
export const FIST = { holdS: 0.35, everyS: 0.2 }

export class Fistful {
  /** `take(key, cell)`: one off the stack in `cell` into that hand, false when it cannot be; `stow(key)`: what small things that hand has, back in the backpack. */
  constructor({ take, stow }) {
    this.take = take
    this.stow = stow
    this.on = null
  }

  /** Hand `key`, with `small` (the sort of stacking thing in it, or null), presses `cell`, a stack it can hold more of (that sort) or not (null), or empty (null). A fistful goes back, but on a stack of its own sort, where a hold would add to it, only at the release. */
  press(key, cell, small, more) {
    this.on = null
    if (small !== null && small !== more) this.stow(key)
    else if (small !== null || this.take(key, cell)) this.on = { key, cell, t: 0, next: FIST.holdS, back: small !== null }
  }

  /** Each frame: whether the press is still `down`, and the cell it points at, or null. */
  step(dt, down, cell) {
    const on = this.on
    if (on === null) return
    if (!down && on.back) this.stow(on.key)
    if (!down || cell !== on.cell) { this.on = null; return }
    on.t += dt
    if (on.t < on.next) return
    on.next += FIST.everyS
    on.back = false
    if (!this.take(on.key, on.cell)) this.on = null
  }
}
