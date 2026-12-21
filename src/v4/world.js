// The baked island as the game stands on it: its height map, its layers document and what the terrain workers are sent. The client, the bakes and the gates all open it here, so all of them have one ground.
import { Heightmap } from '../v2/height/heightmap.js'
import { V2Height } from '../v2/height/field.js'
import { RELIEF_DEFAULTS } from '../v2/height/relief.js'
import { Layers } from '../v2/layers/layers.js'
import { cyrb53Words } from '../v2/hash.js'
import { FineJitter } from '../v3/fine.js'
import { WindowHeights, fineOf } from './window.js'
import { baseRaw } from './base.js'
import { toCm } from './codec.js'
import { docOf } from './doc.js'

// The island was shaped with every relief knob off.
export const ISLAND_RELIEF = RELIEF_DEFAULTS

/** `{ plan, h, sea }` (bake.js loadIsland) as `{ plan, heightmap, window, fine, doc }`: `window` and `fine` are TerrainV2's options, `doc` the layers with the sea, lakes and snow in and no roads, which the world plan lays (v2/layers/world-plan.js). */
export function openIsland({ plan, h, sea }) {
  const raw = baseRaw({ h, sea }), window = toCm(h)
  // The 8 m grid alone does not tell two windows apart, and the far tiles are keyed on the meta (tin.js farTilesKey).
  raw.meta.window = cyrb53Words(new Uint32Array(window.slice(0, window.length - 1).buffer))
  const heightmap = Heightmap.fromRaw(raw)
  heightmap.attachTiles(new WindowHeights(window))
  return { plan, heightmap, window, fine: fineOf(plan), doc: docOf(plan, { ways: false }) }
}

/** The island's V2Height over `layers`. */
export const islandHeight = ({ plan, heightmap, fine }, layers = new Layers()) => new V2Height({ heightmap, layers, seed: plan.seed, relief: ISLAND_RELIEF, detail: new FineJitter(fine) })
