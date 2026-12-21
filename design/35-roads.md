# §35 -- Roads, names, bridges and signposts

The overworld's towns (§32) are joined by one web of winding dirt roads, and a thinner trail runs from every cave, labyrinth, castle and leafkin hollow to the web. The routes come with the island; the town layouts, heights at the joins, forks and signposts are laid from them at build time into `world/plan.json`, so every client has the same ones and nothing is saved. Where roads fork, a signpost on a cairn names the nearest towns.

## The files

| piece | where |
|---|---|
| the routes: which towns join and the way each road and path takes | `src/v4/places.js` `ROAD`, `PATH`; baked in `public/world-v4/plan.json` `roads`, `paths` |
| names (three-free) | `src/v2/layers/names.js` `nameTowns` |
| the web: forks, towns' arms, ways (three-free) | `src/v2/layers/roads.js` `roadLines`, `townArms`, `planRoads`, `ROAD`, `STONE_BRIDGE` |
| trails (three-free) | `src/v2/layers/trails.js` `layTrails`, `TRAIL` |
| signposts' placement (three-free) | `src/v2/layers/signs.js` `planSigns` |
| all of it in order, and the baked file's format | `src/v2/layers/world-plan.js`; `scripts/bake-world-plan.mjs` |
| bridge meshes and walk layer | `src/v2/render/bridges.js` `Bridges`, `BRIDGE_BANDS` |
| signposts | `src/v2/render/signposts.js` `Signposts`, `SIGN` |
| boot | `main.js` `applyWorldPlan` (overworld only); `window.v2roads`; the debug row "road network lines" (`buildRoadLines`) |
| gate | `scripts/check-roads.mjs` |

## Names

Each town gets one Nordic compound, prefix plus suffix, unique across the map. `features` lists what the town stands near, strongest first: the sea or a lake within 300 m, a river within 300 m, the snow line, a cliff (slope over 1.2) within 180 m, a valley (35 m under the 400 m ring), and always `plain` last. The suffix names the strongest (Selvik, Gråhammar, Djupdal), and the prefix comes from another of the town's features half the time, else from the plain pool. A name already taken, or one whose halves repeat (Steinstein), is rolled again, widening to any feature after 20 tries.

## The network

1. **The routes** are searched on the island as it is generated (`places.js`), on an 8 m grid. Cost rises with grade (`ROAD.grade` 0.07, nothing over `steep` 0.28 as the grid reads it), and ground a road already uses costs `reuse` (0.45) of the usual, so roads merge and fork rather than run side by side. A pair of towns more than 1 km apart, or already joined within `detour` (1.5x) their distance, is skipped once the web holds together. Paths search the same way with looser limits (`PATH`), each to the nearest road or path.
2. **Forks** (`roadLines`). A road's end within 6 m of a town's middle is that town's. Any other end is a fork: it is moved to the nearest point of the nearest other road, and the move eases out over its last 5 points. The two roads share that one point array, so everything after knows a junction by identity.
3. **Towns take their arms** (`townArms`, §32 Roads). Out of a clearing a road starts level with it and eases to its own height over `ROAD.rise` (20 m).
4. **Ways** (`planRoads`). What the towns leave is cut at every fork into ways between nodes, each a `road<n>` record at half-width 2.
5. **Trails** (`layTrails`). Each runs straight out of its door for 10 m, so it meets an arch, a gate or a ramp square, then follows its path to the road, town clearing or earlier trail it ends at. Half a road wide.

## Bridges

The island has no rivers and its roads go round its lakes, so `planRoads` lays no bridge. The drawing stands ready for one: a bridge is the shipped mesh placed as §34 says. Its origin sits on the centre line at the water, and local +x runs along the road. The scale is:
- x: the river's drawn width over 14, from 0.7 to `stretch` (1.8);
- y: the mean tip height over the water, divided by 3 and clamped to 0.7..1.3;
- z: the road width over 3.2.

Water wider than one span stretches to, a river past 25.2 m or a lake past 30.6 m between its tips, is crossed on a straight chain of the fewest spans end to end that keep x within `stretch`, x scaled to share the width, each span's ends meeting the next at the same height, and no ground standing through the deck between the tips.

Each tip sits 8.5·sx from its span's centre. A straight approach record (feather 1) from the bank node to the tip cuts or fills the bank to the bridge's end height, `level + 3·sy`, so the deck and the road meet. `Bridges` swaps the three LODs at 70 / 260 m, hides a bridge past 1500 m, and lifts a river's drawn mesh with its far-terrain raise (`WaterSurfaces.riverLiftAt`) so the water never swallows it from the air. It is a walk stone layer at the true height: the deck is a level floor, and the parapets are stone to their top.

## Signposts

Every node where three or more ways meet gets a signpost. A town's stub counts as one of the ways, and bank nodes are skipped. Its boards name 3-5 towns by road distance, starting with the nearest town down each way, then the nearest overall, then sorted nearest first. Each board is an arrow turned to the way it names. The post stands 3.4 m off the fork, in the widest gap between the ways, at the end of a half-width 1.5 m spur record. The spur keeps the verge's crowded trees (trees.js `ROAD`) off the cairn. A way still longer than 500 m gets evenly spaced waymarks, so no stretch between signs exceeds 500 m. A waymark is the same post on alternate verges, naming the nearest town each way and then the nearest by road from either end. Names are drawn once to a canvas atlas, dark brown on planked wood, and read from both faces. A post is built when the eye is within 60 m of its foot (3D, so not from the air) and dropped past 70 m.

## Numbers on the island

The web has 27 ways, 12.5 km of road, 11 forks, and 26 signposts of which 15 are waymarks. It joins all 15 towns and leaves no stub unused. The steepest stretch climbs 0.38 and the sharpest fork is 30 degrees, both looser than the gates held the old map to, because the island is steeper. 53 trails: 20 to caves (the longest 647 m), 20 to labyrinths, 8 to castles, 5 to leafkin. Opening the island and laying it all takes about 1.5 s; the game reads the baked plan instead.

## Open

- The bridge's post lights and flames (`meta.lights`) are not lit.
