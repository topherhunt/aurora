// The Rumpus (design/48-cave-creatures.md): at most one a cave, a dog-sized parrot of a salamander that patrols its gems, follows whoever it meets, badly, and every few seconds picks a beat: a lecture, a lap of the walls, play, a squawk, now and then a snap. A tame fox it noses up to; a tame hare it chases, to play. A gem taken near it gets a glare, a second a headbutt and one grabbed back; a gem given, a gift fetched; a cut, a theatrical death, then a sulk overhead dropping pebbles. Stepped on the rock as chimeskinks.js steps its own, every TICK_S. The cave's host (cave-host.js) makes every choice that turns on a player, a gaze or a gem and sends its state; a peer steps it between anchors and tells the room of a cut or a gift itself, and the client whose player it strikes or robs takes the blow.

import THREE from '../../three-instance.js'
import { lazyLoad } from '../lazy-load.js'
import { mulberry32, mulberry32s } from '../../sim/mathx.js'
import { snap } from '../creature-net.js'
import { keyHash } from '../../sim/score.js'
import { CaveAnchors, CaveHost, FRESH_S, GUESS_S, LAG_MAX_S, RESEND_S, SNAP_M, caveKey, checkAnchor, easing, localPlayers, parseCaveKey } from '../cave-host.js'
import { rayRock } from '../caves/chalk.js'
import { columnAt } from '../caves/props.js'
import { GEMS, veinList } from '../caves/veins.js'
import { pastMouths } from '../caves/route.js'
import { WALK } from '../walk.js'
import { CRITTER_GLB, LOD_RUNGS, critterTier } from './critters.js'
import { loadSkinnedAsset, makePuppetMaterials, makeSettledMaterial } from './puppet.js'
import { redAt, reddened } from '../singe.js'
import { makePuppet } from './baked-puppet.js'
import { netsOf } from './stalkers.js'
import { seat, tangent, wet } from './cave-spiders.js'

export const RUMPUS = {
  sizeM: 1.1,
  // A cave's count, rolled evenly, each seated within a few metres of a vein and apartM from the rest; patrolling, it turns back past homeM.
  perCave: [2, 4],
  apartM: 25,
  homeM: 10,
  // Its walk and run per metre of its length: the shipped gait over its span (checked at load). It moves faster than either, the clip sped up to match.
  walkPerM: 0.1896,
  runPerM: 0.5283,
  walkMps: 0.35,
  runMps: 1.3,
  dashMps: 1.8,
  // A player in view within noticeM starts it; it gives one up past loseM.
  noticeM: 9,
  loseM: 25,
  // It keeps followM off its player's feet, running past followRunM; a beat every beatS.
  followM: [2.5, 4],
  followRunM: 7,
  beatS: [4, 8],
  // A head pointed within acos(gazeCos) of it, within gazeM, is a look; unlookS without one ends a freeze. A dip of nodDeg and back within nodS is a nod; a roll past tiltDeg held tiltS a tilt.
  gazeCos: 0.94,
  gazeM: 20,
  unlookS: 0.6,
  nodDeg: 10,
  nodS: 1,
  tiltDeg: 15,
  tiltS: 0.4,
  replyS: 3,
  // A lap at circleM for circleS, then up to climbS to reach the roof by her and hangS staring down; never nearer faceM to a player's eye.
  circleM: 3,
  circleS: 8,
  climbS: 8,
  hangS: 4,
  faceM: 1.5,
  playS: [5, 8],
  // A tame fox in view within noticeM it walks to noseM of and stares at for noseS; a tame hare it runs after for rompS, a hop or a play whenever within playM of it. Then neither again for petRestS.
  noseM: 1.5,
  noseS: [16, 20],
  playM: 1.2,
  rompS: [8, 12],
  petRestS: 20,
  // A gem in its player's hand within begM (more for a greedy one) draws it; within feedM of its head it is given, and a gift is fetched for fetchS.
  begM: 3,
  feedM: 0.4,
  fetchS: [4, 6],
  // A gem taken within gemM of it: the first a glare, a second within takenS the charge.
  gemM: 10,
  takenS: 90,
  strikeM: 0.9,
  lungeS: 2,
  headbuttHp: 5,
  snapHp: 4,
  backS: 1.5,
  fleeS: 6,
  // Cut, it lies dead until a player leans within leanM of it or deadS pass, bolts for boltS, and sulks overhead sulkS dropping a pebble every pebbleS.
  deadS: 20,
  leanM: 1.6,
  boltS: 3,
  sulkS: [20, 30],
  pebbleS: [3, 6],
  mutterS: [5, 9],
  pauseS: [3, 7],
  // Past this from every player it neither steps, speaks nor draws.
  awakeM: 45,
}
export const CLIPS = ['crest-fan', 'crest-flat', 'crest-up', 'death', 'freeze', 'grab', 'headbutt', 'hop', 'idle', 'lecture', 'nod', 'play', 'run', 'shriek', 'snap', 'squawk', 'stare', 'sulk', 'tilt', 'walk', 'wave']
const ONE_SHOT = new Set(['crest-fan', 'death', 'grab', 'headbutt', 'hop', 'lecture', 'nod', 'play', 'shriek', 'snap', 'squawk', 'tilt', 'wave'])
const MAX_DRAWN = 3
export const TICK_S = 0.1
// What it says through a clip, [seconds in, sound, gain, rate].
const CUES = {
  squawk: [[0.05, 'squawk', 1]],
  lecture: [[0.1, 'mutter', 0.9]],
  shriek: [[0.1, 'shriek', 1]],
  'crest-fan': [[0.2, 'shriek', 0.7, 1.15]],
  headbutt: [[0.1, 'shriek', 0.6, 1.1]],
  play: [[0.3, 'squawk', 0.6, 1.2]],
  wave: [[0.2, 'squawk', 0.5, 1.3]],
  death: [[0.05, 'death', 1]],
}
const SOUND = { squawk: 'rumpusSquawk', mutter: 'rumpusMutter', shriek: 'rumpusShriek', death: 'rumpusDeath' }
// The host's beats; 0 is following on, and a beat is never picked twice running.
export const BEATS = ['keep', 'lecture', 'circle', 'play', 'squawk', 'attack']
// What a gift fetched may be.
export const GIFTS = ['carrot', 'pebble', 'diamond']
// The states it runs in, at dashMps.
const DASH = new Set(['lunge', 'charge'])
// The states whose `target` is a point on the rock it makes for.
const TARGETED = new Set(['perch', 'climb', 'scale'])
// Its head along its own +X and off the rock, in metres per metre of its length.
const HEAD_U = 0.45
// A step's lift off the rock, its seating tolerance and slack, and the floor's least upward normal, as cave-spiders.js has them for a body this size.
const LIFT_M = 0.1
const SEAT_M = 0.02
const GONE_M = 0.35
const FLOOR_NY = 0.6
const STUCK_TURNS = 6

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l < 1e-9 ? null : [v[0] / l, v[1] / l, v[2] / l] }
const between = (rand, [lo, hi]) => lo + (hi - lo) * rand()
const unit = (v) => norm(v) ?? [0, 1, 0]
const clamp1 = (v) => Math.max(-1, Math.min(1, v))
// How many counter `a` (mod 16) is past `b`; 8 or more is behind it.
const ahead = (a, b) => (a - b) & 15
const past = (a, b) => { const d = ahead(a, b); return d > 0 && d < 8 }
const DEG = 180 / Math.PI

/** Where `plan` seats its Rumpuses: [{ x, y, z, nx, ny, nz }] on dry floor a few metres off a vein and past MOUTH_CLEAR_M in, cave-local. Deterministic from the seed. */
export function rumpusHomes(plan) {
  const R = RUMPUS, rand = mulberry32((plan.seed ^ 0x2b05) >>> 0)
  const want = R.perCave[0] + Math.floor(rand() * (R.perCave[1] - R.perCave[0] + 1))
  const { net } = netsOf(plan)
  const veins = veinList(plan)
  const out = [], at = [0, 0, 0], g = [0, 0, 0]
  for (let tries = 0; tries < 32 * want && veins.length > 0 && out.length < want; tries++) {
    const v = veins[Math.floor(rand() * veins.length)]
    const a = rand() * Math.PI * 2, r = 1 + rand() * 3
    const x = v.x + v.nx * 0.5 + Math.cos(a) * r, z = v.z + v.nz * 0.5 + Math.sin(a) * r
    const col = columnAt(plan.field, x, z, v.y + v.ny * 0.5)
    if (col === null || !seat(plan.field, x, col.floor + 0.05, z, at, g, SEAT_M)) continue
    if (-g[1] < FLOOR_NY || wet(plan, at) || out.some((o) => Math.hypot(o.x - at[0], o.y - at[1], o.z - at[2]) < R.apartM)) continue
    if (!pastMouths(plan, net, at[0], at[1], at[2])) continue
    out.push({ x: at[0], y: at[1], z: at[2], nx: -g[0], ny: -g[1], nz: -g[2] })
  }
  return out
}

class Rumpus {
  /** `seed` its cave's: its rolls are mulberry32s from that and its id, so a peer that lays or meets it rolls the same, its personality first. */
  constructor(id, x, y, z, n, seed) {
    const rand = mulberry32s((seed * 7919 + id) >>> 0)
    this.id = id
    this.rand = rand
    this.bold = rand()
    this.greed = rand()
    this.fond = rand()
    // How she (anyone) has treated it, -1 to 1: gifts up, cuts and gems taken down.
    this.regard = 0
    this.size = RUMPUS.sizeM
    this.home = [x, y, z]
    this.p = [x, y, z]
    this.prev = [x, y, z]
    this.n = n
    this.prevN = [...n]
    const a = rand() * Math.PI * 2
    this.h = tangent(n, [Math.cos(a), 0, Math.sin(a)], [1, 0, 0])
    this.face = [...this.h]
    this.state = 'patrol'
    this.until = 0
    this.clock = rand() * TICK_S
    this.turns = 0
    this.mps = RUMPUS.walkMps
    this.clip = 'walk'
    this.clipAt = 0
    this.cue = 0
    this.cues = null
    this.cued = 0
    // The player it is about (a CaveHost `who`), and the rock it makes for, cave-local.
    this.who = null
    this.target = null
    // Met someone yet; gems taken near it lately, and when last; its last beat (a BEATS index).
    this.met = false
    this.taken = 0
    this.takenAt = -Infinity
    this.petFree = 0
    this.lastBeat = 0
    // Counters, mod 16, that every client compares: blows struck (the last a snap or not), gems grabbed, cuts and gifts.
    this.blows = 0
    this.snapped = false
    this.grabs = 0
    this.hurts = 0
    this.gifts = 0
    // The host's: when its strike or grab lands, when its player last looked at it, its next pebble.
    this.blowAt = Infinity
    this.lookedAt = -Infinity
    this.pebbleIn = 0
    this.mutterIn = 0
    this.lod = LOD_RUNGS
    this.puppet = null
    this.body = { x, y, z, size: this.size, clip: 'walk', cycle: 1, speed: 0 }
    this.awake = false
    this.sentSig = null
    this.sentAt = -Infinity
    this.guessUntil = -Infinity
    this.err = [0, 0, 0]
    this.errAt = -Infinity
  }
}

const pack = (s) => s.taken | (s.lastBeat << 2) | (s.met ? 32 : 0) | (s.snapped ? 64 : 0) | (s.blows << 7) | (s.grabs << 11) | (s.hurts << 15) | (s.gifts << 19)

const _m = new THREE.Matrix4()
const _x = new THREE.Vector3()
const _y = new THREE.Vector3()
const _z = new THREE.Vector3()
const _p = [0, 0, 0]
const _q = [0, 0, 0]

// Throws unless the shipped extras' walk and run per metre are RUMPUS's, which a reship can move.
export function checkGait({ gait, span }) {
  for (const [name, want] of [['walk', RUMPUS.walkPerM], ['run', RUMPUS.runPerM]]) {
    if (!(Math.abs(gait[name] / span / want - 1) < 0.01)) throw new Error(`${CRITTER_GLB.rumpus}: its ${name} makes ${gait[name] / span} m/s per metre, RUMPUS says ${want}`)
  }
}

export class Rumpuses {
  /** `opts.draw` false keeps it a sim alone (the gate), with no asset ever loaded; `opts.cave` the shared CaveHost, or null to be the host alone. */
  constructor({ draw = true, cave = null } = {}) {
    this.own = cave === null
    this.cave = cave ?? new CaveHost()
    this.host = true
    this.players = []
    // The tame foxes and hares in her cave this frame, cave-local: { who, kind, x, y, z }, `who` the keyHash of its key, held in a Rumpus's `who` while it is after one.
    this.pets = []
    this.anchors = new CaveAnchors()
    // Every peer's [cuts, gifts] tally heard, by key; hers by key, and those she has not sent.
    this.tallies = new Map()
    this.mine = new Map()
    this.owedTally = new Set()
    // The host's read of each player's head, by `who`: { seen, eye, f, hist, tiltFrom, nodAt, tiltAt }.
    this.looks = new Map()
    this.batch = new THREE.Group()
    this.batch.name = 'v2-rumpuses'
    this.materials = []
    this.plain = makeSettledMaterial('rumpuses')
    this.materials.push(this.plain)
    this.puppetMats = []
    for (let i = 0; i < MAX_DRAWN; i++) {
      const mats = makePuppetMaterials('rumpuses', this.plain)
      this.puppetMats.push(mats)
      this.materials.push(mats.in, mats.out)
    }
    this.freePuppets = []
    this.asset = null
    this.durations = null
    this.loaded = false
    this.draw = draw
    if (draw) this.lazy = lazyLoad(() => this.load())
    this.plan = null
    this.list = []
    this.now = 0
    this.said = []
    this.dropped = []
    this.struck = []
    this.grabbed = []
    this.her = { x: 0, y: 0, z: 0, feet: 0 }
    this.rand = mulberry32(0x2b05)
  }

  async load() {
    const asset = await loadSkinnedAsset(CRITTER_GLB.rumpus, { clips: CLIPS, extras: 'rumpus' })
    checkGait(asset.extras)
    this.setAsset({ ...asset, ...asset.extras })
    return true
  }

  setAsset(asset) {
    this.asset = asset
    this.durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
    for (const name of CLIPS) if (!(this.durations[name] > 0)) throw new Error(`Rumpuses: the asset carries no ${name} clip`)
    for (const m of this.materials) { m.map = asset.map; m.needsUpdate = true }
    for (const mats of this.puppetMats) this.freePuppets.push(makePuppet(asset, mats, { oneShot: ONE_SHOT }))
    this.loaded = true
  }

  _len(clip) {
    if (this.durations === null) throw new Error('Rumpuses: no clip lengths yet -- load the asset, or set durations')
    const s = this.durations[clip]
    if (!(s > 0)) throw new Error(`Rumpuses: no length for clip ${clip}`)
    return s
  }

  /** The cave she is in: `room` a CaveRoom, or null. Its Rumpus laid afresh when the plan is new. */
  setCave(room) {
    if (room !== null && room.plan === this.plan) return
    for (const s of this.list) this._release(s)
    this.batch.removeFromParent()
    this.list = []
    this.said.length = 0
    this.dropped.length = 0
    this.struck.length = 0
    this.grabbed.length = 0
    this.looks.clear()
    this.plan = null
    if (room === null) return
    this.plan = room.plan
    this.oy = room.oy
    this.field = room.plan.field
    this.list = rumpusHomes(room.plan).map((h, i) => new Rumpus(i, h.x, h.y, h.z, [h.nx, h.ny, h.nz], room.plan.seed))
    room.group.add(this.batch)
    for (const a of this.anchors.of('rp', this.plan.seed, this.cave.seconds)) this._land(a, true)
    for (const a of this.anchors.of('rq', this.plan.seed, this.cave.seconds)) this._land(a, true)
  }

  /** Each with its world middle: [{ id, x, y, z, size, state }]. */
  alive() {
    return this.list.map((s) => ({ id: s.id, x: s.p[0] + s.n[0] * 0.25, y: s.p[1] + s.n[1] * 0.25 + this.oy, z: s.p[2] + s.n[2] * 0.25, size: s.size, state: s.state }))
  }

  /** Everything it said since the last call, for the ear (audio/ambience.js `voiced`). */
  voices(into) {
    for (const v of this.said) into.push(v)
    this.said.length = 0
    return into
  }

  /** Each awake one's body for its patter (audio/ambience.js `herds`). */
  bodies(into) {
    if (this.durations === null) return into
    for (const s of this.list) {
      if (!s.awake) continue
      const b = s.body, at = this._at(s, _p)
      b.x = at[0]; b.y = at[1] + this.oy; b.z = at[2]
      b.clip = s.clip
      b.speed = s.clip === 'walk' || s.clip === 'run' ? s.mps : 0
      b.cycle = this._len(s.clip) / this._rate(s)
      into.push(b)
    }
    return into
  }

  /** The things it let fall since the last call, the host's alone: [{ kind (GIFTS), x, y, z, vx, vy, vz }], world. */
  drainDrops() { return this.dropped.splice(0) }

  /** The blows it struck her since the last call: [{ hp, x, z }], world. */
  drainBlows() { return this.struck.splice(0) }

  /** The gems it grabbed off her since the last call: [{ x, y, z }], world. */
  drainGrabs() { return this.grabbed.splice(0) }

  /** Player `who`'s sword on `id`: it dies, theatrically. Off the host her own cut is a guess and a tally to the host. */
  hurt(id, who = this.cave.me) {
    const s = this.list.find((q) => q.id === id)
    if (s === undefined) throw new Error(`Rumpuses: no ${id}`)
    if (!this.host) {
      this._tally(id, 0)
      s.guessUntil = this.now + GUESS_S
    }
    s.hurts = (s.hurts + 1) & 15
    s.regard = Math.max(-1, s.regard - 0.5)
    s.who = who
    s.target = null
    s.state = 'dead'
    s.until = this.now + RUMPUS.deadS
    s.blowAt = Infinity
    this._go(s, 'death')
  }

  /** A gem taken from a vein at (x, y, z) world, heard by the host: each awake one within gemM glares at whoever is nearest it, or, the second time, charges. */
  gemTaken(x, y, z) {
    if (!this.host || this.plan === null) return
    const C = RUMPUS, ly = y - this.oy
    for (const s of this.list) {
      if (!s.awake || s.state === 'dead' || s.state === 'bolt' || s.state === 'scale' || s.state === 'sulk') continue
      if (Math.hypot(s.p[0] - x, s.p[1] - ly, s.p[2] - z) > C.gemM) continue
      let taker = null, bd = Infinity
      for (const p of this.players) {
        const d = Math.hypot(p.x - x, p.y - ly, p.z - z)
        if (d < bd) { bd = d; taker = p }
      }
      if (taker === null) continue
      s.who = taker.who
      s.met = true
      s.regard = Math.max(-1, s.regard - 0.25)
      s.taken = Math.min(2, s.taken + 1)
      s.takenAt = this.now
      s.target = null
      s.blowAt = Infinity
      if (s.taken === 1) { s.state = 'glare'; s.until = this.now + this._len('shriek') + this._len('stare'); this._go(s, 'shriek') }
      else { s.state = 'charge'; s.until = this.now + C.lungeS; this._go(s, 'run') }
    }
  }

  // -- the sim ----------------------------------------------------------------

  /** `dt` seconds on: `eye` her eye and `feet` the height of her feet, world metres; `lures` the room's hands' things (Hands.lures, hers with `by` null), `feed(lure)` hands one of hers over, returning its record or null; `gazes` each player's head, world: [{ by (netplay id, null hers), x, y, z, fx, fy, fz, ux, uy, uz }]. */
  /** `pets` the tame foxes and hares in caves, world: [{ key, kind, x, y, z }], y its feet. */
  update(dt, eye, feet, { lures, feed, gazes, pets }) {
    if (this.draw && !this.loaded) this.lazy.want()
    this.now += dt
    if (this.plan === null) return
    if (!(feet <= eye.y)) throw new Error(`Rumpuses.update: her feet must be under her eye, got feet ${feet} and eye ${eye.y}`)
    const her = this.her
    her.x = eye.x; her.y = eye.y - this.oy; her.z = eye.z; her.feet = feet - this.oy
    if (this.own) this.cave.alone(eye, feet, this.now)
    this.host = this.cave.host
    const players = localPlayers(this.cave, this.oy, this.players)
    this.lures = lures
    this.feed = feed
    this.pets.length = 0
    for (const p of pets) this.pets.push({ who: keyHash(p.key), kind: p.kind, x: p.x, y: p.y - this.oy, z: p.z })
    if (this.host) this._watch(gazes)
    const awake2 = RUMPUS.awakeM ** 2
    for (const s of this.list) {
      s.awake = players.some((p) => (s.p[0] - p.x) ** 2 + (s.p[1] - p.y) ** 2 + (s.p[2] - p.z) ** 2 <= awake2)
      if (!s.awake) continue
      s.clock += dt
      while (s.clock >= TICK_S) { s.clock -= TICK_S; this._step(s) }
      this._cue(s)
      if (s.state === 'sulk') {
        s.mutterIn -= dt
        if (s.mutterIn <= 0) { s.mutterIn = between(this.rand, RUMPUS.mutterS); this._sayAt(this._ear(s), 'mutter', 0.6, 0.75) }
      }
    }
    if (this.loaded) this._draw(dt)
  }

  /** The host's read of each head this frame: where it looks, and whether it just nodded or holds a tilt. */
  _watch(gazes) {
    const C = RUMPUS, now = this.now
    for (const g of gazes) {
      const who = g.by === null ? this.cave.me : this.cave.whoOf(g.by)
      let k = this.looks.get(who)
      if (k === undefined) this.looks.set(who, (k = { seen: now, eye: [0, 0, 0], f: [0, 0, -1], hist: [], tiltFrom: Infinity, nodAt: -Infinity, tiltAt: -Infinity }))
      k.seen = now
      k.eye[0] = g.x; k.eye[1] = g.y - this.oy; k.eye[2] = g.z
      k.f[0] = g.fx; k.f[1] = g.fy; k.f[2] = g.fz
      const pitch = Math.asin(clamp1(g.fy)) * DEG
      k.hist.push([now, pitch])
      while (k.hist.length > 0 && now - k.hist[0][0] > C.nodS) k.hist.shift()
      let low = Infinity
      for (const [, v] of k.hist) low = Math.min(low, v)
      if (k.hist[0][1] - low >= C.nodDeg && pitch - low >= C.nodDeg * 0.7) { k.nodAt = now; k.hist = [[now, pitch]] }
      // Her right, forward x up; its height is the roll.
      const roll = Math.asin(clamp1(g.fz * g.ux - g.fx * g.uz)) * DEG
      if (Math.abs(roll) < C.tiltDeg) k.tiltFrom = Infinity
      else if (k.tiltFrom === Infinity) k.tiltFrom = now
      else if (now - k.tiltFrom >= C.tiltS) k.tiltAt = now
    }
  }

  /** Whether player `who`'s head is turned to it. */
  _looking(s, who) {
    const k = this.looks.get(who)
    if (k === undefined || this.now - k.seen > 0.5) return false
    const v = [s.p[0] + s.n[0] * 0.25 - k.eye[0], s.p[1] + s.n[1] * 0.25 - k.eye[1], s.p[2] + s.n[2] * 0.25 - k.eye[2]]
    const d = Math.hypot(v[0], v[1], v[2])
    return d < RUMPUS.gazeM && dot(k.f, v) > RUMPUS.gazeCos * d
  }

  _player(who) {
    if (who === null) return null
    for (const p of this.players) if (p.who === who) return p
    return null
  }

  _pet(who) {
    if (who === null) return null
    for (const p of this.pets) if (p.who === who) return p
    return null
  }

  _owner(l) {
    return l.by === null ? this.cave.me : this.cave.whoOf(l.by)
  }

  /** How far `s` is from the surface of player `her`'s body (a capsule, WALK.radius). */
  _bodyDist(s, her) {
    const y = Math.min(her.y, Math.max(her.feet, s.p[1]))
    return Math.hypot(s.p[0] - her.x, s.p[1] - y, s.p[2] - her.z) - WALK.radius
  }

  _sees(s, her) {
    const ox = s.p[0] + s.n[0] * 0.3, oy = s.p[1] + s.n[1] * 0.3, oz = s.p[2] + s.n[2] * 0.3
    const dx = her.x - ox, dy = her.y - oy, dz = her.z - oz, d = Math.hypot(dx, dy, dz)
    return d < 1e-6 || !rayRock(this.field, ox, oy, oz, dx / d, dy / d, dz / d, d - 0.2, [0, 0, 0])
  }

  _head(s) {
    const r = HEAD_U * s.size
    return [s.p[0] + s.face[0] * r + s.n[0] * 0.2, s.p[1] + s.face[1] * r + s.n[1] * 0.2, s.p[2] + s.face[2] * r + s.n[2] * 0.2]
  }

  /** The gem in player `who`'s hand nearest its head within `reach`, or null. */
  _lure(s, who, reach) {
    let best = null, bd = reach
    const head = this._head(s)
    for (const l of this.lures) {
      if (!GEMS.includes(l.kind) || this._owner(l) !== who) continue
      const d = Math.hypot(l.x - head[0], l.y - this.oy - head[1], l.z - head[2])
      if (d < bd) { bd = d; best = l }
    }
    return best
  }

  _toward(s, x, y, z) {
    return tangent(s.n, [x - s.p[0], y - s.p[1], z - s.p[2]], s.h)
  }

  _away(s, x, y, z) {
    return tangent(s.n, [s.p[0] - x, s.p[1] - y, s.p[2] - z], s.h)
  }

  /** The host's choices for `s` this step: whom it notices, when it freezes, begs, takes up a beat, nods back and copies a tilt. */
  _decide(s) {
    const C = RUMPUS, now = this.now
    if (s.taken > 0 && now - s.takenAt > C.takenS) s.taken = 0
    if ((s.state === 'patrol' || s.state === 'rest' || s.state === 'follow') && now >= s.petFree) {
      let pet = null, bd = C.noticeM
      for (const p of this.pets) {
        const d = Math.hypot(p.x - s.p[0], p.y - s.p[1], p.z - s.p[2])
        if (d < bd && this._sees(s, { x: p.x, y: p.y + 0.3, z: p.z })) { bd = d; pet = p }
      }
      if (pet !== null) {
        s.who = pet.who
        s.state = pet.kind === 'hare' ? 'romp' : 'nose'
        s.until = now + between(this.rand, pet.kind === 'hare' ? C.rompS : C.noseS)
        this._go(s, pet.kind === 'hare' ? 'squawk' : 'tilt')
        return
      }
    }
    if (s.state === 'patrol' || s.state === 'rest') {
      let seen = null, bd = C.noticeM
      for (const p of this.players) {
        const d = this._bodyDist(s, p)
        if (d < bd && this._sees(s, p)) { bd = d; seen = p }
      }
      if (seen === null) return
      s.who = seen.who
      if (s.met) this._follow(s)
      else { s.state = 'greet'; s.until = now + this._len('squawk'); this._go(s, 'squawk') }
      return
    }
    const her = this._player(s.who)
    if (s.state === 'follow') {
      if (her === null || this._bodyDist(s, her) > C.loseM) { this._patrol(s); return }
      if (this._looking(s, s.who)) { s.state = 'freeze'; s.lookedAt = now; this._go(s, 'freeze'); return }
      if (this._lure(s, s.who, C.begM * (0.5 + s.greed)) !== null) { s.state = 'beg'; this._go(s, 'crest-up'); return }
      if (now >= s.until) this._beat(s)
      return
    }
    if (s.state === 'freeze') {
      if (this._looking(s, s.who)) s.lookedAt = now
      else if (now - s.lookedAt >= C.unlookS) this._follow(s)
      return
    }
    const look = this.looks.get(s.who)
    if (look === undefined) return
    if (s.state === 'reply' && look.nodAt > s.clipAt) { s.state = 'nodback'; s.until = now + this._len('nod'); this._go(s, 'nod'); return }
    if (s.state === 'play' && look.tiltAt > s.clipAt && s.clip !== 'tilt') this._go(s, 'tilt')
  }

  /** The host picks a beat by its personality and her treatment of it, never the last one again. */
  _beat(s) {
    const C = RUMPUS, now = this.now, good = Math.max(0, s.regard), bad = Math.max(0, -s.regard)
    const weights = [2, 1 + s.fond, 0.5 + s.bold, 0.5 + s.fond + good, 1, 0.1 * s.bold + 0.3 * bad]
    if (s.lastBeat > 0) weights[s.lastBeat] = 0
    let pick = this.rand() * weights.reduce((a, b) => a + b), beat = 0
    while (pick >= weights[beat]) pick -= weights[beat++]
    if (beat === 0) { s.until = now + between(this.rand, C.beatS); return }
    s.lastBeat = beat
    switch (BEATS[beat]) {
      case 'lecture':
        s.state = 'lecture'; s.until = now + this._len('lecture'); this._go(s, 'lecture'); return
      case 'circle':
        s.state = 'circle'; s.until = now + C.circleS; this._go(s, 'run'); return
      case 'play':
        s.state = 'play'; s.until = now + between(this.rand, C.playS); this._go(s, 'play'); return
      case 'squawk':
        s.state = 'squawk'; s.until = now + this._len('squawk'); this._go(s, 'squawk'); return
      case 'attack':
        s.state = 'tell'; s.until = now + this._len('crest-fan'); this._go(s, 'crest-fan'); return
      default:
        throw new Error(`Rumpuses: no beat ${beat}`)
    }
  }

  /** One step. Off the host it never turns to a player, a gaze or a gem, strikes or grabs: it holds where a host's choice is due until the host's anchor comes. */
  _step(s) {
    s.prev = [...s.p]
    s.prevN = [...s.n]
    const C = RUMPUS, now = this.now, host = this.host
    if (host) this._decide(s)
    const her = this._player(s.who)
    const herFeet = her === null ? null : [her.x, Math.min(her.y, Math.max(her.feet, s.p[1])), her.z]
    switch (s.state) {
      case 'patrol':
        this._wander(s)
        return
      case 'rest':
        if (now >= s.until) this._patrol(s)
        return
      case 'dead':
        if (host && (now >= s.until || this.players.some((p) => Math.hypot(p.x - s.p[0], p.y - s.p[1], p.z - s.p[2]) < C.leanM))) {
          s.state = 'bolt'; s.until = now + C.boltS; this._go(s, 'run')
        }
        return
      case 'sulk':
        if (host) {
          s.pebbleIn -= TICK_S
          if (s.pebbleIn <= 0) { s.pebbleIn = between(this.rand, C.pebbleS); this._drop(s, 'pebble', [0, 0, 0]) }
        }
        if (now >= s.until) { s.who = null; this._patrol(s) }
        return
      case 'perch':
      case 'climb':
      case 'scale': {
        const t = s.target
        if (now >= s.until || Math.hypot(t[0] - s.p[0], t[1] - s.p[1], t[2] - s.p[2]) < 0.6) { this._arrive(s); return }
        s.h = this._toward(s, t[0], t[1], t[2])
        s.face = s.h
        this._move(s, s.mps * TICK_S)
        return
      }
      case 'bolt':
        if (herFeet !== null) s.h = this._away(s, ...herFeet)
        s.face = s.h
        this._move(s, s.mps * TICK_S)
        if (now >= s.until) this._scale(s)
        return
      case 'drop':
      case 'nodback':
        if (now >= s.until) this._follow(s)
        return
      case 'nose':
      case 'romp': {
        const pet = this._pet(s.who)
        if (pet === null || now >= s.until) {
          if (host) { s.who = null; s.petFree = now + C.petRestS; this._patrol(s) }
          return
        }
        s.face = this._toward(s, pet.x, pet.y, pet.z)
        if (ONE_SHOT.has(s.clip) && now - s.clipAt < this._len(s.clip)) return
        const nose = s.state === 'nose'
        if (Math.hypot(pet.x - s.p[0], pet.y - s.p[1], pet.z - s.p[2]) <= (nose ? C.noseM : C.playM)) {
          if (s.clip === 'walk' || s.clip === 'run' || ONE_SHOT.has(s.clip)) this._go(s, nose ? (s.rand() < 0.5 ? 'tilt' : 'stare') : (s.rand() < 0.6 ? 'play' : 'hop'))
          return
        }
        s.h = s.face
        this._go(s, nose ? 'walk' : 'run')
        this._move(s, s.mps * TICK_S)
        return
      }
      default:
    }
    // Every state below is about its player.
    if (herFeet === null) {
      if (host) this._patrol(s)
      return
    }
    switch (s.state) {
      case 'greet':
      case 'stare':
      case 'hang':
      case 'lecture':
      case 'reply':
      case 'squawk':
      case 'tell':
      case 'glare':
        s.face = this._toward(s, ...herFeet)
        if (s.state === 'hang') this._keepOff(s, her)
        if (s.state === 'glare' && s.clip === 'shriek' && now - s.clipAt >= this._len('shriek')) this._go(s, 'stare')
        if (now < s.until) return
        if (s.state === 'greet') { if (host) this._perch(s, her) }
        else if (s.state === 'lecture') { s.state = 'reply'; s.until = now + C.replyS; this._go(s, 'idle') }
        else if (s.state === 'tell') { s.state = 'lunge'; s.until = now + C.lungeS; this._go(s, 'run') }
        else { if (s.state === 'stare') s.met = true; this._follow(s) }
        return
      case 'follow':
        this._following(s, herFeet)
        return
      case 'freeze':
        s.h = this._away(s, ...herFeet)
        s.face = s.h
        return
      case 'beg': {
        const lure = this._lure(s, s.who, C.begM * 1.5)
        if (lure === null) { if (host) this._follow(s); return }
        s.face = this._toward(s, lure.x, lure.y - this.oy, lure.z)
        const head = this._head(s), off = Math.hypot(lure.x - head[0], lure.y - this.oy - head[1], lure.z - head[2])
        if (off > C.feedM * 0.8 && this._bodyDist(s, her) > 0.3) { s.h = s.face; this._go(s, 'walk'); this._move(s, s.mps * TICK_S) }
        else this._go(s, 'crest-up')
        // Her own gem alone she can hand over; a peer's is given on the peer's client.
        if (lure.by !== null || off > C.feedM) return
        const rec = this.feed(lure)
        if (rec === null) return
        s.who = this.cave.me
        if (!host) {
          this._tally(s.id, 1)
          s.guessUntil = now + GUESS_S
        }
        this._gift(s)
        return
      }
      case 'circle': {
        if (now >= s.until) { if (host) this._climb(s, her); return }
        const r = [s.p[0] - herFeet[0], 0, s.p[2] - herFeet[2]], d = Math.hypot(r[0], r[2]) || 1
        const k = (C.circleM - d) / d
        s.h = tangent(s.n, [-r[2] / d + r[0] * k, 0, r[0] / d + r[2] * k], s.h)
        s.face = s.h
        this._move(s, s.mps * TICK_S)
        this._keepOff(s, her)
        return
      }
      case 'play':
        s.face = this._toward(s, ...herFeet)
        if (now >= s.until) { this._follow(s); return }
        if (now - s.clipAt >= this._len(s.clip)) this._go(s, s.rand() < 0.6 ? 'play' : 'wave')
        return
      case 'lunge':
      case 'charge':
        s.h = this._toward(s, ...herFeet)
        s.face = s.h
        if (host && (this._bodyDist(s, her) <= C.strikeM || now >= s.until)) { this._strike(s, s.state === 'lunge' ? 'snap' : 'headbutt'); return }
        if (this._bodyDist(s, her) > C.strikeM) this._move(s, s.mps * TICK_S)
        return
      case 'snap':
      case 'headbutt':
      case 'grab':
        s.face = this._toward(s, ...herFeet)
        if (host && now >= s.blowAt) this._strikeHome(s)
        if (now < s.until) return
        if (s.state === 'headbutt') { s.state = 'grab'; s.until = now + this._len('grab'); s.blowAt = now + this._len('grab') * 0.5; this._go(s, 'grab') }
        else if (s.state === 'grab') { s.state = 'flee'; s.until = now + C.fleeS; this._go(s, 'run') }
        else { s.state = 'back'; s.until = now + C.backS; this._go(s, 'run') }
        return
      case 'back':
      case 'flee':
      case 'fetch':
        s.h = this._away(s, ...herFeet)
        s.face = s.h
        this._move(s, s.mps * TICK_S)
        if (now < s.until) return
        if (s.state === 'back') this._follow(s)
        else if (s.state === 'flee') { s.taken = 0; this._patrol(s) }
        else { s.state = 'return'; s.until = now + C.climbS; this._go(s, 'run') }
        return
      case 'return':
        s.h = this._toward(s, ...herFeet)
        s.face = s.h
        if (host && (this._bodyDist(s, her) <= C.followM[0] - 0.7 || now >= s.until)) {
          s.state = 'drop'; s.until = now + this._len('squawk'); this._go(s, 'squawk')
          this._drop(s, GIFTS[Math.floor(this.rand() * GIFTS.length)], [s.face[0] * 1.2, 1.5, s.face[2] * 1.2])
          return
        }
        this._move(s, s.mps * TICK_S)
        return
      default:
        throw new Error(`Rumpuses: no state ${s.state}`)
    }
  }

  /** A gem given: it trusts the giver more and runs off to fetch something back. */
  _gift(s) {
    s.gifts = (s.gifts + 1) & 15
    s.regard = Math.min(1, s.regard + 0.3)
    s.met = true
    s.state = 'fetch'
    s.until = this.now + between(s.rand, RUMPUS.fetchS)
    this._go(s, 'run')
  }

  /** The host's strike of `kind` ('snap' or 'headbutt'), landing a third of the way into the clip. */
  _strike(s, kind) {
    s.state = kind
    s.until = this.now + this._len(kind)
    s.blowAt = this.now + this._len(kind) * 0.35
    this._go(s, kind)
  }

  /** The host's blow or grab landing on its player: counted for the room, and hers taken now. */
  _strikeHome(s) {
    s.blowAt = Infinity
    const at = this._head(s), mine = s.who === this.cave.me
    if (s.state === 'grab') {
      s.grabs = (s.grabs + 1) & 15
      s.taken = 0
      if (mine) this.grabbed.push({ x: at[0], y: at[1] + this.oy, z: at[2] })
      return
    }
    s.blows = (s.blows + 1) & 15
    s.snapped = s.state === 'snap'
    if (mine) this.struck.push({ hp: s.snapped ? RUMPUS.snapHp : RUMPUS.headbuttHp, x: s.p[0], z: s.p[2] })
  }

  /** The host's leap onto the wall nearest it on her side, to stare from. */
  _perch(s, her) {
    const ox = s.p[0] + s.n[0] * 0.5, oy = s.p[1] + s.n[1] * 0.5, oz = s.p[2] + s.n[2] * 0.5
    const out = [0, 0, 0], g = [0, 0, 0]
    let best = null, bd = 5
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a)
      if (!rayRock(this.field, ox, oy, oz, dx, 0, dz, bd, out)) continue
      const d = Math.hypot(out[0] - ox, out[2] - oz)
      if (d >= bd || !seat(this.field, out[0] - dx * 0.05, out[1] + 0.3, out[2] - dz * 0.05, out, g, SEAT_M) || Math.abs(g[1]) > 0.5) continue
      if (Math.hypot(out[0] - her.x, out[1] - her.y, out[2] - her.z) < RUMPUS.faceM) continue
      bd = d
      best = [out[0], out[1], out[2]]
    }
    if (best === null) { s.state = 'stare'; s.until = this.now + this._len('stare'); this._go(s, 'stare'); return }
    s.state = 'perch'
    s.target = best
    s.until = this.now + 3
    this._go(s, 'hop')
  }

  /** After a lap, the host sends it up to the roof a little before her, faceM at least from her eye. */
  _climb(s, her) {
    const k = this.looks.get(s.who)
    const f = k === undefined ? [s.p[0] - her.x, 0, s.p[2] - her.z] : [k.f[0], 0, k.f[2]]
    const l = Math.hypot(f[0], f[2]) || 1
    const x = her.x + (f[0] / l) * 2, z = her.z + (f[2] / l) * 2
    const col = columnAt(this.field, x, z, her.y)
    const y = col === null ? her.y + 1 : Math.max(col.roof, her.y + 0.5)
    s.state = 'climb'
    s.target = [x, y, z]
    s.until = this.now + RUMPUS.climbS
    this._go(s, 'run')
  }

  /** Bolted, it heads for the roof a little on to sulk. */
  _scale(s) {
    const x = s.p[0] + s.h[0] * 3, z = s.p[2] + s.h[2] * 3
    const col = columnAt(this.field, x, z, s.p[1] + s.n[1] * 0.5)
    s.state = 'scale'
    s.target = [x, col === null ? s.p[1] + 3 : col.roof, z]
    s.until = this.now + RUMPUS.climbS
    this._go(s, 'run')
  }

  _arrive(s) {
    const was = s.state
    s.target = null
    if (was === 'perch') { s.state = 'stare'; s.until = this.now + this._len('stare'); this._go(s, 'stare') }
    else if (was === 'climb') { s.state = 'hang'; s.until = this.now + RUMPUS.hangS; this._go(s, 'stare') }
    else { s.state = 'sulk'; s.until = this.now + between(s.rand, RUMPUS.sulkS); s.pebbleIn = 1; this._go(s, 'sulk') }
  }

  /** Back off along the rock from a player's eye nearer than faceM. */
  _keepOff(s, her) {
    if (Math.hypot(s.p[0] - her.x, s.p[1] - her.y, s.p[2] - her.z) >= RUMPUS.faceM) return
    s.h = this._away(s, her.x, her.y, her.z)
    this._move(s, RUMPUS.runMps * TICK_S)
  }

  _patrol(s) {
    s.state = 'patrol'
    s.target = null
    this._go(s, 'walk')
  }

  _follow(s) {
    s.state = 'follow'
    s.target = null
    s.until = this.now + between(this.rand, RUMPUS.beatS)
    this._go(s, 'idle')
  }

  _following(s, herFeet) {
    const C = RUMPUS
    const d = Math.hypot(herFeet[0] - s.p[0], herFeet[1] - s.p[1], herFeet[2] - s.p[2])
    s.face = this._toward(s, ...herFeet)
    if (d <= C.followM[1] && (d <= C.followM[0] || s.mps === 0)) { this._go(s, 'idle'); return }
    s.h = s.face
    this._go(s, d > C.followRunM ? 'run' : 'walk')
    this._move(s, s.mps * TICK_S)
  }

  /** About its gems: a drift of the heading, back toward home past homeM, now and then a rest. */
  _wander(s) {
    if (s.rand() < 0.015) {
      const pick = s.rand()
      s.state = 'rest'
      s.until = this.now + between(s.rand, RUMPUS.pauseS)
      this._go(s, pick < 0.5 ? 'idle' : pick < 0.8 ? 'crest-up' : 'crest-flat')
      return
    }
    const home = s.home
    if (Math.hypot(home[0] - s.p[0], home[1] - s.p[1], home[2] - s.p[2]) > RUMPUS.homeM) s.h = this._toward(s, ...home)
    else {
      const turn = (s.rand() - 0.5) * 0.5, c = Math.cos(turn), sn = Math.sin(turn)
      const side = [s.n[1] * s.h[2] - s.n[2] * s.h[1], s.n[2] * s.h[0] - s.n[0] * s.h[2], s.n[0] * s.h[1] - s.n[1] * s.h[0]]
      s.h = tangent(s.n, [s.h[0] * c + side[0] * sn, s.h[1] * c + side[1] * sn, s.h[2] * c + side[2] * sn], s.h)
    }
    s.face = s.h
    this._go(s, 'walk')
    this._move(s, s.mps * TICK_S)
  }

  /** One step of `dist` along the heading, re-seated on the rock, as chimeskinks.js _move: floors, walls and roofs, never water; STUCK_TURNS failed steps in a row rest a patroller. */
  _move(s, dist) {
    const f = this.field, out = [0, 0, 0], g = [0, 0, 0]
    for (let attempt = 0; attempt < 5; attempt++) {
      const cx = s.p[0] + s.h[0] * dist + s.n[0] * LIFT_M, cy = s.p[1] + s.h[1] * dist + s.n[1] * LIFT_M, cz = s.p[2] + s.h[2] * dist + s.n[2] * LIFT_M
      if (seat(f, cx, cy, cz, out, g, SEAT_M)) {
        const nn = [-g[0], -g[1], -g[2]]
        const gone = Math.hypot(out[0] - s.p[0], out[1] - s.p[1], out[2] - s.p[2])
        if (dot(nn, s.n) > -0.3 && gone > dist * 0.3 && gone < dist + GONE_M && !wet(this.plan, out)) {
          s.p = [out[0], out[1], out[2]]
          s.n = nn
          s.h = tangent(nn, s.h, s.face)
          s.face = s.state === 'follow' ? tangent(nn, s.face, s.h) : s.h
          s.turns = 0
          return
        }
      }
      const a = (s.rand() < 0.5 ? 1 : -1) * (1.2 + s.rand() * 1.5), c = Math.cos(a), sn = Math.sin(a)
      const side = [s.n[1] * s.h[2] - s.n[2] * s.h[1], s.n[2] * s.h[0] - s.n[0] * s.h[2], s.n[0] * s.h[1] - s.n[1] * s.h[0]]
      s.h = tangent(s.n, [s.h[0] * c + side[0] * sn, s.h[1] * c + side[1] * sn, s.h[2] * c + side[2] * sn], s.h)
      s.face = s.h
    }
    if (++s.turns >= STUCK_TURNS && s.state === 'patrol') { s.turns = 0; s.state = 'rest'; s.until = this.now + between(s.rand, RUMPUS.pauseS); this._go(s, 'idle') }
  }

  /** The host's drop of a `kind` from its head, thrown at `v`. */
  _drop(s, kind, v) {
    if (!this.host) return
    const at = this._head(s)
    this.dropped.push({ kind, x: at[0], y: at[1] + this.oy, z: at[2], vx: v[0], vy: v[1], vz: v[2] })
  }

  // -- its voice --------------------------------------------------------------

  /** `clip` with its cues and the pace that goes with it: walk at walkMps, run at runMps or, in a dash, dashMps; still otherwise. A loop already playing is left be. */
  _go(s, clip) {
    s.mps = clip === 'walk' ? RUMPUS.walkMps : clip === 'run' ? (DASH.has(s.state) ? RUMPUS.dashMps : RUMPUS.runMps) : 0
    if (s.clip === clip && !ONE_SHOT.has(clip)) return
    s.clip = clip
    s.clipAt = this.now
    s.cue++
    s.cues = CUES[clip] ?? null
    s.cued = 0
  }

  _cue(s) {
    if (s.cues === null) return
    while (s.cued < s.cues.length && this.now - s.clipAt >= s.cues[s.cued][0]) {
      const [, sound, gain, rate = 1] = s.cues[s.cued++]
      this._sayAt(this._ear(s), sound, gain, rate)
    }
  }

  /** Where `s` is drawn, cave-local, between its last step and its next, less what is left of its last correction. */
  _at(s, out) {
    const a = Math.min(1, s.clock / TICK_S), e = easing(s.errAt, this.now)
    for (let i = 0; i < 3; i++) out[i] = s.prev[i] + (s.p[i] - s.prev[i]) * a + s.err[i] * e
    return out
  }

  _ear(s) {
    const at = this._at(s, [0, 0, 0])
    return { x: at[0], y: at[1] + this.oy + 0.3, z: at[2] }
  }

  _sayAt(at, sound, gain, rate) {
    this.said.push({ sound: SOUND[sound], rule: 'rumpusVoice', rate, gain, x: at.x, y: at.y, z: at.z })
  }

  // -- the room ---------------------------------------------------------------

  /** Her cut (`which` 0) or gift (1) to `id`, counted for the host. */
  _tally(id, which) {
    const key = caveKey('rq', this.plan.seed, id, this.cave.me)
    let t = this.mine.get(key)
    if (t === undefined) this.mine.set(key, (t = [0, 0]))
    t[which]++
    this.owedTally.add(key)
  }

  /** For CreatureNet: her tallies, and as the host each awake one's anchor when a peer would see it differ, and every RESEND_S. */
  pending(into) {
    if (this.plan === null) return
    const seconds = this.cave.seconds
    for (const key of this.owedTally) {
      const t = this.mine.get(key)
      const a = checkAnchor([key, seconds, 0, 0, 0, 0, 0, 'cut', null, t[0], t[1]], 'Rumpuses')
      this.anchors.put(a)
      into.push(a)
    }
    this.owedTally.clear()
    if (!this.host) return
    for (const s of this.list) {
      if (!s.awake) continue
      const sig = `${s.state} ${s.clip} ${s.clipAt} ${s.who} ${pack(s)} ${s.target}`
      if (sig === s.sentSig && seconds - s.sentAt < RESEND_S) continue
      s.sentSig = sig
      s.sentAt = seconds
      const a = this._anchor(s, seconds)
      this.anchors.put(a)
      into.push(a)
    }
  }

  _anchor(s, seconds) {
    const t = s.target ?? [0, 0, 0]
    return checkAnchor([
      caveKey('rp', this.plan.seed, s.id), seconds, snap(s.p[0]), snap(s.p[1]), snap(s.p[2]), snap(this.now - s.clipAt), CLIPS.indexOf(s.clip), s.state, null,
      s.rand.s, snap(s.clock), snap(s.until - this.now), snap(s.n[0]), snap(s.n[1]), snap(s.n[2]), snap(s.h[0]), snap(s.h[1]), snap(s.h[2]),
      pack(s), s.who ?? -1, snap(t[0]), snap(t[1]), snap(t[2]), snap(s.regard),
    ], 'Rumpuses')
  }

  /** For CreatureNet: a peer's anchor or tally, kept for when she enters its cave and landed now if she is in it. */
  apply(a) {
    this.anchors.put(a)
    if (this.plan !== null) this._land(a, false)
  }

  /** Anchor `a` on its Rumpus, or a tally counted; `replay` one kept from before she came in. Only the host acts on a tally, and only a fresh one; a host's own sim is the truth, so it takes a live anchor only for one it has not met. A blow or grab the anchor counts past what she knew lands on her when she is its player. */
  _land(a, replay) {
    const [seed, id, who] = parseCaveKey(a[0])
    if (seed !== this.plan.seed.toString(36)) return
    const age = Math.max(0, this.cave.seconds - a[1])
    let s = this.list.find((q) => q.id === id)
    if (who !== null) {
      const was = this.tallies.get(a[0]) ?? [0, 0]
      this.tallies.set(a[0], [a[9], a[10]])
      if (!this.host || replay || age > FRESH_S || s === undefined) return
      if (a[9] > was[0]) this.hurt(id, who)
      for (let n = was[1]; n < a[10]; n++) { s.who = who; this._gift(s) }
      return
    }
    const born = s === undefined
    if (born) this.list.push((s = new Rumpus(id, a[2], a[3], a[4], [a[12], a[13], a[14]], this.plan.seed)))
    else if (this.host && !replay) return
    const k = a[18], hurts = (k >> 15) & 15, gifts = (k >> 19) & 15
    if (this.now < s.guessUntil && (past(s.hurts, hurts) || past(s.gifts, gifts))) return
    const fresh = !replay && age <= FRESH_S
    const blows = (k >> 7) & 15, grabs = (k >> 11) & 15
    if (fresh && !born && a[19] === this.cave.me) {
      const hp = k & 64 ? RUMPUS.snapHp : RUMPUS.headbuttHp
      for (let n = ahead(blows, s.blows); n > 0 && n < 8; n--) this.struck.push({ hp, x: a[2], z: a[4] })
      for (let n = ahead(grabs, s.grabs); n > 0 && n < 8; n--) this.grabbed.push({ x: a[2], y: a[3] + this.oy, z: a[4] })
    }
    this._at(s, _q)
    s.p = [a[2], a[3], a[4]]
    s.prev = [...s.p]
    s.n = unit([a[12], a[13], a[14]])
    s.prevN = [...s.n]
    s.h = tangent(s.n, [a[15], a[16], a[17]], s.h)
    s.face = s.h
    s.state = a[7]
    s.rand.s = a[9]
    s.clock = a[10] + Math.min(age, LAG_MAX_S)
    s.until = this.now + a[11] - age
    s.taken = k & 3
    s.lastBeat = (k >> 2) & 7
    s.met = (k & 32) !== 0
    s.snapped = (k & 64) !== 0
    s.blows = blows; s.grabs = grabs; s.hurts = hurts; s.gifts = gifts
    s.who = a[19] === -1 ? null : a[19]
    s.target = TARGETED.has(s.state) ? [a[20], a[21], a[22]] : null
    s.regard = a[23]
    s.blowAt = Infinity
    const clip = CLIPS[a[6]], clipAt = this.now - a[5]
    if (clip !== s.clip || Math.abs(clipAt - s.clipAt) > 0.25) {
      s.clip = clip
      s.clipAt = clipAt
      s.cue++
      s.cues = fresh ? CUES[clip] ?? null : null
      s.cued = 0
      // A cue the anchor came in too late for is not said.
      while (s.cues !== null && s.cued < s.cues.length && this.now - s.clipAt > s.cues[s.cued][0] + 0.3) s.cued++
    }
    s.mps = clip === 'walk' ? RUMPUS.walkMps : clip === 'run' ? (DASH.has(s.state) ? RUMPUS.dashMps : RUMPUS.runMps) : 0
    s.errAt = -Infinity
    if (born || replay) return
    this._at(s, _p)
    for (let i = 0; i < 3; i++) s.err[i] = _q[i] - _p[i]
    if (Math.hypot(...s.err) < SNAP_M) s.errAt = this.now
  }

  // -- the draw ---------------------------------------------------------------

  _release(s) {
    const p = s.puppet
    if (p === null) return
    p.release()
    this.batch.remove(p.group)
    this.freePuppets.push(p)
    s.puppet = null
  }

  _rate(s) {
    if (s.clip === 'walk') return s.mps > 0 ? s.mps / (RUMPUS.walkPerM * s.size) : 1
    if (s.clip === 'run') return s.mps > 0 ? s.mps / (RUMPUS.runPerM * s.size) : 1
    return 1
  }

  _draw(dt) {
    const her = this.her, near = []
    for (const s of this.list) {
      const dist = Math.hypot(s.p[0] - her.x, s.p[1] - her.y, s.p[2] - her.z)
      s.lod = dist > RUMPUS.awakeM ? LOD_RUNGS : critterTier(s.size, dist, s.lod)
      if (s.lod < LOD_RUNGS) near.push([dist, s])
      else if (s.puppet !== null) this._release(s)
    }
    near.sort((a, b) => a[0] - b[0])
    for (let i = MAX_DRAWN; i < near.length; i++) this._release(near[i][1])
    for (let i = 0; i < Math.min(MAX_DRAWN, near.length); i++) {
      const s = near[i][1]
      if (s.puppet === null && this.freePuppets.length === 0) continue
      const fresh = s.puppet === null
      if (fresh) {
        s.puppet = this.freePuppets.pop()
        this.batch.add(s.puppet.group)
      }
      const p = s.puppet, rate = this._rate(s)
      p.show(s.lod)
      if (p.baked) reddened(p.tint.setRGB(1, 1, 1), s.clip === 'death' ? redAt(s.clipAt, this.now) : 0)
      p.play(s.clip, s.cue, fresh ? (this.now - s.clipAt) * rate : -1)
      p.mixer.timeScale = rate
      p.step(dt)
      // Its +X the way it faces, +Y off the rock, lerped between steps.
      const a = Math.min(1, s.clock / TICK_S)
      const nn = norm([s.prevN[0] + (s.n[0] - s.prevN[0]) * a, s.prevN[1] + (s.n[1] - s.prevN[1]) * a, s.prevN[2] + (s.n[2] - s.prevN[2]) * a]) ?? s.n
      const fx = tangent(nn, s.face, s.h)
      _x.set(fx[0], fx[1], fx[2])
      _y.set(nn[0], nn[1], nn[2])
      _z.crossVectors(_x, _y)
      const k = s.size / this.asset.span
      const at = this._at(s, _p)
      _m.set(
        _x.x * k, _y.x * k, _z.x * k, at[0],
        _x.y * k, _y.y * k, _z.y * k, at[1],
        _x.z * k, _y.z * k, _z.z * k, at[2],
        0, 0, 0, 1,
      )
      p.group.matrix.copy(_m)
      p.group.matrixWorldNeedsUpdate = true
    }
  }

  dispose() {
    this.setCave(null)
    for (const m of this.materials) m.dispose()
  }
}
