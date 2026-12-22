import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { HEAD_EYE_DECL, HEAD_EYE_GLSL, bindHeadEye } from '../../head-eye.js'

// ---------------------------------------------------------------------------
// FLAMES, the campfire and torch flame (design/37-fire.md): one additive ShaderMaterial on one InstancedMesh of cards, each a teardrop mask whose OUTLINE is displaced by noise scrolling upward, so the silhouette breaks into tongues that tear off at the tip.
//
// THE COST MODEL. The card hugs the flame -- an octagon, not a quad -- because on the Quest's tile-based GPU the price is per COVERED fragment; that is what buys the fragment its two noise fetches and four-stop ramp.
//
// WHY ADDITIVE. A blend cannot be sorted inside an instanced draw; additive blending is commutative, so it needs no sort, the same argument the aurora and the stars make. Depth is tested and never written. Additive over a bright sky vanishes (design/10-weather.md), which for a flame is what a daytime flame does.
//
// NOISE FROM A TEXTURE, NOT A HASH. Adreno fetches a texel more cheaply than it evaluates gradient noise, so the two octaves are two fetches of one tileable 64 px tile carrying two independent fbm fields in R and G (buildNoiseTexture).
//
// A billboard (sheets 1) turns about Y toward the head (head-eye.js), so both eyes of a stereo pair see one card, and pitches about its foot toward an eye above by `tilt` of its elevation, as TriFlames does. Sheets 2 or 3 are fixed upright cards at k * pi / sheets about the instance's yaw.
// ---------------------------------------------------------------------------

// Every knob the shader takes, with the lamp-scale defaults (locked on /test-fire, 2026-09-21). The bench's sliders edit a copy of this and hand it back through `Flames.set`.
export const FIRE = {
  // Metres: the still mask's height and the card's half-width. The mask's widest point is `width` times the half-width, and the card runs OVERHANG past the mask's top so a tongue the noise lifts dies out inside it.
  height: 0.32,
  radius: 0.1,
  // The mask's half-width at its widest, as a fraction of the card's; the rest is room for the displaced outline.
  width: 0.9,
  // The noise scroll rate, cycles per second, and its vertical frequency, cycles per flame height.
  speed: 2.95,
  stretch: 1.95,
  // How far the noise displaces the outline at the tip, in card half-widths; the base moves a sixth as much.
  turb: 0.59,
  // How hard the noise cuts INTO the mask near the tip, tearing tongues off it.
  cut: 0.0,
  // How far the whole flame leans, at the tip, in card half-widths.
  sway: 0.0,
  // The ramp's stops on the mask value (0 the outline, 1 the axis): the edge band's width and where the core goes white.
  edge: 0.25,
  core: 0.88,
  // Brightness. Linear, before the flicker.
  gain: 2.35,
  // Cards per flame: 1 is a billboard, 2 or 3 are fixed sheets.
  sheets: 1,
  // How far a billboard pitches toward an eye above it, as a fraction of the eye's elevation.
  tilt: 0.5,
  // Linear RGB, outline to axis: the translucent red rim, the orange tongue, the hot yellow body, the near-white core.
  edgeColor: [0.4, 0.02, 0.0],
  tipColor: [0.9, 0.18, 0.02],
  hotColor: [1.0, 0.45, 0.08],
  coreColor: [1.0, 0.85, 0.45],
}

// The campfire and torch look (locked on /test-fire-looks, 2026-12-14): a narrow mask on a tall card, slow noise stretched upright, tongues cut hard off the tip and a little lean. TORCH is the same flame at the torch's height, a fifth narrower.
export const CAMPFIRE = { ...FIRE, height: 0.83, radius: 0.66, width: 0.46, speed: 2.4, stretch: 0.53, turb: 0.73, cut: 1.0, sway: 0.1, edge: 0.5, core: 0.71, gain: 1.4, sheets: 1 }
export const TORCH = { ...CAMPFIRE, height: 0.24, radius: 0.19, width: 0.37 }
// Half-width over height: a flame placed at another height keeps the look's proportions.
export const FLAME_ASPECT = CAMPFIRE.radius / CAMPFIRE.height

// The three flicker groups: each a slow and a fast sine about a mean, on the seconds clock. lamps.js flickers the lamp map's channels by the same numbers, so a flame and its pool of light breathe together.
export const FLICKER = { mean: 0.84, slow: 0.16, slowHz: 5.65, fast: 0.09, fastHz: 24.7 }

export const flicker = (t, phase) => FLICKER.mean + FLICKER.slow * Math.sin(t * FLICKER.slowHz + phase) + FLICKER.fast * Math.sin(t * FLICKER.fastHz + phase * 2.3)

// Every flame draw, Flames and TriFlames alike, from its construction to its dispose: what flamesNear asks.
export const FLAME_DRAWS = new Set()
const _inst = new THREE.Matrix4()

/** Whether `o` is in a scene with it and every parent visible: a lamp's flames, hidden by day, and a room's, out of the scene, burn nothing. */
const shown = (o) => {
  for (let p = o; p !== null; p = p.parent) {
    if (!p.visible) return false
    if (p.isScene) return true
  }
  return false
}

/** Into `out`, as { x, y, z, radius, height, draw } in world metres, every placed flame of a shown draw whose column (its half-width round its axis, foot to tip) comes within `pad` of the upright segment at (x, z) from y0 to y1. Reads the world matrices the last render left. */
export function flamesNear(x, z, y0, y1, pad, out) {
  out.length = 0
  for (const draw of FLAME_DRAWS) {
    if (draw.count === 0 || !shown(draw.group)) continue
    for (let i = 0; i < draw.count; i++) {
      draw.mesh.getMatrixAt(i, _inst)
      const e = _inst.premultiply(draw.mesh.matrixWorld).elements
      const radius = Math.hypot(e[0], e[1], e[2]), height = Math.hypot(e[4], e[5], e[6])
      if (Math.hypot(e[12] - x, e[14] - z) > radius + pad || e[13] - pad > y1 || e[13] + height + pad < y0) continue
      out.push({ x: e[12], y: e[13], z: e[14], radius, height, draw })
    }
  }
  return out
}

// Tileable value noise on a g x g lattice, the same wrap preview-stage.js uses for its ground.
function lattice(rand, g) {
  const v = new Float32Array(g * g)
  for (let i = 0; i < v.length; i++) v[i] = rand()
  const smooth = (t) => t * t * (3 - 2 * t)
  return (x, y) => {
    const fx = x * g, fy = y * g
    const ix = Math.floor(fx), iy = Math.floor(fy)
    const x0 = ((ix % g) + g) % g, y0 = ((iy % g) + g) % g
    const x1 = (x0 + 1) % g, y1 = (y0 + 1) % g
    const tx = smooth(fx - ix), ty = smooth(fy - iy)
    const a = v[y0 * g + x0], b = v[y0 * g + x1], c = v[y1 * g + x0], d = v[y1 * g + x1]
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty
  }
}

/** Two independent three-octave fbm fields in R and G of one tileable tile, each normalised to fill 0..1. */
export function buildNoiseTexture(size = 64, seed = 3) {
  const rand = mulberry32(seed)
  const fields = [0, 1].map(() => [lattice(rand, 4), lattice(rand, 8), lattice(rand, 16)])
  const data = new Uint8Array(size * size * 4)
  for (let c = 0; c < 2; c++) {
    const [l0, l1, l2] = fields[c]
    const vals = new Float32Array(size * size)
    let lo = Infinity, hi = -Infinity
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size
        const n = l0(u, v) * 0.5 + l1(u, v) * 0.3 + l2(u, v) * 0.2
        vals[y * size + x] = n
        if (n < lo) lo = n
        if (n > hi) hi = n
      }
    }
    for (let i = 0; i < vals.length; i++) data[i * 4 + c] = Math.round(((vals[i] - lo) / (hi - lo)) * 255)
  }
  for (let i = 0; i < size * size; i++) data[i * 4 + 3] = 255
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

// How far past the still mask's top (y = 1) the card runs, in mask heights: the room a tongue the noise lifts has to die out before the card's edge would cut it.
export const OVERHANG = 0.35

// The card: an octagon in x -1..1, y 0..1 + OVERHANG that trims the corners a teardrop never reaches, one fan of six triangles. `aSheet` is the card's index within its flame.
export const CARD_OUTLINE = [[-0.5, 0], [0.5, 0], [1, 0.2], [1, 0.8], [0.6, 1 + OVERHANG], [-0.6, 1 + OVERHANG], [-1, 0.8], [-1, 0.2]]
function buildCard(sheets) {
  const outline = CARD_OUTLINE
  const pos = [], sheet = [], idx = []
  for (let s = 0; s < sheets; s++) {
    const base = s * outline.length
    for (const [x, y] of outline) { pos.push(x, y, 0); sheet.push(s) }
    for (let k = 1; k < outline.length - 1; k++) idx.push(base, base + k, base + k + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aSheet', new THREE.Float32BufferAttribute(sheet, 1))
  g.setIndex(idx)
  return g
}

// POOLED is FlamePool's build of the pair: each instance brings its own glow and mask width.
const VERT = /* glsl */ `
  #ifdef POOLED
    attribute vec2 aGlowWidth;
    varying float vWidth;
  #endif
  attribute float aSheet;
  // Per instance: flicker phase, flicker group, yaw.
  attribute vec3 aFlame;
  uniform float uSheets, uTilt;
  ${HEAD_EYE_DECL}
  // Each group's flicker this frame.
  uniform vec3 uGlow;
  varying vec2 vP;
  varying float vPhase;
  varying float vGlow;

  void main() {
    vec3 origin = instanceMatrix[3].xyz;
    float sx = length( instanceMatrix[0].xyz );
    float sy = length( instanceMatrix[1].xyz );
    vec3 right;
    vec3 U = vec3( 0.0, 1.0, 0.0 );
    if ( uSheets < 1.5 ) {
      vec3 toHead = ${HEAD_EYE_GLSL} - origin;
      float flat_ = length( toHead.xz );
      vec3 fwd = flat_ > 1e-5 ? vec3( toHead.x, 0.0, toHead.z ) / flat_ : vec3( 0.0, 0.0, 1.0 );
      right = vec3( fwd.z, 0.0, -fwd.x );
      // Negative with the eye above: the top leans away, so the face tips up toward her.
      float pitch = atan( -toHead.y, flat_ ) * uTilt;
      U = vec3( 0.0, cos( pitch ), 0.0 ) + fwd * sin( pitch );
    } else {
      float a = aFlame.z + aSheet * 3.14159265 / uSheets;
      right = vec3( cos( a ), 0.0, sin( a ) );
    }
    float g = aFlame.y;
    #ifdef POOLED
      vGlow = aGlowWidth.x;
      vWidth = aGlowWidth.y;
    #else
      vGlow = dot( uGlow, vec3( g < 0.5, abs( g - 1.0 ) < 0.5, g > 1.5 ) );
    #endif
    // The flame breathes with its glow: a fifth of its height rides the flicker.
    vec3 w = origin + right * ( position.x * sx ) + U * ( position.y * sy * ( 0.8 + 0.2 * vGlow ) );
    gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
    vP = position.xy;
    vPhase = aFlame.x + aSheet * 2.1;
  }
`

// MEDIUMP: the mask and the ramp are arithmetic on 0..1 values that an 8-bit output cannot tell from fp32, and half precision doubles the ALU rate on Adreno. The clock and the noise coordinates stay HIGHP: the scroll runs on a clock that is hours old, and a half-float fetch coordinate would step it.
const FRAG = /* glsl */ `
  precision mediump float;
  uniform sampler2D uNoise;
  uniform highp float uTime;
  uniform float uSpeed, uStretch, uTurb, uCut, uSway, uEdge, uCore, uGain;
  #ifdef POOLED
    varying float vWidth;
    #define uWidth vWidth
  #else
    uniform float uWidth;
  #endif
  uniform vec3 uEdgeColor, uTipColor, uHotColor, uCoreColor;
  varying vec2 vP;
  varying highp float vPhase;
  varying float vGlow;

  // The still flame's half-width: a teardrop, widest (uWidth) a third of the way up, a point at the top. 2.1 is the reciprocal of the curve's peak.
  float halfWidth( float y ) {
    y = clamp( y, 0.0, 1.0 );
    return uWidth * 2.1 * pow( y, 0.35 ) * pow( 1.0 - y, 0.9 );
  }

  void main() {
    highp float t = uTime * uSpeed;
    vec2 p = vP;
    float rise = clamp( p.y, 0.0, 1.0 );
    // The whole flame leans, most at the tip.
    p.x -= uSway * rise * rise * sin( t * 0.9 + vPhase );
    // Two octaves scrolling upward, the finer one faster; each fetch is two independent fields. The x frequency is what gives the two sides of the outline different noise -- lower and they wobble together as a strip.
    highp vec2 c1 = vec2( p.x * 0.6 + vPhase * 0.13, p.y * uStretch - t * 0.5 );
    highp vec2 c2 = vec2( p.x * 1.3 + 0.41 + vPhase * 0.07, p.y * uStretch * 2.3 - t * 0.9 );
    vec2 n1 = texture2D( uNoise, c1 ).rg - 0.5;
    vec2 n2 = texture2D( uNoise, c2 ).rg - 0.5;
    vec2 n = n1 + 0.5 * n2;
    // The base barely moves; the tip is where the outline goes, and it keeps growing into the overhang.
    float amp = 0.15 + 0.85 * p.y;
    vec2 q = p + n * uTurb * amp;
    // Parabolic across the width, so the bright core is half the flame rather than a line down its axis.
    float hw = halfWidth( q.y );
    float x = abs( q.x ) / max( hw, 1e-3 );
    float v = 1.0 - x * x;
    // The tongues: the same noise cutting into the mask, so a lobe near the tip separates.
    v -= ( n.x + n.y ) * uCut * rise;
    // The mask closes with the width. Past the teardrop's point the width sits on its floor, a hair along the zero set of q.x -- a wiggly thread tethered to the tip -- and the cut is signed, so where the noise runs negative it would light that hair up.
    v *= smoothstep( 0.0, 0.04, hw );
    // The foot is pinched shut whatever the noise says, and a lifted tongue fades out across the overhang, so neither edge of the card ever shows.
    v *= smoothstep( 0.0, 0.1, p.y ) * ( 1.0 - smoothstep( 1.0, ${(1 + OVERHANG).toFixed(2)}, p.y ) );
    if ( v <= 0.0 ) discard;
    // Outline to axis: rim, tongue, body, then the core only in the lower half.
    vec3 c = mix( uEdgeColor, uTipColor, smoothstep( 0.0, 0.35, v ) );
    c = mix( c, uHotColor, smoothstep( 0.3, uCore, v ) );
    c = mix( c, uCoreColor, smoothstep( uCore, 1.0, v ) * ( 1.0 - 0.8 * rise ) );
    // The upper half cools toward the tongue colour whatever the mask says.
    c = mix( c, uTipColor, 0.6 * smoothstep( 0.55, 1.0, rise ) );
    // A feathered rim, and the light thickening toward the axis.
    float a = smoothstep( 0.0, uEdge, v ) * ( 0.55 + 0.45 * v );
    gl_FragColor = vec4( c * ( a * uGain * vGlow ), 1.0 );
    #include <colorspace_fragment>
  }
`

// One noise tile for every Flames: a flame's variety comes from its phase, so a texture each would only cost uploads and binds.
let NOISE = null

const footPhase = (x, z) => ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 + 1) % 1 * 2 * Math.PI

function flameMaterial(defines = {}) {
  NOISE ||= buildNoiseTexture(64, 3)
  const material = new THREE.ShaderMaterial({
    defines,
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uNoise: { value: NOISE },
      uTime: { value: 0 },
      uSpeed: { value: 1 },
      uStretch: { value: 1 },
      uTurb: { value: 0 },
      uCut: { value: 0 },
      uSway: { value: 0 },
      uWidth: { value: 0.5 },
      uEdge: { value: 0.2 },
      uCore: { value: 0.8 },
      uGain: { value: 1 },
      uSheets: { value: 1 },
      uTilt: { value: 0 },
      uGlow: { value: new THREE.Vector3(1, 1, 1) },
      uEdgeColor: { value: new THREE.Color() },
      uTipColor: { value: new THREE.Color() },
      uHotColor: { value: new THREE.Color() },
      uCoreColor: { value: new THREE.Color() },
    },
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  bindHeadEye(material.uniforms)
  return material
}

const LOOK_KNOBS = ['speed', 'stretch', 'turb', 'cut', 'sway', 'width', 'edge', 'core', 'gain', 'tilt']
const LOOK_COLOURS = ['edgeColor', 'tipColor', 'hotColor', 'coreColor']

/** A FIRE-shaped object into flame uniforms `u`. */
function setLook(u, params) {
  for (const k of LOOK_KNOBS) {
    if (!Number.isFinite(params[k])) throw new Error(`Flames: ${k} is ${params[k]}`)
    u['u' + k[0].toUpperCase() + k.slice(1)].value = params[k]
  }
  for (const k of LOOK_COLOURS) u['u' + k[0].toUpperCase() + k.slice(1)].value.setRGB(...params[k])
}

export class Flames {
  /** The debug panel's `fire` row: false draws no flame anywhere. */
  static shown = true

  /**
   * @param capacity  the most flames the mesh holds
   * @param params    a FIRE-shaped object; the shader's knobs are read from it by `set`
   */
  constructor(capacity, params = FIRE) {
    if (!(capacity >= 1)) throw new Error('Flames: capacity must be at least 1')
    this.capacity = capacity
    // Flames placed; callers may lower it to draw fewer. `update` hands it to the mesh.
    this.count = 0
    this.material = flameMaterial()
    this.noise = NOISE
    this.sheets = 0
    this.mesh = null
    this.flame = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    this.flame.setUsage(THREE.DynamicDrawUsage)
    this.group = new THREE.Group()
    this._m = new THREE.Matrix4()
    this._p = new THREE.Vector3()
    this._q = new THREE.Quaternion()
    this._s = new THREE.Vector3()
    this.set(params)
    FLAME_DRAWS.add(this)
  }

  /** Push a FIRE-shaped object into the uniforms; rebuilds the card when `sheets` changes. */
  set(params) {
    const u = this.material.uniforms
    setLook(u, params)
    this.look = params
    const sheets = Math.max(1, Math.round(params.sheets))
    if (sheets !== this.sheets) {
      this.sheets = sheets
      u.uSheets.value = sheets
      if (this.mesh) {
        this.group.remove(this.mesh)
        this.mesh.geometry.dispose()
      }
      const geo = buildCard(sheets)
      geo.setAttribute('aFlame', this.flame)
      const old = this.mesh
      this.mesh = new THREE.InstancedMesh(geo, this.material, this.capacity)
      if (old) this.mesh.instanceMatrix.copyArray(old.instanceMatrix.array)
      this.mesh.count = 0
      this.mesh.visible = false
      this.mesh.frustumCulled = false
      // After the water, as the flares (flares.js): it writes depth, and at the same order a lake behind a flame is blended over it.
      this.mesh.renderOrder = 5
      this.group.add(this.mesh)
    }
  }

  /** Place flame `i`: its foot, its height and half-width in metres, its flicker phase and group, and its yaw (sheets only). With no phase it is hashed from the foot, so a moving flame must be given one or its noise races as it moves. */
  place(i, x, y, z, { height, radius, phase = footPhase(x, z), group = 0, yaw = 0 }) {
    if (i >= this.capacity) throw new Error(`Flames: ${i} is past the capacity of ${this.capacity}`)
    this.mesh.setMatrixAt(i, this._m.compose(this._p.set(x, y, z), this._q.identity(), this._s.set(radius, height, radius)))
    this.flame.setXYZ(i, phase, group, yaw)
    this.mesh.instanceMatrix.needsUpdate = true
    this.flame.needsUpdate = true
    if (i >= this.count) this.count = i + 1
  }

  /** Once a frame: the clock in seconds and each group's glow, 0 (out) to about 1. */
  update(t, glow) {
    this.material.uniforms.uTime.value = t
    this.material.uniforms.uGlow.value.set(glow[0], glow[1], glow[2])
    this.mesh.count = Flames.shown ? this.count : 0
    this.mesh.visible = this.mesh.count > 0
  }

  /** Triangles the flames draw this frame. */
  triangles() {
    return this.mesh.count * 6 * this.sheets
  }

  dispose() {
    FLAME_DRAWS.delete(this)
    this.group.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.mesh.dispose()
    this.material.dispose()
  }
}

// What every flame in the world shares; TORCH and CAMPFIRE differ only in size and width, which an instance carries.
const POOL_LOOK = CAMPFIRE
const POOL_LAYERS = new THREE.Layers()
POOL_LAYERS.disableAll()

/** Every shown Flames of `scene` drawn as one InstancedMesh. Owners place and update their Flames as if each drew itself; the pool takes
 * their meshes off the camera's layers and copies out the flames of those whose groups are visible. */
export class FlamePool {
  constructor(scene, capacity = 512) {
    this.scene = scene
    this.capacity = capacity
    const geo = buildCard(1)
    this.flame = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    this.glowWidth = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2)
    geo.setAttribute('aFlame', this.flame)
    geo.setAttribute('aGlowWidth', this.glowWidth)
    this.material = flameMaterial({ POOLED: '' })
    setLook(this.material.uniforms, POOL_LOOK)
    this.mesh = new THREE.InstancedMesh(geo, this.material, capacity)
    this.mesh.name = 'v2-flames'
    this.mesh.count = 0
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    this.attributes = [this.mesh.instanceMatrix, this.flame, this.glowWidth]
    for (const a of this.attributes) a.setUsage(THREE.DynamicDrawUsage)
    scene.add(this.mesh)
  }

  _take(draw) {
    const look = draw.look
    if (look.sheets !== POOL_LOOK.sheets || LOOK_KNOBS.some((k) => k !== 'width' && look[k] !== POOL_LOOK[k]) || LOOK_COLOURS.some((k) => look[k].some((v, i) => v !== POOL_LOOK[k][i]))) throw new Error('FlamePool: a flame in the world whose look is neither CAMPFIRE nor TORCH')
    draw.mesh.layers.mask = POOL_LAYERS.mask
  }

  /** Once a frame, after every owner's update and whatever hides them: `t` the clock in seconds. */
  gather(t) {
    let n = 0
    for (const draw of FLAME_DRAWS) {
      if (!(draw instanceof Flames) || !draw.mesh.visible || !shown(draw.group)) continue
      if (draw.mesh.layers.mask !== POOL_LAYERS.mask) this._take(draw)
      const count = draw.mesh.count
      if (n + count > this.capacity) throw new Error(`FlamePool: more than ${this.capacity} flames shown`)
      this.mesh.instanceMatrix.array.set(draw.mesh.instanceMatrix.array.subarray(0, count * 16), n * 16)
      this.flame.array.set(draw.flame.array.subarray(0, count * 3), n * 3)
      const glow = draw.material.uniforms.uGlow.value
      for (let i = 0; i < count; i++) this.glowWidth.setXY(n + i, glow.getComponent(draw.flame.getY(i)), draw.look.width)
      n += count
    }
    this.mesh.count = n
    this.mesh.visible = n > 0
    if (n === 0) return
    this.material.uniforms.uTime.value = t
    for (const a of this.attributes) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, n * a.itemSize)
      a.needsUpdate = true
    }
  }
}
