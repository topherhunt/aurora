# 57 -- Archery

**Status: built, checked by script and with two desktop clients; not yet tried in a headset.** The checklist at the end tracks what works. "Required" sections are Topher's words, condensed; "Defaults" are choices made to fill gaps, stated to Topher and not objected to, and free to tune.

## Required: the bow, the quiver and the draw

- Models for a bow, a quiver and one arrow. The arrow is repeated in the quiver, which always shows about six.
- With the bow out in either hand, the quiver hangs at the hip on the opposite side, the drawing hand's side.
- She looks down, takes an arrow from the quiver by holding the trigger, lifts it, nocks it on the bow and draws back.
- Drawing back ticks: small pulses of vibration as the string is pulled.
- Letting go kicks: a stronger pulse in the hand that drew the string, then, a slight delay later, one in the hand that holds the bow.
- The bowstring is drawn: two quad cards in one draw call, hinged at the point where it is pulled.
- Power follows the draw. A short draw sends the arrow slower, so it arcs down sooner, and below some draw it does no damage. Damage ramps up to full at a full draw.

## Required: flight and landing

A fully drawn arrow flies in a mostly straight line with a very slight downward arc.

| It hits | What happens |
|---|---|
| ground | a soft thud like a distant footstep; it stays stuck in the ground |
| wood: a house wall, a tree trunk | a distant thunk; it vibrates in place for a few moments, calms and stays |
| a creature | one hit's worth of damage, the creature flashes red, and the arrow stays in it where it hit |
| stone: a boulder, a rock cliff, a castle's stone wall, a Lithian | a chink; it bounces off and rolls around on the ground |
| water | a splash; it floats there like any dropped object |
| a beehive | the hive is knocked down, from any distance |
| a person who is no fighter | they scream and run away |
| a person who fights | they draw their weapon and charge her, yelling |
| another player | it sticks to them wherever it hit, and they can see it too |

## Required: defeating a person

This holds for guards and everyone else. A defeated person plays a falling "death" animation, then lies on the ground saying "I yield" and "Mercy". **A person can never be killed.**

## Required: netplay

Holding the bow, aiming, drawing, the arrow's flight, its landing and every effect of it look the same to every player in the room, a late joiner included.

## Required: drawing cost

Up to four extra draws per eye while a bow is out: bows, quivers, strings, and one pool for every arrow, whether in a quiver, in a hand, flying or stuck. Each is one InstancedMesh **shared by every player**, so two players with bows drawn cost the same draws as one. A pool holding nothing is hidden, so with no bow or arrow about the cost is zero.

Her bow, nocked arrow and string are held things and draw in `heldLayer` with her hands (AGENTS.md "Held things"). That layer moves to an overlay pass while the menu is open, and one InstancedMesh cannot be in two passes, so while the menu is open what is in her hands goes to a second small set of meshes in the overlay (`archery-pools.js` `overMesh`), hidden the rest of the time.

## Required: getting a bow

Earning a bow will be a quest of its own, which Topher will take up once the basic mechanics work. Until then a **Spawn Bow** button in the debug panel drops one into the world in front of her to pick up. No bow is given to new or existing saves.

## Defaults

- **Ammo:** arrows are unlimited. The newest 60 or so stay in the world and the oldest go.
- **Flight:** about 45 m/s at full draw, under softened gravity that drops the arrow about 1.5 m over 40 m.
- **Damage:** a full draw equals one sword cut on the same creature (`singe.js` `SWORD.hp` for beasts of the wild, `SINGE.hp` for others). Below about 30% draw it does none.
- **An arrow let go of before it is nocked** drops.
- **Players take no damage** from an arrow.
- **Fighters** are the `guard` class in `layers/trades.js`: guard, shieldmaiden, jarlsthane, battlemage.
- **The fight:** the guard who was hit, and any guard within about 20 m who saw it, charges. A strike costs her 10 HP after a visible wind-up. They give up once she is about 30 m away.
- **Defeat** takes 3 hits, by arrow or, once a fight has begun, by sword. After a while on the ground the person gets up and goes back to their day.
- **Children** are never stuck by an arrow. They scream and run.
- **Town manners:** a bow in the hand draws no jeers or warnings, since those lines all speak of a sword (`talk/armed.js`).
- **Desktop:** hold the left mouse button to draw, release to shoot.
- **Models:** the bow and quiver are generated with TRELLIS.2 (§27); the arrow is built in code.

## How it syncs

Peers' heads and hands already arrive in the pose message, and held slots through `hold`. So a peer's aim and draw need only the nocked state added: each client bends the string to that peer's drawing hand.

A shot is one relayed event: id, room, start, velocity, power and time. Every client flies the same closed-form arc from it. The shooter's client alone decides what the arrow hit and relays the landing: the spot, the surface, and for a body the target and where on it. The relay keeps the landed arrows for late joiners, capped as above.

**Known exception, approved by Topher.** People at home in the towns' houses and the cave spiders each run on every client separately (`_notes/creature-sync.md`), so two players can already see them in different places. Arrows and hits on them are synced now; syncing how they move is a separate job.

## Where it lives

- `src/v2/archery.js`: the bow as a held thing, the quiver, the draw, the flights and what surface an arrow struck. `src/v2/render/archery-pools.js` draws all of it.
- `src/v2/arrow-targets.js`: which creatures and people an arrow meets, whose client acts on the hurt, and the frame a stuck arrow rides. Not targets: the ambush dreaper, the townsfolk's own striders, the leafkin with their villagers and hobs, and the tiny critters.
- `src/v2/render/brawls.js`: people hurt, fighting and yielding, over the towns, roads, houses and castles. Outdoors a fighter feels their way round what is in the way; in a house they take the residents' walking grid (`navRoute`), stair included; in a castle they walk home the way they came. Someone riding only flinches and screams. A guard who sees a villager shot does not join in, only one who sees another guard shot.
- The clips (`arm-clips.js`: `threaten`, `charge`, `fall`, `fallen`, `rise`) are also in the far bodies' files, so changing one means a re-bake (§56).
- The voices: `node tools/voice/brawl.mjs`. The models: `tools/props/gen/items.json`.
- Checks: `scripts/check-archery.mjs`, `scripts/check-brawls.mjs`.

## Budget

Up to **$3** of paid generation is authorized for this feature: images, meshes, sounds and voice lines together. Past that, ask first.

## Checklist

1. **Bow, draw and flight**
   - [x] Spawn Bow button in the debug panel
   - [x] bow, quiver and arrow models
   - [x] quiver on the opposite hip, in either hand
   - [x] take, nock, draw, string, ticks, release kicks
   - [x] power by draw; flight
   - [x] pools shared by every player
   - [x] desktop control
   - [x] synced hold, nock, draw and flight
2. **Surfaces**
   - [x] ground, wood, stone, water, each with its sound and motion
   - [x] beehives
   - [x] sticking to another player
   - [x] landings synced, late joiners included
3. **Creatures**
   - [x] damage scaled by draw, red flash, arrow stays in the body
   - [x] Lithians as stone
4. **People**
   - [x] others scream and run
   - [x] guards draw, yell, charge and strike
   - [x] fall, lie, "I yield" and "Mercy", never killed
   - [x] all of it synced
5. **To judge in the headset**
   - [ ] the draw's feel, the ticks and the release kicks
   - [ ] the sounds and voices by ear (`npc-mercy-man` is quieter than the rest)
   - [ ] frame rate with bows out and a fight on, on a Quest 2
6. **Later:** the quest that earns the bow
