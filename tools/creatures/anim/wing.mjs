/**
 * Named wing shapes: a fingered wing's whole pose -- spread to fly, folded on the flank -- as one local rotation a joint, authored in the rig map (`wings[].shapes`).
 * A clip mixes them by share, the shares summing to 1, and the beat, sweep and twist handles then turn the mixed wing as a whole.
 */

import { qNorm } from './skeleton.mjs'

/** The map's wings that carry shapes, their joints resolved. */
export function shapedWings(map, byName) {
  return (map.wings ?? []).filter((w) => w.shapes).map((w) => ({
    id: w.id,
    side: w.side,
    shapes: w.shapes,
    joints: w.joints.map((n) => {
      if (!byName.has(n)) throw new Error(`rig map wing "${w.id}" names a joint this rig does not have: ${n}`)
      return byName.get(n)
    }),
  }))
}

/** Sets every joint of `wings` to the mix `shares` (`{ fly: 0.7, flex: 0.3 }`). Call before anything turns the pose. */
export function shapeWings(pose, wings, shares) {
  const named = Object.entries(shares).filter(([, s]) => s !== 0)
  const total = named.reduce((sum, [, s]) => sum + s, 0)
  if (Math.abs(total - 1) > 1e-6) throw new Error(`wing shapes must share out 1, got ${JSON.stringify(shares)}`)
  for (const w of wings) {
    w.joints.forEach((j, i) => {
      const mix = [0, 0, 0, 0]
      let first = null
      for (const [name, share] of named) {
        const q = w.shapes[name]?.[i]
        if (!q) throw new Error(`wing "${w.id}" has no shape "${name}" -- have ${Object.keys(w.shapes).join(', ')}`)
        first ??= q
        const sign = q[0] * first[0] + q[1] * first[1] + q[2] * first[2] + q[3] * first[3] < 0 ? -1 : 1
        for (let k = 0; k < 4; k++) mix[k] += q[k] * share * sign
      }
      pose.setLocal(j, qNorm(mix))
    })
  }
}
