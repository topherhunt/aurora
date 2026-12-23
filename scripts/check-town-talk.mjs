// Node-side gates for talk with the townsfolk at home (render/town-residents.js talkers/hold/approach/release, as conversations.js calls them).
//
//   node scripts/check-town-talk.mjs
//
// Over many houses under a stand-in body: her on its floor, a resident awake there is one she can talk with; sent to her, it walks the house's ways to `come` m of her and waves; held, it turns to her; released, it goes about its house again. Fed at home (Townsfolk._offer over `inside`), it eats and shows its meal as outdoors.

import * as THREE from 'three'
import { planBuilding } from '../src/buildings/plan.js'
import { rollTownInterior } from '../src/v2/rooms/town-interior.js'
import { TownResidents } from '../src/v2/render/town-residents.js'
import { Conversations } from '../src/v2/conversations.js'
import { Handovers, HANDOVER } from '../src/v2/render/handovers.js'
import { TOWNSFOLK, Townsfolk } from '../src/v2/render/townsfolk.js'
import { ARM_CLIPS } from '../src/v2/render/arm-clips.js'
import { makeSettledMaterial } from '../src/v2/render/puppet.js'
import { setPuppetMode } from '../src/v2/render/baked-puppet.js'
import { readGlb } from '../tools/creatures/apply-rig-edit.mjs'

setPuppetMode('skinned')

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}

// A slab on a root, a spine and two legs, carrying the shipped woman's clip names, lengths and gait.
const { json } = readGlb(new URL('../public/creatures/human-female-a.glb', import.meta.url))
const biped = json.scenes[json.scene ?? 0].extras.biped
function makeBody() {
  const root = new THREE.Bone()
  root.name = 'tripoRoot'
  const spine = new THREE.Bone()
  spine.name = 'Spine'
  root.add(spine)
  const bones = [root, spine], legs = []
  for (const [side, sz] of [['L', 1], ['R', -1]]) {
    const chain = ['Hip', 'Knee', 'Foot'].map((j) => Object.assign(new THREE.Bone(), { name: `${j}${side}` }))
    chain[0].position.set(0, biped.height * 0.55, sz * biped.width * 0.3)
    chain[1].position.set(biped.height * 0.1, -biped.height * 0.27, 0)
    chain[2].position.set(-biped.height * 0.1, -biped.height * 0.26, 0)
    root.add(chain[0]); chain[0].add(chain[1]); chain[1].add(chain[2])
    bones.push(...chain)
    legs.push({ id: side, chain: chain.map((b) => b.name) })
  }
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()))
  const g = new THREE.BoxGeometry(biped.span, biped.height, biped.width).translate(0, biped.height / 2, 0)
  const n = g.getAttribute('position').count
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4))
  const clips = json.animations.map((a) => new THREE.AnimationClip(a.name, Math.max(...a.samplers.map((s) => json.accessors[s.input].max[0])), [new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]))
  for (const name in ARM_CLIPS) clips.push(new THREE.AnimationClip(name, ARM_CLIPS[name].s, [new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]))
  const asset = { root, skeleton, tiers: [g], clips, map: null, extras: biped, ...biped, legs }
  return { asset, pool: 0, skin: 1, squash: 1, skins: new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1), heightM: biped.sizeM, height: biped.height, gait: biped.gait, wheelbase: biped.wheelbase, durations: Object.fromEntries(clips.map((c) => [c.name, c.duration])) }
}
// Its hips stand in for shoulders and its feet for hands.
const body = Object.assign(makeBody(), { wrist: 7, elbow: 6, left: { wrist: 4, elbow: 3 }, shoulders: [2, 5] })
const bodies = TOWNSFOLK.bodies.map((_, i) => ({ ...body, pool: i % TOWNSFOLK.meshes.length }))
const pools = TOWNSFOLK.meshes.map((id) => ({ id, plain: makeSettledMaterial(`townsfolk-${id}`) })), patch = () => {}, tint = () => {}
const COME = 1.4

const tally = { houses: 0, talk: 0, came: 0, faced: 0, freed: 0 }
const misses = []
for (let s = 1; s <= 12; s++) {
  const room = rollTownInterior({ seed: 4242, index: s, plan: planBuilding({ seed: s * 7919, kind: 'cottage' }), wealth: 0.5 })
  const res = new TownResidents(new THREE.Scene(), room, { bodies, pools, patch, who: [{ id: 1, body: 0, size: 1.7, pace: 1 }], town: 0, fed: () => null, seed: 4242, ox: 0, oy: 0, oz: 0 })
  const r = res.all[0]
  const clips = new Set()
  // Her stood at the door, inside it.
  let feet = { x: room.doorIn.x, y: 0, z: room.doorIn.z }
  const run = (sec) => { for (let i = 0; i < sec * 60; i++) { res.update(1 / 60, tint, feet); clips.add(r.clip) } }
  let waited = 0
  run(0.1)
  while (!(r.level === 0 && res.free(r)) && waited < 240) { run(1); waited++ }
  if (!res.free(r)) { misses.push(`house ${s}: never free on the ground floor (${r.state} ${r.phase} level ${r.level})`); continue }
  tally.houses++
  if (res.talkers([]).includes(r)) tally.talk++
  clips.clear()
  res.approach(r, COME)
  run(30)
  const off = Math.hypot(r.x - feet.x, r.z - feet.z)
  if (res.arrived(r) && clips.has('walk') && clips.has('wave') && Math.abs(off - COME) < 0.1) tally.came++
  else misses.push(`house ${s}: ${[...clips].join(' ')}, ${off.toFixed(2)} m off, arrived ${res.arrived(r)}`)
  feet = { x: r.x + 0.9 * Math.sin(r.heading + 1.5), y: 0, z: r.z + 0.9 * Math.cos(r.heading + 1.5) }
  run(3)
  if (res.held(r) && r.state === 'her' && Math.cos(Math.atan2(feet.x - r.x, feet.z - r.z) - r.heading) > 0.9) tally.faced++
  res.release(r)
  run(1)
  if (!res.held(r) && r.state !== 'her') tally.freed++
}
for (const m of misses) console.log(`    ${m}`)
const all = (k) => tally[k] === tally.houses
check(tally.houses >= 10 && all('talk'), 'her on its floor, a resident stood about is one she can talk with', `${tally.talk} of ${tally.houses}`)
check(tally.houses >= 10 && all('came'), `sent to her, it walks the house's ways to ${COME} m of her and waves there`, `${tally.came} of ${tally.houses}`)
check(tally.houses >= 10 && all('faced'), 'held, it turns to face her where she stands', `${tally.faced} of ${tally.houses}`)
check(tally.houses >= 10 && all('freed'), 'released, it goes about its house again', `${tally.freed} of ${tally.houses}`)

{
  // A house's townsperson fed at home: the townsfolk layer only as far as a meal reads it, its clock kept with the house's.
  const M = TOWNSFOLK.meal
  const T = Object.create(Townsfolk.prototype)
  Object.assign(T, { now: 0, fed: new Map(), ate: [], outbox: [], shown: [], offer: { lure: null, c: null, t: 0 }, inside: null, feet: null, feed: (l) => l.rec })
  const room = rollTownInterior({ seed: 4242, index: 3, plan: planBuilding({ seed: 3 * 7919, kind: 'cottage' }), wealth: 0.5 })
  const res = new TownResidents(new THREE.Scene(), room, { bodies, pools, patch, who: [{ id: 1, body: 0, size: 1.7, pace: 1 }], town: 0, fed: (key, into) => T.fedNow(key, into), seed: 4242, ox: 0, oy: 0, oz: 0 })
  T.inside = res
  const r = res.all[0]
  const feet = T.feet = { x: room.doorIn.x, y: 0, z: room.doorIn.z }
  const dt = 1 / 30
  const run = (sec, each = () => {}, lures = []) => { for (let i = 0; i < sec / dt; i++) { T.now += dt; T._offer(lures, dt); res.update(dt, tint, feet); each() } }
  run(0.1)
  for (let w = 0; w < 240 && !(r.level === 0 && res.free(r)); w++) run(1)
  const mouth = (rec) => ({ by: null, kind: rec.kind, rec, x: r.pose.x, y: r.pose.y + r.size * r.grow * M.mouthUp, z: r.pose.z })
  const lure = mouth({ kind: 'mushroom', name: 'parasol' })
  run(M.holdS + 0.2, () => Object.assign(lure, mouth(lure.rec)), [lure])
  check(T.fed.has('0:1') && T.outbox.length === 1 && T.outbox[0][0] === 'ts:f0,1' && T.drainAte([]).length === 1, 'a mushroom held to a resident\'s mouth at home is eaten, sent to the room and told to the talk', T.outbox.map((a) => a[0]).join(' '))
  run(M.easeS + 0.5)
  check(Math.abs(r.grow - 2) < 1e-6, 'a parasol eaten at home doubles it where it stands', r.grow.toFixed(3))
  T.hadMeal('0:1', T.now, { size: 1, react: 'wonder', hurt: false }, feet, T.now)
  const at = { x: r.x, z: r.z }, heads = new Set()
  run(20, () => heads.add(Math.round(r.heading * 4)))
  check(r.state === 'meal' && Math.hypot(r.x - at.x, r.z - at.z) < 1e-6 && heads.size > 3 && res.talkers([]).includes(r), 'wondering at home, it stands where it was looking about and can still be talked with', `${r.state}, ${heads.size} headings`)
  run(M.wonderS - 20 + 1)
  check(r.state !== 'meal', `${M.wonderS} s on, it goes about its house again`, r.state)
  for (let w = 0; w < 240 && !(r.level === 0 && res.free(r)); w++) run(1)
  res.voices([])
  const from = Math.hypot(r.x - feet.x, r.z - feet.z), clips = new Set()
  T.hadMeal('0:1', T.now, { size: 1, react: 'scare', hurt: true }, feet, T.now)
  let talked = false
  run(M.scareS - 1, () => { clips.add(r.clip); talked ||= res.talkers([]).includes(r) })
  const to = Math.hypot(r.x - feet.x, r.z - feet.z), cries = res.voices([])
  check(clips.has('run') && to > from + 1 && !talked && cries.length === 1 && cries[0].sound.startsWith('humanScream'), 'scared at home, it screams and runs from her, and will not talk meanwhile', `${from.toFixed(1)} -> ${to.toFixed(1)} m, ${cries.map((c) => c.sound).join(' ')}`)
  let red = 0
  T.hadMeal('0:1', T.now, { size: 1, react: 'poison', hurt: true }, feet, T.now)
  run(2, () => { red = Math.max(red, r.red) })
  check(red > 0.5 && r.flee === null, 'poisoned at home, it flushes red', red.toFixed(2))
  for (let w = 0; w < 240 && !(r.level === 0 && res.free(r)); w++) run(1)
  // Handed a sword at home: held at its chest as handovers.js finds it.
  T.shown = []
  const items = [], taken = [], thanks = [], gone = { rec: { kind: 'sword' } }
  const hands = { carriers: 0, byKind: new Map(), dressed: (slot) => ({ ...slot, size: 0.2, scale: [1, 1, 1] }), carry: () => ({ add: (rec) => { items.push({ rec, q: new THREE.Quaternion() }); return items.at(-1) }, release: () => { items.length = 0 } }) }
  const give = new Handovers({ folk: T, hands, bite: () => {}, rand: () => 0.99, take: (l) => { taken.push(l); return { ...gone, slot: gone.rec, hand: 'left', x: l.x, y: l.y, z: l.z, q: new THREE.Quaternion() } } })
  const him = () => ({ key: '0:1', c: r, res, keep: null })
  const sword = { by: null, kind: 'sword', rec: gone.rec, x: 0, y: 0, z: 0 }, was = { x: r.x, z: r.z }, seen = new Set()
  const hold = () => { const a = give._bone(him(), 2, new THREE.Vector3()), b = give._bone(him(), 5, new THREE.Vector3()); Object.assign(sword, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - HANDOVER.chestDown * r.size * r.grow, z: (a.z + b.z) / 2 }) }
  const step = (sec, lures) => run(sec, () => { if (taken.length === 0) hold(); give.update(taken.length ? [] : lures, T.now, dt, feet); give.drain(thanks); seen.add(`${r.state} ${r.clip}`) })
  step(HANDOVER.holdS + 0.1, [sword])
  check(taken.length === 1 && r.state === 'hand' && r.clip === 'take' && Math.hypot(r.x - was.x, r.z - was.z) < 0.01, 'at home it stops for a thing held out and takes it at 2 s', [...seen].join(', '))
  step(ARM_CLIPS.take.s + 0.2, [])
  check(thanks.length === 1 && items.length === 0 && r.state !== 'hand', 'then thanks her and goes about its house again', `${thanks.length} thanks, ${r.state}`)
  res.dispose()
}

{
  // A house's room is numbered through every town (main.js, `t * 256 + i`), its building only within its own.
  const C = Object.create(Conversations.prototype)
  const buildings = ['home', 'inn', 'home'].map((trade, i) => ({ trade, x: i * 10, z: 5 }))
  C.townsfolk = { towns: [{ buildings: [] }, { buildings }] }
  const cast = { kind: 'town', person: () => ({ at: 'square', home: 'house', shop: false, guest: false, lodger: false }) }
  const [home, inn] = [2, 1].map((i) => C._place({ kind: 'town', t: 1, mind: { id: 6 }, res: { room: { index: 256 + i } }, c: { pose: { x: 0, z: 0 } } }, cast))
  check(home.place === 'home' && home.at.x === 20 && inn.place !== 'home' && inn.at.x === 10, 'in a house of any town, they know which house they are in', `${home.place} at ${home.at.x}, ${inn.place} at ${inn.at.x}`)
}

console.log(failures === 0 ? '\nall ok' : `\n${failures} failing`)
process.exit(failures === 0 ? 0 : 1)
