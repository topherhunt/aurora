// A castle's household and garrison (design/44-castles.md §Garrison), set by the clock and so alike in every client, their talks with her told to the room (`kf:` anchors): inside, the lord
// and his steward in the throne hall, a cook and the kitchen maid who talks of the dungeon, servants at their chores and a guard,
// who call on each other by the plan of castles/household.js;
// outside, guards pacing the wall walks, two at the gate, one at the well, the old guard keeping the summit, and two travellers on
// the trail to the roads. Each is a townsfolk trade drawn in the townsfolk's mesh pools (townsfolk.js), wearing its trade's skin,
// so in their batches; inside, each body's tint is the room's light where it stands (room-light.js). Facing +X under its yaw as the ghost does. She talks with them as with townsfolk (dialogue/cast.js castleCast).

import THREE from '../../three-instance.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { atRampFoot, STAND, facing, travellers } from '../castles/cast.js'
import { keyChamber } from '../castles/furnish.js'
import { toWorld } from '../layers/castles.js'
import { hash32 } from '../../sim/score.js'
import { LOD_RUNGS, critterTier } from './critters.js'
import { makePuppetMaterials } from './puppet.js'
import { makePuppet, puppetMode } from './baked-puppet.js'
import { TRADES } from '../layers/trades.js'
import { Flames, TORCH, flicker } from './fire.js'
import { bodyVoice, VOICE } from '../talk/mind.js'
import { wardTier } from '../talk/castle.js'
import { directions } from '../talk/castle-ways.js'
import { castleCast } from '../dialogue/cast.js'
import { snap } from '../creature-net.js'
import { ANCHOR_S, ANCHOR_STALE_S } from './snowmen.js'
import { CLIPS, SCREAMS, TOWNSFOLK, VOICE as CRY } from './townsfolk.js'
import { reddened } from '../singe.js'
import { giftSays, offerable, planGifts } from '../talk/castle-gifts.js'
import { VISIT, guestAt, householdTies, pointOn, someKept, visitPlan } from '../castles/household.js'
import { fits } from '../talk/caption.js'

export const FOLK = {
  sizeVar: 0.04,
  // Metres a second on the walls and the trail; seconds a rampart guard stands at each end, and a traveller spends in town.
  pace: 0.9,
  trail: 1.05,
  standS: 4,
  awayS: 150,
  // The outside cast is drawn while she is within `drawM` of the castle.
  drawM: 140,
  // As she comes within `near` m (times her size), each speaks to her `hail` of the time (FOLK_SAYS, a castle moment `color` of
  // that), nods to her `nod`, else lets her pass; but none speaks to her within `hailGapS` of the last who did.
  near: 3,
  hailGapS: 10,
  hail: 0.4,
  nod: 0.25,
  color: 0.7,
  mouth: 1.55,
  // Two standing within `pairM` of each other talk (dialogue/chatter.js) every `chatS` seconds by the clock, `turns` turns, the opener's `turnS[0]` long and the other's `turnS[1]`; she hears it within `overhearM`.
  pairM: 5,
  chatS: 40,
  turns: 4,
  turnS: [4.4, 3],
  overhearM: 16,
  // A guard comes to her (conversations.js) at `come` m/s from within `comeM`, on her own level.
  come: 1.3,
  comeM: 8,
  // One done with her walks off for `stormS`; more than `runM` behind its round, it runs back to it at `run` m/s.
  stormS: 4,
  runM: 5,
  run: 2.8,
  // The guards on the walls and at the gate carry torches lit above `torchNight` (lighting.js's dynamic slots, `torchReach` m): a
  // stave `len` m long held `grip` m up it.
  torchNight: 0.05,
  torchReach: 12,
  torch: { len: 0.62, grip: 0.2 },
  // A giver (talk/castle-gifts.js) checks every `giftPollS` s, with odds `giftOdds`, while she is free and on their level; stops `giftM` m from her,
  // holds the gift `giftReach` m out at `giftY` m up, and gives up after `giftWaitS` s or when she is past `comeM`, offering again `giftAgainS` s later.
  giftPollS: 1.5,
  giftOdds: 0.5,
  giftM: 1.1,
  giftReach: 0.45,
  giftY: 1.05,
  giftWaitS: 60,
  giftAgainS: 90,
}
const TORCH_BEARERS = new Set(['watch', 'gate'])
// The most torches lit at once.
const TORCHES = 8
// The rooms nobody but the lord's own may be in (`trespassed`).
const LORDS = new Set(['treasury', 'bedchamber'])

// Who says what: [castle moments, everyday moments] (tools/voice/atoms.js). A gate guard halts her first.
export const FOLK_SAYS = {
  lord: [['castle.lord'], ['greet.stranger']],
  steward: [['castle.steward'], ['greet.curt', 'greet.stranger']],
  cook: [['castle.cook'], ['mood.busy']],
  maid: [['castle.maid'], ['greet.stranger']],
  servant: [['castle.servant'], ['mood.busy', 'pass.nod']],
  guard: [['castle.guard'], ['greet.curt', 'mood.bored']],
  watch: [['castle.watch'], ['greet.curt', 'weather.cold']],
  gate: [['castle.guard'], ['greet.curt', 'greet.stranger']],
  yard: [['castle.servant'], ['pass.nod', 'mood.busy']],
  traveller: [['castle.road'], ['greet.stranger', 'pass.nod']],
  lore: [['castle.watch'], ['greet.stranger', 'mood.content']],
}

/** The moment `who` says as she comes near, or null to let her pass: `first` the first time in this visit from one she has never talked with, `rand` in [0, 1).
 * A gate guard halts her first, and the maid always speaks, for the hint her caption carries. */
export function folkMoment(who, first, rand) {
  if (who === 'gate' && first) return 'castle.halt'
  const r = who === 'maid' ? 0 : rand()
  if (r >= FOLK.hail + FOLK.nod) return null
  if (r >= FOLK.hail) return 'pass.nod'
  const pool = FOLK_SAYS[who][rand() < FOLK.color ? 0 : 1]
  return pool[(rand() * pool.length) | 0]
}

// What the kitchen maid opens with by wardTier, `shut` as `kept` when a shut ward keeps some of the household from the rest
// (castles/household.js someKept); the keep's wards are none of her business when the caller passes no tier.
const MAID_WARDS = {
  kept: 'Half the keep is locked down by an enchantment, and some of us are shut in! Unknot it if you can. ',
  shut: 'Half the keep is locked down by an enchantment! Be careful in there, and unknot it if you can. ',
  some: 'Some of the wards are broken, bless you, but the rest still hold the keep. ',
  most: 'Nearly the whole keep is free again, and I have you to thank! ',
  all: 'The keep is free at last, and we owe it all to you! ',
}

/** What the kitchen maid says in castle `lay`: the ghost she has seen when it `haunted`, the noises below, and while the dungeon is
 * still locked where its key is said to be (keyChamber); first, by the wards' `tier` (talk/castle.js wardTier, `shut` read as `kept`
 * when `kept`), what has befallen the keep, and then her tale only while the line still fits the caption. */
export function maidSays(lay, haunted, unlocked, tier = null, kept = false) {
  if (tier !== null && MAID_WARDS[tier] === undefined) throw new Error(`maidSays: no ward tier ${tier}`)
  const ward = tier === null ? '' : MAID_WARDS[tier === 'shut' && kept ? 'kept' : tier]
  const hint = { throne: 'The lord keeps its key about his hall.', treasury: 'Its key lies in the treasury, they say.', bedchamber: 'The lord keeps its key in his bedchamber.' }[keyChamber(lay).c.role]
  const tale = unlocked ? 'You went down the dungeons? Rather you than me. I still hear it, some nights.' : `${haunted ? 'I saw a ghost, all white and drifting! ' : ''}Things scratch and moan behind the dungeon door at night. ${hint}`
  return ward === '' || fits(ward + tale) ? ward + tale : ward.trimEnd()
}

/** Where the clock has the person of `spec`: stood at their post, pacing their wall at FOLK.pace with FOLK.standS at each end, or out along the trail from the castle to the roads
 * and away to town, then back and in at the gate, each leg at FOLK.trail. `{ x, y, z, h, clip }`, or null while away. */
function roundAt(spec, seconds) {
  if (spec.path !== undefined) {
    const [a, b] = spec.path, L = Math.hypot(b[0] - a[0], b[1] - a[1]), leg = L / FOLK.pace, cycle = 2 * (leg + FOLK.standS)
    const t = (seconds + (hash32(spec.x * 100 | 0, 7) % 60)) % cycle, back = t >= cycle / 2, u = t % (cycle / 2)
    const f = Math.min(1, u / leg), [from, to] = back ? [b, a] : [a, b]
    return { x: from[0] + (to[0] - from[0]) * f, y: spec.y, z: from[1] + (to[1] - from[1]) * f, h: facing(to[0] - from[0], to[1] - from[1]) + (f === 1 ? Math.PI : 0), clip: f < 1 ? 'walk' : 'idle' }
  }
  if (spec.trail === undefined) return spec
  const pts = spec.trail
  if (spec.lens === undefined) {
    spec.lens = [0]
    for (let i = 1; i < pts.length; i++) spec.lens.push(spec.lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]))
  }
  const L = spec.lens[spec.lens.length - 1], leg = L / FOLK.trail, cycle = 2 * (leg + FOLK.awayS)
  const t = (seconds + spec.offset * cycle) % cycle, back = t >= cycle / 2, u = t % (cycle / 2)
  if (u >= leg) return null
  const d = back ? L * (1 - u / leg) : L * (u / leg)
  let i = 1
  while (i < pts.length - 1 && spec.lens[i] < d) i++
  const f = (d - spec.lens[i - 1]) / (spec.lens[i] - spec.lens[i - 1]), a = pts[i - 1], b = pts[i]
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, h: back ? facing(a[0] - b[0], a[2] - b[2]) : facing(b[0] - a[0], b[2] - a[2]), clip: 'walk' }
}
/** The end of `trail` nearer `at`, where one held past its time to be gone leaves by. */
function endNear(trail, at) {
  const [a, b] = [trail[0], trail[trail.length - 1]].map(([x, y, z]) => ({ x, y, z, d: Math.hypot(x - at.x, z - at.z) }))
  return a.d < b.d ? a : b
}
const stays = (p) => p.spec.path === undefined && p.spec.trail === undefined

const _v = new THREE.Vector3()
const _her = new THREE.Vector3()
const _m = new THREE.Matrix4()
// Where up a body (m) the room's light on it is read.
const CHEST = 1.1

export class CastleFolk {
  /** `castles` render/castles.js Castles; `people()` the Townsfolk whose pools they are drawn in; `ground(x, z)` the overworld's ground or stone top; `patch(material, cacheKey)` the
   * lighting's vertex patch; `tint(x, y, z, out)` a body's in the room's light (RoomLight.tint); `trails` the keep trails' road records (the world plan's castlePlan, `{ id, pts }`); `wards(site)` castle `site`'s `{ open, total }` wards;
   * `gifts` `{ open(site), taken(site, bit) }`: whether every ward in `site` is open, and whether gift `bit` there is already hers; `region()` the towns ({ name, x, z }) and cave mouths ({ x, z })
   * their talk names, null until the world's people are up. */
  constructor(scene, { castles, people, ground, patch, tint, trails, wards, gifts, region }) {
    this.scene = scene
    this.castles = castles
    this.people = people
    this.ground = ground
    this.patch = patch
    this.tint = tint
    this.trails = trails
    this.wards = wards
    this.giftsOf = gifts
    this.region = region
    // Each castle's cast for the talk (dialogue/cast.js), by site id; those she is talking with, and what the room is owed of it.
    this.casts = new Map()
    this.talking = new Set()
    this.outbox = []
    // The gift being offered `{ cast, g, laid, since }`, or null; the clock the next giver is looked for at.
    this.offer = null
    this.giftAt = 0
    this.hailAt = -Infinity
    this.inner = new THREE.Group()
    this.outer = new THREE.Group()
    this.inner.name = 'v2-castle-folk-inside'
    this.outer.name = 'v2-castle-folk-outside'
    scene.add(this.inner, this.outer)
    // Each cast: the site it is for, its lay, its group, and its people `{ spec, obj, puppet, b, clip, lod, pose, ... }`.
    this.inside = null
    this.outside = null
    this.her = { x: 0, y: 0, z: 0 }
    const T = FOLK.torch, wood = new THREE.CylinderGeometry(0.022, 0.03, T.len, 6).translate(0, T.len / 2, 0), head = new THREE.CylinderGeometry(0.045, 0.034, 0.12, 6).translate(0, T.len - 0.04, 0)
    for (const [g, c] of [[wood, 0x4a3422], [head, 0x1c1612]]) g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => new THREE.Color(c).toArray()).flat(), 3))
    const stave = mergeGeometries([wood.deleteAttribute('uv'), head.deleteAttribute('uv')])
    wood.dispose(); head.dispose()
    this.staves = new THREE.InstancedMesh(stave, patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'v2-castle-folk-torch'), TORCHES)
    this.staves.name = 'v2-castle-folk-torches'
    this.staves.visible = false
    this.flames = new Flames(TORCHES, TORCH)
    scene.add(this.staves, this.flames.group)
    // The lit torches' flames this frame (world points with their flicker phase), and the night they were lit by.
    this.lights = []
    this.night = 0
    // The household ways (castles/household.js) last worked out by `nav` (castles/nav-worker.js, made when first wanted): `{ site, ways }` or null, and the `site:mask` last asked for.
    this.nav = null
    this.ways = null
    this.asked = null
  }

  /** The townsfolk, loaded. */
  _folk() {
    const folk = this.people()
    if (folk === null) throw new Error('CastleFolk: castles stand only where towns are, so the townsfolk are there to share with')
    return folk.lazy.need().then(() => folk)
  }

  /** Castle `site`'s people and places as the talk names them (dialogue/cast.js castleCast). */
  castOf(site) {
    return this._known(site).cast
  }

  /** What castle `site`'s person `id` can tell her of the way about it (castle-ways.js directions). */
  guide(site, id) {
    const { lay, specs } = this._known(site)
    return directions(lay, site.yaw, specs, id, this.wards(site).mask)
  }

  _known(site) {
    let known = this.casts.get(site.id)
    if (known === undefined) {
      const { lay, inside, outside } = this.castles.planOf(site), of = (group, specs) => specs.map((spec, i) => ({ group: group.name, i, spec }))
      const folk = [...of(this.inner, inside), ...of(this.outer, [...outside, ...travellers(site, this._trail(site))])]
      known = { lay, cast: castleCast(site, folk, { ...this.region(), key: keyChamber(lay).c.role }), specs: Object.fromEntries(folk.map(({ group, i, spec }) => [`castle:${site.seed}:${group}:${i}`, spec])) }
      this.casts.set(site.id, known)
    }
    return known
  }

  /** Into `group`, a cast of `specs` for site `site`, who come in one a frame (_step) once the townsfolk are loaded. */
  _cast(site, lay, specs, group) {
    this._clear(group)
    const cast = { site, lay, group, people: [], home: null, folk: null }, rooms = lay.nodes.filter((n) => n.kind === 'room' && !n.unused).length
    // Inside, the household's walks between rooms: who they are, where each one's post is, and those the lord's rooms keep in.
    if (group === this.inner) {
      const whos = specs.map((q) => q.who)
      cast.home = { whos, homes: specs.map((q) => [q.x, q.y, q.z]), keeps: specs.map((q) => q.who === 'guard' && LORDS.has(q.room.role)), ties: householdTies(site.seed, whos), plan: null }
    }
    specs.forEach((spec, i) => {
      const { pack, he } = bodyVoice(spec.body), h = hash32(site.seed, i + 80), id = `castle:${site.seed}:${group.name}:${i}`
      const voice = { pack, he, rate: 1 + ((h % 201) / 100 - 1) * VOICE.rate, tilt: (((h >>> 8) % 201) / 100 - 1) * VOICE.tilt }
      const mind = { id, kind: 'human', voice, who: spec.who, name: this.castOf(site).people[id].name, castle: site.seed }
      const size = TRADES.heightM[spec.body] * (1 + FOLK.sizeVar * (((hash32(site.seed, i) % 200) / 100) - 1))
      // `greet` while coming to her or waiting there (conversations.js), `held` while she talks with them, `storm` while walking off from her; `off` until it is back on its round after. `peer` whose talk it is when not hers. `torch` the flicker phase of the one they carry, or null. `hand` where what they are taking came from (reach), `fed` their meals as they show (Townsfolk.fedNow), `scared` the time of the last one they ran from.
      const p = { i, leg: null, spec, obj: null, puppet: null, mats: null, b: null, clip: null, cue: 0, mind, near: false, spoke: 0, lod: -1, size, pose: { x: 0, y: 0, z: 0, heading: 0 }, grow: 1, hand: null, fed: {}, scared: null, red: false, rooms, site, lay, greet: null, held: false, storm: null, off: false, peer: null, wire: `kf:${site.seed}:${group === this.inner ? 'i' : 'o'}${i}`, told: null, tellAt: 0, gestureUntil: 0, torch: TORCH_BEARERS.has(spec.who) ? (h % 628) / 100 : null }
      p.fedKey = p.wire
      cast.people.push(p)
    })
    this._folk().then((folk) => { cast.folk = folk })
    group.userData.cast = cast
    group.position.set(site.x, 0, site.z)
    group.rotation.y = site.yaw
    return cast
  }

  /** Person `p` of `cast` drawn from now on. */
  _enter(p, cast) {
    const { spec, i, site } = p, at = TRADES.bodies.indexOf(spec.body)
    if (at < 0) throw new Error(`CastleFolk: ${spec.body} is no townsfolk trade`)
    const b = cast.folk.bodies[at], { id: mesh, plain } = cast.folk.pools[b.pool]
    for (const name of ['idle', 'walk', spec.clip]) if (!(b.durations[name] > 0)) throw new Error(`CastleFolk: ${mesh} has no ${name} clip`)
    // A baked body wears the pool's material; a skinned one also a fade pair of its own, lit as that is.
    p.mats = puppetMode() === 'baked' ? { plain, in: null, out: null } : makePuppetMaterials(`townsfolk-${mesh}`, plain)
    if (p.mats.in !== null) for (const m of [p.mats.in, p.mats.out]) { m.map = b.asset.map; this.patch(m, 'v2-townsfolk') }
    p.b = b
    p.puppet = makePuppet(b.asset, p.mats, { clipFade: 0.25 })
    p.puppet.skin = b.skin
    const k = p.size / b.height
    p.puppet.group.matrix.makeScale(k, k * b.squash, k)
    p.puppet.group.matrixWorldNeedsUpdate = true
    p.obj = new THREE.Group()
    p.obj.add(p.puppet.group)
    p.obj.position.set(spec.x, spec.y, spec.z)
    p.obj.rotation.y = spec.h
    cast.group.add(p.obj)
    p.clip = spec.clip
    p.puppet.play(spec.clip, p.cue, (hash32(site.seed, i + 40) % 1000) / 100)
  }

  _play(p, clip) {
    if (p.clip === clip) return
    p.clip = clip
    p.puppet.play(clip, ++p.cue, 0)
  }

  /** Empties `group` of its cast: each puppet released, and what each wore of its own disposed. The plain materials are shared and kept. */
  _clear(group) {
    const cast = group.userData.cast
    if (cast !== undefined) for (const p of cast.people) {
      if (p.puppet === null) continue
      p.puppet.release()
      p.puppet.skeleton.dispose()
      if (p.mats.in !== null) { p.mats.in.dispose(); p.mats.out.dispose() }
    }
    group.clear()
    group.userData.cast = undefined
  }

  /** Who of the drawn cast has just come within `near` m of `her` ({ x, y, z }) at `seconds`, each once a time she comes, `met(id)` telling whether she has ever talked with person `id`:
   * `[{ who, tier, kept, mind, moment, feet, mouth }]` (maidSays has tier and kept), world points. The maid comes with a null moment when another spoke too lately. */
  barks(her, near, seconds, met) {
    const cast = this.inner.visible ? this.inside : this.outer.visible ? this.outside : null
    if (cast === null) return []
    const out = []
    for (const p of cast.people) {
      if (p.obj === null || !p.obj.visible) continue
      // Whoever talks with her has had their say until she leaves and comes again.
      if (p.held && p.peer === null) p.near = true
      if (p.held || p.greet !== null) continue
      const feet = p.obj.getWorldPosition(new THREE.Vector3()), d = Math.hypot(her.x - feet.x, her.z - feet.z)
      const close = d < near && Math.abs(her.y - feet.y) < 3
      if (close && !p.near) {
        let moment = folkMoment(p.spec.who, p.spoke === 0 && !met(p.mind.id), Math.random)
        if (moment !== null && seconds - this.hailAt < FOLK.hailGapS) moment = null
        if (moment !== null) this.hailAt = seconds
        if (moment !== null || p.spec.who === 'maid') out.push({ who: p.spec.who, tier: this.tier(cast.site), kept: someKept(this.household(cast.site)), mind: p.mind, moment, feet, mouth: { x: feet.x, y: feet.y + FOLK.mouth, z: feet.z } })
        p.spoke++
      }
      if (close) p.near = true
      else if (d > near + 2) p.near = false
    }
    return out
  }

  /** Castle `site`'s wardTier. */
  tier(site) {
    const { open, total } = this.wards(site)
    return wardTier(open, total)
  }

  /** Once a frame in the castle she is in, at `seconds`; `free` whether she is neither talking nor awaiting someone. Once every ward there is open, a giver
   * (GIFT.max of them, talk/castle-gifts.js) comes to her unasked and holds a gift out. Returns the events for the caller to carry out:
   * `{ type: 'offer', site, bit, kind, mind, text, at, mouth }` to lay the gift at the hand `at`, and `{ type: 'end', site, bit }` when it is taken, or the giver gave up or lost her. */
  gifts(seconds, free) {
    const cast = this.inner.visible ? this.inside : null, out = []
    const o = this.offer
    if (o !== null) {
      const p = o.g.p, her = this._herIn(o.cast)
      const gone = cast !== o.cast, taken = !gone && this.giftsOf.taken(o.cast.site, o.g.bit)
      const talked = !gone && !taken && !p.held && p.greet === null
      const far = !gone && o.laid && Math.hypot(her.x - p.obj.position.x, her.z - p.obj.position.z) > FOLK.comeM
      const stale = o.laid && seconds - o.since > FOLK.giftWaitS
      if (gone || taken || talked || far || stale) {
        if (!talked) this.release(p)
        this.offer = null
        if (!taken) this.giftAt = seconds + FOLK.giftAgainS
        out.push({ type: 'end', site: o.cast.site, bit: o.g.bit })
      } else if (!o.laid && p.greet.at !== Infinity) {
        o.laid = true
        o.since = seconds
        this.gesture(p, 'talk-gesture', seconds)
        const feet = p.obj.getWorldPosition(new THREE.Vector3()), dx = this.her.x - feet.x, dz = this.her.z - feet.z, d = Math.hypot(dx, dz)
        const at = { x: feet.x + (dx / d) * FOLK.giftReach, y: feet.y + FOLK.giftY, z: feet.z + (dz / d) * FOLK.giftReach }
        out.push({ type: 'offer', site: o.cast.site, bit: o.g.bit, kind: o.g.kind, mind: p.mind, text: giftSays(o.g.kind, hash32(o.cast.site.seed, o.g.bit)), at, mouth: { x: feet.x, y: feet.y + FOLK.mouth, z: feet.z } })
      }
      return out
    }
    if (cast === null || !free || seconds < this.giftAt || !this.giftsOf.open(cast.site)) return out
    this.giftAt = seconds + FOLK.giftPollS
    if (Math.random() >= FOLK.giftOdds) return out
    if (cast.givers === undefined) cast.givers = planGifts(cast.people.map((p) => p.spec.who), cast.site.seed).map((g) => ({ p: cast.people[g.person], bit: g.bit, kind: g.kind }))
    const g = offerable(cast.givers, (bit) => this.giftsOf.taken(cast.site, bit)).find((q) => q.p.obj !== null && q.p.obj.visible && q.p.lod < LOD_RUNGS && !q.p.held && q.p.greet === null && !q.p.off && this.near(q.p))
    if (g === undefined) return out
    this.approach(g.p, FOLK.giftM)
    this.offer = { cast, g, laid: false, since: seconds }
    return out
  }

  /** Her position in `cast`'s local frame. */
  _herIn(cast) {
    cast.group.updateMatrixWorld()
    return cast.group.worldToLocal(new THREE.Vector3(this.her.x, this.her.y, this.her.z))
  }

  /** The turn of the drawn cast's talk among themselves due at `seconds` while `her` ({ x, y, z }) is in earshot, as townsfolk.js's: `[{ site, a, b, chat, turn, mouth }]`, `a` and `b` two people
   * who opens first, `chat` which talk of the clock's it is and `turn` counted from its start. The same two talk in every client: two whose round never leaves them, within FOLK.pairM. */
  chatter(her, seconds) {
    const cast = this.inner.visible ? this.inside : this.outer.visible ? this.outside : null
    if (cast === null) return []
    const chat = Math.floor(seconds / FOLK.chatS), s = seconds - chat * FOLK.chatS, [mine, theirs] = FOLK.turnS
    const turn = 2 * Math.floor(s / (mine + theirs)) + (s % (mine + theirs) < mine ? 0 : 1)
    if (turn >= FOLK.turns || (cast.said === chat * FOLK.turns + turn)) return []
    cast.said = chat * FOLK.turns + turn
    cast.pairs ??= cast.people.flatMap((p) => cast.people.filter((q) => q !== p && stays(p) && stays(q) && Math.abs(q.spec.y - p.spec.y) < 1 && Math.hypot(q.spec.x - p.spec.x, q.spec.z - p.spec.z) < FOLK.pairM).map((q) => [p, q]))
    const pair = this._chatPair(cast, chat)
    if (pair === null) return []
    const [a, b] = pair
    if ([a, b].some((p) => p.obj === null || !p.obj.visible || p.off)) return []
    const v = (turn % 2 === 0 ? a : b).obj.getWorldPosition(new THREE.Vector3())
    v.y += FOLK.mouth
    if (Math.hypot(her.x - v.x, her.y - v.y, her.z - v.z) > FOLK.overhearM) return []
    return [{ site: cast.site, a, b, chat, turn, mouth: v }]
  }

  /** Who talks in `cast` in talk `chat`: a guest and whom they came to see while the guest stays the talk through, else two who
   * stand within FOLK.pairM and are not part of a visit; null for nobody. */
  _chatPair(cast, chat) {
    const from = chat * FOLK.chatS, talk = FOLK.turns / 2 * (FOLK.turnS[0] + FOLK.turnS[1])
    let pairs = cast.pairs
    if (cast.home !== null) {
      const plan = this._plan(cast, from), u = from - plan.block * VISIT.blockS
      const staying = plan.visits.filter((v) => [u, u + talk].every((t) => { const g = guestAt(v, t); return g !== null && g.still }))
      if (staying.length > 0) { const v = staying[hash32(cast.site.seed, chat) % staying.length]; return [cast.people[v.guest], cast.people[v.host]] }
      pairs = pairs.filter((pq) => pq.every((p) => !plan.of.has(p.i)))
    }
    return pairs.length === 0 ? null : pairs[hash32(cast.site.seed, chat) % pairs.length]
  }

  /** The household ways of inside `cast` with its wards as they are now, or the last worked out while those are, or null. */
  _ways(cast) {
    const { site } = cast, mask = this.wards(site).mask, have = this.ways !== null && this.ways.site === site.id ? this.ways.ways : null, key = `${site.id}:${mask}`
    if ((have === null || have.mask !== mask) && this.asked !== key) {
      this.asked = key
      this._navJob({ id: site.id, seed: site.seed, mask, at: cast.home.homes })
    }
    return have
  }

  /** Into the nav worker, held until it says it is ready (castles/worker.js says why). */
  _navJob(job) {
    if (this.nav === null) {
      const w = new Worker(new URL('../castles/nav-worker.js', import.meta.url), { type: 'module' })
      this.nav = { w, held: [] }
      w.onmessage = (ev) => {
        const d = ev.data
        if (d.ready) { for (const j of this.nav.held) w.postMessage(j); this.nav.held = null; return }
        if (d.error !== undefined) throw new Error(`CastleFolk: castle ${d.seed}'s ways: ${d.error}`)
        this.ways = { site: d.id, ways: d.ways }
      }
      w.onerror = (e) => { throw new Error(`CastleFolk: the nav worker failed at ${e.filename}:${e.lineno}: ${e.message}`) }
    }
    if (this.nav.held === null) this.nav.w.postMessage(job)
    else this.nav.held.push(job)
  }

  /** Inside `cast`'s plan for the block at `seconds` (household.js visitPlan): `{ block, ways, visits, of }`, `of` each one's visit
   * by person. Made at the block's start from the ways known then, so a ward opened mid-block sends nobody through it till the next. */
  _plan(cast, seconds) {
    const block = Math.floor(seconds / VISIT.blockS), h = cast.home
    if (h.plan !== null && h.plan.block === block && h.plan.ways !== null) return h.plan
    const ways = this._ways(cast)
    if (h.plan !== null && h.plan.block === block && ways === null) return h.plan
    const visits = ways === null ? [] : visitPlan(cast.site.seed, block, h.whos, h.homes, ways, h.ties, h.keeps), of = new Map()
    for (const v of visits) { of.set(v.guest, v); of.set(v.host, v) }
    h.plan = { block, ways, visits, of }
    return h.plan
  }

  /** Where inside `cast`'s plan has `p` at `seconds`: `{ x, y, z, h, clip, leg }`, `leg` `{ v, along }` while out on visit `v`'s way. */
  _scheduled(p, cast, seconds) {
    const plan = this._plan(cast, seconds), v = plan.of.get(p.i), s = p.spec, home = { x: s.x, y: s.y, z: s.z, h: s.h, clip: s.clip, leg: null }
    const g = v === undefined ? null : guestAt(v, seconds - plan.block * VISIT.blockS)
    if (g === null) return home
    if (v.host === p.i) {
      const t = pointOn(v.way, v.way.len)
      return g.still ? { ...home, h: facing(t.x - s.x, t.z - s.z), clip: 'idle' } : home
    }
    const t = pointOn(v.way, g.along), [hx, , hz] = cast.home.homes[v.host], back = seconds - plan.block * VISIT.blockS >= VISIT.leaveS
    const h = g.still ? facing(hx - t.x, hz - t.z) : back ? facing(-t.ux, -t.uz) : facing(t.ux, t.uz)
    return { x: t.x, y: t.y, z: t.z, h, clip: g.still ? 'idle' : 'walk', leg: { v, along: g.along } }
  }

  /** Which of the inside cast of `site` can walk to each other, as a talk's world holds it (castles/household.js): `{ parts, apart,
   * joined }`; empty while she is elsewhere or the ways are being worked out. */
  household(site) {
    const cast = this.inside, out = { parts: {}, apart: {}, joined: {} }
    if (cast === null || cast.site !== site) return out
    const ways = this._ways(cast)
    if (ways === null) return out
    cast.people.forEach((p) => { out.parts[p.mind.id] = ways.part[p.i]; out.apart[p.mind.id] = ways.apart[p.i]; out.joined[p.mind.id] = ways.joined[p.i] })
    return out
  }

  /** Once a frame: the inside cast while she is in castle `site` (its floor `oy`), else the outside cast of the nearest drawn castle
   * within FOLK.drawM of `her`, posed at `seconds`. */
  update(dt, seconds, her, site, oy, night, t) {
    if (!(night >= 0)) throw new Error(`CastleFolk.update: needs night, got ${night}`)
    if (this.region() === null) return
    this.her.x = her.x; this.her.y = her.y; this.her.z = her.z
    this.night = night
    if (site !== null) {
      if (this.inside === null || this.inside.site !== site) {
        const { lay, inside } = this.castles.planOf(site)
        this.inside = this._cast(site, lay, inside, this.inner)
      }
      this.inner.position.y = oy
      this.inner.visible = true
      this.outer.visible = false
      this._step(this.inside, dt, seconds)
      this._torches(null, t)
      return
    }
    this.inner.visible = false
    const s = this.castles.nearestDrawn(her, FOLK.drawM)
    if (s === null) { this.outer.visible = false; this._torches(null, t); return }
    if (this.outside === null || this.outside.site !== s) {
      const { lay, outside } = this.castles.planOf(s)
      const ground = (x, z) => this.ground(...toWorld(s, x, z)) - s.y
      const stood = outside.map((q) => (q.who === 'gate' ? atRampFoot(q, ground) : q.y === undefined ? { ...q, y: ground(q.x, q.z) } : q))
      this.outside = this._cast(s, lay, [...stood, ...travellers(s, this._trail(s))], this.outer)
    }
    this.outer.position.y = s.y
    this.outer.visible = true
    this._step(this.outside, dt, seconds)
    this._torches(this.outside, t)
  }

  /** Each drawn torch bearer's torch put in the hand and lit by the night, the flames at their tops (`cast` null: none). */
  _torches(cast, t) {
    const T = FOLK.torch, lit = this.night > FOLK.torchNight
    this.lights.length = 0
    if (cast !== null) for (const p of cast.people) {
      if (p.torch === null) continue
      if (!lit || p.obj === null || p.lod >= LOD_RUNGS || (p.puppet.baked && p.puppet.baking)) continue
      _v.setFromMatrixPosition(p.puppet.skeleton.bones[p.b.wrist].matrixWorld).applyMatrix4(p.puppet.group.matrix)
      p.obj.updateWorldMatrix(true, false)
      this.staves.setMatrixAt(this.lights.length, _m.makeTranslation(_v.x, _v.y - T.grip, _v.z).premultiply(p.obj.matrixWorld))
      _v.set(0, T.len, 0).applyMatrix4(_m)
      this.flames.place(this.lights.length, _v.x, _v.y, _v.z, { height: TORCH.height, radius: TORCH.radius, phase: p.torch })
      this.lights.push({ x: _v.x, y: _v.y, z: _v.z, phase: p.torch })
    }
    this.staves.count = this.lights.length
    this.staves.visible = this.staves.count > 0
    if (this.staves.visible) { this.staves.instanceMatrix.needsUpdate = true; this.staves.computeBoundingSphere() }
    this.flames.count = this.lights.length
    this.flames.update(t, [this.night, this.night, this.night])
  }

  /** Into `out` (main.js's torch list), each lit torch as lighting.js's setTorches takes it, with its distance `d` from `head`. */
  torchLights(head, now, out) {
    for (const l of this.lights) out.push({ x: l.x, y: l.y + 0.15, z: l.z, strength: this.night * flicker(now, l.phase), reach: FOLK.torchReach, d: Math.hypot(l.x - head.x, l.y - head.y, l.z - head.z) })
  }

  /** The keep trail leaving site `s`, castle end first, or null when no road reached it. */
  _trail(s) {
    let best = null, bestD = s.reach + 40
    for (const r of this.trails) for (const [end, pts] of [[r.pts[0], r.pts], [r.pts[r.pts.length - 1], [...r.pts].reverse()]]) {
      const d = Math.hypot(end[0] - s.x, end[2] - s.z)
      if (d < bestD) { bestD = d; best = pts }
    }
    return best
  }

  _step(cast, dt, seconds) {
    const next = cast.folk === null ? undefined : cast.people.find((p) => p.obj === null)
    if (next !== undefined) this._enter(next, cast)
    cast.group.updateMatrixWorld()
    cast.group.worldToLocal(_her.set(this.her.x, this.her.y, this.her.z))
    for (const p of cast.people) {
      if (p.obj === null) continue
      if (p.peer !== null && seconds - p.peer.heard > ANCHOR_STALE_S) this.release(p)
      const at = p.peer === null ? _her : p.peer.her
      const m = this._meal(p, cast, seconds)
      if (p.storm !== null) this._storming(p, cast, dt, seconds)
      else if (p.hand !== null) this._face(p, cast, p.hand)
      else if (m !== null && !p.held && p.greet === null && (m.still || m.wonderAt !== null)) this._wonder(p, m)
      else if (p.held || p.greet !== null) this._attend(p, cast, at.x, at.z, dt, seconds)
      else if (p.off) this._return(p, cast, dt, seconds)
      else this._onRound(p, cast, seconds)
      p.obj.getWorldPosition(_v)
      p.pose.x = _v.x; p.pose.y = _v.y; p.pose.z = _v.z; p.pose.heading = p.obj.rotation.y + cast.site.yaw
      p.lod = critterTier(p.size, Math.hypot(_v.x - this.her.x, _v.y - this.her.y, _v.z - this.her.z), p.lod, LOD_RUNGS)
      p.puppet.show(p.lod < LOD_RUNGS ? p.lod : -1)
      p.puppet.step(dt)
      if (cast === this.inside && p.puppet.baked) this.tint(p.pose.x, p.pose.y + CHEST, p.pose.z, p.puppet.tint)
      const red = m === null ? 0 : m.red
      if (p.puppet.baked && (red > 0 || p.red)) reddened(cast === this.inside ? p.puppet.tint : p.puppet.tint.setRGB(1, 1, 1), red)
      p.red = red > 0
    }
    this._tellTalks(cast, seconds)
  }

  /** What `p` has eaten as it shows on them now (Townsfolk.fedNow) or null: their size set, and a run begun from a meal that scares them. */
  _meal(p, cast, seconds) {
    const folk = this.people(), m = folk.fedNow(p.fedKey, p.fed)
    p.grow = m === null ? 1 : m.grow
    p.obj.scale.setScalar(p.grow)
    if (m === null || m.scare === null || m.scare.at === p.scared) return m
    p.scared = m.scare.at
    p.hand = null
    this.talking.delete(p)
    this._stormOff(p, seconds, cast.group.worldToLocal(_v.set(m.scare.x, m.scare.y, m.scare.z)), FOLK.run)
    const cries = SCREAMS[CRY[p.spec.body]]
    if (seconds - p.scared < 1) folk.screamed.push({ sound: cries[Math.floor(Math.random() * cries.length)], x: p.pose.x, y: p.pose.y + p.size * 0.9, z: p.pose.z })
    return m
  }

  /** Stood where they are, a wonder's look about them now and then another way. */
  _wonder(p, m) {
    p.off = true
    this._play(p, 'idle')
    if (m.wonderAt !== null) p.obj.rotation.y = (hash32(p.site.seed, p.spec.x * 100, Math.floor((m.now - m.wonderAt) / TOWNSFOLK.meal.lookS)) / 4294967296) * 2 * Math.PI
  }

  /** Turned to `at` (world). */
  _face(p, cast, at) {
    const dx = at.x - p.pose.x, dz = at.z - p.pose.z
    if (Math.hypot(dx, dz) > 0.01) p.obj.rotation.y = facing(dx, dz) - cast.site.yaw
  }

  /** Taking what is handed them (handovers.js): stopped and turned to `at` (world {x, z}), `clip` begun `from` s in or waiting for the thing (null), until reached(). */
  reach(p, clip, at, from) {
    p.off = true
    p.hand = { x: at.x, z: at.z }
    if (clip === null) { this._play(p, 'idle'); return }
    p.clip = clip
    p.puppet.play(clip, ++p.cue, from)
  }

  reached(p) { p.hand = null }

  /** The drawn person whose fedKey is `key`, or null. */
  byKey(key) {
    const cast = this.inner.visible ? this.inside : this.outer.visible ? this.outside : null
    return cast?.people.find((p) => p.fedKey === key && p.obj !== null && p.obj.visible) ?? null
  }

  /** Coming to her at FOLK.come until `greet.come` m off, then standing turned to her, a gesture played out before the idle. */
  _attend(p, cast, hx, hz, dt, seconds) {
    const o = p.obj.position, dx = hx - o.x, dz = hz - o.z, d = Math.hypot(dx, dz)
    if (p.greet !== null && p.greet.at === Infinity) {
      if (d > p.greet.come) {
        this._walk(p, cast, dx / d, dz / d, Math.min(d - p.greet.come, FOLK.come * dt))
        return
      }
      p.greet.at = seconds
    }
    if (d > 0.01) p.obj.rotation.y = facing(dx, dz)
    if (seconds >= p.gestureUntil) this._play(p, 'idle')
  }

  /** Back to where its round has it by now, running when that is far. */
  _return(p, cast, dt, seconds) {
    if (cast.home !== null) { this._homeward(p, cast, dt, seconds); return }
    const o = p.obj.position, to = roundAt(p.spec, seconds) ?? endNear(p.spec.trail, o), dx = to.x - o.x, dz = to.z - o.z, d = Math.hypot(dx, dz), run = d > FOLK.runM
    const step = (run ? FOLK.run : FOLK.come) * dt
    if (d > Math.max(0.05, step)) { this._walk(p, cast, dx / d, dz / d, step, run ? 'run' : 'walk'); return }
    p.off = false
    this._onRound(p, cast, seconds)
  }

  /** Inside, back to where the plan has `p` by now: along the way it was out on, else straight to its post within its own room and
   * from there out along the plan's way, running when that is far. */
  _homeward(p, cast, dt, seconds) {
    const to = this._scheduled(p, cast, seconds), o = p.obj.position
    if (p.leg === null) {
      const s = p.spec, dx = s.x - o.x, dz = s.z - o.z, d = Math.hypot(dx, dz), run = d > FOLK.runM, step = (run ? FOLK.run : FOLK.come) * dt
      if (d > Math.max(0.05, step)) { this._walk(p, cast, dx / d, dz / d, step, run ? 'run' : 'walk'); return }
      if (to.leg === null) { p.off = false; this._onRound(p, cast, seconds); return }
      p.leg = { v: to.leg.v, along: 0 }
    }
    const same = to.leg !== null && to.leg.v === p.leg.v, gap = (same ? to.leg.along : 0) - p.leg.along, run = Math.abs(gap) > FOLK.runM, step = (run ? FOLK.run : FOLK.come) * dt
    if (Math.abs(gap) > Math.max(0.05, step)) {
      p.leg.along += Math.sign(gap) * step
      const t = pointOn(p.leg.v.way, p.leg.along)
      o.set(t.x, t.y, t.z)
      p.obj.rotation.y = gap > 0 ? facing(t.ux, t.uz) : facing(-t.ux, -t.uz)
      this._play(p, run ? 'run' : 'walk')
      return
    }
    if (!same) { p.leg = null; return }
    p.off = false
    this._onRound(p, cast, seconds)
  }

  /** Off from her at `storm.pace` m/s for FOLK.stormS, along its own wall or about its own chamber, then stood with its back to her. */
  _storming(p, cast, dt, seconds) {
    const s = p.storm, step = s.pace * dt, o = p.obj.position, { path, room, who } = p.spec
    if (seconds >= s.until) { p.storm = null; return }
    let x = o.x + s.ux * step, z = o.z + s.uz * step
    if (who === 'lore' || p.leg !== null) { x = o.x; z = o.z } else if (path !== undefined) {
      const [a, b] = path, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L
      const along = Math.max(0, Math.min(L, (o.x - a[0]) * ux + (o.z - a[1]) * uz + Math.sign(s.ux * ux + s.uz * uz || 1) * step))
      x = a[0] + ux * along; z = a[1] + uz * along
    } else if (room !== undefined) {
      const [x0, z0, x1, z1] = room.rect, c = STAND.clear
      x = Math.max(x0 + c, Math.min(x1 - c, x)); z = Math.max(z0 + c, Math.min(z1 - c, z))
    }
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz)
    if (d > step * 0.2) { this._walk(p, cast, dx / d, dz / d, d, s.pace > FOLK.come ? 'run' : 'walk'); return }
    p.obj.rotation.y = facing(s.ux, s.uz)
    this._play(p, 'idle')
  }

  /** `step` m along unit (ux, uz), facing it; outside, on the ground. */
  _walk(p, cast, ux, uz, step, clip = 'walk') {
    const o = p.obj.position
    o.x += ux * step; o.z += uz * step
    if (cast === this.outside) o.y = this.ground(...toWorld(cast.site, o.x, o.z)) - cast.site.y
    p.obj.rotation.y = facing(ux, uz)
    this._play(p, clip)
  }

  /** Into `into`, the drawn cast she may talk with: on her level, drawn on the ladder and not away on the road. */
  talkers(into) {
    const cast = this.inner.visible ? this.inside : this.outer.visible ? this.outside : null
    if (cast === null) return into
    for (const p of cast.people) if (p.obj !== null && p.obj.visible && p.lod < LOD_RUNGS && Math.abs(this.her.y - p.pose.y - FOLK.mouth) < 2) into.push(p)
    return into
  }

  /** `p` stops its round for her and keeps turned to her until released. */
  hold(p) {
    p.held = true
    p.off = true
    p.storm = null
    p.peer = null
    p.tellAt = 0
    this.talking.add(p)
  }

  release(p) {
    p.held = false
    p.greet = null
    p.peer = null
  }

  /** `p` has had enough of her at `from` (world), and goes off (_storming), then back to its round. */
  storm(p, seconds, from) {
    const at = this._castOf(p).group.worldToLocal(_v.set(from.x, from.y ?? 0, from.z))
    this._tell(p, 'storm', seconds, at)
    this.talking.delete(p)
    this._stormOff(p, seconds, at)
  }

  _stormOff(p, seconds, at, pace = FOLK.come) {
    const o = p.obj.position, dx = o.x - at.x, dz = o.z - at.z, d = Math.max(1e-3, Math.hypot(dx, dz))
    this.release(p)
    p.off = true
    p.storm = { until: seconds + FOLK.stormS, pace, ux: dx / d, uz: dz / d }
  }

  _castOf(p) {
    return this.inside !== null && this.inside.people.includes(p) ? this.inside : this.outside
  }

  // -- the room: her talks with them, told and heard as townsfolk.js's are (_tell there), but in the castle's own frame

  _tell(p, mode, seconds, her) {
    const o = p.obj.position, clip = mode === 'hold' ? CLIPS.indexOf(p.clip === p.spec.clip && seconds >= p.gestureUntil ? 'idle' : p.clip) : 0
    this.outbox.push([p.wire, snap(seconds), snap(o.x), snap(o.y), snap(o.z), snap(p.obj.rotation.y), -1, mode, null, snap(her.x), snap(her.z), Math.max(0, clip), snap(p.gestureUntil), p.greet === null ? 0 : p.greet.come])
    if (this.outbox.length > 64) this.outbox.shift()
  }

  _tellTalks(cast, seconds) {
    for (const p of this.talking) {
      const over = !p.held && p.greet === null, mode = over ? 'free' : p.greet !== null && p.greet.at === Infinity ? 'come' : 'hold'
      if (p.obj === null || !cast.people.includes(p)) { this.talking.delete(p); continue }
      if (!over && mode === p.told && seconds < p.tellAt) continue
      this._tell(p, mode, seconds, _her)
      p.told = over ? null : mode
      p.tellAt = seconds + ANCHOR_S
      if (over) this.talking.delete(p)
    }
  }

  pending(into = []) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
    return into
  }

  apply(anchor, now) {
    const [wire, T, x, , z, , , mode, by, hx, hz, clip, until, come] = anchor
    if (by === null || now - T > ANCHOR_STALE_S) return
    if (![T, x, z, hx, hz, until, come].every(Number.isFinite) || CLIPS[clip] === undefined) throw new Error(`CastleFolk: no such talk: ${JSON.stringify(anchor)}`)
    const p = [this.inside, this.outside].flatMap((c) => (c === null ? [] : c.people)).find((q) => q.wire === wire)
    if (p === undefined || p.obj === null || this.talking.has(p) || (p.peer !== null && p.peer.by !== by)) return
    if (mode === 'free') { if (p.peer !== null) this.release(p); return }
    if (mode === 'storm') { this._stormOff(p, now, { x: hx, z: hz }); return }
    if (mode === 'come') { if (p.peer === null || p.greet === null) p.greet = { at: Infinity, come } } else {
      p.greet = { at: T, come }
      p.obj.position.x = x; p.obj.position.z = z
      if (clip !== 0 && until > now && p.gestureUntil !== until) { this._play(p, CLIPS[clip]); p.gestureUntil = until }
    }
    p.held = true
    p.off = true
    p.storm = null
    p.peer = { by, her: { x: hx, z: hz }, heard: now }
  }

  /** Whether guard `p` can come to her (`near`). */
  reaches(p) {
    return ['guard', 'watch', 'gate'].includes(p.spec.who) && this.near(p)
  }

  /** Whether `p` is on her level within FOLK.comeM, and inside, in its own chamber and at home in it. */
  near(p) {
    if (p.leg !== null) return false
    const cast = this.inner.visible ? this.inside : this.outside
    const her = cast.group.worldToLocal(_v.set(this.her.x, this.her.y, this.her.z)), o = p.obj.position
    if (Math.hypot(her.x - o.x, her.z - o.z) > FOLK.comeM || Math.abs(her.y - o.y - FOLK.mouth) > 1.2) return false
    if (p.spec.room === undefined) return true
    const [x0, z0, x1, z1] = p.spec.room.rect
    return her.x > x0 + 0.3 && her.x < x1 - 0.3 && her.z > z0 + 0.3 && her.z < z1 - 0.3
  }

  /** Whether she is in the lord's own room `p` keeps. */
  trespassed(p) {
    return p.spec.room !== undefined && LORDS.has(p.spec.room.role) && p.spec.who === 'guard' && this.near(p)
  }

  /** `p` comes to within `come` m of her (`reaches`), and waits there. */
  approach(p, come) {
    this.hold(p)
    p.greet = { at: Infinity, come }
  }

  /** `p` plays `clip` through once, then stands idle. */
  gesture(p, clip, seconds) {
    const d = p.b.durations[clip]
    if (!(d > 0)) throw new Error(`CastleFolk: ${p.spec.body}'s mesh has no ${clip} clip`)
    this._play(p, clip)
    p.gestureUntil = seconds + d
  }

  /** On its round, where the clock has it: inside, where the household's plan has it (`_scheduled`). */
  _onRound(p, cast, seconds) {
    const at = cast.home !== null ? this._scheduled(p, cast, seconds) : roundAt(p.spec, seconds)
    p.obj.visible = at !== null
    if (at === null) return
    p.leg = cast.home !== null ? at.leg : null
    p.obj.position.set(at.x, at.y, at.z)
    p.obj.rotation.y = at.h
    this._play(p, at.clip)
  }

  dispose() {
    if (this.nav !== null) this.nav.w.terminate()
    for (const g of [this.inner, this.outer]) { this._clear(g); g.removeFromParent() }
    this.flames.group.removeFromParent()
    this.flames.dispose()
    this.staves.removeFromParent()
    this.staves.geometry.dispose()
    this.staves.material.dispose()
    this.staves.dispose()
  }
}
