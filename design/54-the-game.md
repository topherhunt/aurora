# 54. The game: The Empty Chair

Status: **parked. Proposed to Topher, who is thinking it over and does not want it built yet.** No game code, no generated assets, and none of the $20 spent. Don't start on any part of it, the early fixes included, until they say so. `design/58-the-keeping.md` is a second, larger proposal that reuses this one's research and some of its ideas.

Turning the island into a game with a beginning, a progression and an ending. Read in this order:

- `design/54-the-game/00-brief.md` -- what Topher asked for. The plan is judged against it.
- `design/54-the-game/01-story.md` -- lore, the main story, the quests, the finale, tone rules.
- `design/54-the-game/02-systems.md` -- story engine, attention, combat, enemies, progression, castles, props, animation, budget, build order.
- `design/54-the-game/research/` -- the evidence: Skyrim and Zelda research, an atlas and map of the island, surveys of the code, and two red-team reviews. Its `README.md` says what each holds and what the reviews changed.

The three things to protect when anything has to be cut: the empty chair you sit in by mistake, the peaks lighting one by one on the skyline, and an ending that is an act of hospitality made by hand.

## Waiting on Topher

1. **Does the story feel right?** Above all a child's death at the centre of it, and a finale won by hospitality and not by a kill.
2. **Are the new draw calls acceptable?** The peak fires (one for all eight), the doorward, Vetle and the chair each need one of their own. The plan assumes yes.
3. **Whose story plays when two people join up?** The plan assumes the joiner plays the host's story while their own is kept safe.
4. **When to start.** The first stage is the trust fixes (`02-systems.md` §13, stage 0).

## What nobody has tested

Nothing here has been seen in a headset. The two largest risks are how a sword fight feels and whether the finale holds its frame rate, which is why stage 1 tries both roughly before anything else is made. The reviews were of the first draft; the revised plan has not been reviewed again.

## When it is picked up

Read `design/54-the-game/research/README.md` first and re-check any code fact before relying on it: this repo changes weekly, and archery, fighting guards and moving far creatures all arrived within days of the plan being written.
