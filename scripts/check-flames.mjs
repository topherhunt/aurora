// Node-side gates for the head-centred billboards (src/head-eye.js) and the flame shader's cheap-fill lines (src/v2/render/fire.js).
//
//   node scripts/check-flames.mjs
//
// What can go wrong without throwing: a billboard that went back to the per-eye `cameraPosition` (double vision in a headset, invisible on a monitor); a host that never sets the head and gets a card turned toward the origin; a flame shader that lost its discard or its highp noise clock (a flame that steps after an hour of play, only on a phone GPU).

import { Flames, CAMPFIRE, TORCH, FLAME_ASPECT } from '../src/v2/render/fire.js'
import { billboardVertex } from '../src/v2/render/critters.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'
import { HEAD_EYE, setHeadEye, bindHeadEye, HEAD_EYE_GLSL } from '../src/head-eye.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}

console.log('the head')
{
  const u = bindHeadEye({})
  check(u.uHeadEyeOn.value === 0, 'a host that never sets the head leaves the per-eye camera in force')
  setHeadEye(1, 2, 3)
  check(u.uHeadEyeOn.value === 1 && u.uHeadEye.value.toArray().join() === '1,2,3', 'setHeadEye turns it on at the point')
  check(bindHeadEye({}).uHeadEye === u.uHeadEye, 'every shader shares the one uniform')
  check(HEAD_EYE_GLSL.includes('cameraPosition'), 'the shader falls back to the camera when the head is off')
}

console.log('the billboards')
{
  for (const mixed of [false, true]) {
    const glsl = billboardVertex(mixed)
    check(glsl.includes('uHeadEyeOn') && !/cameraPosition\.xz/.test(glsl), `a critter card turns toward the head${mixed ? ' (mixed)' : ''}`)
  }
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <normal_fragment_begin>\n#include <dithering_fragment>' }
  new LitterCards(8).material.onBeforeCompile(shader)
  check(shader.uniforms.uHeadEye === HEAD_EYE.uHeadEye && /uniform vec3 uHeadEye;/.test(shader.vertexShader), 'the shared card pool declares and binds the head')
}

console.log('the flame shader')
{
  const m = new Flames(1).material
  check(m.vertexShader.includes('uHeadEyeOn > 0.5 ? uHeadEye : cameraPosition') && !/vec3 to = cameraPosition/.test(m.vertexShader), 'the flame turns toward the head, not the eye being drawn')
  check(m.uniforms.uHeadEye === HEAD_EYE.uHeadEye && m.uniforms.uHeadEyeOn, 'the flame binds the shared head')
  check(/if \( v <= 0\.0 \) discard;/.test(m.fragmentShader), 'an emptied fragment is discarded, not blended as black')
  check(/precision mediump float;/.test(m.fragmentShader) && /uniform highp float uTime;/.test(m.fragmentShader) && /highp float t = uTime \* uSpeed;/.test(m.fragmentShader) && /highp vec2 c1/.test(m.fragmentShader) && /highp vec2 c2/.test(m.fragmentShader), 'the mask is mediump; the clock and the fetch coordinates are highp')
}

console.log('the campfire and torch flame')
{
  const f = new Flames(4, CAMPFIRE)
  const m = f.material
  check(/atan\( -toHead\.y, flat_ \) \* uTilt/.test(m.vertexShader) && m.uniforms.uTilt.value === 0.5 && TORCH.tilt === 0.5, 'a billboard pitches toward an eye above by half its elevation')
  check(f.noise === new Flames(1, TORCH).noise, 'every flame shares one noise tile')
  f.place(2, 1, 2, 3, { height: 0.3, radius: 0.1, phase: 1.5, group: 2 })
  f.place(1, 1, 2, 3, { height: 0.3, radius: 0.1 }); f.place(0, 4, 2, 3, { height: 0.3, radius: 0.1 })
  check(f.flame.getX(2) === 1.5 && f.flame.getX(1) !== f.flame.getX(0), 'a given phase is kept; unphased flames apart differ')
  f.update(1, [1, 1, 1])
  check(f.count === 3 && f.mesh.count === 3 && f.mesh.visible && f.triangles() === 18, 'the flames draw up to the highest placed', String(f.mesh.count))
  f.count = 0
  f.update(1, [1, 1, 1])
  check(f.mesh.count === 0 && !f.mesh.visible, 'a count of 0 draws nothing')
  f.count = 3
  Flames.shown = false
  f.update(1, [1, 1, 1])
  check(f.mesh.count === 0 && !f.mesh.visible, 'the fire row off draws no flame')
  Flames.shown = true
  check(Math.abs(TORCH.radius / TORCH.height - FLAME_ASPECT) < 0.01 && new Flames(1, TORCH).material.uniforms.uWidth.value < 0.85 * m.uniforms.uWidth.value, 'the torch is the campfire flame at the torch\'s height, narrower')
  check(f.mesh.renderOrder > 0 && !m.depthWrite, 'a flame draws after the water, which writes depth', String(f.mesh.renderOrder))
}

if (failures) { console.log(`\n${failures} FAILED`); process.exit(1) }
console.log('\nall ok')
