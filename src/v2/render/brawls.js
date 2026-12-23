// What people do when an arrow or a sword hurts them (design/57-archery.md "People"): the unarmed scream and run, a fighter draws a sword and comes for whoever did it, and anyone hurt `hits` times falls and yields, then gets up and goes back to their day.
// One layer for the towns, the road, the house she is in and the castles. While it has someone it poses them itself, in the world, as `c.brawl`, and their own layer only draws that (Townsfolk._pose, TownResidents._step, CastleFolk._step).
// The room: `bw:` and their fedKey. The client that last hurt them tells it (`by`), and alone decides the blows and the end of the chase; every other runs the same chase after that player and is eased onto what it hears. A fall and what follows is a function of when it began.
import THREE from '../../three-instance.js'
import { snap } from '../creature-net.js'
import { hash32 } from '../../sim/score.js'
import { CARRIERS } from '../hands.js'
import { itemSlot } from '../items.js'
import { recut, touches } from '../singe.js'
import { TRADES } from '../layers/trades.js'
import { levelAt, navRoute } from '../rooms/town-interior.js'
import { ARM_CLIPS, FALL_S, RISE_S } from './arm-clips.js'
import { ANCHOR_S, ANCHOR_STALE_S, CORRECT_S } from './snowmen.js'
import { SCREAMS, TOWNSFOLK, VOICE } from './townsfolk.js'

// `hits` within `forgetS` of each other bring one down for `downS`, crying for mercy every `mercyS`. A fighter who sees another hurt within `joinM` joins in. They take `drawS` over drawing and yelling, strike from `reach` m for `hp`, the blow falling `landS` into the strike on whoever is still within `hit` m, `restS` between strikes; and give up `loseM` off, `stuckS` after they can get no nearer, or `tireS` after they last struck.
export const BRAWL = { hits: 3, forgetS: 60, downS: 40, mercyS: 8, joinM: 20, drawS: 0.8, reach: 1.2, hit: 1.8, hp: 10, landS: 0.62, restS: 0.8, loseM: 30, stuckS: 8, tireS: 45, up: 1.5, drop: 0.8, spookS: 3 }
const WIRE = 'bw:'
const FIGHTING = new Set(['draw', 'charge', 'strike'])
const TURN = 8
// Metres between the points kept of a chase, walked back along afterwards in a castle, whose people have no other way home through its doors.
const TRAIL_M = 0.5
// Indoors the way to their quarry is looked up again this often, in seconds, but not half way up a stair, which the grid leaves out.
const ROUTE_S = 0.4
// A clip that runs once is left this long before its end, where a slow frame would start it again.
const TAIL_S = 0.1
// The sword from its grip to its middle, metres (items.js), and how far past the wrist the fist closes, by height.
const GRIP_M = 0.29
const FIST = 0.047

const UP = new THREE.Vector3(0, 1, 0)
const SIDE = new THREE.Vector3(0, 0, 1)
const AHEAD = new THREE.Vector3(0, 0, -1)
const ONE = new THREE.Vector3(1, 1, 1)
const _q = new THREE.Quaternion()
const _wrist = new THREE.Vector3(), _elbow = new THREE.Vector3(), _blade = new THREE.Vector3(), _v = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _out = { x: 0, z: 0, r: 0 }
const _foe = { x: 0, y: 0, z: 0 }
const swing = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

export class Brawls {
  /**
   * `folk` the Townsfolk, `castle()` the CastleFolk or null, `hands` the Hands; `place()` 'out', 'house', 'castle' or null where there are no people; `walk()` the walk she is on; `sees(a, b)` whether nothing solid is between two points;
   * `foeAt(id, out)` the feet of player `id` (null her own) into `out`, false when gone or dead; `strike(at)` a blow landing on her from `at`.
   */
  constructor({ folk, castle = () => null, hands, place, walk, sees, foeAt, strike }) {
    Object.assign(this, { folk, castle, hands, place, walk, sees, foeAt, strike })
    // fedKey -> what is being done about it: `by` who they are after (null her), `T` the room time of the last word on them, `since` when `mode` began.
    this.live = new Map()
    this.cuts = new Map()
    this.crowd = null
    this.outbox = []
    this.cries = []
    this.now = 0
  }

  // -- the people ------------------------------------------------------------------------------------------------

  /** Everyone drawn where she is, as the frame began: `{ key, c, res, keep }` as Handovers has them. */
  all() { return this.crowd ?? (this.crowd = this._crowd()) }

  _crowd() {
    const at = this.place(), out = [], add = (c, res, keep) => out.push({ key: c.fedKey, c, res, keep })
    if (at === 'house') { if (this.folk.inside !== null) for (const r of this.folk.inside.all) if (r.state !== 'gone') add(r, this.folk.inside, null) }
    else if (at !== null) {
      if (at === 'out') for (const c of this.folk.shown) if (c.fedKey !== null && !c.missing && (!c.hidden || c.brawl)) add(c, null, null)
      const keep = this.castle()
      if (keep !== null) for (const p of keep.drawn()) add(p, null, keep)
    }
    return out
  }

  find(key) { return this.all().find((h) => h.key === key) ?? null }

  _trade({ c, res, keep }) { return keep !== null ? c.spec.body : res !== null ? TOWNSFOLK.bodies[c.kind] : TRADES.bodies[c.body] }

  _body({ c, res, keep }) { return res === null && keep === null ? this.folk.bodies[c.body] : c.b }

  _voice(him) { return VOICE[this._trade(him)] }

  _fights(him) { return TRADES.roles[this._trade(him)] === 'guard' }

  /** Up in a saddle, from where they neither run, fight nor fall. */
  _rides({ c, res, keep }) { return res === null && keep === null && (!c.brawl && (c.saddle !== null || c.hop > 0)) }

  /** Their scale, their mesh's metres to theirs. */
  _k(him) { return (him.c.size / this._body(him).height) * him.c.grow }

  _heading({ c, res }) { return res === null ? c.pose.heading : c.heading - Math.PI / 2 }

  /** Those an arrow can stick in, for arrow-targets.js. */
  targets() { return this.all().filter((h) => this._voice(h) !== 'child').map((h) => h.c) }

  /** The frame `key`'s body carries its arrows in, into `out`; false while they are not here. One down has it tipped with the chest. */
  frame(key, out) {
    const him = this.find(key)
    if (him === null) return false
    const { c } = him, rec = this.live.get(key)
    out.compose(_v.set(c.pose.x, c.pose.y, c.pose.z), _q.setFromAxisAngle(UP, this._heading(him)), ONE)
    if (rec === undefined || rec.mode !== 'down') return true
    const t = this.now - rec.since, rising = t - BRAWL.downS
    const { tumble } = this._body(him).asset, u = Math.max(0, Math.min(1, rising > 0 ? 1 - rising / RISE_S : t / FALL_S)) * (tumble.length - 1)
    const i = Math.min(tumble.length - 2, Math.floor(u)), f = u - i, k = c.size * c.grow
    const [x, y, z, a] = tumble[i].map((v, j) => (v + (tumble[i + 1][j] - v) * f)), [x0, y0, z0] = tumble[0]
    out.multiply(_m.compose(_v.set(x * k, y * k, z * k), _q.setFromAxisAngle(SIDE, a), ONE))
    out.multiply(_m.makeTranslation(-x0 * k, -y0 * k, -z0 * k))
    return true
  }

  // -- hurting them ----------------------------------------------------------------------------------------------

  /** Person `key` hurt by her, and every fighter who saw it after her. */
  hit(key) {
    const him = this.find(key)
    if (him === null) return
    const was = this.live.get(key)
    if (was !== undefined && was.mode === 'down') { this.folk.struck(key, this.now, null); return }
    const child = this._voice(him) === 'child', fights = this._fights(him) && !this._rides(him)
    const rec = was ?? this._record(key)
    rec.hits = child || this._rides(him) ? 0 : (this.now - rec.hurt < BRAWL.forgetS ? rec.hits : 0) + 1
    rec.hurt = this.now
    rec.by = null
    if (rec.hits >= BRAWL.hits) this._down(rec, him)
    else if (!fights) this._scare(rec, him)
    else {
      this.folk.struck(key, this.now, null)
      if (FIGHTING.has(rec.mode)) this._tell(rec)
      else this._fight(rec, him, this.now)
      this._rally(him)
    }
  }

  _record(key) {
    const rec = { key, hits: 0, hurt: -Infinity, by: null, mode: 'calm', since: this.now, T: -Infinity, heard: this.now, toldAt: 0, x: 0, y: 0, z: 0, heading: 0, ex: 0, ez: 0, fx: 0, fz: 0, ready: 0, landed: false, best: Infinity, stuck: 0, blow: 0, side: 1, said: 0, trail: [], route: [], look: 0, shown: null, arms: null, item: null }
    this.live.set(key, rec)
    return rec
  }

  _mode(rec, mode, since = this.now) {
    rec.mode = mode
    rec.since = since
    rec.landed = false
  }

  /** `rec` stood where they are drawn now, unless this layer already has them. */
  _takeUp(rec, him) {
    if (rec.shown !== null) return
    const { pose } = him.c
    rec.x = pose.x; rec.y = pose.y; rec.z = pose.z
    rec.heading = this._heading(him)
    rec.ex = rec.ez = 0
    rec.trail.length = 0
    rec.route = []
    rec.look = 0
  }

  _scare(rec, him) {
    this._letGo(rec)
    this._mode(rec, 'scare')
    this.foeAt(null, _foe)
    this._run(rec, him, _foe)
    rec.T = this.now
    this.outbox.push([WIRE + rec.key.replaceAll(':', ','), snap(this.now), snap(_foe.x), snap(_foe.y), snap(_foe.z), 0, rec.hits, 'scare', null, snap(this.now)])
  }

  /** The scream and the run from `from`, which their own layer does; one in the saddle only screams. */
  _run(rec, him, from) {
    this.folk.struck(rec.key, this.now, from)
    if (him !== null && this._rides(him)) this._cry(him.c, SCREAMS[this._voice(him)][hash32(Math.round(this.now * 1000)) % 2], 'humanScream')
  }

  _fight(rec, him, since) {
    this._takeUp(rec, him)
    this._mode(rec, 'draw', since)
    rec.stuck = 0
    rec.best = Infinity
    rec.blow = since
    rec.ready = 0
    this._tell(rec)
  }

  /** Every other fighter near `him` with a sight of it takes it up, one a moment after another. */
  _rally(him) {
    const p = him.c.pose, tall = him.c.size * 0.8
    for (const o of this.all()) {
      const q = o.c.pose, was = this.live.get(o.key)
      if (o.key === him.key || !this._fights(o) || this._rides(o) || (was !== undefined && (FIGHTING.has(was.mode) || was.mode === 'down'))) continue
      if (Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > BRAWL.joinM || !this.sees({ x: q.x, y: q.y + o.c.size * 0.9, z: q.z }, { x: p.x, y: p.y + tall, z: p.z })) continue
      const rec = was ?? this._record(o.key)
      rec.by = null
      this._fight(rec, o, this.now + 0.2 + (hash32(o.key.length, Math.round(q.x * 100)) % 500) / 1000)
    }
  }

  _down(rec, him) {
    this._takeUp(rec, him)
    this.folk.struck(rec.key, this.now, null)
    this._mode(rec, 'down')
    rec.said = 0
    this._tell(rec)
  }

  /** The children an arrow from `a` to `b` goes by: frightened, the arrow never in them. */
  spook(a, b) {
    for (const h of this.all()) {
      if (this._voice(h) !== 'child') continue
      const { pose, size, grow } = h.c, tall = size * grow, dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((pose.x - a.x) * dx + (pose.z - a.z) * dz) / l2)), y = a.y + (b.y - a.y) * t - pose.y
      if (y < 0 || y > tall || Math.hypot(a.x + dx * t - pose.x, a.z + dz * t - pose.z) > 0.3 * tall) continue
      const rec = this.live.get(h.key)
      if (rec === undefined || this.now - rec.hurt > BRAWL.spookS) this.hit(h.key)
    }
  }

  /** Her blade's points this frame on anyone fighting. */
  cut(blades) {
    if (blades.length === 0) return
    for (const rec of [...this.live.values()]) {
      if (!FIGHTING.has(rec.mode) || rec.shown === null) continue
      const c = rec.shown
      if (touches(blades, c.pose.x, c.pose.y, c.pose.z, c.size * c.grow) && recut(this.cuts, rec.key, this.now)) this.hit(rec.key)
    }
  }

  // -- the frame -------------------------------------------------------------------------------------------------

  /** Once a frame, before the people's own layers: `seconds` the room's clock. */
  update(seconds, dt) {
    this.now = seconds
    this.crowd = null
    if (this.live.size === 0) return
    const here = new Map(this.all().map((h) => [h.key, h]))
    for (const rec of [...this.live.values()]) this._step(rec, here.get(rec.key) ?? null, dt)
  }

  _step(rec, him, dt) {
    if (rec.mode === 'scare' || rec.mode === 'calm') {
      if (this.now - rec.hurt >= BRAWL.forgetS) this.live.delete(rec.key)
      return
    }
    if (rec.shown !== null && rec.shown !== him?.c) this._letGo(rec)
    const mine = rec.by === null
    if (rec.mode === 'down') {
      this._sheathe(rec)
      if (this.now - rec.since >= BRAWL.downS + RISE_S - TAIL_S) { rec.hits = 0; this._home(rec); return }
      if (him !== null) this._lie(rec, him)
      return
    }
    if (FIGHTING.has(rec.mode)) {
      const foe = this.foeAt(rec.by, _foe)
      if (mine ? him === null || !foe : this.now - rec.heard > ANCHOR_STALE_S) { this._home(rec, mine); return }
      if (him === null) return
      this._chase(rec, him, foe ? _foe : null, dt)
      if (mine && FIGHTING.has(rec.mode) && this.now - rec.toldAt >= ANCHOR_S) this._tell(rec)
    } else if (him === null || !this._back(rec, him, dt)) { this._end(rec); return }
    if (rec.mode !== 'calm') this._arm(rec, him)
  }

  _chase(rec, him, foe, dt) {
    const { c } = him, mine = rec.by === null, ease = Math.min(1, dt / CORRECT_S)
    rec.x += rec.ex * ease; rec.z += rec.ez * ease
    rec.ex -= rec.ex * ease; rec.ez -= rec.ez * ease
    if (foe === null) { this._pose(rec, him, 'idle'); return }
    const dx = foe.x - rec.x, dz = foe.z - rec.z, d = Math.hypot(dx, dz), t = this.now - rec.since
    if (mine && (Math.hypot(dx, foe.y - rec.y, dz) > BRAWL.loseM || rec.stuck > BRAWL.stuckS || this.now - rec.blow > BRAWL.tireS)) { this._home(rec, true); return }
    const near = d <= BRAWL.reach * c.grow && Math.abs(foe.y - rec.y) < BRAWL.up
    if (rec.mode === 'draw') {
      if (t < 0) { this._pose(rec, him, 'idle'); return }
      if (rec.said === 0) { rec.said = 1; this._cry(c, this._voice(him) === 'woman' ? 'fightYellWoman' : 'fightYellMan', 'fightYell') }
      this._face(rec, dx, dz, dt)
      this._pose(rec, him, 'threaten')
      if (t < BRAWL.drawS) return
      this._mode(rec, 'charge')
      if (mine) this._tell(rec)
    }
    if (rec.mode === 'strike') {
      this._face(rec, dx, dz, dt)
      this._pose(rec, him, 'strike')
      if (mine && !rec.landed && t >= BRAWL.landS) {
        rec.landed = true
        rec.blow = this.now
        if (d <= BRAWL.hit * c.grow && Math.abs(foe.y - rec.y) < BRAWL.up) this.strike({ x: rec.x, y: rec.y, z: rec.z })
      }
      if (t < ARM_CLIPS.strike.s - TAIL_S) return
      this._mode(rec, 'charge')
      rec.ready = this.now + BRAWL.restS
      if (mine) this._tell(rec)
    }
    if (near) {
      rec.stuck = 0
      rec.best = Infinity
      this._face(rec, dx, dz, dt)
      this._pose(rec, him, 'idle')
      if (mine && this.now >= rec.ready) { this._mode(rec, 'strike'); this._tell(rec) }
      return
    }
    const v = this._body(him).gait.run * this._k(him), ran = him.res !== null ? this._follow(rec, him.res, foe, v * dt, dt) : this._stepTo(rec, c, dx / d, dz / d, Math.min(v * dt, d), dt)
    // Afresh whenever its quarry moves off: only one that stays where it cannot be got at counts against it.
    if (Math.hypot(foe.x - rec.fx, foe.z - rec.fz) > 2) { rec.fx = foe.x; rec.fz = foe.z; rec.best = Infinity }
    const far = him.res !== null ? this._length(rec) : d
    if (far < rec.best - 0.1) { rec.best = far; rec.stuck = 0 } else rec.stuck += dt
    this._leave(rec)
    this._pose(rec, him, ran ? 'charge' : 'idle', v)
  }

  _face(rec, dx, dz, dt) {
    if (Math.hypot(dx, dz) < 0.01) return
    const s = swing(rec.heading, Math.atan2(-dz, dx))
    rec.heading += Math.sign(s) * Math.min(Math.abs(s), TURN * dt)
  }

  _open(x, z, y, tall) {
    const w = this.walk()
    if (w.crossed(x, z, y + TOWNSFOLK.knee, y + tall) || w.obstacleAt(x, z, _out) !== null) return false
    return y - w.heightAt(x, z, y) < BRAWL.drop
  }

  /** `rec` moved `m` m toward unit (ux, uz), or turned round what is in the way as Townsfolk._stepOpen; whether it could. */
  _stepTo(rec, c, ux, uz, m, dt) {
    const S = TOWNSFOLK.steer, g = TOWNSFOLK.girth, tall = c.size * c.grow, free = this._open(rec.x, rec.z, rec.y, tall)
    for (let i = 0; i <= 2 * S.length; i++) {
      const a = i === 0 ? 0 : i <= S.length ? S[i - 1] * rec.side : -S[i - 1 - S.length] * rec.side
      const dx = ux * Math.cos(a) - uz * Math.sin(a), dz = ux * Math.sin(a) + uz * Math.cos(a), x = rec.x + dx * m, z = rec.z + dz * m
      if (free && !(this._open(x, z, rec.y, tall) && this._open(x + dx * g, z + dz * g, rec.y, tall))) continue
      if (a !== 0) rec.side = Math.sign(a)
      rec.x = x
      rec.z = z
      rec.y = this.walk().heightAt(x, z, rec.y)
      this._face(rec, dx, dz, dt)
      return true
    }
    return false
  }

  /** `rec` moved `m` m round the furniture and by the stair toward `foe` in the house `res`; whether there was any way left to go. */
  _follow(rec, res, foe, m, dt) {
    const { room, group: { position: g } } = res, y = rec.y - g.y, level = levelAt(room, y)
    if (this.now >= rec.look && (rec.route.length === 0 || Math.abs(y - room.nav.floors[level]) < 0.05)) {
      rec.look = this.now + ROUTE_S
      const way = navRoute(room, { x: rec.x - g.x, z: rec.z - g.z, level }, { x: foe.x - g.x, z: foe.z - g.z, level: levelAt(room, foe.y - g.y) })
      rec.route = way === null ? [] : way.map((p) => ({ x: p.x + g.x, y: p.y + g.y, z: p.z + g.z })).reverse()
    }
    return this._along(rec, rec.route, m, dt) < m
  }

  /** The metres left of the way through the house. */
  _length(rec) {
    let m = 0, x = rec.x, z = rec.z
    for (let i = rec.route.length - 1; i >= 0; i--) { const p = rec.route[i]; m += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z }
    return m
  }

  /** `rec` moved up to `left` m through `points`, the last of them first, each dropped once reached; the metres left over. */
  _along(rec, points, left, dt) {
    while (left > 0 && points.length > 0) {
      const p = points.at(-1), dx = p.x - rec.x, dz = p.z - rec.z, d = Math.hypot(dx, dz), m = Math.min(left, d)
      if (d > 1e-3) { rec.x += (dx / d) * m; rec.z += (dz / d) * m; this._face(rec, dx, dz, dt) }
      rec.y += (p.y - rec.y) * (d > 1e-3 ? m / d : 1)
      left -= m
      if (d - m < 0.02) points.pop()
    }
    return left
  }

  /** The way they came, less any loop in it. */
  _leave(rec) {
    const t = rec.trail, last = t.at(-1)
    if (last !== undefined && Math.hypot(rec.x - last.x, rec.z - last.z) < TRAIL_M) return
    const i = t.findIndex((p) => Math.hypot(rec.x - p.x, rec.z - p.z) < TRAIL_M && Math.abs(rec.y - p.y) < 1)
    if (i >= 0) t.length = i
    t.push({ x: rec.x, y: rec.y, z: rec.z })
  }

  /** One of a castle's walking back the way they came, their sword away; false once there. */
  _back(rec, him, dt) {
    this._along(rec, rec.trail, this._body(him).gait.walk * this._k(him) * 1.5 * dt, dt)
    if (rec.trail.length === 0) return false
    this._pose(rec, him, 'walk', this._body(him).gait.walk)
    return true
  }

  _lie(rec, him) {
    const t = this.now - rec.since, up = t - BRAWL.downS
    if (up >= 0) this._pose(rec, him, 'rise', 0, up)
    else if (t < FALL_S - TAIL_S) this._pose(rec, him, 'fall', 0, t)
    else this._pose(rec, him, 'fallen')
    const n = t < FALL_S || up >= 0 ? 0 : 1 + Math.floor((t - FALL_S) / BRAWL.mercyS)
    if (n <= rec.said) return
    // One who came in on them lying there hears the next.
    if (n === rec.said + 1) this._cry(him.c, `${n === 1 ? 'yield' : 'mercy'}${this._voice(him) === 'woman' ? 'Woman' : 'Man'}`, 'plea')
    rec.said = n
  }

  /** Their pose for their own layer to draw: `clip` at `speed` m/s, `from` seconds in when it is one that runs by the room's clock. */
  _pose(rec, him, clip, speed = 0, from = -1) {
    const { c } = him, b = c.brawl ?? (c.brawl = { cue: 0, clip: null }), again = b.clip === clip && !(clip === 'strike' && b.since !== rec.since)
    if (!again) { b.clip = clip; b.cue++; }
    b.from = again || from > 0.15 ? from : -1
    b.since = rec.since
    b.flat = rec.mode === 'down'
    b.x = rec.x; b.y = rec.y; b.z = rec.z
    b.heading = rec.heading
    b.speed = speed
    rec.shown = c
  }

  /** Their sword in the right fist, along the forearm and tipped up from it, from the pools the players' come from. */
  _arm(rec, him) {
    if (!FIGHTING.has(rec.mode) || this.now < rec.since) { this._sheathe(rec); return }
    const { c, keep, res } = him, p = c.puppet
    if (rec.item === null) {
      if (this.hands.carriers >= CARRIERS) return
      const dressed = this.hands.dressed(itemSlot('sword'))
      if (dressed === null) return
      rec.arms = this.hands.carry(`brawl:${rec.key}`, dressed.size)
      rec.item = rec.arms.add(dressed, this.hands.byKind.get('sword'))
      Object.assign(rec.item, { x: rec.x, y: rec.y + c.size * 0.5, z: rec.z })
    }
    if (!p || (p.baked && p.baking)) return
    const b = this._body(him), bone = (i, out) => {
      out.setFromMatrixPosition(p.skeleton.bones[i].matrixWorld).applyMatrix4(p.group.matrix)
      if (keep !== null) out.applyMatrix4(c.obj.matrixWorld)
      else if (res !== null) out.add(res.group.position)
    }
    bone(b.wrist, _wrist)
    bone(b.elbow, _elbow)
    _blade.subVectors(_wrist, _elbow).normalize()
    _wrist.addScaledVector(_blade, FIST * c.size * c.grow)
    // Across the forearm in the plane the arm swings in: up from a level one, forward from a raised one.
    _v.set(0, 0, 1).applyAxisAngle(UP, rec.heading).cross(_blade)
    _blade.multiplyScalar(0.5).add(_v).normalize()
    rec.item.q.setFromUnitVectors(AHEAD, _blade)
    rec.item.x = _wrist.x + _blade.x * GRIP_M
    rec.item.y = _wrist.y + _blade.y * GRIP_M
    rec.item.z = _wrist.z + _blade.z * GRIP_M
  }

  _sheathe(rec) {
    if (rec.arms !== null) rec.arms.release()
    rec.arms = rec.item = null
  }

  /** The fight or the fall over, `told` to the room: back along the way in a castle, else straight back into their own layer's hands. */
  _home(rec, told = false) {
    this._mode(rec, 'back')
    rec.said = 0
    this._sheathe(rec)
    if (told) this._tell(rec)
    if (this.place() !== 'castle' && !rec.key.startsWith('kf')) this._end(rec)
  }

  _end(rec) {
    this._letGo(rec)
    this._mode(rec, 'calm')
    if (this.now - rec.hurt >= BRAWL.forgetS || rec.hits === 0) this.live.delete(rec.key)
  }

  _letGo(rec) {
    this._sheathe(rec)
    if (rec.shown !== null) rec.shown.brawl = null
    rec.shown = null
  }

  _cry(c, sound, rule) { this.cries.push({ sound, rule, x: c.pose.x, y: c.pose.y + (c.brawl?.flat ? 0.3 : c.size * 0.9), z: c.pose.z }) }

  /** The yells and pleas since the last call, for the ambience. */
  voices(into) {
    for (const v of this.cries) into.push(v)
    this.cries.length = 0
    return into
  }

  // -- the room (creature-net.js) --------------------------------------------------------------------------------

  _tell(rec) {
    rec.T = rec.toldAt = this.now
    this.outbox.push([WIRE + rec.key.replaceAll(':', ','), snap(this.now), snap(rec.x), snap(rec.y), snap(rec.z), snap(rec.heading), rec.hits, rec.mode, null, snap(rec.since)])
  }

  pending(into) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
  }

  apply([wire, T, x, y, z, heading, hits, mode, by, since], now) {
    const key = wire.slice(WIRE.length).replaceAll(',', ':'), was = this.live.get(key)
    this.now = now
    if (was !== undefined && T < was.T) return
    if (mode === 'down' ? now - since >= BRAWL.downS + RISE_S : now - T > (mode === 'scare' ? TOWNSFOLK.meal.scareS : ANCHOR_STALE_S)) return
    if (was === undefined && mode === 'back') return
    const rec = was ?? this._record(key), him = this.find(key)
    if (hits > rec.hits || mode === 'scare') rec.hurt = T
    if (hits > rec.hits && mode !== 'scare') this.folk.struck(key, T, null)
    rec.hits = hits
    rec.by = by
    rec.T = T
    rec.heard = now
    if (mode === 'scare') {
      this._letGo(rec)
      this._mode(rec, mode, since)
      this._run(rec, him, { x, y, z })
      return
    }
    if (mode === 'back') { if (rec.mode !== 'back' && rec.mode !== 'calm') this._home(rec); return }
    if (rec.shown === null && him !== null) this._takeUp(rec, him)
    // Eased onto it, but for one far off or fallen, who lies where they fell.
    const far = him === null || rec.mode === 'calm' || Math.hypot(x - rec.x, z - rec.z) > 3
    if (far || mode === 'down') Object.assign(rec, { x, y, z, heading, ex: 0, ez: 0 })
    else { rec.ex = x - rec.x; rec.ez = z - rec.z }
    if (mode === 'draw' && rec.mode !== 'draw') rec.said = 0
    if (mode === 'down' && rec.mode !== 'down') rec.said = now - since < FALL_S ? 0 : 1 + Math.floor((now - since - FALL_S) / BRAWL.mercyS)
    if (rec.mode !== mode || rec.since !== since) this._mode(rec, mode, since)
  }

  dispose() {
    for (const rec of this.live.values()) this._letGo(rec)
    this.live.clear()
  }
}
