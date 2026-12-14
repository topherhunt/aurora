// The cave host (cave-host.js): two clients in one cave, A the host and B a peer, each frame's anchors handed across as the relay would. What one sees of the dreapers, Lithians and Chimeskinks the other sees: where they go, whom they go for, B's cuts and feeds counted on A, a catch and a release, and B taking over when A leaves.
//
//   node scripts/check-cave-host.mjs

import fs from 'node:fs'
import THREE from '../src/three-instance.js'
import { mulberry32, mulberry32s } from '../src/sim/mathx.js'
import { planCave } from '../src/v2/caves/build.js'
import { columnAt } from '../src/v2/caves/props.js'
import { rayRock } from '../src/v2/caves/chalk.js'
import { SINGE } from '../src/v2/singe.js'
import { CaveHost } from '../src/v2/cave-host.js'
import { DREAPER, Dreapers } from '../src/v2/render/dreapers.js'
import { SUMMONED } from '../src/v2/render/stalkers.js'
import { CLIPS as LITHIAN_CLIPS, LITHIAN, Lithians } from '../src/v2/render/lithians.js'
import { CLIPS as SKINK_CLIPS, CHIMESKINK, Chimeskinks } from '../src/v2/render/chimeskinks.js'

let failures = 0
function check(ok, title, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? ' ok  ' : ' FAIL'} ${title}${detail ? `   ${detail}` : ''}`)
}

const OY = -2000
const DT = 1 / 20
const plan = planCave({ seed: 11, entries: [{ x: 0, z: 0, dx: 1, dz: 0 }] })
const room = () => ({ plan, oy: OY, group: new THREE.Group() })
const durations = (kind, clips) => Object.fromEntries(clips.map((c) => {
  const s = JSON.parse(fs.readFileSync(new URL(`../tools/creatures/anim/clips/${kind}/${c}.json`, import.meta.url), 'utf8'))
  return [c, s.duration ?? s.keys[s.keys.length - 1].t]
}))
const ids = { a: 'aaaa', b: 'bbbb' }
const who = { a: new CaveHost().whoOf(ids.a), b: new CaveHost().whoOf(ids.b) }
// The longest anchor heard, with the relay's stamp a long client id.
let longest = 0

/** A and B's copies of one layer, made by `make(cave)`, each in the cave. */
function pair(make) {
  const A = make(new CaveHost()), B = make(new CaveHost())
  A.setCave(room()); B.setCave(room())
  return { A, B, t: 0, aHost: true }
}
/** One frame: `pa` and `pb` the players' cave-local { x, y, z, sword? } feet (null for one gone), `step(layer, eye, feet)` each, then the anchors across. */
function frame(p, pa, pb, step) {
  p.t += DT
  const players = []
  if (pa !== null) players.push({ x: pa.x, y: pa.y + 1.6 + OY, z: pa.z, feet: pa.y + OY, who: who.a, sword: pa.sword === true })
  if (pb !== null) players.push({ x: pb.x, y: pb.y + 1.6 + OY, z: pb.z, feet: pb.y + OY, who: who.b, sword: pb.sword === true })
  p.A.cave.set(who.a, p.aHost, players, p.t)
  p.B.cave.set(who.b, !p.aHost || pa === null, players, p.t)
  const sent = { a: [], b: [] }
  if (pa !== null) { step(p.A, players[0]); p.A.pending(sent.a) }
  if (pb !== null) { step(p.B, players[players.length - 1]); p.B.pending(sent.b) }
  for (const a of sent.a) { hear(a); p.B.apply(a) }
  for (const a of sent.b) { hear(a); if (pa !== null) p.A.apply(a) }
  return sent
}
function hear(a) {
  const stamped = [...a]
  stamped[8] = 'c'.repeat(24)
  longest = Math.max(longest, JSON.stringify(stamped).length)
  if (a.length < 9 || a.length > 24) throw new Error(`check-cave-host: ${a.length} fields in ${a[0]}`)
}
const eyeOf = (pl) => ({ x: pl.x, y: pl.y, z: pl.z })

// The rolls: mulberry32s is mulberry32's sequence, and taken up from its state it rolls on the same.
{
  const a = mulberry32(1234), b = mulberry32s(1234)
  let same = true
  for (let i = 0; i < 1000; i++) same &&= a() === b()
  const c = mulberry32s(1)
  c.s = b.s
  for (let i = 0; i < 100; i++) same &&= b() === c()
  check(same, 'mulberry32s rolls as mulberry32 does, and from its state as itself')
}

/** A pair of dreaper layers with one dreaper left, `d` on A and `e` on B, facing `at`, a spot 5-6 m before it with clear air between. */
function facingDreaper() {
  const p = pair((cave) => new Dreapers({ draw: false, cave }))
  const { A, B } = p
  let d = null, at = null
  for (const q of A.list) {
    const net = A.net
    for (let v = 0; v < net.x.length && at === null; v++) {
      const dist = Math.hypot(net.x[v] - q.x, net.z[v] - q.z)
      if (dist < 5 || dist > 6) continue
      const col = columnAt(A.field, net.x[v], net.z[v], net.y[v] + 0.5)
      if (col === null || Math.abs(col.floor - q.y) > 1) continue
      const ex = net.x[v] - q.x, ey = col.floor + 1.6 - (q.y + DREAPER.eyeM), ez = net.z[v] - q.z, l = Math.hypot(ex, ey, ez)
      if (rayRock(A.field, q.x, q.y + DREAPER.eyeM, q.z, ex / l, ey / l, ez / l, l - 0.2, [0, 0, 0])) continue
      at = { x: net.x[v], y: col.floor, z: net.z[v] }
      for (const c of [A, B]) { const o = c.list[q.id]; o.h = o.aim = Math.atan2(-ez, ex) }
    }
    if (at !== null) { d = q; break }
  }
  if (d === null) throw new Error('check-cave-host: no dreaper with 5-6 m of clear passage in front of it')
  for (const c of [A, B]) for (const o of c.list) if (o.id !== d.id) o.state = 'dead'
  return { p, A, B, d, e: B.list[d.id], at, farA: { x: d.x + 40, y: -500, z: d.z } }
}
const step = (c, pl) => c.simulate(DT, eyeOf(pl), pl.feet)

// Dreapers: A far in the cave, B before one. A's dreaper follows B, and B's goes the same way; B's cut counts on A.
{
  const { p, A, B, d, e, at, farA } = facingDreaper()
  let gap = 0
  for (let t = 0; t < 12; t += DT) {
    frame(p, farA, at, step)
    if (t > 1) gap = Math.max(gap, Math.hypot(d.x - e.x, d.z - e.z))
  }
  check(d.prey === who.b && e.prey === who.b, 'the host sends its dreaper after the peer it saw, and the peer knows it is the one', `${d.prey} ${e.prey}`)
  check(d.state === 'chase' && e.state === 'chase' && d.clip === 'idle' && e.clip === 'idle', 'both see it reach her and stand off', `${d.state} ${d.clip} / ${e.state} ${e.clip}`)
  check(gap < 0.6, 'the peer\'s dreaper keeps within a step of the host\'s', `${gap.toFixed(2)} m at worst`)
  A.gemTaken(at.x, at.y + 1 + A.oy, at.z)
  for (let t = 0; t < 0.5; t += DT) frame(p, farA, at, step)
  check(d.state === 'yell' && e.state === 'yell' && d.prey === who.b, 'a gem she takes in its sight, both see it rail at her', `${d.state} / ${e.state}`)
  const hp = d.hp
  B.hurt(d.id, SINGE.hp)
  check(e.hp === hp - SINGE.hp && d.hp === hp, 'the peer\'s cut is hers at once, the host\'s not yet')
  frame(p, farA, at, step)
  check(d.hp === hp - SINGE.hp && (d.state === 'recoil' || d.state === 'flee'), 'the host counts the peer\'s cut', `hp ${d.hp}, ${d.state}`)
  for (let t = 0; t < 3; t += DT) frame(p, farA, at, step)
  check(e.hp === d.hp && e.state === d.state, 'and the peer holds to the host after', `${e.hp} ${e.state} / ${d.hp} ${d.state}`)
}

// Dreapers and a flare or a sword: the host decides, and the peer sees the same cower and moan, and the same flight from the sword in B's hand.
{
  const { p, A, B, d, e, at, farA } = facingDreaper()
  frame(p, farA, at, step)
  check(B.scare(at.x, at.y + 1.6 + OY, at.z) === 0 && e.state !== 'cower', 'the peer\'s flare is the host\'s to answer')
  B.voices([])
  check(A.scare(at.x, at.y + 1.6 + OY, at.z) === 1 && d.state === 'cower', 'heard on the host, it cowers')
  frame(p, farA, at, step)
  check(e.state === 'cower' && e.clip === 'cower' && B.voices([]).some((v) => v.sound === 'leafkinScream'), 'the peer sees it cower and hears it moan', `${e.state} ${e.clip}`)
  for (let t = 0; t < DREAPER.cowerS[1] + 2 && d.state === 'cower'; t += DT) frame(p, farA, at, step)
  const armed = { ...at, sword: true }
  B.voices([])
  let t = 0
  for (; t < 3 && d.state !== 'dread'; t += DT) frame(p, farA, armed, step)
  frame(p, farA, armed, step)
  check(d.state === 'dread' && e.state === 'dread' && d.prey === who.b && e.prey === who.b, 'a sword in the peer\'s hand sends it off on both', `${d.state} / ${e.state} after ${t.toFixed(1)} s`)
  check(B.voices([]).some((v) => v.sound === 'leafkinScream'), 'and the peer hears it cry out')
  let gap = 0
  for (let s = 0; s < 10; s += DT) { frame(p, farA, armed, step); gap = Math.max(gap, Math.hypot(d.x - e.x, d.z - e.z)) }
  check(gap < 0.6 && Math.hypot(e.x - at.x, e.z - at.z) > 15, 'and it runs the same way on both', `${gap.toFixed(2)} m apart at worst, ${Math.hypot(e.x - at.x, e.z - at.z).toFixed(1)} m off the sword`)
}

// A cave cap's ambush eaten by the peer: its dreapers are on the host at once where she called them, the host brings them to her alike on both, and a client coming in after lays them from the anchors kept.
{
  const p = pair((cave) => new Dreapers({ draw: false, cave }))
  const { A, B } = p
  for (const c of [A, B]) for (const o of c.list) o.state = 'dead'
  const v = B.list[0].way, at = { x: B.net.x[v], y: B._floor(B.net.x[v], B.net.z[v], B.net.y[v]), z: B.net.z[v] }
  const farA = { x: at.x + 40, y: -500, z: at.z }
  const step = (c, pl) => c.simulate(DT, eyeOf(pl), pl.feet)
  frame(p, farA, at, step)
  B.summon(at.x, at.y + OY, at.z, DREAPER.ambush.n, DREAPER.ambush.pathM)
  const mine = B.list.filter((d) => d.id >= SUMMONED)
  frame(p, farA, at, step)
  const theirs = mine.map((e) => A.list.find((d) => d.id === e.id))
  check(mine.length === DREAPER.ambush.n && theirs.every((d, i) => d !== undefined && d.state === 'home' && d.prey === who.b && Math.hypot(d.x - mine[i].x, d.z - mine[i].z) < 0.6), 'the peer\'s ambush is on the host at once, where she called it')
  let gap = 0
  for (let t = 0; t < 40; t += DT) {
    frame(p, farA, at, step)
    if (t > 1) for (let i = 0; i < mine.length; i++) gap = Math.max(gap, Math.hypot(theirs[i].x - mine[i].x, theirs[i].z - mine[i].z))
  }
  check(theirs.every((d, i) => d.state === 'chase' && d.clip === 'idle' && mine[i].state === 'chase' && Math.hypot(d.x - at.x, d.z - at.z) <= DREAPER.followM + 0.5), 'the host brings them to her, and both see them stand about her', theirs.map((d, i) => `${d.state} ${d.clip} / ${mine[i].state}`).join(', '))
  check(gap < 0.6, 'the peer\'s ambush keeps within a step of the host\'s', `${gap.toFixed(2)} m at worst`)
  const C = new Dreapers({ draw: false, cave: new CaveHost() })
  C.cave.set(C.cave.whoOf('cccc'), false, [], p.t)
  for (const a of A.anchors.map.values()) C.apply(a)
  C.setCave(room())
  const late = theirs.map((d) => C.list.find((q) => q.id === d.id))
  check(late.every((q, i) => q !== undefined && q.state === theirs[i].state && Math.hypot(q.x - theirs[i].x, q.z - theirs[i].z) < 0.6), 'a client coming in after finds them where they stand')
}

// Lithians: B by a sleeper wakes it on A, and both see it wake and wander alike.
{
  let wall = 1000
  const p = pair((cave) => { const l = new Lithians({ draw: false, cave, wall: () => wall }); l.durations = durations('lithian', LITHIAN_CLIPS); return l })
  const { A, B } = p
  const d = A.list[0], e = B.list[0]
  const by = { x: d.x + LITHIAN.wakeM, y: d.y, z: d.z }, farA = { x: d.x + 60, y: -500, z: d.z }
  const step = (c, pl) => c.simulate(DT, eyeOf(pl), pl.feet)
  let gap = 0, woke = false
  for (let t = 0; t < 25; t += DT) {
    wall += DT
    frame(p, farA, t < 3 ? by : { x: d.x + LITHIAN.stirM + 2 * d.size, y: d.y, z: d.z }, step)
    woke ||= e.state === 'wake'
    if (t > 2) gap = Math.max(gap, Math.hypot(d.x - e.x, d.z - e.z))
  }
  check(woke && d.prey === who.b, 'the peer by a sleeper wakes it, the host deciding, and the peer sees it wake')
  check(e.state === d.state && gap < 0.6, 'it wanders alike on both', `${d.state} / ${e.state}, ${gap.toFixed(2)} m at worst`)
  check(A.list.slice(1).every((o) => o.state === 'rest') && B.list.slice(1).every((o) => o.state === 'rest'), 'the rest sleep on on both')
}

// Chimeskinks: B startles one, feeds one, cuts one, catches one and lets one go; then A leaves and B carries on as host.
{
  const DUR = durations('lizard', SKINK_CLIPS)
  const world = { a: { lures: [], loose: [], feed: () => null }, b: { lures: [], loose: [], feed: () => null } }
  const p = pair((cave) => { const c = new Chimeskinks({ draw: false, cave }); c.durations = DUR; return c })
  const { A, B } = p
  const step = (c, pl) => c.update(DT, eyeOf(pl), pl.feet, c === A ? world.a : world.b)
  const run = (seconds, pa, pb) => { for (let t = 0; t < seconds; t += DT) frame(p, pa, pb, step) }
  const s = A.list[0], r = B.list[0]
  const near = { x: s.p[0] + s.face[0] * 1.5, y: s.p[1], z: s.p[2] + s.face[2] * 1.5 }
  const farA = { x: s.p[0] + 12, y: s.p[1] - 1, z: s.p[2] }
  run(0.3, farA, near)
  check(s.state === 'alert' && s.who === who.b && r.state === 'alert', 'the peer close startles it on both, the host deciding', `${s.state} / ${r.state}`)
  let gap = 0
  for (let t = 0; t < 4; t += DT) { frame(p, farA, near, step); gap = Math.max(gap, Math.hypot(s.p[0] - r.p[0], s.p[2] - r.p[2])) }
  check(gap < 0.6, 'it runs from the peer alike on both', `${gap.toFixed(2)} m at worst, ${s.state} / ${r.state}`)

  // A gem in B's hand: A sees it as a peer's lure, B feeds it, and it trusts B on both.
  const t0 = A.list[1], u0 = B.list[1]
  const eyeB = { x: t0.p[0] + 3, y: t0.p[1], z: t0.p[2] }
  const spot = { x: t0.p[0] + t0.face[0] * 0.25, y: t0.p[1] + OY + 0.1, z: t0.p[2] + t0.face[2] * 0.25 }
  let fed = 0
  world.b.lures = [{ kind: 'ruby', ...spot, by: null }]
  world.a.lures = [{ kind: 'ruby', ...spot, by: ids.b }]
  world.b.feed = () => { fed++; world.a.lures = []; world.b.lures = []; return { kind: 'ruby' } }
  run(1, { x: t0.p[0] + 30, y: t0.p[1], z: t0.p[2] }, eyeB)
  check(fed === 1, 'the peer hands it the gem', `${fed}`)
  run(DUR.eat + DUR.tailwag + 1, { x: t0.p[0] + 30, y: t0.p[1], z: t0.p[2] }, eyeB)
  check(t0.tame && t0.fed === 1 && t0.who === who.b && u0.tame && u0.fed === 1, 'the host counts the peer\'s feed: it trusts her on both', `host tame ${t0.tame} fed ${t0.fed}, peer tame ${u0.tame}`)
  check(t0.state === 'follow' && u0.state === 'follow', 'and follows her on both', `${t0.state} / ${u0.state}`)

  // B's sword on the one it ran from: its coat shatters on the host alone, and it is bare on both.
  const c0 = s, c1 = r
  B.hurt(c1.id)
  run(0.2, farA, { x: c1.p[0] + 2, y: c1.p[1], z: c1.p[2] })
  check(c0.bare && c1.bare && A.drainGems().length >= CHIMESKINK.spill[0] && B.drainGems().length === 0, 'the peer\'s cut sheds its gems once, from the host', `host bare ${c0.bare}`)

  // B catches the tame one and lets it go: gone from A, then back on A where B set it down.
  B.asset = { span: 1 }
  const k = u0, id = k.id
  // The host's live anchor for it, sent as B catches it, lands after the catch, everywhere: on the relay, which keeps one anchor a key, on B, and on a client that comes in later.
  const late = A._anchor(t0, p.t + DT)
  const rec = B.take({ s: k }, Infinity)
  const caught = []
  B.pending(caught)
  const relay = new Map()
  for (const a of [...caught, late]) relay.set(a[0], a)
  for (const a of caught) A.apply(a)
  B.apply(late)
  const C = new Chimeskinks({ draw: false, cave: new CaveHost() })
  for (const a of relay.values()) C.apply(a)
  C.setCave(room())
  run(0.1, farA, near)
  check(!A.list.some((q) => q.id === id), 'caught by the peer it is gone from the host')
  check(relay.size === 2 && !B.list.some((q) => q.id === id) && !C.list.some((q) => q.id === id), 'the host\'s live anchor landing after the catch, on the relay and on every client, does not bring it back', `${relay.size} kept, on B ${B.list.some((q) => q.id === id)}, on a later client ${C.list.some((q) => q.id === id)}`)
  B.release(rec, k.p[0], k.p[1] + OY + 1, k.p[2])
  const back = B.list[B.list.length - 1]
  run(0.1, farA, near)
  const there = A.list.find((q) => q.id === back.id)
  check(there !== undefined && Math.hypot(there.p[0] - back.p[0], there.p[2] - back.p[2]) < 0.6, 'let go by the peer it is on the host where she set it down', there === undefined ? 'missing' : `${Math.hypot(there.p[0] - back.p[0], there.p[2] - back.p[2]).toFixed(2)} m`)

  // A leaves: B decides, and sends.
  let sent = 0
  for (let t = 0; t < 2; t += DT) sent += frame(p, null, near, step).b.filter((a) => a[0].startsWith('ck:')).length
  check(B.host && sent > 0, 'with the host gone the peer decides and sends', `${sent} anchors`)
}

check(longest <= 256, 'every anchor fits the relay\'s 256 bytes', `${longest} at most`)

console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
