# Cave Creatures: Chimeskink, Rumpus, Lithians

Planned, not built. Three cave creatures that make the dark feel alive rather than hostile: adventurous, mildly scary, mildly risky, each something she has to figure out how to work with. Delight and surprise come first; nothing here is horror, and nothing here dies at her hand.

They join what the caves already hold (design/39-caves.md): the tame fox already leads to treasure and the hare to the exit (§9), so none of these is a guide; cave spiders (§10) and dreapers (§11) are the existing wall-crawler and floor-patrol bases.

## Shared rules

- **A tell before every harm.** Anything that can hurt her shows it first (a crest, a rumble, a shift) at least a second ahead. Unpredictable must never mean unfair.
- **Harm is small.** A dreaper's blow is 15 HP; nothing here does more than about 5, except a Lithian she stands under (see below).
- **Sound is the tracking skill.** Each creature's mood is audible: she should be able to stand still in the dark and tell where it is and what it's feeling.
- **Open: shared or local.** `Stalkers` subclasses are local per client. Chasing one Chimeskink together is half the fun, so these likely want relaying (as cave spiders' pickup already is). Decide before building.

## Chimeskink (crystal lizard)

A delightful treasure that runs away from her. After Dark Souls' crystal lizards and Breath of the Wild's blue spirit bunnies.

- **Look:** cat-sized, faceted ice-blue crystal, a back of crystal spines, a fat tail, tiny fast legs. A soft glow that brightens when startled. Small enough to draw in code (faceted body, vertex-shader legs as the cave spiders do) rather than buy a model.
- **Sound:** a chime with every step. Grazing: slow, random pentatonic notes. Suspicious: rising notes. Seen her: a boingy *sproing* of surprise (`frogBoing` is the placeholder), then a frantic glissando as it runs. Its tinkle carries, so standing quiet she hears it in the distance and can head toward it. Chime clips are new; synthesised in code is the cheap route.
- **Wandering:** grazes floor and walls, nibbling at mineral crusts. A fixed few per cave system, at least one within earshot early on.
- **Sight and flight:** sees her within 3 m (about 10 feet), then bolts at 3 m/s, over walls and ceiling too, stopping every ~8 s to look back. Walking in the headset is 1.45 m/s and teleport tops out at 6 m/s (`TELEPORT_RANGE` over `TELEPORT_COOLDOWN_S`), so on foot she can't catch it; with good teleports, a dead end, or a stalk that gets inside 3 m unseen, she can. Flee and cornering come from the cave spiders (`STALL_S`).
- **Hit it:** it doesn't die. Its crystal coat shatters, 5-7 gems spill out (thrown loose by `Hands.toss`; the removed Eyeless's `_spill`, which landed lumps short of rock, water and drops, is in commit 8e74bde `src/v2/render/eyeless.js` to lift), and a bare, offended pink lizard scampers off. Its coat regrows; a regrown one is a fresh catch on a later visit.
- **Catch it:** picked up by hand (cave spiders' `pickAt` / `take` / `release`), it's hers to keep: it takes a backpack slot, tinkles in her pack, glows in her hand like a small lantern, and sheds a gem now and then. Kill-for-gems versus keep-alive is meant to be a real choice.

## Rumpus (the wild card)

A parrot's personality in a fiery platypus lizard: bizarre, quirky, comically unpredictable. A mythic, mildly trippy hybrid.

- **Look:** dog-sized; a low alligator sprawl, legs splayed out sideways, flat paddle tail; a wide, flat, alien head split by a grinning maw (unsettling in shape, gormless in expression), no bill; sunset red-orange with teal spots; a huge tropical-bird crest; eyes that swivel independently. The model is the risky one: an odd body has needed a hand-stated skeleton before (design/27-creature-pipeline.md, hob and spider).
- **Concept (open):** candidates in `tools/creatures/work/rumpus/candidates/` (gitignored). It must read as no single real animal: a chimera at odd proportions, funny, alarming and baffling at once. `0.png` to `5.png` (FLUX.2 Klein) read as a duck or platypus; `6.png` to `11.png` (Nano Banana 2, sprawl and maw) as an axolotl, `9.png` the best of them; `12.png` to `19.png` (FLUX 3.1) are the uncanny-chimera brief.
- **The crest is its tell:** half up is curious, fanned and shaking means trouble is coming, flat is sulking or about to bolt. She can't predict its mood, but she can learn to read it.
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
- **Sound:** squawks, quacks, mutters and a shriek, all new clips; `leafkinChatter` and `striderChirp` pitched are placeholders.

## Lithians (tentative)

Gentle, oblivious giants: dinosaur-like creatures with craggy, jagged rock skin, 3 m to 10 m long.

- **Look:** a low-slung, sprawling monitor-like body on splayed legs with a long heavy tail, built from chunky angular blocks and jagged shards of near-black flint. It should read as rock first and animal second; only a small, sleepy eye gives it away.

- **Hibernating:** curled up, uncannily like an inert boulder. Seated among rockfall talus (design/39-caves.md §3) they should be hard to tell from the real thing.
- **Waking:** she comes within 2 m and it stirs: a grinding rumble, dust, then it uncurls and stands.
- **Awake:** gentle, wandering the caverns aimlessly. Dangerous only by obliviousness: it doesn't notice her, so she has to get out of its way. Stepped on or swept by its tail she takes a knock; the rumble of its walk and the shift of its weight are the tell.
- **Size sets where it can go:** a 10 m one keeps to great caverns and wide passages; a 3 m one fits most ways.
- **Open:** whether it settles back to sleep after a while wherever it ends up (a new boulder, maybe in a passage she needs); whether its wandering opens anything (pushing through a rockfall choke); whether anything grows on or rides its back; whether she can ride one.
- **Concept candidates:** in `tools/creatures/work/lithian/candidates/` (gitignored), visible in the creature bench. `3.png` set the direction; `6.png` to `11.png` (FLUX.2 Klein) push it toward rock. On FLUX 3.1, `12.png` to `17.png` all came back as one realistic crocodile because the brief named an alligator; `18.png` to `23.png` name no animal and vary the silhouette: slate shingle wedge, granite boulder hump, segmented body with stalactites, table-flat slab front with flowstone, fossil limestone with socket pits, basalt columns.

## Dreapers

Open: how dreapers sit beside the playful three. One option is to keep them rare as gem guards, away from Lithians.
