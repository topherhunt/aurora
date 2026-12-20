# 50 -- The Christmas tree questline

Townsfolk want their town decorated. She makes wreaths, tames a red-nosed deer, earns a sleigh from a yeti, fells a small pine, brings it to town, raises it with help, and hangs it with gems and candles. This doc holds the decisions and the contracts between modules; the numbers live in the code.

## Decisions

| Question | Answer |
|---|---|
| Season | The talk and the town's wishes run 1 December to 6 January by the real date (`?yule=1` forces it, `?yule=0` stops it). Beehives, chopping, sleighs, skins and candles are always in the world. |
| Bees: shared far cards or a pool of their own | One small pool of their own, procedural cards with no texture, as `fireflies.js`. Every picture in the shared card pool is a layer of one array, so all are 128 px. |
| Skins | One body, one draw. The plain skin keeps its 512 px map; the alternates are 256 px layers of one array per species, about 341 KB each on the GPU. Painted by code from each texel's place on the body, so they cost no API money. |
| Far cards of skins | One picture a species, so a far deer is plain until its mesh takes over. |
| Rope | One InstancedMesh of 10 opaque quads an instance, turned to the midpoint of the eyes in the vertex shader. Opaque and centimetres wide, so it fills fewer pixels than a blended firefly. |
| Two saves, one room | Every lasting thing carries a stamp and the newest stamp wins, whoever saved it. |
| Baubles | Leafkin give a bauble for a gem; a bauble hangs as a gem does. |
| Helpers | Players count first; villagers in sight fill the places left, up to three. |

## Lasting things (`src/v2/lasting.js`, relay `lasting`)

One store for everything here that outlives the moment. An entry is `[id, stamp, data]`: `id` is `<kind letter>:<name>`, `stamp` wall-clock ms and always above the entry it replaces, `data` a flat array of numbers and short strings, or null once the thing is gone. The newest stamp wins; a tie goes to the larger JSON. The relay keeps the latest of each id for the room's life, knows nothing of kinds, and tells each client once. A client saves every live entry it knows for the room, and sends them again at each welcome, so a restarted relay learns them back.

A thing in motion is the same entry written again, at most 5 times a second, by the one client moving it (`by` in its data); peers ease to it.

| Kind | Id | Data |
|---|---|---|
| `c` chops | `c:<treeKey>` | `[n, then per mark: y, bearing, size]` |
| `t` felled tree | `t:<treeKey>` | `[state, by, x, y, z, qx, qy, qz, qw, variant, scale, stretch, shrink, sleighId, yaw]`, state `fall`, `lie`, `load`, `rise` or `stand`. Its being there is what removes the wild tree and leaves a stump; its stamp is the fall's, the loading's and the rising's clock. |
| `g` grip | `g:<playerId>` | `[treeKey, part]`, stale after 3 s and left out of saves |
| `o` ornament | `o:<treeKey>.<n>` | `[kind, x, y, z, lit]` in the tree's own unscaled frame |
| `s` sleigh | `s:<id>` | `[by, x, y, z, yaw, pitch, roll, pulledBy]`, pulledBy `''`, `p:<playerId>` or `d:<deerKey>`; the 4 newest stamps exist |
| `h` beehive | `h:<treeKey>` | `[state, onHer, by]`, state `knocked`, `gone` or `empty`; the stamp is the swarm's clock |
| `w` wreath | `w:<town>.<door>` | `[variant]` |
| `k` kettle wax | `k:<kettleId>` | `[taken]`; the candle afloat is closed-form from the entry's stamp (`src/v2/kettles.js`) |

`treeKey` is a trunk's x and z in centimetres, base 36, joined by `_`. It is the same on every client because a trunk's place is a pure draw.

## Modules

Pure logic is three-free and has its own `scripts/check-*.mjs`. Only the integrator edits `main.js`, `server/src/main.js`, `items.js`, `hands.js` and `package.json`.

| Module | What |
|---|---|
| `lasting.js` | The store above. |
| `render/rope.js` | `new Ropes(cap)`, `.mesh`, `begin()`, `add(ax, ay, az, bx, by, bz, sag)`, `end()`. |
| `render/smoke.js` | Torch smoke: spinning cards, one every 3 s on average at varying gaps, born behind the flame at half opacity, rising, growing, fading. |
| `bees.js`, `render/bees.js` | Where hives hang (slung from a bough 1.5 to 3 m up where no lower bough hides it, pure; about one tree in 600 holds one), the swarm as a closed form of the clock, 30 s of anger at 2 hp a second, dispersal within 1.8 m of a lit torch. It cannot be outrun. |
| `felling.js`, `render/felled.js` | Chop marks and their growth, `round(height) + 2` chops, the fall, the heavy drag, raising, ornaments seated on a bough, trees drawn at any angle, stumps, splinters. |
| `render/trees.js` | One tree in 1000 is 2 to 4 m over the ground with its hem near 1 m; a felled set left out of both replays of the tile stream; `plant` with a given look. |
| `timber.js` | The trees down and up, her grip on one, others' grips, what a strike hits. |
| `sleighs.js`, `render/sleighs.js` | Trailing behind a hand or a deer, the spring when too far back, tilt to the ground, never at rest inside a trunk or rock, cargo. |
| `render/wildlife.js`, `render/baked-puppet.js` | Skins, the red-nosed deer turning to the nearest small tree, the shy ones bolting from a harness. |
| `render/snowmen.js` | A yeti wanting a gem, turning three times, holding out a sleigh (clip `offer`, his alone: `SNOWMAN_CLIPS`). |
| `talk/yule.js` | What townsfolk say and ask, stage by stage. A remark said unasked is worded by the shared clock, so every player reads the same one. |
| `town-help.js` | Villagers coming to lift, marvel and thank. |
| `wreaths-door.js` | Boughs cut with the knife, a wreath made of them, doors it hangs on. Hung ones are drawn by the ornaments' pool, a mesh to 40 m and a card to 400 m. |
| `kettles.js` | House hearth pots and castle cauldrons, their wax and the candle afloat. |
| `render/ornaments.js` | Gems, baubles, candles and wreaths hung, in one set of pools. |
| `christmas.js` | Joins all of it in the overworld room; `main.js` gives it the world and calls it once a frame. |

## Feel

- A dragged tree follows its hand as a damped mass: the bigger the tree, the slower it starts and stops. Walking or teleporting lets go.
- A tree under 4 m whose box centre is over a sleigh takes 2 s to shrink and turn into it, its boughs spilling over the sides (`LOAD.spill`), since shrunk to fit inside it looks like a toy; pulled off, it springs back.
- A raised tree stands with its cut foot on the ground and its boughs about 0.5 m up.
- An ornament counts as on the tree within 5 cm of a bough's face. A gem doubles in size and turns slowly.
- The soft whoosh on snow and the scrape on grass play only while a sleigh moves.
- The falling crack carries through the forest; the chop is the one from `game-tinker`.

## What is left

Built, and each piece tried in the desktop game, with two clients where it is shared. Left: Topher's judgement of the pictures and sounds, a frame-time trace on the headset, and the deploy.

The relay has to be deployed with the client: an old relay drops `lasting` messages, so nothing here would be shared.
