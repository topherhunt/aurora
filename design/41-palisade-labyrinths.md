# 41. Clearings and palisade labyrinths

The forest's cover is `BiomeField.coverAt` (src/v2/layers/biome.js): value noise, a layer of small glades over it, and the palisade labyrinths, which hold the cover up over their own ground. Every reader (trees, terrain tint, the rocks' hollow bed and keep-outs, the terrain worker, the palisades) builds its own BiomeField off the seed and the height field, and reads the labyrinths' footprints off the same layers, so they all agree.

## Clearings

The noise's coarsest cell is 90 m. Over it, at most one glade per 110 m square at odds 0.6, 20-60 m across where the trees have thinned to a tenth, its edge wobbled and seated wholly inside its square so `coverAt` asks one hash for it.

Surveyed on the shipped world's central 4 km at cover under 0.15: 1078 clearings, mean 40 m and median 35 m across, 732 of them 20-60 m. Meadow is 12% of the ground; the labyrinths' wood takes under a point of it.

## The labyrinth

`Labyrinths` (src/v2/layers/labyrinths.js) is three-free and memoized per region. Each 620 m region holds one at odds 0.9: an outer radius rolled from 16.2 to 25.5 m, rings of cells 2.325 m deep round a 2.25 m open middle (5.4 m in a tower labyrinth, below). A corridor clears about 2 m between post faces, leaving the 0.3 m walker a band well over a metre wide for her centre. Ring 0 has at least 6 sectors; a ring doubles its sectors where its cells would be wider than 2.54 m along their inner wall, so cells stay roughly square as the rings grow.

Carved as a depth-first backtracker over the cells (long winding corridors), then one door from ring 0 into the middle, then the one entrance: the outer cell farthest from that door along the carve, so the middle is the far end of the walk. 4% of interior walls are knocked out afterwards for loops.

**Never square.** The polar grid goes through `warp`: each radius is twisted through up to 0.11 rad on a sine of its radius, and each bearing's ray is scaled by a three- and five-lobed swell (7% and 3.5% of the radius). Both are bijective, and invertible in closed form (the swell reads the warped bearing, the twist the unwarped radius), which `nodeAt` uses to find the graph node under a point.

`woodAt` lifts the cover to full forest over the reach and 10 m past it, easing back over 25 m, so a labyrinth always stands in the trees.

### Siting

`siteOf` tries 48 centres in the region and keeps the first whose disc, sampled on 5 m rings, passes `_fits`:

- inside the world with the wood margin;
- `scatterAt` slope under 24 degrees at the rock beds' 4 m cell;
- at least the beds' shore rise (1.6 m) over any lake or river level;
- 6 m clear of any road's edge, cave trails included.

**Sited once, by the world plan.** `planWorld` (layers/world-plan.js) sites them after the cave trails and before their own, which would move them, and `applyWorldPlan` sets the footprints on `layers.labyrinthSites`. They ride the worker's document (doc.js `labyrinths`) and never a saved one. Where that is null (a check's bare layers) `siteOf` sites live off the ground as first asked; a sculpt never moves one. The shipped world holds 137.

### The trail

Each gate gets a trail to the roads, as a cave mouth does (trails.js, design/39-caves.md §2): records `lane<k>`, pinned from the point between the torches straight out 10 m, then down the roads' cost field. That field refuses every grid cell within half a cell of any labyrinth's reach, so no trail crosses one. 114 of the 137 have one; the rest sit in the mirrored strip past the real map, open onto a lake, or stand where no road can reach. The plan's `labyrinthPlan` is `{ sites, records, trails, failed }`.

## The walls

`mazeOf` turns the standing walls into polylines sampled every 0.4 m before the warp:

- the outer wall is one open arc from one gate post round to the other, leaving 2.1 m between post centres (`LABYRINTH.gate`);
- each ring boundary's standing intervals merge into runs, a fully standing one into a closed line;
- radial walls chain outward across boundaries no ring wall touches, and are trimmed 0.28 m (JOIN) where one does, so the end post stands against the ring's posts, not in them.

The lines' segments are filed in a 2 m hash, and `wallAt(x, z, pad)` asks whether a point is within POST_R + pad of any of them.

**Lines are the wall, posts are the look.** `render/palisades.js` is the walker's stone along the lines whether or not posts stand there.

**Each post a different tree.** `postsOf` rolls each post's girth (radius scale) off POST_GIRTH 0.7-1.45, and each gap between neighbours is either open daylight (odds 0.4, 0.8-4 cm) or snug (1.5 mm). The line's girths are then scaled together so its posts end on its ends; a metre-long line scales by up to a quarter. check-labyrinths holds every point of wall under a post or a crack of at most 4 cm.

**Sheer to the walker.** `Palisades.columnAt(..., sheer)` reports a post's span running to Infinity, and WalkSurface asks it that way in heightAt (with a foot height) and crossed, so no stride climbs a wall and fits() refuses one at any height. `ceilingAt` asks without it, so flight passes over the 4 m tops; so does the teleport arc. A torch pole is 0.12 m of stone the same way.

**The points hurt.** Landing with her feet on a wall's top (Palisades `onWallTop`) costs 30 HP and shoves her 0.55 m off across the wall, to a side rolled at random (main.js `WALL_TOP`).

## The posts (props/palisade.js, render/palisades.js)

A pine trunk 0.3 m across and 4 m out of the ground, 0.4 m buried, shaved to a 0.42 m point. LOD0 is 9 sides by 5 segments, its vertices jittered up to 7% inward and its rings bowed up to 6 mm. LOD1 is 7 sides by 1 segment. The shaft wears BARK_PINE; the point's smooth-shaded facets wear TIMBER_BEAM's lightest band (`tipBand`, clear of the dark seam between its two logs), grain running up the facet, so the point reads as fresh-cut wood to the apex.

Four variants. `postPose` (render/palisades.js, also the bench's) takes its girth and height share off the record and rolls the rest of its look (`POST_VARY`): a lean up to 0.1 rad across the wall and 0.02 along it (so the shafts only kiss), pivoting 1.55 m up the shaft, the middle of the walker's head volume, so the lean never moves the post out of its collision band, a shift up to 4 cm, a shade of 0.84-1.14 and a warm/cool tint of up to 12%, the last two through the instance colour so they carry onto the card. **Every wall post is exactly 4 m** (record height 1), whatever its girth, the outer wall's included: the collision's top is a fixed 4 m over the ground, so any other drawn height would leave an invisible floor over a shorter post or a floor inside a taller one. A lookout's or scaffold's posts stand plumb, at their own height share.

**Tone.** The mesh is drawn 20% darker and the card 20% lighter than the plain prop and card (`POST_TONE`), in display terms: the vertex colours carry 0.8^2.2 (they are linear), and `tonePostCard` lifts the baked card's sRGB bytes by 1.2 / 0.8 since the bake already carries the mesh's darkening.

LOD2 is a card in LitterCards' shared pool, photographed off a LOD0 post once the atlas is in. Bands from the eye (`PALISADE_BANDS`): LOD0 inside 10 m, LOD1 inside 28 m, the post card beyond. A labyrinth whose centre is inside 80 m has its posts placed into a 9000-id PropArena (three of the largest, about 2750 posts each, at once) and released past it; tiers rebucket per metre the eye moves. LitterCards grows by PALISADE_CARDS (9000) for the claim.

**The far card.** From 80 m to 1500 m a whole labyrinth is one picture (`FAR_CARD`). At the card bake, `typicalSite()` (the middle radius, at the origin) is built on flat ground from LOD1 posts and its fixtures and photographed once by `bakeImpostorView` into a 256 px texture, orthographic from 35° up, the gate 0.7 rad round from the camera. Each card stands on the near rim of its labyrinth's reach (scaled by its reach over the typical one), faces the eye and leans back to the eye's elevation, and is as tall as the labyrinth would look from there, capped at the picture's own height; so from a low eye it is the picture squashed flat. Every card shows the gate in the same place, not at its real bearing; the flames are not in it. The swap to posts pops at the 80 m centre distance.

`/gen-palisade` shows LOD0, LOD1 and the card side by side, with a curved run of wall, its gate and torches.

## The gate torches

Two torch poles 0.55 m outside the outer wall, one at each gate post: a bark stake and a pitch-dark head, a TriFlames flame on top. Their light goes into main.js `updateFire`'s torch list at half a hand torch's reach (`GATE_LIGHT`, 7.5 m), so it competes with lit sticks for the dynamic torch slots. At most 6 torches (three labyrinths) are in reach; more throws. Past the posts their light is baked into the terrain like a town hearth's (hearth-light.js `LABYRINTH_GLOW`, the same 7.5 m): the chunk's `hearth` attribute carries minus the nearest gate torch's or beacon's k² where it outshines any town, the shader scales it by `uLabyrinthGlow` (the flicker's mean, at any hour, as the live torches burn), and drops it inside `uLabyrinthLive`, the placed labyrinths whose live torches light the ground instead.

## The lookouts

One per 40 cells and at least 2, each in a dead end, spread by farthest point from each other and the mouth (`TOWER`, mazeOf `towers`): four posts 8 m tall and 0.85 girth at the corners of a 0.84 m square, a plank deck 1.5 m square with its top at 7.1 m, and a ladder on the face toward the cell's way out. The deck's corner posts stand closer than her body is wide, so the ladder is the only way off on foot; stepping off its edge is a fall.

**Climbing** (src/v2/climb.js). On the desktop she walks into the ladder from its foot, facing in, and the walk keys climb at 0.9 m/s; from the deck, facing out, they climb down. In the headset a hand within 0.15 m of a rung takes it with the trigger, whatever it holds, and the rig moves against the hand so it stays on its rung; the last hand to take one leads. A hand reaching through a wall, or from behind the ladder's face, takes nothing (main.js `takeRung`, `barred`); a taken rung sets her on the ladder's foot line, and a hand at a rung never fires what it holds. Either way `Player.hold(y)` keeps her height until her next walk or teleport, and the top steps her onto the deck.

## The scaffold tower

Half the labyrinths (`LABYRINTH.tower` 0.5, a hash of the site) hold a scaffold in their middle, ported from pocket-game's (src/v2/layers/scaffold.js, render/scaffold-parts.js; the lookouts above are aurora's own and stay). The middle is `SCAFFOLD.centre` 6.6 m so the 6 m square stands clear of ring 0. Twenty-five posts (13 m, girth 1.7, plumb) stand 1.5 m apart round a 4x4 lattice of bays, stacked in five net floors 2 m apart under a plank 2 m over the last; a floor's bay may be a pit (a one-way drop) and the edge between two bays is open or a net wall, the outer edge of a floored bay always a wall. A ladder joins a bay's floor to the next level's through a hatch (0.75 m in from its side, 0.7 m across, so it covers the middle of the bay above). Off a net floor it hangs on a side walled on both floors, its rails out of a doorway and its hatch off the way through, and no ladder's hatch lies under a pit, which would drop her two floors. The lattice is rerolled until its graph (`graphOf`) reaches the plank from the ground; check-labyrinths walks, drops, climbs and teleports every edge of it on the shipped world. Floors 2 and 3, and 4 and 5, are cut in regions (`PAIRS`, `REGIONS`): an upper floor's region is left only by its pit, down into the lower floor's next region, so every way to the plank takes at least `DROPS` 3 one-way drops. Bays are walkable at the ground between the posts, whose 1.5 m spacing leaves a gap at each edge's middle.

The collision (`Palisades._spans`) is the posts' shafts, the net floors and walls, the plank's boards (`PLANK_THICK` 0.06 m, not the joists under them, and the altar on it reaches down only to them: her 1.9 m capsule must fit under the plank on the top floor, else the teleport refuses it and the walker lets her into a post, where a floor's span gives way), and the hatch decks, all through `scaffoldSpans`, which reads the same geometry the renderer instances. The nets are one opaque mesh, a strip of two triangles a rope (`netGeometry`, at most 2,102 triangles a tower), in the prop material's `ropeStrips` program: each strip turns about its rope to face her head, wears `LAYER.ROPE` (a three-strand lay drawn in code, a slice of the prop texture array), is lit along its upper edge and shaded along its lower by its vertex colours, and is never narrower than a Quest 2 pixel, so a far rope does not shimmer; to the walker and the teleport's aim they are solid sheets, never their gaps. Climbing is src/v2/climb.js's, `ladderAt` and `rungAt` knowing the scaffold's ladders.

A coiled rope lies on the plank at an edge bay with no hatch (`sc.rope`, rolled last so no other roll moves). An empty hand's trigger (desktop: a click) along a ray within 0.3 m of the coil, or a full hand's within 0.2 m of it, drops it to hang from the plank's edge to the ground (`Palisades.ropeOn`/`dropRope`, unsaved); pressed at the hanging rope's top, she is put on it (`Climb.startRope`) and slides down at `SCAFFOLD.ropeSpeed` 2 m/s with her walk spent, stepping off at the ground with no fall.

## The clock

main.js (`mazeTick`) starts a site's clock as she steps inside its outer wall's line, drains it in game time as the vitals HUD's inner orange ring, stops it once she stands within 1.5 m of the altar at its level, never starts it in a site whose drums she has stilled (she has reached the middle or the deck), and drops it when she leaves; run out, she is faded back to `entranceOf` (`mazeKick`), and the clock starts afresh on her next step in. It is not saved. `labyrinthAt(x, z)` is the site she stands in (inside its outer wall's line) or null; `entranceOf(site)` is `{ x, y, z, heading }` 1 m outside the gate's torch line on the ground, facing in (the creatures' heading, forward (cos, -sin)); `timeLimit(site)` is `routeOf`'s solved route to the prize priced at 75% of her walk (`CLOCK.walk`, 1.0875 m/s) plus each ladder climbed up at `CLIMB.speed` (a drop is free, a ladder down is never taken). The route is the BFS path from the entrance through the cells' middles and the doors, then (a tower labyrinth) the cheapest path through the scaffold's graph, entering the lattice at an edge's middle between posts. Limits run 36-349 s on the shipped world.

## Dead-end carrots

1-3 carrots in every dead end (`CARROTS`, `carrotsOf`), in a row across the cell 0.4 m back from its way out; under a tower, in a row at its posts' middle. Carrots (render/carrots.js) grows them with its tiles and skips the slope test for them.

## The middle

A stone plinth 0.64 m square and 1 m tall carrying a coin and a gem (main.js `layLoot`, tied to the loot ledger by `place('l', key)`), and behind it from the door a torch post 4 m tall (`ALTAR`, `BEACON`), tall enough to read from the lookouts' decks. In a tower labyrinth the plinth stands on the scaffold's plank (`altarY`) and the beacon behind the scaffold.

## The drums

Within 20 m of a labyrinth's outline she hears `npc-yeti-drums.mp3` looped from its middle (ambience.js `RULES.drums`): its first two bars (`span`, 1.62696 s from its first sound at 772 samples, found by autocorrelating its envelope; the clip runs on into a third bar it cuts short), looped natively by one source (LoopVoice `exact`), so every pass is the same length to the sample. `nearness` walks 0 at that reach to 1 at the middle's edge; the level runs 0.015 to 0.3 and the low-pass 220 to 9000 Hz, both geometrically, so far off they are a distant thump, and the rate (pitch with it) 0.8 to 1 linearly. Off indoors. Once she stands in the middle they stop for good: main.js `drumsStilled` holds its `rx,rz` and the save carries it.

## The green giants (src/v2/render/giants.js)

Three per labyrinth (`SIZES`): the yeti, its fur tinted [0.42, 0.8, 0.32], one 5 m tall (a metre over the posts) that hunts her and two of 2.5 m that are shy of her and fond of carrots (`shy`). Laid for labyrinths within 160 m, at most 4. They walk only the maze's graph (mazeOf `ways`: a node per cell and one for the middle, an edge per opening), so they never leave the maze.

**The round.** `roundOf` is an Euler walk of the graph's spanning tree from the middle, children shuffled per giant, at 1.2 m/s (the tall one's walk clip at twice that pace, `STRIDE`; the small ones' at its cadence), standing 2-5 s in each dead end and 8 s in the middle at the turn. A shy one also stoops for a carrot once it has walked 6 m empty-handed and munches it for 8 s once it has carried it 10 m, either sooner at a dead end; these carrots are its own, none of the ground's. `roundAt` is closed-form in the room's clock, so every client has each giant at the same pose with the same thing in its fist, synced as the snowmen are (render/snowmen.js): anchors keyed `gg:rx,rz` for the tall one and `gg:rx,rz,1` and `,2` for the others, carrying when what it is doing ends, what its fist holds, when it last screamed, and the cell it flees to (cowering, whether it then chases).

**Seeing her.** Each notices her within 10 m in the quarter circle it faces, or from any side while she carries a lit lantern, unless she is more than 4 m over its feet (a tower's deck is safe); a small one only with no wall between its eyes and her head, where the tall one sees over the posts. Her client becomes its authority, owing an anchor a second. Past 20 m, or a stale anchor, it forgets her, owes a rejoin anchor and walks back to where its round has got to. The chapter turn snaps a returning giant onto its round.

**The tall one** chases her at 2 m/s, faster than her 1.45 walk, by BFS along the graph to her node, or to the entrance cell when she is outside; food in her hand is nothing to it, and it never picks, holds or munches. Within 2.2 m it swings (the threaten clip at 1.2 rate), and the blow lands halfway through for 25 HP if she is still within 2.7 m, from where it stands, so a shield held toward it turns 90% of it (`singe.js` `SHIELD`).

**The small ones** never strike. At the sight of her with a carrot or mushroom in her hand one walks up, stops `standOf` 2 m off, and takes food held within `reachOf` 1.65 m of it (main.js `feedGiant`), squeals and munches it; the food put away, it waits 2 s and takes fright. At the sight of her without any it screams, drops what it holds, starts back for 1.5 s and stomps off for 12 s to the farthest cell it can reach without passing her. Each screams at the sight of her at most once in 90 s, taking fright silently in between, and lets her be for 120 s after she feeds it. What a fist holds is drawn by the Hands' carriers (`Hands.carry`, on the palm of `FIST`); dropped, it is loose on the ground.

**A flare** shot within 10 m of any of them (main.js `fireFlare` calls `scare`) makes this client its authority and has it cower 15 s where it stands, screaming `npc-leafkin-scream.mp3` at 0.4 rate (`RULES.giantScream`, sent into the valley echo; a small one's voice is 1.4 times higher). The tall one, flared while after her, then takes up its chase if she is still within 20 m; else they walk back to their rounds.

**Her spider**, or a lit lantern, in her hand within 5 m of one that notices her or is live on her puts it to flight whatever food she holds: the tall one bellows (the scream at 0.3 rate) and runs at once for 12 s, a small one takes fright as above. Town tales hint at it (talk/).

**Her sword.** Her swung blade in a giant (singe.js `touches`, one cut a second) has it cry out in pain (a man's scream at 0.6 rate) and flee at once for 12 s, owing a `wound` anchor, a `flee` whose peers cry out too. One already fleeing is not cut again.

They share the snowmen's visibility toggle and trace row, and tread through ambience's herd as `human`/`tread`/`giantThud`: the snowmen's thud louder, deeper and sent into the valley echo.

## Dragons in a labyrinth

A dragon on foot keeps to the paths (render/dragons.js `_wayTo`). On the charge after her in a labyrinth, or on one's ground, it steers by `Labyrinths.aimOf`: the way laid out as points (a porch on the gate's line just past `reach`, the gate, then each opening and the next node's middle, the walker's own node's first), aimed at the farthest of the next five whose straight line keeps 0.25 m off every wall, or outside with none in sight, straight out past `reach` and round the outer wall. `_tread` refuses any step onto a wall's line, so its turning circle never carries it through a jamb. A chase whose landing would come down inside a labyrinth lands at its gate instead, and no visit's spot is taken where its walk ring would reach a labyrinth. `pathOf` is the BFS the giant's chase shares.

## Keep-outs

- **Trees**: `Trees._stands` refuses a trunk where `keepOutAt` (the inside, 1.5 m past the outline, and 3 m round the entrance's mouth) holds at the trunk's radius.
- **Dead wood**: the same, with a 4 m pad.
- **Rocks**: every blocking bed keeps off a labyrinth's whole reach (`reaches`). A hollow's keep-out inside one would stop its corridors, so `_deepSite` counts a labyrinth's wood as open.
- **Creatures**: Wildlife and WildStriders spawn nowhere `keepOutAt(x, z, 2)` holds (main.js `wildAvoid`). Spiders, frogs, crabs and insects are not kept out: the tree and rock spiders have no host inside, but a lone ground spider can seed in a corridor.

## The checks

- **check-labyrinths** `[every]`, ~16 s. Every labyrinth: every cell reached from the one entrance, one door, two torches; wall covered by posts or cracks of at most 4 cm; girths in range; its towers and scaffolds; its dead ends' carrots on their nodes, clear of walls and posts; its drums' reach and rise; the giant's graph one piece, `nodeAt` finding every node, every leg 0.25 m clear of the walls; `aimOf` walked from outside opposite the gate to the middle and back out a quarter turn round, never on a wall's line. Walked: WalkSurface flooded on a 0.25 m grid with Palisades' own columnAt, every cell and the middle reached from outside, and with the gate plugged, none. Towers climbed, held and fallen from; wall tops found.
- **check-labyrinth-walls** `[every]`, ~75 s at 1. No invisible walls: over the drawn posts, poles, plinths, decks, nets and walls (the data Palisades instances), a plan grid, rings round every solid and walks toward them assert that wherever she is blocked a drawn solid stands there, that every floor she stands on is a drawn top, that she cannot stand inside a drawn solid, and that no column holds more spans than the walker reads (a truncated column blocks every height).
- **check-labyrinth-clock**: the clock constants; limits positive, finite and priced as above; longer for bigger mazes and for towers; `entranceOf` on the ground facing in, outside the footprint with a step in inside; the route's ground leg walked through the walker.
- **check-giants**: on flat ground with a stand-in skinned yeti: the rounds' coverage and pace, carrots on the small ones' and none on the tall one's, the closed-form pose and fist across two frame rates, who is seen and through what. The tall one, food held out to it: chase, swing and blows, forgetting and the walk back, a flare's cower and the chase after, a spider's and a sword's flight. A small one: the scream and its 90 s, the drop, the flight out of her sight, coming to food, feeding, patience, and the same three frights. A peer following each through JSON anchors, pose, fist, clip and voice.
- **check-world-plan**: the boot reads the plan's footprints, and the gate trails reach the roads through no labyrinth.
- **check-v2-field**: a chunk's baked labyrinth glow is negative and under 1 at a gate torch and gone past its reach, a stronger town hearth keeps its index, and the glow's reach is a live gate torch's.

## Open

- The tall giant is wider than a 1.35 m corridor and clips the posts; it can take long to reach her round the maze's turns. Giants walk through each other where their rounds cross.
- Climbing, the scaffold and its nets, and the giants are unseen in a headset.
- The far card and its glow are seen only in a headless probe: the wood round a labyrinth hides most of the card, and at night its glow is a speck at 110 m.
- On v3 fine tiles, slope at the 4 m siting cell may disagree with the beds' own reading.
