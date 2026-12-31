// Gates for the bone drakes (src/v2/render/bone-drakes.js) on the bones' flat synthetic world, on a stand-in body with the shipped
// drake's numbers and clip lengths.
//
//   node scripts/check-bone-drakes.mjs
//
// Placement: one per drake home, at the skeleton's length, asleep on its rest. Waking: not by day, not past WAKE_M, by night within
// it, with the lithians' rumble, a wake anchor and a ledger bit. The room: a peer told by the anchor poses it as the waker does,
// and a client that only has the ledger finds it already wandering. The wander: smooth, near home, hardly ever standing, and never
// back to sleep. Its colour: a deer skeleton's asleep, its own once woken. Her gem (never ore): it comes to her, round a wall by its path,
// eats it from her hand, glows its colour, follows her, gets up after a lithian's blow to follow her again, and is let go where she
// leaves it, as a peer sees it too.

import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import THREE from '../src/three-instance.js'
import { Bones, bonesBankFrom } from '../src/v2/render/bones.js'
import { BURIED, BoneDrakes, DOWN_S, DOZE_S, DRAKE_URL, LEG_S, LIVE, RESTS, RING_PER_M, STANDING, TURN_RATE, WAKE_M, liftFor, overworld, wakeBit } from '../src/v2/render/bone-drakes.js'
import { GLOW, glowOf } from '../src/v2/render/body-glow.js'
import { GEMS } from '../src/v2/caves/veins.js'
import { boneSites, caveWorld } from '../src/v2/render/cave-bones.js'
import { planCave } from '../src/v2/caves/build.js'
import { columnAt } from '../src/v2/caves/props.js'
import { wet } from '../src/v2/render/stalkers.js'
import { WAKE_CUES } from '../src/v2/render/lithians.js'
import { NIGHT_DAY } from '../src/v2/render/fireflies.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'
import { FAR as MARIONETTE, LOD_RUNGS, nearReach } from '../src/v2/render/critters.js'
import { setPuppetMode } from '../src/v2/render/baked-puppet.js'
import { Loot } from '../src/v2/loot.js'
import { swing } from '../src/sim/score.js'
import { readShippedAsset, readShippedLadder } from './lib/gen-prop-node.mjs'
import { readAccessor, readGlb } from '../tools/creatures/apply-rig-edit.mjs'
import { shapeAt } from '../src/v2/walk.js'
import { restVertices } from './lib/creature-rest.mjs'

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
  const tiers = [(() => {
    const g = new THREE.BoxGeometry(ex.span, ex.height, ex.width).translate(0, ex.height / 2, 0)
    const n = g.getAttribute('position').count
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4))
    return g
  })()]
  const clips = json.animations.map((a) => {
    const dur = Math.max(...a.samplers.map((s) => json.accessors[s.input].max[0]))
    return new THREE.AnimationClip(a.name, dur, [new THREE.QuaternionKeyframeTrack(`${THREE.PropertyBinding.sanitizeNodeName(ex.legs[0].chain[0])}.quaternion`, [0, dur], [0, 0, 0, 1, 0, 0, 0, 1])])
  })
  return { root, skeleton, tiers, clips, map: null, extras: ex, ...ex }
}
// The walk its path is read off: open ground at H, but for `wall`, a box of rock 3 m high.
const wall = { x0: 0, x1: 0, z0: 0, z1: 0 }
const inWall = (x, z) => x >= wall.x0 && x <= wall.x1 && z >= wall.z0 && z <= wall.z1
const WALK = { heightAt: (x, z) => (inWall(x, z) ? H + 3 : H), obstacleAt: () => null }
const make = (loot = new Loot()) => new BoneDrakes(new THREE.Scene(), { world: overworld(bones, field, DRY, WALK), cards: new LitterCards(4096), loot, asset: makeAsset() })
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
{
  // A surface's mean linear colour: `map` at each triangle's middle, by its area.
  const meanColour = (map, pos, uv, idx) => {
    const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', map], { encoding: 'utf8' }).split(' ').map(Number)
    const px = execFileSync('magick', [map, '-depth', '8', 'rgb:-'], { maxBuffer: 1 << 26 })
    const sum = [0, 0, 0], c = new THREE.Color(), p = [0, 1, 2].map(() => new THREE.Vector3())
    let area = 0
    for (let i = 0; i < idx.length; i += 3) {
      const t = [idx[i], idx[i + 1], idx[i + 2]]
      t.forEach((v, k) => p[k].fromArray(pos, 3 * v))
      const a = p[1].sub(p[0]).cross(p[2].sub(p[0])).length()
      const at = (k, n) => Math.min(n - 1, Math.max(0, Math.floor((t.reduce((s, v) => s + uv[2 * v + k], 0) / 3) * n)))
      const o = 3 * (at(1, h) * w + at(0, w))
      c.setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace).toArray().forEach((v, k) => { sum[k] += a * v })
      area += a
    }
    return sum.map((v) => v / area)
  }
  const file = (f) => fileURLToPath(new URL(`../public/${f}`, import.meta.url))
  const deer = readShippedAsset(file('gen-props/skeleton-deer.glb'))
  const glb = readGlb(new URL(`../public/${DRAKE_URL}`, import.meta.url)), prim = glb.json.meshes[0].primitives[0]
  const read = (i) => readAccessor(glb.json, glb.bin, i)
  const deerSkin = meanColour(file('gen-props/skeleton-deer.webp'), deer.pos, deer.uv, deer.idx)
  const drakeSkin = meanColour(file('creatures/bone-drake.webp'), read(prim.attributes.POSITION), read(prim.attributes.TEXCOORD_0), read(prim.indices))
  const mean = (tints) => [0, 1, 2].map((k) => tints.reduce((s, t) => s + t[k], 0) / tints.length)
  const laid = []
  for (const tile of bones.tiles.values()) {
    if (tile.n > 0 && bones.isSkeleton[bones.variantAt[tile.ids[0]]]) laid.push(bones.batch.getColorAt(tile.ids[0], new THREE.Color()).toArray())
  }
  const asleep = [...drakes.drakes.values()].map((c) => c.tint.toArray())
  const a = mean(laid).map((v, k) => v * deerSkin[k]), b = mean(asleep).map((v, k) => v * drakeSkin[k])
  const f = (c) => c.map((v) => v.toFixed(3)).join(' ')
  check(laid.length > 5 && asleep.length > 5 && a.every((v, k) => Math.abs(b[k] / v - 1) < 0.1), 'asleep, on average the colour of the deer skeletons on the same ground', `${f(b)} against ${f(a)}, ${asleep.length} drakes and ${laid.length} skeletons`)
}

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
check(c.clip === 'walk' && c.rise === 1, 'then sets off at once')
check(c.tint.equals(new THREE.Color(1, 1, 1)), 'in its own colour by then')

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
let jump = 0, turn = 0, far = 0, moved = 0, rested = 0, stood = 0, stand = 0, frames = 0
const DT = 0.05
// Her by day, near enough to see it: past its card's reach it would doze (DOZE_S), posed only once a beat.
const WATCH = { x: home.x + 25, y: H + 1.6, z: home.z }
// From the look's end, so the first leg is in it; the peer above left it at 4000, so it starts over.
const T0 = 41 + wake + look
drakes.update(DT, T0, WATCH, 1)
let px = c.x, pz = c.z, ph = c.heading
run(drakes, T0 + DT, 3000, WATCH, 1, DT, () => {
  jump = Math.max(jump, Math.hypot(c.x - px, c.z - pz) / DT)
  turn = Math.max(turn, Math.abs(swing(ph, c.heading)) / DT)
  far = Math.max(far, Math.hypot(c.x - home.x, c.z - home.z))
  moved += Math.hypot(c.x - px, c.z - pz)
  if (c.clip.startsWith('rest')) rested++
  stand = c.clip === 'idle' ? stand + DT : 0
  stood = Math.max(stood, stand)
  frames++
  px = c.x; pz = c.z; ph = c.heading
})
check(jump <= 2.5 * c.v && turn <= TURN_RATE + 1e-6, 'it walks and turns without a jump', `${jump.toFixed(3)} m/s against its gait's ${c.v.toFixed(3)}, ${turn.toFixed(3)} rad/s`)
check(far <= c.ring + 1e-6 && moved > 20 * c.ring, `it walks about its home, never more than ${c.ring.toFixed(1)} m off`, `${moved.toFixed(0)} m walked, ${far.toFixed(1)} m at most from home`)
check(stood <= 2 + 1e-6, 'never standing more than two seconds at a time', `${stood.toFixed(2)} s at most`)
check(rested === 0, 'and never lies down again')
check(Math.abs(c.off) < LEG_S, 'each on its own clock')

{
  // A castle's ground beside its home, over half its ring: it walks its half of the ring and never sets foot on the castle's.
  const keep = { x: home.x + 0.4 * c.ring + 30, z: home.z, r: 30 }
  const cd = new BoneDrakes(new THREE.Scene(), { world: overworld(bones, field, DRY, WALK, () => [keep]), cards: new LitterCards(4096), loot: drakes.loot, asset: makeAsset() })
  cd.update(DT, T0, WATCH, 1)
  const k = cd.drakes.get(home.key)
  let near = Infinity, bare = Infinity, walked = 0, x = k.x, z = k.z
  run(cd, T0 + DT, 2000, WATCH, 1, DT, () => { near = Math.min(near, Math.hypot(k.x - keep.x, k.z - keep.z)); walked += Math.hypot(k.x - x, k.z - z); x = k.x; z = k.z })
  const od = make(drakes.loot)
  od.update(DT, T0, WATCH, 1)
  const o = od.drakes.get(home.key)
  run(od, T0 + DT, 2000, WATCH, 1, DT, () => { bare = Math.min(bare, Math.hypot(o.x - keep.x, o.z - keep.z)) })
  check(near >= keep.r && walked > 10 * k.ring && bare < keep.r, "wandering beside a castle it stays off the castle's ground, where with none there it would walk on it", `${(near - keep.r).toFixed(1)} m off at the nearest, ${walked.toFixed(0)} m walked; ${(bare - keep.r).toFixed(1)} m with no castle`)
}

console.log('\nknocked down')
{
  const tF = 3000.5, struck = drakes._poseAt(c, tF), was = { x: struck.x, z: struck.z, h: struck.heading }
  drakes.fell(c.key, tF, 0)
  const owed = drakes.pending()
  check(owed.length === 1 && owed[0][7] === 'fell' && owed[0][1] === tF && owed[0][9] === 0, 'a blow tells the room it fell, when and facing what', JSON.stringify(owed[0]))
  drakes.update(DT, tF + 0.1, WATCH, 1)
  check(c.rise === 0 && c.clip === `wake-${c.rest}` && Math.hypot(c.x - was.x, c.z - was.z) < 1e-6, 'it lies where it was struck', `rise ${c.rise}`)
  check(drakes.awake([]).length === 0 || !drakes.awake([]).includes(c), 'and is no one\'s quarry while down')
  check(c.tint.equals(new THREE.Color(1, 1, 1)), 'keeping its own colour')
  const peer = make(drakes.loot)
  peer.update(DT, tF + 1, WATCH, 1)
  peer.apply([c.key, 41, 0, 0, 0, 0, -1, 'wake', 'p'], tF + 1)
  peer.apply([...owed[0].slice(0, 8), 'p', 0], tF + 1)
  const pf = peer.drakes.get(c.key)
  run(drakes, tF + 0.2, tF + DOWN_S + 30, WATCH, 1, DT)
  run(peer, tF + 1.05, tF + DOWN_S + 30, WATCH, 1, DT)
  check(c.rise === 1 && !c.clip.startsWith('rest') && !c.clip.startsWith('wake'), 'then gets up and walks on', c.clip)
  check(Math.hypot(c.x - was.x, c.z - was.z) <= c.ring + 1e-6, 'round the spot it fell')
  check(Math.hypot(pf.x - c.x, pf.z - c.z) < 1e-6 && pf.clip === c.clip, 'where a peer that heard of it sees it too', `${Math.hypot(pf.x - c.x, pf.z - c.z).toFixed(3)} m`)
}

console.log('\nout of her sight')
{
  let poses = 0, at = c.at
  run(drakes, 3098, 3100, FAR, 1)
  poses = 0
  run(drakes, 3100, 3105 - 1e-6, FAR, 1, DT, () => { if (c.at !== at) poses++; at = c.at })
  check(c.lod === LOD_RUNGS && poses >= 4 && poses <= 6, `past its cull and faded out it dozes, posed once a ${DOZE_S} s beat`, `${poses} poses in 5 s of ${DT} s frames`)
  const b = Math.ceil(3110 + c.phase) - c.phase
  run(drakes, b + 0.01, b + 0.4, FAR, 1, DT)
  drakes.update(DT, b + 0.5, WATCH, 1)
  const P = drakes._poseAt(c, b + 0.5)
  check(c.lod < LOD_RUNGS && c.at === P.at && c.x === P.x && c.z === P.z, 'and is posed the frame she comes in sight of it, between its beats')
  run(drakes, b + 0.55, b + 0.7, FAR, 1, DT)
  const S = { ...drakes._poseAt(c, b + 0.9) }
  drakes.fell(c.key, b + 0.9, 0)
  const [a] = drakes.pending()
  check(a[2] === S.x && a[4] === S.z && a[5] === S.heading, 'struck while dozing, it falls where it stands then, not where its last beat left it', `${Math.hypot(a[2] - S.x, a[4] - S.z).toFixed(3)} m off`)

  // Asleep on its marionette.
  const sd = make()
  sd.update(DT, 0, FAR, 1)
  const s = [...sd.drakes.values()][0], eye = (m) => ({ x: s.home.x + m, y: H + 1.6, z: s.home.z })
  const near = nearReach(s.size, s.cull)
  run(sd, 0, 1, eye(near * 1.5), 1)
  let placed = 0
  const place = sd._place
  sd._place = function (d, t) { if (d === s) placed++; return place.call(this, d, t) }
  run(sd, 1, 4 - 1e-6, eye(near * 1.5), 1)
  check(s.lod === MARIONETTE && s.puppet?.to === MARIONETTE && placed >= 2 && placed <= 4, 'asleep on its marionette it dozes too, and keeps it', `${placed} poses in 3 s`)
  sd.update(DT, 4, eye(near * 0.8), 1)
  check(s.lod === 0 && s.puppet.to === 0, 'and wakes from the doze the frame she comes near enough for its mesh')
}

console.log('\nlured, fed and following')
{
  // A drake woken on the ledger, her 10 m before it, a stone in her hand 1 m behind her; a peer told by her anchors.
  const ld = make(drakes.loot), pd = make(drakes.loot)
  let t = 6000
  ld.update(DT, t, WATCH, 1)
  pd.update(DT, t, WATCH, 1)
  const lc = ld.drakes.get(home.key), pc = pd.drakes.get(home.key)
  const me = { x: lc.x + 10, y: H + 1.6, z: lc.z }
  const held = (kind, x, z) => ({ kind, x, y: H + 1.2, z, by: null })
  const snout = (d) => ({ x: d.x + Math.cos(d.heading) * 0.5 * d.size, y: d.y + 0.6 * ex.height * d.k, z: d.z - Math.sin(d.heading) * 0.5 * d.size })
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const fed = []
  const feed = (l) => { fed.push(l.kind); return {} }
  let lures = [held('ruby', me.x + 1, me.z)], sent = [], said = []
  const step = (s, each = null) => {
    for (const end = t + s; t < end - 1e-9;) {
      t += DT
      ld.update(DT, t, me, 1, { lures, feed })
      const out = ld.pending()
      sent.push(...out)
      for (const a of out) pd.apply([...a.slice(0, 8), 'p1', ...a.slice(9)], t)
      pd.update(DT, t, WATCH, 1)
      ld.voices(said)
      if (each && each() === true) return
    }
  }
  step(DT)
  check(lc.live !== null && lc.live.mode === 'lure' && sent.some((a) => a[0] === `${home.key}:t` && a[7] === 'live' && a[9] === 0), `her stone within ${LIVE.lureM} m draws it, and the room is told`, JSON.stringify(sent[0]))
  let fast = 0
  step(30, () => { fast = Math.max(fast, lc.speed); return lc.clip === 'idle' })
  const gap = flat(snout(lc), me)
  check(fast === lc.v && Math.abs(gap - LIVE.snoutM) < 0.1, `it walks straight up at its stride and stops its snout ${LIVE.snoutM} m from her`, `${gap.toFixed(2)} m, at ${fast.toFixed(2)} m/s`)
  check(fed.length === 0, 'it does not take the stone she holds back')
  const purrs = said.filter((v) => v.sound === 'lithianGrowl')
  check(purrs.length >= 2 && purrs.every((v) => v.rate >= LIVE.purr[0] && v.rate <= LIVE.purr[1]), `rumbling contentedly at ${LIVE.purr.join('-')}x as it wants it`, purrs.map((v) => v.rate.toFixed(2)).join(' '))
  step(1)
  check(flat(pc, lc) < 0.05 && pc.live !== null && pc.live.mode === 'lure' && pc.clip === lc.clip, 'a peer sees it where she does, wanting the stone', `${flat(pc, lc).toFixed(3)} m apart, ${pc.clip}`)

  const s0 = snout(lc)
  lures = [held('ruby', s0.x, s0.z)]
  lures[0].y = s0.y
  said.length = 0
  const t0 = t
  step(4, () => lc.live.mode === 'eat')
  check(Math.abs(t - t0 - LIVE.feedS) < 0.15 && fed.join() === 'ruby', `held to its snout ${LIVE.feedS} s, the stone is fed to it`, `after ${(t - t0).toFixed(2)} s: ${fed.join()}`)
  check(lc.clip === 'eat' && lc.stone === GEMS.indexOf('ruby') && lc.stones === 1, 'it eats it', `${lc.clip}, ${lc.stone}/${lc.stones}`)
  lures = []
  step(ld.durations.eat + 0.2)
  const happy = said.filter((v) => v.sound === 'lithianGrowl' && v.rate > LIVE.purr[1])
  check(said.some((v) => v.sound === 'rockslide2') && happy.length >= 2, 'crunching, then rumbling happily', said.map((v) => `${v.sound} ${v.rate}`).join(', '))
  check(lc.live.mode === 'tame' && pc.live.mode === 'tame' && pc.stone === lc.stone && pc.stones === 1, 'then it is hers, the peer told what it ate', `${lc.live.mode} / ${pc.live.mode}, peer ${pc.stone}/${pc.stones}`)
  check(ld.awake([]).includes(lc), 'hers, still a lithian\'s quarry and a yeti\'s dread')

  me.x += 12
  step(12 / lc.v + 10)
  const stop = LIVE.followM + 0.5 * lc.size
  check(flat(lc, me) <= stop + 0.3 && lc.clip === 'idle', `it follows her and stands by, ${stop.toFixed(1)} m off`, `${flat(lc, me).toFixed(2)} m, ${lc.clip}`)
  check(flat(pc, lc) < 0.05, 'where the peer sees it too', `${flat(pc, lc).toFixed(3)} m apart`)
  const ruby = new THREE.Color().fromArray(lc.glow), want = glowOf(GEMS.indexOf('ruby'), 1, new THREE.Color())
  check(ruby.r > 2 * ruby.b && Math.abs(ruby.r - want.r) < 0.05 * want.r + 0.02, 'glowing red by now', ruby.toArray().map((v) => v.toFixed(3)).join(' '))

  lures = [held('sapphire', me.x + 1, me.z)]
  step(1)
  const s1 = snout(lc)
  lures = [held('sapphire', s1.x, s1.z)]
  lures[0].y = s1.y
  step(4, () => lc.live.mode === 'eat')
  lures = []
  step(ld.durations.eat + GLOW.easeS * 2)
  const blue = new THREE.Color().fromArray(lc.glow), more = glowOf(GEMS.indexOf('sapphire'), 2, new THREE.Color())
  check(lc.stones === 2 && lc.stone === GEMS.indexOf('sapphire') && pc.stones === 2 && pc.stone === lc.stone, 'another stone fed, it is the peer\'s and her two', `${lc.stone}/${lc.stones}, peer ${pc.stone}/${pc.stones}`)
  check(blue.b > 2 * blue.r && Math.abs(blue.b - more.b) < 0.05 * more.b + 0.02 && more.b > want.r, 'glowing blue now, and brighter', blue.toArray().map((v) => v.toFixed(3)).join(' '))

  const claim = sent.findLast((a) => a[7] === 'live')
  ld.fell(lc.key, t, 0)
  step(DT)
  check(lc.live === null && pc.live === null && lc.fallT === pc.fallT && lc.fallT !== null, 'a lithian\'s blow knocks her drake down, for the peer too')
  pd.apply([...claim.slice(0, 8), 'p1', ...claim.slice(9)], t)
  check(pc.live === null, 'a claim made before the blow, heard after it, does not stand it back up')
  me.x += 6
  step(DOWN_S + ld.durations[lc.wakeClip] + ld.durations.look + 12 / lc.v + 10)
  check(lc.live !== null && lc.live.mode === 'tame' && pc.live !== null && flat(lc, me) <= stop + 0.3 && flat(pc, lc) < 0.05, 'up again, it follows her as before, the peer told', `${lc.live && lc.live.mode}, ${flat(lc, me).toFixed(2)} m from her`)

  sent.length = 0
  me.x += LIVE.leashM + 5
  step(DT)
  const loose = sent.find((a) => a[7] === 'loose')
  check(lc.live === null && loose !== undefined && loose[2] === lc.x && loose[11] === (lc.stone + 1) * 8 + 2, `past ${LIVE.leashM} m she loses it, and the room is told where`, JSON.stringify(loose))
  const there = { x: lc.x, z: lc.z }
  step(60)
  check(lc.live === null && pc.live === null && flat(lc, there) <= lc.ring + 1e-6 && flat(pc, lc) < 1e-6, 'it wanders round the spot she left it, for the peer too', `${flat(lc, there).toFixed(1)} m off it, ${flat(pc, lc).toFixed(3)} m apart`)
  check(lc.stones === 2 && ld.awake([]).includes(lc), 'still lit, and a lithian\'s quarry')
}
{
  // Unfed: her stone put away, it is let go; a peer that stops hearing of one lets it go where it was last told of.
  const ld = make(drakes.loot), pd = make(drakes.loot)
  let t = 7000
  ld.update(DT, t, WATCH, 1)
  pd.update(DT, t, WATCH, 1)
  const lc = ld.drakes.get(home.key), pc = pd.drakes.get(home.key)
  const me = { x: lc.x + 8, y: H + 1.6, z: lc.z }
  const opts = { lures: [{ kind: 'lodestone', x: me.x + 1, y: H + 1.2, z: me.z, by: null }], feed: () => ({}) }
  let last = null
  const frames = (n) => {
    for (let i = 0; i < n; i++) {
      t += DT
      ld.update(DT, t, me, 1, opts)
      for (const a of ld.pending()) { last = a; pd.apply([...a.slice(0, 8), 'p1', ...a.slice(9)], t) }
      pd.update(DT, t, WATCH, 1)
    }
  }
  frames(40)
  check(lc.live === null && last === null, 'an ore in her hand is nothing to it')
  opts.lures[0].kind = 'jade'
  frames(40)
  check(lc.live !== null && pc.live !== null && lc.stones === 0, 'a gem draws it')
  opts.lures = []
  t += DT
  ld.update(DT, t, me, 1, opts)
  const [a] = ld.pending()
  check(lc.live === null && a !== undefined && a[7] === 'loose', 'her gem put away unfed, it is let go', JSON.stringify(a))
  for (let i = 0; i < Math.ceil(LIVE.staleS / DT) + 2; i++) { t += DT; pd.update(DT, t, WATCH, 1) }
  check(pc.live === null && Math.abs(pc.home.x - last[2]) < 1e-9 && Math.abs(pc.home.z - last[4]) < 1e-9, `a peer that hears nothing for ${LIVE.staleS} s lets it go where it was last told of`, `${pc.live && pc.live.mode}`)
}
{
  // A wall of rock 3 m high and 14 m long across her way: it goes round, its body (as wide as its path's capsule) never a hand's breadth into it. The drakes' bodies are in the walk it plans on, its own passed over.
  const ld = make(drakes.loot)
  let t = 8000
  ld.update(DT, t, WATCH, 1)
  const lc = ld.drakes.get(home.key)
  const layer = ld.bodiesOf(ld.world)
  WALK.obstacleAt = (x, z, out, skip) => layer.bodyAt(x, z, 0.15, out, skip)
  const me = { x: lc.x + 12, y: H + 1.6, z: lc.z }
  Object.assign(wall, { x0: lc.x + 5, x1: lc.x + 6, z0: lc.z - 7, z1: lc.z + 7 })
  const opts = { lures: [{ kind: 'ruby', x: me.x + 1, y: H + 1.2, z: me.z, by: null }], feed: () => ({}) }
  const r = 0.5 * ex.width * lc.k - 0.1
  let inside = 0, wide = 0
  for (let i = 0; i < 120 / DT && !(lc.live !== null && lc.clip === 'idle' && i > 10); i++) {
    t += DT
    ld.update(DT, t, me, 1, opts)
    if (inWall(lc.x, lc.z) || inWall(lc.x + r, lc.z) || inWall(lc.x - r, lc.z) || inWall(lc.x, lc.z + r) || inWall(lc.x, lc.z - r)) inside++
    wide = Math.max(wide, Math.abs(lc.z - me.z))
  }
  const fore = { x: lc.x + Math.cos(lc.heading) * 0.5 * lc.size, z: lc.z - Math.sin(lc.heading) * 0.5 * lc.size }
  const gap = Math.hypot(fore.x - me.x, fore.z - me.z), S = ld.world.pather.stats
  check(inside === 0 && wide > 7 && gap < LIVE.snoutM + 0.2, 'round a wall across her way by its path, and up to her', `${gap.toFixed(2)} m snout to her, ${wide.toFixed(1)} m out round the wall, ${inside} frames in it`)
  check(S.plans > 0 && S.ms / S.plans < 20, 'its plans are cheap', `${S.plans} plans, ${(S.ms / S.plans).toFixed(2)} ms and ${(S.frames / S.plans).toFixed(0)} frames each, ${(S.probes / S.plans).toFixed(0)} cells read`)
  // Heading straight for her beside a wall, she steps to its far side: it doesn't cut through while it has yet to plan again.
  const td = make(drakes.loot)
  t += 1000
  td.update(DT, t, WATCH, 1)
  const tc = td.drakes.get(home.key)
  Object.assign(wall, { x0: tc.x - 40, x1: tc.x + 40, z0: tc.z + 3, z1: tc.z + 3.8 })
  const you = { x: tc.x + 16, y: H + 1.6, z: tc.z + 0.5 }, lure = { kind: 'ruby', x: you.x, y: H + 1.2, z: you.z, by: null }
  let cut = 0
  for (let i = 0; i < 40 / DT; i++) {
    t += DT
    if (i === Math.round(4 / DT)) { you.x = tc.x + 2; you.z = tc.z + 7; lure.x = you.x; lure.z = you.z }
    td.update(DT, t, you, 1, { lures: [lure], feed: () => ({}) })
    if (inWall(tc.x, tc.z) || inWall(tc.x, tc.z + r)) cut++
  }
  check(cut === 0 && tc.live !== null, 'she steps to the far side of a wall it is beside, and it does not follow her through it', `${cut} frames in it`)
  Object.assign(wall, { x0: 0, x1: 0, z0: 0, z1: 0 })
  WALK.obstacleAt = () => null
}

console.log('\nin her way')
{
  // The shipped mesh at bind, head on +x: its standing shape holds haunch to head and leaves the thin tail out.
  const o = { x: 0, z: 0, r: 0 }
  let trunk = 0, trunkIn = 0, tail = 0, tailIn = 0
  for (const [x, , z] of restVertices(new URL(`../public/${DRAKE_URL}`, import.meta.url)).vertices) {
    const inside = shapeAt(x, z, 0, 0, 0, 1, STANDING, 0, o) !== null
    if (x >= -0.1 && x < 0.35) { trunk++; trunkIn += inside }
    if (x < -0.4) { tail++; tailIn += inside }
  }
  check(trunkIn >= 0.97 * trunk && tail > 0 && tailIn === 0, 'standing, the shipped body is in its shape and its tail tip is not', `${trunkIn}/${trunk} trunk, ${tailIn}/${tail} tail vertices`)
  const bd = make()
  run(bd, 0, 0.1, FAR, 1)
  const d = [...bd.drakes.values()][0], layer = bd.bodiesOf(bd.world)
  // Back along its length by 0.35 of it: inside the stand-in's rest box, past the standing shape's haunch.
  const along = (f, side = 0) => [d.x + d.k * (f * Math.cos(d.heading) + side * Math.sin(d.heading)), d.z + d.k * (side * Math.cos(d.heading) - f * Math.sin(d.heading))]
  const at = (p, skip = null, walk = undefined) => layer.bodyAt(p[0], p[1], 0, o, skip, walk) !== null
  check(at(along(0)) && at(along(-0.35)) && !at(along(0, 0.3)) && !at(along(0.6)), 'asleep, its rest pose turns her, and not a step past it')
  check(!at(along(0), d) && !bd.bodiesOf(null).bodyAt(d.x, d.z, 0, o) && !at(along(0), null, { level: () => false }), 'not for itself, another world, or another floor')
  d.rise = 1
  check(at(along(0.4)) && !at(along(-0.35)), 'standing, its body from haunch to head turns her, and its tail does not')
}

console.log('\nin caves')
{
  const OY = -2000
  const caves = [11, 12, 13, 14, 15, 16, 17, 18].map((seed) => planCave({ seed, entries: [{ x: 0, z: 0, dx: 1, dz: 0 }] }))
  let sites = 0, drakeSites = 0, worst = 0, spaced = true, wetOnes = 0
  for (const plan of caves) {
    const list = boneSites(plan)
    check(JSON.stringify(list) === JSON.stringify(boneSites(plan)), `seed ${plan.seed}: the same bones every time`, `${list.length} sites`)
    sites += list.length
    drakeSites += list.filter((s) => s.drake).length
    for (const s of list) {
      for (const t of list) if (t !== s && Math.hypot(t.x - s.x, t.z - s.z) < 2 * (RING_PER_M + 0.5) * 5) spaced = false
      if (wet(plan, s.x, s.y, s.z)) wetOnes++
      for (let k = 0; k < 24 && s.drake; k++) {
        const r = RING_PER_M * s.length * ((k % 3) + 1) / 3, a = k * 0.9
        const p = columnAt(plan.field, s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, s.y + 1.2)
        worst = Math.max(worst, p === null ? Infinity : Math.abs(p.floor - s.y))
      }
    }
  }
  check(sites >= 4 * caves.length && sites <= 6 * caves.length, 'a few bones to a cave', `${sites} in ${caves.length} caves`)
  check(Math.abs(drakeSites / sites - 0.5) <= 0.1, 'about as many drakes as skeletons', `${drakeSites} of ${sites}`)
  check(worst <= 0.6 && spaced && wetOnes === 0, 'each on dry, level floor its ring keeps to, apart from the rest', `${worst.toFixed(2)} m out of level at most`)
  const plan = caves[0]
  const list = boneSites(plan), site = list.find((s) => s.drake)
  const world = caveWorld(plan, OY, list, () => [0.05, 0.05, 0.05])
  check([...world.homes.keys()].every((k) => /^[a-z0-9:,-]{1,32}$/.test(k) && k.startsWith('bd:')), 'keyed as the room carries a drake\'s anchor', [...world.homes.keys()].join(' '))
  check(Math.abs(world.ground.heightAt(site.x, site.z) - (site.y + OY)) < 0.11, 'its ground the cave floor, at the cave\'s height')
  const cd = new BoneDrakes(new THREE.Scene(), { world, cards: new LitterCards(4096), loot: new Loot(), asset: makeAsset() })
  const ck = [...world.homes.values()].find((h) => h.i === site.i).key
  const eye = (up) => ({ x: site.x, y: site.y + OY + up, z: site.z })
  run(cd, 0, 2, eye(12), 0)
  check(cd.drakes.get(ck).wakeT === null, 'her eye on a floor over it does not wake it')
  run(cd, 2.05, 3, eye(1.6), 0)
  const cc = cd.drakes.get(ck)
  check(cc.wakeT !== null && cd.pending().some((a) => a[0] === ck && a[7] === 'wake'), 'her eye beside it, in the dark of the cave, wakes it and tells the room')
  run(cd, 3.05, 200, eye(1.6), 0)
  check(cc.rise === 1 && Number.isFinite(cc.y) && Math.abs(cc.y - (site.y + OY)) < 0.6, 'it walks the cave floor', `${(cc.y - OY).toFixed(2)} against ${site.y.toFixed(2)}`)
  // Her gem held out where its bones lay: it comes to her across the cave floor by its own pather there.
  const herAt = eye(1.6), lure = { lures: [{ kind: 'ruby', x: site.x + 1, y: herAt.y - 0.4, z: site.z, by: null }], feed: () => ({}) }
  const off = Math.hypot(cc.x - site.x, cc.z - site.z)
  let t = 200
  for (let i = 0; i < 60 / DT && !(cc.live !== null && cc.clip === 'idle' && i > 10); i++) cd.update(DT, t += DT, herAt, 0, lure)
  const caveGap = Math.hypot(cc.x - site.x, cc.z - site.z) - 0.5 * cc.size
  check(cc.live !== null && caveGap < LIVE.snoutM + 0.3 && world.pather.stats.plans > 0 && Math.abs(cc.y - (site.y + OY)) < 0.6, 'a gem draws it to her over the cave floor', `from ${off.toFixed(1)} m to ${caveGap.toFixed(2)} m snout to her, ${world.pather.stats.plans} plans`)
  cd.setWorld(overworld(bones, field, DRY, WALK))
  cd.update(DT, t + DT, FAR, 1)
  check(!cd.drakes.has(ck) && cd.drakes.size === bones.drakes.size, 'out of the cave, the overworld\'s are drawn and the cave\'s let go')
}

if (failures) {
  console.log(`\n${failures} bone drake check(s) failed`)
  process.exit(1)
}
console.log('\nall bone drake checks passed')
