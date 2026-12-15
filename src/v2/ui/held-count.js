import THREE from '../../three-instance.js'

// How many small things a hand holds, a number at the upper right of them, turned to her. Its metres are at her own scale.
const SIZE = [0.06, 0.04]
const OFF = new THREE.Vector3(0.045, 0.04, 0.03)
const PX = [96, 64]

const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _o = new THREE.Vector3()

export class HeldCounts {
  /** `canvasOf(w, h)` answers { ctx, texture }, `paint(ctx, w, h, n)` draws the number, `upload(texture)` sends it. */
  constructor(parent, keys, { canvasOf, paint, upload }) {
    this.paint = paint
    this.upload = upload
    this.tags = new Map()
    const plane = new THREE.PlaneGeometry(...SIZE)
    for (const key of keys) {
      const { ctx, texture } = canvasOf(...PX)
      const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false, fog: false }))
      mesh.name = `v2-held-count-${key}`
      mesh.matrixAutoUpdate = false
      mesh.visible = false
      parent.add(mesh)
      this.tags.set(key, { mesh, ctx, n: 0 })
    }
  }

  /** One frame, after hands.update: each hand's number while `shown` and it holds a `small` kind. `turn` is her view's world rotation. */
  update(hands, shown, small, turn, scale) {
    for (const [key, tag] of this.tags) {
      const rec = shown ? hands.holding(key) : null
      tag.mesh.visible = rec !== null && small.includes(rec.kind)
      if (!tag.mesh.visible) continue
      if (tag.n !== rec.count) {
        tag.n = rec.count
        this.paint(tag.ctx, ...PX, rec.count)
        this.upload(tag.mesh.material.map)
      }
      _p.setFromMatrixPosition(hands.heldFrame(key, _m)).add(_o.copy(OFF).multiplyScalar(scale).applyQuaternion(turn))
      tag.mesh.matrix.compose(_p, turn, _s.setScalar(scale))
      tag.mesh.matrixWorldNeedsUpdate = true
    }
  }
}
