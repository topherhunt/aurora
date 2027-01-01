// The perf trace: one debug-panel press runs the battery in perf-suite.js --
// takes groups of layers away, measures each state, drills into the groups that
// mattered -- and POSTs the result to /__trace on the dev server (vite.config.js) or /trace on
// the deployed relay (server/src/main.js), so a headset with no devtools can be
// profiled by sitting still for a minute. record-trace.js shares the HUD and upload.
// Read the result with `node scripts/trace-report.mjs`.
//
// Baselines are re-measured between states and every saving is taken against
// the baseline INTERPOLATED to that state's moment, because a Quest warms up and
// throttles over a run and a fixed baseline would read the drift as a cost. The
// groups run forward and then in reverse for the same reason, and the two
// rounds' disagreement is reported as the measurement's own error bar.

import * as THREE from 'three'
import { reportWarning } from './log-ship.js'
import { keepsLap, SPIKES } from './spikes.js'
import { MEASURE_MS, BASELINE_EVERY, DRILL_MIN_MS, MAX_DRILL, ALWAYS_DRAWN, BALLAST_MS, SUITE } from './perf-suite.js'

const ENDPOINT = import.meta.env.DEV ? '/__trace' : '/trace'
// Presses this soon after the start are the press that started it (the trigger is still down).
const ABORT_GRACE_MS = 1500
const DONE_SHOWN_MS = 12000
const MAX_FRAMES = 1024
// A sample runs past MEASURE_MS until it has this many frames, so a slow desktop still yields a p95.
const MIN_FRAMES = 30
// A stage's mean lap under this many ms is left out of its sample (keepsLap).
const STAGE_FLOOR = 0.1
// The ballast is sized before the first step: its loop count doubles from CAL_FIRST until the frame is BALLAST_MS over the
// bare one, then is bisected CAL_BISECTS times. Each count is measured for CAL_MS after CAL_SETTLE_MS.
const CAL_FIRST = 4
const CAL_MAX = 4096
const CAL_BISECTS = 3
const CAL_SETTLE_MS = 200
const CAL_MS = 400
const CAL_MIN_FRAMES = 12

const _pos = new THREE.Vector3()
const _quat = new THREE.Quaternion()

export const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
export const r2 = (v) => Math.round(v * 100) / 100

/** Where `camera` faced in the last render, in whole degrees: yaw as a rotation about y (0 looks down -z, 90 down -x), pitch up positive. */
export function lookAngles(camera) {
  const e = camera.matrixWorld.elements
  return {
    yaw: Math.round(THREE.MathUtils.radToDeg(Math.atan2(e[8], e[10]))),
    pitch: Math.round(THREE.MathUtils.radToDeg(Math.atan2(-e[9], Math.hypot(e[8], e[10])))),
  }
}

/** POSTs a finished trace; resolves to the id the server filed it under. A failure rejects and also goes to the relay's client log, the one place a lost trace can be seen from afterwards. */
export async function postTrace(trace) {
  try {
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(trace) })
    if (!res.ok) throw new Error(`${ENDPOINT} answered ${res.status}: ${(await res.text()).slice(0, 120)}`)
    return (await res.json()).id
  } catch (err) {
    reportWarning(`[trace] upload failed: ${err.message}`)
    throw err
  }
}

/** A text strip floating below the gaze, shared by the traces; redrawn only when the text changes so it stays one draw call. */
export class TraceHud {
  constructor(camera) {
    const canvas = document.createElement('canvas')
    canvas.width = 768
    canvas.height = 96
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.tex = new THREE.CanvasTexture(canvas)
    this.tex.colorSpace = THREE.SRGBColorSpace
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.6, 0.075),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, depthTest: false, depthWrite: false }),
    )
    this.mesh.position.set(0, -0.3, -1.2)
    this.mesh.renderOrder = 999
    this.mesh.visible = false
    this.text = ''
    camera.add(this.mesh)
  }

  show(text, color) {
    this.mesh.visible = true
    if (text === this.text) return
    this.text = text
    const { canvas, ctx } = this
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = 'rgba(10,16,28,0.8)'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = color
    ctx.font = '38px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, canvas.width / 2, canvas.height / 2)
    this.tex.needsUpdate = true
  }

  hide() { this.mesh.visible = false }
}

/**
 * A fixed dose of GPU work: one triangle over each eye that runs `steps` rounds of trigonometry a pixel and blends in
 * nothing. It tests no depth, so it costs the same whatever else is drawn.
 */
export class Ballast {
  constructor(camera) {
    this.steps = 0
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const uSteps = { value: 0 }
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uSteps },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform int uSteps;
        void main() {
          vec2 p = gl_FragCoord.xy * 0.013;
          float a = 0.0;
          for (int i = 0; i < uSteps; i++) {
            p = vec2(sin(p.y * 1.7 + a), cos(p.x * 1.3 - a));
            a += p.x * p.y;
          }
          gl_FragColor = vec4(vec3(fract(a)), 0.0);
        }`,
      transparent: true, depthTest: false, depthWrite: false,
    }))
    this.mesh.name = 'ballast'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 998
    this.mesh.visible = false
    // An offscreen pass draws it too, where it must cost nothing a row could take away.
    this.mesh.onBeforeRender = (renderer, scene, cam) => {
      const main = renderer.xr.isPresenting ? renderer.xr.getCamera().cameras.includes(cam) : renderer.getRenderTarget() === null
      uSteps.value = main ? this.steps : 0
    }
    camera.add(this.mesh)
  }

  set(steps) {
    this.steps = steps
    this.mesh.visible = steps > 0
  }
}

/** Baselines on either side of `t`, linearly interpolated; one side alone when the other does not exist. */
function baselineAt(bases, t, field) {
  let before = null
  let after = null
  for (const b of bases) {
    if (b.t <= t) before = b
    else if (!after) after = b
  }
  if (!before && !after) throw new Error('perf trace: no baseline sample to compare against')
  if (!before) return after[field]
  if (!after) return before[field]
  const f = (t - before.t) / (after.t - before.t)
  return before[field] + (after[field] - before[field]) * f
}

export class PerfTrace {
  /**
   * host: {
   *   camera,                         the head, for the HUD and for movement during a sample
   *   gpuTake(),                      mean GPU ms per frame since the last call, or null (gpu-timer.js)
   *   xrSamples(),                    the last MSAA rebuild's GL readback { asked, got, complete }, or null if none ran (ab-switch.js)
   *   spikes(),                       the Spikes instance, whose laps for the current frame are summed per stage
   *   census,                         a Census (perf-census.js), run once with every layer on for the per-layer table
   *   audit,                          a DrawAudit (perf-audit.js), taken on one unmeasured frame at the end of every step
   *   toggles,                        main.js questToggles, read only
   *   setToggle(key, on),             flip a row to `on` the way its button would
   *   present(key),                   whether the row's layer exists in this room; drills on absent layers are skipped
   *   anyPress(),                     whether any controller button went down this frame
   *   hidePanel(),                    close the menu, whose stats texture would be measured too
   *   context(),                      what to record about where and how the run happened
   *   open(), scene(),                what is open in front of her, or null; the moment as a sceneContext (scene-context.js)
   *   play(clip, rate, gain), pulse(intensity, ms)
   *   refresh(),                      repaint the debug row that shows label()
   * }
   */
  constructor(host) {
    this.host = host
    this.state = 'idle' // 'idle' | 'running' | 'saving' | 'done' | 'failed'
    this.status = ''
    this.trace = null
    this.suite = SUITE
    this.frameMs = new Float32Array(MAX_FRAMES)
    this.hud = new TraceHud(host.camera)
    this.ballast = new Ballast(host.camera)
    this.lastAt = 0
  }

  get running() { return this.state === 'running' }

  /** The value of a debug row: the last run's, or `press` on the row of a `suite` that was not the last run. */
  label(suite = this.suite) {
    if (suite !== this.suite) return 'press'
    if (this.state === 'running') return `step ${this.trace.samples.length + 1}`
    return this.status || 'press'
  }

  /** Runs `suite`, a { name, groups } of perf-suite.js. */
  start(suite = SUITE) {
    if (this.state === 'running' || this.state === 'saving') return
    this.suite = suite
    const { toggles } = this.host
    for (const g of suite.groups) {
      for (const key of [...g.off, ...g.drill.flatMap((d) => d.off)]) {
        if (!(key in toggles)) throw new Error(`perf-suite.js names toggle "${key}", which main.js questToggles does not have`)
      }
    }
    this.host.hidePanel()
    this.baseline = { ...toggles }
    const now = performance.now()
    this.startedAt = now
    this.trace = {
      startedAt: new Date().toISOString(),
      suite: { name: suite.name, SETTLE_MS: suite.settleMs, MEASURE_MS, BASELINE_EVERY, DRILL_MIN_MS, MAX_DRILL, ALWAYS_DRAWN },
      context: this.host.context(),
      scene: this.host.scene(),
      // { targetMs, bareMs, steps, ms, ladder: [[steps, frame ms]] } once sized: `steps` is the count every loaded step ran, `ms` the frame it gave.
      ballast: null,
      samples: [],
    }
    const groups = suite.groups.filter((g) => !g.bare || BALLAST_MS > 0)
    const step = (round) => (g) => ({ kind: 'group', name: g.name, off: g.off, bare: g.bare === true, swap: g.swap === true, round })
    this.queue = this.withBaselines(groups.map(step(1)), true)
    this.queue.splice(1, 0, { kind: 'census', name: 'census', off: [] })
    this.queue.push(...this.withBaselines(groups.filter((g) => !g.once).map(step(2)).reverse(), false))
    this.drilled = false
    this.state = 'running'
    this.host.play('uiPop', 1, 0.4)
    this.lastAt = now
    this.load = 0
    this.cal = BALLAST_MS > 0 ? { at: now, n: 0, sum: 0, bareMs: null, lo: 0, hi: null, bisects: 0, ladder: [] } : null
    if (!this.cal) this.begin(now)
  }

  /** Measures the bare frame, then one ballast count a call until the count is found, and starts the first step. */
  calibrate(now, ms) {
    const c = this.cal
    this.hud.show('TRACE  sizing the load  hold still', '#ffd27a')
    const settle = c.bareMs === null ? this.suite.settleMs : CAL_SETTLE_MS
    if (now - c.at < settle) return
    c.sum += ms
    c.n++
    if (now - c.at < settle + CAL_MS || c.n < CAL_MIN_FRAMES) return
    const mean = c.sum / c.n
    let steps = CAL_FIRST
    if (c.bareMs === null) c.bareMs = mean
    else {
      const tried = this.ballast.steps
      c.ladder.push([tried, r2(mean)])
      if (mean - c.bareMs >= BALLAST_MS) c.hi = tried
      else c.lo = tried
      if (c.hi === null) {
        if (tried >= CAL_MAX) throw new Error(`the ballast at ${tried} steps added ${r2(mean - c.bareMs)} ms, short of ${BALLAST_MS}`)
        steps = tried * 2
      } else if (c.hi - c.lo <= 1 || c.bisects === CAL_BISECTS) {
        this.trace.ballast = { targetMs: BALLAST_MS, bareMs: r2(c.bareMs), steps: tried, ms: r2(mean), ladder: c.ladder }
        this.load = tried
        this.cal = null
        this.begin(now)
        return
      } else {
        c.bisects++
        steps = Math.round((c.lo + c.hi) / 2)
      }
    }
    this.ballast.set(steps)
    c.at = now
    c.n = c.sum = 0
  }

  /** `steps` with a baseline after every BASELINE_EVERY of them and at the end, and at the start when `lead`. */
  withBaselines(steps, lead) {
    const out = lead ? [{ kind: 'base', name: 'baseline', off: [] }] : []
    steps.forEach((s, i) => {
      out.push(s)
      if ((i + 1) % BASELINE_EVERY === 0 || i === steps.length - 1) out.push({ kind: 'base', name: 'baseline', off: [] })
    })
    return out
  }

  begin(now) {
    this.step = this.queue.shift()
    this.applyState(this.step.off)
    // The census counts the frame's draws and GL calls, which the ballast would add to.
    this.ballast.set(this.step.bare || this.step.kind === 'census' ? 0 : this.load)
    this.stepAt = now
    this.n = 0
    this.js = this.render = this.calls = this.tris = this.uploadCalls = this.uploadBytes = 0
    this.stages = {}
    this.worstMs = 0
    this.worstStages = {}
    this.host.gpuTake()
    this.moveM = this.turnRad = 0
    this.pos0 = null
  }

  applyState(off) {
    const { baseline } = this
    for (const key of Object.keys(baseline)) {
      if (typeof baseline[key] !== 'boolean') continue
      const want = baseline[key] && !off.includes(key)
      if (this.host.toggles[key] !== want) this.host.setToggle(key, want)
    }
  }

  /** Every frame, after the main render. `f` is { jsMs, renderMs, calls, tris }. */
  frame(f) {
    try {
      this.advance(f)
    } catch (err) {
      // Once, not every frame: the run is over and the world is put back.
      this.unhook()
      this.unload()
      if (this.state === 'running') this.applyState([])
      this.end('failed', 'FAILED', `TRACE FAILED: ${err.message}`.slice(0, 44), '#ff6b6b')
      throw err
    }
  }

  advance(f) {
    const now = performance.now()
    const ms = now - this.lastAt
    this.lastAt = now
    if (this.state === 'done' || this.state === 'failed') {
      if (now - this.endedAt > DONE_SHOWN_MS) this.hud.hide()
      return
    }
    if (this.state !== 'running') return
    if (now - this.startedAt > ABORT_GRACE_MS && this.host.anyPress()) {
      this.finish(now, true)
      return
    }
    if (this.cal) {
      this.calibrate(now, ms)
      return
    }
    const into = now - this.stepAt
    const { settleMs } = this.suite
    const left = Math.ceil((this.queue.length * (settleMs + MEASURE_MS) + Math.max(0, settleMs + MEASURE_MS - into)) / 1000)
    const what = this.step.kind === 'base' ? 'baseline' : this.step.kind === 'census' ? 'census' : this.step.swap ? this.step.name : `${this.step.name} off`
    this.hud.show(`TRACE ${this.trace.samples.length + 1}  ${what}  ~${left}s${this.drilled ? '' : '+'}  hold still`, '#ffd27a')
    if (into < settleMs) return
    if (this.host.audit.armed) {
      this.bank(now, this.host.audit.take(f))
      if (!this.queue.length && !this.drilled) this.queueDrill()
      if (this.queue.length) this.begin(now)
      else this.finish(now, false)
      return
    }

    const cam = this.host.camera
    cam.getWorldPosition(_pos)
    cam.getWorldQuaternion(_quat)
    if (!this.pos0) {
      this.host.gpuTake()
      this.pos0 = _pos.clone()
      this.quat0 = _quat.clone()
      if (this.step.kind === 'census') this.host.census.begin()
    } else if (this.n < MAX_FRAMES) {
      this.frameMs[this.n] = ms
      this.js += f.jsMs
      this.render += f.renderMs
      this.calls += f.calls
      this.tris += f.tris
      this.uploadCalls += f.uploadCalls
      this.uploadBytes += f.uploadBytes
      const { names, ms: lapMs, n: laps } = this.host.spikes()
      for (let i = 0; i < laps; i++) this.stages[names[i]] = (this.stages[names[i]] ?? 0) + lapMs[i]
      if (ms > this.worstMs) {
        this.worstMs = ms
        this.worstStages = {}
        for (let i = 0; i < laps; i++) this.worstStages[names[i]] = (this.worstStages[names[i]] ?? 0) + lapMs[i]
      }
      if (this.host.census.active) this.host.census.frame()
      this.moveM = Math.max(this.moveM, _pos.distanceTo(this.pos0))
      this.turnRad = Math.max(this.turnRad, _quat.angleTo(this.quat0))
      this.n++
    }
    if (into < settleMs + MEASURE_MS || this.n < MIN_FRAMES) return
    // The sample is measured; the next frame is drawn under the audit's hooks and banks the step.
    this.censusOut = this.step.kind === 'census' ? this.host.census.end() : null
    this.host.audit.arm()
  }

  /** Takes the census and audit hooks off, whichever are on. */
  unhook() {
    if (this.host.census.active) this.host.census.end()
    if (this.host.audit.armed) this.host.audit.disarm()
  }

  /** Takes the ballast away and ends its sizing. */
  unload() {
    this.cal = null
    this.ballast.set(0)
  }

  bank(now, drawn) {
    const { n } = this
    const sorted = Array.from(this.frameMs.subarray(0, n)).sort((a, b) => a - b)
    const mean = sorted.reduce((s, v) => s + v, 0) / n
    const stages = {}
    for (const [k, v] of Object.entries(this.stages)) if (keepsLap(k, v / n, STAGE_FLOOR)) stages[k] = r2(v / n)
    // Where this step stood and faced and its sky, which a replay on the desktop has to match.
    const { at, look, clock, weather } = this.host.context()
    this.trace.samples.push({
      at, look, clock, weather, open: this.host.open(),
      census: this.censusOut,
      // One frame's draws by layer and name, taken after the measured frames (perf-audit.js).
      drawn,
      kind: this.step.kind, name: this.step.name, round: this.step.round ?? null,
      ballast: this.ballast.steps,
      swap: this.step.swap === true,
      off: this.step.off.filter((k) => this.baseline[k]),
      alreadyOff: this.step.off.filter((k) => !this.baseline[k]),
      t: r2(now - this.startedAt - MEASURE_MS / 2),
      frames: n,
      ms: r2(mean), p50: r2(quantile(sorted, 0.5)), p95: r2(quantile(sorted, 0.95)), max: r2(sorted[n - 1]),
      jsMs: r2(this.js / n), renderMs: r2(this.render / n),
      // The frame interval no js or render lap explains: compositor, GPU and vsync wait.
      gpuMs: this.gpuMs(),
      waitMs: r2(Math.max(0, mean - this.js / n - this.render / n)),
      // Proof of the MSAA count each step drew at: `got` is 2 as shipped, 4 on the `msaa4` steps and 0 on the `msaa0` steps, `complete` true throughout.
      xrSamples: this.host.xrSamples(),
      stages,
      // The slowest frame of the sample and where its laps went: what a stall was, without a record trace.
      worst: { ms: r2(this.worstMs), stages: Object.fromEntries(Object.entries(this.worstStages).filter(([, v]) => v >= SPIKES.floor).map(([k, v]) => [k, r2(v)])) },
      calls: Math.round(this.calls / n), tris: Math.round(this.tris / n),
      // Buffer and texture uploads per frame: how many GL calls, and kilobytes sent.
      upCalls: r2(this.uploadCalls / n), upKb: r2(this.uploadBytes / n / 1024),
      moveCm: Math.round(this.moveM * 100), turnDeg: Math.round(THREE.MathUtils.radToDeg(this.turnRad)),
    })
  }

  gpuMs() {
    const ms = this.host.gpuTake()
    return ms === null ? null : r2(ms)
  }

  /** Per non-baseline sample, frame and CPU ms saved against the drift-corrected baseline. */
  savings() {
    const bases = this.trace.samples.filter((s) => s.kind === 'base')
    return this.trace.samples.filter((s) => s.kind === 'group' || s.kind === 'drill').map((s) => ({
      name: s.name, kind: s.kind, round: s.round,
      savedMs: r2(baselineAt(bases, s.t, 'ms') - s.ms),
      savedP50: r2(baselineAt(bases, s.t, 'p50') - s.p50),
      savedJsMs: r2(baselineAt(bases, s.t, 'jsMs') - s.jsMs),
      savedRenderMs: r2(baselineAt(bases, s.t, 'renderMs') - s.renderMs),
      savedCalls: Math.round(baselineAt(bases, s.t, 'calls') - s.calls),
      savedTris: Math.round(baselineAt(bases, s.t, 'tris') - s.tris),
      savedUpCalls: r2(baselineAt(bases, s.t, 'upCalls') - s.upCalls),
      savedUpKb: r2(baselineAt(bases, s.t, 'upKb') - s.upKb),
    }))
  }

  queueDrill() {
    this.drilled = true
    const saved = this.savings()
    const meanSaved = (name) => {
      const rows = saved.filter((r) => r.kind === 'group' && r.name === name)
      return rows.reduce((s, r) => s + r.savedP50, 0) / rows.length
    }
    const guilty = this.suite.groups
      .map((g) => ({ g, saved: meanSaved(g.name) }))
      .filter(({ saved }) => saved >= DRILL_MIN_MS)
      .sort((a, b) => b.saved - a.saved)
      .map(({ g }) => g.drill
        .map((d) => ({ kind: 'drill', name: `${g.name}/${d.name}`, off: d.off }))
        .filter((d) => d.off.some((k) => this.host.present(k))))
    // Round-robin across the guilty groups, costliest first within each, so the cap trims every group's tail and no
    // group is starved by a bigger one ahead of it. A ladder's rungs are nested, so any prefix is still valid.
    const drill = []
    for (let rung = 0; guilty.some((d) => rung < d.length); rung++) for (const d of guilty) if (rung < d.length) drill.push(d[rung])
    this.trace.drillSkipped = drill.slice(MAX_DRILL).map((d) => d.name)
    if (drill.length) this.queue.push(...this.withBaselines(drill.slice(0, MAX_DRILL), false))
  }

  finish(now, aborted) {
    this.unhook()
    this.unload()
    this.applyState([])
    this.trace.aborted = aborted
    this.trace.seconds = r2((now - this.startedAt) / 1000)
    this.trace.savings = this.trace.samples.some((s) => s.kind === 'base') ? this.savings() : []
    window.v2trace = this.trace // console: the last run, uploaded or not
    this.state = 'saving'
    this.hud.show(aborted ? 'TRACE ABORTED, saving partial' : 'TRACE MEASURED, saving', '#cfe3ff')
    this.upload()
  }

  async upload() {
    try {
      const id = await postTrace(this.trace)
      this.end('done', `saved ${id}`, `TRACE ${this.trace.aborted ? 'ABORTED' : 'DONE'}  saved ${id}`, '#8fd48f')
      for (const [i, rate] of [1, 1.26, 1.5].entries()) setTimeout(() => this.host.play('uiPop', rate, 0.6), i * 180)
      this.host.pulse(0.8, 300)
    } catch (err) {
      console.error('perf trace upload failed', err)
      this.end('failed', 'UPLOAD FAILED', `TRACE UPLOAD FAILED: ${err.message}`.slice(0, 44), '#ff6b6b')
      this.host.play('uiClose', 0.6, 0.8)
    }
  }

  end(state, status, hud, color) {
    this.state = state
    this.status = status
    this.endedAt = performance.now()
    this.hud.show(hud, color)
    this.host.refresh()
  }
}
