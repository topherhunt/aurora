import { readFileSync } from 'node:fs'
const plan = JSON.parse(readFileSync('public/world-v4/plan.json'))
const pts = [], adj = [], grid = new Map()
const node = (x, z) => { const a = Math.floor(x / 16), b = Math.floor(z / 16); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of grid.get(`${a + i},${b + j}`) ?? []) if (Math.hypot(pts[n][0] - x, pts[n][1] - z) < 3.5) return n; const k = `${a},${b}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(pts.length); pts.push([x, z]); adj.push([]); return pts.length - 1 }
for (const r of [...plan.roads, ...plan.paths]) { let p = null; const q = []; for (let i = 3; i < r.pts.length; i += 3) { const x0 = r.pts[i - 3], z0 = r.pts[i - 1], dx = r.pts[i] - x0, dz = r.pts[i + 2] - z0, k = Math.ceil(Math.hypot(dx, dz) / 3) || 1; for (let j = 0; j <= k; j++) q.push([x0 + dx * j / k, z0 + dz * j / k]) } for (const [x, z] of q) { const n = node(x, z); if (p !== null && p !== n) { const d = Math.hypot(pts[n][0] - pts[p][0], pts[n][1] - pts[p][1]); adj[n].push([p, d]); adj[p].push([n, d]) } p = n } }
for (const r of [...plan.roads, ...plan.paths]) for (const o of [0, r.pts.length - 3]) { const e = node(r.pts[o], r.pts[o + 2]); for (let n = 0; n < pts.length; n++) { const d = Math.hypot(pts[n][0] - pts[e][0], pts[n][1] - pts[e][1]); if (n !== e && d < 14) { adj[e].push([n, d]); adj[n].push([e, d]) } } }
const nearest = (x, z) => pts.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(pts[b][0] - x, pts[b][1] - z) ? i : b), 0)
const dist = (a, b) => { const s = nearest(a.x, a.z), t = nearest(b.x, b.z), D = new Array(pts.length).fill(Infinity), done = new Uint8Array(pts.length); D[s] = 0; for (;;) { let c = -1; for (let i = 0; i < pts.length; i++) if (!done[i] && D[i] < Infinity && (c < 0 || D[i] < D[c])) c = i; if (c < 0 || c === t) break; done[c] = 1; for (const [n, d] of adj[c]) if (D[c] + d < D[n]) D[n] = D[c] + d } return { m: Math.round(D[t]), offEnd: Math.round(Math.hypot(pts[t][0] - b.x, pts[t][1] - b.z)) } }
const towns = JSON.parse(readFileSync('design/54-the-game/research/atlas.json')).towns
const T = (n) => towns.find((t) => t.name === n)
for (const [a, b] of [['Måsestrand', 'Norrsund'], ['Måsestrand', 'Tangnes'], ['Hjortøy', 'Hvalfjord'], ['Gråkam', 'Fagertind']]) console.log(a, b, dist(T(a), T(b)), Math.round(Math.hypot(T(a).x - T(b).x, T(a).z - T(b).z)))
const all = towns.map((a) => towns.map((b) => (a === b ? 0 : dist(a, b).m)))
towns.forEach((t, i) => { let n = -1; all[i].forEach((d, j) => { if (j !== i && (n < 0 || d < all[i][n])) n = j }); console.log('near', t.name, towns[n].name, all[i][n]) })
let f = [0, 0, 0]; all.forEach((r, i) => r.forEach((d, j) => { if (d < Infinity && d > f[2]) f = [i, j, d] })); console.log('longest', towns[f[0]].name, towns[f[1]].name, f[2], 'unreached', all.flat().filter((d) => d === Infinity).length)
for (const t of towns) console.log('spawn', t.name, dist(plan.spawn, t).m)
console.log('spawn-summit', dist(plan.spawn, { x: 52, z: -4 }))
const comp = new Int32Array(pts.length).fill(-1); let nc = 0
for (let s = 0; s < pts.length; s++) if (comp[s] < 0) { const st = [s]; comp[s] = nc; while (st.length) { const c = st.pop(); for (const [n] of adj[c]) if (comp[n] < 0) { comp[n] = nc; st.push(n) } } nc++ }
const main = comp[nearest(plan.spawn.x, plan.spawn.z)], east = comp[nearest(T('Norrsund').x, T('Norrsund').z)]
let g = [1e9]; for (let i = 0; i < pts.length; i++) if (comp[i] === main) for (let j = 0; j < pts.length; j++) if (comp[j] === east) { const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]); if (d < g[0]) g = [d, pts[i], pts[j]] }
console.log('components', nc, 'gap', g, plan.roads.map((r) => `${r.a}-${r.b}`).join(' '), Object.keys(plan.roads[0]), plan.roads[0].pts.slice(0, 9))
