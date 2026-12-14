// Ships the Lithian, the cave's sleeping boulder (design/48-cave-creatures.md), to public/creatures/lithian.glb:
//
//   node tools/creatures/ship-lithian.mjs
//
// ship-skinned.mjs does the work over its own `lithian` clip library; `stomp` is the one clip that carries it forward. It ships tier 0 alone: at most six are drawn, all within `awakeM`, so a ladder would only add batches.
// Then lithian-eyes.mjs paints the eyes into the shipped map.

import { fileURLToPath } from 'node:url'
import { paintEyes } from './lithian-eyes.mjs'
import { shipSkinned } from './ship-skinned.mjs'

export function shipLithian() {
  shipSkinned('lithian', { plan: 'lithian', gaits: ['stomp'], key: 'lithian', generator: 'tools/creatures/ship-lithian.mjs', fractions: [] })
  const at = (f) => fileURLToPath(new URL(`../../public/creatures/${f}`, import.meta.url))
  console.log(`lithian.webp: eyes painted over ${paintEyes(at('lithian.glb'), at('lithian.webp'))} texels`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) shipLithian()
