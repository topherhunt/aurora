import THREE from '../../three-instance.js'
import { HEAD_EYE_DECL, HEAD_EYE_GLSL, bindHeadEye } from '../../head-eye.js'

// ---------------------------------------------------------------------------
// ROPES: one InstancedMesh, QUADS opaque quads a rope (design/50 Rope). An instance is its two ends and a sag; the vertex shader lays a parabola between the ends and turns each station's width, about the rope's own axis, to face the head-eye point (head-eye.js: one point for both eyes, so the rope does not swim in stereo). The width is WIDTH_M metres however far the ends are pulled apart: it is an offset along a unit vector, never a scale.
//
// Lit as the world is: a stock Lambert whose normal and position are set in the vertex shader, so `lighting.patch(rope.material, { mode: 'vertex', cacheKey: 'v2-rope', torchFlat: true })` composes with it (instanceMatrix stays identity: patch reads it).
// ---------------------------------------------------------------------------

export const QUADS = 10
export const WIDTH_M = 0.022
// Metres of rope per turn of the strands, and the strands' linear base colour.
export const TWIST_M = 0.07
export const ROPE_RGB = [0.55, 0.38, 0.2]
const FLOATS = 7

/**
 * Where station `t` (0..1) of a rope lies, its unit tangent, and the unit vector its width runs along when drawn to `eye`. Twin of the vertex shader's ropeStation; the check evaluates it.
 * @param a,b ends as [x, y, z]; sag is the middle's drop in metres.
 */
export function ropeStation(a, b, sag, t, eye) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const p = [a[0] + d[0] * t, a[1] + d[1] * t - sag * 4 * t * (1 - t), a[2] + d[2] * t]
  const tg = [d[0], d[1] - 4 * sag * (1 - 2 * t), d[2]]
  const tl = Math.hypot(...tg)
  tg[0] /= tl; tg[1] /= tl; tg[2] /= tl
  const e = [eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]]
  let w = [tg[1] * e[2] - tg[2] * e[1], tg[2] * e[0] - tg[0] * e[2], tg[0] * e[1] - tg[1] * e[0]]
  const wl = Math.hypot(...w)
  if (wl < 1e-6) w = Math.abs(tg[1]) < 0.9 ? [-tg[2], 0, tg[0]] : [0, tg[2], -tg[1]]
  const l = Math.hypot(...w)
  return { p, tangent: tg, width: [w[0] / l, w[1] / l, w[2] / l] }
}

// A backtick in a GLSL comment would end this string.
export const ROPE_GLSL = /* glsl */ `
  vec3 ropePoint( vec3 a, vec3 b, float sag, float t, out vec3 tg ) {
    vec3 d = b - a;
    tg = normalize( d + vec3( 0.0, -4.0 * sag * ( 1.0 - 2.0 * t ), 0.0 ) );
    return a + d * t - vec3( 0.0, sag * 4.0 * t * ( 1.0 - t ), 0.0 );
  }
  vec3 ropeWidth( vec3 tg, vec3 toEye ) {
    vec3 w = cross( tg, toEye );
    float l = length( w );
    if ( l < 1e-6 ) w = abs( tg.y ) < 0.9 ? vec3( -tg.z, 0.0, tg.x ) : vec3( 0.0, tg.z, -tg.y );
    return normalize( w );
  }
`

const BEGIN_NORMAL = /* glsl */ `
  vec3 ropeTg;
  vec3 ropeP = ropePoint( aEndA, aEndB, aSag, position.y, ropeTg );
  vec3 ropeToEye = ${HEAD_EYE_GLSL} - ropeP;
  vec3 ropeW = ropeWidth( ropeTg, ropeToEye );
  vec3 ropeFace = cross( ropeW, ropeTg );
  vec3 objectNormal = normalize( ropeFace * sqrt( max( 0.0, 1.0 - position.x * position.x ) ) + ropeW * position.x );
  float ropeLen = length( aEndB - aEndA );
  vRope = vec2( position.x, position.y * ( ropeLen + 2.6667 * aSag * aSag / max( ropeLen, 0.05 ) ) );
`

const BEGIN_VERTEX = /* glsl */ `
  vec3 transformed = ropeP + ropeW * ( position.x * uRopeWidth * 0.5 );
`

const FRAG_COMMON = /* glsl */ `
  uniform float uTwistM;
  uniform vec3 uRopeColor;
  varying vec2 vRope;
`

// Two strands wound round each other: a diagonal ridge pattern whose phase runs with arc length and across the width, darker toward the edges where the round rope turns away.
const MAP_FRAGMENT = /* glsl */ `
  #include <map_fragment>
  float ropePh = vRope.y / uTwistM + vRope.x * 0.75;
  float ropeRidge = abs( fract( ropePh ) - 0.5 ) * 2.0;
  float ropeShade = ( 0.3 + 0.7 * smoothstep( 0.1, 0.7, ropeRidge ) ) * ( 0.55 + 0.45 * sqrt( max( 0.0, 1.0 - vRope.x * vRope.x ) ) );
  diffuseColor.rgb *= uRopeColor * ropeShade;
`

export class Ropes {
  constructor(cap) {
    if (!(cap > 0)) throw new Error(`Ropes needs a capacity, got ${cap}`)
    this.cap = cap
    const stations = QUADS + 1
    const pos = new Float32Array(stations * 2 * 3)
    for (let i = 0; i < stations; i++) {
      pos.set([-1, i / QUADS, 0, 1, i / QUADS, 0], i * 6)
    }
    const index = []
    for (let i = 0; i < QUADS; i++) {
      const a0 = i * 2, b0 = a0 + 1, a1 = a0 + 2, b1 = a0 + 3
      index.push(a0, b0, a1, b0, b1, a1)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    // The shader sets every normal; this only satisfies the program's attribute.
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(stations * 6), 3))
    geo.setIndex(index)
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * FLOATS), FLOATS, 1)
    this.data.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aEndA', new THREE.InterleavedBufferAttribute(this.data, 3, 0))
    geo.setAttribute('aEndB', new THREE.InterleavedBufferAttribute(this.data, 3, 3))
    geo.setAttribute('aSag', new THREE.InterleavedBufferAttribute(this.data, 1, 6))
    this.uniforms = {
      uRopeWidth: { value: WIDTH_M },
      uTwistM: { value: TWIST_M },
      uRopeColor: { value: new THREE.Vector3(...ROPE_RGB) },
    }
    this.material = this._material()
    this.mesh = new THREE.InstancedMesh(geo, this.material, cap)
    this.mesh.name = 'v2-ropes'
    const id = new THREE.Matrix4()
    for (let i = 0; i < cap; i++) this.mesh.setMatrixAt(i, id)
    this.mesh.count = 0
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.n = 0
    this.open = false
  }

  _material() {
    const material = new THREE.MeshLambertMaterial({ color: 0xffffff })
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms)
      bindHeadEye(shader.uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${HEAD_EYE_DECL}\nuniform float uRopeWidth;\nattribute vec3 aEndA, aEndB;\nattribute float aSag;\nvarying vec2 vRope;\n${ROPE_GLSL}`)
        .replace('#include <beginnormal_vertex>', BEGIN_NORMAL)
        .replace('#include <begin_vertex>', BEGIN_VERTEX)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_COMMON}`)
        .replace('#include <map_fragment>', MAP_FRAGMENT)
    }
    material.customProgramCacheKey = () => 'v2-rope'
    return material
  }

  begin() {
    this.n = 0
    this.open = true
  }

  /** One rope from (ax, ay, az) to (bx, by, bz), its middle hanging `sag` metres below the straight line. */
  add(ax, ay, az, bx, by, bz, sag) {
    if (!this.open) throw new Error('Ropes.add outside begin/end')
    if (this.n >= this.cap) throw new Error(`Ropes over capacity ${this.cap}`)
    for (const v of [ax, ay, az, bx, by, bz, sag]) if (!Number.isFinite(v)) throw new Error('Ropes.add needs finite numbers')
    this.data.array.set([ax, ay, az, bx, by, bz, sag], this.n++ * FLOATS)
  }

  end() {
    this.open = false
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    this.data.needsUpdate = true
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.mesh.dispose()
  }
}
