// The ornaments on a raised tree (src/v2/render/ornaments.js), headless: hung in the tree's frame, seen by a second client, lit by a torch, taken off, and drawn near as meshes and far as cards.
//
//   node scripts/check-ornaments.mjs

import THREE from '../src/three-instance.js'
import { Lasting } from '../src/v2/lasting.js'
import { ITEMS, Items, buildBauble, skinnedGeometry } from '../src/v2/items.js'
import { GEM_KINDS, Ornaments } from '../src/v2/render/ornaments.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'

let failures = 0
const check = (ok, label, detail = '') => {
  console.log(`${ok ? '  ok ' : 'FAIL '} ${label}${ok || !detail ? '' : `\n       ${detail}`}`)
  if (!ok) failures++
}

const TREE = '1a_-2f'
const at = new THREE.Vector3(40, 7, -12)
let standing = true

function client() {
  const lasting = new Lasting(() => 1000)
  const items = new Items({ taken: () => false }, (m) => m)
  const b = buildBauble()
  items.wearBuilt('bauble', b.geometry, b.material)
  for (const kind of [...GEM_KINDS, 'candle']) {
    const g = new THREE.BoxGeometry(ITEMS[kind].size / 2, ITEMS[kind].size, ITEMS[kind].size / 2)
    g.computeBoundingBox()
    items.wearBuilt(kind, g, new THREE.MeshLambertMaterial())
  }
  const wreath = new THREE.BoxGeometry(0.7, 0.7, 0.1)
  wreath.computeBoundingBox()
  items.wearBuilt('wreath', skinnedGeometry(wreath, 1), new THREE.MeshLambertMaterial())
  const cards = new LitterCards(512)
  cards.bake = () => {}
  const orn = new Ornaments(new THREE.Scene(), { lasting, items, cards, renderer: null, frameOf: (key, out) => standing && key === TREE && out.makeRotationY(1).setPosition(at) !== null })
  items.shelves.add(orn)
  return { lasting, items, cards, orn }
}
const GLOW = [1, 1, 1]
const drawn = (c, kind) => c.orn.meshes.get(kind)?.count ?? 0
const sent = (c) => { const out = []; while (c.lasting.unsent.size) c.lasting.flush((l) => out.push(...l)); return out }

const a = client(), b = client()
a.orn.hang(TREE, 'ruby', new THREE.Vector3(0.5, 1, 0))
a.orn.hang(TREE, 'bauble', new THREE.Vector3(-0.5, 1.2, 0))
a.orn.hang(TREE, 'candle', new THREE.Vector3(0, 1.5, 0.4))
b.lasting.merge(sent(a))
for (const c of [a, b]) c.orn.update(5, 40, -10, GLOW)
check(b.orn.countOn(TREE).hung === 3, 'three things hung by one player hang on the other\'s tree')

const placesOf = (c) => [...c.orn.trees.get(TREE).values()].map((o) => [o.id, ...o.at.toArray().map((v) => v.toFixed(3)), o.phase])
check(JSON.stringify(placesOf(a)) === JSON.stringify(placesOf(b)), 'both see each thing in the same place at the same turn')
const ruby = [...a.orn.trees.get(TREE).values()].find((o) => o.kind === 'ruby')
const want = new THREE.Vector3(0.5, 1, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), 1).add(at)
check(ruby.at.distanceTo(want) < 1e-3, 'it hangs where the tree\'s frame puts it')

const m = new THREE.Matrix4(), s = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3()
const pose = (c, kind) => { c.orn.meshes.get(kind).getMatrixAt(0, m); m.decompose(p, q, s); return { scale: s.x, yaw: 2 * Math.atan2(q.y, q.w) } }
check(Math.abs(pose(a, 'ruby').scale - 2) < 1e-5 && Math.abs(pose(a, 'bauble').scale - 1) < 1e-5, 'a hung gem is twice its size, a bauble its own')
const yaws = { ruby: pose(a, 'ruby').yaw, candle: pose(a, 'candle').yaw }
a.orn.update(6, 40, -10, GLOW)
check(pose(a, 'ruby').yaw !== yaws.ruby && pose(a, 'candle').yaw === yaws.candle, 'a gem turns, a candle stands still')

check(a.orn.flames.mesh.count === 0, 'an unlit candle has no flame')
const candle = [...a.orn.trees.get(TREE).values()].find((o) => o.kind === 'candle')
const wick = { x: candle.at.x, y: candle.at.y + ITEMS.candle.size / 2, z: candle.at.z }
check(a.orn.light([{ x: wick.x + 1, y: wick.y, z: wick.z }], 0.12) === 0, 'a torch a metre off lights nothing')
check(a.orn.light([wick], 0.12) === 1 && a.orn.light([wick], 0.12) === 0, 'a torch at the wick lights it, once')
b.lasting.merge(sent(a))
for (const c of [a, b]) c.orn.update(7, 40, -10, GLOW)
check(a.orn.flames.mesh.count === 1 && b.orn.flames.mesh.count === 1 && b.orn.countOn(TREE).lit === 1, 'and its flame burns for both')
check(b.orn.lights([]).length === 1 && b.orn.lights([])[0].lit === 1, 'a tree with a lit candle is a light')

b.orn.update(8, 40, 30, GLOW)
check(['ruby', 'bauble', 'candle'].every((k) => !b.orn.meshes.get(k).visible) && b.orn.cardsUp === 3 && b.cards.pictures === 2, 'far off all three are cards, of two pictures, and no mesh is drawn')
b.orn.update(9, 40, 300, GLOW)
check(b.orn.cardsUp === 0, 'past sight nothing is drawn')

a.orn.update(9, 40, -10, GLOW)
const hit = a.items.pickAt(ruby.at.x, ruby.at.y, ruby.at.z, 0.2)
const rec = a.items.take(hit)
check(rec.kind === 'ruby' && rec.count === 1 && a.orn.countOn(TREE).hung === 2, 'a hand takes the ruby back off, as one ruby')
b.lasting.merge(sent(a))
check(b.orn.countOn(TREE).hung === 2, 'and it is gone for the other')

const skins = () => { const mesh = a.orn.meshes.get('wreath'); return [...mesh.geometry.getAttribute('aSkin').array.slice(0, mesh.count)].join() }
const lend = (...worn) => { for (const n of worn) a.orn.lend('wreath', new THREE.Matrix4().makeTranslation(40 + n, 7, -12), undefined, 40, n); a.orn.update(9, 40, -10, GLOW) }
lend(3, 7)
check(skins() === '3,7', 'two wreaths lent in two skins are one draw, each in its own', skins())
lend(5)
check(skins() === '5', 'and the next frame draws only what is lent then', skins())

standing = false
a.orn.update(10, 40, -10, GLOW)
check(!a.orn.meshes.get('bauble').visible && a.items.pickAt(at.x, at.y + 1.2, at.z, 1) === null, 'a tree not standing shows and gives nothing')

a.orn.dispose()
a.orn.lasting.set(`o:${TREE}.zz`, ['ruby', 0, 1, 0, 0])
check(!a.orn.trees.get(TREE).has(`o:${TREE}.zz`), 'a disposed layer hears no more')
const c = client()
c.lasting.merge(a.lasting.save())
check(c.orn.countOn(TREE).hung === 3 && c.orn.countOn(TREE).lit === 1, 'a save brings everything back, the candle still lit')

if (failures) { console.error(`check-ornaments: ${failures} FAILED`); process.exit(1) }
console.log('check-ornaments: ok')
