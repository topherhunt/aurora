# Talk, quests, saves and netplay: what exists and what a main story needs

Paths are relative to the repo root, and `v2/` is `src/v2/`. Claims cite file:line as read on 2026-12-22. "Confirmed" means read in code; nothing was run in the game or with two clients.

## Headlines

- The missing child that "walks around town" has one historical cause, already fixed, and several live ones. The biggest live ones: "found" is private to each player, a returned child vanishes again at the next quest epoch, and every child on the island is the same mesh, with repeated names.
- Today's dialogue is a book of lines applied to rolled people. There is no fixed named character, no story graph and no story state.
- Story progress should be a shared, grow-only set of completed step facts in the relay's lasting store. It needs no server change.
- The relay forgets a room when the last player leaves. Persistence is each player's own save plus resending on join.

## 0. The missing child bug

### 0.1 How the child is chosen
- `missingChild(world, townIndex, epoch)` (v2/talk/quests.js:86) returns null only if the town has no hideout or no child with an adult in the household. It picks by `hash32(seed, SALT, townIndex, epoch)`, prefers boys, and takes the first adult in the household as parent. Id `child:<town.id>:<epoch>`.
- `questsFor` rolls one for every town every epoch (quests.js:186-192). There is no probability gate (messages have one, quests.js:128). So every eligible town always has a missing child.
- An epoch is 1800 s of room clock.
- A town holds at most one child: there is one child body, `child-villager-2`, and at most one of each body per town (v2/layers/trades.js:1-34). So a second child in the same town cannot be mistaken for the lost one.
- Across towns it can. Running the shipped seed's 15 towns: every town has one child, all male, all the same mesh and skin (`human-male-a`, trades.js:21), and names repeat: Hakon in Graydale, Hawdale and Grayholt; Finn in Fenngarth, Wolfby and Ravenmere; Bjarni in Elderwater and Ostholt. Graydale and Grayholt are about 800 m apart. A player told "Hakon is missing" in one can see an identical Hakon in the other.

### 0.2 Who draws or simulates that child, and whether they check

| Place | Checks "lost"? | Where |
|---|---|---|
| Street townsfolk draw | yes | v2/render/townsfolk.js:1468 sets `c.missing`, :1548 releases the puppet |
| Chatter between townsfolk | yes | townsfolk.js:1644 |
| Sheets at night (from `townsfolk.shown`) | yes, excluded because never drawn | townsfolk.js:1592, v2/main.js:10008 |
| House residents | yes | main.js:5649-5653 |
| Christmas folk | yes | v2/christmas.js:687 |
| Talk targets and "where is X" | yes | v2/conversations.js:408, :215 |
| Road travellers and guests | not needed: children never travel (v2/render/journeys.js:18 `child: 0`) | |
| Castle folk | no child bodies (grep of v2/render/castle-folk.js) | |
| Boy at the hideout | a separate puppet, shown while the quest is in `lost()` | v2/render/skeletons.js ~627-665 |

`setMissing` is fed from `lost()` (conversations.js:297-313, :437), which reads this player's own quest log. After `found()`, the child reappears in town at once while the hideout puppet still waves for 5 s: a brief visible duplicate.

### 0.3 What happens in time
- **Before found, epoch changes, not accepted.** A new quest for the same town with a new id. The child (the same one, since there is only one) stays missing. Witnesses and hideout data are re-derived.
- **Accepted, epoch changes.** `_refresh` (conversations.js:282-295) re-inserts the logged quest into the live set, then `pruneQuests` (v2/dialogue/game.js:115-121) deletes a past-epoch child quest in state `accepted` from the log. It survives in the live set for that one epoch only; at the next change it is gone and a fresh one is rolled. The player's accepted quest silently leaves their log. This contradicts the comment on `_refresh` and the intent of commit e466cc4.
- **Found and thanked (`done`), epoch changes.** A new quest `child:<town>:<N+1>` with no state: **the child you just brought home vanishes again**, and the parent asks for him as if nothing happened. Confirmed.
- **Save and load.** Quests are saved and loaded (game.js:124, :130). Epochs come from the room clock, which starts at 0 for a new room (server/src/main.js:198) and offline (src/clock.js:715-734). So epoch numbers repeat. A saved `done` or `found` entry can carry the same id as a freshly rolled quest and pre-resolve it; `QuestLog.accept` ignores an existing id (quests.js:201). Confirmed by reading; not reproduced.
- **Mid-session reload of the log.** `Conversations.epoch` is never reset (only set at conversations.js:120, :286), so a log reloaded within the same epoch is not re-merged into the live set until the next change. Possible, minor.
- **Out of range and back.** `missing` is re-applied from the set whenever a puppet entry is made (townsfolk.js:1468). No leak found.
- **Before the world is ready.** Hideouts are null until seated (v2/talk/world.js:35-47) and `Conversations` is built late in load (main.js:7562-7567). Before then there is no quest and no hiding, and also no talk, so no words can disagree.

### 0.4 Two players in one room
`found` is per player: it lives in each player's quest log and is never sent. After A brings Finn home, A sees him in the square; B is still told he is missing, does not see him in the square, and can find him at the hideout. Two people standing side by side see different worlds. Confirmed in code. This breaks the project's own rule that anything that moves looks the same to everyone (AGENTS.md "Netplay"). The townsfolk anchors that sync holds and storms (main.js:7356) do not carry `missing`.

### 0.5 Causes, sorted
**Already fixed**
- Before commit e466cc4 (2026-10-28) nothing removed the child from town at all: the quest engine dates from fcb0ad2 (2026-10-05) and `setMissing` did not exist until e466cc4. This is very likely what the player and sibling saw. Fixed for a single player within one epoch. The dialogue book (1dbe453, 2026-12-21) did not itself fix or cause it.

**Confirmed live**
1. Per-player `found` (0.4).
2. Returned child vanishes again next epoch (0.3).
3. Accepted quest pruned at epoch change (0.3).
4. Repeating epoch ids against a saved log (0.3).
5. Identical child mesh in every town, repeated names (0.1). Not a logic bug, but it reads exactly as one.
6. Every town always has a missing child, so the claim is cheap and repeated, which itself damages belief.

**Possible**
- Stale words: overheard chatter computes its world flags once per pair and caches them (conversations.js ~482), and an open talk's scene is fixed at talk start, so a line can lag a found or an epoch change by one conversation.
- Lines say he went "this morning" (v2/dialogue/book/leads.js:483-497, topics.js ABOUT_CHILD) even after many epochs.
- The `home` line "You'll see him in the square" (book/topics.js, ABOUT_CHILD) may be untrue when he is indoors or asleep.

### 0.6 Would the checks catch it? No
- scripts/check-dialogue.mjs:134 only asserts that no line says "missing" when the scene's flag says nobody is. The flag is a fixture; it is never compared with the sim or a second client.
- scripts/check-talk.mjs covers selection (:165-192 region) on the older engine. It does not exercise drawing, epoch pruning, re-vanishing, save/load or two players.
- scripts/check-town-talk.mjs has no reference to missing, lost, child or quests.

### 0.7 Fix shape
- Make "who is missing" and "he is home" shared room facts (lasting entries), not per-player log state. The log keeps only "I accepted" and "I was thanked".
- Drop epoch ids for this quest. One disappearance per island story, or a `generation` that only advances after a shared "home" fact and a long cooldown.
- At most one child missing on the island at a time.
- Give the story child a unique name and a visible marker (tint, a red scarf or hat) that no other child has.
- Add a check that runs the sim: for every line that asserts a fact about a person, assert the sim agrees; and a two-log test in which one finds him.
- Hide the hideout puppet and show the town one in one step (walk him home, or fade).

### 0.8 Other places words and world can disagree
| Item | Disagreement | Between players? |
|---|---|---|
| Castle wards, opened door, dungeon key | Stored in the loot ledger, which keeps only 100 places; an evicted place resets (v2/loot.js:6, :35). An opened ward can close again | shared, but can revert |
| Ward gifts | First taker wins for the room; the second player hears of a gift that is gone (inferred) | yes |
| Message errands | Offer and state are per player; the recipient reacts to one player only. 'Word' errands change nothing in the world | yes |
| Castle ghost errand | Per player, never expires | yes |
| Epoch id collision | Applies to `msg:<town>:<epoch>` too | n/a |
| Dragon and Strider talk | Sightings are local (v2/dialogue/game.js:141-155), so neighbours mention a dragon for one player only | yes |
| Which lead a person offers | Talk seed uses Math.random per talk (conversations.js:265) | yes, by design, but two players compare notes |
| Stilled drums, skeleton friends | Saved locally; sync not verified | likely |
| "This morning" and similar time claims | False after the first epoch | no |
| Town news mentioning "the children" (v2/talk/town-news.js:61-63, older engine) | A town has one child | no |
| Yule tree | Derived from shared lasting; consistent | no |
| Trust and wrongs | Shared through trust.js | no |

## 1. Dialogue engine

Two engines. Humans use the new book (v2/dialogue/**, three-free). Leafkin use the older v2/talk/chat.js over talk/speak.js.

**A line** is a string, or `{ say, when(scene) }`, grouped by temper: `any, proud, gruff, shy, boastful, kind, jolly` (temper.js:4-14). Ids are positional, `<path>.<key>.<i>` (talk.js:110-111), so reordering lines changes ids.

**A lead** (something a person raises; book/leads.js, 29 of them):
```js
missing: { title: 'The child is missing', who: ['parent'], first: true, when: (s) => s.world.missing,
  real: { file: 'src/v2/talk/quests.js', what: 'a child of this town, really gone, ...' },
  say: { gruff: ["My boy's gone. {child}. Went toward {hide.place}. You see him?"], ... },
  replies: [ { id: 'go', say: "I'll go and look for him now.", land: { any: 1 }, praise: 'offered/weeone', good: [...], then: ['light', 'like'] }, ... ],
  follow: { ... } }
```
`real` is a promise, per lead, that names the code making the claim true. It is a good hook for a check.

**A topic** (something she can ask; book/topics.js):
```js
yule: { ask: 'the Yule tree', words: /yule|\btree in the square/i, expert: 'inn',
  real: { file: 'src/v2/talk/yule.js', what: 'the tree quest and its three stages' },
  byWorld: (w) => w.tree, say: { none: {...}, bare: {...}, grand: {...} } }
```

**A reply** carries `land` (liked or disliked, per temper), `good/flat/bad` answers, `praise`, `grudge`, `gossip`, `sorry`, `settles`, `leave`, `then` (follow-ups). **A reaction** is the engine applying it: talk.js:372-399 (`reply`, `please`, `insult`), moving regard and recording grudges.

**An errand** is a pair: a book entry (book/errands.js, `askword`: "Are you ever in {to.town}? I've word for {to}. {to.He}'s {bond}. It's only this: '{words}'", reply `{ id: 'yes', say: "I'll tell {to}, word for word." }`) and hand-written wiring in `errandFor` (dialogue/game.js:87-112) that picks which errand applies and what each reply id does to the log.

**Conditions and slots.** `when` closures read the scene (world flags, temper, place, hour, regard). Slots (`{child}`, `{child.He}`, `{to.town}`, `{hide.place}`, `{who}`) come from the Cast (dialogue/cast.js:141-234); `cast.can` (talk.js:111) drops lines whose slots cannot be filled. `open()` priority is at talk.js:282-303. Memory per player: `{ regard, met, used, leads, grudges, deeds, verse }` (talk.js:24-49). Menu limits: 6 choices, 8 listed (talk.js:14).

**Counts (approximate, scripted over the book).**

| Kind | Strings | Words |
|---|---|---|
| Leads and their replies | ~870 | ~10,600 |
| Topics and small talk | ~370 | ~4,400 |
| Errands | ~100 | ~1,000 |
| Greetings, anger, farewells, directions | ~450 | ~2,500 |
| Goods and shop | ~135 | |
| Chatter | ~80 | |
| Gossip | ~175 | |
| Total | ~2,000 | ~20,000 |

### What an authored, multi-step story conversation with a fixed character lacks
1. A dialogue graph with stable node ids (not positional).
2. Story facts usable as `need` and `sets` on nodes and replies.
3. Effects beyond regard: give item, take item, open, move, start scene.
4. Errands as data. `errandFor` is hard-coded per kind.
5. Immunity: story beats must not be lost to regard, patience, insults, being thrown out or holding a sword.
6. A speaker with no body (narrator, spirit, memory): the panel places itself over a speaker (v2/ui/dialog-panel.js:188 `place()`).
7. World actions as steps (only the hideout boy does this today, skeletons.js ~650-654).
8. A check that walks the graph: every node reachable, every fact set before needed, no dead ends.

### Where a named character plugs in
People are rolled by `castMinds` (v2/talk/mind.js:51-97) from a town's bodies; names come from pools. Options, cheapest first:

| Option | Where | Size |
|---|---|---|
| Override table keyed (town, body): fixed name, temper, voice; remove the name from the pool | mind.js:87 area; fail at boot if the body is not in that town (the island seed is fixed) | S-M |
| New cast slot (like `{seer}`) so existing lines can name them | dialogue/cast.js | S |
| Standing post outside a town (a hermit, a shrine keeper), as castle folk are | conversations.js:190-198 pattern (`castle.castOf`) | M |
| New body or appearance | TOWNSFOLK.bodies (townsfolk.js ~360), trades.js roles, ROLE (dialogue/cast.js:8), voice. A new mesh is a new draw call, so prefer tint, prop or hat on an existing body | M |

Recommendation: a `v2/story/cast.js` of named people, each a (town, body) claim or a fixed post, with tint and one held or worn prop, and their own dialogue graph that takes precedence over the rolled lines while the story needs them.

## 2. Quests that exist now

| Quest | States | Lives in | Completes / rewards | Weak points |
|---|---|---|---|---|
| Missing child | none, accepted, found, done | own QuestLog (saved) | find at hideout within 2.5 m, thank parent; regard only | section 0 |
| Message | none, accepted, delivered or garbled, done | own QuestLog | say the right of 4 phrasings; regard only (errands.js:55, :86) | per player, nothing in the world changes |
| Castle ghost message | as message, no expiry | own QuestLog | as message; one town per haunted castle (quests.js:165-183) | per player |
| Yule tree | none, bare, grand | derived from shared lasting (talk/yule.js) | the square changes | open-ended |
| Castle wards | runes per ward, then gifts | loot ledger bits (20+, 40+, gifts 60+; main.js ~3384-3440, talk/castle-gifts.js) | all wards open the top; up to 3 gifts | same rhythm per ward; 100-place eviction |
| Castle dungeon key and lock | taken, unlocked | loot ledger | door opens | eviction |
| Leafkin glade wrongs and trust | wronged or not | trust.js | access, gifts | |

No quest gives items or unlocks anything outside its own castle.

## 3. A general quest system

Proposed: a three-free `v2/story/` (book, facts over lasting, dialogue graphs). Quest state is derived from facts, never stored as its own mutable variable, so two clients with the same facts see the same world.

| Piece | Stands on | New | Files | Size |
|---|---|---|---|---|
| State machine | QuestLog, lasting.js | facts, step graph, derived state, check | new v2/story/, scripts/check-story.mjs | M |
| Story dialogue | dialogue/talk.js, dialog panel | graph runner, effects, immunity, narrator | v2/story/, dialogue/talk.js, ui/dialog-panel.js | M, plus L of writing |
| Named characters | castMinds, castle folk | override table, posts | talk/mind.js, dialogue/cast.js, townsfolk.js | M |
| Journal | menu and help tab (main.js:888 QUEST_VIEWS, :3661 setQuestView, :3620 buildHelpView) | a page listing only what was told and done | main.js, new ui module | S-M |
| Hints | wisps (render/wisps.js already lead to hideouts after dark), spoken directions | story targets for wisps | wisps.js | S |
| Map | nothing | map image, marks, page | new | M |
| Door opened for good | castle doors | open derived from a story fact, not the loot ledger | main.js, castles/ | S per door |
| Person moved or removed | `setMissing`/`setAway` on townsfolk | fact-driven placement | townsfolk.js | M |
| Place altered (bridge, ruin, seal) | pooled instances, rocks, deadwood logs | variants by fact | layers/ | S-L by case |
| Scripted scene | townsfolk come, hold, storm (townsfolk.js:189), veil fade | a scene as a pure function of (now - fact stamp), so every client plays the same frame; no camera takeover in VR | v2/story/scenes.js | L |
| Rewards | backpack, items | per-player "claimed" flags | saves.js, loot.js | S |

The house rule of not giving small things their own draw applies to every story prop.

## 4. Saves
- Key `v2.save.2` in localStorage (main.js:920). One slot. Written on waking and on menu Save (`saveGame`, main.js:996-1055). Anything since is lost on exit.
- Shape: `{ world: 4, x, y, z, house, castle, cave, door, hp, rigYaw, camYaw, camPitch, backpack, chest, held, loot, hour, room, flares, flint, trust, chalk, lasting, size, talk: { topics, day, knows, people, quests }, drumsStilled, boneFriends, pets, lanterns }`.
- No size limit and no `try` around `setItem` seen, so a quota error would surface as a thrown error. Worst-case `lasting` is about 2.6 MB (4096 x 640 B) against a typical ~5 MB quota (not measured on the headset).
- Add a field in four places: `saveGame`, `applySave` (main.js:1063), `newGame` (:1202), and `migrateSave` (v2/saves.js:18) per the project rule that old shapes are converted, not tolerated.
- `SAVE_WORLD = 4` (saves.js:12). A save from another world layout has its `lasting` and `loot` emptied (saves.js:18-30), so story facts would be erased by a world bump unless story keys are exempted.
- New Game keeps `lasting` and `loot` (they are world, not person).
- Story facts should be saved the moment they are set (autosave or their own key), not only on waking.

## 5. Multiplayer

### What the relay keeps
- Rooms in memory only (server/src/main.js:17), cap 8 (:9), message cap 4096 bytes (:12), **deleted when empty** (:716). No disk persistence.
- Loot ledger: first taker wins, 4096 entries (:377).
- Lasting store (:452-475): 4096 entries, batches of 16 up and 48 down, up to 64 values and 640 bytes each, id `^[a-z]:[0-9a-z_.-]{1,40}$`, stamp at most an hour ahead, newest wins, tie broken by larger JSON, longest-untouched forgotten.
- The oldest client is owner (:953). No game logic on the server.
- Clients resend their entries at welcome (v2/lasting.js:1-5), so a returning player re-teaches the room. `save()` leaves out some letters (:89-91), `clear()` (:94-99) is local.

So when everyone leaves, the room's state is whatever is in each player's own save.

### Options for story progress in a shared room
| Option | What breaks |
|---|---|
| Each player's own story | World changes differ per player; breaks the sync rule; the child bug at full scale |
| Room's shared story, held by the relay | Needs server persistence; lost today when the room empties |
| Least advanced player's | World runs backwards when a newcomer joins; needs tombstones |
| Furthest player's | A newcomer skips content, but the world never regresses |

**Recommendation: the union of completed step facts.** One lasting entry per step under a new letter (`s:`), set once, never nulled, no server change. The union of everyone's facts is the room's story, which in a linear story equals "the furthest". The world reads only facts. Inventory, rewards claimed, journal read and catch-up lines stay per player: a late joiner gets "here is what happened" lines and can still claim their own rewards. Forks must resolve deterministically (earliest stamp, say), so note that the store is newest-wins and the client needs that rule. New Game clears `s:` locally, but a friend in the room will re-teach it; say so in the UI, or key facts by a story-run id. No story timers in room seconds or epochs. Boss fights need one authority (the host pattern in _notes/creature-sync.md), since a shared fact set does not arbitrate live combat.

4096 entries are shared with everything else in lasting; a story of some hundred steps fits, but the eviction rule (longest untouched first) could drop an old story fact, so exempt `s:` from eviction (a small server change) if the world accumulates much else.

## 6. Voice
- Clips are moments, not sentences: dialogue/book/clips.js maps line-id prefixes and regexes to a moment; tone by temper; lines starting `*(` are silent. About 190 moments, 3 readings each. check-dialogue requires a clip for every line.
- Pipeline: tools/voice/atoms.js (utterance list), eleven-v4.mjs and tts.mjs (ElevenLabs via OpenRouter; `--yes` spends, dry run otherwise), variants.py makes boy and girl, pack.mjs packs. Voices: man, woman, derived children; leafkin recorded.
- public/sounds/voice: man 9.0 MB, woman 8.9, boy 8.5, girl 7.5, gossip 2.4 each, leafkin 0.7. The whole gossip set cost about $0.75 (design/53).
- A named character speaking through generic moments costs nothing (rate and tilt, mind.js voiceOf). Size S.
- Fully voiced story: clips keyed by node id, one pack per speaker, lazy loaded. Size M. Rough estimate for 600-800 lines: $1.50-4 and 12-16 MB at ~20 KB a line. No call was made to confirm.
- Voiced lines must be slot-free. The available voice list is the provider's, so character variety is limited.
- Middle path: voice the narrator and key story beats only, moments elsewhere.

## 7. UI
- Dialog panel (v2/ui/dialog-panel.js): world-space canvas over the speaker, name, 3-row caption 747 px wide (talk/caption.js:8; text shrinks with a console.error if too long), 8 reply rows, 4x4 leafkin grid. No portrait, paging or narrator.
- Menu: backpack, settings, debug, help (main.js:888). Help is deliberately vague; the comment at main.js:3612-3616 says earlier detail was spoilers. A journal should record only what was told and done.
- HUD (render/vitals-hud.js): veil, health ring, "Game saved", death card.
- Rune panel (ui/rune-panel.js): 12 buttons hit by UV; a good template for puzzle panels. Chest is 6x8.
- **There is no map, minimap, compass or marker system.** A map page is new: a baked island image on a menu page with marks from facts.

## Biggest gaps, ranked by effort
1. Writing, vetting and voicing the story content: L. design/51 records that unvetted writing was the old failure.
2. Scripted synced scenes and fact-driven world changes: L.
3. Story engine (facts, graph, effects, check): M-L.
4. Named and placed characters: M.
5. Per-node voice pipeline (if wanted): M.
6. Map (M) and journal (S-M).
7. Story persistence and immediate save: S, but must come first.
8. Missing-child fixes (shared found, no epoch ids, distinct child): S each, and worth doing before anything else because they restore trust.

## Not verified
- Nothing run in the game or with two clients; no checks run. The only script executed listed the towns' children from the shipped plan.
- Which towns have hideouts on the shipped island.
- _notes/creature-sync.md was only searched. chatter.js, rapport, trade, the gossip flow, speak.js internals, render/castle-folk.js and check-talk.mjs were not read in full.
- Line and word counts are rough. Voice costs come from docs and tool comments. Browser quota and voice pack loading on the headset not measured.
