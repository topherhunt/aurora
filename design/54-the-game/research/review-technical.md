**Verdict.** The plan is buildable. Three claims it rests on are wrong (the `s:` letter and "no server change", one shared leafkin village, no baked-hand link), and combat and Act 1 are bigger than written. Nothing was run in a browser or headset.

## Findings, most serious first

**1. `s:` already belongs to sleighs. Confirmed.**
- `src/v2/sleighs.js:154,159` takes every `s` entry, and `christmas.js:492` mints `s:` ids.
- `checkData` (`sleighs.js:98-103`) throws on anything that is not an 8-field sleigh array, so the first story fact would very likely throw inside `lasting.merge`, which runs from `syncTrust` (`main.js:3370`) and from save load (`main.js:1087`).
- Fix: use an unused letter (`q` looks free; grep before taking it).

**2. Story facts in `lasting` have the wrong lifecycle. "No server change" does not hold. Confirmed.**
- Load merges the save's facts and resends them without clearing (`main.js:1087-1088`), so loading an older save never rolls the story back.
- New Game does not clear `lasting`, on purpose (`main.js:935`, `1202-1232`), so a new game starts with the old story done.
- Joining any room pushes your save's facts into it. Two players with different saves get the union, irreversibly. One visit by a finished save completes a fresh partner's story and then writes itself into their save.
- The relay holds 4096 entries per room, shared with trees, wreaths, sleighs and so on, and evicts the least recently changed (`server/src/main.js:452, 464-473`). Set-once facts are exactly those. Clients resend on a new welcome, so this bites a late joiner in a long-lived room.
- Any client can write any id.
- Fix: put a run id in every story key; New Game mints a new one; a room adopts one run and a joiner from another is asked which to play; exempt story keys from eviction (a small server change). "Never runs backwards" can then hold within a run.

**3. "All twenty lead to the same village already" is false. Confirmed.**
- Each door seeds its own village: `villageSeed = () => keyHash(cameInBy.key)` (`main.js:4786-4788`). Residents, hobs, props, trust, flares and pets key off that door or seed.
- The travel gift as written would put her in village A and let her out of door B, with no way to see why it connects, and gift-giving leafkin would differ per door.
- Fix: give travel one hub village with a fixed seed (or make the gift a door picker at the exit), and save the chosen exit door. Decide this before stage 3.

**4. The "shared hit system and synced enemy layer" is mostly new work. Confirmed.**
- About nine separate consumers of `blades` exist (`main.js:6318-6451`, `10091-10170`).
- Giants have no HP; a cut only makes them flee (`giants.js:348`). Rumpuses count cumulative cuts but have no HP. Skeletons have no netplay at all (`skeletons.js:447`, no pending/apply).
- Only dragons have HP, and it is sent as absolute hp left (`dragons.js:1851-1855`). Two players hitting within the same round trip lose a blow. Scars expire with the 600 s anchor window.
- There is no swept hit test: only the current frame's five blade points are tested (`main.js:3141-3164`). Spears and axe heads at 72 Hz will tunnel thin targets, and parries will be worse.
- "Host" exists for caves only, as the lowest id present (`cave-host.js:114`), and a newly joined lower id takes over. Overworld creatures use per-player authority.
- Fix: build the layer on the rumpus pattern (cumulative per-client hit tallies, HP derived from them), store defeat as a story fact, and hand authority over from the last anchor. Sweep blade and haft against last frame's segment. Migrate only the new humanoids first.

**5. "Saved at once" cannot reuse `saveGame`. Confirmed.**
- `saveGame` (`main.js:996`) writes a full snapshot to the single slot. Calling it on each fact overwrites the bed or manual save mid-fight, so the death card returns her into the fight at low HP.
- A save with `hp <= 0` throws on load (`main.js:1068`).
- Fix: write story facts to their own localStorage key on set and merge it at boot (with the run id from finding 2).

**6. Finale visuals do not come for free. Confirmed, except frame cost, which is unmeasured.**
- "Existing flames plus one far card": a metres-wide fire at 1 km is only a few pixels at 16.2 px/deg. Lit cards are Lambert and fogged by default. Day haze keeps about 28% of a surface at 1 km (`clock.js:325`, `lighting.js:455`), night about 90%.
- It is feasible: copy the flares approach (unfogged, minimum 2 px, `flares.js:34-39, 134`), one instanced draw for eight fires. Ask Topher about that draw.
- The lakes will not mirror the fires. `mirror-water.js:134-238` reflects the baked skyline plus sun and moon only. Add up to eight point glints to that shader, or drop "mirrored" from the story.
- The frame is already 13.2-13.6 ms standing at spawn against 12.5 and is main-thread bound (`_notes/perf-ledger.md:11`). About seven guest groups, six enemies, a storm, and town and castle K0 nearby have no headroom. Stage 1's rough finale should include real skinned guests and the town loaded, not only plain shapes, or it proves nothing.

**7. Build order: Act 1 (stage 2) is the most underestimated. Judgement.**
- No stage names the dialogue/fact graph, guest book, painted map, named characters, the name-at-the-door mechanic or the inn chair as work. Stage 0 lists only facts, saving, fixes and sync, so all of it lands in "Act 1", along with the first full castle.
- The yeti coat answers "the Crown's cold". I found no cold mechanic in `vitals.js` or `saves.js`, and no stage builds one (suspected absent elsewhere).
- Fix: add a stage between 1 and 2 for the story engine, journal and `check-story`, proved on the Tobben quest.

**8. Chairs, turn rooms and the table. Confirmed.**
- The throne is built into the static castle shell (`castles/shell.js:729`) and is solid. Carrying it needs a story flag that omits it at build or rebuild, a new holdable item and a carry pose for something about 1.7 m tall. None exists.
- Castles are generated from seeds (`furnish.js:314`), so each "turn" room needs generator code that succeeds on every seed it is used for. K6 as "model for all" transfers less than it sounds. Pin one seed per castle in the gate.
- The table on unflattened ground needs keep-outs in each scatter separately (rocks, trees, deadwood, grass and so on, e.g. `main.js:6768`). The no-rebake hand list is otherwise fine.

**9. Desktop combat input. Confirmed.**
- Left click already takes, talks, fires the flare gun, strikes flint, eats and captures the mouse (`main.js:3828-3845, 8039`).
- Blades only exist above 3 m/s, so on desktop a mouse-look flick cuts and a still click does nothing.
- Fix: with a weapon in hand and nothing under the cursor, click plays a scripted swing with its own hit window; hold blocks. Shield blocking is already passive through `harm` and `shieldFor` (`main.js:1354-1358, 3217`), so no parry timing exists yet.

**10. `check-story` as described is not buildable from the dialogue as it is. Suspected (design).**
- Lines are free text with `when` predicates; nothing machine-readable says what a line claims.
- Walking conversations headless is feasible (`scripts/check-talk.mjs` already runs talk on the shipped towns).
- Fix: every claim-bearing line declares structured claims (`{child:'tobben', state:'missing'}`), and the gate checks those. Accept that untagged prose goes unchecked. "Two players in the room" means two fact and save states merged, which is where finding 2 would show up.

**11. Max HP 175. Confirmed.**
- `MAX_HP = 100` is a constant (`vitals.js:6`) behind the health constructor, heal and the hurt tint; also load validation (`main.js:1068`, which would reject 175), the HUD, the talk "hurt" test (`main.js:4664`), save migration (`saves.js`) and `check-vitals.mjs`.
- Fix: a per-player `maxHp` in the save with a migration, restored before `hp` is validated, and reset by New Game.

**12. "No link to a baked figure's hand exists" is false (good news). Confirmed.**
- `BakedBone.matrixWorld` reads two animation-texture rows on the CPU (`baked-puppet.js:800-808`); skeletons and giants already use it (`skeletons.js:511, 698`). Weapons can ride the Hands pools.
- The first bone read bakes the whole rig at once, so warm it up.
- The real limit is that baked puppets have no crossfades (`baked-puppet.js:6, 899`), so flinch and stagger will pop. Budget for clips that start near the guard pose.
- A new doorward mesh costs one more instanced draw per tier in use, per eye.

## Checked and sound
- The fact key format and value size fit the relay's validation.
- Gråkam's cellar really does share a cave system with the mouth at (-14,4) (system 4, checked against the shipped town plan with a throwaway script, since removed). Walkability inside was not checked.
- An unfogged light on a peak can be drawn at 1 km and beyond.
- The $20 budget: voice at about $0.20 per 100 lines (`_notes/conversation-and-quests.md:30`) makes 800 lines about $1.60, and the image and mesh prices leave room. It omits any Modal compute. There are only two adult voices for a large named cast.

## Not checked
The rest of the perf ledger beyond its first part, parts of `atlas.md`, aurora control, storm render cost, giant, dragon and Vetle frame cost, hob and cave-spider sync, stalkers, castle-folk sync and doorwards inside castle interiors, and the bow. No project files were edited.
