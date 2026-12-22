// Which creatures ship a marionette, and the coats it is photographed in (tools/marionettes/bake.mjs bakes them, scripts/check-marionettes.mjs holds the files to this list).
import { marionetteId } from '../../src/v2/render/marionettes.js'
import { ROSTER } from '../../src/v2/render/marionette-trial.js'
import { SKINS, SKIN_FILES, SKIN_PX } from '../../src/v2/render/skins.js'
import { TRADES } from '../../src/v2/layers/trades.js'
import { CRITTER_GLB } from '../../src/v2/render/critters.js'
import { FROG_ANIM_URL } from '../../src/v2/render/frog-anim.js'
import { folkClips, giftClips, leafkinClips } from '../../src/v2/render/arm-clips.js'
import { striderClips } from '../../src/v2/render/strider-clips.js'
import { BARE_MARIONETTE, STRIDER, bareStrider } from '../../src/v2/render/striders.js'

// Coats past its own map, in puppet.skin's order: layers of public/creatures/skins/<id>.webp.
const COATS = new Map([
  ...Object.entries(SKIN_FILES).map(([key, id]) => [id, SKINS[key].length]),
  ...Object.entries(TRADES.wear).map(([id, list]) => [id, list.length]),
])

// The clips a layer makes at load, made here too: a far body plays them from its marionette. Each creature's layers may each add only some; this is all of them.
const made = (make) => (asset) => make({ ...asset, ...asset.extras, clips: [...asset.clips] })
const strider = made((asset) => ({ ...asset, clips: striderClips(asset) }))
const BODY = {
  'creatures/human-female-a.glb': made(folkClips),
  'creatures/human-male-a.glb': made(folkClips),
  [CRITTER_GLB.leafkin]: made(leafkinClips),
  [CRITTER_GLB.snowman]: made(giftClips),
  [STRIDER.url]: strider,
}

/** `[{ id, url, extras, coats, strip, body }]`: `strip` the url of its `coats` extra ones, null for none; `body` the asset (puppet.js) it is cut from, given the one loaded (load.js). */
export const SPECIES = ROSTER.map(({ url, extras }) => {
  const id = marionetteId(url), coats = COATS.get(id) ?? 0
  return { id, url, extras, coats, strip: coats ? `creatures/skins/${id}.webp` : null, body: BODY[url] ?? ((asset) => asset) }
})
SPECIES.push({ ...SPECIES.find((s) => s.url === STRIDER.url), id: BARE_MARIONETTE, body: (asset) => bareStrider(strider(asset)) })
// The frog's bones and clips are in `anim`, not its mesh's file: frog-body.js makes its asset of the two.
SPECIES.push({ id: marionetteId(CRITTER_GLB.frog), url: CRITTER_GLB.frog, anim: FROG_ANIM_URL, extras: null, coats: 0, strip: null, body: (asset) => asset })
// No bones and no clips: one picture of it at rest (marionette-cut.js cutStill).
SPECIES.push({ id: marionetteId(CRITTER_GLB.grasshopper), url: CRITTER_GLB.grasshopper, still: true, extras: null, coats: 0, strip: null, body: (asset) => asset })
export { SKIN_PX }

/** The files under public/ whose pixels a species' pictures are taken from. */
export const skinFiles = ({ url, strip }) => [url.replace(/\.glb$/, '.webp'), ...(strip ? [strip] : [])]
