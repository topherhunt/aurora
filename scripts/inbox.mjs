// The voice-note inbox that devops/fetch-notes.sh fills (tmp/inbox/<id>.webm + <id>.json): transcribes each note
// that has no <id>.txt yet with whisper.cpp, then prints the new ones, oldest first, with where she stood. A note is new
// until it is marked; the marks are kept in _notes/voice-notes.json, and outlive the note itself.
//
//   node scripts/inbox.mjs                                  transcribe, and list the new notes
//   node scripts/inbox.mjs --status                         one line for every note marked, the open ones first
//   node scripts/inbox.mjs --all                            list every note still in tmp/inbox, marked or not
//   node scripts/inbox.mjs --mark <id> done|open "<what came of it>"   (open: read, but something is left to do)
//   node scripts/inbox.mjs --clear <id>...|done             delete notes marked done (audio, context and transcript)
//
// Needs ffmpeg and whisper-cli (Homebrew whisper-cpp); WHISPER_MODEL overrides the model file.

import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { sceneLines } from '../src/v2/scene-context.js'

const INBOX = new URL('../tmp/inbox/', import.meta.url).pathname
const MARKS = new URL('../_notes/voice-notes.json', import.meta.url).pathname
const MODEL = process.env.WHISPER_MODEL || join(homedir(), '.cache/whisper-cpp/ggml-large-v3-turbo.bin')
// Whisper spells the game's own words from this; without it a lithian comes back as lithium.
const VOCAB = 'Aurora, Quest, lithians, bone drakes, dreapers, chimeskinks, rumpuses, striders, leafkin, hobs, wisps, stalkers, giants, townsfolk, deadwood, cave mouth, cave-in, debug panel, LOD, draw calls, fps.'

const ids = () => (existsSync(INBOX) ? readdirSync(INBOX).filter((f) => f.endsWith('.webm')).map((f) => f.slice(0, -5)).sort() : [])

const args = process.argv.slice(2)
const marks = JSON.parse(readFileSync(MARKS, 'utf8'))
if (args[0] === '--mark') {
  const [, id, status, outcome] = args
  if (args.length !== 4 || !['done', 'open'].includes(status) || outcome.trim() === '') throw new Error('--mark takes a note id, done or open, and what came of it in quotes')
  if (!ids().includes(id) && !Object.hasOwn(marks, id)) throw new Error(`no note ${id} in ${INBOX} or ${MARKS}`)
  marks[id] = { status, outcome }
  writeFileSync(MARKS, `${JSON.stringify(Object.fromEntries(Object.entries(marks).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`)
  console.log(`${id} is ${status}`)
  process.exit(0)
}
if (args[0] === '--status') {
  for (const want of ['open', 'done']) {
    const of = Object.entries(marks).filter(([, m]) => m.status === want)
    console.log(`${of.length} ${want}`)
    for (const [id, m] of of) console.log(`  ${id}  ${m.outcome}`)
  }
  console.log(`${ids().filter((id) => !Object.hasOwn(marks, id)).length} new`)
  process.exit(0)
}
if (args[0] === '--clear') {
  const held = ids()
  const doomed = args[1] === 'done' ? held.filter((id) => marks[id]?.status === 'done') : args.slice(1)
  if (doomed.length === 0) throw new Error('--clear takes note ids or `done`, and nothing here is done')
  for (const id of doomed) {
    if (!held.includes(id)) throw new Error(`no note ${id} in ${INBOX}`)
    if (marks[id]?.status !== 'done') throw new Error(`note ${id} is not marked done`)
    for (const ext of ['webm', 'json', 'txt']) if (existsSync(join(INBOX, `${id}.${ext}`))) unlinkSync(join(INBOX, `${id}.${ext}`))
  }
  console.log(`cleared ${doomed.length} note(s); ${ids().length} left`)
  process.exit(0)
}
const all = args[0] === '--all'
if (args.length > (all ? 1 : 0)) throw new Error(`unknown arguments: ${args.join(' ')}`)
if (!existsSync(MODEL)) throw new Error(`no whisper model at ${MODEL} (set WHISPER_MODEL)`)

const scratch = mkdtempSync(join(tmpdir(), 'inbox-'))
try {
  for (const id of ids()) {
    if (existsSync(join(INBOX, `${id}.txt`))) continue
    const wav = join(scratch, `${id}.wav`)
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', join(INBOX, `${id}.webm`), '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav])
    execFileSync('whisper-cli', ['-m', MODEL, '-f', wav, '-l', 'en', '-nt', '-np', '--prompt', VOCAB, '-otxt', '-of', join(INBOX, id)], { stdio: ['ignore', 'ignore', 'pipe'] })
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}

const notes = ids().filter((id) => all || !Object.hasOwn(marks, id))
console.log(`${notes.length} ${all ? '' : 'new '}note(s) of ${ids().length} in tmp/inbox\n`)
for (const id of notes) {
  const c = JSON.parse(readFileSync(join(INBOX, `${id}.json`), 'utf8'))
  console.log(`${id}  ${c.seconds}s  at (${c.at.x}, ${c.at.y}, ${c.at.z}) looking (${c.look.x}, ${c.look.y}, ${c.look.z})  ${c.clock} ${c.weather}  commit ${c.git.commit}`)
  // Notes filed before scenes were recorded have none.
  if (c.scene !== undefined) for (const line of sceneLines(c.scene)) console.log(`    ${line}`)
  if (Object.hasOwn(marks, id)) console.log(`  ${marks[id].status}: ${marks[id].outcome}`)
  console.log(`  ${readFileSync(join(INBOX, `${id}.txt`), 'utf8').trim().replace(/\s*\n\s*/g, ' ')}\n`)
}
