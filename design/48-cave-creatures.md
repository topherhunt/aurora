# Cave Creatures: Chimeskink, Rumpus, Lithians

The Chimeskink and Lithians are in the game; the Rumpus is not yet. Three cave creatures that make the dark feel alive rather than hostile: adventurous, mildly scary, mildly risky, each something she has to figure out how to work with. Delight and surprise come first; nothing here is horror, and nothing here dies at her hand.

They join what the caves already hold (design/39-caves.md): the tame fox already leads to treasure and the hare to the exit (§9), so none of these is a guide; cave spiders (§10) and dreapers (§11) are the existing wall-crawler and floor-patrol bases.

## Shared rules

- **A tell before every harm.** Anything that can hurt her shows it first (a crest, a rumble, a shift) at least a second ahead. Unpredictable must never mean unfair.
- **Harm is small.** A dreaper's blow is 15 HP; nothing here does more than about 5, except a Lithian she stands under (see below).
- **Sound is the tracking skill.** Each creature's mood is audible: she should be able to stand still in the dark and tell where it is and what it's feeling.
- **Local per client.** Like `Stalkers` subclasses, each client runs its own, laid afresh from the cave's seed on every visit; nothing is relayed, so a peer sees one she holds only as still geometry.

## Chimeskink (crystal lizard)

A delightful treasure that runs away from her. After Dark Souls' crystal lizards and Breath of the Wild's blue spirit bunnies.

- **Look:** cat-sized, faceted ice-blue crystal, a back of crystal spines, a fat tail, tiny fast legs. A soft glow that brightens when startled. Meshed with TRELLIS.2 from `tools/creatures/work/chimeskink/candidates/17.png`; `tools/creatures/rig-chimeskink.mjs` states its skeleton (`plan: "lizard"`, clips in `anim/clips/lizard`), and `tools/sfx/chime-synth.mjs` synthesises its chimes. Ships as `public/creatures/chimeskink.glb`, drawn at 0.6 m; `src/v2/render/chimeskinks.js` runs it and `scripts/check-chimeskinks.mjs` gates it.
- **Sound:** gems jostling inside it, not footsteps. Two long-ringing chimes, `footfall-chime-low` and `-high`, are picked at random and played at a random rate of 0.9-1.1x, so no two sound alike. Gaps are random and independent of the feet:
  - walking: 0.08-0.36 s, a little sparser than its footfalls;
  - running: twice as often and nearly regular (0.095-0.125 s) at a rate of 1.05-1.2x, a panicked cadence;
  - standing: one every 2.5-6 s.

  Its tinkle carries, so standing quiet she hears it in the distance and can head toward it. The other sounds are `alert`, `trill`, `rattle`, `gem`, `burp`, `purr`, `shatter` and `sleep`.
- **Wandering:** until it notices her it meanders semi-aimlessly over floors, walls and ceilings and drifts toward loose gems. At one it eats for a few moments, trills, wiggles, and wanders on to look for the next.
- **Spawning:** 2-4 per cave, 15 m apart on dry floor, the first in the room nearest a mouth so one is within earshot early on. None within 50 m of a dreaper, and 100 m where the cave has room.
- **Sight and flight:** notices her within 5 m, then bolts at 2 m/s (faster spins the run clip past 4x), over walls and ceiling too, stopping every 6-10 s to look back. Walking in the headset is 1.45 m/s and teleport tops out at 6 m/s (`TELEPORT_RANGE` over `TELEPORT_COOLDOWN_S`), so on foot she can't catch it; with good teleports, a dead end, or a stalk that gets inside 5 m unseen, she can. Flee and cornering come from the cave spiders (`STALL_S`).
- **Feed it:** if she approaches with a gem in hand (a gem, not ore), it turns curious and plays `alert`, then holds still and lets her come close. She can feed it the gem (from a stack it eats one and the rest go back to her purse); it is then tame and follows her around until she leaves the cave. A follower's chimes play at a third of their volume, and it purrs until ~30 s after its last gem, so it never wears on her. A second gem makes it wiggle happily, then burp up a different gem with `burp`, a comically unpleasant boing.
- **Hit it:** it doesn't die. Its crystal coat shatters, 5-7 gems spill out (thrown loose by `Hands.toss`), and a bare, offended pink lizard scampers off. Its coat regrows; a regrown one is a fresh catch on a later visit.
- **Catch it:** picked up by hand (cave spiders' `pickAt` / `take` / `release`), it thrashes in her hand (`held`: legs clawing at the air, back arching and twisting, tail lashing), with bursts of 4-8 rapid chimes every 1.2-3.5 s. Shaking it plays `rattle`, with random chimes over it and after it. Shaken while she holds it head down, it drops two gems from its mouth. After 8-10 gems in total it wriggles free, bare and no longer tame, and bolts. A tame one doesn't thrash when held: it rests and purrs. It can go in her backpack, where it remembers whether it trusts her: a tame one stays, and one picked up unfed rattles every 2-4 s and after 15-30 s escapes, dropping out at her feet.

## Rumpus (the wild card)

A parrot's personality in a fiery platypus lizard: bizarre, quirky, comically unpredictable. A mythic, mildly trippy hybrid.

- **Look:** dog-sized; a low alligator sprawl, legs splayed out sideways, a long tail ending in a feathered fan; a wide, flat, alien head split by a grinning maw (unsettling in shape, gormless in expression), no bill; sunset red-orange with teal spots; a huge tropical-bird crest; eyes that swivel independently. The model is the risky one: an odd body has needed a hand-stated skeleton before (design/27-creature-pipeline.md, hob and spider).
- **Concept:** `28.png` (Nano Banana 2) is picked and copied to `source.png`. It is drawn as a vinyl toy, in flat colours with bold shapes, so the crest and tail markings survive a 256 px texture; the speckled detail of earlier picks muddied at that size. Candidates `0.png` to `28.png` are in `tools/creatures/work/rumpus/candidates/` (gitignored). `0` to `5` (FLUX.2 Klein) read as a duck or platypus, and `6` to `11` (Nano Banana 2) as an axolotl. `15` (FLUX 3.1) was the first pick, but its mesh came out with the head and tail turned aside. `24` to `28` are the cartoon round.
- **Model:** TRELLIS.2 (`meshes/1.glb`), then the sealed remesh to 4000 and 2500 tris at 256 px. TRELLIS bakes the concept's colours dark and muddy. `tools/mesh/palette-snap.mjs` at strength 0.5 moves each baked cluster halfway to its concept colour and keeps the bake's grain; at full strength the flat colours read as cel-shaded, out of place in Aurora. The skeleton is hand-stated in `tools/creatures/rig-rumpus.mjs`: spine, neck, head, a five-bone tail and four splayed legs, each running shoulder or hip, elbow or knee, wrist or ankle, and foot, with a foot bone out to the toes. The mesh's tail curves aside and its fan hooks further, and `unbend` undoes each turn where the mesh makes it, so the tail comes out straight without a kink. The paw's sole binds rigidly to the foot bone, so the claws don't stretch with the body. The snout still points about 6° off the midline. The legs are nearly straight at rest, so both clips crouch 0.15 to leave the IK room. The clips are `idle` and `walk` in `tools/creatures/anim/clips/rumpus/`. The walk is a salamander's: diagonal couplets at duty 0.66; the girdles counter-rotate (`spineWave` in `gait.mjs`) while the head holds its line; the tail wave runs against the pelvis; and the swinging feet arc outward (`swingOut`). `rumpus.html` previews the clips with the sounds, the triangle count and the texture size.
- **The crest is its tell:** half up is curious, fanned and shaking means trouble is coming, flat is sulking or about to bolt. She can't predict its mood, but she can learn to read it. The rig has no crest bone yet.
- **Where:** lives near gems and patrols them. At most one a cave, in about a third of systems.
- **Personality:** each has its own boldness, greed and fondness rolled from the seed, and remembers how she has treated it. Every few seconds it picks a beat, weighted by those, never the same beat twice running:
  - **First sight:** squawks, leaps onto the wall, stares, head tilted. Then it follows.
  - **Follows badly:** a few metres back, over floor, walls and ceiling. When she turns to look, it freezes and pretends to study the wall; when she looks away she hears it patter after her.
  - **Lectures her** in quacks and mutters, pausing for her reply. If she nods, it nods back.
  - **Circles her** over walls and ceiling, then comes back to hang upside down and stare. It announces itself and keeps at least 1.5 m from her face: no jump scares.
  - **Plays:** rolls around like a puppy, copies her head tilt.
  - **Random squawks.**
  - **Random attack**, rarely, with the crest tell first.
- **Take a gem near it:** it shrieks and glares. Take another and it headbutts her, grabs a gem back and flees.
- **Give it a gem:** it runs off and comes back with something random: a carrot, a pebble, a diamond. No refunds.
- **Attack it:** it dies theatrically, then bolts when she leans in, and sulks overhead dropping pebbles. It never actually dies.
- **Sound:** four clips, like the Strider: `rumpus-squawk` (first sight, play, random squawks), `rumpus-mutter` (the quacky lecture; pitched down for the sulk), `rumpus-shriek` (a gem taken, the attack tell) and `rumpus-death`, all in a goofy cartoon-gremlin register, not shrill or horror (prompts in `tools/sfx/manifest.json`). Its patter is the shared `footstep-animal` pitched up.

## Lithians

Gentle, oblivious giants: dinosaur-like creatures with craggy, jagged rock skin, 3 m to 10 m long.

- **Look:** a low-slung, sprawling monitor-like body on splayed legs with a long heavy tail, built from chunky angular blocks and jagged shards of near-black flint. It should read as rock first and animal second; only a small, sleepy eye gives it away.

- **Hibernating:** curled up, uncannily like an inert boulder. Seated among rockfall talus (design/39-caves.md §3) they should be hard to tell from the real thing.
- **Waking:** she comes within 2 m and it stirs: a grinding rumble, dust, then it uncurls and stands, turns to her and looks. After that it stomps about.
- **Awake:** gentle, wandering the caverns aimlessly. Dangerous only by obliviousness: it doesn't notice her, so she has to get out of its way. Stepped on or swept by its tail she takes a knock; the rumble of its walk and the shift of its weight are the tell.
- **In the game** (`src/v2/render/lithians.js`, gated by `scripts/check-lithians.mjs`): 7-13 a cave (about 10), one to a chamber and up to three to a dry cavern, none within 20 m of a mouth, each on dry floor. Its length is rolled evenly across 3-10 m, then shrunk until the roof clears it and it has at least three ways wide and tall enough for its body (`LITHIAN.widthK`/`heightK` × `roomK`) within 80 m: that set is its leash, so size sets where it can go and small ones end up commoner. It wakes when she comes within 2 m + 0.3 × its length, turns to her, growls, then stomps its leash at its own pace (`stompPerM` × length) and growls now and then; it never follows her. Past 70 m it is frozen and not drawn; at most 6 are drawn.
- **Back to sleep:** her within 12 m + half its length keeps a waker up; 15 min of wall clock without that (time out of the cave counts) and it settles into its rest pose where it stands, a new boulder, maybe in a passage she needs. A cave keeps its wakers (where they stood, and whether asleep) by plan seed for the session; a reload forgets them.
- **Not yet:** the knock when it steps on her or sweeps her with its tail, and any collision with its body.
- **Skin:** asleep it wears its room's rock (the region palette's `rock`) in the boulders' stone tile, triplanar over its rest pose so the stone holds still on the body; its own TRELLIS texture comes through over 1.6-5.2 s of the wake and goes over 0.4-3.6 s of the settle. The blend rides the baked puppet's instance colour (red the shade, green the skin), so the stone look is one shader program for all seven palettes; once wholly awake it wears its own material, with no stone left in the shader. The texture is plain granite: TRELLIS painted no eye or mouth, and the concept's cracks were geometry the 2000-tri remesh smoothed away. A painted eye slit or a normal map would bring them back.
- **Open:** whether its wandering opens anything (pushing through a rockfall choke); whether anything grows on or rides its back; whether she can ride one.
- **Art:** `candidates/19.png` (granite boulder hump, FLUX 3.1) in `tools/creatures/work/lithian/` (gitignored); the other candidates there lost to it. Mesh `meshes/0.glb` from TRELLIS.2, sealed remesh to `0-lod1/2/3.glb` (2000/1000/500 tris). `tools/creatures/rig-lithian.mjs` rigs lod1: 25 joints, the shell above the belly line rigid on the spine so it never creases like skin. `tools/creatures/ship-lithian.mjs` ships it to `public/creatures/lithian.glb` (536 KB, 512 px texture).
- **Clips** (`tools/creatures/anim/clips/lithian/`, its own `lithian` body plan, since the shared quadruped gaits overreach its short legs): `rest-curl`, `rest-mound`, `rest-slab` are the three dormant boulder poses (snout and tail sunk below the floor, legs folded under); `wake-<rest>` (6.4 s: a shift that settles back as if nothing happened, then it heaves up and the head comes round) chains to `look`; `settle-<rest>` lowers back into that rest; `look`, `growl`, `idle`, and `stomp` (slow four-beat, 2 s cycle, the body dropping on each footfall). The game turns the whole body toward her during the wake's last seconds; the clips only swing the head.
- **Sound:** `public/sounds/lithian-growl.mp3` (the deep growl cut from the Eyeless, too much for a hunter, right for something that means no harm). Footsteps are `lithian-step.mp3`, an ElevenLabs take ("a single heavy dinosaur footstep, a giant T. rex foot slamming into the ground, deep booming thud"; raw in `tools/sfx/work/lithian-step.mp3`), trimmed and loudness-normalised. It was picked by ear over a synthesised step, eleven other ElevenLabs takes, and a mix of a slowed impact under a synthesised sub boom. It plays on the front feet only (`HEARD_FEET`, so two a 2 s stomp), under the `lithianStep` rule: mastered for a 5 m body and played at (5/length)^0.4, so a 3 m one is a fifth faster and a 10 m one a quarter slower, louder the bigger it is. Size has to deepen it: louder alone reads as nearer, not bigger. Its wake and settle grind with the shared `rockslide` one-shots.

## Dreapers

Open: how dreapers sit beside the playful three. One option is to keep them rare as gem guards, away from Lithians.
