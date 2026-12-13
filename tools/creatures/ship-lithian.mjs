// Ships the Lithian, the cave's sleeping boulder (design/48-cave-creatures.md), to public/creatures/lithian.glb:
//
//   node tools/creatures/ship-lithian.mjs
//
// ship-skinned.mjs does the work over its own `lithian` clip library; `stomp` is the one clip that carries it forward.

import { fileURLToPath } from 'node:url'
import { shipSkinned } from './ship-skinned.mjs'

export const shipLithian = () => shipSkinned('lithian', { plan: 'lithian', gaits: ['stomp'], key: 'lithian', generator: 'tools/creatures/ship-lithian.mjs' })

if (process.argv[1] === fileURLToPath(import.meta.url)) shipLithian()
