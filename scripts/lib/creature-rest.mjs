// A shipped creature's vertices as it is drawn at bind, in the frame its layer places it by (x forward, y up, z to its side):
// each one carried by its Hips root's rest transform times that bone's inverse bind, which leave its head on +x.

import * as THREE from 'three'
import { readGlb } from '../../tools/creatures/apply-rig-edit.mjs'

export function restVertices(file) {
  const { json, bin } = readGlb(file)
  const skin = json.skins[0], ja = json.accessors[skin.inverseBindMatrices], jv = json.bufferViews[ja.bufferView]
  const j = skin.joints.findIndex((n) => json.nodes[n].name === 'Hips')
  if (j < 0) throw new Error(`${file}: no Hips joint`)
  const hips = json.nodes[skin.joints[j]], at = (jv.byteOffset ?? 0) + (ja.byteOffset ?? 0) + j * 64
  const ibm = new THREE.Matrix4().fromArray(Array.from({ length: 16 }, (_, i) => bin.readFloatLE(at + i * 4)))
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...hips.translation), new THREE.Quaternion(...hips.rotation), new THREE.Vector3(1, 1, 1)).multiply(ibm)
  const acc = json.accessors[json.meshes[0].primitives[0].attributes.POSITION], bv = json.bufferViews[acc.bufferView]
  const stride = bv.byteStride ?? 12, v = new THREE.Vector3(), out = []
  for (let i = 0; i < acc.count; i++) {
    const o = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0) + i * stride
    out.push(v.set(bin.readFloatLE(o), bin.readFloatLE(o + 4), bin.readFloatLE(o + 8)).applyMatrix4(m).toArray())
  }
  return { vertices: out, extras: json.scenes[0].extras }
}
