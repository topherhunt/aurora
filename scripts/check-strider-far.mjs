// Node-side gates for a far calm wild strider's once-a-beat step and the glide that walks it between (wild-striders.js _doze, striders.js glide).
//
//   node scripts/check-strider-far.mjs
//
// What can go wrong without throwing: a far body stepped every frame again (the cost this exists to cut); a marionette that stops short of the step's spot and jumps there each second; a near body stepped once a beat. And a strider with no silhouette for its ward rune, which leaves every runebook in the castles blank.

import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { getPropClock, setPropClock } from '../src/material.js'
import { CARD_DRIFT_S, LitterCards } from '../src/v2/render/litter-cards.js'
import { FAR } from '../src/v2/render/critters.js'
import { STRIDER, Striders } from '../src/v2/render/striders.js'
import { WILD, WildStriders } from '../src/v2/render/wild-striders.js'
import { TEX_SIZE } from '../src/textures.js'
import { RUNES } from '../src/v2/castles/wards.js'
import { buildRuneAtlas } from '../src/v2/render/rune-atlas.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}

const DT = 1 / 80, G = STRIDER.glide, V = 1.2, IDS = 8
// Heading toward +z: a body's forward is (cos h, -sin h).
const NORTH = -Math.PI / 2
const walk = { heightAt: () => 0, waterAt: () => null, obstacleAt: () => false }

/** Drawn as its marionette and nothing else. */
const asFar = (m) => m.puppet !== null && m.lod === FAR && m.puppet.to === FAR

/** A puppet that only remembers what it was asked. */
const puppet = () => ({
  group: new THREE.Group(), current: { timeScale: 1 }, to: -1, steps: 0, done: false, tint: new THREE.Color(), tack: undefined, solver: { look: {} }, meshes: [{ geometry: null }], actions: new Map(),
  show(t) { this.to = t }, play() {}, plant() {}, unplant() {}, release() {}, feet: [], planted: false, plantHeading: 0, step() { this.steps++ },
})

/** A layer of real steps over flat open ground, each body after its own `script(now)` in place of the score. */
function layer() {
  const I = Object.create(Striders.prototype)
  const puppets = Array.from({ length: IDS }, puppet)
  Object.assign(I, {
    batch: new THREE.Group(), dark: 0, starved: 0, puppets, free: puppets.slice(),
    asset: { sizeM: 2, height: 2, gait: { walk: 1, run: 3 } }, k: 1, frame: 0, rank: 0, treading: [], said: [], clipS: { get: () => 1 }, walk, paddleHz: 1,
  })
  const S = Object.create(WildStriders.prototype)
  Object.assign(S, {
    inner: I, loaded: true, walk, assets: { bare: { tiers: [null] }, full: { tiers: [null] } }, live: new Map(), list: [], feet: { x: 0, z: 0 }, ridden: null, led: null, scars: new Map(), pats: new Map(), petters: [], struck: new Set(), bond: { grown: new Map() },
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
  return { S }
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

/** Where `m`'s body is drawn. */
const drawnAt = (m) => new THREE.Vector3().setFromMatrixPosition(m.puppet.group.matrix)

console.log('the pool')
{
  const lc = new LitterCards(64)
  const long = lc.addPicture({ kind: 'heading', cx: 0, cy: 1, hw: 1, hh: 1, drift: G })
  const plain = lc.addPicture({ kind: 'fixed', cx: 0, cy: 0, hw: 1, hh: 1 })
  check(lc.mode[long].w === G && lc.mode[plain].w === CARD_DRIFT_S, 'a picture carries its own drift reach, CARD_DRIFT_S unless it asks another', `${lc.mode[long].w} s and ${lc.mode[plain].w} s`)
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
  const { S } = layer()
  const far = body(S, 'far', 80, 0, ambler(80, 0, 9)), near = body(S, 'near', 10, 0, ambler(10, 0, 9))
  for (let i = 0; i < 2.5 / DT; i++) frame(S)
  check(asFar(far) && far.glide !== null, 'past the switch it is drawn as its marionette, gliding')
  check(near.lod === 0 && near.puppet.to === 0 && near.glide === null, 'one near is its mesh')
  far.steps.length = near.steps.length = 0
  far.puppet.steps = 0
  const N = Math.round(4 / DT)
  let apart = 0, least = Infinity, most = 0, short = 0
  let z = far.spot.z, stepsWas = 0
  for (let i = 0; i < N; i++) {
    const before = far.pose.z
    frame(S)
    // The glide before it had a beat to reach the last step's spot.
    if (far.steps.length > stepsWas) { short = Math.max(short, Math.abs(before + V * DT - z)); z = far.spot.z }
    stepsWas = far.steps.length
    apart = Math.max(apart, drawnAt(far).distanceTo(far.pose))
    least = Math.min(least, far.pose.z - before)
    most = Math.max(most, far.pose.z - before)
  }
  check(far.steps.length >= 3 && far.steps.length <= 5 && far.steps.every((dt) => Math.abs(dt - G) < 2 * DT), 'is stepped once a STRIDER.glide beat, a beat ahead', `${far.steps.length} steps in ${N} frames, of ${far.steps.map((d) => d.toFixed(3)).join(', ')} s`)
  check(near.steps.length === N && near.steps.every((dt) => dt === DT), 'while the near one is stepped every frame', `${near.steps.length} steps`)
  check(least > 0.5 * V * DT && most < 1.5 * V * DT, 'between steps its pose walks on every frame at the score\'s pace', `${(least / DT).toFixed(3)} to ${(most / DT).toFixed(3)} m/s`)
  check(short < 2 * V * DT, 'and each glide ends on its step\'s spot', `${short.toFixed(4)} m short at most`)
  check(far.puppet.steps === N && apart < 1e-9, 'and its body is animated and drawn where the pose is on every frame', `${far.puppet.steps} of ${N} frames`)

  // Standing (the script stops at 9 s): a beat or two to arrive, then it stays.
  while (S.t < 12) frame(S)
  far.steps.length = 0
  for (let i = 0; i < 3 / DT; i++) frame(S)
  check(far.steps.length >= 2 && Math.abs(far.pose.z - V * 9) < 0.06, 'standing at its spot it is still stepped, and stays there', `${far.steps.length} steps, at z ${far.pose.z.toFixed(3)}`)
}

console.log('leaving the doze')
{
  const { S } = layer()
  const m = body(S, 'far', 80, 0, ambler(80, 0, 99))
  for (let i = 0; i < 2.5 / DT; i++) frame(S)
  // Mid-glide she is suddenly beside it.
  while (!(m.glide && getPropClock() - m.glide.at > 0.3 && getPropClock() - m.glide.at < 0.6)) frame(S)
  S.head = { x: 70, y: 1.6, z: m.pose.z }
  let jump = 0
  m.steps.length = 0
  for (let i = 0; i < 40; i++) {
    const x = m.pose.x, z = m.pose.z
    frame(S)
    jump = Math.max(jump, Math.hypot(m.pose.x - x, m.pose.z - z))
  }
  check(m.lod === 0 && m.puppet.to === 0 && m.glide === null && m.steps.length >= 39, 'come near mid-glide it is stepped every frame again', `${m.steps.length} steps in 40 frames`)
  check(jump < 0.1, 'from where the glide had it, with no jump', `${jump.toFixed(4)} m in a frame at most`)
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
  check(asFar(m) && m.glide === null && m.steps.length === 40, 'a far one no longer calm is stepped every frame', `${m.steps.length} steps in 40 frames`)
  check(asFar(peers) && peers.glide === null && peers.theirs === 40, 'and one live on a peer follows its anchors every frame', `${peers.theirs} in 40 frames`)
}
{
  const { S } = layer()
  // The score puts it WILD.snap and more away at 4 s, which a step a beat ahead sees up to a beat early.
  const m = body(S, 'far', 80, 0, (now) => ({ seg: 0, x: 80, z: now < 4 ? 0 : WILD.snap + 10, heading: NORTH, speed: 0, act: 'idle' }))
  while (S.t < 3.9 - G) frame(S)
  let hops = 0
  for (let i = 0; i < (2 + G) / DT; i++) {
    const z = m.pose.z
    frame(S)
    if (m.pose.z - z > 1) hops++
  }
  check(hops === 1 && m.pose.z === WILD.snap + 10, 'put outright past WILD.snap, it is there in one frame and not glided', `${hops} hop to z ${m.pose.z}`)
}

console.log('just past the switch')
{
  const { S } = layer()
  const m = body(S, 'mid', 45, 0, ambler(45, 0, 99))
  for (let i = 0; i < 2.5 / DT; i++) frame(S)
  m.steps.length = 0
  let off = 0
  for (let i = 0; i < 4 / DT; i++) {
    frame(S)
    off = Math.max(off, Math.abs(m.pose.z - m.script(S.t).z))
  }
  check(asFar(m) && m.steps.length >= 3 && m.steps.length <= 5, 'it dozes too', `tier ${m.lod}, ${m.steps.length} steps in ${4 / DT} frames`)
  check(off < 0.01, 'and walks on the score, not a beat behind it', `${off.toFixed(4)} m off at most`)
}
{
  const { S } = layer()
  // Standing, it turns from north to east at 3 s.
  const m = body(S, 'mid', 45, 0, (now) => ({ seg: 0, x: 45, z: 0, heading: now < 3 ? NORTH : 0, speed: 0, act: 'idle' }))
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
  const m = body(S, 'mid', 45, 0, ambler(45, 0, 99))
  // She starts inside the switch, past WILD.see, and walks off: it is stepped every frame, then dozes.
  S.head = { x: 20, y: 1.6, z: 0 }
  for (let i = 0; i < 1 / DT; i++) frame(S)
  const per = m.steps.length
  // Over each 0.1 s, since the graze stepped every frame idles a frame now and then (it walks only once 5 cm behind).
  const W = Math.round(0.1 / DT), zs = []
  for (let i = 0; i < 3 / DT; i++) {
    S.head = { x: S.head.x - 0.1, y: 1.6, z: 0 }
    frame(S)
    zs.push(m.pose.z)
  }
  let least = Infinity
  for (let i = W; i < zs.length; i++) least = Math.min(least, (zs[i] - zs[i - W]) / (W * DT))
  check(per === 1 / DT && m.glide !== null && m.lod === FAR, 'one near is stepped every frame, and dozes once she has gone', `${per} steps in ${1 / DT} frames`)
  check(least > 0.75 * V, 'walking on as it dozes off, with no stall', `${least.toFixed(3)} m/s at least over 0.1 s`)
}

console.log('the strider\'s ward rune')
{
  // The real layer over a one-bone body, and a camera that sees white; the other nine pictures are already taken.
  globalThis.ImageData = class { constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4) } }
  const drawn = []
  globalThis.document = { createElement: () => ({ getContext: () => ({ putImageData() {}, drawImage: (...a) => drawn.push(a) }) }) }
  const renderer = { xr: { enabled: false }, getRenderTarget: () => null, setRenderTarget() {}, getClearColor: (c) => c, getClearAlpha: () => 0, setClearColor() {}, clear() {}, render() {}, readRenderTargetPixels: (...a) => a[5].fill(255) }
  const root = new THREE.Bone(), geo = new THREE.BoxGeometry(1, 1, 1), n = geo.getAttribute('position').count
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4), 4))
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4))
  geo.computeBoundingSphere()
  const inner = new Striders(new THREE.Scene(), { walk })
  inner.asset = { root, skeleton: new THREE.Skeleton([root]), tiers: [geo], clips: [new THREE.AnimationClip('idle', 1, [])], map: new THREE.Texture(), span: 1, width: 1, height: 1, sizeM: 1 }
  const px = new Uint8Array(TEX_SIZE * TEX_SIZE * 4).fill(255), shot = { runePicture: px }
  const world = {
    litterCards: { pixels: () => px }, propTextures: { image: { data: { subarray: () => px } } }, frogs: shot, crabs: { cardPicture: 0 }, dragons: shot, castles: { cardPicture: 1 },
    wildlife: { species: ['hare', 'stag', 'fox'].map((key) => ({ key, ...shot })) }, wildStriders: { inner },
  }
  check(buildRuneAtlas(world) === null, 'there is no rune atlas until the strider is photographed')
  inner.photographRune(renderer)
  const atlas = buildRuneAtlas(world)
  check(atlas !== null && drawn.length === RUNES.length, 'its photograph completes the atlas, a picture in every cell', `${drawn.length} of ${RUNES.length}`)
  let threw = false
  try { buildRuneAtlas({ ...world, crabs: {} }) } catch { threw = true }
  try { buildRuneAtlas({ ...world, wildStriders: { inner: {} } }); threw = false } catch {}
  check(threw, 'a layer that no longer has a picture is refused, not waited for')
}

// A field named like a method hides it, and nothing says so until something calls the method: the ambience's bodies(), say, once the GLB is in.
for (const [file, C] of [['striders', Striders], ['wild-striders', WildStriders]]) {
  const fields = [...readFileSync(new URL(`../src/v2/render/${file}.js`, import.meta.url), 'utf8').matchAll(/this\.(\w+) = /g)].map((m) => m[1])
  const hidden = fields.filter((f) => typeof Object.getOwnPropertyDescriptor(C.prototype, f)?.value === 'function')
  check(fields.length > 5 && hidden.length === 0, `no field of ${C.name} hides a method of its own`, hidden.join())
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
