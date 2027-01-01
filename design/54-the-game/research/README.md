# Research behind the game plan

The evidence for `../01-story.md` and `../02-systems.md`. The reports are kept as they were written on 2026-12-22 and are not maintained: their file and line numbers are from that day, and the code has moved. Where they disagree with the plan, the plan is right.

| file | what it holds |
|---|---|
| `research-skyrim.md` | what makes Skyrim work, what doesn't, and what must not be borrowed |
| `research-zelda-vr.md` | the same for Zelda, and what good VR combat and quests do |
| `atlas.md`, `atlas.json`, `island-map.jpg` | every town, castle, cave, labyrinth, leafkin door, roost, peak and lake, with coordinates and walking distances. Regenerated 2027-01-01 |
| `places-props-audio.md` | buildings, props, music and sounds the game already has |
| `creatures-combat-items.md` | creatures, clips, combat and items the game already has |
| `talk-quests-net.md` | dialogue, quests, saves and netplay as they stood |
| `review-story.md`, `review-technical.md` | the two red-team reports, both on the plan's first draft, so they quote things that are no longer in it |

Run the scripts from the repo root with `node`. `atlas.mjs` (about 45 s) writes `atlas.json` and a full-size map at `tmp/island-map.png`; `write-atlas.mjs` turns the JSON into `atlas.md`. `crown.mjs` and `crown-sight.mjs` work out which peaks are seen from where, `table.mjs` finds the table's knoll, `act1.mjs` the Old Watch, `climb.mjs` the finale's walk, `walks.mjs` the distances between places. **Trap:** ask `lakeLevelOf(layers)` about water, since `layers.waterLevelAt` answers the ocean inside a small lake.

## What has changed since the reports

- **Archery is built**, for now only from the debug panel (`design/57-archery.md`).
- **People fight back and yield**, and guards draw swords and charge (`src/v2/render/brawls.js`).
- **Bone friends are synced.** What a skeleton carries, and the lost boy, still are not.
- **Far creatures move** as marionettes in one shared draw (`design/56-marionettes.md`).
- **Castles:** one runebook for each ward, castle folk say where a code is, and waist-high walls can't be hopped. `npm run check-castle-play` plays a castle through.
- **Bare ground steeper than 30 degrees slides her.** The finale's climb stays under 25.
- **Who lives in each town** shifts as towns are reworked. No place the story uses has moved, but check that a town still has the trade a quest needs.
- **Frame times** in the reports are old: use `_notes/perf-ledger.md`.

## What the reviews changed

**Taken up.** A lent sword, shield and lesson before the first fight. A small ruin in place of a whole castle in Act 1. The mystery points the wrong way before the right one. The name has sources nobody can miss. The guests are named individuals, apart from the wild ones. A climb through the storm in place of a cave. Vetle can't be fought, and apologises. Uninvited folk arrive late. Every key scene has two roles. The leafkin and stone folk quests were rewritten. Travel is a gift in the first hour. Castles end in a thaw and a supper. Cups on the inn's shelf show progress where the peaks can't be seen. Yule is the night. The sign of Vetle is shelter, not frost. On the technical side: an id for each playthrough, a separate record for story facts, the relay exemption, one crossroads village, swept hits, hits sent as totals, a story-engine stage of its own, and claims tagged as data.

**Not followed, or only in part.**

- *Cut to sword, spear, shield and maul.* Throwing knives went. The axe stays, but last, and only if the first four feel good. The bow stayed and has since been built.
- *Ysolde is already a name castle ghosts can roll.* Still to do: take her out of that pool when her story is built.
- *"Vetle" is a real Norwegian name, roughly "little one".* Kept as a working name, for the irony. Topher may prefer another.
- *The child's death resembles Frozen.* Kept. The reviewer rated the risk moderate to low.
