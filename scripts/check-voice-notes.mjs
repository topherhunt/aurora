// Voice notes end to end in Node: src/v2/voice-note.js (its mic and recorder stubbed) POSTs to a real relay
// (server/src/main.js) on a temp NOTE_DIR, which files the audio byte for byte beside its context, and refuses what
// is not a note and anything past a full inbox.
//
//   node scripts/check-voice-notes.mjs

import { spawn } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const NOTE_MAX = 300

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
const dir = mkdtempSync(join(tmpdir(), 'voice-notes-'))
const notes = join(dir, 'notes')
const server = spawn(process.execPath, ['server/src/main.js'], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), TRACE_DIR: dir, NOTE_DIR: notes }, stdio: ['ignore', 'pipe', 'inherit'] })
process.on('exit', () => { server.kill(); rmSync(dir, { recursive: true, force: true }) })
await new Promise((res, rej) => {
  server.on('exit', (code) => rej(new Error(`relay exited ${code} before listening`)))
  const poll = async () => {
    try { await fetch(`http://127.0.0.1:${port}/health`); res() } catch { setTimeout(poll, 50) }
  }
  poll()
})

// The browser the module expects: a recorder that yields `take` on stop, a mic whose tracks record being stopped, and a relative fetch.
const take = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from('opus frames, ünïcode-safe?')])
let micStopped = 0
globalThis.MediaRecorder = class {
  static isTypeSupported(type) { return type === 'audio/webm;codecs=opus' }
  constructor(stream, opts) { this.opts = opts }
  start() {}
  stop() { this.ondataavailable({ data: new Blob([take]) }); this.onstop() }
}
Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => micStopped++ }] }) } } })
const realFetch = globalThis.fetch
globalThis.fetch = (url, init) => realFetch(`http://127.0.0.1:${port}${url}`, init)
const { VoiceNote } = await import('../src/v2/voice-note.js')

const context = { at: { x: 1204, y: 88, z: -332 }, look: { x: 0.5, y: -0.1, z: 0.86 }, cave: 3, clock: '12:30', weather: 'clear — "fog" & ünïcode' }
const cues = []
const note = new VoiceNote({ context: () => context, refresh: () => {}, cue: (starting) => cues.push(starting) })
await note.toggle()
check(note.label() === 'rec', 'the first press records', note.label())
note.stop()
const settled = Date.now()
while (note.label() === 'sending' && Date.now() - settled < 5000) await new Promise((r) => setTimeout(r, 20))
check(/^filed \d+:\d\d$/.test(note.label()), 'the second press files the note', note.label())
check(cues.join() === 'true,false' && micStopped === 1, 'the note cues its start and stop and lets the mic go', `cues ${cues} mic stopped ${micStopped}`)
const filed = readdirSync(notes).sort()
check(filed.length === 2 && filed[0].endsWith('.json') && filed[1].endsWith('.webm') && filed[0].slice(0, -5) === filed[1].slice(0, -5), 'the relay files one .json and one .webm under one id, no .part left', filed.join(' '))
check(readFileSync(join(notes, filed[1])).equals(take), 'the audio arrives byte for byte')
const stored = JSON.parse(readFileSync(join(notes, filed[0]), 'utf8'))
check(stored.weather === context.weather && stored.cave === 3 && stored.at.z === -332 && typeof stored.seconds === 'number', 'the context survives the header, non-ASCII included', JSON.stringify(stored))
check(stored.bytes === take.length && typeof stored.git.commit === 'string', 'the relay adds the size and the deployed commit', JSON.stringify(stored))

const post = (body, headers) => realFetch(`http://127.0.0.1:${port}/note`, { method: 'POST', body, headers })
const ctx = { 'x-note-context': encodeURIComponent('{}') }
let r = await post(take, {})
check(r.status === 400, 'a note without its context header is refused', String(r.status))
r = await post(Buffer.from('ID3 this is an mp3'), ctx)
check(r.status === 400, 'a body that is not WebM is refused', String(r.status))
r = await post(take, { 'x-note-context': 'not json' })
check(r.status === 400, 'a context that is not JSON is refused', String(r.status))
check(readdirSync(notes).length === 2, 'refused notes leave nothing behind', readdirSync(notes).join(' '))

for (let i = readdirSync(notes).filter((f) => f.endsWith('.webm')).length; i < NOTE_MAX; i++) writeFileSync(join(notes, `2020-01-01T00-00-${String(i).padStart(5, '0')}Z.webm`), take)
r = await post(take, ctx)
check(r.status === 507, 'a full inbox refuses the next note', String(r.status))
check(readdirSync(notes).length === NOTE_MAX + 1, 'and keeps every note it held', String(readdirSync(notes).length))
const full = new VoiceNote({ context: () => context, refresh: () => {}, cue: () => {} })
const warn = console.error
console.error = () => {}
await full.toggle()
full.stop()
while (full.label() === 'sending') await new Promise((res) => setTimeout(res, 20))
console.error = warn
check(full.label() === 'full', 'the row says the inbox is full', full.label())

server.removeAllListeners('exit')
if (failures > 0) {
  console.error(`\n${failures} voice note check(s) failed`)
  process.exit(1)
}
console.log('\nvoice note checks passed')
process.exit(0)
