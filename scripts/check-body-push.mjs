// Node-side gates for the push out of a body that has come to stand where she is (src/v2/body-push.js): a scripted body, a real Player on a real
// WalkSurface, and where she is frame by frame.
//
//   node scripts/check-body-push.mjs

import * as THREE from 'three'

import { BodyPush, PUSH, peopleLayer } from '../src/v2/body-push.js'
import { WalkSurface, shapeAt } from '../src/v2/walk.js'
import { Player, LOCOMOTION } from '../src/player.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

const GROUND = 60, DT = 1 / 72
const STILL = { move: 0, strafe: 0, turn: 0, vertical: 0 }
const CAPSULE = { f: 0, s: 0, half: 1.5, r: 0.5, cross: false }

/** A body layer holding one capsule at (x, z), its feet at y and `tall` high; `asked` counts the times it was looked at. */
const beast = (x, z, { heading = 0, y = GROUND, tall = 2, shape = CAPSULE } = {}) => ({
  x, z, heading, y, tall, asked: 0,
  bodyAt(px, pz, pad, out, skip, walk) {
    this.asked++
    if (walk !== undefined && !walk.level(this.y, this.y + this.tall)) return null
    return shapeAt(px, pz, this.x, this.z, this.heading, 1, shape, pad, out)
  },
})

/** Her standing at the origin of `ground`, with stone boxes [x0, x1, z0, z1, bottom, top] and water at `level`; `solid` bodies are her walk's, `soft` the push's alone. */
function world({ solid = [], soft = [], boxes = [], ground = () => GROUND, level } = {}) {
  const inside = (b, x, z) => x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3]
  const stone = {
    columnAt(x, z, minSize, out) {
      let w = 0
      for (const b of boxes) if (inside(b, x, z)) { out[w * 2] = b[4]; out[w * 2 + 1] = b[5]; w++ }
      return w
    },
    blockTopAt: (x, z) => boxes.reduce((top, b) => (inside(b, x, z) ? Math.max(top, b[5]) : top), -Infinity),
  }
  const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera()
  camera.position.y = LOCOMOTION.eyeHeight
  rig.add(camera)
  const walk = new WalkSurface({ heightAt: ground }, stone, { trunkAt: () => null })
  if (level !== undefined) walk.setWater(() => level, () => 0)
  for (const b of solid) walk.addBody(b)
  const player = new Player(rig, camera, walk)
  player.spawnAt(0, 0)
  player.smoothY = player.standY = rig.position.y = ground(0, 0)
  rig.updateMatrixWorld(true)
  const push = new BodyPush(player, soft)
  /** `s` seconds, `each(t)` before every frame; the x, z and speed of every frame. */
  const run = (s, each = () => {}, free = true, go = STILL) => {
    const path = []
    for (let f = 0; f < Math.round(s / DT); f++) {
      each(f * DT)
      player.update(DT, go)
      const x = rig.position.x, z = rig.position.z
      push.update(DT, free)
      rig.updateMatrixWorld(true)
      path.push({ x: rig.position.x, z: rig.position.z, v: Math.hypot(rig.position.x - x, rig.position.z - z) / DT, active: push.active })
    }
    return path
  }
  return { player, push, run, rig, pad: walk.trunkPad }
}
const at = (p) => `${p.x.toFixed(2)}, ${p.z.toFixed(2)}`

console.log('out of a still body')
{
  // Its axis along x, 0.3 to her north: the near edge is 0.5 + pad - 0.3 south of her.
  const w = world({ solid: [beast(0, -0.3)] }), edge = 0.5 + w.pad - 0.3
  const path = w.run(3), end = path.at(-1), first = path.findIndex((p) => p.active), done = path.findIndex((p) => Math.abs(p.z - end.z) < 1e-6)
  check(Math.abs(end.x) < 1e-6 && end.z > edge && end.z < edge + 2 * PUSH.gap, 'she is set down just past its nearest edge', `at ${at(end)}, edge ${edge.toFixed(2)}`)
  const took = (done - first) * DT, half = path[first + Math.round(0.5 / DT)].z / end.z
  check(took > 0.9 && took < 1.05 && Math.abs(half - 0.5) < 0.05, 'over a second, half of it at half the way', `${took.toFixed(2)} s, ${half.toFixed(2)} at 0.5 s`)
  const peak = Math.max(...path.map((p) => p.v)), jerk = Math.max(...path.slice(1).map((p, i) => Math.abs(p.v - path[i].v)))
  check(Math.abs(peak - 1.5 * end.z) < 0.1 && jerk < peak * 0.1, 'easing in and out with no jolt', `peak ${peak.toFixed(2)} m/s, largest change a frame ${jerk.toFixed(3)}`)
  check(!end.active, 'and the push ends once she is clear')
  const deep = world({ solid: [beast(0, -0.01, { shape: { ...CAPSULE, half: 0.1, r: 2.5 } })] }), slow = deep.run(4)
  check(Math.max(...slow.map((p) => p.v)) <= PUSH.speed + 1e-6 && slow.at(-1).z > 2.5, 'out of a deep one never faster than the cap', `${Math.max(...slow.map((p) => p.v)).toFixed(2)} m/s, to ${at(slow.at(-1))}`)
}

console.log('by a moving body')
{
  // Walking into her flank at 0.8 m/s.
  const b = beast(0, -2.5), w = world({ solid: [b] })
  const path = w.run(8, () => { b.z += 0.8 * DT }), on = path.slice(Math.round(5 / DT))
  const depth = on.map((p, i) => 0.5 + w.pad - (p.z - (-2.5 + 0.8 * (Math.round(5 / DT) + i + 1) * DT)))
  check(Math.max(...depth) < 0.02 && on.every((p) => p.v > 0.6 && p.v < 1), 'one that keeps walking carries her ahead of it, steadily', `deepest ${Math.max(...depth).toFixed(3)} m, ${Math.min(...on.map((p) => p.v)).toFixed(2)}-${Math.max(...on.map((p) => p.v)).toFixed(2)} m/s`)
  // A drake's walk and a person's, met from the first: the ease is begun before they touch her.
  for (const v of [0.7, 1.3]) {
    const c = beast(0, -4), cw = world({ solid: [c] })
    let deep = -Infinity
    cw.run(9, () => { deep = Math.max(deep, 0.5 + cw.pad - (cw.rig.position.z - c.z)); c.z += v * DT })
    check(deep < 0.02, `one walking at her at ${v} m/s never gets into her`, `${(deep * 100).toFixed(0)} cm`)
  }
  const led = beast(0.9, -5.4, { shape: { f: 0, s: 0, half: 0, r: 0.3, cross: false } }), lead = [0, GROUND, -5, 0.2, 1.7], lw = world({ solid: [led], soft: [peopleLayer((add) => add(...lead))] })
  let in2 = -Infinity
  lw.run(5, () => { in2 = Math.max(in2, 0.2 + lw.pad - Math.hypot(lw.rig.position.x, lw.rig.position.z - lead[2])); lead[2] += 1 * DT; led.z += 1 * DT })
  check(in2 < 0.02, 'nor does one leading a beast beside it', `${(in2 * 100).toFixed(0)} cm`)
  const by = beast(0.95, -6, { shape: { f: 0, s: 0, half: 0, r: 0.3, cross: false } }), bw = world({ solid: [by] }), passed = bw.run(9, () => { by.z += 1.3 * DT }).at(-1)
  check(passed.x === 0 && passed.z === 0, 'one walking past half a metre off leaves her be')
  // Her own walk up to a still one, and along its side.
  const still = beast(0, -2), sw = world({ solid: [still] })
  const walked = [0, -0.8, -1.5, 1.5].flatMap((yaw) => { sw.rig.rotation.y = yaw; return sw.run(1.5, () => {}, true, { ...STILL, move: 1 }) })
  check(walked.every((p) => !p.active) && Math.min(...walked.map((p) => p.z)) < -1.2, 'nor does a still one when she walks up to it and along it', `she is at ${at(sw.rig.position)}`)
  // A head swinging round: the capsule reaching 4 m ahead of its middle turns at 0.5 rad/s through where she stands.
  const arm = { f: 2.2, s: 0, half: 1.8, r: 0.5, cross: false }, t = beast(0, 3, { heading: -0.2, shape: arm }), tw = world({ solid: [t] })
  let back = 0, was = 0
  const swung = tw.run(9, (s) => { if (s < 4) t.heading += 0.5 * DT })
  for (const p of swung) { const a = Math.atan2(p.x, 3 - p.z); if (a > was + 0.02) back++; was = Math.min(was, a) }
  const e = swung.at(-1), ob = { x: 0, z: 0, r: 0 }
  check(t.bodyAt(e.x, e.z, tw.pad, ob) === null && Math.hypot(e.x, e.z) > 1 && back === 0, 'a head turning through her sweeps her round and leaves her clear of it', `at ${at(e)}`)
  // A running strider's 8 m/s overruns her.
  const fast = beast(0, -8), fw = world({ solid: [fast] }), run = fw.run(4, () => { fast.z += 8 * DT })
  check(Math.max(...run.map((p) => p.v)) <= PUSH.speed + 1e-6 && Math.hypot(run.at(-1).x, run.at(-1).z) < 2.5, 'one that runs passes over her rather than dragging her along', `left at ${at(run.at(-1))}`)
}

console.log('where she may be put')
{
  // Nearest edge south at 0.35; each of these takes that side away.
  const b = () => beast(0, -0.3)
  const walled = world({ solid: [b()], boxes: [[-5, 5, 0.3, 1, GROUND - 1, GROUND + 4]] }).run(3).at(-1)
  check(walled.z < 0.3 && Math.hypot(walled.x, walled.z) > 0.5, 'with a wall behind her she goes another way, not into it', `at ${at(walled)}`)
  const ledge = world({ solid: [b()], ground: (x, z) => (z > 0.2 ? GROUND - 3 : GROUND) }).run(3).at(-1)
  check(ledge.z <= 0.2 && Math.hypot(ledge.x, ledge.z) > 0.5, 'nor is she put over a ledge', `at ${at(ledge)}`)
  const lake = world({ solid: [b()], ground: (x, z) => (z > 0.2 ? GROUND - 3 : GROUND), level: GROUND - 0.5 }).run(3).at(-1)
  check(lake.z <= 0.2 && Math.hypot(lake.x, lake.z) > 0.5, 'nor into deep water', `at ${at(lake)}`)
  const ford = world({ solid: [b()], ground: () => GROUND, level: GROUND + 0.2 }).run(3).at(-1)
  check(Math.abs(ford.x) < 1e-6 && ford.z > 0.3, 'while ankle-deep water is ground', `at ${at(ford)}`)
  const pit = world({ solid: [beast(0, 0, { shape: { ...CAPSULE, half: 0.1, r: 2 } })], boxes: [[-9, 9, 0.5, 9, GROUND - 1, GROUND + 4], [-9, 9, -9, -0.5, GROUND - 1, GROUND + 4], [0.5, 9, -9, 9, GROUND - 1, GROUND + 4], [-9, -0.5, -9, 9, GROUND - 1, GROUND + 4]] }).run(3)
  check(pit.every((p) => p.x === 0 && p.z === 0), 'and walled in all round she stays put')
  const two = world({ solid: [beast(0, -0.35), beast(0, 0.35)] }).run(5), last = two.at(-1), settled = two.slice(Math.round(3 / DT))
  check(Math.abs(last.x) > 1.5 || Math.abs(last.z) > 0.85, 'between two bodies she leaves both', `at ${at(last)}`)
  check(settled.every((p) => p.x === last.x && p.z === last.z), 'and is not passed to and fro between them')
}

console.log('who is pushed, and by what')
{
  const high = world({ solid: [beast(0, 0, { y: GROUND + 4 })] }).run(2).at(-1), low = world({ solid: [beast(0, 0, { y: GROUND - 6 })] }).run(2).at(-1)
  check(high.x === 0 && high.z === 0 && low.x === 0 && low.z === 0, 'a body over her head or in the cave below leaves her be')
  const held = world({ solid: [beast(0, -0.3)] }).run(2, () => {}, false).at(-1)
  check(held.x === 0 && held.z === 0, 'and nothing moves her while she is not free')
  const folk = [[0, GROUND, -0.1, 0.3, 1.7]], p = world({ soft: [peopleLayer((add) => { for (const f of folk) add(...f) })] }), end = p.run(3).at(-1)
  check(end.z > 0.2 + p.pad && end.z < 0.2 + p.pad + 2 * PUSH.gap, 'a person standing in her eases her off by their girth', `at ${at(end)}`)
}

console.log('what it costs')
{
  const looks = (x, s = 20) => { const b = beast(x, 0), w = world({ solid: [b] }); w.run(1.5); b.asked = 0; w.run(s); return b.asked / s }
  const far = looks(30), near = looks(4), close = looks(2.3)
  check(Math.abs(far - 1) < 0.11, 'with no body near she is looked at once a second', `${far.toFixed(2)} asks a second`)
  check(Math.abs(near - 4) < 0.31, 'with one within 4 m, twice, each asking near then close', `${near.toFixed(2)} asks a second`)
  check(close > 34 && close < 41, 'and only with one within 1 m, ten times, each asking near, close twice and touching', `${close.toFixed(2)} asks a second`)
}

console.log(failures ? `\n${failures} FAILED\n` : '\nall body push checks passed\n')
process.exit(failures ? 1 : 0)
