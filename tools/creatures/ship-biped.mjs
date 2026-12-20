// ---------------------------------------------------------------------------
// Ships the animated bipeds -- the abominable snowman, the leafkin, the bone friend and the two people meshes -- one GLB each
// into public/creatures/, each with its rig map and its clips built.
//
//   node tools/creatures/ship-biped.mjs [id ...]
//
// ship-skinned.mjs does the work; this file says the plan is `human`, that
// `walk` and `run` carry the body forward, and that the world reads the extras
// under `biped`, where `height` is the number it scales a standing figure by.
// ---------------------------------------------------------------------------

import { fileURLToPath } from 'node:url'
import { shipSkinned } from './ship-skinned.mjs'

// The two bodies every person is drawn on: one tier (each is one instanced pool), in the rig's own UV layout, which their skins are painted in.
export const HUMANS = ['human-male-a', 'human-female-a']
export const BIPEDS = ['abominable-snowman', 'leafkin', 'bone-friend', ...HUMANS]
export const GAITS = ['walk', 'run']

export const shipBiped = (id) => shipSkinned(id, { plan: 'human', gaits: GAITS, key: 'biped', generator: 'tools/creatures/ship-biped.mjs', ...(HUMANS.includes(id) ? { atlas: false, fractions: [] } : {}) })

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const wanted = process.argv.slice(2)
  for (const id of wanted.length ? wanted : BIPEDS) shipBiped(id)
}
