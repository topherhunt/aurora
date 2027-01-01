// Brick bench: can a village's props be drawn as instances of one N-triangle shape whose corners come from a table texture (brick-bench/draws.js), what
// does that cost against today's merged mesh, and where are its limits? `/brick-bench` in the headset, one tap; each chapter (brick-bench/plan.js)
// POSTs a trace as it ends, so stopping early keeps what is done, and another tap goes on from there. `node scripts/brick-bench-report.mjs` reads them.
// `?only=head,scale` runs some chapters, `?fresh` starts a new run, `?desktop` runs flat without XR, whose times mean nothing.
import * as THREE from 'three'
import { reportLog } from './v2/log-ship.js'
import { Ballast } from './v2/perf-trace.js'
import { readXrSamples, setXrSamples } from './v2/render/ab-switch.js'
import { analyse, tables } from './brick-bench/analyse.js'
import { Draws, loadData, updater } from './brick-bench/draws.js'
import { CHAPTERS, schedule } from './brick-bench/plan.js'

const FOVEATION = 1
const TARGET_HZ = 80
const XR_SAMPLES = 2 // as the game draws
const SETTLE_MS = 400
const WARM_FRAMES = 8
const OVER_MS = 2.5 // how far past the refresh the ballast holds the empty frame, so every cost shows whole
const BALLAST_MAX = 4096
const TOO_SLOW_MS = 60 // a rung past this ends its ladder
const ENDPOINT = import.meta.env.DEV ? '/__trace' : '/trace'
const STORE = 'brick-bench'

const params = new URLSearchParams(location.search)
const desktop = params.has('desktop')
const quick = params.has('quick')
if (!desktop && !navigator.xr) throw new Error('no WebXR here (needs https and a headset browser); add ?desktop to run flat')
const only = params.get('only')?.split(',')
for (const id of only ?? []) if (!CHAPTERS.some((c) => c.id === id)) throw new Error(`?only=${id} is not a chapter: ${CHAPTERS.map((c) => c.id).join(', ')}`)
const chapters = CHAPTERS.filter((c) => !only || only.includes(c.id))
const panel = document.getElementById('panel')
const r2 = (v) => Math.round(v * 100) / 100
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length

// `at` names the phase under way. Left behind by a page that died, it says what killed it, and that phase is not tried again.
const fresh = () => ({ runId: new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'), done: [], at: null, crashed: [] })
let saved = params.has('fresh') || only || desktop ? fresh() : JSON.parse(localStorage.getItem(STORE)) ?? fresh()
if (chapters.every((c) => saved.done.includes(c.id))) saved = fresh()
if (saved.at) { saved.crashed.push(saved.at); saved.at = null }
const save = () => localStorage.setItem(STORE, JSON.stringify(saved))
save()
addEventListener('pagehide', () => { saved.at = null; save() })

const say = (text, error = false) => { panel.hidden = false; panel.className = `qa-bench-panel${error ? ' err' : ''}`; panel.textContent = text }
const traces = []
const uploads = []

async function upload(trace) {
  const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(trace) })
  if (!res.ok) throw new Error(`${ENDPOINT} answered ${res.status}: ${(await res.text()).slice(0, 120)}`)
  return (await res.json()).id
}
/** Sends a trace, trying again a few times; a failure is told on the panel, never swallowed. */
function send(trace) {
  const row = { bench: trace.bench, id: null, error: null }
  uploads.push(row)
  row.sent = (async () => {
    for (let tries = 0; ; tries++) {
      try { row.id = await upload(trace); return } catch (err) {
        if (tries === 3) { row.error = String(err.message ?? err); return }
        await new Promise((ok) => setTimeout(ok, 1500 * (tries + 1)))
      }
    }
  })()
  return row.sent
}

function deviceLimits(gl) {
  const names = ['MAX_TEXTURE_SIZE', 'MAX_ARRAY_TEXTURE_LAYERS', 'MAX_3D_TEXTURE_SIZE', 'MAX_VERTEX_TEXTURE_IMAGE_UNITS', 'MAX_TEXTURE_IMAGE_UNITS', 'MAX_COMBINED_TEXTURE_IMAGE_UNITS', 'MAX_VERTEX_ATTRIBS', 'MAX_VERTEX_UNIFORM_VECTORS',
    'MAX_VERTEX_UNIFORM_BLOCKS', 'MAX_UNIFORM_BLOCK_SIZE', 'MAX_VARYING_VECTORS', 'MAX_ELEMENTS_VERTICES', 'MAX_ELEMENTS_INDICES', 'MAX_ELEMENT_INDEX', 'MAX_SAMPLES', 'VERSION', 'SHADING_LANGUAGE_VERSION']
  const out = Object.fromEntries(names.map((n) => [n, gl.getParameter(gl[n])]))
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  out.renderer = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  out.extensions = gl.getSupportedExtensions()
  out.memoryGB = navigator.deviceMemory ?? null
  out.cores = navigator.hardwareConcurrency
  return out
}

/** GPU ms per frame by timer query, where the browser offers one. */
class GpuTimer {
  constructor(gl) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.pending = []; this.open = null }
  begin(into) { if (!this.ext || this.pending.length > 8) return; this.open = { q: this.gl.createQuery(), into }; this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.open.q) }
  end() {
    const { gl, ext } = this
    if (this.open) { gl.endQuery(ext.TIME_ELAPSED_EXT); this.pending.push(this.open); this.open = null }
    while (this.pending.length && gl.getQueryParameter(this.pending[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const { q, into } = this.pending.shift()
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) into?.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
      gl.deleteQuery(q)
    }
  }
}

class Hud {
  constructor(camera) {
    this.canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 64 })
    this.texture = new THREE.CanvasTexture(this.canvas)
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.0625), new THREE.MeshBasicMaterial({ map: this.texture, depthTest: false }))
    mesh.position.set(0, -0.28, -1)
    mesh.renderOrder = 999
    mesh.frustumCulled = false
    camera.add(mesh)
  }

  show(text) {
    const c = this.canvas.getContext('2d')
    c.fillStyle = '#0a0e16'
    c.fillRect(0, 0, 512, 64)
    c.fillStyle = '#ffd27a'
    c.font = '26px ui-monospace, Menlo, monospace'
    c.textAlign = 'center'
    c.fillText(text, 256, 41)
    this.texture.needsUpdate = true
  }
}

/** Each way's picture against the merged mesh's, from one spot: `{ name, off, worst }`, `off` the pixels more than 16 levels different as a share of those the props cover. */
function checkPictures(renderer, scene, draws, holder) {
  const side = 384
  const target = new THREE.WebGLRenderTarget(side, side)
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200)
  camera.position.set(0, 9, 30)
  camera.lookAt(0, 0, 0)
  const shot = (spec) => {
    const built = spec && draws.build(spec)
    if (built) holder.add(...built.meshes)
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    const px = new Uint8Array(side * side * 4)
    renderer.readRenderTargetPixels(target, 0, 0, side, side, px)
    renderer.setRenderTarget(null)
    if (built) { holder.remove(...built.meshes); draws.drop(built) }
    return px
  }
  const thumb = (px) => {
    const image = new ImageData(side, side)
    for (let y = 0; y < side; y++) image.data.set(px.subarray((side - 1 - y) * side * 4, (side - y) * side * 4), y * side * 4)
    const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side })
    canvas.getContext('2d').putImageData(image, 0, 0)
    return canvas.toDataURL('image/jpeg', 0.7)
  }
  const truth = shot({ v: 'merged' })
  const empty = shot(null)
  let covered = 0
  for (let i = 0; i < truth.length; i += 4) if (truth[i] !== empty[i] || truth[i + 1] !== empty[i + 1] || truth[i + 2] !== empty[i + 2]) covered++
  if (covered < 1000) throw new Error(`the merged village covers ${covered} pixels of the check picture, too few to compare anything with`)
  const brick = { v: 'bricks', n: 100 }
  const ways = {
    packed: { v: 'packed' }, loose: { v: 'loose' }, kinds: { v: 'kinds' }, 'pulled-100': { v: 'pulled', n: 100 },
    ...Object.fromEntries([12, 25, 50, 100, 200, 400, 800].map((n) => [`bricks-${n}`, { ...brick, n }])),
    'block layout': { ...brick, table: { blocks: true } }, 'six fetches': { ...brick, table: { fetches: 6 } }, 'full table': { ...brick, table: { full: true } },
    'four 128 layers': { ...brick, tex: 'tiles' }, 'four arrays, one draw': { ...brick, tex: 'branch' }, '4 arrays': { ...brick, sets: 4 }, '16 arrays': { ...brick, sets: 16 }, '256 layers': { ...brick, tex: 'big' },
    'merged, dissolve': { v: 'merged', discard: true }, 'bricks, dissolve': { ...brick, discard: true },
  }
  const rows = []
  const pictures = { merged: thumb(truth) }
  for (const [name, spec] of Object.entries(ways)) {
    const px = shot(spec)
    let off = 0
    let worst = 0
    for (let i = 0; i < px.length; i += 4) {
      const d = Math.max(Math.abs(px[i] - truth[i]), Math.abs(px[i + 1] - truth[i + 1]), Math.abs(px[i + 2] - truth[i + 2]))
      if (d > 16) off++
      worst = Math.max(worst, d)
    }
    rows.push({ name, off: Math.round((off / covered) * 1e4) / 1e4, worst })
    if (name === 'bricks-100' || off > covered * 0.02) pictures[name] = thumb(px)
  }
  target.dispose()
  const error = renderer.getContext().getError()
  return { covered, rows, pictures, glError: error }
}

async function main() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance', precision: 'highp' })
  renderer.xr.enabled = true
  renderer.xr.setReferenceSpaceType('local-floor')
  renderer.xr.setFoveation(FOVEATION)
  renderer.setPixelRatio(window.devicePixelRatio)
  renderer.setSize(window.innerWidth, window.innerHeight)
  document.body.prepend(renderer.domElement)
  const gl = renderer.getContext()

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x9db4cf)
  const camera = new THREE.PerspectiveCamera(90, window.innerWidth / window.innerHeight, 0.1, 500)
  camera.position.y = 1.6
  scene.add(camera)
  const stage = new THREE.Group() // turned to her at each phase
  const village = new THREE.Group()
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5d7048 }))
  ground.position.y = -0.02
  stage.add(ground, village)
  scene.add(stage)

  say('loading the props ...')
  const t0 = performance.now()
  const data = await loadData()
  const draws = new Draws(renderer, data)
  const loadMs = performance.now() - t0
  say('checking every way draws the same picture ...')
  await new Promise((ok) => setTimeout(ok, 50))
  const check = checkPictures(renderer, scene, draws, village)
  const checkLine = check.rows.filter((r) => r.off > 0.02).map((r) => `${r.name} ${(r.off * 100).toFixed(1)}%`).join(', ') || 'all match'
  const ballast = new Ballast(camera)
  const hud = new Hud(camera)
  const gpu = new GpuTimer(gl)
  const limits = deviceLimits(gl)
  const context = { userAgent: navigator.userAgent, search: location.search, desktop, town: data.town, limits, loadMs: Math.round(loadMs), crashed: saved.crashed, gpuTimer: !!gpu.ext }

  let session = null
  let run = null // the chapter under way
  let steps = null // the ballast's size, once found
  let sizing = null
  let msaa = null
  let lastT = null
  const slow = new Map() // ladder -> the real triangles and bricks it was given up at
  let finished = null
  let lost = false

  function startChapter() {
    const chapter = chapters.find((c) => !saved.done.includes(c.id))
    if (!chapter) { finish(); return }
    run = { chapter, list: schedule(chapter), i: -1, phase: null, built: null, samples: [], skipped: [], startedAt: new Date().toISOString(), frameRate: session?.frameRate ?? null }
    nextPhase()
  }

  function clear() {
    if (run?.built) { village.remove(...run.built.meshes); draws.drop(run.built); run.built = null }
  }

  function nextPhase() {
    clear()
    const { chapter, list } = run
    let p
    let id
    do {
      p = list[++run.i]
      if (!p) { endChapter(null); startChapter(); return }
      id = `${chapter.id}/${p.name}`
      const limit = p.grow && slow.get(p.grow)
      const why = saved.crashed.includes(id) ? 'the page died on it' : limit && p.spec.villages > limit ? 'a smaller one was already far over budget' : null
      if (!why) break
      if (!p.round) run.skipped.push({ name: p.name, why })
    } while (true)
    saved.at = id
    save()
    const head = (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera)
    const dir = head.getWorldDirection(new THREE.Vector3())
    const at = head.getWorldPosition(new THREE.Vector3())
    stage.position.set(at.x, 0, at.z)
    stage.rotation.y = Math.atan2(-dir.x, -dir.z)
    village.position.z = p.behind ? 90 : -25
    hud.show(`${chapters.indexOf(chapter) + 1}/${chapters.length} ${chapter.title}  ${Math.round((run.i / list.length) * 100)}%`)
    if (p.spec) { run.built = draws.build(p.spec); village.add(...run.built.meshes) }
    ballast.set(p.bare || !steps ? 0 : steps)
    const update = p.update ? updater(renderer, run.built, p.update) : null
    run.phase = { ...p, update, start: null, frames: 0, dt: [], render: [], js: [], gpu: [], firstRenderMs: 0, calls: 0, triangles: 0, dir, drift: 0, hidden: false }
  }

  function endPhase(now) {
    const p = run.phase
    const s = run.built?.stats
    run.samples.push({
      name: p.name, round: p.round, bare: !!p.bare, behind: !!p.behind, t: r2(p.start + (now - p.start) / 2), dt: p.dt, render: p.render, js: p.js, gpuMs: p.gpu.length ? r2(mean(p.gpu)) : null,
      calls: p.calls, drawnTriangles: p.triangles, firstRenderMs: r2(p.firstRenderMs), buildMs: r2(s?.buildMs ?? 0), driftDeg: r2(p.drift), hidden: p.hidden, glError: gl.getError(),
      stats: s ? Object.fromEntries(Object.entries(s).map(([k, v]) => [k, r2(v)])) : null,
    })
    if (p.grow && mean(p.dt) > TOO_SLOW_MS) slow.set(p.grow, Math.min(p.spec.villages, slow.get(p.grow) ?? Infinity))
  }

  function endChapter(error) {
    const { chapter, samples, skipped, startedAt, frameRate } = run
    clear()
    const first = !traces.length
    const trace = {
      mode: 'brick-bench', runId: saved.runId, bench: chapter.id, plan: chapters.map((c) => c.id), startedAt, seconds: Math.round((Date.now() - Date.parse(startedAt)) / 1000), samples, skipped, error,
      context: { ...context, frameRate, frameRateAtEnd: session?.frameRate ?? null, ballast: sizing && { ...sizing, dt: undefined }, msaa: msaa?.read ?? null, xr: context.xr, ...(first ? { check } : {}) },
    }
    if (!first) trace.context.limits = undefined
    traces.push(trace)
    send(trace)
    reportLog(`[brick-bench] ${saved.runId} ${chapter.id}: ${error ?? 'done'}, ${samples.length} phases`)
    saved.at = null
    if (!error) saved.done.push(chapter.id)
    save()
    run = null
  }

  async function finish() {
    finished = true
    ballast.set(0)
    hud.show('all done, take it off')
    for (const u of uploads) await u.sent
    if (session) { await new Promise((ok) => setTimeout(ok, 1500)); await session?.end() } else results()
  }

  function results() {
    const sent = uploads.map((u) => `${u.bench}: ${u.id ? `trace ${u.id}` : u.error ? `NOT SENT: ${u.error}` : 'sending ...'}`).join('\n')
    const left = chapters.filter((c) => !saved.done.includes(c.id))
    say(`Brick bench  run ${saved.runId}  ${left.length ? `${left.length} chapters left: TAP TO GO ON` : 'done'}\n\n${sent}\n\npictures: ${checkLine}\n\n${traces.length ? tables(analyse(traces)).join('\n') : ''}`, uploads.some((u) => u.error))
  }

  // The ballast that holds the empty frame OVER_MS past the refresh: doubled until it does, halved in on, then read again. Each reading drops its slowest tenth, since one hitch can pass for a full frame.
  function size(now, dt) {
    const c = sizing
    if (c.at === null) { c.at = now; return }
    if (now - c.at < (c.steps ? 300 : 1500)) return // the session's first second hitches
    c.dt.push(dt)
    if (now - c.at < (c.steps ? 800 : 2000) || c.dt.length < 20) return
    const ms = mean(c.dt.sort((a, b) => a - b).slice(0, -Math.ceil(c.dt.length / 10)))
    if (c.steps === 0) { c.bareMs = r2(ms); c.targetMs = r2(1000 / (session?.frameRate || TARGET_HZ) + OVER_MS) } else c.ladder.push([c.steps, r2(ms)])
    if (c.steps && ms >= c.targetMs) c.hi = c.steps
    else {
      if (c.confirming) { c.hi = null; c.bisects = 0; c.confirming = false }
      c.lo = c.steps
    }
    // Costs smaller than the slack left under the refresh stay hidden then, and the report says so.
    c.short = !c.hi && c.steps >= BALLAST_MAX
    const closed = c.hi && (c.bisects === 4 || c.hi - c.lo <= 1)
    if (closed && !c.confirming) {
      c.confirming = true
      c.steps = c.hi
      ballast.set(c.steps)
      c.dt = []
      c.at = now
      return
    }
    if (c.short || closed) {
      steps = c.hi ?? c.steps
      c.found = steps
      c.done = true
      startChapter()
      return
    }
    if (c.hi) { c.bisects++; c.steps = Math.round((c.lo + c.hi) / 2) } else c.steps = c.steps ? c.steps * 2 : 4
    ballast.set(c.steps)
    c.dt = []
    c.at = now
  }

  const turned = new THREE.Vector3()
  function frame(t, xrFrame) {
    if (finished || (!desktop && !xrFrame) || (!run && !sizing)) { if (session || desktop) renderer.render(scene, camera); return }
    if (msaa) {
      // Read the frame after the rebuild: in its own frame GL still reports the old count.
      if (msaa.set) { const read = readXrSamples(renderer); if (read) { msaa.read = { asked: XR_SAMPLES, ...read }; msaa.set = false } } else if (!msaa.read && setXrSamples(renderer, XR_SAMPLES)) msaa.set = true
    }
    const now = performance.now()
    const dt = lastT === null ? null : t - lastT
    lastT = t
    const p = run?.phase
    let js = 0
    if (p?.update && p.frames > 1) { p.update(); js = performance.now() - now }
    const measuring = p && p.start !== null && now - p.start >= 0
    gpu.begin(measuring ? p.gpu : null)
    const r0 = performance.now()
    renderer.render(scene, camera)
    const ms = performance.now() - r0
    gpu.end()
    if (!p) { if (sizing && !sizing.done && dt !== null) size(now, dt); return }
    p.frames++
    if (p.frames === 1) { p.firstRenderMs = ms; p.shown = now }
    if (session && session.visibilityState !== 'visible') p.hidden = true
    if (p.start === null) {
      if (p.frames >= WARM_FRAMES && now - p.shown >= (quick ? 100 : SETTLE_MS)) p.start = now
      return
    }
    p.dt.push(r2(dt))
    p.render.push(r2(ms))
    p.js.push(r2(js))
    p.calls = renderer.info.render.calls
    p.triangles = renderer.info.render.triangles
    const head = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera
    p.drift = Math.max(p.drift, THREE.MathUtils.radToDeg(head.getWorldDirection(turned).angleTo(p.dir)))
    if (now - p.start >= (quick ? 200 : run.chapter.hold)) { endPhase(now); nextPhase() }
  }
  const guarded = (fn) => (...a) => { try { fn(...a) } catch (err) { fail(err) } }

  function fail(err) {
    console.error('[brick-bench]', err)
    renderer.setAnimationLoop(null)
    const message = String(err.stack ?? err)
    if (run) endChapter(message)
    else { const trace = { mode: 'brick-bench', runId: saved.runId, bench: 'failed', plan: chapters.map((c) => c.id), startedAt: new Date().toISOString(), seconds: 0, samples: [], error: message, context: { ...context, ballast: sizing, check } }; send(trace) }
    finished = true
    session?.end().catch(() => {})
    Promise.all(uploads.map((u) => u.sent)).then(() => say(`Brick bench failed:\n${message}\n\n${uploads.map((u) => `${u.bench}: ${u.id ?? u.error}`).join('\n')}`, true))
  }
  renderer.domElement.addEventListener('webglcontextlost', () => { lost = true; fail(new Error(`the GPU context was lost at ${saved.at ?? 'start'}`)) })

  renderer.setAnimationLoop(guarded(frame))

  if (desktop) {
    steps = Number(params.get('load') ?? 0)
    panel.hidden = true
    startChapter()
    window.benchDone = () => finished && uploads.every((u) => u.id || u.error)
    return
  }

  let entering = false
  const enter = async () => {
    if (entering || session || finished) return
    entering = true
    let s
    try {
      s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['layers'] })
    } catch (err) {
      entering = false
      say(`could not enter VR: ${err.message}\n\ntap to try again`, true)
      return
    }
    try {
      s.addEventListener('end', () => {
        session = null
        entering = false
        sizing = null
        lastT = null
        if (lost) return
        if (run) endChapter('the session ended before this chapter did')
        Promise.all(uploads.map((u) => u.sent)).then(results)
        results()
      })
      await renderer.xr.setSession(s)
      // XRManager applies foveation before it creates the projection layer, so the layer keeps the browser's 0 until it is set again.
      renderer.xr.setFoveation(FOVEATION)
      const rates = [...(s.supportedFrameRates ?? [])]
      if (rates.includes(TARGET_HZ)) await s.updateTargetFrameRate(TARGET_HZ)
      const layer = renderer.xr.getBaseLayer?.()
      context.xr = { rates, features: [...(s.enabledFeatures ?? [])], foveation: renderer.xr.getFoveation(), layer: layer && { kind: layer.constructor.name, width: layer.textureWidth ?? layer.framebufferWidth, height: layer.textureHeight ?? layer.framebufferHeight, arrayLength: layer.textureArrayLength, foveation: layer.fixedFoveation } }
      panel.hidden = true
      session = s
      msaa = { set: false, read: null }
      ballast.set(0)
      hud.show('sizing the load, hold still')
      sizing = { steps: 0, at: null, dt: [], ladder: [], lo: 0, hi: null, bisects: 0, done: false }
    } catch (err) { fail(err) }
  }
  panel.onclick = enter
  const left = chapters.filter((c) => !saved.done.includes(c.id))
  say(`Brick bench  run ${saved.runId}\n\npictures: ${checkLine}\n${saved.crashed.length ? `skipping what killed the page: ${saved.crashed.join(', ')}\n` : ''}\n${left.length} chapters: ${left.map((c) => c.title).join(', ')}\n\nTAP ANYWHERE TO ENTER VR.\nSit, look ahead and keep still: about 6 minutes for everything. The scene flickers between tests.\nEach chapter is sent as it ends, so you can stop after any; the first three matter most.`)
}

main().catch((err) => { console.error(err); say(String(err.stack ?? err), true) })
