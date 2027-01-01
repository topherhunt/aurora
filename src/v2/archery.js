import THREE from '../three-instance.js'

// ---------------------------------------------------------------------------
// Archery (design/57-archery.md). `Bows` is the Hands source for the bow;
// `Archery` runs the quiver, the arrow in the drawing hand and the string, hers
// and every peer's; `Flights` flies the arrows and keeps the landed ones;
// `Surfaces` says what an arrow struck. Drawing is render/archery-pools.js.
//
// A bow's frame has its limbs along Y and shoots along +X; an arrow's has its
// nock at the origin and its tip at +X. A bow record's `arrow` scalar is what
// its drawer's other hand is doing (NONE, IN_HAND, NOCKED): the one thing a
// peer's pose does not already say. A shot is flown from the same closed form
// by every client, and only its shooter decides where it lands.
// ---------------------------------------------------------------------------

export const KIND = 'bow'
export const BOW_GLB = 'gen-props/items/bow.glb'
export const QUIVER_GLB = 'gen-props/items/quiver.glb'
export const BOW_M = 1.3
export const QUIVER_M = 0.55
export const ARROW_M = 0.75
// How far the limbs are bent toward the string at load, per metre from the grip squared.
const BEND = 0.284
// Where the fist closes on the bow, and how it is turned in a controller's grip: limbs up the handle and leaned back, the shot out past the knuckles.
export const GRIP = new THREE.Vector3(0.009, 0, 0)
const LEAN = THREE.MathUtils.degToRad(22)
// Which way an arrow, held or shot, points in a controller's grip.
export const GRIP_AIM = new THREE.Vector3(0, -Math.cos(LEAN), -Math.sin(LEAN))
export const HOLD = {
  at: GRIP,
  q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(GRIP_AIM, new THREE.Vector3(0, Math.sin(LEAN), -Math.cos(LEAN)), new THREE.Vector3(1, 0, 0))),
}

export const NONE = 0
export const IN_HAND = 1
export const NOCKED = 2

// Metres the string is pulled past rest at full draw, and the most it follows the hand.
export const FULL_DRAW_M = 0.5
const MAX_DRAW_M = 0.58
// Under this draw a release lets the arrow fall; under DAMAGE_FROM it flies and does no harm.
export const SHOOT_FROM = 0.1
export const DAMAGE_FROM = 0.3
export const FULL_MPS = 45
const SLOW_MPS = 8
const G_FULL = 3.8
const G_SLOW = 9.8
// Metres at her full size: the quiver's rim to the hand that takes an arrow, and the hand to the string that nocks it.
const TAKE_M = 0.2
const NOCK_M = 0.2
// Pull, in draw, between two ticks of vibration.
const TICK = 0.07
// Seconds after the string hand's kick that the bow hand feels its own.
export const RECOIL_S = 0.07
// Seconds a desktop press takes to reach a full draw.
export const DESK_DRAW_S = 0.9

/** How hard an arrow is shot, 0 to 1, from the string's pull past rest in her own metres. */
export const drawOf = (pullM) => Math.min(1, Math.max(0, pullM / FULL_DRAW_M))
export const speedOf = (power) => (power <= 0 ? 0 : SLOW_MPS + (FULL_MPS - SLOW_MPS) * power)
export const gravityOf = (power) => G_SLOW + (G_FULL - G_SLOW) * power
/** The share of a full hit a shot does: none under DAMAGE_FROM, all of it at a full draw. */
export const damageOf = (power) => (power < DAMAGE_FROM ? 0 : (power - DAMAGE_FROM) / (1 - DAMAGE_FROM))

// -- the wire ---------------------------------------------------------------

// Arrows kept across every room, flying and landed (server/src/main.js ARROW_CAP); past it the oldest goes.
export const CAP = 60
// Seconds after which an arrow whose shooter never said where it landed is forgotten.
export const LOST_S = 10
// Seconds an arrow stays in a body it struck.
export const BODY_S = 120
const ID_RE = /^[0-9a-z]{1,16}$/
const ROOM_RE = /^[a-z0-9:.-]{1,40}$/
export const newId = () => Math.random().toString(36).slice(2, 12)
const r3 = (v) => Math.round(v * 1000) / 1000

/** What a landing can be: stuck in the ground, in wood or in a body; lying where it fell; bounced off stone or a hive to rest; afloat. */
export const LANDINGS = ['ground', 'wood', 'body', 'lie', 'stone', 'hive', 'water']

/** `[id, room, x, y, z, dx, dy, dz, power]`: the tip at release, the unit way it points, and the draw. */
export const shotToWire = (s) => [s.id, s.room, r3(s.x), r3(s.y), r3(s.z), s.dx, s.dy, s.dz, s.power]
export function shotFromWire(a) {
  if (!Array.isArray(a) || a.length !== 9) throw new Error(`archery: not a shot: ${JSON.stringify(a)}`)
  const [id, room, x, y, z, dx, dy, dz, power] = a
  if (typeof id !== 'string' || !ID_RE.test(id) || typeof room !== 'string' || !ROOM_RE.test(room)) throw new Error(`archery: bad id or room: ${JSON.stringify(a)}`)
  if (!a.slice(2).every(Number.isFinite) || Math.abs(Math.hypot(dx, dy, dz) - 1) > 0.01 || power < 0 || power > 1) throw new Error(`archery: bad numbers: ${JSON.stringify(a)}`)
  return { id, room, x, y, z, dx, dy, dz, power }
}

/** `[id, how, t, x, y, z, dx, dy, dz, rx, ry, rz, target]`: seconds into the flight, the tip and its way there, where it comes to rest, and whose body it is in (its frame's numbers then), else null. */
export const landingToWire = (l) => [l.id, l.how, r3(l.t), r3(l.x), r3(l.y), r3(l.z), r3(l.dx), r3(l.dy), r3(l.dz), r3(l.rx), r3(l.ry), r3(l.rz), l.target]
export function landingFromWire(a) {
  if (!Array.isArray(a) || a.length !== 13) throw new Error(`archery: not a landing: ${JSON.stringify(a)}`)
  const [id, how, t, x, y, z, dx, dy, dz, rx, ry, rz, target] = a
  if (typeof id !== 'string' || !ID_RE.test(id) || !LANDINGS.includes(how)) throw new Error(`archery: bad landing: ${JSON.stringify(a)}`)
  if (!a.slice(2, 12).every(Number.isFinite) || t < 0 || !(Math.hypot(dx, dy, dz) > 0.9)) throw new Error(`archery: bad landing numbers: ${JSON.stringify(a)}`)
  if (how === 'body' ? typeof target !== 'string' || target.length > 64 : target !== null) throw new Error(`archery: bad landing target: ${JSON.stringify(a)}`)
  return { id, how, t, x, y, z, dx, dy, dz, rx, ry, rz, target }
}

// -- flight -----------------------------------------------------------------

/** The tip `t` seconds after release, into `p`, and the way it points, into `d`. */
export function flightAt(s, t, p, d) {
  const v = speedOf(s.power), g = gravityOf(s.power)
  p.set(s.x + s.dx * v * t, s.y + s.dy * v * t - 0.5 * g * t * t, s.z + s.dz * v * t)
  // An arrow let fall keeps the way it was held.
  if (v === 0) return d.set(s.dx, s.dy, s.dz)
  return d.set(s.dx * v, s.dy * v - g * t, s.dz * v).normalize()
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3()
const _m = new THREE.Matrix4(), _w = new THREE.Matrix4()
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion()
const _one = new THREE.Vector3(1, 1, 1)
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0)

/** The matrix of an arrow with its tip at `p` pointing along `d` (unit). */
export function arrowMatrix(p, d, out, scale = 1) {
  _qa.setFromUnitVectors(X, d)
  return out.compose(_c.copy(d).multiplyScalar(-ARROW_M * scale).add(p), _qa, _n.set(scale, scale, scale))
}

// How deep the tip sinks into what it sticks in.
const DEEP = { ground: 0.12, wood: 0.07, body: 0.1 }
const SHAKE = { ground: 0.03, wood: 0.09, body: 0.04 }
const SHAKE_HZ = 16
const G = 9.8
const HOP_MPS = 1.6
const ROLL_S = 0.9
const DIVE_S = 0.9
// How far over the water's surface a floating arrow's middle rides.
const AFLOAT_M = 0.008

/** Seconds a bounced arrow is in the air, from where it struck to the height it rests at. */
export function hopS(l) {
  return (HOP_MPS + Math.sqrt(HOP_MPS * HOP_MPS + 2 * G * Math.max(0, l.y - l.ry))) / G
}

/** A landed arrow's matrix `t` seconds after it struck, in the world or, for one in a body, that body's frame. */
export function landedMatrix(l, t, out) {
  _d.set(l.dx, l.dy, l.dz).normalize()
  if (l.how in DEEP) {
    _p.set(l.x, l.y, l.z).addScaledVector(_d, DEEP[l.how])
    // It shakes about its tip, crosswise.
    _a.crossVectors(_d, Math.abs(_d.y) > 0.9 ? X : Y).normalize()
    _d.applyAxisAngle(_a, SHAKE[l.how] * Math.exp(-4 * t) * Math.sin(2 * Math.PI * SHAKE_HZ * t))
    return arrowMatrix(_p, _d, out)
  }
  // The rest lie flat; `flat` is the way they point then.
  const flat = _b.set(_d.x, 0, _d.z)
  if (flat.lengthSq() < 1e-6) flat.set(1, 0, 0)
  flat.normalize()
  if (l.how === 'lie') return arrowMatrix(_p.set(l.rx, l.ry, l.rz), flat, out)
  if (l.how === 'water') {
    const u = Math.min(1, t / DIVE_S)
    _p.set(l.rx, l.ry - 0.35 * Math.sin(Math.PI * u) + 0.015 * u * Math.sin(1.7 * t), l.rz)
    return arrowMatrix(_p, _d.lerp(flat, u * u).normalize(), out)
  }
  const air = hopS(l)
  const u = Math.min(1, t / air), roll = Math.min(1, Math.max(0, t - air) / ROLL_S)
  // Four fifths of the way through the air, tumbling end over end, and the rest rolling to a stop.
  const along = 0.8 * u + 0.2 * (1 - (1 - roll) * (1 - roll))
  const y = u < 1 ? Math.max(l.ry, l.y + HOP_MPS * t - 0.5 * G * t * t) : l.ry
  _p.set(l.x + (l.rx - l.x) * along, y, l.z + (l.rz - l.z) * along)
  _a.crossVectors(flat, Y).normalize()
  flat.applyAxisAngle(_a, 2 * Math.PI * (1 - u))
  if (roll > 0 || u === 1) flat.applyAxisAngle(Y, 1.5 * (1 - (1 - roll) * (1 - roll)))
  return arrowMatrix(_p, flat, out)
}

/**
 * Every arrow shot, hers and the peers', in every room; those of the room she
 * is in are flown, tested and drawn. Hers alone are tested, by `test(from, to,
 * shot, t)`, which answers a landing's fields or null.
 */
export class Flights {
  constructor() {
    this.list = []
    this.room = null
  }

  setRoom(key) { this.room = key }

  clear() { this.list = [] }

  has(id) { return this.list.some((a) => a.shot.id === id) }

  /** An arrow `age` seconds into its flight; false for one already known. `from` is where hers is first tested from (the bow, so nothing between it and the tip is skipped). */
  add(shot, age, from = null) {
    if (this.has(shot.id)) return false
    this.list.push({ shot, t: age, landing: null, told: false, mine: from !== null, last: from === null ? null : from.clone() })
    if (this.list.length > CAP) this.list.shift()
    return true
  }

  /** Where an arrow shot `age` seconds ago landed. It is flown on until it has got there; one that struck over a second ago is old news. False for an arrow unknown or already landed. */
  land(landing, age = 0) {
    const a = this.list.find((e) => e.shot.id === landing.id)
    if (a === undefined || a.landing !== null) return false
    a.landing = landing
    if (age > landing.t + 1) {
      a.t = Math.max(a.t, age)
      a.told = true
    }
    return true
  }

  /** One frame. `onLand(arrow)` as each of the room's arrows strikes; `test` as above. */
  update(dt, test, onLand) {
    this.list = this.list.filter((a) => (a.landing === null ? a.t < LOST_S : a.landing.how !== 'body' || a.t - a.landing.t < BODY_S))
    for (const a of this.list) {
      const was = a.t
      a.t += dt
      if (a.shot.room !== this.room) {
        if (a.landing !== null && a.t >= a.landing.t) a.told = true
        continue
      }
      if (a.landing === null && a.mine) {
        flightAt(a.shot, a.t, _p, _d)
        const hit = test(a.last, _p, a.shot, was, dt)
        if (hit !== null) a.landing = hit
        else a.last.copy(_p)
      }
      if (a.landing !== null && !a.told && a.t >= a.landing.t) { a.told = true; onLand(a) }
    }
  }

  /** The matrix of one of the room's arrows this frame, or null when it is not to be drawn; `frameOf(target, out)` a body's frame, false when it is not standing; `levelAt(x, z, y)` the water drawn there now, or null. */
  matrixOf(a, frameOf, levelAt, out) {
    if (a.shot.room !== this.room) return null
    const l = a.landing
    if (l === null || a.t < l.t) {
      flightAt(a.shot, a.t, _p, _d)
      return arrowMatrix(_p, _d, out)
    }
    landedMatrix(l, a.t - l.t, out)
    // The drawn surface laps up and down, and a floating arrow with it.
    if (l.how === 'water') out.elements[13] += (levelAt(l.rx, l.rz, l.ry) ?? l.ry) - l.ry + AFLOAT_M
    if (l.how !== 'body') return out
    return frameOf(l.target, _w) ? out.premultiply(_w) : null
  }
}

// -- what it strikes ----------------------------------------------------------

const STEP_M = 0.12
const spans = new Float64Array(16)
const columnOf = (layer, x, y, z) => (layer.shotColumnAt === undefined ? layer.columnAt(x, z, 0.1, spans, y) : layer.shotColumnAt(x, z, 0.1, spans, y))
const _hit = {}
// Trunks are circles on the ground to the walk; an arrow higher than this over the ground flies over them.
const TRUNK_TOP_M = 10
// Ground whose normal leans past this is cliff.
const CLIFF_NY = 0.65

/** What stands at a point for an arrow: `walk` a WalkSurface, or a cave's walk with `field.at`; `kindOf(layer, x, y, z)` 'wood' or 'stone' for a stone layer there, whose `shotColumnAt`, if it has one, leaves out what an arrow flies through; `floor` what its ground is. */
export class Surfaces {
  constructor(walk, { kindOf = () => 'stone', floor = 'ground', waterAt = () => null } = {}) {
    this.walk = walk
    this.kindOf = kindOf
    this.floor = floor
    this.waterAt = waterAt
    this.cave = typeof walk.field.at === 'function'
  }

  /** 'ground', 'wood', 'stone', 'water', or null for air. */
  at(x, y, z) {
    const { walk } = this
    if (this.cave) return walk.field.at(x, y, z) > 0 ? 'stone' : this._wet(x, y, z)
    const h = walk.field.heightAt(x, z)
    if (y < h) return this.floor
    for (const layer of walk.stone) {
      const n = columnOf(layer, x, y, z)
      for (let i = 0; i < n; i++) if (y > spans[i * 2] && y < spans[i * 2 + 1]) return this.kindOf(layer, x, y, z)
    }
    if (y < h + TRUNK_TOP_M && walk.trees.trunkAt(x, z, 0, _hit) !== null) return 'wood'
    return this._wet(x, y, z)
  }

  _wet(x, y, z) {
    const level = this.waterAt(x, z, y)
    return level !== null && y < level ? 'water' : null
  }

  /** The first thing between two points: `{ kind, x, y, z, nx, ny, nz, k }`, the point just short of it, its normal, and how far along; null for clear air. */
  strike(a, b) {
    const len = a.distanceTo(b)
    if (len === 0) return null
    // An arrow shot from under water flies until it is out of it.
    const wet = this.at(a.x, a.y, a.z) === 'water'
    const solid = (k) => {
      const kind = this.at(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k)
      return kind === 'water' && wet ? null : kind
    }
    const n = Math.ceil(len / STEP_M)
    for (let i = 1; i <= n; i++) {
      let kind = solid(i / n)
      if (kind === null) continue
      let air = (i - 1) / n, rock = i / n
      for (let j = 0; j < 8; j++) {
        const m = (air + rock) / 2, k = solid(m)
        if (k === null) air = m
        else { rock = m; kind = k }
      }
      const x = a.x + (b.x - a.x) * air, y = a.y + (b.y - a.y) * air, z = a.z + (b.z - a.z) * air
      if (kind === 'water') return { kind, x, y, z, nx: 0, ny: 1, nz: 0, k: air }
      const e = 0.08, s = (dx, dy, dz) => (this.at(x + dx, y + dy, z + dz) === kind ? 1 : 0)
      _n.set(s(-e, 0, 0) - s(e, 0, 0), s(0, -e, 0) - s(0, e, 0), s(0, 0, -e) - s(0, 0, e))
      if (kind === 'ground') {
        const f = this.walk.field, g = 0.5
        _n.set(f.heightAt(x - g, z) - f.heightAt(x + g, z), 2 * g, f.heightAt(x, z - g) - f.heightAt(x, z + g))
      }
      if (_n.lengthSq() < 1e-9) _n.subVectors(a, b)
      _n.normalize()
      if (kind === 'ground' && _n.y < CLIFF_NY) kind = 'stone'
      return { kind, x, y, z, nx: _n.x, ny: _n.y, nz: _n.z, k: air }
    }
    return null
  }

  /** The top of what stands under (x, z) at or below `y`, water included. */
  floorAt(x, z, y) {
    const { walk } = this
    const level = this.waterAt(x, z, y) ?? -Infinity
    if (this.cave) return Math.max(level, walk.heightAt(x, z, y))
    let best = Math.max(level, walk.field.heightAt(x, z))
    for (const layer of walk.stone) {
      const n = columnOf(layer, x, y, z)
      for (let i = 0; i < n; i++) if (spans[i * 2 + 1] <= y + 0.05 && spans[i * 2 + 1] > best) best = spans[i * 2 + 1]
    }
    return best
  }
}

const LIFT_M = 0.012

/** The landing of the arrow `id`, `t` seconds into its flight along unit `d`, on what Surfaces.strike answered; `power` 0 is one let fall, which lies where it lands. */
export function landingOf(id, t, hit, d, power, surfaces, random = Math.random) {
  const how = power <= 0 && hit.kind !== 'water' && hit.kind !== 'stone' ? 'lie' : hit.kind
  const l = { id, how, t, x: hit.x, y: hit.y, z: hit.z, dx: d.x, dy: d.y, dz: d.z, rx: hit.x, ry: hit.y + LIFT_M, rz: hit.z, target: null }
  if (how === 'water') l.ry = hit.y
  if (how !== 'stone' && how !== 'hive') return l
  // Off the stone: what the normal throws back of its way, with a little to one side, shorter for a weaker shot.
  const back = -(d.x * hit.nx + d.y * hit.ny + d.z * hit.nz)
  _a.set(d.x + 1.6 * back * hit.nx, 0, d.z + 1.6 * back * hit.nz)
  if (_a.lengthSq() < 1e-4) _a.set(random() - 0.5, 0, random() - 0.5)
  _a.normalize().applyAxisAngle(Y, (random() - 0.5) * 0.9)
  const far = (0.5 + 1.2 * power) * (0.7 + 0.6 * random())
  // Shorter until the way there is clear.
  for (let k = 1; ; k /= 2) {
    const x = hit.x + _a.x * far * k, z = hit.z + _a.z * far * k
    const y = surfaces.floorAt(x, z, hit.y + 0.1)
    if (k < 0.1 || surfaces.strike(_p.set(hit.x + hit.nx * 0.03, hit.y + hit.ny * 0.03, hit.z + hit.nz * 0.03), _q.set(x, hit.y + 0.05, z)) === null) {
      l.rx = x; l.ry = Math.min(y, hit.y) + LIFT_M; l.rz = z
      return l
    }
  }
}

// -- a body --------------------------------------------------------------------

// Her chest and head as an arrow meets them, metres at her full size, down from the eyes.
const BODY = { r: 0.24, top: 0.32, feet: 1.55, head: 0.14 }

/** Where the segment a-b first comes within a standing body whose eyes are at `eye`, 0..1 along it, or null. */
export function strikeBody(a, b, eye, scale) {
  const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.06))
  for (let i = 0; i <= n; i++) {
    _q.lerpVectors(a, b, i / n).sub(eye).divideScalar(scale)
    if (_q.lengthSq() < BODY.head * BODY.head) return i / n
    const y = Math.min(-BODY.top, Math.max(-BODY.feet, _q.y))
    if (_q.x * _q.x + (_q.y - y) ** 2 + _q.z * _q.z < BODY.r * BODY.r) return i / n
  }
  return null
}

/** The way a head at rotation `q` faces along the ground, a bearing about Y taking +X to it; steady when it looks straight down. */
export function facing(q) {
  _a.set(0, 0, -1).applyQuaternion(q)
  _b.set(0, 1, 0).applyQuaternion(q).multiplyScalar(-_a.y)
  _a.add(_b)
  return Math.atan2(-_a.z, _a.x)
}

// A body turns after its head once that is past SLACK of it, and drifts to it at EASE per second unless the head is bent to look at the quiver.
const SLACK = 0.7
const EASE = 1.5
const BENT_Y = -0.45
export function turnBody(yaw, q, dt) {
  const to = facing(q)
  let off = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw))
  _a.set(0, 0, -1).applyQuaternion(q)
  if (_a.y > BENT_Y) off *= Math.exp(-EASE * dt)
  off = Math.min(SLACK, Math.max(-SLACK, off))
  return to - off
}

// The quiver's middle from the eyes, at her full size: down, out to its side, and forward (her hips are behind her eyes); and how it leans, its mouth forward.
const HIP = { down: 0.78, side: 0.23, fore: -0.08 }
const QUIVER_LEAN = 0.3
/** The quiver's matrix on a body facing `yaw`, on the side of the hand `side` (-1 left, 1 right). */
export function quiverMatrix(eye, yaw, side, scale, out) {
  _qa.setFromAxisAngle(Y, yaw)
  _qb.setFromAxisAngle(_a.set(0, 0, 1), -QUIVER_LEAN)
  _p.set(HIP.fore, -HIP.down, HIP.side * side).multiplyScalar(scale).applyQuaternion(_qa).add(eye)
  return out.compose(_p, _qa.multiply(_qb), _n.set(scale, scale, scale))
}

// The arrows in a quiver, in its frame: tip down, a nock standing this high over its middle, leaned out from the centre.
export const QUIVER_ARROWS = Array.from({ length: 6 }, (_, i) => {
  const a = (i * 2 * Math.PI) / 5, r = i === 5 ? 0 : 0.045
  const nock = new THREE.Vector3(Math.cos(a) * r * 1.7, 0.47 + 0.03 * Math.sin(i * 2.4), Math.sin(a) * r * 1.7)
  const tip = new THREE.Vector3(Math.cos(a) * r * 0.5, nock.y - ARROW_M, Math.sin(a) * r * 0.5)
  return arrowMatrix(tip, tip.clone().sub(nock).normalize(), new THREE.Matrix4())
})
const NOCKS_Y = 0.42

// -- the bow in the hands -------------------------------------------------------

const _palm = new THREE.Vector3(), _hand = new THREE.Vector3(), _aim = new THREE.Vector3(), _up = new THREE.Vector3(), _z = new THREE.Vector3(), _held = new THREE.Vector3(), _nock = new THREE.Vector3()

/**
 * A bow's matrix turned to shoot along the line from the drawing hand through
 * the bow hand, from `held`, how the fist alone holds it: written into `out`,
 * the nock into `nock`, the aim into `aim`; answers the pull past rest in the
 * drawer's own metres. A hand at the string or past the bow leaves it as held.
 */
export function drawBow(held, hand, brace, out, nock, aim) {
  const s = held.getMaxScaleOnAxis()
  _palm.copy(GRIP).applyMatrix4(held)
  _held.setFromMatrixColumn(held, 0).normalize()
  _up.setFromMatrixColumn(held, 1).normalize()
  aim.subVectors(_palm, hand)
  const apart = aim.length()
  if (apart < 1e-4 || aim.dot(_held) <= 0) aim.copy(_held)
  else {
    aim.divideScalar(apart)
    aim.lerpVectors(_held, aim, THREE.MathUtils.smoothstep(apart / s, 0.08, 0.28)).normalize()
  }
  const pull = Math.min(MAX_DRAW_M, Math.max(0, _nock.subVectors(_palm, hand).dot(aim) / s - brace))
  _up.addScaledVector(aim, -_up.dot(aim)).normalize()
  _z.crossVectors(aim, _up)
  out.makeBasis(aim, _up, _z).scale(_n.set(s, s, s))
  out.setPosition(_n.copy(GRIP).applyMatrix4(out).negate().add(_palm))
  nock.copy(aim).multiplyScalar(-(brace + pull) * s).add(_palm)
  return pull
}

/** The Hands source for the bow: nothing in the world hands one out, so it picks and takes nothing. wear() gives it the shipped mesh. */
export class Bows {
  constructor(pool) {
    this.pool = pool
    this.lies = true
    this.holds = { [KIND]: HOLD }
  }

  pickAt() { return null }

  take() { throw new Error('Bows.take: nothing in the world hands out a bow') }

  dress() {
    if (this.pool.bow === null) throw new Error('Bows.dress: before the pool wears its meshes')
    return { geometry: this.pool.bow.geometry, material: this.pool.bow.material }
  }

  slot() {
    return { kind: KIND, name: 'bow', size: BOW_M, scale: [1, 1, 1], color: null, stowable: true, attrs: {}, arrow: NONE }
  }

  // The pool outlives every room's hands (main.js).
  dispose() {}
}

/** The model as it ships (longest side 1), limbs bent to the string: a geometry at BOW_M with its grip at the origin's height. */
export function bendBow(geometry) {
  geometry.scale(BOW_M, BOW_M, BOW_M)
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) - BEND * p.getY(i) ** 2)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

/** Where the string is tied on a bent bow, top then bottom: on the inner face of each limb's end, or it would sink into the horn. */
export function tipsOf(geometry) {
  const p = geometry.getAttribute('position')
  return [1, -1].map((side) => {
    const at = new THREE.Vector3()
    let n = 0, inner = Infinity
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) * side < 0.465 * BOW_M) continue
      at.add(_a.fromBufferAttribute(p, i))
      inner = Math.min(inner, p.getX(i))
      n++
    }
    if (n === 0) throw new Error('archery: the bow has no tips')
    return at.divideScalar(n).setX(inner)
  })
}

const HANDS = ['left', 'right']

/**
 * Every drawer's quiver, arrow in hand, bow and string. `w` is the world:
 *   holding(key)               the record in her hand `key`
 *   eye, turn, scale           her head's place and rotation, her size
 *   handAt(key, p, q)          her hand's point and its grip's rotation
 *   pressed(key)               whether its trigger is down
 *   desk                       { down, origin, dir }: the desktop's press and the ray it aims down
 *   changed(key)               a record's `arrow` changed: the room is told
 *   pulse(key, k, ms)
 *   shoot(shot, from)          hers is off; `from` where it is tested from
 *   sound(name, p, power)
 *   peers                      [{ id, eye, turn, scale, bow, side, handAt(p, q) }], `bow` the record held, `side` 0, 1 or 2 (desk)
 * The pool holds each bow's matrix as the hands posed it (Bows' records), and
 * is told everything to draw.
 */
export class Archery {
  constructor(pool) {
    this.pool = pool
    this.state = NONE
    // The hand the bow is in and its record, while she has one in use.
    this.key = null
    this.rec = null
    this.draw = 0
    this.ticked = 0
    this.recoil = null
    this.deskT = null
    // Each body's bearing by player id, '' hers; and seconds since a desktop peer nocked.
    this.yaws = new Map()
    this.deskPulls = new Map()
    this.dir = new THREE.Vector3(1, 0, 0)
  }

  /** The hand that would draw: the empty one opposite her bow, or null. */
  get drawingHand() { return this.key === null || this.key === 'desk' ? null : this.key === 'left' ? 'right' : 'left' }

  /** Whether her hand `key` is busy with an arrow. */
  busy(key) { return this.state !== NONE && key === this.drawingHand }

  /** Her trigger pressed on hand `key`: an arrow out of the quiver, if that is where the hand is. */
  take(key, w) {
    if (this.state !== NONE || key !== this.drawingHand || w.holding(key) !== null) return false
    quiverMatrix(w.eye, this._yaw('', w.turn, 0), key === 'left' ? -1 : 1, w.scale, _m)
    w.handAt(key, _hand, _qb)
    _a.set(0, 0, 0).applyMatrix4(_m)
    _b.set(0, NOCKS_Y + 0.12, 0).applyMatrix4(_m).sub(_a)
    const k = Math.min(1, Math.max(0, _c.subVectors(_hand, _a).dot(_b) / _b.lengthSq()))
    if (_a.addScaledVector(_b, k).distanceTo(_hand) > TAKE_M * w.scale) return false
    this._set(IN_HAND, w)
    w.pulse(key, 0.4, 25)
    w.sound('take', _hand, 0)
    return true
  }

  _set(state, w) {
    this.state = state
    if (this.rec !== null && this.rec.arrow !== state) {
      this.rec.arrow = state
      if (w.holding(this.key) === this.rec) w.changed(this.key)
    }
  }

  _yaw(id, q, dt, body = null) {
    const yaw = body !== null ? body : this.yaws.has(id) ? turnBody(this.yaws.get(id), q, dt) : facing(q)
    this.yaws.set(id, yaw)
    return yaw
  }

  /** The frame an arrow stuck in player `id` ('' her) rides, into `out`: its origin the eyes, turned with the body. False before that player has been seen. */
  frameOf(id, w, out) {
    const p = id === '' ? w : w.peers.find((e) => e.id === id)
    if (p === undefined || !this.yaws.has(id)) return false
    out.compose(p.eye, _qa.setFromAxisAngle(Y, this.yaws.get(id)), _n.set(p.scale, p.scale, p.scale))
    return true
  }

  update(dt, w) {
    const { pool } = this
    if (this.recoil !== null && (this.recoil.t -= dt) <= 0) {
      w.pulse(this.recoil.key, this.recoil.k, 110)
      this.recoil = null
    }
    this._yaw('', w.turn, dt)
    this._hold(w)
    if (this.key !== null) this._hers(dt, w)
    const seen = new Set([''])
    for (const p of w.peers) {
      seen.add(p.id)
      this._yaw(p.id, p.turn, dt, p.yaw)
      if (p.bow !== null) this._peer(dt, p)
    }
    for (const id of this.yaws.keys()) if (!seen.has(id)) { this.yaws.delete(id); this.deskPulls.delete(id) }
    // The bows nobody draws: lying, or in a hand whose other is busy.
    for (const b of pool.bows) if (!b.strung) pool.string(b, null)
  }

  /** The bow she is using this frame; the arrow falls when it leaves her hand. */
  _hold(w) {
    const at = (key) => w.holding(key)?.kind === KIND
    const key = this.key !== null && at(this.key) ? this.key : HANDS.find(at) ?? (at('desk') ? 'desk' : null)
    const rec = key === null ? null : w.holding(key)
    if (rec === this.rec) { this.key = key; return }
    // Out of her hand it is nobody's to have drawn.
    if (this.rec !== null) this.rec.arrow = NONE
    const drawing = this.drawingHand
    if (this.state !== NONE && drawing !== null) this._fall(drawing, w)
    this.state = NONE
    this.deskT = null
    this.key = key
    this.rec = rec
    if (rec !== null) this._set(NONE, w)
  }

  _hers(dt, w) {
    const { pool, key } = this
    const bow = pool.bows.find((b) => b.rec === this.rec)
    if (key === 'desk') { this._desk(dt, w, bow); return }
    const drawing = this.drawingHand
    const side = drawing === 'left' ? -1 : 1
    if (w.holding(drawing) === null || this.state !== NONE) pool.quiver(quiverMatrix(w.eye, this.yaws.get(''), side, w.scale, _m))
    if (this.state === NONE || bow === undefined) return
    w.handAt(drawing, _hand, _qb)
    const down = w.pressed(drawing) && w.holding(drawing) === null
    if (this.state === IN_HAND) {
      if (!down) { this._fall(drawing, w); return }
      const s = bow.matrix.getMaxScaleOnAxis()
      _nock.set(GRIP.x - pool.brace, 0, 0).applyMatrix4(bow.matrix)
      if (_nock.distanceTo(_hand) > NOCK_M * s) { pool.arrow(this._inHand(_hand, _qb, w.scale), true); return }
      this._set(NOCKED, w)
      this.ticked = 0
      w.pulse(drawing, 0.5, 30)
      w.sound('nock', _hand, 0)
    }
    const s = bow.matrix.getMaxScaleOnAxis()
    const pull = drawBow(bow.matrix, _hand, pool.brace, _m, _nock, _aim)
    this.draw = drawOf(pull)
    if (!down) {
      if (this.draw < SHOOT_FROM) { this._fall(drawing, w); return }
      this._loose(this.draw, _nock, _aim, s, w)
      w.pulse(drawing, 0.55 + 0.45 * this.draw, 70)
      this.recoil = { key, k: 0.4 + 0.5 * this.draw, t: RECOIL_S }
      return
    }
    const step = Math.floor(this.draw / TICK)
    if (step !== this.ticked) {
      if (step > this.ticked) w.pulse(drawing, 0.12 + 0.3 * this.draw, 14)
      this.ticked = step
    }
    bow.matrix.copy(_m)
    pool.string(bow, _nock)
    pool.arrow(arrowMatrix(_a.copy(_aim).multiplyScalar(ARROW_M * s).add(_nock), _aim, _w, s), true)
  }

  /** On a desktop the bow at the corner of the view is drawn by the press, and the arrow leaves from under her eye along the ray. */
  _desk(dt, w, bow) {
    const { desk } = w
    if (desk.down) {
      if (this.deskT === null) { this.deskT = 0; this._set(NOCKED, w) }
      this.deskT += dt
      this.draw = Math.min(1, this.deskT / DESK_DRAW_S)
    } else if (this.deskT !== null) {
      const { draw } = this
      this.deskT = null
      if (draw >= SHOOT_FROM) {
        _aim.copy(desk.dir)
        _hand.copy(desk.origin).addScaledVector(Y, -0.12 * w.scale)
        this._loose(draw, _nock.copy(_hand).addScaledVector(_aim, -0.3 * w.scale), _aim, w.scale, w, _hand)
      } else this._set(NONE, w)
    }
    if (bow !== undefined && this.deskT !== null) this._pullAlong(bow, desk.dir, this.draw, true)
  }

  /** A bow drawn with no hand to the string: `draw` of the way back along `dir`. */
  _pullAlong(bow, dir, draw, hers) {
    const { pool } = this
    const s = bow.matrix.getMaxScaleOnAxis()
    _palm.copy(GRIP).applyMatrix4(bow.matrix)
    _hand.copy(dir).multiplyScalar(-(pool.brace + Math.max(0.2, draw * FULL_DRAW_M)) * s).add(_palm)
    // The fist's own aim must not turn it: held as if already along `dir`.
    _up.set(0, 1, 0).addScaledVector(dir, -dir.y)
    if (_up.lengthSq() < 1e-4) _up.set(1, 0, 0)
    _up.normalize()
    _w.makeBasis(dir, _up, _z.crossVectors(dir, _up)).scale(_n.set(s, s, s))
    _w.setPosition(_n.copy(GRIP).applyMatrix4(_w).negate().add(_palm))
    drawBow(_w, _hand, pool.brace, _m, _nock, _aim)
    bow.matrix.copy(_m)
    pool.string(bow, _nock)
    pool.arrow(arrowMatrix(_a.copy(_aim).multiplyScalar(ARROW_M * s).add(_nock), _aim, _w, s), hers)
  }

  /** An arrow in the fist by its nock, the way the hand points. */
  _inHand(p, q, scale) {
    _d.copy(GRIP_AIM).applyQuaternion(q)
    return arrowMatrix(_a.copy(_d).multiplyScalar(ARROW_M * scale).add(p), _d, _w, scale)
  }

  /** The arrow off, tested from `from`: the nock, so that a wall between it and the tip stops it there. */
  _loose(power, nock, aim, s, w, from = nock) {
    _a.copy(aim).multiplyScalar(ARROW_M * s).add(nock)
    w.shoot({ id: newId(), x: _a.x, y: _a.y, z: _a.z, dx: aim.x, dy: aim.y, dz: aim.z, power }, from)
    w.sound('loose', nock, power)
    this._set(NONE, w)
  }

  /** The arrow let go of in her hand `key`, unshot. */
  _fall(key, w) {
    w.handAt(key, _hand, _qb)
    _d.copy(GRIP_AIM).applyQuaternion(_qb)
    _a.copy(_d).multiplyScalar(ARROW_M * w.scale).add(_hand)
    w.shoot({ id: newId(), x: _a.x, y: _a.y, z: _a.z, dx: _d.x, dy: _d.y, dz: _d.z, power: 0 }, _hand)
    this._set(NONE, w)
  }

  _peer(dt, p) {
    const { pool } = this
    const bow = pool.bows.find((b) => b.rec === p.bow)
    const desk = p.side === 2
    // A desktop peer's one hand is drawn at the right.
    const side = desk || p.side === 1 ? -1 : 1
    pool.quiver(quiverMatrix(p.eye, this.yaws.get(p.id), side, p.scale, _m))
    if (bow === undefined) return
    if (p.bow.arrow !== NOCKED) this.deskPulls.delete(p.id)
    if (p.bow.arrow === NONE) return
    if (desk) {
      const t = (this.deskPulls.get(p.id) ?? 0) + dt
      this.deskPulls.set(p.id, t)
      this._pullAlong(bow, this.dir.set(0, 0, -1).applyQuaternion(p.turn), Math.min(1, t / DESK_DRAW_S), false)
      return
    }
    if (!p.handAt(_hand, _qb)) return
    if (p.bow.arrow === IN_HAND) { pool.arrow(this._inHand(_hand, _qb, p.scale), false); return }
    const s = bow.matrix.getMaxScaleOnAxis()
    drawBow(bow.matrix, _hand, pool.brace, _m, _nock, _aim)
    bow.matrix.copy(_m)
    pool.string(bow, _nock)
    pool.arrow(arrowMatrix(_a.copy(_aim).multiplyScalar(ARROW_M * s).add(_nock), _aim, _w, s), false)
  }
}
