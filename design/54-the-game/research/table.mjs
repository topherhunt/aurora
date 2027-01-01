// Table sites on the crown's floor: flat, dry (by the lakes as drawn), with a view of the eight rim peaks.
import { planShipped } from '../../../scripts/lib/island.mjs'
import { inRing } from '../../../src/sim/rings.js'
const { field, plan, world } = await planShipped()
const H = (x, z) => field.heightAt(x, z)
const lakeAt = (x, z) => plan.lakes.find((l) => Math.hypot(l.x - x, l.z - z) < 300 && inRing(l.ring[0], x, z) && !l.ring.slice(1).some((r) => inRing(r, x, z))) ?? null
const wet = (x, z) => { const l = lakeAt(x, z); return l !== null && H(x, z) < l.y }
const P = { E: [50, -6], N: [-50, -276], NNW: [-198, -244], W: [-368, -38], WSW: [-470, 34], SW: [-316, 200], S: [-192, 312], SSE: [-68, 326] }
const sees = (x, z, [X, Z], U) => { const a = H(x, z) + 1.6, b = H(X, Z) + U, d = Math.hypot(X - x, Z - z); for (let m = 6; m < d - 6; m += 3) { const t = m / d; if (H(x + (X - x) * t, z + (Z - z) * t) > a + (b - a) * t) return false } return true }
console.log('lakes inside the crown'); for (const l of plan.lakes) if (l.x > -470 && l.x < 110 && l.z > -330 && l.z < 330) console.log(l.id, l.x, l.z, 'surface', l.y.toFixed(0), 'half-size', l.rx, l.rz, 'depth', l.depth)
const c = []
for (let z = -270; z <= 290; z += 5) for (let x = -420; x <= 40; x += 5) {
  let lo = 1e9, hi = -1, bad = wet(x, z)
  for (let k = 0; k < 24 && !bad; k++) for (const m of [6, 12, 18]) { const X = x + Math.sin(k * Math.PI / 12) * m, Z = z + Math.cos(k * Math.PI / 12) * m; if (wet(X, Z)) { bad = true; break } const h = H(X, Z); lo = Math.min(lo, h); hi = Math.max(hi, h) }
  if (bad || hi - lo > 6 || Math.hypot(x + 206, z - 145) < 90) continue
  let lake = 999, id = ''; for (let k = 0; k < 32; k++) for (let m = 18; m < 120; m += 3) { const X = x + Math.sin(k * Math.PI / 16) * m, Z = z + Math.cos(k * Math.PI / 16) * m; if (wet(X, Z)) { if (m < lake) { lake = m; id = lakeAt(X, Z).id } break } }
  c.push({ x, z, h: H(x, z), r: hi - lo, lake, id, v: Object.keys(P).filter((k) => sees(x, z, P[k], 12)) })
}
c.sort((a, b) => b.v.length - a.v.length || a.r - b.r); const s = []
for (const q of c) if (s.length < 16 && s.every((o) => Math.hypot(o.x - q.x, o.z - q.z) > 45)) s.push(q)
console.log('sites, 18 m radius'); for (const q of s) console.log(`(${q.x},${q.z}) h ${q.h.toFixed(0)} relief ${q.r.toFixed(1)} lake ${q.id} ${q.lake} m, sees ${q.v.length} ${q.v.join(' ')}; Gråkam ${Math.round(Math.hypot(q.x + 206, q.z - 145))}, K0 ${Math.round(Math.hypot(q.x + 126, q.z - 309))}, C4 ${Math.round(Math.hypot(q.x + 14, q.z - 4))}`)
