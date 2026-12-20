// Tree felling (src/v2/felling.js), on the real pine from the bank: keys, the chop, the fall, the drag, loading, raising, sliding and the ornament seat.
import { buildTreeBank } from '../src/props/tree-bank.js'
import {
  CHOP, LOAD, RAISE, SEAT_M, STUMP_H, box, canLoad, chop, chopFromData, chopNew, chopToData, chopsNeeded, crownTriangles, dragNew, dragRate,
  dragRelease, dragStep, fallBearing, fallPose, fallSeconds, landing, lean, loadNew, loadPose, loadStep, ornamentIndex, ornamentSeat,
  overBed, parseTreeKey, radiusAt, raiseNew, raiseStep, raisedPlant, setUnits, slideNew, slideStep, smallLook, strokeContact, treeKey, worldOf,
} from '../src/v2/felling.js'
import { PLACEMENT } from '../src/v2/layers/forest.js'
import { BED } from '../src/v2/sleighs.js'
import { BED_SIZE } from '../src/v2/timber.js'

let failures = 0
const check = (ok, label, detail = '') => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
  if (!ok) failures++
}

const bank = buildTreeBank({ billboard: false })
const u = bank.tiers[0].geometries[0].userData.tree
setUnits([{ name: 'pine', height: u.height, crownBase: u.firstBranchHeight, crownRadius: u.crownWidth / 2, trunkRadius: u.trunkDiameter / 2, profile: { y: u.trunkProfile.y, radius: u.trunkProfile.radius } }])

const look = (scale, stretch = 1) => ({ variant: 0, scale, stretch })
const small = look(0.25), mid = look(0.7), big = look(1.4)
const flat = () => 10
const slope = (x, z) => 10 + 0.2 * x + 0.1 * z
const tipOf = (lk, pose) => worldOf(pose, 0, box(lk).length, 0)

console.log('\n-- keys --')
{
  const k = treeKey(123.456, -78.9)
  const p = parseTreeKey(k)
  check(Math.abs(p.x - 123.46) < 1e-9 && Math.abs(p.z + 78.9) < 1e-9, 'a key names its tree to the centimetre', `${k} -> ${p.x}, ${p.z}`)
  check(treeKey(1, 2) !== treeKey(2, 1) && treeKey(-1, -1) !== treeKey(1, 1), 'and different places have different keys')
  let threw = false
  try { parseTreeKey('nonsense') } catch { threw = true }
  check(threw, 'a bad key throws')
  const l = smallLook(0, 0.5, 1)
  check(Math.abs(box(l).height - l.height) < 1e-9 && l.height === 3, 'smallLook sizes a tree to the height it was drawn', `${box(l).height.toFixed(4)} m`)
}

console.log('\n-- the chop --')
{
  const lk = mid
  const need = chopsNeeded(lk)
  check(need === Math.round(box(lk).height) + 2, 'a tree takes round(height in metres) + 2 chops', `${box(lk).height.toFixed(2)} m -> ${need}`)
  const contact = { y: 1.2, bearing: 0.7 }
  let s = chopNew(), felledAt = -1, sizes = []
  for (let i = 1; i <= need && felledAt < 0; i++) {
    const r = chop(s, contact, lk)
    s = r.state
    sizes.push(s.marks[0].size)
    if (r.felled) felledAt = i
  }
  check(felledAt === need, 'it falls on the last of those chops and not before', `fell on chop ${felledAt} of ${need}`)
  check(s.marks.length === 1 && sizes.every((z, i) => i === 0 || Math.abs(z / sizes[i - 1] - CHOP.grow) < 1e-9), 'a hit on a mark grows that mark by 20% and opens no other', `${s.marks.length} mark, sizes ${sizes.slice(0, 3).map((z) => z.toFixed(3)).join(' ')}`)
  const first = chop(chopNew(), contact, lk).state
  const apart = chop(first, { y: 2.5, bearing: 0.7 }, lk)
  const around = chop(first, { y: 1.2, bearing: 0.7 + Math.PI }, lk)
  check(!apart.grew && apart.state.marks.length === 2 && !around.grew && around.state.marks.length === 2, 'a hit elsewhere opens a new mark', `${apart.state.marks.length} and ${around.state.marks.length} marks`)
  check(first.marks.length === 1 && first.n === 1, 'and chopping never edits the state it was given')
  const back = chopFromData(chopToData(apart.state))
  check(JSON.stringify(back) === JSON.stringify(apart.state), 'a chop state survives the lasting table round trip')
  let bad = false
  try { chopFromData([1, 2]) } catch { bad = true }
  check(bad, 'and a malformed entry throws')
  const away = fallBearing({ n: 1, marks: [{ y: 1, bearing: 0.4, size: 0.1 }] })
  check(Math.abs(Math.sin((away - 0.4 - Math.PI) / 2)) < 1e-9, 'a tree falls away from the side it was chopped on', `chopped at 0.4, falls toward ${away.toFixed(3)}`)
  const hit = strokeContact(lk, { x: 0, z: 0, y: 0 }, [2, 1.2, 0], [-2, 1.2, 0])
  check(hit !== null && Math.abs(hit.y - 1.2) < 1e-6 && Math.abs(hit.bearing - Math.PI / 2) < 1e-6, 'a stroke through the trunk gives the height and the side it came in on', hit ? `y ${hit.y.toFixed(2)}, bearing ${hit.bearing.toFixed(3)}` : 'null')
  check(strokeContact(lk, { x: 0, z: 0, y: 0 }, [2, 1.2, 1], [-2, 1.2, 1]) === null && strokeContact(lk, { x: 0, z: 0, y: 0 }, [2, 40, 0], [-2, 40, 0]) === null, 'and a stroke past the trunk, or over the tip, is a miss')
}

console.log('\n-- the fall --')
for (const [name, lk, ground] of [['small', small, flat], ['big', big, slope], ['mid on a slope', mid, slope]]) {
  const T = fallSeconds(lk)
  const landed = landing(lk, 5, 7, 1.1, ground)
  const a = fallPose(lk, landed, T * 0.4), b = fallPose(lk, landing(lk, 5, 7, 1.1, ground), T * 0.4)
  check(JSON.stringify(a) === JSON.stringify(b), `two clients get the same ${name} tree at the same time`)
  const start = fallPose(lk, landed, 0)
  check(Math.abs(lean(start).theta) < 1e-9 && Math.abs(start.y - (ground(5, 7) + STUMP_H)) < 1e-9, `the ${name} tree starts upright on its stump`, `y ${start.y.toFixed(3)}, ground ${ground(5, 7)}`)
  const th = [0, 0.25, 0.5, 0.75, 1].map((f) => lean(fallPose(lk, landed, T * f)).theta)
  check(th.every((v, i) => i === 0 || v > th[i - 1]) && th[2] < th[4] / 2, `the ${name} tree starts slowly and accelerates`, th.map((v) => v.toFixed(2)).join(' '))
  const settled = fallPose(lk, landed, T + 5)
  check(settled.lying && !fallPose(lk, landed, T).lying && Math.abs(settled.y - landed.y) < 1e-9 && Math.abs(lean(settled).theta - lean(landed).theta) < 1e-9, `it settles into the landing pose and says so`)
  const tip = tipOf(lk, settled)
  check(Math.abs(tip[1] - (ground(tip[0], tip[2]) + 0.03)) < 0.02, `the ${name} tree's tip lies on the sampled ground`, `${(tip[1] - ground(tip[0], tip[2])).toFixed(3)} m over`)
  let bounced = false
  for (let t = T; t < T + 1.2; t += 0.02) if (lean(fallPose(lk, landed, t)).theta < lean(landed).theta - 0.005) bounced = true
  check(bounced, `the ${name} tree bounces a little on landing`)
}
{
  const g = (x) => 10 + Math.sin(x) * 2
  const flatLand = landing(mid, 0, 0, 0, flat)
  const hill = landing(mid, 0, 0, 0, (x, z) => 10 + Math.max(0, z) * 0.3)
  check(lean(hill).theta !== lean(flatLand).theta, 'the landing follows the ground under the tip', `${lean(flatLand).theta.toFixed(3)} flat, ${lean(hill).theta.toFixed(3)} uphill`)
  void g
}

console.log('\n-- the heavy drag --')
{
  const run = (lk, seconds) => {
    const landed = landing(lk, 0, 0, 0, flat)
    const st = dragNew(lk, landed)
    const hand = { x: 6, z: 0 }
    let pose = dragStep(st, 1 / 72, hand, 'trunk', flat)
    const g0 = [st.gx, st.gz]
    for (let t = 1 / 72; t < seconds; t += 1 / 72) pose = dragStep(st, 1 / 72, hand, 'trunk', flat)
    return { st, pose, travel: Math.hypot(st.gx - g0[0], st.gz - g0[1]) }
  }
  const s = run(small, 1.5), m = run(mid, 1.5), b = run(big, 1.5)
  check(dragRate(small) > dragRate(mid) && dragRate(mid) > dragRate(big), 'a bigger tree answers its hand more slowly', `${dragRate(small).toFixed(2)} > ${dragRate(mid).toFixed(2)} > ${dragRate(big).toFixed(2)}`)
  const far = (r) => r.travel
  check(far(s) > far(m) && far(m) > far(b) && far(b) > 0, 'so after the same pull it has come less far', `${far(s).toFixed(2)}, ${far(m).toFixed(2)}, ${far(b).toFixed(2)} m`)
  const once = run(mid, 0.5), again = run(mid, 0.5)
  check(JSON.stringify(once.pose) === JSON.stringify(again.pose), 'a drag is a pure step of its inputs')
  const tip = tipOf(mid, m.pose)
  check(Math.abs(tip[1] - (flat() + 0.03)) < 0.05, 'the dragged body rests on the ground', `tip ${(tip[1] - flat()).toFixed(3)} m over`)
  const st = m.st
  dragRelease(st)
  for (let t = 0; t < 8; t += 1 / 72) dragStep(st, 1 / 72, null, 'trunk', flat)
  check(Math.hypot(st.vx, st.vz) < 0.01, 'once let go it coasts to rest', `${Math.hypot(st.vx, st.vz).toExponential(1)} m/s`)
  const sl = slideNew(small, 3, 3, 0.5)
  for (let t = 0; t < 4; t += 1 / 72) slideStep(sl, 1 / 72, { x: 9, z: 6 }, slope)
  check(Math.hypot(sl.x - 9, sl.z - 6) < 0.3 && Math.abs(sl.pose.y - slope(sl.x, sl.z)) < 1e-9, 'a slid standing tree follows the hand in x and z and the ground in y', `at ${sl.x.toFixed(2)}, ${sl.z.toFixed(2)}`)
}

console.log('\n-- loading --')
{
  check(canLoad(small) && !canLoad(big) && box(look(0.35)).height < LOAD.maxHeight, 'only a tree under 4 m goes on a sleigh', `${box(small).height.toFixed(2)} m yes, ${box(big).height.toFixed(2)} m no`)
  const lk = look(0.3)
  const landed = landing(lk, 4, 4, 1, flat)
  const centre = worldOf(landed, 0, box(lk).length / 2, 0)
  const bed = { x: centre[0], y: centre[1], z: centre[2], yaw: 1, length: 3, width: 1.2 }
  check(overBed(lk, landed, bed) && !overBed(lk, landed, { ...bed, x: 40 }), 'a log whose box centre is over the bed is over it')
  const st = loadNew()
  loadStep(st, 1, true)
  const half = st.u
  loadStep(st, 1, true)
  check(Math.abs(half - 0.5) < 1e-9 && st.u === 1, 'the ease takes 2 s', `${half} then ${st.u}`)
  loadStep(st, 1, false)
  loadStep(st, 1, false)
  check(st.u === 0, 'and runs back when pulled off')
  const on = loadPose(lk, landed, bed, 1)
  check(on.shrink <= 1 && Math.abs(on.pose.x - landed.x) < 3 && loadPose(lk, landed, bed, 0).shrink === 1 && Math.abs(loadPose(lk, landed, bed, 0).pose.y - landed.y) < 1e-9, 'it shrinks and turns to fit, and at nought is the free log')
  const fitted = box(lk).length * on.shrink
  check(fitted <= bed.length * LOAD.spill.length + 1e-9, 'and fits the bed, its boughs a little over', `${fitted.toFixed(2)} of ${bed.length} m`)
  for (const h of [2, 3, 4]) {
    const l = small, s = loadPose({ ...l, scale: l.scale * h / box(l).height }, landed, { ...bed, ...BED_SIZE }, 1), b = box({ ...l, scale: l.scale * h / box(l).height })
    check(b.length * s.shrink > 1 && BED.y + b.crown * s.shrink * -0.5 > -0.05, `a ${h} m tree on a real sleigh is over a metre long and clear of the ground`, `${(b.length * s.shrink).toFixed(2)} m, crown ${(b.crown * s.shrink).toFixed(2)}`)
  }
}

console.log('\n-- raising --')
{
  const lk = look(0.3)
  const landed = landing(lk, 2, 2, 0.5, flat)
  const full = raiseNew(lk, landed)
  let t = 0, done = -1
  for (; t < RAISE.seconds * 2; t += 0.05) { raiseStep(full, 0.05, 3); if (full.done && done < 0) done = t }
  const top = full.pose
  check(done >= 0 && done <= RAISE.seconds + 0.1, 'three helpers raise it unaided in a few seconds', `${done.toFixed(2)} s`)
  check(Math.abs(lean(top).theta) < 1e-6 && Math.abs(top.y - flat()) < 1e-6, 'and it stands with its cut foot on the ground', `lean ${lean(top).theta.toExponential(1)}, foot ${(top.y - flat()).toFixed(3)}`)
  const few = raiseNew(lk, landed)
  let moved = 0
  for (let i = 0; i < 400; i++) { raiseStep(few, 0.05, 2); moved = Math.max(moved, 1 - lean(few.pose).theta / lean(landed).theta) }
  check(!few.done && moved < 0.2 && moved > 0, 'two helpers lift the tip only a little', `${(moved * 100).toFixed(0)}% of the way`)
  const none = raiseNew(lk, landed)
  for (let i = 0; i < 100; i++) raiseStep(none, 0.05, 0)
  check(Math.abs(lean(none.pose).theta - lean(landed).theta) < 1e-6, 'and none leaves it lying')
  const plant = raisedPlant(lk, 2, 2, 0.9)
  check(plant.look.variant === 0 && plant.look.stretch === 1 && plant.look.yaw === 0.9 && plant.scale === lk.scale && Math.abs(plant.sink - STUMP_H) < 1e-9, 'a raised tree is a plant of the same tree with its foot at the ground', `sink ${plant.sink}`)
  const hem = box(lk).hem
  check(hem > 0.2 && hem < 1, 'its boughs stand about half a metre up', `${hem.toFixed(2)} m`)
}

console.log('\n-- ornaments --')
{
  const g = bank.tiers[0].geometries[0]
  const tris = crownTriangles(g.attributes.position.array, g.index.array, g.attributes.texLayer.array, bank.variants[0].barkLayer)
  check(tris.length / 9 > 100, 'the crown is the bank\'s LOD0 triangles off the bark', `${tris.length / 9} triangles`)
  const index = ornamentIndex(tris)
  const lk = look(0.5, 1.1)
  // The triangle with the farthest vertex out from the trunk axis: nothing else reaches past it.
  let best = 0, bestR = 0, bv = 0
  for (let t = 0; t < tris.length / 9; t++) for (let v = 0; v < 3; v++) {
    const r = Math.hypot(tris[t * 9 + v * 3], tris[t * 9 + v * 3 + 2])
    if (r > bestR) { bestR = r; best = t; bv = v }
  }
  const o = best * 9 + bv * 3
  const vx = tris[o], vy = tris[o + 1], vz = tris[o + 2]
  const out = (cm) => [vx + (vx / bestR) * (cm / 100 / lk.scale), vy, vz + (vz / bestR) * (cm / 100 / lk.scale)]
  check(ornamentSeat(index, [vx, vy, vz], lk) !== null, 'a point on a bough face counts')
  check(ornamentSeat(index, out(4), lk) !== null, 'one 4 cm off the face counts', `${SEAT_M * 100} cm rule, through the tree's scale`)
  check(ornamentSeat(index, out(6), lk) === null, 'one 6 cm off the face does not')
  const seat = ornamentSeat(index, out(4), lk)
  const d = Math.hypot((seat[0] - vx) * lk.scale, (seat[2] - vz) * lk.scale)
  check(d < 0.0001, 'the seat is the nearest point on the face', `${(d * 1000).toFixed(2)} mm from the vertex`)
  // Against every triangle, brute force, at points through the crown.
  let rng = 12345
  const rand = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 4294967296
  const lone = []
  for (let t = 0; t < tris.length / 9; t++) lone.push(ornamentIndex(tris.subarray(t * 9, t * 9 + 9)))
  let agree = 0, hits = 0, N = 600
  for (let i = 0; i < N; i++) {
    const p = [(rand() - 0.5) * 6, 2 + rand() * 9, (rand() - 0.5) * 6]
    const got = ornamentSeat(index, p, lk)
    const want = lone.some((one) => ornamentSeat(one, p, lk) !== null)
    if (want) hits++
    if (want === (got !== null)) agree++
  }
  check(hits > 5 && agree === N, 'the index agrees with a search of every triangle on its own', `${agree} of ${N} points agree, ${hits} on a bough`)
  void radiusAt
}

console.log('\nThe far card (render/felled.js)')
{
  const { layPicture } = await import('../src/v2/render/felled.js')
  const n = 128, src = new Uint8Array(n * n * 4), dst = new Uint8Array(n * n * 4)
  // A tree 10 m tall in a 10 x 10 m frame: a trunk 1 m wide, red below 2 m and green above, with a bough to the right at 5 m.
  for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
    const up = 10 - ((row + 0.5) / n) * 10, x = ((col + 0.5) / n) * 10 - 5, o = (row * n + col) * 4
    const on = Math.abs(x) < 0.5 || (x > 0 && x < 4 && Math.abs(up - 5) < 0.4)
    src.set(on ? (up < 2 ? [200, 0, 0, 255] : [0, 200, 0, 255]) : [0, 0, 0, 0], o)
  }
  layPicture(src, dst, { width: 10, height: 10, sink: 0 }, 2)
  const at = (u, v) => [...dst.subarray((Math.floor(v * n) * n + Math.floor(u * n)) * 4).subarray(0, 4)]
  check(at(0.01, 0.5)[3] === 255 && at(0.99, 0.5)[3] === 255, 'the trunk runs the whole length of the card, from the cut to the tip')
  let red = 0
  for (let i = 0; i < dst.length; i += 4) if (dst[i + 3] > 127 && dst[i] > dst[i + 1]) red++
  check(red === 0, 'nothing from under the cut is left in it')
  check(at((5 - 2) / 8, 0.8)[3] === 255 && at((5 - 2) / 8, 0.2)[3] === 0, 'a bough 3 m above the cut stands 3 m along the card')
}

console.log(`\n${failures === 0 ? 'all felling checks passed' : `${failures} FAILED`}\n`)
process.exit(failures === 0 ? 0 : 1)
