// Boots the build in dist/ in headless Chrome and walks it through the room swaps a player makes: into a leafkin glade, a few seconds there, out again. Any uncaught error, failed boot, or named file asked for without its stamp (scripts/stamp-assets.mjs) is a failure. Run after `npm run build`; deploy.sh runs it on what it is about to ship.
//
//   node scripts/check-room-boot.mjs
//   BOOT_URL=https://host/ node scripts/check-room-boot.mjs    against a site already up, no preview server

import { spawn } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PREVIEW_PORT = 4178
const CDP_PORT = 9341
const PROFILE = join(tmpdir(), 'aurora-room-boot')
const BOOT_MS = 180_000
const SETTLE_MS = 4_000
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let failures = 0
function check(ok, name, detail = '') {
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `\n      ${detail}`}`)
  if (!ok) failures++
}

const url = process.env.BOOT_URL ?? `https://localhost:${PREVIEW_PORT}/`
if (process.env.BOOT_URL === undefined && !existsSync(join(ROOT, 'dist/index.html'))) throw new Error('check-room-boot: no dist/, run npm run build')

rmSync(PROFILE, { recursive: true, force: true })
// Both children die with this script; Chrome also under a perl alarm, which outlives even a SIGKILLed driver.
const preview = process.env.BOOT_URL === undefined ? spawn('npx', ['vite', 'preview', '--port', String(PREVIEW_PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' }) : null
const chrome = spawn('/usr/bin/perl', ['-e', 'alarm shift; exec @ARGV', String(BOOT_MS * 3 / 1000), CHROME,
  '--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${PROFILE}`,
  '--ignore-certificate-errors', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist',
  '--window-size=1200,800', 'about:blank'], { stdio: 'ignore' })
process.on('exit', () => { if (preview !== null) preview.kill(); chrome.kill() })
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130))

async function poll(what, fn, ms = 30_000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const v = await fn().catch(() => null)
    if (v) return v
    await sleep(250)
  }
  throw new Error(`check-room-boot: timed out waiting for ${what}`)
}

if (preview !== null) {
  await poll('vite preview', () => new Promise((res) => {
    const s = connect(PREVIEW_PORT, 'localhost', () => { s.end(); res(true) })
    s.on('error', () => res(false))
  }))
}
const page = await poll('Chrome', async () => (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find((t) => t.type === 'page'))
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })

let id = 0
const pending = new Map()
const thrown = []
const requested = []
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data)
  if (msg.id !== undefined) {
    const { res, rej } = pending.get(msg.id)
    pending.delete(msg.id)
    if (msg.error) rej(new Error(JSON.stringify(msg.error)))
    else res(msg.result)
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails
    thrown.push(d.exception?.description ?? d.text)
  } else if (msg.method === 'Network.requestWillBeSent') requested.push(msg.params.request.url)
}
const send = (method, params = {}) => new Promise((res, rej) => {
  const n = ++id
  pending.set(n, { res, rej })
  ws.send(JSON.stringify({ id: n, method, params }))
})
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}
/** Runs `expression`, the swap, and answers what it threw, else null. */
const swap = (expression) => evaluate(expression).then(() => null, (err) => err.message)
const bootText = () => evaluate(`document.getElementById('boot')?.textContent ?? ''`)
const talk = (expression) => evaluate(`(() => { const w = window.v2conversations?.world; return w === undefined ? null : ${expression} })()`)
const cleanSince = (from) => thrown.slice(from).join('\n').slice(0, 1200)

await send('Runtime.enable')
await send('Page.enable')
await send('Network.enable')
await send('Page.navigate', { url })
const booted = await poll('the first room', () => evaluate(`!!document.getElementById('boot')?.classList.contains('gone') || (document.getElementById('boot')?.textContent ?? '').includes('failed to start')`), BOOT_MS)
check(booted && !(await bootText()).includes('failed to start'), 'the game boots', (await bootText()).slice(0, 600))
check(thrown.length === 0, 'it boots without an uncaught error', cleanSince(0))
check((await talk('w.towns.length')) > 0, 'the overworld has towns to talk in', String(await talk('w.towns.length')))

let mark = thrown.length
const into = await swap('window.v2enter()')
await sleep(SETTLE_MS)
check(into === null, 'she walks into a leafkin glade', String(into).slice(0, 1200))
check(thrown.length === mark, 'a few seconds in the glade throw nothing', cleanSince(mark))
check((await talk('w.towns.length')) === 0 && (await evaluate('window.v2villagers !== null')), 'the glade is a village with no towns, and has its talk', String(await talk('w.towns.length')))

mark = thrown.length
const out = await swap('window.v2enter(null)')
await sleep(SETTLE_MS)
check(out === null, 'she walks back out', String(out).slice(0, 1200))
check(thrown.length === mark, 'a few seconds back outside throw nothing', cleanSince(mark))
check((await talk('w.towns.length')) > 0, 'the overworld has its towns again', String(await talk('w.towns.length')))

// scripts/stamp-assets.mjs: the page's own table says which files it should have asked for by their stamp.
const origin = new URL(url).origin
const plain = requested.filter((u) => u.startsWith(origin) && !new URL(u).searchParams.has('v'))
check(await evaluate(`typeof window.assetUrl === 'function'`), 'the page carries its asset stamps')
const unstamped = await evaluate(`${JSON.stringify(plain)}.filter((u) => window.assetUrl(u) !== u)`)
check(unstamped.length === 0, 'it asks for every named file by its stamp', unstamped.slice(0, 10).join('\n      '))
check(requested.some((u) => /\.glb\?v=/.test(u)), 'its creature models load by their stamp')

if (failures > 0) {
  console.error(`\n${failures} room boot check(s) failed`)
  process.exit(1)
}
console.log('\nroom boot checks passed')
process.exit(0)
