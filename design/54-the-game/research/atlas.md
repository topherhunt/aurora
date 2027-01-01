# Atlas of the shipped island

Coordinates are world metres. North is -z, east is +x (src/v2/talk/world.js:17-19). y is elevation in metres, sea = 0. Map: `design/54-the-game/research/island-map.jpg`. Raw data: `atlas.json`, produced by `node design/54-the-game/research/atlas.mjs` (about 50 s) from `planShipped()` (scripts/lib/island.mjs); walking distances from `node design/54-the-game/research/walks.mjs`.

## 1. The world

- The island is a baked file set made once from seed 1: `public/world-v4/` (height.bin, a 2 m grid in centimetres over a 4096 m window, src/v4/grid.js; sea.bin; plan.json; stages.bin), loaded by src/v4/fetch-island.js. WORLD_SIZE is 8192 m with sea floor outside the window (src/v2/config.js).
- Fine detail, props, forest, town layouts, roads and cave interiors derive from SEED 20260824 (src/v2/config.js). Everything in this atlas is **identical for every player and session**.
- Town layouts, names, roads, paths, castles, labyrinths, cave clefts and leafkin doors are laid by `planWorld()` (src/v2/layers/world-plan.js), baked at build by scripts/bake-world-plan.mjs and re-laid live if inputs differ (src/v2/main.js:6645-6655).
- Land 4.81 km2. The main island spans about 3.0 km east-west (x -1420 to 1624) and 2.7 km north-south (z -1268 to 1440): a ragged, many-inletted coast around a central snow massif, with peninsulas to the southwest (Hvalfjord), southeast (Storstrand) and northeast (Tangnes), and about 10 real islets.
- Summit about 364 m on this 4 m sampling (367 m in _TERRAIN_V4_PROGRESS.md) at (52, -4).
- Land by height (km2): under 5 m 0.42, 5-50 m 2.06, 50-120 m 0.98, 120-220 m 0.95, above 220 m 0.4.

### Regions and biomes

The shipped island has **no desert, swamp or jungle**; those live only in the old viewer's src/v3/biomes.js. What it has:

| region | where | share of land | look |
|---|---|---|---|
| Snow massif | the centre, x -650 to 600, z -650 to 750, plus an east lobe to (700, 400) | 33% snow | white ground, bare grey rock walls, high tarns; snowline about 86 m, varying regionally 51-198 m |
| Forest | the lowland ring | 42% (noise cover over 0.5) | pine and broadleaf, thinning with height (src/v2/layers/forest.js: peak 367, full .3, bare .7) |
| Meadow glades | patches through the forest | most of the remaining lowland | grass, flowers, ferns (src/v2/layers/biome.js, 90 m noise cells) |
| Crags and cliffs | wherever steep | 13% (slope over 0.9) | grey rock, boulders |
| Rock ranges | alps (-82, -112) r520; mesas (-568, 904) r266; mesas (536, 701) r289; mesas (1283, -173) r228; alps (36, -1084) r248; mesas (1231, 635) r225; alps (-582, -923) r289; alps (836, -525) r254 | | alps = jagged, mesas = flat-topped |
| Shore | coast | under 5 m: 0.42 km2 | sand, crabs, seaweed |

There are **no rivers, no overworld waterfalls and no bridges** (src/v4/doc.js `rivers: []`; the bridge code has nothing to span). Flowing water exists only as cave rivers underground.

## 2. Sites (all fixed forever)

### Towns (15)
| id | name | x, z | y | snow | buildings | folk (besides generic villagers) | child hideout |
|---|---|---|---|---|---|---|---|
| town0 | Fagertind | 372, 144 | 143 | yes | 1 inn, 2 longhouse, 7 cottage, 5 hut | potions,inn,farm,thief,jarlsthane,child-villager-2,healer,shepherd,shieldmaiden,herbalist,miner,woodcutter | castle castle0 |
| town1 | Isnut | -350, 806 | 99 | yes | 5 cottage, 1 inn, 2 longhouse, 8 hut, smithy, 2 cellar(s) | smith,potions,inn,farm,farm,healer,jarlsthane,child-villager-2,fisherman,woodcutter,thief,miner | castle castle5 |
| town2 | Gråkam | -206, 145 | 239 | yes | 8 cottage, 1 inn, 2 longhouse, 8 hut, smithy, 1 cellar(s) | smith,potions,inn,farm,thief,battlemage,child-villager-2,hunter,trapper,fisherman,woodcutter | castle castle0 |
| town3 | Rødbre | 358, -396 | 153 | yes | 1 inn, 1 longhouse, 4 cottage, 3 hut, smithy, 1 cellar(s) | smith,potions,inn,farm,farm,trapper,jarlsthane,child-villager-2,guard,healer,thief | castle castle2 |
| town4 | Kvitkam | 468, -110 | 131 | yes | 1 inn, 2 longhouse, 8 cottage, 6 hut, smithy, 2 cellar(s) | smith,potions,inn,farm,farm,healer,guard,child-villager-2,woodcutter,skald,thief,hunter | castle castle2 |
| town5 | Hvalfjord | -1099, 1366 | 6 |  | 6 cottage, 1 inn, 2 longhouse, 5 hut, smithy | smith,potions,inn,farm,healer,guard,child-villager-2,hunter,shieldmaiden,shepherd | castle castle3 |
| town6 | Norrsund | 1299, 243 | 6 |  | 7 cottage, 1 inn, 2 longhouse, 5 hut, smithy, 1 cellar(s) | smith,potions,inn,farm,farm,trapper,shieldmaiden,child-villager-2,guard,hunter,battlemage | castle castle1 |
| town7 | Måsestrand | -1102, 97 | 4 |  | 1 inn, 2 longhouse, 7 cottage, 6 hut, smithy, 1 cellar(s) | smith,potions,inn,farm,thief,shieldmaiden,child-villager-2,trapper,miner,herbalist,guard,skald | castle castle6 |
| town8 | Hjortøy | -284, -1102 | 8 |  | 7 cottage, 1 longhouse, 6 hut, smithy, 1 cellar(s) | smith,potions,inn,farm,farm,trapper,battlemage,child-villager-2,miner,guard,skald | castle castle7 |
| town9 | Tangnes | 1510, -633 | 39 |  | 5 cottage, 1 inn, 2 longhouse, 7 hut, smithy, 1 cellar(s) | smith,potions,inn,farm,healer,shieldmaiden,child-villager-2,hunter,trapper,battlemage,skald | cave system 6 |
| town10 | Storstrand | 1089, 897 | 30 |  | 7 cottage, 1 inn, 2 longhouse, 6 hut, smithy | smith,potions,inn,farm,healer,jarlsthane,child-villager-2,skald,trapper,battlemage | castle castle4 |
| town11 | Steinøy | -701, -621 | 21 |  | 5 cottage, 1 inn, 1 longhouse, 5 hut, smithy, 1 cellar(s) | smith,potions,inn,farm,farm,trapper,jarlsthane,child-villager-2,thief,woodcutter,healer,herbalist,shieldmaiden | castle castle7 |
| town12 | Grimtorp | 993, -368 | 22 |  | 7 cottage, 1 inn, 5 hut, smithy, 1 cellar(s) | smith,potions,inn,farm,farm,skald,jarlsthane,child-villager-2,guard,herbalist,miner | castle castle1 |
| town13 | Bjørnfjord | 455, 693 | 12 |  | 4 cottage, 1 longhouse, 4 hut, smithy | smith,potions,inn,farm,healer,battlemage,child-villager-2,guard,miner,hunter | castle castle0 |
| town14 | Ulvvik | -891, 627 | 16 |  | 5 cottage, 1 inn, 1 longhouse, 7 hut, smithy, 1 cellar(s) | smith,potions,inn,farm,farm,thief,battlemage,child-villager-2,trapper,miner,hunter,jarlsthane | castle castle6 |

Towns have 9-16 houses with furnished interiors, a shop-and-trade cast and a farm field; all have an inn building except Hvalfjord. "Snow" towns: Fagertind, Isnut, Gråkam, Rødbre, Kvitkam.

### Castles (8)
Procedural walk-in castles with about 34 rooms, dungeon, lookout tower with a summit chest, 3-rune wards opened by floating runebooks (design/44, design/46), castle folk (lord, steward, cook, maid, servants, guards, an old guard at the summit, travellers; src/v2/render/castle-folk.js) and a ghost (Lady Ysolde, Sir Brannoc, Mistress Hale, Old Grandsire Orm; src/v2/talk/quests.js).

| id | x, z | y | footprint m |
|---|---|---|---|
| castle0 | -126, 309 | 258 | 28 x 36 |
| castle1 | 1143, 54 | 41 | 32 x 44 |
| castle2 | 181, -681 | 157 | 20 x 36 |
| castle3 | -1129, 1202 | 19 | 24 x 32 |
| castle4 | 1314, 898 | 20 | 20 x 36 |
| castle5 | -175, 1128 | 23 | 32 x 44 |
| castle6 | -971, 34 | 32 | 32 x 36 |
| castle7 | -607, -1032 | 37 | 32 x 36 |

### Dragon roosts (8)
A ring of house-sized boulders with scree and logs, two dragons each (src/v2/render/roosts.js:1-30, dragons.js). Each is seated within 64 m of the spot listed (roosts.js SEAT_REACH), so y is approximate. No path leads to a roost.

| id | x, z | y |
|---|---|---|
| roost0 | 0, -992 | 111 |
| roost1 | -736, -176 | 140 |
| roost2 | 144, 16 | 297 |
| roost3 | 1312, 592 | 60 |
| roost4 | -384, 944 | 103 |
| roost5 | 896, -544 | 81 |
| roost6 | 704, 352 | 174 |
| roost7 | -544, -768 | 109 |

### Caves (20 mouths) and cellar caves
Every mouth is its own system (design/39); 10 more systems are entered only from town cellars. Each is a labyrinth about 650 m across with 110-150 nodes, 4-6 big caverns, drops, up to 3 sumps and often drowned passages. A cave is built 2000 m under its own x, z (src/v2/main.js:5870-5871), so its interior is unrelated to the surface above and systems overlap in plan without meeting. Figures below come from running `planCave` in Node; design/39 notes the browser's caves differ slightly.

| mouth | x, z | y | depth m | biggest cavern w x d x h m | drowned passages | cellar joined |
|---|---|---|---|---|---|---|
| cave0 | -829, -192 | 41 | 40 | 175x152x63 | 0 |  |
| cave1 | -585, 709 | 52 | 73 | 149x131x71 | 0 |  |
| cave2 | 323, -765 | 74 | 48 | 172x111x77 | 1 |  |
| cave3 | 660, 513 | 116 | 58 | 189x80x47 | 0 |  |
| cave4 | -14, 4 | 285 | 55 | 131x115x60 | 0 | Gråkam |
| cave5 | -488, -1066 | 12 | 71 | 154x90x68 | 1 |  |
| cave6 | 1587, -537 | 18 | 38 | 134x91x80 | 0 | Tangnes |
| cave7 | 1383, 679 | 19 | 49 | 190x130x75 | 1 |  |
| cave8 | -335, -490 | 159 | 46 | 135x144x80 | 1 |  |
| cave9 | 71, 824 | 42 | 43 | 148x96x80 | 0 |  |
| cave10 | 597, -251 | 95 | 43 | 146x131x80 | 1 | Kvitkam, Kvitkam |
| cave11 | 774, -703 | 14 | 46 | 172x128x80 | 2 |  |
| cave12 | -552, 196 | 148 | 54 | 121x134x69 | 0 |  |
| cave13 | -62, 402 | 192 | 52 | 182x133x58 | 0 |  |
| cave14 | 151, -445 | 191 | 54 | 188x114x51 | 0 | Rødbre |
| cave15 | -41, -1102 | 26 | 39 | 158x132x77 | 1 |  |
| cave16 | 1233, 100 | 17 | 56 | 130x123x60 | 1 |  |
| cave17 | 1041, 1031 | 17 | 86 | 153x119x80 | 0 |  |
| cave18 | -554, 1255 | 17 | 60 | 140x130x80 | 3 |  |
| cave19 | -524, -249 | 138 | 42 | 127x132x64 | 0 |  |

Cellar-only systems:

| system | under | depth m | biggest cavern |
|---|---|---|---|
| 20 | Isnut, Isnut | 50 | 151x119x64 |
| 21 | Norrsund | 41 | 124x117x72 |
| 22 | Måsestrand | 72 | 150x134x69 |
| 23 | Hjortøy | 70 | 194x118x80 |
| 24 | Steinøy | 74 | 161x122x75 |
| 25 | Grimtorp | 64 | 190x129x80 |
| 26 | Ulvvik | 54 | 120x93x75 |

Cellar plus cave mouth in one system: cave4 (just below the summit) with Gråkam, cave16 with Norrsund. Steinøy's two cellars share system 25.

### Palisade labyrinths (20)
Round mazes of sharpened posts, three green giants each (design/41, src/v2/render/giants.js).

| id | x, z | y | watchtower | outer radius m |
|---|---|---|---|---|
| labyrinth0 | -347, 1158 | 46 | yes | 16 |
| labyrinth1 | 1332, -301 | 32 |  | 21 |
| labyrinth2 | 869, 871 | 10 |  | 21 |
| labyrinth3 | -893, 309 | 37 | yes | 21 |
| labyrinth4 | -222, -906 | 35 |  | 26 |
| labyrinth5 | -57, 547 | 154 |  | 23 |
| labyrinth6 | 915, -847 | 7 | yes | 25 |
| labyrinth7 | 1364, 436 | 20 |  | 23 |
| labyrinth8 | -959, 1280 | 7 | yes | 21 |
| labyrinth9 | -779, -413 | 10 | yes | 23 |
| labyrinth10 | 757, -287 | 38 |  | 16 |
| labyrinth11 | -1292, -13 | 7 | yes | 25 |
| labyrinth12 | 1283, 1008 | 9 | yes | 25 |
| labyrinth13 | 1094, 152 | 25 |  | 19 |
| labyrinth14 | -826, 741 | 12 | yes | 25 |
| labyrinth15 | 310, 485 | 82 |  | 16 |
| labyrinth16 | -700, 1042 | 7 |  | 21 |
| labyrinth17 | 114, 901 | 20 |  | 19 |
| labyrinth18 | -446, -717 | 82 |  | 19 |
| labyrinth19 | 1044, -203 | 23 |  | 26 |

### Leafkin doors (20)
Hollow boulders that lead to the one shared leafkin village room (src/v2/main.js:5157-5160, 6764).

| id | x, z | y |
|---|---|---|
| leafkin0 | -200, -1209 | 17 |
| leafkin1 | 1000, -778 | 12 |
| leafkin2 | -862, -349 | 15 |
| leafkin3 | 721, 83 | 73 |
| leafkin4 | -153, 536 | 152 |
| leafkin5 | -905, 1047 | 10 |
| leafkin6 | 1187, 1043 | 13 |
| leafkin7 | 1415, -204 | 24 |
| leafkin8 | -988, 360 | 25 |
| leafkin9 | -312, 1269 | 11 |
| leafkin10 | 1239, 360 | 12 |
| leafkin11 | -283, -687 | 52 |
| leafkin12 | 321, 386 | 93 |
| leafkin13 | 581, -553 | 57 |
| leafkin14 | 209, 836 | 14 |
| leafkin15 | -511, 884 | 52 |
| leafkin16 | 902, -282 | 25 |
| leafkin17 | 1384, -608 | 18 |
| leafkin18 | 944, 756 | 21 |
| leafkin19 | -859, 40 | 35 |

### Lakes (43; largest 14)
| id | x, z | surface y | area m2 | depth m |
|---|---|---|---|---|
| l28 | 1171, -260 | 17 | 51214 | 12.9 |
| l10 | -224, -117 | 272 | 23160 | 14.9 |
| l15 | -63, 133 | 235 | 22544 | 12.5 |
| l44 | 61, -279 | 242 | 19101 | 30.5 |
| l11 | 781, -413 | 30 | 18548 | 9.2 |
| l38 | -181, -781 | 29 | 16173 | 10.8 |
| l39 | -71, -735 | 44 | 15080 | 5.6 |
| l4 | 439, -289 | 144 | 14527 | 9.3 |
| l8 | 51, -875 | 77 | 14476 | 8.8 |
| l34 | 1211, -449 | 26 | 13635 | 7.9 |
| l25 | 340, -263 | 146 | 13302 | 10.9 |
| l41 | -813, 158 | 27 | 11310 | 7.1 |
| l47 | -348, -865 | 37 | 10776 | 6.5 |
| l12 | 987, 129 | 22 | 9739 | 6.6 |

The deepest is the 30 m crater l44 at (61, -279), 242 m up. l28 (1171, -260) is more than twice any other. Highest big ones: l10 (-224, -117) at 272 m, l2 at 269 m.

### Peaks
| x, z | height |
|---|---|
| 48, -8 | 364 |
| -368, -40 | 357 |
| -200, -240 | 330 |
| -64, 328 | 295 |
| 120, -384 | 281 |
| -312, 208 | 256 |
| -344, -448 | 202 |
| -304, 464 | 201 |
| 496, 280 | 195 |
| -568, 112 | 194 |
| -592, -152 | 192 |
| 264, -136 | 187 |

### Islets (nothing is on any of them)
| centre x, z | area m2 | highest m |
|---|---|---|
| 424, -1390 | 77808 | 31 |
| 856, 1228 | 49424 | 50 |
| -1555, 55 | 36880 | 32 |
| -382, 1533 | 35808 | 21 |
| -1493, 359 | 34576 | 68 |
| -1045, 864 | 30080 | 28 |
| -575, -1273 | 16208 | 15 |
| -901, -1029 | 15488 | 13 |
| 1227, -771 | 10384 | 26 |
| -1187, 331 | 6512 | 10 |

### Spawn
(-1409, -128), a western headland with a moored rowboat at (-1421, -130). Måsestrand is 221 m away by path.

### Not fixed sites, placed by rule or rolled
- **Fixed by position/seed:** yetis above the snowline (1 per 40,000 m2, snowmen.js), stag/fox/hare (one of each per 3000 m2, wildlife.js), spiders, frogs, crabs, fish in every lake, cave creatures (dreapers, lithians, chimeskinks, at most one rumpus a cave, bone drakes), ore veins and gems.
- **Rolled per 30-minute epoch from the seed (same for every client, not a permanent fact):** the missing-child quest and its witnesses and message quests between towns (src/v2/talk/quests.js, design/45). The child's *hideout* per town is fixed (table above).
- **State that changes:** taken loot, opened wards, tamed companions. Netplay syncs what moves (AGENTS.md).

## 3. Travel

| means | speed | source |
|---|---|---|
| walk (VR continuous) | 1.45 m/s | src/player.js:12 |
| walk (desktop) | 2.9 m/s | src/player.js:14 |
| VR teleport lob | 6 m per 1 s, so at most 6 m/s | src/v2/main.js:8848-8870 |
| strider | walk 1.4-2.6, run 10.4-17.6, swim 2.8 m/s | src/v2/render/wild-striders.js:50,68 |
| rowboat | 2.4 m/s max | src/v2/boats.js:91 |
| flight ("fly" menu row) | 10 m/s near ground, rising to 1000 m/s at 500 m; 20 in caves | src/player.js:88-103, src/v2/main.js:~1958, ~7926 |
| travelTo(x, z) | 500 m/s auto-flight | src/player.js:492; **nothing calls it**, so no fast travel exists in the game |

Walking times by the road/path network (network distances are my own reconstruction from the polylines, good to perhaps 10%):

| leg | distance | walk 1.45 | strider about 13 m/s |
|---|---|---|---|
| typical neighbouring towns | 0.8-1.9 km | 9-22 min | 1-2.5 min |
| closest pair, Fagertind-Kvitkam | 320 m | 4 min | 25 s |
| west to east, Måsestrand-Norrsund (2.4 km straight) | 4.6 km | 53 min | 6 min |
| north to south, Hjortøy-Hvalfjord | 5.7 km | 65 min | 7 min |
| longest, Hjortøy-Storstrand | 7.0 km | 80 min | 9 min |
| spawn to summit | 3.1 km (path ends about 70 m short) | 36 min | n/a |

Roads total 14.6 km (16 roads, steepest 38%) plus 68 paths, which reach every site except roosts. Off-road straight lines are far shorter but cross the massif. Walkable slope limit is 50 degrees.

## 4. Story geography

- **The summit (about 364-367 m, at 52, -4).** Three fixed things crowd it: roost2 (144, 16, the highest roost, 297 m), cave4 (-14, 4, the highest cave mouth, 285 m, whose system also opens from a Gråkam cellar) and the summit itself. Gråkam (239 m, highest town) and castle0 (258 m, highest castle) sit just below. This is the obvious finale stack: town cellar, under-mountain labyrinth, high mouth, dragons, peak.
- **Visible from the summit** (terrain-only ray march with 8 m-tall targets; ignores trees, fog and draw distance, so an upper bound): towns Fagertind, Gråkam, Rødbre, Hvalfjord, Norrsund, Hjortøy, Tangnes, Storstrand, Grimtorp, Bjørnfjord; castles 0, 1, 3, 4, 5; roosts 3-6; 13 labyrinths. **Visible to towns**: the summit is in line of sight from Fagertind, Gråkam, Rødbre, Hvalfjord, Norrsund, Hjortøy, Tangnes, Storstrand, Bjørnfjord. A beacon or sky effect on the peak would read from most of the island.
- **Second summit** (-368, -40, 357 m), no site on it. **Empty high snowfield** around (-112, -288), 265 m, over 300 m from every site: the only large inland blank. Only 13% of land is over 200 m from a site and 4% over 300 m, so the island is densely filled; new landmarks must squeeze between.
- **Far-from-everything spots:** the north-east islet at (423, -1390), 0.08 km2, 690 m from any site (largest islet); the west islet (-1555, 55) off spawn; the south-east islet (856, 1228, 50 m high); the west islet (-1493, 359, 68 m high). All need a boat or swim. Each is empty.
- **Largest lake** l28; **crater lake** l44 (30 m deep, 242 m up, below the summit's north side): a natural "something lies at the bottom" spot.
- **Deepest caves:** cave17 (1041, 1031; 86 m, near Storstrand), cave10 (597, -251; 81 m, 80 m cavern), cave14 (151, -445; 75 m). Big caverns reach about 190 x 130 x 80 m (design/39 "great cavern": roof out of torch sight, glowing mushroom groves to 12 m).
- **Dead ends by road** (one road in): Rødbre (high snow town), Norrsund, Hjortøy (6 km by road from Rødbre yet 954 m straight), Tangnes, Storstrand.
- **Cardinal extremes:** castle7 (far north-west), castle3 and Hvalfjord (far south-west), castle4 and labyrinth12 (far south-east), Tangnes and cave6 (far east).
- **Counts that invite quest structure:** 8 castles, 8 roosts, 20 caves, 20 labyrinths, 20 leafkin doors, 15 towns (5 snow, 10 green). Castle and roost pairs sit in every sector.

## 5. Placing a new fixed landmark

No "landmark" layer exists. The nearest models are roosts (spots list, seated at load, drawn entirely from existing pools) and labyrinths/castles (site list in layers with keep-outs).

1. **Where the position lives.** `public/world-v4/plan.json` is an output of scripts/bake-terrain-v4.mjs (placement in src/v4/places.js), so a hand edit there is lost on the next island bake. A hand-authored, three-free list in src/v2/layers/ (read by main thread and workers alike) is the safe home.
2. **Shaping the ground, without an island re-bake.** Generated records reshape ground at runtime: `layers.addGenerated` (src/v2/layers/layers.js:215) takes road-kind records that flatten and paint, which is how towns make clearings (src/v2/layers/towns.js:3). Ids must match GENERATED_ID (src/v2/layers/doc.js:218, `town|road|trail|lane|keep|leaf` plus a digit), so a new prefix means editing that regex. Register in `applyWorldPlan` (world-plan.js:103-110). Castles instead bed themselves on unflattened ground with a fit test (`fitAt`, `siteCastle`, src/v2/layers/castles.js:24-57), which throws if the site does not fit.
3. **Reshaping the terrain broadly** (a crater, a plateau) means `easeGround` or similar in src/v4/places.js:119 and re-running the island bake, which can move other sites. Avoid.
4. **Keep-outs** are not central; each scatter is told separately: rocks `keepOut` (main.js:6764), rocks' castle/labyrinth test (render/rocks.js:4635), trees (render/trees.js:2444), deadwood (deadwood.js:859), the composite `occupiesAt` handed to later scatters (main.js:6921), wildlife `wildAvoid` (main.js:7288), and `BiomeField.castleAt` (layers/biome.js:46). Grass and fern keep-off comes with road records; I did not verify it for a footprint that is not a road.
5. **Collision:** provide `columnAt` and `blockTopAt` and call `walk.addStone(layer)` (src/v2/walk.js:128; see main.js:6968-7000), or `addBody` with `bodyAt` for trunk-like things.
6. **Drawing (AGENTS.md):** near view as instances in existing pools (`Rocks.stones`, `Deadwood.placedLogs`, the building/prop pools), far view as one card in the shared litter-card pool (`addPicture`, `claim`). A standing-stone circle costs no new draw call this way; a unique temple mesh would need Topher's approval.
7. **Bakes:** world-plan, far-tiles and skyline bakes are keyed on the content of the island and of every file in the bake script's imports (vite.config.js:149-232), so `npm run build` refreshes them by itself. A tall landmark that should appear in water reflections needs to be in the skyline bake (scripts/bake-skyline.mjs; not examined).
8. **Netplay:** a static landmark needs no sync. Anything that changes (a door opening, a beacon lit) must be synced (AGENTS.md, _notes/creature-sync.md).
9. **A place inside it** (temple interior, boss arena): the cheapest existing routes are a cave system (a new mouth or cellar door with its own seed) or a room like the leafkin village (main.js ROOMS :5157).

## Not verified

- Nothing was checked in the running game or a headset; all figures come from Node and the source.
- Cave statistics are Node's plan, not the browser's (design/39 says they differ slightly).
- Summit visibility ignores trees, weather, fog and draw distance.
- Road distances are reconstructed from polylines with junction snapping; not the game's router.
- Tree species detail, what each roost fortress looks like up close, and castle interiors were taken from comments and design docs, not viewed.
- How new flattening records interact with far tiles, shores and the terrain worker was not traced.
