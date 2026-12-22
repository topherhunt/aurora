// The gossip voices (design/53-gossip-grammar.md): records whole sentences and cuts them into the pieces src/v2/dialogue/book/gossip.js names, so a piece keeps the running speech around it and joins to any other.
// Raw MP3s are cached in work/tts/<speaker>/gossip/ (a file there is never fetched again; delete one to say it afresh). Every run cuts them all again and writes public/sounds/voice/gossip-{man,woman}.{mp3,json}.
//
//   node tools/voice/gossip.mjs          # dry run when anything is missing: what would be sent
//   node tools/voice/gossip.mjs --yes    # spends OpenRouter credit on the missing sentences, then cuts and packs

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, rmSync } from 'node:fs'
import { broken, wordsOf, PIECES, REUSED, WHOLE, HAPPENED, FELT } from '../../src/v2/dialogue/book/gossip.js'
import { trim } from '../../src/v2/audio/stitch.js'
import { speak, key } from './eleven-v4.mjs'
import { WARM, KBPS, toMp3 } from './speech-mp3.mjs'

const WORK = new URL('./work/', import.meta.url)
const OUT = new URL('../../public/sounds/voice/', import.meta.url)
const VOICES = { man: 'george', woman: 'alice' }
// No "..." in a sentence to be cut: the voice drags every word around one, and the joins then sound slow.
const NOTE = '[Scottish accent] [gossiping with a neighbour]'
const RATE = 44100, AT_ONCE = 4
const PCM = new URL('gossip.f32', WORK).pathname

// A piece is cut from the first sentence it stands in. Every opener is said before "helped": an 'h' leaves the word before it clean, where "the fisher gave" would leave a 'g' on the fisher. "A gem" and its like follow a hard 't', so the "a" has an edge to cut at.
const OPENERS = Object.keys(PIECES).filter((k) => broken([k, 'missing']) === null).map((k) => `${k} helped >miner`)
const DEEDS = `stranger rude >farmer/farmer laughed >skald/innkeeper accused >shepherd/smith shouted >guard/guard barged >innkeeper/alchemist refused >miner/miner wouldnt >steward/somebody stolefrom >alchemist/traveller lied >battlemage/hunter fight >shieldmaiden/
  skald ranaway >dragon/weeone trick >thane/wolf attacked >hunter/healer kind >weeone/shepherd helped >healer/woodcutter offered >fisher/fisher gave >smith/cook sorry >maid/shieldmaiden saved >fox/maid fancy >woodcutter/
  lord married >herbalist/trapper deal >me/steward seenwith >yardhand/me asked >weather/herbalist looking >key/yeti found >trapper/littlefolk brought >animals/servant lost >money/fox stole >sleigh/farmer hid >food/
  strider broke >door/battlemage mess >work/cook made >something/everybody hung >tree/yardhand fed >stranger/trapper chased >cook/nobody killed >dragon/dragon burned >house/nobody opened >door/farmer saw >lord`
const CLOSERS = `farmer hung >gem/guard hung >wreath/hunter asked >atree/miner asked >wolf/skald asked >yeti/healer asked >ghost/trapper asked >strider/smith asked >traveller/farmer shouted >everybody/skald shouted >servant/shepherd asked >littlefolk`
const MORE = `about >work/then farmer furious/tree bare/tree none/tree lit/door shut/door open/dragon cameDown/fox near/ghost noise/weeone missing/weeone home/shepherd scared`
const inMore = new Set(MORE.split(/[/ ]/))
const ANYONE = ['farmer', 'miner', 'skald', 'hunter', 'guard', 'healer']
const REST = [...Object.keys(HAPPENED), ...Object.keys(FELT)].filter((k) => k === 'furious' || !inMore.has(k)).map((k, i) => `${ANYONE[i % ANYONE.length]} ${k}`)
const SAID = [...OPENERS, ...DEEDS.split('/'), ...CLOSERS.split('/'), ...REST, ...MORE.split('/'), ...Object.keys(WHOLE)].map((s) => s.trim().split(/\s+/))

const cuts = {} // token -> [sentence, index in it]
for (const s of SAID) {
  const why = broken(s)
  if (why !== null) throw new Error(`gossip: ${s.join(' ')}: ${why}`)
  s.forEach((k, i) => { cuts[k] ??= [s, i] })
}
const missing = Object.keys(PIECES).filter((k) => cuts[k] === undefined && REUSED[k] === undefined)
if (missing.length > 0) throw new Error(`gossip: no sentence says ${missing.join(', ')}`)
if (process.argv.includes('--list')) { for (const s of SAID) console.log(wordsOf([s])); process.exit(0) }

const file = (s) => s.join('_').replaceAll('>', '-')
const raw = (voice, s) => new URL(`tts/${voice}/gossip/${file(s)}.mp3`, WORK)
const todo = Object.values(VOICES).flatMap((voice) => SAID.filter((s) => !existsSync(raw(voice, s))).map((s) => ({ voice, s, text: `${NOTE} ${wordsOf([s])}` })))
console.log(`${SAID.length} sentences x ${Object.keys(VOICES).length} voices, ${todo.length} not yet said: ${todo.reduce((n, t) => n + t.text.length, 0)} characters`)
if (todo.length > 0) {
  if (!process.argv.includes('--yes')) { console.log('dry run: add --yes to send'); process.exit(0) }
  for (const voice of Object.values(VOICES)) mkdirSync(new URL(`tts/${voice}/gossip/`, WORK), { recursive: true })
  const auth = key()
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let t = todo.shift(); t !== undefined; t = todo.shift()) writeFileSync(raw(t.voice, t.s), await speak(auth, t.voice, t.text))
  }))
}

const recorded = Object.values(VOICES).flatMap((voice) => SAID.map((s) => ({ voice, s, mp3: raw(voice, s).pathname, words: raw(voice, s).pathname.replace(/mp3$/, 'json') })))
const unaligned = recorded.filter((r) => r.s.length > 1 && (!existsSync(r.words) || statSync(r.words).mtimeMs < statSync(r.mp3).mtimeMs))
if (unaligned.length > 0) {
  const jobs = new URL('gossip-align.json', WORK).pathname
  writeFileSync(jobs, JSON.stringify(unaligned.map((r) => [r.mp3, wordsOf([r.s]), r.words])))
  execFileSync('uv', ['run', new URL('./align.py', import.meta.url).pathname, jobs], { stdio: 'inherit' })
}

/** A recording as samples, its speech at one loudness. */
function load(mp3) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', mp3, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 })
  const s = new Float32Array(new Uint8Array(b).buffer), w = RATE / 100
  const rms = Array.from({ length: Math.floor(s.length / w) }, (_, i) => Math.sqrt(s.subarray(i * w, (i + 1) * w).reduce((n, x) => n + x * x, 0) / w)).filter((r) => r > 0.01)
  const gain = 0.09 / Math.sqrt(rms.reduce((n, r) => n + r * r, 0) / rms.length)
  return s.map((x) => x * gain)
}

/** The quietest moment between `a` and `b` seconds, as a sample. */
function quietest(s, a, b) {
  const w = Math.round(0.005 * RATE), step = Math.round(0.001 * RATE)
  let best = Infinity, at = 0
  for (let i = Math.round(a * RATE); i <= Math.round(b * RATE); i += step) {
    let sum = 0
    for (let j = i - w; j < i + w; j++) sum += s[j] * s[j]
    if (sum < best) { best = sum; at = i }
  }
  return at
}

function pieces({ s, mp3, words }) {
  const all = load(mp3)
  if (s.length === 1) return { [s[0]]: trim(all, RATE) }
  const said = JSON.parse(readFileSync(words, 'utf8')), at = [0]
  let n = 0
  for (const k of s.slice(0, -1)) {
    n += PIECES[k].split(' ').length
    const from = said[n - 1][2], to = said[n][1]
    // A closing d, k, p, t or s comes after a silence, and the aligner ends the word at that silence.
    at.push(s[1] === 'helped' && /[dkptsx]$/.test(PIECES[k]) ? quietest(all, to - 0.06, to - 0.02) : quietest(all, from - 0.01, Math.max(from, to)))
  }
  at.push(all.length)
  return Object.fromEntries(s.map((k, i) => [k, trim(all.slice(at[i], at[i + 1]), RATE)]))
}

for (const [pack, voice] of Object.entries(VOICES)) {
  const cut = new Map(recorded.filter((r) => r.voice === voice).map((r) => [r.s, pieces(r)]))
  const bytes = [], lines = {}
  let off = 0
  for (const k of Object.keys(PIECES)) {
    const samples = REUSED[k] ? trim(load(new URL(`tts/${voice}/${REUSED[k][1]}.mp3`, WORK).pathname), RATE) : cut.get(cuts[k][0])[k]
    // WARM goes on after the cuts: on the whole recording it would move them.
    // Through a file: down a pipe, Node now and then never sends ffmpeg the end of its input, and both wait for ever.
    writeFileSync(PCM, Buffer.from(samples.buffer))
    const mp3 = execFileSync('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', PCM, '-af', WARM, ...toMp3(KBPS)], { maxBuffer: 1 << 26 })
    lines[k] = [off, mp3.length, Math.round(samples.length / RATE * 1000) / 1000]
    bytes.push(mp3)
    off += mp3.length
  }
  writeFileSync(new URL(`gossip-${pack}.mp3`, OUT), Buffer.concat(bytes))
  writeFileSync(new URL(`gossip-${pack}.json`, OUT), JSON.stringify({ lines }))
  console.log(`gossip-${pack}: ${Object.keys(lines).length} pieces, ${(off / 1024).toFixed(0)} KB`)
}
rmSync(PCM)
