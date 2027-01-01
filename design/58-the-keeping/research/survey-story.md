# Aurora: what an authored campaign can stand on

All paths are under `/Users/topher/Sites/personal/aurora-game/`. Read-only survey of the code; nothing was run in the game.

## 0. The short version

- There is no authored person, no scene, no story fact and no story graph. Dialogue is a book of leads and topics applied to rolled people.
- The line, reply, temper, regard, panel and voice-clip machinery is reusable as it stands. The smallest addition is an "authored talk" entry that `Talk.open()` checks early, plus a small facts module.
- Durable shared state exists (lasting store), but story facts are the entries it evicts first, and the room is deleted when empty, so the player's save is the only real persistence.
- Every player who opens the game without `?room=` joins the same room (`src/v2/main.js:4798`), cap 8 (`server/src/main.js:9`). A shared-story design has to deal with strangers.
- There is no actor outside the town, castle, road and creature layers. A scene with a person anywhere else needs one built.

## 1. Authored conversation

### What exists

- `Talk` (`src/v2/dialogue/talk.js:177`) is a three-free conversation engine over a `scene`, a per-player `mem`, a `Cast` and a `bag`. World facts arrive as `scene.world` (documented at `talk.js:170`).
- Opening priority (`talk.js:284-306`): home intrusion, missing child, shop only, errand, then (if they approached) avoid, grudge, `scene.lead ?? chooseLead()`, then shut or greet.
- A lead record (`src/v2/dialogue/book/leads.js:1-4`) is the closest thing to a node: `say` per temper with `any` as fallback, up to four `replies`, each with `land` per temper (`talk.js:16`: `map[temper] ?? map.any`), `good`/`flat`/`bad` answers and `then` follow-ups. Conditions are JS closures (`when(c)`), not data.
- `Talk.replies` always keeps one safe and one insulting reply (`talk.js:359-363`). An authored node must not go through that shuffle and slice.
- Every reply calls `scene.did('<lead>.<reply>')` (`talk.js:262`, `talk.js:374`). This is the natural hook for effects.
- Items: `Pocket` (`talk.js:27`) and `hands(take, give)` move inventory; the player can offer an item (`hand(i)`, `talk.js:665`). An NPC cannot demand a specific item except through an errand or lead.
- Errands (`src/v2/dialogue/book/errands.js`, `errandOf` at `talk.js:309-313`) already do "your four ways of saying it, one is right".
- Regard runs -4..4 per person per player (`src/v2/dialogue/temper.js:14`).
- Identity is positional: mind ids are `${town.id}:${i}`, with names, tempers and bodies rolled from the seed (`src/v2/talk/mind.js:87`, `src/v2/dialogue/cast.js:73`). "Halla" does not exist and cannot be named without an override table keyed by town and index, with the body choosing the voice pack (`mind.js:30-41`). Note that `SAVE_TOWNS` (`src/v2/saves.js:15`) marks layout changes that break these positional keys; a new town layout would move Halla.
- Voice: `clipFor(id, text, temper)` (`src/v2/dialogue/book/clips.js:65`) maps line ids to moments and throws on an unmapped id (`clips.js:60`). `LinePicker.pick(..., { only })` (`src/v2/talk/lines.js:89-93`) can pin an exact utterance.
- Precedent for authored text with a hand-picked moment: the armed-in-town lines (`src/v2/talk/armed.js:81-100`) return `{ text, moment }`.
- Leafkin run on a different engine (`talk/chat.js`, see `conversations.js:667`), so the format below is for humans only. An authored leafkin needs its own path.

### Smallest extension

1. `src/v2/story/people.js`: fixed people `{ id, town, index, name, temper, voiceOnly }`, applied over the cast.
2. `src/v2/story/talks/<person>.js`: nodes as data, three-free.
3. In `Talk.open()`, before the sword and lead checks (and decide where relative to home intrusion): `if (scene.story) return this.node(scene.story.entry)`. `node` filters by condition, shows replies in written order with no shuffle, runs effects.
4. `clipFor` accepts a node's own `moment` instead of deriving one from the id.
5. A `facts` object `{ has(k), set(k) }` passed in `scene`, backed by lasting (section 5).

Five story states are not five trees: give the person an ordered list of entries, first condition that holds wins.

### Proposed format

```js
export default { who: 'halla', enter: [
  { if: ['ferry.sunk'], node: 'wreck' }, { if: ['met.halla', '!ferry.sunk'], node: 'again' }, { node: 'first' } ],
nodes: {
  first: { say: { any: 'Nobody crosses today. The rope is cut.', jolly: 'No crossing! Somebody fancied my rope.' }, moment: 'refuse.wary', do: ['set met.halla'],
    replies: [
      { say: 'Who cut it?', land: { any: 0, kind: 1 }, to: 'cut' },
      { say: 'Row me over anyway.', land: { any: -1, boastful: 1 }, answer: { text: 'And drown us both? No.', moment: 'refuse.wary' }, to: 'end' },
      { say: 'Here is rope.', if: ['carries rope'], take: 'rope', do: ['set ferry.mended', 'regard +1'], to: 'mended' },
    ] },
  cut: { say: 'Bring me rope from the chandler, and I may remember a face.', moment: 'needs.yes',
    replies: [{ say: 'I will.', land: { any: 1 }, do: ['set halla.asked'], to: 'end' }] },
  mended: { say: 'Well. Get in.', moment: 'give.polite', do: ['give coin 3', 'scene ferry.crossing'], to: 'end' },
} }
```

Conditions: fact names with `!`, plus `carries <item>`, `regard>=N`, `hour`, `together`. Effects: `set`, `give` (to the player), `regard`, `scene`; a reply's `take:` is the demanded item. Facts are only set, never unset, so "five states" are later facts masking earlier ones.

A `check-story` gate (planned in `design/54-the-game/02-systems.md:20`) should walk this data: reachability, no fact needed before it can be set, every node fits the panel (`src/v2/talk/caption.js:8,38-41`: three rows of 747 px), every moment exists in every pack the person can use. `MAX_CHOICES` is 6 (`talk.js:14`).

### Two players present

Talk is client-local: each client runs its own `Talk`, holds the person turned to its own player (`townsfolk.js:1693`), and tells the others with a `ts:h` anchor (`townsfolk.js:1996`). A peer's anchor is ignored if this client's own talk holds the person (`townsfolk.js:2021`). So two players can each talk to Halla at once and each sees her face them. Regard, grudges and memory are per player. Only facts should be shared, and any node must tolerate a fact becoming true while its replies are on screen (recheck conditions at reply time). The partner does not see the text; if they should, that is the caption work in section 3 plus sending the node id (the anchor format cannot carry strings).

## 2. Voices

### What exists

- Human packs man, woman, boy, girl: 388 utterances, 414 recorded takes each, filed under 187 moments (`public/sounds/voice/*.json`, `moments.json`). Source list: `tools/voice/atoms.js:10` (moments), `:206` (utterances).
- Leafkin: 85 clips under 22 moments, in three comprehension tiers (`atoms.js:647-650`).
- Gossip: 203 stitched pieces each for man and woman only; no child gossip pack.
- Utterances never name a person, place or number, so they already are "sound bites with the text saying the rest". Each moment carries one of five moods: neutral, warm, cold, distress, angry.
- `atoms.js:742` already names an "Elder" recording take; I found no pack built from it.
- Children are pitched 1.2x over their packs (`lines.js`, `CHILD_RATE`). No voice past 20 m (`_notes/conversation-and-quests.md`).

### The 187 human moments, grouped

| Group | Count | Moments |
|---|---|---|
| Openers and closers | 17 | greet (stranger, friend, cold, curt, shop, morning, evening), pass.nod, bye (warm, curt), hail.attention, home (welcome, intrude), small (ask, reply), needs (yes, no) |
| Answers and refusals | 15 | answer (sure, hedge, unknown, boast, again, nervous, muse, self, refer, spent, none), refuse (wary, price), tell (believe, caught) |
| Trade and gifts | 6 | trade (want, offer, done, short), give (thanks, polite) |
| Errands, missing, witness | 12 | missing (plea, child, worry, late, found, reunion, sympathy), errand (ask, recall, true, garbled), witness.lead |
| Talk and gossip | 13 | talk (self, home, town), gossip (lead, react), social (agree, welcome, ack, comfort, cut, disagree, curious, surprise) |
| World and mood | 18 | observe (dusk, marvel), weather (cold, fine, foul), sky.aurora, mood (bored, busy, tired, hungry, content), worry (general, winter, beast, leafkin), fear (uneasy, danger), react.animal |
| Non-verbal | 7 | nv (laugh, sigh, think, cough, effort, cold, yawn) |
| Castle | 14 | halt, guard, watch, watch.night, lord, steward, cook, maid, maid.wards, maid.glad, servant, road, ghost, ghost.rest |
| Conversation acts (`say.*`) | 85 | greet and variants, raise, secret, alarm, hurt, dragon, tale, riddle, wonder, visitor, halt, trespass, caught, grudge, missing, worried, pleased, flat, insulted, wait, exit, thrown, shut, forgive, refuse, untrusted, sword, tell, easy, where, here, refer, dunno, warn, leave, bye, thanks, oddgift, deals, shop, price, sold, short (with soft/curt/warm/cold variants) |

Existing non-speech SFX that help: human screams, `npc-fight-yell-*`, `npc-yield-*`, `npc-mercy-*`, `npc-leafkin-chanting`, `ghost-whisper`. Yeti have no voice of their own: they use a slowed man's scream and leafkin scream/squeal (`src/v2/render/giants.js:78,585-586,659`).

### Missing for an epic, combat-heavy story

There is little: a `say.warn`, `say.alarm`, `fear.danger` and a handful of ghost whispers. Suggested new moments (about 60 for humans; at 3 to 5 utterances each that is 180 to 300 more, on top of 388):

- Battle: `battle.order.advance`, `.hold`, `.fallback`, `.loose`, `.look`, `battle.rally`, `battle.cry`, `battle.warn.behind`, `battle.help`, `battle.victory`, `battle.rout`, `battle.fallen` (a comrade down).
- Pain and dying: `pain.light`, `pain.heavy`, `pain.dying`, `effort.heave`, `breath.spent`, `last.words`.
- Dread and fear: `dread.low`, `dread.realise`, `terror`, `hush`, `flee`.
- Grief: `grief.sob`, `grief.numb`, `grief.keen`, `mourn.farewell`, `guilt`.
- Awe: `awe.hushed`, `awe.joy`, `disbelief`.
- Command and rank: `command.calm`, `command.harsh`, `decree`, `summon`, `dismiss`, `obey`.
- Oath and faith: `oath.swear`, `oath.accept`, `prayer.plea`, `prayer.thanks`, `blessing`, `curse`.
- Conflict: `taunt`, `threat.quiet`, `threat.loud`, `defy`, `rage`, `contempt`, `beg`, `accuse`, `betray.hurt`, `betray.cold`, `confess`, `lie.smooth`, `resolve`, `hope.small`, `tender`.
- Old ghostly speech: a separate pack (formal, slow, not just the five whispers): `ghost.warn`, `.command`, `.lament`, `.rage`, `.release`.
- Yeti or giant: a non-verbal pack: `greet`, `warn`, `rage`, `pain`, `grief`, `calm`, `call.far`.
- Chant: `chant.war`, `chant.rite`, `chant.mourn` (loops for a group; the current player fires one line from one mouth).

A 200 to 400 vocabulary is already met by count for everyday life; the gap is register, not quantity. Each new utterance is recorded per adult pack and derived for children, so decide which tones children need.

## 3. Overhearing and captions

- `overhear()` (`src/v2/dialogue/chatter.js`) already returns four turns with text, for pairs only. `conversations._overheard` (`src/v2/conversations.js:485-501`) plays only the sound: "It is sound alone, never on the panel", and within `TALK.overhearM` 8 m (`:50`) the listener learns what it names. The words match across clients except for what that player alone gave them to gossip of.
- Showing words is cheap for one player: `conversations.say(name, text, at)` (`:371-375`) puts a line on the panel with no conversation. Limits: one panel, it is a no-op while a chat is open, and the next caller replaces it.
- For an authored two-person scene: make each caption a pure function of (room wall time minus scene start). Every client within earshot (say 8 to 12 m, the player's own distance test) shows it itself, so bystanders need no wire traffic beyond the start fact. Drive the voice from the same beat with an `only` utterance so both hear the same take. `LinePicker` keeps per-client repetition memory, so without `only` takes can differ.
- What is new: a speaker-anchored caption that does not steal the talk panel (or a rule that talk wins), and alternating `place()` between two heads (`src/v2/ui/dialog-panel.js:188`).
- `haunt()` (`conversations.js:340`) is the precedent for a bodiless speaker using panel plus bark.

## 4. Cutscenes

### What can be scripted today

| Ability | Townsfolk | Castle folk | Road travellers | Creatures |
|---|---|---|---|---|
| Stop and face | `hold` (`townsfolk.js:1693`) | `hold` (`castle-folk.js:746`) | as townsfolk | per layer, mostly none |
| Walk to a point | `greet.spot` (used by `heaveAt`, `:1771-1776`), steps at `:2317-2335`, no pathfinding | `_walk` straight line (`castle-folk.js:731`) | follow their road polyline | per layer |
| Come to the player | `approach` (`:1721`) | `approach` (`:843`), same level and chamber only | as townsfolk | no |
| Play a clip | `gesture` (`:1711`, must be held), clips at `:173` | `gesture` (`:849`, throws if the mesh lacks it) | as townsfolk | per layer |
| Run off | `storm` (`:1730`) | `storm` (`:762`) | as townsfolk | per layer |
| Vanish | `setMissing` (`:1687`) | none found | not checked | none general |
| Hold a prop | work props on roles; `render/handovers.js` player to person only | torches | none | skeletons carry |
| Hand a prop to the player | no | gifts appear in the world (`gifts`, `castle-folk.js:375`) | no | no |

New arm-only clips can be made in code (`src/v2/render/arm-clips.js:8-15`). Kneeling, lying or embracing need real animation; `fall`/`fallen`/`rise` exist (`townsfolk.js:173`). Journeys are a pure function of seed (`src/v2/render/journeys.js:63,125`); a scripted departure would need injecting into that list.

Layer limits: townsfolk exist only within 250 to 330 m of the viewer (`townsfolk.js:107`), in their own town's sim; `_pose` (`townsfolk.js:2298`) lets a brawl, a dragon flee, a hand pose or feeding override whatever a scene asked.

### Smallest scene player

```
scene = { id, actors: { halla: {person:'masestrand:4'}, rider: {free:'man-3'} }, beats: [ {t, who, do, ...} ] }
start = the lasting fact q:<play>.sc.<id> ; elapsed = (roomWallMs - stamp) / 1000
```

Use the lasting stamp (relay wall ms, `src/v2/main.js:951`), not `clock.seconds`: that counts from the room's creation (`src/clock.js:733-740`), restarts when an emptied room is remade and jumps on sleep. `Lasting.set` re-stamps on every set (`src/v2/lasting.js:50-53`), so set the start once, if absent.

| Beat | Needs from existing code | Missing |
|---|---|---|
| `say {moment, only, text}` | LinePicker, panel, bark (`conversations.js:364-375`) | caption policy |
| `walk {from, to, t0, t1}` | walk clip | position as `lerp(t)` along authored waypoints; current walking is integrated and collision-pushed, so it cannot be sought |
| `face {toward}` | hold + toward | nothing |
| `clip {name}` | gesture | seek into a clip part way |
| `prop {hold/drop/give}` | CARRIERS attach in handovers, skeleton carry | NPC-held arbitrary item, NPC-to-player give |
| `leave` / `appear` | setMissing | per-actor show/hide outside town layers |
| `run` | storm, but it is undirected | directed path |
| `fact {set}` | lasting.set | nothing |
| `wait {for: 'near'|fact}` | none | makes it no longer a pure function of time; record the trigger as its own stamped fact |

The key gap is a free actor: an own skinned puppet (meshes and `loadWear` in `src/v2/render/people.js`, `townsfolk.js:10`), positioned by the scene player, owned by no town. Build that and make every scene use it, including for residents: hide the resident (`setMissing`-style) while their stand-in acts, and put them back after. This sidesteps live radius, sim drift and the override chain, and covers ferries, camps and wilderness.

### What breaks

- Player walks off: beats run on. Nothing must depend on them watching; apply every fact effect from elapsed time on load, and let the person repeat the gist afterwards.
- Player attacks an actor: a resident flees, fights or falls (`src/v2/render/brawls.js:17,82`: guards fight, others run; three hits fells, then they get up), overriding the scene. The free actor is immune unless brawls learns it. Decide: story actors cannot be struck.
- Joins half way: seek to elapsed. Works for walks and captions; needs clip seeking, and must not replay one-shot sounds.
- Two players start it at once: last writer's stamp wins, so the scene may jump by a fraction of a second.
- Offline or lone player saves and returns next week: elapsed is huge, so every effect must be idempotent and "done" derivable.
- A menu or a sleep does not pause the room. No camera control, so place scenes where the player already looks (they were just talking, or heard a shout).

## 5. Story state

### Where facts can live

| Store | Scope | Limits | Survives |
|---|---|---|---|
| Talk memory (`mem`, saved as `talk`, `main.js:1058`) | per player | per-person records | save; reset by New Game (`main.js:1281`) |
| Lasting (`src/v2/lasting.js`) | room, mirrored per client | id `x:` plus 40 chars of `[0-9a-z_.-]` (`:11`), data 64 items and 640 chars of JSON (`:9-10`), 16 per message (`:8`); server 4096 entries, 48 per snapshot (`server/src/main.js:496-500`) | save (`:89-92`, all but g,f,h,p) |
| Loot ledger (`src/v2/loot.js`) | room + save | last 100 places only, then "an evicted place regrows" (`loot.js:3,6,35`) | save |
| Relay room | room | `rooms.delete` when the last client leaves (`server/src/main.js:760`) | nothing |

Relay rules: newer stamp wins, ties go to the larger JSON; on overflow the entry longest unchanged is dropped (`server/src/main.js:508-516`). An identical resend does not refresh, so set-once facts age out first, behind every tree chopped since. The cap is shared with all trees, ornaments, sleighs and hives.

Saving is manual or by sleeping (`main.js:1076-1078,1416,1902`); I found no autosave. Applying a save merges its lasting entries into the room and resends them (`main.js:1108-1109`). New Game does not clear lasting or loot (`main.js:950,1267-1290`). A world bump (`SAVE_WORLD`, `saves.js:13,25-33`) empties `lasting` and `loot` in old saves.

### Smallest robust design

1. Facts are lasting entries `q:<play>.<fact>`, `play` a short random id (keep `play` plus fact within 40 chars, no colons). Value: `[]` or `[choice]`. Set only if absent.
2. A separate localStorage record `{play, facts}` written the instant a fact is set or received. On join, merge it back. This is what makes a solo story survive an emptied room and a closed tab.
3. Server: exempt `q:` from eviction (or hold story entries in their own map with their own cap). No other server change; the relay need not know kinds.
4. A room shows one `play`. Namespace the room (a party code), because otherwise the default room holds every stranger's playthrough. A room holding several `play` ids is harmless to storage but means two stories in one visible world; whoever joins chooses.
5. All derived state (who is where, what is burned) is computed from facts, never stored.
6. Migrations keep `q:` through world bumps.
7. Exclusive branches: do not model them as two facts. One key per decision, `q:<play>.d.ferry = ["burn"]`; concurrent choices then resolve by stamp to one answer on all clients. A client may briefly see its own choice before losing it.

A late joiner gets everything through `lastingFor` (`server/src/main.js:520`), 48 per snapshot, so a few hundred facts arrive within a few snapshots. Scene code must not treat "not yet received" as "never happened" in the first second (do not start opening scenes until the backlog is in).

### Is 02-systems.md section 2 still right?

Mostly yes: set-once facts, derive everything, `q:` free, playthrough id, separate record, eviction exemption, fix the missing child first. Corrections and additions:

- "Set once and never unset" does not give "first wins": the relay is last-writer-wins by stamp. Use rule 7 for choices.
- Playthrough id alone does not solve strangers in the default room; the room needs a code.
- The 40-character id limit and shared 4096 cap are not mentioned; keep fact names short.
- World bumps wipe lasting from saves; the migration has to spare `q:`.
- Anything durable it hangs on the loot ledger (castle wards, dungeon unlock) is only as durable as the last 100 looted places. Story-relevant doors and wards need a `q:` fact too.

## 6. World change

### What already changes

| Change | Held in | Durable? |
|---|---|---|
| Felled and raised trees, town ornaments, sleighs, wreaths, kettles | lasting (`src/v2/christmas.js:134-136`) | yes, within save, room and cap limits; overworld only |
| Castle wards opened, dungeon unlocked | loot ledger (`main.js:3692,3788-3793`) | last 100 places; live-propagated |
| Castle household re-peopled by wards cleared | derived from wards (`castle-folk.js:110-125`, `talk/castle.js:16`) | as durable as the wards |
| Dead dragon | session memory; hurt anchors expire after a 10 min chapter (`render/dragons.js:290`, `server/src/main.js:669`) | no: back after reload or for a later joiner |
| Missing child | per-player quest log and half-hour epoch (`talk/quests.js:9`, `conversations.js:314-318`) | no, and not shared: one player's found child is still hidden for the other |
| Beaten townsperson | brawl record | no: gets up; nobody dies |
| Town decorations' effect on talk | `_worldAt` (`conversations.js:228-235`) | derived, good model to copy |
| Beacon | only labyrinth gate beacons, part of the layout (`layers/labyrinths.js:55`) | static |

### Mechanism for story changes

One three-free `story/world.js`: `stateOf(facts) -> { missing:Set, moved:Map, dead:Set, burned:Set<town>, lit:Set<beacon>, castle:Map }`, recomputed on `lasting.on('q', ...)` (`lasting.js:31`), with each layer reading it:

- Person dead or gone: `townsfolk.setMissing(keys)` already works live. `_hide` (`conversations.js:314`) overwrites the whole set, so merge story keys there. Check journeys, indoor residents, gossip and quest rolls so none of them still speaks of or shows the person.
- Person moved: hide the resident, stand a free actor at the new place.
- Castle re-peopled: drive the household from a fact as well as wards. Castle folk have no hide-one call today.
- Town burned: the biggest item. Buildings are baked into the town layer and nothing swaps them. Cheapest: an instanced decal of char, smoke and fire props over unchanged geometry, plus fewer people (setMissing) and new lines; a true ruin needs a second building set.
- Beacon lit: a prop plus a flame (`render/fire.js`) keyed on a fact. Easy. A lit fire seen from far must be a card in the shared pool (project draw rules).
- Dead dragon: a `q:` fact that the dragon layer reads before birth. Easy and needed if any quest kills one.
- Everyone, for good: the fact plus the eviction exemption plus the separate record. Nothing else.

## 7. Not verified

- Nothing was run: no game, no two clients, no checks, no build.
- Whether road travellers and indoor residents respect `setMissing`.
- Whether any pack or take besides those listed exists outside `public/sounds/voice`.
- Per-creature scripting (wildlife, dragons, yeti) beyond the points cited.
- The cost of a free skinned actor on the Quest 2.
- Line numbers are as of commit 3b3dc1d.
