// A voice note from the headset: the debug row `voice note` opens the mic, a second press stops it and POSTs the
// take to the relay's /note (server/src/main.js) with where she stood when she began. `bash devops/fetch-notes.sh`
// moves the notes to tmp/inbox/ and `node scripts/inbox.mjs` transcribes them. The dev server has no /note.

import { reportWarning } from './log-ship.js'

const MIME = 'audio/webm;codecs=opus'
// Speech-grade Opus, about 180 KB a minute; whisper reads it as well as a WAV.
const BITS_PER_SECOND = 24000
// Keeps a take under the relay's NOTE_MAX_BYTES.
const MAX_MS = 10 * 60 * 1000

const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

/** host: { context() -> object, refresh(), cue(starting: bool) } */
export class VoiceNote {
  constructor(host) {
    this.host = host
    this.state = 'idle'
    this.recorder = null
    this.stopTimer = 0
  }

  label() {
    return this.state
  }

  async toggle() {
    if (this.recorder !== null) return this.stop()
    if (this.state === 'mic' || this.state === 'sending') return
    this.set('mic')
    try {
      if (!MediaRecorder.isTypeSupported(MIME)) throw new Error(`this browser cannot record ${MIME}`)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } })
      const context = this.host.context()
      const chunks = []
      const startedAt = performance.now()
      const rec = new MediaRecorder(stream, { mimeType: MIME, audioBitsPerSecond: BITS_PER_SECOND })
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data) }
      rec.onerror = (e) => this.fail(e.error)
      rec.onstop = () => {
        for (const t of stream.getTracks()) t.stop()
        this.send(new Blob(chunks, { type: MIME }), performance.now() - startedAt, context)
      }
      rec.start()
      this.recorder = rec
      this.stopTimer = setTimeout(() => this.stop(), MAX_MS)
      this.host.cue(true)
      this.set('rec')
    } catch (err) {
      this.fail(err)
    }
  }

  stop() {
    clearTimeout(this.stopTimer)
    this.recorder.stop()
    this.recorder = null
    this.host.cue(false)
    this.set('sending')
  }

  async send(blob, ms, context) {
    try {
      const header = encodeURIComponent(JSON.stringify({ ...context, seconds: Math.round(ms / 100) / 10 }))
      const res = await fetch('/note', { method: 'POST', headers: { 'content-type': MIME, 'x-note-context': header }, body: blob })
      if (res.status === 507) throw Object.assign(new Error('the relay inbox is full'), { label: 'full' })
      if (!res.ok) throw new Error(`/note answered ${res.status}: ${(await res.text()).slice(0, 120)}`)
      this.set(`filed ${mmss(ms)}`)
    } catch (err) {
      this.fail(err)
    }
  }

  fail(err) {
    console.error('[note]', err)
    reportWarning(`[note] ${err.name}: ${err.message}`)
    this.set(err.label ?? (err.name === 'NotAllowedError' ? 'no mic' : 'failed'))
  }

  set(state) {
    this.state = state
    this.host.refresh()
  }
}
