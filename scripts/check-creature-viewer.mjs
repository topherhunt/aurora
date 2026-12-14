// Headless check of the dev-only creature viewer (/creatures): boots its own dev server and Chrome, loads the list and #fen-dragon, and fails on console errors, a wrong card or cell count, or models that never load. Set SHOT_DIR to also save a screenshot of each view.
//
//   node scripts/check-creature-viewer.mjs

import { spawn } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { creatureIndex } from '../tools/viewer/creature-index.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const VITE_PORT = 5196
const CDP_PORT = 9342
const PROFILE = join(tmpdir(), 'aurora-creature-viewer')
const BASE = `http://localhost:${VITE_PORT}/creatures`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let failures = 0
function check(ok, name, detail = '') {
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `\n      ${detail}`}`)
  if (!ok) failures++
}

const index = creatureIndex(join(ROOT, 'public/creatures'))
const dragon = index.find((e) => e.id === 'fen-dragon')
if (!dragon) throw new Error('public/creatures/fen-dragon.glb is missing')

rmSync(PROFILE, { recursive: true, force: true })
const vite = spawn('npx', ['vite', '--port', String(VITE_PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, AURORA_HTTP: '1' } })
const chrome = spawn('/usr/bin/perl', ['-e', 'alarm shift; exec @ARGV', '600', CHROME,
  '--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${PROFILE}`,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1400,900', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
process.on('exit', () => { vite.kill(); chrome.kill() })
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130))

async function until(what, fn, ms = 60_000) {
  const end = Date.now() + ms
  for (;;) {
    try { const v = await fn(); if (v) return v } catch {}
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await sleep(250)
  }
}

await until('dev server', async () => (await fetch(BASE)).ok)
const page = await until('chrome', async () => (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find((t) => t.type === 'page'))
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let nextId = 0
const pending = new Map()
const problems = []
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data)
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id)
    pending.delete(msg.id)
    msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result)
  } else if (msg.method === 'Runtime.exceptionThrown') problems.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 300))
  else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(JSON.stringify(msg.params.args.map((a) => a.value ?? a.description)).slice(0, 300))
  else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push(`${msg.params.entry.text} ${msg.params.entry.url ?? ''}`)
}
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++nextId
  pending.set(id, { res, rej })
  ws.send(JSON.stringify({ id, method, params }))
})
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value
const shot = async (name) => {
  if (!process.env.SHOT_DIR) return
  writeFileSync(join(process.env.SHOT_DIR, name), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
}

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false })

// Scrolls the page top to bottom so every lazy cell comes into view and loads.
const loadAll = (selector) => until(`every ${selector} loaded`, async () => {
  await ev('window.scrollBy(0, 500)')
  return ev(`(() => { const c = [...document.querySelectorAll('${selector}')]; return c.length > 0 && c.every((e) => e.querySelector('.view').dataset.ready === '1') && document.documentElement.scrollHeight - innerHeight - scrollY < 2 })()`)
}, 300_000)

try {
  await send('Page.navigate', { url: BASE })
  await until('card grid', () => ev(`document.querySelectorAll('.qa-creatures-card').length > 0`))
  check(await ev(`document.querySelectorAll('.qa-creatures-card').length`) === index.length, `list has one card per base GLB (${index.length})`)
  check(await ev(`document.querySelector('.qa-creatures-count').textContent`) === `${index.length} of ${index.length}`, 'count reads N of N')
  check(await ev(`document.querySelectorAll('canvas').length`) === 1, 'one shared canvas')
  await until('first cards loaded', () => ev(`document.querySelectorAll('.qa-creatures-card .view[data-ready="1"]').length >= 8`))
  await shot('creatures-list.png')
  await loadAll('.qa-creatures-card')
  check(true, 'every card loaded its model')
  await ev(`window.scrollTo(0, 0)`)

  await ev(`(() => { const s = document.querySelector('.qa-creatures-search'); s.value = 'dragon'; s.dispatchEvent(new Event('input')) })()`)
  check(await ev(`document.querySelectorAll('.qa-creatures-card').length`) === 1, 'search "dragon" leaves one card')
  await ev(`(() => { const s = document.querySelector('.qa-creatures-search'); s.value = ''; s.dispatchEvent(new Event('input')); const a = document.querySelector('.qa-creatures-animated'); a.checked = true; a.dispatchEvent(new Event('change')) })()`)
  const animated = index.filter((e) => e.clips.length).length
  check(await ev(`document.querySelectorAll('.qa-creatures-card').length`) === animated, `"animated only" leaves ${animated} cards`)

  await ev(`location.hash = 'fen-dragon'`)
  const cells = dragon.clips.length + 1
  await until('dragon cells', () => ev(`document.querySelectorAll('.qa-creatures-clip-cell').length === ${cells}`))
  check(true, `#fen-dragon has one cell per clip plus rest pose (${cells})`)
  const labels = await ev(`[...document.querySelectorAll('.qa-creatures-clip-label')].map((e) => e.textContent).join(',')`)
  check(labels === [...dragon.clips, 'rest pose'].join(','), 'cell labels match the clips', labels)
  await until('dragon first cells', () => ev(`document.querySelectorAll('.qa-creatures-clip-cell .view[data-ready="1"]').length >= 2`))
  await shot('creatures-fen-dragon.png')
  await loadAll('.qa-creatures-clip-cell')
  check(true, 'every dragon cell loaded its model')

  await ev(`window.scrollTo(0, 0)`)
  const box = await ev(`(() => { const r = document.querySelector('.qa-creatures-clip-cell .view').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 })
  check(await ev(`document.querySelectorAll('.view.zoom-on').length`) === 1, 'clicking a cell gives it the wheel')
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 5, y: 450, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 5, y: 450, button: 'left', clickCount: 1 })
  check(await ev(`document.querySelectorAll('.view.zoom-on').length`) === 0, 'clicking elsewhere gives the wheel back')
  check(await ev(`document.querySelector('.qa-creatures-error') === null`), 'no error panel')
  check(problems.length === 0, 'no console errors', problems.join('\n      '))
} catch (e) {
  check(false, 'check ran to completion', `${e.stack}\n${problems.join('\n')}`)
}

ws.close()
vite.kill()
chrome.kill()
console.log(failures === 0 ? 'ok' : `${failures} failure(s)`)
process.exit(failures === 0 ? 0 : 1)
