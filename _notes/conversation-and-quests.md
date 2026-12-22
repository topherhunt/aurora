# Leafkin talk, voices, and quest ideas

What people say is `design/51-dialogue.md`. This covers what it stands on or leaves alone: who each person is, how leafkin talk, how a talk starts and ends in the headset, the recorded voices, and ideas for quests.

## A person is a role plus an overlay

The town casts each person: a body (one of 19 avatars, at most one per town), a trade, a home and maybe a work (`layers/trades.js` `castFolk`), so a town has about a dozen to sixteen distinct people, some with their own buildings. On top of it, a **mind** (`talk/mind.js`) is rolled from the town seed and their index, the same on every client: a name that suits the body, a household (a child belongs to one), friends, a rival, a voice, and traits each 0..1 (honesty, accuracy, chattiness, boastfulness, wariness, greed, kindness). The dialogue book reads one temperament from the traits (`dialogue/cast.js` `temperOf`); leafkin use the traits themselves.

`talk/world.js` holds what there is to talk about, as named things with places. `talk/quests.js` holds the missing child and the message, rolled per town and epoch, and the `QuestLog`; what is said about them is `dialogue/book/errands.js`.

## How a leafkin answers

`talk/speak.js` (`Conversation`), under `talk/chat.js` (`Chat`: whether they will talk, and when they stop). An answer is a claim about the real world, so you can walk out and check it. The claim passes through what they know, whether they will share it, whether it suits them to say something else, and how exact they are.

- **Distortion acts on the fact, not the sentence.** An untruth is a different claim (another place), hashed from the person, the fact and the epoch, so asking twice gets the same one and both players hear it. A muddle is rolled per ask, and a moved answer owns up ("Or no, wait...").
- **They speak a pidgin** (`talk/leafkin.js`): dropped articles, third person, a small vocabulary that grows with their trust. They turn, point and use the existing gesture clips. No wording comes twice running to one question.
- **Topics unlock topics.** What a line names goes into the saved `known` set, and a lore fact (`talk/lore.js`) lists every topic it names in `unlocks`.
- **Trust** (`trust.js`, fed or not) is an input to warmth (`talk/rapport.js`).
- **A glade she wronged** opens furious (`ctx.wronged`), the witness (`ctx.witness`) angriest, and `LK.scold` is what they shout following her.
- **Every line fits the caption's 3 rows** (`talk/caption.js`, widths from `caption-em.js`, built by `tools/talk/caption-widths.mjs`).

`speak.js` also still holds the townsfolk's side of the older system (`lore.js`, `town-news.js`, `gossip.js`, `quirks.js`, `manners.js`, `road.js`'s chips, `trade.js`'s deals). Only `check-talk.mjs` and the probes reach it.

## Voice

**The clip carries the speech act and the mood; the text carries the fact.** "Listen, I saw something" is heard while the panel says the boy went north past the tarn. A clip never names a person, place, direction or number, so voice and text can never disagree. (Neighbours' gossip is the exception: it has no text, and its clips say it all, `design/53-gossip-grammar.md`.) The engine asks for a *moment* (greet a friend, hedge, plead for someone missing, grumble about the cold); a recorded *utterance* lists every moment each of its readings serves, so "It's getting dark" read easy is an evening remark and read with dread is a worry that someone is late. In the dialogue book a line's id finds its moment (`dialogue/book/clips.js`); a leafkin's line carries its own. A moment's pool is every reading that lists it. Lines avoid generic "them": gendered forms are recorded as separate files. The inventory is `tools/voice/atoms.js`, recorded with `voice-recorder.html` into `tools/voice/work/`.

- **Leafkin have their own atoms**, voiced by the same performer and played fast (rate about 1.5 moves pitch and formants together, which reads as small). Each atom has three trust tiers: a stranger hears only their native tongue (a small fixed vocabulary: *hoola* hello, *tikka* friend, *momo* food), trust mixes in pidgin, and a friend speaks the pidgin of the text. The relationship is audible.
- **Repetition is a scheduling problem before it is a wording problem.** A shuffle bag per moment, cooldowns per speaker and per utterance within earshot, speaking on her arrival rather than while she stays, and escalation over time (a parent grows more urgent) so a repeat is story, not a loop. Clip picks are keyed by seed so both players hear the same line.
- **Packs.** Seven packs. `man` and `woman` are ElevenLabs v4 via OpenRouter (George and Alice, a `[Scottish accent]` tag and each reading's acting note; `node tools/voice/tts.mjs --yes`, about $0.20 per 100 lines, cached so a re-run only sends what is missing). `boy` (Praat `kid-from-man` over `man`) and `girl` (`woman` played 1.2x) are baked offline by `uv run tools/voice/variants.py --bake boy girl`. `leafkin` is still the recorded takes. These five are baked by `node tools/voice/pack.mjs` into `public/sounds/voice/` (one MP3 per pack, each line its own stream, indexed, and `moments.json`), gated by `check-voice.mjs`. `audio/voices.js` fetches a pack the first time anyone in it speaks and decodes a line only when it plays; leafkin speech is brightened (muffled takes; the human packs play as baked: 96 kbps with the lows lifted and the top eased, `tools/voice/speech-mp3.mjs`), only a speaker outside her walls is muffled by them (overworld chatter; residents, castle folk and ghosts share her room, ringing off a castle's stone), all of it kept near-dry (no echo, `SPEECH.air` under 1 to cut the valley reverb), and silent past 20 m. `talk/lines.js` picks the line (shuffle per moment, cooldowns, leafkin trust tiers), each person on their body's pack with their own rate and tone tilt (`mind.js` `voice`). `gossip-man` and `gossip-woman` hold the pieces of overheard gossip, cut and packed by `tools/voice/gossip.mjs` and joined in the game by `audio/stitch.js`; nothing else is spliced.

## In the headset

`src/v2/conversations.js` runs every talk, people's and leafkin's; `ui/dialog-panel.js` draws both, a list of whole sentences for people and a 4x4 grid of fragments (`talk/grid.js`) for leafkin.

- **You start it** by pointing an empty hand at someone within 3 m, indoors or out, and pulling the trigger (`talk/aim.js`), once nothing to take lies nearer along the ray; on a desktop a click does the same, and the C key hails whomever you face. They stop and turn to her, and after 1.2-1.8 s (`TALK.answer`) speak, and the panel appears below them, between you.
- **They start it** only when they have something to say: they walk up, wave, and the panel opens at once on it. A rider pulls up where it is and calls to you. Left waiting, they go back to what they were doing.
- **It ends** when you walk 4.5 m off, go indoors, say goodbye or are dismissed; their last line stays up to be read. After that they leave you be a while.
- **Holds are drawn, not simulated**: the townsfolk's greet path and the villagers' ease offsets (`net-ease.js`) pose the held one while the deterministic sim walks on underneath, so a release glides them back. A townsperson walking up to you passes through obstacles in pose-space. A road traveller's timetable is deterministic and waits for no one, so `Townsfolk._road` counts how late it runs and walks it back on at `catchUp` pace; its party walks on, and one held survives the end of its journey until let go.
- **Leafkin chatter** comes as turns from the talk state (`Villagers.turns`), voiced as short exchanges of moments (`talk/chat.js` `EXCHANGES`), softer than a reply (`SPEECH.aside`).

## Netplay

A talk is the speaker's client alone. What must agree is rolled from seeds: minds, quest setups, where the missing child is, and which two people are chatting about what. What must be shared rides the room: someone walking up to a player, or storming off.

## Quest ideas

Each one names the want it creates and the conversational skill it exercises.

1. **The missing child.** A parent hails you in distress. Sometimes they give a direction and a landmark, sometimes only a name and you must ask around. Where the child really is gets rolled:
   - *Left with travellers on a road*: journeys are real, so whoever was at the fire when they left can name the road.
   - *Hiding in a friend's house*: the friend says they promised not to tell, until you win them over.
   - *Wandered into the wild*: lost near a landmark at a bearing and distance; you lead them home with Follow me.
   - *Taken in by leafkin*: the humans call it a fairy story, a boaster claims to have seen the hollow, and a leafkin has the child's cap.

   *Tests: cross-checking witnesses.*
2. **The message.** "Tell my sister in Brackwater the debt is forgiven, but not where her husband can hear." Later she asks what was said and you choose among near-misses. Variant: "Find out what the smith charges for a blade, without him knowing I asked." *Tests: memory and discretion.*
3. **Go and look.** "Is the old bridge at Ostry still standing? Is there snow on Gray Peak yet?" You go, you report. They act on your report; a wrong or false one comes back to bite you. *Tests: observation.*
4. **Lore, true or tall.** How to lead a deer (carrot), a fox (an egg), frogs (a butterfly); yetis love flowers. The information is the reward, and boasters tell an absurd version. *Tests: listening.*
5. **Wants and trades.** The woodcutter's axe head, the shepherd's strayed sheep, the potion master's three red caps, eggs, carrots, fish. Favours build debt; debt unlocks the smith's sword and the potion master's flare gun. *Tests: barter and reading needs.*
6. **Follow me.** Show a sceptic the leafkin hollow (it changes what they believe and what they spread); bring a lost traveller to safety past a wild strider; tempt the greedy with riches, *Tests: trust and route-finding.*
7. **Whodunit.** Two neighbours blame each other for missing chickens; it was a fox. You find the feathers and tracks and settle it, and whoever you side with remembers. *Tests: evidence over testimony.*
8. **Gossip spreads.** Two folk who stop to talk pass facts between them (the existing talk state becomes the transfer). What you tell one person reaches the town in a chapter or two: your good deeds, the secret you were trusted with. A town's opinion of you is the sum of what you have done. *Tests: the long game.*
9. **Humans and leafkin.** Humans think leafkin a myth or a pest; leafkin need something only a town has. A larger arc pieced together from both sides.
10. **The pet.** Someone always dreamed of a pet deer (or fox, or frogs); lead one into their fenced yard and close the gate. Ties to lore (4) for how to lead each animal.
11. **Courtship and rivalry.** Carry gifts between two shy people; a rival asks you to sabotage. Choosing sides costs disposition somewhere.
12. **The achievement ladder.** Big unlocks (a sword, the flare gun, a cartographer's map drawn only from what you describe accurately, entry to the yeti village) each need several strands above.

## Open

- Can a quest fail for good (the child lost for this epoch), or does it wait for you?
