// Renderer A/B bench (design/47-multiview.md, design/01-platform.md): one synthetic scene shaped like the game's draw census, drawn by each renderer
// path in its own XR session and page load. `/renderer-bench` runs every mode in turn, `?only=<mode>` one, `?rounds=2` every mode forward then back,
// `?desktop` in the window without XR. Each mode POSTs a trace; `node scripts/renderer-bench-report.mjs` reads them.
import * as THREE from 'three'
import { reportLog } from './v2/log-ship.js'

const MODES = {
  gl: { label: 'WebGLRenderer (the game today)' },
  'node-gl': { label: 'node Renderer, WebGL2 backend', node: { forceWebGL: true } },
  'node-gl-mv': { label: 'node Renderer, WebGL2 backend, multiview', node: { forceWebGL: true, multiview: true } },
  gpu: { label: 'node Renderer, WebGPU backend', node: {} },
}
const FOVEATION = 1
const TARGET_HZ = 80
const PROGRAMS = 80
const MAX_DRAWS = 250
const WARMUP_MS = 4000
const WARM_FRAMES = 30
const WARMUP_CAP_MS = 30000
const SETTLE_MS = 2000
const STUCK_MS = 20000
const MEASURE_MS = 4000
// [draws per eye, ms of busy-wait standing in for the game's js]. Mirrored so drift over the mode cancels between each pair; 86 draws and ~80
// programs is the game's census.
const PHASES = [[10, 0], [86, 0], [250, 0], [86, 6], [86, 6], [250, 0], [86, 0], [10, 0]]
const ENDPOINT = import.meta.env.DEV ? '/__trace' : '/trace'

const params = new URLSearchParams(location.search)
const desktop = params.has('desktop')
if (!desktop && !navigator.xr) throw new Error('no WebXR here (needs https and a headset browser); add ?desktop to run flat')
const only = params.get('only')
if (only && !MODES[only]) throw new Error(`?only=${only} is not a mode: ${Object.keys(MODES).join(', ')}`)
const order = only ? [only] : Object.keys(MODES)
const plan = Number(params.get('rounds')) === 2 ? [...order, ...[...order].reverse()] : order
const runId = params.get('run') ?? new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
const step = Number(params.get('step') ?? 0)
const storeKey = `renderer-bench:${runId}`
const panel = document.getElementById('panel')
// A browser with WebXR navigation grants this page a session when the previous one navigated here mid-session; elsewhere the panel takes one tap.
// Listened for from the start, since the grant can land before the renderer is ready to take it.
let granted = false
let onGranted = null
navigator.xr?.addEventListener('sessiongranted', () => { granted = true; onGranted?.() })

const r2 = (v) => Math.round(v * 100) / 100
const quantile = (values, q) => {
  const s = [...values].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}
const stored = () => JSON.parse(localStorage.getItem(storeKey) ?? '[]')
const store = (result) => localStorage.setItem(storeKey, JSON.stringify([...stored(), result]))

function nextUrl() {
  const p = new URLSearchParams(params)
  p.set('run', runId)
  p.set('step', String(step + 1))
  return `${location.pathname}?${p}`
}

async function upload(trace) {
  const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(trace) })
  if (!res.ok) throw new Error(`${ENDPOINT} answered ${res.status}: ${(await res.text()).slice(0, 120)}`)
  return (await res.json()).id
}

async function makeRenderer(mode) {
  const spec = MODES[mode]
  if (!spec.node) {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance', precision: 'highp' })
    renderer.xr.enabled = true
    renderer.xr.setReferenceSpaceType('local-floor')
    renderer.xr.setFoveation(FOVEATION)
    return { renderer, backend: 'webgl', makeMaterial: glMaterial, drawCalls: () => renderer.info.render.calls }
  }
  const { WebGPURenderer, MeshLambertNodeMaterial } = await import('three/webgpu')
  const { materialColor, vec3, context, renderOutput } = await import('three/tsl')
  const renderer = new WebGPURenderer({ alpha: true, antialias: true, powerPreference: 'high-performance', forceWebGL: !!spec.node.forceWebGL, multiview: !!spec.node.multiview })
  // The game writes sRGB from each fragment shader. Left to its default, the node Renderer draws into an intermediate target and converts in a
  // full-screen output pass, in XR too, which would bill the comparison for a pass the game never draws.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.contextNode = context({ getOutput: (output) => renderOutput(output, THREE.NoToneMapping, THREE.SRGBColorSpace) })
  // Before init: the WebGPU adapter is only asked to be xrCompatible when XR is already enabled.
  renderer.xr.enabled = true
  renderer.xr.setReferenceSpaceType('local-floor')
  renderer.xr.setFoveation(FOVEATION)
  await renderer.init()
  const backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2'
  // WebGPURenderer falls back to WebGL2 silently when the browser has no WebGPU, which would measure the wrong thing under this mode's name.
  if (mode === 'gpu' && backend !== 'webgpu') throw new Error(`no WebGPU in this browser (navigator.gpu ${navigator.gpu ? 'exists but gave no adapter' : 'is missing'}); the node Renderer fell back to WebGL2`)
  const makeMaterial = (tint, map) => {
    const m = new MeshLambertNodeMaterial({ map })
    m.colorNode = materialColor.mul(vec3(...tint))
    return m
  }
  return { renderer, backend, makeMaterial, drawCalls: () => renderer.info.render.drawCalls, linearOutput: true }
}

// A distinct tint per material makes a distinct shader source, so each is its own program, as the game's patched materials are.
function glMaterial(tint, map, key) {
  const m = new THREE.MeshLambertMaterial({ map })
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n\tdiffuseColor.rgb *= vec3(${tint.map((v) => v.toFixed(4)).join(', ')});`)
  }
  m.customProgramCacheKey = () => `bench-${key}`
  return m
}

function noiseTexture(seed, size) {
  const data = new Uint8Array(size * size * 4)
  let s = seed * 9301 + 49297
  for (let i = 0; i < data.length; i++) {
    s = (s * 9301 + 49297) % 233280
    data[i] = i % 4 === 3 ? 255 : 120 + Math.floor((s / 233280) * 135)
  }
  const tex = new THREE.DataTexture(data, size, size)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.needsUpdate = true
  return tex
}

// One ground draw carrying most of the triangles and fill, then up to MAX_DRAWS - 1 small objects of their own geometry each, half instanced.
// Nothing is frustum culled, so the draw count does not follow the gaze.
function buildScene(makeMaterial, linearOutput) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x9db4cf)
  // The clear skips getOutput, so with a linear output it is given the sRGB value directly.
  if (linearOutput) scene.background.convertLinearToSRGB()
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x4a3d2e, 1.2))
  const sun = new THREE.DirectionalLight(0xffffff, 2)
  sun.position.set(30, 50, 20)
  scene.add(sun)

  const groundGeo = new THREE.PlaneGeometry(400, 400, 300, 300).rotateX(-Math.PI / 2)
  const pos = groundGeo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, Math.sin(pos.getX(i) * 0.05) * Math.cos(pos.getZ(i) * 0.04) * 3 * Math.min(1, Math.hypot(pos.getX(i), pos.getZ(i)) / 40))
  groundGeo.computeVertexNormals()
  const groundMap = noiseTexture(999, 64)
  groundMap.repeat.set(60, 60)
  const ground = new THREE.Mesh(groundGeo, makeMaterial([0.6, 0.75, 0.5], groundMap, 'ground'))
  ground.frustumCulled = false
  scene.add(ground)

  const materials = []
  for (let i = 0; i < PROGRAMS; i++) materials.push(makeMaterial([0.5 + i / 160, 0.9 - (i % 10) / 25, 0.6 + (i % 7) / 20], i % 4 === 0 ? noiseTexture(i, 16) : null, i))
  const objects = []
  const m = new THREE.Matrix4()
  for (let i = 0; i < MAX_DRAWS - 1; i++) {
    const a = i * 2.39996
    const r = 3 + (i % 12) * 0.8
    let obj
    if (i % 2) {
      obj = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.12, 1), materials[i % PROGRAMS], 8)
      for (let k = 0; k < 8; k++) obj.setMatrixAt(k, m.makeTranslation(Math.cos(k) * 0.4, k * 0.12, Math.sin(k) * 0.4))
    } else {
      obj = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), materials[i % PROGRAMS])
    }
    obj.position.set(Math.cos(a) * r, 0.6 + (i % 5) * 0.45, Math.sin(a) * r)
    obj.frustumCulled = false
    scene.add(obj)
    objects.push(obj)
  }
  const setDraws = (n) => objects.forEach((o, i) => { o.visible = i < n - 1 })
  return { scene, setDraws }
}

// Warm up at the most draws until every program is compiled and the frames are calm, then each phase settles and measures. Resolves with
// the per-phase frames and how long the warm-up took.
function measure(renderer, scene, camera, setDraws, drawCalls, abort, inXR) {
  return new Promise((resolve, reject) => {
    abort.reject = reject
    const phases = PHASES.map(([draws, js]) => ({ draws, js, dt: [], render: [], cb: [], drawCalls: 0 }))
    const warm = { firstFramesMs: [], ms: null, capped: false }
    let start = null
    let phasesStart = null
    let lastT = null
    let lastCalls = -1
    const recent = { dt: [], render: [] }
    let calm = 0
    let current = -1
    setDraws(MAX_DRAWS)
    renderer.setAnimationLoop((t, frame) => {
      // Installed before setSession so each renderer hands the loop to the session (the node Renderer's setAnimationLoop would otherwise
      // replace XRManager's pose update). Until the session starts this is the page's rAF, with no XRFrame.
      if (inXR && !frame) return
      const now = performance.now()
      if (start === null) { start = now; abort.stage('first render') }
      const dt = lastT === null ? null : t - lastT
      const elapsed = phasesStart === null ? -1 : now - phasesStart
      const k = elapsed < 0 ? -1 : Math.floor(elapsed / (SETTLE_MS + MEASURE_MS))
      if (k >= PHASES.length) {
        renderer.setAnimationLoop(null)
        resolve({ phases, warm })
        return
      }
      if (k !== current) {
        current = k
        setDraws(PHASES[k][0])
      }
      const phase = phases[k]
      if (phase?.js) while (performance.now() - now < phase.js);
      const r0 = performance.now()
      renderer.render(scene, camera)
      const r1 = performance.now()
      const calls = drawCalls()
      if (warm.firstFramesMs.length === 0) abort.stage('measuring')
      if (warm.firstFramesMs.length < 5) warm.firstFramesMs.push(r2(r1 - r0))
      if (phasesStart === null) {
        // Calm: the same draw count as last frame (programs compiling in parallel are skipped until linked), and neither the render nor the
        // frame spikes past twice its recent median. Relative, since what a steady frame costs differs by mode and device.
        const steady = (key, v) => { const xs = recent[key]; xs.push(v); if (xs.length > WARM_FRAMES) xs.shift(); return v < 2 * quantile(xs, 0.5) }
        const renderSteady = steady('render', r1 - r0)
        const dtSteady = dt !== null && steady('dt', dt)
        calm = calls === lastCalls && renderSteady && dtSteady && recent.dt.length === WARM_FRAMES ? calm + 1 : 0
        const waited = now - start
        if ((waited >= WARMUP_MS && calm >= WARM_FRAMES) || waited >= WARMUP_CAP_MS) {
          phasesStart = performance.now()
          warm.ms = Math.round(waited)
          warm.capped = calm < WARM_FRAMES
        }
      } else if (elapsed - k * (SETTLE_MS + MEASURE_MS) >= SETTLE_MS && dt !== null) {
        phase.dt.push(r2(dt))
        phase.render.push(r2(r1 - r0))
        phase.cb.push(r2(r1 - now))
        phase.drawCalls = Math.max(phase.drawCalls, calls)
      }
      lastCalls = calls
      lastT = t
    })
  })
}

function summarize(phases) {
  return phases.map((p) => ({
    draws: p.draws,
    js: p.js,
    frames: p.dt.length,
    drawCalls: p.drawCalls,
    dtMedian: r2(quantile(p.dt, 0.5)),
    dtP95: r2(quantile(p.dt, 0.95)),
    dtMax: r2(Math.max(...p.dt)),
    renderMedian: r2(quantile(p.render, 0.5)),
    renderP95: r2(quantile(p.render, 0.95)),
    cbMedian: r2(quantile(p.cb, 0.5)),
  }))
}

function layerInfo(renderer) {
  const layer = renderer.xr.getBaseLayer?.()
  if (!layer) return null
  return {
    kind: layer.constructor.name,
    width: layer.textureWidth ?? layer.framebufferWidth,
    height: layer.textureHeight ?? layer.framebufferHeight,
    arrayLength: layer.textureArrayLength,
    fixedFoveation: layer.fixedFoveation,
    antialias: layer.antialias,
  }
}

async function runMode(mode) {
  const startedAt = new Date().toISOString()
  const trace = { mode: 'renderer-bench', runId, bench: mode, step, plan, startedAt, seconds: 0, samples: [], context: { userAgent: navigator.userAgent, search: location.search, desktop } }
  const finish = async () => {
    trace.seconds = Math.round((Date.now() - Date.parse(startedAt)) / 1000)
    try {
      trace.uploaded = await upload(trace)
    } catch (err) {
      trace.uploadError = String(err.message ?? err)
    }
    stage(trace.error ? `failed: ${trace.error}` : `done, trace ${trace.uploaded ?? `not uploaded: ${trace.uploadError}`}`)
    store({ bench: mode, error: trace.error, uploaded: trace.uploaded, uploadError: trace.uploadError, context: trace.context, samples: trace.samples })
  }
  // Each await between page load and the first measured frame is a stage. One that never settles (WebGPU in XR is experimental on Quest)
  // would otherwise leave a frozen headset and no trace, so the watchdog fails the mode with the stage it was stuck in. Each stage also
  // goes to the client log as it starts, since a hang that blocks the page or the browser stops the watchdog but not a request already made.
  trace.context.stages = []
  const stage = (name) => {
    trace.context.stages.push([name, Math.round(performance.now())])
    reportLog(`[renderer-bench] ${runId} ${mode}: ${name} at ${(performance.now() / 1000).toFixed(1)} s`)
  }
  const watchdog = setInterval(() => {
    const [name, at] = trace.context.stages.at(-1)
    if (name !== 'waiting for tap' && name !== 'measuring' && performance.now() - at > STUCK_MS) fail(new Error(`stuck for ${STUCK_MS / 1000} s at "${name}"`))
  }, 1000)
  let failed = false
  const fail = async (err) => {
    if (failed) return
    failed = true
    clearInterval(watchdog)
    console.error('[renderer-bench]', mode, err)
    trace.error = String(err.message ?? err)
    await finish()
    panel.hidden = false
    panel.innerHTML = `<div><b>${mode}</b> failed:\n<span class="err">${trace.error}</span>\n\n${trace.uploaded ? `trace ${trace.uploaded}` : `<span class="err">upload: ${trace.uploadError}</span>`}\n\nmoving on in 5 s ...</div>`
    setTimeout(() => location.assign(nextUrl()), 5000)
  }

  let built
  stage('renderer init')
  try {
    built = await makeRenderer(mode)
  } catch (err) {
    return fail(err)
  }
  const { renderer, backend, makeMaterial, drawCalls, linearOutput } = built
  stage('scene build')
  trace.context.backend = backend
  renderer.setPixelRatio(window.devicePixelRatio)
  renderer.setSize(window.innerWidth, window.innerHeight)
  document.body.prepend(renderer.domElement)
  const { scene, setDraws } = buildScene(makeMaterial, linearOutput)
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 500)
  camera.position.y = 1.6
  camera.lookAt(0, 1.2, -6)

  const abort = {}
  const go = async (session) => {
    abort.stage = stage
    if (!session) stage('waiting for first frame')
    const measuring = measure(renderer, scene, camera, setDraws, drawCalls, abort, !!session)
    if (session) {
      stage('setSession')
      await renderer.xr.setSession(session)
      if (!renderer.xr.isPresenting) throw new Error('setSession returned but the renderer is not presenting')
      // XRManager applies foveation before it creates the projection layer, so the layer keeps the browser's 0 until it is set again.
      renderer.xr.setFoveation(FOVEATION)
      stage('waiting for first frame')
      const rates = [...(session.supportedFrameRates ?? [])]
      if (rates.includes(TARGET_HZ)) await session.updateTargetFrameRate(TARGET_HZ)
      Object.assign(trace.context, {
        enabledFeatures: [...(session.enabledFeatures ?? [])],
        supportedFrameRates: rates,
        frameRate: session.frameRate,
        layer: layerInfo(renderer),
        multiview: renderer.xr.useMultiview?.() ?? false,
        samples: renderer.samples,
      })
      session.addEventListener('end', () => abort.reject?.(new Error('the XR session ended before the run finished')))
    }
    panel.hidden = true
    const { phases, warm } = await measuring
    trace.context.warmup = warm
    if (session) trace.context.frameRateAtEnd = session.frameRate
    trace.samples = summarize(phases)
    trace.frames = phases.map((p) => ({ dt: p.dt, render: p.render }))
    clearInterval(watchdog)
    await finish()
    location.assign(nextUrl())
  }

  if (desktop) return go(null).catch(fail)

  let entering = false
  const enter = async () => {
    if (entering) return
    entering = true
    panel.textContent = `entering VR for ${mode} ...`
    stage('requestSession')
    const features = mode === 'gpu'
      ? { requiredFeatures: ['local-floor', 'webgpu'], optionalFeatures: ['layers'] }
      : { requiredFeatures: ['local-floor'], optionalFeatures: ['layers'] }
    let session
    try {
      session = await navigator.xr.requestSession('immersive-vr', features)
    } catch (err) {
      return fail(err)
    }
    go(session).catch(fail)
  }
  panel.onclick = enter
  onGranted = enter
  stage('waiting for tap')
  panel.textContent = `Renderer bench  run ${runId}\n\nMode ${step + 1} of ${plan.length}: ${mode}\n${MODES[mode].label}\n\nTap anywhere to enter VR.\nLook ahead at the horizon and keep still for about a minute;\nit uploads and moves on by itself.`
  if (granted) enter()
}

function showResults() {
  const results = stored()
  const rows = results.flatMap((r) => r.error
    ? [`<tr><td>${r.bench}</td><td colspan="7" class="err">${r.error}</td></tr>`]
    : r.samples.map((s, i) => `<tr><td>${i ? '' : `${r.bench} (${r.context.desktop ? 'FLAT, not VR' : `VR ${r.context.frameRate} Hz`}, ${r.context.multiview ? 'mv' : 'no mv'}, fov ${r.context.layer?.fixedFoveation ?? '?'})`}</td><td>${s.draws}${s.js ? ` +${s.js}ms js` : ''}</td><td>${s.drawCalls}</td><td>${s.renderMedian}</td><td>${s.renderP95}</td><td>${s.dtMedian}</td><td>${s.dtP95}</td><td>${s.frames}</td></tr>`))
  const uploads = results.map((r) => `${r.bench}: ${r.uploaded ? `trace ${r.uploaded}` : `<span class="err">not uploaded: ${r.uploadError}</span>`}`).join('\n')
  panel.innerHTML = `<div>Renderer bench  run ${runId}  done\n\n<table><tr><th>mode</th><th>draws/eye</th><th>calls</th><th>render p50</th><th>render p95</th><th>frame p50</th><th>frame p95</th><th>frames</th></tr>${rows.join('')}</table>\n${uploads}\n\nms throughout. Open /renderer-bench again for a new run.</div>`
  panel.onclick = null
  panel.style.cursor = 'default'
}

if (step >= plan.length) showResults()
else runMode(plan[step])
