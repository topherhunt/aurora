// The island's 2 m heights as the detail of the v2 engine's height map (Heightmap.attachTiles): the whole window, resident on every thread, so the ground is the same wherever she stands and for every player.
import { JITTER } from '../v3/island.js'
import { N, CELL, HALF } from './grid.js'
import { MID } from './codec.js'

/** The bumps 4, 2 and 1 m apart, which no file holds: computed where they are read, the same for every player. */
export const fineOf = (plan) => ({ seed: plan.seed, cell: CELL, jitter: JITTER })

export class WindowHeights {
  /** @param cm  the window as codec.js toCm has it: N * N whole centimetres over MID */
  constructor(cm) {
    if (!(cm instanceof Int16Array) || cm.length !== N * N) throw new Error(`WindowHeights: needs an Int16Array of ${N * N}, got ${cm?.length}`)
    this.cm = cm
  }

  /** Metres at (x, z), bilinear, or NaN outside the window, where the 8 m grid stands. */
  sample(x, z) {
    const u = (x + HALF) / CELL, v = (z + HALF) / CELL
    if (!(u >= 0 && v >= 0 && u <= N - 1 && v <= N - 1)) return NaN
    const i = Math.min(N - 2, u | 0), j = Math.min(N - 2, v | 0), fx = u - i, fz = v - j, k = j * N + i, cm = this.cm
    const a = cm[k], c = cm[k + N]
    return ((a + (cm[k + 1] - a) * fx) * (1 - fz) + (c + (cm[k + N + 1] - c) * fx) * fz + MID) / 100
  }
}
