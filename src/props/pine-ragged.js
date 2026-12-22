import THREE from '../three-instance.js'
import { buildPine, emptyCrown, sheet } from './pine-bough.js'

/** The ragged pine: tree-v8.js's boughs in their own seats, each one a connected sheet with a mildly ragged hem, and a closed tip. */
export const buildRaggedPine = (tier = 0) => buildPine(11, crown, tier)

function crown(ctx) {
  const { rand } = ctx, cur = ctx.current(), out = emptyCrown(), Y = new THREE.Vector3(0, 1, 0)
  const R = (a, b) => a + (b - a) * rand(), P = (i) => new THREE.Vector3(...cur.position.slice(i * 3, i * 3 + 3))
  // One bough's ten vertices are its spine of four, butt to tip, then each side's hem of three.
  const BOUGH = 10, N = cur.position.length / 3 / BOUGH
  if (!Number.isInteger(N)) throw new Error(`pine-ragged: tree-v8.js's boughs no longer have ${BOUGH} vertices each`)
  for (let b = 0; b < N - 3; b++) {
    const v = b * BOUGH, whorl = Math.floor(b / 3), low = whorl === 0, top = whorl > 8
    const S = [0, 1, 2, 3].map((j) => P(v + j)), H = [[4, 5, 6], [7, 8, 9]].map((a) => a.map((j) => P(v + j)))
    // Each bough its own length, turn, roll and pitch, so whorls stop reading as rings.
    const butt = S[0].clone(), ax = S[3].clone().sub(butt).setY(0).normalize(), cross = ax.clone().cross(Y).normalize()
    const len = top ? R(0.95, 1.1) : R(0.84, 1.16), wide = R(0.86, 1.06), yaw = R(-0.2, 0.2), roll = R(-0.22, 0.22), pitch = top ? 0 : R(-0.08, 0.16), y = low || top ? 0 : R(-0.16, 0.16)
    const seat = (p) => { p.sub(butt); if (!top) p.y *= 0.86; const c = p.dot(cross); p.addScaledVector(cross, c * (wide - 1)).multiplyScalar(len).applyAxisAngle(ax, roll).applyAxisAngle(cross, pitch).applyAxisAngle(Y, yaw).add(butt); p.y = Math.max(p.y + y, 2.2); return p }
    S.forEach(seat); H.flat().forEach(seat)
    const rows = H.map((h) => [S[0], ...h, S[3]]), at = [0, 0.24, 0.55, 0.83, 1]
    const hem = (side, u) => { const h = rows[side > 0 ? 0 : 1]; let j = 0; while (j < 3 && u > at[j + 1]) j++; return h[j].clone().lerp(h[j + 1], (u - at[j]) / (at[j + 1] - at[j])) }
    // LOD1's fewer points miss the dark notches, so its boughs are toned down to LOD0's brightness.
    const s = [0, 1, 2, 3].map((j) => cur.shade[v + j]), L = S[0].distanceTo(S[3])
    sheet(out, ctx, {
      rand, spine: S, hem, teeth: Math.round(Math.min(5, Math.max(2, L * 1.25))), cut: [0.08, 0.3], split: [0.42, 0.62], splitChance: 0.2, reach: [1.02, 1.2], ripple: 0.16, tone: R(0.86, 1.1) * (ctx.coarse ? 0.87 : 1),
      shade: (p, u, e) => { const k = Math.min(2.999, u * 3), j = Math.floor(k), a = s[j] + (s[j + 1] - s[j]) * (k - j); return (0.25 + 0.75 * u) * (a + (1 - a) * e * 0.9) },
    })
  }
  cap(out, ctx)
  return out
}

// The tip: one closed cone with a toothed hem, in place of the top three boughs, which meet only at their butts and stick out as hooks.
function cap(out, ctx) {
  const { rand } = ctx, R = (a, b) => a + (b - a) * rand(), SIDES = 6, tip = ctx.trunkAt(1), base = out.position.length / 3, du = rand(), dv = rand()
  const add = (a, r, y, shade, turn = a) => {
    const slant = Math.hypot(r, 11.2 - y), t = turn * 0.45
    out.position.push(tip.x + Math.cos(a) * r, y, tip.z + Math.sin(a) * r)
    const l = Math.hypot(0.85, 0.75); out.normal.push(Math.cos(a) * 0.75 / l, 0.85 / l, Math.sin(a) * 0.75 / l)
    out.uv.push(du + slant * Math.cos(t), dv + slant * Math.sin(t)); out.shade.push(shade); out.bark.push(0)
    return out.position.length / 3 - 1 - base
  }
  // Column k = SIDES repeats column 0 in place, so the texture can wrap.
  const col = Array.from({ length: SIDES }, (_, k) => ({ a: (k + R(-0.15, 0.15)) / SIDES * Math.PI * 2, r: R(0.17, 0.22), y: R(10.66, 10.78), hr: R(0.33, 0.38), hy: R(10.22, 10.32), tr: R(0.43, 0.54), ty: R(9.98, 10.14), lean: R(0.35, 0.65) }))
  const top = add(0, 0, 11.2, 1), ring = [], notch = []
  for (let k = 0; k <= SIDES; k++) { const c = col[k % SIDES], turn = c.a + (k === SIDES ? Math.PI * 2 : 0); ring.push(add(c.a, c.r, c.y, 0.85, turn)); notch.push(add(c.a, c.hr, c.hy, 0.8, turn)) }
  for (let k = 0; k < SIDES; k++) {
    const c = col[k], next = col[(k + 1) % SIDES].a + (k === SIDES - 1 ? Math.PI * 2 : 0), tooth = add(c.a + (next - c.a) * c.lean, c.tr, c.ty, 1)
    const body = ctx.coarse ? [top, notch[k + 1], notch[k]] : [top, ring[k + 1], ring[k], ring[k], ring[k + 1], notch[k + 1], ring[k], notch[k + 1], notch[k]]
    for (const i of [...body, notch[k], notch[k + 1], tooth]) out.index.push(base + i)
  }
}
