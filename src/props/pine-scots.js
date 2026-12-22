import THREE from '../three-instance.js'
import { limbNormal, limbOffset } from './limb.js'
import { buildPine, emptyCrown, sheet } from './pine-bough.js'

/** The Scots pine: grown limb by limb, each limb taking the emptiest side of the trunk and carrying one broad ragged pad, with bare wood showing inside. */
export const buildScotsPine = (tier = 0) => buildPine(9, crown, tier)

// `rise`, `sag` and `lift` bend a limb; `wide` is a pad's half width as [base, per metre of limb, most]; `bare` is the share of a limb left without needles; `dome` drops a pad's edges. `turn` spins the crown round its trunk, radians: the far card and the facade picture it from +z, and this side has a pointed top.
const C = { turn: -Math.PI * 0.75, limbs: 36, yLow: 3.2, yHigh: 10.1, crowd: 0.92, R: 3.1, taper: 0.7, skirt: 0.85, runt: 0.15, rise: [-0.05, 0.5], sag: 0.16, lift: 0.1, wide: [0.36, 0.34, 1.35], roll: 0.5, dome: [0, 0.42], bare: 0.18, butt: 0.1, dark: 0.32, light: 0.38, teeth: 1.7, cut: [0.1, 0.34], split: 0.25 }

function crown(ctx) {
  const { H, rand } = ctx, out = emptyCrown(), Y = new THREE.Vector3(0, 1, 0), R = (a, b) => a + (b - a) * rand()
  const axis = (y) => ctx.trunkAt(Math.min(1, Math.max(0, y / H)))
  const envelope = (y) => C.R * Math.pow(Math.max(0, (H + 0.3 - y) / (H - C.yLow)), C.taper) * (y < C.yLow + 0.6 ? C.skirt : 1)
  const placed = [], pads = []
  for (let i = 0; i < C.limbs; i++) {
    const h = i / (C.limbs - 1), y = C.yLow + (C.yHigh - C.yLow) * Math.pow(h, C.crowd) + R(-0.15, 0.15), base = axis(y)
    const len = envelope(y) * (rand() < C.runt ? R(0.65, 0.8) : R(0.88, 1.12)), rise = C.rise[0] + (C.rise[1] - C.rise[0]) * h + R(-0.1, 0.1)
    // The emptiest side of the trunk at this height gets the limb.
    let az = 0, best = 1e9
    for (let k = 0; k < 14; k++) {
      const a = C.turn + R(0, Math.PI * 2); let s = rand() * 0.25
      for (const q of placed) { const d = Math.abs(Math.atan2(Math.sin(a - q.a), Math.cos(a - q.a))); s += Math.exp(-d * d / 0.7 - (y - q.y) ** 2 / 1.1) }
      if (s < best) { best = s; az = a }
    }
    placed.push({ a: az, y })
    const dir = new THREE.Vector3(Math.cos(az), 0, Math.sin(az)), side = new THREE.Vector3(-dir.z, 0, dir.x), kink = R(-0.12, 0.12)
    const at = (t) => base.clone().addScaledVector(dir, len * t).addScaledVector(side, len * kink * Math.sin(t * 2.6)).addScaledVector(Y, len * (rise * t - C.sag * t * t + C.lift * t * t * t))
    pads.push({ at, len, side, dir, h, y, half: Math.min(C.wide[2], C.wide[0] + len * C.wide[1]) * R(0.9, 1.12), roll: R(-C.roll, C.roll), dome: R(...C.dome), bare: len > 1.4 ? C.bare + R(-0.04, 0.08) : 0.04 })
  }
  for (const p of pads) {
    const T = (u) => p.bare + (1 - p.bare) * u, dome = p.dome
    const spine = [0, 0.32, 0.68, 1].map((u) => p.at(T(u)).addScaledVector(Y, 0.16 * Math.sin(Math.PI * u) * p.len * 0.5))
    const hem = (s, u) => { const w = p.half * Math.pow(Math.sin(Math.PI * Math.min(1, C.butt + (0.94 - C.butt) * Math.pow(u, 0.85))), 0.7); const q = p.at(T(u)).addScaledVector(p.side, s * w * Math.cos(p.roll)).addScaledVector(Y, s * w * Math.sin(p.roll) - w * dome); if (u >= 1) return spine[3].clone(); q.y = Math.max(q.y, 2.2); return q }
    sheet(out, ctx, {
      rand, spine, hem, teeth: Math.round(Math.min(5, Math.max(2, p.len * C.teeth))), cut: C.cut, split: [0.45, 0.68], splitChance: C.split, reach: [1.0, 1.18], ripple: 0.17, tone: R(0.88, 1.12), sky: 0.4, outward: 0.35,
      shade: (q, u, e) => {
        let above = 0; for (const o of pads) if (o !== p) { const c = o.at(0.6), dy = c.y - q.y; if (dy > 0.3 && dy < 2 && Math.hypot(c.x - q.x, c.z - q.z) < o.half) above++ }
        return (C.dark + C.light * u + 0.4 * e * (0.4 + 0.6 * u)) * (1 - 0.11 * Math.min(3, above))
      },
    })
    // The limb under the pad, bare from the trunk to a third of the way in: a strip along its centre line, standing here as LIMB_TILT lays it and turned to her by the shader, so its normal is the limb's direction (limbNormal).
    if (p.len > 1.2) {
      const w = 0.035 + p.len * 0.017, n0 = out.position.length / 3, end = p.bare + 0.3
      const n = limbNormal(p.at(end).sub(p.at(0))), off = limbOffset(n)
      for (const [t, x] of [[0, -w * 0.7], [0, w * 0.7], [end * 0.6, -w * 0.65], [end * 0.6, w * 0.65], [end, 0]]) {
        const q = p.at(t).addScaledVector(off, x)
        out.position.push(q.x, q.y, q.z); out.normal.push(n.x, n.y, n.z); out.uv.push(x, t * p.len); out.shade.push(0.3 + 0.2 * t); out.bark.push(1)
      }
      out.index.push(...(ctx.coarse ? [0, 1, 4] : [0, 1, 2, 1, 3, 2, 2, 3, 4]).map((i) => i + n0))
    }
  }
  // The leader: one small three-sided tuft closing the top.
  for (let k = 0; k < 4; k++) {
    const a = C.turn + k * 1.7 + 0.4, d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), s = new THREE.Vector3(-d.z, 0, d.x), b = axis(10.2 + k * 0.17), l = 0.8 - k * 0.12, r = 0.35 + k * 0.4
    const at = (t) => b.clone().addScaledVector(d, l * t).addScaledVector(Y, l * r * t)
    sheet(out, ctx, { rand, spine: [at(0), at(0.5), at(1)], hem: (q, u) => at(u).addScaledVector(s, q * 0.36 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.86 * u))).addScaledVector(Y, -0.1), teeth: 2, cut: [0.1, 0.3], split: [0.4, 0.5], splitChance: 0, reach: [1, 1.2], ripple: 0.15, sky: 0.4, outward: 0.3, shade: (q, u, e) => 0.45 + 0.25 * u + 0.35 * e })
  }
  return out
}
