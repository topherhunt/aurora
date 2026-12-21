// Node-side gates for the flames a spark leaves (src/v2/render/wildfire.js): lighting, dimming, the big-and-charred third flame, the spread, and a peer's copy.
//
//   node scripts/check-wildfire.mjs
//
// What can go wrong without throwing: a spark in open air that lights nothing versus one on a tree that does not; a flame that never dies; an object whose own flames keep relighting it, so it burns forever; a third flame that does not char the tree, or chars it again on the fourth; flames that spread from a peer's copy and double on every machine; a torch that burns past the slot cap.

import { Wildfire, JET_CAP, IGNITE_S, TOUCH_STEP_S, LIFE_S, BURN_S, BIG_GROW, FADE_S, SPREAD_STEP_S, levelAt } from '../src/v2/render/wildfire.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}

const scene = { add() {} }
const stub = () => {
  const placed = []
  return { placed, group: null, count: 0, place: (i, x, y, z, o) => { placed[i] = { x, y, z, ...o } }, update() {}, dispose() {} }
}
let charred
const tree = (x, z, extra = {}) => ({ key: `tree:${x},${z}`, kind: 'tree', x, y: 0, z, radius: 0.3, height: 6, char: () => { charred.push(`tree:${x},${z}`) }, ...extra })
const world = (objs) => (x, y, z, r) => objs.filter((o) => Math.hypot(o.x - x, o.z - z) < r + o.radius + 0.01)
const make = (objs, rng = () => 0.99) => { charred = []; const flames = stub(); const torches = stub(); return { w: new Wildfire(scene, world(objs), { rng, flames, torches }), flames, torches } }

console.log('lighting')
{
  const { w } = make([tree(0, 0)])
  check(w.spark(5, 1, 5, 0) === null && w.count === 0, 'a spark in open air lights nothing')
  check(w.spark(0.35, 1, 0, 0) !== null && w.count === 1, 'a spark at a trunk lights a flame')
  w.spark(0.35, 1.2, 0, 0)
  check(w.count === 2 && charred.length === 0, 'the same tree lit twice burns two flames, uncharred')
}

console.log('dimming')
{
  const { w, flames } = make([tree(0, 0)], () => 0.5)
  w.spark(0.35, 1, 0, 0)
  const die = w.list[0].die
  check(die >= LIFE_S[0] && die <= LIFE_S[1], 'a flame lasts five to ten seconds', die.toFixed(2))
  w.update(0.016, 1, [])
  const risen = flames.placed[0].height
  w.update(0.016, die - FADE_S / 2, [])
  check(flames.placed[0].height < risen && flames.placed[0].height > 0, 'a dying flame has shrunk but burns')
  w.update(0.016, die + 0.1, [])
  check(w.count === 0 && flames.count === 0, 'the flame is gone after its life and the draw count follows')
  check(levelAt({ born: 0, die: 10 }, 0) === 0 && levelAt({ born: 0, die: 10 }, 5) === 1, 'a flame rises in from nothing')
}

console.log('the third flame')
{
  const { w, flames } = make([tree(0, 0)], () => 0.5)
  w.spark(0.35, 1, 0, 0); w.spark(0.35, 1.3, 0, 0)
  const small = (w.update(0.016, 1, []), flames.placed[0].height)
  w.spark(0.35, 1.6, 0, 1)
  check(charred.length === 1, 'three flames char the tree')
  const end = w.burns.get('tree:0,0')
  check(end === 15 && w.list.every((f) => f.big && f.die === end), 'all three turn big and burn to the tree\'s end, BURN_S from its first flame', String(end))
  w.update(0.016, 3, [])
  check(flames.placed[0].height > small * (BIG_GROW - 0.2), 'a big flame is drawn bigger', `${small.toFixed(3)} -> ${flames.placed[0].height.toFixed(3)}`)
  w.spark(0.35, 2, 0, 3)
  check(charred.length === 1, 'a fourth flame does not char it again')
  w.update(0.016, end + 0.1, [])
  check(w.count === 0, 'the big flames are out at the tree\'s end')
  check(w.spark(0.35, 1, 0, end + 1) === null && w.count === 0, 'a burnt-out tree never lights again')
}

console.log('a fire goes out')
{
  // Three trees in reach of each other, every spread roll a hit: each burns once and the fire is out by the last one's end.
  const { w } = make([tree(0, 0), tree(0.8, 0), tree(0, 0.8)], () => 0.0)
  w.spark(0.35, 1, 0, 0)
  let t = 0, most = 0
  while (t < 3 * BURN_S[1] + 5) { t += 0.1; w.update(0.1, t, []); most = Math.max(most, w.count) }
  check(most >= 3 && w.count === 0, 'flames that keep spreading among a few trees still all die out', `peak ${most}`)
}

console.log('spread')
{
  const a = tree(0, 0), b = tree(0.8, 0), far = tree(6, 0)
  let roll = 0
  const { w } = make([a, b, far], () => (roll === 0 ? 0.0 : 0.5))
  w.spark(0.35, 1, 0, 0)
  roll = 1
  w.update(SPREAD_STEP_S, 1, [])
  check(w.count === 1, 'no chance roll, no spread')
  roll = 0
  const made = []
  w.onLight = (f) => made.push(f)
  w.update(SPREAD_STEP_S, 2, [])
  check(w.count >= 2 && made.length >= 1, 'a low roll lights a second flame', String(w.count))
  check(w.list.every((f) => f.key !== far.key), 'flames never jump to an object out of range')
  check(made.every((f) => f.local), 'spread flames are reported for the net')
}

console.log('a peer\'s flame')
{
  const { w } = make([tree(0, 0)], () => 0.0)
  const f = w.remote(0.35, 1, 0, 6, 0)
  check(f && f.key === 'tree:0,0' && !f.local, 'a peer\'s flame finds its tree and is not local')
  let lit = 0
  w.onLight = () => lit++
  w.update(SPREAD_STEP_S * 3, 1, [])
  check(w.count === 1 && lit === 0, 'a peer\'s flame never spreads here')
}

console.log('torches')
{
  const { w, flames, torches } = make([])
  w.update(0.016, 0, [{ x: 1, y: 2, z: 3, phase: 0 }, { x: 4, y: 5, z: 6, phase: 1 }])
  check(torches.count === 2 && torches.placed[1].x === 4 && flames.count === 0, 'a torch tip is drawn as a flame in the torches\' own draw')
  let threw = false
  try { w.update(0.016, 0, Array.from({ length: 9 }, () => ({ x: 0, y: 0, z: 0, phase: 0 }))) } catch { threw = true }
  check(threw, 'more torches than slots is refused, not dropped')
}

console.log('a torch held to a flammable')
{
  const run = (w, tip, seconds, t0 = 0) => {
    let t = t0
    for (let i = 0; i < seconds * 60; i++) { t += 1 / 60; w.update(1 / 60, t, tip ? [tip] : []) }
    return t
  }
  const onTrunk = { x: 0.35, y: 1, z: 0, phase: 0 }
  const lit = (w) => w.list.filter((f) => f.target).length

  const a = make([tree(0, 0)])
  run(a.w, onTrunk, IGNITE_S - 0.5)
  check(lit(a.w) === 0, 'a tip in touch under two seconds lights nothing')
  run(a.w, onTrunk, 1, IGNITE_S - 0.5)
  check(lit(a.w) === 1, 'a tip held in touch for two seconds lights the tree')

  const b = make([tree(0, 0)])
  const t = run(b.w, onTrunk, IGNITE_S - 0.5)
  const t2 = run(b.w, { x: 3, y: 1, z: 0, phase: 0 }, TOUCH_STEP_S * 1.2, t)
  run(b.w, onTrunk, TOUCH_STEP_S * 1.1, t2)
  check(lit(b.w) === 0, 'pulling the tip away for a touch step resets the wait')

  const far = make([tree(0, 0)])
  run(far.w, { x: 0.6, y: 1, z: 0, phase: 0 }, IGNITE_S * 2)
  check(lit(far.w) === 0, 'a tip a hand\'s width off the bark is not in touch')

  const c = make([tree(0, 0)])
  run(c.w, onTrunk, IGNITE_S * 2 + 0.5)
  check(lit(c.w) === 2, 'a tip left in touch lights another flame every two seconds')
  const sent = []
  const d = make([tree(0, 0)])
  d.w.onLight = (f) => sent.push(f)
  run(d.w, onTrunk, IGNITE_S + 0.5)
  check(sent.length === 1 && sent[0].local, 'a torch-lit flame is reported for the net')
}

console.log('a dragon\'s breath')
{
  const { w, flames } = make([tree(2, 0), tree(4, 0), tree(6, 0), tree(0, 4)])
  const sent = []
  w.onLight = (f) => sent.push(f)
  const ahead = (x, y, z) => Math.abs(z) < 1
  const lit = w.scorch(0, 1.5, 0, 12, ahead, 2, 0)
  const keys = w.list.map((f) => f.key).sort()
  check(lit === 2 && keys.join(' ') === 'tree:2,0 tree:4,0', 'it lights as many as it may of the things in its flame, the nearest first, and none beside it', keys.join(' '))
  check(sent.length === 2 && sent.every((f) => f.local), 'each reported for the net, once')
  const jet = (i) => ({ x: i, y: 1, z: 0, along: { x: 1, y: 0, z: 0 }, height: 2, radius: 0.5, phase: i })
  const before = w.count
  w.update(0.016, 0.5, [], undefined, [jet(0), jet(1), jet(2)])
  check(w.count === before && flames.count === w.list.length + 3 && flames.placed[flames.count - 1].along.x === 1, 'its tongues are drawn after the fires\' flames in the same draw, each along its own way, and are not fires')
  w.update(0.016, 0.6, [], undefined, Array.from({ length: JET_CAP + 20 }, (_, i) => jet(i)))
  check(flames.count === w.list.length + JET_CAP, `no more than JET_CAP ${JET_CAP} of them`)
  w.update(0.016, 0.7, [])
  check(flames.count === w.list.length, 'and they are gone with the breath')
}

if (failures) { console.log(`\n${failures} FAILED`); process.exit(1) }
console.log('\nall ok')
