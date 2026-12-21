// The conversation panel: who she is talking to and their last line, over what she can say. With people that is a list of
// whole sentences, one line each (design/51-dialogue.md); with leafkin the 4x4 grid of fragments (talk/grid.js,
// _notes/conversation-and-quests.md, "In the headset"). It stands between her and the speaker, below their face, turned
// to her, drawn over the world like the quest menu.
import THREE from '../../three-instance.js'
import { GRID, NEXT } from '../talk/grid.js'
import { CAPTION, wrap } from '../talk/caption.js'

export const DIALOG = {
  // Metres, at her scale: the grid's cells and gaps, the caption above.
  cellW: 0.3, cellH: 0.12, gap: 0.015, captionH: 0.26,
  // The list's rows, as wide as the grid: at most `rows` of them (dialogue/talk.js MAX_LIST).
  rows: 8, rowH: 0.07, rowGap: 0.012,
  // How far in front of her it stands (never past the speaker), and how far under her eye.
  ahead: 1.3, below: 0.35,
  pxPerM: 600,
  order: 1005,
}

const SERIF = (px, weight = 'bold') => `${weight} ${px}px "Noto Serif", Georgia, "Times New Roman", serif`
const FILL = { back: '#3c2a17', stem: '#173154', send: '#245c33', more: '#2c2c44', empty: 'rgba(0,0,0,0)' }

function canvasTexture(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.generateMipmaps = false
  texture.minFilter = THREE.LinearFilter
  return { ctx: canvas.getContext('2d'), texture }
}

const material = (texture) => new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, transparent: true, toneMapped: false, forceSinglePass: true, depthTest: false, depthWrite: false })

/** Loose quads `rects` ([x0, y0, x1, y1] metres), each over its own cell of an atlas `cols` by `rows`, row-major. */
function quads(rects, cols, rows, texture, name) {
  const n = rects.length, pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = new Uint16Array(n * 6)
  rects.forEach(([x0, y0, x1, y1], i) => {
    pos.set([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0], i * 12)
    const r = Math.floor(i / cols), c = i % cols, u0 = c / cols, u1 = (c + 1) / cols, v1 = 1 - r / rows, v0 = 1 - (r + 1) / rows
    uv.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8)
    idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 3, i * 4], i * 6)
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  const mesh = new THREE.Mesh(geo, material(texture))
  mesh.renderOrder = DIALOG.order + 1
  mesh.name = name
  return mesh
}

export class DialogPanel {
  /** `upload(texture)` puts a redrawn canvas on the GPU between frames (main.js uploadQuestTexture). */
  constructor(scene, upload) {
    this.upload = upload
    this.group = new THREE.Group()
    this.group.visible = false
    scene.add(this.group)
    const D = DIALOG
    const width = GRID.cols * D.cellW + (GRID.cols - 1) * D.gap
    this.cellPx = [Math.round(D.cellW * D.pxPerM), Math.round(D.cellH * D.pxPerM)]
    this.grid = canvasTexture(this.cellPx[0] * GRID.cols, this.cellPx[1] * GRID.rows)
    const cells = Array.from({ length: GRID.cols * GRID.rows }, (_, i) => {
      const x0 = -width / 2 + (i % GRID.cols) * (D.cellW + D.gap), y1 = -Math.floor(i / GRID.cols) * (D.cellH + D.gap)
      return [x0, y1 - D.cellH, x0 + D.cellW, y1]
    })
    this.gridMesh = quads(cells, GRID.cols, GRID.rows, this.grid.texture, 'qa-dialog-grid')
    this.rowPx = [Math.round(width * D.pxPerM), Math.round(D.rowH * D.pxPerM)]
    this.list = canvasTexture(this.rowPx[0], this.rowPx[1] * D.rows)
    const rows = Array.from({ length: D.rows }, (_, i) => {
      const y1 = -i * (D.rowH + D.rowGap)
      return [-width / 2, y1 - D.rowH, width / 2, y1]
    })
    this.listMesh = quads(rows, 1, D.rows, this.list.texture, 'qa-dialog-list')
    this.listMesh.visible = false
    this.group.add(this.gridMesh, this.listMesh)
    this.caption = canvasTexture(Math.round(width * D.pxPerM), Math.round(D.captionH * D.pxPerM))
    if (this.caption.ctx.canvas.width !== CAPTION.width) throw new Error(`DialogPanel: caption is ${this.caption.ctx.canvas.width} px wide, talk/caption.js measures for ${CAPTION.width}`)
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(width, D.captionH), material(this.caption.texture))
    cap.position.y = D.gap + D.captionH / 2
    cap.renderOrder = D.order
    this.group.add(cap)
  }

  get open() {
    return this.group.visible
  }

  /** What a pointer can press: the grid or the list, whichever is up. */
  get mesh() {
    return this.listMesh.visible ? this.listMesh : this.gridMesh
  }

  /** Show `name`'s line `text` and the grid `cells` (grid.js). */
  show(name, text, cells) {
    this.say(name, text)
    this.setCells(cells)
    this.group.visible = true
  }

  /** Show `name`'s line `text` and what she can say, `rows` of `{ text, kind }`, one button each. */
  showList(name, text, rows) {
    this.say(name, text)
    this.setRows(rows)
    this.group.visible = true
  }

  hide() {
    this.group.visible = false
  }

  say(name, text) {
    const { ctx, texture } = this.caption
    const { width: w, height: h } = ctx.canvas
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(12, 18, 30, 0.85)'
    ctx.fillRect(0, 0, w, h)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#f2d48a'
    ctx.font = SERIF(30)
    ctx.fillText(name, 16, 10)
    ctx.fillStyle = '#ffffff'
    const C = CAPTION
    // A line past its rows is a talk bug check-talk missed: say so, and shrink it to fit rather than cut it.
    let px = C.px, lines
    for (; ; px--) {
      ctx.font = SERIF(px, 'normal')
      lines = wrap(ctx, text, w - 2 * C.inset)
      if (lines.length <= C.rows || px <= 14) break
    }
    if (px < C.px) console.error(`dialog-panel: ${name}'s line needs ${px}px to fit ${C.rows} rows: ${text}`)
    lines.slice(0, C.rows).forEach((l, i) => ctx.fillText(l, C.inset, C.top + i * C.step * (px / C.px)))
    this.upload(texture)
  }

  setRows(rows) {
    if (rows.length > DIALOG.rows) throw new Error(`DialogPanel: ${rows.length} choices, but the list holds ${DIALOG.rows}`)
    const { ctx, texture } = this.list, [w, h] = this.rowPx
    this.gridMesh.visible = false
    this.listMesh.visible = true
    this.listMesh.geometry.setDrawRange(0, rows.length * 6)
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.font = SERIF(26)
    rows.forEach(({ text, kind }, i) => {
      if (FILL[kind] === undefined) throw new Error(`DialogPanel: no button kind ${kind}`)
      ctx.fillStyle = FILL[kind]
      ctx.fillRect(0, i * h, w, h)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(text, CAPTION.inset, (i + 0.5) * h + 1, w - 2 * CAPTION.inset)
    })
    this.upload(texture)
  }

  setCells(cells) {
    this.gridMesh.visible = true
    this.listMesh.visible = false
    const { ctx, texture } = this.grid
    const [cw, ch] = this.cellPx
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    cells.forEach((cell, i) => {
      const x = (i % GRID.cols) * cw, y = Math.floor(i / GRID.cols) * ch
      ctx.fillStyle = FILL[cell.kind]
      ctx.fillRect(x, y, cw, ch)
      if (!cell.text || cell.kind === 'empty') return
      ctx.fillStyle = '#ffffff'
      ctx.font = SERIF(cell.kind === 'back' || cell.text === NEXT.label ? 44 : 26)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const lines = wrap(ctx, cell.text, cw - 16).slice(0, 2)
      lines.forEach((l, k) => ctx.fillText(l, x + cw / 2, y + ch / 2 + (k - (lines.length - 1) / 2) * 30))
    })
    this.upload(texture)
  }

  /** The cell or row a raycast hit lands on, or -1. */
  indexAt(hit) {
    if (!hit || hit.object !== this.mesh || hit.faceIndex == null) return -1
    return Math.floor(hit.faceIndex / 2)
  }

  /** Stand it between `eye` (her eye, world) and `speaker` (their position), at `scale`, turned to her. */
  place(eye, speaker, scale) {
    const dx = speaker.x - eye.x, dz = speaker.z - eye.z
    const d = Math.hypot(dx, dz) || 1
    const ahead = Math.min(DIALOG.ahead * scale, d * 0.7)
    this.group.position.set(eye.x + (dx / d) * ahead, eye.y - DIALOG.below * scale, eye.z + (dz / d) * ahead)
    this.group.scale.setScalar(scale)
    this.group.lookAt(eye.x, this.group.position.y, eye.z)
  }
}
