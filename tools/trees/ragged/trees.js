import { buildRaggedPine } from '../../../src/props/pine-ragged.js'
import { buildScotsPine } from '../../../src/props/pine-scots.js'
import { weldTree } from '../../../src/props/tree-bank.js'
import { buildTreeV8, treeV8Species } from '../../../src/props/tree-v8.js'

/** The trees measure.mjs and shoot.mjs know: id -> its TREE_BANK_SPECIES name and its builder. `current` is the one a new tree is judged against. */
export const TREES = {
  current: { species: 'pine', build: () => buildTreeV8(treeV8Species('pine')) },
  ragged: { species: 'pine', build: buildRaggedPine },
  scots: { species: 'pine', build: buildScotsPine },
}

/** `{ foliage, geometry }`: the crown alone, and the whole tree as the game draws it. */
export function buildTree(id) {
  if (!TREES[id]) throw new Error(`no tree "${id}": ${Object.keys(TREES).join(', ')}`)
  const { species, build } = TREES[id], built = build()
  return { foliage: built.foliage, geometry: weldTree(species, built, { photo: false }) }
}
