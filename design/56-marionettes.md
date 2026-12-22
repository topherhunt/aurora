# Marionettes: far creatures that still move

**Status: the far rung of every creature that walks or flies, live.** Priced on a Quest 2 as a trial: 100 bodies cost 0.2 to 0.5 ms over far cards (`_notes/perf-ledger.md`, "Marionettes"). Each is on view in `/models` ("Far Marionette"). The dragon's look is still to be judged in the headset, so its GLB keeps a 500-triangle second tier that the game does not draw. Where the mesh ends and the marionette starts is `critters.js` `nearReach` (§5). The technique is pocket-game's (`design/techniques/marionette-impostors.md` there); this file is how Aurora's port works.

A far card is one still picture. A marionette is up to 32 loose quads, one or two a body part, each hung on the bones it belongs to and wearing a small picture of that part, so the creature moves at any distance. Every species shares one InstancedMesh, so a crowd of any mix is one draw.

## How it draws

`src/v2/render/marionettes.js`. Three textures hold everything, and the vertex shader reads them:

- **The table** (float, 8 texels a quad): which bones the quad hangs on, its way of facing her, its pictures' rectangles, its depth bias, and its species' size and height.
- **The poses** (half float): each clip at 24 fps, or 12 for one over 1.5 s, each bone a quaternion and a translation. The shader blends between frames. A looping clip wraps; one that plays once holds its last frame.
- **The pictures** (array texture): 32 px tiles, 64 to a 256 px layer, since WebGL2 promises only 256 layers. Each has a 2 px clear gutter, and the shader reads no mip past 3, so neighbours do not bleed.

A quad faces her in one of five ways. A limb or torso runs down its bone and turns about it, with four side pictures. A torso also has an end-on quad for when she looks along it. A flat part stays at its bones' angle, with a picture for each face. A head turns about its own upright, with eight pictures and a top and underside. A fingered wing (the dragon's, the drake's) is panels of membrane, each corner riding its own bone and neighbours sharing an edge, so it folds without coming apart.

The whole body is lit as one soft blob, so parts that overlap match and show no seam. Each quad's depth is pushed toward her by the part's radius, so a turning part hides what is behind its front.

A frame is `begin()`, a `put` a body, `end()`. `put` takes a signed fade that complements the mesh's dissolve, as a card's does.

## Baking a species

`node tools/marionettes/bake.mjs [id ...]` cuts the shipped GLBs in headless Chrome and writes `public/creatures/marionettes/<id>.bin` (4.9 MB for all 17). Each carries every clip its GLB has and every one its layers make at load (`arm-clips.js`, `strider-clips.js`, named per species in `species.mjs`): a far body lacking a clip its mesh has throws the first time it is drawn (`far-bodies.js`). `tools/marionettes/species.mjs` lists the species and the coats each is photographed in: a person's trades and the skins of `public/creatures/skins/`, the strider also without its saddle (`frost-strider-bare`). **Re-bake after a creature's mesh, skin or clips change**: `scripts/check-marionettes.mjs` cuts each species afresh and fails on a file that no longer matches.

The cutting is `src/v2/render/marionette-cut.js`, which the game never loads. Parts come from the groupings the shipper writes into the GLB's extras (spine, head, tail, legs, arms). Wings are found by name, and the birch spider, which has no extras, by its joints' names. A shipped rig's root bone already turns the body to face +X, so its rest vertices are squared by `extras.frame` and its poses need nothing more. A part's picture runs a little past its joint, so no hole opens when it bends, but it leaves out skin that belongs to a part further down the limb; otherwise a torso would wear a foot that never moves.

A new species is a row in `ROSTER` (`marionette-trial.js`), a bake, and a look at every side of it in `/models`. It adds no draw.

## Live: every puppet

The room has one pool (`marionettes` in `main.js`). A layer steps its ladder and calls `puppet.show(tier)`; a puppet shown on `FAR` is drawn by `src/v2/render/far-bodies.js`, which writes every far body afresh each time `baked-puppet.js` flushes, in its own coat, tint and hue, with whatever part of the dissolve it is in. A layer has no far code of its own.

What stays a mesh: another player (their hands and head are live, and a marionette plays only baked clips), and a stone lithian until it is fully awake. The small pooled creatures (spiders, frogs, crabs, butterflies, grasshoppers, fish) keep their own cards.

A far body has no foot IK, no glow (a red nose, a drake's gems) and nothing in its hands. Its clips cut from one to the next.

## The wildlife

`Wildlife` puts its own far animals in that pool, because it steps them less often than it draws them. `main.js` opens the pool before the layer steps and closes it after the dragons, whose kills are wildlife too. Where a body is and what it is doing come from the same synced score. It plays the clip of the animal's step, as far in as the step is old. An animal is stepped one frame in `CARD_EVERY`; between steps it is walked on along its last velocity, on the CPU, because the pool is refilled every frame anyway.

The ward runes still need a flat silhouette of the stag, fox and hare, so the layer photographs one of each (`photographRunes`).

## The battery

`marionette trace` in the debug panel (`src/v2/render/marionette-trial.js`, `MARIONETTE_SUITE` in `src/v2/perf-suite.js`), run outdoors on open, level ground, facing the way to be measured: the crowd stands on the terrain, so a rise in front of her hides it and its pixels go unpriced. Loading comes first and shows on the row, then about a minute of measuring. `node scripts/trace-report.mjs` reads the result.

- **The crowd** is 100 bodies of 16 species, each walking a loop at its own gait, every loop wholly 25 to 200 m away and centred within 29 degrees of the way she faced. Dragons fly at 18 m.
- **`marionettes`** swaps the same bodies, in the same places, from far cards to marionettes. A plus is what marionettes cost over cards.
- **`crowd`** takes the crowd away, which prices it on cards.

Both drawings are shown together for 1.5 s before the measuring, so no shader compiles inside it. The cards are a pool of their own, lit like the shipped one, one draw either way. Matrices are written every frame in both states, which live layers avoid for cards, so the difference between the two is the drawing and not the walking.

The crowd is local to the player who pressed the button, because it is a measurement and is gone when the battery ends.
