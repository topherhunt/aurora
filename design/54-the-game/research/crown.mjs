import { lakeLevelOf } from '../../../src/v2/layers/water-bodies.js'
// The crown: the ring of peaks round the inner bowl. Radial rim, passes, flat ground and what can be seen.
import { planShipped } from '../../../scripts/lib/island.mjs'
const { field, layers, world } = await planShipped()
const waterAt = lakeLevelOf(layers)
const H = (x, z) => field.heightAt(x, z), r = Math.round
const water = (x, z) => { const w = waterAt(x, z); return w !== null && H(x, z) < w }
const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW']
for (const [cx, cz] of [[-150, -50], [-200, 0], [-150, 50]]) {
  console.log(`\ncentre ${cx},${cz} h=${r(H(cx, cz))}`)
  dirs.forEach((d, k) => {
    const a = k * Math.PI / 8, dx = Math.sin(a), dz = -Math.cos(a)
    let hi = -1, at = 0, lo = 1e9
    for (let m = 0; m <= 650; m += 4) { const h = H(cx + dx * m, cz + dz * m); if (h > hi) { hi = h; at = m } if (m < 250) lo = Math.min(lo, h) }
    console.log(d.padEnd(4), 'rim', r(hi), 'at', at, `(${r(cx + dx * at)},${r(cz + dz * at)})`, 'inner low', r(lo), 'beyond+300', r(H(cx + dx * (at + 300), cz + dz * (at + 300))))
  })
}
console.log('\npeaks over 230 m, 120 m apart')
const c = []
for (let z = -650; z <= 650; z += 8) for (let x = -750; x <= 450; x += 8) c.push([H(x, z), x, z])
c.sort((a, b) => b[0] - a[0]); const p = []
for (const q of c) if (q[0] > 230 && p.every((o) => Math.hypot(o[1] - q[1], o[2] - q[2]) > 120)) p.push(q)
for (const [h, x, z] of p) {
  let prom = 1e9
  for (let k = 0; k < 16; k++) { let lo = h; for (let m = 0; m < 160; m += 8) lo = Math.min(lo, H(x + Math.sin(k * Math.PI / 8) * m, z + Math.cos(k * Math.PI / 8) * m)); prom = Math.min(prom, h - lo) }
  if (prom > 8) console.log(r(h), `(${x},${z})`, 'drops at least', r(prom), 'm every way within 160 m')
}
console.log('\nflat dry ground inside, 25 m radius, relief')
const f = []
for (let z = -350; z <= 350; z += 10) for (let x = -450; x <= 150; x += 10) {
  let lo = 1e9, hi = -1, wet = false
  for (let k = 0; k < 24; k++) for (const m of [0, 9, 17, 25]) { const X = x + Math.sin(k * Math.PI / 12) * m, Z = z + Math.cos(k * Math.PI / 12) * m, h = H(X, Z); lo = Math.min(lo, h); hi = Math.max(hi, h); wet ||= water(X, Z) }
  if (!wet && lo > 200) f.push([hi - lo, x, z, lo])
}
f.sort((a, b) => a[0] - b[0]); const s = []
for (const q of f) if (s.length < 12 && s.every((o) => Math.hypot(o[1] - q[1], o[2] - q[2]) > 80)) s.push(q)
const T = world.townPlan.towns
const sees = (x, z, up, X, Z, U) => { const a = H(x, z) + up, b = H(X, Z) + U, d = Math.hypot(X - x, Z - z); for (let m = 8; m < d - 8; m += 4) { const t = m / d; if (H(x + (X - x) * t, z + (Z - z) * t) > a + (b - a) * t) return false } return true }
for (const [d, x, z, lo] of s) {
  const pk = p.filter((q) => sees(x, z, 1.6, q[1], q[2], 2)).length
  console.log(`(${x},${z}) h ${r(lo)} relief ${d.toFixed(1)} m; peaks in view ${pk}/${p.length}; towns that see a fire here`, T.filter((t) => sees(t.x, t.z, 1.6, x, z, 3)).map((t) => t.name).join(',') || 'none')
}
