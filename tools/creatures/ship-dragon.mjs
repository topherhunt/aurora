// Ships the four-legged dragons, one GLB each, into public/creatures/:
//
//   node tools/creatures/ship-dragon.mjs [id ...]
//
// ship-skinned.mjs does the work over the `dragon` plan; `walk` and `run` ship a ground speed, the rest (flight included) take theirs
// from the world (render/dragons.js). The rig map names its own far tier, so the two ship as meshed: 4,000 triangles near, 500 far.

import { fileURLToPath } from 'node:url'
import { shipSkinned } from './ship-skinned.mjs'

export const DRAGONS = ['azure-dragon']
export const GAITS = ['walk', 'run']

export const shipDragon = (id) => shipSkinned(id, { plan: 'dragon', gaits: GAITS, key: 'dragon', generator: 'tools/creatures/ship-dragon.mjs' })

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const wanted = process.argv.slice(2)
  for (const id of wanted.length ? wanted : DRAGONS) shipDragon(id)
}
