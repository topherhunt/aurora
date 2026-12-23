// The Chimeskinks (design/48-cave-creatures.md): cat-sized crystal lizards that crawl a cave's floors, walls and roofs ringing as they go, eat loose gems, and bolt from whoever comes near. Fed a gem from a hand one is tame and follows its feeder; cut, its coat shatters into gems; caught, it thrashes, and shaken head down it sheds gems until it wriggles free. The sim steps each on the rock as cave-spiders.js does, every TICK_S, and the draw lerps between steps. The cave's host (cave-host.js) makes every choice that turns on a player or a gem and sends each one's state; a peer steps the rest between anchors, and tells the room of a cut, a feed, a catch and a release itself.

import THREE from '../../three-instance.js'
import { lazyLoad } from '../lazy-load.js'
import { mulberry32, mulberry32s } from '../../sim/mathx.js'
import { hash32 } from '../../sim/score.js'
import { snap } from '../creature-net.js'
import { CaveAnchors, CaveHost, FRESH_S, GUESS_S, LAG_MAX_S, RESEND_S, SNAP_M, caveKey, checkAnchor, easing, localPlayers, parseCaveKey } from '../cave-host.js'
import { rayRock } from '../caves/chalk.js'
import { columnAt } from '../caves/props.js'
import { GEMS } from '../caves/veins.js'
import { MOUTH_CLEAR_M, fromDoors, pastMouths } from '../caves/route.js'
import { WALK } from '../walk.js'
import { CRITTER_GLB, LOD_RUNGS, critterTier } from './critters.js'
import { loadSkinnedAsset, makePuppetMaterials, makeSettledMaterial } from './puppet.js'
import { redAt, reddened } from '../singe.js'
import { makePuppet } from './baked-puppet.js'
import { netsOf } from './stalkers.js'
import { dreaperHomes } from './dreapers.js'
import { STALL_S } from './spiders.js'
import { inNode, seat, tangent, wet } from './cave-spiders.js'

export const CHIMESKINK = {
  sizeM: 0.6,
  // A cave's count, rolled evenly, this far apart; none within dreaperM[0] of a dreaper's home, or dreaperM[1] where the cave has no room for that.
  perCave: [2, 4],
  apartM: 15,
  dreaperM: [100, 50],
  // Its walk and run per metre of its length: the shipped gait over its span, so the clips play at rate 1 (checked at load).
  walkPerM: 0.4037,
  runPerM: 1.2046,
  fleeMps: 2,
  // Her body within noticeM of it, in view or within hearM, sets it off: alertS of a start, then flight until fleeToM off her or cornered (STALL_S), looking back for lookForS every lookS.
  noticeM: 5,
  hearM: 2,
  alertS: 0.5,
  fleeToM: 20,
  lookS: [6, 10],
  lookForS: 0.8,
  // A gem in her hand within curiousM holds it still; one within feedM of its head it eats. A loose gem within grazeM it goes for, eating it within eatM.
  curiousM: 6,
  feedM: 0.35,
  grazeM: 6,
  eatM: 0.3,
  // A tame one keeps followM off her feet, running past followRunM; it purrs every purrS until purrForS after its last gem.
  followM: [1.2, 2.5],
  followRunM: 6,
  purrS: 2.8,
  purrForS: 30,
  // Gems out of a shattered coat; shakeDrop gems out of a coated one held head down at each jerk, at most every dropS; escapeAt such shaken out and it wriggles free, bare.
  spill: [5, 7],
  shakeMps: 1.2,
  shakeDrop: 2,
  dropS: 1.2,
  rattleS: 0.5,
  escapeAt: [8, 10],
  // A distrustful one in her backpack rattles every packRattleS and gets out after packEscapeS.
  packRattleS: [2, 4],
  packEscapeS: [15, 30],
  pauseS: [1.5, 4],
  // Past this from her eye it neither steps, rings nor draws.
  awakeM: 45,
  // Room for this many she lets go besides the seated ones.
  spare: 4,
}
export const CLIPS = ['alert', 'burp', 'curious', 'eat', 'flinch', 'held', 'idle', 'pushup', 'run', 'shimmy', 'sleep', 'tailwag', 'walk', 'wiggle']
const ONE_SHOT = new Set(['alert', 'burp', 'curious', 'eat', 'flinch', 'pushup', 'shimmy', 'tailwag', 'wiggle'])
// What may wait in its queue, an anchor's phrase carrying up to three as base-5 digits over the clip's index.
const QUEUED = ['eat', 'tailwag', 'wiggle', 'burp']
export const MAX_DRAWN = 4
const MAX_HELD = 3
export const TICK_S = 0.1
// What it says through a clip, [seconds in, sound, gain, rate]; 'chime' is either chime at 0.9-1.1 of the rate.
const CUES = {
  alert: [[0.05, 'alert', 0.9]],
  curious: [[0.1, 'alert', 0.9]],
  pushup: [[0.18, 'chime', 0.5], [0.54, 'chime', 0.5, 1.06], [0.95, 'chime', 0.6, 1.19]],
  eat: [0.4, 0.76, 1.12, 1.48, 1.84].map((t) => [t, 'chime', 0.3, 1.3]),
  burp: [[0.55, 'burp', 1], [0.8, 'gem', 0.8]],
  wiggle: [[0.3, 'rattle', 0.35, 1.3]],
  tailwag: [[0.12, 'trill', 0.7]],
  shimmy: [[0, 'rattle', 0.9]],
  flinch: [[0.06, 'shatter', 1]],
  sleep: [[0.3, 'sleep', 0.6]],
}
// The chimes of its gait, independent of its feet: gaps, rates and gains by clip; held, bursts of `count` every `every`.
const RING = {
  idle: { gap: [2.5, 6], rate: [0.9, 1.1], gain: [0.2, 0.35] },
  walk: { gap: [0.08, 0.36], rate: [0.9, 1.1], gain: [0.4, 0.7] },
  run: { gap: [0.095, 0.125], rate: [1.05, 1.2], gain: [0.35, 0.55] },
  held: { every: [1.2, 3.5], count: [4, 8], gap: [0.05, 0.1], rate: [1.05, 1.25], gain: [0.4, 0.6] },
}
const SOUND = { alert: 'chimeskinkAlert', trill: 'chimeskinkTrill', rattle: 'chimeskinkRattle', gem: 'chimeskinkGem', burp: 'chimeskinkBurp', purr: 'chimeskinkPurr', shatter: 'chimeskinkShatter', sleep: 'chimeskinkSleep' }
const CHIMES = ['chimeskinkChimeLow', 'chimeskinkChimeHigh']
// A follower's chimes at this share of their volume.
const TAME_GAIN = 1 / 3
// Its head and mouth along its own +X, in the shipped model's units (span ~1); the grip's point under its belly.
const HEAD_U = 0.42
const HOLD_AT = new THREE.Vector3(0, 0.1, 0)
// The glow over the map, how bright a startle makes it, and a bare one's pink.
const GLOW = 0.35
const STARTLE = 1.8
const STARTLE_S = 1.5
const BARE = [1.25, 0.55, 0.65]
// A step's lift off the rock, its seating tolerance and slack, and the floor's least upward normal, as cave-spiders.js has them for a body this size.
const LIFT_M = 0.06
const SEAT_M = 0.012
const GONE_M = 0.21
const FLOOR_NY = 0.6
const STUCK_TURNS = 6
// A gem spill: thrown up at SPILL_UP to land SPILL_M off, short of rock, water and drops.
const SPILL_UP = 2.5
const SPILL_M = [0.3, 1.2]
const GRAVITY = 9.8

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l < 1e-9 ? null : [v[0] / l, v[1] / l, v[2] / l] }
const between = (rand, [lo, hi]) => lo + (hi - lo) * rand()
const unit = (v) => norm(v) ?? [0, 1, 0]

/** Where `plan` seats its Chimeskinks: [{ x, y, z, nx, ny, nz }] on dry floor past MOUTH_CLEAR_M in, cave-local, the first in the room the shortest walk past that so one is in earshot early. Deterministic from the seed. */
export function chimeskinkHomes(plan) {
  const C = CHIMESKINK, { graph, field, seed } = plan
  const rand = mulberry32((seed ^ 0xc41e) >>> 0)
  const { net, ways } = netsOf(plan)
  const dens = dreaperHomes(plan, net, ways).map((d) => [net.x[d.at], net.z[d.at]])
  const walk = fromDoors(net, plan.doors)
  const rooms = graph.nodes.filter((n) => n.kind !== 'mouth' && walk[net.nodeV[n.i]] >= MOUTH_CLEAR_M)
  if (rooms.length === 0) return []
  const first = rooms.reduce((a, b) => (walk[net.nodeV[b.i]] < walk[net.nodeV[a.i]] ? b : a))
  const want = C.perCave[0] + Math.floor(rand() * (C.perCave[1] - C.perCave[0] + 1))
  const out = [], at = [0, 0, 0], g = [0, 0, 0]
  const tryRoom = (n, clear) => {
    for (let tries = 0; tries < 12; tries++) {
      const [x, z] = inNode(n, rand() * Math.PI * 2, Math.sqrt(rand()) * 0.7)
      const col = columnAt(field, x, z, n.y + 1)
      if (col === null || !seat(field, x, col.floor + 0.05, z, at, g, SEAT_M)) continue
      if (-g[1] < FLOOR_NY || wet(plan, at) || !pastMouths(plan, net, at[0], at[1], at[2])) continue
      if (dens.some(([dx, dz]) => Math.hypot(dx - at[0], dz - at[2]) < clear) || out.some((o) => Math.hypot(o.x - at[0], o.z - at[2]) < C.apartM)) continue
      out.push({ x: at[0], y: at[1], z: at[2], nx: -g[0], ny: -g[1], nz: -g[2] })
      return true
    }
    return false
  }
  const order = [first, ...rooms.filter((n) => n !== first).map((n) => [rand(), n]).sort((a, b) => a[0] - b[0]).map(([, n]) => n)]
  for (const clear of C.dreaperM) {
    for (const n of order) if (out.length < want) tryRoom(n, clear)
    if (out.length >= want) break
  }
  return out
}

class Skink {
  /** `seed` its cave's: its rolls are mulberry32s from that and its id, so a peer that lays or meets it rolls the same. */
  constructor(id, x, y, z, n, seed) {
    const rand = mulberry32s((seed * 6151 + id) >>> 0)
    this.id = id
    this.rand = rand
    this.size = CHIMESKINK.sizeM
    this.p = [x, y, z]
    this.prev = [x, y, z]
    this.n = n
    this.prevN = [...n]
    const a = rand() * Math.PI * 2
    this.h = tangent(n, [Math.cos(a), 0, Math.sin(a)], [1, 0, 0])
    this.face = [...this.h]
    this.state = 'wander'
    this.until = 0
    this.clock = rand() * TICK_S
    this.turns = 0
    this.mps = 0
    // Its clip, from when, and its cues said so far.
    this.clip = 'idle'
    this.clipAt = 0
    this.cue = 0
    this.cues = null
    this.cued = 0
    // What it does once its one-shots are played: clips still to play.
    this.queue = []
    // Whether she was in notice last step; fleeing, how far off her it last gained ground, the seconds since, and its next look back.
    this.near = false
    this.from = 0
    this.stall = 0
    this.lookAt = 0
    this.target = null
    // The player it is about (a CaveHost `who`: its startler, its feeder, the hand it is curious of), or null.
    this.who = null
    // Fed from her hand, its coat gone, gems shaken out of it in a hand and how many free it, gems eaten.
    this.tame = false
    this.bare = false
    this.shaken = 0
    this.escapeAt = Math.round(between(rand, CHIMESKINK.escapeAt))
    this.fed = 0
    this.purrUntil = -Infinity
    this.purrIn = 0
    this.ringIn = 0
    this.startle = 0
    this.lod = LOD_RUNGS
    this.puppet = null
    // Within awakeM of a player this step; its last anchor's signature and when; a local cut or feed's guess against older anchors until; the eased gap to the last anchor landed.
    this.awake = false
    this.sentSig = null
    this.sentAt = -Infinity
    this.guessUntil = -Infinity
    this.err = [0, 0, 0]
    this.errAt = -Infinity
  }
}

const _m = new THREE.Matrix4()
const _x = new THREE.Vector3()
const _y = new THREE.Vector3()
const _z = new THREE.Vector3()
const _v = new THREE.Vector3()
const _p = [0, 0, 0]
const _q = [0, 0, 0]

/** Its glow: the map lit from within, by the baked tint (each instance's colour) where there is one. */
function glowing(m, map, splice) {
  m.emissive.set(0xffffff)
  m.emissiveMap = map
  m.emissiveIntensity = GLOW
  if (splice) {
    const prev = m.onBeforeCompile
    m.onBeforeCompile = (shader, renderer) => {
      prev.call(m, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif')
    }
  }
  m.needsUpdate = true
}

// Throws unless the shipped extras' walk and run per metre are CHIMESKINK's, which a reship can move.
export function checkGait({ gait, span }) {
  for (const [name, want] of [['walk', CHIMESKINK.walkPerM], ['run', CHIMESKINK.runPerM]]) {
    if (!(Math.abs(gait[name] / span / want - 1) < 0.01)) throw new Error(`${CRITTER_GLB.chimeskink}: its ${name} makes ${gait[name] / span} m/s per metre, CHIMESKINK says ${want}`)
  }
}

export class Chimeskinks {
  /** `opts.draw` false keeps it a sim alone (the gate), with no asset ever loaded; `opts.cave` the shared CaveHost, or null to be the host alone. */
  constructor({ draw = true, cave = null } = {}) {
    this.own = cave === null
    this.cave = cave ?? new CaveHost()
    this.host = true
    // Everyone in the cave this step, cave-local: { x, y, z, feet, who }.
    this.players = []
    this.anchors = new CaveAnchors()
    // Every peer's [cuts, feeds] tally heard, by key; hers by key, and those she has not sent.
    this.tallies = new Map()
    this.mine = new Map()
    this.owedTally = new Set()
    // The ones she let go and the 'took' anchors of those she caught, for the room.
    this.announce = new Set()
    // `${seed36}:${id}` of every one caught, by anyone: an id is never let go again (release names a new one), so a live anchor for one landing after its catch is stale.
    this.taken = new Set()
    this.outbox = []
    this.released = 0
    this.batch = new THREE.Group()
    this.batch.name = 'v2-chimeskinks'
    // The ones in her hands, drawn in the world's frame: main.js puts it in the scene.
    this.held = new THREE.Group()
    this.held.name = 'v2-chimeskinks-held'
    this.materials = []
    this.plain = makeSettledMaterial('chimeskinks')
    this.materials.push(this.plain)
    this.puppetMats = []
    for (let i = 0; i < MAX_DRAWN + MAX_HELD; i++) {
      const mats = makePuppetMaterials('chimeskinks', this.plain)
      this.puppetMats.push(mats)
      this.materials.push(mats.in, mats.out)
    }
    // A Chimeskink as a thing: in a peer's hand, a pool's, or lying where it fell outside a cave.
    this.still = makeSettledMaterial('chimeskinks-still')
    this.materials.push(this.still)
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
    this.spilt = []
    this.eaten = []
    this.escapes = []
    this.her = { x: 0, y: 0, z: 0, feet: 0 }
    // Each hand's Chimeskink: its record, puppet and shake.
    this.inHand = new Map()
    // Each distrustful one in her backpack: its next rattle and its escape.
    this.packed = new WeakMap()
    this.rand = mulberry32(0x5c1e)
    this.holds = { chimeskink: { at: HOLD_AT, q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2) } }
  }

  async load() {
    const asset = await loadSkinnedAsset(CRITTER_GLB.chimeskink, { clips: CLIPS, extras: 'chimeskink' })
    checkGait(asset.extras)
    this.setAsset({ ...asset, ...asset.extras })
    return true
  }

  setAsset(asset) {
    this.asset = asset
    this.durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
    for (const name of CLIPS) if (!(this.durations[name] > 0)) throw new Error(`Chimeskinks: the asset carries no ${name} clip`)
    for (const m of this.materials) { m.map = asset.map; glowing(m, asset.map, m === this.plain) }
    for (const mats of this.puppetMats) this.freePuppets.push(makePuppet(asset, mats, { oneShot: ONE_SHOT }))
    this.loaded = true
  }

  _len(clip) {
    if (this.durations === null) throw new Error('Chimeskinks: no clip lengths yet -- load the asset, or set durations')
    const s = this.durations[clip]
    if (!(s > 0)) throw new Error(`Chimeskinks: no length for clip ${clip}`)
    return s
  }

  /** The cave she is in: `room` a CaveRoom, or null. Its Chimeskinks laid afresh when the plan is new. */
  setCave(room) {
    if (room !== null && room.plan === this.plan) return
    for (const s of this.list) this._release(s)
    this.batch.removeFromParent()
    this.list = []
    this.said.length = 0
    this.spilt.length = 0
    this.eaten.length = 0
    this.plan = null
    if (room === null) return
    this.plan = room.plan
    this.oy = room.oy
    this.field = room.plan.field
    const homes = chimeskinkHomes(room.plan)
    this.list = homes.map((h, i) => new Skink(i, h.x, h.y, h.z, [h.nx, h.ny, h.nz], room.plan.seed))
    this.cap = homes.length + CHIMESKINK.spare
    room.group.add(this.batch)
    for (const p of ['ct', 'ck', 'cq']) for (const a of this.anchors.of(p, this.plan.seed, this.cave.seconds)) this._land(a, true)
  }

  /** Each one with its world middle: [{ id, x, y, z, size, state, tame, bare }]. */
  alive() {
    return this.list.map((s) => ({ id: s.id, x: s.p[0], y: s.p[1] + this.oy, z: s.p[2], size: s.size, state: s.state, tame: s.tame, bare: s.bare }))
  }

  /** Everything they said since the last call, for the ear (audio/ambience.js `voiced`). */
  voices(into) {
    for (const v of this.said) into.push(v)
    this.said.length = 0
    return into
  }

  /** The gems they let fall since the last call, for Hands.toss: [{ kind, count, x, y, z, vx, vy, vz }], world. */
  drainGems() { return this.spilt.splice(0) }

  /** The loose things they ate since the last call, for Hands.lift. */
  drainEaten() { return this.eaten.splice(0) }

  /** The hands whose Chimeskink wriggled free since the last call, for Hands.drop. */
  drainEscapes() { return this.escapes.splice(0) }

  /** Player `who`'s sword on `id`: a coated one's coat shatters into gems and a bare one flinches; either bolts, trusting nobody. Off the host her own cut is a guess, whose gems the host throws, and a tally to the host. */
  hurt(id, who = this.cave.me) {
    const s = this.list.find((q) => q.id === id)
    if (s === undefined) throw new Error(`Chimeskinks: no ${id}`)
    if (!this.host) {
      this._tally(id, 0)
      s.guessUntil = this.now + GUESS_S
    }
    const coated = !s.bare
    s.bare = true
    s.tame = false
    s.who = who
    s.startle = 1
    s.queue = []
    if (coated && this.host) this._spill(s, Math.round(between(s.rand, CHIMESKINK.spill)))
    this._play(s, 'flinch', coated ? CUES.flinch : [])
    s.state = 'flinch'
    s.until = this.now + this._len('flinch')
  }

  // -- hands ------------------------------------------------------------------

  /** The one nearest a hand at (x, y, z) world whose body is within `reach`: `{ dist, s, size, x, y, z }` for take(), or null. */
  pickAt(x, y, z, reach, maxSize) {
    if (this.plan === null || !this.loaded) return null
    const ly = y - this.oy
    let best = null, bestD = reach
    for (const s of this.list) {
      if (s.size >= maxSize) continue
      const mx = s.p[0] + s.n[0] * 0.08, my = s.p[1] + s.n[1] * 0.08, mz = s.p[2] + s.n[2] * 0.08
      const d = Math.hypot(mx - x, my - ly, mz - z) - s.size * 0.3
      if (d < bestD) { bestD = d; best = { dist: Math.max(0, d), s, size: s.size, x: mx, y: my + this.oy, z: mz } }
    }
    return best
  }

  /** The one of a pickAt() hit off the rock and into her hand: its record. */
  take(hit, stowMax) {
    const i = this.list.indexOf(hit.s)
    if (i < 0) throw new Error(`Chimeskinks.take: ${hit.s.id} is not here`)
    this.list.splice(i, 1)
    this._release(hit.s)
    const s = hit.s
    this.announce.delete(s)
    this.taken.add(`${this.plan.seed.toString(36)}:${s.id}`)
    // On its own key: the relay keeps one anchor a key, and the host's live anchor sent as she caught it would overwrite a catch on 'ck'.
    this.outbox.push(checkAnchor([caveKey('ct', this.plan.seed, s.id), this.cave.seconds, snap(s.p[0]), snap(s.p[1]), snap(s.p[2]), 0, 0, 'took', null, 0], 'Chimeskinks'))
    return { ...this.dress(null), ...this._slot(s, s.size <= stowMax) }
  }

  _slot(s, stowable) {
    const k = s.size / this.asset.span
    return { kind: 'chimeskink', name: 'Chimeskink', size: s.size, scale: [k, k, k], color: null, stowable, tame: s.tame, bare: s.bare, shaken: s.shaken, escapeAt: s.escapeAt, fed: s.fed }
  }

  /** The still body a packed one is drawn with, or null before the asset lands. */
  dress() {
    return this.loaded ? { geometry: this.asset.tiers[0], material: this.still } : null
  }

  /** A Chimeskink let go at (x, y, z) world: seated on the floor under it, off after her if it is tame and from her if not. False outside a cave, with the room full, or with no dry floor under it. */
  release(rec, x, y, z) {
    if (rec.kind !== 'chimeskink') throw new Error(`Chimeskinks.release: not a Chimeskink, ${rec.kind}`)
    if (this.plan === null || this.list.length >= this.cap) return false
    const col = columnAt(this.field, x, z, y - this.oy + 0.1)
    if (col === null) return false
    const out = [0, 0, 0], g = [0, 0, 0]
    if (!seat(this.field, x, col.floor + LIFT_M, z, out, g, SEAT_M) || wet(this.plan, out)) return false
    // A new id for the room: the home ones are 0 up, and two clients letting one go at once must not name it alike.
    const id = 1000 + (hash32(this.cave.me, this.released++, Math.floor(this.cave.seconds * 1000)) % 0x3fffffff)
    const s = new Skink(id, out[0], out[1], out[2], [-g[0], -g[1], -g[2]], this.plan.seed)
    s.size = rec.size
    s.tame = rec.tame; s.bare = rec.bare; s.shaken = rec.shaken; s.escapeAt = rec.escapeAt; s.fed = rec.fed
    s.near = true
    s.who = this.cave.me
    if (s.tame) this._follow(s)
    else this._flee(s, this._player(s.who))
    this.list.push(s)
    this.announce.add(s)
    return true
  }

  /** Each hand of hers holding one this frame (Hands drawHeld): it thrashes or, tame, rests, rings, and sheds gems when shaken head down. */
  drawHeld(list, dt) {
    for (const [key, h] of this.inHand) {
      if (list.some((e) => e.key === key && e.rec === h.rec)) continue
      this._releaseHeld(h)
      this.inHand.delete(key)
    }
    for (const e of list) {
      let h = this.inHand.get(e.key)
      if (h === undefined) {
        h = { rec: e.rec, free: false, puppet: null, at: new THREE.Vector3().setFromMatrixPosition(e.frame), v: new THREE.Vector3(), peak: new THREE.Vector3(), rattleAt: 0, dropAt: 0, burstIn: between(this.rand, RING.held.every), burst: 0, ringIn: 0, purrIn: 0, cue: 0 }
        this.inHand.set(e.key, h)
      }
      if (!h.free) this._shake(e, h, dt)
      if (!this.loaded) continue
      if (h.puppet === null) {
        if (this.freePuppets.length === 0) continue
        h.puppet = this.freePuppets.pop()
        h.puppet.show(0, 0)
        this.held.add(h.puppet.group)
      }
      const p = h.puppet
      if (p.baked) this._tint(p, e.rec.bare, 0)
      p.play(e.rec.tame ? 'idle' : 'held', 0)
      p.mixer.timeScale = 1
      p.step(dt)
      p.group.matrix.copy(e.frame)
      p.group.matrixWorldNeedsUpdate = true
      e.drawn = true
    }
  }

  _releaseHeld(h) {
    if (h.puppet === null) return
    h.puppet.release()
    this.held.remove(h.puppet.group)
    this.freePuppets.push(h.puppet)
    h.puppet = null
  }

  /** A held one's frame: its rings, and each jerk of her hand a rattle and, head down, gems from its mouth. */
  _shake(e, h, dt) {
    const C = CHIMESKINK, rec = e.rec, rand = this.rand
    const at = _v.setFromMatrixPosition(e.frame)
    const ear = { x: at.x, y: at.y, z: at.z }
    if (dt > 0) {
      h.v.subVectors(at, h.at).divideScalar(dt)
      h.peak.multiplyScalar(Math.exp(-dt * 3))
      if (h.v.lengthSq() > h.peak.lengthSq()) h.peak.copy(h.v)
      if (h.peak.length() > C.shakeMps && h.v.dot(h.peak) < 0) {
        h.peak.set(0, 0, 0)
        if (this.now >= h.rattleAt) {
          h.rattleAt = this.now + C.rattleS
          this._sayAt(ear, 'rattle', 0.8, 1)
          h.burst = Math.max(h.burst, 2 + Math.floor(rand() * 2))
        }
        // Its +X, the way its head points, near straight down.
        _x.setFromMatrixColumn(e.frame, 0).normalize()
        if (_x.y < -0.6 && this.now >= h.dropAt) {
          h.dropAt = this.now + C.dropS
          if (!rec.bare) {
            _y.setFromMatrixColumn(e.frame, 0).multiplyScalar(HEAD_U).add(at)
            for (let i = 0; i < C.shakeDrop; i++) this.spilt.push({ kind: GEMS[Math.floor(rand() * GEMS.length)], count: 1, x: _y.x, y: _y.y, z: _y.z, vx: (rand() - 0.5) * 0.4, vy: -0.5, vz: (rand() - 0.5) * 0.4 })
            this._sayAt(ear, 'gem', 0.7, 1)
          }
          rec.shaken += C.shakeDrop
          if (rec.shaken >= rec.escapeAt) {
            rec.shaken = 0
            rec.bare = true
            rec.tame = false
            h.free = true
            this.escapes.push(e.key)
          }
        }
      }
    }
    h.at.copy(at)
    // Thrashing, bursts of rapid chimes; tame, the standing ring at a third and the purr.
    const quiet = rec.tame ? TAME_GAIN : 1
    if (rec.tame) {
      h.ringIn -= dt
      if (h.ringIn <= 0) { h.ringIn = between(rand, RING.idle.gap); this._chime(ear, RING.idle, quiet) }
      h.purrIn -= dt
      if (h.purrIn <= 0) { h.purrIn = C.purrS; this._sayAt(ear, 'purr', 0.7, 1) }
      return
    }
    h.burstIn -= dt
    if (h.burstIn <= 0) { h.burstIn = between(rand, RING.held.every); h.burst = Math.round(between(rand, RING.held.count)) }
    if (h.burst > 0) {
      h.ringIn -= dt
      if (h.ringIn <= 0) { h.ringIn = between(rand, RING.held.gap); h.burst--; this._chime(ear, RING.held, 1) }
    }
  }

  /** Each distrustful one in `backpack` (packed slots, null for none) this frame: a rattle at her `head` now and then, and the index of one that got out, or -1. */
  fromPack(backpack, head, dt) {
    const C = CHIMESKINK, rand = this.rand
    for (let i = 0; i < backpack.length; i++) {
      const slot = backpack[i]
      if (slot === null || slot.kind !== 'chimeskink' || slot.tame) continue
      let p = this.packed.get(slot)
      if (p === undefined) this.packed.set(slot, (p = { rattleIn: between(rand, C.packRattleS), escapeIn: between(rand, C.packEscapeS) }))
      p.rattleIn -= dt
      if (p.rattleIn <= 0) {
        p.rattleIn = between(rand, C.packRattleS)
        this._sayAt(head, 'rattle', 0.6, 1)
        this._chime(head, RING.walk, 0.6)
      }
      p.escapeIn -= dt
      if (p.escapeIn <= 0) {
        this.packed.delete(slot)
        return i
      }
    }
    return -1
  }

  // -- the sim ----------------------------------------------------------------

  /** `dt` seconds on: `eye` her eye and `feet` the height of her feet, world metres; `lures` the room's hands' things (Hands.lures, hers with `by` null), `loose` the things lying about (Hands.loose), and `feed(lure)` hands one of hers over, returning its record or null. */
  update(dt, eye, feet, { lures, loose, feed }) {
    if (this.draw && !this.loaded) this.lazy.want()
    this.now += dt
    if (this.plan === null) return
    if (!(feet <= eye.y)) throw new Error(`Chimeskinks.update: her feet must be under her eye, got feet ${feet} and eye ${eye.y}`)
    const her = this.her
    her.x = eye.x; her.y = eye.y - this.oy; her.z = eye.z; her.feet = feet - this.oy
    if (this.own) this.cave.alone(eye, feet, this.now)
    this.host = this.cave.host
    const players = localPlayers(this.cave, this.oy, this.players)
    this.lures = lures
    this.loose = loose
    this.feed = feed
    const awake2 = CHIMESKINK.awakeM ** 2
    for (const s of this.list) {
      s.awake = players.some((p) => (s.p[0] - p.x) ** 2 + (s.p[1] - p.y) ** 2 + (s.p[2] - p.z) ** 2 <= awake2)
      if (!s.awake) continue
      s.clock += dt
      while (s.clock >= TICK_S) { s.clock -= TICK_S; this._step(s) }
      this._cue(s)
      this._ring(s, dt)
      s.startle = Math.max(0, s.startle - dt / STARTLE_S)
    }
    if (this.loaded) this._draw(dt)
  }

  /** Player `who` in this cave, or null. */
  _player(who) {
    if (who === null) return null
    for (const p of this.players) if (p.who === who) return p
    return null
  }

  /** The CaveHost `who` of the hand lure `l` is in. */
  _owner(l) {
    return l.by === null ? this.cave.me : this.cave.whoOf(l.by)
  }

  /** How far `s` is from the surface of player `her`'s body (a capsule, WALK.radius). */
  _bodyDist(s, her) {
    const y = Math.min(her.y, Math.max(her.feet, s.p[1]))
    return Math.hypot(s.p[0] - her.x, s.p[1] - y, s.p[2] - her.z) - WALK.radius
  }

  /** Whether it has player `her` in view: in the half it faces, or within hearM, with no rock between. */
  _sees(s, her, bd) {
    const ox = s.p[0] + s.n[0] * 0.15, oy = s.p[1] + s.n[1] * 0.15, oz = s.p[2] + s.n[2] * 0.15
    const dx = her.x - ox, dy = her.y - oy, dz = her.z - oz, d = Math.hypot(dx, dy, dz)
    if (d < 1e-6) return true
    if (bd > CHIMESKINK.hearM && dx * s.face[0] + dy * s.face[1] + dz * s.face[2] < 0) return false
    return !rayRock(this.field, ox, oy, oz, dx / d, dy / d, dz / d, d - 0.2, [0, 0, 0])
  }

  _head(s) {
    const r = HEAD_U * s.size
    return [s.p[0] + s.face[0] * r + s.n[0] * 0.1, s.p[1] + s.face[1] * r + s.n[1] * 0.1, s.p[2] + s.face[2] * r + s.n[2] * 0.1]
  }

  /** The gem in a hand nearest it within curiousM, any hand's or (`who` not undefined) player `who`'s, or null. */
  _lure(s, who = undefined) {
    let best = null, bd = CHIMESKINK.curiousM
    for (const l of this.lures) {
      if (!GEMS.includes(l.kind) || (who !== undefined && this._owner(l) !== who)) continue
      const d = Math.hypot(l.x - s.p[0], l.y - this.oy - s.p[1], l.z - s.p[2])
      if (d < bd) { bd = d; best = l }
    }
    return best
  }

  /** The still loose gem nearest it within grazeM, or null. */
  _forage(s) {
    let best = null, bd = CHIMESKINK.grazeM
    for (const item of this.loose) {
      if (item.state !== 'still' || !GEMS.includes(item.rec.kind) || this.eaten.includes(item)) continue
      const d = Math.hypot(item.x - s.p[0], item.y - this.oy - s.p[1], item.z - s.p[2])
      if (d < bd) { bd = d; best = item }
    }
    return best
  }

  _toward(s, x, y, z) {
    return tangent(s.n, [x - s.p[0], y - s.p[1], z - s.p[2]], s.h)
  }

  /** The host's choices for `s` this step: a gem in a hand stops it whatever it was about (a tame one comes without the start), and a player seen near sets it off. */
  _decide(s) {
    const C = CHIMESKINK
    if (s.state !== 'flinch' && s.state !== 'curious' && s.state !== 'eat') {
      const lure = this._lure(s)
      if (lure !== null) {
        s.state = 'curious'
        s.who = this._owner(lure)
        s.queue = []
        this._play(s, 'curious', s.tame ? [] : CUES.curious)
      }
    }
    let seen = null, nearest = Infinity
    for (const p of this.players) {
      const bd = this._bodyDist(s, p)
      nearest = Math.min(nearest, bd)
      if (seen === null && bd < C.noticeM && s.state !== 'curious' && !s.tame && this._sees(s, p, bd)) seen = p
    }
    if (seen !== null && !s.near && (s.state === 'wander' || s.state === 'pause' || s.state === 'graze')) {
      s.state = 'alert'
      s.who = seen.who
      s.until = this.now + C.alertS
      s.startle = 1
      this._play(s, 'alert')
    }
    s.near = seen !== null || (s.near && nearest < C.noticeM)
  }

  /** One step. Off the host it never turns to a gem or a player, gives up a flight, gives up a lure, or eats a loose gem: it waits for the host's anchor, holding where it is. */
  _step(s) {
    s.prev = [...s.p]
    s.prevN = [...s.n]
    const C = CHIMESKINK, now = this.now, host = this.host
    if (host) this._decide(s)
    const her = this._player(s.who)
    const bd = her === null ? Infinity : this._bodyDist(s, her)
    const herFeet = her === null ? null : [her.x, Math.min(her.y, Math.max(her.feet, s.p[1])), her.z]
    if (herFeet === null && (s.state === 'alert' || s.state === 'flinch' || s.state === 'flee' || s.state === 'look')) {
      if (host) this._pause(s)
      return
    }
    switch (s.state) {
      case 'alert':
        s.face = this._toward(s, ...herFeet)
        if (now >= s.until) this._flee(s, her)
        return
      case 'flinch':
        if (now >= s.until) this._flee(s, her)
        return
      case 'flee': {
        if (bd - s.from > 0.25 * s.mps * TICK_S) { s.from = bd; s.stall = 0 } else s.stall += TICK_S
        if (bd >= C.fleeToM || s.stall >= STALL_S) {
          if (host) this._pause(s)
          return
        }
        if (now >= s.lookAt) {
          s.state = 'look'
          s.until = now + C.lookForS
          this._play(s, 'curious')
          return
        }
        s.h = tangent(s.n, [s.p[0] - herFeet[0], s.p[1] - herFeet[1], s.p[2] - herFeet[2]], s.h)
        s.face = s.h
        s.mps = C.fleeMps
        this._move(s, s.mps * TICK_S)
        return
      }
      case 'look':
        s.face = this._toward(s, ...herFeet)
        if (now >= s.until) { s.state = 'flee'; s.lookAt = now + between(s.rand, C.lookS); s.stall = 0; s.from = bd; s.mps = C.fleeMps; this._play(s, 'run') }
        return
      case 'curious': {
        const lure = this._lure(s, s.who)
        if (lure === null) {
          if (host) { s.near = this.players.some((p) => this._bodyDist(s, p) < C.noticeM); this._pause(s) }
          return
        }
        s.face = this._toward(s, lure.x, lure.y - this.oy, lure.z)
        const head = this._head(s)
        const off = Math.hypot(lure.x - head[0], lure.y - this.oy - head[1], lure.z - head[2])
        if (s.tame && off > C.followM[0]) {
          s.h = s.face
          s.mps = C.walkPerM * s.size
          this._play(s, 'walk')
          this._move(s, s.mps * TICK_S)
          return
        }
        if (s.clip !== 'idle' && (s.clip !== 'curious' || now - s.clipAt >= this._len('curious'))) { s.mps = 0; this._play(s, 'idle') }
        // Her own gem alone she can hand over; a peer's is fed on the peer's client.
        if (lure.by !== null || off > C.feedM) return
        const rec = this.feed(lure)
        if (rec === null) return
        s.who = this.cave.me
        if (!host) {
          this._tally(s.id, 1)
          s.guessUntil = now + GUESS_S
        }
        this._ate(s, true)
        return
      }
      case 'graze': {
        const item = s.target
        if (item === null || !this.loose.includes(item) || item.state !== 'still' || this.eaten.includes(item)) {
          s.target = null
          if (host) this._onward(s)
          else s.target = this._forage(s)
          return
        }
        const head = this._head(s)
        if (Math.hypot(item.x - head[0], item.y - this.oy - head[1], item.z - head[2]) <= C.eatM) {
          if (!host) return
          this.eaten.push(item)
          s.target = null
          this._ate(s, false)
          return
        }
        s.h = this._toward(s, item.x, item.y - this.oy, item.z)
        s.face = s.h
        s.mps = C.walkPerM * s.size
        this._play(s, 'walk')
        this._move(s, s.mps * TICK_S)
        return
      }
      case 'eat':
        if (now >= s.until) this._next(s)
        return
      case 'follow':
        if (herFeet === null) { s.mps = 0; this._play(s, 'idle'); return }
        this._following(s, herFeet)
        return
      case 'pause':
        if (s.tame) { this._follow(s); return }
        if (now >= s.until) this._onward(s)
        return
      case 'wander':
        this._wander(s)
        return
      default:
        throw new Error(`Chimeskinks: no state ${s.state}`)
    }
  }

  /** A gem eaten: from her hand it trusts her, and a second makes it burp up another; grazed, it trills and wiggles. */
  _ate(s, fromHand) {
    s.fed++
    s.purrUntil = this.now + CHIMESKINK.purrForS
    if (fromHand) {
      const first = !s.tame
      s.tame = true
      s.queue = first ? ['eat', 'tailwag'] : ['eat', 'wiggle', 'burp']
    } else s.queue = s.tame && s.fed > 1 ? ['eat', 'wiggle', 'burp'] : ['eat', 'tailwag', 'wiggle']
    this._next(s)
  }

  /** The next of its queued one-shots, or on about its business. */
  _next(s) {
    const clip = s.queue.shift()
    if (clip === undefined) { this._onward(s); return }
    s.state = 'eat'
    s.until = this.now + this._len(clip)
    this._play(s, clip)
    if (clip === 'burp') {
      // Rolled on every client, so its rolls stay in step; thrown on the host's alone, the gems a thing the room shares.
      const head = this._head(s), kind = GEMS[Math.floor(s.rand() * GEMS.length)]
      if (this.host) this.spilt.push({ kind, count: 1, x: head[0], y: head[1] + this.oy, z: head[2], vx: s.face[0] * 1.2, vy: 1.5, vz: s.face[2] * 1.2 })
    }
  }

  _onward(s) {
    if (s.tame) this._follow(s)
    else { s.state = 'wander'; s.mps = CHIMESKINK.walkPerM * s.size; this._play(s, 'walk') }
  }

  /** A rest: mostly a look about, now and then a tail wag, a push-up or, three times as long, a nap. */
  _pause(s) {
    s.state = 'pause'
    const pick = s.rand()
    s.until = this.now + between(s.rand, CHIMESKINK.pauseS) * (pick < 0.9 ? 1 : 3)
    s.mps = 0
    this._play(s, pick < 0.5 ? 'idle' : pick < 0.7 ? 'tailwag' : pick < 0.9 ? 'pushup' : 'sleep')
  }

  /** Off from player `her`, or null for one not here. */
  _flee(s, her) {
    s.state = 'flee'
    s.from = her === null ? 0 : this._bodyDist(s, her)
    s.stall = 0
    s.lookAt = this.now + between(s.rand, CHIMESKINK.lookS)
    s.startle = 1
    s.mps = CHIMESKINK.fleeMps
    this._play(s, 'run')
  }

  _follow(s) {
    s.state = 'follow'
    s.mps = 0
    this._play(s, 'idle')
  }

  _following(s, herFeet) {
    const C = CHIMESKINK
    const d = Math.hypot(herFeet[0] - s.p[0], herFeet[1] - s.p[1], herFeet[2] - s.p[2])
    s.face = this._toward(s, ...herFeet)
    if (d <= C.followM[1] && (d <= C.followM[0] || s.mps === 0)) {
      s.mps = 0
      this._play(s, 'idle')
      return
    }
    s.h = s.face
    const run = d > C.followRunM
    s.mps = (run ? C.runPerM : C.walkPerM) * s.size
    this._play(s, run ? 'run' : 'walk')
    this._move(s, s.mps * TICK_S)
  }

  /** On about the rock: a drift of the heading, now and then a pause, and (the host's to say) off after a loose gem it comes near. */
  _wander(s) {
    const item = this.host ? this._forage(s) : null
    if (item !== null) { s.state = 'graze'; s.target = item; return }
    if (s.rand() < 0.02) { this._pause(s); return }
    const turn = (s.rand() - 0.5) * 0.5, c = Math.cos(turn), sn = Math.sin(turn)
    const side = [s.n[1] * s.h[2] - s.n[2] * s.h[1], s.n[2] * s.h[0] - s.n[0] * s.h[2], s.n[0] * s.h[1] - s.n[1] * s.h[0]]
    s.h = tangent(s.n, [s.h[0] * c + side[0] * sn, s.h[1] * c + side[1] * sn, s.h[2] * c + side[2] * sn], s.h)
    s.face = s.h
    s.mps = CHIMESKINK.walkPerM * s.size
    this._play(s, 'walk')
    this._move(s, s.mps * TICK_S)
  }

  /** One step of `dist` along the heading, re-seated on the rock, as cave-spiders.js _move: floors, walls and roofs, never water; STUCK_TURNS failed steps in a row sit a wanderer down. */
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
    if (++s.turns >= STUCK_TURNS && s.state === 'wander') { s.turns = 0; this._pause(s) }
  }

  // -- its voice --------------------------------------------------------------

  /** `clip` (walk and run at s.mps), with `cues` to say through it; a loop already playing is left be. */
  _play(s, clip, cues = CUES[clip] ?? null) {
    if (s.clip === clip && !ONE_SHOT.has(clip)) return
    s.clip = clip
    s.clipAt = this.now
    s.cue++
    s.cues = cues
    s.cued = 0
  }

  _cue(s) {
    if (s.cues === null) return
    while (s.cued < s.cues.length && this.now - s.clipAt >= s.cues[s.cued][0]) {
      const [, sound, gain, rate = 1] = s.cues[s.cued++]
      const at = this._ear(s)
      if (sound === 'chime') this._chime(at, { rate: [0.9 * rate, 1.1 * rate], gain: [gain, gain] }, s.tame ? TAME_GAIN : 1)
      else this._sayAt(at, sound, gain, rate)
    }
  }

  /** Its gait's chimes, and a tame one's purr. */
  _ring(s, dt) {
    const quiet = s.tame ? TAME_GAIN : 1
    const R = RING[s.clip] ?? RING.idle
    s.ringIn -= dt
    if (s.ringIn <= 0) {
      s.ringIn = between(this.rand, R.gap)
      this._chime(this._ear(s), R, quiet)
    }
    if (s.tame && this.now < s.purrUntil) {
      s.purrIn -= dt
      if (s.purrIn <= 0) { s.purrIn = CHIMESKINK.purrS; this._sayAt(this._ear(s), 'purr', 0.7, 1) }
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
    return { x: at[0], y: at[1] + this.oy + 0.1, z: at[2] }
  }

  _chime(at, R, quiet) {
    const rand = this.rand
    this.said.push({ sound: CHIMES[Math.floor(rand() * 2)], rule: 'chimeskinkChime', rate: between(rand, R.rate), gain: between(rand, R.gain) * quiet, x: at.x, y: at.y, z: at.z })
  }

  _sayAt(at, sound, gain, rate) {
    this.said.push({ sound: SOUND[sound], rule: 'chimeskinkVoice', rate, gain, x: at.x, y: at.y, z: at.z })
  }

  /** `count` gems out of its shattered coat, each a lump thrown up to land a little off, short of rock, water and drops. */
  _spill(s, count) {
    const x0 = s.p[0] + s.n[0] * 0.15, y0 = s.p[1] + s.n[1] * 0.15, z0 = s.p[2] + s.n[2] * 0.15
    const base = columnAt(this.field, x0, z0, y0)
    const floor = base === null ? y0 : base.floor, drop = Math.max(0, y0 - floor)
    const fly = (SPILL_UP + Math.sqrt(SPILL_UP ** 2 + 2 * GRAVITY * drop)) / GRAVITY
    for (let i = 0; i < count; i++) {
      const a = ((i + s.rand()) / count) * 2 * Math.PI, dx = Math.cos(a), dz = Math.sin(a)
      const want = between(s.rand, SPILL_M)
      let far = 0
      while (far < want) {
        const x = x0 + dx * (far + 0.2), z = z0 + dz * (far + 0.2), col = columnAt(this.field, x, z, y0)
        if (col === null || Math.abs(col.floor - floor) > 0.7 || wet(this.plan, [x, col.floor, z])) break
        far += 0.1
      }
      const mps = far / fly
      this.spilt.push({ kind: GEMS[Math.floor(s.rand() * GEMS.length)], count: 1, x: x0, y: y0 + this.oy, z: z0, vx: dx * mps, vy: SPILL_UP, vz: dz * mps })
    }
    this._sayAt(this._ear(s), 'gem', 0.9, 1)
  }

  // -- the room ---------------------------------------------------------------

  /** Her cut (`which` 0) or feed (1) of `id`, counted for the host. */
  _tally(id, which) {
    const key = caveKey('cq', this.plan.seed, id, this.cave.me)
    let t = this.mine.get(key)
    if (t === undefined) this.mine.set(key, (t = [0, 0]))
    t[which]++
    this.owedTally.add(key)
  }

  /** For CreatureNet: her tallies, catches and releases, and as the host each awake one's anchor when a peer would see it differ, and every RESEND_S. */
  pending(into) {
    if (this.plan === null) return
    const seconds = this.cave.seconds
    for (const key of this.owedTally) {
      const t = this.mine.get(key)
      const a = checkAnchor([key, seconds, 0, 0, 0, 0, 0, 'cut', null, t[0], t[1]], 'Chimeskinks')
      this.anchors.put(a)
      into.push(a)
    }
    this.owedTally.clear()
    for (const a of this.outbox) { this.anchors.put(a); into.push(a) }
    this.outbox.length = 0
    for (const s of this.list) {
      if (!this.announce.has(s) && !(this.host && s.awake)) continue
      const sig = `${s.state} ${s.clip} ${s.clipAt} ${s.tame} ${s.bare} ${s.fed} ${s.queue.join()} ${s.who}`
      if (!this.announce.has(s) && sig === s.sentSig && seconds - s.sentAt < RESEND_S) continue
      s.sentSig = sig
      s.sentAt = seconds
      const a = this._anchor(s, seconds)
      this.anchors.put(a)
      into.push(a)
    }
    this.announce.clear()
  }

  _anchor(s, seconds) {
    let queue = 0
    for (let i = s.queue.length - 1; i >= 0; i--) queue = queue * 5 + QUEUED.indexOf(s.queue[i]) + 1
    if (s.queue.length > 3 || s.queue.some((c) => !QUEUED.includes(c))) throw new Error(`Chimeskinks: an anchor cannot carry the queue ${s.queue}`)
    return checkAnchor([
      caveKey('ck', this.plan.seed, s.id), seconds, snap(s.p[0]), snap(s.p[1]), snap(s.p[2]), snap(this.now - s.clipAt), CLIPS.indexOf(s.clip) + 16 * queue, s.state, null,
      s.rand.s, snap(s.clock), snap(s.until - this.now), snap(s.n[0]), snap(s.n[1]), snap(s.n[2]), snap(s.h[0]), snap(s.h[1]), snap(s.h[2]),
      (s.tame ? 1 : 0) | (s.bare ? 2 : 0) | (s.near ? 4 : 0), s.shaken, s.escapeAt, s.fed, s.who ?? -1, snap(s.lookAt - this.now),
    ], 'Chimeskinks')
  }

  /** For CreatureNet: a peer's anchor or tally, kept for when she enters its cave and landed now if she is in it. */
  apply(a) {
    this.anchors.put(a)
    if (this.plan !== null) this._land(a, false)
  }

  /** Anchor `a` on its Chimeskink, a catch, or a tally counted; `replay` one kept from before she came in. Only the host acts on a tally, and only a fresh one; a host's own sim is the truth, so it takes a live anchor only for one it has not met or one caught. */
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
      for (let n = was[1]; n < a[10]; n++) { s.who = who; this._ate(s, true) }
      return
    }
    if (a[0].startsWith('ct:')) {
      this.taken.add(`${seed}:${id}`)
      if (s !== undefined) { this._release(s); this.list.splice(this.list.indexOf(s), 1) }
      return
    }
    if (this.taken.has(`${seed}:${id}`)) return
    const born = s === undefined
    if (born) this.list.push((s = new Skink(id, a[2], a[3], a[4], [a[12], a[13], a[14]], this.plan.seed)))
    else if (this.host && !replay) return
    const flags = a[18]
    if (this.now < s.guessUntil && (a[21] < s.fed || (s.bare && !(flags & 2)))) return
    this._at(s, _q)
    const was = s.state, fed = s.fed, fresh = !replay && age <= FRESH_S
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
    s.tame = (flags & 1) !== 0
    s.bare = (flags & 2) !== 0
    s.near = (flags & 4) !== 0
    s.shaken = a[19]; s.escapeAt = a[20]; s.fed = a[21]
    s.who = a[22] === -1 ? null : a[22]
    s.lookAt = this.now + a[23] - age
    s.target = null
    s.queue = []
    for (let q = Math.floor(a[6] / 16); q > 0; q = Math.floor(q / 5)) s.queue.push(QUEUED[(q % 5) - 1])
    const clip = CLIPS[a[6] % 16], clipAt = this.now - a[5]
    if (clip !== s.clip || Math.abs(clipAt - s.clipAt) > 0.25) {
      s.clip = clip
      s.clipAt = clipAt
      s.cue++
      s.cues = !fresh || (clip === 'curious' && s.tame) ? null : CUES[clip] ?? null
      s.cued = 0
      // A cue the anchor came in too late for is not said.
      while (s.cues !== null && s.cued < s.cues.length && this.now - s.clipAt > s.cues[s.cued][0] + 0.3) s.cued++
    }
    s.mps = clip === 'walk' ? CHIMESKINK.walkPerM * s.size : clip === 'run' ? (s.state === 'flee' ? CHIMESKINK.fleeMps : CHIMESKINK.runPerM * s.size) : 0
    if (fresh && s.state !== was && (s.state === 'alert' || s.state === 'flinch' || s.state === 'flee')) s.startle = 1
    if (s.fed > fed) s.purrUntil = this.now + CHIMESKINK.purrForS - age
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
    if (s.clip === 'walk') return s.mps > 0 ? s.mps / (CHIMESKINK.walkPerM * s.size) : 1
    if (s.clip === 'run') return s.mps > 0 ? s.mps / (CHIMESKINK.runPerM * s.size) : 1
    return 1
  }

  /** Its glow: startled bright, bare pink. */
  _tint(p, bare, startle) {
    const k = 1 + (STARTLE - 1) * startle
    if (bare) p.tint.setRGB(BARE[0] * k, BARE[1] * k, BARE[2] * k)
    else p.tint.setScalar(k)
  }

  _draw(dt) {
    const her = this.her, near = []
    for (const s of this.list) {
      const dist = Math.hypot(s.p[0] - her.x, s.p[1] - her.y, s.p[2] - her.z)
      s.lod = dist > CHIMESKINK.awakeM ? LOD_RUNGS : critterTier(s.size, dist, s.lod)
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
      if (p.baked) {
        this._tint(p, s.bare, s.startle)
        if (s.clip === 'flinch') reddened(p.tint, redAt(s.clipAt, this.now))
      }
      p.show(s.lod)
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
    for (const h of this.inHand.values()) this._releaseHeld(h)
    this.inHand.clear()
    this.held.removeFromParent()
    for (const m of this.materials) m.dispose()
  }
}
