# Terrain v4: a generated, baked island

The game's world: an island the project generates and bakes itself, in place of the hand-edited height map that came from Skyrim (kept in `reference/old-world/`).

**Status: the game runs on the island, with its places and its decimated terrain tiles. It is not deployed. What is left is a look and a frame-rate trace on the Quest 2.** The viewer at `/terrain-v4` flies round the same island.

## Requirements

### The layers

1. **Massif and jitter.** Like pocket-game: a 3 km x 3 km island in the sea with a central cone massif twice the height of the Pocket one. Octaves of jitter, at Pocket's own amplitudes, are then applied to the height at each place, finer and finer, until it is a mountainscape.
2. **Valley shaping.** Layer 1 makes valleys symmetrical to the peaks, like rugged V-shapes. Layer 2 smooths them into curves: valleys are gently raised so they are only 1/3 as deep as the mountains are tall, and their centres are raised more than their rims.
3. **Lakes** in a random half of the bowls. No rivers for now.
4. **Snowline.** A flat line halfway from the sea to the highest peak, moved by a cloud (Perlin) texture over the whole island, repeating at most four times: mid-grey leaves the line where it is, white brings it down by 40% of the way to the sea, black lifts it by 40% of the way to the peak. The flat line's height is then set so snow covers about 33% of the land. Some higher patches stay bare and green, some lower ones are snow-locked. Topher will tune the numbers after a look.
5. **Places.** Villages, roads, labyrinths, castles, dragon roosts, 20 leafkin village entrances and cave entrances. 35% of villages are above the snowline. About 15 towns, 8 castles, 20 cave entrances, 20 labyrinths, and at least 8 dragon roosts spread evenly round the island.
   - A hilltop may be flattened in a castle's footprint to make room for it.
   - A labyrinth gets a smoothed, gentle flattening, never a tabletop and never fully erasing the bumps and dips.
6. **Extra lakes.** Wherever she stands, some water (a lake or the coast) should be within 300 m. Where none is, a soft brush presses a hollow into a spot that suits one, and it is filled. All lakes, the bowls' own included, read as small lakes and not ponds: most are at least 5 m deep at their deepest. The brush keeps the ground's own bumps and jaggedness. The lakes should not feel artificial, and have fish in them. A lake's sheet of water always runs on under its banks. One long continuous slope may have to go without.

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

- The bake includes all six layers: the terrain and the placement of every village, road, labyrinth and so on are downloaded, not derived on the device.
- Terrain tiles are decimated by error, as in Pocket's latest bakes, so triangles go where the land has features. More redundant terrain data to load while moving is an accepted price.
- The download stays reasonable for a Quest. See "Bake size".

### Still procedural at runtime

- Town layouts and houses, creatures, trees, foliage, litter, fish, seaweed, yetis and so on.
- **Trees against the snow:** full density through the first 30% of the snow zone, thinning over the next 40%, nearly absent in the highest 30%.

### Replacing the old world

Saves keep their inventory only, and move the player to the new spawn point. She starts on the mainland facing the centre massif, with a boat floating behind her for anyone who wants it. The sea floor stays as it is.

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
- **The other half of the bowls stay as dry hollows,** except where an extra lake is wanted. Very small dips do not count as bowls.
- **The tree bands are measured by height**, from the local snowline up to the highest peak.
- **The cloud texture is three octaves of gradient noise, 900 m across at its broadest, never repeating,** and its levels are stretched so its darkest and lightest over the island are full black and white.
- **Dragon roosts are not part of "Show Graph" until their own tick box is on**, since the request does not list them.
- **The cliffs take v6.1's shapes in grey rock and snow**, with no red canyon.
- **The viewer is `/terrain-v4`.**

## Bake size

| Part | Download | In memory |
|---|---|---|
| Height map at 2 m (`world-v4/height.bin`) | 2.07 MB | 8.4 MB a copy, centimetres as 16-bit integers; one on the main thread and one in each of the two terrain workers |
| Sea floor beyond it (`sea.bin`) | 4 KB | small |
| Places (`plan.json`) | 86 KB | small |
| Towns, roads, trails, signs laid out on them (`world/plan.json`) | 0.7 MB | small |
| Decimated tiles, 16 m and up (`world/far-tiles.bin`) | 6.1 MB | the same, held once |

About 9 MB before compression, against the 16 MB agreed. `stages.bin` (1.44 MB) holds the earlier layers and only the viewer loads it.

- **Everything loads at boot.** The heights are small enough to hold whole, so nothing pages in while moving.
- **The tiles** are drawn from 16 m across up, each with at most the 640 triangles an even grid would use. How they are made, stored and kept fresh, with their size and error by level: `design/18-v2-world.md` "Terrain tiles are baked". They are smaller than first estimated because a tile stores only which points it uses, about a byte each; the device looks the heights up.
- **Closest ground** (chunks of 8 m and under) is an even grid computed on the device, already within 3 cm. So are the tiles of 64 m and under that a road, field, or hearth or torch glow touches, and most of the open sea floor.
- **What it buys:** the skyline between 10 m and 3 km away is wrong by under 2 pixels on average, where an even grid with the same triangles is wrong by 5 to 6.
- **What it costs:** the terrain worker takes about 1.7 times as long per tile as per grid chunk (0.7-1.5 ms on a Mac). Not yet measured on a Quest 2.
- The finest bumps are not in the height map. The device computes those 4 m apart and closer from the seed (`src/v3/fine.js`), and the tiles are decimated against the land with them included.
- The sea floor is stored in 10 cm steps from 3 m down and 50 cm steps from 20 m down, which is most of what keeps `height.bin` small.

## Findings

### The baked island: seed 1

| | |
|---|---|
| Land | 5.07 km², the cone 312 m, the highest peak 367 m |
| Slope of the land | 3.6% is over 50 degrees (her limit), 1.1% over 60, 19% under 12 |
| Peaks | 25 stand at least 25 m over their surroundings, 11 of them above half the summit; 19 have a way up 6 m wide under 48 degrees |
| Cliffs | the fall line over 50 degrees is 14 m high in the middle, 33 m at the 90th percentile, 52 m at the 99th |
| Valleys, before the cliffs | 0.32 as deep as the mountains are tall (0.65 before Layer 2) |
| Lakes | 43: 32 in widened bowls and 11 extra. The middling one is 114 x 65 m and 7.8 m deep; every one is at least 5 m deep, the deepest 30 m, a crater at (61, -279) |
| Distance to water, the coast included | half the land is within 64 m, and none is over 300 m |
| Snow | 32.7% of the land; the line runs 51-198 m about a base of 86 m |
| Towns | 15, 5 of them in the snow, at least 272 m apart |
| Castles / roosts | 8 at least 820 m apart / 8 at least 588 m apart; 95% of the land is within 670 m of a roost |
| Caves / labyrinths / leafkin | 20 / 20 / 20, at least 306 / 293 / 345 m apart |
| Roads and paths | 16 roads join every town, the steepest stretch 38%; 68 paths reach every other place except the roosts |

- Seeds 1, 2, 3, 4, 8 and 10 all fit 15 towns and everything else. Peaks with a way up: 26/34 on seed 1, 19-31 of 21-35 on the others (counted from 25 m over the ring, so more than the gate's).
- The generator picks 20 steep hillsides for caves and carves a short face into each, which then passes the game's own cave test.
- Castles pass the game's own test for a castle site.
- Leafkin entrances stand on ground under 20 degrees, one to a 300 m tile: the boulder bed (`src/v2/render/rocks.js`) throws on any other.

### Gentle ground

How the easing works: split the land into its broad shape (wider than about 60 m) and its bumps. Inside a chosen region, pull only the broad shape most of the way to a smoother surface that keeps the region's natural tilt, and leave the bumps alone. Regions are picked where that moves the least earth, have irregular outlines, and fade out over about their own radius again. Towns, castles and labyrinths are eased the same way, the castles most strongly; a lake's bed is left alone.

- The 40 eased regions keep all of their small bumps (finer than about 6 m), labyrinths about 90% and castles about 65%. `scripts/check-terrain-v4.mjs` holds a floor under each.
- Average steepness does not drop, so the land between the regions does not need to be made steeper.

### How the lakes are widened and added

`src/v4/ponds.js`, run last. It moves no place, road or path: the brush and the water both keep off all of them. `plan.bowls` holds the bowls' lakes as layer 3 finds them, for the viewer; `plan.lakes` holds the final ones, which the game uses.

- The brush is an uneven oval, narrower and longer along the contour on a slope. It only takes height away, by one smooth amount and 18 m at most, so the bumps stay on the bed and banks.
- Each bowl's lake is widened first, up to 2.2 times. Four of the 36 (l13, l19, l24 and l33) have no room for a small lake between the places and ways round them, and are left dry.
- The extra ones follow: two rounds for land over 300 m from water, then one where broad, gentle ground over 200 m from water invites them.
- The water stands 1.5 m under its lowest way out, and its sheet runs on to where the ground is 1.4 m over it. Both are read off a copy of the ground lowered to each texel's lowest neighbour, so the sheet's edge stays buried on steep banks too, 0.96 m under at the least. The gate walks every edge against the ground with its finest bumps.
- Every lake holds fish, 25 to 304 of them.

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

The engine draws ground coarser with distance: at 3 degrees a triangle, a peak 600 m away is in cells of 16 m or more and loses its ridges. The decimated tiles put those triangles on the ridges instead, which brings most of the skyline back at the same count. The viewer's "fine ground far off" box (on by default, never in the headset) draws cells of 1.2 degrees.

### Where the code is

| Piece | File |
|---|---|
| Layers 1, 2 and the eased regions | `src/v4/macro.js`, `src/v4/shape.js` |
| Cliffs and peaks | `src/v4/rock.js` |
| Lakes and snow | `src/v4/waters.js` |
| Lakes widened and added | `src/v4/ponds.js` |
| Places, roads and paths | `src/v4/places.js` |
| All of it in order | `src/v4/generate.js` |
| The bake: `node scripts/bake-terrain-v4.mjs [seed]` | `src/v4/bake.js`, into `public/world-v4/` |
| The baked island as the engine's height map and layers | `src/v4/world.js`, `src/v4/window.js`, `src/v4/doc.js` |
| Towns, roads, trails, castles and labyrinths laid on the given places | `src/v2/layers/world-plan.js`, baked by `scripts/bake-world-plan.mjs` |
| The decimated tiles | `src/v2/terrain/tin.js`, baked by `scripts/bake-far-tiles.mjs` |
| The island opened in node, for gates and probes | `scripts/lib/island.mjs` |
| The viewer | `terrain-v4.html`, `src/v4/main.js`, `src/v4/graph.js` |
| The gates | `scripts/check-terrain-v4.mjs`, `check-island-life.mjs` (sea floor life), `check-v2-far-tiles.mjs`, `check-world-plan.mjs` |

### Moving the game over

- **The start** is `plan.spawn`, picked by Topher for seed 1 (`PICKED` in `src/v4/generate.js`): a beach on the west coast at -1408.9, -127.8. The boat behind her is one of the rowboats' moorings, so it is boarded and synced like any other.
- **Trees** follow the 30/40/30 rule from the local snowline (`TREELINE` in `src/v2/layers/forest.js`), and grow down to 1.5 m above the sea.
- **Saves** from the old world keep the inventory and nothing else (`src/v2/saves.js`).
- **No bridges:** the island has no rivers and its roads go round the lakes.
- **`public/world/summits.json`** still lists the old map's summits. Only the cloud wreaths read it, and they are switched off.

## Build order

1. Built: layers 1 and 2, the eased regions, the 2 m height map, and the viewer.
2. Built: layers 3 and 4.
3. Built: layer 5 and "Show Graph", and layer 6, the lakes widened and added.
4. Built: cliffs and peaks in the height map, made climbable, on the doubled cone. The rock faces are proposed, not agreed.
5. Built: the decimated tiles. Open: their worker cost on the Quest 2.
6. Built: the game on the island. Open: a look in the headset, and frame-rate traces on the Quest 2 at 3.0 and 2.0 degrees a triangle.
