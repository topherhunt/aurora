# Aurora: dungeons and quest places from the fewest new generators

Read-only survey, 2027-01-01. Paths are relative to /Users/topher/Sites/personal/aurora-game. Castle numbers come from running `castleLayout`, `roomPlan` and `dungeonPlan` on the eight seeds in public/world-v4/plan.json. Cave numbers come from running `buildGraph` on the 20 mouth systems (seed `SEED`, src/v2/config.js:92) with mouth entries only: the cellar entries were left out, so systems with a cellar join will differ a little, and the 7 cellar-only systems were not measured. Nothing was played; nothing here is a headset observation.

## 0. What changes the plan

1. Both big generators already make far more space than a campaign can fill: each wild cave has 5.6-7.1 km of passage, and each castle has 26-64 chambers plus a 25-72 room dungeon under it. The shortage is identity, foes, locks and reasons, not rooms. Plan authored "sets" laid over generated plans, not new generators.
2. Nobody has ever written such a set layer. It is the one new system that pays off across caves, castles and labyrinths.
3. The generators are keyed to seeds, and any generator change reshuffles chamber indices. Authored sets should select by role (farthest dead end, great cavern), never by node number, and a check script should assert each story site still has its roles (design/54-the-game/02-systems.md §8 already says this for castles).
4. "Wandering around the inside of a castle" not being fun is on Topher's own list with poor props (_TASKS.local.md:33), and the brief says castles lack a denouement and a change of rhythm (design/54-the-game/00-brief.md:22). Castle dungeons are the least-used big asset and the least proven fun.
5. The existing plan (design/54-the-game) is parked by Topher's say-so; this survey is input to planning, not a licence to build.

## 1. Caves as dungeons

### What varies today

- **Graph** (src/v2/caves/graph.js, constants :12-48, `buildGraph({seed, entries})` :54). The only inputs are seed and entries. No size, theme or shape option.
- **Palettes**: 7 region palettes (src/v2/caves/regions.js, 20 lines, pure data): grey rocky, dusty brown, blue-grey mushroom, pale limestone, old ruin (the only one with `ruins: 1`), rust red, green damp. Each sets rock, vein, floor, stalactite and mushroom density, glow, ruins, rubble and a landmark kind. Every measured system uses all 7, in 34-49 regions. So **today every cave has the same look-mix**: caves differ in layout, not character. This is the biggest single identity gap.
- **Water**: 10-30 river stretches, 2-3 sumps (you douse the torch), 0-3 drowned passages.
- **Size**: 112-153 nodes, 47-79 chambers, 4-6 caverns, up to about 194x118x80 m (design/54-the-game/research/atlas.md).
- **Shape**: 2-12 dead-end chambers, 14-34 squeezes, 7-16 one-way drops, 4-13 rockfall cave-ins blocking braid passages. The spanning tree is two-way and drops are only added on top, so there are no traps (graph.js:1-5).
- **Props** (src/v2/caves/props.js:58): stalagmites, stalactites, mushrooms, boulders, cave-ins, ferns, grass, torches (only at cellar doors), ruin blocks, chalk, pebbles, plus obstacles and lights.
- **Creatures**: spiders (never attack), dreapers about 6 a system (stalk, never strike; src/v2/render/dreapers.js:81), lithians (asleep boulders, render/lithians.js:221), chimeskinks (render/chimeskinks.js:122), at most one rumpus (render/rumpuses.js:130; the one cave creature seen to hurt her, main.js:6815), skeletons and bone drakes (render/cave-bones.js:35). All homes are deterministic functions of the plan, which is what netplay relies on.
- **Gems and ore** (design/39-caves.md §9, caves/veins.js): bog-iron, lodestone, rimesilver; four gems; none within 100 m of a mouth by path; rimesilver only in the great cavern.
- **Connections** (caves/sites.js): mouths within 250 m may share a system (odds 0.6); 15% of eligible town houses get a cellar stair into a cave, joining a system within 250 m or making their own. 20 mouth systems plus 7 cellar-only; atlas.md lists which town joins which.

### What a walk feels like

Shortest walkable path from a mouth to the farthest chamber: 423-1185 m, median about 650 m, which is **about 7.5 minutes at VR walking speed 1.45 m/s** (src/player.js:12), 3.7 on desktop, less by teleport. Depth at that point is 20-86 m below the mouth. The great cavern is 277-668 m in (median about 375 m, 4 minutes). For most caves the farthest chamber is also the deepest. Add the walk back (different where drops were taken), looking, wrong turns and darkness: **a cave is a 20-40 minute delve**, and exploring all 6 km is over an hour. Twenty of them are a large share of 50 hours if each gets a reason.

### Giving one cave an identity with data only

Knobs that exist: which seed (pick in plan.json or caveSites), and PALETTES as a table. There is **no per-system palette filter, water level, prop mix or creature mix**.

Smallest change for authored sets:

1. `planCave` (src/v2/caves/build.js, 45 lines) takes an optional `set`.
2. `buildGraph` takes `palettes: [ids]` so a system draws only from its theme (a few lines where regions are coloured). Rust red plus ruins reads as forge; green damp plus giant mushroom as fungal court; old ruin plus pale limestone as tomb.
3. A pure `roles(graph)` function: first chamber from each mouth, throat (a bridge edge on the route, as castles' wards find them), great cavern (`n.great`), farthest dry dead end (`caveSpot` already does this, src/v2/hideout-spot.js), a loop braid (a cave-in edge).
4. After `placeProps`, a `dressSet(plan, set)` pushes rows into `props.*` and `plan.lights`. The mesh worker is handed `graph` and `lights` from the same plan (main.js buildCave, about :6325-6375), so edits reach it. New prop kinds need a draw ladder or `CaveRoom` throws (render/cave-room.js:554): reuse the castle furnishing kinds (src/v2/castles/furnish.js) through one added instanced pool, since they are vertex-coloured builders.
5. **Locked way**: a box in the cave walk plus a membrane or door mesh plus a loot-ledger bit (the ledger already has `c` places keyed by system seed, src/v2/loot-ledger.js).
6. **Loop back out**: cheapest is to remove one existing cave-in when the story step fires (`e.choke = null` in the set, before meshing); that braid is a non-tree edge, so it is a shortcut by construction. A second mouth or a cellar entry is another exit with no new code.

Theme recipes: flooded mine (force sumps and rivers, ruin blocks as props, lodestone veins; note water level per system is not a knob today); tomb (old-ruin palette, bones, ruin colonnades, lit braziers); bandit den (first cavern: crates, barrels, bunks from furnish kinds, torches); forge (rust palette, anvil, forge and cauldron kinds with flames); fungal court (green and blue-grey palettes, throne in the great cavern).

**Foes are the weak point.** Nothing in a cave except the rumpus attacks. A human or armoured foe underground needs brawls (which is off in caves: `place: () => cave !== null ? null : ...`, main.js, the `new Brawls` block about :7818) to learn the cave walk, or the planned shared combat layer (02-systems.md §4).

## 2. Castles as dungeons

### Measured (seed order castle0-7)

| castle | footprint m | room nodes / chambers | storeys | towers (+keep, gate, lookout) | wards | dungeon rooms / flooded | chest depth (rooms) | dungeon floor m2 |
|---|---|---|---|---|---|---|---|---|
| 0 | 28x36 | 33 / 50 | 7 | 4 | 5 | 48 / 3 | 22 | 1411 |
| 1 | 32x44 | 34 / 34 | 7 | 6 | 5 | 69 / 9 | 20 | 1824 |
| 2 | 20x36 | 31 / 30 | 7 | 4 (+hall) | 7 | 36 / 10 | 22 | 1065 |
| 3 | 24x32 | 26 / 35 | 7 | 4 | 7 | 40 / 4 | 27 | 1045 |
| 4 | 20x36 | 25 / 26 | 6 | 3 (+hall) | 5 | 25 / 2 | 8 | 697 |
| 5 | 32x44 | 32 / 50 | 7 | 5 | 7 | 72 / 3 | 41 | 1987 |
| 6 | 32x36 | 30 / 42 | 8 | 5 | 5 | 65 / 9 | 30 | 1824 |
| 7 | 32x36 | 33 / 64 | 7 | 4 | 8 | 57 / 7 | 29 | 1585 |

Every castle has one throne room, hall, chapel, library, treasury, infirmary, maproom, and one barred door. "Storeys" counts the lookout tower's floors. Interiors are drawn 2x across and 1.5x up with 6 m storeys (design/44-castles.md). Ward counts over many seeds run 5-10, mostly 5-7 (design/46-castle-wards.md); the parked plan would cap every castle at 3.

The dungeon is already a maze dungeon: 8 m lattice, DFS tree plus 15% loops, rooms 2-6 cells, 20% flooded, one locked door (key in the throne room 70% of the time), one chest (src/v2/castles/dungeon.js:12-19, :31 onward).

### Dials for eight different castles

Where each lives: room kinds and furnishing lists src/v2/castles/furnish.js (EXTRAS :68, GROUND :70, UPPER :71, COURT_KINDS :75, DUNGEON_KINDS :84, `roomPlan` :224); garrison src/v2/castles/cast.js (INSIDE table: who, body, rooms, prop, clip); flames `propFlames`; dungeon constants dungeon.js:12-19. A `variant` on the plan.json castle row would have to be passed through the worker (castles/worker.js sends only `{id, seed}`).

| variant | cost by data or small code |
|---|---|
| garrisoned | cast.js table: more guards, different bodies. Cheap |
| besieged | court prop mix (stacks, carts, braziers), camp outside from furnish kinds. Cheap inside, outdoor camp is a site (section 5) |
| haunted | ghost exists per castle; empty the INSIDE cast, douse flames, add skeletons. Cheap |
| burned / ruined | furnishing lists (wreck, straw, bones, coal), tint. Broken masonry or fallen floors is **not** a knob: shell.js and solids.js would both change. Medium-high |
| flooded | dungeon flood share is a constant; make it per-variant. Cheap. Flooding the ground floor is not supported |
| frozen | interior light channels and tint, ice props (new). Medium |
| overgrown | mushroom/fern dressing inside needs a pool in the castle room. Medium |

### Hostile people and a boss room

- Brawls already runs in castles: any hurt guard draws and fights, yields after 3 hits, people never die (src/v2/render/brawls.js:17; design/57-archery.md "Required: defeating a person"). It is reactive. A guard who attacks on sight needs only a trigger calling that same draw-and-charge state: small. The sword blow is 10 HP.
- A boss room: throne room is unique, largest in the keep and identifiable by `role === 'throne'`. Add a cast row, a sight trigger, a ledger bit, and optionally a ward on its door (wards are boxes with bit `ward`, castles/solids.js:139-143). Ward placement is chosen by `planWards` (castles/wards.js:111), so "this door, sealed until the boss yields" wants its own lock box, not a ward.
- Not built: openable barred doors, openable chest, facet collision (design/44-castles.md "Not yet built", :75); floor plans that make sense and straight stairs (design/46-castle-wards.md:50).
- Known dullness: one loop (rune, ward, climb), no ending beat, low-effort props (00-brief.md:22, _TASKS.local.md:33).

## 3. Labyrinths, scaffolds, leafkin glades, town houses and cellars

**Labyrinths**: 20. Outer radius 16-26 m, ring walls every 2.3 m, one gate with torches (src/v2/layers/labyrinths.js, LABYRINTH constants). Posts 4 m tall. A stone altar with beacon in the middle holds one gem and 20-60 coins (main.js about :3836-3846). A clock sized to the maze fades her back to the gate (main.js:969-996; design/41 "The clock"). Yeti drums play until she reaches the middle. Three green giants: one 5 m hunts and strikes, two half-size eat carrots and can be fed (render/giants.js:1-8). Watchtowers in dead ends; about half (8 per atlas.md) have a scaffold tower: 4x4 bays, 5 net floors 2 m apart, pits, ladders, rope down (layers/scaffold.js SCAFFOLD). Palisade tops hurt.
Recasting: an outlaw camp or arena is nearly free (clear the middle is only 2.25 m radius, so a large arena needs `centre` per site, one field through `layLabyrinth` :80). Fort: same, with brawlers as guards (brawls does not know the maze walk; verify). Prison: cells are already cells; needs a door in the wall line (new). Shrine: swap altar contents. Per-site flags for giants, clock and drums are tiny changes with large variety. A fixed choice of which labyrinth is which is already stable (plan.json ids).

**Scaffold towers**: a small vertical dungeon that already exists, 13 m posts. Free-standing reuse (ruined watchtower, prison cage, yeti lookout) needs `scaffoldOf` (layers/scaffold.js:374) and render/scaffold-parts.js fed from a site list instead of a labyrinth: small to medium.

**Leafkin glades**: 20 hollow-boulder doors, and **each leads to its own village**, rolled from the door's key (main.js:5118 `villageSeed`, rooms/village.js:174 `rollVillage`). atlas.md's "one shared village room" is wrong about this. A village is a walled wooded hollow under 128 m across with a lake, 1-2 streams, 4-5 huts plus a great hut and 2-3 outlying (village.js:87-113); she enters only when mushroom-shrunk to half size or less (render/entrances.js:56). It is the only "other world" room, loaded by a full `bootRoom` (main.js:5840, ROOMS :5515). Recasting by data: a per-door override of roll parameters (no water, no huts, one great hut as shrine) in `rollVillage`. Good for sacred or hidden places; bad for combat (brawls is not wired there, and the village is built for tiny peaceful folk).

**Town houses**: 15 towns, 8-25 buildings each, 13 cellar doors (atlas.md). Interiors are rolled by `rollTownInterior` (rooms/town-interior.js:102) with shop kinds potions and inn. Residents, talk, beds, a storage chest in inns. A story house needs an override input (a room kind, a prop, a locked door): there is none today. **Cellars** are a good cheap "the dungeon is under the inn" hook: the stair, the door and the cave join all exist (town-interior.js:556-606; main.js about :6200-6210); the door has no lock, and adding one is small. Which houses get cellars is rolled (caves/sites.js `siteCellars`, CELLAR_ODDS 0.15), so a forced list is needed to author one.

## 4. The room system, and new interior types

There are four mechanisms, not one:

1. **World rooms** (overworld and leafkin village): full reboot of the world, `ROOMS` main.js:5515, `bootRoom` :5840. Expensive.
2. **House**: an InteriorView placed in the air over the ground, new walk surface over a flat field (main.js about :5985-6010, door test `houseTest` :6196).
3. **Castle**: `openCastle` main.js about :6150: the worker-built interior set 320 m over the site, walk swapped, indoor sound, skeletons and ghost told, Christmas told. About 40 lines to open and close, but backed by a 928-line render/castles.js.
4. **Cave**: CaveWalk at a plane 2000 m down, own mesh worker, own room, own creature homes, netplay world id per system (main.js `buildCave` about :6325, `openCave` about :6514).

A new type needs: plan, mesh, walk solids, door test, open and close, save and restore, netplay world id, ledger place letter or id range (loot-ledger.js PLACE), indoor sound, creature hosting, arrow surfaces (main.js:2970).

**Barrow or yeti hall, two routes:**

- *As a cave (recommended).* A new entry in the caves list is a whole new system with everything above already done. For a 6-12 room barrow the missing piece is a graph that is not 600 m across: either (a) a `size` option on `buildGraph` (BODY_R, NODE_LIMIT, SPACING are module constants, graph.js:12-48) or (b) a hand-authored graph of about 10 nodes passed to `planCave`. (b) gives exact linear-or-looped layout and room roles for free, and is probably a few hundred lines with a check; I did not verify every field `CaveField`, `settleWaters` and `placeProps` read off a node and edge. Caveat: cave rock is organic. It will read as a cave with ruins, not dressed stone. Ruin-block props and a forced old-ruin palette help. A yeti hall is this route exactly: one great cavern plus a few chambers.
- *As a castle dungeon.* `dungeonPlan(lay)` only needs `sections` (footprint), `dungeon` (stair), `X`, `Z`, `seed`, so it can be called with a small fake layout and would give a square-cut stone maze, which looks right for a barrow. But `dungeonGeometry` (castles/dungeon-mesh.js, 154 lines), the walk solids (castles/solids.js) and the runtime are all addressed through a castle site: exterior, card, interior warp, spiral stair, wards. A standalone barrow means either a "castle" with no exterior threaded through render/castles.js, or a fifth room mechanism of its own (closest model: house). Medium-large, and it brings a new open/close/save/netplay path.

Cheaper: the cave. Nicer-looking barrow: the dungeon. One compromise with no new mechanism: **use an existing castle dungeon as the barrow** (25-72 rooms, castle4's 25 rooms / 697 m2 is closest) and tell the story that way, or a barrow mouth (a cleft cut, layers/clefts.js, plus a few cairn rocks) whose cave system is themed "tomb".

## 5. Open-air authored sites

Recipe:

1. Hand list in src/v2/layers/ (not public/world-v4/plan.json: it is baked output of scripts/bake-terrain-v4.mjs with placement in src/v4/places.js:12-30, so hand edits are lost).
2. Keep-outs: `occupiesAt` as `CastleSites` does (layers/castles.js:64-80), consulted by rocks, trees, deadwood and creature spawning (main.js:6764, :6921, :7662). Ground flattening is a bake-time step, so pick flat ground.
3. Optional trail: records through `layers.addGenerated` (layers/layers.js:215); ids must match `GENERATED_ID` (layers/doc.js:218), in layers/world-plan.js `planWorld`/`applyWorldPlan`. A save never stores them.
4. Collision: `walk.addStone` or `addBody` (src/v2/walk.js:128).
5. Draw: existing instanced pools; far view as a card via litter-cards `addPicture`/`claim` (AGENTS.md "Draw calls"). The closest model for "a spot list dressed from existing pools" is render/roosts.js.
6. Anything that changes must sync (AGENTS.md "Netplay").

Estimate: one shared `sites` layer plus renderer once, then each site is a data entry.

Kit that exists: ruin blocks (cave-room.js:1007, a box on the rock material), palisade posts, plinth, torch poles, ladders, net floors, plank decks and rope (src/props/palisade.js, scaffold-parts.js), rocks via `Rocks.stones`, logs via `Deadwood.placedLogs`, about 60 furnishing kinds including banner, brazier, altar, throne, crates, cart, well, cage, dummy, anvil, forge, woodpile (castles/furnish.js, sizes and collision tops castles/solids.js:15-22), bones and drake skeletons, hearths, stools, lamps, signpost cairns, stone bridge, sleighs, rowboats and boats (a wreck is a tilted boat), ornaments, building kit. Missing per research/places-props-audio.md: standing stone, hero statue, shrine, tent, lever, sealed great door. Furnishing kinds are built for castle interiors; using them outdoors needs them in a pool outside the castle mesh.

Empty ground waiting (atlas.md): snowfield (-112,-288), islets (-1555,55), (423,-1390), (856,1228), (-1493,359), two summits (52,-4), (-368,-40).

## 6. Puzzles, locks and mechanisms

| mechanism | where | reusable elsewhere? |
|---|---|---|
| rune wards with books (3-rune code, wrong costs 10 HP) | castles/wards.js, render/castle-wards.js, main.js:3809 | the membrane, panel and ledger bits yes; the placement solver only on castle graphs |
| key and locked door | solids.js:135 (`lock` box), render/castles.js:546 `unlock`, ledger bits 8 and 16 | pattern yes, code is castle-bound |
| barred door | castle edges | scenery only |
| summit rope, scaffold rope | castles/rope.js, climb.js:22 `startRope` | yes: one-way exit anywhere |
| ladders | layout.js:18, scaffold | yes |
| cave-ins | caves/cavein.js, static | good base for a breakable or story-cleared wall |
| one-way drops, squeezes, sumps (torch out) | caves | yes, cave only |
| chalk marks | caves/chalk.js, synced | clue-writing channel |
| veins and pickaxe | pickaxe.js, main.js:3469 | "strike to open" is a short step |
| torch, flint, flare | flint.js, flaregun.js | flare scares giants and dreapers; no light-the-brazier trigger exists |
| bow and arrows | archery.js, arrow-targets.js | target hits are already synced: ready-made remote switch. No bow is obtainable outside debug (02-systems.md §4) |
| labyrinth clock, drums, pits, nets, palisade spikes | main.js:969, layers/scaffold.js | timed trials |
| kettles, felling, boats, taming, feeding, gifts | kettles.js, felling.js, boats.js, treats.js | errand and offering mechanics |
| mushroom shrinking | small entrances | a size-gated door, very reusable and unused indoors |

**Three small additions with the most new variety:**

1. **The set layer** (roles plus dressing plus lights plus cast) for cave plans first, castles and labyrinths with the same vocabulary. Turns 27 caves into named places.
2. **One generic gate**: a walk box, a pooled door or membrane, a ledger bit, and a condition (key held, story fact, foe yielded). Works in caves, cellar doors, labyrinth gates, castle rooms.
3. **One generic trigger** feeding that gate: a thing struck (arrow, blade, pick), lit (torch) or stood on, synced by the same ledger bit. Plates, levers, braziers, bells and targets are all skins of it; two players make two-plate puzzles for free.

Runner-up: a "hostile on sight" flag on brawls, without which no dungeon but a labyrinth has anything that comes for her.

## Not verified

- Nothing was run in the browser or headset; cost of extra lights and props inside caves and castles is unknown.
- Hand-authored cave graph feasibility: consumers of node and edge fields not all read.
- Cave distances exclude cellar entries and the 7 cellar systems; depth and distance ignore time spent climbing or swimming.
- render/castles.js, room-props.js, town-interior.js were searched, not read through. Brawls' behaviour on labyrinth or cave walk surfaces is unverified.
- Labyrinth tower count (8) is from atlas.md, not re-measured.
