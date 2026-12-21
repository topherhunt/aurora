// The dreapers (design/39-caves.md §11): 2 m dark-furred yetis keeping a few of a cave's deeper gems, stalkers (stalkers.js) that follow her muttering in a guttural chatter and scream at her for a gem taken in their sight, or at a woken bone drake, which they run from.

import THREE from '../../three-instance.js'
import { lazyLoad } from '../lazy-load.js'
import { mulberry32 } from '../../sim/mathx.js'
import { MOUTH_CLEAR_M, buildNet, fromDoors } from '../caves/route.js'
import { GEMS, veinList } from '../caves/veins.js'
import { rayRock } from '../caves/chalk.js'
import { FELL, SINGE, redAt, reddened } from '../singe.js'
import { CRITTER_GLB, critterTier } from './critters.js'
import { groundFeet, loadSkinnedAsset, makePuppetMaterials, makeSettledMaterial } from './puppet.js'
import { makePuppet } from './baked-puppet.js'
import { LOD_TIERS } from './snowmen.js'
import { caveKey, parseCaveKey } from '../cave-host.js'
import { giftClips } from './arm-clips.js'
import { Stalkers, dryWays, nearWay, within } from './stalkers.js'

export const DREAPER = {
  heightM: 2,
  // The share of a cave's gems that have one, and how far by path from its gem it patrols; a gem with no dry two-way passage within anchorM (one off a pool or a drop) never does. A gem's odds of being kept go as its path from a mouth to the power `deep`.
  share: 0.44,
  deep: 4,
  leashM: 50,
  anchorM: 20,
  // After her it keeps up with a headset's 1.45 m/s walk; a desk's 2.9 m/s or a teleport's 6 (main.js TELEPORT_RANGE / TELEPORT_COOLDOWN_S) leaves it behind.
  walkMps: 0.9,
  chaseMps: 2,
  fleeMps: 2.6,
  seeM: 10,
  eyeM: 1.8,
  // Three sword cuts.
  hp: 3 * SINGE.hp,
  followM: 3,
  yellS: 1.5,
  // A cave cap's ambush (eating.js): `n` summoned pathM by path from her, on their way to her by path without a sound for up to homeS.
  ambush: { n: 3, pathM: 50 },
  homeS: 60,
  alarmS: 1.3,
  recoilS: 0.6,
  fleeS: 8,
  // A flare shot within cowerM has it moan and cower cowerS; a sword it sees, in anyone's hand, sends it dreadM or more off by path.
  cowerM: 30,
  cowerS: [30, 45],
  dreadM: 50,
  // A woken bone drake it sees within drakeM, on any side, sends it screaming drakeRunM or more off by path from it, forgetting whoever it was after.
  drakeM: 15,
  drakeRunM: 80,
  loseS: 6,
  forgetM: 30,
  turnBack: 0.03,
  pause: 0.015,
  pauseS: [2, 6],
  mutterS: [8, 20],
  angryS: [3, 7],
  awakeM: 70,
}
// Coats, multipliers on the yeti's white fur: each dreaper wears one, its brightness jittered by COAT_JITTER. Only a baked body (puppetMode's default) carries its own; a skinned one wears COAT_BASE.
export const COATS = [[0.2, 0.12, 0.07], [0.28, 0.06, 0.05], [0.07, 0.1, 0.26], [0.08, 0.17, 0.09], [0.17, 0.08, 0.22], [0.1, 0.1, 0.11], [0.26, 0.17, 0.06]]
export const COAT_BASE = COATS[0]
const COAT_JITTER = 0.2
// Puppets drawn at once: the nearest this many.
export const MAX_DRAWN = 6
export const CLIPS = ['idle', 'walk', 'run', 'threaten', 'recoil', 'lie', 'cower']
const ONE_SHOT = new Set(['recoil', 'lie'])
const PLANTED = new Set(['idle', 'cower'])
const FADE_S = 0.25
const REPLANT_EVERY = 6
const CHATTERS = 4
// States in which a drake in view sends it running.
const DRAKE_SHY = new Set(['wander', 'pause', 'return', 'alarm', 'yell', 'chase', 'home', 'cower'])

// States that let go of whatever it holds.
const UNHANDED = new Set(['recoil', 'flee', 'dread', 'cower', 'dead'])

const UP = new THREE.Vector3(0, 1, 0)
const _quat = new THREE.Quaternion()
const _pos = new THREE.Vector3()
const _pose = { x: 0, y: 0, z: 0, h: 0 }
const _scl = new THREE.Vector3()

/** Where `plan` puts its dreapers: [{ gem, at, leash }], `gem` the guarded vein's id, `at` the net vertex past MOUTH_CLEAR_M in it starts on, `leash` the Set of vertices it patrols. Share of all the gems, dealt to those a dreaper can reach from past MOUTH_CLEAR_M; deterministic from the seed. */
export function dreaperHomes(plan, net = buildNet(plan.graph), ways = dryWays(plan, net)) {
  const rand = mulberry32((plan.seed ^ 0xd4ea) >>> 0)
  const walk = fromDoors(net, plan.doors), past = (v) => walk[v] >= MOUTH_CLEAR_M
  const gems = veinList(plan).filter((v) => GEMS.includes(v.kind))
  const open = []
  for (const v of gems) {
    const anchor = nearWay(net, ways, v.x, v.floor, v.z)
    if (past(anchor) && Math.hypot(net.x[anchor] - v.x, net.y[anchor] - v.floor, net.z[anchor] - v.z) <= DREAPER.anchorM) open.push({ v, anchor, deal: -Math.log(1 - rand()) / v.path ** DREAPER.deep })
  }
  open.sort((a, b) => a.deal - b.deal)
  return open.slice(0, Math.round(gems.length * DREAPER.share)).map(({ v, anchor }) => {
    const leash = [...within(net, ways, anchor, DREAPER.leashM)], starts = leash.filter(past)
    return { gem: v.id, at: starts[Math.floor(rand() * starts.length)], leash: new Set(leash) }
  })
}

export class Dreapers extends Stalkers {
  /** `opts.draw` false keeps it a sim alone (the gate), with no asset ever loaded; `opts.cave` the shared CaveHost. */
  constructor({ draw = true, cave = null } = {}) {
    super('dreapers', DREAPER, { prefix: 'dp', tallyPrefix: 'dq', clips: CLIPS, cave })
    this.plain = makeSettledMaterial('dreapers')
    this.plain.color.setRGB(...COAT_BASE)
    this.materials.push(this.plain)
    this.puppetMats = []
    for (let i = 0; i < MAX_DRAWN; i++) {
      const mats = makePuppetMaterials('dreapers', this.plain)
      for (const m of [mats.in, mats.out]) m.color.setRGB(...COAT_BASE)
      this.puppetMats.push(mats)
      this.materials.push(mats.in, mats.out)
    }
    this.freePuppets = []
    this.asset = null
    this.durations = null
    this.loaded = false
    this.draw = draw
    if (draw) this.lazy = lazyLoad(() => this.load())
    this.frame = 0
    this._ground = { heightAt: (x, z) => this._floor(x, z, this._hintY) + this.oy }
    this._hintY = 0
    // The cave's woken bone drakes this frame (BoneDrakes.awake: world x, y, z), set by main.js.
    this.drakes = []
  }

  async load() {
    const asset = await loadSkinnedAsset(CRITTER_GLB.snowman, { tiers: LOD_TIERS, clips: CLIPS, extras: 'biped' })
    if (!(asset.extras.height > 0) || !(asset.extras.gait?.walk > 0) || !(asset.extras.gait?.run > 0)) throw new Error(`${CRITTER_GLB.snowman}: no height or walk and run speeds in its extras -- re-ship it`)
    this.setAsset(giftClips({ ...asset, ...asset.extras }))
    return true
  }

  setAsset(asset) {
    this.asset = asset
    this.durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
    for (const name of CLIPS) if (!(this.durations[name] > 0)) throw new Error(`Dreapers: the asset carries no ${name} clip`)
    this.plain.map = asset.map
    this.plain.needsUpdate = true
    for (const mats of this.puppetMats) {
      for (const m of [mats.in, mats.out]) { m.map = asset.map; m.needsUpdate = true }
      this.freePuppets.push(makePuppet(asset, mats, { clipFade: FADE_S, oneShot: ONE_SHOT }))
    }
    this.loaded = true
  }

  _homes(plan, net, ways) {
    return dreaperHomes(plan, net, ways)
  }

  _dress(home, rand) {
    const coat = COATS[Math.floor(rand() * COATS.length)], shade = 1 + COAT_JITTER * (2 * rand() - 1)
    return {
      coat: new THREE.Color(...coat.map((c, n) => (c * shade) / COAT_BASE[n])),
      lod: LOD_TIERS, puppet: null,
      // A clip played over what it is doing, `{ clip, cue, T, till }` or null (beast-gifts.js).
      act: null,
      k: 1, heading: 0, body: { x: 0, y: 0, z: 0, size: DREAPER.heightM, clip: 'walk', cycle: 1, speed: 0 },
    }
  }

  /** Catching sight of her it mutters; a gem taken, a cut, a sword seen and its death it screams; a flare it moans at, the scream slowed. */
  _cry(d, what) {
    if (what === 'seen') this._utter(d)
    else this._say(d, 'leafkinScream', 'dreaperScream', { yell: 0.6, cut: 0.75, dread: 0.9, cower: 0.4, dead: 0.5 }[what])
  }

  /** As the host, a drake in view sends it off; otherwise the stalker's step. */
  _step(d) {
    if (this.host && DRAKE_SHY.has(d.state)) {
      const f = this._drakeSeen(d)
      if (f !== null) {
        d.px = d.x; d.py = d.y; d.pz = d.z; d.ph = d.h
        this._flee(d, { x: f.x, feet: f.y - this.oy, z: f.z }, 1.25 * DREAPER.drakeRunM, DREAPER.drakeRunM)
        d.prey = -1
        d.state = 'dread'
        this._cry(d, 'dread')
        return
      }
    }
    super._step(d)
  }

  /** A woken drake within drakeM of its eye with no rock between, or null. */
  _drakeSeen(d) {
    const ey = d.y + DREAPER.eyeM
    for (const f of this.drakes) {
      const dx = f.x - d.x, dy = f.y - this.oy + 0.5 - ey, dz = f.z - d.z, dist = Math.hypot(dx, dy, dz)
      if (dist > DREAPER.drakeM) continue
      if (dist < 0.5 || !rayRock(this.field, d.x, ey, d.z, dx / dist, dy / dist, dz / dist, dist - 0.3, [0, 0, 0])) return f
    }
    return null
  }

  _utter(d) {
    this._say(d, `dreaperChatter${1 + Math.floor(this.voice() * CHATTERS)}`, 'dreaperChatter', d.pitch)
  }

  // -- what it takes from a hand (beast-gifts.js) --------------------------------

  _holder(d) { return { key: caveKey(this.prefix, this.plan.seed, d.id), c: d, layer: this, puppet: d.puppet, x: d.body.x, y: d.body.y, z: d.body.z, size: DREAPER.heightM, heading: d.heading, dy: this.oy } }
  holders(into) {
    for (const d of this.list) if (d.puppet !== null) into.push(this._holder(d))
  }
  holder(key) {
    if (this.plan === null || !key.startsWith(`${this.prefix}:`)) return null
    const [seed, id] = parseCaveKey(key)
    const d = seed === this.plan.seed.toString(36) ? this.list.find((q) => q.id === id) : undefined
    return d === undefined ? null : this._holder(d)
  }
  wants() { return true }
  handsOff(d) { return UNHANDED.has(d.state) }
  speaks() { return this.host }
  grasp(d, clip, T, s) {
    // The room's clock to this layer's own.
    const at = T + this.now - this.cave.seconds
    d.act = { clip, cue: Math.round(T * 1000), T: at, till: at + s }
    d.stand = at + s
  }
  /** It mutters at a thing taken or let fall; robbed, it grumbles, or rails at whoever is nearest and goes after them. */
  remark(d, what, roll) {
    if (this.handsOff(d)) return
    if (what !== 'robbed' || roll >= 0.5) { this._utter(d); return }
    d.act = null
    d.stand = -Infinity
    if (this.host && this.players.length > 0) this._rail(d, this._nearest(d.x, d.z))
  }

  /** Every drawn dreaper on its feet, for the ear: x, y, z (world), size, clip, cycle and speed. */
  bodies(into) {
    for (const d of this.list) if (d.puppet !== null && d.state !== 'dead') into.push(d.body)
    return into
  }

  /** One frame underground: simulate, then the nearest MAX_DRAWN drawn. */
  update(dt, eye, feet) {
    if (this.draw && !this.loaded) this.lazy.want()
    this.simulate(dt, eye, feet)
    if (this.loaded && this.plan !== null) this._draw(dt)
  }

  // -------------------------------------------------------------------------

  _release(d) {
    const p = d.puppet
    if (p === null) return
    p.release()
    this.batch.remove(p.group)
    this.freePuppets.push(p)
    d.puppet = null
  }

  _rate(d) {
    const k = DREAPER.heightM / this.asset.height
    if (d.clip === 'walk' || d.clip === 'run') return d.speed > 0 ? d.speed / (this.asset.gait[d.clip] * k) : 1
    if (d.clipS > 0) return this.durations[d.clip] / d.clipS
    return 1
  }

  _draw(dt) {
    const her = this.her, k = DREAPER.heightM / this.asset.height
    this.frame++
    const near = []
    for (const d of this.list) {
      const dist = Math.hypot(d.x - her.x, d.y - her.y, d.z - her.z)
      d.lod = d.gone || dist > DREAPER.awakeM ? LOD_TIERS : critterTier(DREAPER.heightM, dist, d.lod, LOD_TIERS)
      if (d.lod < LOD_TIERS) near.push([dist, d])
      else if (d.puppet !== null) {
        d.puppet.show(-1)
        d.puppet.step(dt)
        if (d.puppet.done) this._release(d)
      }
    }
    near.sort((a, b) => a[0] - b[0])
    for (let i = MAX_DRAWN; i < near.length; i++) if (near[i][1].puppet !== null) this._release(near[i][1])
    for (let i = 0; i < Math.min(MAX_DRAWN, near.length); i++) {
      const d = near[i][1]
      // Every body held by one nearer or still fading out: this one waits.
      if (d.puppet === null && this.freePuppets.length === 0) continue
      d.k = k
      const { x, y, z, h } = this._at(d, _pose)
      d.heading = h
      const rate = this._rate(d)
      if (d.puppet === null) {
        d.puppet = this.freePuppets.pop()
        this.batch.add(d.puppet.group)
      }
      const p = d.puppet
      p.show(d.lod)
      const act = d.act !== null && this.now < d.act.till && !this.handsOff(d) ? d.act : null
      if (act === null) p.play(d.clip, d.cue)
      else p.play(act.clip, act.cue, this.now - act.T > 0.3 ? this.now - act.T : -1)
      p.mixer.timeScale = act === null ? rate : 1
      if (p.baked) {
        p.tint.copy(d.coat)
        reddened(p.tint, redAt(d.state === 'dead' ? d.deadAt : d.hurtAt, this.now))
        if (d.state === 'dead') p.tint.multiplyScalar(Math.max(0, 1 - (this.now - d.deadAt) / FELL.dark))
      }
      // groundFeet reads c.x, c.y, c.z in the frame heightAt answers in: world, here.
      const c = { x, y: y + this.oy, z, heading: d.heading, k, speed: d.state === 'dead' ? 1 : d.speed, clip: d.clip }
      this._hintY = y
      groundFeet(p, c, this._ground, PLANTED, (this.frame + d.id) % REPLANT_EVERY === 0)
      p.step(dt)
      _pos.set(x, y, z)
      _quat.setFromAxisAngle(UP, d.heading)
      _scl.setScalar(k)
      p.group.matrix.compose(_pos, _quat, _scl)
      p.group.matrixWorldNeedsUpdate = true
      const b = d.body
      b.x = x; b.y = y + this.oy; b.z = z; b.clip = d.clip; b.speed = d.speed; b.cycle = this.durations[d.clip] / rate
    }
  }

  dispose() {
    super.dispose()
    this.asset?.map?.dispose()
    for (const geo of this.asset?.tiers ?? []) geo.dispose()
  }
}
