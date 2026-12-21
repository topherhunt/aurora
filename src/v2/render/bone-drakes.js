// The bone drakes (design/48-cave-creatures.md "Bone drakes"). The wake is a bit of the loot ledger (loot.js, kind 'b', one place
// per REGION of bone tiles) and an anchor `[bd:tx,tz, T, x, y, z, aim, -1, 'wake', null]`; after it the wander is closed form in the
// room's clock, with no authority. A lithian's blow, a player's drake or not: `[key, T, x, y, z, heading, -1, 'fell', null, aim]`, the
// latest fall winning, and over any claim made before it. One she lures (LIVE) has her client for its authority, walking it by pathing.js, sending `[key:t, T, x, y, z, heading, -1, 'live', null, sub, speed, glow,
// claimT, eatT]` and a 'loose' one where she lets it go. One layer serves the overworld or her cave (`setWorld`; cave-bones.js).

import THREE from '../../three-instance.js'
import { PROP_FADE_SECONDS, dissolvesOn, getPropClock, setPropFadeTimerAt, setPropSolidAt } from '../../material.js'
import { hash32, keyHash, swing } from '../../sim/score.js'
import { lazyLoad } from '../lazy-load.js'
import { place } from '../loot.js'
import { CARD_RUNGS, LOD_DEG, LOD_RUNGS, LOD_STEP, distAt, ladderTier } from './critters.js'
import { Puppet, groundFeet, loadSkinnedAsset, lodFadeS, makePuppetMaterials, makeSettledMaterial, poseBox } from './puppet.js'
import { makePuppet } from './baked-puppet.js'
import { cardPicture } from './litter-cards.js'
import { PropArena } from './prop-arena.js'
import { LITHIAN, WAKE_CUES } from './lithians.js'
import { NIGHT_DAY } from './fireflies.js'
import { GEMS } from '../caves/veins.js'
import { Pather } from '../pathing.js'
import { boxShape, shapeAt } from '../walk.js'
import { GLOW, bodyGlow, breath, easeGlow, glowOf, glowSlots } from './body-glow.js'

export const DRAKE_URL = 'creatures/bone-drake.glb'
export const RESTS = ['curl', 'coil', 'sprawl', 'side']
export const CLIPS = ['idle', 'look', 'walk', 'eat', ...RESTS.flatMap((r) => [`rest-${r}`, `wake-${r}`])]
const ONE_SHOT = new Set(['look', 'eat', ...RESTS.map((r) => `wake-${r}`)])
const PLANTED = new Set(['idle'])
// Metres from her eye to its sleeping body, flat, that wake it; only while the day is darker than NIGHT_DAY.
export const WAKE_M = 2
// The most of its sleeping body's height under the ground plane it lies on.
export const BURIED = 0.5
// It turns at TURN_RATE rad/s: toward her over the wake's last TURN_S, and on its wander.
export const TURN_RATE = 0.7
const TURN_S = 2.2
// Its wander: a leg of LEG_S seconds is a turn on the spot, a walk to the leg's post paced to end PAUSE_S early (no slower than
// MIN_PACE of its gait), and a stand. The posts go round home a STEP_ANG (+-JITTER) a leg, RING_S seconds of its walk out (at
// 0.7..1 of that), on dry ground no steeper than MAX_SLOPE; POST_TRIES misses and the post is home. The first leg starts as the
// look ends and runs to the end of the leg it is in, or of the next where that leaves under FIRST_S.
export const LEG_S = 10
export const RING_S = 9
const PAUSE_S = 0.8
const MIN_PACE = 0.35
const STEP_ANG = Math.PI / 3
const JITTER = Math.PI / 18
const FIRST_S = 9
const MAX_SLOPE = Math.tan((30 * Math.PI) / 180)
const POST_TRIES = 3
// The walk clip's rate while it turns on the spot.
const TURN_STEP = 0.5
// The linear mean colour of the deer skeleton over its own, each as seen lying untinted: under it an asleep one wears a skeleton's
// tint and passes for one. Re-measure it when either texture ships anew (the gate says so).
export const SKELETON_OVER_DRAKE = [1.545, 2.149, 4.645]
// Bone tiles per side of a ledger place: a REGION^2 block shares one, its tiles the bits.
export const REGION = 32
// Its ring's radius per metre of its length, at most: a cave's sites keep that much floor clear (cave-bones.js).
export const RING_PER_M = 1.5
// Seconds a felled one lies before it wakes again; how far under her eye its floor may be, and over it, for her to wake it.
export const DOWN_S = 6
const EYE_ABOVE = [-1, 3.5]
const PUPPETS = 6
const CARD_IDS = 32
const FADE_S = 0.4
// The arc ladder as the striders' (striders.js): puppet tiers 0..2, then the card out to the wildlife cards' cull.
const STEPS = [1, LOD_STEP, LOD_STEP ** 2, LOD_STEP ** (CARD_RUNGS - 1)]
const CARD_RUNG = 3
const RUNGS = LOD_RUNGS
// One past its card's reach, or asleep on its card, dozes: posed, cued and woken once a DOZE_S beat of the room's clock, each on its
// own phase. Her eye cannot wake one that far, and a peer's anchor or a blow ends its doze at once (`_wake`).
export const DOZE_S = 1
// Her own gem (caves/veins.js GEMS; ore is nothing to it) within lureM of a woken one, flat, draws it at its walk until its snout is snoutM from her,
// turning at `turn` rad/s; held within feedM plus feedK of its length of its snout feedS on end, it eats it and follows her to within
// followM plus half its length, rumbling at a rate in `purr` every purrS while it wants one. Unfed with no gem in sight (1.3
// lureM), or leashM from her, it is let go. Her client sends an anchor every anchorS; one not heard from for staleS is let go there.
// Its way to her is pathed (pathing.js) for a capsule its width and height, stepping `step` and climbing `slope`, giving up past
// leashM or after persistS with no progressM nearer; one felled while hers follows her again once up, if she is within leashM.
export const LIVE = { lureM: 15, snoutM: 1, feedM: 0.6, feedK: 0.1, feedS: 2, followM: 3, leashM: 40, turn: 1.6, anchorS: 0.5, staleS: 3, purr: [1.1, 1.2], purrS: [1.5, 3], step: 0.05, slope: 1, persistS: 20, progressM: 1 }
const SUBS = ['lure', 'eat', 'tame']
// Its standing body as an obstacle (walk.js shapeAt), in the asset's units: haunch to head, the thin tail left out.
export const STANDING = { f: 0.15, s: 0, half: 0.18, r: 0.14, cross: false }
// [second into the eat clip, sound, gain, rate], as lithians.js CUES.
const EAT_CUES = [[1.0, 'rockslide2', 0.4, 1.3], [1.6, 'rockslide2', 0.35, 1.4], [2.2, 'rockslide2', 0.35, 1.3], [3.4, 'lithianGrowl', 0.6, 1.25], [3.8, 'lithianGrowl', 0.5, 1.35]]

const UP = new THREE.Vector3(0, 1, 0)
const _q = new THREE.Quaternion()
const _qt = new THREE.Quaternion()
const _v = new THREE.Vector3()
const _s = new THREE.Vector3()
const _m = new THREE.Matrix4()
const IDENT = new THREE.Quaternion()
const WHITE = new THREE.Color(1, 1, 1)
const _glow = new THREE.Color()
const _way = { x: 0, z: 0 }
const _pose = { clip: 'idle', at: 0, x: 0, z: 0, heading: 0, speed: 0, rate: 1, rise: 1 }
const smooth = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

/** Its asleep tint where a deer skeleton would wear the tint `bone`: the one that gives it that skeleton's mean colour. */
export function sleepTint(bone, out) {
  return out.setRGB(bone[0] * SKELETON_OVER_DRAKE[0], bone[1] * SKELETON_OVER_DRAKE[1], bone[2] * SKELETON_OVER_DRAKE[2])
}

/** The ledger place and bit a drake's wake is kept under, from its bone tile. */
export function wakeBit(tx, tz) {
  const rx = Math.floor(tx / REGION), rz = Math.floor(tz / REGION)
  return { place: place('b', keyHash(`bd:${rx},${rz}`)), bit: tx - rx * REGION + REGION * (tz - rz * REGION) }
}

/** The overworld's: the Bones layer's drake homes on the terrain. */
export function overworld(bones, ground, water, walk) {
  return { homes: bones.drakes, ground, water, wakeBit: (h) => wakeBit(h.tx, h.tz), pather: new Pather(walk, { wet: (x, z, y) => water.isSubmerged(x, z, y) }) }
}

/** How far to raise rest pose `bounds` so no more than BURIED of its height lies under y = 0. */
export const liftFor = (bounds) => Math.max(0, -bounds.min.y - BURIED * (bounds.max.y - bounds.min.y))

export class BoneDrakes {
  /** `world` the homes it draws (`overworld`, or a cave's); `cards` the shared LitterCards; `loot` the world's ledger. */
  constructor(scene, { world, cards, loot, asset = null }) {
    if (typeof cards?.claim !== 'function') throw new Error('BoneDrakes needs the LitterCards its far card is drawn by')
    if (typeof loot?.take !== 'function') throw new Error('BoneDrakes needs the loot ledger')
    this.setWorld(world)
    this.loot = loot
    this.batch = new THREE.Group()
    this.batch.name = 'v2-bone-drakes'
    scene.add(this.batch)
    this.plain = makeSettledMaterial('bone-drake')
    this.glows = glowSlots(PUPPETS)
    bodyGlow(this.plain, this.glows)
    this.mats = Array.from({ length: PUPPETS }, () => makePuppetMaterials('bone-drake', this.plain))
    this.materials = [this.plain, ...this.mats.flatMap((m) => [m.in, m.out])]
    this.puppets = []
    this.free = []
    this.drakes = new Map()
    // The earliest wake second the room has told of each key, and its latest fall's anchor.
    this.anchored = new Map()
    this.falls = new Map()
    // The latest 'live' or 'loose' anchor of each key, and what each has eaten, [GEMS index, count]; the keys felled while hers.
    this.lives = new Map()
    this.fed = new Map()
    this.felled = new Set()
    this.lures = []
    this.feed = null
    this.outbox = []
    this.said = []
    this.treading = []
    this.frame = 0
    this.starved = 0
    this.litterCards = cards
    this.cardView = PropArena.over(cards.meshes, CARD_IDS, 'v2-bone-drake-card', { budget: cards.claim('bone-drakes', 16) })
    for (let i = 0; i < CARD_IDS; i++) {
      this.cardView.addInstance(0)
      this.cardView.setVisibleAt(i, false)
    }
    this.cardIds = Array.from({ length: CARD_IDS }, (_, i) => CARD_IDS - 1 - i)
    this.pictures = { asleep: -1, standing: -1 }
    this.carded = new Set()
    this.fading = []
    this.asset = null
    if (asset) {
      this.setAsset(asset)
      this.ready = Promise.resolve(true)
    } else {
      this.lazy = lazyLoad(() => this.load())
      this.ready = this.lazy.ready
    }
  }

  /** Where it draws from now: `{ homes (key -> home), ground (heightAt), water (isSubmerged), wakeBit(home) -> { place, bit }, pather }`. A home not in it is let go on the next update. */
  setWorld(world) {
    if (world === this.world) return
    if (!(world?.homes instanceof Map)) throw new Error('BoneDrakes: a world needs its homes')
    if (typeof world.ground?.heightAt !== 'function') throw new Error('BoneDrakes: a world needs the ground, for heightAt')
    if (typeof world.water?.isSubmerged !== 'function') throw new Error('BoneDrakes: a world needs the water, for isSubmerged')
    if (typeof world.wakeBit !== 'function') throw new Error('BoneDrakes: a world needs wakeBit')
    if (!('pather' in world)) throw new Error('BoneDrakes: a world needs a pather (pathing.js)')
    this.world = world
    this.ground = world.ground
    this.water = world.water
  }

  async load() {
    const asset = await loadSkinnedAsset(DRAKE_URL, { tiers: LOD_RUNGS, clips: CLIPS, extras: 'boneDrake' })
    this.setAsset({ ...asset, ...asset.extras })
    return true
  }

  /** The asset with its extras spread on it; each rest pose's bounds are measured off a throwaway skinned puppet. */
  setAsset(asset) {
    if (!(asset.span > 0) || !(asset.gait?.walk > 0)) throw new Error(`${DRAKE_URL}: no span or walk speed in its extras -- re-ship it`)
    if ((RING_S * asset.gait.walk) / asset.span > RING_PER_M) throw new Error(`${DRAKE_URL}: its ring outgrows RING_PER_M, the floor a cave keeps clear for it`)
    this.asset = asset
    this.durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
    for (const name of CLIPS) if (!(this.durations[name] > 0)) throw new Error(`BoneDrakes: the asset carries no ${name} clip`)
    this.rests = Object.fromEntries(RESTS.map((r) => {
      const b = poseBox(asset, `rest-${r}`)
      return [r, { min: b.min, max: b.max, lift: liftFor(b), shape: boxShape(b) }]
    }))
    this.plain.map = asset.map
    this.plain.needsUpdate = true
    for (const mats of this.mats) {
      for (const m of [mats.in, mats.out]) { m.map = asset.map; m.needsUpdate = true }
      this.puppets.push(makePuppet(asset, mats, { clipFade: FADE_S, oneShot: ONE_SHOT }))
    }
    this.free = this.puppets.slice()
  }

  /** A body layer (WalkSurface / CaveWalk addBody) of the drakes while `world` is the one it draws. */
  bodiesOf(world) {
    return { bodyAt: (x, z, pad, out, skip, walk) => (this.world === world ? this.bodyAt(x, z, pad, out, skip, walk) : null) }
  }

  /** The drake other than `skip` whose body (x, z) is within `pad` of, as obstacleAt answers: its sleeping pose until it is half risen, then standing; on a CaveWalk `walk`, only one level with her. */
  bodyAt(x, z, pad, out, skip, walk) {
    for (const c of this.drakes.values()) {
      if (c === skip || (walk !== undefined && !walk.level(c.y, c.y + this.asset.height * c.k))) continue
      if (shapeAt(x, z, c.x, c.z, c.heading, c.k, c.rise < 0.5 ? this.rests[c.rest].shape : STANDING, pad, out) !== null) return out
    }
    return null
  }

  _flatPuppet(clip, at = null) {
    const a = this.asset, flat = new THREE.MeshBasicMaterial({ map: a.map, toneMapped: false })
    const p = new Puppet(a, { plain: flat, in: flat, out: flat, uCut: { value: 1 } }, {})
    p.show(0)
    p.play(clip)
    p.step(0)
    if (at) at(p.group.matrix)
    p.group.updateMatrixWorld(true)
    return { p, done: () => { p.release(); p.skeleton.dispose(); flat.dispose() } }
  }

  /** Photograph its two cards, asleep (curled, lifted as it lies) and standing. Once, after the asset has landed. */
  bakeCards(renderer) {
    if (!this.asset) throw new Error('BoneDrakes.bakeCards: the asset has not landed')
    const a = this.asset
    const bake = (clip, lift, box) => {
      const bounds = { halfX: Math.max(-box.min.x, box.max.x), halfZ: Math.max(-box.min.z, box.max.z), height: box.max.y + lift }
      const { p, done } = this._flatPuppet(clip, (m) => m.makeTranslation(0, lift, 0))
      const i = this.litterCards.addPicture({ ...cardPicture('heading', bounds), creature: true })
      this.litterCards.bake(renderer, i, p.group, a.map, bounds, 'heading')
      done()
      return i
    }
    const curl = this.rests.curl
    this.pictures.asleep = bake('rest-curl', curl.lift, curl)
    this.pictures.standing = bake('idle', 0, { min: { x: -a.span / 2, z: -a.width / 2 }, max: { x: a.span / 2, y: a.height, z: a.width / 2 } })
  }

  _home(h) {
    const k = h.length / this.asset.span
    const rest = RESTS[Math.min(RESTS.length - 1, Math.floor(h.rest * RESTS.length))]
    const { place: p, bit } = this.world.wakeBit(h)
    const hash = keyHash(h.key)
    if (!Array.isArray(h.tint)) throw new Error(`BoneDrakes: home ${h.key} has no skeleton's tint`)
    const fed = this.fed.get(h.key)
    return {
      key: h.key, home: h, hash, x: h.x, z: h.z, y: 0, heading: h.yaw, k, size: h.length, rest, place: p, bit,
      restClip: `rest-${rest}`, wakeClip: `wake-${rest}`, reach: distAt(h.length, LOD_DEG), phase: (hash32(hash, 2, 9) / 4294967296) * DOZE_S, beat: null,
      // The ground plane under `tiltOf`, the home it was measured at.
      tilt: new THREE.Vector3(), tiltOf: null,
      speed: 0, clip: `rest-${rest}`, cycle: 1, at: 0, rise: 0,
      // The world second it woke, -Infinity woken before anyone here saw it, null asleep; `aim` the heading it turns to, `since` when this client learnt it.
      wakeT: null, aim: 0, since: 0, cued: 0, fallT: null, freed: null,
      // Its lure, feeding and following while a player has it (`_claim`), else null; what it has eaten, and its glow as drawn.
      live: null, stone: fed === undefined ? -1 : fed[0], stones: fed === undefined ? 0 : fed[1], glow: [0, 0, 0],
      v: this.asset.gait.walk * k, ring: RING_S * this.asset.gait.walk * k,
      off: (hash % 1000) / 1000 * LEG_S, ang0: (hash32(hash, 1, 9) / 4294967296) * 2 * Math.PI, dir: hash & 1 ? 1 : -1, posts: new Map(),
      asleep: sleepTint(h.tint, new THREE.Color()), tint: new THREE.Color(),
      lod: RUNGS, dist: Infinity, puppet: null, card: -1, cardAt: -1, drawn: -1,
    }
  }

  _wake(c, T, aim, now) {
    c.wakeT = T
    c.aim = aim
    c.since = now
    c.cued = 0
    // Posed on the next update, dozing or not.
    c.beat = null
    const late = now - T
    while (c.cued < WAKE_CUES.length && late > WAKE_CUES[c.cued][0] + 0.3) c.cued++
  }

  /** Knocked down where it stands at `now`, to wake facing `aim`: the room is told. */
  fell(key, now, aim) {
    const c = this.drakes.get(key)
    if (!c) throw new Error(`BoneDrakes.fell: no drake ${key} here`)
    if (c.live !== null) {
      if (c.live.mine) this.felled.add(key)
      c.live = null
    } else this._place(c, now)
    const a = [key, now, c.x, c.y, c.z, c.heading, -1, 'fell', null, aim]
    this.outbox.push(a)
    this.falls.set(key, a)
    this._fall(c, a, now)
  }

  _fall(c, [, T, x, , z, heading, , , , aim], now) {
    c.fallT = T
    c.home = { ...c.home, x, z, yaw: heading }
    c.posts.clear()
    this._wake(c, T + DOWN_S, aim, now)
  }

  /** An anchor heard from the room: the earliest wake of each drake wins, and the latest fall. */
  apply(anchor, now) {
    const [key, T, , , , aim, , mode, by] = anchor
    if (by === null) return
    if (key.endsWith(':t')) return this._heardLive(anchor, now)
    if (mode === 'fell') {
      if (!Number.isFinite(T) || !Number.isFinite(anchor[9])) throw new Error(`BoneDrakes: a fall anchor with no time or aim: ${JSON.stringify(anchor)}`)
      const was = this.falls.get(key)
      if (was !== undefined && was[1] >= T) return
      this.falls.set(key, anchor)
      const c = this.drakes.get(key)
      if (c && c.wakeT !== null) {
        if (c.live !== null && c.live.mine) this.felled.add(key)
        c.live = null
        this._fall(c, anchor, now)
      }
      return
    }
    if (mode !== 'wake') throw new Error(`BoneDrakes: no anchor mode ${mode}`)
    if (!Number.isFinite(T) || !Number.isFinite(aim)) throw new Error(`BoneDrakes: a wake anchor with no time or aim: ${JSON.stringify(anchor)}`)
    const was = this.anchored.get(key)
    if (was !== undefined && was[0] <= T) return
    this.anchored.set(key, [T, aim])
    const c = this.drakes.get(key)
    // One this client had down as woken long ago gives way to the room's word only while that word is fresh.
    if (c && (c.wakeT === null || (c.wakeT === -Infinity ? now - c.since < 2 : T < c.wakeT))) this._wake(c, T, aim, now)
  }

  _heardLive(a, now) {
    const key = a[0].slice(0, -2)
    if (a[7] !== 'live' && a[7] !== 'loose') throw new Error(`BoneDrakes: no anchor mode ${a[7]} on ${a[0]}`)
    for (let i = 9; i < 14; i++) if (!Number.isFinite(a[i])) throw new Error(`BoneDrakes: a live anchor's field ${i} is ${a[i]}: ${JSON.stringify(a)}`)
    const was = this.lives.get(key)
    if (was !== undefined && was[1] > a[1]) return
    this.lives.set(key, a)
    this._fedFrom(key, a[11])
    const c = this.drakes.get(key)
    if (c && c.wakeT !== null) this._adopt(c, a, now)
  }

  /** A 'live' or 'loose' anchor on drake `c`: the earliest claim wins one held here, and a fall any claim made before it. */
  _adopt(c, a, now) {
    const L = c.live, f = this.falls.get(c.key)
    if ((L !== null && L.mine && (a[7] === 'loose' || a[12] >= L.T0)) || (f !== undefined && f[1] >= a[12])) return
    if (a[7] === 'loose') return this._loose(c, a, now)
    const mode = SUBS[a[9]]
    if (mode === undefined) throw new Error(`BoneDrakes: no live mode ${a[9]} on ${a[0]}`)
    const was = L !== null && !L.mine ? L : null
    c.live = { mine: false, mode, T0: a[12], aT: a[1], ax: a[2], az: a[4], ah: a[5], aspeed: a[10], eatT: a[13], eatCued: was && was.eatT === a[13] ? was.eatCued : 0, purr: was ? was.purr : 0 }
    if (was === null) { c.x = a[2]; c.z = a[4]; c.heading = a[5] }
    if (mode === 'eat') while (c.live.eatCued < EAT_CUES.length && now - a[13] > EAT_CUES[c.live.eatCued][0] + 0.3) c.live.eatCued++
  }

  _fedFrom(key, word) {
    const stones = word % 8, stone = Math.floor(word / 8) - 1
    if (stones === 0) return
    this.fed.set(key, [stone, stones])
    const c = this.drakes.get(key)
    if (c) { c.stone = stone; c.stones = stones }
  }

  /** Let go at anchor `a`'s spot and heading: it wanders round there, woken and lit, from `a`'s second. */
  _loose(c, [, T, x, , z, heading], now) {
    c.live = null
    c.home = { ...c.home, x, z, yaw: heading }
    c.posts.clear()
    c.freed = T
    c.wakeT = T - this.durations[c.wakeClip] - this.durations.look
    c.aim = heading
    c.since = now
    c.cued = WAKE_CUES.length
    c.beat = null
  }

  /** Its latest fall or player's anchor, whichever came last, once it is awake. */
  _settle(c, now) {
    const f = this.falls.get(c.key), l = this.lives.get(c.key)
    if (l !== undefined && (f === undefined || l[12] > f[1])) this._adopt(c, l, now)
    else if (f !== undefined) this._fall(c, f, now)
  }

  pending(into = []) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
    return into
  }

  voices(into) {
    for (const v of this.said) into.push(v)
    this.said.length = 0
    return into
  }

  bodies(into) {
    if (!this.batch.visible) return into
    for (const t of this.treading) into.push(t)
    return into
  }

  /** Every drake woken and on its feet, a player's or not, records with key, x, y and z, into `into`: what a yeti or a dreaper dreads (snowmen.js, dreapers.js) and a lithian goes for (lithians.js). */
  awake(into) {
    for (const c of this.drakes.values()) if (c.wakeT !== null && c.rise >= 1) into.push(c)
    return into
  }

  get stats() {
    let asleep = 0, waking = 0, roaming = 0, puppets = 0
    for (const c of this.drakes.values()) {
      if (c.wakeT === null) asleep++
      else if (c.clip.startsWith('wake') || c.clip === 'look') waking++
      else roaming++
      if (c.puppet) puppets++
    }
    return { homes: this.drakes.size, asleep, waking, roaming, puppets, cards: this.carded.size, starved: this.starved }
  }

  // -------------------------------------------------------------------------
  // The pose, closed form in world time `t` into _pose: rest, wake, look, then the wander.
  // -------------------------------------------------------------------------

  _post(c, n) {
    let p = c.posts.get(n)
    if (p) return p
    p = c.home
    for (let i = 0; i < POST_TRIES; i++) {
      const h = hash32(c.hash, n, i), ang = c.ang0 + c.dir * n * STEP_ANG + ((h & 0xffff) / 65536 - 0.5) * 2 * JITTER, r = c.ring * (0.7 + 0.3 * (h >>> 16) / 65536)
      const x = c.home.x + Math.cos(ang) * r, z = c.home.z + Math.sin(ang) * r
      if (this._dry(x, z) && this._gentle(x, z, c.size * 0.3)) { p = { x, z }; break }
    }
    if (c.posts.size > 8) c.posts.delete(c.posts.keys().next().value)
    c.posts.set(n, p)
    return p
  }

  // A cave's floor is NaN in rock.
  _dry(x, z) {
    const y = this.ground.heightAt(x, z)
    return Number.isFinite(y) && !this.water.isSubmerged(x, z, y)
  }

  _gentle(x, z, a) {
    const g = this.ground
    return Math.abs(g.heightAt(x + a, z) - g.heightAt(x - a, z)) <= 2 * a * MAX_SLOPE && Math.abs(g.heightAt(x, z + a) - g.heightAt(x, z - a)) <= 2 * a * MAX_SLOPE
  }

  /** The heading the wake leaves it on: toward `aim`, as far as TURN_S of turning gets. */
  _woke(c) {
    const turn = TURN_RATE * TURN_S
    return c.home.yaw + THREE.MathUtils.clamp(swing(c.home.yaw, c.aim), -turn, turn)
  }

  /** Where leg `n` starts, `nF` its first leg. */
  _legFrom(c, n, nF) { return n === nF ? c.home : this._post(c, n - 1) }

  /** The heading it ends leg `n` on: the leg's walk's, or where it walked none the leg's before; `hw` before the first. */
  _legEnd(c, n, nF, hw) {
    for (let m = n; m > n - 4 && m >= nF; m--) {
      const A = this._legFrom(c, m, nF), B = this._post(c, m), dx = B.x - A.x, dz = B.z - A.z
      if (Math.hypot(dx, dz) > 0.05) return Math.atan2(-dz, dx)
    }
    return hw
  }

  _poseAt(c, t) {
    const P = _pose
    P.speed = 0; P.rate = 1; P.x = c.home.x; P.z = c.home.z
    if (c.wakeT === null) { P.clip = c.restClip; P.at = 0; P.heading = c.home.yaw; P.rise = 0; return P }
    const D = this.durations, wake = D[c.wakeClip], look = D.look
    const into = t - c.wakeT, hw = this._woke(c)
    if (into < wake) {
      P.clip = c.wakeClip; P.at = Math.max(0, into); P.rise = smooth(into / wake)
      const s = swing(c.home.yaw, hw)
      P.heading = c.home.yaw + Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * Math.max(0, into - (wake - TURN_S)))
      return P
    }
    P.rise = 1
    if (into < wake + look) { P.clip = 'look'; P.at = into - wake; P.heading = hw; return P }
    const tL = c.wakeT + wake + look
    let nF = -Infinity
    if (c.wakeT !== -Infinity) {
      const n0 = Math.floor((tL - c.off) / LEG_S)
      nF = c.off + (n0 + 1) * LEG_S - tL >= FIRST_S ? n0 : n0 + 1
    }
    const n = Math.max(nF, Math.floor((t - c.off) / LEG_S)), t0 = n === nF ? tL : c.off + n * LEG_S
    const u = t - t0, len = c.off + (n + 1) * LEG_S - t0
    const A = this._legFrom(c, n, nF), B = this._post(c, n), hs = this._legEnd(c, n - 1, nF, hw)
    const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz)
    const hd = d > 0.05 ? Math.atan2(-dz, dx) : hs
    const s1 = swing(hs, hd), t1 = Math.abs(s1) / TURN_RATE
    const speed = d > 0.05 ? Math.max(d / Math.max(len - t1 - PAUSE_S, 1e-3), MIN_PACE * c.v) : 0, t2 = t1 + (speed > 0 ? d / speed : 0)
    if (u < t1) { P.clip = 'walk'; P.at = u * TURN_STEP; P.rate = TURN_STEP; P.x = A.x; P.z = A.z; P.heading = hs + Math.sign(s1) * TURN_RATE * u; return P }
    if (u < t2) { const f = (u - t1) * speed / d; P.rate = speed / c.v; P.clip = 'walk'; P.at = (u - t1) * P.rate; P.x = A.x + dx * f; P.z = A.z + dz * f; P.heading = hd; P.speed = speed; return P }
    P.x = B.x; P.z = B.z; P.clip = 'idle'; P.at = u - t2; P.heading = hd
    return P
  }

  // -------------------------------------------------------------------------
  // The frame.
  // -------------------------------------------------------------------------

  /**
   * One frame at world time `now`: `her` her eye { x, y, z } or null where she cannot wake one (under ground, indoors); `dayness` 0..1;
   * `lures` the things in hands (hands.js lures); `feed(lure)` hands one over, null if it could not.
   */
  update(dt, now, her, dayness, { lures = [], feed = null } = {}) {
    if (!this.asset) return this.lazy.want()
    if (!Number.isFinite(now)) throw new Error(`BoneDrakes.update needs the world time, got ${now}`)
    this.frame++
    this.lures = lures
    this.feed = feed
    this.treading.length = 0
    for (const [key, c] of this.drakes) {
      if (this.world.homes.has(key)) continue
      if (c.live !== null && c.live.mine) this._letGo(c, now)
      this._release(c)
      this.drakes.delete(key)
    }
    for (const [key, h] of this.world.homes) {
      if (this.drakes.has(key)) continue
      this.drakes.set(key, this._home(h))
    }
    const near = []
    for (const c of this.drakes.values()) {
      const beat = Math.floor((now + c.phase) / DOZE_S)
      if (beat === c.beat && c.live === null && (c.lod === RUNGS || (c.lod === CARD_RUNG && c.wakeT === null && c.card >= 0 && !c.puppet))) {
        // Dozing between its beats: measured from where it last stood, it wakes from the doze the frame its rung changes.
        if (her !== null) c.dist = Math.hypot(c.x - her.x, c.y - her.y, c.z - her.z)
        if (ladderTier(c.reach, STEPS, RUNGS, c.dist, c.lod) === c.lod) {
          if (c.card >= 0) c.drawn = this.frame
          continue
        }
      }
      if (c.wakeT === null) {
        const a = this.anchored.get(c.key)
        if (a !== undefined) this._wake(c, a[0], a[1], now)
        else if (this.loot.taken(c.place, c.bit) || this.lives.has(c.key)) this._wake(c, -Infinity, c.home.yaw, now)
        else if (her !== null && dayness < NIGHT_DAY && this._within(c, her.x, her.z, WAKE_M) && this._level(c, her.y)) {
          const aim = Math.atan2(-(her.z - c.home.z), her.x - c.home.x)
          this._wake(c, now, aim, now)
          this.loot.take(c.place, c.bit)
          this.outbox.push([c.key, now, c.home.x, this.ground.heightAt(c.home.x, c.home.z), c.home.z, aim, -1, 'wake', null])
        }
        if (c.wakeT !== null) this._settle(c, now)
      }
      c.beat = beat
      if (c.live === null) this._place(c, now)
      if (c.live === null && c.wakeT !== null && her !== null) this._claim(c, now, her)
      if (c.live !== null) this._live(c, dt, now, her)
      if (her !== null) c.dist = Math.hypot(c.x - her.x, c.y - her.y, c.z - her.z)
      this._cue(c, now)
      if (c.live !== null) this._liveVoice(c, dt, now)
      c.lod = ladderTier(c.reach, STEPS, RUNGS, c.dist, c.lod)
      if (c.lod < RUNGS) near.push(c)
      else this._release(c)
    }
    near.sort((a, b) => a.dist - b.dist)
    let rank = 0
    for (const c of near) this._draw(c, dt, rank++, now)
    this._end()
  }

  /** Whether an eye at height `y` stands on its floor: in a cave another floor may lie over or under it. */
  _level(c, y) {
    const up = y - this.ground.heightAt(c.home.x, c.home.z)
    return up >= EYE_ABOVE[0] && up <= EYE_ABOVE[1]
  }

  /** Whether (x, z) is within `m` of its sleeping body's box, flat. */
  _within(c, x, z, m) {
    const r = this.rests[c.rest], h = c.home.yaw, dx = x - c.home.x, dz = z - c.home.z
    const f = dx * Math.cos(h) - dz * Math.sin(h), s = dx * Math.sin(h) + dz * Math.cos(h)
    const ex = Math.max(r.min.x * c.k - f, 0, f - r.max.x * c.k), ez = Math.max(r.min.z * c.k - s, 0, s - r.max.z * c.k)
    return ex * ex + ez * ez <= m * m
  }

  _place(c, now) {
    const P = this._poseAt(c, now)
    const g = this.ground
    if (P.clip !== c.clip) c.cue = (c.cue ?? 0) + 1
    c.clip = P.clip; c.at = P.at; c.rate = P.rate; c.speed = P.speed; c.rise = P.rise
    c.x = P.x; c.z = P.z; c.heading = P.heading
    c.y = g.heightAt(c.x, c.z)
    c.cycle = this.durations[c.clip] / c.rate
    const f = c.wakeT === null ? 0 : c.wakeT === -Infinity || c.fallT !== null || c.freed !== null ? 1 : smooth((now - c.wakeT - LITHIAN.skinWake[0]) / (LITHIAN.skinWake[1] - LITHIAN.skinWake[0]))
    c.tint.copy(c.asleep).lerp(WHITE, f)
  }

  /** The wake's rumbles as their seconds come, heard within 60 m. */
  _cue(c, now) {
    if (c.wakeT !== null && c.wakeT > -Infinity) {
      const into = now - c.wakeT
      while (c.cued < WAKE_CUES.length && into >= WAKE_CUES[c.cued][0]) {
        const [, sound, gain, rate] = WAKE_CUES[c.cued++]
        if (c.dist < 60) this.said.push({ sound, rule: 'lithianGrowl', rate, gain, x: c.x, y: c.y + 0.25 * c.size, z: c.z })
      }
    }
  }

  // -------------------------------------------------------------------------
  // A player's: lured, fed and following (LIVE).
  // -------------------------------------------------------------------------

  /** Her own gem in a hand within `m` of it, flat, on its floor; the nearest, or null. */
  _lureNear(c, m) {
    let best = null, bd = m
    for (const l of this.lures) {
      if (l.by !== null || !GEMS.includes(l.kind) || Math.abs(l.y - c.y) > EYE_ABOVE[1]) continue
      const d = Math.hypot(l.x - c.x, l.z - c.z)
      if (d <= bd) { best = l; bd = d }
    }
    return best
  }

  /** On its feet and free, it takes to her gem within lureM, or back to her once up from a fall while hers: her client its authority from now. */
  _claim(c, now, her) {
    if (c.rise < 1 || this.feed === null) return
    const back = this.felled.delete(c.key) && Math.hypot(her.x - c.x, her.z - c.z) <= LIVE.leashM
    if (!back && this._lureNear(c, LIVE.lureM) === null) return
    const gait = { radius: 0.5 * this.asset.width * c.k, height: this.asset.height * c.k, step: LIVE.step, slope: LIVE.slope, giveUpM: LIVE.leashM, persistS: LIVE.persistS, progressM: LIVE.progressM }
    c.live = { mine: true, mode: back ? 'tame' : 'lure', T0: now, sent: -Infinity, eatT: 0, eatCued: 0, offer: 0, purr: 0, moving: true, route: this.world.pather.route(gait, c) }
    this._send(c, now)
  }

  _send(c, now) {
    const L = c.live
    L.sent = now
    this.outbox.push([`${c.key}:t`, now, c.x, c.y, c.z, c.heading, -1, 'live', null, SUBS.indexOf(L.mode), c.speed, this._glowWord(c), L.T0, L.eatT])
  }

  _glowWord(c) { return (c.stone + 1) * 8 + c.stones }

  /** Its player lets it go where it stands: the room is told. */
  _letGo(c, now) {
    const a = [`${c.key}:t`, now, c.x, c.y, c.z, c.heading, -1, 'loose', null, 0, 0, this._glowWord(c), c.live.T0, 0]
    this.outbox.push(a)
    this.lives.set(c.key, a)
    this._loose(c, a, now)
  }

  /** A frame of one a player has: stepped here when she is ours, else eased onto her client's anchors. */
  _live(c, dt, now, her) {
    const L = c.live
    if (!L.mine) {
      if (now - L.aT > LIVE.staleS) {
        this._loose(c, [c.key, L.aT, L.ax, 0, L.az, L.ah], now)
        return this._place(c, now)
      }
      const lead = Math.min(now - L.aT, 1), tx = L.ax + Math.cos(L.ah) * L.aspeed * lead, tz = L.az - Math.sin(L.ah) * L.aspeed * lead
      const k = Math.min(1, 4 * dt)
      c.x += (tx - c.x) * k
      c.z += (tz - c.z) * k
      c.heading += swing(c.heading, L.ah) * k
      if (L.mode === 'eat') this._pose(c, dt, 'eat', 1, 0, now - L.eatT)
      else if (L.aspeed > 0) this._pose(c, dt, 'walk', L.aspeed / c.v, L.aspeed)
      else this._pose(c, dt, 'idle', 1, 0)
      return
    }
    const was = L.mode
    if (L.mode === 'eat' && now - L.eatT >= this.durations.eat) L.mode = 'tame'
    if (L.mode === 'eat') this._pose(c, dt, 'eat', 1, 0, now - L.eatT)
    else if (her === null) this._pose(c, dt, 'idle', 1, 0)
    else {
      const l = this._lureNear(c, L.mode === 'lure' ? 1.3 * LIVE.lureM : LIVE.lureM)
      if (Math.hypot(her.x - c.x, her.z - c.z) > LIVE.leashM || (l === null && c.stones === 0)) return this._letGo(c, now)
      L.mode = l === null ? 'tame' : 'lure'
      if (L.mode === 'lure') {
        const fore = 0.5 * c.size, hx = c.x + Math.cos(c.heading) * fore, hz = c.z - Math.sin(c.heading) * fore, hy = c.y + 0.6 * this.asset.height * c.k
        const off = Math.hypot(l.x - hx, l.y - hy, l.z - hz), reach = LIVE.feedM + LIVE.feedK * c.size
        this._seek(c, dt, now, her, LIVE.snoutM + 0.5 * c.size, Math.hypot(her.x - hx, her.z - hz) > LIVE.snoutM)
        L.offer = off <= reach ? L.offer + dt : 0
        if (L.offer >= LIVE.feedS) this._eat(c, l, now)
      } else {
        const d = Math.hypot(her.x - c.x, her.z - c.z), stop = LIVE.followM + 0.5 * c.size
        L.moving = d > (L.moving ? stop : stop + 1)
        this._seek(c, dt, now, her, stop, L.moving)
      }
    }
    if (L.mode !== was || now - L.sent >= LIVE.anchorS) this._send(c, now)
  }

  /** Her gem held at its snout feedS: it is handed over, and it eats. */
  _eat(c, l, now) {
    const L = c.live, kind = GEMS.indexOf(l.kind)
    L.offer = 0
    if (this.feed(l) === null) return
    c.stone = kind
    c.stones = Math.min(GLOW.most, c.stones + 1)
    this.fed.set(c.key, [c.stone, c.stones])
    L.mode = 'eat'
    L.eatT = now
    L.eatCued = 0
    this._pose(c, 0, 'eat', 1, 0, 0)
  }

  /** Toward her by its route, walking while `go` and the route has a way to within `near` of her; else turned to her where it stands. */
  _seek(c, dt, now, her, near, go) {
    const w = go ? this.world.pather.steer(c.live.route, c, her.x, her.z, near, now, _way) : null
    if (w === null) this._walkTo(c, dt, her.x, her.z, false)
    else this._walkTo(c, dt, w.x, w.z, true)
  }

  /** Turned toward (tx, tz) at LIVE.turn, and if `go` and near enough facing it, a walk's step on dry ground no steeper than its stride climbs. */
  _walkTo(c, dt, tx, tz, go) {
    const s = swing(c.heading, Math.atan2(-(tz - c.z), tx - c.x))
    c.heading += Math.sign(s) * Math.min(Math.abs(s), LIVE.turn * dt)
    if (go && Math.abs(s) < 0.6) {
      const v = c.v, nx = c.x + Math.cos(c.heading) * v * dt, nz = c.z - Math.sin(c.heading) * v * dt
      if (this._dry(nx, nz) && Math.abs(this.ground.heightAt(nx, nz) - c.y) <= 1.5 * v * dt + 0.05) {
        c.x = nx
        c.z = nz
        return this._pose(c, dt, 'walk', 1, v)
      }
    }
    if (Math.abs(s) > 0.05) this._pose(c, dt, 'walk', TURN_STEP, 0)
    else this._pose(c, dt, 'idle', 1, 0)
  }

  /** Its clip, rate and speed this frame, `at` the clip's second if it is set; standing, lit and level wherever it is. */
  _pose(c, dt, clip, rate, speed, at = null) {
    if (clip !== c.clip) { c.cue = (c.cue ?? 0) + 1; c.at = 0 } else c.at += dt * c.rate
    if (at !== null) c.at = at
    c.clip = clip; c.rate = rate; c.speed = speed; c.rise = 1
    c.y = this.ground.heightAt(c.x, c.z)
    c.cycle = this.durations[clip] / rate
    c.tint.copy(WHITE)
  }

  /** The eat clip's crunches and contented rumbles, and while it wants her gem a rumble every LIVE.purrS, heard within 60 m. */
  _liveVoice(c, dt, now) {
    const L = c.live
    if (L === null || c.dist >= 60) return
    const y = c.y + 0.25 * c.size
    if (L.mode === 'eat') {
      while (L.eatCued < EAT_CUES.length && now - L.eatT >= EAT_CUES[L.eatCued][0]) {
        const [, sound, gain, rate] = EAT_CUES[L.eatCued++]
        this.said.push({ sound, rule: 'lithianGrowl', rate, gain, x: c.x, y, z: c.z })
      }
    }
    if (L.mode !== 'lure') return
    L.purr -= dt
    if (L.purr > 0) return
    const n = Math.floor(now * 4), u = (i) => hash32(c.hash, n, i) / 4294967296
    L.purr = LIVE.purrS[0] + (LIVE.purrS[1] - LIVE.purrS[0]) * u(11)
    this.said.push({ sound: 'lithianGrowl', rule: 'lithianGrowl', rate: LIVE.purr[0] + (LIVE.purr[1] - LIVE.purr[0]) * u(12), gain: 0.7, x: c.x, y, z: c.z })
  }

  /** Its matrix: lying, tilted to the ground plane under it and raised by its pose's lift, easing upright as it wakes. */
  _matrix(c, out) {
    _q.setFromAxisAngle(UP, c.heading)
    let y = c.y
    if (c.rise < 1) {
      if (c.tiltOf !== c.home) {
        const g = this.ground, a = 0.4 * c.size, x = c.home.x, z = c.home.z
        c.tilt.set(g.heightAt(x - a, z) - g.heightAt(x + a, z), 2 * a, g.heightAt(x, z - a) - g.heightAt(x, z + a)).normalize()
        c.tiltOf = c.home
      }
      _qt.setFromUnitVectors(UP, c.tilt).slerp(IDENT, c.rise)
      _q.premultiply(_qt)
      y += this.rests[c.rest].lift * c.k * (1 - c.rise)
    }
    return out.compose(_v.set(c.x, y, c.z), _q, _s.setScalar(c.k))
  }

  _draw(c, dt, rank, now) {
    c.drawn = this.frame
    let want = c.lod >= CARD_RUNG || rank >= PUPPETS ? -1 : c.lod
    if (want !== -1 && !c.puppet) {
      const p = this.free.pop()
      if (p) {
        c.puppet = p
        this.batch.add(p.group)
        p.play(c.clip, c.cue, c.at)
        glowOf(Math.max(0, c.stone), c.stones, _glow).toArray(c.glow)
      } else { this.starved++; want = -1 }
    }
    const had = c.card >= 0, card = this._card(c, want === -1)
    const p = c.puppet
    if (p) {
      if (card) { if (this._settled(c.cardAt)) p.show(-1, 0) }
      else p.show(want, had && want !== -1 ? 0 : lodFadeS())
      p.play(c.clip, c.cue)
      p.current.timeScale = c.rate
      if (p.baked) p.tint.copy(c.tint)
      groundFeet(p, c, this.ground, PLANTED, (this.frame + (c.hash & 7)) % 6 === 0)
      p.step(dt)
      this._matrix(c, p.group.matrix)
      p.group.matrixWorldNeedsUpdate = true
      const slot = this.puppets.indexOf(p)
      easeGlow(c.glow, Math.max(0, c.stone), c.stones, dt)
      this.glows.at.value[slot].setFromMatrixPosition(p.group.matrix)
      this.glows.glow.value[slot].fromArray(c.glow).multiplyScalar(breath(now, c.hash))
      if (p.done) this._unpuppet(c)
    }
    if (c.speed > 0 && want !== -1) this.treading.push({ x: c.x, y: c.y, z: c.z, size: c.size, clip: c.clip, cycle: c.cycle, speed: c.speed })
  }

  _settled(at) {
    const age = getPropClock() - at
    return !(age >= 0 && age < PROP_FADE_SECONDS)
  }

  _card(c, on) {
    const picture = c.rise < 0.5 ? this.pictures.asleep : this.pictures.standing
    if (!on || picture < 0) { this._uncard(c); return false }
    const V = this.cardView
    if (c.card < 0) {
      if (this.cardIds.length === 0) { this.starved++; return false }
      c.card = this.cardIds.pop()
      c.cardAt = dissolvesOn() ? getPropClock() : -1
      if (c.cardAt >= 0) setPropFadeTimerAt(V, c.card, c.cardAt, true)
      else setPropSolidAt(V, c.card)
      this.carded.add(c)
    }
    V.setColorAt(c.card, c.tint)
    V.setLayerShiftAt(c.card, picture)
    V.setMatrixAt(c.card, _m.compose(_v.set(c.x, c.y, c.z), _q.setFromAxisAngle(UP, c.heading), _s.setScalar(c.k)))
    V.setDriftAt(c.card, 0, 0, 0, 0)
    V.setVisibleAt(c.card, true)
    return true
  }

  _uncard(c) {
    if (c.card < 0) return
    const at = dissolvesOn() ? getPropClock() : -1
    if (at >= 0) setPropFadeTimerAt(this.cardView, c.card, at, false)
    this.fading.push({ id: c.card, at })
    this.carded.delete(c)
    c.card = -1
  }

  _unpuppet(c) {
    if (!c.puppet) return
    this.glows.at.value[this.puppets.indexOf(c.puppet)].setScalar(1e9)
    c.puppet.release()
    this.batch.remove(c.puppet.group)
    this.free.push(c.puppet)
    c.puppet = null
  }

  _release(c) {
    this._uncard(c)
    this._unpuppet(c)
  }

  _end() {
    for (const c of this.carded) if (c.drawn !== this.frame) this._uncard(c)
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const f = this.fading[i]
      if (!this._settled(f.at)) continue
      this.cardView.setVisibleAt(f.id, false)
      setPropSolidAt(this.cardView, f.id)
      this.cardIds.push(f.id)
      this.fading[i] = this.fading[this.fading.length - 1]
      this.fading.pop()
    }
  }

  /** Draw the whole layer or none of it; the cards are shared instances, so the batch's `visible` alone would leave them. */
  setShown(shown) {
    this.batch.visible = shown
    this.cardView.setShown(shown)
  }

  dispose() {
    for (let i = 0; i < CARD_IDS; i++) this.cardView.setVisibleAt(i, false)
    for (const p of this.puppets) this.batch.remove(p.group)
    this.batch.removeFromParent()
    for (const m of this.materials) m.dispose()
  }
}
