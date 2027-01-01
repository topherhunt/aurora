# 58. The Keeping: a fifty-hour story for the island

Status: **proposed, not built.** No game code, no generated art, nothing spent. It doesn't start until Topher says so.

The brief: a story on the scale of Zelda or Skyrim, Skyrim in tone, about fifty hours, more about fighting than `design/54-the-game.md`, with a strong main line woven through smaller quests, and as few new mechanics as it can be done with.

## The pitch

You wake in a ring of torches with a hole in your coat. The whole town knows you. You were here three days and you can't remember them, and they're all very sorry for your trouble.

Dragons are attacking the castles, and you're good at stopping them. A dead man with a sword is following you from inn to inn, and he's the most polite person on the island. At night the dead walk the roads, going to work. Every window has a pretty blue lamp in it.

There's somebody in each of them. Three hundred years ago a kind woman lost her daughter and worked out how to keep her, and everybody wanted one. It looks like a comfort, and about a third of the way in you find out what it costs. Now nobody on the island ever quite dies, and it's wearing everything thin: the sky, the nights, the people in the lamps. The dragons are trying to fix it. You've been killing them. And the person you came here with, whom everyone's been sorry about, is on a shelf in the cellar.

So the second half is going back to all the people who like you, to ask them to let go. And at the end somebody has to go first, and it's you.

**It turns on one word, "keep",** and every quest, sad or silly, asks the same question: what are you holding on to, and is it still alive? Nobody in the game ever says so.

## Read in this order

| | |
|---|---|
| `58-the-keeping/01-main-story.md` | the main story, scene by scene. **If you read one thing, read this** |
| `58-the-keeping/00-bible.md` | what's true, who everybody is, tone, and where it keeps clear of Skyrim and Zelda |
| `58-the-keeping/02-houses.md` | the eight castles, each played twice |
| `58-the-keeping/03-lines.md` | six long quest lines, how they cross, and what each does on the last night |
| `58-the-keeping/04-towns-and-small-quests.md` | fifteen towns with a tale each, twenty small quests, twelve bounties |
| `58-the-keeping/05-quest-kit.md` | the thirty-seven verbs all of it is made from, the twist recipe, the data format, cutscenes, overhearing |
| `58-the-keeping/06-systems.md` | the ten things to build, fighting above all |
| `58-the-keeping/07-places-people-sound.md` | places, new creatures, voices, the $20 |
| `58-the-keeping/08-build-order.md` | the hours, the order, the risks, what to cut |
| `58-the-keeping/research/` | surveys of the combat, place and story code, and every quest idea that didn't make it |

## How it gets to fifty hours without fifty hours of new code

- **Ten systems,** of which one is large (enemies) and one could be (dungeon sets). The rest are small or medium, and so is a short list of odds and ends. `06-systems.md`.
- **Thirty-seven verbs,** most of which the game already has: row, climb, tame, dive, shrink, carry a flame, sit with somebody. A quest is two or three of them and a turn. No twist repeats within a line, and a script will check that.
- **The places are there already.** Castles, caves, labyrinths and villages hold far more rooms than this uses. They get dressed and given a reason.
- **The sky, the night roads and the towns follow from a short list of facts,** so the island reacts everywhere, for both players, without anyone authoring each reaction.

## Against design/54

54 had more to it than eight chiefs to please: six quest chapters, a proper cast, and a good finale, at roughly 7 to 9 hours. It isn't enough for this brief, and it isn't built around fighting. Nobody should build both, because the two explain the same island differently.

58 keeps what was best in it: the empty chair at the inn, Marit and Tobben, the guest book in your own hand, the Old Watch, the doorwards, lights coming on along the skyline as progress, and the rule that nobody lies. It uses Topher's opening scene word for word, and their notes on the yetis, the dragons and the walking mountain.

## Three things to protect

1. The player learns what blue light means by seeing it, before anyone says it.
2. Every House is played twice: once as its guest, once as the one who's come for its dead.
3. The ending is not a fight.

## Waiting on Topher

1. **Is this the right story?** In particular: the player arrives having brought somebody who died, and the ending is letting them go. It's the heart of the plan, and it's the heaviest thing in it.
2. **Does it replace 54?** Recommended, yes.
3. **May the first stage be a sword?** The plan rests on a fight that's fun on a Quest 2, and today's isn't. Stage 1 is four grey-box tests and no story.
4. **The voices.** You asked for 200 to 400 sound bites and there are 388 already, nearly all about ordinary life. The plan swaps about 100 out for battle, pain and grief, and records the same set in more voices. The other way is to let it grow to about 490.
5. **The new draws:** six new bodies, a shared glow for helmets, a few hats, and the nearest enemy drawn as a full body. `06-systems.md`, last section.

## What nobody has tested

All of it. The hours are estimates. This repo changes weekly, so check a code fact before relying on it.
