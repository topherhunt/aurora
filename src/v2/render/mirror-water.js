// The surface of the overworld's water: crisp ripples near, a matte gleam far off, over a clear picture of the baked skyline. What it reflects and why it looks as it does: design/11-water.md.
//
// One opaque material over WaterSurfaces' mesh, sharing water.js's uniforms by reference, so Water.update and Water.setSubmerged drive both this and the live-cube material it stands beside.
import THREE from '../../three-instance.js'
import { AIR_FALL } from '../../lighting.js'
import { SKY_GLSL } from '../../sky-glsl.js'
import { LIFT_GLSL, WAVE_LAYERS } from '../../water.js'
import { NO_SKYLINE, SKYLINE_GLSL } from './skyline.js'

// The wave tile: texels, noise cells, mip levels.
const N = 128, CELLS = 8, LEVELS = 8

const LOOK = /* glsl */ `
  // Metres: the ripples are drawn in full up to CRISP and gone by MATTE; the reflected land is steady from CLEAR on.
  const float CRISP = 40.0;
  const float MATTE = 400.0;
  const float CLEAR = 110.0;
  // Slope variance the far water gains, and the share of its swell it loses.
  const float ROUGH = 0.035;
  const float EVEN = 0.6;
  // How much of the roughness blurs the far picture of land and sky.
  const float BLUR = 0.05;
  const float GAIN = 1.5;
  const float MOON_GAIN = 0.45;
  const float MOON_WIDE = 0.35;
  // Seen from below: the sine at the window's edge, and how far the waves bend the view.
  const float EDGE = 0.3;
  const float WOBBLE = 2.0;
  // Metres from the world's centre over which the sea melts into the sky behind it: clear of the land, and done before the sheet's square rim, which would show corners from a summit.
  const float MELT = 6000.0;
  const float MELTED = 9900.0;
`

/** One tile of the game's gradient noise: d/dx, d/dy and their squared length, with exact box-averaged mips. */
function bakeWave() {
  let seed = 90210
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const dirs = Array.from({ length: CELLS * CELLS }, () => { const a = rnd() * 2 * Math.PI; return [Math.cos(a), Math.sin(a)] })
  const at = (i, j) => dirs[(j % CELLS) * CELLS + (i % CELLS)]
  let cur = new Float32Array(N * N * 4), msq = 0
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = ((x + 0.5) * CELLS) / N, py = ((y + 0.5) * CELLS) / N, i = Math.floor(px), j = Math.floor(py), f = px - i, g = py - j
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), slope = (t) => 30 * t * t * (t * (t - 2) + 1)
    const u = fade(f), v = fade(g), a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1)
    const va = a[0] * f + a[1] * g, vb = b[0] * (f - 1) + b[1] * g, vc = c[0] * f + c[1] * (g - 1), vd = d[0] * (f - 1) + d[1] * (g - 1)
    const k3 = va - vb - vc + vd
    const mix = (k) => a[k] + u * (b[k] - a[k]) + v * (c[k] - a[k]) + u * v * (a[k] - b[k] - c[k] + d[k])
    const dx = mix(0) + slope(f) * (vb - va + k3 * v), dy = mix(1) + slope(g) * (vc - va + k3 * u)
    cur.set([dx, dy, dx * dx + dy * dy, 1], (y * N + x) * 4)
    msq += (dx * dx + dy * dy) / (N * N)
  }
  const levels = [cur]
  for (let l = 1; l < LEVELS; l++) {
    const w = N >> l, p = w * 2, next = new Float32Array(w * w * 4)
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) {
      const o = (2 * y * p + 2 * x) * 4 + k
      next[(y * w + x) * 4 + k] = 0.25 * (cur[o] + cur[o + 4] + cur[o + p * 4] + cur[o + p * 4 + 4])
    }
    levels.push(next)
    cur = next
  }
  const half = (f) => Uint16Array.from(f, (v) => THREE.DataUtils.toHalfFloat(v))
  const tex = new THREE.DataTexture(half(levels[0]), N, N, THREE.RGBAFormat, THREE.HalfFloatType)
  tex.mipmaps = levels.map((d, l) => ({ data: half(d), width: N >> l, height: N >> l }))
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return { tex, msq }
}

const F = (v) => v.toFixed(6)
/** One wave: fetch its mean slope at the pixel's own size, add it to g, and add what the pixel cannot resolve to var. */
const layer = ({ wavelength, slope, rotate, offset, heading, speed }, k, warp) => {
  const th = (rotate * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), hd = (heading * Math.PI) / 180
  return `
      q = ( p - vec2( ${F(Math.sin(hd) * speed)}, ${F(-Math.cos(hd) * speed)} ) * drift ) * ${F(1 / wavelength)};
      q = mat2( ${F(c)}, ${F(s)}, ${F(-s)}, ${F(c)} ) * q + vec2( ${F(offset[0])}, ${F(offset[1])} )${warp ? ' + w * 0.6' : ''};
      n = textureLod( uWave, q * ${F(1 / CELLS)}, lod - ${F(Math.log2((wavelength * CELLS) / N))} ).rgb;
      ${k === 0 ? 'w = n.xy;' : ''}
      a = ${F(slope)}${warp ? ' * fine' : ' * swell'};
      g += a * vec2( ${F(c)} * n.x + ${F(s)} * n.y, ${F(-s)} * n.x + ${F(c)} * n.y );
      var += a * a * max( n.z - dot( n.xy, n.xy ), 0.0 );`
}

const WAVE = bakeWave()
const big = WAVE_LAYERS.filter((l) => !l.detail), fine = WAVE_LAYERS.filter((l) => l.detail)

const VERTEX = /* glsl */ `
  ${LIFT_GLSL}
  attribute vec4 aSky;
  varying vec3 vWorldPos;
  varying vec4 vSkyUv;
  void main() {
    vWorldPos = liftedWater();
    vSkyUv = aSky;
    gl_Position = projectionMatrix * viewMatrix * vec4( vWorldPos, 1.0 );
  }
`

const LAND_GLSL = /* glsl */ `
  uniform vec3 uLandAirNear;  // raw sRGB, the air above the water, whichever side the eye is on
  uniform vec3 uLandAirFar;
  uniform float uLandHaze;
  uniform vec3 uLandAmb;
  uniform vec3 uLandSun;
  uniform vec2 uLandSunDir;
  // The land along unit direction dir (dir.y >= 0) as seen from this patch of water: lit linear colour, and coverage 0..1. 'soft' widens the skyline's edge, in sine of elevation.
  vec4 landAlong( vec3 dir, float soft ) {
    if ( ! skylineBaked() ) return vec4( 0.0 );
    vec4 n, t;
    skylineAt( dir.xz, n, t );
    n *= n;
    float sine = skylineTop( t.a );
    // The mean distance along this direction, nearer at the foot of the land and further at its top.
    float away = skylineAway( t.b ) * ( 0.75 + 0.5 * min( dir.y / ( sine + 1e-4 ), 1.0 ) );
    // Blue follows from red over green: low for leaf and grass, level with green for rock, lower again for sand.
    vec3 rgb = t.rgr * t.rgr;
    float rg = rgb.r / max( rgb.g, 1e-4 );
    rgb.b = rgb.g * max( 0.33 + 0.6 * smoothstep( 0.7, 1.0, rg ) - 1.8 * max( rg - 1.03, 0.0 ), 0.2 );
    // The terrain's own snow, C_SNOW at uSnowAlbedo.
    rgb = mix( rgb, vec3( 0.559, 0.572, 0.6045 ), skylineSnow( dir, away ) );
    float lit = 0.5 - 0.5 * dot( dir.xz, uLandSunDir );
    vec3 light = uLandAmb + uLandSun * lit;
    float far = 1.0 - smoothstep( sine - 0.003 - soft, sine + 0.003 + soft, dir.y );
    float near = 1.0 - smoothstep( n.a - 0.015 - soft, n.a + 0.015 + soft, dir.y );
    // Haze for the whole path, eye to water to land, less the stretch waterAir() puts on afterwards.
    float d = length( cameraPosition - vWorldPos );
    vec3 air = sRGBTransferEOTF( vec4( mix( uLandAirNear, uLandAirFar, 1.0 - exp( - ( d + away ) * ${AIR_FALL.toExponential()} ) ), 1.0 ) ).rgb;
    float h = uLandHaze * uLandHaze;
    rgb = mix( air, rgb * light, exp( - h * away * ( away + 2.0 * d ) ) );
    vec3 close = mix( air, n.rgb * light, exp( - h * 80.0 * ( 80.0 + 2.0 * d ) ) );
    return vec4( mix( rgb, close, near ), max( far, near ) );
  }
  // How much of a light in unit direction L this patch of water can see over the land and the trees, 0..1.
  float lightSeen( vec3 L ) {
    if ( ! skylineBaked() ) return 1.0;
    vec4 n, t;
    skylineAt( L.xz, n, t );
    float top = max( n.a * n.a, skylineTop( t.a ) );
    return smoothstep( top - 0.012, top + 0.02, L.y );
  }
`

const FRAGMENT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec4 vSkyUv;
  uniform float uTime;
  uniform vec3 uTint;
  uniform vec3 uReflTint;
  uniform vec3 uAirNear;
  uniform vec3 uAirFar;
  uniform float fogDensity;
  uniform sampler2D uWave;
  uniform float uSubmerged;
  uniform vec3 uMurk;
  uniform vec3 uUnder;
  uniform vec2 uTir;
  ${LOOK}
  ${SKY_GLSL}
  ${SKYLINE_GLSL}
  ${LAND_GLSL}
  // The sun's strength through the cloud cover, as skyRadiance dims its disc; uMoon.y carries the moon's.
  float sunOut() { return uSunFade * ( 1.0 - uCloud.x * uCloud.x ); }
  // The land's own aerial fog (lighting.js), for a linear colour at 'dist' metres.
  vec3 waterAir( vec3 color, float dist ) {
    vec3 air = mix( uAirNear, uAirFar, 1.0 - exp( - dist * ${AIR_FALL.toExponential()} ) );
    float k = dist * fogDensity;
    return mix( color, sRGBTransferEOTF( vec4( air, 1.0 ) ).rgb, 1.0 - exp( - k * k ) );
  }
  // The surface from below: the whole world above, squeezed into a wide cone overhead and bent by the waves; outside it a mirror of the murk, lit by the sky. Real refraction would squeeze a mountain into two degrees of rim, so heights are squeezed evenly instead.
  vec3 ceiling( vec3 V, vec2 g, float var ) {
    vec3 b = normalize( V - vec3( g.x, 0.0, g.y ) * WOBBLE );
    float up = ( b.y - EDGE ) / ( 1.0 - EDGE ), ty = abs( up );
    vec3 T = vec3( normalize( b.xz + 1e-5 ) * sqrt( max( 1.0 - ty * ty, 0.0 ) ), ty );
    T = T.xzy;
    vec4 land = landAlong( T, 0.4 * sqrt( var ) );
    vec3 above = mix( skyRadiance( T, 0.0 ), land.rgb, land.a );
    if ( uSunFade > 0.0 ) above += vec3( 1.0, 0.94, 0.82 ) * ( 2.5 * pow( max( dot( T, uSunDir ), 0.0 ), 350.0 ) * sunOut() * lightSeen( uSunDir ) );
    above *= uUnder.x;
    float lean = clamp( 0.5 - dot( g, V.xz ) * 6.0, 0.0, 1.0 );
    vec3 sheen = mix( uMurk, above, uTir.y ) * mix( 1.0, uTir.x, lean );
    return mix( sheen, mix( above, sheen, uUnder.z ), smoothstep( -0.08, 0.06, up ) );
  }
  // GGX sun or moon lobe on the mean normal, with Schlick Fresnel on the half vector.
  float lobe( vec3 L, vec3 Vt, vec3 N, float nv, float a2 ) {
    vec3 H = normalize( L + Vt );
    float nh = max( dot( N, H ), 0.0 );
    float d = nh * nh * ( a2 - 1.0 ) + 1.0;
    float x = 1.0 - clamp( dot( L, H ), 0.0, 1.0 );
    float x2 = x * x;
    return a2 / ( 3.14159 * d * d ) * ( 0.02 + 0.98 * x2 * x2 * x ) * 0.25 / max( nv, 0.12 );
  }

  void main() {
    vec3 toEye = cameraPosition - vWorldPos;
    float dist = length( toEye );
    vec3 Vt = toEye / dist;
    vec2 p = vWorldPos.xz;
    float matte = smoothstep( CRISP, MATTE, dist );
    // The pixel's size on the water, metres, as a mip level: the mean of its two sides, or grazing water blurs along its short one.
    vec2 px = dFdx( p ), py = dFdy( p );
    float lod = 0.5 * log2( abs( px.x * py.y - px.y * py.x ) + 1e-9 );
    float drift = 0.5 * uTime;

    vec2 g = vec2( 0.0 ), w = vec2( 0.0 ), q;
    vec3 n;
    float a, var = ROUGH * matte;
    // The two big waves shrink with range too, so a far lake is an even sheen; what they lose becomes roughness.
    float swell = 1.0 - EVEN * matte;
    var += ${F(WAVE.msq * big.reduce((t, l) => t + l.slope ** 2, 0))} * ( 1.0 - swell * swell );
    ${big.map((l, k) => layer(l, k, false)).join('')}
    // The three fine waves, gone by the end of the matte range; their variance stays.
    float fine = 1.0 - matte;
    var += ${F(WAVE.msq * fine.reduce((t, l) => t + l.slope ** 2, 0))} * ( 1.0 - fine * fine );
    if ( fine > 0.004 ) {
      ${fine.map((l, k) => layer(l, k + 9, true)).join('')}
    }

    vec3 N = normalize( vec3( -g.x, 1.0, -g.y ) );
    if ( uSubmerged > 0.5 ) {
      gl_FragColor = vec4( waterAir( ceiling( -Vt, g, var ), dist ), 1.0 );
      #include <colorspace_fragment>
      return;
    }
    float nv = max( dot( N, Vt ), 0.02 );
    // Three roughnesses. The sun takes all of it, the moon MOON_WIDE of it, for a narrower path. The picture of land and sky takes only BLUR of it from CLEAR metres on, or a far mountain smears away: more faithful than wind-roughened water is, by choice.
    float calm = smoothstep( 0.5 * CRISP, CLEAR, dist );
    float share = mix( 1.0, BLUR, calm ), seen = var * share;
    vec2 gr = g * mix( 1.0, 0.15 + 0.85 * BLUR, calm );
    vec3 R = reflect( -Vt, normalize( vec3( -gr.x, 1.0, -gr.y ) ) );
    // Rough water's mean reflected ray rises, and the skyline's edge smears.
    R.y = sqrt( R.y * R.y + 0.3 * seen );
    R = normalize( R );
    vec4 land = landAlong( R, 0.4 * sqrt( seen ) );
    vec3 refl = mix( skyRadiance( R, 0.0 ) * uReflTint, land.rgb, land.a );

    float al = var + 0.0004;
    if ( uSunFade > 0.0 ) refl += vec3( 1.0, 0.94, 0.82 ) * ( lobe( uSunDir, Vt, N, nv, al ) * GAIN * sunOut() * lightSeen( uSunDir ) );
    if ( uMoon.y > 0.0 ) refl += vec3( 0.86, 0.91, 1.0 ) * ( lobe( uMoonDir, Vt, N, nv, al * MOON_WIDE ) * MOON_GAIN * uMoon.y * lightSeen( uMoonDir ) );

    float x = 1.0 - nv;
    float x2 = x * x;
    float mirror = mix( 0.72, 1.0, x2 * x2 * x / ( 1.0 + 10.0 * var ) );
    vec3 color = mix( mix( uTint, land.rgb, land.a ), refl, mirror );
    color = waterAir( color, dist );
    float off = length( p );
    if ( off > MELT ) color = mix( color, skyRadiance( -Vt, 0.0 ), smoothstep( MELT, MELTED, off ) );
    gl_FragColor = vec4( color, 1.0 );
    #include <colorspace_fragment>
  }
`

export class MirrorWater {
  constructor({ water, skyline }) {
    this.farLight = water.night.far
    this.uniforms = {
      ...water.uniforms,
      ...skyline.uniforms,
      uWave: { value: WAVE.tex },
      uLandAirNear: { value: new THREE.Vector3() },
      uLandAirFar: { value: new THREE.Vector3() },
      uLandHaze: { value: 0 },
      uLandAmb: { value: new THREE.Color() },
      uLandSun: { value: new THREE.Color() },
      uLandSunDir: { value: new THREE.Vector2(0, 1) },
    }
    // `fog` has three write the scene's fogDensity each draw.
    this.material = new THREE.ShaderMaterial({ name: 'mirror-water', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, fog: true })
    Object.assign(this.material.defaultAttributeValues, water.material.defaultAttributeValues, { aSky: [NO_SKYLINE, NO_SKYLINE, NO_SKYLINE, NO_SKYLINE] })
  }

  /** Once a frame, while the lights, the air and the fog still hold their values above the water: how the reflected land is lit and hazed. */
  light(sun, hemi, fog) {
    const u = this.uniforms
    u.uLandAirNear.value.copy(u.uAirNear.value)
    u.uLandAirFar.value.copy(u.uAirFar.value)
    u.uLandHaze.value = fog.density
    const far = this.farLight.value
    u.uLandAmb.value.copy(hemi.groundColor).lerp(hemi.color, 0.55).multiplyScalar((hemi.intensity * far.y) / Math.PI)
    u.uLandSun.value.copy(sun.color).multiplyScalar((sun.intensity * far.x * 0.8) / Math.PI)
    const { x, z } = sun.position
    u.uLandSunDir.value.set(x, z).divideScalar(Math.hypot(x, z) || 1)
  }

  /** The side Water.setSubmerged gives its own material; the uniform is shared. */
  setSubmerged(on) {
    this.material.side = on ? THREE.BackSide : THREE.FrontSide
  }
}
