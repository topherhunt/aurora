import { assetUrl } from './asset-stamps.js'
import THREE from '../three-instance.js'
import { setHeadEye } from '../head-eye.js'

import { FAR_TILES_URL, SEED, SKYLINE_URL, WORLD_PLAN_URL } from './config.js'
import { fetchIsland } from '../v4/fetch-island.js'
import { ISLAND_RELIEF, islandHeight } from '../v4/world.js'
import { V2Height } from './height/field.js'
import { RELIEF_SHIPPED } from './height/relief.js'
import { Layers } from './layers/layers.js'
import { townsOccupyAt } from './layers/towns.js'
import { TRADES, fieldSpots, pumpkinSpots, wearOf } from './layers/trades.js'
import { applyWorldPlan, loadWorldPlan, planWorld, unpackWorldPlan, worldPlanKey } from './layers/world-plan.js'
import { Towns, WINDOW_GLOW } from './render/towns.js'
import { TOWNSFOLK, Townsfolk } from './render/townsfolk.js'
import { WILD, WildStriders } from './render/wild-striders.js'
import { Journeys } from './render/journeys.js'
import { Signposts } from './render/signposts.js'
import { Bridges } from './render/bridges.js'
import { Palisades, PALISADE_CARDS } from './render/palisades.js'
import { Castles } from './render/castles.js'
import { Climb } from './climb.js'
import { loadStoneBridge } from '../bridges/stone-bridge.js'
import { BiomeField } from './layers/biome.js'
import { TerrainV2 } from './terrain/terrain-v2.js'
import { TerrainWire } from './terrain/wire.js'
import { ObstacleWire } from './render/obstacle-wire.js'
import { LOD, MIN_TRI_DEG, MAX_TRI_DEG } from './terrain/quadtree-v2.js'
import { WaterSurfaces } from './render/water-surfaces.js'
import { MirrorWater } from './render/mirror-water.js'
import { Skyline } from './render/skyline.js'
import { raymarchGround, screenRay, pointerNdc, pickProp } from './pick.js'
import { describeReason, installLogShip, reportFatal, reportLog, reportWarning } from './log-ship.js'
import { cardStats, loadBakedCards, packCards, recordCards } from '../props/card-cache.js'
import { lazyLoad, openLoads } from './lazy-load.js'
import { PerfTrace, lookAngles, postTrace, r2 } from './perf-trace.js'
import { SUITE, TREE_SUITE, WATER_SUITE, MARIONETTE_SUITE } from './perf-suite.js'
import { MarionetteTrial, ROSTER } from './render/marionette-trial.js'
import { Marionettes, marionetteId } from './render/marionettes.js'
import { Census } from './perf-census.js'
import { DrawAudit } from './perf-audit.js'
import { halveDraw, dropDiscard, setXrSamples, readXrSamples } from './render/ab-switch.js'
import { UploadCounter } from './gl-uploads.js'
import { UniformLatch } from '../uniform-latch.js'
import { failedPrograms, textureAudit } from './render/gl-audit.js'
import { XrHand, updateXrHands } from './xr-hands.js'
import { BuildScheduler } from './build-budget.js'

// Ms of a frame the tile layers' builds share, nearest tile first (build-budget.js). Infinity builds every queued tile the frame it is queued; a finite value spreads them.
const BUILD_MS = 5
const buildScheduler = new BuildScheduler(BUILD_MS)
window.v2build = buildScheduler // console: `v2build.debt`, `v2build.lastMs`
import { RecordTrace } from './record-trace.js'
import { VoiceNote } from './voice-note.js'
import { AmbientTrace } from './ambient-trace.js'
import { GpuTimer } from './gpu-timer.js'
import { Spikes } from './spikes.js'
import { Trees, TILE as TREE_TILE, DENSITY as TREE_DENSITY, TRUNK_STRIDE } from './render/trees.js'
import { NearPines } from './render/near-pines.js'
import { Ferns, TILE as FERN_TILE, FERN_PERCH_STRIDE } from './render/ferns.js'
import { Wildfire, TORCH_CAP, TOUCH_STEP_S } from './render/wildfire.js'
import { flicker as flameFlicker, FLICKER, FlamePool, Flames, flamesNear } from './render/fire.js'
import { BREATH_LIGHT } from './render/dragon-fire.js'
import { HEARTH_LIGHT } from './hearth-light.js'
import { TriFlames } from './render/fire-tris.js'
import { advanceBakedClock, bakedRoot, cullBakedTo, puppetMode, setPuppetMode } from './render/baked-puppet.js'
import { Boulders } from './render/boulders.js'
import { Grass, TILE as GRASS_TILE } from './render/grass.js'
import { TerrainTint } from '../terrain/terrain-tint.js'
import { createPlainTerrainMaterial } from '../terrain/terrain-material.js'
import { preloadTerrainDetail } from '../terrain/grit-texture.js'
import { Rocks } from './render/rocks.js'
import { Mushrooms, TILE as MUSHROOM_TILE } from './render/mushrooms.js'
import { Deadwood, TILE as DEADWOOD_TILE, loadDeadwoodBank } from './render/deadwood.js'
import { LitterCards } from './render/litter-cards.js'
import { Sticks, KIND as STICK, TIP as STICK_TIP } from './render/sticks.js'
import { Bones, loadBonesBank } from './render/bones.js'
import { Carrots, loadCarrotsBank } from './render/carrots.js'
import { Pumpkins, KIND as PUMPKIN, LANTERN, FLAME, LIGHT_M as LANTERN_LIGHT_M, SIZE_M as PUMPKIN_SIZE, CARVE_BYTES, cutSweep, rayInto, encodeCarve, decodeCarve } from './render/pumpkins.js'
import { TIP as KNIFE_TIP, HEEL as KNIFE_HEEL } from './knife.js'
import { buildKey } from './castle-key.js'
import { Rowboats, loadRowboatsBank } from './render/rowboats.js'
import { Boats, V_MAX as BOAT_V_MAX } from './boats.js'
import { Fish } from './render/fish.js'
import { SeaweedScatter } from './render/seaweed-scatter.js'
import { FishLeap } from './render/fish-leap.js'
import { Frogs } from './render/frogs.js'
import { Crabs } from './render/crabs.js'
import { Butterflies } from './render/butterflies.js'
import { Grasshoppers } from './render/grasshoppers.js'
import { Fireflies } from './render/fireflies.js'
import { Spiders, shippedSpider } from './render/spiders.js'
import { TINT as CAVE_SPIDER_TINT, TAKEN as CAVE_SPIDER_TAKEN } from './render/cave-spiders.js'
import { Wildlife, CAVE_LEAD } from './render/wildlife.js'
import { Snowmen } from './render/snowmen.js'
import { Skeletons, placeKey } from './render/skeletons.js'
import { Wisps, wispPlaces } from './render/wisps.js'
import { CastleGhost, GHOST } from './render/ghost.js'
import { CastleFolk, FOLK, maidSays } from './render/castle-folk.js'
import { RunePanel } from './ui/rune-panel.js'
import { ChestPanel, CHEST_SLOTS } from './ui/chest-panel.js'
import { CELL_PITCH, cellPhoto, paintCell } from './ui/slot-cell.js'
import { SlotPop } from './ui/slot-pop.js'
import { Fistful } from './ui/fistful.js'
import { HeldCounts } from './ui/held-count.js'
import { buildRuneAtlas } from './render/rune-atlas.js'
import { WardHum } from './audio/ward-hum.js'
import { Sheets } from './render/sheets.js'
import { TREAT, Treats, doorOnRay, nightOf } from './treats.js'
import { Giants } from './render/giants.js'
import { BoneDrakes, overworld as drakeOverworld } from './render/bone-drakes.js'
import { boneSites, caveRibs, caveWorld as drakeCave } from './render/cave-bones.js'
import { COAT_BASE, DREAPER, Dreapers } from './render/dreapers.js'
import { Ambush } from './render/ambush.js'
import { Lithians } from './render/lithians.js'
import { Chimeskinks } from './render/chimeskinks.js'
import { Rumpuses } from './render/rumpuses.js'
import { CaveHost } from './cave-host.js'
import { HOUSE_WIRE, HouseHost } from './house-host.js'
import { Leafkin } from './render/leafkin.js'
import { LeafkinGround } from './render/leafkin-ground.js'
import { Villagers } from './render/villagers.js'
import { Trust } from './trust.js'
import { Loot, place } from './loot.js'
import { Lasting } from './lasting.js'
import { Coats } from './coats.js'
import { atFence, farmFoxes, foxGround } from './render/farm-foxes.js'
import { SKIN_GLOW } from './render/skins.js'
import { ALTAR, LABYRINTH, altarY, entranceOf, labyrinthAt, timeLimit } from './layers/labyrinths.js'
import { mulberry32 } from '../sim/mathx.js'
import { SAVE_TOWNS, SAVE_WORLD, migrateSave, placed } from './saves.js'
import { ITEMS, SMALL, Items, buildBauble, buildBough, itemUrl, loadItemSkins, sortOf, stackOf } from './items.js'
import { Faces, PACK, PACK_SLOTS, countIn, countOf, fits, roomFor, sortPack, stow, takeOut } from './backpack.js'
import { Christmas, PLANT_ROOM } from './christmas.js'
import { parseTreeKey } from './felling.js'
import { hearthPot } from './kettles.js'
import { SINGE, SWORD, landed, recut, shielded, touches } from './singe.js'
import { PeerBurns } from './peer-burns.js'
import { gained, spoilId } from './spoils.js'
import { Her } from './keep-up.js'
import { Conversations } from './conversations.js'
import { Rapport } from './talk/rapport.js'
import { newMemory } from './dialogue/talk.js'
import { Sightings, loadTalk, saveTalk } from './dialogue/game.js'
import { QuestLog, hideouts as townHideouts } from './talk/quests.js'
import { toLocal as castleToLocal, toWorld as castleToWorld } from './layers/castles.js'
import { CASTLE } from './castles/layout.js'
import { spentBooks } from './castles/wards.js'
import { roleName, sectionName } from './talk/castle-ways.js'
import { SCENE, sceneContext } from './scene-context.js'
import { Hobs } from './render/hobs.js'
import { Roosts, loadEggBank } from './render/roosts.js'
import { Dragons } from './render/dragons.js'
import { Entrances, PORTAL, SCREEN_POOL, holeBox, loadMouthBank } from './render/entrances.js'
import { HOUSE_BOUNDS, RoomProps } from './render/room-props.js'
import { InteriorView, loadInteriorTextures } from './render/interior.js'
import { RoomLight } from './render/room-light.js'
import { Residents } from './render/residents.js'
import { InteriorStone, flatField, rAt, rollInterior } from './rooms/interior.js'
import { TownInteriorView } from './render/town-interior.js'
import { TownResidents } from './render/town-residents.js'
import { Handovers } from './render/handovers.js'
import { BRAWL, Brawls } from './render/brawls.js'
import { BeastGifts } from './render/beast-gifts.js'
import { CELLAR, STORAGE_CHEST, TownInteriorStone, rollTownInterior, townGround, within } from './rooms/town-interior.js'
import { LAMP, Lamps, loadLampBank } from './render/lamps.js'
import { Hearth } from './render/hearth.js'
import { Stools } from './render/stools.js'
import { Shell } from './render/shell.js'
import { rollVillage, buildVillage, gardenSpots, plotsOccupy, roofFerns, villageBiome, weedGardens, WOOD } from './rooms/village.js'
import { keyHash } from '../sim/score.js'
import { CRITTER_GLB, loadCritterGlb, setTierTint } from './render/critters.js'
import { setFarPool } from './render/far-bodies.js'
import { BARE_MARIONETTE } from './render/striders.js'
import { eyeLift } from './render/tile-pool.js'
import { Litter } from './render/litter.js'
import { buildTextureArray, loadImageLayers } from '../textures.js'
import { bakeRockImpostor, buildRockBank } from '../props/rock-bank.js'
import { setSnow, setMoss, setPropClock, setDissolves, setStripTiling, getStripTiling, setWindEnabled, cardFacing, treeMeshGain } from '../material.js'

// v1 LEAF MODULES, shared on purpose (§18's shared list). Every one of these is
// about the SKY or about the BODY and neither depends on where the ground came
// from. What v2 must not import is v1's ANSWER to the ground question --
// sim/terrain-height.js and sim/phase-a.js -- and scripts/check-v2.mjs fails
// the build if it ever does.
import { Player, LOCOMOTION } from '../player.js'
import { EyeLevel } from './eye-level.js'
import { WalkSurface, lobLanding, slideBack, netLanding, overhead } from './walk.js'
import { BodyPush, peopleLayer } from './body-push.js'
import { Hands, REACH_M, sameThing } from './hands.js'
import { HoverGlow } from './render/hover-glow.js'
import { DIAL, RING, DropDials, dropNeedsHold } from './render/drop-dial.js'
import { HandsNet } from './hands-net.js'
import { Archery, BOW_GLB, Bows, Flights, KIND as BOW, QUIVER_GLB, Surfaces, damageOf, landingFromWire, landingOf, landingToWire, shotFromWire, shotToWire, strikeBody } from './archery.js'
import { creatureFrame, strikeCreature, woundCreature } from './arrow-targets.js'
import { ArcheryPools } from './render/archery-pools.js'
import { FLAREGUN_GLB, FlareGuns, GunWindows, ShotFlash, KIND as FLAREGUN, CHARGES as FLARE_CHARGES, PALETTE, MUZZLE, RECALL_M, RECALL_DEG, aimTarget, strikeAt, pressSafety, roomKey } from './flaregun.js'
import { CAP as FLARE_CAP, FLARE, Flares, fromWire, toWire, recallFromWire, recallToWire, REST_M, GROUND_M, LIFT_M } from './render/flares.js'
import { Flints, FLINT_GLB, KIND as FLINT, SPARK, SPARK_CAP, SPARK_M, SPARK_S, STRIKE, clickBuffer, sparkColor, strikeCatches } from './flint.js'
import { CreatureNet } from './creature-net.js'
import { taken } from './taken.js'
import { Sky } from '../sky.js'
import { Stars } from '../stars.js'
// See the header of render/aurora.js: the field is integrated as a convolution
// on a 512x64 map once per frame instead of per pixel, which is what pays for a
// full sky dome. The band mesh it replaced is parked in archive/aurora-mesh/.
import { SkyAurora } from './render/aurora.js'
import { Water, WATER, UNDERWATER, CURRENT, currentDrift, murkDensity, murkLinear, murkAir } from '../water.js'
import { WorldClock, CLOCK, WEATHER, daynessOfElev } from '../clock.js'
import { WorldLighting, TORCHES, TORCH_REACH } from '../lighting.js'
import { SkyProbe, PROBE } from '../sky-probe.js'
import { SKY_GLSL } from '../sky-glsl.js'
import { Wreaths } from './render/wreaths.js'
import { Precip } from './render/precip.js'
import { WorldProbe, WORLD_PROBE } from '../world-probe.js'
import { Input } from '../input.js'
import { Netplay } from '../net.js'
import { popLog } from './render/net-ease.js'
import { PeerAvatars, WEARABLE, loadOwnHand, ownHand } from './render/avatar.js'
import { EYE_LINE, FIT_MIN, FIT_MAX } from './render/avatar-rig.js'
import { SoundEngine } from './audio/sound-engine.js'
import { WorldSense } from './audio/sense.js'
import { Ambience, RATE, RULES as SOUND_RULES, SOUNDS } from './audio/ambience.js'
import { Music, MUSIC_VOLUMES, musicFromWire, poolFor } from './audio/music.js'
import { BufferSong, decoded } from './audio/buffer-song.js'
import { BED_REACH_M, FlameTouch, Health, MAX_HP, SLEEP, Sleep, besideBed, fallDamage, feetOnBed, hoursToBoundary, inBed, leadsSleep, liesOn, rayHitsBed } from './vitals.js'
import { VitalsHud, heartbeatBuffer } from './render/vitals-hud.js'
import { WarnMark } from './render/warn-mark.js'
import { Bites, EAT, Effects, atMost, buzzBuffer, edible, fedRec, feedWire, reversedBuffer } from './eating.js'
import { siteCellars, groupSystems, caveEntries } from './caves/sites.js'
import { planCave, EXIT_R } from './caves/build.js'
import { CaveWalk } from './caves/walk.js'
import { GEMS, routeFrom, veinsOf } from './caves/veins.js'
import { PICK, Pick } from './pickaxe.js'
import { CaveMouths, loadTunnelMouth } from './render/cave-mouths.js'
import { CaveRoom, CAVE_AIR, CAVE_MURK, DOOR as CAVE_DOOR } from './render/cave-room.js'
import { ChalkStones, KIND as CHALK } from './render/chalk.js'
import { CaveCaps, KIND as CAVECAP } from './render/cave-caps.js'
import { Chalk, ChalkPen, onRock, rayRock } from './caves/chalk.js'

// The terrain's detail textures and the prop atlas's procedural layers, each on another core while the renderer and the room's first steps take the main thread. The atlas is awaited at its first use (propAtlas), the detail by the terrain step.
const terrainDetail = preloadTerrainDetail()
const atlasData = new Promise((resolve, reject) => {
  const worker = new Worker(new URL('../atlas-worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => {
    worker.terminate()
    resolve(data)
  }
  worker.onerror = (e) => {
    worker.terminate()
    reject(new Error(`atlas-worker: ${e.message}`))
  }
})

// The trees' albedo-weighted night lift (lighting.js APPLY), so canopy shade goes dark instead of grey; the pool's clump pictures share it.
const TREE_LIFT = { mix: 1, gain: 7 }

// First, before anything below can warn: a copy of every warning and error goes
// to the dev server's tmp/client-log.txt, for the headset, which shows none of
// them to anyone at a desk. See log-ship.js.
installLogShip()

// ---------------------------------------------------------------------------
// The game's host (DESIGN.md §18): `/` on a desktop and in the headset alike.
//
// The day-night wiring's ordering inside applySky() below must stay unchanged;
// the reasons are written there.
//
// THREE THINGS ARE VISIBLY DIFFERENT FROM v1 AND ARE NOT BUGS:
//
//   No terrain shadows. WorldLighting is constructed and every material is
//   patched, but nothing calls lighting.setMaps() -- the horizon map is baked by
//   Phase A, which is v1's macro pass over v1's procedural field. Until v2 grows
//   its own, the patch compiles its unready variant: full sun and open sky as
//   constants, with the samplers, the trig and the two dead texture fetches left
//   out of every material rather than branched around at fragment rate. The
//   mountains light correctly and cast nothing.
//
//   No Phase A water. water.setFromPhaseA() is never called, so water.levelAt()
//   is null everywhere and the v1 lake mesh does not exist. All water here is
//   AUTHORED -- lakes and rivers out of the document, built by WaterSurfaces
//   onto the same shared water material, so they wave and reflect exactly like
//   v1's does.
//
//   The prop scatter is TREES, GRASS, FERNS, ROCKS, MUSHROOMS, DEADWOOD and
//   LITTER. Each is a TILED, camera-following scatter that THINS WITH DISTANCE:
//   full density inside its own radius, then halving every time the distance
//   doubles. They are pure functions of position, so they cover the whole map
//   and the same plants come back when you walk away and return, and the
//   thinning is what buys a 1.5 km forest for ~41k instances instead of the 350k
//   a uniform disc would need. Every instance carries the distance at which it
//   stops existing and render/rim.js stamps a quarter-second dither as it
//   crosses, so rims and thinning bands dissolve rather than pop. The plants'
//   far tiers are camera-facing billboards spun in the vertex shader. Each bed's
//   own radii, densities and ladder live in its own header and are deliberately
//   NOT restated here -- render/trees.js, grass.js, ferns.js, rocks.js.
//
//   ROCKS RUN SIX OF THAT SAME SCATTER AT ONCE, because a pebble is 25 cm and a
//   landmark is 20 m and no one density-and-radius pair carries both. There is
//   exactly ONE boulder mesh in the world; what varies is where copies of it go,
//   how big, which way up and what colour. Each site is classified river /
//   forest / cliff / peak, and that decides the size range, the rate and the
//   palette. Snow and moss then arrive from two world lines running in opposite
//   directions, so a rock on a summit is white and the same rock in a damp wood
//   is green, neither costing a byte per instance. See DESIGN.md §25,
//   props/rock-bank.js for the one asset and material.js for the two lines.
//
//   MUSHROOMS ARE THE ONE LAYER THAT IS NOT A SCATTER OVER OPEN GROUND. A clump
//   grows at the foot of something, so where it goes is read back out of the
//   trees and rocks ALREADY standing rather than rolled from position alone.
//   That is why this file builds, re-places and steps them LAST everywhere --
//   see the note at their construction. They are the cheapest layer in the world
//   by a wide margin. See render/mushrooms.js.
//
// BOOT IS ASYNCHRONOUS AND ORDERED: the baked island (src/v4/world.js openIsland:
// its height map, its layers document, everything placed), then the laid world
// (layers/world-plan.js), then the terrain, the water and the scatters round her.
// ---------------------------------------------------------------------------

const FOG_COLOR = 0x9db4cf
const SUN_COLOR = 0xfff2dc

const boot = document.getElementById('boot')
const bootLine = document.getElementById('boot-line')
const bootSub = document.getElementById('boot-sub')
const bootSay = (html) => {
  if (bootLine) bootLine.innerHTML = html
}

// Boot's substeps, each timed, for the overlay's subline and the console.
//
// Everything in bootWorld after the two fetches is synchronous, so a status
// line written before a step is never painted: the browser gets no frame until
// bootDone, and the overlay sits on the last fetch's line for the whole
// build. bootStep closes the previous step's timer, writes the running
// breakdown, then yields a frame so what it wrote is on screen while the step
// runs. The step's clock starts after the yield, so a render the yield lets
// through (flat mode draws the half-built scene until `ready`) is not charged
// to the step that follows it. The frame is raced against a timeout because a
// hidden tab never fires requestAnimationFrame, and boot must not stall in a
// tab nobody is looking at.
//
// A YIELD IS NOT FREE, so `YIELD_AFTER_MS` caps how stale the overlay may go
// rather than buying a frame per step: half the build's steps run under 5 ms
// and a frame costs 13.9 ms on a 72 Hz headset whatever the step did, so a run
// of cheap ones collapses into one frame and only what could hold the screen
// gets its own. That frame is where the step's new materials compile and its
// buffers upload, so its wait is charged to the step before it as `frame`.
const bootSteps = []
let bootStepName = null
let bootStepAt = 0
let bootUnyielded = 0
const YIELD_AFTER_MS = 16
const bootFmtMs = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms.toFixed(0)} ms`)
// performance.now() at each boot phase's start, for the report: `main` is this module's body (every static import fetched and run), then the renderer and scene up, then the room build begun.
const bootMarks = { main: performance.now(), renderer: 0, room: 0 }
// The setup phase (renderer up to the room build) split at setupMark()s, each the time since the mark before it.
const setupMarks = []
function setupMark(name) {
  const at = performance.now()
  setupMarks.push({ name, ms: at - (setupMarks.length ? setupMarks[setupMarks.length - 1].at : bootMarks.renderer), at })
}
// Deploy-baked card photographs (props/card-cache.js); scripts/bake-cards.mjs boots the build with ?bakecards to record them. Dev always bakes live.
const BAKE_CARDS = new URLSearchParams(location.search).has('bakecards')
if (BAKE_CARDS) {
  recordCards()
  window.__cards = { stats: cardStats, pack: packCards }
}
const cardsLoad = import.meta.env.PROD && !BAKE_CARDS
  ? loadBakedCards('/cards.bin').catch((err) => reportWarning(`[v2] no deploy-baked cards, baking them all live: ${err.message}`))
  : null
async function bootStep(name) {
  if (bootStepName !== null) {
    const ms = performance.now() - bootStepAt
    bootSteps.push({ name: bootStepName, ms, frame: 0 })
    bootUnyielded += ms
  }
  bootStepName = name
  if (bootSub) {
    bootSub.innerHTML =
      bootSteps.map((s) => `${s.name} ${bootFmtMs(s.ms)}`).concat(name === null ? [] : [`<b>${name} ...</b>`]).join(' &middot; ')
  }
  if (bootUnyielded >= YIELD_AFTER_MS || bootSteps.length === 0) {
    bootUnyielded = 0
    const t0 = performance.now()
    await new Promise((resolve) => {
      requestAnimationFrame(() => setTimeout(resolve, 0))
      setTimeout(resolve, 100)
    })
    if (bootSteps.length) bootSteps[bootSteps.length - 1].frame += performance.now() - t0
  }
  bootStepAt = performance.now()
}
/**
 * Close the running step and print the build's table: the boot's when `swapTo`
 * is null, else the swap into the room of that id (passed in, since this sits
 * outside the boot closure that holds `currentRoom`).
 *
 * EVERY build calls this, the first and each swap after it. A step left open
 * runs until the next `bootStep`, which for a swap is the next room -- so the
 * whole of her stay in this room would be charged to the step that finished
 * building it.
 */
function bootReport(swapTo) {
  const now = performance.now()
  if (bootStepName !== null) bootSteps.push({ name: bootStepName, ms: now - bootStepAt, frame: 0 })
  bootStepName = null
  const sum = (key) => bootSteps.reduce((s, x) => s + x[key], 0)
  const wall = now - bootMarks.room
  const build = `build ${bootFmtMs(wall)}: steps ${bootFmtMs(sum('ms'))} + frames ${bootFmtMs(sum('frame'))} + other ${bootFmtMs(wall - sum('ms') - sum('frame'))}`
  const steps = 'steps: ' + bootSteps.slice().sort((a, b) => b.ms + b.frame - a.ms - a.frame)
    .map((s) => `${s.name} ${bootFmtMs(s.ms)}${s.frame >= 1 ? ` +${bootFmtMs(s.frame)} frame` : ''}`).join(', ')
  if (swapTo !== null) return reportLog(`[v2] room ${swapTo} ${build}; ${steps}`)
  // Everything fetched so far. transferSize is 0 for a cache hit, so a warm boot reads as near-zero MB.
  const fetches = performance.getEntriesByType('resource')
  const lastEnd = (list) => list.reduce((m, e) => Math.max(m, e.responseEnd), 0)
  const isJs = (e) => /\.m?js(\?|$)/.test(e.name)
  const gl = renderer.getContext()
  const device = navigator.userAgent.match(/Quest[ \d]*(Pro)?/)?.[0].trim() ?? 'desktop'
  const cards = cardStats()
  reportLog(
    `[v2] boot ready ${bootFmtMs(now)} on ${device} (${import.meta.env.DEV ? 'dev' : 'prod'}, ${gl.drawingBufferWidth}x${gl.drawingBufferHeight}): ` +
    `code ${bootFmtMs(bootMarks.main)}, renderer ${bootFmtMs(bootMarks.renderer - bootMarks.main)}, ` +
    `setup ${bootFmtMs(bootMarks.room - bootMarks.renderer)} (${setupMarks.map((m) => `${m.name} ${bootFmtMs(m.ms)}`).join(', ')}, to room ${bootFmtMs(bootMarks.room - setupMarks[setupMarks.length - 1].at)}), ${build}; ` +
    `${renderer.info.programs.length} shader programs, parallel compile ${renderer.extensions.has('KHR_parallel_shader_compile') ? 'yes' : 'no'}; ` +
    `cards ${cards.mode === 'off' ? 'all live (dev)' : `${cards.baked} pre-baked, ${cards.live} live`} so far; ` +
    `${fetches.length} fetches ${(fetches.reduce((s, e) => s + e.transferSize, 0) / 2 ** 20).toFixed(1)} MB over the wire, ` +
    `js done ${bootFmtMs(lastEnd(fetches.filter(isJs)))}, last done ${bootFmtMs(lastEnd(fetches))}; ${steps}`
  )
}
const bootDone = async () => {
  await bootStep(null)
  bootReport(null)
  openLoads()
  if (boot) boot.classList.add('gone')
}
// A failed boot must READ as a failed boot. The overlay covers the canvas, so
// swallowing the error here would leave a grey rectangle and no explanation.
const bootFail = (err) => {
  console.error(err)
  if (boot) {
    boot.classList.remove('gone')
    boot.innerHTML = `<pre>v2 failed to start\n\n${err && err.stack ? err.stack : err}</pre>`
  }
}

// A headset has no devtools console, and the DOM overlay isn't rendered inside
// the VR session at all, so a crash AFTER VR entry (bootFail above only helps
// before/outside VR) goes onto a world-space panel as well. Set once there is a
// camera to attach the error plane to (see the block after the renderer boot
// below); reportRuntimeError still runs bootFail unconditionally, since it
// also covers the flatscreen case.
let showQuestRuntimeError = null
// Set once the ambient trace exists: uploads its last windows with the error (AmbientTrace.crash).
let uploadCrashTrace = null
// Set once caves exist: takes an error that struck in one by getting her out of it, or returns false for it to end the game.
let caveRescue = null

// The first error to arrive, held forever. Two things read it: tick(), which
// stops dead (a throw inside the frame fires window.onerror EVERY frame
// after, and the fiftieth copy of a stack buries the first), and
// reportRuntimeError itself, so the overlay keeps the first error rather than
// whatever the dying frame threw next.
let fatalError = null

/**
 * Leave VR, so the DOM overlay is on a surface the wearer can actually see.
 *
 * Not a courtesy: while an XR session is live the headset composites the
 * SESSION's framebuffer and nothing in the page is on screen at all, so the red
 * message is invisible until the session is gone.
 *
 * try/catch around the whole of it, because this runs from window.onerror: a
 * crash during module evaluation reaches here before the `let renderer` line
 * has run, and reading it then is a temporal dead zone throw out of the one
 * handler nobody else is watching. The session's 'end' runs the sessionend
 * handler, which puts the desktop view back.
 */
function exitVR() {
  try {
    if (renderer) renderer.xr.getSession()?.end()
  } catch (err) {
    console.error('[v2] could not leave VR to show the error', err)
  }
}

function reportRuntimeError(err) {
  if (fatalError) {
    console.error(err)
    return
  }
  try {
    if (caveRescue !== null && caveRescue(err)) return
  } catch (rescueErr) {
    console.error('[v2] could not get her out of the cave', rescueErr)
  }
  fatalError = err
  reportFatal(err)
  // In a try: the world the trace describes is the one that just broke, and the overlay below must still come up.
  try {
    if (uploadCrashTrace) uploadCrashTrace(err)
  } catch (traceErr) {
    console.error('[v2] could not cut a crash trace', traceErr)
  }
  bootFail(err)
  exitVR()
  // Belt and braces, and the order matters: if the session refuses to end, the
  // world-space plane is the only surface the wearer has left.
  if (showQuestRuntimeError) showQuestRuntimeError(err)
}
/** What she was doing, for an error that carries no stack of its own. In a try: an error during boot fires before the lets read here exist. */
function whereNow() {
  try {
    const p = player.rig.position
    return `room ${currentRoom.id}, cave ${cave !== null}, cave build ${caveBuild !== null}, indoors ${indoors !== null}, door busy ${doorBusy}, xr ${renderer.xr.isPresenting}, flying ${player.flying}, at ${Math.round(p.x)},${Math.round(p.y)},${Math.round(p.z)}`
  } catch (err) {
    return `(during boot: ${err.message})`
  }
}
/** An Error for a throw or rejection that is not one; its stack is only its message, since a stack taken here would name this listener. */
function stackless(what) {
  const err = new Error(`${what}; ${whereNow()}`)
  err.stack = err.message
  return err
}
window.addEventListener('error', (e) => reportRuntimeError(e.error instanceof Error ? e.error : stackless(`uncaught ${describeReason(e.error)}: "${e.message}" at ${e.filename}:${e.lineno}:${e.colno}`)))
window.addEventListener('unhandledrejection', (e) => {
  reportRuntimeError(e.reason instanceof Error ? e.reason : stackless(`unhandled rejection with ${describeReason(e.reason)}`))
})

// --- renderer ---------------------------------------------------------------
//
// A plain three WebGLRenderer owns the canvas and the XR session. Moving around is entirely Player.update(dt, moveInput) below, in and out of XR; the
// controllers are XrHand grips (xr-hands.js) posed from the XR frame. Everything below this block only ever touches the `renderer`/`scene`/`camera`/`rig`
// locals and the two hands, never the construction details.

let renderer, scene, camera, rig, leftGrip, rightGrip
const leftHand = new XrHand('left')
const rightHand = new XrHand('right')
const xrHands = [leftHand, rightHand]
// The frame body, from the end of this file once the world's tick exists; until then the loop only draws.
let frameBody = null

// FIXED FOVEATED RENDERING, at the maximum, and stated rather than defaulted to
// (three's WebXRManager opens `let foveation = 1.0`), so the number is
// findable. 1 is the driver's most aggressive setting, 0 is off.
//
// MEASURED ON A QUEST 2 and it is load-bearing: in a frame already struggling at
// 41 fps, turning foveation off took it to 30. There is no toggle for it because
// every rung below 1 is worse and none of them buys anything -- 0.5 was
// indistinguishable from 1 by eye AND by framerate, which is the number to reach
// for if the peripheral softening ever becomes the thing that annoys.
//
// IT IS NOT THE CAUSE OF THE PANEL FLICKER. That was the first theory and the
// headset refuted it: the flashing survives every level including 0. Do not
// re-run this experiment.
const FOVEATION = 1

// Everything from here to the end of the file runs in an async IIFE so the boot can await its steps.
;(async () => {

// `antialias: true` matters on the Quest: without edge coverage on the distant
// ridge lines a shimmering skyline reads as the terrain itself flickering.
//
// `logarithmicDepthBuffer` is opt-in behind `?logdepth` rather than on
// by default: it costs a per-fragment gl_FragDepth write (which defeats early
// -Z on tiled mobile GPUs, exactly the wrong trade on a Quest 2) and the
// near/far fix below should make it unnecessary. It is here so the two can be
// A/B'd in the headset without a code change, because depth precision is not
// something a desktop can reproduce.
renderer = new THREE.WebGLRenderer({
  alpha: true,
  antialias: true,
  powerPreference: 'high-performance',
  precision: 'highp',
  logarithmicDepthBuffer: new URLSearchParams(location.search).has('logdepth'),
})
renderer.setPixelRatio(window.devicePixelRatio)
renderer.toneMapping = THREE.NoToneMapping
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.sortObjects = true
// Transparent draws sort by renderOrder alone, then scene-graph order, never by depth.
renderer.setTransparentSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.id - b.id)
renderer.xr.enabled = true
renderer.xr.setReferenceSpaceType('local-floor')
renderer.xr.setFoveation(FOVEATION)
renderer.domElement.classList.add('world-canvas')
document.body.prepend(renderer.domElement)
scene = new THREE.Scene()
// near/far ARE NOT COSMETIC HERE, and this is the fix for the distant-ridge
// Z-fighting that only shows up in the headset. A 24-bit depth buffer spends its
// precision logarithmically in the far:near ratio, so at a near of 0.005 the
// quantisation at 2 km is on the order of tens of metres and at 4 km it is
// hundreds. Chunk skirts alone are up to 192 m deep on the coarsest tiers
// (skirtDepth = max(2, step * 3) in the chunk mesher), so the skirt and the
// neighbouring chunk's face land in the SAME depth bucket and whichever drew
// last wins. On a monitor that is a static, invisible tie; in XR the head never
// stops moving by a millimetre or two, so the tie is re-broken every frame and
// the whole skyline crawls. far 20000 also matters on its own: stars.js puts its
// sphere at 15000.
camera = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.1, 20000)
rig = new THREE.Group()
rig.name = 'rig'
leftGrip = leftHand.grip
rightGrip = rightHand.grip
rig.add(camera, leftGrip, rightGrip)
scene.add(rig)
const fitCanvas = () => {
  if (renderer.xr.isPresenting) return
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight, false)
}
fitCanvas()
window.addEventListener('resize', fitCanvas)
bootMarks.renderer = performance.now()
// PERFORMANCE MANDATE: draw calls are the Quest's bottleneck (~6 us of main thread per WebGL call, _notes/perf-ledger.md). three's default opaque order groups by material id, which interleaves
// programs (80 program switches in 86 draws); grouping by compiled program first makes each program's `useProgram`, camera and light refresh happen once a pass. Do not revert to material order.
{
  const programOf = (item) => renderer.properties.get(item.material).currentProgram?.id ?? 0
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || programOf(a) - programOf(b) || a.material.id - b.material.id || a.z - b.z || a.id - b.id)
}
// No shader program is linked twice in a page's life. three deletes a program when the last material using it is disposed, and keys a ShaderMaterial's program on ids it reissues once the last material with that source is disposed, so a room swap relinked what the next room shared with the last: seconds of getProgramInfoLog on a Quest. Every program is held once more than its materials hold it, from the moment three links it (bake materials live only for one render), and the first compiled ShaderMaterial of each source is never disposed, which holds its ids. Safe only because every patch site keys all the source it varies (lighting.js variantKey, the per-site customProgramCacheKey): a site that injected room-dependent GLSL under an unchanged key would be handed the stale program.
{
  const programs = renderer.info.programs
  if (!Array.isArray(programs) || programs.length > 0) throw new Error('three program cache is not the empty array this pin expects')
  programs.push = function (program) {
    program.usedTimes++
    return Array.prototype.push.call(this, program)
  }
  const keptSources = new Set()
  const dispose = THREE.ShaderMaterial.prototype.dispose
  THREE.ShaderMaterial.prototype.dispose = function () {
    const source = `${this.vertexShader}\0${this.fragmentShader}`
    if (!keptSources.has(source) && renderer.properties.get(this).programs !== undefined) keptSources.add(source)
    else dispose.call(this)
  }
}
// `?fbscale=0.7` renders the XR eye buffers at that fraction of the headset's default size, the fill-rate A/B: fps that rises with it was GPU-bound. Read by three at session start, so it holds for the whole session. The debug panel's FB cell shows it.
const FB_SCALE = Number(new URLSearchParams(location.search).get('fbscale') ?? 1)
if (!(FB_SCALE > 0 && FB_SCALE <= 2)) throw new Error(`?fbscale must be a number in (0, 2], got ${new URLSearchParams(location.search).get('fbscale')}`)
renderer.xr.setFramebufferScaleFactor(FB_SCALE)
// Every baked creature body draws from here (render/baked-puppet.js); its matrix pass is the flush.
scene.add(bakedRoot)
cullBakedTo(camera)
// The mouse-drag look handler assigns rotation.x/y directly (not via
// quaternion), and three's default Euler order ('XYZ') couples yaw into roll
// as pitch grows -- without this she twists onto her side and eventually
// upside-down under a plain up/down drag, and WASD (read off the now-rolled
// local axes) comes out backwards. 'YXZ' (yaw first, then pitch) is the
// standard FPS-camera order.
camera.rotation.order = 'YXZ'
// Desktop only. In XR three overwrites the camera's local transform with the headset pose (local-floor, under the rig) at every render; the session
// handlers at the end of the file put the desktop pose back on exit.
camera.position.y = LOCOMOTION.eyeHeight
// MSAA samples in the headset. three builds every session's target at 4 (`antialias: true`) with no option for less, so each session start asks for a
// rebuild: 4 over 2 costs 1.4 to 1.6 ms of GPU on a Quest 2 for no difference the user could see (_notes/perf-ledger.md).
const XR_SAMPLES = 2
// A sample count asked for (session start, the `msaa4` and `msaa0` rows), set at the top of the next XR frame (the one place the XR target is current),
// and what GL reads back at the top of the frame after that. Read in the rebuild's own frame, GL reports the old count on an incomplete framebuffer.
const xrMsaa = { ask: null, set: null, read: null }
renderer.xr.addEventListener('sessionstart', () => { xrMsaa.ask = XR_SAMPLES })
// Drawn from the first frame, so the boot's steps show; the world's tick joins once it exists (frameBody).
renderer.setAnimationLoop((t, frame) => {
  // Each step is tried again on the next frame when this one has no pose, since three leaves the XR target unbound then.
  if (xrMsaa.set !== null) {
    const read = readXrSamples(renderer)
    if (read) {
      xrMsaa.read = { asked: xrMsaa.set, ...read }
      xrMsaa.set = null
    }
  } else if (xrMsaa.ask !== null && setXrSamples(renderer, xrMsaa.ask)) {
    xrMsaa.set = xrMsaa.ask
    xrMsaa.ask = null
  }
  updateXrHands(xrHands, renderer, frame)
  if (frameBody) frameBody()
  else renderer.render(scene, camera)
})

// The perf target is 80 Hz (12.5 ms); `?hz=` overrides it for A/B.
const TARGET_HZ = Number(new URLSearchParams(location.search).get('hz')) || 80
async function askHeadsetHz(session) {
  const rates = [...(session.supportedFrameRates ?? [])]
  if (!rates.includes(TARGET_HZ)) { reportWarning(`headset refresh rates ${rates.join('/') || 'unreported'} lack ${TARGET_HZ} Hz; staying at ${session.frameRate ?? 'default'}`); return }
  await session.updateTargetFrameRate(TARGET_HZ)
  reportLog(`[v2] headset refresh rate asked ${TARGET_HZ} Hz, now ${session.frameRate} Hz (offered ${rates.join('/')})`)
}

// The page's one way into VR, where three's VRButton would put it. A click on it is the user activation the AudioContext needs, which a session
// entered from the headset's toolbar (navigator.xr.offerSession) is not: audio would stay suspended until the first trigger pull. three draws into a
// WebXR projection layer wherever the browser has one, so the session asks for 'layers', as VRButton does.
const enterVR = document.createElement('button')
enterVR.className = 'qa-enter-vr'
enterVR.textContent = 'ENTER VR'
enterVR.style.cssText = 'position:absolute;bottom:20px;left:calc(50% - 60px);width:120px;padding:12px 6px;border:1px solid #fff;border-radius:4px;background:rgba(0,0,0,0.5);color:#fff;font:normal 13px sans-serif;text-align:center;opacity:0.5;outline:none;z-index:999;cursor:pointer'
enterVR.onmouseenter = () => { enterVR.style.opacity = '1' }
enterVR.onmouseleave = () => { enterVR.style.opacity = '0.5' }
enterVR.onclick = async () => {
  enterVR.textContent = 'ENTERING ...'
  let session
  try {
    if (!navigator.xr) throw new Error('this browser has no WebXR')
    session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['bounded-floor', 'layers'] })
    await renderer.xr.setSession(session)
  } catch (err) {
    console.error('[v2] enter VR', err)
    enterVR.textContent = `VR FAILED: ${err.message ?? err}`
    return
  }
  askHeadsetHz(session).catch(reportRuntimeError)
}
renderer.xr.addEventListener('sessionstart', () => { enterVR.hidden = true })
renderer.xr.addEventListener('sessionend', () => { enterVR.hidden = false; enterVR.textContent = 'ENTER VR' })
document.body.appendChild(enterVR)

// A plane fixed to the camera (not the panel or the rig -- both can be
// anywhere, or not yet built) so it is guaranteed on-screen the instant an
// error fires, in or out of VR. Also catches a lost WebGL context, which
// fires no JS exception at all (a GPU/driver crash) and would otherwise
// look identical to the reported black-screen-after-VR-entry symptom.
const errCanvas = document.createElement('canvas')
errCanvas.width = 1024; errCanvas.height = 320
const errCtx = errCanvas.getContext('2d')
const errTexture = new THREE.CanvasTexture(errCanvas)
errTexture.colorSpace = THREE.SRGBColorSpace
const errMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(1.1, 0.34),
  new THREE.MeshBasicMaterial({ map: errTexture, transparent: true, toneMapped: false, depthTest: false, side: THREE.DoubleSide })
)
errMesh.position.set(0, 0, -0.9)
errMesh.renderOrder = 999
errMesh.visible = false
camera.add(errMesh)

showQuestRuntimeError = (err) => {
  errCtx.fillStyle = '#2a0a0a'
  errCtx.fillRect(0, 0, errCanvas.width, errCanvas.height)
  errCtx.fillStyle = '#ff9a7a'
  errCtx.font = '22px monospace'
  errCtx.textBaseline = 'top'
  const lines = ['JavaScript error', '', ...String(err?.stack ?? err).split('\n')]
  lines.slice(0, 11).forEach((line, i) => errCtx.fillText(line.slice(0, 72), 14, 10 + i * 27))
  errTexture.needsUpdate = true
  errMesh.visible = true
}

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault() // per spec: without this the context never becomes eligible to restore
  reportRuntimeError(new Error('WebGL context lost (GPU/driver crash, not a JS exception)'))
})

scene.background = new THREE.Color(FOG_COLOR)
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.00022)

// The noon-ish rig the two lights are constructed with; applySky overwrites all
// six values from the palette every frame once the world is up.
const FIXED_RIG = {
  sunDir: new THREE.Vector3(-0.45, 0.62, 0.3).normalize(),
  sunColor: SUN_COLOR,
  sunIntensity: 2.1,
  hemiSky: 0xbfd4ee,
  hemiGround: 0x2c3140,
  hemiIntensity: 0.85,
}
const sun = new THREE.DirectionalLight(FIXED_RIG.sunColor, FIXED_RIG.sunIntensity)
sun.position.copy(FIXED_RIG.sunDir)
scene.add(sun)
const hemi = new THREE.HemisphereLight(FIXED_RIG.hemiSky, FIXED_RIG.hemiGround, FIXED_RIG.hemiIntensity)
scene.add(hemi)

const clock = new WorldClock({ seed: SEED })

// --- sky, which needs nothing from the ground -------------------------------

const lighting = new WorldLighting()
lighting.useBlock(renderer)
window.v2lighting = lighting
// Sun, hemisphere and fog creep every frame and three re-sends them per program (uniform-latch.js): hold them still until the drift is visible.
const latch = new UniformLatch(renderer)
latch.number(scene.fog, 'density'); latch.color(scene.fog.color)
latch.number(sun, 'intensity'); latch.color(sun.color); latch.vector(sun.position)
latch.number(hemi, 'intensity'); latch.color(hemi.color); latch.color(hemi.groundColor)
const sky = new Sky(scene)
const precip = new Precip(scene)
window.v2precip = precip
// The cloud layer's texture and the summit wreaths' card atlas (§10). Failing
// loudly rather than drawing a clear sky forever: a missing PNG is a build
// problem, not a weather.
let wreaths = null
const loader = new THREE.TextureLoader()
Promise.all([
  loader.loadAsync('world/clouds.png'),
  loader.loadAsync('world/cloud-cards.png'),
  fetch('world/summits.json').then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() }),
]).then(
  ([tex, cards, summits]) => {
    sky.setClouds(tex)
    sky.clouds = questToggles.clouds
    wreaths = new Wreaths(scene, summits, cards, { patch: (m) => lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-wreaths' }), seed: SEED })
    wreaths.visible = questToggles.wreaths
    window.v2wreaths = wreaths
  },
  (err) => { throw new Error(`world/clouds.png, world/cloud-cards.png or world/summits.json did not load: ${err?.message ?? err}`) }
)
const probe = new SkyProbe()
const worldProbe = new WorldProbe()
// Its material reads the two probes' live cubes and is worn only while `bakedWater` is off (the `water trace`), the one time the probes capture. The world's water wears `mirrorWater`, which reflects the baked skyline (design/11-water.md) and shares these uniforms.
const water = new Water(scene, { sky, lighting, probe, world: worldProbe })
const skyline = new Skyline()
let skylineLoad = null // its one load's promise, shared by every room with water the bake holds
const mirrorWater = new MirrorWater({ water, skyline })
// Both under the sky's clouds, by reference: the cloud that hides the sun hides the stars and the curtain behind it.
const stars = new Stars(scene, { seed: SEED, pixelRatio: renderer.getPixelRatio(), clouds: sky.uniforms })
const aurora = new SkyAurora(scene, { renderer, seed: SEED, clouds: sky.uniforms })
setupMark('sky')
// The aurora only. The stars are POINTS, and gl_PointSize counts framebuffer
// pixels rather than angle -- so the 1.1-4.5 px speck that is right on a 1500 px
// screen spans 1.5 to 6.3 degrees of a 64 px cube face, against the ~0.05 degrees
// a real star has. All 2400 of them, blown up 30 to 100 times, is what the
// reflection was showing. There is no size that fixes it either: a star under one
// pixel is what stars.js exists to keep, and the probe's bilinear filter would
// smear it to nothing. See the header there.
SkyProbe.include(aurora.mesh)

// ...and the world probe's exclusion list, which is the mirror image of that
// call: it captures layer 0 wholesale, so what it must NOT see is named here
// rather than what it must. The water, or the reflection contains a 128 px
// reflection. The dome and the two additive meshes, because the water already
// has all three by other routes -- analytically for the sky, from the sky probe
// for the aurora -- and because a dome fills every face with alpha 1, which
// turns "is there land along this ray" into "yes, always". See world-probe.js.
worldProbe.exclude(water.group, sky.mesh, stars.points, aurora.mesh)

// WHERE THE WORLD PROBE CAPTURES FROM: out on the water, not on the bank beside
// her. Anchored at her own x/z, a shoreline capture is taken from among the
// trunks and boulders of the shore, and the lake then reflects the near side of
// a tree standing between the probe and the water -- a trunk drawn across the
// far mountains. So each re-anchor searches a few rings around her for VISIBLE
// water, meaning the drawn polygon covers the point AND the walk surface (the
// field, lifted onto any boulder) sits under the level by a margin, and takes
// the deepest point on the nearest ring that has one. Deepest is the cheap proxy
// for "furthest from every shore". Nothing within reach means the old rule, her
// own x/z under the duck floor, which is what a lake seen from a hilltop wants.
//
// Cost: at most 4 rings x 12 azimuths of levelAt + heightAt, and only on the
// frame a re-anchor fires -- once per 12 m walked, at most once per second.
const PROBE_VANTAGE = {
  near: 2.5,   // innermost ring, metres: "at least a couple of metres out"
  step: 2.5,
  rings: 4,    // outermost is near + (rings - 1) * step = 10 m
  azimuths: 12,
  // How far the ground must sit under the surface for the point to count. The
  // camera goes at level + WORLD_PROBE.height with a 0.3 m near plane, and the
  // drawn mesh sits a few centimetres either side of the field.
  minDepth: 0.3,
}
function probeVantage(head, out) {
  let bestDepth = 0
  for (let ring = 0; ring < PROBE_VANTAGE.rings; ring++) {
    const r = PROBE_VANTAGE.near + ring * PROBE_VANTAGE.step
    for (let i = 0; i < PROBE_VANTAGE.azimuths; i++) {
      const a = (i / PROBE_VANTAGE.azimuths) * Math.PI * 2
      const x = head.x + Math.cos(a) * r
      const z = head.z + Math.sin(a) * r
      const level = waterSurfaces.levelAt(x, z, true)
      if (level === null) continue
      const depth = level - walk.heightAt(x, z)
      if (depth < PROBE_VANTAGE.minDepth || depth <= bestDepth) continue
      bestDepth = depth
      out.set(x, level + WORLD_PROBE.height, z)
    }
    if (bestDepth > 0) return true
  }
  return false
}

// ---------------------------------------------------------------------------
// The menu: a world-space panel (a raycast down the hand, canvas-texture buttons). It is the one control surface the headset has, and Tab
// opens it on a desktop. Four views under one tab bar -- backpack, settings,
// debug, help -- and the view she last chose is kept for the session only: a
// refresh opens on the backpack.
// ---------------------------------------------------------------------------

let questPanelGroup = null
// The pointer: one line and one dot, on ONE hand -- the hand whose button was
// pressed most recently, so the B or Y that opened the menu, then whichever
// trigger is pulled -- and only while the menu is open. She sees her own hands
// either way, never the controller models.
let questPointerHand = null
let questPointer = null
// Her own hand under each grip: the shipped hand mesh (avatar.js), loaded before the panel is built.
const questHands = new Map()
let ownHandBank = null
const QUEST_POINTER_COLOR = 0x19d2ff
// The line's reach when it lands on nothing: the horizon.
const QUEST_POINTER_FAR = 1000
// The menu's render order, past the error plane's 999; its pointer draws over the menu in turn.
const QUEST_PANEL_ORDER = 1000
const QUEST_POINTER_ORDER = 1010
const Z_AXIS = new THREE.Vector3(0, 0, 1)

const QUEST_VIEWS = ['backpack', 'settings', 'debug', 'help']
let questView = 'backpack'
// The tab bar, the two button grids (buildQuestGrid) and the view groups, shown
// one at a time by setQuestView. The meshes the lasers may land on are listed
// there too, because Raycaster ignores `visible`.
let questTabs = null
let questSettingsGrid = null
let questDebugGrid = null
let questViewGroups = null
let questHitMeshes = []
let paintBackpack = null
// The backpack view's photographs, one quad a slot; a press on one is the thing back in her hand.
let questBackpackSlots = null

// --- backpack ----------------------------------------------------------------

// The cells (backpack.js), each null or what her hand put there, packed (hands.pack):
// the record without its geometry and material, which its source dresses it in
// again on the way out. Saved with her position; see saveGame.
const backpack = new Array(PACK_SLOTS).fill(null)
// The inns' storage chest, one store for every inn (ui/chest-panel.js): CHEST_SLOTS packed slots or null, a small kind's as one stack with its count.
const chest = new Array(CHEST_SLOTS).fill(null)
// The photograph of a thing in a cell, in pixels a side, in one render target of PACK.cols columns.
const BACKPACK_PHOTO_PX = 192

// --- settings ----------------------------------------------------------------

// The saved game, one slot: where she stands, which way she faces, what she
// carries and the hour of day. Written when she wakes from sleep (stepVitals)
// and by the menu's Save, in this browser's localStorage and nowhere else --
// nothing goes to a server -- and a refresh boots straight into it (see the
// spawn in bootWorld).
const SAVE_KEY = 'v2.save.2'
const hasSave = () => localStorage.getItem(SAVE_KEY) !== null
/** The saved game as this build saves it (saves.js), or null. A save of the old world, or from in a house of the towns' old layout, wakes at the island's start. */
async function readSave() {
  const raw = localStorage.getItem(SAVE_KEY)
  if (raw === null) return null
  const doc = JSON.parse(raw)
  return migrateSave(doc, placed(doc) ? null : (await fetchIsland()).plan.spawn)
}
// Which villagers trust which player, she among them as `trust.player` (trust.js).
const trust = new Trust()
// Every chalk stroke on every cave's walls she knows of, hers by trust.player (caves/chalk.js).
const chalk = new Chalk(() => trust.player)
// What the room has taken from which place (loot.js); a new game keeps it, as the world does.
const loot = new Loot()
// The trees felled and raised, what hangs on them, the sleighs, hives, wreaths and kettles (lasting.js, design/50-christmas.md); a new game keeps them, as the world does. `netplay` is read only once it stands.
const lasting = new Lasting(() => Date.now() + netplay.offsetMs)
const coats = new Coats(lasting)
// What the talk has given her (conversations.js): what people think of her and what she knows, the topics leafkin have told her, and the quests she has taken, saved; how each leafkin stands with her, for the session.
const talkMem = newMemory()
const talkKnown = new Set()
const talkRapport = new Rapport()
const dragonSights = new Sightings()
// The glade she wronged (trust.js 'hob-fed'), for the talk: whether it is furious and which villager saw.
const HOB_WITNESS_M = 20
const talkWrongs ={ wronged: () => villagers !== null && trust.wronged(villageSeed()), witness: () => (villagers === null ? null : trust.witness(villageSeed())) }
const talkLog = new QuestLog()
// The labyrinths whose middle she has stood in, by `rx,rz`, saved: their drums are still for good.
const drumsStilled = new Set()
const boneFriends = new Map()
// The town doors that have answered her knock, by night (treats.js), for the session; her knock waiting on one, or null.
const doorsAnswered = new Set()
let knocking = null
const drumsHere = { s: null, near: 0, middle: false }
// The labyrinth she is in against its clock (timeLimit), `left` of `limit` seconds till she is faded back to its gate; `done` once she stands by its altar or its drums are stilled (drumsStilled, saved), which stops it. Unsaved: a load inside starts it afresh.
let mazeClock = null
const MAZE_PRIZE_M = 1.5

function mazeTick(dt, o) {
  const s = palisades !== null && cave === null && indoors === null ? labyrinthAt(o.x, o.z) : null
  if (s === null) { mazeClock = null; return }
  if (mazeClock === null || mazeClock.s.rx !== s.rx || mazeClock.s.rz !== s.rz) { const limit = timeLimit(s); mazeClock = { s, limit, left: limit, done: false } }
  if (drumsStilled.has(`${s.rx},${s.rz}`)) mazeClock.done = true
  if (mazeClock.done || doorBusy) return
  const m = palisades.labyrinths.mazeOf(s)
  if (Math.hypot(o.x - m.altar.x, o.z - m.altar.z) < MAZE_PRIZE_M && o.y > altarY(m, (x, z) => height.heightAt(x, z)) - 0.5) { mazeClock.done = true; return }
  mazeClock.left -= dt
  if (mazeClock.left <= 0) mazeKick(s).catch(reportRuntimeError)
}

/** Out of time: under the fade, back to just outside `s`'s gate facing in, its clock to start again when she steps through. */
async function mazeKick(s) {
  doorBusy = true
  makeBlackout()
  ready = false
  await fade(1)
  if (wildStriders && wildStriders.riding) wildStriders.letGo()
  const e = entranceOf(s)
  player.teleportTo(e.x, e.z, e.y)
  faceAlong(Math.cos(e.heading), -Math.sin(e.heading))
  mazeClock = null
  console.log(`[v2] labyrinth ${s.rx},${s.rz}: out of time, back to the gate`)
  ready = true
  await fade(0)
  doorBusy = false
}
const drumsAt = { x: 0, y: 0, z: 0, near: 0 }
// The boat last handed to the ambience.
const boatHeard = { x: 0, y: 0, z: 0, aboard: false }
// Her pets in every room but this one (wildlife.js LOST), by petRoom, saved; and this room's name there.
const petsIn = new Map()
let petRoom = null
// The jack-o'-lanterns left about every room but this one, by petRoom, saved: [netId, slot, pose] as hands.place takes them. Her
// spoils (spoils.js) are kept with them, this room's too until their meshes have landed; `spoilIds` is which they are.
const lanternsIn = new Map()
const spoilIds = new Set()
const talkGaze = new THREE.Vector3()
const talkHead = new THREE.Vector3()

/** The game saved where she stands; `bed`, the house's or castle's bed she just slept in, which a load stands her beside instead. */
function saveGame(bed = null) {
  if (bed !== null && !indoors && !inCastle) throw new Error('v2: a save from a bed outside any house or castle')
  // The rig only ever turns about Y (snap turns, recenter), so its quaternion
  // is a yaw and this is exact; rig.rotation's Euler would fold past 90 deg.
  const q = rig.quaternion
  const back = indoors ? indoors.back : cave ? cave.back : inCastle ? inCastle.back : null
  const feet = [rig.position.x, player.standY, rig.position.z]
  // Where in a house, castle or cave she is: beside `bed`, or `at` her feet (a house's from its room's origin, which a load rebuilds it at; a castle's and a cave's in the world).
  const spot = () => {
    if (bed !== null) return { bed }
    if (!indoors) return { at: feet }
    const o = indoors.view.group.position
    return { at: [feet[0] - o.x, feet[1] - o.y, feet[2] - o.z] }
  }
  const doc = {
    world: SAVE_WORLD, towns: SAVE_TOWNS,
    // Outdoors, her feet; in a house, the landing before its door, which the room is built around; in a cave, the apron before the mouth she came in by; in a castle, the ground outside the door she came in by, where leaving it sets her down. `y` keeps a load under an awning from the roof.
    x: back ? back.x : feet[0], y: back ? back.y : feet[1], z: back ? back.z : feet[2],
    // A load opens the house again (it is rolled, not saved), the castle's interior, or the cave by the door she came in by, and puts her at the spot.
    house: indoors ? { ...(indoors.town ? { town: indoors.town } : { k: indoors.e.k }), ...spot() } : null,
    castle: inCastle ? { site: inCastle.site.id, ...spot() } : null,
    cave: cave ? { sys: cave.sys.id, door: cave.door, ...spot() } : null,
    hp: health.hp,
    rigYaw: 2 * Math.atan2(q.y, q.w),
    camYaw: camera.rotation.y, camPitch: camera.rotation.x,
    backpack: backpack.slice(),
    chest: chest.slice(),
    loot: loot.save(),
    held: {},
    hour: clock.hour,
    room: currentRoom.id,
    // A village is the one behind the mouth she came in by: its seed, and the door out.
    door: cameInBy,
    // Every flare hers or a peer's, in every room, as flares.js toWire has them.
    flares: flares.save(),
    // A save with this has had its flint & steel given; one without is given one on load.
    flint: true,
    // Her player id, and every villager's trust she knows of.
    trust: trust.save(),
    chalk: chalk.save(),
    lasting: lasting.save(),
    // Her size, as the mushrooms left it; their timed effects are not saved.
    size: effects.size,
    talk: saveTalk(talkKnown, talkMem, talkLog),
    drumsStilled: [...drumsStilled],
    boneFriends: [...boneFriends.keys()],
    // Where the ones she hit mope, by place key.
    boneMopes: Object.fromEntries([...boneFriends].filter(([, at]) => at !== null)),
    pets: { ...Object.fromEntries(petsIn), ...(wildlife ? { [petRoom]: wildlife.pets() } : {}) },
    lanterns: { ...Object.fromEntries(lanternsIn), ...(hands ? { [petRoom]: roomLanterns() } : {}) },
  }
  for (const key of HAND_KEYS) {
    const rec = hands.holding(key)
    if (rec !== null) doc.held[key] = hands.pack(rec)
  }
  localStorage.setItem(SAVE_KEY, JSON.stringify(doc))
  console.log(`[v2] saved at ${doc.x.toFixed(0)}, ${doc.z.toFixed(0)}, ${clock.clockText}`)
  refreshQuestRow('load')
}

/** The menu's Save; refused mid-fade or dead, when what she is in is half built or about to change. */
function menuSave() {
  if (!ready || reviving || health.dead) { console.warn('[v2] save: not now'); return }
  saveGame()
  vitalsHud.showSaved()
}

// Everything in a save but her position, which boot and the Load button put
// her at differently.
function applySave(doc) {
  rig.rotation.set(0, doc.rigYaw, 0)
  // In XR the headset owns the camera's rotation and overwrites it every frame.
  if (!renderer.xr.isPresenting) camera.rotation.set(doc.camPitch, doc.camYaw, 0)
  if (doc.backpack.length !== PACK_SLOTS) throw new Error(`v2: a save with ${doc.backpack.length} backpack slots`)
  if (!(doc.hp > 0 && doc.hp <= MAX_HP)) throw new Error(`v2: a save with ${doc.hp} HP`)
  health.hp = doc.hp
  backpack.splice(0, PACK_SLOTS, ...doc.backpack)
  if (doc.chest.length !== CHEST_SLOTS) throw new Error(`v2: a save with ${doc.chest.length} chest slots`)
  chest.splice(0, CHEST_SLOTS, ...doc.chest)
  loot.load(doc.loot)
  // A save from before the hands were written has no `held`.
  restoreHeld(doc.held ?? {})
  // A save from before the hour was written has no `hour`.
  if (doc.hour !== undefined) restoreHour(doc.hour)
  // A save from before the flare gun has no `flares`, and no gun: she is given one.
  if (doc.flares === undefined) giveFlareGun()
  else flares.load(doc.flares)
  if (doc.flint === undefined) giveFlint()
  // A save from before trust has none: she stays the player she booted as.
  // A save from before wrongs has none.
  if (doc.trust !== undefined) trust.load({ wrongs: [], ...doc.trust })
  // After trust, whose player the strokes are hers by. A save from before chalk has none.
  if (doc.chalk !== undefined) chalk.load(doc.chalk)
  lasting.merge(doc.lasting)
  lasting.resend()
  coats.begin()
  // A save from before eating has no `size`: she is her own.
  effects.setSize(doc.size ?? 1)
  // A save from before talk has met nobody.
  loadTalk(doc.talk ?? null, talkKnown, talkMem, talkLog)
  drumsStilled.clear()
  if (doc.drumsStilled !== undefined) for (const k of doc.drumsStilled) drumsStilled.add(k)
  boneFriends.clear()
  if (doc.boneFriends !== undefined) for (const k of doc.boneFriends) boneFriends.set(k, doc.boneMopes?.[k] ?? null)
  // A save from before pets were kept has none.
  restorePets(doc.pets ?? {})
  restoreLanterns(doc.lanterns)
}

/** This room's loose jack-o'-lanterns and spoils, as the save keeps them. */
function roomLanterns() {
  const lying = hands.loose.filter((i) => i.rec.kind === LANTERN || spoilIds.has(i.netId)).map((i) => [i.netId, hands.pack(i.rec), [i.x, i.y, i.z, i.q.x, i.q.y, i.q.z, i.q.w]])
  return [...lying, ...(lanternsIn.get(petRoom) ?? [])]
}

/** The lanterns a save left about, by petRoom: this room's set down where they were, the rest kept for their rooms. */
function restoreLanterns(lanterns) {
  lanternsIn.clear()
  for (const [k, list] of Object.entries(lanterns)) {
    lanternsIn.set(k, list.slice())
    for (const [id, slot] of list) if (slot.kind !== LANTERN) spoilIds.add(id)
  }
  if (hands) placeLanterns()
}

/** This room's saved lanterns back on the ground; its spoils wait for landSpoils. */
function placeLanterns() {
  const wait = []
  for (const e of lanternsIn.get(petRoom) ?? []) if (e[1].kind === LANTERN) hands.place(...e); else wait.push(e)
  if (wait.length > 0) lanternsIn.set(petRoom, wait)
  else lanternsIn.delete(petRoom)
}

/** Each frame: this room's spoils down where they lie, once their meshes have landed. */
function landSpoils() {
  const list = lanternsIn.get(petRoom)
  if (list === undefined) return
  const wait = list.filter((e) => {
    if (!hands.byKind.has(e[1].kind) || hands.dressed(e[1]) === null) return true
    hands.place(...e)
    return false
  })
  if (wait.length > 0) lanternsIn.set(petRoom, wait)
  else lanternsIn.delete(petRoom)
}

/** Every spoil still lying, in any room, as [petRoom, entry]. */
function spoilsLying() {
  const rooms = { ...Object.fromEntries(lanternsIn), ...(hands ? { [petRoom]: roomLanterns() } : {}) }
  return Object.entries(rooms).flatMap(([k, list]) => list.filter(([id]) => spoilIds.has(id)).map((e) => [k, e]))
}

/** Slots `slots` laid round (x, y, z), out of doors in this room, as [petRoom, entry]: on the ground, or on the water over it. */
function spoilsAt(slots, { x, y, z }) {
  const floor = walk.heightAt(x, z, y)
  return slots.map((slot, i) => {
    const a = i * 2.4, r = 0.18 * Math.sqrt(i + 1)
    let px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, h = walk.heightAt(px, pz, y)
    if (Math.abs(h - floor) > 0.5) { px = x; pz = z; h = floor }
    const id = spoilId()
    spoilIds.add(id)
    return [petRoom, [id, slot, [px, Math.max(h, waterSurfaces?.levelAt(px, pz) ?? -Infinity) + slot.size / 2, pz, 0, 0, 0, 1]]]
  })
}

/** `spoils` as spoilsLying has them, kept through a load or a new game, which knows only its own. */
function keepSpoils(spoils) {
  const known = new Set(spoilsLying().map(([, [id]]) => id))
  for (const [k, e] of spoils) if (!known.has(e[0])) lanternsIn.set(k, [...(lanternsIn.get(k) ?? []), e])
}

/** Her pets as a save has them, by petRoom: this room's waiting where they were, the rest kept for their rooms. */
function restorePets(pets) {
  petsIn.clear()
  for (const [k, list] of Object.entries(pets)) if (k !== petRoom) petsIn.set(k, list)
  if (wildlife) wildlife.restorePets(petRoom in pets ? pets[petRoom] : [], clock.seconds)
}

/** A new flare gun into the first free backpack slot, unless she has one in the backpack or a hand already. */
function giveFlareGun() {
  if (backpack.some((s) => s !== null && s.kind === FLAREGUN)) return
  for (const key of HAND_KEYS) {
    const rec = hands.holding(key)
    if (rec !== null && rec.kind === FLAREGUN) return
  }
  if (!stow(backpack, flareGuns.slot())) { console.warn('[v2] no free backpack slot for the flare gun'); return }
  paintBackpack()
}

/** A new flint & steel into the first free backpack slot, unless she has one in the backpack or a hand already. */
function giveFlint() {
  if (backpack.some((s) => s !== null && s.kind === FLINT)) return
  for (const key of HAND_KEYS) {
    const rec = hands.holding(key)
    if (rec !== null && rec.kind === FLINT) return
  }
  if (!stow(backpack, flints.slot())) { console.warn('[v2] no free backpack slot for the flint & steel'); return }
  paintBackpack()
}

// The hour of day a load or a new game asks for, until the room has been asked.
let pendingHour = null
const hourDelta = (hour) => (((hour - clock.hour) % 24) + 24) % 24

// Reached by skipping forward, so elapsed stays monotonic (see WorldClock).
// The room's clock is the relay's, resynced every frame, so the ask goes there
// (askRoomHour) once its clock is known, and the relay grants it only to a
// client alone in the room: with company, the room's hour stands. With no
// relay the skip lands here.
function restoreHour(hour) {
  pendingHour = hour
  if (netplay.time === null) { clock.tick(); clock.skip(hourDelta(hour)) }
}

// Each frame, after the clock has synced, until the relay has been asked.
function askRoomHour() {
  if (pendingHour === null || netplay.time === null) return
  if (!netplay.sendClock(netplay.time.skipHours + hourDelta(pendingHour))) return
  console.log(`[clock] asked room "${room}" for ${pendingHour.toFixed(2)} h (granted only to a room of one)`)
  pendingHour = null
}

/** The menu's Load, under the fade: out of any house, into the save's room and place (revive). */
async function loadGame() {
  const doc = await readSave()
  if (doc === null) { console.warn('[v2] load: nothing saved'); return }
  makeBlackout()
  ready = false
  await fade(1)
  await revive(doc)
  // She has moved; the menu follows her rather than closing behind her.
  placeQuestPanel()
  ready = true
  console.log(`[v2] loaded at ${doc.x.toFixed(0)}, ${doc.z.toFixed(0)}`)
  await fade(0)
}

/** The menu's New game, under the fade: out of any house and back to the overworld (revive), since the start is an overworld spot. */
async function menuNewGame() {
  makeBlackout()
  ready = false
  await fade(1)
  await revive(null)
  ready = true
  await fade(0)
}

// The start as a first boot has it: at the island's start at CLOCK.startHour,
// facing its massif, the sky clear of flares, hands empty and a fresh flare gun
// the only thing in the backpack -- what she held is let go where she stood,
// but a gun in hand is gone with the old one. The saved game is kept until she
// saves over it.
function newGame() {
  restoreHour(CLOCK.startHour)
  for (const key of HAND_KEYS) {
    const rec = hands.holding(key)
    if (rec !== null && (rec.kind === FLAREGUN || rec.kind === FLINT)) hands.put(key)
    else hands.drop(key, handsHead())
  }
  backpack.fill(null)
  chest.fill(null)
  if (chestPanel.open) closeChest()
  flares.clear()
  flights.clear()
  chalk.clear()
  trust.clear()
  loadTalk(null, talkKnown, talkMem, talkLog)
  talkRapport.of.clear()
  drumsStilled.clear()
  boneFriends.clear()
  coats.begin()
  restorePets({})
  restoreLanterns({})
  giveFlareGun()
  giveFlint()
  paintBackpack()
  const { x, z } = overworld.island.plan.spawn
  player.teleportTo(x, z)
  faceStart()
  health.heal()
  effects.reset()
  placeQuestPanel()
  console.log(`[v2] new game at ${x}, ${z}`)
}

/** The way a new game opens: at the island's massif, the moored boat behind her. */
function faceStart() {
  rig.rotation.set(0, overworld.island.plan.spawn.yaw, 0)
  if (!renderer.xr.isPresenting) camera.rotation.set(0, 0, 0)
}

// --- health and sleep (design/33-vitals.md) -----------------------------------

const health = new Health()
const sleep = new Sleep()
// What she has eaten and is under (eating.js), and each hand's time at her mouth.
const effects = new Effects()
const bites = new Bites()
let vitalsHud = null
let warnMark = null
// The bed she was laid in (by a click, or by walking or teleporting onto it), the standing pose to give back, whether to stand her `beside` the bed instead, and `upAt` (ms) once she has woken, when she stands. Null when she is not laid in one.
let laid = null
// Whether her feet were on a bed last frame: stepping onto one lays her in it, standing up by it does not.
let feetWereOnBed = false
// Which of the house's or castle's beds (worldBeds' `i`) she last fell asleep in: the save stands her beside it.
let sleptIn = null
// A key, click or button this frame, taken by sleep rather than by the world.
let vitalsPress = false
let reviving = false
// A room that all sleeps: whether its skip has landed, and the skip the leader has asked the relay for.
let sleptThrough = false
let sleepAsk = null
const vitalsHead = new THREE.Vector3()
const vitalsFwd = new THREE.Vector3()
const deathButtons = document.createElement('div')

/** Whether sleep or death has her, and the world's controls stand down: laid in a bed, or lying there in her own body in the headset once the lids start closing. */
const vitalsHold = () => health.dead || laid !== null || sleep.state === 'closing' || sleep.state === 'asleep'

const roomBeds = (room) => room.spots.filter((b) => b.kind === 'bed')

/** The beds of the house or castle she is in, in world metres, as vitals.js takes them, each with its index `i` among the room's beds and whether it is `free` of a leafkin on it and a peer in it; none outdoors. */
function worldBeds() {
  if (!indoors && !inCastle) return []
  const peers = [...netplay.peers.values()]
  const peerIn = (bed) => peers.some((p) => inBed(bed, { x: p.pose[0], y: p.pose[1], z: p.pose[2] }, p.scale === undefined ? 1 : p.scale))
  if (inCastle) return inCastle.beds.map((b, i) => { const bed = { ...b, i }; bed.free = !peerIn(bed); return bed })
  const o = indoors.view.group.position
  return roomBeds(indoors.room).map((b, i) => {
    const bed = { x: o.x + b.x, z: o.z + b.z, top: o.y + b.top, floor: o.y + b.floor, yaw: b.yaw, len: b.len, wid: b.wid, i }
    bed.free = !indoors.residents.all.some((r) => r.spot === b && r.state === 'act') && !peerIn(bed)
    return bed
  })
}

const layFrom = new THREE.Matrix4()
const layTo = new THREE.Matrix4()
const layTurn = new THREE.Quaternion()
const layAxis = [new THREE.Vector3(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]

/**
 * Lays her in `bed`, her head over the pillow. On a desktop the camera looks up
 * past her feet. In the headset the rig turns about her head so the way she
 * was looking is straight up and the top of her view is toward the pillow; her
 * real head still moves the view from there. `beside`: she gets up beside the
 * bed rather than back where she was.
 */
function lieDown(bed, beside) {
  laid = { bed: bed.i, yaw: bed.yaw, top: bed.top, beside, upAt: null, pos: rig.position.clone(), quat: rig.quaternion.clone(), camY: camera.position.y, camRot: camera.rotation.clone() }
  const k = bed.len / 2 - 0.25
  const px = bed.x + k * Math.sin(bed.yaw), pz = bed.z + k * Math.cos(bed.yaw)
  if (!renderer.xr.isPresenting) {
    rig.position.set(px, bed.top, pz)
    rig.rotation.set(0, 0, 0)
    camera.position.y = 0.2 / herScale()
    camera.rotation.set(Math.PI / 2.2, bed.yaw, 0)
    return
  }
  // Her level gaze, up and right onto up, the pillow and their right: as `makeBasis(right, up, back)` both.
  const [fwd, up, right, pillow, pillowRight, back] = layAxis
  const yaw = player.headYaw()
  fwd.set(Math.sin(yaw), 0, Math.cos(yaw))
  right.crossVectors(fwd, up)
  pillow.set(Math.sin(bed.yaw), 0, Math.cos(bed.yaw))
  pillowRight.crossVectors(up, pillow)
  layFrom.makeBasis(right, up, back.copy(fwd).negate())
  layTo.makeBasis(pillowRight, pillow, back.copy(up).negate())
  layTurn.setFromRotationMatrix(layTo.multiply(layFrom.transpose()))
  const head = player.headPosition()
  rig.position.sub(head).applyQuaternion(layTurn).add(head.set(px, bed.top + 0.2, pz))
  rig.quaternion.premultiply(layTurn)
}

/** Her head and rig given back the standing pose lieDown took from them, and out of the bed. */
function unlay() {
  rig.quaternion.copy(laid.quat)
  camera.position.y = laid.camY
  camera.rotation.copy(laid.camRot)
  laid = null
}

/** Her on her feet beside bed `i` of the house or castle she is in, facing away from it as if just up. */
function standBesideBed(i) {
  const list = indoors ? roomBeds(indoors.room) : inCastle.beds
  if (!list[i]) throw new Error(`v2: no bed ${i} here to stand beside`)
  // besideBed stands her on the side away from `o`: a house's middle, or a castle's.
  const o = indoors ? indoors.view.group.position : { x: inCastle.site.x, y: 0, z: inCastle.site.z }
  const bed = indoors ? list[i] : { ...list[i], x: list[i].x - o.x, z: list[i].z - o.z }
  const at = besideBed(bed, walk, o)
  player.teleportTo(o.x + at.x, o.z + at.z, o.y + bed.floor)
  faceAlong(-at.fx, -at.fz)
}

/** Out of the bed she was laid in, onto her feet; saved if she slept. */
function getUp() {
  const { bed: i, beside, pos, upAt } = laid
  unlay()
  if (beside) standBesideBed(i)
  else rig.position.copy(pos)
  const slept = upAt !== null
  feetWereOnBed = true
  if (slept) { saveGame(sleptIn); vitalsHud.showSaved() }
}

/** `n` hp off her for `why`; `from`, a creature's { x, z } when one dealt it, is what her shield can turn. */
function harm(n, why, from = null) {
  if (n <= 0 || health.dead) return
  n *= effects.guard
  if (from !== null) {
    const k = shieldFor(from)
    n *= k
    if (k < 1 && ambience) sound.play(`clang${1 + Math.floor(Math.random() * 3)}`, { bus: 'near', rate: THREE.MathUtils.randFloat(0.95, 1.05), gain: 0.9 })
  }
  const died = health.harm(n)
  console.log(`[vitals] ${why}: -${n} HP, ${health.hp} left`)
  vitalsHud.flash()
  if (ambience) sound.play('thud', { bus: 'near', rate: THREE.MathUtils.randFloat(0.9, 1.1), gain: 0.9 })
  if (!died) return
  freeMouse()
  vitalsHud.showDeath(hasSave())
}

/** Eaten whole (a fish four times her height): one gulp, and the view is black at once, no porcini to soften it. */
function swallowed(why) {
  if (health.dead) return
  health.harm(health.hp)
  console.log(`[vitals] swallowed by ${why}`)
  if (ambience) sound.play('eat', { bus: 'near', gain: 1 })
  freeMouse()
  vitalsHud.showDeath(hasSave(), true)
}

/** Back from death under the black: into the saved game's room, place and health, or a new game's. */
async function revive(doc) {
  reviving = true
  if (laid !== null) unlay()
  // What she gathered since the save is left where she was, or outside the door she went in by; a new game begun alive leaves nothing.
  const at = { ...((indoors ?? cave ?? inCastle)?.back ?? { x: rig.position.x, y: player.standY, z: rig.position.z }) }
  const lying = spoilsLying()
  let lost = []
  if (doc !== null || health.dead) {
    const held = HAND_KEYS.map((key) => hands.holding(key)).map((rec) => (rec === null ? null : hands.pack(rec)))
    lost = gained([...backpack, ...chest, ...held], doc, new Set(lying.map(([, [id]]) => id)))
    HAND_KEYS.forEach((key, i) => { if (doc === null && lost.some((s) => held[i] !== null && s.kind === held[i].kind)) hands.put(key) })
  }
  closeHouse()
  closeCastle()
  closeCave()
  lying.push(...spoilsAt(lost, at))
  if (wildStriders) wildStriders.letGo()
  const room = doc === null ? ROOMS.overworld : ROOMS[doc.room]
  if (!room) throw new Error(`v2: the save is in a room this build has no file for: ${doc.room}`)
  if (room.village && doc.door?.key === undefined) throw new Error('v2: the save is in a village with no door')
  const door = room.village ? doc.door : null
  if (room !== currentRoom || (room.village && door.key !== cameInBy.key)) {
    ready = false
    disposeRoom()
    cameInBy = door
    await buildRoom(room, doc)
    ready = true
  } else if (doc !== null) player.teleportTo(doc.x, doc.z, doc.y)
  if (doc === null) newGame()
  else {
    applySave(doc)
    await intoSaved(doc)
  }
  keepSpoils(lying)
  effects.clear()
  bites.clear()
  reviving = false
}

/** The death card's choice, from a page button or the headset's pointer. */
function reviveFrom(load) {
  if (!vitalsHud.deathShown || reviving) return
  const saved = load ? readSave() : Promise.resolve(null)
  saved.then(revive).catch(reportRuntimeError)
}

// --- eating (design/33-vitals.md §Eating) -------------------------------------

// Her mouth, in the camera's frame: a little under and ahead of the eyes.
const MOUTH = new THREE.Vector3(0, -0.07, -0.06)
const mouthAt = new THREE.Vector3()
const ambushAt = new THREE.Vector3()
const biteHand = new THREE.Vector3()
// A hand's meal held to a peer's mouth (feedPeer): its count, and which peer it counts for, so moving to another starts it again.
const feeding = new Bites()
const feedingTo = new Map()
const peerMouth = new THREE.Vector3()
const peerTurn = new THREE.Quaternion()
// The fly agaric's sight: a green flare over each town, mouth and roost within EAT.agaric.m, VISION_UP m above it, the list re-found every VISION_EVERY_S.
const VISION = { ...FLARE, sparks: 24, rate: 0.5, speed: 2.4, gravity: 0.1, gain: 2.4 }
const VISION_COLOR = 0x60ff70
const VISION_UP = 4
const VISION_EVERY_S = 1
// A cave cap's sparks: a flare over each live creature (a spider dim, to be passed over), unmined ore vein and gem vein in her cave, coloured by which; on the overworld over each creature drawn and each site (town, mouth, labyrinth, roost, castle) within siteM, VISION_UP over it. The list re-found every everyS.
const CAP_SPARK = { creature: 0xff4060, spider: 0x4a2470, ore: 0xffa030, gem: 0x40d0ff, site: 0xffd040, siteM: 300, up: 0.6, rest: 0.6, everyS: 0.25 }
// A cave cap's trails: a small flare every stepM along the way from her feet to the way out or to the gem it chose (capGem), as far as reach m, the ways re-found every everyS. On the overworld the exit trail runs straight over the ground to the nearest cave mouth, and the gem trail to the nearest cave mouth or labyrinth gate.
const CAP_TRAIL = { exit: 0xd0ff80, gem: 0x40d0ff, stepM: 2, reach: 30, up: 0.4, rest: 0.25, everyS: 1 }
// A cave cap's clear sight on the overworld: the night's hemisphere light raised to at least `hemi`, and its sky-glow lift `lift` times over, at full strength.
const CLEAR_NIGHT = { hemi: 0.5, lift: 6 }
let capGem = null
let capTrails = { exit: null, gem: null }
let capTrailsIn = 0
// A cave cap's burst: a flash and a bang where she stood, and a light there fading over s, heard to heardM; shared through the relay.
const BURST = { color: 0xfff2c0, strength: 4, reach: 16, s: 1.5, heardM: 120 }
const bursts = []
// Her hands' tint, a multiplier on their skin, while she is a dreaper.
const DREAPER_HANDS = COAT_BASE.map((c) => c * 2)
let visions = null
let visionsIn = 0
// The fly agaric's buzz: a GainNode on a looping buzzBuffer, silent until she eats one (startBuzz).
let buzz = null
const BUZZ_GAIN = 0.12

function startBuzz(sound) {
  const src = sound.ctx.createBufferSource()
  src.buffer = buzzBuffer(sound.ctx)
  src.loop = true
  const gain = sound.ctx.createGain()
  gain.gain.value = 0
  src.connect(gain).connect(sound.near)
  src.start()
  return gain
}

/** Every frame, before the desk hand is placed: a hand of food at her mouth for EAT.holdS is eaten, one at a peer's is theirs (feedPeer), and what she is under carried to the world. */
function stepEating(dt) {
  effects.update(dt)
  const mend = effects.mended()
  if (mend > 0) health.heal(mend)
  const poison = Math.min(effects.poisoned(), health.hp - 1)
  if (poison > 0) health.harm(poison)
  player.pace = effects.pace
  stepForm()
  const xr = renderer.xr.isPresenting
  const awake = !health.dead && laid === null && sleep.state === 'awake'
  camera.localToWorld(mouthAt.copy(MOUTH))
  for (const key of HAND_KEYS) {
    const food = awake && edible(hands.holding(key))
    const atMouth = key === 'desk'
      ? food && !xr && deskPress !== null && deskPress.food
      : food && xr && hands.pointOf(key, biteHand).distanceTo(mouthAt) < EAT.mouth * herScale()
    if (bites.step(key, atMouth, dt)) eatMeal(hands.eat(key))
    feedPeer(key, food && xr && !atMouth && key !== 'desk', dt)
  }
  if (wildlife) { wildlife.madden(effects.maddened, effects.dread); wildlife.sized(effects.size) }
  if (crabs) crabs.sized(effects.size)
  if (spiders) spiders.sized(effects.size)
  if (fish) fish.sized(effects.size)
  if (leafkin) leafkin.sized(effects.size)
  if (villagers) { villagers.sized(effects.size); villagers.formed(effects.dreaper, cave === null ? ambush.feet([]) : []) }
  if (wildStriders) wildStriders.madden(effects.maddened, effects.dread)
  if (townsfolk) townsfolk.madden(effects.maddened, effects.dread)
  if (buzz) buzz.gain.setTargetAtTime(BUZZ_GAIN * effects.seeing, sound.ctx.currentTime, 0.1)
  stepVisions(dt)
}

// What each cave cap effect did, for the log; those in CAP_UNDER do nothing outside a cave.
const CAP_SAYS = {
  poison: `poisoned her, ${EAT.cavecap.poison.hp} HP a second for ${EAT.cavecap.poison.s} s and never her last`,
  douse: 'put her torches out',
  ambush: `called ${DREAPER.ambush.n} dreapers to her`,
  slow: 'slowed her',
  blind: 'blinded her',
  mend: `mends her ${EAT.cavecap.mend.hp} HP a second for ${EAT.cavecap.mend.s} s`,
  clear: 'cleared her sight',
  sparks: 'showed her the creatures, ores, gems and places about her',
  exit: 'lit her way out',
  gem: 'lit her way to a gem',
  ripple: 'set the cave swaying',
  shrink: 'shrank her',
  grow: 'grew her',
  burst: 'burst in light about her',
  mouth: 'sent her back to where she came in',
  dreaper: 'made her a dreaper',
}
const CAP_UNDER = new Set(['ripple', 'mouth'])
// A cave cap's effects that reach out over the world, moot in a house: the ambush, the trails and the sparks (stepVisions).
const CAP_OUT = new Set(['ambush', 'sparks', 'exit', 'gem'])

/** A meal in hand `key` held to an awake peer's mouth (EAT.mouth times their size) for EAT.holdS goes to them to eat (drainFeeds there), and from her hand; with no relay to tell, she keeps it. */
function feedPeer(key, can, dt) {
  let to = null
  if (can) {
    hands.pointOf(key, biteHand)
    for (const peer of netplay.peers.values()) {
      if (!(peer.alpha > 0) || peer.asleep) continue
      const p = peer.pose, k = peer.scale ?? 1
      peerMouth.copy(MOUTH).multiplyScalar(k).applyQuaternion(peerTurn.set(p[3], p[4], p[5], p[6]))
      peerMouth.x += p[0]; peerMouth.y += p[1]; peerMouth.z += p[2]
      if (biteHand.distanceTo(peerMouth) < EAT.mouth * k) { to = peer.id; break }
    }
  }
  if (feedingTo.get(key) !== to) { feeding.step(key, false, 0); feedingTo.set(key, to) }
  if (!feeding.step(key, to !== null, dt)) return
  if (!netplay.sendFeed(feedWire(Math.random().toString(36).slice(2, 12), to, hands.holding(key)))) return
  const rec = hands.eat(key)
  if (ambience) sound.play('eat', { bus: 'near', gain: 0.5 })
  console.log(`[vitals] fed a ${rec.kind === 'mushroom' ? rec.name : rec.kind} to ${to}`)
}

/** The meals peers held to her mouth since last frame, eaten as from her own hand; a dead one's are lost. */
function drainFeeds() {
  if (!health.dead) for (const feed of netplay.feeds) eatMeal(fedRec(feed))
  netplay.feeds.length = 0
}

/** A meal eaten: from her own hand (stepEating) or a peer's (drainFeeds). */
function eatMeal(rec) {
  const what = rec.kind === 'mushroom' ? rec.name : rec.kind === CAVECAP ? `cave ${rec.name}` : rec.kind
  const { heal, harm: hurt, sound: fx, effects: caps } = effects.eat(rec)
  if (ambience) {
    sound.play('eat', { bus: 'near', gain: 0.9 })
    if (fx !== null) sound.play(fx, { bus: 'near', gain: 0.8 })
  }
  for (const e of caps) {
    let but = cave === null && CAP_UNDER.has(e) ? ', but she is outside' : indoors !== null && CAP_OUT.has(e) ? ', but she is indoors' : ''
    if (e === 'douse') douseHer()
    if (e === 'ambush' && but === '') {
      const { n, pathM } = DREAPER.ambush
      camera.getWorldPosition(ambushAt)
      if (cave !== null) dreapers.summon(ambushAt.x, player.originPosition().y, ambushAt.z, n, pathM)
      else ambush.call(ambushAt.x, ambushAt.z, clock.seconds)
    }
    if (e === 'gem' && cave !== null) {
      const left = caveBuild.veins.filter((v) => GEMS.includes(v.kind) && !caveBuild.room.mined.has(v.id))
      capGem = left.length === 0 ? null : { sys: caveBuild.sys.id, id: left[Math.floor(Math.random() * left.length)].id }
      capTrailsIn = 0
      if (capGem === null) but = ', but no gem is left'
    }
    if (e === 'exit') capTrailsIn = 0
    if (e === 'burst') {
      const feet = player.originPosition()
      const b = [Math.random().toString(36).slice(2, 12), flares.room, feet.x, feet.y + 1, feet.z]
      burst(b[2], b[3], b[4], 0, true)
      netplay.sendBurst(b)
    }
    if (e === 'mouth' && but === '') toWayIn().catch(reportRuntimeError)
    console.log(`[vitals] the ${what} ${CAP_SAYS[e]}${but}`)
  }
  if (heal > 0) { health.heal(heal); console.log(`[vitals] ate a ${what}: +${heal} HP, ${health.hp}`) }
  harm(hurt, `ate a ${what}`)
}

/** A cave cap's douse: every lit thing in her hands put out. */
function douseHer() {
  for (const k of HAND_KEYS) {
    const held = hands.holding(k)
    if (held === null || !held.lit) continue
    held.lit = false
    hands.rehold(k)
    if (ambience) sound.play('extinguish', { bus: 'near', rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.7 })
  }
}

/** A cave cap's burst at (x, y, z), `age` s ago: its light, and the flare gun's bang, as far off as it is; hers (`mine`) flashes over her sight. */
function burst(x, y, z, age, mine) {
  bursts.push({ x, y, z, at: performance.now() / 1000 - age })
  if (mine) shotFlash.fire(BURST.color)
  if (!ambience || age > 0.5) return
  const rate = FLARE_RATE * THREE.MathUtils.randFloat(RATE[0], RATE[1])
  if (mine) { sound.play('flaregun', { bus: 'near', rate, gain: 1 }); return }
  player.headPosition(headTmp)
  const d = Math.hypot(x - headTmp.x, y - headTmp.y, z - headTmp.z)
  if (d < BURST.heardM) sound.play('flaregun', { rate, gain: (1 - d / BURST.heardM) ** 2, at: { x, y, z }, distance: d, cave: cave === null ? 0 : 0.5 })
}

/** The bursts peers set off since last frame, in her room. */
function drainBursts() {
  for (const [, room, x, y, z, ms] of netplay.bursts) if (room === flares.room && ms < BURST.s * 1000) burst(x, y, z, ms / 1000, false)
  netplay.bursts.length = 0
}

/** A cave cap's mouth: through the dark back to the door she came in by, facing in. */
async function toWayIn() {
  if (doorBusy) return
  doorBusy = true
  makeBlackout()
  ready = false
  await fade(1)
  if (cave !== null) {
    const d = caveBuild.plan.doors[cave.door]
    cave.walk.hintY = d.y + CAVE_OY
    player.teleportTo(d.x, d.z, d.y + CAVE_OY)
    faceAlong(d.dx, d.dz)
  }
  ready = true
  await fade(0)
  doorBusy = false
}

/** Every frame: a dreaper wears the dreapers' body to the others and their dark fur on her hands, and her own once she is herself. */
let wasDreaper = false
function stepForm() {
  if (effects.dreaper === wasDreaper) return
  wasDreaper = effects.dreaper
  netplay.avatar = wasDreaper ? 'dreaper' : herAvatar
  ownHandBank.material.color.setRGB(...(wasDreaper ? DREAPER_HANDS : [1, 1, 1]))
}

/** `hex` dimmed by `k`, 0..1. */
const dimHex = (hex, k) => (Math.round(((hex >> 16) & 255) * k) << 16) | (Math.round(((hex >> 8) & 255) * k) << 8) | Math.round((hex & 255) * k)

/** Points every CAP_TRAIL.stepM along the polyline `pts` past its first, coloured `color`. */
function trailMarks(pts, color) {
  const out = []
  if (pts === null) return out
  let due = CAP_TRAIL.stepM
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
    for (; due <= len; due += CAP_TRAIL.stepM) {
      const u = due / len
      out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u + CAP_TRAIL.up, z: a.z + (b.z - a.z) * u, color, rest: CAP_TRAIL.rest })
    }
    due -= len
  }
  return out
}

/** Every frame: the fly agaric's flares over what is near, or a cave cap's trails and sparks (none in a house, CAP_OUT), each fading on its own by its colour under the pool's one gain. */
function stepVisions(dt) {
  const under = cave !== null, out = indoors === null
  const seeing = effects.seeing, sparking = out ? effects.sparking : 0, exit = out ? effects.exitTrail : 0
  const gem = !out ? 0 : !under || (capGem !== null && capGem.sys === caveBuild.sys.id) ? effects.gemTrail : 0
  const cap = Math.max(sparking, exit, gem)
  visions.material.uniforms.uGain.value = VISION.gain * Math.max(seeing, cap)
  visionsIn -= dt
  capTrailsIn -= dt
  if (cap > 0 && capTrailsIn <= 0) {
    capTrailsIn = CAP_TRAIL.everyS
    const feet = player.originPosition()
    capTrails = under ? {
      exit: exit > 0 ? routeFrom(caveBuild.room, feet, 'exit', CAP_TRAIL.reach) : null,
      gem: gem > 0 ? routeFrom(caveBuild.room, feet, capGem.id, CAP_TRAIL.reach) : null,
    } : {
      exit: exit > 0 ? groundTrail(feet, nearestTo(feet, capMouths())) : null,
      gem: gem > 0 ? groundTrail(feet, nearestTo(feet, [...capMouths(), ...capGates(feet)])) : null,
    }
  }
  if (cap > 0 && visionsIn <= 0) {
    visionsIn = CAP_SPARK.everyS
    const feet = player.originPosition()
    const marks = sparking === 0 ? [] : under ? caveSparks() : worldSparks(feet)
    marks.sort((a, b) => Math.hypot(a.x - feet.x, a.y - feet.y, a.z - feet.z) - Math.hypot(b.x - feet.x, b.y - feet.y, b.z - feet.z))
    const shown = [
      ...(exit > 0 ? trailMarks(capTrails.exit, dimHex(CAP_TRAIL.exit, exit / cap)) : []),
      ...(gem > 0 ? trailMarks(capTrails.gem, dimHex(CAP_TRAIL.gem, gem / cap)) : []),
      ...marks.map((m) => ({ x: m.x, y: m.y + CAP_SPARK.up, z: m.z, color: dimHex(m.color, sparking / cap), rest: CAP_SPARK.rest })),
    ]
    visions.clear()
    for (const [i, m] of shown.slice(0, FLARE_CAP).entries()) {
      visions.add({ id: `spark:${i}`, room: visions.room, ox: m.x, oy: m.y, oz: m.z, tx: m.x, ty: m.y, tz: m.z, color: m.color, seed: (i * 0.618) % 1, rest: m.rest }, 10)
    }
  } else if (seeing > 0 && visionsIn <= 0) {
    visionsIn = VISION_EVERY_S
    const feet = player.originPosition()
    const near = (s) => Math.hypot(s.x - feet.x, s.z - feet.z) < EAT.agaric.m
    const sites = [
      ...(townPlan ? townPlan.towns : []),
      ...(entrances ? entrances.sites() : []),
      ...(caveSites !== null ? caveSites.mouths : []),
      ...(roosts ? roosts.sites() : []),
    ].filter(near)
    visions.clear()
    for (const [i, s] of sites.entries()) {
      const y = s.y + VISION_UP
      visions.add({ id: `vision:${i}`, room: visions.room, ox: s.x, oy: y, oz: s.z, tx: s.x, ty: y, tz: s.z, color: VISION_COLOR, seed: (i * 0.618) % 1 }, 10)
    }
  }
  if (seeing === 0 && cap === 0) visions.clear()
}

/** A cave cap's sparks in her cave: its creatures, its spiders, its unmined veins. */
function caveSparks() {
  const { room } = caveBuild
  return [
    ...[dreapers, lithians, chimeskinks, rumpuses].flatMap((c) => c.alive()).map((c) => ({ ...c, color: CAP_SPARK.creature })),
    ...room.spiders.list().filter((s) => s.state !== 'dead').map((s) => ({ ...s, color: CAP_SPARK.spider })),
    ...caveBuild.veins.filter((v) => !room.mined.has(v.id)).map((v) => ({ x: v.x, y: v.y, z: v.z, color: GEMS.includes(v.kind) ? CAP_SPARK.gem : CAP_SPARK.ore })),
  ]
}

/** A cave cap's sparks on the overworld: every creature drawn, and every site within CAP_SPARK.siteM, its flare VISION_UP higher. */
function worldSparks(feet) {
  const bodies = []
  for (const layer of [wildlife, wildStriders, dragons, snowmen, giants, spiders, crabs, leafkin]) if (layer) layer.bodies(bodies)
  const R = CAP_SPARK.siteM
  const sites = [
    ...(townPlan ? townPlan.towns : []),
    ...(roosts ? roosts.sites() : []),
    ...(entrances ? entrances.sites() : []),
    ...capMouths(),
    ...capGates(feet),
    ...(castles ? castles.sites.map((s) => ({ x: s.x, y: height.heightAt(s.x, s.z), z: s.z })) : []),
  ].filter((s) => Math.hypot(s.x - feet.x, s.z - feet.z) < R)
  return [
    ...bodies.map((b) => ({ x: b.x, y: b.y, z: b.z, color: CAP_SPARK.creature })),
    ...sites.map((s) => ({ x: s.x, y: s.y + VISION_UP - CAP_SPARK.up, z: s.z, color: CAP_SPARK.site })),
  ]
}

/** The world's cave mouths, `{ x, y, z }` each. */
const capMouths = () => (caveSites !== null ? caveSites.mouths : [])

/** The gates of the labyrinths within LABYRINTH.seek of `feet`, `{ x, y, z }` each. */
function capGates(feet) {
  if (palisades === null) return []
  const R = LABYRINTH.seek
  return palisades.labyrinths.sitesIn(feet.x - R, feet.z - R, feet.x + R, feet.z + R).map((s) => entranceOf(s))
}

/** The one of `sites` nearest `p` across the ground, or null for none. */
function nearestTo(p, sites) {
  let best = null
  for (const s of sites) if (best === null || Math.hypot(s.x - p.x, s.z - p.z) < Math.hypot(best.x - p.x, best.z - p.z)) best = s
  return best
}

/** The straight way over the ground from `feet` to `to` (null for none), as far as CAP_TRAIL.reach: a point every stepM on the overworld's height. */
function groundTrail(feet, to) {
  if (to === null) return null
  const d = Math.hypot(to.x - feet.x, to.z - feet.z), len = Math.min(d, CAP_TRAIL.reach)
  if (d < 1e-3) return null
  const pts = []
  for (let m = 0; m <= len; m += CAP_TRAIL.stepM) {
    const x = feet.x + ((to.x - feet.x) * m) / d, z = feet.z + ((to.z - feet.z) * m) / d
    pts.push({ x, y: height.heightAt(x, z), z })
  }
  return pts
}

/** A cave cap's clear sight on the overworld, written over applySky's lighting: a floor on the night's ambient, and its sky glow raised. */
function clearNight(state, k) {
  hemi.intensity = Math.max(state.hemiIntensity, CLEAR_NIGHT.hemi * k)
  lighting.uniforms.uNightLift.value.multiplyScalar(1 + CLEAR_NIGHT.lift * k)
}

/** Every frame: her size (herScale) onto the rig, the walks, the hands and the wire, when it has changed. A cave's walk is fixed at unit scale. */
function stepSize() {
  const k = herScale()
  if (k === player.scale) return
  player.setScale(k)
  for (const w of [walk, indoors?.outside, cave?.outside]) if (w instanceof WalkSurface) w.setScale(k)
  hands.scale = k
  netplay.scale = k
}

/** Every frame from the top of the tick: the veil, the donut, the heartbeat, the death card and the warning mark. */
function stepHud(dt) {
  vitalsHud.place(renderer.xr.isPresenting, camera.fov, camera.aspect)
  warnMark.place(renderer.xr.isPresenting, camera.fov, camera.aspect)
  warnMark.update(dt)
  const card = health.dead && !reviving
  const hit = questPointer === null ? null : questPointer.hit
  const hot = hit === null ? null : hit.object.userData.death
  const beat = vitalsHud.update(dt, { hp: health.hp, max: MAX_HP, hurt: health.hurt, lid: sleep.lid, dead: health.dead, card, buttons: renderer.xr.isPresenting, hot, tint: effects.tint, clock: mazeClock === null || mazeClock.done ? null : Math.max(0, mazeClock.left) / mazeClock.limit })
  if (beat && ambience) sound.play('heartbeat', { bus: 'near', gain: 0.25 + 0.35 * health.hurt })
  const buttons = card && vitalsHud.deathShown && !renderer.xr.isPresenting
  if (buttons !== (deathButtons.style.display === 'flex')) {
    deathButtons.style.display = buttons ? 'flex' : 'none'
    deathButtons.querySelector('.qa-death-load').disabled = !hasSave()
  }
}

/** After the input, before she moves: in a bed or out, asleep or awake, and the room's night skipped when everyone in it sleeps. */
function stepVitals(dt, now) {
  camera.getWorldPosition(vitalsHead)
  camera.getWorldDirection(vitalsFwd)
  if (laid !== null && laid.upAt !== null && (vitalsPress || now >= laid.upAt)) { getUp(); vitalsPress = false }
  if (laid === null && !health.dead && (indoors || inCastle) && sleep.state === 'awake' && !player.flying) {
    const on = worldBeds().find((b) => feetOnBed(b, rig.position, walk.radius + 0.05))
    if (on && on.free && !feetWereOnBed) lieDown(on, true)
    feetWereOnBed = on !== undefined
  }
  // Laid in a bed, she lies there until she wakes; in the headset otherwise, while her own body lies in one.
  const bed = health.dead ? -1 : laid !== null ? (laid.upAt === null ? laid.bed : -1) :
    renderer.xr.isPresenting ? worldBeds().findIndex((b) => (b.free || sleep.state !== 'awake') && liesOn(b, vitalsHead, vitalsFwd, herScale())) : -1
  const lying = bed >= 0
  const event = sleep.update(dt, { lying, press: vitalsPress, head: vitalsHead, fwd: vitalsFwd, scale: herScale() })
  vitalsPress = false
  if (event === 'up' && laid) getUp()
  if (event === 'asleep') { sleptIn = bed; console.log(`[vitals] asleep at ${clock.clockText}`) }
  if (event === 'woke') {
    health.heal()
    if (laid) laid.upAt = now + (SLEEP.openS + SLEEP.upS) * 1000
    else { saveGame(sleptIn); vitalsHud.showSaved() }
  }

  netplay.asleep = sleep.asleep
  const peers = [...netplay.peers.values()]
  if (!sleep.asleep || !peers.every((p) => p.asleep === true)) { sleptThrough = false; sleepAsk = null; return }
  if (sleptThrough) return
  if (netplay.time === null) {
    clock.skip(hoursToBoundary(clock.hour))
    sleptThrough = true
    console.log(`[vitals] slept through to ${clock.clockText}`)
    return
  }
  if (!leadsSleep(netplay.id, peers.map((p) => p.id))) return
  if (sleepAsk === null) sleepAsk = { from: netplay.time.skipHours, to: netplay.time.skipHours + hoursToBoundary(clock.hour), at: -Infinity }
  if (netplay.time.skipHours !== sleepAsk.from) { sleptThrough = true; console.log(`[vitals] the room slept through to ${clock.clockText}`); return }
  if (now - sleepAsk.at > 500 && netplay.sendClock(sleepAsk.to)) sleepAsk.at = now
}

deathButtons.className = 'qa-death'
deathButtons.style.cssText = 'position:absolute;left:50%;top:62%;transform:translateX(-50%);display:none;gap:16px;z-index:1000'
for (const [cls, text, load] of [['qa-death-load', 'Load saved game', true], ['qa-death-new', 'New game', false]]) {
  const b = document.createElement('button')
  b.className = cls
  b.textContent = text
  b.style.cssText = 'padding:12px 22px;border-radius:8px;border:1px solid #fff8;background:#0008;color:#fff;cursor:pointer'
  b.addEventListener('click', () => reviveFrom(load))
  deathButtons.appendChild(b)
}
document.body.appendChild(deathButtons)
// From the console: `v2vitals.harm(60)`, `v2vitals.lie()` into the house's bed, `v2vitals.load()` as the menu's Load, `v2vitals.beds()` the house's.
window.v2vitals = { health, sleep, harm: (n) => harm(n, 'the console'), lie: () => lieDown(worldBeds()[0], true), wake: () => { vitalsPress = true }, load: () => loadGame(), beds: worldBeds }

// A row is `{ key, text }` and one of three shapes: a toggle on questToggles
// (with optional `on`/`off` state names), an action, or an action with a
// `value` readout. Shared by the settings and debug grids; a key is unique
// across both, since applyQuestToggle and refreshQuestRow find rows by it.
const QUEST_SETTING_ROWS = [
  { key: 'save', text: 'Save', action: () => menuSave() },
  { key: 'load', text: 'Load', action: () => loadGame().catch(reportRuntimeError), value: () => (hasSave() ? 'saved game' : 'nothing saved') },
  { key: 'new', text: 'New game', action: () => menuNewGame().catch(reportRuntimeError) },
  // Teleport is the headset's default (§12: comfort over capability); walk is
  // the continuous locomotion, for measuring what the world does to the frame
  // while she moves through it. Only readInput's XR branch reads this -- a
  // desktop walks on WASD and lobs the arc off the T key.
  { key: 'teleport', text: 'Move', on: 'Teleport', off: 'Walk' },
  { key: 'sound', text: 'Sound', on: 'On', off: 'Off' },
  { key: 'music', text: 'Music', action: () => cycleMusicVolume(), value: () => MUSIC_VOLUMES[musicVolume].name },
  // Standing: every wearer's eye at one height, so a seated one is not penalised (eye-level.js).
  { key: 'standHeight', text: 'Height', on: 'Standard', off: 'Real' },
  // What the others see her as (wear).
  { key: 'body', text: 'Body', action: () => toggleBody(), value: () => MESH_NAMES[wearOf(herAvatar).mesh] },
  { key: 'trade', text: 'Trade', action: () => cycleTrade(), value: () => herAvatar },
]

// --- debug ---------------------------------------------------------------------

// Column order matters: the grid fills column-major over QUEST_PANEL_COLS
// columns, so these read as world layers, then systems, then one-shot actions,
// each group filling down a column.
//
// THERE IS NO `recall panel here` ROW, deliberately. It was here and it was
// useless: the only way to press it is to already be standing in front of the
// panel, which is the one situation in which nothing needs recalling. Recall is
// a CONTROLLER binding (B / Y) for exactly that reason -- the button you can
// reach when the panel is behind you.
const QUEST_TOGGLE_ROWS = [
  { key: 'terrain', text: 'terrain & LOD' },
  // The drawn triangulation, green at 8 m cells and coarser, blue finer. Independent of the row above: the mesh keeps streaming while either is on. See terrain/wire.js.
  { key: 'terrainWire', text: 'terrain wireframe' },
  // The road network as blue lines drawn over everything, readable from a flight; see buildRoadLines.
  { key: 'roadLines', text: 'road network lines' },
  // What stops her feet and the teleport round her, as outlines read off the walk: see render/obstacle-wire.js.
  { key: 'obstacleWire', text: 'obstacle wireframes' },
  { key: 'trees', text: 'trees' },
  { key: 'boulders', text: 'boulders & rubble' },
  { key: 'grass', text: 'grass' },
  { key: 'ferns', text: 'bushes' },
  // ONE ROW FOR THREE LAYERS, because they are one thing to the wearer: the
  // small stuff lying on the forest floor. They also share a cost profile --
  // all three are ground scatters that only exist inside ~100 m -- so a
  // measurement that separated them would be three readings of the same number.
  { key: 'litter', text: 'litter, fungi & deadfall' },
  // The built places and their people, split by what exists where: `huts` is a Leafkin village's huts, lamp posts and stools; `towns` the human towns' buildings (drawn and stepped); `townsfolk` their people and striders (drawn and stepped). Rows with no layer in the current room do nothing.
  { key: 'huts', text: 'village huts & lamps' },
  { key: 'towns', text: 'town buildings' },
  { key: 'townsfolk', text: 'townsfolk & striders' },
  // ONE ROW OVER EVERY SPECIES (the per-species switches are TRACE_ONLY_ROWS,
  // driven by the perf trace), so a stutter can be blamed on the fauna as a
  // whole in one press. Off, no animal is
  // drawn, stepped or followed -- see the tick -- and the same holds for
  // whatever animal is added next, provided it goes through animalOn.
  { key: 'animals', text: 'animals' },
  // Flat-colours every creature but the butterflies by the tier it is drawing
  // -- green, yellow, orange, red, and blue for a card -- so the ladder in
  // critters.js can be confirmed by walking up to a stag and watching where it
  // changes. See THE TINT ROW in critters.js.
  { key: 'critterTint', text: 'critter LOD tint', on: 'by tier, entrances purple', off: 'normal' },
  // Her own body as a peer sees it, stood 2 m ahead and facing her: see placeMirror.
  { key: 'mirror', text: 'body double', on: 'shown', off: 'hidden' },
  { key: 'wind', text: 'wind' },
  { key: 'water', text: 'rivers & lakes' },
  // The caves' and castles' water, and the live-cube water of the `water trace`.
  { key: 'reflections', text: 'cubemap reflections' },
  { key: 'aurora', text: 'aurora' },
  // The sky's cloud layer (§10); off is the A/B against the frame-time readout.
  { key: 'clouds', text: 'sky clouds' },
  { key: 'wreaths', text: 'summit clouds' },
  { key: 'precip', text: 'rain and snow' },
  // Every TriFlames anywhere (lamps, hearths, candles and their halos, town fires, wildfire, torches): the flames' draw only, not the light they bake onto things.
  { key: 'fire', text: 'all flames' },
  // Baked (instanced, vertex-animated) or skinned creature bodies; a press rebuilds the room where she stands. `?puppets=` sets it at load.
  { key: 'puppets', text: 'creature bodies', action: () => swapPuppets(), value: () => `${puppetMode()} >` },
  { key: 'auroraPattern', text: 'aurora pattern >', action: () => cycleAurora() },
  // How often the sky map is rebuilt; the dome blends the three newest. See MAP_INTERVALS in render/aurora.js.
  { key: 'auroraRate', text: 'aurora map >', action: () => cycleAuroraInterval(), value: () => `${aurora.interval}s` },
  { key: 'skip5h', text: '+5h', action: () => skipTime() },
  { key: 'spawnBow', text: 'spawn bow', action: () => spawnBow() },
  // To HIVE_JUMP_M from the nearest hanging beehive, facing it.
  { key: 'hiveJump', text: 'to a beehive', action: () => jumpToHive().catch(reportRuntimeError), value: () => `${hiveJumpLabel} >` },
  // The whole debug grid as a one-press battery, uploaded to the dev server; see perf-trace.js.
  { key: 'perfTrace', text: 'perf trace', action: () => { if (!recordTrace.recording) perfTrace.start() }, value: () => `${perfTrace.label(SUITE)} >` },
  // The near trees as they ship against the old pine (perf-suite.js TREE_SUITE).
  { key: 'treeTrace', text: 'tree trace', action: () => startTreeTrace(), value: () => `${treeTraceStatus ?? perfTrace.label(TREE_SUITE)} >` },
  // The near trees as they ship, then all as the old pine.
  { key: 'treeLook', text: 'near trees', action: () => cycleTreeLook(), value: () => (questToggles.treeNew ? 'new >' : 'old pine >') },
  // The baked water against the live-cube water (perf-suite.js WATER_SUITE); run it on a shore with much water in view.
  { key: 'waterTrace', text: 'water trace', action: () => { if (!recordTrace.recording) perfTrace.start(WATER_SUITE) }, value: () => `${perfTrace.label(WATER_SUITE)} >` },
  // A hundred creatures put in view, as far cards and then as marionettes (perf-suite.js MARIONETTE_SUITE).
  { key: 'marionetteTrace', text: 'marionette trace', action: () => startMarionetteTrace(), value: () => `${marionetteTraceStatus ?? perfTrace.label(MARIONETTE_SUITE)} >` },
  // Uploads the failed-programs list at once (a one-second stand-in for a full battery when only shader compile errors matter).
  { key: 'programCheck', text: 'program check', action: () => sendProgramCheck(), value: () => `${programCheckLabel} >` },
  { key: 'perfRecord', text: 'record trace', action: () => { if (!perfTrace.running) recordTrace.toggle() }, value: () => `${recordTrace.label()} >` },
  // Press to speak, press again to file it in the relay's inbox; see voice-note.js.
  { key: 'voiceNote', text: 'voice note', action: () => voiceNote.toggle(), value: () => `${voiceNote.label()} >` },
  // Holds the weather channel (§10) at one of WEATHER.presets, this client
  // only; peers stay under the room's live sky. See cycleWeather.
  { key: 'weather', text: 'weather >', action: () => cycleWeather(), value: () => weatherLabel() },
  // The headset's ONLY way into flight -- there is no controller binding, see
  // the VR LOCOMOTION banner. Reads the player rather than questToggles
  // because the same state is flipped from the keyboard and cleared on XR
  // entry; setFlying repaints this row for those.
  { key: 'fly', text: 'fly', action: () => setFlying(!player.flying), value: () => (player.flying ? 'on' : 'off') },
]

// Toggles the perf-trace battery drives (perf-suite.js) that have no cell on the panel: one per animal species under the `animals` row, the parts of `townsfolk` and `litter`, the A/B rows (off applies the experiment the key names), and `world` (the scene's render hooks beside `questToggles`).
const TRACE_ONLY_ROWS = ['world', 'terrainStipple', 'terrainFlat', 'terrainSort', 'terrainLast', 'treeClumps', 'treeMeshes', 'treeCutout', 'treeSolid', 'treeLod2', 'treeNew', 'bakedWater', 'farCards', 'testCrowd', 'msaa4', 'msaa0', 'fish', 'frogs', 'crabs', 'butterflies', 'grasshoppers', 'fireflies', 'spiders', 'wildlife', 'snowmen', 'leafkin', 'dragons', 'townsPeople', 'townsStriders', 'townsFires', 'cardsHalf', 'litterHalf', 'litterDiscard', 'grassHalf', 'grassDiscard', 'litterPebbles', 'litterSticks', 'litterMushrooms', 'litterDeadwood', 'litterBones'].map((key) => ({ key, text: key }))

// The ground's renderOrder: after every opaque layer at 0, the boat lids' depth mask (LID_ORDER, boats.js) and the water (WATER_ORDER, water-surfaces.js), and before the sky (950).
const GROUND_ORDER = 800

function questRowByKey(key) {
  const row = QUEST_SETTING_ROWS.find((r) => r.key === key) ?? QUEST_TOGGLE_ROWS.find((r) => r.key === key) ?? TRACE_ONLY_ROWS.find((r) => r.key === key)
  if (!row) throw new Error(`the menu has no row ${key}`)
  return row
}

function questRowLabel(row) {
  // A cycling row has to SHOW where it currently is, or the wearer is counting
  // presses to work out what they are looking at.
  if (row.value) return `${row.text}: ${row.value()}`
  if (row.action) return row.text
  const on = questToggles[row.key]
  // `on`/`off` let a row name its two STATES instead of reporting a boolean.
  // "move: walk" is a control the wearer can read; "teleport: off" makes them
  // work out what the other half of the switch even is.
  return `${row.text}: ${on ? (row.on ?? 'on') : (row.off ?? 'off')}`
}

function applyQuestToggle(key) {
  const row = questRowByKey(key)
  if (row.action) { row.action(); return }
  const enabled = (questToggles[key] = !questToggles[key])
  switch (key) {
    case 'terrain': terrain.batch.visible = enabled; break
    case 'terrainStipple': case 'terrainFlat': applyTerrainShader(); break
    // Off, the chunks draw in slot order, so far ground is shaded under near ground. three keeps its last draw list until a chunk's visibility
    // changes, so without the flag the unsorted step would still draw sorted.
    case 'terrainSort': terrain.batch.sortObjects = enabled; terrain.batch._visibilityChanged = true; break
    // Off, the ground draws where its program sorts, first in the frame, and is shaded under every prop.
    case 'terrainLast': terrain.batch.renderOrder = enabled ? GROUND_ORDER : 0; break
    case 'treeClumps': trees.setClumps(enabled); break
    // Off, the near tiers draw as far cards: the saving is the near tiers' share of the trees.
    case 'treeMeshes': trees.setCardsOnly(!enabled); break
    // Off, the far cards are whole triangles and no tree program has a discard: what the far card's cutout costs.
    case 'treeCutout': trees.setCutout(enabled); break
    // Off, LOD1 and LOD2 draw on the program their dissolves use: the cost the solid program avoids, negated.
    case 'treeSolid': trees.setSolid(enabled); break
    // Off, the far card starts at LOD1's edge.
    case 'treeLod2': trees.setLod2(enabled); break
    // Off, the near trees are all the old pine.
    case 'treeNew': nearPines.wearOld(!enabled); break
    // Off, the marionette trace's crowd is marionettes, or not there at all.
    case 'farCards': marionetteTrial.setCards(enabled); break
    case 'testCrowd': marionetteTrial.setShown(enabled); break
    // Off, the XR target is rebuilt at 4 samples (three's own count) or at none. Read from both rows, since the battery flips one off and the other
    // back on in the same frame, in either order.
    case 'msaa4': case 'msaa0': xrMsaa.ask = !renderer.xr.isPresenting ? null : !questToggles.msaa0 ? 0 : !questToggles.msaa4 ? 4 : XR_SAMPLES; break
    case 'terrainWire': terrainWire.visible = enabled; break
    case 'roadLines': if (roadLines) roadLines.visible = enabled; break
    case 'obstacleWire': (obstacleWire ??= new ObstacleWire(scene)).visible = enabled; break
    case 'trees': applyTreeVisibility(); break
    // Both rows read "the world as it ships" as ON, so the toggle is what gets
    // REMOVED -- the same polarity as `wind`.
    case 'boulders': applyRockVisibility(); break
    case 'grass': grass.batch.visible = enabled; break
    // Three meshes, not one: the fern bed is a ring per LOD, the way the rock
    // beds are a mesh per species. See render/ferns.js on why an InstancedMesh
    // cannot hold the ladder in one object.
    // The carrots ride on this row: bushes, to the wearer, is the greenery underfoot.
    case 'ferns':
      applyFernVisibility()
      break
    // Three layers on one row. Each is a prop arena -- a Group of
    // InstancedMeshes -- so `visible` on the group is the whole layer.
    case 'litter':
      applyLitterVisibility()
      break
    case 'cardsHalf': litterCards.setHalf(!enabled); break
    case 'litterPebbles': case 'litterSticks': case 'litterMushrooms': case 'litterDeadwood': case 'litterBones': applyLitterVisibility(); break
    case 'litterHalf': halveDraw(litter.batch, !enabled); break
    case 'litterDiscard': dropDiscard(litter.material, !enabled); break
    case 'grassHalf': halveDraw(grass.batch, !enabled); break
    case 'grassDiscard': dropDiscard(grass.material, !enabled); break
    case 'huts': case 'towns': case 'townsfolk': case 'townsPeople': case 'townsStriders': case 'townsFires': applyVillageVisibility(); break
    // Back on, every animal layer is put down fresh at her feet: she
    // may have walked away while it was frozen. Expect a hitch on the frame
    // you press it -- that is the boot placement, run again.
    case 'animals':
      if (enabled) placeAnimals(player.rig.position.x, player.rig.position.z)
      applyAnimalVisibility()
      break
    case 'fish': case 'frogs': case 'crabs': case 'butterflies': case 'grasshoppers': case 'fireflies': case 'spiders': case 'wildlife': case 'snowmen': case 'leafkin': case 'dragons': applyAnimalVisibility(); break
    case 'critterTint': setTierTint(enabled); rocks?.setHollowTint(enabled); break
    case 'mirror': if (enabled) placeMirror(); else peerAvatars.mirror(null); break
    // RECOMPILES the three prop materials rather than zeroing uWindStrength, so
    // "off" is the wind's whole per-vertex cost gone and the A/B against "on" is
    // its price in milliseconds. Strength 0 would stop the motion and leave every
    // instruction running, which measures nothing. Expect a one-off hitch on the
    // frame you press it -- that is the shader compile, not the result.
    case 'wind': setWindEnabled(enabled); break
    case 'teleport': // pure state; readInput branches on it. Drop any half-made aim.
      questTeleportArmed = false
      hideTeleport()
      break
    case 'water':
      water.group.visible = enabled
      rowboats.batch.visible = enabled
      rowboats.batch.setShown(enabled)
      break
    // Off, the water is the live-cube material and tick() runs its two probes.
    case 'bakedWater': waterSurfaces.wear(worldWater()); break
    // Two halves of one thing, and they have to move together: the row gates
    // the two cube CAPTURES in tick(), and it compiles the live-cube water's
    // fetches of them in or out. Off, the lake reflects the sky function alone and nobody
    // renders a cube face for it; on, it costs the six-face sky probe, the
    // world probe's face-per-frame, and three cube fetches per water pixel.
    // Leaving the shader sampling captures that stopped updating is the state
    // this row must never be in -- that is a lake mirroring last minute's
    // world. Expect a one-off compile hitch on the frame you press it.
    case 'reflections': water.setCubeReflections(enabled); break
    case 'aurora': aurora.mesh.visible = enabled; break
    case 'clouds': sky.clouds = enabled; break
    case 'wreaths': if (wreaths) wreaths.visible = enabled; break
    case 'precip': precip.enabled = enabled; break
    case 'fire': TriFlames.shown = Flames.shown = enabled; break
    // The master fader, not the rules: the ambience keeps sensing and firing so
    // it is where it should be the moment the row goes back on.
    case 'sound': if (sound) sound.setMuted(!enabled); break
    case 'standHeight':
      if (!enabled && eyeLevel.lift !== 0 && player) player.liftXR(renderer, 0)
      eyeLevel.reset()
      break
  }
}

// The far cards of trees, ferns, litter, rowboats, striders and entrances are instances of the one shared card mesh, so a row hides its own instances (PropArena.setShown) and never the shared group.
function applyTreeVisibility() {
  trees.batch.visible = questToggles.trees
  trees.batch.setShown(questToggles.trees)
}

function applyFernVisibility() {
  ferns.setShown(questToggles.ferns)
  carrots.setShown(questToggles.ferns)
}

function applyLitterVisibility() {
  const on = questToggles.litter
  const parts = [[litter, 'litterPebbles'], [sticks, 'litterSticks'], [deadwood, 'litterDeadwood'], [bones, 'litterBones']]
  for (const [l, key] of parts) l.batch.visible = on && questToggles[key]
  for (const [l, key] of parts.slice(2)) l.batch.setShown(on && questToggles[key])
  showMushrooms()
}

/** The mushroom bed drawn while its row is on and she is under no roof: its mesh is also the held ones' and a house's pots', which draw there. */
function showMushrooms() {
  mushrooms.batch.setShown(questToggles.litter && questToggles.litterMushrooms && indoors === null && inCastle === null && cave === null)
}

function applyRockVisibility() {
  rocks.batch.visible = questToggles.boulders
  // The village mouths are on their boulders' faces, so they go with the row.
  if (entrances) entrances.batch.visible = entrances.shown = questToggles.boulders
}

/** The `huts`, `towns` and `townsfolk` rows. The village hearth is left to `fire`: its own update decides when its group shows. */
function applyVillageVisibility() {
  if (roomProps) {
    roomProps.mesh.visible = roomProps.glowMesh.visible = lamps.group.visible = stools.mesh.visible = questToggles.huts
  }
  if (towns) towns.setShown(questToggles.towns)
  if (townsfolk) {
    const on = questToggles.townsfolk
    townsfolk.parts.people = on && questToggles.townsPeople
    townsfolk.parts.striders = on && questToggles.townsStriders
    townsfolk.parts.fires = on && questToggles.townsFires
    townsfolk.batch.visible = townsfolk.parts.people
    if (townsfolk.striders) townsfolk.striders.setShown(townsfolk.parts.striders)
    if (!townsfolk.parts.fires) townsfolk.hideFires()
  }
}

// Repaint one row's cell from the live state, in whichever grid holds it.
// Separate from the click handler because a toggle can be flipped by something
// OTHER than its own button, and a row whose label
// disagreed with the world would make the panel worse than no panel.
function refreshQuestRow(key) {
  if (!questDebugGrid) return
  const s = QUEST_SETTING_ROWS.findIndex((r) => r.key === key)
  if (s >= 0) { questSettingsGrid.repaint(s); return }
  const d = QUEST_TOGGLE_ROWS.findIndex((r) => r.key === key)
  if (d >= 0) { questDebugGrid.repaint(d); return }
  if (TRACE_ONLY_ROWS.some((r) => r.key === key)) return
  throw new Error(`the menu has no row ${key}`)
}

function activateQuestButton(key) {
  applyQuestToggle(key)
  refreshQuestRow(key)
}

// --- panel geometry ----------------------------------------------------------
//
// In metres, group-local, in one place because the plates, the tab bar, the
// stats plane and the button grids all have to agree on the width and there is
// no layout engine in a Three.js scene to make them. The group's origin sits up
// among the buttons rather than at the bottom of the plate, so bottoms are
// negative.
// 2.7 m at 2.8 m subtends about 52 degrees, as wide as the outer columns can
// go before a Quest 2's lenses soften them; the debug grid splits that width
// four ways so its rows stay up where a level look reads them.
const PANEL_W = 2.70
const QUEST_PANEL_COLS = 4
const QUEST_PANEL_COL_GAP = 0.06
const QUEST_PANEL_COL_W = (PANEL_W - (QUEST_PANEL_COLS - 1) * QUEST_PANEL_COL_GAP) / QUEST_PANEL_COLS
const QUEST_PANEL_TOP = 1.20
// The tab bar: one cell per view, the four sharing the panel's width.
const QUEST_TAB_Y = 1.08
const QUEST_TAB_H = 0.18
const QUEST_TAB_W = (PANEL_W - (QUEST_VIEWS.length - 1) * QUEST_PANEL_COL_GAP) / QUEST_VIEWS.length
// Where a view's content starts, just under the tabs.
const QUEST_VIEW_TOP = 0.96
// The debug view: the stats plane, then the toggle grid, which grows DOWNWARD
// with QUEST_TOGGLE_ROWS at QUEST_ROW_H a row. The stats canvas is 1536 wide
// for the panel's 2.7 m, 569 px/m, so the largest of QUEST_STATS_SIZES is a
// 6 cm glyph at the panel's 2.8 m -- readable in a headset, which the 16 px
// the old 288-tall canvas squeezed nine rows into was not. 640 tall holds ten
// rows at that size, every row updateQuestStats draws in the headset; on a
// desktop the cursor row wraps and the type steps down one size.
const QUEST_STATS_W = 1536
const QUEST_STATS_H = 640
const QUEST_STATS_M = PANEL_W * QUEST_STATS_H / QUEST_STATS_W
const QUEST_STATS_Y = QUEST_VIEW_TOP - QUEST_STATS_M / 2
const QUEST_ROW_H = 0.20
const QUEST_BTN_H = 0.18
const QUEST_ROW_TOP = QUEST_VIEW_TOP - QUEST_STATS_M - 0.06 - QUEST_BTN_H / 2
const questRowsPerCol = () => Math.ceil(QUEST_TOGGLE_ROWS.length / QUEST_PANEL_COLS)
// The settings view: two columns of wider buttons.
const QUEST_SETTING_COLS = 2
const QUEST_SETTING_W = 1.20
const QUEST_SETTING_GAP = 0.10
const QUEST_SETTING_ROW_H = 0.34
const QUEST_SETTING_BTN_H = 0.26
const QUEST_SETTING_TOP = 0.78
// The backpack view: PACK's cells on one canvas plane from the view's top, with half a gap of margin over them.
const QUEST_SLOT = 0.36
const QUEST_SLOT_GAP = QUEST_SLOT * (CELL_PITCH - 1)
const QUEST_SLOTS_H = PACK.rows * (QUEST_SLOT + QUEST_SLOT_GAP)
const QUEST_SLOTS_TOP = QUEST_VIEW_TOP
// The name over a pointed-at stack.
const QUEST_TAG_W = 0.40
const QUEST_TAG_H = 0.10
// The help view: one canvas plane of text, QUEST_HELP_H tall, from QUEST_VIEW_TOP.
const QUEST_HELP_H = 1.40
// Where a view's plate ends: a grid's last row with 5 cm to spare.
const questGridBottom = (top, rows, rowH, btnH) => top - (rows - 1) * rowH - btnH / 2 - 0.05
const questDebugBottom = () => questGridBottom(QUEST_ROW_TOP, questRowsPerCol(), QUEST_ROW_H, QUEST_BTN_H)
const QUEST_SETTINGS_BOTTOM = questGridBottom(QUEST_SETTING_TOP, Math.ceil(QUEST_SETTING_ROWS.length / QUEST_SETTING_COLS), QUEST_SETTING_ROW_H, QUEST_SETTING_BTN_H)
const QUEST_BACKPACK_BOTTOM = QUEST_SLOTS_TOP - QUEST_SLOTS_H - 0.05
const QUEST_HELP_BOTTOM = QUEST_VIEW_TOP - QUEST_HELP_H - 0.05
// Canvas pixels per metre of panel, so every button's type is the same size
// whatever its shape: 96 px for the 18 cm button the debug rows were tuned on.
const QUEST_PX_PER_M = 96 / 0.18

// THE MENU'S TWO FACES. Everything she reads as a player -- tabs, settings,
// backpack, help -- is set in a serif, letter-spaced a little so it reads as
// set rather than typed; the debug view stays monospace because its rows are
// columns of numbers. SYSTEM FONTS ONLY, nothing fetched: the
// Quest's browser is Chromium on Android, whose one serif is Noto Serif and is
// what the generic `serif` resolves to there. Georgia is the desktop's answer
// to the same stack. Neither is a blackletter; a shipped OFL face is the way
// to that look if it is ever wanted, not a system name that no headset has.
const QUEST_SERIF = (px, weight = 'bold') => ({ px, font: `${weight} ${px}px "Noto Serif", Georgia, "Times New Roman", serif`, tracking: '1px' })
const QUEST_MONO = (px) => ({ px, font: `bold ${px}px monospace`, tracking: '0px' })
function setQuestFont(ctx, face) {
  ctx.font = face.font
  ctx.letterSpacing = face.tracking
}

// A label wider than its cell breaks at a space onto a second line; past two
// lines the rest runs on, since the type is the size it is to be read at 2.8 m.
const QUEST_CELL_PAD = 8
function paintQuestCell(ctx, x, y, w, h, text, face = QUEST_SERIF(28), bg = '#173154', fg = '#ffffff') {
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = fg
  setQuestFont(ctx, face)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  const limit = w - 2 * QUEST_CELL_PAD
  let lines = [text]
  if (ctx.measureText(text).width > limit) {
    const words = text.split(' ')
    let first = ''
    for (let i = 0; i < words.length - 1; i++) {
      const next = first ? `${first} ${words[i]}` : words[i]
      if (ctx.measureText(next).width > limit) break
      first = next
    }
    if (first) lines = [first, text.slice(first.length + 1)]
  }
  const lineH = face.px * 1.15
  const y0 = y + h / 2 - (lines.length - 1) * lineH / 2
  lines.forEach((line, i) => ctx.fillText(line, x + w / 2, y0 + i * lineH))
}

// UPLOAD THE CANVAS NOW, BETWEEN FRAMES, instead of leaving needsUpdate set for
// three to honour at the first draw that samples it. That deferred upload is the
// cause of the left-eye edge flicker on the Quest, and the mechanism is worth
// writing down because nothing about it is visible at the call site:
//
//   - three uploads lazily. `needsUpdate = true` queues nothing; the texImage2D
//     runs inside renderer.render(), from setTexture2D, at the first draw call
//     that binds the map. For the panel that is a draw in the LEFT eye, because
//     three walks cameraXR.cameras in view order and left is first. By the right
//     eye the texture is resident and no upload happens -- which is why the
//     artefact was in one eye and always the same eye.
//   - the Quest's Adreno is a tile-based deferred renderer. Redefining a texture
//     mid-pass makes the driver break the render pass: resolve the tiles, do the
//     upload, restore. What comes back is the resolved single-sample colour, not
//     the MSAA sample coverage that produced it (the context is antialias: true).
//   - so fully covered pixels restore exactly and interiors look perfect, while
//     PARTIALLY COVERED pixels -- the rim of every alpha-tested triangle in the
//     frame, every grass blade and every fern frond -- resolve against samples
//     that no longer exist. Whole-framebuffer, so it hits grass beside and behind
//     the panel too, not just grass silhouetted against it.
//
// initTexture forces the upload here in tick(), before frameBody has started
// the frame's render pass, so there is no pass to break. The cost is the
// same texImage2D either way; only its timing changes.
function uploadQuestTexture(texture) {
  texture.needsUpdate = true
  renderer.initTexture(texture)
}

// A canvas the panel draws on. NO MIP CHAIN: these are re-uploaded on every
// press, and the stats one on a timer, and three's upload path runs
// generateMipmap for the whole chain after every texImage2D. Mipmaps buy
// nothing here: the panel is world-locked at 2.8 m and read near head-on, where
// the canvases are minified about 1.3x, which is what LinearFilter is for.
function questCanvasTexture(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.generateMipmaps = false
  texture.minFilter = THREE.LinearFilter
  return { canvas, ctx: canvas.getContext('2d'), texture }
}

// A canvas plane. forceSinglePass, or three draws every transparent DoubleSide
// material twice -- see buildQuestGrid.
function questCanvasMaterial(texture) {
  return new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, transparent: true, toneMapped: false, forceSinglePass: true })
}

/**
 * A grid of buttons as ONE mesh of loose quads over ONE canvas atlas.
 *
 * A draw-call decision rather than a tidiness one. A quad per button, each with
 * its own CanvasTexture and material, is a draw call per button -- and because
 * those materials are `transparent` AND `DoubleSide`, three splits every one of
 * them into a back pass and a front pass (WebGLRenderer, `material.transparent
 * === true && material.side === DoubleSide && material.forceSinglePass ===
 * false`), so the bill was TWO calls a button and 49 per eye for a menu with
 * nothing behind it. One geometry, one atlas, one material: 1 call. Loose quads
 * and not a PlaneGeometry grid, because the gaps between the buttons are the
 * plate showing through -- a continuous sheet would have to carry them as
 * transparent margin in every cell instead.
 *
 * Filled column-major: cell i is column floor(i / rows), row i % rows. Cells
 * are `colW` x `btnH` metres on a pitch of colW + gap across and rowH down,
 * centred on x = 0 with the first row centred at `top`. `paint(ctx, i, x, y, w,
 * h)` draws cell i into its atlas rect; `repaint(i)` redraws one cell in place
 * and re-uploads the atlas, which a click is human-rate enough to afford;
 * `indexAt(hit)` reads the cell off a raycast hit against the mesh (the quads
 * are two triangles each, in order), or -1 for a hit on anything else.
 */
function buildQuestGrid({ count, cols, colW, gap, rowH, btnH, top, paint }) {
  const rows = Math.ceil(count / cols)
  const cellW = Math.round(colW * QUEST_PX_PER_M)
  const cellH = Math.round(btnH * QUEST_PX_PER_M)
  const atlasW = cols * cellW
  const atlasH = rows * cellH
  const { ctx, texture } = questCanvasTexture(atlasW, atlasH)
  const cellAt = (i) => [Math.floor(i / rows) * cellW, (i % rows) * cellH]

  const positions = new Float32Array(count * 4 * 3)
  const uvs = new Float32Array(count * 4 * 2)
  const indices = new Uint16Array(count * 6)
  for (let i = 0; i < count; i++) {
    const col = Math.floor(i / rows)
    const row = i % rows
    const cx = (col - (cols - 1) / 2) * (colW + gap)
    const cy = top - row * rowH
    const x0 = cx - colW / 2, x1 = cx + colW / 2
    const y0 = cy - btnH / 2, y1 = cy + btnH / 2
    // The atlas cell, in UV. Canvas rows run downward and CanvasTexture flips Y,
    // so the cell's TOP edge is the larger v.
    const u0 = col * cellW / atlasW, u1 = (col + 1) * cellW / atlasW
    const v1 = 1 - row * cellH / atlasH, v0 = 1 - (row + 1) * cellH / atlasH
    positions.set([x0, y0, 0.03, x1, y0, 0.03, x1, y1, 0.03, x0, y1, 0.03], i * 12)
    uvs.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8)
    const v = i * 4
    indices.set([v, v + 1, v + 2, v + 2, v + 3, v], i * 6)
    const [x, y] = cellAt(i)
    paint(ctx, i, x, y, cellW, cellH)
  }
  uploadQuestTexture(texture)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  const mesh = new THREE.Mesh(geometry, questCanvasMaterial(texture))
  return {
    mesh,
    repaint(i) {
      const [x, y] = cellAt(i)
      paint(ctx, i, x, y, cellW, cellH)
      uploadQuestTexture(texture)
    },
    indexAt(hit) {
      if (!hit || hit.object !== mesh || hit.faceIndex === undefined || hit.faceIndex === null) return -1
      return Math.floor(hit.faceIndex / 2)
    },
  }
}

// --- the stats readout of the debug view -------------------------------------
//
// ONE canvas and ONE CanvasTexture for the life of the panel, redrawn in place
// at 4 Hz. The obvious shape -- build a fresh texture per update, the way the
// toggle rows do on click -- would allocate and upload a texture four times
// a second forever, which is a leak of GPU memory on a device that has 6 GB for
// everything. Rows get away with it because a click is a human-rate event.

// Sized in the panel geometry block: QUEST_STATS_W x QUEST_STATS_H. Rows past
// what the canvas holds do not run off it: drawQuestStats shrinks the type to
// fit and wraps what is still too wide.
let questStatsCanvas = null
let questStatsCtx = null
let questStatsTexture = null

const QUEST_STATS_PAD = 16
// The type sizes the stats are allowed to take, largest first. The panel hangs
// at a fixed size in world space, so shrinking the type is the only room there
// is: a row that has grown past the canvas is a row the wearer cannot read at
// all, and a stat nobody can see may as well not be measured.
const QUEST_STATS_SIZES = [36, 32, 28, 24, 20, 16]
const statsLineH = (px) => Math.round(px * 1.64)
const statsTop = (px) => Math.round(px * 0.93)
// Held between frames so a settled panel measures itself once and not eight times.
let questStatsPx = QUEST_STATS_SIZES[0]

// A row's cells laid left to right at `px`, wrapped at the canvas edge onto a
// hanging indent, a cell wider than a whole line broken across two. Returns
// lines of [text, colour, x] instead of drawing them, so a size can be measured
// before it is committed to. Sets ctx.font as a side effect.
function layoutQuestStats(ctx, lines, px) {
  ctx.font = `bold ${px}px monospace`
  const limit = QUEST_STATS_W - QUEST_STATS_PAD
  const indent = QUEST_STATS_PAD + ctx.measureText('  ').width
  const out = []
  for (const parts of lines) {
    let line = []
    let x = QUEST_STATS_PAD
    const wrap = () => { out.push(line); line = []; x = indent }
    for (const [text, color] of parts) {
      let rest = text
      while (rest !== '') {
        let fit = rest
        while (fit !== '' && x + ctx.measureText(fit).width > limit) fit = fit.slice(0, -1)
        if (fit === '') {
          // Not one glyph fits: wrap and try again, unless the line is already
          // empty -- then a single character is wider than the canvas and the
          // caller has handed this a size no layout can serve.
          if (line.length === 0) throw new Error(`drawQuestStats: ${px}px does not fit one glyph in ${QUEST_STATS_W}px`)
          wrap()
          continue
        }
        line.push([fit, color, x])
        x += ctx.measureText(fit).width
        rest = rest.slice(fit.length)
        if (rest !== '') wrap()
      }
    }
    out.push(line)
  }
  return out
}

// How many laid-out lines the canvas holds at `px`, the last one's descenders included.
const statsRoom = (px) => Math.floor((QUEST_STATS_H - statsTop(px) - px * 0.6) / statsLineH(px)) + 1

function drawQuestStats(lines) {
  const ctx = questStatsCtx
  ctx.fillStyle = '#08131f'
  ctx.fillRect(0, 0, QUEST_STATS_W, QUEST_STATS_H)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  let px = questStatsPx
  let rows = layoutQuestStats(ctx, lines, px)
  // Down until it fits, then one step up if that fits too -- so the panel
  // recovers its size when a row goes away, at one extra layout a frame.
  while (rows.length > statsRoom(px) && px > QUEST_STATS_SIZES[QUEST_STATS_SIZES.length - 1]) {
    px = QUEST_STATS_SIZES[QUEST_STATS_SIZES.indexOf(px) + 1]
    rows = layoutQuestStats(ctx, lines, px)
  }
  const up = QUEST_STATS_SIZES[QUEST_STATS_SIZES.indexOf(px) - 1]
  if (up !== undefined) {
    const bigger = layoutQuestStats(ctx, lines, up)
    if (bigger.length <= statsRoom(up)) { px = up; rows = bigger }
  }
  questStatsPx = px
  ctx.font = `bold ${px}px monospace`
  const lineH = statsLineH(px)
  // Even the smallest size can come up short. Rather than run off the bottom,
  // the last line the canvas holds says how many lines are not on it.
  const room = Math.max(1, statsRoom(px))
  const cut = rows.length > room
  const shown = cut ? room - 1 : rows.length
  for (let i = 0; i < shown; i++) {
    const y = statsTop(px) + i * lineH
    for (const [text, color, x] of rows[i]) {
      ctx.fillStyle = color
      ctx.fillText(text, x, y)
    }
  }
  if (cut) {
    ctx.fillStyle = '#ffd27a'
    ctx.fillText(`+${rows.length - shown} more`, QUEST_STATS_PAD, statsTop(px) + shown * lineH)
  }
  uploadQuestTexture(questStatsTexture)
}

// A view's backdrop: from the panel's top down to `bottom`, behind everything.
function buildQuestPlate(bottom) {
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(PANEL_W + 0.1, QUEST_PANEL_TOP - bottom),
    new THREE.MeshBasicMaterial({ color: 0x091321, transparent: true, opacity: 0.94, side: THREE.DoubleSide, forceSinglePass: true })
  )
  plate.position.set(0, (QUEST_PANEL_TOP + bottom) / 2, -0.01)
  return plate
}

/** A brown tag filling a canvas, `text` across its middle at `size` px. */
function paintQuestTag(ctx, w, h, text, size) {
  ctx.clearRect(0, 0, w, h)
  ctx.beginPath()
  ctx.roundRect(2, 2, w - 4, h - 4, h / 4)
  ctx.fillStyle = '#3d2a17'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#8a6234'
  ctx.stroke()
  setQuestFont(ctx, QUEST_SERIF(size))
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffe9c0'
  ctx.fillText(text, w / 2, h / 2)
}

// The backpack's cells in reading order, each with its backpack index `i` and centre in panel metres.
function backpackCells() {
  const pitch = QUEST_SLOT + QUEST_SLOT_GAP
  return backpack.map((_, i) => ({ i, x: (i % PACK.cols - (PACK.cols - 1) / 2) * pitch, y: QUEST_SLOTS_TOP - (Math.floor(i / PACK.cols) + 0.5) * pitch }))
}

// The slots are rounded squares, so they are drawn on one canvas plane rather
// than built as quads. Over each sits a quad of the thing in it, photographed
// by hands.js into one render target -- the quads are one mesh on that one
// texture, as buildQuestGrid's are on its atlas -- and a press on a cell is
// the thing back in her hand. A stack shows one of its kind over the count.
function buildBackpackView() {
  if (!hands) throw new Error('buildBackpackView: the hands are not built, and the slots are their photographs')
  const group = new THREE.Group()
  group.add(buildQuestPlate(QUEST_BACKPACK_BOTTOM))
  const { canvas, ctx, texture } = questCanvasTexture(Math.round(PANEL_W * QUEST_PX_PER_M), Math.round(QUEST_SLOTS_H * QUEST_PX_PER_M))
  const cells = backpackCells()
  const { cols, rows } = PACK
  const px = QUEST_PX_PER_M
  const PX = BACKPACK_PHOTO_PX
  const photos = new THREE.WebGLRenderTarget(cols * PX, rows * PX, {
    format: THREE.RGBAFormat, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace,
    generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true,
  })
  // Row 0 is the top row, and the target's rows run upward from its bottom.
  const rectOf = (n) => ({ x: (n % cols) * PX, y: (rows - 1 - Math.floor(n / cols)) * PX, w: PX, h: PX })
  const standIns = new Faces()
  const stacked = (slot) => slot !== null && stackOf(slot.kind) > 1
  // The quads: one loose quad a cell, just inside the frame, over the target as an atlas; a stack's over its count, an empty cell's shut.
  const seatOf = (cell, { half, up }) => ({ x: cell.x, y: cell.y + up * QUEST_SLOT, z: 0.03, half: half * QUEST_SLOT })
  const NO_PHOTO = { half: 0, up: 0 }
  const pop = new SlotPop(cells.map((cell) => seatOf(cell, NO_PHOTO)))
  const uv = new THREE.BufferAttribute(new Float32Array(cells.length * 4 * 2), 2)
  // What each tile of the target is a photograph of. A cell shows whichever tile has its thing, so a sort takes no new pictures; a slot whose source has not landed its asset stays unshot until the next paint.
  const shot = new Array(cells.length).fill(null)
  paintBackpack = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const faces = backpack.map((slot) => standIns.of(slot))
    for (const face of new Set(faces)) {
      if (face === null || shot.includes(face)) continue
      const n = shot.findIndex((f) => f === null || !faces.includes(f))
      shot[n] = hands.photograph(renderer, face, photos, rectOf(n)) ? face : null
    }
    cells.forEach((cell, n) => {
      const side = QUEST_SLOT * px
      const x = canvas.width / 2 + cell.x * px - side / 2
      const y = (QUEST_SLOTS_TOP - cell.y) * px - side / 2
      const count = stacked(backpack[n])
      paintCell(ctx, x, y, side, count ? backpack[n].count : null)
      const tile = faces[n] === null ? -1 : shot.indexOf(faces[n])
      pop.seat(n, seatOf(cell, tile < 0 ? NO_PHOTO : cellPhoto(count)))
      if (tile >= 0) {
        const u0 = (tile % cols) / cols, v1 = 1 - Math.floor(tile / cols) / rows
        const u1 = u0 + 1 / cols, v0 = v1 - 1 / rows
        uv.array.set([u0, v0, u1, v0, u1, v1, u0, v1], n * 8)
      }
    })
    uv.needsUpdate = true
    uploadQuestTexture(texture)
  }
  paintBackpack()
  const slots = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, QUEST_SLOTS_H), questCanvasMaterial(texture))
  slots.position.set(0, QUEST_SLOTS_TOP - QUEST_SLOTS_H / 2, 0.02)
  group.add(slots)

  const indices = new Uint16Array(cells.length * 6)
  cells.forEach((_, n) => indices.set([0, 1, 2, 2, 3, 0].map((v) => n * 4 + v), n * 6))
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', pop.position)
  geometry.setAttribute('uv', uv)
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  group.add(new THREE.Mesh(geometry, questCanvasMaterial(photos.texture)))

  // The name of the stack pointed at, over its cell.
  const tag = questCanvasTexture(Math.round(QUEST_TAG_W * px), Math.round(QUEST_TAG_H * px))
  const name = new THREE.Mesh(new THREE.PlaneGeometry(QUEST_TAG_W, QUEST_TAG_H), questCanvasMaterial(tag.texture))
  name.position.z = 0.07
  name.visible = false
  group.add(name)
  let named = null
  const nameCell = (cell) => {
    name.visible = cell !== null && stacked(backpack[cell.i])
    if (!name.visible) return
    name.position.x = cell.x
    name.position.y = cell.y + QUEST_SLOT / 2 + QUEST_TAG_H / 2 + 0.02
    if (named === backpack[cell.i].name) return
    named = backpack[cell.i].name
    const { width, height } = tag.canvas
    paintQuestTag(tag.ctx, width, height, named[0].toUpperCase() + named.slice(1), 34)
    uploadQuestTexture(tag.texture)
  }
  // The pointer lands on the frames' plane, which stays put under a picture that pops out.
  questBackpackSlots = {
    mesh: slots,
    cellAt(hit) {
      if (!hit || hit.object !== slots) return null
      const x = (hit.uv.x - 0.5) * PANEL_W, y = QUEST_SLOTS_TOP - (1 - hit.uv.y) * QUEST_SLOTS_H
      return cells.find((c) => Math.abs(x - c.x) <= QUEST_SLOT / 2 && Math.abs(y - c.y) <= QUEST_SLOT / 2) ?? null
    },
    /** Each frame: `hot`, the cell pointed at or null, popped out and, a stack's, named. */
    step: (dt, hot) => { pop.step(dt, cells.indexOf(hot)); nameCell(hot) },
  }
  return group
}

const pressKey = () => (renderer.xr.isPresenting ? (questPointerHand === leftHand ? 'left' : 'right') : 'desk')

// A press on cell `i`, which holds no stack, by the hand that pressed -- the
// pointing controller in the headset, the desk's hand otherwise. An empty hand
// takes what is in the cell; a full hand puts what it holds there (a fistful
// onto its stacks), with the bag's closing voice, and takes what the cell held.
function pressBackpackSlot(i) {
  const was = backpack[i]
  const key = pressKey()
  const held = hands.holding(key)
  if (was !== null && hands.dressed(was) === null) { console.warn(`[v2] backpack: the ${was.kind} has not landed its asset yet`); return }
  if (held === null && was === null) return
  if (held !== null && !held.stowable) { console.warn('[v2] backpack: what the hand holds is too big for a slot'); return }
  backpack[i] = null
  if (held !== null) {
    if (roomFor(backpack, held) < countOf(held)) { backpack[i] = was; console.warn(`[v2] backpack: no room for the ${held.kind} the hand holds`); return }
    if (stackOf(held.kind) > 1) stow(backpack, hands.put(key))
    else backpack[i] = hands.put(key)
    playStow()
  }
  if (was !== null) { hands.give(key, was, handsHead()); playPick() }
  paintBackpack()
}

/** One off the stack in cell `i` into a hand: onto the fistful of it there (food is held one at a time), or in place of a large thing, which goes to a free cell. False when it cannot be. */
function takeSmall(key, i) {
  const stack = backpack[i]
  if (stack === null) return false
  const { kind } = stack, held = hands.holding(key), same = held !== null && sortOf(held) === sortOf(stack), adding = same && SMALL.includes(kind)
  if (same && !adding) return false
  const one = { ...stack, count: 1 }
  if (hands.dressed(one) === null) { console.warn(`[v2] backpack: the ${kind} has not landed its asset yet`); return false }
  if (held !== null && !adding) {
    if (!held.stowable) { console.warn('[v2] backpack: what the hand holds is too big for a slot'); return false }
    if (stack.count > 1 && !backpack.includes(null)) { console.warn('[v2] backpack: no free slot for what the hand holds'); return false }
  }
  if (stack.count > 1) stack.count--
  else backpack[i] = null
  if (adding) {
    held.count++
    hands.rehold(key)
  } else {
    if (held !== null) { stow(backpack, hands.put(key)); playStow() }
    hands.give(key, one, handsHead())
  }
  playPick()
  paintBackpack()
  return true
}

/** The sort of stacking thing a hand holds, or null. */
const smallIn = (key) => {
  const rec = hands.holding(key)
  return rec !== null && stackOf(rec.kind) > 1 ? sortOf(rec) : null
}

const fistful = new Fistful({
  take: takeSmall,
  stow(key) {
    // Let go of since the press.
    if (smallIn(key) === null) return
    const held = hands.holding(key)
    if (roomFor(backpack, held) < held.count) { console.warn(`[v2] backpack: no room for the ${held.count} ${held.name} the hand holds`); return }
    stow(backpack, hands.put(key))
    playStow()
    paintBackpack()
  },
})
/** Whether a press on cell `i` is the fistful's, acted on as it goes down so that it can be held: a stack, or small things to an empty cell. */
const fistCell = (i) => (backpack[i] === null ? smallIn(pressKey()) !== null : stackOf(backpack[i].kind) > 1)
function pressCell(i) {
  // Food is held one at a time, so a hand holding some puts it back at the press, on its own stack too.
  const slot = backpack[i]
  if (fistCell(i)) fistful.press(pressKey(), i, smallIn(pressKey()), slot !== null && SMALL.includes(slot.kind) ? sortOf(slot) : null)
  else pressBackpackSlot(i)
}

// The roosts' eggs and the flint & steel are hands kinds of their own, outside ITEMS.
const PACKABLE = new Set([...Object.keys(ITEMS), 'egg', FLINT])
/** What she carries, for the talk to trade against (conversations ctx.pack): the backpack and both hands. */
const pack = {
  count(kind) {
    if (!PACKABLE.has(kind)) throw new Error(`pack.count: no item ${kind}`)
    return countIn([...backpack, ...HAND_KEYS.map((key) => hands.holding(key))], kind)
  },
  /** Whether `give` fits in the backpack once `take` is out of it, both `{ [kind]: n }`. */
  fits: (take, give) => fits(backpack, take, give),
  /** Everything in the backpack and her hands, one `{ kind, name, n }` a cell or hand. */
  carried: () => [...backpack, ...HAND_KEYS.map((key) => hands.holding(key))].filter((s) => s !== null).map((s) => ({ kind: s.kind, name: s.name, n: countOf(s) })),
  held() {
    for (const key of HAND_KEYS) {
      const rec = hands.holding(key)
      if (rec !== null) return rec.kind
    }
    return null
  },
  holds(kind) { return HAND_KEYS.some((key) => hands.holding(key)?.kind === kind) },
  add(kind, n = 1) {
    if (!(ITEMS[kind] || kind === FLINT) || !Number.isInteger(n) || n < 1) throw new Error(`pack.add: ${n} of ${kind}`)
    if (roomFor(backpack, { kind }) < n) return false
    if (stackOf(kind) > 1) stow(backpack, items.slot(kind, n))
    else for (let k = 0; k < n; k++) stow(backpack, kind === FLINT ? flints.slot() : items.slot(kind))
    paintBackpack()
    return true
  },
  /** The slot or held record `remove` takes of `kind` first. */
  next(kind) {
    return [...HAND_KEYS.map((key) => hands.holding(key)).reverse(), ...backpack].findLast((s) => s !== null && s.kind === kind)
  },
  /** From the backpack first, then from a hand. */
  remove(kind, n = 1) {
    if (!Number.isInteger(n) || n < 1) throw new Error(`pack.remove: ${n} of ${kind}`)
    if (pack.count(kind) < n) return false
    let left = n - takeOut(backpack, kind, n)
    for (const key of HAND_KEYS) {
      const rec = hands.holding(key)
      if (left === 0 || rec === null || rec.kind !== kind) continue
      const here = countOf(rec)
      if (here > left) { rec.count -= left; left = 0; hands.rehold(key) } else { left -= here; hands.empty(key) }
    }
    paintBackpack()
    return true
  },
  /** One thing that isn't in ITEMS (a fish, a carrot, a mushroom by its `name`) gone, from a hand first, else the backpack. */
  drop(kind, name = null) {
    const is = (s) => s !== null && s.kind === kind && (name === null || s.name === name)
    const key = HAND_KEYS.find((k) => is(hands.holding(k)))
    if (key !== undefined) { hands.empty(key); return }
    const i = backpack.findIndex(is)
    if (i < 0) throw new Error(`pack.drop: she carries no ${name ?? kind}`)
    if (countOf(backpack[i]) > 1) backpack[i].count--
    else backpack[i] = null
    paintBackpack()
  },
  /** A sword in a hand into the backpack: false while one is still in her hand, for want of room. */
  stowSword() {
    for (const key of HAND_KEYS) {
      if (hands.holding(key)?.kind !== 'sword') continue
      if (roomFor(backpack, { kind: 'sword' }) < 1) return false
      stow(backpack, hands.put(key))
      playStow()
      paintBackpack()
    }
    return true
  },
}
window.v2pack = pack

/** The bag's closing voice, for a thing put in it: the same one-shot as the menu closing. */
function playStow() {
  if (ambience) sound.play('uiClose', { bus: 'near', rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.5 })
}

/** Hand `key`, empty, knocking after dark on the town door its ray reaches: knocked now, answered by stepKnock. */
function knockDoor(key, origin, dir) {
  if (townsfolk === null || !townsfolk.loaded || knocking !== null || indoors !== null || cave !== null || inCastle !== null || dayness >= TREAT.dayness || hands.holding(key) !== null) return false
  const feet = player.originPosition()
  const doors = []
  for (const t of townsfolk.alive.keys()) {
    const town = townPlan.towns[t]
    if (Math.hypot(feet.x - town.x, feet.z - town.z) > town.radius + 10) continue
    for (let i = 0; i < town.buildings.length; i++) doors.push({ key: `${t}:${i}`, ...townDoor(t, i) })
  }
  const door = doorOnRay(origin, dir, DESK_CLICK_M * herScale(), doors)
  if (door === null) return false
  knocking = { key, kind: treats.knock(door.key, nightOf(clock.elapsed)), at: clock.seconds, knocks: 0 }
  return true
}

/** Her knock's two raps, then the door opening on a treat into the knocking hand (the backpack if it has filled); a door that answered tonight stays shut. */
function stepKnock() {
  if (knocking === null) return
  const t = clock.seconds - knocking.at
  while (knocking.knocks < 2 && t >= knocking.knocks * TREAT.knockS) {
    if (ambience) sound.play('thud', { bus: 'near', rate: 1.4, gain: 0.7 })
    knocking.knocks++
  }
  if (t < TREAT.knockS + TREAT.waitS) return
  const { key, kind } = knocking
  knocking = null
  if (kind === null) return
  if (ambience) sound.play('door', { bus: 'near', gain: 0.3 })
  const slot = treats.slot(kind)
  if (hands.holding(key) === null) hands.give(key, slot, handsHead())
  else if (stow(backpack, slot)) paintBackpack()
  else { console.warn(`[v2] trick-or-treat: no free hand or backpack slot for the ${kind}`); return }
  playPick()
}

/** The pop of a thing coming into a hand, from the ground or a backpack slot: one voice for every kind until each has its own. */
function playPick() {
  if (ambience) sound.play('uiPop', { bus: 'near', rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.5 })
}

/** Whether the hand holds the flint & steel. */
function holdsFlint(key) {
  const rec = hands.holding(key)
  return rec !== null && rec.kind === FLINT
}

/** Whether the hand holds a flare gun. */
function holdsGun(key) {
  const rec = hands.holding(key)
  return rec !== null && rec.kind === FLAREGUN
}

/** Whether the hand holds a bow. */
const holdsBow = (key) => hands.holding(key)?.kind === BOW

/** A bow dropped to the ground a step in front of her, for the debug panel. */
function spawnBow() {
  camera.getWorldDirection(bowDir)
  const flat = Math.hypot(bowDir.x, bowDir.z) || 1
  const { x, y, z } = handsHead()
  const s = herScale()
  hands.toss(bows.slot(), x + (bowDir.x / flat) * 0.8 * s, y - 0.4 * s, z + (bowDir.z / flat) * 0.8 * s, 0, 0, 0)
}

const bowDir = new THREE.Vector3()
const bowRay = new THREE.Raycaster()
const bowNdc = new THREE.Vector2()
const bowPeers = new Map()
/** What archery.js Archery works in, filled each frame by stepArchery. */
const bowWorld = {
  eye: new THREE.Vector3(),
  turn: new THREE.Quaternion(),
  scale: 1,
  peers: [],
  desk: { down: false, origin: new THREE.Vector3(), dir: new THREE.Vector3() },
  holding: (key) => hands.holding(key),
  handAt(key, p, q) {
    hands.pointOf(key, p)
    xrHands.find((h) => h.key === key).grip.getWorldQuaternion(q)
  },
  pressed: (key) => xrHands.find((h) => h.key === key).triggerWas,
  changed: (key) => hands.rehold(key),
  pulse: questPulse,
  shoot(shot, from) {
    shot.room = flights.room
    flights.add(shot, 0, from)
    netplay.sendShot(shotToWire(shot))
  },
  sound(name, p, power) {
    if (!ambience) return
    if (name === 'loose') arrowSound('arrowLoose', p, 0.35 + 0.45 * power, 0.85 + 0.25 * power)
    else sound.play('uiPop', { bus: 'near', rate: name === 'nock' ? 0.8 : 1.6, gain: 0.2 })
  },
}

const ARROW_HEARD_M = 120
/** A sound of archery at `p`, as far off as it is. */
function arrowSound(name, p, gain, rate) {
  if (!ambience) return
  const d = p.distanceTo(bowWorld.eye)
  if (d < ARROW_HEARD_M) sound.play(name, { rate: rate * THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: gain * (1 - d / ARROW_HEARD_M) ** 2, at: heardAt({ x: p.x, y: p.y, z: p.z }), distance: d })
}

// What an arrow meets where she is (archery.js Surfaces), made again when she steps into another space.
let arrowSurfaces = null
function surfacesHere() {
  if (arrowSurfaces !== null && arrowSurfaces.walk === walk) return arrowSurfaces
  const wooden = new Set([towns, palisades, deadwood, stools, roomProps, boats])
  if (cave !== null) arrowSurfaces = new Surfaces(walk, { waterAt: (x, z, y) => cave.walk.trueWaterAt(x, z, y) })
  else if (indoors !== null) arrowSurfaces = new Surfaces(walk, { kindOf: () => 'wood', floor: 'wood' })
  else if (inCastle !== null) arrowSurfaces = new Surfaces(walk, { floor: 'stone' })
  else arrowSurfaces = new Surfaces(walk, { kindOf: (layer, x, y, z) => (wooden.has(layer) || (layer === castles && castles.strawAt(x, y, z)) ? 'wood' : 'stone'), waterAt: waterLevelAt })
  return arrowSurfaces
}

/** The layers whose creatures an arrow can meet where she is (arrow-targets.js), by name. */
function creaturesHere() {
  if (cave !== null) return { dreapers, lithians, chimeskinks, rumpuses, skeletons, spiders: caveBuild?.room?.spiders ?? null }
  const people = questToggles.townsfolk ? brawls : null
  return indoors === null && inCastle === null ? { wildlife, wildStriders, snowmen, giants, dragons, boneDrakes, skeletons, people } : { skeletons, people }
}

const sightFrom = new THREE.Vector3(), sightTo = new THREE.Vector3()
/** The feet of player `id` (null her) into `out`, for whoever is after them (brawls.js); false for one gone or dead. */
function foeAt(id, out) {
  if (id === null || id === netplay.id) {
    const p = player.originPosition()
    out.x = p.x; out.y = p.y; out.z = p.z
    return !health.dead
  }
  const peer = netplay.peers.get(id)
  if (peer === undefined || !(peer.alpha > 0) || !Number.isFinite(peer.foot)) return false
  out.x = peer.pose[0]; out.y = peer.foot; out.z = peer.pose[2]
  return true
}

const arrowDir = new THREE.Vector3()
const arrowFrame = new THREE.Matrix4()
/** Her arrow's flight from `a` to `b`, `t` to `t + dt` seconds in: its landing on the first of a player, a creature, a hanging beehive and the world that it meets, or null. */
function testArrow(a, b, shot, t, dt) {
  arrowDir.subVectors(b, a).normalize()
  if (arrowDir.lengthSq() === 0) return null
  const surfaces = surfacesHere()
  const hit = surfaces.strike(a, b)
  let k = hit === null ? 1 : hit.k, who = null
  for (const p of bowWorld.peers) {
    const at = strikeBody(a, b, p.eye, p.scale)
    if (at !== null && at < k) { k = at; who = p }
  }
  const here = creaturesHere(), beast = shot.power === 0 ? null : strikeCreature(a, b, k, here)
  if (beast !== null) k = beast.k
  if (here.people && damageOf(shot.power) > 0) here.people.spook(a, k < 1 ? arrowAt.lerpVectors(a, b, k) : b)
  const hive = christmas === null || cave !== null || shot.power === 0 ? null : christmas.shootHive(a, b, k)
  if (hive !== null) return landingOf(shot.id, t + hive.k * dt, { kind: 'hive', x: hive.x, y: hive.y, z: hive.z, nx: -arrowDir.x, ny: -arrowDir.y, nz: -arrowDir.z }, arrowDir, shot.power, surfaces)
  if (beast !== null) {
    if (beast.stone !== undefined) return landingOf(shot.id, t + k * dt, beast.stone, arrowDir, shot.power, surfaces)
    const { at, d, target } = beast
    return { id: shot.id, how: 'body', t: t + k * dt, x: at.x, y: at.y, z: at.z, dx: d.x, dy: d.y, dz: d.z, rx: at.x, ry: at.y, rz: at.z, target }
  }
  if (who !== null && shot.power > 0 && archery.frameOf(who.id, bowWorld, arrowFrame)) {
    const at = new THREE.Vector3().lerpVectors(a, b, k)
    arrowFrame.invert()
    at.applyMatrix4(arrowFrame)
    const d = arrowDir.clone().transformDirection(arrowFrame)
    return { id: shot.id, how: 'body', t: t + k * dt, x: at.x, y: at.y, z: at.z, dx: d.x, dy: d.y, dz: d.z, rx: at.x, ry: at.y, rz: at.z, target: `p:${who.id}` }
  }
  return hit === null ? null : landingOf(shot.id, t + hit.k * dt, hit, arrowDir, shot.power, surfaces)
}

/** The frame an arrow in a body rides (archery.js Flights.matrixOf), into `out`; false while that body is not here. */
function arrowBody(target, out) {
  if (!target.startsWith('p:')) return creatureFrame(target, creaturesHere(), out)
  const id = target.slice(2)
  return archery.frameOf(id === netplay.id ? '' : id, bowWorld, out)
}

const arrowAt = new THREE.Vector3()
/** An arrow striking in her room, hers or a peer's: hers is told to the room, a creature it is in is hurt, and it is heard. */
function arrowLanded({ shot, landing: l, mine }) {
  if (mine) netplay.sendLanding(landingToWire(l))
  if (l.how === 'body' && !l.target.startsWith('p:')) woundCreature(l.target, shot.power, mine, clock.seconds, creaturesHere())
  arrowAt.set(l.x, l.y, l.z)
  if (l.how === 'body') {
    if (!arrowBody(l.target, arrowFrame)) return
    arrowAt.applyMatrix4(arrowFrame)
    if (l.target === `p:${netplay.id}`) for (const key of HAND_KEYS) questPulse(key, 0.8, 90)
  }
  const hard = 0.4 + 0.6 * shot.power
  if (l.how === 'wood') arrowSound('arrowThunk', arrowAt, 0.9 * hard, 1)
  else if (l.how === 'stone') arrowSound('arrowChink', arrowAt, 0.7 * hard, 1)
  else if (l.how === 'water') arrowSound('splash', arrowAt, 0.6 * hard, 1.3)
  else arrowSound('thud', arrowAt, 0.45 * hard, l.how === 'body' ? 1.2 : 1.6)
}

/** Every frame, once the hands and the peers' are placed: the shots and landings peers told, the bows drawn, the arrows flown. */
function stepArchery(dt) {
  const w = bowWorld
  player.headPosition(w.eye)
  camera.getWorldQuaternion(w.turn)
  w.scale = herScale()
  w.peers.length = 0
  for (const id of bowPeers.keys()) if (!netplay.peers.has(id)) bowPeers.delete(id)
  for (const [id, peer] of netplay.peers) {
    const pose = peerAvatars.poseOf(id)
    if (pose === null || !(peer.alpha > 0)) continue
    let p = bowPeers.get(id)
    if (p === undefined) bowPeers.set(id, p = { id, eye: new THREE.Vector3(), turn: new THREE.Quaternion(), yaw: null, scale: 1, bow: null, side: 0, handAt: (at, q) => handsNet.handOf(id, p.side === 0 ? 1 : 0, at, q) })
    p.eye.set(pose[0], pose[1], pose[2])
    p.yaw = peerAvatars.standOf(id, p.eye)
    p.turn.set(pose[3], pose[4], pose[5], pose[6])
    p.scale = peer.scale ?? 1
    const held = hands.peerHeld.get(id) ?? []
    p.side = held.findIndex((e) => e?.item?.rec.kind === BOW)
    p.bow = p.side < 0 ? null : held[p.side].item.rec
    w.peers.push(p)
  }
  const { desk } = w
  desk.down = deskBow && deskPress !== null && !renderer.xr.isPresenting && !questPanelGroup.visible
  if (deskBow) {
    if (mouseCaptured()) bowNdc.set(0, 0)
    else bowNdc.set(cursorNdc.x, cursorNdc.y)
    bowRay.setFromCamera(bowNdc, camera)
    desk.origin.copy(bowRay.ray.origin)
    desk.dir.copy(bowRay.ray.direction)
  }
  for (const [shot, ageMs, landing] of netplay.arrows) {
    const s = shotFromWire(shot), age = ageMs / 1000
    // A shot just told is flown from the string, or its first metres would be skipped by the time it took to come.
    if (flights.add(s, age > 1 ? age : 0) && age < 1 && s.room === flights.room && s.power > 0) arrowSound('arrowLoose', arrowAt.set(s.x, s.y, s.z), 0.35 + 0.45 * s.power, 0.85 + 0.25 * s.power)
    if (landing !== null) flights.land(landingFromWire(landing), age)
  }
  netplay.arrows.length = 0
  archery.update(dt, w)
  if (deskPress === null) deskBow = false
  flights.update(Math.min(dt, 0.1), testArrow, arrowLanded)
}

/** The arrows and bows handed to the pools, once every body an arrow rides is placed for the frame. */
function drawArchery() {
  for (const a of flights.list) {
    const m = flights.matrixOf(a, arrowBody, surfacesHere().waterAt, arrowFrame)
    if (m !== null) archeryPools.arrow(m, false)
  }
  archeryPools.flush(bowWorld.eye)
}

/** Her onto the strider `find(layer)` answers: a wild one that trusts her, else a town's tied one lent to her for the ride. */
function mountStrider(find) {
  if (!wildStriders || !wildStriders.loaded || wildStriders.riding) return false
  const wild = find(wildStriders)
  if (wild) { wildStriders.mount(wild, player); return true }
  const tied = townsfolk && townsfolk.striders ? find(townsfolk) : null
  if (!tied) return false
  wildStriders.borrow(townsfolk.lend(tied), player)
  return true
}

/** Her empty hand `key` on the head of the tamed strider `find(layer, tamed)` answers: a wild one's rein taken, or let go of if she already leads it; else a town's tied one lent to her on its rein. */
function takeRein(find, key) {
  if (!wildStriders || !wildStriders.loaded || hands.holding(key) !== null) return false
  const tamed = (k) => wildStriders.isTamed(k)
  const wild = find(wildStriders, tamed)
  if (wild) {
    if (wild === wildStriders.led) wildStriders.unlead()
    else wildStriders.lead(wild, key)
    return true
  }
  const tied = townsfolk && townsfolk.striders ? find(townsfolk, tamed) : null
  if (!tied) return false
  wildStriders.borrowLed(townsfolk.lend(tied), key)
  return true
}

// Metres at her full size within which a full hand touches a rope; an empty one points at it from DESK_CLICK_M.
const ROPE_TOUCH_M = 0.2
/** Her hand `key` pressed along the ray at a scaffold's or a castle summit's rope (Palisades/Castles.ropeOn): its coil drops it down the side; the dropped rope's top puts her on it to slide down (Climb.startRope). */
function pullRope(key, origin, dir) {
  if (climb === null || player.th !== walk || (wildStriders && wildStriders.riding)) return false
  const reach = (hands.holding(key) === null ? DESK_CLICK_M : ROPE_TOUCH_M) * herScale()
  for (const ropes of [palisades, castles]) {
    const hit = ropes === null ? null : ropes.ropeOn(origin, dir, reach)
    if (hit === null) continue
    if (!hit.down) ropes.dropRope(hit.site)
    else if (ropes === palisades) climb.startRope(palisades.ropeAt(hit.site))
    else {
      const r = castles.ropeAt(hit.site)
      climb.startRope({ ...r, bottom: walk.heightAt(r.x, r.z, r.top - 1.5) })
    }
    return true
  }
  return false
}

const gunFrame = new THREE.Matrix4()
const gunMuzzle = new THREE.Vector3()
const gunAim = new THREE.Vector3()
const gunTarget = new THREE.Vector3()
const RECALL_COS = Math.cos(THREE.MathUtils.degToRad(RECALL_DEG))
/**
 * The trigger on a hand holding the flare gun, which kicks it in the hand either way (hands.js kick), aimed down the
 * barrel or down `aim` (unit) where given: armed, a flare off to the room; on safe, the flare it is aimed at recalled
 * into the muzzle for the room, a charge back; else a dry click.
 */
function fireFlare(key, aim = null) {
  const rec = hands.holding(key)
  hands.kick(key)
  hands.heldFrame(key, gunFrame)
  gunMuzzle.copy(MUZZLE).applyMatrix4(gunFrame)
  if (aim === null) gunAim.set(0, 0, -1).transformDirection(gunFrame)
  else gunAim.copy(aim)
  const back = rec.armed ? null : flares.aimedAt(gunMuzzle, gunAim, RECALL_M, RECALL_COS)
  if (back !== null) {
    flares.recall(back.id, gunMuzzle.x, gunMuzzle.y, gunMuzzle.z, 0)
    rec.charges = Math.min(FLARE_CHARGES, rec.charges + 1)
    netplay.sendRecall(recallToWire(back.id, gunMuzzle))
    if (ambience) sound.play('flaregunBack', { bus: 'near', rate: FLARE_RATE * THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.9 })
    questPulse(key, 0.8, 80)
    return
  }
  if (!rec.armed || rec.charges <= 0) {
    if (ambience) sound.play('uiPop', { bus: 'near', rate: 0.5, gain: 0.25 })
    return
  }
  // One that strikes ground, water or cave rock rests small just off it; one that strikes nothing climbs to hang in the sky.
  const depthAt = cave !== null ? (x, y, z) => walk.field.at(x, y, z) : (x, y, z) => Math.max(walk.heightAt(x, z), waterSurfaces.levelAt(x, z, true) ?? -Infinity) - y
  const struck = strikeAt(gunMuzzle, gunAim, depthAt, LIFT_M, gunTarget)
  if (!struck) aimTarget(gunMuzzle, gunAim, (x, z) => walk.heightAt(x, z), (x, z) => waterSurfaces.levelAt(x, z, true), gunTarget)
  rec.charges--
  const f = {
    id: Math.random().toString(36).slice(2, 12), room: flares.room,
    ox: gunMuzzle.x, oy: gunMuzzle.y, oz: gunMuzzle.z, tx: gunTarget.x, ty: gunTarget.y, tz: gunTarget.z,
    color: PALETTE[rec.hue], seed: Math.random(), rest: struck ? GROUND_M : REST_M,
  }
  flares.add(f, 0)
  if (giants) giants.scare(gunMuzzle.x, gunMuzzle.z)
  dreapers.scare(gunMuzzle.x, gunMuzzle.y, gunMuzzle.z)
  shotFlash.fire(f.color)
  netplay.sendFlare(toWire(f))
  if (ambience) sound.play('flaregun', { bus: 'near', rate: FLARE_RATE * THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.9 })
  questPulse(key, 0.8, 80)
}

/** A jar of flare charges in one hand and a gun short of charges in the other: the jar is poured in and gone, the gun full. */
function refillGun() {
  const jar = HAND_KEYS.find((key) => hands.holding(key)?.kind === 'flare-charges')
  const gun = HAND_KEYS.find((key) => hands.holding(key)?.kind === FLAREGUN)
  if (jar === undefined || gun === undefined || hands.holding(gun).charges >= FLARE_CHARGES) return
  hands.put(jar)
  hands.holding(gun).charges = FLARE_CHARGES
  if (ambience) sound.play('flaregunBack', { bus: 'near', rate: 0.7 * FLARE_RATE, gain: 0.9 })
  questPulse(gun, 0.8, 120)
}

// The carving under way: the held record and its mask, the blade in its frame a frame ago (`had`), and whether the room
// has yet to hear the latest cut. The room hears at most every CARVE_SEND_S while she cuts; a hold or drop packs it anyway.
const carving = { key: null, rec: null, bits: null, a: new THREE.Vector3(), b: new THREE.Vector3(), had: false, dirty: false, sentAt: 0, buzzAt: 0 }
const CARVE_SEND_S = 0.25
const holdsGourd = (key) => hands.holding(key)?.kind === PUMPKIN || hands.holding(key)?.kind === LANTERN
const gourdInv = new THREE.Matrix4()
const bladeA = new THREE.Vector3()
const bladeB = new THREE.Vector3()

/** The pumpkin in hand `key` cut by the blade swept from where it was a frame ago to (a, b), in its frame; a whole one becomes a jack-o'-lantern at its first cut. */
function carveStroke(key, a, b) {
  let rec = hands.holding(key)
  if (carving.rec !== rec) {
    Object.assign(carving, { key, rec, bits: rec.kind === LANTERN ? decodeCarve(rec.carve) : new Uint8Array(CARVE_BYTES), had: false, dirty: false })
  }
  const n = cutSweep(carving.bits, carving.had ? carving.a : a, carving.had ? carving.b : b, a, b)
  carving.a.copy(a)
  carving.b.copy(b)
  carving.had = true
  if (n === 0) return
  if (rec.kind === PUMPKIN) {
    hands.give(key, pumpkins.carved(hands.put(key), encodeCarve(carving.bits)), handsHead())
    rec = carving.rec = hands.holding(key)
    if (ambience) sound.play('eat', { bus: 'near', rate: 0.6, gain: 0.9 })
  } else {
    rec.carve = encodeCarve(carving.bits)
    carving.dirty = true
  }
  const now = performance.now()
  if (now - carving.buzzAt > 60) { carving.buzzAt = now; questPulse(key, 0.25, 12) }
}

/** Each frame: the latest cut told to the room, if it is owed and the last telling was CARVE_SEND_S ago. */
function sendCarving() {
  if (!carving.dirty || hands.holding(carving.key) !== carving.rec) { carving.dirty = false; return }
  const now = performance.now() / 1000
  if (now - carving.sentAt < CARVE_SEND_S) return
  carving.sentAt = now
  carving.dirty = false
  hands.rehold(carving.key)
}

/** A knife's blade through the wall of a pumpkin held in the other hand cuts it there. */
function carveByHand() {
  const knife = HAND_KEYS.find((key) => hands.holding(key)?.kind === 'knife')
  const gourd = HAND_KEYS.find(holdsGourd)
  if (knife === undefined || gourd === undefined) { if (deskCarve === null) carving.had = false; return }
  hands.heldFrame(gourd, flintFrame)
  gourdInv.copy(flintFrame).invert()
  hands.heldFrame(knife, flintFrame)
  bladeA.copy(KNIFE_HEEL).applyMatrix4(flintFrame).applyMatrix4(gourdInv)
  bladeB.copy(KNIFE_TIP).applyMatrix4(flintFrame).applyMatrix4(gourdInv)
  // Out of reach of the shell, it only moves on.
  if (Math.min(bladeA.length(), bladeB.length()) > PUMPKIN_SIZE) { carving.had = false; return }
  carveStroke(gourd, bladeA, bladeB)
}

// The desk carves with the knife in her pack: held down over a held pumpkin, the mouse moves a point over it (`deskCarve`,
// in NDC, shown by the crosshair) instead of turning the view, and where its ray meets the skin is cut.
let deskCarve = null
const deskCarving = () => holdsGourd('desk') && knifeInPack()
const carveRay = new THREE.Raycaster()
const carveNdc = new THREE.Vector2()
const carveHit = new THREE.Vector3()

/** The desk's point moved by a pointer's movement; on the first, set over the held pumpkin's centre. */
function moveDeskCarve(e) {
  if (deskCarve === null) {
    hands.heldFrame('desk', flintFrame)
    const c = carveHit.setFromMatrixPosition(flintFrame).project(camera)
    deskCarve = { x: c.x, y: c.y }
  }
  deskCarve.x = THREE.MathUtils.clamp(deskCarve.x + (e.movementX * 2) / innerWidth, -1, 1)
  deskCarve.y = THREE.MathUtils.clamp(deskCarve.y - (e.movementY * 2) / innerHeight, -1, 1)
  crosshair.style.left = `${((deskCarve.x + 1) / 2) * 100}%`
  crosshair.style.top = `${((1 - deskCarve.y) / 2) * 100}%`
  crosshair.style.display = 'block'
}

/** Each frame on the desktop: the point's ray cuts the held pumpkin where it first meets its skin; let go, the crosshair goes home. */
function carveByDesk() {
  if (deskCarve === null) return
  if (!dragging || !deskCarving() || renderer.xr.isPresenting) {
    deskCarve = null
    carving.had = false
    crosshair.style.left = crosshair.style.top = '50%'
    crosshair.style.display = mouseCaptured() ? 'block' : 'none'
    return
  }
  carveRay.setFromCamera(carveNdc.set(deskCarve.x, deskCarve.y), camera)
  hands.heldFrame('desk', flintFrame)
  gourdInv.copy(flintFrame).invert()
  const o = carveRay.ray.origin.clone().applyMatrix4(gourdInv)
  const d = carveRay.ray.direction.clone().transformDirection(gourdInv)
  if (!rayInto(o, d, carveHit)) { carving.had = false; return }
  bladeA.copy(d).multiplyScalar(-0.004).add(carveHit)
  bladeB.copy(d).multiplyScalar(0.02).add(carveHit)
  carveStroke('desk', bladeA, bladeB)
}

const flintFrame = new THREE.Matrix4()
const flintAt = new THREE.Vector3()
const treeBuf = new Float32Array(TRUNK_STRIDE * 16)
const fernBuf = new Float32Array(FERN_PERCH_STRIDE * 16)
const fireNow = () => performance.now() / 1000
// Metres from a spark, or a flame's edge, to a held stick's tip that lights it as a torch.
const TORCH_LIGHT_M = 0.15
// A flame she stays in takes `hp` each TOUCH_STEP_S (FlameTouch); it reaches her when its edge comes within `pad` of the upright line through her head.
const BURN = { hp: 5, pad: 0.15 }
const sparkAt = new THREE.Vector3()

/** The trees, ferns and ground sticks within r metres of a point, as wildfire.js's flammables. */
function flammablesNear(x, y, z, r) {
  const out = []
  const box = [x - r, z - r, x + r, z + r]
  for (let i = 0, n = trees.trunksInto(...box, treeBuf); i < n; i++) {
    const o = i * TRUNK_STRIDE
    const tx = treeBuf[o], tz = treeBuf[o + 2]
    out.push({ key: `tree:${tx.toFixed(2)},${tz.toFixed(2)}`, kind: 'tree', x: tx, y: treeBuf[o + 1], z: tz, radius: treeBuf[o + 3], height: trees.unitHeight[treeBuf[o + 6]] * treeBuf[o + 4] * treeBuf[o + 7], char: () => trees.char(tx, tz) })
  }
  for (let i = 0, n = ferns.perchesInto(...box, fernBuf); i < n; i++) {
    const o = i * FERN_PERCH_STRIDE
    const id = fernBuf[o + 4]
    out.push({ key: `fern:${fernBuf[o].toFixed(2)},${fernBuf[o + 2].toFixed(2)}`, kind: 'fern', x: fernBuf[o], y: fernBuf[o + 1], z: fernBuf[o + 2], radius: fernBuf[o + 3], height: fernBuf[o + 3] * 0.8, char: () => ferns.char(id) })
  }
  return out.concat(sticks.flammablesNear(x, z, r))
}

const holdsStick = (key) => hands.holding(key)?.kind === STICK
const holdsLantern = (key) => hands.holding(key)?.kind === LANTERN
const flintInPack = () => backpack.some((s) => s !== null && s.kind === FLINT)
const knifeInPack = () => backpack.some((s) => s !== null && s.kind === 'knife')
// Where a lit thing burns, in its own frame: a torch at its stick's tip, a jack-o'-lantern on its floor.
const tipOf = (rec) => (rec.kind === LANTERN ? FLAME : STICK_TIP)
// A jack-o'-lantern's light: a candle's, not a torch's.
const LANTERN_LIGHT = { strength: 0.6, reach: 5 }

/** A held, unlit stick whose tip, or jack-o'-lantern whose flame, `alight(tip, reach)` finds fire within its reach of is lit. */
function lightTorches(alight) {
  for (const key of HAND_KEYS) {
    const rec = hands.holding(key)
    if (rec === null || (rec.kind !== STICK && rec.kind !== LANTERN) || rec.lit) continue
    hands.heldFrame(key, flintFrame)
    flintAt.copy(tipOf(rec)).applyMatrix4(flintFrame)
    if (!alight(flintAt, rec.kind === LANTERN ? LANTERN_LIGHT_M * rec.scale[0] : TORCH_LIGHT_M)) continue
    rec.lit = true
    hands.rehold(key)
  }
}

/**
 * The trigger on a hand holding the flint & steel, or (`fromPack`) a click with a stick or jack-o'-lantern in the hand and the flint in the backpack, the one-handed desktop's way to light one: it kicks and clicks either way; unless she is under water, or the rain puts it out, it strikes a spark at the flint's tip (the held thing's, from the pack) that lights a flammable or a held stick or lantern by it.
 */
function strikeFlint(key, fromPack = false) {
  hands.kick(key)
  if (ambience) sound.play('flintClick', { bus: 'near', rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.7 })
  questPulse(key, 0.4, 30)
  hands.heldFrame(key, flintFrame)
  flintAt.copy(fromPack ? tipOf(hands.holding(key)) : STRIKE).applyMatrix4(flintFrame)
  if (underWater(flintAt.x, flintAt.y, flintAt.z)) return
  const raining = precip.intensity > 0.05 && flintAt.y < height.snowLineAt(flintAt.x, flintAt.z)
  if (!strikeCatches(raining, Math.random())) return
  sparks.add({
    id: Math.random().toString(36).slice(2, 12), room: sparks.room,
    ox: flintAt.x, oy: flintAt.y, oz: flintAt.z, tx: flintAt.x, ty: flintAt.y, tz: flintAt.z,
    color: sparkColor(Math.random()), seed: Math.random(),
  }, 0)
  wildfire.spark(flintAt.x, flintAt.y, flintAt.z, fireNow())
  sparkAt.copy(flintAt)
  lightTorches((tip, reach) => tip.distanceTo(sparkAt) <= reach)
}

// Heard to heardM, as loud as a blow of her own beside her.
const PEER_THUD = { gain: 0.9, heardM: 40 }
const peerBurns = new PeerBurns((id) => {
  peerAvatars.hurt(id)
  const at = peerAvatars.poseOf(id)
  if (at === null || !ambience) return
  camera.getWorldPosition(headTmp)
  const d = Math.hypot(at[0] - headTmp.x, at[1] - headTmp.y, at[2] - headTmp.z)
  if (d < PEER_THUD.heardM) sound.play('thud', { rate: THREE.MathUtils.randFloat(0.9, 1.1), gain: PEER_THUD.gain * (1 - d / PEER_THUD.heardM) ** 2, at: { x: at[0], y: at[1], z: at[2] }, distance: d })
})
const flamesHere = []
// Every noise-card flame in the world, one draw.
const flamePool = new FlamePool(scene)
let fireTouchS = 0
const flameTouch = new FlameTouch()
/** Once a TOUCH_STEP_S: a held stick or jack-o'-lantern in any drawn flame (a campfire, a wall torch, a burning tree, a peer's torch) catches, and a flame round her at two checks running, but for her own torches', burns her. */
function touchFire(dt) {
  fireTouchS += dt
  if (fireTouchS < TOUCH_STEP_S) return
  fireTouchS = 0
  lightTorches((tip, reach) => flamesNear(tip.x, tip.z, tip.y, tip.y, reach, flamesHere).length > 0)
  player.headPosition(headTmp)
  flamesNear(headTmp.x, headTmp.z, player.originPosition().y, headTmp.y, BURN.pad, flamesHere)
  const own = (f) => f.draw === wildfire.torches && herTorches.some((t) => Math.hypot(t.x - f.x, t.y - f.y, t.z - f.z) < 0.01)
  if (!flameTouch.check(!health.dead && flamesHere.some((f) => !own(f)))) return
  harm(BURN.hp, 'a flame')
  if (hands.tag !== null) peerBurns.burned(hands.tag, clock.seconds, headTmp)
}

/** 0 by day to 1 at full night, on the lamps' clock (LAMP.lit), for the hearths and the town windows. */
function lampNight() {
  const [on, off] = LAMP.lit
  return 1 - THREE.MathUtils.clamp((dayness - on) / (off - on), 0, 1)
}

const litTipList = []
// A glowing cave cap held or set down lights the dark round it from its foot, in its own cool colour: no flame, so nothing catches and no animal takes it for a torch.
const CAP_LIGHT = { strength: 0.8, reach: 6 }
const capFoot = new THREE.Vector3()
const capShines = (rec) => rec.kind === CAVECAP && rec.glow !== null
const capTipList = []
const capTints = new Map()
// Her own lit tips, last updateFire's: what the animals take for her torch (singe.js).
const herTorches = []
const torchSorted = []
const breathTmp = []

// Her sword's blade (singe.js SWORD): BLADE_POINTS points end to end along each sword she holds, this frame, while either end moves faster than SWORD.mps and SWORD.every s have passed since any cut landed; what the animals and dragons are cut by.
const BLADE_POINTS = 5
const blades = []
let bladeRest = 0
const bladeEnds = new Map()
const bladeFrame = new THREE.Matrix4()
const bladeHalf = new THREE.Vector3()
const _bladeA = new THREE.Vector3(), _bladeB = new THREE.Vector3()
function updateBlades(dt) {
  blades.length = 0
  bladeRest = Math.max(0, bladeRest - dt)
  for (const key of HAND_KEYS) {
    if (!bladeEnds.has(key)) bladeEnds.set(key, { held: false, a: new THREE.Vector3(), b: new THREE.Vector3() })
    const ends = bladeEnds.get(key)
    const was = ends.held
    ends.held = hands.holding(key)?.kind === 'sword'
    if (!ends.held) continue
    hands.heldFrame(key, bladeFrame)
    items.half('sword', bladeHalf)
    _bladeA.copy(bladeHalf).applyMatrix4(bladeFrame)
    _bladeB.copy(bladeHalf).negate().applyMatrix4(bladeFrame)
    const fast = was && dt > 0 && Math.max(_bladeA.distanceTo(ends.a), _bladeB.distanceTo(ends.b)) / dt > SWORD.mps
    ends.a.copy(_bladeA)
    ends.b.copy(_bladeB)
    if (!fast || bladeRest > 0) continue
    for (let i = 0; i < BLADE_POINTS; i++) {
      const u = i / (BLADE_POINTS - 1)
      blades.push({ x: _bladeA.x + (_bladeB.x - _bladeA.x) * u, y: _bladeA.y + (_bladeB.y - _bladeA.y) * u, z: _bladeA.z + (_bladeB.z - _bladeA.z) * u })
    }
  }
}

// Her pickaxe (pickaxe.js) on the veins of the cave she is in: either end of a pick she holds, moving faster than PICK.mps, strikes.
const pickEnds = new Map()
const pickTips = []
function updatePicks(dt) {
  for (const key of HAND_KEYS) {
    if (!pickEnds.has(key)) pickEnds.set(key, { held: false, a: new THREE.Vector3(), b: new THREE.Vector3(), pick: new Pick() })
    const ends = pickEnds.get(key)
    const was = ends.held
    ends.held = hands.holding(key)?.kind === 'pickaxe'
    if (!ends.held) continue
    hands.heldFrame(key, bladeFrame)
    items.half('pickaxe', bladeHalf)
    _bladeA.copy(bladeHalf).applyMatrix4(bladeFrame)
    _bladeB.copy(bladeHalf).negate().applyMatrix4(bladeFrame)
    const fast = was && dt > 0 && Math.max(_bladeA.distanceTo(ends.a), _bladeB.distanceTo(ends.b)) / dt > PICK.mps
    ends.a.copy(_bladeA)
    ends.b.copy(_bladeB)
    if (cave === null) continue
    pickTips.length = 0
    if (fast) pickTips.push(ends.a, ends.b)
    const { room } = caveBuild
    const at = ends.pick.at
    const v = ends.pick.step(pickTips, caveBuild.veins.filter((q) => !room.mined.has(q.id)), clock.seconds)
    if (ends.pick.at !== at && ambience) sound.play('thud', { bus: 'near', rate: THREE.MathUtils.randFloat(1.6, 1.9), gain: 0.6 })
    if (v !== null) mineVein(key, v)
  }
}

/** Vein `v` pried loose by the pick in hand `key`: taken in the ledger, gone from the wall, into her other hand if it is free, else the backpack; left in the wall when neither has room. */
function mineVein(key, v) {
  const free = (renderer.xr.isPresenting ? ['left', 'right'] : ['desk']).find((k) => k !== key && hands.holding(k) === null && items.dress({ kind: v.kind }) !== null)
  if (free === undefined && roomFor(backpack, v) < 1) { console.warn(`[v2] pickaxe: no free hand or backpack slot for the ${v.kind}; it stays in the wall`); return }
  const { sys, room } = caveBuild
  if (loot.take(place('c', sys.seed), caveBuild.veins.indexOf(v))) {
    if (free !== undefined) hands.give(free, items.slot(v.kind), handsHead())
    else if (!pack.add(v.kind)) throw new Error(`v2: no room for the mined ${v.kind}`)
    playPick()
    if (GEMS.includes(v.kind)) { dreapers.gemTaken(v.x, v.y, v.z); rumpuses.gemTaken(v.x, v.y, v.z) }
  }
  room.mined.add(v.id)
  room.setMined(room.mined)
}

/** The ids of system `seed`'s veins the ledger says are taken: a vein's bit is its place in `veins` (veinsOf). */
function minedOf(seed, veins) {
  const p = place('c', seed)
  return new Set(veins.filter((v, i) => loot.taken(p, i)).map((v) => v.id))
}

// What of a creature's blow from `from` gets past the shields she holds (singe.js SHIELD).
const shieldFrame = new THREE.Matrix4()
function shieldFor(from) {
  let k = 1
  for (const key of HAND_KEYS) {
    if (hands.holding(key)?.kind !== 'shield') continue
    const e = hands.heldFrame(key, shieldFrame).elements
    k = Math.min(k, shielded(headTmp, { x: e[12], z: e[14] }, from))
  }
  return k
}
window.v2hearthLight = HEARTH_LIGHT // console: `v2hearthLight.on = 0` puts the hearths' live light out, for an A/B
window.v2windowGlow = WINDOW_GLOW // console: `v2windowGlow.night = 5`, read every frame
let townHearths = null
// A flare at rest on ground or rock lights what is round it in its own colour, as a torch would; tints by colour, linear.
const FLARE_LIGHT = { strength: 1.4, reach: 10 }
const flareTints = new Map()
const groundedFlares = []
/** Every frame: torches put out under water, the flames and torch flames drawn, the nearest torches, grounded flares and town hearths fed to the lighting, and each town's baked glow dimmed by however much of it a live slot now carries. */
function updateFire(dt) {
  const now = fireNow()
  for (const a of netplay.flames) {
    const left = a[5] - a[6] / 1000
    if (a[1] === flares.room && left > 0.5) wildfire.remote(a[2], a[3], a[4], left, now)
  }
  netplay.flames.length = 0
  hands.litTips(tipOf, litTipList)
  for (const t of litTipList) {
    if (t.hand === null || !underWater(t.x, t.y, t.z)) continue
    hands.holding(t.hand).lit = false
    hands.rehold(t.hand)
    if (ambience) sound.play('extinguish', { bus: 'near', rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.7 })
  }
  hands.litTips(tipOf, litTipList)
  // A jack-o'-lantern's flame lights the dark round it but sets nothing alight and is no torch to the animals.
  const tips = litTipList.map((t, i) => ({ x: t.x, y: t.y, z: t.z, phase: i * 2.1, torch: t.rec.kind !== LANTERN }))
  const torches = tips.filter((t) => t.torch)
  breathTmp.length = 0
  if (dragons) dragons.tongues(breathTmp)
  wildfire.update(dt, now, torches.slice(0, TORCH_CAP), headTmp, breathTmp)
  if (grass) for (const t of torches) grass.scorch(t.x, t.y, t.z)
  // A dragon's breath blackens the grass its tongues reach down into.
  if (grass) for (const j of breathTmp) grass.scorch(j.x, j.y - 2 * j.radius, j.z)
  herTorches.length = 0
  litTipList.forEach((t, i) => { if (t.hand !== null && tips[i].torch) herTorches.push({ x: t.x, y: t.y, z: t.z }) })
  touchFire(dt)
  pumpkins.glow.value = flameFlicker(now, 0)
  player.headPosition(headTmp)
  torchSorted.length = 0
  for (const t of tips) {
    const [strength, reach] = t.torch ? [1, TORCH_REACH] : [LANTERN_LIGHT.strength, LANTERN_LIGHT.reach]
    torchSorted.push({ x: t.x, y: t.y, z: t.z, strength: strength * flameFlicker(now, t.phase), reach, d: Math.hypot(t.x - headTmp.x, t.y - headTmp.y, t.z - headTmp.z) })
  }
  for (const c of hands.litTips(() => capFoot, capTipList, capShines)) {
    const key = c.rec.glow.join()
    if (!capTints.has(key)) capTints.set(key, new THREE.Color(...c.rec.glow))
    torchSorted.push({ x: c.x, y: c.y, z: c.z, strength: CAP_LIGHT.strength, reach: CAP_LIGHT.reach, tint: capTints.get(key), d: Math.hypot(c.x - headTmp.x, c.y - headTmp.y, c.z - headTmp.z) })
  }
  if (palisades) palisades.torchLights(headTmp, now, TORCH_REACH, torchSorted)
  if (castleFolk) castleFolk.torchLights(headTmp, now, torchSorted)
  if (christmas) for (const c of christmas.lights()) torchSorted.push({ x: c.x, y: c.y, z: c.z, strength: c.strength * flameFlicker(now, c.x), reach: c.reach, d: Math.hypot(c.x - headTmp.x, c.y - headTmp.y, c.z - headTmp.z) })
  for (const f of flares.grounded(groundedFlares)) {
    if (!flareTints.has(f.color)) flareTints.set(f.color, new THREE.Color(f.color))
    torchSorted.push({ x: f.tx, y: f.ty, z: f.tz, strength: FLARE_LIGHT.strength * flameFlicker(now, f.seed * 10), reach: FLARE_LIGHT.reach, tint: flareTints.get(f.color), d: Math.hypot(f.tx - headTmp.x, f.ty - headTmp.y, f.tz - headTmp.z) })
  }
  const burstNow = performance.now() / 1000
  for (let i = bursts.length - 1; i >= 0; i--) if (burstNow - bursts[i].at >= BURST.s) bursts.splice(i, 1)
  for (const b of bursts) {
    const k = 1 - (burstNow - b.at) / BURST.s
    torchSorted.push({ x: b.x, y: b.y, z: b.z, strength: BURST.strength * k * k, reach: BURST.reach, d: Math.hypot(b.x - headTmp.x, b.y - headTmp.y, b.z - headTmp.z) })
  }
  const night = lampNight()
  const hearthGain = HEARTH_LIGHT.gain * (HEARTH_LIGHT.day + (1 - HEARTH_LIGHT.day) * night)
  const far = lighting.uniforms.uHearthFar.value
  far.fill(0)
  if (townHearths) {
    townHearths.forEach((f, i) => {
      far[i] = hearthGain * FLICKER.mean
      const d = Math.hypot(f.x - headTmp.x, f.y - headTmp.y, f.z - headTmp.z)
      if (d >= HEARTH_LIGHT.on) return
      const near = Math.min(1, (HEARTH_LIGHT.on - d) / HEARTH_LIGHT.fade)
      torchSorted.push({ x: f.x, y: f.y, z: f.z, strength: hearthGain * near * flameFlicker(now, i * 2.1), reach: HEARTH_LIGHT.reach, d, hearth: i, near })
    })
  }
  if (breathTmp.length > 0) {
    const j = breathTmp[breathTmp.length >> 1]
    torchSorted.push({ x: j.x, y: j.y, z: j.z, strength: BREATH_LIGHT.strength * flameFlicker(now, 0), reach: BREATH_LIGHT.reach, d: Math.hypot(j.x - headTmp.x, j.y - headTmp.y, j.z - headTmp.z) })
  }
  torchSorted.sort((a, b) => a.d - b.d)
  const lit = torchSorted.slice(0, TORCHES)
  // Only a hearth that won a slot hands over; one crowded out by torches keeps its full baked glow.
  for (const t of lit) if (t.hearth !== undefined) far[t.hearth] *= 1 - t.near
  lighting.setTorches(lit)
}

/** A/X or Q on the gun in the hand: to safe, or armed with the next colour (flaregun.js pressSafety). */
function cycleFlareColor(key) {
  pressSafety(hands.holding(key))
  if (ambience) sound.play('uiPop', { bus: 'near', rate: 1.4, gain: 0.3 })
}

/** The flares peers shot or recalled since last frame, into the sky or back out of it; a shot or recall just made in her room is heard, as far off as it is, and a shot scares her cave's dreapers (the host's to decide). */
function drainFlares() {
  player.headPosition(headTmp)
  for (const a of netplay.flares) {
    const age = a[11] / 1000
    const f = fromWire(a.slice(0, 11))
    if (!flares.add(f, age) || age > 0.5 || f.room !== flares.room) continue
    dreapers.scare(f.ox, f.oy, f.oz)
    if (!ambience) continue
    const d = Math.hypot(f.ox - headTmp.x, f.oy - headTmp.y, f.oz - headTmp.z)
    if (d < FLARE_HEARD_M) sound.play('flaregun', { rate: FLARE_RATE * THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.9 * (1 - d / FLARE_HEARD_M) ** 2, at: { x: f.ox, y: f.oy, z: f.oz }, distance: d })
  }
  netplay.flares.length = 0
  for (const a of netplay.recalls) {
    const age = a[4] / 1000
    const [id, mx, my, mz] = recallFromWire(a.slice(0, 4))
    const f = flares.list.find((g) => g.id === id)
    if (!flares.recall(id, mx, my, mz, age) || age > 0.5 || f.room !== flares.room || !ambience) continue
    const d = Math.hypot(mx - headTmp.x, my - headTmp.y, mz - headTmp.z)
    if (d < FLARE_HEARD_M) sound.play('flaregunBack', { rate: FLARE_RATE * THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.9 * (1 - d / FLARE_HEARD_M) ** 2, at: { x: mx, y: my, z: mz }, distance: d })
  }
  netplay.recalls.length = 0
}

const trustsHer = (id) => trust.trusts(villagers.seed, id)
const befriended = []
let trustWelcomes = 0

/** The villagers she fed this frame trusting her, the room's trust, chalk and loot learned, and hers told to the relay -- all of it again when it welcomes her. */
function syncTrust() {
  befriended.length = 0
  if (villagers) {
    villagers.befriended(befriended)
    if (indoors && !indoors.town) indoors.residents.befriended(befriended)
    for (const id of befriended) if (trust.grant(villagers.seed, id)) console.log(`[v2] villager ${id} trusts her now: ${trust.count(villagers.seed, villagers.all.length)} of ${villagers.all.length}`)
  }
  trust.merge(netplay.trust)
  netplay.trust.length = 0
  if (netplay.welcomes !== trustWelcomes) { trustWelcomes = netplay.welcomes; trust.resend() }
  trust.flush((batch) => netplay.sendTrust(batch))
  chalk.merge(netplay.chalk)
  netplay.chalk.length = 0
  if (netplay.welcomes !== chalkWelcomes) { chalkWelcomes = netplay.welcomes; chalk.resend() }
  chalk.flush((batch) => netplay.sendChalk(batch))
  loot.merge(netplay.loot)
  if (netplay.loot.length > 0 && caveBuild !== null) {
    const mined = minedOf(caveBuild.sys.seed, caveBuild.veins)
    for (const v of caveBuild.veins) if (mined.has(v.id) && !caveBuild.room.mined.has(v.id) && GEMS.includes(v.kind)) { dreapers.gemTaken(v.x, v.y, v.z); rumpuses.gemTaken(v.x, v.y, v.z) }
    if (mined.size !== caveBuild.room.mined.size) caveBuild.room.setMined(mined)
  }
  if (netplay.loot.length > 0 && inCastle !== null) catchUpCastle(inCastle.site)
  netplay.loot.length = 0
  if (netplay.welcomes !== lootWelcomes) { lootWelcomes = netplay.welcomes; loot.resend() }
  loot.flush((batch) => netplay.sendLoot(batch))
  lasting.merge(netplay.lasting)
  netplay.lasting.length = 0
  if (netplay.welcomes !== lastingWelcomes) { lastingWelcomes = netplay.welcomes; lasting.resend() }
  lasting.flush((batch) => netplay.sendLasting(batch))
}
let lastingWelcomes = 0
let chalkWelcomes = 0
let lootWelcomes = 0

// A labyrinth's altar holds one gem by its rings, only the largest a diamond, and 20-60 coins; a roost's floor a hoard of 1-2 of HOARD and 30-80 coins; a castle's summit chest 2-3 of HOARD and 40-90 coins (design/42-valuables.md). Bit 0 is the coins. A castle's dungeon key is its bit 8, its dungeon chest's coins and gem bits 9 and 10, and bit 16 marks its door unlocked; ward i opened is bit 20 + i, runebook j spent bit 40 + j, and gift n taken from a giver bit 60 + n, n < 3 (design/46-castle-wards.md).
const RINGS_MOST = Math.round((LABYRINTH.radius[1] - LABYRINTH.centre) / LABYRINTH.pitch)
const ALTAR_GEMS = ['diamond', 'sapphire', 'ruby']
const HOARD = ['diamond', 'sapphire', 'ruby', 'firestone']

const DUNGEON_BITS = { key: 8, coins: 9, gem: 10, spare: 11, spares: 5, unlocked: 16 }
const WARD_BITS = { ward: 20, book: 40 }
const castleKey = (s) => Number(s.id.slice('castle'.length))

/** Built castle `site`'s wards opened and runebooks spent, as bitmasks off the loot ledger. */
function wardMasks(site) {
  const k = place('k', castleKey(site)), { wards, books } = castles.wardsOf(site.id)
  let open = 0, spent = 0
  for (let i = 0; i < wards; i++) if (loot.taken(k, WARD_BITS.ward + i)) open |= 1 << i
  for (let j = 0; j < books; j++) if (loot.taken(k, WARD_BITS.book + j)) spent |= 1 << j
  return { open, spent: spentBooks(open, spent), wards }
}

/** Built castle `site`'s wards `{ open, total, mask, spent }` off the loot ledger: how many are open, of how many, and which, and which runebooks are spent. */
function castleWards(site) {
  const m = wardMasks(site)
  let open = 0
  for (let i = 0; i < m.wards; i++) if (m.open & (1 << i)) open++
  return { open, total: m.wards, mask: m.open, spent: m.spent }
}

/** A ray from `origin` along unit `dir` onto a shut ward's gem in the castle she is in: the rune panel opens at it. */
function touchWard(origin, dir) {
  if (inCastle === null || runePanel.open) return false
  const g = castles.wardOn(origin, dir, DESK_CLICK_M * herScale())
  if (g === null) return false
  runePanel.show(g.i, g.at)
  runePanel.keep(handsHead(), herScale())
  updateQuestPointer()
  if (ambience) sound.play('uiOpen', { bus: 'near', rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.5 })
  return true
}

const STORAGE_CHEST_GLB = 'gen-props/storage-chest.glb'
const _chestRay = new THREE.Ray()
const _chestInv = new THREE.Matrix4()
const _chestHit = new THREE.Vector3()

/** The inn's storage chest for `room` set into its view's group, its GLB fitted to STORAGE_CHEST's box on the floor; null in a house without one. */
async function innChest(room, group) {
  const it = room.items.find((q) => q.kind === 'storage-chest')
  if (it === undefined) return null
  if (chestAsset === null) chestAsset = loadCritterGlb(STORAGE_CHEST_GLB, { origin: [0, 0, 0] }).then((asset) => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(asset.pos), 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(asset.nrm), 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(asset.uv), 2))
    geo.setIndex(asset.idx)
    geo.computeBoundingBox()
    const b = geo.boundingBox, S = STORAGE_CHEST
    // Its padlock faces +Z, the way a wall piece's yaw turns into the room.
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
    geo.scale((2 * S.hx) / (b.max.x - b.min.x), S.top / (b.max.y - b.min.y), (2 * S.hz) / (b.max.z - b.min.z))
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    return { geo, material: patchTool(new THREE.MeshLambertMaterial({ map: asset.map })) }
  })
  const { geo, material } = await chestAsset
  const mesh = new THREE.Mesh(geo, material)
  mesh.name = 'qa-storage-chest'
  mesh.position.set(it.x, it.y, it.z)
  mesh.rotation.y = it.yaw
  group.add(mesh)
  mesh.updateMatrixWorld(true)
  return mesh
}

/** A ray from `origin` along unit `dir` onto the storage chest of the inn she is in, within reach: the chest panel opens on it, in place of the menu. Not for a hand `key` that would stow what it holds. */
function openChest(key, origin, dir) {
  if (!indoors || indoors.chest === null || chestPanel.open || hands.wouldStow(key, handsHead())) return false
  const mesh = indoors.chest
  _chestInv.copy(mesh.matrixWorld).invert()
  _chestRay.set(origin, dir).applyMatrix4(_chestInv)
  if (_chestRay.intersectBox(mesh.geometry.boundingBox, _chestHit) === null) return false
  if (_chestHit.applyMatrix4(mesh.matrixWorld).distanceTo(origin) > DESK_CLICK_M * herScale()) return false
  // Ahead of the panel's painting: the menu sorts her backpack as it closes.
  if (questPanelGroup.visible) toggleQuestPanel()
  chestPanel.show(mesh.localToWorld(_chestHit.set(0, STORAGE_CHEST.top, 0)))
  chestPanel.seat(handsHead(), herScale())
  updateQuestPointer()
  if (ambience) sound.play('chestOpen', { bus: 'near', at: chestPanel.at, rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.8 })
  return true
}

function closeChest() {
  chestPanel.hide()
  updateQuestPointer()
  if (ambience) sound.play('chestClose', { bus: 'near', at: chestPanel.at, rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.8 })
}

/** A raycast `hit` pressed while the chest panel is open: true when it lands on the panel. */
function pressChest(hit) {
  const cell = chestPanel.cellAt(hit)
  if (cell === null) return false
  const key = pressKey()
  const r = chestPanel.press(cell, hands.holding(key), () => hands.put(key))
  if (r === 'close') closeChest()
  else if (r === 'moved') { paintBackpack(); playStow() }
  return true
}

/** Castle `site`, which she is in, to what the room's ledger now holds: wards someone else opened dissolve, their books fade, the
 * dungeon door opens, and a rune panel left open on a ward now open closes, so no second code is spent on it. */
function catchUpCastle(site) {
  const wm = wardMasks(site)
  castles.catchUp(wm.open, wm.spent, loot.taken(place('k', castleKey(site)), DUNGEON_BITS.unlocked))
  if (runePanel.open && wm.open & (1 << runePanel.ward)) runePanel.hide()
}

/** A press `hit` on the rune panel: whether it took it. Its third rune opens the ward on the first unspent runebook with that code,
 * or the ward bursts on her. */
function pressRunes(hit) {
  const r = runePanel.press(hit)
  if (r === null) return false
  if (r.picked && ambience) sound.play('uiPop', { bus: 'near', gain: 0.4 })
  if (r.code === null) return true
  const site = inCastle.site, k = place('k', castleKey(site))
  if (loot.taken(k, WARD_BITS.ward + r.ward)) { catchUpCastle(site); return true }
  const { spent } = wardMasks(site), j = castles.bookCodes().findIndex((c, j) => c.join() === r.code.join() && !(spent & (1 << j)))
  if (j < 0) {
    castles.failWard(r.ward)
    if (ambience) sound.play('wardCast', { bus: 'near', at: runePanel.gem, gain: 0.8 })
    harm(10, 'ward')
    return true
  }
  loot.take(k, WARD_BITS.ward + r.ward)
  loot.take(k, WARD_BITS.book + j)
  castles.openWard(r.ward, j)
  catchUpCastle(site)
  if (ambience) sound.play('wardUnlock', { bus: 'near', at: runePanel.gem, gain: 0.8 })
  return true
}

function layLoot() {
  if (castles) {
    for (const s of castles.built()) {
      const key = castleKey(s)
      const rand = mulberry32((SEED ^ Math.imul(key, 0xc2b2ae35)) >>> 0)
      const [x, y, z] = castles.chestOf(s.id), gems = 2 + Math.floor(rand() * 2)
      items.lay(place('k', key), 0, 'coin', x - 0.2, y, z, 40 + Math.floor(rand() * 51))
      for (let k = 1; k <= gems; k++) items.lay(place('k', key), k, HOARD[Math.floor(rand() * HOARD.length)], x + 0.1 * k, y, z + (k % 2 ? 0.08 : -0.08))
      const [kx, ky, kz] = castles.keyOf(s.id), [dx, dy, dz] = castles.dungeonChestOf(s.id)
      items.lay(place('k', key), DUNGEON_BITS.key, 'key', kx, ky + 0.01, kz)
      laySpareKey(place('k', key), kx, ky + 0.01, kz)
      items.lay(place('k', key), DUNGEON_BITS.coins, 'coin', dx - 0.2, dy, dz, 60 + Math.floor(rand() * 61))
      items.lay(place('k', key), DUNGEON_BITS.gem, HOARD[Math.floor(rand() * HOARD.length)], dx + 0.15, dy, dz)
    }
  }
  if (palisades) {
    for (const { site: s } of palisades.active.values()) {
      const key = (s.rx + 0x8000) * 0x10000 + (s.rz + 0x8000)
      const rand = mulberry32((SEED ^ Math.imul(key, 0x9e3779b1)) >>> 0)
      const maze = palisades.labyrinths.mazeOf(s), al = maze.altar
      const y = altarY(maze, (x, z) => height.heightAt(x, z)) + ALTAR.height
      const tier = RINGS_MOST - s.rings
      items.lay(place('l', key), 0, 'coin', al.x - al.uz * 0.2, y, al.z + al.ux * 0.2, 20 + Math.floor(rand() * 41))
      items.lay(place('l', key), 1, tier < ALTAR_GEMS.length ? ALTAR_GEMS[tier] : 'jade', al.x + al.ux * 0.22, y, al.z + al.uz * 0.22)
    }
  }
  if (roosts && dragons) {
    for (const r of roosts.sites(roostSites)) {
      const rand = mulberry32((SEED ^ Math.imul(r.key, 0x85ebca6b)) >>> 0)
      const at = (d) => {
        const a = rand() * Math.PI * 2, u = Math.cos(a) * d, v = Math.sin(a) * d
        return [r.x + u, r.y + r.gx * u + r.gz * v, r.z + v]
      }
      items.lay(place('r', r.key), 0, 'coin', ...at(1.1), 30 + Math.floor(rand() * 51))
      const gems = 1 + Math.floor(rand() * 2)
      for (let k = 1; k <= gems; k++) items.lay(place('r', r.key), k, HOARD[Math.floor(rand() * HOARD.length)], ...at(0.9 + 0.3 * k))
    }
    roostSites.length = 0
  }
  items.update(headTmp.x, headTmp.y, headTmp.z)
}
const roostSites = []

// A fallen dragon's 2-4 gems of HOARD strewn round where it fell, the same on every client: its place is the dragon and the time it fell.
function dropGems({ key, at, x, z }) {
  const id = keyHash(`${key}@${Math.round(at * 1000)}`) >>> 0
  const rand = mulberry32(id)
  const n = 2 + Math.floor(rand() * 3)
  for (let k = 0; k < n; k++) {
    const a = rand() * Math.PI * 2, r = 0.6 + rand() * 1.2
    const gx = x + Math.cos(a) * r, gz = z + Math.sin(a) * r
    items.lay(place('d', id), k, HOARD[Math.floor(rand() * HOARD.length)], gx, walk.heightAt(gx, gz), gz)
  }
}

function buildSettingsView() {
  const group = new THREE.Group()
  group.add(buildQuestPlate(QUEST_SETTINGS_BOTTOM))
  questSettingsGrid = buildQuestGrid({
    count: QUEST_SETTING_ROWS.length, cols: QUEST_SETTING_COLS,
    colW: QUEST_SETTING_W, gap: QUEST_SETTING_GAP, rowH: QUEST_SETTING_ROW_H, btnH: QUEST_SETTING_BTN_H, top: QUEST_SETTING_TOP,
    paint: (ctx, i, x, y, w, h) => paintQuestCell(ctx, x, y, w, h, questRowLabel(QUEST_SETTING_ROWS[i]), QUEST_SERIF(36)),
  })
  group.add(questSettingsGrid.mesh)
  return group
}

// Three side-by-side columns rather than one tall stack, so the view stays a
// comfortable height regardless of how many toggles it grows to. A fourth
// column would be the wrong fix for a longer list: at 2.8 m the three already
// subtend 51 degrees, and a fourth would put its outer edge where a Quest 2's
// lenses go soft.
function buildDebugView() {
  const group = new THREE.Group()
  group.add(buildQuestPlate(questDebugBottom()))

  const statsCanvas = questCanvasTexture(QUEST_STATS_W, QUEST_STATS_H)
  questStatsCanvas = statsCanvas.canvas
  questStatsCtx = statsCanvas.ctx
  questStatsTexture = statsCanvas.texture
  const stats = new THREE.Mesh(
    new THREE.PlaneGeometry(PANEL_W, QUEST_STATS_M),
    new THREE.MeshBasicMaterial({ map: questStatsTexture, toneMapped: false, side: THREE.DoubleSide })
  )
  stats.position.set(0, QUEST_STATS_Y, 0.02)
  group.add(stats)
  drawQuestStats([[['booting...', '#7f95b4']]])

  questDebugGrid = buildQuestGrid({
    count: QUEST_TOGGLE_ROWS.length, cols: QUEST_PANEL_COLS,
    colW: QUEST_PANEL_COL_W, gap: QUEST_PANEL_COL_GAP, rowH: QUEST_ROW_H, btnH: QUEST_BTN_H, top: QUEST_ROW_TOP,
    paint: (ctx, i, x, y, w, h) => paintQuestCell(ctx, x, y, w, h, questRowLabel(QUEST_TOGGLE_ROWS[i]), QUEST_MONO(26)),
  })
  group.add(questDebugGrid.mesh)
  return group
}

// What she needs to know, as bullets on one canvas plane, wrapped to the
// panel's width. Text past the plane's foot is clipped with a console warning;
// the fix is shorter copy or a taller QUEST_HELP_H, never smaller type.
// Intentionally vague. Previously this help panel had much more detailed information, but it was nearly all spoilers or self-evident things that offend the reader's intelligence.
const QUEST_HELP = [
  'You find yourself in a strange and wild land, full of secrets to explore and dragons to meet.',
]

function buildHelpView() {
  const group = new THREE.Group()
  group.add(buildQuestPlate(QUEST_HELP_BOTTOM))
  const w = Math.round(PANEL_W * QUEST_PX_PER_M)
  const h = Math.round(QUEST_HELP_H * QUEST_PX_PER_M)
  const { ctx, texture } = questCanvasTexture(w, h)
  const px = 30
  const lineH = Math.round(px * 1.45)
  const pad = 40
  const indent = 36
  setQuestFont(ctx, QUEST_SERIF(px, 'normal'))
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#e8dcc0'
  let y = pad + px / 2
  for (const item of QUEST_HELP) {
    ctx.fillText('\u2022', pad, y)
    let line = ''
    for (const word of item.split(' ')) {
      const next = line === '' ? word : `${line} ${word}`
      if (ctx.measureText(next).width > w - pad * 2 - indent && line !== '') {
        ctx.fillText(line, pad + indent, y)
        y += lineH
        line = word
      } else {
        line = next
      }
    }
    ctx.fillText(line, pad + indent, y)
    y += Math.round(lineH * 1.4)
  }
  if (y - lineH * 0.4 + px / 2 > h) console.warn(`the help text runs ${y - h}px past its ${h}px plane; the tail is clipped`)
  uploadQuestTexture(texture)
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, QUEST_HELP_H), questCanvasMaterial(texture))
  plane.position.set(0, QUEST_VIEW_TOP - QUEST_HELP_H / 2, 0.02)
  group.add(plane)
  return group
}

// Show one view, repaint the tab bar to say which, and re-list what the lasers
// may land on. Session memory only: a refresh opens on the backpack.
function setQuestView(view) {
  if (!QUEST_VIEWS.includes(view)) throw new Error(`the menu has no view ${view}`)
  questView = view
  for (const [name, group] of Object.entries(questViewGroups)) group.visible = name === view
  for (let i = 0; i < QUEST_VIEWS.length; i++) questTabs.repaint(i)
  questHitMeshes = [questTabs.mesh]
  if (view === 'backpack') questHitMeshes.push(questBackpackSlots.mesh)
  if (view === 'settings') questHitMeshes.push(questSettingsGrid.mesh)
  if (view === 'debug') questHitMeshes.push(questDebugGrid.mesh)
  // The stats are drawn only while the debug view is up, so catch them up now
  // rather than a quarter-second later.
  updateQuestStats()
}

function buildQuestPanel() {
  questPanelGroup = new THREE.Group()
  questPanelGroup.name = 'v2-quest-panel'
  scene.add(questPanelGroup)

  // BUILT HIDDEN, AND HIDDEN IS THE RESTING STATE. A dozen meshes and the
  // widest textures in the scene, all of it for a menu that is wanted for a few
  // seconds at a time. `visible = false` is the whole saving: three's
  // projectObject returns early on an invisible object and never descends, so
  // the group's children are not culled, not sorted, and not drawn, and their
  // triangles never reach the render list at all.
  questPanelGroup.visible = false
  // A menu floating over the lake is not land, and neither are the laser dots
  // below: none of it may reach the water's reflection.
  worldProbe.exclude(questPanelGroup)

  questTabs = buildQuestGrid({
    count: QUEST_VIEWS.length, cols: QUEST_VIEWS.length,
    colW: QUEST_TAB_W, gap: QUEST_PANEL_COL_GAP, rowH: QUEST_TAB_H, btnH: QUEST_TAB_H, top: QUEST_TAB_Y,
    paint: (ctx, i, x, y, w, h) => {
      const active = QUEST_VIEWS[i] === questView
      const label = QUEST_VIEWS[i][0].toUpperCase() + QUEST_VIEWS[i].slice(1)
      paintQuestCell(ctx, x, y, w, h, label, QUEST_SERIF(30), active ? '#2f5f95' : '#0f2038', active ? '#ffffff' : '#7f95b4')
    },
  })
  questPanelGroup.add(questTabs.mesh)

  questViewGroups = { backpack: buildBackpackView(), settings: buildSettingsView(), debug: buildDebugView(), help: buildHelpView() }
  chestPanel = new ChestPanel(scene, { backpack, chest }, { photograph: (slot, target, rect) => hands.photograph(renderer, slot, target, rect), upload: uploadQuestTexture })
  for (const group of Object.values(questViewGroups)) questPanelGroup.add(group)
  // THE MENU DRAWS OVER THE WORLD, never through it: opened in a cave or
  // against a hillside it would otherwise be cut by the terrain, and in the
  // headset a menu half inside a rock is unreadable. No depth test and a
  // render order past everything else -- so the panel's own layering, which
  // the depth buffer did along z, comes from the order instead: each mesh
  // after the one it sits in front of, by where its quads lie in the view
  // group (a grid's quads carry their z in the geometry, a plane in its
  // position). Every mesh is made transparent, since three draws the whole
  // opaque list before the transparent one whatever the order: an opaque
  // stats plane went under the plate and read through its 94%.
  questPanelGroup.traverse((o) => {
    if (!o.isMesh) return
    o.material.depthTest = false
    o.material.depthWrite = false
    o.material.transparent = true
    o.material.forceSinglePass = true
    o.geometry.computeBoundingBox()
    o.renderOrder = QUEST_PANEL_ORDER + Math.round((o.position.z + o.geometry.boundingBox.min.z) * 100)
  })
  setQuestView(questView)

  // THE POINTER IS TRANSPARENT LIKE THE MENU, or it never reaches it: three
  // draws the whole opaque list before the transparent one whatever the render
  // order, so an opaque dot went down first and the depth-test-off panel
  // painted over it. In the transparent list QUEST_POINTER_ORDER puts it last.
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xff3b3b, toneMapped: false, depthTest: false, depthWrite: false, transparent: true })
  )
  dot.visible = false
  dot.renderOrder = QUEST_POINTER_ORDER
  scene.add(dot)
  // A unit line up +Z under the pointing hand's grip: updateQuestPointer turns
  // it down the hand's ray, and scales it to the hit or the horizon. Drawn
  // over the world and the menu like the dot, so the beam reaches a menu that
  // stands through a wall.
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]),
    new THREE.LineBasicMaterial({ color: QUEST_POINTER_COLOR, toneMapped: false, depthTest: false, depthWrite: false, transparent: true })
  )
  line.visible = false
  line.renderOrder = QUEST_POINTER_ORDER
  worldProbe.exclude(dot, line)
  questPointer = { line, dot, hit: null }

  if (!ownHandBank) throw new Error('buildQuestPanel: the hand mesh is not loaded')
  for (const xrHand of xrHands) {
    const hand = ownHand(ownHandBank, xrHand.key)
    hand.visible = false
    // Drawn in heldLayer with what it holds, seated on its grip by placeHeld.
    hand.matrixAutoUpdate = false
    questHands.set(xrHand, hand)
    // The hand that pulls the trigger takes the pointer, and the press lands on
    // whatever THAT hand's ray is on -- re-cast now, so a pull on the hand that
    // was not pointing does not act on the other hand's hit.
    xrHand.onTrigger = () => {
      if (health.dead) {
        questPointerHand = xrHand
        updateQuestPointer()
        const choice = questPointer.hit === null ? undefined : questPointer.hit.object.userData.death
        if (choice !== undefined) reviveFrom(choice === 'load')
        return
      }
      if (vitalsHold()) return
      // With the menu open the trigger presses what the pointer is on; off the menu, and with it closed, the trigger is her hand: it takes, drops and stows (see hands.js), except that a flare gun held anywhere but the backpack fires.
      if (questPanelGroup.visible) {
        questPointerHand = xrHand
        updateQuestPointer()
        const act = questActionAt(questPointer.hit)
        if (act) { act(); return }
        if (questPanelBlocks(xrHand.aim())) return
      } else if (conversations !== null && conversations.open) {
        questPointerHand = xrHand
        updateQuestPointer()
        if (questPointer.hit !== null && conversations.press(questPointer.hit, handsHead())) return
      } else if (runePanel !== null && runePanel.open) {
        questPointerHand = xrHand
        updateQuestPointer()
        if (pressRunes(questPointer.hit)) return
      } else if (chestPanel.open) {
        questPointerHand = xrHand
        updateQuestPointer()
        if (pressChest(questPointer.hit)) return
      }
      if (!hands) return
      const key = xrHand.key
      if (archery.take(key, bowWorld)) return
      if (takeRung(key)) return
      if (hands.holding(key) === null && boats !== null && boats.takeHelm(key, gripAt(key), herScale())) { xrHand.pulse(...HOVER_PULSE); return }
      // A finger at a tamed strider's jowl takes its rein; on a friendly one's back, from its side, it puts her on it.
      const finger = hands.pointOf(key, new THREE.Vector3())
      if (takeRein((layer, tamed) => layer.leadableAt(finger, tamed), key)) return
      if (mountStrider((layer) => layer.mountableAt(finger, handsHead()))) return
      const { ray } = xrHand.aim()
      // Before whatever the thing in the hand does: a full hand opens the chest to put it away.
      if (openChest(key, ray.origin, ray.direction)) { questPointerHand = xrHand; return }
      if (pressChristmas(key, ray.origin, ray.direction)) return
      if (touchWard(ray.origin, ray.direction)) { questPointerHand = xrHand; return }
      if (pullRope(key, ray.origin, ray.direction)) return
      if (holdsGun(key) && !hands.wouldStow(key, handsHead())) fireFlare(key)
      else if (holdsFlint(key) && !hands.wouldStow(key, handsHead())) strikeFlint(key)
      // Chalk keeps to the hand: its trigger draws along the beam (stepChalk), and the grip lets it go.
      else if (hands.holding(key)?.kind === CHALK && !hands.wouldStow(key, handsHead())) return
      // A bow keeps to the hand too: the other hand's trigger works it (archery.js).
      else if (holdsBow(key) && !hands.wouldStow(key, handsHead())) return
      else {
        const empty = hands.holding(key) === null
        if (empty && knockDoor(key, ray.origin, ray.direction)) return
        let got = hands.press(key, handsHead())
        // A hand that reaches nothing presses along its pointer, so nothing asks her to bend or crouch (eye-level.js).
        if (got === null) got = reachAlong(key, ray.origin, ray.direction)
        if (got === 'pick') playPick()
      }
    }
  }

  // Flatscreen click support on a desktop, before entering XR. With the menu
  // open a click presses what is under the cursor, and one past the menu goes
  // on to the world: a click on the world reaches the desk hand down the
  // camera ray, to DESK_CLICK_M, for the first thing it can take (or hails
  // whomever it points at, or drops what the hand holds, or fires the flare gun it holds down the ray -- G drops that). With the mouse captured the ray is the view's
  // centre, since the cursor is not moving. A click is a press that moved
  // under DESK_CLICK_PX, so a drag-look never picks.
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let downX = 0
  let downY = 0
  renderer.domElement.addEventListener('pointerdown', (e) => {
    downX = e.clientX; downY = e.clientY
    if (e.button !== 0 || !hands || renderer.xr.isPresenting) return
    const cell = questPanelGroup === null ? null : hotBackpackCell()
    deskPress = { at: performance.now(), food: edible(hands.holding('desk')), fist: cell !== null && fistCell(cell.i) }
    if (deskPress.fist) pressCell(cell.i)
    deskBow = holdsBow('desk') && !vitalsHold() && !questPanelGroup.visible && !(conversations !== null && conversations.open) && !(runePanel !== null && runePanel.open) && !chestPanel.open
  })
  window.addEventListener('pointerup', (e) => {
    const press = e.button === 0 ? deskPress : null
    if (e.button === 0) deskPress = null
    // The press that drew the bow looses it (stepArchery), and is no click.
    if (renderer.xr.isPresenting || (e.button === 0 && deskBow)) return
    if (vitalsHold()) {
      if (e.button === 0 && e.target === renderer.domElement && Math.hypot(e.clientX - downX, e.clientY - downY) <= DESK_CLICK_PX) vitalsPress = true
      return
    }
    if (mouseCaptured()) pointer.set(0, 0)
    else pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
    raycaster.setFromCamera(pointer, camera)
    // THE VISIBILITY CHECK IS NOT BELT AND BRACES. Raycaster does not consult
    // `visible` -- it tests layers and then calls raycast() -- so a closed menu
    // is still fully clickable unless the caller says otherwise, and a stray
    // click on empty ground would toggle whatever button happened to be behind
    // it. Same reason the hover loop below bails, and why questHitMeshes lists
    // only the open view's grid.
    // A fistful's press was acted on as it went down.
    if (press !== null && press.fist) return
    if (questPanelGroup.visible) {
      const act = questActionAt(raycaster.intersectObjects(questHitMeshes)[0])
      if (act) act()
      if (act || questPanelBlocks(raycaster)) return
    } else if (conversations !== null && conversations.open) {
      const hit = raycaster.intersectObject(conversations.panel.mesh)[0]
      if (hit !== undefined && conversations.press(hit, handsHead())) return
    } else if (runePanel !== null && runePanel.open && pressRunes(raycaster.intersectObject(runePanel.mesh)[0] ?? null)) return
    else if (chestPanel.open && pressChest(raycaster.intersectObject(chestPanel.mesh)[0] ?? null)) return
    if (e.button !== 0 || e.target !== renderer.domElement || !ready || !hands) return
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > DESK_CLICK_PX) return
    if (press !== null && press.food && performance.now() - press.at >= DESK_EAT_PRESS_MS) return
    const reach = BED_REACH_M * herScale()
    const bed = sleep.state === 'awake' ? worldBeds().find((b) => b.free && (rayHitsBed(b, raycaster.ray.origin, raycaster.ray.direction) ?? Infinity) <= reach) : undefined
    if (bed) { lieDown(bed, false); return }
    if (openChest('desk', raycaster.ray.origin, raycaster.ray.direction)) return
    if (pressChristmas('desk', raycaster.ray.origin, raycaster.ray.direction)) return
    if (takeRein((layer, tamed) => layer.leadableOnRay(raycaster.ray.origin, raycaster.ray.direction, DESK_CLICK_M * herScale(), tamed), 'desk')) return
    if (mountStrider((layer) => layer.mountableOnRay(raycaster.ray.origin, raycaster.ray.direction, DESK_CLICK_M * herScale(), handsHead()))) return
    // An empty hand's click on a tamed pet of hers pets it.
    if (hands.holding('desk') === null && (wildlife.petAlong(raycaster.ray.origin, raycaster.ray.direction, DESK_CLICK_M * herScale()) || (wildStriders && wildStriders.loaded && wildStriders.petAlong(raycaster.ray.origin, raycaster.ray.direction, DESK_CLICK_M * herScale())))) return
    if (touchWard(raycaster.ray.origin, raycaster.ray.direction)) return
    // In the back half of a boat an empty hand's click takes the tiller, and the next lets it go.
    if (boats !== null && boats.helm === 'desk') { boats.letGo(); return }
    if (hands.holding('desk') === null && boats !== null && boats.takeHelmAft()) return
    if (pullRope('desk', raycaster.ray.origin, raycaster.ray.direction)) return
    if (holdsGun('desk')) fireFlare('desk', raycaster.ray.direction)
    else if (holdsFlint('desk') && !hands.wouldStow('desk', handsHead())) strikeFlint('desk')
    else if ((holdsStick('desk') || (holdsLantern('desk') && !hands.holding('desk').lit)) && flintInPack() && !hands.wouldStow('desk', handsHead()) && rayReach('desk', raycaster.ray.origin, raycaster.ray.direction).aim === null) strikeFlint('desk', true)
    else if (knockDoor('desk', raycaster.ray.origin, raycaster.ray.direction)) return
    else if (reachAlong('desk', raycaster.ray.origin, raycaster.ray.direction) === 'pick') playPick()
  })
}

/** Whether a hand's trigger is free to talk with: empty, or holding a thing the trigger does nothing with. */
function freeTrigger(key) {
  const rec = hands.holding(key)
  return rec === null || !(edible(rec) || rec.kind === FLINT || rec.kind === FLAREGUN || rec.kind === CHALK || rec.kind === BOW)
}

/** A press that is a Christmas thing's (christmas.js), nearer than whomever the ray points at. */
function pressChristmas(key, origin, dir) {
  return christmas !== null && cave === null && !hands.wouldStow(key, handsHead()) && christmas.press(key, origin, dir, rayReach(key, origin, dir).reach)
}

/** A press along a world ray, as Hands.pressRay: an empty hand takes what lies nearer than whomever the ray points at; failing that, a hand with no trigger of its own (freeTrigger) hails them. */
function reachAlong(key, origin, dir) {
  const { aim, reach } = rayReach(key, origin, dir)
  const got = hands.pressRay(key, origin, dir, reach, handsHead())
  if (got === null && aim !== null) conversations.hailAimed(aim.person)
  return got
}

/** How far a hand's press reaches down a ray: DESK_CLICK_M, or only to whomever a hand with a free trigger points at first (`aim`, else null). */
function rayReach(key, origin, dir) {
  const reach = DESK_CLICK_M * herScale()
  const aim = conversations === null || !freeTrigger(key) ? null : conversations.aimed(origin, dir, herScale())
  return { aim, reach: aim === null ? reach : Math.min(reach, aim.t) }
}

// What each empty headset hand's trigger would take glows (render/hover-glow.js), and the hand ticks as that changes from one thing to another. A ray's
// probe asks the sources near her (Hands.near) at each of a dozen points, so the hands take turns and a frame asks only HOVER_STEPS points of the one
// whose turn it is (Hands.aimedOver): a hand's answer is up to sixteen frames old.
const HOVER_STEPS = 2
// The tick: intensity and milliseconds, as short as the actuator will still feel.
const HOVER_PULSE = [0.5, 5]
const hoverGlow = new HoverGlow(xrHands.map((h) => h.key))
scene.add(...hoverGlow.objects)
worldProbe.exclude(...hoverGlow.objects)
const hovers = new Map(xrHands.map((h) => [h.key, { at: null }]))
// The probe under way, `{ xrHand, step }`, and whose turn is next.
let hoverProbe = null
let hoverTurn = 0
const _hoverEye = new THREE.Vector3()

/** Each frame: the hover glow and its tick, headset hands only, and none while a menu, a talk or the runes take the pointer. Its laps are parts of one stage, `hover` (spikes.js). */
function stepHover() {
  const open = !renderer.xr.isPresenting || hands === null || health.dead || vitalsHold() || (questPanelGroup !== null && questPanelGroup.visible) || (conversations !== null && conversations.open) || (runePanel !== null && runePanel.open) || (chestPanel !== null && chestPanel.open)
  camera.getWorldPosition(_hoverEye)
  hoverGlow.update(performance.now() / 1000)
  const idle = (xrHand) => open || !xrHand.connected || hands.holding(xrHand.key) !== null
  if (hoverProbe !== null && idle(hoverProbe.xrHand)) hoverProbe = null
  const near = xrHands.every(idle) ? null : hands.near(handsHead(), performance.now() / 1000)
  spikes.lap('hover: near')
  for (let i = 0; i < xrHands.length && hoverProbe === null; i++) {
    const xrHand = xrHands[hoverTurn]
    hoverTurn = (hoverTurn + 1) % xrHands.length
    if (idle(xrHand)) continue
    const { ray } = xrHand.aim()
    hoverProbe = { xrHand, step: hands.aimedOver(xrHand.key, ray.origin, ray.direction, rayReach(xrHand.key, ray.origin, ray.direction).reach, near) }
  }
  spikes.lap('hover: talk')
  if (hoverProbe !== null) {
    const at = hoverProbe.step(HOVER_STEPS)
    if (at !== undefined) {
      const h = hovers.get(hoverProbe.xrHand.key)
      if (at !== null && (h.at === null || !sameThing(h.at, at))) hoverProbe.xrHand.pulse(...HOVER_PULSE)
      h.at = at
      hoverProbe = null
    }
  }
  spikes.lap('hover: ray')
  for (const xrHand of xrHands) {
    const h = hovers.get(xrHand.key)
    const atHelm = !idle(xrHand) && boats !== null && boats.helmAt(gripAt(xrHand.key), herScale())
    if (atHelm && !h.helm) xrHand.pulse(...HOVER_PULSE)
    h.helm = atHelm
    if (idle(xrHand)) h.at = null
    if (h.at === null) hoverGlow.hide(xrHand.key)
    else hoverGlow.show(xrHand.key, h.at.hit.x, h.at.hit.y, h.at.hit.z, h.at.hit.size, _hoverEye)
  }
  spikes.lap('hover: glow')
}

// The "Drop?" dials (render/drop-dial.js), one a hand, standing in the world but drawn over it and the menu and under the pointer; her hands and what they hold draw over one (placeHeld).
const dropDials = new DropDials([...xrHands.map((h) => h.key), 'desk'], paintDropDial(), QUEST_POINTER_ORDER - 2)
scene.add(dropDials.group)
worldProbe.exclude(dropDials.group)
// The buzz as a full dial lets go: intensity and milliseconds.
const DROP_PULSE = [0.8, 150]
const dropRay = { origin: new THREE.Vector3(), dir: new THREE.Vector3() }
const dropEye = new THREE.Vector3()

/** The dial's face: a brown disc, the ring's dark track round it, and the question. */
function paintDropDial() {
  const px = Math.round(DIAL.across * QUEST_PX_PER_M)
  const { ctx, texture } = questCanvasTexture(px, px)
  const c = px / 2
  ctx.beginPath()
  ctx.arc(c, c, c - 2, 0, 2 * Math.PI)
  ctx.fillStyle = '#3d2a17'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#8a6234'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(c, c, (c * (RING[0] + RING[1])) / 2, 0, 2 * Math.PI)
  ctx.lineWidth = c * (RING[1] - RING[0])
  ctx.strokeStyle = '#22160b'
  ctx.stroke()
  setQuestFont(ctx, QUEST_SERIF(52))
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffe9c0'
  ctx.fillText('Drop?', c, c)
  uploadQuestTexture(texture)
  return texture
}

// How far off a tame red-nosed stag sees a small tree.
const SMALL_TREE_M = 300
const _hand = new THREE.Vector3()
const _block = {}
const townDoors = (t) => townPlan.towns[t].buildings.map((_, i) => ({ key: `${t}:${i}`, t, i, ...townDoor(t, i) }))

/** What christmas.js asks of the room. */
function christmasWorld() {
  const toWorld = (name, { at = null, gain = 1, rate = 1, reach = 40, delay = 0 } = {}) => {
    if (!ambience) return
    if (delay > 0) { setTimeout(() => toWorld(name, { at, gain, rate, reach }), delay * 1000); return }
    if (at === null) { sound.play(name, { bus: 'near', gain, rate }); return }
    const d = Math.hypot(at.x - headTmp.x, at.y - headTmp.y, at.z - headTmp.z)
    if (d < reach) sound.play(name, { at: { x: at.x, y: at.y, z: at.z }, gain: gain * (1 - d / reach) ** 2, rate, distance: d, echo: reach > 100 ? 0.6 : 0 })
  }
  const hemiPatch = (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey })
  return {
    scene, store: lasting, items, cards: litterCards, renderer, trees, textures: propTextures, wildlife, snowmen, hands, townsfolk, townDoor,
    towns: townPlan ? townPlan.towns : [],
    stick: STICK, stickTip: STICK_TIP, peers: netplay.peers, harm,
    patch: hemiPatch,
    patchTree: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey, torchFlat: true, liftAlbedo: TREE_LIFT }),
    patchRope: (m) => lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-rope', torchFlat: true }),
    groundAt: (x, z) => height.heightAt(x, z),
    snowAt: (x, z) => height.heightAt(x, z) > height.snowLineAt(x, z),
    topAt: (x, z, y) => outdoorWalk().heightAt(x, z, y),
    wallAt: (x, z, y) => { const on = outdoorWalk(); return on.crossed(x, z, y + on.reach, y + on.height) },
    stemAt: (x, z, pad) => outdoorWalk().obstacleAt(x, z, _block, null, pad) !== null,
    me: () => netplay.id ?? 'solo',
    seconds: () => clock.seconds,
    head: handsHead,
    feet: () => player.originPosition(),
    handAt: (key) => hands.pointOf(key, _hand),
    handKeys: () => (renderer.xr.isPresenting ? ['left', 'right'] : ['desk']),
    before: () => { const h = handsHead(); return [h.x - Math.sin(h.yaw) * 0.5, h.y - 0.4, h.z - Math.cos(h.yaw) * 0.5, 0, 0, 0] },
    doorsNear: () => {
      if (townsfolk === null) return []
      const feet = player.originPosition()
      return [...townsfolk.alive.keys()].filter((t) => Math.hypot(feet.x - townPlan.towns[t].x, feet.z - townPlan.towns[t].z) < townPlan.towns[t].radius + 10).flatMap(townDoors)
    },
    doorCount: (t) => townPlan.towns[t].buildings.length,
    play: toWorld,
    loop: (name) => (ambience ? sound.loop(name, { directional: true, gain: [0.8, 1] }) : null),
    unloop: (voice) => sound.unloop(voice),
    pulse: questPulse,
    bestow: bestow,
    remark: (kind, t, id, roll, vars) => { if (conversations !== null) conversations.yuleRemark(kind, t, id, handsHead(), roll, vars) },
  }
}

/** The walk outdoors, whatever roof she is under. */
const outdoorWalk = () => (indoors ? indoors.outside : inCastle ? inCastle.outside : cave !== null ? cave.outside : walk)

/** One of `kind` to her: into a hand free or already holding some (not `busy`), else the backpack. False with no room for it. */
function bestow(busy, kind) {
  const keys = (renderer.xr.isPresenting ? ['left', 'right'] : ['desk']).filter((k) => k !== busy)
  const some = SMALL.includes(kind) ? keys.find((k) => hands.holding(k)?.kind === kind) : undefined
  const free = keys.find((k) => hands.holding(k) === null)
  if (some !== undefined) { hands.holding(some).count++; hands.rehold(some) }
  else if (free !== undefined && items.dress({ kind }) !== null) hands.give(free, items.slot(kind), handsHead())
  else if (!pack.add(kind)) return false
  playPick()
  return true
}

/** The light on a small unlit thing: the sky's and a part of the sun's, linear RGB. */
const smallLight = new THREE.Color()
const skyOnSmall = () => {
  const h = hemi.intensity / Math.PI, s = (0.35 * sun.intensity) / Math.PI
  return smallLight.setRGB(hemi.color.r * h + sun.color.r * s, hemi.color.g * h + sun.color.g * s, hemi.color.b * h + sun.color.b * s)
}

/** Every lit torch there is (no lantern), for its smoke. */
const smokers = () => litTipList.filter((t) => t.rec.kind !== LANTERN).map((t) => ({ key: `${t.hand ?? ''}:${t.id ?? ''}`, x: t.x, y: t.y, z: t.z }))

const christmasHand = {
  torches: herTorches,
  rayOf: pointRay,
  holding: (key) => key === 'desk' || (renderer.xr.isPresenting && christmasSt[key].buttons.TRIGGER.pressed),
}
let christmasSt = null

/** Where a hand points, in the world: a controller's ray, or the middle of the desktop's view. */
function pointRay(key) {
  const xrHand = xrHands.find((h) => h.key === key)
  if (xrHand) {
    const { origin, direction } = xrHand.aim().ray
    dropRay.origin.copy(origin)
    dropRay.dir.copy(direction)
  } else {
    camera.getWorldPosition(dropRay.origin)
    camera.getWorldDirection(dropRay.dir)
  }
  return dropRay
}

/** A headset's grip or the desktop's key closing on what a hand holds: dropped at once, a whole fistful, or the dial opened for a thing she would miss. */
function askDrop(key) {
  const rec = hands.holding(key)
  if (rec === null) return
  if (christmas !== null && cave === null) {
    const { origin, dir } = pointRay(key)
    if (christmas.drop(key, origin, dir)) return
  }
  if (!dropNeedsHold(rec)) { hands.drop(key, handsHead()); return }
  const { origin, dir } = pointRay(key)
  dropDials.open(key, rec, origin, dir, camera.getWorldPosition(dropEye), herScale())
}

/** Each frame, whatever else has her: the dials filled, let go of or shrinking away. */
function stepDropDials(dt, st) {
  const xr = renderer.xr.isPresenting
  const off = hands === null || vitalsHold()
  const step = (key, pressed) => {
    const { origin, dir } = pointRay(key)
    return dropDials.step(key, dt, !off && pressed && hands.holding(key) === dropDials.asking(key), origin, dir)
  }
  for (const xrHand of xrHands) {
    if (!step(xrHand.key, xr && xrHand.connected && st[xrHand.key].buttons.GRIP.pressed)) continue
    xrHand.pulse(...DROP_PULSE)
    hands.drop(xrHand.key, handsHead())
  }
  if (step('desk', !xr && on('drop'))) hands.drop('desk', handsHead())
}

// Whether a ray lands anywhere on the open menu -- a button or the plate
// between them -- so a press there ends at the menu and only one past it
// reaches the world. The hidden views' plates are skipped by hand, since
// Raycaster does not consult `visible`.
function questPanelBlocks(raycaster) {
  return raycaster.intersectObjects(questPanelGroup.children.filter((c) => c.visible), true).length > 0
}

// What pressing on a raycast hit does, or null for a hit on nothing pressable.
// Each grid answers only for its own mesh, so the three cannot shadow each other.
function questActionAt(hit) {
  if (!hit) return null
  const t = questTabs.indexAt(hit)
  if (t >= 0) return () => setQuestView(QUEST_VIEWS[t])
  const cell = questBackpackSlots.cellAt(hit)
  if (cell !== null) return () => pressCell(cell.i)
  const s = questSettingsGrid.indexAt(hit)
  if (s >= 0) return () => activateQuestButton(QUEST_SETTING_ROWS[s].key)
  const d = questDebugGrid.indexAt(hit)
  if (d >= 0) return () => activateQuestButton(QUEST_TOGGLE_ROWS[d].key)
  return null
}

// The hand the pointer comes off: the last one pressed, or failing a controller
// on it the other one, the right first when nothing has been pressed yet.
function questPointerXrHand() {
  const order = questPointerHand === leftHand ? [leftHand, rightHand] : [rightHand, leftHand]
  for (const h of order) if (h.connected) return h
  return null
}

function updateQuestPointer() {
  // Dead in the headset, the pointer is for the death card's buttons alone, and drawn over its black.
  const dying = vitalsHud !== null && vitalsHud.deathTargets.length > 0
  // With the menu closed, an open conversation's grid takes the pointer.
  const talking = !questPanelGroup.visible && conversations !== null && conversations.open
  const warding = !questPanelGroup.visible && !talking && runePanel !== null && runePanel.open
  const storing = !questPanelGroup.visible && !talking && !warding && chestPanel !== null && chestPanel.open
  const open = questPanelGroup.visible || dying || talking || warding || storing
  const p = questPointer
  const xrHand = open ? questPointerXrHand() : null
  if (!xrHand) {
    p.hit = null
    p.line.visible = false
    p.dot.visible = false
    return
  }
  const hit = xrHand.aim().intersectObjects(dying ? vitalsHud.deathTargets : talking ? [conversations.panel.mesh] : warding ? [runePanel.mesh] : storing ? [chestPanel.mesh] : questHitMeshes)[0] || null
  p.hit = hit
  p.line.renderOrder = p.dot.renderOrder = dying ? vitalsHud.pointerOrder : QUEST_POINTER_ORDER
  if (p.line.parent !== xrHand.grip) xrHand.grip.add(p.line)
  p.line.visible = true
  p.line.position.copy(xrHand.rayOrigin)
  p.line.quaternion.setFromUnitVectors(Z_AXIS, xrHand.rayDirection)
  // The line hangs under the rig, so a world distance is its length over her scale; the dot stands in the world at her scale.
  p.line.scale.z = (hit ? hit.distance : QUEST_POINTER_FAR) / herScale()
  p.dot.visible = !!hit
  if (hit) {
    p.dot.position.copy(hit.point)
    p.dot.scale.setScalar(herScale())
  }
}

const questPanelFwd = new THREE.Vector3()
const questPanelEye = new THREE.Vector3()
const questTempQuat = new THREE.Quaternion()
function questPanelDesiredPosition(out) {
  camera.getWorldQuaternion(questTempQuat)
  questPanelFwd.set(0, 0, -1).applyQuaternion(questTempQuat)
  questPanelFwd.y = 0
  if (questPanelFwd.lengthSq() < 1e-6) questPanelFwd.set(0, 0, -1)
  questPanelFwd.normalize()
  // At 2.2 m the 2.7 m panel subtends about 64 degrees, so the outer columns
  // sit out where a Quest 2's lenses go soft and you have to turn your head to
  // read them. In her metres: the panel is drawn at her scale and stands off her by it.
  const dist = 2.8 * herScale()
  out.x = rig.position.x + questPanelFwd.x * dist
  out.z = rig.position.z + questPanelFwd.z * dist

  // HER EYE, NOT THE GROUND. The panel draws over the terrain (buildQuestPanel
  // turns its depth test off), so the hillside under it is no concern: it sits
  // at the same height in view wherever she opens it, walking or flying. The
  // origin a hand above the eye puts the tab bar about 20 degrees up and the
  // debug grid's rows across the eye line.
  out.y = camera.getWorldPosition(questPanelEye).y + 0.1 * herScale()
  return out
}

/**
 * Put the panel in front of her, and leave it there.
 *
 * THE PANEL IS WORLD-FURNITURE, NOT A HUD. It used to re-seat itself every five
 * seconds to follow her, and that reads terrible for a reason worth writing
 * down: a surface that teleports on a timer has no physical explanation, so the
 * eye reads it as the world breaking rather than as a menu. Anything that must
 * follow the head belongs PARENTED to the camera, where it moves continuously
 * and is visibly attached; anything that does not belongs in the world, at rest.
 * This is the second kind, so it is placed on demand -- when it opens, and when
 * something moves the floor under it -- and never on a clock.
 *
 * A no-op while the menu is closed, on purpose: opening always places it fresh,
 * so re-seating something nobody can see is work with no observer.
 */
function placeQuestPanel() {
  if (!questPanelGroup || !questPanelGroup.visible) return
  questPanelDesiredPosition(questPanelGroup.position)
  questPanelGroup.scale.setScalar(herScale())
  questPanelGroup.lookAt(rig.position.x, questPanelGroup.position.y, rig.position.z)
}

// How far she may walk from the open menu before it closes behind her, at her
// full size: it is world-furniture, so she can leave it, and this is what
// stops it standing on a hillside two valleys back.
const QUEST_PANEL_LEAVE_M = 5

/**
 * B / Y, or Tab: open the menu here, or close it.
 *
 * This used to be "recall", which only ever moved the panel -- so the menu was
 * always in the world and the button just decided where. It is a MENU SCREEN
 * now: closed is the resting state, opening seats it at wherever she is
 * standing at that moment, and pressing again takes it away rather than
 * teleporting it to her feet.
 *
 * The saving is the point. A dozen meshes and the widest canvas textures in
 * the scene were being drawn every frame of a session in which the menu is
 * looked at for a few seconds -- and in VR both eyes pay. Hidden, three's
 * projectObject skips the whole subtree.
 */
function toggleQuestPanel() {
  if (!questPanelGroup) return
  const open = !questPanelGroup.visible
  if (open && chestPanel !== null && chestPanel.open) closeChest()
  questPanelGroup.visible = open
  // Placed AFTER the flag, not before: placeQuestPanel bails on a closed menu,
  // so seating it first would seat nothing.
  placeQuestPanel()
  // Each way has a voice, at half gain -- a bag beside her, not a call across
  // the valley -- on the same random pitch as every other one-shot. `ambience`
  // stands for the clips having loaded; before the context is unlocked play()
  // is a no-op.
  if (open) { if (ambience) sound.play('uiOpen', { bus: 'near', rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.5 }) } else playStow()
  // The stats are drawn only while the debug view is up, and a slot whose
  // source had not landed its asset when it was filled is photographed now.
  if (open) { updateQuestStats(); paintBackpack() } else sortPack(backpack)
  // Either way the pointer and the dot follow the menu's state this frame rather than next: a red dot hanging in
  // mid air pointing at a menu that is no longer there reads as a bug.
  updateQuestPointer()
}

const menuNdc = new THREE.Vector2()
const menuRay = new THREE.Raycaster()

/** The backpack cell pointed at: by the beam in the headset, by the cursor (or the crosshair, with the mouse captured) on a desktop. */
function hotBackpackCell() {
  if (!questPanelGroup.visible) return null
  if (renderer.xr.isPresenting) return questBackpackSlots.cellAt(questPointer.hit)
  if (mouseCaptured()) menuNdc.set(0, 0)
  else if (cursorNdc.seen) menuNdc.set(cursorNdc.x, cursorNdc.y)
  else return null
  menuRay.setFromCamera(menuNdc, camera)
  return questBackpackSlots.cellAt(menuRay.intersectObjects(questHitMeshes)[0])
}

function updateQuestPanel(dt) {
  if (questPanelGroup.visible) {
    const dx = rig.position.x - questPanelGroup.position.x
    const dz = rig.position.z - questPanelGroup.position.z
    const leave = QUEST_PANEL_LEAVE_M * herScale()
    if (dx * dx + dz * dz > leave * leave) toggleQuestPanel()
  }
  updateQuestPointer()
  const hot = hotBackpackCell()
  questBackpackSlots.step(dt, hot)
  fistful.step(dt, renderer.xr.isPresenting ? xrHands.some((h) => h.key === pressKey() && h.triggerWas) : deskPress !== null, hot === null ? null : hot.i)
}

// WHETHER BatchedMesh IS ONE DRAW CALL OR N OF THEM, which is a property of the
// DRIVER and not of anything in this repo, so it can only be read on device.
//
// A BatchedMesh submits through `renderMultiDraw`, which needs WEBGL_multi_draw.
// Without the extension three falls back (WebGLRenderer, `if ( ! extensions.get(
// 'WEBGL_multi_draw' ) )`) to a loop that sets the `_gl_DrawID` uniform and
// issues one drawElements PER VISIBLE INSTANCE -- so a 21,000-instance grass bed
// becomes 21,000 uniform writes and 21,000 draw calls per eye per frame, while
// `renderer.info.render.calls` still reports 1. That is exactly the signature the
// grass toggle produces: framerate collapses, triangles and calls stay flat, and
// standing still does not help.
//
// IT READS YES ON THE QUEST, so that fallback is not what is happening and the
// row is now here to keep the answer visible rather than to find it. What it
// does NOT settle is whether the driver's multi-draw is a hardware path or its
// own loop over the same 21,000 descriptors, and there is no extension to ask.
// The headset A/B answered that by elimination: the same bed as an InstancedMesh
// ran 50-60 fps at three times the triangles, so whatever the driver does with a
// multi-draw here, it is not free. See THE ARENA in render/grass.js.
//
// Memoised on first read rather than answered at module scope, because `renderer`
// is not built until boot() runs and the answer never changes after it is.
let multiDraw = null
function hasMultiDraw() {
  if (multiDraw === null) multiDraw = renderer.extensions.has('WEBGL_multi_draw')
  return multiDraw
}

// Short forms, because the panel is 2.7 m wide read from 2.8 m away and a raw
// 1043968 is a number nobody in a headset is going to parse.
function kilo(n) {
  if (n === null || n === undefined) return '-'
  if (n < 1000) return String(Math.round(n))
  if (n < 1e6) return `${(n / 1e3).toFixed(n < 1e4 ? 1 : 0)}k`
  return `${(n / 1e6).toFixed(2)}M`
}

/**
 * The menu's stats block.
 *
 * WHY EACH LINE IS HERE rather than "everything renderer.info has": the panel
 * exists to tell one failure mode from another in a headset with no console.
 *   1. fps reads `now→5s avg` with `LOW` beside it, the worst single frame of
 *      those five seconds. Three numbers and not one because "is this stable"
 *      is a question about a window: the mean says where the frame sits and the
 *      low says whether the mean is hiding a stutter inside it. `tris`/`calls`
 *      supposed to explain it. When fps collapses while both of those stay flat
 *      -- which is what the grass toggle actually does -- the cost is CPU-side,
 *      and that alone rules out "too many triangles" without a second test.
 *      MDRAW was the first suspect that test left standing -- `calls` counts a
 *      BatchedMesh as one, and without WEBGL_multi_draw it is one per instance --
 *      and it reads yes, so the row is now a standing answer rather than an open
 *      question. See hasMultiDraw above.
 *   2. geometries/textures/programs catch the other shape of the same bug: a
 *      count that climbs while nothing is being created is a per-frame
 *      allocation, and it is the reason the stats canvas above is reused.
 *   3. per-layer instances, triangles and ms are not here: the ambient traces
 *      record them while she plays (traceLayers, ambient-trace.js), and the
 *      `ambient` line says whether those uploads are landing.
 *   4. the input line is a DIAGNOSTIC, not a stat. If locomotion is dead, the
 *      first question is whether the gamepads are even being seen, and there is
 *      no other way to ask it on-device.
 */
function updateQuestStats() {
  if (!questStatsTexture || !ready) return
  // Nothing to read unless the debug view is up, and this is not free: it
  // measures and lays out rows of canvas text and then sets needsUpdate,
  // which re-uploads a 1536-wide texture. Measuring the frame is not worth
  // spending the frame on. It redraws on the frame the view opens, so the
  // numbers are current the instant they are visible.
  if (!questPanelGroup.visible || questView !== 'debug') return
  const info = renderer.info
  const amb = ambientTrace.status()
  const fps = avgMs > 0 ? 1000 / avgMs : 0
  const fps5 = avgMs5 > 0 ? 1000 / avgMs5 : 0
  const low5 = worstMs5 > 0 ? 1000 / worstMs5 : 0
  const rate = (v) => (v >= 65 ? '#8fd48f' : v >= 45 ? '#ffd27a' : '#ff6b6b')
  const fpsColor = rate(fps)
  const inp = input.state
  const la = inp.left.axes
  const ra = inp.right.axes
  // Ground range under the MOUSE, and only on the flat screen: in the headset
  // there is no cursor to measure from, and cursorPick raymarches the height
  // field and then walks every scatter's instance arrays -- exactly the CPU
  // time this panel exists to hunt down. `null` here is what keeps it off the
  // row rather than a dash the wearer has to learn to ignore.
  const cursor = renderer.xr.isPresenting ? null : cursorPick()
  drawQuestStats([
    [
      ['FPS ', '#7f95b4'], [`${fps.toFixed(0)}→${fps5.toFixed(0)}`.padEnd(7), fpsColor],
      // The worst single frame in the same five seconds. A mean that holds while
      // this sits twenty below it is a stutter, not a stable frame.
      ['LOW ', '#7f95b4'], [low5.toFixed(0).padEnd(4), rate(low5)],
      ['MS ', '#7f95b4'], [avgMs.toFixed(1).padEnd(6), fpsColor],
      ['TRIS ', '#7f95b4'], [kilo(mainRender.triangles).padEnd(7), '#7fd7ff'],
      ['CALLS ', '#7f95b4'], [String(mainRender.calls).padEnd(5), '#ff9a7a'],
      // Metres to the ground under the cursor, the only ruler this view has,
      // and the world point it lands on. `-` is the ray reaching the horizon,
      // not a failure. QUEST_STATS_W is sized to this row.
      ...(cursor
        ? [
            ['CURSOR ', '#7f95b4'], [(cursor.dist === null ? '-' : `${cursor.dist.toFixed(1)}m`).padEnd(7), '#ff6b6b'],
            ['AT ', '#7f95b4'],
            [
              cursor.at === null
                ? '-'
                : `${cursor.at.x.toFixed(0)} ${cursor.at.y.toFixed(0)} ${cursor.at.z.toFixed(0)}`,
              '#ff6b6b',
            ],
          ]
        : []),
    ],
    [
      ['GEO ', '#7f95b4'], [String(info.memory.geometries).padEnd(6), '#b39ddb'],
      ['TEX ', '#7f95b4'], [String(info.memory.textures).padEnd(6), '#b39ddb'],
      ['PROG ', '#7f95b4'], [String(renderer.info.programs?.length ?? 0).padEnd(5), '#b39ddb'],
      ['MDRAW ', '#7f95b4'], [(hasMultiDraw() ? 'yes' : 'NO').padEnd(4), hasMultiDraw() ? '#8fd48f' : '#ff6b6b'],
      // Main-thread ms of the frame's MS: see cpuTime.
      ['JS ', '#7f95b4'], [cpuTime.jsMs.toFixed(1).padEnd(6), '#ffd27a'],
      ['REND ', '#7f95b4'], [cpuTime.renderMs.toFixed(1).padEnd(6), '#ffd27a'],
      ['FB ', '#7f95b4'], [String(FB_SCALE), FB_SCALE === 1 ? '#cfe3ff' : '#ffd27a'],
    ],
    // Per-layer instances, triangles and ms go to the ambient traces (traceLayers), not here.
    [
      ['ambient ', '#7f95b4'], [`${amb.saved} saved`.padEnd(10), '#8fd48f'],
      [`${amb.failed} failed`.padEnd(10), amb.failed > 0 ? '#ff6b6b' : '#5c6b7d'],
      [amb.env.padEnd(22), '#cfe3ff'],
      ...(amb.error ? [[amb.error.slice(0, 40), '#ff6b6b']] : []),
    ],
    [
      ['flat ', '#7f95b4'], [(height.flatY === null ? 'off' : `${height.flatY.toFixed(0)}m`).padEnd(6), '#8fd48f'],
      ['mode ', '#7f95b4'], [(player.flying ? 'fly' : questToggles.teleport ? 'teleport' : 'walk').padEnd(10), '#8fd48f'],
      // What each dragon is doing (the hunt's states), and how many carry a stag.
      ...(animalOn('dragons') && dragons && dragons.loaded
        ? [
            ['dragons ', '#7f95b4'], [Object.entries(dragons.stats.states).map(([s, n]) => `${s} ${n}`).join(' ').padEnd(20), '#cfe3ff'],
            ['carrying ', '#7f95b4'], [String(dragons.stats.carrying).padEnd(2), '#8fd48f'],
          ]
        : []),
    ],
    [
      ['pads ', '#7f95b4'], [String(inp.connected).padEnd(3), inp.connected > 0 ? '#8fd48f' : '#ff6b6b'],
      ['L ', '#7f95b4'], [`${la[0].toFixed(2)},${la[1].toFixed(2)}`.padEnd(12), '#cfe3ff'],
      ['R ', '#7f95b4'], [`${ra[0].toFixed(2)},${ra[1].toFixed(2)}`.padEnd(12), '#cfe3ff'],
      [questInputSource.padEnd(7), '#7f95b4'],
      // The two numbers the submersion rule compares, which the view cannot be
      // trusted for. EYE is the head above the rig's feet: on the headset that is
      // the pose the floor calibration reports, and a standing wearer reading
      // anything but their own eye height has found the bug. WATER is signed
      // metres from the eye to the surface over it, negative under, `-` on dry
      // ground.
      ['EYE ', '#7f95b4'], [`${(eyeY - player.originPosition().y).toFixed(2)}`.padEnd(6), '#cfe3ff'],
      ['WATER ', '#7f95b4'], [(waterY === null ? '-' : (eyeY - waterY).toFixed(2)).padEnd(6), submerged ? '#7fd7ff' : '#cfe3ff'],
    ],
    // Her body as a peer draws it, off the body double (avatar-rig.js): `wear` the eye height it measured of her, `own` the
    // villager's standing eyes at its own size, `fit` the scale between them (amber when clamped), then what the pose still
    // takes up -- the neck's stretch, the hips' crouch and the waist's lean. A standing wearer should read about 0 on all three.
    bodyRow(peerAvatars.double?.body),
  ])
}

function bodyRow(body) {
  if (!body) return [['body ', '#7f95b4'], ['show the body double'.padEnd(20), '#5c6b7d']]
  const clamped = body.fitTo() === FIT_MIN || body.fitTo() === FIT_MAX
  return [
    ['body wear ', '#7f95b4'], [(Number.isNaN(body.wearerEye) ? '-' : body.wearerEye.toFixed(2)).padEnd(5), '#cfe3ff'],
    ['own ', '#7f95b4'], [(EYE_LINE * body.height * body.kOwn).toFixed(2).padEnd(5), '#cfe3ff'],
    ['fit ', '#7f95b4'], [body.fit.toFixed(2).padEnd(5), clamped ? '#ffd27a' : '#8fd48f'],
    ['neck ', '#7f95b4'], [`${body.stretch >= 0 ? '+' : ''}${body.stretch.toFixed(2)}`.padEnd(6), '#cfe3ff'],
    ['crouch ', '#7f95b4'], [body.crouch.toFixed(2).padEnd(5), body.crouch > 0.02 ? '#ffd27a' : '#cfe3ff'],
    ['lean ', '#7f95b4'], [`${Math.round((body.lean * 180) / Math.PI)}deg`.padEnd(6), body.lean > 0.02 ? '#ffd27a' : '#cfe3ff'],
  ]
}

setupMark('state')
const input = new Input(renderer)
// A cave cap's dreaper form (eating.js): the dreapers' body, at DREAPER.heightM once her scale has grown by EAT.cavecap.dreaper.
const peerAvatars = new PeerAvatars(scene, {
  camera,
  patch: (m) => lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-avatars' }),
  forms: { dreaper: { model: 'abominable-snowman', heightM: DREAPER.heightM / EAT.cavecap.dreaper, coat: COAT_BASE } },
})
const room = new URLSearchParams(location.search).get('room') || 'default'
const netplay = new Netplay({
  room,
  url: import.meta.env.VITE_WS_URL || undefined,
  // A peer aboard a live boat is drawn where in the hull it says it stands, not where its late pose puts it; one riding a strider after a hop, on its back on the way.
  onState: (peers) => {
    const aboard = boats ? boats.anchorPeers(peers) : peers
    peerAvatars.apply(wildStriders ? wildStriders.anchorRiders(aboard) : aboard)
  },
})
popLog.send = (line) => netplay.diag(line)
// The trade she wears to the others (avatar.js WEARABLE), picked in the settings and kept in this browser, drawn at random until she picks.
// It rides with each pose, so everyone in the room sees the same one; a dreaper wears 'dreaper' instead until she is herself again (stepForm).
const WEAR_KEY = 'v2.wear'
let herAvatar = localStorage.getItem(WEAR_KEY) ?? WEARABLE[Math.floor(Math.random() * WEARABLE.length)]
if (!WEARABLE.includes(herAvatar)) throw new Error(`v2: ${WEAR_KEY} names ${herAvatar}, which no one can wear`)
netplay.avatar = herAvatar
console.log(`[net] wearing ${herAvatar}`)
const wearsOn = (mesh) => WEARABLE.filter((t) => wearOf(t).mesh === mesh)
const MESH_NAMES = { 'human-male-a': 'Man', 'human-female-a': 'Woman' }
for (const mesh of Object.keys(TRADES.wear)) if (!MESH_NAMES[mesh] || !wearsOn(mesh).length) throw new Error(`v2: the settings cannot offer ${mesh}`)
/** Her body to the others: `trade`, saved. */
function wear(trade) {
  herAvatar = trade
  localStorage.setItem(WEAR_KEY, trade)
  if (!effects.dreaper) netplay.avatar = trade
}
/** The other body, in the trade at her trade's place in its list. */
function toggleBody() {
  const here = wearsOn(wearOf(herAvatar).mesh)
  const there = wearsOn(Object.keys(MESH_NAMES).find((m) => m !== wearOf(herAvatar).mesh))
  wear(there[here.indexOf(herAvatar) % there.length])
  refreshQuestRow('trade')
}
/** The next trade her body wears. */
function cycleTrade() {
  const here = wearsOn(wearOf(herAvatar).mesh)
  wear(here[(here.indexOf(herAvatar) + 1) % here.length])
}
// Precompiles the shared avatar programs so a friend joining doesn't hitch; it fetches a body, so it waits for the boot.
lazyLoad(() => peerAvatars.warm(renderer, camera)).want()

const poseQuat = new THREE.Quaternion()
const posePos = new THREE.Vector3()
const netPose = new Array(21).fill(0)
function writePosePart(object, start) {
  object.getWorldPosition(posePos)
  object.getWorldQuaternion(poseQuat)
  netPose[start] = posePos.x
  netPose[start + 1] = posePos.y
  netPose[start + 2] = posePos.z
  netPose[start + 3] = poseQuat.x
  netPose[start + 4] = poseQuat.y
  netPose[start + 5] = poseQuat.z
  netPose[start + 6] = poseQuat.w
}

function currentPose() {
  writePosePart(camera, 0)
  writePosePart(leftGrip, 7)
  writePosePart(rightGrip, 14)
  return [netPose.slice(), [Boolean(input.state.left.source), Boolean(input.state.right.source)]]
}

// THE BODY DOUBLE: her own pose, played back on a peer body that stands 2 m
// ahead of where she was when she pressed the row and faces her, so she can
// walk round it and watch her own hands and head from the outside. It is
// posed in the RIG's frame, not the world's: walking, teleporting and a snap
// turn move the rig and leave a rig-local pose alone, so the double stays on
// its spot however she moves through the world, while stepping or turning in
// the room -- which moves the headset and the grips within the rig -- shows on
// it just as it would on the wire. `mirrorFrame` is the rig's world matrix at
// the press, turned half round about the vertical through her head and
// carried 2 m along her gaze; each frame the live pose is taken back into the
// rig's frame and placed through it.
const MIRROR_AHEAD_M = 2
const mirrorFrame = new THREE.Matrix4()
const mirrorM = new THREE.Matrix4()
const mirrorTmpM = new THREE.Matrix4()
const mirrorQ = new THREE.Quaternion()
const mirrorPos = new THREE.Vector3()
const mirrorFwd = new THREE.Vector3()
const mirrorPose = new Array(21).fill(0)

function placeMirror() {
  camera.getWorldPosition(mirrorPos)
  camera.getWorldQuaternion(mirrorQ)
  mirrorFwd.set(0, 0, -1).applyQuaternion(mirrorQ)
  mirrorFwd.y = 0
  // Looking straight up or down leaves no gaze to stand it along; the rig's -Z then.
  if (mirrorFwd.lengthSq() < 1e-4) mirrorFwd.set(0, 0, -1).applyQuaternion(rig.quaternion)
  mirrorFwd.normalize()
  const ahead = MIRROR_AHEAD_M * herScale()
  mirrorFrame.makeTranslation(mirrorPos.x + ahead * mirrorFwd.x, 0, mirrorPos.z + ahead * mirrorFwd.z)
    .multiply(mirrorTmpM.makeRotationY(Math.PI))
    .multiply(mirrorTmpM.makeTranslation(-mirrorPos.x, 0, -mirrorPos.z))
    .multiply(rig.matrixWorld)
}

/** `pose` (world, as sent on the wire) placed through the mirror frame; the rig's matrixWorld is current, currentPose just read through it. */
function mirroredPose(pose) {
  mirrorM.copy(rig.matrixWorld).invert().premultiply(mirrorFrame)
  mirrorQ.setFromRotationMatrix(mirrorM)
  for (let start = 0; start < 21; start += 7) {
    mirrorPos.set(pose[start], pose[start + 1], pose[start + 2]).applyMatrix4(mirrorM)
    poseQuat.set(pose[start + 3], pose[start + 4], pose[start + 5], pose[start + 6]).premultiply(mirrorQ)
    mirrorPose[start] = mirrorPos.x
    mirrorPose[start + 1] = mirrorPos.y
    mirrorPose[start + 2] = mirrorPos.z
    mirrorPose[start + 3] = poseQuat.x
    mirrorPose[start + 4] = poseQuat.y
    mirrorPose[start + 5] = poseQuat.z
    mirrorPose[start + 6] = poseQuat.w
  }
  return mirrorPose
}

// Filled in by boot(); the frame loop refuses to run until they exist.
let height = null
let layers = null
let terrain = null
let terrainWire = null
// Built on the first press of its row, and kept across rooms: it reads whichever walk she is on.
let obstacleWire = null
let terrainTint = null
let player = null
let bodyPush = null
let walk = null
let waterSurfaces = null
const worldWater = () => (questToggles.bakedWater ? mirrorWater.material : water.material)
let trees = null
let nearPines = null
let ferns = null
let grass = null
let propTextures = null
let rocks = null
let litter = null
let mushrooms = null
let deadwood = null
let litterCards = null
let sticks = null
let wildfire = null
let bones = null
let carrots = null
let pumpkins = null
let fish = null
let fishLeap = null
let seaweed = null
let frogs = null
let crabs = null
let butterflies = null
let grasshoppers = null
let fireflies = null
let spiders = null
let wildlife = null
let snowmen = null
// The Christmas quest's things in the overworld (christmas.js); null in a village.
let christmas = null
// The bone friends (render/skeletons.js): its hideouts' shy ones and the ones she tamed, `boneFriends` the tamed ones by place key, saved.
let skeletons = null
// The dreapers (render/dreapers.js) of the cave she is in.
let dreapers = null
// The dreapers a cave cap's ambush calls up above ground (render/ambush.js), in the cave dreapers' coats.
let ambush = null
// The Lithians (render/lithians.js), asleep as boulders about the cave she is in; it keeps each cave's wakers between visits.
let lithians = null
// The Chimeskinks (render/chimeskinks.js) of the cave she is in, and any in her hands or backpack wherever she is.
let chimeskinks = null
// The Rumpus (render/rumpuses.js) of the cave she is in, if it has one.
let rumpuses = null
// Who in her cave decides for its creatures, and who is there (cave-host.js): the dreapers', Lithians', Chimeskinks' and Rumpus's one view of the cave's players.
const caveHost = new CaveHost()
// The same for the leafkin house she is in (house-host.js).
const houseHost = new HouseHost()
let wisps = null
let treats = null
let castleGhost = null
let leafkin = null
let villagers = null
// Talk with the room's townsfolk or villagers (conversations.js), null in a room with neither.
let conversations = null
// The island's towns and cave mouths, for the castle folk to speak of; null until its people are up.
let talkRegion = null
const TALK_STRIDER_M = 120, TALK_DRAGON_M = 150
/** What those talking at `at` can see round them (conversations.js `around`). */
function talkAround(at) {
  const wet = precip.intensity > 0.05, snow = height.heightAt(at.x, at.z) > height.snowLineAt(at.x, at.z), near = []
  if (wildStriders) wildStriders.prey(near)
  return { weather: wet ? (snow ? 'snow' : 'rain') : 'clear', hurt: health.hp < MAX_HP * 0.6, strider: near.some((s) => Math.hypot(s.x - at.x, s.z - at.z) < TALK_STRIDER_M) }
}
let hobs = null
let hands = null
let handsNet = null
let creatureNet = null
const HAND_KEYS = ['left', 'right', 'desk']
// The desk hand: a node under the camera, empty at DESK_HAND_REST, and with a
// thing in it moved out to the bottom-right corner of the view so the thing
// shows partly off screen, as if carried near her face by a hand out of frame.
let deskHand = null
const DESK_HAND_REST = { x: 0.15, y: -0.15, z: -0.45 }
// Metres a thing in the desk hand is drawn at, at most (placeDeskHand), at her full size: a fern is shown a third its size, like a thing carried near the face.
const DESK_HAND_MAX_M = 0.4
// A desktop click within this many px of its press picks along the camera ray this far, at her full size.
const DESK_CLICK_PX = 5
const DESK_CLICK_M = 2
// A desktop press held this long on food in the desk hand is a bite begun, not a click: its release neither drops nor picks.
const DESK_EAT_PRESS_MS = 300
// The left button held down on the desktop since `at` (ms), and whether the desk hand held food then; null when up.
let deskPress = null
// The flare gun (flaregun.js): its source, registered with every room's hands; every room's flares, drawn in the room she is in (render/flares.js), built at boot and never torn down; and the peers' shots heard within FLARE_HEARD_M, every shot's sound slowed to FLARE_RATE, then rolled like any other.
const flareGuns = new FlareGuns()
let flares = null
let sparks = null
const flints = new Flints()
// Archery (archery.js): the bows' source, and hers and the peers' bows, quivers and arrows, built at boot and outliving the rooms.
const archeryPools = new ArcheryPools()
const bows = new Bows(archeryPools)
const archery = window.v2archery = new Archery(archeryPools)
const flights = window.v2flights = new Flights()
// Whether the desktop press under way is drawing the bow.
let deskBow = false
// Every tool and valuable she can carry is lit as the world is, torches included: a cave has no sun or sky to light a stock Lambert.
const patchTool = (m) => lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-tools', torchFacing: true })
// The valuables and the smith's tools (items.js), worn once at boot; their spots in the world are the room's.
const items = new Items(loot, patchTool)
// Resolves once every shipped item has worn its mesh (bootWorld).
let itemsLanded = null
const FLARE_HEARD_M = 1000
const FLARE_RATE = 0.8
let roosts = null
let rowboats = null
let boats = null
let dragons = null
// The living dragons the townsfolk flee, re-listed each frame.
const dreadTmp = [], dragonTmp = []
// The grounded dragons a grown pet stag charges (wildlife.js BUTT), refilled each frame.
const dragonFoes = []
// Her pace, gaze and trail, which her pets and snowmen keep up with.
const her = new Her()
const herLook = new THREE.Vector3()
let entrances = null
// A village's own (DESIGN.md §30): its huts, its lamps, its gathering place and the boulder's inside; all null in the overworld.
let roomProps = null
// The overworld's human towns (DESIGN.md §32): their plan from layers/towns.js, their buildings, and their hearths and people; null in a room.
let townPlan = null
let towns = null
let townsfolk = null
let handovers = null
let brawls = null
let beastGifts = null
// The children's sheet costumes after dark (render/sheets.js), with the townsfolk.
let sheets = null
// The unsaddled striders of the open overworld, and her ride on one (render/wild-striders.js); null in a village.
let wildStriders = null
// The striders that trust her and how much feeding has grown them, by key, the wild ones' and the towns' alike; kept across rooms for the session.
const striderBond = { trusted: new Set(), grown: new Map() }
let roadPlan = null
// The overworld's macro layout, built on the page's first overworld build and kept until the page reloads, so a return from a village rebuilds none of it: `{ island, height, layers, townPlan, roadPlan, caveSites, waterSurfaces }`. In game mode nothing mutates these after the build (the editor, which does, never swaps rooms).
let overworld = null
let signposts = null
let bridges = null
let palisades = null
// The sited castles (render/castles.js), and while she is in one { site, back, stone, outside }.
let castles = null
let runePanel = null
// The inns' storage chest panel, built with the menu; the chest's own mesh is the house's (indoors.chest).
let chestPanel = null
let chestAsset = null
let wardHum = null
// The ward runes' silhouettes, cut from the room's far cards once they are baked (render/rune-atlas.js); null until then.
let runeTexture = null
function bakedRunes() {
  if (runeTexture === null) runeTexture = buildRuneAtlas({ renderer, litterCards, propTextures, frogs, crabs, wildlife, wildStriders, dragons, castles })
  return runeTexture
}
function runeAtlas() {
  if (bakedRunes() === null) throw new Error('rune atlas: the far cards are not baked yet')
  return runeTexture
}
let castleFolk = null
// The world plan's keep trails (layers/world-plan.js castlePlan's trails), for the castles' travellers.
let castleTrails = []
let inCastle = null
let giants = null
let boneDrakes = null
// The bone drakes' overworld (bone-drakes.js `overworld`); a cave's is its caveBuild's `drakes`.
let drakeWorld = null
// The watchtowers' ladders and the scaffolds' and castles' ropes, while there are either and she is on the overworld's walk.
let climb = null
let roadLines = null
// Every laid way and bridge of the road plan as blue line segments 2 m over the road, each used stub carried on to its town's centre, and a dot on each centre, drawn without depth test or fog so the whole web reads from any height.
function buildRoadLines(plan, towns) {
  const v = []
  const run = (pts) => { for (let k = 1; k < pts.length; k++) v.push(pts[k - 1][0], pts[k - 1][1] + 2, pts[k - 1][2], pts[k][0], pts[k][1] + 2, pts[k][2]) }
  for (const w of plan.ways) if (w.pts) run(w.pts)
  for (const n of plan.nodes) if (n.port && n.ways.length > 0) { const t = towns[n.town]; run([[t.x, t.y, t.z], ...t.roads[n.port.stub]]) }
  const style = { color: 0x2f7bff, depthTest: false, depthWrite: false, fog: false, transparent: true }
  const lineGeo = new THREE.BufferGeometry()
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  const dotGeo = new THREE.BufferGeometry()
  dotGeo.setAttribute('position', new THREE.Float32BufferAttribute(towns.flatMap((t) => [t.x, t.y + 2, t.z]), 3))
  const group = new THREE.Group()
  group.name = 'road-lines'
  for (const part of [new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial(style)), new THREE.Points(dotGeo, new THREE.PointsMaterial({ ...style, size: 8, sizeAttenuation: false }))]) {
    part.renderOrder = 999
    part.frustumCulled = false
    group.add(part)
  }
  return group
}
let lamps = null
let hearth = null
let stools = null
// The stones set against its houses, and the ferns seated on their roofs (rooms/village.js DECOR); the roof ferns are grown by the fern bed, so they are a list rather than a layer.
let boulders = null
let roofPlants = []
let shell = null
// The mouth she came in by (Entrances.sites()): the village's seed, and where to put her back when she leaves. Saved with the game; null in the overworld.
let cameInBy = null
// A village's seed: the hash of its mouth's key, the boulder's place in the overworld.
const villageSeed = () => keyHash(cameInBy.key)
// The village doors (DESIGN.md §30, entrances.js PORTAL): where the step began, the mouths in reach, whether it was a teleport, and the door she stands in, so a mouth takes her once a visit.
const portalFrom = new THREE.Vector3()
const portalSites = []
const teleportSites = []
let portalBlink = false
let portalIn = null
// The house she has gone into (design/30-leafkin.md, Interiors; design/38-town-interiors.md), or null: its entry (RoomProps.entries, or townDoor's with `town` { t, i }), the step before its door she comes back out to, the rolled room, its view, its residents, the door inside, and the walk its own stands in for while she is in.
let indoors = null
// The light in the house or castle she is in, for everything there but its own shell.
const roomLight = new RoomLight()
/** A point in the house's room (or, with `dir`, a direction) onto the house outside, for the ear (updateAmbience): the room's door onto its doorway, the door's outward inside onto its outward outside. */
function houseOut(p, into, dir = false) {
  const { e, door } = indoors
  const qx = dir ? p.x : p.x - door.x, qy = dir ? p.y : p.y - door.y, qz = dir ? p.z : p.z - door.z
  const a = qx * door.nx + qz * door.nz, b = qz * door.nx - qx * door.nz
  into.x = (dir ? 0 : e.x) + a * e.nx - b * e.nz
  into.y = (dir ? 0 : e.y) + qy
  into.z = (dir ? 0 : e.z) + a * e.nz + b * e.nx
  return into
}
const heardAt = (p) => (indoors ? houseOut(p, p) : p)
/** The leafkin at home in the house she is in, as ambience.js herds and voices them: their footfalls and mutters, carried out with her ears. */
const atHome = {
  bodies(into) {
    const n = into.length
    if (indoors) indoors.residents.bodies(into)
    for (let i = n; i < into.length; i++) houseOut(into[i], into[i])
    return into
  },
  voices(into) {
    const n = into.length
    if (indoors) indoors.residents.voices(into)
    for (let i = n; i < into.length; i++) houseOut(into[i], into[i])
    return into
  },
}
/** `bones` (the skeletons) on her side of any walls (`near`), or behind a house's (`air`): they go into a cave or castle with her, but wait outside a house. Each drains them on the frames the other does not. */
const bonesWithHer = (bones, withHer) => ({
  bodies: (into) => bones.bodies(into),
  heard: (b) => (indoors === null) === withHer && bones.heard(b),
  voices: (into) => ((indoors === null) === withHer ? bones.voices(into) : into),
})
// Through a house's door: her feet within `side` of the door's middle line (the door's half-width, less a little) and `walk` of its face, heading `into` it, or a teleport landing within `blink`, and outside, her feet within `rise` of the landing (not on the awning over it); the same at the door inside. Outside, her capsule stops up to 0.4 m short of the face across the door's width (the panel is not flat), and inside the wall's stone keeps her 0.3 m off it, so `walk` is the furthest she stops plus a little.
const HOUSE_DOOR = { walk: 0.5, side: 0.4, blink: 0.5, into: 0.6, rise: 0.6 }
let doorBusy = false
// The ambient sound (audio/): both stay null when the clips fail to load, and
// the frame loop runs silent rather than half-voiced. See bootWorld.
let sound = null
let ambience = null
// The score (audio/music.js): made once with the engine and kept across rooms, so its silences run on through a room swap. `?nosongs` stands her in no pool, so no song is ever made; `?songs=element` plays them through <audio> elements, the malaise A/B (_notes/perf-ledger.md).
const NO_SONGS = new URLSearchParams(location.search).has('nosongs')
const SONG_ELEMENTS = new URLSearchParams(location.search).get('songs') === 'element'
let music = null
// The Music row's index into MUSIC_VOLUMES; it outlives `music`, which is made only once the sound loads.
let musicVolume = 0
function cycleMusicVolume() {
  musicVolume = (musicVolume + 1) % MUSIC_VOLUMES.length
  if (music) music.setVolume(MUSIC_VOLUMES[musicVolume].gain)
}
let ready = false

// The menu's toggle state. The world boots as it ships -- every layer the
// wearer would see is on -- and the rows exist to take one away for a
// measurement.
const questToggles = {
  terrain: true, huts: true, towns: true, townsfolk: true,
  trees: true, boulders: true, grass: true, ferns: true, litter: true, animals: true, fish: true, frogs: true, crabs: true, butterflies: true, grasshoppers: true, fireflies: true, spiders: true, wildlife: true, snowmen: true, leafkin: true, dragons: true,
  water: true, reflections: true, aurora: true, clouds: true, precip: true, fire: true, sound: true,
  // Off until the summit wreaths are redone; the menu row still turns them on.
  wreaths: false,
  critterTint: false, mirror: false, terrainWire: false, roadLines: false, obstacleWire: false,
  wind: true,
  // Trace-only splits of `townsfolk` (TRACE_ONLY_ROWS).
  townsPeople: true, townsStriders: true, townsFires: true, cardsHalf: true, litterHalf: true, litterDiscard: true, grassHalf: true, grassDiscard: true, litterPebbles: true, litterSticks: true, litterMushrooms: true, litterDeadwood: true, litterBones: true,
  // See QUEST_SETTING_ROWS.
  teleport: true, standHeight: true,
  world: true,
  // Trace-only A/B rows: true is the world as it ships.
  terrainStipple: true, terrainFlat: true, terrainSort: true, terrainLast: true, treeClumps: true, treeMeshes: true, treeCutout: true, treeSolid: true, treeLod2: true, treeNew: true, bakedWater: true, farCards: true, testCrowd: true, msaa4: true, msaa0: true,
}
// `world` off draws the dome and what rides on her rig and nothing else, whichever layer added it and whatever its update
// sets: every other top-level object is hidden for the length of each render of the scene. A row's own switch can miss
// part of its layer, and many layers have no row; this cannot, so it is the battery's floor (perf-suite.js `everything`).
const worldHidden = []
scene.onBeforeRender = () => {
  if (questToggles.world) return
  if (rig.parent !== scene) throw new Error('the rig is not a top-level object, so `world` off would hide her')
  for (const o of scene.children) {
    if (!o.visible || o === sky.mesh || o === rig || o.isLight) continue
    o.visible = false
    worldHidden.push(o)
  }
}
scene.onAfterRender = () => {
  for (const o of worldHidden) o.visible = true
  worldHidden.length = 0
}
const eyeLevel = new EyeLevel()
const _eyeDir = new THREE.Vector3()
const probeLook = new THREE.Vector3()

// Layers whose update() the trace census times; draws are counted for the whole scene.
const censusLayers = () => [
  ['trees', trees], ['ferns', ferns], ['rocks', rocks], ['litter', litter], ['mushrooms', mushrooms], ['deadwood', deadwood], ['sticks', sticks], ['bones', bones], ['carrots', carrots],
  ['fish', fish], ['frogs', frogs], ['crabs', crabs], ['butterflies', butterflies], ['grasshoppers', grasshoppers], ['fireflies', fireflies], ['spiders', spiders],
  ['wildlife', wildlife], ['wildStriders', wildStriders], ['snowmen', snowmen], ['dragons', dragons], ['leafkin', leafkin], ['villagers', villagers], ['hobs', hobs],
  ['townsfolk', townsfolk], ['town', towns], ['roosts', roosts], ['wildfire', wildfire], ['boats', boats], ['rowboats', rowboats], ['creatureNet', creatureNet], ['ambience', ambience], ['precip', precip],
  ['her', her], ['fishLeap', fishLeap], ['ambush', ambush], ['skeletons', skeletons], ['wisps', wisps], ['castleGhost', castleGhost], ['castleFolk', castleFolk], ['giants', giants], ['boneDrakes', boneDrakes],
]
let censusInstance = null
let auditInstance = null
const perfTrace = new PerfTrace({
  camera,
  get census() { return censusInstance ??= new Census(scene, renderer, censusLayers) },
  get audit() { return auditInstance ??= new DrawAudit(scene, renderer, (r, cam) => this.census.mainPass(r, cam), (obj) => (litterCards && obj.parent === litterCards.group ? litterCards.drawnByOwner() : null)) },
  spikes: () => spikes,
  gpuTake: () => gpuTimer.take(),
  xrSamples: () => xrMsaa.read,
  toggles: questToggles,
  setToggle: (key, on) => { if (questToggles[key] !== on) activateQuestButton(key) },
  // Whether `key` has a layer in this room, so the battery skips drills that would measure nothing.
  present: (key) => (key === 'huts' ? roomProps !== null : key === 'towns' ? towns !== null : key === 'townsfolk' ? townsfolk !== null : true),
  anyPress: () => ['left', 'right'].some((hand) => Object.values(input.state[hand].buttons).some((b) => b.justPressed)),
  hidePanel: () => { if (questPanelGroup.visible) toggleQuestPanel() },
  open: () => openNow(),
  scene: () => sceneNow(),
  context: () => {
    const session = renderer.xr.getSession()
    return {
      at: { x: Math.round(player.rig.position.x), y: Math.round(player.rig.position.y), z: Math.round(player.rig.position.z) },
      look: lookAngles(camera),
      // Which source this page was built from (scripts/save-build-source.mjs); null off a deploy.
      build: import.meta.env.VITE_BUILD_ID ?? null,
      peers: netplay.peers.size,
      clock: clock.clockText, weather: weatherLabel(), puppets: puppetMode(), flying: player.flying,
      xr: renderer.xr.isPresenting, refreshHz: session ? session.frameRate ?? null : null, offeredHz: session ? [...(session.supportedFrameRates ?? [])] : null, foveation: renderer.xr.getFoveation(),
      fbScale: FB_SCALE, multiDraw: hasMultiDraw(), search: location.search, userAgent: navigator.userAgent,
      nearTrees: nearPines.counts(),
      crowd: marionetteTrial.counts(),
      toggles: { ...questToggles },
    }
  },
  play: (clip, rate, gain) => { if (ambience) sound.play(clip, { bus: 'near', rate, gain }) },
  pulse: (intensity, ms) => { questPulse('left', intensity, ms); questPulse('right', intensity, ms) },
  refresh: () => { refreshQuestRow('perfTrace'); refreshQuestRow('treeTrace'); refreshQuestRow('waterTrace'); refreshQuestRow('marionetteTrace') },
})
/** What the `tree trace` row shows where no tree stands near enough to swap; null leaves the row to the trace. */
let treeTraceStatus = null
function startTreeTrace() {
  if (perfTrace.running || recordTrace.recording) return
  // The battery's baseline is the trees that ship, whatever the `near trees` row had up.
  setTreeNew(true)
  const near = nearPines.counts()
  treeTraceStatus = near.high + near.mid === 0 ? 'no trees near' : null
  if (treeTraceStatus === null) perfTrace.start(TREE_SUITE)
  refreshQuestRow('treeTrace')
}
function setTreeNew(on) {
  if (questToggles.treeNew !== on) applyQuestToggle('treeNew')
  refreshQuestRow('treeLook')
}
function cycleTreeLook() {
  if (!perfTrace.running) setTreeNew(!questToggles.treeNew)
}
const patchMarionettes = (m) => lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-marionette', torchFlat: true })
// Every far creature of whichever room she is in, one draw (render/marionettes.js): the wildlife's put by stepAnimals, the rest by the puppets' flush (render/far-bodies.js).
const marionettes = new Marionettes({ max: 1024, ids: [...ROSTER.filter((s) => s.url !== CRITTER_GLB.spider).map((s) => marionetteId(s.url)), BARE_MARIONETTE, marionetteId(CRITTER_GLB.frog), marionetteId(CRITTER_GLB.grasshopper)] })
setFarPool(marionettes)
patchMarionettes(marionettes.mesh.material)
scene.add(marionettes.mesh)
worldProbe.exclude(marionettes.mesh)
const marionetteTrial = new MarionetteTrial(renderer, {
  // The shipped card pool's lighting, so the two pools share a program.
  patchCards: (m) => lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-litter-card', torchFlat: true, liftAlbedo: { ...TREE_LIFT, weight: 'vCardCanopy' } }),
  patchMarionettes,
})
scene.add(marionetteTrial.group)
worldProbe.exclude(marionetteTrial.group)
/** What the `marionette trace` row shows while the crowd loads or where it cannot stand; null leaves the row to the trace. */
let marionetteTraceStatus = null
let marionetteTraceStarted = false
async function startMarionetteTrace() {
  if (marionetteTrial.busy || perfTrace.running || recordTrace.recording) return
  const say = (text) => { marionetteTraceStatus = text; refreshQuestRow('marionetteTrace') }
  if (!ready || indoors !== null || inCastle !== null || cave !== null) { say('go outdoors'); return }
  const room = roomSpec, land = height, water = waterSurfaces, e = camera.matrixWorld.elements
  say('loading')
  try {
    const up = await marionetteTrial.raise({
      x: e[12], z: e[14], heading: Math.atan2(-e[8], -e[10]),
      ground: (x, z) => land.heightAt(x, z),
      dry: (x, z) => !water.isSubmerged(x, z, land.heightAt(x, z)),
      gone: () => roomSpec !== room,
      progress: (done, of) => say(`loading ${done}/${of}`),
    })
    if (!up) { say(roomSpec === room ? 'too wet here' : null); return }
  } catch (err) {
    say('failed')
    throw err
  }
  say(null)
  if (perfTrace.running || recordTrace.recording) { marionetteTrial.clear(); return }
  perfTrace.start(MARIONETTE_SUITE)
  marionetteTraceStarted = true
}
/** Each frame: the crowd walks, and goes once its battery stops, finished or not. */
function stepMarionetteTrial(dt) {
  if (marionetteTraceStarted && !perfTrace.running) {
    marionetteTraceStarted = false
    marionetteTrial.clear()
  }
  marionetteTrial.update(dt)
}
const GL_ERRORS = { 1280: 'INVALID_ENUM', 1281: 'INVALID_VALUE', 1282: 'INVALID_OPERATION', 1285: 'OUT_OF_MEMORY', 1286: 'INVALID_FRAMEBUFFER_OPERATION' }
/** GL errors raised by the draw calls of the next renderer.render, counted by call, error and program; the headset has no console. */
function captureDrawErrors() {
  const gl = renderer.getContext()
  const names = new Map(renderer.info.programs.map((p) => [p.program, p.name]))
  const found = {}
  const patched = []
  const hook = (target, name) => {
    const orig = target[name]
    target[name] = function (...args) {
      const r = orig.apply(this, args)
      const e = gl.getError()
      if (e) {
        const key = `${name} ${GL_ERRORS[e] ?? e} ${names.get(gl.getParameter(gl.CURRENT_PROGRAM)) ?? '?'}`
        found[key] = (found[key] ?? 0) + 1
      }
      return r
    }
    patched.push(() => { target[name] = orig })
  }
  const proto = Object.getPrototypeOf(gl)
  for (const n of ['drawElements', 'drawElementsInstanced', 'drawArrays', 'drawArraysInstanced', 'drawRangeElements']) hook(proto, n)
  const md = renderer.extensions.get('WEBGL_multi_draw')
  if (md) for (const n of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL']) hook(md, n)
  while (gl.getError());
  return new Promise((done) => {
    const render = renderer.render
    renderer.render = function (...args) {
      renderer.render = render
      try { return render.apply(this, args) } finally {
        for (const undo of patched) undo()
        inRenderAudit = textureAudit(renderer, scene)
        done(found)
      }
    }
  })
}
let inRenderAudit = null
let programCheckLabel = 'idle'
async function sendProgramCheck() {
  programCheckLabel = 'sending'
  refreshQuestRow('programCheck')
  try {
    const drawErrors = await captureDrawErrors()
    const context = { ...perfTrace.host.context(), failedPrograms: failedPrograms(renderer), programCount: renderer.info.programs.length, drawErrors, textureAudit: textureAudit(renderer, scene), inRenderAudit }
    const id = await postTrace({ mode: 'programs', startedAt: new Date().toISOString(), seconds: 0, samples: [], context })
    programCheckLabel = `${context.failedPrograms.length} bad`
    console.log('program check filed as', id)
    perfTrace.host.play('uiPop', 1, 0.4)
  } catch (e) {
    programCheckLabel = 'failed'
    console.error(e)
  }
  refreshQuestRow('programCheck')
}
window.v2perfTrace = perfTrace // console: `v2perfTrace.start()` runs it on the desktop
window.v2treeTrace = startTreeTrace
window.v2waterTrace = () => perfTrace.start(WATER_SUITE)
window.v2marionetteTrace = startMarionetteTrace
window.v2marionetteTrial = marionetteTrial
window.v2treeLook = cycleTreeLook
/** Whether an animal layer runs this frame: its own row and the `animals` row both on. */
const animalOn = (key) => questToggles.animals && questToggles[key]

// Main-thread ms each animal layer's step spent this frame, keyed by its toggle row, or by its own name where it has none;
// the trace windows fold it into a mean and a slowest frame per layer, and frameBody zeroes it once they have read it.
// performance.now() is coarsened to 100 us on this page, so one frame reads 0 or 0.1 for a cheap step: read the window
// mean, not a single frame.
const ANIMAL_LAYERS = ['fish', 'frogs', 'crabs', 'butterflies', 'grasshoppers', 'fireflies', 'spiders', 'wildlife', 'snowmen', 'leafkin', 'dragons', 'skeletons', 'wisps', 'castleGhost', 'castleFolk']
const animalFrameMs = Object.fromEntries(ANIMAL_LAYERS.map((k) => [k, 0]))
/** Run `fn` and bank what it cost. */
function timeAnimal(key, fn) {
  const t0 = performance.now()
  fn()
  animalFrameMs[key] += performance.now() - t0
}
/** timeAnimal, if its layer's rows are on. */
function stepAnimal(key, fn) {
  if (animalOn(key)) timeAnimal(key, fn)
}
const perfTraceFrame = { jsMs: 0, renderMs: 0, calls: 0, tris: 0, uploadCalls: 0, uploadBytes: 0, parts: { builds: buildScheduler.spent, animals: animalFrameMs } }

/**
 * The frogs', crabs', butterflies', grasshoppers', fireflies' and spiders' batches, off their rows. Not the fish's:
 * theirs is decided every frame in the tick, because it also asks whether her
 * head is under the water.
 */
function applyAnimalVisibility() {
  frogs.setShown(animalOn('frogs'))
  crabs.setShown(animalOn('crabs'))
  butterflies.batch.visible = animalOn('butterflies')
  grasshoppers.batch.visible = animalOn('grasshoppers')
  fireflies.batch.visible = animalOn('fireflies')
  spiders.setShown(animalOn('spiders'))
  wildlife.setShown(animalOn('wildlife'))
  if (wildStriders) wildStriders.inner.setShown(animalOn('wildlife'))
  snowmen.batch.visible = animalOn('snowmen')
  if (giants) giants.batch.visible = animalOn('snowmen')
  if (boneDrakes) boneDrakes.setShown(animalOn('wildlife'))
  if (leafkin) leafkin.batch.visible = animalOn('leafkin')
  if (villagers) villagers.batch.visible = animalOn('leafkin')
  if (hobs) hobs.batch.visible = animalOn('leafkin')
  // The roosts go with their dragons: a nest is where a dragon lives, not litter. Neither in a village.
  if (dragons) dragons.setShown(animalOn('dragons'))
  if (roosts) roosts.setShown(animalOn('dragons'))
}

/** Every animal layer put down around (cx, cz), skipping any the panel has frozen. */
function placeAnimals(cx, cz) {
  if (fish && animalOn('fish')) fish.place(cx, cz)
  if (frogs && animalOn('frogs')) frogs.place(cx, cz)
  if (crabs && animalOn('crabs')) crabs.place(cx, cz, clock.seconds)
  if (butterflies && animalOn('butterflies')) butterflies.place(cx, cz, clock.seconds)
  if (grasshoppers && animalOn('grasshoppers')) grasshoppers.place(cx, cz)
  if (fireflies && animalOn('fireflies')) fireflies.place(cx, cz)
  if (spiders && animalOn('spiders')) spiders.place(cx, cz)
  if (wildlife && animalOn('wildlife')) wildlife.place(cx, cz)
  if (snowmen && animalOn('snowmen')) snowmen.place(cx, cz, clock.seconds)
  // After the wildlife: a dragon's kill is a wildlife slot, and place() hands it back.
  if (dragons && animalOn('dragons')) dragons.place()
}

// ---------------------------------------------------------------------------
// THE RELIEF KNOBS. See height/relief.js for what each one is. Not part of the
// layers document: a room boots on one fixed set, and nothing moves it after.
let relief = RELIEF_SHIPPED

// Which grass system is standing, and the M key cycles all three so they can be
// judged against the same hillside in the same light. 'tufts' is one
// camera-facing billboard per plant at every distance; 'strips' is the flat
// multi-metre card drawing the same cutout several times across itself, winning
// on triangles and losing on FILL; 'blades' is opaque geometry that pays no fill
// for transparency at all. See THE THREE STRATEGIES in render/grass.js.
//
// FILL IS THE BUDGET A QUEST RUNS OUT OF, so the world stands the blade bed and
// the cards are there to be cycled to for comparison.
const GRASS_STYLES = ['tufts', 'strips', 'blades']
let grassStyle = 'blades'
// Whether the prop atlas' PNGs have landed. The tuft's far tier is a photograph
// of the tuft, so a Grass built after they land has to bake immediately rather
// than waiting for a promise that has already resolved.
let propLayersReady = false

/**
 * Stand up a grass system in the given style, tearing down whatever was there.
 *
 * Rebuilding rather than reconfiguring, because nearly everything about the two
 * is different: the geometry bank, the material's compiled program, the density,
 * the height range and whether there is an LOD ladder at all. The tiled scatter
 * is a pure function of position (see render/grass.js), so the new bed is fully
 * grown by the time this returns and there is no frame where the ground is bare.
 */
function buildGrass(style, cx, cz, opts = {}) {
  if (grass) {
    scene.remove(grass.batch)
    grass.dispose()
    grass = null
  }
  grassStyle = style
  grass = new Grass(scene, height, waterSurfaces, layers.paths, propTextures, {
    seed: SEED, style, tint: terrainTint, rocks, ground: terrain, layers, bounds: roomBounds, ...opts,
  })
  // The cache key carries the style: the two materials compile DIFFERENT
  // programs (one billboards, one tiles), and a shared key would hand the second
  // one the first one's.
  lighting.patch(grass.material, { mode: 'vertex', cacheKey: `v2-grass-${style}`, torchFlat: true })
  grass.syncSnowLine(layers)
  grass.buildBudgetMs = 0
  grass.place(cx, cz)
  // A rebuilt bed is a new mesh and arrives visible. Without this, changing
  // the density while the grass row is OFF turns the grass back on.
  grass.batch.visible = questToggles.grass
  if (propLayersReady) once(`grass-${style}`, () => grass.bakeCards(renderer))
  const gs = grass.stats
  const gr = gs.rejected
  console.log(
    `[v2] grass (${gs.style}) ${gs.placed} of ${gs.samples} placed over ${gs.tiles} tiles in ` +
    `${gs.placeMs.toFixed(0)} ms (${gs.density}/m^2 to ${gs.fullRadius} m, thinning ^${gs.falloff} to ` +
    `${gs.radius.toFixed(0)} m, pool ${gs.used}/${gs.pool}; dropped: ${gr.elev} elev, ${gr.slope} slope, ` +
    `${gr.water} water, ${gr.snow} snow, ${gr.sand} sand, ${gr.path} path)`
  )
}

// --- boot -------------------------------------------------------------------

// The rooms she can be in (DESIGN.md §30): the overworld, a set of world files
// under `dir`, and the village inside a hollow boulder, built in memory at boot
// (rooms/village.js) from the boulder's own inside. Every room is in the
// world's metres; her size is what the mushrooms made her, the same in each,
// and a glade is entered only small enough (entrances.js MOUTH).
const ROOMS = {
  overworld: { id: 'overworld', leafkin: true, village: false },
  leafkin: { id: 'leafkin', leafkin: false, village: true },
}
let currentRoom = ROOMS.overworld
/** Her size against the world (effects.size): every metre that is hers -- her pace, her reach, her lob, her menu -- follows it. Carried to the rig, walk, hands and wire by stepSize. */
const herScale = () => effects.size * effects.form
// What buildVillage answered for the room she is in: its layers document, its spawn, its exit mouth, its clearing and its huts; null in the overworld.
let roomSpec = null
let roomHeightmap = null
// THE DISC THIS ROOM IS INSIDE, or null for the open world. A village's
// heightmap is one 128 m tile repeated across the whole 8 km map
// (rooms/village.js buildHeightmap), so a scatter left to its own draw radius
// fills hundreds of copies of the hollow with a wood she can never reach and
// never see -- 27k trees over 11k tiles for a bowl 60 m across. Every tiled bed
// takes it and grows no tile outside it (render/tile-pool.js). Module state
// rather than a local, because buildGrass rebuilds the bed from the console.
let roomBounds = null
// Counts the builds, so a bake or the sound landing after the room it was for has gone does nothing.
let roomBuild = 0
// Resolves true once the clips are in, false if one failed -- and then the frame loop stays silent for good; see the sound step.
let soundReady = null
// How far out from a mouth she arrives, and the way she faces: along the mouth's normal, off the face.
const ARRIVE_M = 2
// Black over the whole view while a room is swapped: a sphere on the camera, so it holds in XR where the DOM overlay is not drawn, faded in over FADE_MS before the swap and out over FADE_MS after, its opacity stepped by the tick (fadeStep).
const FADE_MS = 500
let blackout = null
let fadeGoal = 0
let fadeDone = null
function fadeStep(ms) {
  if (blackout === null) return
  const m = blackout.material
  m.opacity = Math.max(0, Math.min(1, m.opacity + (Math.sign(fadeGoal - m.opacity) * ms) / FADE_MS))
  blackout.visible = m.opacity > 0
  if (m.opacity === fadeGoal && fadeDone !== null) { fadeDone(); fadeDone = null }
}
/** Resolves once the view has faded to `goal` (1 black, 0 clear); a hidden tab, which ticks no frame, snaps there after two fades' time so the swap cannot stall. */
function fade(goal) {
  fadeGoal = goal
  return new Promise((resolve) => {
    fadeDone = resolve
    setTimeout(() => { if (fadeDone === resolve) { blackout.material.opacity = goal; fadeStep(0) } }, 2 * FADE_MS)
  })
}

// The atlas is built once, ahead of every room's first prop or terrain material: createTerrainMaterial decides at compile time whether to declare a sampler at all, so it has to have the array in hand before the material exists. It is built from the worker's procedural layers and its image layers land asynchronously (loadImageLayers, bootWorld); the bank and the batches do not wait on them, so the world has trees and stone from the first frame wearing whatever the procedural layers already hold.
async function propAtlas() {
  if (propTextures === null) propTextures = buildTextureArray(await atlasData)
  return propTextures
}

async function bootWorld() {
  // The flare gun's and the flint's meshes, worn before the first room: a saved one in a hand or the backpack is dressed as the room builds.
  const flareGunMesh = loadCritterGlb(FLAREGUN_GLB, { origin: [0, 0, 0] })
  const flintMesh = loadCritterGlb(FLINT_GLB, { origin: [0, 0, 0] })
  const bowMeshes = Promise.all([BOW_GLB, QUIVER_GLB].map((url) => loadCritterGlb(url, { origin: [0, 0, 0] })))
  // The items' meshes land in the background; until one has, its kind dresses nothing (items.js), and a cave's veins wait for all of them.
  itemsLanded = Promise.all(Object.keys(ITEMS).filter((kind) => !ITEMS[kind].built).map((kind) => Promise.all([loadCritterGlb(itemUrl(kind), { origin: [0, 0, 0] }), ITEMS[kind].skins ? loadItemSkins(kind) : null]).then(([asset, skins]) => { items.wear(kind, asset, skins?.array); if (paintBackpack) paintBackpack() })))
  itemsLanded.catch(reportRuntimeError)
  const key = buildKey()
  items.wearBuilt('key', key.geometry, key.material)
  const bauble = buildBauble()
  items.wearBuilt('bauble', bauble.geometry, bauble.material)
  items.wearBuilt('bough', buildBough(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  scene.add(items.group)

  // The ambient sound's clips (audio/) load in the background so a slow fetch
  // never holds the world; until they land, and forever if one fails, the
  // frame loop sees `ambience` null and stays silent -- a world with half its
  // sounds is worse than one with none. The context itself stays suspended
  // until the first gesture; see unlockSound. Opening the AudioContext blocks the
  // main thread (~170 ms on desktop, the first time), so it waits for the boot.
  const soundOpen = lazyLoad(async () => {
    sound = new SoundEngine()
    if (!questToggles.sound) sound.setMuted(true)
    return sound
  })
  soundOpen.want()
  soundReady = soundOpen.ready.then((engine) => engine.load(SOUNDS)).then(
    () => {
      sound.buffers.set('heartbeat', heartbeatBuffer(sound.ctx)); sound.buffers.set('flintClick', clickBuffer(sound.ctx))
      sound.buffers.set('zoomBack', reversedBuffer(sound.ctx, sound.buffers.get('zoom')))
      sound.buffers.set('flaregunBack', reversedBuffer(sound.ctx, sound.buffers.get('flaregun')))
      buzz = startBuzz(sound)
      music = new Music({ engine: sound, createElement: SONG_ELEMENTS ? (url) => new Audio(assetUrl(encodeURI(url))) : (url) => new BufferSong({ engine: sound, url: encodeURI(url), report: reportWarning }), volume: MUSIC_VOLUMES[musicVolume].gain, report: reportWarning })
      window.v2music = music
      console.log(`[v2] sound: ${Object.keys(SOUNDS).length} clips loaded`); return true },
    (err) => { console.error('[v2] sound disabled:', err); return false },
  )

  // A saved game is where she boots, and it decides where every layer is first
  // placed -- so it is read HERE and not applied after the fact, or the forest
  // would be planted around the room's spawn and she would be standing outside it.
  flares = new Flares(scene)
  sparks = new Flares(scene, { look: SPARK, cap: SPARK_CAP, fadeS: SPARK_S, size: SPARK_M })
  visions = new Flares(scene, { look: VISION })
  // Seen through the hills: drawn over everything but the vitals veil and the blackout.
  visions.material.depthTest = false
  visions.mesh.renderOrder = 990
  let saved = await readSave()
  let room = ROOMS[saved?.room ?? 'overworld']
  if (!room) throw new Error(`v2: the save is in a room this build has no file for: ${saved.room}`)
  if (room.village) {
    // A village save from before the door was written names no village to build.
    if (saved.door?.key === undefined) { console.warn('[v2] the save is in a village with no door: booting the overworld'); room = ROOMS.overworld; saved = null }
    else cameInBy = saved.door
  }
  setupMark('world prep')
  flareGuns.wear(await flareGunMesh)
  patchTool(flareGuns.material)
  flints.wear(await flintMesh)
  patchTool(flints.material)
  archeryPools.wear(...await bowMeshes, patchTool)
  scene.add(archeryPools.group)
  worldProbe.exclude(archeryPools.group)
  setupMark('flare gun wait')
  await cardsLoad
  setupMark('cards wait')
  const { fresh } = await buildRoom(room, saved)
  if (fresh) saved = null

  // The weather, which until now nothing in v2 ever turned on: the props have
  // carried a snow shader and a moss shader since they were written, and both
  // have been sitting at zero. Setting them here is what makes a rock on a
  // summit white and the same rock in a damp wood green -- and it also puts snow
  // on the TREES above the line for the first time, because it is one uniform
  // for the whole world by design (see material.js).
  //
  // Both are CEILINGS. What a given prop wears is this scaled by where it stands
  // against its line, which is what rocks.syncBands set from the terrain's own
  // snow band. How unevenly each is spread from one rock to the next is NOT set
  // here: both ranges are stone-only knobs and Rocks.syncBands owns them.
  setSnow(1)
  setMoss(0.85)

  // ONE loadImageLayers for every bake, whatever room she is in. Separate calls
  // would be separate decodes of the same PNGs into the same atlas.
  loadImageLayers(propTextures).then(() => {
    propLayersReady = true
    bakeImpostors()
    const cards = cardStats()
    if (cards.mode === 'use') reportLog(`[v2] prop layers in at ${bootFmtMs(performance.now())}: cards ${cards.baked} pre-baked, ${cards.live} live`)
  })

  // The 8 m chunk floor is NOT set here. It is config.js's MAX_DEPTH: one
  // world, one cap, desktop and headset alike.
  ownHandBank = await loadOwnHand({ patch: (m) => lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-own-hand' }) })
  buildQuestPanel()
  vitalsHud = new VitalsHud(camera, QUEST_SERIF)
  warnMark = new WarnMark(camera)
  for (const b of deathButtons.children) b.style.font = QUEST_SERIF(18).font
  window.v2menu = { toggle: toggleQuestPanel, view: setQuestView } // console: `v2menu.view('help')`
  // The rest of the save, now that there is a backpack view to paint. Her
  // position was the spawn above.
  if (saved) {
    applySave(saved)
    await intoSaved(saved)
    console.log(`[v2] resumed at ${saved.x.toFixed(0)}, ${saved.z.toFixed(0)} in ${currentRoom.id}${saved.house ? ', in a house' : saved.castle ? ', in a castle' : saved.cave ? ', in a cave' : ''}`)
  }
  else { faceStart(); giveFlareGun(); giveFlint() }
  logSceneCensus()

  ready = true
  await bootDone()
}

// WHAT THE SHARED ATLAS ALREADY HOLDS. The four scatter bakes and the rock bake
// photograph into `propTextures`, which is built once at boot and OUTLIVES a
// room swap -- and every one of them is a pure function of its bank and a pinned
// seed, so the second room's photographs would be byte-for-byte the first's.
// They are the most expensive thing in the boot (a readRenderTargetPixels stall
// per view), so walking into a glade from the overworld paid for all of them
// twice. Keyed by what the picture is OF: the grass bed's style decides whether
// its layer holds tufts or nothing at all, so it carries the style.
const atlasBaked = new Set()
// The tree clumps' photographs, which are in no atlas: each room's card pool is new and is filled from these.
let treeClumps = null
/** `bake()` the first time this atlas picture is asked for, and its answer; null on every later room. */
function once(key, bake) {
  if (atlasBaked.has(key)) return null
  const out = bake()
  atlasBaked.add(key)
  return out
}

/** The far cards, once the atlas' images are in: every bake that reads the images, for the room standing now. */
function bakeImpostors() {
  // The images can land mid-swap, with no room standing; the next room bakes at its own end.
  if (!trees) return
  const treeShots = once('trees', () => trees.photographCards(renderer))
  if (treeShots) treeClumps = treeShots.clumps
  trees.fillCards(treeClumps)
  once('ferns', () => ferns.photographCards(renderer))
  ferns.fillCards()
  once(`grass-${grassStyle}`, () => grass.bakeCards(renderer))
  once('mushrooms', () => mushrooms.photographCards(renderer))
  mushrooms.fillCards()
  // The rock cards: one photograph per SHAPE in the bank, the boulder and the
  // cap. Unlike the four above this is not a method on the scatter, because
  // there is nothing per-bed about it -- a bed picks a shape and the shape's
  // picture serves every bed that picked it, so it lives on the bank.
  const rockCards = once('rocks', () => bakeRockImpostor(renderer, propTextures))
  // NOT on that list: the hearth builds a card MESH of its own each time, so its
  // bake is per-hearth and not per-atlas; the bridges' picture lives in this room's card pool.
  if (bridges) bridges.bakeCard(renderer)
  if (palisades) palisades.bakeCard(renderer)
  if (roosts) roosts.bakeCard(renderer)
  if (castles) castles.bakeCard(renderer).catch(reportRuntimeError)
  if (hearth) {
    const h = hearth.bakeCard(renderer)
    console.log(`hearth impostor baked: luma ${h.meanLuma.toFixed(3)} cover ${h.coverage.toFixed(3)} ${h.width.toFixed(2)} x ${h.height.toFixed(2)} m`)
  }
  // The one measurement that says whether the impostor bake rig is aimed
  // right, and there is nowhere else it can be taken: the bake needs a live
  // renderer, so no node gate can reach it. See BAKE_KEY in props/impostor.js
  // for what these numbers are supposed to be.
  if (treeShots) {
    const shots = treeShots.singles.concat(treeShots.clumps.map((c) => ({ ...c, species: `${c.species}-clump${c.variant}` })))
    console.log(
      'tree impostors baked:',
      shots.map((b) => `${b.species} luma ${b.meanLuma.toFixed(3)} cover ${b.coverage.toFixed(3)}`).join(', ')
    )
  }
  // Same instrument, same reason. A rock card is a grey blob, which makes
  // coverage the number that matters more than luma here: it says how much of
  // the quad is stone rather than hole, and a card whose coverage collapses is
  // a distant boulder that has become a rectangle of sky.
  //
  // THE KIND IS PRINTED because the two rows are not the same measurement. The
  // boulder is shot side-on and the cap from straight above (see THE CARD in
  // rock-bank.js), and a plate seen down its own axis fills far more of its
  // slice than anything seen broadside -- which is the whole reason it is shot
  // that way, and would read as an anomaly next to an unlabelled boulder.
  if (rockCards) {
    console.log(
      'rock impostors baked:',
      rockCards
        .map((b) => `${b.name} (${b.card}) luma ${b.meanLuma.toFixed(3)} `
          + `cover ${b.coverage.toFixed(3)} layer ${b.layer}`)
        .join(', ')
    )
  }
}

/**
 * Every layer of the room she is leaving, torn down: disposed and off the
 * scene, the terrain's workers ended, the loops silenced. The banks the layers
 * share stay loaded (the atlas, the GLBs, the sound clips); three re-uploads a
 * disposed geometry the next time it is drawn. What her hands hold is the
 * caller's to carry over -- see bootRoom.
 */
function disposeRoom() {
  const gone = (layer) => {
    if (!layer) return
    layer.dispose()
    for (const node of [layer.batch, layer.group, layer.mesh, layer.hulls, layer.lids, layer.holes]) node?.removeFromParent()
    if (Array.isArray(layer.meshes)) for (const m of layer.meshes) m.removeFromParent()
  }
  marionetteTrial.clear()
  marionettes.begin()
  marionettes.end()
  if (ambience) { ambience.dispose(); ambience = null; window.v2ambience = null }
  if (conversations) { conversations.dispose(); conversations = talkRegion = null }
  if (christmas) { christmas.dispose(); christmas = window.v2christmas = null }
  if (towns) { towns.dispose(); towns = null }
  if (townsfolk) { townsfolk.dispose(); townsfolk = null; townHearths = null; sheets.dispose(); sheets = null }
  if (wildStriders) { wildStriders.dispose(); wildStriders = null }
  if (signposts) { signposts.dispose(); signposts = null }
  if (bridges) { bridges.dispose(); bridges = null }
  if (palisades) { palisades.dispose(); palisades = null; window.v2palisades = null }
  if (castles) { closeCastle(); castleFolk.dispose(); castleFolk = window.v2castleFolk = null; castles.dispose(); castles = null; window.v2castles = null }
  climb = null
  if (giants) { giants.dispose(); giants = null }
  if (boneDrakes) { boneDrakes.dispose(); boneDrakes = window.v2boneDrakes = drakeWorld = null }
  if (roadLines) { roadLines.removeFromParent(); for (const part of roadLines.children) { part.geometry.dispose(); part.material.dispose() } roadLines = null }
  townPlan = null
  roadPlan = null
  closeHouse()
  closeCave()
  dropCaveBuild()
  if (ambush) { ambush.dispose(); ambush = null }
  if (dreapers) { dreapers.dispose(); dreapers = null }
  beastGifts = null
  if (lithians) { lithians.dispose(); lithians = null }
  if (chimeskinks) { chimeskinks.dispose(); chimeskinks = null }
  if (rumpuses) { rumpuses.dispose(); rumpuses = null }
  if (caveMouths) { caveMouths.dispose(); caveMouths = null }
  items.clear()
  if (wildlife) petsIn.set(petRoom, wildlife.pets())
  if (hands) lanternsIn.set(petRoom, roomLanterns())
  if (nearPines) { nearPines.dispose(); nearPines = window.v2nearPines = null }
  for (const layer of [
    leafkin, villagers, hobs, entrances, dragons, roosts, creatureNet, handsNet, brawls, handovers, skeletons, wisps, treats, castleGhost, hands, snowmen, wildlife, spiders, fireflies, grasshoppers, butterflies, crabs, frogs, fishLeap, fish, seaweed,
    boats, rowboats, carrots, pumpkins, bones, mushrooms, litter, grass, ferns, trees, deadwood, litterCards, sticks, wildfire, rocks, roomProps, lamps, hearth, stools, boulders, shell, terrainWire, terrain,
  ]) gone(layer)
  buildScheduler.clear()
  if (overworld !== null && waterSurfaces === overworld.waterSurfaces) waterSurfaces.detach()
  else gone(waterSurfaces)
  lighting.clearLamps()
  leafkin = villagers = hobs = entrances =dragons = roosts = creatureNet = handsNet = brawls = handovers = skeletons = wisps = treats = castleGhost = hands =snowmen = wildlife = spiders = fireflies = grasshoppers = butterflies = crabs = frogs = fishLeap = fish = seaweed = null
  boats = rowboats = carrots = pumpkins = bones = mushrooms = litter = grass = ferns = trees = deadwood = litterCards = sticks = wildfire = rocks = roomProps = lamps = hearth = stools = boulders = shell = waterSurfaces = terrainWire = terrain = null
  roofPlants = []
  terrainTint = player = bodyPush = walk = height = layers = roomSpec = roomHeightmap = null
  camera.remove(deskHand)
  deskHand = null
  portalIn = null
}

/**
 * The world she is leaving for another (DESIGN.md §30): the view faded to
 * black, every layer down, the room's files up and its stack built against
 * them, her feet ARRIVE_M out from `site` facing along its normal -- a
 * village's own exit when `site` is null, since only its own build knows where
 * that is -- and the view faded back in on the new room. The
 * clock, the backpack, the net and what her hands hold come with her; a
 * creature in a hand does not, since its layer is gone -- it goes in the
 * backpack if there is room.
 */
async function bootRoom(room, site) {
  makeBlackout()
  ready = false
  // The wait she meets at a mouth, split three ways, because only the middle of
  // it is the room build the boot table breaks down: the fade she watches, the
  // teardown of the room she is leaving, and the build of the one she enters.
  const t0 = performance.now()
  await fade(1)
  const held = {}
  for (const key of HAND_KEYS) {
    const rec = hands.holding(key)
    if (rec !== null) held[key] = hands.pack(rec)
  }
  const t1 = performance.now()
  disposeRoom()
  const at = site === null ? null : { x: site.x + site.nx * ARRIVE_M, z: site.z + site.nz * ARRIVE_M }
  const t2 = performance.now()
  const { spawn } = await buildRoom(room, at)
  const t3 = performance.now()
  const face = site ?? roomSpec.exit
  faceAlong(face.nx, face.nz)
  restoreHeld(held)
  logSceneCensus()
  ready = true
  console.log(
    `[v2] room: ${room.id} at ${spawn.x.toFixed(1)}, ${spawn.z.toFixed(1)}` +
      ` -- fade ${bootFmtMs(t1 - t0)}, teardown ${bootFmtMs(t2 - t1)}, build ${bootFmtMs(t3 - t2)}`
  )
  await fade(0)
}

/** The other kind of creature body, by rebuilding this room around her where she stands, facing as she does. Not from inside a house. */
function swapPuppets() {
  if (!ready || indoors || cave || doorBusy) return
  setPuppetMode(puppetMode() === 'baked' ? 'skinned' : 'baked')
  const yaw = player.headYaw()
  const fx = Math.sin(yaw), fz = Math.cos(yaw), at = player.rig.position
  bootRoom(currentRoom, { x: at.x - fx * ARRIVE_M, z: at.z - fz * ARRIVE_M, nx: fx, nz: fz })
    .then(() => refreshQuestRow('puppets'))
    .catch(reportRuntimeError)
}

function makeBlackout() {
  if (blackout) return
  blackout = new THREE.Mesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }),
  )
  blackout.renderOrder = 1e6
  blackout.frustumCulled = false
  blackout.visible = false
  camera.add(blackout)
}

/**
 * Into house `e` (RoomProps.entries) under the fade, inside its door. The
 * village goes on around it unseen.
 */
async function enterHouse(open) {
  doorBusy = true
  if (ambience) sound.play('door', { bus: 'near', gain: 0.3 })
  makeBlackout()
  ready = false
  await fade(1)
  await open()
  const o = indoors.view.group.position
  player.teleportTo(o.x + indoors.room.doorIn.x, o.z + indoors.room.doorIn.z)
  faceAlong(-indoors.door.nx, -indoors.door.nz)
  ready = true
  await fade(0)
  doorBusy = false
}

/** The save's house, castle or cave open again, her standing outside it at the save's x, y, z, and her put where in it the save says. */
async function intoSaved(doc) {
  if (doc.house) await intoSavedHouse(doc.house)
  if (doc.castle) await intoSavedCastle(doc.castle, [doc.x, doc.y, doc.z])
  if (doc.cave) await intoSavedCave(doc.cave, { x: doc.x, y: doc.y, z: doc.z })
}

/** A saved game's house open again, and her beside the bed she slept in, facing away from it as if just up, or where she stood. */
async function intoSavedHouse(house) {
  if (house.town) {
    await townsfolk.lazy.need()
    await openTownHouse(house.town.t, house.town.i)
  } else {
    await villagers.ready
    villagers.settle(clock.seconds)
    await openHouse(roomProps.entries()[house.k])
  }
  if ('bed' in house) standBesideBed(house.bed)
  else {
    const o = indoors.view.group.position
    player.teleportTo(o.x + house.at[0], o.z + house.at[2], o.y + house.at[1])
  }
  // As getUp leaves her: beside a bed is within its reach, and a save made on one must not lay her straight back in it.
  feetWereOnBed = true
}

/** A saved game's castle open again, and her beside the bed she slept in or where she stood. `back` (world) is the ground outside the door she came in by. */
async function intoSavedCastle(castle, back) {
  openCastle(await castles.whenBuilt(castle.site), back)
  if ('bed' in castle) {
    if (!inCastle.beds[castle.bed]) throw new Error(`v2: the save's castle ${castle.site} has no bed ${castle.bed}`)
    inCastle.stone.hint = inCastle.beds[castle.bed].floor
    standBesideBed(castle.bed)
  } else {
    const [x, y, z] = castle.at
    inCastle.stone.hint = y
    player.teleportTo(x, z, y)
  }
  castles.arrived(player.originPosition())
  feetWereOnBed = true
}

/** A saved game's cave open again by the door she came in by, and her where she stood, facing as the save turned her. `back` (world) is where she came in from. */
async function intoSavedCave(c, back) {
  const sys = caveSites.systems[c.sys]
  // Not thrown: an error here would end every load of this save.
  if (!sys) { reportWarning(`[v2] the save's cave system ${c.sys} is not sited: she is left outside`); return }
  const f = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
  const [x, y, z] = c.at
  try {
    await openCave(sys, c.door, back, { x, y, z, dx: f.x, dz: f.z })
  } catch (err) {
    // Caught here so the load round it goes on, with her at `back`.
    reportRuntimeError(err)
  }
}

// The room she is in as her hands' world (Hands.setWorld), or null: a thing let go in a house or a castle falls to that room's floor, and one within `r` of (x, z) and over `floor` lies in it.
const DRY = { levelAt: () => null, flowAt: (x, z, out) => { out.x = out.z = 0; return 0 } }
let handsRoom = null
function handsInto(room, inner) {
  handsRoom = room
  hands.setWorld(room.id, inner, DRY)
}
function handsOut() {
  handsRoom = null
  if (hands) hands.setWorld('overworld', walk, waterSurfaces)
}
function handsWorldAt(x, y, z) {
  if (y <= CAVE_OY / 2) return cave === null ? 'caves' : caveWorld(cave.sys)
  return handsRoom !== null && y > handsRoom.floor && Math.hypot(x - handsRoom.x, z - handsRoom.z) < handsRoom.r ? handsRoom.id : 'overworld'
}

/** House `e`'s room rolled off the village's seed, set down past the village's disc on its own floor above whatever ground is there, its residents in and her walk swapped for its own; where she stands in it is the caller's. */
async function openHouse(e) {
  const room = rollInterior({ seed: villageSeed(), index: e.k, height: e.height })
  const ox = roomBounds.x + roomBounds.r + 40 + e.k * 10, oz = roomBounds.z
  let top = -Infinity
  for (let x = -room.R - 1; x <= room.R + 1; x += 0.5) for (let z = -room.R - 1; z <= room.R + 1; z += 0.5) top = Math.max(top, height.heightAt(ox + x, oz + z))
  const oy = top + 0.5
  const view = new InteriorView(room, await loadInteriorTextures(), ox, oy, oz, mushrooms, lighting.uniforms.uTorch)
  scene.add(view.group)
  const inner = new WalkSurface(flatField(oy), new InteriorStone(room, ox, oy, oz), { trunkAt: () => null }, { scale: herScale() })
  inner.flyThrough = true
  const home = villagers.graph.doorNodes[e.k]
  const who = villagers.all.filter((c) => c.home === home && c.state === 'inside').map((c) => ({ id: c.id, size: c.size, pace: c.pace, feast: c.feast }))
  const within = { x: ox, z: oz, r: room.R + 1, floor: oy - 0.5 }
  houseHost.update(within, { x: ox, y: oy, z: oz }, netplay.id, peerHeadsNow(), clock.seconds)
  const residents = new Residents(scene, room, { asset: villagers.asset, plain: villagers.plain, patch: (m) => lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-villagers' }), sitY: villagers.sitY, who, seed: villageSeed(), ox, oy, oz, hands, mushrooms, hour: () => clock.hour, net: houseHost, folk: (id) => villagers.all.find((c) => c.id === id), ...leafkinHands })
  const rDoor = rAt(room.rs, Math.PI)
  indoors = { e, back: e.back, room, within, view, chest: null, residents, talk: { residents, t: null }, door: { x: ox - rDoor, y: oy, z: oz, nx: -1, nz: 0 }, outside: walk }
  if (sound) sound.setIndoors(true)
  walk = window.v2walk = inner
  player.setGround(inner)
  peerAvatars.ground(inner)
  handsInto({ id: `house ${e.k}`, ...within }, inner)
  console.log(`[v2] house ${e.k}: ${room.items.length} things, ${room.windows.length} windows, ${room.loft ? 'a loft' : 'no loft'}, ${residents.all.length} at home`)
}

/** Town `t`'s building `i` (design/38-town-interiors.md): its door face outside as an entry, its outward normal and the step before it. */
function townDoor(t, i) {
  const b = townPlan.towns[t].buildings[i], d = b.plan.door
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw)
  const x = b.x + d.x * c + d.z * s, z = b.z - d.x * s + d.z * c, y = b.y + b.plan.floorY
  return { x, y, z, nx: s, nz: c, back: { x: x + s * 0.8, y, z: z + c * 0.8 } }
}

/** The townsfolk of town `t`'s building `i` indoors now, by id; none while the town sleeps. */
function townInside(t, i) {
  const alive = townsfolk.alive.get(t)
  if (!alive) return new Map()
  const home = alive.life.graph.doors[i]
  return new Map(alive.life.all.filter((c) => c.home === home && c.state === 'inside' && !c.missing).map((c) => [c.id, c]))
}

/** Town `t`'s building `i` rolled at twice its size, set down 250 m over it on its own floor, its folk in and her walk swapped for its own; where she stands in it is the caller's. */
async function openTownHouse(t, i) {
  const b = townPlan.towns[t].buildings[i]
  const cellar = caveSites.cellarOf.has(t * 256 + i) ? caveSites.cellarOf.get(t * 256 + i) : null
  const room = rollTownInterior({ seed: SEED, index: t * 256 + i, plan: b.plan, wealth: b.wealth, shop: b.trade === 'potions' || b.trade === 'inn' ? b.trade : null, cellar: cellar !== null })
  const ox = b.x, oy = b.y + 250, oz = b.z
  const view = new TownInteriorView(room, await loadInteriorTextures(), ox, oy, oz, lighting.uniforms.uTorch)
  const chestMesh = await innChest(room, view.group)
  scene.add(view.group)
  const inner = new WalkSurface(townGround(room, ox, oy, oz), new TownInteriorStone(room, ox, oy, oz), { trunkAt: () => null }, { scale: herScale() })
  inner.flyThrough = true
  const who = [...townInside(t, i).values()].map((c) => ({ id: c.id, body: c.body, size: c.size, pace: c.pace }))
  const residents = new TownResidents(scene, room, { bodies: townsfolk.bodies, pools: townsfolk.pools, patch: (m) => lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-townsfolk' }), who, town: t, fed: (key, into) => townsfolk.fedNow(key, into), seed: SEED, ox, oy, oz, hour: () => clock.hour })
  townsfolk.inside = residents
  const e = townDoor(t, i)
  indoors = { town: { t, i }, e, back: e.back, room, view, chest: chestMesh, residents, talk: { residents, t }, door: { x: ox + room.door.x, y: oy, z: oz + room.door.z, nx: room.door.nx, nz: room.door.nz }, cellar, outside: walk }
  if (sound) sound.setIndoors(true)
  walk = window.v2walk = inner
  player.setGround(inner)
  peerAvatars.ground(inner)
  handsInto({ id: `town ${t} ${i}`, x: ox, z: oz, r: 2 * room.R, floor: oy - 20 }, inner)
  const pot = hearthPot(room)
  if (christmas !== null) christmas.enterRoom([{ id: `t${t}.${i}`, x: ox + pot.x, y: oy + pot.y, z: oz + pot.z, r: pot.r }])
  console.log(`[v2] town ${t} ${b.kind} ${i}: ${room.items.length} things, ${room.rooms.length} rooms, ${room.windows.length} windows, ${room.upper ? 'two floors' : 'one floor'}, ${residents.all.length} at home`)
}

/** Back out of the house she is in, onto its landing before the door (not the awning over it), facing away from it. */
async function leaveHouse() {
  doorBusy = true
  if (ambience) sound.play('door', { bus: 'near', gain: 0.3 })
  makeBlackout()
  ready = false
  await fade(1)
  const { e, back } = indoors
  closeHouse()
  player.teleportTo(back.x, back.z, back.y)
  faceAlong(e.nx, e.nz)
  ready = true
  await fade(0)
  doorBusy = false
}

/** The house's view and residents down and the village walk hers again; nothing when she is outdoors. */
function closeHouse() {
  if (!indoors) return
  chestPanel.hide()
  // The chest's geometry and material are kept for the next inn, out of the view's dispose.
  if (indoors.chest !== null) indoors.chest.removeFromParent()
  indoors.view.dispose()
  indoors.residents.dispose()
  if (indoors.town) townsfolk.inside = null
  for (const o of houseHidden) o.visible = true
  houseHidden.clear()
  if (sound) sound.setIndoors(false)
  walk = window.v2walk = indoors.outside
  if (player) player.setGround(walk)
  peerAvatars.ground(walk)
  handsOut()
  if (christmas !== null) christmas.enterRoom([])
  indoors = null
}

/** After the step, by or in a castle: through its door or hatch, or onto its rope (Castles.portalAt). True while she is in one. */
function castleTest() {
  if (castles === null || doorBusy || cave !== null || indoors || player.th !== walk) return inCastle !== null
  const feet = player.originPosition()
  if (inCastle) inCastle.stone.hint = feet.y
  const act = castles.portalAt(feet, portalFrom)
  if (act === null) return inCastle !== null
  if (act.kind === 'rope') {
    const [x, y, z] = act.at
    climb.startRope({ x, z, top: y, bottom: walk.heightAt(x, z, y - 1.5) })
  } else if (act.kind === 'locked') tryDungeonDoor(act)
  else if (act.kind === 'enter' && act.ward >= 0 && !(wardMasks(act.site).open & (1 << act.ward))) {
    if (ambience) sound.play('flintClick', { bus: 'near', rate: 0.5, gain: 0.6 })
    const [x, y, z] = act.back
    if (conversations) conversations.say('Warded door', 'A ward seals it from within. Its gem must lie on the other side.', { x, y: y + 1.6, z })
  } else castlePortal(act).catch(reportRuntimeError)
  return inCastle !== null
}

/** At a castle's locked dungeon door (`act` from Castles.portalAt): open for good if she has its iron key in hand or pack. */
function tryDungeonDoor(act) {
  if (carriesKey()) {
    castles.unlock(act.site)
    loot.take(place('k', castleKey(act.site)), DUNGEON_BITS.unlocked)
    if (ambience) sound.play('door', { bus: 'near', rate: 0.8, gain: 0.4 })
    return
  }
  if (ambience) sound.play('flintClick', { bus: 'near', rate: 0.5, gain: 0.6 })
  const [x, y, z] = act.at
  if (conversations) conversations.say('Locked door', 'It will not budge. Somewhere in the castle there must be a key.', { x, y, z })
}

const carriesKey = () => HAND_KEYS.some((k) => hands.holding(k)?.kind === 'key') || backpack.some((s) => s !== null && s.kind === 'key')

/** A key taken from the ledger can still be lost (a reload drops what was in hand), and none other opens the dungeon: while its door is locked and she carries none, another lies where the first did. */
function laySpareKey(k, x, y, z) {
  if (loot.taken(k, DUNGEON_BITS.unlocked) || carriesKey()) return
  for (let bit = DUNGEON_BITS.key; bit < DUNGEON_BITS.spare + DUNGEON_BITS.spares; bit = bit === DUNGEON_BITS.key ? DUNGEON_BITS.spare : bit + 1) {
    if (loot.taken(k, bit)) continue
    if (bit !== DUNGEON_BITS.key) items.lay(k, bit, 'key', x, y, z)
    return
  }
}

/** Through castle portal `act` under the fade: in or out of its interior. */
async function castlePortal(act) {
  doorBusy = true
  if (ambience) sound.play('door', { bus: 'near', gain: 0.3 })
  makeBlackout()
  ready = false
  await fade(1)
  if (act.kind === 'enter') openCastle(act.site, act.back)
  else if (act.kind === 'leave') closeCastle()
  const [x, y, z] = act.at
  if (inCastle) inCastle.stone.hint = y
  player.teleportTo(x, z, y)
  faceAlong(act.face[0], act.face[1])
  castles.arrived(player.originPosition())
  ready = true
  await fade(0)
  doorBusy = false
}

/** Castle `site`'s interior up and her walk swapped for its own; `back` (world) is where a save puts her. */
function openCastle(site, back) {
  const stone = castles.openInterior(site)
  if (loot.taken(place('k', castleKey(site)), DUNGEON_BITS.unlocked)) castles.unlock(site)
  const wm = wardMasks(site)
  castles.setWards(wm.open, wm.spent)
  const inner = new WalkSurface(flatField(stone.base), stone, { trunkAt: () => null }, { scale: herScale() })
  inner.flyThrough = true
  inCastle = { site, back: { x: back[0], y: back[1], z: back[2] }, stone, outside: walk, beds: castles.bedsInside() }
  if (sound) sound.setIndoors(true, { stone: true })
  walk = window.v2walk = inner
  player.setGround(inner)
  peerAvatars.ground(inner)
  handsInto({ id: `castle ${site.id}`, x: site.x, z: site.z, r: 150, floor: stone.base - 1 }, inner)
  if (christmas !== null) christmas.enterRoom(castles.cauldronsInside().map((c, i) => ({ id: `c${castleKey(site)}.${i}`, ...c })))
  const plan = castles.planOf(site)
  skeletons.intoCastle(site, plan.hideout, stone.oy, inner)
  castleGhost.into(site, plan.ghost, stone.oy)
  castleGhost.dress().catch(reportRuntimeError)
}

/** The castle's interior down and the overworld walk hers again; nothing when she is not in one. */
function closeCastle() {
  if (!inCastle) return
  runePanel.hide()
  if (wardHum !== null) wardHum.stop()
  castles.closeInterior()
  for (const o of castleHidden) o.visible = true
  castleHidden.clear()
  if (sound) sound.setIndoors(false)
  walk = window.v2walk = inCastle.outside
  if (skeletons) skeletons.outside(walk)
  if (castleGhost) castleGhost.outside()
  if (player) player.setGround(walk)
  peerAvatars.ground(walk)
  handsOut()
  if (christmas !== null) christmas.enterRoom([])
  inCastle = null
}

/** After the step, in a village or by a town: the house door her feet just went through, in or out. True when one did. */
function houseTest(blink) {
  const village = currentRoom.village && roomProps && villagers?.loaded
  if (doorBusy || !(indoors || village || (townsfolk && townsfolk.loaded))) return false
  const feet = player.originPosition()
  const sx = feet.x - portalFrom.x, sz = feet.z - portalFrom.z
  const step = Math.hypot(sx, sz)
  const through = (x, z, nx, nz, inward) => {
    const out = (feet.x - x) * nx + (feet.z - z) * nz, side = Math.abs((feet.x - x) * nz - (feet.z - z) * nx)
    if (blink) return Math.hypot(out, side) <= HOUSE_DOOR.blink
    return side <= HOUSE_DOOR.side && Math.abs(out) <= HOUSE_DOOR.walk && step > 0 && (inward * -(sx * nx + sz * nz)) / step >= HOUSE_DOOR.into
  }
  if (indoors) {
    const c = indoors.cellar, o = indoors.view.group.position
    const k = indoors.room.cellar
    // The cellar door, at the foot of its stair: her feet in the well and within `walk` of its face.
    if (c && within(k.hole, feet.x - o.x, feet.z - o.z) && (k.door.x + o.x - feet.x) * k.nx + (k.door.z + o.z - feet.z) * k.nz <= HOUSE_DOOR.walk) {
      const sys = caveSites.systems[c.system]
      enterCave(sys, sys.mouths.length + sys.cellars.indexOf(c.id), indoors.back).catch(reportRuntimeError)
      return true
    }
    const d = indoors.door
    if (!through(d.x, d.z, d.nx, d.nz, -1)) return false
    leaveHouse().catch(reportRuntimeError)
    return true
  }
  if (village) {
    for (const e of roomProps.entries()) {
      if (Math.abs(feet.y - e.y) > HOUSE_DOOR.rise || !through(e.x, e.z, e.nx, e.nz, 1)) continue
      enterHouse(() => openHouse(e)).catch(reportRuntimeError)
      return true
    }
    return false
  }
  for (const t of townsfolk.alive.keys()) {
    const town = townPlan.towns[t]
    if (Math.hypot(feet.x - town.x, feet.z - town.z) > town.radius + 10) continue
    for (let i = 0; i < town.buildings.length; i++) {
      const e = townDoor(t, i)
      if (Math.abs(feet.y - e.y) > HOUSE_DOOR.rise || !through(e.x, e.z, e.nx, e.nz, 1)) continue
      enterHouse(() => openTownHouse(t, i)).catch(reportRuntimeError)
      return true
    }
  }
  return false
}

// A house by its index from the console: `v2house(3)` in a village's, `v2house(0, 2)` town 0's building 2, `v2house(null)` out.
window.v2house = (k, i) => (k === null ? leaveHouse() : enterHouse(i === undefined ? () => openHouse(roomProps.entries()[k]) : () => openTownHouse(k, i)))

// --- caves (design/39-caves.md) ----------------------------------------------
// Every cave is built CAVE_OY under the overworld at its plan's own x, z, so a peer in the same cave stands where she does with nothing new on the wire.
const CAVE_OY = -2000
const caveWorld = (sys) => `cave ${sys.id}`
// The overworld's mouths and systems (caves/sites.js), and their tunnels (render/cave-mouths.js); null in a village.
let caveSites = null
let caveMouths = null
// The system she is in or going into, planned and meshed only under the entry fade (planCave holds the main thread): { sys, plan, room, veins, near (resolves once the chunks round her arrival are in) and nearIn (resolves it) }.
let caveBuild = null
// The way into or out of a cave she is on, from caveDoorway to endDoorway, or null: { back (where she is put if it fails), gone (resolves when it ends), end, late }.
let doorway = null
// A way that takes longer than this has failed: the worker died, or a program never linked.
const DOORWAY_MS = 60000
// A second error this soon after a rescue is not the cave's, and ends the game.
const RESCUE_GAP_MS = 10000
let rescuedAt = -Infinity
// The cave she is in: { sys, door (her way in), back (the apron before its mouth), walk, outside }, or null.
let cave = null
let caveWorker = null
let caveJob = 0
// Underground, every scene child but these is hidden each frame (several layers set their own visibility), and caveHidden put back as she surfaces.
const caveKeep = new Set()
const caveHidden = new Set()
let caveLeadAt = 0, caveFoxAt = 0
// The parts of this cave's frame that threw (cavePart), done without until she next goes in.
const caveBroken = new Set()
// The clock at the last stepCave, for the cave probe's dt.
let caveReflectAt = 0
// When her sword last cut each cave spider, dreaper, Chimeskink and Rumpus (singe.js recut), keyed system seed and its id.
const spiderCuts = new Map()
const dreaperCuts = new Map()
const chimeskinkCuts = new Map()
const rumpusCuts = new Map()
let slashesRung = 0
// In a house, the same hiding: everything but its view and residents, put back by closeHouse.
const houseKeep = new Set()
const houseHidden = new Set()
// In a castle, the same: everything but its interior and who is in it, put back by closeCastle.
const castleKeep = new Set()
const castleHidden = new Set()
// The chalk lumps of the system meshed, for her hands; and a pen a hand, its strokes on the system she is in.
const chalkStones = new ChalkStones()
for (const m of chalkStones.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-chalk' })
// The boulders' stone tile, worn by the cave rock and the chalk lumps.
const caveStone = new THREE.TextureLoader().load('rocks/stone.png')
caveStone.colorSpace = THREE.SRGBColorSpace
caveStone.wrapS = caveStone.wrapT = THREE.RepeatWrapping
caveStone.anisotropy = 4
chalkStones.setStone(caveStone)
// The cave's small mushrooms, for her hands.
const caveCaps = new CaveCaps()
// The interiors' wood grain, worn by the cave's torch sticks and cellar doors.
const caveGrain = (await loadInteriorTextures()).grain
const chalkPens = Object.fromEntries(HAND_KEYS.map((key) => [key, new ChalkPen((pts) => chalk.draw(cave.sys.seed, pts, cave.sys.cx, cave.sys.cz))]))
// How far off the rock a held lump's centre still draws: its radius and a little.
const CHALK_TOUCH_M = 0.1
let chalkShown = -1
let chalkLive = 0
const chalkAt = [0, 0, 0]
const chalkFrame = new THREE.Matrix4()
const chalkTip = new THREE.Vector3()
const chalkRay = new THREE.Raycaster()
const chalkNdc = new THREE.Vector2()
// A headset hand holding chalk off the rock draws, while its trigger is held, where its pointer meets the rock within DESK_CLICK_M; this beam shows that reach.
// It hangs under the grip, so its length is in her own metres.
const chalkBeams = new Map(xrHands.map((xrHand) => {
  const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), new THREE.LineBasicMaterial({ color: 0xffffff, toneMapped: false }))
  beam.visible = false
  beam.position.copy(xrHand.rayOrigin)
  beam.quaternion.setFromUnitVectors(Z_AXIS, xrHand.rayDirection)
  xrHand.grip.add(beam)
  worldProbe.exclude(beam)
  return [xrHand.key, beam]
}))

/** The overworld's cave systems over the world plan's mouths; then the clefts behind them, cut into `layers` before the terrain first reads them. */
function siteCaves(mouths, townPlan) {
  const t0 = performance.now()
  const cellars = siteCellars(townPlan.towns, SEED)
  const systems = groupSystems(mouths, SEED, cellars)
  console.log(`[v2] caves: ${mouths.length} mouths and ${cellars.length} cellars in ${systems.length} systems, sited in ${(performance.now() - t0).toFixed(0)} ms`)
  return { mouths, cellars, systems, cellarOf: new Map(cellars.map((c) => [c.t * 256 + c.i, c])) }
}

/** System `sys` planned here and streamed from the worker round her (caves/stream.js), the chunks round `from` (cave space: world less CAVE_OY in y) first, by default its door `door`'s; the build already this system's, asked again for the rock round `from`. */
function buildCave(sys, door, from = null) {
  if (caveBuild !== null && caveBuild.sys === sys) {
    const { room } = caveBuild, at = from ?? caveBuild.plan.doors[door]
    caveBuild.near = new Promise((resolve) => { caveBuild.nearIn = resolve })
    room.streamAt = { x: at.x, y: at.y, z: at.z }
    caveWorker.postMessage({ id: caveJob, at: room.streamAt, drop: room.dropped, near: true })
    room.dropped = []
    return caveBuild
  }
  dropCaveBuild()
  const t0 = performance.now()
  const entries = caveEntries(sys, caveSites.mouths, caveSites.cellars)
  const plan = planCave({ seed: sys.seed, entries })
  const planMs = performance.now() - t0
  // The worker meshes from this plan's graph, so it starts while the room is put together here.
  const id = ++caveJob
  if (caveWorker === null) {
    caveWorker = new Worker(new URL('./caves/worker.js', import.meta.url), { type: 'module' })
    caveWorker.onerror = (e) => caveWorkerLost(new Error(`v2 cave worker: ${e.message} (${e.filename}:${e.lineno})`))
    caveWorker.onmessageerror = () => caveWorkerLost(new Error('v2 cave worker: a message would not decode'))
  }
  const at = from ?? plan.doors[door]
  caveWorker.postMessage({ id, seed: sys.seed, graph: plan.graph, lights: plan.lights, from: { x: at.x, y: at.y, z: at.z } })
  const room = new CaveRoom(plan, CAVE_OY, lighting, caveStone, caveGrain, propTextures, sky.uniforms, mushrooms.pool.shapes)
  room.probe.exclude(...worldProbe.hidden)
  const boneSpots = boneSites(plan), skeletonSpots = boneSpots.filter((s) => !s.drake)
  room.layBones(skeletonSpots, bones.bank)
  // The cave spiders are the woods' shipped spider, drawn once it lands.
  shippedSpider().then((asset) => { if (caveBuild !== null && caveBuild.room === room) room.spiders.setAsset(asset) }).catch(reportRuntimeError)
  // The veins are the items they yield, drawn once those have landed.
  if (itemsLanded === null) throw new Error('cave build before bootWorld loaded the items')
  itemsLanded.then(() => { if (caveBuild !== null && caveBuild.room === room) room.veins.setLooks(items.worn) }).catch(reportRuntimeError)
  chalkStones.setRoom(room)
  caveCaps.setRoom(room)
  chalkShown = -1
  caveBuild = { sys, plan, planMs, room, veins: veinsOf(room), near: null, nearIn: null, drakes: drakeCave(plan, CAVE_OY, boneSpots, (s) => room.rockColour(s.x, s.y, s.z)), ribs: caveRibs(skeletonSpots, bones.bank, CAVE_OY) }
  caveBuild.near = new Promise((resolve) => { caveBuild.nearIn = resolve })
  room.setMined(minedOf(sys.seed, caveBuild.veins))
  const build = caveBuild
  caveWorker.onmessage = (ev) => {
    const d = ev.data
    if (d.id !== caveJob) return
    if (d.type === 'chunk') for (const t of d.tiers) room.addChunk({ key: d.key, ...t })
    else if (d.type === 'near') build.nearIn()
    else if (d.type === 'bad') reportWarning(`[v2] cave ${sys.id}: chunk ${d.key} did not mesh, a hole in the rock: ${d.message}`)
    else console.log(`[v2] cave ${sys.id}: ${room.chunks.size} of ${d.chunks} chunks meshed in ${(performance.now() - t0).toFixed(0)} ms`)
  }
  room.stream = (to, drop) => caveWorker.postMessage({ id, at: to, drop })
  return caveBuild
}

function dropCaveBuild() {
  if (caveBuild === null) return
  if (cave !== null) throw new Error('v2: dropping the cave she is in')
  const { room } = caveBuild
  caveBuild = null
  caveJob++
  if (caveWorker !== null) caveWorker.postMessage({ id: caveJob, cancel: true })
  spared('chalk', () => chalkStones.setRoom(null))
  spared('cave caps', () => caveCaps.setRoom(null))
  spared('dreapers', () => dreapers.setCave(null))
  spared('lithians', () => lithians.setCave(null))
  spared('chimeskinks', () => chimeskinks.setCave(null))
  spared('rumpuses', () => rumpuses.setCave(null))
  spared('rock', () => room.dispose())
}

/** `err` from underground, told as loudly as one that ends the game. */
function tellCaveError(err, message) {
  console.error(err)
  reportFatal(err)
  reportWarning(message)
  try {
    uploadCrashTrace(err)
  } catch (traceErr) {
    console.error('[v2] could not cut a crash trace', traceErr)
  }
}

/** `step` run; if it throws, that is told and the game goes on without it. False if it threw. */
function spared(what, step) {
  try {
    step()
    return true
  } catch (err) {
    tellCaveError(err, `[v2] a cave went on without its ${what}: ${err && err.message}`)
    return false
  }
}

/** One part of the cave's frame that the rest can do without: after a throw it is left out, `quit` putting it away, until she next goes into a cave. */
function cavePart(what, step, quit) {
  if (caveBroken.has(what) || spared(what, step)) return
  caveBroken.add(what)
  spared(what, quit)
}

// The worker is done for: the next cave starts another. Her cave goes with it; with her above ground, only the system kept for her return.
function caveWorkerLost(err) {
  caveWorker.terminate()
  caveWorker = null
  if (cave !== null || doorway !== null) { reportRuntimeError(err); return }
  reportWarning(err.message)
  dropCaveBuild()
}

/** Her on the way into or out of a cave, until endDoorway: an error meanwhile puts her at `back` (world). Whoever awaits under it must see `doorway` still theirs after. */
function caveDoorway(back) {
  endDoorway()
  const d = { back, late: setTimeout(() => reportRuntimeError(new Error(`v2: a cave's door took over ${DOORWAY_MS / 1000} s`)), DOORWAY_MS) }
  d.gone = new Promise((resolve) => { d.end = resolve })
  return (doorway = d)
}

function endDoorway() {
  if (doorway === null) return
  clearTimeout(doorway.late)
  doorway.end()
  doorway = null
}

// Her out of the cave she is in or on the way into or out of, put back where she came in from, and `err` told as loudly as a fatal one: whatever breaks underground costs her the cave and not the game. False with no cave to leave, on a second error within RESCUE_GAP_MS, or with the GPU gone.
caveRescue = (err) => {
  if ((cave === null && doorway === null) || renderer.getContext().isContextLost()) return false
  const now = performance.now()
  if (now - rescuedAt < RESCUE_GAP_MS) return false
  rescuedAt = now
  tellCaveError(err, `[v2] a cave failed and put her back outside: ${err && err.message}`)
  const { back } = cave ?? doorway
  // What an error mid-capture leaves set.
  renderer.setRenderTarget(null)
  renderer.xr.enabled = true
  closeHouse()
  closeCave()
  dropCaveBuild()
  player.teleportTo(back.x, back.z, back.y)
  const yaw = player.headYaw()
  if (wildlife) spared('pets', () => wildlife.goUp(back, Math.sin(yaw), Math.cos(yaw), clock.seconds))
  if (frogs) spared('frogs', () => frogs.goUp(back, Math.sin(yaw), Math.cos(yaw)))
  ready = true
  doorBusy = false
  if (blackout) fade(0)
  return true
}

/** After the step: into the mouth her feet just walked into, or underground, out by the door she walked back to. True while she is in a cave or going in. */
function caveTest() {
  if (cave === null && caveMouths === null) return false
  if (doorBusy) return cave !== null
  const feet = player.originPosition()
  if (cave === null) {
    const m = caveMouths.entered(feet.x, feet.y, feet.z)
    if (m === null) return false
    enterMouth(m).catch(reportRuntimeError)
    return true
  }
  const doors = caveBuild.plan.doors
  for (let i = 0; i < doors.length; i++) {
    const d = doors[i]
    // Out once she nears the mouth or steps past it into the flare; a cellar's door, as a house's, only once she walks up to its face.
    const back = (d.mx - feet.x) * d.dx + (d.mz - feet.z) * d.dz, side = Math.abs((feet.x - d.mx) * d.dz - (feet.z - d.mz) * d.dx)
    const out = d.cellar ? -back <= HOUSE_DOOR.walk && side < HOUSE_DOOR.side : Math.hypot(feet.x - d.mx, feet.z - d.mz) <= EXIT_R || (back > 0 && back < 6 && side < 3)
    if (!out || Math.abs(feet.y - (d.my + CAVE_OY)) > 1.5) continue
    leaveCave(i).catch(reportRuntimeError)
    break
  }
  return true
}

/** In by mouth `m` (caveMouths'), from wherever she stands. */
function enterMouth(m) {
  const sys = caveSites.systems[m.system]
  return enterCave(sys, sys.mouths.indexOf(m.id), caveMouths.apron(m))
}

/** Into system `sys` by its door `door` (caveEntries' order) under the fade (openCave), her feet at that door inside, facing in. */
async function enterCave(sys, door, back) {
  doorBusy = true
  if (indoors !== null && ambience) sound.play('door', { bus: 'near', gain: 0.3 })
  makeBlackout()
  ready = false
  await fade(1)
  if (!(await openCave(sys, door, back))) { doorBusy = false; return }
  const d = caveBuild.plan.doors[door]
  faceAlong(d.dx, d.dz)
  ready = true
  await fade(0)
  doorBusy = false
}

/** System `sys` open round `at` (world feet, and the way she faces, `dx`, `dz`; by default inside door `door`, facing in) with its walk hers and her feet at `at`: the house she is in shut, her pets brought down. `door` (caveEntries' order) is the one she came in by and `back` where she came in from, which leaving and a save go by. Waits on the worker for the rock round her; false if she was taken elsewhere meanwhile. */
async function openCave(sys, door, back, at = null) {
  const way = caveDoorway(back)
  closeHouse()
  if (wildStriders && wildStriders.riding) wildStriders.letGo()
  const t0 = performance.now(), fresh = caveBuild === null || caveBuild.sys !== sys
  const { plan, planMs, room, near } = buildCave(sys, door, at && { x: at.x, y: at.y - CAVE_OY, z: at.z })
  if (at === null) { const d = plan.doors[door]; at = { x: d.x, y: d.y + CAVE_OY, z: d.z, dx: d.dx, dz: d.dz } }
  const tBuilt = performance.now()
  await Promise.race([near, way.gone])
  if (doorway !== way) return false
  const tNear = performance.now()
  const inner = new CaveWalk(plan.field, plan.graph, plan.props.obstacles, CAVE_OY)
  inner.addBody(caveBuild.ribs)
  inner.addBody(lithians)
  if (boneDrakes) inner.addBody(boneDrakes.bodiesOf(caveBuild.drakes))
  scene.add(room.group)
  caveBroken.clear()
  cavePart('dreapers', () => dreapers.setCave(room), () => dreapers.setCave(null))
  cavePart('lithians', () => lithians.setCave(room), () => lithians.setCave(null))
  cavePart('chimeskinks', () => chimeskinks.setCave(room), () => chimeskinks.setCave(null))
  cavePart('rumpuses', () => rumpuses.setCave(room), () => rumpuses.setCave(null))
  await Promise.race([room.warm(renderer, scene, camera), way.gone])
  if (doorway !== way) { room.group.removeFromParent(); return false }
  const tWarm = performance.now()
  cave = { sys, door, back, walk: inner, outside: walk, fishSeed: fish.seed }
  if (sound) sound.setIndoors(true)
  hideTeleport()
  inner.hintY = at.y
  walk = window.v2walk = inner
  skeletons.intoCave(sys, plan.graph, CAVE_OY, inner)
  player.setGround(inner)
  peerAvatars.ground(inner)
  hands.setWorld(caveWorld(sys), inner, inner.looseWater())
  const pools = inner.fishWorld()
  aimFish(pools.bed, pools.water, pools.spots, sys.seed, at.x, at.z)
  player.teleportTo(at.x, at.z, at.y)
  if (wildlife) wildlife.goUnder(inner, back, at, clock.seconds)
  if (frogs) frogs.goUnder(inner, back, at)
  for (const l of [crabs, snowmen, wildStriders]) if (l) l.wait = back
  const ms = (t) => t.toFixed(0)
  reportLog(`[v2] into cave ${sys.id} by door ${door} of ${sys.mouths.length} mouths and ${sys.cellars.length} cellars, at ${ms(at.x)}, ${ms(at.y)}, ${ms(at.z)}, in ${ms(performance.now() - t0)} ms: ${fresh ? `plan ${ms(planMs)}, room ${ms(tBuilt - t0 - planMs)}` : `built already ${ms(tBuilt - t0)}`}, near rock ${ms(tNear - tBuilt)}, warm ${ms(tWarm - tNear)}`)
  endDoorway()
  return true
}

/** Out of the cave by its door `i`: onto the apron before a mouth, facing away from the cliff, or through a cellar's door to the foot of its stair, facing up it. */
async function leaveCave(i) {
  doorBusy = true
  makeBlackout()
  ready = false
  await fade(1)
  if (cave === null) { doorBusy = false; return }
  const { sys, back } = cave
  closeCave()
  const way = caveDoorway(back)
  if (i < sys.mouths.length) {
    const m = caveSites.mouths[sys.mouths[i]]
    const at = caveMouths.apron(m)
    player.teleportTo(at.x, at.z, at.y)
    faceAlong(m.nx, m.nz)
    if (wildlife) wildlife.goUp(at, m.nx, m.nz, clock.seconds)
    if (frogs) frogs.goUp(at, m.nx, m.nz)
  } else {
    const c = caveSites.cellars[sys.cellars[i - sys.mouths.length]]
    if (ambience) sound.play('door', { bus: 'near', gain: 0.3 })
    await townsfolk.lazy.need()
    if (doorway === way) await openTownHouse(c.t, c.i)
    if (doorway !== way) { doorBusy = false; return }
    const o = indoors.view.group.position, d = indoors.room.cellar
    player.teleportTo(o.x + d.door.x - d.nx * CELLAR.foot, o.z + d.door.z - d.nz * CELLAR.foot)
    faceAlong(-d.nx, -d.nz)
    // Her pets wait outside the house's door.
    const b = indoors.back, e = indoors.door
    if (wildlife) wildlife.goUp(b, -e.nx, -e.nz, clock.seconds)
    if (frogs) frogs.goUp(b, -e.nx, -e.nz)
  }
  endDoorway()
  ready = true
  await fade(0)
  doorBusy = false
}

/** The overworld back on screen and its walk hers again, the system kept for her return (only the rock round where she left it is held finer than its coarsest tier); above ground, only any way in or out she is on given up. */
function closeCave() {
  endDoorway()
  if (cave === null) return
  spared('chalk', () => {
    for (const pen of Object.values(chalkPens)) pen.lift()
    caveBuild.room.drawLive([])
  })
  for (const beam of chalkBeams.values()) beam.visible = false
  chalkLive = 0
  for (const o of caveHidden) o.visible = true
  caveHidden.clear()
  caveBuild.room.group.removeFromParent()
  for (const l of [crabs, snowmen, wildStriders]) if (l) l.wait = null
  if (sound) sound.setIndoors(false)
  walk = window.v2walk = cave.outside
  if (skeletons) skeletons.outside(walk)
  if (player) player.setGround(walk)
  peerAvatars.ground(walk)
  if (hands) hands.setWorld('overworld', walk, waterSurfaces)
  const feet = player.originPosition()
  aimFish(height, waterSurfaces, null, cave.fishSeed, feet.x, feet.z)
  cave = null
}

/** Fills `keep` with the scene children that draw under any roof: her rig, hands, held things, peers, effects, the lights, the quest and dialog panels, the drop dials, and the baked bodies' batches (bakedRoot) and marionettes, which draw the residents and skip any body whose own group is hidden. */
function keepUnderRoof(keep) {
  keep.add(rig).add(heldLayer).add(flamePool.mesh).add(bakedRoot).add(marionettes.mesh).add(hands.batch).add(mushrooms.pool.group).add(archeryPools.group).add(peerAvatars.group).add(flares.mesh).add(sparks.mesh).add(visions.mesh).add(shotFlash.mesh).add(sun).add(sun.target).add(hemi)
  for (const d of [wildfire.flames, wildfire.torches]) if (d.group) keep.add(d.group)
  if (questPanelGroup !== null) keep.add(questPanelGroup)
  if (conversations !== null) keep.add(conversations.panel.group)
  if (runePanel !== null) keep.add(runePanel.group)
  if (chestPanel !== null) keep.add(chestPanel.group)
  if (questPointer !== null) keep.add(questPointer.dot).add(questPointer.line)
  keep.add(dropDials.group)
  if (christmas !== null) keep.add(christmas.ornaments.group).add(christmas.smoke.mesh)
  if (teleportGfx !== null) keep.add(teleportGfx.ring).add(teleportGfx.arc)
  return keep
}

/** Hides every visible scene child not in `keep` (several layers set their own visibility each frame, so this runs every frame), noting each in `hidden`. */
function hideOutside(keep, hidden) {
  for (const o of scene.children) {
    if (!o.visible || keep.has(o)) continue
    o.visible = false
    hidden.add(o)
  }
}

/** Each frame in a house, after every layer's own update: the overworld out of the draw, its view and residents kept. */
function stepIndoors() {
  houseKeep.clear()
  keepUnderRoof(houseKeep).add(indoors.view.group).add(indoors.residents.group)
  hideOutside(houseKeep, houseHidden)
  if (chestPanel.left(headTmp, herScale())) closeChest()
}

/** Each frame in a castle, after every layer's own update and before its water's reflection: the overworld out of the draw. */
function stepInCastle() {
  castleKeep.clear()
  keepUnderRoof(castleKeep).add(castleFolk.inner).add(castleGhost.mesh).add(skeletons.batch).add(wildlife.batch).add(items.group)
  for (const o of castles.insideDrawn()) castleKeep.add(o)
  hideOutside(castleKeep, castleHidden)
}

/** Each frame underground, after every layer's own update: the overworld out of the draw, and the cave's fog, culling and creatures. */
function stepCave(head, t) {
  caveKeep.clear()
  keepUnderRoof(caveKeep).add(caveBuild.room.group).add(fish.batch).add(wildlife.batch).add(frogs.batch).add(skeletons.batch)
  if (boneDrakes) caveKeep.add(boneDrakes.batch)
  hideOutside(caveKeep, caveHidden)
  // The ways her pets under with her lead along (wildlife.js CAVE_LEAD), from her feet once a second, only as far as they read.
  if (t >= caveLeadAt) {
    caveLeadAt = t + 1
    const feet = player.originPosition()
    wildlife.leads = { treasure: routeFrom(caveBuild.room, feet, 'treasure', CAVE_LEAD.ahead), exit: routeFrom(caveBuild.room, feet, 'exit', CAVE_LEAD.ahead) }
  }
  // The cave's creatures as a pet fox under with her sees them (wildlife.js CAVE_FOX), four times a second.
  if (t >= caveFoxAt) {
    caveFoxAt = t + 0.25
    wildlife.cavers = { prey: chimeskinks.alive().filter((s) => !s.tame), curious: rumpuses.alive(), dread: [...dreapers.alive(), ...lithians.alive()], spiders: caveBuild.room.spiders.list().filter((s) => s.state !== 'dead') }
  }
  // A headset set down, or on a badly set floor, has her eye under her feet.
  const feet = Math.min(head.y, player.originPosition().y), stalkDt = Math.min(0.1, Math.max(0, t - caveReflectAt))
  const drakesHere = boneDrakes && boneDrakes.world === caveBuild.drakes
  cavePart('dreapers', () => {
    dreapers.drakes = drakesHere ? boneDrakes.awake([]) : []
    stepStalkers(dreapers, 2, dreaperCuts, stalkDt, head, feet, t)
  }, () => dreapers.setCave(null))
  cavePart('lithians', () => {
    lithians.update(stalkDt, head, feet, { foes: drakesHere ? boneDrakes.awake([]) : [], lures, feed: (l) => handGem(l, 'lithian') })
    for (const b of lithians.blows) boneDrakes.fell(b.key, clock.seconds, b.aim)
    lithians.blows.length = 0
  }, () => lithians.setCave(null))
  // Her sword on a cave spider: on a wall or a roof it has no feet-up body for touches(), so any blade point within SINGE.reach of its half-span from its middle.
  if (blades.length > 0) {
    const spiders = caveBuild.room.spiders
    for (const s of spiders.list()) {
      if (s.state !== 'dead' && blades.some((b) => Math.hypot(b.x - s.x, b.y - s.y, b.z - s.z) <= (SINGE.reach * s.size) / 2) && recut(spiderCuts, `${caveBuild.sys.seed}:${s.id}`, t)) spiders.hurt(s.id, SINGE.hp)
    }
  }
  caveBuild.room.setDay(dayness)
  caveBuild.room.update(head, submerged, t, player.flying ? 1 : effects.clearSight, effects.rippling, player.originPosition().y)
  // A throw mid-capture leaves the eye's own target unset.
  if (questToggles.reflections && !submerged) cavePart('reflections', () => caveBuild.room.reflect(renderer, scene, head, stalkDt, camera.getWorldDirection(probeLook)), () => { renderer.setRenderTarget(null); renderer.xr.enabled = true })
  caveReflectAt = t
  cavePart('chalk', stepChalk, () => { for (const beam of chalkBeams.values()) beam.visible = false })
}

/** The Chimeskinks' frame, in a cave or out, for one in her hand or backpack goes with her: her sword on them, their step, and what they ate, let fall or got out of. */
function stepChimeskinks(dt, t) {
  const head = handsHead(), feet = Math.min(head.y, player.originPosition().y)
  if (cave !== null && blades.length > 0) {
    for (const s of chimeskinks.alive()) if (blades.some((b) => Math.hypot(b.x - s.x, b.y - s.y, b.z - s.z) <= (SINGE.reach * s.size) / 2) && recut(chimeskinkCuts, `${caveBuild.sys.seed}:${s.id}`, t)) chimeskinks.hurt(s.id)
  }
  chimeskinks.update(dt, head, feet, { lures, loose: hands.loose, feed: feedChimeskink })
  for (const g of chimeskinks.drainGems()) hands.toss(items.slot(g.kind, g.count), g.x, g.y, g.z, g.vx, g.vy, g.vz)
  for (const item of chimeskinks.drainEaten()) hands.lift(item)
  for (const key of chimeskinks.drainEscapes()) hands.drop(key, head)
  const out = chimeskinks.fromPack(backpack, head, dt)
  if (out < 0) return
  // Out of her backpack at her side, landing where its source seats it (Hands.toss).
  const slot = backpack[out]
  backpack[out] = null
  paintBackpack()
  hands.toss(slot, head.x, head.y - 0.5, head.z, 0, 1, 0)
}

/** All but one of the stack `rec` back in her backpack, or let fall with no room there. */
function stowRest(rec) {
  const rest = items.slot(rec.kind, rec.count - 1), head = handsHead()
  if (stow(backpack, rest)) paintBackpack()
  else hands.toss(rest, head.x, head.y - 0.5, head.z, 0, 1, 0)
}

/** A gem in her hand to a Chimeskink or the Rumpus: one of the stack taken, the rest back in her backpack, or let fall with no room there. */
function handGem(lure, eater) {
  const rec = hands.eatLure(lure, eater)
  if (rec !== null && rec.count > 1) stowRest(rec)
  return rec
}
/** What her hand holds given to a townsperson (render/handovers.js), one of a stack and the rest back in her backpack. A torch goes out. */
function takeHeld(lure) {
  const given = hands.giveLure(lure)
  if (given === null) return null
  if (given.rec.lit) given.slot.lit = false
  if (given.rec.count > 1) {
    stowRest(given.rec)
    given.slot = items.slot(given.rec.kind, 1)
  }
  return given
}
/** What a leafkin gives back for a thing it was handed (render/leafkin-gifts.js), by `r` in [0, 1): a stick, a mushroom, a pebble or a Christmas bauble. */
function leafkinTrade(r) {
  if (r < 0.3) return sticks.slot()
  if (r < 0.55) return hands.pack(mushrooms.record(Math.floor(r * 1e6)))
  if (r >= 0.8) return items.slot('bauble')
  const e = litter.pebbleExt, k = 0.07 / Math.max(e.width, e.height, e.depth)
  return { kind: 'pebble', name: 'pebble', size: 0.07, color: [0.62, 0.6, 0.57], scale: [k, k, k], stowable: true, attrs: {} }
}
const leafkinHands = {
  take: takeHeld,
  trade: leafkinTrade,
  bite: (x, y, z) => { if (ambience) sound.play('eat', { bus: 'near', rate: 1.3, gain: 0.5, at: heardAt({ x, y, z }) }) },
}
/** Whether this client settles what the player `by` (null for her) handed a leafkin: its own, or one whose giver has left, the lowest id left doing it. */
function keepsGift(by) {
  if (by === null || by === netplay.id) return true
  if (netplay.peers.has(by)) return false
  for (const id of netplay.peers.keys()) if (id < netplay.id) return false
  return true
}
const feedChimeskink = (lure) => handGem(lure, 'chimeskink')
const feedRumpus = (lure) => handGem(lure, 'rumpus')
const feedBoneDrake = (lure) => handGem(lure, 'bone-drake')

// Each player's head for the Rumpus's read of a nod or a tilt: a pool, as peerHeads.
const rumpusGazes = []
// The tame foxes and hares the Rumpus may see (Wildlife.cavePets).
const rumpusPets = []
const rumpusGazePool = []
const _gazeQ = new THREE.Quaternion()
const _gazeV = new THREE.Vector3()
function gazeOf(i, by, x, y, z, q) {
  const g = rumpusGazePool[i] ?? (rumpusGazePool[i] = { by: null, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, ux: 0, uy: 0, uz: 0 })
  g.by = by; g.x = x; g.y = y; g.z = z
  _gazeV.set(0, 0, -1).applyQuaternion(q)
  g.fx = _gazeV.x; g.fy = _gazeV.y; g.fz = _gazeV.z
  _gazeV.set(0, 1, 0).applyQuaternion(q)
  g.ux = _gazeV.x; g.uy = _gazeV.y; g.uz = _gazeV.z
  rumpusGazes.push(g)
}

/** A gift the Rumpus let fall, as a slot Hands.toss can dress: a carrot, a pebble the size of a litter one, or a diamond. */
function rumpusGift(kind) {
  if (kind === 'diamond') return items.slot('diamond')
  if (kind === 'carrot') return { kind, name: kind, variant: 0, size: carrots.size, scale: [1, 1, 1], color: null, stowable: true, count: 1 }
  if (kind !== 'pebble') throw new Error(`rumpusGift: no gift ${kind}`)
  const e = litter.pebbleExt, s = 0.06 / Math.max(e.width, e.height, e.depth)
  return { kind, name: kind, size: 0.06, scale: [s, s, s], color: null, stowable: true }
}

/** The Rumpus's frame in her cave: her sword on it, every player's gaze, its step, then what it let fall, struck her for or grabbed off her. */
function stepRumpuses(dt, t) {
  const head = handsHead(), feet = Math.min(head.y, player.originPosition().y)
  if (blades.length > 0) {
    for (const s of rumpuses.alive()) if (s.state !== 'dead' && blades.some((b) => Math.hypot(b.x - s.x, b.y - s.y, b.z - s.z) <= (SINGE.reach * s.size) / 2) && recut(rumpusCuts, `${caveBuild.sys.seed}:${s.id}`, t)) rumpuses.hurt(s.id)
  }
  rumpusGazes.length = 0
  camera.getWorldQuaternion(_gazeQ)
  gazeOf(0, null, head.x, head.y, head.z, _gazeQ)
  for (const peer of netplay.peers.values()) {
    if (!(peer.alpha > 0)) continue
    _gazeQ.set(peer.pose[3], peer.pose[4], peer.pose[5], peer.pose[6])
    gazeOf(rumpusGazes.length, peer.id, peer.pose[0], peer.pose[1], peer.pose[2], _gazeQ)
  }
  rumpusPets.length = 0
  rumpuses.update(dt, head, feet, { lures, feed: feedRumpus, gazes: rumpusGazes, pets: wildlife.cavePets(rumpusPets) })
  for (const d of rumpuses.drainDrops()) hands.toss(rumpusGift(d.kind), d.x, d.y, d.z, d.vx, d.vy, d.vz)
  for (const b of rumpuses.drainBlows()) harm(b.hp, 'the Rumpus', { x: b.x, z: b.z })
  for (let n = rumpuses.drainGrabs().length; n > 0; n--) {
    const gem = GEMS.find((k) => pack.count(k) > 0)
    if (gem !== undefined) pack.remove(gem, 1)
  }
}

/** A kind of stalkers' frame, each `size` m tall: her sword on them, then their step. */
function stepStalkers(stalkers, size, cuts, dt, head, feet, t) {
  if (blades.length > 0) for (const d of stalkers.alive()) if (touches(blades, d.x, d.y, d.z, size) && recut(cuts, `${caveBuild.sys.seed}:${d.id}`, t)) stalkers.hurt(d.id, SINGE.hp)
  stalkers.update(dt, head, feet)
}

/** Underground each frame: a hand holding chalk to the rock draws on it -- the desk hand while the left button is down, where the cursor's ray meets the rock -- and the system's marks redrawn when they change. */
function stepChalk() {
  const { room, plan } = caveBuild
  for (const key of HAND_KEYS) {
    const pen = chalkPens[key]
    const rec = hands.holding(key)
    let on = false
    const beam = chalkBeams.get(key)
    if (beam) beam.visible = false
    if (rec !== null && rec.kind === CHALK) {
      if (key !== 'desk') {
        hands.heldFrame(key, chalkFrame)
        chalkTip.setFromMatrixPosition(chalkFrame)
        on = onRock(plan.field, chalkTip.x, chalkTip.y - CAVE_OY, chalkTip.z, CHALK_TOUCH_M, chalkAt)
        const xrHand = xrHands.find((h) => h.key === key)
        if (!on && xrHand.connected) {
          const { origin: o, direction: d } = xrHand.aim().ray
          const hit = rayRock(plan.field, o.x, o.y - CAVE_OY, o.z, d.x, d.y, d.z, DESK_CLICK_M * herScale(), chalkAt)
          beam.visible = true
          beam.scale.z = hit ? Math.hypot(chalkAt[0] - o.x, chalkAt[1] - (o.y - CAVE_OY), chalkAt[2] - o.z) / herScale() : DESK_CLICK_M
          on = hit && xrHand.triggerWas && !hands.wouldStow(key, handsHead())
        }
      } else if (dragging && !renderer.xr.isPresenting) {
        if (mouseCaptured()) chalkNdc.set(0, 0)
        else chalkNdc.set(cursorNdc.x, cursorNdc.y)
        chalkRay.setFromCamera(chalkNdc, camera)
        const { origin: o, direction: d } = chalkRay.ray
        on = rayRock(plan.field, o.x, o.y - CAVE_OY, o.z, d.x, d.y, d.z, DESK_CLICK_M * herScale(), chalkAt)
      }
    }
    if (on) pen.touch(chalkAt[0], chalkAt[1], chalkAt[2])
    else pen.lift()
  }
  const sys = cave.sys
  const rev = chalk.rev(sys.seed)
  if (rev !== chalkShown) {
    chalkShown = rev
    room.drawChalk(chalk.strokes(sys.seed, sys.cx, sys.cz))
  }
  let n = 0
  for (const pen of Object.values(chalkPens)) n += pen.live.length
  if (n !== chalkLive) {
    chalkLive = n
    room.drawLive(Object.values(chalkPens).filter((p) => p.live.length > 0).map((p) => p.live))
  }
}

/** Underground, the later writer over applySky and applySubmersion: no sun, sky or night lift, and air (or the murk of a sump) gone black. */
function darkCave() {
  sun.intensity = 0
  hemi.intensity = 0
  lighting.uniforms.uNightLift.value.setRGB(0, 0, 0)
  const fog = submerged ? CAVE_MURK : CAVE_AIR
  scene.fog.density = fog.density
  scene.fog.color.setRGB(...fog.color)
  scene.background.copy(scene.fog.color)
  lighting.setAir(caveAir.set(...fog.color))
  sinkCave()
}
const caveAir = new THREE.Vector3()

/** The fish layer's beds over `water` and `bed` from `seed`, drawn from `spots` (Fish.setSpots), rebuilt round (x, z): the cave's pools on the way in, the overworld's on the way out. */
function aimFish(bed, water, spots, seed, x, z) {
  fish.height = bed
  fish.water = water
  fish.setSpots(spots)
  fish.seed = seed
  if (animalOn('fish')) fish.place(x, z)
}

/** Whether (x, y, z) is under water: the cave's while she is in one, the overworld's otherwise. */
function underWater(x, y, z) {
  if (cave === null) return waterSurfaces.isSubmerged(x, z, y)
  const level = cave.walk.trueWaterAt(x, z, y)
  return level !== null && y < level
}

// Into a cave from the console: `v2cave(3)` by mouth 3, `v2cave(null)` out by the door she came in; `v2caves()` what is sited, meshed and entered.
window.v2cave = (k) => {
  if (k === null) return leaveCave(cave.door)
  const m = caveSites.mouths[k], sys = caveSites.systems[m.system]
  return enterCave(sys, sys.mouths.indexOf(m.id), caveMouths.apron(m))
}
window.v2caves = () => ({ sites: caveSites, mouths: caveMouths, build: caveBuild, cave, chimeskinks, rumpuses })

// The swap without the walk: `v2enter()` into the glade by the mouth she last
// came in by (or a named door key), `v2enter(null)` back out. What the console
// needs to time a room swap, which is the wait she actually complains about --
// a cold page load is the app coming up, and the overworld pays more of it.
window.v2enter = (key = cameInBy?.key ?? overworld.island.plan.leafkin.map(({ x, z }) => `hollow:${x.toFixed(1)}:${z.toFixed(1)}`)[0]) => {
  if (key === null) {
    const by = cameInBy
    cameInBy = null
    return bootRoom(ROOMS.overworld, by)
  }
  const [, x, z] = key.split(':').map(Number)
  cameInBy = { key, x, y: 0, z, nx: 1, nz: 0, r: 8 }
  return bootRoom(ROOMS.leafkin, null)
}

/** The rig turned so her gaze runs along (fx, fz), wherever her head is turned within it. */
function faceAlong(fx, fz) {
  const q = rig.quaternion
  const rigYaw = 2 * Math.atan2(q.y, q.w)
  // headYaw is atan2(fwd.x, fwd.z), which is the rig's Y rotation plus the head's own plus pi.
  const headLocal = player.headYaw() - Math.PI - rigYaw
  rig.rotation.set(0, Math.atan2(-fx, -fz) - headLocal, 0)
}

/**
 * The room's stack, built against the baked island or, for a village, the
 * valley built in memory: heightmap, layers, terrain, the water, then every
 * scatter and creature layer around `at` (or the room's own spawn when `at`
 * is null or under water), her walk surface, her hands, the mouths and, in
 * the overworld, the leafkin. Returns `{ spawn, fresh }`, `fresh` when `at`
 * was refused.
 */
async function buildRoom(room, at) {
  const build = ++roomBuild
  currentRoom = room
  flares.setRoom(roomKey(room.id, room.village ? cameInBy : null))
  sparks.setRoom(flares.room)
  flights.setRoom(flares.room)
  visions.setRoom(flares.room)
  bootSteps.length = 0
  bootMarks.room = performance.now()
  // ONE SEED FOR EVERY ROOM: the terrain worker seeds its biome and a village's
  // V2Height from the shared constant (terrain/worker.js), so a room seeded
  // otherwise would draw one ground and collide with another. The island's own
  // seed shapes only its baked heights and the bumps `fine` carries.
  const seed = SEED
  // EVERY GEN-PROP BANK AT ONCE, awaited where it is used. Each is a GLB fetch
  // and a texture decode that runs off the main thread, so taken in turn down
  // the build they queue behind one another with the CPU idle: the mouth's,
  // last in line, waited the better part of a second for a decode that could
  // have run while the village was being rolled.
  const banks = {
    deadwood: loadDeadwoodBank(),
    bones: loadBonesBank(),
    carrots: loadCarrotsBank(),
    rowboats: loadRowboatsBank(),
    mouth: loadMouthBank(),
    tunnel: room.village ? null : loadTunnelMouth(),
    lamp: room.village ? loadLampBank() : null,
  }
  let heightmap
  let island = null
  // The fetch of the laid-out world, started beside the island's; null on a return to an overworld already laid.
  let world = null
  // The rock bank a village's shell is cut from; the rocks share it below.
  let bank = null
  if (room.village) {
    bootSay('building the village ...')
    await bootStep('village')
    await propAtlas()
    bank = buildRockBank()
    const spec = rollVillage(villageSeed(), HOUSE_BOUNDS)
    shell = new Shell(scene, bank, propTextures, spec.shell)
    lighting.patch(shell.material, { mode: 'vertex', cacheKey: 'v2-shell' })
    roomSpec = buildVillage({ spec, shell, house: HOUSE_BOUNDS })
    heightmap = roomSpec.heightmap
  } else {
    bootSay('loading <b>world-v4</b> ...')
    await bootStep('heightmap')
    if (overworld === null) world = loadWorldPlan(WORLD_PLAN_URL)
    island = await fetchIsland()
    heightmap = island.heightmap
    roomSpec = null
  }
  const plan = island === null ? null : island.plan
  roomHeightmap = heightmap
  const bounds = roomSpec ? roomSpec.ground.bounds : null
  roomBounds = bounds
  if (bounds) console.log(`[v2] ${room.id} is a ${bounds.r.toFixed(0)} m disc; the scatters keep inside it`)

  await bootStep('height field')
  relief = room.village ? RELIEF_SHIPPED : ISLAND_RELIEF
  const kept = room.village ? null : overworld
  let bakedShores = null
  caveSites = null
  if (kept !== null) {
    ;({ height, layers, townPlan, roadPlan, caveSites } = kept)
    await bootStep('layers')
  } else if (room.village) {
    layers = Layers.deserialize(roomSpec.doc)
    height = new V2Height({ heightmap, layers, seed, relief })
    await bootStep('layers')
  } else {
    layers = Layers.deserialize(island.doc)
    height = islandHeight(island, layers)
    await bootStep('layers')
    // The towns' clearings, paths and roads go into the layers before the terrain first reads them, so the ground is shaped under them from the first chunk.
    const t0 = performance.now()
    const key = worldPlanKey({ places: plan, doc: island.doc, seed })
    const file = await world
    const isBaked = file !== null && file.key === key
    let laid
    if (isBaked) {
      laid = unpackWorldPlan(file.plan)
      if (file.shores === undefined) throw new Error(`${WORLD_PLAN_URL} carries no lake shores; re-bake it`)
      bakedShores = file.shores
    } else {
      console.warn(`[v2] ${file === null ? `no ${WORLD_PLAN_URL}` : `${WORLD_PLAN_URL} was baked against another island`}; laying the towns and roads live`)
      laid = planWorld({ places: plan, field: height, layers, seed })
    }
    applyWorldPlan(layers, laid)
    ;({ townPlan, roadPlan } = laid)
    castleTrails = laid.castlePlan.records
    caveSites = siteCaves(laid.mouths, townPlan)
    console.log(
      `[v2] towns ${townPlan.towns.length}, ${townPlan.towns.reduce((n, t) => n + t.buildings.length, 0)} buildings, ` +
        `roads ${roadPlan.ways.length} ways, ${roadPlan.signs.length} signposts, ${laid.castlePlan.sites.length} castles, ${isBaked ? 'baked' : 'laid'} in ${(performance.now() - t0).toFixed(0)} ms`
    )
  }
  const bands = height.bands
  console.log(
    `[v2] ${room.id} ${heightmap.width}x${heightmap.height} texels, ${heightmap.texelSize.toFixed(2)} m/texel, ` +
      `relief ${bands.min.toFixed(1)}..${bands.max.toFixed(1)} m, snow line ${layers.snow.base.toFixed(0)} m +/- ${layers.snow.band.toFixed(0)} m`
  )

  bootSay('building the world ...')
  await bootStep('terrain')
  await Promise.all([terrainDetail, propAtlas()])
  terrain = new TerrainV2(scene, {
    heightmapRaw: heightmap.toRaw(), doc: layers.serialize(), relief, workers: 2, atlas: propTextures, axis: true,
    ...(island === null ? null : { window: island.window, fine: island.fine }),
    // Indexed as townsfolk.hearths is, so updateFire's uHearthFar[i] dims the right town's baked glow.
    hearths: townPlan ? townPlan.towns.map((t) => ({ x: t.x, y: t.y, z: t.z })) : [],
  })
  terrainWire = new TerrainWire(scene, terrain)
  if (room.id === 'overworld') terrain.loadFarTiles(FAR_TILES_URL, heightmap.toRaw())
  window.v2terrainWire = terrainWire // console: `v2terrainWire.visible = true`

  lighting.patch(terrain.material, {
    mode: 'fragment',
    // The variant compiles different source and three keys its program cache on
    // this string alone, so the key names which one is in hand.
    cacheKey: 'v2-terrain-shadow-axis',
    // terrain-material.js has carried this varying since v1's surface grain was
    // written and v2 shares the material, so reusing it saves declaring a second
    // varying holding the same value.
    worldPosVarying: 'vWorldPos',
  })

  // What colour the ground is DRAWN, on the CPU, for anything that has to match
  // it -- the blade bed's whole look. Built here because it holds the terrain's
  // own uniform objects by reference, so it cannot exist before the material
  // does and must not be rebuilt when the bed is. See terrain/terrain-tint.js.
  terrainTint = new TerrainTint(terrain.material, layers, height.bands)

  // The stipple rung goes on here and not at construction, because TerrainV2
  // compiles terrain-material.js's full chain either way -- the depth material
  // and the tint above both need its uniforms -- so without this the mesh would
  // draw with a surface nobody ships. See plainTerrainRung.
  applyTerrainShader()

  // The authored surfaces. Water before the spawn search, which asks it what is
  // wet before the player is placed. A road draws nothing of its own: the
  // smooth flattens the terrain to the spline and the litter cobbles it.
  await bootStep('water')
  if (kept !== null) {
    waterSurfaces = kept.waterSurfaces
    waterSurfaces.attach()
    waterSurfaces.wear(worldWater())
  } else {
    waterSurfaces = new WaterSurfaces({ water, layers, field: height, material: worldWater() })
    const built = waterSurfaces.rebuild(null, bakedShores)
    console.log(`[v2] water ${built.bodies} bodies, ${built.triangles} triangles; ${built.baked} lake shores baked, the rest traced live`)
    if (!room.village) overworld = { island, height, layers, townPlan, roadPlan, caveSites, waterSurfaces }
    if (room.village || room.id === 'overworld') {
      const surfaces = waterSurfaces, village = room.village ? cameInBy.key : null
      skylineLoad ??= skyline.load(SKYLINE_URL, uploadQuestTexture)
      // She may have left the room before it landed.
      skylineLoad.then((worn) => { if (worn && surfaces.merged !== null) surfaces.setSkyline(skyline, village) })
    }
  }

  await bootStep('spawn')
  // A save taken flying over a lake would put her under it on every refresh,
  // so that one case falls back to the room's spawn rather than trapping her.
  let fresh = at === null
  if (!fresh && waterSurfaces.isSubmerged(at.x, at.z, height.heightAt(at.x, at.z))) {
    console.warn(`[v2] ${at.x.toFixed(0)}, ${at.z.toFixed(0)} is underwater; spawning fresh`)
    fresh = true
  }
  const home = room.village ? roomSpec.spawn : plan.spawn
  const start = fresh ? home : at
  const spawn = { x: start.x, z: start.z, y: height.heightAt(start.x, start.z) }
  if (waterSurfaces.isSubmerged(spawn.x, spawn.z, spawn.y)) throw new Error(`v2: ${room.id}'s spawn (${spawn.x}, ${spawn.z}) is underwater`)
  console.log(`[v2] spawn ${spawn.x.toFixed(0)}, ${spawn.z.toFixed(0)} at ${spawn.y.toFixed(1)} m`)

  // Stone, in six size beds at once: boulders through the wood and across the
  // cliffsides, scree at the foot of a face, giants on the crags and the
  // summits, blocks let into the faces and the lake floors, stones along the
  // shore. Four draw calls for all of them -- one InstancedMesh per LOD tier
  // shared by every bed -- and ONE material, so unlike the trees, the ferns and
  // the grass there is no per-bed shader source. See render/rocks.js.
  //
  // Which shapes stand where is decided by the ground, not by a roll: each site
  // is classified river / forest / cliff / peak off the field sample the
  // placement test already pays for, and both WHICH variants may stand there and
  // HOW MANY of them follow from that.
  //
  // FIRST OF THE SCATTERS, AHEAD OF THE TREES, THE FERNS AND THE GRASS, and that
  // is a hard ordering rather than reading order. A boulder is the only prop that
  // displaces other props: a tree or a fern whose trunk lands inside one is
  // raised to stand ON it, and grass and litter inside one are dropped outright
  // (`rocks.blockAt`). Every one of those tests needs the stone already on the
  // ground. The menu's rock rows do not weaken it -- the toggle only sets
  // `batch.visible` and the beds are placed and stepped either way, so what the
  // trees see does not change when the rocks are switched off.
  await bootStep('rocks')
  rocks = new Rocks(scene, height, waterSurfaces, layers, propTextures, { seed, ground: terrain, hollows: room.village ? null : plan.leafkin, bank, bounds, keepOut: townPlan ? (x, z, r) => townsOccupyAt(townPlan.towns, x, z, r) || layers.clefts.occupiesAt(x, z, r) : null })
  lighting.patch(rocks.material, { mode: 'vertex', cacheKey: 'v2-rock' })
  lighting.patch(rocks.cardMaterial, { mode: 'vertex', cacheKey: 'v2-rock-card', torchFlat: true })
  rocks.syncBands(layers)
  rocks.place(spawn.x, spawn.z)
  const rs = rocks.stats
  console.log(
    `[v2] rocks ${rs.placed} placed in ${rs.placeMs.toFixed(0)} ms, bank ` +
    `${rs.bankTris} tris / ${rs.bankKB} KB in ${rs.buildMs.toFixed(0)} ms; ` +
    rs.beds.map((b) => `${b.name} ${b.placed} (${b.used}/${b.pool}) to ${b.radius.toFixed(0)} m`).join(', ')
  )
  // Same console hook the ferns, mushrooms and dead wood keep, and here it earns
  // itself twice over: `describeNear` is the only way to see what a rock that
  // misbehaves in the browser is actually doing, since a blink does not survive
  // into a headless traverse. See render/rocks.js.
  window.v2rocks = rocks
  // The shell wears the tint a boulder placed in a wood would (render/shell.js).
  if (shell) shell.setTint(rocks.tintAt(0, 0, 'forest'))

  // Fallen logs and rotten stumps. BEFORE THE TREES, on purpose: a piece is
  // metres long and claims its ground first, and the forest keeps off it
  // (Trees `deadwood`, Deadwood.occupiesAt) rather than the reverse. Both
  // are pure functions of position, so nothing here depends on the order the
  // frame loop steps them in. Full density in forest cover and a quarter of it
  // in the open, off the same biome field the trees read.
  await bootStep('deadwood')
  // A village is wood to its walls, thickest along its roads (village.js WOOD), meadow in the clearing.
  const biome = room.village ? villageBiome(seed, roomSpec.clearing, layers.paths) : new BiomeField({ seed, ground: height })
  // The village's garden plots, wanted here before the trees: nothing grows on a planted plot but its rows (render/carrots.js).
  let plots = room.village ? roomSpec.gardens.map((g) => ({ x: g.x, z: g.z, r: g.r, spots: gardenSpots(g) }))
    : townPlan ? townPlan.towns.flatMap((t) => t.works.filter((w) => w.kind === 'field').map((w) => ({ x: w.x, z: w.z, r: Math.max(...w.outline.map(([lx, lz]) => Math.hypot(lx, lz))), spots: fieldSpots(w) })))
    : []
  // One quad mesh draws every far litter card (stumps, logs, bones, mushrooms); 2048 is the most it draws at once (the beds' worst cases run near 550 deadwood and 500 mushrooms); a full mesh warns and shows nothing more.
  litterCards = new LitterCards(12288 + PALISADE_CARDS)
  scene.add(litterCards.group)
  window.v2cards = litterCards // console: `v2cards.stats`
  window.v2treeFacing = (k) => { cardFacing.value = k } // console: tree cards' sun-facing, 0 flat to 1 CARD_NORMAL
  window.v2treeMeshGain = (g) => { treeMeshGain.value = g } // console: LOD0/LOD1 tree albedo
  lighting.patch(litterCards.material, { mode: 'vertex', cacheKey: 'v2-litter-card', torchFlat: true, liftAlbedo: { ...TREE_LIFT, weight: 'vCardCanopy' } })
  deadwood = new Deadwood(scene, height, waterSurfaces, layers, { seed, bank: await banks.deadwood, biome, bounds, cards: litterCards, ground: terrain })
  // ONE KEY FOR EVERY GENERATED PROP, here and at the bones and roosts: their
  // materials differ by map alone (render/gen-props.js keys the program on its
  // card flags), so one program serves every mesh variant and each call is a
  // material switch, not a program switch.
  for (const m of deadwood.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-gen-prop' })
  deadwood.place(spawn.x, spawn.z)
  // The dragons' roosts (render/roosts.js), fortresses of the rocks' own boulder
  // set into the peaks with the shipped egg in half of them, drawn in the rocks',
  // the dead wood's and the card pool's meshes. Ahead of the trees, which keep
  // out of them, and the ferns, which grow thick in them.
  if (!room.village) {
    roosts = new Roosts(scene, height, waterSurfaces, layers, { seed, spots: plan.roosts, rocks, deadwood, cards: litterCards, egg: await loadEggBank(), textures: propTextures, patch: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey }), ground: terrain })
    roosts.place(spawn.x, spawn.z)
    roosts.schedule(buildScheduler, { name: 'roosts', on: () => animalOn('dragons'), rank: 0 })
    console.log(`[v2] roosts ${roosts.stats.placed} with ${roosts.stats.eggs} eggs in ${roosts.placeMs.toFixed(1)} ms`)
    window.v2roosts = roosts
  }
  wildfire = new Wildfire(scene, flammablesNear)
  window.v2wildfire = wildfire
  wildfire.onLight = (f, life) => netplay.sendFlame([Math.random().toString(36).slice(2, 12), flares.room, f.x, f.y, f.z, life])
  // The far cards are photographed off the loaded picks; until this runs distant dead wood is not drawn.
  deadwood.bakeCards(renderer)
  const ds = deadwood.stats
  const dr = Object.entries(ds.rejected).map(([why, n]) => `${n} ${why}`).join(', ')
  console.log(
    `[v2] deadwood ${ds.logs} logs + ${ds.snags} stumps over ${ds.tiles} tiles in ` +
    `${ds.placeMs.toFixed(0)} ms (pool ${ds.used}/${ds.pool}, bank ${ds.bankKB} KB, cards ${ds.cardBakeMs.toFixed(0)} ms) (dropped: ${dr})`
  )
  window.v2deadwood = deadwood

  // The village's huts (render/room-props.js), where its build puts them, and
  // stone to her. Before the trees, which keep off the clearing and the huts
  // the way they keep off the dead wood.
  if (room.village) {
    await bootStep('huts')
    const glowMap = new THREE.TextureLoader().load('/interiors/window.webp')
    roomProps = new RoomProps(scene, height, { props: roomSpec.props, clearing: roomSpec.clearing, seed: villageSeed(), textures: propTextures, glowMap, patch: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey }) })
    // The carrots the houses' roots stand over, dropped now that the houses are built: only they know where the pick's mesh reaches.
    const sown = plots.reduce((n, p) => n + p.spots.length, 0)
    plots = weedGardens(plots, roomProps)
    console.log(`[v2] huts ${roomProps.stats.placed}, gardens ${plots.length} plots, ${plots.reduce((n, p) => n + p.spots.length, 0)}/${sown} carrots clear of the roots`)
    window.v2village = roomSpec // console: `v2village.lake`, `v2village.props`
    // The gathering place at the clearing's centre (render/hearth.js): the fire, its ring and the stools round it, its card baked with the rock cards.
    hearth = new Hearth(scene, height, { bank, at: roomSpec.clearing, textures: propTextures, seed: villageSeed(), patch: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey }) })
    console.log(`[v2] hearth ${hearth.stats.stools} stools, ${hearth.tris.join('/')} tris`)
    window.v2hearth = hearth // console: `v2hearth.stats`, `v2hearth.tier`
    // The lamps where the build put them (render/lamps.js), their light, the huts' windows' and the hearth's baked into every lit material until the room goes.
    lamps = new Lamps(scene, height, { bank: await banks.lamp, lamps: roomSpec.lamps, windows: roomProps.windows(), fires: [hearth.fire], seed, patch: (m) => lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-lamps' }) })
    if (lamps.map) lighting.setLamps(lamps.map.tex, lamps.map.frame)
    console.log(`[v2] lamps ${lamps.lamps.length}`)
    window.v2lamps = lamps // console: `v2lamps.lamps`, `v2lamps.postMaterial`
    // The scattered stools where the build put them (render/stools.js): by the outlying doors and on the shore, the villagers' other seats.
    stools = new Stools(scene, height, { sites: roomSpec.stools, textures: propTextures, seed: villageSeed(), patch: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey }) })
    console.log(`[v2] stools ${stools.stats.stools}`)
    window.v2stools = stools // console: `v2stools.stools`
    // The stones set against the houses (render/boulders.js), and the ferns on
    // the roofs, whose seats only the built huts know (room-props.js roofSpots).
    boulders = new Boulders(scene, height, rocks, { boulders: roomSpec.decor.boulders, seed: villageSeed() })
    roofPlants = roofFerns(roomProps, roomSpec.decor.roofs)
    console.log(`[v2] decor ${roomSpec.decor.trees.length} trees, ${roomSpec.decor.ferns.length + roofPlants.length} ferns (${roofPlants.length} on roofs), ${boulders.stats.placed} boulders`)
    window.v2boulders = boulders // console: `v2boulders.stones`
    window.v2roofferns = roofPlants // console: where the roofs seated their ferns
  }
  window.v2huts = roomProps

  if (townPlan) {
    await bootStep('towns')
    towns = new Towns(scene, { towns: townPlan.towns, field: height, textures: propTextures, patch: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey }) })
    towns.update(spawn.x, spawn.z)
    window.v2towns = towns // console: `v2towns.stats`, `v2towns.towns`
  }
  if (roadPlan) {
    await bootStep('roads')
    const patch = (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey })
    signposts = new Signposts(scene, { signs: roadPlan.signs, names: townPlan.towns.map((t) => t.name), field: height, textures: propTextures, patch })
    signposts.update(spawn.x, spawn.z)
    if (roadPlan.bridges.length > 0) bridges = new Bridges(scene, { bridges: roadPlan.bridges, stone: await loadStoneBridge(), textures: propTextures, patch, water: waterSurfaces, cards: litterCards })
    if (bridges) bridges.update(spawn)
    roadLines = buildRoadLines(roadPlan, townPlan.towns)
    roadLines.visible = questToggles.roadLines
    scene.add(roadLines)
    window.v2roads = { plan: roadPlan, signposts, bridges, lines: roadLines } // console: `v2roads.plan.signs`, `v2roads.bridges.items`
  }
  if (biome.labyrinths) {
    palisades = new Palisades(scene, { labyrinths: biome.labyrinths, field: height, textures: propTextures, patch: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey }), cards: litterCards, light: lighting.uniforms })
    palisades.update(spawn, fireNow())
    window.v2palisades = palisades // console: `v2palisades.stats`
  }
  if (layers.castles.list.length) {
    castles = new Castles(scene, layers.castles.list, { patch: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey }), uTorch: lighting.uniforms.uTorch, probeHidden: worldProbe.hidden, runes: bakedRunes, spentOf: (site) => wardMasks(site).spent, cards: litterCards })
    castles.update(spawn, fireNow(), lampNight(), dayness)
    window.v2castles = castles // console: `v2castles.stats`
    runePanel = new RunePanel(scene, runeAtlas, uploadQuestTexture)
    castleFolk = new CastleFolk(scene, { castles, people: () => townsfolk, ground: (x, z) => walk.heightAt(x, z), patch: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey }), tint: roomLight.tint, trails: castleTrails, wards: (site) => castleWards(site), gifts: { open: (site) => { const w = castleWards(site); return w.open === w.total }, taken: (site, bit) => loot.taken(place('k', castleKey(site)), bit) }, region: () => talkRegion })
    window.v2castleFolk = castleFolk
  }

  // Trees. The atlas was built up ahead of the terrain, because the terrain
  // needs it at material-compile time. The card BAKE does wait on the image
  // layers landing, because a photograph taken before the bark has loaded would
  // be a photograph of nothing -- see Trees.bakeCards.
  // `ground: terrain` is what stops distant trees floating: a tree's Y comes off
  // the chunk mesh that is actually drawn under it, not off the exact field the
  // chunk's triangles are chording across. See Trees._groundFor.
  await bootStep('trees')
  trees = new Trees(scene, height, waterSurfaces, propTextures, {
    seed,
    density: room.village ? TREE_DENSITY * WOOD.density : TREE_DENSITY,
    ground: terrain,
    // Constructed above, and it has to be: a trunk that lands inside a boulder
    // stands on the boulder. See Rocks.blockTopAt.
    rocks,
    // Where the wood is dense, sparse or open meadow. Off the world seed, like
    // the scatter itself, so the clearings are the same on every boot.
    biome,
    // Placed above; a trunk that would stand through a piece of it is refused,
    // in a village one in the clearing, through a hut, on a lamp, in the gathering place, on a stool or over a garden, and in the overworld one in a town or a cave mouth's notch.
    deadwood: roomProps ? { occupiesAt: (x, z, pad) => deadwood.occupiesAt(x, z, pad) || roomProps.occupiesAt(x, z, pad) || lamps.occupiesAt(x, z, pad) || hearth.occupiesAt(x, z, pad) || stools.occupiesAt(x, z, pad) || plotsOccupy(plots, x, z, pad) } : towns ? { occupiesAt: (x, z, pad) => deadwood.occupiesAt(x, z, pad) || towns.occupiesAt(x, z, pad) || layers.clefts.occupiesAt(x, z, pad) || roosts.occupiesAt(x, z, pad) } : deadwood,
    // No trunk on a road, and the wood crowds the verge.
    paths: layers.paths,
    bounds,
    // The village's own trees (rooms/village.js): the crowns standing where a
    // house does, so the trunk comes up through its roof, the ones set against
    // a wall (DECOR), and the thicket that carries the wood up the bowl's side
    // to the stone (RIM_WOOD), on ground too steep for the bed above. Planted,
    // so none of the tests above can refuse them.
    plants: room.village ? [...roomSpec.decor.trees, ...roomSpec.wood] : [],
    // The glade mouths' screens (entrances.js SCREEN).
    plantRoom: room.village ? 0 : SCREEN_POOL + PLANT_ROOM,
    cards: litterCards,
  })
  // Per-vertex, like v1's props: a leaf card is smaller than a fragment-rate
  // shadow lookup is worth. Skipping this is a visible failure -- the trees
  // would be the one surface the night lift never reaches.
  // The cacheKey MUST differ from the ferns' below. three keys its program cache
  // on it, and these materials compile DIFFERENT shader source -- the trees'
  // uBillboardLayers is one per planted species, the ferns' is one -- so sharing a
  // key would hand one of them the other's program. The trees' three differ in their own keys (material.js).
  for (const material of Object.values(trees.materials)) lighting.patch(material, { mode: 'vertex', cacheKey: 'v2-tree-bb', torchFlat: true, liftAlbedo: TREE_LIFT })
  // So a tree and the ground it stands on cross the snow line together.
  trees.syncSnowLine(layers)
  nearPines = new NearPines(trees)
  window.v2nearPines = nearPines
  // A new room's near trees are the shipped ones until the row is pressed.
  questToggles.treeNew = true
  refreshQuestRow('treeLook')
  trees.place(spawn.x, spawn.z)
  // Loose sticks under the trees; a village lays none (render/sticks.js).
  sticks = new Sticks(scene, height, waterSurfaces, (await loadInteriorTextures()).grain, { seed, none: !!room.village, trees, drawn: terrain })
  for (const m of sticks.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-sticks' })
  sticks.place(spawn.x, spawn.z)
  window.v2sticks = sticks
  const ts = trees.stats
  console.log(
    `[v2] trees ${ts.placed} placed over ${ts.tiles} tiles in ${ts.placeMs.toFixed(0)} ms ` +
    `(${ts.density}/m^2 to ${ts.fullRadius} m, thinning ^${ts.falloff} to ${ts.radius.toFixed(0)} m, ` +
    `pool ${ts.used}/${ts.pool}), ${ts.bankKB} KB bank`
  )

  // She stands on the rocks and walks around the trunks, so she is placed only
  // once both are on the ground. See v2/walk.js.
  walk = new WalkSurface(height, rocks, trees, { scale: herScale() })
  walk.setWater(waterLevelAt, (x, z, out) => (cave !== null || waterSurfaces === null ? 0 : waterSurfaces.flowAt(x, z, out)))
  // Dead wood is stone to her and the creatures: a step, a wall or nothing, by height, the way a rock is.
  walk.addStone(deadwood)
  if (roomProps) walk.addStone(roomProps)
  if (towns) {
    walk.addStone(towns)
    const journeys = roadPlan ? new Journeys(townPlan.towns, roadPlan, { seed, bodies: TOWNSFOLK.bodies }) : null
    townsfolk = new Townsfolk(scene, { towns: townPlan.towns, walk, field: height, bank: rocks.bank, textures: propTextures, seed, journeys, patch: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey }), bond: striderBond, tamed: (k) => (wildStriders ? wildStriders.isTamed(k) : striderBond.trusted.has(k)), tell: (k, pose) => { if (wildStriders) wildStriders.tellTamed(k, pose) }, eat: (lure) => hands.eatLure(lure, 'strider'), feed: (lure) => hands.eatLure(lure, 'townsfolk'), harm, hourAt: (s) => clock.hourAt(s) })
    for (const m of townsfolk.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-townsfolk' })
    if (townsfolk.striders) for (const m of townsfolk.striders.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-striders' })
    walk.addStone(townsfolk)
    walk.addBody(townsfolk)
    window.v2townsfolk = townsfolk // console: `v2townsfolk.stats`
    sheets = new Sheets(scene)
    for (const m of sheets.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-sheets' })
    townHearths = townsfolk.hearths
  }
  if (bridges) walk.addStone(bridges)
  if (palisades) walk.addStone(palisades)
  if (castles) walk.addStone(castles)
  if (boulders) walk.addStone(boulders)
  // And the shell: its wall stops her and its roof stops her flight, but for the door (render/shell.js).
  if (shell) walk.addStone(shell)
  if (lamps) walk.addStone(lamps)
  // And the fire ring and every stool: a step up onto each.
  if (hearth) walk.addStone(hearth)
  if (stools) walk.addStone(stools)
  // And so are the other players, and her double: their bodies stand on it, feet planted.
  peerAvatars.ground(walk)
  window.v2walk = walk // console: `v2walk.heightAt(x, z)`, `v2walk.obstacleAt(x, z, {})`
  // Only now: probeVantage reads the walk surface and the water polygons.
  worldProbe.setVantage(probeVantage)
  window.v2probe = worldProbe // console: `v2probe.anchor`, `v2probe.origin`
  player = new Player(rig, camera, walk, { scale: herScale() })
  bodyPush = window.v2bodyPush = new BodyPush(player, [standingPeople])
  climb = palisades || castles ? new Climb(player, [palisades, castles].filter((q) => q !== null), (act) => castlePortal(act).catch(reportRuntimeError)) : null
  window.v2climb = climb // console: `v2climb.startRope(v2palisades.ropeAt(site))`
  netplay.scale = herScale()
  window.v2player = player // console: `v2player.pathClear(x0, z0, x1, z1, y0, y1)`
  // A save before `y` was written lands on the topmost surface.
  player.spawnAt(spawn.x, spawn.z, fresh ? undefined : at.y)

  // Ferns, as an undercarpet at half a plant per square metre. Its own material
  // rather than instances in the tree batch, and that is not a violation of
  // DESIGN.md §5's one-material rule -- the rule is that one mesh cannot be split
  // by material. Ferns need their own program anyway: WHICH texture layers
  // billboard is compiled into the shader, and the two lists differ -- four tree
  // impostor layers against the fern's one -- so one shared material could not
  // spin both correctly.
  //
  // Three MESHES share that one material: the bed is an InstancedMesh per LOD
  // ring, because BatchedMesh is unusable on the Quest 2 and an InstancedMesh
  // holds one geometry. render/ferns.js's header has the argument.
  //
  // The whole Layers goes in, not just its paths: a fern takes a hue cue from
  // the terrain colour underfoot, which needs the snow band and the road
  // flattening as well as the path exclusions.
  await bootStep('ferns')
  // The village's own ferns come in as plants: the ones leaning on a wall, and the ones seated on a roof, which carry their own y.
  ferns = new Ferns(scene, height, waterSurfaces, layers, propTextures, { seed, rocks, bounds, cards: litterCards, plants: room.village ? [...roomSpec.decor.ferns, ...roofPlants] : [], nests: roosts, ground: terrain })
  lighting.patch(ferns.material, { mode: 'vertex', cacheKey: 'v2-prop-bb', torchFlat: true })
  ferns.syncSnowLine(layers)
  ferns.place(spawn.x, spawn.z)
  const fs = ferns.stats
  const fr = fs.rejected
  console.log(
    `[v2] ferns ${fs.placed} placed over ${fs.tiles} tiles in ${fs.placeMs.toFixed(0)} ms ` +
    `(${fs.density}/m^2 to ${fs.fullRadius} m, thinning to ${fs.radius} m, ` +
    `${fs.heightRange[0]}-${fs.heightRange[1]} m tall, pool ${fs.used}/${fs.pool}, ` +
    `rings ${fs.rings.join(', ')}) ` +
    `(dropped: ${fr.elev} elev, ${fr.slope} slope, ${fr.water} water, ${fr.snow} snow, ${fr.path} path)`
  )
  window.v2ferns = ferns

  // Grass, at 3 tufts per square metre -- the densest thing in the world by a
  // factor of sixty, and a material of its own for the same reason the ferns
  // have one: a mesh carries ONE material, and uBillboardLayers is a property of
  // the material, so a scatter whose cards live on a different impostor layer
  // needs its own. (Grass spins layer 34, ferns layer 31.)
  //
  // It follows the TREE pattern rather than the fern one, which is the whole
  // point of it: a tiled scatter that follows the camera, thinned so every
  // doubling of distance halves the density, and dissolved with an ordered
  // dither at each tuft's own cull distance so nothing pops. A fixed disc at
  // this density would be 46,000 instances for the same horizon. See
  // render/grass.js, which lays out where its ~54k triangles go.
  await bootStep('grass')
  buildGrass(grassStyle, spawn.x, spawn.z)
  // A/B hooks for the two grass strategies, from the console. `M` swaps the bed;
  // these tune it without a reload.
  //
  //   v2grass.tiling({ keep, short, flare })  the per-tile treatment, live --
  //     `keep` is the fragment mask and is OFF at 1.0 by default; see the note
  //     by stripKeep in material.js for why it is a LOOK knob and not a
  //     performance one, since the strip is two triangles either way.
  //   v2grass.size([lo, hi])  the height range in metres, which is also the
  //     clump WIDTH because a tile is square. Rebuilds.
  //   v2grass.density(n)  strips per square metre at full density. Rebuilds, and
  //     the triangle count is LINEAR in it -- the log line prints both.
  //
  // Those last two are the whole trade and they pull opposite ways: a strip is
  // two triangles at any size, so halving `size` costs 4x the instances to cover
  // the same ground. Both rebuild rather than reconfigure, because the pool, the
  // tile candidate count and the bank all depend on them.
  {
    const rebuild = (opts) => {
      player.headPosition(headTmp)
      buildGrass(grassStyle, headTmp.x, headTmp.z, opts)
    }
    window.v2grass = {
      style: (s) => { player.headPosition(headTmp); buildGrass(s, headTmp.x, headTmp.z) },
      tiling: (o) => { setStripTiling(o); return getStripTiling() },
      size: (h) => rebuild({ height: h }),
      density: (d) => rebuild({ density: d }),
    }
  }

  // Strewn litter: the small stones underfoot, tens of thousands of one
  // twenty-triangle pebble bedded into the ground within a few strides of her.
  // It is a sibling of the rock beds rather than a fifth bed of them because it
  // shares none of their machinery -- no bank, no tier ladder, no anchors -- and
  // it is constructed AFTER them so it can refuse to bed a pebble inside one.
  // See render/litter.js.
  await bootStep('litter')
  litter = new Litter(scene, height, waterSurfaces, layers, propTextures, { seed, ground: terrain, rocks, bounds })
  lighting.patch(litter.material, { mode: 'vertex', cacheKey: 'v2-litter' })
  litter.place(spawn.x, spawn.z)
  // Reachable from the console so the layer's cost can be measured on its own:
  // the panel's litter toggle also freezes mushrooms and deadwood.
  window.v2litter = litter
  const ls = litter.stats
  console.log(
    `[v2] litter ${ls.placed} pebbles (${ls.pool} pool) over ${ls.tiles} tiles in ` +
    `${ls.placeMs.toFixed(0)} ms, ${ls.tris} tris`
  )

  // Mushrooms, in clumps at the foot of what is already standing. THIS BLOCK
  // MUST STAY BELOW BOTH `trees` AND `rocks`, and that is a real dependency
  // rather than a tidy reading order: it is handed the live trees and rocks
  // instances and asks them, through anchorsInto, where their PLACED instances
  // actually are, because a clump grows against a trunk or a boulder and not on
  // open ground. Move this above the rocks block and nothing throws -- Rocks
  // would simply be an object with an empty scatter in it, every anchor query
  // would come back with nothing, and the world would silently have no
  // mushrooms in it. A missing layer with no error is the expensive kind of
  // bug, so leave the order alone.
  //
  // The array order is load-bearing too: [trees, rocks] is the order the
  // constructor documents, and the layer weights its anchor kinds by it.
  await bootStep('mushrooms')
  // A village grows no mushroom and no bone (DESIGN.md §30): the layers still
  // exist so a mushroom she carried in stays hers.
  mushrooms = new Mushrooms(scene, height, waterSurfaces, layers, propTextures, [trees, rocks], { seed, ground: terrain, none: !!room.village, bounds, cards: litterCards })
  // Its own cacheKey: three keys its program cache on this string, and this material's flags differ from the ferns'.
  lighting.patch(mushrooms.material, { mode: 'vertex', cacheKey: 'v2-mushroom-bb', torchFlat: true })
  // So a clump and the ground it stands on cross the snow line together, and so
  // that nothing sprouts above the line -- same contract as the trees and ferns.
  mushrooms.syncSnowLine(layers)
  mushrooms.place(spawn.x, spawn.z)
  const ms = mushrooms.stats
  // The rejection breakdown is printed by walking the object rather than by
  // naming its keys, because WHICH tests a site can fail is the mushroom
  // layer's own business and a key added there should show up here without a
  // second edit in this file.
  const mr = Object.entries(ms.rejected).map(([why, n]) => `${n} ${why}`).join(', ')
  console.log(
    `[v2] mushrooms ${ms.placed} in ${ms.clumps} clumps over ${ms.tiles} tiles in ` +
    `${ms.placeMs.toFixed(0)} ms (pool ${ms.used}/${ms.pool}) (dropped: ${mr})`
  )
  // The console hook lives here rather than beside window.v2ferns, because the
  // layer does not exist until this line has run.
  window.v2mushrooms = mushrooms
  // Within a distance ring the big things build first: trees, boulders, ferns, grass, then the small litter. Grass is rebuilt by buildGrass, so its source reads the live bed.
  const grassView = { get queue() { return grass ? grass.queue : [] }, _growTile: (job) => grass._growTile(job) }
  buildScheduler.add(trees, undefined, { name: 'trees', on: () => questToggles.trees, rank: 0, tile: TREE_TILE })
  buildScheduler.add(ferns, undefined, { name: 'ferns', on: () => questToggles.ferns, rank: 2, tile: FERN_TILE })
  buildScheduler.add(grassView, undefined, { name: 'grass', on: () => questToggles.grass, rank: 3, tile: GRASS_TILE })
  rocks.schedule(buildScheduler, { name: 'rocks', on: () => questToggles.boulders, rank: 1 })
  for (const [name, layer, tile] of [['litter', litter, litter.tile], ['mushrooms', mushrooms, MUSHROOM_TILE], ['deadwood', deadwood, DEADWOOD_TILE]]) buildScheduler.add(layer, undefined, { name, on: () => questToggles.litter, rank: 4, tile })
  grass.buildBudgetMs = 0

  // The bones: a rare find on any ground (render/bones.js), on the litter row
  // with the dead wood.
  await bootStep('bones')
  bones = new Bones(scene, height, waterSurfaces, layers, { seed, bank: await banks.bones, none: !!room.village, bounds, cards: litterCards, ground: terrain })
  for (const m of bones.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-gen-prop' })
  bones.place(spawn.x, spawn.z)
  walk.addBody(bones)
  bones.bakeCards(renderer)
  const bs = bones.stats
  console.log(
    `[v2] bones ${bs.skeletons} skeletons + ${bs.skulls} skulls over ${bs.tiles} tiles in ` +
    `${bs.placeMs.toFixed(0)} ms (pool ${bs.used}/${bs.pool}, bank ${bs.bankKB} KB, cards ${bs.cardBakeMs.toFixed(0)} ms)`
  )
  window.v2bones = bones

  // The carrots: bunches on open ground (render/carrots.js), placed against the
  // trees and rocks already standing, like the mushrooms; every tile in a
  // village, and its gardens planted in rows on top of the wild bed.
  await bootStep('carrots')
  carrots = new Carrots(scene, height, waterSurfaces, layers, rocks, { seed, bank: await banks.carrots, keep: room.village ? 1 : undefined, bounds, plots, labyrinths: palisades === null ? null : palisades.labyrinths, cards: litterCards, ground: terrain })
  for (const m of carrots.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-gen-prop' })
  carrots.bakeCards(renderer)
  carrots.place(spawn.x, spawn.z)
  const cs = carrots.stats
  console.log(
    `[v2] carrots ${cs.placed} in ${cs.clumps} clumps over ${cs.tiles} tiles in ${cs.placeMs.toFixed(0)} ms ` +
    `(pool ${cs.used}/${cs.pool}, bank ${cs.bankKB} KB, rejected ${Object.entries(cs.rejected).map(([why, n]) => `${n} ${why}`).join(', ')})`
  )
  window.v2carrots = carrots
  // The pumpkins: the back row of every town field (layers/trades.js pumpkinSpots).
  pumpkins = new Pumpkins(scene, (x, z) => height.heightAt(x, z), townPlan && !room.village ? townPlan.towns.flatMap((t) => t.works.filter((w) => w.kind === 'field').map((w) => ({ spots: pumpkinSpots(w) }))) : [], litterCards, { drawn: terrain })
  lighting.patch(pumpkins.material, { mode: 'vertex', cacheKey: 'v2-pumpkin' })
  lighting.patch(pumpkins.lanternMaterial, { mode: 'vertex', cacheKey: 'v2-lantern' })
  pumpkins.bakeCards(renderer)
  window.v2pumpkins = pumpkins

  // The rowboats: the viking rowboat afloat in the shallows of every lake, one
  // every 300 m or so of shoreline (render/rowboats.js), on the water row.
  await bootStep('rowboats')
  // A village's pond is a puddle with no shoreline to moor on: `none` grows no
  // tile and photographs no card, which is a quarter second of GPU readback.
  rowboats = new Rowboats(scene, height, waterSurfaces, { seed, bank: await banks.rowboats, none: !!room.village, moored: room.village ? [] : [plan.spawn.boat], bounds, cards: litterCards })
  for (const m of rowboats.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-gen-prop' })
  rowboats.place(spawn.x, spawn.z)
  rowboats.bakeCards(renderer)
  const rbs = rowboats.stats
  console.log(
    `[v2] rowboats ${rbs.placed} over ${rbs.tiles} tiles in ${rbs.placeMs.toFixed(0)} ms ` +
    `(pool ${rbs.used}/${rbs.pool}, bank ${rbs.bankKB} KB, cards ${rbs.cardBakeMs.toFixed(0)} ms, rejected ${Object.entries(rbs.rejected).map(([why, n]) => `${n} ${why}`).join(', ')})`
  )
  window.v2rowboats = rowboats
  // And the boats she can board: near ones come off the scatter and move,
  // rock and carry her (boats.js); the hull is stone to the walker.
  boats = new Boats(scene, rowboats, waterSurfaces, player, netplay)
  lighting.patch(boats.material, { mode: 'vertex', cacheKey: 'v2-gen-prop' })
  walk.addStone(boats)
  window.v2boats = boats // console: `v2boats.stats`, `v2boats.live`

  // The fish: a pool that follows her through whatever water is in reach (see
  // render/fish.js). Its materials are patched here, like every other layer's,
  // before the mesh and cutouts arrive -- the pool stays empty until they do.
  // A village seeds them on the seed its build found a school for in its lake.
  await bootStep('fish')
  fish = new Fish(scene, height, waterSurfaces, { seed: room.village ? roomSpec.fishSeed : seed, harm, swallow: swallowed, report: reportWarning })
  water.uniforms.uClarity.value.set(WATER.clarity, Math.sin((WATER.clarityAngle * Math.PI) / 180))
  for (const sp of fish.species) lighting.patch(sp.material, { mode: 'vertex', cacheKey: `v2-fish-${sp.id}` })
  fish.place(spawn.x, spawn.z)
  seaweed = new SeaweedScatter(scene, height, waterSurfaces, { seed, patch: (m, cacheKey) => lighting.patch(m, { mode: 'vertex', cacheKey }), cards: litterCards, ground: terrain })
  seaweed.bakeCard(renderer)
  seaweed.place(spawn.x, spawn.z, performance.now() / 1000)
  fish.ready.then(() => { if (build === roomBuild) fish.place(fish.head.x, fish.head.z) })
  window.v2fish = fish
  // Now and then one clears the surface of a lake near her and falls back in (render/fish-leap.js).
  fishLeap = new FishLeap(scene, height, waterSurfaces, fish)
  window.v2fishLeap = fishLeap

  // The frogs on the banks and the crabs on the lake boulders (render/frogs.js,
  // render/crabs.js). Both are tile scatters that ask the rocks, so after them.
  await bootStep('frogs')
  frogs = new Frogs(scene, height, waterSurfaces, { seed, rocks, ground: terrain, eat: (lure) => hands.eatLure(lure, 'frog') })
  frogs.ready.then(() => { if (build === roomBuild) frogs.photographRune(renderer) })
  frogs.her = her
  lighting.patch(frogs.material, { mode: 'vertex', cacheKey: 'v2-frogs' })
  frogs.place(spawn.x, spawn.z)
  console.log(`[v2] frogs ${frogs.stats.alive} on ${frogs.stats.tiles} tiles at boot`)
  window.v2frogs = frogs
  await bootStep('crabs')
  // The crab's cross card is photographed off its GLB, so the bake waits on the load.
  crabs = new Crabs(scene, height, waterSurfaces, { seed, rocks, cards: litterCards, harm, eat: (lure) => hands.eatLure(lure, 'crab') })
  crabs.her = her
  lighting.patch(crabs.material, { mode: 'vertex', cacheKey: 'v2-crabs' })
  crabs.place(spawn.x, spawn.z, clock.seconds)
  crabs.ready.then(() => { if (build === roomBuild) crabs.bakeCard(renderer) })
  console.log(`[v2] crabs ${crabs.stats.alive} on ${crabs.stats.perches} perches at boot`)
  window.v2crabs = crabs

  // The butterflies over the fields and through the woods (render/butterflies.js):
  // a scatter that lands on the trees, the rocks, the ferns and the deadwood, so after all of them.
  await bootStep('butterflies')
  butterflies = new Butterflies(scene, height, waterSurfaces, { seed, walk, clock, rocks, trees, ferns, deadwood })
  lighting.patch(butterflies.material, { mode: 'vertex', cacheKey: 'v2-butterflies', torchFlat: true })
  butterflies.place(spawn.x, spawn.z, clock.seconds)
  console.log(`[v2] butterflies ${butterflies.stats.alive} on ${butterflies.stats.tiles} tiles at boot`)
  window.v2butterflies = butterflies

  // The grasshoppers on the grass and the forest floor (render/grasshoppers.js):
  // seated on the walk surface, so after the rocks, and drawn in the marionettes' pool.
  await bootStep('grasshoppers')
  grasshoppers = new Grasshoppers(scene, height, waterSurfaces, { seed, walk, clock })
  lighting.patch(grasshoppers.heldMaterial, { mode: 'vertex', cacheKey: 'v2-grasshoppers-held' })
  grasshoppers.place(spawn.x, spawn.z)
  console.log(`[v2] grasshoppers ${grasshoppers.stats.alive} on ${grasshoppers.stats.tiles} tiles at boot`)
  window.v2grasshoppers = grasshoppers

  // The fireflies under the trees after dark (render/fireflies.js): one
  // instanced draw of sprite cards, admitted only beside a resident trunk, so after the trees.
  await bootStep('fireflies')
  fireflies = new Fireflies(scene, height, waterSurfaces, { seed, walk, trees })
  fireflies.place(spawn.x, spawn.z)
  window.v2fireflies = fireflies

  // The spiders on the trunks, the boulders and the ground (render/spiders.js):
  // a scatter that climbs the trees and the rocks, so after both. One material
  // for the mesh, its legs in the vertex shader, and one for the card.
  await bootStep('spiders')
  spiders = new Spiders(scene, height, waterSurfaces, { seed, trees, rocks, cards: litterCards, harm })
  lighting.patch(spiders.material, { mode: 'vertex', cacheKey: 'v2-spiders' })
  spiders.place(spawn.x, spawn.z)
  spiders.ready.then(() => { if (build === roomBuild) spiders.bakeCard(renderer) })
  console.log(`[v2] spiders ${spiders.stats.alive} in ${spiders.stats.groups} groups at boot`)
  window.v2spiders = spiders

  // The stag, the fox and the hare wandering the open ground (render/wildlife.js):
  // they stand on the WalkSurface, so after the rocks and the trees that compose
  // it. The GLBs land after boot; until they do the layer places nothing, and
  // the first frame after they land fills the tiles around her. A village holds
  // the small ones only (DESIGN.md §30): no stag, and no dragons below.
  await bootStep('wildlife')
  // Nothing wild spawns by a town's buildings or in a labyrinth (DESIGN.md §41).
  const wildAvoid = towns || palisades ? (x, z, pet = false) => (towns !== null && (pet ? towns.occupiesAt(x, z, 0) : towns.nearBuildingAt(x, z, 20))) || (palisades !== null && palisades.labyrinths.keepOutAt(x, z, 2)) || layers.castles.occupiesAt(x, z, 2) : null
  const farmPosts = towns ? farmFoxes(towns.towns).map((f) => ({ x: f.x, z: f.z, skin: f.skin, ground: (stands, wild) => foxGround(f, stands, wild) })) : []
  wildlife = new Wildlife(scene, height, waterSurfaces, { seed, walk, posts: farmPosts, atPost: (s) => atFence(clock.hourAt(s)), marionettes, dayness: (s) => clock.daynessAt(s), species: room.village ? ['fox', 'hare'] : null, avoid: wildAvoid, eat: (lure, sp) => hands.eatLure(lure, sp), harm, butt: (key, hp, x, z, now) => dragons.butted(key, hp, x, z, now), smallTreeNear: room.village ? null : (x, z) => trees.smallTreeNear(x, z, SMALL_TREE_M), coats })
  wildlife.her = her
  petRoom = roomKey(room.id, room.village ? cameInBy : null)
  if (petsIn.has(petRoom)) { wildlife.restorePets(petsIn.get(petRoom), clock.seconds); petsIn.delete(petRoom) }
  wildlife.marks = (x, z) => {
    const R = LABYRINTH.seek
    const marks = [
      ...(townPlan ? townPlan.towns : []),
      ...(caveSites !== null ? caveSites.mouths : []),
      ...(roosts ? roosts.sites() : []),
      ...(palisades ? palisades.labyrinths.sitesIn(x - R, z - R, x + R, z + R).map((s) => ({ x: s.cx, z: s.cz })) : []),
    ]
    let best = null
    for (const m of marks) if (best === null || Math.hypot(m.x - x, m.z - z) < Math.hypot(best.x - x, best.z - z)) best = m
    return best
  }
  for (const m of wildlife.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-wildlife' })
  wildlife.ready.then(() => {
    if (build !== roomBuild) return
    wildlife.place(player.rig.position.x, player.rig.position.z)
    // The ward runes are carved where the castles are, and no castle stands in a village.
    if (!room.village) wildlife.photographRunes(renderer)
    // Compiled now, not when the first far herd comes into view; compile skips a hidden mesh.
    const { visible } = marionettes.mesh
    marionettes.mesh.visible = true
    renderer.compileAsync(marionettes.mesh, camera, scene)
    marionettes.mesh.visible = visible
    console.log(`[v2] wildlife ${JSON.stringify(wildlife.stats.alive)} on ${wildlife.stats.tiles} tiles`)
  })
  window.v2wildlife = wildlife
  bodyPush.soft.push(wildlife)
  if (!room.village) {
    wildStriders = new WildStriders(scene, { walk, avoid: wildAvoid, crowd: townsfolk ? townsfolk.crowd : null, harm, eat: (lure) => hands.eatLure(lure, 'strider'), bond: striderBond, returned: (key) => townsfolk.unlend(key), lend: (key) => townsfolk.lendKey(key) })
    wildStriders.her = her
    for (const m of wildStriders.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-striders' })
    walk.addBody(wildStriders)
    window.v2wildStriders = wildStriders // console: `v2wildStriders.stats`
    wildStriders.ready.then(() => { if (build === roomBuild) wildStriders.inner.photographRune(renderer) })
  }
  // The room's creatures over the relay (creature-net.js): a lured animal's
  // anchors out, everyone else's in, routed to its layer by the key's first word.
  creatureNet = new CreatureNet(netplay, clock, [{ layer: wildlife, prefixes: ['st', 'fx', 'hr'] }])
  creatureNet.add(peerBurns, ['hu'])
  creatureNet.add(frogs, ['fg'])
  creatureNet.add(fish, ['fs'])
  // The four small layers whose whole life is closed form send one thing only:
  // the release, so a creature let out of a hand lands on every client rather
  // than vanishing into it for everyone but the one who dropped it.
  creatureNet.add(butterflies, ['bf'])
  creatureNet.add(spiders, ['sp'])
  creatureNet.add(crabs, ['cb'])
  creatureNet.add(grasshoppers, ['gh'])
  window.v2creatureNet = creatureNet

  // The abominable snowmen above the snow line (render/snowmen.js): the same
  // ground and the same late-landing GLB as the wildlife.
  await bootStep('snowmen')
  snowmen = new Snowmen(scene, height, waterSurfaces, { seed, walk })
  snowmen.her = her
  if (townPlan) { const plan = townPlan.towns; snowmen.inTown = (x, z) => plan.some((t) => Math.hypot(t.x - x, t.z - z) < t.radius) }
  for (const m of snowmen.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-snowmen' })
  snowmen.ready.then(() => {
    if (build !== roomBuild) return
    snowmen.place(player.rig.position.x, player.rig.position.z, clock.seconds)
    console.log(`[v2] snowmen ${snowmen.stats.alive} on ${snowmen.stats.tiles} tiles`)
  })
  creatureNet.add(snowmen, ['sn'])
  // The creatures' new tiles come in on the build budget: the big ones after the trees, the perchers after the rocks they sit on, the insects after the grass.
  for (const [name, layer, rank] of [['snowmen', snowmen, 0.5], ['wildlife', wildlife, 0.5], ['spiders', spiders, 1.5], ['crabs', crabs, 1.5], ['frogs', frogs, 1.5], ['fish', fish, 1.5], ['butterflies', butterflies, 3.5], ['grasshoppers', grasshoppers, 3.5], ['fireflies', fireflies, 3.5]]) {
    layer.schedule(buildScheduler, { name: `animal.${name}`, rank, on: name === 'fireflies' ? () => animalOn(name) && fireflies.night : () => animalOn(name) })
  }
  if (wildStriders) creatureNet.add(wildStriders, ['ws'])
  if (townsfolk) creatureNet.add(townsfolk, ['ts'])
  if (castleFolk) creatureNet.add(castleFolk, ['kf'])
  window.v2snowmen = snowmen
  // The bone drakes asleep on half the dry skeleton sites (render/bone-drakes.js).
  drakeWorld = drakeOverworld(bones, height, waterSurfaces, walk, (x, z, r) => [
    ...(castles ? castles.sites.map((s) => ({ x: s.x, z: s.z, r: s.reach })) : []),
    ...(palisades ? palisades.labyrinths.sitesIn(x - r, z - r, x + r, z + r).map((s) => ({ x: s.cx, z: s.cz, r: s.reach })) : []),
  ])
  boneDrakes = new BoneDrakes(scene, { world: drakeWorld, loot })
  walk.addBody(boneDrakes.bodiesOf(drakeWorld))
  for (const m of boneDrakes.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-bone-drakes' })
  creatureNet.add(boneDrakes, ['bd'])
  window.v2boneDrakes = boneDrakes

  // Her hands (hands.js): what a controller takes from the beds, the ground
  // and the creature layers, holds, drops and stows, so after every layer it
  // picks from; the roosts come later and register their eggs themselves. The desktop's hand is a point a little under and ahead of the camera
  // with a longer reach, so G takes what the cursor is looking at up close.
  await bootStep('hands')
  hands = new Hands(scene, {
    walk,
    lit: (m) => lighting.materials.has(m),
    water: waterSurfaces,
    haptic: questPulse,
    stow: (rec) => {
      if (roomFor(backpack, rec) < countOf(rec)) return false
      // A stowed torch goes out.
      rec.lit = false
      stow(backpack, hands.pack(rec))
      paintBackpack()
      playStow()
      return true
    },
    // A drop meeting the ground: an animal's footfall where it lands. `ambience` stands for the clips having loaded.
    thud: (x, y, z) => { if (ambience) sound.play('footfall', { bus: 'near', rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.6, at: heardAt({ x, y, z }) }) },
    splash: (x, y, z) => { if (ambience) sound.play('splash', { bus: 'near', rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.7, at: heardAt({ x, y, z }) }) },
    douse: (x, y, z) => { if (ambience) sound.play('extinguish', { bus: 'near', rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: 0.7, at: heardAt({ x, y, z }) }) },
    // A creature eating from her hand: deeper from a strider, a stag, a Lithian or a bone drake. A hob gone down a frog wrongs its glade, the nearest leafkin within HOB_WITNESS_M seeing it.
    eaten: (lure, eater, rec) => {
      if (ambience && eater !== 'skeleton' && eater !== 'giant') sound.play('eat', { bus: 'near', rate: eater === 'strider' || eater === 'stag' || eater === 'lithian' || eater === 'bone-drake' ? 0.7 : 1, gain: 0.8, at: heardAt(lure) })
      if (rec.kind !== 'hob') return
      hobs.eaten(rec)
      let witness = null, best = HOB_WITNESS_M
      for (const c of villagers.all) {
        const d = Math.hypot(c.x - lure.x, c.z - lure.z)
        if (!c.hidden && d < best) { witness = c; best = d }
      }
      if (witness === null) return
      villagers.chide(witness.id)
      trust.wrong(villageSeed(), 'hob-fed', witness.id)
    },
    scale: herScale(),
    world: 'overworld',
    // A peer's thing in a cave is taken to be in hers: the room does not say which system.
    worldOf: handsWorldAt,
  })
  hands.addSource(mushrooms, 'mushroom')
  hands.addSource(carrots, 'carrot')
  hands.addSource(pumpkins, [PUMPKIN, LANTERN])
  placeLanterns()
  // One source owns a kind, so 'spider' is the woods' and a built cave's together: a cave spider is held as a woods one, and goes back to whichever world she lets it go in.
  const caveSpiders = () => (caveBuild !== null && spiders.loaded ? caveBuild.room.spiders : null)
  hands.addSource({
    pickAt: (x, y, z, reach, cap) => {
      const woods = spiders.pickAt(x, y, z, reach, cap), under = caveSpiders()
      const deep = under === null ? null : under.pickAt(x, y, z, woods === null ? reach : woods.dist)
      return deep === null ? woods : deep
    },
    take: (hit, stowMax) => (hit.cave === true ? spiders.record(caveSpiders().take(hit).size, CAVE_SPIDER_TINT, hit.s.phase) : spiders.take(hit, stowMax)),
    dress: (slot) => spiders.dress(slot),
    drawn: (name, rec) => spiders.drawn(name, rec),
    release: (rec, x, y, z, head) => (cave !== null ? caveBuild.room.spiders.release(rec, x, y, z, head) : spiders.release(rec, x, y, z, head)),
    evict: (key, x, z) => (key === CAVE_SPIDER_TAKEN ? caveBuild !== null && caveBuild.room.spiders.evict(key, x, z) : spiders.evict(key, x, z)),
  }, 'spider')
  hands.addSource(butterflies, 'butterfly')
  hands.addSource(fish, 'fish')
  hands.addSource(crabs, 'crab')
  hands.addSource(frogs, 'frog')
  if (townsfolk) {
    handovers = new Handovers({ folk: townsfolk, castle: () => castleFolk, hands, take: takeHeld, bite: (x, y, z) => { if (ambience) sound.play('eat', { bus: 'near', gain: 0.7, at: heardAt({ x, y, z }) }) } })
    creatureNet.add(handovers, ['gv'])
    window.v2handovers = handovers
    brawls = new Brawls({
      folk: townsfolk, castle: () => castleFolk, hands, walk: () => walk,
      place: () => (cave !== null ? null : indoors !== null ? 'house' : inCastle !== null ? 'castle' : 'out'),
      sees: (a, b) => surfacesHere().strike(sightFrom.copy(a), sightTo.copy(b)) === null,
      foeAt, strike: (at) => harm(BRAWL.hp, 'a fighter\'s sword', at),
    })
    creatureNet.add(brawls, ['bw'])
    window.v2brawls = brawls
  }
  // Pebbles are not picked up; the source still dresses one already in a backpack.
  hands.addSource({ pickAt: () => null, take: () => { throw new Error('a pebble is not picked up') }, dress: (slot) => litter.dress(slot) }, 'pebble')
  hands.addSource(grasshoppers, 'grasshopper')
  hands.addSource(bones, bones.kinds)
  hands.addSource(flareGuns, FLAREGUN)
  hands.addSource(flints, FLINT)
  hands.addSource(bows, BOW)
  hands.addSource(sticks, STICK)
  hands.addSource(chalkStones, CHALK)
  caveCaps.pool = mushrooms.pool
  hands.addSource(caveCaps, CAVECAP)
  hands.addSource(items, Object.keys(ITEMS))
  skeletons = new Skeletons(scene, { walk, hands, pumpkins, townsfolk, conv: () => conversations, friends: boneFriends, room: petRoom, me: () => netplay.id, bones: bones.kinds, fetches: [STICK] })
  creatureNet.add(skeletons, ['bn'])
  for (const m of skeletons.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-skeletons' })
  lighting.patch(skeletons.boneMat, { mode: 'vertex', cacheKey: 'v2-skeleton-bones' })
  dreapers = new Dreapers({ cave: caveHost })
  creatureNet.add(dreapers, ['dp', 'dq'])
  beastGifts = new BeastGifts({ layers: [snowmen, dreapers], hands, net: netplay, take: takeHeld, bite: (x, y, z) => { if (ambience) sound.play('eat', { bus: 'near', rate: 0.7, gain: 0.8, at: heardAt({ x, y, z }) }) } })
  creatureNet.add(beastGifts, ['gb'])
  for (const m of dreapers.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-dreapers', torchFacing: true })
  ambush = new Ambush(scene, { heightAt: (x, z) => walk.heightAt(x, z), asset: () => { dreapers.lazy.want(); return dreapers.loaded ? dreapers.asset : null } })
  creatureNet.add(ambush, ['da'])
  for (const m of ambush.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-ambush' })
  lithians = new Lithians({ stone: caveStone, cave: caveHost })
  creatureNet.add(lithians, ['lt', 'lg'])
  for (const m of lithians.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-lithians', torchFacing: true })
  chimeskinks = new Chimeskinks({ cave: caveHost })
  creatureNet.add(chimeskinks, ['ck', 'cq', 'ct'])
  rumpuses = new Rumpuses({ cave: caveHost })
  creatureNet.add(rumpuses, ['rp', 'rq'])
  for (const m of rumpuses.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-rumpuses', torchFacing: true })
  for (const m of chimeskinks.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-chimeskinks', torchFacing: true })
  hands.addSource(chimeskinks, 'chimeskink')
  hands.addSource(skeletons, ['bone', 'ghostcap'])
  window.v2skeletons = skeletons
  wisps = new Wisps(scene)
  castleGhost = new CastleGhost(scene)
  treats = new Treats(SEED, doorsAnswered)
  for (const m of treats.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-treats' })
  hands.addSource(treats, 'candy')
  knocking = null
  hands.addHand('left', leftGrip, { grip: true })
  hands.addHand('right', rightGrip, { grip: true })
  deskHand = new THREE.Group()
  deskHand.position.set(DESK_HAND_REST.x, DESK_HAND_REST.y, DESK_HAND_REST.z)
  camera.add(deskHand)
  hands.addHand('desk', deskHand, { reach: 4 * REACH_M })
  window.v2hands = hands
  // The green giants of each labyrinth (render/giants.js), on the bare ground so a brush with a wall never stands one on the posts.
  if (palisades) {
    giants = new Giants(scene, palisades.labyrinths, { walk: height, hands, carrots, mushrooms })
    for (const m of giants.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-giants' })
    creatureNet.add(giants, ['gg'])
    window.v2giants = giants
  }
  // The room's things (hands-net.js): what her hands hold and let go, to the relay; every peer's, and the beds a peer has picked from, back.
  handsNet = new HandsNet(hands, netplay, peerAvatars, taken)
  window.v2handsNet = handsNet

  // The pairs of dragons that live in the roosts (render/dragons.js), hunting
  // the wildlife's stags. They wait for their GLB like the rest.
  await bootStep('dragons')
  if (!room.village) {
    walk.addStone(roosts)
    hands.addSource(roosts, 'egg')
    dragons = new Dragons(scene, height, { seed, ground: walk, roosts, wildlife, water: waterSurfaces, labyrinths: biome.labyrinths, harm, fright: (key, x, z) => wildStriders.fright(key, x, z), kindle: (x, y, z, r, hit, most) => wildfire.scorch(x, y, z, r, hit, most, fireNow()) })
    dragons.births = 1
    for (const m of dragons.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-dragons' })
    dragons.ready.then(() => {
      if (build !== roomBuild) return
      dragons.photographRune(renderer)
      console.log(`[v2] dragons: fly pose ${(2 * dragons.fly.halfZ * dragons.asset.sizeM / dragons.asset.span).toFixed(1)} m across`)
    })
    window.v2dragons = dragons
    bodyPush.soft.push(dragons)
    creatureNet.add(dragons, ['dr'])
  }

  // The leafkin village entrances (render/entrances.js, DESIGN.md §30): a
  // mouth on the face of every hollow boulder the rocks hold resident, or in a
  // village the one mouth out, where its file says. The leafkin's ground is
  // the one each screen is walked over.
  await bootStep('entrances')
  const ground = room.village ? null : new LeafkinGround({ field: height, water: waterSurfaces, trees, rocks, deadwood, mushrooms })
  entrances = new Entrances(scene, height, waterSurfaces, rocks, { seed, bank: await banks.mouth, fixed: room.village ? [roomSpec.exit] : null, ground, trees, ferns, cards: litterCards })
  for (const m of entrances.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-gen-prop' })
  entrances.bakeCards(renderer)
  entrances.place(spawn.x, spawn.z)
  walk.addStone(entrances)
  console.log(`[v2] entrances ${entrances.stats.placed} mouths in ${entrances.placeMs.toFixed(1)} ms, refused ${JSON.stringify(entrances.stats.rejected)}`)
  if (caveSites !== null) {
    caveMouths = new CaveMouths(caveSites.mouths, scene, { tunnel: await banks.tunnel, stone: caveStone, cards: litterCards, field: height, layers })
    caveMouths.bakeCard(renderer)
    for (const m of caveMouths.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-cave-mouth' })
  }
  window.v2entrances = entrances

  // One leafkin a village (render/leafkin.js), out of its mouth into the wood for mushrooms, its caps carried by the hands' pool. None inside a village.
  if (room.leafkin) {
    await bootStep('leafkin')
    leafkin = new Leafkin(scene, { ground, walk, entrances, mushrooms, hands })
    for (const m of leafkin.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-leafkin' })
    leafkin.ready.then(() => { if (build === roomBuild) console.log(`[v2] leafkin ${leafkin.asset.height.toFixed(2)} m body, ${Object.keys(leafkin.durations).length} clips`) })
    creatureNet.add(leafkin, ['lk'])
  }
  window.v2leafkin = leafkin
  // The villagers (render/villagers.js): the leafkin who live here, one a house and a spare, about the roads and in and out of their doors.
  if (room.village) {
    await bootStep('villagers')
    // Their seats: the hearth's stools, sat on facing the fire, and the scattered ones.
    const seats = [...hearth.stools.map((s) => ({ x: hearth.x + s.x, z: hearth.z + s.z, top: hearth.y + s.top, r: s.r, lookX: hearth.x, lookZ: hearth.z })), ...stools.seats()]
    villagers = new Villagers(scene, waterSurfaces, { walk, roads: roomSpec.doc.roads, doors: roomProps.doors(), lake: roomSpec.lake, seats, seed: villageSeed(), exit: roomSpec.exit, hands, mushrooms, fire: { x: hearth.x, z: hearth.z }, hourAt: (s) => clock.hourAt(s), keeps: keepsGift, ...leafkinHands })
    for (const m of villagers.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-villagers' })
    villagers.ready.then(() => console.log(`[v2] villagers ${villagers.all.length} over ${villagers.graph.nodes.length} road nodes`))
    creatureNet.add(villagers, ['vg'])
    creatureNet.add(houseHost, [HOUSE_WIRE])
    // Their pets (render/hobs.js): a hob weevil at most houses, trailing its owner or keeping the yard, babies trailing it.
    hobs = new Hobs(scene, { walk, villagers, seed: villageSeed() })
    hands.addSource(hobs, 'hob')
    for (const m of hobs.materials) lighting.patch(m, { mode: 'vertex', cacheKey: 'v2-hobs' })
    hobs.ready.then(() => console.log(`[v2] hobs ${hobs.stats.adults} adults, ${hobs.stats.babies} babies`))
  }
  window.v2villagers = villagers
  window.v2hobs = hobs
  if (townsfolk || villagers) {
    const caves = caveSites ? caveSites.mouths.map((m, mouth) => ({ system: m.system, mouth, x: m.x, z: m.z })) : []
    const keeps = layers.castles.list.map((site) => { const [x, z] = castleToWorld(site, site.gate[0], site.gate[1]); return { site: site.id, x, z } })
    const hideouts = townsfolk ? townHideouts(townsfolk.towns, caves, keeps) : null
    if (townsfolk) talkRegion = { towns: townsfolk.towns, caves }
    conversations = new Conversations(scene, { seed: SEED, towns: townsfolk ? townsfolk.towns : [], townsfolk, villagers, villageSeed: villagers ? villageSeed() : 0, mem: talkMem, known: talkKnown, rapport: talkRapport, log: talkLog, upload: uploadQuestTexture, engine: () => sound, pack, roosts, wrongs: talkWrongs, heard: heardAt, caves, castles: keeps, hideouts, castle: () => castleFolk, yule: (t) => (christmas === null ? null : christmas.yule(t)), hang: (t, i, skin) => christmas !== null && christmas.hangOn(t, i, skin), around: talkAround, sights: dragonSights, lanterns: () => hands.loose.filter((i) => i.rec.kind === LANTERN), unlocked: (site) => loot.taken(place('k', castleKey(site)), DUNGEON_BITS.unlocked), putOut: () => { if (indoors !== null && !doorBusy) leaveHouse().catch(reportRuntimeError) } })
  }
  window.v2conversations = conversations
  if (!room.village) christmas = window.v2christmas = new Christmas(christmasWorld())

  // The ambient sound over this room's layers, once the clips are in.
  await bootStep('sound')
  soundReady.then((ok) => {
    if (!ok || build !== roomBuild) return
    // The towns' doors, but those of the house she is in, which its residents sound.
    const folk = townsfolk
    const townDoors = folk && { voices: (into) => folk.voices(into, indoors && indoors.town ? indoors.town : null) }
    ambience = new Ambience({
      engine: sound,
      sense: new WorldSense({ field: height, water: waterSurfaces, rocks, biome: trees.biome }),
      // Whose feet are heard: each herd's walking bodies against the footfalls of its clip library, the fox's yip and the stag's grunt on top; the crabs together hold one loop and a startled spider fires it once; the dragons beat, roar and growl; the fish swoosh as they set off.
      herds: [{ layer: wildlife, clips: 'quadruped', calls: { fox: 'foxYip', stag: 'deerGrunt' }, steps: { stag: { sound: 'tread', rule: 'hoof' } } }, { layer: snowmen, clips: 'human', sound: 'tread', rule: 'thud' }, { layer: bonesWithHer(skeletons, true), clips: 'human', bus: 'near', sound: 'footstep', rule: 'villagerStep' }, { layer: bonesWithHer(skeletons, false), clips: 'human', sound: 'footstep', rule: 'villagerStep' }, giants && { layer: giants, clips: 'human', sound: 'tread', rule: 'giantThud' }, boneDrakes && { layer: boneDrakes, clips: 'bone-drake', sound: 'lithianStep', rule: 'lithianStep' }, boneDrakes && { layer: boneDrakes, clips: 'bone-drake', bus: 'near', cave: true, sound: 'lithianStep', rule: 'lithianStep' }, { layer: dreapers, clips: 'human', bus: 'near', cave: true, sound: 'tread', rule: 'dreaperThud' }, { layer: lithians, clips: 'lithian', bus: 'near', cave: true, sound: 'lithianStep', rule: 'lithianStep' }, { layer: rumpuses, clips: 'rumpus', bus: 'near', cave: true, sound: 'footfall', rule: 'rumpusPatter' }, leafkin && { layer: leafkin, clips: 'human' }, villagers && { layer: villagers, clips: 'human', sound: 'footstep', rule: 'villagerStep' }, folk && { layer: { bodies: (into) => folk.ears(into), heard: (ear) => folk.afoot(ear) }, clips: 'human', sound: 'footstep', rule: 'villagerStep' }, { layer: atHome, clips: 'human', bus: 'near', sound: 'footstep', rule: 'villagerStep' }, townsfolk && townsfolk.striders && { layer: townsfolk.striders, clips: 'bird', sound: 'tread', rule: 'stride' }, wildStriders && { layer: wildStriders, clips: 'bird', sound: 'tread', rule: 'stride' }].filter(Boolean),
      voiced: [leafkin && { layer: leafkin, rule: 'voice' }, villagers && { layer: villagers, rule: 'villagerVoice' }, hobs && { layer: hobs, rule: 'hobCry' }, giants && { layer: giants, rule: 'giantScream' }, boneDrakes && { layer: boneDrakes, rule: 'lithianGrowl' }, boneDrakes && { layer: boneDrakes, rule: 'lithianGrowl', bus: 'near', cave: true }, { layer: dreapers, rule: 'dreaperChatter', bus: 'near', cave: true }, { layer: ambush, rule: 'dreaperChatter' }, { layer: lithians, rule: 'lithianGrowl', bus: 'near', cave: true }, { layer: chimeskinks, rule: 'chimeskinkChime', bus: 'near', cave: true }, { layer: rumpuses, rule: 'rumpusVoice', bus: 'near', cave: true }, { layer: { voices: (into) => (caveBuild === null ? into : caveBuild.room.spiders.voices(into)) }, rule: 'caveSpider', bus: 'near', cave: true }, snowmen && { layer: snowmen, rule: 'giantScream' }, { layer: bonesWithHer(skeletons, true), rule: 'villagerVoice', bus: 'near' }, { layer: bonesWithHer(skeletons, false), rule: 'villagerVoice' }, { layer: castleGhost, rule: 'villagerVoice', bus: 'near' }, townsfolk && { layer: { voices: (into) => townsfolk.screams(into) }, rule: 'humanScream' }, brawls && { layer: { voices: (into) => (indoors === null && inCastle === null ? brawls.voices(into) : into) }, rule: 'plea' }, brawls && { layer: { voices: (into) => (indoors === null && inCastle === null ? into : brawls.voices(into)) }, rule: 'plea', bus: 'near' }, { layer: atHome, rule: 'villagerVoice', bus: 'near' }, townDoors && { layer: townDoors, rule: 'door' }, { layer: frogs, rule: 'frogHop' }, { layer: fishLeap, rule: 'splash' }, townsfolk && townsfolk.striders && { layer: townsfolk.striders, rule: 'striderCall' }, wildStriders && { layer: wildStriders, rule: 'striderCall' }, { layer: wildlife, rule: 'contented' }].filter(Boolean),
      crawlers: [crabs],
      startlers: [spiders],
      dragons,
      fish,
      grasshoppers,
      // A village's pond is too small for a wave to break on its shore: the quiet lapping alone.
      waves: !room.village,
      // A violin through the wall of half a village's houses.
      fiddlers: room.village ? roomProps.fiddlers() : [],
      // The crackle of the clearing's hearth or of every town's, and a soft one from every torch while they are lit.
      campfires: hearth ? [hearth.fire] : townsfolk ? townsfolk.fires : [],
      blaze: () => (wildfire ? wildfire.list.concat(litTipList) : litTipList),
      hearth: () => {
        if (!indoors || !indoors.town) return null
        const o = indoors.view.group.position, f = indoors.room.hearth.fire
        return houseOut({ x: o.x + f.x, y: o.y + f.y, z: o.z + f.z }, {})
      },
      torches: lamps ? { at: lamps.lamps.map((l) => ({ x: l.x, y: l.flameY, z: l.z })), lit: () => lamps.lit } : null,
      // A labyrinth's drums from its middle, till she has stood there.
      drums: (head) => {
        const pal = palisades
        if (pal === null || !pal.labyrinths.nearness(head.x, head.z, SOUND_RULES.drums.reach, drumsHere)) return null
        const s = drumsHere.s
        if (drumsStilled.has(`${s.rx},${s.rz}`)) return null
        drumsAt.x = s.cx; drumsAt.y = head.y; drumsAt.z = s.cz; drumsAt.near = drumsHere.near
        return drumsAt
      },
      // The boat creaking and lapped at beside her: her own while aboard, else the nearest.
      boat: (head, reach) => {
        const b = boats.ride ?? rowboats.near(head.x, head.z, reach)[0]
        if (b === undefined) return null
        boatHeard.x = b.x; boatHeard.y = b.y; boatHeard.z = b.z; boatHeard.aboard = b === boats.ride
        return boatHeard
      },
    })
    window.v2ambience = ambience
  })

  // Last of the layers, so the cursor readout can be bound now. Deliberately
  // here rather than lazily inside the readout: a missing scatter should be a
  // boot error next to the thing that failed to build, not a readout that
  // silently stops naming ferns.
  await bootStep('ui')
  bindCursorPicks()
  if (propLayersReady) bakeImpostors()

  // Each layer starts where its toggle says, READ FROM THE TOGGLE rather than
  // from a literal, so a changed default takes effect instead of leaving the
  // panel claiming a layer is on while the world shows none.
  // litter/mushrooms/deadwood share the one `litter` row -- see
  // QUEST_TOGGLE_ROWS -- and are always constructed either way, because
  // mushrooms anchors onto placed trees and rocks whether it is drawn or not.
  //
  // `water.group` IS THE NODE THE `water` ROW OWNS, all the way through. Every
  // v2 lake and river is a child of it -- WaterSurfaces parents its own group
  // under this one -- so hiding it and then toggling the CHILD is a lake that
  // can never be shown, the parent flag still false underneath.
  terrain.batch.visible = questToggles.terrain
  terrainWire.visible = questToggles.terrainWire
  applyTreeVisibility()
  setTierTint(questToggles.critterTint)
  rocks.setHollowTint(questToggles.critterTint)
  applyRockVisibility()
  grass.batch.visible = questToggles.grass
  applyFernVisibility()
  water.group.visible = questToggles.water
  rowboats.batch.visible = questToggles.water
  rowboats.batch.setShown(questToggles.water)
  water.setCubeReflections(questToggles.reflections)
  aurora.mesh.visible = questToggles.aurora
  applyLitterVisibility()
  applyAnimalVisibility()
  applyVillageVisibility()
  // The reflection is a 128 px silhouette of the skyline: ground clutter, the
  // near fern rings and every creature are sub-pixel in it and each is a draw
  // call per captured face.
  worldProbe.exclude(
    ...[
      grass, litter, mushrooms, deadwood, sticks, bones, carrots, frogs, crabs, butterflies, grasshoppers,
      fireflies, spiders, wildlife, snowmen, giants, leafkin, villagers, hobs, dragons, roosts, townsfolk, townsfolk?.striders,
    ].filter(Boolean).map((l) => l.batch),
    litterCards.group,
    ...ferns.meshes.slice(0, ferns.ringCount)
  )
  // The quadtree's own header says the XR route wants 4.0 degrees or coarser
  // and that 3.0 spends 91% of terrain's whole triangle share, against 68% at
  // 4.0.
  //
  // 5.72 rather than 4.0: measured over a 48-camera walking sweep of the real
  // heightmap, worst-case selection is 262 leaves at 4.0 against 175 at 5.72,
  // which is 335k triangles against 224k before any culling. The ceiling is
  // MAX_TRI_DEG = atan(2 / CHUNK_RES) = 7.125 degrees, where the range floor in
  // the split rule stops the rule from refining at all.
  LOD.triDeg = Math.min(MAX_TRI_DEG, 5.72)
  // THE GROUND DRAWS LAST AND NEAR TO FAR. Its stipple block is the dearest
  // fragment in the frame, and the Quest pays for every ground fragment that
  // passes the depth test when it draws, buried afterwards or not: first and
  // unsorted it paid for 1.7 screens to show 8% of one (_notes/perf-ledger.md,
  // "Ground fragments"). GROUND_ORDER puts it behind the props; three's chunk
  // sort (TerrainV2's default) keeps far hills from shading under near ones,
  // at a sweep over a few hundred chunks an eye that the trace cannot see.
  // No per-instance frustum cull beside it: TerrainV2.cullDeg hides the chunks
  // behind her with the cone test _syncVisibility already runs.
  terrain.batch.perObjectFrustumCulled = false
  terrain.batch.renderOrder = GROUND_ORDER
  terrain.cullDeg = (70 * Math.PI) / 180
  // The first build reports from bootDone, which has the overlay to take down
  // and a save to apply after this returns; a swap has nothing after it.
  if (build > 1) bootReport(room.id)
  return { spawn, fresh }
}

/**
 * What each hand held goes back into that hand, or, while its source has not landed the asset it is dressed with, into a free backpack slot.
 * Each hand is emptied first, not given over: give drops what a hand holds, which would leave a second copy of the saved thing where the load stood her.
 */
function restoreHeld(held) {
  for (const key of HAND_KEYS) {
    hands.empty(key)
    if (!(key in held)) continue
    const slot = held[key]
    if (hands.dressed(slot) !== null) { hands.give(key, slot, handsHead()); continue }
    if (stow(backpack, slot)) console.warn(`[v2] the ${slot.kind} in the ${key} hand is not dressed yet, put in the backpack`)
    else console.warn(`[v2] the ${slot.kind} in the ${key} hand is not dressed yet and the backpack is full; lost`)
  }
  paintBackpack()
}

// WHAT IS DRAWING BEFORE ANYTHING IS SWITCHED ON.
//
// The quest panel reports CALLS and TRIS off renderer.info, and those are totals
// with no names attached -- "88 draw calls and 8000 triangles on an empty world"
// is a question the panel cannot answer, and the headset has no console to poke
// at. This walks the graph once at boot and names every drawable that is actually
// visible, so the boot number is an inventory rather than a mystery.
//
// IT DELIBERATELY DOES NOT FILTER BY FRUSTUM -- an
// object out of view still costs its slot in this inventory the moment you turn
// towards it, and hiding it here would make the census disagree with the panel
// depending on which way the wearer happened to be facing.
//
// One line per drawable, coarsest first, and a total that should match the
// panel's CALLS on the flatscreen. In XR the panel's number is the TWO-EYE sum
// (three resets info once per render() and then loops camera.cameras), so expect
// the panel to read double this.
function logSceneCensus() {
  const rows = []
  scene.traverseVisible((o) => {
    const geo = o.geometry
    if (!geo || !o.isMesh) return
    const instances = o.isInstancedMesh ? o.count : 1
    // A layer waiting on its GLB stands as an empty geometry with no instance
    // on it (spiders.js, and every critter layer built the same way). Nothing
    // is drawn, so there is no row -- and the throw below is for a mesh that IS
    // drawn with no geometry under it, which is a bug.
    if (instances === 0) return
    const index = geo.getIndex()
    const position = geo.getAttribute('position')
    if (!index && !position) throw new Error(`scene census: ${o.name || o.type} is a mesh with neither an index nor a position attribute`)
    const verts = index ? index.count : position.count
    rows.push({
      name: o.name || o.type,
      tris: Math.floor(verts / 3) * instances,
      // A BatchedMesh's index buffer is its whole ALLOCATION -- SLOT_COUNT chunks
      // worth -- not what a frame draws, so its row is an upper bound and says so
      // rather than being silently wrong. Every batch is hidden at boot, which is
      // the only reason this is a footnote and not a correction.
      note: o.isInstancedMesh ? `${instances} instances` : o.isBatchedMesh ? 'batched, whole allocation' : '',
    })
  })
  rows.sort((a, b) => b.tris - a.tris)
  const tris = rows.reduce((s, r) => s + r.tris, 0)
  console.log(`[v2] scene census at boot: ${rows.length} visible meshes = ${rows.length} draw calls, ${tris} triangles (one eye)`)
  for (const r of rows.slice(0, 24)) {
    console.log(`      ${String(r.tris).padStart(7)} tris  ${r.name}${r.note ? `  (${r.note})` : ''}`)
  }
  if (rows.length > 24) console.log(`      ... and ${rows.length - 24} more`)
}

// THE GROUND'S MATERIAL: the stipple rung, and it is the only one drawn.
//
// It is the plain vertex-lit chain -- vColor times an already-interpolated
// irradiance plus fog, a stock Lambert patched in vertex mode for the night
// lift, the shadow lookup and the aerial ramp -- plus ONE implicit-LOD fetch of
// the stipple tile laid into each triangle face on the per-face frame the
// mesher baked (chunk-mesh-v2 STIPPLE FRAME): world-aligned on the face's
// dominant plane, tile size stepped by the face's distance at build time, and
// a tilt on the normal. The vertex colour says what the ground IS, the stipple
// says what it is made of, and that is the whole surface. No derivatives, no
// guards, no per-pixel classification, no blending between materials, no
// triplanar: a cliff takes the same one fetch on its own face and reads fine.
// It is VASTLY better to look at than every surface shader tried before it and
// costs what a textured static mesh costs. See §7 for the ladder it replaced
// and the measurements that retired it; the `landscape shader` menu row that
// cycled those rungs went with them. terrain-material.js's full chain is still
// compiled by TerrainV2 at boot -- the depth material and TerrainTint hold its
// uniforms -- and by the benches and gates, and is never drawn.
//
// Built on first use rather than at construction, and keyed by whether it
// carries caustics: the wet twin is the one thing that still swaps the
// material. See applySubmersion.
const builtPlainTerrain = new Map()

/**
 * The ground's rung, dry or wet, built once per key and kept. It carries its stipple block unless the battery's `terrainStipple` row is off,
 * which leaves vertex colours alone: no cliff, forest-floor, stipple or cobble fetch.
 *
 * PATCHED IN VERTEX MODE. Unpatched it had no aerial ramp, so distant mountains
 * faded to flat white fogColor -- the opposite of what air does, which is to go
 * blue with depth. It also had no night lift and no terrain shadow, so it was
 * wrong twice more at dusk.
 *
 * 'vertex' AND NOT 'fragment', and it is the cheaper mode in every direction.
 * It carries ONE small varying rather than needing a vWorldPos this material
 * does not have, it moves the sun and sky horizon lookups to the vertex stage,
 * and it still installs AERIAL_GLSL in the fragment shader -- the ramp is a
 * function of vFogDepth, which every fogged material already interpolates, so
 * the thing that was actually missing costs nothing to add. At a 50 cm leaf
 * cell the per-vertex shading is finer near the camera than the shadow map it
 * samples, which is the same argument this mode already wins for the props.
 *
 * THE WET TWIN is the same material with the caustic net compiled in, and it
 * exists as a SECOND PROGRAM rather than as a uniform branch because the net
 * needs a world position per pixel and the vertex path has none: switching it
 * on inside one program would interpolate a vec3 across every hillside in the
 * world to light the lake beds. Two programs put the whole cost -- varying,
 * noise and branch -- inside the one she is only ever drawn with under water.
 * Caustics are not what makes a bed a bed, so a dry build is unchanged from what
 * shipped, byte for byte. See applySubmersion for when the swap happens.
 */
function plainTerrainRung(wet) {
  const stipple = questToggles.terrainStipple
  const key = `${stipple ? 'stipple' : 'bare'}${wet ? '-wet' : ''}`
  let mat = builtPlainTerrain.get(key)
  if (!mat) {
    mat = createPlainTerrainMaterial(terrain.material, { stipple })
    lighting.patch(mat, { mode: 'vertex', cacheKey: `v2-terrain-shadow-${key}`, caustics: wet, hearths: true })
    builtPlainTerrain.set(key, mat)
  }
  return mat
}

// The battery's `terrainFlat` row off: one unlit colour, so the ground keeps its triangles, depth and pixels and loses its whole shader.
const flatTerrain = new THREE.MeshBasicMaterial({ color: 0x6b7558, fog: false })

/** Put the ground's material on the mesh, wet or dry for where her head is. */
function applyTerrainShader() {
  terrain.batch.material = questToggles.terrainFlat ? plainTerrainRung(causticsArmed) : flatTerrain
}

// --- input ------------------------------------------------------------------

// Bound twice over for Dvorak: `,aoe` sit on the physical WASD keys,
// `KeyboardEvent.code` reports position and `.key` reports the character, so
// binding both means the file works on either layout.
const KEY_ACTIONS = {
  ',': 'forward',
  a: 'left',
  o: 'back',
  e: 'right',
  ' ': 'flyUp',
  Shift: 'flyDown',
  t: 'teleport',
  u: 'unstick',
  g: 'grab',
  v: 'stow',
  q: 'flareColor',
  n: 'timeSkip',
  p: 'auroraPattern',
  m: 'grassStyle',
  '[': 'coarser',
  ']': 'finer',
}

const CODE_ACTIONS = {
  KeyW: 'forward',
  KeyA: 'left',
  KeyS: 'back',
  KeyD: 'right',
  ArrowUp: 'forward',
  ArrowDown: 'back',
  ArrowLeft: 'turnLeft',
  ArrowRight: 'turnRight',
  Space: 'flyUp',
  ShiftLeft: 'flyDown',
  ShiftRight: 'flyDown',
  KeyT: 'teleport',
  KeyG: 'grab',
  KeyE: 'drop',
  KeyV: 'stow',
  KeyQ: 'flareColor',
  KeyN: 'timeSkip',
  KeyP: 'auroraPattern',
  KeyM: 'grassStyle',
  KeyC: 'hail',
  BracketLeft: 'coarser',
  BracketRight: 'finer',
}

const actionsFor = (e) => {
  // Physical E drops; the character 'e' (Dvorak's D position) still strafes, so it is looked up by code only there.
  const a = e.code === 'KeyE' ? undefined : KEY_ACTIONS[e.key.length === 1 ? e.key.toLowerCase() : e.key]
  const b = CODE_ACTIONS[e.code]
  if (a && b && a !== b) return [a, b]
  return a ? [a] : b ? [b] : []
}

const held = new Set()
const on = (action) => held.has(action)
const typing = (e) =>
  e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement

let dragging = false
// THE MOUSE IS CAPTURED FOR LOOKING. A left click on the world takes the
// pointer lock, and from then on the mouse turns the view with no button held
// and a click lands at the centre of the view, under the crosshair -- on the
// open menu too, which is aimed at like the world. Escape (the browser's own
// exit, which the page never sees as a key) gives the cursor back. Without the
// lock a drag still looks around, so nothing is lost while the cursor is free.
const mouseCaptured = () => document.pointerLockElement === renderer.domElement
function captureMouse() {
  if (mouseCaptured() || renderer.xr.isPresenting) return
  // Refused by the browser without a fresh user gesture, or while the tab is
  // not focused; both are the browser's call and neither is worth an error.
  const p = renderer.domElement.requestPointerLock()
  if (p && typeof p.catch === 'function') p.catch(() => {})
}
function freeMouse() {
  if (mouseCaptured()) document.exitPointerLock()
}
const crosshair = document.createElement('div')
crosshair.className = 'qa-crosshair'
crosshair.style.cssText = 'position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:rgba(255,255,255,0.75);box-shadow:0 0 2px rgba(0,0,0,0.8);pointer-events:none;z-index:998;display:none'
document.body.appendChild(crosshair)
document.addEventListener('pointerlockchange', () => {
  crosshair.style.display = mouseCaptured() ? 'block' : 'none'
  dragging = false
})
const DOUBLE_TAP_MS = 320
let lastSpaceTap = -Infinity

// Flight is allowed in the headset, against LOCOMOTION's comfort rule (free
// flight with no ground reference is a nausea generator, and §12 puts comfort
// over capability): at 1.45 m/s the far side of an 8 km world is unreachable
// inside a session, and the menu's layer rows are only worth pressing from
// somewhere specific. `want && !renderer.xr.isPresenting` is the line that
// takes it away again. Every path into flight goes through here so the menu's
// `fly` row is never showing the wrong state. A landing with no floor under
// her (Player._landingFloor) is refused with a pop.
function setFlying(want) {
  if (!player.setFlying(want) && ambience) sound.play('uiPop', { bus: 'near', rate: 0.5, gain: 0.4 })
  refreshQuestRow('fly')
}

// The furthest from a castle's middle its walls may be teleported over, metres: past the corner of the widest.
const VAULT_CASTLE_M = 40

/** Whether she is on foot outdoors at a castle, whose waist-high walls she may teleport over. */
function atCastleWalls() {
  return castles !== null && inCastle === null && cave === null && !indoors && player.th === walk && !(wildStriders && wildStriders.riding) && castles.nearestDrawn(player.originPosition(), VAULT_CASTLE_M) !== null
}

function onSpacePress(now) {
  if (now - lastSpaceTap < DOUBLE_TAP_MS) {
    lastSpaceTap = -Infinity
    setFlying(false)
    return
  }
  lastSpaceTap = now
  setFlying(true)
}

// The room's clock lives on the relay, so a skip is a request: everyone in the
// room, this client included, moves when the next snapshot carries the new
// count. With no relay to ask, the skip lands here directly.
function skipTime() {
  if (netplay.sendSkip(CLOCK.skipHours)) {
    console.log(`[clock] +${CLOCK.skipHours}h requested of room "${room}"`)
    return
  }
  clock.skip(CLOCK.skipHours)
  console.log(`[clock] +${CLOCK.skipHours}h -> ${clock.clockText}  sun ${clock.sun.elevDeg.toFixed(1)}deg`)
}

const HIVE_JUMP_M = 10
let hiveJumpLabel = 'go'

/** Under the fade, to dry open ground HIVE_JUMP_M from the nearest hanging hive, facing it; the row says why when it cannot. */
async function jumpToHive() {
  if (doorBusy) return
  const say = (label) => { hiveJumpLabel = label; refreshQuestRow('hiveJump') }
  if (christmas === null || cave !== null || indoors || inCastle) { say('outdoors only'); return }
  const { x, y, z } = player.originPosition()
  let hive = christmas.nearestHive(x, z)
  if (hive === null) { say('none near'); return }
  doorBusy = true
  makeBlackout()
  ready = false
  await fade(1)
  if (wildStriders && wildStriders.riding) wildStriders.letGo()
  ready = true
  // Where a far tree's hive hangs is only a guess until the tree is drawn: met there, it may hang elsewhere on it or not at all, and then the next is tried.
  const passed = new Set()
  let spot = null
  for (let tries = 0; tries < 6 && spot === null && hive !== null; tries++) {
    const { key } = hive
    player.teleportTo(hive.x + 3, hive.z)
    for (let i = 0; i < 50 && !christmas.hiveOf.cache.has(key); i++) await new Promise((r) => setTimeout(r, 100))
    const met = christmas.hiveOf.cache.get(key)
    if (met === undefined) break
    spot = met === null ? null : hiveSpot(met)
    if (spot === null) hive = christmas.nearestHive(x, z, passed.add(key))
    else hive = met
  }
  if (spot === null) player.teleportTo(x, z, y)
  else {
    player.teleportTo(spot.x, spot.z)
    faceAlong(hive.x - spot.x, hive.z - spot.z)
    console.log(`[v2] beehive ${hive.key} at ${hive.x.toFixed(1)}, ${hive.z.toFixed(1)}`)
  }
  say(spot === null ? 'none found' : 'go')
  await fade(0)
  doorBusy = false
}

/** Dry ground HIVE_JUMP_M from `hive`, near its level, off any trunk, rock or roof, the nearest to its open side; null with none. */
function hiveSpot(hive) {
  const trunks = []
  const t = (v) => Math.floor(v / TREE_TILE), reach = HIVE_JUMP_M + 1
  for (let tx = t(hive.x - reach); tx <= t(hive.x + reach); tx++) for (let tz = t(hive.z - reach); tz <= t(hive.z + reach); tz++) trees.pureTrunksInto(tx, tz, trunks)
  const foot = parseTreeKey(hive.key), open = Math.atan2(hive.z - foot.z, hive.x - foot.x)
  for (let i = 0; i < 32; i++) {
    const a = open + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 16)
    const x = hive.x + Math.cos(a) * HIVE_JUMP_M, z = hive.z + Math.sin(a) * HIVE_JUMP_M, y = height.heightAt(x, z)
    if (waterSurfaces.isSubmerged(x, z, y) || Math.abs(y - hive.y) > 5 || Math.abs(walk.heightAt(x, z) - y) > 0.5) continue
    let clear = true
    for (let o = 0; o < trunks.length; o += 3) if (Math.hypot(trunks[o] - x, trunks[o + 1] - z) < trunks[o + 2] + 0.8) clear = false
    if (clear) return { x, z }
  }
  return null
}

// The debug hold on the weather: live, then each preset in turn, then live.
const WEATHER_CYCLE = [null, ...Object.keys(WEATHER.presets)]
const weatherLabel = () => (clock.weather === null ? `live ${(clock.state().cover * 100).toFixed(0)}%` : WEATHER_CYCLE.find((k) => k !== null && WEATHER.presets[k] === clock.weather) ?? `${clock.weather}`)
function cycleWeather() {
  const at = clock.weather === null ? 0 : WEATHER_CYCLE.findIndex((k) => k !== null && WEATHER.presets[k] === clock.weather)
  const next = WEATHER_CYCLE[(at + 1) % WEATHER_CYCLE.length]
  clock.weather = next === null ? null : WEATHER.presets[next]
  console.log(`[weather] ${weatherLabel()}`)
}

function cycleAurora() {
  const i = aurora.cyclePattern()
  console.log(`[aurora] ${aurora.label}${aurora.blurb ? `  --  ${aurora.blurb}` : ''}`, i)
}

function cycleAuroraInterval() {
  console.log(`[aurora] map every ${aurora.cycleInterval()}s`)
}

addEventListener('keydown', (e) => {
  if (!ready || typing(e)) return
  // Asleep, dying or laid in a bed on a desktop, a key only stirs her.
  if (vitalsHold()) {
    if (!e.repeat) vitalsPress = true
    e.preventDefault()
    return
  }

  // Tab opens and closes the menu, the keyboard twin of B / Y. On a desktop
  // there is no controller to press, so without this the menu is unreachable.
  // Not Escape: the browser takes that key to free a captured mouse and the
  // page never sees it, so a menu on Escape could not be opened while looking
  // around.
  if (e.code === 'Tab') {
    e.preventDefault()
    toggleQuestPanel()
    return
  }

  const actions = actionsFor(e)
  if (actions.length === 0) return
  if (actions.includes('flyUp')) e.preventDefault() // space scrolls the page otherwise
  const fresh = actions.filter((a) => !held.has(a))
  for (const a of actions) held.add(a)

  if (fresh.includes('timeSkip')) skipTime()
  if (fresh.includes('grab') && hands && hands.press('desk', handsHead()) === 'pick') playPick()
  if (fresh.includes('drop') && hands) askDrop('desk')
  if (fresh.includes('stow') && hands) hands.stowPress('desk')
  if (fresh.includes('flareColor') && hands && holdsGun('desk')) cycleFlareColor('desk')
  if (fresh.includes('auroraPattern')) cycleAurora()
  if (fresh.includes('hail') && conversations) conversations.hail()
  // M cycles the three grass beds in place, under the player's feet, so they can
  // be judged against the same hillside in the same light. Rebuilding a bed is
  // ~100 ms of one frame; a swap is not something a player does.
  if (fresh.includes('grassStyle')) {
    player.headPosition(headTmp)
    if (grass) {
      const next = GRASS_STYLES[(GRASS_STYLES.indexOf(grassStyle) + 1) % GRASS_STYLES.length]
      buildGrass(next, headTmp.x, headTmp.z)
    }
  }
  if (fresh.includes('flyUp')) {
    if (wildStriders && wildStriders.riding) wildStriders.dismount(player)
    else onSpacePress(e.timeStamp)
  }
  // triDeg is a size budget, so finer means smaller. Stepped multiplicatively
  // because the perceptual distance from 1.0 to 1.2 degrees is nothing like the
  // distance from 0.4 to 0.6.
  if (fresh.includes('coarser')) LOD.triDeg = Math.min(MAX_TRI_DEG, LOD.triDeg * 1.25)
  if (fresh.includes('finer')) LOD.triDeg = Math.max(MIN_TRI_DEG, LOD.triDeg / 1.25)
})

addEventListener('keyup', (e) => {
  if (typing(e)) return
  for (const a of actionsFor(e)) held.delete(a)
})

// The browser stops delivering keyup while the window is unfocused, so a key
// held across an alt-tab would otherwise stick down and she would fly away.
addEventListener('blur', () => held.clear())

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!ready) return
  dragging = e.button === 0
})
// A click on the world captures the mouse; not with the menu up, which wants the cursor.
renderer.domElement.addEventListener('click', (e) => {
  if (!ready || e.button !== 0 || health.dead) return
  if (!(questPanelGroup && questPanelGroup.visible)) captureMouse()
})
addEventListener('pointerup', () => { dragging = false })
addEventListener('pointermove', (e) => {
  if (!ready) return
  // Kept whether or not a button is down: the range readout, teleport aim, menu and chalk read it.
  const ndc = pointerNdc(e, renderer.domElement)
  cursorNdc.x = ndc.x
  cursorNdc.y = ndc.y
  cursorNdc.seen = true
  if (!(dragging || mouseCaptured()) || renderer.xr.isPresenting) return
  // A free cursor drawing chalk moves the line, not the view; a press carving a pumpkin moves the knife.
  if (!mouseCaptured() && chalkPens.desk.live.length > 0) return
  if (dragging && deskCarving()) { moveDeskCarve(e); return }
  camera.rotation.y -= e.movementX * 0.0026
  camera.rotation.x = THREE.MathUtils.clamp(
    camera.rotation.x - e.movementY * 0.0026,
    -Math.PI / 2.2,
    Math.PI / 2.2
  )
})
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
})

// --- day and night ----------------------------------------------------------

const tmpCol = new THREE.Color()
const setSRGB = (col, rgb) => col.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace)

/** How much of a day it is, 0 to 1: the world's one scalar for "is it night" (clock.js daynessOfElev), read by the caustics, the ambience and the animals that settle after dark. */
const daynessOf = (state) => daynessOfElev(state.sun.elevDeg)
// Last frame's, for the layers that are stepped before the clock is read. It moves over minutes; a frame of lag is not a thing that can be seen.
let dayness = 1

// Unchanged from v1, ordering included. The comments there explain each step;
// what matters when reading this file is that the order is a dependency chain
// and not a list: lighting writes the night terms the water reads, sky.update
// writes the reflection the water bends, and hemi is set before water.update
// because it is the ambient the water's silhouettes are matched to.
function applySky(state, head, elapsedReal) {
  sun.position.set(state.lightDir.x, state.lightDir.y, state.lightDir.z)
  setSRGB(sun.color, state.lightColor)
  sun.intensity = state.lightIntensity

  setSRGB(hemi.color, state.hemiSky)
  setSRGB(hemi.groundColor, state.hemiGround)
  hemi.intensity = state.hemiIntensity

  lighting.update(state)

  setSRGB(scene.fog.color, state.fog)
  // hazeDensity, NOT fogDensity, and that is what makes v2's distance read as
  // aerial perspective rather than as a wash. The FogExp2 density is the
  // EXTINCTION coefficient of lighting.js's two-term aerial model -- how fast a
  // surface stops being its own colour -- and `scene.fog.color` is only the far
  // end of the ramp it lands on; the near end rides in a uniform of its own.
  // See the note on the pair in clock.js for why the two densities cannot be
  // one number, and note that this is the scene's OWN fog object, so v1 keeps
  // fogDensity and is not touched. It also reaches the lake for free: water.js
  // reads the same fogDensity, so v2's water and v2's land recede at one rate.
  scene.fog.density = state.hazeDensity
  setSRGB(tmpCol, state.fog)
  scene.background.copy(tmpCol)

  sky.update(head, state)
  stars.update(head, state, clock.elapsed, elapsedReal)
  if (questToggles.aurora) aurora.update(head, state, elapsedReal)
  if (questToggles.water) water.update(elapsedReal, hemi)
  mirrorWater.light(sun, hemi, scene.fog)
  // Returns at once until the eye has moved LOD_STEP or the terrain's render set changed; the rivers' distance ladder and the terrain rung under each are read per ten metres walked or per re-split, not per frame.
  if (waterSurfaces !== null) waterSurfaces.updateLod(head.x, head.z, terrain)

  // LAST, and that is the whole of its plumbing. Everything above writes the
  // world as seen through air, straight from the palette; this overwrites the
  // half-dozen values that are not true underwater. Being the later writer
  // rather than a branch inside each of them is what keeps it to one function:
  // there is no mode for anything above to know about, no flag to leave set,
  // and surfacing is simply the frame where it stops overwriting.
  applySubmersion(head, elapsedReal, state)
  // The same later writer for the inside of a boulder, and the murk wins under its lake.
  if (currentRoom.village && !submerged) sinkCave()
  if (cave !== null) darkCave()
  else if (roomLight.view !== null) roomLight.wear(sun, hemi, scene.fog, lighting.uniforms)
  else if (!submerged && effects.clearSight > 0) {
    clearNight(state, effects.clearSight)
    mirrorWater.light(sun, hemi, scene.fog)
  }
}

// --- underwater (§11) --------------------------------------------------------
//
// The extinction coefficient for UNDERWATER.visibility, computed once here
// rather than per frame -- it is a constant of a constant.
const MURK_DENSITY = murkDensity(UNDERWATER.visibility)

/**
 * True while her head is under a water surface. Read by the panel; the rest of
 * the effect is uniforms.
 */
let submerged = false
// The two numbers the submersion rule compares, held for the panel. Not state
// anything reads back -- a readout, and the only one there is for a decision
// taken every frame inside a headset where a console is no use.
let eyeY = 0
let waterY = null

// Whether the ground is currently being drawn with the caustic-carrying build of
// the plain rung (plainTerrainRung). ARMED IS NOT SUBMERGED and is deliberately
// the wider question: a program is compiled the first time it is drawn with, so
// arming on submersion exactly would put that compile on the frame her head goes
// under, which is a stall in the middle of the one moment this effect exists for.
// Armed at the waterline instead, she pays it while wading, where a hitch is a
// hitch in walking rather than in the dive -- and the net itself is still off,
// because the gain uniform below is what decides that.
let causticsArmed = false
// How far ABOVE the local water surface her head can be and still have the wet
// build on the mesh. One stride of headroom: enough that stepping into a lake
// arms it well before her head goes under, and not so much that swimming over a
// lake in fly mode does.
const CAUSTIC_ARM_M = 3

// THE CURRENT. `swayApplied` is the offset currently sitting in her rig
// position, and it is the whole of the bookkeeping: every frame the DIFFERENCE
// between where the current wants her and where it last put her is added, so
// her displacement from her own path is always exactly currentDrift's answer
// and never an integral of it. Adding the drift itself each frame would walk
// her out of the world in about a minute.
const swayApplied = new THREE.Vector3()
const swayWant = new THREE.Vector3()
let swayStrength = 0

/**
 * Everything that changes when her head goes under, and it is deliberately all
 * in one place and all on the JS side.
 *
 * WHY THIS IS NOT A POST-PROCESS. The obvious way to tint and darken a whole
 * scene is a full-screen pass, and this project has no composer -- deliberately
 * (§5). It would also not survive the headset: three's post-processing renders
 * to its own framebuffer rather than the XR layer, so the effect would exist on
 * the desktop canvas and be missing in VR, which is the one place this world is
 * actually looked at (§17). What is used instead is the aerial-perspective
 * chunk lighting.js already patches into every material in the scene -- the
 * same tint, applied per surface at no cost at all, and identical in both eyes
 * because it is not a screen-space effect in the first place.
 */
/**
 * The water surface drawn over (x, z) this frame, or null on dry land: what the
 * eye is under, what she floats on (WalkSurface.setWater) and what the teleport
 * stops at, so the three cannot disagree about where the waterline is.
 */
function waterLevelAt(x, z) {
  if (cave !== null) return cave.walk.trueWaterAt(x, z, cave.walk.hintY)
  if (waterSurfaces === null) return null
  // `drawn`, because the question here is not the scatter's. The scatter asks
  // where the ground is wet and wants the authored footprint; the eye asks
  // whether it is under the POLYGON, and a river's polygon is widened past its
  // footprint to bury its edge under the bank.
  let level = waterSurfaces.levelAt(x, z, true)
  // A lake is DRAWN water.lap over its level this frame (the vertex stage's
  // lap) and a river is not; the eye is under what is drawn, so a lake wins
  // here where its risen plane stands over the river's.
  const lake = waterSurfaces.lakeLevelAt(x, z)
  if (lake !== null && (level === null || lake + water.lap > level)) level = lake + water.lap
  return level
}

function applySubmersion(head, elapsedReal, state) {
  const level = waterLevelAt(head.x, head.z)
  // Aboard, her eye is over the lid whatever the level says, and the bilge is dry.
  submerged = level !== null && head.y < level && !(boats && boats.aboard)
  // Kept for the panel, which is the only way to see the two numbers this rule
  // compares from inside a headset. This y is exactly where the surface is
  // drawn this frame, so eye and level meeting anywhere other than at the
  // visible waterline is a disagreement worth reading off rather than
  // guessing at.
  eyeY = head.y
  waterY = level

  water.setSubmerged(submerged)
  mirrorWater.setSubmerged(submerged)

  // THE RUNG SWAP, which is what gives the ground a net at all: the stipple
  // rung is patched in vertex mode and only its wet build emits CAUSTIC_APPLY.
  // Done on the TRANSITION and not every frame.
  //
  // No null guard on `terrain`: waterSurfaces is built after it, so a non-null
  // `level` means the ground is on screen.
  const arm = cave === null && level !== null && head.y < level + CAUSTIC_ARM_M
  if (arm !== causticsArmed) {
    causticsArmed = arm
    applyTerrainShader()
  }

  // THE CAUSTICS, and they are set on both paths rather than only the wet one.
  // A gain of zero is the off switch, so writing it every frame is what makes
  // this the same kind of later-writer setAir is -- there is no state to leave
  // behind and surfacing cannot strand a net on a dry hillside. `level` and not
  // `head.y`: the shader is asking how much water stands over the GROUND it is
  // shading, which does not change when she swims up.
  const causticGain = UNDERWATER.caustic * (UNDERWATER.causticNight + (1 - UNDERWATER.causticNight) * daynessOf(state))
  lighting.setCaustic(
    submerged && cave === null ? causticGain : 0,
    UNDERWATER.causticScale,
    level === null ? 0 : level,
    UNDERWATER.causticFade,
    // Wrapped at the props' 1024 s for the props' reason: a seconds-since-load
    // float run through a noise hash loses its low bits inside an hour, and the
    // net stops moving without ever stopping.
    elapsedReal % 1024
  )

  if (!submerged) {
    // Nothing to restore but the dome, and only the dome because it is the one
    // of the three that does not decide its own visibility every frame.
    sky.mesh.visible = true
    return
  }

  sinkAir()
}

// --- the ambient sound -------------------------------------------------------
// The world's half lives in audio/; this is only what main.js knows and hands
// over each frame: where her ears are and which way they face, the hour, and
// whether she is under. Runs after applySky so `submerged` is this frame's.
// Indoors, her ears and every sound of the room are carried out to where the
// house stands in the village (houseOut), so the world is heard from the glade
// round the house, not from the room's own spot past the village's edge.
const earFwd = new THREE.Vector3()
const earUp = new THREE.Vector3()
const earQuat = new THREE.Quaternion()
const earHead = new THREE.Vector3()

// Through the walls now and then, beyond what the glade itself sends: a leafkin passing by day (`glade`: never round a town's house, which leafkin shun), an owl by night, `range` metres out.
const OUTSIDE = [
  { clips: ['leafkinChatter1', 'leafkinChatter2', 'leafkinChatter3', 'leafkinChatter4'], glade: true, when: (day) => day > 0.25, every: [20, 60], range: [5, 12], gain: 0.6, walled: true },
  { clips: ['owl'], glade: false, bird: true, when: (day) => day < 0.3, every: [25, 70], range: [10, 25], gain: 0.5 },
]
const outsideLeft = OUTSIDE.map(() => 10)
const caveRiverAt = { x: 0, y: 0, z: 0 }, cavePoolAt = { x: 0, y: 0, z: 0 }

function updateAmbience(dt, state) {
  if (!ambience) return
  camera.getWorldDirection(earFwd)
  camera.getWorldQuaternion(earQuat)
  earUp.set(0, 1, 0).applyQuaternion(earQuat)
  const ears = indoors ? houseOut(headTmp, earHead) : headTmp
  if (indoors) { houseOut(earFwd, earFwd, true); houseOut(earUp, earUp, true) }
  sound.setListener(ears.x, ears.y, ears.z, earFwd.x, earFwd.y, earFwd.z, earUp.x, earUp.y, earUp.z)
  if (indoors) {
    OUTSIDE.forEach((O, i) => {
      if ((O.glade && indoors.town) || (O.bird && effects.maddened) || !O.when(daynessOf(state)) || (outsideLeft[i] -= dt) > 0) return
      outsideLeft[i] = THREE.MathUtils.randFloat(...O.every)
      const q = Math.random() * Math.PI * 2, d = THREE.MathUtils.randFloat(...O.range)
      sound.play(O.clips[Math.floor(Math.random() * O.clips.length)], { rate: THREE.MathUtils.randFloat(RATE[0], RATE[1]), gain: O.gain, walled: O.walled === true, at: { x: ears.x + Math.cos(q) * d, y: ears.y, z: ears.z + Math.sin(q) * d } })
    })
  }
  ambience.update(dt, {
    head: ears,
    // The room's clock, last frame's reading, as every creature layer takes it: the dragons' roars are scored against it (sim/score.js), so two headsets in the room hear the one roar.
    now: clock.seconds,
    dayness: daynessOf(state),
    submerged,
    // In her own metres, so a walk at half size is still a walk to the footstep rule.
    speed: player.speed / player.scale,
    afoot: !player.flying && !player.travel && !player.swimming,
    swimming: player.swimming,
    // Player.update is skipped while she rides or lies down, and leaves its last slide standing.
    sliding: vitalsHold() ? 0 : Math.min(1, (wildStriders && wildStriders.riding ? wildStriders.sliding : player.sliding) / LOCOMOTION.slideSpeed),
    sailing: boats !== null && boats.ride !== null ? Math.abs(boats.ride.v) / BOAT_V_MAX : 0,
    cover: state.cover,
    precip: state.precip,
    indoors: !!indoors || cave !== null,
    hushed: effects.maddened,
    cave: cave === null ? null : { river: cave.walk.nearestWater(ears.x, ears.y, ears.z, SOUND_RULES.caveRiver.reach, caveRiverAt, 'river'), pool: cave.walk.nearestWater(ears.x, ears.y, ears.z, SOUND_RULES.cavePool.reach, cavePoolAt, 'still') },
  })
  // The room owner's music, which hers follows in its pool; none when she is the owner or it has not been seen.
  const owner = netplay.owner !== null && netplay.owner !== netplay.id ? netplay.peers.get(netplay.owner) : undefined
  music.update(dt, {
    pool: NO_SONGS ? null : poolFor({
      underwater: submerged,
      cave: cave !== null,
      // A castle's interior stands CASTLE_RISE over the ground: she is on its floor, not aloft.
      aloft: castles !== null && castles.inside !== null ? 0 : ears.y - Math.max(height.heightAt(ears.x, ears.z), waterSurfaces.levelAt(ears.x, ears.z) ?? -Infinity),
      castle: castles !== null && (castles.inside !== null || castles.sites.some((s) => Math.hypot(ears.x - s.x, ears.z - s.z) <= s.reach)),
      glade: currentRoom.village,
      town: townPlan !== null && townPlan.towns.some((t) => Math.hypot(ears.x - t.x, ears.z - t.z) <= t.radius),
      aboveSnow: height.heightAt(ears.x, ears.z) > height.snowLineAt(ears.x, ears.z),
      day: daynessOf(state) >= 0.5,
    }),
    indoors: indoors !== null,
    seconds: clock.seconds,
    lead: owner === undefined ? null : musicFromWire(owner.music),
  })
  netplay.music = music.wire()
}

// Browsers keep an AudioContext suspended until a user gesture on the page;
// every gesture the world already listens for is one, and the resume is
// idempotent. The ENTER VR click is one; a session's select is a user
// activation too, so the session's own events unlock as well.
function unlockSound() {
  if (!sound) return
  sound.unlock()
}
for (const ev of ['pointerdown', 'keydown', 'touchend', 'click']) addEventListener(ev, unlockSound, { passive: true })
renderer.xr.addEventListener('sessionstart', () => {
  unlockSound()
  const session = renderer.xr.getSession()
  for (const ev of ['selectstart', 'select', 'squeezestart', 'squeeze']) session.addEventListener(ev, unlockSound)
})

/**
 * The half-dozen values that are not true underwater, written over the top of
 * the ones applySky has already set from the palette.
 *
 * SEPARATE FROM applySubmersion because it is called twice on a frame where the
 * world capture runs -- once at the end of the frame's submersion pass, and
 * again by the probe's air hook to sink the atmosphere back after the capture
 * has borrowed the air. Two callers, one implementation; a second copy of these
 * six lines would be a second place for a knob to be forgotten.
 *
 * NOT IDEMPOTENT, and it cannot be: the light lines are multiplicative, because
 * what they are dimming is the palette's own answer for this hour rather than
 * any fixed number. Calling it twice in a row dims twice. Every caller must put
 * liftAir() between two calls, which is exactly what the hook does.
 */
function sinkAir() {
  // THE FOG, and it reaches everything. scene.fog.density is the extinction
  // coefficient of lighting.js's aerial model, so one number here is what puts
  // the 20 m ceiling on terrain, trees, rocks, grass, litter, mushrooms and
  // buildings at once. The water's own fog term reads the same fogDensity, so
  // a lake surface across the way recedes at exactly the rate the land does --
  // which is the arrangement §11 already went to some trouble to arrive at in
  // air, kept rather than special-cased.
  scene.fog.density = MURK_DENSITY
  lighting.setAir(murkAir)

  // What the frame is cleared to, for the pixels no geometry covers. Without
  // it those come out the palette's horizon colour and read as bright gaps
  // torn in the murk, which is worse than any amount of wrong blue.
  scene.background.copy(murkLinear)

  // THE LIGHTS. The fog above handles anything more than a couple of metres
  // out; this is what stops her own hands, the lake bed under her and the
  // boulder she is standing beside being lit as though the water were not
  // there. Colours are lerped as well as intensities scaled, because water
  // takes red out of what passes through it -- turning white light down gives
  // grey water rather than blue-gray.
  sun.intensity *= UNDERWATER.light
  hemi.intensity *= UNDERWATER.ambient
  sun.color.lerp(murkLinear, UNDERWATER.tint)
  hemi.color.lerp(murkLinear, UNDERWATER.tint)
  hemi.groundColor.lerp(murkLinear, UNDERWATER.tint)

  // THE SKY, THE STARS AND THE AURORA, none of which are seen directly from
  // down here. The dome carries fog: false -- correctly, since it IS the
  // distance -- so it is the one thing in the scene the murk cannot reach, and
  // left drawing it would ring every lake with bright sky exactly where the
  // surface mesh runs out. The water shader is unaffected: it gets the sky from
  // uniforms and the aurora from the probe's cubemap, neither of which cares
  // whether the meshes are drawn.
  //
  // Asymmetric on purpose. The dome is restored above because nothing else
  // sets it; these two are not, because their own update() decides their
  // visibility from the hour every frame and forcing them true here would
  // hang stars in a midday sky.
  sky.mesh.visible = false
  stars.points.visible = false
  aurora.mesh.visible = false
}

/**
 * Inside a boulder (DESIGN.md §30): the overworld's hour, air and lights,
 * unchanged, and no sky, stars or aurora, since the shell closes over all of
 * them. A later writer like sinkAir, and it holds for the frame the same way.
 */
function sinkCave() {
  sky.mesh.visible = false
  stars.points.visible = false
  aurora.mesh.visible = false
}

/**
 * Air again, for the length of one world-probe face. The inverse of sinkAir --
 * and it is a real inverse rather than an undo, because every line here is the
 * same ABSOLUTE write applySky makes at the top of the frame, restated from the
 * same `state`. Nothing is subtracted, so nothing can drift.
 *
 * The dome, the stars and the aurora are not restored: the probe hides all
 * three for its own reasons before it calls this, and it puts them back itself.
 */
function liftAir(state) {
  sun.intensity = state.lightIntensity
  setSRGB(sun.color, state.lightColor)
  hemi.intensity = state.hemiIntensity
  setSRGB(hemi.color, state.hemiSky)
  setSRGB(hemi.groundColor, state.hemiGround)
  scene.fog.density = state.hazeDensity
  // Rewrites uAirNear and uAirFar from the palette, which is what undoes
  // setAir(murkAir) -- setAir is a later writer over exactly those two, with no
  // state of its own, so re-running the earlier writer IS the restore.
  lighting.update(state)
}

// The pair handed to the world probe around every face it captures. Two jobs,
// undone in reverse order: while she is under, the murk is lifted so the capture
// is taken in air; always, the aerial ramp's ends go to linear for the linear
// target (see WorldLighting.airToLinear), AFTER the lift, which rewrites them
// from the palette. Held at module scope with the frame's clock state in a slot
// rather than built per frame, so it allocates nothing.
const airHook = {
  state: null,
  enter: () => {
    if (submerged) liftAir(airHook.state)
    lighting.airToLinear()
  },
  leave: () => {
    lighting.airToOutput()
    if (submerged) sinkAir()
  },
}

// --- frame loop -------------------------------------------------------------

let last = performance.now()
const spikes = new Spikes()
window.v2spikes = spikes // console: `v2spikes.recent`
/** What each layer drew this frame, for the trace windows: instances (`n`, after the rim's hiding pass, so what the GPU was handed), triangles, and main-thread ms where the layer times its own update. A layer switched off is left out, as is everything indoors: rocks keep stepping while hidden and the other scatters freeze, so their numbers would describe nothing drawn. */
function traceLayers() {
  const out = {}
  if (!ready || indoors || cave !== null) return out
  const scatter = (key, on, s) => { if (on) out[key] = { n: s.placed - s.rimHidden, tris: s.tris } }
  const rungs = (key, layer) => {
    if (!animalOn(key) || layer === null || !layer.loaded) return
    const { cards, meshes } = layer.stats
    out[key] = { n: cards + meshes.n, tris: meshes.tris, cards }
  }
  if (questToggles.terrain && terrain !== null) out.terrain = { n: terrain.stats.rendered, tris: terrain.stats.drawnTris, resident: terrain.stats.slots, queued: terrain.stats.queued }
  if (trees !== null) scatter('trees', questToggles.trees, trees.stats)
  if (trees !== null && questToggles.trees) Object.assign(out.trees, { ms: r2(trees.stats.updateMs), nearTiles: trees.stats.nearTiles })
  if (rocks !== null) scatter('rocks', questToggles.boulders, rocks.stats)
  if (rocks !== null && questToggles.boulders) Object.assign(out.rocks, { ms: r2(rocks.stats.updateMs), walked: rocks.stats.walked, lod: rocks.stats.lod.map((l) => l.n) })
  if (grass !== null) scatter('grass', questToggles.grass, grass.stats)
  if (ferns !== null) scatter('ferns', questToggles.ferns, ferns.stats)
  rungs('wildlife', wildlife)
  rungs('dragons', dragons)
  return out
}
/** What is open in front of her, or null: each costs draws and hides others, so every trace window names it. */
function openNow() {
  if (health.dead) return 'death'
  if (questPanelGroup !== null && questPanelGroup.visible) return `panel ${questView}`
  if (conversations !== null && conversations.open) return `talk ${conversations.chat.p.mind.name}`
  if (runePanel !== null && runePanel.open) return 'runes'
  if (chestPanel !== null && chestPanel.open) return 'chest'
  if (dropDials.showing) return 'drop dial'
  return vitalsHold() ? 'bed' : null
}

/** The castle room her feet are in, by role and section, 'dungeon', or null between rooms and on the walls. */
function castleRoom() {
  const { site, stone } = inCastle, feet = player.originPosition()
  const [x, z] = castleToLocal(site, feet.x, feet.z), k = Math.floor((feet.y - stone.oy + 0.5) / (CASTLE.storey * CASTLE.tall))
  if (k < 0) return 'dungeon'
  const c = castles.planOf(site).rooms.chambers.find(({ k: at, rect }) => at === k && x >= rect[0] && x <= rect[2] && z >= rect[1] && z <= rect[3])
  return c === undefined ? null : `${roleName(c.role)}, ${sectionName(site.yaw, c.node)}`
}

/** Where she is, for sceneNow. Inside, `at` is in the interior's own place and `door` is the way out in the world. */
function sceneWhere() {
  const p = player.rig.position, whole = ({ x, y, z }) => ({ x: Math.round(x), y: Math.round(y), z: Math.round(z) })
  const inside = cave !== null ? { cave: cave.sys.id, door: whole(cave.back) }
    : indoors !== null ? { house: indoors.town ? `${townsfolk.towns[indoors.town.t].name} ${indoors.town.i}` : `hut ${indoors.e.k}`, door: whole(indoors.back) }
    : inCastle !== null ? { castle: inCastle.site.id, room: castleRoom(), door: whole(inCastle.back) }
    : { world: currentRoom.id }
  return { at: whole(p), ...inside, flying: player.flying, swimming: player.swimming, boating: boats !== null && boats.aboard, riding: wildStriders !== null && wildStriders.riding }
}

const sceneGaze = new THREE.Vector3()
/** The moment as a sceneContext (scene-context.js), for a trace or a voice note; `{ error }` where it cannot be read, so neither is lost to it. Marches a ray and walks every body: once a capture, never every frame. */
function sceneNow() {
  try {
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), gaze = camera.getWorldDirection(sceneGaze)
    const outside = cave === null && indoors === null && inCastle === null
    const ground = outside ? raymarchGround(height, eye, gaze) : null
    const prop = outside && boundPicks !== null ? pickProp(boundPicks, eye, gaze, Math.min(SCENE.gazeM, ground === null ? Infinity : eye.distanceTo(ground))) : null
    const creatures = []
    const add = (name, bodies) => { for (const b of bodies) creatures.push({ name: name ?? b.sp.key, x: b.x, y: b.y, z: b.z }) }
    const drawn = (layer) => { const into = []; if (layer !== null) layer.bodies(into); return into }
    add('skeleton', drawn(skeletons))
    add('bone drake', drawn(boneDrakes))
    if (outside) {
      add(null, drawn(wildlife))
      for (const [name, layer] of [['strider', wildStriders], ['dragon', dragons], ['snowman', snowmen], ['green giant', giants], ['spider', spiders], ['crab', crabs], ['grasshopper', grasshoppers], ['leafkin', leafkin]]) add(name, drawn(layer))
    }
    if (cave !== null) {
      for (const [name, layer] of [['dreaper', dreapers], ['lithian', lithians], ['chimeskink', chimeskinks], ['rumpus', rumpuses]]) add(name, layer.alive())
      add('cave spider', caveBuild.room.spiders.list().filter((s) => s.state !== 'dead'))
    }
    const people = conversations === null ? [] : conversations.people()
    for (const peer of netplay.peers.values()) if (peer.alpha > 0) people.push({ name: `player ${peer.id}`, x: peer.pose[0], y: peer.pose[1], z: peer.pose[2] })
    const feet = player.originPosition(), named = (name, sites) => sites.map((s) => ({ name, x: s.x, z: s.z }))
    const places = !outside ? [] : [
      ...(townPlan ? townPlan.towns : []).map((t) => ({ name: t.name, x: t.x, z: t.z })),
      ...named('dragon roost', roosts ? roosts.sites() : []), ...named('leafkin door', entrances ? entrances.sites() : []),
      ...named('cave mouth', capMouths()), ...named('labyrinth gate', capGates(feet)),
      ...(castles ? castles.sites : []).map((s) => ({ name: s.id, x: s.x, z: s.z })),
    ]
    return sceneContext({
      eye, gaze, open: openNow(), where: sceneWhere(), ground, prop: prop === null ? null : { name: `${prop.label} ${prop.name}`, t: prop.dist }, creatures, people, places,
      held: Object.fromEntries(HAND_KEYS.map((key) => [key, hands === null ? null : hands.holding(key)?.kind ?? null])),
      pack: backpack, body: { hp: health.hp, scale: r2(herScale()) },
    })
  } catch (err) {
    console.error('[scene]', err)
    return { error: `${err.name}: ${err.message}` }
  }
}

const traceHost = {
  spikes,
  gpuTake: () => gpuTimer.take(),
  position: () => player.rig.position,
  flying: () => player.flying,
  open: openNow,
  scene: sceneNow,
  layers: traceLayers,
  camera,
}
const recordTrace = new RecordTrace({
  ...traceHost,
  get census() { return perfTrace.host.census },
  context: () => perfTrace.host.context(),
  hidePanel: () => perfTrace.host.hidePanel(),
  play: (clip, rate, gain) => perfTrace.host.play(clip, rate, gain),
  pulse: (intensity, ms) => perfTrace.host.pulse(intensity, ms),
  refresh: () => refreshQuestRow('perfRecord'),
})
window.v2record = recordTrace // console: `v2record.toggle()` starts and stops it on the desktop
const noteLook = new THREE.Vector3()
const voiceNote = new VoiceNote({
  context: () => {
    const p = player.rig.position, l = camera.getWorldDirection(noteLook)
    return {
      at: { x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z) }, look: { x: r2(l.x), y: r2(l.y), z: r2(l.z) },
      scene: sceneNow(), clock: clock.clockText, weather: weatherLabel(), peers: netplay.peers.size, search: location.search,
    }
  },
  refresh: () => refreshQuestRow('voiceNote'),
  cue: (starting) => { perfTrace.host.play('uiPop', starting ? 1.3 : 0.8, 0.4); perfTrace.host.pulse(0.5, 60) },
})
window.v2note = voiceNote // console: `v2note.toggle()` starts and stops a note on the desktop
const ambientTrunks = new Float32Array(TRUNK_STRIDE * 256)
const ambientTrace = new AmbientTrace({
  ...traceHost,
  active: () => ready && fatalError === null && renderer.xr.isPresenting && !questPanelGroup.visible && !perfTrace.running && !recordTrace.recording,
  context: () => perfTrace.host.context(),
  pulse: questPulse,
  audio: () => sound === null ? null : sound.ctx,
  sound: () => sound === null ? null : {
    music: music === null ? null : music.snapshot(),
    decoded: { slices: decoded.slices, ms: Math.round(decoded.ms) },
    oneShots: sound.oneShots,
    loops: sound.loops.size,
    sampleRate: sound.ctx.sampleRate,
    baseMs: Math.round(sound.ctx.baseLatency * 1000),
    outMs: sound.ctx.outputLatency === undefined ? null : Math.round(sound.ctx.outputLatency * 1000),
  },
  mem: () => ({
    heapMb: performance.memory === undefined ? null : Math.round(performance.memory.usedJSHeapSize / 1048576),
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    programs: renderer.info.programs.length,
  }),
  env: () => {
    const p = player.rig.position
    const out = !indoors && cave === null && inCastle === null
    return {
      room: cave !== null ? 'cave' : inCastle !== null ? 'castle' : indoors ? (indoors.town ? 'house' : 'hut') : currentRoom.village ? 'glade' : 'overworld',
      town: out && towns !== null && towns.nearBuildingAt(p.x, p.z, 30),
      trunks: out && trees !== null ? trees.trunksInto(p.x - 20, p.z - 20, p.x + 20, p.z + 20, ambientTrunks) : 0,
      agl: out ? p.y - height.heightAt(p.x, p.z) : 0,
      dayness,
      precip: precip.mesh.visible ? precip.intensity : 0,
      snow: precip.snow,
    }
  },
})
window.v2ambient = ambientTrace // console: `v2ambient.status()`
uploadCrashTrace = (err) => ambientTrace.crash(err)
let frames = 0
let acc = 0
let avgMs = 0

// A FIVE-SECOND WINDOW on the frame, in ten half-second buckets, because the
// question actually being asked of the FPS number in a headset is "is this
// stable", and that is a question about the window rather than the frame. Three
// numbers answer it and one does not: the 30-frame reading swings with whatever
// the head is pointed at, the five-second mean says where it sits, and the
// WORST frame in those five seconds says whether the mean is honest -- a 70 fps
// average with one 40 ms frame in fifty is a stutter you can feel and a mean
// that will not show you.
//
// Buckets rather than a ring of frame times so the cost is ten adds a frame at
// any refresh rate, and so a bucket that ages out takes its whole contribution
// with it instead of decaying forever the way an EMA would.
const FPS_BUCKET_MS = 500
const FPS_BUCKETS = 10
const fpsSum = new Float64Array(FPS_BUCKETS)
const fpsCount = new Int32Array(FPS_BUCKETS)
const fpsWorst = new Float64Array(FPS_BUCKETS)
let fpsBucket = 0
let fpsBucketAt = last
let avgMs5 = 0
let worstMs5 = 0
let lastPanelAt = 0
// The main render's counts, copied out in frameBody the moment it finishes.
// renderer.info resets at the START of every renderer.render(), and the skymap
// (at night) and both probes each render before the frame's real pass -- so
// read live from tick(), info holds whichever pass ran last: the aurora's one
// quad, 2 tris and 1 call. The menu's stats read this copy instead.
const mainRender = { triangles: 0, calls: 0 }
// Main-thread ms a frame, meaned over CPU_FRAMES: `jsMs` is tick() (every layer's step), `renderMs` from tick()'s end to the main pass's end (renderer.render's CPU side). A frame MS well over their sum is waiting on the GPU. A GPU backlog can also stall inside renderer.render, so a large `renderMs` beside a small `jsMs` does not by itself say CPU.
const CPU_FRAMES = 30
// GPU ms per frame where the browser exposes a timer query; the traces record it beside the CPU laps (gpu-timer.js).
const gpuTimer = new GpuTimer(renderer)
const uploads = new UploadCounter(renderer.getContext())
const cpuTime = { tickAt: 0, tickEnd: 0, js: 0, render: 0, n: 0, jsMs: 0, renderMs: 0 }
function bankCpuTime() {
  cpuTime.js += cpuTime.tickEnd - cpuTime.tickAt
  cpuTime.render += performance.now() - cpuTime.tickEnd
  if (++cpuTime.n < CPU_FRAMES) return
  cpuTime.jsMs = cpuTime.js / cpuTime.n
  cpuTime.renderMs = cpuTime.render / cpuTime.n
  cpuTime.js = cpuTime.render = cpuTime.n = 0
}
// `ride` is the raw stick while she rides a strider: push forward +, steer right +.
const moveInput = { move: 0, strafe: 0, lift: 0, turn: 0, unstick: false, instant: false, flyDirection: null, ride: { push: 0, steer: 0 } }
const headTmp = new THREE.Vector3()
// The things in her hands this frame, as the creature layers read them (hands.js lures).
const lures = []
// What she holds out to a green giant, taken from her hand.
const feedGiant = (lure) => hands.eatLure(lure, 'giant')
// The townsfolk's meals of this frame, for the talk (Townsfolk.drainAte).
const ateTmp = []
// The thanks they owe for what they were handed (Handovers.drain).
const handedTmp = []
// Hers and the hobs, for the frogs; and the frogs chasing a hob, for the villagers and the hobs (render/frogs.js chasers).
const frogLures = []
const frogChases = []
// What this client's dragons may chase this frame (dragons.js update): her feet unless she is indoors, `open` with no trunk within OPEN_M, `dead` a body to feed on; and her own wild striders.
const OPEN_M = 5
const trunksNear = new Float32Array(4 * 64)
const quarry = { her: null, striders: [] }
const herQuarry = { x: 0, y: 0, z: 0, open: false, dead: false }
function dragonQuarry() {
  quarry.her = null
  quarry.striders.length = 0
  if (wildStriders) wildStriders.prey(quarry.striders)
  if (indoors || cave) return quarry
  const feet = player.originPosition()
  herQuarry.x = feet.x; herQuarry.y = feet.y; herQuarry.z = feet.z
  herQuarry.dead = health.dead
  herQuarry.open = true
  const n = trees.anchorsInto(feet.x - OPEN_M, feet.z - OPEN_M, feet.x + OPEN_M, feet.z + OPEN_M, trunksNear)
  for (let i = 0; i < n; i++) if (Math.hypot(trunksNear[4 * i] - feet.x, trunksNear[4 * i + 2] - feet.z) <= OPEN_M) herQuarry.open = false
  quarry.her = herQuarry
  return quarry
}
// The peers' heads this frame, `{ x, y, z, foot, by }` with `by` the peer's client id, as the snowmen read them (render/snowmen.js) and the spiders flee them (render/spiders.js): a pool, so a frame allocates nothing. `foot` is where that peer says its feet are, and is NaN for a peer that sends no foot -- one whose body is known by its head alone.
const peerHeads = []
const peerHeadPool = []
function peerHeadsNow() {
  peerHeads.length = 0
  for (const peer of netplay.peers.values()) {
    if (!(peer.alpha > 0)) continue
    const h = peerHeadPool[peerHeads.length] ?? (peerHeadPool[peerHeads.length] = { x: 0, y: 0, z: 0, foot: NaN, by: null, sword: false })
    h.x = peer.pose[0]; h.y = peer.pose[1]; h.z = peer.pose[2]; h.by = peer.id
    h.foot = Number.isFinite(peer.foot) ? peer.foot : NaN
    const held = hands.peerHeld.get(peer.id)
    h.sword = held !== undefined && held.some((entry) => entry !== null && entry.slot.kind === 'sword')
    peerHeads.push(h)
  }
  return peerHeads
}

// The empty hands that may pet a creature this frame (petting.js), `{ id, x, y, z, hers }`: hers in the headset, and the peers' sent grips (hands-net.js GRIP_AT). A pool, as above.
const petters = []
const petterPool = []
const PEER_GRIP_AT = [7, 14]
function pettersNow() {
  petters.length = 0
  const add = (id, x, y, z, hers) => {
    const p = petterPool[petters.length] ?? (petterPool[petters.length] = { id: '', x: 0, y: 0, z: 0, hers: false })
    p.id = id; p.x = x; p.y = y; p.z = z; p.hers = hers
    petters.push(p)
  }
  if (renderer.xr.isPresenting && laid === null) {
    for (const key of ['left', 'right']) if (hands.holding(key) === null) { hands.pointOf(key, petAt); add(key, petAt.x, petAt.y, petAt.z, true) }
  }
  for (const peer of netplay.peers.values()) {
    if (!(peer.alpha > 0)) continue
    const pose = peerAvatars.poseOf(peer.id), held = hands.peerHeld.get(peer.id)
    if (pose === null) continue
    for (let h = 0; h < 2; h++) {
      if (!peer.hands[h] || (held !== undefined && held[h] !== null && held[h].item)) continue
      const at = PEER_GRIP_AT[h]
      add(`${peer.id}:${h}`, pose[at], pose[at + 1], pose[at + 2], false)
    }
  }
  return petters
}
const petAt = new THREE.Vector3()

// Everyone upright who may push her aside (body-push.js): townsfolk afoot and at home, a castle's household, and the other players.
const castleHere = []
const standingPeople = peopleLayer((add) => {
  const g = TOWNSFOLK.girth
  if (townsfolk) {
    for (const c of townsfolk.shown) if (c.pose.hop === 0 && !c.brawl?.flat) add(c.pose.x, c.pose.y, c.pose.z, g, c.size)
    if (townsfolk.inside !== null) for (const r of townsfolk.inside.all) if (!r.brawl?.flat) add(r.pose.x, r.pose.y, r.pose.z, g, r.size)
  }
  if (castleFolk) {
    castleHere.length = 0
    for (const p of castleFolk.talkers(castleHere)) add(p.pose.x, p.pose.y, p.pose.z, g, p.size)
  }
  for (const peer of netplay.peers.values()) {
    if (peer.alpha > 0 && !peer.aboard && Number.isFinite(peer.foot)) add(peer.pose[0], peer.foot, peer.pose[2], g * herScale(), peer.pose[1] - peer.foot)
  }
})

// The players in dreaper form (stepForm) this frame, hers first: a head `{ x, y, z, m, mine }` each, `m` how far townsfolk flee one (TOWNSFOLK.dread).
const dreaperHeads = [], dreaperHeadPool = []
function addDreaperHead(x, y, z, mine) {
  const d = dreaperHeadPool[dreaperHeads.length] ?? (dreaperHeadPool[dreaperHeads.length] = { x: 0, y: 0, z: 0, m: TOWNSFOLK.dread.dreaper, mine: false })
  d.x = x; d.y = y; d.z = z; d.mine = mine
  dreaperHeads.push(d)
}
const addAmbusher = (x, y, z) => addDreaperHead(x, y, z, false)
function dreapersNow(head) {
  dreaperHeads.length = 0
  const add = addDreaperHead
  if (effects.dreaper) add(head.x, head.y, head.z, true)
  if (cave === null) ambush.heads(addAmbusher)
  for (const peer of netplay.peers.values()) if (peer.avatar === 'dreaper' && peer.alpha > 0) add(peer.pose[0], peer.pose[1], peer.pose[2], false)
  return dreaperHeads
}

// ---------------------------------------------------------------------------
// VR LOCOMOTION. The binding, in one place, because a control scheme spread
// across a switch statement is a control scheme nobody can read back.
//
// THE TWO CONTROLLERS ARE MIRRORED. Every binding below is on BOTH hands and
// means the same thing on both, so the world is fully playable one-handed --
// which is how it actually gets played. The previous scheme split locomotion
// across the hands (left stick walked, right stick turned and teleported) and
// that is unplayable with one controller down, for no benefit: there is nothing
// a walk needs that a turn cannot share a stick with.
//
//   either stick  Y   walk, forward and BACK -- or aim/fire a teleport when the
//                     panel's `move` row says teleport. While flying, throttle.
//   either stick  X   snap turn
//   either stick  click   recentre
//   B / Y             recall the toggle panel to where you are standing
//   A / X             the next flare colour, on a hand holding the flare gun
//   triggers          a hand's act (hands.js): take, stow, use what it holds --
//                     or, at a ladder, hold its rung, whatever the hand holds
//                     or, empty at a boat's tiller, hold it (boats.js)
//   grips             let go of what the hand holds
//
// A grip is the button a hand presses by accident just holding a controller (a
// sword swing squeezes it), so it carries only a drop, at once for what the
// world gives away and by holding a dial full for what she would miss
// (render/drop-dial.js). There is no one-press fly: it would make the far side
// of the map a snap of the fingers. Flight in the headset lives on the
// debug view's `fly` row, reached by opening the menu on purpose. Flying still
// steers off whichever HAND is pushing its stick, wherever that hand points. A
// desktop keeps space / shift for previewing.
//
// AXIS DOMINANCE, not a per-hand split, is what stops a walk from turning you.
// Each stick contributes to move only while |y| > |x| and to turn only while
// |x| > |y|; a thumb pushed forward-ish walks and does not snap-turn, and the
// two hands can never fight because whichever is pushed further wins.
//
// Walking is 1.45 m/s across an 8 km world, which is why fly and teleport are
// not optional extras here: on foot the far side of the map is an hour away and
// every layer being profiled looks identical from one standing spot.
// ---------------------------------------------------------------------------

// Where a headset hand is in the world, for a ladder (climb.js) and a boat's tiller (boats.js). One vector, rewritten each call.
const gripTmp = new THREE.Vector3()
const gripAt = (key) => (key === 'left' ? leftGrip : rightGrip).getWorldPosition(gripTmp)
/** Her hand `key`'s trigger at a ladder: true when the hand touches a rung. Her reach runs from where her feet are, at CHEST_M, by where she stands in the room, to the hand. */
function takeRung(key) {
  if (climb === null || player.th !== walk || (wildStriders && wildStriders.riding)) return false
  const feet = player.originPosition(), head = player.headPosition(), y = feet.y + CHEST_M * herScale()
  const body = [{ x: feet.x, y, z: feet.z }, { x: head.x, y: Math.min(y, head.y), z: head.z }]
  return climb.take(key, gripAt(key), body)
}
// Landing on a palisade's points: the HP it costs, and the metres she is pushed off across the wall.
const WALL_TOP = { harm: 30, shove: 0.55 }
const wallAcross = { x: 0, z: 0 }

// Whether this frame's axes came from a controller, shown on the panel. If locomotion is
// dead in the headset the FIRST thing to know is whether the sticks are being
// read at all, and there is no console in there to ask.
let questInputSource = 'none'

// Her head for the hands: where it is and the bearing it faces, the frame the
// backpack zone is judged in. One object, rewritten each call.
const handsHeadTmp = { x: 0, y: 0, z: 0, yaw: 0 }
const deskMouth = new THREE.Vector3()
// The desk hand's node under the camera: at rest while empty, and with a thing
// in it at the bottom-right corner of the view, drawn at its size up to
// DESK_HAND_MAX_M (a bigger thing is shrunk to that, hands.draw), far enough
// out that the drawn thing fits the frustum's height and set 0.35 s inside each
// edge so about a third of it hangs off screen. Drawn at its own size a 1.5 m
// fern sat 2.4 m out with its centre at the ground, and was never seen.
// Nothing in XR, where the grips are the hands.
function placeDeskHand() {
  if (renderer.xr.isPresenting) return
  const held = hands.holding('desk')
  if (held === null) { deskHand.position.set(DESK_HAND_REST.x, DESK_HAND_REST.y, DESK_HAND_REST.z); return }
  const k = herScale()
  hands.draw('desk', Math.min(1, DESK_HAND_MAX_M * k / held.size))
  // The node's metres are hers (the camera hangs under the scaled rig), so the drawn size is taken into them.
  const s = Math.min(held.size, DESK_HAND_MAX_M * k) / k
  const d = Math.max(0.45, 1.6 * s)
  const halfH = d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
  const halfW = halfH * camera.aspect
  deskHand.position.set(halfW - 0.35 * s, -(halfH - 0.35 * s), -d)
  // A bite begun (stepEating) draws it to her mouth, there by the first half of EAT.holdS.
  const bite = Math.min(1, 2 * bites.progress('desk'))
  if (bite > 0) deskHand.position.lerp(deskMouth.set(0, -0.6 * halfH, -d), bite)
}

function handsHead() {
  player.headPosition(headTmp)
  handsHeadTmp.x = headTmp.x
  handsHeadTmp.y = headTmp.y
  handsHeadTmp.z = headTmp.z
  handsHeadTmp.yaw = player.headYaw()
  return handsHeadTmp
}

// A buzz on one controller; the desktop's hand is silent.
function questPulse(key, intensity, ms) {
  if (key === 'left') leftHand.pulse(intensity, ms)
  else if (key === 'right') rightHand.pulse(intensity, ms)
}

// Teleport. In the headset, armed by pushing a stick forward and fired on
// release -- the Quest system convention. On the desktop, hold T and release.
//
// THE AIM IS A LOB, NOT A RAY. The destination is where a ball thrown from the
// pointer at TELEPORT_LOB m/s along the pointer's direction lands under
// gravity, so it is always SHORT of a straight-line hit and never beyond it,
// and pointing higher reaches further only up to 45 degrees. Flat-ground reach
// from a hand at 1.3 m: ~3.3 m level, ~5.4 m at the best angle -- that is
// what LOB tunes, at reach ~ LOB^2 / g. All three are hers, at her full size:
// the lob, its gravity and the cap go by her scale (herScale), so the arc
// keeps its shape and its timing and lands half as far when she is half as tall.
//
// THE REACH CUTS THE FLIGHT SHORT, IT DOES NOT REFUSE IT. TELEPORT_RANGE caps
// the landing's horizontal distance from the rig -- on the flat the lob cannot
// carry that far anyway, but a lob down a cliff would otherwise carry as far
// as the cliff is tall -- and the cap is another thing the flight STOPS at,
// like the ground, a trunk and the water's surface: the arc ends at the reach
// and the ring drops to the ground (or the water) under it. So no way of aiming
// can turn the arc red. Red is only ever the ground refusing her -- a climb
// past the limiter's, a trunk, a boulder her legs could not get up -- which is
// a thing she can see and aim off. Anything BELOW her is never refused (§4).
//
// IN THE WATER IT IS NOT A LOB. Swimming, the aim is a straight run from the
// hand (aimSwimTeleport), drawn as a wavering line and flattened onto the
// surface wherever it would rise above it, and its reach starts from nothing
// each time the stick is pushed and glides out while it is held.
const QUEST_TELEPORT_ARM = 0.7
const QUEST_TELEPORT_FIRE = 0.35
const TELEPORT_LOB = 6.5
const TELEPORT_GRAVITY = 9.81
const TELEPORT_RANGE = 6
// THE COOLDOWN SHORTENS THE LOB, IT DOES NOT REFUSE IT. Without any cooldown
// the gesture repeats as fast as a stick can be flicked -- four or five 6 m
// jumps a second, 25-30 m/s, twenty times the walk -- and a hike stops being
// one. But a flat refusal makes the answer to "may I move?" no, which is the
// one answer locomotion should never give. So the wait caps the REACH instead:
// it grows smoothly, every frame, from TELEPORT_MIN_REACH to the whole of
// TELEPORT_RANGE over TELEPORT_COOLDOWN_S, and a release inside the wait always
// goes -- just not far. The arc's length is the only sign of the wait: it is
// the one colour whether or not the reach is full.
//
// That caps her speed exactly as the refusal did, and by the same number,
// because the reach is PROPORTIONAL to the time waited: ten flicks a second
// carry 0.6 m each and one flick a second carries 6 m, and both are
// TELEPORT_RANGE / TELEPORT_COOLDOWN_S = 6 m/s, four times the walk. It is
// also the rate the peer bodies are paced to cross (avatar-rig.js
// MAX_TRAVEL_S), so a watcher's copy of her is never more than one jump behind.
const TELEPORT_COOLDOWN_S = 1
// The least of TELEPORT_RANGE the reach ever is, so an instant re-flick has
// some arc to aim rather than a zero-length one.
const TELEPORT_MIN_REACH = 0.1
// Riding, the reach grows over this from the later of the last hop and the stick's push, so a flick hops short and a held stick shows the ring going out.
const RIDE_GROW_S = 0.8
// Samples along the flight. 0.04 s at 6.5 m/s is a 26 cm segment, and the ground
// crossing is bisected between samples, so the landing is exact at that
// spacing. 40 samples is 1.6 s of flight, past which the lob is a fall.
const TELEPORT_STEP_S = 0.04
const TELEPORT_SAMPLES = 40
// The lob's step against stairs (aimTeleport).
const TELEPORT_STAIR_M = 0.02
// A door is a landing, not a wall: a lob that meets its opening -- `depth` m either side of its face, from `below` m under its sill to its top -- lands `land` m out from the face on her side, inside every portal's trigger, so it takes her through. Any new entrance or exit belongs in teleportDoors too, or aiming at it turns the arc red. A cave mouth's door is its own (MOUTH, caves/sites.js). A cave's exit has no face, only a dead end round its node: `exitH` m tall and `exitDepth` m either side.
const TELEPORT_DOOR = { depth: 0.6, below: 0.3, land: 0.3, exitH: 3, exitDepth: EXIT_R + 1 }
// A landing is refused where she could not have walked to: a slope past the
// limiter's, or inside a trunk. The arc turns TELEPORT_NO to say so, and it is
// the ONLY thing that turns it red. A landing far enough below her to cost
// health (fallDamage) is allowed but turns TELEPORT_HURT, as does a strider's leap past WILD.hop.cap, with no ring.
const TELEPORT_OK = 0x7fd7ff
const TELEPORT_NO = 0xff5a5a
const TELEPORT_HURT = 0xffa030
const TELEPORT_MAX_SLOPE = (LOCOMOTION.maxSlopeDeg * Math.PI) / 180
// Metres at her full size over her feet that her arms reach from, for what stands between her and her hand (aimTeleport, takeRung).
const CHEST_M = 1.2
// Metres at her full size: how far a refused landing may slide back toward her, in steps of.
const TELEPORT_SNAP = { max: 0.5, step: 0.05 }
// How far the ring floats over the drawn ground. Enough that a chunk mesh
// sitting a little proud of the field does not swallow it, not so much that it
// reads as hovering.
const TELEPORT_RING_LIFT = 0.06
const TELEPORT_UP = new THREE.Vector3(0, 1, 0)
let questTeleportArmed = false
// A side flick on a strider snaps it round once, then waits for the stick to come back (LOCOMOTION.snapExit).
let rideSnapArmed = true
let desktopTeleportArmed = false
// performance.now() ms of the last landing; the reach grows from it. Set a
// whole cooldown in the past so the first lob of a session is full length.
let teleportFiredAt = -TELEPORT_COOLDOWN_S * 1000
// performance.now() ms the stick was last pushed to arm; a swim's reach grows from the later of the two.
let teleportArmedAt = 0
// `swim`: y is where her EYE goes (Player.swimTo), not her feet. `fell`: the drop to a dry walking landing, in her metres. `leap`: riding, (x, y, z) is in the air past WILD.hop.cap, where her strider leaps to and falls.
const teleportTarget = { x: 0, y: 0, z: 0, valid: false, swim: false, reach: 0, fell: 0, leap: false }
// The swim aim: metres between beads, and the waver across the line -- its
// height, its wavelength along the line, and how fast it runs down it.
const SWIM_BEAD_M = 0.2
const SWIM_WAVE_M = 0.06
const SWIM_WAVELENGTH_M = 0.9
const SWIM_WAVE_HZ = 0.6
// The arc and the landing ring, built together on first aim. The arc is a
// dotted trail -- one instanced bead per sample -- rather than a Line, because
// WebGL draws every line one pixel wide and a 1 px line at half opacity
// vanishes into the ferns. Instance matrices are overwritten in place: no
// geometry is allocated while aiming. Both are depth-tested like anything else
// in the world: a bead behind a bank is behind the bank.
let teleportGfx = null
const teleportOrigin = new THREE.Vector3()
const teleportDir = new THREE.Vector3()
const teleportRight = new THREE.Vector3()
const teleportBead = new THREE.Matrix4()
const teleportNormal = new THREE.Vector3()
const teleportObstacle = { x: 0, z: 0, r: 0 }
const questFlyDir = new THREE.Vector3()

function ensureTeleportGfx() {
  if (teleportGfx) return teleportGfx
  // The ring lies in XZ in its own frame and is turned onto the ground's normal
  // where it lands, so on a slope it lies ALONG the slope instead of cutting
  // into the uphill side. The polygon offset pulls its depth a little toward
  // the eye, so a chunk drawn a few centimetres proud of the exact field does
  // not swallow it, while a hill actually in front still hides it.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.42, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: TELEPORT_OK, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, opacity: 0.85,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    })
  )
  const arc = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.03, 6, 4),
    new THREE.MeshBasicMaterial({ color: TELEPORT_OK, toneMapped: false, transparent: true, opacity: 0.7, depthWrite: false }),
    TELEPORT_SAMPLES
  )
  arc.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  arc.frustumCulled = false
  // After every see-through surface: the water writes depth and these do not, and three sorts see-through things by origin, which says nothing of where the arc passes, so drawn before the water they are painted over even above it.
  ring.renderOrder = arc.renderOrder = 3
  scene.add(ring, arc)
  teleportGfx = { ring, arc }
  return teleportGfx
}

function hideTeleport() {
  teleportTarget.valid = false
  if (!teleportGfx) return
  teleportGfx.ring.visible = false
  teleportGfx.arc.visible = false
}

/**
 * How much of TELEPORT_RANGE the cooldown allows right now, growing with the
 * time since performance.now() ms `since`: TELEPORT_MIN_REACH to 1.
 */
function teleportAllowance(since, over = TELEPORT_COOLDOWN_S / effects.pace) {
  const waited = (performance.now() - since) / 1000
  return Math.min(1, Math.max(TELEPORT_MIN_REACH, waited / over))
}

/** The stick has just been pushed past QUEST_TELEPORT_ARM, or T pressed: the swim's reach restarts from here. */
function armTeleport() {
  teleportArmedAt = performance.now()
}

/** Land the aimed teleport, and let the ambience count it as the walk it stands in for. */
function fireTeleport() {
  if (!teleportTarget.valid) return
  if (wildStriders && wildStriders.riding) {
    wildStriders.hop(teleportTarget.x, teleportTarget.y, teleportTarget.z, teleportTarget.reach, player, teleportTarget.leap)
    portalBlink = true
    teleportFiredAt = performance.now()
    return
  }
  const dist = Math.hypot(teleportTarget.x - player.rig.position.x, teleportTarget.z - player.rig.position.z)
  // A lob into a cave mouth fades from where she stands: set down in the mouth her eye can be past its lid, which then hides none of the hill.
  const mouth = cave !== null || caveMouths === null || doorBusy ? null : caveMouths.entered(teleportTarget.x, teleportTarget.y, teleportTarget.z)
  if (mouth !== null) enterMouth(mouth).catch(reportRuntimeError)
  else if (teleportTarget.swim) player.swimTo(teleportTarget.x, teleportTarget.y, teleportTarget.z)
  else {
    player.teleportTo(teleportTarget.x, teleportTarget.z, teleportTarget.y)
    harm(fallDamage(teleportTarget.fell), `a teleport drop of ${teleportTarget.fell.toFixed(1)} m`)
  }
  portalBlink = true
  teleportFiredAt = performance.now()
  // The full range, not the allowance: the sound is how far this jump went against a whole one.
  if (ambience) ambience.onTeleport(dist, TELEPORT_RANGE * herScale())
}

/** After the step: the mouth her feet just entered, if any (PORTAL), and the village it opens on. */
function portalTest() {
  const blink = portalBlink
  portalBlink = false
  if (caveTest() || houseTest(blink) || castleTest() || indoors || !entrances) return
  const feet = player.originPosition()
  const sx = feet.x - portalFrom.x, sz = feet.z - portalFrom.z
  const step = Math.hypot(sx, sz)
  portalSites.length = 0
  entrances.sites(portalSites)
  let door = null
  for (const site of portalSites) {
    const d = Math.hypot(feet.x - site.holeX, feet.z - site.holeZ)
    // A hollow's mouth too small for her is only stone; a room's own way out (fits Infinity) always lets her out.
    if (d > PORTAL.reach || !atMost(effects.size, site.fits)) continue
    const walked = d <= PORTAL.walk && step > 0 && -(sx * site.nx + sz * site.nz) / step >= PORTAL.into
    if (walked || (blink && d <= PORTAL.blink)) { door = site; break }
  }
  if (door === portalIn) return
  portalIn = door
  if (!door) return
  // Out of a village, the mouth she came in by; into one, its own way out.
  const out = currentRoom.village
  const by = out ? cameInBy : { ...door }
  cameInBy = out ? null : by
  bootRoom(out ? ROOMS.overworld : ROOMS.leafkin, out ? by : null).catch(reportRuntimeError)
}

/** The doors a lob along `dir` from her `feet` may land at (TELEPORT_DOOR): every door houseTest, castleTest, portalTest and caveTest would take her through, within the reach, that the lob heads into from her side. */
function teleportDoors(feet, dir) {
  const doors = []
  if (doorBusy) return doors
  const add = (d, w, h, side, depth = TELEPORT_DOOR.depth) => {
    if ((dir.x * d.nx + dir.z * d.nz) * side >= 0 || Math.hypot(d.x - feet.x, d.z - feet.z) > TELEPORT_RANGE * herScale() + depth) return
    const x = d.x + d.nx * side * TELEPORT_DOOR.land, z = d.z + d.nz * side * TELEPORT_DOOR.land
    doors.push({ x: d.x, y: d.y, z: d.z, nx: d.nx, nz: d.nz, half: w / 2, h, depth, land: { x, y: walk.heightAt(x, z, d.y), z } })
  }
  // An arch's black hole, out of its record (entrances.js sites).
  const arch = (s) => {
    if (!atMost(effects.size, s.fits)) return
    const [u0, u1, v0, v1] = holeBox()
    add({ x: s.holeX, y: s.ay + v0 * s.scale, z: s.holeZ, nx: s.nx, nz: s.nz }, 2 * Math.max(-u0, u1) * s.scale, (v1 - v0) * s.scale, 1)
  }
  if (cave !== null) {
    // Each way out faces in, so she lobs at it from its +normal side; its box stands on the floor, up to 0.7 m under the node.
    for (const d of caveBuild.plan.doors) {
      const at = { x: d.mx, y: walk.heightAt(d.mx, d.mz, d.my + CAVE_OY), z: d.mz, nx: d.dx, nz: d.dz }
      if (d.cellar) add(at, 2 * HOUSE_DOOR.side, CAVE_DOOR.h - CAVE_DOOR.sunk, 1)
      else add(at, 2 * EXIT_R, TELEPORT_DOOR.exitH, 1, TELEPORT_DOOR.exitDepth)
    }
    return doors
  }
  if (indoors) {
    const r = indoors.room.door
    if (indoors.town) add(indoors.door, r.w, r.h, -1)
    else add(indoors.door, 2 * r.r, r.y + r.r, -1)
  } else if (currentRoom.village && roomProps && villagers?.loaded) {
    for (const e of roomProps.entries()) add(e, e.w, e.h, 1)
  } else if (townsfolk && townsfolk.loaded) {
    for (const t of townsfolk.alive.keys()) {
      const town = townPlan.towns[t]
      if (Math.hypot(feet.x - town.x, feet.z - town.z) > town.radius + 10) continue
      for (let i = 0; i < town.buildings.length; i++) add(townDoor(t, i), town.buildings[i].plan.door.width, town.buildings[i].plan.door.height, 1)
    }
  }
  if (indoors) return doors
  if (castles) for (const d of castles.doorsFor(feet.x, feet.z)) add(d, d.w, d.h, d.side)
  if (inCastle !== null) return doors
  teleportSites.length = 0
  if (entrances) for (const s of entrances.sites(teleportSites)) arch(s)
  if (caveMouths) for (const m of caveMouths.mouths) { const d = caveMouths.door(m); add(d, d.w, d.h, 1, d.depth) }
  return doors
}

/** The landing of the door in `doors` whose opening (x, y, z) is in, or null. */
function doorwayAt(doors, x, y, z) {
  for (const d of doors) {
    const out = (x - d.x) * d.nx + (z - d.z) * d.nz, side = (x - d.x) * d.nz - (z - d.z) * d.nx
    if (Math.abs(out) <= d.depth && Math.abs(side) <= d.half && y >= d.y - TELEPORT_DOOR.below && y <= d.y + d.h) return d.land
  }
  return null
}

/** Whether a teleport aim's point is inside stone. A cave's ceilingAt marches up to the roof to answer this, so a cave asks solidAt. */
function inRockAt(p) {
  return typeof walk.solidAt === 'function' ? walk.solidAt(p.x, p.y, p.z) : walk.ceilingAt(p.x, p.z, p.y) === -Infinity
}

/**
 * Fly the lob from `origin` along `dir` (unit), write the arc, place the ring
 * where it meets the WALK surface -- the field plus the rock tops, the same
 * thing Player stands on, so the arc lands on a boulder rather than inside it
 * and lands in the same place whether or not the terrain layer is drawn -- or
 * the water over it, where she will float. A trunk in the way stops the arc at
 * the bark with no landing. Swimming, the aim is aimSwimTeleport's instead.
 *
 * FOUR THINGS STOP THE FLIGHT and they are asked as one question: the ground
 * under it, the water, a trunk, and the reach the cooldown allows. Horizontal
 * distance from her grows monotonically along a lob, so the reach has exactly
 * one crossing and the same bisection finds it to the same precision as the
 * ground's. Stopped at the reach the arc is over open air, so the ring goes on
 * the ground (or the water) below -- which is then asked the same questions as
 * any other landing. A house door stops it too, and lands it (teleportDoors).
 */
function aimTeleport(origin, dir) {
  if (player.swimming) {
    aimSwimTeleport(origin, dir)
    return
  }
  const { ring, arc } = ensureTeleportGfx()
  // Riding, the strider hops: the lob is her walking one scaled by its reach (the throw's speed and every sample's time by its root, under the same gravity), grown from the stick's push and cut short off its way (hopAim), from the strider's feet, past its own body.
  const mount = wildStriders && wildStriders.riding ? wildStriders.ridden : null
  const feet = mount ? mount.pose : player.originPosition()
  const k = herScale()
  // Sliding down a slope, on foot or riding, a throw uphill is scaled down the same way.
  const scale = mount ? wildStriders.hopReach * wildStriders.uphillShare(dir.x, dir.z) : player.uphillShare(dir.x, dir.z)
  const full = TELEPORT_RANGE * k * scale
  const reach = full * (mount ? teleportAllowance(Math.max(teleportFiredAt, teleportArmedAt), RIDE_GROW_S) * wildStriders.hopAim(dir.x, dir.z) : teleportAllowance(teleportFiredAt))
  const lob = Math.sqrt(scale)
  const vx = dir.x * TELEPORT_LOB * k * lob
  const vy = dir.y * TELEPORT_LOB * k * lob
  const vz = dir.z * TELEPORT_LOB * k * lob
  const stepS = TELEPORT_STEP_S * lob
  const gravity = TELEPORT_GRAVITY * k * (effects.floating ? EAT.ghost.lift : 1)
  // Riding, the lob stops WILD.hop.cap under the strider's feet: past that it is a leap.
  const floor = mount ? feet.y - WILD.hop.cap * k : -Infinity
  const at = (t) => ({ x: origin.x + vx * t, y: origin.y + vy * t - 0.5 * gravity * t * t, z: origin.z + vz * t })
  // Stone is asked as spans on the line, not as its topmost surface, so the
  // lob flies under an awning or an overhang and only stops IN stone.
  const solid = (p) => inRockAt(p) || walk.stairAt(p.x, p.y, p.z) !== null || walk.obstacleAt(p.x, p.z, teleportObstacle, mount) !== null
  // Thrown from inside a trunk, a body or a wall, the lob passes through it until it first comes clear, or nothing could get her out (pathClear waives the same).
  let leaving = solid(at(0))
  const clear = (t) => {
    const p = at(t)
    const level = waterLevelAt(p.x, p.z)
    return p.y > walk.field.heightAt(p.x, p.z) && (level === null || p.y > level) && p.y >= floor &&
      (leaving || !solid(p)) && Math.hypot(p.x - feet.x, p.z - feet.z) <= reach
  }
  // A sample's step is wider than a tread, so the lob is asked of stairs every few centimetres between samples, or it can pass through a flight's corner and land beyond it.
  const stairBefore = (t0, t1) => {
    const a = at(t0), b = at(t1), n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / TELEPORT_STAIR_M)
    for (let j = 1; j < n; j++) { const ts = t0 + ((t1 - t0) * j) / n, q = at(ts); if (walk.stairAt(q.x, q.y, q.z) !== null) return ts }
    return t1
  }
  const doors = mount ? [] : teleportDoors(feet, dir)
  // A hand she holds through a net throws from her side of it.
  const held = mount ? null : netLanding(walk, { x: feet.x, y: feet.y + CHEST_M * k, z: feet.z }, origin)
  let count = 0
  let hit = held === null ? null : held.hit
  let door = null
  let onWater = false
  let leap = null
  let stopped = held !== null
  let prevT = 0
  for (let i = 0; i < TELEPORT_SAMPLES; i++) {
    const t = i * stepS
    const p = at(t)
    // A net is thinner than a sample's step, so each step is asked whether it crosses one.
    const net = i > 0 ? netLanding(walk, at(prevT), p) : null
    const tNet = net === null ? Infinity : prevT + (t - prevT) * net.share
    const ts = Math.min(tNet, i > 0 && !leaving ? stairBefore(prevT, t) : t)
    if (held !== null) {
      p.x = hit.x
      p.y = hit.y
      p.z = hit.z
    } else if (ts === tNet && clear(tNet)) {
      stopped = true
      hit = net.hit
      p.x = hit.x
      p.y = hit.y
      p.z = hit.z
    } else if (i > 0 && (door = doorwayAt(doors, p.x, p.y, p.z)) !== null) stopped = true
    else if (i > 0 && (ts < t || !clear(t))) {
      let lo = prevT
      let hi = ts
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) * 0.5
        if (clear(mid)) lo = mid
        else hi = mid
      }
      const end = at(hi)
      stopped = true
      if ((door = doorwayAt(doors, end.x, end.y, end.z)) !== null) {
        // Into a doorway's frame: the door's landing, below.
      } else if (walk.obstacleAt(end.x, end.z, teleportObstacle, mount)) {
        // Bark: the last bead sits on the trunk, nothing to land on.
        p.x = end.x
        p.y = end.y
        p.z = end.z
      } else {
        // The surface just crossed, never the awning over it -- or the water standing over that.
        hit = lobLanding(walk, at(lo), end, k)
        const level = waterLevelAt(hit.x, hit.z)
        if (level !== null && hit.y < level) {
          hit.y = level
          onWater = true
        }
        // The last bead sits ON the ground, not a sample past it -- or in the air, a leap.
        if (hit.y < floor) leap = end
        else {
          p.x = hit.x
          p.y = hit.y
          p.z = hit.z
        }
      }
    }
    if (door !== null) {
      hit = { ...door }
      p.x = hit.x
      p.y = hit.y
      p.z = hit.z
    }
    arc.setMatrixAt(count++, teleportBead.makeScale(k, k, k).setPosition(p.x, p.y, p.z))
    if (stopped) break
    // Only between samples, so the next crossing is bisected from a point clear of it.
    if (leaving && !solid(p)) leaving = false
    prevT = t
  }
  arc.count = count
  arc.instanceMatrix.needsUpdate = true
  arc.visible = true
  // A landing counts only where she could have walked: not inside a trunk, with
  // a walkable straight line from her feet to it -- a lob clears a boulder or a
  // trunk that her legs would not -- and on ground the slope limiter would let
  // her stand on, unless it is below her or water, which she may always drop
  // onto. Reach is not asked here: the flight already stopped at it. Every
  // height is asked from a foot height -- hers at the start, the landing's at
  // the end -- so stone over either is headroom, not a wall. The line must end
  // at the landing's height, not under it (across a pit, on the floor below),
  // except in water, whose landing is the surface over the bed she walks.
  // At a castle a waist-high wall in the line is no bar (Player.vaults). A drop into a gap she could not walk out of is refused.
  // A door's landing is always one: the blink takes her through it.
  // Most of the way up a ladder she may land as if she stood on its deck.
  const vault = !mount && atCastleWalls()
  const deck = mount || climb === null ? null : climb.deck()
  const landsFrom = (o) => (h) => !h.wall && (onWater || h.y <= o.y || walk.slopeAt(h.x, h.z, undefined, h.y) <= TELEPORT_MAX_SLOPE) &&
    !walk.obstacleAt(h.x, h.z, teleportObstacle) && !overhead(walk, h, o.y) && (onWater || !player.dropsInSlot(h.x, h.z, h.y)) &&
    (player.pathFrom(o.x, o.z, h.x, h.z, o.y, onWater ? -Infinity : h.y) || vault && !onWater && player.vaults(h.x, h.z, h.y))
  // The lob stops AT a wall or a table's edge, where her shoulder never fits: refused there, the landing slides back toward her, up to TELEPORT_SNAP, to the first spot that lands.
  const settle = (from) => {
    const lands = landsFrom(from)
    if (lands(hit)) return true
    if (onWater) return false
    return slideBack(walk, hit, from, TELEPORT_SNAP.step * k, TELEPORT_SNAP.max * k, k, (q) => waterLevelAt(q.x, q.z) === null && lands(q))
  }
  // A free bed is a landing even where its edge is too steep a step: it lays her in it (stepVitals).
  const onBed = hit !== null && worldBeds().some((b) => b.free && feetOnBed(b, hit, 0))
  const standable = door !== null || onBed || hit !== null && (mount ? wildStriders.hopOpen(hit.x, hit.z) : settle(feet) || deck !== null && settle(deck))
  teleportTarget.valid = standable
  teleportTarget.reach = full
  teleportTarget.swim = false
  teleportTarget.leap = leap !== null
  // Into water, or as a strider's hop, the drop is free.
  teleportTarget.fell = hit === null || onWater || mount || effects.floating ? 0 : Math.max(0, feet.y - hit.y) / k
  const colour = !standable ? TELEPORT_NO : leap || fallDamage(teleportTarget.fell) > 0 ? TELEPORT_HURT : TELEPORT_OK
  arc.material.color.setHex(colour)
  ring.material.color.setHex(colour)
  if (leap) {
    teleportTarget.x = leap.x
    teleportTarget.y = leap.y
    teleportTarget.z = leap.z
  } else if (hit !== null) {
    teleportTarget.x = hit.x
    teleportTarget.z = hit.z
    teleportTarget.y = hit.y
    // Over the DRAWN ground where a chunk exists, since that is what would hide
    // it; the walk height is the field, which the chunk mesh sits a few
    // centimetres either side of.
    const drawn = onWater ? null : terrain.groundAt(hit.x, hit.z)
    const ground = drawn !== null && drawn > hit.y ? drawn : hit.y
    ring.position.set(hit.x, ground + TELEPORT_RING_LIFT * k, hit.z)
    ring.scale.setScalar(k)
    if (onWater) ring.quaternion.identity()
    else ring.quaternion.setFromUnitVectors(TELEPORT_UP, walk.normalAt(hit.x, hit.z, 0.35, teleportNormal, hit.y))
  }
  ring.visible = hit !== null && !leap
}

/**
 * The swimming aim: a straight run from `origin` along `dir` (unit), held under
 * the water's surface -- where it would rise above, it runs along the surface
 * instead -- and stopped by the bed, stone, a trunk, dry land or the reach. The
 * reach grows from the later of the last landing and the stick's push, so it
 * starts at her hand and glides out while held. Drawn as a line of beads
 * wavering across it, still at both ends; the ring lies flat at its end,
 * which is where her eye goes. Nothing on it can refuse her.
 */
function aimSwimTeleport(origin, dir) {
  const { ring, arc } = ensureTeleportGfx()
  const k = herScale()
  const reach = TELEPORT_RANGE * k * teleportAllowance(Math.max(teleportFiredAt, teleportArmedAt))
  const level0 = waterLevelAt(origin.x, origin.z)
  const oy = level0 === null ? origin.y : Math.min(origin.y, level0)
  // Written into `out` and returned: the point `s` metres along, flattened onto the surface, or null out of the water.
  const at = (s, out) => {
    out.x = origin.x + dir.x * s
    out.y = oy + dir.y * s
    out.z = origin.z + dir.z * s
    const level = waterLevelAt(out.x, out.z)
    if (level === null) return null
    if (out.y > level) out.y = level
    return out
  }
  const probe = { x: 0, y: 0, z: 0 }
  const clear = (s) => {
    const p = at(s, probe)
    return p !== null && p.y > walk.field.heightAt(p.x, p.z) && !inRockAt(p) &&
      !walk.obstacleAt(p.x, p.z, teleportObstacle)
  }
  let len = reach
  const step = SWIM_BEAD_M * k
  for (let s = step; s < reach + step; s += step) {
    const t = Math.min(s, reach)
    if (clear(t)) continue
    let lo = t - step
    let hi = t
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5
      if (clear(mid)) lo = mid
      else hi = mid
    }
    len = Math.max(0, lo)
    break
  }
  // Across the line: level and square to it, or along world x when she aims straight up or down.
  teleportRight.set(-dir.z, 0, dir.x)
  if (teleportRight.lengthSq() < 1e-6) teleportRight.set(1, 0, 0)
  teleportRight.normalize()
  const n = Math.min(TELEPORT_SAMPLES, Math.max(2, Math.ceil(len / step) + 1))
  const phase = (performance.now() / 1000) * SWIM_WAVE_HZ * 2 * Math.PI
  const p = { x: 0, y: 0, z: 0 }
  for (let i = 0; i < n; i++) {
    const s = (len * i) / (n - 1)
    if (at(s, p) === null) at(0, p)
    const w = SWIM_WAVE_M * k * Math.sin(Math.PI * i / (n - 1)) * Math.sin((2 * Math.PI * s) / (SWIM_WAVELENGTH_M * k) - phase)
    arc.setMatrixAt(i, teleportBead.makeScale(k, k, k).setPosition(p.x + teleportRight.x * w, p.y, p.z + teleportRight.z * w))
  }
  arc.count = n
  arc.instanceMatrix.needsUpdate = true
  arc.visible = true
  const end = at(len, p) ?? at(0, p)
  teleportTarget.valid = end !== null
  teleportTarget.swim = true
  arc.material.color.setHex(TELEPORT_OK)
  ring.material.color.setHex(TELEPORT_OK)
  if (end === null) {
    ring.visible = false
    return
  }
  teleportTarget.x = end.x
  teleportTarget.y = end.y
  teleportTarget.z = end.z
  ring.position.set(end.x, end.y, end.z)
  ring.scale.setScalar(k)
  ring.quaternion.identity()
  ring.visible = true
}

/**
 * The pointer of the hand pushing the stick, taken from the SAME ray the menu's
 * pointer is drawn along (XrHand.aim), so the arc leaves from where the wearer
 * would see the pointer. Aimed off the pushing hand rather than the gaze so that
 * looking around while holding the stick does not move the destination.
 */
function questTeleportAim(xrHand) {
  const { ray } = xrHand.aim()
  aimTeleport(ray.origin, ray.direction)
}

/**
 * Desktop stand-in for the hand: the cursor's ray, thrown from a point a little
 * below and to the right of the eye so the arc reads as leaving a hand rather
 * than the face. With no cursor seen yet, straight ahead.
 */
function desktopTeleportAim() {
  camera.getWorldPosition(teleportOrigin)
  camera.getWorldQuaternion(questTempQuat)
  teleportRight.set(1, 0, 0).applyQuaternion(questTempQuat)
  teleportOrigin.addScaledVector(teleportRight, 0.1)
  teleportOrigin.y -= 0.175
  if (cursorNdc.seen) teleportDir.copy(screenRay(camera, cursorNdc.x, cursorNdc.y).dir)
  else teleportDir.set(0, 0, -1).applyQuaternion(questTempQuat)
  aimTeleport(teleportOrigin, teleportDir)
}

function readInput(dt) {
  stepHover()
  const st = input.update()
  christmasSt = st
  stepDropDials(dt, st)
  spikes.lap('pads')
  questInputSource = st.connected > 0 ? 'xr' : 'none'
  if (st.connected > 0) {
    if (vitalsHold()) {
      const pressed = (name) => st.left.buttons[name]?.justPressed || st.right.buttons[name]?.justPressed
      if (!health.dead && ['left', 'right'].some((hand) => Object.values(st[hand].buttons).some((b) => b.justPressed))) vitalsPress = true
      Object.assign(moveInput, { move: 0, strafe: 0, lift: 0, turn: 0, unstick: false, instant: false, flyDirection: null, ride: { push: 0, steer: 0 } })
      return
    }
    const lx = st.left.axes[0]
    const ly = st.left.axes[1]
    const rx = st.right.axes[0]
    const ry = st.right.axes[1]

    // Axis dominance, per stick, then the harder push wins between the hands.
    // See the banner: this is what lets both sticks carry both move and turn
    // without a sideways lean during a walk snap-turning her.
    const lMove = Math.abs(ly) > Math.abs(lx) ? ly : 0
    const rMove = Math.abs(ry) > Math.abs(rx) ? ry : 0
    const lTurn = Math.abs(lx) > Math.abs(ly) ? lx : 0
    const rTurn = Math.abs(rx) > Math.abs(ry) ? rx : 0
    // Which hand is driving. Also decides where fly and teleport point, so the
    // aim comes off the hand actually doing the pushing.
    const useRight = Math.abs(rMove) > Math.abs(lMove)
    const moveAxis = useRight ? rMove : lMove
    const moveHand = useRight ? rightGrip : leftGrip

    // Backwards used to be clamped away by a Math.max(0, ...). Reversing out of
    // a rock face is the single most-wanted move in a world with no strafe.
    moveInput.move = -moveAxis
    moveInput.strafe = 0 // no strafing in VR, on purpose
    moveInput.lift = 0
    moveInput.turn = Math.abs(rTurn) > Math.abs(lTurn) ? rTurn : lTurn
    // NO UNSTICK IN THE HEADSET. It had a panel row and it is gone: flight
    // reaches anywhere a wedged walker wants to be, and it does it without
    // teleporting her 80 m sideways with no explanation.
    moveInput.unstick = false
    moveInput.instant = false
    moveInput.flyDirection = null

    // Any button takes the menu's pointer for its hand, BEFORE the B / Y below
    // opens the menu, so it opens with the pointer on the hand that pressed.
    for (const xrHand of xrHands) {
      if (Object.values(st[xrHand.key].buttons).some((b) => b.justPressed)) questPointerHand = xrHand
    }

    // Mirrored; see the banner.
    if (st.left.buttons.SECONDARY?.justPressed || st.right.buttons.SECONDARY?.justPressed) toggleQuestPanel()
    if (st.left.buttons.STICK?.justPressed || st.right.buttons.STICK?.justPressed) player.recenterXR(renderer)
    if (questToggles.standHeight && renderer.xr.isPresenting) {
      const eyeY = (camera.getWorldPosition(_eyeDir).y - rig.position.y) / rig.scale.y
      if (eyeLevel.update(dt, eyeY, Math.asin(Math.max(-1, Math.min(1, camera.getWorldDirection(_eyeDir).y))))) player.liftXR(renderer, eyeLevel.lift)
    }
    if (hands) {
      for (const hand of ['left', 'right']) {
        const grip = st[hand].buttons.GRIP
        if (climb !== null && player.th === walk) climb.pull(hand, !!st[hand].buttons.TRIGGER?.pressed, gripAt(hand))
        // With no controller its buttons are the last it sent.
        if (boats !== null && boats.helm === hand && !(st[hand].buttons.TRIGGER?.pressed && (hand === 'left' ? leftHand : rightHand).connected)) boats.letGo()
        if (grip?.justPressed && (hand === 'left' ? leftHand : rightHand).connected) askDrop(hand)
        if (st[hand].buttons.PRIMARY?.justPressed && holdsGun(hand)) cycleFlareColor(hand)
        else if (st[hand].buttons.PRIMARY?.justPressed && wildStriders && wildStriders.riding) wildStriders.dismount(player)
      }
    }
    // On a strider a flick to the side snaps it and her round by LOCOMOTION.snapDeg; a push lobs where it hops (fireTeleport) with teleport on, and with it off or afloat (as in a boat) nudges it forward and back.
    if (wildStriders && wildStriders.riding) {
      const turn = moveInput.turn
      if (rideSnapArmed && Math.abs(turn) > LOCOMOTION.snapEnter) {
        rideSnapArmed = false
        wildStriders.snap((-Math.sign(turn) * LOCOMOTION.snapDeg * Math.PI) / 180, player)
      } else if (Math.abs(turn) < LOCOMOTION.snapExit) rideSnapArmed = true
      const push = -moveAxis
      if (!questToggles.teleport || wildStriders.afloat) {
        moveInput.ride = { push, steer: 0, face: true }
        hideTeleport()
        questTeleportArmed = false
        return
      }
      moveInput.ride = null
      if (push > QUEST_TELEPORT_ARM) {
        if (!questTeleportArmed) armTeleport()
        questTeleportArmed = true
        questTeleportAim(useRight ? rightHand : leftHand)
      } else if (questTeleportArmed && push < QUEST_TELEPORT_FIRE) {
        questTeleportArmed = false
        fireTeleport()
        hideTeleport()
      }
      return
    }

    // Flying, swimming and walking all go where the pushing hand points (a walk along its level part).
    moveHand.getWorldQuaternion(questTempQuat)
    questFlyDir.set(0, 0, -1).applyQuaternion(questTempQuat).normalize()
    moveInput.flyDirection = questFlyDir
    if (player.flying) {
      hideTeleport()
      questTeleportArmed = false
      return
    }

    if (!questToggles.teleport) return

    // Teleport: aim while held, go on release. Fired from readInput rather than
    // from a button event because the whole gesture is a stick threshold. Push
    // is the same forward push that walks in the other mode, so the panel row
    // swaps the meaning of one gesture rather than adding a second one.
    moveInput.move = 0
    const push = -moveAxis
    if (push > QUEST_TELEPORT_ARM) {
      if (!questTeleportArmed) armTeleport()
      questTeleportArmed = true
      questTeleportAim(useRight ? rightHand : leftHand)
    } else if (questTeleportArmed && push < QUEST_TELEPORT_FIRE) {
      questTeleportArmed = false
      fireTeleport()
      hideTeleport()
    }
    return
  }
  moveInput.move = (on('forward') ? 1 : 0) - (on('back') ? 1 : 0)
  moveInput.ride = { push: on('forward') ? (on('flyDown') ? 1 : 0.5) : on('back') ? -1 : 0, steer: (on('right') || on('turnRight') ? 1 : 0) - (on('left') || on('turnLeft') ? 1 : 0) }
  moveInput.strafe = (on('right') ? 1 : 0) - (on('left') ? 1 : 0)
  moveInput.lift = (on('flyUp') ? 1 : 0) - (on('flyDown') ? 1 : 0)
  moveInput.instant = true
  moveInput.turn = (on('turnRight') ? 1 : 0) - (on('turnLeft') ? 1 : 0)
  // U only, and only here: unstick is a keyboard escape hatch now.
  moveInput.unstick = on('unstick')
  // Cleared explicitly: the VR branch above sets it, and a stale hand vector
  // left in place after the controllers drop out would steer desktop flight off
  // a quaternion nothing is updating any more.
  moveInput.flyDirection = null
  // T held aims the same lob the headset throws, off the cursor; release goes.
  // Not while flying, matching the headset, and the walk keys stay live so the
  // arc can be aimed by walking or dragging the view as well as by the mouse.
  if (on('teleport') && !player.flying) {
    if (!desktopTeleportArmed) armTeleport()
    desktopTeleportArmed = true
    desktopTeleportAim()
  } else if (desktopTeleportArmed) {
    desktopTeleportArmed = false
    fireTeleport()
    hideTeleport()
  }
}

// Where the mouse last was, in NDC. `seen` stays false until the pointer has
// actually moved over the canvas once, because (0,0) is the centre of the
// screen and defaulting to it would print a confident range to whatever the
// camera happens to be aimed at before anyone has pointed at anything.
const cursorNdc = { x: 0, y: 0, seen: false }

// The pick volumes, in metres at instance scale 1. See PickSource in pick.js:
// these are per-SPECIES capsules for naming things, not collision hulls, and
// they are sized to be easy to aim at rather than to be tight.
//
// The radii come from what the banks actually build -- a tree crown runs 3 to
// 6 m across, a fern about 1 m, a cap-and-stem mushroom 20 cm -- rounded toward
// the generous side. The rises are the drawn height of the tallest variant in
// each bank, so a capsule covers a trunk from root to crown rather than
// stopping at chest height, which is where a naive radius-only volume would
// leave everything above unnameable.
//
// Grass and litter are absent on purpose. Litter is centimetre-scale debris
// nobody is going to name, and grass is not a model with variants at all -- it
// is a strip texture, so there is no id to print.
// These are TEMPLATES: `bindCursorPicks` copies each one and fills in the
// scatter, because one label does not always mean one scatter to walk.
const CURSOR_PICKS = [
  { label: 'mushroom', idKey: 'variantAt', radius: 0.18, rise: 0.3 },
  { label: 'fern', idKey: 'variantAt', radius: 0.6, rise: 1.2 },
  { label: 'deadwood', idKey: 'variantAt', radius: 0.9, rise: 1.5 },
  { label: 'bones', idKey: 'variantAt', radius: 1.5, rise: 1.0 },
  // No radius/rise: a rock's pick volume is its own measured footprint and
  // height, which `RockBed.pickSizeAt` reads straight off the bank shape and
  // scales per instance. No `idKey` either -- there is one boulder in the world,
  // so there is no variant array to index; the bed's name is the readout.
  { label: 'rock' },
  // Nor here, and for a sharper version of the same reason: a tree is a thin
  // trunk under a wide crown, so it is TWO pick volumes and `bindCursorPicks`
  // expands this one entry into both. The constants that used to be here were a
  // 3 m radius column 26 m tall, which is the crown's width applied all the way
  // to the ground -- see `Trees.pickTrunkAt` for what that cost.
  { label: 'tree', idKey: 'variantAt' },
]

/**
 * The list `pickProp` actually walks, built by `bindCursorPicks`. It is not
 * `CURSOR_PICKS` because ROCKS ARE SIX SCATTERS AND NOT ONE: `Rocks` is a
 * facade over six `RockBed`s, and every array pickProp needs -- tiles, instX,
 * instScale -- lives on a bed. So the rock template expands into one bound
 * source per bed and the array is longer than the table above.
 */
let boundPicks = null

/** Filled once the scatters exist; nearest-first, so the cheap sources prune for the dear ones. */
function bindCursorPicks() {
  const bySys = { mushroom: mushrooms, fern: ferns, deadwood: deadwood, bones: bones, rock: rocks, tree: trees }
  boundPicks = []
  for (const p of CURSOR_PICKS) {
    const sys = bySys[p.label]
    if (!sys) {
      // Some presentation-only scatters have no pick source, so leave them out
      // of the cursor list as well.
      continue
    }
    if (p.label === 'rock') {
      // One source per BED. `Rocks` is a facade and owns none of the arrays
      // pickProp walks; the beds do. Binding the facade is what made rocks
      // unnameable, and pickProp now throws rather than skipping it in silence.
      //
      // Every rock in the world is the same boulder, so the only thing a readout
      // can usefully say is which BED put this one here -- which is the answer to
      // "why is that one 12 m across", the question actually being asked.
      for (const bed of rocks.beds) {
        boundPicks.push({
          ...p,
          sys: bed,
          nameAt: (s) => `boulder (${s.cfg.name})`,
          sizeAt: (s, id, out) => s.pickSizeAt(id, out),
        })
      }
      continue
    }
    if (p.label === 'tree') {
      // Two volumes, one prop. Both carry the same label and the same nameAt,
      // so whichever the ray enters first the readout says the same thing --
      // pickProp shares one `bestT` across sources, so the nearer of the two
      // wins exactly as if they were one shape.
      const nameAt = (s, id) => s.nameAt(id)
      boundPicks.push({ ...p, sys, nameAt, sizeAt: (s, id, out) => s.pickTrunkAt(id, out) })
      boundPicks.push({ ...p, sys, nameAt, sizeAt: (s, id, out) => s.pickCrownAt(id, out) })
      continue
    }
    // A generated prop's bank names its variants, so the readout says "stump" rather than "0".
    if (p.label === 'deadwood' || p.label === 'bones') {
      boundPicks.push({ ...p, sys, nameAt: (s, id) => s.bank.variants[s.variantAt[id]].name })
      continue
    }
    boundPicks.push({ ...p, sys })
  }
}

// What is under the cursor: the range to the ground, and the prop in front of
// it if there is one.
//
// THE RANGE IS GROUND, and only ground. The march in pick.js walks the height
// FIELD, which is the exact surface rather than whatever LOD the streamer has
// meshed there -- so the number does not jump when a chunk swaps tier.
// Raycasting the prop batches for a range instead would be both far more
// expensive at this rate and WRONG for the far tiers, whose cards are spun into
// place by a vertex shader that a CPU-side raycast knows nothing about.
//
// THE PROP IS A NAME, and only a name. pickProp walks the scatters' instance
// arrays against a cylinder or two per instance; it is there so that "that tree
// needs to be shorter" can be said as "tree oak-2 needs to be shorter", about a
// tree that can then be loaded in /gen-tree. The ground range is
// its ceiling, so a hill in front of a tree hides the tree, but nothing else
// occludes: point through a near trunk at a far rock and you get the trunk,
// which is the answer wanted anyway.
//
// Called at the menu's 4 Hz. One march is a few hundred heightAt calls at the
// step schedule in pick.js, which is the same order as one frame of scatter
// placement and a quarter-second apart; the prop pass is a few tens of
// thousands of multiply-adds on top.
const cursorOut = { dist: null, at: null, label: null, variant: null }
function cursorPick() {
  cursorOut.dist = null
  cursorOut.at = null
  cursorOut.label = null
  cursorOut.variant = null
  if (!cursorNdc.seen) return cursorOut

  const { origin, dir } = screenRay(camera, cursorNdc.x, cursorNdc.y)
  const hit = raymarchGround(height, origin, dir)
  if (hit) {
    cursorOut.dist = Math.hypot(hit.x - origin.x, hit.y - origin.y, hit.z - origin.z)
    // WHERE, not just how far. A range alone cannot be typed into a probe script
    // or compared against a heightmap sample, and every placement question
    // ("why is there nothing HERE") is asked about a world position.
    cursorOut.at = hit
  }

  // Infinity rather than the ground range when the ray reaches the horizon:
  // there is no hill to hide behind, so every prop along it is fair game.
  if (boundPicks === null) throw new Error('cursorPick ran before bindCursorPicks')
  const prop = pickProp(boundPicks, origin, dir, cursorOut.dist === null ? Infinity : cursorOut.dist)
  if (prop) {
    cursorOut.label = prop.label
    // The PRINTABLE id, not the raw index. For rocks it is the bed that placed
    // it; for trees `species-size`; for the scatters whose variant array indexes
    // their bank in order it is still the integer.
    cursorOut.variant = prop.name
  }
  return cursorOut
}

function tick() {
  // A frame that threw once throws every frame, and the frame loop has no
  // catch of its own -- so without this the overlay's first stack is replaced
  // sixty times a second by the same one. See reportRuntimeError.
  if (fatalError) return

  const now = performance.now()
  const raw = now - last
  last = now
  spikes.begin(now, raw)
  // Clamp dt so a tab-switch or a GC pause cannot teleport her across a valley.
  const dt = Math.min(0.1, raw / 1000)
  fadeStep(dt * 1000)
  if (vitalsHud) stepHud(dt)
  spikes.lap('hud')

  acc += raw
  frames++
  if (frames >= 30) {
    avgMs = acc / frames
    frames = 0
    acc = 0
  }

  // Advance past EVERY bucket the gap covers, clearing each. Stepping only one
  // would let a session that was backgrounded for a minute carry five seconds of
  // stale frames back into the window; a gap longer than the whole window
  // empties it outright rather than spinning the loop a hundred times.
  if (now - fpsBucketAt >= FPS_BUCKET_MS * FPS_BUCKETS) {
    fpsSum.fill(0)
    fpsCount.fill(0)
    fpsWorst.fill(0)
    fpsBucketAt = now
  } else {
    while (now - fpsBucketAt >= FPS_BUCKET_MS) {
      fpsBucketAt += FPS_BUCKET_MS
      fpsBucket = (fpsBucket + 1) % FPS_BUCKETS
      fpsSum[fpsBucket] = 0
      fpsCount[fpsBucket] = 0
      fpsWorst[fpsBucket] = 0
    }
  }
  fpsSum[fpsBucket] += raw
  fpsCount[fpsBucket]++
  if (raw > fpsWorst[fpsBucket]) fpsWorst[fpsBucket] = raw
  let winMs = 0
  let winN = 0
  let winWorst = 0
  for (let i = 0; i < FPS_BUCKETS; i++) {
    winMs += fpsSum[i]
    winN += fpsCount[i]
    if (fpsWorst[i] > winWorst) winWorst = fpsWorst[i]
  }
  avgMs5 = winN > 0 ? winMs / winN : 0
  worstMs5 = winWorst

  if (!ready) return
  spikes.lap('fps')

  readInput(dt)
  spikes.lap('input')

  // THE CURRENT, applied BEFORE the mover rather than after it. Everything that
  // keeps her out of the ground and inside the world runs in player.update, and
  // a push added afterwards would be a push it never saw -- 70 cm is enough to
  // put her inside a bank. Added first, the drift is just somewhere she is, and
  // if the clamp refuses part of it the refusal is absorbed into her own path
  // instead of fighting the next frame's difference.
  //
  // `submerged` is last frame's answer, because applySubmersion runs later in
  // this one. A frame of lag on a 2.5 s ease is not a thing that can be seen.
  // Not in a cave: the drift moves the rig with no wall test, and a sump's walls are within its reach.
  swayStrength = THREE.MathUtils.clamp(swayStrength + (submerged && cave === null ? dt : -dt) / CURRENT.ease, 0, 1)
  currentDrift(now / 1000, swayStrength, swayWant)
  player.rig.position.x += swayWant.x - swayApplied.x
  player.rig.position.z += swayWant.z - swayApplied.z
  swayApplied.copy(swayWant)

  // The boats move before she does, so the one under her carries her and the
  // mover's step is then hers alone; where her feet came to rest in it is read after.
  if (boats) boats.update(dt, now)
  stepVitals(dt, now)
  portalFrom.copy(player.originPosition())
  if (cave !== null) cave.walk.hintY = portalFrom.y
  if (!vitalsHold()) {
    // On a strider's back the sticks nudge it and it carries her, in place of her own walk; a flight takes her off it.
    if (wildStriders && wildStriders.riding && (player.travel || player.flying)) wildStriders.letGo()
    if (wildStriders && wildStriders.riding) {
      if (moveInput.ride) wildStriders.ride(dt, moveInput.ride, player)
      else wildStriders.sit(dt, player)
    } else {
      if (climb !== null) climb.rope(dt, moveInput)
      if (climb !== null && player.th === walk && !renderer.xr.isPresenting) {
        const yaw = player.headYaw()
        climb.desk(dt, moveInput, Math.sin(yaw), Math.cos(yaw))
      }
      player.update(dt, moveInput)
    }
    bodyPush.update(dt, player.standY !== null && !player.travel && !player.flying && !player.swimming && !player.held && !(boats && boats.aboard) && !(wildStriders && wildStriders.riding))
    if (!effects.floating) harm(fallDamage(player.fell), `a fall of ${player.fell.toFixed(1)} m`)
    // Feet on a palisade's points: they hurt, and she topples off to one side or the other.
    const o = player.originPosition()
    if (palisades !== null && player.th === walk && !player.flying && !player.swimming && player.standY !== null && palisades.onWallTop(o.x, o.z, player.standY, wallAcross)) {
      harm(WALL_TOP.harm, 'palisade points')
      const side = Math.random() < 0.5 ? -1 : 1
      player.shove(wallAcross.x * side * WALL_TOP.shove, wallAcross.z * side * WALL_TOP.shove)
    }
    if (palisades !== null && player.th === walk && palisades.labyrinths.nearness(o.x, o.z, 0, drumsHere) && drumsHere.middle) drumsStilled.add(`${drumsHere.s.rx},${drumsHere.s.rz}`)
    mazeTick(dt, o)
  }
  stepKnock()
  if (boats) {
    boats.settle()
    // Entering or leaving VR lets go of the tiller.
    if (boats.helm !== null && (boats.helm === 'desk') === renderer.xr.isPresenting) boats.letGo()
    if (boats.helm === 'desk') boats.steerToward(player.headYaw(), dt)
    else if (boats.helm !== null) boats.steer(gripAt(boats.helm))
  }
  portalTest()
  spikes.lap('player')
  // A mouth she stepped into has just torn the room down under this frame.
  if (!ready) return
  if (obstacleWire !== null) obstacleWire.update(cave !== null ? cave.walk : walk, player.originPosition(), herScale(), now)

  updateQuestPanel(dt)

  // The clock the prop LOD cross-dissolves run on, and the only per-frame cost
  // any of them has. Set BEFORE the scatters update, so the sweep that retires
  // finished fades and the shader that draws them read the same instant. It
  // wraps at 1024 s inside setPropClock -- see the packing note in material.js.
  setPropClock(now / 1000)
  // Baked creature clips play on this clock in the shader; a layer whose step(dt) differs re-anchors (baked-puppet.js BakedAction).
  advanceBakedClock(dt)
  // Teleporting in the headset cuts every LOD and rim change instead of dissolving it (material.js setDissolves). Flight is continuous, so it keeps them.
  setDissolves(!(renderer.xr.isPresenting && questToggles.teleport && !player.flying))
  // THE BLADE BED CARRIES ITS OWN CLOCK, and it is not uPropClock. Every other
  // wind material snaps its frequency to a whole number of cycles per 1024 s so
  // the wrap above is invisible (windFreq in material.js); a blade's rate is a
  // uniform the previewer slides, so that snap is unavailable to it and a
  // wrapped clock would step the whole meadow every 17 minutes. Unwrapped
  // seconds instead, and the bed is the only thing reading them.
  if (grass && grass.style === 'blades') grass.material.userData.uniforms.uTime.value = now / 1000

  player.headPosition(headTmp)
  setHeadEye(headTmp.x, headTmp.y, headTmp.z)
  stepMarionetteTrial(dt)
  const [pose, poseHands] = currentPose()
  const boatNet = boats ? boats.netState() : null
  const foot = laid !== null ? laid.top : player.originPosition().y
  netplay.lying = laid === null ? null : laid.yaw
  netplay.sendPose(pose, poseHands, now, boatNet, foot)
  // The mirror frame turns and slides in the plane only, so her feet are told to the double at their own height, as to a peer.
  if (questToggles.mirror) peerAvatars.mirror({ id: 'double', pose: mirroredPose(pose), hands: poseHands, avatar: netplay.avatar, scale: herScale(), foot, aboard: boatNet?.aboard })
  netplay.update(now)
  spikes.lap('net')
  // WHAT SHE HOLDS IS A LURE to the fish, the frogs, the wildlife, the dragons
  // and a house's residents, each choosing what it wants from the list (hands.js
  // lures): where the hand nodes are this frame, ahead of hands.update, which
  // only moves the items to them.
  lures.length = 0
  hands.lures(lures)
  if (cave === null && !indoors) stepOverworld(dt, now)
  // In a leafkin house the village goes on without her (~1 ms a second), so its own come home and go out (Residents.sync).
  else if (indoors && !indoors.town && villagers) stepAnimal('leafkin', () => villagers.settle(clock.seconds, dt))
  // In a town's house the town goes on without her too, so its folk come home and go out (TownResidents.sync).
  else if (indoors && indoors.town && townsfolk && questToggles.townsfolk) townsfolk.stepInside(clock.seconds, player.originPosition(), lures, dt)
  if (brawls && questToggles.townsfolk) brawls.update(clock.seconds, dt)
  if (handovers && questToggles.townsfolk) handovers.update(lures, clock.seconds, dt, player.originPosition(), cave !== null || effects.dreaper)
  if (beastGifts) beastGifts.update(lures, clock.seconds, dt)
  // After the townsfolk and villagers, whose chatter of this frame it voices; in a house she talks with its residents, and in a cave it only ends her conversation.
  if (conversations) {
    player.headPosition(talkHead)
    camera.getWorldDirection(talkGaze)
    talkGaze.y = 0
    talkGaze.normalize()
    conversations.update(dt, { seconds: clock.seconds, head: talkHead, gaze: talkGaze, scale: herScale(), hour: clock.hour, trusts: villagers ? trustsHer : () => true, indoors: cave !== null, room: indoors ? indoors.talk : null, dreaded: effects.dreaper, ate: townsfolk ? townsfolk.drainAte(ateTmp.splice(0)) : ateTmp, handed: handovers ? handovers.drain(handedTmp.splice(0)) : handedTmp })
  }
  stepEating(dt)
  stepSize()
  // After the layers, so a creature let go of this frame is stepped by its own layer next frame from where the hand left it.
  placeDeskHand()
  const hostEye = handsHead()
  caveHost.update(cave !== null && caveBuild ? caveBuild.plan : null, hostEye, Math.min(hostEye.y, player.originPosition().y), netplay.id, peerHeadsNow(), CAVE_OY, clock.seconds, HAND_KEYS.some((key) => hands.holding(key) !== null && hands.holding(key).kind === 'sword'))
  if (cave === null) stepChimeskinks(dt, now / 1000)
  else cavePart('chimeskinks', () => stepChimeskinks(dt, now / 1000), () => chimeskinks.setCave(null))
  if (cave !== null) cavePart('rumpuses', () => stepRumpuses(dt, now / 1000), () => rumpuses.setCave(null))
  hands.update(dt, handsHead())
  placeHeld()
  refillGun()
  carveByHand()
  carveByDesk()
  sendCarving()
  gunWindows.update(hands)
  shotFlash.update(dt, headTmp)
  drainFlares()
  drainBursts()
  drainFeeds()
  syncTrust()
  layLoot()
  flares.update(dt, renderer.getDrawingBufferSize(flarePx).y)
  sparks.update(dt, flarePx.y)
  visions.update(dt, flarePx.y)
  updateFire(dt)
  // Last frame's cuts, wherever they landed (singe.js landed): the blade rings, buzzes in each hand that holds one, and rests.
  if (landed.n !== slashesRung) {
    slashesRung = landed.n
    bladeRest = SWORD.every
    for (const key of HAND_KEYS) if (hands.holding(key)?.kind === 'sword') questPulse(key, 1, 120)
    if (ambience) sound.play(`slash${1 + Math.floor(Math.random() * 3)}`, { bus: 'near', rate: THREE.MathUtils.randFloat(0.95, 1.05), gain: 0.8 })
  }
  updateBlades(dt)
  updatePicks(dt)
  if (christmas !== null) christmas.update(dt, { eye: headTmp, feet: player.originPosition(), ...christmasHand })
  // After the hands, so what this frame took or let go leaves for the relay this frame; the peers' copies are placed at the bodies' wrists as rendered last frame.
  handsNet.update()
  stepArchery(dt)
  // After the wildlife, so the anchor an animal owes this frame leaves this frame, and a peer's anchor lands before the animal's next step.
  creatureNet.update()
  if (hands && !reviving) landSpoils()
  spikes.lap('hands+net')

  // Wall-clock time, anchored by the relay when there is one, so every headset
  // in the room reads the same hour off Date.now() with nothing sent per frame.
  if (netplay.time) clock.sync(netplay.time)
  clock.tick()
  askRoomHour()
  // Held in a local because the world probe wants it too: the capture is taken
  // in air even while she is under, and putting the air back for that one face
  // means restating this hour's palette. See airHook.
  const state = clock.state()
  // A wreath she is inside is culled, and the air thickens in its place (§10). Under a roof there is no cloud and no weather.
  if (currentRoom.village || indoors || cave || inCastle) { state.cover = 0; state.precip = 0 }
  if (wreaths) wreaths.visible = questToggles.wreaths && !currentRoom.village
  if (wreaths && wreaths.visible) {
    state.hazeDensity *= wreaths.hazeGain(headTmp)
    wreaths.update(headTmp, state)
  }
  dayness = daynessOf(state)
  // The lamps light after dark on the room's clock; their flicker is real time, this frame's glow into the lighting and the huts' windows.
  if (lamps) {
    lamps.update((now / 1000) % 1024, dayness, headTmp)
    lighting.uniforms.uLampGlow.value.copy(lamps.glow)
    roomProps.setGlow(lamps.breath)
  }
  if (indoors) indoors.view.update((now / 1000) % 1024, dayness, headTmp)
  if (!inCastle) roomLight.step(dt, indoors ? indoors.view : null, headTmp)
  if (indoors) {
    if (!indoors.town) houseHost.update(indoors.within, player.originPosition(), netplay.id, peerHeadsNow(), clock.seconds)
    indoors.residents.sync(indoors.town ? townInside(indoors.town.t, indoors.town.i) : new Map(villagers.all.filter((c) => c.home === villagers.graph.doorNodes[indoors.e.k] && c.state === 'inside').map((c) => [c.id, c])))
    indoors.residents.update(dt, roomLight.tint, player.originPosition(), lures, trustsHer)
  }
  applySky(state, headTmp, now / 1000)
  if (christmas !== null) christmas.draw(clock.seconds, headTmp, { glow: [0, 2, 4].map((k) => flameFlicker(now / 1000, k)), sky: skyOnSmall(), torches: smokers() })
  // Snow above the line, rain below, sleet across it (§10); after applySky, which is where this frame's `submerged` is decided, and none under water.
  precip.update(dt, headTmp, state, height.snowLineAt(headTmp.x, headTmp.z), submerged)
  updateAmbience(dt, state)
  spikes.lap('sky+ambience')

  if (now - lastPanelAt >= 250) {
    lastPanelAt = now
    updateQuestStats()
  }

  // BEFORE the main render, and that ordering is load-bearing: both probes bind
  // a render target and toggle renderer.xr off to get their own camera looked
  // through. See sky-probe.js.
  spikes.lap('menu stats')
  const liveCubes = questToggles.reflections && !questToggles.bakedWater && cave === null && !indoors
  if (liveCubes) probe.update(renderer, scene, headTmp, dt, aurora.mesh.visible)
  // `waterY` is the surface she is at or nearest to, written by applySubmersion
  // earlier this same frame. It is a FLOOR on how low the capture may sit, not
  // the answer -- see WORLD_PROBE.duck, which is what stops a lake shore
  // capturing from inside the bank. `dt` drives the cross-fade and nothing else.
  // The air hook on every frame: the linear ramp ends are wanted for every
  // capture, wet or dry, and the hook itself decides whether there is murk to lift.
  airHook.state = state
  if (liveCubes && inCastle === null) worldProbe.update(renderer, scene, headTmp, waterY, dt, airHook, camera.getWorldDirection(probeLook))
  if (inCastle !== null) stepInCastle()
  if (questToggles.reflections && inCastle !== null) castles.reflect(renderer, scene, headTmp, dt, camera.getWorldDirection(probeLook))
  if (cave !== null) stepCave(headTmp, now / 1000)
  else if (indoors) stepIndoors()
  drawArchery()
  // After the roofs above have hidden what is outside them: a hidden owner's flames are not drawn.
  flamePool.gather(now / 1000)
  spikes.lap('probes')

  // frameBody renders the scene after tick() -- a renderer.render here would be
  // a second render of the same frame.
}

/** The overworld's layers and creatures, each frame above ground. Underground they are frozen as they stand: kept in memory, neither stepped nor tracked (stepCave hides them). */
/** Her eyes' metres over the ground within `reach`, for the build budget's creature tiles. */
const eyeOverGround = (reach) => eyeLift(height, headTmp.x, headTmp.y, headTmp.z, reach)
function stepOverworld(dt, now) {
  // Altitude and gaze both feed the split rule: y makes the range term 3D and
  // yaw is what stops two thirds of the slot pool going to terrain behind her.
  if (questToggles.terrain || questToggles.terrainWire) {
    terrain.update({ x: headTmp.x, y: headTmp.y, z: headTmp.z, yaw: player.headYaw() })
    terrainWire.update()
  }
  spikes.lap('terrain')
  // Rocks first, and it is the same hard ordering the construction has: the tree,
  // fern, grass and litter scatters all ask the stone where it is before they
  // place anything, so a tile of stone has to be grown before the tile of wood
  // over it.
  //
  // A LAYER TOGGLE HALTS THE SCATTER, it does not merely hide the batch. The
  // hidden-but-stepping version cost 2.4 ms a frame in `rocks` alone at 1000 m/s
  // (headless, desktop node -- a Quest 2 core is several times slower) against
  // 0.65 ms standing, spent on a layer the panel said was off, which made the
  // panel unable to answer the one question it exists for. The stale-anchor consequence is
  // real and accepted: with rocks frozen and trees on, wood placed in ground you
  // fly into afterwards does not know about stone that was never grown there, so
  // trees may sit where a boulder would have pushed them. That is invisible while
  // the boulder is, and an ablation panel that cannot ablate is worth less than an
  // exact one.
  if (questToggles.boulders) {
    rocks.update(headTmp.x, headTmp.y, headTmp.z)
    // After the rocks: a mouth follows its boulder's residency.
    if (entrances) entrances.update(headTmp.x, headTmp.y, headTmp.z)
    if (caveMouths) caveMouths.update(headTmp.x, headTmp.y, headTmp.z)
    if (boulders) boulders.update(headTmp.x, headTmp.y, headTmp.z)
  }
  spikes.lap('rocks')
  // The gathering place's rung and its flame's flicker: not under any toggle, the fire is the village's one light that never goes out.
  if (hearth) hearth.update(headTmp.x, headTmp.y, headTmp.z, (now / 1000) % 1024)
  if (towns && questToggles.towns) {
    towns.update(headTmp.x, headTmp.z)
    towns.setGlow(lampNight(), (now / 1000) % 1024)
  }
  spikes.lap('towns')
  if (signposts) signposts.update(headTmp)
  spikes.lap('signposts')
  if (bridges) bridges.update(headTmp)
  if (palisades) palisades.update(headTmp, fireNow())
  if (castles) castles.update(headTmp, fireNow(), lampNight(), dayness)
  // Before the castle's folk, who are tinted by it.
  if (inCastle) roomLight.step(dt, castles, headTmp)
  if (townsfolk && questToggles.townsfolk) {
    dreadTmp.length = dragonTmp.length = 0
    if (dragons) for (const d of dragons.bodies(dragonTmp)) if (d.fell === null) dreadTmp.push(d)
    for (const d of dreapersNow(headTmp)) dreadTmp.push(d)
    townsfolk.update(player.originPosition(), headTmp, clock.seconds, dt, (now / 1000) % 1024, lures, dreadTmp, herTorches)
  }
  if (sheets) sheets.update(townsfolk && questToggles.townsfolk ? townsfolk.shown : [], dayness)
  spikes.lap('townsfolk')
  if (questToggles.trees) {
    trees.update(headTmp.x, headTmp.y, headTmp.z)
  }
  spikes.lap('trees')
  if (questToggles.ferns) {
    ferns.update(headTmp.x, headTmp.y, headTmp.z)
    carrots.update(headTmp.x, headTmp.y, headTmp.z)
  }
  pumpkins.update(headTmp.x, headTmp.y, headTmp.z)
  spikes.lap('ferns')
  if (questToggles.grass) grass.update(headTmp.x, headTmp.y, headTmp.z)
  spikes.lap('grass')
  // Three layers on one `litter` row, hidden AND frozen together -- see the row's
  // own note for why they share a button. Cheap per frame standing still, which is
  // what "the cheapest layers in the world" was measured at; all three are tiled
  // ground scatters, so at flight speed they churn their whole footprint like
  // every other one and the row has to be able to take that away.
  if (questToggles.litter) {
    litter.update(headTmp.x, headTmp.y, headTmp.z)
    spikes.lap('pebbles')
    // After rocks, as in construction: a clump follows the anchors, so it wants them stepped first.
    mushrooms.update(headTmp.x, headTmp.y, headTmp.z)
    spikes.lap('mushrooms')
    deadwood.update(headTmp.x, headTmp.y, headTmp.z)
    spikes.lap('deadwood')
    sticks.update(headTmp.x, headTmp.y, headTmp.z)
    bones.update(headTmp.x, headTmp.y, headTmp.z)
    spikes.lap('sticks+bones')
  }
  buildScheduler.run(headTmp.x, headTmp.z, eyeOverGround)
  spikes.lap('builds')
  // The rowboats sit on the water row: moored where they were placed, so this
  // is the rim sweep and the mesh-to-card step alone.
  if (questToggles.water) rowboats.update(headTmp.x, headTmp.y, headTmp.z)
  spikes.lap('litter')
  // The animals are simulations as well as scatters, so they take dt. Each is
  // frozen with its row, and all of them with the `animals` row.
  //
  // WHAT IS UNDER THE SURFACE IS ONLY DRAWN FROM UNDER IT. The water is nearly
  // opaque from above (WATER.clarity), so with her head in the air every fish
  // and every sunk crab is triangles and a step spent on something nobody can
  // see. The fish pool still FOLLOWS her along the shore -- retiring, seeding,
  // no fish stepped, one frame in fish.js FOLLOW_EVERY -- so the lake is stocked
  // the moment she dives; a sunk crab simply pauses on its stone. `submerged` is last frame's answer (see
  // applySubmersion), one frame late on the dive and the surfacing, which the
  // eye cannot tell from the splash.
  //
  // Each is timed through stepAnimal, which the trace windows record per layer:
  // ten-odd layers behind one switch is exactly the shape where a guess at
  // which one costs what is worthless.
  const fishShown = animalOn('fish') && submerged
  fish.batch.visible = fishShown
  // The fish and the frogs run on the room's clock (creature-sync.md): every client has each one in the same place.
  camera.getWorldDirection(herLook)
  her.update(headTmp.x, headTmp.z, herLook.x, herLook.z, clock.seconds)
  stepAnimal('fish', () => {
    if (fishShown) fish.update(headTmp.x, headTmp.y, headTmp.z, clock.seconds, lures)
    else fish.follow(headTmp.x, headTmp.y, headTmp.z)
    fishLeap.update(dt, headTmp, submerged)
  })
  fishLeap.group.visible = animalOn('fish')
  seaweed.place(headTmp.x, headTmp.z, now / 1000)
  // The frogs hunt the hobs too, and are seen to by the villagers holding them (render/villagers.js claims), last frame's.
  stepAnimal('frogs', () => {
    frogLures.length = 0
    frogLures.push(...lures)
    if (hobs) hobs.lures(frogLures)
    frogs.petters = pettersNow()
    frogs.update(headTmp.x, headTmp.y, headTmp.z, clock.seconds, frogLures, villagers ? villagers.claims : undefined, peerHeadsNow())
  })
  stepAnimal('crabs', () => crabs.update(headTmp.x, headTmp.y, headTmp.z, clock.seconds, submerged, lures, peerHeadsNow()))
  // The butterflies run on the room's clock too, and the chain they fly reads the night off it at the second each rest ends, not off this frame.
  stepAnimal('butterflies', () => butterflies.update(headTmp.x, headTmp.y, headTmp.z, clock.seconds))
  // The grasshoppers run on the room's clock too, and read the night off it themselves at a segment's turn; the scalar is only for a world with no clock.
  stepAnimal('grasshoppers', () => grasshoppers.update(headTmp.x, headTmp.y, headTmp.z, clock.seconds, dayness))
  // The fireflies exist only after dark, off the same scalar.
  stepAnimal('fireflies', () => fireflies.update(headTmp.x, headTmp.y, headTmp.z, dt, dayness))
  // The spiders flee a whole body, so they take her feet too -- the rig's, under her head -- and the peers' bodies beside hers, so a spider bolts from whoever walks up to it and both clients watch it go. Laid in a bed in the headset the rig is turned about her head, its origin beside or above it, so her body is her head alone.
  stepAnimal('spiders', () => spiders.update(headTmp.x, headTmp.y, headTmp.z, clock.seconds, laid !== null ? headTmp.y : player.originPosition().y, skeletons.scarers(peerHeadsNow())))
  // The wildlife runs on the room's clock (sim/score.js), last frame's reading, the same on every client; its night rest reads the clock's dayness at the planned hour, not this frame's.
  wildlife.blades = blades
  wildlife.foes = dragons ? dragons.grounded(dragonFoes) : dragonFoes
  if (dragons && townsfolk) for (const d of dragons.byKey.values()) if (d.fell === null) dragonSights.see('dragon', d.x, d.z, townsfolk.towns, TALK_DRAGON_M, clock.seconds)
  wildlife.swimming = player.swimming
  wildlife.indoors = indoors !== null || inCastle !== null
  wildlife.petters = pettersNow()
  ambush.group.visible = cave === null
  if (cave === null) ambush.follow(headTmp.x, headTmp.z, clock.seconds)
  ambush.update(dt, headTmp, clock.seconds)
  // It is always night underground.
  if (wildlife) SKIN_GLOW.now.value = SKIN_GLOW.night * (wildlife.cave === null ? lampNight() : 1)
  marionettes.begin()
  stepAnimal('wildlife', () => wildlife.update(headTmp.x, headTmp.y, headTmp.z, clock.seconds, lures, herTorches))
  if (wildStriders) { wildStriders.blades = blades; wildStriders.petters = pettersNow() }
  if (wildStriders) stepAnimal('wildlife', () => wildStriders.update(dt, headTmp, player.originPosition(), lures, clock.seconds, peerHeadsNow(), herTorches))
  // A lit jack-o'-lantern in her hand puts the giants and yetis to flight.
  const herLantern = HAND_KEYS.some((key) => holdsLantern(key) && hands.holding(key).lit)
  snowmen.glow = herLantern
  snowmen.sword = HAND_KEYS.some((key) => hands.holding(key)?.kind === 'sword')
  snowmen.lures = lures
  snowmen.feed = (lure) => hands.eatLure(lure, 'yeti')
  snowmen.dreads.length = 0
  if (boneDrakes && cave === null) boneDrakes.awake(snowmen.dreads)
  snowmen.blades = blades
  // The snowmen run on the room's clock too, live on her head or a peer's relayed one (creature-sync.md).
  stepAnimal('snowmen', () => snowmen.update(headTmp.x, headTmp.y, headTmp.z, clock.seconds, peerHeadsNow(), dt))
  skeletons.blades = blades
  timeAnimal('skeletons', () => skeletons.update(dt, clock.seconds, player.originPosition(), headTmp))
  timeAnimal('wisps', () => {
    const places = conversations === null ? [] : wispPlaces(conversations.world.hideouts, placeKey, (key) => boneFriends.has(key))
    wisps.update(dt, clock.seconds, player.originPosition(), { dayness, outdoors: cave === null && inCastle === null && indoors === null, places, heightAt: (x, z) => walk.heightAt(x, z) })
  })
  timeAnimal('castleGhost', () => {
    const quest = inCastle !== null && castleGhost.at !== null && conversations !== null ? conversations.ghostOf(inCastle.site.id) : null
    castleGhost.update(dt, clock.seconds, headTmp, quest !== null && conversations.haunt(quest, castleGhost.at, headTmp, GHOST.near * herScale(), () => castleGhost.whisper(clock.seconds)))
  })
  if (runePanel !== null) runePanel.keep(headTmp, herScale())
  if (ambience && inCastle !== null) {
    if (wardHum === null) wardHum = new WardHum(sound)
    wardHum.update(castles.nearShutWard(headTmp))
  }
  if (castleFolk) timeAnimal('castleFolk', () => {
    castleFolk.update(dt, clock.seconds, headTmp, inCastle === null ? null : inCastle.site, inCastle === null ? 0 : inCastle.stone.oy, lampNight(), fireNow())
    if (conversations !== null) for (const b of castleFolk.barks(headTmp, FOLK.near * herScale(), clock.seconds, (id) => conversations.met(id))) {
      const told = b.who === 'maid' ? maidSays(castleFolk.cast.lay, conversations.ghostOf(inCastle.site.id) !== null, loot.taken(place('k', castleKey(inCastle.site)), DUNGEON_BITS.unlocked), b.tier, b.kept) : null
      if (b.moment !== null) conversations.bark(b.mind, told === null ? b.moment : told.moment, b.mouth, headTmp)
      if (told !== null) conversations.say('Kitchen maid', told.text, b.feet)
    }
    if (conversations !== null) for (const e of castleFolk.gifts(clock.seconds, conversations.idle())) {
      if (e.type === 'end') items.unlay(place('k', castleKey(e.site)), e.bit)
      else {
        items.lay(place('k', castleKey(e.site)), e.bit, e.kind, e.at.x, e.at.y, e.at.z)
        conversations.say(e.mind.name, e.text, e.mouth)
        conversations.bark(e.mind, 'give.thanks', e.mouth, headTmp)
      }
    }
  })
  if (giants) {
    giants.dread = HAND_KEYS.some((key) => hands.holding(key)?.kind === 'spider') || herLantern
    giants.glow = herLantern
    stepAnimal('snowmen', () => giants.update(headTmp.x, headTmp.y, headTmp.z, clock.seconds, peerHeadsNow(), dt, lures, feedGiant))
    if (blades.length > 0) giants.cut(blades, clock.seconds)
    for (const b of giants.drainBlows()) harm(b.hp, 'the green giant', { x: b.x, z: b.z })
  }
  if (brawls) brawls.cut(blades)
  // The bone drakes of the overworld, or of her cave, where it is always night. Indoors her eye wakes none.
  if (boneDrakes) {
    stepAnimal('wildlife', () => {
      boneDrakes.setWorld(cave === null ? drakeWorld : caveBuild.drakes)
      boneDrakes.update(dt, clock.seconds, cave !== null || (inCastle === null && indoors === null) ? headTmp : null, cave === null ? dayness : 0, { lures, feed: feedBoneDrake })
    })
  }
  // The leafkin is startled by her feet (peers at them, she small: sized above) and steps on the room's clock (sim/score.js), last frame's reading.
  if (leafkin) stepAnimal('leafkin', () => leafkin.update(player.originPosition(), headTmp, clock.seconds, dt))
  // The villagers likewise, under the leafkin's row.
  if (villagers) stepAnimal('leafkin', () => {
    frogChases.length = 0
    frogs.chasers(frogChases)
    villagers.update(player.originPosition(), headTmp, clock.seconds, dt, frogChases, lures, trustsHer)
    hobs.update(headTmp, clock.seconds, dt, frogChases)
  })
  // After the wildlife, whose stags the dragons hunt this same frame; the roosts first, because a dragon lives where its roost is resident. The dragons run on the room's clock (sim/score.js), last frame's reading, the same on every client.
  if (dragons) stepAnimal('dragons', () => {
    roosts.update(headTmp.x, headTmp.y, headTmp.z)
    dragons.update(headTmp.x, headTmp.y, headTmp.z, clock.seconds, lures, dragonQuarry())
    dragons.cut(blades, clock.seconds)
    for (const f of dragons.slain()) dropGems(f)
  })
  // After the dragons, whose kills are wildlife too.
  if (wildlife) marionettes.mark(wildlife.batch)
  spikes.lap('animals')
}

// HER HANDS AND WHAT THEY HOLD (her hand meshes, hands.js `over`, and the flare gun's window on it) are `heldLayer`, one layer, so a
// hilt runs through her fist and her fingers wrap a shield's bar whichever pass draws them (AGENTS.md "Held things"). With the menu
// closed it is in the scene, so the world hides it like anything else. With the menu or a "Drop?" dial open it moves to `overlay`, drawn here
// after the frame with the depth cleared, so neither (they have no depth) covers it; the pass runs only then.
// The overlay's lights are this frame's sun and sky copied, and the scene's own fog, so the pool materials keep the one program.
const heldLayer = new THREE.Group()
heldLayer.name = 'v2-held'
scene.add(heldLayer)
worldProbe.exclude(heldLayer)
const overlay = new THREE.Scene()
overlay.fog = scene.fog
const overSun = new THREE.DirectionalLight()
const overHemi = new THREE.HemisphereLight()
overlay.add(overSun, overHemi)
const gunWindows = new GunWindows(heldLayer, HAND_KEYS)
// How many coins or gems she has in each hand, while the menu is open.
const heldCounts = new HeldCounts(heldLayer, HAND_KEYS, { canvasOf: questCanvasTexture, paint: (ctx, w, h, n) => paintQuestTag(ctx, w, h, String(n), 40), upload: uploadQuestTexture })
const shotFlash = new ShotFlash(scene)
worldProbe.exclude(shotFlash.mesh)
const flarePx = new THREE.Vector2()
/** Before the frame, after hands.update: her hands seated on their grips and, with what they hold, into the world, or over it while the menu or a drop dial is open. */
const heldTurn = new THREE.Quaternion(), fistTurn = new THREE.Matrix4(), fistMove = new THREE.Vector3()
function placeHeld() {
  if (hands.over.parent !== heldLayer) heldLayer.add(hands.over)
  if (chimeskinks.held.parent !== heldLayer) heldLayer.add(chimeskinks.held)
  for (const [xrHand, hand] of questHands) {
    if (hand.parent !== heldLayer) heldLayer.add(hand)
    hand.visible = xrHand.connected
    xrHand.grip.updateWorldMatrix(true, false)
    // ownHand mirrors the left hand in its scale, which a matrix posed by hand must carry.
    hand.matrix.makeScale(hand.scale.x, hand.scale.y, hand.scale.z).premultiply(xrHand.grip.matrixWorld)
    const stuck = hands.stuckBy(xrHand.key)
    if (stuck !== null) hand.matrix.premultiply(stuck)
    if (boats !== null && boats.helm === xrHand.key) hand.matrix.premultiply(fistTurn.makeTranslation(boats.fistShift(gripAt(xrHand.key), fistMove)))
    hand.matrixWorldNeedsUpdate = true
  }
  heldCounts.update(hands, questPanelGroup.visible, SMALL, camera.getWorldQuaternion(heldTurn), herScale())
  const parent = questPanelGroup.visible || dropDials.showing ? overlay : scene
  if (heldLayer.parent !== parent) parent.add(heldLayer)
  mushrooms.pool.place(cave === null ? null : caveBuild.room, parent === overlay)
  showMushrooms()
  archeryPools.raised = parent === overlay
}
function renderOverlay() {
  if (!hands || heldLayer.parent !== overlay) return
  if (!hands.over.children.some((m) => m.count > 0) && !xrHands.some((h) => questHands.get(h).visible)) return
  overSun.position.copy(sun.position); overSun.color.copy(sun.color); overSun.intensity = sun.intensity
  overHemi.color.copy(hemi.color); overHemi.groundColor.copy(hemi.groundColor); overHemi.intensity = hemi.intensity
  const autoClear = renderer.autoClear
  renderer.autoClear = false
  renderer.clearDepth()
  renderer.render(overlay, camera)
  renderer.autoClear = autoClear
}

// The frame: the world's tick, the main pass, then the books on it. The books read renderer.info straight after the main pass, so it
// is that pass and not the last offscreen one -- see mainRender. The overlay pass goes after the copy.
frameBody = () => {
  cpuTime.tickAt = performance.now()
  tick()
  cpuTime.tickEnd = performance.now()
  renderer.render(scene, camera)
  spikes.lap('render')
  bankCpuTime()
  gpuTimer.poll()
  mainRender.triangles = renderer.info.render.triangles
  mainRender.calls = renderer.info.render.calls
  perfTraceFrame.jsMs = cpuTime.tickEnd - cpuTime.tickAt
  perfTraceFrame.renderMs = performance.now() - cpuTime.tickEnd
  perfTraceFrame.calls = mainRender.calls
  perfTraceFrame.tris = mainRender.triangles
  const sent = uploads.take()
  perfTraceFrame.uploadCalls = sent.calls
  perfTraceFrame.uploadBytes = sent.bytes
  perfTrace.frame(perfTraceFrame)
  recordTrace.frame(perfTraceFrame)
  ambientTrace.frame(perfTraceFrame)
  for (const part of Object.values(perfTraceFrame.parts)) for (const k in part) part[k] = 0
  renderOverlay()
  spikes.end()
}

renderer.xr.addEventListener('sessionstart', () => {
  if (ready) setFlying(false)
})

// In XR three writes the headset pose over the camera's local transform at every render, and puts the fov and zoom back when the
// session ends; the desktop pose (eyeHeight, and whatever the drag-look left in its rotation) is put back here.
const desktopRotation = new THREE.Euler()
renderer.xr.addEventListener('sessionstart', () => {
  desktopRotation.copy(camera.rotation)
})
renderer.xr.addEventListener('sessionend', () => {
  eyeLevel.reset()
  camera.position.set(0, LOCOMOTION.eyeHeight, 0)
  camera.rotation.copy(desktopRotation)
  fitCanvas()
})

setupMark('module rest')
bootWorld().catch(reportRuntimeError)

})().catch(bootFail)
