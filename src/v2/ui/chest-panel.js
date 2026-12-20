// The storage chest panel, opened on an inn's chest (design/38-town-interiors.md, The inn's storage chest): what she carries on the
// left (the purse's row over the backpack's slots), the chest's CHEST.cols x CHEST.rows slots on the right, and a close button. One
// canvas plane for the frames, labels and counts, and one mesh of quads over a render target of item photographs, as the backpack view.
// A press on a thing moves it to the other side; the chest is one store shared by every inn and saved with her.
import THREE from '../../three-instance.js'

export const CHEST = { cols: 6, rows: 8 }
export const CHEST_SLOTS = CHEST.cols * CHEST.rows
export const CHEST_PANEL = { pad: 0.03, title: 0.07, purse: 0.08, slot: 0.1, cell: 0.08, split: 0.05, pxPerM: 800, photoPx: 128, photoCols: 10, ahead: 0.85, below: 0.2, leave: 3, order: 1005 }

/**
 * Store `s` ({ backpack, purse, chest, small, slot(kind, count) }) with `cell` of the carried side moved into the chest: a backpack slot to
 * the chest's first free slot, the purse's whole count of a kind onto the chest's stack of it or a free slot. 'full' when it has no room.
 */
export function intoChest(s, cell) {
  if (cell.area === 'pack') {
    const slot = s.backpack[cell.i]
    if (slot === null) return 'empty'
    const j = s.chest.indexOf(null)
    if (j < 0) return 'full'
    s.chest[j] = slot
    s.backpack[cell.i] = null
    return 'moved'
  }
  if (cell.area !== 'purse') throw new Error(`intoChest: a ${cell.area} cell`)
  const n = s.purse[cell.kind]
  if (n === 0) return 'empty'
  const stack = s.chest.findIndex((c) => c !== null && c.kind === cell.kind)
  if (stack >= 0) s.chest[stack] = { ...s.chest[stack], count: s.chest[stack].count + n }
  else {
    const j = s.chest.indexOf(null)
    if (j < 0) return 'full'
    s.chest[j] = s.slot(cell.kind, n)
  }
  s.purse[cell.kind] = 0
  return 'moved'
}

/** Store `s` with chest slot `j` moved onto her: a small kind's count into the purse, anything else to the backpack's first free slot. */
export function outOfChest(s, j) {
  const slot = s.chest[j]
  if (slot === null) return 'empty'
  if (s.small.includes(slot.kind)) {
    if (!Number.isInteger(slot.count) || slot.count < 1) throw new Error(`outOfChest: a ${slot.kind} with a count of ${slot.count}`)
    s.purse[slot.kind] += slot.count
  } else {
    const i = s.backpack.indexOf(null)
    if (i < 0) return 'full'
    s.backpack[i] = slot
  }
  s.chest[j] = null
  return 'moved'
}

/** The panel's cells in metres from its top-left corner, each a square `side` at centre (x, y): purse, then backpack, then chest, then close. */
export function chestCells(small, backpackSlots, backpackCols) {
  const P = CHEST_PANEL, cells = []
  const left = backpackCols * P.slot, top = P.pad + P.title
  small.forEach((kind, c) => cells.push({ area: 'purse', kind, side: Math.min(P.purse, left / small.length) - 0.008, x: P.pad + (left / small.length) * (c + 0.5), y: top + P.purse / 2 }))
  for (let i = 0; i < backpackSlots; i++) cells.push({ area: 'pack', i, side: P.slot - 0.01, x: P.pad + (i % backpackCols + 0.5) * P.slot, y: top + P.purse + 0.03 + (Math.floor(i / backpackCols) + 0.5) * P.slot })
  const x0 = P.pad + left + P.split
  for (let j = 0; j < CHEST_SLOTS; j++) cells.push({ area: 'chest', i: j, side: P.cell - 0.008, x: x0 + (j % CHEST.cols + 0.5) * P.cell, y: top + (Math.floor(j / CHEST.cols) + 0.5) * P.cell })
  const w = x0 + CHEST.cols * P.cell + P.pad
  cells.push({ area: 'close', side: P.title - 0.015, x: w - P.pad - (P.title - 0.015) / 2, y: P.pad + P.title / 2 - 0.005 })
  return { cells, w, h: top + CHEST.rows * P.cell + P.pad }
}

export class ChestPanel {
  /**
   * `store` as intoChest's; `photograph(slot, target, rect)` as Hands.photograph on the renderer, true once the shot is taken;
   * `upload(texture)` as for the dialog panel; `backpackCols` the backpack view's columns.
   */
  constructor(scene, store, { photograph, upload, backpackCols }) {
    const P = CHEST_PANEL
    this.store = store
    this.photograph = photograph
    this.upload = upload
    const { cells, w, h } = chestCells(store.small, store.backpack.length, backpackCols)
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
    const pos = new Float32Array(shots.length * 12), uv = new Float32Array(shots.length * 8), idx = new Uint16Array(shots.length * 6)
    shots.forEach((c, n) => {
      // Inset and lifted, clear of the count in the cell's lower corner.
      const half = c.side * 0.36, cx = c.x - w / 2, cy = h / 2 - c.y + c.side * 0.08
      const u0 = (n % cols) / cols, u1 = (n % cols + 1) / cols, v1 = 1 - Math.floor(n / cols) / rows, v0 = 1 - (Math.floor(n / cols) + 1) / rows
      pos.set([cx - half, cy - half, 0.002, cx + half, cy - half, 0.002, cx + half, cy + half, 0.002, cx - half, cy + half, 0.002], n * 12)
      uv.set([u0, v0, u1, v0, u1, v1, u0, v1], n * 8)
      idx.set([n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 2, n * 4 + 3, n * 4], n * 6)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    this.quads = new THREE.Mesh(g, flat(this.photos.texture))
    this.quads.renderOrder = P.order + 1
    this.quads.raycast = () => {}
    this.shots = shots
    this.shot = new Array(shots.length).fill(null)
    // One unchanging slot of each small kind, so a stack is photographed once whatever its count.
    this.one = Object.fromEntries(store.small.map((k) => [k, store.slot(k, 1)]))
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

  /** A press on `cell`: what moved where, 'full', 'empty', 'close' or 'none'. The caller repaints her backpack and plays the sound. */
  press(cell) {
    if (cell.area === 'close' || cell.area === 'none') return cell.area
    const r = cell.area === 'chest' ? outOfChest(this.store, cell.i) : intoChest(this.store, cell)
    this.note = r === 'full' ? (cell.area === 'chest' ? 'Your backpack is full' : 'The chest is full') : ''
    this.paint()
    return r
  }

  /** Each frame: stood between her `eye` and the chest, turned to her; shut once she walks `leave` m off. True on the frame it shuts. */
  keep(eye, scale) {
    if (!this.open) return false
    const dx = this.at.x - eye.x, dz = this.at.z - eye.z, d = Math.hypot(dx, dz) || 1
    if (d > CHEST_PANEL.leave * scale) { this.hide(); return true }
    const ahead = Math.min(CHEST_PANEL.ahead * scale, d * 0.8)
    this.group.position.set(eye.x + (dx / d) * ahead, eye.y - CHEST_PANEL.below * scale, eye.z + (dz / d) * ahead)
    this.group.scale.setScalar(scale)
    this.group.lookAt(eye.x, this.group.position.y, eye.z)
    return false
  }

  paint() {
    const s = this.store, P = CHEST_PANEL, px = P.pxPerM, g = this.canvas.getContext('2d')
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
      g.beginPath()
      g.roundRect(x, y, a, a, 0.012 * px)
      g.fillStyle = c.area === 'purse' ? '#3d2a17' : c.area === 'close' ? '#3a1b22' : '#173154'
      g.fill()
      g.lineWidth = 3
      g.strokeStyle = c.area === 'purse' ? '#8a6234' : c.area === 'close' ? '#b0505f' : c.area === 'chest' ? '#6d5a3a' : '#2f5f95'
      g.stroke()
      if (c.area === 'close') {
        g.strokeStyle = '#ffd0d6'
        g.lineWidth = 5
        const m = a * 0.3
        g.beginPath(); g.moveTo(x + m, y + m); g.lineTo(x + a - m, y + a - m); g.moveTo(x + a - m, y + m); g.lineTo(x + m, y + a - m); g.stroke()
        return
      }
      const count = c.area === 'purse' ? s.purse[c.kind] : c.area === 'chest' && s.chest[c.i] !== null && s.small.includes(s.chest[c.i].kind) ? s.chest[c.i].count : 0
      if (count > 0) {
        g.fillStyle = '#ffe9c0'
        g.font = serif(0.018)
        g.textAlign = 'right'
        g.textBaseline = 'bottom'
        g.fillText(String(count), x + a - 0.006 * px, y + a - 0.002 * px)
      }
    })
    this.shots.forEach((c, n) => {
      const slot = this._shown(c)
      if (this.shot[n] === slot) return
      const taken = this.photograph(slot, this.photos, this.rectOf(n))
      this.shot[n] = taken || slot === null ? slot : null
    })
    this.upload(this.texture)
  }

  _shown(c) {
    const s = this.store
    if (c.area === 'purse') return s.purse[c.kind] > 0 ? this.one[c.kind] : null
    const slot = c.area === 'pack' ? s.backpack[c.i] : s.chest[c.i]
    return slot !== null && s.small.includes(slot.kind) ? this.one[slot.kind] : slot
  }
}
