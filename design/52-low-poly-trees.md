# Low-poly trees with opaque leaves, fitted to a detailed model

The pipeline was built in Open Heroes (`/Users/topher/Sites/personal/openheroes`, commit `10bb948`). [In Aurora](#in-aurora) says which trees are here, exactly how each was made and how the headset test runs. The rest is that repository's guide, `docs/pipelines/10-low-poly-trees.md`; "this game" in it is Open Heroes. Two companions carry the depth: [the method](52-low-poly-trees/method.md), with every constant, variant and score, and [the harness](52-low-poly-trees/harness.md) that scores a tree against its reference. The code stays in Open Heroes, under `packages/client/src/render3d/foliage/` (`fit/` and `fit-simplygon/`), and new trees are made there.

## In Aurora

**Status: rejected on looks.** The forest keeps its generated pines. Only the pine cone is loaded, and only by the tree battery and the `near trees` row below.

| Tree | Id | Variants here | Height | Leaf hue, saturation | Grade |
|---|---|---|---|---|---|
| Pine Wild | `steppe-pine-wild` | 1-tri, hex/oct | 16 m | 50-170, over 0.18 | 0.44, 0.55, 0.33 |
| Pine Cone | `forest-pine-cone` | 1-tri, hex/oct | 18 m | 50-170, over 0.18 | 0.6, 0.85, 0.5 |
| Aspen Gold | `forest-aspen-gold` | hex/oct | 15 m | 32-170, over 0.6 | 1, 1, 1 |

- **Files.** `public/trees/fit/<id>/<variant>.<level>.glb`, with the leaf tile in `public/trees/fit/tiles/<id>-leaves.png`. Levels `high`, `mid` and `low` are LOD0, LOD1 and LOD2, about 2060, 1035 and 415 triangles.
- **Variants.** `blob-3-supported` is one triangle a leaf card. `blob-8-supported` is eight corners a card on LOD0 and six on LOD1 and LOD2; the Open Heroes viewer calls it "opaque blobs, interior cards grown, loose cards joined, branches inside". Both have had the repair passes.
- **In the renderer.** `src/v2/render/fit-trees.js` loads a tree and holds the two vertex functions, on `MeshLambertMaterial` with Aurora's own lighting patch.

Score (lower is closer to the reference), opaque layers per pixel of silhouette with no depth test, and leaf vertices for the pine cone:

| Tree | Variant | LOD0 | LOD1 | LOD2 |
|---|---|---|---|---|
| Pine Wild | 1-tri | 0.092, 6.7 layers | 0.095, 5.2 | 0.107, 4.1 |
| Pine Wild | hex/oct | 0.121, 3.9 | 0.118, 3.6 | 0.147, 2.9 |
| Pine Cone | 1-tri | 0.073, 6.7, 5820 vertices | 0.074, 5.3, 2904 | 0.088, 4.2, 1164 |
| Pine Cone | hex/oct | 0.102, 4.1, 2584 vertices | 0.101, 3.9, 1452 | 0.123, 3.0, 582 |
| Aspen Gold | 1-tri (not copied) | 0.325, 5.0 | 0.301, 4.2 | 0.297, 3.7 |
| Aspen Gold | hex/oct | 0.368, 3.6 | 0.338, 3.5 | 0.334, 3.1 |

### The tree battery

`tree trace`, after `perf trace` on the debug panel, runs `TREE_SUITE` (`src/v2/perf-suite.js`): the current trees, the pine cone 1-tri, the pine cone hex/oct, the current trees again, then the two variants in reverse order and the current trees once more, so each variant has two readings. A step takes about 4 s and carries the usual ballast, so a cost shows even where the shipped frame sits under vsync.

A variant replaces every tree standing on one of the 3D mesh tiers, whatever its species: the fitted LOD0 inside 20 m and LOD1 from there to where the current LOD1 ends (24 m, held to 27). Each keeps its tree's spot, yaw and height. The facades from 24 to 50 m and the cards beyond are the same in every step, so the battery does not price fitted trees out to 50 m. The fitted trees have no wind, snow, tint or dissolve, which flatters them slightly. Only the height is matched: the crowns are 0.68 of it across against the current pine's 0.51 and their lowest leaves hang at 5% of it against 21%, so in dense forest (102 trees within 27 m at the spot of the first run) leaves fill the whole view from standing height. That adds fill and hides the world behind, so a cost read this way is not that of a same-shaped tree. Read it with `node scripts/trace-report.mjs`: the "swapped" table gives each variant's cost over the current trees. The first Quest 2 run cost +4.3 ms for 1-tri and +1.0 for hex/oct (`_notes/perf-ledger.md`, "The fitted trees").

The `near trees` row beside it cycles the same swap by hand (current, 1-triangle leaves, hex/oct leaves) for judging by eye. A new room, or starting `tree trace`, puts the current trees back.

### How these three were made

The prompts, verbatim. All three are `openai/gpt-image-2.6-sunburst` through OpenRouter, 3:4, high quality; the pictures are below. The raw meshes are TRELLIS.2 (`microsoft:trellis-2@4b` on Runware) at resolution 1024, a 2048 px texture and a target of 300,000 faces. The pine cone's took 46 s and $0.0315.

**Pine Wild** ($0.062, with a picture of a layered pine attached for its needles and colour (`packages/tools/runs/mesh/experiments/realpine/layered.png` in Open Heroes)):

```text
A real photograph of a single wild-grown mature pine tree about 20 metres tall that has lived through decades of wind, crowding and storms, so it is irregular and lopsided, not a neat symmetrical cone. Its straight-ish trunk of rough reddish-grey plated bark bends slightly partway up and has a flared base; it is bare for the bottom quarter except for one or two dead branch stubs. The crown is full and dense with dark green needle foliage in thick, drooping, overlapping pads of long pine needles, but uneven: noticeably heavier and wider on one side, with one or two long limbs reaching far out on that side, a flatter, shorter side opposite, a gap where a branch broke off, layers at irregular heights, and a slightly off-centre, rounded top. Foliage dominates, with only a few small gaps where a limb or the trunk shows through. Photorealistic natural botanical detail, not idealised. The whole tree from the root flare to the very tip, alone and centred with a clear margin on all sides, seen from the side at about a third of its height, on a seamless plain light-grey studio backdrop that shows through every gap in the crown. Soft even overcast light, no cast shadow, no ground, no grass, no other plants. Sharp focus throughout, no text, no border.

The attached image shows the kind of pine wanted: match its needle style, foliage density, colour and bark, but NOT its shape, which is too symmetrical and perfect; make the tree irregular and lopsided as described.
```

![The concept picture for Pine Wild](52-low-poly-trees/images/concept-steppe-pine-wild.webp)

**Pine Cone** ($0.050):

```text
A triangular mountain pine about 18 metres tall: a broad cone of a tree, wide and heavy at the bottom and narrowing steadily to a single pointed leader, so its outline reads at once as a triangle. The trunk of dark grey-brown scaly bark is straight and shows only for the lowest tenth. Dense dark green needle foliage hangs in thick, overlapping, slightly drooping boughs all the way up. It is wild, not a Christmas tree: the lowest boughs sweep out further on one side, several boughs up the flanks stick out past their neighbours, one notch is missing on the other side where snow broke a limb, the tiers sit at uneven heights, and the leader leans a little.

Exactly the one tree described and nothing more: the whole tree from the root flare to the very tip, alone and centred with a clear margin on all sides, seen from the side at about a third of its height, on a seamless plain light-grey studio backdrop that shows through every gap in the crown. It has one single trunk that can be followed from the ground up into the crown. Soft even overcast light, no cast shadow, no ground, no grass, no fallen leaves, no other plants. Sharp focus throughout, no text, no border.

Style: a real photograph of a real, wild-grown tree, photorealistic natural botanical detail, not idealised, not symmetrical and not a nursery specimen. The foliage is full and dense and dominates the tree, with only a few small gaps where a limb or the trunk shows through.
```

![The concept picture for Pine Cone](52-low-poly-trees/images/concept-forest-pine-cone.webp)

**Aspen Gold** ($0.050):

```text
A quaking aspen in full autumn colour, about 15 metres tall: a slightly crooked, slender trunk of smooth, pale grey-white bark with black knots and scars, bare for the lowest quarter. The dense crown is small, round leaves of rich golden yellow, deeper amber in the shadows and touched with yellow-green low down, in full overlapping tufts. The crown is a lopsided egg, broader low on one side, with uneven shoulders, one tuft reaching out on its own, and a blunt, off-centre top.

Exactly the one tree described and nothing more: the whole tree from the root flare to the very tip, alone and centred with a clear margin on all sides, seen from the side at about a third of its height, on a seamless plain light-grey studio backdrop that shows through every gap in the crown. It has one single trunk that can be followed from the ground up into the crown. Soft even overcast light, no cast shadow, no ground, no grass, no fallen leaves, no other plants. Sharp focus throughout, no text, no border.

Style: a real photograph of a real, wild-grown tree, photorealistic natural botanical detail, not idealised, not symmetrical and not a nursery specimen. The foliage is full and dense and dominates the tree, with only a few small gaps where a limb or the trunk shows through.
```

![The concept picture for Aspen Gold](52-low-poly-trees/images/concept-forest-aspen-gold.webp)

The raw meshes (`packages/tools/runs/mesh/source/<id>.glb` in Open Heroes, 18 to 20 MB each) are gitignored there and exist only on Topher's Mac. Without them a tree can still be drawn but not refitted; a new mesh from the same picture will differ. The score reports are `packages/tools/runs/treefit/report/simplygon/<id>.json`, also gitignored. Which variant Open Heroes ships, and why, is in its ADRs 0107, 0108 and 0110.

## The guide

This is a pipeline that turns one sentence about a tree into a realistic tree of 2000, 1000 or 400 triangles, with fully opaque leaves and 20,480 texels of texture. An image model draws the tree, an image-to-3D model turns the drawing into a 290,000-triangle mesh, and an optimiser fits a few hundred flat leaf polygons to that mesh by rendering both and comparing them. A last pass fills the crown, joins loose leaves to it and grows branches inside it. The thing it fits does not have to be a generated mesh: [an ordinary carded foliage model](#or-start-from-a-carded-model), with alpha-masked leaves, can be decimated and redrawn without alpha the same way.

![Fifteen trees, each about 1000 triangles: pines, spruce, beech, oaks, aspens, birches, cypress, maple, willow and acacia](52-low-poly-trees/images/all-trees.webp)

*The fifteen trees made with it so far, at the middle level of detail (about 1000 triangles each).*

| | |
|---|---|
| Triangles | about 2000 / 1000 / 400 (LOD0 / LOD1 / LOD2), trunk and branches included |
| Textures | one 64 x 64 atlas and one 128 x 128 leaf tile per tree, shared by every level |
| Transparency | none: no alpha test, no blending, no `discard` |
| Draw calls | two per tree type and level (leaves and bark), instanced |
| Files | about 230 / 130 / 60 KB of uncompressed glTF per level, plus a leaf tile of about 30 KB |
| Cost to make | about $0.13 of image and mesh generation, and about 10 minutes in all on an Apple M4 |
| Hand work | writing the prompt, checking the leaf colour range and choosing a colour grade |

It was built for a browser strategy game, with mobile VR such as Quest 2 in mind. **It has not yet been run on a Quest.** The measurements here are from a Mac; [Limits](#limits) says what is still unknown.

## Why not ordinary foliage

The usual low-poly tree is a set of rectangular cards with a leaf texture whose alpha channel cuts out the leaves. That has three costs on weak hardware:

- **Overdraw.** A convincing crown needs many overlapping cards, and most of each rectangle is empty. The GPU still runs the fragment shader on the empty part.
- **Lost early depth rejection.** A shader that can `discard` does not know whether it covers a pixel until it has run, so it cannot write depth early. On the Adreno GPUs in Quest headsets, such a draw also [cannot contribute to the low-resolution depth buffer during the binning pass](https://docs.mesa3d.org/drivers/freedreno/hw/lrz.html), which is what would let it hide the cards behind it cheaply.
- **Shimmer.** Alpha-tested edges alias, and thin with distance unless the mipmaps are corrected for it.

The usual fix is to spend fewer triangles and more texture. This pipeline does the opposite. Each card is cut out as **a solid polygon of 6 or 8 corners**, so the silhouette is geometry and every fragment is opaque. The triangles go where a renderer can see that they help, because the cards are placed by optimisation and not by hand.

## The pipeline at a glance

![Three trees through every step: concept picture, raw mesh, coloured cards, and the three levels of detail](52-low-poly-trees/images/pipeline.webp)

*Broad oak, Scots pine and birch. The cards column colours each leaf polygon at random to show how they are laid out. The raw meshes are drawn with their baked colours; the finished trees carry a colour grade.*

1. **Concept.** A text prompt becomes one picture of one tree.
2. **Raw mesh.** An image-to-3D model makes a textured mesh of about 290,000 triangles. It is the reference and is never shipped. If you already have a carded model of the plant, use that as the reference and skip the first two steps.
3. **Sort the faces.** Colour decides which faces are leaves and which are bark.
4. **Fit.** A trunk tube and a set of leaf cards are built from the reference, then improved against renders of it, once per level of detail.
5. **Repair.** Interior cards grow, floating cards are joined on, and branches are added inside the crown.
6. **Grade and ship.** A colour multiplier sets the final look. The files are ordinary glTF plus two small vertex-shader functions.

## Step 1: the concept picture

The picture matters most, because everything after it copies what it shows. Any good image model will do; these trees used OpenAI's `gpt-image-2.6-sunburst` at 1152 x 1536, high quality, about $0.05 each.

The prompt has three parts. The first describes the tree itself. This one made the Scots pine:

```text
A very tall old Scots pine about 24 metres tall: a long, slender, mostly bare trunk, grey-brown and deeply plated near the ground, turning smooth and bright orange-brown in the upper half, with a gentle sway in it. The crown sits only in the top two fifths: dense, rounded, billowing clouds of blue-green needle foliage, pressed close together, flat-topped and lopsided, one big cloud reaching out low on one side well below the rest, the others stacked unevenly to a broad off-centre top. One or two short dead branch stubs stick out of the bare trunk.
```

The other two are the same for every tree. The framing makes the picture usable as 3D input, and the style keeps it realistic:

```text
Exactly the one tree described and nothing more: the whole tree from the root flare to the very tip, alone and centred with a clear margin on all sides, seen from the side at about a third of its height, on a seamless plain light-grey studio backdrop that shows through every gap in the crown. It has one single trunk that can be followed from the ground up into the crown. Soft even overcast light, no cast shadow, no ground, no grass, no fallen leaves, no other plants. Sharp focus throughout, no text, no border.

a real photograph of a real, wild-grown tree, photorealistic natural botanical detail, not idealised, not symmetrical and not a nursery specimen. The foliage is full and dense and dominates the tree, with only a few small gaps where a limb or the trunk shows through.
```

What makes a prompt work:

- **Name one or two lopsided features**, such as a low bough on one side or an off-centre top. Without them the model draws a symmetrical garden tree, and a forest of those looks fake.
- **Ask for a full, dense crown.** Lacy crowns fit worst (see [Limits](#limits)).
- **Ask for a visible trunk.** The fit follows the bark up from the ground.
- **Ask for flat light and no shadow.** Light in the picture is baked into the mesh's texture.

## Step 2: the raw mesh

These trees used [TRELLIS.2](https://github.com/microsoft/TRELLIS.2), an open image-to-3D model, through a hosted API: resolution 1024, a 2048 px texture, a target of 300,000 faces. It takes about two and a half minutes and $0.075 per tree, and returns a GLB of about 25 MB.

The result has the right shape from every side, with real clumps and gaps. It is also an unstructured shell of tiny triangles with one baked colour texture. About half its faces (151,000 of 290,000 on the wild pine) cannot be seen from anywhere outside. Ordinary mesh simplification destroys it long before 2000 triangles.

Scale it to its real height in metres, with the base at the origin. Every distance below is in metres on a tree of 9 to 24 m.

### Or start from a carded model

The fitter only renders its reference, so any textured model that looks right will do. That includes standard foliage made of alpha-masked cards, if what you want is the same plant with fewer triangles and no alpha. It needs no picture, no mesh generation and no closed surface. The bushes here were made this way, from a masked-card shrub of 1588 triangles.

Three things differ from a generated mesh:

- **Respect the cut-out.** The pass that finds visible faces and the pictures taken of each cluster must both discard the texels the alpha mask cuts away, or the empty part of every card counts as leaves.
- **Take leaves and wood from their materials.** A carded model usually keeps them apart, so there is no need to sort faces by colour. Its stems can be carried over as camera-facing ribbons.
- **Scale it to tree height to fit it, then back.** The fitter's distances are tuned for trees of 9 to 24 m.

Dense plants work best. Solid polygons cannot draw sparse, lacy ones, which turn into dark lumps whatever the source is. In the code, `fit-simplygon/job.ts` reads one opaque mesh with one baked texture, and `fit-scrub/source.ts` shows how to read a carded plant instead.

## What we tried first

![Six versions of a pine: the raw mesh, a remeshed solid, a procedural tree, a Decoret billboard cloud, alpha-tested clustered cards, and opaque clustered cards](52-low-poly-trees/images/techniques.webp)

Every fitting method was scored by the same automatic comparison ([below](#the-score)), on views it had not been fitted to. Lower is better. These are for the wild pine, at 500 triangles for the high level and 100 for the low one unless stated.

| Method | High | Low | What we learned |
|---|---|---|---|
| Hand-written procedural trees | -- | -- | About twenty generators for oaks and pines. They look good close up, but a convincing crown takes hundreds of alpha-tested cards, and every species is new work. |
| Remeshed solid | -- | -- | The raw mesh rebuilt as a closed surface at 100 to 4000 triangles. Opaque and very cheap, but it reads as a smooth lump, and thin flat pads cross themselves below about 700 triangles. Good for boulders and dead wood. |
| Procedural generator with 53 parameters, fitted by CMA-ES | 0.436 | 0.454 | Stuck at the limits of its own generator after 44,000 renders. |
| The same, then every card adjusted greedily | 0.321 | 0.309 | Moving individual cards beat tuning the generator's parameters. This pointed to the final method. |
| Billboard cloud after Décoret et al. | 0.254 | 0.253 | 13 to 17 large planes that each catch as much of the tree as possible. About a minute per tree and good from afar, but it needs a 512 px atlas, and planes that cross show a straight seam. |
| The same with looser planes | 0.246 | 0.240 | Its best score. Tighter planes fit better but overdraw rises steeply: 43 planes fill each pixel 15 times. |
| **Clustered cards, square** | **0.184** | **0.206** | One small card per cluster of foliage, then refined. Clearly better than everything above. |
| Clustered cards, curved alpha mask | 0.225 | 0.249 | The same with a rule that foliage may never end in a straight line. It scores worse and looks better. |
| **Clustered cards, opaque polygons** | **0.115** | **0.146** | The final method, at 2000 and 400 triangles. |

The last row uses four times the triangles, so part of its lead is budget. The fairer comparison leaves out the score's penalty for alpha-tested overdraw: 0.115 against 0.151 on the high level and 0.146 against 0.187 on the low one. The measured fill also fell, from 3.7 alpha-tested fragments per pixel of silhouette to 2.8 opaque ones.

We call the winner "Simplygon-style" because it produces the kind of asset that [Simplygon's billboard cloud for vegetation](https://documentation.simplygon.com/overview/concepts/impostor.html) does: a real trunk plus billboards spread through the crown's volume. It shares no code with Simplygon and was not compared with it. The clustering, the render-and-compare refinement, the shared tiles and the opaque outlines are our own arrangement of mostly known ideas.

Three findings carried over to the final design:

- **Where the cards are matters far more than what is on them.** Going from one unique 32 px picture per card (278,528 texels) to three pictures shared by all cards (20,480) changed the score by 0.002 on the high level and 0.009 on the low one.
- **Refinement does most of the work.** The first guess for the cards is poor. On the curved, alpha-tested version, adjusting each card against renders took the training score from 0.24 to 0.18 on the high level and from 0.35 to 0.22 on the low one.
- **The score is not taste.** It preferred square cards to curved ones, and it cannot see a floating leaf. Use it to fit, and your eyes to choose.

## Step 3: the fit

### The score

Everything rests on one number, fast enough to compute tens of thousands of times. Render the reference and the candidate from the same 24 directions, unlit, and compare:

```text
total = coverage + colour + 0.02 * alphaFill

coverage   silhouette error: the summed difference in alpha over the union of both silhouettes,
           averaged over the image at full, half and quarter size
colour     the summed difference in premultiplied sRGB over the reference's alpha
alphaFill  alpha-tested fragments drawn per pixel of silhouette, with no depth test
           (0 for opaque leaves)
```

- The directions are seeded at random: 60% between 25 and 50 degrees above the horizon, 25% lower and 15% higher. **Match them to your own camera.** For a first-person or VR game, use mostly low angles.
- Use a second set of directions for reporting results, and never fit to it.
- Render each level at about the size it will have on screen: 120 px tall for LOD0 and LOD1, and 80 px for LOD2.
- Run it on the GPU. One score takes about 5 ms. This implementation runs in three.js in a headless browser, which needs no extra tooling and uses the same shaders as the game.

### Sort the faces

Take each face's centre, area, normal and mean texture colour. A face is a leaf if its hue and saturation fall in a range set per tree, for example hue 50 to 170 degrees and saturation over 0.18 for pines. Anything else is bark. Split faces with an edge longer than 0.35 m first, since a face is known only by its centre from here on.

Check the sorting with a picture before fitting: leaves in their own colour, bark in red and trunk in blue. It is the only setting that regularly needs a person.

### The trunk

Start from the bark in the lowest 6% of the tree. Move up in slices of 0.25 m, following the centre and radius of the bark near the previous slice, and stop after three slices without any. Lay a tube along that path: 5 sides and 6 segments for LOD0, 4 by 4 for LOD1 and 3 by 2 for LOD2, or 60, 32 and 12 triangles. Its texture is the reference's own bark, unrolled by angle and height into one 32 px tile.

### The cards

1. **Weigh faces by visibility.** Render face IDs from 64 directions and count each face's pixels. Hidden faces weigh nothing, so no triangles are spent on them.
2. **Cluster the visible leaf faces** by position with weighted k-means, one cluster per card. The triangle budget sets the count: 323, 242 and 97 cards for the three levels. Drop clusters of 12 faces or fewer as scraps, and cluster again.
3. **Fit a plane to each cluster** by principal component analysis. The card covers the 3rd to 97th percentile of the cluster in its plane, plus a 0.25 m margin.
4. **Take a picture of the foliage** near that plane, straight on, at 128 px.

### From card to opaque polygon

![The wild pine taken apart: a 64-pixel atlas with three grey leaf tiles and a bark tile, the green leaf tile, the trunk with its branches, and the leaf cards in random colours](52-low-poly-trees/images/anatomy.webp)

*Everything a tree is made of. The atlas and the leaf tile are enlarged.*

1. **Round it.** Keep only the foliage inside a soft-cornered outline whose radius wanders with the angle, so that no card ends up a rectangle.
2. **Gather it into one piece.** A polygon can only be one shape, but a sprig of birch is many. Blur the picture step by step until one connected piece holds 85% of the foliage, then threshold it so its area lies between what the leaves cover and what their overall envelope covers.
3. **Trace and simplify.** Trace the outline of the largest piece with its holes filled, and simplify it by Visvalingam's method to 8 corners (LOD0) or 6 (LOD1 and LOD2), skipping any removal that would make the outline cross itself. Triangulate it by ear clipping. A card of *n* corners costs *n* - 2 triangles.

**Fewer corners per card looks better still.** At the same triangle count, 1940 one-triangle cards make a furrier, more natural tree than 323 octagons. On all 15 trees tried, they cut the error score at every level of detail: by 7% to 15% on airy crowns such as birch and aspen, and mostly by 15% to 30% on dense ones. Scale each card to the area of its leaves after simplifying, since three corners cut off much of the shape. On the wild pine they draw 40% to 70% more opaque layers, but the depth test hides most of those, so only 16% to 20% more pixels are shaded. They also cost over twice the vertices, and a fit about twice as long as with two-triangle cards, which fall in between. The trees pictured here use 8 and 6 corners.

### Refine

For each card in turn, make a small change, score the whole tree, and keep the change if the total falls:

```text
for each card: try the other 7 rotations and mirrorings of its tile, and the 2 next-best tiles
for step in 0.2, 0.1, 0.05:
    for each card:
        for each of 8 moves: scale along u, scale along v, shift along n, u or v, turn about u, v or n
            try +step; if the total is no better, try -step
            keep whichever lowers the total, otherwise undo
```

Scales and shifts are relative to the card's size, and turns are twice the step in radians. There are no gradients and no learning. It works because a score is cheap and each card affects only a small part of the picture. All three levels take about 6 minutes when run side by side.

### Textures and colour from 20,480 texels

Every card multiplies three things together:

- **A grey shading tile.** Shrink all the card pictures to 16 px and group them by k-medoids into **three**, comparing each pair in all 8 rotations and mirrorings. Store the three as 32 px grey tiles. With the bark they fill a 64 x 64 atlas. Fill the empty corners of each tile from its own nearest colour, never across the whole atlas: a polygon that reaches past its tile would show slivers of bark.
- **A leaf tile.** This is a 128 px repeating patch cut from the leafiest part of the reference's own texture. Fade a 25% overlap across its edges so it repeats, and deepen its dark parts a little. It is mapped in metres on a second UV set with a random offset per card, so neighbouring cards do not match.
- **A vertex colour.** For each quarter of a card, divide the mean colour of the reference there by the mean colour of the tile. This is what gives a few hundred cards their own shade from three tiles.

A per-tree **grade** then multiplies the leaf colour as a material colour. The image-to-3D model makes leaves too bright, and sometimes neon, so most trees are darkened. Keep the grade outside the fit, so that changing it takes seconds. Vary the tint a little per instance as well.

### Normals

Do not light the cards by their flat normals, or the crown looks like crumpled paper. Blend 70% of a direction pointing outward from the trunk and slightly up with 30% of the card's own normal. The crown then shades as one rounded volume. Light both sides of a card the same way, and use wrapped diffuse light, `(N.L + 0.5) / 1.5`.

### Hide cards seen edge-on

A flat card seen from the side is a thin line, and a tree full of them looks like splinters. Alpha-tested foliage can fade them out, but that needs `discard`. Here each card shrinks to its centre in the vertex shader, between 12 and 5 degrees from edge-on. Every corner of a card carries the card's centre and flat normal:

```glsl
attribute vec3 _centre;
attribute vec3 _facing;

vec3 fitShrink( vec3 pos, mat4 toView ) {
  vec3 ray = normalize( ( toView * vec4( _centre, 1.0 ) ).xyz );
  float facing = abs( dot( normalize( mat3( toView ) * _facing ), ray ) );
  return mix( _centre, pos, smoothstep( 0.0872, 0.2079, facing ) ); // sin 5, sin 12 degrees
}
```

`toView` is the model-view matrix, times the instance matrix when instancing. Keep the shrink switched on while refining, so the fit allows for it.

## Step 4: the repair passes

A fitted tree matches the silhouette and still has two faults that the score cannot see. The crown is hollow, because hidden faces weighed nothing. Leaves also float, because a detached card costs nothing if it covers the right pixels. Three passes fix both in about a second per tree, without refitting.

![Close-ups of an oak crown and a maple crown before and after the repair passes: the gaps are smaller and dark branches run behind the leaves](52-low-poly-trees/images/post-processing.webp)

*Crowns of the broad oak and the maple, close up, before and after.*

**Grow the interior.** For each card, find the smallest share of the crown's leaf area that lies beyond it in any of 96 directions. That is its depth. Cards at the surface (2% or less) stay as they are, and cards at 12% or deeper grow by half. The silhouette hardly changes, but there is now foliage behind the gaps.

**Join the islands.** Group the cards that touch each other. The fitted crowns had between 2 and 207 separate groups. Join each loose group to a neighbour by the cheapest of these, until one group is left:

- tilt it (by up to 25 degrees) or shift it slightly, so its plane meets the neighbour, then draw out **one corner** of one card until it overlaps;
- carry it over whole, if it has three cards or fewer;
- give it a twig, if nothing else reaches.

Cards stay flat throughout, because the edge-on shrink and the lighting both rely on it. Reject any join that would fold a card or pull two touching cards apart, and limit how far a corner may stretch, or the crown grows spikes.

**Grow branches.** Add 9, 7 and 5 branches for the three levels. Each starts on the trunk or an earlier branch, climbs outward with a slight crook, and ends in the densest foliage that is not yet near any wood. Reject a branch if its middle would be more exposed than its foot. Plan them once, on LOD0, so they do not jump when the level changes, then move each end to fit the trunk and cards of the other levels.

A branch is a flat ribbon of one to three quads and a tip triangle, turned around its own length to face the camera. It looks round for 3 to 7 triangles:

```glsl
attribute vec3 _spine; // the point on the branch's centre line
attribute vec3 _axis;  // the line's direction times the signed half width; 0 on the trunk

vec3 fitBranch( vec3 pos, inout vec3 normal, mat4 toView ) {
  float half_ = length( _axis );
  if ( half_ == 0.0 ) return pos;
  mat3 turn = mat3( toView );
  vec3 eye = normalize( -( toView * vec4( _spine, 1.0 ) ).xyz );
  vec3 across = cross( normalize( turn * _axis ), eye );
  if ( dot( across, across ) < 1e-6 ) return _spine; // seen end-on
  vec3 side = normalize( transpose( turn ) * across );
  normal = normalize( normalize( transpose( turn ) * eye ) + ( half_ > 1e-4 ? side : vec3( 0.0 ) ) );
  return _spine + side * half_;
}
```

The passes add at most 70 triangles on LOD0, 35 on LOD1 and 15 on LOD2. They raise the opaque fill by a quarter to a half, to between 3.0 and 4.0 fragments per pixel of silhouette on LOD1.

## Drawing the trees

![A forest of about 300 pines beside a small settlement in the game](52-low-poly-trees/images/in-game.webp)

*Two of the pines in the game, with per-instance tint and scale.*

- **Use the LOD fitted for the size on screen.** LOD2 was fitted at 80 px tall and LOD1 at 120. In this game LOD1 is the default, LOD2 takes over when many trees are in view, and LOD0 is kept for close-ups.
- **Draw each tree type and level as one instanced mesh for leaves and one for bark.** The texture set is the same at every level.
- **Keep scales uniform.** If you scale the vertices themselves and not the instance, scale `_centre` and `_spine` as positions and `_axis` as a vector.
- **Check that your importer keeps the custom vertex attributes.** Many engines drop unknown glTF attributes. If yours does, pack them into spare UV channels.
- **Cast shadows from a lower level.** The shadow pass costs as many triangles as the main one. Ours uses the plain depth shader, so cards do not shrink in shadows, which is not visible.

Measured in the game on an Apple M4, at 1280 x 800 in a browser: 241 trees at LOD1 and 58 at LOD2, with terrain, buildings and shadows, take a median of 4.7 ms per frame. That frame is 974,000 triangles in 42 draw calls, of which about 427,000 triangles are not trees.

## Limits

- **Nothing has been measured on a Quest or on weak integrated graphics.** The design avoids what is known to be slow there, but that is reasoning and not a result. Measure fill first. Without a depth test, LOD1 draws three to four opaque fragments per pixel of silhouette; with it, the M4 shades about 1.9 of them on the wild pine, whatever order the triangles come in.
- **The triangle count is moderate.** A hundred trees at LOD1 are 100,000 triangles per eye before shadows. Dense forests in VR need LOD2 for most trees, and perhaps a fourth level fitted the same way.
- **Airy crowns fit worst.** Final scores run from 0.08 (beech) and 0.09 (cypress) to 0.35 (birch) and 0.44 (leaning birch). Birch, aspen, maple and willow become fuller and leafier than their references, because solid polygons cannot draw lace.
- **Up close, leaves are plainly polygons.** The look is meant for trees up to a few hundred pixels tall. The leaf tile has 1.5 to 5 cm per texel, depending on the tree.
- **A leaf at the rim can still look loose** when the card that connects it is edge-on and has shrunk away. It shows mostly on the birches.
- **There is no wind.** A sway in the vertex shader should work, since cards already carry their centres, but it must move whole cards and the joins between them together.

## Using it in another project

**To use the finished trees**, take the GLB files and the leaf tiles, and write a material that multiplies the atlas, the leaf tile (on the second UV set), the vertex colour and the material colour, then calls the two vertex functions above. `foliage/fit/load.ts` and `foliage/fit/leaf.ts` do this for three.js.

**To make new trees**, copy the fitting code. In the OpenHeroes repository it is:

| Path | What it does |
|---|---|
| `packages/client/src/render3d/foliage/fit/` | the harness: views, score, loader, shader patches, close-up renders |
| `packages/client/src/render3d/foliage/fit-simplygon/` | the method: `job.ts` fits a tree, `support-job.ts` repairs it |
| `packages/client/fit.html`, `packages/tools/src/treefit/run.ts` | the page and the command that run a job in a headless browser |
| `packages/tools/src/mesh/` | the concept and raw-mesh steps, and `assets.json` with every prompt, height, colour range and grade |

It needs three.js, Vite and Playwright, plus a seeded random number generator (`makeRng`, from this game's `core` package). The fit itself does not depend on the game, only on a GLB, a height and a leaf colour range.

One tree, start to finish:

```sh
pnpm mesh:concept <id>      # about $0.05: look at the picture before going on
pnpm mesh:trellis <id>      # about $0.075
export TREEFIT_TREE=<id>
F=packages/client/src/render3d/foliage
pnpm tree:fit $F/fit-simplygon/classify.ts             # check leaves against bark
pnpm tree:fit $F/fit-simplygon/job.ts blob-8 --quick   # 30 seconds, unrefined: set the grade
pnpm tree:fit $F/fit-simplygon/job.ts blob-8           # the full fit; --tier=high, mid or low fits one level
pnpm tree:fit $F/fit-simplygon/support-job.ts <id>     # the repair passes
pnpm tree:fit $F/fit/closeup.ts simplygon/<id>/blob-8-supported.mid
```

Then add the id to its biome in `foliage/trees.ts`, which is the game's list of trees. In the code, `blob-8` is a tree as fitted and `blob-8-supported` is the repaired one that ships. The exact constants, every variant's scores and the per-tree tables are in [`52-low-poly-trees/method.md`](52-low-poly-trees/method.md), and the harness is described in [`52-low-poly-trees/harness.md`](52-low-poly-trees/harness.md).

**To make bushes**, [start from a carded model](#or-start-from-a-carded-model). Keep a few big cards inside the mound, or the sky shows through it from above. A sparse thorn bush looks better built directly from one-triangle camera-facing spines and leaves. Both are in `packages/client/src/render3d/foliage/fit-scrub/` in the OpenHeroes repository.

**To rebuild it in another engine**, build in this order:

1. The score, with a test that the reference scores 0 against itself.
2. Visibility, clustering and planes, drawn as plain coloured quads. You should already see the tree.
3. The refinement loop, still on quads. This is the biggest gain.
4. Outlines, tiles and vertex colours.
5. The edge-on shrink, then the repair passes.

## Further reading

- [Billboard Clouds for Extreme Model Simplification](https://graphics.cs.yale.edu/publications/billboard-clouds-extreme-model-simplification) (Décoret, Durand, Sillion and Dorsey, SIGGRAPH 2003): the original idea of replacing a model with a few well-chosen planes.
- [Realistic real-time rendering of landscapes using billboard clouds](https://diglib.eg.org/items/7470cc94-53fe-46d5-acb5-fd9dbd5e3876) (Behrendt, Colditz, Franzke, Kopf and Deussen, Eurographics 2005): billboard clouds for plants.
- [Simplygon's impostor documentation](https://documentation.simplygon.com/overview/concepts/impostor.html): a commercial tool that makes billboard clouds for vegetation.
- [Low Resolution Z Buffer](https://docs.mesa3d.org/drivers/freedreno/hw/lrz.html), in the documentation of Mesa's open-source Adreno driver: which draws can and cannot use it.
