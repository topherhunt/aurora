import THREE from '../../three-instance.js'
import { buildTreeTier } from '../../props/tree-bank.js'

// Dresses the near trees as `tree-v8.js`'s pine for the `tree trace` battery and the `near trees` row (design/55-ragged-trees.md). The geometry goes on the trees' own meshes, so the instances, the material, the wind, the snow and the dissolves are the ones that ship and a trace prices the shape alone.

// The tiers that are whole trees; each wears the old pine's own mesh of that tier.
const MESH_TIERS = 2

export class NearPines {
  constructor(trees) {
    this.trees = trees
    const { batch, variantCount } = trees
    this.meshes = []
    this.tierOf = []
    for (let g = 0; g < MESH_TIERS * variantCount; g++) {
      const tier = Math.floor(g / variantCount)
      this.meshes.push(batch.meshes[g], batch.meshes[batch.twin[g]])
      this.tierOf.push(tier, tier)
    }
    this.shipped = this.meshes.map((m) => m.geometry)
    this.old = null
  }

  /** Draw the near trees as the old pine, or as they ship. */
  wearOld(on) {
    if (on) this.old ??= this._build()
    const set = on ? this.old : this.shipped
    this.meshes.forEach((mesh, i) => { mesh.geometry = set[i] })
  }

  /** The old pine under each mesh's own per-instance attributes, which the arena reads off whichever geometry the mesh holds. */
  _build() {
    const tiers = Array.from({ length: MESH_TIERS }, (_, t) => buildTreeTier('pine', t))
    return this.shipped.map((own, i) => {
      const tree = tiers[this.tierOf[i]], geo = new THREE.BufferGeometry()
      for (const key in tree.attributes) geo.setAttribute(key, tree.attributes[key])
      for (const key in own.attributes) if (own.attributes[key].isInstancedBufferAttribute) geo.setAttribute(key, own.attributes[key])
      geo.setIndex(tree.index)
      geo.boundingBox = tree.boundingBox
      geo.boundingSphere = tree.boundingSphere
      return geo
    })
  }

  /** How many trees stand in the mesh tiers now, by tier. */
  counts() {
    return { high: this.trees.tierN[0], mid: this.trees.tierN[1] }
  }

  /** Before the trees' own dispose, which takes the geometry each mesh holds. */
  dispose() {
    this.wearOld(false)
    if (this.old) for (const geo of this.old) geo.dispose()
  }
}
