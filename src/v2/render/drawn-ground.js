// What a scatter asks of the ground she sees. TerrainV2 draws triangles whose corners sample the field, and a coarse triangle can run well off it, so whatever stands on the ground takes its height here. Every placement test stays on the field: what is drawn differs between two players, and where a plant grows may not.

/** Throws unless `ground` is null or answers as TerrainV2 does. */
export function checkDrawnGround(ground, who) {
  if (ground === null) return
  if (typeof ground.groundAt !== 'function' || typeof ground.groundChangedSince !== 'function' || !Number.isFinite(ground.groundVersion)) {
    throw new Error(`${who}: the drawn ground lacks groundAt, groundVersion or groundChangedSince -- pass the TerrainV2 or nothing`)
  }
}

/** The drawn ground's height at (x, z), or the field's `h` where nothing is drawn or no terrain was given. */
export function drawnHeight(ground, x, z, h) {
  if (ground === null) return h
  const g = ground.groundAt(x, z)
  return g === null ? h : g
}

/** drawnHeight for a caller without the field's height to hand: the field is the dear half of the pair, so it is asked only where nothing is drawn. */
export function heightUnder(ground, field, x, z) {
  const g = ground === null ? null : ground.groundAt(x, z)
  return g === null ? field.heightAt(x, z) : g
}

/** Whether the ground anywhere in the box may have been redrawn since `version`. The corners answer for it: a box may be no wider than TerrainV2's 64 m stamp cell. */
export function redrawnSince(ground, x0, z0, x1, z1, version) {
  return ground.groundChangedSince(x0, z0, version) || ground.groundChangedSince(x1, z0, version)
    || ground.groundChangedSince(x0, z1, version) || ground.groundChangedSince(x1, z1, version)
}
