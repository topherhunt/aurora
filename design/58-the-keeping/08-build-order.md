# The Keeping: hours, build order, risks

## Where fifty hours come from

Minutes are first-time estimates with travel included, and none has been played. Free play (caves, labyrinths, felling trees, other people's gossip) is not counted.

| | quests | each | hours | needed to finish? |
|---|---|---|---|---|
| Main story | 24 (M1 to M18, with three first visits and four second) | 8 to 65 | 16.9 | yes |
| Houses not chosen | 3 first visits, 3 second | 65 and 45 | 5.5 | no |
| Six long lines | 35 (Y5 is counted above) | 25 | 14.6 | no |
| Town tales | 15 | 25 | 6.3 | no |
| Small quests | 20 | 13 | 4.3 | no |
| Names on the board | 12 | 12 | 2.4 | no |
| **Total** | **112** | | **50** | |

Somebody who only follows the story finishes in about 17 hours. With two lines and the towns on the way, about 28. Times are kindest where there's a first long walk in the quest, so those are the ones to check first.

**How much of it is fighting.** Of the 112, 48 name a fight (the twelve on the board among them) and 12 more go through a dungeon, cave or labyrinth with foes in it: a little over half. On top of that, the roads at night, and from Act 3 the roads by day. The rest is there so that the fights stay welcome.

## Build order

Each stage ends with something to play, with the gates green. Nothing in a later stage is started before the one above it has been played.

**0. Make it trustworthy.** Facts, the player's own copy, a story with its own id, room codes, a relay that never drops or overwrites a story entry, waking at the last hearth, the dead dragon and the missing child. Nobody will see this stage, and every later one is wasted without it.

**1. Prove the four things that could sink it,** in grey boxes, on the Quest 2:

| proof | passes if | if it fails |
|---|---|---|
| Six fighters in a castle yard, blended clips, the new sword | Topher wants another go, and the frame rate holds where the yard alone held it | three fighters, and lean on captains and the board |
| Three foes in a cave passage and a castle stair | they can walk to her, lose her, and find her again | dungeon foes each keep one room, and the big fights stay outdoors |
| Climbing something that walks | nobody feels ill after ten minutes | it kneels to be climbed |
| The last night: a road full of the kept seen from a hill, the sky going out | it's frightening | fewer of them, closer, in fog |

**2. The first evening.** The prologue, M1 to M5, House Kettle, W1, Måsestrand's tale, two small quests, one name on the board, and the night shift in the west. About five hours, in finished art. It uses eight of the ten systems and both ways of dealing with the kept. **Topher and their sister play it before anything else is built.** If this isn't good, the other forty-five hours don't matter.

**3. The whole story, narrow.** M6 to M18 with four Houses only: Kettle, Loom, Key and Oar, which are the four least like each other. This is a complete game with an ending, about 17 hours, and a respectable place to stop.

**4. The lines,** one at a time and each released finished: W (fights and friends), Y (the beast exists by now), V, L, D, B.

**5. The rest of the island:** Bell, Ladder and Horn, the other towns, the small quests, the board. These are independent of each other, so they can be written in any order and in small pieces, whenever there's an evening.

## How one quest gets made

1. **Write it as data** and play it as text. A small script runs any quest in the terminal, with the choices, so that Topher can read and cut the words before anyone has built anything.
2. `check-story` passes: every place exists and can be walked to, every fact is set by something, every spoken direction is true, every moment has a sound, the diversity rules hold.
3. **Grey:** real places, stand-in bodies, no new art.
4. **Two headsets,** once, for anything with a scene or a fight.
5. Art, sounds, and a model batch to review.

**The words are the biggest thing in the plan:** about 9,000 lines, or 120,000 words. Claude can draft that in about twenty minutes of raw output. Reading, cutting and playing it is the work, and the reason for step 1.

## What could go wrong

| risk | why it's real | answer |
|---|---|---|
| Frame rate | a village already runs about 1 to 1.6 ms over the 12.5 ms budget standing still, before one foe is added | proof 1, and every stage pays for itself |
| VR sword fighting feels like waving | it does today | stage 1 is mostly this. Nothing after it is worth building on a bad sword |
| The humans still look wooden | hand-keyed clips, no fingers | the clip blend first. The story helps: the kept and the doorwards are *meant* to move like that |
| Fifty hours of text in a headset | reading is tiring | three or four sentences at a time, overhearing, and scenes that act rather than talk |
| The two-player promise doubles every test | it always has | facts and time-based scenes make most of it free. Fights are the exception |
| It's linear at heart | the order is free and the endings hang on one choice, but the story goes one way | Ravn answers to the vote in M8 at once, towns open and shut by what she did, and the last night changes with every line she finished. More branches than that would cost a second game |
| It's too sad | the subject is letting people go | the daft half is load-bearing. Cut it last |
| Eskil is too close to home for somebody | it's a game about a death, and the player brought the body | never described, never explained, and she can refuse to let go. Topher decides whether that's enough |

## What to cut, in order

The board's last six, small quests down to twelve, the towns' tales in the two-town Houses down to one each, line B5 and B6, House Ladder, line V. Never the Kettle, the Key, line W, M15, or the kept frog.
