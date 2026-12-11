// The Eyeless (render/eyeless.js): half as many as the dreapers, more of them the deeper; one growls on patrol, shrieks on seeing her and comes on at up to 2.8 m/s, strikes, flees a cut and can come back; six cuts kill it, and its gems land on the floor about it.
//
//   node scripts/check-eyeless.mjs
//
// What it shares with the dreapers (its leash, the water, the rock between its eye and hers) is check-dreapers.mjs's.

import THREE from '../src/three-instance.js'
import { planCave } from '../src/v2/caves/build.js'
import { GEMS } from '../src/v2/caves/veins.js'
import { columnAt } from '../src/v2/caves/props.js'
import { rayRock } from '../src/v2/caves/chalk.js'
import { CaveWalk } from '../src/v2/caves/walk.js'
import { Hands } from '../src/v2/hands.js'
import { mulberry32 } from '../src/sim/mathx.js'
import { SINGE } from '../src/v2/singe.js'
import { buildNet } from '../src/v2/caves/route.js'
import { DREAPER, dreaperHomes } from '../src/v2/render/dreapers.js'
import { EYELESS, Eyeless, LUMPS, LUMP_MAX, depths, eyelessHomes } from '../src/v2/render/eyeless.js'
import { PATROL_S, dryWays } from '../src/v2/render/stalkers.js'

let failures = 0
function check(ok, title, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? ' ok  ' : ' FAIL'} ${title}${detail ? `   ${detail}` : ''}`)
}

const OY = -2000
const DT = 1 / 72
const AWAKE = EYELESS.awakeM
const SYSTEMS = []
for (let i = 0; i < 8; i++) SYSTEMS.push({ seed: 11 + i, entries: [{ x: 0, z: 0, dx: 1, dz: 0 }, { x: 90, z: 140, dx: -0.6, dz: -0.8 }].slice(0, 1 + (i % 2)) })
const plans = SYSTEMS.map((s) => planCave(s))
const room = (plan) => ({ plan, oy: OY, group: new THREE.Group() })

// Placement, over every system together.
let count = 0, dreapers = 0, odd = 0, shut = 0, crowded = 0
let near = 0, far = 0
for (const plan of plans) {
  const net = buildNet(plan.graph), ways = dryWays(plan, net), deep = depths(plan, net)
  const homes = eyelessHomes(plan, net, ways)
  if (JSON.stringify(homes.map((h) => h.at)) !== JSON.stringify(eyelessHomes(plan, net, ways).map((h) => h.at))) odd++
  const d = dreaperHomes(plan, net, ways).length
  count += homes.length
  dreapers += d
  if (homes.length !== Math.round(d / 2)) odd++
  for (const [i, h] of homes.entries()) {
    if (ways[h.at].length === 0) shut++
    for (const o of homes.slice(0, i)) if (Math.hypot(net.x[h.at] - net.x[o.at], net.y[h.at] - net.y[o.at], net.z[h.at] - net.z[o.at]) < EYELESS.apartM) crowded++
  }
  // Each start against the cave's own ground: the share of it nearer a mouth than that start.
  const ground = []
  for (let v = 0; v < ways.length; v++) if (ways[v].length > 0 && deep[v] < Infinity) ground.push(deep[v])
  ground.sort((a, b) => a - b)
  const middle = ground[ground.length >> 1]
  for (const h of homes) if (deep[h.at] < middle) near++; else far++
}
check(odd === 0, 'the same Eyeless every time, half as many as the dreapers of each cave', `${count} to ${dreapers}`)
check(shut === 0 && crowded === 0, `each starts on a dry two-way passage, ${EYELESS.apartM} m from any other`)
check(far > near * 1.4, 'more start in the deeper half of a cave\'s passages than the shallower', `${far} to ${near}`)

{
  const e = new Eyeless()
  check(e.geometry.getAttribute('position').count === 90, 'the placeholder is 30 triangles', `${e.geometry.getAttribute('position').count / 3}`)
  e.geometry.computeBoundingBox()
  const b = e.geometry.boundingBox
  check(Math.abs(b.min.y) < 1e-6 && Math.abs(b.max.y - EYELESS.heightM) < 1e-6, 'it stands on its feet at its height')
}

const her = (x, y, z) => ({ eye: new THREE.Vector3(x, y + 1.6, z), feet: y })
const run = (ds, s, at) => { for (let t = 0; t < s; t += DT) ds.update(DT, at.eye, at.feet) }
const notice = (ds, d, at) => { let t = 0; for (; t < PATROL_S + DT && d.state !== 'alarm'; t += DT) ds.update(DT, at.eye, at.feet); return t }

// Patrol: unseen and awake.
EYELESS.awakeM = Infinity
{
  const ds = new Eyeless()
  ds.setCave(room(plans[0]))
  const start = ds.list.map((d) => ({ x: d.x, z: d.z })), away = her(0, OY - 600, 0), WALK_S = 240
  let most = 0
  for (let t = 0; t < WALK_S; t += DT * 6) {
    const was = ds.alive()
    ds.simulate(DT * 6, away.eye, away.feet)
    for (const [i, a] of ds.alive().entries()) most = Math.max(most, Math.hypot(a.x - was[i].x, a.z - was[i].z) / (DT * 6))
  }
  const said = ds.voices([]), each = said.length / ds.list.length
  check(said.every((v) => v.sound === 'eyelessGrowl' && v.rule === 'eyelessGrowl'), 'a patrol only growls')
  check(each > WALK_S / EYELESS.mutterS[1] - 1 && each < WALK_S / EYELESS.mutterS[0] + 1, `every ${EYELESS.mutterS.join('-')} s`, `${each.toFixed(1)} each in ${WALK_S} s`)
  check(most < EYELESS.walkMps + 0.1 && ds.list.filter((d, i) => Math.hypot(d.x - start[i].x, d.z - start[i].z) > 3).length >= ds.list.length * 0.7, 'and walks about', `${most.toFixed(2)} m/s at the most`)
}
EYELESS.awakeM = AWAKE

/** An Eyeless with her 5-7 m in front of it, in clear sight on its level: { ds, d, at }, the rest dead. */
function met() {
  for (const plan of plans) {
    const ds = new Eyeless()
    ds.setCave(room(plan))
    const net = ds.net
    for (const d of ds.list) {
      for (let v = 0; v < net.x.length; v++) {
        const dist = Math.hypot(net.x[v] - d.x, net.z[v] - d.z)
        if (dist < 5 || dist > 7) continue
        const col = columnAt(ds.field, net.x[v], net.z[v], net.y[v] + 0.5)
        if (col === null || Math.abs(col.floor - d.y) > 1) continue
        const ex = net.x[v] - d.x, ey = col.floor + 1.6 - (d.y + EYELESS.eyeM), ez = net.z[v] - d.z, l = Math.hypot(ex, ey, ez)
        if (rayRock(ds.field, d.x, d.y + EYELESS.eyeM, d.z, ex / l, ey / l, ez / l, l - 0.2, [0, 0, 0])) continue
        d.h = d.aim = Math.atan2(-ez, ex)
        for (const o of ds.list) if (o !== d) o.state = 'dead'
        return { ds, d, plan, at: { x: net.x[v], y: col.floor, z: net.z[v] } }
      }
    }
  }
  throw new Error('check-eyeless: none with 5-7 m of clear passage in front of it')
}

{
  const { ds, d, at, plan } = met()
  const w = her(at.x, at.y + OY, at.z)
  notice(ds, d, w)
  const said = ds.voices([])
  check(d.state === 'alarm' && said.filter((v) => v.sound === 'eyelessShriek' && v.rule === 'eyelessCry').length === 1, 'seeing her, it shrieks once', `${d.state}, ${said.map((v) => v.sound).join(' ')}`)
  run(ds, EYELESS.alarmS + 0.2, w)
  const x0 = d.x, z0 = d.z
  let t = 0, most = 0
  while (d.state === 'chase' && t < 10) { run(ds, DT, w); t += DT; most = Math.max(most, Math.hypot(d.x - d.px, d.z - d.pz) / 0.1) }
  check(d.state === 'swing', 'it comes after her, reaches her and strikes', `${d.state} after ${t.toFixed(1)} s`)
  const mps = Math.hypot(d.x - x0, d.z - z0) / t
  check(mps > DREAPER.chaseMps && most <= EYELESS.chaseMps + 0.01, 'faster than a dreaper, and no faster than its chase', `${mps.toFixed(2)} m/s overall, ${most.toFixed(2)} at the most`)
  let owed = 0
  for (let s = 0; s < 10; s += DT) { run(ds, DT, w); owed += ds.drainBlows() }
  check(owed >= 4 * EYELESS.blow && owed % EYELESS.blow === 0, `each blow is ${EYELESS.blow} HP`, `${owed} HP in 10 s`)

  // A cut: it flees, striking no more, and sees her again in time.
  ds.voices([])
  const r = ds.hurt(d.id, SINGE.hp)
  check(!r.dead && d.state === 'recoil' && ds.voices([]).some((v) => v.sound === 'eyelessShriek'), 'a cut makes it flinch and shriek', `${d.state}, hp ${r.hp}`)
  run(ds, EYELESS.recoilS, w)
  const off = () => Math.hypot(d.x - at.x, d.z - at.z), cutAt = off()
  let nearest = Infinity
  for (let s = 0; s < 3; s += DT) { run(ds, DT, w); nearest = Math.min(nearest, off()) }
  check(nearest > cutAt * 0.6, 'a cut sends it off away from her, not past her', `from ${cutAt.toFixed(1)} m off, no nearer than ${nearest.toFixed(1)}`)
  check(d.state === 'flee' && ds.drainBlows() === 0 && Math.hypot(d.x - at.x, d.z - at.z) > 4, 'then it runs from her and strikes no more', `${d.state}, ${Math.hypot(d.x - at.x, d.z - at.z).toFixed(1)} m off`)
  check(ds.drainGems().length === 0, 'no gem falls from it alive')
  run(ds, EYELESS.fleeS, w)
  check(d.state !== 'flee', 'it stops fleeing after a while', d.state)
  d.x = d.px = x0; d.z = d.pz = z0; d.y = d.py = ds._floor(x0, z0, d.y)
  d.state = 'pause'; d.until = Infinity; d.h = d.ph = d.aim = Math.atan2(-(at.z - z0), at.x - x0)
  notice(ds, d, w)
  run(ds, EYELESS.alarmS + 0.2, w)
  check(d.state === 'chase' || d.state === 'swing', 'and, seeing her again, comes back', d.state)

  // Six cuts, the first above.
  let dead = 1
  for (; dead < 12 && d.state !== 'dead'; dead++) ds.hurt(d.id, SINGE.hp)
  check(dead === 6, 'six cuts kill it', `${dead}`)
  const spilt = ds.drainGems(), total = spilt.reduce((n, g) => n + g.count, 0)
  check(spilt.length === LUMPS && spilt.every((g) => GEMS.includes(g.kind) && g.count >= 1 && g.count <= LUMP_MAX) && total >= 20, 'and it spills gems by the dozen', `${total} in ${spilt.length} lumps`)
  check(ds.drainGems().length === 0 && ds.hurt(d.id, SINGE.hp).dead && ds.drainGems().length === 0, 'once')
  run(ds, 5, w)
  check(d.gone && ds.mesh.count === 0 && ds.drainBlows() === 0, 'its body is gone after it')
}

// Every Eyeless of three caves killed where it starts: where its gems come to rest in her hands' own sim, on the cave's own ground.
{
  let lumps = 0, strays = 0, farthest = 0, buried = 0
  for (const plan of plans.slice(0, 3)) {
    const walk = new CaveWalk(plan.field, plan.graph, plan.props.obstacles, OY)
    const water = { levelAt: (x, z) => walk.trueWaterAt(x, z, null), flowAt: () => 0 }
    const geometry = new THREE.BoxGeometry(0.05, 0.05, 0.05), material = new THREE.MeshBasicMaterial()
    const ds = new Eyeless()
    ds.setCave(room(plan))
    for (const d of ds.list) {
      const hands = new Hands(new THREE.Scene(), { walk, water, haptic() {}, stow: () => false, thud() {}, splash() {}, douse() {}, eaten() {}, lit: () => true, rand: mulberry32(d.id) })
      hands.addSource({ pickAt: () => null, take() {}, dress: () => ({ geometry, material }) }, GEMS)
      ds.hurt(d.id, EYELESS.hp)
      for (const g of ds.drainGems()) hands.toss({ kind: g.kind, name: g.kind, size: 0.05, scale: [1, 1, 1], color: null, stowable: true, attrs: {}, count: g.count }, g.x, g.y, g.z, g.vx, g.vy, g.vz)
      const head = { x: d.x, y: d.y + OY + 1.6, z: d.z, yaw: 0 }
      for (let t = 0; t < 6; t += 1 / 60) hands.update(1 / 60, head)
      for (const it of hands.loose) {
        lumps++
        const off = Math.hypot(it.x - d.x, it.z - d.z)
        farthest = Math.max(farthest, off)
        if (Math.abs(it.y - OY - d.y) > 2.5) strays++
        if (plan.field.at(it.x, it.y - OY + 0.1, it.z) > 0) buried++
      }
    }
  }
  check(lumps > 0 && lumps % LUMPS === 0 && strays === 0 && farthest < 4, 'the gems come to rest near where it fell, on its floor', `${lumps} lumps, ${strays} off its floor, the farthest ${farthest.toFixed(1)} m`)
  check(buried === 0, 'and none in the rock', `${buried}`)
}

if (failures > 0) { console.log(`\n${failures} FAIL`); process.exit(1) }
console.log('\nall ok')
