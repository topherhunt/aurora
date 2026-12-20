import THREE from '../../three-instance.js'
import { TRADES } from '../layers/trades.js'
import { SKIN_PX } from './skins.js'
import { gltfLoader } from './critters.js'
import { cullTripoBackfaces } from '../../tripo-culling.js'

// The two meshes every person is drawn on (townsfolk, travellers, castle folk, ghosts, peers), each wearing its trades as skins
// (layers/trades.js TRADES.wear): a vertical strip beside the mesh, 256 px a trade, packed by tools/creatures/human-skins/pack.mjs.

export const PEOPLE_MESHES = Object.keys(TRADES.wear)
export const meshUrl = (mesh) => `creatures/${mesh}.glb`
const stripUrl = (mesh) => `creatures/skins/${mesh}.webp`
const scenes = new Map()
/** A mesh's GLTF, culled, loaded once: a caller clones its scene (SkeletonUtils) before posing it. */
export function loadPersonGltf(mesh) {
  if (!scenes.has(mesh)) scenes.set(mesh, gltfLoader().then((l) => l.loadAsync(meshUrl(mesh))).then((gltf) => { cullTripoBackfaces(gltf.scene); return gltf }))
  return scenes.get(mesh)
}
// setSkins' glow: a person glows nowhere, their skins' alpha opaque.
export const NO_GLOW = { value: 0 }

function mipmapped(t) {
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

const strips = new Map()

/**
 * `mesh`'s skins, decoded once a session: `array`, every trade a layer, for a baked pool's setSkins; `maps[skin - 1]`, one trade's
 * layer alone for a body drawn through its own material. The maps view the strip's pixels; only the ones drawn are uploaded.
 */
export function loadWear(mesh) {
  let promise = strips.get(mesh)
  if (promise) return promise
  promise = (async () => {
    const n = TRADES.wear[mesh].length
    const res = await fetch(stripUrl(mesh))
    if (!res.ok) throw new Error(`people: ${stripUrl(mesh)} answered ${res.status}`)
    const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    if (bmp.width !== SKIN_PX || bmp.height !== SKIN_PX * n) throw new Error(`people: ${mesh}'s strip is ${bmp.width}x${bmp.height}, TRADES.wear wants ${SKIN_PX}x${SKIN_PX * n}`)
    const cv = new OffscreenCanvas(bmp.width, bmp.height)
    const g = cv.getContext('2d', { willReadFrequently: true })
    g.drawImage(bmp, 0, 0)
    bmp.close()
    const data = new Uint8Array(g.getImageData(0, 0, cv.width, cv.height).data.buffer)
    const layer = SKIN_PX * SKIN_PX * 4
    return {
      array: mipmapped(new THREE.DataArrayTexture(data, SKIN_PX, SKIN_PX, n)),
      maps: Array.from({ length: n }, (_, i) => mipmapped(new THREE.DataTexture(data.subarray(i * layer, (i + 1) * layer), SKIN_PX, SKIN_PX))),
    }
  })()
  strips.set(mesh, promise)
  return promise
}
