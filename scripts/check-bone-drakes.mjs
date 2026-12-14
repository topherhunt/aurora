// Gates for the bone drakes (src/v2/render/bone-drakes.js) on the bones' flat synthetic world, on a stand-in body with the shipped
// drake's numbers and clip lengths.
//
//   node scripts/check-bone-drakes.mjs
//
// Placement: one per drake home, at the skeleton's length, asleep on its rest. Waking: not by day, not past WAKE_M, by night within
// it, with the lithians' rumble, a wake anchor and a ledger bit. The room: a peer told by the anchor poses it as the waker does,
// and a client that only has the ledger finds it already wandering. The wander: smooth, near home, and never back to sleep.

import THREE from '../src/three-instance.js'
import { Bones, bonesBankFrom } from '../src/v2/render/bones.js'
import { BURIED, BoneDrakes, DRAKE_URL, RESTS, SEG_S, TURN_RATE, WAKE_M, liftFor, wakeBit } from '../src/v2/render/bone-drakes.js'
import { WAKE_CUES } from '../src/v2/render/lithians.js'
import { NIGHT_DAY } from '../src/v2/render/fireflies.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'
import { LOD_RUNGS } from '../src/v2/render/critters.js'
import { setPuppetMode } from '../src/v2/render/baked-puppet.js'
import { Loot } from '../src/v2/loot.js'
import { swing } from '../src/sim/score.js'
import { readShippedLadder } from './lib/gen-prop-node.mjs'
import { readGlb } from '../tools/creatures/apply-rig-edit.mjs'

setPuppetMode('skinned')

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}

const H = 40
const field = { heightAt: () => H, heightAndSlopeAt: () => ({ h: H, tan: 0 }), snowLineAt: () => 900, bands: { altLo: 0, altSpan: 100 } }
const DRY = { isSubmerged: () => false }
const LAYERS = { paths: { nearest: () => null }, snow: { base: 900, band: 40 }, dirtAt: () => 0 }
const bones = new Bones(new THREE.Scene(), field, DRY, LAYERS, {
  seed: 5, bank: bonesBankFrom({ skeleton: readShippedLadder('skeleton-deer', { longAxisZ: true }), skull: readShippedLadder('skull-elk') }), cards: new LitterCards(4096),
})
bones.place(0, 0)

// A stand-in body: a box on a root with the four shipped leg chains under it, carrying every clip at its shipped length.
const { json } = readGlb(new URL(`../public/${DRAKE_URL}`, import.meta.url))
const ex = json.scenes[json.scene ?? 0].extras.boneDrake
function makeAsset() {
  const root = new THREE.Bone()
  const bones = [root]
  for (const [i, leg] of ex.legs.entries()) {
    const chain = leg.chain.map((name) => { const b = new THREE.Bone(); b.name = THREE.PropertyBinding.sanitizeNodeName(name); return b })
    chain[0].position.set((i < 2 ? 0.3 : -0.3) * ex.span, ex.height * 0.6, (i % 2 ? -0.4 : 0.4) * ex.width)
    for (let j = 1; j < chain.length; j++) { chain[j].position.set(0, -ex.height * 0.2, 0); chain[j - 1].add(chain[j]) }
    root.add(chain[0])
    bones.push(...chain)
  }
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()))
  const tiers = Array.from({ length: LOD_RUNGS }, () => {
    const g = new THREE.BoxGeometry(ex.span, ex.height, ex.width).translate(0, ex.height / 2, 0)
    const n = g.getAttribute('position').count
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4))
    return g
  })
  const clips = json.animations.map((a) => {
    const dur = Math.max(...a.samplers.map((s) => json.accessors[s.input].max[0]))
    return new THREE.AnimationClip(a.name, dur, [new THREE.QuaternionKeyframeTrack(`${THREE.PropertyBinding.sanitizeNodeName(ex.legs[0].chain[0])}.quaternion`, [0, dur], [0, 0, 0, 1, 0, 0, 0, 1])])
  })
  return { root, skeleton, tiers, clips, map: null, extras: ex, ...ex }
}
const make = (loot = new Loot()) => new BoneDrakes(new THREE.Scene(), { bones, ground: field, water: DRY, cards: new LitterCards(4096), loot, asset: makeAsset() })
const FAR = { x: 1e5, y: H + 1.6, z: 1e5 }
const run = (d, t0, t1, her, dayness, dt = 0.05, each = null) => {
  for (let t = t0; t <= t1 + 1e-9; t += dt) { d.update(dt, t, her, dayness); if (each) each(t) }
}

console.log('where they sleep')
const drakes = make()
run(drakes, 0, 0.1, FAR, 1)
check(drakes.drakes.size > 0 && drakes.drakes.size === bones.drakes.size, 'one bone drake for each drake home the bones left', `${drakes.drakes.size} homes`)
check([...drakes.drakes.values()].every((c) => Math.abs(c.size - c.home.length) < 1e-9 && Math.abs(c.k - c.home.length / ex.span) < 1e-9), 'each the length of the skeleton it stands in for')
check([...drakes.drakes.values()].every((c) => c.clip === `rest-${c.rest}` && c.wakeT === null && c.y === H), 'each asleep on its rest pose, on the ground')
const rests = new Set([...drakes.drakes.values()].map((c) => c.rest))
check(rests.size === RESTS.length, 'lying every way it can', [...rests].join(' '))

console.log('\nno more than half of it under the ground')
const box = (lo, hi) => ({ min: { y: lo }, max: { y: hi } })
const under = (b) => { const l = liftFor(b); return Math.max(0, -(b.min.y + l)) / (b.max.y - b.min.y) }
check(Math.abs(under(box(-0.8, 0.2)) - BURIED) < 1e-9 && under(box(-0.2, 0.8)) === 0.2 && liftFor(box(-0.2, 0.8)) === 0, `a pose deeper than ${BURIED * 100}% is lifted to it, a shallower one left be`)
const deep = [...drakes.drakes.values()][0]
drakes.rests[deep.rest].lift = 0.1
const m = drakes._matrix(deep, new THREE.Matrix4())
check(Math.abs(m.elements[13] - (H + 0.1 * deep.k)) < 1e-6, 'and lies lifted by its lift at its own scale', `${(m.elements[13] - H).toFixed(3)} m`)
drakes.rests[deep.rest].lift = 0

console.log('\nwaking')
const c = deep, home = c.home
const at = (m) => {
  // A point `m` off the near end of its sleeping box, straight ahead of its nose.
  const r = drakes.rests[c.rest], f = r.max.x * c.k + m
  return { x: home.x + Math.cos(home.yaw) * f, y: H + 1.6, z: home.z - Math.sin(home.yaw) * f }
}
run(drakes, 1, 20, at(WAKE_M - 0.5), 1)
check(c.wakeT === null && drakes.pending().length === 0, 'her within WAKE_M by day does not stir it')
run(drakes, 21, 40, at(WAKE_M + 0.5), 0)
check(c.wakeT === null, 'nor her a step past WAKE_M at night')
const loot = drakes.loot
const herAt = at(WAKE_M - 0.5)
let wokeAt = null
run(drakes, 41, 42, herAt, NIGHT_DAY - 0.01, 0.05, (t) => { if (wokeAt === null && c.wakeT !== null) wokeAt = t })
const owed = drakes.pending()
const { place: wp, bit } = wakeBit(home.tx, home.tz)
check(wokeAt === 41 && c.wakeT === 41, 'her within WAKE_M at night wakes it at once', `woke at ${wokeAt}`)
check(owed.length === 1 && owed[0][0] === home.key && owed[0][1] === 41 && owed[0][7] === 'wake' && owed[0][8] === null, 'and owes the room one wake anchor', JSON.stringify(owed[0]))
check(loot.taken(wp, bit) && loot.entries().length === 1, 'and keeps its wake in the world\'s ledger', `${wp} bit ${bit}`)
const heard = []
const wake = drakes.durations[`wake-${c.rest}`], look = drakes.durations.look
run(drakes, 42.05, 41 + wake + 0.1, herAt, 0, 0.05, () => drakes.voices(heard))
check(heard.length === WAKE_CUES.length && heard.every((v, i) => v.sound === WAKE_CUES[i][1] && v.rule === 'lithianGrowl'), 'rumbling as a lithian wakes', heard.map((v) => v.sound).join(' '))
const aim = Math.atan2(-(herAt.z - home.z), herAt.x - home.x)
check(c.clip === 'look' && Math.abs(swing(c.heading, aim)) <= Math.max(0, Math.abs(swing(home.yaw, aim)) - TURN_RATE * 2.2) + 1e-6, 'it rises turned toward her and looks', `${c.clip}, ${Math.abs(swing(c.heading, aim)).toFixed(2)} rad off her`)
run(drakes, 41 + wake + 0.15, 41 + wake + look + 0.2, herAt, 0)
check(c.clip === 'idle' && c.rise === 1, 'then stands')

console.log('\nthe room')
const peer = make()
run(peer, 0, 1, FAR, 1)
for (const a of owed) peer.apply([...a.slice(0, 8), 'p1'], 41.5)
const pc = peer.drakes.get(home.key)
let apart = 0
for (const t of [41.5, 43, 45, 41 + wake + 1, 300, 900, 4000]) {
  drakes.update(0.05, t, FAR, 0)
  peer.update(0.05, t, FAR, 0)
  apart = Math.max(apart, Math.hypot(c.x - pc.x, c.z - pc.z) + Math.abs(swing(c.heading, pc.heading)) + (c.clip === pc.clip ? 0 : 1))
}
check(apart < 1e-9, 'a peer told by its anchor has it waking and wandering as the waker does', `apart by ${apart}`)
const late = new Loot()
late.merge(loot.entries())
const later = make(late)
later.update(0.05, 5000, FAR, 1)
const lc = later.drakes.get(home.key)
check(lc.wakeT === -Infinity && !lc.clip.startsWith('rest') && !lc.clip.startsWith('wake'), 'and a client with only the ledger finds it up and about, by day', lc.clip)
check([...later.drakes.values()].filter((d) => d !== lc).every((d) => d.clip.startsWith('rest')), 'while the rest still sleep')

console.log('\nthe wander')
let jump = 0, turn = 0, far = 0, moved = 0, rested = 0
const DT = 0.05
drakes.update(DT, 4000, FAR, 1)
let px = c.x, pz = c.z, ph = c.heading
run(drakes, 4000 + DT, 7000, FAR, 1, DT, () => {
  jump = Math.max(jump, Math.hypot(c.x - px, c.z - pz) / DT)
  turn = Math.max(turn, Math.abs(swing(ph, c.heading)) / DT)
  far = Math.max(far, Math.hypot(c.x - home.x, c.z - home.z))
  moved += Math.hypot(c.x - px, c.z - pz)
  if (c.clip.startsWith('rest')) rested++
  px = c.x; pz = c.z; ph = c.heading
})
check(jump <= c.v + 1e-6 && turn <= TURN_RATE + 1e-6, 'it walks and turns without a jump', `${jump.toFixed(3)} m/s against ${c.v.toFixed(3)}, ${turn.toFixed(3)} rad/s`)
check(far <= c.reach + 1e-6 && moved > 10 * c.reach, `it wanders about its home, never more than ${c.reach.toFixed(1)} m off`, `${moved.toFixed(0)} m walked, ${far.toFixed(1)} m at most from home`)
check(rested === 0, 'and never lies down again')
check(Math.abs(c.off) < SEG_S, 'each on its own clock')

if (failures) {
  console.log(`\n${failures} bone drake check(s) failed`)
  process.exit(1)
}
console.log('\nall bone drake checks passed')
