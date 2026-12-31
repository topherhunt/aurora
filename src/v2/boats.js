// ---------------------------------------------------------------------------
// The boats she can board: a rowboat within LIVE_M of her, or one a peer is
// aboard, is taken off the rowboat scatter (Rowboats.setLive) and drawn,
// rocked and moved here until she is far from it and it has come to rest,
// when it is moored back into the scatter where it lies.
//
// THE TILLER DRIVES AND STEERS. While a rider holds it (`helm`) the boat gathers
// way at ACCEL to V_MAX, and the bow swings against the handle as an outboard's
// does: handle right, bow left. Let go, the way dies over TAU_DRAG and the
// swing over TAU_YAW. A headset hand turns the handle to where the hand is, and
// the boat turns her with it, or her hand would slide round the boat as it
// swung. The desktop's handle is worked by her gaze: the bow comes round to
// where she faces, so there the boat turns under her and leaves her view alone.
//
// A RIVER CARRIES THE BOAT. The current under the hull (WaterSurfaces.flowAt,
// the direction the shader drifts the water in) moves every live boat
// downstream at CURRENT_MPS on top of its way, rider or no rider, and a boat
// moves from a lake onto a river and back because its float and its grounding
// read the one surface under it (levelAt, Rowboats.depthAt). A boat adrift is
// kept live while it is within DRIFT_LIVE_M of her -- the scatter's cull, near
// enough -- and moored where it lies beyond that, since a moored boat is a
// record at rest; the river takes it up again when she comes back to it.
//
// ONE CLIENT MOVES A BOAT AND THE REST FOLLOW. The authority is the rider at
// the tiller, or with nobody there the one aboard with the lowest client id (a
// peer announces with its pose that it is aboard, and the handle's angles while
// it has the tiller), or, once everyone is off, the last rider to have been it for as long as it
// stays live here, so a boat left adrift keeps reporting where the river
// took it. Its pose message carries the boat's position, heading, speed and
// yaw rate. Every other client runs the same integration from the last
// sample it has, the current included, so between samples the boat travels
// exactly as it will turn out to have travelled, and a sample lands as a
// residual between where the boat was drawn and where the sample puts it
// that decays over CORRECT_S rather than as a step. The relay keeps the last
// sample per boat for a joiner.
//
// A RIDER IS CARRIED, not simulated: her feet's place in the hull's frame is
// read after she moves and written back before the next move, so the boat
// travels under her and the mover's own step is what walks her about it. A
// peer aboard is drawn at the place in the hull it reports -- all three of
// x, z and y -- since its pose is interpolated 120 ms late and would trail
// the boat by a third of a metre at full speed. The y matters as much as the
// other two and for a different reason: a peer's feet are not on the wire,
// so avatar-rig.js otherwise reconstructs them from its head and a villager's
// neck and asks the walk surface what is under THAT. The estimate is off by
// the neck's setback, the pad's edge is a cliff, and a rider in the bow
// or at the tiller stands where the pad is a quarter of a metre wide --
// the estimate lands outside it and the peer drops through the boards. So
// `aboard` carries the rider's height over the hull's own datum (`ry`, heave
// included) and every client puts its feet back exactly where they were.
//
// THE HULL IS STONE TO THE WALKER (WalkSurface.addStone): the bank's sole
// grid is the ground inside the pad -- the boards, a thwart, and the gunwale
// out to the pad's edge, a step from the shallows and a step back out -- and
// a deck to the slope rule, level to a teleport however deep the lake is a
// stride past the bow.
//
// THE ROCKING IS THREE SUMS OF SINES on the CPU, composed into the instance
// matrix with the position and heading: a heave, a roll and a pitch, each
// two incommensurate rates so no boat repeats, offset by the boat's own
// phase so no two boats agree. No vertex work at all.
//
// THE TILLER TURNS IN THE HULL'S OWN DRAW: its vertices are the last of the
// hull's mesh (render/tiller.js), marked by `aTiller` and turned about the
// hinge by the instance's `aHelm`.
//
// THE LID (Rowboats' bank) is drawn with every live hull: a depth-only prism
// on the inner skin at the waterline, so the lake plane fails the depth test
// inside the hull and there is no water in the boat.
// ---------------------------------------------------------------------------

import * as THREE from 'three'
import { DRAFT, inLoop, soleAt } from './render/rowboats.js'
import { createGenPropMaterial } from './render/gen-props.js'
import { HANDLE } from './render/tiller.js'
import { WATER_ORDER } from './render/water-surfaces.js'

// The lids' renderOrder: after every opaque thing the eye could see through one (the floor, her feet, a dropped carrot) and before the water they keep out.
export const LID_ORDER = WATER_ORDER - 10

// Metres from her within which a moored boat is taken live, and the extra
// beyond which a boat at rest is moored again.
const LIVE_M = 25
const MOOR_SLACK_M = 10
const LIVE_EVERY_S = 0.25
// Boats drawn live at once: everyone within LIVE_M plus whatever peers are aboard.
export const MAX_LIVE = 6
// A boat the current is moving stays live out to this far from her.
const DRIFT_LIVE_M = 250

// The river's pull, metres a second at full flow weight: a brisk walk, which
// a boat under way soon beats upstream.
export const CURRENT_MPS = 1.0
// A stale sample is carried downstream in steps this long, since the current
// bends with the river.
const DRIFT_STEP_S = 1

// The drive: metres a second squared at the tiller, the top speed, how the way
// dies once it is let go, the hardest swing in radians a second and how fast
// the swing follows the tiller.
const ACCEL = 1
export const V_MAX = 6.7
const TAU_DRAG = 4
const W_MAX = 0.6
const TAU_YAW = 1
// The handle's reach either way of the keel's line, and over and under its rest, radians.
export const TILLER_YAW = 50 * Math.PI / 180
export const TILLER_UP = 16 * Math.PI / 180
export const TILLER_DOWN = 25 * Math.PI / 180
// The drawn handle comes to a peer's, a gaze's or its rest this fast; a headset hand's it follows at once.
const TAU_TILLER = 0.12
// Metres from the handle, at her full size, within which a hand takes it, and how far off the bow her gaze asks for the hardest swing.
const GRAB_M = 0.2
const GAZE_FULL = Math.PI / 3
// What the keel wants under it under way, less than the scatter asks to seat
// a boat so she can nose nearer the shore than one was moored.
const KEEL_CLEAR_M = 0.15
// A sample's residual decays over this, and one further out than SNAP_M is a step.
const CORRECT_S = 0.25
const SNAP_M = 5
// The net's guess at a sample's flight time on top of the relay's own age.
const NET_LAG_S = 0.05
// A rider's feet are aboard within this of the sole.
const ABOARD_BAND_M = 0.8
// A swimmer this near a hull's side, her feet no further under its sole, is put up into it; once she has left it, not again until she is clear of it.
const BOARD_REACH_M = 0.6
const BOARD_UNDER_M = 2.2

// The rocking, in metres and radians, two rates each.
const HEAVE_M = 0.015
const HEAVE_HZ = [0.31, 0.47]
const ROLL_RAD = 1.5 * Math.PI / 180
const ROLL_HZ = [0.23, 0.41]
const PITCH_RAD = 0.4 * Math.PI / 180
const PITCH_HZ = [0.19, 0.29]
// The bow lifts this much at full speed.
const TRIM_RAD = 1.5 * Math.PI / 180

const TWO_PI = Math.PI * 2

function wrapAngle(a) {
  return a - TWO_PI * Math.round(a / TWO_PI)
}

export class Boats {
  /**
   * @param scene    THREE.Scene.
   * @param rowboats Rowboats: the bank, the seated boats and the mooring.
   * @param water    WaterSurfaces: levelAt, flowAt.
   * @param player   Player: rig for the carry, originPosition, headPosition.
   * @param netplay  Netplay: id, peers, boats samples; null for no net.
   */
  constructor(scene, rowboats, water, player, netplay) {
    if (!rowboats || !rowboats.bank || !rowboats.bank.hull) throw new Error('Boats: needs Rowboats built from a bank with a hull section')
    if (!water || typeof water.levelAt !== 'function' || typeof water.flowAt !== 'function') throw new Error('Boats: needs WaterSurfaces with levelAt and flowAt')
    if (!player || !player.rig) throw new Error('Boats: needs the Player')
    this.rowboats = rowboats
    this.water = water
    this.player = player
    this.netplay = netplay
    const hull = rowboats.bank.hull
    this.hull = hull
    this.long = rowboats.bank.bounds.long

    // The live hulls and their lids, one slot each, the slot being the boat's
    // index in `live`. The hull geometry is cloned because the arena's copy
    // carries the arena's per-instance fade attribute.
    const hullGeo = rowboats.bank.tiers[0].geometries[0].clone()
    hullGeo.setAttribute('aTiller', new THREE.BufferAttribute(new Float32Array(hullGeo.attributes.position.count).fill(1, hull.tiller.from), 1))
    this.helms = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LIVE * 2), 2)
    this.helms.setUsage(THREE.DynamicDrawUsage)
    hullGeo.setAttribute('aHelm', this.helms)
    this.material = tillerMaterial(rowboats.bank.map, hull.tiller)
    hullGeo.setAttribute('aPropFade', new THREE.InstancedBufferAttribute(new Float32Array(MAX_LIVE).fill(1), 1))
    this.hulls = new THREE.InstancedMesh(hullGeo, this.material, MAX_LIVE)
    this.hulls.name = 'v2-boats'
    this.hulls.frustumCulled = false
    this.hulls.count = 0
    this.hulls.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.hulls.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LIVE * 3).fill(1), 3)
    this.lidMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: THREE.DoubleSide })
    this.lids = new THREE.InstancedMesh(hull.lid, this.lidMaterial, MAX_LIVE)
    this.lids.name = 'v2-boat-lids'
    this.lids.frustumCulled = false
    this.lids.count = 0
    this.lids.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.lids.renderOrder = LID_ORDER
    scene.add(this.hulls, this.lids)

    // Rowboats records, each carrying its sim while live: v, w, the residuals
    // ex, ez, eyaw, the drawn rx, ry, rz, ryaw, and the tiller's drawn angles:
    // `helmYaw` about the hinge as the boat's own yaw turns (over the handle's left
    // is positive) and `helmUp` over its rest.
    this.live = []
    this.liveAt = -Infinity
    this.appliedSerial = 0

    // Her ride: the record she is aboard, her feet's place in its frame and
    // in the world as settle last read them, her feet's height over its datum,
    // and her head's place in the hull.
    this.ride = null
    this.rideU = 0
    this.rideV = 0
    this.rideX = 0
    this.rideZ = 0
    this.rideRise = 0
    this.headU = 0
    this.headV = 0
    this.rideYaw = 0
    // The boat she left and has not swum clear of.
    this.leftBoat = null
    // What of hers holds the tiller of the boat she rides: 'left', 'right', 'desk' or null.
    this.helm = null
    // The boat she is authority of, or null: the one she rides, or the one
    // she last rode while it is live and nobody else is aboard.
    this.authorityOf = null

    this._m = new THREE.Matrix4()
    this._p = new THREE.Vector3()
    this._q = new THREE.Quaternion()
    this._e = new THREE.Euler()
    this._s = new THREE.Vector3()
    this._t = new THREE.Vector3()
    this._c = new THREE.Color()
    this._o = new THREE.Vector3()
    this._f = { x: 0, z: 0 }
    this._localX = 0
    this._localZ = 0
    this._sample = [0, 0, 0, 0, 0, 0]
    this._hinge = new THREE.Vector3()
    this._end = new THREE.Vector3()
    this._up = new THREE.Vector3(0, 1, 0)
    this.aground = false
    this.simMs = 0
  }

  get aboard() {
    return this.ride !== null
  }

  // --- the frame -----------------------------------------------------------

  /** Before the mover: the live set, the net, every boat's sim, the carry and the draw. */
  update(dt, now) {
    const t0 = performance.now()
    const origin = this.player.originPosition(this._o)
    if (now / 1000 - this.liveAt >= LIVE_EVERY_S) {
      this.liveAt = now / 1000
      this._refreshLive(origin.x, origin.z)
    }
    this._applyNet()
    const t = now / 1000
    for (let i = 0; i < this.live.length; i++) this._step(this.live[i], dt, t, i)
    if (this.ride) {
      // Carried by the boat's travel since settle, not put back where she was:
      // a teleport lands between frames, and it must keep what it moved her by.
      const b = this.ride
      const rig = this.player.rig.position
      const c = Math.cos(b.ryaw)
      const s = Math.sin(b.ryaw)
      rig.x += b.rx + this.rideU * c + this.rideV * s - this.rideX
      rig.z += b.rz - this.rideU * s + this.rideV * c - this.rideZ
      if (this.helm === 'left' || this.helm === 'right') {
        this.player.rig.quaternion.premultiply(this._q.setFromAxisAngle(this._up, wrapAngle(b.ryaw - this.rideYaw)))
      }
    }
    this.hulls.count = this.live.length
    this.lids.count = this.live.length
    this.hulls.visible = this.lids.visible = this.live.length > 0
    if (this.live.length) {
      this.hulls.instanceMatrix.needsUpdate = true
      this.lids.instanceMatrix.needsUpdate = true
      this.helms.needsUpdate = true
    }
    this.simMs = performance.now() - t0
  }

  /** After the mover: which boat her feet are in, and where in it. */
  settle() {
    const origin = this.player.originPosition(this._o)
    const head = this.player.headPosition(this._p)
    let ride = null
    for (const b of this.live) {
      if (this._inHull(b, origin.x, origin.z, this.hull.pad) && Math.abs(origin.y - this._soleAt(b)) <= ABOARD_BAND_M) { ride = b; break }
    }
    if (ride === null) {
      if (this.ride !== null) this.leftBoat = this.ride
      ride = this._pullAboard(origin)
      if (ride !== null) {
        this.player.originPosition(origin)
        this.player.headPosition(head)
      }
    }
    if (ride !== null) this.leftBoat = null
    if (ride !== this.ride) this.helm = null
    this.ride = ride
    if (!ride) {
      const a = this.authorityOf
      if (a !== null && (!a.live || this._anyPeerAboard(a))) this.authorityOf = null
      return
    }
    const c = Math.cos(ride.ryaw)
    const s = Math.sin(ride.ryaw)
    let dx = origin.x - ride.rx
    let dz = origin.z - ride.rz
    this.rideU = dx * c - dz * s
    this.rideV = dx * s + dz * c
    this.rideYaw = ride.ryaw
    this.rideX = this.player.rig.position.x
    this.rideZ = this.player.rig.position.z
    // Her feet against the hull's datum rather than against the sole under them: `ry` is one number both clients hold,
    // where the sole's height is a lookup into the bank's grid at a point each would read from a little different place.
    this.rideRise = origin.y - ride.ry
    dx = head.x - ride.rx
    dz = head.z - ride.rz
    this.headU = dx * c - dz * s
    this.headV = dx * s + dz * c
    // A peer who took the tiller in the same instant and outranks her keeps it.
    if (this._peerAuthority(ride) !== null) this.helm = null
    this.authorityOf = this._peerAuthority(ride) === null ? ride : null
  }

  // --- the tiller ------------------------------------------------------------

  /** Whether a hand at `p` touches the handle of the boat she rides, and nobody has it. */
  helmAt(p, scale) {
    const b = this.ride
    if (b === null || this.helm !== null || this._peerHelm(b) !== null) return false
    return this._onHandle(b, p, this._end).distanceTo(p) <= GRAB_M * scale
  }

  /** Her headset hand `key` at `p` onto the handle; whether it took it. */
  takeHelm(key, p, scale) {
    if (!this.helmAt(p, scale)) return false
    this.helm = key
    return true
  }

  /** The desktop's hand onto the tiller, from anywhere in the back half of the boat; whether it took it. */
  takeHelmAft() {
    const b = this.ride
    if (b === null || this.helm !== null || this._peerHelm(b) !== null) return false
    if ((this.headV - this.hull.cz * (b.length / this.long)) * this.hull.bow >= 0) return false
    this.helm = 'desk'
    return true
  }

  letGo() {
    this.helm = null
  }

  /** The live boat a swimmer at `origin` is beside or under, she now standing on its boards, or null. */
  _pullAboard(origin) {
    let clear = true
    for (const b of this.live) {
      if (!this._toLocal(b, origin.x, origin.z)) continue
      const { cx, cz, pad } = this.hull, x = this._localX, z = this._localZ, k = b.length / this.long
      let t = 1
      while (!inLoop(pad, cx + (x - cx) * t, cz + (z - cz) * t)) t -= 0.05
      if (Math.hypot(x - cx, z - cz) * (1 - t) * k > BOARD_REACH_M) continue
      if (b === this.leftBoat) { clear = false; continue }
      if (!this.player.swimming || b.ry - origin.y > BOARD_UNDER_M) continue
      // Well inside the gunwale, where the boards are.
      const u = (cx + (x - cx) * t * 0.7) * k, v = (cz + (z - cz) * t * 0.7) * k, c = Math.cos(b.ryaw), s = Math.sin(b.ryaw)
      const wx = b.rx + u * c + v * s, wz = b.rz - u * s + v * c
      this._toLocal(b, wx, wz)
      this.player.teleportTo(wx, wz, this._soleAt(b))
      return b
    }
    if (clear) this.leftBoat = null
    return null
  }

  /** After settle, the headset hand that has the tiller at `p`: the handle turned to it. */
  steer(p) {
    const b = this.ride
    const bow = this.hull.bow
    const d = this._toHinge(b, p)
    b.helmYaw = THREE.MathUtils.clamp(Math.atan2(d.x * bow, d.z * bow), -TILLER_YAW, TILLER_YAW)
    b.helmUp = THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)) + HANDLE.slope, -TILLER_DOWN, TILLER_UP)
    this._poseHelm(b, this.live.indexOf(b))
  }

  /** The desktop's tiller: the handle eased to where it brings the bow round to `yaw`, her gaze's bearing (Player.headYaw). */
  steerToward(yaw, dt) {
    const b = this.ride
    const off = wrapAngle(yaw - b.yaw - (this.hull.bow < 0 ? Math.PI : 0))
    this._easeHelm(b, -THREE.MathUtils.clamp(off / GAZE_FULL, -1, 1) * TILLER_YAW, 0, dt)
    this._poseHelm(b, this.live.indexOf(b))
  }

  /** From a hand at `p` that has the tiller to the nearest of the handle, into `out`: what seats her fist on it. */
  fistShift(p, out) {
    return this._onHandle(this.ride, p, out).sub(p)
  }

  /** The point of `b`'s handle nearest `p`, in the world. */
  _onHandle(b, p, out) {
    const t = this.hull.tiller
    const up = b.helmUp - HANDLE.slope
    const flat = Math.cos(up) * HANDLE.long * this.hull.bow
    this._frame(b)
    const hinge = this._hinge.set(t.x, t.y, t.z).applyMatrix4(this._m)
    out.set(t.x + Math.sin(b.helmYaw) * flat, t.y + Math.sin(up) * HANDLE.long, t.z + Math.cos(b.helmYaw) * flat).applyMatrix4(this._m).sub(hinge)
    const f = THREE.MathUtils.clamp(this._p.copy(p).sub(hinge).dot(out) / out.lengthSq(), 0.2, 1)
    return out.multiplyScalar(f).add(hinge)
  }

  /** From `b`'s hinge to the world point `p`, in the hull's frame. */
  _toHinge(b, p) {
    this._frame(b)
    return this._hinge.copy(p).applyMatrix4(this._m.invert()).sub(this.hull.tiller)
  }

  _easeHelm(b, yaw, up, dt) {
    const k = 1 - Math.exp(-dt / TAU_TILLER)
    b.helmYaw += (yaw - b.helmYaw) * k
    b.helmUp += (up - b.helmUp) * k
  }

  _poseHelm(b, slot) {
    // The shader's turn about X lifts +Z for a negative angle.
    this.helms.setXY(slot, b.helmYaw, -this.hull.bow * b.helmUp)
    this.helms.needsUpdate = true
  }

  /** Move every peer aboard a live boat to where in the hull it says it stands, and stand its feet on the deck it reports. */
  anchorPeers(peers) {
    for (const peer of peers) {
      const a = peer.aboard
      if (!a) continue
      const b = this.rowboats.byOrigin(a[0])
      if (!b || !b.live) continue
      const c = Math.cos(b.ryaw)
      const s = Math.sin(b.ryaw)
      const hx = b.rx + a[1] * c + a[2] * s
      const hz = b.rz - a[1] * s + a[2] * c
      const dx = hx - peer.pose[0]
      const dz = hz - peer.pose[2]
      const pose = peer.pose.slice()
      for (const k of [0, 7, 14]) { pose[k] += dx; pose[k + 2] += dz }
      peer.pose = pose
      // The rider's own height over the hull, which avatar-rig.js stands on instead of guessing at the walk surface.
      // A peer from a client too old to send it has none, and is guessed at as before.
      if (a.length > 3) peer.foot = b.ry + a[3]
    }
    return peers
  }

  /** What rides on her pose message: her place aboard, with the handle's two angles while she has the tiller, and the boat's state when she is its authority. */
  netState() {
    const out = { aboard: null, boat: null }
    if (this.ride) {
      out.aboard = [this.ride.origin, round3(this.headU), round3(this.headV), round3(this.rideRise)]
      if (this.helm !== null) out.aboard.push(round3(this.ride.helmYaw), round3(this.ride.helmUp))
    }
    const b = this.authorityOf
    if (b) {
      const s = this._sample
      s[0] = b.origin
      s[1] = round3(b.x)
      s[2] = round3(b.z)
      s[3] = round3(b.yaw)
      s[4] = round3(b.v)
      s[5] = round3(b.w)
      out.boat = s
    }
    return out
  }

  // --- the walker's stone --------------------------------------------------

  columnAt(x, z, _minSize, out) {
    const cap = out.length >> 1
    let n = 0
    for (const b of this.live) {
      if (n >= cap) break
      if (!this._inHull(b, x, z, this.hull.pad)) continue
      out[n * 2] = b.ry
      out[n * 2 + 1] = this._soleAt(b)
      n++
    }
    return n
  }

  blockTopAt(x, z) {
    let top = -Infinity
    for (const b of this.live) if (this._inHull(b, x, z, this.hull.pad)) top = Math.max(top, this._soleAt(b))
    return top
  }

  /** The sole is level ground to the slope rule, however deep the lake under it. */
  deckAt(x, z) {
    for (const b of this.live) if (this._inHull(b, x, z, this.hull.pad)) return true
    return false
  }

  // --- inside ----------------------------------------------------------------

  /** (x, z) into the boat's drawn frame in the pick's units; false when clearly outside the hull. */
  _toLocal(b, x, z) {
    const dx = x - b.rx
    const dz = z - b.rz
    const half = b.length * 0.6
    if (dx * dx + dz * dz > half * half) return false
    const c = Math.cos(b.ryaw)
    const s = Math.sin(b.ryaw)
    const k = this.long / b.length
    this._localX = (dx * c - dz * s) * k
    this._localZ = (dx * s + dz * c) * k
    return true
  }

  _inHull(b, x, z, loop) {
    return this._toLocal(b, x, z) && inLoop(loop, this._localX, this._localZ)
  }

  /** The sole's world height under the last _toLocal point, heave included. */
  _soleAt(b) {
    return b.ry + (soleAt(this.hull.sole, this._localX, this._localZ) - this.hull.keelY) * (b.length / this.long)
  }

  /** The peer at `b`'s tiller, the lowest id of them, or null. */
  _peerHelm(b) {
    const net = this.netplay
    if (!net) return null
    let best = null
    for (const peer of net.peers.values()) {
      if (!peer.aboard || peer.aboard[0] !== b.origin || peer.aboard.length < 6 || peer.alpha <= 0) continue
      if (best === null || peer.id < best.id) best = peer
    }
    return best
  }

  /** The peer that outranks her over `b`, or null when she is (or would be) its authority: whoever has the tiller, then the lowest id aboard. */
  _peerAuthority(b) {
    const net = this.netplay
    if (!net || !net.id) return null
    const at = this._peerHelm(b)
    if (this.helm !== null && b === this.ride) return at !== null && at.id < net.id ? at : null
    if (at !== null) return at
    let best = null
    for (const peer of net.peers.values()) {
      if (!peer.aboard || peer.aboard[0] !== b.origin || peer.alpha <= 0) continue
      if (peer.id < net.id && (best === null || peer.id < best.id)) best = peer
    }
    return best
  }

  _anyPeerAboard(b) {
    const net = this.netplay
    if (!net) return false
    for (const peer of net.peers.values()) if (peer.aboard && peer.aboard[0] === b.origin && peer.alpha > 0) return true
    return false
  }

  /** Take the boats near her and the boats peers are aboard live; moor the ones at rest far from her. */
  _refreshLive(px, pz) {
    for (const b of this.rowboats.near(px, pz, LIVE_M)) if (!b.live) this._take(b)
    const net = this.netplay
    if (net) {
      for (const peer of net.peers.values()) {
        if (!peer.aboard || peer.alpha <= 0) continue
        const b = this.rowboats.byOrigin(peer.aboard[0])
        if (b && !b.live) this._take(b)
      }
    }
    const far = (LIVE_M + MOOR_SLACK_M) ** 2
    for (let i = this.live.length - 1; i >= 0; i--) {
      const b = this.live[i]
      if (b === this.ride || this._anyPeerAboard(b)) continue
      if (Math.abs(b.v) > 0.02 || Math.abs(b.w) > 0.01) continue
      const dx = b.rx - px
      const dz = b.rz - pz
      const d2 = dx * dx + dz * dz
      if (d2 < far || (b.flow > 0 && d2 < DRIFT_LIVE_M * DRIFT_LIVE_M)) continue
      this._moor(i)
    }
  }

  _take(b) {
    if (this.live.length >= MAX_LIVE) return
    this.rowboats.setLive(b)
    b.v = 0
    b.w = 0
    b.ex = 0
    b.ez = 0
    b.eyaw = 0
    b.helmYaw = 0
    b.helmUp = 0
    b.rx = b.x
    b.ry = b.y
    b.rz = b.z
    b.ryaw = b.yaw
    b.flow = 0
    // The scatter's phase-free rock: a phase of the boat's own from its origin.
    b.phase = (((b.origin * 2654435761) >>> 0) / 4294967296) * TWO_PI
    const slot = this.live.length
    this.live.push(b)
    const v = 0.85 + b.tintV * 0.2
    this.hulls.setColorAt(slot, this._c.setRGB(v, v, v))
    this.hulls.instanceColor.needsUpdate = true
  }

  _moor(i) {
    const b = this.live[i]
    if (b === this.authorityOf) this.authorityOf = null
    this.rowboats.moor(b, b.x, b.y, b.z, b.yaw)
    const last = this.live.length - 1
    if (i !== last) {
      this.live[i] = this.live[last]
      this.hulls.instanceColor.copyAt(i, this.hulls.instanceColor, last)
      this.hulls.instanceColor.needsUpdate = true
    }
    this.live.pop()
  }

  /** The relay's latest boat samples, once per snapshot, onto every live boat she is not the authority of. */
  _applyNet() {
    const net = this.netplay
    if (!net || !net.boats || net.boatsSerial === this.appliedSerial) return
    this.appliedSerial = net.boatsSerial
    for (const s of net.boats) {
      const b = this.rowboats.byOrigin(s[0])
      if (!b) continue
      if (!b.live) {
        // Moved by someone while it was out of reach here: take it live so the sample lands and it moors where it lies.
        if (Math.hypot(b.x - s[1], b.z - s[2]) < 0.5 && Math.abs(wrapAngle(b.yaw - s[3])) < 0.05) continue
        this._take(b)
        if (!b.live) continue
      }
      if (b === this.authorityOf) continue
      let sx = s[1]
      let sz = s[2]
      let syaw = s[3]
      let sv = s[4]
      let sw = s[5]
      const t = Math.min(s[6], 60_000) / 1000 + NET_LAG_S
      const bow = this.hull.bow
      if (this._anyPeerAboard(b)) {
        sx += Math.sin(syaw) * bow * sv * t
        sz += Math.cos(syaw) * bow * sv * t
        syaw += sw * t
      } else {
        const kd = 1 - Math.exp(-t / TAU_DRAG)
        const ky = 1 - Math.exp(-t / TAU_YAW)
        sx += Math.sin(syaw) * bow * sv * TAU_DRAG * kd
        sz += Math.cos(syaw) * bow * sv * TAU_DRAG * kd
        syaw += sw * TAU_YAW * ky
        sv *= 1 - kd
        sw *= 1 - ky
      }
      // And the current for as long as the sample is old, refused where it would ground.
      for (let left = t; left > 0; left -= DRIFT_STEP_S) {
        const h = Math.min(left, DRIFT_STEP_S)
        const w = this.water.flowAt(sx, sz, this._f)
        if (w === 0) break
        const nx = sx + this._f.x * CURRENT_MPS * w * h
        const nz = sz + this._f.z * CURRENT_MPS * w * h
        if (this.rowboats.depthAt(nx, nz, syaw, b.length / 2) < DRAFT * b.length + KEEL_CLEAR_M) break
        sx = nx
        sz = nz
      }
      // The residual keeps the drawn boat where it was this frame; it decays in _step.
      b.ex = b.x + b.ex - sx
      b.ez = b.z + b.ez - sz
      b.eyaw = wrapAngle(b.yaw + b.eyaw - syaw)
      if (b.ex * b.ex + b.ez * b.ez > SNAP_M * SNAP_M) { b.ex = 0; b.ez = 0; b.eyaw = 0 }
      b.x = sx
      b.z = sz
      b.yaw = syaw
      b.v = sv
      b.w = sw
    }
  }

  /** One boat's frame: the drive, the way, the residual, the rock, its two matrices and its tiller. */
  _step(b, dt, t, slot) {
    const hull = this.hull
    const bow = hull.bow
    const held = b === this.ride && this.helm !== null
    if (this._peerAuthority(b) === null) {
      if (held) b.v = Math.min(V_MAX, b.v + ACCEL * dt)
      else b.v *= Math.exp(-dt / TAU_DRAG)
      const wTarget = held ? (-b.helmYaw / TILLER_YAW) * W_MAX : 0
      b.w += (wTarget - b.w) * (1 - Math.exp(-dt / TAU_YAW))
    }
    // Her own is posed after she moves (steer, steerToward).
    if (!held) {
      const peer = this._peerHelm(b)
      this._easeHelm(b, peer === null ? 0 : peer.aboard[4], peer === null ? 0 : peer.aboard[5], dt)
    }
    this._poseHelm(b, slot)

    // The way, refused where the keel would touch.
    if (b.v !== 0) {
      const nx = b.x + Math.sin(b.yaw) * bow * b.v * dt
      const nz = b.z + Math.cos(b.yaw) * bow * b.v * dt
      const half = b.length / 2
      const ahead = Math.sign(b.v) * bow * 0.5
      const depth = this.rowboats.depthAt(nx + Math.sin(b.yaw) * ahead, nz + Math.cos(b.yaw) * ahead, b.yaw, half)
      const aground = depth < DRAFT * b.length + KEEL_CLEAR_M
      if (b === this.ride) this.aground = aground
      if (aground) b.v = 0
      else { b.x = nx; b.z = nz }
    }
    // The current, refused the same way; the boat pins on a bank it is set onto.
    b.flow = this.water.flowAt(b.x, b.z, this._f)
    if (b.flow > 0) {
      const nx = b.x + this._f.x * CURRENT_MPS * b.flow * dt
      const nz = b.z + this._f.z * CURRENT_MPS * b.flow * dt
      if (this.rowboats.depthAt(nx, nz, b.yaw, b.length / 2) >= DRAFT * b.length + KEEL_CLEAR_M) { b.x = nx; b.z = nz }
    }
    b.yaw = wrapAngle(b.yaw + b.w * dt)
    const level = this.water.levelAt(b.x, b.z)
    if (level !== null) b.y = level - DRAFT * b.length

    const decay = Math.exp(-dt / CORRECT_S)
    b.ex *= decay
    b.ez *= decay
    b.eyaw *= decay
    b.rx = b.x + b.ex
    b.rz = b.z + b.ez
    b.ryaw = b.yaw + b.eyaw

    const p = b.phase
    b.ry = b.y + HEAVE_M * (Math.sin(TWO_PI * HEAVE_HZ[0] * t + p) + Math.sin(TWO_PI * HEAVE_HZ[1] * t + 1.7 * p))
    b.roll = ROLL_RAD * (Math.sin(TWO_PI * ROLL_HZ[0] * t + 2 * p) + 0.6 * Math.sin(TWO_PI * ROLL_HZ[1] * t + p))
    b.pitch = PITCH_RAD * (Math.sin(TWO_PI * PITCH_HZ[0] * t + 3 * p) + 0.7 * Math.sin(TWO_PI * PITCH_HZ[1] * t + 0.5 * p))
      - TRIM_RAD * (b.v / V_MAX) * bow
    this._frame(b)
    this.hulls.setMatrixAt(slot, this._m)
    this.lids.setMatrixAt(slot, this._m)
  }

  /** `b`'s drawn matrix, from the pick's units to the world, into _m. */
  _frame(b) {
    this._e.set(b.pitch, b.ryaw, b.roll, 'YXZ')
    this._m.compose(this._t.set(b.rx, b.ry, b.rz), this._q.setFromEuler(this._e), this._s.setScalar(b.length / this.long))
  }

  get stats() {
    const b = this.ride
    return {
      live: this.live.length,
      aboard: b !== null,
      helm: this.helm,
      authority: this.authorityOf !== null,
      speed: b ? b.v : 0,
      yawRate: b ? b.w : 0,
      aground: this.aground,
      flow: b ? b.flow : 0,
      simMs: this.simMs,
    }
  }

  dispose() {
    for (let i = this.live.length - 1; i >= 0; i--) this._moor(i)
    this.hulls.geometry.dispose()
    this.hulls.dispose()
    this.material.dispose()
    this.lids.dispose()
    this.lidMaterial.dispose()
  }
}

/** The hull's material with its tiller hinged at `at`: the scatter's own, and the vertices marked `aTiller` turned about the hinge by the instance's `aHelm`, up about X and then round about Y. */
function tillerMaterial(map, at) {
  const material = createGenPropMaterial()
  material.map = map
  const compile = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.uniforms.uHinge = { value: new THREE.Vector3(at.x, at.y, at.z) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aTiller;
        attribute vec2 aHelm;
        uniform vec3 uHinge;
        vec3 helmTurn( vec3 v ) {
          vec2 c = cos( aHelm ), s = sin( aHelm );
          v = vec3( v.x, c.y * v.y - s.y * v.z, s.y * v.y + c.y * v.z );
          return vec3( c.x * v.x + s.x * v.z, v.y, c.x * v.z - s.x * v.x );
        }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif ( aTiller > 0.5 ) objectNormal = helmTurn( objectNormal );')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif ( aTiller > 0.5 ) transformed = helmTurn( transformed - uHinge ) + uHinge;')
  }
  const key = material.customProgramCacheKey
  material.customProgramCacheKey = () => `${key()}-tiller`
  return material
}

function round3(v) {
  return Math.round(v * 1000) / 1000
}
