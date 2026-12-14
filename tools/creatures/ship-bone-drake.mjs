// Ships the bone drake, the overworld's sleeping dragon skeleton, to public/creatures/bone-drake.glb:
//
//   node tools/creatures/ship-bone-drake.mjs
//
// ship-skinned.mjs does the work over its own `bone-drake` clip library; `walk` is the one clip that carries it forward.
// It ships the default ladder: unlike the cave's lithians, these are seen from across open ground.

import { fileURLToPath } from 'node:url'
import { shipSkinned } from './ship-skinned.mjs'

export const shipBoneDrake = () => shipSkinned('bone-drake', { plan: 'bone-drake', gaits: ['walk'], key: 'boneDrake', generator: 'tools/creatures/ship-bone-drake.mjs' })

if (process.argv[1] === fileURLToPath(import.meta.url)) shipBoneDrake()
