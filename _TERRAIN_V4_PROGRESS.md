# Terrain v4: a generated, baked island

Replaces the hand-edited height map that came from Skyrim (`public/world/height.png`) with an island the project generates itself and bakes.

**Status: all five layers, the cliffs and peaks, the bake and the viewer at `/terrain-v4` are built. Topher likes the network of roads, villages and castles and the cliffs' look; the cliffs are now tamed to be climbable and the cone doubled, for Topher to judge. The game still runs on its current world.**

## Requirements

### The layers

1. **Massif and jitter.** Like pocket-game: a 3 km x 3 km island in the sea with a central cone massif twice the height of the Pocket one. Octaves of jitter, at Pocket's own amplitudes, are then applied to the height at each place, finer and finer, until it is a mountainscape.
2. **Valley shaping.** Layer 1 makes valleys symmetrical to the peaks, like rugged V-shapes. Layer 2 smooths them into curves: valleys are gently raised so they are only 1/3 as deep as the mountains are tall, and their centres are raised more than their rims.
3. **Lakes** in a random half of the bowls. No rivers for now.
4. **Snowline.** A flat line halfway from the sea to the highest peak, moved by a cloud (Perlin) texture over the whole island, repeating at most four times: mid-grey leaves the line where it is, white brings it down by 40% of the way to the sea, black lifts it by 40% of the way to the peak. The flat line's height is then set so snow covers about 33% of the land. Some higher patches stay bare and green, some lower ones are snow-locked. Topher will tune the numbers after a look.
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
- **The mountains are generally climbable:** there is some hope of finding a way up, though none is guaranteed. No mesas walled all round by 50 m cliffs.
- The models are Pocket v6.1's jagged mountain peaks, and Pocket's biome landforms: a swamp beside a snowy mountain, or a swamp or desert beside canyon mesas, that tower over you.
- The valleys between stay flat enough for paths and villages.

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

- **"Twice Pocket's cone" is the bare cone's height**, 300 m against the 150 of Pocket's macro (`src/v16/world.js`); the jitter keeps Pocket's amplitudes.
- **3 km x 3 km is the island's extent, not its land area.** Pocket's island spans 3.4 x 3.2 km and holds about 5 km² of land.
- **Valley depth is measured from the surrounding ground's smoothed height** (blurred over about 200 m): ground above it is left alone, ground below it is raised.
- **The other half of the bowls stay as dry hollows.** Very small dips do not count as bowls.
- **The tree bands are measured by height**, from the local snowline up to the highest peak.
- **The cloud texture is three octaves of gradient noise, 900 m across at its broadest, never repeating,** and its levels are stretched so its darkest and lightest over the island are full black and white.
- **5 leafkin entrances**, since no number was given.
- **Dragon roosts are not part of "Show Graph" until their own tick box is on**, since the request does not list them.
- **The cliffs take v6.1's shapes in grey rock and snow**, with no red canyon.
- **The viewer is `/terrain-v4`**, and the game keeps its current world until Topher approves the island.

## Bake size

**Recommendation: a 2 m height map plus decimated tiles down to 16 m, about 16 MB to download in all.** Stopping at 32 m makes it about 9 MB. Today's equivalent is about 4.5 MB.

| Part | Download (gzipped) | In memory |
|---|---|---|
| Height map at 2 m (`height.bin`, baked) | 2.07 MB | 16.8 MB a copy as 32-bit floats; only tiles near the player need to be in the workers |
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

Tile figures are measured on Pocket's macro, seed 1, with Layer 2 approximated and no cliffs, so they need measuring again on the present island. The sea floor is stored in 10 cm steps from 3 m down and 50 cm steps from 20 m down, which is most of what keeps `height.bin` small; heights are centimetres from 200 m, so -127 m to 527 m fit. `stages.bin` (1.25 MB) holds the earlier layers, and only the viewer loads it.

## Findings

### The baked island: seed 1

| | |
|---|---|
| Land | 5.07 km², the cone 312 m, the highest peak 367 m |
| Slope of the land | 3.6% is over 50 degrees (her limit), 1.1% over 60, 19% under 12 |
| Peaks | 25 stand at least 25 m over their surroundings, 11 of them above half the summit; 19 have a way up 6 m wide under 48 degrees |
| Cliffs | the fall line over 50 degrees is 14 m high in the middle, 33 m at the 90th percentile, 52 m at the 99th |
| Valleys, before the cliffs | 0.32 as deep as the mountains are tall (0.65 before Layer 2) |
| Lakes / dry bowls | 36 / 35 |
| Snow | 33.0% of the land; the line runs 51-198 m about a base of 86 m |
| Towns | 15, 5 of them in the snow, at least 386 m apart |
| Castles / roosts | 8 at least 820 m apart / 8 at least 588 m apart; 95% of the land is within 670 m of a roost |
| Caves / labyrinths / leafkin | 20 / 20 / 5, at least 306 / 274 / 905 m apart |
| Roads and paths | 17 roads join every town, the steepest stretch 38%; 53 paths reach every other place except the roosts |

- Seeds 1, 2, 3, 4, 8 and 10 all fit 15 towns and everything else. Peaks with a way up: 26/34 on seed 1, 19-31 of 21-35 on the others (counted from 25 m over the ring, so more than the gate's).
- The generator picks 20 steep hillsides for caves and carves a short face into each, which then passes the game's own cave test.
- Castles pass the game's own test for a castle site.

### Gentle ground

How the easing works: split the land into its broad shape (wider than about 60 m) and its bumps. Inside a chosen region, pull only the broad shape most of the way to a smoother surface that keeps the region's natural tilt, and leave the bumps alone. Regions are picked where that moves the least earth, have irregular outlines, and fade out over about their own radius again. Towns, castles and labyrinths are eased the same way, the castles most strongly; a lake's bed is left alone.

- The 40 eased regions keep all of their small bumps (finer than about 6 m), labyrinths about 90% and castles about 65%. `scripts/check-terrain-v4.mjs` holds a floor under each.
- Average steepness does not drop, so the land between the regions does not need to be made steeper.

### How the cliffs and peaks work

`src/v4/rock.js`, run after the eased regions and before lakes, snow and places. The octaves of layer 1 are smooth noise, which rounds every summit; this layer adds creased shapes.

1. Pick irregular patches of land for rock, and keep them out of the eased regions. Each patch is alps (the high middle), crags or mesas.
2. Raise alps the v6.1 way: steep flanks from the patch's edge, levelling off inward, times ridged noise, whose creases make the crests and gullies.
3. Stand each patch on a cliff at its foot, in two tiers of varying height with rubble below.
4. Break the faces with 44 m tilted facets and angular blocks from 30 m down to 7 m.
5. Settle the rock like scree: no texel may stand more than a set slope over its neighbour. Where a stretch of edge is a cliff that slope is about 70 degrees; elsewhere, and on sloping ledges every 36 m or so of height, it is 39 degrees, under her 50, so long faces are parted and most masses have a way up. The finer facets (19 m and 8 m) go on after, so gentle ground keeps its grain.

### Against Pocket v6.1

How v6.1 made its peaks (`riseOf` and `rockFloor` in `../pocket-game/src/v6-1/plan.js`): its island is a plan of nearly flat floors with rock filling all the space between them, 44% of the land. A peak's height comes from how far it is from the rock's edge, times ridged noise. Because the rock stands right beside flat floor, it towers. Its finished mesh then pushed the faces sideways too, which a height map cannot hold.

Every row sampled at 4 m. "Skyline" is the angle up to the highest ground within 250 m, seen from gentle ground.

| | Top | Over 45° | Over 60° | Biggest drop within 12 m (typical / top 10% / top 1%) | Skyline (typical / top 10% / top 1%) |
|---|---|---|---|---|---|
| v4 without this layer | 218 m | 0.7% | 0% | 4 / 8 / 12 m | 17 / 26 / 34° |
| **v4** | 363 m | 6% | 1% | not measured again | 22 / 34 / 46° |
| Pocket v6.1 | 406 m | 25.5% | 10.9% | 8 / 29 / 59 m | 34 / 60 / 74° |
| Pocket v16 with landforms | 260 m | 10.5% | 4.4% | 5 / 16 / 38 m | 21 / 44 / 64° |

- v6.1 is taller and steeper, and 47% of it is under 8 degrees against v4's 11%. Those floors are what Topher judged "uncannily flat and artificial".
- v4's faces are more broken up; v6.1's height map alone is smoother, with long vertical pleats.
- To move v4 toward v6.1: more land as rock (`from` in `STYLE`), taller alps, and taller cliffs at the foot (`wall`).

### Proposed, not agreed: rock faces

Where the ground is steeper than about 50-55°, the baked tiles carry real rock-face geometry pushed sideways as well as up, pinned to the height map at rim and foot. The height map stays the ground for placement, roads, water and creatures. Without it a near-vertical face is stretched between points 2 m apart, and shows vertical pleats up close.

### Detail at a distance

The engine draws ground coarser with distance: at 3 degrees a triangle, a peak 600 m away is in cells of 16 m or more and loses its ridges. The viewer's "fine ground far off" box (on by default, never in the headset) draws cells of 1.2 degrees instead, so the shape can be judged. The decimated tiles are the way to get that detail on a Quest.

### Where the code is

| Piece | File |
|---|---|
| Layers 1, 2 and the eased regions | `src/v4/macro.js`, `src/v4/shape.js` |
| Cliffs and peaks | `src/v4/rock.js` |
| Lakes and snow | `src/v4/waters.js` |
| Places, roads and paths | `src/v4/places.js` |
| All of it in order | `src/v4/generate.js` |
| The bake: `node scripts/bake-terrain-v4.mjs [seed]` | `src/v4/bake.js`, into `public/world-v4/` |
| The baked island as the engine's height map and layers | `src/v4/window.js`, `src/v4/doc.js` |
| The viewer | `terrain-v4.html`, `src/v4/main.js`, `src/v4/graph.js` |
| The gate | `scripts/check-terrain-v4.mjs` |

### Values tied to the old map

- The start position (`SPAWN` in `src/v2/config.js`) is hand-picked for the old map. The island's is in `plan.spawn`, picked by Topher for seed 1 (`PICKED` in `src/v4/generate.js`): a beach on the west coast at -1408.9, -127.8, facing the central massif across a bay, with a boat floating 10 m behind her for anyone who wants to go boating. The game does not place that boat yet; the plan is to seat it through the rowboats' moorings (`Rowboats.moorings`), so it is boarded and synced like any other boat.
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
4. Built, for Topher to judge: cliffs and peaks in the height map, made climbable, on the doubled cone. The rock faces wait on that.
5. The decimated tiles, with their rebuild cost measured on the Quest 2.
6. The game itself on the island: trees against the snow, start position, saves, checks, and a frame-rate trace on the Quest 2.
