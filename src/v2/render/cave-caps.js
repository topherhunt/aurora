// The cave's mushrooms under CAP.pickM tall, for her hands (hands.js source, kind CAP.kind). The CaveRoom draws and hides them; this finds one, and dresses the one held as the cave grew it: its species' mesh, cave cap and all, at its height. A glowing one's colour rides the record (`glow`), for the light main.js casts from it.
import { taken, TOLERANCE_M } from '../taken.js'
import { CAP, mushroomGeometries } from './cave-room.js'
import { mushroomVariants } from '../../props/mushroom-bank.js'

export const KIND = CAP.kind
// A cave grows thousands of caps and her hand's ray asks at every step along it: they are found by plan cells this many metres across.
const CELL_M = 2
const cellKey = (ix, iz) => ix * 65536 + iz

export class CaveCaps {
  constructor() {
    // The world's forest mushroom material (mushrooms.js), lit and reading the cave cap's atlas layer too: main.js sets it with each world.
    this.material = null
    // Each species' tier-0 mesh, built at the first one held; it outlives the cave, in her hands and backpack.
    this.geometries = null
    // The CaveRoom she is in, or null above ground, and its caps by plan cell.
    this.room = null
    this.cells = new Map()
  }

  setRoom(room) {
    this.room = room
    this.cells.clear()
    if (room === null) return
    for (const c of room.caps) {
      const k = cellKey(Math.floor(c.m.x / CELL_M), Math.floor(c.m.z / CELL_M))
      if (!this.cells.has(k)) this.cells.set(k, [])
      this.cells.get(k).push(c)
    }
  }

  /** The cap nearest (x, y, z) in world metres whose middle, a ball its height across, is within `reach`: `{ dist, c, size, x, y, z }`, or null. */
  pickAt(x, y, z, reach) {
    if (this.room === null) return null
    const oy = this.room.oy, r = reach + CAP.pickM
    let best = null
    let bestD = reach
    for (let ix = Math.floor((x - r) / CELL_M); ix <= Math.floor((x + r) / CELL_M); ix++) for (let iz = Math.floor((z - r) / CELL_M); iz <= Math.floor((z + r) / CELL_M); iz++) for (const c of this.cells.get(cellKey(ix, iz)) ?? []) {
      if (c.ladder.hidden[c.i]) continue
      const m = c.m, k = (0.5 * m.h) / Math.hypot(m.up[0], m.up[1], m.up[2])
      const mx = m.x + m.up[0] * k, my = m.y + m.up[1] * k + oy, mz = m.z + m.up[2] * k
      const d = Math.hypot(mx - x, my - y, mz - z) - 0.5 * m.h
      if (d < bestD) { bestD = d; best = { dist: Math.max(0, d), c, size: m.h, x: mx, y: my, z: mz } }
    }
    return best
  }

  take(hit) {
    const { m, species } = hit.c
    this.room.hideCap(hit.c)
    taken.add(KIND, m.x, m.z)
    return this.record(species, m.h, m.glow)
  }

  /** A peer picked the cap at (x, z): gone here too, if it grows in this cave. For hands-net.js. */
  evict(key, x, z) {
    if (key !== KIND || this.room === null) return false
    const c = this.room.caps.find((q) => !q.ladder.hidden[q.i] && Math.abs(q.m.x - x) < TOLERANCE_M && Math.abs(q.m.z - z) < TOLERANCE_M)
    if (c === undefined) return false
    this.room.hideCap(c)
    taken.add(KIND, x, z)
    return true
  }

  /** A cap of `species` `h` m tall, glowing `glow` ([r, g, b] linear) or not (null). */
  record(species, h, glow) {
    if (this.material === null) throw new Error('CaveCaps: no world material yet')
    const g = this._geometry(species)
    const k = h / g.height
    return { kind: KIND, name: mushroomVariants()[species].species, species, glow, size: h, geometry: g.geometry, material: this.material, color: null, scale: [k, k, k], stowable: true, count: 1 }
  }

  dress(slot) {
    if (slot.kind !== KIND) throw new Error(`CaveCaps.dress: not a cave cap, ${slot.kind}`)
    if (this.material === null) throw new Error('CaveCaps: no world material yet')
    return { geometry: this._geometry(slot.species).geometry, material: this.material }
  }

  _geometry(species) {
    if (this.geometries === null) this.geometries = mushroomGeometries(0)
    const g = this.geometries[species]
    if (g === undefined) throw new Error(`CaveCaps: no species ${species}`)
    return g
  }
}
