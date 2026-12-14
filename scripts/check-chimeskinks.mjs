// The Chimeskinks (render/chimeskinks.js): two to four to a cave on dry floor, clear of the dreapers; one crawls the rock ringing, bolts from her, comes to a gem in her hand and, fed, follows her; cut, its coat shatters into gems; held head down and shaken it sheds gems until it wriggles free; distrustful in her backpack it gets out.
//
//   node scripts/check-chimeskinks.mjs
//
// The drawing is not checked here: the sim runs alone, its clip lengths read from the clip specs.

import fs from 'node:fs'
import THREE from '../src/three-instance.js'
import { planCave } from '../src/v2/caves/build.js'
import { GEMS } from '../src/v2/caves/veins.js'
import { columnAt } from '../src/v2/caves/props.js'
import { MOUTH_CLEAR_M, fromDoors, nearestVertex } from '../src/v2/caves/route.js'
import { RULES, SOUNDS } from '../src/v2/audio/ambience.js'
import { CHIMESKINK, CLIPS, Chimeskinks, checkGait, chimeskinkHomes } from '../src/v2/render/chimeskinks.js'
import { readGlb } from '../tools/creatures/apply-rig-edit.mjs'
import { netsOf } from '../src/v2/render/stalkers.js'
import { dreaperHomes } from '../src/v2/render/dreapers.js'
import { wet } from '../src/v2/render/cave-spiders.js'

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
  { seed: 14, entries: [{ x: 0, z: 0, dx: -1, dz: 0 }] },
]
const DT = 1 / 20
const spec = (c) => JSON.parse(fs.readFileSync(new URL(`../tools/creatures/anim/clips/lizard/${c}.json`, import.meta.url), 'utf8'))
const DURATIONS = Object.fromEntries(CLIPS.map((c) => { const s = spec(c); return [c, s.duration ?? s.keys[s.keys.length - 1].t] }))

const plans = SYSTEMS.map((s) => planCave(s))
const room = (plan) => ({ plan, oy: OY, group: new THREE.Group() })

// Placement.
for (const plan of plans) {
  const homes = chimeskinkHomes(plan)
  check(JSON.stringify(homes) === JSON.stringify(chimeskinkHomes(plan)), `seed ${plan.seed}: the same Chimeskinks every time`)
  check(homes.length >= CHIMESKINK.perCave[0] && homes.length <= CHIMESKINK.perCave[1], `seed ${plan.seed}: ${CHIMESKINK.perCave.join('-')} of them`, `${homes.length}`)
  check(homes.every((h) => h.ny >= 0.6 && !wet(plan, [h.x, h.y, h.z]) && Math.abs(plan.field.at(h.x, h.y, h.z)) < 0.05), `seed ${plan.seed}: each on dry floor`)
  check(homes.every((a, i) => homes.every((b, j) => i === j || Math.hypot(a.x - b.x, a.z - b.z) >= CHIMESKINK.apartM)), `seed ${plan.seed}: ${CHIMESKINK.apartM} m apart`)
  const { net, ways } = netsOf(plan)
  const dens = dreaperHomes(plan, net, ways)
  const clear = Math.min(...homes.map((h) => Math.min(...dens.map((d) => Math.hypot(net.x[d.at] - h.x, net.z[d.at] - h.z)))))
  check(dens.length === 0 || clear >= CHIMESKINK.dreaperM[1], `seed ${plan.seed}: none within ${CHIMESKINK.dreaperM[1]} m of a dreaper's home`, `${clear.toFixed(0)} m`)
  const walk = fromDoors(net, plan.doors)
  const inM = homes.map((h) => { const v = nearestVertex(net, h.x, h.y, h.z); return walk[v] - Math.hypot(net.x[v] - h.x, net.y[v] - h.y, net.z[v] - h.z) })
  check(inM.every((m) => m >= MOUTH_CLEAR_M), `seed ${plan.seed}: each ${MOUTH_CLEAR_M} m or more in from every mouth, walking`, inM.map((m) => m.toFixed(0)).join(' '))
}

// A fresh flock in plans[0], her far off; `her` sets where she is, her feet on the rock under her eye.
const plan = plans[0]
// The way from `p` with the longest run of dry floor, each half metre within a metre of the last, up to `m`: [dx, dz, run].
const open = (p, m) => {
  let best = [1, 0, 0]
  for (let k = 0; k < 16; k++) {
    const dx = Math.cos(k * Math.PI / 8), dz = Math.sin(k * Math.PI / 8)
    let y = p[1], d = 0.5
    for (; d < m + 0.5; d += 0.5) {
      const col = columnAt(plan.field, p[0] + dx * d, p[2] + dz * d, y + 0.5)
      if (col === null || Math.abs(col.floor - y) > 1 || wet(plan, [p[0] + dx * d, col.floor, p[2] + dz * d])) break
      y = col.floor
    }
    if (Math.min(m, d - 0.5) > best[2]) best = [dx, dz, Math.min(m, d - 0.5)]
  }
  if (best[2] < Math.min(m, 4)) throw new Error(`no open floor ${m} m round ${p.map((v) => v.toFixed(1))}`)
  return best
}
const make = () => {
  const c = new Chimeskinks({ draw: false })
  c.durations = DURATIONS
  c.setCave(room(plan))
  return c
}
const FAR = { x: 1e4, y: 1.6 + OY, z: 1e4 }
const world = { lures: [], loose: [], feed: () => null }
function run(c, seconds, eye = FAR, feet = eye.y - 1.6) {
  for (let t = 0; t < seconds; t += DT) c.update(DT, eye, feet, world)
}

// Its own: crawling the rock, never into water. Each kept awake: her eye just over each in turn is too near (she would startle it), so the flock is stepped with her within awake reach but out of notice.
{
  const c = make()
  const s = c.list[0]
  const eye = { x: s.p[0] + 12, y: s.p[1] + OY + 1.6, z: s.p[2] }
  const from = [...s.p]
  let wetSteps = 0, off = 0
  for (let t = 0; t < 60; t += DT) {
    c.update(DT, eye, eye.y - 1.6, world)
    if (wet(plan, s.p)) wetSteps++
    off = Math.max(off, Math.abs(plan.field.at(s.p[0], s.p[1], s.p[2])))
  }
  check(Math.hypot(s.p[0] - from[0], s.p[2] - from[2]) > 0.5, 'left alone it crawls about', `${Math.hypot(s.p[0] - from[0], s.p[2] - from[2]).toFixed(1)} m`)
  check(wetSteps === 0 && off < 0.1, 'on the rock and never into water', `${wetSteps} wet, ${off.toFixed(3)} off`)
  const said = c.voices([])
  check(said.length > 20 && said.every((v) => SOUNDS[v.sound] && RULES[v.rule]?.edge), 'it rings as it goes, every sound and rule one the ear knows', `${said.length}`)
}

// Her near: a start, then flight, faster than her walk, looking back.
{
  const c = make()
  const s = c.list[0]
  const her = { x: s.p[0] + s.face[0] * 1.5, y: s.p[1] + 1.6 + OY, z: s.p[2] + s.face[2] * 1.5 }
  run(c, 0.25, her)
  check(s.state === 'alert', 'her a step before it startles it', s.state)
  run(c, CHIMESKINK.alertS + 0.1, her)
  check(s.state === 'flee', 'then it bolts', s.state)
  const d0 = Math.hypot(s.p[0] - her.x, s.p[2] - her.z)
  run(c, 1, her)
  const d1 = Math.hypot(s.p[0] - her.x, s.p[2] - her.z)
  check(s.state !== 'flee' || d1 - d0 > 1, 'away from her at its flight pace', `${(d1 - d0).toFixed(2)} m in 1 s, ${s.state}`)
  let looked = false
  for (let t = 0; t < CHIMESKINK.lookS[1] + 1; t += DT) { run(c, DT, her); looked ||= s.state === 'look' }
  check(looked || s.state === 'pause', 'it looks back as it runs, or is cornered or clear', s.state)
}

// A gem in her hand: it holds still, eats it, and follows her.
{
  const c = make()
  const s = c.list[0]
  const head = () => ({ x: s.p[0] + s.face[0] * 0.25, y: s.p[1] + OY + 0.1, z: s.p[2] + s.face[2] * 0.25 })
  const lure = { kind: 'ruby', ...head(), by: null }
  let fed = 0
  world.lures = [lure]
  world.feed = (l) => { if (l !== lure) throw new Error('fed another'); fed++; world.lures = []; return { kind: 'ruby' } }
  const eye = { x: s.p[0] + 3, y: s.p[1] + OY + 1.6, z: s.p[2] }
  run(c, 0.2, eye)
  check(s.state === 'curious' || s.state === 'eat', 'a gem held to it stops it, not her', s.state)
  run(c, 0.5, eye)
  check(fed === 1 && s.tame, 'it eats the gem from her hand, and trusts her', `fed ${fed}, tame ${s.tame}`)
  run(c, DURATIONS.eat + DURATIONS.tailwag + 0.5, eye)
  check(s.state === 'follow', 'then it follows her', s.state)
  const [wx, wz, reach] = open(s.p, 8)
  const far = { x: s.p[0] + wx * reach, y: s.p[1] + OY + 1.6, z: s.p[2] + wz * reach }
  const d0 = Math.hypot(s.p[0] - far.x, s.p[2] - far.z)
  run(c, 4, far)
  const d1 = Math.hypot(s.p[0] - far.x, s.p[2] - far.z)
  check(d1 < d0 - 2, 'it comes after her as she walks off', `${d0.toFixed(1)} -> ${d1.toFixed(1)} m`)
  const said = c.voices([])
  const purrs = said.filter((v) => v.sound === 'chimeskinkPurr').length
  const loud = Math.max(...said.filter((v) => v.sound.startsWith('chimeskinkChime') && v.rule === 'chimeskinkChime').map((v) => v.gain))
  check(purrs >= 1 && loud <= 0.7 / 3 + 1e-9, 'a follower purrs and rings at a third', `${purrs} purrs, loudest chime ${loud.toFixed(2)}`)
  world.lures = []; world.feed = () => null
}

// Her sword: a coat of gems, then nothing.
{
  const c = make()
  const s = c.list[0]
  const eye = { x: s.p[0] + 3, y: s.p[1] + OY + 1.6, z: s.p[2] }
  c.drainGems()
  c.hurt(s.id)
  const gems = c.drainGems()
  check(gems.length >= CHIMESKINK.spill[0] && gems.length <= CHIMESKINK.spill[1] && gems.every((g) => GEMS.includes(g.kind) && g.count === 1), `cut, its coat shatters into ${CHIMESKINK.spill.join('-')} gems`, `${gems.length}`)
  run(c, 0.1, eye)
  check(s.bare && s.state === 'flinch' && c.voices([]).some((v) => v.sound === 'chimeskinkShatter'), 'it is bare, flinches and rings its shatter')
  run(c, DURATIONS.flinch, eye)
  check(s.state === 'flee', 'then it bolts', s.state)
  c.hurt(s.id)
  check(c.drainGems().length === 0, 'cut again, bare, it sheds nothing')
}

// In her hand: shaken head down, gems until it wriggles free; head up, none.
{
  const c = make()
  const rec = { kind: 'chimeskink', tame: false, bare: false, shaken: 0, escapeAt: 9, size: CHIMESKINK.sizeM }
  const frame = new THREE.Matrix4()
  const shake = (seconds, down) => {
    for (let t = 0; t < seconds; t += DT) {
      c.now += DT
      // Its +X down (head down) or up, swung 0.15 m side to side at 2 Hz.
      frame.makeRotationZ(down ? -Math.PI / 2 : Math.PI / 2).setPosition(Math.sin(t * 4 * Math.PI) * 0.15, 1, 0)
      c.drawHeld([{ key: 'right', rec, frame, drawn: false }], DT)
    }
  }
  shake(3, false)
  check(c.drainGems().length === 0 && c.voices([]).some((v) => v.sound === 'chimeskinkRattle'), 'shaken head up it rattles and keeps its gems')
  shake(20, true)
  const gems = c.drainGems()
  check(gems.length >= 8 && gems.length <= 10 && gems.every((g) => g.vy < 0), 'shaken head down gems fall from its mouth until it is free', `${gems.length}`)
  check(c.drainEscapes().join() === 'right' && rec.bare && !rec.tame, 'then it wriggles free of that hand, bare')
  c.drawHeld([], DT)
  check(c.inHand.size === 0, 'let go, its hand is forgotten')
}

// Let go in the cave: seated on the floor under her hand, off after her or from her.
{
  const c = make()
  const s = c.list[0]
  const n = c.list.length
  const rec = { kind: 'chimeskink', tame: true, bare: false, shaken: 0, escapeAt: 9, fed: 1, size: CHIMESKINK.sizeM }
  const [ox, oz] = open(s.p, 0.5)
  check(c.release(rec, s.p[0] + ox * 0.5, s.p[1] + OY + 1, s.p[2] + oz * 0.5) === true && c.list.length === n + 1, 'let go over its floor it lands')
  const it = c.list[n]
  check(Math.abs(plan.field.at(...it.p)) < 0.05 && it.n[1] > 0.6 && it.state === 'follow', 'on the floor under her hand, following her', `${it.state}`)
  check(c.release({ ...rec, tame: false }, s.p[0] - 0.5, s.p[1] + OY + 1, s.p[2]) && c.list[n + 1].state === 'flee', 'a distrustful one bolts')
  const out = new Chimeskinks({ draw: false })
  check(out.release(rec, 0, 0, 0) === false, 'outside a cave nothing takes it')
}

// In her backpack: a distrustful one rattles and gets out; a tame one stays.
{
  const c = make()
  const tame = { kind: 'chimeskink', tame: true }, wild = { kind: 'chimeskink', tame: false }
  const pack = [null, tame, { kind: 'jade' }, wild]
  let out = -1, t = 0
  for (; t < CHIMESKINK.packEscapeS[1] + 1 && out < 0; t += DT) out = c.fromPack(pack, { x: 0, y: 0, z: 0 }, DT)
  check(out === 3 && t >= CHIMESKINK.packEscapeS[0], `the distrustful one gets out in ${CHIMESKINK.packEscapeS.join('-')} s`, `slot ${out} at ${t.toFixed(1)} s`)
  check(c.voices([]).filter((v) => v.sound === 'chimeskinkRattle').length >= 3, 'rattling in the pack as it goes')
  pack[3] = null
  out = -1
  for (let k = 0; k < 60 / DT; k++) out = Math.max(out, c.fromPack(pack, { x: 0, y: 0, z: 0 }, DT))
  check(out === -1, 'the tame one stays')
}

// A loose gem near: it goes and eats it.
{
  const c = make()
  const s = c.list[0]
  const [gx, gz] = open(s.p, 1.2)
  const item = { state: 'still', rec: { kind: 'jade' }, x: s.p[0] + gx * 1.2, y: s.p[1] + OY + 0.05, z: s.p[2] + gz * 1.2 }
  world.loose = [item]
  const eye = { x: s.p[0] + 12, y: s.p[1] + OY + 1.6, z: s.p[2] }
  let eaten = []
  for (let t = 0; t < 20 && eaten.length === 0; t += DT) { c.update(DT, eye, eye.y - 1.6, world); eaten = c.drainEaten() }
  check(eaten[0] === item, 'a loose gem in reach it goes for and eats')
  world.loose = []
}

// The shipped asset's gait matches the pace constants, by the same check its load runs.
{
  let err = null
  try { checkGait(readGlb(new URL('../public/creatures/chimeskink.glb', import.meta.url)).json.scenes[0].extras.chimeskink) } catch (e) { err = e }
  check(err === null, 'the shipped gait matches its pace per metre', err?.message ?? '')
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
