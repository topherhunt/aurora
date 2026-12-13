// The Lithian's footstep: a slowed rock impact under a synthesised sub boom and chest punch, with high-passed pebble crunch on top (design/48 Sound).
//   node tools/sfx/stomp.mjs           builds a mixer page to tune it by ear (tools/creatures/work/lithian/mixer.html)
//   node tools/sfx/stomp.mjs --render  renders RECIPE through that page's own Web Audio graph, in headless Chrome, to public/sounds/lithian-step.mp3
// Chrome renders it so the page you tune by ear and the shipped file are the same graph.
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..'), PAGE = `${ROOT}/tools/creatures/work/lithian/mixer.html`, OUT = `${ROOT}/public/sounds/lithian-step.mp3`
const RECIPE = { src: 'rock', texSpeed: 0.4, texLevel: 0.7, subFrom: 50, subTo: 25, subFall: 0.15, subDecay: 1, subLevel: 1.1, subGrit: 0.1, punchHz: 75, punchDecay: 0.2, punchLevel: 0.5, crunchSrc: 'rock', crunchSpeed: 1, crunchHP: 1200, crunchLevel: 0.7, crunchEcho: 0.3, echo: 0.25, echoLen: 2 }
const SECONDS = 3.2
// rock: an ElevenLabs take ("massive stone foot slamming onto rocky ground"), trimmed to 2 s.
const SRC = { rock: [`${ROOT}/tools/sfx/work/lithian-step-texture.mp3`, 'Rock impact (ElevenLabs)'], tread: [`${ROOT}/public/sounds/footstep-animal-large.mp3`, 'Giant tread (footstep-animal-large)'], thud: [`${ROOT}/public/sounds/interact-thud.mp3`, 'Interact thud'] }
const audio = Object.fromEntries(Object.entries(SRC).map(([k, [f, label]]) => [k, { label, b64: readFileSync(f).toString('base64') }]))
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Lithian stomp mixer</title>
<style>
:root{color-scheme:dark;--bg:#16161a;--card:#202027;--line:#33333d;--ink:#e8e6e1;--dim:#9a978f;--acc:#d9a35b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,sans-serif}
main{max-width:1000px;margin:0 auto;padding:28px 20px 60px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 8px}p.sub{color:var(--dim);margin:0 0 12px}
.panel{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 18px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button{font:inherit;color:var(--ink);background:#2d2d36;border:1px solid var(--line);border-radius:7px;padding:6px 12px;cursor:pointer}button:hover{border-color:var(--dim)}
button.on{background:var(--acc);color:#1a1a1a;border-color:var(--acc)}button.big{padding:10px 22px;font-weight:600}
.layers{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:14px}
.layer h3{margin:0 0 8px;font-size:15px}.ctl{display:grid;grid-template-columns:110px 1fr 70px;gap:8px;align-items:center;margin:6px 0;color:var(--dim);font-size:13px}
.ctl b{color:var(--ink);text-align:right;font-weight:500}input[type=range]{width:100%;accent-color:var(--acc)}select{width:100%;min-width:0;font:inherit;background:#2d2d36;color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:4px}
.note{color:var(--dim);font-size:13px;margin-top:8px}textarea{width:100%;height:70px;background:#18181d;color:var(--ink);border:1px solid var(--line);border-radius:6px;font:12px ui-monospace,monospace;padding:8px}
.hit{outline:2px solid var(--acc)}
</style></head><body><main>
<h1>Lithian stomp mixer</h1>
<p class="sub">A real impact slowed down (the film way of making a dinosaur's step) under a synthesised sub boom and chest punch. Start from a preset, then move the sliders. <b>Use headphones or a subwoofer</b>: laptop and headset speakers cannot play the boom at all.</p>
<h2>1. What can these speakers play?</h2>
<div class="panel"><div class="row" id="tones"></div><div class="note">A one-second tone each. If 30 and 45 Hz are silent, nothing will be felt in the stomach on this output, however it is made; what you can still get is the sense of depth from the 90-150 Hz punch and the slowed texture.</div></div>
<h2>2. Presets</h2>
<div class="panel"><div class="row" id="presets"></div></div>
<h2>3. Listen</h2>
<div class="panel row"><button class="big qa-step" id="step">Step</button><button class="big qa-walk" id="walk">Walk (4 steps)</button><button class="qa-stop" id="stop">Stop</button><label class="row" style="color:var(--dim);margin-left:12px"><input class="qa-solo" type="checkbox" id="soloSub"> sub alone</label><label class="row" style="color:var(--dim)"><input class="qa-solo-tex" type="checkbox" id="soloTex"> texture alone</label></div>
<h2>4. Layers</h2>
<div class="layers">
<div class="panel layer"><h3>Texture: a real impact, slowed</h3><div class="ctl">Source<select class="qa-src" id="src"></select><span></span></div><div id="texCtl"></div></div>
<div class="panel layer"><h3>Sub boom: the stomach</h3><div id="subCtl"></div></div>
<div class="panel layer"><h3>Crunch: pebbles on top, near and bright</h3><div class="ctl">Source<select class="qa-crunch-src" id="crunchSrc"></select><span></span></div><div id="crunchCtl"></div></div>
<div class="panel layer"><h3>Chest punch</h3><div id="punchCtl"></div></div>
<div class="panel layer"><h3>Room</h3><div id="roomCtl"></div></div>
</div>
<h2>5. Send me the one you like</h2>
<div class="panel"><textarea class="qa-settings" id="settings" readonly></textarea><div class="row" style="margin-top:8px"><button class="qa-copy" id="copy">Copy settings</button><span class="note" id="copied"></span></div><div class="note">Paste these into RECIPE in tools/sfx/stomp.mjs and run it with --render to make the game's step file from exactly them.</div></div>
</main><script>
const A = ${JSON.stringify(audio)}
const CTL = {
  tex: [['texSpeed', 'Speed', 0.15, 1, 0.01, 'x'], ['texLevel', 'Level', 0, 1.5, 0.01, '']],
  sub: [['subFrom', 'Starts at', 25, 120, 1, 'Hz'], ['subTo', 'Falls to', 18, 80, 1, 'Hz'], ['subFall', 'Fall time', 0.02, 0.4, 0.01, 's'], ['subDecay', 'Decay', 0.1, 2, 0.01, 's'], ['subLevel', 'Level', 0, 1.5, 0.01, ''], ['subGrit', 'Overtones', 0, 1, 0.01, '']],
  crunch: [['crunchSpeed', 'Speed', 0.5, 1.5, 0.01, 'x'], ['crunchHP', 'Cut bass below', 200, 4000, 10, 'Hz'], ['crunchLevel', 'Level', 0, 1.5, 0.01, ''], ['crunchEcho', 'Into the echo', 0, 1, 0.01, '']],
  punch: [['punchHz', 'Pitch', 50, 200, 1, 'Hz'], ['punchDecay', 'Decay', 0.03, 0.5, 0.01, 's'], ['punchLevel', 'Level', 0, 1.5, 0.01, '']],
  room: [['echo', 'Cave echo', 0, 1, 0.01, ''], ['echoLen', 'Echo length', 0.5, 4, 0.1, 's']],
}
const RECIPE = ${JSON.stringify(RECIPE)}
const NONE = { crunchSrc: 'rock', crunchSpeed: 1, crunchHP: 1200, crunchLevel: 0, crunchEcho: 0.3 }
const PRESETS = {
  'Lithian (shipped)': RECIPE,
  'T. rex + pebbles': { ...RECIPE, src: 'tread', texSpeed: 0.3, texLevel: 0.9, subFrom: 55, subTo: 28, subFall: 0.12, subDecay: 0.7, subLevel: 1, subGrit: 0.15, punchHz: 85, punchDecay: 0.14, punchLevel: 0.6 },
  'Rock giant, far': { ...RECIPE, ...NONE, echo: 0.5, echoLen: 3 },
  'T. rex': { ...NONE, src: 'tread', texSpeed: 0.3, texLevel: 0.9, subFrom: 55, subTo: 28, subFall: 0.12, subDecay: 0.7, subLevel: 1, subGrit: 0.15, punchHz: 85, punchDecay: 0.14, punchLevel: 0.6, echo: 0.4, echoLen: 2.2 },
  'Pure boom': { ...NONE, src: 'tread', texSpeed: 0.3, texLevel: 0, subFrom: 60, subTo: 30, subFall: 0.1, subDecay: 1.1, subLevel: 1.2, subGrit: 0.3, punchHz: 110, punchDecay: 0.1, punchLevel: 0.7, echo: 0.35, echoLen: 2.5 },
  'Small-speaker depth': { ...NONE, src: 'tread', texSpeed: 0.35, texLevel: 1, subFrom: 70, subTo: 40, subFall: 0.1, subDecay: 0.5, subLevel: 0.8, subGrit: 0.6, punchHz: 120, punchDecay: 0.16, punchLevel: 0.9, echo: 0.4, echoLen: 2 },
}
const $ = (id) => document.getElementById(id)
const v = {}
for (const [k, s] of Object.entries(A)) { $('src').add(new Option(s.label, k)); $('crunchSrc').add(new Option(s.label, k)) }
for (const [box, list] of Object.entries(CTL)) for (const [id, label, lo, hi, st, unit] of list) {
  const d = document.createElement('div'); d.className = 'ctl'
  d.innerHTML = '<span>' + label + '</span><input type="range" class="qa-' + id + '" id="' + id + '" min="' + lo + '" max="' + hi + '" step="' + st + '"><b id="' + id + 'V"></b>'
  $(box === 'tex' ? 'texCtl' : box + 'Ctl').appendChild(d)
  d.querySelector('input').oninput = (e) => { v[id] = +e.target.value; show() }
  d.unit = unit
}
$('src').onchange = (e) => { v.src = e.target.value; show() }
$('crunchSrc').onchange = (e) => { v.crunchSrc = e.target.value; show() }
function show() {
  for (const list of Object.values(CTL)) for (const [id, , , , , unit] of list) { $(id).value = v[id]; $(id + 'V').textContent = v[id] + (unit ? ' ' + unit : '') }
  $('src').value = v.src
  $('crunchSrc').value = v.crunchSrc
  $('settings').value = JSON.stringify(v)
}
function load(name) { Object.assign(v, PRESETS[name]); document.querySelectorAll('#presets button').forEach((b) => b.classList.toggle('on', b.textContent === name)); show() }
for (const name of Object.keys(PRESETS)) { const b = document.createElement('button'); b.className = 'qa-preset'; b.textContent = name; b.onclick = () => { load(name); play(1) }; $('presets').appendChild(b) }
let ctx, master, bufs = {}, timers = [], live = []
async function init() {
  if (ctx) return
  ctx = new AudioContext(); master = ctx.createDynamicsCompressor(); master.threshold.value = -6; master.ratio.value = 4; master.connect(ctx.destination)
  for (const [k, s] of Object.entries(A)) bufs[k] = await ctx.decodeAudioData(Uint8Array.from(atob(s.b64), (c) => c.charCodeAt(0)).buffer)
}
function verbIR(c, len) {
  let seed = 7
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
  const ir = c.createBuffer(2, Math.floor(c.sampleRate * len), c.sampleRate)
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / d.length, 2) * Math.exp(-i / (c.sampleRate * len * 0.25)) }
  return ir
}
function shaper(c, amount) {
  const n = 1024, curve = new Float32Array(n), k = 1 + amount * 12
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; curve[i] = Math.tanh(k * x) / Math.tanh(k) }
  const w = c.createWaveShaper(); w.curve = curve; return w
}
/** One stomp into context c's node dest at time t, pitch jitter j, its sources pushed to keep. */
function stompInto(c, dest, b, t, j, solo, keep) {
  const out = c.createGain(), wet = c.createGain(), conv = c.createConvolver()
  conv.buffer = verbIR(c, v.echoLen); wet.gain.value = v.echo; out.connect(dest); wet.connect(conv).connect(dest); out.connect(wet)
  if (solo !== 'sub' && v.texLevel > 0) {
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b[v.src]; s.playbackRate.value = v.texSpeed * j; g.gain.value = v.texLevel
    s.connect(g).connect(out); s.start(t); keep.push(s)
  }
  if (solo !== 'sub' && v.crunchLevel > 0) {
    const s = c.createBufferSource(), hp = c.createBiquadFilter(), hp2 = c.createBiquadFilter(), g = c.createGain(), send = c.createGain()
    s.buffer = b[v.crunchSrc]; s.playbackRate.value = v.crunchSpeed * j
    hp.type = hp2.type = 'highpass'; hp.frequency.value = hp2.frequency.value = v.crunchHP
    g.gain.value = v.crunchLevel; send.gain.value = v.crunchEcho * v.echo
    s.connect(hp).connect(hp2).connect(g); g.connect(dest); g.connect(send).connect(conv); s.start(t); keep.push(s)
  }
  if (solo === 'tex') return
  const o = c.createOscillator(), g = c.createGain(), sh = shaper(c, v.subGrit)
  o.frequency.setValueAtTime(v.subFrom * j, t); o.frequency.setTargetAtTime(v.subTo * j, t, v.subFall / 3)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v.subLevel, t + 0.008); g.gain.setTargetAtTime(0, t + 0.008, v.subDecay / 3)
  o.connect(sh).connect(g).connect(out); o.start(t); o.stop(t + v.subDecay * 2 + 0.1); keep.push(o)
  if (solo === 'sub') return
  const p = c.createOscillator(), pg = c.createGain()
  p.frequency.setValueAtTime(v.punchHz * 1.6 * j, t); p.frequency.setTargetAtTime(v.punchHz * j, t, 0.01)
  pg.gain.setValueAtTime(0, t); pg.gain.linearRampToValueAtTime(v.punchLevel, t + 0.004); pg.gain.setTargetAtTime(0, t + 0.004, v.punchDecay / 3)
  p.connect(pg).connect(out); p.start(t); p.stop(t + v.punchDecay * 2 + 0.1); keep.push(p)
}
function stomp() {
  const solo = $('soloSub').checked ? 'sub' : $('soloTex').checked ? 'tex' : null
  stompInto(ctx, master, bufs, ctx.currentTime + 0.02, 0.96 + 0.08 * Math.random(), solo, live)
}
/** The current settings rendered once, at pitch 1, through the same compressor, its peak set to -1 dBFS and its last 0.4 s faded: mono 16-bit WAV bytes as base64, for the game's file. */
window.renderStomp = async (seconds) => {
  const c = new OfflineAudioContext(1, Math.ceil(44100 * seconds), 44100), b = {}
  for (const [k, s] of Object.entries(A)) b[k] = await c.decodeAudioData(Uint8Array.from(atob(s.b64), (ch) => ch.charCodeAt(0)).buffer)
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -6; comp.ratio.value = 4; comp.connect(c.destination)
  stompInto(c, comp, b, 0, 1, null, [])
  const d = (await c.startRendering()).getChannelData(0), out = new DataView(new ArrayBuffer(44 + d.length * 2))
  const w = (o, str) => { for (let i = 0; i < str.length; i++) out.setUint8(o + i, str.charCodeAt(i)) }
  w(0, 'RIFF'); out.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true)
  out.setUint32(24, 44100, true); out.setUint32(28, 88200, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, d.length * 2, true)
  let peak = 0
  for (const x of d) peak = Math.max(peak, Math.abs(x))
  const fade = Math.floor(0.4 * 44100)
  for (let i = 0; i < d.length; i++) out.setInt16(44 + i * 2, Math.round(d[i] * (0.89 / peak) * Math.min(1, (d.length - i) / fade) * 32767), true)
  let bin = ''; const u = new Uint8Array(out.buffer); for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768))
  return btoa(bin)
}
function stop() { timers.forEach(clearTimeout); timers = []; live.forEach((s) => { try { s.stop() } catch {} }); live = [] }
async function play(n) { await init(); stop(); for (let i = 0; i < n; i++) timers.push(setTimeout(stomp, i * 1100)) }
$('step').onclick = () => play(1); $('walk').onclick = () => play(4); $('stop').onclick = stop
$('copy').onclick = async () => { await navigator.clipboard.writeText($('settings').value); $('copied').textContent = 'copied' }
for (const hz of [30, 45, 60, 90, 150]) {
  const b = document.createElement('button'); b.className = 'qa-tone'; b.textContent = hz + ' Hz'
  b.onclick = async () => { await init(); stop(); const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.7, t + 0.05); g.gain.setValueAtTime(0.7, t + 0.95); g.gain.linearRampToValueAtTime(0, t + 1); o.connect(g).connect(master); o.start(t); o.stop(t + 1.05); live.push(o) }
  $('tones').appendChild(b)
}
const ask = location.hash.slice(1)
if (ask) { Object.assign(v, { ...NONE, ...JSON.parse(decodeURIComponent(ask)) }); show() } else load('Lithian (shipped)')
</script></body></html>`
mkdirSync(resolve(PAGE, '..'), { recursive: true })
writeFileSync(PAGE, html)
console.log(`${PAGE} ${(html.length / 1024).toFixed(0)} KB`)
if (process.argv.includes('--render')) await render()

async function render() {
  const PORT = 9347, CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  // perl's alarm outlives exec, so a hung render cannot leave Chrome running.
  const chrome = spawn('/usr/bin/perl', ['-e', 'alarm shift; exec @ARGV', '120', CHROME, '--headless=new', `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/aurora-stomp-profile', '--autoplay-policy=no-user-gesture-required', `file://${PAGE}#${encodeURIComponent(JSON.stringify(RECIPE))}`], { stdio: 'ignore' })
  try {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    let page
    for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page') } catch {} if (!page) await sleep(250) }
    if (!page) throw new Error('stomp: Chrome gave no page to drive')
    const ws = new WebSocket(page.webSocketDebuggerUrl)
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
    let id = 0
    const pending = new Map()
    ws.onmessage = (e) => { const m = JSON.parse(e.data); const p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result) }
    const run = async (expression) => {
      const r = await new Promise((res, rej) => { const n = ++id; pending.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })) })
      if (r.exceptionDetails) throw new Error(`stomp: the page threw: ${JSON.stringify(r.exceptionDetails).slice(0, 400)}`)
      return r.result.value
    }
    let ready = false
    for (let i = 0; i < 80 && !ready; i++) { ready = await run('typeof window.renderStomp === "function"'); if (!ready) await sleep(250) }
    if (!ready) throw new Error('stomp: the mixer page never loaded')
    const loaded = JSON.parse(await run('document.getElementById("settings").value'))
    if (JSON.stringify(loaded) !== JSON.stringify({ ...loaded, ...RECIPE })) throw new Error(`stomp: the page loaded ${JSON.stringify(loaded)}, not RECIPE`)
    const wav = `${PAGE.replace(/\.html$/, '')}-step.wav`
    writeFileSync(wav, Buffer.from(await run(`window.renderStomp(${SECONDS})`), 'base64'))
    ws.close()
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-ac', '1', '-b:a', '64k', OUT])
    console.log(`${OUT} ${SECONDS} s`)
  } finally { chrome.kill() }
}
