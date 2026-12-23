// Gate for fly mode's keys (player.js _fly): level moves whatever the camera's pitch, space and shift the only climb, and the headset's pointing hand followed pitch and all; and for its speed, set by the nearest terrain on any side (flySpeedAt).
//
//   node scripts/check-fly.mjs
import * as THREE from 'three'
import { WalkSurface } from '../src/v2/walk.js'
import { Player, LOCOMOTION } from '../src/player.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

/** How far a second of `input` carries her, flying 100 m up with the camera at `pitch` and `yaw`: { x, y, z }. */
function fly(input, pitch, yaw = 0) {
  const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera()
  camera.position.y = LOCOMOTION.eyeHeight
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  rig.add(camera)
  const player = new Player(rig, camera, new WalkSurface({ heightAt: () => 0 }, { columnAt: () => 0, blockTopAt: () => -Infinity }, { trunkAt: () => null }))
  player.spawnAt(0, 0)
  player.setFlying(true)
  rig.position.y = 100
  rig.updateMatrixWorld(true)
  const from = rig.position.clone()
  for (let f = 0; f < 60; f++) { player.update(1 / 60, { move: 0, strafe: 0, lift: 0, turn: 0, instant: true, ...input }); rig.updateMatrixWorld(true) }
  return rig.position.clone().sub(from)
}
const show = (v) => v.toArray().map((n) => n.toFixed(1)).join(', '), near = (a, b) => Math.abs(a - b) < 0.05 * Math.max(1, Math.abs(b))

for (const [name, pitch] of [['level', 0], ['down 60 degrees', -1.05], ['straight down', -Math.PI / 2], ['up 60 degrees', 1.05]]) {
  const w = fly({ move: 1 }, pitch), d = fly({ strafe: 1 }, pitch), flat = fly({ move: 1 }, 0)
  check(Math.abs(w.y) < 1e-6 && w.z < -1 && near(w.z, flat.z) && Math.abs(w.x) < 1e-3, `looking ${name}, W goes ahead level and as fast as ever`, show(w))
  check(Math.abs(d.y) < 1e-6 && d.x > 1 && Math.abs(d.z) < 1e-3, `looking ${name}, D goes right level`, show(d))
}
const turned = fly({ move: 1 }, -0.8, Math.PI / 2)
check(turned.x < -1 && Math.abs(turned.z) < 1e-3 && Math.abs(turned.y) < 1e-6, 'W follows the camera\'s heading', show(turned))
const up = fly({ lift: 1 }, -1), down = fly({ lift: -1 }, 1)
check(up.y > 1 && down.y < -1 && Math.hypot(up.x, up.z, down.x, down.z) < 1e-6, 'space goes straight up and shift straight down, wherever she looks', `${show(up)} and ${show(down)}`)
const hand = fly({ move: 1, flyDirection: new THREE.Vector3(0, -0.6, -0.8) }, 0)
check(near(hand.y / hand.z, 0.75), 'the headset\'s hand steers up and down as well', show(hand))

/** The fly speed at (x, y, z) over a ground of `heightAt`, at her `scale`. */
function speedAt(heightAt, x, y, z = 0, scale = 1) {
  const walk = new WalkSurface({ heightAt }, { columnAt: () => 0, blockTopAt: () => -Infinity }, { trunkAt: () => null }, { scale })
  return new Player(new THREE.Group(), new THREE.PerspectiveCamera(), walk, { scale }).flySpeedAt(new THREE.Vector3(x, y, z))
}
const flat = () => 0
const flatAt = (d) => speedAt(flat, 0, d)
// A mesa with a sheer 300 m drop at x = 0, its top at 0.
const mesa = (x) => (x < 0 ? 0 : -300)
check(near(flatAt(2), LOCOMOTION.flyLowSpeed) && near(flatAt(500), LOCOMOTION.flyHighSpeed) && flatAt(100) > flatAt(50), 'over flat ground the speed still follows her height', `${flatAt(2).toFixed(0)}, ${flatAt(100).toFixed(0)}, ${flatAt(500).toFixed(0)} m/s`)
const rim = speedAt(mesa, -1, 10), past = speedAt(mesa, 1, 10)
check(Math.abs(past - rim) < 0.1 * rim, 'crossing the rim of a 300 m cliff hardly changes her speed', `${rim.toFixed(1)} then ${past.toFixed(1)} m/s`)
// A canyon 60 m wide and 300 m deep, along z.
const canyon = (x) => (Math.abs(x) < 30 ? -300 : 0)
const mid = speedAt(canyon, 0, -50)
check(mid >= flatAt(30) * 0.99 && mid < flatAt(30) * 1.15, 'midway between canyon walls 30 m off she flies as she would 30 m up', `${mid.toFixed(1)} against ${flatAt(30).toFixed(1)} m/s`)
check(near(speedAt((x) => canyon(x * 2) / 2, 0, -25, 0, 0.5), mid / 2), 'at half size in a canyon half as big she flies half as fast')

/** A flight of `seconds` at 60 Hz with `inputAt(frame)`, from (x, y, 0) over `heightAt`: the searches made for the nearest terrain, each frame's speed and x, the least height over the ground, and where she ends. */
function flight(heightAt, x, y, seconds, inputAt) {
  const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera()
  camera.position.y = LOCOMOTION.eyeHeight
  rig.add(camera)
  const player = new Player(rig, camera, new WalkSurface({ heightAt }, { columnAt: () => 0, blockTopAt: () => -Infinity }, { trunkAt: () => null }))
  player.spawnAt(x, 0)
  player.setFlying(true)
  rig.position.y = y
  rig.updateMatrixWorld(true)
  let reads = 0, low = Infinity
  const read = player._findNearest.bind(player), speeds = [], xs = []
  player._findNearest = (o) => { reads++; read(o) }
  for (let f = 0; f < seconds * 60; f++) {
    player.update(1 / 60, { move: 0, strafe: 0, lift: 0, turn: 0, instant: true, ...inputAt(f) })
    rig.updateMatrixWorld(true)
    speeds.push(player.speed)
    xs.push(rig.position.x)
    low = Math.min(low, rig.position.y - heightAt(rig.position.x, rig.position.z))
  }
  return { reads, speeds, xs, low, end: rig.position.clone() }
}
const hover = flight(flat, 0, 100, 2, () => ({}))
check(hover.reads === 0, 'hovering searches no terrain', `${hover.reads} searches in 2 s`)
const cruise = flight(flat, 0, 100, 2, () => ({ strafe: 1 }))
check(cruise.reads >= 11 && cruise.reads <= 13, 'flying searches it about 6 times a second', `${cruise.reads} searches in 2 s`)
const off = flight(flat, 0, 100, 1, (f) => (f < 30 ? {} : { strafe: 1 }))
check(near(off.speeds[30], flatAt(100)), 'she sets off from a hover at full speed', `${off.speeds[30].toFixed(0)} m/s`)
// At a sheer wall 300 m high from 200 m off, 150 m up its face.
const wall = flight((x) => (x < 200 ? 0 : 300), 0, 150, 1.5, () => ({ strafe: 1 }))
const drops = wall.speeds.slice(1).map((v, i) => Math.abs(v - wall.speeds[i]) / wall.speeds[i])
const met = wall.speeds[wall.xs.findIndex((x) => x >= 200)]
check(met < 0.1 * wall.speeds[0], 'flown at a cliff she has slowed by nine tenths when she meets it', `${wall.speeds[0].toFixed(0)} to ${met?.toFixed(0)} m/s`)
check(Math.max(...drops) < 0.15, 'and with no sudden step in her speed', `${(100 * Math.max(...drops)).toFixed(1)}% at most in a frame`)
const slope = flight((x) => Math.max(0, x), -300, 100, 5, () => ({ strafe: 1 }))
check(slope.low >= -1e-6 && slope.end.x > 100, 'and into a rising slope, she never dips under the ground', `${slope.low.toFixed(2)} m at the least`)

/** Sinks for 3 s from 5 m over the origin of `walk`, then flies level for a second: her feet's height after each. */
function sink(walk, scale = 1) {
  const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera()
  camera.position.y = LOCOMOTION.eyeHeight * scale
  rig.add(camera)
  const player = new Player(rig, camera, walk, { scale })
  player.spawnAt(0, 0)
  player.setFlying(true)
  rig.position.y += 5
  rig.updateMatrixWorld(true)
  const run = (n, input) => { for (let f = 0; f < n; f++) { player.update(1 / 60, { move: 0, strafe: 0, lift: 0, turn: 0, instant: true, ...input }); rig.updateMatrixWorld(true) } return rig.position.y }
  return { down: run(180, { lift: -1 }), along: run(60, { strafe: 1 }), x: rig.position.x, flying: player.flying }
}
const none = { trunkAt: () => null }
// A slab of stone 3 m thick over everything.
const slab = { columnAt: (x, z, min, out) => { out[0] = -1; out[1] = 3; return 1 }, blockTopAt: () => 3 }
const bareStone = { columnAt: () => 0, blockTopAt: () => -Infinity }
const room = new WalkSurface({ heightAt: flat }, bareStone, none)
room.flyThrough = true
for (const [name, walk, top, scale] of [
  ['the ground', new WalkSurface({ heightAt: flat }, bareStone, none), 0, 1],
  ['the ground at half size', new WalkSurface({ heightAt: flat }, bareStone, none, { scale: 0.5 }), 0, 0.5],
  ['a rock', new WalkSurface({ heightAt: flat }, slab, none), 3, 1],
  ['a room\'s floor', room, 0, 1],
]) {
  const s = sink(walk, scale)
  check(s.flying && Math.abs(s.down - top) < 1e-6 && Math.abs(s.along - top) < 1e-6 && s.x > 1, `sunk onto ${name}, she flies along it at the height she stands at`, `feet ${(s.down - top).toFixed(3)} then ${(s.along - top).toFixed(3)} m over it, ${s.x.toFixed(1)} m along`)
}

if (failures > 0) {
  console.log(`\n${failures} FAILED`)
  process.exit(1)
}
console.log('\nall fly checks passed')
