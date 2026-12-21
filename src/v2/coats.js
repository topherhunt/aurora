// Which coat each deer, fox and hare wears (design/50-christmas.md, "Skins"). Three-free.
//
// An animal draws its coat from its key (render/skins.js), but the first FIRST of each species to wake in a play session wear the plain one. Every client tells
// the room which those are, and an animal any of them has named is plain to all, so no two players see one animal in two coats. A play session starts at a
// page load, a loaded game and a new one. A pet keeps the coat it was tamed in: its save says whether it was one of the plain (`keep`).

import { SKINS, skinOf } from './render/skins.js'

export const FIRST = 10
// The named animals stand in the room's lasting store as `f:<slot>.<species letters>`, a list of keys (`st:4,-2:1`). A session takes the slot longest untouched, so the store never holds more than these.
export const SLOTS = 32
const letters = (key) => key.slice(0, key.indexOf(':'))

export class Coats {
  /** `store` a Lasting. */
  constructor(store) {
    this.store = store
    /** Told of an animal whose coat may be another from now on (wildlife.js). */
    this.changed = () => {}
    this.slot = null
    // Species letters -> the keys this session has named, and how many of them were its first.
    this.mine = new Map()
    this.first = new Map()
    // Entry id -> the keys it names, and all of them together.
    this.named = new Map()
    this.plain = new Set()
    // Key -> the layer of an animal whose coat is told of, and so is not drawn for: a farm's fox.
    this.fixed = new Map()
    store.on('f', (id, data) => {
      const was = this.plain
      if (data === null) this.named.delete(id)
      else this.named.set(id, data)
      this.plain = new Set([...this.named.values()].flat())
      for (const key of was) if (!this.plain.has(key)) this.changed(key)
      for (const key of this.plain) if (!was.has(key)) this.changed(key)
    })
  }

  /** A new play session: the next FIRST of each species are plain. What the last one named stays so, in its own slot. */
  begin() {
    this.slot = null
    this.mine.clear()
    this.first.clear()
  }

  /** The animal keyed `key` wears `skin` on every client. */
  fix(key, skin) { this.fixed.set(key, skin) }

  /** An animal nobody has tamed woke near her. */
  woke(species, key) {
    const n = this.first.get(species) ?? 0
    if (!(species in SKINS) || this.fixed.has(key) || n >= FIRST || this._mine(key).includes(key)) return
    this.first.set(species, n + 1)
    this._name(key)
  }

  /** A pet back from a save, plain however its key draws. */
  keep(key) { if (!this._mine(key).includes(key)) this._name(key) }

  _mine(key) { return this.mine.get(letters(key)) ?? [] }

  _name(key) {
    if (this.slot === null) {
      const at = new Array(SLOTS).fill(0)
      this.store.each('f', (id, _, stamp) => { const i = Number(id.slice(2, id.indexOf('.'))); at[i] = Math.max(at[i], stamp) })
      this.slot = at.indexOf(Math.min(...at))
    }
    const keys = [...this._mine(key), key]
    this.mine.set(letters(key), keys)
    this.store.set(`f:${this.slot}.${letters(key)}`, keys)
  }

  isPlain(key) { return this.plain.has(key) }

  /** The array layer + 1 of the coat the animal wears, 0 the plain one. */
  of(species, key) { return this.fixed.get(key) ?? (this.plain.has(key) ? 0 : skinOf(species, key)) }

  /** Whether the stag keyed `key` has the red nose. */
  redNosed(key) { return this.of('stag', key) === 1 }
}
