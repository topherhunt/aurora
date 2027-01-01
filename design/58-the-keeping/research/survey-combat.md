# Aurora combat survey (read from code, 2027-01-01)

Paths are under `src/v2/` unless they start otherwise. Nothing was run: no build, checks, game or headset. Builds on `design/54-the-game/research/creatures-combat-items.md` (pre-archery) and `design/57-archery.md`.

## 1. What fights today

Player: 100 HP, fixed, no regen (`vitals.js`). Every hit goes through `harm(n, why, from)` (`main.js:1420-1436`): `effects.guard` multiplier, then the shield if the blow has a source point, then screen flash and thud. No controller haptic on being hurt or blocking.

### Hurts her

| source | trigger | HP | tell | reach | counter |
|---|---|---|---|---|---|
| town/castle guard-class (guard, shieldmaiden, jarlsthane, battlemage) | she hurts one, or one within 20 m with line of sight sees a fighter hurt | 10 | draw and yell 0.8 s, then arm raise; lands 0.62 s into a 1.1 s strike, then 0.8 s rest (`render/brawls.js:17,277-296`) | starts at 1.2 m, hits within 1.8 m (times size) | step back, shield, run 30 m, 3 hits |
| green giant | labyrinth, quarter-circle notice 10 m | 25 | threaten clip, blow at half swing (`render/giants.js:39-43,782`) | 2.2 m (+0.5), not through walls | shield, step back; arrow or sword makes it flee |
| dragon bite | spots her near or from the air | 30 | charge, chomp (`render/dragons.js:279,1496`) | 5 m | hit flinches it and can cut the chomp short, shield, 150 HP |
| dragon fire | stops mid-charge | 20 | breathes (`render/dragon-fire.js:20`) | 10 m, 8 s rest | distance, shield |
| frost / town strider | maddened | 10 | charge then lunge at 0.66 s (`render/wild-striders.js:31-32,726`) | close range | shield, dodge |
| stag, fox, hare | maddened by chanterelle; or hunts her when shrunken | 5; 10 to 20 | run at her (`render/wildlife.js:299,307,1869`) | 0.7 body lengths | shield (hunt only), grow, torch |
| rumpus (cave) | its own temper | 5 / 4 | headbutt / snap (`render/rumpuses.js:71-72`, `main.js:6815`) | short | shield |
| crab, spider, fish | she is shrunken (fish gulp kills) | 10 a bite a second (`render/crabs.js:175`, `spiders.js:228`, `fish.js:163`) | approach | body length | grow |
| flame, fall, palisade, ward, poison food | contact | 5; 5 per m over 4 m; 30; 10; varies | none | -- | avoid; no shield (no `from`) |

The only humanoid that attacks unprovoked is the green giant (a tinted yeti body in labyrinths). The only human-sized, human-rigged enemy is a provoked townsperson. Skeletons, snowmen, dreapers and lithians never strike (dreapers scream and stalk).

### She can hurt

Sword cut 20 points on 100 HP things; torch 10 per second of contact, applied only by wildlife, frost striders and town striders; arrow `share = (draw - 0.3) / 0.7` of one sword cut (`archery.js` `damageOf`, `arrow-targets.js:111`).

| target | effective hits (sword or full arrow) | defeat |
|---|---|---|
| stag, fox, hare, frost strider | 5 (torch: 10 s) | tips over, corpse |
| snowman | 5 | dies, not respawned this session (`render/snowmen.js:763-800`) |
| dragon | 15 (HP 150) | dies |
| cave spider | HP 5/10/20 | dies; run per client |
| person | 3 hits; any arrow over 30% draw counts 1 | falls, "I yield", up after 40 s (`brawls.js:121-124,246`) |
| skeleton | 1 | collapses to a pile 2.5 to 4.5 s, rises (`render/skeletons.js:463-495`) |
| giant, chimeskink, rumpus, dreaper | no kill | flees / reacts |
| lithian, bone drake | none (stone to arrows) | -- |
| players | none | arrow stops |

Flares make dreapers cower. The pickaxe only mines. There is no enemy HP bar, XP, level, loot from combat, or damage type.

## 2. Reusing brawls.js

### What blocks it

- It spawns nothing. It poses bodies other layers own: `folk.shown`, `folk.inside.all`, `castle.drawn()` (`brawls.js:63-72`). It sets `c.brawl` and the owner draws it (`townsfolk.js:2411`, `town-residents.js:453`, `castle-folk.js:600`).
- Identity is `fedKey`; voice, body, trade and "fights" come from `TRADES`/`TOWNSFOLK`, with fighter meaning role `guard` (`brawls.js:76-82`). Hit red flash and scare go through `folk.struck`.
- `place()` is null in caves (`main.js:7818-7822`) and `creaturesHere()` drops people there (`main.js:2981-2985`). It cannot run in a cave today.
- Weapon is hardcoded to the sword (`brawls.js:409-425`), from the Hands carrier pool capped at `CARRIERS` 16, shared with other carriers.
- A fighter exists only once hurt. No patrol, guard, sleep or noticing. Hit memory expires after 60 s; beaten people rise after 40 s. Nothing persists.
- Chase: house uses the resident navgrid; castle and outdoors steer straight (`_stepTo`). Afterwards only castle/`kf` people retrace their trail; others snap back to their routine (`_home`, `brawls.js:445-450`).
- Strike is a distance and height test at one instant: no facing arc, no wall test, no player-weapon test. The strike cannot be interrupted except by going down.
- Sword damage to people applies only to ones already fighting (`cut`, `brawls.js:217-224`); you start a fight with an arrow.
- Authority is per fighter: the client of the player it is after decides blows (`by === null`), others ease to its anchor (`bw:` wire, `brawls.js:481-505`).

### Smallest honest "foes" layer

One new layer owning its bodies, its own `makePuppet` pool, and a data row: `{ site, id, spawns[], rig, skin, weapon, shield, hits, reach, damage, clips, notice, leash, state: guard|patrol|sleep, loot, respawnS }`.

Extract from brawls into a shared combat brain over a small body interface (position, heading, height, puppet, wrist/elbow bones, `moveToward`, `pose(clip)`): `_chase` (draw/charge/strike timing), `_stepTo`/`_face`/`_open`, `_down`/`_lie` (fall, fallen, rise), `_arm` (parameterised by weapon kind), `_pose`, `pending`/`apply` anchors, voice cries. Brawls then becomes one host of that brain. `arm-clips.js` `folkClips` already makes strike/charge/fall for the two human rigs at load.

Wire in: a new KINDS letter in `arrow-targets.js` (copy `h`), both branches of `creaturesHere()`, the `cut(blades)` call, `strike -> harm(n, why, at)` so shields work, marionette species for far rungs, and a review of `singe` if torches should count.

| missing | difficulty | note |
|---|---|---|
| data rows, HP per foe, weapon kind, heavier/lighter attacks | easy | timing constants are already one object |
| loot on defeat | easy | `hands.toss` drops are used by rumpuses (`main.js:6814`); it must be rolled deterministically or by the authority |
| flinch | easy to medium | `recoil` clip exists, brawls never plays it; needs a state that cancels a wind-up |
| noticing / stealth | medium | precedents: snowman half-disc 10 m, giant quarter-circle 10 m; `sees()` already exists. No crouch or noise model found |
| guard, patrol, sleep | medium | `sleep`, `lie`, `sit`, `walk` clips exist. Must follow a shared score or host anchors from the first commit (AGENTS.md netplay rule) |
| spacing and attack tokens | medium to hard | nothing exists. Cheap if all foes after one player are decided by that client; hard when a group splits across players |
| blocking (foe's) and parry | hard | needs weapon-direction contact; the sword has no swept volume and no contact feedback |
| castle and cave pathing | hard | no nav for outsiders in castles; steering was built for short town chases |
| staying dead across sessions | medium | nothing in brawls or snowmen persists; I did not audit the relay store for a reusable room-state record |

Caves: doable but separate work. Use `render/cave-host.js` (lowest netplay id decides every creature, anchors each second), the cave walk/route code, and `oy` offsets. Whether `_stepTo` works on the cave walk is unverified. Castles: `place()` already says `castle` and brawls works there on castle cast, so a foes layer can too, with steering as the weak point.

## 3. Sword and shield feel

- Register (`main.js:3445-3465`): each frame, if either blade end moved faster than 3 m/s since last frame, 5 points along the blade are tested against a cylinder of radius half the creature's size (`singe.js:13-19`). No sweep between frames (a fast thin cut can tunnel), no edge direction.
- Rate: one cut per creature per 1 s (`recut`) and a global 1 s blade rest after any landed cut (`main.js:10430-10436`). So at most one cut a second, total, against any number of foes.
- Feedback: 120 ms full haptic in each sword hand and a slash sound, one frame late; red flash on the target. No hit-stop, no deflection, no resistance: the blade passes through bodies. No damage from thrust speed versus slash.
- Shield (`main.js:3520-3527`, `singe.js:33-36`): 90% off if the shield is within 60 degrees of the attacker's bearing from her head. Horizontal bearing only: shield height, facing and timing do not matter. Clang sound, no haptic. No timed block. The sword cannot block or parry.
- Desktop: no sword swing and no active block. Left mouse holds to draw the bow (`main.js:4143`). A shield held in the `desk` hand does count passively, since `HAND_KEYS` includes `desk` (`main.js:4992`). Desktop combat is effectively bow only. A held sword can only cut if she turns or moves the view fast enough to push it past 3 m/s (not tried).

## 4. Humanoid animation

Clips in the shipped GLBs (parsed; all 2000-triangle class, human-male-a 24 joints, no finger joints). Sources: `tools/creatures/anim/clips/human/<name>.json`.

- All five rigs: beckon, cower, eat, gather, idle-sit, idle, lie, recoil, ride-idle, ride, run-carry, run, sit, sleep, talk-gesture, talk-nod, talk-point, talk-shrug, threaten, walk, wave (21).
- human-male-a, human-female-a: + heave. abominable-snowman (33 joints): + munch, offer. bone-friend (24): + beg, jig, joy, kneel, rise, take. leafkin (32): the 21 only.
- Made at load, not in GLBs (`render/arm-clips.js`): townsfolk get strike, take, munch, charge, fall, fallen, rise; leafkin get take, munch, boast, offer; yeti gets take, feed.

There is no attack, block, stagger, dodge, death, bow-draw or weapon-ready clip. `strike` is the idle with one shoulder and elbow keyed (`arm-clips.js:8-9`); `charge` is run with the sword arm frozen up; `fall`/`rise` are spliced from sit, lie and sleep.

Why it looks poor, from the code: (1) the default baked puppet cuts between clips, no crossfade and no foot IK (`render/baked-puppet.js:5-6`); (2) clips are stored at 5, 10, 15 or 30 fps, the coarsest within a 2.5% tolerance, linearly blended between rows (`:19-21`); (3) combat motion is arm-only over a standing idle, so no weight shift, hips or step; (4) one strike, no variation, no hit reaction; (5) all motion is hand-keyed JSON or a synthesized gait, run on a skeleton with no fingers; (6) feet slide if move speed departs from the gait speed (inference). The older skinned `Puppet` does crossfade (0.25 s, `render/puppet.js:512,611-630`) and foot IK, but mode is global (`setPuppetMode`) and costs a draw per body.

### Authoring a clip today

1. Hand-write `clips/human/<name>.json` (keyframes of named handles: root, spine, head, arms, legs; the vocabulary is documented in `tools/creatures/anim/pose.mjs`). Manual. `cast` can restrict rigs; otherwise it lands on all five bipeds.
2. `node tools/creatures/anim/build.mjs <id> <clip> --sheet` per rig; eyeball the contact sheet. Scripted build, manual review.
3. `node tools/creatures/ship-biped.mjs <id>` writes the public GLB (it requires step 2 for every clip). Scripted.
4. Add the name to the using layer's clip list and code that plays it. Manual.
5. `node tools/marionettes/bake.mjs <id>` or the far rung throws on the unknown clip (`render/far-bodies.js:63-65`). Scripted; needs headless Chrome on the GPU; `scripts/check-marionettes.mjs` catches staleness.
6. VAT bake happens at load in the client. Automatic.

So about half is scripted; the craft (1, 2, 4) is manual.

### Redo, cheapest first

1. Code only: play `recoil` on hit; cancel the strike; align move speed to gait; randomise strike timing.
2. New JSON clips: weapon-ready stance, two or three full-body strikes, block, stagger, death. Use `pose.mjs` `flow` and `hit` keys. Needs a marionette re-bake.
3. Crossfade in the baked shader (second clip/row/weight per instance, two fetch sets per vertex during a blend). Vertex cost unmeasured.
4. Nearest one or two opponents as skinned `Puppet` (per-body choice, code to write), buying crossfade and IK for a draw each.
5. Mocap: no import path exists. I found no BVH or FBX animation importer; `tripo.mjs` retarget has no key. `tools/creatures/mixamo-rig.mjs:111` has a Quaternius-to-Mixamo bone map (human GLBs use Quaternius names: Pelvis, Shoulder.L, Wrist.R) so a retarget converter writing `anim-<clip>.glb` is the natural seam. It is new code, plus licence and cleanup work.

## 5. Skins and new bodies

- New skin on a human mesh: one look in `tools/creatures/human-skins/looks.json`, a paid restyle (`make-skin.mjs`, about $0.02 to $0.07 per the earlier survey), a 512 px master, `pack.mjs` into a 256 px strip layer, and a `TRADES` entry (module throws unless each trade is worn by one mesh and has a height, `layers/trades.js`). About 20 KB of download per layer (strips are 173 and 196 KB for 9 and 10 layers), about 341 KB GPU per layer uncompressed with mips (computed). Zero extra draws: skin is a per-instance array layer (`setSkins`). Marionette coats need a re-bake. A foes layer could own a separate strip instead of adding trades. Skins and per-instance hue are exclusive; tint is available.
- New rig: image, TRELLIS.2, remesh, LOD tiers, rig, clips, ship (design/27), about $0.03 to $0.20 spend plus the manual rigging and review. Existing biped GLBs are 0.57 to 0.72 MB with 17 to 76 KB textures. Costs a draw per look per tier per eye (not per wearer), its own VAT texture (24 bytes per bone per row: a 24-joint rig at about 1,000 rows is about 0.6 MB, my estimate; 4096-row cap), a marionette species, voices. Human-shaped rigs reuse the human clip JSON.
- Helmet, hood, antlers, mask, cloak on a bone: yes, one draw per prop kind, not per wearer. Precedent: `render/skeletons.js:152,866-870` keeps an InstancedMesh of eyes posed from the `Head` bone on the CPU (`_at`, `:446-450`); baked bones give readable `matrixWorld`, which is also how brawls places swords. Costs: a CPU matrix per wearer per frame, two draw calls (one per eye) at about 0.054 ms render CPU each (ledger), nothing on the far marionette unless baked in, and AGENTS.md says ask before adding a draw. A rigid cloak will clip and look stiff; better painted into the skin or modelled into a body tier (which is a new mesh and batch). Anything held goes in `heldLayer`.

## 6. How many at once

Measured:
- Quest 2, standing still, village, latest traces: 13.4 to 14.1 ms a frame against 12.5; main thread needs to shed 1.3 to 1.7 ms to vsync (`_notes/perf-ledger.md` NEXT). Newer optimisations are built but untraced, predicted to recover about 1 ms.
- Townsfolk layer in a village: 2 to 3 ms frame cost and 16 to 21 upload calls in October batteries (ledger lines 79, 155); census `update()` 0.44 ms recently.
- Draw: render is about 1.0 ms + 0.054 ms per draw call, and one mesh is two calls (one per eye).
- 100 far marionettes: +0.2 to +0.5 ms.
- Walking is 23 to 29 ms (pre-current-trees). Caves about 60 fps (memory note) / about 50 in the last cave ambients in the ledger.

Not measured: any fight, brawls cost, bow plus fight (design/57 leaves it unjudged), per-humanoid marginal cost, skinned versus baked near bodies, cave humanoids.

Guess: 3 to 5 active fighters of one or two rigs on screen is a safe design number, with at most 6 to 8 bodies in an encounter counting sleepers or far ones. Same-rig foes share draws, so variety (distinct rigs) costs more than headcount. Carriers cap at 16 weapons. Plan a perf spike (6 brawlers in a castle on the headset) before committing encounter sizes.

## Implications for a campaign

Combat today is a reaction system, not a combat system: one strike, no defence for either side beyond a bearing-only shield, 1 cut per second, no progression, no persistence, and few things that start a fight (green giant, dragon, rumpus, maddened or hunting animals). A 50 hour combat-centric campaign needs, before content: a foes layer, a sword feel pass (sweep, haptics, block/parry, hit-stop substitute), a humanoid clip set with blending, player progression and damage model, persistence of cleared sites, and desktop melee if desktop matters.
