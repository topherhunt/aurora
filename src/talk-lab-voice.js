// The recorded clips for /talk-lab: each line's voice moment (book/clips.js) said in a man's or a woman's voice, picked as the game picks them (talk/lines.js).
import { LinePicker } from './v2/talk/lines.js'

const BASE = '/sounds/voice/'
const fetched = async (url, as) => { const r = await fetch(url); if (!r.ok) throw new Error(`talk-lab: ${url} answered ${r.status}`); return r[as]() }
const picker = new LinePicker(await fetched(`${BASE}moments.json`, 'json'), Date.now() % 1e6)
const packs = {}
const packOf = (pack) => (packs[pack] ??= Promise.all([fetched(`${BASE}${pack}.json`, 'json'), fetched(`${BASE}${pack}.mp3`, 'arrayBuffer')]))

let audio = null, playing = null

/** Which recording a line will be said with: `{ pack, line }`. `who` is a cast person. */
export const clipOf = (who, moment) => picker.pick({ id: who.id, kind: 'human', voice: { pack: who.p.he === 'he' ? 'man' : 'woman', rate: 1, tilt: 0 } }, moment, { now: performance.now() / 1000, force: true })

/** Plays `clip` alone and resolves when it ends or another cuts it off. The browser allows it only after a click on the page. */
export async function play(clip) {
  audio ??= new AudioContext()
  const [{ lines }, bytes] = await packOf(clip.pack), [from, length] = lines[clip.line]
  const buffer = await audio.decodeAudioData(bytes.slice(from, from + length))
  playing?.stop()
  const source = playing = audio.createBufferSource()
  source.buffer = buffer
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
