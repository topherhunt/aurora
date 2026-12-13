// Gates for the cave-in pile (caves/cavein-pile.js, baked by tools/cavein/settle.mjs; design/39-caves.md §3): every stone rests on what is below it, no two sit more than a tenth inside each other, none could slide, tip or roll lower, and the unit space the tiles use holds it.
//   node scripts/check-cavein.mjs
import { PILE } from '../src/v2/caves/cavein-pile.js'
import { CAVEIN, caveinReach } from '../src/v2/caves/cavein.js'
import { caveinTiers, CAVEIN_TIERS } from '../src/v2/render/cavein.js'
import { solid, place, unsnap, depth, bedDepth, slips, lowestTouch, SETTLED } from '../tools/cavein/rest.mjs'

let failed = 0
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) failed++ }

ok(PILE.stones.length === 20, `the pile is 20 stones (${PILE.stones.length})`)
ok(PILE.stones[0].size === 2, `the first is a 2 m boulder (${PILE.stones[0].size})`)
const sizes = PILE.stones.slice(1).map((s) => s.size)
ok(Math.max(...sizes) - Math.min(...sizes) > 0.8, `the rest are of mixed sizes (${Math.min(...sizes)} to ${Math.max(...sizes)} m)`)

const placed = PILE.stones.map((st) => { const s = solid(st.shape, st.size), { c, R } = unsnap(s, st.p, st.q); return place(s, c, R) })
let deepest = 0, worst = ''
placed.forEach((a, i) => {
  const bed = bedDepth(a.w, PILE.wide) / a.solid.size
  if (bed > deepest) { deepest = bed; worst = `stone ${i} in the floor or a wall` }
  placed.forEach((b, j) => {
    if (j <= i) return
    const d = depth(a.solid, a.c, a.R, a.w, b) / Math.min(a.solid.size, b.solid.size)
    if (d > deepest) { deepest = d; worst = `stones ${i} and ${j}` }
  })
})
ok(deepest <= 0.1, `no stone sits more than a tenth of the smaller's size inside another, the floor or a wall (deepest ${(100 * deepest).toFixed(1)}%, ${worst})`)

const unsupported = placed.filter((a) => {
  const eps = 0.01 * a.solid.size
  let low = a.w.some((_, k) => k % 3 === 1 && a.w[k] < eps) ? 0 : Infinity
  for (const b of placed) if (b !== a) low = Math.min(low, lowestTouch(a, b, eps))
  return !(low < a.c[1])
}).map((a) => placed.indexOf(a))
ok(unsupported.length === 0, `every stone touches the floor or a stone below its centre${unsupported.length ? ` (not ${unsupported.join(', ')})` : ''}`)

const loose = placed.filter((a) => slips({ wide: PILE.wide, placed: placed.filter((b) => b !== a) }, a.solid, a.c, a.R, 10 * SETTLED) !== null).map((a) => placed.indexOf(a))
ok(loose.length === 0, `no stone can slide, tip or roll lower against friction with the rest held${loose.length ? ` (${loose.join(', ')} can)` : ''}`)

const zs = PILE.profile.map((_, i) => PILE.z0 + i * PILE.dz)
ok(Math.abs(zs[0] + zs[zs.length - 1]) <= PILE.dz + 1e-9 && Math.abs(Math.max(...PILE.profile) - PILE.top) < 1e-3, `the profile is centred along the passage and peaks at the top (${PILE.top} m)`)
ok(Math.abs(caveinReach(0) - CAVEIN.along) <= PILE.dz / PILE.top && caveinReach(0.5) < caveinReach(0.1) && caveinReach(1) < caveinReach(0.5), `the pile's reach along the passage narrows as it rises (${[0, 0.1, 0.5, 1].map((h) => caveinReach(h).toFixed(2)).join(', ')} unit)`)

const tiers = caveinTiers()
tiers.forEach((t, i) => {
  t.geometry.computeBoundingBox()
  const box = t.geometry.boundingBox
  ok(t.stones === 20 && box.min.x >= -0.5 - 0.11 && box.max.x <= 0.5 + 0.11 && box.min.y >= -0.11 && box.max.y <= 1.02 && Math.max(-box.min.z, box.max.z) <= CAVEIN.along + 0.02, `LOD${i} (detail ${CAVEIN_TIERS[i]}): 20 stones in unit space, ${t.tris} triangles`)
})
ok(tiers[0].tris > tiers[1].tris && tiers[1].tris > tiers[2].tris, 'each tier is lighter than the last')

console.log(failed ? `\n${failed} FAILED` : '\nall ok')
process.exit(failed ? 1 : 0)
