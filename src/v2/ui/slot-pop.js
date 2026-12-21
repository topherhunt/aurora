import THREE from '../../three-instance.js'

// The backpack's item pictures, one quad a cell in one mesh: the one she points at grows and comes out of the panel toward her, and settles back as she leaves it.

// How much bigger a pointed-at picture gets, how far it comes out in panel metres, and the seconds either way.
export const POP = { grow: 1.2, out: 0.08, s: 0.12 }

export class SlotPop {
  /** `quads` [{ x, y, z, half }], each a square's centre and half side at rest. `position` is theirs for a geometry: four corners a quad, from the bottom left and round by the right. */
  constructor(quads) {
    this.quads = quads
    this.at = new Float32Array(quads.length)
    this.position = new THREE.BufferAttribute(new Float32Array(quads.length * 12), 3)
    quads.forEach((_, n) => this._place(n))
  }

  /** Each frame: quad `hot` (-1 for none) on its way out, every other on its way back. */
  step(dt, hot) {
    for (let n = 0; n < this.quads.length; n++) {
      const to = n === hot ? 1 : 0
      if (this.at[n] === to) continue
      const by = dt / POP.s
      this.at[n] = to === 1 ? Math.min(1, this.at[n] + by) : Math.max(0, this.at[n] - by)
      this._place(n)
      this.position.needsUpdate = true
    }
  }

  /** Quad `n` rests at `quad` from now on; a `half` of 0 hides it. */
  seat(n, quad) {
    this.quads[n] = quad
    this._place(n)
    this.position.needsUpdate = true
  }

  _place(n) {
    const { x, y, z, half } = this.quads[n]
    const t = this.at[n], k = t * t * (3 - 2 * t)
    const h = half * (1 + (POP.grow - 1) * k), out = z + POP.out * k
    this.position.array.set([x - h, y - h, out, x + h, y - h, out, x + h, y + h, out, x - h, y + h, out], n * 12)
  }
}
