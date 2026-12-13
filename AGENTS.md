# Project agent instructions

Run `npm run build` after each code change to ensure nothing was broken.

When the user asks to generate imagery for this project, use the project's OpenRouter image
harness (`tools/characters/openrouter.mjs`; which model is design/27, Stage 2) rather than Codex's built-in image-generation system. For simple, deliberately
small graphics such as pixel art, generate them deterministically in code instead. Keep generated
assets appropriate to their runtime use: small, stylized, and cheap to load when they are intended
for the Quest client.

For 3D meshes use TRELLIS.2 on Runware, then the sealed remesh (`design/27-creature-pipeline.md`, `design/43-remesh.md`). Never Tripo.

## Netplay: everything that moves is synced

Every creature, creature behaviour, and anything else that moves or changes in the world must look the same to every player in the room, by default and from the first commit. A new creature or behaviour that runs only on one client is a bug, not a first step. Only cosmetic detail no player can compare may stay local, such as the exact phase of an animation clip. How: `_notes/creature-sync.md` (the score, anchors, releases, and the cave host for creatures in caves). If a design seems to need an exception, ask before building it.

## Performance work

The 80 FPS effort's status is `_notes/perf-ledger.md`. Its `NEXT` section at the top is the pending task; read the ledger before proposing any perf experiment and edit its facts in place after each trace.

## The comment ratchet

Comments in this repo run about 43% of non-blank JS lines, and they got there one well-meaning session at a time. That ratio is the reason a single discovery question can cost 100K tokens: answering "how does rock LOD work?" means reading `rocks.js` + `rock-bank.js` + `check-rocks.mjs`, and most of what gets read is prose. Every line you add is a line every future session pays to read.

**A comment states what is true now, not how it got that way.** The findings, the rejected alternatives, the measurements, the round-by-round tuning log -- those belong in `design/`, and chronology specifically belongs in `design/history/`. `design/` is the healthy part of this repo precisely because it enforces that split; the code comments became the journal `design/` refuses to be. Cite the doc (`DESIGN.md §N`) instead of restating it.

**When you change code, rewrite the comment that is now wrong.** Do not add a second comment beside it. Do not leave "previously we..." or "this used to...". If the comment and the code disagree, one of them is a bug.

**Earn the lines.** A trap that fails silently and photogenically is worth five lines explaining it -- that is the class of comment this codebase should keep. Restating what the next line plainly does is worth zero. When a header block grows past ~10 lines, that is the signal to move the body into `design/` and leave a pointer.

**Deleting is half the edit.** A refinement pass that is significantly net-additive without several genuinely new facts means you appended. Check the diff's `+`/`-` balance before you call the work done.
