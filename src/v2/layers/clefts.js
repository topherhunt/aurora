// The ground let down inside each cave mouth's tunnel (design/39-caves.md §2). Three-free.
//
// In the mouth's frame (s metres in past the foot, t across): where the hill would stand in the tunnel's opening, a floor just under the mesh's, past its lid (render/cave-mouths.js). It only ever lowers the ground, and its sides and back rise inside the lip's rock and behind the lid, so no cut shows.
//
// Generated at boot like the towns' roads and carried in every document the workers see; a save never writes them (doc.js serialize).

// How far under the mouth's y the floor lies, and where along s it begins, is level, ends, and has met the hill again.
const SINK = 0.1
const FROM = 0.3, LEVEL = 0.9, TO = 3, END = 3.8
// Its half-width, and the metres its sides take to rise.
const HALF = 1.6, FEATHER = 1.1
const REACH = Math.hypot(END, HALF + FEATHER)
// Trees and rocks keep out of this box round the tunnel and the ground before it, so the mouth shows from a way off.
const KEEP = { from: -9.5, to: 4.5, half: 4.5 }
// Nothing grows in this box, which the tunnel's opening looks into.
const BARE = { from: 0, to: 4.5, half: 2.4 }
// The grid lists a cleft wherever its cut or its keep-off reaches.
const GRID_REACH = Math.max(REACH, Math.hypot(KEEP.from, KEEP.half))
const GRID_M = 64
const cellKey = (i, j) => (i + 4096) * 8192 + j + 4096

const ramp = (a, b, v) => {
  const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a)
  return t * t * (3 - 2 * t)
}

export class CleftSet {
  /** `list` is the document's `clefts`: [x, z, nx, nz, y] each, (nx, nz) the unit direction out of the cliff. */
  constructor(list) {
    this.list = list.map(([x, z, nx, nz, y]) => ({ x, z, nx, nz, y }))
    // GRID_M cells -> the clefts reaching into them, so a sample tests only its own cell's.
    this.grid = new Map()
    for (const c of this.list) {
      for (let j = Math.floor((c.z - GRID_REACH) / GRID_M); j <= Math.floor((c.z + GRID_REACH) / GRID_M); j++) {
        for (let i = Math.floor((c.x - GRID_REACH) / GRID_M); i <= Math.floor((c.x + GRID_REACH) / GRID_M); i++) {
          const k = cellKey(i, j)
          if (!this.grid.has(k)) this.grid.set(k, [])
          this.grid.get(k).push(c)
        }
      }
    }
  }

  get count() {
    return this.list.length
  }

  carve(x, z, h) {
    const near = this.grid.get(cellKey(Math.floor(x / GRID_M), Math.floor(z / GRID_M)))
    if (near === undefined) return h
    for (let i = 0; i < near.length; i++) {
      const c = near[i]
      const dx = x - c.x, dz = z - c.z
      if (dx > REACH || dx < -REACH || dz > REACH || dz < -REACH) continue
      const s = -(dx * c.nx + dz * c.nz)
      const w = ramp(FROM, LEVEL, s) * (1 - ramp(TO, END, s)) * (1 - ramp(HALF, HALF + FEATHER, Math.abs(dx * c.nz - dz * c.nx)))
      const over = h - (c.y - SINK)
      if (over > 0) h -= over * w
    }
    return h
  }

  /** Whether something of radius `pad` at (x, z) would stand in a tunnel or before its mouth. */
  occupiesAt(x, z, pad) {
    return this._within(KEEP, x, z, pad)
  }

  /** Whether (x, z) is ground a tunnel's opening looks into, where nothing grows. */
  bareAt(x, z) {
    return this._within(BARE, x, z, 0)
  }

  _within(box, x, z, pad) {
    for (let j = Math.floor((z - pad) / GRID_M); j <= Math.floor((z + pad) / GRID_M); j++) {
      for (let i = Math.floor((x - pad) / GRID_M); i <= Math.floor((x + pad) / GRID_M); i++) {
        const near = this.grid.get(cellKey(i, j))
        if (near === undefined) continue
        for (const c of near) {
          const dx = x - c.x, dz = z - c.z
          const s = -(dx * c.nx + dz * c.nz)
          if (s > box.from - pad && s < box.to + pad && Math.abs(dx * c.nz - dz * c.nx) < box.half + pad) return true
        }
      }
    }
    return false
  }

  overlaps(minX, minZ, maxX, maxZ) {
    for (const c of this.list) {
      if (c.x + REACH >= minX && c.x - REACH <= maxX && c.z + REACH >= minZ && c.z - REACH <= maxZ) return true
    }
    return false
  }

  /** The dirty rect a set of clefts covers. */
  rectOf(list) {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
    for (const [x, z] of list) {
      minX = Math.min(minX, x - REACH); maxX = Math.max(maxX, x + REACH)
      minZ = Math.min(minZ, z - REACH); maxZ = Math.max(maxZ, z + REACH)
    }
    return { minX, minZ, maxX, maxZ }
  }

  toJSON() {
    return this.list.map((c) => [c.x, c.z, c.nx, c.nz, c.y])
  }
}
