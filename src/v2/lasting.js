// The lasting things of a room: felled and raised trees, what hangs on them, sleighs, hives, wreaths, kettles (design/50-christmas.md has each kind's data). Three-free.
//
// An entry is `[id, stamp, data]`: `id` a kind letter and a name, `stamp` wall-clock ms and always past the entry it replaces, `data` a flat array of numbers and
// strings, or null once the thing is gone. The newest stamp wins, so two saves of one room merge whoever loads first; nulls are kept and saved, or an older save
// would bring a thing back. The relay keeps them too (server/src/main.js applyLasting), and every client sends all it knows at each welcome.

// Held to by the relay, which refuses a whole batch for one bad entry: server/src/main.js LASTING_*.
export const BATCH = 16
export const DATA_MAX = 64
export const JSON_MAX = 640
const ID = /^[a-z]:[0-9a-z_.-]{1,40}$/

export function valid(e) {
  return Array.isArray(e) && e.length === 3 && typeof e[0] === 'string' && ID.test(e[0]) && Number.isInteger(e[1]) && e[1] > 0 &&
    (e[2] === null || (Array.isArray(e[2]) && e[2].length <= DATA_MAX && e[2].every((v) => typeof v === 'string' || Number.isFinite(v)) && JSON.stringify(e[2]).length <= JSON_MAX))
}

/** Whether entry `a` replaces `b`: the newer stamp, and on a tie the larger JSON, so every client picks the same one. */
export const replaces = (a, b) => a[1] !== b[1] ? a[1] > b[1] : JSON.stringify(a[2]) > JSON.stringify(b[2])

export class Lasting {
  /** `now()` is wall-clock ms, the relay's where it is known. */
  constructor(now) {
    this.now = now
    this.entries = new Map()
    this.unsent = new Set()
    this.hears = new Map()
  }

  /** `fn(id, data, mine)` at every change to a kind's entries, her own (`mine`) and the room's, and once now for each that already stands. Returns what stops it. */
  on(letter, fn) {
    if (!/^[a-z]$/.test(letter)) throw new Error(`Lasting.on: ${letter}`)
    if (!this.hears.has(letter)) this.hears.set(letter, [])
    this.hears.get(letter).push(fn)
    this.each(letter, (id, data) => fn(id, data, false))
    return () => { this.hears.set(letter, this.hears.get(letter).filter((f) => f !== fn)) }
  }

  /** `{ stamp, data }` of what stands at `id`, or null when nothing does. */
  get(id) {
    const e = this.entries.get(id)
    return e === undefined || e[2] === null ? null : { stamp: e[1], data: e[2] }
  }

  each(letter, fn) {
    for (const [id, stamp, data] of [...this.entries.values()]) if (id[0] === letter && data !== null) fn(id, data, stamp)
  }

  /** `data` at `id` from now on, for the whole room; null when it is gone. Numbers are kept to a tenth of a millimetre. */
  set(id, data) {
    const was = this.entries.get(id)
    if (data === null && (was === undefined || was[2] === null)) return
    const e = [id, Math.max(Math.round(this.now()), was === undefined ? 1 : was[1] + 1), data === null ? null : data.map((v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v))]
    if (!valid(e)) throw new Error(`Lasting.set: a malformed entry ${JSON.stringify(e).slice(0, 200)}`)
    this.entries.set(id, e)
    this.unsent.add(id)
    this._tell(e, true)
  }

  /** What the room says, as the relay or a save has it. */
  merge(list) {
    for (const e of list) {
      if (!valid(e)) throw new Error(`Lasting.merge: a malformed entry ${JSON.stringify(e).slice(0, 200)}`)
      const was = this.entries.get(e[0])
      if (was !== undefined && !replaces(e, was)) continue
      this.entries.set(e[0], e)
      this.unsent.delete(e[0])
      this._tell(e, false)
    }
  }

  _tell([id, , data], mine) {
    for (const fn of this.hears.get(id[0]) ?? []) fn(id, data, mine)
  }

  /** Everything she knows owed to the room again: a relay just welcomed her, and may have forgotten. */
  resend() {
    this.unsent = new Set(this.entries.keys())
  }

  /** One BATCH of what is owed to `send`, if it takes it. */
  flush(send) {
    if (this.unsent.size === 0) return
    const ids = [...this.unsent].slice(0, BATCH)
    if (send(ids.map((id) => this.entries.get(id)))) for (const id of ids) this.unsent.delete(id)
  }

  /** All but the grips ('g:'), the plain animals and the pets' coats ('f:', 'p:', coats.js; a save has her pets' own) and the hives ('h:', bees.js). */
  save() {
    return [...this.entries.values()].filter(([id]) => !'gfhp'.includes(id[0]))
  }

  /** Every entry forgotten and its listeners told, for another room or a new game. */
  clear() {
    const had = [...this.entries.values()]
    this.entries.clear()
    this.unsent.clear()
    for (const [id, stamp, data] of had) if (data !== null) this._tell([id, stamp, null], false)
  }
}
