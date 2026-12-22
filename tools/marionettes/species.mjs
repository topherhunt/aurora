// Which creatures ship a marionette, and with which clips (tools/marionettes/bake.mjs bakes them, scripts/check-marionettes.mjs holds the files to this list).
import { marionetteId } from '../../src/v2/render/marionettes.js'
import { ROSTER } from '../../src/v2/render/marionette-trial.js'
import { CLIPS, ONE_SHOT, PET_CLIPS } from '../../src/v2/render/wildlife.js'
import { CRITTER_GLB } from '../../src/v2/render/critters.js'

// The wildlife live as marionettes past their mesh, so they carry every clip they play.
const FULL = new Map([
  ...Object.entries(PET_CLIPS).map(([key, pets]) => [CRITTER_GLB[key], [...CLIPS, ...pets]]),
  [CRITTER_GLB.dragon, ['idle', 'walk', 'run', 'fly', 'glide']],
])

/** `[{ id, url, extras, clips: [{ name, loops }] }]` */
export const SPECIES = ROSTER.map(({ url, extras, clip }) => ({
  id: marionetteId(url), url, extras,
  clips: (FULL.get(url) ?? [...new Set(['idle', clip])]).map((name) => ({ name, loops: !ONE_SHOT.has(name) })),
}))
