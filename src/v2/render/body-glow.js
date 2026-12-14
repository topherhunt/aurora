// The glow of a creature fed stones from a hand (lithians.js, bone-drakes.js): its body lit in the colour of the last stone, the brighter the more it has eaten.

import THREE from '../../three-instance.js'
import { LOOKS } from '../items.js'
import { GEMS, ORES } from '../caves/veins.js'

// What it eats, and the kind index an anchor carries.
export const STONES = [...GEMS, ...ORES]
// The first stone lights it `first`, each after it `more` brighter, up to `most` stones; it breathes by `breath` of that over `breathS`, and eases to a new glow over `easeS`.
export const GLOW = { first: 0.3, more: 0.15, most: 7, breath: 0.15, breathS: 4, easeS: 3 }

const _c = new THREE.Color()

/** The glow of `count` stones eaten, the last of STONES index `kind`, into `out`: that stone's light colour (items.js LOOKS) at its strongest channel 1, times its brightness. */
export function glowOf(kind, count, out) {
  if (count === 0) return out.setRGB(0, 0, 0)
  const look = LOOKS[STONES[kind]]
  if (!look) throw new Error(`glowOf: no stone ${kind}`)
  const c = look.ramp[1], n = Math.min(count, GLOW.most)
  return out.setRGB(c[0], c[1], c[2]).multiplyScalar((GLOW.first + GLOW.more * (n - 1)) / Math.max(c[0], c[1], c[2]))
}

/** `glow` (an [r, g, b] array) eased `dt` seconds toward `kind`/`count`'s glow. */
export function easeGlow(glow, kind, count, dt) {
  glowOf(kind, count, _c)
  const k = Math.min(1, dt / GLOW.easeS)
  glow[0] += (_c.r - glow[0]) * k
  glow[1] += (_c.g - glow[1]) * k
  glow[2] += (_c.b - glow[2]) * k
}

/** The breath on a glow at `now`, its phase from `seed`. */
export const breath = (now, seed) => 1 + GLOW.breath * Math.sin(((now / GLOW.breathS) + (seed % 97) / 97) * 2 * Math.PI)

/** `n` bodies' slots: `at` each drawn body's world position (1e9 for none; a layer's own uniform of them, if it has one), `glow` its glow. */
export function glowSlots(n, at = { value: Array.from({ length: n }, () => new THREE.Vector3().setScalar(1e9)) }) {
  if (at.value.length !== n) throw new Error(`glowSlots: ${at.value.length} positions for ${n} slots`)
  return { n, at, glow: { value: Array.from({ length: n }, () => new THREE.Vector3()) } }
}

/**
 * Lights `m` (a settled material, so its baked twins too) with each body's glow, matched in the vertex stage to the slot nearest its instance:
 * a baked batch has no per-body uniform, and its instance colour already carries the body's tint. The glow follows the map's brightness, so the bones glow over their dark.
 */
export function bodyGlow(m, slots) {
  const prev = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r)
    sh.uniforms.uGlowAt = slots.at
    sh.uniforms.uGlow = slots.glow
    const has = (src, at) => { if (!src.includes(at)) throw new Error(`bodyGlow: the shader has no ${at}`); return src }
    sh.vertexShader = has(sh.vertexShader, '#include <project_vertex>').replace('#include <common>', `#include <common>\nuniform vec3 uGlowAt[${slots.n}];\nuniform vec3 uGlow[${slots.n}];\nvarying vec3 vGlow;`).replace('#include <project_vertex>', `#include <project_vertex>
{
  mat4 gm = modelMatrix;
#ifdef USE_INSTANCING
  gm = gm * instanceMatrix;
#endif
  float best = 1e20;
  vGlow = vec3(0.0);
  for (int i = 0; i < ${slots.n}; i++) {
    vec3 d = uGlowAt[i] - gm[3].xyz;
    if (dot(d, d) < best) { best = dot(d, d); vGlow = uGlow[i]; }
  }
}`)
    sh.fragmentShader = has(sh.fragmentShader, '#include <emissivemap_fragment>').replace('#include <common>', '#include <common>\nvarying vec3 vGlow;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#ifdef USE_MAP
totalEmissiveRadiance += vGlow * (0.4 + 0.6 * dot(sampledDiffuseColor.rgb, vec3(0.3333)));
#else
totalEmissiveRadiance += vGlow;
#endif`)
  }
}
