import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { rayRock, gradient } from '../caves/chalk.js'
import { columnAt } from '../caves/props.js'
import { MESH_TIER, STRIDE, AMP_EASE_S, REAR_RAD, SINK, TINT_DARK, TINT_BROWN, bakeLegs } from './spiders.js'

// The giant cave spiders (design/39-caves.md §10): body-length-a-metre crawlers on the walls and ceilings of the caverns and chambers. They never attack her. A torch near one stops it, it rears and hisses, then backs away from the light, facing it, until the light is far. Each has HP for the fight (hurt, onDeath).
//
// The sim steps each spider every TICK_S on the field's own surface (one projection per step) and the draw lerps between steps; spiders further than SLEEP_M from her eye do not step. They are the woods' shipped spider (render/spiders.js), its drawn tier in one InstancedMesh under the cave's torchlight: its legs swing in the vertex shader as the woods' do, it rears by pitching nose-up as theirs do, and a dead one draws its legs in. Nothing is drawn until setAsset.

export const SPIDER = {
  hp: 20,
  // Its span across the legs over SPAN_M.
  size: [0.8, 1.3],
  walkMps: 0.5,
  retreatMps: 1.5,
  // A torch this near (metres, world) makes one hiss; it stops retreating once every torch is CALM_M away.
  hissM: 6,
  calmM: 9,
  hissS: 0.8,
  pauseS: [1.5, 5],
  deathS: 2.5,
  max: 40,
  sleepM: 70,
  drawM: 70,
  // Not within this many metres of a mouth as the crow flies; nodes this big (rx) take 1 to 3, chambers 0 to 1.
  mouthM: 50,
}
// A spider of size 1 is this many metres across its legs.
export const SPAN_M = 2.1
// Spiders step this often; the draw lerps between steps.
export const TICK_S = 0.15
// The multiplier on the shipped map: SHADE of the darkest, brownest wood spider's tint (TINT_DARK, TINT_BROWN).
export const SHADE = 0.35
export const TINT = [1, 1 - TINT_BROWN.g, 1 - TINT_BROWN.b].map((c) => c * TINT_DARK * SHADE)
const GAIT_MPS = { walk: SPIDER.walkMps, run: SPIDER.retreatMps }

const LIFT_M = 0.1
const REACH_M = 1.5
const FLOOR_NY = 0.6
const STUCK_TURNS = 6
// A spider is seated only where there is this much open air off the wall, along its normal.
const ROOM_M = 1.2
// A seated point's field value is within this of the surface.
const SEAT_F = 0.02
// A step lands between half its length and this far from where it started.
const GONE_MAX = 0.35

class Spider {
  constructor(id, x, y, z, n, rand) {
    this.id = id
    this.size = SPIDER.size[0] + (SPIDER.size[1] - SPIDER.size[0]) * rand()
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
    this.hp = SPIDER.hp
    this.turns = 0
    this.rand = rand
    // The gait it is crawling at (STRIDE's walk or run), null while it is still.
    this.clip = null
    this.deadFor = 0
  }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return l < 1e-9 ? null : [v[0] / l, v[1] / l, v[2] / l] }

/** `want` projected into the plane normal to `n`, unit; `fallback` projected the same way if `want` lies along n. */
function tangent(n, want, fallback) {
  for (const w of [want, fallback, [0, 0, 1], [1, 0, 0]]) {
    const k = dot(w, n)
    const t = norm([w[0] - n[0] * k, w[1] - n[1] * k, w[2] - n[2] * k])
    if (t !== null) return t
  }
  throw new Error('tangent: no direction in the plane')
}

/** (x, y, z) walked down the field's gradient onto the surface, up to 8 Newton steps (the field is no true distance, so a step lands short): into `out`, the unit gradient into `g`; false if it meets no surface within REACH_M. */
function seat(f, x, y, z, out, g) {
  if (f.at(x, y, z) < -REACH_M * 2) return false
  for (let i = 0; i < 8; i++) {
    const v = f.at(x, y, z)
    if (Math.abs(v) < SEAT_F) { out[0] = x; out[1] = y; out[2] = z; return gradient(f, x, y, z, g) > 0 }
    const len = gradient(f, x, y, z, g)
    if (len === 0) return false
    const k = Math.max(-REACH_M, Math.min(REACH_M, v / len))
    x -= g[0] * k; y -= g[1] * k; z -= g[2] * k
  }
  return false
}

/** Where the plan seats spiders: [{ x, y, z, nx, ny, nz }] on walls and ceilings of its caverns and chambers, cave-local; deterministic from the seed. */
export function spiderHomes(plan) {
  const { graph, field, seed } = plan
  const rand = mulberry32((seed ^ 0x51d3) >>> 0)
  const mouths = graph.nodes.filter((n) => n.kind === 'mouth')
  const out = []
  for (const n of graph.nodes) {
    if (n.kind !== 'cavern' && n.kind !== 'chamber') continue
    if (mouths.some((m) => Math.hypot(m.x - n.x, m.z - n.z) < SPIDER.mouthM)) continue
    const count = n.kind === 'cavern' ? 1 + Math.floor(rand() * 3) : rand() < 0.4 ? 1 : 0
    for (let k = 0; k < count && out.length < SPIDER.max; k++) {
      for (let tries = 0; tries < 30; tries++) {
        const a = rand() * Math.PI * 2, u = Math.sqrt(rand()) * 0.7
        const lx = Math.cos(a) * u * n.rx, lz = Math.sin(a) * u * n.rz, c = Math.cos(n.rot), s = Math.sin(n.rot)
        const x = n.x + lx * c - lz * s, z = n.z + lx * s + lz * c
        const col = columnAt(field, x, z, n.y + 1)
        if (col === null) continue
        const el = (rand() - 0.2) * 1.4
        const dx = Math.cos(a) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(a) * Math.cos(el)
        const hit = [0, 0, 0]
        if (!rayRock(field, x, col.floor + 1 + rand() * (col.roof - col.floor - 1.5), z, dx, dy, dz, 40, hit)) continue
        const g = [0, 0, 0]
        if (Math.abs(field.at(hit[0], hit[1], hit[2])) > 0.35 || gradient(field, hit[0], hit[1], hit[2], g) === 0) continue
        const nrm = [-g[0], -g[1], -g[2]]
        if (nrm[1] > FLOOR_NY || field.at(hit[0] + nrm[0] * ROOM_M, hit[1] + nrm[1] * ROOM_M, hit[2] + nrm[2] * ROOM_M) >= 0) continue
        out.push({ x: hit[0], y: hit[1], z: hit[2], nx: nrm[0], ny: nrm[1], nz: nrm[2] })
        break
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
  /** `group` is the cave room's group (at height `oy`), `uniforms` its shared cave uniforms, `common` its torch and fog GLSL, `plan` from planCave. */
  constructor(group, uniforms, common, plan, oy) {
    this.group = group
    this.plan = plan
    this.oy = oy
    this.field = plan.field
    this.rand = mulberry32((plan.seed ^ 0x2f71) >>> 0)
    /** Called (spider) as one starts to hiss; its world position is in list(). Set by the caller. */
    this.onHiss = null
    /** Called (spider) once when one's HP runs out: the spider freezes curled until remove(id), or goes by itself after deathS if this is null. */
    this.onDeath = null
    this.spiders = spiderHomes(plan).map((h, i) => new Spider(i, h.x, h.y, h.z, [h.nx, h.ny, h.nz], mulberry32((plan.seed * 7919 + i) >>> 0)))
    this.geometry = null
    this.tris = 0
    // The shipped spider's span and height in its own units, from setAsset.
    this.span = 1
    this.bodyH = 0
    this.pose = new THREE.InstancedBufferAttribute(new Float32Array(SPIDER.max * 3), 3)
    this.pose.setUsage(THREE.DynamicDrawUsage)
    this.material = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uMap: { value: null } }, vertexShader: VERT, fragmentShader: fragment(common) })
    this.mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), this.material, SPIDER.max)
    this.mesh.name = 'cave-spiders'
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.count = 0
    group.add(this.mesh)
    this.now = 0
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

  /** Each spider with its world position: [{ id, x, y, z, hp, maxHp, state, size }]. */
  list() {
    return this.spiders.map((s) => ({ id: s.id, x: s.p[0], y: s.p[1] + this.oy, z: s.p[2], hp: s.hp, maxHp: SPIDER.hp, state: s.state, size: s.size }))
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

  /** `dt` seconds on; `eye` her eye in world metres; `lights` the torch uniform (Vector4s: world xyz, strength w). */
  update(dt, eye, lights) {
    this.now += dt
    const ex = eye.x, ey = eye.y - this.oy, ez = eye.z
    const live = []
    for (const s of this.spiders) {
      if (s.state === 'dead') {
        s.deadFor += dt
        s.curl = Math.min(1, s.curl + dt * 2.5)
        if (this.onDeath === null && s.deadFor > SPIDER.deathS) { live.push(null); continue }
        live.push(s)
        continue
      }
      const far = (s.p[0] - ex) ** 2 + (s.p[1] - ey) ** 2 + (s.p[2] - ez) ** 2 > SPIDER.sleepM * SPIDER.sleepM
      if (!far) {
        s.clock += dt
        while (s.clock >= TICK_S) { s.clock -= TICK_S; this._step(s, TICK_S, lights) }
      }
      live.push(s)
    }
    if (live.includes(null)) this.spiders = live.filter((s) => s !== null)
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

  _step(s, dt, lights) {
    const { light, dist } = this._threat(s, lights)
    s.prev = [...s.p]
    s.prevN = [...s.n]
    if (s.state === 'wander' || s.state === 'pause') {
      if (light !== null && dist < SPIDER.hissM) {
        s.state = 'hiss'
        s.until = this.now + SPIDER.hissS
        s.face = tangent(s.n, [light.x - s.p[0], light.y - this.oy - s.p[1], light.z - s.p[2]], s.face)
        s.clip = null
        if (this.onHiss !== null) this.onHiss(s)
      }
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
      this._move(s, SPIDER.retreatMps * dt, false)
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
    this._move(s, SPIDER.walkMps * dt, true)
    s.clip = 'walk'
  }

  /** One step of `dist` along the heading, re-seated on the rock. A step that finds no wall, a floor or water, or lands under half its length or over GONE_MAX away, is retried at a new heading, up to 5 times; STUCK_TURNS failed steps in a row sit it down. */
  _move(s, dist, steerFace) {
    const f = this.field
    const out = [0, 0, 0], g = [0, 0, 0]
    for (let attempt = 0; attempt < 5; attempt++) {
      const cx = s.p[0] + s.h[0] * dist + s.n[0] * LIFT_M, cy = s.p[1] + s.h[1] * dist + s.n[1] * LIFT_M, cz = s.p[2] + s.h[2] * dist + s.n[2] * LIFT_M
      if (seat(f, cx, cy, cz, out, g)) {
        const nn = [-g[0], -g[1], -g[2]]
        const gone = Math.hypot(out[0] - s.p[0], out[1] - s.p[1], out[2] - s.p[2])
        if (nn[1] <= FLOOR_NY && dot(nn, s.n) > -0.3 && gone > dist * 0.5 && gone < GONE_MAX && !this._wet(out)) {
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

  _wet(p) {
    for (const b of this.plan.waters) {
      if (p[0] < b.x0 || p[0] > b.x1 || p[2] < b.z0 || p[2] > b.z1) continue
      const level = b.levelAt(p[0], p[2])
      if (level !== null && p[1] < level + 0.2) return true
    }
    return false
  }

  _draw(ex, ey, ez, dt) {
    if (this.geometry === null) return
    const arr = this.pose.array
    let n = 0
    for (const s of this.spiders) {
      if (n === SPIDER.max) break
      const k = (s.size * SPAN_M) / this.span
      // The legs run one cycle a stride, as the woods' do, so the feet hold the rock.
      if (s.clip !== null) s.phase = (s.phase + (Math.PI * 2 * GAIT_MPS[s.clip] * dt) / (STRIDE[s.clip] * k)) % (Math.PI * 2)
      s.amp += ((s.clip === null ? 0 : STRIDE[s.clip] / 2) - s.amp) * Math.min(1, dt / AMP_EASE_S)
      const a = Math.min(1, s.clock / TICK_S)
      const x = s.prev[0] + (s.p[0] - s.prev[0]) * a, y = s.prev[1] + (s.p[1] - s.prev[1]) * a, z = s.prev[2] + (s.p[2] - s.prev[2]) * a
      if ((x - ex) ** 2 + (y - ey) ** 2 + (z - ez) ** 2 > SPIDER.drawM * SPIDER.drawM) continue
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
