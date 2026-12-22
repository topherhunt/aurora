// Bakes the marionettes (design/56-marionettes.md) into public/creatures/marionettes/, one file a species, in headless Chrome on the real GPU. Re-run after a creature's mesh, skin or clips change, or marionette-cut.js does; scripts/check-marionettes.mjs fails on a stale file.
//
//   node tools/marionettes/bake.mjs [id ...]      all of species.mjs by default
//   node tools/marionettes/bake.mjs --score [id ...]      bakes nothing: how far each shipped marionette is from its mesh, by heading and by where the sun is (score.js), with both pictured in tmp/marionette-score

import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { resolve } from 'node:path'
import { SPECIES, skinFiles } from './species.mjs'

const ROOT = resolve(import.meta.dirname, '../..')
const PORT = 4183
const CDP_PORT = 9369
const LIFE_S = 300
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PROFILE = '/tmp/aurora-bake-marionettes-profile'
const OUT = resolve(ROOT, 'public/creatures/marionettes')

const scoring = process.argv.includes('--score')
const wanted = process.argv.slice(2).filter((a) => a !== '--score')
for (const id of wanted) if (!SPECIES.some((s) => s.id === id)) throw new Error(`bake: no species "${id}" in species.mjs`)
const species = SPECIES.filter((s) => !wanted.length || wanted.includes(s.id))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
rmSync(PROFILE, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

// Both children die with this script; Chrome also under a perl alarm, which outlives even a SIGKILLed driver.
const server = spawn(process.execPath, [resolve(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] })
const chrome = spawn('/usr/bin/perl', ['-e', 'alarm shift; exec @ARGV', String(LIFE_S), CHROME,
  '--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${PROFILE}`,
  '--ignore-certificate-errors', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist',
  '--window-size=800,600', 'about:blank'], { stdio: 'ignore' })
let log = ''
server.stdout.on('data', (b) => { log += b })
server.stderr.on('data', (b) => { log += b })
process.on('exit', () => { server.kill(); chrome.kill() })
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130))

async function poll(what, fn) {
  const end = Date.now() + 30000
  while (Date.now() < end) {
    const v = await fn().catch(() => null)
    if (v) return v
    await sleep(250)
  }
  throw new Error(`bake: timed out waiting for ${what}\n${log}`)
}
await poll('vite', () => new Promise((res) => {
  const s = connect(PORT, 'localhost', () => { s.end(); res(true) })
  s.on('error', () => res(false))
}))
const page = await poll('Chrome', async () => (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find((t) => t.type === 'page'))

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 0
const pending = new Map(), errors = []
ws.onmessage = (e) => {
  const m = JSON.parse(e.data)
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
  if (!pending.has(m.id)) return
  const p = pending.get(m.id)
  pending.delete(m.id)
  if (m.error) p.rej(new Error(JSON.stringify(m.error)))
  else p.res(m.result)
}
const send = (method, params = {}) => new Promise((res, rej) => { pending.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params })) })
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(`bake: page threw: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`)
  return r.result.value
}
await send('Runtime.enable')
await send('Page.enable')
const scheme = log.includes('https://') ? 'https' : 'http'
await send('Page.navigate', { url: `${scheme}://localhost:${PORT}/tools/marionettes/bake.html` })
await poll('the page', async () => {
  if (errors.length) { console.error(errors.join('\n')); process.exit(1) }
  return evaluate('typeof window.bake === "function"')
})

const pct = (v) => String(Math.round(100 * v)).padStart(4)
if (scoring) console.log(`${'percent'.padEnd(20)} heading, 0 ahead and 90 its side: ${Array.from({ length: 13 }, (_, i) => i * 15).join(' ')}`)
for (const s of scoring ? species.filter((s) => !s.still) : []) { // score.js poses a skeleton
  const { outline, colour, light, sheet } = await evaluate(`score(${JSON.stringify(s.id)})`)
  mkdirSync('tmp/marionette-score', { recursive: true })
  writeFileSync(`tmp/marionette-score/${s.id}.png`, Buffer.from(sheet, 'base64'))
  // Its two sides alike, so a heading and its mirror are one.
  const half = (v) => Array.from({ length: 13 }, (_, i) => (v[i] + v[(24 - i) % 24]) / 2)
  console.log(`${s.id.padEnd(20)} outline ${half(outline).map(pct).join('')}\n${''.padEnd(20)} colour  ${half(colour).map(pct).join('')}\n${''.padEnd(20)} light   ${Object.entries(light).map(([k, v]) => `${k} ${pct(v).trim()}`).join(', ')}`)
}
for (const s of scoring ? [] : species) {
  const hash = createHash('sha1')
  for (const f of skinFiles(s)) hash.update(readFileSync(resolve(ROOT, 'public', f)))
  const skin = hash.digest('hex')
  const made = await evaluate(`bake(${JSON.stringify(s.id)}, ${JSON.stringify(skin)})`)
  const bytes = Buffer.from(made.b64, 'base64')
  writeFileSync(resolve(OUT, `${s.id}.bin`), bytes)
  const kb = (n) => `${(n / 1024).toFixed(0)} KB`
  console.log(`${s.id.padEnd(20)} ${made.rows} quads, ${made.pictures} pictures (${made.skins} coats), ${made.clips} clips: ${kb(bytes.length)} (poses ${kb(made.poses)}, pictures ${kb(made.webp)})`)
}
ws.close()
process.exit(0)
