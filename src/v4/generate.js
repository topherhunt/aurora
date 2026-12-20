// The island, layer by layer (_TERRAIN_V4_PROGRESS.md). Three-free: the bake runs it under node and /terrain-v4 in a worker.
import { WORLD_HALF } from '../v2/config.js'
import { decimate } from '../v3/tiles.js'
import { makeMacro } from './macro.js'
import { raiseValleys, easeRegions } from './shape.js'
import { raiseRock } from './rock.js'
import { fillLakes, growSnow } from './waters.js'
import { placeAll } from './places.js'
import { N, CELL, HALF, cellAt, sample, slopeAt } from './grid.js'

export const BASE_CELL = 8, BASE_N = (2 * WORLD_HALF) / BASE_CELL + 1
const OFF = (WORLD_HALF - HALF) / BASE_CELL // the window's first base texel
export const STAGES = ['massif', 'valleys', 'eased', 'rock', 'places'] // the heights kept, in order; lakes and snow move no ground

/** The whole world's 8 m grid: `sea` outside the window, the 2 m heights filtered down inside it. */
export function baseOf(h, sea) {
  const out = Float32Array.from(sea), { data, n } = decimate(h, N, BASE_CELL / CELL)
  for (let j = 0; j < n; j++) out.set(data.subarray(j * n, (j + 1) * n), (OFF + j) * BASE_N + OFF)
  return out
}

/** Where a new player stands: on the gentlest road ground 50-140 m outside the lowest green town. */
function spawnAt(h, { towns, roads }) {
  const town = towns.filter((t) => !t.snow).sort((a, b) => a.y - b.y)[0]
  let best = null
  for (const r of roads) for (let i = 0; i < r.pts.length; i += 3) {
    const d = Math.hypot(r.pts[i] - town.x, r.pts[i + 2] - town.z), s = slopeAt(h, cellAt(r.pts[i], r.pts[i + 2]), 3)
    if (d > 50 && d < 140 && (best === null || s < best.s)) best = { s, x: r.pts[i], z: r.pts[i + 2] }
  }
  return { x: best.x, z: best.z, y: Math.round(sample(h, best.x, best.z) * 10) / 10, town: town.id, yaw: Math.round(Math.atan2(best.x - town.x, best.z - town.z) * 1000) / 1000 }
}

export function generate({ seed, log = () => {} }) {
  let t = performance.now()
  const tick = (what) => { log(`${what} ${((performance.now() - t) / 1000).toFixed(1)} s`); t = performance.now() }
  const macro = makeMacro(seed), massif = new Float32Array(N * N), sea = new Float32Array(BASE_N * BASE_N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) massif[j * N + i] = macro(-HALF + i * CELL, -HALF + j * CELL)
  for (let j = 0; j < BASE_N; j++) for (let i = 0; i < BASE_N; i++) if (i < OFF || j < OFF || i >= BASE_N - OFF || j >= BASE_N - OFF) sea[j * BASE_N + i] = macro(-WORLD_HALF + i * BASE_CELL, -WORLD_HALF + j * BASE_CELL)
  tick('massif')
  const valleys = raiseValleys(massif), eased = easeRegions(valleys.h, seed)
  tick('valleys and eased regions')
  const rock = raiseRock(eased.h, eased.mask, seed)
  tick('cliffs and peaks')
  const { lakes, wet, dry } = fillLakes(rock.h, seed)
  tick('lakes')
  const snow = growSnow(rock.h, wet, seed)
  tick('snow')
  const { h: places, plan } = placeAll({ h: rock.h, rock: rock.mask, wet, snow, seed })
  tick('places')
  return { seed, sea, wet, heights: { massif, valleys: valleys.h, eased: eased.h, rock: rock.h, places }, stats: valleys.stats, plan: { seed, snow, lakes, dryBowls: dry.length, regions: eased.regions, ranges: rock.spots, spawn: spawnAt(places, plan), ...plan } }
}
