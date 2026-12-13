// A cave-in: one baked pile of stones (cavein-pile.js; render/cavein.js builds it) fitted to every choke as tiles across the passage, each turned its own way. Pure.
//
// The pile is in unit space: metres over its top every way, y from the floor at 0 to its top at 1, which is the roof. A tile scales it by (sx, sy, sz) and turns it `turn` about y from facing along the passage.
import { PILE } from './cavein-pile.js'
import { mulberry32 } from '../../sim/mathx.js'

// A tile's x, y and z scales stay within ASPECT of each other, so no stone reads as stretched; what that leaves past the passage is buried in its walls or roof.
const ASPECT = 1.6
// The share a tile overlaps its neighbours and the walls, and how far it is sunk under the floor, of its height.
const OVERLAP = 1.08
const SINK = 0.04
// A turned tile is scaled until the pile at this share of its height reaches both walls.
export const SPAN_H = 0.4

// The grid's cells in unit space: x, z and height.
const CELLS = []
PILE.height.forEach((cm, k) => { if (cm > 0) CELLS.push((PILE.x0 + (k % PILE.nx) * PILE.cell) / PILE.top, (PILE.z0 + Math.floor(k / PILE.nx) * PILE.cell) / PILE.top, cm / 100 / PILE.top) })

// `radius`: the farthest the pile reaches from its axis, in unit space.
export const CAVEIN = { radius: 0 }
for (let k = 0; k < CELLS.length; k += 3) CAVEIN.radius = Math.max(CAVEIN.radius, Math.hypot(CELLS[k], CELLS[k + 1]) + (0.75 * PILE.cell) / PILE.top)

/** Where a tile scaled (sx, sz) and turned `turn` stands at least unit height h, in metres from its centre: `across` the passage to the nearer side, `along` it to the farther end. */
export function caveinSpan(turn, sx, sz, h) {
  const c = Math.cos(turn), s = Math.sin(turn)
  let lo = 0, hi = 0, along = 0
  for (let k = 0; k < CELLS.length; k += 3) {
    if (CELLS[k + 2] < h) continue
    const x = CELLS[k] * sx, z = CELLS[k + 1] * sz, u = x * c + z * s
    lo = Math.min(lo, u)
    hi = Math.max(hi, u)
    along = Math.max(along, Math.abs(z * c - x * s))
  }
  return { across: Math.min(-lo, hi), along }
}

/** The tiles that fill a passage `wide` metres wall to wall and `rise` floor to roof, turned by `seed`: each { u, turn, sx, sy, sz, sink }, u its centre across from the left wall. */
export function caveinTiles(wide, rise, seed) {
  const rand = mulberry32(seed)
  const n = Math.max(1, Math.round(wide / rise)), tw = wide / n
  return Array.from({ length: n }, (_, i) => {
    const turn = 2 * Math.PI * rand()
    let sx = (tw * OVERLAP) / 2 / caveinSpan(turn, 1, 1, SPAN_H).across, sy = rise * OVERLAP
    if (sx > ASPECT * sy) sy = sx / ASPECT
    if (sy > ASPECT * sx) sx = sy / ASPECT
    return { u: tw * (i + 0.5), turn, sx, sy, sz: sx, sink: SINK * sy }
  })
}
