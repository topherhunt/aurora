import { lakeLevelOf } from '../../../src/v2/layers/water-bodies.js'
// Which towns see a light on each of the eight rim peaks, and where in the bowl all eight are in view.
import { planShipped } from '../../../scripts/lib/island.mjs'
const { field, layers, world } = await planShipped()
const waterAt = lakeLevelOf(layers)
const H = (x, z) => field.heightAt(x, z), T = world.townPlan.towns
const near = { E: [50, -10], N: [-46, -274], NNW: [-198, -242], W: [-366, -42], WSW: [-470, 30], SW: [-318, 198], S: [-198, 310], SSE: [-70, 310] }
const P = Object.entries(near).map(([k, [x, z]]) => { let b = [x, z, -1]; for (let i = -16; i <= 16; i += 2) for (let j = -16; j <= 16; j += 2) { const h = H(x + i, z + j); if (h > b[2]) b = [x + i, z + j, h] } return { k, x: b[0], z: b[1], h: b[2] } })
const sees = (x, z, up, X, Z, U) => { const a = H(x, z) + up, b = H(X, Z) + U, d = Math.hypot(X - x, Z - z); for (let m = 8; m < d - 6; m += 3) { const t = m / d; if (H(x + (X - x) * t, z + (Z - z) * t) > a + (b - a) * t) return false } return true }
for (const U of [3, 12]) { console.log(`\nlight ${U} m above the peak`); const n = T.map(() => 0)
  for (const p of P) { const v = T.filter((t, i) => sees(t.x, t.z, 1.6, p.x, p.z, U) && ++n[i]); console.log(p.k.padEnd(4), `(${p.x},${p.z}) ${Math.round(p.h)} m`, v.length, v.map((t) => t.name).join(',')) }
  console.log('peaks seen per town:', T.map((t, i) => `${t.name} ${n[i]}`).join(', ')) }
const c = []
for (let z = -260; z <= 300; z += 10) for (let x = -400; x <= 40; x += 10) {
  const w = waterAt(x, z); if (w !== null && H(x, z) < w) continue
  let lo = 1e9, hi = -1, wet = false
  for (let k = 0; k < 16; k++) for (const m of [6, 12]) { const X = x + Math.sin(k * Math.PI / 8) * m, Z = z + Math.cos(k * Math.PI / 8) * m, h = H(X, Z), l = waterAt(X, Z); lo = Math.min(lo, h); hi = Math.max(hi, h); wet ||= l !== null && h < l }
  if (wet) continue
  c.push({ x, z, h: Math.round(H(x, z)), relief: +(hi - lo).toFixed(1), v: P.filter((p) => sees(x, z, 1.6, p.x, p.z, 3)).map((p) => p.k) })
}
c.sort((a, b) => b.v.length - a.v.length || a.relief - b.relief)
console.log('\nbest table sites, 12 m radius'); c.slice(0, 14).forEach((q) => console.log(`(${q.x},${q.z}) h ${q.h} relief ${q.relief} sees ${q.v.length}: ${q.v.join(' ')}; Gråkam ${Math.round(Math.hypot(q.x + 206, q.z - 145))} m, C4 ${Math.round(Math.hypot(q.x + 14, q.z - 4))} m`))
console.log('sites seeing at least 6 with relief < 4:', c.filter((q) => q.v.length >= 6 && q.relief < 4).length)
