# Systems: how the game works

Status: parked, not built (`../54-the-game.md`). Story in `01-story.md`. File references and measurements come from the survey reports in `research/`, whose `README.md` says what has changed since. Every tuning number here is a starting point to be judged in the headset.

## 1. The loop

Notice something in a town or on the skyline, ask about it, go there, find that it is not quite what you were told, settle it with your hands (a fight, a gift, a rhythm, a name, a climb), bring something home, and see the island change. A session of 20-40 minutes holds one full turn of this.

## 2. Truth: the rule everything else rests on

**If someone says it, the world shows it, for every player in the room.**

- **Story facts.** A new three-free `src/v2/story/` holds named steps. Each is set once and never unset. Which child is missing, whose fire is lit and which door is open are all worked out from those facts, never stored twice. They travel in the relay's lasting store under an unused letter (`q:` looks free; `s:` is the sleighs').
- **Each playthrough has its own id**, carried in every story key. Without it, a new game would start with the old story done, and one visit from a finished save would finish a partner's story for good. New Game makes a new id. A room plays one story: whoever joins is asked whether to join it, and their own story is kept safe for later. Within one story, everything either of you does counts, and it never runs backwards.
- **Each player keeps their own things:** backpack, gifts, health and guest book. Someone who missed a step hears what happened from the people involved and can still collect their own gift.
- **One small server change:** the relay forgets the longest-untouched entries when a room is full, and set-once facts are exactly those, so story keys are exempted.
- **Saved at once, separately.** Facts go to a record of their own the moment they are set. Reusing the ordinary save would overwrite the bed save in the middle of a fight.
- **The missing child, fixed first.** It is still wrong in five ways: being found is private to one player (the relay doesn't share the lost boy), he vanishes again at the next half-hour roll, an accepted quest silently leaves the log, roll numbers repeat in a new room, and all fifteen towns have the same boy. The rolled quest goes. Tobben is one authored child, and missing or home is a shared fact.
- **A gate for it.** `check-story` walks every conversation and step: everything reachable, nothing needed before it is set, no dead ends, and the same with two players' facts merged. Any line that claims something about the world is written with that claim attached as data (`tobben: missing`), and the gate checks it against the simulation. It can't judge a claim nobody tagged, so untagged story lines are listed for a human to read.

## 3. Attention: the mechanic that is ours

- **The guest book** is the journal, a real book in the backpack. It writes down who said what, word for word. It never says what to do. Two entries that disagree sit side by side for you to notice.
- **Showing and telling.** Before you speak to someone you can mark up to three entries, or hold an object out. People answer those specifically. Marking everything and trying it on everyone is not possible, and a poor choice closes the subject until the next day.
- **Names open things.** A doorward given the right name or watchword bows and is relieved. **Relieving is worth more than beating:** it hands over its post's key, tells its story, and stands on your side in the finale. Beating it is quicker and gives you its weapon.
- **Noticing pays.** Every optional clue leads to something you can hold or use: an inn's cup has a mark that matches a cellar door, the rhyme gives the order of a lock.
- **Three ways to every needed fact,** one of them only by looking. The story file lists them for the name.
- **Help comes from people.** Anyone in an inn can be asked what is troubling folk, and answers get plainer each time. There are no floating markers. A painted map in the book gains a mark only for places you have been told about or seen.

Twelve to sixteen people are authored, with a fixed name, temper, tint and one prop, on the existing two bodies. There are only two adult voices today, so the main cast needs a few more.

## 4. Combat

**Target:** fewer fights than Skyrim, each one readable and physical. Three to five enemies at most, one pressing each player at a time.

| weapon | feel | best at | arrives |
|---|---|---|---|
| sword | quick cuts and a guard | a single opponent | Act 1 |
| shield | block, and a timed push that opens the enemy | everyone | Act 1 |
| spear | reach and thrust, one or two hands | beasts, keeping distance | Act 1 |
| torch | light, and fear in cold beasts | packs | already in the game |
| maul | two hands, heavy, staggers | groups, rubble | giants |
| axe | slower, hooks a shield aside | shield carriers | after the first four feel good |
| bow | two-handed draw | dragons, sentries | already built (`design/57-archery.md`), but got only from the debug panel. Topher wants earning it to be a quest of its own; the dragon invitation is the proposed place |

- **Reading an attack:** a wind-up of 0.7-1.0 s (heavy 1.2, never under 0.5) with its own sound. A timed block opens a 1.0-1.5 s gap, as a bonus and never the only way.
- **A swing counts** by speed and travel, so wrist-flicking is weak and nobody has to swing hard. The weapon pauses for a moment on contact, with a haptic knock and a sound for cloth, mail, wood or stone.
- **No stamina bar.** A weapon needs a moment to recover instead.
- **People never die.** Human opponents yield, which is already built: a guard who is hurt draws a sword, charges and strikes, and after three hits falls and begs for mercy (`src/v2/render/brawls.js`). Doorwards fold into an empty coat.
- **Desktop:** the left button already does six things, so it only swings with a blade in hand and nothing under the pointer (with a bow it already draws and releases). It plays a set swing with its own hit window. Holding a key blocks.

**Under it.** Today about nine creature files each test the blade themselves, against this frame's position only, so a fast thrust can pass straight through. The new fighters get one shared layer: hits swept from last frame's blade to this one, and each player's hits sent as a running total, so two people striking at once both count. Being beaten is a story fact. If the player running a fight leaves, another takes over from the last shared state. **Only new enemies use it at first.** Dragons, giants and the rest move over one at a time, when a quest needs it.

## 5. Who you fight

| foe | what it is | made from |
|---|---|---|
| doorward: shield, spear, bell | polite, empty mail coats. The bell one calls others, so stop it or name it first | one new mesh on the human rig |
| three captains | one trick and one story each | the same, larger, with a crest |
| frost foxes | a pack that circles and rushes from behind. Fire breaks them, and warmth frees them | existing fox, tinted |
| toll-men | four hopeless brothers who hold up travellers and always yield | existing human body, and the fight guards already have |
| the raiding dragon | fought at its roost and from a castle roof, then an ally | existing |
| giants | a slam, a stagger, and a way to be calmed | existing |
| cave folk | as now | existing |
| Sigrun | a duel between equals, so more than a guard's one strike | existing human body |

Vetle is not on the list. They are a storm to get through, on one new mesh and the human rig. The two new figures each cost at least one draw per eye while near.

## 6. Progression

No experience points and no levels. You grow in four ways, and each can be seen.

1. **Gifts** are new abilities, and each reopens at least three places you have already passed: doors for travel, the coat for the Crown's storms, the maul for blocked cellars and ruins, the lamp for ghosts, the chalk for rubbed-out writing.
2. **Suppers.** Sharing a town's own dish for the first time makes you hardier: six towns, +10 health each, 100 to 160.
3. **Gear.** Smiths improve a weapon twice, using ores already in the caves. Loved weapons never break.
4. **Standing.** People greet you by what you have done. Prices, beds and rumours follow.

**Travel** comes in the first hour, because walks in Act 2 are otherwise 40-60 minutes. Each leafkin door leads to a village of its own today. The story adds one shared crossroads village, entered from any door by asking, where you choose among the doors you have found. Taming a strider with fish, which already works, is taught in Act 1 as the other way to get about.

## 7. Inventory

The 5x4 backpack stays, with four small changes: the guest book has its own pocket, two belt loops and a back loop hold weapons within reach, story objects never take a slot or get lost, and holding an item shows its name and one line about it. No weight, no crafting grid.

## 8. Castles, reworked

Every castle uses **at most three** wards, and the rhythm changes between them:

1. **Arrival.** A doorward at the gate, and a way in for those who know a name.
2. **Wards**, as now, with one runebook for each and castle folk who can say where a code is.
3. **The turn.** One room that asks for something else. Three are built and shared out: a kitchen to run during a feast, a climb up the outside and over the roofs, and a dinner where you must work out which guest is dead.
4. **The captain or the lord** in the great hall: fight, relieve, persuade or shame.
5. **The thaw.** The castle changes in front of you: frost leaves the windows, braziers light, music starts, and the folk who live there sit down to eat together. Your way out goes through that supper.

K1, K2 and K0 carry the main story, and K6 gets the first small version with the carving. The other four take the same structure later and are optional. Rooms are generated from a seed, so each story castle has its seed fixed and checked by a gate.

## 9. Places and props to add

| what | how |
|---|---|
| the Old Watch | existing ruin blocks and palisade |
| the table and eight stone seats | the rock pool, one new cup |
| Vetle's chair | one new mesh, placed only by the story, carried by one or two |
| eight peak fires | one new instanced draw for all eight, unfogged and never smaller than two pixels, as the flares do it |
| the islet house | existing building kit at twice the size |
| yeti camp, toll-men's camp | palisade, scaffold, cart and rock pools |
| shut door, drum, lamp, guest book | one small mesh each |

A hand-written, three-free list in `src/v2/layers/` places them, with a clearing kept free of trees and rocks around each. The island is not rebaked. **The peak fires, Vetle, the doorward and the chair need draw calls of their own, and Topher is asked before each.** The lakes mirror a baked skyline (terrain, rocks, villages) and the sun and moon, nothing live. Glints of the peak fires in them are a small shader addition, and optional.

## 10. Sky, sound and music

- **Aurora** strength follows the count of lit peaks, through the four patterns that exist. The finale sets the hour, the storm and then the clear sky from the shared facts, so everyone sees the same.
- **Storm cold** is new: inside the Crown in a storm you slowly lose health away from fire or shelter, unless you wear the coat.
- **Silence** falls inside the Crown and at sacred places.
- **One tune,** the counting rhyme, comes back as hummed, drummed, played on a violin and finally whole. The three `climbing` tracks that never play today are saved for the way up. A finale track would be made in Suno by Topher, if wanted; an existing track serves until then.
- **Voices.** Main characters are voiced line by line for the key scenes. Everyone else keeps the current approach.

## 11. Animation (in house)

- **Human rig, one set for doorwards, toll-men, Sigrun and Vetle:** overhead, thrust, block, flinch, stagger, fold to the ground, kneel, bow, ring a bell. People already have threaten, charge, strike, fall, lie fallen and rise (`arm-clips.js`, `brawls.js`).
- **Vetle:** rise, walk into the wind, grieve, stop, bow, sit down very carefully.
- **Beasts:** lunge and flinch. **Giant:** slam, stagger, hide, sit on something too small.
- A baked figure's hand can already be followed, as skeletons do, so weapons can ride the hand pools. Baked figures can't blend between clips, so every combat clip starts and ends near one guard pose.
- Far creatures already move, as marionettes in one shared draw (`design/56-marionettes.md`). A new figure is a row in its roster and a bake, and a new clip on an existing one means a re-bake.

## 12. Budget (about $20)

| item | count | estimate |
|---|---|---|
| concept pictures for Topher to choose from | ~20 | $1.50 |
| new figures: doorward, Vetle | 2, with rerolls | $3.00 |
| weapons and props | ~16 | $5.00 |
| skins | ~8 | $1.20 |
| voiced lines | ~800 | $2.50 |
| sound effects | ~60 | $0.50 |
| kept back for retries | | $6.30 |

Money is not the tight part. Rigging, writing, headset testing and draw calls are.

## 13. Build order

Each stage ends with something to play, and with its gates green.

0. **Make it trustworthy.** Playthrough ids, shared facts, separate saving, the missing child, and known mismatches between talk and world.
1. **Prove the two risks.** (a) One doorward fight with sword, spear and shield, then six at once on the Quest 2. (b) A rough finale on the knoll: storm, fires, chair, two players, with real skinned stand-ins for the guests and Gråkam loaded, so the frame rate means something. If either fails, the plan changes here, cheaply.
2. **The story engine.** Steps, authored people, guest book, marking entries, map, watchwords and `check-story`, all proved on the Tobben quest alone, with rough art.
3. **Act 1**, complete and polished. **Topher and their sister play it before anything more is built.**
4. **First three invitations:** giants, yetis, the dead. Then Act 3 and the finale. **This is a whole game, start to end.**
5. **The rest:** dragons with the bow, leafkin, stone folk, small quests, the axe, the other castles.

Stages 2 and 3 are the most work. Story writing and headset tuning set the pace, not asset money.

**Stop rules.** Standing still already runs over the 12.5 ms budget in the towns and at the landing (current figures: `_notes/perf-ledger.md`), so new things have to pay for themselves with savings elsewhere. If six fighters don't hold frame rate, fights shrink to three and lean on captains. If a scene can't be made the same for two players, it is redesigned rather than shipped.
