// The voice-note inbox that devops/fetch-notes.sh fills (tmp/inbox/<id>.webm + <id>.json): transcribes each note
// that has no <id>.txt yet with whisper.cpp, then prints every note, oldest first, with where she stood.
//
//   node scripts/inbox.mjs                  transcribe and list
//   node scripts/inbox.mjs --clear <id>...  delete handled notes (audio, context and transcript)
//   node scripts/inbox.mjs --clear all
//
// Needs ffmpeg and whisper-cli (Homebrew whisper-cpp); WHISPER_MODEL overrides the model file.

import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { sceneLines } from '../src/v2/scene-context.js'

const INBOX = new URL('../tmp/inbox/', import.meta.url).pathname
const MODEL = process.env.WHISPER_MODEL || join(homedir(), '.cache/whisper-cpp/ggml-large-v3-turbo.bin')
// Whisper spells the game's own words from this; without it a lithian comes back as lithium.
const VOCAB = 'Aurora, Quest, lithians, bone drakes, dreapers, chimeskinks, rumpuses, striders, leafkin, hobs, wisps, stalkers, giants, townsfolk, deadwood, cave mouth, cave-in, debug panel, LOD, draw calls, fps.'

const ids = () => (existsSync(INBOX) ? readdirSync(INBOX).filter((f) => f.endsWith('.webm')).map((f) => f.slice(0, -5)).sort() : [])

const args = process.argv.slice(2)
if (args[0] === '--clear') {
  const held = ids()
  const doomed = args[1] === 'all' ? held : args.slice(1)
  if (doomed.length === 0) throw new Error('--clear takes note ids or `all`')
  for (const id of doomed) {
    if (!held.includes(id)) throw new Error(`no note ${id} in ${INBOX}`)
    for (const ext of ['webm', 'json', 'txt']) if (existsSync(join(INBOX, `${id}.${ext}`))) unlinkSync(join(INBOX, `${id}.${ext}`))
  }
  console.log(`cleared ${doomed.length} note(s); ${ids().length} left`)
  process.exit(0)
}
if (args.length > 0) throw new Error(`unknown arguments: ${args.join(' ')}`)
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

const notes = ids()
console.log(`${notes.length} note(s) in tmp/inbox\n`)
for (const id of notes) {
  const c = JSON.parse(readFileSync(join(INBOX, `${id}.json`), 'utf8'))
  console.log(`${id}  ${c.seconds}s  at (${c.at.x}, ${c.at.y}, ${c.at.z}) looking (${c.look.x}, ${c.look.y}, ${c.look.z})  ${c.clock} ${c.weather}  commit ${c.git.commit}`)
  // Notes filed before scenes were recorded have none.
  if (c.scene !== undefined) for (const line of sceneLines(c.scene)) console.log(`    ${line}`)
  console.log(`  ${readFileSync(join(INBOX, `${id}.txt`), 'utf8').trim().replace(/\s*\n\s*/g, ' ')}\n`)
}
