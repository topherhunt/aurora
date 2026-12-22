# Marionettes: far creatures that still move

**Status: on trial, unpriced on a headset.** No live layer draws them. They exist only in the crowd the `marionette trace` button puts up. The technique is pocket-game's (`design/techniques/marionette-impostors.md` there); this file is how Aurora's port works and how to measure it.

A far creature today is one still card. A marionette is up to 32 loose quads, one or two a body part, each hung on the bones it belongs to and wearing a small picture of that part, so the creature walks at any distance. Every species shares one InstancedMesh, so a hundred bodies of sixteen kinds are one draw.

## How it draws

`src/v2/render/marionettes.js`. Three textures hold everything, and the vertex shader reads them:

- **The table** (float, 8 texels a quad): which two bones the quad hangs on, its way of facing her, its picture's rectangles, its depth bias, and its species' size and height.
- **The poses** (float): one clip a species, at 24 fps, each bone a quaternion and a translation.
- **The pictures** (array texture): 32 px tiles, 64 to a 256 px layer, since WebGL2 promises only 256 layers. Each has a 2 px clear gutter, and the shader reads no mip past 3, so neighbours do not bleed.

A quad faces her in one of four ways. A limb or torso runs down its bone and turns about it, with four side pictures. A torso also has an end-on quad for when she looks along it. A wing stays at its bones' angle, with a picture for each face. A head turns about its own upright, with eight pictures and a top and underside.

Parts are cut from the shipped GLB at load, by the groupings the shipper writes into its extras (spine, head, tail, legs, arms). Wings are found by name, and the birch spider, which has no extras, by its joints' names. A shipped rig's root bone already turns the body to face +X, so its rest vertices are squared by `extras.frame` and its poses need nothing more.

The whole body is lit as one soft blob, so parts that overlap match and show no seam. Each quad's depth is pushed toward her by the part's radius, so a turning part hides what is behind its front.

## The battery

`marionette trace` in the debug panel (`src/v2/render/marionette-trial.js`, `MARIONETTE_SUITE` in `src/v2/perf-suite.js`), run outdoors, facing the way to be measured. Loading comes first and shows on the row, then about a minute of measuring. `node scripts/trace-report.mjs` reads the result.

- **The crowd** is 100 bodies of 16 species, each walking a loop at its own gait, every loop wholly 25 to 200 m away and centred within 29 degrees of the way she faced. Dragons fly at 18 m.
- **`marionettes`** swaps the same bodies, in the same places, from far cards to marionettes. A plus is what marionettes cost over cards.
- **`crowd`** takes the crowd away, which prices it on cards.

Both drawings are shown together for 1.5 s before the measuring, so no shader compiles inside it. The cards are a pool of their own, lit like the shipped one, one draw either way. Matrices are written every frame in both states, which live layers avoid for cards, so the difference between the two is the drawing and not the walking.

The crowd is local to the player who pressed the button, because it is a measurement and is gone when the battery ends.

## Before a live layer uses them

- They add one draw beside the shared card pool, which AGENTS.md says to ask about first.
- Only a clip's phase may differ between players: where a body is and which clip it plays come from the synced state, as now.
- The pool holds one clip a species. A creature that also stands idle needs a second, which is more pose texture and no more pictures.
- The 930 pictures are photographed at load, 1 s of work on an M4 desktop. Shipping them would mean baking them ahead.
