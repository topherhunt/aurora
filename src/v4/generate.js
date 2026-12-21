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

// Starts picked by eye, by seed; yaw as the viewer's camera has it, so she faces (-sin yaw, -cos yaw). Seed 1's is a beach on the west coast, facing the central massif across a bay.
const PICKED = { 1: { x: -1408.9, z: -127.8, yaw: -1.709 } }
const BOAT = { from: 6, to: 40, half: 1.9, under: 1 } // metres behind her searched, half the longest hull, water under it end to end

/** Her boat: the nearest point behind her, bow the way she faces, with BOAT.under of water under bow, middle and stern. */
function boatBehind(h, { x, z, yaw }) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), deep = (d) => sample(h, x - fx * d, z - fz * d) < -BOAT.under
  for (let d = BOAT.from; d <= BOAT.to; d += 0.5) if (deep(d - BOAT.half) && deep(d) && deep(d + BOAT.half)) return { x: Math.round((x - fx * d) * 10) / 10, z: Math.round((z - fz * d) * 10) / 10, yaw }
  throw new Error(`generate: no water ${BOAT.from}-${BOAT.to} m behind the start at ${x}, ${z} to float her boat`)
}

/** Where a new player stands: the picked start with her boat behind her, or else the gentlest road ground 50-140 m outside the lowest green town, with no boat. */
function spawnAt(h, { towns, roads }, seed) {
  const picked = PICKED[seed]
  if (picked) return { ...picked, y: Math.round(sample(h, picked.x, picked.z) * 10) / 10, boat: boatBehind(h, picked) }
  const town = towns.filter((t) => !t.snow).sort((a, b) => a.y - b.y)[0]
  let best = null
  for (const r of roads) for (let i = 0; i < r.pts.length; i += 3) {
    const d = Math.hypot(r.pts[i] - town.x, r.pts[i + 2] - town.z), s = slopeAt(h, cellAt(r.pts[i], r.pts[i + 2]), 3)
    if (d > 50 && d < 140 && (best === null || s < best.s)) best = { s, x: r.pts[i], z: r.pts[i + 2] }
  }
  return { x: best.x, z: best.z, y: Math.round(sample(h, best.x, best.z) * 10) / 10, town: town.id, yaw: Math.round(Math.atan2(best.x - town.x, best.z - town.z) * 1000) / 1000, boat: null }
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
  return { seed, sea, wet, heights: { massif, valleys: valleys.h, eased: eased.h, rock: rock.h, places }, stats: valleys.stats, plan: { seed, snow, lakes, dryBowls: dry.length, regions: eased.regions, ranges: rock.spots, spawn: spawnAt(places, plan, seed), ...plan } }
}
