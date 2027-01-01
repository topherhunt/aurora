import THREE from '../../three-instance.js'
import { ARROW_M, GRIP, QUIVER_ARROWS, QUIVER_M, bendBow, tipsOf } from '../archery.js'

// Every bow, string, quiver and arrow drawn, whoever's they are: one InstancedMesh each (design/57-archery.md "Draws"), built
// once and outliving the rooms. The hands hand over each bow they hold or let lie as they pose it (begin, put, end); Archery then
// turns the drawn ones and adds the rest, and flush() writes the frame. While her hands draw over the menu, what is in them goes
// to the meshes of `overMesh` instead, among them.

const BOWS = 64
const QUIVERS = 16
const ARROWS = 192
// Her three hands' over the menu.
const OVER = 3
const STRING_M = 0.004
// The string is never thinner than this at a metre, about a Quest 2 pixel, or it breaks up into dots.
const STRING_AT_1M = 0.0011

/** An arrow: nock at the origin, tip at +X, coloured by vertex. */
export function arrowGeometry() {
  const pos = [], nrm = [], col = []
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color()
  const tri = (p, q, r, hex) => {
    n.crossVectors(a.subVectors(q, p), b.subVectors(r, p)).normalize()
    c.set(hex)
    for (const v of [p, q, r]) { pos.push(v.x, v.y, v.z); nrm.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b) }
  }
  const quad = (p, q, r, s, hex) => { tri(p, q, r, hex); tri(p, r, s, hex) }
  const ring = (x, r, k) => new THREE.Vector3(x, r * Math.cos(k * Math.PI / 2), r * Math.sin(k * Math.PI / 2))
  const neck = ARROW_M - 0.055
  const tip = new THREE.Vector3(ARROW_M, 0, 0), back = new THREE.Vector3(neck, 0, 0)
  for (let k = 0; k < 4; k++) {
    quad(ring(0, 0.0045, k), ring(0, 0.0045, k + 1), ring(neck, 0.0045, k + 1), ring(neck, 0.0045, k), 0xa98352)
    tri(ring(neck, 0.012, k), ring(neck, 0.012, k + 1), tip, 0x6e747c)
    tri(ring(neck, 0.012, k + 1), ring(neck, 0.012, k), back, 0x4a4e55)
  }
  for (let k = 0; k < 3; k++) {
    const t = (k * 2 * Math.PI) / 3 + Math.PI / 2
    const v = (x, r) => new THREE.Vector3(x, r * Math.cos(t), r * Math.sin(t))
    const vane = [v(0.02, 0.004), v(0.02, 0.026), v(0.1, 0.02), v(0.14, 0.004)], hex = k === 0 ? 0xb8402f : 0xe6dfcd
    quad(...vane, hex)
    quad(...vane.reverse(), hex)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeBoundingBox()
  return g
}

/** A strip a metre along Y and a metre wide, facing +Z. */
function stringGeometry() {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  return g
}

function geometryOf(asset) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(asset.pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(asset.nrm), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(asset.uv), 2))
  g.setIndex(asset.idx)
  return g
}

const _a = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3()
const _m = new THREE.Matrix4()

export class ArcheryPools {
  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'v2-archery'
    this.overMesh = new THREE.Group()
    this.overMesh.name = 'v2-archery-over'
    const over = this.overMesh
    // hands.js's overlay test asks each child of its over group how many it draws.
    Object.defineProperty(over, 'count', { get: () => over.children.reduce((n, m) => n + m.count, 0) })
    this.raised = false
    // The bow's { geometry, material } once worn, and how far its string rests behind the grip.
    this.bow = null
    this.brace = 0
    // This frame's: { rec, matrix, hers, strung }.
    this.bows = []
    this.sets = null
    this.strings = []
  }

  /** The shipped bow and quiver (critters.js loadCritterGlb, origin [0, 0, 0]); `patch` lights a material as the held tools are. */
  wear(bow, quiver, patch) {
    if (this.bow !== null) throw new Error('ArcheryPools.wear: already wearing its meshes')
    const lit = (params) => patch(new THREE.MeshLambertMaterial(params))
    this.bow = { geometry: bendBow(geometryOf(bow)), material: lit({ map: bow.map }) }
    this.tips = tipsOf(this.bow.geometry)
    this.brace = GRIP.x - (this.tips[0].x + this.tips[1].x) / 2
    if (!(this.brace > 0.05)) throw new Error(`ArcheryPools.wear: the string rests ${this.brace.toFixed(3)} m behind the grip: is the bow's belly toward +X?`)
    const quiverGeo = geometryOf(quiver).scale(QUIVER_M, QUIVER_M, QUIVER_M)
    const set = (name, geometry, material, cap, overCap) => {
      const mesh = (cap, name) => {
        const m = new THREE.InstancedMesh(geometry, material, cap)
        m.name = name
        m.frustumCulled = false
        m.count = 0
        m.visible = false
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        return m
      }
      const s = { mesh: mesh(cap, `v2-${name}`), over: overCap ? mesh(overCap, `v2-${name}-over`) : null, n: 0, o: 0 }
      this.group.add(s.mesh)
      if (s.over) this.overMesh.add(s.over)
      return s
    }
    this.sets = {
      bow: set('bows', this.bow.geometry, this.bow.material, BOWS, OVER),
      string: set('bowstrings', stringGeometry(), lit({ color: 0xd8ccb0 }), BOWS * 2, OVER * 2),
      quiver: set('quivers', quiverGeo, lit({ map: quiver.map }), QUIVERS, 0),
      arrow: set('arrows', arrowGeometry(), lit({ vertexColors: true }), ARROWS, OVER),
    }
  }

  // hands.js's frame.
  begin() { this.bows.length = 0 }

  put(rec, matrix, hers) { this.bows.push({ rec, matrix: matrix.clone(), hers, strung: false }) }

  end() {}

  // Every bow's geometry is the one, and it has no instanced values.
  attrOf(name) { throw new Error(`ArcheryPools.attrOf: a bow has no ${name}`) }

  /** The bow `b`'s string, to `nock` (world) or, null, straight between its tips. */
  string(b, nock) {
    if (b.strung) throw new Error('ArcheryPools.string: strung twice in a frame')
    b.strung = true
    const [top, foot] = this.tips.map((t) => t.clone().applyMatrix4(b.matrix))
    const mid = nock === null ? top.clone().add(foot).multiplyScalar(0.5) : nock.clone()
    this.strings.push({ from: top, to: mid, hers: b.hers, s: b.matrix.getMaxScaleOnAxis() }, { from: foot, to: mid, hers: b.hers, s: b.matrix.getMaxScaleOnAxis() })
  }

  /** A quiver and the arrows in it. It hangs at a hip, not in a hand, so hers stays in the world while the menu is up. */
  quiver(matrix) {
    this._write(this.sets.quiver, matrix, false)
    for (const a of QUIVER_ARROWS) this.arrow(_m.multiplyMatrices(matrix, a), false)
  }

  arrow(matrix, hers) { this._write(this.sets.arrow, matrix, hers) }

  _write(set, matrix, hers) {
    const over = hers && this.raised
    const mesh = over ? set.over : set.mesh
    const i = over ? set.o++ : set.n++
    if (i >= mesh.instanceMatrix.count) throw new Error(`ArcheryPools: ${mesh.name} is full at ${mesh.instanceMatrix.count}`)
    mesh.setMatrixAt(i, matrix)
  }

  /** The end of the frame, seen from `eye`: everything handed over is drawn, and the next frame starts empty. */
  flush(eye) {
    for (const b of this.bows) this._write(this.sets.bow, b.matrix, b.hers)
    for (const { from, to, hers, s } of this.strings) {
      const long = _y.subVectors(to, from).length()
      _z.subVectors(eye, _a.lerpVectors(from, to, 0.5))
      const wide = Math.max(STRING_M * s, STRING_AT_1M * _z.length())
      _y.divideScalar(long)
      _x.crossVectors(_y, _z)
      if (_x.lengthSq() < 1e-9) _x.set(1, 0, 0)
      _x.normalize()
      _z.crossVectors(_x, _y)
      _m.makeBasis(_x.multiplyScalar(wide), _y.multiplyScalar(long), _z).setPosition(from)
      this._write(this.sets.string, _m, hers)
    }
    this.strings.length = 0
    for (const set of Object.values(this.sets)) {
      for (const [mesh, n] of [[set.mesh, set.n], [set.over, set.o]]) {
        if (mesh === null) continue
        mesh.count = n
        mesh.visible = n > 0
        if (n === 0) continue
        // Only the drawn slots go up. Cleared first: a mesh not drawn uploads nothing, and its ranges would pile up.
        mesh.instanceMatrix.clearUpdateRanges()
        mesh.instanceMatrix.addUpdateRange(0, n * 16)
        mesh.instanceMatrix.needsUpdate = true
      }
      set.n = set.o = 0
    }
  }
}
