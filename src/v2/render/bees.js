import THREE from '../../three-instance.js'
import { BEE_FLOATS, beesInto, countOf } from '../bees.js'

// ---------------------------------------------------------------------------
// BEES (design/50): one InstancedMesh of tiny sprite cards, each a striped body with two blurred wings drawn procedurally, no texture. Opaque and alpha-tested: the wings' blur is a screen-space dither (a blended card would need a sort), so it costs no more than a rock. bees.js writes the instance records in the order the shader reads them; the card turns along the bee's velocity as the eye sees it.
// ---------------------------------------------------------------------------

// The card's half-length in metres: a bee drawn about 3.5 cm long, so it is a few pixels at 3 m on a Quest 2 and still reads as a bee at 1 m.
export const HALF_M = 0.034

// A backtick in a GLSL comment would end this string.
const VERT = /* glsl */ `
  attribute vec3 aPos, aVel;
  attribute vec2 aMisc;
  uniform float uTime, uHalf;
  varying vec2 vP;
  varying float vSeed;
  void main() {
    vec4 mv = modelViewMatrix * vec4( aPos, 1.0 );
    vec2 v = ( viewMatrix * vec4( aVel, 0.0 ) ).xy;
    float ang = dot( v, v ) > 0.01 ? atan( v.y, v.x ) : aMisc.x * 6.2832;
    ang += 0.35 * sin( uTime * 7.0 + aMisc.x * 40.0 );
    float c = cos( ang ), s = sin( ang );
    vec2 q = vec2( c * position.x - s * position.y, s * position.x + c * position.y );
    mv.xy += q * ( uHalf * aMisc.y );
    vP = position.xy;
    vSeed = aMisc.x;
    gl_Position = projectionMatrix * mv;
  }
`

// Card space: the bee flies toward +x. Head, a furred thorax, a striped abdomen; the wings are two soft ovals either side of the thorax whose reach beats with the clock.
const FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uLight;
  varying vec2 vP;
  varying float vSeed;
  void main() {
    vec2 p = vP;
    float abd = length( ( p - vec2( -0.33, 0.0 ) ) / vec2( 0.5, 0.3 ) );
    float tho = length( ( p - vec2( 0.2, 0.0 ) ) / vec2( 0.26, 0.27 ) );
    float head = length( ( p - vec2( 0.55, 0.0 ) ) / vec2( 0.17, 0.17 ) );
    float flap = 0.75 + 0.25 * sin( uTime * 90.0 + vSeed * 60.0 );
    vec2 w = vec2( p.x - 0.12, abs( p.y ) - 0.36 * flap );
    float wing = length( w / vec2( 0.38, 0.5 * flap ) );
    vec3 col;
    float bodyCover = 1.0;
    if ( head < 1.0 ) col = vec3( 0.02, 0.015, 0.01 );
    else if ( tho < 1.0 ) col = vec3( 0.34, 0.17, 0.02 );
    else if ( abd < 1.0 ) col = sin( p.x * 16.0 + 1.0 ) > -0.15 ? vec3( 0.75, 0.42, 0.02 ) : vec3( 0.015, 0.012, 0.01 );
    else bodyCover = 0.0;
    if ( bodyCover < 0.5 ) {
      // Blurred wings: a soft oval kept by a 4x4 ordered dither.
      float a = 0.55 * ( 1.0 - smoothstep( 0.2, 1.0, wing ) );
      vec2 f = mod( gl_FragCoord.xy, 4.0 );
      float bayer = mod( floor( f.x ) * 5.0 + floor( f.y ) * 11.0 + floor( f.x ) * floor( f.y ) * 3.0, 16.0 ) / 16.0 + 0.03;
      if ( a < bayer ) discard;
      col = vec3( 0.75, 0.8, 0.85 );
    }
    gl_FragColor = vec4( col * uLight, 1.0 );
    #include <colorspace_fragment>
  }
`

export class Bees {
  constructor(cap = 160) {
    if (!(cap > 0)) throw new Error(`Bees needs a capacity, got ${cap}`)
    this.cap = cap
    this.uniforms = {
      uTime: { value: 0 },
      uHalf: { value: HALF_M },
      // The light the bees are seen in (linear RGB), set per frame from the sky.
      uLight: { value: new THREE.Vector3(1, 1, 1) },
    }
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide, fog: false })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    geo.setIndex([0, 1, 2, 0, 2, 3])
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * BEE_FLOATS), BEE_FLOATS, 1)
    this.data.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aPos', new THREE.InterleavedBufferAttribute(this.data, 3, 0))
    geo.setAttribute('aVel', new THREE.InterleavedBufferAttribute(this.data, 3, 3))
    geo.setAttribute('aMisc', new THREE.InterleavedBufferAttribute(this.data, 2, 6))
    this.mesh = new THREE.InstancedMesh(geo, this.material, cap)
    this.mesh.name = 'v2-bees'
    this.mesh.count = 0
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.n = 0
    this.open = false
    this.now = 0
  }

  /** @param now the room's seconds (WorldClock.seconds). */
  begin(now) {
    this.n = 0
    this.now = now
    this.open = true
  }

  /** The swarm of `hive` under `entry`; `target` is the head it is on, when it is on one. */
  add(hive, entry, target) {
    if (!this.open) throw new Error('Bees.add outside begin/end')
    if (this.n + countOf(entry, this.now) > this.cap) throw new Error(`Bees over capacity ${this.cap}`)
    this.n += beesInto(hive, entry, this.now, target, this.data.array, this.n * BEE_FLOATS)
  }

  end() {
    this.open = false
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    this.uniforms.uTime.value = this.now % 1000
    this.data.needsUpdate = true
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.mesh.dispose()
  }
}
