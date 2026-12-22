// Marionettes: far creatures that still move, every species in one draw (design/56-marionettes.md).
//
// A creature is up to QUADS loose quads, one or two a body part, each hung on the bones it belongs to and wearing a small picture of that part. A species is rows of a table texture; its walk is a baked pose texture; its pictures are tiles of one array texture. The vertex shader does the rest, so a body costs the CPU one matrix and one clip position a frame.
import THREE from '../../three-instance.js'
import { HEAD_EYE_DECL, HEAD_EYE_GLSL, bindHeadEye } from '../../head-eye.js'
import { cloneBones } from './puppet.js'

export const QUADS = 32 // in the shared mesh; a species' unused ones collapse
const COLS = 8
const ROUND = 1, END = 2, FLAT = 3, HEAD_END = 4, HEAD = 5
const SS = 4 // supersampling of the photographs
export const TILE = 32
// Clear texels round each picture, so the mips the shader is held to (MAX_LOD) never blend two pictures.
const GUTTER = 2
const MAX_LOD = 3
const SHEET = 256 // px square, one array layer
const ACROSS = SHEET / TILE
const PER_SHEET = ACROSS * ACROSS
const POSE_FPS = 24
const POSE_W = 1024

// ---- which bones make which part ------------------------------------------------------------

/**
 * A shipped creature's rig as `partsOf` reads it, in the squared frame: x forward, y up, feet at 0. `bones` are { name, parent }, `inverses` their bind inverses, `extras` the shipper's groupings, null for the birch spider, whose joints say what they are. `square` takes the file's rest vertices to that frame.
 */
export function rigOf(bones, inverses, extras) {
  const square = new THREE.Matrix4()
  let groups
  if (extras === null) {
    // The birch spider faces -Z.
    square.makeRotationY(-Math.PI / 2)
    const legs = [1, 2, 3, 4].flatMap((n) => ['L', 'R'].map((s) => ['Hip', 'Knee', 'Ankle', 'Foot'].map((j) => `Leg${n}${j}${s}`)))
    groups = { spine: ['Pedicel', 'Thorax'], head: ['Head'], tail: ['Abdomen1', 'Abdomen2', 'AbdomenTip'], legs, arms: [] }
  } else {
    square.makeRotationY(extras.frame.yaw).setPosition(...extras.frame.t)
    const names = (list) => list.map((n) => THREE.PropertyBinding.sanitizeNodeName(n))
    groups = { spine: names(extras.spine), head: names(extras.head), tail: names(extras.tail), legs: extras.legs.map((l) => names(l.chain)), arms: extras.arms.map((l) => names(l.chain)) }
  }
  const joints = bones.map((b, i) => ({
    name: b.name, parent: bones.indexOf(b.parent),
    at: new THREE.Vector3().setFromMatrixPosition(inverses[i].clone().invert()).applyMatrix4(square),
  }))
  for (const n of [groups.spine, groups.head, groups.tail, ...groups.legs, ...groups.arms].flat()) {
    if (!joints.some((j) => j.name === n)) throw new Error(`marionettes: the rig's groupings name a joint "${n}" it does not have`)
  }
  // No shipper lists the wings: a chain runs down wing bones until they fork, and each prong of the fork is a chain.
  const isWing = (j) => j.name.startsWith('Wing')
  const wings = []
  const follow = (start) => {
    const chain = [start]
    let next = joints.filter((j) => isWing(j) && joints[j.parent] === start)
    while (next.length === 1) { chain.push(next[0]); next = joints.filter((j) => isWing(j) && joints[j.parent] === chain.at(-1)) }
    wings.push(chain.map((j) => j.name))
    next.forEach(follow)
  }
  for (const j of joints) if (isWing(j) && !(j.parent >= 0 && isWing(joints[j.parent]))) follow(j)
  return { joints, square, ...groups, wings }
}

/** `[{ name, joints, A, jA, B, jB, kind, order, ends }]` from a rig's groupings; every joint is in exactly one part, a loose one in its nearest grouped ancestor's. */
export function partsOf(rig) {
  const J = rig.joints
  const ix = new Map(J.map((j, i) => [j.name, i]))
  const at = (n) => J[ix.get(n)].at.clone()
  const used = new Set()
  const parts = []
  const add = (name, joints, B, jB, opt) => {
    joints.forEach((n) => used.add(n))
    const last = joints.at(-1)
    const A = at(joints[0])
    if (B === null) { const kid = J.find((j) => j.parent === ix.get(last)); B = kid ? kid.at.clone() : at(last) }
    if (B.distanceTo(A) < 1e-3) B = joints.length > 1 ? at(last) : A.clone().add(new THREE.Vector3(0.05, 0, 0))
    parts.push({ name, joints: joints.map((n) => ix.get(n)), A, jA: ix.get(joints[0]), B, jB: ix.get(jB ?? last), kind: 'round', order: 1, ends: false, core: false, limb: null, ...opt })
  }
  // A chain in pieces, `cuts` the index each piece starts at.
  const chain = (name, c, cuts, opt, shareEdge = false) => cuts.forEach((s, i) => {
    const e = cuts[i + 1] ?? c.length
    add(`${name}${i}`, c.slice(s, e), e < c.length ? at(c[e]) : null, shareEdge && e < c.length ? c[e] : null, opt)
  })
  const { spine, head, tail, legs, wings, arms } = rig
  if (!spine.length || !head.length) throw new Error('marionettes: a rig needs a spine and a head')
  add('torso', spine, at(head[0]), null, { ends: true, core: true })
  // Rigs often hang the face on the last neck bone, so a head of three bones or more takes that one too.
  const cutAt = head.length > 2 ? head.length - 2 : head.length - 1
  if (cutAt > 0) add('neck', head.slice(0, cutAt), at(head[cutAt]), null, { order: 2, kind: 'turns' })
  add('head', head.slice(cutAt), null, null, { order: 3, kind: 'head' })
  if (tail.length) chain('tail', tail, tail.length > 2 ? [0, Math.ceil(tail.length / 2)] : [0], { order: 0 })
  legs.forEach((c, i) => chain(`leg${i}.`, c, c.length === 4 && legs.length >= 6 ? [0, 2] : c.length > 1 ? [0, 1] : [0], { order: 1.5 }))
  arms.forEach((c, i) => chain(`arm${i}.`, c, c.length > 1 ? [0, 1] : [0], { order: 2 }))
  wings.forEach((c, i) => chain(`wing${i}.`, c, c.map((_, k) => k), { kind: 'flat', order: 0.5, limb: `wing${i}` }, true))
  const partAt = new Map(parts.flatMap((p) => p.joints.map((j) => [j, p])))
  J.forEach((j, i) => {
    if (used.has(j.name)) return
    let up = j.parent
    while (up >= 0 && !used.has(J[up].name)) up = J[up].parent
    ;(up >= 0 ? partAt.get(up) : parts[0]).joints.push(i)
  })
  return parts
}

/** Smallest principal axis of the points, and the ratio of the smallest spread to the middle one. */
function flatness(P, verts) {
  const c = new THREE.Vector3(), p = new THREE.Vector3()
  for (const v of verts) c.add(p.fromArray(P, v * 3))
  c.divideScalar(verts.length)
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  for (const v of verts) { const d = p.fromArray(P, v * 3).sub(c).toArray(); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) m[a][b] += d[a] * d[b] / verts.length }
  // Jacobi rotations.
  for (let it = 0; it < 24; it++) for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
    if (Math.abs(m[a][b]) < 1e-14) continue
    const th = 0.5 * Math.atan2(2 * m[a][b], m[a][a] - m[b][b]), co = Math.cos(th), si = Math.sin(th)
    for (let k = 0; k < 3; k++) { const x = m[k][a], y = m[k][b]; m[k][a] = co * x + si * y; m[k][b] = co * y - si * x }
    for (let k = 0; k < 3; k++) { const x = m[a][k], y = m[b][k]; m[a][k] = co * x + si * y; m[b][k] = co * y - si * x }
    for (let k = 0; k < 3; k++) { const x = V[k][a], y = V[k][b]; V[k][a] = co * x + si * y; V[k][b] = co * y - si * x }
  }
  const e = [0, 1, 2].map((i) => ({ s: Math.sqrt(Math.max(m[i][i], 0)), v: new THREE.Vector3(V[0][i], V[1][i], V[2][i]) })).sort((x, y) => x.s - y.s)
  return { normal: e[0].v.normalize(), ratio: e[0].s / Math.max(e[1].s, 1e-6) }
}

// ---- the photographs -----------------------------------------------------------------------------

class Studio {
  constructor(renderer) {
    this.r = renderer
    this.tiles = []
    this.rt = new THREE.WebGLRenderTarget(TILE * SS, TILE * SS, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: false })
    this.scene = new THREE.Scene()
    this.material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false })
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material)
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
    this.raw = new Uint8Array((TILE * SS) ** 2 * 4)
  }

  wear(map) {
    this.material.map = map
    this.material.needsUpdate = true
  }

  /** One picture of `geometry` looking along -n with `up` upward, about origin `o`: pushes a tile, returns its rectangle [t0, t1, s0, s1] along up and right. */
  shoot(geometry, o, n, up, rect = null) {
    const right = new THREE.Vector3().crossVectors(up, n)
    if (!rect) {
      const P = geometry.attributes.position.array, p = new THREE.Vector3()
      rect = [Infinity, -Infinity, Infinity, -Infinity]
      for (const v of geometry.index.array) {
        p.fromArray(P, v * 3).sub(o)
        const t = p.dot(up), s = p.dot(right)
        rect[0] = Math.min(rect[0], t); rect[1] = Math.max(rect[1], t); rect[2] = Math.min(rect[2], s); rect[3] = Math.max(rect[3], s)
      }
    }
    // Square texels: the rectangle sits centred inside the gutter, and the shader reads only its share.
    const half = (Math.max(rect[1] - rect[0], rect[3] - rect[2]) / 2) * (TILE / (TILE - 2 * GUTTER))
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, 40)
    cam.position.copy(o).addScaledVector(up, (rect[0] + rect[1]) / 2).addScaledVector(right, (rect[2] + rect[3]) / 2).addScaledVector(n, 20)
    cam.matrixAutoUpdate = false
    cam.matrix.makeBasis(right, up, n).setPosition(cam.position)
    cam.updateMatrixWorld(true)
    this.mesh.geometry = geometry
    const { r, rt } = this
    const target = r.getRenderTarget(), clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), xr = r.xr.enabled
    // A presenting renderer would photograph the headset's view.
    r.xr.enabled = false
    r.setRenderTarget(rt)
    r.setClearColor(0, 0)
    r.clear()
    r.render(this.scene, cam)
    r.readRenderTargetPixels(rt, 0, 0, TILE * SS, TILE * SS, this.raw)
    r.setRenderTarget(target)
    r.setClearColor(clear, alpha)
    r.xr.enabled = xr
    this.tiles.push(this._shrink())
    return rect
  }

  /** Box-filter the supersampled shot, colour by coverage, then spread colour over every clear texel so mips never darken. */
  _shrink() {
    const px = TILE, { raw } = this, out = new Uint8Array(px * px * 4), big = px * SS
    const have = new Uint8Array(px * px)
    const mean = [0, 0, 0]
    let seen = 0
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const k = ((y * SS + j) * big + x * SS + i) * 4; if (raw[k + 3] > 127) { r += raw[k]; g += raw[k + 1]; b += raw[k + 2]; a++ } }
      const o = (y * px + x) * 4
      if (a) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; have[y * px + x] = 1; mean[0] += r; mean[1] += g; mean[2] += b; seen += a }
      out[o + 3] = Math.min(1, (a / (SS * SS)) * 1.5) * 255 // a leg half a texel wide must survive the alpha test
    }
    for (let pass = 0; pass < 6; pass++) {
      const add = []
      for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
        if (have[y * px + x]) continue
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy
          if (X < 0 || Y < 0 || X >= px || Y >= px || !have[Y * px + X]) continue
          add.push([y * px + x, Y * px + X]); break
        }
      }
      for (const [to, from] of add) out.set(out.subarray(from * 4, from * 4 + 3), to * 4)
      for (const [to] of add) have[to] = 1
    }
    if (seen) for (let i = 0; i < px * px; i++) if (!have[i]) for (let k = 0; k < 3; k++) out[i * 4 + k] = mean[k] / seen
    return out
  }

  /** Every tile taken, packed PER_SHEET to an array layer: WebGL2 promises only 256 layers. */
  texture() {
    const sheets = Math.ceil(this.tiles.length / PER_SHEET)
    const data = new Uint8Array(sheets * SHEET * SHEET * 4)
    this.tiles.forEach((tile, i) => {
      const cell = i % PER_SHEET, x = (cell % ACROSS) * TILE, y = Math.floor(cell / ACROSS) * TILE
      const at = Math.floor(i / PER_SHEET) * SHEET * SHEET
      for (let row = 0; row < TILE; row++) data.set(tile.subarray(row * TILE * 4, (row + 1) * TILE * 4), (at + (y + row) * SHEET + x) * 4)
    })
    const t = new THREE.DataArrayTexture(data, SHEET, SHEET, sheets)
    t.colorSpace = THREE.SRGBColorSpace
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.generateMipmaps = true
    t.needsUpdate = true
    return t
  }

  dispose() {
    this.rt.dispose()
    this.material.dispose()
  }
}

const orth = (v, a) => v.clone().addScaledVector(a, -v.dot(a)).normalize()

/** Photographs one species' parts, yielding between them; returns its table rows. `size` is its longest side and `tall` its height, both in file units. */
export function* buildSpecies(studio, geo, rig, size, tall, flatRatio) {
  const src = geo.attributes
  const n = src.position.count, p0 = new THREE.Vector3()
  const P = new Float32Array(n * 3)
  for (let v = 0; v < n; v++) p0.fromBufferAttribute(src.position, v).applyMatrix4(rig.square).toArray(P, v * 3)
  const position = new THREE.BufferAttribute(P, 3)
  const idx = geo.index.array
  const parts = partsOf(rig)
  const partOf = new Int16Array(rig.joints.length)
  parts.forEach((p, i) => p.joints.forEach((j) => { partOf[j] = i }))
  const share = parts.map(() => new Float32Array(n))
  const main = new Int16Array(n)
  for (let v = 0; v < n; v++) {
    for (let k = 0; k < 4; k++) { const w = src.skinWeight.getComponent(v, k); if (w > 0) share[partOf[src.skinIndex.getComponent(v, k)]][v] += w }
    main[v] = parts.reduce((b, _, i) => (share[i][v] > share[b][v] ? i : b), 0)
  }
  const rows = []
  const row = (A, jA, B, jB, ref, mode, rects, picture, len, bias) => {
    const r = new Float32Array(COLS * 4)
    r.set([A.x, A.y, A.z, jA, B.x, B.y, B.z, jB, ref.x, ref.y, ref.z, mode])
    rects.forEach((q, i) => r.set(q, 12 + i * 4))
    // The height rides as a share of the size, under the picture's whole number.
    r.set([picture + 0.99 * Math.min(1, tall / size), len, bias, size], 28)
    rows.push(r)
  }
  const cut = parts.map((_, i) => {
    const tri = []
    for (let t = 0; t < idx.length; t += 3) {
      const vs = [idx[t], idx[t + 1], idx[t + 2]]
      // The core keeps what it shares with its limbs, so no hole opens where one was cut away; a limb takes only its own, or its scraps would hide the core.
      if (vs.some((v) => main[v] === i || (parts[i].core && share[i][v] > 0.08))) tri.push(...vs)
    }
    const own = [...new Set(tri)]
    return { tri, own, ...(tri.length ? flatness(P, own) : { normal: null, ratio: 1 }) }
  })
  for (const [i, p] of parts.entries()) {
    const { tri, own, normal, ratio } = cut[i]
    if (!tri.length) continue
    // A wing is flat as a whole, whatever one piece of it measures.
    const flat = p.limb !== null ? parts.some((o, k) => o.limb === p.limb && cut[k].ratio < 0.4) : p.kind === 'round' && ratio < flatRatio
    const part = new THREE.BufferGeometry()
    part.setAttribute('position', position)
    part.setAttribute('uv', src.uv)
    part.setIndex(tri)
    let a = p.B.clone().sub(p.A)
    if (flat) { const q = a.clone().addScaledVector(normal, -a.dot(normal)); if (q.length() > 0.2 * a.length()) a = q }
    const len = p.B.distanceTo(p.A)
    a.normalize()
    // Depth only: a turning part hides what is behind its front surface, not behind its middle.
    const off = new THREE.Vector3(), c = new THREE.Vector3()
    for (const v of own) c.add(off.fromArray(P, v * 3))
    c.divideScalar(own.length)
    const isHead = p.kind === 'head'
    const ax = isHead ? new THREE.Vector3(0, 1, 0) : a
    const radii = own.map((v) => { off.fromArray(P, v * 3).sub(c); return off.addScaledVector(ax, -off.dot(ax)).length() }).sort((x, y) => x - y)
    const bias = p.order * 0.004 * size + (flat ? 0 : radii[Math.floor(radii.length * (isHead ? 0.75 : 0.5))])
    let picture = studio.tiles.length
    if (flat) {
      const nn = orth(normal, a)
      const rects = [studio.shoot(part, p.A, nn, a), studio.shoot(part, p.A, nn.clone().negate(), a)]
      row(p.A, p.jA, p.A.clone().add(a), p.jB, nn, FLAT, rects, picture, 1, bias)
    } else if (isHead) {
      // A head turns about its own upright, not its snout, from 8 sides, with its top and underside for steep views.
      const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(1, 0, 0), across = new THREE.Vector3().crossVectors(up, fwd)
      const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate(), o = new THREE.Vector3()
      for (const v of own) { off.fromArray(P, v * 3); lo.min(off); hi.max(off) }
      o.addVectors(lo, hi).multiplyScalar(0.5)
      let reach = 0
      for (const v of own) { off.fromArray(P, v * 3).sub(o); reach = Math.max(reach, Math.hypot(off.x, off.z)) }
      const rect = [lo.y - o.y, hi.y - o.y, -reach, reach]
      for (let k = 0; k < 8; k++) studio.shoot(part, o, fwd.clone().multiplyScalar(Math.cos((k * Math.PI) / 4)).addScaledVector(across, Math.sin((k * Math.PI) / 4)), up, rect)
      const top = o.clone().add(up)
      row(o, p.jA, top, p.jA, fwd, HEAD, [rect], picture, 1, bias)
      picture = studio.tiles.length
      const e = [studio.shoot(part, o, up, fwd), studio.shoot(part, o, up.clone().negate(), fwd)]
      row(o, p.jA, top, p.jA, fwd, HEAD_END, [...e, [-0.5, -0.5, 0, 0]], picture, 1, bias)
    } else {
      const ref = Math.abs(a.z) < 0.9 ? orth(new THREE.Vector3(0, 0, 1), a) : orth(new THREE.Vector3(1, 0, 0), a)
      const ref2 = new THREE.Vector3().crossVectors(a, ref)
      const rects = [ref, ref2, ref.clone().negate(), ref2.clone().negate()].map((d) => studio.shoot(part, p.A, d, a))
      row(p.A, p.jA, p.B, p.jB, ref, ROUND, rects, picture, len, bias)
      if (p.ends) {
        const up = Math.abs(a.y) < 0.8 ? orth(new THREE.Vector3(0, 1, 0), a) : orth(new THREE.Vector3(1, 0, 0), a)
        picture = studio.tiles.length
        const e = [studio.shoot(part, p.A, a, up), studio.shoot(part, p.A, a.clone().negate(), up)]
        row(p.A, p.jA, p.B, p.jB, up, END, [...e, [rects[0][0], rects[0][1], 0, 0]], picture, len, bias)
      }
    }
    part.dispose()
    yield
  }
  if (rows.length > QUADS) throw new Error(`marionettes: ${rows.length} quads, the shared mesh has ${QUADS}`)
  return rows
}

/** One clip of `asset` as bone poses (quaternion, then translation) from squared rest to squared pose: `{ data, frames, joints, seconds }`. */
export function bakePoses(asset, rig, clipName) {
  const clip = asset.clips.find((c) => c.name === clipName)
  if (!clip) throw new Error(`marionettes: no clip "${clipName}"`)
  const copies = new Map()
  const root = cloneBones(asset.root, copies)
  const bones = asset.skeleton.bones.map((b) => copies.get(b))
  const mixer = new THREE.AnimationMixer(root)
  mixer.clipAction(clip).play()
  const frames = Math.max(2, Math.round(clip.duration * POSE_FPS))
  const data = new Float32Array(frames * bones.length * 8)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), t = new THREE.Vector3(), s = new THREE.Vector3()
  // A shipped rig's root bone turns its body into the squared frame itself; the spider's does not, so its poses are turned after.
  const back = rig.square.clone().invert()
  for (let f = 0; f < frames; f++) {
    mixer.setTime((f / frames) * clip.duration)
    root.updateMatrixWorld(true)
    bones.forEach((b, j) => {
      m.multiplyMatrices(b.matrixWorld, asset.skeleton.boneInverses[j]).multiply(back)
      if (asset.extras === null) m.premultiply(rig.square)
      m.decompose(t, q, s)
      const o = (f * bones.length + j) * 8
      q.toArray(data, o)
      t.toArray(data, o + 4)
    })
  }
  mixer.uncacheRoot(root)
  return { data, frames, joints: bones.length, seconds: clip.duration }
}

// ---- the one pool ---------------------------------------------------------------------------------

const VERT = /* glsl */ `
  uniform highp sampler2D uPose;
  uniform highp sampler2D uTable;
  attribute vec4 aInstA;
  attribute float aKind;
  varying vec2 vMUv;
  flat varying float vMLayer;
  ${HEAD_EYE_DECL}
  vec4 mTexel( float i ) { int n = int( i + 0.5 ); return texelFetch( uPose, ivec2( n % ${POSE_W}, n / ${POSE_W} ), 0 ); }
  vec3 mRot( vec4 q, vec3 v ) { vec3 t = 2.0 * cross( q.xyz, v ); return v + q.w * t + cross( q.xyz, t ); }
  // The bone's pose this moment: aInstA = ( first texel, frames, frame position, joints ).
  void mBone( float j, out vec4 q, out vec3 t ) {
    float f0 = floor( aInstA.z ), f1 = mod( f0 + 1.0, aInstA.y ), u = aInstA.z - f0;
    float b0 = aInstA.x + ( f0 * aInstA.w + j ) * 2.0, b1 = aInstA.x + ( f1 * aInstA.w + j ) * 2.0;
    vec4 qa = mTexel( b0 ), qb = mTexel( b1 );
    q = normalize( mix( qa, dot( qa, qb ) < 0.0 ? - qb : qb, u ) );
    t = mix( mTexel( b0 + 1.0 ).xyz, mTexel( b1 + 1.0 ).xyz, u );
  }
  vec4 mRow( int c ) { return texelFetch( uTable, ivec2( c, int( aKind + 0.5 ) * ${QUADS} + int( position.z + 0.5 ) ), 0 ); }
`
const BODY = /* glsl */ `
  vec3 mFront = vec3( 0.0 );
  vec3 mP = vec3( 0.0 ), flatN = vec3( 0.0 );
  vMUv = vec2( 0.0 ); vMLayer = 0.0;
  vec4 m0 = mRow( 0 ), m1 = mRow( 1 ), m2 = mRow( 2 ), m7 = mRow( 7 );
  vec2 c = position.xy; // 0..1 across and along
  if ( m2.w > 0.5 ) {
    mat3 im = mat3( instanceMatrix );
    vec3 eye = ( ${HEAD_EYE_GLSL} - instanceMatrix[ 3 ].xyz ) * im / dot( im[ 0 ], im[ 0 ] ); // hers, in the creature's own frame
    vec4 qA, qB; vec3 tA, tB;
    mBone( m0.w, qA, tA );
    mBone( m1.w, qB, tB );
    vec3 A = mRot( qA, m0.xyz ) + tA, B = mRot( qB, m1.xyz ) + tB;
    vec4 r; vec3 n, up, right; float view = 0.0;
    if ( m2.w < 1.5 || m2.w > 4.5 ) { // ROUND and HEAD: runs down its bone, spun about it to face her
      vec3 ax = B - A; float len = length( ax ); ax /= max( len, 1e-5 );
      vec3 e = eye - 0.5 * ( A + B );
      vec3 r0 = mRot( qA, m2.xyz ); r0 = normalize( r0 - ax * dot( r0, ax ) );
      vec3 r1 = cross( ax, r0 );
      n = normalize( e - ax * dot( e, ax ) );
      vec2 az = vec2( dot( n, r0 ), dot( n, r1 ) );
      view = abs( az.x ) >= abs( az.y ) ? ( az.x > 0.0 ? 0.0 : 2.0 ) : ( az.y > 0.0 ? 1.0 : 3.0 );
      if ( m2.w > 4.5 ) { view = mod( floor( atan( az.y, az.x ) / 0.78539816 + 0.5 ) + 8.0, 8.0 ); r = mRow( 3 ); }
      else r = mRow( 3 + int( view ) );
      up = ax; right = cross( up, n );
      mP = A + up * mix( r.x, r.y, c.y ) * len / m7.y + right * mix( r.z, r.w, c.x );
      if ( m2.w > 4.5 && abs( dot( normalize( e ), ax ) ) > 0.75 ) mP = A;
    } else if ( m2.w < 2.5 || m2.w > 3.5 ) { // END and HEAD_END: the part seen end-on, square to its bone, which narrows to nothing from the side
      vec3 ax = normalize( B - A );
      vec3 e = normalize( eye - 0.5 * ( A + B ) );
      float f = dot( e, ax ); view = f >= 0.0 ? 0.0 : 1.0;
      n = f >= 0.0 ? ax : - ax;
      up = mRot( qA, m2.xyz ); up = normalize( up - ax * dot( up, ax ) ); right = cross( up, n );
      r = mRow( 3 + int( view ) );
      vec4 ln = mRow( 5 );
      mP = A + ax * mix( ln.x, ln.y, 0.5 + 0.3 * f ) + up * mix( r.x, r.y, c.y ) + right * mix( r.z, r.w, c.x );
      if ( abs( f ) < ( m2.w > 3.5 ? 0.75 : 0.35 ) ) mP = A;
    } else { // FLAT: stays at its bones' own angle, each edge on its own bone
      vec3 nA = mRot( qA, m2.xyz );
      view = dot( eye - A, nA ) >= 0.0 ? 0.0 : 1.0;
      r = mRow( 3 + int( view ) );
      vec3 up0 = m1.xyz - m0.xyz, n0 = view < 0.5 ? m2.xyz : - m2.xyz;
      vec3 rest = m0.xyz + up0 * mix( r.x, r.y, c.y ) + cross( up0, n0 ) * mix( r.z, r.w, c.x );
      mP = c.y < 0.5 ? mRot( qA, rest ) + tA : mRot( qB, rest ) + tB;
      flatN = view < 0.5 ? nA : - nA;
    }
    // Lit as one body: the normal depends on where the point is, not on whose part it is, so overlapping parts match and no seam shows.
    float tall = fract( m7.x ) / 0.99 * m7.w;
    vec3 mid = vec3( 0.0, tall * 0.5, 0.0 );
    objectNormal = normalize( normalize( eye - mid ) * 0.55 + ( mP - mid ) / vec3( m7.w, tall, m7.w ) * vec3( 1.6, 1.0, 1.6 ) + vec3( 0.0, 0.25, 0.0 ) + flatN * 0.7 );
    mFront = mP + normalize( eye - mP ) * m7.z;
    vec2 sz = vec2( r.w - r.z, r.y - r.x );
    float pic = floor( m7.x ) + view, cell = mod( pic, ${PER_SHEET}.0 );
    vec2 inTile = 0.5 + ( c - 0.5 ) * sz / max( sz.x, sz.y ) * ${((TILE - 2 * GUTTER) / TILE).toFixed(6)};
    vMUv = ( vec2( mod( cell, ${ACROSS}.0 ), floor( cell / ${ACROSS}.0 ) ) + inTile ) / ${ACROSS}.0;
    vMLayer = floor( pic / ${PER_SHEET}.0 );
  }
`
const FRAG_COMMON = /* glsl */ `
  uniform highp sampler2DArray uPics;
  varying vec2 vMUv;
  flat varying float vMLayer;
  vec4 mPicture() {
    vec2 dx = dFdx( vMUv ) * ${SHEET}.0, dy = dFdy( vMUv ) * ${SHEET}.0;
    float lod = 0.5 * log2( max( max( dot( dx, dx ), dot( dy, dy ) ), 1e-8 ) );
    return textureLod( uPics, vec3( vMUv, vMLayer ), clamp( lod, 0.0, ${MAX_LOD}.0 ) );
  }
`

/** Upload only the first `n` instances of an attribute. */
function sendFirst(attribute, n) {
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0, n * attribute.itemSize)
  attribute.needsUpdate = true
}

/** Every species' marionette in one InstancedMesh. `add` each species, `finish` once, then a frame is `begin`, a `put` a body, `end`. */
export class Marionettes {
  /** @param max  bodies drawn at once, all species together. */
  constructor(renderer, { max, flatRatio = 0.3 }) {
    this.max = max
    this.flatRatio = flatRatio
    this.studio = new Studio(renderer)
    this.kinds = [] // { rows, start, frames, joints, fps }
    this.poses = []
    this.texels = 0
    this.mesh = null
    this.n = 0
  }

  /** Photographs `asset` (puppet.js loadSkinnedAsset) and bakes its `clip`, yielding between parts so a caller can spread it over frames; returns the kind `put` takes. The asset may be disposed after. */
  * add(asset, clip) {
    const rig = rigOf(asset.skeleton.bones, asset.skeleton.boneInverses, asset.extras)
    const geo = asset.tiers[0]
    geo.computeBoundingBox()
    const box = geo.boundingBox.clone().applyMatrix4(rig.square)
    const tall = asset.extras === null ? box.max.y - box.min.y : asset.extras.height
    const size = Math.max(tall, asset.extras === null ? Math.max(box.max.x - box.min.x, box.max.z - box.min.z) : asset.extras.span)
    this.studio.wear(asset.map)
    const rows = yield* buildSpecies(this.studio, geo, rig, size, tall, this.flatRatio)
    const { data, frames, joints, seconds } = bakePoses(asset, rig, clip)
    this.poses.push(data)
    this.kinds.push({ rows, start: this.texels, frames, joints, fps: frames / seconds })
    this.texels += data.length / 4
    return this.kinds.length - 1
  }

  /** Builds the mesh, on the identity: the bodies' matrices are the world's. The caller adds it to the scene and may patch its material's lighting. */
  finish() {
    const { max } = this
    const table = new Float32Array(this.kinds.length * QUADS * COLS * 4)
    this.kinds.forEach((k, i) => k.rows.forEach((r, q) => table.set(r, (i * QUADS + q) * COLS * 4)))
    const float = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t }
    const pose = new Float32Array(POSE_W * Math.ceil(this.texels / POSE_W) * 4)
    this.poses.forEach((p, i) => pose.set(p, this.kinds[i].start * 4))
    this.poses = []
    this.textures = { uPose: float(pose, POSE_W, pose.length / 4 / POSE_W), uTable: float(table, COLS, this.kinds.length * QUADS), uPics: this.studio.texture() }
    this.pictures = this.studio.tiles.length
    this.studio.dispose()
    this.studio = null
    const g = new THREE.BufferGeometry(), pos = [], ix = []
    for (let q = 0; q < QUADS; q++) { pos.push(0, 0, q, 1, 0, q, 1, 1, q, 0, 1, q); const b = q * 4; ix.push(b, b + 1, b + 2, b, b + 2, b + 3) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    g.setIndex(ix)
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aInstA', this.a)
    g.setAttribute('aKind', this.k)
    const material = new THREE.MeshLambertMaterial({ alphaTest: 0.42, side: THREE.DoubleSide })
    material.onBeforeCompile = (s) => {
      for (const [name, value] of Object.entries(this.textures)) s.uniforms[name] = { value }
      bindHeadEye(s.uniforms)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <skinbase_vertex>', BODY).replace('#include <skinning_vertex>', 'transformed = mP;')
        // The include stays, for lighting.js to splice on.
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 mF = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( mFront, 1.0 );\ngl_Position.z = mF.z / mF.w * gl_Position.w;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_COMMON}`)
        .replace('#include <map_fragment>', 'diffuseColor *= mPicture();')
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;')
    }
    material.customProgramCacheKey = () => 'marionette'
    this.mesh = new THREE.InstancedMesh(g, material, max)
    this.mesh.name = 'marionettes'
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    // One mesh for bodies all round her: whoever calls `put` culls.
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.visible = false
  }

  begin() { this.n = 0 }

  /** Body of `kind` at `matrix`, `seconds` into its clip. */
  put(kind, matrix, seconds) {
    const i = this.n++
    if (i >= this.max) throw new Error('marionettes: the pool is full')
    const k = this.kinds[kind]
    this.mesh.setMatrixAt(i, matrix)
    this.a.setXYZW(i, k.start, k.frames, (seconds * k.fps) % k.frames, k.joints)
    this.k.setX(i, kind)
  }

  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (this.n > 0) for (const a of [this.mesh.instanceMatrix, this.a, this.k]) sendFirst(a, this.n)
  }

  dispose() {
    if (this.studio) this.studio.dispose()
    if (!this.mesh) return
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
    for (const t of Object.values(this.textures)) t.dispose()
  }
}
