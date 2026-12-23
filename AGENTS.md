# Project agent instructions

Run `npm run build` after each code change to ensure nothing was broken.

When the user asks to generate imagery for this project, use the project's OpenRouter image
harness (`tools/characters/openrouter.mjs`; which model is design/27, Stage 2) rather than Codex's built-in image-generation system. For simple, deliberately
small graphics such as pixel art, generate them deterministically in code instead. Keep generated
assets appropriate to their runtime use: small, stylized, and cheap to load when they are intended
for the Quest client.

For 3D meshes use TRELLIS.2 on Runware, then the sealed remesh and the adaptive tier, then rig on `rigTier` and ship through `shipSkinned`, whose head atlas weights the texels toward the face. The commands, in order, are in `design/27-creature-pipeline.md` "New meshes come from TRELLIS.2"; why each step is there is in `design/43-remesh.md`. A prop or held item is an entry in `tools/props/gen/items.json` and `tools/props/gen/make.mjs` takes it from words to `public/` (image, mesh, build, ship). All of it runs in this repo: never generate, mesh or store Aurora's art in pocket-game. Never Tripo. A model that ships joins a review batch so Topher can see the new ones together in `/models`: `node tools/models/batch.mjs <ids>` (`--latest` to add to the newest batch); `scripts/check-models.mjs` fails on an untagged one.

## Target: the Quest 2

The Meta Quest 2 (XR2 Gen 1, Adreno 650, 1832x1920 panel per eye) is the hardware every look and every frame rate is judged on: buttery means 80-90 fps on a Quest 2 at fbscale 1.0 (`_notes/perf-ledger.md`), and "is it sharp enough" means at its default eye buffer, about 16.2 px per degree (`design/05-rendering.md`). A Quest 3 is only a stronger device a player may own, never the yardstick.

## Netplay: everything that moves is synced

Every creature, creature behaviour, and anything else that moves or changes in the world must look the same to every player in the room, by default and from the first commit. A new creature or behaviour that runs only on one client is a bug, not a first step. Only cosmetic detail no player can compare may stay local, such as the exact phase of an animation clip. How: `_notes/creature-sync.md` (the score, anchors, releases, and the cave host for creatures in caves). If a design seems to need an exception, ask before building it.

## Draw calls: small and distant things share a pool

A new asset's far view is a card in the shared card pool (`src/v2/render/litter-cards.js`: one picture at the pool's 128 px via `addPicture`, a budget via `claim`), and its near view rides an existing instanced pool where one fits (the rocks' meshes via `Rocks.stones`, the deadwood's logs via `Deadwood.placedLogs`). A small or distant thing never gets a mesh, material or texture of its own: on the Quest each one is a draw per eye, every frame, for a few pixels. An InstancedMesh is hidden while it holds nothing (`mesh.visible = count > 0`), because three still binds its program and uniforms at count 0. The battery's draw audit (`src/v2/perf-audit.js`) lists whatever breaks this. If an asset seems to need a draw of its own, ask before building it.

## Held things: one layer with her hands

Her hands and everything they hold draw in the same layer, `heldLayer` in `src/v2/main.js`, in every pass: a hilt must run through her fist and her fingers must wrap a shield's bar, whether the layer is in the scene or in the menu's overlay pass (drawn after a depth clear). Anything new that is held, or drawn on or from a hand, joins `heldLayer` (a held kind rides the Hands pools, whose `over` group already lives there) and is posed at the same point in the frame as the hand meshes (`placeHeld`, after `hands.update`). Never give a held thing its own pass, depth clear, `depthTest: false` or `renderOrder` that her hands do not share. `tmp/gripshot` renders a hand holding the sword and shield to check a grip by eye.

## Performance work

The 80 FPS effort's status is `_notes/perf-ledger.md`. Its `NEXT` section at the top is the pending task; read the ledger before proposing any perf experiment and edit its facts in place after each trace.

## Go easy on the machine

Never start a process from inside a polling loop if the wait can happen in-process (a timer, or `Atomics.wait` in synchronous code). Where a loop must call a tool, such as a memory watchdog reading `ps`, give its full path (`/bin/ps`) and poll at 500 ms or slower: from Node, a bare name tries every `PATH` folder and each miss spends a process id, about 12 per call. **One remesh, bake or similar job may run here while nothing else heavy is running. Several of them, one after another or in parallel, go to Modal, as does any single job over a couple of minutes.** Each runs a little slower there, but they all run at once and leave this Mac's CPU alone. The runner is `tools/cloud/run.py` (its header says how; it has Blender). Tell Topher the expected cost first: every session shares one $10 limit. The island bake, the build and the gates stay local: at most two heavy ones at once per session, since other projects' sessions share this Mac and its 16 GB. Why: on 2026-12-18 the Mac hard-reset with a memory-controller error while several sessions meshed in parallel, memory was tight, and these loops were spending up to 13,000 process ids a minute. Neither is proven to be the cause; both are cheap to avoid.

## The comment ratchet

Comments in this repo run about 43% of non-blank JS lines, and they got there one well-meaning session at a time. That ratio is the reason a single discovery question can cost 100K tokens: answering "how does rock LOD work?" means reading `rocks.js` + `rock-bank.js` + `check-rocks.mjs`, and most of what gets read is prose. Every line you add is a line every future session pays to read.

**A comment states what is true now, not how it got that way.** The findings, the rejected alternatives, the measurements, the round-by-round tuning log -- those belong in `design/`, and chronology specifically belongs in `design/history/`. `design/` is the healthy part of this repo precisely because it enforces that split; the code comments became the journal `design/` refuses to be. Cite the doc (`DESIGN.md §N`) instead of restating it.

**When you change code, rewrite the comment that is now wrong.** Do not add a second comment beside it. Do not leave "previously we..." or "this used to...". If the comment and the code disagree, one of them is a bug.

**Earn the lines.** A trap that fails silently and photogenically is worth five lines explaining it -- that is the class of comment this codebase should keep. Restating what the next line plainly does is worth zero. When a header block grows past ~10 lines, that is the signal to move the body into `design/` and leave a pointer.

**Deleting is half the edit.** A refinement pass that is significantly net-additive without several genuinely new facts means you appended. Check the diff's `+`/`-` balance before you call the work done.
