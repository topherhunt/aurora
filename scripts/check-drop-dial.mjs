// The "Drop?" dial (src/v2/render/drop-dial.js): which things a grip must be held for, and the dial's opening, filling, cancelling and shrinking.
// The wiring in main.js (the grip's press, the buzz, Hands.drop) needs a headset and is not covered here.
import THREE from '../src/three-instance.js'
import { DIAL, DropDials, dropNeedsHold } from '../src/v2/render/drop-dial.js'
import { ITEMS } from '../src/v2/items.js'

let failed = 0
const check = (ok, label, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail === '' ? '' : ` -- ${detail}`}`)
}

const KEPT = ['flaregun', 'flint', 'key', 'sword', 'shield', 'pickaxe', 'knife', 'flare-charges']
const LOOSE = ['chalk', 'coin', 'jade', 'ruby', 'sapphire', 'diamond', 'bauble', 'bough', 'candle', 'beehive', 'wreath', 'bog-iron', 'lodestone', 'rimesilver', 'firestone', 'mushroom', 'carrot', 'egg', 'fish', 'crab', 'spider', 'butterfly']
const wrong = [...KEPT.filter((kind) => !dropNeedsHold({ kind })), ...LOOSE.filter((kind) => dropNeedsHold({ kind }))]
check(wrong.length === 0, 'a grip is held for the gun, the flint, keys and shop goods, and drops what the world gives at once', wrong.join(', '))
const unsorted = Object.keys(ITEMS).filter((kind) => !KEPT.includes(kind) && !LOOSE.includes(kind))
check(unsorted.length === 0, 'every item kind is sorted by the lists above', unsorted.join(', '))
check(dropNeedsHold({ kind: 'stick', lit: true }) && !dropNeedsHold({ kind: 'stick', lit: false }), 'a stick takes a hold only while it is lit')
check(!dropNeedsHold({ kind: 'lantern', lit: true }) && !dropNeedsHold({ kind: 'lantern', lit: false }), "a jack-o'-lantern drops at once, lit or not")

const DT = 1 / 80
const eye = new THREE.Vector3(0, 1.6, 0)
const origin = new THREE.Vector3(0.2, 1.1, -0.3)
const ahead = new THREE.Vector3(0.1, -0.3, -1).normalize()
const sword = { kind: 'sword' }
const make = () => new DropDials(['left', 'right'], new THREE.Texture(), 1000)
const opened = () => { const d = make(); d.open('right', sword, origin, ahead, eye, 1); return d }
const dialOf = (d, key = 'right') => d.dials.get(key)
/** Steps `s` seconds, returning how many times the dial came full. */
const run = (d, s, held = true, dir = ahead, from = origin) => {
  let full = 0
  for (let i = 0; i < Math.round(s / DT); i++) if (d.step('right', DT, held, from, dir)) full++
  return full
}
/** `ahead` turned so it passes `m` metres from the dial's middle. */
const off = (m) => ahead.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0).cross(ahead).normalize(), Math.asin(m / DIAL.away))

{
  const d = opened()
  run(d, 0.5)
  d.group.updateMatrixWorld(true)
  const { node, disc = node.children[0] } = dialOf(d)
  const box = new THREE.Box3().setFromBufferAttribute(disc.geometry.attributes.position)
  check(Math.abs(node.position.distanceTo(origin) - 2) < 1e-6 && Math.abs((box.max.x - box.min.x) * node.scale.x - 0.5) < 1e-6, 'the dial hangs 2 m down the ray, 0.5 m wide')
  const face = new THREE.Vector3(0, 0, 1).applyQuaternion(node.quaternion)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(node.quaternion)
  check(face.dot(eye.clone().sub(node.position).normalize()) > 0.9999 && up.y > 0, 'it faces her eye, upright')
  check(!dialOf(d, 'left').node.visible && d.showing, "the other hand's dial stays shut")
  // The drawn arc's middle, a quarter full: up and to the right as she sees it.
  const { ring } = dialOf(d)
  const { start, count } = ring.geometry.drawRange
  const mid = new THREE.Vector3(), v = new THREE.Vector3()
  for (let i = start; i < start + count; i++) mid.add(v.fromBufferAttribute(ring.geometry.attributes.position, ring.geometry.index.getX(i)))
  check(count === ring.geometry.index.count / 4 && mid.x > 0 && mid.y > 0, 'after 0.5 s the ring is a quarter full, clockwise from the top', `${count} of ${ring.geometry.index.count}`)
}
{
  const d = opened()
  const early = run(d, 1.95)
  const full = run(d, 0.1)
  check(early === 0 && full === 1 && d.asking('right') === null, 'it comes full once, at 2 s')
  check(run(d, 3) === 0 && !d.showing, 'a grip still held after that drops nothing more, and the dial is gone')
}
{
  const d = opened()
  run(d, 1.5)
  d.step('right', DT, false, origin, ahead)
  check(d.asking('right') === null && d.showing, 'letting go cancels it, and it starts to shrink')
  run(d, 0.2, false)
  const late = dialOf(d).node.scale.x
  run(d, 0.06, false)
  check(late > 0 && late < 0.3 && !d.showing, 'it shrinks away over 250 ms', `${late.toFixed(2)} of its size at ${(0.2 + DT).toFixed(2)} s`)
}
{
  const d = opened()
  run(d, 1.5, true, off(0.2))
  check(d.asking('right') === sword, 'a hand still on the dial keeps filling it')
  run(d, DT, true, off(0.3))
  check(d.asking('right') === null && run(d, 3) === 0, 'a hand turned off it cancels it, and turning back does not bring it back')
  const m = opened()
  run(m, DT, true, ahead, origin.clone().add(new THREE.Vector3(0.5, 0, 0)))
  check(m.asking('right') === null, 'a hand moved off it cancels it')
  const b = opened()
  run(b, DT, true, ahead.clone().negate())
  check(b.asking('right') === null, 'a hand pointed the other way is not on it')
}
{
  const d = opened()
  run(d, 1.5)
  run(d, DT, false)
  d.open('right', sword, origin, ahead, eye, 1)
  check(run(d, 1.9) === 0 && run(d, 0.2) === 1, 'a second press starts from empty')
}
{
  const d = make()
  d.open('right', sword, origin, ahead, eye, 0.5)
  run(d, 0.5)
  const { node } = dialOf(d)
  check(Math.abs(node.position.distanceTo(origin) - 1) < 1e-6 && Math.abs(node.scale.x - 0.5) < 1e-6, 'at half her size the dial is half as far and half as wide')
  run(d, DT, true, off(0.3))
  check(d.asking('right') === null, 'and as many degrees off it cancels it')
}
{
  // She turns on the spot: the dial keeps its place in the world, so her hand's ray leaves it.
  const d = opened()
  const at = dialOf(d).node.position.clone()
  const turn = (deg) => ahead.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (deg * Math.PI) / 180)
  run(d, 0.5, true, turn(3))
  const on = d.asking('right') === sword
  run(d, DT, true, turn(30))
  check(on && d.asking('right') === null && dialOf(d).node.position.equals(at), 'the dial stays put as she turns, and a snap turn cancels it')
}
let threw = false
try { make().asking('desk') } catch { threw = true }
check(threw, 'a hand with no dial throws')

if (failed) { console.error(`${failed} FAILED`); process.exit(1) }
console.log('drop dial: all passed')
