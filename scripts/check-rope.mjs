// Node gate for the rope (src/v2/render/rope.js): width in metres however far the ends stretch, edge-on to the eye, and the instance API.
//   node scripts/check-rope.mjs
// Not checked: the GLSL itself (ROPE_GLSL mirrors ropeStation; tmp/rope-shot.html shows it by eye).
import { QUADS, ROPE_GLSL, Ropes, WIDTH_M, ropeStation } from '../src/v2/render/rope.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`)
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a) => Math.hypot(a[0], a[1], a[2])

let r = 12345
const rnd = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296

let worstW = 0, worstPerp = 0, worstFace = 0, n = 0
for (let i = 0; i < 400; i++) {
  const stretch = 0.2 + rnd() * rnd() * 30
  const a = [rnd() * 10, rnd() * 4, rnd() * 10]
  const d = [rnd() - 0.5, (rnd() - 0.5) * 0.6, rnd() - 0.5]
  const dl = len(d)
  const b = [a[0] + (d[0] / dl) * stretch, a[1] + (d[1] / dl) * stretch, a[2] + (d[2] / dl) * stretch]
  const eye = [a[0] + (rnd() - 0.5) * 40, rnd() * 5, a[2] + (rnd() - 0.5) * 40]
  for (let q = 0; q <= QUADS; q++) {
    const s = ropeStation(a, b, rnd() * 2, q / QUADS, eye)
    // the two edge points are p +- width * half; their gap is the rope's width in metres
    const gap = len(s.width) * WIDTH_M
    worstW = Math.max(worstW, Math.abs(gap - WIDTH_M))
    worstPerp = Math.max(worstPerp, Math.abs(dot(s.width, s.tangent)) / len(s.tangent))
    const toEye = sub(eye, s.p)
    worstFace = Math.max(worstFace, Math.abs(dot(s.width, toEye)) / (len(toEye) || 1))
    n++
  }
}
check(worstW < 1e-9, `edge gap is ${WIDTH_M} m at every station for stretches 0.2 m to 30 m`, `worst error ${worstW.toExponential(1)} over ${n} stations`)
check(worstPerp < 1e-6, 'width runs across the rope, perpendicular to its tangent', `worst cos ${worstPerp.toExponential(1)}`)
check(worstFace < 1e-6, 'width lies in the plane facing the eye: the strip is seen broadside', `worst cos ${worstFace.toExponential(1)}`)

const flat = ropeStation([0, 2, 0], [10, 2, 0], 1, 0.5, [5, 2, 8])
check(Math.abs(flat.p[1] - 1) < 1e-9 && Math.abs(flat.p[0] - 5) < 1e-9, 'mid-span hangs by exactly the sag below the chord midpoint', `p=${flat.p.map((v) => v.toFixed(3))}`)
const e0 = ropeStation([0, 2, 0], [10, 2, 0], 1, 0, [5, 2, 8]), e1 = ropeStation([0, 2, 0], [10, 2, 0], 1, 1, [5, 2, 8])
check(len(sub(e0.p, [0, 2, 0])) < 1e-9 && len(sub(e1.p, [10, 2, 0])) < 1e-9, 'the ends sit on the two anchors')
check(/uRopeWidth/.test(ROPE_GLSL) || /ropeWidth/.test(ROPE_GLSL), 'the GLSL twin carries the same width function')

const ropes = new Ropes(3)
ropes.begin(); ropes.end()
check(ropes.mesh.count === 0 && ropes.mesh.visible === false, 'no ropes: mesh hidden at count 0')
ropes.begin(); ropes.add(0, 0, 0, 4, 1, 0, 0.5); ropes.add(0, 0, 1, 3, 0, 1, 0.2); ropes.end()
check(ropes.mesh.count === 2 && ropes.mesh.visible === true, 'two ropes: count 2, visible')
let threw = false
try { ropes.begin(); ropes.add(0, 0, 0, 1, 1, 1, 0); ropes.add(0, 0, 0, 1, 1, 1, 0); ropes.add(0, 0, 0, 1, 1, 1, 0); ropes.add(0, 0, 0, 1, 1, 1, 0) } catch { threw = true }
check(threw, 'a fourth rope over capacity 3 throws')
threw = false
try { new Ropes(2).add(0, 0, 0, 1, 1, 1, 0) } catch { threw = true }
check(threw, 'add outside begin/end throws')
threw = false
try { const q = new Ropes(2); q.begin(); q.add(NaN, 0, 0, 1, 1, 1, 0) } catch { threw = true }
check(threw, 'a non-finite anchor throws')

console.log(failures ? `\n${failures} FAILED` : '\nall rope checks passed')
process.exit(failures ? 1 : 0)
