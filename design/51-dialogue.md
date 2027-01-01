# 51 -- Talking to people

**Status: in the game, for townsfolk, castle folk and road travellers, and in the mock-up (`npm start`, then `/talk-lab`).** Quests on top of it are the next project. Leafkin still talk by the older system, `_notes/conversation-and-quests.md`.

## Why

What the old talk got wrong, in Topher's words or near them, and what any new line is measured against:

- It wasn't realistic, fun, funny or exciting. It wasn't hard: nothing made you try, or pay sharp attention.
- It was "a hopelessly complex and untended maze with lots of low-quality content in it". The wish was a mildly complex maze that feels tractable at each step, with sensible options that don't duplicate each other, and answers a human would actually say.
- Everything was fragments: 16 buttons, each the start of a sentence, and a median of 35 different things to ask a stranger, with nothing to say which mattered.
- Much of what people said mapped to no mechanic and nothing you could find: a goat nobody owned, livestock that didn't exist.
- What people said to each other had no subject: "Did you hear?" "The shame in it!"
- The recorded clip often didn't go with the words: "Born and raised here." over a wish for a Yule tree.
- One question about Yule laid out half the quest, and spoiled the surprise.
- The writing was never vetted. It was checked for not breaking, not for being good.

## The goal

Talk that is guided, structured, interesting and meaningful, and easy enough to reason about that Topher can troubleshoot it. Quests get built on top of it later: a quest can't mean anything until talking to people does.

## The first rule

**If someone says it, it's true right now, and you could go and find it.** Mention a thing that isn't there and it's a bug, as much as a hole in the ground is.

- **People:** anyone named lives in this town (or castle), and is where the speaker says. "Arne's Finn has gone missing" needs an Arne, whose child is Finn, who really isn't about.
- **Things and creatures:** only kinds the game has. No goats, no geese, no unseen relatives.
- **Happenings:** a dragon came down only if one did. The tree is bare only if it is, and so are the doors.
- **How things work:** only what the game really does.

Every lead and topic in the data says which part of the game it points at (`real`), and a line is only offered where everything it names is there. `check-dialogue` walks talks in every town and castle, at every hour, and fails on one that says something that isn't so. A new line about a new thing waits until the thing is built.

## Two ways a talk starts

**They come to you.** They have something on their mind, and they open with it: a question, a request, a complaint, a story. You must respond to that. The only choices are a few replies, until you have seen how they take it.

**You go to them.** They weren't looking for you, so they open with something light ("Hey, stranger. How are you today?", "Huh. What is it?"). The floor is yours at once.

```
they come to you:  LEAD -> your REPLY -> their REACTION -> OPEN FLOOR
                                              |
                                              +-> ANGER -> they walk off, or you get one try at an apology

you go to them:    GREETING -> OPEN FLOOR
```

Someone who walks up to you always has a lead. Nobody crosses the street to say hello and then wait.

## Replies

A reply is a whole sentence, 3 or 4 to choose from. Each pleases them, leaves them neutral, or insults them. What makes the choice worth thinking about:

1. **Listen.** The clue is often in what they just said. Tell someone looking for a silver fox that you'll watch for "the red one" and they know you weren't listening.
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

That averages 50%, but it can be learned. Trades lean toward a temperament (the smith gruff or proud, the skald boastful) without being locked to it.

### An example

> **Hedda the farmer** (kind) walks up to you. "There's a silver fox that sits by my fence every evening. Terribly good manners. I call him Bertil. Have you seen him?"
>
> - "A silver one. I'll watch for him." *(pleased: you listened, and you'll help)*
> - "I haven't seen a fox today." *(neutral)*
> - "It's a fox. You should chase it off." *(insulted)*
> - "What makes a fox well mannered?" *(pleased: she has been waiting for someone to ask)*

If you insult her: "Chase him off! He waits to be asked before he takes a fish. Do you?" Being kind, she most likely stays, and you get your one try:

> - "He waits to be asked? Then he has better manners than I do. I'm sorry." *(convincing: it uses what she just said)*
> - "I'm sorry. That was unkind." *(might do, with someone kind)*
> - "In fairness, he is a fox." *(a gamble: it would win over a jolly person)*

And the first rule holds: every farm has its own fox, in its own coat, which sits at the fence from half past five until half past nine (`render/farm-foxes.js`).

## Anger

An insult gets an angry reaction, worded differently each time. Then, by temperament, they walk off or stay long enough for one apology. You pick one of several things to say; how convincing it is for this person decides whether they calm down or leave.

An accepted apology wins back 1 of the 2 points, so an insult always costs something.

## Regard

One whole number for each person's view of you. Each player has their own, so one player's insult doesn't shut the other out. Everyone starts at 0. It is kept from -4 to +4.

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
| +3, +4 | A friend. Uses your visits to tell you things unasked, and shares secrets. |
| +1, +2 | Friendly. You may walk into their house. |
| 0 | A stranger. Civil, answers ordinary questions. |
| -1 to -3 | Dislikes you. Still points the way, but may refuse to tell you about things, says so plainly, and walks away. |
| -4 | Mortally insulted. Won't start a conversation with you or answer you, and crosses the street. |

**A refusal is a slammed door you can hear.** They insult your impudence, apologize that they've no reason to trust you, or accuse you of something silly ("You've the look of someone who waters down soup"). It is never vague, and never a lie.

**Shopkeepers never shut you out.** Whatever their regard, someone in their own shop trades with you. At -4 that is all they do, as rudely as they can.

**Nobody refuses you for being busy.** Someone who has somewhere to be warns you ("One more, then I must get on"), answers one more, and leaves with no hard feelings. Walk up to them again a moment later and they talk again.

**You can make it up.** With regard -1 to -3 the open floor also offers "I owe you an apology.", once in each talk.

**Their house.** Someone with regard 0 or lower gets angry if they find you in their home. It plays as Anger does, except that they throw you out rather than walk off. Shops and inns are exempt. In a castle, a guard who finds you in the treasury or the lord's bedchamber comes over and wants to know why, whatever their regard.

A parent whose child is missing talks to you whatever their regard.

## The open floor

**A screen holds at most 8 buttons, each one line of 40 characters or fewer.** `check-dialogue` holds both. The open floor has at most six:

| Choice | What it does |
|---|---|
| *Up to two follow-ups* | Carry on with what they just said. Whole sentences: "How did he lose the horn?" With nothing to follow up, they are questions about the person's trade, about six for each: the ones you've never asked this person come first, and one of them always pleases. |
| **Where is...** | Then a person, a building, the nearest town or a cave. In a castle: which room you are in, the way to any other, the room each person keeps to, and while a ward is shut, roughly where a runebook she can get to is. |
| **Tell me about...** | Then a topic. Only things you know of or have been told about, so the list never gives away something you haven't discovered. |
| **I have something for you...** | Opens your inventory to pick something. Closing it cancels and puts you back at the choices. |
| **Goodbye.** | |

When you have business with this person ("I bring word from Mara", "I found Finn"), it takes the first follow-up slot.

Fragments survive only here, where the first half is a real kind of question and the second half is the answer to "which one?". Two steps at most, never three.

To keep the lists tractable:

- "Tell me about..." shows the topics you heard of most recently first, with "Something else..." for the rest.
- Seeing a thing unlocks it too: walk past a strider and you may ask about striders.
- A question already answered in this talk leaves the list.

**Giving and trading are the same gesture.** You hold out a ruby. Someone who buys rubies names a price, and your replies are "Deal.", "Keep it, it's a gift." and "On second thought, no." Someone who doesn't buy them takes it as a gift. A shopkeeper in their own shop leads with "What do you need?", and your replies ask after the wares ("Do you have any pickaxes?"). A price is only ever something they say, never on a choice.

**Anything can also be handed over without a word.** Held out at a townsperson's hand or chest for 2 seconds, a thing is taken: they stop for it, reach out, thank you in the words of the gift rules above, and like you the better for it. Half the time a food is eaten on the spot, with whatever it does to them (design/33-vitals.md); held at the mouth it is always eaten. A wreath goes up on their own door if that is bare. One of a stack goes at a time, and a torch goes out. It works in the street, on the road, in their houses and in the castles, and everyone in the room sees it. It never sells a thing or settles an errand, which are talked over. What her hand lets go of only on a held drop (`drop-dial.js` `dropNeedsHold`: what a shop sells, the bow, the gun, the flint, the castle key, a lit torch) nobody takes out of it, so nothing she must hold the grip to drop is lost by standing close; it is given in a talk, "Here, this is for you", except the key, which is not given at all. Hobs and chimeskinks, which are company, are not given away. Leafkin, yetis and dreapers take things their own way (design/30-leafkin.md, "Handing them things"; design/39-caves.md §11). Code: `render/handovers.js`; gate: `check-handovers`.

## Truth

**Nobody lies, and nobody muddles a fact.** Someone who doesn't know says so. Someone who won't tell says so.

**Boasting stays, but can't be mistaken for fact.** Boasts are only about the boaster and their own past, are plainly absurd ("I wrestled a dragon once. Twice. The second time it asked for me by name."), and never touch where something is or how something works. Boastful people who give you directions give them straight.

So a friend hiding a runaway child doesn't lie about it. They say "I promised I wouldn't tell", and you have to win them over.

## How lines are written

- **Whole, hand-written lines, a handful for each moment.** What gets combined is which opening, which lead, which reactions and which follow-ups meet in one talk, plus names, places and things in slots. Sentences are not glued together from halves.
- **The bar for a line:** would a person standing in the street say it, to this person, right now? Then: does it have a joke, a feeling or a fact in it? If it has none of the three, cut it.
- **A running story becomes a lead only once it's true.** Bertil the goat became Bertil the fox, because the game has foxes.
- **Nothing ever has only one answer.** Whatever is said to you is picked from at least two lines that were true just then, and three or more for what you ask most, so asking the same thing twice never means hearing the same thing twice. `check-dialogue` fails on any moment with a single line, for any temperament. A line that is true only sometimes doesn't count toward the two when it isn't.
- **They remember what they said.** A person works through all their lines before repeating one, and a neighbour picks one you haven't heard from anybody while there is such a line.
- **The man at the castle well knows it's odd that he is always there.** It is a running joke with the player, so he brings it up before any other news (`own` in `leads.js`), and it can always be asked about. Once opened wards let him go visiting, the joke is that he can stand anywhere, and the well is still his favourite.
- **News is told once.** What one neighbour has raised with you, another raises only when they have nothing else to say.
- **A thing you can do is hinted at, never announced.** Someone wishes for it, and is glad if you ask; nobody gives you a task. "Not one door with a bit of green on it" is the hint, and the knife, the pine and the three boughs are each there for whoever asks.
- **One answer at a time.** Asked about something with steps to it, people say what they wish for first, then one thing per question. An answer never lays out the next step; it makes you want to ask.
- **A person is only ever a slot,** filled from the roster of the town you are in, never a name in the text.
- **Names match how the person looks,** children's too.
- Every line keeps its text and its id in a data file, not in code, so it can be listed, commented on and replaced.

## Voice

**In a talk with you, the words are text and the voice carries only the act and the mood** (asking for help, remembering, refusing), never a fact, so the two can't disagree. A line's id finds its clip in `book/clips.js`, where the longest matching front of the id wins, and a line with no fitting clip fails `check-dialogue` unless it is silent on purpose. An answer to a question you asked opens as an answer ("Let me see..."), and only a reply to something you told them opens with pleasure ("Ha!"). A shy or kind person has a softer clip for each stern moment. The kitchen maid's caption and the clip under it come from one function (`maidSays`), the ghost at rest whispers a farewell, and castle folk away from their post only nod. Rewording a line needs no new recording as long as its act and mood stay the same.

The recordings are `tools/voice/atoms.js` in the four human voices (`_notes/conversation-and-quests.md` §Voice says how they are made). A new batch costs well under a dollar.

## Chatter

People talking to each other are short scenes of four turns about one real subject. You only hear them: the words never show on the panel, so here the voice carries the facts too, in sentences joined from recorded pieces (`53-gossip-grammar.md`). The subjects are you and what you did, the missing child, the Yule tree, the wreaths on the doors or the lack of them, a dragon that came down, the farmer's fox, and a neighbour. A scene is an opening, an answer by temperament, a detail, and a last word, each picked from several that fit together.

Overhearing is useful: it unlocks topics to ask about, and tells you how to handle someone before you meet them.

## Who is in it

Townsfolk, castle folk and road travellers. Leafkin keep their own system until it is decided what becomes of them.

## The mock-up

`/talk-lab`, a page in the browser to click through conversations and hear them, on the real engine, the real words and the island's real towns and castles. What is changed there is changed in the game.

- **You pick a scenario or build one:** who; their temperament and what they already think of you; whether they came to you or you to them; what they have on their mind; the place, hour and weather; whether you hold a sword, are hurt, and what you carry; what you have heard of; and what is true in the town today (the tree, the doors, the missing child, a dragon).
- **"Same again"** replays a moment with other wording, to judge the variety. **"Next day"** lets a day pass, to feel a grudge fade. **"Walk up to them again"** carries on with everything remembered.
- **A curtain** shows or hides what the game wouldn't tell you: temperament, regard, why a reply landed as it did, and what in the game a line points at. Play with it closed first.
- **A comment on any line,** saved with the whole conversation so far, and which recording was heard with each line, to `_notes/dialogue-comments.json`, which Claude reads and works through.

## The sampler

`_notes/dialogue-sampler.md` lists scenes as trees, with every answer each choice could get. `node scripts/dialogue-sampler.mjs` rewrites it from the book.

## The code

`src/v2/dialogue/` has no three.js in it, so the page and the checks run the same code as the headset:

- `talk.js`: one talk, and what a player remembers. `temper.js`: temperaments and the rules of regard. `chatter.js`: two people talking to each other.
- `cast.js`: who and what is really there, for a town or a castle. It fills every slot and refuses a line whose person or thing is missing.
- `book/`: the words. `leads.js` (what people come to you with), `topics.js`, `moments.js` (greetings, anger, apologies, directions), `goods.js` (wares, gifts, prices), `errands.js` (messages and the missing child), `chatter.js` (scenes between neighbours) in the pieces of `gossip.js`, `clips.js`.
- `game.js`: the talk's hold on the running game: her pack, the day turning, errands, the save.
- `src/v2/conversations.js` runs it in the world (who comes over, who storms off, when it ends), and `ui/dialog-panel.js` draws it.

What people visibly do (come over, storm off, chatter, sit at a fence) is the same for every player in the room, except inside a town's houses, where each player's game moves the residents on its own. What they think of you, what you have heard of and the errands you took are yours, and saved.

`scripts/check-dialogue.mjs` holds the rules above. `scripts/check-talk.mjs` holds the castle directions, the errands behind the words, and the leafkin.

## What is left

- **Quests** on top, as their own project.
- **A viewer** that lists every line by person and topic, grown out of `/talk-lab`.
- A farmer or shepherd speaks of a carved pumpkin only once a player has left one in the town; nobody in the game carves any.
