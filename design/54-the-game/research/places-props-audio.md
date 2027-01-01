# Places, props, atmosphere, audio, asset costs, rigging -- what the quest game can be built from

Read-only survey, 2026-12-22. Nothing was built, run or generated; no gate or build was run. Line numbers are from the working tree on that date. "Not verified" items are listed at the end of each section and in section 8.

## 1. Places she can enter

World placement is `public/world-v4/plan.json` (placed by `src/v4/places.js`): 15 towns, 8 castles, 8 dragon roosts, 20 caves, 20 labyrinths, 20 leafkin villages, 16 roads, 68 paths, 43 lakes, 8 ranges, one spawn with a boat. `public/world-v4/summits.json` has 28 summits.

| Place | How made | Size and contents | What varies | Light | Lacks as a quest dungeon |
|---|---|---|---|---|---|
| Town (design/32; `src/v2/layers/towns.js`, `render/towns.js`) | seeded layout | 8-25 buildings (inn, longhouse, cottage, hut) round a 5 m clearing with campfire and stools; 19 trades (`layers/trades.js:3`), 10-13 folk on 2 meshes (10 male, 9 female skins); smithy, farms, inn, potion master, strider rails | layout, trades, wealth | day/night, lit windows, hearths | no market stalls; cast capped at 19 faces |
| Town house interior (design/38; `src/v2/rooms/town-interior.js` `rollTownInterior`, `render/town-interior.js`) | pure seeded roll | rooms, hearth, stairs, upper floor, 13 cellars leading to caves (design/39 §2) | plan, wealth (design/40), shop | hearth and candles | no locks, no quest slots |
| Leafkin village (design/30, 36; `rooms/village.js`, `render/house-exterior.js`) | houses generated live from seed | 20 hidden glades inside boulders; she is shrunk; 1 m leafkin; lamps, fire clearing, stream and lake | house seeds | lamps, fire | no enemies, doors or puzzles |
| Castle (design/44, 46; `src/v2/castles/{layout,shell,furnish,dungeon,wards,glow}.js`) | 8 seeds, built in a worker | curtain walls, towers, keep, gatehouse, hall, lookout with chest; 28-45 rooms on 4 m cells; dungeon maze at 1 m grid with a locked door and key, flooded rooms, chest; up to 10 rune wards (3-rune codes from floating runebooks, wrong code costs 10 HP); ghost hints; 10 or more resident folk; progress persists in loot-ledger bits | layout, room kits (`furnish.js` KIT/EXTRAS), garrison | torches, braziers, chandeliers (`furnish.js` FLAMES) | **closest to a dungeon already**: has key, door, ward locks, reward. No monsters, boss room, switches; barred doors are impassable |
| Cave (design/39; `src/v2/caves/{graph,build,field,props,regions,mesh,worker}.js`) | `planCave({seed, entries})` to graph, field, props, lights | 20 mouths, each its own system, at least 306 m apart, plus cellar doors; mouth/junction/chamber/cavern nodes; walk/drop/sump edges; great cavern 60-200 m; rivers, sumps, rockfall chokes; 7 region palettes with pillar, arch, giant mushroom, colonnade, ruin blocks (`caves/props.js` ~260-422); ore and gem veins; spiders, dreapers, lithians, chimeskinks, rumpus, bone drakes; chalk marks synced | seed, region | pitch dark, torch, baked glow | no doors, keys, switches or boss room. Deterministic, so an authored variant means directing `graph.js` (named nodes, forced great cavern, a set-piece in it). Full mesh streams for 90-170 s |
| Labyrinth (design/41; `layers/labyrinths.js`, `render/palisades.js`, `scaffold-parts.js`, `giants.js`) | polar-grid rings of 4 m palisade | 20 sites, outer radius 16-26 m, one entrance, altar plinth with coin, gem and beacon, lookout ladders, half have a scaffold tower with nets, pits, rope; spike hazards (30 HP); time clock ejects; drum music stops on reaching the middle; 3 green giants (one 5 m that hunts, two 2.5 m shy, feedable) | rings, scaffold | open sky | no keys or doors. The 5 m giant is a ready mini-boss; the altar is a ready relic plinth |
| Dragon roosts | `render/roosts.js` | 8 sites with `egg-dragon` eggs; azure dragon fights, breathes fire | | sky | a ready boss arena |

**Directing the generators.** Castle, cave, town and village are all pure functions of a seed (and a kind list), so a special variant is: pick the seed in `plan.json` or add a per-site `variant` field that the generator branches on (castle: force room roles, extra KIT entries, a throne or altar room; cave: forced great cavern plus placed props; labyrinth: forced scaffold and a larger middle). One authored variant of an existing generator is far cheaper than a new place type. It must be derived from the plan or shared quest state so every client builds the same thing.

Not verified: design/36 and 30 read partially; design/45, 48 only previewed; the boss-relevant behaviour of bone drakes and rumpus not read.

## 2. Prop and structure kit

**Zero-asset-cost, procedural, already in the runtime** (best source for story sets):
- Castle furnishings (`src/v2/castles/furnish.js`): throne, altar, banner, tapestry, chest, shelf, chair, barrel, sacks, weapon rack, shields, armour stand, anvil, grindstone, bunk, four-poster, wardrobe, desk, map table, cot, workbench, woodpile, carpet, rug, chandelier, well, cart, trough, training dummy and post, chains, bones, cage, straw, casks; flames: brazier, hearth, oven, cauldron, forge, sconce, candles, altar, torch.
- Castle shell pieces (walls, towers, gatehouse, stairs, spiral) for ruins and towers.
- Palisades, posts, gate torches (`render/palisades.js`): barricades, stockades, camps.
- Scaffold parts (`render/scaffold-parts.js`): ladders, decks, nets, rope: siege works, watch posts, rope crossings.
- Signpost cairns (`render/signposts.js`): standing stones and waymarkers with a change of geometry. Stone bridge (`render/bridges.js`, `src/bridges/`). Hanging gems and baubles (`render/ornaments.js`). Lamps, hearths, stools, sleighs, wreaths.
- Cave formations: pillar, arch, column, colonnade, giant mushroom, ruin blocks, stalagmites.
- Rocks and deadwood pools (`Rocks.stones`, `Deadwood.placedLogs`): stone circles, barrows, cairns at no new draw (AGENTS.md draw rule).
- Building kit (`src/buildings/`, design/19): Nordic log, thatch, timber, stone; hut/cottage/longhouse/inn (`plan.js:40-61`).

**Shipped generated meshes** (`public/gen-props/`, 3.5 MB total): bridge-stone, carrot, cave-mouth, egg-dragon, flaregun, flint, hand, house-leafkin, lamp-post-leafkin, log-fallen, rowboat-viking, skeleton-deer, skull-elk, sleigh, storage-chest, stump-rotting; items: beehive, bog-iron, candle, coin, diamond, firestone, flare-charges, jade, knife, lodestone, pickaxe, rimesilver, ruby, sapphire, shield, sword, wreath (10 skins). Built-in-code items: bauble, pine bough, iron key (`src/v2/items.js:13`).

**On disk but apparently not placed by the v2 game** (no name match in `src/v2`, `src/v4`, `plan.json`; a name grep, so indirect loads could be missed):
- `public/props/` (2.6 MB, Blender-built CC placeholder pack): cabin_chalet_snowy, cabin_timberbound, cabin_small_wooden, watchtower (9.5 m), windmill (12 m), gen_pine/oak/aspen/ash/bush/grass, logs, ferns. Loaded by the benches and `props-original.js`; the "watchtower" hits in v2 are the word, not this asset. A tower and a windmill are free story landmarks, but their style is older and needs an eye.
- Work folders never shipped: mushroom-agaric/bolete/honey/tuft, snag-standing (images only, no mesh); creature work for fjord-raven, greylag-goose, hedge-songbird, reed-pike and per-trade villager meshes (superseded by the two human meshes). `roost-dragon` is in `tools/props/gen/prop-roster.mjs` (~341) with no build.

**Missing for a quest game** (no statue, shrine, obelisk, standing stone, tent or barricade found by grep in `src/v2`): a hero statue, a standing stone with a glow slot, a shrine or altar stone, a sealed great door, a lever or pressure plate, a tent and banner for camps, one or two relic items, a few weapon meshes (bow, axe, spear/staff).

## 3. Atmosphere levers

| Lever | Code | Can a script set it today? | Same for all players? |
|---|---|---|---|
| Time of day | `WorldClock` `src/clock.js:693`; `skip()` :746, `sync()` :739; `netplay.sendClock`/`sendSkip` (`main.js:1167, 1841, 7945`) | Yes, by moving the room clock | Yes, relayed |
| Weather | cover is a pure function of the room clock (design/10); `coverAt` returns `this.weather` when set (`clock.js:780`) | A fixed override exists but `cycleWeather` (`main.js:7956`) is a debug menu, this client only | Natural weather yes; an override only if every client applies the same value from shared state. Needs a small API with a fade |
| Fog | `FogExp2` `main.js:739`, density driven per frame (~8097); overcast up to 0.0042 (240 m) | Easy local multiplier | Only if derived from shared state |
| Aurora | `SkyAurora` `render/aurora.js`; `setPattern(i)` :117, -1 = auto; 4 patterns: quiet arc, active bands, substorm breakup, full storm (`src/aurora-lab/world-drive.js:125-128`) | Yes, `setPattern`. It is a sky effect on the northern horizon, not anchored to a place; still gated by night and cloud cover (strength falls with (1-cover)^2) | Auto is clock-derived. A story pin must be set by each client from shared quest state. "Aurora over the shrine at midnight" also needs night (move clock) and clear sky (weather override) |
| Music | `src/v2/audio/music.js`, `POOLS` :32, `poolFor` :69 | No API to force a track. Adding a pool (`boss`, `shrine`) plus one branch in `poolFor` is small; `check-music.mjs` pins pools to folders | Room owner leads the song over the wire for players in the same pool |
| Ambience | `audio/ambience.js` rule-based loops and one-shots; `ward-hum.js`; cave bed; wind rises with cover | Add rules keyed on quest state | Local by nature; positional sources follow synced state |
| Fire | `fire.js`, `wildfire.js`, `render/dragon-fire.js` (BREATH :20); design/37 | Flames can be placed; wildfire spread exists | Not verified |
| Silence | labyrinth drums already stop at the middle (`drumsStilled`, saved) | Yes, the pattern to copy for a reveal | |

Not verified: design/37 (fire) not read; whether rain/snow can be forced independently of cover (precipitation is `smoothstep(0.70, 0.85, cover)`, so forcing cover forces it).

## 4. Audio

**Music** (`public/music`, 177 MB, 40 mp3 tracks, ~157 kbps, streamed per song): castle-day 3 (14M), castle-night 2 (8.5M), caverns 6 (22M), climbing 3 (13M, never chosen by `poolFor`: free for a story moment), forest-day 6 (22M), forest-night 5 (29M), human-town-day 3 (14M), human-town-night 2 (8.8M), leafkin-glade 5 (18M), snow-day 3 (13M), snow-night 1 (11M), underwater 1 (4.5M). Choice: underwater, cave, aloft over 40 m is silent, castle, glade, town, snow or forest by day/night; 180-360 s silence between songs, level 0.25, 10 s fade. File tags show at least 13 tracks were made with Suno and 17 carry album tags ("Home Beyond the Vale", "Mirror Moors", "Salt and Copper", "The Ship Awaits"); no generation script or cost is recorded in the repo.

**Sound effects** (`public/sounds`, ~5 MB without voice): action (eat, extinguish), ambience (4 campfire, 5 cave, magic resonance, violin), deer, fox, frog, hob-weevil, bees, birds (crow, eagle, hawk, owl, 6 songbirds, woodpecker), door, chest open/close, chimeskink 11, shield-clang 3, sword-slash 3, cricket, dragon 4, dreaper 5, wood drop, spellcast, magic unlock, zoom, footsteps (human, animal, large, spider), ghost whisper, thud, lithian 2, 6 screams, leafkin 9, yeti drums, rockslide 2, rumpus 4, skeleton 7, sled 2, strider 4, tree fall, ui 4, underwater 2, water 4, rain, wind 2, chop. Engine caps 24 voices at once (`sound-engine.js:54`). Missing for combat: bow, arrow hit, enemy hurt/death for most enemies, block variants, level-up and quest stingers.

**Voice packs** (`public/sounds/voice`, 38 MB): man, woman, boy, girl, gossip-man, gossip-woman, leafkin (mp3 + json each) and `moments.json`. Lines are generic by design (no names, places or numbers in clip text: handoff note step 3), so story-specific spoken lines need new recordings; gossip is assembled from cut pieces (design/53).

## 5. Asset pipelines, real costs and yields

### Concept art (OpenRouter, `tools/characters/openrouter.mjs`)
Logged per-image cost across 68 asset work folders: Nano Banana 2 (project default) mean $0.0675 (32 logged); FLUX 3.1 $0.0165 (25); FLUX Klein $0.014 (128, since removed). Candidates per asset: median 2, mean 3.8 (includes rejected runs and older models). Hard creatures: chimeskink 18, lithian 24, rumpus 29. Manual step: pick the candidate on the bench; the user vets.

### Meshes (TRELLIS.2 on Runware, `tools/creatures/trellis.mjs`, `runware.mjs`)
Nine Runware meshes with a recorded price: $0.008-0.127, median $0.02 (design/27 quotes $0.01-0.13, design/29 ~$0.03 for props). The dense 300k request the pipeline wants adds about $0.01 (design/43:85). Mesh tries: median 1, mean 1.7 (that mean includes the older Tripo folders).

Manual steps for a creature (design/27 "New meshes come from TRELLIS.2", design/43): sealed remesh (8-30 s, peaks 1-2.2 GB) and adaptive tier (~10 s), a hand-written or walk-the-mesh `rig-<id>.mjs` (the main labour: no recorded time), `node tools/creatures/anim/build.mjs <id>`, `ship-<id>.mjs`, `tools/models/batch.mjs`. Props: meshed in pocket-game, `adaptive_lod.py` (a few seconds), `npm run props:ship`; no rig.

Runtime size per asset (measured from shipped GLBs): rigged creature 0.3-1.25 MB at 900-8400 tris (typical 3750, mostly animation data); small frogs/crabs 5-45 KB; props and items 8-268 KB; item tiers 500 tris/256 px (sword, shield) or 300/128 (knife). Texture cap 512 px, creatures ship at 256, tiny ones 128 (design/27:34).

### Sound effects (ElevenLabs sound-generation, `tools/sfx/generate.mjs`)
10 credits per second (:14); `spend.jsonl` has 44 calls, 422 credits, mean ~10 credits per effect; 4 of 40 ids were redone. At the Starter plan's $6 for 30k credits that is about $0.002 per effect. **Licence trap**: the voice handoff note says free-plan output is non-commercial and cannot ship, and says no money had been spent as of 2026-10-08. Whether the account the SFX used is paid is not verified; if not, budget $6 for one month of Starter. Effects ship trimmed, loudness-normalised, mono 64 kbps (roughly 8 KB per second).

### Speech (ElevenLabs v4 through OpenRouter, `tools/voice/{tts,gossip,eleven-v4}.mjs`)
About $0.20 per 100 lines (`_notes/conversation-and-quests.md:30`), about $0.002 a line; the whole gossip set cost about $0.75 (design/53:99). Voices: George (man) and Alice (woman) with a Scottish accent tag; boy and girl are derived free with Praat/playback rate; leafkin is the user's own recordings. OpenRouter's voice list is fixed (no designed voices), so a distinct villain or oracle voice means another stock voice plus an EQ/reverb/pitch treatment. Manual steps: add to `atoms.js`, run `--yes`, `pack.mjs`, listen.

### Music
Suno, outside the repo; cost not recorded, not expected to come from the $20. OpenRouter music models were not checked.

### What $20 buys
Unit costs with realistic retries:

| Item | Basis | Each |
|---|---|---|
| Static prop (Nano Banana 2) | 3-4 images + 1-2 meshes | $0.25-0.35 (FLUX 3.1: ~$0.10) |
| New rigged creature | 4-8 images + 2 meshes | $0.35-0.70; a stubborn one $1.50-2 |
| Recolour or skin of an existing mesh | 1-2 repaints (human skins logged 3 calls, $0.21) | $0.07-0.15 |
| Small FLUX skin (wreath, logged 10 calls, $0.225) | 1 call | $0.023 |
| Sound effect | 1-2 tries | under $0.005 (plus $6 if a paid month is needed) |
| Spoken line, per voice | | $0.002 |

One plausible plan: 8 new creatures or bosses $5; 25 props, weapons and set-pieces $7; 10 skins or armour recolours $1; 1,000 spoken lines $2; 100 effects $0.50 (or $6 with a subscription); concept-only art for user review $2; reserve $2.50. If the $6 subscription is needed, take it from the reserve, speech and props. Money is not the binding limit; rigging, attack/death clips, review time and draw calls are.

## 6. Rigging and animation in house

**Rigs** (`tools/creatures/anim/clips/`, one folder per body plan): human, quadruped, bird, insect, spider, crab, frog, lizard, dragon, bone-drake, lithian, rumpus. Bone names follow Mixamo (`mixamo-rig.mjs`), so a Mixamo clip can play by name if ever wanted.

**Shipped clips** (parsed from the GLBs):
- human-male-a, human-female-a, leafkin, abominable-snowman, bone-friend: ~23-27 each (idle, walk, run, run-carry, sit, idle-sit, sleep, lie, eat, gather, beckon, wave, cower, recoil, threaten, talk x4, ride x2; heave on humans; munch/offer on yeti; beg, jig, joy, kneel, rise, take on bone-friend).
- quadrupeds (red fox, snow hare, moor stag): idle, walk, trot, run, bound, hop, alert, dig, eat x3, sit, lie, **dead**, 3 pet clips each.
- azure dragon: includes breathe-fire, flinch, 6 deaths, takeoff, land, fly, glide.
- strider: attack, peck, curl etc. spider: walk, run, idle, alert, eat, rest. lithian: stomp, growl, settle/wake. rumpus: headbutt, snap, grab, death, shriek. chimeskink: flinch. bone drake: rest/settle/wake poses.
- Townsfolk also build arm clips at runtime from idle: strike, take, munch (`render/arm-clips.js`, `townsfolk.js:168`).

**Making a clip**: a JSON spec in `clips/<plan>/`, then `node tools/creatures/anim/build.mjs <id>` (free; under a second for a creature's whole library per `_notes/blender-rig-and-animate.md`), `--sheet` for a contact sheet, then `ship-<id>.mjs`. Authoring and judging time per clip is not recorded. A one-arm gesture is cheaper still as a keyframe row in `ARM_CLIPS`. Blender (`blend-rig.mjs`) is the fallback. A new skeleton for a new mesh is the expensive part; reusing an existing plan (and ideally an existing mesh with a new skin) is nearly free.

**Cheapest high-value clips**:
1. Human plan (one spec serves five shipped bodies): attack-swing, attack-overhead, stab/thrust, block, flinch, stagger, die-back, die-knees. There is no human attack or death clip today; these give bandits, cultists, skeletons (bone-friend) and a giant (yeti).
2. Human: draw-bow and loose, cast (both hands), a kneel-pray variant and a ceremonial arms-raised (kneel exists only on bone-friend).
3. Quadruped: lunge-bite, flinch, howl. `dead` exists, so a tinted, scaled fox or stag becomes a wolf-like or corrupted beast.
4. Spider: lunge and die. Yeti: two-arm slam (covered by item 1 if tuned).
5. Lithian and rumpus already have stomp/headbutt, so need only die/flinch.

Combat today: sword (a swing over 3 m/s costs 20 HP to wild beasts, 10 to others, `singe.js:8`), torch singe 10, player has 100 HP and fall damage (`vitals.js:6-8`), shield blocks, dragon breath 20. No bow, no projectile weapon other than the flare gun. She has no body animation (tracked hands), so player weapon variety costs meshes and hit logic, not clips.

Every enemy behaviour must be netplay-synced from the first commit (AGENTS.md; `_notes/creature-sync.md`).

## 7. Shipped size

`public/` is 249 MB: music 177, sounds 43 (voice 38), creatures 13, trees 4.6, world-v4 3.5, gen-props 3.5 (items 0.8), props 2.6, buildings 0.5, world 0.3, then fauna, terrain, rocks, ferns, interiors, grass. design/05-rendering.md:165 states "under 10 MB total", written before music and voices; it is stale as a figure for the folder. No enforced limit was found in design/ or scripts/ (only a GLB total printed by `check-props.mjs:353`). Hosting and boot-download limits not checked. Practical budgets are memory and texture load on the Quest and draw calls, not disk: keep new textures few (vertex colour preferred), and new small things on shared pools and cards.

## 8. Not verified

No in-headset or rendered check of any place or prop; unplaced-asset list is from name greps; design/19 (beyond the first page), 36, 37, 45, 48 not fully read; ElevenLabs account plan; Suno cost and licence terms; Runware price sample is only nine meshes; time to hand-rig a new creature; fire sync.
