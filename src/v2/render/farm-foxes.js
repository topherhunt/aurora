// The foxes that come to the farms' fences of an evening (design/51-dialogue.md): where each sits, where it keeps by day, and when it is at which. Three-free; wildlife.js plans and draws them.

import { farmFox, foxFarms } from '../dialogue/cast.js'
import { hourWord } from '../dialogue/game.js'
import { toWorld } from '../layers/castles.js'
import { SKINS } from './skins.js'

// Metres it sits along the fence from the middle of a side, and out from it: as near as the ground allows.
export const SEAT = { along: 1.6, out: 1.3, outMax: 4, step: 0.3 }
// Metres from its seat to its day ground, nearest first; `turn` how far off straight out from the fence it may lie, in `rays` directions.
export const DEN = { m: [38, 46, 54, 62, 30, 24], turn: 1.4, rays: 13, stepM: 1 }

/** Whether the foxes are at their fences at in-world `hour`: the evening the townspeople speak of. */
export const atFence = (hour) => hourWord(hour) === 'evening'

/** Every farm's fox: `{ x, z, sides, home: { x, z }, skin, name, town, farm }`, (x, z) the middle of its field, `sides` the field's sides from the gate's round, `{ x, z, out: [dx, dz], along }` each (its middle, the way out of the field, how far along it the fox may sit), `home` the farmhouse, `skin` its layer + 1 in SKINS.fox (0 the plain coat). */
export function farmFoxes(towns) {
  const list = []
  towns.forEach((town, t) => {
    foxFarms(town).forEach((home, farm) => {
      const field = town.works.find((w) => w.kind === 'field' && w.home === home)
      if (!field) throw new Error(`farm-foxes: farm ${farm} of town ${t} has no field`)
      const pts = field.outline.map(([x, z]) => toWorld(field, x, z))
      const mid = [0, 1].map((i) => pts.reduce((sum, p) => sum + p[i], 0) / pts.length)
      const sides = pts.map((_, i) => {
        const a = pts[(field.gate + i) % pts.length], b = pts[(field.gate + i + 1) % pts.length]
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2
        const nx = (b[1] - a[1]) / len, nz = (a[0] - b[0]) / len
        const s = Math.sign((x - mid[0]) * nx + (z - mid[1]) * nz)
        return { x, z, out: [nx * s, nz * s], along: Math.min(SEAT.along, len / 2) }
      })
      const fox = farmFox(t, farm)
      const skin = fox.coat === null ? 0 : SKINS.fox.findIndex((s) => s.name === fox.coat) + 1
      if (fox.coat !== null && skin === 0) throw new Error(`farm-foxes: no fox coat named ${fox.coat}`)
      list.push({ x: mid[0], z: mid[1], sides, home: { x: town.buildings[home].x, z: town.buildings[home].z }, skin, name: fox.name, town: t, farm })
    })
  })
  return list
}

const facing = (a, b) => Math.atan2(-(b.z - a.z), b.x - a.x)

/** Where `fox` (farmFoxes) sits and where it keeps by day, `{ fence, den }`, `{ x, z, heading }` each, the straight way between them clear. `stands(x, z)`: whether it may walk there; `wild(x, z)`: whether it may live there. A pure function of the ground, so every player's is the same. */
export function foxGround(fox, stands, wild) {
  for (const side of fox.sides) {
    const [ox, oz] = side.out
    for (const way of [1, -1]) {
      let fence = null
      for (let out = SEAT.out; out <= SEAT.outMax && fence === null; out += SEAT.step) {
        const x = side.x + ox * out - oz * side.along * way, z = side.z + oz * out + ox * side.along * way
        if (stands(x, z)) fence = { x, z, heading: facing({ x, z }, fox.home) }
      }
      if (fence === null) continue
      for (const m of DEN.m) {
        for (let r = 0; r < DEN.rays; r++) {
          // Straight out first, then either side by turns.
          const off = (Math.ceil(r / 2) / ((DEN.rays - 1) / 2)) * DEN.turn * (r % 2 ? 1 : -1)
          const c = Math.cos(off), s = Math.sin(off)
          const dx = ox * c - oz * s, dz = ox * s + oz * c
          const den = { x: fence.x + dx * m, z: fence.z + dz * m, heading: 0 }
          if (!wild(den.x, den.z)) continue
          let clear = true
          for (let d = DEN.stepM; d < m && clear; d += DEN.stepM) clear = stands(fence.x + dx * d, fence.z + dz * d)
          if (!clear) continue
          den.heading = facing(den, fence)
          return { fence, den }
        }
      }
    }
  }
  throw new Error(`farm-foxes: no way to the fence of farm ${fox.farm} of town ${fox.town}`)
}
