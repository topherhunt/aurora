# Terrain v4: a generated, baked island

Replaces the hand-edited height map that came from Skyrim (`public/world/height.png`) with an island the project generates itself and bakes.

**Status: steps 1-3 of the build order are built: all five layers, the bake and the viewer at `/terrain-v4`. Topher likes the network of roads, villages and castles; the peaks are not impressive enough ("Cliffs and peaks" below). The game still runs on its current world.**

## Requirements

### The layers

1. **Massif and jitter.** Like pocket-game: a 3 km x 3 km island in the sea with a central cone massif the same size as the Pocket one. Topher will look at it and decide later whether it should be bigger. Octaves of jitter are then applied to the height at each place, finer and finer, until it is a mountainscape.
2. **Valley shaping.** Layer 1 makes valleys symmetrical to the peaks, like rugged V-shapes. Layer 2 smooths them into curves: valleys are gently raised so they are only 1/3 as deep as the mountains are tall, and their centres are raised more than their rims.
3. **Lakes** in a random half of the bowls. No rivers for now.
4. **Snowline.** Take the 10 highest peaks and centre a local snow region on each, growing downward and outward until snow covers 35% of the island.
5. **Places.** Villages, roads, labyrinths, castles, dragon roosts, leafkin village entrances and cave entrances. 35% of villages are above the snowline. About 15 towns, 8 castles, 20 cave entrances, 20 labyrinths, and at least 8 dragon roosts spread evenly round the island.
   - A hilltop may be flattened in a castle's footprint to make room for it.
   - A labyrinth gets a smoothed, gentle flattening, never a tabletop and never fully erasing the bumps and dips.

### Gentle ground

- The land is steep on average, yet keeps many relatively flat regions 50-200 m across.
- Some regions may be made flatter where the land already lends itself to it, but only while **keeping the smaller bumps and height variations**. They are never steamrolled flat.
- The flattening fades out, so the surrounding mountains do not get obviously fake scars.
- **No flat benches.**

### Cliffs and peaks

- **More jagged, abrupt cliffs and more impressive peaks**, with some of the sheer verticality of pocket-game: rugged, bumpy faces where each stretch of cliff feels like its own place. Overhangs are not needed.
- **No slab or pathing graph, and no giant terraces** of flats and cliffs.
- The model to look at is Pocket's biome landforms: a swamp beside a snowy mountain, or a swamp or desert beside canyon mesas, that tower over you.

### The bake

- The bake includes all five layers: the terrain and the placement of every village, road, labyrinth and so on are downloaded, not derived on the device.
- Terrain tiles are decimated by error, as in Pocket's latest bakes, so triangles go where the land has features. More redundant terrain data to load while moving is an accepted price.
- The download stays reasonable for a Quest. See "Bake size".

### Still procedural at runtime

- Town layouts and houses, creatures, trees, foliage, litter, fish, seaweed, yetis and so on.
- **Trees against the snow:** full density through the first 30% of the snow zone, thinning over the next 40%, nearly absent in the highest 30%.

### Replacing the current world

Once Topher approves the island it replaces the current world. Saves keep their inventory and move the player to the new spawn point.

### The viewer

- A terrain viewer path like Pocket's, for flying around the baked island to get a feel for it.
- It can flip between the layers.
- It can copy the camera coordinates at any position, to paste into a chat.
- A **"Show Graph"** button overlays:

| | Colour | What |
|---|---|---|
| Nodes | Blue | Towns |
| Nodes | Green | Castles, labyrinths, cave entrances, leafkin villages |
| Edges | Blue | Roads |
| Edges | Green | Thinner paths |

## Assumptions, unless Topher says otherwise

- **"Same as Pocket" is a summit of about 220-235 m**, which is what its current macro (`src/v16/world.js`) gives for seeds 1-3.
- **3 km x 3 km is the island's extent, not its land area.** Pocket's island spans 3.4 x 3.2 km and holds about 5 km² of land.
- **Valley depth is measured from the surrounding ground's smoothed height** (blurred over about 200 m): ground above it is left alone, ground below it is raised.
- **The other half of the bowls stay as dry hollows.** Very small dips do not count as bowls.
- **The tree bands are measured by height**, from the local snowline up to the peak of that snow region.
- **5 leafkin entrances**, since no number was given.
- **Dragon roosts are not part of "Show Graph" until their own tick box is on**, since the request does not list them.
- **The viewer is `/terrain-v4`**, and the game keeps its current world until Topher approves the island.

## Bake size

**Recommendation: a 2 m height map plus decimated tiles down to 16 m, about 16 MB to download in all.** Stopping at 32 m makes it about 9 MB. Today's equivalent is about 4.5 MB.

| Part | Download (gzipped) | In memory |
|---|---|---|
| Height map at 2 m (`height.bin`, baked) | 1.94 MB | 16.8 MB a copy as 32-bit floats; only tiles near the player need to be in the workers |
| Decimated tiles, 16 m to 2048 m (estimate) | 14 MB | about 18 MB, held once |
| Places (`plan.json`, baked) | 0.07 MB, 0.03 gzipped | small |
| Terrain buffers on the GPU | none | about 17 MB, as today |

The finest baked tile decides the tiles' size. Each tile keeps removing points until its worst error reaches a tolerance:

| Level | Tiles | Worst error today | Download at 10 cm tolerance | At 5 cm |
|---|---|---|---|---|
| 64 m and up | | | 2.0 MB | |
| 32 m | 5,491 | 0.27 m | 4.7 MB | 4.8 MB |
| **16 m** | 20,756 | 0.11 m | **7.4 MB** | 15.5 MB |
| 8 m | 80,573 | 0.03 m | 6.0 MB | 14.5 MB |

- **Why not down to 8 m.** Today's even grid is already within 3 cm there, so nothing would look sharper; 8 m tiles would only save triangles, for 6 MB or more. The device would also rebuild tiles every few steps, and the ground that close changes at runtime (town pads, roads, cave clefts), which a baked tile does not know about.
- **Why 16 m is worth it.** Its 11 cm error is visible 10-20 m away. At a 10 cm tolerance a tile matches that with 242 triangles in place of 512; holding 5 cm costs another 8 MB.
- **What decimation buys here.** With the same 512 triangles, a decimated tile's typical error is about a third lower than today's even grid, and its worst error is half (32 m tile: 0.14 m against 0.29; 256 m tile: 1.5 m against 3.6). Put the other way, it matches the grid's accuracy with about 55% of the triangles. Pocket gains more because its ground is flat floors beside sheer walls, while this land has bumps everywhere.
- **Why it is so much smaller than Pocket's.** Aurora already bakes its far ground this way, from 256 m tiles up (`src/v2/terrain/tin.js`). A tile is stored as a recipe, 4 bytes a point, and the device looks the heights up. The same tiles stored as finished meshes in Pocket's format would be about 70 MB before compression. Pocket needs that format because its rock overhangs; this land never does.
- **The cost** is that the device rebuilds each tile from its recipe in a worker. It does this now for far tiles, but 32 m and 16 m tiles will come up far more often while walking, so this needs a measurement on the Quest before the cutoff is fixed. The cutoff is one number in the bake.
- **Closest ground,** within about 10 m, stays an even grid computed on the device, as today, with cells down to 0.5 m.
- **No streaming needed:** at this size the whole file loads at boot. It could be split into regions later.
- The finest bumps are not in the height map. The device computes those 4 m apart and closer from the seed (`src/v3/fine.js`), and the tiles are decimated against the land with them included.

Tile figures are measured on Pocket's macro, seed 1, with Layer 2 approximated. The sea floor is stored in 10 cm steps from 3 m down and 50 cm steps from 20 m down, which is most of what keeps `height.bin` small. `stages.bin` (0.77 MB) holds the earlier layers, and only the viewer loads it.

## Findings

### The baked island: seed 2

| | |
|---|---|
| Land | 4.81 km², top at 237 m |
| Slope of the land | half is under 16 degrees, 23% is under 8, 6% is over 35 |
| Valleys | 0.33 as deep as the mountains are tall (0.62 before Layer 2) |
| Lakes / dry bowls | 31 / 30 |
| Snow | 35.0% of the land, from 10 peaks |
| Towns | 15, 5 of them in the snow, at least 319 m apart |
| Castles / roosts | 8 at least 770 m apart / 8 at least 845 m apart; 95% of the land is within 719 m of a roost |
| Caves / labyrinths / leafkin | 20 / 20 / 5, at least 225 / 406 / 900 m apart |
| Roads and paths | 16 roads join every town; 53 paths reach every other place except the roosts |

- Seeds 1, 2 and 4 fit 15 towns; 3 and 6 fit 14, 7 fits 13, 5 fits 12. Everything else fits on all seven. Seed 4 is the runner-up, with bigger lakes.
- **Natural rock faces are scarce:** only 2 spots were steep enough for a cave mouth. The generator picks 20 steep hillsides and carves a short face into each, which then passes the game's own cave test.
- Castles pass the game's own test for a castle site.

### Gentle ground

How the easing works: split the land into its broad shape (wider than about 60 m) and its bumps. Inside a chosen region, pull only the broad shape most of the way to a smoother surface that keeps the region's natural tilt, and leave the bumps alone. Regions are picked where that moves the least earth, have irregular outlines, and fade out over about their own radius again. Castles and labyrinths are eased the same way, the castles more strongly.

- The 40 eased regions keep all of their small bumps (finer than about 6 m), labyrinths about 90% and castles about 65%. `scripts/check-terrain-v4.mjs` holds a floor under each.
- Average steepness does not drop, so the land between the regions does not need to be made steeper.

### Why the peaks fall short of Pocket's

Layer 1 is Pocket's first layer and nothing more. Pocket's towering land comes from its second layer, the landforms each biome adds (`LAND` in `../pocket-game/src/v16/world.js`), which v4 does not have. Both games sampled every 4 m, Pocket seed 1 against v4 seed 2:

| | Land over 45° | Land over 60° | Biggest drop within 12 m, steepest 1% of places | Angle up to the skyline within 250 m, from gentle ground (typical / top 10%) |
|---|---|---|---|---|
| Pocket, first layer only | 0.8% | 0% | 12 m | 17° / 27° |
| v4 | 1.6% | 0% | 13 m | 17° / 28° |
| Pocket with landforms | 10.5% | 4.4% | 38 m | 21° / 44° |
| Pocket's canyon alone | 33% | 16% | 51 m | 40° / 61° |

Those landforms are plain height functions, one height for each spot, so a height map can hold them.

### Proposed, not agreed: landforms first, then rock faces

1. A landform layer between layers 1 and 2: crag massifs, cliff bands with rubble at the foot, and mesas, each in a few chosen regions beside gentle ground. Layer 2's valley raising is held off inside them.
2. Where the ground is steeper than about 50-55°, the baked tiles carry real rock-face geometry pushed sideways as well as up, pinned to the height map at rim and foot. The height map stays the ground for placement, roads, water and creatures.

### Where the code is

| Piece | File |
|---|---|
| Layers 1, 2 and the eased regions | `src/v4/macro.js`, `src/v4/shape.js` |
| Lakes and snow | `src/v4/waters.js` |
| Places, roads and paths | `src/v4/places.js` |
| All of it in order | `src/v4/generate.js` |
| The bake: `node scripts/bake-terrain-v4.mjs [seed]` | `src/v4/bake.js`, into `public/world-v4/` |
| The baked island as the engine's height map and layers | `src/v4/window.js`, `src/v4/doc.js` |
| The viewer | `terrain-v4.html`, `src/v4/main.js`, `src/v4/graph.js` |
| The gate | `scripts/check-terrain-v4.mjs` |

### Values tied to the old map

- The start position (`SPAWN` in `src/v2/config.js`) is hand-picked.
- `TOWN.realZ` in `src/v2/layers/towns.js` keeps towns, roads and castles off a mirrored strip the island will not have.
- No tree stands below 25 m elevation (`PLACEMENT.minElev` in `src/v2/layers/forest.js`), which would leave the island's lowlands bare if the sea is at 0.
- Tree thinning is fixed at 70 m and 220 m above the snowline (`TREELINE`, same file), and becomes the 30/40/30 rule. The distant ground's green tint reads the same rule, so they stay matched.
- The village planner's "above the snow" test uses one base height, not the local snowline.
- `public/world/summits.json`, which places the summit clouds, needs rebaking.
- Saved games hold positions in the old world. `migrateSave` in `src/v2/main.js` is where they move to the new start.

## Build order

1. Built: layers 1 and 2, the eased regions, the 2 m height map, and the viewer.
2. Built: layers 3 and 4.
3. Built: layer 5 and "Show Graph".
4. Next: cliffs and peaks, until Topher likes the island's shape.
5. The decimated tiles, with their rebuild cost measured on the Quest 2.
6. The game itself on the island: trees against the snow, start position, saves, checks, and a frame-rate trace on the Quest 2.
