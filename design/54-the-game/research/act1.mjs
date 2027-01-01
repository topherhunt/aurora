// What the landing sees of the crown, sites for the Old Watch, and the walk from Gråkam to the table and K0.
import { planShipped } from '../../../scripts/lib/island.mjs'
import { inRing } from '../../../src/sim/rings.js'
const { field, plan } = await planShipped()
const H = (x, z) => field.heightAt(x, z)
const wet = (x, z) => H(x, z) < 0.3 || plan.lakes.some((l) => Math.hypot(l.x - x, l.z - z) < 300 && inRing(l.ring[0], x, z) && H(x, z) < l.y)
const P = { E: [50, -6], N: [-50, -276], NNW: [-198, -244], W: [-368, -38], WSW: [-470, 34], SW: [-316, 200], S: [-192, 312], SSE: [-68, 326] }
const sees = (x, z, [X, Z], U = 12) => { const a = H(x, z) + 1.6, b = H(X, Z) + U, d = Math.hypot(X - x, Z - z); for (let m = 6; m < d - 6; m += 3) { const t = m / d; if (H(x + (X - x) * t, z + (Z - z) * t) > a + (b - a) * t) return false } return true }
const vis = (x, z) => Object.keys(P).filter((k) => sees(x, z, P[k])).join(' ') || 'none'
console.log('landing', H(-1409, -128).toFixed(1), 'sees', vis(-1409, -128)); console.log('on the walk to town'); for (let t = 0; t <= 1; t += 0.2) { const x = -1409 + 307 * t, z = -128 + 225 * t; console.log(' ', x.toFixed(0), z.toFixed(0), vis(x, z)) }
const slope = (x, z) => Math.hypot(H(x + 2, z) - H(x - 2, z), H(x, z + 2) - H(x, z - 2)) / 4
function walk(a, b, maxS = 0.7, S = 4) {
  const key = (i, j) => i * 10000 + j, g = new Map([[key(0, 0), 0]]), from = new Map(), open = [[0, 0, 0]], bi = Math.round((b[0] - a[0]) / S), bj = Math.round((b[1] - a[1]) / S)
  while (open.length) { let k = 0; for (let n = 1; n < open.length; n++) if (open[n][0] < open[k][0]) k = n; const [, i, j] = open.splice(k, 1)[0]; const gi = g.get(key(i, j))
    if (i === bi && j === bj) { let top = 0, len = gi.toFixed(0), p = key(i, j); return `${len} cost-m, ${(gi / 1.45 / 60).toFixed(1)} min` }
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const I = i + u, J = j + v, X = a[0] + I * S, Z = a[1] + J * S; if (wet(X, Z) || slope(X, Z) > maxS) continue; const c = gi + Math.hypot(u, v) * S, q = key(I, J); if (c < (g.get(q) ?? 1e9)) { g.set(q, c); open.push([c + Math.hypot(I - bi, J - bj) * S, I, J]) } } if (g.size > 60000) return 'gave up' }
  return 'no way at this slope'
}
const T = [-170, -90], G = [-206, 145]
for (const s of [0.5, 0.7, 0.9]) console.log('max slope', s, '| Gråkam to table', walk(G, T, s), '| K0 to table', walk([-126, 285], T, s), '| Gråkam to K0', walk(G, [-126, 285], s))
const sites = []
for (let x = -1000; x <= -620; x += 10) for (let z = -120; z <= 330; z += 10) { const d = Math.hypot(x + 1102, z - 97); if (d < 220 || d > 420 || wet(x, z)) continue; let lo = 1e9, hi = -1e9; for (let k = 0; k < 12; k++) { const h = H(x + Math.sin(k * Math.PI / 6) * 9, z + Math.cos(k * Math.PI / 6) * 9); lo = Math.min(lo, h); hi = Math.max(hi, h) } if (hi - lo > 2.5) continue; const others = [...plan.castles.map((c) => ['castle', c]), ...plan.towns.map((c) => ['town', c])].map(([n, c]) => Math.hypot(c.x - x, c.z - z)); if (Math.min(...others) < 110) continue; const v = vis(x, z); sites.push({ x, z, d, r: hi - lo, h: H(x, z), v, n: v === 'none' ? 0 : v.split(' ').length }) }
sites.sort((a, b) => b.n - a.n || a.r - b.r); const out = []; for (const q of sites) if (out.length < 8 && out.every((o) => Math.hypot(o.x - q.x, o.z - q.z) > 50)) out.push(q)
for (const q of out) console.log(`watch (${q.x},${q.z}) ${q.d.toFixed(0)} m from town, h ${q.h.toFixed(0)}, relief ${q.r.toFixed(1)}, sees ${q.v}`)
const L = JSON.parse((await import('node:fs')).readFileSync('design/54-the-game/research/atlas.json')).leafkin; console.log(L.map((l) => [l.id, l.x, l.z, Math.round(Math.hypot(l.x + 1102, l.z - 97))]).sort((a, b) => a[3] - b[3]).slice(0, 4))
