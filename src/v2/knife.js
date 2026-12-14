import THREE from '../three-instance.js'

// The smith's knife (items.js kind 'knife'): points in the frame of its shipped mesh (public/gen-props/items/knife.glb) as
// Items.wear centres it and makes it ITEMS.knife.size long: the point along -X, the handle along +X, the edge toward +Z and
// the blade's flat in XZ. HEEL to TIP, along the middle of the blade, is the edge that carves (main.js carveByHand).

export const TIP = new THREE.Vector3(-0.13, 0, 0)
export const HEEL = new THREE.Vector3(0.006, 0, 0)
// The point of the handle that sits in the fist: the middle of the wrap.
export const GRIP = new THREE.Vector3(0.07, 0, 0)
