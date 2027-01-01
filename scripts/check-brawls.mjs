// Node-side gates for people hurt by an arrow or a sword (src/v2/render/brawls.js, design/57-archery.md "People"), on the shipped bones, two clients to a street.
//
//   node scripts/check-brawls.mjs
//
// What can go wrong without throwing: a villager who fights, a guard who does not, a blow landing from across the street, a chase that never ends or that two players see in different places, a body that yields standing up, one that never gets up, a child struck.
import * as THREE from 'three'
import { personRigs } from './lib/people-rigs.mjs'
import { cloneBones } from '../src/v2/render/puppet.js'
import { TOWNSFOLK, Townsfolk, VOICE } from '../src/v2/render/townsfolk.js'
import { FALL_S, RISE_S } from '../src/v2/render/arm-clips.js'
import { BRAWL as B, Brawls } from '../src/v2/render/brawls.js'
import { TRADES } from '../src/v2/layers/trades.js'
import { planBuilding } from '../src/buildings/plan.js'
import { navRoute, navSnap, rollTownInterior } from '../src/v2/rooms/town-interior.js'
import { creatureFrame, strikeCreature, woundCreature } from '../src/v2/arrow-targets.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}
const [asset] = await personRigs()
const names = []
asset.root.traverse((b) => { if (b.isBone) names.push(b.name) })
const index = (n) => names.indexOf(THREE.PropertyBinding.sanitizeNodeName(n))
const right = asset.arms.find((a) => a.side === -1)
const body = { asset, height: asset.height, durations: Object.fromEntries(asset.clips.map((c) => [c.name, c.duration])), gait: { walk: (1.2 * asset.height) / 1.7, run: (3.5 * asset.height) / 1.7 }, wrist: index(right.wrist), elbow: index(right.elbow) }
const trade = (name) => { const i = TRADES.bodies.indexOf(name); if (i < 0) throw new Error(`no ${name}`); return i }
const KID = TRADES.bodies.find((b) => VOICE[b] === 'child')

/** Players each with their own copy of a street of `folk` ([trade, x, z]), and what one tells brought to the rest. */
function street(folk, players, { wall = () => false } = {}) {
  const feet = new Map(players.map((id) => [id, { x: -4, y: 0, z: 0, dead: false }]))
  const s = { t: 1000, feet, clients: [] }
  const client = (id) => {
    const T = Object.create(Townsfolk.prototype)
    Object.assign(T, { bodies: TRADES.bodies.map(() => body), walk: { heightAt: () => 0, crossed: (x, z) => wall(x, z), obstacleAt: () => null }, dread: [], screamed: [], fed: new Map(), ate: [], outbox: [], offer: { lure: null, c: null, t: 0 }, inside: null, greets: 0, feet: { x: 100, y: 0, z: 100 }, now: s.t })
    T.shown = folk.map(([name, x, z], i) => {
      const copies = new Map(), root = cloneBones(asset.root, copies), bones = names.map((n) => [...copies.values()].find((b) => b.name === n))
      return { id: i, fedKey: `2:${i}`, grow: 1, body: trade(name), k: 1.7 / asset.height, size: 1.7, pace: 1.1, graph: null, x, z, y: 0, px: x, pz: z, py: 0, heading: 0, ph: 0, hop: 0, phop: 0, mount: null, saddle: null, greet: null, hidden: false, missing: false, lag: false, flee: null, storm: null, hand: null, job: null, stuck: 0, cool: Infinity, scream: 0, gcue: 0, state: 'stand', clip: 'idle', speed: 0, cue: 0, from: -1, away: 0, shove: { x: 0, z: 0, bx: 0, bz: 0, r: 0, ask: 0 }, push: null, detour: 0, side: 1,
        pose: { x, y: 0, z, heading: 0, clip: 'idle', speed: 0, hop: 0, cue: 0, from: -1, scale: 1 }, puppet: { baked: false, group: new THREE.Group(), skeleton: { bones }, root } }
    })
    const c = { id, T, blows: [], cries: [], sent: [], swords: 0 }
    const hands = { carriers: 0, byKind: new Map([['sword', {}]]), dressed: (slot) => ({ ...slot, size: 0.9, scale: [1, 1, 1] }), carry() { hands.carriers++; return { add: (rec) => ({ rec, q: new THREE.Quaternion() }), release() { hands.carriers-- } } } }
    c.hands = hands
    c.layer = new Brawls({
      folk: T, hands, place: () => 'out', walk: () => T.walk,
      sees: (a, b) => { for (let i = 0; i <= 50; i++) if (wall(a.x + (b.x - a.x) * i / 50, a.z + (b.z - a.z) * i / 50)) return false; return true },
      foeAt: (who, out) => { const f = feet.get(who ?? id); if (f === undefined || f.dead) return false; Object.assign(out, { x: f.x, y: f.y, z: f.z }); return true },
      strike: (at) => c.blows.push({ t: s.t, d: Math.hypot(at.x - feet.get(id).x, at.z - feet.get(id).z) }),
    })
    s.clients.push(c)
    return c
  }
  s.join = client
  s.last = new Map()
  s.run = (sec, each = () => {}) => {
    for (let i = 0, n = Math.round(sec * 60); i < n; i++) {
      s.t += 1 / 60
      for (const c of s.clients) {
        c.T.now = s.t
        c.layer.update(s.t, 1 / 60)
        for (const p of c.T.shown) c.T._pose(p, 1, { x: 100, z: 100 }, s.t, 1 / 60)
        c.layer.voices(c.cries)
        c.layer.pending(c.sent)
      }
      s.deliver()
      each()
    }
  }
  // As the relay does: each to everyone else, `by` stamped, a little late.
  s.queue = []
  s.deliver = () => {
    for (const c of s.clients) {
      for (const a of c.sent.splice(0)) {
        if (a.length > 24 || JSON.stringify(a).length >= 256 || !/^[a-z0-9:,-]+$/.test(a[0])) throw new Error(`anchor the relay would refuse: ${JSON.stringify(a)}`)
        const told = JSON.parse(JSON.stringify(a))
        told[8] = c.id
        s.last.set(told[0], told)
        s.queue.push({ at: s.t + 0.1, from: c, a: told })
      }
    }
    while (s.queue.length > 0 && s.queue[0].at <= s.t) { const { from, a } = s.queue.shift(); for (const c of s.clients) if (c !== from) c.layer.apply(a, s.t) }
  }
  for (const id of players) client(id)
  s.run(0.05)
  return s
}
const cried = (c, id) => c.cries.filter((v) => v.sound === id).length

{
  console.log('one who does not fight')
  const s = street([['farmer', 0, 0]], ['a', 'b']), [a, b] = s.clients
  a.layer.hit('2:0')
  s.run(1.5)
  const [pa, pb] = [a, b].map((c) => c.T.shown[0].pose)
  check(pa.clip === 'run' && pb.clip === 'run' && pa.x > 2 && Math.hypot(pa.x - pb.x, pa.z - pb.z) < 0.7, 'a farmer runs from whoever shot them, on both clients', `${pa.x.toFixed(1)} and ${pb.x.toFixed(1)} m`)
  check(a.T.screamed.length === 1 && b.T.screamed.length === 1, 'and screams once on each')
  check(a.hands.carriers === 0, 'and draws no sword')
  a.layer.hit('2:0'); s.run(1)
  a.layer.hit('2:0'); s.run(FALL_S + 0.3)
  check([a, b].every((c) => c.T.shown[0].pose.clip === 'fallen'), 'hurt three times they are down, on both')
  check([a, b].every((c) => cried(c, 'yieldMan') + cried(c, 'yieldWoman') === 1), 'and yield')
  s.run(20)
  check([a, b].every((c) => cried(c, 'mercyMan') + cried(c, 'mercyWoman') === 2), 'and beg for mercy now and then')
  const lies = Math.hypot(pa.x - pb.x, pa.z - pb.z)
  check(lies < 0.01, 'lying in one place for both', `${lies.toFixed(3)} m`)
  const c = s.join('c')
  for (const m of s.last.values()) c.layer.apply(m, s.t)
  s.run(0.1)
  check(c.T.shown[0].pose.clip === 'fallen' && Math.hypot(c.T.shown[0].pose.x - pa.x, c.T.shown[0].pose.z - pa.z) < 0.01 && cried(c, 'yieldMan') === 0, 'one who joins now finds them lying there')
  const clips = new Set()
  s.run(B.downS + RISE_S, () => clips.add(pa.clip))
  check(clips.has('rise') && a.layer.live.size === 0 && !a.T.shown[0].brawl, 'they get up in the end')
  s.run(15)
  check(Math.hypot(pa.x, pa.z) < 0.1, 'and are back at what they were at')
}
{
  console.log('one who does')
  const s = street([['guard', 0, 0]], ['a', 'b']), [a, b] = s.clients, her = s.feet.get('a')
  s.feet.get('b').x = -40
  her.x = -8
  a.layer.hit('2:0')
  s.run(0.5)
  check([a, b].every((c) => c.hands.carriers === 1 && c.T.shown[0].pose.clip === 'threaten' && cried(c, 'fightYellMan') === 1), 'a guard draws and yells before coming, on both')
  s.run(0.8)
  check([a, b].every((c) => c.T.shown[0].pose.clip === 'charge'), 'then charges')
  let gap = 0
  s.run(8, () => { gap = Math.max(gap, Math.hypot(a.T.shown[0].pose.x - b.T.shown[0].pose.x, a.T.shown[0].pose.z - b.T.shown[0].pose.z)) })
  check(gap < 0.6, 'in the same place for both', `${gap.toFixed(2)} m apart at most`)
  check(a.blows.length >= 2 && a.blows.length <= 5 && b.blows.length === 0, 'and strikes her who did it, and only on her own client', `${a.blows.length} blows in 8 s`)
  check(a.blows.every((h) => h.d <= B.hit + 0.05), 'from beside her')
  const was = a.blows.length
  her.x = -8; her.z = 100
  s.run(3)
  check([a, b].every((c) => c.hands.carriers === 0 && !c.T.shown[0].brawl), 'they give up once she is far off, sword away')
  s.run(12)
  check(Math.hypot(a.T.shown[0].pose.x, a.T.shown[0].pose.z) < 0.1 && a.blows.length === was, 'and go back')
}
{
  const s = street([['guard', 0, 0]], ['a']), [a] = s.clients
  s.feet.get('a').x = -10
  a.layer.cut([{ x: 0.1, y: 1, z: 0 }])
  check(a.layer.live.size === 0, 'a sword starts no fight')
  a.layer.hit('2:0')
  s.run(1)
  for (let i = 0; i < 2; i++) { const p = a.T.shown[0].pose, blade = [{ x: p.x, y: 1, z: p.z }]; a.layer.cut(blade); a.layer.cut(blade); s.run(1.2) }
  s.run(FALL_S)
  check(a.T.shown[0].pose.clip === 'fallen' && a.hands.carriers === 0, 'but beats one down that an arrow began, a cut a second at most')
}
{
  const s = street([['guard', 0, 0]], ['a']), [a] = s.clients
  a.layer.hit('2:0')
  s.run(3)
  s.feet.get('a').dead = true
  s.run(0.1)
  check(!a.T.shown[0].brawl, 'they leave her be once she is dead')
}
{
  console.log('others about')
  const s = street([['guard', 0, 0], ['guard', 0, 15], ['guard', 0, 25], ['guard', 14, 0], ['farmer', 0, 3]], ['a'], { wall: (x) => x > 6 && x < 6.5 }), [a] = s.clients
  a.layer.hit('2:0')
  s.run(1.6)
  check(['2:0', '2:1'].every((k) => ['charge', 'strike'].includes(a.layer.live.get(k)?.mode)), 'a guard who saw it comes too')
  check(a.layer.live.size === 2, 'not one too far off, one behind a wall, or a farmer', [...a.layer.live.keys()].join())
}
{
  const s = street([['guard', 0, 0]], ['a'], { wall: (x, z) => x > -5 && x < -4.5 && Math.abs(z) < 60 }), [a] = s.clients
  s.feet.get('a').x = -10
  a.layer.hit('2:0')
  s.run(B.stuckS + 6)
  check(!a.T.shown[0].brawl && a.T.shown[0].pose.x > -4.6, 'a guard who cannot get to her gives up, on their own side of the wall')
}
{
  console.log('in a house')
  let fights = 0, upstairs = 0, never = 0, off = 0, slowest = 0
  for (let n = 0; n < 24; n++) {
    const room = rollTownInterior({ seed: 4242, index: n, plan: planBuilding({ seed: n * 7919, kind: ['cottage', 'longhouse', 'inn'][n % 3] }), wealth: (n % 7) / 6 })
    const { reach, nx, X0, Z0, cell, floors } = room.nav, g = { x: 100, y: 50, z: -30 }
    const cells = reach.map((w) => [...w.keys()].filter((c) => w[c]).map((c) => ({ x: X0 + ((c % nx) + 0.5) * cell, z: Z0 + (Math.floor(c / nx) + 0.5) * cell })))
    for (let k = 0; k < 4; k++) {
      const up = k % 2 === 1 && cells.length > 1 ? 1 : 0, from = cells[0][(k * 977) % cells[0].length], to = cells[up][(k * 613 + 301) % cells[up].length]
      const foe = { x: g.x + to.x, y: g.y + floors[up], z: g.z + to.z }, blows = []
      const c = { fedKey: '2:1', kind: TOWNSFOLK.bodies.indexOf('guard'), b: body, size: 1.7, grow: 1, heading: 0, state: 'act', puppet: null, pose: { x: g.x + from.x, y: g.y + (k > 1 ? 0.22 : 0), z: g.z + from.z, heading: 0 } }
      const layer = new Brawls({
        folk: { inside: { all: [c], room, group: { position: g } }, struck() {} }, hands: { carriers: 99 }, place: () => 'house', walk: () => { throw new Error('the open-air walk, in a house') },
        sees: () => true, foeAt: (who, out) => Object.assign(out, foe), strike: () => blows.push(t),
      })
      let t = 1000
      layer.update(t, 0)
      layer.hit('2:1')
      while (t < 1025 && blows.length === 0 && (layer.live.get('2:1')?.mode ?? 'calm') !== 'calm') {
        t += 1 / 60
        layer.update(t, 1 / 60)
        if (c.brawl) Object.assign(c.pose, { x: c.brawl.x, y: c.brawl.y, z: c.brawl.z })
        const x = c.pose.x - g.x, z = c.pose.z - g.z, y = c.pose.y - g.y, level = floors.findIndex((f) => Math.abs(f - y) < 0.01)
        if (level >= 0) off = Math.max(off, Math.hypot(...['x', 'z'].map((a, j) => navSnap(room, level, x, z)[a] - [x, z][j])))
      }
      fights++
      upstairs += up
      if (blows.length === 0) never++
      else slowest = Math.max(slowest, t - 1000)
    }
    if (room.stair) for (const s of room.stair.steps) for (const level of [0, 1]) if (navRoute(room, { x: s.x, z: s.z, level }, { ...cells[0][0], level: 0 }) === null) never++
  }
  check(fights > 0 && upstairs > 5 && never === 0, 'a guard gets round the furniture and up the stair to her, up from a chair or not', `${fights} fights, ${upstairs} upstairs, ${never} never reached, the slowest ${slowest.toFixed(1)} s`)
  check(off < 0.3, 'over clear floor', `${off.toFixed(2)} m at most from the middle of a clear cell`)
}
{
  console.log('arrows in people')
  const s = street([['guard', 0, 0], [KID, 0, 5]], ['a']), [a] = s.clients, layers = { people: a.layer }, v = (x, y, z) => new THREE.Vector3(x, y, z)
  const hit = strikeCreature(v(-3, 1.2, 0), v(1, 1.2, 0), 1, layers)
  check(hit?.target === 'h:2:0', 'an arrow finds the guard')
  check(strikeCreature(v(-3, 0.8, 5), v(1, 0.8, 5), 1, layers) === null, 'and flies by a child')
  a.layer.spook(v(-3, 0.8, 5), v(1, 0.8, 5))
  s.run(0.5)
  check(a.T.shown[1].pose.clip === 'run' && a.T.screamed.length === 1, 'who screams and runs')
  woundCreature(hit.target, 0.1, true, s.t, layers)
  check(!a.layer.live.has('2:0'), 'one barely drawn hurts nobody')
  for (let i = 0; i < 3; i++) woundCreature(hit.target, 1, true, s.t, layers)
  const m = new THREE.Matrix4(), tip = v(0.1, 1.2, 0)
  s.run(0.01)
  creatureFrame(hit.target, layers, m)
  const at0 = tip.clone().applyMatrix4(m)
  s.run(FALL_S + 1)
  creatureFrame(hit.target, layers, m)
  const at1 = tip.clone().applyMatrix4(m), p = a.T.shown[0].pose
  check(at0.y > 1 && at1.y > 0 && at1.y < 0.45, 'the one in their chest goes down with them', `${at0.y.toFixed(2)} to ${at1.y.toFixed(2)} m up`)
  const root = a.T.shown[0].puppet.root, mixer = new THREE.AnimationMixer(root)
  mixer.clipAction(asset.clips.find((c) => c.name === 'fallen')).play(); mixer.setTime(0.5); root.updateMatrixWorld(true)
  const chest = v(0, 0, 0).setFromMatrixPosition(root.getObjectByName('Chest').matrixWorld).multiplyScalar(1.7 / asset.height).applyAxisAngle(v(0, 1, 0), p.heading).add(v(p.x, p.y, p.z))
  check(chest.distanceTo(at1) < 0.4, 'and stays by their chest', `${chest.distanceTo(at1).toFixed(2)} m from the bone`)
}
console.log(failures === 0 ? 'brawls: all ok' : `brawls: ${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
