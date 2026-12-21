// Node-side gate for handing things to the yetis and the dreapers (src/v2/render/beast-gifts.js): the real Hands of two players and the shipped yeti's skeleton and clips, with a relay of this file's own between them.
//
//   node scripts/check-beast-gifts.mjs

import * as THREE from 'three'
import { Hands } from '../src/v2/hands.js'
import { BEAST_GIFTS, BeastGifts, idOf, idParts } from '../src/v2/render/beast-gifts.js'
import { FEED, giftClips } from '../src/v2/render/arm-clips.js'
import { HANDOVER } from '../src/v2/render/handovers.js'
import { cloneBones } from '../src/v2/render/puppet.js'
import { Snowmen } from '../src/v2/render/snowmen.js'
import { Dreapers } from '../src/v2/render/dreapers.js'
import { boneAt, personRig } from './lib/people-rigs.mjs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}
const SIZE = 2, KEY = 'sn:a:1:0', DT = 1 / 60
const rig = await personRig('abominable-snowman')
rig.clips = rig.clips.filter((c) => c.name !== 'take')
giftClips(rig)

// --- the clips ----------------------------------------------------------------
{
  const arm = rig.arms.find((a) => a.side === 1), tip = arm.chain.at(-1)
  const [take] = boneAt(rig, 'take', 0.7, [tip])
  check(take.x > 0.35 && take.y > 0.55 && take.y < 0.85, 'taking, its left fist reaches out in front of its chest', take.toArray().map((v) => v.toFixed(2)).join(', '))
  const gaps = HANDOVER.bites.map((t) => { const [p] = boneAt(rig, 'feed', t, [tip]); return Math.hypot(p.x - 0.22, p.y - 0.73, p.z) })
  check(Math.max(...gaps) < 0.12, 'at every bite its fist is at its mouth', gaps.map((g) => g.toFixed(2)).join(', '))
}

// --- two players and a relay --------------------------------------------------
const walk = { heightAt: () => 0, normalAt: (x, z, eps, out = {}) => Object.assign(out, { x: 0, y: 1, z: 0 }) }
const water = { levelAt: () => null, flowAt: () => 0 }
const geo = new THREE.BoxGeometry(0.2, 0.2, 0.2).translate(0, 0.1, 0)
geo.setAttribute('aPropFade', new THREE.InstancedBufferAttribute(new Float32Array(4).fill(1), 1))
const material = new THREE.MeshBasicMaterial()
class Source {
  constructor() { this.spots = [] }
  dress() { return { geometry: geo, material } }
  pickAt(x, y, z, reach) {
    const t = this.spots.find((s) => Math.hypot(s.x - x, s.y - y, s.z - z) < reach + 0.1)
    return t ? { dist: 0, t, size: 0.2, x: t.x, y: t.y, z: t.z } : null
  }
  take({ t }) {
    this.spots.splice(this.spots.indexOf(t), 1)
    return { kind: t.kind, name: t.kind, size: 0.2, geometry: geo, material, attrs: {}, color: [1, 1, 1], scale: [1, 1, 1], stowable: true }
  }
}

// One beast at the origin on the shipped skeleton, as the layers show theirs.
class Beasts {
  constructor(host) {
    this.asset = rig
    this.host = host
    this.busy = false
    this.said = []
    this.c = { clip: 'idle', T: 0 }
    const copies = new Map(), root = cloneBones(rig.root, copies)
    this.root = root
    this.mixer = new THREE.AnimationMixer(root)
    this.puppet = { skeleton: { bones: [...copies.values()] }, group: { matrix: new THREE.Matrix4().makeScale(SIZE, SIZE, SIZE) }, baked: false }
    this.pose(0)
  }
  pose(now) {
    const clip = rig.clips.find((c) => c.name === this.c.clip), t = now - this.c.T
    this.mixer.stopAllAction()
    this.mixer.clipAction(clip).play()
    this.mixer.setTime(Math.max(0, Math.min(t, clip.duration - 0.001)) % clip.duration)
    this.root.updateMatrixWorld(true)
  }
  view() { return { key: KEY, c: this.c, layer: this, puppet: this.puppet, x: 0, y: 0, z: 0, size: SIZE, heading: 0, dy: 0 } }
  holders(into) { into.push(this.view()) }
  holder(key) { return key === KEY ? this.view() : null }
  wants(kind) { return kind !== 'ruby' }
  handsOff() { return this.busy }
  speaks() { return this.host }
  grasp(c, clip, T) { this.c.clip = clip; this.c.T = T }
  remark(c, what) { this.said.push(what) }
}

const KINDS = ['carrot', 'bone', 'sword', 'hob', 'ruby']
const IDS = ['aaaaaaaa-1111', 'bbbbbbbb-2222']
function room(roll) {
  const players = IDS.map((id, i) => {
    const hands = new Hands(new THREE.Scene(), { walk, water, haptic() {}, stow: () => true, thud() {}, splash() {}, douse() {}, eaten() {}, lit: () => true, rand: () => 0.5 })
    const src = new Source(), node = new THREE.Group(), out = [], bites = []
    hands.addSource(src, KINDS)
    hands.addHand('right', node)
    hands.tag = id.slice(0, 8)
    hands.sync = (e) => { if (e.type !== 'hold') out.push(e) }
    const layer = new Beasts(i === 0)
    const gifts = new BeastGifts({ layers: [layer], hands, net: { id, peers: new Map(IDS.filter((o) => o !== id).map((o) => [o, {}])) }, take: (l) => hands.giveLure(l), bite: () => bites.push(1), rand: () => roll })
    return { id, hands, src, node, out, layer, gifts, bites, lures: [] }
  })
  const r = { players, now: 100, lag: [], anchors: [] }
  r.run = (s, each = () => {}) => {
    for (let t = 0; t < s; t += DT) {
      r.now += DT
      for (const p of players) {
        for (const m of r.lag.filter((q) => q.to === p && q.at <= r.now)) m.go(p)
        r.lag = r.lag.filter((q) => q.to !== p || q.at > r.now)
        p.gifts.update(p.lures, r.now, DT)
        p.hands.update(DT, { x: 0, y: 1.6, z: 0, yaw: 0 })
        p.layer.pose(r.now)
        const heard = [], owed = []
        p.gifts.pending(owed)
        for (const e of p.out.splice(0)) heard.push((q) => { if (e.type === 'lift') q.hands.netLift(e.id); else q.hands.netLoose(e.id, e.slot, e.pose, e.state, e.vel) })
        for (const a of owed) { const wire = JSON.parse(JSON.stringify(a)); wire[8] = p.id; r.anchors.push(a); heard.push((q) => q.gifts.apply(wire, r.now)) }
        for (const q of players) if (q !== p) for (const go of heard) r.lag.push({ to: q, at: r.now + 0.1, go })
      }
      each()
    }
  }
  // Player `i` with a `kind` in hand, held at the beast's chest.
  r.hold = (i, kind) => {
    const p = players[i], arms = rig.arms.map((a) => p.gifts._bone(p.layer.view(), a.shoulder, new THREE.Vector3()))
    const at = arms[0].add(arms[1]).multiplyScalar(0.5)
    at.y -= HANDOVER.chestDown * SIZE
    p.node.position.copy(at)
    p.node.updateMatrixWorld(true)
    p.src.spots.push({ kind, x: at.x, y: at.y, z: at.z })
    p.hands.press('right', { x: 0, y: 1.6, z: 0, yaw: 0 })
    p.hands.update(DT, { x: 0, y: 1.6, z: 0, yaw: 0 })
    if (p.hands.holding('right')?.kind !== kind) throw new Error(`check-beast-gifts: her hand has no ${kind}`)
    const lure = [...p.hands.hands.values()][0].lure
    Object.assign(lure, { by: null, kind, x: at.x, y: at.y, z: at.z })
    p.lures = [lure]
  }
  return r
}
const fistGap = (p) => {
  const i = p.hands.loose[0]
  return i === undefined ? Infinity : p.gifts._bone(p.layer.view(), rig.arms.find((a) => a.side === 1).chain.at(-1), new THREE.Vector3()).distanceTo(i)
}

check(idOf(...idParts('0a0b0c0d-1z')) === '0a0b0c0d-1z', 'a room id survives the two numbers of an anchor')

// --- carried, then taken back -------------------------------------------------
{
  const r = room(0.99), [a, b] = r.players
  r.hold(0, 'bone')
  r.run(HANDOVER.holdS - 0.2)
  check(a.hands.holding('right') !== null && a.gifts.live.size === 0, 'held out short of 2 s, it is still hers')
  r.run(0.3)
  a.lures = []
  check(a.hands.holding('right') === null && a.gifts.live.get(KEY)?.act === 'hold', 'at 2 s the beast has it and means to carry it')
  r.run(3)
  check(fistGap(a) < 0.2 && fistGap(b) < 0.2, 'and both players see it in its fist', `${fistGap(a).toFixed(3)} and ${fistGap(b).toFixed(3)} m`)
  check(a.layer.said[0] === 'take' && b.layer.said[0] === 'take' && b.layer.c.clip === 'take' && Math.abs(a.layer.c.T - b.layer.c.T) < 1e-9, 'both saw it reach for it at the one time')
  const wire = r.anchors[0]
  check(/^[a-z0-9:,-]{1,32}$/.test(wire[0]) && /^[a-z]{1,12}$/.test(wire[7]) && wire.length <= 24 && wire[8] === null && Number.isInteger(wire[6]) && JSON.stringify(wire).length <= 256 && wire.slice(9).every(Number.isFinite), 'the anchor is one the relay passes on', JSON.stringify(wire))
  // The other player takes it out of the fist.
  const it = b.hands.loose[0]
  b.node.position.set(it.x, it.y, it.z)
  b.node.updateMatrixWorld(true)
  b.hands.press('right', { x: 0, y: 1.6, z: 0, yaw: 0 })
  r.run(0.5)
  check(b.hands.holding('right')?.kind === 'bone' && a.hands.loose.length === 0 && b.hands.loose.length === 0, 'the other player may take it out of the fist, and it is theirs alone')
  check(a.layer.said.at(-1) === 'robbed' && b.layer.said.at(-1) === 'robbed' && a.gifts.live.size === 0 && b.gifts.live.size === 0, 'the beast minds, for both')
  a.gifts.update([], r.now, DT)
  r.hold(0, 'bone')
  r.run(HANDOVER.holdS + 0.5)
  check(a.gifts.live.size === 0, 'and sulks: it takes nothing for a while')
  r.run(BEAST_GIFTS.sulkS)
  check(a.gifts.live.size === 1, 'then takes things again')
}

// --- let go at the end of its carrying ------------------------------------------
for (const [roll, act, s] of [[0.2, 'drop', BEAST_GIFTS.dropS], [0.99, 'hold', BEAST_GIFTS.carryS]]) {
  const r = room(roll), [a, b] = r.players
  r.hold(0, 'bone')
  r.run(HANDOVER.holdS + 0.1)
  a.lures = []
  const was = a.gifts.live.get(KEY)?.act
  r.run(s - 0.3)
  const kept = a.gifts.live.size + b.gifts.live.size
  r.run(4)
  const [x] = a.hands.loose, [y] = b.hands.loose
  check(was === act && kept === 2 && a.gifts.live.size + b.gifts.live.size === 0, `a thing it means to ${act} it lets go after ${s} s`)
  check(x?.state === 'still' && y?.state === 'still' && x.y < 0.3 && Math.hypot(x.x - y.x, x.y - y.y, x.z - y.z) < 0.02, 'and it lies on the ground in the one place for both, to be picked up', `${x?.state} ${y?.state}`)
}

// --- eaten --------------------------------------------------------------------
{
  const r = room(0.1), [a, b] = r.players
  r.hold(0, 'carrot')
  r.run(HANDOVER.holdS + 0.1)
  a.lures = []
  const sizes = new Set()
  r.run(FEED.s + 0.5, () => { if (b.hands.loose[0]) sizes.add(b.hands.loose[0].rec.scale[0].toFixed(2)) })
  check(a.layer.c.clip === 'feed' && b.layer.c.clip === 'feed' && sizes.size === HANDOVER.bites.length + 1, 'food goes down in bites', [...sizes].join(' '))
  check(a.bites.length === HANDOVER.bites.length && b.bites.length === HANDOVER.bites.length, 'heard by both')
  check(a.hands.loose.length === 0 && b.hands.loose.length === 0 && !a.layer.said.includes('robbed') && !b.layer.said.includes('robbed'), 'and is gone, with nobody taken for a thief')
  const g = room(0.1)
  g.hold(0, 'bone')
  g.run(HANDOVER.holdS + 0.1)
  check(g.players[0].gifts.live.get(KEY)?.act === 'drop', 'a bone is never eaten')
}

// --- what it never takes, and what makes it let go -------------------------------
for (const kind of ['sword', 'hob', 'ruby']) {
  const r = room(0.99)
  r.hold(0, kind)
  r.run(HANDOVER.holdS + 1)
  check(r.players[0].hands.holding('right')?.kind === kind, `a ${kind} stays in her hand`)
}
{
  const r = room(0.99), [a, b] = r.players
  r.hold(1, 'bone')
  r.run(HANDOVER.holdS + 1.5)
  b.lures = []
  check(a.gifts.live.size === 1 && b.gifts.live.size === 1, 'the other player gives it one')
  a.layer.busy = b.layer.busy = true
  r.run(3)
  check(a.gifts.live.size === 0 && b.gifts.live.size === 0 && a.hands.loose[0]?.state === 'still' && b.hands.loose[0]?.state === 'still', 'frightened, it lets go at once, for both')
}
{
  // The giver leaves with the thing still in the fist.
  const r = room(0.99), [a, b] = r.players
  r.hold(0, 'bone')
  r.run(HANDOVER.holdS + 1)
  r.players.splice(0, 1)
  b.gifts.net.peers.delete(a.id)
  r.run(BEAST_GIFTS.carryS + 3)
  check(b.gifts.live.size === 0 && b.hands.loose[0]?.state === 'still', 'the giver gone, whoever is left has it set down')
}

// --- the layers themselves --------------------------------------------------------
for (const [name, L] of [['Snowmen', Snowmen], ['Dreapers', Dreapers]]) {
  const missing = ['holders', 'holder', 'wants', 'handsOff', 'speaks', 'grasp', 'remark'].filter((m) => typeof L.prototype[m] !== 'function')
  check(missing.length === 0, `${name} can be given things`, missing.join(', '))
}

console.log(failures === 0 ? '\nall ok' : `\n${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
