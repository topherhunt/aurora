import { readFileSync, writeFileSync } from 'node:fs'
const o = JSON.parse(readFileSync('design/54-the-game/research/atlas.json'))
const kv = (m) => Object.entries(m).map(([k, v]) => `${v} ${k}`).join(', ')
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n')
const sys = (i) => o.systems[i]

const towns = table(['id', 'name', 'x, z', 'y', 'snow', 'buildings', 'folk (besides generic villagers)', 'child hideout'], o.towns.map((t) => [t.id, t.name, `${t.x}, ${t.z}`, t.y, t.snow ? 'yes' : '', `${kv(t.buildings)}${t.works.smithy ? ', smithy' : ''}${t.cellars ? `, ${t.cellars} cellar(s)` : ''}`, t.folk, t.hideout]))
const castles = table(['id', 'x, z', 'y', 'footprint m'], o.castles.map((c) => [c.id, `${c.x}, ${c.z}`, c.y, `${c.w} x ${c.d}`]))
const roosts = table(['id', 'x, z', 'y'], o.roosts.map((c) => [c.id, `${c.x}, ${c.z}`, Math.round(c.y)]))
const caves = table(['mouth', 'x, z', 'y', 'depth m', 'biggest cavern w x d x h m', 'drowned passages', 'cellar joined'], o.mouths.map((m) => { const s = sys(m.system); return [m.id, `${m.x}, ${m.z}`, m.y, s.depth, s.caverns[0], s.edges.drowned ?? 0, s.cellars.join(', ')] }))
const cellarSys = table(['system', 'under', 'depth m', 'biggest cavern'], o.systems.filter((s) => !s.mouths.length).map((s) => [s.id, s.cellars.join(', '), s.depth, s.caverns[0]]))
const lab = table(['id', 'x, z', 'y', 'watchtower', 'outer radius m'], o.labyrinths.map((l) => [l.id, `${l.x}, ${l.z}`, l.y, l.tower ? 'yes' : '', l.rOuter]))
const leaf = table(['id', 'x, z', 'y'], o.leafkin.map((l) => [l.id, `${l.x}, ${l.z}`, Math.round(l.y)]))
const lakes = table(['id', 'x, z', 'surface y', 'area m2', 'depth m'], o.lakes.slice(0, 14).map((l) => [l.id, `${l.x}, ${l.z}`, l.y, l.area, l.depth]))
const peaks = table(['x, z', 'height'], o.peaks.slice(0, 12).map((p) => [`${p.x}, ${p.z}`, p.h]))
const islets = table(['centre x, z', 'area m2', 'highest m'], o.landmasses.slice(1, 11).map((c) => [`${c.x}, ${c.z}`, Math.round(c.km2 * 1e6), c.hi]))
const st = o.stats

const md = `# Atlas of the shipped island

Coordinates are world metres. North is -z, east is +x (src/v2/talk/world.js:17-19). y is elevation in metres, sea = 0. Map: \`design/54-the-game/research/island-map.jpg\`. Raw data: \`atlas.json\`, produced by \`node design/54-the-game/research/atlas.mjs\` (about 50 s) from \`planShipped()\` (scripts/lib/island.mjs); walking distances from \`node design/54-the-game/research/walks.mjs\`.

## 1. The world

- The island is a baked file set made once from seed 1: \`public/world-v4/\` (height.bin, a 2 m grid in centimetres over a 4096 m window, src/v4/grid.js; sea.bin; plan.json; stages.bin), loaded by src/v4/fetch-island.js. WORLD_SIZE is 8192 m with sea floor outside the window (src/v2/config.js).
- Fine detail, props, forest, town layouts, roads and cave interiors derive from SEED 20260824 (src/v2/config.js). Everything in this atlas is **identical for every player and session**.
- Town layouts, names, roads, paths, castles, labyrinths, cave clefts and leafkin doors are laid by \`planWorld()\` (src/v2/layers/world-plan.js), baked at build by scripts/bake-world-plan.mjs and re-laid live if inputs differ (src/v2/main.js:6645-6655).
- Land ${st.landKm2.toFixed(2)} km2. The main island spans about 3.0 km east-west (x -1420 to 1624) and 2.7 km north-south (z -1268 to 1440): a ragged, many-inletted coast around a central snow massif, with peninsulas to the southwest (Hvalfjord), southeast (Storstrand) and northeast (Tangnes), and about 10 real islets.
- Summit about ${Math.round(st.top.h)} m on this 4 m sampling (367 m in _TERRAIN_V4_PROGRESS.md) at (${st.top.x}, ${st.top.z}).
- Land by height (km2): under 5 m ${st.bands.beach}, 5-50 m ${st.bands.low}, 50-120 m ${st.bands.mid}, 120-220 m ${st.bands.high}, above 220 m ${st.bands.summit}.

### Regions and biomes

The shipped island has **no desert, swamp or jungle**; those live only in the old viewer's src/v3/biomes.js. What it has:

| region | where | share of land | look |
|---|---|---|---|
| Snow massif | the centre, x -650 to 600, z -650 to 750, plus an east lobe to (700, 400) | ${Math.round(st.snowFrac * 100)}% snow | white ground, bare grey rock walls, high tarns; snowline about 86 m, varying regionally 51-198 m |
| Forest | the lowland ring | ${Math.round(st.forestFrac * 100)}% (noise cover over 0.5) | pine and broadleaf, thinning with height (src/v2/layers/forest.js: peak 367, full .3, bare .7) |
| Meadow glades | patches through the forest | most of the remaining lowland | grass, flowers, ferns (src/v2/layers/biome.js, 90 m noise cells) |
| Crags and cliffs | wherever steep | ${Math.round(st.rockFrac * 100)}% (slope over 0.9) | grey rock, boulders |
| Rock ranges | ${o.ranges.map((r) => `${r.kind} (${Math.round(r.x)}, ${Math.round(r.z)}) r${Math.round(r.r)}`).join('; ')} | | alps = jagged, mesas = flat-topped |
| Shore | coast | under 5 m: ${st.bands.beach} km2 | sand, crabs, seaweed |

There are **no rivers, no overworld waterfalls and no bridges** (src/v4/doc.js \`rivers: []\`; the bridge code has nothing to span). Flowing water exists only as cave rivers underground.

## 2. Sites (all fixed forever)

### Towns (15)
${towns}

Towns have 9-16 houses with furnished interiors, a shop-and-trade cast and a farm field; all have an inn building except Hvalfjord. "Snow" towns: ${o.towns.filter((t) => t.snow).map((t) => t.name).join(', ')}.

### Castles (8)
Procedural walk-in castles with about 34 rooms, dungeon, lookout tower with a summit chest, 3-rune wards opened by floating runebooks (design/44, design/46), castle folk (lord, steward, cook, maid, servants, guards, an old guard at the summit, travellers; src/v2/render/castle-folk.js) and a ghost (Lady Ysolde, Sir Brannoc, Mistress Hale, Old Grandsire Orm; src/v2/talk/quests.js).

${castles}

### Dragon roosts (8)
A ring of house-sized boulders with scree and logs, two dragons each (src/v2/render/roosts.js:1-30, dragons.js). Each is seated within 64 m of the spot listed (roosts.js SEAT_REACH), so y is approximate. No path leads to a roost.

${roosts}

### Caves (20 mouths) and cellar caves
Every mouth is its own system (design/39); 10 more systems are entered only from town cellars. Each is a labyrinth about 650 m across with 110-150 nodes, 4-6 big caverns, drops, up to 3 sumps and often drowned passages. A cave is built 2000 m under its own x, z (src/v2/main.js:5870-5871), so its interior is unrelated to the surface above and systems overlap in plan without meeting. Figures below come from running \`planCave\` in Node; design/39 notes the browser's caves differ slightly.

${caves}

Cellar-only systems:

${cellarSys}

Cellar plus cave mouth in one system: cave4 (just below the summit) with Gråkam, cave16 with Norrsund. Steinøy's two cellars share system 25.

### Palisade labyrinths (20)
Round mazes of sharpened posts, three green giants each (design/41, src/v2/render/giants.js).

${lab}

### Leafkin doors (20)
Hollow boulders that lead to the one shared leafkin village room (src/v2/main.js:5157-5160, 6764).

${leaf}

### Lakes (43; largest 14)
${lakes}

The deepest is the 30 m crater l44 at (61, -279), 242 m up. l28 (1171, -260) is more than twice any other. Highest big ones: l10 (-224, -117) at 272 m, l2 at 269 m.

### Peaks
${peaks}

### Islets (nothing is on any of them)
${islets}

### Spawn
(${Math.round(o.spawn.x)}, ${Math.round(o.spawn.z)}), a western headland with a moored rowboat at (-1421, -130). Måsestrand is ${221} m away by path.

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
- **Visible from the summit** (terrain-only ray march with 8 m-tall targets; ignores trees, fog and draw distance, so an upper bound): towns ${o.summitSees.filter((s) => o.towns.some((t) => t.name === s)).join(', ')}; castles 0, 1, 3, 4, 5; roosts 3-6; 13 labyrinths. **Visible to towns**: the summit is in line of sight from ${o.summitSeenFrom.join(', ')}. A beacon or sky effect on the peak would read from most of the island.
- **Second summit** (-368, -40, 357 m), no site on it. **Empty high snowfield** around (-112, -288), 265 m, over 300 m from every site: the only large inland blank. Only ${Math.round(o.emptyShare.over200 * 100)}% of land is over 200 m from a site and ${Math.round(o.emptyShare.over300 * 100)}% over 300 m, so the island is densely filled; new landmarks must squeeze between.
- **Far-from-everything spots:** the north-east islet at (423, -1390), 0.08 km2, 690 m from any site (largest islet); the west islet (-1555, 55) off spawn; the south-east islet (856, 1228, 50 m high); the west islet (-1493, 359, 68 m high). All need a boat or swim. Each is empty.
- **Largest lake** l28; **crater lake** l44 (30 m deep, 242 m up, below the summit's north side): a natural "something lies at the bottom" spot.
- **Deepest caves:** cave17 (1041, 1031; 86 m, near Storstrand), cave10 (597, -251; 81 m, 80 m cavern), cave14 (151, -445; 75 m). Big caverns reach about 190 x 130 x 80 m (design/39 "great cavern": roof out of torch sight, glowing mushroom groves to 12 m).
- **Dead ends by road** (one road in): Rødbre (high snow town), Norrsund, Hjortøy (6 km by road from Rødbre yet 954 m straight), Tangnes, Storstrand.
- **Cardinal extremes:** castle7 (far north-west), castle3 and Hvalfjord (far south-west), castle4 and labyrinth12 (far south-east), Tangnes and cave6 (far east).
- **Counts that invite quest structure:** 8 castles, 8 roosts, 20 caves, 20 labyrinths, 20 leafkin doors, 15 towns (5 snow, 10 green). Castle and roost pairs sit in every sector.

## 5. Placing a new fixed landmark

No "landmark" layer exists. The nearest models are roosts (spots list, seated at load, drawn entirely from existing pools) and labyrinths/castles (site list in layers with keep-outs).

1. **Where the position lives.** \`public/world-v4/plan.json\` is an output of scripts/bake-terrain-v4.mjs (placement in src/v4/places.js), so a hand edit there is lost on the next island bake. A hand-authored, three-free list in src/v2/layers/ (read by main thread and workers alike) is the safe home.
2. **Shaping the ground, without an island re-bake.** Generated records reshape ground at runtime: \`layers.addGenerated\` (src/v2/layers/layers.js:215) takes road-kind records that flatten and paint, which is how towns make clearings (src/v2/layers/towns.js:3). Ids must match GENERATED_ID (src/v2/layers/doc.js:218, \`town|road|trail|lane|keep|leaf\` plus a digit), so a new prefix means editing that regex. Register in \`applyWorldPlan\` (world-plan.js:103-110). Castles instead bed themselves on unflattened ground with a fit test (\`fitAt\`, \`siteCastle\`, src/v2/layers/castles.js:24-57), which throws if the site does not fit.
3. **Reshaping the terrain broadly** (a crater, a plateau) means \`easeGround\` or similar in src/v4/places.js:119 and re-running the island bake, which can move other sites. Avoid.
4. **Keep-outs** are not central; each scatter is told separately: rocks \`keepOut\` (main.js:6764), rocks' castle/labyrinth test (render/rocks.js:4635), trees (render/trees.js:2444), deadwood (deadwood.js:859), the composite \`occupiesAt\` handed to later scatters (main.js:6921), wildlife \`wildAvoid\` (main.js:7288), and \`BiomeField.castleAt\` (layers/biome.js:46). Grass and fern keep-off comes with road records; I did not verify it for a footprint that is not a road.
5. **Collision:** provide \`columnAt\` and \`blockTopAt\` and call \`walk.addStone(layer)\` (src/v2/walk.js:128; see main.js:6968-7000), or \`addBody\` with \`bodyAt\` for trunk-like things.
6. **Drawing (AGENTS.md):** near view as instances in existing pools (\`Rocks.stones\`, \`Deadwood.placedLogs\`, the building/prop pools), far view as one card in the shared litter-card pool (\`addPicture\`, \`claim\`). A standing-stone circle costs no new draw call this way; a unique temple mesh would need Topher's approval.
7. **Bakes:** world-plan, far-tiles and skyline bakes are keyed on the content of the island and of every file in the bake script's imports (vite.config.js:149-232), so \`npm run build\` refreshes them by itself. A tall landmark that should appear in water reflections needs to be in the skyline bake (scripts/bake-skyline.mjs; not examined).
8. **Netplay:** a static landmark needs no sync. Anything that changes (a door opening, a beacon lit) must be synced (AGENTS.md, _notes/creature-sync.md).
9. **A place inside it** (temple interior, boss arena): the cheapest existing routes are a cave system (a new mouth or cellar door with its own seed) or a room like the leafkin village (main.js ROOMS :5157).

## Not verified

- Nothing was checked in the running game or a headset; all figures come from Node and the source.
- Cave statistics are Node's plan, not the browser's (design/39 says they differ slightly).
- Summit visibility ignores trees, weather, fog and draw distance.
- Road distances are reconstructed from polylines with junction snapping; not the game's router.
- Tree species detail, what each roost fortress looks like up close, and castle interiors were taken from comments and design docs, not viewed.
- How new flattening records interact with far tiles, shores and the terrain worker was not traced.
`
writeFileSync('design/54-the-game/research/atlas.md', md)
