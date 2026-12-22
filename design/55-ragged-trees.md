# Ragged trees: how to grow a full, torn-edged tree that is cheap to shade

**Status: two pines built, neither planted.** The ragged pine and the Scots pine are Topher's picks on looks. The forest still wears `tree-v8.js`'s pine; the new two stand in for it only in the `tree trace` battery and the `near trees` row, until a headset run prices them. The rest of this file is the method, written so another species can be grown by it. [A new species](#a-new-species) is the recipe.

![A wood of both pines, from standing height](55-ragged-trees/wood.webp)

| | Today's pine | Ragged pine | Scots pine |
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
- **Budget:** at most 1000 triangles a tree, no slivers, at most 45 pieces, and no more shading than today's pine at 8 and 16 m with every layer counted. `scripts/check-ragged-trees.mjs` fails a tree that breaks any of these, or whose leaves hang under 2 m, where she walks.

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

![Today's pine, then the ragged pine from three sides, the last with the sun behind it](55-ragged-trees/ragged.webp)

**Scots pine: grow limbs, hang one pad on each.** The settings are the const `C`.

- 36 limbs from 3.2 to 10.1 m. Each takes the **emptiest side of the trunk**: 14 random directions are scored by how close earlier limbs stand in angle and height, and the lowest score wins. That fills the crown evenly without rings.
- Limb length follows an envelope, `R * (height left)^taper`, times 0.88 to 1.12; 15% are runts at 0.65 to 0.8. Limbs run level low down and rise toward the top, with a sag and a lifted end.
- Each limb carries one pad, wider the longer the limb, rolled up to half a radian and domed so its edges drop. Its inner 18% is left bare, with a three-triangle strip of bark for the limb.
- Shade falls 11% for each pad overhead, up to three.
- Four small tufts at different heights and turns close the leader.

![Today's pine, then the Scots pine from three sides, the last with the sun behind it](55-ragged-trees/scots.webp)

## A new species

What carries over is `sheet`, the limb placement, the limits above and the tools. What does not: `buildPine` stands every crown on `tree-v8.js`'s pine trunk, and `split` gives bare limbs `LAYER.BARK_PINE`. The first tree with another trunk should make those two arguments, and rename the function.

1. **Name what makes the species read** at 15 m: its outline, how its limbs leave the trunk, how much trunk shows, the size of its clumps. Look at photographs.
2. **Choose the crown.** If a generated tree already has the right outline, re-cut its boughs, as the ragged pine does. If not, grow limbs and hang pads, as the Scots pine does.
3. **Add it to `tools/trees/ragged/trees.js`**, which gives it the tools and the gate.
4. **Loop.** Build, `node tools/trees/ragged/measure.mjs <id>`, `node tools/trees/ragged/shoot.mjs <outdir> <id>`, then open the pictures and judge them against [the look](#what-it-should-look-like), always beside a tree already liked. Look at `tree` (three sides, one backlit), `close` (5.5 m, and up from the trunk), `stand` (a wood at eye height), `tip`, and `mix` and `far` with a second species (`ragged+scots`). Problems hide in single views: the hooked tip showed only in `tip`, flat slabs only in `close`.
5. **Fix looks in this order:** outline, bough size and spacing, shade, then the edge. More teeth never rescue a bad outline.
6. **Price it** with a step in `TREE_SUITE`, then plant it. Planting needs `planted: true` in `TREE_BANK_SPECIES` (`src/props/tree-bank.js`), a facade and a card made from the new mesh so the swap at 24 m does not show, and a coarser mesh for 8 to 24 m only if the battery says the full one costs too much there.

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
- Leaf cards fitted to a detailed mesh (`design/52-low-poly-trees.md`) looked worse than today's pine and cost about 1 ms at best.

The two kept trees came from the slashed-bough variant and the Scots pine variant, each made fuller and more connected.

## The tree battery

`tree trace` on the debug panel runs `TREE_SUITE` (`src/v2/perf-suite.js`): today's trees, all ragged pines, all Scots pines, today's again, then the two in reverse and today's once more, about 40 s in all. Stand in dense forest. `near trees` beside it cycles the same swap by hand. A new room, or starting the trace, puts today's trees back.

`src/v2/render/near-pines.js` swaps the geometry on the trees' own near meshes, so instances, material, wind, snow and dissolves are the shipped ones and the reading is the price of the shape. Every near tree changes, out to 24 m, and **both near tiers wear the full mesh**, where today's pine drops to 201 triangles past 8 m. So the reading is on the high side of what a planted tree with a coarser middle tier would cost. Facades and cards from 24 m do not change.

Read it with `node scripts/trace-report.mjs`: the "swapped" table gives each pine's cost over today's trees, twice. If the two readings of one pine differ by as much as the cost, run it again.
