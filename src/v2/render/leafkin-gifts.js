// What the leafkin make of the things she hands them (design/30-leafkin.md "Handing them things"): shared by the villagers outdoors and the residents indoors.
import THREE from '../../three-instance.js'
import { ARM_CLIPS } from './arm-clips.js'
import { idOf } from './beast-gifts.js'
import { HANDOVER, KEPT } from './handovers.js'

const FOOD = new Set(['carrot', 'fish', 'candy', 'ghostcap', 'cavecap', 'egg'])
const SHINY = new Set(['coin', 'jade', 'ruby', 'sapphire', 'diamond', 'bauble'])
const WEAR = new Set(['wreath', 'pumpkin', 'jack-o-lantern'])
const SCARY = new Set(['skeleton', 'skull', 'bone', 'spider', 'sword', 'knife', 'pickaxe', 'shield', 'bog-iron', 'lodestone', 'rimesilver', 'firestone', 'flaregun', 'flare-charges', 'crab', 'frog', 'beehive'])

/** What a leafkin takes a thing of `kind` for: 'food', 'shiny', 'wear', 'scary' or 'junk'; null for what it is never handed this way (a mushroom is a court's, villagers.js). */
export function leafkinSees(kind) {
  if (kind === 'mushroom' || KEPT.has(kind)) return null
  return FOOD.has(kind) ? 'food' : SHINY.has(kind) ? 'shiny' : WEAR.has(kind) ? 'wear' : SCARY.has(kind) ? 'scary' : 'junk'
}

/** Whether one that does not trust her comes for a thing of class `cls`, and whether taking it wins one over. */
export const tempts = (cls) => cls !== null && cls !== 'scary'
export const wins = (cls) => cls === 'food' || cls === 'shiny'

// `odds`: what it does with a thing of each class, rolled once by the giver. `noticeS` of a thing held to it stops it, HANDOVER.holdS hands it over. `spookM` is how near a scary thing makes a shy one look, `stepM` how far it dares toward it. Times are s: `showS` it holds a shiny up, `offerS` it holds out its side of a swap, `lookS` at what frightened it, `peekS` at the thing again; `peek` is the share bold enough to. `crowdM` is how far others come from to see a shiny, `runM` how far it runs to show one.
export const LEAFKIN_GIFTS = {
  odds: { food: { eat: 0.8, swap: 0.2 }, shiny: { boast: 0.75, swap: 0.25 }, wear: { wear: 0.8, swap: 0.2 }, junk: { nibble: 0.6, swap: 0.4 }, scary: { fling: 1 } },
  noticeS: 0.4, spookM: 5, stepM: 1.2, showS: [5, 8], offerS: 8, lookS: 1.6, peekS: 3, peek: 0.35, crowdM: 6, runM: 25, flingV: 3.2, flingUp: 2.4, spitV: 1,
}
/** The wire's acts; 'robbed' is a thing taken back out of its fist, by whoever. */
export const ACTS = ['eat', 'boast', 'swap', 'wear', 'nibble', 'fling', 'robbed']

/** The act for a thing of class `cls`, `r` 0..1. */
export function actFor(cls, r) {
  const odds = LEAFKIN_GIFTS.odds[cls]
  let left = r
  for (const act in odds) { if (left < odds[act]) return act; left -= odds[act] }
  return Object.keys(odds).at(-1)
}

/** Seconds into `munch` that a nibble is spat out: after its second bite. */
export const SPIT_AT = 2
/** Seconds into `take` that it has the thing before its eyes. */
export const LOOK_AT = 1.3
/** `take`, played through. */
export const TAKE_S = ARM_CLIPS.take.s

const _fist = new THREE.Vector3(), _elbow = new THREE.Vector3(), _q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
// The wreath's ring stands on edge as modelled, to hang on a door: laid level, its front up.
const LEVEL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)
// The crown's height above the head's bone, of the body's height: a wreath goes round it, anything else sits on it.
const CROWN = 0.2

/** Poses what leafkin have been handed, each an ordinary loose thing (hands.js entrust) in state 'grip' that anyone may take. */
export class LeafkinHands {
  /** `asset` the leafkin's, of loadBipedGlb; `bite(x, y, z)` the sound of one; `origin` where in the world their puppets' group stands. */
  constructor({ hands, asset, bite, origin = null }) {
    this.hands = hands
    this.origin = origin
    this.bite = bite
    const arm = asset.arms.find((a) => a.side === 1)
    this.wrist = arm.chain.at(-1)
    this.elbow = arm.elbow
    this.head = asset.head.at(-1)
    // Gift id -> the thing.
    this.live = new Map()
    this.alone = 0
  }

  /** Her thing, as `take` in main.js gave it, on its way to a fist: the gift's id, which is the thing's in the room. */
  take({ slot, x, y, z, q }) {
    const item = this.hands.entrust(slot, x, y, z, q)
    const id = item.netId ?? idOf(0, ++this.alone)
    this._have(id, item)
    return id
  }

  /** A leafkin's own thing, brought out at (x, y, z) as gift `id`. */
  make(id, slot, x, y, z) {
    this._have(id, this.hands.entrust(slot, x, y, z, _q.identity(), this.hands.tag === null ? null : id))
  }

  _have(id, item) {
    const g = { item, x: item.x, y: item.y, z: item.z, q: item.q.clone(), scale: item.rec.scale.slice(), off: item.off.clone(), bites: 0 }
    this.live.set(id, g)
    return g
  }

  /** 'held', 'missing' where the room's copy has not come, or 'taken' once someone has had it. */
  state(id) {
    const g = this.live.get(id)
    if (g !== undefined) return this.hands.loose.includes(g.item) ? 'held' : 'taken'
    const item = this.hands.loose.find((i) => i.netId === id)
    if (item === undefined) return 'missing'
    this._have(id, item)
    return 'held'
  }

  /** `body` `{ x, y, z, heading, size }` as drawn, `puppet` or null; `t` s of its arm's clip since it was handed over, `act` what it does with it. */
  pose(id, body, puppet, t, act) {
    const g = this.live.get(id), { item } = g
    item.state = 'grip'
    const n = act === 'eat' ? HANDOVER.bites.filter((s) => t >= s).length : act === 'nibble' && t >= HANDOVER.bites[0] ? 1 : 0
    if (n > g.bites) this.bite(body.x, body.y + body.size * 0.75, body.z)
    g.bites = n
    if (act === 'eat') {
      const left = 1 - n / (HANDOVER.bites.length + 1)
      for (let i = 0; i < 3; i++) item.rec.scale[i] = g.scale[i] * left
      item.off.copy(g.off).multiplyScalar(left)
    }
    const crowned = act === 'wear' && t >= TAKE_S, ring = crowned && item.rec.kind === 'wreath'
    // Too far for a puppet, or its bake still running: by the body's height alone.
    if (puppet === null || (puppet.baked && puppet.baking)) _fist.set(body.x, body.y + body.size * (crowned ? 1 : 0.5), body.z)
    else if (crowned) this._bone(puppet, this.head, _fist).y += body.size * CROWN
    else {
      this._bone(puppet, this.wrist, _fist)
      _fist.addScaledVector(_elbow.subVectors(_fist, this._bone(puppet, this.elbow, _elbow)).normalize(), item.rec.size * 0.3)
    }
    if (crowned && !ring) _fist.y += item.r
    const u = Math.max(0, Math.min(1, (t - HANDOVER.from) / (HANDOVER.to - HANDOVER.from))), k = u * u * (3 - 2 * u)
    item.x = g.x + (_fist.x - g.x) * k
    item.y = g.y + (_fist.y - g.y) * k
    item.z = g.z + (_fist.z - g.z) * k
    _q.setFromAxisAngle(UP, body.heading)
    if (ring) _q.multiply(LEVEL)
    item.q.copy(g.q).slerp(_q, k)
  }

  /** Whether the room has let gift `id` fall since it was last posed here. */
  fallen(id) {
    const g = this.live.get(id)
    return g !== undefined && g.item.state !== 'grip'
  }

  /** Gift `id` no longer posed here, another client having ended it: whatever is still in the fist falls, the room told if `mine`. */
  drop(id, mine) {
    const g = this.live.get(id)
    this.live.delete(id)
    if (g !== undefined && g.item.state === 'grip' && this.hands.loose.includes(g.item)) this.hands.letFall(g.item, mine)
  }

  _bone(puppet, name, out) {
    const i = puppet.skeleton.bones.findIndex((b) => b.name === THREE.PropertyBinding.sanitizeNodeName(name))
    if (i < 0) throw new Error(`LeafkinHands: no bone ${name}`)
    out.setFromMatrixPosition(puppet.skeleton.bones[i].matrixWorld).applyMatrix4(puppet.group.matrix)
    return this.origin === null ? out : out.add(this.origin)
  }

  /** Gift `id` out of its fist: 'gone' eaten or pocketed, else let fall at `v` [x, y, z] m/s. `mine` when this client tells the room. */
  end(id, how, mine, v = [0, 0, 0]) {
    const g = this.live.get(id)
    this.live.delete(id)
    if (g === undefined || !this.hands.loose.includes(g.item)) return
    if (how !== 'gone') this.hands.letFall(g.item, mine, ...v)
    else if (mine) this.hands.lift(g.item)
    else this.hands.netLift(g.item.netId)
  }
}
