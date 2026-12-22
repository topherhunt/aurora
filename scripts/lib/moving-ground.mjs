// A drawn ground that stands off its field and is redrawn on demand, for the gates of every scatter seated on what TerrainV2 draws (src/v2/render/drawn-ground.js).

/** TerrainV2's ground queries over `base(x, z) + lift(x, z)`. `redraw(lift, where)` draws another lift wherever `where(x, z)` holds. */
export function movingGround(base, lift) {
  let where = () => false
  return {
    groundVersion: 1,
    groundAt: (x, z) => base(x, z) + lift(x, z),
    groundChangedSince(x, z, v) { return v < this.groundVersion && where(x, z) },
    redraw(next, at = () => true) {
      const was = lift
      lift = (x, z) => (at(x, z) ? next(x, z) : was(x, z))
      where = at
      this.groundVersion++
    },
  }
}

/** `field` raised by `lift`: a scatter planted on it stands where one following the drawn ground should. */
export const raised = (field, lift) => ({
  ...field,
  heightAt: (x, z) => field.heightAt(x, z) + lift(x, z),
  ...(field.heightAndSlopeAt ? { heightAndSlopeAt: (x, z) => { const { h, tan } = field.heightAndSlopeAt(x, z); return { h: h + lift(x, z), tan } } } : {}),
})

/** The live ids of a tiled scatter. */
export const idsOf = (layer) => [...layer.tiles.values()].flatMap((t) => [...t.ids.subarray(0, t.n)])

/** The widest gap between two arenas' matrices over `ids`, element by element; Infinity for no ids at all. */
export function matrixGap(THREE, a, b, ids) {
  const m = new THREE.Matrix4(), n = new THREE.Matrix4()
  let worst = ids.length ? 0 : Infinity
  for (const id of ids) {
    a.getMatrixAt(id, m)
    b.getMatrixAt(id, n)
    for (let e = 0; e < 16; e++) worst = Math.max(worst, Math.abs(m.elements[e] - n.elements[e]))
  }
  return worst
}

// Two shapes of drawn ground, a few decimetres off the field as the island's nearest chunks are.
export const LIFT_A = (x, z) => 0.2 * Math.sin(x * 0.9) * Math.cos(z * 0.7)
export const LIFT_B = (x, z) => 0.15 - 0.2 * Math.cos(x * 0.6 + z * 0.8)
