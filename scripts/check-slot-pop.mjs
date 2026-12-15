// Node-side gates for the backpack's pointed-at picture (src/v2/ui/slot-pop.js).
//
//   node scripts/check-slot-pop.mjs

import { POP, SlotPop } from '../src/v2/ui/slot-pop.js'

let failures = 0
const check = (ok, what, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` -- ${detail}` : ''}`)
}
const near = (a, b) => Math.abs(a - b) < 1e-5

console.log('Slot pop')
const quads = [{ x: -0.5, y: 0.2, z: 0.03, half: 0.18 }, { x: 0.5, y: 0.2, z: 0.03, half: 0.1 }]
const pop = new SlotPop(quads)
const quad = (n) => {
  const a = pop.position.array.slice(n * 12, n * 12 + 12)
  return { x: (a[0] + a[6]) / 2, y: (a[1] + a[7]) / 2, half: (a[6] - a[0]) / 2, z: a[2], flat: near(a[2], a[5]) && near(a[2], a[8]) && near(a[2], a[11]) }
}
const atRest = (n) => { const q = quad(n); return q.flat && near(q.x, quads[n].x) && near(q.y, quads[n].y) && near(q.half, quads[n].half) && near(q.z, quads[n].z) }
check(atRest(0) && atRest(1), 'every picture starts at rest in its cell')

const was = pop.position.version
pop.step(1 / 72, -1)
check(pop.position.version === was, 'with nothing pointed at and nothing moving, the quads are not uploaded again')

pop.step(POP.s / 2, 0)
const mid = quad(0)
check(mid.half > quads[0].half && mid.half < quads[0].half * POP.grow && mid.z > quads[0].z && mid.z < quads[0].z + POP.out, 'half way through it is part grown and part out, not snapped')
pop.step(POP.s, 0)
const out = quad(0)
check(near(out.half, quads[0].half * POP.grow) && near(out.z, quads[0].z + POP.out) && near(out.x, quads[0].x) && near(out.y, quads[0].y) && out.flat, 'the pointed-at picture ends up bigger and nearer her, still centred on its cell')
check(atRest(1), 'and the one beside it has not moved')

pop.step(POP.s / 2, 1)
check(quad(0).half < out.half && quad(1).half > quads[1].half, 'pointing at the next one lets the first back as the next comes out')
pop.step(POP.s, -1)
check(atRest(0) && atRest(1), 'pointing at nothing puts every picture back')

if (failures) { console.log(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
