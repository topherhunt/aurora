// Whether a scatter that rests its tile loop (rim.js `resting`) ends up drawing what one that walks it every frame does.

import { setPropClock } from '../../src/material.js'

const SETTLE_S = 4

/** What `bed` draws, by where each instance stands: its rung, or hidden. */
function drawn(bed) {
  const out = new Map()
  for (const tile of bed.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const i = tile.ids[k]
      out.set(`${bed.instX[i].toFixed(3)},${bed.instZ[i].toFixed(3)}`, bed.rim.isHidden(i) ? 'hidden' : `rung ${bed.rungAt ? bed.rungAt[i] : bed.tierAt ? bed.tierAt[i] : ''}`)
    }
  }
  return out
}

/** Walks two of `make()`'s beds the same way, `legs` steps of [dx, dz] with a stand after each, one never resting: `{ n, differ, walked }`, the instances compared, how many are not drawn alike at a stand, and how many tiles the resting one still swept over the last second of them. */
export function restTwin(make, legs, eyeY) {
  const beds = [make(), make()]
  beds[1].rim.resting = () => false
  let swept = 0
  const sweep = beds[0].rim.sweepTile
  beds[0].rim.sweepTile = function (...a) { swept++; return sweep.apply(this, a) }
  let t = 0, x = 0, z = 0, n = 0, differ = 0, walked = 0
  for (const bed of beds) bed.place(0, 0)
  const frame = () => { t += 1 / 72; setPropClock(t); for (const bed of beds) bed.update(x, eyeY, z) }
  for (const [dx, dz] of legs) {
    const steps = Math.ceil(Math.hypot(dx, dz) / (3 / 72))
    for (let i = 0; i < steps; i++) { x += dx / steps; z += dz / steps; frame() }
    for (let i = 0; i < SETTLE_S * 72; i++) { if (i === (SETTLE_S - 1) * 72) swept = 0; frame() }
    walked += swept
    const [a, b] = beds.map(drawn)
    n += b.size
    for (const [k, v] of b) if (a.get(k) !== v) differ++
    if (a.size !== b.size) differ += Math.abs(a.size - b.size)
  }
  return { n, differ, walked }
}
