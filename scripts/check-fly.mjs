// Gate for fly mode's keys (player.js _fly): level moves whatever the camera's pitch, space and shift the only climb, and the headset's pointing hand followed pitch and all.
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

if (failures > 0) {
  console.log(`\n${failures} FAILED`)
  process.exit(1)
}
console.log('\nall fly checks passed')
