# Design research: Zelda, small deep worlds, endings, VR combat, VR quests, co-op

## How to read this

Claims carry one of four labels where it matters: **[dev]** said by a developer of the game in question (talk, interview, slides); **[press]** journalism or a review; **[opinion]** one critic's, fan's or forum poster's view; **[own]** my general knowledge or my design proposal, not checked against a source in this pass. Much of what was found online is a search-engine summary of a page rather than the page read whole; the Until You Fall slides (both parts), the CEDEC gist, the Saints & Sinners Game Developer article, the Meta session-length post and the Majora's Mask Iwata Asks page were read directly.

Big gaps, stated up front: no shipped VR game published a parry window in milliseconds or a maximum simultaneous attacker count that I could find; nothing solid on seated melee; almost nothing citable on why specific finales are loved. Numbers I propose in those areas are starting values to tune in the headset.

---

## 1. Zelda

### 1.1 Sacredness and holy purpose

- **Temples as reliquaries.** Jared Hansen's article in *Press Start* (2021) reads Ocarina of Time's temples as sacred architecture, using iconography from Shinto, Buddhist and Christian buildings, and as reliquaries that house revered items the player collects. [opinion, academic] https://press-start.gla.ac.uk/press-start/article/download/189/107/1197
- **Silence before sound.** Critics note that the Temple of Time and the Spirit Temple open on silence long enough for the weight of the place to land, and that the Temple of Time's music borrows plainchant and the Dorian mode. A Florida State thesis notes the garden where the legendary sword rests is silent after a lively town. [opinion] https://videogamemusicshrine.com/inside-the-score-the-legend-of-zelda-ocarina-of-time-temple-of-time/ ; https://videogamemusicshrine.com/inside-the-score-the-legend-of-zelda-ocarina-of-time-original-soundtrack-spirit-temple/ ; https://repository.lib.fsu.edu/islandora/object/fsu:887467/datastream/PDF/view
- **Music as key.** The player performs the sacred act: a short learned melody, played by their own hands, that changes the world. Nintendo's Iwata Asks sound volume covers the ocarina's prominence and Koji Kondo's focus on interactivity. [dev] https://iwataasks.nintendo.com/interviews/3ds/zelda-ocarina-of-time/0/1
- **Relics, sleeping powers, ritual.** [own] The series' recurring grammar is: a thing is asleep or sealed; the player gathers a small fixed number of tokens; a ceremony (place, object, gesture or song, held camera, fanfare) wakes it; the world visibly changes afterwards. The sacredness comes from repetition of the form, restraint between repetitions, and a cost. A ritual the player performs with their body is stronger in VR than a cutscene.
- **Shadow of the Colossus as the other source of sacred tone.** Ueda's "design by subtraction": remove what does not serve the core, and let emptiness and silence carry meaning. He reports staff thinking the sad music after a kill was a bug; he was doubting that feeling good about killing was the right goal. [dev via press] https://gamedeveloper.com/design/fumito-ueda-on-weaving-empathy-into-victory-in-i-shadow-of-the-colossus-i- ; https://multiplayer.it/articoli/fumito-ueda-e-la-sottile-arte-della-sottrazione.html

### 1.2 Dungeon structure

- Mark Brown's *Boss Keys* series models dungeons as locks and keys: small keys are many keys for many locks, the boss key is one for one, the dungeon item is one key for many locks, and in the Link's Awakening template almost every boss or mini-boss falls to the item. The formula began to be codified there; many Ocarina of Time rooms are just "get a key, open the next door". [opinion, well regarded] https://amara.org/subtitles/sA8tGCZJvrxP/en-gb/1/download/The%20Legend%20of%20Zelda%20Links%20Awakenings%20dungeon%20design%20%20Boss%20Keys.en-gb.txt ; https://gamedeveloper.com/design/take-a-close-look-at-the-level-design-of-some-exceptional-i-zelda-i-games
- [own] The teaching rhythm commonly described for the 3D games: find the tool mid-dungeon; use it once in a safe room; use it in a changed context (at range, on a moving thing, under pressure); combine it with an earlier tool or with the dungeon's central state (water level, light, rotation); the boss is the exam on the tool plus reading a tell. The best dungeons have one spatial idea that the player holds in their head.

### 1.3 Comic side characters

- Evidence here is thin: fan lists praise Tingle, Beedle and Groose, and argue Groose works because the clown gets an arc and turns useful. [opinion] https://www.gamespew.com/2019/09/the-best-side-characters-in-the-legend-of-zelda-series/
- [own] How it holds tone: comedy lives in people and their small wants, never in the sacred objects or the threat; comic characters have one clear verbal or physical tic and a real need; they recur, so the joke becomes affection; at least one gets a sincere moment, which pays more because it was unexpected; holy places are kept free of them.

### 1.4 Majora's Mask: small cast, deep lives

- Made in about a year by repurposing Ocarina of Time's models, game system and graphics; the planned seven-day week became three days partly because players could not remember who was where on which day across seven. [dev] https://www.nintendo.com/en-gb/Iwata-Asks/Iwata-Asks-The-Legend-of-Zelda-Majora-s-Mask-3D/The-Legend-of-Zelda-Majora-s-Mask-3D/1-Make-it-in-a-Year/1-Make-it-in-a-Year-959667.html ; https://www.zeldadungeon.net/aonuma-talks-more-about-the-three-day-cycle-of-mm/
- The Anju and Kafei quest spans all three days: meet one, find the other, track a thief, carry letters, witness the reunion. It advances the main plot not at all and is widely called the best quest in the series. [press/opinion] https://en.wikipedia.org/wiki/Anju_and_Kafei ; https://www.denofgeek.com/games/testament-of-love-legend-of-zelda-best-quest
- [own] The model: perhaps twenty named people, each with a schedule, a trouble, and links to two or three others; a notebook that records times and promises; a reward that is a wearable thing which opens further conversations. Depth comes from overlap, not head count. The costs: repetition, and frustration when a missed beat forces a long redo. Take the schedules and the web; do not take the reset.

### 1.5 Breath of the Wild and Tears of the Kingdom

- **Chemistry.** A rule-based state calculator beside the physics engine: elements (fire, water, ice and so on) change materials; elements change other elements; materials do not change each other. The designers described it as very simple yet able to express many events. [dev via press] https://www.thumbsticks.com/gdc-17-breath-of-the-wild-science-lies/ . Aonuma said changing one value could affect something far away, and cross-team play sessions were mandatory. [dev via press] https://nintendoeverything.com/aonuma-on-zelda-breath-of-the-wild-full-gamekult-interview-translation/2/
- **Triangle rule** (CEDEC 2017, Fujibayashi and Yonezu): triangular masses let players go over or around and reveal what is behind them gradually; rectangles hide everything at once. Three scales: large ones are landmarks, medium ones block the view and create surprise, small ones set the tempo. An earlier layout that strung events between towers made players feel led down lines; the fix was many attractors of differing visibility and value pulling in different directions ("gravity"). No sizes or spacings are published in the summary I read. [dev, via translation] https://gist.github.com/idbrii/e39fe96279aa1670319bfa521d907399 ; https://www.famitsu.com/news/201708/31140870.html
- **Shrine and tower rhythm.** [own] Tower: climb, see, mark your own targets, glide toward one. Shrine: a two to ten minute self-contained puzzle with a fixed reward unit that accumulates toward health or stamina. The beacon is visible from afar and doubles as a travel point. The rhythm works because every distant light is a promise of known size.
- **Four regions then the castle.** Fujibayashi said older games leaned on one very long dungeon at a time, and the team made the Divine Beasts themselves the dungeons, "moving dungeons that could be seen from afar". [dev] https://www.zeldadungeon.net/?p=126551 . Nintendo later acknowledged the four shared similar designs, and made the sequel's dungeons regionally distinct. [dev] https://nintendo.com/my/interview/totk/03.html . [own] The structure lets the player pick order, lets each region be a whole arc with its own person, and turns each completion into visible help against the final boss.
- **Weapon durability.** For: Aonuma said it adds strategy and stops players spamming their favourite [dev] https://www.zeldadungeon.net/wiki/Interview:Nintendo_Power_Podcast_December_21st_2017 ; it pushes improvisation and exploration [opinion] https://www.thegamer.com/weapon-durability-in-breath-of-the-wild-is-good-and-im-tired-of-pretending-its-not/ . Against: constant breakage, no repair, hoarding and fight avoidance [opinion] https://inverse.com/gaming/breath-of-the-wild-2-weapon-durability . [own] For a simple grid inventory and hand-held VR weapons, a weapon the player has learned to hold is a relationship; breaking it is a bad trade. Dull it, or let only improvised items break.
- **Finales.** Tears of the Kingdom's allies arriving to fight beside you was praised as a large payoff; some critics called the last fight itself ordinary next to the narrative highs and too narrow for a game about improvisation. [opinion] https://www.zeldadungeon.net/?p=200937 ; https://techradar.com/features/the-legend-of-zelda-tears-of-the-kingdom-has-the-wrong-final-boss
- Wind Waker and Twilight Princess: nothing gathered beyond Brown's note that Twilight Princess is linear in structure, which lets later dungeons carry inventive set pieces. https://gameinformer.com/b/news/archive/2017/01/21/latest-boss-keys-video-dives-into-the-intricate-simplicity-of-twilight-princess-39-dungeons.aspx . [own] Wind Waker's lesson: a small authored island is memorable when each has one silhouette and one promise; its late relic-fetch chore is the standard warning against padding the third act.

---

## 2. Small or asset-poor worlds that feel huge

- **Gothic 1 and 2.** A compact island that feels alive because NPCs keep daily routines and jobs; no tutorial; progress is slow and bought from trainers; factions react to which one you joined. [press/opinion] https://www.gameshub.com/?p=2796803 ; https://www.pcgamesn.com/gothic/honoring-a-legacy-rebuilding-a-classic . The studio noted that joining one guild locked players into a third of the game. [dev] https://rpgcodex.net/article.php?id=132 . [own] Its other trick: danger as geography. A creature you cannot beat makes a short path a long one, and the same path becomes a triumph later. No new asset needed.
- **Outward.** No fast travel, forced autosave; the CEO calls these choices polarising and the cause of its success. Scope is planned down to enemy counts. [dev] https://pcgamer.com/ceo-of-studio-behind-indie-rpg-hit-outward-explains-how-they-made-it-without-crunch . [own] Travel has to be prepared for, so distance has value. Too harsh for VR session lengths if copied whole.
- **Outer Wilds.** The only progression is what the player knows; Alex Beachum wanted players to collect knowledge about the world, not abilities. [dev] https://gamedeveloper.com/design/road-to-the-igf-alex-beachum-s-i-outer-wilds-i- . Kelsey Beachum's GDC talk covers narrative choices that steer curiosity. https://gdcvault.com/play/1027008/Independent-Games-Summit-Sparking-Curiosity
- **Tunic.** An in-game manual found page by page, in a mostly unreadable script, teaches things that were possible from the start. Shouldice's GDC 2023 talk frames secrets as loose ends, where keeping many tantalising ones open can be worth more than closing them. [dev] https://gdcvault.com/play/1029384/-TUNIC-This-Was-Here ; https://www.nme.com/features/tunic-takes-the-retro-manual-rips-it-up-and-turns-it-into-a-meta-game-mechanic-2986386
- **A Short Hike.** One mountain, a solo developer, a few months. Robinson-Yu distinguishes exploring from merely travelling, praises "Where's Waldo" moments, and says it is fine to have secrets players never see. [dev] https://gdcvault.com/play/1026613/Independent-Games-Summit-Crafting-A ; https://www.gamesradar.com/games/open-world/some-open-world-games-can-make-it-feel-like-youre-not-really-exploring-youre-just-traveling-a-short-hike-creator-says-finding-unique-ways-of-rewarding-players-is-key-which-dark-souls-and-breath-of-the-wild-nailed
- **Shadow of the Colossus.** Almost no content between sixteen fights; the empty ride is what gives each one scale (see 1.1). Each boss is also the level. [own]
- **Majora's Mask.** Reuse plus time: the same place means something different by hour and day (see 1.4).
- **Valheim.** A very small team (reported as 8 on the game). Progression is biome by biome, each gated by a boss whose death changes the world for everyone. [press] https://automaton-media.com/en/interviews/valheim-developers-continue-to-work-with-only-8-team-members-we-ask-them-why-they-stick-to-small-scale-development-amid-growing-competition/
- **Sable.** No developer source found. [own] A readable art style, long quiet traversal, people met as short vignettes, and a coming-of-age frame that lets the player choose when they are done.

**Knowledge as progression, for this kind of game** [own]: things that cost no assets and cannot be bought: a melody or gesture that opens a seal; a creature's weakness overheard in gossip; the hour a door's shadow points the way; a script learned a word at a time. Persist it in a journal so that a player returning after a week is not lost. In co-op, knowledge spreads by talking, which is a feature.

---

## 3. Memorable endings

Sources found:

- **Mass Effect 2.** The suicide mission existed in the design from the start and the whole game was built around it: recruit, earn loyalty, go. Each companion's own quest decides whether they survive the finale. Letting companions die was a known risk for the sequel. [dev via press] https://gamespot.com/articles/mass-effect-2-dev-talks-cut-characters-and-making-the-suicide-mission/1100-6487001/ ; https://en.wikipedia.org/wiki/Suicide_Mission_(Mass_Effect_2)
- Allies earned earlier showing up, callbacks to the opening, and epilogues that visit survivors recur in "best ending" lists; Shadow of the Colossus is praised for changing the meaning of everything before it. [opinion] https://earlygame.com/guides/gaming/top-most-memorable-video-game-endings ; https://www.denofgeek.com/games/best-video-game-endings-ever-all-time/ ; https://collider.com/best-video-game-endings-ranked/

From general knowledge [own]:

- Majora's Mask closes with the people you helped living the morning you saved. The epilogue is a receipt for side quests, mostly reused models in new arrangements.
- Undertale and Chrono Trigger reward earlier kindness or choices with different people present and different final scenes.
- Nier: Automata's final act makes other players' help part of the fiction, at the price of your own save.
- Psychology's peak-end rule (Kahneman and colleagues) says an experience is remembered by its most intense moment and its end. So the quiet after the last fight matters as much as the fight.

**A cheap recipe** [own]: every major thread awards one concrete, visible contribution to the finale (a bell rung, a light on a peak, a flight of creatures, a repaired bridge, a verse of a song). The finale reads those flags and assembles itself from independent parts, so partial completion still works and nothing needs authoring per combination. The theme melody has been taught in fragments all game and is finally heard whole, performed partly by the player. One choice with a real cost, made with the hands. Then 10 to 15 minutes of quiet: walk through places changed, hear people say what you did. Callbacks, returning allies and changed places are all data and placement, not new art.

---

## 4. VR melee and ranged combat

### 4.1 The answer to waggle and weightlessness

**Until You Fall** (Schell Games, GDC 2020, both decks read) [dev]: https://media.gdcvault.com/gdc2020/presentations/Until_You_Fall_Bennett_Dave_Jalbert_Patrick.pdf ; https://media.gdcvault.com/gdcsummer2020/presentations/BennettDave_JalbertPatrick_UntilYouFallPart2.1.pdf

- Fatigue and focus push players to the smallest effective action. Their fix was to change what the smallest effective action is: they detected and mostly shut down waggle, and playtesters praised not being able to cheese it.
- Swing detection: a **low** velocity threshold; a swing is **legal** based on time spent above it; its **quality** is based on distance travelled after passing it.
- If players regularly swing too hard, damage feedback is not clear enough.
- **Discrete damage states beat scaled damage** for readability.
- Heft: "Weight != slow swings. Weight == delay on the feedback." At swing start the weapon separates from the controller and catches up at a rate set per weapon, which gives a snap. The idle state communicates weight more than the swing does. Heavy drag can feel floaty and is divisive.
- They cut holsters, climbing, weapon pinning and most looting interactions: each was a new way to fail ("Don't drop the sword"). Weapons cannot be dropped; throwing became a special power. The game is still criticised as narrow.
- Choreographed attacks and blocks: you align your weapon to a shown cue.
- Text is hard to read in VR; build the UI system early. Standardised player height to fix reach and engagement ranges.
- Two movement modes given different jobs: stick to step, a metered dash to engage and disengage.

**Blade & Sorcery**: one developer; differentiator stated as realistic physics and freedom to dodge, grab, parry and throw; multiplayer was dropped because lag made physics fighting unsatisfying. [dev via press] https://www.uploadvr.com/blade-and-sorcery-interview/ ; https://en.wikipedia.org/wiki/Blade_%26_Sorcery

**Skyrim VR**: commonly called weightless [opinion] https://steamcommunity.com/app/611670/discussions/0/2243300286289289353/ . The PLANCK mod makes a hit require the weapon to actually meet the body rather than a detected swing, and makes power attacks and bashes cost stamina properly. [mod author] https://nexusmods.com/skyrimspecialedition/mods/66025

**Gorn**: fully physics driven, deliberately cartoonish to make violence comfortable and to stay readable at low resolution. [dev] https://www.meta.com/blog/cartoonish-carnage-gorn-brings-over-the-top-melee-combat-to-the-quest-platform/

**The Walking Dead: Saints & Sinners** [dev via press] https://www.gamedeveloper.com/design/designing-around-panic-in-i-the-walking-dead-saints-sinners-i-

- A stamina meter limits swinging, so strength and fitness do not decide outcomes ("not physically difficult").
- A blade lodges and must be pulled out, a penalty added because VR otherwise has none. A **0.5 s** forced delay before pulling was tested and felt far too punishing.
- At most **2** walkers grab at once (3 was cut as too much).
- Keep a lodged weapon visible; vanishing knives confused testers.

### 4.2 Parries, telegraphs, turns

- **Asgard's Wrath 2** [dev via press]: the first game was "very lock-and-key"; the sequel lets you wear shields down with flurries **or** parry to open a window, so parrying is one valid style rather than the only one. Heavy attacks wind up visibly and can be parried or dodged; parry windows are called brief by press. https://www.uploadvr.com/asgards-wrath-2-developer-walkthrough/ ; https://gamerant.com/asgards-wrath-2-gameplay-interview/ ; https://screenrant.com/asgards-wrath-2-preview/
- **Batman: Arkham Shadow**: influences named as Beat Saber and Superhot VR; punches also move you, lunging between targets, with no teleport; an incoming attack shows a gauge and a reach toward it at the right colour counters. Some reviewers find it scripted, and early enemies wait their turn. [dev and press] https://www.roadtovr.com/batman-arkham-shadow-interview-camouflaj-ryan-payton/ ; https://androidcentral.com/gaming/virtual-reality/batman-arkham-shadow-review ; https://digitaltrends.com/gaming/batman-arkam-shadow-review-meta-quest-3s
- **Attack tokens**: hobby and indie projects converge on about **1 to 2** simultaneous attackers, a **0.6 to 1.0 s** wind-up, others circling outside a ring; one deliberately used no queue because queues feel patterned. Not from shipped VR titles. [opinion] https://github.com/rickeyjohnson/solo-leveling-awakening/issues/17 ; https://www.indiedb.com/games/nightbound-cursed-merchant/news/nightbound-cursed-merchant-developer-log-13-how-our-enemies-fight
- **Legendary Tales** early access: fights turn chaotic on stairs and against groups; circling enemies make tracking hard. [press] https://uploadvr.com/legendary-tales-early-access-review/

### 4.3 Hit reaction and haptics

- Indie practice [opinion]: hit-stop around **60 ms**; enemy chase halted **0.15 s** so knockback shows; flinch in the direction of the swing; different pulses for miss, glance, solid hit, and for flesh, armour, stone. One author found that stagger tied only to damage left most real strokes with no reaction, which feels dead. https://github.com/remingtonangus-lang/blocksmith/pull/45 ; https://github.com/bearstonem/d2r-pcvr/pull/502
- [own] Stop or deflect the *visible* weapon on the body while the hand continues; that plus sound and a pulse is the cheapest convincing weight. Never freeze the camera or move the view. With **bare tracked hands there are no haptics at all**, so every haptic cue needs an audio and visual twin.
- Hand tracking is noisier than controllers and loses occluded hands; Meta advises large deliberate motions and tolerance. No swing-specific guidance found. [vendor] https://developers.meta.com/vr/design/hands-best-practices/ . [own] Fast swings and hands held behind the head are where camera tracking fails: give hand-tracking players forgiving thresholds, carry the last velocity through a dropout, and never drop a weapon because tracking blinked.

### 4.4 Bows, throwing, two hands, items

- **In Death: Unchained**: nocking, drawing and arrow drop are praised; long sessions of drawing tire the arms; haptics and sound carry the bow's feel. No developer design source found. [press] https://www.thesixthaxis.com/2020/07/27/in-death-unchained-review/
- [own] Bow: generous nock volume (bring the arrow hand near the string, snap on); string hand anchors aim; smooth the bow hand's jitter; a mild aim magnet on weak points; full draw at about 60 percent of arm's reach so short arms and seated players reach it; optional auto-nock. A crossbow or sling gives a low-fatigue alternative.
- **Throwing**: raw release velocity feels wrong (underhand goes too far, overhand too short). Developers average hand velocity over the last few frames and reshape it with a curve; separate press and release thresholds help timing. [opinion, developer blogs] https://www.stevetech.org/blog/vr-takeaways ; https://blog.mattnewport.com/hand-tracked-controls-in-vr-throwing/ ; a study favours a tuned release distance for hand throws https://www.cs.ucf.edu/~jjl/pubs/gi24-16final.pdf . [own] Add a narrow cone of aim assist toward a valid target, and a return-to-hand for thrown weapons.
- **Half-Life: Alyx**: the gravity gloves are always worn, pull objects on a gentle catchable arc, assume intent when you reach for something important, and the catch lands if the hand is roughly right; they remove the need to walk and bend for items. [dev and press] https://www.engadget.com/2020/03/31/half-life-alyx-valve-interview-vr/ ; https://uploadvr.com/importance-believable-vr-hands-presence/
- [own] Two-handed: primary hand owns position, the line between hands owns direction; releasing the off hand never drops the weapon; hold a weight's lag smaller with two hands, which rewards using both.

### 4.5 Comfort, fatigue, seated and small spaces

- Arm fatigue in mid-air is well studied (Consumed Endurance estimates it from shoulder torque). https://hci.cs.umanitoba.ca/projects-and-research/details/ce
- [own] Assume seated or a 1 x 1 m standing space: stick-turn and snap-turn; a recentre-height or "sitting" offset so belts and backs are reachable; no mandatory crouching, floor pickups or reaching behind; blocks that work at chest height; enemies kept mostly in a front arc (about 180 degrees) with off-screen attackers announced by directional sound and denied an attack token; fights of 30 to 90 seconds with calm between.

### 4.6 Proposed starting numbers [own, to tune on device]

| Parameter | Start |
|---|---|
| Simultaneous melee attackers per player | 1 (2 for weak fodder or late game) |
| Enemies engaged and visible per fight | 3 to 5 |
| Wind-up (telegraph) | 0.7 to 1.0 s; heavy 1.2 s; never under 0.5 s |
| Parry window | 0.25 to 0.35 s, a longer plain block that costs stamina |
| Recovery opening after a parried attack | 1.0 to 1.5 s |
| Swing legality | about 1.5 to 2 m/s at the weapon tip for 80 to 100 ms; quality from 0.4 m or more of travel |
| Hit-stop on the visible weapon | 50 to 80 ms |
| Damage tiers | 3 (glance, solid, critical on a marked spot) |

---

## 5. VR quests and UI

- **Session length**: Meta recommends **20 to 40 minutes**; enjoyment drops sharply under 15 to 20; most sessions are under 40; chain loops of **10 to 20 minutes** and offer breaks every **10 to 15**. [vendor, read directly] https://developers.meta.com/horizon/blog/optimize-user-time-goldilocks-session-length-meta-quest/
- **Text**: Meta gives 14 px minimum and 18 px comfortable for flat-style UI, contrast 4.5:1, and several text sizes [vendor] https://developers.meta.com/horizon/design/styles_typography/ ; https://developers.meta.com/horizon/design/accessibility/ . The angular unit dmm is 1 mm of height at 1 m. A TU Berlin study on Go and Quest found comfortable values that depend on text length (about 27 dmm for two words, 16 to 17 dmm for 21 to 51 words on one device), and cites earlier work at 41 +/- 14 dmm. [research] https://arxiv.org/pdf/2004.01545 . [own] At 16.2 px per degree, 1 dmm is about 0.93 px, so body text under about 25 dmm (roughly 1.4 degrees, about 23 px tall) will struggle on a Quest 2. Keep it short, on a board the player holds or a panel 1 to 2 m away.
- **NPC talk**: NPCs that ignore social rules (gaze, distance, interruption) feel less human, and one that walks off is less uncanny than one that stands frozen [opinion, Rob Morgan] https://voicesofvr.com/125-rob-morgan-on-narrative-design-in-vr-escaping-the-uncanny-valley-by-implementing-interactive-social-behaviors-in-npcs/ . A CHI PLAY paper reports nodding and head-shaking working as answers. [research] https://www.mikeyin.xyz/files/CHIPLAY333.pdf . Fixed menu lines can feel artificial in VR. [opinion] https://medium.com/spirit-ai/conversations-in-skyrim-vr-c231eb516aff
- [own] NPCs turn head then body, keep talking while doing their task, never lock the player; lines of one or two sentences; nod, shake, point and hand-over-an-item as replies, with a two-or-three button fallback; subtitles near the speaker.
- **Journal and map** [own]: a physical book or map taken from the body, not a HUD. Quest entries written as what was said and where, plus a sketch; the player can pin a place. Guide diegetically first (smoke, light, a bird, a named peak, a person pointing) and offer a marker as an option for someone returning after a week.

---

## 6. Co-op story state

- **Valheim**: progress is kept as world-wide "global keys", set the instant a boss dies, for everyone on that world; a character carries items between worlds but a new world has none of the kills. Mods exist to make keys per player, and to grant them to all participants. [community documentation] https://gamever.io/knowledge-base/global-keys-in-valheim-why-one-players-kill-makes-the-world-harder-for-everyone ; https://thunderstore.io/c/valheim/p/VentureValheim/World_Advancement_Progression/
- **Divinity: Original Sin 2**: the host's save advances; guests do not progress their own campaign; quest choices and loot can cause disputes. [community wiki and forums] https://divinityoriginalsin2.wiki.fextralife.com/Multiplayer ; https://steamcommunity.com/app/435150/discussions/0/3364775232091773703
- Enshrouded players ask for per-player credit, saying that a boss killed by one leaving others with nothing discourages co-op. [opinion] https://enshrouded.featureupvote.com/suggestions/525247/allow-for-playerbased-quest-progression-see-dev-comments-in-thread
- Zenith and Asgard's Wrath 2: nothing researched; to my knowledge Asgard's Wrath 2 is single player. [own]
- [own] Complaints cluster on: progress lost by the guest; missing a story beat because someone else advanced it; a partner making a choice for you; being unable to hear the dialogue; puzzles already solved. Recommended: world state is shared and permanent for the room; every player present, and any later joiner, gets personal credit and the reward; story conversations are audible to all nearby and recorded in each journal; irreversible choices need each present player's gesture, or are framed per player; solved places can be replayed or at least show what happened; enemy health and attack tokens scale per player.

---

## 7. Signature Zelda devices to avoid [own]

- A green-clad, pointed-capped silent boy hero with a sword and shield; pointed ears as the sacred people.
- A triangle of three golden pieces, or any three-part golden relic named for power, wisdom and courage; three goddesses who made the world.
- A sword in a pedestal in a misty forest that only the chosen can draw, which glows near evil.
- A hero and princess reborn in an age-long cycle against a returning dark king; a princess who hides in disguise or prays to hold the evil back.
- A talking guide fairy or a companion who pops out to say "listen"; a snarky imp riding the hero.
- A great tree guardian as a kindly old face; a child forest folk who never grow up; mask-faced seed sprites hidden under rocks (especially close to any leaf-people hide-and-seek).
- An ocarina, a conducting baton, or a lyre for learned note sequences that warp, change time or weather; the item-raised-overhead pose with its rising four-note jingle; the puzzle-solved chime; the chest that opens with a swell.
- Heart containers and quarter-heart pieces; a row of hearts for health; a green stamina wheel; coloured gem currency in grass and pots; chickens that retaliate in a flock.
- The dungeon set of map, compass, small keys, boss key and one item; eye switches shot with arrows; boss title cards; a boss with one giant eye; hookshot, boomerang, bombs on bomb flowers as the signature tool set; bottles that hold fairies.
- A paraglider plus climb-anything plus activatable map towers in combination; glowing blue or orange shrines granting spirit orbs; a blood moon that respawns enemies; rune-slate powers (magnet, stasis, ice pillar, fuse, ultrahand); floating sky islands with a green-glowing right arm.
- A grotesque grinning moon on a countdown, a three-day loop, transformation masks with a scream.
- A great sea sailed with a talking boat; a twilight realm that turns the hero into a wolf.
- A sage for each element (forest, fire, water, shadow, spirit, light) awakened in a chamber.

Safe at the genre level: lock-and-key dungeons, a tool that opens the world, towers and lookouts, sacred music, relics, sleeping guardians. What identifies a copy is the exact shape, name, sound or combination.

---

## 8. Transferable principles

1. **Change the smallest effective action.** Evidence: Until You Fall's waggle detection, praised by testers. Here: a hit needs time above a low speed and some travel; wrist flicks do nothing, and big swings are not required.
2. **Weight is delay and settle, not slowness.** Evidence: Until You Fall's catch-up springs. Here: one spring per weapon class on the shared hands layer, visual only, so netplay sends the hand pose as now; strongest when the weapon is idle.
3. **Discrete, loud outcomes.** Evidence: Until You Fall; players swinging too hard signals weak feedback. Here: three damage tiers, each with its own sound, flinch and (with controllers) pulse; never rely on the pulse.
4. **Few attackers, long tells.** Evidence: Saints & Sinners caps grabbers at 2; indie token systems; Legendary Tales' chaos with groups. Here: one attack token per player, others circle in the front arc; a wind-up pose and a sound per creature, which also costs no draws.
5. **Stamina protects the unfit and creates tension.** Evidence: Saints & Sinners. Here: a soft stamina that weakens rather than blocks swings.
6. **Cut every interaction that is only a new way to fail.** Evidence: "Don't drop the sword"; Alyx's forgiving catch. Here: weapons return to the hip or back by themselves; loot pulls to the hand; no dropped quest items.
7. **Parry is a bonus, not a toll.** Evidence: Asgard's Wrath 2 moving off lock-and-key. Here: block, dodge-step, bow, throwing and environment all finish fights; parry finishes faster.
8. **A small chemistry beats many scripted cases.** Evidence: three rules in Breath of the Wild. Here: fire, water, frost and wind acting on wood, grass, creatures and held things, synced as events. Budget test time; Aonuma's warning about side effects applies.
9. **One tool per trial, taught, twisted, combined, examined.** Evidence: Brown's lock-and-key analysis. Here: a handful of compact sacred sites built from shared rock and masonry pools, each with one verb and one spatial idea; its guardian tests the verb.
10. **Many attractors at three scales, not paths between towers.** Evidence: CEDEC 2017. Here: audit the island from eye height; landmarks on peaks, occluding ridges and woods, small lures (smoke, glint, call) every minute or so of walking. Far cards carry the distant lures.
11. **Small cast, woven lives.** Evidence: Majora's Mask, Gothic. Here: about 20 named people on schedules with tint and prop variations, each tied to two others, a notebook of promises, no hard reset.
12. **Knowledge is free content.** Evidence: Outer Wilds, Tunic. Here: songs or gestures, overheard weaknesses, a learnable script, hours and seasons; recorded in the journal.
13. **Sacredness is restraint plus ritual done with your own body.** Evidence: the silence analyses, Ueda, the music-as-key tradition. Here: ambient audio drops out at holy places; no jokes, markers or combat there; kneel, ring, place, or hum-by-gesture, with all players able to take part.
14. **Comedy belongs to people with real needs.** Evidence: Groose's arc (opinion) and the Anju and Kafei web. Here: two or three recurring comic neighbours, one of whom gets a brave moment late.
15. **Design the finale first; each thread gives one visible, independent part of it.** Evidence: Mass Effect 2 was built around its ending; praise for allies arriving in Tears of the Kingdom. Here: flags that add allies, lights, bells, routes and song verses; works with any subset.
16. **End quietly, on changed places.** Evidence: Majora's Mask epilogue, peak-end rule. Here: a walkable morning after, built from moved NPCs, lit beacons and new lines.
17. **Plan for 20 to 40 minutes, with a finished beat every 10 to 20.** Evidence: Meta. Here: each quest step fits one sitting; save anywhere safe; the journal opens with "last time".
18. **Short text on things you hold; voice and gesture first.** Evidence: Until You Fall on UI, the TU Berlin study, the CHI PLAY nod paper. Here: journal pages of a few large lines and a picture; nod and shake as answers.
19. **Story progress is shared, credit is personal.** Evidence: Valheim and Divinity complaints. Here: see section 6.
20. **A weapon the player loves should not shatter.** Evidence: the durability debate. Here: variety comes from reach, weight, speed and what each does to the world (chop, hook, ring, burn), a few weapons deep, in a small fixed set of carry slots.
