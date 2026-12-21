// ---------------------------------------------------------------------------
// THE WILDLIFE: the moor stag, the red fox and the snow hare, wandering the
// open ground. One of each per 3000 square metres, out to a RADIUS set by the
// furthest any of them is drawn from.
//
// PLACEMENT IS A PURE FUNCTION OF POSITION, the same contract the frogs keep:
// each TILE-metre tile rolls its animals from its own seed (critters.js
// tileSeed), so the same hollow holds the same stag every visit and nothing is
// stored between visits. A candidate stands only on ground that is gentle, dry
// and below the cold -- the seat test reads the HEIGHT FIELD and the water,
// both pure functions of position, and never walk.js: the walk surface is
// lifted onto the stones and holed by the trunks only where those are
// resident, which is a different set on every client, and a plan sampled
// against it would put the same stag on two paths in one room. So a planned
// walk can clip a trunk or climb a boulder's side; the frame's ground probe
// (walk.js again) at least seats its feet on what is really there. It wanders
// on a TETHER_M leash, because an animal that truly roamed would walk out of
// its tile and be deleted as scenery the moment the tile unloaded.
//
// WHAT IT DOES IS A SCORE (sim/score.js, _notes/creature-sync.md). Every
// animal is keyed by its tile's seed and its index in the roll, and its life
// is chapters of phrases planned from hash(key, chapter): a stand, a graze, a
// rest, a dig, or a roam, each with a closed-form length and end pose, the
// roam's walk sampled against the seat test at plan time so it never walks
// into the water, up a crag or through a trunk, and the chapter's last phrase
// ending at home. Inside a phrase the body is stepped at TICK_HZ on absolute
// ticks of the room's world clock and the frame interpolates the last two
// ticks, so every client in a room plays the same stag the same way at the
// same moment, a client arriving mid-chapter places it at the phrase's start
// pose and replays the ticks since, and an animal asleep past its card range
// is simply not stepped: waking it is the same placement.
//
// A DRAGON'S STRIKE IS IN THE SCORE. The dragons (render/dragons.js) plan
// their hunts against the stags' FREE plans -- the chapter as the paragraph
// above has it, read through roster(), spawnAt() and poseAt(), for a stag
// woken or not, resident or not (the tile rolled on demand, _tileOf) -- and
// answer `hunter(key, t0, t1)`: the world time a stoop on that stag ends
// within the window, or null. A stag's chapter is its free plan cut at that
// moment, the phrase it is in shortened to end where the body is, and a `dead`
// phrase from there to the chapter's end. Entering it the animal is put to
// sleep with `deadUntil` on its spawn, so nothing wakes it and no lure moves
// it, and the dragon's kill(key) takes it as cargo: the live slot if there is
// one, otherwise a slot dressed from the spawn. The chapter's turn is a new
// stag at home. The dragons' plan never asks the cut plan, so nothing recurses.
//
// BEHAVIOUR IS THE CLIP LIBRARY, SPELT OUT. A phrase is a queue of (clip,
// seconds) steps rather than a state machine, because that is what the
// library actually is: a graze is eat-down, then a run of eat-loop chews, then
// eat-up, three clips authored to chain key-for-key. A rest plays `sit` or
// `lie` ONCE -- each is a whole round trip, down, hold and up, so looping one
// would be an animal bobbing up and down on the spot. A roam plays a gait, and
// the ground under it then moves at exactly the speed the clip's stride was
// built for (the shipper's `gait` extras), so the feet do not skate: that is
// why each species has its own gait weights, a fox's walk being a slow enough
// clip that a fox which mostly walked would look becalmed. A hare never walks
// or trots: its two gaits are the half-bound -- both hinds pushing off
// together, both fores catching -- at a saunter (`hop`) and flat out (`bound`),
// which are two clips and not one played at two rates because a hop is
// ballistic and a slowed clip floats.
//
// WHAT SHE DOES TO THEM. An animal is LIVE, off its score, in one of three
// modes. LURE: a thing in a hand (hands.js lures, hers or a peer's) its
// species wants (a carrot or mushroom for a stag, a carrot for a hare, a fish or a crab for a fox)
// within its notice range has it look up (`notice`) and face the lure. A fox
// `follow`s it, off its tether and detouring round blocked ground, to its
// standoff and courts it there; a WARY one (stag, hare) holds still and
// `gaze`s. A lure at its face is `beg`ged at -- unless it is hers and held
// there HAND_S, which it EATS (opts.eat takes it from her hand) with a contented call. TAME: from then
// on it is her pet, following her to its `heel` and gazing there, until she is
// past LURE_FORGET_M; every meal she holds to its face grows and heals it
// (MEAL), and a peer's pet she feeds is hers. FLEE: an animal that flees, with her head
// within FLEE_M and no lure looks up, turned to her (`startle`), and runs from
// her until FLEE_CLEAR_M off or FLEE_S; a pet she singes or cuts only SHYs,
// SHY_M off, and is at her heel again. The client that set it live is the
// authority and publishes an anchor every ANCHOR_S; a peer runs a lure on the
// relayed hand and a flee or tame after the anchors, nudged onto each over
// CORRECT_S. Going off the score ends in a REJOIN: a walk to the start pose
// of the next planned phrase it can reach, and a stand until that phrase
// begins, a closed-form chain every client derives from the one rejoin anchor.
//
// IT TURNS, IT DOES NOT SNAP. `heading` is where a body faces and `aim` is
// where it wants to face; the gap closes at TURN_RATE and never faster, so
// every turn is one you can watch -- a quick one, an about-face in under half a
// second, since a hare wheels where it stands. A planned walk pivots to its aim and then
// goes, which is what makes its length closed-form in ticks; a live follower
// makes ground only in the direction it is actually facing, so a beast
// mid-turn slows and one turning back on itself pivots on the spot.
//
// NIGHT PUTS THEM DOWN. The plan reads the world's day scalar at each phrase's
// own moment (clock.js daynessAt, a pure function of the room's time) and it
// weights the roll: at full dark a rest is twice as likely to be the next
// thing an animal does as it is at noon.
//
// A SPAWN IS NOT AN ANIMAL. A tile's roll gives SPAWNS -- where a body stands
// when nothing has moved it, and what size it is -- and a spawn is woken into
// a live animal (a slot, placed on its score) only inside its card range, the
// outermost rung of the ladder. Past that it is not drawn AND NOT SIMULATED:
// nothing walks, turns, probes the ground or picks anything, and the slot goes
// back to the pool once she is past its forget range. The score knows where it
// is, so the work is proportional to the animals she can actually see and not
// to the tiles that happen to be loaded, and an animal she turns her back on
// is exactly where the plan says when she looks again.
//
// DRAWN AS A PUPPET, THEN AS A CARD. A woken animal near enough for a mesh is
// its own skeleton (a clone of the shipped one) with a mixer on it, drawn as
// whichever of the file's four skinned tiers the ladder's rungs call for
// (critters.js critterTier). Under those four is one more rung, twice as far,
// where it is one spun quad in the shared card pool instead: at 100 m a
// stag is a dozen pixels tall and a photograph of it is the mesh, and what the
// rung buys is that she sees the herd she is walking toward rather than watching
// it appear. The card still walks, turns, grazes and goes home -- it is the same
// animal, drawn cheaper -- it simply has no skeleton and no mixer, so a distant
// herd costs a slot and four vertices each and nothing else.
//
// NOTHING POPS, at any of those edges. Every step of the ladder is a dissolve
// (render/puppet.js), and so is the handover between the last mesh rung and the
// card: the two read the same pixel hash and keep opposite halves of it, the
// mesh through the puppet's uCut and the card through its pool fade slot
// (critters.js setCardFadeAt), driven from the same ramp on the same frame. A TILE UNLOAD is a
// dissolve too, so an animal whose tile goes while it is still in sight leaves
// its puppet behind to fade where it stood (`fading`); a card's tile cannot go
// while it is drawn, because RADIUS is set past the furthest card range. The
// exception is `place()`, the terrain rebuild, where the ground an animal was
// standing on no longer exists and there is nothing to fade on.
//
// THE PRICE is a draw call and a skeleton for each animal in MESH range -- a
// dozen in the live world, twenty at the pool's cap, doubled per eye in XR while
// the skeletons are not -- plus nothing for the cards behind them, which ride
// the litter's one card draw. Each of those draws is a bone texture re-uploaded, so the mesh
// range and not the herd is what the layer costs; the settled ones at least
// share one material a species (puppet.js makePuppetMaterials).
// design/27-creature-pipeline.md has the
// numbers.
// ---------------------------------------------------------------------------

import THREE from '../../three-instance.js'
import { lazyLoad } from '../lazy-load.js'
import { clamp, lerp, mulberry32 } from '../../sim/mathx.js'
import {
  CATCH_UP_TICKS, TICK_HZ, TICK_S, Score, chapterOf, hash32, keyHash, phraseRand, stepTo, swing, tickAfter, tickOf,
} from '../../sim/score.js'
import {
  CARD_RUNGS, CRITTER_GLB, LOD_RUNGS, critterTier, cullRange, forgetRange, setCardFadeAt, tileKey, tileSeed, TileQueue, walkTiles,
} from './critters.js'
import { stepLodFade, Puppet, groundFeet, loadSkinnedAsset, makePuppetMaterials, makeSettledMaterial } from './puppet.js'
import { makePuppet, puppetMode, setSkins, tintFor, tintRange } from './baked-puppet.js'
import { SKIN_GLOW, loadSkins, skinTint } from './skins.js'
import { Coats } from '../coats.js'
import { Lasting } from '../lasting.js'
import { EAT, MEAL, atMost } from '../eating.js'
import { FELL, SINGE, SWORD, recut, redAt, reddened, touches } from '../singe.js'
import { KEEP_UP, headway } from '../keep-up.js'
import { getPropClock, setPropSolidAt } from '../../material.js'
import { cardPicture } from './litter-cards.js'
import { PropArena } from './prop-arena.js'
import { shapeAt } from '../walk.js'
import { PET, Strokes, petClip, petCounts } from '../petting.js'

export const TILE = 32
// A standing stag's trunk, rump to chest, in the shipped mesh's units (walk.js shapeAt).
const STAG_BODY = { f: -0.06, s: 0, half: 0.24, r: 0.14, cross: false }
// The tallest body the placement is sized to hold, in metres. Nothing here is
// near it -- a stag's largest extent is under three -- but a spawn that is not
// placed is an animal that pops in when the tile arrives rather than when the
// ladder says so, and the headroom is what lets a bigger creature join this
// layer without the radius being the thing that quietly clips it.
export const CARD_BODY_M = 4
// Tiles whose centre is within this of her are grown, so the furthest a spawn
// can be is this plus half a tile's diagonal. Set past the card range of the
// tallest body the layer holds, so a card is never waiting on its tile.
export const RADIUS = Math.ceil(cullRange(CARD_BODY_M, CARD_RUNGS) + (TILE * Math.SQRT2) / 2)
// Animals per square metre of the commonest species, the hare; each species scales it by its `rate`.
export const DENSITY = 1 / 3000
// Slots a species gets, and puppets. A stag's card range covers 200 m, which at
// its rate is some dozen live stags before the seat test thins them, so the
// slot pool is sized for that crowd clustering hard. Puppets are the scarcer
// thing and are sized for the MESH range alone: a starved animal is not drawn.
export const MAX = 64
export const PUPPETS = 20
// Card ids past one a slot, for dropped kills still dissolving after their slot has gone back: a dragon drops one at a time.
const KILL_CARDS = 8

// Ground an animal will not stand on: steeper than this, or this close under the snow line.
export const MAX_SLOPE = (35 * Math.PI) / 180
export const SNOW_MARGIN = 10
// How far from where it was placed an animal may wander. A roam is planned to end inside it, and from anywhere inside it the walk home is short.
export const TETHER_M = 24
// Past this much of the tether a roam aims home, within a quarter turn either way.
const HOMING = 0.6

const STAND_S = [3, 12]
const ROAM_S = [4, 14]
const ALERT_S = [2, 6]
const DIG_S = [3, 9]
// Chews of `eat-loop` between the head going down and coming back up.
const GRAZE_LOOPS = [2, 7]
// A roam aims by up to this from where the body faces, so a wander reads as a wander and not as a new random direction every bout.
const TURN = 1.4
// What a rest's weight is multiplied by at full dark. Half the ramp is spent before the sun is down, which is when a real herd starts settling.
export const NIGHT_REST = 2
// Radians a second a body may swing: an about-face in 0.4 s, fast enough that a hare's dodging reads as wheeling on the spot, slow enough that the pose interpolation between ticks still draws the turn.
export const TURN_RATE = 8
// Body lengths ahead a live follower tests the next seat at.
const AHEAD = 1.5
// How far over her floor the ground she came down a slope from is looked for, for a warp.
const CAVE_BACK_UP = 3
// In a cave a pet paddles through water deeper than PADDLE of its height, where there is PADDLE_AIR_M of air over it.
const PADDLE = 0.6
const PADDLE_AIR_M = 0.3
// Heights under this are a cave's: main.js builds them 2000 m under the overworld.
const UNDER_Y = -1000
// The most a cave floor may rise or fall between one ground probe and the next before it is taken for rock or a void.
const CAVE_PROBE_DY = 2
// Metres over a cave floor that a pet's body is seen at.
const CAVE_EYE = 0.4
// A planned walk is sampled against the seat test every this many metres along it, and clipped this short of the first sample that fails; the straight line home from where it ends is sampled the same way, so the chapter's way home is on ground it can walk. A metre, because a trunk is under two across and the samples must not straddle one.
export const SAMPLE_M = 1
// A roam whose walk would be shorter than this many ticks is a stand instead.
const MIN_WALK_TICKS = 20
// Seconds the chapter's way home is planned with to spare, and a rejoin's walk: the stand that follows either is at least this less a tick, which is more than an about-face takes.
const HOME_PAD_S = 3
// The animals with a post (the constructor's `posts`): the first index of their keys, past any a tile rolls, and what one does at its fence.
const POST_I = 1000
const POST_ACTS = [['sit', 7], ['stand', 2], ['notice', 1]]
// The seconds it stays sat, over the clip's own sitting down and getting up.
const SIT_S = [15, 45]
const REJOIN_PAD_S = 3
// Frames between an animal's GROUND WORK -- the height under its feet and the
// normal it stands on -- by the rung it is drawn at, staggered across the
// animals by slot id so a herd never probes on one frame. Every one of those
// is a walk over every stone layer in the world (walk.js heightAt), which is
// the dominant per-animal cost and the only one worth bucketing: the mixer is
// 3 microseconds and the walk is what is left.
//
// BETWEEN PROBES IT WALKS THE TANGENT PLANE the last probe measured, rather than
// holding the height it had -- exact on a flat face, a centimetre out on a
// rolling one, and it is what makes a longer stride cost nothing visible. A
// creature on the card rung probes once every thirty-two frames and is a dozen
// pixels tall while it does.
export const PROBE_EVERY = [6, 8, 12, 16, 32]
// On the card rung an animal is stepped only every CARD_EVERY frames, the
// ticks between run then; on the others its card walks on in the shader at the
// velocity of the tick it was last written in (_drawCard), and the CPU does not
// touch it. The card rung's probe cadence is a multiple, so the probe lands on a
// stepped frame.
export const CARD_EVERY = 4
// Ticks between a live follower's look-ahead seat tests.
const LIVE_PROBE_TICKS = 4
// Her head must move this far before the tiles are walked again: a tile enters or leaves only when she does, and the walk is a few hundred keys.
const WALK_M = 4
// Seconds one clip takes to give way to the next. Nothing to do with the LOD dissolve, which is render/puppet.js's LOD_FADE_S.
const FADE_S = 0.25

// LURES. An animal notices a thing in a hand its species wants within LURE_M of it (one that flees her within FLEE_M, where it would otherwise run) and forgets it past LURE_FORGET_M; a tame one with no Her to keep up with (keep-up.js) forgets her there too.
export const LURE_M = 3
export const LURE_FORGET_M = 30
// FRIGHT. Her head within FLEE_M across the ground (and as near in height) of an animal on its score with a `flee` gait startles it for STARTLE_S, then it runs until FLEE_CLEAR_M from her or FLEE_S, whichever is first.
export const FLEE_M = 6
export const STARTLE_S = 0.8
export const FLEE_CLEAR_M = 25
export const FLEE_S = 8
// A pet of hers singed or cut shies: runs from her as from a fright, but only until SHY_M off (or FLEE_S), then is at her heel again.
export const SHY_M = 15
const RUNS = new Set(['flee', 'shy'])
// The modes of an animal that is someone's pet: at heel, shying from a hurt (SHY_M), or a stag charging a dragon.
const PET_MODES = new Set(['tame', 'shy', 'butt'])
// Chews of `eat-loop` when it eats a carrot.
const EAT_CHEWS = [1, 2]
// A peer's tame copy closes on its anchor to within this.
const ANCHOR_NEAR_M = 0.3
// Following, it stops at its standoff (SPECIES.standoff, or `heel` when tame) and sets off again past that plus RESUME_M; a follow step is re-picked every FOLLOW_STEP_S and re-aimed every tick, except for DETOUR_S after the ground ahead blocked it.
export const RESUME_M = 0.8
export const FOLLOW_STEP_S = 1
const DETOUR_S = 1
// A lure within FACE_M body lengths of the nose, and no more than FACE_DY body lengths above or below the feet, is begged at: a stag reaches a carrot held at her waist, a hare one held at her shins.
export const FACE_M = 0.7
export const FACE_DY = 0.8
// Her meal is eaten once it has been at the face HAND_S on end; till then the animal noses it (`beg`).
export const HAND_S = 1.5
// A tame red-nosed stag of hers, once she has stood still `waitS`, turns at `turn` rad/s to the nearest small tree (the constructor's smallTreeNear); a peer's copy turns at that rate too, to the heading in the owner's anchor.
export const RED_NOSE = { waitS: 2.5, turn: 0.7 }
// An animal bolted (bolt) runs `m` m from where it stood, then it is over.
export const BOLT = { m: 14 }
// A gaze is an idle held GAZE_S, then one alert look.
const GAZE_S = [1.5, 4]
// A pet fox of hers, once she has stood still `waitS`, trots once round her `ring` m out, then turns to the nearest mark (this.marks), yips once a `yipS` alert, twice, and lies facing it; once each time she stops.
export const FOX_IDLE = { waitS: 2, ring: 1.6, yipS: 0.7 }
// Her pets of `kinds` within KEEP_UP.m of the mouth go underground with her, set down `door` m in and `side` m apart; the rest wait at the mouth. Down there a fox keeps `ahead` m along the way to treasure (this.leads), a hare `ahead` m back along the way out, each to `near` m, and calls every `callS`.
export const CAVE_LEAD = { kinds: ['fox', 'hare'], door: 1.5, side: 0.7, ahead: 3, near: 0.6, callS: [4, 9] }
// A pet fox under with her and the cave's creatures (this.cavers), none further than `leash` m from her: a lithian or dreaper within `dread` m sends it running `runM` m from it, whining every `whineS`; else a wild chimeskink within `prey` m it chases at a run, yipping every `yipS`; else a rumpus within `curious` m it creeps to `sniff` m of and gazes at.
export const CAVE_FOX = { dread: 10, runM: 8, prey: 12, curious: 8, sniff: 2.5, leash: 15, whineS: [1.5, 3], yipS: [0.6, 1.4], whine: { sound: 'striderWhine', rule: 'alarm', rate: [1.5, 1.8] } }
// A pet hare under with her runs `runM` m from any of the cave's creatures but a chimeskink (dread, curious and spiders) within `shy` m, none further than CAVE_FOX.leash from her.
export const CAVE_HARE = { shy: 7, runM: 8 }
// The authority publishes a live animal's anchor every ANCHOR_S; a peer's anchor older than ANCHOR_STALE_S with no hand in sight ends the lure here; a peer's animal is nudged onto each anchor over CORRECT_S.
export const ANCHOR_S = 1
// Tiles rolled for the dragons past the resident set, and the stags' free plans kept for them.
const ROLLED_TILES = 1024
const FREE_PLANS = 256
export const ANCHOR_STALE_S = 3
export const CORRECT_S = 1
const NO_LURES = []
// A peer's pet heard petted this long after the fact still plays its reaction; later, the pet is only counted.
const PET_HEARD_S = 2
// The modes an anchor may carry besides 'rejoin', each a live animal.
const LIVE_MODES = new Set(['lure', 'flee', 'shy', 'tame', 'mad', 'look', 'hunt', 'butt'])
// Under her chanterelle (eating.js), an animal within `m` m of her comes for her and strikes from `reach` body lengths: `harm` every strike, a strike `strikeS` then `idleS` before the next.
export const MAD = { m: EAT.chanterelle.m, reach: 0.7, harm: 5, strikeS: 0.8, idleS: 1.2 }
// A pet stag grown to `grown` times its wild size charges a grounded dragon within `m` m of it, up and down too (foes) and butts it once from MAD.reach body lengths for `hp`; a dragon that snaps back costs it `snap`. Not again for `againS`.
export const BUTT = { grown: 2, m: 20, hp: 10, snap: 30, againS: 60 }
// A pet lost to her (left past KEEP_UP.m, she swimming or indoors, place, a load, another room) waits where it was, wandering its score from there; her within `m` m and out of the water, it calls and is hers again.
export const LOST = { m: 10 }
export const WAIT = 'wait'
// Her size (sized) against an animal with a `flee` gait, within FLEE_M: above `look` of her full size it runs; at `look` or under it stops and looks at her for `lookS`, not again for `againS`.
// A species that `hunts` comes for her from `hunt.m` at `hunt.fits` or under and strikes as MAD does, `harm` a strike (`small` at `smallFits` or under), until she is past LURE_FORGET_M or grows.
export const FEAR = { look: 0.5, lookS: 2.5, againS: 30, hunt: { fits: 0.25, m: 12, harm: 10, smallFits: 0.125, small: 20 } }
// A species that `preys` looks at each phrase of its plan for prey whose free plan has it within `m` and `cone` radians of its nose (_sight). Both startle for STARTLE_S, turned to each other; then the prey runs from it on its flee gait, and it runs after on its own at `ofPrey` of the prey's pace (the two species at their nominal sizes), stopping `reach` body lengths short of where the prey ends up. Not again for `againS`; a prey has one chaser a chapter (_chaserOf). It is in both scores (the prey's plan cut at it, _chasedIn), so every client sees the one chase.
export const CHASE = { m: 14, cone: 1.9, reach: 0.5, againS: 30, ofPrey: 0.9 }

// Every clip the shipped file must carry, and each species' pet reactions besides (PET_CLIPS, its `pets`). One-shots play once and hold their last frame; the rest cycle.
export const CLIPS = ['idle', 'alert', 'walk', 'trot', 'run', 'hop', 'bound', 'sit', 'lie', 'dig', 'eat-down', 'eat-loop', 'eat-up', 'dead']
export const PET_CLIPS = {
  stag: ['pet-stag-nuzzle', 'pet-stag-lean', 'pet-stag-rub'],
  fox: ['pet-fox-rub', 'pet-fox-wiggle', 'pet-fox-roll'],
  hare: ['pet-hare-nudge', 'pet-hare-flop', 'pet-hare-binky'],
}
export const ONE_SHOT = new Set(['eat-down', 'eat-up', 'sit', 'lie', 'dead', ...Object.values(PET_CLIPS).flat()])
// A seized body is drawn about the point the talons hold -- the top of its
// back, this fraction of its STANDING height up, which is where the `dead`
// pose's sagging spine tops out (the stag's back, hips tilted down and neck
// hanging, measures 0.50 of the idle height) -- and a body laid on the nest is
// rolled onto its flank and lifted this fraction of its width so the flank and
// not the spine rests on the floor.
export const GRIP = 0.5
export const LAIN = 0.35
// The clips whose four feet stay put, so a standing body's feet are put on the
// ground under each (puppet.js FootIK). Measured off the shipped clips: a dig
// lifts a forefoot, a sit and a lie fold the legs, and no gait is planted.
export const PLANTED = new Set(['idle', 'alert', 'eat-down', 'eat-loop', 'eat-up'])

/**
 * The three of them. `acts` and `gaits` are (name, weight) pairs rolled when an
 * animal needs something new to do, the first gait its pace home; `rate` is
 * the species' share of DENSITY; the size of a body is its length, the shipped
 * figure times `scale` times a roll of `vary` either way, and no two animals
 * are the same size. A baked body wears a colour of its own rolled along
 * `tint` (tintRange), kept to its kind's coats; a skinned one cannot (puppet.js
 * makePuppetMaterials). `lures` are the kinds of thing in a hand it
 * courts, `standoff` how near it follows one to, `follow` the gait it follows
 * at by how many metres behind it is (the first whose figure it is under), and
 * `court` what it does once it is there and the lure is not at its face.
 * One with a `flee` gait runs from her at her full size and looks at her at
 * half (FEAR). A `wary` one holds still at a lure. One with a `heel` eats a
 * lure of hers at its face and is then her pet (MEAL), following her to its `heel` and voicing
 * its `call` (an ambience SOUNDS key, at a rate rolled in `rate`) as it eats;
 * one with a `cry` voices it, under that ambience rule, as it starts to run, and its `hurt` when a torch singes it.
 * Petted (petting.js), a pet plays the next of its `pets` and voices its `purr`, `gain` times the rule's level.
 * `prefix` is the first word of its creatures' keys. `pace` plays a gait's
 * clip and ground speed together faster than the shipped stride, so the feet
 * still do not skate. A fox `preys` on the kinds it names (CHASE).
 */
export const SPECIES = [
  {
    key: 'stag', prefix: 'st', glb: CRITTER_GLB.stag, vary: 0.25, scale: 1, rate: 0.5,
    acts: [['graze', 5], ['stand', 3], ['roam', 4], ['rest', 1]],
    gaits: [['walk', 7], ['trot', 3]],
    lures: ['carrot', 'mushroom'], standoff: 2, follow: [['walk', 4], ['trot', 10], ['run', Infinity]], court: 'gaze',
    wary: true, flee: 'run', heel: 3.5, call: { sound: 'deerGrunt', rate: [1.1, 1.3] }, pets: PET_CLIPS.stag, purr: { sound: 'deerGrunt', rate: [0.85, 0.95] }, cry: { sound: 'deerGrunt', rule: 'alarm', rate: [1, 1] }, hurt: { sound: 'deerGrunt', rule: 'alarm', rate: [1.4, 1.6] },
    tint: tintRange([[0.8, 0.92, 1.2], [1, 1, 1], [1.15, 0.9, 0.8]]), // greyer, brown, redder
  },
  {
    key: 'fox', prefix: 'fx', glb: CRITTER_GLB.fox, vary: 0.25, scale: 1.5, rate: 0.5,
    acts: [['roam', 5], ['stand', 3], ['dig', 2], ['rest', 2], ['graze', 1]],
    gaits: [['walk', 2], ['trot', 8]],
    lures: ['fish', 'crab'], standoff: 1.2, follow: [['trot', 8], ['run', Infinity]], court: 'gaze',
    flee: 'run', hunts: true, preys: ['hare'], heel: 1.5, call: { sound: 'foxYip', rate: [1.1, 1.3] }, pets: PET_CLIPS.fox, purr: { sound: 'foxYip', rate: [1.4, 1.6], gain: 3 }, hurt: { sound: 'foxYip', rule: 'alarm', rate: [1.3, 1.5] },
    tint: tintRange([[0.8, 0.92, 1.2], [1, 1, 1], [1.12, 0.85, 0.8]]),
  },
  {
    key: 'hare', prefix: 'hr', glb: CRITTER_GLB.hare, vary: 0.25, scale: 1, rate: 1,
    acts: [['graze', 5], ['stand', 4], ['roam', 4], ['dig', 1], ['rest', 1]],
    gaits: [['hop', 6], ['bound', 4]], pace: { hop: 2, bound: 2 },
    lures: ['carrot'], standoff: 0.6, follow: [['hop', 3], ['bound', Infinity]], court: 'gaze',
    // The grunt pitched up near two octaves: there is no hare clip. Petted, it purrs as a rabbit does, the chimeskink's purr pitched up.
    wary: true, flee: 'bound', heel: 1.2, call: { sound: 'deerGrunt', rate: [1.9, 2.3] }, pets: PET_CLIPS.hare, purr: { sound: 'chimeskinkPurr', rate: [1.5, 1.7], gain: 0.6 }, hurt: { sound: 'deerGrunt', rule: 'alarm', rate: [2.8, 3.2] },
    tint: tintRange([[1.05, 1.05, 1.06], [0.62, 0.62, 0.63], [0.78, 0.58, 0.4]]), // white, grey, brown
  },
]

const between = (rand, [lo, hi]) => lo + (hi - lo) * rand()
/** The point `m` along the polyline `pts` across the ground, or its end. */
function along(pts, m) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]
    const d = Math.hypot(b.x - a.x, b.z - a.z)
    if (d >= m) return { x: a.x + ((b.x - a.x) * m) / d, z: a.z + ((b.z - a.z) * m) / d }
    m -= d
  }
  return pts[pts.length - 1]
}
/** Whether cave rock stands between her head and (x, y, z), sampled every half metre. */
function rockBetween(cave, head, x, y, z) {
  const n = Math.ceil(Math.hypot(x - head.x, y - head.y, z - head.z) / 0.5)
  for (let i = 1; i < n; i++) {
    const u = i / n
    if (cave.field.at(head.x + (x - head.x) * u, head.y + (y - head.y) * u, head.z + (z - head.z) * u) > 0) return true
  }
  return false
}
/** Seconds on the tick grid: every phrase and step is a whole number of ticks, so a walk's length in ticks is a count and not a rounding. */
const ticksOf = (s) => Math.round(s * TICK_HZ)
const onGrid = (s) => ticksOf(s) * TICK_S
/** Whether the animal is sat still, `t` seconds into a `sit` step longer than its clip: the clip waits at its middle, and its getting up ends the step. */
const isSat = (c, t) => c.clip === 'sit' && t > c.cycle / 2 && t < c.dur - c.cycle / 2
/** Where a one-shot is `t` seconds into its step, any sitting still left out. */
const satAt = (c, t) => c.clip === 'sit' && t > c.cycle / 2 ? Math.max(c.cycle / 2, t - (c.dur - c.cycle)) : t
const WHITE = new THREE.Color(1, 1, 1)

/** The coat and tint a baked puppet taken for the animal keyed `key` wears: its skin (`coats`, coats.js; plain where no skin array has loaded) and its per-animal tint, held in by that skin's share of it. */
function dress(p, key, sp, coats) {
  tintFor(p, key, sp.tint)
  if (!p.baked) return
  p.skin = sp.asset.skins ? coats.of(sp.key, key) : 0
  const hold = coats.fixed.has(key) ? 0 : skinTint(sp.key, p.skin)
  if (hold < 1) p.tint.lerp(WHITE, 1 - hold)
}

/** The heading that carries a body from a to b: +X forward, a positive heading toward -Z. */
const bearing = (a, b) => Math.atan2(-(b.z - a.z), b.x - a.x)
/** The ticks a planned walk spends pivoting through `sw` radians before its first step: one less than the turn's tick count, since the tick that lands on the aim also steps. */
const turnTicks = (sw) => Math.max(0, Math.ceil(Math.abs(sw) / (TURN_RATE * TICK_S) - 1e-9) - 1)
/** One name out of (name, weight) pairs. */
function weighted(rand, pairs) {
  let roll = rand() * pairs.reduce((sum, p) => sum + p[1], 0)
  for (const [name, w] of pairs) if ((roll -= w) < 0) return name
  return pairs[pairs.length - 1][0]
}

// How far to each side of the neck's base the reins are held, of the mesh's whole width (its antlers', twice the body's).
const REIN_SIDE = 0.25
const UP = new THREE.Vector3(0, 1, 0)
const _quat = new THREE.Quaternion()
const _pos = new THREE.Vector3()
const _scl = new THREE.Vector3()
const _mat = new THREE.Matrix4()
// A quarter roll about the body's own forward axis: a standing body laid on its flank.
const _lay = new THREE.Matrix4().makeRotationX(Math.PI / 2)
const _cargo = new THREE.Matrix4()
const _hang = new THREE.Matrix4()
const _dim = new THREE.Color()
const _rel = { x: 0, y: 0, z: 0 }
const _norm = { x: 0, y: 1, z: 0 }
const _stone = { x: 0, z: 0, r: 0 }
const _tickPose = { x: 0, z: 0, heading: 0 }
const _farPose = { x: 0, z: 0, heading: 0 }

/** Where the phrase `ph` has the body after its tick `n` (0 the first; below 0, its start pose): the pivot at TURN_RATE toward the aim, then the straight walk at its pace, closed form. */
function poseIn(ph, n, out) {
  const from = ph.from
  const sw = swing(from.heading, ph.aim)
  out.heading = from.heading + Math.sign(sw) * Math.min(Math.abs(sw), (n + 1) * TURN_RATE * TICK_S)
  if (ph.mps === undefined) { out.x = from.x; out.z = from.z; return out }
  const len = Math.hypot(ph.to.x - from.x, ph.to.z - from.z)
  const along = clamp((n + 1 - ph.turn) * ph.mps * TICK_S, 0, len)
  out.x = from.x + Math.cos(ph.aim) * along
  out.z = from.z - Math.sin(ph.aim) * along
  return out
}

/**
 * A shipped quadruped (tools/creatures/ship-quadruped.mjs): the ladder, the
 * skeleton, the clips and the colour map as render/puppet.js wants them, plus
 * the shipper's extras spread on top -- the body's length and turned span, and
 * the ground speed of each gait in the file's own units.
 *
 * The vertices themselves are still on the rig's diagonal; the frame that
 * squares them up rides on the ROOT JOINT, so anything drawn through the
 * skeleton is already straight and nothing here has to know about it.
 */
export async function loadQuadrupedGlb(url, clips = CLIPS) {
  const asset = await loadSkinnedAsset(url, { tiers: LOD_RUNGS, clips, extras: 'quadruped' })
  if (!(asset.extras.span > 0)) throw new Error(`${url}: no turned span in its extras -- re-ship it`)
  if (asset.extras.legs?.length !== 4) throw new Error(`${url}: no four legs in its extras -- re-ship it`)
  return { ...asset, ...asset.extras }
}

export class Wildlife {
  /**
   * @param height  V2Height: heightAt, normalAt, snowLineAt -- the ground the plan is made on
   * @param water   WaterSurfaces: isSubmerged -- an animal does not wade
   * @param opts.walk  WalkSurface: heightAt, normalAt. The ground she walks is the ground their feet are probed against.
   * @param opts.dayness  the world's day scalar at a world time (clock.js WorldClock.daynessAt), read by the plan; noon when absent
   * @param opts.assets a loaded asset per species, keyed by SPECIES.key, for a gate; the world fetches the GLBs
   * @param opts.species the SPECIES keys this room holds; every one when absent
   * @param opts.eat  (lure, species key) => true once her hand holding it has lost it (hands.js eatLure); a wary animal with her carrot at its face calls it
   * @param opts.harm  (n, why) => her hurt by a maddened animal's strike (MAD)
   * @param opts.butt  (dragon key, hp, x, z, now) => whether the dragon a pet stag at (x, z) butts snaps back (BUTT)
   * @param opts.smallTreeNear  (x, z) => { x, z } of the nearest small tree, or null: what a tame red-nosed stag turns to face (RED_NOSE); none, and it does not
   * @param opts.posts  animals with a place of their own, `{ x, z, skin, ground }` each: farm-foxes.js, whose foxGround `ground` is; and `atPost`, (seconds) => whether they are at it
   * @param opts.cards  the shared LitterCards the card rung is drawn by
   */
  constructor(scene, height, water, { seed = 1, walk, posts = [], atPost = null, dayness = null, assets = null, species = null, avoid = null, eat = null, harm = null, butt = null, smallTreeNear = null, coats = new Coats(new Lasting(() => 1)), cards } = {}) {
    if (!cards || typeof cards.claim !== 'function') throw new Error('Wildlife needs the LitterCards its card rung is drawn by')
    if (!height || typeof height.heightAt !== 'function' || typeof height.normalAt !== 'function' || typeof height.snowLineAt !== 'function') {
      throw new Error('Wildlife needs a height field with heightAt, normalAt and snowLineAt')
    }
    if (!water || typeof water.isSubmerged !== 'function') throw new Error('Wildlife needs WaterSurfaces, for isSubmerged')
    if (!walk || typeof walk.heightAt !== 'function' || typeof walk.normalAt !== 'function') throw new Error('Wildlife needs the WalkSurface, for heightAt and normalAt')
    if (dayness !== null && typeof dayness !== 'function') throw new Error('Wildlife: dayness must be a function of world time')
    if (avoid !== null && typeof avoid !== 'function') throw new Error('Wildlife: avoid must be a function of (x, z)')
    if (eat !== null && typeof eat !== 'function') throw new Error('Wildlife: eat must be a function of a lure')
    if (harm !== null && typeof harm !== 'function') throw new Error('Wildlife: harm must be a function of (n, why)')
    if (butt !== null && typeof butt !== 'function') throw new Error('Wildlife: butt must be a function of (dragon key, hp, x, z, now)')
    if (posts.length > 0 && typeof atPost !== 'function') throw new Error('Wildlife: posts need atPost, a function of world time')
    if (smallTreeNear !== null && typeof smallTreeNear !== 'function') throw new Error('Wildlife: smallTreeNear must be a function of (x, z)')
    this.smallTreeNear = smallTreeNear
    this.posts = posts
    this.atPost = atPost
    this.coats = coats
    this.recount = false
    coats.changed = (key) => { const c = this.byKey.get(key); if (c && c.puppet) dress(c.puppet, key, c.sp, coats) }
    this.eat = eat
    this.harm = harm
    this.butt = butt
    // The grounded dragons this frame, { key, x, y, z, size } each (dragons.js grounded), and key -> when a pet stag last butted one.
    this.foes = NO_LURES
    this.butts = new Map()
    // Her, as a tame one keeps up with her (keep-up.js); null and a tame one forgets her past LURE_FORGET_M.
    this.her = null
    // (x, z) -> the nearest mark { x, z } a pet fox points out (FOX_IDLE): a cave mouth, labyrinth, roost or town; null for none.
    this.marks = null
    // Her pets stepped though their home tile has left (_leave): a tile of its own.
    this.kept = { spawns: [] }
    // Lost pets (LOST): key -> where it was lost { x, y, z, heading, mine }, `mine` false for a peer's, and each one's spawn moved home to there, a tile of its own while loaded; its rolled spawn on its own tile never wakes meanwhile.
    this.lost = new Map()
    this.waits = { spawns: [] }
    // The cave she is in ({ walk, apron }, goUnder), or null; and the ways from her feet a pet under it leads along ({ treasure, exit }, world polylines or null each), or null.
    this.cave = null
    this.leads = null
    // The creatures of the cave she is in ({ prey, curious, dread, spiders }, world `{ x, z }` lists, CAVE_FOX and CAVE_HARE), or null.
    this.cavers = null
    // She is swimming, or indoors (a house or castle room, main.js): her pets will not follow her in, and wait where they stand.
    this.swimming = false
    this.indoors = false
    // The cave walk the animal being stepped stands on, for seat; null on the overworld.
    this._in = null
    // Her feet's height in the cave, while hintY is at the floor of the animal being stepped.
    this._floor = NaN
    // Set by _standsBehind, and by _caveStand for the animal being stepped, whose draft is _draft.
    this._behindY = null
    this._afloat = false
    this._draft = NaN
    // Whether the animals near her come for her (madden).
    this.maddened = false
    // Her size, a multiple of her full height (sized).
    this.size = 1
    // (x, z, pet) -> true where no animal may stand or walk: round the towns' buildings, or for a pet only inside them. Must be pure in position, like seat.
    this.avoid = avoid
    this.height = height
    this.water = water
    this.walk = walk
    this.seed = seed
    this.dayness = dayness ?? (() => 1)
    // Two chapters a key: a hare's plan reads the chapters of the foxes about it (_chasedIn), which are not always the one the fox is playing.
    this.score = new Score((key, chapter, rand) => this._plan(key, chapter, rand), { keep: 2 })
    // The plans before the dragons' cut, for the dragons: a chapter or two a stag, for as many stags as they consider.
    this.freeScore = new Score((key, chapter, rand) => this._planFree(key, chapter, rand), { keep: 2, cap: FREE_PLANS })
    // (key, t0, t1) -> the world time a dragon's stoop on that animal ends within [t0, t1), or null. Set by the dragons; none, and nothing is ever struck.
    this.hunter = null

    this.batch = new THREE.Group()
    this.batch.name = 'v2-wildlife'
    scene.add(this.batch)
    // Every material the world's lighting patches; two programs a species, the dissolve's cut being a uniform and not a variant.
    this.materials = []

    if (species !== null) for (const key of species) if (!SPECIES.some((sp) => sp.key === key)) throw new Error(`Wildlife: no species named ${key}`)
    this.species = SPECIES.filter((sp) => species === null || species.includes(sp.key)).map((sp) => {
      // ONE settled material for the whole species, and a fade pair per puppet.
      // A settled animal is the usual case and a fading one lasts FADE_S, so a
      // frame of a dozen drawn stags is one material change and not a dozen.
      const plain = makeSettledMaterial(`wildlife-${sp.key}`)
      this.materials.push(plain)
      const materials = []
      for (let i = 0; i < PUPPETS; i++) {
        const mats = makePuppetMaterials(`wildlife-${sp.key}`, plain)
        materials.push(mats)
        this.materials.push(mats.in, mats.out)
      }
      const slots = []
      for (let i = 0; i < MAX; i++) {
        slots.push({
          id: i, sp: null, spawn: null, key: null,
          // The pose the frame draws, between the last two ticks; `y` and the normal are the ground under it, read on the probe cadence.
          x: 0, y: 0, z: 0, heading: 0, size: 1, k: 1,
          nx: 0, ny: 1, nz: 0,
          // The tick pose and the tick before it, and the tick record (sim/score.js stepTo).
          sx: 0, sz: 0, sh: 0, lx: 0, lz: 0, lh: 0, rec: { tick: 0, alpha: 1 },
          // The tick its body glides through in the shader (_glide), or -1; the frame the ground was last read.
          coast: -1, gliding: false, probedAt: 0,
          home: null, aim: 0,
          // The phrase playing: the score's or the rejoin's, its bounds, the tick it was entered on, its dice.
          phrase: null, phraseStart: 0, phraseEnd: 0, phraseTick0: 0, phraseEndTick: 0, phraseIndex: 0, chapter: 0, rand: null, rejoin: null,
          // The activity, the steps it has left, the clip playing, when that step began and the tick it ends on; `dur` is that step's whole length, so a puppet taken mid-step joins the clip where it already is, and `cycle` the clip's own length, for the ear's footfall clock. `cue` counts steps, and is how a puppet tells a fresh step from the one it is playing.
          act: 'stand', queue: [], clip: 'idle', stepStart: 0, stepEndTick: 0, dur: 0, cycle: 0, cue: 0, speed: 0, pace: 1,
          // Live: `{ mode, by, anchor, sendTick, rand }` while after a lure (hands.js lures: kind, x, y, z, by), the lure itself, and the ticks of detour left before it is re-aimed at it.
          live: null, lure: null, held: 0, detour: 0, lookedT: -Infinity,
          // Seconds her torch has been held in it without a break (SINGE); whether its puppet wears the hurt red.
          singe: 0, red: false,
          // What a live body faces and follows -- the lure, her head, or a peer's anchor (`mark`) -- and how near it stops.
          goal: null, near: 0, mark: { x: 0, z: 0 },
          // The ladder rung it is on, CARD_RUNGS being past the last rung and so neither drawn nor simulated.
          lod: CARD_RUNGS, puppet: null,
          // Whether the card is the thing this animal should be drawing, and how
          // far through the dissolve into or out of that it is (1 is settled).
          cardWant: false, cardP: 1,
          // Where its card was last drawn, for the dissolve on a seized one's drop.
          cardMat: new THREE.Matrix4(),
          // Its id in the card pool while a card is drawn (-1 otherwise), and the frame it was last drawn on.
          card: -1, cardDrawn: -1,
          // Where the ground under it was last read: a probe frame re-reads it only once the body has moved off that spot.
          px: NaN, pz: NaN,
        })
      }
      // `picture`: the species' card in the pool, -1 until bakeCards, and the rung draws nothing until then.
      return { ...sp, plain, materials, picture: -1, slots, free: slots.slice(), puppets: [], freePuppets: [], asset: null }
    })

    this.tiles = new Map()
    this.later = null
    // tileKey -> the roll of a tile that is not resident, for the dragons' questions; the longest unasked forgotten past ROLLED_TILES.
    this.rolled = new Map()
    // Every woken animal by its key, and the room's latest anchor by key (apply), kept through sleep so a waking animal is born where the room has it.
    this.byKey = new Map()
    this.anchored = new Map()
    // key -> { hp, at }: what torches have cost each animal, and when last (SINGE), hers and the room's, kept through sleep.
    this.scars = new Map()
    // key -> the meals a pet has eaten (MEAL), hers and the room's, kept through sleep.
    this.meals = new Map()
    // key -> { at, n }: when a pet was last petted, and how many times (PET), hers and the room's; the hands that may pet one this frame (main.js), and their strokes.
    this.pats = new Map()
    this.petters = NO_LURES
    this.strokes = new Strokes()
    // The anchors this client owes the room (pending).
    this.outbox = []
    // Where her head was when the tiles were last walked.
    this.walkedX = Infinity
    this.walkedZ = Infinity
    this.frame = 0
    this.last = null
    this.loaded = false
    // Candidates whose seat held but that found no free slot; animal-frames in sight with no free puppet, and so not drawn; ticks replayed this frame, and animals still behind the clock after them.
    this.overflow = 0
    this.starved = 0
    this.replayed = 0
    this.behind = 0
    // Puppets outliving the animal they were: whatever unloaded with its tile, dissolving on the spot.
    this.fading = []
    // Animals her torches brought to 0 hp, lying where they fell ({ c, at, x, y, z, heading }), each seized off its spawn for good.
    this.corpses = []
    // The card rung: ids in the shared pool, enough for every slot plus the dropped kills still dissolving ({ id, p }); the animals holding one.
    const cardIds = this.species.length * MAX + KILL_CARDS
    const cardBudget = cards.claim('wildlife', Math.min(32, cardIds))
    this.litterCards = cards
    this.cardView = PropArena.over(cards.meshes, cardIds, 'v2-wildlife-card', { budget: cardBudget })
    for (let i = 0; i < cardIds; i++) {
      this.cardView.addInstance(0)
      this.cardView.setVisibleAt(i, false)
    }
    this.cardIds = Array.from({ length: cardIds }, (_, i) => i)
    this.carded = new Set()
    this.fadingCards = []
    // Her chanterelle's dark (madden), which the pooled cards take as a colour.
    this.dark = 0
    this.lures = NO_LURES
    // Her lit torch tips this frame (SINGE); her swung blade's points (SWORD), set by the caller, and when each animal was last cut.
    this.torches = NO_LURES
    this.blades = NO_LURES
    this.cuts = new Map()
    // Her head this frame, what a wary animal flees and a tame one follows.
    // Her head, and the head the animal being stepped heeds: hers, or underground for one not under with her, the cave's apron.
    this._head = { x: Infinity, y: Infinity, z: Infinity }
    this.head = this._head
    // One-shots since the ear last drained them (voices).
    this.said = []

    if (assets) {
      this.setAssets(assets)
      this.ready = Promise.resolve(true)
    } else {
      this.lazy = lazyLoad(() => this.load())
      this.ready = this.lazy.ready
    }
  }

  async load() {
    const loaded = await Promise.all(this.species.map((sp) => loadQuadrupedGlb(sp.glb, [...CLIPS, ...sp.pets])))
    // Alternate coats ride the baked body only; a skinned puppet is left in its plain one.
    if (puppetMode() === 'baked') await Promise.all(this.species.map(async (sp, i) => { loaded[i].skins = await loadSkins(sp.key) }))
    this.setAssets(Object.fromEntries(this.species.map((sp, i) => [sp.key, loaded[i]])))
    return true
  }

  /** One loaded asset per species, keyed by SPECIES.key. */
  setAssets(assets) {
    for (const sp of this.species) {
      const asset = assets[sp.key]
      if (!asset) throw new Error(`Wildlife.setAssets: nothing for ${sp.key}`)
      if (!(asset.span > 0) || !(asset.width > 0) || !(asset.height > 0)) throw new Error(`Wildlife.setAssets: ${sp.key} has no body extents -- re-ship it`)
      for (const gait of [...sp.gaits, ...sp.follow].map(([g]) => g).concat(sp.flee === undefined ? [] : [sp.flee])) if (!(asset.gait[gait] > 0)) throw new Error(`Wildlife.setAssets: ${sp.key} has no ground speed for its ${gait}`)
      sp.asset = asset
      // The ladder's rungs are a ratio of the body's LARGEST extent (critters.js), and `size` is its length: for a four-legged animal those are the same thing, and `bulk` says so rather than assuming it.
      sp.bulk = Math.max(asset.span, asset.width, asset.height) / asset.span
      sp.durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
      sp.paces = Object.fromEntries(Object.keys(asset.gait).map((g) => [g, sp.pace?.[g] ?? 1]))
      sp.plain.map = asset.map
      sp.plain.needsUpdate = true
      if (asset.skins) setSkins(sp.plain, asset.skins, SKIN_GLOW.now)
      for (const mats of sp.materials) {
        for (const m of [mats.in, mats.out]) {
          m.map = asset.map
          m.needsUpdate = true
        }
        sp.puppets.push(makePuppet(asset, mats, { clipFade: FADE_S, oneShot: ONE_SHOT }))
      }
      sp.freePuppets = sp.puppets.slice()
    }
    // A hunter's flat-out run is set off its prey's, at the two species' nominal sizes, where this room holds both.
    const nominal = (sp, gait) => sp.asset.gait[gait] * sp.paces[gait] * sp.asset.sizeM * sp.scale / sp.asset.span
    for (const sp of this.species) {
      const prey = sp.preys && this.species.find((p) => p.key === sp.preys[0])
      if (prey) sp.paces[sp.flee] = (CHASE.ofPrey * nominal(prey, prey.flee)) / (sp.asset.gait[sp.flee] * sp.asset.sizeM * sp.scale / sp.asset.span)
    }
    this.loaded = true
  }

  /**
   * Photograph each species for its card rung: the body posed in `idle` through
   * a throwaway puppet, because a quadruped's vertices sit on the rig's diagonal
   * and mean nothing until the bones have moved them. Needs the renderer, so the
   * world calls it once the GLBs have landed.
   */
  bakeCards(renderer) {
    if (!this.loaded) throw new Error('Wildlife.bakeCards: the GLBs have not landed')
    for (const sp of this.species) {
      const asset = sp.asset
      const flat = new THREE.MeshBasicMaterial({ map: asset.map, toneMapped: false })
      // Puppet wants the three-material shape; unlit for the photograph, the same one for every state it might pick.
      const p = new Puppet(asset, { plain: flat, in: flat, out: flat, uCut: { value: 1 } }, { clipFade: FADE_S, oneShot: ONE_SHOT })
      p.show(0)
      p.play('idle')
      p.step(0)
      p.group.updateMatrixWorld(true)
      // In the unit frame the puppet's meshes are in, so one `k` scales both and the handover is the same animal at the same size; as wide as the body's longest side, since the one picture stands in for every side of it.
      const bounds = { halfX: asset.span / 2, halfZ: asset.width / 2, height: asset.height }
      sp.picture = this.litterCards.addPicture({ ...cardPicture('heading', bounds), creature: true })
      this.litterCards.bake(renderer, sp.picture, p.group, asset.map, bounds, 'heading')
      p.release()
      p.skeleton.dispose()
      flat.dispose()
    }
  }

  /**
   * The ground at (x, z) an animal may stand on, or null: the height field,
   * gentle, dry, below the cold and not avoided. Pure in position -- see the header -- so
   * every client plans the same walk. A `pet` goes where she does: up into the snow and between the houses. `snow`: whether it goes into the snow.
   * The normal there goes into `_norm`.
   */
  seat(x, z, pet = false, snow = pet) {
    if (this._in !== null) return this._caveSeat(x, z)
    if (this.avoid !== null && this.avoid(x, z, pet)) return null
    const y = this.height.heightAt(x, z)
    if (this.water.isSubmerged(x, z, y)) return null
    if (!snow && y > this.height.snowLineAt(x, z) - SNOW_MARGIN) return null
    this.height.normalAt(x, z, undefined, _norm)
    if (Math.acos(Math.min(1, _norm.y)) > MAX_SLOPE) return null
    return y
  }

  /** Whether ground she walked at (x, z) in cave `w` is one to warp a pet onto, its height then in this._behindY: a seat read from her floor, or from up to CAVE_BACK_UP m over it where she came down a slope. */
  _standsBehind(w, x, z) {
    const own = w.hintY
    let y = null
    for (let up = 0; up <= CAVE_BACK_UP && y === null; up += 1.5) {
      w.hintY = this._floor + up
      y = this.seat(x, z)
    }
    w.hintY = own
    this._behindY = y
    return y !== null
  }

  /** Where feet near `y0` stand at (x, z) in the cave this._in, the normal there into `_norm` and whether they paddle into this._afloat: its floor, or `this._draft` under the surface of water deeper than that; NaN where the roof is too low over the water. */
  _caveStand(x, z, y0) {
    const w = this._in
    const y = w.heightAt(x, z, y0)
    const level = w.trueWaterAt(x, z, y0)
    this._afloat = level !== null && level - y > this._draft
    if (!this._afloat) { w.normalAt(x, z, undefined, _norm, y0); return y }
    _norm.x = 0; _norm.y = 1; _norm.z = 0
    return w.ceilingAt(x, z, level, level + PADDLE_AIR_M) < level + PADDLE_AIR_M ? NaN : level - this._draft
  }

  /** seat in the cave this._in about the animal's feet: where they stand (_caveStand) within a step up or a drop down, gentle and clear of stone. */
  _caveSeat(x, z) {
    const w = this._in, y0 = w.hintY
    const y = this._caveStand(x, z, y0)
    if (!(y <= y0 + 0.6 && y >= y0 - 1.5)) return null
    if (w.obstacleAt(x, z, _stone) !== null) return null
    if (Math.acos(Math.min(1, _norm.y)) > MAX_SLOPE) return null
    return y
  }

  /**
   * A tile's spawns: where each animal stands before anything has moved it, and
   * what it is. Rolling one costs a seat test and nothing else -- no slot, no
   * puppet, no plan -- because most of a tile's spawns are asleep most of the
   * time, and a spawn asleep costs a distance. Its key is the tile and its
   * index in the roll, which every client rolls alike. (Not the tile's seed:
   * tileSeed gives mirror tiles at odd coordinates the same one.)
   */
  _roll(tx, tz) {
    const rand = mulberry32(tileSeed(tx, tz, this.seed))
    const t = { tx, tz, spawns: [] }
    let i = 0
    for (const sp of this.species) {
      const want = DENSITY * sp.rate * TILE * TILE
      const n = Math.floor(want) + (rand() < want % 1 ? 1 : 0)
      for (let j = 0; j < n; j++, i++) {
        const x = (tx + rand()) * TILE
        const z = (tz + rand()) * TILE
        const size = sp.asset.sizeM * sp.scale * (1 + (rand() * 2 - 1) * sp.vary)
        const heading = rand() * Math.PI * 2
        const y = this.seat(x, z)
        if (y === null) continue
        const lodSize = size * sp.bulk
        t.spawns.push({
          sp, key: `${sp.prefix}:${tx},${tz}:${i}`, x, y, z, nx: _norm.x, ny: _norm.y, nz: _norm.z, size, heading,
          // The one home object its plans are from, whether the plan came before or after it woke: a chapter's first phrase is from it by identity.
          home: { x, z, heading },
          // Where the mesh gives way to the card, where the card gives way to nothing, and where the placement stops being worth remembering.
          cull: cullRange(lodSize), card: cullRange(lodSize, CARD_RUNGS), forget: forgetRange(lodSize, CARD_RUNGS),
          // Struck by a dragon: not woken until the world time its chapter turns.
          lodSize, slot: null, deadUntil: 0, post: null,
        })
      }
    }
    this.posts.forEach((p, k) => { if (Math.floor(p.x / TILE) === tx && Math.floor(p.z / TILE) === tz) t.spawns.push(this._posted(p, `${tx},${tz}:${POST_I + k}`)) })
    return t
  }

  /** The spawn of post `p` (the constructor's `posts`): a fox of its own, living at its den and at its place by the fence while atPost says so (_planPost). */
  _posted(p, at) {
    const sp = this.species.find((s) => s.key === 'fox')
    const { fence, den } = p.ground((x, z) => this.seat(x, z, true) !== null, (x, z) => this.seat(x, z, false, true) !== null)
    // A town may lie in the snow, and its foxes with it.
    den.snow = true
    const y = this.seat(fence.x, fence.z, true)
    const size = sp.asset.sizeM * sp.scale
    const lodSize = size * sp.bulk
    const key = `${sp.prefix}:${at}`
    this.coats.fix(key, p.skin)
    const s = {
      sp, key, x: fence.x, y, z: fence.z, nx: _norm.x, ny: _norm.y, nz: _norm.z, size, heading: fence.heading, home: fence,
      cull: cullRange(lodSize), card: cullRange(lodSize, CARD_RUNGS), forget: forgetRange(lodSize, CARD_RUNGS), lodSize, slot: null, deadUntil: 0, post: { fence, den, walkS: 0 },
    }
    const who = { sp, k: size / sp.asset.span }
    s.post.walkS = Math.ceil(this._travel(who, { ...den, heading: fence.heading }, fence, 'trot') + Math.PI / TURN_RATE + 2 * HOME_PAD_S)
    return s
  }

  /** The tile becoming resident: the roll the dragons may already have asked for, else a fresh one. */
  _grow(tx, tz) {
    const key = tileKey(tx, tz)
    let t = this.rolled.get(key)
    if (t) this.rolled.delete(key)
    else t = this._roll(tx, tz)
    // A pet kept off this tile comes home to it.
    const kept = this.kept.spawns
    for (let i = 0; i < t.spawns.length; i++) {
      const j = kept.findIndex((s) => s.key === t.spawns[i].key)
      if (j >= 0) t.spawns[i] = kept.splice(j, 1)[0]
    }
    return t
  }

  /** The tile (tx, tz) resident or not: the resident one, or the same roll from a bounded cache. */
  _tileOf(tx, tz) {
    const key = tileKey(tx, tz)
    const t = this.tiles.get(key) ?? this.rolled.get(key)
    if (t) return t
    const rolled = this._roll(tx, tz)
    if (this.rolled.size >= ROLLED_TILES) this.rolled.delete(this.rolled.keys().next().value)
    this.rolled.set(key, rolled)
    return rolled
  }

  /** The spawn keyed `key`, woken or not, resident or not; a key no tile rolled throws. */
  _spawnOf(key) {
    const m = /^[a-z]+:(-?\d+),(-?\d+):\d+$/.exec(key)
    const s = this.waits.spawns.find((c) => c.key === key) ?? this.kept.spawns.find((c) => c.key === key) ?? (m &&this._tileOf(Number(m[1]), Number(m[2])).spawns.find((c) => c.key === key))
    if (!s) throw new Error(`Wildlife: no animal keyed ${key}`)
    return s
  }

  /** What a plan needs of the animal `key` -- its home, its species, its scale -- from the live animal or from its spawn. */
  _whoOf(key) {
    const c = this.byKey.get(key)
    if (c) return c
    const s = this._spawnOf(key)
    return { key, home: s.home, sp: s.sp, size: s.size, k: s.size / s.sp.asset.span, spawn: s }
  }

  /** A spawn woken into a live animal at world time `now`, placed where the room's anchor or its score has it, or null when the pool is out of slots. */
  _wake(s, now) {
    const c = s.sp.free.pop()
    if (!c) { this.overflow++; return null }
    c.sp = s.sp
    c.spawn = s
    c.key = s.key
    c.home = s.home
    c.y = s.y
    c.nx = s.nx; c.ny = s.ny; c.nz = s.nz
    this._grown(c, s.size)
    c.lod = CARD_RUNGS
    c.puppet = null
    c.cardWant = false
    c.cardP = 1
    c.under = false
    c.afloat = false
    c.coast = -1
    c.gliding = false
    s.slot = c
    this.byKey.set(c.key, c)
    this._replace(c, now)
    this._countCoat(c)
    c.rec.alpha = 1
    this._pose(c)
    return c
  }

  /** One more animal of a play session for coats.js to count, unless it is someone's pet, which keeps its coat. */
  _countCoat(c) { if (!this.lost.has(c.key) && !this._followed(c.spawn)) this.coats.woke(c.sp.key, c.key) }

  /**
   * A live animal back to a spawn: the slot returns to the pool and the score
   * keeps its place. `fade` leaves its puppet behind to dissolve on the spot --
   * the animal is gone, its body is not -- and is false only where there is
   * nothing left to fade on.
   */
  _sleep(s, fade = true) {
    const c = s.slot
    if (!c) return
    if (fade && c.puppet) {
      c.puppet.show(-1)
      this.fading.push({ sp: c.sp, puppet: c.puppet })
      c.puppet = null
    } else {
      this._releasePuppet(c)
    }
    this._uncard(c)
    this.byKey.delete(c.key)
    this.score.forget(c.key)
    c.spawn = null
    c.live = c.rejoin = c.lure = null
    c.under = false
    s.slot = null
    s.sp.free.push(c)
  }

  /** The tile no longer resident: its animals asleep, but for pets (_followed), kept stepped wherever they have followed her or a peer. */
  _leave(t, fade = true) {
    for (const s of t.spawns) {
      if (fade && this._followed(s)) this.kept.spawns.push(s)
      else this._sleep(s, fade)
    }
    t.spawns.length = 0
  }

  /** Whether it is live at her heel, hers: tame, shying from a hurt (SHY_M), or a pet stag charging a dragon. */
  _hers(c) {
    return c.live !== null && PET_MODES.has(c.live.mode) && c.live.by === null && this.her !== null
  }

  /** Whether the spawn's animal follows someone: her (_hers), or a peer by their last anchor of it. */
  _followed(s) {
    return (s.slot !== null && this._hers(s.slot)) || this._peersAt(s.key) !== null
  }

  /** The last anchor of the animal `key` while it is a peer's pet and that is fresh, or null. */
  _peersAt(key) {
    const a = this.anchored.get(key)
    return a !== undefined && a[8] !== null && PET_MODES.has(a[7]) && this.last - a[1] < ANCHOR_STALE_S ? a : null
  }

  /**
   * She goes underground: her pets of CAVE_LEAD.kinds near `apron` (the
   * mouth's, { x, y, z }) set down inside `door` ({ x, y, z, dx, dz }, world,
   * facing in) to stand on `walk` (caves/walk.js); every other animal heeds
   * the apron as her head while she is down.
   */
  goUnder(walk, apron, door, now) {
    this.cave = { walk, apron }
    let n = 0
    for (const c of this.byKey.values()) {
      if (!this._hers(c) || !CAVE_LEAD.kinds.includes(c.sp.key) || Math.hypot(c.sx - apron.x, c.sz - apron.z) > KEEP_UP.m) continue
      const side = (n % 2 ? -1 : 1) * Math.ceil(n / 2) * CAVE_LEAD.side
      this._setDown(c, door.x + door.dx * CAVE_LEAD.door - door.dz * side, door.y, door.z + door.dz * CAVE_LEAD.door + door.dx * side, Math.atan2(-door.dz, door.dx), now)
      c.under = true
      n++
    }
  }

  /** She surfaces at `at` ({ x, y, z }) facing (fx, fz): her pets under with her set down behind her. */
  goUp(at, fx, fz, now) {
    let n = 0
    for (const c of this.byKey.values()) {
      if (!c.under || c.live.by !== null) continue
      const side = (n % 2 ? -1 : 1) * Math.ceil(n / 2) * CAVE_LEAD.side
      this._setDown(c, at.x - fx * CAVE_LEAD.door - fz * side, at.y, at.z - fz * CAVE_LEAD.door + fx * side, Math.atan2(-fz, fx), now)
      c.under = false
      n++
    }
    this.cave = this.leads = this.cavers = null
  }

  /** A live animal put at (x, y, z) heading `h`, its ground read afresh and the room owed its anchor. */
  _setDown(c, x, y, z, h, now) {
    c.sx = c.lx = c.x = x
    c.sz = c.lz = c.z = z
    c.sh = c.lh = h
    c.y = y
    c.px = NaN
    c.way = headway()
    c.live.sendTick = tickOf(now)
  }

  /** Hand the tile enters to a BuildScheduler (critters.js TileQueue), each held while her eyes are over RADIUS from it. */
  schedule(scheduler, opts) {
    TileQueue.schedule(this, scheduler, TILE, RADIUS, (tx, tz) => this._grow(tx, tz), opts)
  }

  /** Rebuild every tile around (cx, cz). Boot, and whenever the ground moves under her. Nothing fades: the ground a body was standing on is not there to fade on. The room's anchors are kept. */
  place(cx, cz) {
    for (const c of [...this.byKey.values()]) if (this._hers(c)) this._lose(c, this.last)
    for (const t of this.tiles.values()) this._leave(t, false)
    this._leave(this.kept, false)
    for (const s of this.waits.spawns) this._sleep(s, false)
    for (const f of this.fading) this._park(f.puppet, f.sp)
    this.fading.length = 0
    for (const f of this.fadingCards) this._freeCard(f.id)
    this.fadingCards.length = 0
    this.tiles.clear()
    if (this.later) this.later.clear()
    this.rolled.clear()
    this.overflow = 0
    if (!this.loaded) return
    walkTiles(this.tiles, cx, cz, TILE, RADIUS, (tx, tz) => this._grow(tx, tz), (t) => this._leave(t))
    this.walkedX = cx
    this.walkedZ = cz
    this._rewait()
  }

  /** Her pet lost to her at `now` where it stands: waiting there, and the room told (WAIT). */
  _lose(c, now) {
    const at = { x: c.sx, y: c.y, z: c.sz, heading: c.sh }
    const meals = this.meals.has(c.key) ? this.meals.get(c.key) : null
    const pat = this.pats.get(c.key)
    this.outbox.push([c.key, now, at.x, at.y, at.z, at.heading, -1, WAIT, null, null, null, meals, pat ? pat.at : null, pat ? pat.n : null])
    this._wait(c.key, { ...at, mine: true })
  }

  /** The animal `key` waiting at `at` ({ x, y, z, heading, mine }) for whoever lost it (LOST): whatever of it is awake put to sleep, its plans forgotten, and its spawn moved home to there. */
  _wait(key, at) {
    const c = this.byKey.get(key)
    if (c) this._sleep(c.spawn, false)
    this.score.forget(key)
    this.freeScore.forget(key)
    this.anchored.delete(key)
    this.lost.set(key, at)
    const i = this.waits.spawns.findIndex((s) => s.key === key)
    if (i >= 0) this.waits.spawns.splice(i, 1)
    if (this.loaded) this.waits.spawns.push(this._waiting(key, at))
  }

  /** The rolled spawn `key`, moved home to `at`. */
  _waiting(key, at) {
    const m = /^[a-z]+:(-?\d+),(-?\d+):\d+$/.exec(key)
    const s = m && this._tileOf(Number(m[1]), Number(m[2])).spawns.find((r) => r.key === key)
    if (!s) throw new Error(`Wildlife: no animal keyed ${key} to wait`)
    return { ...s, x: at.x, y: at.y, z: at.z, heading: at.heading, home: { x: at.x, z: at.z, heading: at.heading }, slot: null, deadUntil: 0 }
  }

  /** A waiting spawn for every lost pet that has none: those lost before the species had loaded. */
  _rewait() {
    if (!this.loaded) return
    for (const [key, at] of this.lost) if (!this.waits.spawns.some((s) => s.key === key)) this.waits.spawns.push(this._waiting(key, at))
  }

  /** The lost pet `key` waiting no more: its spawn, awake or not, back on its own tile where that is resident, else kept with her pets. */
  _unwait(key) {
    this.lost.delete(key)
    const i = this.waits.spawns.findIndex((s) => s.key === key)
    if (i < 0) return
    const [s] = this.waits.spawns.splice(i, 1)
    const m = /^[a-z]+:(-?\d+),(-?\d+):\d+$/.exec(key)
    const t = this.tiles.get(tileKey(Number(m[1]), Number(m[2])))
    const j = t ? t.spawns.findIndex((r) => r.key === key) : -1
    if (j >= 0) t.spawns[j] = s
    else this.kept.spawns.push(s)
  }

  /** A pet of hers waiting, awake within LOST.m of her on the overworld: it knows her, calls, and is hers again. */
  _found(s, now) {
    const c = s.slot
    if (!this.lost.get(s.key).mine || c === null || c.live !== null || this.her === null || this.cave !== null || this.swimming || this.indoors) return false
    const h = this._head
    if (Math.hypot(h.x - c.sx, h.z - c.sz) > LOST.m || Math.abs(h.y - c.y) > LOST.m) return false
    this._golive(c, 'tame', null, null, now)
    this._say(c)
    this._owe(c, now, 'tame')
    return true
  }

  /** Her pets, following her or lost and waiting, `{ key, x, y, z, heading, meals, plain }` each: what a save or a room change keeps of them. */
  pets() {
    const out = []
    const meals = (key) => (this.meals.has(key) ? this.meals.get(key) : 0)
    for (const c of this.byKey.values()) if (this._hers(c)) out.push({ key: c.key, x: c.sx, y: c.y, z: c.sz, heading: c.sh, meals: meals(c.key), plain: this.coats.isPlain(c.key) })
    for (const [key, { x, y, z, heading, mine }] of this.lost) if (mine) out.push({ key, x, y, z, heading, meals: meals(key), plain: this.coats.isPlain(key) })
    return out
  }

  /** Her pets as `pets()` had them, each waiting where it was (a load, or back in this room); any following her now goes wild. */
  restorePets(pets, now) {
    for (const c of [...this.byKey.values()]) if (this._hers(c)) this._unlive(c, now)
    for (const [key, at] of [...this.lost]) if (at.mine) this._unwait(key)
    for (const p of pets) {
      if (p.meals > 0) this.meals.set(p.key, p.meals)
      if (p.plain) this.coats.keep(p.key)
      this._wait(p.key, { x: p.x, y: p.y, z: p.z, heading: p.heading, mine: true })
    }
    this.recount = true
  }

  get stats() {
    const alive = {}
    const puppets = {}
    // Drawn animals and the triangles they cost, split by MESH rung, so which rung a creature is on is a number to read and not a thing to squint at. The card rung has no tier and is counted on its own.
    const lod = Array.from({ length: LOD_RUNGS }, () => ({ n: 0, tris: 0 }))
    const cards = this.carded.size + this.fadingCards.length
    for (const sp of this.species) {
      alive[sp.key] = MAX - sp.free.length
      puppets[sp.key] = sp.puppets.length - sp.freePuppets.length
      for (const c of sp.slots) {
        if (c.spawn === null || c.lod >= LOD_RUNGS) continue
        lod[c.lod].n++
        lod[c.lod].tris += sp.asset.tiers[c.lod].index.count / 3
      }
    }
    return { alive, puppets, lod, cards, tiles: this.tiles.size, overflow: this.overflow, starved: this.starved, replayed: this.replayed, behind: this.behind }
  }

  /**
   * Every animal living this frame, for the ear (audio/ambience.js): the slots
   * themselves, with x, y, z, size, clip, cycle and speed on them, `speed > 0`
   * meaning it is walking a gait. A hidden layer is frozen and lists nothing;
   * nor does an animal past its last rung, which stands still whatever clip it
   * was on.
   */
  bodies(into) {
    if (!this.batch.visible) return into
    for (const sp of this.species) {
      for (const c of sp.slots) if (c.spawn !== null && c.lod < CARD_RUNGS) into.push(c)
    }
    return into
  }

  /** The living stag level with her on `walk` whose body (x, z) is within `pad` of, as WalkSurface.obstacleAt answers (body-push.js). */
  bodyAt(x, z, pad, out, skip, walk) {
    if (!this.batch.visible) return null
    for (const sp of this.species) {
      if (sp.key !== 'stag') continue
      for (const c of sp.slots) {
        if (c.spawn === null || c.lod === CARD_RUNGS || c.act === 'dead' || !walk.level(c.y, c.y + sp.asset.height * c.k)) continue
        if (shapeAt(x, z, c.x, c.z, c.heading, c.k, STAG_BODY, pad, out) !== null) return out
      }
    }
    return null
  }

  /** The calls since the last call (audio/ambience.js voiced), moved into `into`. */
  voices(into) {
    for (const v of this.said) into.push(v)
    this.said.length = 0
    return into
  }

  /** A wary animal's contented call, or another voice of its species', from where it stands. */
  _say(c, { sound, rule, rate, gain } = c.sp.call) {
    this.said.push({ sound, rule, x: c.sx, y: c.y, z: c.sz, rate: between(c.live.rand, rate), gain })
  }

  // -------------------------------------------------------------------------
  // PREY. The dragons (render/dragons.js) hunt the stags, and what they need
  // of this layer is a few verbs: the stags to roll a hunt over and where the
  // free plan has one at a moment (roster, spawnAt, poseAt), take it (kill),
  // draw it hanging from the talons (carry) and let it go (drop). A taken stag
  // is a slot with no spawn: it is off every tile and off its score, so
  // nothing here walks it, tiers it or lists it for the ear, and its spawn
  // sleeps to its chapter's turn so the tile does not wake a second stag where
  // the first stood. The slot and its puppet stay this layer's -- the pool
  // logic does not leak -- and come back to the pools on `drop`.
  // -------------------------------------------------------------------------

  /** The stags whose spawns lie within `range` of (x, z), resident or not, `{ key, x, z }` each in key order: what a dragon's hunt is rolled over. */
  roster(x, z, range, into = []) {
    const r2 = range * range
    for (let tx = Math.floor((x - range) / TILE); tx <= Math.floor((x + range) / TILE); tx++) {
      for (let tz = Math.floor((z - range) / TILE); tz <= Math.floor((z + range) / TILE); tz++) {
        for (const s of this._tileOf(tx, tz).spawns) {
          if (s.sp.key === 'stag' && (s.x - x) ** 2 + (s.z - z) ** 2 <= r2) into.push({ key: s.key, x: s.x, z: s.z })
        }
      }
    }
    into.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    return into
  }

  /** Where the animal `key` stands when nothing has moved it. */
  spawnAt(key) {
    const s = this._spawnOf(key)
    return { x: s.x, z: s.z }
  }

  /** Where the free plan has the animal `key` at world time `T`, `{ x, y, z, heading }` on the height field: the pose a stepped body would hold at that tick. */
  poseAt(key, T, into = { x: 0, y: 0, z: 0, heading: 0 }) {
    const at = this.freeScore.at(key, T)
    poseIn(at.phrase, tickOf(T) - tickAfter(at.start), into)
    into.y = this.height.heightAt(into.x, into.z)
    return into
  }

  /**
   * The stag `key` taken by a dragon at world time `now`, as cargo: a slot off
   * its spawn, gone limp (`dead`, which holds its last frame) -- the live slot
   * where the stag is awake, else one dressed from the spawn -- or null when the
   * pool is out. The spawn is not woken again until its chapter turns: the
   * moment its cut plan says, or, struck off its plan, the chapter's end.
   */
  kill(key, now) {
    const s = this._spawnOf(key)
    // Felled by her torches: there is no stag left to take.
    if (s.deadUntil === Infinity) return null
    const at = this.score.at(key, now)
    s.deadUntil = at.phrase.kind === 'dead' ? at.start + at.phrase.dur : chapterOf(now, key, this.score.chapterS).start + this.score.chapterS
    if (s.slot) return this._seize(s.slot)
    this.score.forget(key)
    const c = s.sp.free.pop()
    if (!c) { this.overflow++; return null }
    c.sp = s.sp
    c.spawn = null
    c.key = s.key
    c.size = s.size
    c.k = s.size / s.sp.asset.span
    c.lod = CARD_RUNGS
    c.puppet = null
    c.cardWant = false
    c.cardP = 1
    return this._limp(c, s)
  }

  /** A live stag out of the world: off its spawn, off every list, its slot the caller's. */
  _seize(c) {
    if (c.spawn === null) throw new Error('Wildlife.seize: that animal is not in the world')
    const s = c.spawn
    s.slot = null
    c.spawn = null
    this.byKey.delete(c.key)
    this.score.forget(c.key)
    return this._limp(c, s)
  }

  /** The slot on the dead clip from its start, held its whole length, so a puppet taking it over mid-carry plays the slump and clamps. */
  _limp(c, s) {
    c.lodSize = s.lodSize
    c.act = 'dead'
    c.live = c.rejoin = c.lure = null
    c.queue.length = 0
    c.clip = 'dead'
    c.cue++
    c.dur = c.sp.durations.dead
    c.stepStart = NaN
    c.cycle = c.dur
    c.speed = 0
    c.pace = 1
    return c
  }

  /**
   * One frame of a seized stag drawn from `matrix` -- the carrier's talons, or
   * a point on the nest floor -- `dist` metres from her head: its own species'
   * mesh rungs while the ladder says mesh, and past them its card, standing
   * upright under the talons (or on the nest spot) for as long as the carrier
   * is drawn (`shown`) -- the kill's own card reach does not apply, because a
   * dragon she can see carrying nothing is the wrong picture at any range.
   * Hanging, the body's back is at the matrix and the rest of it sags below;
   * `lain`, the mesh is rolled onto its flank with the flank on the matrix.
   * Called after update(), whose sweep would otherwise take the card back.
   */
  carry(c, matrix, dist, dt, lain = false, shown = true) {
    if (c.spawn !== null || c.act !== 'dead') throw new Error('Wildlife.carry: that animal was not seized')
    const tier = critterTier(c.lodSize, dist, c.lod, LOD_RUNGS)
    c.lod = tier
    matrix.decompose(_pos, _quat, _scl)
    c.x = _pos.x; c.y = _pos.y; c.z = _pos.z
    const { width, height } = c.sp.asset
    this._wantCard(c, tier === LOD_RUNGS && shown)
    if (c.cardP < 1) c.cardP = stepLodFade(c.cardP, dt)
    if (c.cardWant || c.cardP < 1) {
      // Upright on the nest spot, or its feet GRIP of its height under the talons, where the mesh's would be.
      this._cardAt(c, lain ? c.cardMat.copy(matrix) : c.cardMat.multiplyMatrices(matrix, _hang.makeTranslation(0, -GRIP * height, 0)))
    }
    if (tier >= LOD_RUNGS) {
      if (!c.puppet) return
      c.puppet.show(-1)
      c.puppet.step(dt)
      if (c.puppet.done) this._releasePuppet(c)
      return
    }
    const puppet = this._takePuppet(c, 0)
    if (!puppet) return
    puppet.show(tier)
    puppet.play(c.clip, c.cue)
    // Carried, there is no ground under its feet.
    puppet.unplant()
    puppet.mixer.timeScale = 1
    puppet.step(dt)
    // Body-local offsets, so the matrix's own scale and yaw carry them.
    const body = lain
      ? _mat.makeTranslation(0, LAIN * width, 0).multiply(_lay)
      : _mat.makeTranslation(0, -GRIP * height, 0)
    puppet.group.matrix.multiplyMatrices(matrix, body)
    puppet.group.matrixWorldNeedsUpdate = true
  }

  /** A woken animal felled at `at` out of the world and onto the ground where it stands, for update() to draw until it dissolves. */
  _fell(c, at) {
    const { x, y, z, heading } = c
    this._seize(c)
    this.corpses.push({ c, at, x, y, z, heading })
  }

  /** A seized stag let go: its body -- puppet or card -- dissolves where it is (or vanishes, with `fade` off, when the ground has gone) and the slot goes back to the pool. */
  drop(c, fade = true) {
    if (c.spawn !== null || c.act !== 'dead') throw new Error('Wildlife.drop: that animal was not seized')
    if (fade && c.puppet) {
      c.puppet.show(-1)
      this.fading.push({ sp: c.sp, puppet: c.puppet })
      c.puppet = null
    } else {
      this._releasePuppet(c)
    }
    if (fade && c.card >= 0) {
      // Where carry() last drew it; a card still arriving is sent out from as far as it got.
      this._wantCard(c, false)
      this.fadingCards.push({ id: c.card, p: c.cardP })
      this.carded.delete(c)
      c.card = -1
    } else {
      this._uncard(c)
    }
    c.cardWant = false
    c.cardP = 1
    c.act = 'stand'
    c.lod = CARD_RUNGS
    c.sp.free.push(c)
  }

  // -------------------------------------------------------------------------
  // The plan: a chapter of phrases, closed-form, the same on every client.
  // -------------------------------------------------------------------------

  /** `act` as a queue of (clip, seconds) steps, every step a whole number of ticks. */
  _steps(sp, act, rand) {
    const d = sp.durations
    switch (act) {
      case 'stand': return [['idle', onGrid(between(rand, STAND_S))]]
      case 'graze': case 'beg': case 'eat': {
        const chews = Math.round(between(rand, act === 'eat' ? EAT_CHEWS : GRAZE_LOOPS))
        return [['eat-down', onGrid(d['eat-down'])], ['eat-loop', onGrid(chews * d['eat-loop'])], ['eat-up', onGrid(d['eat-up'])]]
      }
      case 'rest': {
        // Each is a whole round trip -- down, hold, up -- so it is played once and timed by its own length.
        const clip = rand() < 0.5 ? 'sit' : 'lie'
        return [[clip, onGrid(d[clip])]]
      }
      case 'sit': return [['sit', onGrid(d.sit + between(rand, SIT_S))]]
      case 'dig': return [['dig', onGrid(between(rand, DIG_S))], ['alert', onGrid(between(rand, ALERT_S))]]
      case 'notice': return [['alert', onGrid(d.alert)]]
      case 'startle': return [['alert', onGrid(STARTLE_S)]]
      case 'strike': return [['alert', onGrid(MAD.strikeS)], ['idle', onGrid(MAD.idleS)]]
      case 'flee': return [[sp.flee, onGrid(FLEE_S)]]
      case 'look': return [['alert', onGrid(FEAR.lookS)]]
      case 'gaze': return [['idle', onGrid(between(rand, GAZE_S))], ['alert', onGrid(d.alert)]]
      case 'point': return [['alert', onGrid(FOX_IDLE.yipS)], ['alert', onGrid(FOX_IDLE.yipS)], ['lie', onGrid(d.lie)]]
      default: throw new Error(`Wildlife: no activity named ${act}`)
    }
  }

  /** A phrase standing at `from` through `steps`, turned to `heading` (its own by default) while it stands. */
  _still(kind, from, steps, heading = from.heading) {
    const dur = steps.reduce((s, st) => s + st[1], 0)
    return { kind, dur, from, to: { x: from.x, z: from.z, heading }, aim: heading, steps }
  }

  /**
   * A walk from `from` toward `aim` at `mps` on `gait`: the pivot to the aim,
   * then `walkTicks` straight ticks, ending exactly where those ticks put it.
   */
  _walkPhrase(kind, from, aim, gait, mps, walkTicks) {
    const turn = turnTicks(swing(from.heading, aim))
    const dist = walkTicks * mps * TICK_S
    const dur = (turn + walkTicks) * TICK_S
    return { kind, dur, from, to: { x: from.x + Math.cos(aim) * dist, z: from.z - Math.sin(aim) * dist, heading: aim }, aim, steps: [[gait, dur]], gait, mps, turn }
  }

  /** Whether (x, z) is ground an animal from `home` may walk: a seat, inside the tether. */
  _walkable(x, z, home) {
    return Math.hypot(x - home.x, z - home.z) <= TETHER_M && this.seat(x, z, false, home.snow) !== null
  }

  /** How many of `walkTicks` straight ticks from `from` along `aim` at `mps` stay on walkable ground that has a walkable straight line home: sampled every SAMPLE_M, clipped SAMPLE_M short of the first failure. */
  _clipWalk(from, aim, mps, walkTicks, home) {
    const cx = Math.cos(aim), sz = Math.sin(aim)
    const perTick = mps * TICK_S
    for (;;) {
      const dist = walkTicks * perTick
      let ok = 0
      for (let s = SAMPLE_M; ; s += SAMPLE_M) {
        const at = Math.min(s, dist)
        if (!this._walkable(from.x + cx * at, from.z - sz * at, home)) break
        ok = at
        if (at >= dist) break
      }
      let n = Math.min(walkTicks, Math.floor(ok / perTick))
      if (n <= 0) return 0
      // The way home from the end, so the chapter's last walk is on ground it can take.
      const ex = from.x + cx * n * perTick, ez = from.z - sz * n * perTick
      const back = Math.hypot(home.x - ex, home.z - ez)
      let clear = true
      for (let s = SAMPLE_M; s < back && clear; s += SAMPLE_M) {
        const u = s / back
        clear = this._walkable(ex + (home.x - ex) * u, ez + (home.z - ez) * u, home)
      }
      if (clear) return n
      walkTicks = n - Math.ceil(SAMPLE_M / perTick)
      if (walkTicks <= 0) return 0
    }
  }

  /** A roam from `from`: a gait by the species' weights for ROAM_S, aimed within TURN of the heading, or home within a quarter turn either way once past HOMING of the tether; a stand of the same length where the ground leaves too little walk. */
  _roam(c, from, rand) {
    const home = c.home
    const far = Math.hypot(from.x - home.x, from.z - home.z) > HOMING * TETHER_M
    const aim = far ? bearing(from, home) + (rand() - 0.5) * (Math.PI / 2) : from.heading + (rand() - 0.5) * TURN
    const gait = weighted(rand, c.sp.gaits)
    const mps = this._mps(c, gait)
    const dur = onGrid(between(rand, ROAM_S))
    const turn = turnTicks(swing(from.heading, aim))
    const want = ticksOf(dur) - turn
    const walkTicks = want >= MIN_WALK_TICKS ? this._clipWalk(from, aim, mps, want, home) : 0
    if (walkTicks < MIN_WALK_TICKS) return this._still('stand', from, [['idle', dur]])
    return this._walkPhrase('roam', from, aim, gait, mps, walkTicks)
  }

  /** The walk from `from` to `to` at the species' pace, or null when it is already there: as many ticks as reach it, and the ease and the snap take up the last centimetres. */
  _walkTo(c, from, to, gait = c.sp.gaits[0][0]) {
    const dist = Math.hypot(to.x - from.x, to.z - from.z)
    if (dist < 1e-3) return null
    const mps = this._mps(c, gait)
    const ph = this._walkPhrase('roam', from, bearing(from, to), gait, mps, Math.ceil(dist / (mps * TICK_S) - 1e-9))
    ph.to.x = to.x
    ph.to.z = to.z
    return ph
  }

  /** Metres a second on `gait` for an animal of scale `c.k`. */
  _mps(c, gait) { return c.sp.asset.gait[gait] * c.sp.paces[gait] * c.k }

  /** Seconds from `from` to `to` at the species' pace: the pivot and the straight. */
  _travel(c, from, to, gait = c.sp.gaits[0][0]) {
    const dist = Math.hypot(to.x - from.x, to.z - from.z)
    if (dist < 1e-3) return 0
    const mps = this._mps(c, gait)
    return turnTicks(swing(from.heading, bearing(from, to))) * TICK_S + dist / mps
  }

  /** The chapter `chapter` of animal `key`: its free plan, cut at the dragons' strike if one falls in it. */
  _plan(key, chapter, rand) {
    const chapterS = this.score.chapterS
    const start = chapter * chapterS + (keyHash(key) % chapterS)
    let phrases = this._planFree(key, chapter, rand)
    const c = this._whoOf(key)
    const run = this.species.some((sp) => sp.preys?.includes(c.sp.key)) ? this._chasedIn(this._spawnOf(key), chapter, start) : null
    if (run !== null) phrases = this._fled(c, phrases, start, run, rand)
    if (!this.hunter) return phrases
    const strike = this.hunter(key, start, start + chapterS)
    if (strike === null) return phrases
    if (!(strike >= start && strike < start + chapterS)) throw new Error(`Wildlife: a strike on ${key} at ${strike} is outside its chapter from ${start}`)
    return this._cut(phrases, start, strike)
  }

  /** `phrases` from the chapter starting at world time `start`, cut at world time `strike`: whole up to it, the phrase it falls in ended where the body is at the tick before, and `dead` from there to the chapter's end. */
  _cut(phrases, start, strike) {
    const out = []
    let t = 0
    let pose = phrases[0].from
    for (const ph of phrases) {
      if (t + ph.dur <= strike - start + 1e-9) {
        out.push(ph)
        t += ph.dur
        pose = ph.to
        continue
      }
      const dur = strike - start - t
      const to = poseIn(ph, tickAfter(strike) - 1 - tickAfter(start + t), { x: 0, z: 0, heading: 0 })
      const steps = []
      for (let left = dur, i = 0; left > 1e-9 && i < ph.steps.length; i++) {
        steps.push([ph.steps[i][0], Math.min(ph.steps[i][1], left)])
        left -= ph.steps[i][1]
      }
      out.push({ ...ph, dur, to, steps })
      pose = to
      break
    }
    const dur = this.score.chapterS - (strike - start)
    out.push({ kind: 'dead', dur, from: pose, to: pose, aim: pose.heading, steps: [['dead', dur]] })
    return out
  }

  /** The chapter `chapter` of animal `key` with no dragon in it and its prey not yet fled: _fill from home. */
  _planFree(key, chapter, rand) {
    const c = this._whoOf(key)
    const chapterS = this.score.chapterS
    if (c.spawn.post !== null) return this._planPost(c, chapter * chapterS + (keyHash(key) % chapterS), rand)
    return this._fill(c, chapter * chapterS + (keyHash(key) % chapterS), [], 0, c.home, rand)
  }

  /**
   * The chapter from `start` of an animal with a post: about its den, and at its place by the fence while atPost says so, setting out as that turns.
   * A turn within a walk of the chapter's end waits for the next chapter, which begins with the walk, so a chapter's ends are always at one place or the other.
   */
  _planPost(c, start, rand) {
    const { fence, den, walkS } = c.spawn.post
    const chapterS = this.score.chapterS
    const place = (t) => (this.atPost(start + Math.min(t, chapterS - walkS)) ? fence : den)
    const phrases = []
    let t = 0
    let pose = place(-walkS)
    let at = pose
    while (t < chapterS) {
      const to = place(t)
      if (to !== at) {
        const walk = this._walkTo(c, pose, to, 'trot')
        phrases.push(walk)
        t += walk.dur
        pose = walk.to
        at = to
      }
      let end = Math.ceil(t)
      while (end < chapterS && place(end) === at) end++
      // About the den it lives as any other does; at the fence it stands, sits and looks about, and does not stray.
      const who = { key: c.key, home: at, sp: c.sp, size: c.size, k: c.k }
      for (;;) {
        const act = weighted(rand, at === fence ? POST_ACTS : c.sp.acts)
        const ph = act === 'roam' ? this._roam(who, pose, rand) : this._still(act, pose, this._steps(c.sp, act, rand), at === fence ? at.heading : pose.heading)
        if (t + ph.dur + this._travel(c, ph.to, at) + HOME_PAD_S > end) break
        phrases.push(ph)
        t += ph.dur
        pose = ph.to
      }
      const back = this._walkTo(c, pose, at)
      if (back) { phrases.push(back); t += back.dur; pose = back.to }
      if (end > t) phrases.push(this._still('stand', pose, [['idle', end - t]], at.heading))
      pose = at
      t = end
    }
    return phrases
  }

  /** `phrases` (`t` seconds of the chapter from `start`, ending at `pose`) filled to the chapter's end: phrases by the species' weights, the night's thumb on the resting one, a hunter's chases where it sights prey, while the way home still fits; then the walk home and a stand at the home pose to the chapter's end. */
  _fill(c, start, phrases, t, pose, rand) {
    const chapterS = this.score.chapterS
    const home = c.home
    let chasedT = -Infinity
    const chased = c.sp.preys ? new Set() : null
    for (;;) {
      if (chased !== null && t - chasedT >= CHASE.againS) {
        const run = this._sight(c, start, pose, start + t, chased)
        const dur = run === null ? 0 : run[0].dur + run[1].dur
        if (run !== null && t + dur + this._travel(c, run[1].to, home) + HOME_PAD_S <= chapterS) {
          phrases.push(run[0], run[1])
          chased.add(run[0].prey.key)
          t += dur
          pose = run[1].to
          chasedT = t
          continue
        }
      }
      const rest = 1 + (NIGHT_REST - 1) * (1 - this.dayness(start + t))
      const act = weighted(rand, c.sp.acts.map(([n, w]) => [n, n === 'rest' ? w * rest : w]))
      const ph = act === 'roam' ? this._roam(c, pose, rand) : this._still(act, pose, this._steps(c.sp, act, rand))
      if (t + ph.dur + this._travel(c, ph.to, home) + HOME_PAD_S > chapterS) break
      phrases.push(ph)
      t += ph.dur
      pose = ph.to
    }
    const back = this._walkTo(c, pose, home)
    if (back) {
      phrases.push(back)
      t += back.dur
      pose = back.to
    }
    phrases.push(this._still('stand', pose, [['idle', chapterS - t]], home.heading))
    return phrases
  }

  /** Where the free plan has the animal `key` on the tick before world time `T`: the pose a plan cut at `T` ends on (_cut, _fled). */
  _freePose(key, T) {
    const at = this.freeScore.at(key, T)
    return poseIn(at.phrase, tickAfter(T) - 1 - tickAfter(at.start), { x: 0, z: 0, heading: 0 })
  }

  /** The chase hunter `c` at `pose` begins at world time `T` on the nearest prey in sight (CHASE) and not in `chased`: its two phrases, the first carrying the prey's two as `prey`; or null for none in sight, or none with room to run in its own chapter. */
  _sight(c, start, pose, T, chased) {
    const R = TETHER_M + CHASE.m
    let best = null
    let bestD = CHASE.m
    let bestPose = null
    for (let tx = Math.floor((pose.x - R) / TILE); tx <= Math.floor((pose.x + R) / TILE); tx++) {
      for (let tz = Math.floor((pose.z - R) / TILE); tz <= Math.floor((pose.z + R) / TILE); tz++) {
        for (const s of this._tileOf(tx, tz).spawns) {
          if (!c.sp.preys.includes(s.sp.key) || chased.has(s.key) || Math.hypot(s.x - pose.x, s.z - pose.z) > R) continue
          const ch = chapterOf(T, s.key, this.score.chapterS)
          if (ch.start < start || ch.start >= start + this.score.chapterS || this._chaserOf(s, ch.index) !== c.key) continue
          const hp = this._freePose(s.key, T)
          const d = Math.hypot(hp.x - pose.x, hp.z - pose.z)
          if (d < bestD && Math.abs(swing(pose.heading, bearing(pose, hp))) <= CHASE.cone) { best = s; bestD = d; bestPose = hp }
        }
      }
    }
    return best === null ? null : this._chase(c, pose, T, best.key, bestPose)
  }

  /** Hunter `c` at `pose` after the prey `key` at `hp` from world time `T`: see _sight. */
  _chase(c, pose, T, key, hp) {
    const p = this._whoOf(key)
    const startle = [['alert', onGrid(STARTLE_S)]]
    const h1 = this._still('startle', hp, startle, bearing(hp, pose))
    const mps = this._mps(p, p.sp.flee)
    const away = bearing(pose, hp)
    let aim = away
    let ticks = 0
    // Straight away if the ground allows, else the widest swerve that does.
    for (const off of [0, 0.5, -0.5, 1, -1]) {
      const n = this._clipWalk(h1.to, away + off, mps, ticksOf(FLEE_S), p.home)
      if (n > ticks) { ticks = n; aim = away + off }
    }
    if (ticks < MIN_WALK_TICKS) return null
    const h2 = this._walkPhrase('flee', h1.to, aim, p.sp.flee, mps, ticks)
    const into = T - chapterOf(T, key, this.score.chapterS).start
    if (into < TICK_S || into + h1.dur + h2.dur + this._travel(p, h2.to, p.home) + HOME_PAD_S > this.score.chapterS) return null
    const f1 = this._still('stalk', pose, startle, bearing(pose, hp))
    f1.prey = { key, at: T, phrases: [h1, h2] }
    const fmps = this._mps(c, c.sp.flee)
    const faim = bearing(f1.to, h2.to)
    const gap = Math.hypot(h2.to.x - f1.to.x, h2.to.z - f1.to.z) - CHASE.reach * c.size
    const want = Math.min(ticksOf(h2.dur) - turnTicks(swing(f1.to.heading, faim)), Math.floor(gap / (fmps * TICK_S)))
    const n = want > 0 ? this._clipWalk(f1.to, faim, fmps, want, c.home) : 0
    return [f1, n > 0 ? this._walkPhrase('chase', f1.to, faim, c.sp.flee, fmps, n) : this._still('stalk', f1.to, [['alert', h2.dur]])]
  }

  /** The one hunter (its key) that may chase the prey spawn `s` in its chapter `index`, drawn from those about it; or null. One a chapter, and only in the hunter's chapter that the prey's starts in (_sight), so a prey is never chased twice in a chapter and its score can hold every chase. */
  _chaserOf(s, index) {
    const R = 2 * TETHER_M + CHASE.m
    let best = null
    let bestH = Infinity
    for (let tx = Math.floor((s.x - R) / TILE); tx <= Math.floor((s.x + R) / TILE); tx++) {
      for (let tz = Math.floor((s.z - R) / TILE); tz <= Math.floor((s.z + R) / TILE); tz++) {
        for (const f of this._tileOf(tx, tz).spawns) {
          if (f.post !== null || !f.sp.preys?.includes(s.sp.key) || Math.hypot(f.x - s.x, f.z - s.z) > R) continue
          const h = hash32(keyHash(f.key), keyHash(s.key), index)
          if (h < bestH) { bestH = h; best = f.key }
        }
      }
    }
    return best
  }

  /** The chase on the prey spawn `s` in its chapter `index` from `start`, read off its chaser's chapter that `start` falls in (which plans against this one's free plan, so nothing recurses): `{ key, at, phrases }`, or null. */
  _chasedIn(s, index, start) {
    const by = this._chaserOf(s, index)
    if (by === null) return null
    for (const ph of this.score.chapter(by, start).phrases) {
      if (ph.prey?.key === s.key && ph.prey.at >= start && ph.prey.at < start + this.score.chapterS) return ph.prey
    }
    return null
  }

  /** `phrases` from the chapter starting at world time `start`, cut at the chase `run`: whole up to it, the phrase it falls in ended where the hunter saw the body, then the startle and the flight, then filled afresh from where it ran to. */
  _fled(c, phrases, start, run, rand) {
    const out = []
    let t = 0
    const [h1, h2] = run.phrases
    for (const ph of phrases) {
      if (t + ph.dur <= run.at - start + 1e-9) {
        out.push(ph)
        t += ph.dur
        continue
      }
      const dur = Math.max(0, run.at - start - t)
      const steps = []
      for (let left = dur, i = 0; left > 1e-9 && i < ph.steps.length; i++) {
        steps.push([ph.steps[i][0], Math.min(ph.steps[i][1], left)])
        left -= ph.steps[i][1]
      }
      out.push({ ...ph, dur, to: h1.from, steps })
      t += dur
      break
    }
    out.push(h1, h2)
    return this._fill(c, start, out, t + h1.dur + h2.dur, h2.to, rand)
  }

  /** The phrase playing at world time `t`: the rejoin's while one runs, else the score's. `{ phrase, start, end, index, chapter, rejoin }`. */
  _phraseAt(c, t) {
    const rj = c.rejoin
    if (rj) {
      if (t < rj.end - 1e-9) {
        let i = rj.phrases.length - 1
        while (i > 0 && rj.start + rj.starts[i] > t + 1e-9) i--
        const end = i + 1 < rj.phrases.length ? rj.start + rj.starts[i + 1] : rj.end
        return { phrase: rj.phrases[i], start: rj.start + rj.starts[i], end, index: i, chapter: tickOf(rj.start), rejoin: true }
      }
      c.rejoin = null
    }
    // A phrase's end is the next phrase's start by the same sum, so the two agree to the bit and the boundary tick is one tick.
    const at = this.score.at(c.key, t)
    const ch = this.score.chapter(c.key, t)
    const end = at.index + 1 < ch.phrases.length ? ch.start + ch.starts[at.index + 1] : ch.start + this.score.chapterS
    return { phrase: at.phrase, start: at.start, end, index: at.index, chapter: at.chapter, rejoin: false }
  }

  /** The animal into phrase `at` at its start pose (the body is already there): its bounds, its dice, its aim, its first step. */
  _enter(c, at) {
    const ph = at.phrase
    c.phrase = ph
    c.phraseStart = at.start
    c.phraseEnd = at.end
    c.phraseTick0 = tickAfter(at.start)
    c.phraseEndTick = tickAfter(at.end)
    c.phraseIndex = at.index
    c.chapter = at.chapter
    c.rand = at.rejoin ? mulberry32(hash32(keyHash(c.key), at.chapter, at.index)) : phraseRand(c.key, at.chapter, at.index)
    c.act = ph.kind
    c.aim = ph.aim
    c.queue.length = 0
    for (const st of ph.steps) c.queue.push(st)
    this._next(c, at.start)
  }

  /** The body's tick pose exactly at a phrase's end pose. */
  _snap(c, to) {
    c.sx = to.x
    c.sz = to.z
    c.sh = to.heading
  }

  /** The body's tick pose, and the tick before it, put at `pose`: a jump, so the next frame probes the ground there whatever its probe cadence says, and plants its feet on it. */
  _place(c, pose) {
    c.sx = c.lx = pose.x
    c.sz = c.lz = pose.z
    c.sh = c.lh = pose.heading
    c.px = c.pz = NaN
    // Put somewhere else, its feet read the ground there afresh: a plant is heights off where it last stood.
    if (c.puppet) c.puppet.unplant()
  }

  /**
   * The animal into the phrase playing at `now` -- the rejoin's while one runs
   * -- exactly as an animal that stepped the phrase from its start would be:
   * a planned phrase is closed-form, its pose by tick (_posed) and its steps
   * by their lengths, so nothing is replayed and a join costs a frame.
   */
  _fromPlan(c, now) {
    const at = this._phraseAt(c, now)
    this._place(c, at.phrase.from)
    this._enter(c, at)
    const k = tickOf(now)
    if (k < c.phraseTick0) { c.rec.tick = c.phraseTick0 - 1; return }
    while (k >= c.stepEndTick) this._next(c, c.stepEndTick * TICK_S)
    if (k > c.phraseTick0) {
      this._posed(c, k - 1 - c.phraseTick0)
      c.lx = c.sx; c.lz = c.sz; c.lh = c.sh
    }
    this._posed(c, k - c.phraseTick0)
    c.rec.tick = k
  }

  /** The animal placed afresh at `now`: where the room's anchor has it when there is one from this chapter, else on its score (a rejoin it was on included). Waking, and a body too long unstepped to replay. */
  _replace(c, now) {
    c.live = c.lure = null
    c.detour = 0
    const anchor = this.anchored.get(c.key)
    if (anchor && anchor[1] >= chapterOf(now, c.key).start) {
      c.rejoin = null
      this._fromAnchor(c, anchor, now)
    } else this._fromPlan(c, now)
  }

  // -------------------------------------------------------------------------
  // Behaviour: one tick at a time, from the phrase and its own dice.
  // -------------------------------------------------------------------------

  /** The queue's next step from world time `now`, or, live, the mode's next activity; a phrase whose steps have run out holds `idle` to its end. */
  _next(c, now) {
    const step = c.queue.shift()
    if (!step) {
      if (c.live) { if (RUNS.has(c.live.mode)) this._begin(c, 'flee', now); else this._court(c, now); return }
      c.queue.push(['idle', Infinity])
      this._next(c, now)
      return
    }
    c.clip = step[0]
    c.dur = step[1]
    c.stepStart = now
    c.stepEndTick = tickAfter(now + step[1])
    const gait = c.sp.asset.gait[c.clip] !== undefined
    c.pace = gait ? c.sp.paces[c.clip] : 1
    c.cycle = c.sp.durations[c.clip] / c.pace
    c.cue++
    c.speed = gait ? this._mps(c, c.clip) : 0
    if ((c.act === 'eat' && c.clip === 'eat-up') || (c.act === 'point' && c.clip === 'alert')) this._say(c)
  }

  /** A live activity begun at `now`: its steps. Eating takes her carrot, and makes the animal tame; one that cannot have it begs. */
  _begin(c, act, now) {
    const rand = c.live.rand
    const q = c.queue
    q.length = 0
    if (act === 'follow') {
      const behind = Math.hypot(c.goal.x - c.sx, c.goal.z - c.sz)
      q.push([c.live.dash ? c.sp.flee : c.sp.follow.find(([, m]) => behind < m)[0], FOLLOW_STEP_S])
    } else if (act === 'circle') {
      q.push(['trot', onGrid((2 * Math.PI * FOX_IDLE.ring) / this._mps(c, 'trot'))])
    } else if (act === 'pet') {
      const clip = petClip(c.sp.pets, c.key, this.pats.get(c.key).n)
      q.push([clip, onGrid(c.sp.durations[clip])])
    } else {
      if (act === 'eat') {
        if (this.eat === null) throw new Error('Wildlife: a carrot of hers at its face, and no eat() to take it with')
        if (this.eat(c.lure, c.sp.key)) {
          // One with a post is nobody's pet: it eats, and _lureTick lets it back to its evening.
          if (c.spawn.post === null) c.live.mode = 'tame'
          c.live.by = null
          c.lure = null
          if (c.spawn.post === null) this._fed(c)
          // The room hears it tame on this tick, not a second on.
          c.live.sendTick = tickOf(now)
          this._say(c)
        } else act = 'beg'
      }
      if (act === 'strike' && c.live.by === null && c.live.mode === 'butt') this._butt(c, now)
      else if (act === 'strike' && c.live.by === null) {
        if (this.harm === null) throw new Error('Wildlife: an animal strikes, and no harm() to hurt her with')
        const H = FEAR.hunt
        if (c.live.mode === 'hunt') this.harm(atMost(this.size, H.smallFits) ? H.small : H.harm, `a hunting ${c.sp.key}`, { x: c.sx, z: c.sz })
        else this.harm(MAD.harm, `a maddened ${c.sp.key}`)
      }
      // The room hears the run the tick it begins, its heading the way it runs.
      if (act === 'flee' && c.live.by === null) c.live.sendTick = tickOf(now)
      if (act === 'flee' && c.sp.cry !== undefined) this._say(c, c.sp.cry)
      q.push(...this._steps(c.sp, act, rand))
    }
    c.act = act
    this._next(c, now)
  }

  /** Aim a quarter to three-quarters of a turn off where the body faces, either way. */
  _turnAway(c) {
    const rand = c.live.rand
    c.aim = c.sh + (rand() < 0.5 ? 1 : -1) * (Math.PI / 4 + rand() * Math.PI / 2)
  }

  /** Whether a red-nosed stag at her heel but not following turns slowly: its own turn to a tree (c.live.tree), or a peer's copy on its way to its owner's heading. */
  _slow(c) {
    const l = c.live
    return l.mode === 'tame' && c.sp.key === 'stag' && c.act !== 'follow' && (l.tree !== null || (l.by !== null && this.coats.redNosed(c.key)))
  }

  /** Her red-nosed stag, once she has stood still RED_NOSE.waitS, faces the nearest small tree, found once for each stand. Aims over _heed's, not while following. */
  _faceTree(c, now) {
    const l = c.live
    const on = this.smallTreeNear !== null && c.sp.key === 'stag' && l.mode === 'tame' && l.by === null && this.her !== null && this.cave === null && this.coats.redNosed(c.key) && this.her.stillFor(now) >= RED_NOSE.waitS
    if (!on) { l.tree = null; l.treeAsked = false; return }
    if (!l.treeAsked) { l.treeAsked = true; l.tree = this.smallTreeNear(c.sx, c.sz) }
    if (l.tree !== null && c.act !== 'follow') c.aim = bearing({ x: c.sx, z: c.sz }, l.tree)
  }

  /**
   * One tick of a live body's turn: the heading toward the aim, TURN_RATE at
   * the most, and how much of a step that leaves: the cosine of the swing it
   * still owes, so a body three-quarters turned round makes no ground at all
   * and pivots instead.
   */
  _turn(c) {
    const sw = swing(c.sh, c.aim)
    c.sh += Math.sign(sw) * Math.min(Math.abs(sw), (this._slow(c) ? RED_NOSE.turn : TURN_RATE) * TICK_S)
    return Math.max(0, Math.cos(sw))
  }

  /**
   * One tick of a live follower: every LIVE_PROBE_TICKS a look a body length
   * and a half ahead, then the turn, then a step along the heading. No seat
   * there, and it aims away -- so an animal after her never walks into the
   * water, up a crag or through a trunk. It is slowest exactly while it is
   * turning hardest, which is what keeps it inside the ground the probe cleared.
   */
  _walkLive(c, k) {
    if (k % LIVE_PROBE_TICKS === 0) {
      const ahead = c.size * AHEAD
      if (this.seat(c.sx + Math.cos(c.sh) * ahead, c.sz - Math.sin(c.sh) * ahead, c.spawn.post !== null || PET_MODES.has(c.live.mode)) === null) {
        this._turnAway(c)
        c.detour = ticksOf(DETOUR_S)
      }
    }
    const speed = this.her !== null && c.live.mode === 'tame' && c.act === 'follow' ? this.her.pace(c.speed) : c.speed
    const d = speed * TICK_S * this._turn(c)
    c.sx += Math.cos(c.sh) * d
    c.sz -= Math.sin(c.sh) * d
  }

  // -------------------------------------------------------------------------
  // LIVE: after a lure, fleeing her, or tame at her heel.
  // -------------------------------------------------------------------------

  /** The lure this animal is on this tick: the nearest of the frame's lures of a kind its species wants, noticed within LURE_M (FLEE_M for one that flees her) and kept to LURE_FORGET_M; null for none. */
  _lure(c) {
    let lure = null
    let best = Infinity
    for (const l of this.lures) {
      if (!c.sp.lures.includes(l.kind)) continue
      const d = Math.hypot(l.x - c.sx, l.z - c.sz)
      if (d < best) { best = d; lure = l }
    }
    return lure !== null && best <= (c.live ? LURE_FORGET_M : c.sp.flee !== undefined ? FLEE_M : LURE_M) ? lure : null
  }

  /** Maddened, and her head within MAD.m of this animal, across the ground and in height. */
  _maddens(c) {
    const h = this.head
    return this.maddened && Math.hypot(h.x - c.sx, h.z - c.sz) <= MAD.m && Math.abs(h.y - c.y) <= MAD.m
  }

  /** Her head within FLEE_M of this animal, across the ground and in height. */
  _startled(c) {
    const h = this.head
    return Math.hypot(h.x - c.sx, h.z - c.sz) <= FLEE_M && Math.abs(h.y - c.y) <= FLEE_M
  }

  /** Off the score in `mode`, live from `now`. `by` is the client that set it live, null for this client, which then owes the room the anchors. Its dice are the moment it went live. */
  _golive(c, mode, lure, by, now) {
    // `idle` is how far a pet fox is through FOX_IDLE since she last moved, `mark` what it points to; `callAt` when one leading her underground next calls (CAVE_LEAD).
    // `react` and `dash` are a cave pet's (CAVE_FOX, CAVE_HARE): what it is after or from, and whether it runs.
    c.live = { mode, by, anchor: null, sendTick: tickOf(now), rand: mulberry32(hash32(keyHash(c.key), tickOf(now))), idle: 0, mark: null, callAt: 0, react: null, dash: false, tree: null, treeAsked: false, bolt: null }
    c.rejoin = null
    c.lure = lure
    c.goal = null
    c.detour = 0
    c.way = headway()
    if (mode === 'look') c.lookedT = now
    this._begin(c, mode === 'lure' ? 'notice' : mode === 'tame' ? 'gaze' : mode === 'look' ? 'look' : 'startle', now)
  }

  /** What her size and nearness set this animal on its score to (FEAR): 'flee', 'look', 'hunt', or null. */
  _fear(c, now) {
    const sp = c.sp
    // One with a post is used to people: it looks up at anyone, and no more.
    if (c.spawn.post !== null) return this._startled(c) && now - c.lookedT >= FEAR.againS ? 'look' : null
    const H = FEAR.hunt
    if (sp.hunts && atMost(this.size, H.fits)) {
      const h = this.head
      if (Math.hypot(h.x - c.sx, h.z - c.sz) <= H.m && Math.abs(h.y - c.y) <= H.m) return 'hunt'
    }
    if (sp.flee === undefined || !this._startled(c)) return null
    if (!atMost(this.size, FEAR.look)) return 'flee'
    return now - c.lookedT < FEAR.againS ? null : 'look'
  }

  /**
   * One tick after its goal. A follower that has closed to `near` stops
   * there and then; a gazer whose goal has gone RESUME_M further sets off
   * after it -- unless it is wary and the goal is a lure, which it waits for
   * -- a beggar whose lure has left its face lifts its head, and one with a
   * heel and a lure of hers at its face leaves off whatever it was doing to
   * nose it, and its begging to eat it once it has been there HAND_S. It faces
   * the goal, a follower once its detour is over.
   */
  _heed(c, k) {
    const g = c.goal
    const dist = Math.hypot(g.x - c.sx, g.z - c.sz)
    const hers = c.sp.heel !== undefined && c.lure !== null && c.lure.by === null && this._atFace(c)
    // A peer's pet counts hers in _step.
    if (c.live.by === null) c.held = hers ? c.held + TICK_S : 0
    if (hers && (c.act !== 'beg' || c.held >= HAND_S)) {
      c.queue.length = 0
      c.stepEndTick = k
    } else if (c.act === 'follow' && dist <= c.near) {
      c.queue.length = 0
      c.stepEndTick = k
    } else if ((c.act === 'gaze' && this._roams(c) && dist > c.near + RESUME_M) || (c.act === 'beg' && (c.lure === null || !this._atFace(c)))) {
      c.queue.length = 0
      if (c.clip === 'eat-down' || c.clip === 'eat-loop') c.queue.push(['eat-up', onGrid(c.sp.durations['eat-up'])])
      c.stepEndTick = k
    }
    if (c.detour > 0) { c.detour--; return }
    c.aim = bearing({ x: c.sx, z: c.sz }, g)
  }

  /** Whether it is her pet fox and she has stood still FOX_IDLE.waitS on the overworld. */
  _idles(c, now) {
    return c.sp.key === 'fox' && c.live.mode === 'tame' && c.live.by === null && this.her !== null && this.cave === null && this.her.stillFor(now) >= FOX_IDLE.waitS
  }

  /** Whether it follows its goal: anything but a wary animal after a lure. */
  _roams(c) { return !(c.sp.wary && c.live.mode === 'lure') }

  /** The lure is at its face: within FACE_M body lengths of its nose, half a length ahead, and no more than FACE_DY lengths above or below its feet. */
  _atFace(c) {
    const l = c.lure
    const nose = c.size * 0.5
    const nx = c.sx + Math.cos(c.sh) * nose
    const nz = c.sz - Math.sin(c.sh) * nose
    return Math.hypot(l.x - nx, l.z - nz) <= FACE_M * c.size && Math.abs(l.y - c.y) <= FACE_DY * c.size
  }

  /**
   * The next activity after a lure or at her heel, when the last has run
   * out: with a lure at its face, eating it (it has a heel, and the meal is
   * hers and has been there HAND_S) or begging; following past `near` (or, once following, until it is at it)
   * if it roams; and otherwise its species' court.
   */
  _court(c, now) {
    const l = c.lure
    if (l !== null && this._atFace(c)) { this._begin(c, c.sp.heel !== undefined && l.by === null && c.held >= HAND_S ? 'eat' : 'beg', now); return }
    const dist = Math.hypot(c.goal.x - c.sx, c.goal.z - c.sz)
    if (c.live.mode === 'mad' || c.live.mode === 'hunt' || c.live.mode === 'butt') { this._begin(c, dist > c.near + 0.3 * c.size ? 'follow' : 'strike', now); return }
    if (this._idles(c, now) && c.live.idle < 2 && dist <= FOX_IDLE.ring + RESUME_M) {
      if (c.live.idle === 1) c.live.mark = this.marks === null ? null : this.marks(c.sx, c.sz)
      c.live.idle++
      if (c.live.idle === 1 || c.live.mark !== null) { this._begin(c, c.live.idle === 1 ? 'circle' : 'point', now); return }
    }
    if (this._roams(c) && dist > c.near + (c.act === 'follow' ? 0 : RESUME_M)) { this._begin(c, 'follow', now); return }
    this._begin(c, c.sp.court, now)
  }

  /** One tick live, by mode; then, on a peer's animal, the nudge onto its anchor, and on this client's, the anchor owed every ANCHOR_S. */
  _stepLive(c, k, now) {
    const live = c.live
    const on = live.mode === 'lure' ? this._lureTick(c, k, now) : live.mode === 'look' ? this._lookTick(c, k, now) : live.by !== null ? this._anchorTick(c, k, now)
      : RUNS.has(live.mode) ? this._fleeTick(c, k, now) : live.mode === 'mad' ? this._madTick(c, k, now) : live.mode === 'hunt' ? this._huntTick(c, k, now)
      : live.mode === 'butt' ? this._buttTick(c, k, now) : this._tameTick(c, k, now)
    if (!on) return
    if (live.anchor !== null && live.by !== null) {
      const [, T, ax, , az, ah] = live.anchor
      const f = Math.min(1, TICK_S / CORRECT_S)
      // A runner's anchor is where it was: it is nudged onto where it has run to since.
      const ran = RUNS.has(live.mode) ? c.speed * (now - T) : 0
      c.sx += (ax + Math.cos(ah) * ran - c.sx) * f
      c.sz += (az - Math.sin(ah) * ran - c.sz) * f
      c.sh += swing(c.sh, ah) * f
    }
    if (live.by === null && k >= live.sendTick) {
      this._owe(c, now, live.mode)
      live.sendTick = k + ticksOf(ANCHOR_S)
    }
  }

  /** The body's ground for the tick: a step along its heading at its gait, or a turn on the spot. */
  _move(c, k) {
    if (c.speed > 0) this._walkLive(c, k)
    else this._turn(c)
  }

  /** After the hand while there is one, standing alert at a peer's fresh anchor while there is not. No hand and no fresh anchor ends the lure. False once it is off. */
  _lureTick(c, k, now) {
    const live = c.live
    const lure = this._lure(c)
    const fresh = live.anchor !== null && now - live.anchor[1] < ANCHOR_STALE_S
    if (c.act === 'eat' && live.by === null && (k < c.stepEndTick || c.queue.length > 0)) {
      if (k >= c.stepEndTick) this._next(c, now)
      return true
    }
    if (lure === null && !fresh) { this._unlive(c, now); return false }
    if (lure !== null) {
      c.lure = c.goal = lure
      c.near = c.sp.standoff
      live.by = lure.by ?? null
      this._heed(c, k)
      if (k >= c.stepEndTick) this._next(c, now)
      this._move(c, k)
    } else {
      if (c.clip !== 'alert') { c.queue.length = 0; c.act = 'notice'; c.queue.push(['alert', Infinity]); this._next(c, now) }
      c.aim = live.anchor[5]
      this._turn(c)
    }
    return true
  }

  /** Startled, turned to her; then running from her, round blocked ground, until FLEE_CLEAR_M off (SHY_M shying) or the run is over. False once it is off, or a shy one back at her heel. */
  _fleeTick(c, k, now) {
    const h = this.head
    const shy = c.live.mode === 'shy'
    const bolt = c.live.bolt
    if (c.act === 'flee' && (k >= c.stepEndTick || (bolt !== null ? Math.hypot(c.sx - bolt.x, c.sz - bolt.z) > BOLT.m : Math.hypot(c.sx - h.x, c.sz - h.z) > (shy ? SHY_M : FLEE_CLEAR_M)))) {
      if (!shy) { this._unlive(c, now); return false }
      this._golive(c, 'tame', null, null, now)
      this._owe(c, now, 'tame')
      return false
    }
    if (k >= c.stepEndTick) this._next(c, now)
    if (c.act === 'startle') c.aim = bearing({ x: c.sx, z: c.sz }, h)
    else if (c.detour > 0) c.detour--
    else c.aim = bearing(h, { x: c.sx, z: c.sz })
    this._move(c, k)
    return true
  }

  /** Standing alert, turned to her (on a peer's copy, to its anchor's heading), until the look is over. False once it is off. */
  _lookTick(c, k, now) {
    if (k >= c.stepEndTick) { this._unlive(c, now); return false }
    c.aim = c.live.by === null ? bearing({ x: c.sx, z: c.sz }, this.head) : c.live.anchor === null ? c.sh : c.live.anchor[5]
    this._turn(c)
    return true
  }

  /** Hunting her: after her and striking as _madTick, until she is past LURE_FORGET_M or has grown past FEAR.hunt.fits. False once it is off. */
  _huntTick(c, k, now) {
    const h = this.head
    if (!atMost(this.size, FEAR.hunt.fits) || Math.hypot(h.x - c.sx, h.z - c.sz) > LURE_FORGET_M) { this._unlive(c, now); return false }
    c.goal = h
    c.near = c.size * MAD.reach
    this._heed(c, k)
    if (k >= c.stepEndTick) this._next(c, now)
    this._move(c, k)
    return true
  }

  /** At her heel, still while it eats, warped up behind her when it falls behind (this.her), or with none, ended by her past LURE_FORGET_M. False once it is off. */
  _tameTick(c, k, now) {
    const h = this.head
    const dist = Math.hypot(h.x - c.sx, h.z - c.sz)
    if (this.her === null && dist > LURE_FORGET_M) { this._unlive(c, now); return false }
    const foe = c.act === 'eat' ? null : this._foe(c, now)
    if (foe !== null) {
      this._golive(c, 'butt', null, null, now)
      c.live.foe = foe.key
      c.live.butted = false
      return true
    }
    c.goal = h
    c.near = c.sp.heel
    if (c.under) this._lead(c, now)
    if (c.under && c.sp.key === 'fox') this._caveFox(c, k, now)
    if (c.under && c.sp.key === 'hare') this._caveHare(c, k, now)
    // A meal of hers in reach is one it eats (_heed, _court).
    const l = this._lure(c)
    c.lure = l !== null && l.by === null ? l : null
    if (c.act !== 'eat') this._heed(c, k)
    if (!this._idles(c, now)) {
      c.live.idle = 0
      if (c.act === 'circle' || c.act === 'point') { c.queue.length = 0; c.stepEndTick = k }
    }
    this._faceTree(c, now)
    if (k >= c.stepEndTick) this._next(c, now)
    if (c.act === 'circle' && c.detour === 0) {
      // Round her: square to the line out from her, turned in as it strays past the ring.
      const r = Math.hypot(c.sx - h.x, c.sz - h.z)
      c.aim = bearing(h, { x: c.sx, z: c.sz }) + Math.PI / 2 + Math.max(-0.6, Math.min(0.6, r - FOX_IDLE.ring))
    } else if (c.act === 'point') c.aim = bearing({ x: c.sx, z: c.sz }, c.live.mark)
    this._move(c, k)
    // Underground, one waiting at the mouth keeps no pace with her.
    if (this.her !== null && (this.cave === null || c.under)) {
      // Under with her, a pet behind a bend is unseen however it lies to her gaze, and is never out of her ken.
      const w = this._in, far = c.act !== 'eat' && dist > c.near + RESUME_M
      const to = w === null
        ? this.her.keepUp(c.way, c.sx, c.sz, far, now, (x, z) => this.seat(x, z, true) !== null)
        : this.her.keepUp(c.way, c.sx, c.sz, far, now, (x, z) => this._standsBehind(w, x, z), (x, z) => this.her.sees(x, z) && !rockBetween(w, this._head, x, c.y + CAVE_EYE, z), Infinity)
      if (to !== null) {
        if (w !== null) c.y = w.hintY = this._behindY
        c.sx = c.lx = to.x
        c.sz = c.lz = to.z
        c.sh = c.lh = bearing(to, h)
        c.live.sendTick = k
      }
    }
    return true
  }

  /** Under with her, its goal CAVE_LEAD.ahead along its way from her feet (a fox's to treasure, a hare's out), and its call every CAVE_LEAD.callS while nothing else has it (CAVE_FOX); at her heel while there is no way. */
  _lead(c, now) {
    const way = this.leads === null ? null : c.sp.key === 'fox' ? this.leads.treasure : this.leads.exit
    if (way === null) return
    c.goal = along(way, CAVE_LEAD.ahead)
    c.near = CAVE_LEAD.near
    if (now < c.live.callAt || c.live.react !== null) return
    this._say(c)
    c.live.callAt = now + between(c.live.rand, CAVE_LEAD.callS)
  }

  /** A pet fox under with her, after the cave's creatures (CAVE_FOX): its goal, near and gait over its lead's, its whines and yips, and the room told at once when what it is after changes. */
  _caveFox(c, k, now) {
    const F = CAVE_FOX, live = c.live
    const cv = this.cavers
    const dread = cv === null ? null : this._nearCaver(c, F.dread, cv.dread)
    const prey = dread !== null || cv === null ? null : this._nearCaver(c, F.prey, cv.prey)
    const sniff = dread !== null || prey !== null || cv === null ? null : this._nearCaver(c, F.curious, cv.curious)
    const react = dread !== null ? 'shun' : prey !== null ? 'chase' : sniff !== null ? 'sniff' : null
    this._react(c, k, now, react)
    if (react === null) return
    if (react === 'shun') this._shun(c, dread, F.runM)
    else {
      c.goal = react === 'chase' ? prey : sniff
      c.near = react === 'chase' ? CAVE_LEAD.near : F.sniff
    }
    if (react === 'sniff' || now < live.callAt) return
    if (react === 'shun') this._say(c, F.whine)
    else this._say(c)
    live.callAt = now + between(live.rand, react === 'shun' ? F.whineS : F.yipS)
  }

  /** A pet hare under with her, from the cave's creatures (CAVE_HARE): its goal and gait over its lead's. */
  _caveHare(c, k, now) {
    const cv = this.cavers
    const from = cv === null ? null : this._nearCaver(c, CAVE_HARE.shy, cv.dread, cv.curious, cv.spiders)
    this._react(c, k, now, from === null ? null : 'shun')
    if (from !== null) this._shun(c, from, CAVE_HARE.runM)
  }

  /** The nearest of `lists` to pet `c` within `m` m and CAVE_FOX.leash of her, or null. */
  _nearCaver(c, m, ...lists) {
    const h = this.head
    let best = null
    for (const list of lists) {
      for (const o of list) {
        const d = Math.hypot(o.x - c.sx, o.z - c.sz)
        if (d < m && Math.hypot(o.x - h.x, o.z - h.z) < CAVE_FOX.leash) { m = d; best = o }
      }
    }
    return best
  }

  /** A cave pet's `react` (CAVE_FOX), the room told at once when it changes; it runs to a shun or a chase. */
  _react(c, k, now, react) {
    const live = c.live
    if (react !== live.react) {
      live.react = react
      live.callAt = react === null ? now + between(live.rand, CAVE_LEAD.callS) : now
      live.sendTick = k
    }
    live.dash = react === 'shun' || react === 'chase'
  }

  /** Its goal `runM` m on from `o`, away. */
  _shun(c, o, runM) {
    const dx = c.sx - o.x, dz = c.sz - o.z, d = Math.max(1e-3, Math.hypot(dx, dz))
    c.mark.x = c.sx + (dx / d) * runM
    c.mark.z = c.sz + (dz / d) * runM
    c.goal = c.mark
    c.near = CAVE_LEAD.near
  }

  /** Every tame fox and hare in a cave this client knows of: [{ key, kind, x, y, z }] world, y its feet; hers under with her where it stands, a peer's where its last anchor has it (in a cave or not: a reader goes by distance). */
  cavePets(into) {
    for (const c of this.byKey.values()) {
      if (!CAVE_LEAD.kinds.includes(c.sp.key) || c.live === null || c.live.mode !== 'tame') continue
      if (c.live.by === null) { if (c.under) into.push({ key: c.key, kind: c.sp.key, x: c.sx, y: c.y, z: c.sz }) }
      else if (c.live.anchor !== null) into.push({ key: c.key, kind: c.sp.key, x: c.live.anchor[2], y: c.live.anchor[3], z: c.live.anchor[4] })
    }
    return into
  }

  /** Maddened: after her to MAD.reach body lengths, striking there. Her past LURE_FORGET_M, or the chanterelle worn off, ends it. False once it is off. */
  _madTick(c, k, now) {
    const h = this.head
    if (!this.maddened || Math.hypot(h.x - c.sx, h.z - c.sz) > LURE_FORGET_M) { this._unlive(c, now); return false }
    c.goal = h
    c.near = c.size * MAD.reach
    this._heed(c, k)
    if (k >= c.stepEndTick) this._next(c, now)
    this._move(c, k)
    return true
  }

  /** The grounded dragon this pet charges (BUTT), or null: a stag grown BUTT.grown, not butting these BUTT.againS, the nearest of this.foes within BUTT.m. */
  _foe(c, now) {
    const at = this.butts.get(c.key)
    if (c.sp.key !== 'stag' || c.size < BUTT.grown * c.spawn.size || (at !== undefined && now - at < BUTT.againS)) return null
    let foe = null
    let best = BUTT.m
    for (const f of this.foes) {
      const d = Math.hypot(f.x - c.sx, f.y - c.y, f.z - c.sz)
      if (d <= best) { best = d; foe = f }
    }
    return foe
  }

  /** Charging the dragon c.live.foe, butting it from MAD.reach body lengths off its side (_butt); the butt over, or the dragon off the ground, back at her heel. Her past LURE_FORGET_M ends it. False once it is off. */
  _buttTick(c, k, now) {
    const live = c.live
    const f = this.foes.find((e) => e.key === live.foe)
    if (f === undefined || (live.butted && k >= c.stepEndTick && c.queue.length === 0)) {
      live.mode = 'tame'
      live.sendTick = tickOf(now)
      return this._tameTick(c, k, now)
    }
    const h = this.head
    if (Math.hypot(h.x - c.sx, h.z - c.sz) > LURE_FORGET_M) { this._unlive(c, now); return false }
    c.goal = f
    c.near = c.size * MAD.reach + f.size * SINGE.reach
    this._heed(c, k)
    if (k >= c.stepEndTick) this._next(c, now)
    this._move(c, k)
    return true
  }

  /** Its butt on the dragon c.live.foe at `now`: BUTT.snap HP the worse if it snaps back. */
  _butt(c, now) {
    if (this.butt === null) throw new Error('Wildlife: a stag butts a dragon, and no butt() to tell the dragons with')
    c.live.butted = true
    this.butts.set(c.key, now)
    if (this.butt(c.live.foe, BUTT.hp, c.sx, c.sz, now)) this._hurt(c, BUTT.snap, now)
  }

  /** A peer's flee or tame animal, after its fresh anchor: startled and running along the anchor's heading, or following to the anchor's place and facing its way. A stale anchor ends it. False once it is off. */
  _anchorTick(c, k, now) {
    const anchor = c.live.anchor
    if (now - anchor[1] >= ANCHOR_STALE_S) { this._unlive(c, now); return false }
    if (RUNS.has(c.live.mode)) {
      if (k >= c.stepEndTick) this._next(c, now)
      if (c.detour > 0) c.detour--
      else c.aim = anchor[5]
    } else {
      c.mark.x = anchor[2]
      c.mark.z = anchor[4]
      c.goal = c.mark
      c.near = ANCHOR_NEAR_M
      if (c.act !== 'eat') this._heed(c, k)
      if (k >= c.stepEndTick) this._next(c, now)
      // Stopped on the mark, it would face the ground under itself: it faces the anchor's way instead.
      if (c.act !== 'follow') c.aim = anchor[5]
    }
    this._move(c, k)
    return true
  }

  /** This animal's anchor at `now`, owed to the room, and kept as the room's latest for it, so that put to sleep and woken again it resumes as its peers have it. */
  _owe(c, now, mode) {
    // A runner's heading is where it is running to, its body not turned there yet when the run begins.
    const scar = this.scars.get(c.key)
    const meals = this.meals.has(c.key) ? this.meals.get(c.key) : null
    const pat = this.pats.get(c.key)
    const anchor = [c.key, now, c.sx, c.y, c.sz, RUNS.has(mode) ? c.aim : c.sh, -1, mode, null, scar ? scar.hp : null, scar ? scar.at : null, meals, pat ? pat.at : null, pat ? pat.n : null]
    this.outbox.push(anchor)
    this.anchored.set(c.key, anchor)
  }

  /** An animal off its keeper is on the overworld: one in a cave is put on the ground over it. */
  _surface(c) {
    if (!c.under) return
    c.under = false
    c.y = this.walk.heightAt(c.sx, c.sz)
    c.px = NaN
  }

  /** A peer's animal at the height of its anchor: put on the anchor itself when that is in a cave and this is not, or the reverse, or it was warped down there; else left to walk on to it. */
  _level(c, anchor) {
    const [, , x, y, z, heading] = anchor
    const under = y < UNDER_Y
    if (under === c.under && !(under && (Math.abs(y - c.y) > CAVE_PROBE_DY || Math.hypot(x - c.sx, z - c.sz) > KEEP_UP.near))) return
    this._place(c, { x, z, heading })
    c.x = x
    c.y = y
    c.z = z
    c.under = under
  }

  /** Live over at `now`: the rejoin built from here, owed to the room if this client was the authority, and entered. */
  _unlive(c, now) {
    const mine = c.live.by === null
    c.live = null
    c.lure = null
    c.detour = 0
    this._surface(c)
    if (mine) this._owe(c, now, 'rejoin')
    this._startRejoin(c, now)
    this._enter(c, this._phraseAt(c, now))
  }

  /**
   * The rejoin from the body's tick pose at world time `t`: the walk to the
   * start pose of the first planned phrase that begins after the walk with
   * REJOIN_PAD_S to spare -- the chapter turn is one, so within two chapters
   * there is always one -- and a stand there, turned to its heading, until it
   * begins; then the score again.
   */
  _startRejoin(c, t) {
    const from = { x: c.sx, z: c.sz, heading: c.sh }
    let ch = this.score.chapter(c.key, t)
    for (let n = 0; n < 2; n++) {
      for (let i = 0; i < ch.phrases.length; i++) {
        const p = ch.phrases[i]
        const start = ch.start + ch.starts[i]
        if (start < t + this._travel(c, from, p.from) + REJOIN_PAD_S) continue
        const walk = this._walkTo(c, from, p.from)
        const phrases = walk ? [walk] : []
        const walked = walk ? walk.dur : 0
        const at = walk ? walk.to : from
        phrases.push(this._still('stand', at, [['idle', start - (t + walked)]], p.from.heading))
        c.rejoin = { start: t, phrases, starts: walk ? [0, walk.dur] : [0], end: start }
        return
      }
      ch = this.score.chapter(c.key, ch.start + this.score.chapterS)
    }
    throw new Error(`Wildlife: no phrase to rejoin within two chapters of ${t}`)
  }

  /** The animal put where the room's anchor has it: live in its mode while the anchor is fresh; else on the rejoin from the anchor's time (a live anchor gone stale, from ANCHOR_STALE_S after it, when its authority gave it up), placed at the phrase now playing. */
  _fromAnchor(c, anchor, now) {
    const [, T, x, , z, heading, , mode, by] = anchor
    const live = LIVE_MODES.has(mode)
    if (!live && mode !== 'rejoin') throw new Error(`Wildlife: no anchor mode ${mode}`)
    this._place(c, { x, z, heading })
    if (live && now - T < ANCHOR_STALE_S) {
      c.rec.tick = tickOf(now)
      this._golive(c, mode, null, by, now)
      c.live.anchor = anchor
      this._level(c, anchor)
      return
    }
    this._surface(c)
    this._startRejoin(c, live ? T + ANCHOR_STALE_S : T)
    this._fromPlan(c, now)
  }

  /**
   * An anchor heard from the room, `[key, T, x, y, z, heading, phraseIndex,
   * mode, by, hp, hurtAt, meals, pettedAt, pets]`, `by` the client it came from (null for this client's own,
   * which is ignored), hp and hurtAt its scar (SINGE) or null, meals what it has eaten (MEAL) or null,
   * pettedAt and pets its last pet and how many (PET) or null; a pet fresh within PET_HEARD_S plays out here too. Kept for an animal not yet woken; on one that is, a
   * live anchor puts it live or nudges it, a rejoin anchor puts it on that
   * rejoin from the anchor's time. A WAIT anchor is a peer's pet lost (LOST):
   * it waits there here too, until any other anchor of it.
   */
  apply(anchor, now) {
    const [key, T, , , , , , mode, by] = anchor
    if (!Number.isFinite(T)) throw new Error(`Wildlife: an anchor with no time: ${JSON.stringify(anchor)}`)
    if (by === null) return
    if (!LIVE_MODES.has(mode) && mode !== 'rejoin' && mode !== WAIT) throw new Error(`Wildlife: no anchor mode ${mode}`)
    if (anchor.length !== 14) throw new Error(`Wildlife: an anchor of ${anchor.length} fields, not 14: ${JSON.stringify(anchor)}`)
    const petAt = anchor[12], pat = this.pats.get(key), petted = petAt !== null && !(pat && pat.at >= petAt)
    if (petted) this.pats.set(key, { at: petAt, n: anchor[13] })
    if (mode === WAIT) {
      if (anchor[11] !== null) this.meals.set(key, anchor[11])
      this._wait(key, { x: anchor[2], y: anchor[3], z: anchor[4], heading: anchor[5], mine: false })
      return
    }
    if (this.lost.has(key)) this._unwait(key)
    this.anchored.set(key, anchor)
    // A scar at the time already kept is a meal's healing, no new hurt.
    const at = anchor[10], was = this.scars.get(key)
    const hurt = at !== null && !(was && was.at >= at)
    if (at !== null && !(was && was.at > at)) this.scars.set(key, { hp: anchor[9], at })
    const meals = anchor[11], fed = meals !== null && meals > (this.meals.has(key) ? this.meals.get(key) : 0)
    if (fed) this.meals.set(key, meals)
    const c = this.byKey.get(key)
    // A peer's pet from a tile not resident here is stepped with hers.
    if (!c && this.loaded && PET_MODES.has(mode)) {
      const s = this._spawnOf(key), m = /^[a-z]+:(-?\d+),(-?\d+):\d+$/.exec(key)
      if (!this.tiles.has(tileKey(Number(m[1]), Number(m[2]))) && !this.kept.spawns.includes(s)) this.kept.spawns.push(s)
    }
    if (!c) return
    if (fed) this._grown(c, c.spawn.size)
    if (LIVE_MODES.has(mode)) {
      if (c.live?.mode !== mode) this._golive(c, mode, null, by, now)
      c.live.anchor = anchor
      c.live.by = by
      this._level(c, anchor)
      if (fed && mode === 'tame') this._say(c)
      if (petted && mode === 'tame' && now - petAt < PET_HEARD_S) this._petted(c, now)
      if (hurt && now - at < SINGE.pulse) this._say(c, c.sp.hurt)
    } else {
      c.live = c.lure = null
      this._fromAnchor(c, anchor, now)
    }
  }

  /** Her chanterelle (eating.js): `on`, the animals within MAD.m come for her; `dark` 0..1, every body and card drawn that much toward black. */
  madden(on, dark) {
    this.maddened = on
    this.dark = dark
    for (const m of this.materials) m.color.setScalar(1 - dark)
  }

  /** Her size, a multiple of her full height: what the animals make of her (FEAR). */
  sized(size) {
    if (!(size > 0)) throw new Error(`Wildlife.sized: ${size}`)
    this.size = size
  }

  /** Whether this tick her torch has been held in it SINGE.s without a break. */
  _singed(c) {
    if (!touches(this.torches, c.sx, c.y, c.sz, c.size)) { c.singe = 0; return false }
    return (c.singe += TICK_S) >= SINGE.s
  }

  /** Its size off its wild `size` by the meals it has eaten (MEAL). */
  _grown(c, size) {
    c.size = size * (1 + MEAL.grow * (this.meals.get(c.key) ?? 0))
    c.k = c.size / c.sp.asset.span
  }

  /** A meal eaten: MEAL.grow the bigger and SINGE.hp the better, the hurt kept at its time so the room takes the healing as no new hurt. */
  _fed(c) {
    this.meals.set(c.key, (this.meals.get(c.key) ?? 0) + 1)
    this._grown(c, c.spawn.size)
    const scar = this.scars.get(c.key)
    if (scar) this.scars.set(c.key, { hp: Math.min(SINGE.max, scar.hp + SINGE.hp), at: scar.at })
  }

  /** Petted at `now`, this client its authority: unless PET.coolS has not passed since the last, the next of its reactions, and the room told this tick. */
  _pet(c, now) {
    const pat = this.pats.get(c.key)
    if (!petCounts(pat ? pat.at : null, now)) return
    this.pats.set(c.key, { at: now, n: pat ? pat.n + 1 : 1 })
    c.live.sendTick = tickOf(now)
    this._petted(c, now)
  }

  /** Its pet reaction and its purr, as its last pet (pats) has them. */
  _petted(c, now) {
    this._say(c, c.sp.purr)
    if (c.act !== 'eat' && c.act !== 'dead') this._begin(c, 'pet', now)
  }

  /** The pet of hers that hand point (x, y, z) is in, padded `slack` m, or null; `rel` gets the point in its frame (along, up, across). */
  _pettedBy(x, y, z, slack, rel, only = null) {
    for (const c of this.byKey.values()) {
      if (c.live === null || c.live.mode !== 'tame' || c.live.by !== null || c.act === 'dead' || (only !== null && !only(c))) continue
      const a = c.sp.asset, dx = x - c.sx, dz = z - c.sz, cos = Math.cos(c.sh), sin = Math.sin(c.sh)
      const along = dx * cos - dz * sin, across = dx * sin + dz * cos, up = y - c.y
      if (Math.abs(along) > c.size / 2 + slack || Math.abs(across) > (c.size * a.width) / a.span / 2 + slack || up < -slack || up > (c.size * a.height) / a.span + slack) continue
      rel.x = along; rel.y = up; rel.z = across
      return c
    }
    return null
  }

  /** This frame's strokes: each of `petters` ({ id, x, y, z }) in a pet of hers strokes it, a stroke long enough petting it. */
  _strokes(now) {
    for (const h of this.petters) {
      const c = this._pettedBy(h.x, h.y, h.z, PET.slackM, _rel)
      if (this.strokes.stroke(h.id, c === null ? null : c.key, _rel.x, _rel.y, _rel.z, now) && c !== null) this._pet(c, now)
    }
  }

  /** A desktop click along the ray from `origin` (unit `dir`) out to `reach` m: true, and the pet of hers it lands on petted, or false for none. */
  petAlong(origin, dir, reach) {
    if (!this.loaded || this.last === null) return false
    for (let d = 0; d <= reach; d += PET.slackM) {
      const c = this._pettedBy(origin.x + dir.x * d, origin.y + dir.y * d, origin.z + dir.z * d, PET.slackM, _rel)
      if (c !== null) { this._pet(c, this.last); return true }
    }
    return false
  }

  /** Her red-nosed stag a harness fits (a pet of hers, drawn on the overworld). */
  _harnessable(c) { return c.sp.key === 'stag' && !c.under && c.puppet !== null && this.coats.redNosed(c.key) }

  /** The tame deer of hers a ray from `origin` (unit `dir`) out to `reach` m lands on, its back and neck as its petting box: `{ key, harnessable }`, harnessable only with a red nose; null for none. */
  harnessAlong(origin, dir, reach) {
    if (!this.loaded || this.last === null) return null
    for (let d = 0; d <= reach; d += PET.slackM) {
      const c = this._pettedBy(origin.x + dir.x * d, origin.y + dir.y * d, origin.z + dir.z * d, PET.slackM, _rel, (k) => k.sp.key === 'stag')
      if (c !== null) return { key: c.key, harnessable: this._harnessable(c) }
    }
    return null
  }

  /**
   * The two world points a pair of reins hold on the stag keyed `key`, one each side of its neck's base in its drawn pose (its Neck bone through the body's matrix this frame), `left` and `right` Vector3s. False when it is not a drawn pet of hers a harness fits.
   * Call it after update().
   */
  reins(key, left, right) {
    const c = this.byKey.get(key)
    if (!c || !c.live || c.live.mode !== 'tame' || !this._harnessable(c)) return false
    const bone = c.puppet.bones.find((b) => b.name === 'Neck')
    if (!bone) throw new Error('Wildlife.reins: the stag has no Neck bone')
    left.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(c.puppet.group.matrix)
    right.copy(left)
    const a = c.size * c.sp.asset.width / c.sp.asset.span * REIN_SIDE
    left.x += Math.sin(c.sh) * a; left.z += Math.cos(c.sh) * a
    right.x -= Math.sin(c.sh) * a; right.z -= Math.cos(c.sh) * a
    return true
  }

  /**
   * The animal keyed `key` gives its alarm and runs BOLT.m from where it stood, as a fright sends it (a pet of hers only shying): true, or false when it is not resident, is a peer's pet, lies dead, or is already running.
   * The room sees what its other flights show: the alarm anchors from here.
   */
  bolt(key, now) {
    const c = this.byKey.get(key)
    if (!c || c.act === 'dead' || c.sp.flee === undefined || (c.live !== null && (c.live.by !== null || RUNS.has(c.live.mode) || c.live.mode !== 'tame'))) return false
    const mode = this._hers(c) ? 'shy' : 'flee'
    this._golive(c, mode, null, null, now)
    c.live.bolt = { x: c.sx, z: c.sz }
    if (c.sp.cry === undefined) this._say(c)
    return true
  }

  /** Whether her blade is in it this tick and it may be cut again (SWORD). */
  _slashed(c, now) {
    return touches(this.blades, c.sx, c.y, c.sz, c.size) && recut(this.cuts, c.key, now)
  }

  /** Singed or cut at `now`: `hp` the worse, and running from her as from a fright, a pet of hers only shying (SHY_M). */
  _burn(c, now, hp) {
    c.singe = 0
    const run = this._hers(c) ? 'shy' : 'flee'
    if (c.live?.mode !== run) this._golive(c, run, null, null, now)
    this._hurt(c, hp, now)
  }

  /** Live and `n` HP the worse at `now`, crying out, this client its authority. */
  _hurt(c, n, now) {
    const was = this.scars.get(c.key)
    const hp = Math.max(0, (was ? was.hp : SINGE.max) - n)
    this.scars.set(c.key, { hp, at: now })
    c.live.sendTick = tickOf(now)
    this._say(c, c.sp.hurt)
    // Its last anchor, the room's word that it fell: update() lays it down after this step.
    if (hp === 0) this._owe(c, now, c.live.mode)
  }

  /** The anchors this client owes the room since the last call, moved into `into`. */
  pending(into = []) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
    return into
  }

  /** One tick of an animal at absolute tick `k`: the tick before kept for the frame to draw from, a phrase boundary snapped and crossed, a lure noticed, the step's clip, and the phrase's pose for the tick. */
  _step(c, k) {
    const now = k * TICK_S
    c.lx = c.sx; c.lz = c.sz; c.lh = c.sh
    if (c.act !== 'dead' && (!c.live || c.live.by === null)) {
      if (this._singed(c)) this._burn(c, now, SINGE.hp)
      else if (this._slashed(c, now)) this._burn(c, now, SWORD.hp)
    }
    if (c.live && c.live.mode === 'tame' && c.live.by !== null && c.act !== 'eat') {
      // A peer's pet with a meal of hers at its face HAND_S eats it and is hers, this client its authority.
      const l = this._lure(c)
      c.lure = l !== null && l.by === null ? l : null
      c.held = c.lure !== null && this._atFace(c) ? c.held + TICK_S : 0
      if (c.held >= HAND_S) this._begin(c, 'eat', now)
      else c.lure = null
    }
    if (c.live) {
      if (c.live.mode !== 'mad' && c.live.by === null && this._maddens(c)) this._golive(c, 'mad', null, null, now)
      this._stepLive(c, k, now)
      // The lure over this tick, the rejoin's first tick is posed like any phrase's, as a joiner placed on it would be.
      if (c.live) return
    }
    if (k >= c.phraseEndTick) {
      this._snap(c, c.phrase.to)
      // The boundary tick may fall an ulp short of the end: the next phrase is looked up at the end itself.
      this._enter(c, this._phraseAt(c, Math.max(now, c.phraseEnd)))
    }
    if (c.act === 'dead') { this._posed(c, k - c.phraseTick0); return }
    if (this._maddens(c)) { this._golive(c, 'mad', null, null, now); return }
    const lure = this._lure(c)
    if (lure !== null) { this._golive(c, 'lure', lure, lure.by ?? null, now); return }
    const fear = this._fear(c, now)
    if (fear !== null) { this._golive(c, fear, null, null, now); return }
    if (k >= c.stepEndTick) this._next(c, now)
    this._posed(c, k - c.phraseTick0)
  }

  /**
   * The tick pose at the `n`th tick of the phrase, closed-form from the
   * phrase alone: the pivot to its aim at TURN_RATE, then, for a walk, the
   * straight along it at its pace, no further than its end. Nothing is
   * integrated, so nothing drifts and there is nothing to ease: the last tick
   * is a rounding from the end pose and the boundary snaps it there.
   */
  _posed(c, n) {
    const p = poseIn(c.phrase, n, _tickPose)
    c.sx = p.x; c.sz = p.z; c.sh = p.heading
  }

  /** The pose the frame draws: between the last two ticks by rec.alpha, the heading round the shorter way. */
  _pose(c) {
    const a = c.rec.alpha
    c.x = lerp(c.lx, c.sx, a)
    c.z = lerp(c.lz, c.sz, a)
    c.heading = c.lh + swing(c.lh, c.sh) * a
  }

  /**
   * A far, settled body on its tick lerp (`far`) glides at the lerp's own rate, its height along
   * the ground plane its feet walk between probes, until the next tick (`c.coast`); any other stands where it is drawn.
   */
  _glide(c, p, far) {
    c.coast = -1
    if (!p.baked) return
    if (far && p.fade >= 1 && c.rec.alpha < 1) {
      const vx = (c.sx - c.lx) * TICK_HZ, vz = (c.sz - c.lz) * TICK_HZ
      p.glide(vx, -(c.nx * vx + c.nz * vz) / c.ny, vz, swing(c.lh, c.sh) * TICK_HZ)
      c.coast = c.rec.tick
      c.gliding = true
    } else if (c.gliding) {
      p.glide(0, 0, 0, 0)
      c.gliding = false
    }
  }

  _takePuppet(c, offset) {
    const sp = c.sp
    if (!c.puppet) {
      const p = sp.freePuppets.pop()
      if (!p) { this.starved++; return null }
      c.puppet = p
      dress(p, c.key, sp, this.coats)
      this.batch.add(p.group)
      // Joined where the step already is, so an animal that walks into range is not caught halfway through bowing into a graze it began a minute ago; a one-shot holds its last frame rather than wrapping.
      p.play(c.clip, c.cue, ONE_SHOT.has(c.clip) ? Math.min(satAt(c, offset), c.cycle - 1e-3) : offset * c.pace)
    }
    return c.puppet
  }

  /** A puppet drawing nothing and back in its species' pool. */
  _park(p, sp) {
    p.release()
    this.batch.remove(p.group)
    sp.freePuppets.push(p)
  }

  /** Hand this animal's puppet back at once, without a fade. */
  _releasePuppet(c) {
    if (!c.puppet) return
    this._park(c.puppet, c.sp)
    c.puppet = null
    c.coast = -1
    c.gliding = false
  }

  /**
   * Ask for the card, or ask for it to go. A reversal mid-dissolve rewinds the
   * one already running rather than starting a third -- Puppet.show's rule, and
   * it has to be the same rule, because the two are halves of one dissolve.
   */
  _wantCard(c, on) {
    if (on === c.cardWant) return
    c.cardWant = on
    c.cardP = 1 - c.cardP
  }

  /**
   * This animal's card for this frame: where it stands,
   * which way it faces (the card keeps that heading and turns toward her only
   * to stay within 45 degrees of face-on: critters.js HEADING_CARD_VERTEX), how big it is and its turn round the colour wheel.
   * On the world vertical, as the mesh it stands in for is.
   *
   * The fade is the dissolve, in material.js's FADE_FRAGMENT terms: positive
   * keeps the low side of the pixel hash and negative the high side. The card
   * arrives on the LOW side because the mesh it is replacing leaves through the
   * puppet's `out`, which keeps the high one, and it leaves on the high side
   * because the mesh arriving through `in` keeps the low one -- so between them
   * they cover every pixel exactly once and the silhouette never thins.
   */
  _drawCard(c) {
    _pos.set(c.x, c.y, c.z)
    _quat.setFromAxisAngle(UP, c.heading)
    _scl.setScalar(c.k)
    // The card walks on in the shader at the tick's own velocity (_pose lerps lx..sx across it), up the plane its feet walk between probes, so the frames it is not stepped on still move it.
    const vx = (c.sx - c.lx) / TICK_S
    const vz = (c.sz - c.lz) / TICK_S
    this._cardAt(c, c.cardMat.compose(_pos, _quat, _scl), vx, -(c.nx * vx + c.nz * vz) / c.ny, vz)
  }

  /** The card on `mat` -- a carried kill's is the carrier's matrix, not the slot's place and heading -- walking on at (vx, vy, vz) per second, with the slot's dissolve, taking a pool id if it has none. Nothing until the species' picture is baked. */
  _cardAt(c, mat, vx = 0, vy = 0, vz = 0) {
    const picture = c.sp.picture
    if (picture < 0) return
    const V = this.cardView
    if (c.card < 0) {
      if (!this.cardIds.length) throw new Error(`Wildlife: all ${this.species.length * MAX + KILL_CARDS} card ids are out`)
      c.card = this.cardIds.pop()
      V.setLayerShiftAt(c.card, picture)
      this.carded.add(c)
    }
    c.cardDrawn = this.frame
    V.setMatrixAt(c.card, mat)
    V.setDriftAt(c.card, vx, vy, vz, getPropClock())
    setCardFadeAt(V, c.card, c.cardWant ? c.cardP : -(1 - c.cardP))
    V.setColorAt(c.card, _dim.setScalar(1 - this.dark))
    V.setVisibleAt(c.card, true)
  }

  /** `c`'s card id back to the pool at once. */
  _uncard(c) {
    if (c.card < 0) return
    this._freeCard(c.card)
    this.carded.delete(c)
    c.card = -1
  }

  _freeCard(id) {
    this.cardView.setVisibleAt(id, false)
    setPropSolidAt(this.cardView, id)
    this.cardIds.push(id)
  }

  * _stepped() {
    yield* this.tiles.values()
    yield this.kept
    yield this.waits
  }

  /** Draw the whole layer or none of it; the cards are shared instances, so the batch's `visible` alone would leave them. */
  setShown(shown) {
    this.batch.visible = shown
    this.cardView.setShown(shown)
  }

  /**
   * One frame at world time `now` (clock.js WorldClock.seconds): every animal
   * in reach stepped to now, and the ones big enough in her view given a
   * puppet. `lures` is what the hands hold (hands.js lures, hers and her
   * peers'), the kinds the species want being what they take an interest in.
   */
  update(hx, hy, hz, now, lures = NO_LURES, torches = NO_LURES) {
    if (!this.loaded) return this.lazy.want()
    if (!Number.isFinite(now)) throw new Error(`Wildlife.update: world time ${now}`)
    const dt = this.last === null ? 0 : clamp(now - this.last, 0, 0.1)
    this.last = now
    this.lures = lures
    this.torches = torches
    this._head.x = hx
    this._head.y = hy
    this._head.z = hz
    this._strokes(now)
    const kept = this.kept.spawns
    for (let i = kept.length - 1; i >= 0; i--) {
      if (this._followed(kept[i])) continue
      this._sleep(kept[i])
      kept.splice(i, 1)
    }
    this._rewait()
    for (let i = this.waits.spawns.length - 1; i >= 0; i--) if (this._found(this.waits.spawns[i], now)) this._unwait(this.waits.spawns[i].key)
    // A game loaded or begun in the same place counts the animals already standing there.
    if (this.recount) for (const c of this.byKey.values()) if (Math.hypot(c.x - hx, c.z - hz) < c.spawn.card) this._countCoat(c)
    this.recount = false
    // Past KEEP_UP.m on the overworld, or she swimming or indoors, a pet at her heel loses her and waits where it stands.
    if (this.cave === null) for (const c of [...this.byKey.values()]) if (this._hers(c) && c.live.mode === 'tame' && (this.swimming || this.indoors || Math.hypot(hx - c.sx, hz - c.sz) > KEEP_UP.m)) this._lose(c, now)
    if (Math.hypot(hx - this.walkedX, hz - this.walkedZ) > WALK_M) {
      walkTiles(this.tiles, hx, hz, TILE, RADIUS, (tx, tz) => this._grow(tx, tz), (t) => this._leave(t), this.later)
      this.walkedX = hx
      this.walkedZ = hz
    }
    // A card not drawn last frame (update or carry) is an animal no longer on the card rung.
    for (const c of this.carded) if (c.cardDrawn !== this.frame) this._uncard(c)
    this.frame++
    this.replayed = 0
    this.behind = 0

    // The bodies of animals that unloaded, finishing their dissolve where they stood. They do not walk, turn or pick anything: they are a fade.
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const f = this.fading[i]
      f.puppet.step(dt)
      if (!f.puppet.done) continue
      this._park(f.puppet, f.sp)
      this.fading[i] = this.fading[this.fading.length - 1]
      this.fading.pop()
    }

    const want = tickOf(now)
    // Each animal under with her is stepped with the cave's hintY at its own floor, so a pet above or below her reads the ground it stands on; hintY is hers again after.
    this._floor = this.cave === null ? NaN : this.cave.walk.hintY
    for (const t of this._stepped()) {
      for (const s of t.spawns) {
        if (now < s.deadUntil) continue
        if (t !== this.waits && this.lost.has(s.key)) continue
        const under = this.cave !== null && s.slot !== null && s.slot.under
        this._in = under ? this.cave.walk : null
        if (under) { this._in.hintY = s.slot.y; this._draft = PADDLE * s.sp.asset.height * s.slot.k }
        this.head = this.cave === null || under ? this._head : this.cave.apron
        // Asleep, it is measured from home, or from where a peer has it at heel; awake, from wherever the score has walked it -- and past its card, not stepped, from where the score has it now, as a joiner waking it would.
        const live = s.slot
        const heel = live ? null : this._peersAt(s.key)
        let ax = live ? live.x : heel !== null ? heel[2] : s.x
        let az = live ? live.z : heel !== null ? heel[4] : s.z
        if (live && live.lod === CARD_RUNGS && !live.live && !live.rejoin) {
          const at = this.score.at(s.key, now)
          poseIn(at.phrase, want - tickAfter(at.start), _farPose)
          ax = _farPose.x
          az = _farPose.z
        }
        const dx = ax - hx
        const dy = (live ? live.y : heel !== null ? heel[3] : s.y) - hy
        const dz = az - hz
        const d2 = dx * dx + dy * dy + dz * dz
        // Asleep and past its card range, it stays asleep: the ladder is not asked.
        if (!live && d2 > s.card * s.card) continue
        const dist = Math.sqrt(d2)
        // One rule decides all three: the rung it is drawn at, whether that rung is the card, and whether it is alive at all.
        // A pet keeping up with her is a card at worst, so it is stepped however far behind it falls.
        const pet = live && live.live !== null && live.live.mode === 'tame' && live.live.by === null && this.her !== null
        const tier = Math.min(pet ? CARD_RUNGS - 1 : CARD_RUNGS, critterTier(s.lodSize, dist, live ? live.lod : CARD_RUNGS, CARD_RUNGS))

        if (tier === CARD_RUNGS) {
          if (!live) continue
          // Past the last rung an animal is not stepped: what is left is its body finishing the dissolve out, and then the wait to see whether she comes back before its slot is worth pooling. The score knows where it is meanwhile.
          live.lod = CARD_RUNGS
          this._wantCard(live, false)
          if (live.cardP < 1) {
            live.cardP = stepLodFade(live.cardP, dt)
            this._drawCard(live)
          }
          if (live.puppet) {
            live.puppet.show(-1)
            live.puppet.step(dt)
            if (live.puppet.done) this._releasePuppet(live)
          } else if (live.cardP >= 1 && dist > s.forget) {
            this._sleep(s)
          }
          continue
        }

        const scar = this.scars.get(s.key)
        if (scar && scar.hp === 0) {
          // Felled, by her torch or a peer's: a woken one lies down where it is, and none is woken again.
          s.deadUntil = Infinity
          if (live) this._fell(live, scar.at)
          continue
        }
        if (!live) {
          // Struck this chapter: not woken, and not measured again until its chapter turns.
          const at = this.score.at(s.key, now)
          if (at.phrase.kind === 'dead') { s.deadUntil = at.start + at.phrase.dur; this.score.forget(s.key); continue }
        }
        const c = live ?? this._wake(s, now)
        if (!c) continue
        // Woken where its score has it, which can be past the card though home is not: it waits there as if it had walked off, or a joiner draws what the others do not.
        if (!live && critterTier(s.lodSize, Math.hypot(c.x - hx, c.y - hy, c.z - hz), CARD_RUNGS, CARD_RUNGS) === CARD_RUNGS) { c.lod = CARD_RUNGS; continue }
        c.lod = tier
        // A card animal with no puppet left dissolving against it is stepped every CARD_EVERY frames (see the constant); with one, every frame, for the fade; and on its first frame after a placement, for the ground.
        // Between steps its card walks on in the shader (_drawCard): only a dissolve's stamp is rewritten, which would otherwise run on.
        if (tier === LOD_RUNGS && !c.puppet && !Number.isNaN(c.px) && (this.frame + c.id) % CARD_EVERY !== 0) {
          if (c.cardWant || c.cardP < 1) c.cardDrawn = this.frame
          if (c.cardP < 1 && c.card >= 0) setCardFadeAt(this.cardView, c.card, c.cardWant ? c.cardP : -(1 - c.cardP))
          continue
        }
        // A far body gliding through this tick (_glide) is carried by the shader until the tick turns.
        if (c.coast === want && c.puppet !== null && c.puppet.to === tier && !scar) continue
        // Too far behind to replay in a frame -- back from past the card rung, or a tab that slept -- it is placed afresh where the score (or the room) has it now, which a planned phrase gives closed-form; a live one is integrated, so it is dropped and noticed again, but for her pet, which goes on from where it was.
        if (want - c.rec.tick > CATCH_UP_TICKS) { if (this._hers(c)) c.rec.tick = want - 1; else this._replace(c, now) }
        this.replayed += stepTo(c.rec, now, (k) => this._step(c, k))
        if (c.rec.tick < want) this.behind++
        // Struck: the body is the dragon's from here (kill), and its spawn sleeps until its chapter turns.
        if (c.act === 'dead') { s.deadUntil = c.phraseEnd; this._sleep(s); continue }
        const wasX = c.x
        const wasZ = c.z
        this._pose(c)

        // On a probe frame (or the first after a placement) the real ground,
        // where the body has moved since it was last read; otherwise the plane
        // the last probe measured, which is what makes a long stride cost
        // nothing visible and a standing animal cost no ground at all.
        // A body that coasted between ticks missed its probe frames: it reads the ground on the next tick once they are due.
        const probing = (this.frame + c.id) % PROBE_EVERY[tier] === 0 || Number.isNaN(c.px) || (c.gliding && this.frame - c.probedAt >= PROBE_EVERY[tier])
        const ground = under ? this._in : this.walk
        if (probing && (c.x !== c.px || c.z !== c.pz)) {
          const y = under ? this._caveStand(c.x, c.z, this._in.hintY) : ground.heightAt(c.x, c.z)
          if (!under) ground.normalAt(c.x, c.z, undefined, _norm)
          // Against a wall, in rock or over a void the cave answers a sheer normal or WALL or DEEP away: the animal keeps its floor and plane until it is clear or warped.
          if (!under || (Math.abs(y - c.y) <= CAVE_PROBE_DY && Math.acos(Math.min(1, _norm.y)) <= MAX_SLOPE)) {
            c.y = y
            c.afloat = under && this._afloat
            c.nx = _norm.x; c.ny = _norm.y; c.nz = _norm.z
          }
          c.px = c.x; c.pz = c.z
          c.probedAt = this.frame
        } else {
          c.y -= (c.nx * (c.x - wasX) + c.nz * (c.z - wasZ)) / c.ny
        }

        // The card rung: one quad in the card pool, and whatever
        // puppet it still has finishing its dissolve out against it.
        this._wantCard(c, tier === LOD_RUNGS)
        if (c.cardP < 1) c.cardP = stepLodFade(c.cardP, dt)
        if (c.cardWant || c.cardP < 1) this._drawCard(c)
        if (tier === LOD_RUNGS) {
          if (!c.puppet) continue
          c.puppet.show(-1)
          c.puppet.step(dt)
          if (c.puppet.done) this._releasePuppet(c)
          continue
        }

        const puppet = this._takePuppet(c, Math.max(0, now - c.stepStart))
        if (!puppet) continue
        puppet.show(tier)
        const red = scar ? redAt(scar.at, now) : 0
        if (puppet.baked && (red > 0 || c.red)) { dress(puppet, c.key, c.sp, this.coats); reddened(puppet.tint, red) }
        c.red = red > 0
        _pos.set(c.x, c.y, c.z)
        // The body faces +X, yawed about the world up to its heading. It stands
        // on that up, never on the ground's normal, which is only the plane its
        // feet walk between probes: an animal on a hillside is vertical.
        _quat.setFromAxisAngle(UP, c.heading)
        _scl.setScalar(c.k)
        _mat.compose(_pos, _quat, _scl)

        puppet.play(c.clip, c.cue)
        if (c.afloat) puppet.unplant()
        else groundFeet(puppet, c, ground, PLANTED, probing)
        // Held once the clip itself is all the way down: dropped frames leave it behind the step's clock.
        puppet.mixer.timeScale = isSat(c, now - c.stepStart) && puppet.current.time >= c.cycle / 2 - 1e-3 ? 0 : c.pace
        puppet.step(dt)
        // Every frame, whether or not it re-posed: a held puppet slides on in the pose its bone texture holds (puppet.js POSE_EVERY).
        puppet.group.matrix.copy(_mat)
        puppet.group.matrixWorldNeedsUpdate = true
        this._glide(c, puppet, tier === LOD_RUNGS - 1 && !scar && !c.cardWant && c.cardP >= 1 && c.rec.tick === want)
      }
    }
    this.head = this._head
    if (this.cave !== null) this.cave.walk.hintY = this._floor
    this._in = null

    // The felled, on their dead clip where they fell: pulsing red, then black, then dissolving. carry() hangs a body GRIP of its height under the matrix, so the matrix is raised that much.
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const f = this.corpses[i], c = f.c
      if (now - f.at >= FELL.lie) {
        this.drop(c)
        this.corpses[i] = this.corpses[this.corpses.length - 1]
        this.corpses.pop()
        continue
      }
      _pos.set(f.x, f.y + GRIP * c.sp.asset.height * c.k, f.z)
      _quat.setFromAxisAngle(UP, f.heading)
      _scl.setScalar(c.k)
      this.carry(c, _cargo.compose(_pos, _quat, _scl), Math.hypot(f.x - hx, f.y - hy, f.z - hz), dt)
      if (c.puppet && c.puppet.baked) {
        dress(c.puppet, c.key, c.sp, this.coats)
        reddened(c.puppet.tint, redAt(f.at, now)).multiplyScalar(Math.max(0, 1 - (now - f.at) / FELL.dark))
      }
    }

    // The cards of dropped kills finishing their dissolve where they were let go.
    for (let i = this.fadingCards.length - 1; i >= 0; i--) {
      const f = this.fadingCards[i]
      f.p = stepLodFade(f.p, dt)
      if (f.p < 1) { setCardFadeAt(this.cardView, f.id, -(1 - f.p)); continue }
      this._freeCard(f.id)
      this.fadingCards[i] = this.fadingCards[this.fadingCards.length - 1]
      this.fadingCards.pop()
    }
  }

  dispose() {
    this.batch.parent?.remove(this.batch)
    for (const sp of this.species) {
      sp.plain.dispose()
      for (const mats of sp.materials) for (const m of [mats.in, mats.out]) m.dispose()
      sp.asset?.map?.dispose()
      sp.asset?.skins?.dispose()
      for (const geo of sp.asset?.tiers ?? []) geo.dispose()
    }
  }
}
