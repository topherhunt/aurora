# Ragged trees: how to grow a full, torn-edged tree that is cheap to shade

**Status: the forest is these two pines, half and half, the taller a tree the likelier a Scots pine (about 3 in 10 of the shortest fifth, 3 in 4 of the tallest).** `tree-v8.js`'s pine is no longer planted; it is worn only by the `tree trace` battery and the `near trees` row, for comparison. With both near tiers in the full mesh the new pines cost 0.5 to 0.7 ms on a Quest 2 (`_notes/perf-ledger.md`); with LOD1 coarse, as planted, they are unpriced. The rest of this file is the method, written so another species can be grown by it. [A new species](#a-new-species) is the recipe.

![A wood of both pines, from standing height](55-ragged-trees/wood.webp)

| | Old pine | Ragged pine | Scots pine |
|---|---|---|---|
| Code | `src/props/tree-v8.js` | `src/props/pine-ragged.js` | `src/props/pine-scots.js` |
| Triangles, vertices | 352, 385 | 549, 579 | 820, 911 |
| Connected pieces of foliage | 11 | 27 | 40 |
| Leaf area | 152 m2 | 137 m2 | 100 m2 |
| Shaded at 8 m, every layer / with depth reject | 1 / 1 | 0.92x / 0.95x | 0.74x / 0.82x |
| Shaded at 16 m, the same | 1 / 1 | 0.93x / 0.94x | 0.63x / 0.76x |
| Screen covered at 8 m | 1 | 1.04x | 1.07x |
| Crown width, lowest leaf | 6.23 m, 2.36 m | 6.87 m, 2.25 m | 6.45 m, 2.53 m |

The shading figures are a software estimate (`tools/trees/ragged/measure.mjs`), not a headset reading.

## What it should look like

- **Distinct, full boughs.** Each bough is one shape the eye can follow from the trunk to its end. This matters more than any amount of detail.
- **Mildly ragged, by cutting.** The raggedness is blunt teeth and notches in the edge of a full bough. A crown made of many loose shards reads as noise ("a cacophony"), however realistic each shard is.
- **Irregular.** Boughs differ in length, turn, roll and pitch, so no ring, no mirror line and no repeated outline shows.
- **Sky through the gaps between boughs,** not through holes in them. Bare limbs may show in those gaps.
- **A closed tip.** Boughs that meet only at their butts stick out at the top as hooks. The top is one closed shape, or a few small tufts fanned round the leader.
- **Dark inside, light at the ends.** The crown has no shadow of its own, so vertex shade does that work, and a dark inner patch reads as depth for nothing.

## What makes it cheap

- **No alpha, anywhere.** `discard` costs the GPU its early depth test. Every edge is geometry, on the opaque needle tile, in the game's one tree program.
- **Shaded pixels are the bill, not triangles.** Each layer of foliage is shaded, and the GPU shades whole 2x2 blocks once per triangle that touches them, so every edge has a price, shared inner edges included. Cut foliage away to pay for the edges the cutting adds; never lay new pieces over an old crown.
- **No slivers.** A leaf triangle under 6 cm across is nearly all wasted blocks. Teeth are fat: 10 to 40 cm.
- **Few connected sheets.** One bough is one sheet with shared vertices. Loose cards need more vertices and more overlap to look as full.
- **Budget:** at most 1000 triangles a tree, no slivers, at most 45 pieces, and no more shading than the old pine at 8 and 16 m with every layer counted. `scripts/check-ragged-trees.mjs` fails a tree that breaks any of these, or whose leaves hang under 2 m, where she walks.

## How a bough is made

`sheet(out, ctx, o)` in `src/props/pine-bough.js` adds one bough and knows nothing about species. It is given a **spine** (three or four points from butt to end) and a **hem** function (the full outline on each side), and does this on each side:

1. **Notches.** `teeth` + or - 1 notch bottoms are set along the side at jittered spacing. Most go in by `cut` (about 0.1 to 0.3 of the half width). A few, by `splitChance`, go in by `split` (about 0.45 to 0.65): those are the deep tears that stop the edge looking sawn.
2. **The body.** The spine and the chain of notch bottoms are zipped into triangles. Of every possible zip, a memoised search takes the one with the fewest slivers. A greedy zip left about 14% slivers; this leaves none.
3. **Teeth.** Each gap between two notches gets a blunt tooth outside the body, usually two-cornered, reaching `reach` times the hem. A tooth that comes out as a sliver is redrawn up to six times and then left off.
4. **Ripple.** Notches and teeth are lifted or dropped by up to `ripple` of the half width, so the sheet is never flat and catches the light in facets.
5. **Texture.** The tile is laid on each half's own flat plane, 1 unit a metre, turned and offset at random a bough. Laying it by distance from the spine stretches the needles into streaks on a steep fold.
6. **Light.** A vertex normal is its faces' mean, turned to the sky side, then leaned `sky` of the way to straight up and `outward` away from the trunk. Both faces of the sheet light alike.
7. **Shade.** The caller's `shade(point, along, edge)`, times a `tone` of 0.86 to 1.12 a bough so neighbours separate.

All randomness comes from one seeded generator, so a seed is a tree. Try several seeds for each setting and keep the best by eye: 11 for the ragged pine, 9 for the Scots pine.

## The two crowns

**Ragged pine: re-cut a crown that already works.** Each of `tree-v8.js`'s boughs keeps its seat and gives its spine and outline to `sheet`. Before cutting, each is varied: length 0.84 to 1.16, width 0.86 to 1.06, turn and roll within 0.2 radians, height within 0.16 m, and droop flattened to 0.86. The top three boughs give way to `cap`, a closed six-sided cone with a toothed hem.

![The old pine, then the ragged pine from three sides, the last with the sun behind it](55-ragged-trees/ragged.webp)

**Scots pine: grow limbs, hang one pad on each.** The settings are the const `C`.

- 36 limbs from 3.2 to 10.1 m. Each takes the **emptiest side of the trunk**: 14 random directions are scored by how close earlier limbs stand in angle and height, and the lowest score wins. That fills the crown evenly without rings.
- Limb length follows an envelope, `R * (height left)^taper`, times 0.88 to 1.12; 15% are runts at 0.65 to 0.8. Limbs run level low down and rise toward the top, with a sag and a lifted end.
- Each limb carries one pad, wider the longer the limb, rolled up to half a radian and domed so its edges drop. Its inner 18% is left bare, with a three-triangle strip of bark for the limb, narrow at the trunk and tapering to a point. The strip turns about its own length to face her and is shaded as if round, darker beneath; its normal carries the limb's direction so the shader can (`src/props/limb.js`).
- Shade falls 11% for each pad overhead, up to three.
- Four small tufts at different heights and turns close the leader.

![The old pine, then the Scots pine from three sides, the last with the sun behind it](55-ragged-trees/scots.webp)

## A new species

What carries over is `sheet`, the limb placement, the limits above and the tools. What does not: `buildPine` stands every crown on `tree-v8.js`'s pine trunk, and `split` gives bare limbs `LAYER.BARK_PINE`. The first tree with another trunk should make those two arguments, and rename the function.

1. **Name what makes the species read** at 15 m: its outline, how its limbs leave the trunk, how much trunk shows, the size of its clumps. Look at photographs.
2. **Choose the crown.** If a generated tree already has the right outline, re-cut its boughs, as the ragged pine does. If not, grow limbs and hang pads, as the Scots pine does.
3. **Add it to `tools/trees/ragged/trees.js`**, which gives it the tools and the gate.
4. **Loop.** Build, `node tools/trees/ragged/measure.mjs <id>`, `node tools/trees/ragged/shoot.mjs <outdir> <id>`, then open the pictures and judge them against [the look](#what-it-should-look-like), always beside a tree already liked. Look at `tree` (three sides, one backlit), `close` (5.5 m, and up from the trunk), `stand` (a wood at eye height), `tip`, and `mix` and `far` with a second species (`ragged+scots`). Problems hide in single views: the hooked tip showed only in `tip`, flat slabs only in `close`.
5. **Fix looks in this order:** outline, bough size and spacing, shade, then the edge. More teeth never rescue a bad outline.
6. **Price it** with a step in `TREE_SUITE`, then plant it: a row in `TREE_BANK_SPECIES` (`src/props/tree-bank.js`) with `planted: true` and a card layer of its own in `src/textures.js`, and [its far tiers](#the-far-tiers). `Trees._speciesOf` deals the species by a tree's size and knows only these two, so give the new one its share there. Then run the real game in a wood and read its console: the far pictures are taken there, and `scripts/check-trees.mjs` covers only their framing.

**Broadleaves, and a gold aspen: a starting point, not yet tried.** A broadleaf's clumps are rounder than a pine's boughs and hang all round a limb rather than lying along it.

- Shape a clump as a shallow dome: two or three sheets sharing a limb's end at different rolls, with a high `dome` and a short, wide spine. A single flat pad will read as conifer.
- Make the edge rounder: more and shallower notches, `reach` near 1, two-cornered teeth nearly always. Long teeth read as needles.
- Lean normals further `outward` and less to the `sky`, so a round clump has a lit side and a dark side.
- Aspen: a tall narrow oval crown starting high on a slim pale trunk, short limbs rising at 40 to 60 degrees, 25 to 35 small clumps, and clear sky between them. Gold leaves are bright, so the inner shade must be darker than the pines' or the crown will look flat.
- In the repo already: an `aspen` row in `TREE_BANK_SPECIES`, unplanted, with a gold leaf tile (`LAYER.MAT_ASPEN`) and a far card layer, and a broadleaf trunk and limbs in `src/props/tree-oak.js`. No new texture is needed to try one.

## What was tried and dropped

Ten variants were built to one brief that asked for porous, frayed crowns, and none was kept as it stood. What they taught:

- **Porosity was the wrong goal.** Every crown that let the most sky through its boughs read as shards. The liked trees show sky between boughs.
- Loose sprays, torn shells and cross-hung scraps each looked real in one view and like paper or floating cloth in another.
- A dark core inside a frayed shell showed as flat black shapes.
- Leaf cards fitted to a detailed mesh (`design/52-low-poly-trees.md`) looked worse than the old pine and cost about 1 ms at best.

The two kept trees came from the slashed-bough variant and the Scots pine variant, each made fuller and more connected.

## The far tiers

Each tree has four rungs, and `LOD_BANDS` in `src/v2/render/trees.js` is where they change.

| Rung | From | What it is | Ragged | Scots |
|---|---|---|---|---|
| LOD0 | 0 m | the full mesh | 549 triangles | 820 |
| LOD1 | 12 m | the same boughs, fewer points, no teeth | 254 | 350 |
| LOD2 | 24 m | the facade: solid fans that turn to face her | 40 | 80 |
| LOD3 | 50 m | the card: a cut-out picture; some become clump cards of six trees (`src/props/tree-clump.js`) | 1 | 2 |

- **LOD1 is the same crown built `coarse`.** Every random draw is made as for LOD0, so each bough keeps its seat. `sheet` then thins the spine to one inner point and each outline to three. With no notches the crown comes out brighter, so the ragged pine's is toned down.
- **LOD2 is fitted, never drawn by hand:** `node tools/trees/ragged/facade.mjs <ragged|scots> <triangles>` places fans to match the far card's outline and shade, and writes `src/props/pine-<name>-facade.js`. Refit whenever the tree changes size; the bank throws until you do. A full crown needs about 40 triangles, one with sky between its boughs about 80: on fewer, the small boughs at the top are cut to three or four corners and read as loose puzzle pieces.
- **Choose the side the far tiers show.** The facade and the card both picture the tree from +z, so turn the crown until that side has a pointed top and no big bough seen flat on. The Scots pine's is `turn` in `src/props/pine-scots.js`: from its first side, and from 90 degrees round, the leader showed as separate blocks at any triangle count, and from 135 it closes to a point. Turning the crown turns every tier alike, and a planted tree's yaw is random, so nothing else changes. Refit after it. Judge the tip in `swaps`, which is cropped from the tip down.
- **LOD3 is photographed from LOD0 at boot.** A conifer fits one triangle. A crown broad at the top is cut off by it, so the Scots pine's card is `blunt`, a trapezoid of two. The pictures are framed by the tree's published `height`, which must be the crown's true top: a tuft above it is cut off, or stops the clump pictures being taken at all.
- **Match brightness last.** Each species has an `exposure` for its card (`TREE_BANK_SPECIES`) and a `gain` for its facade. `shoot.mjs <outdir> <id> swaps measure` shows each swap side by side and prints how far it moves the outline and the brightness.

## Choosing the distances

A swap belongs at the nearest distance that passes both tests, since every metre nearer is cheaper.

1. **Outline.** On a Quest 2 a gap of 1 m is 928 pixels divided by the distance in metres. Find the size of the largest thing the next rung gets wrong, and how many pixels that is.
2. **Depth.** Two eyes tell depths apart to about 1.3 m at 24 m and 5.6 m at 50 m. A crown is 6 to 7 m deep, so a flat rung is safe on this test from about 50 m, and seen at 24 m it relies on the eye not looking for it.

Then check the price: trees in a disc grow with its radius squared, so about 19 stand inside 12 m, 66 from there to 24 m and 311 from there to 50 m.

Measured outline shift, in pixels, with the old pine as the yardstick:

| Swap | Old pine | Ragged | Scots | Farther out |
|---|---|---|---|---|
| LOD0 to 1 at 8 m | 7.2 | 7.8 | 5.2 | at 12 m, where it is: 5.1 and 3.4 |
| LOD1 to 2 at 24 m | 5.0 | 5.8 | 5.4 | at 32 m: 4.3 and 3.8 |
| LOD2 to 3 at 50 m | 2.4 | 0.9 | 0.6 | at 24 m: 1.7 and 1.2 |

- **LOD0 runs to 12 m, not the old pine's 8.** What LOD1 drops is the teeth, 10 to 40 cm, and the torn edge is the point of the tree: they are 12 to 46 pixels at 8 m and 8 to 31 at 12.
- **24 m moves the outline for a reason no better fit removes:** the facade always shows the tree's front, whichever way the tree was turned. The quarter-second dissolve hides it.
- **50 m could come in on outline alone.** What holds it is price: a card's `discard` costs more than the facade's 40 solid triangles (`design/05-rendering.md`).

## The tree battery

`tree trace` on the debug panel runs `TREE_SUITE` (`src/v2/perf-suite.js`): the shipped forest, the old pine, and so on in turn. Stand in dense forest. `near trees` beside it makes the same swap by hand. A new room, or starting the trace, puts the shipped trees back.

`src/v2/render/near-pines.js` puts `tree-v8.js`'s pine on the trees' own near meshes, each tier wearing the old pine's mesh of that tier, so instances, material, wind, snow and dissolves are the shipped ones and the reading is the price of the shape. Facades and cards from 24 m do not change, and neither does the number of draws: the old pine is drawn as two variants too, so the extra draws of a second species are not in the reading.

Read it with `node scripts/trace-report.mjs`: the "swapped" table gives the old pine's cost against the shipped trees, twice, so a saving there is what the new trees cost. If the two readings differ by as much as the cost, run it again.
