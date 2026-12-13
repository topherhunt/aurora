import THREE from '../../three-instance.js'
import { HEAD_EYE_DECL, HEAD_EYE_GLSL, bindHeadEye } from '../../head-eye.js'
import { buildNoiseTexture } from './fire.js'

// ---------------------------------------------------------------------------
// SCROLL FLAMES, a candidate for TriFlames on the /test-fire-looks bench: one alpha-blended card per flame, a still teardrop mask eroded from inside by noise scrolling up through it, coloured by a two-stop lerp (edge red to hot yellow) on the same eroded value. The outline never moves; the motion is the noise flowing through it. The technique is the N64 Zeldas' torch (design/37-fire.md §Scroll card).
//
// Turns like TriFlames: about Y toward the head (HEAD_EYE_GLSL, so both eyes see one card) and pitched toward an eye above by `tilt` of its elevation, about the flame's foot. Same `place` / `update` API, same per-instance phase and flicker group.
//
// The blend is not sorted inside the draw, so two flames of one mesh that overlap on screen can draw in the wrong order; it shows only where cards cross, and a flame's own card never does.
// ---------------------------------------------------------------------------

export const SCROLL_FIRE = {
  // How far a flame pitches toward an eye above it, as a fraction of the eye's elevation.
  tilt: 0.5,
  // The mask's half-width at its widest, as a fraction of the card's half-width.
  width: 0.85,
  // Flame heights a second the noise rises; noise tiles per flame height and per card width (stretch below grain makes upright streaks).
  speed: 1.5,
  stretch: 0.8,
  grain: 1.4,
  // How much the noise eats the mask, at the tip (the foot takes a third of it); the alpha ramp's width; where on the eroded value the colour reaches `hotColor`.
  erode: 1.5,
  soft: 0.12,
  core: 0.55,
  gain: 1,
  // Linear RGB: the eroded value's high end and its low end (the N64 torch's 255,200,0 and 255,0,0 in sRGB).
  hotColor: [1, 0.578, 0],
  edgeColor: [1, 0, 0],
}

const KNOBS = { tilt: 'uTilt', width: 'uWidth', speed: 'uSpeed', stretch: 'uStretch', grain: 'uGrain', erode: 'uErode', soft: 'uSoft', core: 'uCore', gain: 'uGain' }
const COLORS = { hotColor: 'uHot', edgeColor: 'uEdge' }

const VERT = /* glsl */ `
  // Per instance: flicker phase, flicker group.
  attribute vec2 aFlame;
  uniform vec3 uGlow;
  uniform float uTilt;
  ${HEAD_EYE_DECL}
  varying vec2 vP;
  varying highp float vPhase;
  varying float vGlow;
  void main() {
    vec3 origin = instanceMatrix[3].xyz;
    float sx = length( instanceMatrix[0].xyz );
    float sy = length( instanceMatrix[1].xyz );
    vec3 toHead = ${HEAD_EYE_GLSL} - origin;
    float flat_ = length( toHead.xz );
    vec3 fwd = flat_ > 1e-5 ? vec3( toHead.x, 0.0, toHead.z ) / flat_ : vec3( 0.0, 0.0, 1.0 );
    vec3 right = vec3( fwd.z, 0.0, -fwd.x );
    // Negative with the eye above: the top leans away from her, so the face tips up toward her.
    float pitch = atan( -toHead.y, flat_ ) * uTilt;
    vec3 U = vec3( 0.0, cos( pitch ), 0.0 ) + fwd * sin( pitch );
    vec3 p = origin + right * ( position.x * sx ) + U * ( position.y * sy );
    float g = aFlame.y;
    vGlow = dot( uGlow, vec3( g < 0.5, abs( g - 1.0 ) < 0.5, g > 1.5 ) );
    vPhase = aFlame.x;
    vP = position.xy;
    gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
  }
`

// HIGHP clock and fetch coordinate: the scroll runs on a clock that is hours old, and a half-float coordinate would step it.
const FRAG = /* glsl */ `
  precision mediump float;
  uniform sampler2D uNoise;
  uniform highp float uTime;
  uniform float uWidth, uSpeed, uStretch, uGrain, uErode, uSoft, uCore, uGain;
  uniform vec3 uHot, uEdge;
  varying vec2 vP;
  varying highp float vPhase;
  varying float vGlow;
  void main() {
    float y = clamp( vP.y, 0.0, 1.0 );
    // The still teardrop: zero at the foot, widest a third of the way up, a point at the top.
    float hw = uWidth * pow( sin( 3.14159265 * pow( y, 0.6 ) ), 0.8 );
    float x = abs( vP.x ) / max( hw, 1e-3 );
    float m = max( 1.0 - x * x, 0.0 ) * smoothstep( 0.0, 0.08, y );
    highp vec2 c = vec2( vP.x * 0.5 * uGrain + vPhase * 0.37, ( y - uTime * uSpeed ) * uStretch + vPhase * 0.71 );
    // The fbm tile bunches about 0.5; stretched to 0..1 it cuts tongues instead of shading a blob.
    float n = smoothstep( 0.2, 0.8, texture2D( uNoise, c ).r );
    float v = m - uErode * ( 1.0 - n ) * ( 0.33 + 0.67 * y );
    float a = smoothstep( 0.0, uSoft, v );
    vec3 col = mix( uEdge, uHot, smoothstep( 0.0, uCore, v ) );
    gl_FragColor = vec4( col * ( uGain * vGlow ), a );
    #include <colorspace_fragment>
  }
`

const footPhase = (x, z) => ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 + 1) % 1 * 2 * Math.PI

export class ScrollFlames {
  static shown = true

  /**
   * @param capacity  the most flames
   * @param params    a SCROLL_FIRE-shaped object
   */
  constructor(capacity, params = SCROLL_FIRE) {
    if (!(capacity >= 1)) throw new Error('ScrollFlames: capacity must be at least 1')
    this.capacity = capacity
    this.count = 0
    this.noise = buildNoiseTexture()
    this.shared = { uTime: { value: 0 }, uGlow: { value: new THREE.Vector3(1, 1, 1) }, uNoise: { value: this.noise } }
    for (const u of Object.values(COLORS)) this.shared[u] = { value: new THREE.Color() }
    for (const u of Object.values(KNOBS)) this.shared[u] = { value: 1 }
    bindHeadEye(this.shared)
    this.set(params)

    const geometry = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0)
    geometry.setAttribute('aFlame', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2))
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: this.shared,
      side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false,
    })
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity)
    this.mesh.name = 'scroll-flames'
    this.mesh.count = 0
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this._m = new THREE.Matrix4()
  }

  /** Push a SCROLL_FIRE-shaped object into the uniforms. */
  set(params) {
    for (const [k, u] of Object.entries(KNOBS)) {
      if (!Number.isFinite(params[k])) throw new Error(`ScrollFlames: ${k} is ${params[k]}`)
      this.shared[u].value = params[k]
    }
    for (const [k, u] of Object.entries(COLORS)) this.shared[u].value.setRGB(...params[k])
    this.params = params
  }

  /** Place flame `i`: its foot, its height and foot half-width in metres, its phase and flicker group. With no phase it is hashed from the foot, so a moving flame must be given one or its noise slides as it moves. */
  place(i, x, y, z, { height, radius, phase = footPhase(x, z), group = 0 }) {
    if (i >= this.capacity) throw new Error(`ScrollFlames: ${i} is past the capacity of ${this.capacity}`)
    if (i >= this.count) this.count = i + 1
    this.mesh.setMatrixAt(i, this._m.makeScale(radius, height, radius).setPosition(x, y, z))
    this.mesh.instanceMatrix.needsUpdate = true
    const flame = this.mesh.geometry.getAttribute('aFlame')
    flame.setXY(i, phase, group)
    flame.needsUpdate = true
  }

  /** Once a frame: the clock in seconds and each group's glow. */
  update(t, glow) {
    this.shared.uTime.value = t
    this.shared.uGlow.value.set(glow[0], glow[1], glow[2])
    this.mesh.count = ScrollFlames.shown ? this.count : 0
    this.mesh.visible = this.mesh.count > 0
  }

  triangles() {
    return this.mesh.count * 2
  }

  dispose() {
    this.noise.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }
}
