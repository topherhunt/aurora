import THREE from '../../three-instance.js'
import { PropArena, PropMeshes } from './prop-arena.js'
import { mushroomShapes, shapeGeometry, wearShapes } from '../../props/mushroom-shapes.js'

// Every mushroom drawn as a mesh, in one InstancedMesh (design/24-mushrooms.md "One mesh, ten shapes"): the scatter's near ones
// (mushrooms.js), what hands.js holds or has let lie, and the pots of the house she is in, each a PropArena view over it. Two places
// draw them elsewhere: in a cave what the hands hold goes to the cave's own mushroom mesh, which has the cave's lighting, and while
// her hands draw over the menu, hers go to a small mesh among them.

// The most a house's pots hold at once.
const POTS_CAP = 128

export class MushroomPool {
  /**
   * `forest` the bank's geometry per species; `material` a createPropMaterial one, not yet lighting-patched; `base` the species' first
   * card picture (wearShapes); `scatter` instances for the bed, `held` and `over` for hands.js.
   */
  constructor(scene, forest, material, base, { scatter, held, over }) {
    this.shapes = mushroomShapes(forest)
    this.material = material
    this.base = base
    wearShapes(material, this.shapes, base)
    this.rowOf = new Map(this.shapes.geometries.map((g, row) => [g, row]))
    const set = (geometry, cap, name) => new PropMeshes([{ geometries: [geometry] }], [cap], material, name, { layerShift: true })
    this.set = set(this.shapes.geometry, scatter + held + POTS_CAP, 'v2-mushrooms')
    this.overSet = set(shapeGeometry(this.shapes), over, 'v2-mushrooms-over')
    this.group = new THREE.Group()
    this.group.name = 'v2-mushroom-pool'
    this.group.add(this.set.meshes[0])
    scene.add(this.group)

    this.world = this._view(this.set, held, 'v2-mushrooms-held')
    this.hers = this._view(this.overSet, over, 'v2-mushrooms-hers')
    // What the hands hold this frame, `n` of them: { row, matrix (world), color ([r, g, b] or null), glow (the same), hers }.
    this.held = Array.from({ length: held }, () => ({ row: 0, matrix: new THREE.Matrix4(), color: null, glow: null, hers: false }))
    this.n = 0
    this.room = null
    this.raised = false
    this._c = new THREE.Color()
  }

  /** The mesh that draws hers over the menu, for the hands' own over group. */
  get overMesh() {
    return this.overSet.meshes[0]
  }

  _view(set, n, name) {
    const view = PropArena.over(set, n, name)
    for (let i = 0; i < n; i++) view.addInstance(0)
    return view
  }

  /** The instanced value `name` a record's own geometry is drawn with alone (hands.js's studio). */
  attrOf(name, rec) {
    return [name === 'aLayerShift' ? this.base + this._row(rec) : 1]
  }

  _row(rec) {
    const row = this.rowOf.get(rec.geometry)
    if (row === undefined) throw new Error(`MushroomPool: the ${rec.kind} record's geometry is none of its shapes`)
    return row
  }

  /** hands.js's frame: begin(), put() for each mushroom it draws, end(). */
  begin() {
    this.n = 0
  }

  put(rec, matrix, hers) {
    if (this.n === this.held.length) throw new Error(`MushroomPool: more than ${this.n} mushrooms held or lying`)
    const h = this.held[this.n++]
    h.row = this._row(rec)
    h.matrix.copy(matrix)
    h.color = rec.color
    h.glow = rec.glow ?? null
    h.hers = hers
  }

  end() {
    let w = 0, o = 0
    for (let i = 0; i < this.n; i++) {
      const h = this.held[i]
      if (h.hers && this.raised) this._show(this.hers, o++, h)
      else if (this.room === null) this._show(this.world, w++, h)
    }
    for (; w < this.world._max && this.world.getVisibleAt(w); w++) this.world.setVisibleAt(w, false)
    for (; o < this.hers._max && this.hers.getVisibleAt(o); o++) this.hers.setVisibleAt(o, false)
    if (this.room !== null) this.room.drawHeld(this.held, this.n, this.raised)
  }

  _show(view, i, { row, matrix, color }) {
    view.setMatrixAt(i, matrix)
    view.setColorAt(i, color === null ? this._c.setRGB(1, 1, 1) : this._c.fromArray(color))
    view.setLayerShiftAt(i, this.base + row)
    view.setVisibleAt(i, true)
  }

  /** Each frame after hands.update: the CaveRoom she is in, or null, and whether her hands draw over the menu. */
  place(room, raised) {
    if (room === this.room && raised === this.raised) return
    this.room = room
    this.raised = raised
    this.end()
  }

  /** `list` of { variant, matrix (world), color (THREE.Color) } standing until the view returned is disposed. */
  stand(list) {
    if (list.length > POTS_CAP) throw new Error(`MushroomPool: ${list.length} potted mushrooms, more than ${POTS_CAP}`)
    const view = this._view(this.set, list.length, 'v2-mushrooms-pots')
    list.forEach(({ variant, matrix, color }, i) => {
      view.setMatrixAt(i, matrix)
      view.setColorAt(i, color)
      view.setLayerShiftAt(i, this.base + variant)
      view.setVisibleAt(i, true)
    })
    return view
  }

  dispose() {
    this.group.removeFromParent()
    this.overMesh.removeFromParent()
    this.set.dispose()
    this.overSet.dispose()
    this.shapes.texture.dispose()
  }
}
