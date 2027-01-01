// ---------------------------------------------------------------------------
// THE LEAFKIN AT HOME (design/30-leafkin.md, Interiors): who is in the house
// she has gone into -- its villagers that are indoors, and the house's own
// homebodies -- each going from one of the room's places (rooms/interior.js
// `spots`) to the next: eating at the table, thinking in the reading chair,
// busy at the kitchen, gazing out of a window, a pair talking on the walk
// round the table, wandering it, and up the stairs to lie down and sleep.
// One home with a mushroom -- a forager's gift, one it found, or hers (villagers.js `feast`) -- sits and eats it first, squealing.
// They walk the ring round the table and the stairs' `climb`, never probed:
// the roll keeps both clear. The house's host (house-host.js) decides for them
// all and sends an anchor on each change; the other players' copies walk and
// hold what it last said and never choose. What a player does to one, a thing
// handed over or a talk, shows at once on their own client and goes to the
// host as an ask. One that does not trust the players (trust.js), awake and not eating, cowers
// facing her, whimpering, while she stands within COWER_M; a mushroom in her
// hand draws it to her round the ring instead, and held over it is taken and
// trusted as the glade's are (villagers.js `court`). Her other things go the
// same way (leafkin-gifts.js): what tempts a shy one draws it, a frightening
// one it looks at and runs from, and what is held to one HANDOVER.holdS it
// takes, to eat, hold up to the others in, swap, wear, spit out or fling.
// ---------------------------------------------------------------------------

import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { hash32 } from '../../sim/score.js'
import { CORRECT_S, FRESH_S, GUESS_S } from '../cave-host.js'
import { snap } from '../creature-net.js'
import { CARRIERS } from '../hands.js'
import { HouseHost, houseKey, parseHouseKey } from '../house-host.js'
import { CARRY_SPAN } from './leafkin.js'
import { makePuppetMaterials } from './puppet.js'
import { makePuppet } from './baked-puppet.js'
import { HANDOVER, unhanded } from './handovers.js'
import { idOf, idParts } from './beast-gifts.js'
import { ACTS, LEAFKIN_GIFTS, LOOK_AT, LeafkinHands, SPIT_AT, actFor, leafkinSees, tempts, wins } from './leafkin-gifts.js'
import { BECKONS, CALM_S, COURT_STOP_M, FUSS_S, LURE_M, OFFER_M, OFFER_UP, PACE, REPLAN_M, SIT, SIT_CUT, SIZE_M, SIZE_VAR, TALKS, gripAt, pickIndoors } from './villagers.js'

// The house's own leafkin, beyond its villagers indoors: up to this many, trusted under ids from HOMEBODY_ID (trust.js keeps ids under 256).
export const HOMEBODIES = 2
export const HOMEBODY_ID = 128
export const homebodyId = (house, i) => HOMEBODY_ID + house * HOMEBODIES + i
// Her within this of one that does not trust her, it cowers; past COWER_OFF_M it goes back to what it was about.
export const COWER_M = 2
const COWER_OFF_M = 2.5
// One that does not trust her picks its next place at least this far from her where the room has one, so backing off does not walk it straight back to cower again.
const SHY_M = 3
// Seconds from one cowering whimper's start to the next: the 3.6 s clip, then 2-10 s quiet.
export const COWER_WHIMPER_S = [5.6, 13.6]
// Seconds the walk toward a frightening thing lasts, before one frightened is so again, and one waits on a thing no longer held to it.
const DARE_S = 1.2
const SPOOKED_S = 10
const WAIT_S = 1
// The lie clip's hold between its lying back and its sitting up (tools/creatures/anim/clips/human/lie.json), and how far it shuffles up the bed as it lies.
const LIE_CUT = [1.7, 3.7]
const LIE_SLIDE = 0.4
// Seconds each activity holds, and how likely each is picked.
const HOLD_S = { seat: [20, 50], read: [25, 60], cook: [10, 25], gaze: [8, 20], bed: [40, 90], wander: [3, 8], talk: [10, 20] }
export const PICK = [['seat', 0.25], ['read', 0.15], ['cook', 0.15], ['gaze', 0.1], ['bed', 0.12], ['wander', 0.15], ['talk', 0.08]]
// Seconds between one's mutters to itself while it walks, sits or potters; a pair talking, a third of that. Never asleep.
const MUTTER_S = [15, 45]
// A feast's hold at the table, and the seconds between its squeals.
const FEAST_S = [25, 40]
const SQUEAL_S = [4, 9]
const CHATTERS = 4
const CHEST = 0.5
const TURN_RATE = 5
const NEAR_M = 0.05
const FADE_S = 0.25
// THE WIRE. A resident's anchor: [key, T, x, y, z, heading, serial, state, null, bits + (spot + 1) * SPOT, phase, clip, clip from, left, hold, spot x, spot z, spot heading, call, about, gift hi, gift lo, act, gift age], times in seconds at T and null for no end. Afoot, T and the place are its route's start, so the route's every step follows from the anchor. The spot's place is a wander's, or what it is AIMED at; `about` in a crowd is the resident it crowds round.
// A player's ask, all they are doing with one resident now: [key, T, toward x, 0, toward z, come m, gesture clip, talk word, null, gesture at, aimed, gave at, act (-1 a mushroom), gift hi, gift lo].
const PHASES = ['', 'down', 'hold', 'up', 'lie', 'sleep', 'rise', 'busy', 'talk', 'stand', 'go', 'wait', 'notice', 'take', 'done', 'flung', 'think', 'offer', 'show', 'sulk', 'look', 'dare']
const CALLS = ['leafkinSqueal', 'leafkinWhimper', 'leafkinScream', ...Array.from({ length: CHATTERS }, (_, i) => `leafkinChatter${i + 1}`)]
const HELD_ACTS = [...ACTS, 'trade']
const AFOOT = 1, FEAST = 2, HASTE = 4, LOFT = 8, HELD = 16, SEATED = 32, ARRIVED = 64, AIMED = 128, SPOT = 256
// A resident with nothing new to say is said again this often, well inside the chapter the room keeps it.
const AGAIN_S = 60
// A copy further than this from where an anchor has it is put there rather than eased.
const SNAP_M = 1.5
// A handed thing the room has not named within this is given up on.
const MISS_S = 5
// The room's clock and the frame's apart by this (a skipped hour, a stall) and everything is said, or taken up, afresh; an anchor older than LATE_S has its clip cut in where it has got to.
const SKIP_S = 1
const LATE_S = 0.4
// One newly deciding says everything again this long after, over whatever the last one still sent; its serials start TERM on, clear of the last one's.
const RETELL_S = 2
const TERM = 100
const lasting = (s) => (s === Infinity ? null : snap(s))
const between = (rand, [lo, hi]) => lo + (hi - lo) * rand()
const UP = new THREE.Vector3(0, 1, 0)
const _pos = new THREE.Vector3()
const _quat = new THREE.Quaternion()
const _scl = new THREE.Vector3()
const _grip = new THREE.Vector3()

export class Residents {
  /**
   * @param room     rollInterior's room, set down at (ox, oy, oz)
   * @param asset    the villagers' loaded leafkin (Villagers.asset), its `sitY` the seated underside
   * @param plain    the villagers' settled material, whose pool they are drawn in; `patch(material)` lights a fade pair as it is lit
   * @param who      the villagers indoors, `[{ id, size, pace, feast }]`; the homebodies are rolled here
   * @param seed     the village's seed
   * @param hands    hands.js, and the mushrooms layer its feasts hold, both or neither
   * @param take     with `trade` and `bite`, for the things handed them, as Villagers has them; all or none
   * @param net      the HouseHost, already told who is in the house; her alone without one
   * @param folk     villager `id`'s `{ size, pace }`, for one on its way out as she comes in
   */
  constructor(scene, room, { asset, plain, patch, sitY, who, seed, ox, oy, oz, hands = null, mushrooms = null, hour = () => 12, take = null, trade = null, bite = null, net = null, folk = null }) {
    if (!asset || !(sitY > 0)) throw new Error('Residents: need the villagers\' loaded asset and its seated height')
    if ((hands === null) !== (mushrooms === null)) throw new Error('Residents: hands and mushrooms come together')
    this.hands = hands
    this.mushrooms = mushrooms
    this.hour = hour
    this.seed = seed
    this.room = room
    this.asset = asset
    this.sitY = sitY
    this.durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
    this.clipNames = asset.clips.map((c) => c.name)
    this.group = new THREE.Group()
    this.group.position.set(ox, oy, oz)
    scene.add(this.group)
    this.take = take
    this.trade = trade
    this.fists = take === null ? null : new LeafkinHands({ hands, asset, bite, origin: this.group.position })
    this.plain = plain
    this.patch = patch
    this.fades = []
    this.rand = mulberry32(hash32(seed, room.index, 0x1d2))
    this.calls = []
    // Who has taken her mushroom since befriended() last drained them, by trust id.
    this.won = []
    // Each spot's resident, and the climb's heights: its foot on the floor, each tread's top, the loft.
    this.taken = new Map()
    const treads = room.stairs.map((s) => s.top).reverse()
    this.climbY = room.climb.map((p, i) => (i === 0 ? 0 : i === room.climb.length - 1 ? room.loft.y : treads[i - 1]))
    this.all = []
    this.herLevel = 0
    this.alone = net === null
    this.net = net ?? new HouseHost()
    this.net.residents = this
    // Everyone in the house, her first (_crowd), and whether this client decided last frame.
    this.players = []
    this.hosting = false
    // What each player last asked of each resident, by key: the times of the gesture and the gift already acted on.
    this.asked = new Map()
    this.at = this.net.seconds
    this._crowd()
    if (who.some((w) => w.id >= HOMEBODY_ID) || homebodyId(room.index, HOMEBODIES - 1) > 255) throw new Error(`Residents: house ${room.index}'s trust ids overrun HOMEBODY_ID or 255`)
    for (const w of who) this._add(w.id, w.size, w.pace, false, w.feast)
    // Rolled apart from who is in, so every client has the same ones.
    const roll = mulberry32(hash32(seed, room.index, 0x1d3))
    const homebodies = Math.floor(roll() * (HOMEBODIES + 1))
    for (let i = 0; i < homebodies; i++) this._add(homebodyId(room.index, i), SIZE_M * (1 + SIZE_VAR * (2 * roll() - 1)), between(roll, PACE), false)
    const placed = this._recall(folk), rest = this.all.filter((r) => !placed.has(r))
    // Two at home at once are likelier talking than not.
    if (placed.size === 0 && rest.length >= 2 && this.rand() < 0.5) this._talk(rest[0], rest[1], true)
    for (const r of rest) if (!r.spot) this._choose(r, true)
  }

  /** Those the room has already said something of, as it has them now; the set of them. */
  _recall(folk) {
    const placed = new Set()
    for (const { id, who, a } of this.net.of(this.seed, this.room.index)) {
      if (who !== null) { this.asked.set(a[0], { gestured: a[9], gave: a[11] }); continue }
      let r = this.all.find((o) => o.id === id)
      if (a[7] === 'leave' ? r !== undefined || folk === null || id >= HOMEBODY_ID : r === undefined) continue
      if (r === undefined) { const c = folk(id); r = this._add(id, c.size, c.pace, false) }
      this._adopt(r, a, false)
      if (r.state === 'leave' && r.route.length === 0) this._lose(r)
      else placed.add(r)
    }
    return placed
  }

  /** Off the house's list, its puppet with it. */
  _lose(r) {
    r.puppet.release()
    r.puppet.group.removeFromParent()
    r.puppet.skeleton.dispose()
    this.all.splice(this.all.indexOf(r), 1)
  }

  /** The villagers indoors now, by id: one come in walks in at the door, one gone out walks to it and is gone. */
  sync(inside) {
    if (this.net.host) for (const r of this.all) if (r.id < HOMEBODY_ID && !inside.has(r.id) && r.state !== 'leave' && r.state !== 'gone') this._leave(r)
    for (const [id, c] of inside) if (!this.all.some((r) => r.id === id)) this._add(id, c.size, c.pace, true, c.feast)
  }

  _add(id, size, pace, atDoor, feast = false) {
    const mats = makePuppetMaterials('villagers', this.plain)
    for (const m of [mats.in, mats.out]) { m.map = this.asset.map; this.patch(m) }
    this.fades.push(mats.in, mats.out)
    const puppet = makePuppet(this.asset, mats, { clipFade: FADE_S })
    puppet.mixer.timeScale = pace
    this.group.add(puppet.group)
    puppet.show(0, atDoor ? FADE_S : 0.01)
    const d = this.room.doorIn
    const r = {
      id, size, pace, k: size / this.asset.height, puppet, x: d.x, z: d.z, y: 0, heading: Math.PI / 2, level: 0,
      state: 'walk', spot: null, phase: '', hold: 0, clip: 'idle', from: -1, cue: 0, left: 0, route: [], going: false, slide: 0, on: 0, feast, carrier: null, crowd: null,
      calm: 0, voice: 0, wary: false, planX: 0, planZ: 0, her: null,
      // The player it minds: whom it faces, fears, comes to or takes from, as CaveHost's `who`; where they stand, and on which floor.
      about: this.net.me, hx: 0, hz: 0, hLevel: 0,
      // For the wire: its clip's serial, its call not yet sent, whether it has news and seconds since it last had; its route's start and age; how far drawn from where it is, easing off; what a player's own client shows before the host has answered, `{ until, want(a, bits) }`; and all this player asks of it (_ask).
      serial: 0, say: 0, dirty: true, quiet: 0, trip: { x: 0, y: 0, z: 0, heading: 0, level: 0, age: 0 }, ease: { x: 0, y: 0, z: 0, heading: 0, left: 0 }, guess: null, ask: null,
      // What it was handed, `{ id, act, t, asked }` with t the seconds since and `asked` till the host has it too, or null; what is held to it, `{ lure, t }`; seconds till it can be spooked again; and whether it runs.
      gift: null, offer: null, spooked: 0, haste: false,
      pose: { x: this.group.position.x + d.x, y: this.group.position.y, z: this.group.position.z + d.z },
      mutter: between(this.rand, MUTTER_S), body: { x: 0, y: 0, z: 0, size, speed: 0, clip: 'walk', cycle: this.durations.walk / pace },
    }
    this.all.push(r)
    if (!atDoor) return r
    if (this.net.host) { this._choose(r, false); return r }
    // At the door till the host sends it on, unless it already has.
    const a = this.net.of(this.seed, this.room.index).find((o) => o.id === id && o.who === null)?.a
    if (a !== undefined && a[7] !== 'leave') this._adopt(r, a, false)
    return r
  }

  /** The clip for `seconds`, from `from` seconds into it (-1 to fade to it). */
  _play(r, clip, seconds, from = -1) {
    r.clip = clip
    r.left = seconds
    r.from = from
    r.cue++
    this._tell(r)
  }

  /** Something of it changed that the others must have. */
  _tell(r) {
    r.serial++
    r.dirty = true
  }

  _free(spot) { return !this.taken.has(spot) }

  /** Its next place, by PICK among the free ones; `now` puts it there already at its hold. */
  _choose(r, now) {
    const room = this.room
    if (r.feast) {
      const seats = room.spots.filter((s) => s.kind === 'seat' && this._free(s))
      if (seats.length > 0) { this._goTo(r, seats[Math.floor(this.rand() * seats.length)], now); return }
      r.feast = false
    }
    const shy = (p) => !r.wary || this.players.every((q) => Math.hypot(p.x - q.x, p.z - q.z) >= SHY_M)
    for (let tries = 0; tries < 8; tries++) {
      const kind = pickIndoors(this.rand, PICK, this.hour())
      if (kind === 'talk') {
        const other = this.all.find((o) => o !== r && o.state === 'act' && (o.spot?.kind === 'wander' || o.spot?.kind === 'gaze'))
        if (other && !now && room.spots.every((s) => s.kind !== 'talk' || shy(s))) { this._release(other); this._talk(r, other, false); return }
        continue
      }
      if (kind === 'wander') {
        const pts = room.ringPts.filter(shy)
        if (pts.length === 0) continue
        const p = pts[Math.floor(this.rand() * pts.length)]
        this._goTo(r, { kind: 'wander', x: p.x, z: p.z, lookX: p.x - room.ring.x, lookZ: p.z - room.ring.z, level: 0 }, now)
        return
      }
      const free = room.spots.filter((s) => s.kind === kind && this._free(s) && shy(s))
      if (free.length === 0) continue
      this._goTo(r, free[Math.floor(this.rand() * free.length)], now)
      return
    }
    const p = room.ringPts.reduce((a, q) => (Math.hypot(q.x - r.hx, q.z - r.hz) > Math.hypot(a.x - r.hx, a.z - r.hz) ? q : a))
    this._goTo(r, { kind: 'wander', x: p.x, z: p.z, lookX: 1, lookZ: 0, level: 0 }, now)
  }

  _talk(a, b, now) {
    const pair = this.room.spots.filter((s) => s.kind === 'talk')
    this._goTo(a, pair[0], now)
    this._goTo(b, pair[1], now)
  }

  /** Whoever has the other of its pair of talk spots, or null. */
  _partner(r) {
    return r.spot?.kind === 'talk' ? this.taken.get(this.room.spots[r.spot.pair]) ?? null : null
  }

  /** Off its spot and out of its talk. */
  _drop(r) {
    r.haste = false
    this._release(r)
  }

  _release(r) {
    if (r.spot && this.taken.get(r.spot) === r) this.taken.delete(r.spot)
    r.spot = null
    r.on = 0
    r.slide = 0
    r.route = []
    r.going = false
  }

  /** Where its feet stand for `spot`, and which way it faces there: a seat's and a bed's set back so the hips land on them (villagers.js SIT). */
  _stand(r, s) {
    const len = Math.hypot(s.lookX, s.lookZ) || 1
    const ux = s.lookX / len, uz = s.lookZ / len
    if (s.kind === 'seat' || s.kind === 'read') {
      const fore = Math.max(SIT.back * this.asset.wheelbase * r.k, s.r + SIT.clear)
      return { x: s.x + ux * fore, z: s.z + uz * fore, heading: Math.atan2(ux, uz) }
    }
    if (s.kind === 'bed') {
      // Sat on its foot end facing away from the pillow, so lying back puts the head on it.
      const fore = SIT.back * this.asset.wheelbase * r.k
      const hx = s.x - ux * (s.len / 2 - 0.12), hz = s.z - uz * (s.len / 2 - 0.12)
      return { x: hx - ux * fore, z: hz - uz * fore, heading: Math.atan2(-ux, -uz) }
    }
    return { x: s.x, z: s.z, heading: Math.atan2(ux, uz) }
  }

  /** Off to `spot` along the ring, and up or down the stairs if it is on the other level; `now` sets it there at once. */
  _goTo(r, spot, now) {
    if (spot.kind !== 'wander') this.taken.set(spot, r)
    r.spot = spot
    const at = this._stand(r, spot)
    if (now) {
      r.x = at.x; r.z = at.z; r.heading = at.heading; r.level = spot.level
      r.y = spot.level === 1 ? this.room.loft.y : 0
      this._begin(r, true)
      return
    }
    this._route(r)
    r.state = 'walk'
    this._play(r, 'walk', Infinity)
  }

  /** Its way from where it stands to its spot, the same on every client from the same start. */
  _route(r) {
    const { spot } = r, { room } = this
    const at = this._stand(r, spot), pts = room.ringPts
    const nearest = (x, z) => {
      let best = 0, d = Infinity
      for (let i = 0; i < pts.length; i++) { const e = Math.hypot(pts[i].x - x, pts[i].z - z); if (e < d) { d = e; best = i } }
      return best
    }
    Object.assign(r.trip, { x: r.x, y: r.y, z: r.z, heading: r.heading, level: r.level, age: 0 })
    const route = []
    const floorY = (level) => (level === 1 ? room.loft.y : 0)
    const round = (from, to) => {
      const n = pts.length, fwd = (to - from + n) % n, dir = fwd <= n / 2 ? 1 : -1
      for (let i = from; ; i = (i + dir + n) % n) { route.push({ x: pts[i].x, z: pts[i].z, y: 0 }); if (i === to) break }
    }
    const climb = room.climb.map((p, i) => ({ x: p.x, z: p.z, y: this.climbY[i] }))
    let from = { x: r.x, z: r.z }
    if (r.level === 1) {
      route.push(...climb.slice().reverse())
      from = climb[0]
    }
    if (spot.level === 1) {
      round(nearest(from.x, from.z), nearest(climb[0].x, climb[0].z))
      route.push(...climb)
    } else {
      round(nearest(from.x, from.z), nearest(at.x, at.z))
    }
    route.push({ x: at.x, z: at.z, y: floorY(spot.level) })
    r.route = route
    r.going = true
    r.level = spot.level
  }

  /** At its place: into the activity's first phase. */
  _begin(r, now) {
    r.state = 'act'
    const s = r.spot
    r.hold = between(this.rand, r.feast ? FEAST_S : HOLD_S[s.kind])
    if (s.kind === 'seat' || s.kind === 'read' || s.kind === 'bed') {
      if (now) { r.phase = s.kind === 'bed' ? 'sleep' : 'hold'; r.on = 1; r.slide = s.kind === 'bed' ? LIE_SLIDE : 0; this._play(r, s.kind === 'bed' ? 'sleep' : r.feast ? 'eat' : 'idle-sit', r.hold) }
      else { r.phase = 'down'; this._play(r, 'sit', SIT_CUT[0], 0) }
    } else if (s.kind === 'cook') {
      r.phase = 'busy'; this._play(r, 'gather', this.durations.gather, 0)
    } else if (s.kind === 'talk') {
      r.phase = 'talk'; this._play(r, TALKS[Math.floor(this.rand() * TALKS.length)], this.durations['talk-gesture'])
    } else {
      r.phase = 'stand'; this._play(r, 'idle', r.hold)
    }
  }

  /** Its clip has run out: the activity's next phase, or its end. */
  _next(r) {
    const s = r.spot
    const sit = SIT_CUT, lie = LIE_CUT
    switch (r.phase) {
      case 'down':
        if (s.kind === 'bed') { r.phase = 'lie'; this._play(r, 'lie', lie[0], 0) }
        else { r.phase = 'hold'; if (r.feast) r.mutter = 0.5; this._play(r, r.feast || (s.kind === 'seat' && this.rand() < 0.6) ? 'eat' : 'idle-sit', Math.min(r.hold, 8)) }
        return
      case 'hold':
        if (r.hold > 0) { this._play(r, r.feast || (s.kind === 'seat' && this.rand() < 0.5) ? 'eat' : 'idle-sit', Math.min(r.hold, 8)); return }
        r.feast = false
        r.phase = 'up'; this._play(r, 'sit', this.durations.sit - sit[1], sit[1]); return
      case 'lie': r.phase = 'sleep'; this._play(r, 'sleep', r.hold); return
      case 'sleep':
        if (r.hold > 0) { this._play(r, 'sleep', r.hold); return }
        r.phase = 'rise'; this._play(r, 'lie', this.durations.lie - lie[1], lie[1]); return
      case 'rise': r.phase = 'up'; this._play(r, 'sit', this.durations.sit - sit[1], sit[1]); return
      case 'busy':
        if (r.hold > 0) { this._play(r, this.rand() < 0.5 ? 'gather' : 'idle', this.rand() < 0.5 ? this.durations.gather : 2, this.rand() < 0.5 ? 0 : -1); return }
        break
      case 'talk':
        if (r.hold > 0 && this._partner(r) !== null) { this._play(r, this.rand() < 0.4 ? 'idle' : TALKS[Math.floor(this.rand() * TALKS.length)], 1.5 + this.rand() * 1.5); return }
        break
      case 'stand':
        if (r.hold > 0) { this._play(r, 'idle', r.hold); return }
        break
      case 'up': break
      default: throw new Error(`Residents: no phase ${r.phase}`)
    }
    this._drop(r)
    this._choose(r, false)
  }

  // -- a player's conversation (conversations.js), the same calls as town-residents.js's, each this client's player's: `r.her` is `{ at, seat, toward, who }` while player `who` holds it, `at` Infinity while it comes to them.

  /** Who she can talk with: anyone awake, staying, held by nobody else, and stood on her floor, not on the stair. */
  talkers(into) {
    for (const r of this.all) {
      if (!this._reach(r, this.net.me)) continue
      if (r.level === this.herLevel && Math.abs(r.y - (r.level === 1 ? this.room.loft.y : 0)) < 0.05) into.push(r)
    }
    return into
  }

  /** Whether player `who` may have it stop and talk. */
  _reach(r, who) {
    return r.state !== 'leave' && r.state !== 'gone' && !this._rapt(r) && r.phase !== 'lie' && r.phase !== 'sleep' && r.phase !== 'rise' && (r.her === null || r.her.who === who)
  }

  /** Stopped and turned to her until release(); one in a seat talks from it. */
  hold(r) {
    const { me } = this.net
    this._hold(r, me)
    this._ask(r, { talk: 'hold' }, (a, bits) => (bits & HELD) !== 0 && (bits & ARRIVED) !== 0 && a[19] === me)
  }

  _hold(r, who) {
    this._mind(r, who)
    if (r.her !== null) { r.route = []; r.going = false; r.her.at = 0; this._play(r, 'idle', Infinity); return }
    if (r.state === 'act' && (r.phase === 'down' || r.phase === 'hold')) { r.her = { at: 0, seat: true, toward: null, who }; r.hold = Infinity; this._tell(r); return }
    this._drop(r)
    r.state = 'her'
    r.her = { at: 0, seat: false, toward: null, who }
    this._play(r, 'idle', Infinity)
  }

  /** Whether it is wanted by nothing it is doing: stood about, busy at the stove, or talking. */
  free(r) {
    return r.her === null && r.state === 'act' && (r.phase === 'stand' || r.phase === 'busy' || r.phase === 'talk')
  }

  /** It walks round the ring to `come` m of her and waves, then is held as hold() holds; false, staying put, when she is up in the loft. */
  approach(r, come) {
    if (this.herLevel !== 0) return false
    const { me } = this.net
    this._come(r, me, come)
    this._ask(r, { talk: 'come', come }, (a, bits) => (bits & HELD) !== 0 && a[19] === me)
    return true
  }

  _come(r, who, come) {
    this._mind(r, who)
    this._drop(r)
    this._toHer(r, come)
    r.state = 'her'
    r.her = { at: Infinity, seat: false, toward: null, who }
  }

  /** Its `clip` once, turned to `toward` (world {x, z}) while it plays when given, then idle; one in a seat keeps its seat. */
  gesture(r, clip, toward = null) {
    if (!this.held(r)) throw new Error(`Residents.gesture: ${r.id} is not held`)
    if (r.her.seat) return
    const { me } = this.net, index = this.clipNames.indexOf(clip)
    this._gesture(r, clip, toward)
    this._ask(r, { clip: index, toward, gestured: snap(this.net.seconds) }, (a, bits) => (bits & HELD) !== 0 && a[19] === me && a[11] === index)
  }

  _gesture(r, clip, toward) {
    r.her.toward = toward
    this._play(r, clip, this.durations[clip])
  }

  /** Whether she holds it. */
  held(r) { return r.her !== null && r.her.who === this.net.me }

  arrived(r) { return this.held(r) && r.her.at !== Infinity }

  release(r) {
    if (r.ask === null || r.ask.talk === 'none') return
    const { me } = this.net
    if (this.held(r)) {
      if (this.net.host) this._let(r)
      else {
        if (!r.her.seat) this._play(r, 'idle', Infinity)
        r.her = null
      }
    }
    this._ask(r, { talk: 'none' }, (a, bits) => (bits & HELD) === 0 || a[19] !== me)
  }

  /** Back to what it was about, held by nobody. */
  _let(r) {
    const { seat } = r.her
    r.her = null
    if (seat) { r.hold = 0; this._tell(r) } else this._choose(r, false)
  }

  // -- between the players

  /** Where everyone in the house is, and so where each one's own player is. */
  _crowd() {
    const g = this.group.position
    this.players.length = 0
    for (const p of this.net.players) {
      const y = p.feet - g.y
      this.players.push({ x: p.x - g.x, y, z: p.z - g.z, level: this.room.loft && y > this.room.loft.y / 2 ? 1 : 0, who: p.who })
      if (p.who === this.net.me) this.herLevel = this.players.at(-1).level
    }
    for (const r of this.all) this._look(r)
  }

  /** Player `who` the one it minds. */
  _mind(r, who) {
    if (r.about === who) return
    r.about = who
    this._look(r)
    this._tell(r)
  }

  /** Where the one it minds is now; where they were, once they have gone. */
  _look(r) {
    const p = this.players.find((q) => q.who === r.about)
    if (p === undefined) return
    r.hx = p.x; r.hz = p.z; r.hLevel = p.level
  }

  /** What she does to it, for the host: `change` to all she asks of it now, shown here at once and held to until an anchor comes that `want(a, bits)`s it, or GUESS_S. */
  _ask(r, change, want) {
    const due = !this.net.host
    r.ask = { talk: 'none', come: 0, clip: -1, toward: null, gestured: null, act: -1, gift: null, gave: null, ...r.ask, ...change, due }
    if (due) r.guess = { until: this.net.seconds + GUESS_S, want }
  }

  /** Player `who`'s ask `a` of it: done if this client decides, and it can be. */
  _heed(r, who, a) {
    const was = this.asked.get(a[0])
    this.asked.set(a[0], { gestured: a[9], gave: a[11] })
    if (!this.net.host) return
    const theirs = () => r.her !== null && r.her.who === who
    if (a[7] === 'none' && theirs()) this._let(r)
    const p = this.players.find((q) => q.who === who)
    if (p === undefined || this.net.seconds - a[1] > FRESH_S) return
    if (a[7] !== 'none' && this._reach(r, who)) {
      if (a[7] === 'hold' && (!theirs() || r.her.at === Infinity)) this._hold(r, who)
      else if (a[7] === 'come' && r.her === null && p.level === 0) this._come(r, who, a[5])
    }
    if (a[9] !== null && a[9] !== was?.gestured && theirs() && !r.her.seat) this._gesture(r, this.clipNames[a[6]], a[10] === 1 ? { x: a[2], z: a[4] } : null)
    if (a[11] === null || a[11] === was?.gave || r.her !== null || r.gift !== null || r.state === 'leave') return
    if (a[12] >= 0) this._accept(r, who, idOf(a[13], a[14]), HELD_ACTS[a[12]])
    else if (!r.feast) this._feed(r)
  }

  /** What this client owes the room (HouseHost.pending). */
  owe() {
    const { net, room } = this
    for (const r of this.all) {
      if (net.host) {
        if (r.state === 'gone' || !(r.dirty || r.quiet >= AGAIN_S)) continue
        net.send(this._anchor(r))
        r.dirty = false
        r.quiet = 0
        r.say = 0
      } else if (r.ask !== null && r.ask.due) {
        const k = r.ask, to = k.toward, gift = k.gift === null ? [null, null] : idParts(k.gift)
        k.due = false
        net.send(this._sound([houseKey(this.seed, room.index, r.id, net.me), snap(net.seconds), to === null ? 0 : snap(to.x), 0, to === null ? 0 : snap(to.z), k.come, k.clip, k.talk, null, k.gestured, to === null ? 0 : 1, k.gave, k.act, ...gift]))
      }
    }
  }

  _anchor(r) {
    const at = r.going ? r.trip : r, ago = r.going ? r.trip.age : 0, s = r.spot, aim = r.her === null || r.going ? null : r.her.toward
    let bits = (r.going ? AFOOT : 0) | (r.feast ? FEAST : 0) | (r.haste ? HASTE : 0) | (at.level === 1 ? LOFT : 0)
    if (r.her !== null) bits |= HELD | (r.her.seat ? SEATED : 0) | (r.her.at === Infinity ? 0 : ARRIVED) | (aim === null ? 0 : AIMED)
    const spot = s === null || s.kind === 'wander' ? -1 : this.room.spots.indexOf(s)
    const where = aim !== null ? [snap(aim.x), snap(aim.z), null] : s !== null && spot < 0 ? [snap(s.x), snap(s.z), snap(Math.atan2(s.lookX, s.lookZ))] : [null, null, null]
    const gift = r.gift === null ? [null, null, null, null] : [...idParts(r.gift.id), HELD_ACTS.indexOf(r.gift.act), snap(r.gift.t - ago)]
    return this._sound([
      houseKey(this.seed, this.room.index, r.id), snap(this.net.seconds - ago), snap(at.x), snap(at.y), snap(at.z), snap(at.heading), r.serial, r.state, null,
      bits + (spot + 1) * SPOT, PHASES.indexOf(r.phase), this.clipNames.indexOf(r.clip), snap(r.from), lasting(r.left + ago), lasting(r.hold + ago), ...where,
      r.say === 0 ? null : r.say - 1, r.state === 'crowd' ? r.crowd.id : r.about, ...gift,
    ])
  }

  /** `a`, its numbers all numbers: a NaN would go out as null, which means something else here. */
  _sound(a) {
    for (let i = 1; i < a.length; i++) if (i !== 7 && !(Number.isFinite(a[i]) || (a[i] === null && i >= 8))) throw new Error(`Residents: anchor ${a[0]} field ${i} is ${a[i]}`)
    return a
  }

  /** An anchor of this house's or another's, as it lands. */
  hear(a) {
    const { house, id, who } = parseHouseKey(a[0])
    if (house !== this.room.index || a[0] !== houseKey(this.seed, house, id, who)) return
    const r = this.all.find((o) => o.id === id)
    if (r === undefined || r.state === 'gone') return
    if (who !== null) { this._heed(r, who, a); return }
    if (this.net.host || (r.guess !== null && !r.guess.want(a, a[9] % SPOT))) return
    r.guess = null
    if (a[18] !== null) this._call(r, CALLS[a[18]])
    const gift = a[20] === null ? null : idOf(a[20], a[21])
    if (a[6] === r.serial && a[7] === r.state && PHASES[a[10]] === r.phase && this.clipNames[a[11]] === r.clip && gift === (r.gift === null ? null : r.gift.id)) {
      if (r.gift !== null) r.gift.asked = false
      return
    }
    this._adopt(r, a, true)
  }

  /** It as anchor `a` has it, brought up to now; drawn easing over from where it was if `live`. */
  _adopt(r, a, live) {
    const bits = a[9] % SPOT, spot = Math.floor(a[9] / SPOT) - 1, age = Math.max(0, this.net.seconds - a[1])
    const until = (s) => (s === null ? Infinity : s - age)
    const e = r.ease, k = e.left / CORRECT_S
    const was = { x: r.x + e.x * k, y: r.y + e.y * k, z: r.z + e.z * k, heading: r.heading + e.heading * k }
    this._release(r)
    r.x = a[2]; r.y = a[3]; r.z = a[4]; r.heading = a[5]
    r.level = bits & LOFT ? 1 : 0
    r.state = a[7]
    r.phase = PHASES[a[10]]
    r.feast = (bits & FEAST) !== 0
    r.haste = (bits & HASTE) !== 0
    r.crowd = null
    if (r.state === 'crowd') r.crowd = this.all.find((o) => o.id === a[19]) ?? null
    else { r.about = a[19]; this._look(r) }
    r.her = bits & HELD ? { at: bits & ARRIVED ? 0 : Infinity, seat: (bits & SEATED) !== 0, toward: bits & AIMED ? { x: a[15], z: a[16] } : null, who: a[19] } : null
    if (spot >= 0) { r.spot = this.room.spots[spot]; this.taken.set(r.spot, r) }
    else if (a[15] !== null && !(bits & AIMED)) r.spot = { kind: 'wander', x: a[15], z: a[16], lookX: Math.sin(a[17]), lookZ: Math.cos(a[17]), level: 0 }
    r.left = until(a[13])
    r.hold = until(a[14])
    const clip = this.clipNames[a[11]]
    if (!live || r.serial !== a[6] || r.clip !== clip) {
      r.clip = clip
      r.from = age > LATE_S ? Math.max(0, a[12]) + age * r.pace : a[12]
      r.cue++
    }
    r.serial = a[6]
    if (r.state === 'act') {
      r.on = r.phase === 'hold' || r.phase === 'lie' || r.phase === 'sleep' || r.phase === 'rise' ? 1 : 0
      r.slide = r.phase === 'sleep' ? LIE_SLIDE : 0
    }
    const gift = a[20] === null ? null : idOf(a[20], a[21])
    // Refused, a thing out of her own hand is hers to let fall.
    if (r.gift !== null && r.gift.id !== gift) { this.fists.drop(r.gift.id, r.gift.asked); r.gift = null }
    if (gift !== null) r.gift = { id: gift, act: HELD_ACTS[a[22]], t: a[23] + age, asked: false }
    if (bits & AFOOT) {
      this._route(r)
      for (let t = age; t > 0 && r.route.length > 0; t -= 0.05) this._walk(r, Math.min(0.05, t))
    }
    e.left = 0
    if (!live) return
    e.x = was.x - r.x; e.y = was.y - r.y; e.z = was.z - r.z
    e.heading = Math.atan2(Math.sin(was.heading - r.heading), Math.cos(was.heading - r.heading))
    if (Math.hypot(e.x, e.y, e.z) <= SNAP_M) e.left = CORRECT_S
  }

  /** `r` as the room last had it, if a peer has said. */
  _resume(r) {
    const a = this.net.kept(this.seed, this.room.index, r.id)
    if (a !== null && a[8] !== null && r.state !== 'gone') this._adopt(r, a, true)
  }

  /** This client the one deciding from here on, each going on from where it has it. */
  _lead() {
    for (const r of this.all.slice()) {
      r.guess = null
      if (r.gift !== null) r.gift.asked = false
      r.serial += TERM
      r.dirty = true
      r.quiet = AGAIN_S - RETELL_S
      r.voice = between(this.rand, FUSS_S)
      // Left by a decision that never came.
      const lost = (r.state === 'walk' && !r.going) || (r.state === 'her' && r.her === null) || (r.state === 'crowd' && r.crowd === null) || (r.state === 'gift' && r.gift === null && (r.phase === 'take' || r.phase === 'think' || r.phase === 'offer' || r.phase === 'show'))
      if (lost) { this._drop(r); this._choose(r, false) }
    }
  }

  _leave(r) {
    r.her = null
    r.haste = false
    this._part(r, 'gone')
    r.feast = false
    if (r.state === 'act' && (r.phase === 'hold' || r.phase === 'sleep')) r.hold = 0
    this._release(r)
    const d = this.room.doorIn
    this._goTo(r, { kind: 'wander', x: d.x, z: d.z, lookX: -1, lookZ: 0, level: 0 }, false)
    r.state = 'leave'
  }

  /** Busy with a thing handed to it, or held out. */
  _rapt(r) { return r.state === 'gift' || r.state === 'spook' || r.state === 'crowd' }

  /** Its handed thing out of its hands, if it has one (LeafkinHands.end). */
  _part(r, how, v) {
    if (r.gift === null) return
    this.fists.end(r.gift.id, how, true, v)
    r.gift = null
  }

  /** Still, where it stands, in `state`. */
  _halt(r, state, phase, clip) {
    this._drop(r)
    r.state = state
    r.phase = phase
    this._play(r, clip, clip === 'idle' ? Infinity : this.durations[clip] / r.pace)
  }

  /** On its feet and awake, with an arm for a thing. */
  _handable(r) {
    return r.gift === null && !r.feast && (r.state === 'walk' || r.state === 'court' || (r.state === 'gift' && r.phase === 'notice') || (r.state === 'act' && (r.phase === 'stand' || r.phase === 'busy' || r.phase === 'talk')))
  }

  /** What of `goods`, `{ lure, cls, who }`, is held to it: noticed, then its, once the client whose hand it is in has given it. True while one is. */
  _offered(r, goods, trusted, dt) {
    const g = goods.find(({ lure, cls }) => !unhanded(lure) && (trusted || (tempts(cls) && r.state === 'court')) && this._handable(r) && this._under(r, lure))
    if (g === undefined) { r.offer = null; return false }
    const { host, me } = this.net
    if (r.offer?.lure !== g.lure) r.offer = { lure: g.lure, t: 0 }
    r.offer.t += dt
    if (host) {
      if (r.offer.t >= LEAFKIN_GIFTS.noticeS && r.state !== 'court' && r.state !== 'gift') { this._mind(r, g.who); this._halt(r, 'gift', 'notice', 'idle') }
      r.hold = WAIT_S
    }
    if (r.offer.t < HANDOVER.holdS || g.who !== me) return true
    r.offer = null
    goods.splice(goods.indexOf(g), 1)
    const given = this.take(g.lure)
    // Something else had it out of her hand this frame.
    if (given === null) return true
    const act = actFor(g.cls, this.rand()), id = this.fists.take(given)
    this._accept(r, me, id, act)
    if (wins(g.cls)) this.won.push(r.id)
    r.gift.asked = !host
    this._ask(r, { gave: snap(this.net.seconds), act: HELD_ACTS.indexOf(act), gift: id }, (a) => a[20] !== null && idOf(a[20], a[21]) === id)
    return true
  }

  /** Thing `id` out of player `who`'s hand into its own, to do `act` with. */
  _accept(r, who, id, act) {
    this._mind(r, who)
    this._halt(r, 'gift', 'take', act === 'eat' || act === 'nibble' ? 'munch' : 'take')
    if (act === 'nibble') r.left = SPIT_AT / r.pace
    if (act === 'fling') r.left = LOOK_AT / r.pace
    r.gift = { id, act, t: 0, asked: false }
    r.calm = CALM_S
  }

  /** A player's mushroom its own, to go and eat. */
  _feed(r) {
    this._drop(r)
    r.feast = true
    r.calm = CALM_S
    this._say(r, 'leafkinSqueal')
    this._choose(r, false)
  }

  /** `gift`'s phases, as Villagers._tickGift has them; `notice` is her thing held to it, not yet its. */
  _stepGift(r, dt) {
    this._face(r, r.hx, r.hz, dt)
    r.left -= dt
    if (r.phase === 'notice') {
      if ((r.hold -= dt) <= 0) this._choose(r, false)
      return
    }
    if (r.phase === 'show' && (r.voice -= dt) <= 0) { r.voice = between(this.rand, FUSS_S); this._chatter(r) }
    if (r.left > 0) return
    const then = (phase, clip) => { r.phase = phase; this._play(r, clip, this.durations[clip] / r.pace) }
    if (r.phase === 'take') {
      const { act } = r.gift
      // A heading here looks along (sin h, cos h).
      const at = (turn, v, up) => [Math.sin(r.heading + turn) * v, up, Math.cos(r.heading + turn) * v]
      if (act === 'eat') { this._part(r, 'gone'); this._say(r, 'leafkinSqueal'); then('done', 'talk-nod') }
      else if (act === 'nibble') { this._part(r, 'fall', at(0, LEAFKIN_GIFTS.spitV, LEAFKIN_GIFTS.spitV)); this._say(r, 'leafkinWhimper'); then('done', 'recoil') }
      else if (act === 'fling') { this._part(r, 'fall', at(1.2, LEAFKIN_GIFTS.flingV, LEAFKIN_GIFTS.flingUp)); this._say(r, 'leafkinScream'); then('flung', 'recoil') }
      else if (act === 'wear') { this._say(r, 'leafkinSqueal'); then('done', 'wave') }
      else if (act === 'swap') then('think', 'talk-shrug')
      else if (act === 'boast') {
        this._say(r, 'leafkinSqueal')
        r.phase = 'show'
        this._play(r, 'boast', between(this.rand, LEAFKIN_GIFTS.showS))
        for (const o of this.all) if (o !== r && o.level === r.level && o.her === null && (this.free(o) || o.state === 'walk') && !o.feast) { this._halt(o, 'crowd', '', 'idle'); o.crowd = r; o.voice = between(this.rand, [0.3, 1.5]) }
      } else throw new Error(`Residents: no act ${act}`)
      return
    }
    if (r.phase === 'think') {
      const id = idOf(hash32(...idParts(r.gift.id), 1), 0), p = r.pose
      this._part(r, 'gone')
      this.fists.make(id, this.trade(this.rand()), p.x, p.y + r.size * 0.35, p.z)
      r.gift = { id, act: 'trade', t: 0, asked: false }
      r.phase = 'offer'
      this._chatter(r)
      this._play(r, 'offer', LEAFKIN_GIFTS.offerS)
      return
    }
    if (r.phase === 'offer') { this._part(r, 'fall'); then('done', 'talk-shrug'); return }
    if (r.phase === 'show') this._part(r, 'gone')
    if (r.phase === 'flung' || r.phase === 'sulk') this._bolt(r)
    else this._choose(r, false)
  }

  /** Its look at a frightening thing over, a few steps toward her where there is room for them; those over, away. */
  _dare(r) {
    if (r.phase === 'look' && r.hLevel === 0 && r.level === 0 && Math.hypot(r.x - r.hx, r.z - r.hz) > COURT_STOP_M + 0.5) {
      this._toHer(r, COURT_STOP_M)
      r.state = 'spook'
      r.phase = 'dare'
      r.hold = DARE_S
    } else this._bolt(r)
  }

  /** Off somewhere else at a run, whimpering. */
  _bolt(r) {
    this._say(r, 'leafkinWhimper')
    r.spooked = SPOOKED_S
    r.wary = true
    this._choose(r, false)
    if (r.state !== 'walk') return
    r.haste = true
    this._play(r, 'run', Infinity)
  }

  _chatter(r) { this._say(r, `leafkinChatter${1 + Math.floor(this.rand() * CHATTERS)}`) }

  _face(r, x, z, dt) { this._turn(r, Math.atan2(x - r.x, z - r.z), dt) }

  /** Its handed thing this frame, where its body is drawn; one taken out of its fist it takes hard, unless it was its own to give. */
  _pose(r, dt) {
    const g = r.gift, { host } = this.net
    g.t += dt
    // Let go by the host: the room has it falling.
    if (!host && this.fists.fallen(g.id)) { this.fists.drop(g.id, false); r.gift = null; return }
    const is = this.fists.state(g.id)
    if (is === 'held') {
      this.fists.pose(g.id, { x: r.pose.x, y: r.pose.y, z: r.pose.z, heading: r.heading - Math.PI / 2, size: r.size }, r.puppet, g.t * r.pace, g.act)
      return
    }
    if (!host || (is === 'missing' && g.t < MISS_S)) return
    this._part(r, 'gone')
    if (r.state === 'leave' || r.state === 'gone' || r.her !== null) return
    if (is === 'missing') { this._drop(r); this._choose(r, false); return }
    const fair = g.act === 'trade'
    this._halt(r, 'gift', fair ? 'done' : 'sulk', fair ? 'talk-nod' : 'recoil')
    this._say(r, fair ? 'leafkinSqueal' : 'leafkinWhimper')
  }

  /** What the players hold (hands.js lures) that a leafkin minds: `mushrooms` `{ lure, who }` and `goods` `{ lure, cls, who }`, of player `only` alone when given. */
  _held(lures, only = null) {
    const mushrooms = [], goods = []
    for (const lure of lures) {
      const who = lure.by === null ? this.net.me : this.net.whoOf(lure.by)
      if ((only !== null && who !== only) || !this.players.some((p) => p.who === who)) continue
      if (lure.kind === 'mushroom') { if (this.hands !== null) mushrooms.push({ lure, who }); continue }
      const cls = this.fists === null ? null : leafkinSees(lure.kind)
      if (cls !== null) goods.push({ lure, cls, who })
    }
    return { mushrooms, goods }
  }

  /** Its mushroom out of her hand, of `mushrooms`, when it has come for one she holds over it: whether it has. */
  _fed(r, mushrooms) {
    const m = r.state === 'court' ? mushrooms.find((o) => o.who === this.net.me && this._under(r, o.lure)) : undefined
    if (m === undefined) return false
    if (!this.hands.eatLure(m.lure, 'leafkin')) throw new Error('Residents: her mushroom was offered from no hand of hers')
    mushrooms.splice(mushrooms.indexOf(m), 1)
    this.won.push(r.id)
    return true
  }

  /** On a client that does not decide: what of hers they take from her hand. */
  _give(dt, lures, trusts) {
    const { mushrooms, goods } = this._held(lures, this.net.me)
    for (const r of this.all) {
      r.wary = !trusts(r.id)
      if (r.guess !== null || r.her !== null || r.state === 'leave' || r.state === 'gone') continue
      if (r.wary && this._fed(r, mushrooms)) { this._ask(r, { gave: snap(this.net.seconds), act: -1, gift: null }, (a, bits) => (bits & FEAST) !== 0); continue }
      this._offered(r, goods, !r.wary, dt)
    }
  }

  /** The nearest of `players` to it, or null. */
  _nearest(r, players) {
    let best = null, d = Infinity
    for (const p of players) { const e = this._off(r, p); if (e < d) { d = e; best = p } }
    return best
  }

  _off(r, p) { return Math.hypot(r.x - p.x, r.y - p.y, r.z - p.z) }

  /** The players and what they hold, `trusts(id)` whether resident `id` trusts them (trust.js): who cowers from one, who comes to a mushroom, and who takes it. */
  _her(dt, lures, trusts) {
    const { mushrooms, goods } = this._held(lures)
    const holds = (p) => mushrooms.some((m) => m.who === p.who)
    const baits = this.players.filter((p) => holds(p) || goods.some((g) => g.who === p.who && tempts(g.cls)))
    const bare = this.players.filter((p) => !baits.includes(p))
    const armed = this.players.filter((p) => !holds(p) && goods.some((g) => g.who === p.who && g.cls === 'scary'))
    for (const r of this.all) {
      r.calm = Math.max(0, r.calm - dt)
      r.spooked = Math.max(0, r.spooked - dt)
      r.wary = !trusts(r.id)
      if (r.her !== null) {
        if (!this.players.some((p) => p.who === r.her.who)) this._let(r)
        continue
      }
      if (this._offered(r, goods, !r.wary, dt) || this._rapt(r)) continue
      const fearing = r.state === 'cower' || r.state === 'court'
      if (!r.wary) { if (fearing) this._choose(r, false); continue }
      if (this._fed(r, mushrooms)) { this._feed(r); continue }
      if (r.feast || r.state === 'leave' || r.state === 'gone') continue
      const fright = this._nearest(r, armed.filter((p) => p.level === r.level))
      if (r.spooked <= 0 && fright !== null && this._off(r, fright) < LEAFKIN_GIFTS.spookM && (fearing || this.free(r) || r.state === 'walk')) {
        this._mind(r, fright.who)
        this._halt(r, 'spook', 'look', 'idle')
        r.hold = LEAFKIN_GIFTS.lookS
        continue
      }
      const bait = r.level === 0 ? this._nearest(r, baits.filter((p) => p.level === 0)) : null
      const scarer = r.calm <= 0 ? this._nearest(r, bare) : null
      let want = null, by = null
      if (bait !== null && this._off(r, bait) < LURE_M) { want = 'court'; by = bait }
      else if (scarer !== null && this._off(r, scarer) < (r.state === 'cower' ? COWER_OFF_M : COWER_M)) { want = 'cower'; by = scarer }
      if (want === r.state) {
        // One already minded is minded on while they would do, so two as near do not turn it back and forth.
        const old = (want === 'court' ? baits : bare).find((p) => p.who === r.about)
        if (old === undefined || this._off(r, old) >= (want === 'court' ? LURE_M : COWER_OFF_M)) this._mind(r, by.who)
        if (want === 'court' && Math.hypot(r.planX - r.hx, r.planZ - r.hz) >= REPLAN_M && r.hLevel === 0) this._court(r, false)
        continue
      }
      if (want === null) {
        if (r.state === 'court') r.calm = CALM_S
        if (fearing) this._choose(r, false)
        continue
      }
      if (r.state === 'act' && r.phase === 'hold' && !r.feast) { r.hold = 0; r.left = 0; continue }
      if (!(fearing || r.state === 'walk' || (r.state === 'act' && (r.phase === 'stand' || r.phase === 'busy' || r.phase === 'talk')))) continue
      this._drop(r)
      this._mind(r, by.who)
      if (want === 'court') this._court(r, true)
      else { r.state = 'cower'; r.voice = 0; this._play(r, 'cower', this.durations.cower) }
    }
  }

  /** To her round the ring, to stand `stop` m short of her feet toward the nearest ring point no nearer her than that. */
  _toHer(r, stop) {
    const her = { x: r.hx, z: r.hz }
    let ring = null, off = Infinity
    for (const p of this.room.ringPts) {
      const d = Math.hypot(p.x - her.x, p.z - her.z)
      if (d >= stop && d < off) { ring = p; off = d }
    }
    if (ring === null) throw new Error(`Residents: house ${this.room.index}'s ring lies within ${stop} m of her`)
    const k = stop / off
    this._goTo(r, { kind: 'wander', x: her.x + (ring.x - her.x) * k, z: her.z + (ring.z - her.z) * k, lookX: her.x - ring.x, lookZ: her.z - ring.z, level: 0 }, false)
  }

  /** To her round the ring (_toHer, COURT_STOP_M); a squeal if `fresh`. */
  _court(r, fresh) {
    this._toHer(r, COURT_STOP_M)
    r.state = 'court'
    r.phase = 'go'
    r.planX = r.hx; r.planZ = r.hz
    if (fresh) this._say(r, 'leafkinSqueal')
  }

  /** Whether `lure` is held over its body or its fist: within OFFER_M across, and between its feet and OFFER_UP of its size (villagers.js _under). */
  _under(r, lure) {
    const g = this.group.position
    const x = lure.x - g.x, y = lure.y - g.y, z = lure.z - g.z
    if (y < r.y || y > r.y + r.size * OFFER_UP) return false
    if (Math.hypot(x - r.x, z - r.z) <= OFFER_M) return true
    return gripAt(r.puppet, _grip) && Math.hypot(x - _grip.x, z - _grip.z) <= OFFER_M
  }

  /** A call from its chest, on every client in the house. */
  _say(r, sound) {
    const i = CALLS.indexOf(sound)
    if (i < 0) throw new Error(`Residents: no call ${sound}`)
    r.say = i + 1
    r.dirty = true
    this._call(r, sound)
  }

  _call(r, sound) {
    const g = this.group.position
    this.calls.push({ sound, x: g.x + r.x, y: g.y + r.y + r.size * CHEST, z: g.z + r.z })
  }

  /** Whom she has fed since the last call, by trust id, drained: each trusts the players now (trust.js). */
  befriended(into) {
    for (const id of this.won) into.push(id)
    this.won.length = 0
    return into
  }

  /** Her feet in the world, her held things and her peers' (hands.js lures), `trusts(id)` whether resident `id` trusts the players; `tint(x, y, z, out)` a body's in the room's light (RoomLight.tint). */
  update(dt, tint, feet, lures, trusts) {
    const { net } = this
    this.tint = tint
    if (this.alone) net.alone(feet, feet.y, net.seconds + dt)
    this._crowd()
    const skipped = Math.abs(net.seconds - this.at - dt) > SKIP_S, turned = net.host !== this.hosting
    this.at = net.seconds
    this.hosting = net.host
    if (net.host) {
      if (turned) this._lead()
      else if (skipped) for (const r of this.all) this._tell(r)
      this._her(dt, lures, trusts)
    } else {
      for (const r of this.all) {
        const over = r.guess !== null && net.seconds >= r.guess.until
        if (over) r.guess = null
        if (over || ((turned || skipped) && r.guess === null)) this._resume(r)
      }
      this._give(dt, lures, trusts)
    }
    for (const r of this.all.slice()) {
      this._step(r, dt)
      if (!net.host) continue
      r.quiet += dt
      if (r.state === 'gone' || r.state === 'cower' || r.state === 'court' || r.state === 'her' || this._rapt(r) || r.phase === 'sleep' || r.phase === 'lie' || r.phase === 'rise') continue
      r.mutter -= r.phase === 'talk' ? dt * 3 : dt
      if (r.mutter > 0) continue
      const eating = r.feast && r.phase === 'hold'
      r.mutter = between(this.rand, eating ? SQUEAL_S : MUTTER_S)
      if (eating) this._say(r, 'leafkinSqueal')
      else this._chatter(r)
    }
  }

  /** The ones walking, in world metres, for their footfalls (ambience.js herds): one record each, rewritten per call. */
  bodies(into) {
    const g = this.group.position
    for (const r of this.all) {
      if (!this._afoot(r)) continue
      Object.assign(r.body, { x: g.x + r.x, y: g.y + r.y, z: g.z + r.z, speed: this.asset.gait[r.haste ? 'run' : 'walk'] * r.k * r.pace })
      into.push(r.body)
    }
    return into
  }

  /** Their mutters since the last call, each `{ sound, x, y, z }` in world metres, drained. */
  voices(into) {
    for (const v of this.calls) into.push(v)
    this.calls.length = 0
    return into
  }

  _afoot(r) { return r.route.length > 0 }

  /** `dt` along its route. */
  _walk(r, dt) {
    const p = r.route[0]
    const dx = p.x - r.x, dz = p.z - r.z, d = Math.hypot(dx, dz)
    const v = this.asset.gait[r.haste ? 'run' : 'walk'] * r.k * r.pace
    r.trip.age += dt
    if (d <= Math.max(NEAR_M, v * dt)) {
      r.x = p.x; r.z = p.z; r.y = p.y
      r.route.shift()
      return
    }
    const t = (v * dt) / d
    r.x += dx * t; r.z += dz * t; r.y += (p.y - r.y) * t
    this._turn(r, Math.atan2(dx, dz), dt)
  }

  /** At its route's end. */
  _arrive(r) {
    r.going = false
    r.haste = false
    if (r.state === 'leave') { r.puppet.show(-1, FADE_S); r.state = 'gone' }
    else if (r.state === 'spook') this._play(r, 'idle', Infinity)
    else if (r.state === 'court') { r.phase = 'wait'; r.voice = 0.5; this._play(r, 'idle', Infinity) }
    else if (r.state === 'her') { r.her.at = 0; this._play(r, 'wave', this.durations.wave) }
    else { r.heading = this._stand(r, r.spot).heading; this._begin(r, false) }
  }

  _turn(r, want, dt) {
    r.heading += Math.atan2(Math.sin(want - r.heading), Math.cos(want - r.heading)) * Math.min(1, TURN_RATE * dt)
  }

  /** `dt` of what it is doing; what comes next is the host's to say. */
  _step(r, dt) {
    const { host } = this.net
    if (host && r.state === 'spook' && (r.hold -= dt) <= 0) this._dare(r)
    if (r.going) {
      if (r.route.length > 0) this._walk(r, dt)
      if (r.route.length === 0) {
        if (host || r.state === 'leave') this._arrive(r)
        // Stood still till the host has it there too.
        else if (r.clip !== 'idle') { r.clip = 'idle'; r.from = -1; r.cue++ }
      }
    } else if (r.state === 'act') {
      r.hold -= dt
      r.left -= dt
      const o = this._partner(r)
      if (o !== null) this._face(r, o.x, o.z, dt)
      // Onto the seat or the bed and off again over the clip's own cuts, and up the bed while it lies back.
      const t = r.left === Infinity ? 1 : Math.max(0, Math.min(1, 1 - r.left / Math.max(1e-3, this._len(r))))
      if (r.phase === 'down') r.on = t
      else if (r.phase === 'up') r.on = 1 - t
      else if (r.phase === 'lie') r.slide = LIE_SLIDE * t
      else if (r.phase === 'rise') r.slide = LIE_SLIDE * (1 - t)
      if (host && r.left <= 0) this._next(r)
    } else if (r.state === 'gift' && host) {
      this._stepGift(r, dt)
    } else if (r.state === 'crowd') {
      const o = r.crowd
      if (host && (o.state !== 'gift' || o.phase !== 'show')) { r.crowd = null; this._choose(r, false) }
      else if (o !== null) this._face(r, o.x, o.z, dt)
      if (host && r.state === 'crowd') {
        if ((r.voice -= dt) <= 0) {
          r.voice = between(this.rand, FUSS_S)
          this._chatter(r)
          const c = TALKS[Math.floor(this.rand() * TALKS.length)]
          this._play(r, c, this.durations[c])
        }
        if ((r.left -= dt) <= 0) this._play(r, 'idle', Infinity)
      }
    } else if (r.state === 'spook' || r.state === 'gift') {
      this._face(r, r.hx, r.hz, dt)
    } else if (r.state === 'cower' || r.state === 'court') {
      // Facing whom it minds: a cower whimpering (it stands still, so never panting), a court beckoning, chattering half the time.
      this._face(r, r.hx, r.hz, dt)
      r.voice -= dt
      r.left -= dt
      if (host && r.state === 'cower') {
        if (r.voice <= 0) { r.voice = between(this.rand, COWER_WHIMPER_S); this._say(r, 'leafkinWhimper') }
        if (r.left <= 0) { const c = this.rand() < 0.25 ? 'recoil' : 'cower'; this._play(r, c, this.durations[c]) }
      } else if (host) {
        if (r.voice <= 0) {
          r.voice = between(this.rand, FUSS_S)
          if (this.rand() < 0.5) this._chatter(r)
          const b = BECKONS[Math.floor(this.rand() * BECKONS.length)]
          this._play(r, b, this.durations[b])
        }
        if (r.left <= 0) this._play(r, 'idle', Infinity)
      }
    } else if (r.state === 'her') {
      const g = this.group.position, to = r.her === null ? null : r.her.toward
      if (to === null) this._face(r, r.hx, r.hz, dt)
      else this._face(r, to.x - g.x, to.z - g.z, dt)
      if ((r.left -= dt) <= 0 && host) { r.her.toward = null; this._play(r, 'idle', Infinity) }
    } else if (r.state === 'gone') {
      r.puppet.step(dt)
      if (r.puppet.done) this._lose(r)
      return
    }
    this._draw(r, dt)
  }

  /** The whole length of the step playing, for its phase's ease. */
  _len(r) {
    if (r.phase === 'down') return SIT_CUT[0]
    if (r.phase === 'up') return this.durations.sit - SIT_CUT[1]
    if (r.phase === 'lie') return LIE_CUT[0]
    if (r.phase === 'rise') return this.durations.lie - LIE_CUT[1]
    return 1
  }

  _draw(r, dt) {
    const s = r.spot
    let x = r.x, y = r.y, z = r.z
    if (s && r.state === 'act' && (s.kind === 'seat' || s.kind === 'read' || s.kind === 'bed')) {
      y += r.on * (s.top - this.sitY * r.k - y)
      // Up the bed toward the pillow: backward from the way it faces.
      x -= Math.sin(r.heading) * r.slide
      z -= Math.cos(r.heading) * r.slide
    }
    const e = r.ease
    e.left = Math.max(0, e.left - dt)
    const k = e.left / CORRECT_S, heading = r.heading + e.heading * k
    x += e.x * k; y += e.y * k; z += e.z * k
    const p = r.puppet
    p.play(r.clip, r.cue, r.from)
    p.step(dt)
    _pos.set(x, y, z)
    // The leafkin mesh looks down its +X (villagers.js walks along (cos h, -sin h)); a heading here looks along (sin h, cos h).
    _quat.setFromAxisAngle(UP, heading - Math.PI / 2)
    _scl.setScalar(r.k)
    p.group.matrix.compose(_pos, _quat, _scl)
    p.group.matrixWorldNeedsUpdate = true
    const o = this.group.position
    r.pose.x = o.x + x; r.pose.y = o.y + y; r.pose.z = o.z + z
    if (p.baked) this.tint(r.pose.x, r.pose.y + r.size * CHEST, r.pose.z, p.tint)
    if (this.hands) this._carry(r)
    if (r.gift !== null) this._pose(r, dt)
  }

  /** A feast's mushroom in its fist, the one its villager carried in (villagers.js _carry), until it is eaten. */
  _carry(r) {
    if (!r.feast) {
      if (r.carrier !== null) { r.carrier.release(); r.carrier = null }
      return
    }
    if (r.carrier === null) {
      if (this.hands.carriers >= CARRIERS) return
      r.carrier = this.hands.carry(`resident:${r.id}`, r.size * CARRY_SPAN)
      r.carrier.add(this.mushrooms.record(hash32(this.seed, r.id, 0)), this.mushrooms)
    }
    if (!gripAt(r.puppet, _grip)) throw new Error('Residents: the leafkin has no right fist to hold its mushroom')
    _grip.add(this.group.position)
    r.carrier.grip(_grip.x, _grip.y, _grip.z, r.heading - Math.PI / 2)
  }

  dispose() {
    // The last one out ends what they were handed; with others still in, the house goes on without her.
    const last = this.net.host && this.players.length <= 1
    if (this.net.residents === this) this.net.residents = null
    for (const r of this.all) { if (last) this._part(r, 'gone'); r.carrier?.release(); r.puppet.release(); r.puppet.skeleton.dispose() }
    this.group.removeFromParent()
    for (const m of this.fades) m.dispose()
  }
}
