// A species' body as the cutter takes it, in the browser: for bake.html and score.js.
import THREE from '../../src/three-instance.js'
import { loadCritterGlb } from '../../src/v2/render/critters.js'
import { loadFrogAnim } from '../../src/v2/render/frog-anim.js'
import { loadSkinnedAsset } from '../../src/v2/render/puppet.js'
import { frogBody } from './frog-body.js'

export async function loadBody({ url, extras, anim, body }) {
  if (!anim) return body(await loadSkinnedAsset(`/${url}`, { extras }))
  const [mesh, clips] = await Promise.all([loadCritterGlb(`/${url}`), loadFrogAnim(`/${anim}`)])
  const g = new THREE.BufferGeometry()
  for (const [name, array, size] of [['position', mesh.pos, 3], ['normal', mesh.nrm, 3], ['uv', mesh.uv, 2], ['skinWeight', mesh.skinWeight, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(array, size))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(mesh.skinIndex, 4))
  return body(frogBody(g.setIndex(mesh.idx), mesh.map, clips))
}
