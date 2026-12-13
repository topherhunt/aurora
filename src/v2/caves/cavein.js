// A cave-in: one fixed pile of stones (render/cavein.js builds it) fitted to every choke as tiles across the passage. Pure.
//
// The pile is in unit space: x across [-0.5, 0.5], y from the floor at 0 to the roof at 1, z along the passage, roof-high over z in [-CORE, CORE] and falling to the floor at z = +-ALONG.
export const CAVEIN = { core: 0.15, along: 1.15 }
// A tile's x, y and z scales stay within ASPECT of each other, so no stone reads as stretched; what that leaves past the passage is buried in its walls or roof. A tile is at most FLANK_MAX metres along per unit, so a tall chamber's pile does not run the length of the passage.
const ASPECT = 1.6
const FLANK_MAX = 6
// The share a tile overlaps its neighbours and the walls, and how far it is sunk under the floor, of its height.
const OVERLAP = 1.08
const SINK = 0.04

/** The pile's unit height at unit z along the passage. */
export function caveinHeight(z) {
  const a = Math.abs(z)
  return a <= CAVEIN.core ? 1 : Math.max(0, 1 - (a - CAVEIN.core) / (CAVEIN.along - CAVEIN.core))
}

/** The tiles that fill a passage `wide` metres wall to wall and `rise` floor to roof: each { u, sx, sy, sz, sink }, u its centre across from the left wall. */
export function caveinTiles(wide, rise) {
  const n = Math.max(1, Math.round(wide / rise)), tw = wide / n
  let sx = tw * OVERLAP, sy = rise * OVERLAP
  if (sx > ASPECT * sy) sy = sx / ASPECT
  if (sy > ASPECT * sx) sx = sy / ASPECT
  const sz = Math.max(Math.max(sx, sy) / ASPECT, Math.min(sy, FLANK_MAX))
  return Array.from({ length: n }, (_, i) => ({ u: tw * (i + 0.5), sx, sy, sz, sink: SINK * sy }))
}
