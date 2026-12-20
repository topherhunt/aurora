// Show Graph: the plan's places and ways drawn over the hills, through them. Roads and paths are lines a constant width on screen; a place is a dot of constant size, with its name when she is near it.
import THREE from '../three-instance.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

const BLUE = '#3f8cff', GREEN = '#35c46a', ORANGE = '#ff8a3d'
/** kind -> its mark: colour, shape, the name on its label, and how near (m) the label shows. */
export const MARKS = {
  towns: { colour: BLUE, shape: 'circle', label: 'town', near: 2500 },
  castles: { colour: GREEN, shape: 'square', label: 'castle', near: 1200 },
  labyrinths: { colour: GREEN, shape: 'diamond', label: 'labyrinth', near: 600 },
  caves: { colour: GREEN, shape: 'triangle', label: 'cave', near: 600 },
  leafkin: { colour: GREEN, shape: 'circle', label: 'leafkin', near: 800 },
  roosts: { colour: ORANGE, shape: 'triangle', label: 'roost', near: 1500 },
}
const LIFT = 6 // m a mark stands over its ground

/** A mark's outline in a box `s` across, as an SVG path: the legend and the sprites draw the same one. */
export function outline(shape, s) {
  const a = s * 0.14, b = s - a, m = s / 2
  if (shape === 'circle') return `M${a} ${m}A${m - a} ${m - a} 0 1 1 ${b} ${m}A${m - a} ${m - a} 0 1 1 ${a} ${m}Z`
  if (shape === 'square') return `M${a} ${a}H${b}V${b}H${a}Z`
  if (shape === 'diamond') return `M${m} ${a / 2}L${s - a / 2} ${m}L${m} ${s - a / 2}L${a / 2} ${m}Z`
  return `M${m} ${a}L${b} ${b}H${a}Z`
}

function picture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  draw(canvas.getContext('2d'))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, fog: false, sizeAttenuation: false, transparent: true })
}

function lines(ways, colour, width) {
  const at = []
  for (const { pts } of ways) for (let i = 3; i < pts.length; i += 3) at.push(pts[i - 3], pts[i - 2] + 1, pts[i - 1], pts[i], pts[i + 1] + 1, pts[i + 2])
  const mesh = new LineSegments2(new LineSegmentsGeometry().setPositions(at), new LineMaterial({ color: colour, linewidth: width, depthTest: false, depthWrite: false, fog: false, transparent: true }))
  mesh.frustumCulled = false
  return mesh
}

export class Graph {
  constructor(scene, plan) {
    this.scene = scene
    this.group = new THREE.Group()
    this.group.add(lines(plan.paths, GREEN, 2), lines(plan.roads, BLUE, 4.5))
    this.labels = []
    this.roosts = new THREE.Group()
    this.group.add(this.roosts)
    for (const [kind, mark] of Object.entries(MARKS)) {
      const host = kind === 'roosts' ? this.roosts : this.group
      const dot = picture(64, 64, (c) => { const p = new Path2D(outline(mark.shape, 64)); c.fillStyle = mark.colour; c.fill(p); c.lineWidth = 6; c.strokeStyle = '#fff'; c.stroke(p) })
      plan[kind].forEach((s, i) => {
        const sprite = new THREE.Sprite(dot)
        sprite.scale.setScalar(kind === 'towns' ? 0.036 : 0.028)
        sprite.position.set(s.x, s.y + LIFT, s.z)
        const text = `${mark.label} ${i + 1}${s.snow ? ' (snow)' : ''}`
        const label = new THREE.Sprite(picture(320, 48, (c) => { c.font = '600 32px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 8; c.lineJoin = 'round'; c.strokeStyle = '#0a1424'; c.strokeText(text, 160, 24); c.fillStyle = '#fff'; c.fillText(text, 160, 24) }))
        label.center.set(0.5, -0.45)
        label.scale.set(0.22, 0.033, 1)
        label.position.copy(sprite.position)
        label.userData.near = mark.near
        sprite.renderOrder = 11; label.renderOrder = 12
        host.add(sprite, label)
        this.labels.push(label)
      })
    }
    this.group.children[0].renderOrder = 9; this.group.children[1].renderOrder = 10
    scene.add(this.group)
  }

  update(head) {
    for (const l of this.labels) l.visible = l.position.distanceTo(head) < l.userData.near
  }

  dispose() {
    this.scene.remove(this.group)
    this.group.traverse((o) => {
      if (o.material) { o.material.map?.dispose(); o.material.dispose() }
      if (o.isLineSegments2) o.geometry.dispose()
    })
  }
}
