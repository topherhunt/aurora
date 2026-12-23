// The Lithians (design/48-cave-creatures.md): rock-skinned giants 3-10 m long asleep as boulders about a cave's rooms. One wakes when a player comes within a couple of metres, looks them over and growls, then wanders the passages wide enough for it, never after anyone. Awake, it roars at a woken bone drake it sees, a player's pet or not, and charges it down (`foes` in, `blows` out); and an ore or gem in a player's hand draws it gently up to be fed, after which it eats and follows them (`tame`) while they stay in the cave. Stalkers (stalkers.js) gives the walking and the room's sync; a cave keeps its wakers between visits (`woken`), though not their taming.

import THREE from '../../three-instance.js'
import { lazyLoad } from '../lazy-load.js'
import { mulberry32 } from '../../sim/mathx.js'
import { swing } from '../../sim/score.js'
import { buildNet, pastMouths } from '../caves/route.js'
import { columnAt } from '../caves/props.js'
import { rayRock } from '../caves/chalk.js'
import { FRESH_S, caveKey, checkAnchor, parseCaveKey } from '../cave-host.js'
import { PALETTES } from '../caves/regions.js'
import { GEMS, ORES } from '../caves/veins.js'
import { ROCK_TILE_MEAN } from '../../textures.js'
import { CRITTER_GLB, FAR, LOD_RUNGS, critterTier } from './critters.js'
import { loadSkinnedAsset, makePuppetMaterials, makeSettledMaterial, poseBox } from './puppet.js'
import { boxShape, shapeAt } from '../walk.js'
import { makePuppet } from './baked-puppet.js'
import { GLOW, bodyGlow, breath, easeGlow, glowOf, glowSlots } from './body-glow.js'
import { snap } from '../creature-net.js'
import { Stalkers, TICK_S, dryWays, nearWay, wet, within } from './stalkers.js'

export const LITHIAN = {
  // A cave's count, rolled evenly; at most one to a chamber and three to a cavern.
  perCave: [7, 13],
  // Body lengths, rolled evenly, then shrunk to what its room and the ways out of it take (so small ones end up commoner).
  sizeM: [3, 10],
  // It is laid within this fraction of its room's radius, past MOUTH_CLEAR_M in (route.js), and keeps clear of the others.
  spread: 0.5,
  // Its body's width and height per metre of length (the shipped extras), and the room a way needs over that to take it.
  widthK: 0.31,
  heightK: 0.27,
  roomK: 1.3,
  leashM: 80,
  // No sword is turned on one (main.js), so its hp is never spent; the base and its anchor want one.
  hp: 1,
  // Her eye within wakeM of its hide wakes it; within stirM of it keeps a waker up; sleepS of neither and it lies down again (a wall clock, so time out of the cave counts).
  wakeM: 2,
  stirM: 12,
  sleepS: 15 * 60,
  // Its stomp's pace per metre of body (the shipped gait over its span), so the clip plays at rate 1 at any size.
  stompPerM: 0.0513,
  // Radians a second its body swings round to her as it wakes and looks.
  heaveRate: 0.7,
  turnBack: 0.05,
  pause: 0.04,
  pauseS: [4, 12],
  mutterS: [30, 90],
  // Past this it is frozen where it is, and not drawn.
  awakeM: 70,
  // For Stalkers' voice placement: the head height of a 6 m body.
  heightM: 1.6,
  // Asleep it wears its room's rock in the boulders' stone tile (cave-room.js STONE_M metres a tile); its own skin comes through over [from, to] seconds of the wake and goes over those of the settle.
  stoneM: 2.2,
  skinWake: [1.6, 5.2],
  skinSettle: [0.4, 3.6],
  // A woken bone drake it sees within rageM it roars at, then charges at chargeK of its stomp's pace for up to chargeS; struck down, the drake is spared spareS.
  rageM: 20,
  chargeK: 1.8,
  chargeS: 20,
  spareS: 30,
  // A gem or ore (FOODS) in a player's hand it sees within lureM has it make for them at its pace, rumbling at a rate in purr every purrS, until its snout is snoutM from them;
  // held within feedM plus feedK of its length of its snout feedS on end, it eats it, glows if a gem (body-glow.js), and follows its feeder to within followM plus half its length.
  lureM: 15,
  purr: [1.1, 1.2],
  purrS: [1.5, 3],
  snoutM: 1,
  feedM: 0.6,
  feedK: 0.1,
  feedS: 2,
  followM: 3,
}
export const RESTS = ['curl', 'mound', 'slab']
export const MAX_DRAWN = 6
// How often a drawn one samples its rock's baked light (CaveRoom.lightAt), and over how long it eases to the new sample.
const LIT_S = 0.5
export const CLIPS = ['idle', 'look', 'growl', 'stomp', 'eat', ...RESTS.flatMap((r) => [`rest-${r}`, `wake-${r}`, `settle-${r}`])]
const ONE_SHOT = new Set(['look', 'growl', 'eat', ...RESTS.flatMap((r) => [`wake-${r}`, `settle-${r}`])])
// What it says through a clip, [seconds in, sound, gain, rate, rule], under ambience.js's lithianGrowl rule unless the cue names one. Played on the wake: a grind as it shifts, the heave of stone as it stands, a growl as it turns its head.
export const WAKE_CUES = [[0.1, 'rockslide2', 0.55, 0.6], [2.35, 'rockslide1', 0.7, 0.5], [4.7, 'lithianGrowl', 0.35, 0.75]]
const CUES = {
  ...Object.fromEntries(RESTS.map((r) => [`wake-${r}`, WAKE_CUES])),
  ...Object.fromEntries(RESTS.map((r) => [`settle-${r}`, [[1.2, 'rockslide1', 0.45, 0.55]]])),
  growl: [[0.85, 'lithianGrowl', 1, 1]],
  eat: [[1.7, 'rockslide2', 0.35, 1.6], [2.3, 'rockslide2', 0.3, 1.7], [2.9, 'rockslide2', 0.3, 1.6], [3.5, 'lithianGrowl', 0.6, 1.25], [3.9, 'lithianGrowl', 0.5, 1.35]],
}
// The growl clip as its roar at a drake, and as its blow, which lands STRIKE_S in, at the lunge.
const RAGE_CUES = [[0.1, 'lithianGrowl', 0.8, 0.6], [0.85, 'roar', 1, 0.62, 'lithianRoar']]
const STRIKE_S = 1.2
const STRIKE_CUES = [[STRIKE_S, 'rockslide1', 0.9, 0.8]]
const cuesOf = (d) => (d.state === 'rage' ? RAGE_CUES : d.state === 'strike' ? STRIKE_CUES : CUES[d.clip] ?? null)
// States in which it notices a drake or a stone held out.
const NOTICING = new Set(['wander', 'pause', 'return', 'tame'])
// What it eats from a hand: the gems first, so a gem's index here is its body-glow.js glowOf index.
const FOODS = new Set([...GEMS, ...ORES])
// The wake's last seconds, in which its body comes round to her.
const TURN_S = 2.2
const SHADE = [0.85, 1.12]

const UP = new THREE.Vector3(0, 1, 0)
const _quat = new THREE.Quaternion()
const _pos = new THREE.Vector3()
const _pose = { x: 0, y: 0, z: 0, h: 0 }
const _body = { x: 0, y: 0, z: 0, h: 0 }
// Its standing body as an obstacle (walk.js shapeAt), per metre of its length: haunch to jaw, the thin tail left out.
export const STANDING = { f: 0.115, s: 0.015, half: 0.2, r: 0.14, cross: false }
const _scl = new THREE.Vector3()
const _glow = new THREE.Color()

const wallS = () => performance.now() / 1000
const ease = ([a, b], t) => { const f = Math.min(1, Math.max(0, (t - a) / (b - a))); return f * f * (3 - 2 * f) }

/**
 * The stone a sleeper wears: rock `rock` in the tile triplanar over its rest pose (so it holds still on the body as it moves), its own map mixed in by the instance colour's GREEN, its shade in RED.
 * That colour is a baked puppet's tint, so this material is worn only by a baked one, and never multiplies the colour in.
 */
const chunk = (src, at, by) => {
  if (!src.includes(at)) throw new Error(`Lithians: the shader has no ${at}`)
  return src.replace(at, by)
}

function stoneMaterial(stone, rock) {
  const m = makeSettledMaterial('lithians-stone')
  const uRock = { value: new THREE.Color().setRGB(...rock) }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uStone = { value: stone }
    sh.uniforms.uRock = uRock
    sh.vertexShader = chunk(sh.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vStoneP;\nvarying vec3 vStoneN;')
    sh.vertexShader = chunk(sh.vertexShader, '#include <project_vertex>', `#include <project_vertex>
{
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vStoneP = position * length(m[0].xyz);
  vStoneN = normal;
}`)
    sh.fragmentShader = chunk(sh.fragmentShader, '#include <common>', '#include <common>\nuniform sampler2D uStone;\nuniform vec3 uRock;\nvarying vec3 vStoneP;\nvarying vec3 vStoneN;')
    sh.fragmentShader = chunk(sh.fragmentShader, '#include <color_fragment>', `{
#ifdef USE_COLOR
  float skin = vColor.g, shade = vColor.r;
#else
  float skin = 0.0, shade = 1.0;
#endif
  vec3 w = pow(abs(normalize(vStoneN)), vec3(4.0));
  w /= w.x + w.y + w.z;
  vec3 p = vStoneP * ${(1 / LITHIAN.stoneM).toFixed(4)};
  vec3 t = texture2D(uStone, p.zy).rgb * w.x + texture2D(uStone, p.xz).rgb * w.y + texture2D(uStone, p.xy).rgb * w.z;
  diffuseColor.rgb = mix(uRock * mix(vec3(1.0), t / vec3(${ROCK_TILE_MEAN.map((v) => v.toFixed(4)).join(', ')}), 0.85), diffuseColor.rgb * shade, skin);
}`)
  }
  return m
}

/**
 * Lights `m` as the rock under each drawn body is lit by the mushrooms' and mouths' baked glow: `slots.at[i]` a body's world position and `slots.lit[i]` its sample, matched in the vertex stage to the instance nearest, since a baked batch has no per-body uniform and its instance colour already carries shade and skin.
 * Chained ahead of lighting.patch, so it adds after the patch's sky and torches, as the rock's shader adds its glow.
 */
function rockLit(m, slots) {
  const prev = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r)
    sh.uniforms.uRockLitAt = slots.at
    sh.uniforms.uRockLit = slots.lit
    sh.vertexShader = chunk(sh.vertexShader, '#include <common>', `#include <common>\nuniform vec3 uRockLitAt[${MAX_DRAWN}];\nuniform vec3 uRockLit[${MAX_DRAWN}];\nvarying vec3 vRockLit;`)
    sh.vertexShader = chunk(sh.vertexShader, '#include <project_vertex>', `#include <project_vertex>
{
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  float best = 1e20;
  vRockLit = vec3(0.0);
  for (int i = 0; i < ${MAX_DRAWN}; i++) {
    vec3 d = uRockLitAt[i] - m[3].xyz;
    if (dot(d, d) < best) { best = dot(d, d); vRockLit = uRockLit[i]; }
  }
}`)
    sh.fragmentShader = chunk(sh.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vRockLit;')
    sh.fragmentShader = chunk(sh.fragmentShader, '#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * vRockLit;')
  }
}

/**
 * The mouth's dark and the eyes' glow on `m`. The mouth's caps are weighted onto the marker joints Palate and Tongue (tools/creatures/lithian-mouth.mjs), and that weight is how dark they go.
 * The eyes are painted into the map (tools/creatures/lithian-eyes.mjs), their glow in its alpha, which burns only off the mouth: the caps' UVs reach up into the eyes' texels, and vDark is exactly 0 everywhere else. `stone` says it is the sleeper's look, whose eyes burn only as far as its skin has come up (the instance colour's green).
 */
function features(m, uMouth, stone) {
  const prev = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r)
    sh.uniforms.uMouthMarks = uMouth
    sh.vertexShader = chunk(sh.vertexShader, '#include <common>', '#include <common>\nuniform vec2 uMouthMarks;\nvarying float vDark;')
    sh.vertexShader = chunk(sh.vertexShader, '#include <project_vertex>', `#include <project_vertex>
vDark = dot(skinWeight, step(abs(skinIndex - uMouthMarks.x), vec4(0.5)) + step(abs(skinIndex - uMouthMarks.y), vec4(0.5)));`)
    sh.fragmentShader = chunk(sh.fragmentShader, '#include <common>', '#include <common>\nvarying float vDark;')
    sh.fragmentShader = chunk(sh.fragmentShader, '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float wake = 1.0;
${stone ? '#ifdef USE_COLOR\n  wake = vColor.g;\n#else\n  wake = 0.0;\n#endif' : ''}
  float lit = 1.0 - clamp(vDark, 0.0, 1.0);
  diffuseColor.rgb *= lit * lit;
  totalEmissiveRadiance += vec3(0.3, 0.975, 2.4) * (1.0 - sampledDiffuseColor.a) * wake * step(vDark, 0.0);
}`)
  }
}

/** The breadth and height of each vertex of `net` (buildNet's order: the graph's nodes, then each open passage's points). */
function clearances(graph, net) {
  const wide = new Float32Array(net.x.length), high = new Float32Array(net.x.length)
  let v = 0
  for (const n of graph.nodes) { wide[v] = 2 * Math.min(n.rx, n.rz); high[v] = n.h; v++ }
  for (const e of graph.edges) {
    if (e.choke !== null) continue
    for (const p of e.pts) { wide[v] = 2 * p.w; high[v] = p.h; v++ }
  }
  if (v !== net.x.length) throw new Error(`lithianHomes: the net has ${net.x.length} vertices, the graph ${v}`)
  return { wide, high }
}

/** Where `plan` lays its Lithians: [{ at, leash, x, y, z, h, size, rest }], asleep at (x, y, z) facing h, `at` the vertex it walks on from and `leash` the Set of those wide and tall enough for a `size`-metre body within leashM. Deterministic from the seed. */
export function lithianHomes(plan, net = buildNet(plan.graph), ways = dryWays(plan, net)) {
  const L = LITHIAN, rand = mulberry32((plan.seed ^ 0x117a) >>> 0)
  const { wide, high } = clearances(plan.graph, net)
  const rooms = plan.graph.nodes.filter((n) => n.kind === 'chamber' || n.kind === 'cavern')
  const want = Math.round(L.perCave[0] + (L.perCave[1] - L.perCave[0]) * rand())
  // Each room's turns, shuffled: a chamber one, a cavern three, so they spread before they gather.
  const turns = rooms.flatMap((n) => (n.kind === 'cavern' ? [n, n, n] : [n])).map((n) => [rand(), n]).sort((a, b) => a[0] - b[0]).map(([, n]) => n)
  const homes = []
  for (const n of turns) {
    if (homes.length === want) break
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * L.spread * Math.min(n.rx, n.rz)
    const x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r
    const col = columnAt(plan.field, x, z, n.y + 1.5)
    if (col === null || wet(plan, x, col.floor, z) || !pastMouths(plan, net, x, col.floor, z)) continue
    const nodeV = net.nodeV[n.i]
    const at = ways[nodeV].length > 0 ? nodeV : nearWay(net, ways, x, col.floor, z)
    // The biggest it may be here, down from its roll until its leash leaves it somewhere to go.
    let size = L.sizeM[0] + (L.sizeM[1] - L.sizeM[0]) * rand(), leash = null
    for (; size >= L.sizeM[0]; size -= 1) {
      if (col.roof - col.floor < L.heightK * size * L.roomK * 2) continue
      const fits = (v) => wide[v] >= L.widthK * size * L.roomK && high[v] >= L.heightK * size * L.roomK
      if (!fits(at)) continue
      leash = within(net, ways.map((list, v) => (fits(v) ? list.filter(fits) : [])), at, L.leashM)
      if (leash.size >= 3) break
    }
    if (size < L.sizeM[0] || homes.some((o) => Math.hypot(o.x - x, o.z - z) < 0.6 * (o.size + size))) continue
    homes.push({ at, leash, x, y: col.floor, z, h: rand() * Math.PI * 2, size, rest: RESTS[Math.floor(rand() * RESTS.length)], palette: plan.graph.regions[n.region].palette })
  }
  return homes
}

// Throws unless the shipped extras' stomp per metre is LITHIAN.stompPerM, which a reship can move.
export function checkGait({ gait, span }) {
  const perM = gait.stomp / span
  if (!(Math.abs(perM / LITHIAN.stompPerM - 1) < 0.01)) throw new Error(`${CRITTER_GLB.lithian}: its stomp makes ${perM} m/s per metre, LITHIAN.stompPerM says ${LITHIAN.stompPerM}`)
}

export class Lithians extends Stalkers {
  /** `opts.draw` false keeps it a sim alone (the gate), with no asset ever loaded; `opts.wall` the wall clock in seconds; `opts.stone` the boulders' stone tile, which a drawn one needs; `opts.cave` the shared CaveHost. */
  constructor({ draw = true, wall = wallS, stone = null, cave = null } = {}) {
    if (draw && stone === null) throw new Error('Lithians: drawn, it needs the stone tile')
    super('lithians', LITHIAN, { prefix: 'lt', tallyPrefix: null, clips: CLIPS, cave })
    this.wall = wall
    // The woken bone drakes of this cave this frame (BoneDrakes.awake: world x, y, z, size, key, home.i its site); the blows struck on them since main.js last took them, [{ key, aim }].
    this.foes = []
    this.blows = []
    // The room's hands' things (Hands.lures) and the feeding of one of hers (main.js), returning its record or null.
    this.lures = []
    this.feed = null
    // Her feedings sent to the host, by key ('lg' tallies of [fed, gems of them, last gem]), and every one heard ([fed, gems]).
    this.gifts = new Map()
    this.owedGifts = new Set()
    this.giftsHeard = new Map()
    // Each cave's wakers by plan seed: id -> where it was and how, as _keep has it.
    this.woken = new Map()
    this.plain = makeSettledMaterial('lithians')
    this.materials.push(this.plain)
    this.puppetMats = []
    for (let i = 0; i < MAX_DRAWN; i++) {
      const mats = makePuppetMaterials('lithians', this.plain)
      this.puppetMats.push(mats)
      this.materials.push(mats.in, mats.out)
    }
    // A sleeper's look, one a palette; a puppet's own look by the puppet.
    this.stoneMats = PALETTES.map((pal) => ({ plain: stoneMaterial(stone, pal.rock) }))
    for (const s of this.stoneMats) this.materials.push(s.plain)
    this.slots = { at: { value: Array.from({ length: MAX_DRAWN }, () => new THREE.Vector3()) }, lit: { value: Array.from({ length: MAX_DRAWN }, () => new THREE.Vector3()) } }
    for (const m of [this.plain, ...this.stoneMats.map((s) => s.plain)]) rockLit(m, this.slots)
    this.glows = glowSlots(MAX_DRAWN, this.slots.at)
    bodyGlow(this.plain, this.glows)
    this.mouth = { value: new THREE.Vector2(-1, -1) }
    for (const m of [this.plain, ...this.puppetMats.flatMap((p) => [p.in, p.out])]) features(m, this.mouth, false)
    for (const s of this.stoneMats) features(s.plain, this.mouth, true)
    this.room = null
    this.ownMats = new Map()
    this.freePuppets = []
    this.asset = null
    this.durations = null
    // Each rest pose's obstacle shape per metre (walk.js boxShape), once the asset is in; a sim alone stands in its STANDING one asleep.
    this.rests = null
    this.loaded = false
    this.draw = draw
    if (draw) this.lazy = lazyLoad(() => this.load())
  }

  async load() {
    const asset = await loadSkinnedAsset(CRITTER_GLB.lithian, { clips: CLIPS, extras: 'lithian' })
    checkGait(asset.extras)
    this.setAsset({ ...asset, ...asset.extras })
    return true
  }

  setAsset(asset) {
    this.asset = asset
    this.durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
    for (const name of CLIPS) if (!(this.durations[name] > 0)) throw new Error(`Lithians: the asset carries no ${name} clip`)
    const bone = (name) => {
      const i = asset.skeleton.bones.findIndex((b) => b.name === name)
      if (i < 0) throw new Error(`Lithians: the skeleton has no ${name} -- ship it with tools/creatures/ship-lithian.mjs`)
      return i
    }
    this.mouth.value.set(bone('Palate'), bone('Tongue'))
    this.rests = Object.fromEntries(RESTS.map((r) => [r, boxShape(poseBox(asset, `rest-${r}`), asset.span)]))
    for (const m of this.materials) { m.map = asset.map; m.needsUpdate = true }
    for (const mats of this.puppetMats) {
      const p = makePuppet(asset, mats, { oneShot: ONE_SHOT })
      p.farTint = new THREE.Color(1, 1, 1)
      this.ownMats.set(p, mats)
      this.freePuppets.push(p)
    }
    this.loaded = true
  }

  /** Clip `clip`'s seconds: the asset's, or, a sim alone, those the gate sets in `durations` from the clip specs. */
  _len(clip) {
    if (this.durations === null) throw new Error('Lithians: no clip lengths yet -- load the asset, or set durations')
    const s = this.durations[clip]
    if (!(s > 0)) throw new Error(`Lithians: no length for clip ${clip}`)
    return s
  }

  setCave(room) {
    if (room !== null && room.plan === this.plan) return
    if (this.plan !== null) this._keep()
    this.room = room
    super.setCave(room)
  }

  _homes(plan, net, ways) {
    return lithianHomes(plan, net, ways)
  }

  _dress(home, rand) {
    const L = LITHIAN, x = home.x, y = home.y, z = home.z, h = home.h
    return {
      x, y, z, h, px: x, py: y, pz: z, ph: h, aim: h,
      size: home.size, rest: home.rest, palette: home.palette, state: 'rest', clip: `rest-${home.rest}`, clipAt: 0,
      from: -1, to: home.at, path: [this._post(home.at)],
      mps: 0, woke: false, stirredAt: 0, cues: null, cued: 0,
      // The drake it is after (its site's index, -1 none) and those it has struck lately, by index; whether it was fed, and follows d.prey; seconds to its next contented rumble;
      // the gems it has eaten and the last one's GEMS index (-1 none), its glow as drawn, and how long her stone has been held at its snout.
      foe: -1, spared: new Map(), tamed: false, purr: 0, stones: 0, stone: -1, glow: [0, 0, 0], offer: 0,
      mutter: L.mutterS[0] + (L.mutterS[1] - L.mutterS[0]) * rand(),
      shade: SHADE[0] + (SHADE[1] - SHADE[0]) * rand(),
      puppet: null, lod: LOD_RUNGS, lit: [0, 0, 0], litTo: [0, 0, 0], litAt: -Infinity, body: { x, y, z, size: home.size, clip: 'stomp', cycle: 1, speed: 0 },
    }
  }

  /** This cave's wakers, as they stand, into `woken`. */
  _keep() {
    const kept = new Map()
    for (const d of this.list) {
      if (!d.woke) continue
      const { x, y, z, h } = this._at(d, _pose)
      kept.set(d.id, { x, y, z, h, way: d.way, from: d.from, to: d.to, stirredAt: d.stirredAt, asleep: d.state === 'rest' || d.state === 'settle', stones: d.stones, stone: d.stone })
    }
    this.woken.set(this.plan.seed, kept)
  }

  /** The wakers this cave kept: up and wandering where they were, or, left alone sleepS, asleep there. */
  _restore() {
    const kept = this.woken.get(this.plan.seed)
    if (kept === undefined) return
    const now = this.wall()
    for (const [id, k] of kept) {
      const d = this.list[id]
      d.x = d.px = k.x; d.y = d.py = k.y; d.z = d.pz = k.z; d.h = d.ph = d.aim = k.h
      d.way = k.way; d.from = k.from; d.to = k.to; d.path = [this._post(k.to)]
      d.woke = true
      d.stirredAt = k.stirredAt
      d.stones = k.stones
      d.stone = k.stone
      if (k.asleep || now - k.stirredAt >= LITHIAN.sleepS) this._play(d, `rest-${d.rest}`, 0)
      else this._wander(d)
    }
  }

  /** The lithian other than `skip` whose body (x, z) is within `pad` of, as CaveWalk.obstacleAt answers: lying as it rests until its skin is half through, then standing; only one level with her on `walk`. */
  bodyAt(x, z, pad, out, skip, walk) {
    if (this.plan === null) return null
    for (const d of this.list) {
      if (d === skip || d.state === 'dead') continue
      const { x: bx, y, z: bz, h } = this._at(d, _body)
      if (!walk.level(y + this.oy, y + this.oy + LITHIAN.heightK * d.size)) continue
      const shape = this.rests !== null && this._skin(d) < 0.5 ? this.rests[d.rest] : STANDING
      if (shapeAt(x, z, bx, bz, h, d.size, shape, pad, out) !== null) return out
    }
    return null
  }

  /** How high it stands, metres. */
  heightOf(d) { return LITHIAN.heightK * d.size }

  /** Every drawn Lithian, for the ear: x, y, z (world), size, clip, cycle and speed. */
  bodies(into) {
    for (const d of this.list) if (d.puppet !== null) into.push(d.body)
    return into
  }

  /** `foes`, `lures` and `feed` as the constructor's fields say. */
  update(dt, eye, feet, { foes = [], lures = [], feed = null } = {}) {
    if (this.draw && !this.loaded) this.lazy.want()
    this.foes = foes
    this.lures = lures
    this.feed = feed
    this.simulate(dt, eye, feet)
    if (this.loaded && this.plan !== null) this._draw(dt)
  }

  // -------------------------------------------------------------------------

  _release(d) {
    const p = d.puppet
    if (p === null) return
    p.release()
    this.batch.remove(p.group)
    this.freePuppets.push(p)
    d.puppet = null
  }

  /** Its clip's rate: the stomp at its pace, a timed clip over its seconds. */
  _rate(d) {
    if (d.clip === 'stomp') return d.speed / (LITHIAN.stompPerM * d.size)
    return d.clipS > 0 ? this.durations[d.clip] / d.clipS : 1
  }

  _draw(dt) {
    const her = this.her
    const near = []
    for (const d of this.list) {
      const dist = Math.hypot(d.x - her.x, d.y - her.y, d.z - her.z)
      if (dist <= LITHIAN.awakeM) near.push([dist, d])
      else if (d.puppet !== null) {
        d.puppet.show(-1)
        d.puppet.step(dt)
        if (d.puppet.done) this._release(d)
      }
    }
    near.sort((a, b) => a[0] - b[0])
    for (let i = MAX_DRAWN; i < near.length; i++) if (near[i][1].puppet !== null) this._release(near[i][1])
    for (let i = 0; i < Math.min(MAX_DRAWN, near.length); i++) {
      const [dist, d] = near[i]
      if (d.puppet === null && this.freePuppets.length === 0) continue
      const k = d.size / this.asset.span
      const { x, y, z, h } = this._at(d, _pose)
      const rate = this._rate(d)
      const fresh = d.puppet === null
      if (fresh) {
        d.puppet = this.freePuppets.pop()
        this.batch.add(d.puppet.group)
      }
      const p = d.puppet
      this._wear(d, p)
      // Its marionette's pictures are its own skin, so stone keeps its mesh.
      d.lod = this._skin(d) >= 1 ? Math.min(FAR, critterTier(d.size, dist, d.lod)) : 0
      p.show(d.lod)
      // One taken up mid-clip starts where the clip is, not at its top.
      p.play(d.clip, d.cue, fresh ? (this.now - d.clipAt) * rate : -1)
      p.mixer.timeScale = rate
      p.step(dt)
      _pos.set(x, y, z)
      _quat.setFromAxisAngle(UP, h)
      _scl.setScalar(k)
      p.group.matrix.compose(_pos, _quat, _scl)
      p.group.matrixWorldNeedsUpdate = true
      const b = d.body
      b.x = x; b.y = y + this.oy; b.z = z; b.clip = d.clip; b.speed = d.speed; b.cycle = this.durations[d.clip] / rate
      if (this.now - d.litAt >= LIT_S) {
        this.room.lightAt(x, y, z, d.litTo)
        if (fresh) d.lit.splice(0, 3, ...d.litTo)
        d.litAt = this.now
      }
      const k2 = Math.min(1, dt / LIT_S)
      for (let c = 0; c < 3; c++) d.lit[c] += (d.litTo[c] - d.lit[c]) * k2
      if (fresh) glowOf(Math.max(0, d.stone), d.stones, _glow).toArray(d.glow)
      else easeGlow(d.glow, Math.max(0, d.stone), d.stones, dt)
    }
    // Every body still drawn, a fading one included, holds a slot; the rest are put far off.
    let n = 0
    for (const d of this.list) {
      if (d.puppet === null) continue
      this.slots.at.value[n].set(d.body.x, d.body.y, d.body.z)
      this.glows.glow.value[n].fromArray(d.glow).multiplyScalar(breath(this.now, d.id))
      this.slots.lit.value[n++].fromArray(d.lit)
    }
    for (; n < MAX_DRAWN; n++) this.slots.at.value[n].setScalar(1e9)
  }

  /** How much of its own skin shows: none asleep, coming through as it wakes, going as it settles. */
  _skin(d) {
    if (d.state === 'rest') return 0
    if (d.state === 'wake') return ease(LITHIAN.skinWake, this.now - d.clipAt)
    if (d.state === 'settle') return 1 - ease(LITHIAN.skinSettle, this.now - d.clipAt)
    return 1
  }

  /** Its look: wholly its own skin through its own material, otherwise its room's stone with the skin mixed in. A skinned puppet (the debug mode) carries no per-body colour, so it wears its own skin, unshaded, throughout. */
  _wear(d, p) {
    if (!p.baked) return
    const skin = this._skin(d)
    if (skin >= 1) {
      p.mats = this.ownMats.get(p)
      p.tint.setScalar(d.shade)
    } else {
      p.mats = this.stoneMats[d.palette]
      p.tint.setRGB(d.shade, skin, 0)
    }
    p.farTint.setScalar(d.shade)
  }

  _play(d, clip, speed, seconds = 0) {
    if (d.clip === clip && d.speed === speed && seconds === 0) return
    super._play(d, clip, speed, seconds)
    d.clipAt = this.now
    d.cues = cuesOf(d)
    d.cued = 0
  }

  _say(d, sound, rule, rate, gain = 1) {
    this.said.push({ sound, rule, rate, gain, x: d.x, y: d.y + this.oy + 0.25 * d.size, z: d.z })
  }

  /** The cues of its clip now due. */
  _cue(d) {
    if (d.cues === null) return
    while (d.cued < d.cues.length && this.now - d.clipAt >= d.cues[d.cued][0]) {
      const [, sound, gain, rate, rule = 'lithianGrowl'] = d.cues[d.cued++]
      this._say(d, sound, rule, rate, gain)
    }
  }

  /** Its own walk: the stomp at the pace its length gives it, the clip at rate 1. */
  _wander(d) {
    d.state = 'wander'
    d.mps = LITHIAN.stompPerM * d.size
    this._play(d, 'stomp', d.mps)
  }


  /** Swung `rate` radians a second toward the one who woke it, while they are in the cave. */
  _heave(d, rate, dt) {
    const her = this._prey(d)
    if (her === null) return
    const s = swing(d.h, Math.atan2(-(her.z - d.z), her.x - d.x))
    d.h += Math.sign(s) * Math.min(Math.abs(s), rate * dt)
  }

  /** Now and then on its wanderings the host has it stand and growl. */
  _utter(d) {
    if (this.host && (d.state === 'wander' || d.state === 'pause')) this._growl(d)
  }

  _quiet(d) { return d.state === 'rest' && !d.woke }
  _sig(d) { return `${d.woke ? ' w' : ''} ${d.foe} ${d.tamed} ${d.stone} ${d.stones}` }
  // The last field packs the foe, the taming and the stones eaten, an anchor holding 24 fields at most: ((foe + 1) * 2 + tamed) * 64 + (stone + 1) * 8 + stones.
  _fields(d) { return [snap(this.wall() - d.stirredAt), d.woke ? 1 : 0, ((d.foe + 1) * 2 + (d.tamed ? 1 : 0)) * 64 + (d.stone + 1) * 8 + d.stones] }
  _landKind(d, a, restart) {
    d.stirredAt = this.wall() - a[21]
    d.woke = a[22] === 1
    const v = a[23], hi = Math.floor(v / 64)
    d.stones = v % 8
    d.stone = (Math.floor(v / 8) % 8) - 1
    d.foe = Math.floor(hi / 2) - 1
    d.tamed = hi % 2 === 1
    d.mps = LITHIAN.stompPerM * d.size
    if (!restart) return
    d.cues = cuesOf(d)
    d.cued = 0
    // A cue the anchor came in too late for is not said.
    while (d.cues !== null && d.cued < d.cues.length && this.now - d.clipAt > d.cues[d.cued][0] + 0.3) d.cued++
  }

  _growl(d) {
    d.state = 'growl'
    d.until = this.now + this._len('growl')
    this._play(d, 'growl', 0, this._len('growl'))
  }

  /** Whether player `p` is within `m` metres of it and on its level. */
  _by(d, p, m) {
    return Math.hypot(p.x - d.x, p.z - d.z) < m && Math.abs(p.feet - d.y) < 2 + LITHIAN.heightK * d.size
  }

  /** One step. Its stirring, settling, waking and growls are the host's to say; the rest every client steps. */
  _step(d) {
    d.px = d.x; d.py = d.y; d.pz = d.z; d.ph = d.h
    const L = LITHIAN, now = this.now
    this._cue(d)
    if (this.host && d.state !== 'rest' && d.state !== 'settle') {
      if (this.players.some((p) => this._by(d, p, L.stirM + 0.5 * d.size))) d.stirredAt = this.wall()
      else if (this.wall() - d.stirredAt >= L.sleepS && (d.state === 'wander' || d.state === 'pause')) {
        d.state = 'settle'
        d.until = now + this._len(`settle-${d.rest}`)
        this._play(d, `settle-${d.rest}`, 0, this._len(`settle-${d.rest}`))
        return
      }
    }
    if (this.host && NOTICING.has(d.state)) {
      const f = this._foeSeen(d)
      if (f !== null) { this._rage(d, f); return }
      const who = this._lureSeen(d)
      if (who !== null && !(d.state === 'tame' && d.prey !== who)) {
        d.prey = who
        d.state = 'lure'
        d.path = []
        return
      }
    }
    switch (d.state) {
      case 'rest': {
        const waker = this.host ? this.players.find((p) => this._by(d, p, L.wakeM + 0.3 * d.size)) : undefined
        if (waker !== undefined) {
          d.prey = waker.who
          d.state = 'wake'
          d.woke = true
          d.stirredAt = this.wall()
          d.until = now + this._len(`wake-${d.rest}`)
          this._play(d, `wake-${d.rest}`, 0, this._len(`wake-${d.rest}`))
        }
        return
      }
      case 'wake':
        if (d.until - now < TURN_S) this._heave(d, L.heaveRate, TICK_S)
        if (now >= d.until) {
          d.state = 'look'
          d.until = now + this._len('look')
          this._play(d, 'look', 0, this._len('look'))
        }
        return
      case 'look':
        this._heave(d, L.heaveRate, TICK_S)
        if (now >= d.until) this._growl(d)
        return
      case 'growl':
        if (now >= d.until) this._wander(d)
        return
      case 'settle':
        if (now >= d.until) {
          d.state = 'rest'
          this._play(d, `rest-${d.rest}`, 0)
        }
        return
      case 'pause':
        if (now < d.until) { this._play(d, 'idle', 0); return }
        this._wander(d)
        this._stroll(d, d.mps, 'stomp')
        return
      case 'wander':
        this._stroll(d, d.mps, 'stomp')
        return
      case 'return':
        if (d.path.length === 0) d.state = 'wander'
        this._stroll(d, d.mps, 'stomp')
        return
      case 'rage': {
        const f = this._foe(d)
        if (f !== null) this._face(d, f.x, f.z)
        if (now >= d.until) {
          d.state = 'charge'
          d.until = now + L.chargeS
          this._play(d, 'stomp', L.chargeK * d.mps)
        }
        return
      }
      case 'charge': {
        const f = this._foe(d)
        if (f === null || now >= d.until) { if (this.host) this._calm(d); return }
        if (Math.hypot(f.x - d.x, f.z - d.z) <= 0.5 * d.size + 0.4 * f.length) {
          this._face(d, f.x, f.z)
          if (this.host) {
            d.state = 'strike'
            d.until = now + this._len('growl')
            d.struck = false
            this._play(d, 'growl', 0, this._len('growl'))
          }
          return
        }
        d.held = false
        this._toward(d, f.x, f.y, f.z, L.chargeK * d.mps)
        if (d.held && this.host) this._calm(d)
        return
      }
      case 'strike': {
        const f = this._foe(d)
        if (f !== null) this._face(d, f.x, f.z)
        if (this.host && !d.struck && now - d.clipAt >= STRIKE_S) {
          d.struck = true
          if (f !== null) {
            this.blows.push({ key: f.key, aim: Math.atan2(-(d.z - f.z), d.x - f.x) })
            d.spared.set(f.i, now + L.spareS)
          }
        }
        if (now >= d.until && this.host) this._calm(d)
        return
      }
      case 'lure':
        this._lured(d)
        return
      case 'eat':
        if (now >= d.until) d.state = 'tame'
        return
      case 'tame':
        this._tail(d)
        return
      default:
        throw new Error(`${this.name}: no state ${d.state}`)
    }
  }

  /** Its foe as it stands this frame, cave-local, or null when it is down, gone or not woken. */
  _foe(d) {
    if (d.foe === -1) return null
    for (const f of this.foes) if (f.home.i === d.foe) return { i: d.foe, key: f.key, x: f.x, y: f.y - this.oy, z: f.z, length: f.size }
    return null
  }

  /** Whether its eye has cave-local (x, y, z) in view, nothing between. */
  _clear(d, x, y, z) {
    const ey = d.y + 0.2 * d.size, dx = x - d.x, dy = y - ey, dz = z - d.z, dist = Math.hypot(dx, dy, dz)
    return dist < 0.5 || !rayRock(this.field, d.x, ey, d.z, dx / dist, dy / dist, dz / dist, dist - 0.3, [0, 0, 0])
  }

  /** A woken drake it sees within rageM and has not struck lately, or null. */
  _foeSeen(d) {
    const L = LITHIAN
    for (const f of this.foes) {
      const y = f.y - this.oy + 0.5
      if (d.spared.get(f.home.i) > this.now || Math.hypot(f.x - d.x, y - d.y, f.z - d.z) > L.rageM) continue
      if (this._clear(d, f.x, y, f.z)) return f
    }
    return null
  }

  /** The player in the cave holding an ore or gem it sees within lureM, or null. */
  _lureSeen(d) {
    for (const l of this.lures) {
      if (!FOODS.has(l.kind) || Math.hypot(l.x - d.x, l.y - this.oy - d.y, l.z - d.z) > LITHIAN.lureM) continue
      const who = l.by === null ? this.cave.me : this.cave.whoOf(l.by)
      if (this.players.some((p) => p.who === who) && this._clear(d, l.x, l.y - this.oy, l.z)) return who
    }
    return null
  }

  /** Player `who`'s held ore or gem nearest it, or null. */
  _lureOf(d, who) {
    let best = null, bd = Infinity
    for (const l of this.lures) {
      if (!FOODS.has(l.kind) || (l.by === null ? this.cave.me : this.cave.whoOf(l.by)) !== who) continue
      const dist = Math.hypot(l.x - d.x, l.z - d.z)
      if (dist < bd) { bd = dist; best = l }
    }
    return best
  }

  _rage(d, f) {
    d.foe = f.home.i
    d.path = []
    d.state = 'rage'
    d.until = this.now + this._len('growl')
    this._play(d, 'growl', 0, this._len('growl'))
  }

  /** Done with a drake or a lure: back to its feeder if it has one in the cave, else to its wandering. */
  _calm(d) {
    d.foe = -1
    if (d.tamed && this._prey(d) !== null) { d.state = 'tame'; d.path = []; return }
    d.tamed = false
    this._toPatrol(d)
  }

  /** Eager for its player's stone, rumbling content: it makes for them until its snout is snoutM off, and her own, held at its snout feedS, she gives it. */
  _lured(d) {
    const L = LITHIAN, l = this._lureOf(d, d.prey), p = this._prey(d)
    if (l === null || p === null || Math.hypot(l.x - d.x, l.z - d.z) > 1.3 * L.lureM) { if (this.host) this._calm(d); return }
    d.purr -= TICK_S
    if (d.purr <= 0) {
      d.purr = L.purrS[0] + (L.purrS[1] - L.purrS[0]) * this.voice()
      this._say(d, 'lithianGrowl', 'lithianGrowl', L.purr[0] + (L.purr[1] - L.purr[0]) * this.voice(), 0.7)
    }
    const fore = 0.42 * d.size, hx = d.x + Math.cos(d.h) * fore, hz = d.z - Math.sin(d.h) * fore, hy = d.y + 0.2 * d.size
    const off = Math.hypot(l.x - hx, l.y - this.oy - hy, l.z - hz), reach = L.feedM + L.feedK * d.size
    if (Math.hypot(p.x - hx, p.z - hz) > L.snoutM) {
      this._play(d, 'stomp', d.mps)
      d.held = false
      this._toward(d, p.x, p.feet, p.z, d.mps)
    } else {
      this._play(d, 'idle', 0)
      this._face(d, l.x, l.z)
    }
    // Her own stone alone she can hand over; a peer's is given on the peer's client.
    d.offer = l.by === null && off <= reach ? d.offer + TICK_S : 0
    if (d.offer < L.feedS || this.feed === null) return
    d.offer = 0
    const gem = GEMS.indexOf(l.kind)
    if (this.feed(l) === null) return
    if (!this.host) {
      const key = caveKey('lg', this.plan.seed, d.id, this.cave.me)
      const [count, gems, last] = this.gifts.get(key) ?? [0, 0, -1]
      this.gifts.set(key, [count + 1, gems + (gem >= 0 ? 1 : 0), gem >= 0 ? gem : last])
      this.owedGifts.add(key)
    }
    this._fed(d, this.cave.me, gem, gem >= 0 ? 1 : 0)
  }

  /** Fed by player `who`, `gems` of them gems, the last of GEMS index `gem` (-1 with none): it eats, glows the brighter in that gem's colour, then follows them. */
  _fed(d, who, gem, gems) {
    if (gems > 0) {
      if (!(gem >= 0 && gem < GEMS.length)) throw new Error(`Lithians: fed no gem ${gem}`)
      d.stone = gem
      d.stones = Math.min(GLOW.most, d.stones + gems)
    }
    d.prey = who
    d.tamed = true
    d.foe = -1
    d.path = []
    d.state = 'eat'
    d.until = this.now + this._len('eat')
    this._play(d, 'eat', 0, this._len('eat'))
  }

  /** At its feeder's heels: straight at them in view, else by the ways of its leash; it stands and faces them within followM. Its feeder gone from the cave, it goes back to its wandering. */
  _tail(d) {
    const L = LITHIAN, p = this._prey(d)
    if (p === null) { if (this.host) this._calm(d); return }
    d.purr -= TICK_S
    if (d.purr <= 0) {
      d.purr = 3 * (L.purrS[0] + (L.purrS[1] - L.purrS[0]) * this.voice())
      this._say(d, 'lithianGrowl', 'lithianGrowl', L.purr[0] + (L.purr[1] - L.purr[0]) * this.voice(), 0.5)
    }
    if (Math.hypot(p.x - d.x, p.z - d.z) <= L.followM + 0.5 * d.size) {
      d.path = []
      this._play(d, 'idle', 0)
      this._face(d, p.x, p.z)
      return
    }
    this._play(d, 'stomp', d.mps)
    if (this._clear(d, p.x, p.feet + 1, p.z)) {
      d.path = []
      d.held = false
      this._toward(d, p.x, p.feet, p.z, d.mps)
      if (!d.held) return
    }
    if (d.path.length === 0 || this.now >= d.repath) {
      if (this.routes <= 0) return
      this.routes--
      d.repath = this.now + 1
      const r = this._route(d, (cost) => {
        let best = -1, bd = Infinity
        for (const v of d.leash) {
          const dist = Math.hypot(this.net.x[v] - p.x, this.net.z[v] - p.z)
          if (cost[v] < Infinity && dist < bd) { bd = dist; best = v }
        }
        return best
      })
      d.path = r === null ? [] : r.path
    }
    this._follow(d, d.mps)
  }

  // ---------------------------------------------------------------- the room

  /** For CreatureNet: her feedings owed to the host, then the shared anchors. */
  pending(into) {
    if (this.plan !== null) {
      for (const key of this.owedGifts) {
        const id = parseCaveKey(key)[1], d = this.list.find((q) => q.id === id)
        const [count, gems, last] = this.gifts.get(key)
        into.push(checkAnchor([key, this.cave.seconds, snap(d.x), snap(d.y), snap(d.z), 0, 0, 'gift', null, count, gems, last], this.name))
      }
    }
    this.owedGifts.clear()
    return super.pending(into)
  }

  /** A peer's feeding tally: as the host, a fresh one feeds its Lithian from that peer; anything else is the shared anchor. */
  _land(a, replay) {
    if (a[7] !== 'gift') return super._land(a, replay)
    const [seed, id, who] = parseCaveKey(a[0])
    if (seed !== this.plan.seed.toString(36)) return
    const [count, gems] = this.giftsHeard.get(a[0]) ?? [0, 0]
    this.giftsHeard.set(a[0], [a[9], a[10]])
    const d = this.list.find((q) => q.id === id)
    if (d === undefined || a[9] <= count || !this.host || replay || Math.max(0, this.cave.seconds - a[1]) > FRESH_S) return
    this._fed(d, who, a[11], a[10] - gems)
  }
}
