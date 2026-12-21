# Tree fit harness

Turns one high-poly reference tree (a TRELLIS mesh with a baked map, or a carded model as in `../fit-scrub`) into a 500-triangle tree and a 100-triangle LOD1 of masked-alpha cards, or a 2000 / 1000 / 400 triangle set of opaque ones, and scores any attempt the same way. Each approach lives in its own folder, `render3d/foliage/fit-<approach>/`; this folder is shared and approaches do not edit it. [fit-simplygon](method.md) is the winner and the one trees are made with, its opaque `blob-8-supported` variant in particular (the [guide](../52-low-poly-trees.md) covers the whole process); fit-decoret and fit-procedural are kept for reference. `fit-scrub` makes low bushes with the same cards.

## Running a job

`pnpm tree:fit <job.ts> [args...]` opens `fit.html` in headless Chromium on the real GPU, served by a private Vite server (port 5310 or the next free one), loads the reference and runs the job: a module inside the repo whose default export is `async (ctx: FitContext) => result`. The JSON result is printed; a throw fails the run. `TREEFIT_TREE=<asset id>` picks the tree, `steppe-pine-wild` if unset: an `assets.json` entry of kind `tree`, whose raw mesh `packages/tools/runs/mesh/source/<id>.glb` is the reference.

`FitContext` (`page.ts`):

- `reference.name`, `reference.spec`: the asset id and its `tree` entry: `height` in metres, `leaf` (the hue range and least saturation of its leaf colours) and `grade`.
- `reference.object`: one mesh named "reference", base centred on the origin at y = 0, height in metres; an unlit `MeshBasicMaterial` with the baked map.
- `reference.map`: that map's RGBA pixels in glTF UV orientation; `reference.fromSource` maps the source GLB's space to the fitted one.
- `save("run/<path>", data)` writes under `packages/tools/runs/treefit/` (scratch, gitignored), served to jobs at `/treefit-run/`; `save("public/<path>", data)` writes under `packages/client/public/assets/foliage/fit/`, served at `/assets/foliage/fit/` straight from disk, so a job can load what it just saved.
- `glb(obj)`: a binary glTF of a tree.

`closeup.ts <approach>/<asset id>/<variant>.<tier>...` renders fitted trees lit as the game draws them (whole, crown close-up, from above), one row each, to `run/closeup/`: the look the unlit score cannot judge.

`selftest.ts` checks the harness: the reference scores 0 against itself, a cone about 0.84, and a textured tree scores the same exported and reloaded. It writes `public/smoke/`, which may be deleted afterwards.

## Scoring (`score.ts`, `views.ts`)

`new Scorer(ctx.renderer, ctx.reference.object, { views, px })`, then `score(tree)` gives `{ total, coverage, colour, alphaFill, opaqueFill, tris }`; lower is better. Every view frames the reference's bounding sphere with the town camera's 35-degree FOV, so the tree is about `px` pixels tall on screen. Renders are unlit albedo: `vertex colour * map * leaf tile`, alpha-tested by the leaf cut below, 4x MSAA. The material's own colour is left out: it is the grade laid over a finished fit, and the fit is judged against the reference's ungraded colours.

- `coverage`: silhouette error, the mean over views and over 1x, 2x and 4x downsampling of the summed alpha difference over the union of the two alphas. Gaps and blobs both count; the coarse scales forgive leaf-scale noise.
- `colour`: premultiplied sRGB L1 difference over the reference's alpha.
- `alphaFill`, `opaqueFill`: alpha-tested and opaque fragments drawn, with no depth test, over the reference's silhouette pixels. Alpha-tested overdraw is the VR and low-end cost.
- `total = coverage + colour + FILL_WEIGHT (0.02) * alphaFill`.

`TRAIN(n)` and `HOLDOUT(n)` are two fixed, disjoint sets of views from all around, mostly 25-50 degrees above the horizon like the town camera, some lower, a few near top-down. Fit against `TRAIN` only, at any `px` (about 120 is fast); never tune against `HOLDOUT`. `sheet(tree)` renders a PNG with the reference, the tree and its fill heat map, one column per view.

`total(tree)` is the same number as `score(tree).total` without the fill counts, for a fitting loop: on the wild pine at 120 px, about 5 ms for an opaque tree. Both keep the last candidate's pixels and rework only the rows that changed, so moving one card at a time is the fast case.

## The rules every tree meets

- **Triangles:** at most 500 for the high tree and 100 for the low tree, trunk included. Opaque leaves are a separate class with three tiers: 2000, 1000 and 400.
- **Meshes:** at most two, named "bark" (opaque) and "leaves" (alpha-tested, or opaque when exported with glTF alphaMode OPAQUE, i.e. `alphaTest` 0: then the leaf cut, `cardTexture` and the edge rule below do not apply, and its fill counts as `opaqueFill`), one material each, one map each, geometry baked in tree space with no transforms. Vertex colours are allowed. The loader keeps the exported normals, so export the ones the tree should be lit with (scoring is unlit and ignores them; judge lighting in the viewer).
- **Textures:** power-of-two sizes, and at most 512 x 512 = 262,144 distinct texels across every tier together. The lower tiers should reuse the high tree's maps; `evaluate.ts` counts a map shared by content only once. Tile and repeat rather than bake big.
- **No straight edges:** foliage never ends along a card's edge. Every open edge of the leaves mesh must lie where the map's alpha is below 0.5, so cards end in curves the alpha draws; `edges.ts` `openEdges` samples each edge every half texel and `evaluate.ts` reports violations as `STRAIGHT EDGES`. Square-cut bakes break it; mask inside an outline clear of the card's edge.
- **Leaf cut:** by the map's alpha only, at 0.5 when a card faces the camera, rising to above 1 as it turns edge-on (`leaf.ts` `FADE`: whole above |cos| 0.3, gone below 0.1). A soft alpha (high in the middle, 0.5 at the edge) therefore erodes from its thin parts inward instead of popping. The shadow pass cuts at a flat 0.5. The loader rebuilds every leaf map with `cardTexture` (`mips.ts`): coverage-preserving mipmaps, so cards do not thin out with distance. Train with `cardTexture` maps on your in-memory trees so the training score matches the evaluation. Fill fully clear texels with `bleed` first.
- **Leaf look (material extras):** the leaves material's `userData` exports as glTF extras. `fade: true` turns on the edge-on fade. `shrink: true` does the same job for opaque leaves in the vertex shader: each card shrinks to its centre as it turns edge-on (`leaf.ts` `SHRINK`: full size above 12 degrees, gone below 5), so nothing is discarded and the material keeps its early depth test. It needs two vertex attributes, `_centre` and `_facing` (the card's centre and flat normal, the same on every vertex of a card). `tile: "<file>"` names a colour tile in `public/assets/foliage/fit/tiles/` (power of two, repeating, shared by every tree that names it; counted once in the texel budget) multiplied over the map colour through the mesh's `uv1` (`TEXCOORD_1`), which then must exist. The map then carries the mask and grey shading, the tile the leaf detail. `leaf.ts` holds the shader patches the loader and scorer both use.
- **Branches (bark extras):** `branches: true` on the bark material turns ribbons in the bark mesh about their own length to face the camera (`leaf.ts` `BRANCH_GLSL`). Every bark vertex then needs `_spine`, the point on the branch's line it belongs to, and `_axis`, the line's direction there times the signed half width; `_axis` is zero on the trunk, which stays as it is.
- **Export maps as `THREE.CanvasTexture`** (from an `OffscreenCanvas`); that path is the one the self-test proves round-trips through `glb()` and `load.ts`. The exported material's `color` (linear, glTF baseColorFactor) multiplies the drawn colour and is where a grade goes. Its other settings are ignored: the loader draws every tree as the game will, wrap-lit Lambert, leaves double-sided with `alphaTest` 0.5 (0 for opaque leaves).
- **Automatable:** one command takes a reference GLB to both trees, with no hand edits. Use seeded randomness only (`makeRng` from `@oh/core`).

## Output and evaluation

Write `public/<approach>/manifest.json`, `{ "variants": [{ "asset", "name", "label", "high": "<file>.glb", "low": "<file>.glb" }] }`, plus `"mid"` for a tree with three tiers (the viewer then shows mid as LOD1 and low as LOD2), with file paths from the manifest's folder and one entry per tree and variant; a job replaces its own tree's entries and keeps the rest. Then `pnpm tree:fit packages/client/src/render3d/foliage/fit/evaluate.ts <approach>...` scores every variant of the tree `TREEFIT_TREE` names, as `load.ts` loads it, on `HOLDOUT`, the high tree at 240 px tall, mid at 140 px and low at 80 px, and writes `run/report/<approach>/<asset id>.json` with a sheet per variant and tier beside it. Those holdout numbers are the ones approaches are compared by.

## In the model viewer

`render3d/foliage/fit-<approach>/index.ts` containing `export const candidates = await fitCandidates("<approach>");` (from `../fit/load`) puts every variant on its tree's page of `models.html`, under Trees; `models.html?only=fit-<approach>#<asset id>` loads just that approach.
