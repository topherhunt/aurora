// Who runs a leafkin house's residents for the room (_notes/creature-sync.md, "The house host"): of the players in one house, the one with the lowest netplay id decides what each resident does and sends it as an anchor on every change; the rest play those out. What a player does to a resident (a thing handed over, a talk) goes to the host as an anchor of the player's own.

import { CHAPTER_S } from '../sim/score.js'
import { CaveAnchors, CaveHost, caveKey, parseCaveKey } from './cave-host.js'

export const HOUSE_WIRE = 'hm'
// Trust ids are under 256 (trust.js), so a house and a resident of it are one number.
const IDS = 256
/** Resident `id` of house `house` in the village seeded `seed`; with `who`, that player's doings with it. */
export const houseKey = (seed, house, id, who = null) => caveKey(HOUSE_WIRE, seed, house * IDS + id, who)
/** `{ house, id, who }` of a house key, who null on a resident's own. */
export function parseHouseKey(key) {
  const [, n, who] = parseCaveKey(key)
  return { house: Math.floor(n / IDS), id: n % IDS, who }
}

/** The players in her house, one layer for the glade's whole life (creature-net.js): it keeps what the room says of every house a chapter, so one entered later starts where the room has it. */
export class HouseHost extends CaveHost {
  constructor() {
    super()
    this.anchors = new CaveAnchors()
    // The Residents (render/residents.js) of the house she is in, or null.
    this.residents = null
    this.out = []
  }

  /** Each frame before the residents step: `house` hers, `{ x, z, r, floor }` in the world; her `feet`; `id` her netplay id, null offline; `peers` as CaveHost.update has them. */
  update(house, feet, id, peers, seconds) {
    this.seconds = seconds
    this.me = id === null ? 0 : this.whoOf(id)
    this.players.length = 0
    this.host = true
    this._push(feet.x, feet.y, feet.z, feet.y, this.me, false)
    if (id === null) return
    for (const p of peers) {
      if (p.y < house.floor || Math.hypot(p.x - house.x, p.z - house.z) > house.r) continue
      this._push(p.x, p.y, p.z, Number.isFinite(p.foot) ? Math.min(p.foot, p.y) : p.y - 1.6, this.whoOf(p.by), false)
      if (p.by < id) this.host = false
    }
  }

  send(anchor) {
    this.anchors.put(anchor)
    this.out.push(anchor)
  }

  /** The kept anchors of house `house` of the village seeded `seed`, oldest first, each `{ id, who, a }`. */
  of(seed, house) {
    const out = []
    for (const a of this.anchors.of(HOUSE_WIRE, seed, this.seconds)) {
      const k = parseHouseKey(a[0])
      if (k.house === house) out.push({ id: k.id, who: k.who, a })
    }
    return out
  }

  /** The kept anchor of resident `id` of that house, or null. */
  kept(seed, house, id) { return this.anchors.map.get(houseKey(seed, house, id)) ?? null }

  pending(into) {
    if (this.residents !== null) this.residents.owe()
    for (const a of this.out) into.push(a)
    this.out.length = 0
  }

  apply(a, now) {
    if (a[1] < now - CHAPTER_S) return
    this.anchors.put(a)
    if (this.residents !== null) this.residents.hear(a)
  }
}
