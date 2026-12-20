// Kettles over a fire, and the wax a beehive melts to in them (design/50-christmas.md): a town house's hearth pot and a castle's cauldrons. Three-free.
//
// An entry is `k:<kettleId>` `[taken]`: the kettle holds wax once it stands. A candle is afloat FIRST_S after the hive went in and AGAIN_S after each
// one taken, read off the entry's own stamp, so every client sees the same candle with nothing sent.

export const FIRST_S = 5
export const AGAIN_S = 8
// A hive let go of this near the pot's surface, across and above, falls in.
const DROP_M = 0.45
const DROP_UP = 1.1

/** The pot in town house `room`'s hearth (render/town-interior.js hearthAt), its soup in room metres. */
export function hearthPot(room) {
  const h = room.hearth, along = h.axis === 'x' ? [1, 0] : [0, 1]
  return { x: h.x + along[0] * 0.05 + h.ix * 0.4, y: 0.612, z: h.z + along[1] * 0.05 + h.iz * 0.4, r: 0.094 }
}

export class Kettles {
  constructor(lasting) {
    this.lasting = lasting
    // The kettles of the room she is in: `{ id, x, y, z, r }`, the surface's middle in the world.
    this.here = []
  }

  /** She came into a room with `kettles`, or left it (none). */
  enter(kettles) {
    this.here = kettles
  }

  waxed(k) {
    return this.lasting.get(`k:${k.id}`) !== null
  }

  /** Seconds the candle in `k` has been afloat, or null while none is. */
  afloat(k) {
    const e = this.lasting.get(`k:${k.id}`)
    if (e === null) return null
    const s = (this.lasting.now() - e.stamp) / 1000 - (e.data[0] === 0 ? FIRST_S : AGAIN_S)
    return s < 0 ? null : s
  }

  /** The kettle a hive let go of at (x, y, z) falls into, or null. */
  under(x, y, z) {
    let best = null, near = DROP_M
    for (const k of this.here) {
      const d = Math.max(0, Math.hypot(k.x - x, k.z - z) - k.r)
      if (d < near && y > k.y - 0.25 && y < k.y + DROP_UP) { best = k; near = d }
    }
    return best
  }

  /** A hive into `k`: wax, if it held none. */
  melt(k) {
    if (!this.waxed(k)) this.lasting.set(`k:${k.id}`, [0])
  }

  /** As items.js `shelves` has it: the floating candle in reach. */
  pickAt(x, y, z, reach) {
    let best = null
    for (const k of this.here) {
      if (this.afloat(k) === null) continue
      const dist = Math.max(0, Math.hypot(k.x - x, k.y - y, k.z - z) - 0.06)
      if (dist < reach && (best === null || dist < best.dist)) best = { dist, size: 0.12, kettle: k, x: k.x, y: k.y, z: k.z }
    }
    return best
  }

  /** The candle out of `kettle`, and the next one begun; the caller makes its record. */
  lift(kettle) {
    const e = this.lasting.get(`k:${kettle.id}`)
    if (e === null) throw new Error(`Kettles.lift: ${kettle.id} holds no wax`)
    this.lasting.set(`k:${kettle.id}`, [e.data[0] + 1])
  }
}
