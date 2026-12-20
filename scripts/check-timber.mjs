// Node-side gate for the felled trees (src/v2/timber.js), two clients in one room: chopped, dragged, loaded on a sleigh, taken off, raised, slid.
//
//   node scripts/check-timber.mjs

import { buildTreeBank } from '../src/props/tree-bank.js'
import { setUnits, box, worldOf, lean, chopsNeeded, boxCentre } from '../src/v2/felling.js'
import { Lasting } from '../src/v2/lasting.js'
import { Sleighs } from '../src/v2/sleighs.js'
import { Timber } from '../src/v2/timber.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

const u = buildTreeBank({ billboard: false }).tiers[0].geometries[0].userData.tree
setUnits([{ name: 'pine', height: u.height, crownBase: u.firstBranchHeight, crownRadius: u.crownWidth / 2, trunkRadius: u.trunkDiameter / 2, profile: { y: u.trunkProfile.y, radius: u.trunkProfile.radius } }])

let ms = 1_000_000
const DT = 1 / 60
const ground = (x, z) => 5 + 0.05 * x
const stores = []
const helpers = { n: 0 }
const client = (id) => {
  const store = new Lasting(() => ms)
  stores.push(store)
  const sleighs = new Sleighs({ store, playerId: id, groundAt: ground, topAt: ground, wallAt: () => false, stemAt: () => false, present: () => true, leadOf: () => null, ownsDeer: () => false, snowAt: () => true })
  const timber = new Timber({ store, me: id, sleighs, groundAt: ground, helpers: () => helpers.n })
  return { id, store, sleighs, timber, hand: null, heard: [] }
}
const step = (cs, s, dt = DT) => {
  for (let t = 0; t < s; t += dt) {
    ms += dt * 1000
    for (const c of cs) {
      c.sleighs.update(dt)
      c.heard.push(...c.timber.update(dt, c.hand).map((e) => e.type))
      c.store.flush((list) => { for (const o of stores) if (o !== c.store) o.merge(JSON.parse(JSON.stringify(list))); return true })
    }
  }
}
const a = client('a'), b = client('b')
const both = [a, b]
const gap = () => Math.hypot(...['x', 'y', 'z'].map((k) => a.timber.trees.get(key).pose[k] - b.timber.trees.get(key).pose[k]))

const key = 'k1_k2'
const look = { variant: 0, scale: 3 / u.height, stretch: 1, yaw: 0.7 }
const wild = [{ key, x: 2, z: 3, ground: ground(2, 3), look }]
const swing = (c, y = 0.8) => c.timber.strike(wild, [2 - 1, ground(2, 3) + y, 3], [2 + 1, ground(2, 3) + y, 3])

console.log('\n-- chopping --')
check(a.timber.strike(wild, [2 - 1, 8, 5], [2 + 1, 8, 5]) === null, 'a stroke past the trunk is a miss')
const n = chopsNeeded(look)
let last = null
for (let i = 0; i < n; i++) { last = swing(i % 2 ? b : a); step(both, 0.1) }
check(last.felled && n === 5, 'a 3 m pine falls at its fifth chop, whoever chops', `${n}`)
check(a.timber.trees.has(key) && b.timber.trees.has(key), 'both know it is felled')
check(a.timber.chops(key).marks.length === 1 && a.timber.chops(key).marks[0].size > 0.12 * 1.9, 'one mark, grown by each hit', `${a.timber.chops(key).marks[0].size.toFixed(3)} m`)
check(swing(a) === null, 'a felled tree takes no more chops')
step(both, 0.3)
check(a.timber.pickNear(2, ground(2, 3) + 1, 3, 0.3) === null, 'no one can hold a falling tree')
step(both, 4)
check(['crack', 'land'].every((e) => a.heard.includes(e) && b.heard.includes(e)), 'both hear it crack and land', b.heard.join(' '))
check(gap() < 1e-6, 'it lies in one place for both')

console.log('\n-- dragging --')
const at = (c, along) => worldOf(c.timber.trees.get(key).pose, 0, along * box(look).length, 0, c.timber.trees.get(key).shrink)
let g = at(a, 0.2)
const hit = a.timber.pickNear(...g, 0.1)
check(hit !== null && hit.part === 'trunk', 'a hand at the trunk finds the trunk')
check(a.timber.pickNear(...at(a, 0.95), 0.1)?.part === 'tip', 'and at the tip, the tip')
a.timber.take(hit)
a.hand = { x: g[0], z: g[2] }
const held = () => worldOf(a.timber.trees.get(key).pose, 0, 0.3 * box(look).length, 0)[0]
const from = { ...a.timber.trees.get(key).pose }, from0 = held()
step(both, 1)
check(Math.hypot(a.timber.trees.get(key).pose.x - from.x, a.timber.trees.get(key).pose.z - from.z) < 0.05, 'held still, it stays')
a.hand = { x: g[0] + 1, z: g[2] }
step(both, 0.25)
const early = held() - from0
step(both, 4)
const late = held() - from0
check(early < 0.35 && late > 0.8 && late < 1.3, 'it follows the hand, late and heavy', `${early.toFixed(2)} m, then ${late.toFixed(2)} m`)
check(gap() < 0.05, 'the other player sees it dragged', `${gap().toFixed(3)} m apart`)
a.timber.release()
step(both, 2)
check(a.timber.trees.get(key).sim === null && gap() < 0.01, 'let go, it comes to rest for both')

console.log('\n-- the sleigh --')
const c0 = boxCentre(look, a.timber.trees.get(key).pose)
b.sleighs.spawn('s:one', c0[0] + 1.5, c0[2], 0)
step(both, 2)
g = at(b, 0.2)
b.timber.take(b.timber.pickNear(...g, 0.1))
b.hand = { x: g[0], z: g[2] }
step(both, 0.2)
let t = 0
for (; t < 20 && b.timber.trees.get(key).data[0] !== 'load'; t += 0.1) { b.hand.x += 0.05; step(both, 0.1) }
check(b.timber.trees.get(key).data[0] === 'load' && b.timber.grip === null, 'its middle over the bed, it goes on the sleigh', `${t.toFixed(1)} s`)
step(both, 2.5)
const onBed = (c) => { const s = c.sleighs.get('s:one'), m = boxCentre(look, c.timber.trees.get(key).pose, c.timber.trees.get(key).shrink); return Math.hypot(m[0] - s.d.x, m[2] - s.d.z) }
check(onBed(a) < 0.4 && onBed(b) < 0.4 && gap() < 0.02, 'snug on the bed for both', `${onBed(a).toFixed(2)} m, ${gap().toFixed(3)} m apart, shrunk to ${a.timber.trees.get(key).shrink.toFixed(2)}`)
check(a.timber.trees.get(key).shrink < 1, 'shrunk to fit')
check(a.sleighs.cargoOf('s:one') !== null, 'the sleigh knows its cargo')
g = at(a, 0.2)
a.timber.take(a.timber.pickNear(...g, 0.1))
a.hand = { x: g[0], z: g[2] }
step(both, 0.6)
check(a.timber.trees.get(key).data[0] === 'lie' && a.timber.trees.get(key).shrink < 1, 'taken hold of, it stays small over the bed')
for (t = 0; t < 20 && a.timber.trees.get(key).sim?.shrink !== 1; t += 0.1) { a.hand.x -= 0.05; step(both, 0.1) }
step(both, 1.5)
check(a.timber.trees.get(key).shrink > 0.98 && b.timber.trees.get(key).shrink > 0.9 && a.heard.includes('sprang'), 'pulled off, it springs back to full size', `${t.toFixed(1)} s`)
a.timber.release()
step(both, 3)
check(a.timber.trees.get(key).data[0] === 'lie', 'and lies by the sleigh')

console.log('\n-- raising --')
g = at(a, 0.95)
a.timber.take(a.timber.pickNear(...g, 0.1))
a.hand = { x: g[0], z: g[2] }
step(both, 1)
g = at(b, 0.95)
b.timber.take(b.timber.pickNear(...g, 0.3))
b.hand = { x: g[0], z: g[2] }
step(both, 4)
const tilted = (c) => lean(c.timber.trees.get(key).pose).theta
check(a.timber.trees.get(key).data[0] === 'rise' && tilted(a) > 1, 'two lift it only a little', `${tilted(a).toFixed(2)} rad`)
helpers.n = 1
step(both, 3)
b.timber.release()
helpers.n = 0
step(both, 8)
check(a.timber.trees.get(key).data[0] === 'stand' && tilted(b) < 0.02, 'a third raises it, and past the start it stands up by itself')
check(b.heard.includes('stood') && a.heard.includes('stood'), 'both are told it stands')
const p = a.timber.trees.get(key).pose
check(Math.abs(p.y - ground(p.x, p.z)) < 1e-3, 'its cut foot is on the ground')
step(both, 2)
check(a.timber.trees.get(key).still && b.timber.trees.get(key).still, 'it is a standing tree for both')

console.log('\n-- sliding --')
a.timber.release()
step(both, 0.2)
b.timber.take(b.timber.pickNear(p.x, p.y + 0.3, p.z, 0.2))
b.hand = { x: p.x, z: p.z }
step(both, 0.2)
b.hand.x += 0.8
const x0 = p.x
step(both, 5)
b.timber.release()
step(both, 3)
const q = a.timber.trees.get(key).pose
check(q.x - x0 > 0.6 && q.x - x0 < 1.1 && Math.abs(q.y - ground(q.x, q.z)) < 0.01 && gap() < 0.01, 'held by the trunk it slides, its foot on the ground', `${(q.x - x0).toFixed(2)} m`)

console.log('\n-- a save, a new name, a lost runner --')
const c = client('c')
c.store.merge(JSON.parse(JSON.stringify(a.store.save())))
check(c.timber.trees.get(key)?.data[0] === 'stand' && !c.store.save().some(([id]) => id[0] === 'g'), 'a load has the tree standing, and no grips')
b.timber.take({ key, part: 'trunk' })
b.timber.rename('bb')
step(both, 0.5)
check(a.timber.grips(key).length === 1 && a.timber.grips(key)[0].by === 'bb', 'a new name keeps its grip, the old one lets go')
step([a], 4)
check(a.timber.grips(key).length === 0, 'a grip unheard of lets go')

console.log(failures ? `\n${failures} FAIL` : '\nall timber checks pass')
process.exit(failures ? 1 : 0)
