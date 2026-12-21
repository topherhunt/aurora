// A cave hunter (design/39-caves.md §11): dreapers.js is this with a config, a body and a voice. One patrols the dry two-way passages about its home, follows whoever it sees, never striking, rails at one it sees take a gem, flees a sword's cut or the sight of one, and cowers from a flare shot. The sim steps in cave-local metres, every PATROL_S on patrol and every TICK_S otherwise, and the draw lerps between steps. The cave's host (cave-host.js) makes every choice that turns on a player and sends each one's state; a peer steps the rest between anchors and eases onto each.

import THREE from '../../three-instance.js'
import { mulberry32, mulberry32s } from '../../sim/mathx.js'
import { hash32, swing } from '../../sim/score.js'
import { snap } from '../creature-net.js'
import { CaveAnchors, CaveHost, FRESH_S, GUESS_S, LAG_MAX_S, RESEND_S, SNAP_M, caveKey, checkAnchor, easing, localPlayers, parseCaveKey } from '../cave-host.js'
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
// States after one player, d.prey: with that player gone from the cave the host sends it back to patrol. 'home' is a summoned one's silent way to her by path, seen or not, until it sees her or homeS runs out.
const HUNTING = new Set(['alarm', 'yell', 'chase', 'home'])
// States in which a sword it sees sends it off.
const SWORD_SHY = new Set([...PATROLLING, ...HUNTING, 'cower'])
// Its flights: 'flee' from a cut, 'dread' from a sword seen.
const FLEES = new Set(['flee', 'dread'])
// What it cries on coming into a state, here or landed from the host's anchor.
const CRY_ON = { alarm: 'seen', yell: 'yell', recoil: 'cut', dead: 'dead', cower: 'cower', dread: 'dread' }
// A summoned one's id is this or more; one laid from the plan's homes is its index.
export const SUMMONED = 1000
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
const _was = { x: 0, y: 0, z: 0, h: 0 }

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
export function netsOf(plan) {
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

/** `n` vertices `pathM` metres by path from `from` over `wayNet`, as far apart as the passages allow: where each way out first passes pathM; short of n of those, the farthest apart of the rest within pathM, half way out or more first; and short of n vertices reached at all, some twice. Two are apart by their paths out from where their ways part, plus the straight line between. */
export function spreadAround(net, wayNet, from, n, pathM) {
  const { cost, prev } = shortest(wayNet, from)
  const tiers = [[], [], []]
  for (let v = 0; v < cost.length; v++) {
    if (v === from || cost[v] === Infinity) continue
    if (cost[v] >= pathM) { if (cost[prev[v]] < pathM) tiers[0].push(v) } else tiers[cost[v] >= pathM / 2 ? 1 : 2].push(v)
  }
  const fork = (a, b) => {
    const up = new Set()
    for (let v = a; v !== -1; v = prev[v]) up.add(v)
    let v = b
    while (!up.has(v)) v = prev[v]
    return cost[v]
  }
  const apart = (a, b) => cost[a] + cost[b] - 2 * fork(a, b) + Math.hypot(net.x[a] - net.x[b], net.y[a] - net.y[b], net.z[a] - net.z[b])
  const picked = []
  for (const tier of tiers) {
    // The tier's pair farthest apart to start, then each the farthest from its nearest already picked.
    if (picked.length === 0 && tier.length >= 2 && n >= 2) {
      let best = -1
      for (let i = 0; i < tier.length; i++) for (let j = i + 1; j < tier.length; j++) {
        const s = apart(tier[i], tier[j])
        if (s > best) { best = s; picked[0] = tier[i]; picked[1] = tier[j] }
      }
    }
    while (picked.length < n) {
      let far = -1, at = -1
      for (const v of tier) {
        if (picked.includes(v)) continue
        const s = picked.length === 0 ? cost[v] : Math.min(...picked.map((u) => apart(u, v)))
        if (s > far) { far = s; at = v }
      }
      if (at === -1) break
      picked.push(at)
    }
  }
  if (picked.length === 0) throw new Error(`Stalkers: no way out of vertex ${from}`)
  for (let i = 0; picked.length < n; i++) picked.push(picked[i])
  return picked
}

/**
 * One kind's stalkers in the cave she is in. A kind says `_homes(plan, net, ways)` -> [{ at, leash, ... }], the vertex each starts on and the Set it patrols; `_dress(home, rand)`, its own fields for each; `_cry(d, what)` and `_utter(d)`, its voice on 'seen', 'yell', 'cut', 'dead', 'cower' and 'dread' and now and then, through _say; and `_draw(dt)`.
 * `c` its numbers: heightM; leashM; walkMps, chaseMps and fleeMps; seeM and eyeM, how far it sees and from what height; hp; followM, how near it comes to the one it follows; yellS, how long it rails at one it saw take a gem; homeS, how long a summoned one makes for her unseen; alarmS, recoilS and fleeS; cowerM and cowerS, how near a flare shot makes it cower and the [least, most] seconds it cowers; dreadM, the least it runs by path from a sword it sees; loseS and forgetM, the chase given up once it has not seen her that long or she is that far; turnBack and pause, the odds at each post that it turns round or stands pauseS; mutterS and angryS, the seconds between its utterances on patrol and after her; awakeM.
 */
export class Stalkers {
  /** `prefix` its anchors' key prefix and `tallyPrefix` its peers' cut tallies' (null: it cannot be cut); `clips` its clip names, an anchor's phrase indexing them; `cave` the shared CaveHost, or null to be the host alone. */
  constructor(name, c, { prefix, tallyPrefix, clips, cave }) {
    this.name = name
    this.c = c
    this.prefix = prefix
    this.tallyPrefix = tallyPrefix
    this.clips = clips
    this.own = cave === null
    this.cave = cave ?? new CaveHost()
    this.host = true
    // Everyone in the cave this step, cave-local: { x, y, z, feet, who }.
    this.players = []
    this.anchors = new CaveAnchors()
    // Every peer's cut tally heard, by key; hers on each stalker, by id, and those she has not sent.
    this.tallies = new Map()
    this.mine = new Map()
    this.owedTally = new Set()
    // Those she summoned, sent before any host has heard of them; how many she has.
    this.announce = new Set()
    this.summoned = 0
    // Its mutters' timing and choice, which no peer compares.
    this.voice = mulberry32(0x57a1)
    this.batch = new THREE.Group()
    this.batch.name = `v2-${name}`
    this.materials = []
    this.plan = null
    this.list = []
    this.now = 0
    this.said = []
    // Her own eye this step, cave-local, for the draw.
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
    this.announce.clear()
    this.list = this._homes(room.plan, this.net, this.ways).map((h, i) => this._lay(i, h, -1))
    room.group.add(this.batch)
    this._restore()
    for (const a of this.anchors.of(this.prefix, this.plan.seed, this.cave.seconds)) this._land(a, true)
  }

  /** Stalker `id` from home `h` ({ at, leash, ... }); `home` the vertex a summoned one was called to, -1 for one of the plan's. */
  _lay(id, h, home) {
    const net = this.net
    const x = net.x[h.at], z = net.z[h.at], y = this._floor(x, z, net.y[h.at])
    const rand = mulberry32s((this.plan.seed * 31 + id * 7919) >>> 0)
    const way = this.ways[h.at][Math.floor(rand() * this.ways[h.at].length)]
    const heading = Math.atan2(-(net.z[way] - z), net.x[way] - x)
    const own = this._dress(h, rand)
    return {
      id, home, leash: h.leash, rand,
      // A net vertex it can walk straight to dry; where she stood when the water stopped it, or null; whether the water stopped this step.
      way: h.at, shore: null, held: false,
      x, y, z, h: heading, px: x, py: y, pz: z, ph: heading, aim: heading,
      state: 'wander', until: 0, from: h.at, to: way, path: [this._post(way)], repath: 0, goal: -1, direct: false,
      hp: this.c.hp, seenAt: -Infinity, hurtAt: -Infinity, deadAt: 0,
      // Who it is after (a CaveHost `who`, null for none).
      prey: null,
      // Room time it stands still until, busy with something in its hands.
      stand: -Infinity,
      speed: 0, clip: 'walk', cue: 0, clipS: 0, clipAt: 0, clock: rand() * PATROL_S,
      // Within awakeM of a player this step; its last anchor's signature and when; a local cut's guess against older anchors until; the eased gap to the last anchor landed.
      awake: false, sentSig: null, sentAt: -Infinity, guessUntil: -Infinity, ex: 0, ey: 0, ez: 0, eh: 0, errAt: -Infinity,
      // Seconds to its next utterance, and the pitch of its voice.
      mutter: rand() * this.c.mutterS[1], pitch: 0.8 + 0.35 * rand(),
      // Fallen, and its body done with.
      gone: false,
      ...own,
    }
  }

  /** `n` more of them pathM metres by path from player feet (x, feet, z) world, as far apart as the passages allow, each silently on its way to her (state 'home') and patrolling about where it came to once it gives up. Her own act, sent to the room at once whether or not she is the host. */
  summon(x, feet, z, n, pathM) {
    if (this.plan === null) throw new Error(`${this.name}: summoned outside a cave`)
    const from = nearWay(this.net, this.ways, x, feet - this.oy, z)
    for (const at of spreadAround(this.net, this.wayNet, from, n, pathM)) {
      const id = SUMMONED + (hash32(this.cave.me, this.summoned++, Math.floor(this.cave.seconds * 1000)) % 0x3fffffff)
      const d = this._lay(id, { at, leash: within(this.net, this.ways, at, this.c.leashM) }, at)
      d.prey = this.cave.me
      d.state = 'home'
      d.until = this.now + this.c.homeS
      d.seenAt = this.now
      d.path = []
      d.clock = 0
      d.awake = true
      this.list.push(d)
      this.announce.add(d)
    }
  }

  /** A kind's own state kept between visits, put back as the cave is laid. */
  _restore() {}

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

  /** A sword cut of `amount` on stalker `id` by player `who`: it flinches, cries out and runs from them, or falls at 0 HP. Off the host her own cut is a guess, and a tally to the host. Returns { hp, dead }. */
  hurt(id, amount, who = this.cave.me) {
    const d = this.list.find((q) => q.id === id)
    if (d === undefined) throw new Error(`${this.name}: no ${id}`)
    if (d.state === 'dead') return { hp: 0, dead: true }
    if (!this.host) {
      if (this.tallyPrefix === null) throw new Error(`${this.name}: a peer has no way to tell the host of a cut`)
      const key = caveKey(this.tallyPrefix, this.plan.seed, id, this.cave.me)
      this.mine.set(key, (this.mine.get(key) ?? 0) + amount)
      this.owedTally.add(key)
      d.guessUntil = this.now + GUESS_S
    }
    d.hp = Math.max(0, d.hp - amount)
    d.hurtAt = this.now
    d.prey = who
    this._halt(d)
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

  /** A flare shot from (x, y, z) world, hers or a peer's: as the host, each awake one on its feet within cowerM of it moans and cowers for a draw from cowerS, then goes back to its patrol. How many did. */
  scare(x, y, z) {
    if (this.plan === null || !this.host) return 0
    let n = 0
    for (const d of this.list) {
      if (!d.awake || d.state === 'dead' || d.state === 'cower' || Math.hypot(d.x - x, d.y + this.c.heightM / 2 - (y - this.oy), d.z - z) > this.c.cowerM) continue
      this._halt(d)
      d.state = 'cower'
      d.until = this.now + this.c.cowerS[0] + (this.c.cowerS[1] - this.c.cowerS[0]) * d.rand()
      this._play(d, 'cower', 0)
      this._cry(d, 'cower')
      n++
    }
    return n
  }

  /** Stopped where it is drawn, between steps, for a state set from outside its step. */
  _halt(d) {
    d.path = []
    const at = this._at(d, _pose)
    d.x = d.px = at.x; d.y = d.py = at.y; d.z = d.pz = at.z; d.h = d.ph = d.aim = at.h
    d.errAt = -Infinity
    d.clock = 0
  }

  /** The sim alone, `dt` seconds on: `eye` her eye and `feet` the height of her feet, world metres. */
  simulate(dt, eye, feet) {
    if (this.plan === null) return
    if (!(feet <= eye.y)) throw new Error(`${this.name}: her feet must be under her eye, got feet ${feet} and eye ${eye.y}`)
    this.now += dt
    this.routes = ROUTES_PER_FRAME
    const her = this.her
    her.x = eye.x; her.y = eye.y - this.oy; her.z = eye.z; her.feet = feet - this.oy
    if (this.own) this.cave.alone(eye, feet, this.now)
    this.host = this.cave.host
    const players = localPlayers(this.cave, this.oy, this.players)
    const awake2 = this.c.awakeM ** 2
    for (const d of this.list) {
      d.awake = players.some((p) => (d.x - p.x) ** 2 + (d.y - p.y) ** 2 + (d.z - p.z) ** 2 <= awake2)
      if (d.state === 'dead') {
        if (!d.gone && this.now - d.deadAt >= FELL.lie) d.gone = true
        continue
      }
      if (!d.awake) continue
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

  /** Where `d` stands now, between its last step and its next, less what is left of its last correction. */
  _at(d, out) {
    const a = Math.min(1, d.clock / tickOf(d)), e = easing(d.errAt, this.now)
    out.x = d.px + (d.x - d.px) * a + d.ex * e
    out.y = d.py + (d.y - d.py) * a + d.ey * e
    out.z = d.pz + (d.z - d.pz) * a + d.ez * e
    out.h = lerpAngle(d.ph, d.h, a) + d.eh * e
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
    d.mutter = span[0] + (span[1] - span[0]) * this.voice()
    this._utter(d)
  }

  _play(d, clip, speed, seconds = 0) {
    if (d.clip === clip && d.speed === speed && seconds === 0) return
    d.clip = clip
    d.speed = speed
    d.clipS = seconds
    d.clipAt = this.now
    d.cue++
  }

  /** Whether its eye has player `her` in view: within seeM, in the half it faces, nothing between. */
  _sees(d, her) {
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

  /** Each first point of d.path it is already past on the way to the next behind it. */
  _ahead(d) {
    const p = d.path
    while (p.length >= 2 && Math.hypot(p[1].x - d.x, p[1].z - d.z) < Math.hypot(p[1].x - p[0].x, p[1].z - p[0].z)) this._passed(d)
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

  /** The player it is after, or null when it is after nobody or they left the cave. */
  _prey(d) {
    if (d.prey === null) return null
    for (const p of this.players) if (p.who === d.prey) return p
    return null
  }

  _alarm(d, who) {
    d.prey = who
    d.state = 'alarm'
    d.until = this.now + this.c.alarmS
    d.seenAt = this.now
    d.path = []
    d.shore = null
    this._play(d, 'threaten', 0, this.c.alarmS)
    this._cry(d, 'seen')
  }

  /** A gem taken at (x, y, z) world, as the cave's veins say (hers or a peer's): as the host, each one on its feet that sees the spot rails at the player nearest it, then follows them. */
  gemTaken(x, y, z) {
    if (this.plan === null || !this.host || this.players.length === 0) return
    const at = { x, y: y - this.oy, z }
    const who = this._nearest(x, z)
    for (const d of this.list) {
      if (!d.awake || !(PATROLLING.has(d.state) || HUNTING.has(d.state)) || !(this._sees(d, at) || this._sees(d, who))) continue
      this._rail(d, who)
    }
  }

  /** The player nearest (x, z). */
  _nearest(x, z) {
    let who = this.players[0]
    for (const p of this.players) if (Math.hypot(p.x - x, p.z - z) < Math.hypot(who.x - x, who.z - z)) who = p
    return who
  }

  /** It rails at player `who`, then follows them. */
  _rail(d, who) {
    d.prey = who.who
    d.state = 'yell'
    d.until = this.now + this.c.yellS
    d.seenAt = this.now
    d.path = []
    d.shore = null
    this._play(d, 'threaten', 0, this.c.yellS)
    this._cry(d, 'yell')
  }

  /** One step. Off the host it never starts on anyone, gives up on them, flees, cowers or turns back from a flight: it waits for the host's anchor. */
  _step(d) {
    d.px = d.x; d.py = d.y; d.pz = d.z; d.ph = d.h
    d.held = false
    const now = this.now, host = this.host
    if (host && SWORD_SHY.has(d.state)) for (const p of this.players) if (p.sword && this._sees(d, p)) { this._dread(d, p); return }
    if (host && PATROLLING.has(d.state)) for (const p of this.players) if (this._sees(d, p)) { this._alarm(d, p.who); return }
    const her = this._prey(d)
    if (her === null && HUNTING.has(d.state)) { if (host) this._toPatrol(d); return }
    if (now < d.stand && (PATROLLING.has(d.state) || HUNTING.has(d.state))) {
      this._play(d, 'idle', 0)
      if (her !== null) { d.seenAt = now; this._face(d, her.x, her.z) }
      return
    }
    const hd = her === null ? Infinity : Math.hypot(her.x - d.x, her.z - d.z), level = her !== null && Math.abs(her.feet - d.y) < 1.5
    switch (d.state) {
      case 'alarm':
      case 'yell':
        this._face(d, her.x, her.z)
        if (now >= d.until) { d.state = 'chase'; d.repath = 0 }
        return
      case 'recoil':
        if (host && now >= d.until) this._flee(d, her ?? this.players[0])
        return
      case 'flee':
      case 'dread':
        if ((now >= d.until || !this._follow(d, this.c.fleeMps)) && host) this._toPatrol(d)
        return
      case 'cower':
        if (host && now >= d.until) this._toPatrol(d)
        return
      case 'home':
        if (host && now >= d.until) { this._toPatrol(d); return }
        this._chase(d, her, hd, level)
        return
      case 'chase':
        this._chase(d, her, hd, level)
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

  _chase(d, her, hd, level) {
    const now = this.now
    const sees = this._sees(d, her) || (hd < this.c.followM && level)
    if (sees) { d.seenAt = now; if (d.state === 'home') d.state = 'chase' }
    if (this.host && d.state === 'chase' && (now - d.seenAt > this.c.loseS || Math.hypot(hd, her.feet - d.y) > this.c.forgetM)) { this._toPatrol(d); return }
    if (hd <= this.c.followM && level) {
      this._play(d, 'idle', 0)
      this._face(d, her.x, her.z)
      return
    }
    if (d.shore !== null) {
      if (Math.hypot(her.x - d.shore.x, her.z - d.shore.z) < SHORE_STIR_M) { this._ashore(d, her); return }
      d.shore = null
      d.repath = 0
    }
    this._play(d, 'walk', this.c.chaseMps)
    const feet = { x: her.x, y: her.feet, z: her.z }
    if (sees && d.direct) {
      const x0 = d.x, z0 = d.z, y0 = d.y
      this._toward(d, her.x, her.feet, her.z, this.c.chaseMps)
      if (d.held && wet(this.plan, feet.x, feet.y, feet.z)) { this._ashore(d, her); return }
      if (!d.held && d.y - y0 <= STEP_UP_M && columnAt(this.field, d.x, d.z, d.y + 0.8) !== null) return
      d.x = x0; d.z = z0; d.y = y0
      d.direct = false
      d.repath = 0
    }
    // Making for her from afar it keeps its route while she keeps to one vertex: a fresh one each REPATH_S would turn it back to its own vertex each time.
    const homing = d.state === 'home', at = homing || now >= d.repath || d.path.length === 0 ? nearWay(this.net, this.ways, her.x, her.feet, her.z) : -1
    if ((homing ? at !== d.goal || d.path.length === 0 : at !== -1) && this.routes > 0) {
      this.routes--
      d.repath = now + REPATH_S
      d.goal = at
      // With water between it goes round by the net, and on from there as near her as the shore lets it.
      d.direct = sees && dryLine(this.plan, d, feet)
      const r = this._route(d, (cost) => (cost[at] === Infinity ? -1 : at))
      if (r === null) {
        if (sees) this._ashore(d, her)
        else if (this.host) this._toPatrol(d)
        return
      }
      d.path = sees && d.way === at ? [] : r.path
      this._ahead(d)
      d.path.push(feet)
    }
    this._follow(d, this.c.chaseMps)
    if (d.held) this._ashore(d, her)
  }

  /** As near player `her` as dry land goes: it stands and faces them. */
  _ashore(d, her) {
    if (d.shore === null) d.shore = { x: her.x, z: her.z }
    this._play(d, 'idle', 0)
    this._face(d, her.x, her.z)
  }

  /** Player `her`, holding a sword, seen: it cries out and runs from them at least dreadM by path where the passages go that far. */
  _dread(d, her) {
    d.prey = her.who
    this._flee(d, her, 1.25 * this.c.dreadM, this.c.dreadM)
    d.state = 'dread'
    this._cry(d, 'dread')
  }

  /** Off from `her` (a point with feet) by the net to the point `least` to `reach` metres by path farthest from them, by a way that does not pass them if there is one; nearer than `least` where nothing that far is, or only by passing them. */
  _flee(d, her, reach = this.c.fleeMps * this.c.fleeS, least = 0) {
    const { net } = this
    const off = (p) => Math.hypot(p.x - her.x, p.y - her.feet, p.z - her.z)
    const gap = 0.8 * off(d)
    const r = this._route(d, (cost, prev) => {
      const pick = (lo) => {
        let best = -1, far = -1, clear = false
        for (let v = 0; v < cost.length; v++) {
          if (cost[v] > reach || cost[v] < lo) continue
          const f = off(point(net, v))
          if (f <= far && clear) continue
          let passes = false
          for (let u = v; u !== -1 && !passes; u = prev[u]) passes = off(point(net, u)) < gap
          if (passes ? clear || f <= far : clear && f <= far) continue
          far = f; best = v; clear = !passes
        }
        return { best, clear }
      }
      const far = pick(least)
      if (least === 0 || far.clear) return far.best
      const near = pick(0)
      return near.clear || far.best === -1 ? near.best : far.best
    })
    d.state = 'flee'
    d.until = this.now + reach / this.c.fleeMps
    d.to = r === null ? -1 : r.end
    d.path = r === null ? [] : r.path
    this._play(d, 'run', this.c.fleeMps)
  }

  /** One patrol step: PATROL_S at `speed` on `clip` along d.path, a wanderer finding its way on from each post it reaches. */
  _stroll(d, speed = this.c.walkMps, clip = 'walk') {
    this._play(d, clip, speed)
    let left = speed * PATROL_S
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

  // ---------------------------------------------------------------- the room

  /** For CreatureNet: her cut tallies owed, and as the host each awake one's anchor when a peer would see it differ, and every RESEND_S while it moves. */
  pending(into) {
    if (this.plan === null) return
    const seconds = this.cave.seconds
    for (const key of this.owedTally) {
      const id = parseCaveKey(key)[1], d = this.list.find((q) => q.id === id)
      const a = checkAnchor([key, seconds, snap(d.x), snap(d.y), snap(d.z), 0, 0, 'cut', null, this.mine.get(key)], this.name)
      this.anchors.put(a)
      into.push(a)
    }
    this.owedTally.clear()
    for (const d of this.list) {
      const told = this.announce.has(d)
      if (!told && (!this.host || !d.awake || (d.sentSig === null && this._quiet(d)))) continue
      const sig = `${d.state} ${d.clip} ${d.clipAt} ${d.hp} ${d.to} ${d.prey}${this._sig(d)}`
      if (!told && sig === d.sentSig && (d.state === 'dead' || d.state === 'rest' || seconds - d.sentAt < RESEND_S)) continue
      d.sentSig = sig
      d.sentAt = seconds
      const a = checkAnchor([
        caveKey(this.prefix, this.plan.seed, d.id), seconds, snap(d.x), snap(d.y), snap(d.z), snap(d.h), this.clips.indexOf(d.clip), d.state, null,
        d.rand.s, snap(d.clock), snap(d.until - this.now), d.hp, d.prey ?? -1, d.from, d.to, d.way, snap(d.speed), snap(d.clipS), snap(this.now - d.clipAt), d.home,
        ...this._fields(d),
      ], this.name)
      this.anchors.put(a)
      into.push(a)
    }
    this.announce.clear()
  }

  /** For CreatureNet: a peer's anchor or tally, kept for when she enters its cave and landed now if she is in it. */
  apply(a) {
    this.anchors.put(a)
    if (this.plan !== null) this._land(a, false)
  }

  /** Anchor `a` on its stalker, a summoned one laid, or a cut tally counted; `replay` one kept from before she came in. Only the host acts on a tally, and only a fresh one; a host's own sim is the truth, so it takes an anchor only on a replay or for one summoned it has not met. */
  _land(a, replay) {
    const [seed, id, who] = parseCaveKey(a[0])
    if (seed !== this.plan.seed.toString(36)) return
    let d = this.list.find((q) => q.id === id)
    const born = d === undefined && who === null && id >= SUMMONED
    if (born) {
      const at = a[20]
      this.list.push((d = this._lay(id, { at, leash: within(this.net, this.ways, at, this.c.leashM) }, at)))
    }
    if (d === undefined) throw new Error(`${this.name}: an anchor for ${id}, of ${this.list.length}`)
    const age = Math.max(0, this.cave.seconds - a[1])
    if (who !== null) {
      const delta = a[9] - (this.tallies.get(a[0]) ?? 0)
      this.tallies.set(a[0], a[9])
      if (delta > 0 && this.host && !replay && age <= FRESH_S) this.hurt(id, delta, who)
      return
    }
    if (this.host && !replay && !born) return
    if (this.now < d.guessUntil && a[12] > d.hp) return
    this._at(d, _was)
    const was = d.state, hp = d.hp, fresh = !replay && age <= FRESH_S, route = d.path
    d.x = d.px = a[2]; d.y = d.py = a[3]; d.z = d.pz = a[4]; d.h = d.ph = d.aim = a[5]
    d.state = a[7]
    d.rand.s = a[9]
    d.clock = a[10] + Math.min(age, LAG_MAX_S)
    d.until = this.now + a[11] - age
    d.hp = a[12]
    d.prey = a[13] === -1 ? null : a[13]
    d.from = a[14]; d.to = a[15]; d.way = a[16]
    const clip = this.clips[a[6]], clipAt = this.now - a[19]
    const restart = clip !== d.clip || a[17] !== d.speed || Math.abs(clipAt - d.clipAt) > 0.25
    if (restart) {
      d.clip = clip; d.speed = a[17]; d.clipS = a[18]; d.clipAt = clipAt
      d.cue++
    }
    if (d.hp < hp) d.hurtAt = this.now
    if (d.state === 'dead' && was !== 'dead') d.deadAt = this.now - age
    d.shore = null
    d.direct = false
    d.repath = 0
    d.path = []
    if (d.state === 'wander') d.path = [this._post(d.to)]
    // Making for her it keeps its own route, the host's too while she keeps to one vertex.
    else if (d.state === 'home' && was === 'home' && !born) { d.path = route; this._ahead(d) }
    else if ((d.state === 'return' || FLEES.has(d.state)) && d.to !== -1) {
      const r = this._route(d, (cost) => (cost[d.to] === Infinity ? -1 : d.to))
      if (r !== null) { d.path = r.path; this._ahead(d) }
    }
    this._landKind(d, a, restart)
    if (fresh && d.state !== was && d.state in CRY_ON) this._cry(d, CRY_ON[d.state])
    d.errAt = -Infinity
    this._at(d, _pose)
    d.ex = _was.x - _pose.x; d.ey = _was.y - _pose.y; d.ez = _was.z - _pose.z; d.eh = swing(_pose.h, _was.h)
    if (!replay && Math.hypot(d.ex, d.ey, d.ez) < SNAP_M) d.errAt = this.now
  }

  /** A kind's own: whether one no anchor has gone for yet is as every client laid it; its part of an anchor's signature; its fields after the shared ones; its landing of them, `restart` whether the clip started over. */
  _quiet(d) { return false }
  _sig(d) { return '' }
  _fields(d) { return [] }
  _landKind(d, a, restart) {}

  // -------------------------------------------------------------------------

  /** `d` no longer drawn. */
  _release(d) {}

  dispose() {
    this.setCave(null)
    for (const m of this.materials) m.dispose()
  }
}
