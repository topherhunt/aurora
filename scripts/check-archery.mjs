// Node-side gates for archery (src/v2/archery.js, src/v2/render/archery-pools.js, design/57-archery.md): the wire, the flight,
// what an arrow strikes and how it lands, the hand at the quiver and the string, and the pools.
//
//   node scripts/check-archery.mjs

import * as THREE from 'three'
import { ARROW_M, Archery, BODY_S, Bows, CAP, DAMAGE_FROM, Flights, FULL_DRAW_M, FULL_MPS, IN_HAND, KIND, LANDINGS, LOST_S, NOCKED, NONE, RECOIL_S, Surfaces, arrowMatrix, damageOf, drawOf, flightAt, landedMatrix, landingFromWire, landingOf, landingToWire, quiverMatrix, shotFromWire, shotToWire, speedOf, strikeBody } from '../src/v2/archery.js'
import { readAccessor, readGlb } from '../tools/creatures/apply-rig-edit.mjs'
import { mulberry32 } from '../src/sim/mathx.js'
import { creatureFrame, enters, sink, strikeCreature, woundCreature } from '../src/v2/arrow-targets.js'
import { ArcheryPools, arrowGeometry } from '../src/v2/render/archery-pools.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}
const throws = (fn) => { try { fn(); return false } catch { return true } }
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const shot = (over = {}) => ({ id: 'abc123', room: 'overworld', x: 0, y: 1.5, z: 0, dx: 1, dy: 0, dz: 0, power: 1, ...over })
const landing = (over = {}) => ({ id: 'abc123', how: 'wood', t: 0.5, x: 1, y: 2, z: 3, dx: 1, dy: 0, dz: 0, rx: 1, ry: 2, rz: 3, target: null, ...over })
const tipOf = (m) => V(ARROW_M, 0, 0).applyMatrix4(m)

console.log('wire')
{
  check(JSON.stringify(shotFromWire(shotToWire(shot()))) === JSON.stringify(shot()), 'a shot survives the wire')
  check(throws(() => shotFromWire(shotToWire(shot()).slice(1))), 'a short array is refused')
  check(throws(() => shotFromWire(shotToWire(shot({ id: 'Bad Id' })))), 'a bad id is refused')
  check(throws(() => shotFromWire(shotToWire(shot({ dx: 2 })))), 'an aim that is no unit vector is refused')
  check(throws(() => shotFromWire(shotToWire(shot({ power: 1.1 })))), 'a draw past full is refused')
  check(LANDINGS.every((how) => { const l = landing({ how, target: how === 'body' ? 'p:x' : null }); return JSON.stringify(landingFromWire(landingToWire(l))) === JSON.stringify(l) }), 'every kind of landing survives the wire')
  check(throws(() => landingFromWire(landingToWire(landing({ how: 'body' })))) && throws(() => landingFromWire(landingToWire(landing({ target: 'p:x' })))), 'a body landing names its body, and no other does')
}

console.log('flight')
{
  const p = V(0, 0, 0), d = V(0, 0, 0)
  flightAt(shot(), 40 / FULL_MPS, p, d)
  check(near(p.x, 40, 1e-6) && 1.5 - p.y > 1 && 1.5 - p.y < 2, 'a full draw drops about a metre and a half over 40 m', `${(1.5 - p.y).toFixed(2)} m`)
  flightAt(shot({ power: 0.3 }), 1, p, d)
  const weak = 1.5 - p.y
  flightAt(shot(), 1, p, d)
  check(speedOf(0.3) < speedOf(1) && weak > 1.5 - p.y, 'a short draw is slower and arcs sooner')
  check(d.y < 0 && near(d.length(), 1), 'it noses over along its path')
  check(damageOf(DAMAGE_FROM - 0.01) === 0 && near(damageOf(1), 1) && damageOf(0.6) > 0 && damageOf(0.6) < 1, 'no harm under the threshold, ramping to a full hit')
  check(drawOf(FULL_DRAW_M) === 1 && drawOf(-1) === 0, 'the draw runs from rest to full')
  check(tipOf(arrowMatrix(V(3, 4, 5), V(0, 0, 1), new THREE.Matrix4())).distanceTo(V(3, 4, 5)) < 1e-6, 'an arrow is drawn with its tip where it flies')
}

// Flat ground at 0, a stone wall at x 10..11 up to 3 m, a trunk at x 20, water to 0.5 m past x 30.
const layer = { columnAt(x, z, r, out) { if (x < 10 || x > 11) return 0; out[0] = 0; out[1] = 3; return 1 } }
const world = { field: { heightAt: () => 0 }, stone: [layer], trees: { trunkAt: (x, z) => (Math.hypot(x - 20, z) < 0.3 ? {} : null) } }
const surfaces = new Surfaces(world, { waterAt: (x) => (x > 30 ? 0.5 : null) })
const wooden = new Surfaces(world, { kindOf: () => 'wood' })

console.log('surfaces')
{
  const wall = surfaces.strike(V(9, 1, 0), V(12, 1, 0))
  check(wall?.kind === 'stone' && near(wall.x, 10, 0.02) && wall.nx < -0.9, 'a wall is struck at its face, its normal out', JSON.stringify(wall))
  check(surfaces.strike(V(9, 4, 0), V(12, 4, 0)) === null, 'an arrow over the wall flies on')
  check(wooden.strike(V(9, 1, 0), V(12, 1, 0))?.kind === 'wood', 'a wooden layer is wood')
  check(surfaces.strike(V(19, 1, 0), V(21, 1, 0))?.kind === 'wood', 'a trunk is wood')
  const netted = new Surfaces({ ...world, stone: [{ ...layer, shotColumnAt: () => 0 }] })
  check(netted.strike(V(9, 1, 0), V(12, 1, 0)) === null, 'what a layer leaves out of its shot column is flown through')
  const ground = surfaces.strike(V(0, 1, 0), V(1, -1, 0))
  check(ground?.kind === 'ground' && ground.ny > 0.99, 'the ground is ground')
  const water = surfaces.strike(V(40, 1, 0), V(41, -1, 0))
  check(water?.kind === 'water' && near(water.y, 0.5, 0.02), 'water is met at its level')
  check(surfaces.strike(V(40, 0.2, 0), V(40, 0.4, 0.5)) === null, 'an arrow shot under water flies until it is out')
  const slope = new Surfaces({ ...world, field: { heightAt: (x) => x * 3 }, stone: [] })
  check(slope.strike(V(-1, 1, 0), V(1, 1, 0))?.kind === 'stone', 'ground too steep to be ground is cliff')
}

console.log('landings')
{
  const d = V(1, 0, 0)
  const wall = surfaces.strike(V(9, 1, 0), V(12, 1, 0))
  let low = true, off = true
  for (let i = 0; i < 50; i++) {
    const l = landingOf('a', 0.2, wall, d, 1, surfaces)
    if (!near(l.ry, 0, 0.05)) low = false
    if (!(l.rx < 10)) off = false
  }
  check(off && low, 'off stone it comes to rest on the ground on the side it came from')
  check(landingOf('a', 0.2, { ...wall, kind: 'ground' }, d, 0, surfaces).how === 'lie', 'an arrow let fall lies on the ground')
  const m = new THREE.Matrix4()
  const stuck = landing({ how: 'wood' })
  const a = tipOf(landedMatrix(stuck, 0.02, m)), b = tipOf(landedMatrix(stuck, 5, m))
  check(a.distanceTo(b) < 1e-6 && b.x > stuck.x, 'a stuck arrow shakes about its tip, which is in the wood')
  const back = V(0, 0, 0).applyMatrix4(landedMatrix(stuck, 0.02, m)).distanceTo(V(0, 0, 0).applyMatrix4(landedMatrix(stuck, 5, m)))
  check(back > 0.01, 'and its nock moves as it does', `${back.toFixed(3)} m`)
  const l = landingOf('a', 0.2, wall, d, 1, surfaces, () => 0.5)
  check(tipOf(landedMatrix(l, 0, m)).distanceTo(V(l.x, l.y, l.z)) < 0.01 && tipOf(landedMatrix(l, 9, m)).distanceTo(V(l.rx, l.ry, l.rz)) < 1e-6, 'a bounce starts where it struck and ends where it rests')
  let jump = 0
  for (let t = 0; t < 3; t += 0.01) jump = Math.max(jump, tipOf(landedMatrix(l, t, m)).distanceTo(tipOf(landedMatrix(l, t + 0.01, m))))
  check(jump < 0.25, 'and never jumps on the way', `${jump.toFixed(3)} m in 10 ms`)
}

console.log('bodies')
{
  const eye = V(5, 1.6, 0)
  const k = strikeBody(V(0, 1, 0), V(10, 1, 0), eye, 1)
  check(k !== null && near(k * 10, 5 - 0.24, 0.08), 'a chest is struck at its skin')
  check(strikeBody(V(0, 1.6, 0), V(10, 1.6, 0), eye, 1) !== null, 'a head is struck')
  check(strikeBody(V(0, 1, 0.5), V(10, 1, 0.5), eye, 1) === null && strikeBody(V(0, 2, 0), V(10, 2, 0), eye, 1) === null, 'an arrow beside or over is a miss')
}

console.log('creatures')
{
  const shape = { f: 0, s: 0, half: 0.5, r: 0.25, cross: false, h: 1.2 }
  check(near(enters(V(-3, 0.6, 0), V(3, 0.6, 0), shape) * 6, 2.25, 0.04), 'an arrow at its chest enters at the skin')
  check(enters(V(0, 1.4, -3), V(0, 1.4, 3), shape) === null && enters(V(0.9, 0.6, -3), V(0.9, 0.6, 3), shape) === null, 'one over its back or past its nose is a miss')
  check(near(sink(V(0, 0.6, -0.25), V(0, 0, 1), shape), 0.12, 0.031) && sink(V(0, 0.6, -0.25), V(1, 0, 0), shape) <= 0.151, 'the tip goes in no further than the middle')

  // A dragon off her right, turned and pitched, its body drawn at twice its mesh's size.
  const at = new THREE.Matrix4().compose(V(20, 5, 3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1, 0.4, 'YZX')), V(2, 2, 2))
  const struck = []
  const dragon = { key: '3:4', k: 2, fell: null, puppet: { group: { matrix: at } }, x: 20, y: 5, z: 3, heading: 1 }
  const layers = { dragons: { asset: { height: 0.5 }, byKey: new Map([['3:4', dragon]]), shot: (...a) => struck.push(a) }, wildlife: null }
  const mid = V(0.1, 0.25, 0).applyMatrix4(at)
  const a = mid.clone().add(V(0, 0, -4)), b = mid.clone().add(V(0, 0, 4))
  const hit = strikeCreature(a, b, 1, layers)
  check(hit !== null && hit.target === 'd:3:4' && landingFromWire(landingToWire(landing({ how: 'body', target: hit.target }))).target === 'd:3:4', 'a dragon is struck, by a name the wire carries')
  check(strikeCreature(a, b, hit.k - 0.01, layers) === null, 'but not behind what the arrow met first')
  const frame = new THREE.Matrix4()
  const here = () => { creatureFrame('d:3:4', layers, frame); return hit.at.clone().applyMatrix4(frame) }
  check(creatureFrame('d:3:4', layers, frame) && here().distanceTo(a.clone().lerp(b, hit.k)) < 0.15 && near(frame.getMaxScaleOnAxis(), 1), 'its frame puts the tip back where it went in, unscaled')
  const was = here()
  at.premultiply(new THREE.Matrix4().makeTranslation(7, 0, 0))
  check(near(here().distanceTo(was), 7, 1e-4), 'and carries the arrow as it goes')
  woundCreature('d:3:4', 1, true, 50, layers)
  woundCreature('d:3:4', 1, false, 50, layers)
  woundCreature('d:3:4', 0.1, true, 50, layers)
  check(struck.length === 1 && struck[0][1] === 10 && struck[0][2] === 50, 'it is hurt once for a full draw, by the one who shot, and not by a feeble one')
  layers.dragons.byKey.clear()
  check(creatureFrame('d:3:4', layers, frame) === false && creatureFrame('w:1', layers, frame) === false, 'gone, it carries nothing')
  check(throws(() => creatureFrame('l:1:2', layers, frame)) && throws(() => creatureFrame('nobody', layers, frame)), 'a body no arrow sticks in is refused')

  const drake = { puppet: { group: { matrix: new THREE.Matrix4().makeTranslation(5, 0, 0) } }, rise: 1, k: 1 }
  const off = strikeCreature(V(0, 0.5, 0), V(9, 0.5, 0), 1, { boneDrakes: { drakes: new Map([[1, drake]]), rests: {}, asset: { height: 1 } } })
  check(off.stone !== undefined && off.stone.nx < -0.99 && off.target === undefined, 'bones and stone throw it back')
}

console.log('four-legged bodies')
{
  // The shipped meshes, their corners as drawn: an arrow is in one of them where its skin is.
  for (const [file, extras] of [['moor-stag', 'quadruped'], ['red-fox', 'quadruped'], ['rumpus', 'rumpus']]) {
    const { json, bin } = readGlb(new URL(`../public/creatures/${file}.glb`, import.meta.url))
    const prim = json.meshes[0].primitives[0], frame = json.scenes[0].extras[extras].frame
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(readAccessor(json, bin, prim.attributes.POSITION)), 3))
    geo.setIndex(Array.from(readAccessor(json, bin, prim.indices)))
    const k = 2, c = { key: 'a', act: 'stand', k, sp: { asset: { tiers: [geo], frame } }, puppet: null, x: 4, y: 1, z: 7, heading: 0.8 }
    const layers = { wildlife: { bodies: () => [c], byKey: new Map([['a', c]]), corpses: [] } }
    const world = new THREE.Matrix4().compose(V(c.x, c.y, c.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), c.heading), V(k, k, k))
    const drawn = geo.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(frame.yaw).setPosition(...frame.t)).applyMatrix4(world)
    drawn.computeBoundingBox()
    const mesh = new THREE.Mesh(drawn, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    const box = drawn.boundingBox, mid = box.getCenter(V(0, 0, 0)), ray = new THREE.Raycaster(), at = new THREE.Matrix4()
    let on = 0, hits = 0, missed = 0, air = 0, adrift = 0
    const random = mulberry32(5)
    for (let i = 0; i < 300; i++) {
      const turn = random() * 2 * Math.PI, to = V(box.min.x + random() * (box.max.x - box.min.x), box.min.y + random() * (box.max.y - box.min.y), box.min.z + random() * (box.max.z - box.min.z))
      const d = V(Math.cos(turn), -0.1, Math.sin(turn)).normalize(), a = to.clone().addScaledVector(d, -5), b = to.clone().addScaledVector(d, 5)
      ray.set(a, d); ray.far = 10
      const seen = ray.intersectObject(mesh), hit = strikeCreature(a, b, 1, layers)
      if (seen.length > 0) { on++; if (hit === null) missed++ }
      if (hit === null) continue
      hits++
      if (seen.length === 0) air++
      creatureFrame(hit.target, layers, at)
      const tip = hit.at.clone().applyMatrix4(at).sub(a).dot(d)
      if (seen.length > 0 && !(tip > seen[0].distance - 0.05 && tip < seen[seen.length - 1].distance + 0.05)) adrift++
    }
    check(on > 60 && missed / on < 0.02 && air / hits < 0.02 && adrift === 0, `${file}: an arrow sticks where its body is drawn, and flies by where it is not`, `${on} aimed at it, ${missed} missed; ${hits} struck, ${air} in air just off it, ${adrift} adrift`)
  }
}

console.log('flights')
{
  const f = new Flights()
  f.setRoom('overworld')
  check(f.add(shot(), 0, V(-0.5, 1.5, 0)) && !f.add(shot(), 0), 'an arrow is known once')
  const landed = []
  const test = (a, b, s, t, dt) => { const hit = surfaces.strike(a, b); return hit && landingOf(s.id, t + hit.k * dt, hit, V(1, 0, 0), s.power, surfaces) }
  for (let i = 0; i < 60; i++) f.update(1 / 72, test, (a) => landed.push(a))
  check(landed.length === 1 && landed[0].mine && landed[0].landing.how === 'stone', 'hers lands once, on the wall in its way')
  f.add(shot({ id: 'peer' }), 0)
  let asked = 0
  for (let i = 0; i < 60; i++) f.update(1 / 72, () => { asked++; return null }, () => {})
  check(asked === 0, 'a peer\'s arrow is never tested here')
  check(f.land(landing({ id: 'peer', t: 0.5 }), 0) && !f.land(landing({ id: 'peer' }), 0), 'a landing is taken once')
  const told = []
  f.update(1 / 72, test, (a) => told.push(a.shot.id))
  f.update(1 / 72, test, (a) => told.push(a.shot.id))
  check(told.length === 1 && told[0] === 'peer', 'and is heard once')
  f.add(shot({ id: 'old' }), 100)
  f.land(landing({ id: 'old', t: 0.5 }), 100)
  f.update(1 / 72, test, (a) => told.push(a.shot.id))
  check(told.length === 1 && f.has('old'), 'one that landed before she came stands silent')
  f.add(shot({ id: 'lost' }), 0)
  f.update(LOST_S + 1, () => null, () => {})
  f.update(0.01, () => null, () => {})
  check(!f.has('lost') && f.has('old'), 'an arrow never landed is forgotten')
  f.add(shot({ id: 'inbody' }), 0)
  f.land(landing({ id: 'inbody', how: 'body', t: 0.5, target: 'deer:1' }), 0)
  f.update(BODY_S, () => null, () => {})
  f.update(0.01, () => null, () => {})
  const stood = f.has('inbody')
  f.update(0.5, () => null, () => {})
  f.update(0.01, () => null, () => {})
  check(stood && !f.has('inbody') && f.has('old'), `one in a body is gone ${BODY_S} s after it struck, one in the ground stays`)
  const other = f.list.find((a) => a.shot.id === 'old')
  f.setRoom('cave:1')
  check(f.matrixOf(other, () => true, () => null, new THREE.Matrix4()) === null, 'another room\'s arrows are not drawn')
  for (let i = 0; i < CAP + 5; i++) f.add(shot({ id: `n${i}` }), 0)
  check(f.list.length === CAP && !f.has('old'), `the newest ${CAP} are kept`)
}

console.log('the bow in her hands')
{
  const pool = new ArcheryPools()
  // A box a bow's size: its ends are the limbs' tips.
  const box = new THREE.BoxGeometry(0.03, 1, 0.03, 1, 8, 1)
  const asset = { pos: box.attributes.position.array, nrm: box.attributes.normal.array, uv: box.attributes.uv.array, idx: [...box.index.array], map: null }
  pool.wear(asset, asset, (m) => m)
  const bows = new Bows(pool)
  const archery = new Archery(pool)
  const rec = bows.slot()
  const held = { left: rec, right: null, desk: null }
  const at = { left: V(0.6, 1.3, 0), right: V(0, 0, 0) }
  let down = false
  const shots = [], pulses = [], changes = []
  const w = {
    eye: V(0, 1.6, 0), turn: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -Math.PI / 2), scale: 1, peers: [],
    desk: { down: false, origin: V(0, 1.6, 0), dir: V(1, 0, 0) },
    holding: (key) => held[key], handAt: (key, p, q) => { p.copy(at[key]); q.identity() }, pressed: () => down,
    changed: () => changes.push(rec.arrow), pulse: (key, k) => pulses.push([key, k]), shoot: (s) => shots.push(s), sound() {},
  }
  const bowAt = new THREE.Matrix4()
  const frame = () => {
    pool.begin()
    for (const key of ['left', 'right', 'desk']) if (held[key]) pool.put(held[key], bowAt.makeTranslation(at.left.x, at.left.y, at.left.z), true)
    pool.end()
    archery.update(1 / 72, w)
    pool.flush(w.eye)
  }
  frame()
  check(pool.sets.quiver.mesh.count === 1 && pool.sets.arrow.mesh.count === 6 && pool.sets.string.mesh.count === 2, 'a held bow brings its string and a quiver of six')
  const hip = quiverMatrix(w.eye, 0, 1, 1, new THREE.Matrix4())
  check(V(0, 0, 0).applyMatrix4(hip).z > 0.1, 'the quiver hangs at the drawing hand\'s side')
  check(V(0, 0, 0).applyMatrix4(hip).x < 0 && V(0, 0.275, 0).applyMatrix4(hip).x < 0.05, 'by her hip, its mouth no further out than her eyes')
  down = true
  at.right.set(0, 1.5, 0.6)
  check(!archery.take('right', w), 'a hand away from the quiver takes nothing')
  at.right.copy(V(0, 0.4, 0).applyMatrix4(hip))
  check(archery.take('right', w) && rec.arrow === IN_HAND && archery.busy('right'), 'a hand at it takes an arrow, and the room is told')
  frame()
  check(pool.sets.arrow.mesh.count === 7, 'the arrow is in her hand')
  at.right.set(0.4, 1.3, 0)
  for (let i = 0; i < 5; i++) frame()
  check(rec.arrow === NOCKED, 'brought to the string it is nocked')
  pulses.length = 0
  for (let i = 0; i <= 60; i++) { at.right.x = 0.4 - 0.6 * (i / 60); frame() }
  check(pulses.length >= 6 && pulses.every(([key]) => key === 'right'), 'drawing ticks in the drawing hand', `${pulses.length} ticks`)
  pulses.length = 0
  down = false
  frame()
  check(shots.length === 1 && shots[0].power > 0.8 && shots[0].dx > 0.99, 'let go, it is shot down the line of her hands', JSON.stringify(shots[0]))
  check(pulses.length === 1 && pulses[0][0] === 'right', 'the string hand kicks first')
  for (let i = 0; i < Math.ceil(RECOIL_S * 72) + 2; i++) frame()
  check(pulses.length === 2 && pulses[1][0] === 'left', 'and the bow hand after it')
  check(rec.arrow === NONE && !archery.busy('right'), 'and the string is bare')
  down = true
  at.right.copy(V(0, 0.4, 0).applyMatrix4(hip))
  archery.take('right', w)
  at.right.set(0, 1.4, 0.6)
  frame()
  down = false
  frame()
  check(shots.length === 2 && shots[1].power === 0, 'an arrow let go off the string falls')
  held.left = null
  frame()
  check(Object.values(pool.sets).every((s) => s.mesh.count === 0 && !s.mesh.visible && (s.over === null || !s.over.visible)), 'with no bow out nothing is drawn')
  held.left = rec
  pool.raised = true
  frame()
  check(pool.sets.bow.over.count === 1 && pool.sets.bow.mesh.count === 0 && pool.overMesh.count > 0, 'under the menu her bow draws with her hands')
  held.left = null
  pool.raised = false
  held.desk = bows.slot()
  shots.length = 0
  w.desk.down = true
  for (let i = 0; i < 90; i++) frame()
  w.desk.down = false
  frame()
  check(shots.length === 1 && shots[0].power === 1 && shots[0].dx > 0.9, 'on the desktop a held press draws and its release shoots')
  const tris = arrowGeometry().getAttribute('position').count / 3
  check(tris < 60, 'an arrow is cheap', `${tris} triangles`)
}

console.log(failures === 0 ? '\ncheck-archery: all ok' : `\ncheck-archery: ${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
