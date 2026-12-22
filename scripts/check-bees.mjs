// Node gate for the bees (src/v2/bees.js): which trees carry hives, the swarm and its chase, the damage due, the raids of a hanging hive, the smoking out.
//   node scripts/check-bees.mjs
// Not checked: the look of the bees (tmp/bees-shot.html), how a hive is knocked down.
import {
  ANGRY_N, ANGRY_S, BEE_FLOATS, BUZZ_S, CHASE_MPS, DISPERSE_S, DPS, GONE, HANGING, HEIGHT_M, HIVE_ODDS, Hives, IDLE_N, KNOCKED, LOSE_M, OUT_M, RAID_EVERY_S, RAID_M, RAID_N, RAID_S, REACH_M, ROUSE_S, SCARE_M, SLING_M, SMOKE_S,
  beesInto, chase, countOf, damageDue, hiveOf, knock, lost, phaseOf, raidDue, raidPrey, smokeOut, smoked, treeKey,
} from '../src/v2/bees.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`)
}

// Hives over a field of trunks.
let r = 99
const rnd = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296
const trunks = []
for (let i = 0; i < 200000; i++) trunks.push({ x: rnd() * 4000 - 2000, z: rnd() * 4000 - 2000, y: rnd() * 60 - 5, r: 0.2 + rnd() * 0.8 })
// A crown 1.8 m deep from the bark, its boughs level at 1.9 to 3.1 m over the ground, but for a skirt on the +x side that droops to 1 m.
const crown = (t, x, z) => { const d = Math.hypot(x - t.x, z - t.z) - t.r; return d > 1.8 ? null : t.y + (x > t.x && d > 1.1 ? 1 : 1.9 + 1.2 * ((t.x * 7.3 % 1 + 1) % 1)) }
const under = (t) => (x, z) => crown(t, x, z)
const hives = trunks.map((t) => [t, hiveOf(t, under(t))]).filter(([, h]) => h)
const rate = hives.length / trunks.length
check(Math.abs(rate / HIVE_ODDS - 1) < 0.1, `about 1 tree in ${1 / HIVE_ODDS} carries a hive`, `${hives.length} of ${trunks.length}, 1 in ${(1 / rate).toFixed(0)}`)
check(hives.every(([t, h]) => h.y - t.y >= HEIGHT_M[0] - 1e-9 && h.y - t.y <= HEIGHT_M[1] + 1e-9), `every hive hangs ${HEIGHT_M[0]}-${HEIGHT_M[1]} m above the ground`)
const dists = hives.map(([t, h]) => Math.hypot(h.x - t.x, h.z - t.z) - t.r)
check(hives.every(([t, h]) => Math.abs(under(t)(h.x, h.z) - SLING_M - h.y) < 1e-9), 'every hive is slung from the bough over it')
check(hives.every(([t, h]) => h.x <= t.x), 'no hive hangs behind a bough that droops lower than it on the outer side')
check(hives.every(([t]) => hiveOf(t, () => null) === null && hiveOf(t, () => t.y + 1) === null), 'a tree with no bough at the right height has none')
check(dists.every((d) => d > OUT_M[0] - 1e-6 && d < OUT_M[1] + 1e-6), 'every hive hangs clear of the bark', `${Math.min(...dists).toFixed(2)}..${Math.max(...dists).toFixed(2)} m from the surface`)
check(new Set(hives.map(([, h]) => h.y.toFixed(1))).size > 8, 'heights vary across the range')
const [t0, h0] = hives[0]
check(JSON.stringify(hiveOf({ ...t0 }, under(t0))) === JSON.stringify(h0), 'a tree is the same tree on a second look')
check(treeKey(t0.x, t0.z) === h0.key && h0.id === `h:${h0.key}`, 'lasting id is h:<treeKey>')
const store = new Hives()
check(store.of(t0, under(t0)) === store.of(t0, under(t0)) && store.of(t0, under(t0)).key === h0.key, 'Hives caches the hive per tree')
check(JSON.stringify(store.entry(h0.key)) === JSON.stringify([HANGING, 0]) && (store.set(h0.key, [KNOCKED, 5]), store.entry(h0.key)[0] === KNOCKED), 'an unwritten hive is hanging; set stores its entry')

const hive = { ...h0 }
const hang = [HANGING, 0]
// Idle swarm.
const bufA = new Float32Array(64 * BEE_FLOATS), bufB = new Float32Array(64 * BEE_FLOATS)
check(beesInto(hive, hang, 50, null, bufA) === IDLE_N, `idle swarm is ${IDLE_N} bees`)
let far = 0
for (let t = 0; t < 40; t += 0.5) { beesInto(hive, hang, t, null, bufA); for (let i = 0; i < IDLE_N; i++) far = Math.max(far, Math.hypot(bufA[i * 8] - hive.x, bufA[i * 8 + 1] - hive.y, bufA[i * 8 + 2] - hive.z)) }
check(far < 1.2 && far > 0.1, 'idle bees drift round the hive and stay near it', `max ${far.toFixed(2)} m`)
// Two independently built swarms agree bit for bit.
const hive2 = hiveOf({ ...t0 }, under(t0)), tgt = { x: hive.x + 1, y: hive.y - 0.3, z: hive.z + 0.5 }
const k = [KNOCKED, 100]
let same = true
for (let t = 90; t < 140; t += 0.7) {
  const n1 = beesInto(hive, k, t, tgt, bufA), n2 = beesInto(hive2, [KNOCKED, 100], t, { ...tgt }, bufB)
  if (n1 !== n2 || bufA.slice(0, n1 * 8).some((v, i) => v !== bufB[i])) same = false
}
check(same, 'two independently made swarms agree bit for bit across the whole timeline')
check(beesInto(hive, k, 101, tgt, bufA) === ANGRY_N, `angry swarm is ${ANGRY_N} bees`)
let threw = false
try { beesInto(hive, k, 101, null, bufA) } catch { threw = true }
check(threw, 'an angry swarm with no middle throws')
// Angry bees circle the player they are on.
let near = 0, m = 0
for (let t = 105; t < 128; t += 0.25) { beesInto(hive, k, t, tgt, bufA); for (let i = 0; i < ANGRY_N; i++) { near += Math.hypot(bufA[i * 8] - tgt.x, bufA[i * 8 + 1] - tgt.y, bufA[i * 8 + 2] - tgt.z); m++ } }
check(near / m < REACH_M, 'angry bees stay within reach of her', `mean ${(near / m).toFixed(2)} m`)
const ph = (e, t) => phaseOf(e, t).phase
check(ph(k, 99) === 'idle' && ph(k, 100.1) === 'roused' && ph(k, 100 + ROUSE_S - 0.1) === 'roused' && ph(k, 100 + ROUSE_S + 0.1) === 'angry' && ph(k, 100 + ROUSE_S + ANGRY_S - 0.1) === 'angry' && ph(k, 100 + ROUSE_S + ANGRY_S + 0.1) === 'disperse' && ph(k, 100 + ROUSE_S + ANGRY_S + DISPERSE_S + 0.1) === 'none', 'knocked: idle, roused, angry for 30 s, disperse, then none')
check(countOf(k, 140) === 0, 'no bees after the swarm has dispersed')

// Roused: a frenzy about the hive's place, flown into without a jump.
const speed = (e, t) => { const n = beesInto(hive, e, t, hive, bufA); let v = 0; for (let i = 0; i < n; i++) v += Math.hypot(bufA[i * 8 + 3], bufA[i * 8 + 4], bufA[i * 8 + 5]); return v / n }
const mean = (e, t0, t1) => { let v = 0, n = 0; for (let t = t0; t < t1; t += 0.05) { v += speed(e, t); n++ } return v / n }
check(ROUSE_S >= 1 && ROUSE_S <= 2 && mean(k, 100.4, 100 + ROUSE_S) > 2 * mean(hang, 100.4, 100 + ROUSE_S), 'a knocked swarm flies more than twice as fast as a calm one before it goes for her')
let jump = 0
for (let t = 99.9; t < 100 + ROUSE_S + 0.5; t += 0.005) { beesInto(hive, k, t, hive, bufA); beesInto(hive, k, t + 0.005, hive, bufB); for (let i = 0; i < IDLE_N; i++) jump = Math.max(jump, Math.hypot(bufA[i * 8] - bufB[i * 8], bufA[i * 8 + 1] - bufB[i * 8 + 1], bufA[i * 8 + 2] - bufB[i * 8 + 2])) }
check(jump < 0.15, 'no bee jumps from calm to roused to angry', `${jump.toFixed(3)} m in 5 ms at most`)
check(damageDue(k, 100, 100 + ROUSE_S, hive, hive) === 0 && damageDue(k, 100, 100 + ROUSE_S + 1, hive, hive) === DPS, 'it does not sting until it has found her')

// The chase, as the caller runs it: the middle starts at the hive and is stepped after her head; she is hurt while it is in reach, until she has lost it.
const flight = (head, fps = 72) => {
  const at = { x: hive.x, y: hive.y, z: hive.z }, dt = 1 / fps
  let hp = 0, lostAt = null, fastest = 0
  for (let t = 100; t < 100 + ROUSE_S + ANGRY_S + 5 && lostAt === null; t += dt) {
    const h = head(t + dt), was = { ...at }
    if (phaseOf(k, t + dt).phase === 'angry') chase(at, h, dt)
    fastest = Math.max(fastest, Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z) / dt)
    if (lost(at, h)) lostAt = t - 100
    else hp += damageDue(k, t, t + dt, at, h)
  }
  return { hp, lostAt, fastest, at }
}
const run = (mps, from = 1) => (t) => ({ x: hive.x + from + (t - 100) * mps, y: hive.y, z: hive.z })
const still = flight(() => tgt)
check(Math.abs(still.hp - DPS * ANGRY_S) < 0.1 && still.lostAt === null, `standing still beside it costs ${DPS * ANGRY_S} hp over the ${ANGRY_S} s, no more`, still.hp.toFixed(2))
check(Math.abs(flight(() => tgt, 20).hp - still.hp) < 0.2, 'the same at 20 frames a second as at 72')
check(damageDue(hang, 0, 1000, hive, hive) === 0 && damageDue(k, 0, 100, tgt, tgt) === 0 && damageDue(k, 100 + ROUSE_S + ANGRY_S, 200, tgt, tgt) === 0, 'nothing due from a hanging hive, before the knock or after its anger')
check(damageDue(k, 110, 111, { ...tgt, x: tgt.x + REACH_M + 0.1 }, tgt) === 0, 'a swarm out of reach does no damage')
const ran = flight(run(5))
check(CHASE_MPS === 3 && ran.fastest <= CHASE_MPS + 1e-6, 'the swarm flies at 3 m/s and no faster', `${ran.fastest.toFixed(2)} m/s`)
check(LOSE_M === 20 && ran.lostAt !== null && Math.abs(ran.lostAt - (19 - CHASE_MPS * ROUSE_S - 2 * ROUSE_S) / 2 - ROUSE_S) < 0.1 && ran.hp < 2, 'running at 5 m/s she leaves it behind, and it loses her once she is 20 m off', `after ${ran.lostAt?.toFixed(1)} s, ${ran.hp.toFixed(1)} hp`)
const walked = flight(run(1.45))
check(walked.lostAt === null && walked.hp > 50, 'at a walk she does not get away', `${walked.hp.toFixed(1)} hp`)
const a2 = { x: hive.x + 4, y: hive.y, z: hive.z - 3 }, b2 = { x: hive.x, y: hive.y, z: hive.z }
for (let t = 0; t < 6; t += 1 / 72) { const h = run(2)(100 + t); chase(a2, h, 1 / 72); chase(b2, h, 1 / 72) }
check(Math.hypot(a2.x - b2.x, a2.z - b2.z) < 0.5, 'two clients whose swarms began 5 m apart agree within seconds', `${Math.hypot(a2.x - b2.x, a2.z - b2.z).toFixed(2)} m`)

// Torch scare.
const kn = knock(hang, 77)
check(kn && kn[0] === KNOCKED && kn[1] === 77 && knock(k, 120) === null, 'knock turns a hanging hive to [knocked, now] and nothing else')
const lit = [{ x: hive.x + 0.3, y: hive.y, z: hive.z }]
const s1 = smokeOut(hang, 60, SMOKE_S)
check(smoked(hive, hang, 60, null, lit) && smoked(hive, k, 100.5, hive, lit) && s1 && s1[0] === GONE && s1[1] === 60 && s1[2] === 0, 'a lit torch held beside the hive scares it for good: [gone, now]')
check(!smoked(hive, hang, 60, null, [{ x: hive.x + SCARE_M + 0.3, y: hive.y, z: hive.z }]), 'a torch too far scares nothing')
check(!smoked(hive, hang, 60, null, []), 'no torch, no scare')
let leaves = null
for (let t = 60, held = 0, e = hang; leaves === null && t < 70; t += 1 / 72) {
  held = smoked(hive, e, t, null, lit) ? held + 1 / 72 : 0
  if (e === hang) e = smokeOut(e, t, held) ?? e
  if (ph(e, t) === 'disperse') leaves = t - 60
}
check(SMOKE_S === 2 && leaves !== null && Math.abs(leaves - SMOKE_S) < 0.05, 'the bees fly off 2 s after the smoke reaches them', `${leaves?.toFixed(2)} s`)
check(smokeOut(hang, 60, 0.5) === null, 'half a second of smoke scares nothing')
const gone = s1
check(ph(gone, 60.2) === 'buzz' && countOf(gone, 60.2) === IDLE_N && ph(gone, 60 + BUZZ_S + 0.1) === 'disperse' && ph(gone, 60 + BUZZ_S + DISPERSE_S + 0.1) === 'none' && countOf(gone, 70) === 0, 'scared bees buzz a moment, disperse quickly, and are gone for good')
check(damageDue(gone, 0, 1000, hive, hive) === 0, 'a scared swarm does no damage')
const cen = (t) => { beesInto(hive, gone, t, null, bufA); let x = 0; for (let i = 0; i < IDLE_N; i++) x += Math.hypot(bufA[i * 8] - hive.x, bufA[i * 8 + 1] - hive.y, bufA[i * 8 + 2] - hive.z); return x / IDLE_N }
check(cen(60 + BUZZ_S + DISPERSE_S - 0.1) > cen(60.1) + 2, 'dispersing bees fly away from the hive', `${cen(60.1).toFixed(1)} m -> ${cen(60 + BUZZ_S + DISPERSE_S - 0.1).toFixed(1)} m`)
const angryTorch = smoked(hive, k, 105, tgt, [{ x: tgt.x, y: tgt.y, z: tgt.z }]) ? smokeOut(k, 105, SMOKE_S) : null
check(angryTorch && angryTorch[0] === GONE && angryTorch[2] === 1 && damageDue(angryTorch, 100, 200, tgt, tgt) === 0, 'a torch held near her scares the angry swarm off her too, with no more damage')

// Raids, as the caller runs them.
const raid = (head, secs, fps = 72) => {
  let at = null, hp = 0, bouts = 0, firstHp = null, far = 0
  for (let i = 1; i <= secs * fps; i++) {
    const t = 1000 + i / fps, prey = raidPrey(hive, t, [head])
    if (prey !== null && at === null) { at = { x: hive.x, y: hive.y, z: hive.z }; bouts++ }
    if (at === null) continue
    chase(at, prey ?? hive, 1 / fps)
    far = Math.max(far, Math.hypot(at.x - hive.x, at.y - hive.y, at.z - hive.z))
    if (prey !== null) { hp += raidDue(hive, t - 1 / fps, t, at, head); if (hp > 0) firstHp ??= t - 1000 } else if (at.x === hive.x && at.y === hive.y && at.z === hive.z) at = null
  }
  return { hp, bouts, firstHp, far, at }
}
const beside = { x: hive.x + RAID_M - 0.1, y: hive.y - 0.8, z: hive.z }
const stood = raid(beside, 60), share = RAID_S / RAID_EVERY_S
check(stood.bouts >= 6 && stood.bouts <= 8 && stood.hp > 0.5 * share * DPS * 60 && stood.hp <= share * DPS * 60 + DPS * RAID_S, 'standing beside a hanging hive she is stung now and then, far less than by an angry swarm', `${stood.bouts} bouts, ${stood.hp.toFixed(1)} hp in 60 s`)
check(raid(beside, 240).hp >= 100, 'standing there four minutes is death', `${raid(beside, 240).hp.toFixed(0)} hp`)
check(raid({ ...beside, x: hive.x + RAID_M + 0.1 }, 60).far === 0 && raid({ ...beside, y: hive.y - 3 }, 60).far === 0, 'a step further off, or far below it, she is left alone')
check(raidDue(hive, 0, 1000, beside, beside) <= DPS * RAID_S, 'a leap of the clock costs one bout at most')
beesInto(hive, hang, 50, null, bufA); beesInto(hive, hang, 50, beside, bufB)
let out = 0
for (let i = 0; i < IDLE_N; i++) if (bufA[i * 8] !== bufB[i * 8]) out++
check(out === RAID_N, `${RAID_N} of its bees go for her and the rest stay`)

console.log(failures ? `\n${failures} FAILED` : '\nall bee checks passed')
process.exit(failures ? 1 : 0)
