# 37 -- Fire: flint, sticks, flames and torches

Code: `src/v2/flint.js`, `src/v2/render/sticks.js`, `src/v2/render/wildfire.js`, the `hands.js` lit-item support, `src/lighting.js` torch light, the flame relay in `server/src/main.js` and `src/net.js`. Gates: `check-sticks`, `check-wildfire`, `check-flares`, `check-hands`, `check-drop-dial`, `check-hands-net`, `check-ambience`, `check-daynight`. Status: shipped. The flint and steel wears `public/gen-props/flint.glb` (300 triangles, 128 px), made as design/43 "Props" says.

## Input

Drop is the grip in the headset and `e` on the desktop (the physical key, so the Dvorak character 'e' still strafes). What the world gives for free (anything grown, dug, found or caught, chalk and coins included, a whole fistful at a time) drops at once. A hard swing squeezes the grip, so what she would miss takes a hold instead (`dropNeedsHold` in `src/v2/render/drop-dial.js`: the flare gun, the flint, keys, whatever a shop sells, and a lit torch): a brown "Drop?" dial, `DIAL.across` (0.5 m) wide, opens `DIAL.away` (2 m) along the hand's ray, its ring fills over `DIAL.holdS` (2 s), and full, the hand buzzes and lets go. Letting go of the grip, or pointing off the dial, cancels it, and it shrinks away over `DIAL.shrinkS` (250 ms). It stands still in the world where it opened, so turning, walking or riding off it cancels it too. The desktop's `e` asks the same way, with the middle of the view for the hand's ray. Only she sees it. With an empty hand the grip holds a ladder's rung. Nothing is thrown: a thing let go falls from the hand. A trigger or a click in the world never drops: with a thing in hand it stows over the backpack or does what the thing does (fire the gun, strike the flint).

## Flint and steel

It starts in the backpack, and any blacksmith sells another for 15 coins. Held, the trigger or a click kicks it up in size like the flare gun, clicks (synthesised, `clickBuffer`), and strikes a spark `STRIKE` (8 cm) in front of it: a second `Flares` layer in spark mode, at 0.25 m, a random colour from orange to yellow, fading over 250 ms. Under water it only clicks. Below the snowline in rain it catches one time in five. Sparks are local: peers see the flames they light, not the sparks.

On the one-handed desktop a torch cannot be lit with a flint in one hand and a stick in the other, so a click with a stick in hand and the flint in the backpack strikes at the stick's tip.

## Sticks

`Sticks` scatters 0.5 m sticks in cells of 4 m within 10 m, 0.06 a square metre, only between half a stick and 3 m out from a trunk's bark (`Trees.pureTrunksInto`, so every peer agrees on ground none has grown), none in a village, none under a lake. A stick is a pure function of where it lies and the `taken` registry, so a picked stick stays gone and a peer's pick evicts it here. The mesh is nine sides, three crooked segments and jagged ends, textured with the interiors' plank grain along its length, the tip at -Z. `lies` makes `hands.js` drop it flat.

## Flames

`Wildfire` owns the flames and draws them in one `TriFlames` draw, and places the torches' flames in a `Flames`. What burns is asked of a `near` lookup (trees, ferns, ground sticks).

- A spark within `LIGHT_M` (0.3 m) of a flammable lights a flame there. It lives 5-10 s and dims over its last 1.5 s.
- An object burns once: 10-20 s (`BURN_S`) from its first flame, which no flame on it outlives, and once out it never lights again this session. Without that, flames spreading back onto their own object kept it burning forever.
- The third flame on one object makes every flame on it big, holds them to its burn's end, and chars the object once (`Trees.char`, `Ferns.char` set the per-instance tint to soot). A tile that regrows forgets the char.
- Each second a flame has a 12% chance of lighting another flame on a flammable within 1 m.
- A flame is a function of where and when. The lighting machine sends `[id, room, x, y, z, lifeS]`; the relay keeps `FLAME_CAP` and forwards each once with its age; a peer burns its copy and never spreads it, so flames do not double.
- Every card that turns to face the player (trees' cards, critters, gen-props, wreaths) turns toward the head, not the eye being drawn, through `src/head-eye.js`; `main.js` sets it once a frame. In a headset `cameraPosition` is per-eye, so a card turned toward it doubles up close. New billboard shaders take `HEAD_EYE_DECL` / `bindHeadEye` / `HEAD_EYE_GLSL`; `check-flames` and `check-shaders` pin it.
- The campfire loop (`RULES.blaze`) is one loop at the nearest flame. It plays on the `near` bus, so the walls a house or cave stands her behind (`setIndoors`) do not smother it. One flame in the hand is faint (level 0.01875); each flame in reach adds its share and the level grows with the square root of the sum, to 8x at a blaze of dozens.

## A dragon's breath

`src/v2/render/dragon-fire.js` (`BREATH`). A dragon on the ground charging her breathes once she is within `reach` (10 m) and ahead of it, at most every `rest` (8 s) and never in a labyrinth, whose paths leave no way round it. The flame is out for about a second, sweeping with the head. It burns her `hp` (20) once a burst if she is in it, blackens grass, and at each of three moments (`strikes`) lights at most `light` (2) flammables in its cone through `Wildfire.scorch`, the nearest first, as a spark would; from there they are ordinary flames, relayed and spreading. A blow that makes the dragon flinch, or its death, cuts the burst short. Its sound is its own, not the roar: `public/sounds/dragon-fire-breath.mp3`, played as the flame leaves the snout (`flameCue`, `RULES.flame` in `audio/ambience.js`). `/models#azure-dragon` shows the burst, with its sound, on the `breathe-fire` clip.

It adds no draw: its tongues are flames lying along their flight (`TriFlames.place`'s `along`) in `Wildfire`'s own draw, about 17 in the air at once and at most `JET_CAP` (40) from every dragon together. Every tongue is a function of the burst and the time, so each client draws the same burst from the synced pose, and only the client steering the dragon decides what it lights. It is one more light among the torches'.

## Torches

A held stick whose tip is within 15 cm of a spark is `rec.lit = true`, re-announced through `hands.rehold`; the flag replicates in the slot, so a peer sees the lit stick in the hand. It has one permanent flame at the tip and lights the world through `uTorch` (`TORCH_GLSL`): warm, flickering, fading out at 15 m, the four nearest torches. Stowing or submerging puts it out; dropped lit, it keeps burning. Torch light casts no shadow yet (a roadmap item). A torch's tip held within `TOUCH_M` (20 cm) of a tree, fern or ground stick for `IGNITE_S` (2 s) lights a flame on it exactly as a spark does, and again every 2 s it stays, so a torch left against a tree burns it big and black. On the same 1 Hz step (`TOUCH_STEP_S`, main.js `touchFire`), a held unlit stick or jack-o'-lantern whose tip is within its lighting reach of any drawn flame catches: a campfire, a wall or cave torch, a lamp, a burning tree, another torch, hers or a peer's. Every `Flames` and `TriFlames` draw is in `FLAME_DRAWS` from construction to dispose, and `flamesNear` reads their placed flames in world space, skipping a draw hidden or out of the scene (a lamp by day, a room left). A flame within `BURN.pad` (0.15 m) of the upright line through her head, between her feet and head, takes `BURN.hp` (5 HP) a step; her own held torches' flames do not. Each machine burns its own player from flames every peer already sees alike, so nothing new is sent.

## Flames drawn

Two flames are drawn. Campfires and torches are the noise card, `src/v2/render/fire.js` (`Flames`): the hearth, the smithy's forge and a house's hearth (`CAMPFIRE`), and every torch -- held, in caves, on castles and palisades, carried by castle folk, a house's wall torches (`TORCH`, the same look at 0.24 m). Lamps (`TRI_LAMP`), wildfire's tree fires (`TRI_WILDFIRE`) and the house candles (`TRI_CANDLE`; `InteriorView` places one per candle and keeps the additive halo sprites behind them) are the cel flame, `src/v2/render/fire-tris.js` (`TriFlames`). Both share the `place` / `update` / `count` API and the debug panel's `fire` row (`shown`).

The noise card is one octagonal card a flame (6 triangles) whose teardrop mask has its outline displaced by two octaves of a shared 64 px fbm tile scrolling up, with tongues cut off the tip, coloured by a four-stop ramp (rim, tongue, body, core), additive, depth-tested and never written. `CAMPFIRE` was locked on the bench at 0.83 m high, 0.66 m half-width; a flame placed at another height keeps `FLAME_ASPECT`. Its height breathes with its glow (0.8 + 0.2 glow), so callers feed it a steady 1. Every noise-card flame in the world is one draw: each owner keeps its own `Flames`, and main.js's `FlamePool` copies the shown ones into one InstancedMesh once a frame, each with its owner's glow and mask width, the only things `TORCH` and `CAMPFIRE` differ in besides size. A flame whose look differs in anything else throws there. A page with no pool draws each `Flames` itself.

The cel flame is three nested flat silhouettes (red, orange, yellow; 16 outline points each, the inner ones stepped toward the head) whose tongues run up their edges while the tip jumps and the top sways, plus 24 two-triangle sparks rising off it: 96 triangles in one draw. Opaque, one varying, no texture, no discard.

Both turn about Y toward the head (`HEAD_EYE_GLSL`, so the eyes agree) and pitch toward an eye above by `tilt` (0.5) of its elevation, about the flame's foot, as the tree and fern cards do; a candle looked down on shows its face, not a slice. All motion is a pure function of the clock and the placement (an unphased flame's phase is hashed from its foot), so peers see the same flame; the CPU writes a flame's matrix only in `place`. There is no LOD.

Gates: `check-flames`, `check-fire-tris`. Nothing is measured on a Quest yet.

## Scroll card (candidate)

`src/v2/render/fire-scroll.js` (`ScrollFlames`, the same `place` / `update` API as `TriFlames`) is a candidate replacement, not yet in the world: the N64 Zeldas' torch technique (their `En_Light` actor). One alpha-blended quad per flame (2 triangles), a still analytic teardrop mask eroded from inside by `fire.js`'s noise tile scrolling up through it, more at the tip than the foot, and the colour a two-stop lerp (`edgeColor` red to `hotColor` yellow) on the same eroded value. The outline never moves; the motion is the noise flowing through it. It turns and pitches exactly as `TriFlames` does (head-centred, `tilt` 0.5). Costs to weigh against the shipped flame: blended, so no early depth rejection on its pixels and no sort between two of its flames that overlap; one texture fetch a fragment.

The bench is `/test-fire-looks.html` (`?scale=campfire|torch|lamp|glade|candle`, `?show=scroll,card,shards,cel`): the scroll card on its knobs beside every flame the world has drawn: the noise card (`CAMPFIRE` and `TORCH` at those scales, drawn at their own metres as the world draws them; the lamp set `FIRE` at the others, `glade` being the leafkin lamps' wick at 0.35 of it), the triangle-shard cloud (`src/fire-shards.js`, bench-only, `fire-tris.js` as of a12d5ab, with its distance LOD) and the cel flame. The noise card has its own knobs (sliders over the scale's set, `tilt` included, and a copy that emits the set); the scroll card's fold away below them. `jumpy light` re-rolls the point light to 50-100% every 50 ms as the N64 torch does; `flame flicker` feeds that level to every flame's glow, as the lamps did. Gate: `check-fire-scroll`.

## Night

The night rows of `clock.js` (-12 deg and below) carry a third of the additive glow, a fifth of the occlusion floor and about half the hemisphere light, so a shaded trunk can read pure black; ground the moon reaches is untouched. Lamp and window light is halved (`LAMP.gain`). The daynight gate now asks for a trunk that can go black and a floor of luma 4 on ground the moon misses.
