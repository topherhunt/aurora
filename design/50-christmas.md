# 50 -- The Christmas tree questline

Townsfolk want their town decorated. She makes wreaths, tames a red-nosed deer, earns a sleigh from a yeti, fells a small pine, brings it to town, raises it with help, and hangs it with gems and candles. This doc holds the decisions and the contracts between modules; the numbers live in the code.

## Decisions

| Question | Answer |
|---|---|
| Season | None: the quest, the talk and every part of it stay in the game all year. |
| Bees: shared far cards or a pool of their own | One small pool of their own, procedural cards with no texture, as `fireflies.js`. Every picture in the shared card pool is a layer of one array, so all are 128 px. |
| Skins | One body, one draw, one texture read a pixel whatever the coat. See "Skins" below. |
| Far cards of skins | One picture a species, so a far deer is plain until its mesh takes over. The card table holds 48 pictures (`MAX_PICTURES`, about 85 KB each, no draw): 36 at boot and up to 4 more for Christmas things. A picture per coat would want about 56. |
| Rope | One InstancedMesh of 10 opaque quads an instance, turned to the midpoint of the eyes in the vertex shader. Opaque and centimetres wide, so it fills fewer pixels than a blended firefly. |
| Two saves, one room | Every lasting thing carries a stamp and the newest stamp wins, whoever saved it. |
| Baubles | Any leafkin's trade, in their village, offers one bauble for one gem of any kind (`talk/trade.js` `baubleDeal`), beside its usual deals; townsfolk point her to them. A 7 cm glass ball with a gold cap, drawn by code. Red in the hand; hung, one of five tints by its ornament id, so the same for everyone. Hangs as a gem does. |
| Helpers | A tree rises only with three at the tip (`RAISE.helpers`); fewer lift it a little and let it back. Players count first; villagers in sight fill the places left. |

## Lasting things (`src/v2/lasting.js`, relay `lasting`)

One store for everything here that outlives the moment. An entry is `[id, stamp, data]`: `id` is `<kind letter>:<name>`, `stamp` wall-clock ms and always above the entry it replaces, `data` a flat array of numbers and short strings, or null once the thing is gone. The newest stamp wins; a tie goes to the larger JSON. The relay keeps the latest of each id for the room's life, knows nothing of kinds, and tells each client once. A client saves every live entry it knows for the room, and sends them again at each welcome, so a restarted relay learns them back.

A thing in motion is the same entry written again, at most 5 times a second, by the one client moving it (`by` in its data); peers ease to it.

| Kind | Id | Data |
|---|---|---|
| `c` chops | `c:<treeKey>` | `[n, then per mark: y, bearing, size]` |
| `t` felled tree | `t:<treeKey>` | `[state, by, x, y, z, qx, qy, qz, qw, variant, scale, stretch, shrink, sleighId, yaw]`, state `fall`, `lie`, `load`, `rise` or `stand`. Its being there is what removes the wild tree and leaves a stump; its stamp is the fall's, the loading's and the rising's clock. |
| `g` grip | `g:<playerId>` | `[treeKey, part]`, stale after 3 s and left out of saves |
| `f` plain animals | `f:<slot>.<species letters>` | the keys of animals a session named plain (`coats.js`), left out of saves |
| `p` pet's coat | `p:<animal key>` | `[skin id]`, written when it is tamed and when a save with it loads, and over any `f` (`coats.js`). Left out of saves, where each of her pets has its own `skin` |
| `o` ornament | `o:<treeKey>.<n>` | `[kind, x, y, z, lit]` in the tree's own unscaled frame |
| `s` sleigh | `s:<id>` | `[by, x, y, z, yaw, pitch, roll, pulledBy]`, pulledBy `''`, `p:<playerId>` or `d:<deerKey>`; the 4 newest stamps exist |
| `h` beehive | `h:<treeKey>` | `[state, onHer, by]`, state `knocked`, `gone` or `empty`; the stamp is the swarm's clock. Left out of saves, so every hive hangs again once its room has emptied |
| `w` wreath | `w:<town>.<door>` | `[variant, skin]`: how askew it hangs, and which look it wears |
| `k` kettle wax | `k:<kettleId>` | `[taken]`; the candle afloat is closed-form from the entry's stamp (`src/v2/kettles.js`) |

`treeKey` is a trunk's x and z in centimetres, base 36, joined by `_`. It is the same on every client because a trunk's place is a pure draw.

## Modules

Pure logic is three-free and has its own `scripts/check-*.mjs`. Only the integrator edits `main.js`, `server/src/main.js`, `items.js`, `hands.js` and `package.json`.

| Module | What |
|---|---|
| `lasting.js` | The store above. |
| `render/rope.js` | `new Ropes(cap)`, `.mesh`, `begin()`, `add(ax, ay, az, bx, by, bz, sag)`, `end()`. |
| `render/smoke.js` | Torch smoke: spinning cards, one every 3 s on average at varying gaps, born behind the flame at half opacity, rising, growing, fading. |
| `bees.js`, `render/bees.js` | Where hives hang (slung from a bough 1.5 to 3 m up where no lower bough hides it, pure; about one tree in 350 holds one), 1.5 s boiling about the hive's place once it is knocked (`ROUSE_S`), then 30 s of anger at 2 hp a second. A lit torch held within 1.8 m sends a swarm off after 2 s (`SMOKE_S`). A hanging hive raids whoever stands within 1 m of it: 3 s in every 8 four bees go for her head and sting at the same 2 hp a second, about two and a half minutes to kill. Each client moves the swarm's middle toward its target's head at 3 m/s (`chase`); her own client ends it when her head gets 20 m off. The calm swarm and the orbits about the middle are closed forms of the clock. |
| `felling.js`, `render/felled.js` | Chop marks and their growth, `round(height) + 2` chops, the fall, the heavy drag, raising, ornaments seated on a bough, trees drawn at any angle, stumps, splinters. Past 40 m a lying tree is an axial card of the shared pool, the standing tree's far picture cut at the foot. |
| `render/trees.js` | One tree in 1000 is 2 to 4 m over the ground with its hem near 1 m; a felled set left out of both replays of the tile stream; `plant` with a given look. |
| `timber.js` | The trees down and up, her grip on one, others' grips, what a strike hits. |
| `sleighs.js`, `render/sleighs.js` | Trailing 1.8 m behind a hand or 4 m behind a deer, the spring when too far back, tilt to the ground, cargo. Pulled into an obstacle it slides over or round it, whichever is the shorter way (stone 0.25 m high or less always over; a trunk or a body always round); one wider than 2.6 m it goes through. Stone is probed at points under the runners, trunks with discs (`STEM`), wide ones first, since a young pine is thinner than the gap between points. |
| `render/wildlife.js`, `render/baked-puppet.js` | Skins, the red-nosed deer turning to the nearest small tree, the shy ones bolting from a harness. Wild animals keep 20 m from town buildings and below the snow line; pets (tame, shy, butt) go anywhere she does, so a harnessed deer can pull into town. A pet waits where it stands while she is in a house or castle room (`indoors`) and is hers again when she comes back to it. |
| `render/snowmen.js` | A yeti wanting a gem, turning three times, holding out a sleigh (clip `offer`, his alone: `SNOWMAN_CLIPS`). A yeti following her goes below the snow line but never into a town, so a town shakes it off. Any other thing held to it is taken as a dreaper takes it (`render/beast-gifts.js`, design/39-caves.md §11). |
| `talk/yule.js` | What townsfolk say and ask, stage by stage: asked once, only what the town wishes for (`need`); asked again, one of the stage's `clues` at a time, or who else to ask from someone who doesn't know. A raised tree's praise has three tiers (`DRESS`): bare under 10 hung; then wanting whichever of baubles, candles and gems it has fewest of while any is under 5; then grand. A remark said unasked is worded by the shared clock, so every player reads the same one. |
| `town-help.js`, `render/townsfolk.js` | Villagers coming to lift, marvel and thank. Each walks to a place at the tip and holds the `heave` clip (human clips) where its hands meet the rising tree; one that makes no headway for 3 s walks straight through what stops it. The healer is left out: its robe tears in `heave`. |
| `wreaths-door.js` | Boughs cut with the knife, a wreath made of them, doors it hangs on. One given to a townsperson goes on their own door (`christmas.js` `hangOn`), in the skin it was made in. Hung ones are drawn by the ornaments' pool, a mesh to 40 m and a card to 400 m. |
| `kettles.js` | House hearth pots and castle cauldrons, their wax and the candle afloat. |
| `render/ornaments.js` | Gems, baubles, candles and wreaths hung, in one set of pools. |
| `christmas.js` | Joins all of it in the overworld room; `main.js` gives it the world and calls it once a frame. |

## Skins (`render/skins.js`, `coats.js`)

Deer: red-nose (one in ten), pinto, palomino, dapple. Fox: white, silver, calico, piebald. Hare: brown, black, calico, piebald. The plain coat keeps its 512 px map; the others are 256 px layers of one array texture per species (`public/creatures/skins/<glb>.webp`), about 341 KB a layer on the GPU with mipmaps, painted by code from each texel's place on the body (`tools/creatures/skins/`). An animal's coat is a draw from its key, but the first 10 of each species to wake in a play session (page load, loaded game or new game) wear the plain one, and the room shares which, so everyone sees one coat. A pet keeps the coat it was tamed in: its save has the skin's id (`red-nose`, `plain`), so the table may be reordered or its shares changed, but a skin never renamed.

The red nose glows after dark: the layer's alpha is how much of a texel is self-lit (1 none, 0.5 all), so it costs no texture, read or draw, only one multiply-add a pixel. Its strength is `SKIN_GLOW.night` times the towns' window dial, full in caves.

## Wreath skins (`tools/props/wreath-skins/`)

A wreath is made in one of ten looks at random and keeps it for good: the look's index is `attrs.aSkin` on its slot (hand, backpack, chest, dropped, given) and the second number of its lasting entry once hung. The looks and their prompts are `looks.json`, in index order. The order is saved in games, so only append, and repaint a rejected look in its own slot; a new one also raises `ITEMS.wreath.skins`. All ten are pickable on the wreath's page in `/models`.

`node --env-file=.env tools/props/wreath-skins/make-skin.mjs <look> --budget=<usd>` paints a look's front with FLUX 3.1 (about $0.0225) into `masters/`. `node tools/props/wreath-skins/pack.mjs [--tile=128]` wraps every master onto the mesh, the back and sides toned to plain pine, and writes `wreath.glb` (the first look as its own map) and the strip `public/gen-props/items/wreath-skins.webp`.

The strip loads as one array texture of 128 px layers, about 0.9 MB on the GPU with mipmaps, so all wreaths are one draw a pool whatever they wear. Far cards all show the first look, one picture.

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
