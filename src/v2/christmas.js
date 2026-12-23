import { hash32 } from '../sim/score.js'
import THREE from '../three-instance.js'
import { ANGRY_N, GONE, HANGING, Hives, KNOCKED, SLING_M, chase, damageDue, hiveOf, lost, phaseOf, raidDue, raidPrey, smokeOut, smoked, treeKey } from './bees.js'
import { STUMP_H, box, crownTriangles, crownUnder, lean, ornamentIndex, ornamentSeat, parseTreeKey, radiusAt, raisedPlant } from './felling.js'
import { Kettles } from './kettles.js'
import { Bees } from './render/bees.js'
import { Felled } from './render/felled.js'
import { HANGS, Ornaments } from './render/ornaments.js'
import { Ropes } from './render/rope.js'
import { SleighMesh, loadSleighGlb } from './render/sleighs.js'
import { Smoke } from './render/smoke.js'
import { TILE, TRUNK_STRIDE } from './render/trees.js'
import { SWORD } from './singe.js'
import { HITCH, Sleighs, toWorld } from './sleighs.js'
import { strHash } from './talk/speak.js'
import { admiration } from './talk/yule.js'
import { Timber } from './timber.js'
import { chooseHelpers, placeAt } from './town-help.js'
import { BOUGHS_PER_WREATH, WREATH, canMake, doorFor, hangPlace, parseWreathId, wreathData, wreathId } from './wreaths-door.js'

// The Christmas quest in the overworld room (design/50-christmas.md): joins the sleighs, felled trees, ornaments, hives, kettles, wreaths, yeti and
// villagers' help to her hands, the world and the sounds. main.js makes one for the overworld and calls update, then draw, each frame. What each part
// does is in its own module; everything the room must agree on is a lasting entry (lasting.js).

/** Room in the tree pools for trees the players stood up (trees.js plantRoom). */
export const PLANT_ROOM = 48

const PLANT_M = 400
// How new a chop's entry must be to be heard.
const STRUCK_MS = 1500
// Felled draws a tree this long after it joins the forest's pool, which grows it as a card and fades it up to its mesh.
const HANDOVER_MS = 1500
const SCAN_M = 48
const SCAN_SLICES = 8
// How many tree tiles out nearestHive looks.
const SEEK_TILES = 24
const SCAN_S = 0.125
const DRAW_M = { tree: 220, stump: 120, marks: 50, hive: 60, bees: 25, rein: 60 }
const CAPS = { trees: 24, stumps: 128, marks: 256, ropes: 32, bees: 160 }
// A hive needs a trunk this tall to hang from.
const HIVE_TREE_M = 6
const HIVE_HIT_M = 0.45
// Sword marks: how near a trunk is looked for round the blade, and the least time between a click's chops.
const CHOP_NEAR_M = 4
const CLICK_CHOP_S = 0.6
const BLADE_STEPS = 5
const CANDLE_REACH_M = 0.15
// A hold on a tree ends when her own ground moves this far (a walk or a teleport).
const WALKED_M = 0.25
const DESK_PULL_M = 4.5
const BOUGH_REACH_M = 2.6
const TOWN_M = 25
const REMARK_EVERY_S = 20
// How long one wording of a remark stands for everybody's ears.
const SAME_LINE_MS = 30000
const WAX = new THREE.Color(0.78, 0.5, 0.14)
const WAX_FLAT = 0.05
const POT_LIGHT = { up: 0.35, strength: 0.9, reach: 1.6 }
const BAUBLE_R = 0.029

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3()
const _l = new THREE.Vector3(), _r = new THREE.Vector3()
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1)
const IDENTITY = { qx: 0, qy: 0, qz: 0, qw: 1 }

const segmentDistance = (p, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
  const l2 = dx * dx + dy * dy + dz * dz
  const t = l2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / l2))
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y, a.z + dz * t - p.z)
}

export class Christmas {
  /**
   * @param w.scene, w.store (Lasting), w.items, w.cards (LitterCards), w.renderer, w.trees, w.textures (the prop array), w.wildlife, w.snowmen, w.hands
   * @param w.townsfolk     Townsfolk, `w.towns` the town plan's list, `w.doorsNear()` the doors round her `{ key, t, i, x, y, z, nx, nz }`, `w.doorCount(t)` how many a town has
   * @param w.patch         (material, key) => the lighting's vertex patch; `w.patchTree` the trees' own, `w.patchRope` the ropes'
   * @param w.groundAt, w.snowAt, w.topAt(x, z, y), w.wallAt(x, z, y), w.stemAt(x, z, pad)
   * @param w.head, w.feet  () => her head `{ x, y, z, yaw }` and where she stands; `w.handKeys()` the hands she has, `w.handAt(key)` where one is, `w.before()` a toss pose in front of her
   * @param w.me            () => her id in the room; `w.peers` Map id -> { pose }
   * @param w.seconds       () => room seconds
   * @param w.play          (name, { at, gain, rate }) => a sound in the world, or with no `at` at her ear; `w.loop(name)` a LoopVoice or null before the sound is up; `w.unloop(voice)`
   * @param w.pulse         (key, strength, ms); `w.bestow(key, kind)` puts one in her free hand or pack, false with no room for it; `w.harm(hp, why)`
   * @param w.stick         the kind that is a stick or torch; `w.stickTip` its tip in its own frame
   * @param w.remark        (kind, town, person id, roll, vars) => a townsperson says a Yule remark
   */
  constructor(w) {
    this.w = w
    this.me = w.me()
    this.sleighs = new Sleighs({
      store: w.store, playerId: this.me, groundAt: w.groundAt, topAt: w.topAt, wallAt: w.wallAt, stemAt: w.stemAt, snowAt: w.snowAt,
      present: (by) => this._present(by), leadOf: (by, hand) => this._leadOf(by, hand), ownsDeer: (key) => this._ownsDeer(key),
    })
    this.timber = new Timber({ store: w.store, me: this.me, sleighs: this.sleighs, groundAt: w.groundAt, helpers: (key) => this.help.get(key)?.here ?? 0 })
    this.help = new Map()
    this.ornaments = new Ornaments(w.scene, {
      lasting: w.store, items: w.items, cards: w.cards, renderer: w.renderer,
      frameOf: (key, out) => this.timber.trees.get(key)?.data[0] !== 'fall' && this.timber.frameOf(key, out),
    })
    this.kettles = new Kettles(w.store)
    this.shelf = { pickAt: (...a) => this.kettles.pickAt(...a), take: (hit) => { this.kettles.lift(hit.kettle); return w.items.record('candle') } }
    w.items.shelves.add(this.shelf)
    w.items.shelves.add(this.ornaments)

    this.felled = new Felled(w.scene, w.trees, w.textures, w.cards, { capacity: CAPS.trees, stumps: CAPS.stumps, marks: CAPS.marks })
    this.felled.materials.forEach((m, i) => w.patchTree(m, `v2-felled-${i}`))
    this.ropes = new Ropes(CAPS.ropes)
    w.patchRope(this.ropes.material)
    this.bees = new Bees(CAPS.bees)
    this.smoke = new Smoke()
    this.wreaths = []
    w.scene.add(this.ropes.mesh, this.bees.mesh, this.smoke.mesh)
    this.sleighMesh = null
    this.gone = false
    loadSleighGlb().then((a) => {
      if (this.gone) return
      this.sleighMesh = new SleighMesh({ sleighs: this.sleighs, ...a })
      w.patch(this.sleighMesh.mesh.material, 'v2-sleigh')
      w.scene.add(this.sleighMesh.mesh)
    })

    // The wild trees round her that matter: hives by tree key, and the look of each chopped one still standing.
    this.hiveOf = new Hives()
    this.hives = new Map()
    // The middle of each swarm off its hive, by the hive's key.
    this.swarms = new Map()
    // The middle of the raiders out from each hanging hive, and the seconds her torch has smoked each swarm, by the same key.
    this.raids = new Map()
    this.smokedS = new Map()
    this.chopped = new Map()
    this.chopKeys = new Set()
    this.wreathRev = true
    this.off = [
      w.store.on('c', (id, data) => { const key = id.slice(2); if (data === null) { this.chopKeys.delete(key); this.chopped.delete(key) } else { this.chopKeys.add(key); this._struck(id, () => { const at = parseTreeKey(key); return { x: at.x, y: w.groundAt(at.x, at.z) + 1, z: at.z } }, 0.9, 0.85 + Math.random() * 0.2) } }),
      w.store.on('h', (id, data) => { if (data !== null && data[0] !== GONE && data[1] === 1) this._struck(id, () => this._hiveAt(id.slice(2)), 0.5, 1.5) }),
      w.store.on('w', () => { this.wreathRev = true }),
    ]
    this.trunks = new Float32Array(512 * TRUNK_STRIDE)
    this.slice = 0
    this.scanS = 0
    this.felledRev = -1
    this.standRev = -1
    this.planted = new Map()
    this.pooled = new Map()
    this.plantX = Infinity
    this.plantZ = Infinity
    this.stung = 0
    this.stungAt = null
    // Her hold on a tree: { key (hand), dist, y, ox, oz }; each hand's swung edge; crowns by variant for hanging things.
    this.hold = null
    this.edges = new Map()
    this.crowns = new Map()
    this.clickChopAt = -Infinity
    this.remarkedAt = -Infinity
    this.saw = new Map()
    this.yuleAt = new Map()
    this.sled = { snow: null, earth: null }
    this.buzz = null
    this.heardAt = new Map()
    this.yeti = []
  }

  // ---- who pulls a sleigh ------------------------------------------------------

  _ownsDeer(key) {
    const c = this.w.wildlife.byKey.get(key)
    return c !== undefined && c.live?.mode === 'tame' && c.live.by === null
  }

  _present(by) {
    const id = by.slice(2)
    if (by[0] === 'p') return id === this.me || this.w.peers.has(id)
    if (this._ownsDeer(id)) return true
    const sl = this.sleighs.list().find((s) => s.data[7] === by)
    return sl !== undefined && sl.data[0] !== this.me && this.w.peers.has(sl.data[0])
  }

  _leadOf(by, hand) {
    const id = by.slice(2)
    if (by[0] === 'd') {
      const c = this.w.wildlife.byKey.get(id)
      return c === undefined ? null : { x: c.sx, y: c.y + c.size * 0.6, z: c.sz }
    }
    if (id === this.me) return hand === null ? null : this.w.handAt(hand)
    const peer = this.w.peers.get(id)
    return peer === undefined ? null : { x: peer.pose[14], y: peer.pose[15], z: peer.pose[16] }
  }

  // ---- each frame: the world ------------------------------------------------------

  /** `eye` her head, `feet` where she stands; `rayOf(key)` a hand's { origin, dir }; `holding(key)` whether that hand's trigger is still down (always, for the desk). */
  update(dt, { eye, feet, rayOf, holding, torches }) {
    const { w } = this
    const me = w.me()
    if (me !== this.me) { this.me = me; this.sleighs.rename(me); this.timber.rename(me) }
    for (const e of this.sleighs.update(dt)) {
      const sl = this.sleighs.get(e.id)
      if (sl !== null) w.play('frogBoing', { at: sl.d, gain: 0.25 + 0.5 * e.strength })
    }
    for (const e of this.timber.update(dt, this._pull(feet, rayOf, holding))) this._treeEvent(e, eye)
    if (this.timber.grip === null) this.hold = null
    if (this.felledRev !== this.timber.felledRev) {
      this.felledRev = this.timber.felledRev
      w.trees.setFelled(this.timber.trees.keys())
    }
    this._plant(eye)
    this._scan(dt, eye)
    this._swing(dt)
    this._bees(dt, eye, torches)
    this._yeti()
    this._helpers(eye)
    this.ornaments.light(torches, CANDLE_REACH_M)
  }

  /** Where her hold draws the tree, { x, z }, or null. */
  _pull(feet, rayOf, holding) {
    const h = this.hold
    if (h === null || this.timber.grip === null) return null
    const { origin, dir } = rayOf(h.key)
    if (!holding(h.key) || this.w.hands.holding(h.key) !== null || Math.hypot(feet.x - h.ox, feet.z - h.oz) > WALKED_M) {
      this.letGo()
      return null
    }
    // A hand pulls at the end of its ray; the desk's look, having no reach of its own, at the spot it looks at on the tree's level.
    const t = h.key !== 'desk' ? h.dist : dir.y < -0.05 ? Math.min(DESK_PULL_M, (h.y - origin.y) / dir.y) : DESK_PULL_M
    return { x: origin.x + dir.x * t, z: origin.z + dir.z * t }
  }

  letGo() {
    this.hold = null
    this.timber.release()
  }

  _treeEvent(e, eye) {
    const { w } = this
    const at = { x: e.x, y: e.y + 1, z: e.z }
    const big = Math.min(1, box(e.look).length / 15)
    if (e.type === 'crack') {
      // The clips are quiet: these gains put them level with a rockslide.
      w.play('treeFall', { at, gain: 2.6, rate: 1.15 - 0.35 * big, reach: 400 })
      // The forest's answer, late and dull.
      w.play('treeFall', { at, gain: 0.8, rate: 0.75, delay: 0.55, reach: 400 })
    } else if (e.type === 'land') w.play('treeLand', { at, gain: 1 + big, rate: 1 - 0.4 * big, reach: 200 })
    else if (e.type === 'load') w.play('treeLoad', { at, gain: 0.7 })
    else if (e.type === 'sprang') w.play('swoosh', { at, gain: 0.5, rate: 0.8 })
    else if (e.type === 'stood') { w.play('treeLand', { at, gain: 0.5, rate: 0.8 }); this._admire(e.key) }
    if (Math.hypot(e.x - eye.x, e.z - eye.z) < 20 && (e.type === 'land' || e.type === 'stood')) for (const key of ['left', 'right']) w.pulse(key, 0.6, 120)
  }

  /** The standing trees nearest her into the tree pools, the rest out; Felled draws only what is moving or lying. */
  _plant(eye) {
    const moved = Math.hypot(eye.x - this.plantX, eye.z - this.plantZ) > 50
    if (this.standRev === this.timber.standRev && !moved) return
    this.standRev = this.timber.standRev
    this.plantX = eye.x
    this.plantZ = eye.z
    const near = []
    for (const t of this.timber.trees.values()) {
      if (!t.still) continue
      const d = Math.hypot(t.pose.x - eye.x, t.pose.z - eye.z)
      if (d < PLANT_M) near.push({ t, d })
    }
    near.sort((a, b) => a.d - b.d)
    const want = new Map(near.slice(0, PLANT_ROOM).map(({ t }) => [`${t.key}@${t.pose.x.toFixed(3)},${t.pose.z.toFixed(3)}`, t]))
    const out = []
    for (const [k, p] of this.planted) if (!want.has(k)) { out.push(p.plant); this.planted.delete(k) }
    if (out.length > 0) this.w.trees.unplant(out)
    const add = []
    for (const [k, t] of want) {
      if (this.planted.has(k)) continue
      const plant = raisedPlant(t.look, t.pose.x, t.pose.z, t.look.yaw)
      this.planted.set(k, { plant, at: performance.now() })
      add.push(plant)
    }
    if (add.length > 0) this.w.trees.plant(add)
    this.pooled = new Map([...want].map(([k, t]) => [t, this.planted.get(k).at]))
  }

  // ---- the trees round her ------------------------------------------------------

  _trunk(o) {
    const b = this.trunks
    const x = b[o], z = b[o + 2]
    return { key: treeKey(x, z), x, y: b[o + 1], z, ground: this.w.groundAt(x, z), look: { variant: b[o + 6], scale: b[o + 4], stretch: b[o + 7], yaw: b[o + 5] }, r: b[o + 3] }
  }

  /** The hive on the tree whose foot is (x, y, z), or null; `of` answers as bees.js hiveOf. */
  _hiveOn(x, y, z, r, look, of = (trunk, under) => this.hiveOf.of(trunk, under)) {
    if (look.scale * look.stretch * this.w.trees.unitHeight[look.variant] < HIVE_TREE_M) return null
    const c = Math.cos(look.yaw) / look.scale, s = Math.sin(look.yaw) / look.scale
    return of({ x, z, y: this.w.groundAt(x, z), r }, (hx, hz) => {
      const dx = hx - x, dz = hz - z
      const low = crownUnder(this._crown(look.variant).tris, dx * c - dz * s, dx * s + dz * c)
      return low === null ? null : y + low * look.scale * look.stretch
    })
  }

  /** The hive on the tree named `key`, met now if its tree is past the scan: its swarm may be out after someone near her. Null with no such tree drawn. */
  _hiveAt(key) {
    if (this.hives.has(key)) return this.hives.get(key)
    const t = this._trunksNear(...Object.values(parseTreeKey(key))).find((n) => n.key === key)
    const hive = t === undefined ? null : this._hiveOn(t.x, t.y, t.z, t.r, t.look)
    if (hive !== null) this.hives.set(key, hive)
    return hive
  }

  /** The hanging hive nearest (x, z), past the scan too, not in the Set `passed` of tree keys, or null with none within SEEK_TILES. For the debug menu: it replays every tree on the way out. */
  nearestHive(x, z, passed = new Set()) {
    let best = null, near = Infinity
    const meet = (hive) => {
      if (hive === null || passed.has(hive.key) || !this._hangs(hive)) return
      const d = Math.hypot(hive.x - x, hive.z - z)
      if (d < near) { best = hive; near = d }
    }
    for (const hive of this.hives.values()) meet(hive)
    const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE), b = []
    // A tile of ring n is at least n - 1 tiles off, and a hive hangs within a few metres of its trunk.
    for (let n = 0; n <= SEEK_TILES && (n - 1) * TILE - 3 < near; n++) {
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j += Math.abs(i) === n ? 1 : 2 * n) {
        b.length = 0
        this.w.trees.pureStandsInto(tx + i, tz + j, b)
        for (let o = 0; o < b.length; o += TRUNK_STRIDE) {
          const known = this.hiveOf.cache.get(treeKey(b[o], b[o + 2]))
          // Uncached: a tree drawn later on a rock or a finer ground may stand a little differently.
          meet(known !== undefined ? known : this._hiveOn(b[o], b[o + 1], b[o + 2], b[o + 3], { variant: b[o + 6], scale: b[o + 4], stretch: b[o + 7], yaw: b[o + 5] }, hiveOf))
        }
      }
    }
    return best
  }

  /** A strip of the ground round her a step: the hives in it, and the looks of its chopped trees. */
  _scan(dt, eye) {
    this.scanS += dt
    if (this.scanS < SCAN_S) return
    this.scanS = 0
    const wide = (2 * SCAN_M) / SCAN_SLICES
    const x0 = eye.x - SCAN_M + this.slice * wide
    const n = this.w.trees.trunksInto(x0, eye.z - SCAN_M, x0 + wide, eye.z + SCAN_M, this.trunks)
    for (let i = 0; i < n; i++) {
      const o = i * TRUNK_STRIDE, b = this.trunks
      const look = { variant: b[o + 6], scale: b[o + 4], stretch: b[o + 7], yaw: b[o + 5] }
      const hive = this._hiveOn(b[o], b[o + 1], b[o + 2], b[o + 3], look)
      if (hive !== null) this.hives.set(hive.key, hive)
      if (this.chopKeys.size === 0) continue
      const key = treeKey(b[o], b[o + 2])
      if (this.chopKeys.has(key)) this.chopped.set(key, { x: b[o], z: b[o + 2], ground: this.w.groundAt(b[o], b[o + 2]), look })
    }
    this.slice = (this.slice + 1) % SCAN_SLICES
    if (this.slice !== 0) return
    for (const [key, h] of this.hives) {
      if (Math.hypot(h.x - eye.x, h.z - eye.z) < SCAN_M * 2) continue
      // A swarm out after somebody outlives her leaving its tree.
      const entry = this._swarm(h)
      const { phase, onHer } = entry === null ? { phase: 'none' } : phaseOf(entry, this.w.seconds())
      if (onHer && phase !== 'none') continue
      this.hives.delete(key)
      this.swarms.delete(key)
      this.raids.delete(key)
      this.smokedS.delete(key)
    }
    for (const [key, t] of this.chopped) if (Math.hypot(t.x - eye.x, t.z - eye.z) > SCAN_M * 2) this.chopped.delete(key)
  }

  _trunksNear(x, z) {
    const n = this.w.trees.trunksInto(x - CHOP_NEAR_M, z - CHOP_NEAR_M, x + CHOP_NEAR_M, z + CHOP_NEAR_M, this.trunks)
    return Array.from({ length: n }, (_, i) => this._trunk(i * TRUNK_STRIDE))
  }

  // ---- blades and sticks ------------------------------------------------------

  /** Each hand's sword or stick swept since last frame: a fast one chops a trunk (the sword) or knocks down a hive (either). */
  _swing(dt) {
    const { hands, items } = this.w
    for (const key of this.w.handKeys()) {
      let e = this.edges.get(key)
      if (e === undefined) this.edges.set(key, (e = { kind: null, at: Array.from({ length: BLADE_STEPS }, () => new THREE.Vector3()), was: Array.from({ length: BLADE_STEPS }, () => new THREE.Vector3()), stuck: null }))
      const kind = hands.holding(key)?.kind
      const fresh = e.kind !== kind
      e.kind = kind
      if (kind !== 'sword' && kind !== this.w.stick) { e.stuck = null; continue }
      hands.heldFrame(key, _m)
      if (kind === 'sword') items.half('sword', _l)
      else _l.copy(this.w.stickTip)
      const { at, was } = e
      let far = 0
      for (let i = 0; i < BLADE_STEPS; i++) {
        was[i].copy(at[i])
        at[i].copy(_l).multiplyScalar(1 - (2 * i) / (BLADE_STEPS - 1)).applyMatrix4(_m)
        far = Math.max(far, was[i].distanceTo(at[i]))
      }
      if (e.stuck !== null) {
        const { x, z, r } = e.stuck
        if (!hands.stuck(key) && at.every((p) => Math.hypot(p.x - x, p.z - z) > r + 0.03)) e.stuck = null
        continue
      }
      if (fresh || dt <= 0 || far / dt < SWORD.mps) continue
      if (this._strikeHive(key, was, at)) continue
      if (kind !== 'sword') continue
      const near = this._trunksNear(at[0].x, at[0].z)
      if (near.length === 0) continue
      for (let i = 0; i < BLADE_STEPS; i++) {
        const hit = this._chop(near, was[i].toArray(), at[i].toArray(), key)
        if (hit === null) continue
        e.stuck = { x: hit.x, z: hit.z, r: hit.r }
        hands.stick(key)
        break
      }
    }
  }

  _strikeHive(key, was, at) {
    for (const hive of this.hives.values()) {
      if (!this._hangs(hive)) continue
      for (let i = 0; i < at.length; i++) {
        if (segmentDistance(hive, was[i], at[i]) > HIVE_HIT_M) continue
        this._knock(hive, key)
        return true
      }
    }
    return false
  }

  /** An arrow flown from `a` to `b`: the first hanging hive it meets knocked down, and where, `{ x, y, z, k }`, `k` how far along; or null. `most` the farthest along that counts. */
  shootHive(a, b, most) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.1))
    for (let i = 0; i <= n && i / n <= most; i++) {
      const k = i / n
      const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k
      for (const hive of this.hives.values()) {
        if (Math.hypot(hive.x - x, hive.y - y, hive.z - z) > HIVE_HIT_M || !this._hangs(hive)) continue
        this._knock(hive, null)
        return { x, y, z, k }
      }
    }
    return null
  }

  /** The sound of a stroke that has just changed entry `id`, whoever swung; an entry that is old news is silent. */
  _struck(id, where, gain, rate) {
    const { store } = this.w
    if (store.now() - store.get(id).stamp > STRUCK_MS) return
    const at = where()
    if (at !== null) this.w.play('chop', { at, gain, rate })
  }

  _chop(near, a, b, key) {
    const { w } = this
    const hit = this.timber.strike(near, a, b)
    if (hit === null) return null
    const t = near.find((n) => n.key === hit.key)
    w.pulse(key, 0.9, 70)
    if (hit.felled) {
      const hive = this.hives.get(hit.key)
      if (hive !== undefined && this._hangs(hive)) this._knock(hive, key)
    } else this.chopped.set(hit.key, t)
    return { ...hit, r: radiusAt(t.look, hit.y - t.ground) }
  }

  // ---- hives ------------------------------------------------------

  _hiveData(hive) { return this.w.store.get(hive.id) }

  /** Still in its tree: never touched, or only smoked out, and the tree not felled. */
  _hangs(hive) {
    if (this.timber.trees.has(hive.key)) return false
    const e = this._hiveData(hive)
    return e === null || (e.data[0] === GONE && e.data[1] === 0)
  }

  /** `key` the hand that struck it, or null for an arrow. */
  _knock(hive, key) {
    const { w } = this
    w.store.set(hive.id, [this._hiveData(hive) === null ? KNOCKED : 'empty', 1, this.me])
    w.hands.toss(w.items.slot('beehive'), hive.x, hive.y, hive.z, 0, 0, 0)
    if (key !== null) w.pulse(key, 0.6, 60)
  }

  /** The entry bees.js reads, its moments told from the stamp; null for a hive nobody touched. */
  _swarm(hive) {
    const e = this._hiveData(hive)
    if (e === null) return [HANGING, 0, 0]
    if (e.data[0] === 'empty') return null
    return [e.data[0], this.w.seconds() - (this.w.store.now() - e.stamp) / 1000, e.data[1]]
  }

  /** The head the swarm is on: whoever knocked its hive down, or the hive itself once they are gone. */
  _victim(hive, eye) {
    const by = this._hiveData(hive)?.data[2]
    if (by === this.me) return eye
    const peer = this.w.peers.get(by)
    return peer === undefined ? hive : { x: peer.pose[0], y: peer.pose[1], z: peer.pose[2] }
  }

  /** The middle of a hive's swarm (of its raiders, or null, while it hangs), an angry one flown `dt` seconds on after its victim. One first met already off its hive has been at it since the knock. */
  _middle(hive, entry, target, now, dt = 0) {
    const { phase, age, onHer } = phaseOf(entry, now)
    if (!onHer) return this.raids.get(hive.key) ?? null
    let at = this.swarms.get(hive.key)
    if (at === undefined) {
      at = entry[0] === KNOCKED ? { x: hive.x, y: hive.y, z: hive.z } : { x: target.x, y: target.y, z: target.z }
      this.swarms.set(hive.key, at)
      dt = age
    }
    return phase === 'angry' && entry[0] === KNOCKED ? chase(at, target, dt) : at
  }

  /** A hanging hive's raiders flown on after whoever stands beside it, or home; her share of their stings is added up. */
  _raid(hive, entry, heads, eye, then, now) {
    const prey = phaseOf(entry, now).phase === 'idle' ? raidPrey(hive, now, heads) : null
    let at = this.raids.get(hive.key)
    if (at === undefined) {
      if (prey === null) return
      at = { x: hive.x, y: hive.y, z: hive.z }
      this.raids.set(hive.key, at)
    }
    chase(at, prey ?? hive, now - then)
    if (prey === eye) this.stung += raidDue(hive, then, now, at, eye)
    else if (prey === null && at.x === hive.x && at.y === hive.y && at.z === hive.z) this.raids.delete(hive.key)
  }

  _bees(dt, eye, torches) {
    const { w } = this
    const now = w.seconds()
    const then = this.stungAt ?? now
    this.stungAt = now
    const heads = [eye]
    for (const { alpha, pose } of w.peers.values()) if (alpha > 0) heads.push({ x: pose[0], y: pose[1], z: pose[2] })
    for (const hive of this.hives.values()) {
      const entry = this._swarm(hive)
      if (entry === null) continue
      this._raid(hive, entry, heads, eye, then, now)
      const target = this._victim(hive, eye)
      const at = this._middle(hive, entry, target, now, now - then)
      const off = target === eye && phaseOf(entry, now).phase === 'angry' && entry[0] === KNOCKED && lost(at, eye)
      const held = smoked(hive, entry, now, at, torches) ? (this.smokedS.get(hive.key) ?? 0) + dt : 0
      this.smokedS.set(hive.key, held)
      const gone = off ? [GONE, now, 1] : smokeOut(entry, now, held)
      if (gone !== null) { w.store.set(hive.id, [GONE, gone[2], this._hiveData(hive)?.data[2] ?? '']); continue }
      // A knock's stamp, rounded to the ms, can be a frame ahead of the clock: the swarm still hangs then, with no middle.
      if (target === eye && at !== null) this.stung += damageDue(entry, then, now, at, eye)
    }
    const hp = Math.floor(this.stung)
    if (hp < 1) return
    this.stung -= hp
    w.harm(hp, 'angry bees')
  }

  // ---- the yeti's sleigh ------------------------------------------------------

  _yeti() {
    const { snowmen } = this.w
    this.yeti.length = 0
    if (!snowmen) return
    snowmen.carried(this.yeti)
    for (const d of snowmen.dropped([])) this.sleighs.spawn(this._sleighId(), d.x, d.z, d.yaw)
    for (const r of snowmen.refunded([])) if (!this.w.bestow(null, r.kind)) this.w.hands.toss(this.w.items.slot(r.kind), ...this.w.before())
  }

  _sleighId() { return `s:${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}` }

  _takeYetis(origin, dir, reach) {
    for (const y of this.yeti) {
      const e = y.matrix.elements
      const t = Math.min(reach, Math.max(0, (e[12] - origin.x) * dir.x + (e[13] - origin.y) * dir.y + (e[14] - origin.z) * dir.z))
      if (Math.hypot(origin.x + dir.x * t - e[12], origin.y + dir.y * t - e[13], origin.z + dir.z * t - e[14]) > y.length * 0.6 + 0.15) continue
      const at = this.w.snowmen.takeSleigh(y.key)
      if (at === null) continue
      this.sleighs.spawn(this._sleighId(), at.x, at.z, at.yaw)
      this.w.play('treeLoad', { at, gain: 0.7, rate: 1.2 })
      return true
    }
    return false
  }

  // ---- her hands ------------------------------------------------------

  /** A trigger or a click: true when it was one of these things'. `origin`, unit `dir` and `reach` the pointing ray. */
  press(key, origin, dir, reach) {
    const { w } = this
    const rec = w.hands.holding(key)
    const o = [origin.x, origin.y, origin.z, dir.x, dir.y, dir.z]
    if (this.hold !== null && this.hold.key === key) { this.letGo(); return true }
    if (this.sleighs.myRein !== null) {
      const deer = w.wildlife.harnessAlong(origin, dir, reach)
      if (deer !== null) {
        const r = this.sleighs.clickDeer({ key: deer.key, ownerId: this.me, harnessable: deer.harnessable })
        if (r.ok) { w.play('uiPop', { gain: 0.6 }); w.pulse(key, 0.5, 50) } else if (r.refusal === 'not-harnessable') w.wildlife.bolt(deer.key, w.seconds())
        return true
      }
    }
    if (rec === null && this._takeYetis(origin, dir, reach)) { w.pulse(key, 0.5, 50); return true }
    const front = this.sleighs.pickRay(...o, reach)
    if (front !== null && front.part === 'front') {
      const r = this.sleighs.clickFront(front.id, { handEmpty: rec === null, hand: key })
      if (r.ok) { w.play('uiPop', { gain: 0.5, rate: r.action === 'attach' ? 1 : 0.85 }); w.pulse(key, 0.4, 40); return true }
    }
    if (rec === null) return this._takeHold(key, o, origin, dir, reach)
    if (rec.kind === 'wreath') return this._hangWreath(key, { x: origin.x + dir.x, y: origin.y, z: origin.z + dir.z })
    if (rec.kind === 'bough') return this._twist(key, rec)
    if (rec.kind === 'knife') return this._cutBough(key, origin, dir)
    if (key === 'desk' && (rec.kind === 'sword' || rec.kind === w.stick)) return this._clickStrike(key, rec, origin, dir)
    return false
  }

  _takeHold(key, o, origin, dir, reach) {
    const hit = this.timber.pickRay(...o, reach)
    if (hit === null) return false
    // A thing hung nearer along the ray is what she is after.
    for (let d = 0; d < Math.min(reach, hit.t + 0.2); d += 0.1) if (this.ornaments.pickAt(origin.x + dir.x * d, origin.y + dir.y * d, origin.z + dir.z * d, 0.1) !== null) return false
    if (this.hold !== null) this.letGo()
    this.timber.take(hit)
    const feet = this.w.feet()
    this.hold = { key, dist: Math.max(0.1, hit.t), y: origin.y + dir.y * hit.t, ox: feet.x, oz: feet.z }
    this.w.pulse(key, 0.5, 60)
    return true
  }

  _clickStrike(key, rec, origin, dir) {
    const end = { x: origin.x + dir.x * 3, y: origin.y + dir.y * 3, z: origin.z + dir.z * 3 }
    if (this._strikeHive(key, [origin], [end])) return true
    if (rec.kind !== 'sword') return false
    const now = performance.now() / 1000
    if (now - this.clickChopAt < CLICK_CHOP_S) return true
    const hit = this._chop(this._trunksNear(origin.x, origin.z), [origin.x, origin.y, origin.z], [end.x, end.y, end.z], key)
    if (hit === null) return false
    this.clickChopAt = now
    this.w.hands.kick(key)
    return true
  }

  // ---- boughs and wreaths ------------------------------------------------------

  /** A bough off the pine in front of her, into her other hand or the pack. */
  _cutBough(key, origin, dir) {
    const near = this._trunksNear(origin.x + dir.x, origin.z + dir.z)
    if (!near.some((t) => Math.hypot(t.x - origin.x, t.z - origin.z) < BOUGH_REACH_M + t.r)) return false
    if (!this.w.bestow(key, 'bough')) return true
    this.w.play('treeLoad', { gain: 0.6, rate: 1.5 + Math.random() * 0.25 })
    this.w.pulse(key, 0.4, 40)
    return true
  }

  /** Three boughs of the fistful twisted into a wreath, which the hand then holds; the rest go to the pack. */
  _twist(key, rec) {
    const { w } = this
    if (!canMake(rec.count)) return false
    const left = rec.count - BOUGHS_PER_WREATH
    w.hands.empty(key)
    w.hands.give(key, w.items.slot('wreath'), w.head())
    for (let i = 0; i < left; i++) if (!w.bestow(key, 'bough')) w.hands.toss(w.items.slot('bough'), ...w.before())
    w.play('treeLoad', { gain: 0.6, rate: 0.7 })
    w.pulse(key, 0.5, 80)
    return true
  }

  /** Every door with a wreath on it, as `<town>:<door>`. */
  _wreathed() {
    const hung = new Set()
    this.w.store.each('w', (id) => { hung.add(parseWreathId(id).join(':')) })
    return hung
  }

  /** A wreath in `skin` put up on door `i` of town `t`: false when it has one, or the world holds all it may. */
  hangOn(t, i, skin) {
    const { w } = this, hung = this._wreathed()
    if (hung.size >= WREATH.cap || hung.has(`${t}:${i}`)) return false
    w.store.set(wreathId(t, i), wreathData(t, i, skin))
    w.play('treeLoad', { at: w.townDoor(t, i), gain: 0.4, rate: 1.6 })
    return true
  }

  _hangWreath(key, at) {
    const { w } = this
    const door = doorFor(at, w.doorsNear(), this._wreathed())
    if (door === null || !this.hangOn(door.t, door.i, w.hands.holding(key).attrs.aSkin[0])) return false
    w.hands.empty(key)
    w.pulse(key, 0.4, 40)
    this._say('wreath', door.t, door)
    return true
  }

  // ---- dropping onto things ------------------------------------------------------

  /** What hand `key` lets go of, if it goes on a tree, on a door or into a kettle: true when it did. */
  drop(key, origin, dir) {
    const { w } = this
    const rec = w.hands.holding(key)
    if (rec === null || w.hands.wouldStow(key, w.head())) return false
    w.hands.heldFrame(key, _m)
    const at = { x: _m.elements[12], y: _m.elements[13], z: _m.elements[14] }
    // The desk has no hand to reach with: it looks for the place along its view.
    const along = key === 'desk' ? (n) => ({ x: origin.x + dir.x * n, y: origin.y + dir.y * n, z: origin.z + dir.z * n }) : null
    if (rec.kind === 'wreath') return this._hangWreath(key, at)
    if (rec.kind === 'beehive') {
      let k = this.kettles.under(at.x, at.y, at.z)
      for (let d = 0.3; k === null && along !== null && d < 3; d += 0.1) { const p = along(d); k = this.kettles.under(p.x, p.y, p.z) }
      if (k === null) return false
      this.kettles.melt(k)
      w.hands.empty(key)
      w.play('splash', { at: k, gain: 0.7 })
      return true
    }
    if (!HANGS.includes(rec.kind)) return false
    let hung = this._seat(at)
    for (let d = 0.3; hung === null && along !== null && d < 4; d += 0.06) hung = this._seat(along(d))
    if (hung === null) return false
    this.ornaments.hang(hung.key, rec.kind, hung.local)
    const left = (rec.count ?? 1) - 1
    w.hands.empty(key)
    if (left > 0) w.hands.give(key, w.items.slot(rec.kind, left), w.head())
    w.play('uiPop', { gain: 0.5, rate: 1.2 + Math.random() * 0.3 })
    w.pulse(key, 0.3, 30)
    this._praise(hung.key)
    return true
  }

  /** The place on a standing tree's boughs at the world point `p`: { key, local } in the tree's frame, or null past SEAT_M of every bough. */
  _seat(p) {
    for (const t of this.timber.trees.values()) {
      if (t.data[0] !== 'stand' || Math.hypot(t.pose.x - p.x, t.pose.z - p.z) > 6) continue
      this.timber.frameOf(t.key, _m2)
      _p.set(p.x, p.y, p.z).applyMatrix4(_m2.invert())
      if (ornamentSeat(this._crown(t.look.variant), [_p.x, _p.y, _p.z], t.look) !== null) return { key: t.key, local: { x: _p.x, y: _p.y, z: _p.z } }
    }
    return null
  }

  _crown(v) {
    let c = this.crowns.get(v)
    if (c === undefined) {
      const { bank } = this.w.trees
      const g = bank.tiers[0].geometries[v]
      c = ornamentIndex(crownTriangles(g.attributes.position.array, g.index.array, g.attributes.texLayer.array, bank.variants[v].barkLayer))
      this.crowns.set(v, c)
    }
    return c
  }

  /** She is in a room with these fires' kettles, `{ id, x, y, z, r }` in the world; none when she leaves. */
  enterRoom(kettles) { this.kettles.enter(kettles) }

  // ---- the townsfolk ------------------------------------------------------

  /** The town whose ground holds (x, z), or null. */
  _townAt(x, z, pad = TOWN_M) {
    if (!this.w.townsfolk) return null
    for (const t of this.w.townsfolk.alive.keys()) {
      const town = this.w.towns[t]
      if (Math.hypot(town.x - x, town.z - z) < town.radius + pad) return t
    }
    return null
  }

  _folk(t) { return this.w.townsfolk.alive.get(t).life.all.filter((c) => !c.hidden && !c.missing && c.pose) }

  /** The grown person of town `t` nearest `at` within `reach` m says a remark, worded by the shared clock so that everyone there hears the same one. */
  _say(kind, t, at, reach = 14, vars = {}) {
    if (t === null) return false
    let best = null, near = reach
    for (const c of this._folk(t)) {
      const d = Math.hypot(c.pose.x - at.x, c.pose.z - at.z)
      if (d < near) { best = c; near = d }
    }
    if (best === null) return false
    this.remarkedAt = performance.now() / 1000
    this.w.remark(kind, t, best.id, hash32(strHash(kind), t, best.id, Math.floor(this.w.store.now() / SAME_LINE_MS)) / 2 ** 32, vars)
    return true
  }

  _praise(key) {
    const t = this.timber.trees.get(key)
    if (performance.now() / 1000 - this.remarkedAt < REMARK_EVERY_S) return
    const { kind, vars } = admiration(this.ornaments.countOn(key))
    this._say(kind, this._townAt(t.pose.x, t.pose.z), t.pose, 14, vars)
  }

  /** Villagers who see a tree dragged by its tip come and take hold of it; they leave once it is let go, or after admiring it stood up. */
  _helpers(eye) {
    const { townsfolk } = this.w
    if (!townsfolk) return
    const now = this.w.seconds()
    for (const t of this.timber.trees.values()) {
      const state = t.data[0]
      const h = this.help.get(t.key)
      if (h === undefined) {
        if (state === 'stand' || state === 'fall' || Math.hypot(t.pose.x - eye.x, t.pose.z - eye.z) > 80) continue
        if ((this.saw.get(t.key) ?? -Infinity) > now - 1) continue
        this.saw.set(t.key, now)
        const town = this._townAt(t.pose.x, t.pose.z)
        if (town === null) continue
        this._marvel(t, town, now)
        const players = this._tipPlayers(t)
        if (players > 0 && state !== 'load' && t.shrink > 0.95) this._call(t, town, players, now)
        continue
      }
      if (!townsfolk.alive.has(h.town)) { this.help.delete(t.key); continue }
      // A talk or a fright takes a helper off.
      h.who = h.who.filter((p) => p.c.greet !== null && p.c.greet.spot === p.spot)
      if (h.until !== null) {
        for (const p of h.who) if (now > h.until + p.admireS) townsfolk.release(p.c, now)
        if (h.who.length === 0) this.help.delete(t.key)
        continue
      }
      const players = this._tipPlayers(t)
      if (players > 0 || state === 'rise') h.held = now
      if (now - h.held > 2 || h.who.length === 0) {
        for (const p of h.who) townsfolk.release(p.c, now)
        this.help.delete(t.key)
        continue
      }
      this._place(t, h)
      h.here = 0
      for (const p of h.who) {
        if (!townsfolk.hasHold(p.c)) continue
        h.here++
        if (!h.said) { h.said = true; this._say('help', h.town, p.spot) }
      }
    }
    for (const key of this.help.keys()) if (!this.timber.trees.has(key)) this.help.delete(key)
  }

  _tipPlayers(t) { return this.timber.grips(t.key).filter((g) => g.part === 'tip').length }

  _call(t, town, players, now) {
    const { townsfolk } = this.w
    const all = this._folk(town)
    const chosen = chooseHelpers({
      tree: { id: t.key, tip: this.timber.tipOf(t) }, players,
      folk: all.map((c) => ({ key: c.id, x: c.pose.x, z: c.pose.z, able: c.role !== 'child' && townsfolk.canHeave(c), free: c.greet === null && c.job === null && c.saddle === null })),
    })
    if (chosen.length === 0) return
    const h = { town, bearing: 0, who: chosen.map((p) => ({ c: all.find((c) => c.id === p.key), admireS: p.admireS, place: p.place, spot: { toward: {} } })), here: 0, held: now, until: null, said: false }
    this.help.set(t.key, h)
    this._place(t, h)
    for (const p of h.who) townsfolk.heaveAt(p.c, now, p.spot)
  }

  /** Each helper's place by the trunk as the tree lies now; their bodies follow it (Townsfolk.heaveAt). */
  _place(t, h) {
    const { theta, bearing } = lean(t.pose)
    // An upright trunk points nowhere: the way it went up is kept.
    if (theta > 0.05) h.bearing = bearing
    const { length, crown } = box(t.look)
    for (const p of h.who) placeAt({ foot: t.pose, theta, bearing: h.bearing, length, crown }, p.place, p.spot)
  }

  /** A tree stood up: whoever helped waves and says so, then goes about their day. */
  _admire(key) {
    const t = this.timber.trees.get(key)
    this._say('stood', this._townAt(t.pose.x, t.pose.z), t.pose, 20)
    const h = this.help.get(key)
    if (h === undefined) return
    h.until = this.w.seconds()
    for (const p of h.who) this.w.townsfolk.gesture(p.c, 'wave', h.until, t.pose)
  }

  _marvel(t, town, now) {
    if (now - (t.marvelled ?? -Infinity) < 90) return
    const pulled = t.data[0] === 'load' && this.sleighs.get(t.data[13])?.data[7] !== ''
    if ((pulled || this.timber.grips(t.key).length > 0) && this._say('haul', town, t.pose, 20)) t.marvelled = now
  }

  /** talk/yule.js's state for town `t` (null out of towns), looked up once a second. */
  yule(t) {
    const now = performance.now()
    const was = this.yuleAt.get(t)
    if (was !== undefined && now - was.at < 1000) return was.state
    let tree = null, wreaths = 0, felled = false
    const town = t === null ? null : this.w.towns[t]
    for (const k of this.timber.trees.values()) {
      if (k.data[0] === 'lie' || k.data[0] === 'load') felled = true
      if (k.data[0] === 'stand' && town !== null && Math.hypot(k.pose.x - town.x, k.pose.z - town.z) < town.radius + TOWN_M) {
        const c = this.ornaments.countOn(k.key)
        if (tree === null || c.hung > tree.hung) tree = c
      }
    }
    this.w.store.each('w', (id) => { if (parseWreathId(id)[0] === t) wreaths++ })
    const state = {
      townTree: tree !== null, wreaths, doors: t === null ? 0 : this.w.doorCount(t),
      hasDeer: this.w.wildlife.pets().some((p) => this.w.wildlife.coats.redNosed(p.key)), hasSleigh: this.sleighs.list().length > 0, hasFelled: felled,
      hung: tree === null ? 0 : tree.hung, baubles: tree === null ? 0 : tree.baubles, candles: tree === null ? 0 : tree.candles, gems: tree === null ? 0 : tree.gems,
    }
    this.yuleAt.set(t, { at: now, state })
    return state
  }

  // ---- drawing ------------------------------------------------------

  /** After the world has moved and the sky is set. `t` room seconds, `glow` the lamps', `sky` the light on a small thing (linear RGB), `torches` every lit torch `{ key, x, y, z }`. */
  draw(t, eye, { glow, sky, torches }) {
    const { w } = this
    const { felled, ropes } = this
    const lying = []
    const handed = performance.now() - HANDOVER_MS
    for (const k of this.timber.trees.values()) {
      const d = Math.hypot(k.pose.x - eye.x, k.pose.z - eye.z)
      if (d < DRAW_M.tree && !(k.still && this.pooled.get(k) < handed)) lying.push({ k, d })
    }
    lying.sort((a, b) => a.d - b.d)
    felled.begin(eye)
    let marks = 0
    const mark = (look, pose, list, opts) => {
      if (marks + list.length > CAPS.marks) return
      marks += list.length
      felled.marks(look, pose, list, opts)
    }
    for (const { k, d } of lying.slice(0, CAPS.trees)) {
      felled.tree(k.look, k.pose, { shrink: k.shrink })
      if (d < DRAW_M.marks) { const c = this.timber.chops(k.key); if (c !== null) mark(k.look, k.pose, c.marks, { shrink: k.shrink, onLog: true }) }
    }
    const stumps = []
    for (const k of this.timber.trees.values()) {
      const { x, z } = parseTreeKey(k.key)
      const d = Math.hypot(x - eye.x, z - eye.z)
      if (d < DRAW_M.stump) stumps.push({ k, x, z, d })
    }
    stumps.sort((a, b) => a.d - b.d)
    for (const { k, x, z } of stumps.slice(0, CAPS.stumps)) felled.stump(k.look, x, w.groundAt(x, z), z)
    for (const [key, c] of this.chopped) {
      if (this.timber.trees.has(key) || Math.hypot(c.x - eye.x, c.z - eye.z) > DRAW_M.marks) continue
      const s = this.timber.chops(key)
      if (s !== null) mark(c.look, { x: c.x, y: c.ground + STUMP_H, z: c.z, ...IDENTITY }, s.marks)
    }
    felled.end()

    ropes.begin()
    let strung = 0
    const rope = (...a) => { if (strung < CAPS.ropes) { strung++; ropes.add(...a) } }
    for (const sl of this.sleighs.list()) {
      const by = sl.data[7]
      if (by === '' || Math.hypot(sl.d.x - eye.x, sl.d.z - eye.z) > DRAW_M.rein) continue
      if (by[0] === 'd' && w.wildlife.reins(by.slice(2), _l, _r)) {
        // `left` is the deer's own left, as HITCH's +x is the sleigh's.
        for (const [side, p] of [[1, _l], [-1, _r]]) {
          const a = toWorld(sl.matrix, side * HITCH.x, HITCH.y, HITCH.z)
          rope(a[0], a[1], a[2], p.x, p.y, p.z, Math.max(0, Math.min(0.3, 1.45 - 0.35 * Math.hypot(p.x - a[0], p.z - a[2]))))
        }
      } else if (by[0] === 'p') for (const r of this.sleighs.reins(sl)) rope(...r)
    }
    for (const hive of this.hives.values()) {
      if (!this._hangs(hive) || Math.hypot(hive.x - eye.x, hive.z - eye.z) > DRAW_M.hive) continue
      _q.setFromAxisAngle(Y, (hive.hash % 628) / 100)
      this.ornaments.lend('beehive', _m.compose(_p.set(hive.x, hive.y, hive.z), _q, _s.set(1, 1, 1)), undefined, 14)
      // Slung from the bough.
      rope(hive.x, hive.y + 0.25, hive.z, hive.x, hive.y + SLING_M + 0.04, hive.z, 0)
    }
    ropes.end()

    this._drawKettles(t)
    this._drawWreaths(eye)
    this.ornaments.update(t, eye.x, eye.z, glow)
    this._drawBees(t, eye, sky)
    this.smoke.uniforms.uAmbient.value.set(sky.r, sky.g, sky.b)
    this.smoke.begin(t, eye.x, eye.y, eye.z)
    for (const p of torches) this.smoke.add(p.key, p.x, p.y, p.z)
    this.smoke.end()
    if (this.sleighMesh !== null) this.sleighMesh.update(this.yeti)
    this._glide(eye)
  }

  _drawKettles(t) {
    for (const k of this.kettles.here) {
      if (!this.kettles.waxed(k)) continue
      _q.setFromAxisAngle(X, Math.PI)
      this.ornaments.lend('bauble', _m.compose(_p.set(k.x, k.y, k.z), _q, _s.set(k.r / BAUBLE_R, WAX_FLAT, k.r / BAUBLE_R)), WAX)
      const s = this.kettles.afloat(k)
      if (s === null) continue
      const bob = Math.sin(t * 2.1) * 0.004
      _q.setFromAxisAngle(Y, t * 0.25).multiply(_q2.setFromAxisAngle(X, Math.PI / 2))
      this.ornaments.lend('candle', _m.compose(_p.set(k.x, k.y + 0.008 + bob, k.z), _q, _s.setScalar(Math.min(1, s * 2 + 0.05))))
    }
  }

  _drawBees(t, eye, sky) {
    const { bees } = this
    bees.uniforms.uLight.value.set(sky.r, sky.g, sky.b)
    const near = []
    for (const hive of this.hives.values()) {
      const entry = this._swarm(hive)
      if (entry === null) continue
      const at = this._middle(hive, entry, this._victim(hive, eye), t)
      const c = at ?? hive
      const d = Math.hypot(c.x - eye.x, c.z - eye.z)
      const { phase } = phaseOf(entry, t)
      const loud = phase === 'roused' || phase === 'angry' ? 1 : phase !== 'idle' ? 0 : at === null ? 0.25 : 0.5
      if (d < DRAW_M.bees) near.push({ hive, entry, at, c, d, loud })
    }
    near.sort((a, b) => a.d - b.d)
    bees.begin(t)
    for (const n of near.slice(0, Math.floor(CAPS.bees / ANGRY_N))) bees.add(n.hive, n.entry, n.at)
    bees.end()
    const loud = near.reduce((m, n) => Math.max(m, n.loud * Math.max(0, 1 - n.d / 10)), 0)
    this.buzz ??= this.w.loop('bees')
    if (this.buzz === null) return
    if (near.length > 0) this.buzz.setPosition(near[0].c.x, near[0].c.y, near[0].c.z)
    this._voice(this.buzz, loud)
  }

  /** The runners of the nearest moving sleigh: a whoosh over snow, a scrape over earth. */
  _glide(eye) {
    let best = null, near = 30
    for (const g of this.sleighs.gliding()) {
      const d = Math.hypot(g.x - eye.x, g.z - eye.z)
      if (d < near) { best = g; near = d }
    }
    for (const kind of ['snow', 'earth']) {
      this.sled[kind] ??= this.w.loop(kind === 'snow' ? 'sledSnow' : 'sledEarth')
      const v = this.sled[kind]
      if (v === null) continue
      const on = best !== null && best.snow === (kind === 'snow')
      if (on) v.setPosition(best.x, best.y, best.z)
      this._voice(v, on ? Math.min(1, best.speed / 3) * (1 - near / 30) : 0)
    }
  }

  _voice(v, level) {
    const now = performance.now()
    if (level > 0.01) { v.start(); this.heardAt.set(v, now) } else if (now - (this.heardAt.get(v) ?? -Infinity) > 1500) { if (v.active) v.stop(); return }
    v.setLevel(level, 0.25)
  }

  /** What burns here as `{ x, y, z, strength, reach }`: the candles on a tree as one light, stronger for each, and the fire under a kettle, held over its rim to show the wax. */
  lights() {
    const out = this.ornaments.lights([]).map((c) => ({ x: c.x, y: c.y, z: c.z, strength: Math.min(1.2, 0.35 + 0.1 * c.lit), reach: 7 }))
    for (const k of this.kettles.here) out.push({ x: k.x, y: k.y + POT_LIGHT.up, z: k.z, strength: POT_LIGHT.strength, reach: POT_LIGHT.reach })
    return out
  }

  _drawWreaths(eye) {
    if (this.wreathRev) {
      this.wreathRev = false
      const list = []
      this.w.store.each('w', (id, data, stamp) => list.push({ id, data, stamp }))
      this.wreaths = list.sort((a, b) => b.stamp - a.stamp).slice(0, WREATH.cap).map(({ id, data }) => {
        const p = hangPlace(this.w.townDoor(...parseWreathId(id)), data[0])
        return { m: _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(Y, p.yaw).multiply(_q2.setFromAxisAngle(Z, p.tilt)), _s.set(1, 1, WREATH.flat)).clone(), skin: data[1] }
      })
    }
    for (const { m, skin } of this.wreaths) if (Math.hypot(m.elements[12] - eye.x, m.elements[14] - eye.z) < WREATH.far) this.ornaments.lend('wreath', m, undefined, WREATH.near, skin)
  }

  dispose() {
    const { w } = this
    this.gone = true
    this.off.forEach((f) => f())
    w.items.shelves.delete(this.shelf)
    w.items.shelves.delete(this.ornaments)
    if (w.townsfolk) for (const h of this.help.values()) for (const p of h.who) w.townsfolk.release(p.c, w.seconds())
    this.kettles.enter([])
    this.timber.dispose()
    this.sleighs.dispose()
    this.ornaments.dispose()
    this.felled.dispose(w.scene)
    for (const part of [this.ropes, this.bees, this.smoke, this.sleighMesh]) if (part !== null) { w.scene.remove(part.mesh); part.dispose() }
    for (const v of [this.sled.snow, this.sled.earth, this.buzz]) if (v !== null) w.unloop(v)
  }
}
