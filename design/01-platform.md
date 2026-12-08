## 1. Platform decision

> **Covers:** the target device and the tech stack, and why.
> **Read this when:** someone proposes supporting a second platform or swapping a core library.

**WebXR, three.js, WebGL2.** Deployed as static files to `topherhunt.com/games/aurora` via GitHub Pages. She opens a URL.

Rejected alternatives, with reasoning preserved so we do not relitigate:

- **Unity WebXR Export** -- worst of both worlds. Unity WebGL's wasm/GC overhead on top of browser overhead, community-maintained, with open issues reporting ~45 FPS ceilings on standalone headsets.
- **Native APK (Unity/Godot) sideloaded** -- genuinely 3-5x more headroom (native does 300-500 draw calls and 1M+ tris/frame vs. WebXR's ~150-200 calls/eye and ~250-400k tris/eye). Rejected because it requires physical access to the headset plus developer mode on her Meta account. Note: hosting an APK on GitHub Pages does **not** work. Horizon OS has no install-from-browser path.
- **Native via Horizon Store private release channel** -- clean install experience, no content review, 200-user default. Rejected due to verified-developer-org bureaucracy and 90-day expiring invite URLs.
- **WebGPU /** `WebGPURenderer` **/ TSL** -- **explicitly dropped.** Quest Browser has offered WebGPU in WebXR since 146.0 (April 2026), labelled experimental, according to Meta's release notes; on our Quest 2 (browser 157) a WebGPU XR session hung both times we tried it. In three r187 the WebGPU backend's XR path also has no multiview, and three's node Renderer on WebGL2 measured about 50% more main thread per draw than `WebGLRenderer` (`design/47-multiview.md`). Brandon Jones (WebXR spec editor) states directly that WebGPU-in-WebXR is "not necessarily expected to be an automatic performance win vs. WebGL at this point" due to internal texture copies. **Consequence: shaders are GLSL via** `onBeforeCompile`**, not TSL.** A deliberate one-way door, walked through knowingly.

The porting escape hatch: terrain generation, hydrology, biome assignment, and placement are all plain math in Web Workers with no three.js dependency. If we ever hit a wall, that code ports to Godot 4 in a weekend and only the render layer is thrown away. **Keep the sim layer free of three.js imports.**

---
