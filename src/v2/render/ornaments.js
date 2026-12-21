import THREE from '../../three-instance.js'
import { ITEMS, LOOKS, baubleMaterial, skinnedGeometry } from '../items.js'
import { TriFlames, TRI_CANDLE } from './fire-tris.js'
import { cardPicture } from './litter-cards.js'
import { PropArena } from './prop-arena.js'

// What hangs on the trees the players stood up (design/50-christmas.md): gems and baubles turning slowly in place, candles upright and lit by a torch.
// An entry is `o:<treeKey>.<n>` `[kind, x, y, z, lit]`, its place in the tree's own frame, so it goes where the tree goes. Near ones wear the item's own
// mesh (items.js), one instanced draw a kind; past NEAR_M, where a gem is 7 px across, they are cards in the shared pool: a tinted ball, or a candle.

export const GEM_KINDS = ['jade', 'ruby', 'sapphire', 'diamond']
export const HANGS = [...GEM_KINDS, 'bauble', 'candle']
// A gem hangs at twice its size in the hand.
const GROW = { jade: 2, ruby: 2, sapphire: 2, diamond: 2, bauble: 1, candle: 1 }
const NEAR_M = 14
const FAR_M = 90
const CAP = 64
const CARDS = 160
const TURN_S = 14
const FLAME = { height: 0.05, radius: 0.011 }
export const BAUBLE_TINTS = [0xc81e1e, 0xd9a520, 0x1f6fc0, 0x1f9a4a, 0xd8dce4].map((h) => new THREE.Color(h))

const WHITE = new THREE.Color(1, 1, 1)
const GEM_TINTS = Object.fromEntries(GEM_KINDS.map((k) => [k, new THREE.Color(...LOOKS[k].ramp[1])]))

const treeOf = (id) => id.slice(2, id.lastIndexOf('.'))

/** 0..1 from an id, the same on every client (FNV-1a). */
function phaseOf(id) {
  let h = 0x811c9dc5
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193)
  return (h >>> 0) / 2 ** 32
}

const tintOf = (o) => (o.kind === 'bauble' ? BAUBLE_TINTS[Math.floor(o.phase * BAUBLE_TINTS.length)] : GEM_TINTS[o.kind] ?? WHITE)

export class Ornaments {
  /** `lasting` the store (lasting.js), `items` the meshes (items.js), `cards` the LitterCards; `frameOf(treeKey, out)` writes a standing tree's matrix, or answers false while it is not up. */
  constructor(scene, { lasting, items, cards, renderer, frameOf }) {
    this.lasting = lasting
    this.items = items
    this.cards = cards
    this.renderer = renderer
    this.frameOf = frameOf
    this.group = new THREE.Group()
    this.group.name = 'v2-ornaments'
    scene.add(this.group)
    this.trees = new Map()
    this.meshes = new Map()
    this.pictures = new Map()
    this.cardView = PropArena.over(cards.meshes, CARDS, 'v2-ornament-card', { budget: cards.claim('ornaments', CARDS) })
    this.cardIds = Array.from({ length: CARDS }, () => this.cardView.addInstance(0))
    for (const id of this.cardIds) this.cardView.setVisibleAt(id, false)
    this.cardsUp = 0
    this.lent = []
    // The candle's half height, once its mesh has landed.
    this.wick = 0
    this.flames = new TriFlames(CAP, TRI_CANDLE)
    this.group.add(this.flames.group)
    this._frame = new THREE.Matrix4()
    this._m = new THREE.Matrix4()
    this._p = new THREE.Vector3()
    this._at = new THREE.Vector3()
    this._q = new THREE.Quaternion()
    this._s = new THREE.Vector3()
    this._up = new THREE.Vector3(0, 1, 0)
    this.unhear = lasting.on('o', (id, data) => this._hear(id, data))
  }

  _hear(id, data) {
    const tree = treeOf(id)
    if (data === null) {
      const t = this.trees.get(tree)
      if (t !== undefined && t.delete(id) && t.size === 0) this.trees.delete(tree)
      return
    }
    if (!HANGS.includes(data[0]) || data.length !== 5) throw new Error(`Ornaments: a malformed ${id} ${JSON.stringify(data)}`)
    if (!this.trees.has(tree)) this.trees.set(tree, new Map())
    this.trees.get(tree).set(id, { id, kind: data[0], local: new THREE.Vector3(data[1], data[2], data[3]), lit: data[4] === 1, phase: phaseOf(id), at: new THREE.Vector3(), seen: false })
  }

  /** One `kind` hung at `local` in `treeKey`'s frame, for the whole room. */
  hang(treeKey, kind, local) {
    const n = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
    this.lasting.set(`o:${treeKey}.${n}`, [kind, local.x, local.y, local.z, 0])
  }

  /** What hangs on `treeKey`: `{ hung, lit, baubles, candles, gems }`, all, the burning candles, and by kind. */
  countOn(treeKey) {
    const c = { hung: 0, lit: 0, baubles: 0, candles: 0, gems: 0 }
    const t = this.trees.get(treeKey)
    if (t !== undefined) for (const o of t.values()) {
      c.hung++
      if (o.lit) c.lit++
      c[o.kind === 'bauble' ? 'baubles' : o.kind === 'candle' ? 'candles' : 'gems']++
    }
    return c
  }

  /** Everything on `treeKey` gone with the tree. */
  strip(treeKey) {
    for (const id of [...(this.trees.get(treeKey)?.keys() ?? [])]) this.lasting.set(id, null)
  }

  _wick(o, out) {
    return out.set(o.at.x, o.at.y + this.wick, o.at.z)
  }

  /** Candles with a torch's tip within `reach` of the wick lit, and how many were. */
  light(tips, reach) {
    let lit = 0
    for (const t of this.trees.values()) for (const o of t.values()) {
      if (o.kind !== 'candle' || o.lit || !o.seen) continue
      const w = this._wick(o, this._p)
      if (!tips.some((tip) => Math.hypot(tip.x - w.x, tip.y - w.y, tip.z - w.z) < reach)) continue
      this.lasting.set(o.id, ['candle', o.local.x, o.local.y, o.local.z, 1])
      lit++
    }
    return lit
  }

  pickAt(x, y, z, reach) {
    let best = null
    for (const t of this.trees.values()) for (const o of t.values()) {
      if (!o.seen) continue
      const size = ITEMS[o.kind].size * GROW[o.kind]
      const dist = Math.max(0, Math.hypot(o.at.x - x, o.at.y - y, o.at.z - z) - size / 2)
      if (dist < reach && (best === null || dist < best.dist)) best = { dist, size, hung: o, x: o.at.x, y: o.at.y, z: o.at.z }
    }
    return best
  }

  /** The thing `pickAt` found, off the tree: its record. */
  take({ hung }) {
    this.lasting.set(hung.id, null)
    return this.items.record(hung.kind)
  }

  /** A tree's candles as one light each tree, `{ x, y, z, lit }` by how many burn, into `out`. */
  lights(out) {
    for (const t of this.trees.values()) {
      let n = 0
      this._p.set(0, 0, 0)
      for (const o of t.values()) if (o.lit && o.seen) { n++; this._p.add(o.at) }
      if (n > 0) out.push({ x: this._p.x / n, y: this._p.y / n, z: this._p.z / n, lit: n })
    }
    return out
  }

  /** The instanced draw of a kind, made the first time one is seen; null while its mesh has not landed. */
  _mesh(kind) {
    if (this.meshes.has(kind)) return this.meshes.get(kind)
    const worn = this.items.worn.get(kind)
    if (worn === undefined) return null
    const mesh = new THREE.InstancedMesh(ITEMS[kind].skins ? skinnedGeometry(worn.geometry, CAP) : worn.geometry, kind === 'bauble' ? this.items.patch(baubleMaterial(0xffffff)) : worn.material, CAP)
    mesh.name = `v2-ornament-${kind}`
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = false
    if (kind === 'bauble') mesh.setColorAt(0, WHITE)
    if (kind === 'candle') this.wick = worn.geometry.boundingBox.max.y
    this.group.add(mesh)
    this.meshes.set(kind, mesh)
    return mesh
  }

  /** The card of a candle, or of anything round: `{ picture, half, size }`, photographed the first time it is wanted. Null while its mesh has not landed. */
  _picture(kind) {
    if (this.pictures.has(kind)) return this.pictures.get(kind)
    const worn = this.items.worn.get(kind)
    if (worn === undefined) return null
    const { min, max } = worn.geometry.boundingBox
    const bounds = { halfX: Math.max(-min.x, max.x), halfZ: Math.max(-min.z, max.z), height: max.y - min.y }
    const picture = this.cards.addPicture(cardPicture('spun', bounds))
    const material = kind === 'bauble' ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : new THREE.MeshBasicMaterial({ map: worn.material.map, toneMapped: false })
    const subject = new THREE.Mesh(worn.geometry, material)
    // The picture stands on its foot; the mesh is centred.
    subject.position.y = bounds.height / 2
    this.cards.bake(this.renderer, picture, subject, null, bounds, 'spun')
    material.dispose()
    this.pictures.set(kind, { picture, half: bounds.height / 2 })
    return this.pictures.get(kind)
  }

  /** One more of an item kind this frame, drawn in its pool at `matrix` (a kettle's candle and its wax, a hive in a tree), and past `far` metres as its card; `skin` which of its looks a kind with skins wears (its card always the GLB's own); before update. */
  lend(kind, matrix, tint = WHITE, far = Infinity, skin = 0) {
    this.lent.push({ kind, matrix: matrix.clone(), tint, far, skin })
  }

  /** Card number `n` of this frame: `picture` standing with its middle at `at`, `scale` times its size. */
  _card(n, card, at, scale, tint) {
    const id = this.cardIds[n]
    this.cardView.setLayerShiftAt(id, card.picture)
    this.cardView.setColorAt(id, tint)
    this.cardView.setMatrixAt(id, this._m.compose(this._p.set(at.x, at.y - card.half * scale, at.z), this._q.identity(), this._s.setScalar(scale)))
    this.cardView.setVisibleAt(id, true)
  }

  /** One frame, seen from (x, z) at `t` seconds; `glow` as the lamps'. */
  update(t, x, z, glow) {
    for (const mesh of this.meshes.values()) mesh.count = 0
    let cards = 0, flames = 0
    for (const { kind, matrix, tint, far, skin } of this.lent) {
      const mesh = this._mesh(kind)
      if (far < Infinity) {
        this._at.setFromMatrixPosition(matrix)
        if (Math.hypot(this._at.x - x, this._at.z - z) > far) {
          const card = cards < CARDS ? this._picture(kind) : null
          if (card !== null) this._card(cards++, card, this._at, 1, tint)
          continue
        }
      }
      if (mesh === null || mesh.count === CAP) continue
      if (kind === 'bauble') mesh.setColorAt(mesh.count, tint)
      if (ITEMS[kind].skins) mesh.geometry.getAttribute('aSkin').setX(mesh.count, skin)
      mesh.setMatrixAt(mesh.count++, matrix)
    }
    this.lent.length = 0
    for (const [key, hung] of this.trees) {
      const up = this.frameOf(key, this._frame)
      const e = this._frame.elements
      const d = up ? Math.hypot(e[12] - x, e[14] - z) : Infinity
      for (const o of hung.values()) {
        o.seen = d < FAR_M
        if (!o.seen) continue
        o.at.copy(o.local).applyMatrix4(this._frame)
        const mesh = this._mesh(o.kind)
        if (mesh === null) continue
        const size = GROW[o.kind]
        if (o.lit && flames < CAP) { const w = this._wick(o, this._p); this.flames.place(flames++, w.x, w.y, w.z, { ...FLAME, phase: o.phase * 6.28, group: Math.floor(o.phase * 3) }) }
        const turn = o.kind === 'candle' ? 0 : t / TURN_S + o.phase
        this._q.setFromAxisAngle(this._up, (turn % 1) * 2 * Math.PI)
        if (d < NEAR_M && mesh.count < CAP) {
          if (o.kind === 'bauble') mesh.setColorAt(mesh.count, tintOf(o))
          mesh.setMatrixAt(mesh.count++, this._m.compose(o.at, this._q, this._s.setScalar(size)))
        } else if (d >= NEAR_M && cards < CARDS) {
          const card = this._picture(o.kind === 'candle' ? 'candle' : 'bauble')
          if (card === null) continue
          const scale = o.kind === 'candle' ? 1 : (size * ITEMS[o.kind].size) / ITEMS.bauble.size
          this._card(cards++, card, o.at, scale, tintOf(o))
        }
      }
    }
    for (let i = cards; i < this.cardsUp; i++) this.cardView.setVisibleAt(this.cardIds[i], false)
    this.cardsUp = cards
    for (const mesh of this.meshes.values()) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      if (mesh.geometry.hasAttribute('aSkin')) mesh.geometry.getAttribute('aSkin').needsUpdate = true
    }
    this.flames.count = flames
    this.flames.update(t, glow)
  }

  dispose() {
    this.unhear()
    this.group.removeFromParent()
    for (const mesh of this.meshes.values()) mesh.dispose()
    this.meshes.get('bauble')?.material.dispose()
    this.flames.dispose()
    this.cardView.dispose()
  }
}
