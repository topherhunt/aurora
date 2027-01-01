# Aurora: inventory of creatures, combat, items, player, sync and perf

Taken from the code on 2026-12-22. Paths are relative to `src/v2/` unless they start otherwise. "~line" means approximate. Nothing was run (no tests, build, game or trace). Section 7 lists what was not verified. Plan figures for new work are estimates, not measurements.

## 0. Headlines

- There is no shared damage model. Each creature module rolls its own hit test, HP, reaction and sync tally.
- Only the sword cuts. There is no stagger, stamina, armour, player ranged damage, creature status effect or humanoid enemy that attacks.
- Desktop has no sword swing or block input.
- The humanoid rigs have no attack, hit or death clips. Threaten, recoil and cower are all there is.
- No progression exists beyond money, inventory, size, trust, pets and quest state. HP is fixed at 100.
- Perf is already over budget standing at spawn, so new enemies must be regional and asleep when out of range.

## 1. Creatures

"Drawn": a baked puppet (`render/baked-puppet.js:1-60`) is one InstancedMesh draw per look and tier, clips baked to a texture, GPU skinned per instance; it gives up foot IK and crossfades. `critters.js` has 4 LOD rungs and 5 card rungs; far views are cards in the shared pool (`render/litter-cards.js:17`, MAX_PICTURES 48).

### 1.1 Overworld

| Kind (file) | Where, how many, size | Behaviour | Hurt / killed | Attacks | Drawn | Synced |
|---|---|---|---|---|---|---|
| Moor stag, red fox, snow hare (`render/wildlife.js`) | Everywhere on slopes under 35 deg. About one of each per 3000 m2 (hare 1/3000, others half that), radius ~311 m, 64 slots per species, 20 puppets | graze, flee, lure, tame, pet; a pet stag grown 2x butts dragons | HP 100; torch 10, sword 20; dies, lies, that spawn never returns; meals heal | maddened (chanterelle) 5; hunts a shrunken player 10-20 (~1876-1879) | puppets + card | score + anchors (`st:`, `fx:`, `hr:`) |
| Frost strider (`render/wild-striders.js`) | tiles of 128 m, chance 0.6 | flee, charge, tame with fish, ride, lead, swim | HP 100, torch and sword 20 (~552-575, 679); never respawns | charge 10 (~734) | puppets + card | score + anchors (`ws`) |
| Town striders and riders (`render/townsfolk.js`) | town tethers | travel, mounts | torch singes | maddened one: strider damage (~2105) | townsfolk pools | room clock |
| Azure dragon (`render/dragons.js`) | a pair per roost, 8 roosts, max 24; mesh out to ~135 m | patrol, hunt stags and striders, aggro, flinch (~134-140), 6 death variants | HP 150 (~293), sword 10 per cut (~1794-1798), so 15 cuts; drops 2-4 gems (`main.js` dropGems ~3562) | bite 30 within 5 m (~281, 1502); fire breath 20, reach 10 m, rest 8 s (`render/dragon-fire.js:20`, `dragons.js` ~1612), lights flammables | puppets + card | score + anchors, hurt tally `<key>:h` (`dr`) |
| Bone drake (`render/bone-drakes.js`) | night sleepers; also caves. 6 puppets, 32 card ids | four rest poses, wake at 2 m at night, fed a gem it follows; felled for 6 s by lithians | no blade damage found | none on the player found (not fully verified) | own batch + 16 cards | anchors `bd:` |
| Green giant (`render/giants.js`) | 3 per labyrinth, max 12 | guard posts, flee from spider, lantern, blade, flare | blade makes it cry, drop things and flee (~348-358); cannot be killed | swipe 25, reach 2.2 m, lands at 0.5 of the threaten clip (~43). This is the nearest thing to a telegraphed melee enemy | human-rig puppets | anchors `gg` |
| Snowman (`render/snowmen.js`) | above the snow line, one per 40,000 m2, max 16, 2-6 m | flee, scream | HP 100, sword 20 (~762-766), drops a gem | none | 16 puppets | anchors `sn` |
| Leafkin, glade villagers, residents, townsfolk, castle folk, ghost | village entrances (16 leafkin, 4 puppets; 8 villager puppets), homes, 15 towns, 8 castles | schedules, talk, quests, trade, gifts, flee, startle | townsfolk flinch and flush from a hurt; no kill path. Wall and gate guards carry torches (`render/castle-folk.js` ~65-72) | none | baked puppets on the two human meshes with skins; ghost is its own skeleton clone | leafkin and villagers lockstep (`lk`, `vg`), residents host (`hm`), townsfolk room clock, town-residents local, talk `kf:` |
| Skeleton bone friends (`render/skeletons.js`) | one shy per town hideout, up to 4 follow | fetch, follow; collapses from a blade | collapses only | none | ~max followers + 1 puppets | local only |
| Hob weevil (`render/hobs.js`) | ~0.45 m, 12 puppets | scurry, can be picked up | none | none | puppets | local, never sent |
| Spiders (`render/spiders.js`) | max 256 | swarm, scuttle | no sword cut found | shrunken player (<= 1/8): 10 per second (~1552-1554) | instanced mesh + 16 cards, vertex legs | score (`sp`) |
| Crabs (`render/crabs.js`) | shores, max 160 | eat bugs, pet, held | none found | shrunken player: 10 per second (`crabs.js:151`, ~1632) | GPU posed + 128 cards | score (`cb`) |
| Fish (`render/fish.js`) | glimmerfin, ironscale bass, rime fangpike, ~0.5-2.6 m | swim, leap, held, food | none as combat | shrunken player: nibble 10, gulp kills (~1578-1580) | instanced | score (`fs`) |
| Frogs, butterflies, grasshoppers, fireflies, wisps, bees | max 200 / 96 / 256 / 128 | ambient; frogs and butterflies holdable; bees swarm when the hive is knocked, torch scares | none | no bee sting found | instanced static meshes | score (`fg` etc.); wisps local |

### 1.2 Caves (host = lowest netplay id, `render/cave-host.js`)

| Kind | How many, size | Behaviour | Hurt / killed | Attacks | Sync |
|---|---|---|---|---|---|
| Dreaper (`render/dreapers.js`) | takes 0.44 of cave gem sites, 2 m, 6 drawn; also summoned outside by cave caps (`ambush.js`) | walk 0.9, chase 2, flee 2.6 m/s; flare cowers, sword dread; 7 tints | HP 30 (~32), three cuts (`stalkers.js` hurt ~313) | never strikes (`stalkers.js:1`) | `dp`/`dq`, ambush `da` |
| Lithian (`render/lithians.js`) | 7-13 per cave, 3-10 m, 6 drawn | rage at bone drakes, tamed by gems and ore | invulnerable (~34-35) | none on the player | `lt` |
| Chimeskink (`render/chimeskinks.js`) | 2-4, 0.6 m, 4 drawn | flee, catch and shake for gems | cut shatters its coat into gems (~363) | none | `ck`/`cq`/`ct` |
| Rumpus (`render/rumpuses.js`) | 1.1 m, 3 drawn; header says at most one a cave, config 2-4 (discrepancy) | patrol, lecture, steals gems from the pack | cut: theatrical death then sulks | headbutt 5, snap 4 (~794) | `rq` |
| Cave spiders (`render/cave-spiders.js:17-19`) | giant 1.7-2.7 m HP 20, medium HP 10, small HP 5 | flee | sword and flame, 10 a touch | never | per client, NOT synced |

### 1.3 Animation clips (parsed from `public/creatures/*.glb`)

| Rig (joints) | Clips |
|---|---|
| human-female-a, human-male-a (24) | beckon, cower, eat, gather, heave, idle-sit, idle, lie, recoil, ride-idle, ride, run-carry, run, sit, sleep, talk-gesture, talk-nod, talk-point, talk-shrug, threaten, walk, wave |
| leafkin (32) | human set without heave |
| abominable-snowman (33) | human set without heave, plus munch, offer |
| bone-friend (24) | human set without heave, plus beg, jig, joy, kneel, rise, take |
| azure-dragon (44) | alert, breathe-fire, die-broadside, die-forelegs, die-rear, die-reel, die-stagger, die-throw, eat, flinch, fly, glide, idle, land, lie, run, takeoff, walk |
| moor-stag (24), red-fox (29), snow-hare (35) | alert, bound, dead, dig, eat-down, eat-loop, eat-up, hop, idle, lie, run, sit, trot, walk, plus three pet clips each |
| frost-strider (23) | attack, curl, fidget, idle, lie, peck, pet-bow/lean/ruffle, run, sit, sleep, uncurl, walk |
| bone-drake (27) | eat, idle, look, rest-coil/curl/side/sprawl, settle-* (4), wake-* (4), walk |
| lithian (28) | eat, growl, idle, look, rest-curl/mound/slab, settle-*, stomp, wake-* |
| rumpus (30) | crest-fan, crest-flat, crest-up, death, freeze, grab, headbutt, hop, idle, lecture, nod, play, run, shriek, snap, squawk, stare, sulk, tilt, walk, wave |
| chimeskink (25) | alert, burp, curious, eat, flinch, held, idle, pushup, run, shimmy, sleep, tailwag, walk, wiggle |
| birch-spider (42) | walk, run, idle, alert, eat, rest |
| hob-weevil (26) | eat, idle, run, walk |
| bogpip, shore-crab, butterfly, grasshopper, frog | no skeleton (static or vertex animated) |

Clips are solved per rig from shared specs (`tools/creatures/anim/clips/`), so a new biped run through the `human` plan gets the human set free.

### 1.4 Finished but unused assets

- `public/creatures/marsh-frog*`: nothing in `src` references it, though models batch 1 lists it.
- `public/props/assets/windmill.glb`: only `src/props-main.js` references it (probably unused in the world).
- `public/creatures/egg-dragon`, sleigh, rowboat, skeleton-deer, skull-elk, bogpip, birch-spider: all referenced, so not spare.
- `tools/models/batches.json` has ~20 trade looks (battlemage, shieldmaiden, hunter, thief, jarlsthane, guard, skald and more). These are skins on the two human bodies and are ready-made bandits, cultists or soldiers, minus combat clips.
- `tmp/fen-dragon-work`: a retired dragon.

## 2. Combat as it works now

### 2.1 Player weapons

| Weapon | Hit detection | Effect |
|---|---|---|
| Sword | `main.js` updateBlades ~3134-3166: 5 points along the blade; only live while an end moves faster than `SWORD.mps` 3. Each module tests those points against a cylinder (`singe.js` touches). Not a continuous sweep between frames | `SWORD` (`singe.js`): 20 to stag, fox, hare, strider, yeti/snowman; 10 (`SINGE.hp`) to dragons and cave creatures. One cut per creature per 1 s, plus a global 1 s rest after any landed cut (`main.js` ~9873-9880), with haptic 1.0 for 120 ms and slash1-3 |
| Knife | no combat hit (updateBlades reads kind `sword` only) | carves lanterns |
| Pickaxe | updatePicks ~3170-3195, same 3 m/s gate | mines veins only |
| Shield | `main.js` shieldFor ~3213-3224, `singe.js` shielded(): within 60 deg of the attacker (SHIELD off 0.9) | full block in harm() with clang1-3; a source with no position cannot be blocked |
| Torch (stick), lantern | tip held on a creature: `singe.js` SINGE, 10 per pulse | burns wildlife and striders, lights flammables (`render/wildfire.js`) |
| Flare gun | `main.js` fireFlare ~3030-3078, charges consumed, `flares.js` synced shots | no damage: scares giants and dreapers, recalls, lights. The only aimed projectile precedent |
| Thrown things | release a held item with hand velocity (`hands.js` _drop ~1067-1095, _letGo); peers fly the same path | no damage on impact (no hit code in `hands.js`) |

### 2.2 Damage to the player

`main.js` harm(n, why, from) ~1354-1372: multiply by `effects.guard`, test the shield, `health.harm`, HUD flash, thud, death screen. `swallowed()` ~1374 is an instant kill. Also fire contact (~3100-3110), palisade tops 30 (~8769, 9782), falls 5 per m above 4 m (`vitals.js`; ~8993, 9778), wards 10, poison and bad mushrooms (`eating.js`). Revive is at ~1385.

### 2.3 Desktop

Pointer handling (~3828-3900) covers bed, chest, rein, mount, pet, ward, rope, flare, flint, door, reach. There is no swing or block. The desk hand moves only with the camera, so a desktop cut would need a camera flick over 3 m/s (inferred, not tried). Desktop combat effectively does not exist.

### 2.4 Missing for real combat

| Feature | What exists | Work |
|---|---|---|
| Shared damageable + weapon table | `cut(blades)` in dragons/giants, `_slashed` in wildlife/striders, `_cut` in snowmen, hurt() in cave layers; `SWORD` global | Medium-large, and the prerequisite for everything below |
| Enemy telegraphs | giants' threaten clip + BLOW_AT timing; dragon BITE_AT_S | Easy to generalize in code; new wind-up clips are the real work |
| Enemy stagger, hit reaction | dragon FLINCH; `recoil` on humanoid rigs; nothing on quadrupeds | Medium. State must be in the anchor or derived from the hit tally |
| Parry | shield angle test | Easy-medium: add timing and a stagger result |
| Humanoid attack/death clips | none | Medium: author in `clips/human`, baked into each rig |
| Stamina | none | Easy state in `vitals.js`; needs HUD; in VR limit by cooldown or damage scaling, not by stopping the arm |
| Armour | `effects.guard` single multiplier | Easy as a stat; visible armour on avatar or enemies is harder |
| Bow | flare aim and synced shot; hands independent | Medium-large: two-hand draw, pooled arrows, per-creature hit test, sync |
| Thrown weapons (knife, axe, rock) | release velocity and synced flight already exist | Small-medium: a hit test on loose items. Cheapest ranged option |
| Two-handed weapons | each hand is independent | Medium: a second-grip constraint that steers the pose |
| Creature status effects | player Effects only | Medium: status and until-time in anchors |
| Loot | per-module gem drops; `loot.js` ledger | Small: one drop table |
| Desktop swing and block | none | Small-medium: scripted blade path feeding the same `blades` array |
| XP, levels, skills | none | Medium: data plus save migration (`saves.js`, SAVE_WORLD=4) |

## 3. Items and inventory

### 3.1 Item kinds (`items.js`)

| Kind | Stack | Real function |
|---|---|---|
| coin | 100 | money |
| jade, ruby, sapphire, diamond | 20 | sell, barter, tame lithians and drakes, gifts |
| bauble, candle, bough, wreath (10 skins) | 20 / 20 / 20 / 10 | festive decoration |
| beehive | 1 | prop, gift |
| bog-iron, lodestone, rimesilver, firestone | 1 | ores: crafting price (bog-iron), sell, flare charges (firestone) |
| pickaxe | tool | mine veins |
| sword | tool | cut |
| shield | tool | block |
| knife | tool | carve lanterns |
| flare-charges | ammo | reload flare gun |
| key | quest | opens |

Other holdables, supplied by other `hands.addSource` sources: flare gun, flint and steel, stick (torch), lantern, fish, carrot, mushrooms, cavecap, ghostcap, candy, spider, butterfly, crab, frog, hob, bone, chalk, chimeskink, dragon egg (price 150). `main.js` ~2696 PACKABLE is ITEMS plus egg and flint.

Food (`eating.js`): heal 10 or harm, size 1/8 to 4, porcini guard (damage reduction), lift, and cave-cap effects (mend, poison, slow, blind, douse, ambush and others). This is already a potion system in all but name.

### 3.2 Backpack, hands, trade

- `backpack.js`: 5x4 = 20 slots, stacks, stow by reaching behind the head; purse is coin stacks in cells; chest panel in `ui/chest-panel.js`.
- `hands.js`: each held or loose kind is an InstancedMesh pool per geometry, plus an `over` group drawn with her hands; LOOSE_MAX 24; creatures can carry things (`carry`, 5 per carrier, 16 carriers). Grip table HOLDS in `items.js` covers only pickaxe, knife, sword, shield.
- Loot lying in the world is one InstancedMesh per spot (each a draw while in sight, 60 m).
- `talk/trade.js`: sword or shield = 100 coin + 3 bog-iron; pickaxe 50; knife 15; flint 15; flare charges 40 coin + 1 firestone. Smith stocks sword, shield, pickaxe, knife, flint; alchemist flare charges.
- Quests: `talk/quests.js` (procedural town quests, 1800 s epoch: lost child, message, ghost words), `talk/castle-gifts.js`, `dialogue/` books, leafkin trust (`trust.js`).

### 3.3 Draw cost

A held or loose kind costs one draw per geometry while any is shown (hidden at count 0), in the held layer (so both eyes). Ten weapon types lying about is up to ten draws; an armed enemy group sharing one weapon model is one.

### 3.4 Adding a new holdable weapon today

1. Concept image with `tools/characters/openrouter.mjs` (paid, about $0.02-0.07).
2. Mesh with pocket-game's prop pipeline, ship to `public/gen-props/items/<kind>.glb`, 256 px texture.
3. Add to `ITEMS` in `items.js` (stack, size, tool flag).
4. Add a grip pose in `HOLDS`; check with `tmp/gripshot`. Hands pools put it in `heldLayer` automatically.
5. Check `main.js` asset loading and `Items.wear` at boot (wiring not traced).
6. Damage: extend updateBlades from the hard-coded `sword` kind to a per-kind table (tip points, min speed, damage, rest, sound, haptic). Until then a new weapon cannot hurt anything.
7. `talk/trade.js` PRICE, SHOP, STOCK, NAME and `dialogue/book/goods.js`.
8. Sounds: reuse slash and clang, or generate new.
9. Tag a review batch: `node tools/models/batch.mjs <id>`.
10. Netplay: held and loose items travel by kind through `hands-net.js` (expected to need nothing; verify).

Steps 1-5 and 7-9 are small. Step 6 is the one-time refactor, after which each extra melee weapon is cheap.

## 4. Player state

- HP 100 fixed (`vitals.js`), no regeneration stat; beds sleep and save.
- Size 1/8 to 4, persisted; timed effects are not saved (`eating.js` Effects).
- Money is coin in the backpack.
- Saved (`main.js` saveGame ~996-1050, localStorage): position, house/castle/cave, hp, facing, backpack, chest, loot ledger, held, hour, room, door, flares, flint, leafkin trust, chalk, lasting states (100 places), size, talk/quest state, stilled drums, bone friends, pets, lanterns.
- newGame (~1202) gives flare gun and flint.
- Nothing like XP, level, skills, perks, stamina, mana or armour was found.

## 5. Net sync cost of a new enemy

`_notes/creature-sync.md` requires from the first commit: a stable key, closed-form `phrases()` and `stepTo` from the room clock, `phraseRand`, registration with `CreatureNet.add(layer, prefixes)` with pending/apply, anchors for anything a player changes (256 bytes each, ROOM_ANCHORS_CAP 256), and a two-instance gate run at different dt. Cave creatures use `cave-host.js` instead (host id, anchors, tallies). Leafkin and villagers use lockstep.

A fighting enemy chases whoever it sees, so a pure score cannot describe the fight. The fit is: score while idle, a host or claimed authority while engaged, hits sent as tallies, and damage to a player applied by that player's own client (as rumpuses do). Making one shared "enemy" layer do this once is much cheaper than per enemy.

| | New skin on the human rig | New mesh |
|---|---|---|
| Art | skin image $0.02-0.07 (`tools/creatures/human-skins`) | image + TRELLIS.2 mesh about $0.03-0.20, remesh, adaptive tiers, rig script, clips, ship, card picture, review batch |
| Animation | existing set; author attack, hit, die once for all humanoids | free if it fits an existing plan (human, quadruped, dragon, insect, lizard, bird, spider); otherwise a new plan |
| Draws | a tint or skin atlas inside an existing batch is about free; a separate texture pool is a new batch | +1 per tier in view (up to ~4) plus the card pool |
| Code | behaviour + sync (shared once) | same, plus a layer's asset wiring and sounds (~4 per creature) |
| Weapon in hand | one pooled weapon draw per weapon model. No attach-to-bone API for baked puppets was found (`skeletons.js` ~412 `_at` reads a bone point on the CPU; `hands.carry` poses a carried item). Needs work: medium | same |

So bandits, soldiers, cultists, undead (bone-friend rig) and frost brutes (snowman rig) are the cheap roster. The pipeline is in `design/27-creature-pipeline.md`.

## 6. Performance

From `_notes/perf-ledger.md`:

- Target 12.5 ms at 80 Hz. Standing at spawn measures 13.2-13.6 ms, main-thread bound; holding vsync needs js + render <= 7.1 ms.
- Render about 1.0 ms + 0.054 ms per two-eye draw call (older figure 0.12).
- All animals off saves 0.7 ms js + 0.4 ms render in one battery; other runs differ.
- Idle creature layers are about 1.1 ms of a 1.83 ms update at spawn: townsfolk 0.26, wildlife 0.13, dragons 0.12, bone friends 0.11, bone drakes 0.10, spiders 0.07, frogs 0.05, strider 0.05, crabs 0.03. Three striders cost 0.51.
- Towns are the worst creature case: townsfolk 2-3 ms with ~21 upload calls; village 17 calls, 2.7 ms.
- Walking is 23-29 ms, not measured on the current ladder. Known hitches on leafkin claim and crab tile entry.

Estimate (not measured):

- Roster: 15-30 enemy looks across the island is fine for frame time if each is regional, loads lazily and costs nothing when absent. Memory and load time grow with each mesh, texture and baked clip set; neither was measured.
- One scene: plan for 2-3 enemy kinds and 4-6 simultaneous active fighters, plus one large boss with little else around it. That is about 3-10 extra two-eye calls (0.2-0.6 ms render) and perhaps 0.2-0.6 ms js if hit tests and AI run only for engaged enemies.
- Fights should be placed away from towns (dungeons, camps, peaks, labyrinths) and ambient wildlife thinned there. Town sieges are the riskiest set piece.
- Dungeons: caves run ~60 fps per a memory note, so new enemies in caves start from a deficit.
- A combat stress battery on the headset with 6 attacking humanoids should be the first prototype's gate.

GPU phrase motion (`gpu-motion.js` PhraseTable, used by grasshoppers) is a precedent for cheaply animating distant crowds.

## 7. Not verified

- Whether bone drakes can hurt the player or be hurt by a blade; whether overworld spiders, frogs, hobs or townsfolk react to the sword.
- Bee stings (none found). Player-versus-player damage (none found; `harm` is passed with `peers` to one subsystem at `main.js` ~4011, which was not traced).
- Desktop cutting by camera flick; coin sources.
- `Items.wear` boot wiring and `hands-net.js` needing no change for a new kind.
- XR button mapping beyond the trigger (`xr-hands.js:65`) for block or draw inputs.
- Draw counts per creature were not measured; they follow from the pool design.
