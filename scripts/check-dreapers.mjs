// The dreapers (render/dreapers.js): about DREAPER.share of a cave's gems kept by one, the deeper ones likelier, each patrolling within its leash; it sees her only in front, within 10 m, with nothing between; it mutters, follows at up to 2 m/s and stands off within DREAPER.followM, never striking; a gem taken in its sight it screams at; a sword cut or a woken bone drake in view sends it screaming off, and three cuts kill it.
//
//   node scripts/check-dreapers.mjs
//
// The drawing is not checked here, only that its few bodies are dealt out safely.

import THREE from '../src/three-instance.js'
import { planCave } from '../src/v2/caves/build.js'
import { GEMS, veinList } from '../src/v2/caves/veins.js'
import { MOUTH_CLEAR_M, buildNet, fromDoors, shortest } from '../src/v2/caves/route.js'
import { columnAt } from '../src/v2/caves/props.js'
import { rayRock } from '../src/v2/caves/chalk.js'
import { SINGE } from '../src/v2/singe.js'
import { CLIPS, COATS, DREAPER, Dreapers, MAX_DRAWN, dreaperHomes } from '../src/v2/render/dreapers.js'
import { PATROL_S, SUMMONED, spreadAround } from '../src/v2/render/stalkers.js'
import { CaveHost } from '../src/v2/cave-host.js'

let failures = 0
function check(ok, title, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? ' ok  ' : ' FAIL'} ${title}${detail ? `   ${detail}` : ''}`)
}

const OY = -2000
const SYSTEMS = [
  { seed: 11, entries: [{ x: 0, z: 0, dx: 1, dz: 0 }] },
  { seed: 12, entries: [{ x: 0, z: 0, dx: 0, dz: 1 }, { x: 90, z: 140, dx: -0.6, dz: -0.8 }] },
  { seed: 13, entries: [{ x: -60, z: 0, dx: 1, dz: 0 }, { x: 60, z: 10, dx: -1, dz: 0 }, { x: 0, z: 120, dx: 0, dz: -1 }] },
]
const DT = 1 / 72
const AWAKE = DREAPER.awakeM

const plans = SYSTEMS.map((s) => planCave(s))
// How deep the water over the floor under a dreaper at cave-local (x, y, z) is, metres; 0 on dry land.
function depthAt(plan, x, y, z) {
  const col = columnAt(plan.field, x, z, y + 0.8)
  const floor = col === null ? y : col.floor
  let deep = 0
  for (const b of plan.waters) {
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue
    const level = b.levelAt(x, z)
    // Floors stack: a body counts only down to a little under its own bed.
    if (level !== null && floor > b.bed - 1.5) deep = Math.max(deep, level - floor)
  }
  return deep
}
const room = (plan) => ({ plan, oy: OY, group: new THREE.Group() })

// Placement: deterministic, about DREAPER.share of the gems and the deeper ones likelier, each start within the leash of its gem by path.
let gems = 0, kept = 0, worstStart = 0, gemPath = 0, keptPath = 0
for (const plan of plans) {
  const net = buildNet(plan.graph)
  const homes = dreaperHomes(plan, net)
  check(JSON.stringify(homes.map((h) => [h.gem, h.at])) === JSON.stringify(dreaperHomes(plan, net).map((h) => [h.gem, h.at])), `seed ${plan.seed}: the same dreapers every time`)
  check(homes.every((h) => fromDoors(net, plan.doors)[h.at] >= MOUTH_CLEAR_M), `seed ${plan.seed}: each starts ${MOUTH_CLEAR_M} m or more in from the mouths, walking`)
  const gl = veinList(plan).filter((v) => GEMS.includes(v.kind))
  gems += gl.length
  for (const v of gl) gemPath += v.path
  kept += homes.length
  for (const h of homes) {
    const v = veinList(plan).find((q) => q.id === h.gem)
    keptPath += v.path
    const { cost } = shortest(net, h.at)
    let toGem = Infinity
    for (const u of h.leash) toGem = Math.min(toGem, cost[u] + Math.hypot(net.x[u] - v.x, net.y[u] - v.floor, net.z[u] - v.z))
    worstStart = Math.max(worstStart, toGem)
  }
}
check(gems > 0 && Math.abs(kept / gems - DREAPER.share) < 0.08, `about ${DREAPER.share} of the gems have a dreaper`, `${kept} of ${gems}`)
check(keptPath / kept > 1.15 * gemPath / gems, 'a kept gem lies deeper than the average gem', `${(keptPath / kept).toFixed(0)} m against ${(gemPath / gems).toFixed(0)} m from a mouth`)
check(worstStart <= DREAPER.leashM + DREAPER.anchorM, 'each starts within its leash of its gem', `worst ${worstStart.toFixed(1)} m`)
// What follows wants a crowd to pick its subjects from: every gem a dreaper can reach gets one.
DREAPER.share = 1

// Coats: each dark (its fur multiplier under 0.35 in every channel once on the shared base), and a cave's several unlike.
{
  const ds = new Dreapers({ draw: false })
  ds.setCave(room(plans[2]))
  const worn = ds.list.map((d) => d.coat.clone().multiply(ds.plain.color))
  const kinds = new Set(ds.list.map((d) => COATS.findIndex((c) => Math.abs(c[1] / c[0] - (d.coat.g * COATS[0][1]) / (d.coat.r * COATS[0][0])) < 1e-6)))
  check(worn.every((c) => Math.max(c.r, c.g, c.b) < 0.35), 'every dreaper wears a dark coat', worn.map((c) => c.getHexString()).join(' '))
  check(kinds.size >= 4, 'a cave\'s dreapers wear several colours', `${kinds.size} of ${COATS.length} among ${ds.list.length}`)
}

// The sim, with her eye at (x, y, z) world and her feet under it.
const her = (x, y, z) => ({ eye: new THREE.Vector3(x, y + 1.6, z), feet: y })
const run = (ds, s, at) => { for (let t = 0; t < s; t += DT) ds.simulate(DT, at.eye, at.feet) }
// Until d notices her, PATROL_S at most: how long it took.
const notice = (ds, d, at) => { let t = 0; for (; t < PATROL_S + DT && d.state !== 'alarm'; t += DT) ds.simulate(DT, at.eye, at.feet); return t }

// Patrol: far below every dreaper (unseen) and everyone awake, each stays on the floor within its leash, keeps moving, and seldom turns round.
DREAPER.awakeM = Infinity
for (const plan of plans) {
  const ds = new Dreapers({ draw: false })
  ds.setCave(room(plan))
  const net = ds.net
  const away = her(0, OY - 600, 0)
  const start = ds.list.map((d) => ({ x: d.x, z: d.z }))
  let off = 0, wet = 0, deepest = 0, inRock = 0, fast = 0, moved = 0, samples = 0, arrivals = 0, turns = 0
  const gaps = [], WALK_S = 240
  const lastTo = ds.list.map((d) => d.to), lastFrom = ds.list.map((d) => d.from)
  for (let t = 0; t < WALK_S; t += DT * 6) {
    const was = ds.alive()
    ds.simulate(DT * 6, away.eye, away.feet)
    const are = ds.alive()
    for (const d of ds.list) {
      samples++
      const at = are[d.id]
      if (Math.hypot(at.x - was[d.id].x, at.z - was[d.id].z) > DREAPER.walkMps * DT * 6 + 0.01) fast++
      let near = Infinity
      for (const u of d.leash) near = Math.min(near, Math.hypot(net.x[u] - at.x, net.z[u] - at.z))
      if (near > 3) off++
      const deep = depthAt(plan, at.x, at.y - OY, at.z)
      if (deep > 0) wet++
      deepest = Math.max(deepest, deep)
      const col = columnAt(plan.field, at.x, at.z, at.y - OY + 0.8)
      if (col === null) inRock++
      else gaps.push(Math.abs(col.floor - (at.y - OY)))
      if (d.to !== lastTo[d.id]) { arrivals++; if (d.to === lastFrom[d.id] && ds.ways[lastTo[d.id]].length > 1) turns++ }
      lastTo[d.id] = d.to; lastFrom[d.id] = d.from
    }
  }
  for (const d of ds.list) moved += Math.hypot(d.x - start[d.id].x, d.z - start[d.id].z) > 3 ? 1 : 0
  check(off === 0, `seed ${plan.seed}: every patrol keeps to its leash`, `${off} of ${samples} samples off it`)
  check(wet === 0, `seed ${plan.seed}: every patrol keeps out of the water`, `${wet} of ${samples} samples wet, the deepest ${deepest.toFixed(2)} m`)
  check(inRock === 0, `seed ${plan.seed}: every patrol keeps to the floor`, `${inRock} of ${samples} in rock`)
  const said = ds.voices([])
  const each = said.length / ds.list.length
  check(said.every((v) => /^dreaperChatter[1-4]$/.test(v.sound) && v.rule === 'dreaperChatter'), `seed ${plan.seed}: a patrol only chatters`)
  check(each > WALK_S / DREAPER.mutterS[1] - 1 && each < WALK_S / DREAPER.mutterS[0] + 1, `seed ${plan.seed}: a patrol chatters every ${DREAPER.mutterS.join('-')} s`, `${each.toFixed(1)} each in ${WALK_S} s`)
  gaps.sort((a, b) => a - b)
  const gap = (q) => gaps[Math.floor(q * (gaps.length - 1))]
  check(gap(0.5) < 0.05 && gap(0.99) < 0.2, `seed ${plan.seed}: a patrol's feet keep near the floor between its steps`, `${(gap(0.5) * 100).toFixed(0)} cm off at the middle, ${(gap(0.99) * 100).toFixed(0)} cm at the worst hundredth`)
  check(fast === 0, `seed ${plan.seed}: a patrol walks no faster than ${DREAPER.walkMps} m/s`, `${fast} fast steps`)
  check(moved >= ds.list.length * 0.7, `seed ${plan.seed}: the patrols get about`, `${moved} of ${ds.list.length} moved 3 m`)
  check(turns / Math.max(1, arrivals) < 0.1, `seed ${plan.seed}: a patrol seldom turns round short of a dead end`, `${turns} of ${arrivals}`)
}
DREAPER.awakeM = AWAKE

// A spot on the net in front of dreaper d, `lo`-`hi` m off and on its level, with clear air from its eye to hers; faces d at it. Null if none.
function spotFor(ds, d, lo, hi, clear = true) {
  const net = ds.net
  for (let v = 0; v < net.x.length; v++) {
    const dist = Math.hypot(net.x[v] - d.x, net.z[v] - d.z)
    if (dist < lo || dist > hi) continue
    const col = columnAt(ds.field, net.x[v], net.z[v], net.y[v] + 0.5)
    if (col === null || Math.abs(col.floor - d.y) > 1) continue
    const ex = net.x[v] - d.x, ey = col.floor + 1.6 - (d.y + DREAPER.eyeM), ez = net.z[v] - d.z, l = Math.hypot(ex, ey, ez)
    if (rayRock(ds.field, d.x, d.y + DREAPER.eyeM, d.z, ex / l, ey / l, ez / l, l - 0.2, [0, 0, 0]) === clear) continue
    d.h = d.aim = Math.atan2(-ez, ex)
    return { x: net.x[v], y: col.floor, z: net.z[v] }
  }
  return null
}

const plan = plans[0]
const fresh = () => { const ds = new Dreapers({ draw: false }); ds.setCave(room(plan)); return ds }
const pick = (ds) => {
  for (const d of ds.list) {
    const at = spotFor(ds, d, 5, 6)
    if (at !== null) { for (const o of ds.list) if (o !== d) o.state = 'dead'; return { d, at } }
  }
  throw new Error('check-dreapers: no dreaper with 5-6 m of clear passage in front of it')
}

// Vision.
{
  const ds = fresh()
  const { d, at } = pick(ds)
  const w = her(at.x, at.y + OY, at.z)
  ds.her = { x: w.eye.x, y: w.eye.y - OY, z: w.eye.z, feet: at.y }
  check(ds._sees(d, ds.her), 'it sees her 5-6 m in front with nothing between')
  d.h += Math.PI
  check(!ds._sees(d, ds.her), 'it does not see her behind it')
  let far = null
  for (const o of ds.list) if ((far = spotFor(ds, o, 11, 13)) !== null) { ds.her = { x: far.x, y: far.y + 1.6, z: far.z, feet: far.y }; check(!ds._sees(o, ds.her), 'it does not see her past 10 m'); break }
  if (far === null) check(false, 'it does not see her past 10 m', 'no 11-13 m clear sightline to test it on')
  let hid = null
  for (const p of plans) {
    const os = new Dreapers({ draw: false })
    os.setCave(room(p))
    for (const o of os.list) if ((hid = spotFor(os, o, 3, 9, false)) !== null) { os.her = { x: hid.x, y: hid.y + 1.6, z: hid.z, feet: hid.y }; check(!os._sees(o, os.her), 'it does not see her through rock'); break }
    os.setCave(null)
    if (hid !== null) break
  }
  if (hid === null) check(false, 'it does not see her through rock', 'no blocked spot within 9 m to test it on')
}

// Seen: a mutter and threaten, then it follows no faster than 2 m/s and stands off within followM, facing her, with no way to harm her.
{
  const ds = fresh()
  const { d, at } = pick(ds)
  const w = her(at.x, at.y + OY, at.z)
  const t0 = notice(ds, d, w)
  const said = ds.voices([])
  check(d.state === 'alarm', `it looks for her every ${PATROL_S} s`, `noticed after ${t0.toFixed(2)} s`)
  check(d.state === 'alarm' && said.length === 1 && said[0].sound !== 'leafkinScream' && d.clip === 'threaten', 'seeing her, it mutters and gestures', `${d.state}, ${said.map((v) => v.sound).join(' ')}, ${d.clip}`)
  run(ds, DREAPER.alarmS + 0.2, w)
  check(d.state === 'chase', 'then it follows her', d.state)
  const x0 = d.x, z0 = d.z, gap0 = Math.hypot(d.x - at.x, d.z - at.z)
  let t = 0
  while (d.clip !== 'idle' && t < 10) { run(ds, DT, w); t += DT }
  const mps = Math.hypot(d.x - x0, d.z - z0) / t
  check(mps <= DREAPER.chaseMps + 0.05 && mps > 1.2, 'it follows at up to 2 m/s', `${mps.toFixed(2)} m/s over ${(gap0 - DREAPER.followM).toFixed(1)} m`)
  run(ds, 10, w)
  const off = Math.hypot(d.x - at.x, d.z - at.z)
  check(d.state === 'chase' && d.clip === 'idle' && off <= DREAPER.followM + 0.3 && off > 1, 'it stands off near her, watching', `${d.state} ${d.clip}, ${off.toFixed(2)} m off`)
  check(!('drainBlows' in ds) && !('blow' in DREAPER), 'it has no blow to land')

  // A cut: it flinches, screams, runs off, and keeps its distance while it flees.
  ds.voices([])
  const r = ds.hurt(d.id, SINGE.hp)
  check(!r.dead && r.hp === DREAPER.hp - SINGE.hp && d.state === 'recoil' && ds.voices([]).filter((v) => v.sound === 'leafkinScream').length === 1, 'a cut makes it flinch and scream', `${d.state}, hp ${r.hp}`)
  run(ds, DREAPER.recoilS + 4, w)
  const fled = Math.hypot(d.x - at.x, d.z - at.z)
  check(d.state === 'flee' && fled > 4, 'then it runs from her', `${d.state}, ${fled.toFixed(1)} m off`)
  run(ds, DREAPER.fleeS, w)
  check(d.state !== 'flee' && d.state !== 'recoil', 'it stops fleeing after a while', d.state)

  // Three cuts kill it.
  ds.hurt(d.id, SINGE.hp)
  const last = ds.hurt(d.id, SINGE.hp)
  run(ds, 3, w)
  check(last.dead && d.state === 'dead' && ds.alive().every((o) => o.id !== d.id), 'three cuts kill it')
}

// A gem taken: one that sees her rails at her with a scream and a threaten, then follows her; one that cannot see her or the spot keeps on its way.
{
  const ds = fresh()
  const { d, at } = pick(ds)
  const w = her(at.x, at.y + OY, at.z)
  ds.simulate(DT, w.eye, w.feet)
  for (const o of ds.list) if (o !== d) { o.state = 'walk'; o.x = o.px = d.x + 500 }
  ds.voices([])
  ds.gemTaken(at.x, at.y + OY + 1, at.z)
  const said = ds.voices([]).filter((v) => v.sound === 'leafkinScream')
  check(d.state === 'yell' && d.clip === 'threaten' && said.length === 1, 'seeing her take a gem, it screams at her', `${d.state}, ${said.length} screams, ${d.clip}`)
  check(ds.list.filter((o) => o !== d).every((o) => o.state === 'walk'), 'one that cannot see it does not')
  run(ds, DREAPER.yellS + 0.2, w)
  check(d.state === 'chase', 'then it follows her', d.state)
}

// Given a thing (beast-gifts.js), it stands with it; robbed of it, it rails at the nearest or mutters.
{
  const ds = fresh()
  const { d, at } = pick(ds)
  const w = her(at.x, at.y + OY, at.z), key = `dp:${ds.plan.seed.toString(36)}:${d.id}`
  ds.simulate(DT, w.eye, w.feet)
  check(ds.holder(key)?.c === d && ds.holder('dp:zz:0') === null && ds.holder('sn:0') === null, 'it is found by its key, and only in its own cave')
  run(ds, 0.5, w)
  ds.grasp(d, 'take', ds.cave.seconds, 2)
  const x = d.x, z = d.z
  run(ds, 1.8, w)
  check(Math.hypot(d.x - x, d.z - z) < 1e-6 && d.clip === 'idle' && !ds.handsOff(d), 'taking a thing, it stands where it is', `${Math.hypot(d.x - x, d.z - z).toFixed(3)} m, ${d.state}`)
  ds.voices([])
  ds.remark(d, 'robbed', 0.9)
  check(d.state !== 'yell' && ds.voices([]).length === 1, 'robbed, half the time it only mutters')
  ds.remark(d, 'robbed', 0.1)
  check(d.state === 'yell' && d.prey === ds.players[0].who, 'and half the time it rails at the nearest player and comes after them', d.state)
}

// A flare shot: one within cowerM moans and cowers where it stands for a draw from cowerS, then goes on; one farther off, or a peer's copy, does not.
{
  const ds = fresh()
  const { d, at } = pick(ds)
  const w = her(at.x, at.y + OY, at.z)
  ds.simulate(DT, w.eye, w.feet)
  check(ds.scare(d.x + DREAPER.cowerM + 5, d.y + OY + 1, d.z) === 0 && d.state !== 'cower', `a flare shot past ${DREAPER.cowerM} m off is nothing to it`)
  ds.voices([])
  const n = ds.scare(w.eye.x, w.eye.y, w.eye.z)
  const said = ds.voices([])
  check(n === 1 && d.state === 'cower' && d.clip === 'cower' && said.length === 1 && said[0].sound === 'leafkinScream' && said[0].rate < 0.5, 'her flare shot near it, it moans and cowers', `${n}, ${d.state} ${d.clip}, ${said.map((v) => `${v.sound} ${v.rate}`).join(' ')}`)
  ds.scare(w.eye.x, w.eye.y, w.eye.z)
  check(ds.voices([]).length === 0, 'another shot as it cowers does not set it off again')
  const x0 = d.x, z0 = d.z, [lo, hi] = DREAPER.cowerS
  run(ds, lo - 0.5, w)
  check(d.state === 'cower' && Math.hypot(d.x - x0, d.z - z0) < 1e-6, `it cowers in place at least ${lo} s`, `${d.state}, moved ${Math.hypot(d.x - x0, d.z - z0).toFixed(2)} m`)
  let held = lo - 0.5
  for (; held < hi + 1 && d.state === 'cower'; held += DT) run(ds, DT, w)
  check(d.state !== 'cower' && held >= lo && held <= hi + 0.5, `then, by ${hi} s, it goes on`, `${d.state} after ${held.toFixed(1)} s`)
  const peer = new Dreapers({ draw: false, cave: new CaveHost() })
  peer.setCave(room(plan))
  peer.cave.set(1, false, [{ x: w.eye.x, y: w.eye.y, z: w.eye.z, feet: w.feet, who: 1 }], 0)
  peer.simulate(DT, w.eye, w.feet)
  check(peer.scare(w.eye.x, w.eye.y, w.eye.z) === 0 && peer.list.every((o) => o.state !== 'cower'), 'off the host a flare is the host\'s to answer')
}

// A sword seen in her hand or a peer's: it screams and runs dreadM or more by path from whoever holds it, and keeps away while it runs.
for (const [title, sword] of [['her', 0], ['a peer\'s', 7]]) {
  const ds = new Dreapers({ draw: false, cave: new CaveHost() })
  ds.setCave(room(plan))
  const { d, at } = pick(ds)
  // She stands before it, or far over it in the rock while the peer stands before it.
  const w = sword === 0 ? her(at.x, at.y + OY, at.z) : her(d.x, d.y + OY + 50, d.z)
  const players = [{ x: w.eye.x, y: w.eye.y, z: w.eye.z, feet: w.feet, who: 0, sword: sword === 0 }]
  if (sword !== 0) players.push({ x: at.x, y: at.y + OY + 1.6, z: at.z, feet: at.y + OY, who: sword, sword: true })
  const go = (s) => { for (let t = 0; t < s; t += DT) { ds.cave.set(0, true, players, ds.now); ds.simulate(DT, w.eye, w.feet) } }
  ds.voices([])
  go(PATROL_S + DT)
  const said = ds.voices([])
  check(d.state === 'dread' && d.prey === sword && d.clip === 'run' && said.some((v) => v.sound === 'leafkinScream'), `seeing a sword in ${title} hand, it screams and runs`, `${d.state} after ${d.prey}, ${d.clip}, ${said.map((v) => v.sound).join(' ')}`)
  let ran = 0, nearest = Infinity, t = 0
  for (; t < 40 && d.state === 'dread'; t += DT) {
    const x = d.x, y = d.y, z = d.z
    go(DT)
    ran += Math.hypot(d.x - x, d.y - y, d.z - z)
    nearest = Math.min(nearest, Math.hypot(d.x - at.x, d.z - at.z))
  }
  check(ran >= DREAPER.dreadM, `it runs ${DREAPER.dreadM} m or more from ${title} sword`, `${ran.toFixed(1)} m in ${t.toFixed(1)} s, ${Math.hypot(d.x - at.x, d.z - at.z).toFixed(1)} m off at the end`)
  check(nearest > 2, 'it does not run past the sword', `${nearest.toFixed(1)} m at nearest`)
  check(d.state === 'return', 'then it makes back for its patrol', d.state)
}

// A woken bone drake in view within drakeM, on any side: one after her forgets her, screams and runs drakeRunM or more by path from it (awake past awakeM of her, to see the run out).
{
  DREAPER.awakeM = Infinity
  const ds = fresh()
  const { d, at } = pick(ds)
  const w = her(at.x, at.y + OY, at.z)
  notice(ds, d, w)
  run(ds, DREAPER.alarmS + 0.2, w)
  ds.drakes = [{ x: d.x + DREAPER.drakeM + 1, y: d.y + OY, z: d.z }]
  run(ds, 1, w)
  check(d.state === 'chase', `a woken drake past ${DREAPER.drakeM} m it leaves be, still after her`, d.state)
  // One where she stands as it turns its back: she is still there to be seen, and it forgets her all the same.
  d.h += Math.PI
  ds.drakes = [{ x: at.x, y: at.y + OY, z: at.z }]
  ds.voices([])
  run(ds, 0.5, w)
  const said = ds.voices([])
  check(d.state === 'dread' && d.prey === -1 && d.clip === 'run' && said.some((v) => v.sound === 'leafkinScream'), 'one behind it within range: it forgets her, screams and runs', `${d.state} after ${d.prey}, ${d.clip}, ${said.map((v) => v.sound).join(' ')}`)
  let ran = 0, t = 0
  for (; t < 60 && d.state === 'dread'; t += DT) {
    const x = d.x, y = d.y, z = d.z
    run(ds, DT, w)
    ran += Math.hypot(d.x - x, d.y - y, d.z - z)
  }
  check(ran >= DREAPER.drakeRunM, `it runs ${DREAPER.drakeRunM} m or more from it`, `${ran.toFixed(1)} m in ${t.toFixed(1)} s, ${Math.hypot(d.x - at.x, d.z - at.z).toFixed(1)} m off at the end`)
  check(d.state === 'return' && d.prey === -1, 'then makes back for its patrol, her forgotten', `${d.state} after ${d.prey}`)
  DREAPER.awakeM = AWAKE
}

// A cave cap's ambush, on a made net: four 80 m arms from her, one forking at 40 m. Called 50 m out they come by three arms, not two by the forked one; on a 30 m corridor with her in the middle, three spots apart, two at its ends.
{
  const xs = [0], zs = [0], adj = [[]]
  const link = (a, b) => { const w = Math.hypot(xs[a] - xs[b], zs[a] - zs[b]); adj[a].push([b, w]); adj[b].push([a, w]) }
  const arm = (from, dx, dz, m) => {
    let last = from
    for (let r = 5; r <= m; r += 5) { xs.push(xs[from] + dx * r); zs.push(zs[from] + dz * r); adj.push([]); link(last, xs.length - 1); last = xs.length - 1 }
  }
  arm(0, 1, 0, 80); arm(0, 0, 1, 80); arm(0, -1, 0, 80); arm(0, 0, -1, 80)
  arm(8, 0.6, 0.8, 40)
  const star = { x: xs, y: xs.map(() => 0), z: zs, adj }
  const { cost, prev } = shortest(star, 0)
  const armOf = (v) => { while (prev[v] !== 0) v = prev[v]; return v }
  const got = spreadAround(star, star, 0, 3, 50)
  check(got.every((v) => cost[v] === 50) && new Set(got.map(armOf)).size === 3, 'an ambush comes by three ways out, each 50 m off by path', got.map((v) => `${cost[v]} m by ${armOf(v)}`).join(', '))
  const line = { x: [0, 5, 10, 15, 20, 25, 30], y: [0, 0, 0, 0, 0, 0, 0], z: [0, 0, 0, 0, 0, 0, 0], adj: [0, 1, 2, 3, 4, 5, 6].map((v) => [v - 1, v + 1].filter((u) => u >= 0 && u <= 6).map((u) => [u, 5])) }
  const short = spreadAround(line, line, 3, 3, 50)
  check(new Set(short).size === 3 && short.includes(0) && short.includes(6), 'where no way runs 50 m, it comes as far apart as the passages go', short.join(' '))
}

// A cave cap's ambush in each cave: they make for her without a sound, unseen, and stand about her.
for (const plan of plans) {
  const ds = new Dreapers({ draw: false })
  ds.setCave(room(plan))
  for (const d of ds.list) d.state = 'dead'
  const v = ds.list[0].way, at = { x: ds.net.x[v], y: ds._floor(ds.net.x[v], ds.net.z[v], ds.net.y[v]), z: ds.net.z[v] }
  const w = her(at.x, at.y + OY, at.z)
  ds.simulate(DT, w.eye, w.feet)
  const before = ds.list.length
  ds.summon(at.x, at.y + OY, at.z, DREAPER.ambush.n, DREAPER.ambush.pathM)
  const come = ds.list.slice(before)
  check(come.length === DREAPER.ambush.n && come.every((d) => d.id >= SUMMONED && d.state === 'home' && d.prey === ds.cave.me) && new Set(come.map((d) => d.id)).size === come.length, `seed ${plan.seed}: an ambush calls ${DREAPER.ambush.n} dreapers, each after her`, come.map((d) => d.id).join(' '))
  ds.voices([])
  let t = 0, quiet = 0
  for (; t < 45 && !come.every((d) => d.state === 'chase' && d.clip === 'idle'); t += DT) {
    ds.simulate(DT, w.eye, w.feet)
    const said = ds.voices([]).length
    if (come.every((d) => d.state === 'home')) quiet += said
  }
  const off = come.map((d) => Math.hypot(d.x - at.x, d.z - at.z))
  check(quiet === 0, `seed ${plan.seed}: they come without a sound`)
  check(off.every((m) => m <= DREAPER.followM + 0.5), `seed ${plan.seed}: and stand about her`, `${t.toFixed(1)} s, ${off.map((m) => m.toFixed(1)).join(' ')} m off`)
}

// Water: lured with her in a pool or river within its sight, or cut so it flees past one, it never steps in; it waits at the shore while she stays, and it does not take fright at her over and over.
for (const plan of plans) {
  const net = buildNet(plan.graph)
  let trials = 0, wet = 0, deepest = 0, stalls = 0, loud = 0
  for (let v = 0; v < net.x.length; v++) {
    const col = columnAt(plan.field, net.x[v], net.z[v], net.y[v] + 0.8)
    if (col === null || depthAt(plan, net.x[v], col.floor, net.z[v]) < 0.1) continue
    const pool = { x: net.x[v], y: col.floor, z: net.z[v] }
    const ds = new Dreapers({ draw: false })
    ds.setCave(room(plan))
    const d = ds.list.find((o) => Math.hypot(o.x - pool.x, o.z - pool.z) < 45 && [...o.leash].some((u) => Math.hypot(net.x[u] - pool.x, net.z[u] - pool.z) < 8 && Math.abs(net.y[u] - pool.y) < 2.5))
    if (d === undefined) continue
    // Seated on the point of its patrol nearest the water, after her at once.
    const post = [...d.leash].reduce((a, b) => (Math.hypot(net.x[b] - pool.x, net.y[b] - pool.y, net.z[b] - pool.z) < Math.hypot(net.x[a] - pool.x, net.y[a] - pool.y, net.z[a] - pool.z) ? b : a))
    for (const o of ds.list) if (o !== d) o.state = 'dead'
    d.x = d.px = net.x[post]; d.z = d.pz = net.z[post]; d.y = d.py = ds._floor(d.x, d.z, net.y[post])
    d.from = -1; d.to = post; d.path = []; d.way = post
    ds._alarm(d, 0)
    let alarms = 1, was = d.state
    trials++
    const look = () => { const at = ds._at(d, {}); const deep = depthAt(plan, at.x, at.y, at.z); if (deep > 0) wet++; deepest = Math.max(deepest, deep) }
    // She stands in the pool, wades 3 m about in it, then cuts it.
    for (let t = 0; t < 20; t += DT * 3) {
      const a = t < 10 ? 0 : (t - 10) * 0.6
      const w = her(pool.x + (t < 10 ? 0 : 3 * Math.sin(a)), pool.y + OY, pool.z + (t < 10 ? 0 : 3 * (1 - Math.cos(a))))
      d.seenAt = ds.now
      ds.simulate(DT * 3, w.eye, w.feet)
      look()
      if (d.state === 'alarm' && was !== 'alarm') alarms++
      was = d.state
      if (d.state === 'chase' && d.clip === 'walk' && Math.abs(Math.sin((d.h - d.aim) / 2)) < 0.3 && Math.hypot(d.x - d.px, d.z - d.pz) < 1e-6) stalls++
    }
    if (alarms > 2) loud++
    ds.hurt(d.id, SINGE.hp)
    const w = her(pool.x, pool.y + OY, pool.z)
    for (let t = 0; t < 25; t += DT * 3) { ds.simulate(DT * 3, w.eye, w.feet); look() }
    if (trials >= 25) break
  }
  check(trials > 0 && wet === 0, `seed ${plan.seed}: chasing her into water, or fleeing by it, it stays dry`, `${wet} wet steps over ${trials} spots, the deepest ${deepest.toFixed(2)} m`)
  check(loud === 0, `seed ${plan.seed}: out of its reach in water, it does not take fright at her over and over`, `${loud} of ${trials}`)
  check(stalls === 0, `seed ${plan.seed}: stopped at the shore, it does not walk on the spot`, `${stalls} ticks`)
}

// She outruns it at a desk's pace: walking away from it down the passage at 2.9 m/s, it falls behind.
{
  const ds = fresh()
  const { d, at } = pick(ds)
  notice(ds, d, her(at.x, at.y + OY, at.z))
  run(ds, DREAPER.alarmS + 0.2, her(at.x, at.y + OY, at.z))
  const net = ds.net, { cost, prev } = shortest(ds.wayNet, nearOf(ds, at))
  // The end of a 30-60 m way that leads most nearly away from it.
  const lead = (v) => Math.hypot(net.x[v] - d.x, net.z[v] - d.z) - Math.hypot(net.x[v] - at.x, net.z[v] - at.z)
  let far = -1
  for (let v = 0; v < cost.length; v++) if (cost[v] < 60 && cost[v] > 30 && (far === -1 || lead(v) > lead(far))) far = v
  if (far === -1) check(false, 'she outruns it at 2.9 m/s', 'no 30-60 m way to run along')
  else {
    const path = []
    for (let v = far; v !== -1; v = prev[v]) path.unshift(v)
    let i = 0, x = at.x, z = at.z, y = at.y, gap0 = Math.hypot(d.x - x, d.z - z)
    for (let t = 0; t < 12 && i < path.length; t += DT) {
      let step = 2.9 * DT
      while (step > 0 && i < path.length) {
        const v = path[i], l = Math.hypot(net.x[v] - x, net.z[v] - z)
        if (l <= step) { x = net.x[v]; z = net.z[v]; step -= l; i++ } else { x += (net.x[v] - x) * step / l; z += (net.z[v] - z) * step / l; step = 0 }
      }
      const col = columnAt(ds.field, x, z, y + 1)
      if (col !== null) y = col.floor
      const w = her(x, y + OY, z)
      ds.simulate(DT, w.eye, w.feet)
    }
    const gap = Math.hypot(d.x - x, d.z - z)
    check(gap > gap0 + 3, 'she outruns it at 2.9 m/s', `gap ${gap0.toFixed(1)} -> ${gap.toFixed(1)} m, ${d.state}`)
  }
}

// Bodies: a dreaper fading out still holds its puppet while another comes near.
{
  const ds = fresh()
  const puppet = () => ({ group: new THREE.Group(), mixer: {}, to: -1, left: 0, planted: false, show(to) { if (to !== this.to) { this.to = to; this.left = 0.3 } }, step(dt) { this.left -= dt }, get done() { return this.to === -1 && this.left <= 0 }, play() {}, release() {}, unplant() {} })
  ds.asset = { height: DREAPER.heightM, gait: { walk: 1, run: 1 } }
  ds.durations = Object.fromEntries(CLIPS.map((c) => [c, 1]))
  ds.freePuppets = Array.from({ length: MAX_DRAWN }, puppet)
  const one = ds.list[0]
  ds.list = Array.from({ length: MAX_DRAWN + 1 }, (_, id) => ({ ...one, id, body: { ...one.body } }))
  const put = (d, x) => { d.x = d.px = ds.her.x + x; d.y = d.py = ds.her.y; d.z = d.pz = ds.her.z }
  ds.list.forEach((d, i) => put(d, i < MAX_DRAWN ? 2 + i : 1e4))
  ds._draw(DT)
  const full = ds.list.filter((d) => d.puppet !== null).length
  put(ds.list[0], 1e4)
  put(ds.list[MAX_DRAWN], 2)
  let threw = ''
  try { for (let t = 0; t < 1; t += DT) ds._draw(DT) } catch (err) { threw = err.message }
  check(full === MAX_DRAWN && threw === '' && ds.list[0].puppet === null && ds.list[MAX_DRAWN].puppet != null, 'one comes near as another fades out, and takes its body', threw || `${full} drawn at first`)
  // A body that will not let go costs the next cave nothing.
  ds.list[1].puppet = { release() { throw new Error('stuck') } }
  try { ds.setCave(null) } catch { /* the throw is told by whoever asked */ }
  ds.setCave(room(plan))
  check(ds.list.length > 0 && ds.list.every((d) => d.puppet === null), 'after a body that would not let go, the next cave has its dreapers')
}

function nearOf(ds, p) {
  let best = Infinity, at = -1
  for (let v = 0; v < ds.net.x.length; v++) {
    if (ds.ways[v].length === 0) continue
    const q = (ds.net.x[v] - p.x) ** 2 + (ds.net.y[v] - p.y) ** 2 + (ds.net.z[v] - p.z) ** 2
    if (q < best) { best = q; at = v }
  }
  return at
}

if (failures > 0) { console.log(`\n${failures} FAIL`); process.exit(1) }
console.log('\nall ok')
