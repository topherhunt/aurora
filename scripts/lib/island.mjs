// The shipped island for the gates and the bakes: opened off public/world-v4 as the client opens it, and its world laid out live.
import { readFileSync } from 'node:fs'
import { BAKE_DIR, loadIsland } from '../../src/v4/bake.js'
import { islandHeight, openIsland } from '../../src/v4/world.js'
import { Layers } from '../../src/v2/layers/layers.js'
import { SEED } from '../../src/v2/config.js'
import { applyWorldPlan, planWorld } from '../../src/v2/layers/world-plan.js'

/** `{ plan, heightmap, window, fine, doc, layers, field }`: openIsland's, with its layers, bare of any generated road, and the field over them. */
export async function openShipped() {
  const island = openIsland(await loadIsland(async (name) => new Uint8Array(readFileSync(new URL(`../../public/${BAKE_DIR}/${name}`, import.meta.url)))))
  const layers = Layers.deserialize(island.doc)
  return { ...island, layers, field: islandHeight(island, layers) }
}

/** openShipped's, with the laid-out world as `world` and its records, fields, clefts and sites in the layers unless `apply` is false. */
export async function planShipped({ apply = true } = {}) {
  const island = await openShipped()
  const world = planWorld({ places: island.plan, field: island.field, layers: island.layers, seed: SEED })
  if (apply) applyWorldPlan(island.layers, world)
  return { ...island, world }
}
