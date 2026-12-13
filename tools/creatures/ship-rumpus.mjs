// Ships the Rumpus, the cave's wild card (design/48-cave-creatures.md), to public/creatures/rumpus.glb:
//
//   node tools/creatures/ship-rumpus.mjs
//
// ship-skinned.mjs does the mesh over the `rumpus` clip library; walk and run carry it forward. Its four sounds are already in public/sounds/rumpus-*.mp3.

import { fileURLToPath } from 'node:url'
import { shipSkinned } from './ship-skinned.mjs'

export function shipRumpus() {
  return shipSkinned('rumpus', { plan: 'rumpus', gaits: ['walk', 'run'], key: 'rumpus', generator: 'tools/creatures/ship-rumpus.mjs' })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) shipRumpus()
