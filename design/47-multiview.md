# Multiview

> **Covers:** what drawing both eyes in one pass was measured to buy here, why it is not in the game, and when and how to try it again.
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
   - **Move to three's node `Renderer` (`WebGPURenderer`)**. Its WebGL2 backend supports XR multiview over `OVR_multiview2` (`XRManager`'s `multiview` flag), so this does not need WebGPU on the headset. Its WebGPU backend does not support multiview in r187 (it warns and turns it off). Cost: every hand-written GLSL and `onBeforeCompile` patch (terrain, water, grass, trees, cards, the dissolve) is rewritten as TSL node materials. That reverses the decision recorded in `design/01-platform.md`.
