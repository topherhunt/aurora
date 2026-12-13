// ---------------------------------------------------------------------------
// The room's creatures: what the creature layers owe the relay and what the
// relay tells them of everyone else's (server/src/main.js, "the creatures
// someone is interacting with"; _notes/creature-sync.md).
//
// OUT: every anchor a layer hands over through pending() -- this client the
// authority for an animal after her lure, and its final rejoin anchor -- and
// every lured set through pendingLured() -- which of a swarm bed's creatures
// her hand has -- goes to the relay as it is owed, one message each. With no
// relay open it is dropped: nothing is queued, since the next anchor or set
// a second on says everything this one did, and a rejoin the room never
// heard leaves the animal on its plan, which is where a room that never saw
// the lure has it.
//
// IN: the relay sends the anchors and lured sets written since this client
// last heard, the whole map on a welcome. Each goes to the layer whose key
// prefix it wears (a wildlife key is `st:tile:index`, a frog bed's `fg:tile`,
// say), an anchor at the room's clock. One stamped with this client's own id
// would be its own echoed back, and is dropped.
//
// HEARD: every anchor through here in the last chapter, the room's and this
// client's own (stamped with its id, as the relay would), outlives the net
// itself: a room change disposes it, and the relay sends a client only what
// it has not heard. A layer added later is handed those of its prefixes; its
// own come too only to a layer with `hearsOwn` (the glade's villagers, the
// gatherer), since the rest never see their own and would read them as a
// peer's. forgetHeard() on leaving the relay's room.
//
// A RELEASE rides the same channel as one anchor in mode DROP: the second a
// hand let a creature go, where, which way its head faced, and the few
// numbers the creature was dressed in, so the layer that grew it can let the
// same creature go at the same spot on every client rather than the peers
// watching it vanish into a hand and never land. The layers whose whole life
// is closed form (butterflies, spiders, crabs, grasshoppers) send nothing
// else at all.
// ---------------------------------------------------------------------------

import { CHAPTER_S, keyHash } from '../sim/score.js'

const heard = new Map()
/** On leaving the relay's room, or between gate blocks: what was heard there is not for the next. */
export const forgetHeard = () => heard.clear()
const remember = (anchor, now) => {
  heard.set(anchor[0], anchor)
  for (const [k, a] of heard) if (a[1] < now - CHAPTER_S) heard.delete(k)
}

// The relay drops, without a word to anyone, an anchor with anything but a number or null past its ninth field (server/src/main.js validAnchor).
function checkFields(a) {
  for (let i = 9; i < a.length; i++) if (a[i] !== null && !Number.isFinite(a[i])) throw new Error(`CreatureNet: ${a[0]} field ${i} is ${JSON.stringify(a[i])}, which the relay drops`)
}

export const DROP = 'drop'
// A drop is named to the millimetre on both sides of the wire -- by the layer
// before it makes the key, and by the anchor that carries it -- so the key two
// clients make of the one release is the one key, and the anchor stays inside
// the relay's ANCHOR_MAX_JSON.
export const snap = (v) => Math.round(v * 1000) / 1000
// The room's name for a release: the layer's own key for it, hashed into the
// layer's prefix. A drop key carries a decimal point and the relay's keys are
// `[a-z0-9:,-]`, so the key itself cannot go as the name.
export const dropWire = (prefix, key) => `${prefix}:d${keyHash(key).toString(36)}`

export class CreatureNet {
  /**
   * `netplay` the Netplay, `clock` the WorldClock, `layers` a list of
   * `{ layer, prefixes }`: a layer with pending(into) and apply(anchor, now)
   * or with pendingLured(into) and applyLured(set), and the first words of
   * the keys it owns.
   */
  constructor(netplay, clock, layers) {
    if (!netplay || typeof netplay.sendAnchor !== 'function') throw new Error('CreatureNet needs the Netplay')
    if (!clock || typeof clock.seconds !== 'number') throw new Error('CreatureNet needs the WorldClock')
    this.netplay = netplay
    this.clock = clock
    this.layers = []
    this.byPrefix = new Map()
    for (const entry of layers) this.add(entry.layer, entry.prefixes)
    this.out = []
    this.unknown = new Set()
    this.stats = { sent: 0, dropped: 0, heard: 0, luredSent: 0, luredHeard: 0 }
  }

  /** A layer joining after boot, once its keys' prefixes are known. */
  add(layer, prefixes) {
    const anchors = typeof layer?.pending === 'function' && typeof layer.apply === 'function'
    const lured = typeof layer?.pendingLured === 'function' && typeof layer.applyLured === 'function'
    if (!anchors && !lured) throw new Error('CreatureNet: a layer needs pending() and apply(), or pendingLured() and applyLured()')
    if (!Array.isArray(prefixes) || prefixes.length === 0) throw new Error('CreatureNet: a layer needs its key prefixes')
    for (const p of prefixes) {
      if (this.byPrefix.has(p)) throw new Error(`CreatureNet: prefix ${p} twice`)
      this.byPrefix.set(p, layer)
    }
    this.layers.push(layer)
    if (!anchors) return
    const now = this.clock.seconds
    const me = this.netplay.id
    for (const a of heard.values()) {
      if (!prefixes.includes(a[0].slice(0, a[0].indexOf(':'))) || (a[8] === me && !layer.hearsOwn)) continue
      layer.apply(a, now)
    }
  }

  /** After the layers have stepped this frame, so what they owe leaves now and what came in lands before the next step. */
  update() {
    const out = this.out
    out.length = 0
    for (const layer of this.layers) layer.pending?.(out)
    const now = this.clock.seconds
    const me = this.netplay.id
    for (const anchor of out) {
      checkFields(anchor)
      if (me !== null && me !== undefined) { const own = anchor.slice(); own[8] = me; remember(own, now) }
      if (this.netplay.sendAnchor(anchor)) this.stats.sent++
      else this.stats.dropped++
    }
    out.length = 0
    for (const layer of this.layers) layer.pendingLured?.(out)
    for (const set of out) {
      if (this.netplay.sendLured(set)) this.stats.luredSent++
      else this.stats.dropped++
    }
    const blocks = this.netplay.creatures
    if (blocks.length === 0) return
    for (const block of blocks) {
      for (const anchor of block.anchors ?? []) {
        if (!Array.isArray(anchor) || typeof anchor[0] !== 'string' || anchor[8] === me) continue
        remember(anchor, now)
        const layer = this._layerFor(anchor[0])
        if (!layer?.apply) continue
        layer.apply(anchor, now)
        this.stats.heard++
      }
      for (const set of block.lured ?? []) {
        if (!Array.isArray(set) || typeof set[0] !== 'string' || set[2] === me) continue
        const layer = this._layerFor(set[0])
        if (!layer?.applyLured) continue
        layer.applyLured(set, now)
        this.stats.luredHeard++
      }
    }
    blocks.length = 0
  }

  /** The layer for a creature key, or null for one this build has no layer for -- a peer on a newer one -- said once a prefix. */
  _layerFor(key) {
    const prefix = key.slice(0, key.indexOf(':'))
    const layer = this.byPrefix.get(prefix)
    if (layer) return layer
    if (!this.unknown.has(prefix)) { this.unknown.add(prefix); console.warn(`[net] no creature layer for ${key}`) }
    return null
  }

  /** On leaving a room: what came in for it is not for the next, but what was heard is (forgetHeard). */
  dispose() {
    this.netplay.creatures.length = 0
    this.layers.length = 0
    this.byPrefix.clear()
  }
}
