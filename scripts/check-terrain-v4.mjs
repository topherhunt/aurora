// Gate for the baked island (public/world-v4/) and its generator (src/v4/). The rules are _TERRAIN_V4_PROGRESS.md's.
//
//   node scripts/check-terrain-v4.mjs
import { readFileSync } from 'node:fs'
import { generate } from '../src/v4/generate.js'
import { BASE_N } from '../src/v4/base.js'
import { BAKE_DIR, loadIsland, loadStages } from '../src/v4/bake.js'
import { toCm } from '../src/v4/codec.js'
import { docOf } from '../src/v4/doc.js'
import { COUNT } from '../src/v4/places.js'
import { SNOW, snowLine } from '../src/v4/waters.js'
import { VALLEY } from '../src/v4/shape.js'
import { POND, distanceTo } from '../src/v4/ponds.js'
import { N, CELL, HALF, blur, cellAt, quantile, sample, slopeAt, xOf, zOf } from '../src/v4/grid.js'
import { islandHeight, openIsland } from '../src/v4/world.js'
import { Layers } from '../src/v2/layers/layers.js'
import { TREELINE } from '../src/v2/layers/forest.js'
import { DRAFT, KEEL_CLEAR, LENGTH } from '../src/v2/render/rowboats.js'
import { lakeLevelOf } from '../src/v2/layers/water-bodies.js'
import { inRing } from '../src/sim/rings.js'

let failures = 0
function check(ok, what) {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}`)
  if (!ok) failures++
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const nearest = (list) => Math.min(...list.map((a, i) => Math.min(...list.filter((_, j) => j !== i).map((b) => dist(a, b)))))

export async function run() {
  const read = async (name) => new Uint8Array(readFileSync(`public/${BAKE_DIR}/${name}`))
  const { plan, h, sea } = await loadIsland(read), stages = await loadStages(read, h)
  const g = generate({ seed: plan.seed })

  console.log('the bake')
  const same = (a, b) => { const p = toCm(a), q = toCm(b); return p.every((v, k) => v === q[k]) }
  check(JSON.stringify(g.plan) === JSON.stringify(plan), `plan.json is what the generator makes of seed ${plan.seed} today (node scripts/bake-terrain-v4.mjs if not)`)
  for (const [name, at] of Object.entries(g.heights)) check(same(at, stages[name]), `the heights after "${name}" come back to the centimetre`)
  const size = ['height.bin', 'sea.bin', 'plan.json'].reduce((n, f) => n + readFileSync(`public/${BAKE_DIR}/${f}`).length, 0)
  check(size < 3e6, `the game's files are ${(size / 1e6).toFixed(2)} MB`)

  console.log('the shape')
  let land = 0, top = 0, edge = -Infinity
  for (let k = 0; k < N * N; k++) {
    if (h[k] > 0) land++
    top = Math.max(top, h[k])
    if (k < N || k >= N * N - N || k % N === 0 || k % N === N - 1) edge = Math.max(edge, h[k])
  }
  check(edge < -2, `the window's edge is all sea: its highest point is ${edge.toFixed(1)} m`)
  const cone = g.heights.eased.reduce((m, v) => Math.max(m, v), 0)
  check(cone > 280 && cone < 400, `the massif tops out at ${cone.toFixed(0)} m, its cone twice the Pocket one's`)
  check(top > cone + 30 && top < 450, `and its highest peak at ${top.toFixed(0)} m`)
  check(land * CELL * CELL > 4e6, `${((land * CELL * CELL) / 1e6).toFixed(2)} km2 of land`)
  const mean = blur(g.heights.massif, VALLEY.reach), dry = []
  for (let k = 0; k < N * N; k += 7) if (g.heights.massif[k] > 20) dry.push(k)
  const depth = (m) => quantile(dry.map((k) => Math.max(0, mean[k] - m[k])), 0.95), tall = quantile(dry.map((k) => Math.max(0, g.heights.valleys[k] - mean[k])), 0.95)
  check(Math.abs(depth(g.heights.valleys) / tall - VALLEY.share) < 0.07, `valleys are ${(depth(g.heights.valleys) / tall).toFixed(2)} as deep as the mountains are tall, from ${(depth(g.heights.massif) / tall).toFixed(2)}`)
  // The small bumps, as what a 6 m blur takes off, inside a disc.
  const bumps = (m, soft, x, z, r) => { let s = 0, n = 0; for (let dz = -r; dz <= r; dz += 2) for (let dx = -r; dx <= r; dx += 2) if (dx * dx + dz * dz <= r * r) { const k = cellAt(x + dx, z + dz); s += (m[k] - soft[k]) ** 2; n++ } return Math.sqrt(s / n) }
  const soft = Object.fromEntries(Object.entries(g.heights).map(([k, m]) => [k, blur(m, 6)])), kept = (list, r, a, b) => list.map((s) => bumps(g.heights[b], soft[b], s.x, s.z, r) / bumps(g.heights[a], soft[a], s.x, s.z, r))
  const eased = kept(plan.regions, 40, 'valleys', 'eased'), labs = kept(plan.labyrinths, 18, 'eased', 'places'), keeps = kept(plan.castles, 18, 'eased', 'places')
  check(Math.min(...eased) > 0.7, `the ${plan.regions.length} eased regions keep their small bumps: ${quantile(eased, 0.5).toFixed(2)} of them, at least ${Math.min(...eased).toFixed(2)}`)
  check(Math.min(...labs) > 0.6, `so does the ground under the labyrinths: ${quantile(labs, 0.5).toFixed(2)}, at least ${Math.min(...labs).toFixed(2)}`)
  check(Math.min(...keeps) > 0.25, `and under the castles, less: ${quantile(keeps, 0.5).toFixed(2)}, at least ${Math.min(...keeps).toFixed(2)}`)


  console.log('cliffs and peaks')
  const steepness = (m) => { const a = []; for (let k = N * 4 + 4; k < N * N - N * 4; k += 7) if (m[k] > 1) a.push((Math.atan(slopeAt(m, k)) * 180) / Math.PI); return (from, to) => a.filter((v) => v >= from && v < to).length / a.length }
  const bare = steepness(g.heights.eased), rocky = steepness(g.heights.rock), pct = (v) => `${(100 * v).toFixed(1)}%`
  check(bare(60, 91) < 0.002 && rocky(60, 91) > 0.005 && rocky(60, 91) < 0.03, `${pct(rocky(60, 91))} of the land is steeper than 60 degrees, from ${pct(bare(60, 91))} without them`)
  check(rocky(0, 12) > 0.15, `${pct(rocky(0, 12))} is still gentler than 12`)
  let moved = 0
  for (const r of plan.regions) for (let a = 0; a < 16; a++) for (const f of [0, 0.5]) { const k = cellAt(r.x + Math.cos(a * 0.3927) * r.r * f, r.z + Math.sin(a * 0.3927) * r.r * f); moved = Math.max(moved, Math.abs(g.heights.rock[k] - g.heights.eased[k])) }
  check(moved === 0, `none stands in the middle of an eased region, ${moved.toFixed(1)} m at most`)
  // A peak: the highest ground within 60 m, far above the ring 120 m out.
  const crests = []
  for (let j = 70; j < N - 70; j += 4) for (let i = 70; i < N - 70; i += 4) {
    const k = j * N + i, y = g.heights.rock[k]
    if (y < 60) continue
    let high = true, ring = 0
    for (let dj = -28; dj <= 28 && high; dj += 4) for (let di = -28; di <= 28; di += 4) if (g.heights.rock[k + dj * N + di] > y) { high = false; break }
    for (let a = 0; a < 16; a++) ring += g.heights.rock[k + Math.round(Math.sin(a * 0.3927) * 60) * N + Math.round(Math.cos(a * 0.3927) * 60)] / 16
    if (high && y - ring > 25) crests.push({ k, y, over: y - ring })
  }
  check(crests.length >= 12 && crests.filter((c) => c.y > top / 2).length >= 5, `${crests.length} separate peaks stand 25 m or more over their surroundings, ${crests.filter((c) => c.y > top / 2).length} of them above half the summit`)
  // Ways up: from the spawn over ground under 48 degrees (she climbs 50) with no steeper texel beside it, so every way is 6 m wide, to the top fifth of each peak.
  const tilt = new Float32Array(N * N), q = new Int32Array(N * N), been = new Uint8Array(N * N)
  for (let k = 4 * N; k < N * N - 4 * N; k++) tilt[k] = h[k] < -1 ? 90 : h[k] < 0.5 ? 0 : (Math.atan(slopeAt(h, k)) * 180) / Math.PI
  const open = (k) => { for (let b = -N; b <= N; b += N) for (let a = -1; a <= 1; a++) if (tilt[k + b + a] > 48) return false; return k > 4 * N && k < N * N - 4 * N }
  let tail = 0
  been[q[tail++] = cellAt(plan.spawn.x, plan.spawn.z)] = 1
  for (let n = 0; n < tail; n++) for (const d of [1, -1, N, -N]) if (!been[q[n] + d] && open(q[n] + d)) been[q[tail++] = q[n] + d] = 1
  const won = crests.filter(({ k, y, over }) => { for (let b = -12; b <= 12; b++) for (let a = -12; a <= 12; a++) if (been[k + b * N + a] && h[k + b * N + a] > y - 0.2 * over - 3) return true; return false })
  check(won.length / crests.length > 0.6, `${won.length} of them have a way up 6 m wide that she can walk`)
  // A cliff: the fall line through a texel past 50 degrees, as far as it stays that steep.
  const cliffs = [], run = (k, up) => { for (let s = 0; s < 200; s++) { let to = k, most = Math.tan(50 * Math.PI / 180) * CELL; for (const d of [1, -1, N, -N, N + 1, N - 1, 1 - N, -N - 1]) { const v = (up * (h[k + d] - h[k])) / (Math.abs(d) === 1 || Math.abs(d) === N ? 1 : Math.SQRT2); if (v > most) { most = v; to = k + d } } if (to === k) break; k = to } return h[k] }
  for (let k = 4 * N; k < N * N - 4 * N; k += 11) if (tilt[k] > 50 && h[k] > 1) cliffs.push(run(k, 1) - run(k, -1))
  check(quantile(cliffs, 0.9) < 40, `cliffs are ${quantile(cliffs, 0.5).toFixed(0)} m high in the middle, ${quantile(cliffs, 0.9).toFixed(0)} at the ninetieth percentile`)

  console.log('lakes and snow')
  check(Math.abs(plan.bowls.length - plan.dryBowls) <= 1, `${plan.bowls.length} bowls hold water and ${plan.dryBowls} stay dry`)
  const { places: before, ponds: pressed } = g.heights
  let cut = 0, raised = 0, coarse = 0
  for (let k = N; k < N * N - N; k++) {
    const d = before[k] - pressed[k]
    cut = Math.max(cut, d); raised = Math.max(raised, -d)
    if (d > 0 || before[k + 1] > pressed[k + 1]) coarse = Math.max(coarse, Math.abs(before[k + 1] - pressed[k + 1] - d))
  }
  const kin = plan.lakes.filter((l) => plan.bowls.some((b) => b.id === l.id))
  check(kin.length >= plan.bowls.length - 4 && plan.lakes.length - kin.length > 8 && cut <= POND.cut + 1e-3 && raised === 0, `${kin.length} of those bowls' lakes are widened and ${plan.lakes.length - kin.length} added, pressed ${cut.toFixed(1)} m into the ground at most`)
  check(coarse < 2.6, `the brush takes no more than ${coarse.toFixed(2)} m more off one texel than the next, so the bumps stay`)
  // A lake's water, spread from its deepest texel: its depth, and its length and width as the longest and shortest spans of its shadow.
  const waters = plan.lakes.map((l) => {
    const cells = []
    let deep = 0
    for (let z = l.z - l.rz * 1.5; z <= l.z + l.rz * 1.5; z += CELL) for (let x = l.x - l.rx * 1.5; x <= l.x + l.rx * 1.5; x += CELL) { const k = cellAt(x, z); if (g.wet[k] && inRing(l.ring[0], xOf(k), zOf(k))) { cells.push(k); deep = Math.max(deep, l.y - h[k]) } }
    const spans = Array.from({ length: 12 }, (_, a) => { let from = Infinity, to = -Infinity; for (const k of cells) { const s = xOf(k) * Math.cos(a * 0.2618) + zOf(k) * Math.sin(a * 0.2618); from = Math.min(from, s); to = Math.max(to, s) } return to - from + CELL })
    return { deep, long: Math.max(...spans), wide: Math.min(...spans) }
  })
  const mid = (of) => quantile(waters.map((w) => w[of]), 0.5)
  check(waters.filter((w) => w.deep >= 5).length > waters.length * 0.9 && mid('long') > 90 && mid('wide') > 55, `they are small lakes: ${mid('long').toFixed(0)} x ${mid('wide').toFixed(0)} m and ${mid('deep').toFixed(1)} m deep in the middle, ${waters.filter((w) => w.deep >= 5).length} of ${waters.length} at least 5 m deep`)
  const near = (l, x, z) => inRing(l.ring[0], x, z) ? 0 : Math.min(...Array.from({ length: l.ring[0].length / 2 }, (_, i) => Math.hypot(l.ring[0][2 * i] - x, l.ring[0][2 * i + 1] - z)))
  const lapped = plan.lakes.filter((l) => [...plan.roads, ...plan.paths].some(({ pts }) => pts.some((_, i) => i % 3 === 0 && i > 0 && [0, 0.25, 0.5, 0.75, 1].some((f) => near(l, pts[i - 3] + (pts[i] - pts[i - 3]) * f, pts[i - 1] + (pts[i + 2] - pts[i - 1]) * f) < 6))) || [...plan.towns, ...plan.castles, ...plan.roosts, ...plan.caves, ...plan.labyrinths, ...plan.leafkin].some((s) => near(l, s.x, s.z) < 40))
  check(lapped.length === 0, `the lakes' water keeps 6 m off every road and path and 40 m off every place ${lapped.map((l) => l.id).join(' ')}`)
  const spread = (m, filled) => { const d = distanceTo((k) => m[k] < 0 || filled(k)), out = []; for (let k = 0; k < N * N; k += 3) if (m[k] > 0 && !filled(k)) out.push(d[k]); return out }
  const walk = spread(h, (k) => g.wet[k] === 1), far = walk.filter((d) => d > 300).length / walk.length
  check(far < 0.005 && quantile(walk, 1) < 340, `water, the coast included, is ${quantile(walk, 0.5).toFixed(0)} m from the middling spot and never over ${quantile(walk, 1).toFixed(0)}; ${(100 * far).toFixed(2)}% of the land is more than 300 m from it`)
  let white = 0, ground = 0, low = Infinity, high = 0
  for (let k = 0; k < N * N; k += 5) if (h[k] > 0 && !g.wet[k]) { const l = snowLine(plan.snow, xOf(k), zOf(k)); ground++; low = Math.min(low, l); high = Math.max(high, l); if (h[k] > l) white++ }
  const { base, top: peak } = plan.snow, floor = base * (1 - SNOW.down), roof = base + SNOW.up * (peak - base)
  check(low > floor - 1 && low < floor + 3 && high < roof + 1 && high > roof - 3 && Math.abs(white / ground - SNOW.share) < 0.01, `the snowline runs from ${low.toFixed(0)} to ${high.toFixed(0)} m about ${base.toFixed(0)}, over ${((100 * white) / ground).toFixed(1)}% of the land`)
  check(Math.abs(TREELINE.peak - peak) < 1, `the treeline is measured to the island's peak, ${peak.toFixed(0)} m`)

  console.log('places')
  for (const kind of Object.keys(COUNT)) if (kind !== 'snowy') check(plan[kind].length === COUNT[kind], `${plan[kind].length} ${kind}, the closest two ${nearest(plan[kind]).toFixed(0)} m apart`)
  const all = ['towns', 'castles', 'roosts', 'caves', 'labyrinths', 'leafkin'].flatMap((k) => plan[k])
  check(nearest(all) > 60, `no two places of any kind are nearer than ${nearest(all).toFixed(0)} m`)
  check(all.every((s) => h[cellAt(s.x, s.z)] > 0.5 && !g.wet[cellAt(s.x, s.z)]), 'every one stands on dry land')
  const over = (s) => sample(h, s.x, s.z) > snowLine(plan.snow, s.x, s.z)
  check(plan.towns.filter(over).length === 5 && plan.towns.every((t) => t.snow === over(t)), '5 of the 15 towns stand above the snowline')
  // Even: no land is far from a roost, for the ground there is.
  const gaps = []
  for (let k = 0; k < N * N; k += 97) if (h[k] > 0) gaps.push(Math.min(...plan.roosts.map((r) => dist(r, { x: xOf(k), z: zOf(k) }))))
  check(quantile(gaps, 0.95) < 800, `95% of the land is within ${quantile(gaps, 0.95).toFixed(0)} m of a dragon roost`)

  console.log('roads and paths')
  check(plan.joined, `${plan.roads.length} roads join all ${plan.towns.length} towns`)
  check(plan.unreached.length === 0 && plan.paths.length === COUNT.castles + COUNT.caves + COUNT.labyrinths + COUNT.leafkin, `${plan.paths.length} paths reach every castle, cave, labyrinth and leafkin village`)
  const doc = docOf(plan), layers = Layers.deserialize(doc), steep = [], drowned = []
  for (const way of [...plan.roads, ...plan.paths]) for (let i = 0; i < way.pts.length; i += 3) {
    const [x, y, z] = way.pts.slice(i, i + 3)
    if (g.wet[cellAt(x, z)] || h[cellAt(x, z)] < 0) drowned.push(way.id)
    if (i > 0 && way.id.startsWith('road')) { const [a, b, c] = way.pts.slice(i - 3, i); steep.push(Math.abs(y - b) / Math.max(1, Math.hypot(x - a, z - c))) }
  }
  check(drowned.length === 0, `none runs through water ${[...new Set(drowned)].join(' ')}`)
  check(Math.max(...steep) < 0.4, `the steepest road climbs ${(100 * Math.max(...steep)).toFixed(0)}%, half of them under ${(100 * quantile(steep, 0.5)).toFixed(0)}%`)
  const { spawn } = plan, { boat } = spawn
  check(h[cellAt(spawn.x, spawn.z)] > 0.2 && slopeAt(h, cellAt(spawn.x, spawn.z), 3) < 0.35, `new players start at ${spawn.x}, ${spawn.z} on dry, gentle ground`)
  const behind = (boat.x - spawn.x) * Math.sin(spawn.yaw) + (boat.z - spawn.z) * Math.cos(spawn.yaw)

  console.log('in the engine')
  let worst = 0, flipped = 0, seen = 0
  for (let z = -1800; z <= 1800; z += 24) for (let x = -1800; x <= 1800; x += 24) {
    const y = sample(h, x, z), mine = snowLine(plan.snow, x, z), theirs = layers.snowLineAt(x, z)
    if (y <= 0) continue
    seen++
    if (y > mine !== y > theirs) flipped++
    if (Math.abs(y - mine) < 40) worst = Math.max(worst, Math.abs(theirs - mine))
  }
  check(worst < plan.snow.band && flipped / seen < 0.01, `the engine's snowline keeps within ${worst.toFixed(1)} m of the plan's where the ground is near it, inside its ${plan.snow.band} m blend; ${((100 * flipped) / seen).toFixed(1)}% of the land changes side`)
  const level = lakeLevelOf(layers), wet = []
  for (let k = 0; k < N * N; k++) if (g.wet[k]) wet.push(k)
  const every = plan.lakes, held = every.filter((l) => { const k = wet.find((c) => inRing(l.ring[0], xOf(c), zOf(c))); return k !== undefined && level(xOf(k), zOf(k)) === l.y && h[k] < l.y })
  check(held.length === every.length, `${held.length} of ${every.length} lakes stand at their own level, over their bowls`)
  const island = openIsland({ plan, h, sea }), map = island.heightmap
  check(map.width === BASE_N, `the 8 m grid is ${BASE_N} texels and the 2 m window over it ${(island.window.byteLength / 1e6).toFixed(1)} MB, on each of three threads`)
  let off = 0
  for (let k = 0; k < 400; k++) { const x = -1900 + (k % 20) * 199.3, z = -1900 + Math.floor(k / 20) * 199.3; off = Math.max(off, Math.abs(map.sample(x, z) - sample(h, x, z))) }
  check(off < 0.01, `everywhere it reads the 2 m heights, ${(off * 100).toFixed(2)} cm off at most`)
  const dells = plan.leafkin.map((s) => { const v = map.slopeAt(s.x, s.z); return (Math.atan(v / (1 - v)) * 180) / Math.PI }), tiles = new Set(plan.leafkin.map((s) => `${Math.floor(s.x / 300)},${Math.floor(s.z / 300)}`))
  check(Math.max(...dells) < 19 && tiles.size === plan.leafkin.length, `the boulder bed takes every leafkin entrance: ${Math.max(...dells).toFixed(1)} degrees at most, under its 20, and no two in one of its 300 m tiles`)
  const field = islandHeight(island, Layers.deserialize(docOf(plan, { ways: false, lakes: [] })))
  const keel = Math.max(...[-1, 0, 1].map((d) => field.heightAt(boat.x + (d * LENGTH[1] / 2) * Math.sin(boat.yaw), boat.z + (d * LENGTH[1] / 2) * Math.cos(boat.yaw))))
  check(behind > 5 && behind < 40 && -keel > DRAFT * LENGTH[1] + KEEL_CLEAR, `her boat floats ${behind.toFixed(0)} m behind her over ${(-keel).toFixed(1)} m of water at least`)
  // The water's sheet ends inside the bank: under the real ground, finest bumps and all, all the way round.
  let shown = 0, thin = Infinity
  for (const l of plan.lakes) for (const r of l.ring) for (let i = 0; i < r.length; i += 2) {
    const X = r[(i + 2) % r.length] - r[i], Z = r[(i + 3) % r.length] - r[i + 1], n = Math.ceil(Math.hypot(X, Z) * 2)
    for (let s = 0; s < n; s++) { const over = field.heightAt(r[i] + (X * s) / n, r[i + 1] + (Z * s) / n) - l.y; thin = Math.min(thin, over); if (over < 0.08) shown++ }
  }
  check(shown === 0, `every lake's sheet runs on under its banks, its edge ${thin.toFixed(2)} m under the ground at the least`)
  let rough = 0
  for (let k = 0; k < 400; k++) { const x = -300 + (k % 20) * 30, z = -300 + Math.floor(k / 20) * 30; rough = Math.max(rough, Math.abs(field.heightAt(x, z) - sample(h, x, z))) }
  check(rough > 0.05 && rough < 2.5, `with the finest bumps, computed on the device, adding up to ${rough.toFixed(2)} m`)

  if (failures) throw new Error(`check-terrain-v4: ${failures} failure${failures === 1 ? '' : 's'}`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().then(
    () => console.log('\ncheck-terrain-v4: all green'),
    (err) => {
      console.error(err.stack || err)
      process.exit(1)
    },
  )
}
