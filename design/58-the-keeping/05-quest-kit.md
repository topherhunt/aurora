# The Keeping: the quest kit

How a hundred quests come out of thirty-seven verbs, most of which the game already has, without feeling like the same quest. Evidence for what exists: `research/survey-story.md`, `research/survey-places.md`, `research/survey-combat.md`.

## Atoms

An atom is one thing the player does for two to fifteen minutes. **Cost** is what has to be built before any quest can use it: *free* works today, *data* needs only the story engine below, *small* and *new* are listed in `06-systems.md`.

| | atom | what it is | cost |
|---|---|---|---|
| **Talk** | `ask` | several people each saw one true thing; put it together | data |
| | `carry-word` | take a message and tell it right, from four ways of saying it | free (errands) |
| | `overhear` | get close to two people without joining them | data |
| | `judge` | two accounts and a room that bears one or both out | data |
| | `decide` | one choice that can't be taken back | data |
| | `secret` | promise not to tell, then be asked, more than once, by people you like | data |
| | `sit` | stay with someone. Nothing else to do. Leaving early is the only way to fail | data |
| **Fight** | `skirmish` | three to five foes in the open | small (foes) |
| | `hold` | keep a door, stair or bridge for a minute or two | small (foes) |
| | `duel` | one opponent, with manners | small (foes) |
| | `hunt` | find and bring down one dangerous animal. Used by the board's hound and wolf | free (stag, strider, dragon) |
| | `siege` | fight beside a garrison against a dragon | small |
| | `giant` | climb something that's walking | new |
| **Sneak** | `slip` | get past eyes: cones, sleepers, patrols | small (foes) |
| | `steal` | take it and leave with it | small |
| | `mask` | wear something, and be taken for something else | small |
| | `small` | eat the mushroom and go where you couldn't | free |
| **Go** | `delve` | a cave with a reason to reach the bottom | small (sets) |
| | `dungeon` | a castle's underside: key, flood, chest | free |
| | `maze` | a labyrinth, its giants, its clock | free |
| | `climb` | a peak, a tower, a scaffold, a rope | free |
| | `ride` | strider chase, race or escort | free |
| | `row` | the boat, an islet, a lake | free |
| | `dive` | under the water, or through a sump with the torch out | free |
| | `follow` | trail a light, a track or a person who mustn't see you | small (free actor) |
| | `walk-home` | bring somebody along, alive | small |
| **Do** | `carry-fire` | keep a flame alight from here to there | small (trigger) |
| | `mark` | hit it with an arrow, from too far away | small (trigger) |
| | `lure` | feed, bait, tame, befriend | free |
| | `cook` | gather, mix, keep the kettle going | free |
| | `bring` | fell it, haul it, sledge it, hang it up | free |
| | `mine` | the pickaxe, a vein, a blocked wall | free |
| | `drum` | hear a pattern, give it back | small |
| | `throw` | frogs, crabs, snowballs, at something worth hitting | free |
| | `signal` | a flare, a bell, a beacon, seen by the right person | free |
| | `finish` | do the last thing one of the kept was doing, for them | small (trigger) |
| **Wait** | `hour` | be there at midnight, at dawn, in fog, in a storm | free (clock and weather are known functions) |

## The recipe

Topher's standing wish is for quest lines that will "please and surprise me", told as "a chain of atoms where you never know the next segment". This is the procedure for making one.

1. **Someone wants something small.** One sentence, in their own words, with a reason they'd admit to.
2. **Name what they're keeping,** which is the reason they don't admit to. If you can't, it isn't a quest yet, it's an errand.
3. **Deal two or three atoms from different families,** and one place that exists.
4. **Choose the turn.** At about two thirds, one of these becomes true:

| turn | |
|---|---|
| `asker` | the person who sent you is the cause |
| `yours` | you did this, in the three days you can't remember |
| `working` | the monster is doing a job |
| `both` | the two stories that contradict are both right |
| `hidden` | it wasn't lost, it was put there |
| `bill` | it worked, and the cost arrives later, from another direction |
| `company` | they didn't need the thing, they needed somebody to come |
| `daft` | it was terrifying, and it's a frog |
| `cold` | it was funny, and then it isn't |
| `crossed` | somebody from a different quest walks in, for their own reasons |
| `nobody` | no one else is coming. It's you |
| `place` | the place is the person |

5. **Leave a mark.** One visible thing that's different for good.
6. **Hide the seam.** The first atom must look like a quest the player has done before. The last must be one they couldn't have guessed from it.

**Diversity is checked, not hoped for.** `scripts/check-story.mjs` reads every quest's `atoms`, `turn`, `place` and `mark` from the data and fails when two quests next to each other in a line share two atoms, when any turn is used more than once in a line, when any atom appears in more than 15% of quests, when a quest has no mark, or when a line goes more than three quests without a fight or somewhere with foes in it. (The tables here give one mark to a line and none to a small quest or a main one; each quest gets its own when it's written. The main story is exempt from needing a turn.) Every `delve`, `dungeon` and `maze` has foes in it unless its set says it's a quiet one, and saying so has to be deliberate.

## How a quest is told to the player

- **The guest book.** Marit gives you the inn's old guest book on your first morning, with your own handwriting already in it for three days you don't remember. It is the journal. A quest gets a heading and the sentence somebody actually said, never an instruction or a marker. It writes "last time" at the top when you come back after a day away.
- **The book doesn't work things out.** When a quest needs a fact you were told, you have to tell it to someone, from four ways of putting it. Getting it wrong costs time or regard, never the quest.
- **Directions are spoken** and physical: the road past the split boulder, the peak with the notch. Every quest place can be found from the words alone, and the check walks the road graph to be sure the words are true.
- **Nothing expires unless somebody says so.** When somebody does, it's real.

## Data

One file a quest, in `src/v2/story/quests/`, plus one a person in `src/v2/story/people/`. No imports of three.js, so the checks and a text mock-up can run them. The conversation format is the one in `research/survey-story.md` §1 and plugs into `Talk.open()`.

```js
export default {
  id: 't03', name: 'The Man Who Was Dead', atoms: ['ask', 'hour', 'sit'], turn: 'company', mark: 'Jorund sits at the inn',
  when: ['act1.done'],                         // facts that open it
  steps: [
    { id: 'hear',  book: '"He says he died on Tuesday. He came in to tell us."', done: ['t03.met'] },
    { id: 'night', book: '"Come up at midnight, if you don\'t believe me."',     done: ['t03.sat'] },
  ],
  scenes: { midnight: { at: [-702, -618], near: 8, hour: [23, 1], beats: [ /* below */ ] } },
}
```

**Facts** are short names in the lasting store, set once and never unset: `q:<play>.t03.met`. A choice is one key with a value, and the first answer stands (`06-systems.md`, which says what the relay has to learn for that). Everything else (who stands where, which towns are wary, how bright the sky is) is worked out from the facts, never stored. The reasons are in `research/survey-story.md` §5.

## Scenes

A scene is a list of beats against one start time, the time its fact was set. Where everybody is at any moment is a pure function of *now minus start*, so it's synced for free, a player who arrives half way through sees the right half, and nobody has to host it. The time is the fact's own stamp, never the game's hour, which jumps when people sleep.

```js
beats: [
  { t: 0,    who: 'solveig', do: 'walk', to: [-1098, 101], until: 6 },
  { t: 6.5,  who: 'solveig', do: 'say', text: 'Shift up, love.', moment: 'greet.friend' },
  { t: 9,    who: 'solveig', do: 'clip', name: 'sit' },
  { t: 11,   who: 'marit',   do: 'face', at: 'solveig' },
  { t: 14,   do: 'fact', set: 'm1.chair' },
]
```

- **Ten verbs**: `walk`, `face`, `say`, `clip`, `hold` (a prop), `give`, `appear`, `leave`, `light` (a flame, a lamp, the sky's strength), `fact`. Nothing else until a scene can't be staged without it.
- **Actors** are one new thing: a free skinned body the scene player owns. A townsperson in a scene is hidden while their stand-in acts and put back after. Story actors can't be struck.
- **The camera is the player's head.** No scene takes control, moves her or fades, except the prologue, dying, and the last scene. A scene starts when she is near and looking roughly the right way, puts its action where she's already facing, and lasts under ninety seconds. With two players that's the one who set it off. The other sees the same scene from where they happen to be standing.
- **Nobody has to watch.** If she walks off, it plays out, its facts are set, and someone who was there will tell her the gist.

## Overhearing

Two people talk. Within 12 m, each line appears by the head of whoever is speaking, in the caption style the panel already uses, and the clip plays from there. Her own conversation always wins the panel: if she starts one, captions stop.

- Lines are timed from a fact, like a scene, so both players hear the same words at the same moment.
- **Every overheard talk carries something true she can use**, and the people in it behave differently if they see her.
- It is also the cheapest storytelling in the game. Plan for about sixty, four to eight lines each: guards on a wall, a couple packing, two of the Tall discussing what she smells like.
