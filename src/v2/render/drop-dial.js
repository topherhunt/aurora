import THREE from '../../three-instance.js'
import { KIND as FLAREGUN } from '../flaregun.js'
import { KIND as BOW } from '../archery.js'
import { KIND as FLINT } from '../flint.js'
import { SHOP } from '../talk/trade.js'
import { KIND as STICK } from './sticks.js'

// The "Drop?" dial (design/37-fire.md, Input): what a headset grip, or the desktop's E, opens while its hand holds a thing she would miss. It hangs
// where the hand pointed as the grip closed and stays there in the world, whatever she does: its ring fills while the grip holds and the
// hand stays on it, and full, the thing is let go. Turning, walking or riding off it is how she says no.

/** Metres out from the hand and across, at her full size; seconds to fill the ring, to open and to shrink away. */
export const DIAL = { away: 2, across: 0.5, holdS: 2, openS: 0.12, shrinkS: 0.25 }
// The ring's inner and outer edge, as fractions of the disc's radius; the disc's texture paints the empty track under it (main.js paintDropDial).
export const RING = [0.8, 0.94]
const RING_COLOR = 0xffe9c0
const SEGMENTS = 96

const KEEPSAKES = new Set([FLAREGUN, FLINT, BOW, 'key', ...Object.keys(SHOP)])

/** Whether the drop must be held to let go of this record (or a lure of it, hands.js): the gun, the flint, a bow, a key, whatever a shop sells and a lit torch. Everything else drops at once. Nor does anyone take one from her hand (handovers.js unhanded). */
export const dropNeedsHold = (rec) => KEEPSAKES.has(rec.kind) || (rec.kind === STICK && rec.lit)

const _to = new THREE.Vector3()

export class DropDials {
  /** A dial for each of `keys`, the hands', its disc wearing `texture`; `order` is the disc's renderOrder, its ring's one more. `group` goes in the scene. */
  constructor(keys, texture, order) {
    this.group = new THREE.Group()
    this.group.name = 'v2-drop-dials'
    // Over the world, or a hand pointed at the ground would open its dial under it. The sides are the menu's and the pointer dot's, for their programs.
    const look = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false }
    const discMaterial = new THREE.MeshBasicMaterial({ ...look, map: texture, side: THREE.DoubleSide, forceSinglePass: true })
    const ringMaterial = new THREE.MeshBasicMaterial({ ...look, color: RING_COLOR })
    const r = DIAL.across / 2
    const plane = new THREE.PlaneGeometry(DIAL.across, DIAL.across)
    this.dials = new Map(keys.map((key) => {
      const node = new THREE.Group()
      node.name = `v2-drop-dial-${key}`
      node.visible = false
      const disc = new THREE.Mesh(plane, discMaterial)
      // Wound anticlockwise from the top, so its last segments are the first clockwise.
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * RING[0], r * RING[1], SEGMENTS, 1, Math.PI / 2), ringMaterial)
      disc.renderOrder = order
      ring.renderOrder = order + 1
      node.add(disc, ring)
      this.group.add(node)
      return [key, { node, ring, rec: null, size: 1, t: 0, k: 0 }]
    }))
  }

  /** The record the hand's dial asks about, or null with none open (it may still be shrinking away). */
  asking(key) { return this._dial(key).rec }

  /** Whether any dial is on show, one shrinking away included. */
  get showing() {
    for (const d of this.dials.values()) if (d.node.visible) return true
    return false
  }

  /** The dial opened for `rec`, DIAL.away along the hand's ray (`origin`, unit `dir`) and turned to `eye`, all in the world; `size` is her scale. */
  open(key, rec, origin, dir, eye, size) {
    const d = this._dial(key)
    d.rec = rec
    d.size = size
    d.t = d.k = 0
    d.node.position.copy(origin).addScaledVector(dir, DIAL.away * size)
    // Matrix4.lookAt turns +Z, a plane's face, from its second point to its first.
    d.node.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, d.node.position, THREE.Object3D.DEFAULT_UP))
    this._pose(d)
  }

  /** One frame: `held` is whether the grip still holds the same thing, and (`origin`, unit `dir`) the hand's ray now. True the once, as the ring fills: the thing is to be let go. */
  step(key, dt, held, origin, dir) {
    const d = this._dial(key)
    if (d.rec !== null && !(held && this._aimedAt(d, origin, dir))) d.rec = null
    if (d.rec !== null) {
      d.t = Math.min(DIAL.holdS, d.t + dt)
      d.k = Math.min(1, d.k + dt / DIAL.openS)
    } else d.k = Math.max(0, d.k - dt / DIAL.shrinkS)
    const full = d.rec !== null && d.t === DIAL.holdS
    if (full) d.rec = null
    this._pose(d)
    return full
  }

  /** Whether the ray passes within the disc's radius of its middle. */
  _aimedAt(d, origin, dir) {
    _to.copy(d.node.position).sub(origin)
    const along = _to.dot(dir)
    return along > 0 && _to.addScaledVector(dir, -along).length() <= (DIAL.across / 2) * d.size
  }

  _pose(d) {
    d.node.visible = d.rec !== null || d.k > 0
    // Never 0: a zero scale has no inverse.
    d.node.scale.setScalar(d.size * Math.max(1e-3, d.k * d.k * (3 - 2 * d.k)))
    const filled = Math.round((d.t / DIAL.holdS) * SEGMENTS)
    d.ring.visible = filled > 0
    d.ring.geometry.setDrawRange((SEGMENTS - filled) * 6, filled * 6)
  }

  _dial(key) {
    const d = this.dials.get(key)
    if (!d) throw new Error(`DropDials: no hand ${key}`)
    return d
  }
}
