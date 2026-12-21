# 51 -- Talking to people: the rebuild

**Status: the mock-up is built (`npm start`, then `/talk-lab`); nothing here is in the game yet.** The system in the game today is described in `_notes/conversation-and-quests.md`; this doc replaces it piece by piece.

Things marked **(proposed)** are Claude's suggestions, waiting for Topher's yes or no. Everything else is decided.

## Why

Topher's complaints:

- Talking to people isn't realistic, fun, funny or exciting. It isn't hard: nothing makes you try, or pay sharp attention.
- It is "a hopelessly complex and untended maze with lots of low-quality content in it". The wish was a mildly complex maze that feels tractable at each step, with sensible options that don't duplicate each other, and answers a human would actually say.
- Everything is fragments. A grid of 16 buttons, each the start of a sentence or a couple of words, turned out samey, with little reason for the grouping.
- Much of what people say maps to no mechanic and nothing you can find. It is decoration: a goat nobody owns, livestock that doesn't exist.
- What people say to each other has no subject: "Did you hear?" "The shame in it!" "Something's been at the livestock."
- The recorded clip often doesn't go with the words: "Born and raised here." over a wish for a Yule tree.
- One question about Yule laid out half the quest, and spoiled the surprise.
- The writing was never vetted. It was checked in the headset for not breaking, not for being good.

What the current code shows:

- A stranger you have just met can be asked a median of **35 different sentences**; once you have heard of everything, **63**. Nothing says which one matters.
- You ask, they answer. No choice can go well or badly, so none needs thought.
- When someone refuses you, nothing says what you did wrong or what would help.
- People talk about goats, geese, ponies, pigs, hens and livestock, in at least eight of the talk files. The game has none of them.
- A child is only reported missing when they are really gone: `quests.js` picks the child and parent from that town's own families, and the child is neither drawn nor heard until found. With two players in the room it is unchecked, since each keeps their own quests.

## The goal

Talk that is guided, structured, interesting and meaningful, and easy enough to reason about that Topher can troubleshoot it. Quests get built on top of it later: a quest can't mean anything until talking to people does.

## The first rule

**If someone says it, it's true right now, and you could go and find it.** Mention a thing that isn't there and it's a bug, as much as a hole in the ground is.

- **People:** anyone named lives in this town (or castle), and is where the speaker says. "Arne's Finn has gone missing" needs an Arne, whose child is Finn, who really isn't about.
- **Things and creatures:** only kinds the game has. No goats, no geese, no unseen relatives.
- **Happenings:** a dragon came down only if one did. The tree is bare only if it is.
- **How things work:** only what the game really does.

Every lead and topic in the data says which part of the game it points at. A line about something that doesn't exist yet says so ("needs building"), and may not ship before the thing does.

## Two ways a talk starts

**They come to you.** They have something on their mind, and they open with it: a question, a request, a complaint, a story. You must respond to that. The only choices are a few replies, until you have seen how they take it.

**You go to them.** They weren't looking for you, so they open with something light ("Hey, stranger. How are you today?", "Huh. What is it?"). The floor is yours at once.

```
they come to you:  LEAD -> your REPLY -> their REACTION -> OPEN FLOOR
                                              |
                                              +-> ANGER -> they walk off, or you get one try at an apology

you go to them:    GREETING -> OPEN FLOOR
```

Someone who walks up to you always has a lead. Nobody crosses the street to say hello and then wait. **(proposed)**

## Replies

A reply is a whole sentence, 3 or 4 to choose from. Each pleases them, leaves them neutral, or insults them. What makes the choice worth thinking about **(proposed)**:

1. **Listen.** The clue is often in what they just said. Tell someone looking for a fox with a torn left ear that you'll watch for "the one with the white paw" and they know you weren't listening.
2. **Read the person.** The same reply lands differently on different people. Everyone has one of six temperaments, and shows it in how they talk.
3. **Ask around.** Neighbours tell you about each other, when asked and when overheard: "Don't flatter Ragna. She'll think you want something."

The rule that keeps it fair: **an insult always makes sense in hindsight.** Their reaction says what stung. Wrong replies are tempting or funny, never booby-trapped, and at least one reply is always safe.

| Temperament | How you can tell | Warms to | Takes badly | Walks off when insulted |
|---|---|---|---|---|
| Proud | Talks about their work, corrects you | Praise for something specific, asking how it's done | Jokes at their expense, vague praise | 80% |
| Gruff | Short sentences, skips the greeting | Getting to the point | Flattery, fuss, pity | 75% |
| Shy | Trails off, apologizes | Gentleness, patience | Teasing, being pushed | 60% |
| Boastful | Everything was bigger | Wonder, "then what happened?" | Being doubted or outdone | 50% |
| Kind | Asks after you | Honesty, thanks, concern for others | Coldness about someone else's trouble | 20% |
| Jolly | Opens with a joke | Playing along | Being corrected, being lectured | 15% |

That averages 50%, but it can be learned. Trades lean toward a temperament (the smith gruff or proud, the skald boastful) without being locked to it. The table is **(proposed)**; that temperament drives the odds is decided.

### An example

> **Hedda the farmer** (kind) walks up to you. "There's a fox that sits by my fence every evening. Torn left ear, terribly good manners. I call him Bertil. Have you seen him?"
>
> - "Torn left ear. I'll watch for him." *(pleased: you listened, and you'll help)*
> - "I haven't seen a fox today." *(neutral)*
> - "It's a fox. You should chase it off." *(insulted)*
> - "What makes a fox well mannered?" *(pleased: she has been waiting for someone to ask)*

If you insult her: "Chase him off! He waits to be asked before he takes a fish. Do you?" Being kind, she most likely stays, and you get your one try:

> - "He waits to be asked? Then he has better manners than I do. I'm sorry." *(convincing: it uses what she just said)*
> - "I'm sorry. That was unkind." *(might do, with someone kind)*
> - "In fairness, he is a fox." *(a gamble: it would win over a jolly person)*

And the first rule holds: a fox with a torn left ear has to come to that fence of an evening.

## Anger

An insult gets an angry reaction, worded differently each time. Then, by temperament, they walk off or stay long enough for one apology. You pick one of several things to say; how convincing it is for this person decides whether they calm down or leave.

An accepted apology wins back 1 of the 2 points, so an insult always costs something. **(proposed)**

## Regard

One whole number for each person's view of you. Each player has their own, so one player's insult doesn't shut the other out. Everyone starts at 0. It is kept from -4 to +4 **(proposed)**.

| What happens | Change |
|---|---|
| You insult or anger them | -2 |
| You compliment them, or a reply pleases them | +1 |
| You give them a common thing | +1 |
| You give them a rare thing: a gem, a tool, a weapon | +2 |
| A game day passes and they dislike you | +1, stopping at 0 |

Every compliment and gift counts, however many: if you want to butter someone up, you can. Liking does not fade. A game day is 24 real minutes and passes while you are away, so every grudge is gone within an hour and a half; that is fine.

You never see the number in the headset. You infer it from what people say and do.

| Regard | How they treat you |
|---|---|
| +3, +4 | A friend. Uses your visits to tell you things unasked, and shares secrets. **(proposed)** |
| +1, +2 | Friendly. You may walk into their house. |
| 0 | A stranger. Civil, answers ordinary questions. |
| -1 to -3 | Dislikes you. Still points the way, but may refuse to tell you about things, says so plainly, and walks away. |
| -4 | Mortally insulted. Won't start a conversation with you or answer you, and crosses the street. |

**A refusal is a slammed door you can hear.** They insult your impudence, apologize that they've no reason to trust you, or accuse you of something silly ("You've the look of someone who waters down soup"). It is never vague, and never a lie.

**Shopkeepers never shut you out.** Whatever their regard, someone in their own shop trades with you. At -4 that is all they do, as rudely as they can.

**Nobody refuses you for being busy.** Someone who has somewhere to be warns you ("One more, then I must get on"), answers one more, and leaves with no hard feelings. Walk up to them again a moment later and they talk again.

**You can make it up.** With regard -1 to -3 the open floor also offers "I owe you an apology.", once in each talk. **(proposed)**

**Their house.** Someone with regard 0 or lower gets angry if they find you in their home. It plays as Anger does, except that they throw you out rather than walk off. Shops, inns and anyone who invited you in are exempt **(proposed)**.

A parent whose child is missing talks to you whatever their regard. **(proposed)**

## The open floor

Once the floor is open, there are at most six choices:

| Choice | What it does |
|---|---|
| *Up to two follow-ups* | Carry on with what they just said. Whole sentences: "How did he lose the horn?" |
| **Where is...** | Then a person, a building, or the nearest town. |
| **Tell me about...** | Then a topic. Only things you know of or have been told about, so the list never gives away something you haven't discovered. |
| **I have something for you...** | Opens your inventory to pick something. Closing it cancels and puts you back at the choices. |
| **Goodbye.** | |

When you have business with this person ("I bring word from Mara", "I found Finn"), it takes the first follow-up slot. **(proposed)**

Fragments survive only here, where the first half is a real kind of question and the second half is the answer to "which one?". Two steps at most, never three.

To keep the lists tractable **(proposed)**:

- "Tell me about..." shows up to eight topics, the ones you heard of most recently first, then "Something else...".
- Seeing a thing unlocks it too: walk past a strider and you may ask about striders.
- A question already answered in this talk leaves the list.

**Giving and trading are the same gesture (proposed).** You hold out a ruby. Someone who buys rubies names a price, and your replies are "Deal.", "Keep it, it's a gift." and "On second thought, no." Someone who doesn't buy them takes it as a gift. A shopkeeper in their own shop leads with "What do you need?", and your replies ask after the wares ("Do you have any pickaxes?"). A price is only ever something they say, never on a choice.

## Truth

**Nobody lies, and nobody muddles a fact.** Someone who doesn't know says so. Someone who won't tell says so.

**Boasting stays, but can't be mistaken for fact.** Boasts are only about the boaster and their own past, are plainly absurd ("I wrestled a dragon once. Twice. The second time it asked for me by name."), and never touch where something is or how something works. Boastful people who give you directions give them straight.

The engine also has unused code for you to lie to them (`tell` in `talk/speak.js`, never called by the game). It goes too. **(proposed)**

What this changes in quests: the friend hiding a runaway child no longer lies about it. They say "I promised I wouldn't tell", and you have to win them over.

## How lines are written

- **Whole, hand-written lines, a handful for each moment.** What gets combined is which opening, which lead, which reactions and which follow-ups meet in one talk, plus names, places and things in slots. Sentences are not glued together from halves.
- **The bar for a line:** would a person standing in the street say it, to this person, right now? Then: does it have a joke, a feeling or a fact in it? If it has none of the three, cut it.
- **A running story becomes a lead only once it's true.** Bertil is now a fox with a torn ear, and gets built. The rest of today's nine are about things that don't exist: each gets a real thing behind it, or goes.
- **One answer at a time.** Asked about something with steps to it, people say what they wish for first, then one thing per question. An answer never lays out the next step; it makes you want to ask.
- **The clip fits the words.** A clip carries only the act and the mood (asking for help, remembering, refusing), never a fact. Each group of lines names the clips that suit it, and a line with none fails the check.
- **A person is only ever a slot,** filled from the roster of the town you are in, never a name in the text.
- **Names match the person.** Any name can fall to any body today, so Ulf can be a woman and it reads as a bug.
- Every line keeps its text and its id in a data file, not in code, so it can be listed, commented on and replaced.

## People talking to each other

Today it is recorded clips with no text and no subject ("Did you hear?" "Go on." "Between us..."), so there is nothing to overhear.

The new version: short scenes of 3 to 6 lines about one real subject, with the words shown when you stand near enough to hear. The subjects are you and what you did, the missing child, the Yule tree, a dragon that came down, the farmer's fox, and a neighbour. A scene is an opening, an answer by temperament, a detail, and a last word, each picked from several that fit together.

Overhearing is useful: it unlocks topics to ask about, and tells you how to handle someone before you meet them.

## Who is in it

Townsfolk, castle folk and road travellers. Leafkin are not in this project; they keep today's system until it is decided what becomes of them.

## The mock-up

A page in the browser, to click through conversations and get a feel for how they meet the world, before anything touches the game.

- **You pick a scenario or build one:** who; their temperament and what they already think of you; whether they came to you or you to them; what they have on their mind; the place, hour and weather; whether you hold a sword, are hurt, and what you carry; what you have heard of; and what is true in the town today (the tree, the missing child, a dragon).
- **"Same again"** replays a moment with other wording, to judge the variety. **"Next day"** lets a day pass, to feel a grudge fade. **"Walk up to them again"** carries on with everything remembered.
- **A curtain** shows or hides what the game wouldn't tell you: temperament, regard, why a reply landed as it did, and what in the game a line points at. Play with it closed first.
- **A comment on any line,** saved to `_notes/dialogue-comments.json`, which Claude reads and works through.

It runs the real engine and the real data files, so what survives here goes into the game as it is **(proposed)**. The review viewer then grows out of the same page: it adds a map of every line by person and topic, instead of being a second tool.

The engine is `src/v2/dialogue/` (`talk.js` one talk, `chatter.js` people talking to each other, `town.js` who and what is there), the words are `src/v2/dialogue/book/`, the page is `talk-lab.html`, and `scripts/check-dialogue.mjs` holds the rules above.

## Steps

The doc is agreed, and the mock-up is built and liked. What remains, in order:

1. **The real town behind the lines.** `src/v2/dialogue/town.js` is one invented town; the game has 15 generated ones, with their own people, buildings and hours. Build the same shape from the town you stand in (`castMinds` in `talk/mind.js`, `TalkWorld` in `talk/world.js`): who lives there, who is whose parent, where each is by the hour, the way to everything, and a temperament for each. Then a line may only be said if everything it names is there. `check-dialogue` walks all 15 towns and the castles, at every hour, and fails on any line that isn't true there.
2. **The full book,** reviewed in the mock-up grown into a viewer: every trade and place below, and a clip for every line, playing beside it. Vet hardest: everything about Christmas, the topics people bring up themselves, and how real the answers sound.
3. **Into the game.** A panel of whole sentences instead of the 4x4 grid; walking up, being hailed, walking off, being thrown out; regard, topics heard of and quests taken saved for each player (today only the topics are); trading and giving; the existing errands and missing child, told in the new words; overheard chatter with its text; castle and road folk. What people visibly do (walk over, storm off, chatter) is the same for every player in the room. The old talk is removed for everyone but the leafkin.
4. **The things people talk about** that don't exist yet, listed below. Each can be built any time from step 1 on; its lines stay out of the game until it is.
5. **New recordings** for moments no clip fits: angry, apology accepted, slammed door. The existing five voices, under a dollar a batch.
6. **Quests** on top, as their own project.

### What the lines promise, and what is so

Already true: striders, dragons and their roosts, caves, ore, gems and prices, wards, giants, mushrooms, flares, the lit pumpkin that scares yetis, the whole Yule tree quest, and the child who really is gone until found.

| What is said | What the game has | To do |
|---|---|---|
| Bertil, a fox with a torn left ear, comes to the farmer's fence each evening | Wild foxes that take a fish; none is marked, or tied to a farm | Build |
| The skald repeats your verse, and others have heard it | Nothing | Build, with step 3 |
| An owner finds you in their house and throws you out | Clips for it, no such behaviour | Build, with step 3 |
| A castle guard finds you in the lord's rooms | Nothing | Build |
| "A dragon came down", "there's a wild strider on the road ahead" | Both happen, but nothing tells the talk about it | Connect |
| People thank you for a wreath or candle and use it | Not confirmed | Check, then build or reword |
| The missing child went to the cave | In 14 of the 15 towns he is in a castle | Write castle lines; pick by where he really is |
| The dungeon key is in the lord's rooms | The throne room 7 times in 10, else the treasury or the lord's bedchamber | Reword |
| Evenings at the inn, the skald singing there | The town gathers at the campfire until 21-23, then goes home; nobody sings | Reword to the campfire **(proposed)** |
| A carved pumpkin lights a doorstep | Only ones a player has carved | Place some at Yule, or reword |

What the book lacks for the real towns:

- Lines for the fisherman, hunter, shepherd, thief, healer, shieldmaiden and jarlsthane, and in castles for the lord, steward, cook, maid and servants.
- "Parent" as something anyone can be: today it is the woodcutter, but the real parents have every trade.
- A town with no smith, and the five whose child has no family (Eldervik, Graydale, Hawdale, Fenngarth, Ostgarth), where nobody can miss him. Giving those children a parent is simpler than writing around it **(proposed)**.
- Child names that match: every child is drawn as a boy, but some are called Signe or Liv.

The island is still being changed, so all of this is read from the towns as they are, never from a list.
