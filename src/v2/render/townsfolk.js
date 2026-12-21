import THREE from '../../three-instance.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, mulberry32 } from '../../sim/mathx.js'
import { JOURNEYS } from './journeys.js'
import { CHAPTER_S, TICK_HZ, TICK_S, chapterOf, hash32, swing, tickAfter, tickOf } from '../../sim/score.js'
import { LOD_RUNGS, critterTier } from './critters.js'
import { HEARTH, Hearth, hearthKit } from './hearth.js'
import { lodFadeS, cloneBones, groundFeet, makePuppetMaterials, makeSettledMaterial } from './puppet.js'
import { makePuppet, setSkins, tintFor } from './baked-puppet.js'
import { NO_GLOW, PEOPLE_MESHES, loadWear, meshUrl } from './people.js'
import { snap } from '../creature-net.js'
import { ANCHOR_S, ANCHOR_STALE_S, CORRECT_S, loadBipedGlb } from './snowmen.js'
import { atFace, dashAim, fromSide, Striders, loadStriderGlb, mountFields, STRIDER, striderSize, walled } from './striders.js'
import { touchesSaddle, WILD } from './wild-striders.js'
import { EAT, mealOf } from '../eating.js'
import { SINGE, redAt, reddened, touches } from '../singe.js'
import { lazyLoad } from '../lazy-load.js'
import { TRADES, smithyLayout, toWorld, wearOf } from '../layers/trades.js'
import { RISER, TREAD } from '../layers/towns.js'
import { CAMPFIRE, Flames } from './fire.js'
import { DOOR_FADE_S, NIGHT, PLANTED, SEAT_M, SIT, SIT_CUT, TALKS, TURN_RATE, dijkstra, nightPull, pathTo } from './villagers.js'

// The towns' people (DESIGN.md §32): a campfire and stools in each clearing (hearth.js, grown to a human seat), and townsfolk walking the town's ways between the doors, the fire and the roads, stopping to chat, and turning to greet her. Each town's day is a deterministic sim over the room's clock, replayed from its chapter's start when the town comes alive; the greeting is this client's alone.

// The seated underside in a clip's first frame, in asset units: the hip joints' mean less a thigh's half-depth. villagers.js seatY takes the lowest vertex skinned to the hips, which on these coated avatars is the coat hem at the ground.
const THIGH = 0.05
function underside(asset, clip) {
  const copies = new Map()
  const rig = cloneBones(asset.root, copies)
  const mixer = new THREE.AnimationMixer(rig)
  mixer.clipAction(asset.clips.find((c) => c.name === clip)).play()
  mixer.update(0)
  rig.updateMatrixWorld(true)
  const byName = new Map([...copies.values()].map((b) => [b.name, b]))
  const at = new THREE.Vector3()
  for (const l of asset.legs) at.add(byName.get(THREE.PropertyBinding.sanitizeNodeName(l.chain[0])).getWorldPosition(new THREE.Vector3()))
  at.divideScalar(asset.legs.length)
  at.y -= THIGH * asset.height
  if (!(at.y > 0.05 * asset.height && at.y < 0.5 * asset.height)) throw new Error(`Townsfolk: the ${clip} underside measures ${at.y} against a body ${asset.height} tall`)
  return at
}

// Every this many seconds of the `heave` clip its hands are measured.
const HEAVE_STEP = 0.125
/** How high the hands are through the `heave` clip, in asset units over the feet, one per HEAVE_STEP: a fist past each wrist, the two averaged. The clip is never played, but held where this puts the hands on what is lifted. */
function heaveHands(asset, arms) {
  const copies = new Map()
  const rig = cloneBones(asset.root, copies)
  const byName = new Map([...copies.values()].map((b) => [b.name, b]))
  const bones = arms.map((a) => [a.elbow, a.wrist].map((n) => byName.get(THREE.PropertyBinding.sanitizeNodeName(n))))
  const clip = asset.clips.find((c) => c.name === 'heave')
  const mixer = new THREE.AnimationMixer(rig)
  const action = mixer.clipAction(clip).play()
  const up = [], e = new THREE.Vector3(), w = new THREE.Vector3()
  for (let i = 0; i * HEAVE_STEP < clip.duration; i++) {
    action.time = i * HEAVE_STEP
    mixer.update(0)
    rig.updateMatrixWorld(true)
    let y = 0
    for (const [elbow, wrist] of bones) {
      elbow.getWorldPosition(e)
      wrist.getWorldPosition(w)
      y += (w.y + (w.y - e.y) * 0.35) / bones.length
    }
    if (i > 0 && y <= up[i - 1]) throw new Error(`Townsfolk: the heave clip lowers its hands at ${action.time} s`)
    up.push(y)
  }
  return up
}
/** The second of the heave clip whose hands are `y` up, at its ends past them. */
function heaveAt(up, y) {
  if (y <= up[0]) return 0
  for (let i = 1; i < up.length; i++) if (y <= up[i]) return (i - 1 + (y - up[i - 1]) / (up[i] - up[i - 1])) * HEAVE_STEP
  return (up.length - 1) * HEAVE_STEP
}

// Clips made here of the idle with one arm moved, for bodies that ship without them: the strike is a hammer's or an axe's blow, `take` reaches out for what she hands them, looks at it and puts it away at the belt, and `munch` takes it and eats it in bites (handovers.js); those two are the left arm's, a worker's tool being in the right fist.
// Each key is [s, shoulder°, elbow°, in°]. Shoulder and elbow turn about the body's side axis (left shoulder to right, measured each key: a positive turn swings a hanging arm forward and up), and `in` tips a raised forearm toward the midline; each turn is conjugated into its bone's parent's frame, so it holds whatever way the rig's bones lie.
export const ARM_CLIPS = {
  strike: { arm: -1, s: 1.1, keys: [[0, 40, 60, 0], [0.45, 150, 100, 0], [0.62, 35, 25, 0], [0.8, 30, 30, 0], [1.1, 40, 60, 0]] },
  take: { arm: 1, s: 2, keys: [[0, 0, 0, 0], [0.5, 62, 22, 0], [0.85, 62, 22, 0], [1.3, 15, 95, 20], [1.6, 15, 95, 20], [2, -15, 50, 0]] },
  munch: { arm: 1, s: 3.6, keys: [[0, 0, 0, 0], [0.5, 62, 22, 0], [0.85, 62, 22, 0], [1.3, 90, 70, 60], [1.55, 80, 62, 50], [1.8, 90, 70, 60], [2.2, 40, 90, 30], [2.6, 90, 70, 60], [2.85, 80, 62, 50], [3.1, 90, 70, 60], [3.6, 0, 0, 0]] },
}
export function armClip(asset, name) {
  const { arm: which, s, keys } = ARM_CLIPS[name]
  const arm = asset.arms.find((a) => a.side === which), left = asset.arms.find((a) => a.side === 1), right = asset.arms.find((a) => a.side === -1)
  const copies = new Map()
  const rig = cloneBones(asset.root, copies)
  const byName = new Map([...copies.values()].map((b) => [b.name, b]))
  const bone = (called) => {
    const b = byName.get(THREE.PropertyBinding.sanitizeNodeName(called))
    if (!b) throw new Error(`Townsfolk: no bone named ${called} to ${name} with`)
    return b
  }
  const S = bone(arm.shoulder), E = bone(arm.elbow), L = bone(left.shoulder), R = bone(right.shoulder)
  const idle = asset.clips.find((c) => c.name === 'idle')
  const mixer = new THREE.AnimationMixer(rig)
  const action = mixer.clipAction(idle).play()
  // The mixer rewrites a bone only when its idle value changes, and the idle holds the arm nearly still: without setting these two from their own tracks each key, every twist would stack on the last.
  const rest = [S, E].map((b) => {
    const track = idle.tracks.find((t) => t.name === `${b.name}.quaternion`)
    if (!track) throw new Error(`Townsfolk: the idle clip does not turn ${b.name}`)
    return { b, at: track.createInterpolant() }
  })
  const side = new THREE.Vector3(), ahead = new THREE.Vector3(), at = new THREE.Vector3(), pw = new THREE.Quaternion(), turn = new THREE.Quaternion()
  const twist = (b, axis, deg) => {
    b.parent.getWorldQuaternion(pw)
    turn.setFromAxisAngle(axis, (deg * Math.PI) / 180)
    b.quaternion.premultiply(pw.clone().invert().multiply(turn).multiply(pw))
    b.updateMatrixWorld(true)
  }
  const times = [], sq = [], eq = []
  for (const [t, th, ph, inward] of keys) {
    action.time = t % idle.duration
    mixer.update(0)
    for (const r of rest) r.b.quaternion.fromArray(r.at.evaluate(t % idle.duration))
    rig.updateMatrixWorld(true)
    side.setFromMatrixPosition(R.matrixWorld).sub(at.setFromMatrixPosition(L.matrixWorld)).normalize()
    ahead.crossVectors(UP, side).normalize()
    twist(S, side, th)
    twist(E, side, ph)
    twist(E, ahead, inward * which)
    times.push(t)
    sq.push(...S.quaternion.toArray())
    eq.push(...E.quaternion.toArray())
  }
  const mine = [`${S.name}.quaternion`, `${E.name}.quaternion`]
  const tracks = idle.tracks.filter((t) => !mine.includes(t.name)).map((t) => t.clone())
  tracks.push(new THREE.QuaternionKeyframeTrack(mine[0], times, sq), new THREE.QuaternionKeyframeTrack(mine[1], times, eq))
  return new THREE.AnimationClip(name, s, tracks)
}

/** A tool along +Y from the fist (the handle's foot 6 cm behind it), its head at the far end and, for a blade, out along +X: the way the blow travels. */
function toolGeometry([L, r, hl, hh, hw], blade) {
  const paint = (g, [cr, cg, cb]) => g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [cr, cg, cb]).flat(), 3))
  const handle = new THREE.CylinderGeometry(r, r, L, 6).translate(0, L / 2 - 0.06, 0)
  const head = new THREE.BoxGeometry(hl, hh, hw).translate(blade ? hl / 2 + r : 0, L - 0.06 - hh / 2, 0)
  paint(handle, [0.42, 0.28, 0.16])
  paint(head, [0.3, 0.31, 0.33])
  const g = mergeGeometries([handle, head])
  handle.dispose()
  head.dispose()
  return g
}
const TOOL_OF = { smithy: 'hammer', woodpile: 'axe' }

function boneIndex(asset, name) {
  const i = asset.skeleton.bones.findIndex((b) => b.name === THREE.PropertyBinding.sanitizeNodeName(name))
  if (i < 0) throw new Error(`Townsfolk: no bone named ${name}`)
  return i
}


export const TOWNSFOLK = {
  // The trades, one of each to a town (layers/trades.js castFolk), and how many of each are drawn at once: each mesh's pool holds that many for every trade it wears.
  bodies: TRADES.bodies,
  meshes: PEOPLE_MESHES,
  puppets: 2,
  sizeVar: 0.04,
  pace: [0.85, 1.15],
  // Metres past a town's radius it comes alive at, and is let go past.
  live: [250, 330],
  // Ticks of replay a frame, shared by the towns still catching up; a full chapter is 12000.
  replay: 400,
  // The walk round the clearing, inside its edge, that the paths and roads join.
  ring: { r: 4, nodes: 10 },
  lane: 0.2,
  node: 0.35,
  // Metres out from a door's face that one stands to go in or come out, touching the leaf.
  sill: 0.25,
  sitNear: 0.05,
  inside: [20, 90],
  stand: [4, 12],
  sit: [25, 70],
  homing: 60,
  // Two talking take turns, one every `turnS`. `mouth` is where a talker's voice comes from, of its height.
  talk: { m: 2.2, s: [15, 22], cool: 45, turnS: 3.3, everyTicks: 10, mouth: 0.9 },
  // One who has had enough of her walks off for `s` seconds at `pace` times their walk.
  storm: { s: 5, pace: 1.35 },
  // Each class's errands (TRADES.roles): a guard patrols the ways, a traveller sits at the fire and minds the striders, a child runs between the doors. A child's pace is `childPace` times its own.
  errands: {
    folk: [['visit', 0.25], ['home', 0.15], ['sit', 0.3], ['wander', 0.3], ['lead', 0.06]],
    travel: [['visit', 0.15], ['home', 0.1], ['sit', 0.4], ['wander', 0.2], ['lead', 0.15]],
    guard: [['visit', 0.05], ['home', 0.1], ['sit', 0.1], ['wander', 0.75], ['lead', 0.03]],
    child: [['visit', 0.4], ['home', 0.1], ['sit', 0.1], ['wander', 0.4]],
  },
  childPace: 1.2,
  // An errand's chance of being its trade's round instead; the innkeeper's times indoors are `keep` times as long, and the alchemist minds his shop from its doorstep (talk runs only outdoors) for `mind` s on that share of errands by day. The smith's round is `rounds` heats, each held at the forge, struck on an anvil, quenched at the tub and struck again; a farmer tends `spots` places along the carrot rows; the woodcutter splits at the stump and stacks, `rounds` times. Each mark is held for its seconds.
  trade: {
    work: 0.65, keep: 3, mind: [90, 240],
    smith: { rounds: [2, 4], forge: [4, 7], strike: [4, 7], quench: [1.5, 2.5], again: [3, 5] },
    farm: { spots: [3, 6], tend: [6, 12] },
    chop: { rounds: [2, 3], strike: [8, 15], stack: [2, 3] },
  },
  // The forge's flame, a small campfire's, and the tools a smith and woodcutter carry at work: handle length and radius, head's length, height and width, in metres.
  forge: 0.55,
  tools: { hammer: [0.36, 0.016, 0.15, 0.06, 0.06], axe: [0.62, 0.018, 0.1, 0.13, 0.025] },
  // The striders at the rails: spare mounts past a tether each for the chapter's arrivals, and guests to ride or walk them in; the share of tethers filled at a chapter's start; seconds tied between fidgets, at the knot, and in the hop up or down; the rein a led one keeps; the wander legs of a lead, and no lead within `clear` s of a departure's fetch or `late` s of the chapter's end. A departer fetches its strider `slack` s ahead of its own worst walk and ride to the port at `walk` m/s afoot.
  strider: { spare: 4, guests: 12, fill: [0.3, 0.6], fidget: [32, 120], untie: 2.5, hop: 1, rein: 3, legs: [1, 2], clear: 300, late: 150, slack: 30, walk: 0.85 },
  // Her within `m`: `ignore` of the time they carry on; otherwise they stop, face her and gesture (or just look, `idle`) for `s`, then catch up with themselves at `catchUp` times the pace. Either way `cool` seconds before the same one notices her again.
  greet: { m: 2, ignore: 0.5, s: [2.5, 4], cool: 20, catchUp: 1.5, clips: [['wave', 0.12], ['beckon', 0.08], ['idle', 0.8]] },
  // A living dragon within `m` m (3D), or a dreaper within `dreaper` m (her or a peer in that form, an entry carrying its own `m`), sends a townsperson afoot running straight away from it until none has been that near for `s` s, then walking back onto its sim (greet.catchUp); it screams as it bolts, not again within `cool` s.
  dread: { m: 25, dreaper: 15, s: 4, cool: 10 },
  // Travellers on the roads: drawn within `m` of her, the list re-read every `every` s; one meeting another journey's within `ahead` m steps out to its own side over `ease` s, a walker `person` m wide in the reckoning. Metres a hop up or down rises over the straight line.
  road: { m: 300, every: 0.5, ahead: 6, ease: 1, person: 0.4 },
  leap: 0.4,
  // A tied strider no one has tamed, her head within `m` m from its side or behind and no fish of hers within twice that, or any tied one her torch singes (SINGE), shrieks and runs off `run` m at `pace` of its run, stands `wait` s and walks back to its rail the way it ran by the points it dropped every `crumb` m, and will not again for `cool` s.
  shy: { m: 3, run: [3, 10], pace: 0.7, cool: 5, wait: [3, 6], crumb: 0.5 },
  // Metres a peer's startled copy is put straight to its owner's anchor rather than eased there.
  shySnap: 2,
  // A townsperson is `girth` m round to a running strider (folkAt), and eases off a strider's body it stands in over `shove` s.
  girth: 0.3, shove: 0.2,
  // Off its sim (fleeing, coming to her, walking back) a townsperson steps only where no stone stands from `knee` m over its feet to its height and no trunk or strider (walk.obstacleAt), turning off its way by the least of `steer` radians that is open; boxed in, it waits, and past `stuck` s gives up the way (_stepOpen).
  knee: 0.5, steer: [0.6, 1.2, 1.6, 2.2], stuck: 3,
  // At a tree it helps lift (heaveAt) its hands come to the trunk from the clip's second `from` at `rate` clip seconds a second, it sidesteps with the trunk at `step` m/s and walks after one over `lose` m gone, and it dips and heaves once in `every` s.
  heave: { from: 2, rate: 1.6, step: 0.9, lose: 0.9, every: 2.6 },
  // Metres past its radius a town's striders can be: a shied one's run and a body's length.
  reach: 20,
  // Something she can eat held within `mouth` m of a townsperson's mouth (`mouthUp` of its height, the chest `chestUp`) for `holdS` s is eaten (eating.js mealOf). Its size eases over `easeS` (in ratio, within `min`..`max` of its own) and back after `sizeS`; a scare runs it from where she stood for `scareS`; wonder stands it looking about, a new way every `lookS`, for `wonderS`; a hurt flinches it, standing `stillS` and flushing red (SINGE), and poison every `flinchS` for `poisonS`.
  meal: { mouth: 0.35, mouthUp: 0.9, chestUp: 0.72, holdS: 1, easeS: 4, sizeS: 300, min: 0.25, max: 4, scareS: 8, wonderS: 60, lookS: 3, stillS: 1, flinchS: 5, poisonS: 30 },
}

export const CLIPS = ['idle', 'walk', 'run', 'sit', 'idle-sit', 'wave', 'beckon', 'ride', 'ride-idle', 'gather', 'strike', ...TALKS, 'take', 'munch']

const LOD_TIERS = LOD_RUNGS
// The scream each body's voice gives as it flees a dragon (ambience.js SOUNDS).
export const VOICE = {
  blacksmith: 'man', shepherd: 'man', woodcutter: 'man', hunter: 'man', miner: 'man', trapper: 'man', skald: 'man', guard: 'man', jarlsthane: 'man',
  alchemist: 'woman', innkeeper: 'woman', farmer: 'woman', fisherman: 'woman', herbalist: 'woman', thief: 'woman', healer: 'woman', shieldmaiden: 'woman', battlemage: 'woman',
  'child-villager-2': 'child',
}
export const SCREAMS = { man: ['humanScreamMan1', 'humanScreamMan2'], woman: ['humanScreamWoman1', 'humanScreamWoman2'], child: ['humanScreamChild1', 'humanScreamChild2'] }
for (const b of TRADES.bodies) if (!VOICE[b]) throw new Error(`Townsfolk: ${b} has no scream voice`)
const STEP_S = 2
// How far outside a town's wake range the bodies start to download: ~2 MB on the wire, with room for her riding in at a strider's gallop.
const LOAD_LEAD_M = 200
// A tied strider's startle on the wire: `ts:` and its key past `town:`, in one of its phases.
const SHY_WIRE = 'ts:'
// A meal's wire, `ts:f` and the eater's fedKey, its first colon a comma; a startle's is `ts:<town>:<id>`.
const FED_WIRE = 'ts:f'
// A conversation's wire: `ts:h<town>,<id>` for one of a town's people, `ts:r<journey>:<member>` for one on the road.
const HOME_WIRE = 'ts:h'
const ROAD_WIRE = 'ts:r'
const TALK_MODES = ['come', 'hold', 'storm', 'free']
// What a townsperson takes from her hand (eating.js edible), by its lure's kind.
const MEAL_KINDS = new Set(['carrot', 'fish', 'candy', 'mushroom', 'ghostcap', 'cavecap'])
const SHY_PHASES = ['run', 'wait', 'back', 'turn']

const between = (rand, [lo, hi]) => lo + (hi - lo) * rand()
const pick = (rand, pairs) => {
  let r = rand() * pairs.reduce((s, [, w]) => s + w, 0)
  for (const [name, w] of pairs) if ((r -= w) < 0) return name
  return pairs[pairs.length - 1][0]
}

function roll(c) {
  c.rs = (c.rs + 0x6d2b79f5) >>> 0
  let t = c.rs
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/**
 * Where one goes in and comes out of building `b`: TOWNSFOLK.sill out from its
 * door's face (main.js townDoor) on the floor, the door's outward normal, and
 * its stoop (stoopY): the floor out over the porch to `top` m from the face,
 * then down its `n` treads (parts.js steps, the first at the floor) to `ground`, `hw` to
 * either side of the door's middle.
 */
export function doorSill(b) {
  const { door: d, porch, steps, floorY } = b.plan
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw)
  const fx = b.x + d.x * c + d.z * s, fz = b.z - d.x * s + d.z * c
  const hw = Math.max(d.width, porch ? porch.width : 0, steps ? steps.width : 0) / 2
  const top = steps ? steps.z - d.z : porch ? porch.depth : 0
  const n = steps ? Math.max(1, Math.round((steps.topY - steps.groundY) / RISER)) : 0
  const y = b.y + floorY
  return { x: fx + s * TOWNSFOLK.sill, y, z: fz + c * TOWNSFOLK.sill, nx: s, nz: c, fx, fz, hw, top, n, ground: steps ? b.y + steps.groundY : y }
}

/** The height of `sill`'s stoop at (x, z), which is also her walk's stone there (towns.js _span); -Infinity off it. */
export function stoopY(sill, x, z) {
  const { fx, fz, nx, nz, hw, top, n, y, ground } = sill
  const u = (x - fx) * nx + (z - fz) * nz
  if (u < 0 || u > top + TREAD * n || Math.abs((x - fx) * nz - (z - fz) * nx) > hw) return -Infinity
  return u <= top ? y : y - Math.min(n - 1, Math.floor((u - top) / TREAD)) * (y - ground) / n
}

/**
 * A town's ways as a graph (villagers.js dijkstra): the ring round the
 * clearing, each road's points past it, and each door's path in the order
 * the plan laid them, every path's far end spliced into the nearest edge laid
 * before it. `doors` is each building's door node, at its path's foot with
 * the `sill` (doorSill) up the steps past it, in `town.buildings` order;
 * `ports` each road's last node, at its port end; `posts` each hitching rail's
 * gate, spliced in after them; `works` each work's way in, -1 for those
 * reached from their keeper's door instead.
 */
export function townGraph(town) {
  const N = TOWNSFOLK.node
  const nodes = [], adj = []
  const add = (x, z, kind) => { nodes.push({ x, z, kind }); adj.push([]); return nodes.length - 1 }
  const link = (a, b) => { if (a === b || adj[a].includes(b)) return; adj[a].push(b); adj[b].push(a) }
  const attach = (x, z) => {
    let best = null
    for (let i = 0; i < nodes.length; i++) {
      for (const j of adj[i]) {
        if (j < i) continue
        const a = nodes[i], b = nodes[j], ux = b.x - a.x, uz = b.z - a.z, L2 = ux * ux + uz * uz
        const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / L2)) : 0
        const d = Math.hypot(x - a.x - t * ux, z - a.z - t * uz)
        if (best === null || d < best.d) best = { i, j, t, d, L: Math.sqrt(L2) }
      }
    }
    const { i, j, t, L } = best
    if (t * L < N) return i
    if ((1 - t) * L < N) return j
    const n = add(nodes[i].x + (nodes[j].x - nodes[i].x) * t, nodes[i].z + (nodes[j].z - nodes[i].z) * t, 'way')
    adj[i].splice(adj[i].indexOf(j), 1)
    adj[j].splice(adj[j].indexOf(i), 1)
    link(i, n)
    link(n, j)
    return n
  }
  const R = TOWNSFOLK.ring
  const ring = Array.from({ length: R.nodes }, (_, k) => add(town.x + Math.cos((2 * Math.PI * k) / R.nodes) * R.r, town.z + Math.sin((2 * Math.PI * k) / R.nodes) * R.r, 'ring'))
  ring.forEach((n, k) => link(n, ring[(k + 1) % ring.length]))
  const ports = town.roads.map((pts) => {
    let prev = -1
    for (const [x, , z] of pts) {
      if (Math.hypot(x - town.x, z - town.z) <= R.r + N) continue
      const onto = prev < 0 ? attach(x, z) : prev
      prev = add(x, z, 'road')
      link(onto, prev)
    }
    if (prev < 0) throw new Error(`townGraph: ${town.id}'s road ${pts} never leaves the clearing`)
    return prev
  })
  if (town.paths.length !== town.buildings.length) throw new Error(`townGraph: ${town.id} has ${town.paths.length} paths for ${town.buildings.length} buildings`)
  const doors = town.paths.map(({ pts }, i) => {
    const last = pts[pts.length - 1]
    const onto = attach(last[0], last[2])
    const door = add(pts[0][0], pts[0][2], 'door')
    nodes[door].sill = doorSill(town.buildings[i])
    let prev = door
    for (let i = 1; i < pts.length - 1; i++) {
      const n = add(pts[i][0], pts[i][2], 'path')
      link(prev, n)
      prev = n
    }
    link(prev, onto)
    return door
  })
  const posts = town.posts.map(({ gate: [x, z] }) => {
    const onto = attach(x, z)
    const n = add(x, z, 'post')
    link(n, onto)
    return n
  })
  const works = town.works.map((w) => {
    if (w.kind !== 'smithy') return -1
    const { entry } = smithyLayout(w.anvils)
    const [x, z] = toWorld(w.x, w.z, w.yaw, entry.x, entry.z)
    const onto = attach(x, z)
    const n = add(x, z, 'work')
    link(n, onto)
    return n
  })
  const targets = nodes.map((_, i) => i).filter((i) => nodes[i].kind === 'ring' || nodes[i].kind === 'road' || nodes[i].kind === 'way')
  return { nodes, adj, doors, ring, targets, ports, posts, works }
}

/**
 * One town's day, three-free. `bodies` are the avatars as the sim needs them:
 * `{ heightM, height, gait, wheelbase, sitY, durations }`, heights in metres
 * and the rest in each asset's own units. `seats` are the stools in the world,
 * `{ x, z, top, r, lookX, lookZ }`; `heightAt(x, z, y)` the walk surface's.
 * `index` is the town's in `journeys` (journeys.js), which with `strider`,
 * `{ walk, fidget }` (its walk in m/s, its fidget clip's seconds), brings the
 * striders at the rails and the travellers leaving and arriving; without
 * them the rails stand empty. `hourAt(seconds)` is the hour of day at a room
 * time (clock.js WorldClock.hourAt), noon when absent.
 */
export class TownLife {
  constructor(town, { index, seed, bodies, seats, heightAt, journeys = null, strider = null, hourAt = () => 12 }) {
    if (!Array.isArray(bodies) || bodies.length === 0) throw new Error('TownLife: needs the bodies')
    if (typeof heightAt !== 'function') throw new Error('TownLife: needs heightAt')
    if (!journeys !== !strider) throw new Error('TownLife: the journeys and the strider come together')
    this.town = town
    this.index = index
    this.key = `town:${town.id}`
    this.seed = hash32(seed, index)
    this.journeys = journeys
    this.strider = strider
    this.bodies = bodies
    this.heightAt = heightAt
    this.hourAt = hourAt
    this.pull = { fire: 0, home: 0 }
    this.graph = townGraph(town)
    const { nodes, ring } = this.graph
    this.seats = seats.map((s) => {
      if (![s.x, s.z, s.top, s.r, s.lookX, s.lookZ].every(Number.isFinite)) throw new Error(`TownLife: a seat is { x, z, top, r, lookX, lookZ }: ${JSON.stringify(s)}`)
      let node = -1, at = Infinity
      for (const i of ring) {
        const d = Math.hypot(nodes[i].x - s.x, nodes[i].z - s.z)
        if (d < at) { at = d; node = i }
      }
      return { ...s, node, by: null }
    })
    this.all = []
    for (const f of town.folk) {
      const id = this.all.length
      const rand = mulberry32(hash32(this.seed, id))
      const body = TOWNSFOLK.bodies.indexOf(f.body)
      if (!(body >= 0 && body < bodies.length)) throw new Error(`TownLife: ${town.id}'s ${f.body} is not among the ${bodies.length} bodies`)
      const size = bodies[body].heightM * (1 + TOWNSFOLK.sizeVar * (2 * rand() - 1))
      const role = TRADES.roles[f.body]
      const c = this._person(id, body, size, this.graph.doors[f.home], between(rand, TOWNSFOLK.pace) * (role === 'child' ? TOWNSFOLK.childPace : 1), false)
      c.role = role
      c.trade = f.trade
      c.work = f.work
      this.all.push(c)
    }
    const S = TOWNSFOLK.strider
    // Travellers arrived this chapter, away until they do; each takes its journey member's body.
    if (journeys) for (let g = 0; g < S.guests; g++) this.all.push(this._person(this.all.length, 0, bodies[0].heightM, this.graph.doors[0], 1, true))
    for (const c of this.all) c.rand = () => roll(c)
    this.tethers = journeys ? town.posts.flatMap((p, post) => p.tethers.map((t) => ({ ...t, post, node: this.graph.posts[post], mount: null, want: null }))) : []
    this.mounts = Array.from({ length: journeys ? this.tethers.length + S.spare : 0 }, (_, id) => ({
      id, active: false, rs: 0, rand: null, x: 0, y: 0, z: 0, heading: 0, px: 0, py: 0, pz: 0, ph: 0, aim: 0,
      // tied at `tether`, led by `leader`, ridden by `rider`, settling onto `tether`, or gone; `reserved` by the one coming for it.
      state: 'gone', tether: null, leader: null, rider: null, reserved: false, clip: 'idle', cue: 0, speed: 0, hold: 0,
    }))
    for (const m of this.mounts) m.rand = () => roll(m)
    // Each port and post's worst walk and ride, for a departer's fetch: from any door to any post, and from any post or door to each port.
    if (journeys) {
      const far = (from, to) => { const { dist } = dijkstra(this.graph, from); return Math.max(...to.map((n) => dist[n])) }
      const { doors, posts, ports } = this.graph
      this.toPost = Math.max(...doors.map((d) => { const { dist } = dijkstra(this.graph, d); return Math.max(...posts.map((p) => dist[p])) }))
      this.toPort = ports.map((p) => ({ fromPost: far(p, posts), fromDoor: far(p, doors) }))
      if (![this.toPost, ...this.toPort.flatMap((p) => [p.fromPost, p.fromDoor])].every(Number.isFinite)) throw new Error(`TownLife: ${town.id}'s posts and ports are not all reached`)
    }
    this.plan = []
    this.next = 0
    this.led = 0
    // The departures whose travellers are still in town: the road draws them only once they have gone.
    this.holding = new Set()
    this.tick = null
    // The doors' one-shots of the last advance, each `{ sound, x, y, z, house }`, `house` the building's index.
    this.calls = []
    // The talkers' turns of the last advance, each `{ id, partner, chat, turn, x, y, z }`, for conversations.js to voice: `chat` the tick the two began at, `turn` counted from it.
    this.chatter = []
    this.voicing = false
    this.turnTick = 0
    this.homing = false
    this.grounded = true
    this.alpha = 0
    this.talks = 0
    this.caught = false
  }

  /** Stepped toward the room clock's `seconds`, at most `budget` ticks: placed and replayed from its chapter's start on the first call or past a chapter's skip. `caught` says whether it got there; returns the ticks stepped. */
  advance(seconds, budget = Infinity) {
    const tick = tickOf(seconds)
    if (this.tick === null || tick - this.tick > CHAPTER_S * TICK_HZ) this._placeAll(seconds)
    const from = this.tick
    const end = Math.min(tick, from + budget)
    this.calls.length = 0
    this.chatter.length = 0
    for (let t = from + 1; t <= end; t++) {
      if (t >= this.turnTick) { this._placeAll(t / TICK_HZ); continue }
      this.tick = t
      this._pull(t / TICK_HZ)
      this.homing = t >= this.turnTick - TOWNSFOLK.homing * TICK_HZ
      // The ground is only for drawing, so a replay reads it on the last two ticks alone, the pair the frame lerps between.
      this.grounded = t >= tick - 1
      // A replay's doors are not heard, only the last second's.
      this.voicing = t > tick - TICK_HZ
      while (this.next < this.plan.length && this.plan[this.next].tick <= t) this._start(this.plan[this.next++])
      for (const c of this.all) this._tick(c, t)
      for (const m of this.mounts) if (m.active) this._tickMount(m)
    }
    this.caught = end === tick
    this.alpha = Math.min(1, Math.max(0, (seconds - this.tick * TICK_S) * TICK_HZ))
    return end - from
  }

  get stats() {
    const states = { inside: 0, walk: 0, stand: 0, sit: 0, talk: 0, work: 0, away: 0 }
    for (const c of this.all) states[c.state]++
    const mounts = { tied: 0, led: 0, ridden: 0, settle: 0 }
    for (const m of this.mounts) if (m.active) mounts[m.state]++
    return { people: this.all.length, states, mounts, talks: this.talks, nodes: this.graph.nodes.length, seats: this.seats.length, taken: this.seats.filter((s) => s.by !== null).length }
  }

  _person(id, body, size, home, pace, guest) {
    return {
      id, body, home, size, k: size / this.bodies[body].height, pace, rs: 0, rand: null,
      x: 0, y: 0, z: 0, heading: 0, px: 0, py: 0, pz: 0, ph: 0, aim: 0,
      // inside (drawn by nobody), walk, stand, sit, talk, work (a job's hold) or away (gone down the road, or not yet come); the node it is at, the route on, and what its end is for: stand, sit, enter, errand, job; where it enters.
      state: 'inside', hidden: true, at: 0, route: [], wp: 0, then: 'stand', dest: 0,
      hold: 0, talked: 0, voice: 0, partner: null, seat: null, phase: '',
      clip: 'idle', left: 0, dur: 0, cycle: 0, cue: 0, speed: 0, from: -1,
      // A traveller's: where a guest comes from (`{ town, body }`, null for a resident), its job's steps, the strider it sits, the hop on or off (0 afoot, 1 in the saddle) between the ground point `hopA` and the saddle `hopB`, and its own body under a journey member's borrowed one.
      guest, origin: null, job: null, mount: null, hop: 0, phop: 0, hopA: null, hopB: null, own: null, planned: false,
      // Its trade (layers/trades.js castFolk), the town.works index it keeps or null, and its class (TRADES.roles); a guest is a traveller.
      trade: null, work: null, role: guest ? 'travel' : 'folk',
    }
  }

  /** This body and size for the chapter, a journey member's. */
  _become(c, member) {
    c.own = { body: c.body, size: c.size, k: c.k }
    c.body = member.body % this.bodies.length
    c.size = this.bodies[c.body].heightM * (1 + TOWNSFOLK.sizeVar * member.size)
    c.k = c.size / this.bodies[c.body].height
  }

  /** The hour's pulls to the fire and home (villagers.js NIGHT) at room time `seconds`. */
  _pull(seconds) {
    const h = this.hourAt(seconds)
    this.pull.fire = nightPull(h, NIGHT.fire)
    this.pull.home = nightPull(h, NIGHT.home)
  }

  _placeAll(seconds) {
    const { index, start } = chapterOf(seconds, this.key)
    this.tick = tickOf(start)
    this._pull(start)
    this.turnTick = tickAfter(start + CHAPTER_S)
    this.homing = false
    for (const s of this.seats) s.by = null
    for (const t of this.tethers) { t.mount = null; t.want = null }
    for (const m of this.mounts) this._gone(m)
    this.plan.length = 0
    this.next = 0
    this.led = 0
    this.holding.clear()
    for (const c of this.all) {
      if (c.own) { Object.assign(c, c.own); c.own = null }
      c.job = null
      c.mount = null
      c.hop = c.phop = 0
      c.planned = false
      c.rs = hash32(this.seed, c.id, index)
      // A guest keeps no trace of last chapter's visit, or a town woken late differs from one watched.
      if (c.guest) { Object.assign(c, { state: 'away', hidden: true, origin: null, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, heading: 0, ph: 0, aim: 0 }); continue }
      const door = this.graph.nodes[c.home]
      c.x = c.px = door.x
      c.z = c.pz = door.z
      // The field, never the eaves overhead.
      c.y = c.py = this.heightAt(c.x, c.z, -Infinity)
      c.heading = c.ph = c.aim = 0
      c.at = c.home
      c.partner = null
      c.seat = null
      c.talked = 0
      c.phase = ''
      this._inside(c, c.rand() * TOWNSFOLK.inside[1] * (1 + this.pull.home * NIGHT.longer))
    }
    if (this.journeys) this._plan(index, start)
  }

  /**
   * The chapter's journeys out of and into town: who leaves (a resident, of the
   * member's body if one is free) and when it sets off to be at the port end by
   * its t0, which guest arrives at each t1, and how many striders stand at the
   * rails at the start -- enough that each rider leaving finds one, few enough
   * that each rider arriving finds a free tether (the tethers go at t0).
   */
  _plan(index, start) {
    const J = this.journeys, S = TOWNSFOLK.strider, T = this.tethers.length
    const end = start + CHAPTER_S
    const rand = mulberry32(hash32(this.seed, index, 0x57d))
    const out = J.leaving(this.index, start, end)
    const inn = J.arriving(this.index, start, end)
    const fetch = (j) => {
      const P = this.toPort[j.route.stub]
      const prep = j.ride ? this.toPost / S.walk + S.untie + S.hop + P.fromPost / JOURNEYS.speed.ride : P.fromDoor / S.walk
      return Math.max(start + 5, j.t0 - prep - S.slack)
    }
    for (const j of out) {
      this.holding.add(j.id)
      j.members.forEach((member, k) => {
        const free = this.all.filter((c) => !c.guest && !c.planned)
        if (free.length === 0) throw new Error(`TownLife: ${this.town.id} has no one left to send down the road`)
        const same = free.filter((c) => c.body === member.body % this.bodies.length)
        const c = (same.length > 0 ? same : free)[(rand() * (same.length > 0 ? same : free).length) | 0]
        c.planned = true
        this._become(c, member)
        this.plan.push({ tick: tickAfter(fetch(j)), kind: j.ride ? 'depart' : 'walkout', c, j, k })
      })
    }
    let g = 0
    // Journeys never bring a body the town has; two arriving from different towns may share one, and the later takes a body no one here wears.
    const here = new Set(this.all.filter((o) => !o.guest).map((o) => o.body))
    for (const j of inn) j.members.forEach((member, k) => {
      const c = this.all.filter((o) => o.guest)[g++]
      if (!c) throw new Error(`TownLife: ${this.town.id} has more than ${S.guests} arriving in a chapter`)
      c.planned = true
      let body = member.body % this.bodies.length
      const spare = this.bodies.map((_, b) => b).filter((b) => !here.has(b))
      if (here.has(body) && spare.length > 0) body = spare[(rand() * spare.length) | 0]
      here.add(body)
      this._become(c, { ...member, body })
      c.origin = { town: j.from, body: J.bodies[member.body] }
      this.plan.push({ tick: tickAfter(j.t1), kind: j.ride ? 'ridein' : 'walkin', c, j, k })
    })
    this.plan.sort((p, q) => p.tick - q.tick)
    const leave = out.filter((j) => j.ride).map(fetch)
    const tied = inn.filter((j) => j.ride).map((j) => j.t1 + this.toPort[j.route.toStub].fromPost / JOURNEYS.speed.ride + S.slack)
    let lo = 0, hi = T
    for (const f of leave) lo = Math.max(lo, leave.filter((e) => e <= f).length - tied.filter((e) => e <= f).length)
    for (const j of inn) if (j.ride) hi = Math.min(hi, T - inn.filter((i) => i.ride && i.t1 <= j.t1).length + out.filter((o) => o.ride && o.t0 <= j.t1).length)
    if (lo > hi) throw new Error(`TownLife: ${this.town.id}'s chapter ${index} needs ${lo} striders at the rails and has room for ${hi}`)
    const n0 = clamp(Math.round(T * between(rand, S.fill)), lo, hi)
    const order = this.tethers.map((t, i) => [rand(), t]).sort((a, b) => a[0] - b[0]).map(([, t]) => t)
    for (let i = 0; i < n0; i++) this._tie(this._spare(index), order[i])
  }

  /** An idle mount, woken, its rolls salted by `salt`. */
  _spare(salt) {
    const m = this.mounts.find((o) => !o.active)
    if (!m) throw new Error(`TownLife: ${this.town.id} is out of striders`)
    m.active = true
    m.rs = hash32(this.seed, 0x5791de, m.id, salt)
    m.clip = 'idle'
    m.speed = 0
    return m
  }

  _gone(m) {
    m.active = false
    m.state = 'gone'
    m.tether = m.leader = m.rider = null
    m.reserved = false
  }

  /** Stood at `t`, facing its rail. */
  _tie(m, t) {
    m.state = 'tied'
    m.tether = t
    m.leader = m.rider = null
    t.mount = m
    t.want = null
    m.x = m.px = t.x
    m.z = m.pz = t.z
    m.y = m.py = this.heightAt(t.x, t.z, -Infinity)
    m.heading = m.ph = m.aim = t.heading
    m.hold = between(m.rand, TOWNSFOLK.strider.fidget)
    this._mgait(m, 0)
  }

  _mgait(m, v) {
    const clip = v > 0 ? 'walk' : 'idle'
    if (m.clip !== clip) { m.clip = clip; m.cue++ }
    m.speed = v
  }

  _toward(c, x, z) { return Math.atan2(-(z - c.z), x - c.x) }

  _play(c, clip, seconds, from = -1) {
    const body = this.bodies[c.body]
    c.clip = clip
    c.dur = c.left = seconds
    c.cycle = body.durations[clip] / c.pace
    c.cue++
    c.from = from
    const speed = body.gait[clip]
    if (clip === 'ride') c.speed = c.state === 'walk' ? JOURNEYS.speed.ride : 0
    else c.speed = speed === undefined ? 0 : speed * c.k * c.pace
  }

  /** Stood where it is, or sat in the saddle. */
  _still(c) { this._play(c, c.mount ? 'ride-idle' : 'idle', STEP_S) }

  _step(c) {
    if (c.state === 'talk' && c.clip !== 'idle') { this._play(c, 'idle', STEP_S); return }
    if (c.state === 'sit' && c.phase === 'down') { this._phase(c, 'hold'); return }
    if (c.state === 'sit' && c.phase === 'up') { this._rise(c); return }
    c.left = c.dur = STEP_S
  }

  _inside(c, wait) {
    c.state = 'inside'
    c.hidden = true
    c.hold = wait
    c.route.length = 0
    c.wp = 0
    this._play(c, 'idle', STEP_S)
  }

  /** Out of the door it is in by, on the sill facing away, heard. */
  _out(c) {
    const s = this.graph.nodes[c.at].sill
    c.x = c.px = s.x
    c.z = c.pz = s.z
    c.y = c.py = s.y
    c.heading = c.ph = c.aim = Math.atan2(-s.nz, s.nx)
    c.hidden = false
    this._door(c)
  }

  /** The door's one-shot at its sill, on a tick near enough the frame's to be heard (Townsfolk.voices). */
  _door(c) {
    if (!this.voicing) return
    const s = this.graph.nodes[c.at].sill
    this.calls.push({ sound: 'door', x: s.x, y: s.y + 1, z: s.z, house: this.graph.doors.indexOf(c.at) })
  }

  _leaveSeat(c) {
    if (c.seat === null) return
    c.seat.by = null
    c.seat = null
  }

  /** A path's nodes as route points, each between its ends `lane` to the right of the way it is walked, so two meeting pass. */
  _keepRight(path) {
    const { nodes } = this.graph, L = TOWNSFOLK.lane
    return path.map((k, i) => {
      const n = nodes[k]
      if (i === 0 || i === path.length - 1 || n.kind === 'door') return { x: n.x, z: n.z, node: k }
      const a = nodes[path[i - 1]], b = nodes[path[i + 1]], len = Math.hypot(b.x - a.x, b.z - a.z) || 1
      return { x: n.x + (L * (b.z - a.z)) / len, z: n.z - (L * (b.x - a.x)) / len, node: k }
    })
  }

  /** To `node` by the ways, then on through the points `extra`; `from` are points walked first, back out of a place off the ways (a rail). */
  _go(c, node, then, extra = [], from = []) {
    this._leaveSeat(c)
    const { parent } = dijkstra(this.graph, c.at, node)
    const path = pathTo(parent, c.at, node)
    // Stopped past its node (a chat, a stool), it walks back to it rather than cutting the corner.
    const at = this.graph.nodes[c.at]
    if ((path.length || from.length) && (from.length || Math.hypot(at.x - c.x, at.z - c.z) > TOWNSFOLK.node)) path.unshift(c.at)
    c.route = [...from.map(([x, z]) => ({ x, z, node: -1 })), ...this._keepRight(path)]
    for (const p of extra) c.route.push({ x: p.x, z: p.z, node: -1 })
    if (then === 'enter') c.route.push({ x: this.graph.nodes[node].sill.x, z: this.graph.nodes[node].sill.z, node: -1 })
    c.wp = 0
    c.then = then
    c.dest = node
    c.state = 'walk'
    this._play(c, c.mount ? 'ride' : 'walk', STEP_S)
    if (c.route.length === 0) this._arrive(c)
  }

  _errand(c) {
    if (this.homing) { this._go(c, c.home, 'enter'); return }
    const { fire, home } = this.pull
    const pairs = TOWNSFOLK.errands[c.role].map(([k, w]) => [k, k === 'home' ? w + home * NIGHT.weight.home : w])
    if (fire > 0) pairs.push(['fire', fire * NIGHT.weight.fire])
    const kind = pick(c.rand, pairs)
    if (kind === 'lead' && this._lead(c)) return
    if (c.work !== null && c.rand() < TOWNSFOLK.trade.work * (1 - home * NIGHT.work)) { this._trade(c); return }
    if (c.trade === 'potions' && c.rand() < TOWNSFOLK.trade.work * (1 - home * NIGHT.work)) { this._go(c, c.home, 'mind'); return }
    const { doors, targets } = this.graph
    if (kind === 'visit') {
      let door = doors[(c.rand() * doors.length) | 0]
      if (door === c.at) door = doors[(doors.indexOf(door) + 1) % doors.length]
      if (door !== c.at) { this._go(c, door, 'enter'); return }
    }
    if (kind === 'home' && c.at !== c.home) { this._go(c, c.home, 'enter'); return }
    if (kind === 'sit' || kind === 'fire') {
      const free = this.seats.filter((s) => s.by === null)
      if (free.length > 0) { this._seat(c, free[(c.rand() * free.length) | 0]); return }
    }
    if (kind === 'fire') {
      let node = this.graph.ring[(c.rand() * this.graph.ring.length) | 0]
      if (node === c.at) node = this.graph.ring[(this.graph.ring.indexOf(node) + 1) % this.graph.ring.length]
      this._go(c, node, 'gather')
      return
    }
    let node = targets[(c.rand() * targets.length) | 0]
    if (node === c.at) node = targets[(targets.indexOf(node) + 1) % targets.length]
    this._go(c, node, 'stand')
  }

  /** Its way onto `seat` (villagers.js _approach at its size): the feet short of the stool toward its look, and a point wide of them on its node's side. */
  _approach(c, seat) {
    const ax = seat.lookX - seat.x, az = seat.lookZ - seat.z, len = Math.hypot(ax, az)
    const ux = ax / len, uz = az / len
    const fore = Math.max(SIT.back * this.bodies[c.body].wheelbase * c.k, seat.r + SIT.clear)
    const n = this.graph.nodes[seat.node]
    const wide = (Math.sign(-uz * (n.x - seat.x) + ux * (n.z - seat.z)) || 1) * (seat.r + SIT.round * c.size)
    const feet = { x: seat.x + ux * fore, z: seat.z + uz * fore }
    return { feet, round: { x: feet.x - uz * wide, z: feet.z + ux * wide } }
  }

  _seat(c, seat) {
    const { feet, round } = this._approach(c, seat)
    this._go(c, seat.node, 'sit', [round, feet])
    c.seat = seat
    seat.by = c
  }

  _rise(c) {
    const { round } = this._approach(c, c.seat)
    const n = this.graph.nodes[c.at]
    this._go(c, c.at, 'errand', [round, { x: n.x, z: n.z }])
  }

  _phase(c, phase) {
    c.phase = phase
    const sit = this.bodies[c.body].durations.sit
    switch (phase) {
      case 'turn': c.aim = this._toward(c, c.seat.lookX, c.seat.lookZ); this._play(c, 'idle', STEP_S); break
      case 'down': this._play(c, 'sit', SIT_CUT[0] / c.pace); break
      case 'hold': c.hold = between(c.rand, TOWNSFOLK.sit) * (1 + this.pull.fire * NIGHT.sitLonger); this._play(c, 'idle-sit', STEP_S); break
      case 'up': this._play(c, 'sit', (sit - SIT_CUT[1]) / c.pace, SIT_CUT[1]); break
      default: throw new Error(`TownLife: no sit phase named ${phase}`)
    }
  }

  _arrive(c) {
    switch (c.then) {
      case 'stand': c.state = 'stand'; c.hold = between(c.rand, TOWNSFOLK.stand); this._play(c, 'idle', STEP_S); break
      case 'mind': { const s = this.graph.nodes[c.dest].sill; c.state = 'stand'; c.hold = between(c.rand, TOWNSFOLK.trade.mind); c.aim = Math.atan2(-s.nz, s.nx); this._play(c, 'idle', STEP_S); break }
      case 'gather': c.state = 'stand'; c.hold = between(c.rand, NIGHT.gather); c.aim = this._toward(c, this.town.x, this.town.z); this._play(c, 'idle', STEP_S); break
      case 'sit': c.state = 'sit'; this._phase(c, 'turn'); break
      case 'enter': this._door(c); this._inside(c, this._indoors(c)); break
      case 'errand': this._errand(c); break
      case 'job': this._jobStep(c); break
      default: throw new Error(`TownLife: a route ends in ${c.then}`)
    }
  }

  /** Seconds for a time indoors: a shopkeeper's `keep` times as long, and longer by the night's pull home. */
  _indoors(c) {
    return between(c.rand, TOWNSFOLK.inside) * (c.trade === 'inn' ? TOWNSFOLK.trade.keep : 1) * (1 + this.pull.home * NIGHT.longer)
  }

  _talk(a, b) {
    const hold = between(a.rand, TOWNSFOLK.talk.s)
    for (const [c, other, first] of [[a, b, true], [b, a, false]]) {
      c.state = 'talk'
      c.chat = this.tick
      c.turn = first ? 0 : 1
      c.partner = other
      c.hold = hold
      c.voice = 0.2 + c.turn * TOWNSFOLK.talk.turnS
      c.aim = this._toward(c, other.x, other.z)
      c.route.length = 0
      c.wp = 0
      this._play(c, 'idle', STEP_S)
    }
    this.talks++
  }

  _untalk(c) {
    for (const o of [c, c.partner]) {
      o.partner = null
      o.talked = TOWNSFOLK.talk.cool
      o.state = 'stand'
      o.hold = between(o.rand, TOWNSFOLK.stand)
      this._play(o, 'idle', STEP_S)
    }
  }

  // -- the striders and the road: jobs, each a run of steps (`job.step`), advanced by _jobStep as each route or hold ends ------

  /** A planned journey's traveller set going: a departer called off whatever it was doing, an arrival stood on the road at its port end. */
  _start({ kind, c, j, k }) {
    if (c.state === 'talk') this._untalk(c)
    this._leaveSeat(c)
    if (c.state === 'inside') this._out(c)
    c.hidden = false
    c.job = { kind, j, k, step: 0, mount: null, tether: null, dest: null, legs: 0 }
    if (kind === 'ridein' || kind === 'walkin') {
      const at = this.journeys.at(j, k, j.t1, {})
      c.x = c.px = at.x
      c.z = c.pz = at.z
      c.y = c.py = this.heightAt(at.x, at.z, -Infinity)
      c.heading = c.ph = c.aim = at.heading
      c.at = this.graph.ports[j.route.toStub]
    }
    this._jobStep(c)
  }

  _work(c, hold, aim = c.heading, clip = null) {
    c.state = 'work'
    c.hold = hold
    c.aim = aim
    c.route.length = 0
    c.wp = 0
    if (clip) this._play(c, clip, STEP_S)
    else this._still(c)
  }

  /** A tied mount no one is coming for, or null. */
  _pickMount(c) {
    const free = this.mounts.filter((m) => m.active && m.state === 'tied' && !m.reserved)
    if (free.length === 0) return null
    const m = free[(c.rand() * free.length) | 0]
    m.reserved = true
    return m
  }

  /** Up into the saddle of `m` from where it stands, or (`up` false) down to `to`. */
  _hop(c, m, up, to) {
    c.hopA = up ? { x: c.x, z: c.z } : { x: to[0], z: to[1] }
    c.hopB = { x: m.x, z: m.z }
    this._work(c, TOWNSFOLK.strider.hop, m.heading)
  }

  _landed(c) {
    const { hopA, hopB } = c
    c.hopA = c.hopB = null
    c.hop = c.mount && c.mount.state === 'ridden' ? 1 : 0
    const p = c.hop === 1 ? hopB : hopA
    c.x = p.x
    c.z = p.z
    if (c.hop === 0) c.mount = null
  }

  /** Gone down the road: the road draws it from here (Townsfolk._road). */
  _away(c) {
    const { j } = c.job
    if (!this.all.some((o) => o !== c && o.job !== null && o.job.j === j)) this.holding.delete(j.id)
    if (c.mount) this._gone(c.mount)
    c.mount = null
    c.hop = c.phop = 0
    c.job = null
    c.state = 'away'
    c.hidden = true
  }

  _jobStep(c) {
    if (c.job.marks) { this._tradeStep(c); return }
    const job = c.job, S = TOWNSFOLK.strider
    const now = this.tick * TICK_S
    const t = job.tether, m = job.mount
    const toward = (o) => this._toward(c, o.x, o.z)
    const pt = ([x, z]) => ({ x, z })
    const step = job.step++
    switch (`${job.kind}:${step}`) {
      // Fetch a strider, untie it, up, and off to the port end by t0.
      case 'depart:0': {
        const got = this._pickMount(c)
        if (!got) { job.step = 0; this._work(c, 2); return }
        job.mount = got
        job.tether = got.tether
        this._go(c, got.tether.node, 'job', [pt(got.tether.reach), pt(got.tether.stand)])
        return
      }
      case 'depart:1': this._work(c, S.untie, toward(m)); return
      case 'depart:2':
        t.mount = null
        m.tether = null
        m.state = 'ridden'
        m.rider = c
        c.mount = m
        this._hop(c, m, true)
        return
      case 'depart:3': {
        this._landed(c)
        job.at = this.journeys.at(job.j, 0, job.j.t0, {})
        this._go(c, this.graph.ports[job.j.route.stub], 'job', [job.at], [t.reach])
        return
      }
      case 'depart:4': this._work(c, Math.max(0, job.j.t0 - now), job.at.heading); return
      case 'depart:5': this._away(c); return
      // A party member to its place in the file behind the port end, and off at t0.
      case 'walkout:0':
        job.at = this.journeys.at(job.j, job.k, job.j.t0, {})
        this._go(c, this.graph.ports[job.j.route.stub], 'job', [job.at])
        return
      case 'walkout:1': this._work(c, Math.max(0, job.j.t0 - now), job.at.heading); return
      case 'walkout:2': this._away(c); return
      // Ridden in off the road to a free tether, down, tied, and indoors: a door of its own now.
      case 'ridein:0': {
        const free = this.tethers.filter((o) => o.mount === null && o.want === null)
        if (free.length === 0) throw new Error(`TownLife: ${this.town.id} has no free tether for a rider arriving at ${now}`)
        const got = this._spare(this.tick)
        Object.assign(got, { state: 'ridden', rider: c, x: c.x, z: c.z, y: c.y, px: c.x, pz: c.z, py: c.y, heading: c.heading, ph: c.heading })
        job.mount = c.mount = got
        c.hop = c.phop = 1
        job.tether = free[(c.rand() * free.length) | 0]
        job.tether.want = got
        this._go(c, job.tether.node, 'job', [pt(job.tether.reach), { x: job.tether.x, z: job.tether.z }])
        return
      }
      case 'ridein:1': this._work(c, 0, t.heading); return
      case 'ridein:2': this._tie(m, t); this._hop(c, m, false, t.stand); return
      case 'ridein:3': this._landed(c); this._work(c, S.untie, toward(m)); return
      case 'ridein:4': return this._settle(c, [t.reach])
      case 'walkin:0': return this._settle(c, [])
      // A strider walked on its rein from one rail to another (_lead began it): untied, led a leg or two, tied again.
      case 'lead:0': this._work(c, S.untie, toward(m)); return
      case 'lead:1': {
        t.mount = null
        m.tether = null
        m.state = 'led'
        m.leader = c
        const free = this.tethers.filter((o) => o.mount === null && o.want === null && o !== t)
        const other = free.filter((o) => o.post !== t.post)
        job.dest = other.length > 0 ? other[(c.rand() * other.length) | 0] : t
        job.dest.want = m
        job.legs = Math.round(between(c.rand, S.legs))
        job.step = 2
        return this._leadLeg(c, [t.reach])
      }
      case 'lead:2': return this._leadLeg(c, [])
      case 'lead:3':
        m.state = 'settle'
        m.tether = job.dest
        m.leader = null
        this._work(c, 1, toward(m))
        return
      case 'lead:4':
        if (m.state !== 'tied') { job.step = 4; this._work(c, 0.5, toward(m)); return }
        this._work(c, S.untie, toward(m))
        return
      case 'lead:5':
        m.reserved = false
        this.led--
        c.job = null
        this._go(c, job.dest.node, 'errand', [], [job.dest.reach])
        return
      default: throw new Error(`TownLife: a ${job.kind} job has no step ${step}`)
    }
  }

  /**
   * Its trade's round as a job of marks, each walked to straight and held at
   * with its clip: in from the ways at `node` through `in`, back out through
   * `out`. The smith works inside the smithy from its way in; a farmer and the
   * woodcutter go from their own door, through the field's gate or round the
   * house.
   */
  _trade(c) {
    const T = TOWNSFOLK.trade, w = this.town.works[c.work], r = c.rand
    const mark = ([x, z], h, clip, hold) => ({ x, z, h, clip, hold: between(r, hold) })
    // Local heading `h` (0 facing the work's +Z) to the world's.
    const face = (h) => { const [dx, dz] = toWorld(0, 0, w.yaw, Math.sin(h), Math.cos(h)); return Math.atan2(-dz, dx) }
    const at = (lx, lz) => toWorld(w.x, w.z, w.yaw, lx, lz)
    const marks = []
    let node, inn, out
    if (w.kind === 'smithy') {
      const L = smithyLayout(w.anvils), S = T.smith
      const entry = at(L.entry.x, L.entry.z)
      for (let k = Math.round(between(r, S.rounds)); k > 0; k--) {
        const a = L.stand.anvil[(r() * L.stand.anvil.length) | 0]
        marks.push(mark(at(L.stand.forge.x, L.stand.forge.z), face(L.stand.forge.h), 'idle', S.forge))
        marks.push(mark(at(a.x, a.z), face(a.h), 'strike', S.strike))
        marks.push(mark(at(L.stand.tub.x, L.stand.tub.z), face(L.stand.tub.h), 'gather', S.quench))
        marks.push(mark(at(a.x, a.z), face(a.h), 'strike', S.again))
      }
      node = this.graph.works[c.work]
      inn = [entry]
      out = [entry]
    } else if (w.kind === 'field') {
      const F = TRADES.field
      for (let k = Math.round(between(r, T.farm.spots)); k > 0; k--) {
        const row = w.rows[(r() * w.rows.length) | 0]
        marks.push(mark(at(row.x0 + 0.3 + r() * (row.x1 - row.x0 - 0.6), row.z + F.row / 2), face(Math.PI), 'gather', T.farm.tend))
      }
      node = c.home
      inn = [w.gateOut, w.gateIn]
      out = [w.gateIn, w.gateOut]
    } else if (w.kind === 'woodpile') {
      const W = TRADES.woodpile
      const [sx, sz] = at(0, W.stump + W.stand), [kx, kz] = at(0, W.stump)
      for (let k = Math.round(between(r, T.chop.rounds)); k > 0; k--) {
        marks.push(mark([sx, sz], Math.atan2(-(kz - sz), kx - sx), 'strike', T.chop.strike))
        // Stacked to one side, so the walk back to the stand clears the stump.
        marks.push(mark(at((r() < 0.5 ? -1 : 1) * (0.8 + 0.3 * r()), W.d / 2 + 0.45), face(Math.PI), 'gather', T.chop.stack))
      }
      node = c.home
      inn = w.via
      out = [...w.via].reverse()
    } else throw new Error(`TownLife: no round for a ${w.kind}`)
    c.job = { kind: w.kind, j: null, k: 0, step: 0, mount: null, tether: null, dest: null, legs: 0, node, in: inn.map(([x, z]) => ({ x, z })), out, marks }
    this._tradeStep(c)
  }

  /** Even steps walk to the next mark, odd ones hold it; past the last, or once the town homes, back out the way it came. */
  _tradeStep(c) {
    const job = c.job, step = job.step++, i = step >> 1
    if (step % 2 === 1) { const m = job.marks[i]; this._work(c, m.hold, m.h, m.clip); return }
    if (i < job.marks.length && !this.homing) { this._go(c, job.node, 'job', step === 0 ? [...job.in, job.marks[0]] : [job.marks[i]]); return }
    c.job = null
    this._go(c, job.node, 'errand', [], step === 0 ? [] : job.out)
  }

  /** An arrival's last step: a door of its own, walked to and gone in. */
  _settle(c, from) {
    const { doors } = this.graph
    c.home = doors[(c.rand() * doors.length) | 0]
    c.mount = null
    c.job = null
    this._go(c, c.home, 'enter', [], from)
  }

  /** An errand's lead, when a strider stands free and no departure is due soon. */
  _lead(c) {
    const S = TOWNSFOLK.strider
    if (!this.journeys || c.planned || this.led > 0 || this.homing || this.tick > this.turnTick - S.late * TICK_HZ) return false
    const soon = this.tick + S.clear * TICK_HZ
    for (let i = this.next; i < this.plan.length && this.plan[i].tick <= soon; i++) if (this.plan[i].kind === 'depart') return false
    if (this.all.some((o) => o.job !== null && o.job.kind === 'depart' && o.job.step <= 1)) return false
    const m = this._pickMount(c)
    if (!m) return false
    this.led++
    c.job = { kind: 'lead', j: null, k: 0, step: 0, mount: m, tether: m.tether, dest: null, legs: 0 }
    this._go(c, m.tether.node, 'job', [{ x: m.tether.reach[0], z: m.tether.reach[1] }, { x: m.tether.stand[0], z: m.tether.stand[1] }])
    return true
  }

  _leadLeg(c, from) {
    const job = c.job
    if (job.legs > 0 && !this.homing) {
      job.legs--
      job.step = 2
      const { targets } = this.graph
      this._go(c, targets[(c.rand() * targets.length) | 0], 'job', [], from)
      return
    }
    job.step = 3
    const d = job.dest
    this._go(c, d.node, 'job', [{ x: d.reach[0], z: d.reach[1] }, { x: d.stand[0], z: d.stand[1] }], from)
  }

  /** A mount's tick: fidgeting at its rail, under its rider, on its rein, or walking itself onto its tether. */
  _tickMount(m) {
    m.px = m.x; m.py = m.y; m.pz = m.z; m.ph = m.heading
    const S = TOWNSFOLK.strider, dt = TICK_S, walk = this.strider.walk
    switch (m.state) {
      case 'tied':
        m.hold -= dt
        if (m.hold > 0) break
        if (m.clip === 'fidget') { m.clip = 'idle'; m.hold = between(m.rand, S.fidget) } else { m.clip = 'fidget'; m.hold = this.strider.fidget }
        m.cue++
        break
      case 'ridden': {
        const r = m.rider
        if (r.hop >= 1) { m.x = r.x; m.z = r.z; m.heading = r.heading }
        this._mgait(m, r.state === 'walk' && r.hop >= 1 ? r.speed : 0)
        break
      }
      case 'led': {
        const L = m.leader, dx = L.x - m.x, dz = L.z - m.z, d = Math.hypot(dx, dz)
        if (d > S.rein + (m.speed > 0 ? 0 : 0.3)) {
          m.aim = Math.atan2(-dz, dx)
          const v = Math.min(1.5 * walk, (d - S.rein) / dt)
          const turned = this._turn(m, dt)
          m.x += Math.cos(m.heading) * v * dt * turned
          m.z -= Math.sin(m.heading) * v * dt * turned
          this._mgait(m, v)
        } else this._mgait(m, 0)
        break
      }
      case 'settle': {
        const t = m.tether, dx = t.x - m.x, dz = t.z - m.z, d = Math.hypot(dx, dz)
        if (d > 0.05) {
          const s = Math.min(d, walk * dt)
          m.aim = Math.atan2(-dz, dx)
          this._turn(m, dt)
          m.x += (dx / d) * s
          m.z += (dz / d) * s
          this._mgait(m, walk)
          break
        }
        m.aim = t.heading
        this._turn(m, dt)
        this._mgait(m, 0)
        if (Math.abs(swing(m.heading, m.aim)) < 0.02) this._tie(m, t)
        break
      }
      default: throw new Error(`TownLife: no mount state named ${m.state}`)
    }
    if (this.grounded) m.y = this._floor(m)
  }

  /** The ground under `b` from its last tick's height, re-read once it has moved or a second on: one standing still stands on what it stood on. */
  _floor(b) {
    if (b.x !== b.fx || b.z !== b.fz || b.y !== b.fy || this.tick - b.ft >= TICK_HZ) {
      b.fx = b.x; b.fz = b.z; b.fy = b.y; b.ft = this.tick
      b.fh = this.heightAt(b.x, b.z, b.y)
    }
    return b.fh
  }

  _meet(c) {
    const busy = (o) => o.talked > 0 || o.seat !== null || o.partner !== null || o.job !== null
    if (this.homing || busy(c)) return null
    for (const o of this.all) {
      if (o === c || o.hidden || busy(o) || (o.state !== 'walk' && o.state !== 'stand')) continue
      if (Math.hypot(o.x - c.x, o.z - c.z) <= TOWNSFOLK.talk.m) return o
    }
    return null
  }

  _turn(c, dt) {
    const s = swing(c.heading, c.aim)
    c.heading += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * dt)
    return Math.max(0, Math.cos(s))
  }

  /** A step along the route at the gait. A stool's feet and a job's mark are walked onto straight, so the turn's circle cannot orbit them. */
  _follow(c, dt) {
    const step = c.speed * dt
    let left = step
    while (left > 0) {
      const p = c.route[c.wp]
      const d = Math.hypot(p.x - c.x, p.z - c.z)
      const last = c.wp === c.route.length - 1
      const onto = (c.then === 'sit' || c.then === 'job' || c.then === 'enter') && last
      if (d <= (onto ? TOWNSFOLK.sitNear : TOWNSFOLK.node)) {
        if (p.node >= 0) c.at = p.node
        c.wp++
        if (c.wp >= c.route.length) { c.route.length = 0; c.wp = 0; this._arrive(c); return }
        continue
      }
      c.aim = this._toward(c, p.x, p.z)
      const m = Math.min(left, d)
      const turned = this._turn(c, (dt * m) / step)
      if (onto) { c.x += ((p.x - c.x) / d) * m; c.z += ((p.z - c.z) / d) * m } else { c.x += Math.cos(c.heading) * m * turned; c.z -= Math.sin(c.heading) * m * turned }
      left -= m
    }
  }

  _tick(c, tick) {
    c.px = c.x; c.py = c.y; c.pz = c.z; c.ph = c.heading
    const dt = TICK_S
    c.talked = Math.max(0, c.talked - dt)
    c.phop = c.hop
    if (this.homing && c.state !== 'inside' && c.state !== 'away' && c.job === null) {
      c.hold = Math.min(c.hold, 0)
      if (c.state === 'walk' && !(c.then === 'enter' && c.dest === c.home) && c.then !== 'sit' && c.then !== 'errand') this._go(c, c.home, 'enter')
    }
    switch (c.state) {
      case 'inside':
        c.hold -= dt
        if (c.hold > 0 || this.homing) break
        if (c.at === c.home && this.pull.home > 0 && c.rand() < this.pull.home * NIGHT.stay) c.hold = this._indoors(c)
        else { this._out(c); this._errand(c) }
        break
      case 'walk':
        if (tick % TOWNSFOLK.talk.everyTicks === 0) {
          const o = this._meet(c)
          if (o) { this._talk(c, o); break }
        }
        this._follow(c, dt)
        break
      case 'stand':
        c.hold -= dt
        this._turn(c, dt)
        if (tick % TOWNSFOLK.talk.everyTicks === 0) {
          const o = this._meet(c)
          if (o) { this._talk(c, o); break }
        }
        if (c.hold <= 0) this._errand(c)
        break
      case 'sit':
        if (c.phase === 'turn') {
          this._turn(c, dt)
          if (Math.abs(swing(c.heading, c.aim)) < 0.02) this._phase(c, 'down')
        } else if (c.phase === 'hold') {
          c.hold -= dt
          if (c.hold <= 0) this._phase(c, 'up')
        }
        break
      case 'talk':
        c.hold -= dt
        c.aim = this._toward(c, c.partner.x, c.partner.z)
        this._turn(c, dt)
        c.voice -= dt
        if (c.voice <= 0) {
          c.voice += 2 * TOWNSFOLK.talk.turnS
          const gesture = TALKS[(c.rand() * TALKS.length) | 0]
          this._play(c, gesture, this.bodies[c.body].durations[gesture] / c.pace)
          if (this.voicing) this.chatter.push({ id: c.id, partner: c.partner.id, chat: c.chat, turn: c.turn, x: c.x, y: c.y + c.size * TOWNSFOLK.talk.mouth, z: c.z })
          c.turn += 2
        }
        if (c.hold <= 0) this._untalk(c)
        break
      case 'work':
        c.hold -= dt
        this._turn(c, dt)
        if (c.hopA) {
          const u = clamp(1 - c.hold / TOWNSFOLK.strider.hop, 0, 1)
          c.hop = c.mount.state === 'ridden' ? u : 1 - u
          c.x = c.hopA.x + (c.hopB.x - c.hopA.x) * c.hop
          c.z = c.hopA.z + (c.hopB.z - c.hopA.z) * c.hop
        }
        if (c.hold <= 0 && Math.abs(swing(c.heading, c.aim)) < 0.02) this._jobStep(c)
        break
      case 'away': break
      default: throw new Error(`TownLife: no state named ${c.state}`)
    }
    c.left -= dt
    if (c.left <= 0) this._step(c)
    if (c.hidden || !this.grounded) return
    c.y = this._floor(c)
    // Up and down its door's stoop: the door it is at is the only one it can be on.
    const at = this.graph.nodes[c.at]
    if (at.kind === 'door') c.y = Math.max(c.y, stoopY(at.sill, c.x, c.z))
    if (c.state === 'sit') {
      const on = c.phase === 'hold' ? 1 : c.phase === 'down' ? 1 - c.left / c.dur : c.phase === 'up' ? c.left / c.dur : 0
      c.y += Math.min(1, Math.max(0, on)) * (c.seat.top - this.bodies[c.body].sitY * c.k - c.y)
    }
  }
}

const UP = new THREE.Vector3(0, 1, 0)
const _quat = new THREE.Quaternion()
const _pos = new THREE.Vector3()
const _scl = new THREE.Vector3()
const _mat = new THREE.Matrix4()
const _hand = new THREE.Vector3()
const _head = new THREE.Vector3()
const _shoveOut = { x: 0, z: 0, r: 0 }
const _side = new THREE.Vector3()
const _along = new THREE.Vector3()
const _across = new THREE.Vector3()
const STEADY = [1, 1, 1]
/** A smithy's forge flame in the world: in the hood's mouth, on the hearth. */
const forgeAt = (w) => {
  const { fire } = smithyLayout(w.anvils)
  const [x, z] = toWorld(w.x, w.z, w.yaw, fire[0], fire[2])
  return { x, y: w.y + fire[1], z }
}

export class Townsfolk {
  /**
   * @param opts.towns     planTowns()'s towns
   * @param opts.walk      WalkSurface: heightAt, the ground they and the stools stand on
   * @param opts.field     V2Height: heightAt, for the hearths
   * @param opts.bank      buildRockBank()'s answer, for the fire ring
   * @param opts.textures  the prop atlas
   * @param opts.cards     the shared LitterCards the far striders are drawn by
   * @param opts.patch     (material, cacheKey) => material, the lighting patch
   * @param opts.seed      the world's seed
   * @param opts.journeys  journeys.js Journeys over the roads, if any: the striders at the rails and the travellers
   * @param opts.bond      wild-striders.js's { trusted, grown }: a tied strider fed a fish trusts her, as a wild one does
   * @param opts.tamed     (key) => whether any player in the room has tamed the strider (WildStriders.isTamed): one tamed trusts every player
   * @param opts.tell      (key, pose) => her taming of one told the room (WildStriders.tellTamed)
   * @param opts.eat       (lure) => true once her hand holding it has lost it
   * @param opts.feed      (lure) => the record she handed a townsperson from that hand, or null once the hand has lost it
   * @param opts.harm      (n, why) => her hurt by a maddened tied strider (_fury)
   * @param opts.hourAt    (seconds) => the hour of day at a room time (clock.js WorldClock.hourAt), for the evening's fire and the night's homes
   */
  constructor(scene, { towns, walk, field, bank, textures, cards, patch, seed = 1, journeys = null, bond = { trusted: new Set(), grown: new Map() }, tamed = (key) => bond.trusted.has(key), tell = () => {}, eat = () => false, feed = () => null, harm = () => {}, hourAt } = {}) {
    if (!Array.isArray(towns)) throw new Error('Townsfolk: needs the towns')
    this.tamed = tamed
    this.tell = tell
    if (typeof hourAt !== 'function') throw new Error('Townsfolk: needs hourAt')
    this.hourAt = hourAt
    if (!walk || typeof walk.heightAt !== 'function') throw new Error('Townsfolk: needs the WalkSurface')
    if (typeof patch !== 'function') throw new Error('Townsfolk: needs the lighting patch')
    this.scene = scene
    this.towns = towns
    this.walk = walk
    this.crowd = (x, z, pad) => this.folkAt(x, z, pad)
    this.journeys = journeys
    this.bond = bond
    this.eat = eat
    this.feed = feed
    this.harm = harm
    // A townsperson's fedKey (`${town}:${id}`, or `r<journey>:<member>` on the road) -> what she fed them and when (hadMeal): `{ last, size, scare, wonder, hurt, poison }`, outliving its town's sleep.
    this.fed = new Map()
    // Her lure held to a townsperson's mouth, and for how long (_offer).
    this.offer = { lure: null, c: null, t: 0 }
    // The folk of the town house she is in (TownResidents), fed as the drawn ones are; null outdoors.
    this.inside = null
    // The meals eaten here and heard from the room since the last drainAte, `{ key, react, hurt, until }`.
    this.ate = []
    // Whether the tied striders near her strike at her from their rails (madden).
    this.maddened = false
    // Keys of the tied striders she rides (WildStriders.borrow), hidden at their rails meanwhile.
    this.lent = new Set()
    // `${town}:${id}` of each child gone missing (conversations.js lost): the sim keeps them, nothing draws or hears them.
    this.missing = new Set()
    this.treats = 0
    this.now = 0
    this.feet = null
    this.outbox = []
    // Those she is talking with or being come to by, told to the room (_tellTalks).
    this.talking = new Set()
    // Every town's hearth draws this one, built at boot on level ground (hearth.js hearthKit).
    this.kit = hearthKit(bank, hash32(seed, 0x4ea7), () => 0, textures, patch, { decimate: false })
    this.hearthOpts = { field, bank, textures, patch, kit: this.kit }
    this.seed = seed
    this.batch = new THREE.Group()
    this.batch.name = 'v2-townsfolk'
    scene.add(this.batch)
    this.materials = []
    // One pool a mesh, so every person drawn is one of two draws (a tier, a fade state); a trade is the skin its puppet wears.
    this.pools = TOWNSFOLK.meshes.map((id) => {
      const plain = makeSettledMaterial(`townsfolk-${id}`)
      this.materials.push(plain)
      const mats = Array.from({ length: TOWNSFOLK.puppets * TRADES.wear[id].length }, () => {
        const m = makePuppetMaterials(`townsfolk-${id}`, plain)
        this.materials.push(m.in, m.out)
        return m
      })
      return { id, plain, mats, free: [], puppets: [] }
    })
    this.toolMat = new THREE.MeshLambertMaterial({ vertexColors: true })
    this.materials.push(this.toolMat)
    // As many of each as there are puppets of a body: one smith and one woodcutter a town.
    this.tools = Object.fromEntries(Object.entries(TOWNSFOLK.tools).map(([name, dims]) => {
      const geometry = toolGeometry(dims, name === 'axe')
      const meshes = Array.from({ length: TOWNSFOLK.puppets }, () => {
        const m = new THREE.Mesh(geometry, this.toolMat)
        m.matrixAutoUpdate = false
        m.visible = false
        m.frustumCulled = false
        this.batch.add(m)
        return m
      })
      return [name, { geometry, meshes }]
    }))
    // Its materials are the caller's to light, as these are.
    this.striders = journeys ? new Striders(scene, { walk, cards }) : null
    this.bodies = null
    this.hearthScale = 1
    // The perf trace's split of the layer (main.js townsPeople, townsStriders, townsFires): a part off is neither stepped nor drawn.
    this.parts = { people: true, striders: true, fires: true }
    // Town index -> { life, hearth, forge } for each town alive.
    this.alive = new Map()
    // The travellers on the roads near her, `${journey}:${member}` -> { j, k, c, m } (a person, and its mount if it rides).
    this.road = new Map()
    this.roadAt = -Infinity
    this.onRoad = []
    this.ids = 0
    this.frame = 0
    this.starved = 0
    // The townsfolk drawn last frame, at most TOWNSFOLK.puppets a body: all that folkAt and the shove look at.
    this.shown = []
    this.ranks = new Array(TOWNSFOLK.bodies.length).fill(0)
    this.greets = 0
    this.dread = []
    this.screamed = []
    this.loaded = false
    this.lazy = lazyLoad(() => this.load())
    this.ready = this.lazy.ready
  }

  async load() {
    const [strider, wear, ...assets] = await Promise.all([this.striders ? loadStriderGlb() : null, Promise.all(TOWNSFOLK.meshes.map(loadWear)), ...TOWNSFOLK.meshes.map((id) => loadBipedGlb(meshUrl(id)))])
    this.setAssets(assets, wear, strider)
    return true
  }

  /** Photograph the striders' card (Striders.bakeCards); after `ready`. */
  bakeCards(renderer) {
    if (this.striders) this.striders.bakeCards(renderer)
  }

  /** `assets` and `wear` (people.js loadWear) a mesh each, in TOWNSFOLK.meshes order. */
  setAssets(assets, wear, strider = null) {
    if (!this.striders !== !strider) throw new Error('Townsfolk: the strider asset comes with the journeys')
    if (strider) this.striders.setAsset(strider)
    const meshes = assets.map((asset, i) => {
      const right = asset.arms && asset.arms.find((a) => a.side === -1)
      const left = asset.arms && asset.arms.find((a) => a.side === 1)
      if (!right || !left) throw new Error(`Townsfolk: ${TOWNSFOLK.meshes[i]} names no pair of arms -- re-ship it`)
      // Before any puppet is made, so a baked one bakes it.
      for (const name of Object.keys(ARM_CLIPS)) asset.clips.push(armClip(asset, name))
      if (!(asset.gait.run > 0)) throw new Error(`Townsfolk: ${TOWNSFOLK.meshes[i]} has no run gait`)
      for (const name of CLIPS) if (!asset.clips.some((c) => c.name === name)) throw new Error(`Townsfolk: ${TOWNSFOLK.meshes[i]} has no ${name} clip`)
      const durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
      if (!(durations.sit > SIT_CUT[1])) throw new Error(`Townsfolk: ${TOWNSFOLK.meshes[i]}'s sit clip is ${durations.sit} s, cut at ${SIT_CUT}`)
      const pool = this.pools[i]
      pool.plain.map = asset.map
      setSkins(pool.plain, wear[i].array, NO_GLOW)
      for (const mats of pool.mats) {
        for (const m of [mats.in, mats.out]) { m.map = asset.map; m.needsUpdate = true }
        const p = makePuppet(asset, mats, { clipFade: 0.25 })
        p.pool = i
        pool.puppets.push(p)
      }
      pool.free = pool.puppets.slice()
      return { asset, sitY: underside(asset, 'idle-sit').y, ride: underside(asset, 'ride'), wrist: boneIndex(asset, right.wrist), elbow: boneIndex(asset, right.elbow), left: { wrist: boneIndex(asset, left.wrist), elbow: boneIndex(asset, left.elbow) }, shoulders: [boneIndex(asset, left.shoulder), boneIndex(asset, right.shoulder)], durations, heave: asset.clips.some((c) => c.name === 'heave') ? heaveHands(asset, [right, left]) : null }
    })
    // A trade's body is its mesh's, scaled to its stature and squashed (TRADES.squash): `height`, `sitY` and `ride` are as drawn at k = 1.
    this.bodies = TOWNSFOLK.bodies.map((trade) => {
      const { mesh, skin } = wearOf(trade)
      const pool = TOWNSFOLK.meshes.indexOf(mesh), m = meshes[pool], squash = TRADES.squash[trade] ?? 1
      return { ...m, pool, skin, skins: wear[pool].array, map: wear[pool].maps[skin - 1], squash, heightM: TRADES.heightM[trade], height: m.asset.height * squash, gait: m.asset.gait, wheelbase: m.asset.wheelbase, sitY: m.sitY * squash, ride: m.ride.clone().setY(m.ride.y * squash) }
    })
    // One hearth for every body: grown so its stools' tops meet the mean seated underside.
    this.hearthScale = this.bodies.reduce((s, b) => s + (b.sitY / b.height) * b.heightM, 0) / this.bodies.length / SEAT_M
    this.loaded = true
  }

  /** Every town's hearth flame, woken or not: the clearing is flattened to `town.y`. */
  get hearths() {
    return this.towns.map((t) => ({ x: t.x, y: t.y + HEARTH.fire.lift * this.hearthScale, z: t.z }))
  }

  /** The hearths and the smithies' forges, for ambience.js. */
  get fires() {
    return [...this.hearths, ...this.towns.flatMap((t) => t.works.filter((w) => w.kind === 'smithy').map(forgeAt))]
  }

  get stats() {
    let people = 0, shown = 0, mounts = 0
    for (const { life } of this.alive.values()) {
      people += life.all.length
      for (const c of life.all) if (c.puppet) shown++
      for (const m of life.mounts) if (m.active) mounts++
    }
    return { alive: this.alive.size, people, shown, mounts, road: this.road.size, starved: this.starved + (this.striders ? this.striders.starved : 0), greets: this.greets, hearthScale: +this.hearthScale.toFixed(2) }
  }

  /** `graph` is its town's (townGraph), null for a traveller off the road. */
  _entity(c, graph = null) {
    return Object.assign(c, { graph, pose: { x: 0, y: 0, z: 0, heading: 0, k: c.k, speed: 0, clip: 'idle', hop: 0, held: -1 }, lod: LOD_TIERS, puppet: null, greet: null, hand: null, storm: null, wire: null, told: null, tellAt: 0, lag: false, flee: null, scream: 0, saddle: null, cool: 0, gcue: 0, shove: { x: 0, z: 0 }, side: 1, stuck: 0, coast: -1, coasting: false, gliding: false, sim: null, fedKey: null, grow: 1, red: false })
  }

  _wake(i) {
    const town = this.towns[i]
    const s = this.hearthScale
    const hearth = new Hearth(this.scene, this.hearthOpts.field, { ...this.hearthOpts, at: town, seed: hash32(this.seed, i, 0x4ea7), scale: s })
    const seats = hearth.stools.map((st) => ({ x: hearth.x + st.x * s, z: hearth.z + st.z * s, top: hearth.y + st.top * s, r: st.r * s, lookX: hearth.x, lookZ: hearth.z }))
    const J = this.striders ? { journeys: this.journeys, strider: this.striders.sim } : {}
    const life = new TownLife(town, { index: i, seed: this.seed, bodies: this.bodies, seats, heightAt: (x, z, y) => this.walk.heightAt(x, z, y), hourAt: this.hourAt, ...J })
    for (const c of life.all) {
      this._entity(c, life.graph)
      c.missing = this.missing.has(`${i}:${c.id}`)
      c.fedKey = `${i}:${c.id}`
      c.wire = `${HOME_WIRE}${i},${c.id}`
    }
    for (const m of life.mounts) {
      const key = `town:${i}:${m.id}`
      Object.assign(m, mountFields(1, key), { key, base: striderSize(hash32(this.seed, i, m.id, 0x512e) / 4294967296), treat: null, held: null, singe: 0, hurtAt: -Infinity, red: false })
    }
    // The smithy's forge burns all day; its flame's shader reads world space, so it hangs off the scene.
    const smithy = town.works.find((w) => w.kind === 'smithy')
    let forge = null
    if (smithy) {
      const f = forgeAt(smithy)
      forge = new Flames(1, CAMPFIRE)
      forge.place(0, f.x, f.y, f.z, { height: CAMPFIRE.height * TOWNSFOLK.forge, radius: CAMPFIRE.radius * TOWNSFOLK.forge })
      this.scene.add(forge.group)
    }
    this.alive.set(i, { life, hearth, forge })
  }

  _sleep(i) {
    const { life, hearth, forge } = this.alive.get(i)
    if (forge) {
      forge.group.removeFromParent()
      forge.dispose()
    }
    for (const c of life.all) this._release(c)
    for (const m of life.mounts) this.striders.release(m)
    hearth.dispose()
    this.alive.delete(i)
  }

  _release(c) {
    if (!c.puppet) return
    c.puppet.release()
    this.batch.remove(c.puppet.group)
    this.pools[c.puppet.pool].free.push(c.puppet)
    c.puppet = null
    c.coast = -1
    c.coasting = c.gliding = false
  }

  /** Hides the woken towns' hearths and forges now. `update` does it each frame, but not while the layer is switched off and unstepped. */
  hideFires() {
    for (const { hearth, forge } of this.alive.values()) {
      hearth.group.visible = hearth.flames.group.visible = false
      if (forge) forge.group.visible = false
    }
  }

  /** Once a frame: towns woken and let go by her distance, each alive one stepped to the clock (those catching up sharing the replay budget), the travellers near her on the roads, and all of it drawn nearest first, the striders before their riders; `torches` her lit torch tips, which singe the tied striders (SINGE). */
  update(feet, head, seconds, dt, t, lures = [], dread = [], torches = []) {
    if (!this.loaded) {
      if (this._near(head, seconds)) this.lazy.want()
      return
    }
    this.now = seconds
    this.feet = feet
    this.frame++
    this.dread = dread
    this.torches = torches
    const [wake, sleep] = TOWNSFOLK.live
    this.towns.forEach((town, i) => {
      const d = Math.hypot(town.x - head.x, town.z - head.z) - town.radius
      if (!this.alive.has(i) && d < wake) this._wake(i)
      else if (this.alive.has(i) && d > sleep) this._sleep(i)
    })
    this.settle(seconds)
    const parts = this.parts
    const drawn = [], mounts = []
    for (const { life, hearth, forge } of this.alive.values()) {
      if (parts.fires) {
        hearth.update(head.x, head.y, head.z, t)
        if (forge) forge.update(t, STEADY, head)
      } else {
        hearth.group.visible = hearth.flames.group.visible = false
      }
      if (forge) forge.group.visible = parts.fires
      if (!life.caught) continue
      for (const c of parts.people ? life.all : []) {
        if (c.missing) {
          this._release(c)
          continue
        }
        if (c.hidden && !c.puppet && !c.greet && !c.lag) continue
        // Past the ladder with no puppet there is nothing to pose or draw; the sim's own position is enough to know when she comes back into range.
        if (c.lod === LOD_TIERS && !c.puppet && c.greet === null && !c.lag) {
          c.lod =critterTier(c.size, Math.hypot(c.x - head.x, c.y - head.y, c.z - head.z), c.lod, LOD_TIERS)
          if (c.lod === LOD_TIERS) continue
        }
        // A coasting body (_glide) is carried by the shader between its sim's ticks: posed and drawn again only when the tick turns.
        c.coasting = c.coast === life.tick && life.alpha < 1 && c.greet === null && !c.lag && !c.hidden
        c.sim = life
        if (!c.coasting) this._pose(c, life.alpha, feet, seconds, dt)
        c.dist = Math.hypot(c.pose.x - head.x, c.pose.y - head.y, c.pose.z - head.z)
        drawn.push(c)
      }
      for (const m of parts.striders ? life.mounts : []) {
        if (!m.active && !m.puppet) continue
        this._feed(m, dt, lures)
        this._poseMount(m, life.alpha)
        this._fury(m, dt, head)
        this._shy(m, dt, head, seconds, lures)
        this._singe(m, dt, head, seconds)
        m.dist = Math.hypot(m.pose.x - head.x, m.pose.y - head.y, m.pose.z - head.z)
        mounts.push(m)
      }
    }
    if (this.striders) {
      this._road(feet, seconds, head, dt, drawn, mounts)
      if (!parts.people) drawn.length = 0
      if (!parts.striders) mounts.length = 0
      mounts.sort((a, b) => a.dist - b.dist)
      this.striders.begin()
      for (const m of mounts) {
        this.striders.draw(m, dt)
        const p = m.puppet, red = redAt(m.hurtAt, seconds)
        if (p && p.baked && (red > 0 || m.red)) { tintFor(p, m.hue, STRIDER.tint); reddened(p.tint, red) }
        m.red = red > 0
      }
    }
    drawn.sort((a, b) => a.dist - b.dist)
    this.ranks.fill(0)
    for (const c of drawn) this._draw(c, dt)
    this.shown.length = 0
    for (const c of drawn) if (c.puppet) this.shown.push(c)
    this._offer(lures, dt)
    this._tellTalks(seconds)
    this._tools()
    if (this.striders) this.striders.end()
  }

  /** A town or a traveller within LOAD_LEAD_M of waking, checked as often as the road is: time to fetch the bodies before anyone needs one. */
  _near(head, seconds) {
    if (seconds < this.roadAt) return false
    this.roadAt = seconds + TOWNSFOLK.road.every
    const wake = TOWNSFOLK.live[0] + LOAD_LEAD_M
    if (this.towns.some((town) => Math.hypot(town.x - head.x, town.z - head.z) - town.radius < wake)) return true
    if (!this.striders) return false
    const J = this.journeys, at = {}
    return J.onRoad(seconds, this.onRoad).some((j) => {
      J.at(j, 0, seconds, at)
      return Math.hypot(at.x - head.x, at.z - head.z) < TOWNSFOLK.road.m + LOAD_LEAD_M
    })
  }

  /** Each alive town stepped to the clock, those catching up sharing the replay budget; nothing drawn. */
  settle(seconds) {
    if (!this.loaded) return
    let budget = TOWNSFOLK.replay
    for (const { life } of this.alive.values()) {
      if (life.caught) life.advance(seconds)
      else budget -= life.advance(seconds, budget)
    }
  }

  /** A frame while she is in one of the town houses: the towns settled to the clock, and what she feeds the house's folk (`inside`), stood at `feet`. */
  stepInside(seconds, feet, lures, dt) {
    this.settle(seconds)
    this.now = seconds
    this.feet = feet
    this._offer(lures, dt)
  }

  /** The doors heard since the last step, each `{ sound, x, y, z }`, but those of `quiet` ({ t, i }, the house she is in), whose own residents sound them. */
  voices(into, quiet = null) {
    for (const [t, { life }] of this.alive) {
      for (const v of life.calls) if (!quiet || quiet.t !== t || quiet.i !== v.house) into.push(v)
      life.calls.length = 0
    }
    return into
  }

  /** The talkers' turns since the last step, each `{ town, id, partner, chat, turn, x, y, z }` (`town` its index), drained. */
  chatter(into) {
    for (const [town, { life }] of this.alive) {
      for (const v of life.chatter) if (!life.all[v.id].missing && !life.all[v.partner].missing) into.push({ town, ...v })
      life.chatter.length = 0
    }
    return into
  }

  /** The children missing now, as `${town}:${id}` keys; each alive town's people marked to match. */
  setMissing(keys) {
    this.missing = keys
    for (const [t, { life }] of this.alive) for (const c of life.all) c.missing = keys.has(`${t}:${c.id}`)
  }

  /** `c` held in a conversation with her from `seconds`: stopped where it is drawn and turned to her until release(), its sim going on without it; a rider stays in its saddle (`saddle`), its strider stopped and turned with it. */
  hold(c, seconds) {
    c.greet = { until: Infinity, at: seconds, clip: 'idle' }
    c.gcue++
    c.tellAt = 0
    this.talking.add(c)
    this._rein(c)
  }

  /** A rider stopped in its saddle. */
  _rein(c) {
    const m = c.mount
    if (c.saddle === null && m !== null && m.state === 'ridden' && c.hop >= 1) {
      c.saddle = m
      m.held = c
    }
  }

  /** A held one's `clip` played once from `seconds`, then idle; turned to `toward` {x, z} while it plays, when given. */
  gesture(c, clip, seconds, toward = null) {
    if (c.greet === null) throw new Error(`Townsfolk.gesture: ${c.id} is not held`)
    c.greet.clip = clip
    c.greet.at = seconds
    c.greet.toward = toward
    c.gcue++
    c.tellAt = 0
  }

  /** `c` comes to her unasked from `seconds`: walks up to `come` m, waves, and waits, held as hold() holds. */
  approach(c, seconds, come) {
    c.greet = { until: Infinity, at: Infinity, clip: 'wave', come }
    c.stuck = 0
    c.gcue++
    c.tellAt = 0
    this.talking.add(c)
  }

  /** `c` turns its back on her at `from` {x, z} and stalks off for TOWNSFOLK.storm.s, then goes back to its sim; a rider only rides on. */
  storm(c, seconds, from) {
    if (c.saddle !== null) { this.release(c, seconds); return }
    this._tell(c, 'storm', seconds)
    this.talking.delete(c)
    this._stormOff(c, seconds, from)
  }

  _stormOff(c, seconds, from) {
    const dx = c.pose.x - from.x, dz = c.pose.z - from.z, d = Math.max(1e-3, Math.hypot(dx, dz))
    c.greet = null
    c.lag = true
    c.stuck = 0
    c.gcue++
    c.storm = { until: seconds + TOWNSFOLK.storm.s, hx: dx / d, hz: dz / d }
  }

  /** Its stalking off (storm()) posed, whether it is. */
  _stormPose(c, seconds, dt) {
    const s = c.storm, pose = c.pose
    if (s === null) return false
    if (seconds >= s.until) {
      c.storm = null
      c.stuck = 0
      c.cool = seconds + TOWNSFOLK.greet.cool
      return false
    }
    const v = this.bodies[c.body].gait.walk * c.k * c.pace * TOWNSFOLK.storm.pace, h = this._stepOpen(c, s.hx, s.hz, v * dt)
    if (h === null) { this._wait(c); return true }
    const turn = swing(pose.heading, h)
    pose.heading += Math.sign(turn) * Math.min(Math.abs(turn), TURN_RATE * dt)
    pose.clip = 'walk'
    pose.speed = v
    pose.cue = 1e6 + c.gcue * 2
    pose.from = -1
    pose.scale = TOWNSFOLK.storm.pace
    return true
  }

  /** Whether `c`'s body has the heave clip. */
  canHeave(c) { return this.bodies[c.body].heave !== null }

  /** `c` walks to `spot` (town-help.js placeAt: { x, z, y, toward, strain }) from `seconds` and lifts there with its hands `y` up, held as hold() holds. The caller moves `spot` as what is lifted moves, and it keeps hold. */
  heaveAt(c, seconds, spot) {
    c.greet = { until: Infinity, at: Infinity, clip: 'heave', come: 0, spot, toward: spot.toward, held: -1, has: false, best: Infinity }
    c.stuck = 0
    c.gcue++
  }

  /** Whether `c` has its hands on what it lifts. */
  hasHold(c) { return c.greet !== null && c.greet.has === true }

  /** Let go: it walks back onto its sim. */
  release(c, seconds) {
    if (c.greet === null) return
    c.greet.until = seconds
    if (c.greet.clip === 'heave') c.greet.clip = 'idle'
  }

  /** The people drawn this frame walking or running afoot, for their footfalls (ambience.js herds, by main.js): one record each, rewritten per call. */
  walkers(into) {
    for (const c of this.shown) {
      const p = c.pose
      if (p.speed <= 0 || (p.clip !== 'walk' && p.clip !== 'run')) continue
      c.ear ??= { x: 0, y: 0, z: 0, size: 0, clip: '', cycle: 0, speed: 0 }
      into.push(Object.assign(c.ear, { x: p.x, y: p.y, z: p.z, size: c.size, clip: p.clip, cycle: this.bodies[c.body].durations[p.clip] / (c.pace * p.scale), speed: p.speed }))
    }
    return into
  }

  _poseMount(m, a) {
    const pose = m.pose
    if (m.held !== null) {
      // Under a rider held in a conversation, or riding back onto its sim after: where the rider's _pose put its feet, before _saddle lifts it.
      const r = m.held.pose
      pose.x = r.x; pose.y = r.y; pose.z = r.z; pose.heading = r.heading
      pose.size = m.base * (this.bond.grown.get(m.key) ?? 1)
      pose.clip = r.speed > 0 ? 'walk' : 'idle'
      pose.speed = r.speed
      pose.cue = r.speed > 0 ? 1e6 : 1e6 + 1
      m.gone = false
      return
    }
    pose.x = m.px + (m.x - m.px) * a
    pose.y = m.py + (m.y - m.py) * a
    pose.z = m.pz + (m.z - m.pz) * a
    pose.heading = m.ph + swing(m.ph, m.heading) * a
    pose.size = m.base * (this.bond.grown.get(m.key) ?? 1)
    pose.clip = m.treat ? 'peck' : m.clip
    pose.speed = m.treat ? 0 : m.speed
    pose.cue = m.treat ? -1 - m.treat.cue : m.cue
    m.gone = !m.active || (m.state === 'tied' && this.lent.has(m.key))
  }

  /** A tied strider startled by her (TOWNSFOLK.shy), or by a peer's player as their anchors have it (apply): run off from the rail, stood, and walked back the way it ran, drawn over the sim's pose, which it rejoins. */
  _shy(m, dt, head, seconds, lures) {
    const Y = TOWNSFOLK.shy, p = m.pose, S = this.striders
    if (m.shy && (m.state !== 'tied' || m.gone)) {
      if (m.shy.by === null) this._oweShy(m, 'rejoin')
      m.shy = null
    }
    if (!m.shy) {
      if (m.state !== 'tied' || m.gone || m.treat || m.fury || !m.puppet || seconds < (m.shyAt ?? -Infinity) || this.tamed(m.key)) return
      if (Math.hypot(p.x - head.x, p.z - head.z) > Y.m || atFace(p, head) || lures.some((l) => l.by === null && l.kind === 'fish' && Math.hypot(l.x - p.x, l.z - p.z) < 2 * Y.m)) return
      this._bolt(m, head, seconds)
    }
    const s = m.shy, mine = s.by === null, walkV = S.asset.gait.walk * S.k * p.size, runV = Y.pace * S.asset.gait.run * S.k * p.size
    const next = (phase) => { s.phase = phase; s.t = 0; s.cue = -1 - ++this.treats; if (mine) this._oweShy(m, phase) }
    const go = (x, z, v) => {
      const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz)
      s.h += clamp(swing(s.h, Math.atan2(-dz, dx)), -6 * dt, 6 * dt)
      const step = Math.min(d, v * dt)
      if (d > 1e-3) { s.x += (dx / d) * step; s.z += (dz / d) * step }
      return d - step < 0.05
    }
    // A peer's copy wears off what its owner's last anchor put it out by.
    const f = 1 - Math.exp(-dt / (CORRECT_S / 3))
    s.x += s.ex * f; s.z += s.ez * f; s.h += s.eh * f
    s.ex -= s.ex * f; s.ez -= s.ez * f; s.eh -= s.eh * f
    s.t += dt
    let clip = 'idle', speed = 0
    if (s.phase === 'run') {
      // dashAim and walled read the body from m.pose: the rail's (the sim's) until it is set to the shied one here.
      const last = s.crumbs.at(-1) ?? { x: p.x, z: p.z }
      p.x = s.x; p.z = s.z; p.y = s.y; p.heading = s.h
      // Away from her; a peer's copy away from where its owner last had their player.
      if (mine) s.aim = Math.atan2(-(s.z - head.z), s.x - head.x)
      s.h += clamp(swing(s.h, dashAim(this.walk, m, s.aim, runV, dt, this.crowd)), -2 * WILD.turn * dt, 2 * WILD.turn * dt)
      const d = runV * dt, x = s.x + Math.cos(s.h) * d, z = s.z - Math.sin(s.h) * d
      if ((s.left -= d) <= 0 || walled(this.walk, m, x, z, s.y, this.crowd)) next('wait')
      else {
        clip = 'run'; speed = runV
        if (Math.hypot(x - last.x, z - last.z) > Y.crumb) s.crumbs.push({ x: s.x, z: s.z })
        s.x = x; s.z = z; s.y = this.walk.heightAt(x, z, s.y)
      }
    } else if (s.phase === 'wait') {
      if (s.t > s.wait) next('back')
    } else if (s.phase === 'back') {
      clip = 'walk'; speed = walkV
      const to = s.crumbs.at(-1) ?? p
      if (go(to.x, to.z, walkV) && !s.crumbs.pop()) next('turn')
    } else {
      const left = swing(s.h, p.heading)
      s.h += clamp(left, -2 * dt, 2 * dt)
      clip = 'walk'; speed = 0.4 * walkV
      if (Math.abs(left) < 0.05) {
        if (mine) this._oweShy(m, 'rejoin')
        this._calm(m, seconds)
        return
      }
    }
    if (mine && seconds >= s.sendAt) this._oweShy(m, s.phase)
    p.x = s.x
    p.z = s.z
    p.y = s.y = this.walk.heightAt(s.x, s.z, s.y)
    p.heading = s.h
    p.clip = clip
    p.speed = speed
    p.cue = s.cue
  }

  /** `m` startled off its rail by her where it stands now, and the room told. */
  _bolt(m, head, seconds) {
    const Y = TOWNSFOLK.shy, p = m.pose
    this._startle(m, { phase: 'run', x: p.x, y: p.y, z: p.z, h: p.heading, left: Y.run[0] + (Y.run[1] - Y.run[0]) * Math.random(), t: 0, wait: Y.wait[0] + (Y.wait[1] - Y.wait[0]) * Math.random(), since: seconds, by: null, aim: Math.atan2(-(p.z - head.z), p.x - head.x) })
    this._oweShy(m, 'run')
  }

  /** Her torch held to a tied strider, at its rail or shied off it, SINGE.s: it pulses red and bolts again from where it is, tamed or not, leaving off a meal or a fury. */
  _singe(m, dt, head, seconds) {
    const p = m.pose
    if (m.state !== 'tied' || m.gone || !m.puppet) { m.singe = 0; return }
    m.singe = touches(this.torches, p.x, p.y, p.z, this.striders.asset.sizeM * p.size) ? m.singe + dt : 0
    if (m.singe < SINGE.s) return
    m.singe = 0
    m.hurtAt = seconds
    m.treat = m.fury = null
    this._bolt(m, head, seconds)
  }

  /** `m` startled as `s` has it (_shy's fields), crying out. */
  _startle(m, s) {
    m.shy = { ...s, crumbs: [], cue: -1 - ++this.treats, ex: 0, ez: 0, eh: 0, sendAt: 0 }
    this.striders.say('striderChirp1', m.pose, 1.6, 1)
    this.striders.say('striderWhine', m.pose, 1.3, 0.8)
  }

  /** `m` back at its rail, its startle done and not taken up again from a late anchor. */
  _calm(m, seconds) {
    m.shyDone = m.shy.since
    m.shy = null
    m.shyAt = seconds + TOWNSFOLK.shy.cool
  }

  // -- the room: a startle's anchors (creature-net.js) -------------------------

  /** Its startle's anchor owed the room now, in `mode` (a phase, or rejoin once it is back at its rail). */
  _oweShy(m, mode) {
    const s = m.shy
    this.outbox.push([SHY_WIRE + m.key.slice('town:'.length), snap(this.now), snap(s.x), snap(s.y), snap(s.z), snap(s.h), -1, mode, null, snap(s.since), snap(s.left), snap(s.wait), snap(s.t), snap(s.aim)])
    // Alone in the room nothing drains it: only the latest few could matter.
    if (this.outbox.length > 64) this.outbox.shift()
    s.sendAt = this.now + ANCHOR_S
  }

  /**
   * A startle's anchor heard from the room, `[key, T, x, y, z, heading, -1,
   * mode, by, since, left, wait, t, aim]`: a tied strider here startled as
   * that peer's has it, or put out to it, its run away along `aim`; a rejoin
   * puts it back at its rail. One startled here keeps its own unless the
   * peer's startled first (`since`). A meal's anchor (FED_WIRE, `_offer`) feeds
   * that townsperson here as the peer fed it, and a conversation's (`_tell`)
   * has them come to that peer, stand with them and leave as they do there.
   */
  apply(anchor, now) {
    const [wire, T, x, y, z, h, , mode, by, since, left, wait, t, aim] = anchor
    if (by === null) return
    if (wire.startsWith(HOME_WIRE) || wire.startsWith(ROAD_WIRE)) { this._hearTalk(anchor, now); return }
    if (wire.startsWith(FED_WIRE)) {
      this.hadMeal(wire.slice(FED_WIRE.length).replace(',', ':'), T, { size: anchor[9], react: mode === 'none' ? null : mode, hurt: anchor[10] === 1 }, { x, y, z }, now)
      return
    }
    if (![T, x, y, z, h, since, left, wait, t, aim].every(Number.isFinite)) throw new Error(`Townsfolk: a startle anchor with a missing field: ${JSON.stringify(anchor)}`)
    if (mode !== 'rejoin' && !SHY_PHASES.includes(mode)) throw new Error(`Townsfolk: no startle phase ${mode}`)
    if (now - T > ANCHOR_STALE_S) return
    const m = this._mountKey('town:' + wire.slice(SHY_WIRE.length))
    if (!m || since <= (m.shyDone ?? -Infinity)) return
    const s = m.shy
    if (s && s.by === null && !(since < s.since)) return
    if (mode === 'rejoin') {
      if (s) this._calm(m, now)
      return
    }
    const late = Math.max(0, now - T)
    if (!s || s.since !== since) {
      if (m.state !== 'tied' || m.gone || m.treat || !m.puppet) return
      this._startle(m, { phase: mode, x, y, z, h, left, wait, t: t + late, since, by, aim })
      return
    }
    s.by = by
    s.aim = aim
    s.left = left
    if (s.phase !== mode) { s.phase = mode; s.t = t + late; s.cue = -1 - ++this.treats }
    if (Math.hypot(x - s.x, z - s.z) > TOWNSFOLK.shySnap) {
      s.x = x; s.y = y; s.z = z; s.h = h
      s.ex = s.ez = s.eh = 0
    } else {
      s.ex = x - s.x; s.ez = z - s.z; s.eh = swing(s.h, h)
    }
  }

  /** The startles, meals and conversations this client owes the room since the last call, moved into `into`. */
  pending(into = []) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
    return into
  }

  /** What she and `c` are doing, for the room: `[wire, T, x, y, z, heading, -1, mode, null, her x, her z, clip, since, toward x, toward z, come]`, `clip` of CLIPS. */
  _tell(c, mode, seconds) {
    const p = c.pose, g = c.greet, to = g !== null && g.toward ? g.toward : null
    const said = g === null || g.at === Infinity ? [0, null, null, null, g === null ? 0 : g.come] : [CLIPS.indexOf(g.clip), snap(g.at), to && snap(to.x), to && snap(to.z), 0]
    this.outbox.push([c.wire, snap(seconds), snap(p.x), snap(p.y), snap(p.z), snap(p.heading), -1, mode, null, snap(this.feet.x), snap(this.feet.z), ...said])
    if (this.outbox.length > 64) this.outbox.shift()
  }

  /** Each of her conversations told to the room as it changes and every ANCHOR_S, and that it is over once it is. */
  _tellTalks(seconds) {
    for (const c of this.talking) {
      const g = c.greet
      if (g === null || g.until !== Infinity) {
        this._tell(c, 'free', seconds)
        c.told = null
        this.talking.delete(c)
        continue
      }
      const mode = g.at === Infinity ? 'come' : 'hold'
      if (mode === c.told && seconds < c.tellAt) continue
      this._tell(c, mode, seconds)
      c.told = mode
      c.tellAt = seconds + ANCHOR_S
    }
  }

  _hearTalk(anchor, now) {
    const [wire, T, x, y, z, , , mode, by, hx, hz, clip, at, tx, tz, come] = anchor
    if (!TALK_MODES.includes(mode) || ![T, x, y, z, hx, hz].every(Number.isFinite) || CLIPS[clip] === undefined) throw new Error(`Townsfolk: no such conversation: ${JSON.stringify(anchor)}`)
    if (now - T > ANCHOR_STALE_S) return
    let c = null
    if (wire.startsWith(ROAD_WIRE)) c = this.road.get(wire.slice(ROAD_WIRE.length))?.c ?? null
    else {
      const [town, id] = wire.slice(HOME_WIRE.length).split(',')
      c = this.alive.get(+town)?.life.all.find((o) => o.id === +id) ?? null
    }
    // Her own talk with them comes first here, as does what they are lifting, and whoever spoke to them first.
    if (c === null || this.talking.has(c) || (c.greet !== null && (c.greet.spot !== undefined || (c.greet.by !== undefined && c.greet.by !== by)))) return
    const old = c.greet !== null && c.greet.by === by ? c.greet : null
    if (mode === 'free') { if (old !== null) this.release(c, now); return }
    if (mode === 'storm') { this._stormOff(c, now, { x: hx, z: hz }); return }
    const g = { until: Infinity, at: mode === 'come' ? Infinity : at, clip: mode === 'come' ? 'wave' : CLIPS[clip], toward: tx === null ? null : { x: tx, z: tz }, come, by, her: { x: hx, z: hz }, put: { x, y, z }, heard: now }
    // Already up to that peer here, a step before the peer's own client has it there.
    if (mode === 'come' && old !== null) g.at = old.at
    if (old === null || old.at !== g.at || old.clip !== g.clip) c.gcue++
    if (old === null) { c.stuck = 0; c.storm = null }
    c.greet = g
    if (mode === 'hold' && c.saddle === null) this._rein(c)
  }

  /** One in a peer's conversation eased to where the peer's client has it stand, and let go once the room has gone quiet about it. */
  _follow(c, seconds, dt) {
    const g = c.greet, pose = c.pose
    if (g.until === Infinity && seconds - g.heard > ANCHOR_STALE_S) this.release(c, seconds)
    if (g.at === Infinity || c.saddle !== null) return
    const dx = g.put.x - pose.x, dz = g.put.z - pose.z, f = Math.hypot(dx, dz) > TOWNSFOLK.shySnap ? 1 : 1 - Math.exp(-dt / (CORRECT_S / 3))
    pose.x += dx * f
    pose.z += dz * f
    pose.y = f === 1 ? g.put.y : this._ground(c, pose.x, pose.z, pose.y)
  }

  /** The tied strider keyed `key` in a town alive and caught up here, or null. */
  _mountKey(key) {
    for (const { life } of this.alive.values()) {
      if (!life.caught) continue
      for (const m of life.mounts) if (m.key === key) return m
    }
    return null
  }

  /** Whether `c` can stand at (x, z) from foot height `y`: no stone from TOWNSFOLK.knee over its feet to its height, nor a trunk or a strider not its own. */
  _open(c, x, z, y) {
    return !this.walk.crossed(x, z, y + TOWNSFOLK.knee, y + c.size) && this.walk.obstacleAt(x, z, _shoveOut, c.mount || (c.job ? c.job.mount : null)) === null
  }

  /** `c` off its sim stepped `m` m toward unit (ux, uz), or as near that as TOWNSFOLK.steer turns it round what is in the way, every turn to the side it last turned tried before the other's: the heading it took, or null when boxed in. One already standing in the way steps straight out. */
  _stepOpen(c, ux, uz, m) {
    const pose = c.pose, S = TOWNSFOLK.steer, g = TOWNSFOLK.girth, free = this._open(c, pose.x, pose.z, pose.y)
    for (let i = 0; i <= 2 * S.length; i++) {
      const a = i === 0 ? 0 : i <= S.length ? S[i - 1] * c.side : -S[i - 1 - S.length] * c.side
      const dx = ux * Math.cos(a) - uz * Math.sin(a), dz = ux * Math.sin(a) + uz * Math.cos(a)
      const x = pose.x + dx * m, z = pose.z + dz * m
      if (free && !(this._open(c, x, z, pose.y) && this._open(c, x + dx * g, z + dz * g, pose.y))) continue
      if (a !== 0) c.side = Math.sign(a)
      pose.x = x
      pose.z = z
      pose.y = this._ground(c, x, z, pose.y)
      return Math.atan2(-dz, dx)
    }
    return null
  }

  /** Its pose (the sim's), if it is drawn, eased off a strider's body or trunk it stands in (walk.obstacleAt), but not the strider it rides or tends on a job, nor while it sits or is in the saddle. It is put out across its heading, so one walking into a body goes round it rather than being held at the near edge and popping to the far one. */
  _shove(c, dt) {
    if (!c.puppet) return
    const pose = c.pose, s = c.shove, own = c.mount || (c.job ? c.job.mount : null)
    let tx = 0, tz = 0
    if (pose.hop === 0 && c.state !== 'sit' && this.walk.obstacleAt(pose.x, pose.z, _shoveOut, own)) {
      const fx = Math.cos(pose.heading), fz = -Math.sin(pose.heading), r = _shoveOut.r
      const dx = pose.x - _shoveOut.x, dz = pose.z - _shoveOut.z, along = dx * fx + dz * fz
      // Across: its own side of the centre, or dead on, the side it is already put out to.
      let lat = dz * fx - dx * fz
      if (Math.abs(lat) < 1e-3) lat = s.z * fx - s.x * fz < 0 ? -1e-3 : 1e-3
      const out = Math.sqrt(Math.max(0, r * r - along * along)) - Math.abs(lat), side = Math.sign(lat)
      tx = -fz * side * out
      tz = fx * side * out
    }
    const f = 1 - Math.exp(-dt / TOWNSFOLK.shove)
    s.x += (tx - s.x) * f
    s.z += (tz - s.z) * f
    if (Math.abs(s.x) + Math.abs(s.z) < 1e-4) return
    pose.x += s.x
    pose.z += s.z
    pose.y = this._ground(c, pose.x, pose.z, pose.y)
  }

  /** The walk's height at (x, z), or its door's stoop's (TownLife._tick) if it stands on that. */
  _ground(c, x, z, y) {
    const h = this.walk.heightAt(x, z, y)
    if (c.graph === null) return h
    const at = c.graph.nodes[c.at]
    return at.kind === 'door' ? Math.max(h, stoopY(at.sill, x, z)) : h
  }

  /** Whether a drawn townsperson afoot stands within `pad` m more than TOWNSFOLK.girth of (x, z): what a running strider steers round (striders.js walled). */
  folkAt(x, z, pad) {
    const r = TOWNSFOLK.girth + pad
    for (const c of this.shown) if (c.pose.hop === 0 && Math.abs(c.pose.x - x) < r && Math.abs(c.pose.z - z) < r && Math.hypot(c.pose.x - x, c.pose.z - z) < r) return true
    return false
  }

  /** Her chanterelle (eating.js): `on`, the tied striders within EAT.chanterelle.m strike at her (_fury); `dark` 0..1, every strider drawn that much toward black. */
  madden(on, dark) {
    this.maddened = on
    if (this.striders) this.striders.darken(dark)
  }

  /** A tied strider maddened by her chanterelle, drawn over the sim's pose: turned to her at its rail and striking, her hurt as a wild one's strike hurts (WILD.harm) when she is within its reach. */
  _fury(m, dt, head) {
    const p = m.pose
    if (m.fury && (!this.maddened || m.state !== 'tied' || m.gone)) m.fury = null
    if (!m.fury) {
      if (!this.maddened || m.state !== 'tied' || m.gone || m.treat || m.shy || !m.puppet) return
      if (Math.hypot(p.x - head.x, p.z - head.z) >= EAT.chanterelle.m) return
      m.fury = { t: 0, hit: false, cue: ++this.treats }
    }
    const f = m.fury
    f.t += dt
    p.heading = Math.atan2(-(head.z - p.z), head.x - p.x)
    p.clip = 'attack'
    p.speed = 0
    p.cue = -1 - f.cue
    if (!f.hit && f.t >= WILD.lunge) {
      f.hit = true
      if (Math.hypot(p.x - head.x, p.z - head.z) < WILD.charge.close * p.size + WILD.charge.reach) this.harm(WILD.harm, 'a maddened town strider', p)
    }
    const clip = this.striders.asset.clips.find((c) => c.name === 'attack')
    if (!clip) throw new Error('Townsfolk: the strider has no attack clip')
    if (f.t >= clip.duration) m.fury = null
  }

  /** A tied strider eating the fish she holds to its beak, over the sim's clip: tamed after, or if it was already, grown. */
  _feed(m, dt, lures) {
    const S = this.striders, F = WILD.fish
    if (m.treat && m.state !== 'tied') m.treat = null
    if (m.treat) {
      const t = m.treat
      t.t += dt
      if (!t.hit && t.t >= F.eat) {
        t.hit = true
        if (!this.eat(t.lure)) { m.treat = null; return }
        S.say('striderChirp1', m.pose, 1.15, 1)
      }
      if (t.t >= S.asset.clips.find((c) => c.name === 'peck').duration) {
        if (this.tamed(m.key)) this.bond.grown.set(m.key, (this.bond.grown.get(m.key) ?? 1) * STRIDER.size.fed)
        else this.tell(m.key, m.pose)
        this.bond.trusted.add(m.key)
        S.say('striderChirp2', m.pose, 1.25, 1)
        m.treat = null
      }
      return
    }
    if (m.state !== 'tied' || m.gone || m.shy) return
    const lure = lures.find((l) => l.by === null && l.kind === 'fish' && S.bites(m, l.x, l.y, l.z))
    if (lure) m.treat = { t: 0, hit: false, lure, cue: ++this.treats }
  }

  /**
   * The travellers between towns within `road.m` of her, each member where
   * journeys.js `at` says, until the town it left or reaches has it: a town
   * alive holds its departures until they are off (TownLife.holding), and its
   * arrivals from t1. One stopped by her falls `r.late` seconds behind that
   * timetable, then makes it up at `greet.catchUp` pace; it stays drawn past
   * `road.m` and t1 until it is let go.
   */
  _road(feet, seconds, head, dt, drawn, mounts) {
    const R = TOWNSFOLK.road, J = this.journeys, G = TOWNSFOLK.greet
    if (seconds >= this.roadAt) {
      this.roadAt = seconds + R.every
      const keep = new Set()
      for (const j of J.onRoad(seconds, this.onRoad)) {
        const at = J.at(j, 0, seconds, {})
        if (Math.hypot(at.x - head.x, at.z - head.z) > R.m) continue
        j.members.forEach((member, k) => {
          const key = `${j.id}:${k}`
          keep.add(key)
          if (this.road.has(key)) return
          const r = this._traveller(j, k, member)
          r.c.wire = ROAD_WIRE + key
          r.c.fedKey = `r${key}`
          this.road.set(key, r)
        })
      }
      for (const [key, r] of this.road) if (!keep.has(key) && r.c.greet === null && Math.hypot(r.c.pose.x - head.x, r.c.pose.z - head.z) > R.m) this._drop(key, r)
    }
    for (const [key, r] of this.road) {
      const { j, k, c } = r
      const src = this.alive.get(j.from)
      if (c.greet !== null || c.lag) r.late += dt
      else if (r.late > 0) r.late = Math.max(0, r.late - dt * (G.catchUp - 1))
      const when = seconds - r.late
      if (when >= j.t1 || seconds < j.t0) { this._drop(key, r); continue }
      c.hidden = src !== undefined && (!src.life.caught || src.life.holding.has(j.id))
      J.at(j, k, when, r.at)
    }
    for (const r of this.road.values()) {
      const { c, m, j } = r, pose = c.pose, at = r.at
      // Out to its own side (JOURNEYS.lane's) past another journey's traveller ahead, both reckoned on their lanes, so neither passes through the other.
      const sx = -Math.sin(at.heading), sz = -Math.cos(at.heading), mine = this._roadR(r)
      let want = 0
      for (const o of this.road.values()) {
        if (o.c.hidden || (o.j === r.j && o.late === 0 && r.late === 0)) continue
        const dx = o.at.x - at.x, dz = o.at.z - at.z, ahead = dx * Math.cos(at.heading) - dz * Math.sin(at.heading)
        if (ahead <= 0 || ahead > R.ahead) continue
        const lat = dx * sx + dz * sz, clear = mine + this._roadR(o)
        if (Math.abs(lat) < clear) want = Math.max(want, lat + clear)
      }
      r.side = r.fresh ? want : r.side + (want - r.side) * Math.min(1, dt / R.ease)
      c.x = c.px = at.x + sx * r.side
      c.z = c.pz = at.z + sz * r.side
      c.y = c.py = this.walk.heightAt(c.x, c.z, r.fresh ? -Infinity : c.y)
      const s = swing(pose.heading, at.heading)
      c.heading = c.ph = r.fresh ? at.heading : pose.heading + Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * dt)
      if (r.fresh) Object.assign(pose, { x: c.x, y: c.y, z: c.z, heading: c.heading })
      r.fresh = false
      this._pose(c, 1, feet, seconds, dt)
      if (r.late > 0 && c.greet === null && !c.lag) {
        pose.speed = j.speed * G.catchUp
        pose.scale = G.catchUp
      }
      c.dist = Math.hypot(pose.x - head.x, pose.y - head.y, pose.z - head.z)
      if (!c.hidden || c.puppet) drawn.push(c)
      if (!m) continue
      if (m.held !== null) this._poseMount(m, 1)
      else {
        Object.assign(m.pose, { x: pose.x, y: pose.y, z: pose.z, heading: pose.heading, clip: 'walk', speed: pose.speed, cue: 0 })
        m.gone = c.hidden
      }
      m.dist = c.dist
      if (!m.gone || m.puppet) mounts.push(m)
    }
  }

  _traveller(j, k, member) {
    const b = member.body % this.bodies.length, body = this.bodies[b]
    const size = body.heightM * (1 + TOWNSFOLK.sizeVar * member.size)
    const c = this._entity({ id: this.ids++, body: b, size, k: size / body.height, hidden: false, mount: null })
    c.pace = j.ride ? 1 : j.speed / (body.gait.walk * c.k)
    const clip = j.ride ? 'ride' : 'walk', hop = j.ride ? 1 : 0
    Object.assign(c, { x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, heading: 0, ph: 0, hop, phop: hop, clip, speed: j.speed, cue: 0, from: -1, state: clip, job: null })
    Object.assign(c.pose, { clip, speed: j.speed, cue: 0, from: -1, scale: 1, hop })
    let m = null
    if (j.ride) {
      const base = striderSize(hash32(this.seed, j.from, j.to, Math.round(j.t0), k) / 4294967296)
      m = Object.assign({ id: this.ids++, state: 'ridden', rider: c, key: null, held: null, base }, mountFields(base, hash32(this.seed, j.from, j.to, Math.round(j.t0), k, 0x71a7)))
      Object.assign(m.pose, { clip: 'walk', speed: j.speed })
      c.mount = m
    }
    return { j, k, c, m, at: {}, fresh: true, side: 0, late: 0 }
  }

  /** A traveller's half-width on the road: its strider's if it rides. */
  _roadR(r) { return r.m ? 0.2 * this.striders.asset.sizeM * r.m.pose.size : TOWNSFOLK.road.person }

  _drop(key, r) {
    this._release(r.c)
    if (r.m) this.striders.release(r.m)
    this.road.delete(key)
  }

  /**
   * The frame's pose: the sim's between its last two ticks, or while it greets
   * her, held where it stopped and turned to her; after, walked at `catchUp`
   * pace straight back onto the sim's until it is there.
   */
  _pose(c, a, feet, seconds, dt) {
    const pose = c.pose
    pose.held = -1
    const sx = c.px + (c.x - c.px) * a, sy = c.py + (c.y - c.py) * a, sz = c.pz + (c.z - c.pz) * a
    pose.hop = c.phop + (c.hop - c.phop) * a
    const G = TOWNSFOLK.greet
    if (this._flee(c, seconds, dt) || this._handPose(c, seconds, dt) || this._fedPose(c, seconds, dt) || this._stormPose(c, seconds, dt)) return
    if (c.greet !== null && c.greet.by !== undefined) this._follow(c, seconds, dt)
    if (c.greet === null && !c.lag && !c.hidden && c.job === null && seconds >= c.cool && (c.state === 'walk' || c.state === 'stand' || c.state === 'talk') && Math.hypot(pose.x - feet.x, pose.z - feet.z) < G.m) {
      c.cool = seconds + G.cool
      if (Math.random() >= G.ignore) {
        c.greet = { until: seconds + between(Math.random, G.s), at: seconds, clip: pick(Math.random, G.clips) }
        c.gcue++
        this.greets++
      }
    }
    if (c.greet !== null) {
      // Coming to her (approach): walked up to `come` m, and only there the wave begins.
      if (c.greet.at === Infinity && seconds < c.greet.until) {
        const goal = c.greet.spot ?? c.greet.her ?? feet
        const dx = goal.x - pose.x, dz = goal.z - pose.z, d = Math.hypot(dx, dz)
        const m = this.bodies[c.body].gait.walk * c.k * c.pace * dt
        // Boxed in short of her, it waits a while, then waves from where it is. One with a place to get to walks straight there once it has come no nearer for that long, since beside a wall it can always sidestep.
        const g = c.greet, to = g.spot !== undefined
        if (to && c.stuck < TOWNSFOLK.stuck) {
          if (d < g.best - 0.05) { g.best = d; c.stuck = 0 } else c.stuck += dt
        }
        const on = to && c.stuck >= TOWNSFOLK.stuck
        const h = d - c.greet.come <= m ? 0 : on ? Math.atan2(-dz, dx) : this._stepOpen(c, dx / d, dz / d, m)
        if (on && d - c.greet.come > m) {
          pose.x += (dx / d) * m
          pose.z += (dz / d) * m
          pose.y = this._ground(c, pose.x, pose.z, pose.y)
        }
        if (h !== null && d - c.greet.come > m) {
          const s = swing(pose.heading, h)
          pose.heading += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * dt)
          pose.clip = 'walk'
          pose.speed = m / dt
          pose.cue = 1e6 + c.gcue * 2
          pose.from = -1
          pose.scale = 1
          return
        }
        if (h === null && (to || (c.stuck += dt) < TOWNSFOLK.stuck)) return this._wait(c)
        c.greet.at = seconds
        c.gcue++
      }
      if (c.greet.clip === 'heave') return this._heave(c, seconds, dt)
      const look = c.greet.toward && (c.greet.spot !== undefined || seconds - c.greet.at < this.bodies[c.body].durations[c.greet.clip]) ? c.greet.toward : c.greet.her ?? feet
      const want = Math.atan2(-(look.z - pose.z), look.x - pose.x), s = swing(pose.heading, want)
      pose.heading += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * dt)
      pose.from = -1
      pose.scale = 1
      pose.speed = 0
      if (c.saddle !== null) {
        // Sat on its stopped strider: the gestures are a standing body's, and would stand it up in the saddle.
        const g = c.saddle.pose
        pose.x = g.x; pose.y = g.y; pose.z = g.z
        pose.hop = 1
        pose.clip = 'ride-idle'
        pose.cue = 1e6 + 1
      } else {
        pose.clip = seconds - c.greet.at < this.bodies[c.body].durations[c.greet.clip] ? c.greet.clip : 'idle'
        pose.cue = 1e6 + c.gcue * 2 + (pose.clip === 'idle' ? 1 : 0)
      }
      if (seconds >= c.greet.until) {
        c.greet = null
        c.lag = true
        c.stuck = 0
        c.cool = seconds + G.cool
        // Its sim off that strider meanwhile (down at a rail, or gone down the road), it is let go from the saddle where it sits.
        if (c.saddle !== null && !(c.mount === c.saddle && c.saddle.state === 'ridden' && c.hop >= 1)) this._unsaddle(c)
      }
      return
    }
    if (c.lag) {
      const on = c.saddle !== null, from = on ? c.saddle.pose : pose
      const dx = sx - from.x, dz = sz - from.z, d = Math.hypot(dx, dz)
      const body = this.bodies[c.body], speed = (on ? JOURNEYS.speed.ride : body.gait.walk * c.k * c.pace) * G.catchUp
      // Boxed in past TOWNSFOLK.stuck, it is put back on its sim.
      const h = d <= speed * dt ? null : on ? Math.atan2(-dz, dx) : this._stepOpen(c, dx / d, dz / d, speed * dt)
      if (d > speed * dt && h === null && (c.stuck += dt) < TOWNSFOLK.stuck) return this._wait(c)
      if (h !== null) {
        if (on) {
          const m = speed * dt
          pose.x = from.x + (dx / d) * m
          pose.z = from.z + (dz / d) * m
          pose.y = this._ground(c, pose.x, pose.z, from.y)
          pose.hop = 1
        }
        const s = swing(pose.heading, h)
        pose.heading += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * dt)
        pose.clip = on ? 'ride' : 'walk'
        pose.speed = speed
        pose.cue = 1e6 + c.gcue * 2
        pose.from = -1
        pose.scale = G.catchUp
        return
      }
      c.lag = false
      if (on) this._unsaddle(c)
    }
    pose.x = sx; pose.y = sy; pose.z = sz
    this._shove(c, dt)
    pose.heading = c.ph + swing(c.ph, c.heading) * a
    pose.clip = c.clip
    pose.speed = c.speed
    pose.cue = c.cue
    pose.from = c.from
    pose.scale = 1
  }

  /** Its flight from the nearest dragon or dreaper in `dread` (TOWNSFOLK.dread), or from where she fed it a scare (TOWNSFOLK.meal), posed, whether it is fleeing: `c.lag` held through it, so the talk and the drawing treat it as off its sim and it walks back after. One held in talk with her, riding or indoors does not flee. */
  _flee(c, seconds, dt) {
    const D = TOWNSFOLK.dread, pose = c.pose
    let near = null, best = Infinity
    for (const d of this.dread) {
      const r = Math.hypot(d.x - pose.x, d.y - pose.y, d.z - pose.z)
      if (r < best && r < (d.m === undefined ? D.m : d.m)) { best = r; near = d }
    }
    const fed = c.fedKey === null ? undefined : this.fed.get(c.fedKey)
    const scared = near === null && fed !== undefined && fed.scare !== null && seconds < fed.scare.at + TOWNSFOLK.meal.scareS
    if (scared) near = fed.scare
    if (c.flee === null) {
      if (near === null || c.hidden || c.saddle !== null || c.hop > 0 || (!scared && c.greet !== null && c.greet.until === Infinity)) return false
      c.greet = null
      c.lag = true
      c.stuck = 0
      c.flee = { until: 0, hx: 1, hz: 0 }
      c.gcue++
      if (seconds >= c.scream) {
        c.scream = seconds + D.cool
        const cries = SCREAMS[VOICE[TRADES.bodies[c.body]]]
        this.screamed.push({ sound: cries[Math.floor(Math.random() * cries.length)], x: pose.x, y: pose.y + c.size * 0.9, z: pose.z })
      }
    }
    const f = c.flee
    if (near !== null) {
      const dx = pose.x - near.x, dz = pose.z - near.z, d = Math.hypot(dx, dz)
      if (d > 1e-3) { f.hx = dx / d; f.hz = dz / d }
      f.until = seconds + D.s
    }
    if (seconds >= f.until) {
      c.flee = null
      c.cool = seconds + TOWNSFOLK.greet.cool
      return false
    }
    const v = this.bodies[c.body].gait.run * c.k, h = this._stepOpen(c, f.hx, f.hz, v * dt)
    if (h === null) {
      this._wait(c)
      return true
    }
    const s = swing(pose.heading, h)
    pose.heading += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * 2 * dt)
    pose.clip = 'run'
    pose.speed = v
    pose.cue = 1e6 + c.gcue * 2
    pose.from = -1
    pose.scale = 1 / c.pace
    return true
  }

  /** Taking what is handed it (handovers.js sets `c.hand`, `{ clip, at, x, z }`): stopped where it is and turned to (x, z), `clip` begun at room time `at`, or waiting for it (`clip` null). Whether it is posed so; one sat at the fire or in a saddle keeps its seat. */
  _handPose(c, seconds, dt) {
    const h = c.hand
    if (!h || c.hidden || this.seated(c)) return false
    const pose = c.pose, s = swing(pose.heading, Math.atan2(-(h.z - pose.z), h.x - pose.x))
    c.lag = true
    c.stuck = 0
    pose.heading += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * dt)
    this._wait(c)
    if (h.clip === null) return true
    pose.clip = h.clip
    pose.cue = 1e6 + c.gcue * 2
    pose.from = Math.max(0, seconds - h.at)
    pose.scale = 1 / c.pace
    return true
  }

  /** Whether `c` is down on its stool or up in a saddle, where a standing clip would stand it up. */
  seated(c) { return c.saddle !== null || c.hop > 0 || (c.state === 'sit' && c.greet === null && !c.lag) }

  /** Townsperson `key` (their fedKey) as this client has them out of doors, or null. */
  byKey(key) {
    if (key.startsWith('r')) return this.road.get(key.slice(1))?.c ?? null
    const [town, id] = key.split(':').map(Number)
    return this.alive.get(town)?.life.all.find((c) => c.id === id) ?? null
  }

  /** Standing off its sim while a meal holds it (TOWNSFOLK.meal): looking about in wonder, or still in a flinch; whether it is. One held in talk, riding or indoors is left be. */
  _fedPose(c, seconds, dt) {
    const f = c.fedKey === null ? undefined : this.fed.get(c.fedKey)
    if (f === undefined || c.greet !== null || c.hidden || c.saddle !== null || c.hop > 0) return false
    const M = TOWNSFOLK.meal, pose = c.pose
    let want = pose.heading
    if (seconds - f.wonder < M.wonderS) {
      const n = Math.floor((seconds - f.wonder) / M.lookS)
      want = (hash32(c.id, n, Math.round(f.wonder * 1000)) / 4294967296) * 2 * Math.PI
    } else if (seconds - this._flinched(f, seconds) >= M.stillS) return false
    c.lag = true
    c.stuck = 0
    const s = swing(pose.heading, want)
    pose.heading += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * 0.5 * dt)
    this._wait(c)
    return true
  }

  /** Whether `l`, something she can eat, is held at townsperson `c`'s mouth, and not down at their chest, where it is handed over (handovers.js). */
  atMouth(c, l) {
    if (!MEAL_KINDS.has(l.kind)) return false
    const M = TOWNSFOLK.meal, tall = c.size * c.grow, up = l.y - c.pose.y
    return up > ((M.mouthUp + M.chestUp) / 2) * tall && Math.hypot(l.x - c.pose.x, up - tall * M.mouthUp, l.z - c.pose.z) < M.mouth * c.grow
  }

  /** Her lure in `lures` held to a drawn or indoor (this.inside) townsperson's mouth for TOWNSFOLK.meal.holdS, eaten (`feed`) and its meal had (hadMeal) and owed the room. */
  _offer(lures, dt) {
    const M = TOWNSFOLK.meal, o = this.offer
    let lure = null, to = null
    for (const l of lures) {
      if (l.by !== null) continue
      const at = (c) => c.flee === null && !c.hand && this.atMouth(c, l)
      to = this.shown.find(at) ?? (this.inside === null ? null : this.inside.all.find(at) ?? null)
      if (to !== null) { lure = l; break }
    }
    if (to === null || to !== o.c || lure !== o.lure) {
      o.lure = lure
      o.c = to
      o.t = 0
      return
    }
    if ((o.t += dt) < M.holdS) return
    o.lure = o.c = null
    const rec = this.feed(lure)
    if (rec === null) return
    const meal = mealOf(rec), T = snap(this.now), at = this.feet
    this.hadMeal(to.fedKey, T, meal, at, this.now)
    this.outbox.push([FED_WIRE + to.fedKey.replace(':', ','), T, snap(at.x), snap(at.y), snap(at.z), 0, -1, meal.react === null ? 'none' : meal.react, null, meal.size, meal.hurt ? 1 : 0])
  }

  /** Townsperson `key` (their fedKey) fed at room time `T` a meal (eating.js mealOf) by someone standing at `from`; heard fresh, its line is owed (drainAte). A meal had already is not had again. */
  hadMeal(key, T, meal, from, now) {
    const M = TOWNSFOLK.meal
    const f = this.fed.get(key) ?? { last: -Infinity, size: null, scare: null, wonder: -Infinity, hurt: -Infinity, poison: -Infinity }
    if (T <= f.last) return
    f.last = T
    if (meal.size !== 1) {
      const k = this._grown(f, T)
      f.size = { at: T, from: k, to: clamp(k * meal.size, M.min, M.max) }
    }
    if (meal.react === 'scare') f.scare = { at: T, x: from.x, y: from.y, z: from.z }
    if (meal.react === 'wonder') f.wonder = T
    if (meal.react === 'poison') f.poison = T
    if (meal.hurt) f.hurt = T
    this.fed.set(key, f)
    if (now - T < M.holdS) this.ate.push({ key, react: meal.react, hurt: meal.hurt, until: meal.react === 'wonder' ? T + M.wonderS : T })
  }

  /** Its size at room time `t` as a share of its own (TOWNSFOLK.meal): eased in ratio to the meal's, and back after sizeS. */
  _grown(f, t) {
    const s = f.size, M = TOWNSFOLK.meal
    if (s === null) return 1
    const u = t - s.at
    if (u < M.sizeS) return s.from * (s.to / s.from) ** clamp(u / M.easeS, 0, 1)
    return s.to * (1 / s.to) ** clamp((u - M.sizeS) / M.easeS, 0, 1)
  }

  /** Townsperson `key`'s meals as they show on it now, written into `into`: `grow`, `red`, `still` whether held in a flinch, `wonderAt` when its wonder began while it lasts else null, `scare` (hadMeal) while it lasts else null, and `now`; null when never fed. */
  fedNow(key, into) {
    const f = this.fed.get(key)
    if (f === undefined) return null
    const M = TOWNSFOLK.meal, now = this.now, flinch = this._flinched(f, now)
    into.now = now
    into.grow = this._grown(f, now)
    into.red = redAt(flinch, now)
    into.still = now - flinch < M.stillS
    into.wonderAt = now - f.wonder < M.wonderS ? f.wonder : null
    into.scare = f.scare !== null && now < f.scare.at + M.scareS ? f.scare : null
    return into
  }

  /** When at or before `t` it last flinched: its hurt, or its poison's latest beat. */
  _flinched(f, t) {
    const M = TOWNSFOLK.meal
    let last = f.hurt <= t ? f.hurt : -Infinity
    if (f.poison <= t && t < f.poison + M.poisonS) last = Math.max(last, f.poison + Math.floor((t - f.poison) / M.flinchS) * M.flinchS)
    return last
  }

  /** The meals since the last call (hadMeal), `{ key, react, hurt, until }` each, drained: for the talk to voice. */
  drainAte(into) {
    for (const e of this.ate) into.push(e)
    this.ate.length = 0
    return into
  }

  /** Posed standing where it is, off its sim, for a frame it cannot step. */
  _wait(c) {
    const pose = c.pose
    pose.clip = 'idle'
    pose.speed = 0
    pose.cue = 1e6 + c.gcue * 2 + 1
    pose.from = -1
    pose.scale = 1
  }

  /** The screams since the last step, each `{ sound, x, y, z }`, drained. */
  screams(into) {
    for (const v of this.screamed) into.push(v)
    this.screamed.length = 0
    return into
  }

  _unsaddle(c) {
    c.saddle.held = null
    c.saddle = null
  }

  /** At its place by the trunk: facing it, sidestepping with it, its hands on it and straining. */
  _heave(c, seconds, dt) {
    const H = TOWNSFOLK.heave, pose = c.pose, g = c.greet, { spot } = g, { heave } = this.bodies[c.body]
    const dx = spot.x - pose.x, dz = spot.z - pose.z, d = Math.hypot(dx, dz), m = Math.min(d, H.step * dt)
    if (d > H.lose) {
      g.at = Infinity
      g.held = -1
      g.has = false
      g.best = Infinity
      c.stuck = 0
    } else if (d > 0) {
      pose.x += (dx / d) * m
      pose.z += (dz / d) * m
      pose.y = this._ground(c, pose.x, pose.z, pose.y)
    }
    const s = swing(pose.heading, Math.atan2(-(g.toward.z - pose.z), g.toward.x - pose.x))
    pose.heading += Math.sign(s) * Math.min(Math.abs(s), TURN_RATE * dt)
    // The room's clock and its own id, so that it strains in step on every headset.
    const dip = spot.strain * (0.5 - 0.5 * Math.sin((seconds / H.every + c.id * 0.37) * 2 * Math.PI))
    // A trunk at its feet is as low as the hands go, so there they heave up off it instead of dipping under.
    const want = Math.max(spot.strain, heaveAt(heave, (spot.y - pose.y) / c.k)) - dip
    const was = g.held < 0 ? H.from : g.held, by = want - was, most = H.rate * dt
    g.held = was + Math.sign(by) * Math.min(Math.abs(by), most)
    if (Math.abs(by) <= most && d <= H.lose) g.has = true
    pose.held = g.held
    pose.clip = 'heave'
    pose.cue = 1e6 + c.gcue * 2
    pose.from = -1
    pose.scale = 1
    pose.speed = 0
  }

  _draw(c, dt) {
    const pose = c.pose
    pose.k = c.k
    c.lod = critterTier(c.size, c.dist, c.lod, LOD_TIERS)
    const gone = c.hidden && c.greet === null && !c.lag
    // A traveller wears its journey member's trade for the chapter, perhaps on the other mesh.
    const body = this.bodies[c.body]
    if (c.puppet && c.puppet.pool !== body.pool) this._release(c)
    // Past its body's pool in nearness, a holder fades out and frees its puppet for someone nearer.
    const want = gone || c.lod === LOD_TIERS || this.ranks[c.body]++ >= TOWNSFOLK.puppets ? -1 : c.lod
    if (c.coasting) {
      if (want === c.puppet.to) return
      this._pose(c, c.sim.alpha, this.feet, this.now, dt)
    }
    if (want !== -1 && !c.puppet) {
      const p = this.pools[body.pool].free.pop()
      if (!p) { this.starved++; return }
      c.puppet = p
      this.batch.add(p.group)
      p.play(pose.clip, pose.cue, pose.from >= 0 ? pose.from : 0)
    }
    const puppet = c.puppet
    if (!puppet) return
    puppet.skin = body.skin
    const f = c.fedKey === null ? undefined : this.fed.get(c.fedKey)
    c.grow = f === undefined ? 1 : this._grown(f, this.now)
    pose.k = c.k * c.grow
    const red = f === undefined ? 0 : redAt(this._flinched(f, this.now), this.now)
    if (puppet.baked && (red > 0 || c.red)) reddened(puppet.tint.setRGB(1, 1, 1), red)
    c.red = red > 0
    puppet.show(want, gone ? DOOR_FADE_S : lodFadeS())
    puppet.mixer.timeScale = pose.held >= 0 ? 0 : c.pace * pose.scale
    const mount = c.saddle !== null ? c.saddle : c.mount
    if (pose.hop > 0 && mount) this._saddle(c, mount)
    _pos.set(pose.x, pose.y, pose.z)
    _quat.setFromAxisAngle(UP, pose.heading)
    _scl.set(pose.k, pose.k * body.squash, pose.k)
    _mat.compose(_pos, _quat, _scl)
    puppet.play(pose.clip, pose.cue, pose.from)
    if (pose.held >= 0) puppet.current.time = pose.held
    groundFeet(puppet, pose, this.walk, PLANTED, (this.frame + c.id) % 6 === 0)
    puppet.step(dt)
    puppet.group.matrix.copy(_mat)
    puppet.group.matrixWorldNeedsUpdate = true
    this._glide(c, want)
    if (puppet.done) this._release(c)
  }

  /**
   * A far, settled body walking its sim's lerp unshoved glides there at the lerp's own
   * rate until the next tick (`c.coast`); any other body stands where it is drawn.
   * Travellers (`c.sim` unset) are posed by the road, not a lerp, and never coast.
   */
  _glide(c, want) {
    const life = c.sim, p = c.puppet, s = c.shove
    c.sim = null
    c.coast = -1
    if (!p.baked) return
    if (life && want === LOD_TIERS - 1 && p.fade >= 1 && life.alpha < 1 && c.greet === null && !c.lag && !c.hidden && c.saddle === null && c.flee === null && c.job === null && c.pose.hop === 0 && Math.abs(s.x) + Math.abs(s.z) < 1e-4) {
      p.glide((c.x - c.px) * TICK_HZ, (c.y - c.py) * TICK_HZ, (c.z - c.pz) * TICK_HZ, swing(c.ph, c.heading) * TICK_HZ)
      c.coast = life.tick
      c.gliding = true
    } else if (c.gliding) {
      p.glide(0, 0, 0, 0)
      c.gliding = false
    }
  }

  /** Each smith and woodcutter drawn on its round with its hammer or axe in the right fist: the handle off the forearm a quarter turn below its line, swung in the body's forward plane as the strike swings the arm. */
  _tools() {
    for (const { meshes } of Object.values(this.tools)) for (const m of meshes) m.visible = false
    const used = { hammer: 0, axe: 0 }
    for (const c of this.shown) {
      const name = c.job ? TOOL_OF[c.job.kind] : undefined
      if (name === undefined || c.hidden) continue
      const p = c.puppet
      if (p.baked && p.baking) continue
      const mesh = this.tools[name].meshes[used[name]++]
      if (!mesh) continue
      const b = this.bodies[c.body]
      const wrist = _hand.setFromMatrixPosition(p.skeleton.bones[b.wrist].matrixWorld).applyMatrix4(p.group.matrix)
      const f = _head.setFromMatrixPosition(p.skeleton.bones[b.elbow].matrixWorld).applyMatrix4(p.group.matrix).subVectors(wrist, _head).normalize()
      const side = _side.set(0, 0, 1).applyAxisAngle(UP, c.pose.heading)
      const h = _along.crossVectors(side, f).negate().add(f).normalize()
      const x = _across.crossVectors(h, side)
      mesh.matrix.makeBasis(x, h, side).setPosition(wrist.addScaledVector(f, 0.08 * c.size / 1.7))
      mesh.matrixWorldNeedsUpdate = true
      mesh.visible = true
    }
  }

  /** In the saddle of its strider (drawn this frame) by its hop: the ride clip's underside on the saddle, rising `leap` over the line between. */
  _saddle(c, mount) {
    const pose = c.pose, h = pose.hop
    const seat = this.striders.saddle(mount, _head)
    const hips = _hand.copy(this.bodies[c.body].ride).multiplyScalar(c.k).applyAxisAngle(UP, pose.heading)
    pose.x += (seat.x - hips.x - pose.x) * h
    pose.y += (seat.y - hips.y - pose.y) * h + Math.sin(Math.PI * h) * TOWNSFOLK.leap
    pose.z += (seat.z - hips.z - pose.z) * h
  }

  // -- her ride on a tied strider that trusts her (WildStriders.borrow) --------

  _mountable(m, head) {
    return m.active && m.state === 'tied' && m.puppet !== null && !m.gone && !m.treat && !m.shy && this.tamed(m.key) && fromSide(m.pose, head)
  }

  /** The tied strider trusting her whose back `hand` touches from the side, or null. */
  mountableAt(hand, head) {
    for (const { life } of this.alive.values()) for (const m of life.mounts) {
      if (m.dist < 3 * m.pose.size && this._mountable(m, head) && touchesSaddle(this.striders.saddle(m, _hand), hand)) return m
    }
    return null
  }

  /** The tied strider trusting her whose back a ray from `origin` along unit `dir` passes over within `far`, from the side, or null. */
  mountableOnRay(origin, dir, far, head) {
    for (const { life } of this.alive.values()) for (const m of life.mounts) {
      if (m.dist > far + 2 || !this._mountable(m, head)) continue
      const along = this.striders.saddle(m, _hand).sub(origin).dot(dir)
      if (along > 0 && along < far && _hand.addScaledVector(dir, -along).length() < WILD.ray) return m
    }
    return null
  }

  /** Whether her hand may take tied `m`'s rein: tamed by anyone (`tamed`, WildStriders.isTamed). */
  _leadable(m, tamed) {
    return m.active && m.state === 'tied' && m.puppet !== null && !m.gone && !m.treat && !m.shy && tamed(m.key)
  }

  /** The tied strider tamed by anyone whose jowl `hand` is at (WILD.lead.grab), or null. */
  leadableAt(hand, tamed) {
    for (const { life } of this.alive.values()) for (const m of life.mounts) {
      if (m.dist < 3 * m.pose.size && this._leadable(m, tamed) && this.striders.jowl(m, _hand) && _hand.distanceTo(hand) < (WILD.lead.grab * m.pose.size) / STRIDER.size.mean) return m
    }
    return null
  }

  /** The tied strider tamed by anyone whose jowl a ray from `origin` along unit `dir` passes within WILD.lead.grab of, within `far`, or null. */
  leadableOnRay(origin, dir, far, tamed) {
    for (const { life } of this.alive.values()) for (const m of life.mounts) {
      if (m.dist > far + 2 || !this._leadable(m, tamed) || !this.striders.jowl(m, _hand)) continue
      const along = _hand.sub(origin).dot(dir)
      if (along > 0 && along < far && _hand.addScaledVector(dir, -along).length() < (WILD.lead.grab * m.pose.size) / STRIDER.size.mean) return m
    }
    return null
  }

  /** `m` hidden at its rail while she rides or leads it; what WildStriders.borrow and borrowLed need of it. */
  lend(m) {
    this.lent.add(m.key)
    m.gone = true
    m.shy = null
    return { key: m.key, pose: m.pose, size: m.pose.size }
  }

  /** The tied strider under bond key `key` lent (lend) for a peer riding it, or null where its town is not alive and caught up here. */
  lendKey(key) {
    if (this.lent.has(key)) return null
    for (const { life } of this.alive.values()) {
      if (!life.caught) continue
      for (const m of life.mounts) if (m.key === key && m.active && m.state === 'tied') return this.lend(m)
    }
    return null
  }

  unlend(key) {
    if (!this.lent.delete(key)) throw new Error(`Townsfolk: ${key} was not lent`)
  }

  // -- bodies to the walker (walk.js addBody): the striders drawn at the rails and on the roads --

  bodyAt(x, z, pad, out, skip, walk) {
    if (!this.striders || !this.loaded) return null
    for (const [i, { life }] of this.alive) {
      const town = this.towns[i]
      if (!life.caught || Math.abs(town.x - x) > town.radius + TOWNSFOLK.reach || Math.abs(town.z - z) > town.radius + TOWNSFOLK.reach) continue
      for (const m of life.mounts) if (m !== skip && m.active && !m.gone && this.striders.bodyAt(m, x, z, pad, out, walk)) return out
    }
    for (const { m } of this.road.values()) if (m && m !== skip && !m.gone && this.striders.bodyAt(m, x, z, pad, out, walk)) return out
    return null
  }

  // -- stone to the walker (walk.js addStone): the alive towns' fire rings and stools ------

  columnAt(x, z, minSize, out) {
    for (const { hearth } of this.alive.values()) if (hearth.occupiesAt(x, z, 0)) return hearth.columnAt(x, z, minSize, out)
    return 0
  }

  blockTopAt(x, z) {
    for (const { hearth } of this.alive.values()) if (hearth.occupiesAt(x, z, 0)) return hearth.blockTopAt(x, z)
    return -Infinity
  }

  dispose() {
    for (const i of [...this.alive.keys()]) this._sleep(i)
    for (const key of [...this.road.keys()]) this._drop(key, this.road.get(key))
    this.batch.removeFromParent()
    if (this.striders) this.striders.dispose()
    for (const m of this.materials) m.dispose()
    for (const { geometry } of Object.values(this.tools)) geometry.dispose()
    this.kit.dispose()
  }
}
