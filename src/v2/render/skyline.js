// The baked skyline (../skyline-file.js) as the water's shader reads it: its textures, and where in them each patch of water looks. Until it loads, and on any water it holds no probes for, the water reflects the sky alone.
import THREE from '../../three-instance.js'
import { FAR_REACH, sheetKey, unpackSkyline } from '../skyline-file.js'

// aSky.x where there is no texture coordinate: SEA works its own out per pixel, its triangles being too large to interpolate the clamp at the probes' edge; NONE has no probes.
const SEA = -1
export const NO_SKYLINE = -2

function volume(data, { W, H, D }) {
  const t = new THREE.Data3DTexture(data, W, H, D)
  t.format = THREE.RGBAFormat
  t.type = THREE.UnsignedByteType
  t.minFilter = t.magFilter = THREE.LinearFilter
  // Depth is the compass, which wraps.
  t.wrapR = THREE.RepeatWrapping
  t.needsUpdate = true
  return t
}

function snowMap(data, n) {
  const t = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

export class Skyline {
  constructor() {
    const one = { W: 1, H: 1, D: 1 }
    this.header = null
    this.uniforms = {
      uSkyNear: { value: volume(new Uint8Array(4), one) },
      uSkyFar: { value: volume(new Uint8Array(4), one) },
      uSnowLine: { value: snowMap(new Uint8Array(1), 1) },
      // The snow line's lowest and highest, metres, and one over the width of the square it covers.
      uSnowRange: { value: new THREE.Vector3(0, 1, 1) },
      // The sea's gridTransforms: scale and offset, then the bounds.
      uSeaNear: { value: new THREE.Vector4() },
      uSeaNearIn: { value: new THREE.Vector4() },
      uSeaFar: { value: new THREE.Vector4() },
      uSeaFarIn: { value: new THREE.Vector4() },
    }
  }

  /** Fetches and wears the bake; `upload(texture)` puts a texture on the GPU. False when the server has none. */
  async load(url, upload) {
    const res = await fetch(url, { cache: 'no-cache' })
    if (!res.ok) throw new Error(`${url} answered ${res.status}: ${(await res.text()).slice(0, 300)}`)
    if ((res.headers.get('content-type') ?? '').startsWith('text/html')) {
      console.warn(`[v2] no ${url}: the water reflects no land`)
      return false
    }
    this.wear(await unpackSkyline(await res.arrayBuffer()), upload)
    return true
  }

  wear({ header, near, far, snow }, upload) {
    const u = this.uniforms
    const seas = Object.values(header.sheets).filter((s) => s.sea)
    if (seas.length !== 1) throw new Error(`Skyline: ${seas.length} seas baked, and the shader holds one`)
    const put = (uniform, texture) => { upload(texture); uniform.value.dispose(); uniform.value = texture }
    put(u.uSkyNear, volume(near, header.near))
    put(u.uSkyFar, volume(far, header.far))
    put(u.uSnowLine, snowMap(snow, header.snow.n))
    u.uSnowRange.value.set(header.snow.lo, header.snow.hi, 0.5 / header.snow.half)
    u.uSeaNear.value.fromArray(seas[0].near)
    u.uSeaNearIn.value.fromArray(seas[0].near, 4)
    u.uSeaFar.value.fromArray(seas[0].far)
    u.uSeaFarIn.value.fromArray(seas[0].far, 4)
    this.header = header
  }

  /** Writes aSky (near x, y, far x, y) for vertices `from` to `to` of `lake`, or of the leafkin village `village` whose pond it is. A lake moved or reshaped since the bake reflects no land. */
  place(lake, position, aSky, from, to, village = null) {
    const sheet = village === null ? this.header.sheets[lake.id] : this.header.villages[village]
    if (sheet === undefined || sheet.key !== sheetKey(lake)) {
      console.warn(`[v2] lake ${village === null ? '' : `${village} `}${lake.id} is not as the skyline was baked: it reflects no land`)
      aSky.fill(NO_SKYLINE, from * 4, to * 4)
      return
    }
    if (sheet.sea) {
      aSky.fill(SEA, from * 4, to * 4)
      return
    }
    for (let i = from; i < to; i++) {
      const x = position[i * 3], z = position[i * 3 + 2]
      ;[sheet.near, sheet.far].forEach((t, k) => {
        aSky[i * 4 + 2 * k] = Math.min(Math.max(x * t[0] + t[1], t[4]), t[5])
        aSky[i * 4 + 2 * k + 1] = Math.min(Math.max(z * t[2] + t[3], t[6]), t[7])
      })
    }
  }
}

/** Reads the skyline. Needs `varying vec4 vSkyUv` (aSky) and `varying vec3 vWorldPos`. */
export const SKYLINE_GLSL = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D uSkyNear;
  uniform sampler3D uSkyFar;
  uniform sampler2D uSnowLine;
  uniform vec3 uSnowRange;
  uniform vec4 uSeaNear;
  uniform vec4 uSeaNearIn;
  uniform vec4 uSeaFar;
  uniform vec4 uSeaFarIn;

  bool skylineBaked() { return vSkyUv.x > -1.5; }
  // What stands along bearing d from this patch of water: the near and the far volume's texels. Only where skylineBaked().
  void skylineAt( vec2 d, out vec4 near, out vec4 far ) {
    float s = d.x / ( abs( d.x ) + abs( d.y ) + 1e-5 );
    float az = d.y >= 0.0 ? 0.25 - 0.25 * s : 0.75 + 0.25 * s;
    vec4 uv = vSkyUv;
    if ( uv.x < -0.5 ) uv = vec4(
      clamp( vWorldPos.xz * uSeaNear.xz + uSeaNear.yw, uSeaNearIn.xz, uSeaNearIn.yw ),
      clamp( vWorldPos.xz * uSeaFar.xz + uSeaFar.yw, uSeaFarIn.xz, uSeaFarIn.yw ) );
    near = textureLod( uSkyNear, vec3( uv.xy, az ), 0.0 );
    far = textureLod( uSkyFar, vec3( uv.zw, az ), 0.0 );
  }
  // The sine of elevation the far land rises to, from its texel's alpha. Full alpha is a village's stone, which closes overhead.
  float skylineTop( float a ) { return a > 0.999 ? 2.0 : a * a; }
  // How far off the far land is, from its texel's blue, and how much of it is under snow, that far along dir. Nearer than the far layer starts is a village's stone, which takes none.
  float skylineAway( float b ) { return ${FAR_REACH.toFixed(1)} * b * b; }
  float skylineSnow( vec3 dir, float away ) {
    if ( away < 100.0 ) return 0.0;
    vec2 at = ( vWorldPos.xz + dir.xz * away ) * uSnowRange.z + 0.5;
    float line = mix( uSnowRange.x, uSnowRange.y, textureLod( uSnowLine, at, 0.0 ).r );
    return smoothstep( line - 25.0, line + 25.0, vWorldPos.y + dir.y * away );
  }
`
