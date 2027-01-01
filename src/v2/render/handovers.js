// Handing things to the townsfolk and the castle folk (design/51-dialogue.md): what she holds out at someone's hand or chest for holdS they reach out and take, and thank her for; a food they may eat there and then.
// One layer for the towns, the road, the house she is in and the castles. Every client stops them for a thing held out, by lures (hands.js); the giver alone decides the handover and tells the room once, `gv:` and the taker's fedKey, and every client plays it from its room time.
import THREE from '../../three-instance.js'
import { CARRIERS } from '../hands.js'
import { HAND_INDEX } from '../hands-net.js'
import { edible, mealOf } from '../eating.js'
import { snap } from '../creature-net.js'
import { hash32 } from '../../sim/score.js'
import { ARM_CLIPS } from './arm-clips.js'
import { dropNeedsHold } from './drop-dial.js'

// The thing held within `hand` m of a fist or `chest` m of the chest (`chestDown` of the body's height under the shoulders), by the taker's grown size; once offered it stays so out to `keeps` times that, since turning to it moves their hand away. They stop and turn to it after noticeS and take it at holdS, `eats` the odds a food is eaten at once. Seconds into the taking: it leaves her hand at `from`, is in their fist by `to`, and they thank her at thankS; a food shrinks at each of `bites`, the last of it going at the clip's end.
export const HANDOVER = { holdS: 2, noticeS: 0.4, hand: 0.22, chest: 0.4, chestDown: 0.1, keeps: 1.5, eats: 0.5, from: 0.3, to: 0.6, thankS: 0.8, bites: [1.3, 1.8, 2.6, 3.1] }
const WIRE = 'gv:'
// Living things that are company rather than goods stay with her.
export const KEPT = new Set(['hob', 'chimeskink'])
/** Whether nobody takes this lure out of her hand: company, or what she must hold the grip to drop, which is given in a talk or not at all. */
export const unhanded = (l) => KEPT.has(l.kind) || dropNeedsHold(l)

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _fist = new THREE.Vector3(), _along = new THREE.Vector3()
const _q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

export class Handovers {
  /** `folk` the Townsfolk, `castle()` the CastleFolk or null, `hands` the Hands; `take(lure)` takes the thing out of her hand, one of a stack, as Hands.giveLure returns it; `bite(x, y, z)` sounds a mouthful. */
  constructor({ folk, castle = () => null, hands, take, bite, rand = Math.random }) {
    this.folk = folk
    this.castle = castle
    this.hands = hands
    this.take = take
    this.bite = bite
    this.rand = rand
    // Lure -> who it is held out to and for how long, `{ key, t, him }`, `him` as _find has them once they have stopped for it.
    this.offers = new Map()
    // Taker's key -> the handover under way.
    this.live = new Map()
    this.outbox = []
    this.thanks = []
    this.now = 0
  }

  /** Once a frame after the townsfolk's: `lures` everything held out (hands.lures), `seconds` the room's clock, `feet` hers. `shy` while no one will come near her. */
  update(lures, seconds, dt, feet, shy = false) {
    this.now = seconds
    for (const l of this.offers.keys()) if (!lures.includes(l)) this._withdraw(l)
    const folk = lures.length > 0 && !shy ? this._near() : []
    for (const l of lures) this._offer(l, folk, dt, feet)
    for (const h of this.live.values()) this._step(h)
  }

  /** Everyone who might take a thing: `{ key, c, res, keep }`, `res` the residents `c` is one of when she is indoors with it and `keep` the castle folk, each else null. */
  _near() {
    const res = this.folk.inside
    if (res !== null) return res.talkers([]).map((c) => ({ key: c.fedKey, c, res, keep: null }))
    const keep = this.castle(), folk = this.folk.shown.filter((c) => c.fedKey !== null && !c.hidden && !c.brawl && c.flee === null).map((c) => ({ key: c.fedKey, c, res: null, keep: null }))
    if (keep !== null) for (const c of keep.talkers([])) if (c.storm === null) folk.push({ key: c.fedKey, c, res: null, keep })
    return folk
  }

  /** Taker `key` as this client has them drawn, or null. */
  _find(key) {
    const keep = key.startsWith('kf') ? this.castle() : null, k = keep === null ? null : keep.byKey(key)
    if (k !== null) return { key, c: k, res: null, keep }
    const res = this.folk.inside
    const r = res === null ? undefined : res.all.find((q) => q.fedKey === key && q.state !== 'gone')
    if (r !== undefined) return { key, c: r, res, keep: null }
    const c = res === null ? this.folk.byKey(key) : null
    return c !== null && c.puppet && !c.hidden ? { key, c, res: null, keep: null } : null
  }

  /** Bone `i` of `him` in the world, into `out`. */
  _bone(him, i, out) {
    const p = him.c.puppet
    out.setFromMatrixPosition(p.skeleton.bones[i].matrixWorld).applyMatrix4(p.group.matrix)
    if (him.keep !== null) return out.applyMatrix4(him.c.obj.matrixWorld)
    return him.res === null ? out : out.add(him.res.group.position)
  }

  _body(him) { return him.res === null && him.keep === null ? this.folk.bodies[him.c.body] : him.c.b }

  /** How near `l` is to being in `him`'s hands, 0 at the middle of a hand or the chest and 1 at its reach. */
  _reach(him, l) {
    const { c } = him, k = c.grow, tall = c.size * k
    if (Math.hypot(l.x - c.pose.x, l.z - c.pose.z) > tall || (c.puppet.baked && c.puppet.baking)) return Infinity
    const b = this._body(him)
    const chest = this._bone(him, b.shoulders[0], _a).add(this._bone(him, b.shoulders[1], _b)).multiplyScalar(0.5)
    chest.y -= HANDOVER.chestDown * tall
    let best = chest.distanceTo(l) / (HANDOVER.chest * k)
    for (const i of [b.wrist, b.left.wrist]) best = Math.min(best, this._bone(him, i, _b).distanceTo(l) / (HANDOVER.hand * k))
    return best
  }

  _offer(l, folk, dt, feet) {
    let o = this.offers.get(l), him = null, best = 1
    if (!unhanded(l)) {
      for (const f of folk) {
        // What is at the mouth is being fed to them (Townsfolk._offer).
        if (this.live.has(f.key) || (f.keep === null && this.folk.atMouth(f.c, l))) continue
        const d = this._reach(f, l) / (o?.key === f.key ? HANDOVER.keeps : 1)
        if (d < best) { best = d; him = f }
      }
    }
    if (o !== undefined && (him === null || him.key !== o.key)) { this._withdraw(l); o = undefined }
    if (him === null) return
    if (o === undefined) this.offers.set(l, (o = { key: him.key, t: 0, him: null }))
    o.t += dt
    if (o.t >= HANDOVER.noticeS) { o.him = him; this._pose(him, null, l) }
    if (l.by !== null || o.t < HANDOVER.holdS) return
    this.offers.delete(l)
    this._give(l, him, feet)
  }

  /** `l` no longer held out: whoever stopped for it goes on. */
  _withdraw(l) {
    const { him, key } = this.offers.get(l)
    this.offers.delete(l)
    if (him !== null && !this.live.has(key)) this._done(him)
  }

  /** `him` stopped and turned to `at`, `clip` begun at room time `T` or waiting (null). */
  _pose({ c, res, keep }, clip, at, T = 0) {
    if (keep !== null) { keep.reach(c, clip, at, this.now - T); return }
    if (res !== null) { res.reach(c, clip, { x: at.x, z: at.z }); return }
    if (clip !== null) c.gcue++
    c.hand = { clip, at: T, x: at.x, z: at.z }
  }

  _done({ c, res, keep }) {
    if (keep !== null) keep.reached(c)
    else if (res === null) c.hand = null
    // Not those of a house she has since left.
    else if (res === this.folk.inside) res.reached(c)
  }

  /** Her thing taken by `him`, and the room told. */
  _give(l, him, feet) {
    const given = this.take(l)
    // Something else had it out of her hand this frame.
    if (given === null) { this._done(him); return }
    const T = snap(this.now), from = { x: snap(feet.x), y: snap(feet.y), z: snap(feet.z) }
    const meal = edible(given.rec) && this.rand() < HANDOVER.eats ? { ...mealOf(given.rec, this.rand) } : null
    // They have said it already, at thankS.
    if (meal?.react === 'thanks') meal.react = null
    this._begin(him.key, T, from, given, meal, true)
    this.outbox.push([WIRE + him.key.replaceAll(':', ','), T, from.x, from.y, from.z, 0, HAND_INDEX[given.hand], meal?.react ?? 'none', null, meal === null ? 0 : 1, meal === null ? 1 : meal.size, meal !== null && meal.hurt ? 1 : 0])
  }

  /** A handover to `key` from room time `T` by someone stood at `from`: `given` the thing as it was held (null when not known here), `meal` what eating it does, null when it is put away. */
  _begin(key, T, from, given, meal, mine) {
    const was = this.live.get(key)
    if (was) this._end(was)
    for (const [l, o] of this.offers) if (o.key === key) this.offers.delete(l)
    const h = { key, T, from, given, meal, mine, clip: meal === null ? 'take' : 'munch', arms: null, item: null, scale: null, bites: 0, thanked: false }
    this.live.set(key, h)
    const him = this._find(key)
    if (him !== null) this._pose(him, h.clip, from, T)
    if (given === null || this.hands.carriers >= CARRIERS) return
    const rec = this.hands.dressed(given.slot)
    if (rec === null) return
    h.arms = this.hands.carry(`handover:${key}`, rec.size)
    h.item = h.arms.add(rec, this.hands.byKind.get(given.slot.kind))
    h.scale = h.item.rec.scale.slice()
    Object.assign(h.item, { x: given.x, y: given.y, z: given.z })
    h.item.q.copy(given.q)
  }

  _step(h) {
    const t = this.now - h.T, him = this._find(h.key)
    if (!h.thanked && t >= HANDOVER.thankS) {
      h.thanked = true
      if (him !== null) this.thanks.push({ key: h.key, kind: h.given?.slot.kind ?? null, name: h.given?.slot.name ?? null, attrs: h.given?.slot.attrs ?? null, mine: h.mine, r: hash32(Math.round(h.T * 1000)) / 4294967296 })
    }
    if (t >= ARM_CLIPS[h.clip].s) { this._end(h); return }
    if (him === null) { this._drop(h); return }
    const bites = h.meal === null ? 0 : HANDOVER.bites.filter((s) => t >= s).length
    if (h.item !== null) this._place(h, him, t, bites)
    if (bites > h.bites) {
      h.bites = bites
      const { pose, size, grow } = him.c
      this.bite(pose.x, pose.y + size * grow * 0.9, pose.z)
    }
  }

  /** The thing on its way from her hand to their left fist, then in it, smaller by each bite. */
  _place(h, him, t, bites) {
    const { item, given } = h, { c } = him
    if (!(c.puppet.baked && c.puppet.baking)) {
      const b = this._body(him)
      this._bone(him, b.left.wrist, _fist)
      _along.subVectors(_fist, this._bone(him, b.left.elbow, _b)).normalize()
      _fist.addScaledVector(_along, (0.08 * c.size * c.grow) / 1.7 + item.rec.size * 0.3)
      const u = Math.max(0, Math.min(1, (t - HANDOVER.from) / (HANDOVER.to - HANDOVER.from))), k = u * u * (3 - 2 * u)
      item.x = given.x + (_fist.x - given.x) * k
      item.y = given.y + (_fist.y - given.y) * k
      item.z = given.z + (_fist.z - given.z) * k
      item.q.copy(given.q).slerp(_q.setFromAxisAngle(UP, c.pose.heading), k)
    }
    const left = 1 - bites / (HANDOVER.bites.length + 1)
    for (let i = 0; i < 3; i++) item.rec.scale[i] = h.scale[i] * left
  }

  /** The thing gone from view. */
  _drop(h) {
    if (h.arms === null) return
    h.arms.release()
    h.arms = h.item = null
  }

  /** Put away or swallowed, and its taker let go on. */
  _end(h) {
    this._drop(h)
    this.live.delete(h.key)
    if (h.meal !== null) this.folk.hadMeal(h.key, h.T + ARM_CLIPS.munch.s, h.meal, h.from, this.now)
    const him = this._find(h.key)
    if (him !== null) this._done(him)
  }

  /** The thanks owed since the last call, `{ key, kind, name, attrs, mine, r }` each, the thing by its slot's kind, name and attrs, `mine` for what she gave herself and `r` 0..1 the room's roll for the words; `kind` null when what a peer gave is not known here. */
  drain(into) {
    for (const e of this.thanks) into.push(e)
    this.thanks.length = 0
    return into
  }

  // -- the room (creature-net.js) ----------------------------------------------

  pending(into) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
  }

  /** A peer's handover: played if it is still going on, and a meal long eaten still told, for its size. */
  apply([wire, T, x, y, z, , hand, react, by, eats, size, hurt], now) {
    const key = wire.slice(WIRE.length).replaceAll(',', ':'), from = { x, y, z }
    const meal = eats === 1 ? { size, react: react === 'none' ? null : react, hurt: hurt === 1 } : null
    this.now = now
    if (now - T >= ARM_CLIPS[meal === null ? 'take' : 'munch'].s) {
      if (meal !== null) this.folk.hadMeal(key, T + ARM_CLIPS.munch.s, meal, from, now)
      return
    }
    if (this.live.get(key)?.T === T) return
    this._begin(key, T, from, by === null ? null : this.hands.peerGave(by, hand), meal, false)
  }

  dispose() {
    for (const h of [...this.live.values()]) this._drop(h)
    this.live.clear()
    this.offers.clear()
  }
}
