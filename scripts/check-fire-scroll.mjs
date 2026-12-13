// Node-side gates for the scroll-card flame (src/v2/render/fire-scroll.js).
//
//   node scripts/check-fire-scroll.mjs
//
// What can go wrong without throwing: a card turned toward the per-eye cameraPosition instead of the head (it doubles in a headset); a card that only turns about Y (a candle seen from above is a sliver); the clock or fetch coordinate at mediump (the scroll steps after an hour); a blend that writes depth (one flame's clear corners punch holes in the next).

import { ScrollFlames, SCROLL_FIRE } from '../src/v2/render/fire-scroll.js'
import { HEAD_EYE_GLSL } from '../src/head-eye.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}
const throws = (fn) => { try { fn() } catch { return true } return false }

console.log('the material')
{
  const f = new ScrollFlames(4)
  const m = f.mesh.material
  check(m.vertexShader.includes(`${HEAD_EYE_GLSL} - origin`) && 'uHeadEye' in m.uniforms && m.vertexShader.split('cameraPosition').length === 2, 'the card turns toward the head, not the eye being drawn')
  check(/atan\( -toHead\.y, flat_ \) \* uTilt/.test(m.vertexShader) && m.uniforms.uTilt.value === SCROLL_FIRE.tilt, 'the card pitches toward an eye above by tilt of its elevation', String(m.uniforms.uTilt.value))
  check(/highp float uTime/.test(m.fragmentShader) && /highp vec2 c/.test(m.fragmentShader), 'the clock and the noise coordinate are highp')
  check(m.transparent && m.depthWrite === false && m.depthTest, 'blended, depth-tested, never depth-written')
  check(f.triangles() === 0 && f.mesh.geometry.index.count === 6, 'one quad a flame')
  check(throws(() => f.set({ ...SCROLL_FIRE, erode: NaN })), 'a non-finite knob throws')
}

console.log('the placement')
{
  const f = new ScrollFlames(4)
  f.place(2, 1, 2, 3, { height: 0.3, radius: 0.1, phase: 1.5, group: 2 })
  const im = f.mesh.instanceMatrix.array.slice(32, 48)
  check(im[12] === 1 && im[13] === 2 && im[14] === 3 && Math.abs(im[0] - 0.1) < 1e-7 && Math.abs(im[5] - 0.3) < 1e-7, 'place writes the foot and the radius and height scale')
  const a = f.mesh.geometry.getAttribute('aFlame')
  check(a.getX(2) === 1.5 && a.getY(2) === 2, 'place writes the phase and group')
  f.place(1, 1, 2, 3, { height: 0.3, radius: 0.1 }); f.place(0, 4, 2, 3, { height: 0.3, radius: 0.1 })
  check(a.getX(1) !== a.getX(0), 'unphased flames apart start at different points in the scroll')
  f.update(1, [1, 1, 1])
  check(f.mesh.count === 3 && f.mesh.visible && f.triangles() === 6, 'the flames draw up to the highest placed', String(f.mesh.count))
  check(throws(() => f.place(4, 0, 0, 0, { height: 1, radius: 1 })), 'placing past the capacity throws')
  ScrollFlames.shown = false
  f.update(1, [1, 1, 1])
  check(f.mesh.count === 0 && !f.mesh.visible, 'hidden, no flame draws')
  ScrollFlames.shown = true
}

console.log(failures ? `\n${failures} FAIL` : '\nall ok')
process.exit(failures ? 1 : 0)
