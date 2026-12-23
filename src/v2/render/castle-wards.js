// The wards, their anchor gems and the runebooks of a castle (design/46-castle-wards.md), built on the main thread from the worker's
// portals: indoors a child of the interior mesh, in interior metres; the tower tops' books a set of their own on the exterior.
import THREE from '../../three-instance.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RUNES } from '../castles/wards.js'

export const WARD_LOOK = {
  tint: [0.42, 0.78, 1.0], deep: [0.5, 0.22, 1.0],
  gem: 0.085, grab: 0.24, bob: 0.04,
  book: [0.5, 0.36], open: 1.4, fail: 0.9, spend: 1.2,
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
// Near opaque, so from her side the room beyond (and from the blocked side the gem) shows only faintly. uFade dissolves it through
// its own noise; uFlash whitens it.
const GLOW = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec4 glow(vec2 vUv, float uSeed, float uFade, float uFlash) {
  vec2 p = vUv * vec2(2.0, 4.0) + uSeed;
  float n = noise(p * 2.0 + vec2(0.0, uTime * 0.5)) * 0.6 + noise(p * 5.0 - vec2(uTime * 0.35, uTime * 0.2)) * 0.4;
  float band = 0.5 + 0.5 * sin(vUv.y * 9.0 + n * 5.0 - uTime * 1.6);
  float rim = smoothstep(0.38, 0.5, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
  float pulse = 0.78 + 0.22 * sin(uTime * 2.1 + uSeed * 6.0);
  vec3 c = mix(uDeep, uTint, band) * (0.3 + 0.7 * n) * pulse + uTint * rim * 0.7;
  float keep = smoothstep(uFade - 0.04, uFade + 0.04, n);
  float edge = keep * (1.0 - smoothstep(0.0, 0.08, n - uFade)) * step(0.001, uFade);
  return vec4(c * (0.55 + 0.45 * band) + uTint * edge * 2.0 + vec3(uFlash), keep * (0.8 + 0.18 * band));
}
`
const FRAG = /* glsl */ `
uniform float uTime, uFade, uFlash, uSeed;
uniform vec3 uTint, uDeep;
varying vec2 vUv;
${GLOW}
void main() { gl_FragColor = glow(vUv, uSeed, uFade, uFlash); }
`
// The books of a set, one instance each: `aBook` is its seed and fade, `aCode` its three runes' cells in the atlas, drawn black across
// the pages where `vRune` (0..3 along the strip, 0..1 up it) lies on them, until the book is half gone.
const BOOK_VERT = /* glsl */ `
attribute vec2 aRune;
attribute vec2 aBook;
attribute vec3 aCode;
varying vec2 vUv;
varying vec2 vRune;
varying vec2 vBook;
varying vec3 vCode;
void main() {
  vUv = uv;
  vRune = aRune;
  vBook = aBook;
  vCode = aCode;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`
const BOOK_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uTint, uDeep;
uniform sampler2D uRunes;
varying vec2 vUv;
varying vec2 vRune;
varying vec2 vBook;
varying vec3 vCode;
${GLOW}
void main() {
  vec4 g = glow(vUv, vBook.x, vBook.y, 0.0);
  vec2 r = clamp(vRune, vec2(0.0), vec2(2.9999, 1.0));
  float cell = r.x < 1.0 ? vCode.x : r.x < 2.0 ? vCode.y : vCode.z;
  // The gradients of the unbroken strip: the cell's jump between runes would pick the smallest mip along each seam.
  vec2 scale = vec2(${(1 / RUNES.length).toFixed(6)}, 1.0);
  float ink = textureGrad(uRunes, vec2(floor(cell + 0.5) + fract(r.x), r.y) * scale, dFdx(vRune) * scale, dFdy(vRune) * scale).a;
  ink *= step(vBook.y, 0.5) * step(0.0, vRune.x) * step(vRune.x, 3.0) * step(0.0, vRune.y) * step(vRune.y, 1.0);
  float a = 1.0 - (1.0 - g.a) * (1.0 - ink);
  gl_FragColor = vec4(g.rgb * g.a * (1.0 - ink) / max(a, 1e-4), a);
}
`

function glowMaterial(seed, blending) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uFlash: { value: 0 }, uSeed: { value: seed }, uTint: { value: new THREE.Color(...WARD_LOOK.tint) }, uDeep: { value: new THREE.Color(...WARD_LOOK.deep) } },
    transparent: true, blending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
  })
}

function haloTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(160,210,255,0.6)'); r.addColorStop(1, 'rgba(80,60,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

/** A book's two pages, tilted up toward her, with each vertex's place on the rune strip centred across them. */
function bookGeometry() {
  const [W, D] = WARD_LOOK.book, w = W * 0.92
  const g = mergeGeometries([-1, 1].map((s) => new THREE.PlaneGeometry(W / 2, D).translate(s * W / 4, 0, 0).rotateY(-s * 0.22)))
  const p = g.getAttribute('position'), rune = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) rune.set([(p.getX(i) / w + 0.5) * 3, (p.getY(i) / w) * 3 + 0.5], i * 2)
  g.setAttribute('aRune', new THREE.BufferAttribute(rune, 2))
  return g.rotateX(-0.5)
}

/** A clear texel, for the runes until the far cards they are cut from are baked. */
function noRunes() {
  const t = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  t.needsUpdate = true
  return t
}

const _m = new THREE.Matrix4()

const BURST = 90

export class WardSet {
  /** `P` the castle's portals, `runes` the rune atlas texture or null until setRunes, `open` and `spent` bitmasks of wards opened and books used. `roof`: draw the tower tops' books rather than the rooms'. */
  constructor(P, runes, open, spent, roof = false) {
    this.group = new THREE.Group()
    this.group.name = 'qa-castle-wards'
    this.halo = haloTexture()
    this.gemGeo = new THREE.OctahedronGeometry(WARD_LOOK.gem, 0).scale(1, 1.7, 1)
    this.gemMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...WARD_LOOK.tint).multiplyScalar(1.6), toneMapped: false })
    this.haloMat = new THREE.SpriteMaterial({ map: this.halo, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: new THREE.Color(...WARD_LOOK.tint) })
    this.wards = P.wards.map((w, i) => {
      const g = new THREE.Group(), mat = glowMaterial(i * 0.37 + 0.1, THREE.NormalBlending)
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2 * w.hw + 0.08, w.h + 0.04), mat)
      sheet.position.set(w.x, w.y + w.h / 2, w.z)
      sheet.rotation.y = Math.atan2(w.nx, w.nz)
      sheet.name = 'qa-ward-sheet'
      const gem = new THREE.Mesh(this.gemGeo, this.gemMat), halo = new THREE.Sprite(this.haloMat)
      halo.scale.setScalar(0.45)
      gem.add(halo)
      gem.position.set(...w.gem)
      gem.name = 'qa-ward-gem'
      g.add(sheet, gem)
      this.group.add(g)
      const shut = !(open & (1 << i))
      g.visible = shut
      return { g, sheet, gem, mat, at: w.gem.slice(), nx: w.nx, nz: w.nz, shut, fade: shut ? 0 : 1, opening: false, flash: 0 }
    })
    this.books = P.books.map((b, j) => {
      const live = !(spent & (1 << j))
      return { shown: live && b.roof === roof, mine: b.roof === roof, at: b.at.slice(), code: b.code.slice(), live, fade: live ? 0 : 1, going: false }
    })
    this.blank = noRunes()
    this.bookMat = new THREE.ShaderMaterial({
      vertexShader: BOOK_VERT, fragmentShader: BOOK_FRAG,
      uniforms: { uTime: { value: 0 }, uTint: { value: new THREE.Color(...WARD_LOOK.tint) }, uDeep: { value: new THREE.Color(...WARD_LOOK.deep) }, uRunes: { value: runes ?? this.blank } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    })
    const n = Math.max(1, this.books.length), geo = bookGeometry()
    this.bookAt = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2)
    this.bookCode = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
    geo.setAttribute('aBook', this.bookAt)
    geo.setAttribute('aCode', this.bookCode)
    this.bookMesh = new THREE.InstancedMesh(geo, this.bookMat, n)
    this.bookMesh.name = 'qa-runebooks'
    this.bookMesh.count = 0
    this.bookMesh.visible = false
    // They bob and turn, and the few there are lie across the castle.
    this.bookMesh.frustumCulled = false
    this.group.add(this.bookMesh)
    const bp = new Float32Array(BURST * 3)
    this.burstGeo = new THREE.BufferGeometry()
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(bp, 3))
    this.burstMat = new THREE.PointsMaterial({ map: this.halo, size: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: new THREE.Color(...WARD_LOOK.tint), toneMapped: false })
    this.burstPts = new THREE.Points(this.burstGeo, this.burstMat)
    this.burstPts.visible = false
    this.burstPts.frustumCulled = false
    this.group.add(this.burstPts)
    this.burst = null
  }

  /** The rune atlas, for a set built before the far cards were baked: without it the pages are blank rather than black. */
  setRunes(runes) {
    this.bookMat.uniforms.uRunes.value = runes
  }

  get hasRunes() { return this.bookMat.uniforms.uRunes.value !== this.blank }

  /** Each frame: `t` seconds, `dt` the step, `eye` her eye in the set's frame (books turn to face it), `reach` how far from it a book is drawn. */
  update(t, dt, eye, reach = Infinity) {
    for (const w of this.wards) {
      if (!w.g.visible) continue
      w.mat.uniforms.uTime.value = t % 512
      if (w.opening) {
        w.fade = Math.min(1, w.fade + dt / WARD_LOOK.open)
        w.gem.scale.setScalar(Math.max(0.01, 1 - w.fade * 1.6))
        if (w.fade >= 1) w.g.visible = false
      }
      w.flash = Math.max(0, w.flash - dt / WARD_LOOK.fail * 1.5)
      w.mat.uniforms.uFade.value = w.fade
      w.mat.uniforms.uFlash.value = w.flash * (0.6 + 0.4 * Math.sin(t * 60))
      w.gem.position.y = w.at[1] + Math.sin(t * 1.7) * WARD_LOOK.bob
      w.gem.rotation.y = t * 0.9
    }
    let n = 0
    this.books.forEach((b, j) => {
      if (!b.shown) return
      if (b.going) {
        b.fade = Math.min(1, b.fade + dt / WARD_LOOK.spend)
        if (b.fade >= 1) { b.shown = false; return }
      }
      const [x, y, z] = b.at
      if (eye && Math.hypot(eye.x - x, eye.y - y, eye.z - z) > reach) return
      this.bookMesh.setMatrixAt(n, _m.makeRotationY(eye ? Math.atan2(eye.x - x, eye.z - z) : 0).setPosition(x, y + Math.sin(t * 1.3 + j) * WARD_LOOK.bob, z))
      this.bookAt.setXY(n, j * 0.53 + 2.1, b.fade)
      this.bookCode.setXYZ(n, ...b.code)
      n++
    })
    this.bookMesh.count = n
    this.bookMesh.visible = n > 0
    if (n > 0) {
      this.bookMat.uniforms.uTime.value = t % 512
      for (const a of [this.bookMesh.instanceMatrix, this.bookAt, this.bookCode]) a.needsUpdate = true
    }
    if (this.burst !== null) {
      const B = this.burst, p = this.burstGeo.getAttribute('position')
      B.age += dt
      for (let k = 0; k < BURST; k++) {
        B.v[k * 3 + 1] -= 2.5 * dt
        for (let a = 0; a < 3; a++) p.array[k * 3 + a] += B.v[k * 3 + a] * dt
      }
      p.needsUpdate = true
      this.burstMat.opacity = Math.max(0, 1 - B.age / WARD_LOOK.fail)
      if (B.age >= WARD_LOOK.fail) { this.burst = null; this.burstPts.visible = false }
    }
  }

  /** The shut ward whose gem the ray from `o` along unit `d` (interior frame) passes within WARD_LOOK.grab of inside `maxDist`, or -1.
   * Only from the gem's side of its membrane: the search that plans the wards assumes she cannot open one from beyond it. */
  gemOn(o, d, maxDist) {
    let best = -1, bestT = maxDist
    this.wards.forEach((w, i) => {
      if (!w.shut || (o.x - w.sheet.position.x) * w.nx + (o.z - w.sheet.position.z) * w.nz <= 0) return
      const [x, y, z] = [w.gem.position.x - o.x, w.gem.position.y - o.y, w.gem.position.z - o.z], t = x * d.x + y * d.y + z * d.z
      if (t < 0 || t > bestT) return
      if (Math.hypot(x - d.x * t, y - d.y * t, z - d.z * t) < WARD_LOOK.grab) { best = i; bestT = t }
    })
    return best
  }

  /** The shut ward whose membrane is nearest `eye` (interior frame): `{ d, at }`, its distance and the nearest point on the sheet, or null when none is shut. */
  nearestShut(eye) {
    let best = null
    for (const w of this.wards) {
      if (!w.shut) continue
      const { x, y, z } = w.sheet.position, a = w.sheet.rotation.y, { width, height } = w.sheet.geometry.parameters
      const along = Math.max(-width / 2, Math.min(width / 2, (eye.x - x) * Math.cos(a) - (eye.z - z) * Math.sin(a)))
      const up = Math.max(-height / 2, Math.min(height / 2, eye.y - y))
      const px = x + along * Math.cos(a), py = y + up, pz = z - along * Math.sin(a), d = Math.hypot(eye.x - px, eye.y - py, eye.z - pz)
      if (best === null || d < best.d) best = { d, at: [px, py, pz] }
    }
    return best
  }

  /** Ward `i`'s gem, interior frame. */
  gemAt(i) { return this.wards[i].gem.position }

  /** Ward `i` dissolves; book `j` (whose code opened it) fades. */
  open(i, j) {
    const w = this.wards[i], b = this.books[j]
    if (!w.shut || !b.live) throw new Error(`WardSet: opening ward ${i} with book ${j}, one already spent`)
    w.shut = false; w.opening = true
    b.live = false; b.going = true
  }

  /** To wards `open` and books `spent` (bitmasks) as the ledger now has them: a ward opened since dissolves, a book spent since fades, and one whose code came back (wards.js spentBooks) is drawn again. */
  catchUp(open, spent) {
    this.wards.forEach((w, i) => { if (w.shut && open & (1 << i)) { w.shut = false; w.opening = true } })
    this.books.forEach((b, j) => {
      const live = !(spent & (1 << j))
      if (b.live === live) return
      b.live = live
      b.going = !live
      if (live) { b.shown = b.mine; b.fade = 0 }
    })
  }

  /** Ward `i` shimmers and bursts at its gem. */
  fail(i) {
    const w = this.wards[i]
    w.flash = 1
    const p = this.burstGeo.getAttribute('position'), v = new Float32Array(BURST * 3)
    for (let k = 0; k < BURST; k++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = 1.5 + Math.random() * 2.5, r = Math.sqrt(1 - u * u)
      v.set([Math.cos(a) * r * s, u * s + 1, Math.sin(a) * r * s], k * 3)
      p.array.set([w.gem.position.x, w.gem.position.y, w.gem.position.z], k * 3)
    }
    p.needsUpdate = true
    this.burst = { age: 0, v }
    this.burstPts.visible = true
  }

  dispose() {
    for (const w of this.wards) { w.sheet.geometry.dispose(); w.mat.dispose() }
    this.bookMesh.geometry.dispose()
    this.bookMesh.dispose()
    for (const x of [this.gemGeo, this.gemMat, this.haloMat, this.bookMat, this.blank, this.halo, this.burstGeo, this.burstMat]) x.dispose()
  }
}
