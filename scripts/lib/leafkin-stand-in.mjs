// A stand-in for the loaded leafkin and for hands.js, for the gates that step leafkin without a scene (check-villagers.mjs, check-house-host.mjs).

import * as THREE from 'three'
import { ARM_CLIPS } from '../../src/v2/render/arm-clips.js'
import { CRITTER_GLB } from '../../src/v2/render/critters.js'
import { LOD_TIERS } from '../../src/v2/render/villagers.js'
import { readGlb } from '../../tools/creatures/apply-rig-edit.mjs'

// --- a stand-in asset: a slab on a skeleton of a spine and two legs, the shipped clips and numbers ---------
const { json } = readGlb(new URL(`../../public/${CRITTER_GLB.leafkin}`, import.meta.url))
export const biped = json.scenes[json.scene ?? 0].extras.biped
// Where the stand-in's idle-sit holds its body over its own floor, as a fraction of its height: the shipped leafkin's seated underside (villagers.js seatY) measures 0.189. FOOT_M is how far a sitter's feet may then hang off the ground or sink into it -- the last centimetres a seated foot IK would take (design/30-leafkin.md).
export const SEAT = 0.19
export const FOOT_M = 0.06
// arm-clips.js leafkinClips, for a body without its arms.
export const GIFT_CLIPS = [['take', ARM_CLIPS.take.s], ['munch', ARM_CLIPS.munch.s], ['boast', 1.6], ['offer', 3.2]]
export function makeAsset() {
  const root = new THREE.Bone()
  root.name = 'tripoRoot'
  const spine = new THREE.Bone()
  spine.name = 'Spine'
  spine.position.set(0, 0.5, 0)
  root.add(spine)
  const bones = [root, spine]
  const legs = []
  for (const [side, sz] of [['L', 1], ['R', -1]]) {
    const hip = new THREE.Bone()
    hip.name = `Hip${side}`
    hip.position.set(0, biped.height * 0.55, sz * biped.width * 0.3)
    const knee = new THREE.Bone()
    knee.name = `Knee${side}`
    knee.position.set(biped.height * 0.1, -biped.height * 0.27, 0)
    const foot = new THREE.Bone()
    foot.name = `Foot${side}`
    foot.position.set(-biped.height * 0.1, -biped.height * 0.26, 0)
    root.add(hip)
    hip.add(knee)
    knee.add(foot)
    bones.push(hip, knee, foot)
    legs.push({ id: side, chain: [hip.name, knee.name, foot.name] })
  }
  // The left forearm, held out, and the head: what a handed thing is posed on.
  const left = biped.arms.find((a) => a.side === 1)
  for (const [name, x, y, z] of [[left.elbow, 0.1, 0.05, -0.2], [left.chain.at(-1), 0.3, 0.1, -0.2], [biped.head.at(-1), 0, 0.25, 0]]) {
    const b = new THREE.Bone()
    b.name = THREE.PropertyBinding.sanitizeNodeName(name)
    b.position.set(x, y, z)
    spine.add(b)
    bones.push(b)
  }
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()))
  const tiers = Array.from({ length: LOD_TIERS }, (_, k) => {
    const g = new THREE.BoxGeometry(biped.span, biped.height, biped.width, LOD_TIERS - k, 1, 1).translate(0, biped.height / 2, 0)
    const n = g.getAttribute('position').count
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4))
    return g
  })
  const clips = json.animations.map((a) => {
    const dur = Math.max(...a.samplers.map((s) => json.accessors[s.input].max[0]))
    const tracks = [new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, dur], [0, 0, 0, 1, 0, 0, 0, 1])]
    // The hold lifts the whole slab a seat's height, so what the sitter is set down by is a real measurement off a real pose.
    const lift = SEAT * biped.height
    if (a.name === 'idle-sit') tracks.push(new THREE.VectorKeyframeTrack('tripoRoot.position', [0, dur], [0, lift, 0, 0, lift, 0]))
    return new THREE.AnimationClip(a.name, dur, tracks)
  })
  for (const [name, s] of GIFT_CLIPS) clips.push(new THREE.AnimationClip(name, s, [new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, s], [0, 0, 0, 1, 0, 0, 0, 1])]))
  return { root, skeleton, tiers, clips, map: null, extras: biped, ...biped, legs }
}

/** A stand-in for hands.js: carriers that log what each is asked, and a ground of loose things. */
export function fakeHands() {
  const h = { loose: [], tag: null, carriers: 0, lifted: [], log: [] }
  h.carry = (owner) => {
    h.carriers++
    let n = 0
    const say = (what) => () => { h.log.push([what, owner]) }
    return { count: () => n, add: () => { n++ }, clear: () => { n = 0 }, place: say('place'), grip: say('grip'), scatter: say('scatter'), release: () => { h.carriers--; h.log.push(['release', owner]) } }
  }
  h.lift = (item) => { h.loose.splice(h.loose.indexOf(item), 1); h.lifted.push(item) }
  // Her hands: the mushrooms she holds, as hands.js lures has them, and those a villager took.
  h.held = []
  h.eaten = []
  h.eatLure = (lure) => { const i = h.held.indexOf(lure); if (i < 0) return false; h.held.splice(i, 1); h.eaten.push(lure); return true }
  // Things handed over (hands.js entrust, letFall, lift, netLift), `tag` this client's name in the room or null alone.
  h.n = 0
  h.falls = []
  h.gone = []
  h.entrust = (slot, x, y, z, q, id = h.tag === null ? null : `${h.tag}-${(h.n++).toString(36)}`) => {
    const item = { rec: { kind: slot.kind, size: 0.1, scale: [1, 1, 1] }, off: new THREE.Vector3(), r: 0.05, q: new THREE.Quaternion().copy(q), x, y, z, state: 'grip', netId: id }
    h.loose.push(item)
    if (id !== null) h.sent?.({ type: 'loose', id, kind: slot.kind, x, y, z })
    return item
  }
  h.letFall = (item, mine, vx = 0, vy = 0, vz = 0) => { item.state = 'fall'; h.falls.push({ item, mine, v: [vx, vy, vz] }) }
  h.netLift = (id) => { const i = h.loose.findIndex((o) => o.netId === id); if (i >= 0) h.gone.push(h.loose.splice(i, 1)[0]) }
  h.take = (lure) => { const i = h.held.indexOf(lure); if (i < 0) return null; h.held.splice(i, 1); return { slot: { kind: lure.kind }, x: lure.x, y: lure.y, z: lure.z, q: new THREE.Quaternion() } }
  return h
}
