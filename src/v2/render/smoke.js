import THREE from '../../three-instance.js'

// ---------------------------------------------------------------------------
// TORCH SMOKE (design/50): one puff every GAP_S on average per torch, one instanced draw for every torch. Whether and when a torch puffs is a pure function of its key and the clock (puffBirth), so every client with the room's clock puffs together; where a puff was born is the tip's place the frame its birth came due, kept as one record until it fades. Nothing else is stepped: the shader rises, grows, fades and spins a puff from its birth time.
//
// The card is a view-space sprite and spins about the view axis. It is born BEHIND the flame as the head sees it, so the flame draws over it: the mesh's renderOrder must be lower than the torch flames'.
// ---------------------------------------------------------------------------

export const GAP_S = 3
export const LIFE_S = 7
// A slot's birth falls within [JITTER, 1 - JITTER] of the slot, so gaps run from 0.2 to 1.8 GAP_S and average GAP_S.
const JITTER = 0.1
// Born this far above the tip and away from the head along the line of sight.
export const BORN_UP_M = 0.12
export const BORN_BEHIND_M = 0.1
export const OPACITY = 0.5
export const RADIUS_M = [0.07, 0.4]
// Rise: initial speed and the rate it decays at, so a puff climbs RISE_MPS / RISE_DECAY metres at most.
export const RISE_MPS = 0.55
export const RISE_DECAY = 0.45
export const DRIFT_MPS = 0.06
const FIELDS = 5
// Seconds of the clock are held relative to an epoch so float32 keeps millisecond steps over a long session.
const REBASE_S = 1800

const hash32 = (x) => {
  x ^= x >>> 16
  x = Math.imul(x, 0x7feb352d)
  x ^= x >>> 15
  x = Math.imul(x, 0x846ca68b)
  x ^= x >>> 16
  return x >>> 0
}

/** A torch key (any string or number) as a 32-bit hash. */
export function keyHash(key) {
  let h = 0x811c9dc5
  for (const c of String(key)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193)
  return hash32(h)
}

/** The clock second slot `k` of the torch hashed `h` puffs at. */
export function puffBirth(h, k) {
  const u = hash32((h ^ Math.imul(k, 0x9e3779b9)) >>> 0) / 4294967296
  return (k + JITTER + (1 - 2 * JITTER) * u) * GAP_S
}

/** Slots whose puff is born in (t - LIFE_S, t], as an array of slot numbers. */
export function puffSlots(h, t, out = []) {
  out.length = 0
  for (let k = Math.floor((t - LIFE_S) / GAP_S); k <= Math.floor(t / GAP_S); k++) {
    const b = puffBirth(h, k)
    if (b > t - LIFE_S && b <= t) out.push(k)
  }
  return out
}

// A backtick in a GLSL comment would end this string.
const VERT = /* glsl */ `
  attribute vec4 aBorn;
  attribute float aSeed;
  uniform float uClock;
  varying vec2 vP;
  varying float vAge;
  varying float vSeed;
  void main() {
    float age = uClock - aBorn.w;
    float a = clamp( age / ${LIFE_S.toFixed(1)}, 0.0, 1.0 );
    vAge = a;
    vSeed = aSeed;
    float ang = aSeed * 6.2832;
    float rise = ${RISE_MPS.toFixed(3)} * ( 1.0 - exp( -age * ${RISE_DECAY.toFixed(3)} ) ) / ${RISE_DECAY.toFixed(3)};
    vec3 drift = vec3( cos( ang ), 0.0, sin( ang ) ) * ( ${DRIFT_MPS.toFixed(3)} * age ) + vec3( sin( age * 0.7 + aSeed * 40.0 ), 0.0, cos( age * 0.6 + aSeed * 23.0 ) ) * ( 0.05 * a );
    vec3 world = aBorn.xyz + vec3( 0.0, rise, 0.0 ) + drift;
    float r = ${RADIUS_M[0].toFixed(3)} + ${(RADIUS_M[1] - RADIUS_M[0]).toFixed(3)} * sqrt( a );
    // A sprite: the card is laid in view space.
    vec4 mv = modelViewMatrix * vec4( world, 1.0 );
    float spin = ang + age * ( 0.25 + 0.35 * fract( aSeed * 7.0 ) ) * ( aSeed > 0.5 ? 1.0 : -1.0 );
    float c = cos( spin ), s = sin( spin );
    vec2 q = vec2( c * position.x - s * position.y, s * position.x + c * position.y );
    mv.xy += q * r;
    vP = position.xy;
    gl_Position = age < 0.0 || age > ${LIFE_S.toFixed(1)} ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * mv;
  }
`

// The puff is a round body whose edge is pulled in and out by a few turning lobes, with a swirl of thinner wisps inside; the alpha falls from the core to the edge.
const FRAG = /* glsl */ `
  uniform vec3 uAmbient, uWarm;
  varying vec2 vP;
  varying float vAge;
  varying float vSeed;
  void main() {
    float d = length( vP );
    float th = atan( vP.y, vP.x );
    float edge = 1.0 + 0.1 * sin( th * 3.0 + vSeed * 31.0 ) + 0.08 * sin( th * 5.0 - vSeed * 17.0 + vAge * 2.0 );
    float rr = d / edge;
    if ( rr >= 1.0 ) discard;
    float body = 1.0 - smoothstep( 0.3, 1.0, rr );
    float wisp = 0.8 + 0.2 * sin( th * 2.0 + rr * 7.0 + vSeed * 12.0 ) * sin( rr * 9.0 - th + vSeed * 5.0 );
    float fade = 1.0 - vAge * vAge;
    float alpha = ${OPACITY.toFixed(2)} * fade * body * wisp;
    // Lit from below by the flame while young, by the ambient light after.
    vec3 col = mix( uAmbient, uWarm, exp( -vAge * 9.0 ) * ( 1.0 - rr * 0.5 ) );
    gl_FragColor = vec4( col, alpha );
    #include <colorspace_fragment>
  }
`

export class Smoke {
  constructor(cap = 64) {
    if (!(cap > 0)) throw new Error(`Smoke needs a capacity, got ${cap}`)
    this.cap = cap
    this.uniforms = {
      uClock: { value: 0 },
      uAmbient: { value: new THREE.Vector3(0.32, 0.32, 0.34) },
      uWarm: { value: new THREE.Vector3(0.9, 0.45, 0.18) },
    }
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      fog: false,
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    geo.setIndex([0, 1, 2, 0, 2, 3])
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * FIELDS), FIELDS, 1)
    this.data.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aBorn', new THREE.InterleavedBufferAttribute(this.data, 4, 0))
    geo.setAttribute('aSeed', new THREE.InterleavedBufferAttribute(this.data, 1, 4))
    this.mesh = new THREE.InstancedMesh(geo, this.material, cap)
    this.mesh.name = 'v2-smoke'
    this.mesh.renderOrder = 4.5 // before the flames (5), which are born in front of the puffs
    this.mesh.count = 0
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    // keyHash -> { since, seen, puffs: Map(slot -> [x, y, z, born seconds from epoch]) }
    this.torches = new Map()
    this.epoch = null
    this.clock = 0
    this.head = new THREE.Vector3()
    this.open = false
    this.frame = 0
    this.slots = []
  }

  /** @param clock the room's seconds (WorldClock.seconds), so every client puffs together; (hx, hy, hz) the head-eye point. */
  begin(clock, hx, hy, hz) {
    if (!Number.isFinite(clock)) throw new Error('Smoke.begin needs a finite clock')
    if (this.epoch === null) this.epoch = clock
    if (clock - this.epoch > REBASE_S) {
      const shift = clock - this.epoch
      for (const t of this.torches.values()) for (const p of t.puffs.values()) p[3] -= shift
      this.epoch = clock
    }
    this.clock = clock
    this.head.set(hx, hy, hz)
    this.open = true
    this.frame++
  }

  /** A lit torch's tip this frame; `key` names the torch the same on every client. A puff comes due the frame its birth second passes. */
  add(key, x, y, z) {
    if (!this.open) throw new Error('Smoke.add outside begin/end')
    const h = keyHash(key)
    let t = this.torches.get(h)
    if (!t) {
      t = { since: this.clock, seen: this.frame, puffs: new Map() }
      this.torches.set(h, t)
    }
    // A torch unseen last frame was out: it puffs from now, not for the gap.
    if (t.seen < this.frame - 1) t.since = this.clock
    t.seen = this.frame
    for (const k of puffSlots(h, this.clock, this.slots)) {
      if (t.puffs.has(k) || puffBirth(h, k) < t.since) continue
      let dx = x - this.head.x, dy = y - this.head.y, dz = z - this.head.z
      const l = Math.hypot(dx, dy, dz) || 1
      dx /= l; dy /= l; dz /= l
      t.puffs.set(k, [x + dx * BORN_BEHIND_M, y + BORN_UP_M + dy * BORN_BEHIND_M, z + dz * BORN_BEHIND_M, puffBirth(h, k) - this.epoch])
    }
  }

  end() {
    this.open = false
    const out = this.data.array
    const now = this.clock - this.epoch
    let n = 0
    for (const [h, t] of this.torches) {
      for (const [k, p] of t.puffs) {
        if (now - p[3] > LIFE_S) { t.puffs.delete(k); continue }
        if (n >= this.cap) throw new Error(`Smoke over capacity ${this.cap}`)
        out.set(p, n * FIELDS)
        out[n * FIELDS + 4] = (hash32((h ^ Math.imul(k, 0x85ebca6b)) >>> 0) & 0xffffff) / 16777216
        n++
      }
      if (t.puffs.size === 0 && t.seen !== this.frame) this.torches.delete(h)
    }
    this.mesh.count = n
    this.mesh.visible = n > 0
    this.uniforms.uClock.value = now
    this.data.needsUpdate = true
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.mesh.dispose()
  }
}
