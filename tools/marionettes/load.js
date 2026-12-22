// A species' body as the cutter takes it, in the browser: for bake.html and score.js.
import THREE from '../../src/three-instance.js'
import { loadCritterGlb } from '../../src/v2/render/critters.js'
import { loadFrogAnim } from '../../src/v2/render/frog-anim.js'
import { loadSkinnedAsset } from '../../src/v2/render/puppet.js'
import { frogBody } from './frog-body.js'

export async function loadBody({ url, extras, anim, still, body }) {
  if (!anim && !still) return body(await loadSkinnedAsset(`/${url}`, { extras }))
  const mesh = await loadCritterGlb(`/${url}`)
  const g = new THREE.BufferGeometry().setIndex(mesh.idx)
  for (const [name, array, size] of [['position', mesh.pos, 3], ['normal', mesh.nrm, 3], ['uv', mesh.uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(array, size))
  if (still) return body({ skeleton: null, tiers: [g], map: mesh.map })
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(mesh.skinWeight, 4))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(mesh.skinIndex, 4))
  return body(frogBody(g, mesh.map, await loadFrogAnim(`/${anim}`)))
}
