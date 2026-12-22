# The brief: turning Aurora into a game

What Topher asked for, in one place. The plan is judged against this file. Where a line is an interpretation and not something Topher said, it is marked **(assumed)**.

## The vision

Aurora began as a proof of concept: could Skyrim be recreated in a browser on a Quest 2? The world is there -- vivid, lush, lived-in, now on its own island with all the existing mechanics moved over. What it lacks is a game. Today it is an explorable experience with some minor mechanics; it should become something with a purpose, a progression and an ending.

## What the game must have

1. **Progression** that makes a player stronger, better equipped and more known in the world.
2. **Realistic and diverse combat**, with a variety of weapons to choose between and carry. Solid enough to stand beside Skyrim's, where today's is light, half-baked and flaky. There is somewhat more of it than now and less than in Skyrim: it is one strand of the game, not its spine.
3. **NPC quests** that are rich, diverse and engaging.
4. **Diverse enemies.**
5. **Detailed lore and worldbuilding.**
6. **One overarching main story** that spins several key quest threads together into a beautiful, epic, memorable conclusion. The quests must fit together, not sit side by side.
7. **Attention rewarded.** Listening to what people say, and having a close eye for detail in town, pays off heavily, more than in Skyrim, where many details are irrelevant. If a detail is there to be noticed, noticing it is worth something.

## What has gone wrong before

- **Talk that hinted at things that weren't so.** An earlier dialogue spoke of mechanics that didn't exist, and of a missing child who was plainly walking around town. It broke the sense of reality, most of all when Topher and their sister were playing together and looking for something to follow, and it left real quests untried because they weren't trusted to be real. So a quest must be true in the world for every player present, be clear enough to be believed, and never be contradicted by what anyone can see.
- **The castles are fun but have no denouement and no change of rhythm.** It is one loop, find runes and unlock wards through a maze, until the last ward at the top tower opens. They need variety along the way (some combat, some other non-combat mechanics) and an ending worth the climb.

## Tone

- Zelda's sense of sacred, holy purpose.
- Skyrim's sense of the epic and its appreciation for scale.
- A small amount of silliness and comic playfulness, in the way of Zelda's side characters.

## Originality

Heavily inspired by Skyrim, Zelda and games like them, and using none of their IP: no names, places, creatures, plots, symbols or signature devices that a player would recognize as lifted.

## Constraints

- **The island stays the size it is.** No larger map and no new biomes that would need one. The question is the best adventure this island can hold.
- **The island's shape is a crown** (Topher's reading): not one mountain but a range of peaks round an inner bowl, with the rest sloping up to it from flatter, forested lowlands along the coasts.
- **Lakes, no rivers.** The code supports rivers, but every attempt has left straight, artificial-looking grooves in the terrain, so this island has only lakes and the plan must not need a river.
- **Draw calls are the scarce resource.** Instanced pools of a shared mesh, varied by tint and skin, wherever possible. Not a great many creature types, and no per-NPC meshes.
- **Draw distance is limited**, with far cards as the answer. Topher is thinking about a way to animate far-card creatures approximately at little cost; the plan may benefit from it and must not depend on it.
- **The inventory stays simple.** Its Minecraft-like feel is an advantage over Skyrim's scrolling lists. Flesh it out without making it complex.
- **Two people play together** (Topher and their sister), so every quest must work, and hold together as one reality, for a pair as well as alone.
- **The game will not be sold**, so commercial licence terms on generated assets don't limit the plan.
- The repo's standing rules hold: Quest 2 at 80-90 fps, everything that moves is synced between players, held things share the hands' layer (`AGENTS.md`).

## What the plan must cover

- The lore and the story.
- How each part is implemented.
- Props, creatures and animations needed.
- Dialogue mechanics and other gameplay mechanics needed.
- How the combat system changes, and the weapon variety.
- How the inventory changes.
- Extra buildings, structures, geological shapes and environmental props.
- A red team of both halves: is it technically plausible, and is it fun, compelling and exciting?

## How the work runs

- Document this brief, then fan out with sub-agents and start working.
- **The plan is proposed to Topher before it is built.** **(assumed)** Research, design and red-teaming go ahead now; game code and paid asset generation wait for Topher's answer to the proposal.
- **Asset budget: about $20 in total** across audio clips, meshes, artwork and concept art. Topher may need to vet concept art before it becomes a mesh.
- **Animation and rigging are done in-house**, not by cloud services.
- **Meshes and imagery are not drawn in code by default**, apart from abstract patterns such as egg markings and swirls, and **sounds are not synthesized in code by default**. Past results were disappointing. Neither is ruled out, especially for an asset TRELLIS struggles with.
