// Gates for the cave-in pile (caves/cavein-pile.js, baked by tools/cavein/settle.mjs; design/39-caves.md §3): every stone rests on what is below it, no two sit more than a tenth inside each other, none could slide, tip or roll lower, the unit space the tiles use holds it, and every placement turns it its own way and still reaches both walls.
//   node scripts/check-cavein.mjs
import { PILE } from '../src/v2/caves/cavein-pile.js'
import { CAVEIN, SPAN_H, caveinSpan, caveinTiles } from '../src/v2/caves/cavein.js'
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

const cells = PILE.height.map((cm, k) => ({ cm, x: PILE.x0 + (k % PILE.nx) * PILE.cell, z: PILE.z0 + Math.floor(k / PILE.nx) * PILE.cell })).filter((c) => c.cm > 0)
const zs = cells.map((c) => c.z)
ok(Math.abs(Math.max(...PILE.height) / 100 - PILE.top) <= 0.02 && Math.abs(Math.min(...zs) + Math.max(...zs)) <= 2 * PILE.cell, `the height grid peaks at the top (${PILE.top} m) and is centred along the passage`)
const narrows = [0, Math.PI / 2].every((t) => caveinSpan(t, 1, 1, 0.5).along < caveinSpan(t, 1, 1, 0.1).along && caveinSpan(t, 1, 1, 0.9).along < caveinSpan(t, 1, 1, 0.5).along)
ok(narrows, `the pile's reach along the passage narrows as it rises (${[0, 0.1, 0.5, 0.9].map((h) => caveinSpan(0, 1, 1, h).along.toFixed(2)).join(', ')} unit)`)

const turns = new Set(), short = []
for (const [wide, rise] of [[3, 4], [6, 6], [9, 5], [14, 7]]) for (let seed = 1; seed <= 100; seed++) {
  const tiles = caveinTiles(wide, rise, seed), tw = wide / tiles.length
  for (const t of tiles) {
    turns.add(Math.floor((t.turn * 12) / Math.PI))
    const across = caveinSpan(t.turn, t.sx, t.sz, SPAN_H).across, aspect = Math.max(t.sx, t.sy) / Math.min(t.sx, t.sy)
    if (across < tw / 2 || aspect > 1.6 + 1e-9 || t.sx !== t.sz) short.push(`${wide}x${rise} seed ${seed}`)
  }
}
ok(turns.size === 24, `placements turn the pile every way (${turns.size} of 24 fifteen-degree bins)`)
ok(short.length === 0, `every turned tile reaches past half its share of the passage at ${SPAN_H} of its height, unstretched${short.length ? ` (not ${short.slice(0, 4).join(', ')})` : ''}`)

const tiers = caveinTiers()
tiers.forEach((t, i) => {
  t.geometry.computeBoundingBox()
  const box = t.geometry.boundingBox
  ok(t.stones === 20 && Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) <= CAVEIN.radius + 0.02 && box.min.y >= -0.11 && box.max.y <= 1.02, `LOD${i} (detail ${CAVEIN_TIERS[i]}): 20 stones in unit space, ${t.tris} triangles`)
})
ok(tiers[0].tris > tiers[1].tris && tiers[1].tris > tiers[2].tris, 'each tier is lighter than the last')

console.log(failed ? `\n${failed} FAILED` : '\nall ok')
process.exit(failed ? 1 : 0)
