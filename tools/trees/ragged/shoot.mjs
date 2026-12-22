// node tools/trees/ragged/shoot.mjs <outdir> <id> [tree|close|stand|tip|mix|far|swaps ...] : pictures of a tree in the game's material, the old pine at the left (design/55-ragged-trees.md). `mix` and `far` take two ids as ragged+scots. `swaps` shows a planted tree's tiers side by side at each band; `measure`, which draws nothing, prints how far each swap moves its outline at a run of distances. Its own server and Chrome; the dev server is not needed.
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
const [outdir, id, ...want] = process.argv.slice(2)
if (!id) throw new Error('usage: shoot.mjs <outdir> <id> [tree|close|stand|tip|mix|far|swaps|measure ...]')
const views = want.length ? want : ['tree', 'close', 'stand'], ROOT = normalize(new URL('../../../', import.meta.url).pathname)
mkdirSync(outdir, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let chrome, profile
process.on('exit', () => chrome?.kill())
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130))
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }
const server = createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]), f = [join(ROOT, p), join(ROOT, 'public', p)].find((x) => x.startsWith(ROOT) && existsSync(x) && statSync(x).isFile())
  if (!f) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); r.end(readFileSync(f))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
profile = mkdtempSync(join(tmpdir(), 'ragged-trees-'))
chrome = spawn('/usr/bin/perl', ['-e', 'alarm shift; exec @ARGV', '120', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-angle=metal', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' })
const portFile = join(profile, 'DevToolsActivePort'); let page
for (let i = 0; i < 80 && !page; i++) { if (existsSync(portFile)) { try { page = (await (await fetch(`http://127.0.0.1:${readFileSync(portFile, 'utf8').split('\n')[0]}/json/list`)).json()).find((t) => t.type === 'page') } catch {} } if (!page) await sleep(250) }
if (!page) throw new Error('Chrome did not start')
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r })
let n = 0, threw = false; const wait = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)(m); wait.delete(m.id) } else if (m.method === 'Runtime.exceptionThrown') threw = true, console.log('PAGE THREW', m.params.exceptionDetails.exception?.description?.slice(0, 800)); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') console.log('CONSOLE', m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 800)) }
const send = (method, params = {}) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })) })
const ev = async (expression) => { const m = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description); return m.result.result.value }
await send('Runtime.enable'); await send('Page.enable'); await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/tools/trees/ragged/view.html` })
let ready = false; for (let i = 0; i < 160 && !threw && !(ready = await ev('window.ready === true')); i++) await sleep(250)
if (!ready) throw new Error('the page never became ready')
const SWAPS = [[0, 1, [6, 8, 10, 12, 16, 24]], [1, 2, [16, 24, 32, 40, 50, 70]], [2, 3, [24, 32, 40, 50, 60, 80]]]
for (const v of views) {
  if (v === 'measure') {
    for (const [a, b, at] of SWAPS) for (const d of at) { const s = await ev(`swap(${JSON.stringify(id)}, ${a}, ${b}, ${d})`); console.log(`${id} LOD${a} -> LOD${b} at ${String(d).padStart(2)} m: outline moves ${s.moved.toFixed(2)} px, ${(s.share * 100).toFixed(0)}% of the tree's pixels change, brightness ${s.light.toFixed(2)}x`) }
    continue
  }
  const url = await ev(`shoot(${JSON.stringify(id)}, ${JSON.stringify(v)})`), f = join(outdir, `${id}-${v}.png`); writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(f)
}
ws.close(); server.close(); chrome.kill(); await sleep(300); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {}
process.exit(0)
