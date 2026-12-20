// ---------------------------------------------------------------------------
// Draws the sleighs (src/v2/sleighs.js): one InstancedMesh for up to
// MAX_SLEIGHS, from public/gen-props/sleigh.glb. The pose of each instance is
// the sleigh's drawn matrix, the same one the cargo's bed pose is cut from.
// Picks (the front for the rein, the bed for cargo) live in the logic module;
// they are passed through here.
// ---------------------------------------------------------------------------

import THREE from '../../three-instance.js'
import { MAX_SLEIGHS } from '../sleighs.js'
import { createGenPropMaterial } from './gen-props.js'
import { loadCritterGlb } from './critters.js'

export const SLEIGH_GLB = 'gen-props/sleigh.glb'

// The model's front, as the axis it points along in the file: '+z', '-z', '+x' or '-x'. The logic faces +z at yaw 0.
export const GLB_FRONT = '-x'
// The file is 1 long, its bed this far off the middle across.
const LENGTH_M = 2.2
const BED_OFF_M = 0.06
const FRONT_YAW = { '+z': 0, '-z': Math.PI, '+x': -Math.PI / 2, '-x': Math.PI / 2 }

/** The sleigh's geometry and map from its shipped GLB. Throws when the file is missing or not as expected. */
export async function loadSleighGlb(url = SLEIGH_GLB) {
  const a = await loadCritterGlb(url)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a.pos), 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(a.nrm), 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(a.uv), 2))
  geometry.setIndex(a.idx)
  // Its runners on the ground and its bed over the middle.
  geometry.scale(LENGTH_M, LENGTH_M, LENGTH_M)
  geometry.computeBoundingBox()
  geometry.translate(0, -geometry.boundingBox.min.y, -BED_OFF_M)
  geometry.computeBoundingBox()
  return { geometry, map: a.map }
}

// Room for the sleighs yeti are holding out, beside the world's own.
const HELD = 4

export class SleighMesh {
  /** sleighs: the Sleighs logic. geometry and map: loadSleighGlb's (a test page may pass a stand-in). */
  constructor({ sleighs, geometry, map }) {
    if (!sleighs || !geometry || !map) throw new Error('SleighMesh: sleighs, geometry and map are required')
    if (!(GLB_FRONT in FRONT_YAW)) throw new Error(`SleighMesh: GLB_FRONT is ${GLB_FRONT}`)
    this.sleighs = sleighs
    // Never fades: -1 would be a stamped dissolve, 1 is the arena's "solid" slot (material.js FADE_VERTEX).
    geometry.setAttribute('aPropFade', new THREE.InstancedBufferAttribute(new Float32Array(MAX_SLEIGHS + HELD).fill(1), 1))
    const material = createGenPropMaterial()
    material.map = map
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX_SLEIGHS + HELD)
    this.mesh.name = 'sleighs'
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.count = 0
    this._m = new THREE.Matrix4()
    this._k = new THREE.Vector3()
    this._f = new THREE.Matrix4().makeRotationY(FRONT_YAW[GLB_FRONT])
  }

  /** After Sleighs.update: writes each drawn matrix, then those of `held` ({ matrix, length }: snowmen.js carried). Hidden while it holds nothing. */
  update(held = []) {
    const list = this.sleighs.list()
    for (let i = 0; i < list.length; i++) {
      this._m.fromArray(list[i].matrix).multiply(this._f)
      this.mesh.setMatrixAt(i, this._m)
    }
    let n = list.length
    for (const h of held.slice(0, HELD)) {
      this._m.copy(h.matrix).scale(this._k.setScalar(h.length / LENGTH_M)).multiply(this._f)
      this.mesh.setMatrixAt(n++, this._m)
    }
    this.mesh.count = n
    this.mesh.visible = n > 0
    this.mesh.instanceMatrix.needsUpdate = true
  }

  /** Ray (origin, unit direction) against fronts and beds: { id, part, t } or null. */
  pick(ox, oy, oz, dx, dy, dz, maxT) { return this.sleighs.pickRay(ox, oy, oz, dx, dy, dz, maxT) }

  /** The front or bed nearest a hand within `reach` metres: { id, part, dist } or null. */
  nearHand(x, y, z, reach) { return this.sleighs.nearHand(x, y, z, reach) }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }
}
