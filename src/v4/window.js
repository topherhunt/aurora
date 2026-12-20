// The baked island as the v2 engine's height map (src/v2/height/heightmap.js): the 8 m world grid, resident, and the 2 m detail cut from the window in memory as tiles near the eye.
import { WORLD_SIZE } from '../v2/config.js'
import { JITTER } from '../v3/island.js'
import { TilePager } from '../v3/pager.js'
import { APRON, storedTexels, tileAt, tileBox, tileTexels, tilesWithin } from '../v3/tiles.js'
import { N, CELL, HALF } from './grid.js'
import { BASE_N, baseOf } from './generate.js'

const T = tileTexels(CELL), S = storedTexels(CELL)
const [FIRST] = tileAt(-HALF, -HALF), TILES = (N - 1) / T

/** The resident 8 m grid, for Heightmap.fromRaw. */
export function baseRaw({ h, sea }) {
  const data = baseOf(h, sea)
  let minY = Infinity, maxY = -Infinity
  for (const v of data) { minY = Math.min(minY, v); maxY = Math.max(maxY, v) }
  return { width: BASE_N, height: BASE_N, data, meta: { world: WORLD_SIZE, size: BASE_N, minY, maxY, encoding: 'rg16', exaggeration: 1 } }
}

/** The bumps 4, 2 and 1 m apart, which no file holds: computed where they are read, the same for every player. */
export const fineOf = (plan) => ({ seed: plan.seed, cell: CELL, jitter: JITTER })

/** One 2 m tile cut from the window, or null outside it, where the 8 m grid stands. */
export function windowTile(h, key) {
  const [tx, tz] = key.split(',').map((v) => Number(v) - FIRST)
  if (tx < 0 || tz < 0 || tx >= TILES || tz >= TILES) return null
  const out = new Float32Array(S * S), clamp = (v) => Math.max(0, Math.min(N - 1, v))
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) out[j * S + i] = h[clamp(tz * T - APRON + j) * N + clamp(tx * T - APRON + i)]
  return out
}

/** v3's pager, cutting its tiles from memory instead of reading a cache. */
export class WindowPager extends TilePager {
  constructor({ h, ...rest }) {
    super({ key: 'v4', ...rest })
    this.h = h
  }

  async _fetch(key) {
    const data = windowTile(this.h, key)
    this._loading.delete(key)
    if (data === null || this._dead || !tilesWithin(this._atX, this._atZ, this._atRadius).includes(key)) return
    this.store.put(key, data)
    this.terrain.putTile(key, data, tileBox(key, this.baseTexel))
  }
}
