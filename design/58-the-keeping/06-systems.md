# The Keeping: the systems it needs

Fifty hours of quests stand on ten additions. Evidence, with file and line, is in `research/survey-combat.md`, `survey-story.md` and `survey-places.md`. Every number here is a starting point for the headset, not a finding.

## The ten

| | system | what it is | used by | size |
|---|---|---|---|---|
| 1 | **Facts** | set-once story truths, shared by the room and kept in the save | everything | small |
| 2 | **Authored talk** | named people with written conversations, inside the dialogue engine there is, and the guest book's pages | everything | small to medium |
| 3 | **Scenes** | a free actor, the ten-verb beat player, captions for overheard talk | about half the quests | medium |
| 4 | **Foes** | bodies that guard, patrol, notice, fight, yield or fall, in the open, castles and caves | most fights | **large** |
| 5 | **Sword and shield** | a swing that counts, a block that opens, a body that reacts | every fight | medium |
| 6 | **Clips** | the humanoid animation redo | every human, every foe | medium, and ongoing |
| 7 | **Gate, trigger, set** | one door, one switch, and a way to dress a generated place or draw a small one | dungeons, puzzles | medium to **large** |
| 8 | **Sites** | small authored places in the open, from existing props | about 25 places | small |
| 9 | **The night shift** | who walks at night, and where, worked out from the facts, on the timetable `render/journeys.js` already has | the whole island, every night | small, once 4 exists |
| 10 | **The sledge post** | doze your way to a town you've been to | everything after hour two | small to medium |

Plus one special thing, used in two quests: **the walking beast** (below). Everything else that needs code is in the short list of small things near the end.

**Not being built:** experience points, levels, skill trees, crafting, enchanting, weapon damage types, a quest marker, a companion who follows you everywhere, lip sync, a cutscene camera, factions with reputation bars, a second island.

## Fighting

**Target: three to five foes awake at once, one pressing each player at a time, and every one of them readable.** More fights than design/54 had, and each with its own question, because the variety comes from what the fight is *about* (`04-towns-and-small-quests.md`, "Twelve names on the board"), not from new rigs.

### What's wrong today

The sword makes one cut a second, total, against any number of foes. A fast thrust can pass through somebody between frames. The blade never stops in anything. Nothing in her hand tells her she's been hit. The shield takes 90% off by compass bearing alone, so holding it anywhere is as good as using it. Nobody attacks a traveller except a green giant, a dragon or a maddened animal.

### What a fight becomes

1. **They show it, then do it.** A wind-up of 0.7 to 1.0 s, 1.2 for a heavy blow, never under 0.5, each with its own sound so a blow from behind is fair.
2. **She answers with her body.** Step out, or put the shield in the way. The shield has to be between her and the blow, height included.
3. **Good timing opens them.** Meet the blow with the shield or the blade in its last 0.3 s and they're open for 1.0 to 1.5 s. It's a bonus, never the only way through.
4. **Ravn teaches the riposte** (Act 2, the first time she beats him): a cut landed in that opening counts three times. It's the one technique in the game, it's taught by being killed with it, and it's why the duels with him feel like progress.
5. **A swing counts by speed and travel,** so a wrist-flick does little and nobody needs to swing hard. Sweep the blade from last frame to this one, so nothing tunnels. On contact: a hard knock in the hand, a sound for cloth, mail, wood or bone, the foe's recoil, and the drawn blade lags her hand for about 80 ms.
6. **No stamina bar,** and no strength that runs out.
7. **When she falls** she wakes at the last hearth, and the foes she put down stay down for that quest. Nothing is taken. The leafkin's count goes up. (Today dying offers *Load saved game* or *New game*, so this is a small new thing: remember the last hearth, wake her there, play the drums.)

The new rules apply to **foes only**. Animals, giants and dragons keep today's `SWORD` numbers (3 m/s, one cut a second, 20 points) until a quest needs one moved over.

**Weapons are the Houses' gifts** and each is a verb: sword and shield from the inn, bow (Kettle), long pick, slow and staggering (Ladder), boat spear, reach and recall (Oar). Topher wanted earning the bow to be a quest of its own, and M4 is that quest. Nothing is ever "+2 better".

**Desktop** has no sword swing at all today. The left button with a blade in hand plays a set swing with its own hit window, a held key blocks, and a tap at the right moment is the timed block. Without this the game can't be played or tested from a desk.

### Who she fights

| foe | made from | how it fights | how it ends |
|---|---|---|---|
| **the kept** | townsfolk bodies in an old, grey-blue skin | slow, steady, doesn't flinch, doesn't defend. Dangerous in number and because it will not stop | gets up after 20 s, until dragonfire, or until she finishes its task |
| **doorwards** | one new mesh on the human rig: empty mail, and a light where the face should be | shield and spear, holds a door, never chases past its post. Comes in shield, spear and bell | folds into an empty coat. Names stitched in the collar |
| **soldiers, toll-men, lads with clubs** | guards, as they are | quick, and afraid. They call to each other, and back off when alone | yield, always |
| **the Tall** | one new body on the yeti's rig | one blow in three seconds, and she doesn't want to be there for it | sit down, out of breath, and offer her a drink |
| **hounds and wolves** | one new rig | circle, and come from behind. Fire and standing back to back break them | run |
| **shadows** | the dreaper, darkened | can't be cut. Come at any light, go round the edge of it | led to their own lamp, or put off by Hum's brand |
| **giants** | as they are | as now, and a slam | flee, or are calmed |
| **dragons** | as they are, without changing their 150 points | a siege from a roof with a garrison and a bow | driven off. Killing one is possible and the sky never forgives it |
| **Founders** | doorward, half as tall again | one idea each (M16) | lie down |
| **Ravn** | his own cloaked body on the skeleton's rig | the best swordsman on the island. Five duels, each teaching one thing | not by her |
| **the walking beast** | one new body | doesn't fight. It's going somewhere | the stone in its skull |

**A player never kills a person.** That's already how the game works, and the story depends on it.

### The foes layer

One new layer that owns its bodies, fed by rows of data, sharing a combat brain lifted out of `src/v2/render/brawls.js` (chase, step, face, strike, fall, rise, yield). Brawls becomes one host of that brain and foes another.

```js
{ id: 'm3.stair', site: 'old-watch', place: 'role:stairhead', who: 'doorward.spear', n: 1,
  state: 'guard', sees: 10, leash: 12, hits: 4, harm: 15, until: 'm3.done' }
```

- **Who decides a fight:** the client of the player it's after. Today brawls gives it to whoever last hit them, so choosing a target, changing it and handing over are all new. In a cave, the cave's host. When two players are in it, each client sends its hits as a running total, so two blows at once both count, and a player who leaves hands over the last shared state.
- **Turn-taking:** foes after one player queue for a single "I'm next" token held by that player's client. One presses, the rest circle and shout. This one rule does more for how a fight feels than any animation, and it's why five foes are survivable in VR.
- **Noticing** uses the yeti's half-circle and `sees()`. She is quieter with the grey cloak and louder with a torch. There is no crouch meter: in a headset she can actually crouch, and the sight test already uses her head.
- **Beaten is a fact** if the quest needs it, and forgotten at dawn if it doesn't.
- **Where they walk:** open ground and town houses work as brawls does. Castles have no paths for strangers, so a castle foe belongs to one chamber and its doors. **Nobody can fight in a cave today at all,** and nearly every dungeon in the story needs it, so it's the riskiest part of this system and is tried in stage 1.

### Animation, cheapest first

The cause of today's stiffness, from the code: clips cut from one to the next without blending, every strike is one arm over a standing idle, and nobody reacts to being hit.

1. **Code only.** Play the `recoil` clip there already is. Cancel a strike when it's interrupted. Match walking speed to the gait so feet don't slide. Vary timing by person.
2. **Nine new clips**, hand-keyed in the existing format, each starting and ending near one guard pose: ready, cut, overhead, thrust, block, stagger, fold to the ground, kneel, and the kept's tired walk.
3. **A blend between clips** in the baked-body shader. This is the biggest visible gain for every person in the game, not only foes. It isn't free: the shader reads 24 texels a vertex now and would read 48 while blending, and it has about one attribute slot left. So it's part of the first headset test, and if it's too dear only the nearest few blend.
4. **The nearest opponent as a full skinned body,** which already blends and plants its feet, at one draw per eye.
5. **Motion capture** only if 1 to 4 still look wooden. There's no importer, so it means writing a retargeter first.

Each new clip on an old body means re-baking that body's far marionette, or the far rung throws.

## Growing stronger

Four ways, each of which can be seen on her or in the world:

1. **Tools** open places she has already walked past.
2. **Suppers.** Sit down and eat with a House for the first time and she's hardier for good: the seven Houses with a family in them, +10 each, 100 to 170. (Supper at the Chair is Solveig's, and nobody gets hardier for it.) This is the whole health system, and it says what the story says.
3. **The riposte,** and what the duels teach.
4. **Standing.** People greet her by what she's done. The regard that exists already, a town's lean, and who comes to stand in the ring at the end.

## Facts and saving

- **A fact** is a short name in the lasting store, `q:<play>.m4.done`, set once and never unset. A decision is one key with a value. Everything visible is worked out from facts by one function, `stateOf(facts)`: who stands where, which towns are shut, how bright the sky is, what walks at night.
- **The player's own copy** of her facts is written to the browser the moment one is set, and merged back when she joins. Without this a solo story disappears when the room empties, because the relay forgets empty rooms and saving today is manual.
- **The relay** must never drop a `q:` entry, and never overwrite one. Today it evicts the oldest first, which is exactly the story, and the newest stamp wins, so the *last* of two answers would stand. Changing it means a server deploy, which is Topher's to do.
- **A play has its own id,** in every fact's name. *New game* starts a new one, because today it would keep the old story's facts. The story never rewinds: loading an old save gives her old place and pack back, and the story stays where it had got to.
- **The room plays one story,** the one it was opened with. A friend who joins is in yours, helps, and is remembered in it. Their own is untouched and waiting.
- **Rooms need a code.** Everyone who opens the game without one is in the same room, so a stranger's story and hers would be in one world. "Play alone, with a friend, or in the open island" on the title screen. Story facts exist only in the first two.
- **World updates** wipe the lasting store from old saves, and re-planning the towns renumbers everyone in them. Story facts have to be spared, and a named person is found by name and never by number.
- **Two bugs come first** because the story trips over both: a dead dragon is alive again after a reload, and a missing child found by one player is still missing for the other.

## Talk

The engine, the panel, the tempers and regard stay as they are. Three additions, all described in `research/survey-story.md` §1: a person can be *somebody* (a name, a temper and a voice fixed to one townsperson), a person can have a written conversation that comes before their everyday one, and a line can name its own sound. Each person carries an ordered list of entries and the first whose condition holds is the one they say.

The everyday talk goes on working round it. Borghild can be asked about the weather.

**"Lamp or hill?"** is one topic added to everybody, in six tempers, with each town's lean shifting the mix. It's the cheapest worldbuilding in the plan.

## Gates, triggers and sets

- **Gate:** a box that stops her, something drawn in it (a door, ice, a portcullis, a web), a fact that opens it, and a condition (a key, a fact, a foe beaten).
- **Trigger:** something struck, lit, stood on, rung or given, which sets a fact. Bells, braziers, levers, plates, targets, and the last act of `finish` are all this one thing. Two players standing on two plates is a puzzle for free.
- **A drawn cave.** A few places (the Old Watch first) need ten rooms in an order somebody chose. The cave builder only makes its own passages from a seed, so it has to learn to take a small hand-drawn graph and run its later passes over that. This is the largest unknown in the row.
- **Set:** a list laid over a generated cave, castle or labyrinth. It picks rooms **by role**, never by number (the farthest dry dead end, the great cavern, the throne room, the deepest dungeon room), and says which palette, props, lights, gates and foes go there. `check-story` fails if a place no longer has the role a set asks for.

A cave has 5 to 7 km of passage and a quest needs about 300 m of it, so a set's first job is to close the other branches, with a cave-in or a rope barrier, in the story's words.

## The night shift

Each night, for each region, a count is worked out from the facts: **lamps still kept there, against dragons still alive there.** That many of the kept walk the roads between dusk and dawn, on routes drawn from the night's number, so every client agrees without a message. The travellers between towns already work exactly this way. House Key's region has the most and House Oar's has none. Every stone lit and every House emptied thins them, and the player sees the roads get quiet.

The sky follows the same sum. One multiplier on the aurora in `src/clock.js` dims or brightens all of it, down to nothing on the last night. The aurora has no regions of its own, so the multiplier eases between theirs by where the player is standing: two people side by side always see the same sky, and crossing into the Key's country feels like a lamp being turned down.

## Getting about

Walking between neighbouring towns takes 9 to 22 minutes in the headset, and the longest road 80. So:

- **The sledge post,** from the first morning: every town has a driver, at the inn, or at the longhouse in Hjortøy and Bjørnfjord, which have none. Pay a coin, get in, doze, and wake in any town she has already walked to. It fades like sleep and moves her the way loading a save does, and no game time passes, so a friend who stays behind notices nothing. Two can share a sledge. Sometimes the driver has something to say, and twice in the game the sledge is stopped.
- **Striders** are tamed with fish as now, and taught in Act 1. At 10 to 17 m/s a neighbouring town is a minute or two away.
- **Soot,** late in line D, to any stone that's been lit. A short, real flight on a path, not a menu.
- The boat, and her feet. The first walk to anywhere is always on her feet, because that's when things happen.

## The walking beast

The one piece of spectacle that needs its own code, used in M13 and Y6. It is a large body on a fixed slow path worked out from the clock, so it's the same for everybody. Standing on it, she belongs to *its* frame, as she does on a strider or in the boat. Climbing today only knows ladders and ropes that stand still, so climbing inside a moving frame is new, and the largest single piece of code after the foes.

**The risk is comfort, not code.** Climbing something that sways is a known way to make a headset player ill. So it **walks, and stops to listen, and walks,** in a rhythm off the same clock, and bellows a few seconds before it moves. She rides the stride on a ledge and climbs in the stillness. Anyone caught between just hangs on, and the beast is the thing that stays still to her eyes while the island swings. Prototype it with a grey box before the story depends on it. If it's still unpleasant, it lies down to be climbed and gets up again with her in the ribs.

## Small things it can't do without

None is in the table because none is a system, and each has to exist before the first evening is playable:

- **The guest book** as an object with pages. There's no book or map on screen anywhere today. It can use the dialogue panel.
- **A way to start a story:** alone, with a friend by code, or the open island with no story in it. Rooms are an address in the browser bar now.
- **Music that knows** there's a fight, a siege, or somebody being finished.
- **The desk:** climbing the beast, ringing, drumming and lifting a lamp all need a key as well as a hand.
- **Nobody skips a gate** by teleporting or swimming round it, and a friend who joins half way through a fight or a scene sees the state it's in.

## Two players

- Within the room's story, every fact is shared, every scene runs off a fact's time, every fight has one decider. A quest step done by one is done for both.
- Each player talks to people for themselves, and a line of the other's talk isn't heard. Regard is each player's own.
- A decision belongs to whoever answers first, and the book says who. Eskil's lamp is the exception: each has their own.
- **Nothing ever needs two,** and nothing breaks with one asleep.

## What needs a yes before it's built

AGENTS.md asks for permission before anything gets a draw call of its own. This plan wants:

1. Six new bodies (`07-places-people-sound.md`), each a draw per eye while near. No scene has more than two of them close at once, except the finale.
2. The light in a doorward's helmet: one shared draw for all of them.
3. Hats and hoods: one draw per kind, and three kinds at most.
4. The nearest foe as a skinned body, one draw.

The eight stones' fires, lamps, and everything held or small go in the pools that exist.
