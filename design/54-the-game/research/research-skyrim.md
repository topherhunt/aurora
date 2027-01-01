# Research: Skyrim's design, and what carries over to a small VR island

## How to read this

- **[S]** marks a claim backed by a source listed here. Most player-complaint sources are forum posts, listicles or single reviews; treat them as opinion.
- **[K]** marks a claim from my own knowledge of the game that I did not verify this session. UESP (the best hard-fact wiki) refused automated fetches (403), so quest lists and counts are mostly [K].
- **[I]** marks my own inference or recommendation.
- Gaps: I found no developer source for how Bethesda spaces points of interest, no transcript of the GDC 2014 level-design talk (only its slides), no full text of the Radiant Story lecture (403; only search summaries), and no rigorous player survey beyond Steam achievement rates.

Island scale note [I, from repo docs]: the world box is 8 km and the island's mean coast radius 2.5 km (design/31-terrain-v3.md), so about 20 km2 of land, roughly half Skyrim's overworld. Walking speed is 1.45 m/s (src/player.js), so 500 m is about 6 minutes. Every spacing number below has to be converted into walking time, not metres.

## 1. Main quest

### Structure [K unless marked]
About 17 required quests plus 2 optional [S: https://en.uesp.net/wiki/Skyrim:Main_Quest, via search summary].

- **Act I.** Opening: you are a prisoner being carted to execution, a dragon destroys the town, you flee with a guide from one of two civil-war sides. Then: warn the local lord; fetch a tablet from a barrow (the tutorial dungeon, which also teaches the first shout word); watch a tower attacked, kill the first dragon, absorb its soul and learn you are the chosen one; a mountain shakes with voices calling you; climb to monks who train you; retrieve a horn, only to find a note from a secret ally.
- **Act II.** Meet the remnant of an order of dragonslayers; infiltrate an enemy embassy party (stealth, no gear); rescue an old scholar from the sewers of a thieves' city; reach a lost temple and read a prophetic wall; meet the old dragon mentor on the summit; get an Elder Scroll from a vast underground realm; use it at a wound in time to learn the anti-dragon shout and drive the villain off.
- **Act III.** Negotiate a truce in the civil war (skippable if the war is already won); trap a dragon in a city and make it fly you to the villain's portal; enter the warrior afterlife; fight beside three ancient heroes; kill the world-eater. Afterwards a dilemma: the order demands you kill your mentor.
- **Gating** is mostly by sequence, not level. The shout from each stage is the key to the next, and Season Unending ties the war into the main plot.

### What lands and what falls flat
- The opening hooks people and sets tone [S, search of review sites: https://www.thegamer.com/skyrim-most-memorable-moments/]. 72.2% finish the opening, 49.6% finish the first dungeon, 37.1% reach the mountain monks, 21.9% the embassy, 18.2% the prophetic wall [S: https://steamcommunity.com/stats/489830/achievements]; finishing is about 12% [S: same stats page via search summary]. Most players never see the ending.
- Loved: the first dragon, learning the mentor is a dragon when you believed all dragons evil, and the afterlife finale's location [S: search summaries of https://www.thegamer.com/skyrim-most-memorable-moments/, https://www.dualshockers.com/skyrim-best-story-quests/].
- Flat: the final boss is easy and the ending has no payoff; play carries on as if a side quest ended; the villain's motive is thin [S, individual opinion: https://www.thegamer.com/skyrim-alduin-plot-holes-problems/, https://tvtropes.org/pmwiki/review_comments.php?id=5239]. Some reviewers found the story told mainly through dialogue and journal rather than the player's own actions [S: https://en.wikipedia.org/wiki/The_Elder_Scrolls_V:_Skyrim].
- A student narrative review of the Dragonborn DLC (one opinion) argues a classic trigger-rise-climax shape with clear bottlenecks restores urgency and pacing inside an open world, and that its weakness was the base world never acknowledging the outcome [S: https://media.gdcvault.com/gdc2016/GameNarrativeReview/Williams_Game%20Narrative%20Review.pdf].

## 2. Factions and side quests

### Shapes [K]
| Line | Core quests | Shape |
|---|---|---|
| Companions (warriors) | 6, plus radiant jobs between | jobs, secret inner circle (lycanthropy), betrayal/massacre of the leader, revenge, leader |
| Mages' College | 8 | entry test, dig finds a dangerous artifact, research errands, villain seizes it, staff, leader |
| Thieves | about 11 | jobs, betrayal by the guild master, restore a sacred pact, leader |
| Assassins | about 12, plus radiant contracts | recruited because of something you did, family, betrayal, sanctuary burns, kill the emperor |
| Civil war (two sides) | about 8-10 each | repeated fort sieges, mirrored |

Hour estimates online disagree widely (10-30 h per line) and are not reliable [S: https://www.gamepressure.com/theelderscrollsvskyrim/how-long-does-it-take-to-complete-skyrim/zfce1f and blog summaries].

Join rates: College 31.5%, Companions 28.3%, Thieves 22.4%, war 18.0%; 29.8% get a demon-prince artifact; 21.2% do 50 small objectives [S: Steam stats above].

### Loved
- Assassins: widely ranked best; good pacing and you actually prove your worth [S: https://www.thegamer.com/skyrim-elder-scrolls-major-questline-worst-best-rank/]. [I] It also has a distinct verb (kill a specific person in a specific way), a home with characters, optional bonus conditions, and a shock that destroys the home.
- Demon-prince quests [K], and comic or genre-shift side quests: a drunken night you must reconstruct, a murder investigation. Praised for surprising premises and offering more than combat [S: https://www.denofgeek.com/games/best-skyrim-quests/, https://gamerant.com/skyrim-best-side-quests-where-find/]. [I] The pattern: self-contained, one strong hook, a twist, a unique reward, about 20-40 minutes.

### Criticized
- College: often called the weakest major line; repetitive, and you can head it in a few hours with little magic [S: https://www.thegamer.com/skyrim-ridiculous-storylines-hurt/, search summary; forum opinion].
- Leadership comes too fast and changes almost nothing; after the lines end, what remains is generic fetch and pest-control radiant jobs [S: https://forums.nexusmods.com/topic/496526-all-quests-are-essentially/page/5 and similar; opinion].
- Choices lack lasting consequence; the war's outcome barely changes the world [S: https://aiptcomics.com/2012/01/13/skyrim-the-illusion-of-choice/]. A dynamic civil war with shifting holds was cut late [S: https://www.pcgamer.com/games/the-elder-scrolls/skyrims-co-lead-designer-was-building-real-time-horse-and-cart-travel-and-a-dynamic-civil-war-we-were-pretty-disappointed-that-didnt-ship/].

### Radiant quests
A system that fills quest templates with a giver, a target and a place (biased to unvisited ones). Lead designer Bruce Nesmith said it was scaled back during development: job quests were restricted to givers where they make sense (innkeepers), players only tolerate so many that do not advance anything, and using it for the main story "would play horribly" [S, search summaries of https://gamesbeat.com/bethesdas-nesmith-reflects-on-the-difficult-birth-of-skyrims-radiant-story-system/; page itself not fetched].

## 3. Progression

- **Learn-by-doing skills** (18 skills; using a skill raises it, skill-ups raise the character level, each level gives health/magicka/stamina and a perk point) [K]. Praised for freedom to experiment without picking a class [S: https://www.gamesradar.com/games/the-elder-scrolls/im-grateful-skyrim-dumbed-down-the-elder-scrolls]. Nesmith says removing attributes drew almost no complaint [S: https://www.pcgamer.com/games/the-elder-scrolls/bethesda-veteran-says-less-rpg-complexity-in-the-elder-scrolls-series-is-good-actually-we-got-rid-of-attributes-in-skyrim-and-you-know-who-complained-almost-nobody].
- **Perks.** [I/K] Perks that add a new verb (slow time when aiming, shield charge, silent roll) feel like growth; "+20% damage" ranks are bookkeeping. Generalists or non-combat specialists can end up in weak builds [S: opinion, search summaries].
- **Shouts and word walls.** A wall in a remote place gives one word of a three-word power; a slain dragon's soul unlocks it [S: https://app.uesp.net/wiki/Skyrim:Shout, search summary]. Walls were planned from the start as scattered finds [S: https://elderscrolls.bethesda.net/en-AU/news/how-bethesda-game-studios-made-skyrims-dragon-language]. 32.4% learn a full three-word shout. [I] It is the best structure in the game: explore (find), fight (pay), and receive a new verb with a ritual of light and sound. Its weakness [K]: many shouts are too niche or on long cooldowns to matter.
- **Equipment** tiers (iron up to dragon) plus unique named artifacts [K]. [I] Named items with a story and an odd property are remembered; tier swaps are not.
- **Crafting.** Smithing, enchanting and alchemy reinforce each other into runaway power; grinding cheap items to level is encouraged; combined with level scaling, levelling non-combat skills can leave you outmatched [S, forum/mod-page opinion: https://forums.nexusmods.com/topic/904459-crafting-skills-overhaul, https://gamesradar.com/skyrim-player-explains-how-levelling-exploit-broke-their-whole-game]. Only 26% did even one of each craft [S: Steam].
- **Homes, titles, followers.** Buy a house, store and display trophies, be named a lord's champion (with house, bodyguard, weapon), marry [S: https://en.uesp.net/wiki/Skyrim:Houses, https://en.uesp.net/wiki/Skyrim:Thane via search summaries]. 31.1% bought a house. [I] A visible trophy shelf is progression that needs no numbers.
- **Level scaling.** A dev has called the previous game's scaling a mistake that Skyrim partly fixed [S: https://www.gamesradar.com/games/the-elder-scrolls/as-oblivion-remastered-introduces-new-fans-to-bethesdas-iconic-2006-rpg-ex-elder-scrolls-dev-admits-the-level-scaling-system-was-a-mistake-eventually-fixed-in-skyrim]. Skyrim locks a dungeon's level on first entry [K].

## 4. Combat

- **Classes** [K]: one-handed (sword, axe, mace, dagger), two-handed, bow, shield, destruction magic (fire burns, frost slows, shock drains magic) plus summon, heal, illusion; anything in either hand; power attacks cost stamina and stagger; dual casting [S: Wikipedia].
- **Stealth archery** is the famous default: long range, large sneak multiplier, safe [S: https://gamesradar.com/games/the-elder-scrolls/skyrim-player-shocked-to-find-theyve-spent-10-years-hating-the-rpgs-combat-all-because-theyve-been-accidentally-abusing-the-levelling-system-this-whole-time]. [I] It wins because it is the only style where positioning and aim matter.
- **Complaints:** clunky, "floaty" melee with little hit reaction; predictable dragons; airborne dragons hard for bows and magic to hit [S: https://en.wikipedia.org/wiki/The_Elder_Scrolls_V:_Skyrim]; most enemies just charge, and most fights end before tactics matter [S, user reviews: https://www.gamespot.com/the-elder-scrolls-v-skyrim/user-reviews/2200-588969/].
- **Dragons** spawn at random, attack towns, strafe and land [S: Wikipedia]. Thrilling first, then routine; one critic remembered only a few of 30+ [S, opinion: https://forums.escapistmagazine.com/threads/skyrim-made-dragon-slaying-boring.97307/]. 49.2% absorbed a soul. The first works because of the roar heard before the sight, guards reacting, and a new power afterwards [I].
- **Enemy families** [K]: undead (several ranks plus a boss who shouts), bandits (melee, archer, mage, chief), wolves/bears/cats, spiders, trolls, giants (passive unless approached), machines, goblin-like cave dwellers, dragons. [I] Variety comes from mixing roles within a family and from territory, more than from new species.

### VR
- Good: drawing a bow with a real arm, raising a shield, bashing, swinging a two-hander, a different spell per hand, and above all scale and presence. Worst: flat floating menus and subtitles [S: https://uploadvr.com/skyrim-vr-rift-vive-pc-review/].
- Bad: melee has no weight; fast swings can fail to register; motion fights read as arm flailing [S: https://steamcommunity.com/app/611670/discussions/0/2243300286289289353/, https://nexusmods.com/skyrimspecialedition/mods/31374, https://www.gameinformer.com/games/the_elder_scrolls_v_skyrim_vr/b/playstationvr/archive/2017/11/18/the-elder-scrolls-v-skyrim-vr-playstation-vr-game-informer-review.aspx].
- Mods: VRIK (visible body, holsters, gestures), HIGGS (hands that grab and collide), PLANCK (physical hits and body reactions), a radial spell/weapon wheel replacing menus, throwing [S: https://uploadvr.com/best-must-have-skyrim-vr-mods-more-immersive/, https://www.nexusmods.com/skyrimspecialedition/mods/33691, https://github.com/ashok0/enderalvr and forum summaries].

## 5. Exploration

- **Numbers** (developers' GDC 2013 talk): 16 sq mi (about 41 km2) overworld, 5 major cities, 37 towns/farms/villages, 300+ dungeons, 140+ points of interest, 7 dungeon kits for 400+ interior cells, about 90 staff of whom 8 level designers and 2 kit artists made the dungeons [S: https://www.gamedeveloper.com/design/skyrim-s-modular-approach-to-level-design]. The talk's counts overlap or include small sites; even at about 350 markers that is 8-9 per km2, a typical nearest-neighbour gap under 200 m [I].
- **Pace:** one article says meaningful content is at most about 60 s away and frames good spacing as rhythm: approach, discovery, reaching, resolving [S, one author: https://www.gamedeveloper.com/design/the-importance-of-content-spacing-and-level-design-in-free-roam-games-]. Forum figures of "every 40 seconds" are unsourced.
- **Sight lines** [K/I]: a single huge central mountain visible from nearly everywhere; smoke, ruins on ridges and standing stones as lures; roads that bend past things; a compass that shows nearby unknown markers. Mountains make the map feel bigger by blocking straight lines [S: https://en.wikipedia.org/wiki/The_Elder_Scrolls_V:_Skyrim].
- **Dungeon shape** [S/K]: low density at the start rising to a boss, then a quick exit [S: content-spacing article]. The usual trick is a one-way ledge or barred door at the end that opens back to the entrance [K]. Routes are mostly linear [S, opinion: https://gamerant.com/the-elder-scrolls-6-dungeons-oblivions-similar-skyrim-different/].
- **Kits** [S: modular talk]: a kit "adds up to far more than the sum of its parts"; players tire of repeated clutter faster than repeated architecture; mitigate by mixing kits, not tying a kit to one enemy type, and adding one unique element per place. Method: plan one unique hook and "the level's story", layout, gameplay, finish, with each pass done across all places before the next [S: https://www.slideshare.net/JoelBurgess/3-10gdc2014-iterativeleveldesignprocess].
- **Environmental storytelling** [K]: posed skeletons, a last note, a trap already sprung. Cheap, unvoiced, needs only props.
- **Books** [K: several hundred]. Lead designer Kurt Kuhlmann described them as making the world feel larger even to players who do not read them; skill books gave flavor a use [S: https://en.uesp.net/wiki/General:Reading_a_Video_Game_-_The_Books_of_Skyrim via search summary].

## 6. World-building method

- Lore is told from inside the world, by characters and authors with their own voices, never by a designer's voice; varied writers make it feel real [S: same UESP essay; https://en.uesp.net/wiki/General:Douglas_Goodall_Interview].
- Accounts conflict on purpose; developers call the unreliable narrator central [S: https://www.pcgamer.com/uk/the-battle-to-control-whats-fact-and-fiction-in-the-elder-scrolls-lore/, https://frvr.com/blog/news/skyrim-co-lead-says-the-rpgs-human-like-history-is-one-of-the-best-things-about-the-elder-scrolls-as-whats-real-is-very-rarely-confirmed/].
- Age comes from strata [K]: ruins of a vanished people, barrows of an older culture, an imperial layer, then the present. The current villain is an ancient story everyone thought was myth.
- The war presses on ordinary people through families split by side, guards' remarks, soldiers on roads, refugees, a religion banned by treaty [K]. Neither side is clean, deliberately [S: https://blog.uesp.net/?p=1990]. Its weakness is that resolving it changes little (section 2).

## 7. The feeling of the epic

- **Music:** main theme sung by a 30-voice choir layered to sound like 100+, in an invented language built to rhyme there and in translation [S: https://en.wikipedia.org/wiki/Dragonborn_(song), https://elderscrolls.bethesda.net/en-AU/news/how-bethesda-game-studios-made-skyrims-dragon-language]. Exploration music is quiet and slow, so the choir means something [K/I].
- **Scale and vista:** a reviewer in VR stresses that sense of space and small intimate moments survive weak graphics [S: UploadVR].
- **Ritual** [I]: each gain has a ceremony (words glow, wind, a soul streams into you; monks shout your name and the sky shakes).
- **Prophecy** [I]: a wall or song that foretold you, met before it is explained.
- **Solitude** [I]: long silent walks, weather, one light far off. The contrast between hearth and wild is what makes both.
- **Sound before sight** [I]: a distant roar, a voice from a mountain.

## 8. Do NOT copy (recognisably Skyrim) [K]

- The prisoner cart, "you're finally awake", a dragon interrupting an execution.
- The "Dragonborn"/chosen dragon-blooded hero who absorbs dragon souls.
- Shouts, three-word powers in a dragon language, word walls with glowing script.
- A black world-eating dragon prophesied to return; a wise old dragon on a summit who meditates; "kill your mentor" demanded by an old slayer order.
- Greybeard-like silent monks atop the highest mountain reached by a thousands-of-steps pilgrimage.
- A nordic civil war between an empire and native rebels; a jarl/thane/housecarl system under those names.
- Elder-Scroll-like artifacts that read time; a time wound.
- A warriors' mead-hall afterlife with a whale-bone bridge.
- A companions' hall built from an upturned ship with secret werewolves; a failing mages' college with a world-orb; a thieves' guild under a city serving a luck goddess; a black-hand assassin family with a password door and a corpse mother.
- Daedric-prince-style god quests under similar names; the draugr-and-barrow look with claw-key rotating-ring puzzles.
- "Arrow in the knee", stolen sweetroll, the constellation skill screen, standing stones granting star-sign blessings, the horned helmet and horned-helmet-and-choir key art, the "Fus Ro Dah" push.
- Zelda, since it is the other influence: triforce-like triples, a sacred blade drawn from a pedestal, a tiny fairy guide, heart containers, a recurring princess/hero/demon-king cycle, an ocarina-like instrument, seed collectibles from hidden spirits [I; the last matters because Aurora has leafkin].

## Transferable principles

Each: evidence, then application to the island.

1. **One landmark that means the ending.** The central peak orients and promises. Apply: the massif is visible from almost everywhere, changes visibly after each act, and holds the finale.
2. **Every major gain is a new verb.** Shouts are remembered, percentage perks are not. Apply: 6-10 powers or tools that change movement, combat and puzzles; few pure number ranks.
3. **Power = explore + prove + ritual.** Word wall plus soul. Apply: find a shrine, pass its trial, receive the gift with a shared, synced ceremony.
4. **The story gates on your new verb.** Each stage's gift opens the next. Apply: Zelda-style locks in the world that each gift opens, which also re-opens old places and multiplies a small map.
5. **Braid factions into the finale; do not leave them parallel.** Skyrim's lines ignore each other and the main plot. Apply: 3 threads, each yielding a thing the climax visibly uses (allies who arrive, a bell that rings, a bridge that stands).
6. **The world must answer.** Biggest repeated complaint. With unvoiced NPCs, reaction is cheap: changed gossip lines, banners, lights, repaired houses, fewer monsters on a road.
7. **Short, strongly shaped quests with a twist.** Loved side quests shift genre. Apply: 12-20 handmade quests of 15-30 minutes each with a different verb (investigate, escort, stalk, cook, herd, play a trick); humour lives here.
8. **Templates only for optional work, from a sensible giver.** Nesmith's correction. Apply: a tavern board with few repeatable jobs, never on the story path, targeting places not yet seen.
9. **Earn rank slowly and visibly.** Apply: titles that require deeds across several places and change how people treat you and what your home shows.
10. **Progression you can see on a shelf.** Homes and displays. Apply: a single home with trophy pegs, weapon rack, map table; fits a Minecraft-like inventory and needs no menus.
11. **No runaway loops, no world scaling to your level.** Apply: hand-set danger by region (coast safe, heights deadly), at most one light crafting step, hard caps.
12. **Make every weapon win somewhere.** Archery dominates because only it rewards skill. Apply: in VR, melee needs physical rules (parry timing, shields that matter, weak points, heavy weapons that need a real wind-up, hit reactions, haptics), and enemies need counters (armoured, flying, swarming, shielded). Do not let damage come from flailing: require swing speed and arc.
13. **Few species, many roles.** Apply: each mesh family gets 3-4 behaviours (charger, ranged, guard, leader that rallies) distinguished by tint, size and held item, so instancing still works.
14. **The great flying foe is rare and authored.** Random dragons become routine. Apply: the big one is seen often in the distance, fought only 3 times, each fight different; heard before seen.
15. **Kits plus one unique thing.** Apply: build 3-4 kits (cave, ruin, shrine, wreck or mine); every place gets one hook and one-line story; vary clutter most.
16. **Loop dungeons home.** Essential at 1.45 m/s: end with a one-way drop or gate to the entrance, and unlock a fast-travel point.
17. **Space by walking time, with rhythm.** At 1.45 m/s, 60 s is about 90 m. Apply: something to see or hear every 60-90 s on main paths (tiny finds), something to do every 4-5 minutes, and deliberate empty stretches before great vistas. Teleport and earned travel shorten repeats.
18. **Lore from mouths that disagree.** Apply: three short tellings of the founding event (a child's rhyme, a priest's carving, a creature's version), each partly right; the truth is revealed by a place, not a lecture. Keep texts very short: VR flat text panels are a known weak point, so carve them onto things in the world.
19. **Silence, then choir.** Apply: a few recorded choral stings reserved for gains and the finale; quiet ambience otherwise; one sung motif in an invented tongue of our own, introduced early as a lullaby and returned at the end. Cheap in draw calls and budget.
20. **End with an ending, early enough to reach.** Only about 12% finish Skyrim. Apply: a main line of 6-10 hours, an authored climax that escalates mechanically, an aftermath scene where the helped people gather, and a changed island to keep walking.
