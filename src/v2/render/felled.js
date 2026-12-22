// Cut trees on screen: felled, lying, loaded, rising or slid trees at any angle and scale, stumps with pale ringed tops, and chop marks (src/v2/felling.js owns the numbers).
//
// Draw cost: per variant one InstancedMesh for the trees within `NEAR_M` and one for stumps, one shared by every cut end and stump top, one for marks; each is hidden while it holds nothing. Past `NEAR_M` a tree is an axial card of the shared pool (litter-cards.js), the standing tree's own far picture cropped at the cut and laid along the trunk, so it costs no draw at any angle. Nothing here rides the trees' arena: a felled tree is a handful, and the arena's tiers are the standing wood's.
//
// THE CLIPPED FOOT. The bank's tree is modelled with its trunk running below the ground; a felled tree's mesh is the same geometry with every vertex under the cut plane lifted onto it (`aFeltCut`), so the sunk trunk collapses to a ring and the pale cap closes it. A stump is the bank's bark triangles with every vertex above the cut pushed down onto it.
//
// Call order each frame: `begin(camera)`, any number of `tree`, `stump`, `marks`, then `end()`.

import THREE from '../../three-instance.js'
import { createPropMaterial } from '../../material.js'
import { LAYER, TEX_SIZE } from '../../textures.js'
import { PropArena } from './prop-arena.js'
import { STUMP_H, box, radiusAt } from '../felling.js'

const NEAR_M = 40
const CAP_SIDES = 12
// The tree a card's picture is cut for: the size that rides sleighs. The cut is the same height on every tree, so a big one's card shows a few per cent less trunk than it has.
const PICTURE_SCALE = 0.3
const MARK_SIDES = 9

const m4 = new THREE.Matrix4()
const v3 = new THREE.Vector3()
const q4 = new THREE.Quaternion()
const q5 = new THREE.Quaternion()
const s3 = new THREE.Vector3()
const color = new THREE.Color()
const Y = new THREE.Vector3(0, 1, 0)
// A card runs along its own -Z; this lays that along the trunk.
const ALONG = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)
const lower = new THREE.Matrix4()
const stretchM = new THREE.Matrix4()
const axis = new THREE.Vector3()
const out = new THREE.Vector3()
const side = new THREE.Vector3()

/** `mode` 'floor' lifts vertices under the cut onto it, drawn in to the trunk's radius there (the root flare would lie round it as a star), 'ceil' pushes those over it down. `aFeltCut` is the cut's height and that radius, in the unscaled model. Wraps whatever the prop material already compiles. */
function clipMaterial(material, mode) {
  const prior = material.onBeforeCompile
  const clip = mode === 'floor'
    ? 'if ( transformed.y < aFeltCut.x ) { transformed.xz *= min( 1.0, aFeltCut.y / max( length( transformed.xz ), 1e-4 ) ); transformed.y = aFeltCut.x; }'
    : 'transformed.y = min( transformed.y, aFeltCut.x );'
  material.onBeforeCompile = (shader, renderer) => {
    prior(shader, renderer)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFeltCut;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n  ${clip}`)
  }
  const key = material.customProgramCacheKey
  material.customProgramCacheKey = () => `${key.call(material)}-felt-${mode}`
  return material
}

/**
 * The standing tree's far picture `src` (TEX_SIZE square, top row first) cut off `cut` metres up and laid on its side into `dst`: the cut end at the left, the tip at the right. `card` is the frame the picture was taken in, `{ width, height, sink }` metres.
 */
export function layPicture(src, dst, card, cut) {
  const n = TEX_SIZE
  const top = card.height - card.sink
  if (!(cut > 0 && cut < top)) throw new Error(`Felled: a picture ${top} m tall cannot be cut at ${cut}`)
  for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
    const up = cut + ((col + 0.5) / n) * (top - cut)
    const y = Math.min(n - 1, Math.max(0, ((top - up) / card.height) * n - 0.5))
    const y0 = Math.floor(y), y1 = Math.min(n - 1, y0 + 1), f = y - y0
    const a = (y0 * n + row) * 4, b = (y1 * n + row) * 4, o = (row * n + col) * 4
    // Colour weighted by alpha, so the clear texels round a bough lend it none of theirs.
    const wa = src[a + 3] * (1 - f), wb = src[b + 3] * f, w = wa + wb
    for (let c = 0; c < 3; c++) dst[o + c] = w > 0 ? (src[a + c] * wa + src[b + c] * wb) / w : src[a + c]
    dst[o + 3] = w
  }
}

function derive(source, keepTriangle) {
  const geo = new THREE.BufferGeometry()
  for (const [name, attr] of Object.entries(source.attributes)) geo.setAttribute(name, attr)
  const index = source.index.array
  const layer = source.attributes.texLayer.array
  const kept = []
  for (let i = 0; i < index.length; i += 3) if (keepTriangle(layer[index[i]])) kept.push(index[i], index[i + 1], index[i + 2])
  geo.setIndex(kept)
  return geo
}

const instanced = (geometry, material, capacity, name) => {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.count = 0
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

const withCut = (geometry, capacity) => {
  const cut = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2)
  cut.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('aFeltCut', cut)
  return cut
}

/** A disc of CAP_SIDES sectors and four rings, unit radius, facing +y, with the rings in its vertex colours. */
function capGeometry() {
  const rings = [1, 0.78, 0.56, 0.34, 0.12]
  const tones = [0.62, 1.0, 0.7, 1.0, 0.8]
  const pos = [], nor = [], uv = [], layer = [], col = []
  const vertex = (r, a, tone) => {
    pos.push(Math.cos(a) * r, 0, Math.sin(a) * r)
    nor.push(0, 1, 0)
    uv.push(Math.cos(a) * r * 0.5 + 0.5, Math.sin(a) * r * 0.5 + 0.5)
    layer.push(LAYER.TIMBER_HEWN)
    col.push(0.95 * tone, 0.8 * tone, 0.55 * tone)
  }
  const index = []
  for (let r = 0; r < rings.length; r++) for (let s = 0; s < CAP_SIDES; s++) vertex(rings[r], (s / CAP_SIDES) * Math.PI * 2, tones[r])
  vertex(0, 0, 0.9)
  const centre = rings.length * CAP_SIDES
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < CAP_SIDES; s++) {
      const a = r * CAP_SIDES + s, b = r * CAP_SIDES + ((s + 1) % CAP_SIDES)
      const c = (r + 1) * CAP_SIDES + s, d = (r + 1) * CAP_SIDES + ((s + 1) % CAP_SIDES)
      index.push(a, c, b, b, c, d)
    }
  }
  const inner = (rings.length - 1) * CAP_SIDES
  for (let s = 0; s < CAP_SIDES; s++) index.push(inner + s, centre, inner + ((s + 1) % CAP_SIDES))
  return shaped({ pos, nor, uv, layer, col, index })
}

/** A jagged splinter patch, unit width, in the xy plane facing +z: pale wood with a dark gash down the middle. */
function markGeometry() {
  const pos = [0, 0, 0.012], nor = [0, 0, 1], uv = [0.5, 0.5], layer = [LAYER.TIMBER_HEWN], col = [0.7, 0.5, 0.3]
  const index = []
  for (let s = 0; s < MARK_SIDES; s++) {
    const a = (s / MARK_SIDES) * Math.PI * 2
    const r = s % 2 === 0 ? 0.5 : 0.34 + 0.06 * ((s * 7) % 3)
    pos.push(Math.cos(a) * r * 0.62, Math.sin(a) * r * 1.3, 0)
    nor.push(0, 0, 1)
    uv.push(Math.cos(a) * r + 0.5, Math.sin(a) * r + 0.5)
    layer.push(LAYER.TIMBER_HEWN)
    col.push(1.6, 1.35, 0.95)
    index.push(0, 1 + s, 1 + ((s + 1) % MARK_SIDES))
  }
  return shaped({ pos, nor, uv, layer, col, index })
}

function shaped({ pos, nor, uv, layer, col, index }) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uvProj', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('texLayer', new THREE.Float32BufferAttribute(layer, 1))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(index)
  return g
}

export class Felled {
  /**
   * `trees` is the Trees whose bank the cut trees come from; `textureArray` the one it was built with; `cards` the LitterCards.
   * `capacity`: trees lying at once (per variant, and of cards), `stumps`, `marks`.
   */
  constructor(scene, trees, textureArray, cards, { capacity = 24, stumps = 256, marks = 256 } = {}) {
    if (!(capacity > 0 && stumps > 0 && marks > 0)) throw new Error('Felled: capacity, stumps and marks are positive')
    this.trees = trees
    this.capacity = capacity
    this.stumpCapacity = stumps
    this.markCapacity = marks
    this.variantCount = trees.variantCount

    const treeMaterial = clipMaterial(createPropMaterial(textureArray, { vertexColors: true, limbTurn: true }), 'floor')
    treeMaterial.alphaTest = 0
    treeMaterial.userData.noDiscard = true
    const stumpMaterial = clipMaterial(createPropMaterial(textureArray, { vertexColors: true }), 'ceil')
    stumpMaterial.alphaTest = 0
    stumpMaterial.userData.noDiscard = true
    const plain = createPropMaterial(textureArray, { vertexColors: true })
    plain.alphaTest = 0
    plain.userData.noDiscard = true
    const patch = createPropMaterial(textureArray, { vertexColors: true })
    patch.alphaTest = 0
    patch.userData.noDiscard = true
    patch.polygonOffset = true
    patch.polygonOffsetFactor = -3
    patch.polygonOffsetUnits = -3
    this.materials = [treeMaterial, stumpMaterial, plain, patch]

    this.near = []
    this.stumpMesh = []
    this.nearN = new Int32Array(this.variantCount)
    this.stumpN = new Int32Array(this.variantCount)
    this.geometries = []
    for (let v = 0; v < this.variantCount; v++) {
      const bark = trees.bank.variants[v].barkLayer
      const lod0 = trees.bank.tiers[0].geometries[v]
      const g0 = derive(lod0, () => true), gs = derive(lod0, (l) => l === bark)
      this.near.push(instanced(g0, treeMaterial, capacity, `felled-lod0-${v}`))
      this.stumpMesh.push(instanced(gs, stumpMaterial, stumps, `felled-stump-${v}`))
      this.geometries.push(g0, gs)
    }
    this.nearCut = this.near.map((m) => withCut(m.geometry, capacity))
    this.stumpCut = this.stumpMesh.map((m) => withCut(m.geometry, stumps))

    this.caps = instanced(capGeometry(), plain, stumps + capacity * this.variantCount, 'felled-caps')
    this.marksMesh = instanced(markGeometry(), patch, marks, 'felled-marks')
    this.marksMesh.castShadow = false
    this.all = [...this.near, ...this.stumpMesh, this.caps, this.marksMesh]
    scene.add(...this.all)
    this.textureArray = textureArray
    this.cards = cards
    this.cardView = PropArena.over(cards.meshes, capacity, 'v2-felled-card', { budget: cards.claim('felled', capacity) })
    this.cardIds = Array.from({ length: capacity }, () => this.cardView.addInstance(0))
    for (const id of this.cardIds) this.cardView.setVisibleAt(id, false)
    this.cardN = 0
    this.cardsUp = 0
    this.pictures = new Map()
    this.cam = new THREE.Vector3()
    this.capN = 0
    this.markN = 0
    // Caps and marks carry no clip; `_put` writes a throwaway.
    this.capCut = { array: new Float32Array(this.caps.instanceMatrix.count) }
    this.markCut = { array: new Float32Array(marks) }
  }

  /** Start a frame's list; `camera` { x, y, z } picks each tree's tier. */
  begin(camera) {
    this.cam.set(camera.x, camera.y, camera.z)
    this.nearN.fill(0)
    this.cardN = 0
    this.stumpN.fill(0)
    this.capN = 0
    this.markN = 0
  }

  _put(mesh, cut, n, matrix, cutLocal, tint, cutR = 0) {
    if (n >= mesh.instanceMatrix.count) throw new Error(`Felled: ${mesh.name} holds ${mesh.instanceMatrix.count} and was given more`)
    mesh.setMatrixAt(n, matrix)
    mesh.setColorAt(n, color.setScalar(tint))
    cut.array[2 * n] = cutLocal
    cut.array[2 * n + 1] = cutR
  }

  /** Variant `v`'s lying picture, `{ id, length, tip }`: metres of the unscaled model it runs from the cut, and how far along it the tip is. Made the first time one is far. */
  _picture(v) {
    if (this.pictures.has(v)) return this.pictures.get(v)
    const { layer, frame } = this.trees.cardShot(v)
    const look = { variant: v, scale: PICTURE_SCALE, stretch: 1 }, b = box(look), cut = b.cutModel
    const length = frame.height - frame.sink - cut
    const id = this.cards.addPicture({ kind: 'axial', cx: 0, cy: 0, hw: length / 2, hh: frame.width / 2, canopy: true })
    const stride = this.cards.stride
    layPicture(this.textureArray.image.data.subarray(layer * stride, (layer + 1) * stride), this.cards.pixels(id), frame, cut)
    this.cards.upload()
    this.pictures.set(v, { id, length, tip: b.length / PICTURE_SCALE })
    return this.pictures.get(v)
  }

  /** The card of a tree past NEAR_M, its middle half a length up the trunk. */
  _card(look, pose, shrink, tint) {
    if (this.cardN === this.capacity) throw new Error(`Felled: ${this.capacity} cards and was given more`)
    const { id: picture, length, tip } = this._picture(look.variant)
    const along = (box(look).length / tip) * shrink
    const id = this.cardIds[this.cardN++]
    q4.set(pose.qx, pose.qy, pose.qz, pose.qw)
    axis.set(0, 1, 0).applyQuaternion(q4)
    v3.set(pose.x, pose.y, pose.z).addScaledVector(axis, (length / 2) * along)
    this.cardView.setLayerShiftAt(id, picture)
    this.cardView.setColorAt(id, color.setScalar(tint))
    this.cardView.setMatrixAt(id, m4.compose(v3, q4.multiply(ALONG), s3.set(look.scale * shrink, look.scale * shrink, along)))
    this.cardView.setVisibleAt(id, true)
  }

  /**
   * A cut tree at `pose` (felling.js: its cut point and trunk rotation), `look` { variant, scale, stretch, yaw? }, shrunk by `shrink` about the cut point.
   * Past NEAR_M it is a card. With `cap` a near one's cut end gets a pale disc, left off when something else closes it.
   */
  tree(look, pose, { shrink = 1, tint = 1, cap = true } = {}) {
    const b = box(look)
    if (Math.hypot(pose.x - this.cam.x, pose.y - this.cam.y, pose.z - this.cam.z) >= NEAR_M) { this._card(look, pose, shrink, tint); return }
    q4.set(pose.qx, pose.qy, pose.qz, pose.qw)
    q5.setFromAxisAngle(Y, look.yaw ?? 0)
    q4.multiply(q5)
    // Cut frame = pose; the model is scaled, then lowered so its cut height sits on the origin.
    v3.set(pose.x, pose.y, pose.z)
    m4.compose(v3, q4, s3.setScalar(shrink))
    m4.multiply(lower.makeTranslation(0, -b.cut, 0))
    m4.multiply(stretchM.makeScale(look.scale, look.scale * look.stretch, look.scale))
    const v = look.variant
    this._put(this.near[v], this.nearCut[v], this.nearN[v]++, m4, b.cutModel, tint, radiusAt(look, STUMP_H) / look.scale)
    if (cap) {
      const r = radiusAt(look, STUMP_H) * shrink
      m4.compose(v3.set(pose.x, pose.y, pose.z), q4.set(pose.qx, pose.qy, pose.qz, pose.qw), s3.set(r, -r, r))
      this._put(this.caps, this.capCut, this.capN++, m4, 0, tint)
    }
  }

  /** The stump of a tree cut from the ground at (x, z): `ground` its height there, `yaw` the tree's own. */
  stump(look, x, ground, z, { tint = 1 } = {}) {
    const b = box(look)
    const v = look.variant
    q4.setFromAxisAngle(Y, look.yaw ?? 0)
    m4.compose(v3.set(x, ground - b.foot, z), q4, s3.set(look.scale, look.scale * look.stretch, look.scale))
    this._put(this.stumpMesh[v], this.stumpCut[v], this.stumpN[v]++, m4, b.cutModel, tint, radiusAt(look, STUMP_H) / look.scale)
    const r = radiusAt(look, STUMP_H)
    m4.compose(v3.set(x, ground + STUMP_H + 0.002, z), q4.identity(), s3.set(r, r, r))
    this._put(this.caps, this.capCut, this.capN++, m4, 0, tint)
  }

  /**
   * Chop marks `[{ y, bearing, size }]` on a tree at `pose`, standing or lying: `y` is metres over the ground the tree stood on, so a mark sits `y - STUMP_H` along the trunk from the cut. `onLog` leaves out marks under the cut (they belong to the stump).
   */
  marks(look, pose, marks, { shrink = 1, onLog = false } = {}) {
    q4.set(pose.qx, pose.qy, pose.qz, pose.qw)
    axis.set(0, 1, 0).applyQuaternion(q4)
    for (const m of marks) {
      const along = m.y - STUMP_H
      if (onLog && along < 0) continue
      const r = radiusAt(look, m.y)
      const w = Math.min(m.size, r * 1.6)
      out.set(Math.sin(m.bearing), 0, Math.cos(m.bearing)).applyQuaternion(q4)
      const reach = Math.sqrt(Math.max(r * r - (w * 0.3) ** 2, 0)) + 0.002
      v3.set(pose.x, pose.y, pose.z).addScaledVector(axis, along * shrink).addScaledVector(out, reach * shrink)
      side.crossVectors(axis, out).normalize()
      m4.makeBasis(side, axis, out).setPosition(v3)
      m4.scale(s3.set(w * shrink, m.size * shrink, shrink))
      this._put(this.marksMesh, this.markCut, this.markN++, m4, 0, 1)
    }
  }

  /** Publish the frame's lists. */
  end() {
    for (let v = 0; v < this.variantCount; v++) {
      this._publish(this.near[v], this.nearCut[v], this.nearN[v])
      this._publish(this.stumpMesh[v], this.stumpCut[v], this.stumpN[v])
    }
    this._publish(this.caps, null, this.capN)
    this._publish(this.marksMesh, null, this.markN)
    for (let i = this.cardN; i < this.cardsUp; i++) this.cardView.setVisibleAt(this.cardIds[i], false)
    this.cardsUp = this.cardN
  }

  _publish(mesh, cut, n) {
    mesh.count = n
    mesh.visible = n > 0
    if (n === 0) return
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    if (cut) cut.needsUpdate = true
  }

  /** Draw counts, for the draw audit: meshes holding something. */
  get drawn() { return this.all.reduce((n, m) => n + (m.visible ? 1 : 0), 0) }

  dispose(scene) {
    scene.remove(...this.all)
    for (const m of this.all) m.dispose()
    for (const g of this.geometries) g.dispose()
    this.caps.geometry.dispose()
    this.marksMesh.geometry.dispose()
    for (const mat of this.materials) mat.dispose()
    this.cardView.dispose()
  }
}
