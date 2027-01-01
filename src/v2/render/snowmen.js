// ---------------------------------------------------------------------------
// THE ABOMINABLE SNOWMEN: one per 20,000 square metres of ground above the snow
// line, wood or open, two to six metres tall, and not one of them moves until
// a player does.
//
// PLACEMENT IS THE WILDLIFE'S: a pure function of position (critters.js
// tileSeed), a seat on the WalkSurface -- so one stands where she could stand,
// off the water, off the crags, out of the trunks -- and above the snow line
// where the wildlife will not go. There is no tether, because a snowman that
// has noticed a player does not stay in its tile: a tile that unloads leaves
// its snowmen LOOSE under their own keys, a follower walking on, and the tile
// that re-enters takes its loose snowman back. A loose one is freed only once
// it is out past the tile horizon, by which time the ladder has dissolved it
// out; nothing is ever switched off.
//
// TIME IS THE ROOM'S CLOCK (sim/score.js, _notes/creature-sync.md): every
// snowman steps at TICK_HZ on absolute ticks of world time, and everything it
// rolls is hashed from its key and a tick, so every client in the room sees the
// same one doing the same thing. A standing one's gesture is closed-form in
// (key, tick): its minute's chain of gestures, rolled from the minute's own
// dice, so a joiner needs no history to know what it is doing.
//
// THE BEHAVIOUR IS FOUR STATES AND A PLAYER'S DISTANCE.
//
//   cower   What one is found doing, at home: crouched and flinching, over and
//           over, at nothing you can see. It faces wherever it faced when the
//           tile rolled it, and it notices her only when she steps inside
//           NOTICE_M of it on the side it faces -- she can walk up behind it --
//           and then it goes LIVE on her: this client is its authority and
//           tells the room (an anchor every ANCHOR_S), and every peer runs the
//           same rule against her relayed head. A peer's snowman notices a
//           player only by that player's anchor, never on its own reading of a
//           lagged head, so no two clients disagree about who it is watching.
//   watch   Turned to its player and keeps turning to them, and beckons, or
//           nods, or points, or shrugs, or just stands and looks. `near` is
//           the closest they have come since it noticed them; the moment they
//           are AWAY_M further off than that, it --
//   follow  -- comes after them: walking when they are close, running when
//           they are not, stopping STANDOFF_M short to gesture again and
//           starting again the moment they open the gap. Ground it cannot
//           cross -- water, a trunk, a face past FOLLOW_SLOPE, which is
//           steeper than she can climb, so no ground she crossed stops it --
//           turns it aside for a DETOUR_S, then it aims at them again; the
//           snow line does not stop it, but a town does. Past FORGET_M (KEEP_UP.m for her
//           while it keeps up with her), inside a town (`inTown`), or the player gone
//           from the room, or (a peer's) no anchor for ANCHOR_STALE_S, it
//           forgets them: the authority sends one last `rejoin` anchor, and --
//   home    -- it walks home the way it followed, skirting what it cannot
//           cross, and cowers there. At the chapter turn (CHAPTER_S) one still
//           on its way is put home, so a joiner past the relay's memory of its
//           anchor lays it where every resident has it.
//
// A GEM HELD UP (jade, ruby, sapphire, diamond) within NOTICE_M, on any side, stops its cowering and
// turns it to her: `gem`, live on her like a watcher but gesturing more wildly the longer it is held (a
// closed-form chain from the tick it began, so a joiner has the same one) and the nearer she is (a
// faster playback). Held within reach of its chest for GIVE_AFTER_S it is taken from her hand (`feed`,
// as the giants'), and the yeti `give`s: turns round SPIN_TURNS times and a half in SPIN_S, back to her,
// then comes round holding a sleigh out for her to take (`takeSleigh`), or sets it on the ground itself
// after HOLD_S. Closed-form in the offer's tick, so peers need only its one anchor; the earliest offer
// (tick, then ticket) is the room's. A lit lantern and a woken drake still win over a gem, and end a give
// with the sleigh set down. Design: design/50-christmas.md.
//
// HER SWORD (singe.js SWORD) costs one SWORD.hp of SINGE.max: it reddens,
// screams and flees, the cutter its authority; at 0 hp it tips over where it
// stands and dissolves (FELL), not to be laid again this session. Its hp and
// when it was last hurt ride in every anchor, so a peer reddens and screams too.
//
// The clips are the human library (tools/creatures/anim/clips/human), every
// one of which starts and ends on the same stance, so any of them chains to any
// other with a FADE_S crossfade and a gesture is always played in whole cycles.
// It turns at TURN_RATE and never snaps, and it makes ground only the way it
// faces, like the wildlife. It is drawn as the wildlife is: a puppet
// (render/puppet.js) standing on the world vertical whatever the ground under
// it does, a mesh near and a marionette far (critters.js critterTier, by its
// OWN height). Its rung is a drawing matter only: a snowman is minded on every rung and past the last.
// ---------------------------------------------------------------------------

import THREE from '../../three-instance.js'
import { lazyLoad } from '../lazy-load.js'
import { lerp, mulberry32 } from '../../sim/mathx.js'
import { CATCH_UP_TICKS, CHAPTER_S, TICK_HZ, TICK_S, chapterOf, hash32, keyHash, stepTo, swing, tickAfter, tickOf } from '../../sim/score.js'
import { CRITTER_GLB, LOD_RUNGS, critterTier, tileSeed, TileQueue, walkTiles } from './critters.js'
import { groundFeet, loadSkinnedAsset, makePuppetMaterials, makeSettledMaterial } from './puppet.js'
import { makePuppet } from './baked-puppet.js'
import { giftClips } from './arm-clips.js'
import { KEEP_UP, headway } from '../keep-up.js'
import { FELL, SINGE, SWORD, recut, redAt, reddened, touches } from '../singe.js'

export const TILE = 32
export const RADIUS = 96
// Snowmen per square metre of ground above the snow line: one per 20,000.
export const DENSITY = 1 / 20000
// One or two are expected in RADIUS; every one of them is in sight, so there is a puppet a slot.
export const MAX = 16
export const PUPPETS = 16

// How tall one is, rolled evenly between the two.
export const SIZE_M = [2, 6]
// Ground one is not placed on: steeper than this, or anywhere under the snow line.
export const MAX_SLOPE = (35 * Math.PI) / 180
// Ground a following one will not step onto. Past her own limit (player.js
// LOCOMOTION.maxSlopeDeg, 50), read over the same 1.5 m the walk surface's
// normalAt spans, so a shelf she walked over never stands between them.
export const FOLLOW_SLOPE = (55 * Math.PI) / 180
// She is noticed only inside a half-disc of this radius AHEAD of a cowering snowman; behind or beside it she can stand at arm's length.
export const NOTICE_M = 10
// A watching snowman follows once its player is this much further off than the closest they came.
export const AWAY_M = 3
// A following snowman stops this short of its player, and sets off again once they are RESUME_M past that.
export const STANDOFF_M = 4
export const RESUME_M = 1.5
// Beyond this it runs rather than walks after them.
export const RUN_M = 12
// Beyond this, in any state, it forgets them.
export const FORGET_M = 80
// Within this of home a walker home is home.
export const HOME_M = 1
// Her carrying a lit lantern (`glow`) within NOTICE_M, on any side, it screams and runs from her FLEE_S, then walks home.
export const FLEE_S = 10
// A woken bone drake (bone-drakes.js `awake`, in `dreads`) within DREAD_M, on any side, and it screams and runs DREAD_RUN_M straight
// from it, forgetting her, then cowers where it stopped. Closed in the tick sim from its 'dread' anchor, whose `near` is the bearing.
export const DREAD_M = 15
export const DREAD_RUN_M = 80
const SCREAM_RATE = 0.55
// How long a blocked probe turns it off its line before it aims at its mark again, and how long a clear line must run before it may pick the other side to skirt by -- so a lake is gone round one way, not dithered at.
const DETOUR_S = 1.5
const SIDE_S = 4
// A live snowman's authority sends its anchor this often; a peer's snowman with none this old forgets its player.
export const ANCHOR_S = 1
export const ANCHOR_STALE_S = 3
// Over which a peer's snowman wears off the error an anchor finds in it.
export const CORRECT_S = 1

// Radians a second a body may swing.
export const TURN_RATE = 1.4
// Body heights ahead the next step is tested at, and every how many ticks, staggered across the snowmen by key.
const AHEAD = 0.75
const PROBE_EVERY = 3
// Frames between a standing puppet's foot re-plants, staggered by slot.
const REPLANT_EVERY = 6
// Seconds one clip takes to give way to the next.
const FADE_S = 0.25

// What a cowering snowman does, by weight, and how many cycles of it; `idle` between is a still crouch's worth of standing.
export const COWER_ACTS = [['cower', 7], ['recoil', 2], ['idle', 1]]
const COWER_CYCLES = [1, 3]
// What a watching one does, by weight -- a stare, or a gesture at its player -- and how long a stare holds.
export const WATCH_ACTS = [['idle', 4], ['beckon', 4], ['talk-gesture', 2], ['talk-point', 2], ['talk-nod', 1], ['talk-shrug', 1]]
const STARE_S = [2, 5]
// A standing snowman's gestures are chained per segment this long, the segment's last cut at its end; each table has its own dice.
const GESTURE_SEG_S = 60
const GRID_TICKS = GESTURE_SEG_S * TICK_HZ
// The modes an anchor may carry.
const MODES = new Set(['watch', 'follow', 'flee', 'rejoin', 'dead', 'dread', 'gem', 'give', 'gave'])
// [key, T, x, y, z, heading, -1, mode, by, near, hp, hurtAt, sinceTick, ticket, h0]: the last three are a gem's or a give's start tick, the give's ticket and its first heading, null otherwise.
export const ANCHOR_LEN = 15
const TABLE_ID = new Map([[COWER_ACTS, 1], [WATCH_ACTS, 2]])

// Every clip the shipped file must carry; the layer plays these, the file carries the whole human library.
export const CLIPS = ['idle', 'walk', 'run', 'cower', 'recoil', 'beckon', 'talk-gesture', 'talk-point', 'talk-nod', 'talk-shrug', 'wave']
// The snowman's own on top: holding out the sleigh it made.
export const SNOWMAN_CLIPS = [...CLIPS, 'offer']
// The clips whose two feet stay put, so a standing one's feet are put on the
// ground under each (puppet.js FootIK). Measured off the shipped clips: a
// recoil steps a foot back, and no gait is planted.
export const PLANTED = new Set(['idle', 'cower', 'beckon', 'talk-gesture', 'talk-point', 'talk-nod', 'talk-shrug', 'wave', 'offer'])

// The gems a held-up thing may be.
export const GEM_KINDS = ['jade', 'ruby', 'sapphire', 'diamond']
// Seconds a gem held up takes to bring it to its most frantic, and its playback-rate gain at that: 1 + GEM_RATE_GAIN.
export const GEM_RAMP_S = 8
export const GEM_RATE_GAIN = 1.2
// A gem out of sight this long and it settles back to watching.
export const GEM_LOSE_S = 1.5
// A gem is taken once it has been held up this long and is within GIVE_REACH of the chest: `a + b * size` metres.
export const GIVE_AFTER_S = 1.5
export const GIVE_REACH = [0.9, 0.25]
// The give: turns round SPIN_TURNS times and then a half more, back to the player, over SPIN_S; comes round to face them over BACK_S holding the sleigh out; holds it HOLD_S, then sets it down.
export const SPIN_TURNS = 3
export const SPIN_S = 4
export const BACK_S = 1.6
export const HOLD_S = 60
export const SPIN_ANGLE = (2 * SPIN_TURNS + 1) * Math.PI
// Sleigh carried: its length in metres is this fraction of the yeti's height.
export const SLEIGH_LEN = 0.5
// A voice older than this when it is stepped is a replay and is not said.
const SAY_S = 1
const GIVE_CLIPS = { spin: 'wave', hold: 'offer' }
const GEM_ACTS = (f) => [['idle', 3 * (1 - f) + 0.2], ['beckon', 3 + 3 * f], ['talk-point', 1 + 3 * f], ['talk-gesture', 2], ['wave', 0.5 + 2 * f], ['talk-nod', 1 - f + 0.2], ['talk-shrug', 0.6 * (1 - f)]]
const smooth = (u) => { const x = Math.min(1, Math.max(0, u)); return x * x * (3 - 2 * x) }
const r4 = (v) => Math.round(v * 1e4) / 1e4

const between = (rand, [lo, hi]) => lo + (hi - lo) * rand()
const ticksOf = (s) => Math.max(1, Math.round(s * TICK_HZ))
/** One name out of (name, weight) pairs. */
function weighted(rand, pairs) {
  let roll = rand() * pairs.reduce((sum, p) => sum + p[1], 0)
  for (const [name, w] of pairs) if ((roll -= w) < 0) return name
  return pairs[pairs.length - 1][0]
}

const UP = new THREE.Vector3(0, 1, 0)
const _quat = new THREE.Quaternion()
const _pos = new THREE.Vector3()
const _scl = new THREE.Vector3()
const _mat = new THREE.Matrix4()
const _fall = new THREE.Matrix4()
const _trunk = { x: 0, z: 0, r: 0 }
const _norm = { x: 0, y: 1, z: 0 }
const _gesture = { clip: '', start: 0, end: 0 }
const _her = { x: 0, y: 0, z: 0, by: null }

/**
 * The shipped snowman (tools/creatures/ship-biped.mjs): the ladder, the
 * skeleton, the clips and the colour map as render/puppet.js wants them, plus
 * the shipper's `biped` extras spread on top -- the turned body's height, which
 * is what a snowman's size is measured against, and each gait's ground speed in
 * the file's own units.
 */
export async function loadBipedGlb(url, clips = CLIPS) {
  const asset = await loadSkinnedAsset(url, { clips, extras: 'biped' })
  if (!(asset.extras.height > 0)) throw new Error(`${url}: no turned height in its extras -- re-ship it`)
  if (asset.extras.legs?.length !== 2) throw new Error(`${url}: no two legs in its extras -- re-ship it`)
  return { ...asset, ...asset.extras }
}

export class Snowmen {
  /**
   * @param height  V2Height: snowLineAt
   * @param water   WaterSurfaces: isSubmerged
   * @param opts.walk   WalkSurface: heightAt, normalAt, obstacleAt. The ground she walks is the ground they walk.
   * @param opts.asset  a loaded asset, for a gate; the world fetches the GLB
   */
  constructor(scene, height, water, { seed = 1, walk, asset = null } = {}) {
    if (!height || typeof height.snowLineAt !== 'function') throw new Error('Snowmen needs a height field with snowLineAt')
    if (!water || typeof water.isSubmerged !== 'function') throw new Error('Snowmen needs WaterSurfaces, for isSubmerged')
    if (!walk || typeof walk.heightAt !== 'function' || typeof walk.normalAt !== 'function' || typeof walk.obstacleAt !== 'function') {
      throw new Error('Snowmen needs the WalkSurface, for heightAt, normalAt and obstacleAt')
    }
    this.height = height
    this.water = water
    this.walk = walk
    this.seed = seed
    this.glow = false
    // Whether she holds a sword, which it flees as it does the lantern.
    this.sword = false
    // (x, z) -> whether that is in a town, where one watching or following a player forgets them; null with no towns. Pure in position, like seat.
    this.inTown = null
    // The woken bone drakes this frame, each with x and z: what it dreads.
    this.dreads = []
    // Its scream as it flees, for the ear: { sound, rule, rate, x, y, z } (voices).
    this.said = []

    this.batch = new THREE.Group()
    this.batch.name = 'v2-snowmen'
    scene.add(this.batch)
    // ONE settled material for the lot and a fade pair per puppet, so a frame of
    // drawn snowmen is one material change and not one each; no snowman wears a
    // colour of its own, and puppet.js makePuppetMaterials says why. `materials`
    // is the flat list the world's lighting patches.
    this.plain = makeSettledMaterial('snowmen')
    this.materials = [this.plain]
    this.puppetMats = []
    for (let i = 0; i < PUPPETS; i++) {
      const mats = makePuppetMaterials('snowmen', this.plain)
      this.puppetMats.push(mats)
      this.materials.push(mats.in, mats.out)
    }
    this.slots = []
    for (let i = 0; i < MAX; i++) {
      this.slots.push({
        id: i, tile: null, key: '', hash: 0, loose: false,
        // The pose the frame draws, between the last tick's (s) and the one before it (l).
        x: 0, y: 0, z: 0, heading: 0, sx: 0, sy: 0, sz: 0, sh: 0, lx: 0, ly: 0, lz: 0, lh: 0,
        homeX: 0, homeZ: 0, homeHeading: 0, aim: 0, size: 1, k: 1, fleeEnd: 0, fell: 0,
        // cower, watch, follow, flee, home or dead (since `fell`); the tick record (sim/score.js stepTo) and the tick this chapter turns on.
        state: 'cower', rec: { tick: 0, alpha: 1, at: 0 }, turnTick: 0,
        // Live on a player: { by, anchor, sendTick, near, ex, ez, eh }; the dice of a follower's detours (live or home).
        live: null, rand: null,
        // The probe's last answer, ticks left of a turn off a blocked line, the side it turns to, and how many ticks the line has been clear.
        blocked: false, detour: 0, side: 1, clear: Infinity,
        // The clip playing and the ticks it started and ends on, so a puppet taken mid-step joins the clip where it already is, and `cycle` the clip's own length, for the ear's footfall clock. `cue` counts steps.
        clip: 'cower', stepStart: 0, stepEnd: 0, cycle: 0, cue: 0, speed: 0,
        // The clip's playback rate: the step's own (a gem's frenzy) and a live nearness on top, drawing only.
        rate: 1, eager: 1,
        // A clip played over what it is doing, `{ clip, cue, T, till }` or null, and the tick it stands still until (beast-gifts.js).
        act: null, standTill: -Infinity,
        // A gem's first tick; the give { by, since, ticket, h0, rev } in hand or null; and whether the sleigh is out, its world matrix and its length (carried()).
        gemSince: 0, give: null, carrying: false, carry: new THREE.Matrix4(), carryLen: 0,
        lod: LOD_RUNGS, puppet: null,
      })
    }
    this.free = this.slots.slice()
    this.puppets = []
    this.freePuppets = []
    this.asset = null
    this.durations = null

    this.tiles = new Map()
    this.later = null
    // The last update's world second, for a tile the build budget enters between updates.
    this.now = NaN
    // Snowmen whose tile unloaded while they were away from home.
    this.loose = []
    this.frame = 0
    this.loaded = false
    this.overflow = 0
    this.starved = 0
    this.replayed = 0
    this.behind = 0

    // Her head, and the peers' heads this frame, as update() was given them.
    this.hx = 0; this.hy = 0; this.hz = 0
    // Her, as one following her keeps up (keep-up.js) and forgets her past KEEP_UP.m; null and it forgets her past FORGET_M.
    this.her = null
    // While she is underground, the cave's apron { x, y, z }, where one following her waits; null above ground.
    this.wait = null
    this.peers = []
    // Everything in every hand this frame (hands.js lures) and the one that takes one from her hand, `feed(lure)` its record or null (hands.eatLure(lure, 'yeti')).
    this.lures = []
    this.feed = null
    // The one roll a client makes alone: the ticket that settles two offers on one tick.
    this.rollTicket = () => Math.floor(Math.random() * 2 ** 30)
    // Sleigh set-downs owed to the world ({ key, x, y, z, yaw }, dropped()) and gems this client's offer lost the race with ({ key, kind }, refunded()).
    this.sleighs = []
    this.refunds = []
    // The room's latest anchor per key, and the anchors this client owes it.
    this.anchored = new Map()
    this.outbox = []
    // Her swung blade's points (SWORD), set by the caller; when each snowman was last cut; and each one hurt, { hp, at }, from her cuts and the room's anchors.
    this.blades = []
    this.cuts = new Map()
    this.scars = new Map()

    if (asset) {
      this.setAsset(asset)
      this.ready = Promise.resolve(true)
    } else {
      this.lazy = lazyLoad(() => this.load())
      this.ready = this.lazy.ready
    }
  }

  async load() {
    this.setAsset(giftClips(await loadBipedGlb(CRITTER_GLB.snowman, SNOWMAN_CLIPS)))
    return true
  }

  setAsset(asset) {
    this.asset = asset
    this.durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
    this.plain.map = asset.map
    this.plain.needsUpdate = true
    for (const mats of this.puppetMats) {
      for (const m of [mats.in, mats.out]) {
        m.map = asset.map
        m.needsUpdate = true
      }
      this.puppets.push(makePuppet(asset, mats, { clipFade: FADE_S }))
    }
    this.freePuppets = this.puppets.slice()
    this.loaded = true
  }

  /**
   * The ground at (x, z) a snowman may stand on, or null: the walk surface,
   * dry, clear of a trunk, and no steeper than MAX_SLOPE when `placing` -- when
   * it must be above the snow line too -- or FOLLOW_SLOPE when a walker is
   * looking ahead. A walking snowman is held to neither the snow nor the
   * gentle ground it was laid on.
   */
  seat(x, z, placing = false) {
    const y = this.walk.heightAt(x, z)
    if (this.water.isSubmerged(x, z, y)) return null
    if (placing && y < this.height.snowLineAt(x, z)) return null
    if (this.walk.obstacleAt(x, z, _trunk)) return null
    this.walk.normalAt(x, z, undefined, _norm)
    if (Math.acos(Math.min(1, _norm.y)) > (placing ? MAX_SLOPE : FOLLOW_SLOPE)) return null
    return y
  }

  _enter(tx, tz, now) {
    const rand = mulberry32(tileSeed(tx, tz, this.seed))
    const t = { tx, tz, animals: [] }
    const want = DENSITY * TILE * TILE
    const n = Math.floor(want) + (rand() < want % 1 ? 1 : 0)
    for (let i = 0; i < n; i++) {
      // Everything is rolled before anything is skipped, so a tile lays the same snowmen whatever it did last time.
      const x = (tx + rand()) * TILE
      const z = (tz + rand()) * TILE
      const size = between(rand, SIZE_M)
      const heading = rand() * Math.PI * 2
      const key = `sn:${tx},${tz},${i}`
      // The snowman this tile let out when it last unloaded is still about: the tile takes it back where it stands.
      const held = this.loose.findIndex((l) => l.key === key)
      if (held >= 0) {
        const c = this.loose[held]
        this.loose.splice(held, 1)
        c.loose = false
        c.tile = t
        t.animals.push(c)
        continue
      }
      if (this._gone(key, now)) continue
      if (this.seat(x, z, true) === null) continue
      const c = this.free.pop()
      if (!c) { this.overflow++; continue }
      c.tile = t
      c.key = key
      c.hash = keyHash(key)
      c.loose = false
      c.homeX = x
      c.homeZ = z
      c.homeHeading = heading
      c.size = size
      c.k = size / this.asset.height
      c.lod = LOD_RUNGS
      c.puppet = null
      c.act = null
      c.standTill = -Infinity
      this._replace(c, now)
      t.animals.push(c)
    }
    return t
  }

  /** A tile gone: every snowman on it let loose, so one still in sight is dissolved by the ladder rather than switched off with its tile. */
  _leave(t) {
    for (const c of t.animals) {
      c.tile = null
      c.loose = true
      this.loose.push(c)
    }
    t.animals.length = 0
  }

  _free(c) {
    this._releasePuppet(c)
    c.tile = null
    c.loose = false
    c.key = ''
    this.free.push(c)
  }

  /** Hand the tile enters to a BuildScheduler (critters.js TileQueue), each held while her eyes are over RADIUS from it. */
  schedule(scheduler, opts) {
    TileQueue.schedule(this, scheduler, TILE, RADIUS, (tx, tz) => this._enter(tx, tz, this.now), opts)
  }

  /** Rebuild every tile around (cx, cz) at world time `now`. Boot, and whenever the ground moves under her. */
  place(cx, cz, now) {
    if (!Number.isFinite(now)) throw new Error(`Snowmen.place needs the world time, got ${now}`)
    for (const t of this.tiles.values()) this._leave(t)
    this.tiles.clear()
    if (this.later) this.later.clear()
    for (const c of this.loose) this._free(c)
    this.loose.length = 0
    this.overflow = 0
    if (!this.loaded) return
    walkTiles(this.tiles, cx, cz, TILE, RADIUS, (tx, tz) => this._enter(tx, tz, now), (t) => this._leave(t))
  }

  get stats() {
    const states = { cower: 0, watch: 0, gem: 0, give: 0, follow: 0, flee: 0, home: 0, dead: 0 }
    for (const c of this.slots) if (c.tile || c.loose) states[c.state]++
    return { alive: MAX - this.free.length, states, loose: this.loose.length, puppets: this.puppets.length - this.freePuppets.length, tiles: this.tiles.size, overflow: this.overflow, starved: this.starved, replayed: this.replayed, behind: this.behind }
  }

  /**
   * Every snowman drawn this frame, for the ear (audio/ambience.js): the slots
   * themselves, with x, y, z, size, clip, cycle and speed on them, `speed > 0`
   * meaning it is walking or running. A hidden layer is frozen and lists
   * nothing; nor does one past its last rung.
   */
  bodies(into) {
    if (!this.batch.visible) return into
    for (const c of this.slots) if ((c.tile !== null || c.loose) && c.lod < LOD_RUNGS) into.push(c)
    return into
  }

  /** Whether `c`, of an earlier bodies(), would be in one now (ambience.js _listed). */
  heard(c) {
    return this.batch.visible && (c.tile !== null || c.loose) && c.lod < LOD_RUNGS
  }

  // -------------------------------------------------------------------------
  // Placing: at home, or where the room's anchor has it.
  // -------------------------------------------------------------------------

  /** The body put at a pose, standing, the tick before it the same, its ground read. */
  _place(c, x, z, heading) {
    c.sx = c.lx = c.x = x
    c.sz = c.lz = c.z = z
    c.sh = c.lh = c.heading = c.aim = heading
    c.sy = c.ly = c.y = this.walk.heightAt(x, z)
  }

  /** The snowman placed afresh at `now`: where the room's anchor has it when there is one from this chapter, else at home. Birth, and a body too long unstepped to replay (a clock skip): its player forgotten. */
  _replace(c, now) {
    c.live = null
    c.rand = null
    c.give = null
    c.carrying = false
    const k = tickOf(now)
    c.rec.at = k
    c.turnTick = tickAfter(chapterOf(now, c.key).start + CHAPTER_S)
    const anchor = this.anchored.get(c.key)
    if (anchor && (anchor[1] >= chapterOf(now, c.key).start || anchor[7] === 'dead')) {
      this._fromAnchor(c, anchor, now)
    } else {
      this._place(c, c.homeX, c.homeZ, c.homeHeading)
      c.rec.tick = k
      this._cower(c, k)
    }
  }

  /** The snowman put where the room's anchor has it at the anchor's time, the ticks since replayed: live on its player while the anchor is fresh; else walking home (a live anchor gone stale, from ANCHOR_STALE_S after it, when every client gave the player up). */
  _fromAnchor(c, anchor, now) {
    const [, T, x, , z, heading, , mode, by, near, , at, since, ticket, h0] = anchor
    this._place(c, x, z, heading)
    c.give = null
    c.carrying = false
    if (!MODES.has(mode)) throw new Error(`Snowmen: no anchor mode ${mode}`)
    if (mode === 'dead') {
      c.rec.tick = tickOf(now)
      this._dead(c, at, now)
      return
    }
    if (mode === 'dread') {
      c.rec.tick = Math.min(tickOf(T), tickOf(now))
      this._dread(c, c.rec.tick, near, now - T < ANCHOR_STALE_S)
      return
    }
    if (mode === 'give') {
      c.rec.tick = Math.min(tickOf(T), tickOf(now))
      this._beginGive(c, by, since, ticket, h0, c.rec.tick)
      c.live.anchor = anchor
      return
    }
    if (mode !== 'rejoin' && mode !== 'gave' && now - T < ANCHOR_STALE_S) {
      c.rec.tick = tickOf(T)
      this._golive(c, mode, by, c.rec.tick, near, since)
      c.live.anchor = anchor
      return
    }
    const from = mode === 'rejoin' || mode === 'gave' ? tickOf(T) : tickOf(T + ANCHOR_STALE_S)
    c.rec.tick = Math.min(from, tickOf(now))
    this._goHome(c, from)
  }

  /**
   * An anchor heard from the room, `[key, T, x, y, z, heading, -1, mode, by,
   * near, hp, hurtAt]`, `by` the client it came from (null for this client's
   * own, which is ignored). Its hurt is kept whether or not the snowman is laid.
   * On one that is, a live anchor puts a snowman not yet live where the anchor
   * has it, live on that client's player, and nudges one already live; a follow
   * anchor sets a watcher after them; a rejoin anchor sets it walking home from
   * the anchor's pose and time; a dead one lays it down there; a dread one
   * (`near` its bearing) runs it from there, the earlier of two dreads winning. One this client
   * is the authority for (two players stepped in front of it in the same
   * instant) keeps its own player, unless the anchor brings a newer hurt: the
   * cutter takes it.
   */
  apply(anchor, now) {
    const [key, T, , , , , , mode, by, near, hp, at, since, ticket, h0] = anchor
    if (!Number.isFinite(T)) throw new Error(`Snowmen: an anchor with no time: ${JSON.stringify(anchor)}`)
    if (by === null) return
    if (!MODES.has(mode)) throw new Error(`Snowmen: no anchor mode ${mode}`)
    if (anchor.length !== ANCHOR_LEN) throw new Error(`Snowmen: an anchor of ${anchor.length} fields, not ${ANCHOR_LEN}: ${JSON.stringify(anchor)}`)
    if (mode !== 'rejoin' && mode !== 'dead' && !Number.isFinite(near)) throw new Error(`Snowmen: a live anchor with no nearest: ${JSON.stringify(anchor)}`)
    if ((mode === 'gem' || mode === 'give' || mode === 'gave') && !Number.isInteger(since)) throw new Error(`Snowmen: a ${mode} anchor with no start tick: ${JSON.stringify(anchor)}`)
    if ((mode === 'give' || mode === 'gave') && !(Number.isInteger(ticket) && Number.isFinite(h0))) throw new Error(`Snowmen: a ${mode} anchor with no ticket or first heading: ${JSON.stringify(anchor)}`)
    this.anchored.set(key, anchor)
    const was = this.scars.get(key)
    const hurt = at !== null && !(was && was.at >= at)
    if (hurt) this.scars.set(key, { hp, at })
    const c = this.slots.find((s) => s.key === key && (s.tile !== null || s.loose))
    if (!c || c.state === 'dead' || (c.live && c.live.by === null && !hurt && mode !== 'dread' && mode !== 'give' && mode !== 'gave')) return
    if (mode === 'dead') { this._fromAnchor(c, anchor, now); return }
    // From a chapter gone: the snowman has been home since its turn.
    if (T < chapterOf(now, key).start) return
    // Two offers: the earlier tick is the room's, a tie going to the lower ticket. This client's own loses its gem.
    if (mode === 'give') {
      const g = c.give
      if (g !== null) {
        if (g.since === since && g.ticket === ticket) return
        if (since > g.since || (since === g.since && ticket > g.ticket)) return
        if (g.by === null) this.refunds.push({ key, kind: g.kind })
      }
      this._fromAnchor(c, anchor, now)
      return
    }
    // Taken, or set down: the same give only.
    if (mode === 'gave') {
      if (c.give !== null && c.give.since === since && c.give.ticket === ticket) this._fromAnchor(c, anchor, now)
      return
    }
    // Two clients' dreads of one drake: the earlier is the room's.
    if (mode === 'dread') {
      if (c.state === 'dread' && c.dreadAt <= T) return
      this._fromAnchor(c, anchor, now)
      return
    }
    if (!c.live || mode === 'rejoin' || c.live.by === null) {
      c.live = null
      this._fromAnchor(c, anchor, now)
      return
    }
    const live = c.live
    live.anchor = anchor
    live.by = by
    // The error against the anchor, taken now, worn off over CORRECT_S: the anchor's pose itself is a relay's latency old, a running snowman metres past it already.
    live.ex = anchor[2] - c.sx
    live.ez = anchor[4] - c.sz
    live.eh = swing(c.sh, anchor[5])
    if (mode === 'follow' && c.state === 'watch') this._follow(c, tickOf(now))
    if (mode === 'watch' && c.state === 'gem') this._watch(c, tickOf(now))
    if (mode === 'gem' && (c.state === 'watch' || c.state === 'follow')) this._gem(c, tickOf(now), since)
    if (mode === 'flee' && c.state !== 'flee') this._flee(c, tickOf(now))
    else if (hurt && now - at < SINGE.pulse) this._scream(c)
  }

  // -- what it takes from a hand (beast-gifts.js) --------------------------------

  _holder(c) { return { key: c.key, c, layer: this, puppet: c.puppet, x: c.x, y: c.y, z: c.z, size: c.size, heading: c.heading, dy: 0 } }
  holders(into) {
    for (const t of this.tiles.values()) for (const c of t.animals) if (c.puppet !== null) into.push(this._holder(c))
    for (const c of this.loose) if (c.puppet !== null) into.push(this._holder(c))
  }
  holder(key) {
    if (!key.startsWith('sn:')) return null
    for (const t of this.tiles.values()) for (const c of t.animals) if (c.key === key) return this._holder(c)
    const c = this.loose.find((l) => l.key === key)
    return c === undefined ? null : this._holder(c)
  }
  /** The gems are for the sleigh. */
  wants(kind) { return !GEM_KINDS.includes(kind) }
  handsOff(c) { return c.state === 'give' || c.state === 'flee' || c.state === 'dread' || c.state === 'dead' }
  speaks(c) { return c.live === null || c.live.by === null }
  grasp(c, clip, T, s) {
    c.act = { clip, cue: Math.round(T * 1000), T, till: T + s }
    c.standTill = tickOf(T + s)
  }
  /** It grunts at a thing taken or let fall; robbed, it screams or grumbles and points. */
  remark(c, what, roll) {
    if (this.handsOff(c)) return
    if (what !== 'robbed') { this._say(c, tickOf(this.now), what === 'take' ? 'interest' : 'effort'); return }
    const cross = roll < 0.5
    this.grasp(c, cross ? 'recoil' : 'talk-point', this.now, cross ? this.durations.recoil : 1.6)
    if (cross) this._scream(c)
    else this._say(c, tickOf(this.now), 'effort')
  }

  /** Its screams since the last call, moved into `into`. */
  voices(into) {
    for (const v of this.said) into.push(v)
    this.said.length = 0
    return into
  }

  /**
   * A voice of this yeti at tick `k`, for voices(): `kind` 'interest' (a grunt at a gem), 'frantic' (quick, higher), 'delight' (a squeal at the offer, the sleigh held out and its taking) or 'effort' (a grunt at each turn). All are sounds the game already ships, pitched down by `rate`: the leafkin's chatter and squeal-delight, the deer's grunt. A replayed tick says nothing.
   */
  _say(c, k, kind) {
    if (!(this.now - k * TICK_S < SAY_S)) return
    const n = 1 + (c.hash + k) % 4
    const say = { interest: ['leafkinChatter' + n, 0.5, 0.7], frantic: ['leafkinChatter' + n, 0.8, 0.9], delight: ['leafkinSqueal', 0.5, 1], effort: ['deerGrunt', 0.5, 1] }[kind]
    this.said.push({ sound: say[0], rule: 'giantScream', rate: say[1], gain: say[2], kind, at: k * TICK_S, x: c.sx, y: c.sy + c.size * 0.8, z: c.sz })
  }

  /** The anchors this client owes the room since the last call, moved into `into`. */
  pending(into = []) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
    return into
  }

  /** This snowman's anchor at tick `k`, owed to the room, and kept as the room's latest for it, so that put to sleep and woken again it resumes as its peers have it. */
  _owe(c, k, mode, near = c.live ? c.live.near : 0, g = c.give) {
    const scar = this.scars.get(c.key)
    const given = mode === 'give' || mode === 'gave'
    const anchor = [c.key, k * TICK_S, c.sx, c.sy, c.sz, c.sh, -1, mode, null, near, scar ? scar.hp : SINGE.max, scar ? scar.at : null, mode === 'gem' ? c.gemSince : given ? g.since : null, given ? g.ticket : null, given ? g.h0 : null]
    this.outbox.push(anchor)
    this.anchored.set(c.key, anchor)
  }

  // -------------------------------------------------------------------------
  // What a snowman is doing.
  // -------------------------------------------------------------------------

  /** The player this snowman is live on: her for `by` null, else the peer under that id; null once they are gone from the room. */
  _player(by) {
    if (by === null) { _her.x = this.hx; _her.y = this.hy; _her.z = this.hz; return _her }
    for (const p of this.peers) if (p.by === by) return p
    return null
  }

  /** A player's distance from the body's tick pose, and the heading that faces them. */
  _dist(c, p) { return Math.sqrt((p.x - c.sx) ** 2 + (p.y - c.sy) ** 2 + (p.z - c.sz) ** 2) }
  _toward(c, x, z) { return Math.atan2(-(z - c.sz), x - c.sx) }

  /** Cowering where it stands, facing wherever it faces, from tick `k`. */
  _cower(c, k) {
    c.state = 'cower'
    c.live = null
    c.rand = null
    this._clearDetour(c)
    this._gesture(c, COWER_ACTS, k)
  }

  /** Live on `by`'s player from tick `k` in `mode`, `near` the closest they have come. `by` null is her, which makes this client the authority, owing the room its anchors from this tick; a peer's is nudged by the error `ex, ez, eh` its anchors find. */
  _golive(c, mode, by, k, near, since = k) {
    c.live = { by, anchor: null, sendTick: k + ticksOf(ANCHOR_S), near, ex: 0, ez: 0, eh: 0 }
    c.way = headway()
    c.rand = mulberry32(hash32(c.hash, k, 2))
    this._clearDetour(c)
    if (mode === 'follow') this._follow(c, k)
    else if (mode === 'flee') this._flee(c, k)
    else if (mode === 'gem') this._gem(c, k, since)
    else this._watch(c, k)
    if (by === null) this._owe(c, k, mode)
  }

  /** Running from its player from tick `k` for FLEE_S, screaming as it starts. */
  _flee(c, k) {
    this._endGive(c, k, true)
    c.state = 'flee'
    c.fleeEnd = k + ticksOf(FLEE_S)
    this._clearDetour(c)
    this._play(c, 'run', k, Infinity)
    this._scream(c)
  }

  /** Running DREAD_RUN_M along `bearing` from tick `k`, its player forgotten, screaming as it starts if `cry`. */
  _dread(c, k, bearing, cry) {
    this._endGive(c, k, true)
    c.state = 'dread'
    c.live = null
    c.dreadAt = k * TICK_S
    c.dreadH = bearing
    c.rand = mulberry32(hash32(c.hash, k, 4))
    this._clearDetour(c)
    this._play(c, 'run', k, Infinity)
    c.dreadEnd = k + ticksOf(DREAD_RUN_M / c.speed)
    if (cry) this._scream(c)
  }

  /** The nearest woken drake within DREAD_M of it, flat, or null. */
  _dreaded(c) {
    let best = null, bd = DREAD_M * DREAD_M
    for (const d of this.dreads) {
      const d2 = (d.x - c.sx) ** 2 + (d.z - c.sz) ** 2
      if (d2 <= bd) { bd = d2; best = d }
    }
    return best
  }

  _scream(c) {
    this.said.push({ sound: 'leafkinScream', rule: 'giantScream', rate: SCREAM_RATE, x: c.sx, y: c.sy + c.size * 0.8, z: c.sz })
  }

  /** Whether her blade is in it at tick `k` and it may be cut again: if so, hurt. */
  _cut(c, k) {
    if (!touches(this.blades, c.sx, c.sy, c.sz, c.size) || !recut(this.cuts, c.key, k * TICK_S)) return false
    this._hurt(c, k, SWORD.hp)
    return true
  }

  /** Her arrow for `hp` in the snowman keyed `key`. */
  shot(key, hp) {
    const c = this.slots.find((s) => s.key === key && (s.tile !== null || s.loose))
    if (c !== undefined && c.state !== 'dead') this._hurt(c, c.rec.tick, hp)
  }

  /** `amount` hp the worse at tick `k`, and fleeing her, this client its authority; at 0 hp, dead. */
  _hurt(c, k, amount) {
    const now = k * TICK_S
    const was = this.scars.get(c.key)
    const hp = Math.max(0, (was ? was.hp : SINGE.max) - amount)
    this.scars.set(c.key, { hp, at: now })
    if (hp === 0) {
      this._dead(c, now, now)
      this._owe(c, k, 'dead')
    } else if (c.live && c.live.by === null && c.state === 'flee') {
      c.fleeEnd = k + ticksOf(FLEE_S)
      this._scream(c)
      this._owe(c, k, 'flee')
      c.live.sendTick = k + ticksOf(ANCHOR_S)
    } else {
      this._golive(c, 'flee', null, k, Math.hypot(this.hx - c.sx, this.hz - c.sz))
    }
  }

  /** Down at 0 hp, felled at `at`: crouched where it stands, tipping over in the draw, a scream if the blow is fresh at `now`. */
  _dead(c, at, now) {
    this._endGive(c, tickOf(at), true)
    c.state = 'dead'
    c.fell = at
    c.live = null
    this._clearDetour(c)
    this._play(c, 'cower', tickOf(at), Infinity)
    if (now - at < SINGE.pulse) this._scream(c)
  }

  /** Whether the snowman `key` fell longer than FELL.lie ago, and is never laid again. */
  _gone(key, now) {
    const scar = this.scars.get(key)
    return scar !== undefined && scar.hp === 0 && now - scar.at >= FELL.lie
  }

  /** The nearest gem in her hands within NOTICE_M of it, or null. */
  _gemNear(c) {
    let best = null, bd = NOTICE_M
    for (const l of this.lures) {
      if (l.by !== null || !GEM_KINDS.includes(l.kind)) continue
      const d = Math.hypot(l.x - c.sx, l.y - c.sy, l.z - c.sz)
      if (d <= bd) { bd = d; best = l }
    }
    return best
  }

  /** Interested in a gem its player holds up, from tick `since`, played from tick `k`. */
  _gem(c, k, since = k) {
    c.state = 'gem'
    c.gemSince = since
    c.live.gemSeen = k
    this._clearDetour(c)
    if (k === since) this._say(c, k, 'interest')
    this._gemGesture(c, k)
  }

  /**
   * The gesture a gem-held-up yeti is on at tick `k`, closed-form in (key, gemSince, k): a chain from the first tick, each link rolled from its own dice, and the longer the gem is held the shorter its stares and the faster and more beckoning and pointing its clips. Into `_gesture` as { clip, start, end, rate, i, f }.
   */
  _gemAt(c, k) {
    const since = c.gemSince
    const d = this.durations
    let start = since
    for (let i = 0; ; i++) {
      const f = Math.min(1, ((start - since) * TICK_S) / GEM_RAMP_S)
      const rand = mulberry32(hash32(c.hash, since, 8 + i))
      const rate = 1 + GEM_RATE_GAIN * f
      const act = weighted(rand, GEM_ACTS(f))
      const s = act === 'idle' ? between(rand, [lerp(STARE_S[0], 0.25, f), lerp(STARE_S[1], 0.6, f)]) : d[act] / rate
      const stop = start + ticksOf(s)
      if (stop > k) {
        _gesture.clip = act; _gesture.start = start; _gesture.end = stop
        _gesture.rate = act === 'idle' ? 1 : rate; _gesture.i = i; _gesture.f = f
        return _gesture
      }
      start = stop
    }
  }

  _gemGesture(c, k) {
    const g = this._gemAt(c, k)
    this._play(c, g.clip, g.start, g.end, g.rate)
    if (k === g.start && g.clip !== 'idle' && g.i > 0 && (hash32(c.hash, c.gemSince, 64 + g.i) % 100) / 100 < 0.35 + 0.5 * g.f) this._say(c, k, g.f < 0.5 ? 'interest' : 'frantic')
  }

  /** The offer a player makes, `kind` taken from their hand, at tick `k`: this yeti starts to give, and (`by` null, this client's own) tells the room. */
  _startGive(c, k, by, kind) {
    this._beginGive(c, by, k, this.rollTicket(), r4(c.sh), k, kind)
    if (by === null) this._owe(c, k, 'give')
  }

  /**
   * Giving, from tick `since`, first facing `h0`: live on `by`'s player, put at tick `k` of it. `ticket` settles two offers on one tick; `kind` is the gem, kept for a refund.
   */
  _beginGive(c, by, since, ticket, h0, k, kind = null) {
    c.live = { by, anchor: null, sendTick: k + ticksOf(ANCHOR_S), near: 0, ex: 0, ez: 0, eh: 0 }
    c.rand = null
    this._clearDetour(c)
    c.state = 'give'
    c.give = { by, since, ticket, h0, kind, rev: Math.floor((this._spinAt(since, h0, k) - h0) / (2 * Math.PI)) }
    c.carrying = false
    this._giveClip(c, k)
    if (k === since) this._say(c, k, 'delight')
  }

  /** The heading the spin has it at tick `k`. */
  _spinAt(since, h0, k) {
    return h0 + SPIN_ANGLE * smooth((k - since) / ticksOf(SPIN_S))
  }

  _giveClip(c, k) {
    const g = c.give
    const spinning = k - g.since < ticksOf(SPIN_S)
    const clip = spinning ? GIVE_CLIPS.spin : GIVE_CLIPS.hold
    const start = spinning ? g.since : g.since + ticksOf(SPIN_S)
    if (c.clip !== clip || c.stepStart !== start) this._play(c, clip, start, Infinity)
  }

  /**
   * One tick of a give, closed-form in the offer's tick: SPIN_S of SPIN_TURNS turns and a half, easing in and out, ending back to the player; BACK_S coming round with the sleigh out; then facing the player holding it until HOLD_S is out and it sets it on the ground. A lit lantern near her ends it with the sleigh set down and a flight. Its authority tells the room every ANCHOR_S.
   */
  _stepGive(c, k) {
    const g = c.give
    const spin = ticksOf(SPIN_S), back = spin + ticksOf(BACK_S), end = back + ticksOf(HOLD_S)
    const t = k - g.since
    const p = this._player(g.by)
    if (g.by === null && (this.glow || this.sword) && Math.hypot(this.hx - c.sx, this.hz - c.sz) <= NOTICE_M) { this._flee(c, k); this._owe(c, k, 'flee'); return }
    if (t >= end) {
      const was = g
      this._endGive(c, k, true)
      if (was.by === null) this._owe(c, k, 'gave', 0, was)
      c.live = null
      this._goHome(c, k)
      return
    }
    if (t < spin) {
      c.sh = this._spinAt(g.since, g.h0, k)
      const rev = Math.floor((c.sh - g.h0) / (2 * Math.PI))
      for (; g.rev < rev; g.rev++) this._say(c, k, 'effort')
    } else if (t < back) {
      c.sh = g.h0 + SPIN_ANGLE + Math.PI * smooth((t - spin) / (back - spin))
    } else if (p !== null) {
      c.aim = this._toward(c, p.x, p.z)
      this._turn(c)
    }
    c.aim = c.sh
    this._giveClip(c, k)
    if (t >= spin && !c.carrying) { c.carrying = true; this._say(c, k, 'delight') }
    if (g.by === null && k >= c.live.sendTick) { this._owe(c, k, 'give'); c.live.sendTick = k + ticksOf(ANCHOR_S) }
  }

  /** Ends the give in hand at tick `k`, its sleigh set on the ground before the yeti when `down` (said to the world by this client, only if the offer was its own). */
  _endGive(c, k, down) {
    const g = c.give
    if (g === null) return
    c.give = null
    c.carrying = false
    if (!down || g.by !== null) return
    const ahead = c.size * 0.4 + 0.5
    const x = c.sx + Math.cos(c.sh) * ahead
    const z = c.sz - Math.sin(c.sh) * ahead
    this.sleighs.push({ key: c.key, x, y: this.walk.heightAt(x, z), z, yaw: c.sh })
    this._say(c, k, 'effort')
  }

  /**
   * Her offer of the gem `kind` to the yeti `key`, from this client's own player (`by` null) or another's: false if it is not interested in a gem right now (not live on that player, giving already, felled, fleeing). A client's feed (a gem in reach) does this itself; this is for a caller that has a hand's gem some other way.
   */
  offer(key, kind, by = null) {
    const c = this.slots.find((s) => s.key === key && (s.tile !== null || s.loose))
    if (!c || c.give !== null || !c.live || c.live.by !== by || (c.state !== 'gem' && c.state !== 'watch' && c.state !== 'follow')) return false
    this._startGive(c, c.rec.tick, by, kind)
    return true
  }

  /** The sleigh the yeti `key` holds out, taken by her: where to set it down, beside her -- `{ x, y, z, yaw }`, the yaw along the line from the yeti through her -- or null if it holds none out. The give is ended and the room told. */
  takeSleigh(key) {
    const c = this.slots.find((s) => s.key === key && (s.tile !== null || s.loose))
    if (!c || c.give === null || !c.carrying || c.rec.tick - c.give.since < ticksOf(SPIN_S + BACK_S)) return null
    const dx = this.hx - c.sx, dz = this.hz - c.sz
    const l = Math.hypot(dx, dz) || 1
    const x = this.hx + (-dz / l) * 1.2
    const z = this.hz + (dx / l) * 1.2
    const out = { x, y: this.walk.heightAt(x, z), z, yaw: Math.atan2(-dz, dx) }
    const was = c.give
    this._endGive(c, c.rec.tick, false)
    this._owe(c, c.rec.tick, 'gave', 0, was)
    this._say(c, c.rec.tick, 'delight')
    c.live = null
    this._goHome(c, c.rec.tick)
    return out
  }

  /** The sleighs yeti are holding out, drawn: `{ key, matrix, length }`, `matrix` the sleigh's world matrix unscaled (its long axis along the yeti's facing) and `length` metres it should be scaled to. Valid until the next update. */
  carried(into) {
    if (!this.batch.visible) return into
    for (const c of this.slots) if (c.carrying && c.lod < LOD_RUNGS && (c.tile !== null || c.loose)) into.push({ key: c.key, matrix: c.carry, length: c.carryLen })
    return into
  }

  /** The sleighs yeti of this client's own players' offers set on the ground themselves, `{ key, x, y, z, yaw }`, moved into `into`: the world's to put there. */
  dropped(into) {
    for (const d of this.sleighs) into.push(d)
    this.sleighs.length = 0
    return into
  }

  /** The gems this client's player gave that another's earlier offer beat, `{ key, kind }`, moved into `into`: hers to have back. */
  refunded(into) {
    for (const r of this.refunds) into.push(r)
    this.refunds.length = 0
    return into
  }

  /** Turned to its player, and gesturing, from tick `k`. */
  _watch(c, k) {
    c.state = 'watch'
    this._clearDetour(c)
    this._gesture(c, WATCH_ACTS, k)
  }

  /** After its player from tick `k`, at once. */
  _follow(c, k) {
    c.state = 'follow'
    this._clearDetour(c)
    const p = this._player(c.live.by)
    this._play(c, p !== null && this._dist(c, p) > RUN_M ? 'run' : 'walk', k, Infinity)
  }

  /** The player forgotten at tick `k`: a rejoin anchor owed if this client was the authority, and the walk home begun. */
  _unlive(c, k) {
    const mine = c.live.by === null
    if (mine) this._owe(c, k, 'rejoin')
    c.live = null
    this._goHome(c, k)
  }

  /** Walking home from tick `k`, its detours rolled from that tick; at home already, cowering. */
  _goHome(c, k) {
    if (Math.hypot(c.homeX - c.sx, c.homeZ - c.sz) <= HOME_M) { this._cower(c, k); return }
    c.state = 'home'
    c.rand = mulberry32(hash32(c.hash, k, 3))
    this._clearDetour(c)
    c.aim = this._toward(c, c.homeX, c.homeZ)
    this._play(c, 'walk', k, Infinity)
  }

  /**
   * The gesture a standing snowman is on at tick `k`, closed-form in (key,
   * k): its GRID_S segment's chain from `table`, rolled from the segment's own
   * dice and walked to k, the segment's last gesture cut at its end. Into
   * `_gesture` as { clip, start, end } in ticks.
   */
  _gestureAt(c, table, k) {
    const phase = c.hash % GRID_TICKS
    const seg = Math.floor((k + phase) / GRID_TICKS)
    const rand = mulberry32(hash32(c.hash, seg, TABLE_ID.get(table)))
    const d = this.durations
    let start = seg * GRID_TICKS - phase
    const end = start + GRID_TICKS
    for (;;) {
      const act = weighted(rand, table)
      const s = act === 'idle' ? between(rand, STARE_S) : table === COWER_ACTS ? Math.round(between(rand, COWER_CYCLES)) * d[act] : d[act]
      const stop = Math.min(end, start + ticksOf(s))
      if (stop > k) { _gesture.clip = act; _gesture.start = start; _gesture.end = stop; return _gesture }
      start = stop
    }
  }

  /** The gesture at tick `k` from `table`, played from where it already is. */
  _gesture(c, table, k) {
    const g = this._gestureAt(c, table, k)
    this._play(c, g.clip, g.start, g.end)
  }

  /** `clip` from tick `start` to tick `end`, as a new step. */
  _play(c, clip, start, end, rate = 1) {
    c.rate = rate
    c.eager = 1
    c.clip = clip
    c.stepStart = start
    c.stepEnd = end
    c.cycle = this.durations[clip]
    c.cue++
    const speed = this.asset.gait[clip]
    c.speed = speed === undefined ? 0 : speed * c.k
  }

  /**
   * Ease the heading toward the aim, TURN_RATE at the most, and report how much
   * of a step that leaves: the cosine of the swing it still owes, so a body
   * turned three-quarters round makes no ground at all and pivots instead.
   */
  _turn(c) {
    const s = swing(c.sh, c.aim)
    c.sh += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * TICK_S)
    return Math.max(0, Math.cos(s))
  }

  _clearDetour(c) {
    c.blocked = false
    c.detour = 0
    c.clear = Infinity
  }

  /**
   * One tick of a walking snowman toward its mark (x, z): every PROBE_EVERY
   * ticks a look ahead. No seat there and it pivots on the spot, always to the
   * same side while it is skirting the one thing, until the line is clear,
   * then holds that line for DETOUR_S; otherwise, and once a detour is over,
   * it aims at its mark. Then the turn, then a step along the heading, and
   * the ground under it.
   */
  _walk(c, x, z, k, speed = c.speed) {
    if (c.detour > 0) c.detour--
    if ((k + c.hash) % PROBE_EVERY === 0) {
      const ahead = c.size * AHEAD
      c.blocked = this.seat(c.sx + Math.cos(c.sh) * ahead, c.sz - Math.sin(c.sh) * ahead) === null
      if (c.blocked) {
        if (c.clear > SIDE_S * TICK_HZ) c.side = c.rand() < 0.5 ? 1 : -1
        c.clear = 0
        c.detour = ticksOf(DETOUR_S)
        c.aim = c.sh + c.side * (Math.PI / 3 + c.rand() * Math.PI / 6)
      }
    }
    if (!c.blocked) c.clear++
    if (c.detour <= 0) c.aim = this._toward(c, x, z)
    const d = c.blocked ? 0 : speed * TICK_S * this._turn(c)
    if (c.blocked) this._turn(c)
    if (d > 0) {
      c.sx += Math.cos(c.sh) * d
      c.sz -= Math.sin(c.sh) * d
      c.sy = this.walk.heightAt(c.sx, c.sz)
    }
  }

  /**
   * One tick live, at tick `k`: the player lost -- gone from the room, past
   * FORGET_M (KEEP_UP.m, her), watched or followed into a town, or (a peer's) no anchor for ANCHOR_STALE_S --
   * or a flight run out, and it forgets them; fleeing, it runs straight away
   * from them; her lantern lit near, it flees; else the state machine against their distance: follow, stop, start
   * again; a watcher and a stopped follower gesture and aim at them, a walker
   * walks after them. A peer's snowman wears off the error its last anchor
   * found over CORRECT_S; the authority's anchor is owed every ANCHOR_S.
   */
  _stepLive(c, k) {
    const live = c.live
    const p = live.by === null && this.wait !== null ? this.wait : this._player(live.by)
    const fresh = live.by === null || (live.anchor !== null && k * TICK_S - live.anchor[1] < ANCHOR_STALE_S)
    const keeps = live.by === null && this.her !== null && this.wait === null
    const dist = p === null ? Infinity : this._dist(c, p)
    const toTown = (c.state === 'watch' || c.state === 'follow') && p !== null && this.inTown !== null && this.inTown(p.x, p.z)
    if (p === null || !fresh || toTown || dist > (keeps ? KEEP_UP.m : FORGET_M) || (c.state === 'flee' && k >= c.fleeEnd)) { this._unlive(c, k); return }
    if (c.state === 'flee') {
      this._walk(c, c.sx + ((c.sx - p.x) / dist) * 10, c.sz + ((c.sz - p.z) / dist) * 10, k)
      if (live.by === null && k >= live.sendTick) { this._owe(c, k, 'flee'); live.sendTick = k + ticksOf(ANCHOR_S) }
      return
    }
    if (live.by === null && (this.glow || this.sword) && dist <= NOTICE_M) { this._flee(c, k); this._owe(c, k, 'flee'); return }
    if (live.by === null && (c.state === 'watch' || c.state === 'follow') && this._gemNear(c) !== null) {
      this._gem(c, k)
      this._owe(c, k, 'gem')
      live.sendTick = k + ticksOf(ANCHOR_S)
    }
    if (c.state === 'gem') {
      live.near = Math.min(live.near, dist)
      c.eager = 1 + 0.35 * (1 - Math.min(1, dist / NOTICE_M))
      if (live.by === null) {
        const gem = this._gemNear(c)
        if (gem !== null) {
          live.gemSeen = k
          if (k - c.gemSince >= ticksOf(GIVE_AFTER_S) && Math.hypot(gem.x - c.sx, gem.y - (c.sy + c.size * 0.5), gem.z - c.sz) <= GIVE_REACH[0] + GIVE_REACH[1] * c.size) {
            if (this.feed === null) throw new Error('Snowmen: a gem is within reach and no feed is set (hands.eatLure)')
            const rec = this.feed(gem)
            if (rec !== null) { this._startGive(c, k, null, rec.kind); return }
          }
        } else if (k - live.gemSeen > ticksOf(GEM_LOSE_S)) {
          live.near = dist
          this._watch(c, k)
          this._owe(c, k, 'watch')
          live.sendTick = k + ticksOf(ANCHOR_S)
        }
      }
    }
    if (c.state === 'watch') {
      live.near = Math.min(live.near, dist)
      if (dist > live.near + AWAY_M) this._follow(c, k)
    }
    if (c.state === 'follow') {
      const moving = c.speed > 0, stands = k < c.standTill
      if (moving && (stands || dist <= STANDOFF_M)) {
        this._clearDetour(c)
        this._gesture(c, WATCH_ACTS, k)
      } else if (!moving && !stands && dist > STANDOFF_M + RESUME_M) {
        this._play(c, dist > RUN_M ? 'run' : 'walk', k, Infinity)
      } else if (moving && c.clip === 'walk' && dist > RUN_M + 1) {
        this._play(c, 'run', k, Infinity)
      } else if (moving && c.clip === 'run' && dist < RUN_M - 1) {
        this._play(c, 'walk', k, Infinity)
      }
    }
    if (c.speed > 0) {
      this._walk(c, p.x, p.z, k, keeps && c.state === 'follow' ? this.her.pace(c.speed) : c.speed)
    } else {
      if (k >= c.stepEnd) {
        if (c.state === 'gem') this._gemGesture(c, k)
        else this._gesture(c, WATCH_ACTS, k)
      }
      c.aim = this._toward(c, p.x, p.z)
      this._turn(c)
    }
    if (live.by !== null) {
      const f = TICK_S / CORRECT_S
      c.sx += live.ex * f; live.ex -= live.ex * f
      c.sz += live.ez * f; live.ez -= live.ez * f
      c.sh += live.eh * f; live.eh -= live.eh * f
    }
    const to = keeps && c.state === 'follow' ? this.her.keepUp(c.way, c.sx, c.sz, dist > STANDOFF_M + RESUME_M, k * TICK_S, (x, z) => this.seat(x, z) !== null) : null
    if (to !== null) {
      c.sx = c.lx = to.x
      c.sz = c.lz = to.z
      c.sy = c.ly = this.walk.heightAt(to.x, to.z)
      c.sh = c.lh = this._toward(c, p.x, p.z)
      this._clearDetour(c)
      live.sendTick = k
    }
    if (live.by === null && k >= live.sendTick) {
      this._owe(c, k, c.state)
      live.sendTick = k + ticksOf(ANCHOR_S)
    }
  }

  /** One tick at absolute tick `k`: the tick before kept for the frame to draw from; live, the follow rule; else the walk home, the chapter's turn, the cower's gesture, and her noticed inside NOTICE_M on the side it faces, out of town. */
  _step(c, k) {
    c.lx = c.sx; c.ly = c.sy; c.lz = c.sz; c.lh = c.sh
    if (c.state === 'dead') return
    if (this.blades.length > 0 && this._cut(c, k)) return
    if (k >= c.turnTick) {
      // At the chapter turn every snowman not live is home: one still walking there is put there. A live one goes on, its rejoin anchor the pose the room walks it home from.
      c.turnTick += CHAPTER_S * TICK_HZ
      if (c.state === 'home' || (c.state === 'cower' && Math.hypot(c.homeX - c.sx, c.homeZ - c.sz) > HOME_M)) { this._place(c, c.homeX, c.homeZ, c.homeHeading); this._cower(c, k) }
    }
    if (c.state === 'dread') {
      this._walk(c, c.sx + Math.cos(c.dreadH) * 10, c.sz - Math.sin(c.dreadH) * 10, k)
      if (k >= c.dreadEnd) this._cower(c, k)
      return
    }
    // A peer's live one is its authority's to dread.
    const drake = !c.live || c.live.by === null ? this._dreaded(c) : null
    if (drake !== null) {
      this._dread(c, k, Math.atan2(-(c.sz - drake.z), c.sx - drake.x), true)
      this._owe(c, k, 'dread', c.dreadH)
      return
    }
    if (c.state === 'give') { this._stepGive(c, k); return }
    if (c.live) { this._stepLive(c, k); return }
    if (c.state === 'home') {
      if (k >= c.standTill) this._walk(c, c.homeX, c.homeZ, k)
      if (Math.hypot(c.homeX - c.sx, c.homeZ - c.sz) <= HOME_M) this._cower(c, k)
    } else if (k >= c.stepEnd) {
      this._gesture(c, COWER_ACTS, k)
    }
    const dx = this.hx - c.sx, dy = this.hy - c.sy, dz = this.hz - c.sz
    if (dx * dx + dy * dy + dz * dz < NOTICE_M * NOTICE_M) {
      const near = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (this.glow || this.sword) this._golive(c, 'flee', null, k, near)
      else if (this._gemNear(c) !== null) this._golive(c, 'gem', null, k, near)
      else if (Math.abs(swing(c.sh, this._toward(c, this.hx, this.hz))) < Math.PI / 2 && (this.inTown === null || !this.inTown(this.hx, this.hz))) this._golive(c, 'watch', null, k, near)
    }
  }

  /** The pose the frame draws: between the last two ticks by rec.alpha, the heading round the shorter way. */
  _pose(c) {
    const a = c.rec.alpha
    c.x = lerp(c.lx, c.sx, a)
    c.y = lerp(c.ly, c.sy, a)
    c.z = lerp(c.lz, c.sz, a)
    c.heading = c.lh + swing(c.lh, c.sh) * a
  }

  _takePuppet(c) {
    if (!c.puppet) {
      const p = this.freePuppets.pop()
      if (!p) { this.starved++; return null }
      c.puppet = p
      this.batch.add(p.group)
      // Joined where the step already is.
      p.play(c.clip, c.cue, (c.rec.tick - c.stepStart) * TICK_S)
    }
    return c.puppet
  }

  /** Hand the puppet back at once, without a fade: for a snowman that has ceased to exist, not walked off. */
  _releasePuppet(c) {
    const p = c.puppet
    if (!p) return
    p.release()
    this.batch.remove(p.group)
    this.freePuppets.push(p)
    c.puppet = null
  }

  /**
   * One frame at world time `now`: every snowman stepped to it, and given a
   * puppet. (hx, hy, hz) is her head; `peers` the other players' heads, each
   * `{ x, y, z, by }` with `by` that client's id, read only while a snowman is
   * live on one. `dt` is the frame's seconds, for the puppets' fades.
   */
  update(hx, hy, hz, now, peers, dt) {
    if (!this.loaded) return this.lazy.want()
    if (!Number.isFinite(now)) throw new Error(`Snowmen.update needs the world time, got ${now}`)
    this.hx = hx; this.hy = hy; this.hz = hz
    this.peers = peers
    this.now = now
    walkTiles(this.tiles, hx, hz, TILE, RADIUS, (tx, tz) => this._enter(tx, tz, now), (t) => this._leave(t), this.later)
    this.frame++
    this.replayed = 0
    this.behind = 0

    for (const t of this.tiles.values()) for (const c of t.animals) this._tick(c, now, dt, false)
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const c = this.loose[i]
      if (this._tick(c, now, dt, true)) {
        this.loose.splice(i, 1)
        this._free(c)
      }
    }
  }

  /** The sleigh's world matrix at the drawn pose: out in front between the hands of the `offer` clip, drawn in from the body to arm's length over the half turn back. */
  _carry(c) {
    const g = c.give
    const spin = ticksOf(SPIN_S)
    const out = smooth((c.rec.tick - g.since - spin) / ticksOf(BACK_S))
    const ahead = c.size * (0.2 + 0.22 * out)
    c.carryLen = c.size * SLEIGH_LEN
    _pos.set(c.x + Math.cos(c.heading) * ahead, c.y + c.size * 0.55, c.z - Math.sin(c.heading) * ahead)
    _quat.setFromAxisAngle(UP, c.heading)
    _scl.setScalar(1)
    c.carry.compose(_pos, _quat, _scl)
  }

  /** One snowman's frame; true once a loose one has dissolved out past the tile horizon and can be freed. */
  _tick(c, now, dt, loose) {
    const want = tickOf(now)
    // The clock moved further since its last frame than a frame can replay (a skip): the gap is not replayed, the snowman is placed afresh, as if she had stepped out of the timeline and back in. A join's replay lags `rec.tick` as far, over frames, and is not a skip.
    if (want - c.rec.at > CATCH_UP_TICKS) this._replace(c, now)
    c.rec.at = want
    this.replayed += stepTo(c.rec, now, (k) => this._step(c, k))
    // Still replaying: not drawn until it is here.
    if (c.rec.tick < want) { this.behind++; return false }
    this._pose(c)
    if (c.carrying) this._carry(c)

    const dx = c.x - this.hx
    const dz = c.z - this.hz
    const dy = c.y - this.hy
    c.lod = critterTier(c.size, Math.sqrt(dx * dx + dy * dy + dz * dz), c.lod)
    // A loose snowman is freed only out past where any tile is loaded, so the tile that re-enters lays it again; the ladder has long since dissolved it out there.
    const beyond = loose && Math.hypot(dx, dz) > RADIUS + TILE
    const dead = c.state === 'dead'
    const show = c.lod === LOD_RUNGS || beyond || (dead && now - c.fell >= FELL.lie) ? -1 : c.lod
    const puppet = show === -1 && !c.puppet ? null : this._takePuppet(c)
    if (!puppet) return beyond
    puppet.show(show)
    _pos.set(c.x, c.y, c.z)
    // The body faces +X, yawed about the world up to its heading. It stands on
    // that up, never on the ground's normal: a biped on a hillside is vertical.
    _quat.setFromAxisAngle(UP, c.heading)
    _scl.setScalar(c.k)
    _mat.compose(_pos, _quat, _scl)
    if (puppet.baked) {
      const scar = this.scars.get(c.key)
      reddened(puppet.tint.setRGB(1, 1, 1), scar ? redAt(scar.at, now) : 0)
      if (dead) puppet.tint.multiplyScalar(Math.max(0, 1 - (now - c.fell) / FELL.dark))
    }
    // Felled: tipped onto its side about the way it faces, raised a little so its shoulder does not sink.
    if (dead) _mat.multiply(_fall.makeTranslation(0, 0.15 * this.asset.height, 0)).multiply(_fall.makeRotationX(-0.5 * Math.PI * Math.min(1, (now - c.fell) / FELL.tip)))

    const act = c.act !== null && now < c.act.till && !this.handsOff(c) ? c.act : null
    if (act === null) puppet.play(c.clip, c.cue)
    else puppet.play(act.clip, act.cue, now - act.T > 0.3 ? now - act.T : -1)
    if (!dead) groundFeet(puppet, c, this.walk, PLANTED, (this.frame + c.id) % REPLANT_EVERY === 0)
    puppet.step(act === null ? dt * c.rate * c.eager : dt)
    puppet.group.matrix.copy(_mat)
    puppet.group.matrixWorldNeedsUpdate = true
    if (puppet.done) {
      this._releasePuppet(c)
      return beyond
    }
    return false
  }

  dispose() {
    this.batch.parent?.remove(this.batch)
    for (const m of this.materials) m.dispose()
    this.asset?.map?.dispose()
    for (const geo of this.asset?.tiers ?? []) geo.dispose()
  }
}
