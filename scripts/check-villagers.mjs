// Node-side gates for the villagers (src/v2/render/villagers.js, DESIGN.md §30).
//
//   node scripts/check-villagers.mjs
//
// One real village (rooms/village.js on a shipped entrance key) under a
// stand-in asset carrying the shipped leafkin's numbers: the road graph
// covers every road but the pads and every door and is one piece; a day of
// villagers with her far off never leaves the cobbles but for a gazing spot
// or a stool, goes in and out of its doors, stands, gazes at the lake, sits
// on the stools (never two on one, its feet clear of the disc, facing the
// fire or the lake, down and up on the sit clip's cuts) and stops to talk
// in pairs, chattering by turns; two instances stepped on different frame
// times agree to the bit; a boot mid-chapter finds the village already about
// its day, silent; her feet within three metres set every villager running,
// whimpering and panting, and none calms under thirty metres.

import * as THREE from 'three'
import { ACTS, leafkinSees } from '../src/v2/render/leafkin-gifts.js'
import { ARM_CLIPS } from '../src/v2/render/arm-clips.js'
import { idParts } from '../src/v2/render/beast-gifts.js'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { SEED } from '../src/v2/config.js'
import { V2Height } from '../src/v2/height/field.js'
import { RELIEF_SHIPPED } from '../src/v2/height/relief.js'
import { Layers } from '../src/v2/layers/layers.js'
import { validate } from '../src/v2/layers/doc.js'
import { buildRockBank } from '../src/props/rock-bank.js'
import { buildTextureArray } from '../src/textures.js'
import { SOUNDS } from '../src/v2/audio/ambience.js'
import { CRITTER_GLB } from '../src/v2/render/critters.js'
import { LAMP_GLB, LAMP_ORIGIN, Lamps, lampBankFrom } from '../src/v2/render/lamps.js'
import { HOUSE_BOUNDS, RoomProps } from '../src/v2/render/room-props.js'
import { Shell } from '../src/v2/render/shell.js'
import { HEARTH, buildHearth } from '../src/v2/render/hearth.js'
import { Stools } from '../src/v2/render/stools.js'
import {
  Villagers, AWAY_S, CLIPS, DOOR_FADE_S, EXTRA, HOMING_S, MOUTH_M, NODE_M, SPACE_M, GAZE_OFF_M, GAZE_S, INSIDE_S, LOD_TIERS, PACE, SIT, SIT_CUT, SIT_S, STARTLE_M, HIDE_S, FIND_M, TALK_M, TALK_S, WHIMPER_S, LURE_M, COURT_S, CALM_S, GREET_M, GREET_S, GREET_COOL_S, FRIEND_M, BECKONS, COURT_STOP_M, CHIDE_M, TALKS, dijkstra, pickIndoors, roadGraph,
} from '../src/v2/render/villagers.js'
import { keyOf as frogKey } from '../src/v2/render/frogs.js'
import { WalkSurface } from '../src/v2/walk.js'
import { LEAD_TICKS, popM } from '../src/v2/render/net-ease.js'
import { CHAPTER_S, chapterOf, keyHash } from '../src/sim/score.js'
import { CARRIERS, CARRY_MAX } from '../src/v2/hands.js'
import { rollInterior } from '../src/v2/rooms/interior.js'
import { COWER_WHIMPER_S, PICK, Residents } from '../src/v2/render/residents.js'
import { mulberry32 } from '../src/sim/mathx.js'
import { makeSettledMaterial } from '../src/v2/render/puppet.js'
import { PEER, STARTLE_S } from '../src/v2/render/leafkin.js'
import { readGlb } from '../tools/creatures/apply-rig-edit.mjs'
import { GEN_PROPS_DIR, readShippedAsset } from './lib/gen-prop-node.mjs'
import { HER_SCALE, buildVillage, rollVillage } from '../src/v2/rooms/village.js'
import { Trust } from '../src/v2/trust.js'
import { setPuppetMode } from '../src/v2/render/baked-puppet.js'

// These gates read the skinned Puppet's own parts (its bones, its IK, its tier meshes); check-baked-puppet.mjs covers the baked body.
setPuppetMode('skinned')

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}
const swing = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// --- the village ------------------------------------------------------------------
const KEY = 'hollow:160.0:-356.0'
const spec = rollVillage(keyHash(KEY), HOUSE_BOUNDS)
const shell = new Shell(new THREE.Scene(), buildRockBank(), buildTextureArray(), spec.shell)
const room = buildVillage({ spec, shell, house: HOUSE_BOUNDS })
const layers = Layers.deserialize(validate(room.doc))
const field = new V2Height({ heightmap: room.heightmap, layers, seed: SEED, relief: RELIEF_SHIPPED })
const roomProps = new RoomProps(new THREE.Scene(), field, { props: room.props, clearing: room.clearing, seed: spec.seed, textures: buildTextureArray(), glowMap: new THREE.Texture(), patch: (m) => m })
const lampBank = lampBankFrom(readShippedAsset(path.join(GEN_PROPS_DIR, path.basename(LAMP_GLB)), { origin: LAMP_ORIGIN }))
const lamps = new Lamps(new THREE.Scene(), field, { bank: lampBank, lamps: room.lamps, seed: 1, patch: (m) => m })
// At her size in a village, as main.js builds the walk the villagers stand on.
const walk = new WalkSurface(field, shell, { trunkAt: () => null }, { scale: HER_SCALE })
// The most a villager stands over the field: a stool's sitter is set down by its seat, and the landing is sunk under the road.
const PERCH_M = 0.5
walk.addStone(roomProps)
walk.addStone(lamps)
// The seats: the hearth's stools about the clearing's centre (its geometry alone, the way main.js reads Hearth.stools) and the room's scattered ones.
const textures = buildTextureArray()
const hearthAt = { x: room.clearing.x, z: room.clearing.z, y: field.heightAt(room.clearing.x, room.clearing.z) }
const hearth = buildHearth(buildRockBank(), spec.seed, (x, z) => field.heightAt(hearthAt.x + x, hearthAt.z + z) - hearthAt.y)
const hearthStone = {
  columnAt: (x, z, _m, out) => { let n = 0; for (const s of hearth.stools) if (Math.hypot(x - hearthAt.x - s.x, z - hearthAt.z - s.z) <= s.r && n * 2 + 1 < out.length) { out[n * 2] = hearthAt.y + s.y; out[n * 2 + 1] = hearthAt.y + s.top; n++ } return n },
  blockTopAt: (x, z) => { let top = -Infinity; for (const s of hearth.stools) if (Math.hypot(x - hearthAt.x - s.x, z - hearthAt.z - s.z) <= s.r) top = Math.max(top, hearthAt.y + s.top); return top },
}
walk.addStone(hearthStone)
const stools = new Stools(new THREE.Scene(), field, { sites: room.stools, textures, seed: spec.seed, patch: (m) => m })
walk.addStone(stools)
const seats = [...hearth.stools.map((s) => ({ x: hearthAt.x + s.x, z: hearthAt.z + s.z, top: hearthAt.y + s.top, r: s.r, lookX: hearthAt.x, lookZ: hearthAt.z })), ...stools.seats()]
const water = { isSubmerged: (x, z, y) => y < room.lake.y }
const doors = roomProps.doors()
const roads = room.doc.roads.filter((r) => !r.id.startsWith('pad-'))
/** The nearest the segment a-b comes to (x, z). */
const segNear = (x, z, a, b) => {
  const dx = b.x - a.x, dz = b.z - a.z, len = dx * dx + dz * dz
  const t = len > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len)) : 0
  return Math.hypot(a.x + dx * t - x, a.z + dz * t - z)
}
/** The nearest a road's polyline comes to (x, z). */
const roadNear = (x, z) => {
  let best = Infinity
  for (const r of roads) {
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, , az] = r.pts[i - 1], [bx, , bz] = r.pts[i]
      const dx = bx - ax, dz = bz - az, len = dx * dx + dz * dz
      const t = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len)) : 0
      best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z))
    }
  }
  return best
}

// --- a stand-in asset: a slab on a skeleton of a spine and two legs, the shipped clips and numbers ---------
const { json } = readGlb(new URL(`../public/${CRITTER_GLB.leafkin}`, import.meta.url))
const biped = json.scenes[json.scene ?? 0].extras.biped
// Where the stand-in's idle-sit holds its body over its own floor, as a fraction of its height: the shipped leafkin's seated underside (villagers.js seatY) measures 0.189. FOOT_M is how far a sitter's feet may then hang off the ground or sink into it -- the last centimetres a seated foot IK would take (design/30-leafkin.md).
const SEAT = 0.19
const FOOT_M = 0.06
// arm-clips.js leafkinClips, for a body without its arms.
const GIFT_CLIPS = [['take', ARM_CLIPS.take.s], ['munch', ARM_CLIPS.munch.s], ['boast', 1.6], ['offer', 3.2]]
function makeAsset() {
  const root = new THREE.Bone()
  root.name = 'tripoRoot'
  const spine = new THREE.Bone()
  spine.name = 'Spine'
  spine.position.set(0, 0.5, 0)
  root.add(spine)
  const bones = [root, spine]
  const legs = []
  for (const [side, sz] of [['L', 1], ['R', -1]]) {
    const hip = new THREE.Bone()
    hip.name = `Hip${side}`
    hip.position.set(0, biped.height * 0.55, sz * biped.width * 0.3)
    const knee = new THREE.Bone()
    knee.name = `Knee${side}`
    knee.position.set(biped.height * 0.1, -biped.height * 0.27, 0)
    const foot = new THREE.Bone()
    foot.name = `Foot${side}`
    foot.position.set(-biped.height * 0.1, -biped.height * 0.26, 0)
    root.add(hip)
    hip.add(knee)
    knee.add(foot)
    bones.push(hip, knee, foot)
    legs.push({ id: side, chain: [hip.name, knee.name, foot.name] })
  }
  // The left forearm, held out, and the head: what a handed thing is posed on.
  const left = biped.arms.find((a) => a.side === 1)
  for (const [name, x, y, z] of [[left.elbow, 0.1, 0.05, -0.2], [left.chain.at(-1), 0.3, 0.1, -0.2], [biped.head.at(-1), 0, 0.25, 0]]) {
    const b = new THREE.Bone()
    b.name = THREE.PropertyBinding.sanitizeNodeName(name)
    b.position.set(x, y, z)
    spine.add(b)
    bones.push(b)
  }
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()))
  const tiers = Array.from({ length: LOD_TIERS }, (_, k) => {
    const g = new THREE.BoxGeometry(biped.span, biped.height, biped.width, LOD_TIERS - k, 1, 1).translate(0, biped.height / 2, 0)
    const n = g.getAttribute('position').count
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4))
    return g
  })
  const clips = json.animations.map((a) => {
    const dur = Math.max(...a.samplers.map((s) => json.accessors[s.input].max[0]))
    const tracks = [new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, dur], [0, 0, 0, 1, 0, 0, 0, 1])]
    // The hold lifts the whole slab a seat's height, so what the sitter is set down by is a real measurement off a real pose.
    const lift = SEAT * biped.height
    if (a.name === 'idle-sit') tracks.push(new THREE.VectorKeyframeTrack('tripoRoot.position', [0, dur], [0, lift, 0, 0, lift, 0]))
    return new THREE.AnimationClip(a.name, dur, tracks)
  })
  for (const [name, s] of GIFT_CLIPS) clips.push(new THREE.AnimationClip(name, s, [new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, s], [0, 0, 0, 1, 0, 0, 0, 1])]))
  return { root, skeleton, tiers, clips, map: null, extras: biped, ...biped, legs }
}

const make = (hands = null) => new Villagers(new THREE.Scene(), water, { walk, roads: room.doc.roads, doors, lake: room.lake, seats, seed: spec.seed, asset: makeAsset(), exit: room.exit, hands, mushrooms: hands && { record: () => ({ kind: 'mushroom' }) } })
/** A stand-in for hands.js: carriers that log what each is asked, and a ground of loose things. */
function fakeHands() {
  const h = { loose: [], tag: null, carriers: 0, lifted: [], log: [] }
  h.carry = (owner) => {
    h.carriers++
    let n = 0
    const say = (what) => () => { h.log.push([what, owner]) }
    return { count: () => n, add: () => { n++ }, clear: () => { n = 0 }, place: say('place'), grip: say('grip'), scatter: say('scatter'), release: () => { h.carriers--; h.log.push(['release', owner]) } }
  }
  h.lift = (item) => { h.loose.splice(h.loose.indexOf(item), 1); h.lifted.push(item) }
  // Her hands: the mushrooms she holds, as hands.js lures has them, and those a villager took.
  h.held = []
  h.eaten = []
  h.eatLure = (lure) => { const i = h.held.indexOf(lure); if (i < 0) return false; h.held.splice(i, 1); h.eaten.push(lure); return true }
  // Things handed over (hands.js entrust, letFall, lift, netLift), `tag` this client's name in the room or null alone.
  h.n = 0
  h.falls = []
  h.gone = []
  h.entrust = (slot, x, y, z, q, id = h.tag === null ? null : `${h.tag}-${(h.n++).toString(36)}`) => {
    const item = { rec: { kind: slot.kind, size: 0.1, scale: [1, 1, 1] }, off: new THREE.Vector3(), r: 0.05, q: new THREE.Quaternion().copy(q), x, y, z, state: 'grip', netId: id }
    h.loose.push(item)
    if (id !== null) h.sent?.({ type: 'loose', id, kind: slot.kind, x, y, z })
    return item
  }
  h.letFall = (item, mine, vx = 0, vy = 0, vz = 0) => { item.state = 'fall'; h.falls.push({ item, mine, v: [vx, vy, vz] }) }
  h.netLift = (id) => { const i = h.loose.findIndex((o) => o.netId === id); if (i >= 0) h.gone.push(h.loose.splice(i, 1)[0]) }
  h.take = (lure) => { const i = h.held.indexOf(lure); if (i < 0) return null; h.held.splice(i, 1); return { slot: { kind: lure.kind }, x: lure.x, y: lure.y, z: lure.z, q: new THREE.Quaternion() } }
  return h
}
const T0 = 1000
const FAR = { x: 400, y: 100, z: 400 }
// The longest a walker may go without headway: a brush past someone, not a queue behind them.
const JAM_S = 1
const head = (feet) => ({ x: feet.x, y: feet.y + 1.6, z: feet.z })
/** Frames at `hz` from `t` for `seconds`, her feet at `feet`; `each(t)` after every frame, and the voices are dropped on the floor when there is none to hear them. Returns the time reached. */
function run(v, t, seconds, feet, each = null, hz = 60, lures = undefined, trusts = undefined) {
  const frames = Math.round(seconds * hz)
  for (let i = 0; i < frames; i++) {
    t += 1 / hz
    v.update(feet, head(feet), t, 1 / hz, undefined, lures, trusts)
    if (each) each(t); else v.voices([])
  }
  return t
}
const feetAt = (c) => ({ x: c.x, y: c.y, z: c.z })

// --- the graph ---------------------------------------------------------------------
console.log('\nthe graph')
{
  const g = roadGraph(room.doc.roads, doors)
  const ids = new Set(g.nodes.map((n) => n.road))
  check(roads.every((r) => ids.has(r.id)) && !g.nodes.some((n) => n.road.startsWith('pad-')), 'every road but the pads is in the graph', `${g.nodes.length} nodes over ${[...ids].join(' ')}`)
  check(g.doorNodes.length === doors.length && g.doorNodes.every((k, i) => g.nodes[k].x === doors[i].x && g.nodes[k].z === doors[i].z && g.adj[k].length >= 1), 'every door is a node on the graph')
  const { dist } = dijkstra(g, g.doorNodes[0])
  check(dist.every((d) => Number.isFinite(d)), 'the graph is one piece: every node is reached from the first door', `farthest ${Math.max(...dist).toFixed(0)} m by road`)
  let off = 0, wet = 0
  for (const n of g.nodes) {
    if (n.road !== 'door' && roadNear(n.x, n.z) > 0.6) off++
    if (field.heightAt(n.x, n.z) < room.lake.y) wet++
  }
  check(off === 0 && wet === 0, 'every node is on a road\'s centreline and on dry ground', `${off} off, ${wet} wet`)
  const v = make()
  check(v.all.length === doors.length + EXTRA && v.all.every((c) => c.hidden && c.state === 'inside'), `one villager a house and ${EXTRA} more, all indoors until stepped`, `${v.all.length}`)
  check(v.spots.every((s) => roadNear(s.x, s.z) <= GAZE_OFF_M + 0.3 && field.heightAt(s.x, s.z) >= room.lake.y), 'every gazing spot is a step off the loop on dry ground')
  check(v.spots.every((s) => !seats.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < t.r + SIT.round)), 'no gazing spot stands on a stool')
  check(v.seats.length === seats.length && v.seats.length >= HEARTH.stools.count[0] + room.stools.length && v.seats.every((s) => s.by === null && s.node >= 0 && Math.hypot(v.graph.nodes[s.node].x - s.x, v.graph.nodes[s.node].z - s.z) < 4), 'every seat is on the list, free, and reached from a node within four metres', `${v.seats.length} seats`)
  const ok = () => { try { return new Villagers(new THREE.Scene(), water, { walk, roads: room.doc.roads, doors, lake: room.lake, seats: [{ x: 0, z: 0 }], seed: 1, asset: makeAsset() }) } catch (e) { return e.message } }
  check(typeof ok() === 'string', 'a seat without its top, disc or look is refused')
  check(v.bodies([]).length === 0 && v.voices([]).length === 0, 'nothing is drawn or heard before the first frame')
}

// --- a day with her far off ------------------------------------------------------------
console.log('\na day with her far off')
{
  const v = make()
  const seen = new Set()
  let overlaps = 0, closest = Infinity, blocked = 0
  let strayed = 0, worst = 0, unseat = 0, vaulted = 0, badClip = 0, gazeOff = 0, hiddenVoice = 0, entries = 0, exits = 0, stoop = 0, doorCalls = 0, doorOff = 0, meetings = 0, apart = 0, gestures = 0
  let sitFrames = 0, sitOff = 0, sitFar = 0, sitOn = 0, sitLow = 0, sitPerch = 0, sitClip = 0, sitAway = 0, doubled = 0, unheld = 0, phases = new Set(), satOn = new Set(), sitters = new Set()
  const was = v.all.map(() => null)
  const voices = []
  // The chapter's replay on the first frame may leave some already out of doors, their exit unseen.
  let out0 = -1
  const talkers = new Map()
  run(v, T0, 600, FAR, () => {
    const said = v.voices([])
    for (const s of said) {
      // A door is heard from the sill of the one going in or out of it, by its own rule.
      if (s.sound === 'door') {
        doorCalls++
        if (s.rule !== 'door' || !v.all.some((c) => Math.hypot(v.graph.nodes[c.home].sill.x - s.x, v.graph.nodes[c.home].sill.z - s.z) < 0.05)) doorOff++
        continue
      }
      voices.push(s.sound)
      // The nearest villager to the sound: a talk beside a door stands as near one indoors as the talker.
      const who = v.all.reduce((best, c) => (Math.hypot(c.x - s.x, c.z - s.z) < Math.hypot(best.x - s.x, best.z - s.z) ? c : best))
      if (Math.hypot(who.x - s.x, who.z - s.z) >= 0.5 || who.hidden) hiddenVoice++
    }
    // A talker's turns go to conversations.js to voice.
    for (const t of v.chatter([])) talkers.set(t.id, (talkers.get(t.id) ?? 0) + 1)
    v.all.forEach((c, i) => {
      seen.add(c.state)
      const prev = was[i]
      const home = v.graph.nodes[c.home]
      if (prev !== null && prev !== c.hidden) {
        if (Math.hypot(c.x - home.sill.x, c.z - home.sill.z) > 0.5) strayed++
        if (c.hidden) entries++; else exits++
        // Through the door, it stands on the landing: at least half the steps' rise above the road at the door.
        const road = walk.heightAt(home.x, home.z, -Infinity)
        if (c.y - road < (walk.heightAt(home.sill.x, home.sill.z, road) - road) / 2) stoop++
      }
      if (prev === null && !c.hidden) out0++
      was[i] = c.hidden
      if (c.hidden) return
      const near = roadNear(c.x, c.z)
      const atSpot = v.spots.some((s) => Math.hypot(s.x - c.x, s.z - c.z) <= GAZE_OFF_M + 0.4)
      // On its way round to a stool and back it is as far off the road as the stool is from its node, and SIT.round wide of that.
      const seatOff = (s) => Math.hypot(s.x - v.graph.nodes[s.node].x, s.z - v.graph.nodes[s.node].z) + s.r + SIT.round + 0.5
      const atSeat = v.seats.reduce((best, s) => (Math.hypot(s.x - c.x, s.z - c.z) <= seatOff(s) ? Math.max(best, seatOff(s)) : best), 0)
      // Up the steps of its own door, it is on the way from the door's node to its sill.
      const onSteps = segNear(c.x, c.z, home, home.sill) <= 0.4
      const allowed = onSteps ? Infinity : Math.max(atSpot ? GAZE_OFF_M + 0.4 : 0, atSeat, 0.8)
      if (near > allowed) { strayed++; worst = Math.max(worst, near) }
      for (const o of v.all) {
        if (o.id <= c.id || o.hidden) continue
        const d = Math.hypot(o.x - c.x, o.z - c.z)
        closest = Math.min(closest, d)
        if (d < SPACE_M * (c.size + o.size) / 2 - 1e-6) overlaps++
      }
      // Held up: no headway with someone within a metre (alone, it is only turning).
      if (c.state === 'walk' && v.all.some((o) => o !== c && !o.hidden && Math.hypot(o.x - c.x, o.z - c.z) < 1)) blocked = Math.max(blocked, c.stall)
      if (v.seat(c.x, c.z) === null) unseat++
      if (c.y - field.heightAt(c.x, c.z) > PERCH_M) vaulted++
      if (c.state === 'walk' && (c.clip !== (c.runner || v.homing || c.trip !== '' || c.then === 'take' ? 'run' : 'walk') || Math.abs(c.speed - v.asset.gait[c.clip] * c.k * c.pace) > 1e-9)) badClip++
      if ((c.state === 'stand' || c.state === 'gaze') && (c.clip !== 'idle' || c.speed !== 0)) badClip++
      if (c.state === 'talk' && (!CLIPS.includes(c.clip) || c.speed !== 0)) badClip++
      if (c.state === 'talk' && c.clip !== 'idle') gestures++
      // A second into the gaze, past the longest turn at TURN_RATE.
      if (c.state === 'gaze' && c.hold < GAZE_S[0] - 1 && Math.abs(swing(c.heading, Math.atan2(-(room.lake.z - c.z), room.lake.x - c.x))) > 0.05) gazeOff++
      if (c.state === 'sit') {
        sitFrames++
        sitters.add(c.id)
        phases.add(c.phase)
        const s = c.seat
        if (s === null || s.by !== c) { unheld++; return }
        satOn.add(seats.indexOf(seats.find((t) => t.x === s.x && t.z === s.z)))
        // Its feet a `SIT.back` of the wheelbase short of the stool's centre toward its look, outside the disc, on the ground and never lifted onto the stool.
        const d = Math.hypot(c.x - s.x, c.z - s.z)
        if (d <= s.r) sitOn++
        if (d > Math.max(SIT.back * v.asset.wheelbase * c.k, s.r + SIT.clear) + 0.4) sitFar++
        // Set down by its seated underside (seatY): on the stool's top through the hold, eased onto it over the cuts and never past either end of that ease.
        const ground = field.heightAt(c.x, c.z), onStool = s.top - v.sitY * c.k
        if (c.phase === 'hold' && Math.abs(c.y - onStool) > 1e-9) sitPerch++
        if (c.phase === 'turn' && Math.abs(c.y - ground) > 1e-9) sitPerch++
        if (c.y < Math.min(ground, onStool) - 1e-6 || c.y > Math.max(ground, onStool) + 1e-6) sitPerch++
        if (c.phase === 'hold') sitLow = Math.max(sitLow, Math.abs(onStool - ground))
        if (c.phase !== 'turn' && Math.abs(swing(c.heading, Math.atan2(-(s.lookZ - c.z), s.lookX - c.x))) > 0.05) sitAway++
        const want = { turn: 'idle', down: 'sit', hold: 'idle-sit', up: 'sit' }[c.phase]
        if (c.clip !== want || c.speed !== 0 || (c.phase === 'up' ? c.from !== SIT_CUT[1] : c.from !== -1)) sitClip++
        if (c.phase === 'down' && Math.abs(c.dur * c.pace - SIT_CUT[0]) > 1e-9) sitClip++
        if (c.phase === 'up' && Math.abs(c.dur * c.pace - (v.durations.sit - SIT_CUT[1])) > 1e-9) sitClip++
        if (c.phase === 'hold' && c.hold > SIT_S[1]) sitClip++
        for (const o of v.all) if (o !== c && o.seat === s) doubled++
      } else if (c.seat !== null && c.state !== 'walk') sitOff++
      if (c.state === 'talk') {
        meetings++
        const d = Math.hypot(c.x - c.partner.x, c.z - c.partner.z)
        if (d > TALK_M + 0.1 || c.partner.partner !== c) apart++
      }
    })
  })
  check(['inside', 'walk', 'stand', 'gaze', 'sit', 'talk'].every((s) => seen.has(s)) && !seen.has('flee'), 'they go in and out, walk, stand, gaze, sit and talk, and nothing frightens them', [...seen].join(' '))
  check(overlaps === 0, `nobody walks through or stands inside anybody: every two keep ${SPACE_M} m between their centres`, `${overlaps} frames overlapped, closest ${closest.toFixed(2)} m`)
  check(blocked < JAM_S, `nobody is held up behind anybody: no walker goes ${JAM_S} s without headway`, `${blocked.toFixed(2)} s at worst`)
  check(strayed === 0, 'nobody steps off the cobbles but for a gazing spot or a stool, and every door is crossed at its own house', `${strayed} strayed, worst ${worst.toFixed(2)} m`)
  check(sitFrames > 0 && sitters.size >= 2 && ['turn', 'down', 'hold', 'up'].every((p) => phases.has(p)), 'more than one sits, turning, sitting down, holding and rising', `${sitters.size} sitters over ${sitFrames} frames, phases ${[...phases].join(' ')}`)
  check(satOn.size >= 2, 'more than one stool is sat on', `${satOn.size} of ${seats.length}`)
  check(unheld === 0 && doubled === 0 && sitOff === 0, 'a sitter holds its stool, nobody else does, and a seat is claimed only by a walker on its way or a sitter', `${unheld} unheld, ${doubled} doubled, ${sitOff} held idle`)
  check(sitOn === 0 && sitFar === 0, 'a sitter\'s feet stand just off its stool, never on it', `${sitOn} on, ${sitFar} far`)
  check(sitPerch === 0, 'a sitter is set down by its seated underside: on the stool\'s top through the hold, on the ground as it turns, and eased between over the cuts', `${sitPerch}`)
  check(sitLow <= FOOT_M, 'a stool is cut close enough to a leafkin\'s seat that a sitter\'s feet keep the ground', `${sitLow.toFixed(3)} m at worst`)
  check(sitAway === 0, 'a sitter faces the fire or the lake once turned', `${sitAway}`)
  check(sitClip === 0, 'a sitter idles while it turns, sits on the sit clip\'s first cut, holds on idle-sit and rises on the clip from its second cut, still', `${sitClip}`)
  check(v.seats.every((s) => s.by === null || (!s.by.hidden && (s.by.state === 'sit' || s.by.state === 'walk'))), 'at the day\'s end every seat is free or held by one on it or on its way')
  check(unseat === 0, 'every step is on dry ground')
  check(vaulted === 0, `nobody stands over ${PERCH_M} m above the ground: under a house's awning, not on it`, `${vaulted} ticks up`)
  check(entries >= 2 && exits + out0 + 1 >= v.all.length, 'houses are entered and left', `${entries} entries, ${exits} exits, ${out0 + 1} out at the first frame`)
  check(stoop === 0, 'each goes in and comes out at the top of its steps, not at their foot', `${stoop} at the foot`)
  check(badClip === 0, 'a walker walks at its pace, a runner, one homing or one foraging runs, a stander idles, a talker gestures or idles, none of them moving')
  const paces = new Set(v.all.map((c) => c.pace)), runners = v.all.filter((c) => c.runner).length
  check(paces.size === v.all.length && v.all.every((c) => c.pace >= PACE[0] && c.pace <= PACE[1]) && runners >= 1 && runners < v.all.length, 'every villager has its own pace and some, not all, run their errands', `paces ${[...paces].map((p) => p.toFixed(2)).join(' ')}, ${runners} runners`)
  check(gazeOff === 0, 'a gazer faces the lake')
  check(meetings > 0 && apart === 0, 'a talk is two, within reach of each other, each the other\'s partner', `${meetings} talk frames`)
  check(talkers.size >= 2 && [...talkers.values()].every((n) => n >= 2), 'both of a pair take turns to chatter, more than once', `${[...talkers.values()].join('/')} turns by ${talkers.size} talkers`)
  check(gestures > 0 && voices.every((s) => SOUNDS[s] !== undefined) && !voices.includes('leafkinWhimper') && !voices.includes('panting'), 'every call is a sound the ear has, and no whimper', `${voices.length} calls`)
  check(hiddenVoice === 0, 'nothing is heard from indoors')
  check(doorCalls === entries + exits && doorOff === 0, 'a door is heard once as each goes in or comes out, from its sill, on the door rule', `${doorCalls} doors for ${entries + exits} crossings, ${doorOff} elsewhere`)
  check(v.stats.talks > 0 && v.stats.startles === 0, 'the stats agree', JSON.stringify(v.stats))
}

console.log('\nthe night')
{
  // A day's chapter with the clock held at hour `h`, sampled every 2 s: those indoors, and those out sitting or gazing within reach of the fire.
  const reach = Math.max(...hearth.stools.map((s) => Math.hypot(s.x, s.z))) + 1.5
  const atHour = (h) => {
    const v = new Villagers(new THREE.Scene(), water, { walk, roads: room.doc.roads, doors, lake: room.lake, seats, seed: spec.seed, asset: makeAsset(), exit: room.exit, fire: hearthAt, hourAt: () => h })
    let inside = 0, fire = 0, about = 0, n = 0
    run(v, T0, 400, FAR, () => {
      if (++n % 120) { v.voices([]); return }
      v.voices([])
      for (const c of v.all) {
        if (c.hidden) inside++
        else if ((c.state === 'sit' || c.state === 'gaze') && Math.hypot(c.x - hearthAt.x, c.z - hearthAt.z) < reach) fire++
        else about++
      }
    })
    return { inside, fire, about }
  }
  const noon = atHour(12), dusk = atHour(20), deep = atHour(1)
  check(dusk.fire > noon.fire * 1.5, 'come nightfall more of the village gathers at the fire than at noon', `fire ${dusk.fire} at 20:00, ${noon.fire} at noon`)
  check(deep.inside > noon.inside * 1.5, 'deep in the night more of the village is indoors than at noon', `inside ${deep.inside} at 01:00, ${noon.inside} at noon`)
  check(deep.about + deep.fire > 0 && dusk.inside > 0, 'and neither is a curfew: someone is still out at 01:00, someone indoors at 20:00', `out ${deep.about + deep.fire} at 01:00, inside ${dusk.inside} at 20:00`)
  const beds = (h) => { const rand = mulberry32(7); let n = 0; for (let i = 0; i < 20000; i++) if (pickIndoors(rand, PICK, h) === 'bed') n++; return n / 20000 }
  const day = beds(12), night = beds(1), dawn = beds(6)
  const odds = (p) => p / (1 - p)
  check(Math.abs(day - 0.12) < 0.01 && Math.abs(odds(night) / odds(day) - 2) < 0.25 && Math.abs(dawn - day) < 0.01, 'indoors, a bed is picked twice as readily between 22:00 and 04:00 as by day, and the day\'s picks are as they were', `bed ${(day * 100).toFixed(1)}% at noon, ${(night * 100).toFixed(1)}% at 01:00, ${(dawn * 100).toFixed(1)}% at 06:00`)
}

// --- in each other's way -------------------------------------------------------------------
console.log('\nin each other\'s way')
{
  /** A village with everyone kept indoors but `walkers` (each `[from, to]` nodes) and `standers` (each `[x, z]`), run `limit` s: when each walker first stands at its end, and the longest any went without headway before it. */
  const stage = (walkers, standers, limit) => {
    const v = make()
    v.update(FAR, head(FAR), T0, 1 / 60)
    for (const c of v.all) c.hold = 1e9
    const out = (c, x, z) => { c.hidden = false; c.x = c.px = x; c.z = c.pz = z; c.y = c.py = walk.heightAt(x, z); c.talked = 1e9 }
    const ws = walkers.map(([a, b], i) => { const c = v.all[i], n = v.graph.nodes[a]; out(c, n.x, n.z); c.at = a; v._go(c, b, 'stand'); return c })
    standers.forEach(([x, z], i) => { const c = v.all[walkers.length + i]; out(c, x, z); c.state = 'stand' })
    let worst = 0, overlap = 0
    const at = ws.map(() => null)
    run(v, T0, limit, FAR, (t) => {
      ws.forEach((c, k) => { if (at[k] === null && c.state === 'stand') at[k] = t - T0; if (at[k] === null) worst = Math.max(worst, c.stall) })
      for (const c of v.all) for (const o of v.all) if (o.id > c.id && !c.hidden && !o.hidden && Math.hypot(o.x - c.x, o.z - c.z) < v._space(c, o) - 1e-6) overlap++
    })
    return { arrived: at.every((a) => a !== null), worst, overlap, at }
  }
  // Eight nodes of one road, consecutive and linked: a straight stretch 12 m long.
  const g = roadGraph(room.doc.roads, doors)
  const i = g.nodes.findIndex((n, k) => Array.from({ length: 8 }, (_, j) => g.nodes[k + j + 1]?.road === n.road && g.adj[k + j].includes(k + j + 1)).every(Boolean))
  const [ax, az, bx, bz] = [g.nodes[i + 3].x, g.nodes[i + 3].z, g.nodes[i + 5].x, g.nodes[i + 5].z]
  const L = Math.hypot(bx - ax, bz - az), px = -(bz - az) / L, pz = (bx - ax) / L, m = g.nodes[i + 4]
  const head0 = stage([[i, i + 8], [i + 8, i]], [], 30)
  check(head0.arrived && head0.worst < JAM_S && head0.overlap === 0, `two meeting head on along a road slip past each other, never stalled ${JAM_S} s`, `${head0.worst.toFixed(2)} s at worst, ${head0.overlap} overlaps, there at ${head0.at.map((a) => a?.toFixed(1)).join('/')} s`)
  const pair = stage([[i, i + 8]], [[m.x + px * 0.45, m.z + pz * 0.45], [m.x - px * 0.45, m.z - pz * 0.45]], 30)
  check(pair.arrived && pair.worst < JAM_S && pair.overlap === 0, `a walker slips between two standing across the road`, `${pair.worst.toFixed(2)} s at worst, ${pair.overlap} overlaps, there at ${pair.at.map((a) => a?.toFixed(1)).join('/')} s`)
}

// --- through the door ----------------------------------------------------------------
console.log('\nthrough the door')
{
  // One villager sent home from 2 m out past its door node, so her puppet has faded in before she reaches the sill, with her 6 m off, the rest kept indoors.
  const v = make()
  v.update(FAR, head(FAR), T0, 1 / 60)
  for (const c of v.all) c.hold = 1e9
  const c = v.all[0], door = v.graph.nodes[c.home]
  const ox = door.x - door.sill.x, oz = door.z - door.sill.z, ol = Math.hypot(ox, oz)
  c.hidden = false; c.x = c.px = door.x + (ox / ol) * 2; c.z = c.pz = door.z + (oz / ol) * 2; c.talked = 1e9; c.at = c.home
  v._go(c, c.home, 'enter')
  const feet = { x: door.x + 6, y: walk.heightAt(door.x + 6, door.z), z: door.z }
  let hidAt = null, goneAt = null, drawnAt = null
  run(v, T0, 10, feet, (t) => {
    if (hidAt === null && c.hidden) { hidAt = t; drawnAt = c.puppet?.meshes.some((m) => m.visible) ?? false }
    if (hidAt !== null && goneAt === null && !c.puppet) goneAt = t
  })
  const took = goneAt - hidAt
  check(hidAt !== null && drawnAt && goneAt !== null && took >= DOOR_FADE_S - 0.03 && took <= DOOR_FADE_S + 0.03, `through its door it dithers out over DOOR_FADE_S ${DOOR_FADE_S} s, not at once`, `${hidAt === null ? 'never in' : `drawn ${drawnAt}, gone ${took.toFixed(3)} s after`}`)
}

// --- the forage trip -----------------------------------------------------------------
console.log('\nthe forage trip')
{
  // The first chapter from T0 that rolls a forager, stepped from its start.
  let start = chapterOf(T0, make().key).start, v = null
  for (let k = 0; k < 20 && (v === null || v.forager < 0); k++, start += CHAPTER_S) {
    v = make()
    v.update(FAR, head(FAR), start + 0.01, 1 / 60)
  }
  check(v.forager >= 0, 'some chapter sends a villager out foraging', `villager ${v.forager}, chapter at ${start - CHAPTER_S} s`)
  start -= CHAPTER_S
  v = make()
  v.update(FAR, head(FAR), start + 0.01, 1 / 60)
  const others = v.all.length - 1
  const f = v.all[v.forager]
  let leftAt = null, backAt = null, bundle = null, mouthOff = Infinity, homingBundle = null, doorsAtMouth = 0, overheard = 0, called = 0
  const squeals = new Map(), took = new Set(), ate = new Set(), wrongGift = []
  let wasFeast = new Set()
  run(v, start + 0.01, CHAPTER_S - 1, FAR, () => {
    if (f.state === 'away' && leftAt === null) { leftAt = v.tick / 20; mouthOff = Math.hypot(f.x - v.mouth.x, f.z - v.mouth.z) }
    if (f.trip === 'back' && backAt === null) { backAt = v.tick / 20; bundle = f.bundle }
    if (v.homing && homingBundle === null) homingBundle = f.bundle
    for (const o of v.all) if (o.partner === f && o.then === 'take') called = Math.max(called, 1)
    for (const call of v.voices([])) {
      if (call.sound === 'door' && Math.hypot(call.x - v.mouth.x, call.z - v.mouth.z) < 3) doorsAtMouth++
      if (call.sound !== 'leafkinSqueal') continue
      // The nearest drawn body, which may have stepped on since it called.
      const o = v.all.filter((c) => !c.hidden).sort((a, b) => Math.hypot(a.x - call.x, a.z - call.z) - Math.hypot(b.x - call.x, b.z - call.z))[0]
      if (!o || Math.hypot(o.x - call.x, o.z - call.z) > 0.3) { overheard++; continue }
      squeals.set(o.id, (squeals.get(o.id) ?? 0) + 1)
    }
    for (const o of v.all) {
      if (o.feast && !wasFeast.has(o.id)) { took.add(o.id); if (o === f || o.state !== 'talk' || o.partner !== f) wrongGift.push(o.id) }
      if (o.feast && o.state === 'inside') ate.add(o.id)
    }
    wasFeast = new Set(v.all.filter((o) => o.feast).map((o) => o.id))
  })
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  check(leftAt !== null && leftAt - start < CHAPTER_S / 3, 'the forager goes out early in its chapter', `gone at ${leftAt === null ? '-' : (leftAt - start).toFixed(0)} s`)
  check(mouthOff <= NODE_M + 0.1 && dist(v.mouth, room.exit) <= MOUTH_M + 1e-6 && doorsAtMouth === 0, 'it is gone at the exit mouth, and no door is heard there', `${mouthOff.toFixed(2)} m off the mouth, ${doorsAtMouth} doors`)
  check(backAt !== null && backAt - leftAt >= AWAY_S[0] - 0.1 && backAt - leftAt <= AWAY_S[1] + 0.1, 'and back AWAY_S later, about five minutes', `back after ${backAt === null ? '-' : (backAt - leftAt).toFixed(0)} s`)
  check(bundle === Math.min(CARRY_MAX, others), 'with a mushroom for each of the others, as many as its arms hold', `${bundle}`)
  check(v.gifts === took.size && took.size >= 1 && wrongGift.length === 0 && !took.has(f.id), 'every mushroom given is taken by another, in a talk with the giver', `${v.gifts} given to ${[...took].join(' ')}, ${wrongGift.length} wrong`)
  check(homingBundle === 0, 'the bundle is all given out before they make for home', `${homingBundle} left at homing, ${called ? 'some' : 'none'} called`)
  check([...took].every((id) => ate.has(id)), 'each who took one goes home with it to eat', `${ate.size} of ${took.size} home`)
  check([...took].every((id) => (squeals.get(id) ?? 0) >= 2) && overheard === 0, 'each who took one squealed at the sight of it and again at the gift, from where it stood', `${[...squeals].map(([id, n]) => `${id}:${n}`).join(' ')}, ${overheard} from nobody`)
  check(v.stats.states.away === 0 && v.stats.states.give === 0 && v.all.every((c) => c.partner === null || c.state === 'talk' || c.then === 'take'), 'the day ends with nobody away or waiting, and nobody bound to a giver', JSON.stringify(v.stats.states))

  // A client booted mid-trip lands where one stepped through it is.
  const mid = backAt + 20
  const a = make(), b = make()
  run(a, start + 0.01, mid - start, FAR)
  b.update(FAR, head(FAR), mid, 1 / 60)
  run(b, mid, 0, FAR)
  check(a.tick === b.tick && a.all.every((c, i) => c.x === b.all[i].x && c.z === b.all[i].z && c.bundle === b.all[i].bundle && c.state === b.all[i].state), 'a boot mid-trip lands where the room is', `${a.all[f.id].state} with ${a.all[f.id].bundle}`)
}

// --- determinism and the boot --------------------------------------------------------
console.log('\ndeterminism and the boot')
{
  const a = make(), b = make()
  run(a, T0, 200, FAR, null, 60)
  run(b, T0, 200, FAR, null, 45)
  const same = a.all.every((c, i) => c.x === b.all[i].x && c.z === b.all[i].z && c.heading === b.all[i].heading && c.state === b.all[i].state && c.hidden === b.all[i].hidden)
  check(same, 'two instances stepped on different frame times agree to the bit')
  const late = make()
  late.update(FAR, head(FAR), T0 + 500, 1 / 60)
  check(late.all.some((c) => !c.hidden) && late.voices([]).length === 0, 'a boot mid-chapter finds villagers about, and hears nothing of the replay', JSON.stringify(late.stats.states))
  const settled = make()
  settled.settle(T0 + 500)
  check(settled.all.every((c, i) => c.state === late.all[i].state && c.x === late.all[i].x && c.z === late.all[i].z) && settled.voices([]).length === 0, 'settle, as a saved house opens, finds the village where a boot far off does, and silent', JSON.stringify(settled.stats.states))
  const chapter = make()
  const t = run(chapter, T0, CHAPTER_S + 30, FAR)
  check(chapter.tick / 20 > t - 0.1, 'a chapter turn is stepped through', JSON.stringify(chapter.stats.states))
  check(chapter.stats.popped <= 1, `the turn finds them indoors: HOMING_S before it they make for their doors`, `${chapter.stats.popped} still out`)
}

// --- her feet ------------------------------------------------------------------------
console.log('\nher feet')
{
  const v = make()
  let t = run(v, T0, 120, FAR)
  let fleers = 0, whimpers = 0, pants = 0, wrongVoice = 0, hidden = 0, hideOff = 0, out = 0, outFleeing = 0
  // Where each villager stood at the end of the last frame: a call is placed where its caller was when it made it, and a runner has moved on by the time the ear drains it.
  const was = new Map()
  const mark = () => { for (const o of v.all) was.set(o, { x: o.x, z: o.z }) }
  /** The sounds `c` made this frame: those nearest it now or a frame ago, since the others go on talking and a fleer runs within centimetres of them. */
  const saidBy = (c) => v.voices([]).filter((s) => {
    const by = (o) => { const w = was.get(o) ?? o; return Math.min(Math.hypot(s.x - o.x, s.z - o.z), Math.hypot(s.x - w.x, s.z - w.z)) }
    return by(c) < 0.5 && v.all.every((o) => o === c || o.hidden || by(o) >= by(c))
  }).map((s) => s.sound)
  for (const c of v.all) {
    if (c.hidden || c.state !== 'walk') continue
    const feet = feetAt(c)
    feet.x += 1
    t = run(v, t, 0.5, feet)
    if (c.state !== 'flee') { check(false, `a villager within ${STARTLE_M} m of her feet runs`, `${c.key} ${c.state}`); continue }
    fleers++
    let ran = 0, hidFor = null
    const running = []
    mark()
    t = run(v, t, 60, feet, () => {
      if (c.state === 'flee' && c.clip === 'run' && c.speed > 0) ran++
      if (hidFor === null && c.state === 'inside') hidFor = c.hold
      for (const s of saidBy(c)) {
        if (s === 'leafkinWhimper') whimpers++; else if (s === 'panting') pants++; else if (s !== 'door') wrongVoice++
        if (c.state === 'flee') running.push(s)
      }
      mark()
    })
    // On the run the whimper and the panting take turns.
    if (running.some((s, i) => i > 0 && s === running[i - 1])) wrongVoice++
    if (ran === 0) check(false, 'a fleer runs', `${c.key} ${c.state} ${c.clip}`)
    if (hidFor !== null) { hidden++; if (hidFor < HIDE_S[0] - 60 || hidFor > HIDE_S[1]) hideOff++ }
    // Out again, calm, though she still stands where it fled her.
    t = run(v, t, HIDE_S[1], feet, () => { if (!c.hidden && out === hidden - 1 && hidFor !== null) { out++; if (c.state === 'flee') outFleeing++ } v.voices([]) })
    if (fleers >= 3) break
  }
  check(fleers >= 3, 'everyone she comes upon runs, nobody stands whimpering', `${fleers}`)
  check(hidden === fleers && hideOff === 0, 'a fleer runs into its own house and hides there HIDE_S, two to five minutes', `${hidden} of ${fleers} in, ${hideOff} off the range`)
  check(out === hidden && outFleeing === 0, 'and comes out again calm', `${out} out, ${outFleeing} still fleeing`)
  check(whimpers > 0 && pants > 0 && wrongVoice === 0, 'a fleer whimpers and pants by turns, and nothing else is heard', `${whimpers} whimpers, ${pants} pants, ${wrongVoice} wrong`)
  // Passers-by within her reach are startled too, so the count is at least the ones she was put beside.
  check(v.stats.startles >= fleers, 'the stats count the startles', JSON.stringify(v.stats))
  check(WHIMPER_S[0] > 0 && TALK_S[0] < TALK_S[1] && INSIDE_S[0] < INSIDE_S[1], 'the tunables are ranges')
}

// --- small, she is peered at ---------------------------------------------------------
console.log('\nthe peer')
{
  const v = make()
  let t = run(v, T0, 120, FAR)
  v.sized(PEER.size)
  const c = v.all.find((o) => !o.hidden && o.state === 'walk')
  const feet = { ...feetAt(c), x: c.x + 1 }
  const states = [], clips = new Set()
  let moved = 0, x0 = null, z0 = null, fled = 0
  t = run(v, t, PEER.s[0], feet, () => {
    if (states.at(-1) !== c.state) states.push(c.state)
    if (c.state === 'peer') { clips.add(c.clip); x0 ??= c.x; z0 ??= c.z; moved = Math.max(moved, Math.hypot(c.x - x0, c.z - z0)) }
    for (const o of v.all) if (o.state === 'flee' || o.state === 'startle') fled++
    v.voices([])
  })
  check(states.includes('peer') && fled === 0 && v.stats.startles === 0 && v.stats.peers >= 1, `she at ${PEER.size} of her size, her feet a stride off startle nobody: it stops to peer at her`, states.join(' > '))
  const toHer = Math.atan2(-(feet.z - c.z), feet.x - c.x)
  check(c.state === 'peer' && moved === 0 && Math.abs(swing(c.heading, toHer)) < 0.05, 'standing where it stopped, facing her', `${c.state}, ${moved.toFixed(2)} m moved, ${swing(c.heading, toHer).toFixed(2)} rad off`)
  check(PEER.clips.some((g) => clips.has(g)) && [...clips].every((g) => g === 'idle' || PEER.clips.includes(g)), 'gesturing at her, nothing but the gestures and the idle', [...clips].join(' '))
  let after = null
  t = run(v, t, PEER.s[1], feet, () => { if (after === null && c.state !== 'peer') after = c.state; v.voices([]) })
  check(after !== null && after !== 'flee' && after !== 'startle' && v.stats.startles === 0, 'and then goes about its business, unfrightened', `${after}`)

  // Grown back past PEER.size while one peers, she startles it as ever.
  const g = make()
  t = run(g, T0, 120, FAR)
  g.sized(PEER.size)
  const gc = g.all.find((o) => !o.hidden && o.state === 'walk')
  const gfeet = { ...feetAt(gc), x: gc.x + 1 }
  t = run(g, t, 0.5, gfeet)
  const was = gc.state
  g.sized(PEER.size * 2)
  t = run(g, t, 0.5, gfeet)
  check(was === 'peer' && gc.state === 'flee' && g.stats.startles >= 1, `peering, and she grows to ${PEER.size * 2}: it runs`, `${was} then ${gc.state}`)
}

// --- the hob-fed chide (run last: it needs standOff and outFor) --------------------------
function checkChide() {
  console.log('\nthe chide')
  const v = make(), w = make()
  let t = run(v, T0, 120, FAR)
  run(w, T0, 120, FAR)
  const c = outFor(v, 6, 12)
  const feet = standOff(v, c, 6, 12)
  v.chide(c.id)
  const states = [], sounds = [], clips = new Set(), scolds = [], events = []
  let fled = 0
  const watch = () => {
    if (states.at(-1) !== c.state) states.push(c.state)
    if (c.state === 'chide' && c.phase === 'wait') clips.add(c.clip)
    if (c.state === 'flee' || c.state === 'startle') fled++
    for (const s of v.voices([])) if (Math.hypot(s.x - c.x, s.z - c.z) < 0.5) sounds.push(s.sound)
    v.chides(scolds)
    for (const a of v.pending([])) events.push([...a.slice(0, 8), 'b', ...a.slice(9)])
  }
  t = run(v, t, 20, feet, watch)
  const gap = Math.hypot(c.x - feet.x, c.z - feet.z)
  check(states.includes('chide') && c.state === 'chide' && c.phase === 'wait' && gap < COURT_STOP_M + NODE_M && fled === 0, 'told she fed its hob to a frog, it comes to her, unfrightened by her feet', `${states.join(' > ')}, ${gap.toFixed(2)} m`)
  check(sounds[0] === 'leafkinScream', 'screaming first', sounds.slice(0, 3).join(' '))
  check(scolds.length >= 2 && scolds.every((s) => s.id === c.id) && (clips.has('threaten') || TALKS.some((g) => clips.has(g))), `scolding her every CHIDE_S with a threaten or a talk`, `${scolds.length} scolds, ${[...clips].join(' ')}`)
  const door = v.graph.nodes[c.home]
  const n = v.graph.nodes.find((o) => o.road !== 'door' && Math.hypot(o.x - c.x, o.z - c.z) > 5 && Math.hypot(o.x - c.x, o.z - c.z) < 10 && Math.hypot(o.x - door.x, o.z - door.z) < CHIDE_M - 5)
  const there = { x: n.x, y: walk.heightAt(n.x, n.z), z: n.z }
  t = run(v, t, 20, there, watch)
  check(c.state === 'chide' && Math.hypot(c.x - there.x, c.z - there.z) < COURT_STOP_M + NODE_M, 'she walks on within CHIDE_M of its door: it follows her', `${c.state}, ${Math.hypot(c.x - there.x, c.z - there.z).toFixed(2)} m`)
  for (const a of events) w.apply(a)
  const heard = []
  run(w, T0 + 120, t - T0 - 120, FAR, () => { w.voices([]); w.chides(heard) })
  check(w.all[c.id].state === 'chide' && heard.length === 0, 'a peer\'s client steps the chide, and voices no scold at her', `${w.all[c.id].state}, ${heard.length} scolds`)
  t = run(v, t, COURT_S + 2, FAR, watch)
  check(v.chider === null && c.state !== 'chide', `her feet CHIDE_M from its door, it lets her go`, `${c.state}`)
}

// --- a carrier startled --------------------------------------------------------------
console.log('\na carrier startled')
{
  const hands = fakeHands()
  const v = make(hands)
  let t = run(v, T0, 120, FAR)
  const c = v.all.find((o) => !o.hidden && o.state === 'walk')
  c.feast = true
  t = run(v, t, 0.2, { ...feetAt(c), x: c.x + 5 })
  const held = hands.log.some(([k, o]) => k === 'place' && o === c.key)
  const feet = { ...feetAt(c), x: c.x + 1 }
  const states = [], sounds = []
  t = run(v, t, 60, feet, () => {
    if (states.at(-1) !== c.state) states.push(c.state)
    for (const s of v.voices([])) if (Math.hypot(s.x - c.x, s.z - c.z) < 0.5) sounds.push(s.sound)
  })
  const recoil = states.indexOf('startle')
  check(held && recoil >= 0 && states[recoil + 1] === 'flee' && states.at(-1) === 'inside', 'one carrying a mushroom recoils where it stands, then runs home and hides', states.join(' > '))
  check(hands.log.some(([k, o]) => k === 'scatter' && o === c.key) && !c.feast && hands.carriers === 0, 'and drops what it carried', JSON.stringify(hands.log.filter(([k]) => k !== 'place')))
  check(sounds[0] === 'leafkinScream' && sounds.includes('leafkinWhimper'), 'it screams, then whimpers on the run', sounds.slice(0, 6).join(' '))
  check(STARTLE_S > 0 && c.hold >= HIDE_S[0] - 60, 'hidden for HIDE_S', `${c.hold.toFixed(0)} s left`)
}

// --- a mushroom found -----------------------------------------------------------------
console.log('\na mushroom found')
{
  const hands = fakeHands()
  const v = make(hands)
  let t = run(v, T0, 120, FAR)
  const c = v.all.find((o) => !o.hidden && o.state === 'walk')
  const n = v.graph.nodes[c.at]
  for (const dx of [0.5, 1]) hands.loose.push({ rec: { kind: 'mushroom' }, x: n.x + dx, y: walk.heightAt(n.x + dx, n.z) + 0.05, z: n.z, state: 'still', netId: null })
  let finder = null, seenM = null, picks = 0, squeals = 0, liftedAt = null, home = false
  t = run(v, t, 60, FAR, () => {
    if (finder === null) {
      finder = v.all.find((o) => o.then === 'pick') ?? null
      if (finder !== null) seenM = Math.hypot(finder.x - n.x, finder.z - n.z)
    }
    if (finder !== null) {
      if (finder.state === 'pick' && finder.clip === 'gather' && picks === 0) picks++
      if (liftedAt === null && hands.lifted.length > 0) liftedAt = finder.state
      if (finder.state === 'inside' && finder.feast) home = true
    }
    for (const s of v.voices([])) if (finder && s.sound === 'leafkinSqueal' && Math.hypot(s.x - finder.x, s.z - finder.z) < 0.5) squeals++
  })
  const finds = [...v.log.values()].flat().filter((e) => e.kind === 'find')
  const named = finds.flatMap((e) => e.ids)
  check(finder !== null && seenM < FIND_M + 1, 'a leafkin near a mushroom on the ground goes for it', `${finds.length} finds, seen from ${seenM?.toFixed(1)} m`)
  check(picks === 1 && liftedAt === 'pick' && home, 'it gathers it up, and runs home with it to eat', `lifted in ${liftedAt}, home ${home}`)
  check(squeals >= 2, 'squealing at the sight of it and as it takes it', `${squeals}`)
  check(new Set(named).size === named.length && hands.lifted.length === finds.length, 'each takes one, and goes after no other', `${finds.length} finds of ${named.join(' ')}, ${hands.lifted.length} lifted`)
}

// --- a frog after a hob ---------------------------------------------------------------
console.log('\na frog after a hob')
{
  const v = make(), w = make()
  let t = T0
  // A walker with a dry spot a metre off it that has water near: where a frog chasing a hob could be, and be thrown from.
  const spot = (o) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({ x: o.x + dx, y: o.y, z: o.z + dz })).find((p) => v.seat(p.x, p.z) !== null && v._shore(p.x, p.z) !== null)
  let c = null
  while (c === null && t < T0 + 600) {
    t = run(v, t, 1, FAR)
    c = v.all.find((o) => !o.hidden && o.state === 'walk' && spot(o)) ?? null
  }
  const frog = [3, -2, 7]
  const at = spot(c)
  const chase = [{ key: 'f', tx: frog[0], tz: frog[1], index: frog[2], x: at.x, y: at.y, z: at.z, hob: 0 }]
  let by = null, screams = 0, chatters = 0, done = false, bankWet = false
  const phases = [], claims = [], clips = new Set()
  const events = []
  for (let i = 0; i < 60 * 60 && !done; i++) {
    t += 1 / 60
    v.update(FAR, head(FAR), t, 1 / 60, by === null ? chase : [])
    for (const a of v.pending([])) events.push([...a.slice(0, 8), 'a', ...a.slice(9)])
    by ??= v.all.find((o) => o.frog !== null) ?? null
    for (const s of v.voices([])) {
      if (by === null || Math.hypot(s.x - by.x, s.z - by.z) > 0.5) continue
      if (s.sound === 'leafkinScream') screams++
      if (s.sound.startsWith('leafkinChatter')) chatters++
    }
    if (by === null) continue
    const ph = by.frog === null ? 'done' : by.phase
    if (phases.at(-1) !== ph) phases.push(ph)
    if (by.frog !== null) clips.add(`${by.phase}:${by.clip}`)
    const cl = v.claims.get(frogKey(...frog))
    if (cl && claims.at(-1)?.phase !== cl.phase) claims.push({ ...cl, to: { ...cl.to } })
    if (by.phase === 'throw' && field.heightAt(by.x, by.z) < room.lake.y) bankWet = true
    done = by.frog === null && by.state === 'walk'
  }
  const raised = [...v.log.values()].flat().filter((e) => e.kind === 'frog')
  check(raised.length === 1 && by !== null && raised[0].ids[0] === by.id && raised[0].frog.join() === frog.join(), 'a leafkin near a frog chasing a hob goes for it, and only one', `${raised.length} raised`)
  check(screams >= 1 && phases[0] === 'cry' && clips.has('cry:threaten'), 'it screams at it first', `${screams} screams, phases ${phases.join(' ')}`)
  check(['cry', 'run', 'grab', 'carry', 'throw', 'watch', 'done'].every((p, k) => phases[k] === p) && clips.has('run:run') && clips.has('grab:gather') && clips.has('carry:walk') && clips.has('throw:threaten'), 'runs to it, gathers it up, walks it off, throws it and watches, then goes about its day', phases.join(' '))
  check(chatters >= 1, 'chattering as it goes', `${chatters}`)
  check(claims.map((cl) => cl.phase).join() === 'wait,held,thrown', 'the frog waits for it, is held, then thrown', claims.map((cl) => cl.phase).join())
  const thrown = claims.find((cl) => cl.phase === 'thrown')
  check(thrown && field.heightAt(thrown.to.x, thrown.to.z) < room.lake.y && !bankWet, 'thrown from the dry bank onto the water', thrown && `${(room.lake.y - field.heightAt(thrown.to.x, thrown.to.z)).toFixed(2)} m deep`)
  check(v.claims.size === 0, 'and let go of once it has')

  // Another client hears the frog on the wire and steps the same throw.
  for (const a of events) w.apply(a)
  w.update(FAR, head(FAR), t, 1 / 60)
  const o = w.all[by.id]
  check(o.x === by.x && o.z === by.z && o.state === by.state && o.phase === by.phase, 'another client stepping the frog lands where this one is', `${o.state}/${o.phase} vs ${by.state}/${by.phase}`)
  let threw = false
  try { w.apply([`${w.wire}zz:g1`, t, 0, 0, 0, 0, 0, 'frog', 'b', 0, 1, 2]) } catch { threw = true }
  check(threw, 'a frog event naming no frog is refused')
}

// --- her mushroom, and trust ------------------------------------------------------------
/** Where she stands to meet `c`: a road node `lo` to `hi` metres off it, or null. */
function standOff(v, c, lo, hi) {
  const n = v.graph.nodes.find((o) => o.road !== 'door' && Math.hypot(o.x - c.x, o.z - c.z) >= lo && Math.hypot(o.x - c.x, o.z - c.z) <= hi)
  return n ? { x: n.x, y: walk.heightAt(n.x, n.z), z: n.z } : null
}
const outFor = (v, lo, hi) => v.all.find((o) => !o.hidden && o.state === 'walk' && o.then !== 'enter' && standOff(v, o, lo, hi) !== null)
const sameState = (a, b) => a.all.every((c, i) => { const o = b.all[i]; return c.x === o.x && c.z === o.z && c.heading === o.heading && c.state === o.state && c.hidden === o.hidden && c.feast === o.feast && c.rs === o.rs })

console.log('\nher mushroom')
{
  const hands = fakeHands()
  const v = make(hands)
  // Her client's trust: whom she fed trusts her from the next frame (main.js syncTrust).
  const trusted = new Set(), won = []
  const trusts = (id) => trusted.has(id)
  const befriend = () => { for (const id of v.befriended([])) { won.push(id); trusted.add(id) } }
  let t = run(v, T0, 120, FAR)
  const c = outFor(v, 4, 6)
  const feet = standOff(v, c, 4, 6)
  const lure = { kind: 'mushroom', x: feet.x, y: feet.y + 1.1, z: feet.z, by: null }
  hands.held.push(lure)
  const phases = new Set(), clips = new Set(), heard = []
  let fled = 0, near = Infinity
  t = run(v, t, 45, feet, () => {
    if (c.state === 'court') { phases.add(c.phase); clips.add(c.clip) }
    near = Math.min(near, Math.hypot(c.x - feet.x, c.z - feet.z))
    for (const o of v.all) if (o.state === 'flee' || o.state === 'startle') fled++
    for (const s of v.voices([])) if (Math.hypot(s.x - c.x, s.z - c.z) < 0.5) heard.push(s.sound)
    befriend()
  }, 60, hands.held, trusts)
  check(heard[0] === 'leafkinSqueal' && phases.has('creep'), 'a villager near her with a mushroom in her hand squeals and comes to her', `${heard.slice(0, 4).join(' ')}; ${[...phases].join(' ')}`)
  check(phases.has('pause') && clips.has('walk') && (clips.has('beckon') || clips.has('wave')), 'creeping, stopping to beckon', [...clips].join(' '))
  check(c.state === 'court' && near < 1.5, 'and stands before her while she holds it', `${c.state}/${c.phase}, ${near.toFixed(2)} m`)
  check(heard.some((s) => s.startsWith('leafkinChatter')), 'chattering at her now and then', heard.join(' '))
  check(fled === 0 && v.stats.startles === 0, 'nobody is startled while she holds one, though she stands among them', `${fled} frames fleeing`)

  // Held out over it: taken, and eaten at home.
  const home = []
  let fedHome = false
  lure.x = c.pose.x; lure.y = c.pose.y + c.size * 0.7; lure.z = c.pose.z
  t = run(v, t, 40, feet, () => {
    if (c.state === 'inside' && c.feast) fedHome = true
    for (const s of v.voices([])) if (Math.hypot(s.x - c.x, s.z - c.z) < 0.5) home.push(s.sound)
    befriend()
  }, 60, hands.held, trusts)
  check(hands.eaten.length === 1 && hands.held.length === 0 && v.stats.offers === 1, 'held out over it, her mushroom leaves her hand for its', `${hands.eaten.length} eaten, ${v.stats.offers} offers`)
  check(won.length === 1 && won[0] === c.id, 'and she has won it over: befriended names it, once', JSON.stringify(won))
  check(home[0] === 'leafkinSqueal' && home.some((s) => s.startsWith('leafkinChatter')) && fedHome, 'it squeals, and runs home chattering to eat it', home.slice(0, 6).join(' '))
  check(v.stats.states.court === 0, `with nothing in her hand, nobody courts her past COURT_S (${COURT_S} s)`, JSON.stringify(v.stats.states))
  check(LURE_M > GREET_M && FRIEND_M > GREET_M, 'a mushroom is seen from farther than a friend comes, and a whole village\'s friend farther still')
}

{
  // Courted but given nothing: it watches her, goes on, and her feet beside it frighten it no sooner than CALM_S after her hand empties.
  const hands = fakeHands()
  const v = make(hands)
  let t = run(v, T0, 120, FAR)
  const c = outFor(v, 4, 6)
  const feet = standOff(v, c, 4, 6)
  hands.held.push({ kind: 'mushroom', x: feet.x, y: feet.y + 1.1, z: feet.z, by: null })
  t = run(v, t, 15, feet, null, 60, hands.held)
  const courted = c.state === 'court'
  hands.held.length = 0
  const emptied = t
  const phases = [], beside = () => (c.hidden ? FAR : { x: c.x + 1, y: c.y, z: c.z })
  let frightAt = null
  while (frightAt === null && t < emptied + CALM_S + 120) {
    t = run(v, t, 0.5, beside(), () => {
      if (c.state === 'court' && phases.at(-1) !== c.phase) phases.push(c.phase)
      if (c.state === 'flee' || c.state === 'startle') frightAt ??= t
    }, 60, [])
  }
  check(courted && phases.includes('watch') && phases.at(-1) === 'watch', 'courted and given nothing, it watches her a while and goes on its way', phases.join(' '))
  check(frightAt !== null && frightAt - emptied >= CALM_S, `and though she dogs it, her feet frighten it again only CALM_S (${CALM_S} s) after`, frightAt === null ? 'never' : `after ${(frightAt - emptied).toFixed(1)} s`)
}

console.log('\ntrust')
{
  const v = make(fakeHands())
  let t = run(v, T0, 120, FAR)
  const c = outFor(v, 3, GREET_M - 1)
  const feet = standOff(v, c, 3, GREET_M - 1)
  const trusts = (id) => id === c.id
  const clips = new Set(), heard = []
  let near = Infinity, fled = false, left = null, greetedAt = null
  t = run(v, t, 30, feet, (now) => {
    if (c.state === 'greet') { greetedAt ??= now; clips.add(c.clip); near = Math.min(near, Math.hypot(c.x - feet.x, c.z - feet.z)) }
    if (greetedAt !== null && c.state !== 'greet' && left === null) left = now - greetedAt
    if (c.state === 'flee' || c.state === 'startle') fled = true
    for (const s of v.voices([])) if (Math.hypot(s.x - c.x, s.z - c.z) < 0.5) heard.push(s.sound)
  }, 60, [], trusts)
  check(greetedAt !== null && near < 1.5 && !fled, 'one that trusts her comes up to her, and never runs', `${near.toFixed(2)} m, fled ${fled}`)
  check(clips.has('beckon') || clips.has('wave'), 'and beckons to her', [...clips].join(' '))
  check(left !== null && left > GREET_S[0] && left < GREET_S[1] + 10, 'and, answered by nothing, goes on its way', `after ${left?.toFixed(1)} s`)
  t = run(v, t, GREET_COOL_S - 40, feet, null, 60, [], trusts)
  check(v.stats.greets === 1, `not greeting her again for GREET_COOL_S (${GREET_COOL_S} s)`, `${v.stats.greets} greets`)

  // The whole village's friend: seen from farther, greeted gladder.
  const w = make(fakeHands())
  let u = run(w, T0, 120, FAR)
  const d = outFor(w, GREET_M + 2, FRIEND_M - 1)
  const far = standOff(w, d, GREET_M + 2, FRIEND_M - 1)
  const first = []
  u = run(w, u, 15, far, () => { for (const s of w.voices([])) if (Math.hypot(s.x - d.x, s.z - d.z) < 0.5) first.push(s.sound) }, 60, [], () => true)
  const hails = [...w.log.values()].flat().filter((e) => e.kind === 'hail')
  check(hails.some((e) => e.ids.includes(d.id)) && first[0] === 'leafkinSqueal' && first.some((s) => s.startsWith('leafkinChatter')), 'trusted by all the village, she is hailed from farther, with a squeal and chatter', `${hails.length} hails; ${first.slice(0, 3).join(' ')}`)
}

{
  const her = new Trust(), peer = new Trust()
  const firsts = [her.grant(7, 3), her.grant(7, 3)]
  for (let id = 0; id < 70; id++) her.grant(9, id)
  const batches = []
  her.flush((batch) => { batches.push(batch.length); return batches.length < 2 })
  const kept = her.unsent.length
  her.flush(() => true)
  check(firsts[0] && !firsts[1] && batches.join() === '64,7' && kept === 7 && her.unsent.length === 0, 'trust is granted once, and told the room in batches of 64, a refused batch kept for the next', `${batches.join()}, ${kept} kept`)
  peer.merge([[...her.known.values()][0]])
  const back = new Trust()
  back.load(JSON.parse(JSON.stringify(her.save())))
  check(peer.trusts(7, 3) && !peer.trusts(7, 4) && back.player === her.player && back.count(9, 70) === 70 && back.unsent.length === 71, 'a villager she fed trusts another client\'s player too, and a saved game brings her trust back, all of it owed the room again')
  const other = new Trust()
  other.grant(7, 4)
  back.merge([...other.known.values()])
  const was = back.player
  back.clear()
  check(back.player !== was && !back.trusts(7, 3) && back.count(9, 70) === 0 && back.trusts(7, 4), 'a new game is a new player, what her old self fed forgotten, what the room fed still trusting')
  let threw = false
  try { back.merge([['k3x', 256, 'abc123def456']]) } catch { threw = true }
  check(threw, 'a malformed entry is refused')

  const bad = new Trust()
  const marks = [bad.wrong(7, 'hob-fed', 2), bad.wrong(7, 'hob-fed', 5)]
  const saved = new Trust()
  saved.load(JSON.parse(JSON.stringify(bad.save())))
  check(marks.join() === 'true,false' && bad.wronged(7) && bad.witness(7) === 2 && !bad.wronged(9) && bad.witness(9) === null && bad.unsent.length === 0, 'a hob fed to a frog wrongs its glade once, kept with the villager who saw it first, and is never told the room', marks.join())
  check(saved.wronged(7) && saved.witness(7) === 2, 'a saved game brings the wrong back')
  saved.clear()
  threw = false
  try { bad.wrong(7, 'egg-stolen', 1) } catch { threw = true }
  check(!saved.wronged(7) && threw, 'a new game is forgiven, and a wrong of no known kind is refused')
}

console.log('\nher mushroom, in the room')
{
  const hands = fakeHands()
  const A = make(hands), B = make()
  const wire = []
  let t = T0
  const step = (seconds, feet) => {
    for (let i = 0; i < seconds * 60; i++) {
      t += 1 / 60
      A.update(feet, head(feet), t, 1 / 60, undefined, hands.held)
      B.update(FAR, head(FAR), t, 1 / 60)
      A.voices([]); B.voices([])
      for (const a of A.pending([])) wire.push({ at: t + 0.3, a: [...a.slice(0, 8), 'a', ...a.slice(9)] })
      for (let k = wire.length - 1; k >= 0; k--) if (wire[k].at <= t) { B.apply(wire[k].a); wire.splice(k, 1) }
    }
  }
  step(120, FAR)
  const c = outFor(A, 4, 6)
  const feet = standOff(A, c, 4, 6)
  const lure = { kind: 'mushroom', x: feet.x, y: feet.y + 1.1, z: feet.z, by: null }
  hands.held.push(lure)
  step(20, feet)
  lure.x = c.pose.x; lure.y = c.pose.y + c.size * 0.7; lure.z = c.pose.z
  step(5, feet)
  const fed = B.all[c.id].feast || B.all[c.id].state === 'inside'
  step(10, FAR)
  const kinds = new Set([...B.log.values()].flat().map((e) => e.kind))
  check(kinds.has('lure') && kinds.has('offer') && fed && sameState(A, B), 'another client hears her lure and her offer, and steps the same court and the same run home', `${[...kinds].join(' ')}, fed ${fed}, rewinds ${B.stats.rewinds}`)
  let threw = false
  try { B.apply([`${B.wire}zz:o1`, t, 0, 0, 0, 0, 0, 'offer', 'a', 99]) } catch { threw = true }
  check(threw, 'an offer to a villager this village has not is refused')
}

// --- handing them things ---------------------------------------------------------------
console.log('\nhanding them things')
{
  const makeG = (hands) => new Villagers(new THREE.Scene(), water, { walk, roads: room.doc.roads, doors, lake: room.lake, seats, seed: spec.seed, asset: makeAsset(), exit: room.exit, hands, mushrooms: { record: () => ({}) }, take: hands.take, trade: () => ({ kind: 'pebble' }), bite: () => { hands.bites = (hands.bites ?? 0) + 1 } })
  // A village with one out on the road, and her a few metres off holding `kind`.
  const scene = (kind, trusted = false) => {
    const hands = fakeHands(), v = makeG(hands), trusts = () => trusted
    let t = run(v, T0, 120, FAR)
    let c = outFor(v, 3.6, 4.6)
    for (let i = 0; c === undefined && i < 60; i++) { t = run(v, t, 5, FAR); c = outFor(v, 3.6, 4.6) }
    const feet = standOff(v, c, 3.6, 4.6), lure = { kind, x: feet.x, y: feet.y + 1.1, z: feet.z, by: null }
    hands.held.push(lure)
    const w = { hands, v, c, feet, lure, t, sounds: [], states: [] }
    // Held to it, `over`, from where it stands each frame.
    w.go = (seconds, { over = false, at = feet, each = null } = {}) => {
      w.t = run(v, w.t, seconds, at, () => {
        for (const s of v.voices([])) w.sounds.push(s.sound)
        const said = c.state === 'gift' ? `gift:${c.phase}` : c.state
        if (w.states.at(-1) !== said) w.states.push(said)
        if (over) { lure.x = c.pose.x; lure.y = c.pose.y + c.size * 0.7; lure.z = c.pose.z }
        if (each) each()
      }, 60, hands.held, trusts)
    }
    // `c` handed the thing for `act`, as _handOver would.
    w.hand = (act) => {
      const id = v.fists.take({ slot: { kind }, x: feet.x, y: feet.y + 1, z: feet.z, q: new THREE.Quaternion() }), tick = v.tick + 8
      hands.held.length = 0
      v.whose.set(id, { c, by: null, tick, had: false })
      v._raise('gift', feet.x, feet.y, feet.z, [c.id], tick, [ACTS.indexOf(act), ...idParts(id)])
      w.item = hands.loose.at(-1)
      w.states.length = w.sounds.length = 0
      return id
    }
    return w
  }

  check(['carrot', 'egg'].every((k) => leafkinSees(k) === 'food') && leafkinSees('ruby') === 'shiny' && leafkinSees('wreath') === 'wear' && leafkinSees('skull') === 'scary' && leafkinSees('flaregun') === 'scary' && leafkinSees('pebble') === 'junk' && leafkinSees('mushroom') === null && leafkinSees('hob') === null, 'a leafkin takes food, shinies, hats, horrors and junk for what they are')

  for (const [kind, wonOver] of [['carrot', true], ['coin', true], ['pebble', false], ['wreath', false]]) {
    const w = scene(kind)
    w.go(20)
    const came = w.c.state === 'court', still = w.hands.held.length === 1
    w.go(1.5, { over: true })
    const soon = w.hands.held.length === 1
    w.go(1.2, { over: true })
    check(came && still && soon && w.hands.held.length === 0 && w.c.state === 'gift' && w.v.stats.startles === 0, `a shy one creeps to a ${kind} and takes it once it is held to it 2 s`, `came ${came}, early ${!soon}, now ${w.c.state}`)
    const won = w.v.befriended([])
    check(won.includes(w.c.id) === wonOver, `a ${kind} ${wonOver ? 'wins it over' : 'does not win it over'}`, won.join())
  }
  {
    const w = scene('sword')
    const d0 = Math.hypot(w.c.x - w.feet.x, w.c.z - w.feet.z)
    let near = d0
    w.go(14, { each: () => { near = Math.min(near, Math.hypot(w.c.x - w.feet.x, w.c.z - w.feet.z)) } })
    check(w.states.includes('spook') && w.states.includes('flee') && near < d0 - 0.4 && w.sounds.includes('leafkinWhimper') && w.hands.held.length === 1, 'a shy one looks at a sword, comes a few steps nearer, and runs off whimpering without it', `${w.states.join(' > ')}, ${d0.toFixed(1)} to ${near.toFixed(1)} m`)
  }
  {
    const w = scene('skull', true)
    w.go(0.2)
    w.go(6, { over: true })
    const flung = w.hands.falls[0]
    check(w.hands.held.length === 0 && flung !== undefined && flung.mine && Math.hypot(...flung.v) > 3 && w.sounds.includes('leafkinScream') && w.v.befriended([]).length === 0, 'one that trusts her takes a skull, screams and flings it', `${w.states.join(' > ')}`)
  }
  {
    const w = scene('carrot'), id = w.hand('eat')
    w.go(2.6)
    const shrunk = w.item.rec.scale[0], p = w.c.pose
    const inFist = Math.hypot(w.item.x - p.x, w.item.z - p.z) < 0.5 && w.item.y > p.y
    w.go(3)
    check(shrunk < 1 && inFist && w.hands.bites >= 3 && w.hands.lifted.includes(w.item) && w.c.gift === null && !w.v.fists.live.has(id), 'food is bitten smaller in its fist, and gone', `scale ${shrunk}, bites ${w.hands.bites}`)
  }
  {
    const w = scene('pebble')
    w.hand('nibble')
    w.go(4)
    check(w.hands.loose.includes(w.item) && w.item.state === 'fall' && w.item.rec.scale[0] === 1 && w.hands.bites === 1, 'a pebble is bitten once and spat out whole')
  }
  {
    const w = scene('wreath')
    w.hand('wear')
    w.go(9, { at: FAR })
    const worn = w.c.gift?.act === 'wear' && w.item.y > w.c.pose.y + w.c.size * 0.6 && w.c.state !== 'gift'
    // The wreath's mesh is a ring in its own XY plane.
    const { q } = w.item, level = 2 * (q.y * q.z - q.x * q.w)
    const stray = w.c.puppet === null ? Math.hypot(w.item.x - w.c.pose.x, w.item.z - w.c.pose.z) : Infinity
    let hats = 0
    w.go(400, { at: FAR, each: () => { if (w.c.gift !== null && !w.c.hidden) hats++ } })
    check(worn && hats > 0 && w.hands.lifted.includes(w.item) && w.c.gift === null, 'a wreath goes on its head and about with it till it is home', `worn ${worn}, ${(hats / 60).toFixed(0)} s more`)
    check(stray < 0.05, 'what it carries goes with it where it has no puppet', `${stray.toFixed(2)} m off`)
    check(level > 0.99, 'a wreath lies level round its crown, not on edge', `its axis is ${level.toFixed(2)} upright`)
  }
  {
    const w = scene('wreath')
    w.hand('wear')
    w.go(5, { at: FAR })
    w.go(1, { at: { x: w.c.x + 1, y: w.c.y, z: w.c.z } })
    check(w.item.state === 'fall' && w.c.state === 'flee', 'frightened, it drops what it wears')
  }
  {
    const w = scene('ruby')
    let crowd = 0, high = false
    w.hand('boast')
    w.go(16, { at: FAR, each: () => { crowd = Math.max(crowd, w.v.all.filter((o) => o.state === 'crowd').length); high ||= w.c.clip === 'boast' } })
    check(high && crowd > 0 && w.states.includes('gift:show'), 'a ruby is run to another leafkin and held up to it', `${crowd} came, ${w.states.join(' > ')}`)
    w.go(120, { at: FAR })
    check(w.hands.lifted.includes(w.item) && w.v.all.every((o) => o.state !== 'crowd'), 'and is taken home, the crowd gone about its business')
  }
  {
    const w = scene('stick')
    w.hand('swap')
    w.go(6)
    const own = w.hands.loose.find((i) => i.rec.kind === 'pebble')
    const out = own !== undefined && own.state === 'grip' && w.c.clip === 'offer' && w.hands.lifted.includes(w.item)
    // Her hand on it.
    w.hands.loose.splice(w.hands.loose.indexOf(own), 1)
    w.go(1)
    const pleased = w.c.phase === 'done' && w.c.gift === null && w.c.clip === 'talk-nod'
    check(out && pleased, 'a swap puts its own pebble in its fist for her, and it nods when she takes it', `offered ${out}, pleased ${pleased}: ${w.states.join(' > ')}`)
  }
  {
    const w = scene('stick')
    w.hand('swap')
    w.go(18)
    const own = w.hands.loose.find((i) => i.rec.kind === 'pebble')
    check(own?.state === 'fall' && w.c.gift === null, 'a swap she leaves is let fall')
  }
  {
    const w = scene('ruby')
    w.hand('boast')
    w.go(1.2)
    w.hands.loose.splice(w.hands.loose.indexOf(w.item), 1)
    w.go(4)
    check(w.states.includes('gift:sulk') && w.states.includes('flee') && w.sounds.includes('leafkinWhimper'), 'robbed of its ruby, it runs home whimpering', w.states.join(' > '))
  }

  // Two clients, the things loose in both: hers told `lag` s late, so B rolls back into every act.
  for (const act of ['eat', 'boast', 'swap', 'wear', 'nibble', 'fling']) {
    const ha = fakeHands(), hb = fakeHands()
    ha.tag = 'aaaaaaaa'; hb.tag = 'bbbbbbbb'
    const wire = []
    let t = T0
    ha.sent = (m) => wire.push({ at: t + 0.1, m })
    const lift = ha.lift
    ha.lift = (item) => { lift(item); wire.push({ at: t + 0.1, m: { type: 'lift', id: item.netId } }) }
    const A = makeG(ha), B = makeG(hb)
    B.keeps = () => false
    const step = (seconds) => {
      for (let i = 0; i < seconds * 60; i++) {
        t += 1 / 60
        A.update(FAR, FAR, t, 1 / 60); B.update(FAR, FAR, t, 1 / 60)
        A.voices([]); B.voices([])
        for (const a of A.pending([])) wire.push({ at: t + 0.6, a: [...a.slice(0, 8), 'a', ...a.slice(9)] })
        for (let k = wire.length - 1; k >= 0; k--) {
          if (wire[k].at > t) continue
          const { a, m } = wire.splice(k, 1)[0]
          if (a) B.apply(a)
          else if (m.type === 'lift') hb.netLift(m.id)
          else hb.loose.push({ rec: { kind: m.kind, size: 0.1, scale: [1, 1, 1] }, off: new THREE.Vector3(), r: 0.05, q: new THREE.Quaternion(), x: m.x, y: m.y, z: m.z, state: 'fall', netId: m.id })
        }
      }
    }
    step(120)
    const c = outFor(A, 0, 50)
    const id = A.fists.take({ slot: { kind: 'stick' }, x: c.x, y: c.y + 0.5, z: c.z, q: new THREE.Quaternion() }), tick = A.tick + 8
    A.whose.set(id, { c, by: null, tick, had: false })
    A._raise('gift', c.x + 1, c.y, c.z, [c.id], tick, [ACTS.indexOf(act), ...idParts(id)])
    let apart = 0, saw = 0
    for (let i = 0; i < 30; i++) {
      step(1)
      if (!sameState(A, B) || JSON.stringify(A.all.map((o) => o.gift && [o.gift.id, o.gift.act, o.gift.T])) !== JSON.stringify(B.all.map((o) => o.gift && [o.gift.id, o.gift.act, o.gift.T]))) apart++
      const ia = ha.loose.find((o) => o.state === 'grip'), ib = hb.loose.find((o) => o.netId === ia?.netId)
      if (ia && ib && ib.state === 'grip' && Math.hypot(ia.x - ib.x, ia.y - ib.y, ia.z - ib.z) < 0.05) saw++
    }
    const left = ha.loose.map((o) => o.netId).sort().join() === hb.loose.map((o) => o.netId).sort().join()
    // B has yet to hear of the gift for the first second at most.
    check(apart <= 1 && saw > 0 && left && ha.falls.every((f) => f.mine) && hb.falls.every((f) => !f.mine), `another client sees the same ${act}`, `apart ${apart} s, in the same fist ${saw} s, left alike ${left}, rewinds ${B.stats.rewinds}`)
  }
  {
    const A = makeG(fakeHands())
    run(A, T0, 1, FAR)
    let threw = 0
    for (const more of [[99, 1, 2], [0, 1.5, 2], [0, 1]]) try { A.apply([`${A.wire}zz:t1`, T0 + 1, 0, 0, 0, 0, 0, 'gift', 'a', 0, ...more]) } catch { threw++ }
    check(threw === 3, 'a gift of no act or no thing is refused', `${threw}`)
  }
}

// --- the room ------------------------------------------------------------------------
console.log('\nthe room')
{
  // Two clients of one room on their own frame rates, each one's startles reaching the other `lag` seconds late, stamped with the sender the way the relay does.
  const pair = (lag) => {
    const sides = [{ v: make(), id: 'a', hz: 60, feet: FAR }, { v: make(), id: 'b', hz: 45, feet: FAR }]
    const wire = []
    const step = (t) => {
      for (const s of sides) {
        s.v.update(s.feet, head(s.feet), t, 1 / s.hz)
        s.v.voices([])
        for (const a of s.v.pending([])) wire.push({ at: t + lag, to: sides.find((o) => o !== s).v, a: [...a.slice(0, 8), s.id, ...a.slice(9)] })
      }
      for (let i = wire.length - 1; i >= 0; i--) if (wire[i].at <= t) { wire[i].to.apply(wire[i].a); wire.splice(i, 1) }
    }
    return { sides, wire, step }
  }
  const same = (a, b) => a.all.every((c, i) => { const o = b.all[i]; return c.x === o.x && c.z === o.z && c.heading === o.heading && c.state === o.state && c.hidden === o.hidden && c.then === o.then && c.rs === o.rs })
  const run2 = (p, t, seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) { t += 1 / 60; p.step(t) } return t }
  const walker = (v) => v.all.find((c) => !c.hidden && c.state === 'walk')

  const p = pair(0.3)
  const [A, B] = p.sides
  let t = run2(p, T0, 120)
  const c = walker(A.v)
  A.feet = { ...feetAt(c), x: c.x + 1 }
  t = run2(p, t, 3)
  // Run, or already home through its door.
  const ran = [A, B].every((S) => S.v.all[c.id].state === 'flee' || S.v.all[c.id].state === 'inside')
  t = run2(p, t, 20)
  A.feet = FAR
  t = run2(p, t, 5)
  check(ran && same(A.v, B.v), 'her startle reaches the other client late, which rolls back to before it, and both see the villager run the same run', `rewinds ${B.v.stats.rewinds}, startles ${A.v.stats.startles}/${B.v.stats.startles}`)
  check(B.v.stats.rewinds > 0 && A.v.stats.rewinds === 0, 'only the client that heard it late rolled back')
  check(B.v.stats.jumps === 0 && A.v.stats.jumps === 0, 'and the rollback is eased off, never drawn as a jump', `${B.v.stats.maxRewind} ticks rewound`)
  const d = walker(B.v)
  B.feet = { ...feetAt(d), x: d.x + 1 }
  t = run2(p, t, 3)
  B.feet = FAR
  t = run2(p, t, 30)
  check([...A.v.log.values()].flat().some((e) => e.by === 'b' && e.ids.includes(d.id)) && same(A.v, B.v), 'and hers the same the other way', `rewinds ${A.v.stats.rewinds}`)

  const O = { x: 0, y: 0, z: 0 }
  check(popM({ x: 0, y: 3, z: 0 }, 0, 0, 0, 1 / 60) > 0 && popM({ x: 0.1, y: 0, z: 0 }, 0, 0, 0, 1 / 60) === 0 && popM({ x: 3, y: 0, z: 0 }, 0, 0, 0, 0.5) === 0 && popM(O, 0, 0, 0, 1 / 60) === 0, 'a body drawn 3 m up onto a roof in a frame is a pop; a run\'s step, or a half-second hitch\'s 3 m, is not')

  // Her startle is raised LEAD_TICKS ahead: heard sooner than that, nobody rolls back; heard 1.5 s late, as off a clock that far out, the villager slides onto its run.
  for (const [lag, rewinds] of [[0.1, false], [1.5, true]]) {
    const q = pair(lag)
    const [C, D] = q.sides
    let u = run2(q, T0, 120)
    const e = walker(C.v)
    C.feet = { ...feetAt(e), x: e.x + 1 }
    u = run2(q, u, 3)
    C.feet = FAR
    u = run2(q, u, 10)
    const ok = rewinds ? D.v.stats.rewinds > 0 : D.v.stats.rewinds === 0
    check(ok && D.v.stats.jumps === 0 && same(C.v, D.v), rewinds ? `heard ${lag} s late it is rolled back and drawn without a jump` : `heard ${lag} s late, inside the ${LEAD_TICKS}-tick lead, it is never rolled back`, `${D.v.stats.rewinds} rewinds of up to ${D.v.stats.maxRewind} ticks, ${D.v.stats.jumps} jumps`)
  }

  // A client arriving now hears the room's startles on the welcome, before its first frame.
  const log = [...A.v.log.values()].flat().map((e) => [e.key, e.tick / 20, e.fx, e.fy, e.fz, 0, 0, e.kind, e.by ?? 'a', ...e.ids])
  const late = make()
  for (const a of log) late.apply(a)
  late.update(FAR, head(FAR), t, 1 / 60)
  check(log.length >= 2 && same(late, A.v), 'a client arriving mid-chapter with the room\'s startles lands where the room is', `${log.length} startles`)
  const deaf = make()
  deaf.update(FAR, head(FAR), t, 1 / 60)
  check(!same(deaf, A.v), 'and one without them does not: the startles are what it needed')

  // A startle heard past every state kept is stepped again from the chapter's start.
  const q = pair(40)
  const [C, D] = q.sides
  let u = run2(q, T0, 120)
  const e = walker(C.v)
  C.feet = { ...feetAt(e), x: e.x + 1 }
  u = run2(q, u, 3)
  C.feet = FAR
  u = run2(q, u, 45)
  check(D.v.stats.rewinds > 0 && same(C.v, D.v), 'a startle heard forty seconds late, past every state kept, is replayed from the chapter\'s start')

  const other = new Villagers(new THREE.Scene(), water, { walk, roads: room.doc.roads, doors, lake: room.lake, seats, seed: spec.seed + 1, asset: makeAsset() })
  other.update(FAR, head(FAR), T0, 1 / 60)
  for (const a of log) other.apply(a)
  check(other.log.size === 0, 'another village lets the startles go')
  let threw = false
  try { B.v.apply([`${B.v.wire}zz:1`, t, 0, 0, 0, 0, 0, 'startle', 'b', 99]) } catch { threw = true }
  check(threw, 'a startle naming a villager this village has not is refused')
}

console.log('\nat home')
{
  const room = rollInterior({ seed: spec.seed, index: 0, height: 5 })
  const sitY = make().sitY
  const at = (trusts) => {
    const hands = fakeHands()
    // No carrier free, so a feast never asks the stand-in for the fist it lacks.
    hands.carriers = CARRIERS
    const res = new Residents(new THREE.Scene(), room, { asset: makeAsset(), plain: makeSettledMaterial('villagers'), patch: () => {}, sitY, who: [{ id: 3, size: 1, pace: 1, feast: false }], seed: spec.seed, ox: 0, oy: 0, oz: 0, hands, mushrooms: { record: () => ({ kind: 'mushroom' }) } })
    return { res, hands, trusts, feet: { x: 400, y: 0, z: 400 }, lures: [], heard: [], whimpers: [], t: 0, clips: new Set() }
  }
  const run = (h, s) => {
    for (let i = 0; i < s * 60; i++) {
      h.res.update(1 / 60, () => {}, h.feet, h.lures, h.trusts)
      h.t += 1 / 60
      for (const v of h.res.voices([])) { h.heard.push(v.sound); if (v.sound === 'leafkinWhimper') h.whimpers.push(h.t) }
      for (const r of h.res.all) h.clips.add(r.clip)
    }
  }
  const wary = at(() => false), fond = at(() => true)
  for (const h of [wary, fond]) run(h, 1)
  const r = wary.res.all.find((o) => o.id === 3)
  const near = (h) => { const o = h.res.all.find((q) => q.id === 3); h.feet = { x: o.x + 1.2, y: o.y, z: o.z } }
  near(wary); near(fond)
  wary.heard.length = 0
  wary.whimpers.length = 0
  for (const h of [wary, fond]) run(h, 30)
  const gaps = wary.whimpers.slice(1).map((t, i) => t - wary.whimpers[i])
  const facing = Math.cos(Math.atan2(wary.feet.x - r.x, wary.feet.z - r.z) - r.heading)
  check(r.state === 'cower' && wary.clips.has('cower') && facing > 0.9 && gaps.length >= 2 && gaps.every((g) => g >= COWER_WHIMPER_S[0] - 0.02 && g <= COWER_WHIMPER_S[1] + 0.02) && !wary.heard.includes('panting') && wary.heard.every((s) => SOUNDS[s] !== undefined), 'one that does not trust her, her within COWER_M, cowers facing her, whimpering now and then, never panting', `${r.state}, facing ${facing.toFixed(2)}; gaps ${gaps.map((g) => g.toFixed(1)).join(' ')} s; ${wary.heard.join(' ')}`)
  check(fond.res.all.every((o) => o.state !== 'cower'), 'one that trusts the players goes on about its home beside her')
  {
    const out = fond.res.all.find((o) => o.id === 3), states = []
    for (let i = 0; i < 60 * 60 && fond.res.all.includes(out); i++) {
      fond.res.sync(new Map())
      fond.res.update(1 / 60, () => {}, fond.feet, fond.lures, fond.trusts)
      if (states.at(-1) !== out.state) states.push(out.state)
    }
    fond.res.sync(new Map([[3, { size: 1, pace: 1, feast: false }]]))
    const back = fond.res.all.find((o) => o.id === 3)
    check(!fond.res.all.includes(out) && states.join() === 'leave,gone' && back !== undefined && back !== out && Math.hypot(back.x - room.doorIn.x, back.z - room.doorIn.z) < 0.01, 'synced out each frame, a villager walks out once and is gone; synced in, it walks in at the door', states.join())
  }
  // Her backed off across the room, still in it: it must not walk back to her and cower again.
  const rounds = []
  for (let round = 0; round < 8; round++) {
    if (round > 0) { wary.feet = { x: r.x + 1.2, y: r.y, z: r.z }; run(wary, 2) }
    const cowered = r.state === 'cower'
    const across = Math.atan2(-r.x, -r.z), backed = room.R - 0.4
    wary.feet = { x: backed * Math.sin(across), y: wary.feet.y, z: backed * Math.cos(across) }
    const off = Math.hypot(wary.feet.x - r.x, wary.feet.z - r.z)
    run(wary, 1)
    wary.whimpers.length = 0
    let again = 0
    for (let i = 0; i < 20; i++) { run(wary, 1); if (r.state === 'cower') again++ }
    rounds.push({ cowered, off, again, whimpers: wary.whimpers.length })
  }
  check(rounds.filter((o) => o.cowered).length >= 3 && rounds.every((o) => o.off > 2.5 && o.again === 0 && o.whimpers === 0), 'her backed off across the room, again and again, it stops whimpering, goes back to its home and stays away from her', rounds.map((o) => `${o.cowered ? '' : 'never cowered, '}${o.off.toFixed(1)} m: ${o.again} s cowering, ${o.whimpers} whimpers`).join('; '))
  wary.feet = { x: 400, y: 0, z: 400 }

  // A mushroom in her hand, her on the ring's far side from it.
  const g = room.ringPts.reduce((a, p) => (Math.hypot(p.x - r.x, p.z - r.z) > Math.hypot(a.x - r.x, a.z - r.z) ? p : a))
  wary.feet = { x: g.x, y: 0, z: g.z }
  const lure = { kind: 'mushroom', by: null, x: g.x, y: 1, z: g.z }
  wary.lures = [lure]
  wary.hands.held = [lure]
  wary.heard.length = 0
  wary.clips.clear()
  run(wary, 15)
  const gap = Math.hypot(r.x - g.x, r.z - g.z)
  check(r.state === 'court' && r.phase === 'wait' && Math.abs(gap - COURT_STOP_M) < 0.05 && wary.heard[0] === 'leafkinSqueal' && [...wary.clips].some((c) => BECKONS.includes(c)), 'a mushroom in her hand draws it round the ring with a squeal, to stand beckoning COURT_STOP_M short of her', `${r.state} ${r.phase}, ${gap.toFixed(2)} m; ${wary.heard.slice(0, 3).join(' ')}`)
  Object.assign(lure, { x: r.x, y: r.y + r.size * 0.5, z: r.z })
  run(wary, 1 / 60)
  check(wary.hands.eaten[0] === lure && wary.res.befriended([]).join() === '3' && wary.res.befriended([]).length === 0 && r.feast && r.state === 'walk', 'held over it, her mushroom is taken to eat, its taker named once by befriended')
}

// Her other things, held to one at home.
{
  const home = (trusts, kind, act = null) => {
    // Rooms of other seeds until the act asked for comes up.
    for (let seed = 1; seed < 30; seed++) {
      const hands = fakeHands()
      hands.carriers = CARRIERS
      const room = rollInterior({ seed: spec.seed, index: 0, height: 5 })
      const who = [{ id: 3, size: 1, pace: 1, feast: false }, { id: 4, size: 1, pace: 1, feast: false }]
      const res = new Residents(new THREE.Scene(), room, { asset: makeAsset(), plain: makeSettledMaterial('villagers'), patch: () => {}, sitY: make().sitY, who, seed, ox: 0, oy: 0, oz: 0, hands, mushrooms: { record: () => ({}) }, take: hands.take, trade: () => ({ kind: 'stick' }), bite: () => {} })
      const h = { res, hands, room, r: res.all.find((o) => o.id === 3), feet: null, heard: [], states: [], took: null, t: 0 }
      const lure = { kind, by: null, x: 0, y: 0, z: 0 }
      hands.held.push(lure)
      h.step = (held, at) => {
        const { r } = h
        if (at) h.feet = at
        else if (h.took === null) h.feet = { x: r.x + Math.sin(r.heading) * 1.2, y: r.y, z: r.z + Math.cos(r.heading) * 1.2 }
        if (held) Object.assign(lure, { x: r.x, y: r.y + r.size * 0.5, z: r.z })
        else Object.assign(lure, { x: h.feet.x, y: h.feet.y + 1, z: h.feet.z })
        res.update(1 / 60, () => {}, h.feet, hands.held, trusts)
        h.t += 1 / 60
        for (const v of res.voices([])) h.heard.push(v.sound)
        const s = r.state === 'gift' || r.state === 'spook' ? `${r.state}.${r.phase}` : r.state
        if (h.states.at(-1) !== s) h.states.push(s)
        if (r.gift !== null && h.took === null) h.took = { act: r.gift.act, t: h.t }
      }
      if (act === null) return h
      for (let i = 0; i < 40 * 60 && h.took === null; i++) h.step(h.r.state === 'act' && ['stand', 'busy', 'talk'].includes(h.r.phase) || h.r.state === 'gift')
      if (h.took?.act === act) return h
    }
    throw new Error(`no ${act} came up at home`)
  }
  const fond = () => true, wary = () => false
  const rest = (h, s) => { for (let i = 0; i < s * 60; i++) h.step(false) }

  const ate = home(fond, 'carrot', 'eat')
  const inHand = ate.hands.loose.length
  rest(ate, 5)
  check(inHand === 1 && ate.hands.lifted.length === 1 && ate.hands.falls.length === 0 && ate.r.gift === null && ate.res.befriended([]).join() === '3', 'one at home handed food eats it, and trusts her for it', ate.states.join(' '))
  const spat = home(fond, 'chalk', 'nibble')
  rest(spat, 4)
  check(spat.hands.falls.length === 1 && spat.hands.lifted.length === 0 && spat.res.befriended([]).length === 0, 'one handed what is no food may bite it and spit it out on the floor', spat.states.join(' '))
  const flung = home(fond, 'bone', 'fling')
  let ran = 0
  for (let i = 0; i < 6 * 60; i++) { flung.step(false); if (flung.r.clip === 'run' && flung.res.bodies([]).includes(flung.r.body)) ran = Math.max(ran, flung.r.body.speed) }
  check(flung.hands.falls.length === 1 && Math.hypot(...flung.hands.falls[0].v) > 2 && flung.heard.includes('leafkinScream') && ran > 0, 'one handed a bone screams, flings it and runs', flung.states.join(' '))
  const boast = home(fond, 'coin', 'boast')
  let crowd = 0
  for (let i = 0; i < 12 * 60; i++) { boast.step(false); if (boast.r.phase === 'show') crowd = Math.max(crowd, boast.res.all.filter((o) => o.state === 'crowd').length) }
  check(boast.states.includes('gift.show') && boast.res.all.every((o) => o.state !== 'crowd'), 'one handed a coin holds it up to whoever is on its floor, and they go back to their own', `${crowd} round it`)
  const swap = home(fond, 'coin', 'swap')
  rest(swap, 6)
  const back = swap.hands.loose[0]
  check(swap.r.phase === 'offer' && back?.rec.kind === 'stick' && swap.hands.lifted.length === 1, 'one may think it over and hold out something of its own', swap.states.join(' '))
  swap.hands.loose.length = 0
  rest(swap, 0.2)
  check(swap.r.gift === null && !swap.states.includes('gift.sulk'), 'its own thing taken from its hand is no theft', swap.states.join(' '))
  const hat = home(fond, 'wreath', 'wear')
  rest(hat, 12)
  check(hat.r.gift?.act === 'wear' && hat.r.state !== 'gift', 'a wreath goes on its head and about the house with it', hat.states.join(' '))
  hat.hands.loose.length = 0
  rest(hat, 0.2)
  check(hat.r.gift === null && hat.states.includes('gift.sulk'), 'her snatching it back is taken hard', hat.states.at(-1))

  const shy = home(wary, 'bone')
  const across = () => shy.room.ringPts.reduce((a, p) => (Math.hypot(p.x - shy.r.x, p.z - shy.r.z) > Math.hypot(a.x - shy.r.x, a.z - shy.r.z) ? p : a))
  let from = null, steps = 0, last = null
  for (let i = 0; i < 120 * 60 && !(shy.states.includes('spook.dare') && shy.r.state !== 'spook'); i++) {
    if (shy.r.state !== 'spook') { const p = across(); shy.at = { x: p.x, y: 0, z: p.z } }
    shy.step(false, shy.at)
    if (shy.r.phase === 'dare') { if (last !== null) steps += Math.hypot(shy.r.x - last.x, shy.r.z - last.z); last = { x: shy.r.x, z: shy.r.z } }
    if (shy.r.state === 'spook') from = Math.hypot(shy.r.x - shy.at.x, shy.r.z - shy.at.z)
  }
  check(shy.states.includes('spook.look') && steps > 0.3 && from > 0.5 && shy.r.haste && shy.heard.includes('leafkinWhimper') && shy.hands.held.length === 1, 'a shy one looks at a bone, comes a few steps, and runs off whimpering', `${steps.toFixed(2)} m of steps, ${from.toFixed(1)} m short of her`)
}

checkChide()

// --- one comes to her (conversations.js approach) ---
{
  const v = make()
  let t = T0
  for (let i = 0; i < 600 && v.all.every((o) => o.hidden); i++) t = run(v, t, 1, FAR, null, 10)
  const c = v.all.find((o) => !o.hidden)
  const feet = { x: c.x + 8, y: c.y, z: c.z }
  t = run(v, t, 0.1, feet)
  v.approach(c.id, t, 1.4)
  const clips = new Set()
  run(v, t, 30, feet, () => { clips.add(c.pose.clip); v.voices([]) })
  const off = Math.hypot(c.pose.x - feet.x, c.pose.z - feet.z)
  check(clips.has('walk') && clips.has('wave') && Math.abs(off - 1.4) < 0.1 && v.talking.get(c.id).at !== Infinity, 'a villager sent to her walks from 8 m to 1.4 m of her and only there waves', `${[...clips].join(' ')}; ${off.toFixed(2)} m off`)
}

// --- talk at home (conversations.js through Residents' talkers/hold/approach/release) ---
{
  const room = rollInterior({ seed: spec.seed, index: 0, height: 5 })
  const hands = fakeHands()
  hands.carriers = CARRIERS
  const res = new Residents(new THREE.Scene(), room, { asset: makeAsset(), plain: makeSettledMaterial('villagers'), patch: () => {}, sitY: make().sitY, who: [{ id: 3, size: 1, pace: 1, feast: false }], seed: spec.seed, ox: 0, oy: 0, oz: 0, hands, mushrooms: { record: () => ({ kind: 'mushroom' }) } })
  const trusts = () => true
  let feet = { x: 400, y: 0, z: 400 }
  const clips = new Set()
  const run = (s) => { for (let i = 0; i < s * 60; i++) { res.update(1 / 60, () => {}, feet, [], trusts); res.voices([]); for (const o of res.all) clips.add(o.clip) } }
  run(1)
  const r = res.all.find((o) => o.id === 3)
  const across = Math.atan2(-r.x, -r.z), R = room.R - 0.4
  feet = { x: R * Math.sin(across), y: 0, z: R * Math.cos(across) }
  run(0.1)
  let waited = 0
  while (!(r.level === 0 && res.free(r)) && waited < 60) { run(1); waited++ }
  const talk = res.talkers([])
  check(talk.length === 1 && talk[0] === r, 'her on its floor, its villager is one she can talk with', `${talk.map((o) => o.id).join()} of ${res.all.map((o) => o.id).join()}`)
  clips.clear()
  check(res.approach(r, 1.2), 'on the ground floor it agrees to come to her')
  run(30)
  const off = Math.hypot(r.x - feet.x, r.z - feet.z)
  check(res.arrived(r) && clips.has('walk') && clips.has('wave') && Math.abs(off - 1.2) < 0.15, 'sent to her, it walks round the ring to 1.2 m of her and waves there', `${[...clips].join(' ')}; ${off.toFixed(2)} m off, arrived ${res.arrived(r)}`)
  feet = { x: r.x + 0.9 * Math.sin(r.heading + 1.5), y: 0, z: r.z + 0.9 * Math.cos(r.heading + 1.5) }
  run(3)
  const facing = Math.cos(Math.atan2(feet.x - r.x, feet.z - r.z) - r.heading)
  check(res.held(r) && r.state === 'her' && facing > 0.9 && !res.free(r), 'held, it turns to face her where she stands', `${r.state}, facing ${facing.toFixed(2)}`)
  res.release(r)
  run(1)
  check(!res.held(r) && r.state !== 'her', 'released, it goes back about its home', r.state)
}

console.log(failures === 0 ? '\nall ok' : `\n${failures} failing`)
process.exit(failures === 0 ? 0 : 1)
