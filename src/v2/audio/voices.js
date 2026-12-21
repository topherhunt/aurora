// People's recorded speech (_notes/conversation-and-quests.md, "Voice"): each voice pack (tools/voice/pack.mjs) is
// fetched whole the first time anyone in it speaks, and a line is decoded only when it plays, kept in a small LRU.
// Speech is placed at the speaker: quieter with distance, a little duller, nearly dry, gone past `reach`.

import { trim, stitch } from './stitch.js'

export const SPEECH = {
  // Metres past which nobody is heard, and the span before it over which they fade out.
  reach: 20,
  edge: 5,
  // Full level within this; past it, level falls as near / d.
  near: 2,
  level: 0.9,
  // Chatter not spoken to her, times the level: neighbours talking on the road, not at her.
  aside: 0.6,
  // The engine's air dulling and reverb times this. Speech is heard within 20 m, where the valley's wash and echo make two neighbours a cavern's giant: keep it nearly dry.
  air: 0.3,
  // Lines at once, a conversation reply always among them.
  speaking: 2,
  // Decoded lines kept.
  cache: 48,
}

export class Voices {
  /** `engine` a SoundEngine; packs are read from `base`. */
  constructor(engine, base = 'sounds/voice/') {
    this.engine = engine
    this.base = base
    this.packs = new Map()
    this.decoded = new Map()
    this.playing = new Set()
  }

  _pack(pack) {
    let p = this.packs.get(pack)
    if (p === undefined) {
      p = Promise.all([fetchOk(`${this.base}${pack}.json`).then((r) => r.json()), fetchOk(`${this.base}${pack}.mp3`).then((r) => r.arrayBuffer())]).then(([index, bytes]) => ({ lines: index.lines, bytes }))
      this.packs.set(pack, p)
    }
    return p
  }

  /** `line` of `pack`, or `said` (sentences of gossip pieces) joined up, decoded and in the engine's buffers: its clip name. */
  async _decode({ pack, line, said }) {
    const name = `voice:${pack}:${line ?? said.map((s) => s.join(' ')).join('/')}`
    let job = this.decoded.get(name)
    if (job !== undefined) {
      // Refresh its place in the LRU.
      this.decoded.delete(name)
      this.decoded.set(name, job)
      return job
    }
    job = this._pack(pack).then(async ({ lines, bytes }) => {
      const { ctx, buffers } = this.engine
      const read = (l) => {
        const at = lines[l]
        if (at === undefined) throw new Error(`Voices: ${pack} has no line ${l}`)
        return ctx.decodeAudioData(bytes.slice(at[0], at[0] + at[1]))
      }
      buffers.set(name, line !== undefined ? await read(line) : await joined(ctx, said, read))
      return name
    })
    this.decoded.set(name, job)
    while (this.decoded.size > SPEECH.cache) {
      const [old] = this.decoded.keys()
      this.decoded.delete(old)
      this.engine.buffers.delete(old)
    }
    return job
  }

  /** How loud a voice `d` metres off is, 0 past the reach. */
  static level(d) {
    const fade = Math.max(0, Math.min(1, (SPEECH.reach - d) / SPEECH.edge))
    return (SPEECH.level * SPEECH.near * fade) / Math.max(SPEECH.near, d)
  }

  /**
   * Say `pick` (`{ pack, line, rate, tilt }` from talk/lines.js, or gossip with `said` for its `line`) from `at` {x, y, z}, `d` metres from her. `reply` is a
   * conversation line, which always plays; `outside` a speaker out in the open, behind the walls when she is indoors
   * (anyone else shares her room, on the engine's `near`). Resolves to the seconds it runs, or 0 when it is not heard.
   */
  async say(pick, at, d, { reply = false, outside = false } = {}) {
    if (d >= SPEECH.reach || (!reply && this.playing.size >= SPEECH.speaking)) return 0
    const name = await this._decode(pick)
    // Only leafkin are `bright`: theirs are muffled recorded takes. The human packs are clean TTS, and brightening them clips and turns them tinny.
    const src = this.engine.play(name, { at, rate: pick.rate, tilt: pick.tilt, gain: Voices.level(d) * (reply ? 1 : SPEECH.aside), distance: d, air: SPEECH.air, bright: pick.pack === 'leafkin', bus: outside ? 'air' : 'near', walled: outside })
    if (src === null) return 0
    this.playing.add(src)
    src.addEventListener('ended', () => this.playing.delete(src))
    return this.engine.duration(name) / pick.rate
  }
}

/** `said` as one AudioBuffer, each piece got by `read(token)`. */
export async function joined(ctx, said, read) {
  const cut = async (k) => {
    const b = await read(k)
    return trim(b.getChannelData(0), b.sampleRate)
  }
  const samples = stitch(await Promise.all(said.map((s) => Promise.all(s.map(cut)))), ctx.sampleRate)
  const out = ctx.createBuffer(1, samples.length, ctx.sampleRate)
  out.copyToChannel(samples, 0)
  return out
}

async function fetchOk(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Voices: ${url} answered ${res.status}`)
  return res
}
