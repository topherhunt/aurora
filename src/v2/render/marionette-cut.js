// Cuts a creature into its marionette (marionettes.js, design/56-marionettes.md): which bones make which quad, a photograph of each part, and its clips as bone poses, packed into the one file a species ships as. Only the baker (tools/marionettes/) and the gate load this; the game reads the files.
import THREE from '../../three-instance.js'
import { cloneBones } from './puppet.js'
import { ACROSS, BUMP, COLS, END, FLAT, GUTTER, HEAD, HEAD_END, PANEL, QUADS, ROUND, TILE } from './marionettes.js'

const SS = 4 // supersampling of the photographs
// Averages are taken in linear light, by table from the photograph's bytes.
const LINEAR = Float64Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
const toByte = (l) => Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055))
const MOSTLY = 0.25 // the share of a picture's outline its outside must fill for the inside to be painted over and not left out
const REACH = 0.3 // of a part's length, how far its picture may run up past its joint
const CORE_HOLD = 0.25 // the torso's share of a vertex past which it is flank, not leg
const FLAT_RATIO = 0.3 // thinnest spread over the middle one, under which a part is one flat quad
// How end-on the torso must be seen before its rump or chest picture shows: the cosine of the angle off its axis.
const END_FROM = 0.9
// Poses a second. The shader blends between frames, so only a quick clip needs the finer grain.
const FPS = 24, SLOW_FPS = 12, SLOW_S = 1.5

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
  // No shipper lists the wings: a chain runs down wing bones until they end, or fork into fingers.
  const isWing = (j) => j.name.startsWith('Wing')
  const wings = []
  const kids = (of) => joints.filter((j) => isWing(j) && joints[j.parent] === of)
  for (const j of joints) {
    if (!isWing(j) || (j.parent >= 0 && isWing(joints[j.parent]))) continue
    const chain = [j]
    let next = kids(j)
    while (next.length === 1) { chain.push(next[0]); next = kids(chain.at(-1)) }
    if (next.some((f) => kids(f).length)) throw new Error(`marionettes: a finger of the wing "${j.name}" has a second bone`)
    if (next.length && chain.length !== 4) throw new Error(`marionettes: the fingered wing "${j.name}" is not a root, arm, forearm and hand`)
    wings.push({ chain: chain.map((b) => b.name), fingers: next.map((b) => b.name) })
  }
  return { joints, square, ...groups, wings, squats: extras?.squats === true }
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
    parts.push({ name, joints: joints.map((n) => ix.get(n)), A, jA: ix.get(joints[0]), B, jB: ix.get(jB ?? last), kind: 'round', order: 1, ends: false, core: false, limb: null, flanked: false, ...opt })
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
  legs.forEach((c, i) => chain(`leg${i}.`, c, c.length === 4 && legs.length >= 6 ? [0, 2] : c.length > 1 ? [0, 1] : [0], { order: 1.5, flanked: legs.length >= 4 && !rig.squats }))
  arms.forEach((c, i) => chain(`arm${i}.`, c, c.length > 1 ? [0, 1] : [0], { order: 2 }))
  wings.forEach(({ chain: c, fingers }, i) => {
    if (fingers.length) add(`wing${i}`, [...c, ...fingers], null, null, { kind: 'fan', order: 0.5 })
    else chain(`wing${i}.`, c, c.map((_, k) => k), { kind: 'flat', order: 0.5, limb: `wing${i}` }, true)
  })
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

/** The rectangle [t0, t1, s0, s1], along up and right, that `geometry` fills seen along -n about origin `o`. */
function rectOf(geometry, o, n, up) {
  const right = new THREE.Vector3().crossVectors(up, n), P = geometry.attributes.position.array, p = new THREE.Vector3()
  const rect = [Infinity, -Infinity, Infinity, -Infinity]
  for (const v of geometry.index.array) {
    p.fromArray(P, v * 3).sub(o)
    const t = p.dot(up), s = p.dot(right)
    rect[0] = Math.min(rect[0], t); rect[1] = Math.max(rect[1], t); rect[2] = Math.min(rect[2], s); rect[3] = Math.max(rect[3], s)
  }
  return rect
}

/** Takes no pictures, only counts them, so the gate can cut a creature without a GPU. */
export class BlindStudio {
  /** `coats`: how many it counts for. */
  constructor(coats = 1) {
    this.tiles = []
    this.coats = new Array(coats).fill(null)
  }

  put() {}

  shoot(geometry, o, n, up, rect = rectOf(geometry, o, n, up)) {
    this.tiles.push(null)
    return rect
  }
}

export class Studio {
  constructor(renderer) {
    this.r = renderer
    this.tiles = []
    this.bumps = []
    this.coats = []
    this.rt = new THREE.WebGLRenderTarget(TILE * SS, TILE * SS, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: false })
    this.scene = new THREE.Scene()
    this.material = new THREE.MeshBasicMaterial({ toneMapped: false })
    // Which way the surface faces, in the picture's own frame: right, up, toward the viewer.
    this.facingRt = new THREE.WebGLRenderTarget(TILE * SS, TILE * SS, { generateMipmaps: false })
    this.facing = new THREE.MeshNormalMaterial({ toneMapped: false })
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material)
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
    this.raw = new Uint8Array((TILE * SS) ** 2 * 4)
    this.whole = new Uint8Array(this.raw.length)
  }

  /** The coats `cut` photographs, the plain one first. */
  wear(coats) {
    this.coats = coats
    this.put(0)
  }

  put(k) {
    this.material.map = this.coats[k]
    this.material.needsUpdate = true
  }

  /** One picture of `geometry` looking along -n with `up` upward, about origin `o`: pushes a tile, returns its rectangle. Its outline is all of the part, but only a `thin` one shows its back faces: elsewhere they are the inside of a body cut open (a rump's skin seen through the chest), and take their colour from the outside next to them, or are left out of a picture that is mostly they. */
  shoot(geometry, o, n, up, rect = rectOf(geometry, o, n, up), thin = false) {
    const right = new THREE.Vector3().crossVectors(up, n)
    // Square texels: the rectangle sits centred inside the gutter, and the shader reads only its share.
    const half = (Math.max(rect[1] - rect[0], rect[3] - rect[2]) / 2) * (TILE / (TILE - 2 * GUTTER))
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, 40)
    cam.position.copy(o).addScaledVector(up, (rect[0] + rect[1]) / 2).addScaledVector(right, (rect[2] + rect[3]) / 2).addScaledVector(n, 20)
    cam.matrixAutoUpdate = false
    cam.matrix.makeBasis(right, up, n).setPosition(cam.position)
    cam.updateMatrixWorld(true)
    this.mesh.geometry = geometry
    this._photograph(this.rt, this.material, cam, THREE.DoubleSide, this.whole)
    const side = thin ? THREE.DoubleSide : THREE.FrontSide
    this._photograph(this.rt, this.material, cam, side, this.raw)
    let out = 0, all = 0
    for (let i = 3; i < this.raw.length; i += 4) { if (this.raw[i] > 127) out++; if (this.whole[i] > 127) all++ }
    if (out < MOSTLY * all) this.whole.set(this.raw)
    this.tiles.push(this._shrink())
    this._photograph(this.facingRt, this.facing, cam, side, this.raw)
    this.bumps.push(this._shrinkFacing())
    return rect
  }

  _photograph(rt, material, cam, side, into) {
    const { r } = this
    material.side = side
    this.mesh.material = material
    r.setRenderTarget(rt)
    r.setClearColor(0, 0)
    r.clear()
    r.render(this.scene, cam)
    r.readRenderTargetPixels(rt, 0, 0, TILE * SS, TILE * SS, into)
  }

  /** The facing shot box-filtered, spread as the colours are: a tile of (right, up) as bytes, 128 for none; toward the viewer is what is left of a unit length. */
  _shrinkFacing() {
    const { raw } = this, px = TILE / BUMP, step = SS * BUMP, big = TILE * SS, out = new Uint8Array(px * px * 4), have = new Uint8Array(px * px)
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const sum = [0, 0, 0]
      let a = 0
      for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) { const k = ((y * step + j) * big + x * step + i) * 4; if (raw[k + 3] > 127) { for (let c = 0; c < 3; c++) sum[c] += raw[k + c] / 127.5 - 1; a++ } }
      if (!a) continue
      const len = Math.hypot(...sum) || 1
      for (let c = 0; c < 2; c++) out[(y * px + x) * 4 + c] = Math.round((sum[c] / len) * 127 + 128)
      have[y * px + x] = 1
    }
    return spread(out, have, px, [128, 128, 0])
  }

  /** Box-filter the supersampled shot in linear light, colour by coverage, then spread colour over every clear texel so mips never darken. */
  _shrink() {
    const px = TILE, { raw, whole } = this, out = new Uint8Array(px * px * 4), big = px * SS
    const have = new Uint8Array(px * px)
    const mean = [0, 0, 0]
    let seen = 0
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      let r = 0, g = 0, b = 0, a = 0, covered = 0
      for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const k = ((y * SS + j) * big + x * SS + i) * 4; if (whole[k + 3] > 127) covered++; if (raw[k + 3] > 127) { r += LINEAR[raw[k]]; g += LINEAR[raw[k + 1]]; b += LINEAR[raw[k + 2]]; a++ } }
      const o = (y * px + x) * 4
      if (a) { out[o] = toByte(r / a); out[o + 1] = toByte(g / a); out[o + 2] = toByte(b / a); have[y * px + x] = 1; mean[0] += r; mean[1] += g; mean[2] += b; seen += a }
      out[o + 3] = Math.min(1, (covered / (SS * SS)) * 1.5) * 255 // a leg half a texel wide must survive the alpha test
    }
    return spread(out, have, px, seen ? mean.map((c) => toByte(c / seen)) : [0, 0, 0])
  }

  /** Every tile as one image for the file, ACROSS to a row and as the array layers hold them (row 0 is the bottom of a view): colour on the left half, coverage as grey on the right, since a lossy image spoils the colour under a clear texel; under them the facing tiles at their own size, right and then up, each as grey. */
  sheet() {
    const w = ACROSS * TILE, h = Math.ceil(this.tiles.length / ACROSS) * TILE, px = TILE / BUMP, data = new Uint8ClampedArray(w * 2 * (h + h / BUMP) * 4).fill(255)
    this.tiles.forEach((tile, i) => {
      const x0 = (i % ACROSS) * TILE, y0 = Math.floor(i / ACROSS) * TILE
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
        const from = (y * TILE + x) * 4, to = ((y0 + y) * w * 2 + x0 + x) * 4
        for (let k = 0; k < 3; k++) { data[to + k] = tile[from + k]; data[to + w * 4 + k] = tile[from + 3] }
      }
      for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
        const from = (y * px + x) * 4, to = ((h + y0 / BUMP + y) * w * 2 + x0 / BUMP + x) * 4
        for (let k = 0; k < 3; k++) { data[to + k] = this.bumps[i][from]; data[to + (w / BUMP) * 4 + k] = this.bumps[i][from + 1] }
      }
    })
    return new ImageData(data, w * 2, h + h / BUMP)
  }

  dispose() {
    this.rt.dispose()
    this.facingRt.dispose()
    this.material.dispose()
    this.facing.dispose()
  }
}

/** Spreads `px` square `out`'s colour from the texels it `have`s over the clear ones, `rest` past that, so mips never blend toward nothing. */
function spread(out, have, px, rest) {
  for (let pass = 0; pass < px / 2; pass++) {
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
  for (let i = 0; i < px * px; i++) if (!have[i]) out.set(rest, i * 4)
  return out
}

const orth = (v, a) => v.clone().addScaledVector(a, -v.dot(a)).normalize()

/**
 * A fingered wing as panels of membrane, each a quad in the rest pose whose corners ride their own bones, so neighbours share an edge and the wing folds without tearing: one between each two fingers, one from the last finger to the elbow, one at the shoulder. Each is `{ corners: [{ at, j } x 4], normal }`.
 */
function panelsOf(rig, part, P, own, bone) {
  const [root, arm, fore, hand, ...rest] = part.joints
  const fingers = [hand, ...rest]
  const V = (v) => new THREE.Vector3().fromArray(P, v * 3)
  const S = rig.joints[arm].at, E = rig.joints[fore].at, W = rig.joints[hand].at
  const far = (verts, score) => verts.reduce((b, v) => (score(V(v)) > score(V(b)) ? v : b))
  const of = (...js) => own.filter((v) => js.includes(bone[v]))
  const tips = fingers.map((j) => ({ at: V(far(of(j), (p) => p.distanceTo(W))).sub(W).multiplyScalar(1.04).add(W), j }))
  // Where the membrane meets her flank: the furthest the shoulder's skin reaches back from the arm.
  const along = E.clone().sub(S).normalize(), back = orth(tips.at(-1).at.clone().sub(E), along)
  const flank = far(of(root, arm), (p) => p.sub(S).dot(back))
  const R = { at: V(flank), j: bone[flank] }
  // The leading edge, shoulder to first tip, pushed out to cover the arm's thickness and the bow of the first finger.
  const line = [S, E, W, tips[0].at], skin = [[arm], [fore], [hand]]
  const flat = new THREE.Vector3().crossVectors(tips[0].at.clone().sub(S), tips.at(-1).at.clone().sub(S)).normalize()
  const outs = skin.map((js, i) => {
    const out = new THREE.Vector3().crossVectors(line[i + 1].clone().sub(line[i]), flat).normalize()
    if (out.dot(R.at.clone().add(tips.at(-1).at).multiplyScalar(0.5).sub(line[i])) > 0) out.negate()
    return { out, bow: Math.max(0, ...of(...js).map((v) => V(v).sub(line[i]).dot(out))) }
  })
  const [s, e, w, t] = line.map((at, i) => {
    const a = outs[Math.max(0, i - 1)], b = outs[Math.min(2, i)]
    return at.clone().addScaledVector(a.out.clone().add(b.out).normalize(), Math.max(a.bow, b.bow))
  })
  tips[0].at = t
  const panel = (...corners) => {
    const [a, b, c, d] = corners.map((k) => k.at)
    return { corners, normal: new THREE.Vector3().crossVectors(c.clone().sub(a), d.clone().sub(b)).normalize() }
  }
  const panels = tips.slice(1).map((tip, i) => panel({ at: w, j: fingers[i] }, { at: w, j: fingers[i + 1] }, tip, tips[i]))
  panels.push(panel({ at: e, j: fore }, R, tips.at(-1), { at: w, j: fingers.at(-1) }))
  panels.push(panel({ at: s, j: arm }, { at: S, j: root }, R, { at: e, j: fore }))
  return panels
}

/** Photographs one species' parts; returns its table rows. `size` is its longest side, in file units. */
/** One quad's row of the table, as marionettes.js's shader reads it. */
function rowOf(A, jA, B, jB, ref, mode, rects, picture, len, bias) {
  const r = new Float32Array(COLS * 4)
  r.set([A.x, A.y, A.z, jA, B.x, B.y, B.z, jB, ref.x, ref.y, ref.z, mode])
  rects.forEach((q, i) => r.set(q, 12 + i * 4))
  r.set([picture, len, bias, 0], 28)
  return r
}

function buildSpecies(studio, geo, rig, size) {
  const src = geo.attributes
  const n = src.position.count, p0 = new THREE.Vector3()
  const P = new Float32Array(n * 3)
  for (let v = 0; v < n; v++) p0.fromBufferAttribute(src.position, v).applyMatrix4(rig.square).toArray(P, v * 3)
  const position = new THREE.BufferAttribute(P, 3)
  const N = new Float32Array(n * 3), turn = new THREE.Matrix3().setFromMatrix4(rig.square)
  for (let v = 0; v < n; v++) p0.fromBufferAttribute(src.normal, v).applyMatrix3(turn).toArray(N, v * 3)
  const facing = new THREE.BufferAttribute(N, 3)
  const idx = geo.index.array
  const parts = partsOf(rig)
  const partOf = new Int16Array(rig.joints.length)
  parts.forEach((p, i) => p.joints.forEach((j) => { partOf[j] = i }))
  const share = parts.map(() => new Float32Array(n))
  const main = new Int16Array(n), bone = new Int16Array(n)
  for (let v = 0; v < n; v++) {
    for (let k = 0; k < 4; k++) { const w = src.skinWeight.getComponent(v, k); if (w > 0) share[partOf[src.skinIndex.getComponent(v, k)]][v] += w }
    main[v] = parts.reduce((b, _, i) => (share[i][v] > share[b][v] ? i : b), 0)
    const k = [0, 1, 2, 3].reduce((b, c) => (src.skinWeight.getComponent(v, c) > src.skinWeight.getComponent(v, b) ? c : b))
    bone[v] = src.skinIndex.getComponent(v, k)
  }
  const core = parts.findIndex((p) => p.core)
  // The bones a limb hangs on the core by: its first, and any that starts at the same spot.
  const hung = rig.joints.map((j, b) => {
    const p = parts[partOf[b]]
    let up = p.joints[0]
    while (up >= 0 && parts[partOf[up]] === p) up = rig.joints[up].parent
    return up >= 0 && partOf[up] === core && j.at.distanceTo(p.A) < 1e-3
  })
  // How far a vertex lies up past the joint a part hangs from, as a share of the part's length.
  const past = (p, v) => { const a = p.B.clone().sub(p.A); return -p0.fromArray(P, v * 3).sub(p.A).dot(a) / a.lengthSq() }
  // The parts between each part and the root.
  const above = parts.map((p, i) => { const set = new Set(); for (let j = p.joints[0]; j >= 0; j = rig.joints[j].parent) if (partOf[j] !== i) set.add(partOf[j]); return set })
  const rows = []
  const row = (...cells) => rows.push(rowOf(...cells))
  const cut = parts.map((p, i) => {
    const tri = []
    for (let t = 0; t < idx.length; t += 3) {
      const vs = [idx[t], idx[t + 1], idx[t + 2]]
      // The core keeps what it shares with the limbs hung on it, so no hole opens where one was cut away -- but nothing further down one, or it would wear a foot that never moves. Skin across a joint goes to the pieces on both sides, but not to the lower one where it lies far up past the joint, nor to a leg where it is the flank of a four-legged body: they would swing it out of the body.
      if (vs.some((v) => main[v] === i || (i === core && share[i][v] > 0.08 && hung[bone[v]])) && !vs.some((v) => (p.flanked && share[core][v] > CORE_HOLD) || (above[i].has(main[v]) && past(p, v) > REACH))) tri.push(...vs)
    }
    const own = [...new Set(tri)]
    return { tri, own, ...(tri.length ? flatness(P, own) : { normal: null, ratio: 1 }) }
  })
  for (const [i, p] of parts.entries()) {
    const { tri, own, normal, ratio } = cut[i]
    if (!tri.length) continue
    // A wing is flat as a whole, whatever one piece of it measures.
    const flat = p.limb !== null ? parts.some((o, k) => o.limb === p.limb && cut[k].ratio < 0.4) : p.kind === 'round' && ratio < FLAT_RATIO
    const part = new THREE.BufferGeometry()
    part.setAttribute('position', position)
    part.setAttribute('normal', facing)
    part.setAttribute('uv', src.uv)
    part.setIndex(tri)
    if (p.kind === 'fan') {
      for (const { corners, normal } of panelsOf(rig, p, P, own, bone)) {
        const [o] = corners, up = corners[2].at.clone().sub(corners[1].at).add(corners[3].at).sub(o.at)
        const u = orth(up, normal), right = new THREE.Vector3().crossVectors(u, normal)
        const ts = corners.map((c) => c.at.clone().sub(o.at).dot(u)), ss = corners.map((c) => c.at.clone().sub(o.at).dot(right))
        const rect = [Math.min(...ts), Math.max(...ts), Math.min(...ss), Math.max(...ss)]
        const picture = studio.tiles.length
        studio.shoot(part, o.at, normal, u, rect, true)
        studio.shoot(part, o.at, normal.clone().negate(), u, [rect[0], rect[1], -rect[3], -rect[2]], true)
        const [c0, c1, c2, c3] = corners
        row(c0.at, c0.j, c1.at, c1.j, normal, PANEL, [[...c2.at, c2.j], [...c3.at, c3.j], [...u, 0], rect], picture, 1, p.order * 0.004 * size)
      }
      part.dispose()
      continue
    }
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
      const rects = [nn, nn.clone().negate()].map((d) => studio.shoot(part, p.A, d, a, undefined, true))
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
      row(o, p.jA, top, p.jA, fwd, HEAD_END, [...e, [0, 0, 0, 0]], picture, 1, bias)
    } else {
      const ref = Math.abs(a.z) < 0.9 ? orth(new THREE.Vector3(0, 0, 1), a) : orth(new THREE.Vector3(1, 0, 0), a)
      const ref2 = new THREE.Vector3().crossVectors(a, ref)
      const rects = [ref, ref2, ref.clone().negate(), ref2.clone().negate()].map((d) => studio.shoot(part, p.A, d, a))
      row(p.A, p.jA, p.B, p.jB, ref, ROUND, rects, picture, len, bias)
      if (p.ends) {
        const up = Math.abs(a.y) < 0.8 ? orth(new THREE.Vector3(0, 1, 0), a) : orth(new THREE.Vector3(1, 0, 0), a)
        picture = studio.tiles.length
        const e = [studio.shoot(part, p.A, a, up), studio.shoot(part, p.A, a.clone().negate(), up)]
        row(p.A, p.jA, p.B, p.jB, up, END, [...e, [rects[0][0], rects[0][1], END_FROM, 0]], picture, len, bias)
      }
    }
    part.dispose()
  }
  if (rows.length > QUADS) throw new Error(`marionettes: ${rows.length} quads, the shared mesh has ${QUADS}`)
  return rows
}

/** One clip of `asset` as poses of its bones `js` (quaternion, then translation) from squared rest to squared pose: `{ data, frames, seconds }`. The last frame is the clip's last instant. */
export function bakePoses(asset, rig, name, js) {
  const clip = asset.clips.find((c) => c.name === name)
  if (!clip) throw new Error(`marionettes: no clip "${name}"`)
  const copies = new Map()
  const root = cloneBones(asset.root, copies)
  const bones = asset.skeleton.bones.map((b) => copies.get(b))
  const mixer = new THREE.AnimationMixer(root), action = mixer.clipAction(clip)
  action.setLoop(THREE.LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  const steps = Math.max(2, Math.round(clip.duration * (clip.duration > SLOW_S ? SLOW_FPS : FPS)))
  const frames = steps + 1
  const data = new Float32Array(frames * js.length * 8)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), t = new THREE.Vector3(), s = new THREE.Vector3()
  // A shipped rig's root bone turns its body into the squared frame itself; the spider's does not, so its poses are turned after.
  const back = rig.square.clone().invert()
  for (let f = 0; f < frames; f++) {
    mixer.setTime((f / steps) * clip.duration)
    root.updateMatrixWorld(true)
    js.forEach((j, i) => {
      m.multiplyMatrices(bones[j].matrixWorld, asset.skeleton.boneInverses[j]).multiply(back)
      if (asset.extras === null) m.premultiply(rig.square)
      m.decompose(t, q, s)
      const o = (f * js.length + i) * 8
      q.toArray(data, o)
      t.toArray(data, o + 4)
    })
  }
  mixer.uncacheRoot(root)
  return { data, frames, seconds: clip.duration }
}

// Where a row names a bone. A PANEL names two more.
const jointCells = (r) => (r[11] === PANEL ? [3, 7, 15, 19] : [3, 7])

// A still body's two views are each cut into this many pieces along it and across, so a picture holds a third of its length and not all of it.
const STILL_ALONG = 3, STILL_ACROSS = 2

/** The rows of a body with no bones, facing +X with its feet at 0: its profile stood up its middle and its plan laid through it at mid height, each seen from both sides. */
function stillRows(studio, geo) {
  const { min, max } = geo.boundingBox, mid = min.clone().add(max).multiplyScalar(0.5)
  const ahead = new THREE.Vector3(1, 0, 0), tip = mid.clone().add(ahead), rows = []
  for (const n of [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)]) {
    const long = (max.x - min.x) / STILL_ALONG, wide = (n.z ? max.y - min.y : max.z - min.z) / STILL_ACROSS
    for (let i = 0; i < STILL_ALONG; i++) for (let j = 0; j < STILL_ACROSS; j++) {
      const t = (i - STILL_ALONG / 2) * long, s = (j - STILL_ACROSS / 2) * wide, picture = studio.tiles.length
      const rects = [studio.shoot(geo, mid, n, ahead, [t, t + long, s, s + wide], true), studio.shoot(geo, mid, n.clone().negate(), ahead, [t, t + long, -s - wide, -s], true)]
      rows.push(rowOf(mid, 0, tip, 0, n, FLAT, rects, picture, 1, 0))
    }
  }
  return rows
}

/** What `cut` makes of a body with no bones: one joint that never moves, in one clip, `still`. */
function cutStill(geo, studio) {
  const list = stillRows(studio, geo), rows = new Float32Array(list.length * COLS * 4)
  list.forEach((r, i) => rows.set(r, i * COLS * 4))
  const poses = Uint16Array.from([0, 0, 0, 1, 0, 0, 0, 0], (v) => THREE.DataUtils.toHalfFloat(v))
  return { head: { rows: list.length, joints: 1, texels: 2, pictures: studio.tiles.length, skins: 1, clips: [{ name: 'still', start: 0, frames: 1, seconds: 1 }] }, rows, poses }
}

/** `asset` (puppet.js loadSkinnedAsset, or `skeleton` null for a body with no bones) cut up before `studio`: `{ head, rows, poses }` of the file marionettes.js `parse` reads, its pictures left in the studio: a set of them for each of the studio's coats (`Studio.wear`), one after another. Every clip is baked; only the bones the rows hang on are kept. */
export function cut(asset, studio) {
  const geo = asset.tiers[0]
  geo.computeBoundingBox()
  if (asset.skeleton === null) return cutStill(geo, studio)
  const rig = rigOf(asset.skeleton.bones, asset.skeleton.boneInverses, asset.extras)
  const box = geo.boundingBox.clone().applyMatrix4(rig.square)
  const tall = asset.extras === null ? box.max.y - box.min.y : asset.extras.height
  const size = Math.max(tall, asset.extras === null ? Math.max(box.max.x - box.min.x, box.max.z - box.min.z) : asset.extras.span)
  const list = buildSpecies(studio, geo, rig, size), one = studio.tiles.length
  for (let k = 1; k < studio.coats.length; k++) { studio.put(k); buildSpecies(studio, geo, rig, size) }
  if (studio.tiles.length !== one * studio.coats.length) throw new Error('marionettes: a coat took a different number of pictures')
  const js = [...new Set(list.flatMap((r) => jointCells(r).map((c) => r[c])))].sort((a, b) => a - b)
  for (const r of list) for (const c of jointCells(r)) r[c] = js.indexOf(r[c])
  let start = 0
  const baked = asset.clips.map(({ name }) => {
    const { data, frames, seconds } = bakePoses(asset, rig, name, js)
    const clip = { name, start, frames, seconds }
    start += data.length / 4
    return { clip, data }
  })
  const rows = new Float32Array(list.length * COLS * 4), poses = new Uint16Array(start * 4)
  list.forEach((r, i) => rows.set(r, i * COLS * 4))
  for (const { clip, data } of baked) for (let i = 0; i < data.length; i++) poses[clip.start * 4 + i] = THREE.DataUtils.toHalfFloat(data[i])
  return { head: { rows: list.length, joints: js.length, texels: start, pictures: studio.tiles.length, skins: studio.coats.length, clips: baked.map((b) => b.clip) }, rows, poses }
}

/** The file's bytes; `skin` is the hash of the texture its pictures were taken from, `webp` the studio's sheet as WebP bytes. */
export function pack({ head, rows, poses }, skin, webp) {
  let json = JSON.stringify({ ...head, skin })
  json = json.padEnd(json.length + ((4 - (json.length % 4)) % 4))
  const text = new TextEncoder().encode(json)
  const parts = [new Uint8Array(new Uint32Array([text.length]).buffer), text, new Uint8Array(rows.buffer), new Uint8Array(poses.buffer), webp]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
