// The Eyeless (design/39-caves.md §12): six-legged stalkers (stalkers.js), half as many as the dreapers and thicker the deeper the cave, faster than they are, and full of gems. Its body is a placeholder: thirty flat triangles in one instanced draw, posed whole.

import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { columnAt } from '../caves/props.js'
import { shortest } from '../caves/route.js'
import { GEMS } from '../caves/veins.js'
import { FELL, SINGE, redAt, reddened } from '../singe.js'
import { dreaperHomes } from './dreapers.js'
import { Stalkers, wet, within } from './stalkers.js'

export const EYELESS = {
  heightM: 1.8,
  leashM: 50,
  // Two of them start no nearer than this.
  apartM: 20,
  walkMps: 1.1,
  // After her, she only just outruns it at a desk's 2.9 m/s, and not at all on a headset's 1.45 walk.
  chaseMps: 2.8,
  fleeMps: 3.4,
  seeM: 12,
  eyeM: 1.4,
  // Six sword cuts.
  hp: 6 * SINGE.hp,
  blow: 15,
  swingS: [1.2, 2],
  reachM: 1.5,
  slackM: 0.5,
  alarmS: 0.9,
  recoilS: 0.5,
  fleeS: 8,
  loseS: 8,
  forgetM: 40,
  turnBack: 0.03,
  pause: 0.03,
  pauseS: [2, 6],
  mutterS: [10, 24],
  angryS: [3, 7],
  awakeM: 70,
}
// What it spills: this many lumps of 1 to LUMP_MAX gems, thrown up at SPILL_UP m/s to land SPILL_M off, short of rock and water.
export const LUMPS = 14
export const LUMP_MAX = 3
const SPILL_UP = 2.5
const SPILL_M = [0.3, 1.6]
const SPILL_FROM_M = 0.9
const GRAVITY = 9.8
const FLESH = 0x8f7a70
// Radians: how far it rocks as it walks, rears to cry out, and plunges at her.
const ROCK = 0.07
const REAR = 0.4
const PLUNGE = 0.35

const _pose = { x: 0, y: 0, z: 0, h: 0 }
const _pos = new THREE.Vector3()
const _quat = new THREE.Quaternion()
const _turn = new THREE.Quaternion()
const _scl = new THREE.Vector3(1, 1, 1)
const _mat = new THREE.Matrix4()
const _col = new THREE.Color()
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)

/** Where `plan` puts its Eyeless: [{ at, leash }] as dreaperHomes. Half as many as its dreapers, a point of the dry two-way net twice as likely twice as far in from a mouth by path; deterministic from the seed. */
export function eyelessHomes(plan, net, ways) {
  const rand = mulberry32((plan.seed ^ 0xe7e1e55) >>> 0)
  const deep = depths(plan, net)
  const open = []
  for (let v = 0; v < ways.length; v++) if (ways[v].length > 0 && deep[v] < Infinity) open.push(v)
  const homes = []
  for (let n = Math.round(dreaperHomes(plan, net, ways).length / 2); n > 0 && open.length > 0; n--) {
    let total = 0
    for (const v of open) total += deep[v]
    let pick = rand() * total, i = 0
    while (i < open.length - 1 && (pick -= deep[open[i]]) > 0) i++
    const at = open[i]
    homes.push({ at, leash: within(net, ways, at, EYELESS.leashM) })
    for (let k = open.length - 1; k >= 0; k--) {
      const v = open[k]
      if (Math.hypot(net.x[v] - net.x[at], net.y[v] - net.y[at], net.z[v] - net.z[at]) < EYELESS.apartM) open.splice(k, 1)
    }
  }
  return homes
}

/** Each vertex of `net`'s way in from the nearest mouth, Infinity where there is none. */
export function depths(plan, net) {
  const deep = new Float64Array(net.x.length).fill(Infinity)
  for (const n of plan.graph.nodes) {
    if (n.kind !== 'mouth') continue
    const { cost } = shortest(net, net.nodeV[n.i])
    for (let v = 0; v < deep.length; v++) deep[v] = Math.min(deep[v], cost[v])
  }
  return deep
}

/** Thirty triangles facing +x, feet at y = 0: a sack of a body, a starved head reared over it and six splayed spikes of legs. */
function placeholder() {
  const at = []
  // Corners `a`, `b`, `c` wound to face out from `mid`.
  const tri = (a, b, c, mid) => {
    const ab = b.map((v, i) => v - a[i]), ac = c.map((v, i) => v - a[i])
    const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
    const out = n[0] * (a[0] - mid[0]) + n[1] * (a[1] - mid[1]) + n[2] * (a[2] - mid[2])
    at.push(...a, ...(out > 0 ? [...b, ...c] : [...c, ...b]))
  }
  const body = [-0.2, 0.85, 0], ends = [[-1, 0.95, 0], [0.5, 1.05, 0]], tops = [[-0.3, 1.3, 0], [-0.2, 0.5, 0]], sides = [[-0.2, 0.85, 0.42], [-0.2, 0.85, -0.42]]
  for (const e of ends) for (const t of tops) for (const s of sides) tri(e, t, s, body)
  const neck = [[0.15, 1.1, 0.16], [0.15, 1.1, -0.16], [0.5, 1, 0]], crown = [0.75, EYELESS.heightM, 0]
  const mid = [0.4, 1.25, 0]
  tri(...neck, mid)
  for (let i = 0; i < 3; i++) tri(neck[i], neck[(i + 1) % 3], crown, mid)
  for (const side of [1, -1]) {
    for (const [hip, foot] of [[0.25, 0.9], [-0.2, -0.1], [-0.6, -1.2]]) {
      const ring = [[hip + 0.13, 0.8, side * 0.2], [hip - 0.13, 0.8, side * 0.2], [hip, 1.15, side * 0.28]]
      const tip = [foot, 0, side * 0.95], at3 = [hip, 0.9, side * 0.2]
      for (let i = 0; i < 3; i++) tri(ring[i], ring[(i + 1) % 3], tip, at3)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  geo.computeVertexNormals()
  return geo
}

export class Eyeless extends Stalkers {
  constructor() {
    super('eyeless', EYELESS)
    this.geometry = placeholder()
    this.material = new THREE.MeshLambertMaterial({ color: FLESH })
    this.materials.push(this.material)
    this.mesh = null
    this.spilt = []
  }

  setCave(room) {
    const was = this.plan
    super.setCave(room)
    if (this.plan === was) return
    this.spilt.length = 0
    if (this.mesh !== null) {
      this.mesh.removeFromParent()
      this.mesh.dispose()
      this.mesh = null
    }
    if (this.list.length === 0) return
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.list.length)
    this.mesh.setColorAt(0, _col.set(0xffffff))
    this.mesh.frustumCulled = false
    this.batch.add(this.mesh)
  }

  hurt(id, amount) {
    const d = this.list.find((q) => q.id === id), fell = d !== undefined && d.state !== 'dead'
    const r = super.hurt(id, amount)
    if (fell && r.dead) this._spill(d)
    return r
  }

  /** The gems spilt since the last call: [{ kind, count, x, y, z, vx, vy, vz }], world metres, each about to fly. */
  drainGems() {
    return this.spilt.splice(0)
  }

  _homes(plan, net, ways) {
    return eyelessHomes(plan, net, ways)
  }

  _dress() {
    return { stride: 0 }
  }

  _cry(d, what) {
    if (what === 'dead') this._say(d, 'eyelessGrowl', 'eyelessCry', 0.6)
    else this._say(d, 'eyelessShriek', 'eyelessCry', d.pitch * (what === 'cut' ? 1.15 : 1))
  }

  _utter(d) {
    this._say(d, 'eyelessGrowl', 'eyelessGrowl', d.pitch)
  }

  _spill(d) {
    const y = d.y + SPILL_FROM_M
    const fly = (SPILL_UP + Math.sqrt(SPILL_UP ** 2 + 2 * GRAVITY * SPILL_FROM_M)) / GRAVITY
    for (let i = 0; i < LUMPS; i++) {
      const a = ((i + d.rand()) / LUMPS) * 2 * Math.PI, dx = Math.cos(a), dz = Math.sin(a)
      const want = SPILL_M[0] + (SPILL_M[1] - SPILL_M[0]) * d.rand()
      // A hand's breadth short of what would stop it.
      let far = 0
      while (far < want) {
        const x = d.x + dx * (far + 0.2), z = d.z + dz * (far + 0.2), col = columnAt(this.field, x, z, y)
        if (col === null || Math.abs(col.floor - d.y) > 0.7 || wet(this.plan, x, d.y, z)) break
        far += 0.1
      }
      const mps = far / fly
      this.spilt.push({ kind: GEMS[Math.floor(d.rand() * GEMS.length)], count: 1 + Math.floor(d.rand() * LUMP_MAX), x: d.x, y: y + this.oy, z: d.z, vx: dx * mps, vy: SPILL_UP, vz: dz * mps })
    }
  }

  _draw(dt) {
    if (this.mesh === null) return
    const her = this.her
    let n = 0
    for (const d of this.list) {
      if (d.gone || Math.hypot(d.x - her.x, d.y - her.y, d.z - her.z) > EYELESS.awakeM) continue
      const { x, y, z, h } = this._at(d, _pose)
      d.stride += d.state === 'dead' ? 0 : d.speed * dt * 5
      let pitch = Math.sin(d.stride * 2) * ROCK * 0.5, roll = Math.sin(d.stride) * ROCK, lift = 0
      if (d.state === 'alarm' || d.state === 'recoil') pitch = REAR
      else if (d.state === 'swing') pitch = this.now < d.blowAt ? REAR * 0.5 : -PLUNGE
      else if (d.state === 'dead') {
        // Over onto its back.
        const k = Math.min(1, (this.now - d.deadAt) / FELL.tip)
        pitch = 0
        roll = k * Math.PI
        lift = k * 1.3
      }
      _quat.setFromAxisAngle(Y, h).multiply(_turn.setFromAxisAngle(Z, pitch)).multiply(_turn.setFromAxisAngle(X, roll))
      this.mesh.setMatrixAt(n, _mat.compose(_pos.set(x, y + lift, z), _quat, _scl))
      reddened(_col.set(0xffffff), redAt(d.hurtAt, this.now))
      if (d.state === 'dead') _col.multiplyScalar(Math.max(0, 1 - (this.now - d.deadAt) / FELL.dark))
      this.mesh.setColorAt(n, _col)
      n++
    }
    this.mesh.count = n
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor.needsUpdate = true
  }

  dispose() {
    super.dispose()
    this.geometry.dispose()
  }
}
