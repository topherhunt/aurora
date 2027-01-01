import { lakeLevelOf } from '../../../src/v2/layers/water-bodies.js'
import { writeFileSync } from 'node:fs'
import { planShipped } from '../../../scripts/lib/island.mjs'
import { SEED } from '../../../src/v2/config.js'
import { packShores } from '../../../src/v2/layers/world-plan.js'
import { groupSystems, siteCellars, caveEntries } from '../../../src/v2/caves/sites.js'
import { planCave } from '../../../src/v2/caves/build.js'
import { hideouts } from '../../../src/v2/talk/quests.js'
import { castleDoor } from '../../../src/v2/layers/castles.js'
import { BiomeField } from '../../../src/v2/layers/biome.js'
import { encodePng } from '../../../src/v2/height/png.js'
import { openShipped } from '../../../scripts/lib/island.mjs'

const { plan, world, field, layers } = await planShipped()
const waterAt = lakeLevelOf(layers)
const H = (x, z) => field.heightAt(x, z)
const towns = world.townPlan.towns
const r0 = (v) => Math.round(v)
const out = {}

// land stats on a 4 m grid
const S = 4, M = 1025, g = new Float32Array(M * M), land = new Uint8Array(M * M), snow = new Uint8Array(M * M)
const px = (i) => -2048 + i * S
let nland = 0, nsnow = 0, top = { h: -1 }
const biome = new BiomeField({ seed: SEED, ground: field })
const bands = { beach: 0, low: 0, mid: 0, high: 0, summit: 0 }
let forest = 0, rocky = 0
for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
  const x = px(i), z = px(j), h = H(x, z), k = j * M + i
  g[k] = h
  const wl = waterAt(x, z)
  if (h > 0 && !(wl !== null && h < wl)) {
    land[k] = 1; nland++
    const over = h - layers.snowLineAt(x, z)
    if (over > 0) { snow[k] = 1; nsnow++ }
    bands[h < 5 ? 'beach' : h < 50 ? 'low' : h < 120 ? 'mid' : h < 220 ? 'high' : 'summit']++
    const sl = Math.hypot(H(x + 2, z) - H(x - 2, z), H(x, z + 2) - H(x, z - 2)) / 4
    if (sl > 0.9) rocky++
    else if (over <= 0 && h > 1.5 && biome.coverAt(x, z) > 0.5) forest++
    if (h > top.h) top = { x, z, h }
  }
}
const A = S * S / 1e6
out.stats = { landKm2: nland * A, snowFrac: nsnow / nland, forestFrac: forest / nland, rockFrac: rocky / nland, top, bands: Object.fromEntries(Object.entries(bands).map(([k, v]) => [k, +(v * A).toFixed(2)])) }

// connected land (islands)
const comp = new Int32Array(M * M).fill(-1), comps = []
for (let s = 0; s < M * M; s++) {
  if (!(g[s] > 0) || comp[s] >= 0) continue
  const id = comps.length, st = [s]; comp[s] = id; let n = 0, sx = 0, sz = 0, hi = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
  while (st.length) { const c = st.pop(); n++; const i = c % M, j = (c / M) | 0; sx += px(i); sz += px(j); hi = Math.max(hi, g[c]); x0 = Math.min(x0, px(i)); x1 = Math.max(x1, px(i)); z0 = Math.min(z0, px(j)); z1 = Math.max(z1, px(j))
    for (const q of [i > 0 ? c - 1 : -1, i < M - 1 ? c + 1 : -1, c - M, c + M]) if (q >= 0 && q < M * M && comp[q] < 0 && g[q] > 0) { comp[q] = id; st.push(q) } }
  comps.push({ km2: n * A, x: r0(sx / n), z: r0(sz / n), hi: r0(hi), box: [x0, x1, z0, z1] })
}
out.landmasses = comps.sort((a, b) => b.km2 - a.km2)

// peaks: highest within 150 m
const cand = []
for (let j = 4; j < M - 4; j += 2) for (let i = 4; i < M - 4; i += 2) if (g[j * M + i] > 80) cand.push({ x: px(i), z: px(j), h: g[j * M + i] })
cand.sort((a, b) => b.h - a.h)
const peaks = []
for (const c of cand) if (peaks.every((p) => Math.hypot(p.x - c.x, p.z - c.z) > 250)) peaks.push(c)
out.peaks = peaks.slice(0, 20).map((p) => ({ x: p.x, z: p.z, h: r0(p.h) }))

// lakes
const shores = packShores(layers, field)
out.lakes = plan.lakes.map((l) => ({ id: l.id, x: r0(l.x), z: r0(l.z), y: r0(l.y), rx: l.rx, rz: l.rz, depth: l.depth, area: r0(shores[l.id]?.shore.polygons.reduce((a, p) => a + Math.abs(p.area), 0) ?? Math.PI * l.rx * l.rz) })).sort((a, b) => b.area - a.area)

// towns
const caves = world.mouths
const castles = world.castlePlan.sites
const cellars = siteCellars(towns, SEED)
const systems = groupSystems(caves, SEED, cellars)
const caveRefs = []
for (const sys of systems) sys.mouths.forEach((k, m) => caveRefs.push({ system: sys.id, mouth: m, x: caves[k].x, z: caves[k].z }))
const hide = hideouts(towns, caveRefs, castles.map((s) => { const d = castleDoor(s, H); return { site: s, x: d.x, z: d.z } }))
const count = (a, f) => a.reduce((o, v) => ((o[f(v)] = (o[f(v)] ?? 0) + 1), o), {})
out.towns = towns.map((t, i) => ({ id: t.id, name: t.name, x: r0(t.x), z: r0(t.z), y: r0(H(t.x, t.z)), snow: plan.towns[i].snow, features: t.features.join('/'), radius: r0(t.radius), buildings: count(t.buildings, (b) => b.kind), works: count(t.works, (w) => w.kind), folk: t.folk.map((f) => f.trade ?? f.body).join(','), roadsIn: plan.roads.filter((r) => r.a === t.id || r.b === t.id).length, hideout: hide[i] && `${hide[i].kind} ${hide[i].kind === 'castle' ? hide[i].site.id : 'system ' + hide[i].system}`, cellars: cellars.filter((c) => c.t === i).length }))
out.castles = castles.map((s) => ({ id: s.id, x: r0(s.x), z: r0(s.z), y: r0(s.y), w: s.hx * 2, d: s.hz * 2 }))
out.roosts = plan.roosts.map((s) => ({ ...s }))
out.labyrinths = world.labyrinthPlan.sites.map((s, i) => ({ id: plan.labyrinths[i].id, x: r0(s.cx), z: r0(s.cz), y: r0(H(s.cx, s.cz)), tower: s.tower, rOuter: r0(s.rOuter) }))
out.leafkin = plan.leafkin.map((s) => ({ ...s }))
out.cellars = cellars.map((c) => ({ id: c.id, town: towns[c.t].name, building: c.i }))

// caves
out.systems = systems.map((sys) => {
  const p = planCave({ seed: sys.seed, entries: caveEntries(sys, caves, cellars) })
  const n = p.graph.nodes, mouthY = sys.mouths.length ? caves[sys.mouths[0]].y : 0
  const xs = n.map((q) => q.x), zs = n.map((q) => q.z), ys = n.map((q) => q.y)
  const big = n.filter((q) => q.kind === 'cavern').sort((a, b) => b.rx * b.rz - a.rx * a.rz)
  return { id: sys.id, mouths: sys.mouths.map((k) => `cave${k}`), cellars: sys.cellars.map((k) => towns[cellars[k].t].name), x: r0(sys.cx), z: r0(sys.cz), seed: sys.seed, nodes: n.length, kinds: count(n, (q) => q.kind), edges: count(p.graph.edges, (e) => e.kind), depth: r0(Math.max(...ys) - Math.min(...ys)), lowest: r0(Math.min(...ys)), highest: r0(Math.max(...ys)), across: r0(Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))), caverns: big.map((q) => `${r0(q.rx * 2)}x${r0(q.rz * 2)}x${r0(q.h)}`), pools: p.graph.pools?.length }
})
out.mouths = caves.map((m, i) => ({ id: `cave${i}`, x: r0(m.x), z: r0(m.z), y: r0(m.y), system: systems.find((s) => s.mouths.includes(i)).id }))

// roads: town-to-town shortest walk
const pts = [], adj = [], key = new Map()
const node = (x, z) => { const k = `${Math.round(x / 6)},${Math.round(z / 6)}`; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const [a, b] = k.split(',').map(Number), n = key.get(`${a + di},${b + dj}`); if (n !== undefined && Math.hypot(pts[n][0] - x, pts[n][1] - z) < 7) return n } key.set(k, pts.length); pts.push([x, z]); adj.push([]); return pts.length - 1 }
let roadM = 0, pathM = 0
for (const [list, isRoad] of [[plan.roads, true], [plan.paths, false]]) for (const r of list) {
  let prev = null
  for (let i = 0; i < r.pts.length; i += 3) { const n = node(r.pts[i], r.pts[i + 2]); if (prev !== null && prev !== n) { const d = Math.hypot(pts[n][0] - pts[prev][0], pts[n][1] - pts[prev][1]); adj[n].push([prev, d]); adj[prev].push([n, d]); if (isRoad) roadM += d; else pathM += d } prev = n }
}
const dij = (s) => { const D = new Array(pts.length).fill(Infinity), done = new Set(); D[s] = 0; for (;;) { let b = -1; for (let i = 0; i < pts.length; i++) if (!done.has(i) && D[i] < Infinity && (b < 0 || D[i] < D[b])) b = i; if (b < 0) return D; done.add(b); for (const [n, d] of adj[b]) if (D[b] + d < D[n]) D[n] = D[b] + d } }
const nearestNode = (x, z) => pts.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(pts[b][0] - x, pts[b][1] - z) ? i : b), 0)
const tn = plan.towns.map((t) => nearestNode(t.x, t.z))
const TD = tn.map((n) => { const D = dij(n); return tn.map((m) => D[m]) })
out.roads = { roadKm: roadM / 1000, pathKm: pathM / 1000, nearestTown: towns.map((t, i) => { let b = -1; TD[i].forEach((d, j) => { if (j !== i && (b < 0 || d < TD[i][b])) b = j }); return { town: t.name, to: towns[b].name, m: r0(TD[i][b]) } }) }
let far = [0, 0, 0]
TD.forEach((row, i) => row.forEach((d, j) => { if (d < Infinity && d > far[2]) far = [i, j, d] }))
out.roads.longest = { from: towns[far[0]].name, to: towns[far[1]].name, m: r0(far[2]), straight: r0(Math.hypot(towns[far[0]].x - towns[far[1]].x, towns[far[0]].z - towns[far[1]].z)) }
const sp = nearestNode(plan.spawn.x, plan.spawn.z), DS = dij(sp)
out.roads.fromSpawn = towns.map((t, i) => ({ town: t.name, road: r0(DS[tn[i]]), straight: r0(Math.hypot(t.x - plan.spawn.x, t.z - plan.spawn.z)) })).sort((a, b) => a.straight - b.straight).slice(0, 5)

// every site, for emptiness and the viewshed
const sites = [...out.towns.map((s) => ({ ...s, kind: 'town' })), ...out.castles.map((s) => ({ ...s, kind: 'castle' })), ...out.roosts.map((s) => ({ ...s, kind: 'roost' })), ...out.mouths.map((s) => ({ ...s, kind: 'cave' })), ...out.labyrinths.map((s) => ({ ...s, kind: 'labyrinth' })), ...out.leafkin.map((s) => ({ ...s, kind: 'leafkin' }))]
const empty = []
for (let j = 0; j < M; j += 4) for (let i = 0; i < M; i += 4) { const k = j * M + i; if (!land[k]) continue; const x = px(i), z = px(j); let d = 1e9; for (const s of sites) d = Math.min(d, Math.hypot(s.x - x, s.z - z)); empty.push({ x, z, h: r0(g[k]), d: r0(d), snow: !!snow[k] }) }
empty.sort((a, b) => b.d - a.d)
const holes = []
for (const e of empty) if (e.d > 150 && holes.every((h) => Math.hypot(h.x - e.x, h.z - e.z) > 400)) holes.push(e)
out.empty = holes.slice(0, 12)
out.emptyShare = { over200: empty.filter((e) => e.d > 200).length / empty.length, over300: empty.filter((e) => e.d > 300).length / empty.length }

const sight = (a, ay, b, by) => { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 4); for (let i = 1; i < n; i++) { const t = i / n; if (t * d < 6 || (1 - t) * d < 25) continue; if (H(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) > ay + (by - ay) * t) return false } return true }
const from = out.stats.top
out.summitSees = sites.filter((s) => sight(from, from.h + 1.7, s, H(s.x, s.z) + 8)).map((s) => s.name ?? s.id)
out.summitSeenFrom = out.towns.filter((t) => sight(t, t.y + 1.7, from, from.h)).map((t) => t.name)
out.sites = sites.length
out.spawn = plan.spawn
out.regions = count(plan.regions, () => 'eased')
out.ranges = plan.ranges
writeFileSync('design/54-the-game/research/atlas.json', JSON.stringify(out, null, 1))

// map
const W = 1600, E0 = 1700, sc = (2 * E0) / W, rgb = new Uint8Array(W * W * 3)
const set = (i, j, c) => { if (i < 0 || j < 0 || i >= W || j >= W) return; const k = (j * W + i) * 3; rgb[k] = c[0]; rgb[k + 1] = c[1]; rgb[k + 2] = c[2] }
for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
  const x = -E0 + i * sc, z = -E0 + j * sc, h = H(x, z), wl = waterAt(x, z)
  let c
  if (wl !== null && h < wl) c = wl > 0.01 ? [60, 130, 210] : [34, 62, 104]
  else {
    const gx = (H(x + 3, z) - H(x - 3, z)) / 6, gz = (H(x, z + 3) - H(x, z - 3)) / 6, shade = Math.max(0.45, Math.min(1.25, 0.9 + (gx + gz) * 0.35))
    const slope = Math.hypot(gx, gz)
    if (h > layers.snowLineAt(x, z)) c = [225, 230, 240]
    else if (h < 2) c = [200, 185, 130]
    else if (biome.coverAt(x, z) > 0.5) c = [52, 98, 56]
    else c = [128, 160, 86]
    if (slope > 0.9) c = [130, 122, 115]
    c = c.map((v) => Math.min(255, v * shade * (0.85 + 0.3 * Math.min(1, h / 370))))
  }
  set(i, j, c)
}
const P = (x, z) => [Math.round((x + E0) / sc), Math.round((z + E0) / sc)]
const line = (a, b, c, w) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1; for (let k = 0; k <= n; k++) { const i = Math.round(a[0] + (b[0] - a[0]) * k / n), j = Math.round(a[1] + (b[1] - a[1]) * k / n); for (let p = 0; p < w; p++) for (let q = 0; q < w; q++) set(i + p, j + q, c) } }
for (const [list, c, w] of [[plan.roads, [120, 70, 20], 3], [plan.paths, [160, 110, 60], 1]]) for (const r of list) for (let i = 3; i < r.pts.length; i += 3) line(P(r.pts[i - 3], r.pts[i - 1]), P(r.pts[i], r.pts[i + 2]), c, w)
const F = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111', 'Ø': '011101111101110', 'Å': '010000010111101', ' ': '000000000000000' }
const text = (i, j, s, c, z = 3) => { const t = s.toUpperCase(); for (let pass = 0; pass < 2; pass++) [...t].forEach((ch, n) => { const bits = F[ch] ?? F[' ']; for (let b = 0; b < 15; b++) if (bits[b] === '1') for (let p = 0; p < z; p++) for (let q = 0; q < z; q++) { const a = i + n * 4 * z + (b % 3) * z + p, d = j + ((b / 3) | 0) * z + q; if (pass === 0) { for (const [u, v] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) set(a + u, d + v, [0, 0, 0]) } else set(a, d, c) } }) }
const dot = (x, z, c, r) => { const [i, j] = P(x, z); for (let p = -r - 2; p <= r + 2; p++) for (let q = -r - 2; q <= r + 2; q++) { const d = Math.hypot(p, q); if (d <= r + 2) set(i + p, j + q, d <= r ? c : [0, 0, 0]) } }
const mark = (list, c, r, label, z) => list.forEach((s, n) => { dot(s.x, s.z, c, r); const [i, j] = P(s.x, s.z); text(i + r + 3, j - 6, label(s, n), c, z) })
mark(out.leafkin, [190, 255, 90], 4, (s, n) => `F${n}`, 2)
mark(out.labyrinths, [255, 150, 40], 5, (s, n) => `L${n}`, 2)
mark(out.mouths, [30, 30, 30], 5, (s, n) => `C${n}`, 2)
mark(out.roosts, [255, 60, 220], 7, (s, n) => `DR${n}`, 2)
mark(out.castles, [255, 40, 40], 8, (s, n) => `K${n}`, 3)
mark(out.towns, [255, 235, 40], 8, (s) => s.name, 3)
mark([{ ...out.stats.top }], [255, 255, 255], 6, (s) => `TOP ${r0(s.h)}`, 3)
mark([plan.spawn], [0, 255, 255], 7, () => 'SPAWN', 3)
text(12, 12, 'N IS UP (MINUS Z)', [255, 255, 255], 4)
text(12, 40, 'K CASTLE  C CAVE  L LABYRINTH  F LEAFKIN  DR ROOST', [255, 255, 255], 3)
line(P(1100, 1620), P(1600, 1620), [255, 255, 255], 4); text(...P(1270, 1560), '500 M', [255, 255, 255], 3)
writeFileSync('tmp/island-map.png', await encodePng(W, W, rgb))
console.log('ok', out.sites)
