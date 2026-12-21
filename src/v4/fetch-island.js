// The baked island over the network, opened once for the page: the game's overworld and the grass bench stand on it.
import { earlyFetch } from '../v2/early-fetch.js'
import { BAKE_DIR, loadIsland } from './bake.js'
import { openIsland } from './world.js'

async function read(name) {
  const url = `${BAKE_DIR}/${name}`, res = await earlyFetch(url, { cache: 'no-cache' })
  if (!res.ok) throw new Error(`load ${url} failed: HTTP ${res.status}`)
  return new Uint8Array(await res.arrayBuffer())
}

let opened = null
/** openIsland's `{ plan, heightmap, window, fine, doc }`, the same one for every caller. */
export const fetchIsland = () => (opened ??= loadIsland(read).then(openIsland))
