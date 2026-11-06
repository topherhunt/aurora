// The relay's diagnostic store (server/src/main.js) against a real server and a temp directory: it is capped, and at the cap it loses the oldest, never the upload that just arrived.
//
//   node scripts/check-relay-store.mjs

import { spawn } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const TRACE_CAP = 500
const LOG_CAP = 1 << 20

let failures = 0
function check(ok, name, detail = '') {
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `\n      ${detail}`}`)
  if (!ok) failures++
}

const port = await new Promise((res, rej) => {
  const probe = createServer()
  probe.on('error', rej)
  probe.listen(0, '127.0.0.1', () => { const { port: p } = probe.address(); probe.close(() => res(p)) })
})
const dir = mkdtempSync(join(tmpdir(), 'relay-store-'))
const server = spawn(process.execPath, ['server/src/main.js'], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), TRACE_DIR: dir }, stdio: ['ignore', 'pipe', 'inherit'] })
process.on('exit', () => { server.kill(); rmSync(dir, { recursive: true, force: true }) })
await new Promise((res, rej) => {
  server.on('exit', (code) => rej(new Error(`relay exited ${code} before listening`)))
  const poll = async () => {
    try { await fetch(`http://127.0.0.1:${port}/log`, { method: 'POST', body: '{"message":"up"}' }); res() } catch { setTimeout(poll, 50) }
  }
  poll()
})
const post = (path, body) => fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', body: JSON.stringify(body) })
const traces = () => readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
const logLines = () => readFileSync(join(dir, 'client-log.txt'), 'utf8').split('\n').filter((l) => l !== '')

// Seeding the files directly reaches the cap in a blink; the relay cannot tell them from uploads.
for (let i = 0; i < TRACE_CAP; i++) writeFileSync(join(dir, `2020-01-01T00-00-${String(i).padStart(5, '0')}Z.json`), '{"samples":[]}')
const oldest = traces()[0], secondOldest = traces()[1]
const logBefore = readFileSync(join(dir, 'client-log.txt'), 'utf8')

const full = await post('/trace', { samples: [1], label: 'newest' })
const body = await full.json()
check(full.status === 200 && body.ok === true, 'a trace uploaded to a full store is accepted', `${full.status} ${JSON.stringify(body)}`)
const kept = join(dir, `${body.id}.json`)
check(traces().includes(`${body.id}.json`) && JSON.parse(readFileSync(kept, 'utf8')).label === 'newest', 'the store keeps that newest trace, as sent')
check(!traces().includes(oldest), 'the oldest trace went to make room for it', oldest)
check(traces().includes(secondOldest), 'only the oldest went', secondOldest)
check(traces().length === TRACE_CAP, `the store holds ${TRACE_CAP} traces at the cap`, String(traces().length))
for (let i = 0; i < 3; i++) await post('/trace', { samples: [i] })
check(traces().length === TRACE_CAP && traces().at(-1) > '2021', 'more uploads keep the count at the cap', String(traces().length))
check(readFileSync(join(dir, 'client-log.txt'), 'utf8') === logBefore, 'the client log is neither counted as a trace nor evicted')

const bad = await post('/trace', { nothing: true })
check(bad.status === 400 && traces().length === TRACE_CAP && traces().includes(`${body.id}.json`), 'a malformed upload is refused and costs the store nothing', String(bad.status))

// Stale lines of the shape the relay writes, filling the log to its cap.
const stale = (i) => `2020-01-01T00:00:00.000Z  1.2.3.4  abc1234  warn  stale ${i} ${'x'.repeat(80)}\n`
let seeded = '', n = 0
while (seeded.length < LOG_CAP) seeded += stale(n++)
writeFileSync(join(dir, 'client-log.txt'), seeded)
const logged = await post('/log', { message: 'the newest line', level: 'warn' })
check(logged.status === 200, 'a line posted to a full client log is accepted', String(logged.status))
const lines = logLines()
check(lines.at(-1).endsWith('the newest line'), 'the client log keeps that newest line, last')
check(!lines.some((l) => l.includes(` stale 0 `)), 'the oldest lines went to make room for it')
check(lines.every((l) => l.startsWith('2') && /  (warn|log )  /.test(l)), 'the trim leaves only whole lines')
check(statSync(join(dir, 'client-log.txt')).size < LOG_CAP, 'the client log stays under its cap', String(statSync(join(dir, 'client-log.txt')).size))
check(lines.length > n / 2, 'the trim keeps most of the log, so it does not rewrite the file on every line', `${lines.length} of ${n}`)

server.removeAllListeners('exit')
if (failures > 0) {
  console.error(`\n${failures} relay store check(s) failed`)
  process.exit(1)
}
console.log('\nrelay store checks passed')
process.exit(0)
