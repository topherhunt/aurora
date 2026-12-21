# Gossip you can follow by ear

You overhear two villagers. From the sound alone, you should be able to tell what happened, who did it, and how people feel about it. The words are never shown.

The full set below is recorded in a man's and a woman's voice: 203 pieces each, about 1.2 MB a voice. Children borrow the woman's, played faster. About a third of the set is words for people, because each is said once to start a sentence ("The farmer...") and once to end it ("...the farmer.").

## How it works

A sentence is two or three clips run together as if said in one go, with 0.28 s of quiet between sentences:

- **Who, did what to, whom:** "The stranger... was rude to... the farmer."
- **Who, what happened:** "The wee one... went missing."
- **Who, how they took it:** "The farmer... was furious."

A conversation adds whole phrases around those, and the listener's questions join the parts together:

> A: Did you hear? The stranger... was rude to... the farmer.
> B: What happened?
> A: It was all about... the fox. The farmer... is still going on about it.
> B: They'd better say sorry.

- **You are always "the stranger".** Other wanderers are "a traveller", so the two are never confused.
- **People go by role, never by name.** Every town has at most one of each role, so "the farmer" is one findable person. In castles "the guard" could be any of eight, and "one of the servants" any of three.
- **No new clip says "he" or "she",** so none needs a second version.
- **"I" and "me" are roles too,** so the person it happened to can tell it: "The stranger... was rude to... me."
- **Temperament picks the verdict.** Gruff people say "What did they expect?", kind people "Is everyone all right?"

## The clips

Phrases in **bold** cover everything villagers can gossip about in the game today. The rest are for events it doesn't have yet, or for variety. The exact list is `src/v2/dialogue/book/gossip.js`.

**People, each recorded to start and to end a sentence (28, so 56 clips):** **the stranger, the farmer, the innkeeper, the alchemist, the blacksmith, the skald, the guard, the trapper, the miner, the fisher, the shepherd, the hunter, the woodcutter, the herbalist, the healer, the battlemage, the shieldmaiden, the jarl's man, the wee one, a traveller, his lordship, the steward, the cook, the maid, one of the servants, the yard hand, everybody, I / me**

**To start a sentence only (2):** **somebody, nobody**

**Creatures and landmarks (18):**
- To start and to end a sentence: **the dragon, the fox, the Yule tree, the sealed door**, a wolf, a yeti, one of the little folk.
- **A ghost** and **a strider**, likewise.

**Things, to end a sentence only (12):** **a gem, a wreath, the dungeon key, the work**, something, the food, money, the weather, the animals, the house, a tree, the sleigh

**What they did (40):**
- Unkind: **was rude to, laughed at, pointed the finger at, shouted at, walked in uninvited on, refused to help, wouldn't listen to, ran away from**, stole from, lied to, picked a fight with, played a trick on, went for
- Kind: **was kind to, helped, offered to help, gave a present to, said sorry to**, saved
- Between people: took a fancy to, married, did a deal with, was seen with
- With things and creatures: **went looking for, brought back, lost, hung up, opened, was feeding**, was asking about, found, stole, hid, broke, made a mess of, made, chased off, killed, set fire to, saw

**What happened (18):**
- To people: **went missing, came home safe**, got hurt, fell ill, died, was up all night, had too much to drink, left town, was keeping a secret, got up and sang
- To creatures and landmarks: **came right up to the houses, came down out of the sky, was making noises in the night, still isn't here, is still bare, is all lit up, is still shut**, is open at last

**How they took it (14):** **was furious, took it badly, was scared stiff, was worried sick, was ashamed, wouldn't say a word, is still going on about it, cried for joy, was delighted, just laughed, forgave and forgot**, was heartbroken, was ever so proud, was green with envy

**Joining phrases (12):** **What happened? / How did that go down? / It was all about... / And then... / Again! / Just last night. / For no reason at all.** / Who was it? / Nobody knows who did it. / In front of everyone. / When nobody was looking. / It was an accident.

**Verdicts (13):** **Shame on them. / There was no call for that. / They'd better say sorry. / What did they expect? / There'll be trouble. / Somebody ought to do something. / Good for them! / About time, too. / I'm so glad.** / Served them right. / I'd never have stood for it. / Is everyone all right? / I wish I'd seen it!

**Already recorded, reused free:** "Did you hear?", "You'll never guess...", "Between you and me...", "Go on...", "No!", "Really?", "By the gods!", "Oh dear.", "Well, that's nice.", "Oh, I like that.", "I don't like this.", "Keep your doors shut tonight.", "I hope he's found soon.", "Funny old world.", and the laughs, sighs and tuts.

## Does it work? A blind test on paper

One AI helper invented village events without seeing the clip list. I retold them using only the clips. A second helper, told nothing but "two villagers in a snowy fantasy village", said what it thought had happened. I did this twice, improving the list in between and using new invented events the second time.

| Events the listener was sure about | First list | Improved list |
|---|---|---|
| Real ones from the game | 17 of 23 | **21 of 23** |
| Invented ones | 12 of 30 | **14 of 24** |

It was sure but partly wrong about one invented event in the second round: it thought the miner had been ill, when it was the miner's wife. After that round I made three small swaps that were not tested: "nobody" in place of "somebody" at the end of a sentence, "a tree" added, and "couldn't believe it" dropped because it could mean joy or horror.

**This tested the words, not the sound.** The listener read text and I chose the retellings, so expect players to do somewhat worse by ear.

What the misses taught, now rules for writing the conversations:

- **One event per conversation, two at most.** Longer stories fell apart.
- **One feeling per person.** "In tears" followed by "delighted" only confused.
- **Say what somebody did, not just what it was about.** "It was all about... the food" names a subject, never a cause.
- **B's reply must fit what A just said,** so replies are matched to the event and never picked at random.

## What it can't do

- **It gives the kind of event, not the details.** Calling the farmer a pumpkin comes out as "was rude to". Kittens born in his lordship's boot comes out as "found the animals".
- **A new kind of thing needs its own clip.** If the game adds a goat that people talk about, "the goat" is one or two clips, and every existing verb then works with it.
- **It never says where.** "Gone north, toward the cave" stays something you learn by asking.

## In the game

- **A scene is four turns:** what happened, the neighbour's reply by their temperament, how it was taken, and a last word (`src/v2/dialogue/book/chatter.js`). It is written in clips and its text is made from them, so the two can't disagree.
- **What you did is kept as a tale,** such as `rude/fox` (you were rude, about the fox), with the person you did it to: every dislike they hold, and the last three kindnesses. That person or anyone else can tell it. "The stranger opened the sealed door", "brought back the wee one" and "hung up a wreath" are tales of their own.
- **Nobody is named who isn't there.** A role the two talkers share with the person they mean is skipped, and so is "a traveller", who would sound like somebody new at each mention.
- **A neighbour's story is made up; how they take it is not.** "Somebody shouted at the shepherd" never happened, but the shepherd really is the sort who then won't say a word.
- **The opener's turn is 4.4 s and the reply's 3 s,** the same for every player. A sentence that runs over pushes the next one back a little, by 3 s at most, and two townsfolk stand together long enough (17.5 s or more) to finish. Every player hears the same scene, except gossip about you, which each hears about themselves.
- `check-dialogue` fails if a tale has no words, a turn can't be said or reached, somebody absent is mentioned, or a scene runs too long. `check-voice` fails if a piece is missing from a voice.

## How the joins are made

Pieces are cut out of whole sentences said at normal speed (`tools/voice/gossip.mjs`; `align.py` finds the word edges), so each keeps the running speech around it. The game trims the silence off both ends and overlaps them by 15 ms (`src/v2/audio/stitch.js`). Pieces recorded alone, or from slow speech, sound dragged. A "..." in the script makes the voice drag its words.

**To add a word:** put it in `gossip.js`, give `gossip.mjs` a sentence that holds it, and run `node tools/voice/gossip.mjs --yes`. Only new sentences are paid for. The whole set cost about $0.75.

## To decide

**How much wit to give up?** Shared clips can't carry lines like "He sat straighter than anyone at the fire". A few favourites could be recorded whole, one clip each.
