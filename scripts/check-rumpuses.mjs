// The Rumpus (render/rumpuses.js): about three a cave, on dry floor by a vein, apart and 100 m or more in from every mouth by path; it patrols on the rock, greets and follows her, freezes under her gaze, lectures and nods back, glares at a gem taken then charges, headbutts and grabs one, fetches a gift for a gem given, and cut, dies, bolts, scales the wall and sulks dropping pebbles. Then two clients in one cave, A the host and B a peer, the anchors handed across: where it is agrees, B's cut and gift are counted on A, and a blow A's Rumpus strikes B lands on B.
//
//   node scripts/check-rumpuses.mjs
//
// The drawing is not checked here: the sim runs alone, its clip lengths read from the clip specs.

import fs from 'node:fs'
import THREE from '../src/three-instance.js'
import { planCave } from '../src/v2/caves/build.js'
import { RULES, SOUNDS } from '../src/v2/audio/ambience.js'
import { CaveHost } from '../src/v2/cave-host.js'
import { CLIPS, GIFTS, RUMPUS, Rumpuses, checkGait, rumpusHomes } from '../src/v2/render/rumpuses.js'
import { readGlb } from '../tools/creatures/apply-rig-edit.mjs'
import { MOUTH_CLEAR_M, fromDoors, nearestVertex, shortest } from '../src/v2/caves/route.js'
import { netsOf } from '../src/v2/render/stalkers.js'
import { wet } from '../src/v2/render/cave-spiders.js'

let failures = 0
function check(ok, title, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? ' ok  ' : ' FAIL'} ${title}${detail ? `   ${detail}` : ''}`)
}

const OY = -2000
const DT = 1 / 20
const spec = (c) => JSON.parse(fs.readFileSync(new URL(`../tools/creatures/anim/clips/rumpus/${c}.json`, import.meta.url), 'utf8'))
const DURATIONS = Object.fromEntries(CLIPS.map((c) => { const s = spec(c); return [c, s.duration ?? s.keys[s.keys.length - 1].t] }))
const room = (plan) => ({ plan, oy: OY, group: new THREE.Group() })

// Where they live: a cave's walk in from its doors, then each home on dry floor, apart and that far in.
const plans = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((seed) => planCave({ seed, entries: [{ x: 0, z: 0, dx: 1, dz: 0 }] }))
{
  const { net } = netsOf(plans[0]), walk = fromDoors(net, plans[0].doors), cost = shortest(net, net.nodeV[plans[0].doors[0].node]).cost
  let over = 0
  for (let v = 0; v < walk.length; v++) if (walk[v] > cost[v] + 1e-6 || (walk[v] === Infinity) !== (cost[v] === Infinity)) over++
  check(over === 0, 'the walk in from a lone door is never longer than its route, and reaches what the route reaches', `${over} of ${walk.length} vertices`)
}
let count = 0
for (const plan of plans) {
  const homes = rumpusHomes(plan), { net } = netsOf(plan), walk = fromDoors(net, plan.doors)
  count += homes.length
  const inM = (h) => { const v = nearestVertex(net, h.x, h.y, h.z); return walk[v] - Math.hypot(net.x[v] - h.x, net.y[v] - h.y, net.z[v] - h.z) }
  const apart = homes.every((h, i) => homes.every((o, k) => k === i || Math.hypot(o.x - h.x, o.y - h.y, o.z - h.z) >= RUMPUS.apartM))
  check(JSON.stringify(homes) === JSON.stringify(rumpusHomes(plan)), `seed ${plan.seed}: the same homes every time`)
  check(homes.length <= RUMPUS.perCave[1] && apart && homes.every((h) => h.ny >= 0.6 && !wet(plan, [h.x, h.y, h.z]) && Math.abs(plan.field.at(h.x, h.y, h.z)) < 0.05 && inM(h) >= MOUTH_CLEAR_M), `seed ${plan.seed}: ${homes.length}, on dry floor, apart, ${MOUTH_CLEAR_M} m or more in`, homes.map((h) => inM(h).toFixed(0)).join(' '))
}
check(count / plans.length > 2.4, 'about three a cave', (count / plans.length).toFixed(2))

const make = (plan, cave = null) => {
  const r = new Rumpuses({ draw: false, cave })
  r.durations = DURATIONS
  r.setCave(room(plan))
  return r
}
const plan = plans.find((p) => rumpusHomes(p).length > 0)
const home = rumpusHomes(plan)[0]
/** `seconds` of frames with her eye at `eye` (world) and `gaze(s, t)` her head's { fx, fy, fz, ux, uy, uz } or null for looking away; `each(s, t)` after every frame. */
function run(r, seconds, eye, { gaze = null, lures = [], feed = () => null, each = null, until = null, pets = [] } = {}) {
  const s = r.list[0]
  for (let t = 0; t < seconds; t += DT) {
    const fx = s.p[0] - eye.x, fz = s.p[2] - eye.z, n = Math.hypot(fx, fz) || 1
    const g = gaze?.(s, t) ?? { fx: -fx / n, fy: 0, fz: -fz / n, ux: 0, uy: 1, uz: 0 }
    r.update(DT, eye, eye.y - 1.6, { lures, feed, gazes: [{ by: null, x: eye.x, y: eye.y, z: eye.z, ...g }], pets })
    each?.(s, t)
    if (until?.(s, t)) return t
  }
  return Infinity
}
const at = (x, z, y = home.y) => ({ x, y: y + 1.6 + OY, z })
const toward = (s, eye) => {
  const fx = s.p[0] - eye.x, fy = s.p[1] + OY - eye.y, fz = s.p[2] - eye.z, n = Math.hypot(fx, fy, fz)
  return { fx: fx / n, fy: fy / n, fz: fz / n, ux: 0, uy: 1, uz: 0 }
}
const states = (r, seconds, eye, opts = {}) => { const seen = new Set(); run(r, seconds, eye, { ...opts, each: (s, t) => { seen.add(s.state); opts.each?.(s, t) } }); return seen }

// Alone, out of its sight: it patrols on the rock and out of the water.
{
  const r = make(plan)
  let off = 0, wetN = 0, moved = 0
  const from = [...r.list[0].p]
  run(r, 120, at(home.x, home.z, home.y + 20), { each: (s) => {
    off = Math.max(off, Math.abs(plan.field.at(s.p[0], s.p[1], s.p[2])))
    if (wet(plan, s.p)) wetN++
    moved = Math.max(moved, Math.hypot(s.p[0] - from[0], s.p[2] - from[2]))
  } })
  check(off < 0.15 && wetN === 0, 'patrolling, it keeps to the rock and out of the water', `${off.toFixed(3)} m off, ${wetN} wet ticks`)
  check(moved > 1 && moved < RUMPUS.homeM + 2, `it wanders off its spot and within ${RUMPUS.homeM} m of home`, `${moved.toFixed(1)} m`)
}

// Met: a greeting, then it follows her, and freezes while she looks at it.
{
  const r = make(plan), eye = at(home.x + 3, home.z)
  const seen = states(r, 12, eye, { gaze: () => ({ fx: 0, fy: 0, fz: 1, ux: 0, uy: 1, uz: 0 }) })
  check(seen.has('greet') && r.list[0].met, 'she is met with a greeting', [...seen].join(' '))
  const followed = run(r, 60, eye, { gaze: () => ({ fx: 0, fy: 0, fz: 1, ux: 0, uy: 1, uz: 0 }), until: (s) => s.state === 'follow' })
  check(followed < 60, 'then it follows her')
  let froze = false, thawed = false
  run(r, 20, eye, { gaze: (s) => toward(s, eye), until: (s) => (froze ||= s.state === 'freeze') })
  run(r, 10, eye, { gaze: () => ({ fx: 0, fy: 0, fz: 1, ux: 0, uy: 1, uz: 0 }), until: (s) => (thawed = froze && s.state !== 'freeze') })
  check(froze && thawed, 'it freezes under her gaze and moves on once she looks away')
}

// A lecture, her reply a nod, and it nods back; all it says is a known sound with an edge.
{
  const r = make(plan), eye = at(home.x + 3, home.z)
  const voices = []
  let nodded = false, from = Infinity
  run(r, 600, eye, {
    gaze: (s, t) => {
      if (s.state !== 'reply') return { fx: 0, fy: 0, fz: 1, ux: 0, uy: 1, uz: 0 }
      if (from === Infinity) from = t
      const p = (t - from < 0.3 ? -20 : 0) * Math.PI / 180
      return { fx: Math.cos(p), fy: Math.sin(p), fz: 0, ux: -Math.sin(p), uy: Math.cos(p), uz: 0 }
    },
    each: () => r.voices(voices),
    until: (s) => (nodded ||= s.state === 'nodback'),
  })
  check(from < Infinity, 'it lectures, and waits for her reply')
  check(nodded, 'her nod is nodded back')
  check(voices.length > 0 && voices.every((v) => SOUNDS[v.sound] && RULES[v.rule]?.edge > 0), 'every voice a known sound on a rule with an edge', `${voices.length} said`)
}

// A gem taken: a glare; a second: a charge, a headbutt of headbuttHp, a gem grabbed, then it flees.
{
  const r = make(plan), eye = at(home.x + 3, home.z)
  run(r, 4, eye)
  r.gemTaken(eye.x, eye.y - 1.6, eye.z)
  check(r.list[0].state === 'glare', 'a gem taken near it gets a glare')
  run(r, 6, eye)
  r.gemTaken(eye.x, eye.y - 1.6, eye.z)
  const blows = [], grabs = []
  const seen = states(r, 12, eye, { each: () => { blows.push(...r.drainBlows()); grabs.push(...r.drainGrabs()) } })
  check(seen.has('charge') && seen.has('headbutt'), 'a second gets a charge and a headbutt', [...seen].join(' '))
  check(blows.length === 1 && blows[0].hp === RUMPUS.headbuttHp, `the headbutt costs her ${RUMPUS.headbuttHp} hp`, JSON.stringify(blows.map((b) => b.hp)))
  check(grabs.length === 1 && seen.has('flee'), 'it grabs a gem back and flees', `${grabs.length} grabbed`)
}

// A gem given: it fetches a gift and drops it at her feet.
{
  const r = make(plan), eye = at(home.x + 3, home.z)
  run(r, 4, eye)
  const ruby = { kind: 'ruby', x: 0, y: 0, z: 0, by: null }
  let fed = 0
  const drops = []
  const seen = states(r, 90, eye, {
    lures: [ruby],
    feed: (l) => { fed++; ruby.x = 1e4; return { kind: l.kind, count: 1 } },
    each: (s) => {
      if (fed === 0) { const h = r._head(s); ruby.x = h[0]; ruby.y = h[1] + OY + 0.1; ruby.z = h[2] }
      drops.push(...r.drainDrops())
    },
  })
  check(fed === 1 && seen.has('fetch') && seen.has('return'), 'a gem held to it is taken, and a gift fetched', [...seen].join(' '))
  check(drops.length === 1 && GIFTS.includes(drops[0].kind), 'and dropped for her', JSON.stringify(drops.map((d) => d.kind)))
}

// Cut: it dies; leaned over, it bolts, scales the wall and sulks overhead, dropping pebbles.
{
  const r = make(plan), eye = at(home.x + 3, home.z)
  run(r, 4, eye)
  r.hurt(r.list[0].id)
  check(r.list[0].state === 'dead' && r.list[0].clip === 'death', 'cut, it dies theatrically')
  const s = r.list[0]
  run(r, 3, eye)
  const lean = at(s.p[0] + 0.5, s.p[2], s.p[1])
  const drops = []
  const seen = states(r, 60, lean, { each: () => drops.push(...r.drainDrops()) })
  check(seen.has('bolt') && seen.has('scale') && seen.has('sulk'), 'leaned over, it bolts, scales the wall and sulks', [...seen].join(' '))
  check(drops.length > 0 && drops.every((d) => d.kind === 'pebble'), 'sulking, it drops pebbles', `${drops.length}`)
}

// A tame fox in view: it walks up and stares. A tame hare: it runs after it and plays, then gives up and lets pets be a while. Each pet stands where the patrolling Rumpus walked a floor, so on its rock; a lump between them can stall it, so most of four spots must work.
{
  const away = at(home.x, home.z, home.y + 20)
  const patrolled = () => { const r = make(plan); run(r, 40, away); run(r, 60, away, { until: (s) => s.n[1] > 0.9 }); return r }
  const base = make(plan), trail = []
  run(base, 40, away, { each: (s) => { if (s.n[1] > 0.9) trail.push([...s.p]) } })
  run(base, 60, away, { until: (s) => s.n[1] > 0.9 })
  const s0 = base.list[0], spots = trail.filter((p) => { const d = Math.hypot(p[0] - s0.p[0], p[1] - s0.p[1], p[2] - s0.p[2]); return d > 3 && d < 7 && base._sees(s0, { x: p[0], y: p[1] + 0.3, z: p[2] }) })
  const picks = [0.2, 0.4, 0.6, 0.8].map((f) => spots[Math.floor(f * spots.length)])
  for (const kind of ['fox', 'hare']) {
    const want = kind === 'fox' ? 'nose' : 'romp', near = kind === 'fox' ? RUMPUS.noseM : RUMPUS.playM, end = (kind === 'fox' ? RUMPUS.noseS : RUMPUS.rompS)[1] + 1
    let good = 0, rested = 0, last = ''
    for (const spot of picks) {
      const r = patrolled(), pet = { key: `${kind}:test`, kind, x: spot[0], y: spot[1] + OY, z: spot[2] }
      const clips = new Set(), seen = new Set()
      let closest = Infinity
      run(r, end, away, { pets: [pet], each: (s) => {
        seen.add(s.state); clips.add(s.clip)
        closest = Math.min(closest, Math.hypot(spot[0] - s.p[0], spot[1] - s.p[1], spot[2] - s.p[2]))
      } })
      const did = kind === 'fox' ? clips.has('walk') && (clips.has('stare') || clips.has('tilt')) : clips.has('run') && (clips.has('play') || clips.has('hop'))
      if (seen.has(want) && closest <= near + 0.3 && did) good++
      last = `${[...seen].join(' ')}; ${[...clips].join(' ')}; ${closest.toFixed(2)} m`
      const again = new Set()
      run(r, RUMPUS.petRestS - 2, away, { pets: [pet], each: (s) => again.add(s.state) })
      if (r.list[0].who === null && !again.has(want)) rested++
    }
    check(spots.length >= 4 && good >= 3, kind === 'fox' ? 'a tame fox in view: it walks up to it and stares' : 'a tame hare in view: it runs after it and plays', `${good} of 4; last ${last}`)
    check(rested === 4, `after its time it gives the ${kind} up and lets it be for petRestS`, `${rested} of 4`)
  }
}

// Two clients: A the host, B a peer.
{
  const ids = { a: 'aaaa', b: 'bbbb' }
  const who = { a: new CaveHost().whoOf(ids.a), b: new CaveHost().whoOf(ids.b) }
  const A = make(plan, new CaveHost()), B = make(plan, new CaveHost())
  let t = 0, longest = 0, fields = 0
  const lures = { a: [], b: [] }, fed = { a: 0, b: 0 }
  let pets = []
  const drained = { a: [], b: [] }
  function frame(pa, pb) {
    t += DT
    const players = [{ x: pa.x, y: pa.y, z: pa.z, feet: pa.y - 1.6, who: who.a }, { x: pb.x, y: pb.y, z: pb.z, feet: pb.y - 1.6, who: who.b }]
    A.cave.set(who.a, true, players, t)
    B.cave.set(who.b, false, players, t)
    const look = { fx: 0, fy: 0, fz: 1, ux: 0, uy: 1, uz: 0 }
    const gazes = [{ by: null, ...pa, ...look }, { by: ids.b, ...pb, ...look }]
    A.update(DT, pa, pa.y - 1.6, { lures: lures.a, feed: () => null, gazes, pets })
    B.update(DT, pb, pb.y - 1.6, { lures: lures.b, feed: (l) => { fed.b++; l.x = 1e4; return { kind: l.kind, count: 1 } }, gazes: [{ by: null, ...pb, ...look }], pets })
    const sa = [], sb = []
    A.pending(sa); B.pending(sb)
    for (const a of [...sa, ...sb]) {
      const stamped = [...a]
      stamped[8] = 'c'.repeat(24)
      longest = Math.max(longest, JSON.stringify(stamped).length)
      fields = Math.max(fields, a.length)
    }
    for (const a of sa) B.apply(a)
    for (const a of sb) A.apply(a)
    drained.a.push(...A.drainBlows()); drained.b.push(...B.drainBlows())
  }
  const pa = at(home.x + 30, home.z), pb = at(home.x + 3, home.z)
  let worst = 0
  for (let i = 0; i < 20 * 60; i++) {
    frame(pa, pb)
    if (i > 40) worst = Math.max(worst, Math.hypot(A.list[0].p[0] - B.list[0].p[0], A.list[0].p[1] - B.list[0].p[1], A.list[0].p[2] - B.list[0].p[2]))
  }
  check(worst < 1, 'over a minute of following B, A and B see it within a metre of the same place', `${worst.toFixed(2)} m`)
  check(A.list[0].who === who.b && B.list[0].who === who.b, 'both see it go for B, the one it met')
  // A gem B takes, twice (A hears of the mining): the blow lands on B, none on A.
  A.gemTaken(pb.x, pb.y - 1.6, pb.z)
  for (let i = 0; i < 20 * 6; i++) frame(pa, pb)
  A.gemTaken(pb.x, pb.y - 1.6, pb.z)
  for (let i = 0; i < 20 * 12; i++) frame(pa, pb)
  check(drained.b.length === 1 && drained.b[0].hp === RUMPUS.headbuttHp && drained.a.length === 0, 'its headbutt on B is a blow on B\'s client, not on A\'s', `B ${drained.b.length}, A ${drained.a.length}`)
  // B's gift: B's client hands it over and A, told, sends it fetching.
  for (let i = 0; i < 20 * 20; i++) frame(pa, pb)
  const ruby = { kind: 'ruby', x: 0, y: 0, z: 0, by: null }
  lures.b.push(ruby)
  lures.a.push({ ...ruby, by: ids.b })
  let fetched = false
  for (let i = 0; i < 20 * 90 && !fetched; i++) {
    if (fed.b === 0) { const h = B._head(B.list[0]); ruby.x = h[0]; ruby.y = h[1] + OY + 0.1; ruby.z = h[2]; Object.assign(lures.a[0], { x: ruby.x, y: ruby.y, z: ruby.z }) } else lures.a.length = 0
    frame(pa, pb)
    fetched = A.list[0].state === 'fetch' || A.list[0].state === 'return'
  }
  check(fed.b === 1 && fetched && (A.list[0].gifts & 15) === 1, 'B\'s gem given is counted on A, which sends it fetching', `fed ${fed.b}, gifts ${A.list[0].gifts}`)
  // B's hare at B's feet: A sends it romping, and B sees the same romp in the same place.
  pets = [{ key: 'hare:b', kind: 'hare', x: pb.x, y: pb.y - 1.6, z: pb.z }]
  let romped = false, apart = 0
  for (let i = 0; i < 20 * 60 && !romped; i++) { frame(pa, pb); romped = A.list[0].state === 'romp' }
  for (let i = 0; i < 20 * 6 && romped; i++) {
    frame(pa, pb)
    apart = Math.max(apart, Math.hypot(A.list[0].p[0] - B.list[0].p[0], A.list[0].p[1] - B.list[0].p[1], A.list[0].p[2] - B.list[0].p[2]))
  }
  check(romped && B.list[0].state === 'romp' && apart < 1, 'B\'s hare: A sends it romping, and B sees it romp within a metre of where A has it', `${A.list[0].state} ${B.list[0].state}, ${apart.toFixed(2)} m`)
  pets = []
  // B's cut: counted on A, and both see it dead.
  B.hurt(B.list[0].id)
  for (let i = 0; i < 10; i++) frame(pa, pb)
  check(A.list[0].state === 'dead' && B.list[0].state === 'dead' && A.list[0].hurts === 1, 'B\'s cut is counted on A, and both see it die', `${A.list[0].state} ${B.list[0].state}`)
  check(fields <= 24 && longest <= 256, 'every anchor fits the relay', `${fields} fields, ${longest} bytes`)
}

// The shipped asset's gait matches the pace constants, by the same check its load runs.
{
  let err = null
  try { checkGait(readGlb(new URL('../public/creatures/rumpus.glb', import.meta.url)).json.scenes[0].extras.rumpus) } catch (e) { err = e }
  check(err === null, 'the shipped gait matches its pace per metre', err?.message ?? '')
}

console.log(failures === 0 ? '\nAll Rumpus checks pass.' : `\n${failures} Rumpus check(s) FAILED.`)
process.exit(failures === 0 ? 0 : 1)
