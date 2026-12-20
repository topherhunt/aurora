// Node gate for the torch smoke (src/v2/render/smoke.js): the closed-form puff schedule and the CPU-side list.
//   node scripts/check-smoke.mjs
// Not checked: the shader's look (tmp/smoke-shot.html).
import { BORN_BEHIND_M, BORN_UP_M, GAP_S, LIFE_S, Smoke, keyHash, puffBirth, puffSlots } from '../src/v2/render/smoke.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`)
}

const h = keyHash('torch:alice:left')
const N = 20000
let sum = 0, lo = Infinity, hi = 0
const gaps = new Set()
for (let k = 0; k < N; k++) {
  const g = puffBirth(h, k + 1) - puffBirth(h, k)
  sum += g; lo = Math.min(lo, g); hi = Math.max(hi, g); gaps.add(g.toFixed(3))
}
check(Math.abs(sum / N - GAP_S) < 0.05, `mean gap between puffs is ${GAP_S} s`, `${(sum / N).toFixed(3)} s over ${N}`)
check(hi - lo > 2 && lo > 0, 'gaps vary and never reach zero', `${lo.toFixed(2)}..${hi.toFixed(2)} s, ${gaps.size} distinct`)
check(puffBirth(h, 7) === puffBirth(keyHash('torch:alice:left'), 7), 'the same key gives the same schedule')
check(puffBirth(h, 7) !== puffBirth(keyHash('torch:bob:left'), 7), 'another torch puffs on its own schedule')
let live = 0, samples = 0
for (let t = 100; t < 5100; t += 0.37) { live += puffSlots(h, t).length; samples++ }
check(Math.abs(live / samples - LIFE_S / GAP_S) < 0.1, `about ${(LIFE_S / GAP_S).toFixed(2)} puffs alive on average`, (live / samples).toFixed(2))

// Two instances run at different frame rates agree on every puff's birth second.
const run = (dtStep, withTorch) => {
  const s = new Smoke(64)
  const born = new Map()
  for (let t = 1000; t < 1060; t += dtStep) {
    s.begin(t, 0, 1.6, 5)
    if (withTorch) s.add('torch:alice:left', 0, 1.5, 0)
    s.end()
    for (const [, tr] of s.torches) for (const [k, p] of tr.puffs) born.set(k, p[3] + s.epoch)
  }
  return born
}
const a = run(1 / 30, true), b = run(1 / 7, true)
const common = [...a.keys()].filter((k) => b.has(k) && k >= Math.floor(1010 / GAP_S))
check(common.length > 10 && common.every((k) => Math.abs(a.get(k) - b.get(k)) < 1e-6), 'two clients at different frame rates agree on every birth second', `${common.length} puffs`)

// A moving torch leaves each puff where it was born (within the frame step and the behind-offset, 0.2 m; a torch moving 1.5 m/s for 40 s ends 60 m away).
const s = new Smoke(64)
for (let t = 500; t < 540; t += 1 / 30) {
  s.begin(t, 0, 1.6, 10)
  s.add('walker', (t - 500) * 1.5, 1.5, 0)
  s.end()
}
const tr = [...s.torches.values()][0]
const entries = [...tr.puffs.entries()]
let placed = true
for (const [k, p] of entries) {
  const bt = puffBirth(keyHash('walker'), k)
  const bx = (bt - 500) * 1.5
  if (Math.abs(p[0] - bx) > 0.2 || Math.abs(p[1] - (1.5 + BORN_UP_M)) > 0.1) placed = false
}
check(entries.length >= 2 && placed, 'a moving torch leaves its puffs where they were born', `${entries.length} puffs held`)

// Born behind the flame as the head sees it: farther from the head than the tip.
const s2 = new Smoke(8)
s2.begin(2000, 0, 1.5, 10)
s2.add('x', 0, 1.5, 0)
s2.end()
let t0 = 2000
while (s2.mesh.count === 0 && t0 < 2020) { t0 += 0.1; s2.begin(t0, 0, 1.5, 10); s2.add('x', 0, 1.5, 0); s2.end() }
const p = [...[...s2.torches.values()][0].puffs.values()][0]
check(p && p[2] < 0 && Math.abs(-p[2] - BORN_BEHIND_M) < 0.02, 'a puff is born behind the flame, on the far side from the head', p ? `z=${p[2].toFixed(3)} (head at z=10, tip z=0)` : 'no puff')

// Count 0 hides the mesh; puffs outlive the torch that left; they are pruned past LIFE_S.
const s3 = new Smoke(8)
s3.begin(3000, 0, 1, 5); s3.end()
check(s3.mesh.count === 0 && s3.mesh.visible === false, 'no torches: mesh hidden at count 0')
for (let t = 3000; t < 3010; t += 0.1) { s3.begin(t, 0, 1, 5); s3.add('y', 0, 1, 0); s3.end() }
const had = s3.mesh.count
s3.begin(3010.5, 0, 1, 5); s3.end()
check(had > 0 && s3.mesh.count === had && s3.mesh.visible, 'a torch put out leaves its smoke drifting', `${had} puffs`)
s3.begin(3030, 0, 1, 5); s3.end()
check(s3.mesh.count === 0 && !s3.mesh.visible, `smoke is gone ${LIFE_S} s after the last puff`)
let threw = false
try { new Smoke(1).add('z', 0, 0, 0) } catch { threw = true }
check(threw, 'add outside begin/end throws')
threw = false
try { const q = new Smoke(1); for (let t = 0; t < 30; t += 0.1) { q.begin(t, 0, 1, 5); q.add('a', 0, 0, 0); q.add('b', 0, 0, 0); q.add('c', 0, 0, 0); q.end() } } catch { threw = true }
check(threw, 'more puffs than capacity throws')

console.log(failures ? `\n${failures} FAILED` : '\nall smoke checks passed')
process.exit(failures ? 1 : 0)
