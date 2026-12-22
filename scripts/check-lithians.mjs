// The Lithians (render/lithians.js): about ten to a cave, asleep about its rooms at 3-10 m, each on dry floor with ways wide enough for it; one wakes only when she comes within a couple of metres, turns to her, growls and wanders within its leash; awake, it roars at and strikes down a woken bone drake in view, and an ore or gem held out draws it eagerly to her, to be fed from her hand held at its snout and then to glow its colour and follow, host and peer alike; a cave keeps its wakers, awake or asleep where they lay, across her leaving and coming back; left alone LITHIAN.sleepS one lies down again.
//
//   node scripts/check-lithians.mjs
//
// The sim runs alone, its clip lengths read from the clip specs; of the drawing only the shipped skin's head is checked, held off the floor through every clip it stands in.

import fs from 'node:fs'
import THREE from '../src/three-instance.js'
import { planCave } from '../src/v2/caves/build.js'
import { MOUTH_CLEAR_M, buildNet, pastMouths } from '../src/v2/caves/route.js'
import { keyHash, swing } from '../src/sim/score.js'
import { CaveHost } from '../src/v2/cave-host.js'
import { CLIPS, LITHIAN, Lithians, MAX_DRAWN, STANDING, checkGait, lithianHomes } from '../src/v2/render/lithians.js'
import { shapeAt } from '../src/v2/walk.js'
import { restVertices } from './lib/creature-rest.mjs'
import { dryWays, wet } from '../src/v2/render/stalkers.js'
import { bodyGlow, glowOf, glowSlots } from '../src/v2/render/body-glow.js'
import { GEMS } from '../src/v2/caves/veins.js'
import { readAccessor, readGlb } from '../tools/creatures/apply-rig-edit.mjs'

let failures = 0
function check(ok, title, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? ' ok  ' : ' FAIL'} ${title}${detail ? `   ${detail}` : ''}`)
}

const OY = -2000
const SYSTEMS = [
  { seed: 11, entries: [{ x: 0, z: 0, dx: 1, dz: 0 }] },
  { seed: 12, entries: [{ x: 0, z: 0, dx: 0, dz: 1 }, { x: 90, z: 140, dx: -0.6, dz: -0.8 }] },
  { seed: 13, entries: [{ x: -60, z: 0, dx: 1, dz: 0 }, { x: 60, z: 10, dx: -1, dz: 0 }, { x: 0, z: 120, dx: 0, dz: -1 }] },
  { seed: 14, entries: [{ x: 0, z: 0, dx: -1, dz: 0 }] },
]
const DT = 1 / 20
// A keyed clip's length is its last key's time, as anim/pose.mjs bakes it.
const spec = (c) => JSON.parse(fs.readFileSync(new URL(`../tools/creatures/anim/clips/lithian/${c}.json`, import.meta.url), 'utf8'))
const DURATIONS = Object.fromEntries(CLIPS.map((c) => { const s = spec(c); return [c, s.duration ?? s.keys[s.keys.length - 1].t] }))

const plans = SYSTEMS.map((s) => planCave(s))
// Its baked light a ramp along x, so each body's sample is its own.
const litAt = (x) => 0.01 * (((Math.floor(x) % 50) + 50) % 50)
const room = (plan) => ({ plan, oy: OY, group: new THREE.Group(), lightAt: (x, y, z, out) => out.fill(litAt(x)) })

// Placement.
let total = 0, smallest = Infinity, largest = 0
for (const plan of plans) {
  const net = buildNet(plan.graph), ways = dryWays(plan, net)
  const homes = lithianHomes(plan, net, ways)
  const again = lithianHomes(plan, net, ways)
  check(JSON.stringify(homes.map((h) => [h.x, h.z, h.size, h.rest])) === JSON.stringify(again.map((h) => [h.x, h.z, h.size, h.rest])), `seed ${plan.seed}: the same Lithians every time`)
  check(homes.length >= LITHIAN.perCave[0] && homes.length <= LITHIAN.perCave[1], `seed ${plan.seed}: ${LITHIAN.perCave.join('-')} of them`, `${homes.length}`)
  total += homes.length
  const rooms = new Set(homes.map((h) => plan.graph.nodes.reduce((b, n) => (Math.hypot(n.x - h.x, n.z - h.z) < Math.hypot(b.x - h.x, b.z - h.z) ? n : b)).i))
  check(rooms.size >= 0.6 * homes.length, `seed ${plan.seed}: spread over the rooms, not heaped in one`, `${rooms.size} rooms for ${homes.length}`)
  check(homes.every((h) => h.size >= LITHIAN.sizeM[0] && h.size <= LITHIAN.sizeM[1]), `seed ${plan.seed}: each ${LITHIAN.sizeM.join('-')} m long`, homes.map((h) => h.size.toFixed(1)).join(' '))
  check(homes.every((h) => !wet(plan, h.x, h.y, h.z)), `seed ${plan.seed}: each asleep on dry floor`)
  check(homes.every((h) => pastMouths(plan, net, h.x, h.y, h.z)), `seed ${plan.seed}: each ${MOUTH_CLEAR_M} m or more in from the mouths, walking`)
  check(homes.every((h) => h.leash.size >= 3 && h.leash.has(h.at) && [...h.leash].every((v) => ways[v].length > 0)), `seed ${plan.seed}: each has a leash of dry ways to wander, its own start among them`)
  for (const h of homes) { smallest = Math.min(smallest, h.size); largest = Math.max(largest, h.size) }
}
check(Math.abs(total / plans.length - 10) <= 2, 'about ten to a cave', `${(total / plans.length).toFixed(1)}`)
check(smallest < 4 && largest > 7.5, 'of different sizes, from little to huge', `${smallest.toFixed(1)}-${largest.toFixed(1)} m`)

// Sleeping, waking, wandering. Her eye 1.6 m over the floor, her feet on it.
let wallS = 1000
const lith = new Lithians({ draw: false, wall: () => wallS })
lith.durations = DURATIONS
const plan = plans[0]
lith.setCave(room(plan))
const step = (seconds, at) => {
  for (let t = 0; t < seconds; t += DT) {
    wallS += DT
    lith.simulate(DT, { x: at.x, y: at.y + 1.6 + OY, z: at.z }, at.y + OY)
  }
}
const far = { x: 1e4, y: 0, z: 1e4 }
const homes = lith.list.map((d) => ({ x: d.x, y: d.y, z: d.z }))
step(30, far)
check(lith.list.every((d, i) => d.state === 'rest' && d.x === homes[i].x && d.z === homes[i].z), 'with her away every one lies still where it was laid')
const d = lith.list[0], others = lith.list.slice(1)
const out = (dist) => ({ x: d.x + dist, y: d.y, z: d.z })
step(5, out(LITHIAN.wakeM + 0.3 * d.size + 1.5))
check(d.state === 'rest', 'her a step beyond its wake distance does not stir it', `${d.state}`)
const her = out(LITHIAN.wakeM + 0.3 * d.size - 0.5)
const facing0 = Math.abs(swing(d.h, Math.atan2(-(her.z - d.z), her.x - d.x)))
lith.said.length = 0
step(0.2, her)
check(d.state === 'wake' && others.every((o) => o.state === 'rest'), 'her within a couple of metres of its hide wakes it, and it alone', `${d.state}`)
step(DURATIONS[`wake-${d.rest}`] + 0.1, her)
const facing1 = Math.abs(swing(d.h, Math.atan2(-(her.z - d.z), her.x - d.x)))
check(d.state === 'look' && (facing1 < 0.3 || facing1 < facing0 - 1.2), 'it heaves up and comes round to her, then looks', `${facing0.toFixed(2)} -> ${facing1.toFixed(2)} rad off her`)
const said = lith.said.map((v) => v.sound)
check(['rockslide2', 'rockslide1', 'lithianGrowl'].every((s) => said.includes(s)) && lith.said.every((v) => v.rule === 'lithianGrowl'), 'its wake grinds, heaves and growls', said.join(' '))
step(DURATIONS.look + DURATIONS.growl + 1.2, her)
check(d.state === 'wander' && d.clip === 'stomp' && Math.abs(d.speed - LITHIAN.stompPerM * d.size) < 1e-9, 'it growls at her, then stomps off at its own pace', `${d.state} ${d.clip} ${d.speed.toFixed(2)} m/s`)
const leashed = new Set(d.leash)
let left = false, moved = 0, px = d.x, pz = d.z
for (let i = 0; i < 300; i++) {
  step(1, { x: d.x + 4, y: d.y, z: d.z })
  moved += Math.hypot(d.x - px, d.z - pz); px = d.x; pz = d.z
  if (!leashed.has(d.way) || !leashed.has(d.to)) left = true
}
check(moved > 0.3 * 300 * d.speed && !left, 'it wanders, and only the ways its leash holds', `${moved.toFixed(0)} m in 300 s`)
check(d.state !== 'rest' && d.state !== 'settle', 'with her about it stays up')

// Kept across a visit: she leaves, the cave is laid again, and the waker is up where it was.
const was = { x: d.x, z: d.z }
step(0.5, far)
const gone = lith._at(d, { x: 0, y: 0, z: 0, h: 0 })
lith.setCave(null)
check(lith.list.length === 0 && lith.woken.get(plan.seed).size === 1, 'out of the cave only its one waker is kept')
lith.setCave(room(plan))
const back = lith.list[0]
check(Math.hypot(back.x - gone.x, back.z - gone.z) < 1e-6 && back.state === 'wander', 'back in the cave the waker is up where she left it', `${Math.hypot(back.x - was.x, back.z - was.z).toFixed(2)} m from where she last saw it`)
check(lith.list.slice(1).every((o, i) => o.state === 'rest' && o.x === homes[i + 1].x && o.z === homes[i + 1].z), 'and every other one still asleep where it was laid')

// Left alone sleepS (wall clock, out of the cave too): asleep again where it stood.
lith.setCave(null)
wallS += LITHIAN.sleepS + 1
lith.setCave(room(plan))
const slept = lith.list[0]
check(slept.state === 'rest' && Math.hypot(slept.x - gone.x, slept.z - gone.z) < 1e-6, `left alone ${LITHIAN.sleepS / 60} min it is a boulder again, where it last stood`, `${slept.state}`)
step(0.2, { x: slept.x + LITHIAN.wakeM, y: slept.y, z: slept.z })
check(slept.state === 'wake', 'and it wakes again for her')
// And within the cave: her off past stirM but within awakeM, it lies down once the time is up.
step(DURATIONS[`wake-${slept.rest}`] + DURATIONS.look + DURATIONS.growl + 2, { x: slept.x + LITHIAN.wakeM, y: slept.y, z: slept.z })
const aside = { x: slept.x + LITHIAN.stirM + slept.size + 5, y: slept.y, z: slept.z }
step(5, aside)
check(slept.state !== 'rest' && slept.state !== 'settle', 'stepping a little away does not send it to sleep')
wallS += LITHIAN.sleepS
step(2, { x: slept.x + LITHIAN.stirM + slept.size + 5, y: slept.y, z: slept.z })
check(slept.state === 'settle', 'with her kept away the time out, it lies down', `${slept.state}`)
step(DURATIONS[`settle-${slept.rest}`] + 0.5, { x: slept.x + LITHIAN.stirM + slept.size + 5, y: slept.y, z: slept.z })
check(slept.state === 'rest' && slept.clip === `rest-${slept.rest}`, 'into its own rest pose')

// A woken bone drake, and an ore or gem held out: a host and a peer, the peer landing the host's anchors and the host the peer's gifts. Player A is the host, B the peer.
{
  const A = keyHash('a'), B = keyHash('b')
  const host = new Lithians({ draw: false, wall: () => wallS, cave: new CaveHost() })
  const peer = new Lithians({ draw: false, wall: () => wallS, cave: new CaveHost() })
  for (const l of [host, peer]) { l.durations = DURATIONS; l.setCave(room(plan)) }
  let clockS = 0
  const duo = (seconds, at, opts = {}) => {
    const p = { x: at.x, y: at.y + 1.6 + OY, z: at.z, feet: at.y + OY }, players = [{ ...p, who: A }, { ...p, who: B }]
    for (let t = 0; t < seconds; t += DT) {
      wallS += DT
      clockS += DT
      host.cave.set(A, true, players, clockS)
      peer.cave.set(B, false, players, clockS)
      host.update(DT, p, p.feet, opts.host ?? opts)
      peer.update(DT, p, p.feet, opts.peer ?? opts)
      const sent = []
      host.pending(sent)
      for (const a of sent) peer.apply(a)
      sent.length = 0
      peer.pending(sent)
      for (const a of sent) host.apply(a)
    }
  }
  const h = host.list[0], q = peer.list[0]
  duo(0.2, { x: h.x + LITHIAN.wakeM, y: h.y, z: h.z })
  duo(DURATIONS[`wake-${h.rest}`] + DURATIONS.look + DURATIONS.growl + 1.5, { x: h.x + LITHIAN.wakeM, y: h.y, z: h.z })
  check(h.state === 'wander', 'a host and a peer: it wakes and wanders', h.state)
  // A spot of its leash it sees 6-16 m off, for the drake or the stone.
  const spot = (lo, hi) => {
    for (const v of h.leash) {
      const x = host.net.x[v], y = host.net.y[v], z = host.net.z[v], dist = Math.hypot(x - h.x, z - h.z)
      if (dist >= lo && dist <= hi && host._clear(h, x, y + 1, z)) return { x, y, z }
    }
    throw new Error(`no spot of its leash in view ${lo}-${hi} m off`)
  }
  const drakeAt = (at) => [{ key: 'bd:ctest-0', x: at.x, y: at.y + OY, z: at.z, size: 3, home: { i: 0 } }]
  const herAt = { x: h.x, y: h.y, z: h.z + 0.5 * h.size + 4 }
  duo(3, herAt, { foes: drakeAt({ x: h.x + LITHIAN.rageM + 2, y: h.y, z: h.z }) })
  check(h.state !== 'rage' && h.state !== 'charge', `a woken drake past ${LITHIAN.rageM} m it leaves be`, h.state)
  const at = spot(6, 16)
  host.said.length = 0
  duo(1.1, herAt, { foes: drakeAt(at) })
  check(h.state === 'rage' && h.foe === 0 && q.state === 'rage' && q.foe === 0, 'one in view within range it rages at, the peer too', `${h.state} ${h.foe} / ${q.state} ${q.foe}`)
  duo(DURATIONS.growl, herAt, { foes: drakeAt(at) })
  const roar = host.said.find((v) => v.sound === 'roar')
  check(roar !== undefined && roar.rule === 'lithianRoar' && roar.rate < 0.7 && host.said.some((v) => v.sound === 'lithianGrowl'), 'it grumbles and roars, the dragon roar played low', host.said.map((v) => `${v.sound}@${v.rate}`).join(' '))
  check(h.state === 'charge' && Math.abs(h.speed - LITHIAN.chargeK * h.mps) < 1e-9, 'then charges it, faster than it wanders', `${h.state} ${h.speed.toFixed(2)} m/s`)
  let blows = [], peerBlows = 0
  for (let i = 0; i < 300 && blows.length === 0; i++) {
    duo(0.1, herAt, { foes: drakeAt(at) })
    blows = blows.concat(host.blows)
    peerBlows += peer.blows.length
    host.blows.length = 0
  }
  check(peerBlows === 0, 'a peer strikes no blow of its own', `${peerBlows}`)
  check(blows.length === 1 && blows[0].key === 'bd:ctest-0' && Number.isFinite(blows[0].aim) && Math.hypot(at.x - h.x, at.z - h.z) < 0.5 * h.size + 3, 'reaching it, it strikes it once', `${blows.length} blows, ${Math.hypot(at.x - h.x, at.z - h.z).toFixed(1)} m off`)
  duo(DURATIONS.growl, herAt, { foes: drakeAt(at) })
  check((h.state === 'return' || h.state === 'wander' || h.state === 'pause') && h.foe === -1, 'then goes back to its wandering', h.state)
  duo(10, herAt, { foes: drakeAt(at) })
  check(h.state !== 'rage' && h.state !== 'charge' && host.blows.length === 0, `the drake it struck it spares ${LITHIAN.spareS} s`, h.state)

  const stoneAt = (kind, s, by) => [{ kind, by, x: s.x, y: s.y + 1.1 + OY, z: s.z }]
  const hand = spot(6, 14), stand = { x: hand.x, y: hand.y, z: hand.z }
  const walk = spot(4, 30)
  duo(3, stand, { lures: stoneAt('flint', hand, null) })
  check(h.state !== 'lure', 'flint in her hand does not draw it', h.state)
  host.said.length = 0
  let fed = 0
  const feed = (l) => { fed++; return { kind: l.kind, count: 1 } }
  duo(1.1, stand, { host: { lures: stoneAt('ruby', hand, null) }, peer: { lures: stoneAt('ruby', hand, 'a') } })
  check(h.state === 'lure' && h.prey === A && q.state === 'lure' && q.prey === A, 'a ruby in her hand within range draws it to her, the peer too', `${h.state} ${h.prey === A} / ${q.state}`)
  check(Math.abs(h.speed - h.mps) < 1e-9, 'eager, at its full stride', `${h.speed.toFixed(2)} m/s`)
  // The stone held behind her, out of its reach: it comes until its snout is snoutM from her.
  const away = Math.atan2(hand.z - h.z, hand.x - h.x)
  const chest = (kind, by) => stoneAt(kind, { x: hand.x + Math.cos(away), y: hand.y, z: hand.z + Math.sin(away) }, by)
  for (let i = 0; i < 300 && !(h.speed === 0 && i > 5); i++) duo(0.1, stand, { host: { lures: chest('ruby', null), feed }, peer: { lures: chest('ruby', 'a') } })
  const purrs = host.said.filter((v) => v.sound === 'lithianGrowl')
  check(purrs.length > 0 && purrs.every((v) => v.rate >= LITHIAN.purr[0] && v.rate <= LITHIAN.purr[1]), `growling contentedly, at ${LITHIAN.purr.join('-')}x`, purrs.map((v) => v.rate.toFixed(2)).join(' '))
  const snout = (d) => ({ x: d.x + Math.cos(d.h) * 0.42 * d.size, y: d.y + 0.2 * d.size - 1.1, z: d.z - Math.sin(d.h) * 0.42 * d.size })
  const gap = Math.hypot(snout(h).x - stand.x, snout(h).z - stand.z)
  check(fed === 0 && h.state === 'lure' && Math.abs(gap - LITHIAN.snoutM) < 0.25, `it stops with its snout ${LITHIAN.snoutM} m from her`, `${gap.toFixed(2)} m, ${fed} fed`)
  host.said.length = 0
  let held = 0
  while (fed === 0 && held < 4) {
    duo(0.1, stand, { host: { lures: stoneAt('ruby', snout(h), null), feed }, peer: { lures: stoneAt('ruby', snout(q), 'a') } })
    held += 0.1
  }
  check(fed === 1 && Math.abs(held - LITHIAN.feedS) < 0.2 && h.state === 'eat' && h.clip === 'eat', `the ruby held at its snout ${LITHIAN.feedS} s, it takes it and eats it`, `${fed} fed after ${held.toFixed(1)} s, ${h.state} ${h.clip}`)
  host.said.length = 0
  duo(DURATIONS.eat + 0.2, stand)
  const happy = host.said.filter((v) => v.sound === 'lithianGrowl')
  check(happy.length >= 2 && happy.every((v) => v.rate > 1.2), 'eating, it rumbles happily', happy.map((v) => v.rate).join(' '))
  check(h.state === 'tame' && h.tamed && h.prey === A && q.state === 'tame' && q.tamed, 'then follows her, on the peer too', `${h.state} / ${q.state}`)
  const ruby = GEMS.indexOf('ruby'), sapphire = GEMS.indexOf('sapphire')
  check(h.stone === ruby && h.stones === 1 && q.stone === ruby && q.stones === 1, 'it glows the ruby\'s colour, on the peer too', `${h.stone}x${h.stones} / ${q.stone}x${q.stones}`)
  fed = 0
  for (let i = 0; i < 300 && fed === 0; i++) duo(0.1, stand, { host: { lures: stoneAt('sapphire', snout(h), null), feed }, peer: { lures: stoneAt('sapphire', snout(q), 'a') } })
  duo(DURATIONS.eat + 0.2, stand)
  const g1 = glowOf(ruby, 1, new THREE.Color()), g2 = glowOf(sapphire, 2, new THREE.Color())
  check(fed === 1 && h.stone === sapphire && h.stones === 2 && q.stone === sapphire && q.stones === 2 && g2.b > g2.r && Math.max(g2.r, g2.g, g2.b) > Math.max(g1.r, g1.g, g1.b), 'a sapphire after it turns its glow blue and brighter, on the peer too', `${h.stone}x${h.stones} / ${q.stone}x${q.stones}`)
  let near = Infinity
  for (let i = 0; i < 40; i++) { duo(1, walk); near = Math.hypot(walk.x - h.x, walk.z - h.z) }
  check(near <= LITHIAN.followM + 0.5 * h.size + 1, 'where she walks off to, it comes after her', `${near.toFixed(1)} m off`)

  // A peer's own: the peer feeds it from its hand, and the host is told.
  const p2 = host.list.find((o) => o !== h && o.state === 'rest')
  const p2q = peer.list[p2.id]
  duo(0.2, { x: p2.x + LITHIAN.wakeM, y: p2.y, z: p2.z })
  duo(DURATIONS[`wake-${p2.rest}`] + DURATIONS.look + DURATIONS.growl + 1.5, { x: p2.x + LITHIAN.wakeM, y: p2.y, z: p2.z })
  const by = { x: p2.x + 0.5 * p2.size + 3, y: p2.y, z: p2.z }
  let peerFed = 0
  for (let i = 0; i < 400 && p2.state !== 'eat'; i++) duo(0.1, by, { host: { lures: stoneAt('lodestone', snout(p2q), 'b') }, peer: { lures: stoneAt('lodestone', snout(p2q), null), feed: (l) => { peerFed++; return { kind: l.kind, count: 1 } } } })
  check(peerFed === 1 && p2.state === 'eat' && p2.prey === B && p2q.prey === B && p2.stones === 0 && p2q.stones === 0, 'lodestone from a peer\'s hand: the peer feeds it, and the host has it eat and follow them, unlit, as ore lights nothing', `${peerFed} fed, host ${p2.state} ${p2.stone}x${p2.stones}`)
}

// The glow's shader: each body's glow picked by the slot nearest its instance, added to the emissive light; a shader without the hooks throws.
{
  const m = new THREE.MeshLambertMaterial(), slots = glowSlots(3)
  m.onBeforeCompile = () => {}
  bodyGlow(m, slots)
  const sh = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <emissivemap_fragment>' }
  m.onBeforeCompile(sh, null)
  check(sh.uniforms.uGlow === slots.glow && sh.vertexShader.includes('uGlowAt[3]') && sh.vertexShader.includes('instanceMatrix') && sh.fragmentShader.includes('totalEmissiveRadiance += vGlow'), 'the glow rides the emissive light, its slot picked by nearest instance')
  let threw = false
  try { m.onBeforeCompile({ uniforms: {}, vertexShader: '#include <common>', fragmentShader: '' }, null) } catch { threw = true }
  check(threw, 'a shader without its hooks throws')
}

// Bodies: the nearest MAX_DRAWN drawn, each told to the ear as it stomps; one far off is not. Asleep it wears its room's stone, waking its own skin comes through, up its own material alone.
{
  const played = []
  const puppet = (_, i) => ({ baked: true, mats: lith.puppetMats[i], group: new THREE.Group(), mixer: { timeScale: 1 }, tint: new THREE.Color(), farTint: new THREE.Color(1, 1, 1), to: -1, show(to) { this.to = to }, step() {}, get done() { return this.to === -1 }, play(clip) { played.push(clip) }, release() {} })
  lith.asset = { span: 1.317 }
  lith.freePuppets = Array.from({ length: MAX_DRAWN }, puppet)
  for (const [i, p] of lith.freePuppets.entries()) lith.ownMats.set(p, lith.puppetMats[i])
  const one = lith.list[0]
  lith.list = Array.from({ length: MAX_DRAWN + 1 }, (_, id) => ({ ...one, id, puppet: null, lit: [0, 0, 0], litTo: [0, 0, 0], litAt: -Infinity, body: { ...one.body } }))
  lith.list.forEach((d, i) => { d.x = d.px = lith.her.x + (i < MAX_DRAWN ? 3 + 2 * i : 1e4); d.z = d.pz = lith.her.z; d.y = d.py = lith.her.feet; lith._wander(d) })
  lith._draw(DT)
  const drawn = lith.list.filter((d) => d.puppet !== null), heard = lith.bodies([])
  const near = lith.list[0]
  check(drawn.length === MAX_DRAWN && lith.list[MAX_DRAWN].puppet === null && heard.length === MAX_DRAWN, `the nearest ${MAX_DRAWN} drawn and heard, one far off neither`, `${drawn.length} drawn, ${heard.length} heard`)
  check(near.puppet.mixer.timeScale === 1 && near.body.clip === 'stomp' && Math.abs(near.body.cycle - DURATIONS.stomp) < 1e-9 && played.every((c) => c === 'stomp'), 'its stomp plays at rate 1 at its own pace, a whole cycle a stomp', `rate ${near.puppet.mixer.timeScale}, cycle ${near.body.cycle} s`)
  const slot = (d) => lith.slots.at.value.findIndex((v) => v.x === d.body.x && v.y === d.body.y && v.z === d.body.z)
  check(drawn.every((d) => slot(d) >= 0 && lith.slots.lit.value[slot(d)].x === litAt(d.body.x) && litAt(d.body.x) > 0), 'each drawn one wears the baked light of the rock it stands on', drawn.map((d) => slot(d) < 0 ? 'none' : lith.slots.lit.value[slot(d)].x.toFixed(2)).join(' '))
  check(drawn.every((d) => d.puppet.mats === lith.ownMats.get(d.puppet) && d.puppet.tint.r === d.puppet.tint.g && d.puppet.tint.g === d.puppet.tint.b), 'up and about each wears its own skin through its own material alone')
  const [sleeper, waker] = drawn
  lith._play(sleeper, `rest-${sleeper.rest}`, 0); sleeper.state = 'rest'
  waker.state = 'wake'; lith._play(waker, `wake-${waker.rest}`, 0, DURATIONS[`wake-${waker.rest}`])
  const skins = []
  for (let t = 0; t < DURATIONS[`wake-${waker.rest}`]; t += 0.5) { lith.now += 0.5; lith._draw(0.5); skins.push(waker.puppet.mats === lith.stoneMats[waker.palette] ? waker.puppet.tint.g : 1) }
  check(sleeper.puppet.mats === lith.stoneMats[sleeper.palette] && sleeper.puppet.tint.g === 0, "asleep it wears its own room's stone", `palette ${sleeper.palette}`)
  check(skins.every((g, i) => i === 0 || g >= skins[i - 1]) && skins[0] === 0 && skins.some((g) => g > 0.2 && g < 0.8) && skins.at(-1) === 1, 'waking its own skin comes up through the stone, to its own material alone by the end', skins.map((g) => g.toFixed(2)).join(' '))
}
lith.dispose()

// The shipped skin, tier 0, skinned on the CPU: in the clips it stands in, no vertex of its head or jaw dips below where its feet stand at the start of idle.
{
  const { json, bin } = readGlb(new URL('../public/creatures/lithian.glb', import.meta.url))
  const joints = new Set(json.skins[0].joints)
  const objs = json.nodes.map((n, i) => {
    const o = joints.has(i) ? new THREE.Bone() : new THREE.Object3D()
    o.name = n.name
    if (n.translation) o.position.fromArray(n.translation)
    if (n.rotation) o.quaternion.fromArray(n.rotation)
    return o
  })
  json.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => objs[i].add(objs[c])))
  const scene = new THREE.Group()
  for (const i of json.scenes[0].nodes) scene.add(objs[i])
  const at = json.nodes.findIndex((n) => n.name === 'lithian-mesh'), prim = json.meshes[json.nodes[at].mesh].primitives[0]
  const skinned = json.nodes.filter((n) => n.mesh !== undefined)
  check(skinned.length === 1 && skinned[0] === json.nodes[at], 'it ships tier 0 alone, one batch per look', `${skinned.length} skinned meshes`)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(readAccessor(json, bin, prim.attributes.POSITION)), 3))
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(readAccessor(json, bin, prim.attributes.JOINTS_0)), 4))
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(readAccessor(json, bin, prim.attributes.WEIGHTS_0)), 4))
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial())
  objs[at].add(mesh)
  const ibm = readAccessor(json, bin, json.skins[0].inverseBindMatrices), bones = json.skins[0].joints.map((j) => objs[j])
  scene.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(bones, bones.map((_, k) => new THREE.Matrix4().fromArray(ibm, k * 16))), mesh.matrixWorld)
  const head = ['Neck', 'Head', 'Jaw', 'Palate', 'Tongue'].map((n) => bones.findIndex((b) => b.name === n))
  const heady = [...Array(geo.attributes.position.count).keys()].filter((i) => [0, 1, 2, 3].reduce((w, k) => w + (head.includes(geo.attributes.skinIndex.getComponent(i, k)) ? geo.attributes.skinWeight.getComponent(i, k) : 0), 0) > 0.5)
  const mixer = new THREE.AnimationMixer(scene), v = new THREE.Vector3()
  const lowest = (name, t, which) => {
    const a = json.animations.find((c) => c.name === name)
    mixer.stopAllAction(); mixer.uncacheRoot(scene)
    mixer.clipAction(new THREE.AnimationClip(name, -1, a.channels.map((ch) => {
      const s = a.samplers[ch.sampler], T = ch.target.path === 'rotation' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack
      return new T(`${objs[ch.target.node].name}.${{ rotation: 'quaternion', translation: 'position', scale: 'scale' }[ch.target.path]}`, Array.from(readAccessor(json, bin, s.input)), Array.from(readAccessor(json, bin, s.output)))
    }))).play()
    mixer.setTime(t); scene.updateMatrixWorld(true); mesh.skeleton.update()
    return Math.min(...which.map((i) => mesh.applyBoneTransform(i, v.fromBufferAttribute(geo.attributes.position, i)).applyMatrix4(mesh.matrixWorld).y))
  }
  const floor = lowest('idle', 0, [...Array(geo.attributes.position.count).keys()])
  for (const c of ['growl', 'look', 'idle', 'stomp', 'eat']) {
    const dip = Math.min(...Array.from({ length: 41 }, (_, k) => lowest(c, (k / 40) * DURATIONS[c], heady))) - floor
    check(dip > 0, `its ${c} keeps its head and jaw off the floor`, `lowest of ${heady.length} head vertices ${dip.toFixed(4)} above the feet`)
  }
}

// The shipped asset's gait matches the pace constants, by the same check its load runs.
// In her way: standing, the shipped body per metre of its length, head on +x, holds haunch to jaw and leaves the thin tail out.
{
  const o = { x: 0, z: 0, r: 0 }, { vertices, extras } = restVertices(new URL('../public/creatures/lithian.glb', import.meta.url))
  let trunk = 0, trunkIn = 0, tail = 0, tailIn = 0
  for (const [x, , z] of vertices) {
    const inside = shapeAt(x, z, 0, 0, 0, extras.lithian.span, STANDING, 0, o) !== null, f = x / extras.lithian.span
    if (f >= -0.2 && f < 0.35) { trunk++; trunkIn += inside }
    if (f < -0.4) { tail++; tailIn += inside }
  }
  check(trunkIn >= 0.95 * trunk && tail > 0 && tailIn === 0, 'standing, the shipped body is in its shape and its tail tip is not', `${trunkIn}/${trunk} trunk, ${tailIn}/${tail} tail vertices`)
  const sim = new Lithians({ draw: false, wall: () => 0 })
  sim.durations = DURATIONS
  sim.setCave(room(plan))
  const d = sim.list[0], p = sim._at(d, { x: 0, y: 0, z: 0, h: 0 }), floor = { level: () => true }
  const at = (f, skip = null, walk = floor) => sim.bodyAt(p.x + d.size * f * Math.cos(p.h), p.z - d.size * f * Math.sin(p.h), 0, o, skip, walk) !== null
  check(at(0.1) && at(0.4) && !at(0.7) && !at(-0.3), 'a lithian turns her from haunch to jaw, and not past its snout or at its tail')
  check(!at(0.1, d) && !at(0.1, null, { level: () => false }), 'not for itself, or on another floor')
  d.state = 'dead'
  check(!at(0.1), 'and not once it is dead')
}
{
  let err = null
  try { checkGait(readGlb(new URL('../public/creatures/lithian.glb', import.meta.url)).json.scenes[0].extras.lithian) } catch (e) { err = e }
  check(err === null, 'the shipped gait matches its pace per metre', err?.message ?? '')
}

console.log(failures === 0 ? '\nall ok' : `\n${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
