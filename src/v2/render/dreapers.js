// The dreapers (design/39-caves.md §11): 2 m dark-furred yetis keeping half a cave's gems, patrolling, chasing and striking her, fleeing her sword. Local to each client, as the cave spiders are. The sim steps in cave-local metres, every PATROL_S on patrol and every TICK_S otherwise, and the draw lerps between steps.

import THREE from '../../three-instance.js'
import { lazyLoad } from '../lazy-load.js'
import { mulberry32 } from '../../sim/mathx.js'
import { swing } from '../../sim/score.js'
import { buildNet, shortest, walkBack } from '../caves/route.js'
import { GEMS, veinList } from '../caves/veins.js'
import { columnAt } from '../caves/props.js'
import { rayRock } from '../caves/chalk.js'
import { FELL, SINGE, redAt, reddened } from '../singe.js'
import { CRITTER_GLB, critterTier } from './critters.js'
import { groundFeet, loadSkinnedAsset, makePuppetMaterials, makeSettledMaterial } from './puppet.js'
import { makePuppet } from './baked-puppet.js'
import { LOD_TIERS } from './snowmen.js'

export const DREAPER = {
  heightM: 2,
  // The share of a cave's gems that have one, and how far by path from its gem it patrols; a gem with no two-way passage within anchorM (one off a sump or a drop) never does.
  share: 0.5,
  leashM: 50,
  anchorM: 20,
  // Ground speeds: patrolling, after her (she outruns it only at a desk's 2.9 m/s, not at a headset's 1.45 walk), and fleeing her sword.
  walkMps: 0.9,
  chaseMps: 2,
  fleeMps: 2.6,
  // It sees her within seeM in the half of the world it faces, with no rock between its eye and hers.
  seeM: 10,
  eyeM: 1.8,
  // Three sword cuts.
  hp: 3 * SINGE.hp,
  // It strikes within reachM; each swing lasts swingS, its blow landing halfway if she is still within reachM + slackM.
  blow: 15,
  swingS: [1.5, 2.5],
  reachM: 1.5,
  slackM: 0.5,
  // The scream and gesture before it comes on; the flinch from a cut before it runs.
  alarmS: 1.3,
  recoilS: 0.6,
  fleeS: 8,
  // Chasing, it gives her up once it has not seen her for loseS or she is forgetM away.
  loseS: 6,
  forgetM: 30,
  // At each point of its patrol: the odds it turns round of its own accord, or stands a while.
  turnBack: 0.03,
  pause: 0.015,
  pauseS: [2, 6],
  // Seconds between its growls, on patrol and after her.
  growlS: [8, 20],
  angryS: [3, 7],
  awakeM: 70,
}
// Coats, multipliers on the yeti's white fur: each dreaper wears one, its brightness jittered by COAT_JITTER. Only a baked body (puppetMode's default) carries its own; a skinned one wears COAT_BASE.
export const COATS = [[0.2, 0.12, 0.07], [0.28, 0.06, 0.05], [0.07, 0.1, 0.26], [0.08, 0.17, 0.09], [0.17, 0.08, 0.22], [0.1, 0.1, 0.11], [0.26, 0.17, 0.06]]
const COAT_BASE = COATS[0]
const COAT_JITTER = 0.2
// Routes (a whole-net Dijkstra each, ~0.5 ms on a desktop) a frame's chasers may plan between them.
const ROUTES_PER_FRAME = 1
export const TICK_S = 0.1
// On patrol it looks for her and takes its ground no oftener than this.
export const PATROL_S = 1
const PATROLLING = new Set(['wander', 'pause', 'return'])
const tickOf = (d) => (PATROLLING.has(d.state) ? PATROL_S : TICK_S)
// The most posts one patrol step may pass.
const POSTS = 8
// Puppets drawn at once: the nearest this many.
export const MAX_DRAWN = 6
export const CLIPS = ['idle', 'walk', 'run', 'threaten', 'recoil', 'lie']
const ONE_SHOT = new Set(['recoil', 'lie'])
const PLANTED = new Set(['idle'])
const TURN_RATE = 3
const ARRIVE_M = 0.4
// A step straight at her that climbs more than this, or finds no floor, sends it round by the net instead.
const STEP_UP_M = 0.7
const REPATH_S = 1
const FADE_S = 0.25
const REPLANT_EVERY = 6
const SCREAM = { sound: 'leafkinScream', rule: 'dreaperScream' }
const GROWL = { sound: 'dreaperGrowl', rule: 'dreaperGrowl' }

const UP = new THREE.Vector3(0, 1, 0)
const _quat = new THREE.Quaternion()
const _pos = new THREE.Vector3()
const _pose = { x: 0, y: 0, z: 0, h: 0 }
const _scl = new THREE.Vector3()

const lerpAngle = (a, b, t) => a + swing(a, b) * t

/** The net's two-way dry links: `ways[v]` the vertices one walk can go to from v and back, no drop or flooded passage among them. */
function twoWay(net) {
  return net.adj.map((list, v) => list.filter(([u, w]) => {
    const len = Math.hypot(net.x[u] - net.x[v], net.y[u] - net.y[v], net.z[u] - net.z[v])
    return w <= len * 1.01 + 1e-6 && net.adj[u].some(([b]) => b === v)
  }).map(([u]) => u))
}

/** The net over `ways` alone, as buildNet shapes it: every route a dreaper takes is one it can walk back. */
function wayNet(net, ways) {
  const len = (v, u) => Math.hypot(net.x[u] - net.x[v], net.y[u] - net.y[v], net.z[u] - net.z[v])
  return { x: net.x, y: net.y, z: net.z, adj: ways.map((list, v) => list.map((u) => [u, len(v, u)])) }
}

/** The vertex nearest (x, y, z) that has a way on, height counted fourfold so a stacked passage's never beats one on the level. */
function nearWay(net, ways, x, y, z) {
  let best = Infinity, at = -1
  for (let v = 0; v < net.x.length; v++) {
    if (ways[v].length === 0) continue
    const d = (net.x[v] - x) ** 2 + (4 * (net.y[v] - y)) ** 2 + (net.z[v] - z) ** 2
    if (d < best) { best = d; at = v }
  }
  if (at === -1) throw new Error('Dreapers: the cave has no two-way passage')
  return at
}

/** The vertices within `limit` metres of `from` over `ways`. */
function within(net, ways, from, limit) {
  const cost = new Map([[from, 0]])
  const open = [from]
  while (open.length > 0) {
    let bi = 0
    for (let i = 1; i < open.length; i++) if (cost.get(open[i]) < cost.get(open[bi])) bi = i
    const v = open[bi]
    open[bi] = open[open.length - 1]
    open.pop()
    const c = cost.get(v)
    for (const u of ways[v]) {
      const cu = c + Math.hypot(net.x[u] - net.x[v], net.y[u] - net.y[v], net.z[u] - net.z[v])
      if (cu > limit || cu >= (cost.get(u) ?? Infinity)) continue
      if (!cost.has(u)) open.push(u)
      cost.set(u, cu)
    }
  }
  return new Set(cost.keys())
}

/** Where `plan` puts its dreapers: [{ gem, at, leash }], `gem` the guarded vein's id, `at` the net vertex it starts on, `leash` the Set of vertices it patrols. Share of all the gems, dealt to those a dreaper can reach; deterministic from the seed. */
export function dreaperHomes(plan, net = buildNet(plan.graph), ways = twoWay(net)) {
  const rand = mulberry32((plan.seed ^ 0xd4ea) >>> 0)
  const gems = veinList(plan).filter((v) => GEMS.includes(v.kind))
  const open = []
  for (const v of gems) {
    const anchor = nearWay(net, ways, v.x, v.floor, v.z)
    if (Math.hypot(net.x[anchor] - v.x, net.y[anchor] - v.floor, net.z[anchor] - v.z) <= DREAPER.anchorM) open.push({ v, anchor, deal: rand() })
  }
  open.sort((a, b) => a.deal - b.deal)
  return open.slice(0, Math.round(gems.length * DREAPER.share)).map(({ v, anchor }) => {
    const leash = [...within(net, ways, anchor, DREAPER.leashM)]
    return { gem: v.id, at: leash[Math.floor(rand() * leash.length)], leash: new Set(leash) }
  })
}

export class Dreapers {
  /** `opts.draw` false keeps it a sim alone (the gate), with no asset ever loaded. */
  constructor({ draw = true } = {}) {
    this.batch = new THREE.Group()
    this.batch.name = 'v2-dreapers'
    this.plain = makeSettledMaterial('dreapers')
    this.plain.color.setRGB(...COAT_BASE)
    this.materials = [this.plain]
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
    this.plan = null
    this.list = []
    this.now = 0
    this.frame = 0
    this.owed = 0
    this.said = []
    // Her this step, cave-local: eye, and feet height.
    this.her = { x: 0, y: 0, z: 0, feet: 0 }
    this._ground = { heightAt: (x, z) => this._floor(x, z, this._hintY) + this.oy }
    this._hintY = 0
  }

  async load() {
    const asset = await loadSkinnedAsset(CRITTER_GLB.snowman, { tiers: LOD_TIERS, clips: CLIPS, extras: 'biped' })
    if (!(asset.extras.height > 0) || !(asset.extras.gait?.walk > 0) || !(asset.extras.gait?.run > 0)) throw new Error(`${CRITTER_GLB.snowman}: no height or walk and run speeds in its extras -- re-ship it`)
    this.setAsset({ ...asset, ...asset.extras })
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

  /** The cave she is in: `room` a CaveRoom (its group carries the bodies, so they go with it), or null. Its dreapers laid afresh when the plan is new. */
  setCave(room) {
    if (room !== null && room.plan === this.plan) return
    for (const d of this.list) this._release(d)
    this.batch.removeFromParent()
    this.list = []
    this.said.length = 0
    this.plan = null
    if (room === null) return
    this.plan = room.plan
    this.oy = room.oy
    this.field = room.plan.field
    this.net = buildNet(room.plan.graph)
    this.ways = twoWay(this.net)
    this.wayNet = wayNet(this.net, this.ways)
    const net = this.net
    this.list = dreaperHomes(room.plan, net, this.ways).map((h, i) => {
      const x = net.x[h.at], z = net.z[h.at], y = this._floor(x, z, net.y[h.at])
      const rand = mulberry32((room.plan.seed * 31 + i * 7919) >>> 0)
      const way = this.ways[h.at][Math.floor(rand() * this.ways[h.at].length)]
      const heading = Math.atan2(-(net.z[way] - z), net.x[way] - x)
      const coat = COATS[Math.floor(rand() * COATS.length)], shade = 1 + COAT_JITTER * (2 * rand() - 1)
      return {
        coat: new THREE.Color(...coat.map((c, n) => (c * shade) / COAT_BASE[n])),
        id: i, gem: h.gem, leash: h.leash, rand,
        x, y, z, h: heading, px: x, py: y, pz: z, ph: heading, aim: heading,
        state: 'wander', until: 0, from: h.at, to: way, path: [this._post(way)], repath: 0, direct: false,
        hp: DREAPER.hp, seenAt: -Infinity, hurtAt: -Infinity, deadAt: 0, blowAt: 0, blown: true,
        speed: 0, clip: 'walk', cue: 0, clipS: 0, clock: rand() * PATROL_S,
        // Seconds to its next growl, and the pitch of its voice.
        growl: rand() * DREAPER.growlS[1], pitch: 0.8 + 0.35 * rand(),
        lod: LOD_TIERS, puppet: null, gone: false,
        k: 1, heading, body: { x: 0, y: 0, z: 0, size: DREAPER.heightM, clip: 'walk', cycle: 1, speed: 0 },
      }
    })
    room.group.add(this.batch)
  }

  /** HP of the blows landed on her since the last call. */
  drainBlows() {
    const n = this.owed
    this.owed = 0
    return n
  }

  /** The screams and growls since the last call, for the ear (audio/ambience.js `voiced`). */
  voices(into) {
    for (const v of this.said) into.push(v)
    this.said.length = 0
    return into
  }

  /** Every drawn dreaper on its feet, for the ear: x, y, z (world), size, clip, cycle and speed. */
  bodies(into) {
    for (const d of this.list) if (d.puppet !== null && d.state !== 'dead') into.push(d.body)
    return into
  }

  /** Each live dreaper: { id, x, y, z, hp, state } in world metres, feet at y. */
  alive() {
    return this.list.filter((d) => d.state !== 'dead').map((d) => {
      const at = this._at(d, _pose)
      return { id: d.id, x: at.x, y: at.y + this.oy, z: at.z, hp: d.hp, state: d.state }
    })
  }

  /** A sword cut of `amount` on dreaper `id`: it flinches, screams and runs from her, or falls at 0 HP. Returns { hp, dead }. */
  hurt(id, amount) {
    const d = this.list.find((q) => q.id === id)
    if (d === undefined) throw new Error(`Dreapers: no dreaper ${id}`)
    if (d.state === 'dead') return { hp: 0, dead: true }
    d.hp = Math.max(0, d.hp - amount)
    d.hurtAt = this.now
    d.path = []
    const at = this._at(d, _pose)
    d.x = d.px = at.x; d.y = d.py = at.y; d.z = d.pz = at.z; d.h = d.ph = d.aim = at.h
    d.clock = 0
    if (d.hp === 0) {
      d.state = 'dead'
      d.deadAt = this.now
      this._play(d, 'lie', 0)
      this._scream(d, 0.5)
      return { hp: 0, dead: true }
    }
    d.state = 'recoil'
    d.until = this.now + DREAPER.recoilS
    this._play(d, 'recoil', 0)
    this._scream(d, 0.75)
    return { hp: d.hp, dead: false }
  }

  /** The sim alone, `dt` seconds on: `eye` her eye and `feet` the height of her feet, world metres. */
  simulate(dt, eye, feet) {
    if (this.plan === null) return
    if (!(feet <= eye.y)) throw new Error(`Dreapers: her feet must be under her eye, got feet ${feet} and eye ${eye.y}`)
    this.now += dt
    this.routes = ROUTES_PER_FRAME
    const her = this.her
    her.x = eye.x; her.y = eye.y - this.oy; her.z = eye.z; her.feet = feet - this.oy
    const awake2 = DREAPER.awakeM ** 2
    for (const d of this.list) {
      if (d.state === 'dead') {
        if (!d.gone && this.now - d.deadAt >= FELL.lie) d.gone = true
        continue
      }
      if ((d.x - her.x) ** 2 + (d.y - her.y) ** 2 + (d.z - her.z) ** 2 > awake2) continue
      d.clock += dt
      while (d.clock >= tickOf(d)) { d.clock -= tickOf(d); this._step(d) }
      this._mutter(d, dt)
    }
  }

  /** One frame underground: simulate, then the nearest MAX_DRAWN drawn. */
  update(dt, eye, feet) {
    if (this.draw && !this.loaded) this.lazy.want()
    this.simulate(dt, eye, feet)
    if (this.loaded && this.plan !== null) this._draw(dt)
  }

  // -------------------------------------------------------------------------

  /** Where `d` stands now, between its last step and its next. */
  _at(d, out) {
    const a = Math.min(1, d.clock / tickOf(d))
    out.x = d.px + (d.x - d.px) * a
    out.y = d.py + (d.y - d.py) * a
    out.z = d.pz + (d.z - d.pz) * a
    out.h = lerpAngle(d.ph, d.h, a)
    return out
  }

  _post(v) {
    return { x: this.net.x[v], y: this.net.y[v], z: this.net.z[v] }
  }

  _floor(x, z, y) {
    const col = columnAt(this.field, x, z, y + 0.8)
    return col === null ? y : col.floor
  }

  _scream(d, rate) {
    this.said.push({ ...SCREAM, rate, x: d.x, y: d.y + this.oy + DREAPER.heightM * 0.85, z: d.z })
  }

  /** A growl now and then on patrol, oftener after her. */
  _mutter(d, dt) {
    const angry = d.state === 'chase'
    if (!angry && !PATROLLING.has(d.state)) return
    const span = angry ? DREAPER.angryS : DREAPER.growlS
    d.growl = Math.min(d.growl, span[1]) - dt
    if (d.growl > 0) return
    d.growl = span[0] + (span[1] - span[0]) * d.rand()
    this.said.push({ ...GROWL, rate: d.pitch, x: d.x, y: d.y + this.oy + DREAPER.heightM * 0.85, z: d.z })
  }

  _play(d, clip, speed, seconds = 0) {
    if (d.clip === clip && d.speed === speed && seconds === 0) return
    d.clip = clip
    d.speed = speed
    d.clipS = seconds
    d.cue++
  }

  /** Whether its eye has hers in view: within seeM, in the half it faces, nothing between. */
  _sees(d) {
    const her = this.her
    const dx = her.x - d.x, dz = her.z - d.z, ey = d.y + DREAPER.eyeM, dy = her.y - ey
    const dist = Math.hypot(dx, dy, dz)
    if (dist > DREAPER.seeM || dist < 1e-6) return dist < 1e-6
    if (Math.cos(d.h) * dx - Math.sin(d.h) * dz < 0) return false
    return !rayRock(this.field, d.x, ey, d.z, dx / dist, dy / dist, dz / dist, dist - 0.2, [0, 0, 0])
  }

  _turn(d) {
    const s = swing(d.h, d.aim)
    d.h += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * TICK_S)
    return Math.max(0, Math.cos(s))
  }

  _face(d, x, z) {
    if ((x - d.x) ** 2 + (z - d.z) ** 2 > 1e-6) d.aim = Math.atan2(-(z - d.z), x - d.x)
    this._turn(d)
  }

  /** One tick toward (x, z) on the floor at `speed`; false if it is there. */
  _toward(d, x, y, z, speed) {
    const dist = Math.hypot(x - d.x, z - d.z)
    if (dist < ARRIVE_M) return false
    d.aim = Math.atan2(-(z - d.z), x - d.x)
    const step = Math.min(dist, speed * TICK_S * this._turn(d))
    const nx = d.x + Math.cos(d.h) * step, nz = d.z - Math.sin(d.h) * step
    const col = columnAt(this.field, nx, nz, Math.max(d.y, y) + 0.8)
    d.x = nx; d.z = nz
    d.y = col === null ? d.y + (y - d.y) * Math.min(1, step / dist) : col.floor
    return true
  }

  /** Along d.path at `speed`; false once it is walked. */
  _follow(d, speed) {
    while (d.path.length > 0) {
      const p = d.path[0]
      if (this._toward(d, p.x, p.y, p.z, speed)) return true
      d.path.shift()
    }
    return false
  }

  /** The way over the two-way net from where it stands to the vertex `pick(cost)` names (-1: none): { path, end }. */
  _route(d, pick) {
    const { cost, prev } = shortest(this.wayNet, nearWay(this.net, this.ways, d.x, d.y, d.z))
    const end = pick(cost)
    if (end === -1) return null
    return { path: walkBack(this.wayNet, prev, end), end }
  }

  /** Back to the nearest point of its patrol; where none can be reached (cut off by water), it patrols from where it stands. */
  _toPatrol(d) {
    const r = this._route(d, (cost) => {
      let best = -1
      for (const v of d.leash) if (cost[v] < Infinity && (best === -1 || cost[v] < cost[best])) best = v
      return best
    })
    d.state = 'return'
    d.to = r === null ? nearWay(this.net, this.ways, d.x, d.y, d.z) : r.end
    d.path = r === null ? [this._post(d.to)] : r.path
    d.from = -1
    // Its first patrol step is now: waiting out PATROL_S it would walk on the spot.
    d.clock = PATROL_S
  }

  _alarm(d) {
    d.state = 'alarm'
    d.until = this.now + DREAPER.alarmS
    d.seenAt = this.now
    d.path = []
    this._play(d, 'threaten', 0, DREAPER.alarmS)
    this._scream(d, 0.6)
  }

  _swing(d) {
    const s = DREAPER.swingS[0] + (DREAPER.swingS[1] - DREAPER.swingS[0]) * d.rand()
    d.state = 'swing'
    d.until = this.now + s
    d.blowAt = this.now + s * 0.5
    d.blown = false
    this._play(d, 'threaten', 0, s)
  }

  _step(d) {
    d.px = d.x; d.py = d.y; d.pz = d.z; d.ph = d.h
    const her = this.her, now = this.now
    const hd = Math.hypot(her.x - d.x, her.z - d.z), level = Math.abs(her.feet - d.y) < 1.5
    if (PATROLLING.has(d.state) && this._sees(d)) { this._alarm(d); return }
    switch (d.state) {
      case 'alarm':
        this._face(d, her.x, her.z)
        if (now >= d.until) { d.state = 'chase'; d.repath = 0 }
        return
      case 'recoil':
        if (now >= d.until) this._flee(d)
        return
      case 'flee':
        if (now >= d.until || !this._follow(d, DREAPER.fleeMps)) this._toPatrol(d)
        return
      case 'swing':
        this._face(d, her.x, her.z)
        if (!d.blown && now >= d.blowAt) {
          d.blown = true
          if (hd <= DREAPER.reachM + DREAPER.slackM && level) this.owed += DREAPER.blow
        }
        if (now >= d.until) { d.state = 'chase'; d.repath = 0 }
        return
      case 'chase':
        this._chase(d, hd, level)
        return
      case 'return':
        if (d.path.length === 0) d.state = 'wander'
        this._stroll(d)
        return
      case 'pause':
        if (now < d.until) { this._play(d, 'idle', 0); return }
        d.state = 'wander'
        this._stroll(d)
        return
      case 'wander':
        this._stroll(d)
        return
      default:
        throw new Error(`Dreapers: no state ${d.state}`)
    }
  }

  _chase(d, hd, level) {
    const her = this.her, now = this.now
    const sees = this._sees(d) || (hd < DREAPER.reachM + DREAPER.slackM && level)
    if (sees) d.seenAt = now
    if (now - d.seenAt > DREAPER.loseS || Math.hypot(hd, her.feet - d.y) > DREAPER.forgetM) { this._toPatrol(d); return }
    if (hd <= DREAPER.reachM && level) { this._swing(d); return }
    this._play(d, 'walk', DREAPER.chaseMps)
    if (sees && d.direct) {
      const x0 = d.x, z0 = d.z, y0 = d.y
      this._toward(d, her.x, her.feet, her.z, DREAPER.chaseMps)
      if (d.y - y0 <= STEP_UP_M && columnAt(this.field, d.x, d.z, d.y + 0.8) !== null) return
      d.x = x0; d.z = z0; d.y = y0
      d.direct = false
      d.repath = 0
    }
    if ((now >= d.repath || d.path.length === 0) && this.routes > 0) {
      this.routes--
      d.repath = now + REPATH_S
      d.direct = sees
      const at = nearWay(this.net, this.ways, her.x, her.feet, her.z)
      const r = this._route(d, (cost) => (cost[at] === Infinity ? -1 : at))
      if (r === null) { this._toPatrol(d); return }
      d.path = r.path
      d.path.push({ x: her.x, y: her.feet, z: her.z })
    }
    this._follow(d, DREAPER.chaseMps)
  }

  /** Off from her by the net to the point it can reach in fleeS farthest from her. */
  _flee(d) {
    const her = this.her, reach = DREAPER.fleeMps * DREAPER.fleeS
    const r = this._route(d, (cost) => {
      let best = -1, far = -1
      for (let v = 0; v < cost.length; v++) {
        if (cost[v] > reach) continue
        const f = Math.hypot(this.net.x[v] - her.x, this.net.z[v] - her.z)
        if (f > far) { far = f; best = v }
      }
      return best
    })
    d.state = 'flee'
    d.until = this.now + DREAPER.fleeS
    d.path = r === null ? [] : r.path
    this._play(d, 'run', DREAPER.fleeMps)
  }

  /** One patrol step: PATROL_S at a walk along d.path, a wanderer finding its way on from each post it reaches. */
  _stroll(d) {
    this._play(d, 'walk', DREAPER.walkMps)
    let left = DREAPER.walkMps * PATROL_S
    for (let n = 0; n < POSTS && left > 0; n++) {
      if (d.path.length === 0 && !(d.state === 'wander' && this._onward(d))) return
      const p = d.path[0], dx = p.x - d.x, dz = p.z - d.z, dist = Math.hypot(dx, dz)
      if (dist <= left) d.path.shift()
      if (dist < 1e-6) continue
      const f = Math.min(1, left / dist), y = d.y + (p.y - d.y) * f
      left -= dist * f
      d.h = d.aim = Math.atan2(-dz, dx)
      d.x += dx * f
      d.z += dz * f
      d.y = this._floor(d.x, d.z, y)
    }
  }

  /** A wanderer's next post into d.path: on along the passage, at a junction any way but back, turning round at a dead end or its leash, now and then of its own accord; or now and then it stands a while (false). */
  _onward(d) {
    if (d.rand() < DREAPER.pause) {
      d.state = 'pause'
      d.until = this.now + DREAPER.pauseS[0] + (DREAPER.pauseS[1] - DREAPER.pauseS[0]) * d.rand()
      return false
    }
    const on = this.ways[d.to].filter((u) => u !== d.from && d.leash.has(u))
    const back = d.from !== -1 && (on.length === 0 || d.rand() < DREAPER.turnBack)
    const next = back ? d.from : on.length > 0 ? on[Math.floor(d.rand() * on.length)] : this.ways[d.to][Math.floor(d.rand() * this.ways[d.to].length)]
    d.from = d.to
    d.to = next
    d.path = [this._post(next)]
    return true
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
      p.play(d.clip, d.cue)
      p.mixer.timeScale = rate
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
    this.setCave(null)
    for (const m of this.materials) m.dispose()
    this.asset?.map?.dispose()
    for (const geo of this.asset?.tiers ?? []) geo.dispose()
  }
}
