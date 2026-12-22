import THREE from '../../three-instance.js'
import { weldTree } from '../../props/tree-bank.js'
import { buildRaggedPine } from '../../props/pine-ragged.js'
import { buildScotsPine } from '../../props/pine-scots.js'

// Dresses the near trees as another pine for the `tree trace` battery and the `near trees` row (design/55-ragged-trees.md). The new geometry goes on the trees' own meshes, so the instances, the material, the wind, the snow and the dissolves are the ones that ship and a trace prices the shape alone.

const PINES = { ragged: buildRaggedPine, scots: buildScotsPine }

// The tiers that are whole trees. Both wear the full mesh: these pines have no coarser one.
const MESH_TIERS = 2

export class NearPines {
  constructor(trees) {
    this.trees = trees
    this.worn = null
    const { batch, variantCount } = trees
    this.meshes = []
    for (let g = 0; g < MESH_TIERS * variantCount; g++) this.meshes.push(batch.meshes[g], batch.meshes[batch.twin[g]])
    /** name -> one geometry a mesh, `shipped` the trees' own. */
    this.sets = { shipped: this.meshes.map((m) => m.geometry) }
  }

  /** Draw the near trees as `name` ('ragged' or 'scots'), or as they ship for null. */
  wear(name) {
    const set = (this.sets[name ?? 'shipped'] ??= this._build(name))
    this.meshes.forEach((mesh, i) => { mesh.geometry = set[i] })
    this.worn = name
  }

  /** One welded pine under each mesh's own per-instance attributes, which the arena reads off whichever geometry the mesh holds. */
  _build(name) {
    if (!PINES[name]) throw new Error(`near-pines: no pine "${name}"`)
    const built = PINES[name]()
    const tree = weldTree('pine', built, { photo: false })
    built.trunk.dispose()
    built.foliage.dispose()
    return this.sets.shipped.map((own) => {
      const geo = new THREE.BufferGeometry()
      for (const key in tree.attributes) geo.setAttribute(key, tree.attributes[key])
      for (const key in own.attributes) if (own.attributes[key].isInstancedBufferAttribute) geo.setAttribute(key, own.attributes[key])
      geo.setIndex(tree.index)
      geo.boundingBox = tree.boundingBox
      geo.boundingSphere = tree.boundingSphere
      return geo
    })
  }

  /** How many trees a pine stands in for now, by tier. */
  counts() {
    return { high: this.trees.tierN[0], mid: this.trees.tierN[1] }
  }

  /** Before the trees' own dispose, which takes the geometry each mesh holds. */
  dispose() {
    this.wear(null)
    for (const name in this.sets) if (name !== 'shipped') for (const geo of this.sets[name]) geo.dispose()
  }
}
