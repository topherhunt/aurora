// Ships the Rumpus, the cave's wild card (design/48-cave-creatures.md), to public/creatures/rumpus.glb:
//
//   node tools/creatures/ship-rumpus.mjs
//
// ship-skinned.mjs does the mesh over the `rumpus` clip library; walk and run carry it forward. Its pupil, its teeth and the inside of its mouth are then painted into the map (rumpus-paint.mjs). Its four sounds are already in public/sounds/rumpus-*.mp3.

import { fileURLToPath } from 'node:url'
import { rigRumpus } from './rig-rumpus.mjs'
import { toothDepth } from './rumpus-mouth.mjs'
import { paintShipped } from './rumpus-paint.mjs'
import { shipSkinned } from './ship-skinned.mjs'

/** How hard the lower tiers hold the tooth row and the eyes in place: unheld, the lips pull apart and the dark inside shows through a shut mouth, and the pupils go. */
const TEETH_HOLD = 40, EYE_HOLD = 15
const EYES = [[0.19, 0.31, -0.447], [-0.01, 0.31, -0.447]], EYE_R = 0.03
const hold = (...p) => (toothDepth(p) > -0.002 ? TEETH_HOLD : EYES.some((e) => Math.hypot(...e.map((x, k) => x - p[k])) < EYE_R) ? EYE_HOLD : 0)

export function shipRumpus() {
  const shipped = shipSkinned('rumpus', { plan: 'rumpus', gaits: ['walk', 'run'], key: 'rumpus', generator: 'tools/creatures/ship-rumpus.mjs', hold })
  paintShipped(shipped.out, shipped.out.replace(/\.glb$/, '.webp'), rigRumpus({ write: false }).mouth)
  return shipped
}

if (process.argv[1] === fileURLToPath(import.meta.url)) shipRumpus()
