// What people cry in a fight (src/v2/render/brawls.js), a man's and a woman's, into public/sounds/npc-*.mp3.
// Raw MP3s are cached in work/tts/<speaker>/brawl/ (a file there is never fetched again; delete one to say it afresh).
//
//   node tools/voice/brawl.mjs          # dry run when anything is missing: what would be sent
//   node tools/voice/brawl.mjs --yes    # spends OpenRouter credit on the missing lines, then writes them all

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { speak, key } from './eleven-v4.mjs'
import { WARM, toMp3 } from './speech-mp3.mjs'

const VOICES = { man: 'george', woman: 'alice' }
const LINES = {
  'fight-yell': '[Scottish accent] [shouting a furious battle cry, charging] Raaaargh! Have at you!',
  yield: '[Scottish accent] [beaten, winded, lying on the ground] I yield... I yield!',
  mercy: '[Scottish accent] [weakly, in pain, begging] Mercy... mercy...',
}
const KBPS = 64
const raw = (voice, id) => new URL(`./work/tts/${voice}/brawl/${id}.mp3`, import.meta.url)
const all = Object.entries(VOICES).flatMap(([who, voice]) => Object.entries(LINES).map(([id, text]) => ({ who, voice, id, text })))
const todo = all.filter((l) => !existsSync(raw(l.voice, l.id)))
console.log(`${all.length} lines, ${todo.length} not yet said: ${todo.reduce((n, l) => n + l.text.length, 0)} characters`)
if (todo.length > 0 && !process.argv.includes('--yes')) { console.log('dry run: add --yes to send'); process.exit(0) }
if (todo.length > 0) {
  const auth = key()
  await Promise.all(todo.map(async (l) => {
    mkdirSync(new URL('.', raw(l.voice, l.id)), { recursive: true })
    writeFileSync(raw(l.voice, l.id), await speak(auth, l.voice, l.text))
  }))
}
const SILENCE = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
for (const l of all) {
  const mp3 = execFileSync('ffmpeg', ['-v', 'error', '-i', raw(l.voice, l.id).pathname, '-af', `${SILENCE},${WARM},loudnorm=I=-16:TP=-1.5`, '-ar', '44100', ...toMp3(KBPS)], { maxBuffer: 1 << 26 })
  writeFileSync(new URL(`../../public/sounds/npc-${l.id}-${l.who}.mp3`, import.meta.url), mp3)
  console.log(`npc-${l.id}-${l.who}.mp3 ${(mp3.length / 1024).toFixed(0)} KB`)
}
