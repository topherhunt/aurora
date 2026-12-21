// Handing things to the yetis and the dreapers (design/30-leafkin.md "Handing them things"): what she holds out at a fist or chest for holdS the beast takes into its left fist, and eats, lets fall or carries about.
// The thing is an ordinary loose one (hands.js entrust) that its beast poses, so anyone may take it back out of the fist. The giver alone rolls what becomes of it and tells the room, `gb:` and the beast's key; every client finds the thing by its room id and plays the rest from the room's clock.
import THREE from '../../three-instance.js'
import { edible } from '../eating.js'
import { snap } from '../creature-net.js'
import { hash32 } from '../../sim/score.js'
import { ARM_CLIPS, FEED } from './arm-clips.js'
import { HANDOVER, KEPT } from './handovers.js'

// `food` and `goods`: the odds a thing is eaten at once or dropped after dropS, carried for carryS otherwise. A thing robbed of leaves its beast sulking sulkS, taking nothing; one the room never names within missS is given up on, and one whose keeper is lateS late in letting go falls here anyway. The reaches are HANDOVER's, for a body tallM tall.
export const BEAST_GIFTS = { food: { eat: 0.6, drop: 0.15 }, goods: { eat: 0, drop: 0.35 }, dropS: 1.5, carryS: 180, sulkS: 10, missS: 5, lateS: 2, tallM: 1.75 }
const WIRE = 'gb:'
const ACTS = ['eat', 'drop', 'hold']

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _fist = new THREE.Vector3(), _along = new THREE.Vector3()
const _q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

/** A loose thing's room id as two numbers an anchor can carry, and back. */
export function idParts(id) {
  const [hi, lo] = id.split('-')
  return [parseInt(hi, 16), parseInt(lo, 36)]
}
export const idOf = (hi, lo) => `${hi.toString(16).padStart(8, '0')}-${lo.toString(36)}`

export class BeastGifts {
  /**
   * `layers` those whose beasts take things (Snowmen, Dreapers): `holders(into)` pushes the drawn ones and `holder(key)` finds one or null, each as `{ key, c, layer, puppet, x, y, z, size, heading, dy }`, world but for the puppet, `dy` below it; `wants(kind)`; `handsOff(c)` whether it is in no state to hold a thing, and `speaks(c)` whether this client says so; `grasp(c, clip, T, s)` plays a clip over what it does and stands it still; `remark(c, what, roll)` its voice at 'take', 'drop' and 'robbed'.
   * `net` the Netplay (`id`, `peers`); `take(lure)` and `bite(x, y, z)` as Handovers has them.
   */
  constructor({ layers, hands, net, take, bite, rand = Math.random }) {
    this.layers = layers
    this.hands = hands
    this.net = net
    this.take = take
    this.bite = bite
    this.rand = rand
    // Her lure -> the beast it is held out to and for how long, `{ key, t }`.
    this.offers = new Map()
    // Beast's key -> what it has in hand.
    this.live = new Map()
    this.sulks = new Map()
    this.outbox = []
    this.now = 0
    this._near = []
  }

  /** Once a frame before the hands': `lures` everything held out (hands.lures), `seconds` the room's clock. */
  update(lures, seconds, dt) {
    this.now = seconds
    for (const l of this.offers.keys()) if (!lures.includes(l)) this.offers.delete(l)
    const near = this._near
    near.length = 0
    for (const l of lures) {
      if (l.by !== null || KEPT.has(l.kind) || l.kind === 'sword') continue
      if (near.length === 0) for (const layer of this.layers) layer.holders(near)
      this._offer(l, near, dt)
    }
    for (const g of [...this.live.values()]) this._step(g)
  }

  _find(key) {
    for (const layer of this.layers) {
      const b = layer.holder(key)
      if (b !== null) return b
    }
    return null
  }

  /** `name`d bone of `b` in the world, into `out`. */
  _bone(b, name, out) {
    const i = b.puppet.skeleton.bones.findIndex((q) => q.name === THREE.PropertyBinding.sanitizeNodeName(name))
    if (i < 0) throw new Error(`BeastGifts: ${b.key} has no bone ${name}`)
    out.setFromMatrixPosition(b.puppet.skeleton.bones[i].matrixWorld).applyMatrix4(b.puppet.group.matrix)
    out.y += b.dy
    return out
  }

  _arm(b, side) { return b.layer.asset.arms.find((a) => a.side === side) }

  /** How near `l` is to being in `b`'s hands, 0 at the middle of a hand or the chest and 1 at its reach. */
  _reach(b, l) {
    if (Math.hypot(l.x - b.x, l.z - b.z) > b.size || (b.puppet.baked && b.puppet.baking)) return Infinity
    const k = b.size / BEAST_GIFTS.tallM, arms = [this._arm(b, 1), this._arm(b, -1)]
    const chest = this._bone(b, arms[0].shoulder, _a).add(this._bone(b, arms[1].shoulder, _b)).multiplyScalar(0.5)
    chest.y -= HANDOVER.chestDown * b.size
    let best = chest.distanceTo(l) / (HANDOVER.chest * k)
    for (const a of arms) best = Math.min(best, this._bone(b, a.chain.at(-1), _b).distanceTo(l) / (HANDOVER.hand * k))
    return best
  }

  _offer(l, near, dt) {
    const was = this.offers.get(l)
    let to = null, best = 1
    for (const b of near) {
      const g = this.live.get(b.key)
      if (!b.layer.wants(l.kind) || b.layer.handsOff(b.c) || this.now < (this.sulks.get(b.key) ?? 0)) continue
      if (g !== undefined && (g.act !== 'hold' || this.now - g.T < ARM_CLIPS.take.s)) continue
      const d = this._reach(b, l) / (was?.key === b.key ? HANDOVER.keeps : 1)
      if (d < best) { best = d; to = b }
    }
    if (to === null) { this.offers.delete(l); return }
    const o = was?.key === to.key ? was : { key: to.key, t: 0 }
    this.offers.set(l, o)
    o.t += dt
    if (o.t < HANDOVER.holdS) return
    this.offers.delete(l)
    this._give(l, to.key)
  }

  /** Her thing taken by beast `key`, and the room told. */
  _give(l, key) {
    const given = this.take(l)
    // Something else had it out of her hand this frame.
    if (given === null) return
    const odds = edible(given.rec) ? BEAST_GIFTS.food : BEAST_GIFTS.goods, r = this.rand()
    const act = r < odds.eat ? 'eat' : r < odds.eat + odds.drop ? 'drop' : 'hold'
    const T = snap(this.now), end = snap(T + { eat: FEED.s, drop: BEAST_GIFTS.dropS, hold: BEAST_GIFTS.carryS }[act])
    const item = this.hands.entrust(given.slot, given.x, given.y, given.z, given.q)
    this._begin({ key, T, act, end, by: null, id: item.netId, from: { x: given.x, y: given.y, z: given.z } }, item)
    if (item.netId !== null) this.outbox.push([WIRE + key, T, snap(given.x), snap(given.y), snap(given.z), 0, -1, act, null, ...idParts(item.netId), end])
  }

  /** `item` null until the room's copy of the thing has come. */
  _begin(gift, item) {
    const was = this.live.get(gift.key)
    if (was) this._letGo(was, was.by === null)
    const g = { ...gift, item: null, q: null, scale: null, off: null, bites: 0, heard: this.now }
    this.live.set(g.key, g)
    if (item !== null) this._have(g, item)
    const b = this._find(g.key), s = g.act === 'eat' ? FEED.s : ARM_CLIPS.take.s
    if (b === null || this.now - g.T >= s) return
    b.layer.grasp(b.c, g.act === 'eat' ? 'feed' : 'take', g.T, s)
    b.layer.remark(b.c, 'take', this._roll(g))
  }

  _have(g, item) {
    g.item = item
    g.q = item.q.clone()
    g.scale = item.rec.scale.slice()
    g.off = item.off.clone()
  }

  _roll(g) { return hash32(Math.round(g.T * 1000)) / 4294967296 }

  /** Whether this client ends the gift for the room: its giver does, or the first by id once the giver has left. */
  _keeps(g) {
    if (g.by === null || g.by === this.net.id) return true
    if (this.net.peers.has(g.by)) return false
    for (const id of this.net.peers.keys()) if (id < this.net.id) return false
    return true
  }

  _step(g) {
    const t = this.now - g.T
    if (g.item === null) {
      const item = this.hands.loose.find((i) => i.netId === g.id)
      if (item === undefined) {
        if (this.now - g.heard > BEAST_GIFTS.missS) this.live.delete(g.key)
        return
      }
      this._have(g, item)
    } else if (!this.hands.loose.includes(g.item)) {
      this.live.delete(g.key)
      // The last bite down, its keeper has it gone a moment before this clock says.
      if (g.act !== 'eat' || t < HANDOVER.bites.at(-1)) this._robbed(g)
      return
    }
    const b = this._find(g.key), mine = this._keeps(g)
    if (this.now >= g.end) {
      if (g.act === 'eat') {
        this.live.delete(g.key)
        if (mine) this.hands.lift(g.item)
        else this.hands.netLift(g.id)
      } else if (mine || this.now > g.end + BEAST_GIFTS.lateS) this._letGo(g, mine)
      return
    }
    if (b !== null && b.layer.handsOff(b.c) && b.layer.speaks(b.c)) { this._letGo(g, true); return }
    this._pin(g, b, t)
  }

  /** The thing on its way from the giver's hand to the left fist, then in it, smaller by each bite; where it last was while the beast is not drawn here. */
  _pin(g, b, t) {
    const { item } = g
    item.state = 'grip'
    if (g.act === 'eat') {
      const bites = HANDOVER.bites.filter((s) => t >= s).length, left = 1 - bites / (HANDOVER.bites.length + 1)
      if (bites > g.bites && b !== null) this.bite(b.x, b.y + b.size * 0.75, b.z)
      g.bites = bites
      for (let i = 0; i < 3; i++) item.rec.scale[i] = g.scale[i] * left
      item.off.copy(g.off).multiplyScalar(left)
    }
    if (b === null || b.puppet === null || (b.puppet.baked && b.puppet.baking)) return
    const arm = this._arm(b, 1)
    this._bone(b, arm.chain.at(-1), _fist)
    _along.subVectors(_fist, this._bone(b, arm.elbow, _b)).normalize()
    _fist.addScaledVector(_along, item.rec.size * 0.3)
    const u = Math.max(0, Math.min(1, (t - HANDOVER.from) / (HANDOVER.to - HANDOVER.from))), k = u * u * (3 - 2 * u)
    item.x = g.from.x + (_fist.x - g.from.x) * k
    item.y = g.from.y + (_fist.y - g.from.y) * k
    item.z = g.from.z + (_fist.z - g.from.z) * k
    item.q.copy(g.q).slerp(_q.setFromAxisAngle(UP, b.heading), k)
  }

  /** The thing let fall from where it is; `tell` when this client says so, and the room is told. */
  _letGo(g, tell) {
    this.live.delete(g.key)
    if (g.item !== null && this.hands.loose.includes(g.item)) this.hands.letFall(g.item, tell)
    const b = this._find(g.key)
    if (b !== null && g.act === 'drop') b.layer.remark(b.c, 'drop', this._roll(g))
    if (tell && g.id !== null) this.outbox.push([WIRE + g.key, snap(this.now), snap(g.from.x), snap(g.from.y), snap(g.from.z), 0, -1, 'over', null, ...idParts(g.id), snap(this.now)])
  }

  /** The thing taken back out of its fist. */
  _robbed(g) {
    this.sulks.set(g.key, this.now + BEAST_GIFTS.sulkS)
    const b = this._find(g.key)
    if (b !== null) b.layer.remark(b.c, 'robbed', this._roll(g))
  }

  // -- the room (creature-net.js) ----------------------------------------------

  pending(into) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
  }

  apply([wire, T, x, y, z, , , act, by, hi, lo, end], now) {
    const key = wire.slice(WIRE.length), id = idOf(hi, lo), was = this.live.get(key)
    this.now = now
    if (act === 'over') {
      if (was !== undefined && was.id === id) this._letGo(was, false)
      return
    }
    if (!ACTS.includes(act)) throw new Error(`BeastGifts: no act ${act}`)
    if (was !== undefined && (was.id === id || was.T > T)) return
    this._begin({ key, T, act, end, by, id, from: { x, y, z } }, null)
  }
}
