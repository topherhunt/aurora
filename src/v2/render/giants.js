// The green giants (design/41-palisade-labyrinths.md "The green giants"): three to a labyrinth, a green yeti a metre over
// its posts and two half as tall, each one's round closed-form in the room's clock along the maze's graph. The tall one
// chases her on sight and strikes her, until a flare, a spider, a lit lantern or her blade scares it. The half-sized are
// `shy`: they pick and munch carrots as they go, come to be fed from her hand, and at her empty-handed scream, drop what
// they hold and stomp off. Seeing her makes this client a giant's authority, owing anchors, as the snowmen's.

import THREE from '../../three-instance.js'
import { lazyLoad } from '../lazy-load.js'
import { lerp, mulberry32 } from '../../sim/mathx.js'
import { CATCH_UP_TICKS, CHAPTER_S, TICK_HZ, TICK_S, chapterOf, hash32, keyHash, stepTo, swing, tickAfter, tickOf } from '../../sim/score.js'
import { CRITTER_GLB, LOD_RUNGS, critterTier } from './critters.js'
import { groundFeet, loadSkinnedAsset, makePuppetMaterials, makeSettledMaterial } from './puppet.js'
import { makePuppet } from './baked-puppet.js'
import { CARRIERS } from '../hands.js'
import { POST_HEIGHT } from '../layers/labyrinths.js'
import { recut, redAt, reddened, touches } from '../singe.js'

export const HEIGHT_M = POST_HEIGHT + 1
// A labyrinth's giants, each one's height: the tall one, then the shy ones.
export const SIZES = [HEIGHT_M, HEIGHT_M / 2, HEIGHT_M / 2]
// A linear multiplier on the yeti's white fur.
export const TINT = [0.42, 0.8, 0.32]
// Giants are laid for the labyrinths within this of her; a region holds one, so few are ever laid.
export const LAY_M = 160
export const MAX = 4 * SIZES.length
// Ground speeds: on its round and coming to her hand, and chasing her, stomping off or walking back to its round -- the chase
// beats her 1.45 walk (player.js LOCOMOTION.maxSpeed), so she cannot outwalk one. The tallest's legs
// keep the pace of STRIDE times the ground speed, a heavy, sliding gait; the rest step at its cadence.
export const ROUND_SPEED = 1.2
export const STOMP_SPEED = 2.0
export const STRIDE = 2
// It notices her within NOTICE_M inside the quarter circle it faces (NOTICE_HALF either side), or from any side while she carries a lit
// lantern (`glow`); a shy one only with no wall between its eyes (EYE_AT up its height) and her head. Past FORGET_M she is gone.
export const NOTICE_M = 10
export const NOTICE_HALF = Math.PI / 4
export const FORGET_M = 20
export const ABOVE_M = 4
const EYE_AT = 0.9
// The tall one swings within REACH_M; the blow lands BLOW_AT through the swing, the threaten clip at SWING_RATE, if she is still within REACH_M + SLACK_M; neither with a wall between them (_reaches).
export const REACH_M = 2.2
const SLACK_M = 0.5
export const BLOW = 25
const BLOW_AT = 0.5
const SWING_RATE = 1.2
// A flare shot within SCARE_M of it (scare) has it cower COWER_S; the tall one then takes up its chase if she is still near.
export const SCARE_M = 10
export const COWER_S = 15
// Frightened, it stomps off for FLEE_S to the farthest cell of its maze it can reach without passing her, a shy one starting back for STARTLE_S first.
export const STARTLE_S = 1.5
export const FLEE_S = 12
// A spider or a lit lantern in her hand (`dread`) within DREAD_M frightens it whatever food she holds.
export const DREAD_M = 5
// A shy one that has screamed at the sight of her is frightened silently for this long; a flare or her sword always has its cry.
export const SCREAM_EVERY_S = 90
// What a shy one comes to her for, held in her hand. It stops `stand` of her and takes food held within `reach` of it, each by its height;
// her food put away, it waits PATIENCE_S; fed, it lets her be, empty-handed or not, for FED_S.
export const FOODS = new Set(['carrot', 'mushroom'])
export const standOf = (size) => 1 + 0.4 * size
export const reachOf = (size) => 0.9 + 0.3 * size
export const PATIENCE_S = 2
export const FED_S = 120
// On its round a shy one stoops for a carrot in PICK_S, the thing in its fist from PICK_AT of it, once it has walked GRAZE_M empty-handed,
// and munches it on its feet for MUNCH_S once it has carried it CARRY_M; either sooner at a dead end. MUNCH_ROUNDS of the clip to a munch, its teeth meeting at BITE_AT of each.
export const PICK_S = 2
const PICK_AT = 0.6
const GRAZE_M = 6
const CARRY_M = 10
export const MUNCH_S = 8
const MUNCH_ROUNDS = 2
const BITE_AT = 0.25
// What a fist holds, as an anchor's number: NONE, a carrot of that variant, or a mushroom of that variant past MUSHROOM.
export const NONE = -1
export const MUSHROOM = 100
// The held thing's span (a carrot's is its leaves) by its height, and how far past the wrist-to-knuckle bone, in that bone's lengths, the palm is.
const HELD_SPAN = 0.14
const FIST = ['bone_13', 'bone_14']
const PALM = 0.7
// The leafkin's scream and squeal and a man's scream, slowed to the tallest's; a half-sized one's are SMALL_RATE higher.
const SCREAM_RATE = 0.4
const PAIN_RATE = 0.6
const SQUEAL_RATE = 0.45
const CHEW_RATE = 0.6
const SMALL_RATE = 1.4
// A scream told in an anchor is heard within this of its second.
const HEARD_S = 2
// Seconds it stands in each dead end of its round, and in the middle at the round's turn.
const PAUSE_S = [2, 5]
const MIDDLE_S = 8
export const TURN_RATE = 2.0
// Within this of a waypoint it is through it.
const ARRIVE_M = 0.4
export const ANCHOR_S = 1
export const ANCHOR_STALE_S = 3
const CORRECT_S = 1
const REPLANT_EVERY = 6
const FADE_S = 0.25
export const CLIPS = ['idle', 'walk', 'threaten', 'cower', 'gather', 'munch', 'recoil']
const PLANTED = new Set(['idle', 'cower', 'gather', 'munch', 'recoil'])
// The clip of each act of its round.
const ACTS = { walk: 'walk', idle: 'idle', pick: 'gather', munch: 'munch' }
// 'wound' is a flee its anchor says began with her blade, for the cry.
const MODES = new Set(['chase', 'swing', 'greet', 'munch', 'cower', 'flee', 'wound', 'rejoin'])

const ticksOf = (s) => Math.max(1, Math.round(s * TICK_HZ))
const UP = new THREE.Vector3(0, 1, 0)
const _quat = new THREE.Quaternion()
const _pos = new THREE.Vector3()
const _scl = new THREE.Vector3()
const _mat = new THREE.Matrix4()
const _at = {}
const _palm = new THREE.Vector3()
const _wrist = new THREE.Vector3()
const _her = { x: 0, y: 0, z: 0, by: null }
const _sites = []
const _path = []

function shuffled(list, rand) {
  const out = list.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Maze `m`'s round for the giant hashed `hash`, from the middle through every cell and back, `length` seconds long: its points `xs`, `zs`,
 * the second `ts` each is reached, and for the stretch on from each what it does (`acts`), since when (`since`), what its fist
 * holds (`holds`, a carrot's variant or NONE) and since when (`froms`). It holds nothing where the round closes, and nothing at all unless `graze`.
 */
export function roundOf(m, hash, graze) {
  const total = m.cells.length, rand = mulberry32(hash32(hash, 0, 5))
  const at = (id) => (id === total ? m.middle : m.cells[id])
  const round = { xs: [m.middle[0]], zs: [m.middle[1]], ts: [0], acts: [], since: [], holds: [], froms: [] }
  let t = 0, walked = 0, held = NONE, from = 0
  const stretch = (x, z, dur, act, since) => {
    round.acts.push(act); round.since.push(since); round.holds.push(held); round.froms.push(from)
    t += dur
    round.xs.push(x); round.zs.push(z); round.ts.push(t)
  }
  const stand = (act, dur, since = t) => stretch(round.xs[round.xs.length - 1], round.zs[round.zs.length - 1], dur, act, since)
  const go = (x, z) => {
    const n = round.acts.length, d = Math.hypot(x - round.xs[n], z - round.zs[n])
    walked += d
    stretch(x, z, d / ROUND_SPEED, 'walk', n > 0 && round.acts[n - 1] === 'walk' ? round.since[n - 1] : t)
  }
  const pick = () => {
    const start = t
    stand('pick', PICK_S * PICK_AT)
    held = Math.floor(rand() * MUSHROOM)
    from = t
    stand('pick', PICK_S * (1 - PICK_AT), start)
    walked = 0
  }
  const munch = () => {
    stand('munch', MUNCH_S)
    held = NONE
    walked = 0
  }
  const arrive = (id) => {
    go(...at(id))
    const end = id !== total && m.ways[id].length === 1
    if (graze && (held === NONE ? id !== total && (end || walked > GRAZE_M) : end || walked > CARRY_M)) (held === NONE ? pick : munch)()
    if (end) stand('idle', PAUSE_S[0] + rand() * (PAUSE_S[1] - PAUSE_S[0]))
  }
  const seen = new Uint8Array(total + 1)
  seen[total] = 1
  const stack = [{ id: total, ways: shuffled(m.ways[total], rand), i: 0, via: null }]
  while (stack.length > 0) {
    const f = stack[stack.length - 1]
    if (f.i < f.ways.length) {
      const w = f.ways[f.i++]
      if (seen[w.to]) continue
      seen[w.to] = 1
      go(w.x, w.z)
      arrive(w.to)
      stack.push({ id: w.to, ways: shuffled(m.ways[w.to], rand), i: 0, via: w })
    } else {
      stack.pop()
      if (f.via === null) continue
      const back = stack[stack.length - 1].id
      go(f.via.x, f.via.z)
      arrive(back)
      if (back === total) stand('idle', MIDDLE_S)
    }
  }
  if (held !== NONE) munch()
  return { ...round, length: t, offset: ((hash % 100003) / 100003) * t }
}

/** Where `round` has the giant at world time `seconds`, into `out` { x, z, act, since, hold, from }: `since` and `from` the world seconds the act and the hold began. */
export function roundAt(round, seconds, out) {
  const { xs, zs, ts, length } = round
  const tau = (((seconds + round.offset) % length) + length) % length
  let lo = 0, hi = ts.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (ts[mid] <= tau) lo = mid
    else hi = mid
  }
  const f = ts[hi] > ts[lo] ? (tau - ts[lo]) / (ts[hi] - ts[lo]) : 0
  out.x = lerp(xs[lo], xs[hi], f)
  out.z = lerp(zs[lo], zs[hi], f)
  out.act = round.acts[lo]
  out.since = seconds - tau + round.since[lo]
  out.hold = round.holds[lo]
  out.from = seconds - tau + round.froms[lo]
  return out
}

/** The room's key for giant `i` of labyrinth `s`. */
const keyOf = (s, i) => (i === 0 ? `gg:${s.rx},${s.rz}` : `gg:${s.rx},${s.rz},${i}`)

export class Giants {
  /**
   * @param labyrinths  layers/labyrinths.js Labyrinths: sitesIn, mazeOf, nodeAt, pathOf, wallAt
   * @param opts.walk   heightAt: the bare ground (V2Height), not the WalkSurface, whose posts would stand a giant brushing a wall on top of it
   * @param opts.hands  the Hands, whose carriers draw what is in its fist
   * @param opts.carrots, opts.mushrooms  the layers whose record(n) makes what a fist holds: the carrots of its round are its own, none of the ground's
   * @param opts.asset  a loaded asset, for a gate; the world fetches the GLB
   */
  constructor(scene, labyrinths, { walk, hands, carrots, mushrooms, asset = null } = {}) {
    if (typeof labyrinths?.nodeAt !== 'function') throw new Error('Giants needs the Labyrinths, for nodeAt')
    if (typeof walk?.heightAt !== 'function') throw new Error('Giants needs the ground, for heightAt')
    if (typeof hands?.carry !== 'function') throw new Error('Giants needs the Hands, for carry')
    if (typeof carrots?.record !== 'function' || typeof mushrooms?.record !== 'function') throw new Error('Giants needs the Carrots and the Mushrooms, for record')
    this.labyrinths = labyrinths
    this.walk = walk
    this.hands = hands
    this.carrots = carrots
    this.mushrooms = mushrooms
    this.batch = new THREE.Group()
    this.batch.name = 'v2-giants'
    scene.add(this.batch)
    this.plain = makeSettledMaterial('giants')
    this.plain.color.setRGB(...TINT)
    this.materials = [this.plain]
    this.puppetMats = []
    for (let i = 0; i < MAX; i++) {
      const mats = makePuppetMaterials('giants', this.plain)
      for (const m of [mats.in, mats.out]) m.color.setRGB(...TINT)
      this.puppetMats.push(mats)
      this.materials.push(mats.in, mats.out)
    }
    this.slots = []
    for (let i = 0; i < MAX; i++) {
      this.slots.push({
        id: i, key: '', hash: 0, site: null, m: null, round: null, laid: false,
        x: 0, y: 0, z: 0, heading: 0, sx: 0, sy: 0, sz: 0, sh: 0, lx: 0, ly: 0, lz: 0, lh: 0, aim: 0,
        size: HEIGHT_M, shy: false, k: 1,
        // round, back, chase, swing, greet, munch, cower or flee; the tick record (sim/score.js stepTo) and the tick this chapter turns on.
        state: 'round', rec: { tick: 0, alpha: 1, at: 0 }, turnTick: 0,
        // Swinging, munching, cowering or fleeing: the tick it ends on; fleeing, the cell it runs to, cowering, 1 if it then chases her; swinging, the tick its blow lands; greeting, the last tick she held food.
        end: 0, to: 0, blowTick: -1, foodAt: 0,
        // What its fist holds (NONE, a carrot or a mushroom); the world second it took its round up again empty-handed, before which no hold of the round's is in its fist; and that of its last scream.
        hand: NONE, empty: -Infinity, cried: 0, hurt: -Infinity,
        // The hands' carrier drawing that, what it draws, and whether it is now to fall.
        carrier: null, carried: NONE, fell: false,
        // Live on a player: { by, anchor, sendTick, ex, ez, eh }.
        live: null,
        // The clip, the world second its act of the round began, the tick it runs from, its rate, `cycle` its length at that rate (the ear's footfall clock), `cue` counting plays, and the ground speed.
        clip: 'idle', since: 0, stepStart: 0, rate: 1, cycle: 1, cue: 0, speed: 0,
        lod: LOD_RUNGS, puppet: null,
      })
    }
    this.puppets = []
    this.freePuppets = []
    this.rounds = new Map()
    this.asset = null
    this.durations = null
    this.loaded = false
    this.frame = 0
    this.hx = 0; this.hy = 0; this.hz = 0
    this.peers = []
    this.lures = []
    this.feed = null
    // Whether she holds a spider or a lit lantern this frame (main.js).
    this.dread = false
    this.glow = false
    this.anchored = new Map()
    this.outbox = []
    // The world second her sword last cut each giant, by key (singe.js recut).
    this.cuts = new Map()
    // The world second she last fed each, by key.
    this.fed = new Map()
    // The blows landed on her since the last drain: [{ hp, x, z }], where the giant stood.
    this.owed = []
    // Its one-shots, for the ear: { sound, rule, rate, x, y, z } (voices).
    this.said = []
    if (asset) {
      this.setAsset(asset)
      this.ready = Promise.resolve(true)
    } else {
      this.lazy = lazyLoad(() => this.load())
      this.ready = this.lazy.ready
    }
  }

  async load() {
    const asset = await loadSkinnedAsset(CRITTER_GLB.snowman, { clips: CLIPS, extras: 'biped' })
    if (!(asset.extras.height > 0) || !(asset.extras.gait?.walk > 0)) throw new Error(`${CRITTER_GLB.snowman}: no height or walk speed in its extras -- re-ship it`)
    this.setAsset({ ...asset, ...asset.extras })
    return true
  }

  setAsset(asset) {
    this.asset = asset
    this.durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
    for (const name of CLIPS) if (!(this.durations[name] > 0)) throw new Error(`Giants: the asset carries no ${name} clip`)
    for (const name of FIST) if (!asset.skeleton.bones.some((b) => b.name === name)) throw new Error(`Giants: the asset carries no ${name}, for its fist`)
    this.plain.map = asset.map
    this.plain.needsUpdate = true
    for (const mats of this.puppetMats) {
      for (const m of [mats.in, mats.out]) { m.map = asset.map; m.needsUpdate = true }
      this.puppets.push(makePuppet(asset, mats, { clipFade: FADE_S }))
    }
    this.freePuppets = this.puppets.slice()
    this.loaded = true
  }

  /** The blows that have landed on her since the last call: [{ hp, x, z }], from where the giant stood. */
  drainBlows() { return this.owed.splice(0) }

  /** The giants' one-shots since the last call, for the ear (audio/ambience.js `voiced`). */
  voices(into) {
    for (const v of this.said) into.push(v)
    this.said.length = 0
    return into
  }

  /** A flare shot from (x, z): every giant within SCARE_M not already cowering drops what it holds and cowers, this client its authority. How many did. */
  scare(x, z) {
    let n = 0
    for (const c of this.slots) {
      if (!c.laid || c.state === 'cower' || Math.hypot(x - c.sx, z - c.sz) > SCARE_M) continue
      const k = c.rec.tick, after = !c.shy && c.live !== null ? 1 : 0
      this._golive(c, null, k)
      this._cry(c, 'cower', k * TICK_S)
      this._cower(c, k, k + ticksOf(COWER_S), after)
      this._owe(c, k, 'cower')
      n++
    }
    return n
  }

  /** Her sword's points (main.js blades) at world time `now`: a giant one is in, not already fleeing, is wounded. */
  cut(blades, now) {
    for (const c of this.slots) {
      if (!c.laid || c.state === 'flee' || !touches(blades, c.x, c.y, c.z, c.size) || !recut(this.cuts, c.key, now)) continue
      this._wound(c)
    }
  }

  /** Her arrow in the giant keyed `key`. */
  shot(key) {
    const c = this.slots.find((s) => s.laid && s.key === key)
    if (c !== undefined && c.state !== 'flee') this._wound(c)
  }

  /** It cries out in pain, drops what it holds and flees her, this client its authority. */
  _wound(c) {
    const k = c.rec.tick
    this._golive(c, null, k)
    this._cry(c, 'wound', k * TICK_S)
    this._flee(c, k, k + ticksOf(FLEE_S), this._refuge(c))
    this._owe(c, k, 'wound')
  }

  /** Every giant drawn this frame, for the ear (audio/ambience.js): x, y, z, size, clip, cycle and speed on each. */
  bodies(into) {
    if (!this.batch.visible) return into
    for (const c of this.slots) if (c.laid && c.lod < LOD_RUNGS) into.push(c)
    return into
  }

  /** Whether `c`, of an earlier bodies(), would be in one now (ambience.js _listed). */
  heard(c) {
    return this.batch.visible && c.laid && c.lod < LOD_RUNGS
  }

  get stats() {
    const states = { round: 0, back: 0, chase: 0, swing: 0, greet: 0, munch: 0, cower: 0, flee: 0 }
    for (const c of this.slots) if (c.laid) states[c.state]++
    return { laid: this.slots.filter((c) => c.laid).length, states }
  }

  // -------------------------------------------------------------------------
  // The room: anchors as the snowmen's, `[key, T, x, y, z, heading, -1, mode, by, end, hand, cried, to]`: the world second what it
  // is doing ends, what its fist holds, the world second of its last scream, and the cell it flees to or, cowering, whether it then chases.
  // -------------------------------------------------------------------------

  /** An anchor heard from the room (`by` null, this client's own, is ignored): kept for a giant not yet laid; on one laid, puts it live on that client's player where the anchor has it, nudges one already live, or (rejoin) sets it walking back from there. One this client is the authority for keeps its own player, until a peer wounds it. */
  apply(anchor, now) {
    const [key, T, , , , , , mode, by] = anchor
    if (!Number.isFinite(T)) throw new Error(`Giants: an anchor with no time: ${JSON.stringify(anchor)}`)
    if (by === null) return
    if (!MODES.has(mode)) throw new Error(`Giants: no anchor mode ${mode}`)
    this.anchored.set(key, anchor)
    const c = this.slots.find((s) => s.laid && s.key === key)
    if (!c || (c.live && c.live.by === null && (mode !== 'wound' || c.state === 'flee'))) return
    if (T < chapterOf(now, key).start) return
    if (!c.live || mode === 'rejoin') {
      c.live = null
      this._fromAnchor(c, anchor, now)
      return
    }
    c.live.anchor = anchor
    c.live.by = by
    this._adopt(c, anchor, now)
    c.live.ex = anchor[2] - c.sx
    c.live.ez = anchor[4] - c.sz
    c.live.eh = swing(c.sh, anchor[5])
  }

  pending(into = []) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
    return into
  }

  _owe(c, k, mode) {
    const anchor = [c.key, k * TICK_S, c.sx, c.sy, c.sz, c.sh, -1, mode, null, c.end * TICK_S, c.hand, c.cried, c.to]
    this.outbox.push(anchor)
    this.anchored.set(c.key, anchor)
  }

  /** A giant live on a peer's player set to what that client's anchor says it is doing, its scream heard if it is a new one. */
  _adopt(c, anchor, now) {
    const [, T, , , , , , mode, , endAt, hand, cried, to] = anchor
    const k = tickOf(T), end = tickOf(endAt)
    if (cried > c.cried && now - cried < HEARD_S) this._cry(c, mode, cried)
    c.cried = Math.max(c.cried, cried)
    if (mode === 'chase' || mode === 'swing') {
      if (c.state !== 'chase' && c.state !== 'swing') this._chase(c, k)
    } else if (mode === 'greet') {
      if (c.state !== 'greet') this._greet(c, k)
      c.hand = hand
    } else if (mode === 'munch') {
      if (c.state !== 'munch' || c.end !== end) this._munch(c, end - ticksOf(MUNCH_S), hand)
    } else if (mode === 'cower') {
      if (c.state !== 'cower' || c.end !== end) this._cower(c, k, end, to)
    } else if (c.state !== 'flee' || c.end !== end) this._flee(c, k, end, to)
  }

  // -------------------------------------------------------------------------
  // Laying and placing.
  // -------------------------------------------------------------------------

  /** Giant `i` (SIZES) of labyrinth `s`. */
  _lay(c, s, i, now) {
    c.key = keyOf(s, i)
    c.size = SIZES[i]
    c.shy = i > 0
    c.hash = keyHash(c.key)
    c.site = s
    c.m = this.labyrinths.mazeOf(s)
    let round = this.rounds.get(c.key)
    if (round === undefined) this.rounds.set(c.key, (round = roundOf(c.m, c.hash, c.shy)))
    c.round = round
    c.k = c.size / this.asset.height
    c.cried = this.anchored.get(c.key)?.[11] ?? -SCREAM_EVERY_S
    c.hurt = -Infinity
    c.lod = LOD_RUNGS
    c.laid = true
    this._replace(c, now)
  }

  _unlay(c) {
    const p = c.puppet
    if (p) {
      p.release()
      this.batch.remove(p.group)
      this.freePuppets.push(p)
      c.puppet = null
    }
    c.laid = false
    c.live = null
    c.hand = NONE
    this._carry(c)
    c.key = ''
  }

  _place(c, x, z, heading) {
    c.sx = c.lx = c.x = x
    c.sz = c.lz = c.z = z
    c.sh = c.lh = c.heading = c.aim = heading
    c.sy = c.ly = c.y = this.walk.heightAt(x, z)
  }

  /** Placed afresh at `now`: where this chapter's anchor has it, else on its round. */
  _replace(c, now) {
    c.live = null
    const k = tickOf(now)
    c.rec.at = k
    c.turnTick = tickAfter(chapterOf(now, c.key).start + CHAPTER_S)
    const anchor = this.anchored.get(c.key)
    if (anchor && anchor[1] >= chapterOf(now, c.key).start) {
      this._fromAnchor(c, anchor, now)
    } else {
      c.rec.tick = k
      this._toRound(c, k)
    }
  }

  /** Put on its round at tick `k`, facing the way the round goes. */
  _toRound(c, k) {
    const ahead = roundAt(c.round, (k + TICK_HZ) * TICK_S, _at)
    const ax = ahead.x, az = ahead.z
    roundAt(c.round, k * TICK_S, _at)
    this._place(c, _at.x, _at.z, ax === _at.x && az === _at.z ? c.sh : Math.atan2(-(az - _at.z), ax - _at.x))
    c.live = null
    c.empty = -Infinity
    this._onRound(c)
  }

  /** On its round: doing, and holding, what `_at` has it at; a munch whose carrot it has since dropped is only a pause. */
  _onRound(c) {
    c.hand = _at.from >= c.empty ? _at.hold : NONE
    const clip = _at.act === 'munch' && c.hand === NONE ? 'idle' : ACTS[_at.act]
    if (c.state === 'round' && c.clip === clip && Math.abs(c.since - _at.since) <= TICK_S) return
    c.state = 'round'
    c.since = _at.since
    this._play(c, clip, tickOf(_at.since), ROUND_SPEED)
  }

  _fromAnchor(c, anchor, now) {
    const [, T, x, , z, heading, , mode, by] = anchor
    if (!MODES.has(mode)) throw new Error(`Giants: no anchor mode ${mode}`)
    this._place(c, x, z, heading)
    if (mode !== 'rejoin' && now - T < ANCHOR_STALE_S) {
      c.rec.tick = tickOf(T)
      this._golive(c, by, c.rec.tick)
      c.live.anchor = anchor
      this._adopt(c, anchor, now)
      return
    }
    const from = mode === 'rejoin' ? tickOf(T) : tickOf(T + ANCHOR_STALE_S)
    c.rec.tick = Math.min(from, tickOf(now))
    c.cried = Math.max(c.cried, anchor[11])
    this._goBack(c, from, mode === 'rejoin' || mode === 'greet' ? anchor[10] : NONE)
  }

  // -------------------------------------------------------------------------
  // What a giant is doing.
  // -------------------------------------------------------------------------

  /** `clip` from tick `start`, its ground speed `speed` (0 standing), a walk's rate matched to it, a swing's its own, a stoop, a munch and a start to the time each has. */
  _play(c, clip, start, speed) {
    const D = this.durations
    c.clip = clip
    c.stepStart = start
    c.speed = clip === 'walk' ? speed : 0
    c.rate = clip === 'walk' ? (speed * STRIDE * this.asset.height) / (this.asset.gait.walk * HEIGHT_M)
      : clip === 'threaten' ? SWING_RATE : clip === 'gather' ? D.gather / PICK_S : clip === 'munch' ? (D.munch * MUNCH_ROUNDS) / MUNCH_S : clip === 'recoil' ? D.recoil / STARTLE_S : 1
    c.cycle = D[clip] / c.rate
    c.cue++
  }

  _player(by) {
    if (by === null) { _her.x = this.hx; _her.y = this.hy; _her.z = this.hz; return _her }
    for (const p of this.peers) if (p.by === by) return p
    return null
  }

  _golive(c, by, k) {
    c.live = { by, anchor: null, sendTick: k + ticksOf(ANCHOR_S), ex: 0, ez: 0, eh: 0 }
  }

  /** What its fist holds let fall. */
  _drop(c) {
    if (c.hand !== NONE) c.fell = true
    c.hand = NONE
  }

  /** `sound` from its mouth at `rate`, the tallest's. */
  _say(c, sound, rule, rate) {
    this.said.push({ sound, rule, rate: c.size < HEIGHT_M ? rate * SMALL_RATE : rate, x: c.sx, y: c.sy + c.size * 0.8, z: c.sz })
  }

  /** Its scream at world second `at`: in pain, cowering from a flare, or at the sight of her, deeper. */
  _cry(c, mode, at) {
    c.cried = at
    if (mode === 'wound') {
      c.hurt = at
      this._say(c, 'humanScreamMan2', 'giantScream', PAIN_RATE)
    } else this._say(c, 'leafkinScream', 'giantScream', mode === 'cower' ? SCREAM_RATE : SCREAM_RATE * 0.75)
  }

  /** Cowering from tick `k` to `end`, what it held dropped; `after` 1 if it then chases her. */
  _cower(c, k, end, after) {
    this._drop(c)
    c.state = 'cower'
    c.end = end
    c.to = after
    this._play(c, 'cower', k, 0)
  }

  /** Fleeing until tick `end`, what it held dropped: off to cell `to` for the last FLEE_S of it, starting back until then. */
  _flee(c, k, end, to) {
    this._drop(c)
    c.state = 'flee'
    c.end = end
    c.to = to
    if (k < end - ticksOf(FLEE_S)) this._play(c, 'recoil', k, 0)
    else this._play(c, 'walk', k, STOMP_SPEED)
  }

  /** The cell it flees to from the player it is live on: the farthest from them it can walk to in FLEE_S without passing them, or, shut in by them, the farthest of all. */
  _refuge(c) {
    const p = this._player(c.live.by), L = this.labyrinths, cells = c.m.cells
    const at = (id) => (id === cells.length ? c.m.middle : cells[id])
    const far = (id) => Math.hypot(at(id)[0] - p.x, at(id)[1] - p.z)
    const from = L.nodeAt(c.site, c.sx, c.sz), her = L.nodeAt(c.site, p.x, p.z)
    let best = -1
    if (from !== -1) {
      // The maze is a tree but for a loop or two, so the first way found to a cell stands for the shortest.
      const walked = new Map([[from, 0]])
      for (const [id, d] of walked) {
        if (id !== cells.length && (best === -1 || far(id) > far(best))) best = id
        for (const w of c.m.ways[id]) {
          const e = d + Math.hypot(w.x - at(id)[0], w.z - at(id)[1]) + Math.hypot(w.x - at(w.to)[0], w.z - at(w.to)[1])
          if (w.to !== her && !walked.has(w.to) && e < STOMP_SPEED * FLEE_S) walked.set(w.to, e)
        }
      }
    }
    if (best === -1 || best === from) for (let id = 0; id < cells.length; id++) if (best === -1 || far(id) > far(best)) best = id
    return best
  }

  /** Frightened by her at tick `k`, this client its authority: a scream unless a shy one has screamed within SCREAM_EVERY_S, and off. */
  _fright(c, k) {
    this._golive(c, null, k)
    const since = k * TICK_S - c.cried
    if (!c.shy || since < 0 || since >= SCREAM_EVERY_S) this._cry(c, 'flee', k * TICK_S)
    this._flee(c, k, k + (c.shy ? ticksOf(STARTLE_S) : 0) + ticksOf(FLEE_S), this._refuge(c))
    this._owe(c, k, 'flee')
  }

  /** After the player it is live on from tick `k`. */
  _chase(c, k) {
    c.state = 'chase'
    this._play(c, 'walk', k, STOMP_SPEED)
  }

  /** Coming to her hand from tick `k`, keeping what it holds. */
  _greet(c, k) {
    c.state = 'greet'
    c.foodAt = k
    this._play(c, 'idle', k, 0)
  }

  /** Munching `gift` from tick `k`, with a squeal, what it held before dropped. */
  _munch(c, k, gift) {
    this._drop(c)
    c.hand = gift
    c.state = 'munch'
    c.end = k + ticksOf(MUNCH_S)
    this._play(c, 'munch', k, 0)
    if (this._recent(c, k)) this._say(c, 'leafkinSqueal', 'giantMutter', SQUEAL_RATE)
  }

  _unlive(c, k) {
    if (c.state !== 'greet') c.hand = NONE
    if (c.live.by === null) this._owe(c, k, 'rejoin')
    c.live = null
    this._goBack(c, k, c.hand)
  }

  _goBack(c, k, hand) {
    c.state = 'back'
    c.hand = hand
    this._play(c, 'walk', k, STOMP_SPEED)
  }

  /** Whether tick `k` is the present, not one of a catch-up: what is heard, and seen of her, only counts then. */
  _recent(c, k) { return c.rec.at - k < TICK_HZ }

  /** The carrot or mushroom in her own hand nearest it, or null. */
  _food(c) {
    let best = null, near = Infinity
    for (const l of this.lures) {
      if (l.by !== null || !FOODS.has(l.kind)) continue
      const d = Math.hypot(l.x - c.sx, l.z - c.sz)
      if (d < near) { near = d; best = l }
    }
    return best
  }

  /** Whether no wall stands between its eyes and the head `p`. */
  _clear(c, p) {
    const dx = p.x - c.sx, dz = p.z - c.sz, ey = c.sy + c.size * EYE_AT
    const n = Math.ceil(Math.hypot(dx, dz) / 0.2)
    for (let i = 2; i < n - 1; i++) {
      const f = i / n, x = c.sx + dx * f, z = c.sz + dz * f
      if (this.labyrinths.wallAt(x, z) && lerp(ey, p.y, f) < this.walk.heightAt(x, z) + POST_HEIGHT) return false
    }
    return true
  }

  /** Whether the player `p`, `d` off, is within `reach` with no wall between their bodies: flat, where _clear looks over the tops. */
  _reaches(c, p, d, reach) {
    if (d > reach) return false
    const n = Math.ceil(d / 0.2)
    for (let i = 1; i < n; i++) if (this.labyrinths.wallAt(c.sx + ((p.x - c.sx) * i) / n, c.sz + ((p.z - c.sz) * i) / n)) return false
    return true
  }

  /** Whether it sees her at tick `k`. */
  _sees(c, k) {
    if (!this._recent(c, k)) return false
    const p = this._player(null), dx = p.x - c.sx, dz = p.z - c.sz
    return dx * dx + dz * dz < NOTICE_M * NOTICE_M && p.y - c.sy <= ABOVE_M && (this.glow || Math.abs(swing(c.sh, Math.atan2(-dz, dx))) < NOTICE_HALF) && (!c.shy || this._clear(c, p))
  }

  /** At the sight of her at tick `k`: frightened by what she holds up close; else the tall one goes after her, and a shy one comes to be fed, or, unless she has just fed it, is frightened. */
  _notice(c, k) {
    if (this.dread && Math.hypot(this.hx - c.sx, this.hz - c.sz) <= DREAD_M) { this._fright(c, k); return }
    if (!c.shy) {
      this._golive(c, null, k)
      this._chase(c, k)
      this._owe(c, k, 'chase')
      return
    }
    if (this._food(c) !== null) {
      this._golive(c, null, k)
      this._greet(c, k)
      this._owe(c, k, 'greet')
      return
    }
    const since = k * TICK_S - (this.fed.get(c.key) ?? -Infinity)
    if (since < 0 || since >= FED_S) this._fright(c, k)
  }

  _turn(c) {
    const s = swing(c.sh, c.aim)
    c.sh += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * TICK_S)
    return Math.max(0, Math.cos(s))
  }

  /** One tick toward (tx, tz) at `speed` along the graph: through the next opening on the way to the node holding it; one outside is gone after to the entrance's cell. Stands once there. */
  _go(c, tx, tz, speed, k) {
    const L = this.labyrinths, m = c.m
    const inside = m.offs[m.offs.length - 2] + m.entrance
    let goal = L.nodeAt(c.site, tx, tz)
    if (goal === -1) { goal = inside; [tx, tz] = m.cells[inside] }
    const node = L.nodeAt(c.site, c.sx, c.sz)
    let ax = tx, az = tz
    if (node === -1) {
      [ax, az] = m.cells[inside]
    } else if (node !== goal) {
      const path = L.pathOf(c.site, node, goal, _path)
      const w = m.ways[node].find((v) => v.to === path[1])
      ax = w.x; az = w.z
      if (Math.hypot(ax - c.sx, az - c.sz) < ARRIVE_M) {
        if (path.length > 2) { const v = m.ways[path[1]].find((u) => u.to === path[2]); ax = v.x; az = v.z } else { ax = tx; az = tz }
      }
    }
    const d = Math.hypot(ax - c.sx, az - c.sz)
    if (d < 0.05) {
      if (c.clip !== 'idle') this._play(c, 'idle', k, 0)
      return
    }
    if (c.clip !== 'walk' || c.speed !== speed) this._play(c, 'walk', k, speed)
    c.aim = Math.atan2(-(az - c.sz), ax - c.sx)
    const step = Math.min(d, speed * TICK_S * this._turn(c))
    c.sx += Math.cos(c.sh) * step
    c.sz -= Math.sin(c.sh) * step
    c.sy = this.walk.heightAt(c.sx, c.sz)
  }

  /** Whether another giant coming to the same hand stands nearer it, in its way. */
  _behind(c, p, d) {
    return this.slots.some((o) => o !== c && o.laid && o.site === c.site && (o.state === 'greet' || o.state === 'munch') &&
      Math.hypot(o.sx - c.sx, o.sz - c.sz) < (o.size + c.size) * 0.3 && Math.hypot(p.x - o.sx, p.z - o.sz) < d)
  }

  /** One tick of the chase of the player `p`, `d` off: a swing runs out, its blow landing BLOW_AT through if she is still in reach; else it swings at her once in reach or goes round to her. */
  _hunt(c, k, p, d) {
    if (c.state === 'swing') {
      c.aim = Math.atan2(-(p.z - c.sz), p.x - c.sx)
      this._turn(c)
      if (k === c.blowTick && c.live.by === null && this._reaches(c, p, d, REACH_M + SLACK_M)) this.owed.push({ hp: BLOW, x: c.sx, z: c.sz })
      if (k >= c.end) this._chase(c, k)
    } else if (this._reaches(c, p, d, REACH_M)) {
      const n = ticksOf(this.durations.threaten / SWING_RATE)
      c.state = 'swing'
      c.end = k + n
      c.blowTick = k + Math.round(n * BLOW_AT)
      this._play(c, 'threaten', k, 0)
    } else this._go(c, p.x, p.z, STOMP_SPEED, k)
  }

  /** One live tick: a fright, a cower or a munch runs to its end, then back to its round, to its chase, or to her hand if there is more in it; the tall one hunts her; coming to her hand, it walks up to `stand` of her and takes what is within its reach. A player lost (gone from the room, past FORGET_M, above ABOVE_M, or a peer's anchor stale) is forgotten. */
  _stepLive(c, k) {
    const live = c.live, mine = live.by === null
    const p = this._player(live.by)
    const fresh = mine || (live.anchor !== null && k * TICK_S - live.anchor[1] < ANCHOR_STALE_S)
    const d = p === null ? Infinity : Math.hypot(p.x - c.sx, p.z - c.sz)
    const near = d <= FORGET_M && p.y - c.sy <= ABOVE_M
    if (!fresh) { this._unlive(c, k); return }
    if (c.state === 'flee') {
      if (k >= c.end) { this._unlive(c, k); return }
      if (k >= c.end - ticksOf(FLEE_S)) this._go(c, ...c.m.cells[c.to], STOMP_SPEED, k)
      else if (p !== null) { c.aim = Math.atan2(-(p.z - c.sz), p.x - c.sx); this._turn(c) }
    } else if (c.state === 'cower') {
      if (k >= c.end) {
        if (c.to !== 1 || !near) { this._unlive(c, k); return }
        this._chase(c, k)
      }
    } else if (mine && this.dread && d <= DREAD_M) {
      this._fright(c, k)
      return
    } else if (c.state === 'munch') {
      this._chew(c, k)
      if (k >= c.end) {
        c.hand = NONE
        if (!mine) { this._play(c, 'idle', k, 0); c.state = 'greet' } else if (near && this._food(c) !== null) { this._greet(c, k); this._owe(c, k, 'greet') } else { this._unlive(c, k); return }
      }
    } else if (!near) {
      this._unlive(c, k)
      return
    } else if (!c.shy) {
      this._hunt(c, k, p, d)
    } else {
      if (mine) {
        const food = this._food(c)
        if (food !== null) c.foodAt = k
        else if (k - c.foodAt > ticksOf(PATIENCE_S)) { this._unlive(c, k); return }
        if (food !== null && this._recent(c, k) && Math.hypot(food.x - c.sx, food.z - c.sz) <= reachOf(c.size) && this._clear(c, p)) {
          const rec = this.feed(food)
          this.lures = this.lures.filter((l) => l !== food)
          // Null: another creature had it first this frame.
          if (rec !== null) {
            this.fed.set(c.key, k * TICK_S)
            this._munch(c, k, rec.kind === 'mushroom' ? MUSHROOM + rec.variant : rec.variant)
            this._owe(c, k, 'munch')
            return
          }
        }
      }
      const stand = standOf(c.size) + (c.clip === 'walk' ? 0 : 0.5)
      if ((d <= stand && this._clear(c, p)) || this._behind(c, p, d)) {
        if (c.clip !== 'idle') this._play(c, 'idle', k, 0)
        c.aim = Math.atan2(-(p.z - c.sz), p.x - c.sx)
        this._turn(c)
      } else this._go(c, p.x, p.z, ROUND_SPEED, k)
    }
    if (!mine) {
      const f = TICK_S / CORRECT_S
      c.sx += live.ex * f; live.ex -= live.ex * f
      c.sz += live.ez * f; live.ez -= live.ez * f
      c.sh += live.eh * f; live.eh -= live.eh * f
    } else if (k >= live.sendTick) {
      this._owe(c, k, c.state)
      live.sendTick = k + ticksOf(ANCHOR_S)
    }
  }

  /** Munching at tick `k`, a crunch as its teeth meet. */
  _chew(c, k) {
    const at = (j) => Math.floor(((j - c.stepStart) * TICK_S) / c.cycle - BITE_AT)
    if (at(k) > at(k - 1) && at(k) >= 0 && this._recent(c, k)) this._say(c, 'eat', 'giantMutter', CHEW_RATE)
  }

  _step(c, k) {
    c.lx = c.sx; c.ly = c.sy; c.lz = c.sz; c.lh = c.sh
    if (k >= c.turnTick) {
      // At the chapter turn one not live is on its round, so a joiner past the relay's memory of its anchor lays it where every resident has it.
      c.turnTick += CHAPTER_S * TICK_HZ
      if (c.state === 'back') this._toRound(c, k)
    }
    if (c.live) { this._stepLive(c, k); return }
    roundAt(c.round, k * TICK_S, _at)
    if (c.state === 'back') {
      this._go(c, _at.x, _at.z, STOMP_SPEED, k)
      if (Math.hypot(_at.x - c.sx, _at.z - c.sz) < ARRIVE_M) {
        if (c.hand !== _at.hold) this._drop(c)
        c.empty = c.hand === NONE ? k * TICK_S : -Infinity
        this._onRound(c)
      }
    } else {
      const dx = _at.x - c.sx, dz = _at.z - c.sz
      if (dx * dx + dz * dz > 1e-8) c.aim = Math.atan2(-dz, dx)
      this._turn(c)
      c.sx = _at.x; c.sz = _at.z
      c.sy = this.walk.heightAt(c.sx, c.sz)
      this._onRound(c)
      if (c.clip === 'munch') this._chew(c, k)
    }
    if (this._sees(c, k)) this._notice(c, k)
  }

  _pose(c) {
    const a = c.rec.alpha
    c.x = lerp(c.lx, c.sx, a)
    c.y = lerp(c.ly, c.sy, a)
    c.z = lerp(c.lz, c.sz, a)
    c.heading = c.lh + swing(c.lh, c.sh) * a
  }

  /** One frame at world time `now`: the giants laid for each labyrinth within LAY_M of her head (hx, hy, hz), each stepped to `now` and drawn. `peers` the other players' heads, each `{ x, y, z, by }`; `lures` what is in every hand (hands.js lures); `feed(lure)` takes one of hers from her hand, its record back. */
  update(hx, hy, hz, now, peers, dt, lures, feed) {
    if (!this.loaded) return this.lazy.want()
    if (!Number.isFinite(now)) throw new Error(`Giants.update needs the world time, got ${now}`)
    this.hx = hx; this.hy = hy; this.hz = hz
    this.peers = peers
    this.lures = lures
    this.feed = feed
    this.frame++
    const sites = this.labyrinths.sitesIn(hx - LAY_M, hz - LAY_M, hx + LAY_M, hz + LAY_M, _sites)
    for (const c of this.slots) if (c.laid && !sites.includes(c.site)) this._unlay(c)
    for (const s of sites) {
      if (this.slots.some((c) => c.laid && c.site === s)) continue
      for (let i = 0; i < SIZES.length; i++) {
        const c = this.slots.find((q) => !q.laid)
        if (!c) throw new Error(`Giants: more than ${MAX / SIZES.length} labyrinths within ${LAY_M} m`)
        this._lay(c, s, i, now)
      }
    }
    for (const c of this.slots) if (c.laid) this._tick(c, now, dt)
  }

  _tick(c, now, dt) {
    const want = tickOf(now)
    if (want - c.rec.at > CATCH_UP_TICKS) this._replace(c, now)
    c.rec.at = want
    stepTo(c.rec, now, (k) => this._step(c, k))
    if (c.rec.tick < want) return
    this._pose(c)
    c.lod = critterTier(c.size, Math.hypot(c.x - this.hx, c.y - this.hy, c.z - this.hz), c.lod)
    const show = c.lod === LOD_RUNGS ? -1 : c.lod
    if (show === -1 && !c.puppet) { this._carry(c); return }
    if (!c.puppet) {
      c.puppet = this.freePuppets.pop()
      this.batch.add(c.puppet.group)
      c.puppet.play(c.clip, c.cue, (c.rec.tick - c.stepStart) * TICK_S * c.rate)
    }
    const puppet = c.puppet
    puppet.show(show)
    if (puppet.baked) reddened(puppet.tint.setRGB(1, 1, 1), redAt(c.hurt, now))
    _pos.set(c.x, c.y, c.z)
    _quat.setFromAxisAngle(UP, c.heading)
    _scl.setScalar(c.k)
    _mat.compose(_pos, _quat, _scl)
    puppet.play(c.clip, c.cue)
    puppet.mixer.timeScale = c.rate
    groundFeet(puppet, c, this.walk, PLANTED, (this.frame + c.id) % REPLANT_EVERY === 0)
    puppet.step(dt)
    puppet.group.matrix.copy(_mat)
    puppet.group.matrixWorldNeedsUpdate = true
    if (puppet.done) {
      puppet.release()
      this.batch.remove(puppet.group)
      this.freePuppets.push(puppet)
      c.puppet = null
    }
    this._carry(c)
  }

  /** What its fist holds, drawn there by the hands' carrier; let fall, it is loose on the ground, hers to pick up. One whose body is not drawn draws nothing. */
  _carry(c) {
    if (c.carrier !== null && (c.carried !== c.hand || c.fell || c.puppet === null)) {
      if (c.fell) c.carrier.scatter()
      c.carrier.release()
      c.carrier = null
    }
    c.fell = false
    if (c.hand === NONE || c.puppet === null) return
    if (c.carrier === null) {
      if (this.hands.carriers >= CARRIERS) return
      const src = c.hand >= MUSHROOM ? this.mushrooms : this.carrots
      c.carrier = this.hands.carry(c.key, c.size * HELD_SPAN)
      c.carrier.add(src.record(c.hand % MUSHROOM), src)
      c.carried = c.hand
    }
    const [wrist, knuckle] = FIST.map((name) => c.puppet.bones.find((b) => b.name === name))
    _wrist.setFromMatrixPosition(wrist.matrixWorld)
    _palm.setFromMatrixPosition(knuckle.matrixWorld)
    _palm.addScaledVector(_wrist.subVectors(_palm, _wrist), PALM).applyMatrix4(c.puppet.group.matrix)
    c.carrier.grip(_palm.x, _palm.y, _palm.z, c.heading)
  }

  dispose() {
    for (const c of this.slots) if (c.carrier !== null) { c.carrier.release(); c.carrier = null }
    this.batch.parent?.remove(this.batch)
    for (const m of this.materials) m.dispose()
    this.asset?.map?.dispose()
    for (const geo of this.asset?.tiers ?? []) geo.dispose()
  }
}
