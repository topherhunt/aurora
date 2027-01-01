// Node-side gates for handing things to the townsfolk and the castle folk (src/v2/render/handovers.js), on the shipped people's own bones.
//
//   node scripts/check-handovers.mjs
//
// What can go wrong without throwing: an arm that reaches anywhere but out or to the mouth, a thing taken too soon, too late, twice or by the wrong person, a food at the mouth handed over as well as fed, a peer who sees another ending, or a line that is not there for some thing she can hold.
import * as THREE from 'three'
import { personRigs, boneAt } from './lib/people-rigs.mjs'
import { cloneBones } from '../src/v2/render/puppet.js'
import { TOWNSFOLK, Townsfolk } from '../src/v2/render/townsfolk.js'
import { ARM_CLIPS } from '../src/v2/render/arm-clips.js'
import { KIND as BOW } from '../src/v2/archery.js'
import { KIND as FLAREGUN } from '../src/v2/flaregun.js'
import { KIND as FLINT } from '../src/v2/flint.js'
import { Handovers, HANDOVER as H } from '../src/v2/render/handovers.js'
import { SHOP } from '../src/v2/talk/trade.js'
import { CastleFolk } from '../src/v2/render/castle-folk.js'
import { TRADES } from '../src/v2/layers/trades.js'
import { MUSHROOMS } from '../src/v2/eating.js'
import { newMemory, thanksFor, person } from '../src/v2/dialogue/talk.js'
import { Cast } from '../src/v2/dialogue/cast.js'
import { islandCasts } from './lib/casts.mjs'
import { itemOf } from '../src/v2/dialogue/game.js'
import { ITEMS, GIFT } from '../src/v2/dialogue/book/goods.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}
const rigs = await personRigs()

// Its own frame: +X ahead, +Y up, -Z its left; in parts of its height.
for (const a of rigs) {
  const l = a.arms.find((x) => x.side === 1), k = 1 / a.height
  const fist = (clip, t) => { const [e, w] = boneAt(a, clip, t, [l.elbow, l.wrist]); return w.clone().addScaledVector(w.clone().sub(e).normalize(), 0.07 * a.height).multiplyScalar(k) }
  const rest = fist('idle', 0), out = fist('take', H.to), eat = H.bites.map((t) => fist('munch', t)), mouth = new THREE.Vector3(0.1, TOWNSFOLK.meal.mouthUp, 0)
  check(out.x > rest.x + 0.15 && out.y > 0.55 && out.y < 0.8 && fist('munch', H.to).distanceTo(out) < 0.02, `${a.name} reaches out in front of its chest as the thing gets to it`, `${out.x.toFixed(2)} ahead, ${out.y.toFixed(2)} up`)
  check(eat.every((p) => p.distanceTo(mouth) < 0.12), `${a.name} has its fist by its mouth at every bite`, eat.map((p) => p.distanceTo(mouth).toFixed(2)).join(' '))
}
check(H.bites.at(-1) < ARM_CLIPS.munch.s && H.thankS < ARM_CLIPS.take.s, 'the bites and the thanks come within their clips')

/** A town street with people `ids` a row along z, all facing +X, drawn on the shipped bones; and one client's Handovers over it. */
function street(ids, { rand = () => 0.99 } = {}) {
  const T = Object.create(Townsfolk.prototype)
  const asset = rigs[0], index = (n) => asset.names.indexOf(THREE.PropertyBinding.sanitizeNodeName(n))
  asset.names ??= []
  if (!asset.names.length) asset.root.traverse((b) => { if (b.isBone) asset.names.push(b.name) })
  const l = asset.arms.find((x) => x.side === 1), r = asset.arms.find((x) => x.side === -1)
  const body = { durations: Object.fromEntries(asset.clips.map((c) => [c.name, c.duration])), gait: { walk: 1.2, run: 3.5 }, wrist: index(r.wrist), elbow: index(r.elbow), left: { wrist: index(l.wrist), elbow: index(l.elbow) }, shoulders: [index(l.shoulder), index(r.shoulder)] }
  Object.assign(T, { bodies: TRADES.bodies.map(() => body), walk: { heightAt: () => 0, crossed: () => false, obstacleAt: () => null }, dread: [], screamed: [], fed: new Map(), ate: [], outbox: [], offer: { lure: null, c: null, t: 0 }, inside: null, now: 0, road: new Map(), _shove() {} })
  const people = ids.map((id, i) => {
    const copies = new Map(), root = cloneBones(asset.root, copies), mixer = new THREE.AnimationMixer(root), group = new THREE.Group()
    const all = [...copies.values()], bones = asset.names.map((n) => all.find((b) => b.name === n))
    const puppet = { baked: false, group, skeleton: { bones } }
    const c = { id, fedKey: `2:${id}`, grow: 1, red: false, body: 0, k: 1, size: 1.7, pace: 1, graph: null, x: 0, z: i * 3, y: 0, px: 0, pz: i * 3, py: 0, heading: 0, ph: 0, hop: 0, phop: 0, mount: null, job: null, state: 'stand', clip: 'idle', cue: 0, gcue: 0, saddle: null, flee: null, greet: null, hand: null, storm: null, lag: false, stuck: 0, hidden: false, cool: Infinity, puppet, pose: { x: 0, y: 0, z: i * 3, heading: 0, k: 1, speed: 0, clip: 'idle', hop: 0, held: -1 } }
    c.draw = () => {
      const clip = c.pose.clip, from = c.hand?.clip ? c.pose.from : 0
      mixer.stopAllAction()
      mixer.clipAction(asset.clips.find((q) => q.name === clip)).play()
      mixer.setTime(Math.min(from, body.durations[clip] - 1e-3))
      root.updateMatrixWorld(true)
      group.matrix.compose(new THREE.Vector3(c.pose.x, c.pose.y, c.pose.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.pose.heading), new THREE.Vector3().setScalar((c.size * c.grow) / asset.height))
    }
    c.draw()
    return c
  })
  T.shown = people
  T.alive = new Map([[2, { life: { all: people } }]])
  const taken = [], bites = []
  const hands = {
    carriers: 0, byKind: new Map([['carrot', {}], ['mushroom', {}], ['ruby', {}], ['sword', {}], ['stick', {}], ['hob', {}]]), gave: null,
    dressed: (slot) => ({ ...slot, size: 0.2, scale: [1, 1, 1] }),
    carry() { hands.carriers++; const items = []; hands.items = items; return { add(rec) { const it = { rec, q: new THREE.Quaternion() }; items.push(it); return it }, release() { hands.carriers--; items.length = 0 } } },
    peerGave: () => hands.gave, items: [],
  }
  const layer = new Handovers({ folk: T, hands, rand, bite: (x, y, z) => bites.push({ x, y, z }), take: (lure) => { taken.push(lure); lure.gone = true; return { rec: lure.rec, slot: lure.rec, hand: 'right', x: lure.x, y: lure.y, z: lure.z, q: new THREE.Quaternion() } } })
  const s = { T, hands, layer, people, taken, bites, t: 0, feet: { x: 1.2, y: 0, z: 0 }, thanks: [], sent: [] }
  s.run = (sec, lures = [], each = () => {}) => {
    for (let i = 0, n = Math.round(sec * 60); i < n; i++) {
      s.t += 1 / 60
      T.now = s.t
      const held = lures.filter((l) => !l.gone)
      for (const c of people) { T._pose(c, 1, { x: 100, z: 100 }, s.t, 1 / 60); c.draw() }
      layer.update(held, s.t, 1 / 60, s.feet)
      layer.drain(s.thanks)
      layer.pending(s.sent)
      each()
    }
  }
  return s
}
const at = (c, up, ahead = 0.15, side = 0) => ({ x: c.pose.x + ahead, y: c.pose.y + c.size * up, z: c.pose.z + side })
const lure = (rec, p, by = null) => ({ by, kind: rec.kind, rec, ...p })
const CHEST = 0.62

{
  const s = street([7, 8]), [c, other] = s.people, attrs = { aSkin: [4] }, l = lure({ kind: 'ruby', attrs }, at(c, CHEST))
  s.run(H.holdS - 0.1, [l])
  check(s.taken.length === 0 && c.hand !== null && c.hand.clip === null, 'held at the chest 1.9 s, they have stopped for it but not taken it')
  s.run(0.2, [l])
  check(s.taken.length === 1 && c.hand.clip === 'take' && other.hand === null, 'at 2 s they reach out and take it, and no one else does')
  let gap = Infinity
  s.run(H.to + 0.1, [l], () => { const it = s.hands.items[0]; if (it) gap = Math.min(gap, s.layer._bone({ c, res: null, keep: null }, s.T.bodies[0].left.wrist, new THREE.Vector3()).distanceTo(it)) })
  check(gap < 0.25, 'the thing ends up in their fist', `${gap.toFixed(2)} m from the wrist`)
  s.run(ARM_CLIPS.take.s, [l])
  check(s.thanks.length === 1 && s.thanks[0].key === '2:7' && s.thanks[0].kind === 'ruby' && s.thanks[0].attrs === attrs && s.thanks[0].mine, 'they thank her once, for the very thing she gave', JSON.stringify(s.thanks))
  check(c.hand === null && s.hands.carriers === 0 && s.bites.length === 0 && s.sent.length === 1, 'then it is put away, they go on, and the room was told once')
  check(s.T.fed.size === 0, 'a ruby is not eaten')
}
{
  const s = street([7]), [c] = s.people
  const wrist = s.layer._bone({ c, res: null, keep: null }, s.T.bodies[0].left.wrist, new THREE.Vector3())
  s.run(H.holdS + 0.1, [lure({ kind: 'ruby' }, { x: wrist.x, y: wrist.y - 0.05, z: wrist.z })])
  check(s.taken.length === 1, 'held at their hand it is taken as well')
}
{
  const s = street([7]), [c] = s.people, l = lure({ kind: 'ruby' }, at(c, CHEST))
  s.run(1.5, [l]); s.run(0.1); s.run(1.5, [l])
  check(s.taken.length === 0, 'drawn back between, the 2 s begin again')
  s.run(0.1)
  check(c.hand === null, 'and drawn back for good, they go on')
  s.run(4, [lure({ kind: 'ruby' }, at(c, CHEST, 1))])
  check(s.taken.length === 0, 'a thing held a metre off is not handed over')
  s.run(4, [lure({ kind: 'hob' }, at(c, CHEST))])
  check(s.taken.length === 0, 'a hob is not given away')
}
{
  const went = [...Object.keys(SHOP), BOW, FLINT, FLAREGUN, 'key', 'lit stick', 'stick'].filter((what) => {
    const s = street([7]), [c] = s.people, rec = what === 'lit stick' ? { kind: 'stick', lit: true } : { kind: what, lit: false }
    s.hands.byKind.set(rec.kind, {})
    s.run(H.holdS + 1, [{ ...lure(rec, at(c, CHEST)), lit: rec.lit }])
    return s.taken.length > 0
  })
  check(went.join() === 'stick', 'what she must hold the grip to drop is never taken from her hand: shop goods, the bow, the flint, the gun, a key, a lit torch', `taken: ${went.join(', ')}`)
}
{
  const s = street([7]), [c] = s.people
  s.T.feed = (l) => { l.gone = true; return l.rec }
  const l = lure({ kind: 'carrot' }, at(c, TOWNSFOLK.meal.mouthUp, 0.1))
  s.run(H.holdS + 0.5, [l])
  check(s.taken.length === 0 && c.hand === null, 'a food at the mouth is fed to them, not handed over')
}
{
  let eaten = 0, n = 200, seed = 1
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const s = street([7], { rand }), [c] = s.people
  for (let i = 0; i < n; i++) { s.layer._give(lure({ kind: 'carrot' }, at(c, CHEST)), { key: '2:7', c, res: null, keep: null }, s.feet); if (s.layer.live.get('2:7').meal) eaten++ }
  check(H.eats === 0.5 && Math.abs(eaten / n - 0.5) < 0.12, 'about half the food is eaten on the spot', `${eaten} of ${n}`)
}
{
  const mine = street([7], { rand: () => 0 }), theirs = street([7]), [c] = mine.people, [d] = theirs.people
  const rec = { kind: 'mushroom', name: 'parasol' }, l = lure(rec, at(c, CHEST)), seen = lure(rec, at(d, CHEST), 'peer')
  mine.run(H.holdS + 0.05, [l]); theirs.run(H.holdS + 0.05, [seen])
  check(d.hand !== null && theirs.taken.length === 0, 'a peer\'s client stops them for it too, and does not take it itself')
  const a = mine.sent[0].slice()
  check(/^[a-z0-9:,-]{1,32}$/.test(a[0]) && /^[a-z]{1,12}$/.test(a[7]) && a[8] === null && a.length >= 9 && a.length <= 24 && a.slice(9).every(Number.isFinite) && JSON.stringify(a).length <= 256, 'the message is one the relay passes', JSON.stringify(a))
  a[8] = 'peer'
  theirs.hands.gave = { slot: rec, x: seen.x, y: seen.y, z: seen.z, q: new THREE.Quaternion() }
  theirs.layer.apply(a, theirs.t)
  let small = 1
  theirs.run(ARM_CLIPS.munch.s + 0.1, [], () => { const it = theirs.hands.items[0]; if (it) small = Math.min(small, it.rec.scale[0]) })
  mine.run(ARM_CLIPS.munch.s + 0.1)
  check(small < 0.3 && theirs.bites.length === H.bites.length && mine.bites.length === H.bites.length, 'both see it eaten bite by bite', `down to ${small.toFixed(2)}, ${theirs.bites.length} bites`)
  check(mine.T.fed.has('2:7') && JSON.stringify([...mine.T.fed]) === JSON.stringify([...theirs.T.fed]), 'and it does the same to them on both', JSON.stringify([...theirs.T.fed]))
  check(theirs.thanks.length === 1 && !theirs.thanks[0].mine && theirs.thanks[0].r === mine.thanks[0].r, 'the thanks is the same line on both, and the peer\'s client knows it is not for its own player')
  theirs.layer.apply(a, theirs.t)
  theirs.run(0.2)
  check(theirs.thanks.length === 1 && theirs.layer.live.size === 0, 'heard again after, it is not played again')
  const late = street([7])
  late.layer.apply(a, a[1] + ARM_CLIPS.munch.s + 4)
  check(late.layer.live.size === 0 && late.T.fed.has('2:7'), 'one who comes late finds them the size the meal made them')
  const unseen = street([7])
  unseen.t = a[1]
  unseen.layer.apply(a, a[1])
  unseen.run(1)
  check(unseen.thanks.length === 1 && unseen.thanks[0].kind === null && unseen.hands.carriers === 0, 'one who never saw the thing still sees it taken')
}

// A castle's servant, in a keep turned 0.7 and set down far from the origin, by the same layer.
{
  const s = street([]), yaw = 0.7, body = s.T.bodies[0], F = Object.create(CastleFolk.prototype), asset = rigs[0]
  const copies = new Map(), root = cloneBones(asset.root, copies), all = [...copies.values()], bones = asset.names.map((n) => all.find((b) => b.name === n)), mixer = new THREE.AnimationMixer(root)
  const inner = new THREE.Group(), obj = new THREE.Group(), group = new THREE.Group(), played = []
  inner.position.set(500, 20, -300); inner.rotation.y = yaw
  inner.add(obj)
  obj.position.set(4, 0, 2)
  group.matrixAutoUpdate = false
  group.matrix.makeScale(1.7 / asset.height, 1.7 / asset.height, 1.7 / asset.height)
  const puppet = { baked: false, group, skeleton: { bones }, tint: new THREE.Color(), show() {}, step() {}, play(clip, cue, from) { played.push(clip); puppet.at = [clip, from] } }
  const p = { spec: { who: 'servant', body: 'shepherd', x: 4, y: 0, z: 2, h: 0, clip: 'idle' }, obj, puppet, b: body, clip: 'idle', cue: 0, lod: 0, size: 1.7, pose: { x: 0, y: 0, z: 0, heading: 0 }, grow: 1, hand: null, fed: {}, scared: null, red: false, site: { seed: 9, yaw }, greet: null, held: false, storm: null, off: false, peer: null, wire: 'kf:9:i0', fedKey: 'kf:9:i0', gestureUntil: 0, torch: null }
  const cast = { site: p.site, people: [p], home: null, folk: {} }
  Object.assign(p, { leg: null, house: null, base: 0, out: 0 })
  Object.assign(F, { inner, outer: { visible: false }, cast, her: { x: 503, y: 21.5, z: -300 }, people: () => s.T, tint() {}, talking: new Set(), outbox: [] })
  s.layer.castle = () => F
  const run = (sec, lures = []) => { for (let i = 0; i < Math.round(sec * 60); i++) {
    s.run(1 / 60, lures.filter((l) => !l.gone))
    F._step(cast, 1 / 60, s.t)
    const [clip, from] = puppet.at ?? ['idle', 0]
    puppet.at = [clip, from + 1 / 60]
    mixer.stopAllAction(); mixer.clipAction(asset.clips.find((q) => q.name === clip)).play(); mixer.setTime(Math.min(from, body.durations[clip] - 1e-3))
    root.updateMatrixWorld(true); inner.updateMatrixWorld(true)
  } }
  run(0.1)
  s.feet = { x: p.pose.x, y: p.pose.y, z: p.pose.z + 1.2 }
  const l = lure({ kind: 'ruby' }, { x: p.pose.x, y: p.pose.y + 1.7 * CHEST, z: p.pose.z + 0.15 })
  run(1.2, [l])
  check(p.hand !== null && Math.cos(p.pose.heading) < 0.1 && Math.sin(p.pose.heading) < -0.95 && s.taken.length === 0, 'a castle servant stops and turns to a thing held out', `heading ${p.pose.heading.toFixed(2)}`)
  run(1.2, [l])
  run(0.3)
  const wrist = s.layer._bone(s.layer._find('kf:9:i0'), body.left.wrist, new THREE.Vector3()), it = s.hands.items[0]
  check(s.taken.length === 1 && it !== undefined && wrist.distanceTo(it) < 0.25, 'and takes it into their own fist', it && `${wrist.distanceTo(it).toFixed(2)} m from the wrist`)
  check(/^[a-z0-9:,-]{1,32}$/.test(s.sent[0][0]), 'by a key the relay passes', s.sent[0][0])
  run(ARM_CLIPS.take.s)
  check(s.thanks.length === 1 && s.thanks[0].key === 'kf:9:i0' && p.hand === null && Math.abs(obj.rotation.y - 0) < 1e-6, 'thanks her, and goes back to their work')
  s.layer.apply([s.sent[0][0], s.t, 503, 20, -300, 0, 0, 'scare', 'peer', 1, 1.5, 0], s.t)
  run(ARM_CLIPS.munch.s + 1)
  check(played.includes('munch') && p.storm !== null && p.grow > 1 && obj.scale.x === p.grow, 'a meal a peer gave that frightens them sends them off, and one that swells them does', `x${p.grow.toFixed(2)}`)
}

// Words for every thing she can hand over, from every kind of person.
{
  const { towns, castles } = await islandCasts(), casts = towns.map((d) => new Cast(d)), keeps = castles.map((d) => new Cast(d)), mem = newMemory()
  let lines = 0
  const bad = []
  const sceneIn = (cast) => keeps.includes(cast) ? { place: 'castle', at: { x: 0, z: 0 }, hour: 'day', weather: 'clear', hurt: false, world: { tree: 'none', doors: 'none', missing: false, dragon: false, strider: false, carved: false, trespass: false, wards: 'shut', unlocked: false } } : ({ place: 'street', at: cast.places.square, hour: 'day', weather: 'clear', hurt: false, world: { tree: 'none', doors: 'none', missing: false, dragon: false, strider: false, carved: false } })
  for (const cast of [...casts, ...keeps]) for (const w of Object.values(cast.people).filter((p) => !p.guest).map((p) => p.id)) for (const i of [null, ...Object.keys(ITEMS)]) for (const again of [false, true]) for (const hung of i === 'wreath' ? [false, true] : [false]) {
    try { const l = thanksFor(cast, w, i, { mem, scene: sceneIn(cast), mine: false, hung, again, r: 0.99 }); if (l.text && !/[{}]/.test(l.text)) lines++; else bad.push(`${i}: ${l.text}`) } catch (e) { bad.push(`${i}: ${e.message}`) }
  }
  check(bad.length === 0 && lines > 100, 'everyone has words for every thing, the book\'s or not', bad.length ? [...new Set(bad)].slice(0, 4).join(' / ') : `${lines} lines`)
  const [cast] = casts, scene = sceneIn(cast), [w] = cast.grown(), was = person(mem, w).regard
  thanksFor(cast, w, 'carrot' in ITEMS ? 'carrot' : null, { mem, scene, mine: false, hung: false, again: false, r: 0 })
  const peer = person(mem, w).regard
  thanksFor(cast, w, null, { mem, scene, mine: true, hung: false, again: false, r: 0 })
  const repeats = casts.flatMap((k) => k.grown().map((id) => thanksFor(k, id, null, { mem, scene: sceneIn(k), mine: false, hung: false, again: true, r: 0 }).text))
  check(repeats.every((t) => /another|more|already/i.test(t)), 'given one thing on another they say so, whatever it is', [...new Set(repeats)].join(' / '))
  check(peer === was && person(mem, w).regard > was, 'her own gift warms them to her, and a peer\'s does not', `${was}, ${peer}, ${person(mem, w).regard}`)
  check(MUSHROOMS.every((m) => itemOf('mushroom', m) === null || itemOf('mushroom', m) === m) && itemOf('no such thing') === null && GIFT.common, 'a mushroom goes by its name, and a thing the book lacks by none')
}

console.log(failures ? `\n${failures} failing` : '\nall ok')
process.exit(failures ? 1 : 0)
