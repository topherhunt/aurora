# Multiview

> **Covers:** what drawing both eyes in one pass was measured to buy here, why it is not in the game, when and how to try it again, and the WebGPU check left open.
> **Read this when:** someone proposes multiview, `OVR_multiview2`, or "halving the draw calls" as a frame-rate fix.

## What it is

In XR, three's `WebGLRenderer` draws the scene once per eye, so every draw call, program switch and uniform upload is paid twice. Multiview (`OVR_multiview2`) renders into a two-layer array texture and picks each eye's view matrix in the vertex shader by `gl_ViewID_OVR`, so each draw is issued once. It saves main-thread command issue and some driver and vertex work. It does not save fill: every pixel of both eyes is still shaded.

## What we tried

The Quest 2's browser exposes `OVR_multiview2`. A-Frame's three fork (super-three) had a multiview path (`multiviewStereo`), which we ran behind an opt-in `?multiview` flag from 3504a35 until A-Frame was removed. Getting the world to draw correctly under it took a shim (`src/v2/render/multiview-shim.js`, last at f6c9ecd) and four fixes:

- Fragment-stage `viewMatrix` reads, which multiview v1 rejects: the shim moved them to the vertex stage and declared `GL_OVR_multiview2`.
- The `#extension` line had to come before `layout(num_views)`.
- BatchedMesh per-object culling dropped `matrixWorld` under the per-eye `ArrayCamera` and hid the cave walls.
- The fork deferred texture uploads and never ran them, so data textures froze after the first frame.

## What it measured (`_notes/perf-ledger.md`)

- GL calls a frame halved.
- Render CPU fell about 1 ms: 5.8 to about 4.75 ms in one ambient headset session (a2630a7, multiview then plain), with js unchanged.
- Frame time did not move: about 19 to 20 ms either way, and 15 to 16 ms on the battery at fb 1.
- Standing still under multiview (battery 2026-11-15T21-19-16), terrain alone saved 5.7 ms with no main-thread change, all GPU time. Fill showed in trees and grass.

### Through three's node Renderer (`/renderer-bench`, Quest 2, 2026-11-26)

Two runs, 18-17-47 and 18-49-30 (`node scripts/renderer-bench-report.mjs <runId>`), the second with foveation 1 in every mode. They agree. Main-thread render ms for both eyes, then frame ms:

| mode | render @ 86 draws | render @ 250 | frame @ 250 | frame @ 86 + 6 ms js |
| --- | --- | --- | --- | --- |
| `WebGLRenderer` | 3.6 | 5.7 | 12.5 | 13.4 |
| node Renderer, WebGL2 | 3.75 | 7.5 | 19.9 | 16.2 |
| node Renderer, WebGL2 multiview | 3.35 | 6.6 | 14.3 | 14.4 |

- The node Renderer costs about 50% more main thread per draw than `WebGLRenderer`, and its frame cost grows faster still.
- Multiview halves its GL calls but saves under 1 ms of render; the per-object cost is its own JS, not GL. Its frame-time gain is mostly GPU-side, and it still loses to plain `WebGLRenderer`.
- WebGPU never produced a number: the session hung both times (see below).

So moving to the node Renderer to get multiview makes frames slower, not faster.

## Why it was dropped

- **The saving is real but small next to the frame.** The frame is main thread (js 5 to 8 ms, which multiview does not touch, plus render) and GPU. Halving the calls took about 1 ms off render. It did not touch js, fill or terrain GPU time.
- **A 1 ms saving cannot show at 19 to 20 ms.** The frame holds vsync only when js + rend is under about 7.5 ms and the GPU keeps up too. Above that, 1 ms is inside the battery's thermal drift (19 to 23.6 ms over a run).
- **It tied us to A-Frame's fork.** Vanilla `WebGLRenderer` (r187) has no multiview path, and dropping A-Frame to get current three removed it.
- **The shim was a steady source of bugs.** Each of the four fixes above was a silent rendering fault found after the fact.

The evidence does not show multiview cannot help. It shows it is not the lever while the frame is this far over budget. The comparison was also thin: one ambient session plus battery runs from different commits. Never checked: whether foveation and MSAA were still in effect under multiview. If foveation was off, the extra GPU work would have hidden the CPU saving.

## When to revisit

Any one of these:

- **The frame gets close to budget** after the main-thread and GPU cuts: js + rend near 7.5 ms and frames within about 1 to 2 ms of 12.5. Then the render saving decides whether the frame makes vsync.
- **Draw count grows** until render time is again the largest part of the main thread.
- **A cheap renderer path appears**: vanilla `WebGLRenderer` gains multiview, or the game moves to three's node `Renderer` for some other reason (see below).

## How to retest

1. **Synthetic first.** `/renderer-bench` (`src/renderer-bench.js`) draws a scene shaped like the census through the node Renderer's WebGL2 backend with and without multiview, beside `WebGLRenderer` and WebGPU, on current three with no shim. It answers what multiview saves per draw, not what it saves in the world.
2. **The world, on a scratch branch only.** Alias `"three": "npm:super-three@0.185.0"`, restore the shim from git with `git show f6c9ecd:src/v2/render/multiview-shim.js`, and turn on the fork's `multiviewStereo` renderer option behind a URL flag. This goes back to an older three, so it is a measurement, not something to ship.
3. **Measure it properly:**
   - Same spot, same weather, fb 1.
   - Multiview and plain alternated within one session, several rounds each.
   - GPU utilisation from the OVR Metrics Tool.
   - Confirm in the trace that foveation and MSAA are active under multiview, and that the census counts its draws.
4. **Adopt only if frame time moves.** Two ways to ship it on current three:
   - **Patch `WebGLRenderer`'s XR loop ourselves**, porting the fork's multiview path, with the shim's shader rewrites. Cost: we maintain a renderer patch, and the four fixes above show what that patch would involve.
   - **Move to three's node `Renderer` (`WebGPURenderer`)**: measured slower than what we have (above). Its WebGPU backend has no XR multiview in r187 either. It would also mean rewriting every hand-written GLSL and `onBeforeCompile` patch as TSL node materials, reversing `design/01-platform.md`.

## WebGPU: one last check, not taken

On our Quest 2 (OculusBrowser 157) the bench's `gpu` mode hung in both runs and left no trace. Meta still labels WebGPU in WebXR experimental. Plain WebGPU draws are not expected to beat `WebGLRenderer` anyway: they go through the same node Renderer front end that cost the extra main thread above, with no multiview.

The one result that could change the picture is **render bundles**: three's `BundleGroup` (`three/webgpu`, WebGPU backend only) records static draws once and replays them for almost no main-thread cost, and most of the world's draws are static. If it worked in XR it could take a few ms off render; it would not touch js or fill. Deliberately not built or tested. If it is ever worth a try:

1. Run `/renderer-bench?only=gpu` first. Each step now also goes to the client log (`devops/fetch-traces.sh`, then `tmp/traces/client-log.txt`), so a hang names the step it stopped at. If WebGPU XR still hangs, stop there.
2. Only if it runs, add a `gpu-bundle` mode with the static objects in a `BundleGroup`. Render near 1 ms at 250 draws would justify thinking about a migration; anything near the node Renderer's numbers closes the question.

Even a good number only ships once Quest Browser enables WebGPU in WebXR by default.
