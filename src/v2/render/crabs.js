// ---------------------------------------------------------------------------
// Crabs: the Tripo shore crab, crawling on the boulders that stand in and beside
// the lakes -- and on NOTHING ELSE. A crab never touches the terrain: every
// spot it stands on is a point over stone inside its own rock's disc
// (Rocks.blockTopAt, unsettled), and the line it crosses between two of them
// rides whatever stone is under it. Only one she has let go of runs on the
// ground, and that one is running away.
//
// THE ROCKS ARE THE SCATTER. Each 16 m tile around her asks Rocks.perchesInto
// for the perch beds' rocks with their origin in the tile, and each perch
// qualifies by the lake: underwater at its origin (WaterSurfaces.lakeLevelAt over
// the field height) or within SHORE_M of a lake shore on dry ground (lakeShoreDistAt).
// Rivers do not count; a stream bank is not a crab's shore. How many crabs a
// perch carries and how big they are comes from the perch's own position, so a
// rock has the same crabs every visit. DEPTH IS SIZE: a crab under eight metres
// of water is DEEP_MUL times the one on the beach, but never more than
// ROCK_FRACTION of its rock's size (or SIZE_M[0], whichever is more); the rock is never under a metre.
//
// The rocks arrive over frames after a move, so a tile scanned before its
// boulders exist would stay empty; every tile is rescanned in turn, one per
// RESCAN_FRAMES, and a rescan adds the perches it has not seen without
// disturbing the crabs it has. THE STONE MOVES TOO: a rock is seated on the
// drawn terrain and re-seated when the chunk under it re-splits
// (Rocks._reground), by tens of centimetres where a far 2 m chunk becomes a
// near 0.5 m one, and a laid spell would never follow the rock. So the rocks
// say when one has come, gone or moved (Rocks.onMoved), the perches its disc
// touches are marked (_stirred), and their crabs' spells are re-read against
// the stone, RESEAT_CRABS a frame; while no rock moves nothing is asked.
//
// THE GPU POSES A CRAB ON ITS ROCK. A spell is laid into one row of a PhraseTable
// (gpu-motion.js): its sits as pause phrases cut at the idle bouts, its scuttle as
// go phrases cut every half body length with the stone's height and normal
// sampled at each cut. The vertex shader evaluates the phrase at the room's
// clock and builds the instance matrix and the clip frames (MOTION_GLSL), and
// poseAt() is its JS twin. The CPU touches a crab when its spell turns, when a
// sweep (_sweep) re-sorts the crabs into mesh and card, and when it is a pet,
// a hunter or loose (cpu rows: the mesh reads its matrix and clip from the
// attributes, as a held copy does at row 0).
//
// EVERYTHING A CRAB DOES IS A PURE FUNCTION OF ITS KEY AND THE ROOM'S CLOCK
// (_notes/creature-sync.md), so two clients standing on the same shore watch
// the same crab cross the same stone at the same moment and the only thing
// ever sent is a release: the second and the spot a hand let one go at, which
// no client can derive (creature-net.js, mode DROP).
// Its life is cut into SPELLs of SPELL_S seconds on its own grid (sim/score.js,
// offset by its key's hash so a shoal of rocks does not turn over at once), and
// every spell runs from one SPOT to the next: a point over stone inside its own
// rock's disc rolled from the key and the spell index alone. It SITS at the
// first spot, SCUTTLES the line between them at a pace rolled with the spell,
// then sits out the rest at the second -- so every spell ends on the next
// one's first spot, and a client meeting a crab mid-spell plans that spell
// alone and lands on the same poses as one that has watched all along.
// Nothing is integrated: the frame's length does not enter into it. The one
// term that is not shared is the seat HEIGHT, which is the drawn rock's top
// and so moves with each client's own LOD by tens of centimetres; where a crab
// is on its rock, and when, is the same everywhere.
//
// The mesh faces +X with its claws and is broad along Z; a crab scuttles
// sideways, along its own ±Z, and rides the stone's slope (a finite-difference
// normal off the same surface query). Its mesh is rigged (tools/creatures/rig-crab.mjs,
// one bone a vertex) and played from an animation texture (crab-anim.js): a
// walk whose cadence is the distance travelled, and idles -- claw sways, eating,
// a threat, leg shuffles -- chosen from the key and the clock alone.
//
// A crab that EATS the bug in her hand (held within EAT of it) leaves its rock
// as her PET, GROW the size, and scuttles after her (or the peer who fed it)
// to PET.m off, integrated like a hunt; the room hears FED and, when a hand
// takes it, TOOK, each one anchor keyed by where it first ate. Every bug after
// grows it MEAL.grow and makes it the pet of whoever fed it.
//
// Past CARD_M from her head a crab is its top card (critters.js CRAB_VIEWS), one
// quad lying flat at the body's middle, an instance of the shared litter-card
// pool under the same matrix and grey the body would have had, legs still; once
// the card's picture is baked, the mesh and the pool together hold every live crab.
// ---------------------------------------------------------------------------

import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { keyHash, phraseRand } from '../../sim/score.js'
import { DROP, dropWire, snap } from '../creature-net.js'
import { PropArena } from './prop-arena.js'
import { BOUT_S, FADE_S, CRAB_ANIM_NORMAL, CRAB_ANIM_PARS, CRAB_ANIM_VERTEX, loadCrabAnim, pickIdle, poseWeight, writeAnim } from './crab-anim.js'
import { PhraseTable, ROW_W, TIME_HI, motionSplice } from './gpu-motion.js'
import { getPropClock } from '../../material.js'
import {
  CARD_M, CRAB_VIEWS, CRITTER_GLB, bakeCritterCard, critterCardExtents, glint, loadCritterGlb,
  setCritterAsset, tierTintSplice, tileKey, TileQueue, walkTiles,
} from './critters.js'
import { PERCH_STRIDE } from './rocks.js'
import { taken, TOLERANCE_M } from '../taken.js'
import { MEAL, atMost } from '../eating.js'
import { KEEP_UP, headway } from '../keep-up.js'

export const TILE = 16
export const RADIUS = 40
// How far from a lake's waterline a dry perch may stand.
export const SHORE_M = 5
// A rock under this (metres, its longest extent) is not a perch; the same measure blockTopAt screens on, so a crab's every step stays on metre-plus stone.
export const PERCH_MIN = 1
// Body span in metres at the surface, times up to DEEP_MUL at DEEP_M of water, capped at ROCK_FRACTION of the rock's size -- but never under SIZE_M[0], so a metre of rock carries the smallest crab at nearly a third of its size.
export const SIZE_M = [0.3, 0.5]
export const DEEP_M = 8
export const DEEP_MUL = 2.5
export const ROCK_FRACTION = 0.2
// Crabs per perch: PER_PERCH * (1 + rand * min(PERCH_CAP, r^2)), r the hull radius, rounded at random so a half is a crab on every other rock; a two-metre stone has none or one and a shed-sized one a couple.
export const PER_PERCH = 0.5
const PERCH_CAP = 7
export const MAX = 160
// Far cards drawn at once (litter-cards.js claim); one past it is refused with a warning.
const CARD_CLAIM = 128
// Wet shell: the one roughness the whole crab glints at (critters.js's glint), set by eye near the mean of the Tripo map it replaces.
export const WET_ROUGHNESS = 0.7
// A crab's colour: its shell texture reddened, then washed toward grey by its own `grey` (0..1, `aGrey`), up to GREY of the way. Green and blue are drawn to their mean, WARMTH of their difference kept, so with green over blue no crab is purple.
const GREY = 0.6
const WARMTH = 0.35
const SHELL_FRAGMENT = /* glsl */ `
  {
    float shellMid = ( diffuseColor.g + diffuseColor.b ) * 0.5;
    float shellWarm = ( diffuseColor.g - diffuseColor.b ) * ${(WARMTH / 2).toFixed(4)};
    vec3 shellRed = vec3( diffuseColor.r, shellMid + shellWarm, shellMid - shellWarm );
    diffuseColor.rgb = mix( shellRed, vec3( dot( shellRed, vec3( 1.0 / 3.0 ) ) ), vGrey * ${GREY.toFixed(2)} );
  }`
function shellVary(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aGrey;\nvarying float vGrey;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrey = aGrey;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vGrey;')
    .replace('#include <map_fragment>', `#include <map_fragment>\n${SHELL_FRAGMENT}`)
}
/** The per-channel multiply that takes linear `mean` where SHELL_FRAGMENT would, for a card in the pool, which carries no aGrey. */
export function shellTint(mean, grey, out) {
  if (!(mean.r > 0 && mean.g > 0 && mean.b > 0)) throw new Error(`shellTint: a mean channel is 0 (${mean.r}, ${mean.g}, ${mean.b})`)
  const mid = (mean.g + mean.b) / 2
  const warm = (mean.g - mean.b) * WARMTH / 2
  const k = grey * GREY
  const wash = ((mean.r + mean.g + mean.b) / 3) * k
  return out.setRGB((mean.r * (1 - k) + wash) / mean.r, ((mid + warm) * (1 - k) + wash) / mean.g, ((mid - warm) * (1 - k) + wash) / mean.b)
}
// A perch buffer this size covers a 16 m tile of the densest shore.
const PERCH_BUF = 64
// A crab's life is cut into spells this long on its own grid, each a sit at one spot on its rock and a scuttle to the next. It sits still most of the time: the sit takes PAUSE_S of what the spell has to spare, and the scuttle's pace is a draw from `SPEED` body spans per second, the draw squared so most are a slow, leisurely crawl and a few a dash, and never so brisk that it crosses in under MIN_GO_S.
export const SPELL_S = 32
export const PAUSE_S = [6, 30]
export const SPEED = [0.08, 1.2]
const MIN_GO_S = 0.5
// Tries for a point over stone inside a perch's disc, at the roll and at every spell's turn; the disc is circumscribed, so its corners are air.
const POST_TRIES = 8
// Drawn STRETCH_Y taller than the mesh (which is squashed flat), and sunk SINK of its height into the stone along the normal, so the legs grip the surface instead of tiptoeing on it.
export const STRETCH_Y = 1.25
export const SINK = 0.2
// Frames between a CPU-driven crab's re-reads of its stone's height; how many crabs on marked perches are re-read a frame (see the header) and the seconds a full house of them takes at 72 fps; frames per tile rescan.
export const RESEAT_EVERY = 8
export const RESEAT_CRABS = 10
export const RESEAT_S = MAX / RESEAT_CRABS / 72
const RESCAN_FRAMES = 4
// The sweep re-sorts the crabs into mesh and card when her head has moved SWEEP_M, at every phrase turn, and every SWEEP_S while a far card is walking (a card's drift lasts 0.25 s).
export const SWEEP_M = 0.25
export const SWEEP_S = 0.2
// A go phrase is laid as pieces of GO_PIECE_SPAN of the crab's size, at most GO_PIECES_MAX of them (the row holds 31 phrases; the sits take up to 6).
const GO_PIECE_SPAN = 0.25
const GO_PIECES_MAX = 24
// Phrase kinds in the row.
const PAUSE = 0
const GO = 1
const CPU = 2
// The normal is read from the surface NORMAL_SPAN of the crab's span either side of it; two sides whose rises differ by more than LIP of that are a lip, not a slope (see _slope).
const NORMAL_SPAN = 0.25
const LIP = 2

// A crab she let go of: it scuttles away from the drop over the ground at LOOSE_SPEED sizes a second in LOOSE_LEGS legs a spell -- a second each, so it jinks about once a second -- each leg's line swung off the outward one by up to LOOSE_WOBBLE radians, until it is RADIUS from where it was let go and forgotten. The drop, not her head, is what it runs from: her head is a different point on every client.
export const LOOSE_SPEED = 1.5
const LOOSE_LEGS = 32
const LOOSE_WOBBLE = 1.2
// At `fits` of her full size or under (sized), a rock's crab with her within `m` m comes for her at `speed` body lengths a second, bites for `harm` every `biteS` from its own length off her, and walks back to its spell past twice `m`. Hers alone: the room does not hear it.
export const HUNT = { fits: 0.125, m: 3, speed: 3, harm: 10, biteS: 1 }
// Her bug is eaten by a crab whose body it is within `m` of across the ground and `dy` above or below; the crab grows GROW and follows at PET.speed body lengths a second to PET.m off.
export const EAT = { m: 0.5, dy: 0.5 }
const BUGS = ['spider', 'butterfly', 'grasshopper']
export const GROW = 1.1
export const PET = { m: 1.2, speed: 6 }
export const FED = 'fed'
export const TOOK = 'took'

const between = (rand, [lo, hi]) => lo + (hi - lo) * rand()
const UP = new THREE.Vector3(0, 1, 0)
const _n = new THREE.Vector3()
const _quat = new THREE.Quaternion()
const _yawQ = new THREE.Quaternion()
const _pos = new THREE.Vector3()
const _scl = new THREE.Vector3()
const _mat = new THREE.Matrix4()
const _flat = new THREE.Matrix4()
const _lay = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
const _tint = new THREE.Color()
const _at = { x: 0, y: 0, z: 0, ph: null }
const _P = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, yaw: 0, heading: 0, state: 'pause', speed: 0, vx: 0, vy: 0, vz: 0, until: 0, anim: new Float32Array(4) }

// The body of gpuMotion (gpu-motion.js) for a crab. Phrase texels: A = start, dur, kind, s (a pause: seconds into its bout at the phrase's start; a go: the walk's cycles at it, phase0 in); B = x, y, z, drawn yaw; C = (pause) clip base, frames, seconds, (go) cycles a second, side, 0, and in both w = seconds from the whole pause or leg to this phrase; D = ground normal, w = the whole pause or leg's seconds. A go phrase runs to the next phrase's B and D. Kind CPU hands the mesh's own matrix and aAnim back.
const MOTION_GLSL = /* glsl */ `
  int p = phraseAt( row, n, e );
  vec4 A = texel( row, 1 + 4 * p );
  if ( A.z > 1.5 ) {
    crabAnim = aAnim;
    return instanceMatrix;
  }
  vec4 B = texel( row, 2 + 4 * p );
  vec4 C = texel( row, 3 + 4 * p );
  vec4 D = texel( row, 4 + 4 * p );
  float k = head.z;
  float le = e - A.x;
  vec3 pos = B.xyz;
  vec3 nrm = D.xyz;
  vec2 clip;
  float t;
  if ( A.z > 0.5 ) {
    vec3 to = texel( row, 6 + 4 * p ).xyz;
    vec3 nTo = texel( row, 8 + 4 * p ).xyz;
    float u = A.y > 0.0 ? clamp( le / A.y, 0.0, 1.0 ) : 1.0;
    pos = mix( B.xyz, to, u );
    nrm = normalize( mix( D.xyz, nTo, u ) );
    clip = uCrabWalk;
    t = ( A.w + C.x * le ) * C.y * clip.y;
  } else {
    clip = C.xy;
    t = ( A.w + le ) / C.z * clip.y;
  }
  float we = C.w + le;
  float wu = clamp( min( 1.0, min( we / 0.3, ( D.w - we ) / 0.3 ) ), 0.0, 1.0 );
  t = mod( t, clip.y );
  float f = floor( t );
  crabAnim = vec4( clip.x + f, clip.x + mod( f + 1.0, clip.y ), t - f, wu * wu * ( 3.0 - 2.0 * wu ) );
  vec4 q = normalize( vec4( nrm.z, 0.0, -nrm.x, 1.0 + nrm.y ) );
  float xy = q.x * q.y, xz = q.x * q.z, yz = q.y * q.z, xw = q.x * q.w, yw = q.y * q.w, zw = q.z * q.w;
  float xx = q.x * q.x, yy = q.y * q.y, zz = q.z * q.z;
  mat3 tilt = mat3(
    1.0 - 2.0 * ( yy + zz ), 2.0 * ( xy + zw ), 2.0 * ( xz - yw ),
    2.0 * ( xy - zw ), 1.0 - 2.0 * ( xx + zz ), 2.0 * ( yz + xw ),
    2.0 * ( xz + yw ), 2.0 * ( yz - xw ), 1.0 - 2.0 * ( xx + yy ) );
  float cy = cos( B.w ), sy = sin( B.w );
  mat3 R = tilt * mat3( cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy );
  return mat4( vec4( R[ 0 ] * k, 0.0 ), vec4( R[ 1 ] * ( k * ${STRETCH_Y.toFixed(4)} ), 0.0 ), vec4( R[ 2 ] * k, 0.0 ), vec4( pos - nrm * ( uCrabSink * k ), 1.0 ) );
`

// A perch's identity and its seed come from its quantised origin: the same rock, the same crabs.
const perchKey = (x, z) => Math.round(x * 8) * 0x100000 + Math.round(z * 8)
// The room's key for a crab: its rock, quantised as perchKey is, and its place in the rock's roll. A rolled crab sends nothing -- its whole life is closed form -- and the one thing that goes on the wire under the `cb` prefix is a release.
export const bedKey = (px, pz) => `cb:${Math.round(px * 8)},${Math.round(pz * 8)}`
export const keyOf = (px, pz, k) => `${bedKey(px, pz)}:${k}`
// The key of one let go at (x, z) heading `yaw` rather than rolled by a rock: the drop to the centimetre and the heading to the milliradian, so a peer told the same release plans the same run.
export const dropKey = (x, z, yaw) => `cb@${x.toFixed(2)},${z.toFixed(2)},${Math.round(yaw * 1000)}`
// The crabs' prefix in the room's creature keys (creature-net.js): a release is all they send.
export const PREFIX = 'cb'
function perchSeed(x, z, seed) {
  const qx = Math.round(x * 8) | 0
  const qz = Math.round(z * 8) | 0
  let h = Math.imul(qx, 0x27d4eb2d) ^ Math.imul(qz, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return (h ^ (h >>> 15)) >>> 0
}

export class Crabs {
  /**
   * @param height  V2Height: heightAt, heightAndSlopeAt
   * @param water   WaterSurfaces: lakeLevelAt, lakeShoreDistAt
   * @param opts.rocks   Rocks: perchesInto and blockTopAt(x, z, min, false)
   * @param opts.assets  a parsed asset (critters.js shape) for a gate; the world fetches the GLB
   * @param opts.anim    the parsed crab animation (crab-anim.js) for a gate; the world fetches it
   * @param opts.cards   the shared LitterCards: the far crabs are its instances, one per slot
   * @param opts.harm    (n, why) => her hurt by a crab's bite (HUNT)
   * @param opts.eat     (lure) => whether her hand gives up the bug a crab is eating (hands.js eatLure)
   */
  constructor(scene, height, water, { seed = 1, rocks, assets = null, anim = null, cards = null, harm = null, eat = () => false } = {}) {
    if (!cards || typeof cards.claim !== 'function') throw new Error('Crabs needs the LitterCards its far card is drawn by')
    if (!height || typeof height.heightAt !== 'function' || typeof height.heightAndSlopeAt !== 'function') {
      throw new Error('Crabs needs a height field with heightAt and heightAndSlopeAt')
    }
    if (!water || typeof water.lakeLevelAt !== 'function' || typeof water.lakeShoreDistAt !== 'function') {
      throw new Error('Crabs needs WaterSurfaces, for lakeLevelAt and lakeShoreDistAt')
    }
    if (!rocks || typeof rocks.perchesInto !== 'function' || typeof rocks.blockTopAt !== 'function' || typeof rocks.onMoved !== 'function') {
      throw new Error('Crabs needs Rocks, for perchesInto, blockTopAt and onMoved')
    }
    if (harm !== null && typeof harm !== 'function') throw new Error('Crabs: harm must be a function of (n, why)')
    this.harm = harm
    this.eat = eat
    // Her size, a multiple of her full height (sized).
    this.size = 1
    this.height = height
    this.water = water
    this.rocks = rocks
    this.seed = seed
    // The perches with crabs whose stone has moved since those were last read against it, and the widest perch seen.
    this.stirred = new Set()
    this.perchR = 0
    rocks.onMoved((x, z, reach) => this._stirred(x, z, reach))

    // A wet shell glints: critters.js's glint.
    this.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: WET_ROUGHNESS, metalness: 0 })
    // Each vertex is one bone's (`aBone`); `crabAnim` per instance picks the two texture rows of its clip frame, their blend, and the pose's weight over the bind pose (crab-anim.js): built in the vertex shader from the crab's row, or read from `aAnim` for a CPU row.
    this.table = new PhraseTable(MAX + 1)
    this.uWalk = { value: new THREE.Vector2() }
    this.uSink = { value: 0 }
    this.material.onBeforeCompile = (shader) => {
      if (this.anim === null) throw new Error('Crabs: drawn before its animation landed')
      shader.uniforms.uCrabAnim = { value: this.anim.texture }
      shader.uniforms.uCrabWalk = this.uWalk
      shader.uniforms.uCrabSink = this.uSink
      // Before the crab's own splices, which put their declarations ahead of the motion block.
      motionSplice(shader, this.table, MOTION_GLSL)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${CRAB_ANIM_PARS}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${CRAB_ANIM_NORMAL}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${CRAB_ANIM_VERTEX}`)
      glint(shader)
      shellVary(shader)
      tierTintSplice(shader, 0)
    }
    this.material.customProgramCacheKey = () => 'crabs'
    this.mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), this.material, MAX)
    this.mesh.name = 'v2-crabs'
    this.mesh.count = 0
    // Hidden, not merely empty, until the asset lands: the boot's scene census throws on a visible mesh with no geometry.
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.animAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
    this.animAttr.setUsage(THREE.DynamicDrawUsage)
    this.mesh.geometry.setAttribute('aAnim', this.animAttr)
    // Table row of each instance: a slot's is its id + 1; row 0 is the CPU row a held copy (hands.js defaults every instanced attribute to 0) is drawn by.
    this.rows = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)
    this.rows.setUsage(THREE.DynamicDrawUsage)
    this.mesh.geometry.setAttribute('aRow', this.rows)
    this._cpuRow(0)
    this.anim = null
    this.grey = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)
    this.grey.setUsage(THREE.DynamicDrawUsage)
    this.mesh.geometry.setAttribute('aGrey', this.grey)
    // The far crabs, one litter-card instance per slot (a slot's id is its card's); drawn once the picture is baked, and until then every crab is the mesh.
    const cardBudget = cards.claim('crabs', CARD_CLAIM)
    this.litterCards = cards
    this.cardPicture = -1
    this.cardReady = false
    this.cards = PropArena.over(cards.meshes, MAX, 'v2-crabs-card', { budget: cardBudget })
    for (let i = 0; i < MAX; i++) {
      this.cards.addInstance(0)
      this.cards.setVisibleAt(i, false)
    }
    // The layer toggle flips the group, so it cannot unhide the mesh before its geometry lands.
    this.batch = new THREE.Group()
    this.batch.name = 'v2-crabs'
    this.batch.add(this.mesh)
    scene.add(this.batch)

    this.slots = []
    for (let i = 0; i < MAX; i++) {
      this.slots.push({
        id: i, perch: null, cardOn: false, cardStamp: -1, cardDirty: true,
        // Its key in the room, its grid's offset into SPELL_S, and the world second its grid starts from -- zero for a rolled crab, the drop for a loose one, so a released crab's first spell opens where her hand let it go.
        key: '', offset: 0, epoch: 0,
        // The spot the rock's own roll gave it, which every spell falls back to, and the heading rolled with it.
        seatX: 0, seatZ: 0, seatYaw: 0,
        x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, yaw: 0, side: 1, size: 0.3, grey: 0, speed: 0,
        // The spell planned (_spell), the phrase of it playing -- 'pause' at a spot, 'go' from one spot to another -- and how far into that phrase the pose is. The clip: `phase` the walk's cycles, `phase0` the crab's own offset into every clip (0..1), `still` the seconds into this standstill and `stillSalt` which standstill it is (so it rolls its own idles), `w` the pose's weight (crab-anim.js).
        spell: null, phrase: null, elapsed: 0, state: 'pause', phase: 0, phase0: 0, still: 0, stillSalt: 0, w: 1, depth: 0,
        // The composed instance matrix, rebuilt only while `stale`, for a CPU-driven crab and a card.
        m: new Float32Array(16), stale: true,
        // What its table row holds: the spell `rowSpell` laid as the phrases `laid` from world second `laidStart` ('gpu'), or nothing to draw ('none'); `rowStale` once the stone under the spell moved. `wake` is when the spell phrase playing ends, `poseUntil` until when x, y, z hold; `cardMoving` whether its card is walking on a drift.
        rowKind: 'none', rowSpell: null, rowStale: false, laid: null, laidStart: 0, wake: Infinity, poseUntil: -Infinity, cardMoving: false,
        // Which of its perch's rolled crabs it is, for the taken registry; and, for one she let go of, the drop it runs from -- off any perch, on no rock.
        member: 0, loose: false, drop: null,
        // Off its spell after her (HUNT): { back, bitT } -- `back` once it is walking home -- or null.
        hunt: null,
        // A pet: { by }, its feeder's client id (null hers), and the spot and heading it ate at, which key it.
        pet: null, fedAt: null,
      })
    }
    this.free = this.slots.slice()
    this.loose = []
    this.pets = []
    this.bait = []
    // Perch crabs off their spell after her (HUNT) once she is no longer small enough to start a hunt; the ones the sweep found walking; the slots on the mesh by the GPU, in instance order, and how many.
    this.hunters = new Set()
    this.movers = []
    this.sweepList = new Int32Array(MAX)
    this.gpuCount = 0
    this.tail = 0
    // The slots with a card on, and the CPU-driven ones among them (rewritten and hidden every frame).
    this.cardsOn = new Set()
    this.cpuCards = new Set()
    // Whether every crab is CPU-driven this frame (she is small, or her bug is held at a crab), whether the list of who is drawn how must be redone, the world second and head the last sweep saw, and the next re-read of the stones and the next turn of any phrase.
    this.cpuAll = false
    this.listDirty = true
    this.sweptAt = -Infinity
    this.sweptUnder = true
    this.sweptHead = { x: Infinity, y: Infinity, z: Infinity }
    this.nextWake = -Infinity
    this.cardWalkers = 0
    this.sweepNo = 0
    // The releases owed to the room (pending), and the drop key of every release made here, hers or a peer's, so one heard twice lets one crab go.
    this.outbox = []
    this.drops = new Set()
    // Set while a peer's release is being made here: it is theirs, and is not owed back to the room.
    this.applying = false
    this.tiles = new Map()
    // A TileQueue once main.js hands the tile enters to the build budget; null enters them at once.
    this.later = null
    this.rescan = []
    this.frame = 0
    // The world second the last update posed the crabs at, so place() and release() can seat one without being told it twice.
    this.now = 0
    this.spells = 0
    this.head = { x: 0, z: 0 }
    // Her, as her pets keep up with her (keep-up.js); null and one she leaves RADIUS behind is forgotten.
    this.her = null
    // While she is underground, the cave's apron { x, y, z }, where her pets wait for her; null above ground.
    this.wait = null
    // Whether the last update stepped the crabs under the water too (she was submerged).
    this.under = true
    this.perchBuf = new Float32Array(PERCH_BUF * PERCH_STRIDE)
    // The baked mesh's bounds (setCritterAsset), its unit span and its unit height; the instance scale is size / span.
    this.bounds = null
    this.span = 1
    this.bodyH = 0
    this.loaded = false
    // Perch crabs that found no free slot, and perches whose tile buffer was full.
    this.overflow = 0
    this.saturated = 0

    if (assets) {
      if (!anim) throw new Error('Crabs: an asset needs its anim')
      this.setAsset(assets, anim)
      this.ready = Promise.resolve(true)
    } else {
      this.ready = this.load()
    }
  }

  async load() {
    const [asset, anim] = await Promise.all([loadCritterGlb(CRITTER_GLB.crab), loadCrabAnim()])
    this.setAsset(asset, anim)
    return true
  }

  setAsset(asset, anim) {
    const verts = asset.pos.length / 3
    if (anim.tiers[0].length !== verts) throw new Error(`Crabs: the animation binds ${anim.tiers[0].length} vertices, the mesh has ${verts}`)
    this.anim = anim
    this.mesh.geometry.setAttribute('aBone', new THREE.BufferAttribute(Float32Array.from(anim.tiers[0]), 1))
    this.bounds = setCritterAsset(this.mesh, this.material, asset, 'crabs')
    this.span = this.bounds.span
    this.bodyH = this.bounds.height
    this.uWalk.value.set(anim.walk.base, anim.walk.frames)
    this.uSink.value = SINK * this.bodyH
    // The card lies flat: the top view is the shared quad turned down about X, so the picture's up is -Z, centred at the body's middle height.
    const ext = critterCardExtents(this.bounds)
    this.cardLift = (ext.y0 + ext.y1) / 2
    if (this.cardPicture < 0) {
      this.cardPicture = this.litterCards.addPicture({ kind: 'fixed', cx: 0, cy: 0, hw: ext.hx, hh: ext.hz, creature: true })
      for (let i = 0; i < MAX; i++) this.cards.setLayerShiftAt(i, this.cardPicture)
    }
    this.loaded = true
  }

  /** Photograph the loaded crab onto its card and start drawing the far crabs as cards. Once, after `ready`. */
  bakeCard(renderer) {
    if (!this.loaded) throw new Error('Crabs.bakeCard: the asset has not landed')
    const texture = bakeCritterCard(renderer, this.mesh.geometry, this.material.map, this.bounds, CRAB_VIEWS)
    this.litterCards.setCritterPixels(this.cardPicture, texture.image.data)
    texture.dispose()
    this.setCard()
  }

  /** Start drawing the far crabs (the picture is in the pool). Each card's shell colour is a tint on the picture's mean linear colour, so it is exact for that colour and approximate across the picture. */
  setCard() {
    const px = this.litterCards.pixels(this.cardPicture)
    const mean = { r: 0, g: 0, b: 0 }
    let n = 0
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 128) continue
      _tint.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, THREE.SRGBColorSpace)
      mean.r += _tint.r
      mean.g += _tint.g
      mean.b += _tint.b
      n++
    }
    if (n === 0) throw new Error('Crabs.setCard: the card picture is empty')
    this.cardMean = { r: mean.r / n, g: mean.g / n, b: mean.b / n }
    this.cardReady = true
  }

  /** Draw the whole layer or none of it; the far cards are shared instances, so the batch's `visible` alone would leave them. */
  setShown(shown) {
    this.batch.visible = shown
    this.cards.setShown(shown)
  }

  /** The stone surface a crab may stand on at (x, z), or -Infinity: stone of perch size, proud of the terrain. */
  stoneAt(x, z) {
    const top = this.rocks.blockTopAt(x, z, PERCH_MIN, false)
    if (top === -Infinity) return top
    return top > this.height.heightAt(x, z) + 0.02 ? top : -Infinity
  }

  /** Whether a perch at (x, z) is a crab's: { depth, level } -- how deep the lake is over it and its surface, or depth 0 and level -Infinity on a dry shore perch -- or null. */
  qualify(x, z) {
    const { h, tan } = this.height.heightAndSlopeAt(x, z)
    const level = this.water.lakeLevelAt(x, z)
    if (level !== null && level > h) return { depth: level - h, level }
    if (this.water.lakeShoreDistAt(x, z, SHORE_M, h, tan) < SHORE_M) return { depth: 0, level: -Infinity }
    return null
  }

  _enter(tx, tz) {
    // `live` counts the crabs seated in the tile, so a tile of bare perches is skipped whole each frame.
    const t = { tx, tz, perches: new Map(), live: 0 }
    this._scan(t)
    return t
  }

  /** Add every perch in the tile this tile has not seen. Idempotent, so a rescan costs nothing new. */
  _scan(t) {
    const x0 = t.tx * TILE
    const z0 = t.tz * TILE
    const buf = this.perchBuf
    const n = this.rocks.perchesInto(x0, z0, x0 + TILE, z0 + TILE, buf)
    if (n === PERCH_BUF) this.saturated++
    for (let i = 0; i < n; i++) {
      const o = i * PERCH_STRIDE
      const px = buf[o]
      const pz = buf[o + 2]
      const r = buf[o + 3]
      const rockSize = buf[o + 4]
      const key = perchKey(px, pz)
      if (t.perches.has(key)) continue
      const perch = { x: px, z: pz, r, level: -Infinity, crabs: [] }
      t.perches.set(key, perch)
      if (r > this.perchR) this.perchR = r
      // The rock as a whole must be a perch, not just the stone under one step.
      if (rockSize < PERCH_MIN) continue
      const site = this.qualify(px, pz)
      if (site === null) continue
      const { depth, level } = site
      perch.level = level
      const rand = mulberry32(perchSeed(px, pz, this.seed))
      const want = PER_PERCH * (1 + rand() * Math.min(PERCH_CAP, r * r))
      const count = Math.floor(want) + (rand() < want % 1 ? 1 : 0)
      const mul = 1 + (DEEP_MUL - 1) * Math.min(1, depth / DEEP_M)
      const cap = Math.max(SIZE_M[0], ROCK_FRACTION * rockSize)
      for (let k = 0; k < count; k++) {
        const size = Math.min(between(rand, SIZE_M) * mul, cap)
        const yaw = rand() * Math.PI * 2
        const grey = rand()
        // Up to eight tries for a point over stone inside the hull's disc; the disc is circumscribed, so its corners are air.
        let x = 0, z = 0, y = -Infinity
        for (let a = 0; a < 8 && y === -Infinity; a++) {
          const ang = rand() * Math.PI * 2
          const d = Math.sqrt(rand()) * r * 0.85
          x = px + Math.cos(ang) * d
          z = pz + Math.sin(ang) * d
          y = this.stoneAt(x, z)
        }
        if (y === -Infinity) continue
        const c = this.free.pop()
        if (!c) { this.overflow++; continue }
        const side = rand() < 0.5 ? -1 : 1
        // After every roll of the perch's stream, so one she took leaves the rest of the perch as it grew.
        if (taken.has(`crab${k}`, px, pz)) { this.free.push(c); continue }
        c.perch = perch
        c.member = k
        c.hunt = null
        c.loose = false
        c.drop = null
        c.key = keyOf(px, pz, k)
        c.offset = keyHash(c.key) % SPELL_S
        c.epoch = 0
        c.seatX = x; c.seatZ = z; c.seatYaw = yaw
        c.side = side
        c.size = size
        c.grey = grey
        c.depth = depth
        c.spell = null
        c.phrase = null
        c.state = 'pause'
        c.speed = 0
        c.phase = 0
        c.phase0 = (keyHash(c.key) % 1024) / 1024
        c.still = 0
        c.stillSalt = 0
        c.w = 1
        c.stale = true
        c.rowKind = 'none'
        c.rowSpell = null
        c.rowStale = false
        c.laid = null
        c.poseUntil = -Infinity
        c.cardDirty = true
        this._seat(c, x, y, z, yaw)
        perch.crabs.push(c)
        t.live++
        this.listDirty = true
      }
    }
  }

  _leave(t) {
    for (const p of t.perches.values()) {
      this.stirred.delete(p)
      for (const c of p.crabs) {
        c.perch = null
        this.hunters.delete(c)
        this.free.push(c)
      }
      p.crabs.length = 0
    }
    t.perches.clear()
    t.live = 0
    this.listDirty = true
  }

  /** Hand the tile enters to a BuildScheduler (critters.js TileQueue), each held while her eyes are over RADIUS from it. */
  schedule(scheduler, opts) {
    TileQueue.schedule(this, scheduler, TILE, RADIUS, (tx, tz) => this._enter(tx, tz), opts)
  }

  /** Rebuild every tile around (cx, cz) at world second `now`. Boot, and whenever the ground moves under her. */
  place(cx, cz, now = this.now) {
    if (!Number.isFinite(now)) throw new Error(`Crabs.place: bad world time ${now}`)
    this.now = now
    for (const t of this.tiles.values()) this._leave(t)
    this.tiles.clear()
    if (this.later) this.later.clear()
    for (const c of this.loose) { c.loose = false; c.drop = null; this.free.push(c) }
    this.loose.length = 0
    for (const c of this.pets) { c.pet = null; this.free.push(c) }
    this.pets.length = 0
    // The rescan queue holds tile objects; the ones just left must not be scanned, or their crabs would be seated in a tile nothing draws and never freed.
    this.rescan = []
    this.listDirty = true
    this.overflow = 0
    this.saturated = 0
    this.head.x = cx
    this.head.z = cz
    walkTiles(this.tiles, cx, cz, TILE, RADIUS, (tx, tz) => this._enter(tx, tz), (t) => this._leave(t))
  }

  get stats() {
    let perches = 0
    for (const t of this.tiles.values()) perches += t.perches.size
    return { alive: MAX - this.free.length, tiles: this.tiles.size, perches, loose: this.loose.length, spells: this.spells, overflow: this.overflow, saturated: this.saturated }
  }

  /**
   * Every crab stepped this frame, for the ear (audio/ambience.js): the slots
   * themselves, with x, y, z, size and speed on them, `speed > 0` meaning it is
   * scuttling. A hidden layer is frozen and lists nothing, and while she is
   * above the water the crabs under it are not stepped and not listed.
   */
  bodies(into) {
    if (!this.batch.visible) return into
    this._refreshMovers()
    for (const t of this.tiles.values()) {
      for (const p of t.perches.values()) {
        for (const c of p.crabs) if (this.under || c.y >= p.level) into.push(c)
      }
    }
    for (const c of this.loose) into.push(c)
    for (const c of this.pets) into.push(c)
    return into
  }

  /** Whether `c`, of an earlier bodies(), would be in one now; its place and speed are this frame's after (ambience.js _listed). */
  heard(c) {
    if (!this.batch.visible) return false
    if (c.perch === null) return c.loose || c.pet !== null
    if (!this.under && c.y < c.perch.level) return false
    if (c.state === 'go' && c.hunt === null && c.laid !== null) this._at(c, this.now)
    return true
  }

  /**
   * The drawn crab nearest a hand at (x, y, z) whose body -- a ball of its own
   * size -- is within `reach` metres, and smaller than `maxSize`: `{ dist, c,
   * size }` for take(), or null. A crab under its lake is not drawn while her
   * head is out of the water, and is not offered. For hands.js.
   */
  pickAt(x, y, z, reach, maxSize) {
    if (!this.batch.visible) return null
    this._refreshMovers()
    let best = null
    let bestD = reach
    const consider = (c) => {
      if (c.size >= maxSize) return
      const d = Math.hypot(c.x - x, c.y - y, c.z - z) - c.size * 0.5
      if (d < bestD) {
        bestD = d
        best = { dist: Math.max(0, d), c, size: c.size, x: c.x, y: c.y, z: c.z }
      }
    }
    for (const t of this.tiles.values()) {
      if (t.live === 0) continue
      for (const p of t.perches.values()) {
        for (const c of p.crabs) if (this.under || c.y >= p.level) consider(c)
      }
    }
    for (const c of this.loose) consider(c)
    for (const c of this.pets) consider(c)
    return best
  }

  /**
   * Take the crab of a pickAt() hit off its stone: its slot goes back to the
   * pool, its place on its perch is recorded so the perch never regrows it,
   * and what the hand holds is returned as a record for hands.js -- the
   * shared geometry and material, the legs at rest, its grey, its scale. Only
   * a crab under `stowMax` metres may go in the backpack.
   */
  take(hit, stowMax) {
    const c = hit.c
    if (c.loose) {
      const i = this.loose.indexOf(c)
      if (i < 0) throw new Error(`Crabs.take: loose slot ${c.id} is not in the loose list`)
      this.loose.splice(i, 1)
      c.loose = false
      c.drop = null
    } else if (c.pet !== null) {
      this._tellPet(c, TOOK, this.now, null)
      this._unpet(c)
    } else {
      this._unperch(c)
    }
    this.free.push(c)
    const k = c.size / this.span
    return {
      kind: 'crab',
      name: 'crab',
      size: c.size,
      geometry: this.mesh.geometry,
      material: this.material,
      attrs: { aAnim: [0, 0, 0, 0], aGrey: [c.grey] },
      color: null,
      scale: [k, k * STRETCH_Y, k],
      stowable: c.size < stowMax,
    }
  }

  /** Crab `c` off its perch, for good: the perch's place recorded so it never regrows it. */
  _unperch(c) {
    const perch = c.perch
    if (!perch) throw new Error(`Crabs: slot ${c.id} has no perch`)
    const i = perch.crabs.indexOf(c)
    if (i < 0) throw new Error(`Crabs: slot ${c.id} is not on its perch`)
    if (!taken.has(`crab${c.member}`, perch.x, perch.z)) taken.add(`crab${c.member}`, perch.x, perch.z)
    perch.crabs.splice(i, 1)
    c.perch = null
    c.hunt = null
    this.hunters.delete(c)
    this.listDirty = true
    for (const t of this.tiles.values()) if (t.perches.get(perchKey(perch.x, perch.z)) === perch) { t.live--; break }
  }

  /** Pet `c` off the pets list, its slot the caller's to free or reuse. */
  _unpet(c) {
    const i = this.pets.indexOf(c)
    if (i < 0) throw new Error(`Crabs: pet slot ${c.id} is not in the pets list`)
    this.pets.splice(i, 1)
    c.pet = null
    c.fedAt = null
    this.listDirty = true
  }

  /**
   * Crab `c` ate the bug in the hand of `by` (null hers) on second `now`, at
   * `at` facing `at.yaw` (by default where it is): off its rock or its run,
   * grown by GROW, that one's pet. A loose one's run, told to the room, ends
   * on every client. A pet already grows MEAL.grow and keeps the key of where
   * it first ate.
   */
  _feed(c, by, now, at = null) {
    if (c.pet !== null) {
      c.size *= 1 + MEAL.grow
      c.pet = { by }
      if (by === null) this._tellPet(c, FED, now, null)
      return
    }
    const drop = c.drop
    if (c.loose) {
      this.loose.splice(this.loose.indexOf(c), 1)
      c.loose = false
      c.drop = null
    } else if (c.perch !== null) {
      // Its place and clip are the CPU's from here, so read them off the spell as it stands.
      this._play(c, now)
      this._unperch(c)
    }
    if (at === null) at = { x: snap(c.x), z: snap(c.z), yaw: snap(c.yaw) }
    c.size *= GROW
    c.pet = { by }
    c.way = headway()
    c.fedAt = at
    c.hunt = null
    c.spell = null
    c.key = dropKey(at.x, at.z, at.yaw)
    c.stale = true
    this.drops.add(c.key)
    this.pets.push(c)
    if (by === null) this._tellPet(c, FED, now, drop)
  }

  /** Her bug in `bait` at a drawn crab's body (EAT): eaten, if her hand gives it up, and the crab fed. */
  _bite(bait, now) {
    this._refreshMovers()
    for (const l of bait) {
      let best = null
      let bestD = EAT.m
      const consider = (c) => {
        const d = Math.hypot(c.x - l.x, c.z - l.z) - c.size * 0.5
        if (d < bestD && Math.abs(c.y - l.y) <= EAT.dy) { bestD = d; best = c }
      }
      for (const t of this.tiles.values()) {
        if (t.live === 0) continue
        for (const p of t.perches.values()) for (const c of p.crabs) if (this.under || c.y >= p.level) consider(c)
      }
      for (const c of this.loose) consider(c)
      for (const c of this.pets) consider(c)
      if (best !== null && this.eat(l)) this._feed(best, null, now)
    }
  }

  /** Pet `c` to the room as one anchor in `mode`: `[wire, T, x, y, z, yaw, 0, mode, by, size, grey, dropX, dropZ, dropYaw]`, keyed by the spot it ate at, with the run of a loose one it was. */
  _tellPet(c, mode, T, drop) {
    if (this.applying) return
    const a = c.fedAt
    this.outbox.push([dropWire(PREFIX, c.key), snap(T), a.x, snap(c.y), a.z, a.yaw, 0, mode, null, snap(c.size), snap(c.grey), drop ? drop.x : null, drop ? drop.z : null, drop ? drop.yaw : null])
  }

  /**
   * A peer took the crab named by `crab<member>` off the perch at (x, z): take
   * it here too, drawn or not, and record the place. True when a resident
   * tile has that perch with that member; a loose crab is nobody's to evict.
   * For hands-net.js.
   */
  evict(key, x, z) {
    if (!key.startsWith('crab')) return false
    for (const t of this.tiles.values()) {
      for (const p of t.perches.values()) {
        if (Math.abs(p.x - x) >= TOLERANCE_M || Math.abs(p.z - z) >= TOLERANCE_M) continue
        for (const c of p.crabs) {
          if (`crab${c.member}` !== key) continue
          this.take({ dist: 0, c, size: c.size }, Infinity)
          return true
        }
      }
    }
    return false
  }

  /** The geometry and material a packed crab record is drawn with, or null until the asset lands. For hands.js. */
  dress(slot) {
    if (slot.kind !== 'crab') throw new Error(`Crabs.dress: not a crab, ${slot.kind}`)
    if (!this.loaded) return null
    return { geometry: this.mesh.geometry, material: this.material }
  }

  /**
   * Let a taken crab go at (x, _, z): it lands on whatever is under it there,
   * stone or ground, and scuttles away from the drop until it is RADIUS out.
   * False only when the pool is empty, and hands.js drops it as a thing.
   *
   * Its key is the drop point to the centimetre and the heading her hand gave
   * it, and its grid opens on the second it was let go, so two clients told
   * the same release watch it run the same way. The drop is owed to the room
   * (pending), which is the only way the other client is told of it at all.
   */
  release(rec, x, y, z, head, now = this.now) {
    if (rec.kind !== 'crab') throw new Error(`Crabs.release: not a crab, ${rec.kind}`)
    x = snap(x); y = snap(y); z = snap(z)
    const hx = snap(head.x), hz = snap(head.z)
    const c = this.free.pop()
    if (!c) { this.overflow++; return false }
    const yaw = Math.atan2(x - hx, z - hz)
    c.perch = null
    c.loose = true
    c.member = -1
    c.key = dropKey(x, z, yaw)
    c.offset = keyHash(c.key) % SPELL_S
    c.epoch = now - c.offset
    c.drop = { x, z, yaw }
    c.size = rec.size
    c.grey = rec.attrs.aGrey[0]
    c.side = 1
    c.depth = 0
    c.spell = null
    c.phrase = null
    c.state = 'go'
    c.speed = LOOSE_SPEED
    c.phase = 0
    c.phase0 = (keyHash(c.key) % 1024) / 1024
    c.still = 0
    c.stillSalt = 0
    c.w = 1
    c.stale = true
    this._play(c, now)
    this.loose.push(c)
    this._owe(c.key, now, x, y, z, yaw, hx, hz, c.size, c.grey)
    return true
  }

  /** A crab let go here goes to the room as one anchor in mode DROP; one heard from the room is only remembered, so it is not sent back. */
  _owe(key, T, x, y, z, yaw, hx, hz, size, grey) {
    this.drops.add(key)
    if (this.applying) return
    this.outbox.push([dropWire(PREFIX, key), T, x, y, z, yaw, 0, DROP, null, hx, hz, size, grey])
  }

  /** The releases this client owes the room since the last call, moved into `into`. For creature-net.js. */
  pending(into = []) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
    return into
  }

  /**
   * A crab a peer let go: released here at the spot and the second their hand
   * did, dressed as theirs is, so both watch the one crab run the one way. A
   * drop already made here -- this client's own, come back on a fresh welcome
   * -- is nothing. Where no tile is resident it is refused, and this client
   * never sees that crab. For creature-net.js.
   */
  apply(anchor, now) {
    const [, T, x, y, z, yaw, , mode, by] = anchor
    if (by === null) return
    if (mode === FED || mode === TOOK) return this._applyPet(anchor, now)
    const [, , , , , , , , , hx, hz, size, grey] = anchor
    if (mode !== DROP) throw new Error(`Crabs: no anchor mode ${mode}`)
    if (![T, x, y, z, yaw, hx, hz, size, grey].every(Number.isFinite)) throw new Error(`Crabs: a drop short of its numbers: ${JSON.stringify(anchor)}`)
    if (this.drops.has(dropKey(x, z, yaw))) return
    this.applying = true
    try {
      this.release({ kind: 'crab', size, attrs: { aGrey: [grey] } }, x, y, z, { x: hx, y, z: hz }, T)
    } finally {
      this.applying = false
    }
  }

  /** A peer's pet: fed (FED) where it ate, its loose run if it had one ended here too, and following them; or taken (TOOK). Its perch hears of it through the taken registry. */
  _applyPet(anchor, now) {
    if (anchor.length !== 14) throw new Error(`Crabs: a pet anchor of ${anchor.length} fields, not 14: ${JSON.stringify(anchor)}`)
    const [, T, x, y, z, yaw, , mode, by, size, grey, dx, dz, dyaw] = anchor
    if (![T, x, y, z, yaw, size, grey].every(Number.isFinite)) throw new Error(`Crabs: a pet anchor short of its numbers: ${JSON.stringify(anchor)}`)
    const key = dropKey(x, z, yaw)
    const pet = this.pets.find((c) => c.key === key)
    if (mode === TOOK) {
      if (pet !== undefined) { this._unpet(pet); this.free.push(pet) }
      return
    }
    if (pet !== undefined) {
      pet.pet = { by }
      pet.size = size
      return
    }
    if (this.drops.has(key)) return
    let c = dx === null ? undefined : this.loose.find((l) => l.key === dropKey(dx, dz, dyaw))
    if (c === undefined) {
      c = this.free.pop()
      if (!c) { this.overflow++; return }
      Object.assign(c, { perch: null, loose: false, drop: null, member: -1, side: 1, depth: 0, phrase: null, hunt: null, size: size / GROW, grey })
      const s = this._looseSpot(c, x, z, yaw)
      this._seat(c, s.x, s.y, s.z, yaw, s.stone)
    }
    this.applying = true
    try {
      this._feed(c, by, T, { x, z, yaw })
    } finally {
      this.applying = false
    }
    c.size = size
  }

  /** A spot on the ground at (x, z): stone where a rock stands proud, else the field, with the surface's normal there. */
  _looseSpot(c, x, z, yaw) {
    const { h, gx, gz } = this.height.heightAndSlopeAt(x, z)
    const top = this.stoneAt(x, z)
    if (top > h) return { x, y: top, z, yaw, stone: true }
    _n.set(-gx, 1, -gz).normalize()
    return { x, y: h, z, yaw, stone: false, nx: _n.x, ny: _n.y, nz: _n.z }
  }

  /**
   * The stone's normal under a crab, from the surface NORMAL_SPAN either side of
   * it along X and Z. Where the two sides of an axis disagree -- one falls off
   * the stone, or the crab stands at the lip of a drop -- the side whose surface
   * runs on from the crab's own seat is used alone, so a crab at the top of a
   * face stands on the top and a crab on the face clings to it. Straight up
   * only where the stone is gone on both sides.
   */
  _normal(c, onStone = true) {
    this._normalAt(c.x, c.y, c.z, c.size, onStone, _n)
    c.nx = _n.x; c.ny = _n.y; c.nz = _n.z
  }

  /** `_normal` for a crab of `size` standing at (x, y, z), into `out`. */
  _normalAt(x, y, z, size, onStone, out) {
    // Off the rocks -- a crab she let go of, running over the ground -- the field's own slope is the surface.
    if (!onStone) {
      const { gx, gz } = this.height.heightAndSlopeAt(x, z)
      return out.set(-gx, 1, -gz).normalize()
    }
    const e = size * NORMAL_SPAN
    const sx = this._slope(this.stoneAt(x - e, z), y, this.stoneAt(x + e, z), e)
    const sz = this._slope(this.stoneAt(x, z - e), y, this.stoneAt(x, z + e), e)
    return out.set(-sx, 1, -sz).normalize()
  }

  /** Seat `c` at (x, y, z) facing `yaw`, on the normal of whatever it stands on there. */
  _seat(c, x, y, z, yaw, onStone = true) {
    c.x = x; c.y = y; c.z = z
    c.yaw = yaw
    this._normal(c, onStone)
    c.stale = true
  }

  /** The surface's rise per metre along one axis from the samples `a` and `b` a distance `e` either side of the seat height `y`; -Infinity is no stone. */
  _slope(a, y, b, e) {
    const da = a === -Infinity ? null : y - a
    const db = b === -Infinity ? null : b - y
    if (da !== null && db !== null) {
      if (Math.abs(da - db) <= LIP * e) return (da + db) / (2 * e)
      return (Math.abs(da) <= Math.abs(db) ? da : db) / e
    }
    if (da !== null) return da / e
    if (db !== null) return db / e
    return 0
  }

  // --- the plan -----------------------------------------------------------------

  /**
   * Where crab `c` stands at the turn of its spell `seg`: a point over stone
   * inside its rock's disc rolled from its key and `seg` alone, its own seed
   * spot when POST_TRIES find none. A pure function of the key and the spell,
   * so every client has the same one.
   */
  _spot(c, seg) {
    const rand = phraseRand(c.key, seg, 0)
    const p = c.perch
    for (let k = 0; k < POST_TRIES; k++) {
      const a = rand() * Math.PI * 2
      const d = Math.sqrt(rand()) * p.r * 0.85
      const x = p.x + Math.cos(a) * d
      const z = p.z + Math.sin(a) * d
      const y = this.stoneAt(x, z)
      if (y !== -Infinity) return { x, y, z, stone: true }
    }
    return { x: c.seatX, y: this.stoneAt(c.seatX, c.seatZ), z: c.seatZ, stone: true }
  }

  /**
   * Where a loose crab stands after `k` legs of its run: from the drop, a leg
   * a spell's LOOSE_LEGS'th long each, the first along the heading her hand
   * gave it and each after it outward from the drop swung by up to
   * LOOSE_WOBBLE. Walked from the drop every time rather than carried
   * forward, so it is a pure function of the key and `k`; a run is over inside
   * a handful of spells, since it is forgotten past RADIUS.
   */
  _leg(c, k) {
    let x = c.drop.x, z = c.drop.z, yaw = c.drop.yaw
    const d = LOOSE_SPEED * c.size * (SPELL_S / LOOSE_LEGS)
    for (let i = 0; i < k; i++) {
      if (i > 0) yaw = Math.atan2(x - c.drop.x, z - c.drop.z) + (phraseRand(c.key, i, 2)() - 0.5) * LOOSE_WOBBLE
      x += Math.sin(yaw) * d
      z += Math.cos(yaw) * d
    }
    return this._looseSpot(c, x, z, yaw)
  }

  /** The phrases' start offsets, and the list returned. */
  static _starts(phrases) {
    let t = 0
    for (const ph of phrases) { ph.start = t; t += ph.dur }
    return phrases
  }

  /**
   * Spell `seg` of crab `c`: `{ seg, start, phrases }`, a sit at its spot at
   * the turn, the scuttle to its spot at the next, and the sit that fills the
   * spell out there. Every term is rolled from the key and `seg` alone, never
   * from the spell before, so a client meeting a crab mid-spell plans that
   * spell by itself and lands on the same poses as one that has watched all
   * along (_notes/creature-sync.md).
   *
   * A loose one has no rock: its spell is the LOOSE_LEGS legs of its run, and
   * it is null once the run is RADIUS from the drop and the crab is forgotten.
   */
  _spell(c, seg) {
    const start = seg * SPELL_S + c.offset + c.epoch
    if (c.drop) {
      const legs = []
      let from = this._leg(c, seg * LOOSE_LEGS)
      if (Math.hypot(from.x - c.drop.x, from.z - c.drop.z) > RADIUS) return null
      for (let i = 1; i <= LOOSE_LEGS; i++) {
        const to = this._leg(c, seg * LOOSE_LEGS + i)
        legs.push({ kind: 'go', dur: SPELL_S / LOOSE_LEGS, from, to, speed: LOOSE_SPEED })
        from = to
      }
      return { seg, start, phrases: Crabs._starts(legs) }
    }
    const a = this._spot(c, seg)
    const b = this._spot(c, seg + 1)
    const yawIn = this._facing(this._spot(c, seg - 1), a, c.seatYaw)
    const dist = Math.hypot(b.x - a.x, b.z - a.z)
    const one = [{ kind: 'pause', dur: SPELL_S, at: a, yaw: yawIn }]
    if (dist < 1e-9 || a.y === -Infinity || b.y === -Infinity) return { seg, start, phrases: Crabs._starts(one) }
    const rand = phraseRand(c.key, seg, 1)
    const want = SPEED[0] + (SPEED[1] - SPEED[0]) * rand() ** 2
    const dur = Math.min(Math.max(MIN_GO_S, dist / (want * c.size)), SPELL_S * 0.9)
    // The pace it crosses at, which is the rolled one except where the spell is too short for that: what the ear is told, and what the legs wave to.
    const speed = dist / (dur * c.size)
    const spare = SPELL_S - dur
    const open = Math.min(between(rand, PAUSE_S), spare)
    const yawOut = this._facing(a, b, yawIn)
    return {
      seg,
      start,
      phrases: Crabs._starts([
        { kind: 'pause', dur: open, at: a, yaw: yawIn },
        { kind: 'go', dur, from: a, to: b, speed, yaw: yawOut },
        { kind: 'pause', dur: spare - open, at: b, yaw: yawOut },
      ]),
    }
  }

  /** The heading a crab travelling from `from` to `to` faces, `fallback` where the two are one point. */
  _facing(from, to, fallback) {
    const dx = to.x - from.x, dz = to.z - from.z
    return Math.hypot(dx, dz) < 1e-9 ? fallback : Math.atan2(dx, dz)
  }

  /** The phrase of `phrases` playing `e` seconds in, the last one past the end. */
  static _phraseAt(phrases, e) {
    let i = phrases.length - 1
    while (i > 0 && phrases[i].start > e) i--
    return phrases[i]
  }

  /**
   * Crab `c` posed `e` seconds into phrase `ph`: sat on its spot, or along the
   * line between two of them at the pace the spell rolled, its walk at the
   * cadence of the ground it has covered.
   */
  _pose(c, ph, e) {
    if (ph.kind === 'pause') {
      c.state = 'pause'
      c.speed = 0
      c.still = e
      c.stillSalt = c.spell.seg * 4 + c.spell.phrases.indexOf(ph)
      c.w = poseWeight(e, ph.dur)
      if (c.x === ph.at.x && c.z === ph.at.z && c.yaw === ph.yaw) return
      this._seat(c, ph.at.x, ph.at.y, ph.at.z, ph.yaw, ph.at.stone)
      return
    }
    const u = ph.dur > 0 ? Math.min(1, e / ph.dur) : 1
    const { from, to } = ph
    c.state = 'go'
    c.speed = ph.speed
    // A loose crab's legs are one run, so it never fades between them.
    c.w = c.drop ? 1 : poseWeight(e, ph.dur)
    const x = from.x + (to.x - from.x) * u
    const z = from.z + (to.z - from.z) * u
    // The stone under the line, where there is any: a rock's disc is circumscribed, so a line across it can cross air, and there the two ends' own heights carry it.
    const top = this.stoneAt(x, z)
    const y = top === -Infinity ? from.y + (to.y - from.y) * u : top
    c.phase = this._cycles(c, Math.hypot(to.x - from.x, to.z - from.z) * u)
    this._seat(c, x, y, z, ph.yaw ?? this._facing(from, to, c.yaw), top !== -Infinity)
  }

  /** Plan the spell `c` is in at world second `now` if it is not holding it; false once a loose crab's run is over. */
  _ensureSpell(c, now) {
    if (c.spell === null || now < c.spell.start || now >= c.spell.start + SPELL_S) {
      const spell = this._spell(c, Math.floor((now - c.epoch - c.offset) / SPELL_S))
      if (spell === null) return false
      c.spell = spell
      this.spells++
    }
    return true
  }

  /** Pose `c` at world second `now`, planning the spell it falls in; false once a loose crab's run is over. */
  _play(c, now) {
    if (!this._ensureSpell(c, now)) return false
    const e = now - c.spell.start
    const ph = Crabs._phraseAt(c.spell.phrases, e)
    c.phrase = ph
    c.elapsed = e - ph.start
    this._pose(c, ph, c.elapsed)
    return true
  }

  // --- the GPU plan -------------------------------------------------------------

  /** Row `row` as the CPU's: the mesh's own matrix and aAnim, which a held copy (hands.js defaults every instanced attribute to 0) and a pet, hunter or loose crab are drawn by. */
  _cpuRow(row) {
    this.table.write(row, 0, 1, [{ kind: CPU, start: 0, dur: 1, apex: 0, yaw: 0, a: { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 }, b: null }])
  }

  /** A spot with the stone's normal under it, as a row holds it. */
  _anchor(x, y, z, size, onStone) {
    this._normalAt(x, y, z, size, onStone, _n)
    return { x, y, z, nx: _n.x, ny: _n.y, nz: _n.z }
  }

  /**
   * Lay `c`'s spell into its table row: each sit as pause phrases cut at the idle bouts (the clip each bout
   * plays is rolled here), each scuttle as go phrases of GO_PIECE_SPAN of its size with the stone's height
   * and normal sampled at every cut; a go phrase runs to the next phrase's spot. A spell with a spot off the
   * stone has nothing to draw.
   */
  _layRow(c) {
    const spell = c.spell
    const row = c.id + 1
    const out = []
    const turn = c.side < 0 ? Math.PI : 0
    const s0 = c.phase0 * BOUT_S
    let blind = false
    for (let i = 0; i < spell.phrases.length; i++) {
      const ph = spell.phrases[i]
      const until = ph.start + ph.dur
      if (ph.kind === 'pause') {
        if (ph.at.y === -Infinity) { blind = true; break }
        const a = this._anchor(ph.at.x, ph.at.y, ph.at.z, c.size, true)
        const salt = spell.seg * 4 + i
        let t = 0
        do {
          const s = s0 + t
          const bout = Math.floor(s / BOUT_S + 1e-9)
          const len = Math.min(ph.dur - t, (bout + 1) * BOUT_S - s)
          const clip = pickIdle(this.anim, c.key, salt, bout)
          out.push({ kind: PAUSE, start: ph.start + t, dur: len, apex: Math.max(0, s - bout * BOUT_S), yaw: ph.yaw + turn, heading: ph.yaw, speed: 0, until, a, c: [clip.base, clip.frames, clip.seconds, t], dw: ph.dur })
          t += len
        } while (t < ph.dur - 1e-9)
        continue
      }
      const { from, to } = ph
      const dist = Math.hypot(to.x - from.x, to.z - from.z)
      const K = Math.min(GO_PIECES_MAX, Math.max(1, Math.ceil(dist / (c.size * GO_PIECE_SPAN))))
      const dt = ph.dur / K
      const rate = this._cycles(c, dist) / ph.dur
      for (let j = 0; j < K; j++) {
        const u = j / K
        const x = from.x + (to.x - from.x) * u
        const z = from.z + (to.z - from.z) * u
        const top = j === 0 ? from.y : this.stoneAt(x, z)
        const y = top === -Infinity ? from.y + (to.y - from.y) * u : top
        out.push({ kind: GO, start: ph.start + j * dt, dur: dt, apex: c.phase0 + rate * j * dt, yaw: ph.yaw + turn, heading: ph.yaw, speed: ph.speed, until, a: this._anchor(x, y, z, c.size, top !== -Infinity), c: [rate, c.side, 0, j * dt], dw: ph.dur })
      }
    }
    c.rowSpell = spell
    c.rowStale = false
    c.poseUntil = -Infinity
    c.cardDirty = true
    if (blind) {
      c.rowKind = 'none'
      c.laid = null
      this.table.clear(row)
      return
    }
    c.rowKind = 'gpu'
    c.laid = out
    c.laidStart = spell.start
    this.table.write(row, spell.start, c.size / this.span, out)
  }

  /**
   * The pose a laid crab has at world second `now`, into `P`: the arithmetic of MOTION_GLSL, so the gate can
   * hold the GPU's crab to the CPU's. `P.yaw` is the drawn heading, `P.heading` the crab's own; `P.anim` is
   * its crabAnim; (vx, vy, vz) is the phrase's velocity in m/s; `P.until` the spell second its spell phrase ends.
   */
  poseAt(c, now, P) {
    const laid = c.laid
    const e = now - c.laidStart
    let p = laid.length - 1
    while (p > 0 && laid[p].start > e) p--
    const ph = laid[p]
    const le = e - ph.start
    const a = ph.a
    let x = a.x, y = a.y, z = a.z, nx = a.nx, ny = a.ny, nz = a.nz
    let vx = 0, vy = 0, vz = 0
    let base, frames, t
    if (ph.kind === GO) {
      const to = laid[p + 1].a
      const u = ph.dur > 0 ? Math.min(1, Math.max(0, le / ph.dur)) : 1
      x = a.x + (to.x - a.x) * u
      y = a.y + (to.y - a.y) * u
      z = a.z + (to.z - a.z) * u
      nx = a.nx + (to.nx - a.nx) * u
      ny = a.ny + (to.ny - a.ny) * u
      nz = a.nz + (to.nz - a.nz) * u
      const l = Math.hypot(nx, ny, nz)
      nx /= l; ny /= l; nz /= l
      if (ph.dur > 0) { vx = (to.x - a.x) / ph.dur; vy = (to.y - a.y) / ph.dur; vz = (to.z - a.z) / ph.dur }
      base = this.anim.walk.base
      frames = this.anim.walk.frames
      t = (ph.apex + ph.c[0] * le) * ph.c[1] * frames
    } else {
      base = ph.c[0]
      frames = ph.c[1]
      t = ((ph.apex + le) / ph.c[2]) * frames
    }
    const we = ph.c[3] + le
    const wu = Math.max(0, Math.min(1, we / FADE_S, (ph.dw - we) / FADE_S))
    t = ((t % frames) + frames) % frames
    const f = Math.floor(t)
    P.x = x; P.y = y; P.z = z; P.nx = nx; P.ny = ny; P.nz = nz
    P.yaw = ph.yaw
    P.heading = ph.heading
    P.state = ph.kind === GO ? 'go' : 'pause'
    P.speed = ph.speed
    P.vx = vx; P.vy = vy; P.vz = vz
    P.until = ph.until
    P.anim[0] = base + f
    P.anim[1] = base + ((f + 1) % frames)
    P.anim[2] = t - f
    P.anim[3] = wu * wu * (3 - 2 * wu)
    return P
  }

  /** Read `c`'s place and heading off its laid row at world second `now` into the slot, and note when its phrase turns. */
  _at(c, now) {
    const P = this.poseAt(c, now, _P)
    c.x = P.x; c.y = P.y; c.z = P.z
    c.nx = P.nx; c.ny = P.ny; c.nz = P.nz
    c.yaw = P.heading
    c.state = P.state
    c.speed = P.speed
    c.wake = c.laidStart + P.until
    c.poseUntil = P.state === 'go' ? -Infinity : c.wake
    return P
  }

  /** The walkers the last sweep found, read at the room's clock now: for the ear, a hand and a bite, which want where a crab is and not where it was. */
  _refreshMovers() {
    for (const c of this.movers) {
      if (c.perch === null || c.hunt !== null || c.laid === null) continue
      this._at(c, this.now)
    }
  }

  /** The instance matrix of a crab of `size` at (x, y, z) on the normal (nx, ny, nz), drawn facing `yaw`, into `out`. */
  _compose(x, y, z, nx, ny, nz, yaw, size, out) {
    const k = size / this.span
    const sink = SINK * this.bodyH * k
    _pos.set(x - nx * sink, y - ny * sink, z - nz * sink)
    _n.set(nx, ny, nz)
    _quat.setFromUnitVectors(UP, _n).multiply(_yawQ.setFromAxisAngle(UP, yaw))
    _scl.set(k, k * STRETCH_Y, k)
    _mat.compose(_pos, _quat, _scl).toArray(out)
  }

  /** A rock within `reach` of (x, z) has come, gone or moved (Rocks.onMoved): mark the perches its disc touches that have crabs. */
  _stirred(x, z, reach) {
    const far = reach + this.perchR
    const tx1 = Math.floor((x + far) / TILE), tz1 = Math.floor((z + far) / TILE)
    for (let tx = Math.floor((x - far) / TILE); tx <= tx1; tx++) {
      for (let tz = Math.floor((z - far) / TILE); tz <= tz1; tz++) {
        const t = this.tiles.get(tileKey(tx, tz))
        if (t === undefined || t.live === 0) continue
        for (const p of t.perches.values()) {
          if (p.crabs.length > 0 && Math.hypot(p.x - x, p.z - z) < p.r + reach) this.stirred.add(p)
        }
      }
    }
  }

  /** Re-read the stone under the next pause of each spell (the one it sits at, or is walking to) on the marked perches, RESEAT_CRABS or so a frame; a spell whose stone moved is planned again and laid at the next sweep. */
  _reseat(now) {
    let left = RESEAT_CRABS
    for (const p of this.stirred) {
      if (left <= 0) return
      left -= p.crabs.length
      this.stirred.delete(p)
      for (const c of p.crabs) {
        // One with no spell, or past its end, is about to plan one off the stone as it is.
        if (c.spell === null || now < c.spell.start || now >= c.spell.start + SPELL_S) continue
        const phrases = c.spell.phrases
        let i = phrases.indexOf(Crabs._phraseAt(phrases, now - c.spell.start))
        while (i < phrases.length && phrases[i].kind !== 'pause') i++
        if (i === phrases.length) continue
        const { at } = phrases[i]
        const top = this.stoneAt(at.x, at.z)
        if (top === -Infinity || top === at.y) continue
        c.spell = null
        c.rowStale = true
        this.nextWake = -Infinity
      }
    }
  }

  /**
   * Re-sort the perch crabs into the mesh (drawn by the GPU off their rows), the cards and nothing, at world
   * second `now` with her head at (hx, hy, hz): lay the rows whose spell turned, read where each crab is, and
   * write each far card that is moving or has changed.
   */
  _sweep(hx, hy, hz, now, under) {
    this.sweepNo++
    this.sweptAt = now
    this.sweptUnder = under
    this.sweptHead.x = hx; this.sweptHead.y = hy; this.sweptHead.z = hz
    this.movers.length = 0
    const card2 = this.cardReady ? CARD_M * CARD_M : Infinity
    const list = this.sweepList
    let n = 0
    let walkers = 0
    let wake = Infinity
    if (!this.cpuAll) {
      for (const t of this.tiles.values()) {
        if (t.live === 0) continue
        for (const p of t.perches.values()) {
          for (const c of p.crabs) {
            if (c.hunt !== null) continue
            if (!this._ensureSpell(c, now)) throw new Error(`Crabs: perch crab ${c.key} has no spell`)
            if (c.rowSpell !== c.spell || c.rowStale) this._layRow(c)
            if (c.rowKind === 'none') continue
            if (c.poseUntil <= now) this._at(c, now)
            if (c.wake < wake) wake = c.wake
            if (c.state === 'go') this.movers.push(c)
            if (!under && c.y < p.level) continue
            const dx = c.x - hx, dy = c.y - hy, dz = c.z - hz
            if (dx * dx + dy * dy + dz * dz > card2) {
              if (this._cardGpu(c)) walkers++
            } else {
              list[n++] = c.id
            }
          }
        }
      }
    }
    const rows = this.rows.array
    const grey = this.grey.array
    let changed = false
    for (let i = 0; i < n; i++) {
      const c = this.slots[list[i]]
      if (rows[i] !== c.id + 1 || grey[i] !== Math.fround(c.grey)) { rows[i] = c.id + 1; grey[i] = c.grey; changed = true }
    }
    for (let i = n; i < this.gpuCount; i++) { rows[i] = 0; changed = true }
    if (changed) {
      this.rows.needsUpdate = true
      this.grey.needsUpdate = true
    }
    for (const c of this.cardsOn) {
      if (c.cardStamp === this.sweepNo) continue
      this.cards.setVisibleAt(c.id, false)
      c.cardOn = false
      this.cardsOn.delete(c)
    }
    this.gpuCount = n
    this.cardWalkers = walkers
    this.nextWake = wake
    this.listDirty = false
  }

  /** A far crab's card from its laid row: written when new or changed, and while it walks (on a drift that lasts until the next sweep). True while it walks. */
  _cardGpu(c) {
    c.cardStamp = this.sweepNo
    if (this.cpuCards.delete(c)) c.cardDirty = true
    this.cardsOn.add(c)
    const moving = c.state === 'go'
    if (c.cardOn && !c.cardDirty && !moving && !c.cardMoving) return false
    const P = this.poseAt(c, this.now, _P)
    this._compose(P.x, P.y, P.z, P.nx, P.ny, P.nz, P.yaw, c.size, c.m)
    _mat.fromArray(c.m).multiply(_flat.makeTranslation(0, this.cardLift, 0).multiply(_lay))
    this.cards.setMatrixAt(c.id, _mat)
    if (c.cardDirty || !c.cardOn) this.cards.setColorAt(c.id, shellTint(this.cardMean, c.grey, _tint))
    this.cards.setDriftAt(c.id, moving ? P.vx : 0, moving ? P.vy : 0, moving ? P.vz : 0, getPropClock())
    c.cardMoving = moving
    c.cardDirty = false
    if (!c.cardOn) {
      this.cards.setVisibleAt(c.id, true)
      c.cardOn = true
    }
    return moving
  }

  /** How many far crabs are drawn as cards. */
  get cardCount() {
    return this.cardsOn.size + this.cpuCards.size
  }

  /**
   * One frame. A crab on its spell is drawn by the GPU off its table row and costs the CPU nothing between
   * the turns of its plan: the sweep (_sweep) runs when she has moved SWEEP_M, a phrase has turned, a far card
   * is walking (SWEEP_S), or the list of who is drawn changed; a stone is re-read when its rock says it moved (_reseat). Only a
   * loose crab, a pet and a hunter (and every crab while she is small enough to be hunted) are posed here
   * and written to the mesh after the GPU's crabs, on row 0.
   *
   * Nothing is integrated for a crab on its spell, so the frame's length does not enter into it and a client
   * that joined a moment ago draws the same crab on the same stone as one that has watched all along.
   *
   * `under` is whether her head is below a water surface: while it is not, a crab under its lake's surface is
   * not drawn -- the surface is nearly opaque from above -- and it picks its spell back up where it stands
   * when she goes under. A crab up on the dry top of a half-sunk boulder is drawn either way.
   *
   * `lures` are hands.js lures(), her bugs among them fed to a crab they are held at; `peers` the peers'
   * heads `{ x, y, z, by }`, which their pets follow.
   */
  update(hx, hy, hz, now, under = true, lures = [], peers = []) {
    if (!Number.isFinite(now)) throw new Error(`Crabs.update: bad world time ${now}`)
    if (!this.loaded) return
    const dt = Math.min(0.1, Math.max(0, now - this.now))
    this.now = now
    this.head.x = hx
    this.head.z = hz
    this.under = under
    if (walkTiles(this.tiles, hx, hz, TILE, RADIUS, (tx, tz) => this._enter(tx, tz), (t) => this._leave(t), this.later) > 0) {
      this.rescan = []
    }
    // The rocks land over frames; one tile per RESCAN_FRAMES picks up the perches that were not there at the last look.
    if (this.frame % RESCAN_FRAMES === 0) {
      if (!this.rescan.length) this.rescan = Array.from(this.tiles.values())
      const t = this.rescan.pop()
      if (t && this.tiles.has(tileKey(t.tx, t.tz))) this._scan(t)
    }
    this.frame++
    this.table.setTime(now)
    this.bait.length = 0
    for (const l of lures) if (l.by === null && BUGS.includes(l.kind)) this.bait.push(l)
    if (this.bait.length > 0) this._bite(this.bait, now)

    const small = atMost(this.size, HUNT.fits)
    if (small !== this.cpuAll || under !== this.sweptUnder) {
      this.cpuAll = small
      this.listDirty = true
    }
    if (!this.cpuAll && this.stirred.size > 0) this._reseat(now)
    const sh = this.sweptHead
    if (
      this.listDirty || now < this.sweptAt ||
      (!this.cpuAll && (now >= this.nextWake || Math.hypot(hx - sh.x, hy - sh.y, hz - sh.z) >= SWEEP_M || (this.cardWalkers > 0 && now - this.sweptAt >= SWEEP_S)))
    ) this._sweep(hx, hy, hz, now, under)

    const mat = this.mesh.instanceMatrix.array
    const anim = this.animAttr.array
    const grey = this.grey.array
    const card2 = this.cardReady ? CARD_M * CARD_M : Infinity
    let n = this.gpuCount
    // A CPU-driven crab's matrix, rebuilt if it moved, into the mesh's tail or the card by its distance.
    const write = (c) => {
      if (c.stale) {
        // `side` is which of the body's two ±Z ends leads, rolled with the crab and fixed for its life: the plan speaks only of the line it crosses, which either end serves.
        this._compose(c.x, c.y, c.z, c.nx, c.ny, c.nz, c.side < 0 ? c.yaw + Math.PI : c.yaw, c.size, c.m)
        c.stale = false
        c.cardDirty = true
      }
      const dx = c.x - hx
      const dy = c.y - hy
      const dz = c.z - hz
      if (dx * dx + dy * dy + dz * dz > card2) {
        this._writeCard(c)
      } else {
        mat.set(c.m, n * 16)
        writeAnim(this.anim, c, anim, n * 4)
        grey[n] = c.grey
        n++
      }
    }
    // The loose crabs, running from where her hand let them go; one whose run has carried it past RADIUS is forgotten.
    let kept = 0
    for (const c of this.loose) {
      if (this._play(c, now)) {
        this.loose[kept++] = c
        const level = this.water.lakeLevelAt(c.x, c.z)
        if (under || level === null || c.y >= level) write(c)
      } else {
        c.loose = false
        c.drop = null
        this.free.push(c)
      }
    }
    this.loose.length = kept
    // The pets, after whoever fed them; hers keep up with her, and stay where they are while she is past KEEP_UP.m; one she has left RADIUS behind otherwise is forgotten.
    for (let i = this.pets.length - 1; i >= 0; i--) {
      const c = this.pets[i]
      const hers = c.pet.by === null && this.her !== null
      const dist = Math.hypot(c.x - hx, c.z - hz)
      if (!hers && dist > RADIUS) { this._unpet(c); this.free.push(c); continue }
      const m = c.pet.by === null ? (this.wait !== null ? this.wait : this.head) : peers.find((p) => p.by === c.pet.by)
      const speed = hers ? this.her.pace(PET.speed * c.size) / c.size : PET.speed
      const lost = hers && this.wait === null && dist > KEEP_UP.m
      if (m === undefined || lost || !this._scuttle(c, m.x, m.z, PET.m, dt, speed)) this._halt(c, dt)
      const to = hers && this.wait === null ? this.her.keepUp(c.way, c.x, c.z, dist > PET.m + c.size, now, () => true) : null
      if (to !== null) {
        const s = this._looseSpot(c, to.x, to.z, c.yaw)
        this._seat(c, s.x, s.y, s.z, Math.atan2(hx - s.x, hz - s.z), s.stone)
      }
      const level = this.water.lakeLevelAt(c.x, c.z)
      if (under || level === null || c.y >= level) write(c)
    }
    if (this.cpuAll) {
      for (const t of this.tiles.values()) {
        if (t.live === 0) continue
        for (const p of t.perches.values()) {
          for (const c of p.crabs) {
            if (!under && c.y < p.level) continue
            c.rowSpell = null
            if (this._hunting(c, hx, hy, hz, now, dt)) { write(c); continue }
            this._play(c, now)
            // A re-ground is a vertical shift of the whole rock, so the normal holds; a seat whose stone is gone is kept. A sitting crab reads it back: its stone's drawn top moves with the client's own LOD, which the spell knows nothing of.
            if ((this.frame + c.id) % RESEAT_EVERY === 0) {
              const top = this.stoneAt(c.x, c.z)
              if (top !== -Infinity && top !== c.y) { c.y = top; c.stale = true }
            }
            write(c)
          }
        }
      }
    } else {
      for (const c of this.hunters) {
        if (!under && c.y < c.perch.level) continue
        c.rowSpell = null
        if (!this._hunting(c, hx, hy, hz, now, dt)) this._play(c, now)
        write(c)
      }
    }
    // The tail is re-uploaded while it holds anything, and once more after it emptied.
    const tail = n - this.gpuCount
    if (tail > 0 || this.tail > 0) {
      this.mesh.instanceMatrix.needsUpdate = true
      this.animAttr.needsUpdate = true
      this.grey.needsUpdate = true
    }
    this.tail = tail
    this.mesh.count = n
    this.mesh.visible = n > 0
    for (const c of this.cpuCards) {
      if (c.cardStamp === this.frame) continue
      this.cards.setVisibleAt(c.id, false)
      c.cardOn = false
      this.cpuCards.delete(c)
    }
    this.table.flush()
  }

  /** A far CPU-driven crab's card: rewritten when its matrix was rebuilt or it has just come out to the card rung, otherwise left standing. */
  _writeCard(c) {
    c.cardStamp = this.frame
    if (this.cardsOn.delete(c)) c.cardDirty = true
    this.cpuCards.add(c)
    if (c.cardOn && !c.cardDirty) return
    _mat.fromArray(c.m).multiply(_flat.makeTranslation(0, this.cardLift, 0).multiply(_lay))
    this.cards.setMatrixAt(c.id, _mat)
    this.cards.setColorAt(c.id, shellTint(this.cardMean, c.grey, _tint))
    if (c.cardMoving) {
      this.cards.setDriftAt(c.id, 0, 0, 0, getPropClock())
      c.cardMoving = false
    }
    c.cardDirty = false
    if (!c.cardOn) {
      this.cards.setVisibleAt(c.id, true)
      c.cardOn = true
    }
  }

  /** Her size, a multiple of her full height: whether the crabs come for her (HUNT). */
  sized(size) {
    if (!(size > 0)) throw new Error(`Crabs.sized: ${size}`)
    this.size = size
  }

  /** One frame of crab `c` after her or on its way home (HUNT); false while it is on its spell. */
  _hunting(c, hx, hy, hz, now, dt) {
    const near = (m) => Math.hypot(hx - c.x, hz - c.z) <= m && Math.abs(hy - c.y) <= m
    const small = atMost(this.size, HUNT.fits)
    if (c.hunt === null || c.hunt.back) {
      if (small && near(HUNT.m)) {
        c.hunt = { back: false, bitT: -Infinity }
        this.hunters.add(c)
      }
    } else if (!small || !near(2 * HUNT.m)) c.hunt.back = true
    if (c.hunt === null) return false
    if (!c.hunt.back) {
      if (this._scuttle(c, hx, hz, c.size, dt)) return true
      if (now - c.hunt.bitT >= HUNT.biteS) {
        if (this.harm === null) throw new Error('Crabs: a crab bites her, and no harm() to hurt her with')
        c.hunt.bitT = now
        this.harm(HUNT.harm, 'a crab', c)
      }
      return true
    }
    // Home is where its spell has it now: posed there to read it, then put back where it is.
    const { x, y, z, yaw } = c
    this._play(c, now)
    const tx = c.x, tz = c.z
    if (Math.hypot(tx - x, tz - z) <= HUNT.speed * c.size * dt) {
      c.hunt = null
      this.hunters.delete(c)
      this.listDirty = true
      return false
    }
    this._seat(c, x, y, z, yaw, this.stoneAt(x, z) > -Infinity)
    this._scuttle(c, tx, tz, 0, dt)
    return true
  }

  /** The walk cycles a crab covers over `dist` m: one cycle is the baked clip's `cycle` mesh units, drawn at the crab's scale. */
  _cycles(c, dist) {
    return dist / (this.anim.walk.cycle * (c.size / this.span))
  }

  /** An integrated crab (a pet, a hunter) that is not moving this frame: a standstill whose seconds count, and whose idle it rolls as it begins. */
  _halt(c, dt) {
    if (c.state === 'go') {
      c.state = 'pause'
      c.still = 0
      c.stillSalt++
    } else {
      c.still += dt
    }
    c.speed = 0
    c.w = 1
  }

  /** A frame's scuttle of `c` toward (tx, tz) at `speed` body lengths a second, stopping `stop` m short over whatever ground is there; false, and still, once it is there. */
  _scuttle(c, tx, tz, stop, dt, speed = HUNT.speed) {
    const dx = tx - c.x, dz = tz - c.z
    const d = Math.hypot(dx, dz)
    const yaw = d > 1e-9 ? Math.atan2(dx, dz) : c.yaw
    // The slack: a step that ends at `stop` can round to a hair outside it, and the next is too short to move it.
    if (d <= stop + 1e-6) {
      this._halt(c, dt)
      if (c.yaw !== yaw) this._seat(c, c.x, c.y, c.z, yaw, this.stoneAt(c.x, c.z) > -Infinity)
      return false
    }
    const step = Math.min(d - stop, speed * c.size * dt)
    const s = this._looseSpot(c, c.x + (dx / d) * step, c.z + (dz / d) * step, yaw)
    c.state = 'go'; c.speed = speed; c.w = 1
    c.phase += this._cycles(c, step)
    this._seat(c, s.x, s.y, s.z, yaw, s.stone)
    return true
  }

  dispose() {
    this.batch.parent?.remove(this.batch)
    this.mesh.geometry.dispose()
    this.table.dispose()
    this.material.map?.dispose()
    this.material.dispose()
    for (const c of this.slots) if (c.cardOn) this.cards.setVisibleAt(c.id, false)
  }
}
