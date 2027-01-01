import THREE from './three-instance.js'
import { WORLD_HALF } from './sim/terrain-height.js'

// ---------------------------------------------------------------------------
// Locomotion and comfort. DESIGN.md §4 and §12.
//
// She is a first-time-ish VR user, so comfort outranks capability everywhere
// these two conflict.
// ---------------------------------------------------------------------------

export const LOCOMOTION = {
  maxSpeed: 1.45, // m/s -- normal walking pace
  // The desktop walk, closer to what a VR teleport covers.
  deskSpeed: 2.9,
  // Seconds. The ease-in curve is what prevents nausea, not the top speed -- but
  // it is nausea from a moving world your inner ear disagrees with, which only
  // happens in the headset. On a monitor the ramp is pure input lag, so the
  // desktop path passes instant:true and skips it entirely (see update()).
  accelTau: 0.5,
  // §4 -- the steepest ground she may walk UP. Down is never refused.
  //
  // 38 -> 50, and the number is DERIVED rather than chosen. The rule is: she can
  // walk on anything the renderer does not draw as bare rock. chunk-mesh.js
  // shade() ramps rock in over smoothstep(0.86, 0.62, ny), so rock begins to
  // show at 30.7 deg and is total at 51.7 deg -- and a limit of 38 sat inside
  // that ramp, on ground still drawn as mostly grass. Measured across a 4 km
  // box at this stride, the fraction of the world that is BLOCKED while being
  // shaded as vegetation:
  //
  //   limit   38     42     45     48     50     55
  //   grassy-blocked  7.36%  0.43%  0.00%  0.00%  0.00%  0.00%
  //   walkable       70.8%  77.8%  82.4%  86.5%  88.8%  93.6%
  //
  // 7.36% of the world looking climbable and refusing her is exactly the "areas
  // that look like they should be walkable that you can't walk on" report, and
  // it is what sent an earlier pass into the cliff layer looking for the cause.
  // It was never the terrain. 45 is where it reaches zero; 50 keeps 5 deg of
  // margin, because the limiter reads a 1.5 m stride while the shader reads a
  // per-vertex normal at whatever the LOD ring supplies, and those two do not
  // have to agree at the metre scale.
  //
  // IF THE SHADER'S RAMP MOVES, THIS MOVES WITH IT. They are one decision.
  maxSlopeDeg: 50,
  // Bare ground steeper than this slides her down it (_slip), at `slideSpeed` m/s along the slope and as much again for every `slideStepDeg` steeper, eased over `slideTau` s. While she slides, her steps and teleports straight uphill are cut to `slideUphill` (uphillShare).
  slideDeg: 30,
  slideSpeed: 1.0,
  slideStepDeg: 10,
  slideUphill: 0.5,
  slideTau: 0.25,
  // How far an obstacle has to keep going uphill before it counts as a wall.
  // See _walkable: without it the slope limiter's baseline is one FRAME of
  // travel, 2 cm, and a 46 cm bump refuses her. Roughly two paces, and it wants
  // to stay near slopeAt()'s 1.5 m so the reachability instruments and the
  // limiter keep asking the same question.
  stride: 1.5,
  snapDeg: 60, // §12 -- one tunable constant, easy to try 45 instead
  snapEnter: 0.75, // stick deflection to fire a snap turn
  snapExit: 0.4, // must fall back below this before it can fire again
  vertTau: 0.12, // vertical damping; pitch and bob from naive terrain-following is a nausea source
  eyeHeight: 1.65, // desktop only -- in XR the headset supplies this
  stickDeadzone: 0.18,

  // --- fly mode: a DESKTOP SURVEY TOOL, not a game mechanic ----------------
  // Reading a 16 km procedural world on foot at 1.45 m/s is not feasible, and
  // the tuning decisions in §3 (ridge frequency, terrace gating, cliff amount)
  // are all macro-scale judgements. So desktop gets a free camera.
  //
  // It is disabled on entering XR and bound to no controller button. Free
  // flight at 29 m/s with no ground reference is a nausea generator, and §12
  // gives comfort priority over capability wherever they conflict.
  //
  // Controls are Minecraft's, because that is the muscle memory she already
  // has: hold space to rise, hold shift to sink, either combined freely with
  // WASD, double-tap space to drop back to walking.
  // Speed scales with DISTANCE TO THE NEAREST TERRAIN (flySpeedAt), because the
  // two things fly mode is used for want opposite speeds. Down among the rocks
  // you are inspecting a cliff face or a treeline and 29 m/s overshoots
  // everything; up at survey altitude you are crossing a 16 km world and 29 m/s
  // is a four-minute commute. Tying it to distance means the gesture that says
  // "I want to look at the big picture" -- climbing -- is the same gesture that
  // makes crossing it quick, with no extra control to learn.
  //
  // Linear between the two anchors and clamped outside them. Linear rather than
  // exponential, and now for a stronger reason than when the ratio was 20x: at
  // 100x a power curve is actually FASTER than linear through the low altitudes
  // that matter (at 30 m it gives 96 m/s against linear's 66), which is the
  // opposite of what "10 m/s when I'm two metres off the ground" is asking for.
  // Linear keeps the slow end slow and puts the whole 100x into the climb.
  flyLowAlt: 2, // metres from the nearest terrain, as flyHighAlt
  flyLowSpeed: 10,
  flyHighAlt: 500,
  flyHighSpeed: 1000,
  flyReadS: 1 / 6, // seconds between searches for the nearest terrain (_flyTopSpeed)
  flyEaseTau: 0.1, // easing her top speed as the nearest terrain changes
  flyClearance: 2.0, // her head stays this far under a roof, and a travel rail this far over the ground; free flight sinks to standing height
  caveFlySpeed: 20, // the caves' one fly speed (flySpeedAt)
  landDepth: 100, // a flight ends only over a floor within this far under her (_landingFloor)

  // --- travel mode: double-click the ground to go there --------------------
  // Free flight at 29 m/s still makes crossing the world a two-minute commute,
  // which is too slow to compare one region against another while tuning §3.
  // This is the survey tool's survey tool: point at a place, arrive, walk.
  //
  // It is a rail, not a control mode -- she cannot steer during it. That is
  // deliberate. Steering at 500 m/s near terrain is unusable, and the whole
  // value of the gesture is that it is over before you would want to.
  travelSpeed: 500,
  travelClearance: 60, // above the HIGHEST ground on the path -- see travelTo()
  travelEase: 0.15, // fraction of the trip spent rising, and again descending

  // --- swimming: where the water is over her head (§12) --------------------
  // Afloat, her eye rides this far over the drawn surface: head and the tops
  // of the shoulders out, as a peer sees her body hung under her head
  // (avatar-rig.js). The margin over the lap (WATER.lapHeight 0.08) plus the
  // bob is what keeps a floating head from dipping under and flickering the
  // whole submersion effect.
  swimEyeClear: 0.28,
  // At rest with her eye less than this under the surface, she rises to float;
  // deeper, she hangs where she is. Wider than the bob plus the lap, so a
  // resting swimmer is always clearly under or clearly afloat.
  swimSurfaceBand: 0.35,
  swimSettleTau: 0.8, // seconds to rise to the surface from inside the band
  swimBob: 0.035, // metres either way, at rest only
  swimBobPeriod: 3.2,
  swimBobTau: 0.6, // seconds for the bob to fade in on stopping, and out on moving
  // Afloat, an aim this far below level dives; shallower keeps her on the
  // surface, since a walker's gaze sits a little below the horizon anyway.
  swimDiveDeg: 20,
  // Walking in, she floats once the ground is this much under where floating
  // would put her feet; afloat, she stands once it reaches that. The gap stops
  // a lap flipping her between the two at the shelf's edge.
  swimEnterHyst: 0.1,
  // A river's pull on her at full flow weight (WalkSurface.flowAt), world m/s whatever her size: under half her stroke, so she can swim up it.
  swimCurrent: 0.5,
  // A fall into water at least this deep (her metres) is free, and plunges her feet under the surface by this fraction of the drop to it, no deeper than the bed.
  fallWaterDeep: 4,
  fallPlunge: 0.25,
  // A fall lands, and is priced, once her damped eye is within this of where it stops (her metres).
  fallArrive: 0.1,
  // An unbroken drop no deeper than this (her metres) is a step down, not a fall, nor any part of one: her damped eye never catches a stair up, and would price the whole flight.
  fallStep: 0.5,
}

/** m/s along a slope `over` degrees past where it starts to slide, `dt` s on from `slid`. */
export function slideFrom(slid, over, dt) {
  const L = LOCOMOTION
  return slid + (L.slideSpeed * (1 + over / L.slideStepDeg) - slid) * (1 - Math.exp(-dt / L.slideTau))
}

/** How much of a step toward (dx, dz) one sliding down the unit `down` makes: its uphill part counts for slideUphill of itself. */
export function uphillShare(dx, dz, down) {
  const len = Math.hypot(dx, dz)
  if (len < 1e-6) return 1
  const up = -(dx * down.x + dz * down.z) / len
  return up <= 0 ? 1 : Math.sqrt(1 - up * up * (1 - LOCOMOTION.slideUphill ** 2))
}

const UP = new THREE.Vector3(0, 1, 0)
// Metres between the samples pathClear takes along a line. Under the smallest
// padded trunk's diameter (a 3 cm sapling plus WalkSurface's 15 cm pad).
const PATH_STEP = 0.3
// Her shoulder ring's share in pathClear: a table's BLOCK stone at full ring eats most of a metre-wide aisle, and walking keeps the full ring.
const PATH_SHOULDER = 0.5
// Metres her walked line may end under the landing it is asked for: past it, the line walked under the landing (across a pit, along the floor below) and never onto it.
const PATH_UNDER = 0.5
// The deepest step down she may be pushed (footing), her metres: off a kerb, never off a ledge.
const PUSH_DROP = 0.5
// The room she needs to drop into a gap (_slot), in her shoulders' widths, and how far round its foot that is looked for, her metres: past that width off a wall, and off two at a corner.
const SLOT_ROOM = 4 / 3
const SLOT_REACH = [0.2, 0.35, 0.5, 0.65]
// A teleport over a waist-high wall (vaults), her metres: how far over her feet it passes, by what step it is checked, and how far above her feet it may land.
const VAULT = { lift: 0.35, step: 0.1, rise: 0.5 }
// pathFrom's fan: bearings round her (half a degree: 3 cm wide at the 6 m teleport), and how far her feet may drift before it is walked again.
const FAN_BEARINGS = 720
const FAN_SLOP = 0.05
// _findNearest's rings: bearings on each, and how much wider each is than the last. Speed lands within about 2% of a dense search's on average, 15% at worst but one in a hundred.
const GAP_DIRS = 8
const GAP_GROWTH = 1.5
// Fraction of her pace she sidles along a trunk or a wall she walks straight
// into, rather than stopping dead at it (_along).
const SIDLE = 0.3
// Radians a refused slide along stone is turned away from it before retrying.
const SLIDE_TURN = Math.PI / 8

export class Player {
  /**
   * `scale` is her size against the world, 1 outside a leafkin glade (DESIGN.md
   * §30). It is set on the rig, which is what WebXR composes the headset's pose
   * through, so her eye height, her stride across the room and her hands all
   * shrink with it; every metre LOCOMOTION states is hers, so it is scaled
   * here too. `terrainHeight` carries its own (WalkSurface's `scale`).
   */
  constructor(rig, camera, terrainHeight, { scale = 1 } = {}) {
    this.rig = rig
    this.camera = camera
    this.setScale(scale)
    // A multiplier on her walking top speed, 1 at her own pace (a cave cap's slow, eating.js).
    this.pace = 1
    this.setGround(terrainHeight)
    this._obstacle = { x: 0, z: 0, r: 0 }
    this._flow = { x: 0, z: 0 }
    this._push = { x: 0, z: 0 }
    this._down = { x: 0, z: 0 }
    this._probe = { x: 0, z: 0, r: 0 }
    this._inStone = null
    // The side (+1 or -1 along the tangent) she is sidling past an obstacle on,
    // 0 when she is not; see _along.
    this._sidle = 0

    this.speed = 0
    this.snapArmed = true
    this.smoothY = null
    // The ground under her feet, undamped, and what the next ground query is
    // asked FROM: which stone is a step and which is a ceiling depends on where
    // her feet are, and the damped smoothY lags a mantle by up to its whole
    // rise. null until she has stood somewhere.
    this.standY = null
    this.blocked = false // true when the slope limiter refused a move, for the HUD
    this.sliding = 0 // m/s along the slope she is slipping downhill at, at her full size (_slip)
    // A drop steeper than she could climb is a fall: `_fallTop` is where it began,
    // `_fallLow` the footing it drops her to (what she walks down after is not part of it),
    // and `_dropTop` the top of the steep run she is on. `fell` is how far she landed
    // below `_fallTop`, in her own metres, for the one frame her damped eye arrives
    // (v2/vitals.js). Only a step can start one: the ground sinking under her as a room
    // builds, or arriving any way but walking, never counts.
    this._fallTop = this._dropTop = null
    this._fallLow = -Infinity
    this.fell = 0
    this.flying = false
    // Her flight's top speed, eased, the nearest terrain it is taken from and how long ago that was found (_flyTopSpeed).
    this._nearest = new THREE.Vector3()
    this._flyTop = 0
    this._flyAge = Infinity
    // Held where she is (hold): no ground under her until she walks, flies or is placed.
    this.held = false
    this.travel = null // non-null while a double-click flight is in progress
    // Afloat or under: the rig's height is swimY plus the bob, not the ground.
    this.swimming = false
    this.swimY = 0
    // Her eye over the rig, taken when she starts swimming and held, so ducking
    // in the headset dips her head rather than lifting the world with it.
    this._headUp = 0
    this._swimT = 0
    this._bobGain = 0

    this._head = new THREE.Vector3()
    this._origin = new THREE.Vector3()
    this._turned = new THREE.Vector3()
    this._quat = new THREE.Quaternion()
    this._fwd = new THREE.Vector3()
    this._right = new THREE.Vector3()
    this._step = new THREE.Vector3()
    this._q = new THREE.Quaternion()
    this._maxTan = Math.tan((LOCOMOTION.maxSlopeDeg * Math.PI) / 180)
  }

  /** Her size against the world, from now (see the constructor); her walk surface takes its own (WalkSurface.setScale). */
  setScale(scale) {
    if (!(scale > 0)) throw new Error(`Player: scale must be positive, not ${scale}`)
    this.scale = scale
    this.rig.scale.setScalar(scale)
  }

  /**
   * The ground she walks on. `obstacles` are v2's trunks (WalkSurface.obstacleAt)
   * and `capsule` her body against its stone (WalkSurface.fits, which also makes
   * heightAt read from a foot height); v1's TerrainHeight has neither and those
   * checks are skipped. All three swap together: a house's walk with the glade's
   * capsule lets her through the house's walls. The water is the surface's too
   * (WalkSurface.waterAt), so a house's walk is dry.
   */
  setGround(terrainHeight) {
    this.th = terrainHeight
    this._fan = null
    this.obstacles = typeof terrainHeight.obstacleAt === 'function' ? terrainHeight : null
    this.capsule = typeof terrainHeight.fits === 'function' ? terrainHeight : null
    this.water = typeof terrainHeight.waterAt === 'function' ? terrainHeight : null
    this.current = typeof terrainHeight.flowAt === 'function' ? terrainHeight : null
    this.slippery = typeof terrainHeight.slipAt === 'function' ? terrainHeight : null
    this.sliding = 0
    this._inStone = null
    this.swimming = false
  }

  _waterAt(x, z) {
    return this.water === null ? null : this.water.waterAt(x, z)
  }

  /** Where her feet float with her eye swimEyeClear over a surface at `level`. */
  _floatY(level, headUp = this._headUp) {
    return level + LOCOMOTION.swimEyeClear * this.scale - headUp
  }

  /**
   * Put her feet on `ground` at the rig's (x, z) -- or, where the water there is
   * over her head, afloat: at `feetY` if that is under the surface, else on it.
   * Every way of arriving somewhere without walking there ends here.
   */
  _landAt(ground, feetY) {
    const p = this.rig.position
    this.swimming = this.held = false
    this._fallTop = this._dropTop = null
    this.smoothY = this.standY = p.y = ground
    const level = this._waterAt(p.x, p.z)
    if (level === null) return
    const headUp = this.headPosition().y - p.y
    const float = this._floatY(level, headUp)
    if (ground >= float) return
    this._startSwim(headUp, feetY === undefined ? float : Math.min(float, Math.max(ground, feetY)))
  }

  _startSwim(headUp, y) {
    this.swimming = true
    this._fallTop = this._dropTop = null
    this._headUp = headUp
    this.swimY = y
    this._bobGain = 0
    this.rig.position.y = this.smoothY = y
  }

  /** A swim teleport: her eye to (x, eyeY, z), held under the surface and over the bed. */
  swimTo(x, eyeY, z) {
    const headUp = this.swimming ? this._headUp : this.headPosition().y - this.rig.position.y
    const feetY = eyeY - headUp
    this.travel = null
    this.flying = false
    this.speed = 0
    this.blocked = false
    this.rig.position.x = x
    this.rig.position.z = z
    this._landAt(this._floorAt(x, z, feetY) ?? this._shelfUnder(x, z, eyeY, feetY), feetY)
  }

  /**
   * The top of the rock her feet are in at (x, z), stepped down to from her eye. The swim aim flattens onto the surface and keeps her eye out of rock, so over a shelf at the shore her feet are in it, and heightAt from them answers a wall (_floorAt). Not heightAt from her eye either: its march steps over the sliver of air an aim's end can leave her eye in.
   */
  _shelfUnder(x, z, eyeY, feetY) {
    const step = 0.02 * this.scale
    for (let y = eyeY - step; y > feetY - 2 * this.scale; y -= step) {
      if (this.th.solidAt(x, y, z)) return y + step
    }
    throw new Error(`Player.swimTo: no rock under her eye at (${x}, ${eyeY}, ${z}), yet heightAt from her feet answers a wall`)
  }

  // World position of her head, which is where she is LOOKING FROM.
  //
  // Used for what the eye decides: which way she walks, what the terrain
  // selection points at, which way a snap turn pivots. NOT for terrain height
  // or slope -- those key off originPosition below, and the comment there says
  // why the two must not be confused.
  headPosition(out = this._head) {
    this.camera.getWorldPosition(out)
    return out
  }

  // Where LOCOMOTION is, as opposed to where her head is.
  //
  // The rig is what the sticks move. The head is the rig PLUS whatever the HMD
  // reports for her physical pose in the play space, so the two differ by
  // however far she has leaned or stepped -- up to a couple of metres in
  // roomscale, and a few centimetres just from breathing.
  //
  // Ground following, the slope tests and the fly floor all key off THIS rather
  // than off the head, and that is a comfort requirement rather than a
  // preference. Sampling the ground under her HEAD means leaning on a slope
  // re-samples it at a different point, so `rig.position.y` moves, so the whole
  // world heaves up or down underneath a head that only translated sideways.
  // That is a vestibular mismatch -- the eyes report vertical motion the inner
  // ear did not -- and it is the fastest way to make somebody sick in a headset.
  // On desktop the camera is a child of the rig at (0, eyeHeight, 0), so this
  // returns the same XZ headPosition does and nothing changes.
  //
  // DIRECTION still comes from the head: she walks where she is looking, and
  // _snapTurn still rotates about the head so a turn does not shove her
  // sideways through the world.
  originPosition(out = this._origin) {
    this.rig.getWorldPosition(out)
    return out
  }

  // Compass bearing of her gaze, in the same atan2(x, z) convention the quadtree
  // addresses nodes in. Terrain selection is view-dependent now (quadtree.js,
  // VIEW_HALF_ANGLE), so this is what decides which part of the world is worth
  // triangles -- read from the CAMERA rather than the rig for the same reason
  // headPosition is: in roomscale she can turn her head without the rig moving,
  // and the rig's yaw would then be pointing somewhere she is not looking.
  headYaw() {
    this.camera.getWorldQuaternion(this._quat)
    this._fwd.set(0, 0, -1).applyQuaternion(this._quat)
    return Math.atan2(this._fwd.x, this._fwd.z)
  }

  // With `y`, onto the ground within reach of that height, as teleportTo.
  spawnAt(x, z, y) {
    this.rig.position.x = x
    this.rig.position.z = z
    this._landAt(this._floorAt(x, z, y) ?? y)
    this.speed = 0
  }

  // With `y`, onto the ground within reach of that height (a landing under an awning) rather than the topmost stone. Onto the surface where the water is over her head.
  teleportTo(x, z, y) {
    this.travel = null
    this.flying = false
    this.rig.position.x = x
    this.rig.position.z = z
    this._landAt(this._floorAt(x, z, y) ?? y)
    this.speed = 0
    this.blocked = false
  }

  // Onto a mount's back (v2/render/wild-striders.js): turned about her head to face `heading` (the creatures' convention, forward (cos, -sin)), then moved so her head is at (x, eyeY, z). update() is not called while she rides; carry() moves her.
  mountAt(x, eyeY, z, heading) {
    this.travel = null
    this.flying = this.swimming = this.held = false
    this.speed = 0
    this.fell = 0
    this._fallTop = this._dropTop = null
    const head = this.headPosition().clone()
    this._q.setFromAxisAngle(UP, Math.atan2(Math.cos(heading), -Math.sin(heading)) - this.headYaw())
    this.rig.position.sub(head).applyQuaternion(this._q).add(head)
    this.rig.quaternion.premultiply(this._q)
    this.rig.position.x += x - head.x
    this.rig.position.y += eyeY - head.y
    this.rig.position.z += z - head.z
  }

  // Her feet held at `y` (a ladder, v2/climb.js) until she walks, flies or is placed; walking off is a step like any other, a fall included.
  hold(y) {
    this.travel = null
    this.flying = this.swimming = false
    this.speed = 0
    this._fallTop = this._dropTop = null
    this.held = true
    this.smoothY = this.standY = this.rig.position.y = y
  }

  // Pushed (dx, dz) off where she stands onto whatever is under her there, eased down as a step down is and never priced as a fall: the push's cost is its caller's.
  shove(dx, dz) {
    const p = this.rig.position
    p.x += dx
    p.z += dz
    this.held = false
    this._fallTop = this._dropTop = null
    this.standY = this._floorAt(p.x, p.z, this.standY) ?? this.standY
  }

  /** The foot height (dx, dz) on from (x, z), feet at `y`, where a push may move her: a step she could walk, her body clear of stone, no drop past PUSH_DROP, not afloat; else NaN. */
  footing(x, z, y, dx, dz) {
    const h = this._walkable(x, z, y, dx, dz, Math.hypot(dx, dz))
    if (Number.isNaN(h) || y - h > PUSH_DROP * this.scale || !this._fits(x + dx, z + dz, y, h)) return NaN
    const level = this._waterAt(x + dx, z + dz)
    return level !== null && h < this._floatY(level, this.headPosition().y - this.rig.position.y) ? NaN : h
  }

  /** Moved `dist` along the unit (ux, uz), where the ground `ahead` metres on is footing for her; whether she was. */
  push(ux, uz, dist, ahead) {
    const p = this.rig.position
    if (Number.isNaN(this.footing(p.x, p.z, this.standY, ux * ahead, uz * ahead))) return false
    const h = this.footing(p.x, p.z, this.standY, ux * dist, uz * dist)
    if (Number.isNaN(h)) return false
    p.x += ux * dist
    p.z += uz * dist
    this.standY = h
    return true
  }

  /** Slides her down the bare ground under her feet where it is steeper than slideDeg, from `slid` m/s last frame, moving `origin` with her. A trunk, stone, a drop or deep water in the way stops her. */
  _slip(dt, slid, origin) {
    if (this.slippery === null || this.standY === null || this._fallTop !== null) return
    const L = LOCOMOTION
    const tan = this.slippery.slipAt(origin.x, origin.z, this.standY, this._down)
    const over = (Math.atan(tan) * 180) / Math.PI - L.slideDeg
    if (over <= 0) return
    const speed = slideFrom(slid, over, dt)
    const dist = (speed * this.scale * dt) / Math.hypot(1, tan)
    const { x, z } = this._down
    if (!this._trunkAt(origin.x, origin.z) && this._trunkAt(origin.x + x * dist, origin.z + z * dist)) return
    if (!this.push(x, z, dist, dist)) return
    this.sliding = speed
    this.originPosition(origin)
  }

  /** How much of a step or a teleport toward (dx, dz) she makes: 1, but while she slides its uphill part counts for slideUphill of itself. */
  uphillShare(dx, dz) { return this.sliding === 0 ? 1 : uphillShare(dx, dz, this._down) }

  // Carried by her mount: moved by (dx, dy, dz), then turned `turn` about the vertical through (px, pz), her own pose in the play space untouched.
  carry(dx, dy, dz, turn, px, pz) {
    const p = this.rig.position
    p.x += dx
    p.y += dy
    p.z += dz
    this._q.setFromAxisAngle(UP, turn)
    p.x -= px
    p.z -= pz
    p.applyQuaternion(this._q)
    p.x += px
    p.z += pz
    this.rig.quaternion.premultiply(this._q)
    this.fell = 0
  }

  // Desktop only. Leaves her at her current altitude on entry so the view does
  // not jump, and drops her back onto the ground on exit. Returns false, still
  // flying, where there is no floor to land on (_landingFloor).
  setFlying(on) {
    if (this.flying === on) return true
    if (!on) {
      const origin = this.originPosition()
      const ground = this._landingFloor(origin.x, origin.y, origin.z)
      if (ground === null) return false
      this._landAt(ground)
    }
    this.flying = on
    this.speed = 0
    this.blocked = false
    if (on) this.swimming = this.held = false
    return true
  }

  /**
   * The floor a landing from (x, y, z) stands on, asked from her height so a landing under an overhang is on the ground beneath it. Where floors stack (solidAt, the caves) it is the first floor under her, through any rock she has flown into, and null with none within LOCOMOTION.landDepth: heightAt there answers a sentinel, not a floor, over a void or inside rock (its wall, a kilometre over her, even where solidAt finds a sliver of air).
   */
  _landingFloor(x, y, z) {
    const th = this.th
    if (typeof th.solidAt !== 'function') return th.heightAt(x, z, y)
    const lim = y - LOCOMOTION.landDepth * this.scale
    while (y > lim) {
      if (th.solidAt(x, y + 0.3 * this.scale, z)) {
        y -= 0.25 * this.scale
        continue
      }
      const ground = th.heightAt(x, z, y)
      if (ground > y + 2 * this.scale) {
        y -= 0.25 * this.scale
        continue
      }
      if (ground < lim) return null
      if (th.solidAt(x, ground - 0.1 * this.scale, z)) return ground
      y = Math.min(ground, y - 0.25 * this.scale)
    }
    return null
  }

  // Fly to (x, z) at travelSpeed and land there walking. Returns false if she is
  // already essentially on the spot. Desktop only -- see the note in LOCOMOTION.
  //
  // The arc is decided ONCE, here, rather than reacted to frame by frame. At
  // 500 m/s a frame covers 7 m of ground, so a ridge that a reactive altitude
  // rule would start climbing at is a ridge already hit; the only way to clear
  // terrain reliably at this speed is to know the whole profile before setting
  // off. One pass at ~40 m spacing costs a few hundred heightAt calls, which is
  // nothing against doing it wrong.
  travelTo(x, z) {
    const head = this.headPosition()
    const dist = Math.hypot(x - head.x, z - head.z)
    if (dist < 2) return false

    let peak = -Infinity
    const n = Math.max(8, Math.min(512, Math.ceil(dist / 40)))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const h = this.th.heightAt(head.x + (x - head.x) * t, head.z + (z - head.z) * t)
      if (h > peak) peak = h
    }

    this.travel = {
      fromX: head.x,
      fromZ: head.z,
      toX: x,
      toZ: z,
      dist,
      t: 0,
      startY: this.rig.position.y,
      endY: this.th.heightAt(x, z),
      cruiseY: peak + LOCOMOTION.travelClearance * this.scale,
    }
    this.flying = false // travel owns the rig until it finishes
    this.blocked = false
    this.speed = LOCOMOTION.travelSpeed * this.scale
    return true
  }

  cancelTravel() {
    if (!this.travel) return
    this.travel = null
    this.speed = 0
    this.flying = true // she is in the air; dropping her would be a surprise
  }

  _travelStep(dt) {
    const T = this.travel
    T.t = Math.min(1, T.t + (LOCOMOTION.travelSpeed * this.scale * dt) / T.dist)

    const p = this.rig.position
    p.x = T.fromX + (T.toX - T.fromX) * T.t
    p.z = T.fromZ + (T.toZ - T.fromZ) * T.t

    // Altitude is a smoothstep up to cruise and back down, laid over a straight
    // lerp between the two ground heights. Doing it that way rather than as a
    // ballistic arc keeps it continuous at both ends by construction: the ramp
    // is 0 at t=0 and t=1, so she leaves from exactly where she was standing
    // and arrives at exactly the height of the ground she picked, with no jump
    // to correct on the frame the flight ends.
    const e = LOCOMOTION.travelEase
    const ramp = Math.min(1, Math.min(T.t, 1 - T.t) / e)
    const s = ramp * ramp * (3 - 2 * ramp)
    const base = T.startY + (T.endY - T.startY) * T.t
    p.y = base + (T.cruiseY - base) * s

    // The precomputed profile samples every ~40 m and the ground between two
    // samples can be higher than either, so flyClearance is a backstop.
    const floor = this.th.heightAt(p.x, p.z) + LOCOMOTION.flyClearance * this.scale
    // A room's roof is nearer than the cruise (travelClearance), so the rail runs under it.
    const ceiling = this._ceiling(p.x, p.z, floor, this.headPosition().y - p.y)
    if (p.y > ceiling) p.y = ceiling
    if (p.y < floor) p.y = floor

    if (T.t >= 1) {
      this.travel = null
      this.speed = 0
      this._landAt(this.th.heightAt(p.x, p.z, p.y))
    }
  }

  // input: {move: -1..1 forward/back, strafe: -1..1, lift: -1..1 up/down,
  //         turn: raw stick X, unstick: bool, instant: bool}
  update(dt, input) {
    this.fell = 0
    const slid = this.sliding
    this.sliding = 0
    // Travel runs before anything else and consumes the frame. Input is ignored
    // rather than blended: see the note on it being a rail in LOCOMOTION.
    if (this.travel) {
      this._travelStep(dt)
      return
    }

    const L = LOCOMOTION
    const head = this.headPosition()
    const origin = this.originPosition()
    const strafe = input.strafe ?? 0

    this._snapTurn(input.turn, head, origin)

    // Deadzone applies to magnitude, so pulling back works the same as forward.
    const fwdIn = Math.abs(input.move) > L.stickDeadzone ? THREE.MathUtils.clamp(input.move, -1, 1) : 0
    const strafeIn = Math.abs(strafe) > L.stickDeadzone ? THREE.MathUtils.clamp(strafe, -1, 1) : 0
    const liftIn = THREE.MathUtils.clamp(input.lift, -1, 1)
    const demand = Math.min(1, Math.hypot(fwdIn, strafeIn))

    // Vertical has to count toward demand while flying, or holding space with no
    // other key would ask for full lift at zero speed and simply do nothing. On
    // the ground it must NOT count: lift is meaningless there and folding it in
    // would make the ascend key double as a walk key.
    const drive = this.flying || this.swimming ? Math.min(1, Math.hypot(demand, liftIn)) : demand

    if (this.held) {
      if (demand === 0) {
        this.speed = 0
        return
      }
      this.held = false
    }

    const flies = this.flying && drive > 0
    if (!flies) this._flyAge = Infinity
    const top = flies ? this._flyTopSpeed(origin, dt) : (input.instant ? L.deskSpeed : L.maxSpeed) * this.scale * this.pace
    if (drive <= 0) {
      this.speed = 0 // instant stop on release (§12)
    } else if (input.instant) {
      this.speed = drive * top
    } else {
      this.speed += (drive * top - this.speed) * (1 - Math.exp(-dt / L.accelTau))
    }

    if (this.flying) {
      this._fly(dt, fwdIn, strafeIn, liftIn, input.flyDirection)
      return
    }

    if (this.swimming) {
      this._swim(dt, fwdIn, strafeIn, liftIn, input.flyDirection)
      return
    }

    // Before the step moves the rig, while the camera's world pose is this frame's.
    const headUp = head.y - this.rig.position.y
    // Ahead of the fall accounting, which prices only her own step: a slide is never a fall.
    this._slip(dt, slid, origin)
    const fromY = this.standY
    const fromX = origin.x
    const fromZ = origin.z

    if (this.speed > 0.001) this._tryMove(this.speed * dt, origin, fwdIn, strafeIn, demand, input.flyDirection)

    if (input.unstick) this._unstick(origin)

    // Terrain following with damping. Recompute the origin because _tryMove may
    // have shifted the rig.
    this.originPosition(origin)
    const ground = this.standY === null
      ? this.th.heightAt(origin.x, origin.z)
      : this._floorAt(origin.x, origin.z, this.standY) ?? this.standY
    this.standY = ground
    const run = Math.hypot(origin.x - fromX, origin.z - fromZ)
    const level = this._waterAt(origin.x, origin.z)
    const steep = fromY !== null && fromY - ground > this._maxTan * run + 0.01 * this.scale
    if (!steep) this._dropTop = null
    else if (this._dropTop === null && run > 0) this._dropTop = fromY
    if (this._dropTop !== null && this._dropTop - ground > L.fallStep * this.scale) {
      this._fallTop ??= this._dropTop
      this._fallLow = ground
    }
    // Falling, her eye drops to the bed, or in deep water to her plunge.
    const deep = this._fallTop !== null && level !== null && level - ground >= L.fallWaterDeep * this.scale
    const bottom = deep ? Math.max(ground, level - (this._fallTop - level) * L.fallPlunge) : ground
    if (this.smoothY === null) this.smoothY = ground
    this.smoothY += (bottom - this.smoothY) * (1 - Math.exp(-dt / L.vertTau))
    this.rig.position.y = this.smoothY
    const land = deep ? bottom : Math.max(ground, this._fallLow)
    if (this._dropTop === null && this._fallTop !== null && this.smoothY - land < L.fallArrive * this.scale) {
      if (!deep) this.fell = Math.max(0, this._fallTop - land) / this.scale
      this._fallTop = null
    }

    // Walked (or fell) into water over her head: she floats from here.
    if (level !== null && this._fallTop === null) {
      const float = this._floatY(level, headUp)
      if (ground < float - L.swimEnterHyst * this.scale) this._startSwim(headUp, Math.min(this.smoothY, float))
    }
  }

  /**
   * One frame in the water. Along `flyDirection` (the headset's hand) or the
   * gaze, pitch and all, like flight -- except that afloat, an aim above
   * swimDiveDeg below level keeps her on the surface at full pace, and nothing
   * takes her above it. The bed is a floor, a bank she could not mantle from
   * the water is a wall, and ground under her that reaches where her feet float
   * stands her up to walk out. At rest she rounds to one of two states --
   * afloat, or clearly under -- and bobs there; see swimSurfaceBand.
   */
  _swim(dt, fwdIn, strafeIn, liftIn, flyDirection = null) {
    const L = LOCOMOTION
    const k = this.scale
    const p = this.rig.position
    this._swimT += dt
    const x0 = p.x, z0 = p.z, y0 = this.swimY
    let level = this._waterAt(p.x, p.z)
    let moved = false
    let onTop = false

    if (this.speed > 0.001 && level !== null) {
      if (flyDirection) this._fwd.copy(flyDirection)
      else {
        this.camera.getWorldQuaternion(this._quat)
        this._fwd.set(0, 0, -1).applyQuaternion(this._quat)
      }
      this.camera.getWorldQuaternion(this._quat)
      this._right.set(1, 0, 0).applyQuaternion(this._quat)
      this._right.y = 0
      if (this._right.lengthSq() > 1e-6) this._right.normalize()
      this._step.set(0, 0, 0).addScaledVector(this._fwd, fwdIn).addScaledVector(this._right, strafeIn)
      this._step.y += liftIn
      const len = this._step.length()
      const afloat = this.swimY >= this._floatY(level) - 0.01 * k
      if (len > 1e-6 && afloat && this._step.y / len > -Math.sin((L.swimDiveDeg * Math.PI) / 180)) {
        this._step.y = 0
        onTop = true
      }
      const n = this._step.length()
      if (n > 1e-6) {
        this._step.multiplyScalar((this.speed * dt) / n)
        this.blocked = !this._swimStep(this._step.x, this._step.z, level)
        this.swimY += this._step.y
        moved = true
      }
    }

    // The river carries her, stroke or none; a bank or trunk just holds her against it.
    const pull = level === null || this.current === null ? 0 : this.current.flowAt(p.x, p.z, this._flow) * L.swimCurrent * dt
    if (pull > 0) this._swimStep(this._flow.x * pull, this._flow.z * pull, level)

    // Null where her feet are in rock that heightAt cannot climb out of (a sump pinched to its bed): no bed to rise to there, so the frame's stroke is undone, else a dive sinks her into the rock. Still null, she began the frame in it.
    let floor = this._floorAt(p.x, p.z, this.swimY)
    if (floor === null) {
      p.x = x0
      p.z = z0
      this.swimY = y0
      floor = this._floorAt(p.x, p.z, this.swimY)
    }
    level = this._waterAt(p.x, p.z)
    if (floor !== null && this.swimY < floor) this.swimY = floor
    if (level === null || (floor !== null && floor >= this._floatY(level))) {
      this.swimming = false
      this.smoothY = p.y = this.swimY
      this.standY = floor ?? this.swimY
      return
    }
    const float = this._floatY(level)
    if (this.swimY > float || onTop) this.swimY = float
    else if (!moved && this.swimY + this._headUp > level - L.swimSurfaceBand * k) {
      this.swimY += (float - this.swimY) * (1 - Math.exp(-dt / L.swimSettleTau))
    }
    this._bobGain += ((moved ? 0 : 1) - this._bobGain) * (1 - Math.exp(-dt / L.swimBobTau))
    const bob = L.swimBob * k * this._bobGain * Math.sin((2 * Math.PI * this._swimT) / L.swimBobPeriod)
    this.smoothY = p.y = this.swimY + bob
    this.standY = floor ?? this.swimY
  }

  /** Moves the swimming rig by (dx, dz) unless that meets a bank she could not mantle onto (within her reach of her feet, or of the surface by half that) or walks into a trunk; returns whether it moved. */
  _swimStep(dx, dz, level) {
    const p = this.rig.position
    const nx = THREE.MathUtils.clamp(p.x + dx, -WORLD_HALF + 32, WORLD_HALF - 32)
    const nz = THREE.MathUtils.clamp(p.z + dz, -WORLD_HALF + 32, WORLD_HALF - 32)
    const bank = this.th.heightAt(nx, nz, this.swimY)
    if (bank > Math.max(this.swimY + this.th.reach, level + 0.5 * this.th.reach)) return false
    if (this.obstacles && !this.obstacles.obstacleAt(p.x, p.z, this._obstacle) && this.obstacles.obstacleAt(nx, nz, this._obstacle)) return false
    p.x = nx
    p.z = nz
    return true
  }

  /**
   * The top speed for this frame of a flight under way. The nearest terrain is searched for as she sets off and then every flyReadS, up to about a hundred
   * ground heights a time; between searches the distance to the point found is taken afresh each frame, so she slows into a wall, and the speed is eased.
   */
  _flyTopSpeed(origin, dt) {
    const L = LOCOMOTION
    const fresh = this._flyAge === Infinity
    this._flyAge += dt
    const search = this._flyAge >= L.flyReadS
    if (search) this._flyAge = 0
    const top = this.flySpeedAt(origin, search)
    this._flyTop = fresh ? top : this._flyTop + (top - this._flyTop) * (1 - Math.exp(-dt / L.flyEaseTau))
    return this._flyTop
  }

  // Fly speed at a given locomotion origin, from the distance to the nearest
  // terrain on any side, so a canyon's wall slows her as its floor does; to the
  // point last found when not to `search`. Where floors stack (solidAt, the
  // caves) it is a steady caveFlySpeed: a speed that follows the floors and
  // roofs she passes over and through is too jumpy in a cave.
  flySpeedAt(origin, search = true) {
    const L = LOCOMOTION
    if (typeof this.th.solidAt === 'function') return L.caveFlySpeed * this.scale
    if (search) this._findNearest(origin)
    const n = this._nearest
    const gap = Math.hypot(origin.x - n.x, Math.max(0, origin.y - n.y), origin.z - n.z) / this.scale
    const t = THREE.MathUtils.clamp((gap - L.flyLowAlt) / (L.flyHighAlt - L.flyLowAlt), 0, 1)
    return (L.flyLowSpeed + (L.flyHighSpeed - L.flyLowSpeed) * t) * this.scale
  }

  /**
   * The nearest terrain to `origin` into _nearest, y the ground's top there. What is straight below counts whole, stone and roofs too; to the sides it is
   * the bare ground (WalkSurface.field), read on widening rings that stop at the nearest found, so a thin spire between samples can be missed.
   */
  _findNearest(origin) {
    const { x, y, z } = origin, th = this.th, n = this._nearest
    const bare = this.capsule === null ? th : th.field
    n.set(x, th.heightAt(x, z), z)
    let gap = Math.max(0, y - n.y)
    const far = LOCOMOTION.flyHighAlt * this.scale
    let turn = 0
    for (let r = LOCOMOTION.flyLowAlt * this.scale; r < gap && r < far; r *= GAP_GROWTH) {
      for (let k = 0; k < GAP_DIRS; k++) {
        const a = ((k + turn) * 2 * Math.PI) / GAP_DIRS
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
        const h = bare.heightAt(px, pz)
        const d = Math.hypot(r, Math.max(0, y - h))
        if (d >= gap) continue
        gap = d
        n.set(px, h, pz)
      }
      turn = 0.5 - turn // alternate rings sit half a step round
    }
  }

  // Free flight. The keys go like a helicopter: forward and strafe are level
  // whatever the camera's pitch, and `liftIn` alone climbs and sinks. A
  // `flyDirection` (the headset's pointing hand) is followed pitch and all,
  // since a stick has no climb key.
  _fly(dt, fwdIn, strafeIn, liftIn, flyDirection = null) {
    if (this.speed <= 0.001) return

    this.camera.getWorldQuaternion(this._quat)
    this._right.set(1, 0, 0).applyQuaternion(this._quat)
    this._right.y = 0
    if (this._right.lengthSq() > 1e-6) this._right.normalize()
    // Forward level is read off the right, which has a heading even looking straight down.
    if (flyDirection) this._fwd.copy(flyDirection)
    else this._fwd.set(this._right.z, 0, -this._right.x)

    // Built raw and normalised below. The old version pre-divided each term by
    // `demand` and then normalised anyway, which was redundant -- and with
    // vertical input in the mix `demand` can be zero, so it was also a divide by
    // zero waiting to happen.
    this._step
      .set(0, 0, 0)
      .addScaledVector(this._fwd, fwdIn)
      .addScaledVector(this._right, strafeIn)
    this._step.y += liftIn

    const len = this._step.length()
    if (len < 1e-6) return
    this._step.multiplyScalar((this.speed * dt) / len)

    const p = this.rig.position
    const headUp = this.headPosition().y - p.y
    const x0 = p.x, y0 = p.y, z0 = p.z
    p.x = THREE.MathUtils.clamp(p.x + this._step.x, -WORLD_HALF + 32, WORLD_HALF - 32)
    p.z = THREE.MathUtils.clamp(p.z + this._step.z, -WORLD_HALF + 32, WORLD_HALF - 32)
    p.y += this._step.y

    if (typeof this.th.solidAt === 'function') {
      this._flyPorous(x0, y0, z0)
      return
    }
    // A room (a ground with flyThrough, a house's walk): no wall or roof bars her, but the floor under her holds, read from her height, so a loft's deck holds her from above and lets her up through it from below.
    if (this.th.flyThrough === true) {
      const origin = this.originPosition()
      const floor = this.th.heightAt(origin.x, origin.z, y0)
      if (p.y < floor) p.y = floor
      this.blocked = false
      this.smoothY = p.y
      return
    }

    // Never below the ground, where her feet are as if she stood there. Flying inside a mountain is disorienting and the
    // only way out is guesswork, so the floor just pushes her back up. On the
    // origin, not the head: a floor that tracked the head would lift the rig
    // whenever she leaned out over a drop. See originPosition. Nor above a
    // roof (WalkSurface.ceilingAt): her head keeps flyClearance under it, and a
    // column with no room for that -- the foot of a room's wall -- refuses the step, unless she was already
    // in one, so a step out of stone is never refused the way a step in is.
    const origin = this.originPosition()
    // The roof is read from flyClearance up: a stone's own top counts as in the stone.
    const floor = this.th.heightAt(origin.x, origin.z)
    const clear = LOCOMOTION.flyClearance * this.scale
    const ceiling = this._ceiling(origin.x, origin.z, floor + clear, headUp)
    if (ceiling < floor) {
      const floor0 = this.th.heightAt(x0, z0)
      if (this._ceiling(x0, z0, floor0 + clear, headUp) >= floor0) {
        p.set(x0, y0, z0)
        this.blocked = true
        return
      }
    }
    this.blocked = false
    if (p.y > ceiling) p.y = ceiling
    if (p.y < floor) p.y = floor
    this.smoothY = p.y
  }

  /**
   * Flight where a roof is no bar (a ground with solidAt, the caves): she rises through rock into whatever lies above and sinks back out of it, but from the open air a floor still holds her up and a wall still stops her. Inside rock she moves freely; once out, the floor under her holds. Heights are asked from her own height, since a cave stacks floors over floors.
   */
  _flyPorous(x0, y0, z0) {
    const p = this.rig.position, th = this.th
    const origin = this.originPosition()
    const ox = origin.x - p.x, oz = origin.z - p.z
    if (!th.solidAt(x0 + ox, y0 + 0.3 * this.scale, z0 + oz)) {
      // heightAt answers a wall far over her: it stops her step, and is never a floor to lift her onto (a kilometre up, from a sliver of air under a roof).
      if (th.heightAt(origin.x, origin.z, y0) > y0 + 2 * this.scale) {
        p.x = x0
        p.z = z0
        origin.x = x0 + ox
        origin.z = z0 + oz
      }
      const floor = th.heightAt(origin.x, origin.z, y0)
      if (floor <= y0 + 2 * this.scale && p.y < floor) p.y = floor
    } else if (!th.solidAt(origin.x, p.y + 0.3 * this.scale, origin.z)) {
      const floor = th.heightAt(origin.x, origin.z, p.y)
      if (floor <= p.y + 2 * this.scale && p.y < floor) p.y = floor
    }
    this.blocked = false
    this.smoothY = p.y
  }

  /** The highest the rig may fly over (x, z): the roof's underside read from `y`, less the head's height over the rig and its clearance; Infinity under the sky. */
  _ceiling(x, z, y, headUp) {
    if (typeof this.th.ceilingAt !== 'function') return Infinity
    return this.th.ceilingAt(x, z, y) - LOCOMOTION.flyClearance * this.scale - headUp
  }

  _snapTurn(stickX, head, origin) {
    const L = LOCOMOTION
    const mag = Math.abs(stickX)
    if (this.snapArmed && mag > L.snapEnter) {
      const angle = (-Math.sign(stickX) * L.snapDeg * Math.PI) / 180
      this._q.setFromAxisAngle(UP, angle)
      // Rotate about her head, not the rig origin. Rotating about the rig would
      // swing her sideways through the world, which reads as being shoved. But
      // her feet swing round her head by as far as she stands off the rig, so
      // where that takes them through a wall or off an edge she turns on them.
      this._turned.copy(origin).sub(head).applyQuaternion(this._q).add(head)
      const pivot = this._feetMayGo(origin, this._turned) ? head : origin
      const { x, z } = pivot
      const p = this.rig.position
      this._turned.set(p.x - x, 0, p.z - z).applyQuaternion(this._q)
      p.x = x + this._turned.x
      p.z = z + this._turned.z
      this.rig.quaternion.premultiply(this._q)
      this.snapArmed = false
    } else if (mag < L.snapExit) {
      this.snapArmed = true
    }
  }

  /** Whether her feet, standing at `from`, may be put at `to` beside it: no wall between, and no drop there that would be a fall. */
  _feetMayGo(from, to) {
    if (this.flying || this.swimming || this.held || this.standY === null) return true
    const ground = this._floorAt(to.x, to.z, this.standY)
    if (ground === null || ground < this.standY - LOCOMOTION.fallStep * this.scale) return false
    return this.pathClear(from.x, from.z, to.x, to.z, this.standY, ground)
  }

  // fwdIn/strafeIn are signed; demand is their magnitude. In XR strafeIn is
  // always 0 -- §12 keeps VR locomotion forward-only, and this stays a desktop
  // convenience rather than becoming a second way to move in the headset.
  // `dir`, the headset's pushing hand, steers in place of her gaze.
  _tryMove(dist, origin, fwdIn, strafeIn, demand, dir = null) {
    if (dir) this._fwd.copy(dir)
    else this._fwd.set(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(this._quat))
    this._fwd.y = 0
    if (this._fwd.lengthSq() < 1e-6) return // pointing straight up or down
    this._fwd.normalize()
    // Right-hand perpendicular on the ground plane. Sign matters and is easy to
    // get backwards: facing -Z (three's default forward) must give +X, so it is
    // (-fwd.z, 0, fwd.x). The other sign points left and silently swaps the
    // strafe keys, which is exactly what it did.
    this._right.set(-this._fwd.z, 0, this._fwd.x)

    this._step
      .set(0, 0, 0)
      .addScaledVector(this._fwd, fwdIn / demand)
      .addScaledVector(this._right, strafeIn / demand)
    const len = Math.hypot(this._step.x, this._step.z)
    if (len < 1e-6) return
    // Reuse _fwd as the actual travel direction: everything below -- the slope
    // test and the contour slide -- is about where she is going, not where she
    // is looking, and those differ as soon as strafing exists.
    this._fwd.set(this._step.x / len, 0, this._step.z / len)
    dist *= this.uphillShare(this._fwd.x, this._fwd.z)

    let dx = this._fwd.x * dist
    let dz = this._fwd.z * dist
    // Before the first ground-following pass there is no foot height to ask
    // from, and the topmost surface is the one she was spawned on.
    if (this.standY === null) this.standY = this.th.heightAt(origin.x, origin.z)
    const y = this.standY
    this._inStone = null

    let h1 = this._walkable(origin.x, origin.z, y, dx, dz, dist)
    if (Number.isNaN(h1)) {
      // Too steep head-on. Slide along the contour instead of stopping dead --
      // stopping at a wall she is pressed against feels broken, whereas sliding
      // reads as "the mountain is steering me", which is the intended experience.
      const eps = 1.0 * this.scale
      const gx = (this.th.heightAt(origin.x + eps, origin.z, y) - this.th.heightAt(origin.x - eps, origin.z, y)) / (2 * eps)
      const gz = (this.th.heightAt(origin.x, origin.z + eps, y) - this.th.heightAt(origin.x, origin.z - eps, y)) / (2 * eps)
      let cx = -gz
      let cz = gx
      const clen = Math.hypot(cx, cz)
      if (clen < 1e-6) {
        this.blocked = true
        return
      }
      cx /= clen
      cz /= clen
      if (cx * this._fwd.x + cz * this._fwd.z < 0) {
        cx = -cx
        cz = -cz
      }
      dx = cx * dist
      dz = cz * dist
      h1 = this._walkable(origin.x, origin.z, y, dx, dz, dist)
      if (Number.isNaN(h1)) {
        this.blocked = true
        return
      }
    }

    // Stone at head height -- an overhang too low, or a boulder's flank at her
    // shoulder. Slid along exactly as a trunk is below: she steps up to the
    // stone (_contact) and the rest of the step is projected onto the tangent
    // of the push direction fits() reports (_along); a push with no side to
    // favour stops her. Only ENTERING stone blocks, see _enters.
    //
    // A stone corner can poke in between two of the ring's points, and then
    // the push is one point's and the tangent drives that point into the face.
    // So a refused slide is tried again turned away from the stone by SLIDE_TURN
    // at a time, as far as straight off it -- never backward from where she is
    // heading, which is a corner she is walking into and where she stops.
    let sidled = false
    if (this._enters(origin.x + dx, origin.z + dz, y, h1, this._push)) {
      const px = this._push.x
      const pz = this._push.z
      if (px === 0 && pz === 0) {
        this.blocked = true
        return
      }
      const f = this._contact(origin, y, dx, dz, dist, false)
      const along = this._along((-pz * dx + px * dz) * (1 - f), dist * (1 - f))
      sidled = true
      const s = Math.sign(along)
      const cx = dx * f
      const cz = dz * f
      let ok = false
      for (let k = 0; k <= 4 && !ok; k++) {
        const c = Math.cos(k * SLIDE_TURN)
        const n = Math.sin(k * SLIDE_TURN)
        const ux = -pz * s * c + px * n
        const uz = px * s * c + pz * n
        if (k > 0 && ux * this._fwd.x + uz * this._fwd.z < -1e-6) break
        dx = cx + ux * Math.abs(along)
        dz = cz + uz * Math.abs(along)
        h1 = this._walkable(origin.x, origin.z, y, dx, dz, Math.hypot(dx, dz))
        ok = !Number.isNaN(h1) && !this._enters(origin.x + dx, origin.z + dz, y, h1, null)
      }
      if (!ok) {
        this.blocked = true
        return
      }
    }

    // A trunk in the way. Only ENTERING one blocks: if she is already inside --
    // a tile regrown under her, a spawn on a sapling -- every step out would
    // be refused too, and she would be stuck in a tree. The step is projected
    // onto the bark's tangent, NOT redirected along it at full speed like the
    // contour slide: brushing past a tree deflects her round it, walking
    // straight at one sidles her slowly round it (_along), and neither reads as
    // being shoved.
    if (this.obstacles && !this.obstacles.obstacleAt(origin.x, origin.z, this._obstacle)) {
      const ob = this.obstacles.obstacleAt(origin.x + dx, origin.z + dz, this._obstacle)
      if (ob) {
        let tx = -(origin.z - ob.z)
        let tz = origin.x - ob.x
        const tlen = Math.hypot(tx, tz)
        if (tlen < 1e-6) {
          this.blocked = true
          return
        }
        tx /= tlen
        tz /= tlen
        const f = this._contact(origin, y, dx, dz, dist, true)
        const along = this._along((tx * dx + tz * dz) * (1 - f), dist * (1 - f))
        sidled = true
        dx = dx * f + tx * along
        dz = dz * f + tz * along
        h1 = this._walkable(origin.x, origin.z, y, dx, dz, Math.hypot(dx, dz))
        if (Number.isNaN(h1) || this._enters(origin.x + dx, origin.z + dz, y, h1, null) ||
          this.obstacles.obstacleAt(origin.x + dx, origin.z + dz, this._obstacle)) {
          this.blocked = true
          return
        }
      }
    }

    this.blocked = false
    if (!sidled) this._sidle = 0
    const nx = THREE.MathUtils.clamp(this.rig.position.x + dx, -WORLD_HALF + 32, WORLD_HALF - 32)
    const nz = THREE.MathUtils.clamp(this.rig.position.z + dz, -WORLD_HALF + 32, WORLD_HALF - 32)
    this.rig.position.x = nx
    this.rig.position.z = nz
    // The ground at the far end of the step is the ground she now stands on,
    // and what update() asks the next one from -- a mantle onto a ledge is
    // decided here, not by the damped follower.
    this.standY = h1
  }

  // The fraction of the step (dx, dz) she can take before it is refused -- by
  // the slope rule, by stone at her head, and with `trunks` by a trunk -- to
  // within 1/32 of it. A slide is taken from there: projected from where she
  // stands, a slide leaves her short of the obstacle, the next frame's step
  // fits whole and the one after slides again, and she judders between the
  // two headings every frame.
  _contact(origin, y, dx, dz, dist, trunks) {
    let lo = 0
    let hi = 1
    for (let i = 0; i < 5; i++) {
      const f = (lo + hi) / 2
      const x = origin.x + dx * f
      const z = origin.z + dz * f
      const h = this._walkable(origin.x, origin.z, y, dx * f, dz * f, dist * f)
      const ok = !Number.isNaN(h) && !this._enters(x, z, y, h, null) &&
        !(trunks && this.obstacles.obstacleAt(x, z, this._probe))
      if (ok) lo = f
      else hi = f
    }
    return lo
  }

  // The step along an obstacle's unit tangent, given `along`, the blocked
  // step's projection onto it: that projection, but never under SIDLE of the
  // step, so walking straight at a trunk or a wall sidles her slowly round it
  // instead of stopping her. Head-on, the side is the one she leans toward,
  // and it is LATCHED until the projection outgrows the floor or she walks
  // clear: a headset's tremor flips the sign of a near-zero projection every
  // few frames, and unlatched she would dither in place against the bark.
  _along(along, dist) {
    const min = SIDLE * dist
    if (Math.abs(along) >= min) {
      this._sidle = 0
      return along
    }
    if (this._sidle === 0) this._sidle = along < 0 ? -1 : 1
    return this._sidle * min
  }

  // Whether a step from feet at `y` to (x, z), feet at `h`, would take her INTO
  // stone at head height, or down a slot too narrow for her (_slot). `out` gets
  // the way off it, as fits() gives it. `_origin` is the origin _tryMove was
  // handed, and `standY` her feet there; `_inStone` is asked once per _tryMove.
  //
  // With her shoulder already in stone -- dropped close beside a wall, a tile
  // regrown under her -- she may move with it there, or could never get out;
  // her own line still never goes into stone it is not in, or she would walk on
  // through the wall. Only with that inside too is every step free.
  //
  // JUDGED FROM THE HIGHER OF THE TWO FOOT HEIGHTS. Stepping off a ledge drops
  // her feet by up to reach in one 2 cm step, and judged from the lower height
  // the ledge she was just standing on is stone at her shoulder: she could
  // climb every step and get down off none. A body that has not fallen yet is
  // still at the upper height, so that is where the head volume is taken.
  _enters(x, z, y, h, out) {
    if (!this.capsule) return false
    const top = y > h ? y : h, o = this._origin
    if (this.capsule.fits(x, z, top, out)) return y - h > this.capsule.reach && this._slot(x, z, y, h, out)
    if (this._inStone === null) this._inStone = !this.capsule.fits(o.x, o.z, this.standY, null)
    if (!this._inStone) return true
    if (this.capsule.fits(x, z, top, null, 0) || !this.capsule.fits(o.x, o.z, this.standY, null, 0)) return false
    if (out) this.capsule.fits(o.x, o.z, this.standY, out)
    return true
  }

  /** Whether she could stand at (x, z), feet at `h`, with room to spare (SLOT_ROOM). */
  _roomAt(x, z, h) {
    return this.capsule.fits(x, z, h, null, this.capsule.radius * SLOT_ROOM) && !this._trunkAt(x, z)
  }

  /** Whether a teleport from where she stands may cross waist-high walls to land at (x, z), feet at `h`: head room over them all the way, and a clear fall to somewhere she can stand (_landing). */
  vaults(x, z, h) {
    if (!this.capsule || this.standY === null || this._fallTop !== null) return false
    const k = this.scale, y = this.standY, up = y + VAULT.lift * k, o = this.originPosition()
    const n = Math.ceil(Math.hypot(x - o.x, z - o.z) / (VAULT.step * k))
    if (h > y + VAULT.rise * k) return false
    for (let i = 1; i <= n; i++) {
      const px = o.x + (x - o.x) * i / n, pz = o.z + (z - o.z) * i / n
      if (this._trunkAt(px, pz) || !this.capsule.fits(px, pz, up) || this._floorAt(px, pz, up) === null) return false
    }
    return this._landing(x, z, y, h)
  }

  /** Whether a drop from where she stands to `h` at (x, z) is into a gap too narrow for her. */
  dropsInSlot(x, z, h) {
    return !!this.capsule && this.standY !== null && this.standY - h > this.capsule.reach && this._slot(x, z, this.standY, h, null)
  }

  // Whether she can come down from feet at `y` onto `h` at (x, z): a clear fall, room to stand, and not the top of a wall, which falls away on both sides of her.
  _landing(x, z, y, h) {
    if (!this._clearDown(x, z, y, h) || !this._roomAt(x, z, h)) return false
    const w = this.capsule, low = (a) => { const g = this._floorAt(x + Math.cos(a) * w.radius, z + Math.sin(a) * w.radius, h); return g === null || g < h - w.reach }
    for (let i = 0; i < 4; i++) if (low(i * Math.PI / 4) && low(i * Math.PI / 4 + Math.PI)) return false
    return true
  }

  /** Whether nothing stands in her shoulders' way falling from feet at `y` to `h` at (x, z). */
  _clearDown(x, z, y, h) {
    const w = this.capsule
    for (let i = 0; i < 8; i++) if (w.crossed(x + Math.cos(i * Math.PI / 4) * w.radius, z + Math.sin(i * Math.PI / 4) * w.radius, h + w.reach, Math.max(y, h) + w.height)) return false
    return true
  }

  // Whether the drop from feet at `y` to `h` at (x, z) goes down a gap with no room for her at the bottom, within SLOT_REACH of there; `out` gets the way back to the ground she stands on.
  _slot(x, z, y, h, out) {
    const w = this.capsule, k = this.scale, room = w.radius * SLOT_ROOM
    if (w.fits(x, z, h, null, room)) return false
    for (const r of SLOT_REACH) for (let i = 0; i < 16; i++) {
      const px = x + Math.cos(i * Math.PI / 8) * r * k, pz = z + Math.sin(i * Math.PI / 8) * r * k, g = this._floorAt(px, pz, h)
      if (g !== null && w.fits(px, pz, g, null, room)) return false
    }
    if (out) {
      let ox = 0, oz = 0
      for (let i = 0; i < 16; i++) {
        const cx = Math.cos(i * Math.PI / 8), cz = Math.sin(i * Math.PI / 8), g = this._floorAt(x + cx * w.radius, z + cz * w.radius, y)
        if (g !== null && g >= y - w.reach) { ox += cx; oz += cz }
      }
      const len = Math.hypot(ox, oz)
      out.x = len > 1e-9 ? ox / len : 0
      out.z = len > 1e-9 ? oz / len : 0
    }
    return true
  }

  /**
   * Whether she could WALK the straight line from (x0, z0) to (x1, z1) and end
   * at feet `y1`: every step of it passes the slope rule below, none enters a
   * trunk, and it ends within PATH_UNDER under `y1`. What the
   * teleport asks before it accepts a landing, so a lob over a boulder or round
   * a tree cannot reach ground her feet could not. Straight-line only -- the
   * contour slide might get her round a small obstacle, but "can I go THAT way"
   * is the question being asked. Steps are shorter than the thinnest padded
   * trunk so a sapling cannot fall between two samples.
   */
  pathClear(x0, z0, x1, z1, y0, y1) {
    if (typeof y1 !== 'number' || Number.isNaN(y1)) throw new Error(`Player.pathClear: needs the landing's foot height, not ${y1}`)
    const len = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.max(1, Math.ceil(len / PATH_STEP))
    const dx = (x1 - x0) / n
    const dz = (z1 - z0) / n
    const step = len / n
    let x = x0
    let z = z0
    // Walked from her feet at `y0` (standing under an awning), else from the
    // topmost surface at the start; the headroom along the way is her capsule
    // at PATH_SHOULDER of her ring.
    let y = this.th.heightAt(x, z, y0)
    // Starting in a trunk, a body or stone at her head, every rule is waived
    // until the path first comes clear, as _enters waives a step: else the
    // first sample is still inside and nothing could get her out. It must
    // still end clear.
    let leaving = this._blocked(x, z, y, y)
    for (let i = 0; i < n; i++) {
      let h = y
      if (step > 1e-6) {
        h = this._walkable(x, z, y, dx, dz, step)
        if (Number.isNaN(h)) {
          if (!leaving) return false
          h = this.th.heightAt(x + dx, z + dz, y)
        }
      }
      x += dx
      z += dz
      // The higher foot height, as _enters does, so a path can step down.
      if (this._blocked(x, z, y, h)) {
        if (!leaving) return false
      } else leaving = false
      y = h
    }
    return !leaving && y >= y1 - PATH_UNDER * this.scale
  }

  /**
   * pathClear from where she stands, which the teleport aim asks every frame. In a cave (solidAt), whose stone never moves, the ground and
   * the capsule along each of FAN_BEARINGS are walked once at PATH_STEP and kept until her feet drift FAN_SLOP; a line is read off its
   * nearest bearing, trunks and bodies asked live, and the last part-step to (x1, z1) walked live. Elsewhere boats and streamed rock
   * move the stone, so it is pathClear.
   */
  pathFrom(x0, z0, x1, z1, y0, y1) {
    if (typeof y1 !== 'number' || Number.isNaN(y1)) throw new Error(`Player.pathFrom: needs the landing's foot height, not ${y1}`)
    const len = Math.hypot(x1 - x0, z1 - z0)
    if (typeof this.th.solidAt !== 'function' || len < PATH_STEP) return this.pathClear(x0, z0, x1, z1, y0, y1)
    let f = this._fan
    if (f === null || f.scale !== this.scale || Math.abs(x0 - f.x) > FAN_SLOP || Math.abs(z0 - f.z) > FAN_SLOP || Math.abs(y0 - f.y0) > FAN_SLOP) {
      const y = this.th.heightAt(x0, z0, y0)
      f = this._fan = { x: x0, z: z0, y0, scale: this.scale, y, fits: this._fits(x0, z0, y, y), rays: new Array(FAN_BEARINGS).fill(null) }
    }
    const b = ((Math.round((Math.atan2(z1 - z0, x1 - x0) / (2 * Math.PI)) * FAN_BEARINGS) % FAN_BEARINGS) + FAN_BEARINGS) % FAN_BEARINGS
    const m = Math.floor(len / PATH_STEP)
    const r = this._fanRay(f, b, m)
    let leaving = this._trunkAt(f.x, f.z) || !f.fits
    for (let i = 1; i <= m; i++) {
      if (r.walls[i] === 1 && !leaving) return false
      if (this._trunkAt(f.x + r.dx * i, f.z + r.dz * i) || r.fits[i] === 0) {
        if (!leaving) return false
      } else leaving = false
    }
    const xm = f.x + r.dx * m, zm = f.z + r.dz * m, y = r.y[m], dist = Math.hypot(x1 - xm, z1 - zm)
    let h = y
    if (dist > 1e-6) {
      h = this._walkable(xm, zm, y, x1 - xm, z1 - zm, dist)
      if (Number.isNaN(h)) {
        if (!leaving) return false
        h = this.th.heightAt(x1, z1, y)
      }
    }
    return h >= y1 - PATH_UNDER * this.scale && !this._blocked(x1, z1, y, h)
  }

  // Bearing `b` of fan `f` walked out to point `m`: per point its foot height `y`, `walls` 1 where the step onto it fails _walkable, `fits` 1 where her capsule fits there.
  _fanRay(f, b, m) {
    let r = f.rays[b]
    if (r === null) {
      const a = (b / FAN_BEARINGS) * 2 * Math.PI
      r = f.rays[b] = { dx: Math.cos(a) * PATH_STEP, dz: Math.sin(a) * PATH_STEP, n: 1, y: new Float32Array(16), walls: new Uint8Array(16), fits: new Uint8Array(16) }
      r.y[0] = f.y
    }
    if (m >= r.y.length) {
      const cap = Math.max(m + 1, r.y.length * 2), y = new Float32Array(cap), walls = new Uint8Array(cap), fits = new Uint8Array(cap)
      y.set(r.y); walls.set(r.walls); fits.set(r.fits)
      Object.assign(r, { y, walls, fits })
    }
    for (let i = r.n; i <= m; i++) {
      const x = f.x + r.dx * (i - 1), z = f.z + r.dz * (i - 1), y = r.y[i - 1]
      let h = this._walkable(x, z, y, r.dx, r.dz, PATH_STEP)
      r.walls[i] = Number.isNaN(h) ? 1 : 0
      if (Number.isNaN(h)) h = this.th.heightAt(x + r.dx, z + r.dz, y)
      r.y[i] = h
      r.fits[i] = this._fits(x + r.dx, z + r.dz, y, h) ? 1 : 0
    }
    r.n = Math.max(r.n, m + 1)
    return r
  }

  // Whether (x, z) is in a trunk or a body, or her capsule there (PATH_SHOULDER of her ring) with feet at the higher of `y` and `h` meets stone.
  _blocked(x, z, y, h) {
    return this._trunkAt(x, z) || !this._fits(x, z, y, h)
  }

  _trunkAt(x, z) {
    return !!(this.obstacles && this.obstacles.obstacleAt(x, z, this._obstacle))
  }

  _fits(x, z, y, h) {
    return !this.capsule || this.capsule.fits(x, z, y > h ? y : h, null, this.capsule.radius * PATH_SHOULDER)
  }

  /**
   * The ground at the far end of a step from (x, z), feet at `y`, along (dx,
   * dz) of length `dist` -- or NaN when the slope rule refuses the step or it
   * meets a wall (_floorAt), which no stride beyond it excuses.
   *
   * ONLY CLIMBING IS REFUSED. Down is always allowed, off a ledge or a cliff
   * alike, and the damped follower in update() is the fall -- so a pit she
   * cannot climb out of is a trap now, and §4 says why the world accepts that.
   *
   * Two baselines, and a climb is refused only when BOTH say wall. `dist` is
   * one frame of travel -- 2 cm at 72 Hz -- so on its own a 46 cm patch of 42
   * deg stops her where a person would step over it; the stride baseline asks
   * whether it is still uphill two paces on, so anything shorter than a stride
   * averages out and a real cliff does not. The near test is kept first rather
   * than replaced, so she walks up to the foot of a wall instead of stopping a
   * stride short, and the contour slide has it to slide along. Every height is
   * asked from her feet, so a stone over her head is not ground at either end.
   */
  _walkable(x, z, y, dx, dz, dist) {
    const h0 = this._floorAt(x, z, y) ?? y
    const h1 = this._floorAt(x + dx, z + dz, h0)
    if (h1 === null) return NaN
    if ((h1 - h0) / dist <= this._maxTan) return h1
    const stride = LOCOMOTION.stride * this.scale
    const k = stride / dist
    const h2 = this.th.heightAt(x + dx * k, z + dz * k, h0)
    return (h2 - h0) / stride <= this._maxTan ? h1 : NaN
  }

  /**
   * heightAt from feet at `y`, or null where it answers a wall. Where floors stack (solidAt, the caves) no floor stands more than her reach over her feet, so a higher answer is rock from over her head down past them (CaveWalk's WALL, a kilometre up): taken as ground it throws her into the rock round the cave, where every answer is another kilometre up. Elsewhere the field is ground at any height, a lake's bank over a swimmer's feet included.
   */
  _floorAt(x, z, y) {
    const h = this.th.heightAt(x, z, y)
    return typeof this.th.solidAt === 'function' && h > y + this.th.reach ? null : h
  }

  _unstick(origin) {
    if (this.th.slopeAt(origin.x, origin.z) <= (LOCOMOTION.maxSlopeDeg * Math.PI) / 180) return
    for (let r = 3; r <= 80; r += 3) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2 + r * 0.37
        const tx = origin.x + Math.cos(ang) * r
        const tz = origin.z + Math.sin(ang) * r
        if (this.th.slopeAt(tx, tz) <= (LOCOMOTION.maxSlopeDeg * Math.PI) / 180) {
          this.rig.position.x += tx - origin.x
          this.rig.position.z += tz - origin.z
          this.speed = 0
          return
        }
      }
    }
    console.warn('unstick found no walkable cell within 80 m')
  }

  // The session's own reference space and what recentring and the lift have
  // added to it. Every offset is rebuilt from that base: offsetting the current
  // space nests one more space per call, and the lift changes every frame.
  _xrSpace(renderer) {
    const session = renderer.xr.getSession()
    if (!session) return false
    if (session !== this._xrSession) {
      const base = renderer.xr.getReferenceSpace()
      if (!base) return false
      this._xrSession = session
      this._xrBase = base
      this._xrX = this._xrZ = this._xrLift = 0
    }
    return true
  }

  _applyXRSpace(renderer) {
    renderer.xr.setReferenceSpace(this._xrBase.getOffsetReferenceSpace(new XRRigidTransform({ x: this._xrX, y: -this._xrLift, z: this._xrZ })))
  }

  // Holds her headset and hands `lift` of her metres over the floor the headset
  // reports, the rig and so her feet staying where they are (v2/eye-level.js).
  liftXR(renderer, lift) {
    if (!this._xrSpace(renderer)) return false
    this._xrLift = lift
    this._applyXRSpace(renderer)
    return true
  }

  // Zero the accumulated roomscale offset without moving her in the world:
  // shift the XR reference space so the head becomes its origin, then shift the
  // rig by the same amount so her view does not jump.
  //
  // Position only, never yaw. Recentring yaw spins the world underneath her,
  // which is precisely the vestibular mismatch §12 exists to avoid.
  recenterXR(renderer) {
    if (!this._xrSpace(renderer)) return false
    const local = this.camera.position // pose within the reference space
    this._xrX += local.x
    this._xrZ += local.z
    this._applyXRSpace(renderer)

    // The pose is in the reference space's metres; the rig's scale takes it to the world's.
    const shift = new THREE.Vector3(local.x, 0, local.z).applyQuaternion(this.rig.quaternion).multiplyScalar(this.scale)
    this.rig.position.x += shift.x
    this.rig.position.z += shift.z
    return true
  }
}
