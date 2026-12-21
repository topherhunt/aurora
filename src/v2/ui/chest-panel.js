// The storage chest panel, opened on an inn's chest (design/38-town-interiors.md, The inn's storage chest): what she carries on the
// left (the backpack's cells), the chest's CHEST.cols x CHEST.rows slots on the right, and a close button. One
// canvas plane for the frames, labels and counts, and one mesh of quads over a render target of item photographs, as the backpack view.
// A press on a thing moves it to the other side, and with something in the hand puts that in the side pressed; the chest is one store shared by every inn and saved with her.
import THREE from '../../three-instance.js'
import { PACK, PACK_SLOTS, countOf, roomFor, stow } from '../backpack.js'
import { SMALL, itemSlot, stackOf } from '../items.js'
import { CELL_PITCH, cellPhoto, paintCell } from './slot-cell.js'
import { SlotPop } from './slot-pop.js'

export const CHEST = { cols: 6, rows: 8 }
export const CHEST_SLOTS = CHEST.cols * CHEST.rows
export const CHEST_PANEL = { pad: 0.03, title: 0.07, cell: 0.088, split: 0.05, pxPerM: 800, photoPx: 128, photoCols: 10, ahead: 0.85, below: 0.2, leave: 5, order: 1005 }

/** `slot` into the `chest`: a stack onto the chest's one stack of its kind, however tall, anything else to its first free slot. False when it has no room. */
export function stowInChest(chest, slot) {
  const stack = stackOf(slot.kind) > 1 ? chest.find((c) => c !== null && c.kind === slot.kind) : undefined
  if (stack !== undefined) { stack.count += countOf(slot); return true }
  const j = chest.indexOf(null)
  if (j < 0) return false
  chest[j] = slot
  return true
}

/** Store `s` ({ backpack, chest }) with backpack cell `i` moved into the chest. 'full' when it has no room. */
export function intoChest(s, i) {
  const slot = s.backpack[i]
  if (slot === null) return 'empty'
  if (!stowInChest(s.chest, slot)) return 'full'
  s.backpack[i] = null
  return 'moved'
}

/** Store `s` with chest slot `j` moved into her backpack: of a stack, as much as fits. */
export function outOfChest(s, j) {
  const slot = s.chest[j]
  if (slot === null) return 'empty'
  const n = countOf(slot), fit = Math.min(n, roomFor(s.backpack, slot.kind))
  if (fit === 0) return 'full'
  if (fit === n) { stow(s.backpack, slot); s.chest[j] = null } else { stow(s.backpack, { ...slot, count: fit }); slot.count -= fit }
  return 'moved'
}

/** `held`, the record of what a hand holds, into the side of store `s` she pressed: its cell `i` if that is free, else the first free one; a stack onto its kind. `put()` empties the hand and returns the packed slot. 'full' or 'big' leaves it in the hand. */
export function putIn(s, area, i, held, put) {
  if (!held.stowable) return 'big'
  const cells = area === 'pack' ? s.backpack : s.chest
  const stack = stackOf(held.kind), joins = stack > 1 && cells.some((c) => c !== null && c.kind === held.kind)
  if (cells[i] === null && !joins && countOf(held) <= stack) { cells[i] = put(); return 'moved' }
  if (area === 'pack' ? roomFor(cells, held.kind) < countOf(held) : !joins && !cells.includes(null)) return 'full'
  if (area === 'pack') stow(cells, put())
  else stowInChest(cells, put())
  return 'moved'
}

/** The panel's cells in metres from its top-left corner, each a square `side` at centre (x, y): backpack, then chest, then close. */
export function chestCells() {
  const P = CHEST_PANEL, cells = []
  const top = P.pad + P.title, side = P.cell / CELL_PITCH
  const grid = (area, n, cols, x0) => { for (let i = 0; i < n; i++) cells.push({ area, i, side, x: x0 + (i % cols + 0.5) * P.cell, y: top + (Math.floor(i / cols) + 0.5) * P.cell }) }
  grid('pack', PACK_SLOTS, PACK.cols, P.pad)
  const x0 = P.pad + PACK.cols * P.cell + P.split
  grid('chest', CHEST_SLOTS, CHEST.cols, x0)
  const w = x0 + CHEST.cols * P.cell + P.pad
  cells.push({ area: 'close', side: P.title - 0.015, x: w - P.pad - (P.title - 0.015) / 2, y: P.pad + P.title / 2 - 0.005 })
  return { cells, w, h: top + CHEST.rows * P.cell + P.pad }
}

export class ChestPanel {
  /**
   * `store` as intoChest's; `photograph(slot, target, rect)` as Hands.photograph on the renderer, true once the shot is taken;
   * `upload(texture)` as for the dialog panel.
   */
  constructor(scene, store, { photograph, upload }) {
    const P = CHEST_PANEL
    this.store = store
    this.photograph = photograph
    this.upload = upload
    const { cells, w, h } = chestCells()
    this.cells = cells
    this.w = w
    this.h = h
    this.canvas = document.createElement('canvas')
    this.canvas.width = Math.round(w * P.pxPerM)
    this.canvas.height = Math.round(h * P.pxPerM)
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.generateMipmaps = false
    this.texture.minFilter = THREE.LinearFilter
    const flat = (map) => new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, transparent: true, toneMapped: false, depthTest: false, depthWrite: false, forceSinglePass: true })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flat(this.texture))
    this.mesh.renderOrder = P.order
    this.mesh.name = 'qa-chest-panel'
    // The photographs, one quad a cell (but close) over one target; drawn over the canvas, never hit.
    const shots = cells.filter((c) => c.area !== 'close')
    const cols = P.photoCols, rows = Math.ceil(shots.length / cols), PX = P.photoPx
    this.photos = new THREE.WebGLRenderTarget(cols * PX, rows * PX, {
      format: THREE.RGBAFormat, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace,
      generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true,
    })
    this.rectOf = (n) => ({ x: (n % cols) * PX, y: (rows - 1 - Math.floor(n / cols)) * PX, w: PX, h: PX })
    const uv = new Float32Array(shots.length * 8), idx = new Uint16Array(shots.length * 6)
    shots.forEach((_, n) => {
      const u0 = (n % cols) / cols, u1 = (n % cols + 1) / cols, v1 = 1 - Math.floor(n / cols) / rows, v0 = 1 - (Math.floor(n / cols) + 1) / rows
      uv.set([u0, v0, u1, v0, u1, v1, u0, v1], n * 8)
      idx.set([n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 2, n * 4 + 3, n * 4], n * 6)
    })
    this.seats = new SlotPop(shots.map((c) => this._seat(c, false)))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', this.seats.position)
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    this.quads = new THREE.Mesh(g, flat(this.photos.texture))
    this.quads.renderOrder = P.order + 1
    this.quads.raycast = () => {}
    this.shots = shots
    this.shot = new Array(shots.length).fill(null)
    // One unchanging slot of each small kind, so a stack is photographed once whatever its count.
    this.one = Object.fromEntries(SMALL.map((k) => [k, itemSlot(k)]))
    this.group = new THREE.Group()
    this.group.visible = false
    this.group.add(this.mesh, this.quads)
    scene.add(this.group)
    this.at = new THREE.Vector3()
    this.note = ''
  }

  get open() { return this.group.visible }

  /** Opened on the chest at world `at` (its lid). */
  show(at) {
    this.at.copy(at)
    this.note = ''
    this.group.visible = true
    this.paint()
  }

  hide() { this.group.visible = false }

  /** The cell under a raycast `hit` on the panel, or null when it misses the panel; { area: 'none' } for the panel between cells. */
  cellAt(hit) {
    if (!this.open || !hit || hit.object !== this.mesh) return null
    const x = hit.uv.x * this.w, y = (1 - hit.uv.y) * this.h
    return this.cells.find((c) => Math.abs(x - c.x) <= c.side / 2 && Math.abs(y - c.y) <= c.side / 2) ?? { area: 'none' }
  }

  /** A press on `cell` by a hand holding `held` (its record, or null), which `put()` empties: 'moved', 'empty', 'full', 'big', 'close' or 'none'. The caller repaints her backpack and plays the sound. */
  press(cell, held, put) {
    if (cell.area === 'close' || cell.area === 'none') return cell.area
    const r = held !== null ? putIn(this.store, cell.area, cell.i, held, put) : cell.area === 'chest' ? outOfChest(this.store, cell.i) : intoChest(this.store, cell.i)
    const toPack = (cell.area === 'pack') === (held !== null)
    this.note = r === 'big' ? 'That is too big to put away' : r === 'full' ? (toPack ? 'Your backpack is full' : 'The chest is full') : ''
    this.paint()
    return r
  }

  /** Stands between her `eye` and the chest, turned to her. */
  seat(eye, scale) {
    const dx = this.at.x - eye.x, dz = this.at.z - eye.z, d = Math.hypot(dx, dz) || 1
    const ahead = Math.min(CHEST_PANEL.ahead * scale, d * 0.8)
    this.group.position.set(eye.x + (dx / d) * ahead, eye.y - CHEST_PANEL.below * scale, eye.z + (dz / d) * ahead)
    this.group.scale.setScalar(scale)
    this.group.lookAt(eye.x, this.group.position.y, eye.z)
  }

  /** Whether it is open and she has walked more than `leave` m from the chest. */
  left(eye, scale) { return this.open && Math.hypot(this.at.x - eye.x, this.at.z - eye.z) > CHEST_PANEL.leave * scale }

  paint() {
    const P = CHEST_PANEL, px = P.pxPerM, g = this.canvas.getContext('2d')
    g.clearRect(0, 0, this.canvas.width, this.canvas.height)
    g.fillStyle = 'rgba(9, 19, 33, 0.94)'
    g.beginPath()
    g.roundRect(0, 0, this.canvas.width, this.canvas.height, 0.03 * px)
    g.fill()
    const serif = (h) => `bold ${Math.round(h * px)}px "Noto Serif", Georgia, serif`
    g.fillStyle = '#ffe9c0'
    g.font = serif(0.036)
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    const titleY = (P.pad + P.title / 2 - 0.005) * px
    g.fillText('Carried', P.pad * px, titleY)
    const chest0 = this.cells.find((c) => c.area === 'chest')
    g.fillText('Storage chest', (chest0.x - chest0.side / 2) * px, titleY)
    if (this.note) {
      g.fillStyle = '#ffb27a'
      g.font = serif(0.026)
      g.fillText(this.note, P.pad * px, this.canvas.height - P.pad * 1.6 * px)
    }
    this.cells.forEach((c) => {
      const x = (c.x - c.side / 2) * px, y = (c.y - c.side / 2) * px, a = c.side * px
      if (c.area !== 'close') {
        const slot = this._slot(c)
        paintCell(g, x, y, a, slot !== null && stackOf(slot.kind) > 1 ? slot.count : null)
        return
      }
      g.beginPath()
      g.roundRect(x, y, a, a, 0.012 * px)
      g.fillStyle = '#3a1b22'
      g.fill()
      g.lineWidth = 3
      g.strokeStyle = '#b0505f'
      g.stroke()
      g.strokeStyle = '#ffd0d6'
      g.lineWidth = 5
      const m = a * 0.3
      g.beginPath(); g.moveTo(x + m, y + m); g.lineTo(x + a - m, y + a - m); g.moveTo(x + a - m, y + m); g.lineTo(x + m, y + a - m); g.stroke()
    })
    this.shots.forEach((c, n) => {
      const slot = this._shown(c)
      this.seats.seat(n, this._seat(c, slot !== null && stackOf(slot.kind) > 1))
      if (this.shot[n] === slot) return
      const taken = this.photograph(slot, this.photos, this.rectOf(n))
      this.shot[n] = taken || slot === null ? slot : null
    })
    this.upload(this.texture)
  }

  /** Where cell `c`'s picture rests on the panel. */
  _seat(c, stacked) {
    const { half, up } = cellPhoto(stacked)
    return { x: c.x - this.w / 2, y: this.h / 2 - c.y + up * c.side, z: 0.002, half: half * c.side }
  }

  _slot(c) { return (c.area === 'pack' ? this.store.backpack : this.store.chest)[c.i] }

  _shown(c) {
    const slot = this._slot(c)
    return slot !== null && stackOf(slot.kind) > 1 ? this.one[slot.kind] : slot
  }
}
