// Node gate for the bees (src/v2/bees.js): which trees carry hives, the closed-form swarm, the damage due, the torch scare.
//   node scripts/check-bees.mjs
// Not checked: the look of the bees (tmp/bees-shot.html), how a hive is knocked down.
import {
  ANGRY_N, ANGRY_S, BEE_FLOATS, BUZZ_S, DISPERSE_S, DPS, GONE, HANGING, HEIGHT_M, HIVE_ODDS, Hives, IDLE_N, KNOCKED, OUT_M, REACH_M, SCARE_M, SLING_M,
  beesInto, countOf, damageDue, hiveOf, knock, phaseOf, torchScares, treeKey,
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
check(threw, 'an angry swarm with no target throws')
// Angry bees circle the player they are on.
let near = 0, m = 0
for (let t = 105; t < 128; t += 0.25) { beesInto(hive, k, t, tgt, bufA); for (let i = 0; i < ANGRY_N; i++) { near += Math.hypot(bufA[i * 8] - tgt.x, bufA[i * 8 + 1] - tgt.y, bufA[i * 8 + 2] - tgt.z); m++ } }
check(near / m < REACH_M, 'angry bees stay within reach of her', `mean ${(near / m).toFixed(2)} m`)
const ph = (e, t) => phaseOf(e, t).phase
check(ph(k, 99) === 'idle' && ph(k, 100.1) === 'angry' && ph(k, 100 + ANGRY_S - 0.1) === 'angry' && ph(k, 100 + ANGRY_S + 0.1) === 'disperse' && ph(k, 100 + ANGRY_S + DISPERSE_S + 0.1) === 'none', 'knocked: idle, angry for 30 s, disperse, then none')
check(countOf(k, 140) === 0, 'no bees after the swarm has dispersed')

// Damage: exactly 2 hp/s for 30 s while she stays in reach.
const still = () => tgt
const total = damageDue(hive, k, 0, 1000, still)
check(Math.abs(total - DPS * ANGRY_S) < 1e-6, `${DPS * ANGRY_S} hp over the ${ANGRY_S} s, no more`, total.toFixed(6))
check(damageDue(hive, k, 100, 101, still) > DPS * 1 - 1e-9 && Math.abs(damageDue(hive, k, 110, 111, still) - DPS) < 1e-9, 'exactly 2 hp for each second in reach')
const cuts = [0, 99, 100.3, 101, 112.2, 113, 129.99, 130, 160]
let parts = 0
for (let i = 1; i < cuts.length; i++) parts += damageDue(hive, k, cuts[i - 1], cuts[i], still)
check(Math.abs(parts - total) < 1e-6, 'any partition of the span due sums to the same hp (a late joiner or a slow frame loses none)', parts.toFixed(6))
check(damageDue(hive, k, 0, 100, still) === 0 && damageDue(hive, k, 130, 200, still) === 0, 'nothing due before the knock or after 30 s')
check(damageDue(hive, hang, 0, 1000, still) === 0, 'a hanging hive does no damage')
const away = () => ({ x: hive.x + 20, y: hive.y, z: hive.z })
const farHp = damageDue(hive, k, 0, 1000, away)
check(farHp > 50 && farHp < DPS * ANGRY_S, 'a target 20 m off is reached only after the swarm has flown to her: a little less than 60 hp', farHp.toFixed(2))
const runner = (t) => ({ x: hive.x + 2 + (t - 100) * 5, y: hive.y, z: hive.z })
const runHp = damageDue(hive, k, 0, 1000, runner)
check(runHp > 50 && runHp < DPS * ANGRY_S, 'the swarm chases her as she runs: it does not lose her', runHp.toFixed(2))

// Torch scare.
const kn = knock(hang, 77)
check(kn && kn[0] === KNOCKED && kn[1] === 77 && knock(k, 120) === null, 'knock turns a hanging hive to [knocked, now] and nothing else')
const lit = [{ x: hive.x + 0.3, y: hive.y, z: hive.z }]
const s1 = torchScares(hive, hang, 60, null, lit)
check(s1 && s1[0] === GONE && s1[1] === 60 && s1[2] === 0, 'a lit torch beside the hive scares it for good: [gone, now]')
check(torchScares(hive, hang, 60, null, [{ x: hive.x + SCARE_M + 0.3, y: hive.y, z: hive.z }]) === null, 'a torch too far scares nothing')
check(torchScares(hive, hang, 60, null, []) === null, 'no torch, no scare')
const gone = s1
check(ph(gone, 60.2) === 'buzz' && countOf(gone, 60.2) === IDLE_N && ph(gone, 60 + BUZZ_S + 0.1) === 'disperse' && ph(gone, 60 + BUZZ_S + DISPERSE_S + 0.1) === 'none' && countOf(gone, 70) === 0, 'scared bees buzz a moment, disperse quickly, and are gone for good')
check(damageDue(hive, gone, 0, 1000, still) === 0, 'a scared swarm does no damage')
const cen = (t) => { beesInto(hive, gone, t, null, bufA); let x = 0; for (let i = 0; i < IDLE_N; i++) x += Math.hypot(bufA[i * 8] - hive.x, bufA[i * 8 + 1] - hive.y, bufA[i * 8 + 2] - hive.z); return x / IDLE_N }
check(cen(60 + BUZZ_S + DISPERSE_S - 0.1) > cen(60.1) + 2, 'dispersing bees fly away from the hive', `${cen(60.1).toFixed(1)} m -> ${cen(60 + BUZZ_S + DISPERSE_S - 0.1).toFixed(1)} m`)
const angryTorch = torchScares(hive, k, 105, tgt, [{ x: tgt.x, y: tgt.y, z: tgt.z }])
check(angryTorch && angryTorch[0] === GONE && angryTorch[2] === 1 && damageDue(hive, angryTorch, 100, 200, still) === 0, 'a torch held near her scares the angry swarm off her too, with no more damage')

console.log(failures ? `\n${failures} FAILED` : '\nall bee checks passed')
process.exit(failures ? 1 : 0)
