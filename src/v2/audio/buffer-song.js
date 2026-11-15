// ---------------------------------------------------------------------------
// A song with no media element (DESIGN.md §30, The score): music.js drives it
// through the few HTMLMediaElement members it uses. A playing <audio> element
// holds one Quest 2's whole process at a third of its speed
// (_notes/perf-ledger.md, The malaise), so the mp3 is fetched whole, indexed by
// frame, and decoded SLICE_S at a time by decodeAudioData, the path every clip
// already takes. A whole decoded song is 60 to 160 MB of PCM; two slices are 10.
//
// A slice is a run of whole mp3 frames, cut from the bytes and decoded alone.
// Its first LEAD frames are not played: a frame borrows bits from the ones
// before it and overlaps the one before, so a decode that starts cold is wrong
// for a few. Neighbouring slices share XFADE_S, crossed linearly.
// ---------------------------------------------------------------------------

const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const RATES = [44100, 48000, 32000]
/** Samples in an MPEG-1 Layer III frame. */
export const FRAME = 1152

/**
 * The frames of an MPEG-1 Layer III file: `{ sampleRate, offsets }`, `offsets[i]` the byte frame i starts at and
 * `offsets[n]` the byte past the last. Skips an ID3v2 tag and the Xing/Info frame; stops at the first byte that is
 * no frame header (an ID3v1 tag, or the end). Throws when it finds no frame.
 */
export function indexMp3(bytes) {
  let p = 0
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) p = 10 + ((bytes[6] & 0x7f) << 21 | (bytes[7] & 0x7f) << 14 | (bytes[8] & 0x7f) << 7 | (bytes[9] & 0x7f)) + (bytes[5] & 0x10 ? 10 : 0)
  const offsets = []
  let sampleRate = 0
  while (p + 4 <= bytes.length && bytes[p] === 0xff && (bytes[p + 1] & 0xfe) === 0xfa) {
    const kbps = BITRATES[bytes[p + 2] >> 4], rate = RATES[(bytes[p + 2] >> 2) & 3]
    if (!kbps || !rate) break
    const next = p + Math.floor(144000 * kbps / rate) + ((bytes[p + 2] >> 1) & 1)
    if (next > bytes.length) break
    // The Xing/Info frame sits after the side info: 17 bytes mono, 32 otherwise.
    const tag = p + 4 + ((bytes[p + 3] >> 6) === 3 ? 17 : 32)
    const word = String.fromCharCode(bytes[tag], bytes[tag + 1], bytes[tag + 2], bytes[tag + 3])
    if (offsets.length > 0 || (word !== 'Xing' && word !== 'Info')) {
      if (sampleRate !== 0 && rate !== sampleRate) throw new Error(`indexMp3: the sample rate changes at byte ${p}`)
      sampleRate = rate
      offsets.push(p)
    }
    p = next
  }
  if (offsets.length === 0) throw new Error('indexMp3: no MPEG-1 Layer III frame found')
  offsets.push(p)
  return { sampleRate, offsets }
}

/** Seconds of song a slice plays; LEAD frames decoded before it and unplayed, TAIL after it for the cross. */
export const SLICE_S = 12
export const LEAD = 10
export const TAIL = 1
export const XFADE_S = 0.01
/** A song starts this long after its first slice is decoded. */
export const START_S = 0.05
/** A decoded slice may miss its frame count by this many samples before it is reported: one dropped frame is FRAME. */
const LENGTH_SLACK = 256
/** Slices decoded this page load and the milliseconds their decodes took in all, for the traces. */
export const decoded = { slices: 0, ms: 0 }

const fetchBytes = async (url) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return res.arrayBuffer()
}

export class BufferSong {
  /**
   * @param engine  a SoundEngine: its `ctx` decodes and plays, its `master` takes the song.
   * @param url     the mp3.
   * @param report  message -> void, for a slice that decodes to the wrong length (log-ship.js reportWarning).
   * @param fetch   url -> Promise<ArrayBuffer>; the gate's.
   */
  constructor({ engine, url, report, fetch = fetchBytes }) {
    this.ctx = engine.ctx
    this.url = url
    this.report = report
    this.fetch = fetch
    this.out = this.ctx.createGain()
    this.out.gain.value = 1
    this.out.connect(engine.master)
    this._volume = 1
    this.preload = ''
    this.paused = true
    this.ended = false
    this.error = null
    this.duration = NaN
    this.readyState = 0
    this.networkState = 0
    this.listeners = new Map()
    // Bumped by every stop, so a fetch or decode that lands after one is dropped.
    this.gen = 0
    this.bytes = null
    this.index = null
    // Timeline second `from` sounds at context time `t0`; null until the first slice is scheduled.
    this.from = 0
    this.t0 = null
    // The next slice to decode, whether one is decoding, and the scheduled sources that have not ended.
    this.next = 0
    this.decoding = false
    this.live = new Set()
    this.misfit = false
  }

  addEventListener(type, fn) {
    this.listeners.set(type, fn)
  }

  _emit(type) {
    const fn = this.listeners.get(type)
    if (fn) fn()
  }

  get volume() {
    return this._volume
  }

  set volume(v) {
    if (v === this._volume) return
    this._volume = v
    this.out.gain.value = v
  }

  get currentTime() {
    if (this.t0 === null) return this.from
    return Math.min(this.duration, Math.max(this.from, this.from + this.ctx.currentTime - this.t0))
  }

  /** A seek: while playing, the song starts over from `s`. */
  set currentTime(s) {
    const playing = !this.paused
    this._stop()
    this.from = s
    this.ended = false
    if (playing) this._begin()
  }

  play() {
    if (!this.paused) return Promise.resolve()
    this.paused = false
    this.ended = false
    this.error = null
    this._emit('play')
    return this._begin()
  }

  pause() {
    if (this.paused) return
    const at = this.currentTime
    this._stop()
    this.from = at
    this.paused = true
    this._forget()
    this._emit('pause')
  }

  /** Silence every source and drop what is in flight; the bytes stay. */
  _stop() {
    this.gen++
    for (const v of this.live) {
      v.src.onended = null
      v.src.stop()
      v.gain.disconnect()
    }
    this.live.clear()
    this.t0 = null
    this.decoding = false
  }

  _forget() {
    this.bytes = null
    this.index = null
    this.readyState = 0
    this.networkState = 0
  }

  _fail(err) {
    this._stop()
    this._forget()
    this.paused = true
    this.error = { code: 4, message: String(err && err.message || err) }
    this._emit('error')
  }

  _finish() {
    this._stop()
    this._forget()
    this.from = this.duration
    this.paused = true
    this.ended = true
    this._emit('pause')
    this._emit('ended')
  }

  /** Frames a slice plays. */
  get _n() {
    return Math.round(SLICE_S * this.index.sampleRate / FRAME)
  }

  async _begin() {
    const gen = this.gen
    try {
      if (this.bytes === null) {
        this.networkState = 2
        const bytes = await this.fetch(this.url)
        if (gen !== this.gen) return
        this.index = indexMp3(new Uint8Array(bytes))
        this.bytes = bytes
        this.networkState = 1
        this.readyState = 1
        this.duration = (this.index.offsets.length - 1) * FRAME / this.index.sampleRate
      }
      if (this.from >= this.duration) { this._finish(); return }
      this.next = Math.floor(this.from * this.index.sampleRate / FRAME / this._n)
      await this._pump(gen)
    } catch (err) {
      if (gen === this.gen) this._fail(err)
    }
  }

  /** Decode and schedule slices until the next one's head is more than a slice ahead of the song; every source's end calls back here. */
  async _pump(gen) {
    if (this.decoding) return
    const { offsets, sampleRate } = this.index
    const frames = offsets.length - 1, n = this._n, sec = FRAME / sampleRate
    while (gen === this.gen && this.next * n < frames && this.next * n * sec - this.currentTime <= SLICE_S) {
      const k = this.next++
      const a = Math.max(0, k * n - LEAD), b = Math.min(frames, (k + 1) * n + TAIL)
      this.decoding = true
      const began = performance.now()
      const buffer = await this.ctx.decodeAudioData(this.bytes.slice(offsets[a], offsets[b]))
      decoded.slices++
      decoded.ms += performance.now() - began
      if (gen !== this.gen) return
      this.decoding = false
      const want = Math.round((b - a) * FRAME * this.ctx.sampleRate / sampleRate)
      if (Math.abs(buffer.length - want) > LENGTH_SLACK && !this.misfit) {
        this.misfit = true
        this.report(`[music] ${this.url} slice ${k} decoded to ${buffer.length} samples, not ${want}: its joins will not meet`)
      }
      this._schedule(k, buffer, a * sec, gen)
    }
    if (gen === this.gen && this.next * n >= frames && this.live.size === 0) this._finish()
  }

  /** Slice `k`, decoded from timeline second `base`, onto the context's clock: from its head (or the seek, or now when it is late) to its end plus the cross. */
  _schedule(k, buffer, base, gen) {
    const ctx = this.ctx
    const frames = this.index.offsets.length - 1, n = this._n, sec = FRAME / this.index.sampleRate
    const last = (k + 1) * n >= frames
    const end = Math.min(frames, (k + 1) * n) * sec
    if (this.t0 === null) {
      this.t0 = ctx.currentTime + START_S
      this.readyState = 4
      this._emit('playing')
    }
    let pos = Math.max(k * n * sec, this.from)
    let when = this.t0 + pos - this.from
    if (when < ctx.currentTime) {
      pos += ctx.currentTime - when
      when = ctx.currentTime
      this._emit('waiting')
    }
    if (end - pos < 2 * XFADE_S) return
    const src = ctx.createBufferSource()
    const gain = ctx.createGain()
    src.buffer = buffer
    src.connect(gain)
    gain.connect(this.out)
    gain.gain.setValueAtTime(0, when)
    gain.gain.linearRampToValueAtTime(1, when + XFADE_S)
    src.start(when, pos - base)
    if (!last) {
      const stop = this.t0 + end - this.from
      gain.gain.setValueAtTime(1, stop)
      gain.gain.linearRampToValueAtTime(0, stop + XFADE_S)
      src.stop(stop + XFADE_S)
    }
    const voice = { src, gain }
    this.live.add(voice)
    src.onended = () => {
      gain.disconnect()
      this.live.delete(voice)
      this._pump(gen).catch((err) => { if (gen === this.gen) this._fail(err) })
    }
  }
}
