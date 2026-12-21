// The recorded clips for /talk-lab: each line's voice moment (book/clips.js) said in a man's or a woman's voice, and gossip joined up from its pieces, picked as the game picks them (talk/lines.js).
import { mulberry32 } from './sim/mathx.js'
import { joined } from './v2/audio/voices.js'
import { seedOf } from './v2/dialogue/game.js'
import { LinePicker, gossipPick } from './v2/talk/lines.js'
import { VOICE } from './v2/talk/mind.js'

const BASE = '/sounds/voice/'
const fetched = async (url, as) => { const r = await fetch(url); if (!r.ok) throw new Error(`talk-lab: ${url} answered ${r.status}`); return r[as]() }
const picker = new LinePicker(await fetched(`${BASE}moments.json`, 'json'), Date.now() % 1e6)
const packs = {}
const packOf = (pack) => (packs[pack] ??= Promise.all([fetched(`${BASE}${pack}.json`, 'json'), fetched(`${BASE}${pack}.mp3`, 'arrayBuffer')]))

let audio = null, playing = null

/** What a cast person says `said` (chatter.js) with: their own pace, so two of one voice can be told apart. */
export function gossipOf(who, said) {
  const pack = who.child ? 'girl' : who.p.he === 'he' ? 'man' : 'woman'
  return gossipPick({ pack, rate: 1 + (mulberry32(seedOf(who.id))() * 2 - 1) * VOICE.rate, tilt: 0 }, said)
}

/** Which recording a line will be said with: `{ pack, line }`. `who` is a cast person. */
export const clipOf = (who, moment) => picker.pick({ id: who.id, kind: 'human', voice: { pack: who.p.he === 'he' ? 'man' : 'woman', rate: 1, tilt: 0 } }, moment, { now: performance.now() / 1000, force: true })

/** Plays `clip` alone and resolves when it ends or another cuts it off. The browser allows it only after a click on the page. */
export async function play(clip) {
  audio ??= new AudioContext()
  const [{ lines }, bytes] = await packOf(clip.pack)
  const read = (line) => audio.decodeAudioData(bytes.slice(lines[line][0], lines[line][0] + lines[line][1]))
  const buffer = await (clip.said ? joined(audio, clip.said, read) : read(clip.line))
  playing?.stop()
  const source = playing = audio.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = clip.rate
  source.connect(audio.destination)
  source.start()
  await new Promise((done) => { source.onended = done })
  if (playing === source) playing = null
  return playing === null
}

let run = 0
/** Plays `clips` one after another, until something else is played. */
export async function playAll(clips) {
  const mine = ++run
  for (const c of clips) if (mine !== run || !(await play(c))) return
}
