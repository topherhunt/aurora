// The shipped people's skeletons and clips in Node, their pictures left out (which Node cannot decode).
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { readGlbChunks } from '../../tools/tripo-pack.mjs'
import { cloneBones } from '../../src/v2/render/puppet.js'
import { TOWNSFOLK } from '../../src/v2/render/townsfolk.js'
import { ARM_CLIPS, armClip } from '../../src/v2/render/arm-clips.js'

const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)])
const chunk = (type, data) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, data]) }

/** `public/<url>` as GLTFLoader parses it, its materials blank. */
export async function picturelessGlb(url) {
  const { json, bin } = readGlbChunks(`public/${url}`)
  for (const k of ['images', 'textures', 'extensionsUsed', 'extensionsRequired']) delete json[k]
  json.materials = json.materials.map(() => ({}))
  const body = Buffer.concat([chunk(0x4e4f534a, pad(Buffer.from(JSON.stringify(json)), 0x20)), chunk(0x004e4942, pad(bin, 0))])
  const head = Buffer.alloc(12)
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + body.length, 8)
  const glb = Buffer.concat([head, body])
  return new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
}

/** Mesh `name` (TOWNSFOLK.meshes) as Townsfolk.setAssets has its asset, less the pictures: `{ name, root, clips, arms, height, .. }`, the arm clips made. */
export async function personRig(name) {
  const gltf = await picturelessGlb(`creatures/${name}.glb`)
  let skeleton = null
  gltf.scene.traverse((o) => { if (o.isSkinnedMesh) skeleton = o.skeleton })
  const asset = { name, root: skeleton.bones.find((b) => !b.parent?.isBone), clips: gltf.animations, ...gltf.scene.userData.biped }
  for (const clip of Object.keys(ARM_CLIPS)) asset.clips.push(armClip(asset, clip))
  return asset
}
export const personRigs = () => Promise.all(TOWNSFOLK.meshes.map(personRig))

/** Where `clip` of `asset` has bones `names` at `t`, each { x, y, z } in its own units: x to its left, y up, z ahead. */
export function boneAt(asset, clip, t, names) {
  const copies = new Map(), root = cloneBones(asset.root, copies), mixer = new THREE.AnimationMixer(root)
  mixer.clipAction(asset.clips.find((c) => c.name === clip)).play()
  mixer.setTime(t)
  root.updateMatrixWorld(true)
  return names.map((n) => new THREE.Vector3().setFromMatrixPosition([...copies.values()].find((b) => b.name === THREE.PropertyBinding.sanitizeNodeName(n)).matrixWorld))
}
