// Node-side gates for a far calm wild strider's once-a-beat step and the glide that walks it between (wild-striders.js _doze, striders.js glide, litter-cards.js drift).
//
//   node scripts/check-strider-far.mjs
//
// What can go wrong without throwing: a far body stepped every frame again (the cost this exists to cut); a card that stops short of the step's spot and jumps there each second (the pool's reach shorter than the beat); a card and a pose that part, so a body taken near pops; a near body stepped once a second; a dozing puppet a beat behind the score, stalling as it dozes off, or snapping round once a beat.

import * as THREE from 'three'
import { getPropClock, setPropClock } from '../src/material.js'
import { CARD_DRIFT_S, LitterCards } from '../src/v2/render/litter-cards.js'
import { PropArena } from '../src/v2/render/prop-arena.js'
import { asCard, STRIDER, Striders } from '../src/v2/render/striders.js'
import { WILD, WildStriders } from '../src/v2/render/wild-striders.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}

const DT = 1 / 80, G = STRIDER.glide, V = 1.2, IDS = 8
// Heading toward +z: a body's forward is (cos h, -sin h).
const NORTH = -Math.PI / 2
const walk = { heightAt: () => 0, waterAt: () => null, obstacleAt: () => false }

/** A layer of real steps and real cards over flat open ground with no puppets to hand out, each body after its own `script(now)` in place of the score. */
function layer() {
  const lc = new LitterCards(64)
  const I = Object.create(Striders.prototype)
  Object.assign(I, {
    litterCards: lc, cardView: PropArena.over(lc.meshes, IDS, 'check-strider-far', { budget: lc.claim('check', IDS) }),
    cardIds: Array.from({ length: IDS }, (_, i) => IDS - 1 - i), tackPicture: -1, carded: new Set(), fading: [], dark: 0, starved: 0,
    puppets: [{ baked: false }], free: [], asset: { sizeM: 2, height: 2, gait: { walk: 1, run: 3 } }, k: 1, frame: 0, rank: 0, treading: [], said: [], clipS: { get: () => 1 }, walk,
  })
  for (let i = 0; i < IDS; i++) { I.cardView.addInstance(0); I.cardView.setVisibleAt(i, false) }
  I.picture = lc.addPicture({ kind: 'heading', cx: 0, cy: 1, hw: 1, hh: 1, drift: G })
  const S = Object.create(WildStriders.prototype)
  Object.assign(S, {
    inner: I, loaded: true, walk, live: new Map(), list: [], feet: { x: 0, z: 0 }, ridden: null, led: null, scars: new Map(), pats: new Map(), petters: [], struck: new Set(), bond: { grown: new Map() },
    ids: 0, maddened: false, walkV: 1, runV: 4, dur: { attack: 1, peck: 1, fidget: 1, sit: 1 }, now: 0, head: { x: 0, y: 1.6, z: 0 }, t: 0,
  })
  S._scan = S._chirp = S._owe = () => {}
  S.isTamed = S._singed = S._slashed = () => false
  S._scared = S._fish = () => null
  S._calmAt = (m, now, out) => Object.assign(out, m.script(now))
  S._step = function (m, dt, ...rest) {
    m.steps.push(dt)
    WildStriders.prototype._step.call(this, m, dt, ...rest)
    m.spot = { x: m.pose.x, z: m.pose.z }
  }
  S._theirs = (m) => { m.theirs++ }
  return { S, I, lc }
}

/** A body at (x, z) facing +z, after `script`. */
function body(S, key, x, z, script) {
  const m = S._body(key, { x, z }, 1, false)
  m.pose.heading = NORTH
  return Object.assign(m, { script, steps: [], spot: null, theirs: 0 })
}

/** Walks +z from (x, z0) at V until room time `until`, then stands. */
const ambler = (x, z0, until) => (now) => ({ seg: 0, x, z: z0 + V * Math.min(now, until), heading: NORTH, speed: now < until ? V : 0, act: now < until ? 'walk' : 'idle' })

/** One frame: the clocks on, the layer stepped and drawn. */
function frame(S) {
  S.t += DT
  setPropClock(S.t)
  S.update(DT, S.head, { x: S.head.x, y: 0, z: S.head.z }, [], S.t, [], [])
}

/** `m`'s card as the buffers have it, and where the card shader draws it now: its matrix walked on by its drift for the clamped age (litter-cards.js VERTEX_BODY). */
function card(I, lc, m) {
  const V4 = I.cardView, mat = V4.mat.slice(m.card * 16, m.card * 16 + 16), d = V4.drift.slice(m.card * 4, m.card * 4 + 4)
  const age = THREE.MathUtils.clamp(getPropClock() - d[3], 0, lc.mode[I.picture].w)
  return { mat, drift: d, x: mat[12] + d[0] * age, y: mat[13] + d[1] * age, z: mat[14] + d[2] * age }
}
const same = (a, b) => a.every((v, i) => v === b[i])

console.log('the pool')
{
  const { I, lc } = layer()
  const plain = lc.addPicture({ kind: 'fixed', cx: 0, cy: 0, hw: 1, hh: 1 })
  check(lc.mode[I.picture].w === G && lc.mode[plain].w === CARD_DRIFT_S, 'a picture carries its own drift reach, CARD_DRIFT_S unless it asks another', `${lc.mode[I.picture].w} s and ${lc.mode[plain].w} s`)
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }
  lc.material.onBeforeCompile(shader)
  check(/cAge = clamp\( uPropClock - aCardDrift\.w, 0\.0, cm\.w \)/.test(shader.vertexShader), 'and the shader walks a card on for its picture\'s reach')
  let threw = false
  try { lc.addPicture({ kind: 'fixed', cx: 0, cy: 0, hw: 1, hh: 1, drift: 0 }) } catch { threw = true }
  check(threw, 'a reach of zero is refused')
  const tinted = new LitterCards(8)
  for (let i = 0; i < 40; i++) tinted.addPicture({ kind: 'fixed', cx: 0, cy: 0, hw: 1, hh: 1, creature: i === 3 || i === 31 || i === 32 })
  check([...Array(40).keys()].filter((i) => (tinted.creatures[i >> 5] >>> (i & 31)) & 1).join() === '3,31,32', 'the pool knows which of its pictures are creatures, for the critter LOD tint to colour those alone')
}

console.log('a far calm strider')
{
  const { S, I, lc } = layer()
  const far = body(S, 'far', 80, 0, ambler(80, 0, 9)), near = body(S, 'near', 10, 0, ambler(10, 0, 9))
  // In: the far one gets its card and falls into its beat.
  for (let i = 0; i < 2.5 / DT; i++) frame(S)
  check(asCard(far) && far.glide !== null, 'past the puppets it is drawn as its card alone, gliding')
  check(near.card >= 0 && !asCard(near), 'one carded only for want of a puppet is not')
  far.steps.length = near.steps.length = 0
  const N = Math.round(4 / DT)
  let writes = 0, apart = 0, least = Infinity, most = 0, short = 0, aimed = 0
  let was = card(I, lc, far), z = far.spot.z, stepsWas = 0
  for (let i = 0; i < N; i++) {
    const before = far.pose.z
    frame(S)
    const c = card(I, lc, far), stepped = far.steps.length > stepsWas
    stepsWas = far.steps.length
    if (!same(c.mat, was.mat) || !same(c.drift, was.drift)) writes++
    if (stepped) {
      // The glide before it had a beat to reach the last step's spot; this one's start and drift reach this step's.
      short = Math.max(short, Math.abs(before + V * DT - z))
      aimed = Math.max(aimed, Math.hypot(c.mat[12] + c.drift[0] * G - far.spot.x, c.mat[14] + c.drift[2] * G - far.spot.z))
      z = far.spot.z
    }
    apart = Math.max(apart, Math.hypot(c.x - far.pose.x, c.y - far.pose.y, c.z - far.pose.z))
    least = Math.min(least, far.pose.z - before)
    most = Math.max(most, far.pose.z - before)
    was = c
  }
  check(far.steps.length >= 3 && far.steps.length <= 5 && far.steps.every((dt) => Math.abs(dt - G) < 2 * DT), 'is stepped once a STRIDER.glide beat, a beat ahead', `${far.steps.length} steps in ${N} frames, of ${far.steps.map((d) => d.toFixed(3)).join(', ')} s`)
  check(near.steps.length === N && near.steps.every((dt) => dt === DT), 'while the near one is stepped every frame', `${near.steps.length} steps`)
  check(least > 0.5 * V * DT && most < 1.5 * V * DT, 'between steps its pose walks on every frame at the score\'s pace', `${(least / DT).toFixed(3)} to ${(most / DT).toFixed(3)} m/s`)
  check(short < 2 * V * DT, 'and each glide ends on its step\'s spot', `${short.toFixed(4)} m short at most`)
  check(writes === far.steps.length, 'its card is written once a step and on no frame between', `${writes} writes`)
  check(aimed < 1e-4, 'at the glide\'s start, with the drift that carries it to the step\'s spot in STRIDER.glide s', `${aimed.toExponential(1)} m off`)
  check(apart < 1e-4, 'and the shader has the card where the pose is, every frame', `${apart.toExponential(1)} m apart at most`)
  const n = card(I, lc, near)
  check(n.drift[0] === 0 && n.drift[1] === 0 && n.drift[2] === 0 && Math.abs(n.mat[14] - near.pose.z) < 1e-4, 'the near one\'s card is posed by its matrix alone, with no drift')

  // Standing (the script stops at 9 s): a beat or two to arrive, then nothing to write.
  while (S.t < 12) frame(S)
  was = card(I, lc, far)
  writes = 0
  far.steps.length = 0
  for (let i = 0; i < 3 / DT; i++) {
    frame(S)
    const c = card(I, lc, far)
    if (!same(c.mat, was.mat) || !same(c.drift, was.drift)) writes++
    was = c
  }
  check(far.steps.length >= 2 && writes === 0 && Math.abs(far.pose.z - V * 9) < 0.06, 'standing at its spot it is still stepped and its card is not written at all', `${far.steps.length} steps, ${writes} writes, at z ${far.pose.z.toFixed(3)}`)
}

console.log('leaving the doze')
{
  const { S, I, lc } = layer()
  const m = body(S, 'far', 80, 0, ambler(80, 0, 99))
  for (let i = 0; i < 2.5 / DT; i++) frame(S)
  // Mid-glide she is suddenly beside it: no puppet to take it, so its card stays, off the far rung.
  while (!(m.glide && getPropClock() - m.glide.at > 0.3 && getPropClock() - m.glide.at < 0.6)) frame(S)
  S.head = { x: 70, y: 1.6, z: m.pose.z }
  let jump = 0
  m.steps.length = 0
  for (let i = 0; i < 40; i++) {
    const x = m.pose.x, z = m.pose.z
    frame(S)
    jump = Math.max(jump, Math.hypot(m.pose.x - x, m.pose.z - z))
  }
  const c = card(I, lc, m)
  check(!asCard(m) && m.glide === null && m.steps.length >= 39, 'come near mid-glide it is stepped every frame again', `${m.steps.length} steps in 40 frames`)
  check(jump < 0.1, 'from where the glide had it, with no jump', `${jump.toFixed(4)} m in a frame at most`)
  check(c.drift[0] === 0 && c.drift[2] === 0 && Math.hypot(c.mat[12] - m.pose.x, c.mat[14] - m.pose.z) < 1e-4, 'and its card is at its pose with the drift taken off')
}
{
  const { S } = layer()
  const m = body(S, 'far', 80, 0, ambler(80, 0, 99)), peers = body(S, 'peers', 90, 0, ambler(90, 0, 99))
  for (let i = 0; i < 2.5 / DT; i++) frame(S)
  m.state = 'flee'
  peers.by = 'them'
  S._step = (b) => { b.steps.push(0) }
  m.steps.length = 0
  for (let i = 0; i < 40; i++) frame(S)
  check(asCard(m) && m.glide === null && m.steps.length === 40, 'a far one no longer calm is stepped every frame', `${m.steps.length} steps in 40 frames`)
  check(asCard(peers) && peers.glide === null && peers.theirs === 40, 'and one live on a peer follows its anchors every frame', `${peers.theirs} in 40 frames`)
}
{
  const { S, I, lc } = layer()
  // The score puts it WILD.snap and more away at 4 s, which a step a beat ahead sees up to a beat early.
  const m = body(S, 'far', 80, 0, (now) => ({ seg: 0, x: 80, z: now < 4 ? 0 : WILD.snap + 10, heading: NORTH, speed: 0, act: 'idle' }))
  while (S.t < 3.9 - G) frame(S)
  let hops = 0
  for (let i = 0; i < (2 + G) / DT; i++) {
    const z = m.pose.z
    frame(S)
    if (m.pose.z - z > 1) hops++
  }
  const c = card(I, lc, m)
  check(hops === 1 && m.pose.z === WILD.snap + 10 && c.drift[2] === 0 && Math.abs(c.mat[14] - m.pose.z) < 1e-4, 'put outright past WILD.snap, it is there in one frame and not glided', `${hops} hop to z ${m.pose.z}`)
}

console.log('a calm puppet at WILD.doze')
{
  // Flat ground, a body 2 m long: tier 2 runs from about 18 to 36 m, the card past it.
  const { S } = layer()
  const m = body(S, 'mid', 25, 0, ambler(25, 0, 99))
  for (let i = 0; i < 2.5 / DT; i++) frame(S)
  m.steps.length = 0
  let off = 0
  for (let i = 0; i < 4 / DT; i++) {
    frame(S)
    off = Math.max(off, Math.abs(m.pose.z - m.script(S.t).z))
  }
  check(m.lod === WILD.doze && !asCard(m) && m.steps.length >= 3 && m.steps.length <= 5, 'dozes too, short of its card', `tier ${m.lod}, ${m.steps.length} steps in ${4 / DT} frames`)
  check(off < 0.01, 'and walks on the score, not a beat behind it', `${off.toFixed(4)} m off at most`)
}
{
  const { S } = layer()
  // Standing, it turns from north to east at 3 s.
  const m = body(S, 'mid', 25, 0, (now) => ({ seg: 0, x: 25, z: 0, heading: now < 3 ? NORTH : 0, speed: 0, act: 'idle' }))
  for (let i = 0; i < 2 / DT; i++) frame(S)
  let most = 0
  while (S.t < 5) {
    const h = m.pose.heading
    frame(S)
    most = Math.max(most, Math.abs(Math.atan2(Math.sin(m.pose.heading - h), Math.cos(m.pose.heading - h))))
  }
  check(Math.abs(m.pose.heading) < 1e-6 && most < (Math.PI / 2) * (2 * DT / G), 'turns across the beat, not at once', `${most.toFixed(4)} rad in a frame at most`)
}
{
  const { S } = layer()
  const m = body(S, 'mid', 25, 0, ambler(25, 0, 99))
  // She starts at tier 1, past WILD.see, and walks off: it is stepped every frame, then dozes.
  S.head = { x: 10, y: 1.6, z: 0 }
  for (let i = 0; i < 1 / DT; i++) frame(S)
  const per = m.steps.length
  // Over each 0.1 s, since the graze stepped every frame idles a frame now and then (it walks only once 5 cm behind).
  const W = Math.round(0.1 / DT), zs = []
  for (let i = 0; i < 3 / DT; i++) {
    S.head = { x: S.head.x - 0.05, y: 1.6, z: 0 }
    frame(S)
    zs.push(m.pose.z)
  }
  let least = Infinity
  for (let i = W; i < zs.length; i++) least = Math.min(least, (zs[i] - zs[i - W]) / (W * DT))
  check(per === 1 / DT && m.glide !== null && m.lod >= WILD.doze, 'one near is stepped every frame, and dozes once she has gone', `${per} steps in ${1 / DT} frames`)
  check(least > 0.75 * V, 'walking on as it dozes off, with no stall', `${least.toFixed(3)} m/s at least over 0.1 s`)
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
