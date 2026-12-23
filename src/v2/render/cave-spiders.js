import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { rayRock, gradient } from '../caves/chalk.js'
import { columnAt } from '../caves/props.js'
import { pastMouths } from '../caves/route.js'
import { taken, TOLERANCE_M } from '../taken.js'
import { WALK } from '../walk.js'
import { netsOf } from './stalkers.js'
import { MESH_TIER, STRIDE, GAIT, AMP_EASE_S, REAR_RAD, SINK, TINT_DARK, TINT_BROWN, FLEE_HASTE, STALL_S, bakeLegs } from './spiders.js'

// The cave spiders (design/39-caves.md §10), three breeds of the one spider: giants a couple of metres across on the walls and ceilings of the caverns and chambers, and medium and small ones on the walls and floors of every room but a mouth. They never attack her. Her body within fleeM of one makes it flee, further off than the woods' spiders let her come; one on the move rustles (voices); a torch near a giant stops it, it rears and hisses, then backs away from the light, facing it, until the light is far. Each has HP for the fight (hurt, onDeath), and one under PICK_M across can be picked up (pickAt, take, release), held as the woods' 'spider' (main.js).
//
// The sim steps each spider every TICK_S on the field's own surface (one projection per step) and the draw lerps between steps; a spider further than its breed's awakeM from her eye neither steps nor draws. They are the woods' shipped spider (render/spiders.js), its drawn tier in one InstancedMesh under the cave's torchlight: its legs swing in the vertex shader as the woods' do, it rears by pitching nose-up as theirs do, and a dead one draws its legs in. Nothing is drawn until setAsset.

// Each breed's span across the legs in metres, its HP, whether it walks on floors, and how near her eye it steps and draws.
export const BREEDS = {
  giant: { size: [1.7, 2.7], hp: 20, floor: false, awakeM: 70 },
  medium: { size: [0.45, 0.95], hp: 10, floor: true, awakeM: 30 },
  small: { size: [0.1, 0.3], hp: 5, floor: true, awakeM: 20 },
}
export const SPIDER = {
  // Its crawl per metre of its span; a giant backs off a torch at retreatMps; any flees her at the woods' flight pace for its size, up to fleeMps.
  walkPerM: 0.23,
  retreatMps: 1.5,
  fleeMps: 1.5,
  // Her body this near its legs (metres, plus half its span) sets it running, until it is fleeToM off.
  fleeM: 1.5,
  fleeToM: 5,
  // A moving spider rustles (the woods' crawl) once every rustleS at a walk, twice as often in flight, and once as it takes fright.
  rustleS: 1.6,
  // A torch this near (metres, world) makes a giant hiss; it stops retreating once every torch is calmM away.
  hissM: 6,
  calmM: 9,
  hissS: 0.8,
  pauseS: [1.5, 5],
  deathS: 2.5,
  giants: 20,
  // Room for this many she lets go besides the seated ones.
  spare: 16,
  // Crawlers seated per square metre of a room's plan: a cave seats about 400.
  perM2: { medium: 0.001, small: 0.003 },
}
// A spider under this span (metres) is small enough to pick up.
export const PICK_M = 1
// The taken registry's kind for a seated spider picked up, keyed by the place it was seated.
export const TAKEN = 'spider:cave'
// Spiders step this often; the draw lerps between steps.
export const TICK_S = 0.15
// The multiplier on the shipped map: SHADE of the darkest, brownest wood spider's tint (TINT_DARK, TINT_BROWN).
export const SHADE = 0.35
export const TINT = [1, 1 - TINT_BROWN.g, 1 - TINT_BROWN.b].map((c) => c * TINT_DARK * SHADE)

// The step's lift off the rock, its seating tolerance and its slack over its length scale with the spider's span, up to a metre.
const LIFT_M = 0.1
const SEAT_F = 0.02
const GONE_M = 0.35
const REACH_M = 1.5
const FLOOR_NY = 0.6
const STUCK_TURNS = 6
// A stepping spider reads the rock's normal across this share of its span: the 2 cm gradient follows roughness a giant straddles, and on a knob flips it about in place.
const NORMAL_F = 0.15
// A giant is seated only where there is this much open air off the wall, along its normal.
const ROOM_M = 1.2
// A flight that gains less than this share of its pace on her for STALL_S is cornered, and calms.
const STALL_FRAC = 0.25

class Spider {
  constructor(id, breed, x, y, z, n, rand, home) {
    this.id = id
    this.breed = breed
    const [lo, hi] = BREEDS[breed].size
    this.size = lo + (hi - lo) * rand()
    this.p = [x, y, z]
    this.prev = [x, y, z]
    this.n = n
    this.prevN = [...n]
    // Heading in the tangent plane, and the way the body faces (differs from the heading while backing away).
    const a = rand() * Math.PI * 2
    this.h = tangent(n, [Math.cos(a), 0.3 * Math.sin(a * 2), Math.sin(a)], [1, 0, 0])
    this.face = [...this.h]
    this.state = 'wander'
    this.until = 0
    this.clock = rand() * TICK_S
    this.phase = rand() * Math.PI * 2
    this.amp = 0
    this.rear = 0
    this.curl = 0
    // Where it was last drawn, in the cave's group; null before it has been.
    this.frame = null
    this.hp = BREEDS[breed].hp
    this.turns = 0
    this.rand = rand
    // The gait it is crawling at (STRIDE's walk or run) and its pace, clip null while it is still.
    this.clip = null
    this.mps = 0
    // Whether her body was within flight range last step; fleeing, how far off her it last gained ground and the seconds since.
    this.near = false
    this.from = 0
    this.stall = 0
    // [x, z] it was seated at, which TAKEN records it by; null for one she let go.
    this.home = home
    this.deadFor = 0
    this.rustle = ((id * 0.618) % 1) * SPIDER.rustleS
  }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l < 1e-9 ? null : [v[0] / l, v[1] / l, v[2] / l] }
const scaleOf = (size) => Math.min(1, size)

/** `want` projected into the plane normal to `n`, unit; `fallback` projected the same way if `want` lies along n. */
export function tangent(n, want, fallback) {
  for (const w of [want, fallback, [0, 0, 1], [1, 0, 0]]) {
    const k = dot(w, n)
    const t = norm([w[0] - n[0] * k, w[1] - n[1] * k, w[2] - n[2] * k])
    if (t !== null) return t
  }
  throw new Error('tangent: no direction in the plane')
}

/** (x, y, z) walked down the field's gradient onto the surface to within `tol`, up to 8 Newton steps (the field is no true distance, so a step lands short): into `out`, the unit gradient into `g`; false if it meets no surface within REACH_M. */
export function seat(f, x, y, z, out, g, tol) {
  if (f.at(x, y, z) < -REACH_M * 2) return false
  for (let i = 0; i < 8; i++) {
    const v = f.at(x, y, z)
    if (Math.abs(v) < tol) { out[0] = x; out[1] = y; out[2] = z; return gradient(f, x, y, z, g) > 0 }
    const len = gradient(f, x, y, z, g)
    if (len === 0) return false
    const k = Math.max(-REACH_M, Math.min(REACH_M, v / len))
    x -= g[0] * k; y -= g[1] * k; z -= g[2] * k
  }
  return false
}

/** The field's unit gradient at `p` by central differences `e` apart, into `g`; false where it is flat. */
function normalAt(f, p, e, g) {
  g[0] = f.at(p[0] + e, p[1], p[2]) - f.at(p[0] - e, p[1], p[2])
  g[1] = f.at(p[0], p[1] + e, p[2]) - f.at(p[0], p[1] - e, p[2])
  g[2] = f.at(p[0], p[1], p[2] + e) - f.at(p[0], p[1], p[2] - e)
  const l = Math.hypot(g[0], g[1], g[2])
  if (l < 1e-9) return false
  g[0] /= l; g[1] /= l; g[2] /= l
  return true
}

/** Whether cave-local `p` is under a pool's surface or within 0.2 m over it. */
export function wet(plan, p) {
  for (const b of plan.waters) {
    if (p[0] < b.x0 || p[0] > b.x1 || p[2] < b.z0 || p[2] > b.z1) continue
    const level = b.levelAt(p[0], p[2])
    if (level !== null && p[1] < level + 0.2) return true
  }
  return false
}

/** The point a share `u` of the way out from node `n`'s middle at angle `a`, in its own ellipse: [x, z]. */
export function inNode(n, a, u) {
  const lx = Math.cos(a) * u * n.rx, lz = Math.sin(a) * u * n.rz, c = Math.cos(n.rot), s = Math.sin(n.rot)
  return [n.x + lx * c - lz * s, n.z + lx * s + lz * c]
}

/** Where the plan seats giants: [{ x, y, z, nx, ny, nz }] on dry walls and ceilings of its caverns (0 to 2) and one in five chambers, past MOUTH_CLEAR_M in, cave-local; deterministic from the seed. */
export function spiderHomes(plan) {
  const { graph, field, seed } = plan
  const rand = mulberry32((seed ^ 0x51d3) >>> 0)
  const { net } = netsOf(plan)
  const out = []
  for (const n of graph.nodes) {
    if (n.kind !== 'cavern' && n.kind !== 'chamber') continue
    const count = n.kind === 'cavern' ? Math.floor(rand() * 3) : rand() < 0.2 ? 1 : 0
    for (let k = 0; k < count && out.length < SPIDER.giants; k++) {
      for (let tries = 0; tries < 30; tries++) {
        const a = rand() * Math.PI * 2, u = Math.sqrt(rand()) * 0.7
        const [x, z] = inNode(n, a, u)
        const col = columnAt(field, x, z, n.y + 1)
        if (col === null) continue
        const el = (rand() - 0.2) * 1.4
        const dx = Math.cos(a) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(a) * Math.cos(el)
        const hit = [0, 0, 0]
        if (!rayRock(field, x, col.floor + 1 + rand() * (col.roof - col.floor - 1.5), z, dx, dy, dz, 40, hit)) continue
        const g = [0, 0, 0]
        if (Math.abs(field.at(hit[0], hit[1], hit[2])) > 0.35 || gradient(field, hit[0], hit[1], hit[2], g) === 0) continue
        const nrm = [-g[0], -g[1], -g[2]]
        if (nrm[1] > FLOOR_NY || wet(plan, hit) || field.at(hit[0] + nrm[0] * ROOM_M, hit[1] + nrm[1] * ROOM_M, hit[2] + nrm[2] * ROOM_M) >= 0 || !pastMouths(plan, net, hit[0], hit[1], hit[2])) continue
        out.push({ x: hit[0], y: hit[1], z: hit[2], nx: nrm[0], ny: nrm[1], nz: nrm[2] })
        break
      }
    }
  }
  return out
}

/** Where the plan seats the medium and small crawlers: [{ breed, x, y, z, nx, ny, nz }] on the floors (three in five) and walls of every room but a mouth, dry, past MOUTH_CLEAR_M in, cave-local; deterministic from the seed. */
export function crawlerHomes(plan) {
  const { graph, field, seed } = plan
  const rand = mulberry32((seed ^ 0x7c19) >>> 0)
  const { net } = netsOf(plan)
  const out = []
  const at = [0, 0, 0], g = [0, 0, 0], hit = [0, 0, 0]
  for (const n of graph.nodes) {
    if (n.kind === 'mouth') continue
    for (const breed of ['medium', 'small']) {
      const want = Math.floor(Math.PI * n.rx * n.rz * SPIDER.perM2[breed] + rand())
      const tol = SEAT_F * scaleOf(BREEDS[breed].size[0])
      for (let k = 0; k < want; k++) {
        for (let tries = 0; tries < 20; tries++) {
          const a = rand() * Math.PI * 2
          const [x, z] = inNode(n, a, Math.sqrt(rand()) * 0.8)
          const col = columnAt(field, x, z, n.y + 1)
          if (col === null) continue
          if (rand() < 0.6) {
            if (!seat(field, x, col.floor + 0.05, z, at, g, tol)) continue
          } else if (!rayRock(field, x, col.floor + 0.2 + rand() * 1.2, z, Math.cos(a), 0, Math.sin(a), 30, hit) || !seat(field, hit[0], hit[1], hit[2], at, g, tol)) continue
          if (-g[1] < -0.3 || wet(plan, at) || field.at(at[0] - g[0] * 0.4, at[1] - g[1] * 0.4, at[2] - g[2] * 0.4) >= 0 || !pastMouths(plan, net, at[0], at[1], at[2])) continue
          out.push({ breed, x: at[0], y: at[1], z: at[2], nx: -g[0], ny: -g[1], nz: -g[2] })
          break
        }
      }
    }
  }
  return out
}

// The woods' leg swing (render/spiders.js) on the shipped tier, forward -Z; `iPose` is per instance (phase, amplitude, curl), and a dead spider's legs draw in under it by its curl.
const VERT = /* glsl */ `
attribute vec2 aLeg;
attribute vec3 iPose;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNrm;
void main() {
  vec3 p = position;
  float legAt = iPose.x + aLeg.x;
  float legSwing = aLeg.y * iPose.y;
  p.z -= legSwing * sin(legAt);
  p.y += 0.5 * legSwing * max(0.0, cos(legAt));
  p.xz -= p.xz * (0.6 * iPose.z * aLeg.y);
  p.y += 0.3 * iPose.z * aLeg.y;
  vUv = uv;
  vec4 w = modelMatrix * (instanceMatrix * vec4(p, 1.0));
  mat3 m = mat3(instanceMatrix);
  vNrm = normalize(mat3(modelMatrix) * (m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])))));
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const fragment = (common) => /* glsl */ `
${common}
uniform sampler2D uMap;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNrm;
void main() {
  vec3 albedo = texture2D(uMap, vUv).rgb * vec3(${TINT.map((c) => c.toFixed(4)).join(', ')});
  vec3 c = albedo * max(caveTorch(vPos, normalize(vNrm)), vec3(uLitFloor));
  gl_FragColor = vec4(caveFog(c, vPos), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const _m = new THREE.Matrix4()
const _x = new THREE.Vector3()
const _y = new THREE.Vector3()
const _z = new THREE.Vector3()

export class CaveSpiders {
  /** `group` is the cave room's group (at height `oy`), `uniforms` its shared cave uniforms, `common` its torch and fog GLSL, `plan` from planCave. A seated spider she has taken (TAKEN) is not seated again. */
  constructor(group, uniforms, common, plan, oy) {
    this.group = group
    this.plan = plan
    this.oy = oy
    this.field = plan.field
    /** Called (spider) as a giant starts to hiss; its world position is in list(). Set by the caller. */
    this.onHiss = null
    /** Called (spider) once when one's HP runs out: the spider freezes curled until remove(id), or goes by itself after deathS if this is null. */
    this.onDeath = null
    const seated = [...spiderHomes(plan).map((h) => ({ ...h, breed: 'giant' })), ...crawlerHomes(plan)]
    this.spiders = []
    seated.forEach((h, i) => {
      if (!taken.has(TAKEN, h.x, h.z)) this.spiders.push(new Spider(i, h.breed, h.x, h.y, h.z, [h.nx, h.ny, h.nz], mulberry32((plan.seed * 7919 + i) >>> 0), [h.x, h.z]))
    })
    this.nextId = seated.length
    this.cap = seated.length + SPIDER.spare
    // Her body this step, cave-local: the axis of her capsule, feet to eye.
    this.body = { x: 0, lo: 0, hi: 0, z: 0 }
    this.geometry = null
    this.tris = 0
    // The shipped spider's span and height in its own units, from setAsset.
    this.span = 1
    this.bodyH = 0
    this.pose = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3)
    this.pose.setUsage(THREE.DynamicDrawUsage)
    this.material = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uMap: { value: null } }, vertexShader: VERT, fragmentShader: fragment(common) })
    this.mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), this.material, this.cap)
    this.mesh.name = 'cave-spiders'
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.count = 0
    group.add(this.mesh)
    this.now = 0
    // Rustles since voices() last drained them: { x, y, z } world and the spider's size.
    this.said = []
  }

  /** The rustles since the last call, for the ear (audio/ambience.js, a voiced layer under RULES.caveSpider): bigger spiders deeper and louder. */
  voices(into) {
    for (const r of this.said) into.push({ sound: 'crawl', x: r.x, y: r.y, z: r.z, rate: Math.min(1.8, Math.max(0.6, (0.5 / r.size) ** 0.25)), gain: Math.min(2.5, Math.sqrt(r.size / 0.5)) })
    this.said.length = 0
    return into
  }

  _rustle(s) {
    this.said.push({ x: s.p[0], y: s.p[1] + this.oy, z: s.p[2], size: s.size })
    // Jittered off its id and the clock, not s.rand(), whose draws steer its crawl.
    s.rustle = SPIDER.rustleS * (0.8 + 0.4 * ((s.id * 0.618 + this.now * 0.37) % 1))
  }

  /** The shipped spider (render/spiders.js shippedSpider): its drawn tier copied, legs baked, onto the mesh. The woods hold the tier itself, with their own per-instance attributes on it. */
  setAsset(asset) {
    if (asset.tiers.length <= MESH_TIER) throw new Error(`CaveSpiders.setAsset: at least ${MESH_TIER + 1} tiers, got ${asset.tiers.length}`)
    const box = new THREE.Box3().setFromBufferAttribute(asset.tiers[0].getAttribute('position'))
    this.span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z)
    this.bodyH = box.max.y - box.min.y
    const geo = asset.tiers[MESH_TIER].clone()
    if (bakeLegs(geo, asset.skeleton) === 0) throw new Error(`CaveSpiders.setAsset: tier ${MESH_TIER} has no vertex on a Leg bone`)
    for (const name of ['skinIndex', 'skinWeight', 'aGait']) geo.deleteAttribute(name)
    geo.setAttribute('iPose', this.pose)
    this.geometry = geo
    this.tris = (geo.index === null ? geo.getAttribute('position').count : geo.index.count) / 3
    this.mesh.geometry.dispose()
    this.mesh.geometry = geo
    this.material.uniforms.uMap.value = asset.map
    this.mesh.visible = true
  }

  /** Each spider with its world position: [{ id, breed, x, y, z, hp, maxHp, state, size }], size its span in metres. */
  list() {
    return this.spiders.map((s) => ({ id: s.id, breed: s.breed, x: s.p[0], y: s.p[1] + this.oy, z: s.p[2], hp: s.hp, maxHp: BREEDS[s.breed].hp, state: s.state, size: s.size }))
  }

  /** `amount` off spider `id`'s HP. Returns { hp, dead }; the death hook fires the once. */
  hurt(id, amount) {
    const s = this.spiders.find((q) => q.id === id)
    if (s === undefined) throw new Error(`CaveSpiders: no spider ${id}`)
    if (s.state === 'dead') return { hp: 0, dead: true }
    s.hp = Math.max(0, s.hp - amount)
    if (s.hp === 0) {
      s.state = 'dead'
      s.deadFor = 0
      s.rear = 0
      s.clip = null
      if (this.onDeath !== null) this.onDeath(s)
    }
    return { hp: s.hp, dead: s.hp === 0 }
  }

  remove(id) {
    const i = this.spiders.findIndex((q) => q.id === id)
    if (i === -1) throw new Error(`CaveSpiders: no spider ${id}`)
    this.spiders.splice(i, 1)
  }

  /** The live spider under PICK_M across nearest a hand at (x, y, z) world whose body -- a ball of its own span -- is within `reach`: `{ dist, s, size, cave }` for take(), or null. */
  pickAt(x, y, z, reach) {
    const ly = y - this.oy
    let best = null
    let bestD = reach
    for (const s of this.spiders) {
      if (s.state === 'dead' || s.size >= PICK_M) continue
      const d = Math.hypot(s.p[0] - x, s.p[1] - ly, s.p[2] - z) - s.size * 0.5
      if (d < bestD) { bestD = d; best = { dist: Math.max(0, d), s, size: s.size, cave: true, x: s.p[0], y: s.p[1] + this.oy, z: s.p[2] } }
    }
    return best
  }

  /** The spider of a pickAt() hit off the rock, its seat recorded under TAKEN so the cave never seats it again; returns the spider. */
  take(hit) {
    const i = this.spiders.indexOf(hit.s)
    if (i < 0) throw new Error(`CaveSpiders.take: spider ${hit.s.id} is not here`)
    this.spiders.splice(i, 1)
    if (hit.s.home !== null) taken.add(TAKEN, hit.s.home[0], hit.s.home[1])
    return hit.s
  }

  /** A peer took the spider seated at (x, z): gone here too, if it is in this cave. For hands-net.js. */
  evict(key, x, z) {
    if (key !== TAKEN) return false
    const i = this.spiders.findIndex((s) => s.home !== null && Math.abs(s.home[0] - x) < TOLERANCE_M && Math.abs(s.home[1] - z) < TOLERANCE_M)
    if (i < 0) return false
    this.spiders.splice(i, 1)
    taken.add(TAKEN, x, z)
    return true
  }

  /** A spider record (render/spiders.js record) let go at (x, y, z) world: seated on the rock under it, a medium or a small one by its size, and off in flight from her. False when the room is full or the rock under it is far or wet, and hands.js drops it as a thing. */
  release(rec, x, y, z) {
    if (rec.kind !== 'spider') throw new Error(`CaveSpiders.release: not a spider, ${rec.kind}`)
    if (!(rec.size < PICK_M)) throw new Error(`CaveSpiders.release: a spider ${rec.size} m across was never held`)
    if (this.spiders.length >= this.cap) return false
    const col = columnAt(this.field, x, z, y - this.oy + 0.1)
    if (col === null) return false
    const out = [0, 0, 0], g = [0, 0, 0], r = scaleOf(rec.size)
    if (!seat(this.field, x, col.floor + LIFT_M * r, z, out, g, SEAT_F * r) || wet(this.plan, out)) return false
    const id = this.nextId++
    const s = new Spider(id, rec.size >= BREEDS.medium.size[0] ? 'medium' : 'small', out[0], out[1], out[2], [-g[0], -g[1], -g[2]], mulberry32((this.plan.seed * 7919 + id) >>> 0), null)
    s.size = rec.size
    this._flee(s, 0)
    this.spiders.push(s)
    return true
  }

  /** `dt` seconds on; `eye` her eye in world metres and `feet` the world height of her feet; `lights` the torch uniform (Vector4s: world xyz, strength w). */
  update(dt, eye, lights, feet) {
    if (!(feet <= eye.y)) throw new Error(`CaveSpiders.update: her feet must be under her eye, got feet ${feet} and eye ${eye.y}`)
    this.now += dt
    const ex = eye.x, ey = eye.y - this.oy, ez = eye.z
    this.body.x = ex; this.body.lo = feet - this.oy; this.body.hi = ey; this.body.z = ez
    let gone = false
    for (const s of this.spiders) {
      if (s.state === 'dead') {
        s.deadFor += dt
        s.curl = Math.min(1, s.curl + dt * 2.5)
        if (this.onDeath === null && s.deadFor > SPIDER.deathS) gone = true
        continue
      }
      const awake = BREEDS[s.breed].awakeM
      if ((s.p[0] - ex) ** 2 + (s.p[1] - ey) ** 2 + (s.p[2] - ez) ** 2 <= awake * awake) {
        s.clock += dt
        while (s.clock >= TICK_S) { s.clock -= TICK_S; this._step(s, TICK_S, lights) }
      }
    }
    if (gone) this.spiders = this.spiders.filter((s) => s.state !== 'dead' || s.deadFor <= SPIDER.deathS)
    this._draw(ex, ey, ez, dt)
  }

  _threat(s, lights) {
    let best = null, bd = Infinity
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i]
      if (l.w <= 0.05) continue
      const d = Math.hypot(l.x - (s.p[0]), l.y - (s.p[1] + this.oy), l.z - s.p[2])
      if (d < bd) { bd = d; best = l }
    }
    return { light: best, dist: bd }
  }

  /** How far spider `s` is from the surface of her body, as the woods measure it (render/spiders.js _bodyD2, WALK.radius). */
  _bodyDist(s) {
    const b = this.body
    const y = s.p[1] < b.lo ? b.lo : s.p[1] > b.hi ? b.hi : s.p[1]
    return Math.hypot(s.p[0] - b.x, s.p[1] - y, s.p[2] - b.z) - WALK.radius
  }

  /** Off in flight from her body, `from` metres off it. */
  _flee(s, from) {
    this._rustle(s)
    s.state = 'flee'
    s.near = true
    s.from = from
    s.stall = 0
    s.rear = 0
  }

  _step(s, dt, lights) {
    s.prev = [...s.p]
    s.prevN = [...s.n]
    if (s.clip !== null && (s.rustle -= s.clip === 'run' ? 2 * dt : dt) <= 0) this._rustle(s)
    // Her body within fleeM of its legs sets it running; calmed, it does not run again until she has been out of that and come back.
    const bd = this._bodyDist(s), r = s.size / 2
    const close = bd < SPIDER.fleeM + r
    if (close && !s.near && (s.state === 'wander' || s.state === 'pause')) this._flee(s, bd)
    s.near = close
    if (s.state === 'flee') {
      if (bd - s.from > STALL_FRAC * s.mps * dt) { s.from = bd; s.stall = 0 } else s.stall += dt
      if (bd >= SPIDER.fleeToM + r || s.stall >= STALL_S) { s.state = 'wander'; s.clip = null; return }
      const b = this.body
      s.h = tangent(s.n, [s.p[0] - b.x, s.p[1] - Math.min(b.hi, Math.max(b.lo, s.p[1])), s.p[2] - b.z], s.h)
      s.face = s.h
      s.mps = Math.min(SPIDER.fleeMps, FLEE_HASTE * GAIT.run * s.size)
      this._move(s, s.mps * dt, true)
      s.clip = 'run'
      return
    }
    const { light, dist } = s.breed === 'giant' ? this._threat(s, lights) : { light: null, dist: Infinity }
    if ((s.state === 'wander' || s.state === 'pause') && light !== null && dist < SPIDER.hissM) {
      s.state = 'hiss'
      s.until = this.now + SPIDER.hissS
      s.face = tangent(s.n, [light.x - s.p[0], light.y - this.oy - s.p[1], light.z - s.p[2]], s.face)
      s.clip = null
      if (this.onHiss !== null) this.onHiss(s)
    }
    if (s.state === 'hiss') {
      s.rear = Math.min(1, s.rear + dt * 6)
      if (light !== null) s.face = tangent(s.n, [light.x - s.p[0], light.y - this.oy - s.p[1], light.z - s.p[2]], s.face)
      if (this.now >= s.until) s.state = 'retreat'
      s.clip = null
      return
    }
    s.rear = Math.max(0, s.rear - dt * 3)
    if (s.state === 'retreat') {
      if (light === null || dist > SPIDER.calmM) { s.state = 'wander'; s.until = 0; return }
      const away = tangent(s.n, [s.p[0] - light.x, s.p[1] - (light.y - this.oy), s.p[2] - light.z], s.h)
      s.h = away
      s.face = tangent(s.n, [-away[0], -away[1], -away[2]], s.face)
      s.mps = SPIDER.retreatMps
      this._move(s, s.mps * dt, false)
      s.clip = 'run'
      return
    }
    if (s.state === 'pause') {
      s.clip = null
      if (this.now >= s.until) s.state = 'wander'
      return
    }
    // wander: a drift of the heading about the normal, now and then a pause.
    const turn = (s.rand() - 0.5) * 0.25
    const c = Math.cos(turn), sn = Math.sin(turn)
    const side = [s.n[1] * s.h[2] - s.n[2] * s.h[1], s.n[2] * s.h[0] - s.n[0] * s.h[2], s.n[0] * s.h[1] - s.n[1] * s.h[0]]
    s.h = tangent(s.n, [s.h[0] * c + side[0] * sn, s.h[1] * c + side[1] * sn, s.h[2] * c + side[2] * sn], s.h)
    s.face = s.h
    if (s.rand() < 0.03) { s.state = 'pause'; s.until = this.now + SPIDER.pauseS[0] + (SPIDER.pauseS[1] - SPIDER.pauseS[0]) * s.rand(); s.clip = null; return }
    s.mps = SPIDER.walkPerM * s.size
    this._move(s, s.mps * dt, true)
    s.clip = 'walk'
  }

  /** One step of `dist` along the heading, re-seated on the rock. A step that finds no wall, a floor where its breed keeps off them, or water, or lands under 0.3 of its length (a concave crease reseats a step short) or over its slack past it, is retried at a new heading, up to 5 times; STUCK_TURNS failed steps in a row sit a wanderer down. */
  _move(s, dist, steerFace) {
    const f = this.field
    const out = [0, 0, 0], g = [0, 0, 0]
    const r = scaleOf(s.size), lift = LIFT_M * r, floor = BREEDS[s.breed].floor
    for (let attempt = 0; attempt < 5; attempt++) {
      const cx = s.p[0] + s.h[0] * dist + s.n[0] * lift, cy = s.p[1] + s.h[1] * dist + s.n[1] * lift, cz = s.p[2] + s.h[2] * dist + s.n[2] * lift
      if (seat(f, cx, cy, cz, out, g, SEAT_F * r) && normalAt(f, out, NORMAL_F * s.size, g)) {
        const nn = [-g[0], -g[1], -g[2]]
        const gone = Math.hypot(out[0] - s.p[0], out[1] - s.p[1], out[2] - s.p[2])
        if ((floor || nn[1] <= FLOOR_NY) && dot(nn, s.n) > -0.3 && gone > dist * 0.3 && gone < dist + GONE_M * r && !wet(this.plan, out)) {
          s.p = [out[0], out[1], out[2]]
          s.n = nn
          s.h = tangent(nn, s.h, s.face)
          if (steerFace) s.face = s.h
          s.turns = 0
          return
        }
      }
      const a = (s.rand() < 0.5 ? 1 : -1) * (1.2 + s.rand() * 1.5)
      const c = Math.cos(a), sn = Math.sin(a)
      const side = [s.n[1] * s.h[2] - s.n[2] * s.h[1], s.n[2] * s.h[0] - s.n[0] * s.h[2], s.n[0] * s.h[1] - s.n[1] * s.h[0]]
      s.h = tangent(s.n, [s.h[0] * c + side[0] * sn, s.h[1] * c + side[1] * sn, s.h[2] * c + side[2] * sn], s.h)
      if (steerFace) s.face = s.h
    }
    if (++s.turns >= STUCK_TURNS && s.state === 'wander') { s.turns = 0; s.state = 'pause'; s.until = this.now + SPIDER.pauseS[0] }
  }

  _draw(ex, ey, ez, dt) {
    if (this.geometry === null) return
    const arr = this.pose.array
    let n = 0
    for (const s of this.spiders) {
      const awake = BREEDS[s.breed].awakeM
      if ((s.p[0] - ex) ** 2 + (s.p[1] - ey) ** 2 + (s.p[2] - ez) ** 2 > awake * awake) continue
      const k = s.size / this.span
      // The legs run one cycle a stride, as the woods' do, so the feet hold the rock.
      if (s.clip !== null) s.phase = (s.phase + (Math.PI * 2 * s.mps * dt) / (STRIDE[s.clip] * k)) % (Math.PI * 2)
      s.amp += ((s.clip === null ? 0 : STRIDE[s.clip] / 2) - s.amp) * Math.min(1, dt / AMP_EASE_S)
      const a = Math.min(1, s.clock / TICK_S)
      const x = s.prev[0] + (s.p[0] - s.prev[0]) * a, y = s.prev[1] + (s.p[1] - s.prev[1]) * a, z = s.prev[2] + (s.p[2] - s.prev[2]) * a
      const nn = norm([s.prevN[0] + (s.n[0] - s.prevN[0]) * a, s.prevN[1] + (s.n[1] - s.prevN[1]) * a, s.prevN[2] + (s.n[2] - s.prevN[2]) * a]) ?? s.n
      const fz = tangent(nn, s.face, s.h)
      // Local +Y along the normal, local -Z along the way it faces; a rearing spider pitches both back about its local X by REAR_RAD.
      _y.set(nn[0], nn[1], nn[2])
      _z.set(-fz[0], -fz[1], -fz[2])
      if (s.rear > 0) {
        const r = REAR_RAD * s.rear, c = Math.cos(r), sn = Math.sin(r)
        const zx = _z.x * c - _y.x * sn, zy = _z.y * c - _y.y * sn, zz = _z.z * c - _y.z * sn
        _y.set(_y.x * c + _z.x * sn, _y.y * c + _z.y * sn, _y.z * c + _z.z * sn)
        _z.set(zx, zy, zz)
      }
      _x.crossVectors(_y, _z)
      const sink = SINK * this.bodyH * k
      _m.set(
        _x.x * k, _y.x * k, _z.x * k, x - nn[0] * sink,
        _x.y * k, _y.y * k, _z.y * k, y - nn[1] * sink,
        _x.z * k, _y.z * k, _z.z * k, z - nn[2] * sink,
        0, 0, 0, 1,
      )
      this.mesh.setMatrixAt(n, _m)
      s.frame ??= new THREE.Matrix4()
      s.frame.copy(_m)
      arr[n * 3] = s.phase
      arr[n * 3 + 1] = s.amp
      arr[n * 3 + 2] = s.curl
      n++
    }
    this.mesh.count = n
    this.mesh.instanceMatrix.needsUpdate = true
    this.pose.needsUpdate = true
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.mesh.dispose()
  }
}
