// What the caves' hunters share (design/39-caves.md §11, §12): dreapers.js and eyeless.js are this with a config, a body and a voice. One patrols the dry two-way passages about its home, chases her on sight, strikes her, and flees her sword. Local to each client, as the cave spiders are. The sim steps in cave-local metres, every PATROL_S on patrol and every TICK_S otherwise, and the draw lerps between steps.

import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { swing } from '../../sim/score.js'
import { buildNet, shortest } from '../caves/route.js'
import { columnAt } from '../caves/props.js'
import { rayRock } from '../caves/chalk.js'
import { FELL } from '../singe.js'

// Routes (a whole-net Dijkstra each, ~0.5 ms on a desktop) a frame's chasers may plan between them.
const ROUTES_PER_FRAME = 1
export const TICK_S = 0.1
// On patrol it looks for her and takes its ground no oftener than this.
export const PATROL_S = 1
const PATROLLING = new Set(['wander', 'pause', 'return'])
const tickOf = (d) => (PATROLLING.has(d.state) ? PATROL_S : TICK_S)
// The most posts one patrol step may pass.
const POSTS = 8
const TURN_RATE = 3
const ARRIVE_M = 0.4
// A step straight at her that climbs more than this, or finds no floor, sends it round by the net instead.
const STEP_UP_M = 0.7
const REPATH_S = 1
// Stopped at the water's edge, it stands until she has moved this far.
const SHORE_STIR_M = 1
// It keeps this far back from water, and this far above it.
const SHORE_M = 0.25
const SHORE_RISE_M = 0.1
const SHORE_AT = [[0, 0], [SHORE_M, 0], [-SHORE_M, 0], [0, SHORE_M], [0, -SHORE_M]]
// Metres between the points a straight line is tried for water at.
const DRY_STEP_M = 0.5

const _pose = { x: 0, y: 0, z: 0, h: 0 }

const memo = new WeakMap()

const lerpAngle = (a, b, t) => a + swing(a, b) * t

/** Whether the floor under cave-local (x, y, z) is under water or at its edge. Floors stack, so a body counts only down to a little under its own bed. */
export function wet(plan, x, y, z) {
  for (const b of plan.waters) {
    if (x < b.x0 - SHORE_M || x > b.x1 + SHORE_M || z < b.z0 - SHORE_M || z > b.z1 + SHORE_M) continue
    for (const [dx, dz] of SHORE_AT) {
      const level = b.levelAt(x + dx, z + dz)
      if (level === null) continue
      const bed = b.bed, floor = floorAt(plan.field, x, z, y)
      if (floor < level + SHORE_RISE_M && floor > bed - 1.5) return true
    }
  }
  return false
}

function floorAt(field, x, z, y) {
  const col = columnAt(field, x, z, y + 0.8)
  return col === null ? y : col.floor
}

/** Whether the straight walk from `a` to `b`, points { x, y, z }, meets no water. */
function dryLine(plan, a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / DRY_STEP_M))
  for (let i = 0; i <= n; i++) {
    const t = i / n
    if (wet(plan, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)) return false
  }
  return true
}

const point = (net, v) => ({ x: net.x[v], y: net.y[v], z: net.z[v] })

/** The links of `net` a stalker walks: `ways[v]` the vertices it can go to from v and back, no drop and no water on the way. */
export function dryWays(plan, net) {
  const ways = net.adj.map(() => [])
  for (let v = 0; v < ways.length; v++) {
    for (const [u, w] of net.adj[v]) {
      const len = Math.hypot(net.x[u] - net.x[v], net.y[u] - net.y[v], net.z[u] - net.z[v])
      if (u < v || w > len * 1.01 + 1e-6 || !net.adj[u].some(([b]) => b === v)) continue
      if (dryLine(plan, point(net, v), point(net, u))) { ways[v].push(u); ways[u].push(v) }
    }
  }
  return ways
}

/** The net over `ways` alone, as buildNet shapes it: every route a stalker takes is one it can walk back. */
function wayNet(net, ways) {
  const len = (v, u) => Math.hypot(net.x[u] - net.x[v], net.y[u] - net.y[v], net.z[u] - net.z[v])
  return { x: net.x, y: net.y, z: net.z, adj: ways.map((list, v) => list.map((u) => [u, len(v, u)])) }
}

/** `plan`'s { net, ways, wayNet }, memoized: the dry ways cost ~30 ms on a desktop. */
function netsOf(plan) {
  if (!memo.has(plan)) {
    const net = buildNet(plan.graph), ways = dryWays(plan, net)
    memo.set(plan, { net, ways, wayNet: wayNet(net, ways) })
  }
  return memo.get(plan)
}

/** The vertex nearest (x, y, z) that has a way on, height counted fourfold so a stacked passage's never beats one on the level. */
export function nearWay(net, ways, x, y, z) {
  let best = Infinity, at = -1
  for (let v = 0; v < net.x.length; v++) {
    if (ways[v].length === 0) continue
    const d = (net.x[v] - x) ** 2 + (4 * (net.y[v] - y)) ** 2 + (net.z[v] - z) ** 2
    if (d < best) { best = d; at = v }
  }
  if (at === -1) throw new Error('Stalkers: the cave has no two-way passage')
  return at
}

/** The vertices within `limit` metres of `from` over `ways`. */
export function within(net, ways, from, limit) {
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

/**
 * One kind's stalkers in the cave she is in. A kind says `_homes(plan, net, ways)` -> [{ at, leash, ... }], the vertex each starts on and the Set it patrols; `_dress(home, rand)`, its own fields for each; `_cry(d, what)` and `_utter(d)`, its voice on 'seen', 'cut' and 'dead' and now and then, through _say; and `_draw(dt)`.
 * `c` its numbers: heightM; leashM; walkMps, chaseMps and fleeMps; seeM and eyeM, how far it sees and from what height; hp; blow, swingS, reachM and slackM, it striking within reachM, each swing lasting swingS and its blow landing halfway if she is still within reachM + slackM; alarmS, recoilS and fleeS; loseS and forgetM, the chase given up once it has not seen her that long or she is that far; turnBack and pause, the odds at each post that it turns round or stands pauseS; mutterS and angryS, the seconds between its utterances on patrol and after her; awakeM.
 */
export class Stalkers {
  constructor(name, c) {
    this.name = name
    this.c = c
    this.batch = new THREE.Group()
    this.batch.name = `v2-${name}`
    this.materials = []
    this.plan = null
    this.list = []
    this.now = 0
    this.owed = 0
    this.said = []
    // Her this step, cave-local: eye, and feet height.
    this.her = { x: 0, y: 0, z: 0, feet: 0 }
  }

  /** The cave she is in: `room` a CaveRoom (its group carries the bodies, so they go with it), or null. Its stalkers laid afresh when the plan is new. */
  setCave(room) {
    if (room !== null && room.plan === this.plan) return
    const was = this.list
    this.batch.removeFromParent()
    this.list = []
    this.said.length = 0
    this.plan = null
    for (const d of was) this._release(d)
    if (room === null) return
    this.plan = room.plan
    this.oy = room.oy
    this.field = room.plan.field
    Object.assign(this, netsOf(room.plan))
    const net = this.net
    this.list = this._homes(room.plan, net, this.ways).map((h, i) => {
      const x = net.x[h.at], z = net.z[h.at], y = this._floor(x, z, net.y[h.at])
      const rand = mulberry32((room.plan.seed * 31 + i * 7919) >>> 0)
      const way = this.ways[h.at][Math.floor(rand() * this.ways[h.at].length)]
      const heading = Math.atan2(-(net.z[way] - z), net.x[way] - x)
      const own = this._dress(h, rand)
      return {
        id: i, leash: h.leash, rand,
        // A net vertex it can walk straight to dry; where she stood when the water stopped it, or null; whether the water stopped this step.
        way: h.at, shore: null, held: false,
        x, y, z, h: heading, px: x, py: y, pz: z, ph: heading, aim: heading,
        state: 'wander', until: 0, from: h.at, to: way, path: [this._post(way)], repath: 0, direct: false,
        hp: this.c.hp, seenAt: -Infinity, hurtAt: -Infinity, deadAt: 0, blowAt: 0, blown: true,
        speed: 0, clip: 'walk', cue: 0, clipS: 0, clock: rand() * PATROL_S,
        // Seconds to its next utterance, and the pitch of its voice.
        mutter: rand() * this.c.mutterS[1], pitch: 0.8 + 0.35 * rand(),
        // Fallen, and its body done with.
        gone: false,
        ...own,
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

  /** Everything they said since the last call, for the ear (audio/ambience.js `voiced`). */
  voices(into) {
    for (const v of this.said) into.push(v)
    this.said.length = 0
    return into
  }

  /** Each live one: { id, x, y, z, hp, state } in world metres, feet at y. */
  alive() {
    return this.list.filter((d) => d.state !== 'dead').map((d) => {
      const at = this._at(d, _pose)
      return { id: d.id, x: at.x, y: at.y + this.oy, z: at.z, hp: d.hp, state: d.state }
    })
  }

  /** A sword cut of `amount` on stalker `id`: it flinches, cries out and runs from her, or falls at 0 HP. Returns { hp, dead }. */
  hurt(id, amount) {
    const d = this.list.find((q) => q.id === id)
    if (d === undefined) throw new Error(`${this.name}: no ${id}`)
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
      this._cry(d, 'dead')
      return { hp: 0, dead: true }
    }
    d.state = 'recoil'
    d.until = this.now + this.c.recoilS
    this._play(d, 'recoil', 0)
    this._cry(d, 'cut')
    return { hp: d.hp, dead: false }
  }

  /** The sim alone, `dt` seconds on: `eye` her eye and `feet` the height of her feet, world metres. */
  simulate(dt, eye, feet) {
    if (this.plan === null) return
    if (!(feet <= eye.y)) throw new Error(`${this.name}: her feet must be under her eye, got feet ${feet} and eye ${eye.y}`)
    this.now += dt
    this.routes = ROUTES_PER_FRAME
    const her = this.her
    her.x = eye.x; her.y = eye.y - this.oy; her.z = eye.z; her.feet = feet - this.oy
    const awake2 = this.c.awakeM ** 2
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

  /** One frame underground: simulate, then draw. */
  update(dt, eye, feet) {
    this.simulate(dt, eye, feet)
    if (this.plan !== null) this._draw(dt)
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

  /** Vertex `v` as a point of a path. */
  _post(v) {
    return { ...point(this.net, v), v }
  }

  _floor(x, z, y) {
    return floorAt(this.field, x, z, y)
  }

  /** Whether `d` may stand at `p`: dry, with a dry straight walk back to the net, whose vertex d.way then is. */
  _foothold(d, p) {
    if (wet(this.plan, p.x, p.y, p.z)) return false
    const v = nearWay(this.net, this.ways, p.x, p.y, p.z)
    if (v !== d.way && dryLine(this.plan, this._post(v), p)) { d.way = v; return true }
    return dryLine(this.plan, this._post(d.way), p)
  }

  /** Says `sound` at `rate` from its head, under ambience.js's voice rule `rule`. */
  _say(d, sound, rule, rate) {
    this.said.push({ sound, rule, rate, x: d.x, y: d.y + this.oy + this.c.heightM * 0.85, z: d.z })
  }

  /** An utterance now and then on patrol, oftener after her. */
  _mutter(d, dt) {
    const angry = d.state === 'chase'
    if (!angry && !PATROLLING.has(d.state)) return
    const span = angry ? this.c.angryS : this.c.mutterS
    d.mutter = Math.min(d.mutter, span[1]) - dt
    if (d.mutter > 0) return
    d.mutter = span[0] + (span[1] - span[0]) * d.rand()
    this._utter(d)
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
    const dx = her.x - d.x, dz = her.z - d.z, ey = d.y + this.c.eyeM, dy = her.y - ey
    const dist = Math.hypot(dx, dy, dz)
    if (dist > this.c.seeM || dist < 1e-6) return dist < 1e-6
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

  /** One tick toward (x, z) on the floor at `speed`; false if it is there. Where a step would be into water it stays put, d.held; one straight at a point of the net (`onNet`) never is. */
  _toward(d, x, y, z, speed, onNet = false) {
    const dist = Math.hypot(x - d.x, z - d.z)
    if (dist < ARRIVE_M) return false
    d.aim = Math.atan2(-(z - d.z), x - d.x)
    const step = Math.min(dist, speed * TICK_S * this._turn(d))
    // As it faces; or, its turn swinging that wide into water, straight at it.
    for (const h of [d.h, d.aim]) {
      const nx = d.x + Math.cos(h) * step, nz = d.z - Math.sin(h) * step
      const col = columnAt(this.field, nx, nz, Math.max(d.y, y) + 0.8)
      const at = { x: nx, y: col === null ? d.y + (y - d.y) * Math.min(1, step / dist) : col.floor, z: nz }
      if (step > 0 && !(onNet && h === d.aim) && !this._foothold(d, at)) continue
      d.x = at.x; d.y = at.y; d.z = at.z
      return true
    }
    d.held = true
    return true
  }

  /** Along d.path at `speed`; false once it is walked. */
  _follow(d, speed) {
    while (d.path.length > 0) {
      const p = d.path[0]
      if (this._toward(d, p.x, p.y, p.z, speed, p.v !== undefined)) return true
      this._passed(d)
    }
    return false
  }

  /** d.path's first point behind it. */
  _passed(d) {
    const { v } = d.path.shift()
    if (v !== undefined) d.way = v
  }

  /** The way over the two-way net from where it stands to the vertex `pick(cost, prev)` names (-1: none): { path, end }. */
  _route(d, pick) {
    this._foothold(d, d)
    const { cost, prev } = shortest(this.wayNet, d.way)
    const end = pick(cost, prev)
    if (end === -1) return null
    const path = []
    for (let v = end; v !== -1; v = prev[v]) path.push(this._post(v))
    return { path: path.reverse(), end }
  }

  /** Back to the nearest point of its patrol; where none can be reached, it patrols from where it stands. */
  _toPatrol(d) {
    const r = this._route(d, (cost) => {
      let best = -1
      for (const v of d.leash) if (cost[v] < Infinity && (best === -1 || cost[v] < cost[best])) best = v
      return best
    })
    d.state = 'return'
    d.shore = null
    d.to = r === null ? d.way : r.end
    d.path = r === null ? [this._post(d.to)] : r.path
    d.from = -1
    // Its first patrol step is now: waiting out PATROL_S it would walk on the spot.
    d.clock = PATROL_S
  }

  _alarm(d) {
    d.state = 'alarm'
    d.until = this.now + this.c.alarmS
    d.seenAt = this.now
    d.path = []
    d.shore = null
    this._play(d, 'threaten', 0, this.c.alarmS)
    this._cry(d, 'seen')
  }

  _swing(d) {
    const s = this.c.swingS[0] + (this.c.swingS[1] - this.c.swingS[0]) * d.rand()
    d.state = 'swing'
    d.until = this.now + s
    d.blowAt = this.now + s * 0.5
    d.blown = false
    this._play(d, 'threaten', 0, s)
  }

  _step(d) {
    d.px = d.x; d.py = d.y; d.pz = d.z; d.ph = d.h
    d.held = false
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
        if (now >= d.until || !this._follow(d, this.c.fleeMps)) this._toPatrol(d)
        return
      case 'swing':
        this._face(d, her.x, her.z)
        if (!d.blown && now >= d.blowAt) {
          d.blown = true
          if (hd <= this.c.reachM + this.c.slackM && level) this.owed += this.c.blow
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
        throw new Error(`${this.name}: no state ${d.state}`)
    }
  }

  _chase(d, hd, level) {
    const her = this.her, now = this.now
    const sees = this._sees(d) || (hd < this.c.reachM + this.c.slackM && level)
    if (sees) d.seenAt = now
    if (now - d.seenAt > this.c.loseS || Math.hypot(hd, her.feet - d.y) > this.c.forgetM) { this._toPatrol(d); return }
    if (hd <= this.c.reachM && level) { this._swing(d); return }
    if (d.shore !== null) {
      if (Math.hypot(her.x - d.shore.x, her.z - d.shore.z) < SHORE_STIR_M) { this._ashore(d); return }
      d.shore = null
      d.repath = 0
    }
    this._play(d, 'walk', this.c.chaseMps)
    const feet = { x: her.x, y: her.feet, z: her.z }
    if (sees && d.direct) {
      const x0 = d.x, z0 = d.z, y0 = d.y
      this._toward(d, her.x, her.feet, her.z, this.c.chaseMps)
      if (d.held && wet(this.plan, feet.x, feet.y, feet.z)) { this._ashore(d); return }
      if (!d.held && d.y - y0 <= STEP_UP_M && columnAt(this.field, d.x, d.z, d.y + 0.8) !== null) return
      d.x = x0; d.z = z0; d.y = y0
      d.direct = false
      d.repath = 0
    }
    if ((now >= d.repath || d.path.length === 0) && this.routes > 0) {
      this.routes--
      d.repath = now + REPATH_S
      // With water between it goes round by the net, and on from there as near her as the shore lets it.
      d.direct = sees && dryLine(this.plan, d, feet)
      const at = nearWay(this.net, this.ways, her.x, her.feet, her.z)
      const r = this._route(d, (cost) => (cost[at] === Infinity ? -1 : at))
      if (r === null) {
        if (sees) this._ashore(d)
        else this._toPatrol(d)
        return
      }
      d.path = sees && d.way === at ? [] : r.path
      d.path.push(feet)
    }
    this._follow(d, this.c.chaseMps)
    if (d.held) this._ashore(d)
  }

  /** As near her as dry land goes: it stands and faces her. */
  _ashore(d) {
    if (d.shore === null) d.shore = { x: this.her.x, z: this.her.z }
    this._play(d, 'idle', 0)
    this._face(d, this.her.x, this.her.z)
  }

  /** Off from her by the net to the point it can reach in fleeS farthest from her, by a way that does not pass her if there is one. */
  _flee(d) {
    const { net, her } = this, reach = this.c.fleeMps * this.c.fleeS
    const off = (p) => Math.hypot(p.x - her.x, p.y - her.feet, p.z - her.z)
    const gap = 0.8 * off(d)
    const r = this._route(d, (cost, prev) => {
      let best = -1, far = -1, clear = false
      for (let v = 0; v < cost.length; v++) {
        if (cost[v] > reach) continue
        const f = off(point(net, v))
        if (f <= far && clear) continue
        let passes = false
        for (let u = v; u !== -1 && !passes; u = prev[u]) passes = off(point(net, u)) < gap
        if (passes ? clear || f <= far : clear && f <= far) continue
        far = f; best = v; clear = !passes
      }
      return best
    })
    d.state = 'flee'
    d.until = this.now + this.c.fleeS
    d.path = r === null ? [] : r.path
    this._play(d, 'run', this.c.fleeMps)
  }

  /** One patrol step: PATROL_S at a walk along d.path, a wanderer finding its way on from each post it reaches. */
  _stroll(d) {
    this._play(d, 'walk', this.c.walkMps)
    let left = this.c.walkMps * PATROL_S
    for (let n = 0; n < POSTS && left > 0; n++) {
      if (d.path.length === 0 && !(d.state === 'wander' && this._onward(d))) return
      const p = d.path[0], dx = p.x - d.x, dz = p.z - d.z, dist = Math.hypot(dx, dz)
      if (dist <= left) this._passed(d)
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
    if (d.rand() < this.c.pause) {
      d.state = 'pause'
      d.until = this.now + this.c.pauseS[0] + (this.c.pauseS[1] - this.c.pauseS[0]) * d.rand()
      return false
    }
    const on = this.ways[d.to].filter((u) => u !== d.from && d.leash.has(u))
    const back = d.from !== -1 && (on.length === 0 || d.rand() < this.c.turnBack)
    const next = back ? d.from : on.length > 0 ? on[Math.floor(d.rand() * on.length)] : this.ways[d.to][Math.floor(d.rand() * this.ways[d.to].length)]
    d.from = d.to
    d.to = next
    d.path = [this._post(next)]
    return true
  }
  // -------------------------------------------------------------------------

  /** `d` no longer drawn. */
  _release(d) {}

  dispose() {
    this.setCave(null)
    for (const m of this.materials) m.dispose()
  }
}
