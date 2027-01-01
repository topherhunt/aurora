// Node-side gate for slippery slopes (Player._slip, WalkSurface.slipAt; design/04-traversability.md).
//
//   node scripts/check-slide.mjs
//
// The real Player on a real WalkSurface over scripted ground, then the shipped island for the places she is set down.

import * as THREE from 'three'
import { WalkSurface } from '../src/v2/walk.js'
import { Player, LOCOMOTION } from '../src/player.js'
import { KINDS, planBuilding } from '../src/buildings/plan.js'
import { CELLAR, TownInteriorStone, rollTownInterior, townFloorAt, townGround } from '../src/v2/rooms/town-interior.js'
import { planShipped } from './lib/island.mjs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

const L = LOCOMOTION
const TOP = 60
const tan = (deg) => Math.tan((deg * Math.PI) / 180)
// Level at TOP to x = 0, falling `deg` toward +x for `run` metres, then level again.
const hill = (deg, run = 20) => ({ heightAt: (x) => TOP - tan(deg) * Math.min(run, Math.max(0, x)) })
// Stone boxes [x0, x1, bottom, top], across every z.
const stone = (boxes = []) => ({
  columnAt(x, z, minSize, out) {
    let n = 0
    for (const b of boxes) if (x >= b[0] && x <= b[1]) { out[n * 2] = b[2]; out[n * 2 + 1] = b[3]; n++ }
    return n
  },
  blockTopAt: (x) => Math.max(-Infinity, ...boxes.filter((b) => x >= b[0] && x <= b[1]).map((b) => b[3])),
})
const bare = { trunkAt: () => null }
const stand = (field, x, { rocks = stone(), trees = bare, level, scale = 1, yaw = 0 } = {}) => {
  const rig = new THREE.Group()
  const camera = new THREE.PerspectiveCamera()
  camera.position.y = L.eyeHeight
  camera.rotation.y = yaw
  rig.add(camera)
  const walk = new WalkSurface(field, rocks, trees, { scale })
  if (level !== undefined) walk.setWater(() => level, () => 0)
  const p = new Player(rig, camera, walk, { scale })
  p.teleportTo(x, 0)
  rig.updateMatrixWorld(true)
  return p
}
const STILL = { move: 0, strafe: 0, lift: 0, turn: 0, unstick: false, instant: false }
const FORWARD = { ...STILL, move: 1 }
// Runs `seconds`; the most health-priced fall, and the frames she slid.
const run = (p, seconds, input = STILL, dt = 1 / 72) => {
  let fell = 0, slid = 0
  for (let f = 0; f < Math.round(seconds / dt); f++) {
    p.update(dt, input)
    p.rig.updateMatrixWorld(true)
    fell = Math.max(fell, p.fell)
    if (p.sliding > 0) slid++
  }
  return { fell, slid }
}
const UP = Math.PI / 2, DOWN = -Math.PI / 2 // yaw facing -x, +x

console.log('\nthe slope')
{
  const p = stand(hill(L.slideDeg - 2), 5)
  check(run(p, 3).slid === 0 && p.rig.position.x === 5, `she stands still on a slope of ${L.slideDeg - 2} degrees`)
  const q = stand(hill(L.slideDeg + 2), 5)
  run(q, 3)
  check(q.rig.position.x > 6 && q.rig.position.z === 0, `landing on one of ${L.slideDeg + 2}, she slides straight down it`, `${(q.rig.position.x - 5).toFixed(2)} m along`)
}

console.log('\na snap turn')
{
  // Her head 0.4 m off the rig in the play space, so a turn about it swings her feet.
  const turned = (field, x, headX, rocks, turns = 3) => {
    const p = stand(field, x, { rocks })
    p.camera.position.x = headX
    p.rig.updateMatrixWorld(true)
    const head = p.headPosition().clone()
    let low = Infinity
    for (let i = 0; i < turns; i++) {
      p.update(1 / 72, { ...STILL, turn: 1 }); p.rig.updateMatrixWorld(true); low = Math.min(low, p.standY)
      p.update(1 / 72, STILL); p.rig.updateMatrixWorld(true); low = Math.min(low, p.standY)
    }
    return { p, low, moved: Math.hypot(p.headPosition().x - head.x, p.headPosition().z - head.z) }
  }
  const flat = turned({ heightAt: () => TOP }, 0, 0.4)
  check(flat.moved < 1e-6 && Math.hypot(flat.p.originPosition().x, flat.p.originPosition().z) > 0.1, 'on open ground turns her about her head, which stays where it is', `${flat.moved.toFixed(4)} m`)
  // A stairwell's edge past x = 0.1, three metres down; her head leans out over it.
  const well = turned({ heightAt: (x) => (x > 0.1 ? TOP - 3 : TOP) }, 0, 0.4)
  check(well.low === TOP && well.p.originPosition().x <= 0.1, 'never swings her feet over the edge of a stairwell', `lowest footing ${well.low}`)
  const wall = turned({ heightAt: () => TOP }, 0, 0.4, stone([[0.1, 0.3, TOP, TOP + 3]]))
  check(wall.p.originPosition().x <= 0.1 && wall.low === TOP, 'nor through a wall she leans at', `feet at x ${wall.p.originPosition().x.toFixed(2)}`)
}
const pace = (deg) => L.slideSpeed * (1 + (deg - L.slideDeg) / L.slideStepDeg)
check(L.slideDeg === 30 && pace(30) === 1 && pace(60) === 4, 'she slides from 30 degrees at 1 m/s, and at 4 m/s down 60')
for (const deg of [35, 60, 75]) for (const hz of [36, 72]) {
  const p = stand(hill(deg, 60), 1)
  run(p, 2, STILL, 1 / hz)
  const paces = []
  let fell = 0
  for (let s = 0; s < 4; s++) {
    const x = p.rig.position.x, y = p.standY
    fell = Math.max(fell, run(p, 0.5, STILL, 1 / hz).fell)
    paces.push(Math.hypot(p.rig.position.x - x, p.standY - y) / 0.5)
  }
  check(paces.every((v) => Math.abs(v - pace(deg)) < 0.02) && fell === 0, `down ${deg} degrees at ${hz} fps she keeps an even ${pace(deg).toFixed(2)} m/s and takes no fall`, paces.map((v) => v.toFixed(3)).join(' '))
}
{
  const p = stand(hill(50, 5), 1)
  run(p, 15)
  const x = p.rig.position.x
  check(run(p, 1).slid === 0 && p.rig.position.x === x && Math.abs(x - 5) < 0.5, 'she comes to rest at its foot', `x = ${x.toFixed(2)} of 5`)
  const half = stand(hill(50), 5, { scale: 0.5 })
  run(half, 2)
  const at = half.rig.position.x
  run(half, 1)
  check(Math.abs((half.rig.position.x - at) * Math.hypot(1, tan(50)) - pace(50) / 2) < 0.01, 'at half size, at half the pace')
}

console.log('walking')
{
  const p = stand(hill(50), -1, { yaw: DOWN })
  run(p, 2, FORWARD)
  const x = p.rig.position.x
  check(x > 0.5 && run(p, 1).slid === 72 && p.rig.position.x > x + 0.5, 'walking onto the slope and letting go, she slides on')
  const climb = (deg, input = FORWARD) => {
    const q = stand(hill(deg, 60), 30, { yaw: UP })
    run(q, 3, input)
    const x = q.rig.position.x
    run(q, 3, input)
    return (x - q.rig.position.x) / 3
  }
  const under = climb(L.slideDeg - 1)
  check(Math.abs(under - L.maxSpeed) < 0.02, `up ${L.slideDeg - 1} degrees she walks at her full pace`, `${under.toFixed(2)} m/s`)
  for (const deg of [32, 45]) {
    const gain = climb(deg), desk = climb(deg, { ...FORWARD, instant: true }), back = pace(deg) * Math.cos((deg * Math.PI) / 180)
    check(Math.abs(gain - (L.maxSpeed / 2 - back)) < 0.02 && Math.abs(desk - (L.deskSpeed / 2 - back)) < 0.02, `up ${deg} at half of it, less the slide`, `headset ${gain.toFixed(2)} m/s, desk ${desk.toFixed(2)} m/s`)
  }
  const r = stand(hill(50, 60), 10)
  check(r.uphillShare(-1, 0) === 1, 'before she slides nothing is cut')
  run(r, 1)
  check(Math.abs(r.uphillShare(-3, 0) - 0.5) < 1e-9 && r.uphillShare(1, 0) === 1 && r.uphillShare(0, 1) === 1 && r.uphillShare(-1, 1) > 0.5 && r.uphillShare(-1, 1) < 1, 'sliding, a step or teleport straight uphill is halved, one down or across is not', `${r.uphillShare(-1, 1).toFixed(2)} on the diagonal`)
}

console.log('what holds her')
{
  const steps = Array.from({ length: 20 }, (_, i) => [i * 0.25, (i + 1) * 0.25, TOP - 20, TOP + 0.05 - tan(50) * i * 0.25])
  check(run(stand(hill(50), 2.1, { rocks: stone(steps) }), 2).slid === 0, 'a stair up a steep hill does not slide her')
  check(run(stand(hill(50), 2, { rocks: stone([[1, 3, TOP - 9, TOP + 0.5]]) }), 2).slid === 0, 'nor a boulder lying on it')
  const lip = { heightAt: (x) => (x < 0 ? TOP : TOP - 30) }
  check(run(stand(lip, -0.5), 2).slid === 0, 'nor the level ground at the lip of a cliff')
  const roll = (index, probe) => rollTownInterior({ seed: 4242, index, plan: planBuilding({ seed: index * 7919, kind: Object.keys(KINDS).find((k) => k !== 'hut') }), wealth: 0.5, cellar: true, probe })
  let index = 1
  while (roll(index, true).cellar === null) index++
  const house = roll(index, false)
  const { door, nx, nz } = house.cellar, rig = new THREE.Group(), camera = new THREE.PerspectiveCamera()
  rig.add(camera)
  const onStair = new Player(rig, camera, new WalkSurface(townGround(house, 0, TOP, 0), new TownInteriorStone(house, 0, TOP, 0), bare, { scale: 1 }), { scale: 1 })
  const foot = [door.x - nx * CELLAR.foot, door.z - nz * CELLAR.foot]
  onStair.teleportTo(...foot, TOP + townFloorAt(house, ...foot))
  rig.updateMatrixWorld(true)
  const low = onStair.standY
  check(low < TOP - 0.1 && run(onStair, 2).slid === 0, "nor a house's cellar stair", `${(TOP - low).toFixed(2)} m down it`)
  const trunk = { trunkAt: (x, z, pad, out) => { if (Math.hypot(x - 6, z) > 0.3 + pad) return null; out.x = 6; out.z = 0; out.r = 0.3 + pad; return out } }
  const p = stand(hill(50), 4, { trees: trunk })
  run(p, 6)
  check(run(p, 1).slid === 0 && p.rig.position.x > 5.4 && p.rig.position.x < 5.6, 'a tree in her way stops her against it', `x = ${p.rig.position.x.toFixed(2)}`)
  const lake = stand(hill(50), 2, { level: TOP - 6 })
  run(lake, 15)
  check(!lake.swimming && run(lake, 1).slid === 0 && lake.rig.position.x > 5, 'and deep water stops her at its edge')
  const held = stand(hill(50), 4)
  held.hold(held.standY)
  check(run(held, 1).slid === 0 && held.rig.position.x === 4, 'held on a ladder she stays put')
}

console.log('the shipped island')
{
  const { plan, field } = await planShipped()
  const walk = new WalkSurface(field, stone(), bare)
  const out = { x: 0, z: 0 }
  const steep = (x, z) => walk.slipAt(x, z, field.heightAt(x, z), out) > tan(L.slideDeg)
  const places = [['spawn', [plan.spawn]], ['towns', plan.towns], ['cave mouths', plan.caves.flatMap((c) => [0, 1, 2, 3].map((k) => ({ id: c.id, x: c.x + c.nx * k, z: c.z + c.nz * k })))]]
  for (const [name, list] of places) {
    const bad = list.filter((s) => steep(s.x, s.z))
    check(bad.length === 0, `she can stand at the ${name}`, bad.length ? bad.map((s) => s.id).join(' ') : `${list.length} points`)
  }
  let n = 0, slick = 0
  for (const r of plan.roads) for (let i = 0; i < r.pts.length; i += 3) { n++; if (steep(r.pts[i], r.pts[i + 2])) slick++ }
  check(slick / n < 0.01, 'and all but a hundredth of the roads', `${slick} of ${n} points`)
}

console.log(failures === 0 ? '\nall slide checks passed\n' : `\n${failures} FAILED\n`)
process.exit(failures === 0 ? 0 : 1)
