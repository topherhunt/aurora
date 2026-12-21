# fit-simplygon: trunk tube + billboard cloud + shared tiles

**The winner.** It beats the other two by a wide margin, and it beats everything the owner tried in three months of Aurora tree experiments. Under the same rules as the others (square cards, no fade), its holdout totals were 0.18 high / 0.21 low, against decoret's best 0.25 / 0.24 and fit-procedural's best 0.32 / 0.31. The game ships its opaque **blob-8 trees (2000 / 1000 / 400 triangles) with filled-in crowns, `blob-8-supported`**, which have no alpha-tested overdraw (Open Heroes' ADR-0108, ADR-0110). The [guide](../52-low-poly-trees.md) explains the whole process, concept to game, to a reader new to it; this file holds the exact constants and results. **k3-64 ("simplygon: 3 shared 32 px tiles, 64 atlas") is the best of the masked trees**: it scores within 0.002-0.01 of one unique bake per card with 64x fewer atlas texels, at 500 + 100 triangles. Both use a 64² atlas plus a 128² leaf tile, and one command takes a reference GLB to every tier.

One command turns a reference tree (a high-poly mesh, or an ordinary carded one: `../fit-scrub` is the worked example) into a high and a low tree per variant (and a mid one for the blobs), sharing one small atlas:

```
TREEFIT_TREE=<asset id> pnpm tree:fit packages/client/src/render3d/foliage/fit-simplygon/job.ts [variant...] [--quick] [--tier=high|mid|low]
```

With no variant names it fits `k3-64`, `blob-8` and `blob-3` (about 11 minutes on an M4 for the first two, and 15 to 18 more for `blob-3`; `--quick` skips refinement and takes seconds; `--tier` fits one tier, exactly as a full run would, so a variant's tiers can be fitted side by side in separate processes). It writes `public/assets/foliage/fit/simplygon/<asset id>/<variant>.{high,mid,low}.glb` and its entries in `simplygon/manifest.json`, the leaf tile `public/assets/foliage/fit/tiles/<asset id>-leaves.png`, and TRAIN sheets and atlases (`<variant>.atlas.png` matted on grey, `<variant>.atlas-rgba.png` raw) to `packages/tools/runs/treefit/simplygon/<asset id>/`.

## Adding a tree

1. Add an entry of kind `tree` to `packages/tools/src/mesh/assets.json`, with its height, leaf colours, grade and prompt. Ask for a full crown, a visible trunk and one or two lopsided features; leave out scenery.
2. Make its concept and raw mesh as for any other asset.
3. `TREEFIT_TREE=<id> pnpm tree:fit .../fit-simplygon/classify.ts` writes `packages/tools/runs/treefit/classify/<id>.png`, the raw mesh beside what the fit takes for leaves (as baked), bark (red) and trunk (blue), and prints the crown's and the foot's hues. Set `leaf` from those until the crown is leaves and the trunk is blue all the way up.
4. `TREEFIT_TREE=<id> pnpm tree:fit .../fit-simplygon/job.ts blob-8 --quick` (about 30 s), then `TREEFIT_TREE=<id> pnpm tree:fit .../fit/closeup.ts simplygon/<id>/blob-8.high`. Set `grade` by eye; each channel is at most 1.
5. The same fit without `--quick` (about 12 minutes, or 6 with the three tiers side by side).
6. `TREEFIT_TREE=<id> pnpm tree:fit .../fit-simplygon/support-job.ts <id>` makes the `blob-8-supported` tree that ships, then `TREEFIT_TREE=<id> pnpm tree:fit .../fit/evaluate.ts simplygon` scores both. Look at it with `closeup.ts` and in `models.html`.
7. Add the id to its biome in `foliage/trees.ts`.

## Method as built

1. Faces (`faces.ts`). Every reference face gets its area, normal and mean map colour; a face is leafy if its colour is in the tree's `leaf` hue range and saturated enough. A face is known by its centre alone, so faces with an edge over 0.35 m are split first.
2. Trunk (`trunk.ts`). The trunk starts at the middle of the bark in the lowest 6% of the tree. Non-leafy faces are sliced every 0.25 m from the ground up; in each slice the axis centre and radius are tracked from the slice below, and tracking stops when three slices in a row find no bark. On the wild pine that is 49 slices up to 11.9 m with a 0.85 m base. The tree's trunk is a generated tube along that profile: 5 sides x 6 segments (60 tris) for high, 3 x 2 (12 tris) for low, rings bunched towards the base, top ring narrowed. Its texture is the bark faces unwrapped by angle and height into one atlas slot. Faces within the tube radius (any colour) and the root flares are the trunk and are left out of the card bakes. No Blender: the main branches inside the crown are not modelled as geometry, they are baked into the cards.
3. What is visible (`gpu.ts` `visibility`). Face-ID renders from 64 seeded views count each face's visible pixels, so the 151k of 290k faces that are never seen carry no weight, and the visible ones are weighted by how much they show.
4. Cards (`job.ts` `fitCards`). Visibility-weighted k-means on visible non-trunk face centres gives one cluster per card: (tris - bark tris) / tris per card, so 220 for high and 44 for low with quads. Clusters of 12 faces or fewer are stray scraps: each is dropped and the heaviest cluster halved to take its place (clustering the rest afresh makes new scraps every time, and ate a whole bush). PCA on each cluster gives the card plane (largest two axes); its rectangle covers the 3rd to 97th weighted percentile plus 0.25 m and its slab depth is the 85th percentile of distance from the plane plus 0.1 m. Each card is baked on the GPU (`Baker`: an ortho camera through the slab rendering the foliage faces' map colour, 128 px, 4x MSAA), trimmed to the bake's alpha bounds, grown by `GROW` (1.11) and baked again. The bake's alpha is then replaced by an organic mask (`mask.ts`): the coverage inside a rounded outline (superellipse, exponent 4) whose radius wanders by angle between 0.76 and 0.9 of the half-width, blurred (sigma 2 bake px), cut at half, and turned into a soft distance field (alpha 0.5 on the edge, 1 ten bake px inside, 0 four outside). So no card ends in a straight line, and the edge-on fade erodes it from its thin parts first.
5. Tiles (`tiles.ts`). Every bake (high and low cards together) is shrunk to 16 px. The distance between two bakes is the minimum, over the 8 rotations and flips, of the squared difference in alpha plus 0.5 x colour divided by the bake's own mean colour, so tiles are matched on leaf shape and local shading, not hue. Weighted k-medoids (weight = card area, 6 seeded restarts) picks K medoid bakes as tiles and gives every card its tile and transform. Each stored tile is shrunk to the slot size and stored as grey shading (luma, scaled to a linear mean of 0.5): the colour comes from the leaf tile and the tints.
6. Leaf tile (`leafTile.ts`). A 128² repeating colour tile cut from the reference's own foliage texture: the leafiest square window (at least 90% leafy texels by a summed-area table) about 1.5 m of foliage across at the reference's texel density, made tileable by fading a 25% overlap band in from the opposite side (deviations from the mean rescaled so the blend does not go flat), with luma below the mean deepened (power 1.6) so the darks read as depth, not mud, without brightening anything. On the wild pine it covers 3.95 m. The owner's Aurora needle tile `tiles/pine-needles.png` is kept but no longer used: up close it read too spackled and bright for a distant crown.
7. Atlas and skins (`model.ts`). The tiles and the bark take one slot each in the smallest power-of-two atlas that holds them. A tile's clear texels are first filled from its own nearest colour (`storedTile`): filled across the whole atlas they take the bark's, and a triangle that reaches past its mask then shows dark slivers. A card's UVs pick its slot through its transform. The leaves also carry `uv1` in metres over the leaf tile's span (a seeded offset per card), named in the material extras with `fade: true` (see `../fit/README.md`). Vertex colours are a linear tint, bilinear across the card from its four quadrants: the bake's quadrant mean over the drawn tile's (grey x leaf-tile mean), after the transform, which is how 3 tiles still give 264 differently shaded cards. Normals point 70% outward from the trunk axis at the card's height (tilted up 0.35) and 30% along the card's facing, so wrap lighting shades the crown as a volume. The low tree uses the high tree's atlas.
8. Grade (the tree's `grade` in `assets.json`). TRELLIS bakes leaves too light and, for some broadleaves, too neon. The leaves' material colour multiplies them to the colour wanted: linear (0.44, 0.55, 0.33) puts the wild pine on the mean albedo of the owner's Aurora pines as drawn. glTF allows no channel above 1, so a grade only darkens. It sits outside the fit: the tints and the scorer work in the reference's own colours, so a new grade needs new GLBs but no new fit. Darkening the leaf tile instead does nothing, because the tints cancel it. A per-instance tint (`InstancedMesh.instanceColor`) multiplies on top of it.
9. Refinement (`refine.ts`). Against the harness scorer on the 24 TRAIN views (high at 120 px, low at 80 px): first each card tries its other 7 transforms and its 2 next-nearest tiles and keeps the best; then 3 coordinate-descent passes over every card try +/- steps of 8 moves (scale either side, shift along each axis, rotate about each axis), accepting any that lower the total, with the step halving each pass. Refinement takes k3-64's TRAIN from 0.24 to 0.18 (high) and from 0.35 to 0.22 (low), and does most of the work: card geometry matters far more to the score than texels.
10. Export. One `CanvasTexture` shared by the bark and leaves materials. The job reloads every GLB through `loadFitTree` and scores it again; reloaded and in-memory TRAIN totals agree to 1e-4 (2e-3 for blob-8, whose opaque leaves skip `cardTexture`). It then runs `openEdges` on each reloaded masked tree and throws if any card edge is opaque.

## Opaque blobs (`blob-8`)

The same cards, tiles and refinement with no alpha test: each card is its mask's outline as one solid polygon (`blob.ts`). A polygon can draw only one piece, and an airy crown (birch, aspen, willow) bakes into many small ones, so the mask is gathered first (`mask.ts` `gather`): the foliage is blurred just enough that one piece holds 85% of it, and cut to an area between what its leaves cover and what its envelope does. A dense crown keeps its outline. The mask's largest piece, holes filled, is traced along its pixel edges (turning toward the inside at pinches, so the trace stays one simple loop), simplified by Visvalingam to 8 corners for high and 6 for mid and low without letting the outline cross itself, and earcut into triangles. At 2000 / 1000 / 400 tris that is 323, 242 and 97 cards, exported as glTF OPAQUE. It is a declared exception to the masked rules: up to 4x the triangle budget, and its straight polygon edges are its silhouette. In exchange every leaf fragment is opaque, so it gets early depth rejection and no alpha-test cost, which is what matters on mobile VR. It shares k3-64's atlas size and leaf tile, but its atlas is fully opaque: a PNG loses the colour of clear texels, and a polygon's simplified edge reaches past the mask. Cards turned edge-on shrink to nothing in the vertex shader (`../fit/README.md`, `shrink`), which hides the thin slivers they would show as without discarding a fragment; refined with it on, it costs 0.0015 on high and 0.004 on low.

## One-triangle cards (`blob-3-supported`)

The same triangles and the same fit, spent on many small cards of one triangle each. A shape cut to 3 corners loses much of its mask, so each card is first scaled to its leaves' area (`blob.ts` `swellToMask`). Every tree has it, for comparison with blob-8 in `models.html`; the game still draws `blob-8-supported`. The fit itself, `blob-3`, is a draft that only `support-job.ts --source=blob-3` reads: it is saved to `packages/tools/runs/treefit/simplygon/<asset id>/` and left out of the manifest.

On the wild pine, each with its crown filled in (`blob-4`, cards of two triangles, was measured and dropped; its files are in the same runs folder):

| | cards, LOD0 / 1 / 2 | LOD0 | LOD1 | LOD2 | opaque fill | leaf vertices | GLBs together |
|---|---|---|---|---|---|---|---|
| blob-8 | 323 / 242 / 97 | 0.121 | 0.118 | 0.147 | 3.9 / 3.6 / 2.9 | 2584 / 1452 / 582 | 425 KB |
| blob-4 | 970 / 484 / 194 | 0.095 | 0.101 | 0.118 | 5.2 / 4.3 / 3.5 | 3880 / 1936 / 776 | 569 KB |
| blob-3 | 1940 / 968 / 388 | 0.092 | 0.095 | 0.107 | 6.7 / 5.2 / 4.1 | 5820 / 2904 / 1164 | 819 KB |

Holdout totals of every tree's `blob-3-supported`, to set against the blob-8 table below:

| tree | LOD0 | LOD1 | LOD2 | LOD1 fill |
|---|---|---|---|---|
| steppe-pine-wild | 0.092 | 0.095 | 0.107 | 5.23 |
| forest-pine-cone | 0.073 | 0.074 | 0.088 | 5.31 |
| steppe-scots-pine | 0.090 | 0.095 | 0.123 | 4.60 |
| greenland-oak-broad | 0.105 | 0.116 | 0.127 | 4.70 |
| greenland-oak-tall | 0.115 | 0.111 | 0.127 | 5.15 |
| greenland-birch-tall | 0.326 | 0.307 | 0.315 | 4.02 |
| greenland-birch-leaning | 0.400 | 0.385 | 0.386 | 3.58 |
| forest-aspen-green | 0.263 | 0.250 | 0.261 | 4.14 |
| forest-aspen-gold | 0.325 | 0.301 | 0.297 | 4.21 |
| forest-beech | 0.060 | 0.063 | 0.076 | 4.96 |
| forest-maple-russet | 0.273 | 0.268 | 0.276 | 3.45 |
| marsh-willow | 0.332 | 0.314 | 0.308 | 3.85 |
| snow-spruce | 0.110 | 0.102 | 0.124 | 6.26 |
| sand-acacia | 0.088 | 0.093 | 0.112 | 6.26 |
| sand-cypress | 0.078 | 0.069 | 0.082 | 6.84 |

**It looks and scores better than blob-8 on every tree at every level**, by 7% to 36%: least on the willow, aspens, birches and maple, whose airy crowns neither version matches closely, most on the beech and pine cone. The crown reads as needles or leaves instead of plates, its rim is spiky instead of cut, and the real crown's gaps come through. The price is fill, all of it opaque: 15-75% more at LOD1, most on the narrow or dense crowns (cypress, spruce, acacia), and up to 2.4 times as much at LOD0. It also costs over twice the vertices, since cards share none, and a fit of 11 to 32 minutes a tree. It has not been timed on a headset.

## Filled-in crowns (`blob-8-supported`)

A fitted crown can look hollow, since the score rewards cards at the surface, and airy crowns leave many cards floating. `support-job.ts` makes a separate copy of each finished blob-8 tree that repairs both. It refits nothing and only reads blob-8's files:

```
pnpm tree:fit packages/client/src/render3d/foliage/fit-simplygon/support-job.ts [asset id...] [--source=blob-3] [--only=grow,join,branch]
```

With no asset ids it does every blob-8 tree, in about 15 s. `--source=blob-3` repairs the named trees' one-triangle fits instead, about 25 s a tree. `--only` applies just the steps it names and calls the variant `blob-8-<steps>`. Each level is worked on by itself, after the fit, since its cards are its own.

1. **Grow** (`support.ts` `growInterior`). A card grows about its centre by up to 50%, by how much of the crown's leaf area lies beyond it in the direction where least does: nothing at 2%, all of it at 12%.
2. **Join** (`joinIslands`). Every group of cards that touches nothing else is brought to its neighbours until the crown is one piece. Cards stay flat, because the edge-on shrink and the lighting treat each as having one facing: the loose group tilts (at most 25 degrees) or shifts just enough for its plane to meet the neighbour, then one corner is drawn out within that plane, by at most 0.6 of the card's reach, since further reads as a spike. The cheapest way that folds no card and breaks no contact wins. Strays of up to three cards too far off for that are carried in whole, which also clears the specks beside the trunk. A larger group still apart gets a twig.
3. **Branch** (`branches.ts`). 9 / 7 / 5 branches per level leave the trunk or an earlier branch, each picked to bring the most dense leaf area nearest to wood, and turned down if its middle would come into plainer view than its foot. Each is a crooked ribbon of 3 / 2 / 1 quads and a tip triangle in the trunk's own bark, turned about its length to face the camera in the vertex shader (`../fit/README.md`, `branches`). They are planned once, on the high tree, so they do not jump between levels; each level then seats their feet on its own trunk and their tips on its own cards.

The branches come on top of blob-8's triangles: at most 2070 / 1035 / 415, which `evaluate.ts` reports as over budget. Opaque fill rises by a quarter to a half, from the larger interior cards. The holdout total barely moves (from 0.007 better to 0.020 worse), because the score sees gaps the reference has being filled, and cannot see a floating card. Judge this variant by eye.

The groups each crown was in before joining (one at every level after), the holdout totals, and LOD1's opaque fill:

| tree | groups before, LOD0 / 1 / 2 | LOD0 | LOD1 | LOD2 | LOD1 fill |
|---|---|---|---|---|---|
| steppe-pine-wild | 54 / 45 / 32 | 0.121 | 0.118 | 0.147 | 3.62 |
| forest-pine-cone | 42 / 33 / 13 | 0.102 | 0.101 | 0.123 | 3.90 |
| steppe-scots-pine | 26 / 34 / 14 | 0.118 | 0.118 | 0.145 | 3.26 |
| greenland-oak-broad | 86 / 65 / 30 | 0.135 | 0.137 | 0.169 | 3.57 |
| greenland-oak-tall | 67 / 58 / 31 | 0.152 | 0.142 | 0.169 | 3.72 |
| greenland-birch-tall | 207 / 144 / 68 | 0.374 | 0.355 | 0.358 | 3.23 |
| greenland-birch-leaning | 198 / 167 / 69 | 0.459 | 0.438 | 0.453 | 2.99 |
| forest-aspen-green | 179 / 139 / 59 | 0.304 | 0.293 | 0.302 | 3.16 |
| forest-aspen-gold | 175 / 147 / 50 | 0.368 | 0.338 | 0.334 | 3.52 |
| forest-beech | 71 / 58 / 27 | 0.082 | 0.083 | 0.119 | 3.75 |
| forest-maple-russet | 153 / 129 / 53 | 0.316 | 0.299 | 0.320 | 3.00 |
| marsh-willow | 178 / 142 / 56 | 0.358 | 0.344 | 0.346 | 3.16 |
| snow-spruce | 23 / 20 / 12 | 0.148 | 0.136 | 0.161 | 3.92 |
| sand-acacia | 23 / 22 / 8 | 0.107 | 0.109 | 0.140 | 3.98 |
| sand-cypress | 2 / 4 / 3 | 0.086 | 0.085 | 0.102 | 3.91 |

A joined card can still look loose where the card that joins it is seen edge-on and has shrunk away, mostly at the rim of the birches. A renderer that scales these trees' geometry by hand, as `town/models.ts` does for `_centre`, must also scale `_spine` as a position and `_axis` as a vector; it draws `blob-8-supported`.

## Holdout results on the wild pine

From `packages/tools/runs/treefit/report/simplygon/steppe-pine-wild.json` (24 HOLDOUT views, high at 240 px, mid at 140 px, low at 80 px; texels per evaluate.ts, the atlas plus the 16,384-texel leaf tile). Fit time is the variant's tile choice, build and refinement of both tiers; the shared preparation (faces, trunk, visibility, card bakes, distance matrix) adds about 5 s once per card count. The blob-8 times are per tier, with the three tiers fitted side by side (`--tier`), 6 minutes in all. Every masked variant has 0 opaque samples on its card edges. Only k3-64 and blob-8 are kept; the others were measured and then dropped.

| variant | texels | tier | total | coverage | colour | alphaFill | opaqueFill | tris | fit time |
|---|---|---|---|---|---|---|---|---|---|
| unique-512 (220 x 32 px) | 278,528 (over budget) | high | 0.2231 | 0.0939 | 0.0528 | 3.82 | 0.07 | 500 | 283 s |
| | | low | 0.2396 | 0.1253 | 0.0530 | 3.06 | 0.06 | 100 | |
| k15-256 (15 x 64 px) | 81,920 | high | 0.2284 | 0.1001 | 0.0552 | 3.65 | 0.07 | 500 | 296 s |
| | | low | 0.2491 | 0.1296 | 0.0553 | 3.22 | 0.06 | 100 | |
| k15-128 (15 x 32 px) | 32,768 | high | 0.2282 | 0.0998 | 0.0549 | 3.67 | 0.07 | 500 | 277 s |
| | | low | 0.2483 | 0.1294 | 0.0549 | 3.20 | 0.06 | 100 | |
| k3-64 (3 x 32 px) | 20,480 | high | 0.2250 | 0.0961 | 0.0551 | 3.69 | 0.07 | 500 | 286 s |
| | | low | 0.2488 | 0.1303 | 0.0563 | 3.11 | 0.06 | 100 | |
| blob-8 (opaque, 3 x 32 px) | 20,480 | high | 0.1149 | 0.0692 | 0.0457 | 0 | 2.79 | 1998 | 376 s |
| | | mid | 0.1171 | 0.0766 | 0.0405 | 0 | 2.59 | 1000 | 286 s |
| | | low | 0.1460 | 0.1017 | 0.0443 | 0 | 2.10 | 400 | 76 s |

The total charges only alpha-tested fill, so compare blob-8 with the masked trees on coverage + colour: 0.115 against k3-64's 0.151 on high and 0.146 against 0.187 on low, with fill falling from 3.7 alpha-tested to 2.8 opaque fragments per silhouette pixel. Part of that is the 4x triangles (more, smaller cards), part is that a solid polygon has no half-covered rim to lose.

With square-cut cards, flat colour and no fade, k15-128 scored 0.1837 high and 0.2055 low; the masked rules cost about 0.045 on both tiers. Fill rises a third (2.75 to 3.67 on high): a curved outline wastes the card's corners, and the cards are grown to make room for it. Colour rises about 0.012: the leaf tile's mottle is real texture the smooth reference does not have, which the L1 colour error counts against it (the reference-derived tile costs 0.006 less than the needle tile did). Coverage rises on both tiers, much of it from the fade opening holes where a few big low cards turn edge-on. The score cannot see what the rules buy (no straight edges, leaf detail close up, no slivers); judge that with `../fit/closeup.ts`.

### blob-8 on the other trees

The holdout total per level, and LOD1's opaque fill. Airy crowns score worst: a gathered mask fills more than the reference's lace covers, on purpose. Their loosest sprays also end up as small cards floating at the crown's rim, which shows close up.

| tree | LOD0 | LOD1 | LOD2 | LOD1 fill |
|---|---|---|---|---|
| forest-pine-cone | 0.100 | 0.098 | 0.117 | 2.72 |
| steppe-scots-pine | 0.111 | 0.115 | 0.140 | 2.38 |
| greenland-oak-broad | 0.130 | 0.129 | 0.160 | 2.56 |
| greenland-oak-tall | 0.140 | 0.132 | 0.150 | 2.60 |
| greenland-birch-tall | 0.366 | 0.339 | 0.352 | 2.17 |
| greenland-birch-leaning | 0.443 | 0.418 | 0.436 | 1.93 |
| forest-aspen-green | 0.296 | 0.278 | 0.293 | 2.12 |
| forest-aspen-gold | 0.372 | 0.338 | 0.334 | 2.37 |
| forest-beech | 0.083 | 0.084 | 0.113 | 2.82 |
| forest-maple-russet | 0.307 | 0.294 | 0.309 | 2.12 |
| marsh-willow | 0.365 | 0.342 | 0.349 | 2.29 |
| snow-spruce | 0.136 | 0.125 | 0.144 | 2.72 |
| sand-acacia | 0.103 | 0.105 | 0.129 | 2.91 |
| sand-cypress | 0.081 | 0.075 | 0.087 | 3.02 |

## Texel trade-off

The curve is flat. From one unique 32 px bake per card to 3 shared 32 px tiles (64x fewer atlas texels) costs 0.002 on high and 0.009 on low. At 240 px and below the scorer sees card placement and per-card shading, not the mask inside a card, and the leaf tile carries the detail every variant shares. k3-64 is the pick; unique-512 showed the upper bound.

## What did not work or was dropped

- Normalising each tile's channels to their 98th percentile made a washed-out, pinkish atlas; tints undid it, so scores were unchanged, but the atlas was unreadable.
- More tiles (63, or one per card) bought nothing measurable, see above.
- A leaf tile made tileable by a half-shift cross-fade repeated visibly in a 2x2 pattern; the overlap fade above does not.
- Before refinement the cards are coarse (TRAIN 0.24 high, 0.35 low); the PCA rectangle alone is a poor card. Refinement is required, and is where the 3-7 minutes per variant go.
- HOLDOUT is about 0.05 worse than TRAIN on high (0.225 vs 0.176) and 0.03 worse on low. Part of that is resolution (high is refined at 120 px and evaluated at 240 px, where fine silhouette error shows), part is fitting to 24 views. Refining high at 240 px is the obvious next step and would roughly quadruple its time.
- The low trunk (3 sides, 2 segments) reads as a straight post, and the trunk stops where bark tracking is lost inside the crown, so the visible upper branches exist only as texture on cards.
