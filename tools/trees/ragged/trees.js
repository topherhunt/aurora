import { buildRaggedPine } from '../../../src/props/pine-ragged.js'
import { buildScotsPine } from '../../../src/props/pine-scots.js'
import { weldTree } from '../../../src/props/tree-bank.js'
import { buildTreeV8, treeV8Lod, treeV8Species } from '../../../src/props/tree-v8.js'

/** The trees measure.mjs and shoot.mjs know: id -> its TREE_BANK_SPECIES name and its builder. `current` is the old pine, which a new tree is judged against. */
export const TREES = {
  current: { species: 'pine', build: (tier) => buildTreeV8(treeV8Lod(treeV8Species('pine'), tier)) },
  ragged: { species: 'ragged-pine', build: buildRaggedPine },
  scots: { species: 'scots-pine', build: buildScotsPine },
}

/** `{ foliage, geometry }`: the crown alone, and the whole tree as the game draws it, at mesh tier 0 or 1. */
export function buildTree(id, tier = 0) {
  if (!TREES[id]) throw new Error(`no tree "${id}": ${Object.keys(TREES).join(', ')}`)
  const { species, build } = TREES[id], built = build(tier)
  return { foliage: built.foliage, geometry: weldTree(species, built, { photo: false }) }
}
