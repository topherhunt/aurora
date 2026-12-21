// The whole world's 8 m grid round the island's 2 m window, and the names of the generator's stages.
import { WORLD_HALF, WORLD_SIZE } from '../v2/config.js'
import { decimate } from '../v3/tiles.js'
import { N, CELL, HALF } from './grid.js'

export const BASE_CELL = 8, BASE_N = (2 * WORLD_HALF) / BASE_CELL + 1
export const OFF = (WORLD_HALF - HALF) / BASE_CELL // the window's first base texel
export const STAGES = ['massif', 'valleys', 'eased', 'rock', 'places', 'ponds'] // the heights kept, in order; lakes and snow move no ground

/** That grid, for Heightmap.fromRaw: `sea` outside the window, the 2 m heights filtered down inside it. */
export function baseRaw({ h, sea }) {
  const out = Float32Array.from(sea), { data, n } = decimate(h, N, BASE_CELL / CELL)
  for (let j = 0; j < n; j++) out.set(data.subarray(j * n, (j + 1) * n), (OFF + j) * BASE_N + OFF)
  let minY = Infinity, maxY = -Infinity
  for (const v of out) { minY = Math.min(minY, v); maxY = Math.max(maxY, v) }
  return { width: BASE_N, height: BASE_N, data: out, meta: { world: WORLD_SIZE, size: BASE_N, minY, maxY, encoding: 'rg16', exaggeration: 1 } }
}
