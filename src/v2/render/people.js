import THREE from '../../three-instance.js'
import { TRADES } from '../layers/trades.js'
import { SKIN_PX, loadStrip } from './skins.js'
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

const strips = new Map()

/**
 * `mesh`'s skins, decoded once a session: `array`, every trade a layer, for a baked pool's setSkins; `maps[skin - 1]`, one trade's
 * layer alone for a body drawn through its own material. The maps view the strip's pixels; only the ones drawn are uploaded.
 */
export function loadWear(mesh) {
  let promise = strips.get(mesh)
  if (promise) return promise
  promise = loadStrip(stripUrl(mesh), SKIN_PX, TRADES.wear[mesh].length)
  strips.set(mesh, promise)
  return promise
}
