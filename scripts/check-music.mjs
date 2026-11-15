// Node-side gate for the score (src/v2/audio/music.js):
//
//   node scripts/check-music.mjs
//
// POOLS is checked against the folders under public/music/ (every song an
// mp3 that indexes whole), and poolFor against every place and hour. A
// BufferSong (buffer-song.js) plays a built mp3 through a fake AudioContext:
// its slices meet on the clock, two at most are held, and it seeks, pauses,
// ends, fails and runs late as an element would. The PLAYER runs against a fake engine and
// fake elements that record play/pause and their volume, driven
// frame by frame: nothing before the first silence ends, a song from the pool
// standing when it does, a silence in PAUSE_S after a song ends, a pool change
// (a step out of town, into a cave, dusk) fading the song over FADE_OUT_S and
// pausing it when the fade lands, and indoors quietening it without stopping it.
// Then the room owner's lead: a client in its pool plays the owner's song
// from the owner's world second, fading it in when late, starts none of its
// own while the owner is silent, and runs its own silences outside it.
//
// What this can NOT check: that a browser decodes a cut run of frames in step
// with its neighbours (tmp/slice-probe.mjs asks a real Chrome), or how the
// songs sit under the ambience. That needs ears.

import fs from 'node:fs'
import { Music, EVENTS_MAX, POOLS, ALOFT_M, PAUSE_S, LEVEL, MUSIC_VOLUMES, FADE_OUT_S, FADE_IN_S, LATE_S, INDOOR_GAIN, poolFor, musicFromWire } from '../src/v2/audio/music.js'
import { BufferSong, indexMp3, FRAME, SLICE_S, LEAD, TAIL, XFADE_S, START_S } from '../src/v2/audio/buffer-song.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}
const near = (a, b) => Math.abs(a - b) < 1e-3
// A seeded random, so the rolls repeat run to run.
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }

// --- the pools -------------------------------------------------------------------
console.log('pools')
{
  const root = new URL('../public/music/', import.meta.url)
  const dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
  check(dirs.join() === Object.keys(POOLS).sort().join(), 'POOLS names every folder under public/music/ and no other', dirs.join(' '))
  for (const pool of dirs) {
    const onDisk = fs.readdirSync(new URL(`${pool}/`, root)).filter((f) => /\.mp3$/.test(f)).sort()
    check((POOLS[pool] ?? []).slice().sort().join('|') === onDisk.join('|'), `${pool}: POOLS lists exactly its ${onDisk.length} mp3s`)
    // Every byte of each is a frame BufferSong can cut, bar a tag at either end.
    for (const song of onDisk) {
      const bytes = fs.readFileSync(new URL(`${pool}/${song}`, root))
      const { sampleRate, offsets } = indexMp3(bytes)
      const seconds = (offsets.length - 1) * FRAME / sampleRate
      if (offsets[0] > 65536 || bytes.length - offsets.at(-1) > 128 || seconds < 60) check(false, `${pool}/${song} indexes whole`, `first frame at ${offsets[0]}, ${bytes.length - offsets.at(-1)} bytes unread, ${seconds.toFixed(0)} s`)
    }
  }
}

// --- where she is ------------------------------------------------------------------
console.log('poolFor')
{
  const at = (o) => poolFor({ underwater: false, cave: false, aloft: 0, castle: false, glade: false, town: false, aboveSnow: false, day: true, ...o })
  check(at({}) === 'forest-day' && at({ day: false }) === 'forest-night', 'the wild below the snow is the forest, by day and by night')
  check(at({ aboveSnow: true }) === 'snow-day' && at({ aboveSnow: true, day: false }) === 'snow-night', 'above the snowline is the snow, by day and by night')
  check(at({ town: true }) === 'human-town-day' && at({ town: true, day: false }) === 'human-town-night', 'a town is the town, by day and by night')
  check(at({ town: true, aboveSnow: true }) === 'human-town-day', 'a town above the snowline is still the town')
  check(at({ castle: true }) === 'castle-day' && at({ castle: true, day: false }) === 'castle-night', 'a castle is the castle, by day and by night')
  check(at({ castle: true, aboveSnow: true, town: true }) === 'castle-day' && at({ castle: true, cave: true }) === 'caverns' && at({ castle: true, aloft: ALOFT_M + 1 }) === null, 'a castle over the snow and a town, under a cave and the sky')
  check(at({ glade: true }) === 'leafkin-glade' && at({ glade: true, day: false }) === 'leafkin-glade', 'the glade at any hour')
  check(at({ cave: true, day: false }) === 'caverns' && at({ cave: true, glade: true, town: true }) === 'caverns', 'a cave at any hour, over everything')
  check(at({ underwater: true, day: false }) === 'underwater' && at({ underwater: true, cave: true, town: true, glade: true }) === 'underwater', 'under water at any hour, over everything')
  check(at({ aloft: ALOFT_M + 1 }) === null && at({ aloft: ALOFT_M + 1, town: true, day: false }) === null && at({ aloft: ALOFT_M - 1 }) === 'forest-day', `more than ${ALOFT_M} m up there is no pool, below it the ground's`)
  for (const o of [{}, { day: false }, { aboveSnow: true }, { town: true, day: false }, { castle: true }, { castle: true, day: false }, { glade: true }, { cave: true }, { underwater: true }]) if (!(at(o) in POOLS)) check(false, `${at(o)} is a pool`)
}


console.log('wire')
{
  check(musicFromWire(['forest-day', 2, 12.5])?.song === 2 && musicFromWire(['caverns', -1, 0])?.song === -1, 'a well-formed wire reads back')
  check([undefined, null, ['swamp', 0, 0], ['snow-night', 1, 0], ['caverns', 0.5, 0], ['caverns', -2, 0], ['caverns', 0, NaN], ['caverns', 0]].every((w) => musicFromWire(w) === null), 'an unknown pool, a song out of range or a bad start reads as no lead')
}

// --- a buffer song ----------------------------------------------------------------
// A built mp3: `frames` 384-byte frames (128 kbps, 48 kHz), behind an ID3v2 tag and an Info frame, before an ID3v1 tag.
const FRAME_BYTES = 384
function fakeMp3(frames) {
  const id3 = 10 + 300, bytes = new Uint8Array(id3 + (frames + 1) * FRAME_BYTES + 128)
  bytes.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 300 >> 7, 300 & 0x7f])
  for (let i = 0; i <= frames; i++) bytes.set([0xff, 0xfb, 0x94, 0x00], id3 + i * FRAME_BYTES)
  bytes.set([0x49, 0x6e, 0x66, 0x6f], id3 + 4 + 32)
  bytes.set([0x54, 0x41, 0x47], id3 + (frames + 1) * FRAME_BYTES)
  return bytes
}
// A context whose clock the gate turns: decodes resolve when `settle` is called (at once unless `hold`), sources end when the clock passes them.
function fakeCtx() {
  const param = () => ({ value: 1, ramps: [], setValueAtTime(v, t) { this.ramps.push(['set', v, t]) }, linearRampToValueAtTime(v, t) { this.ramps.push(['ramp', v, t]) } })
  const node = () => ({ gain: param(), to: null, connect(n) { this.to = n }, disconnect() { this.to = null } })
  const ctx = {
    currentTime: 0, sampleRate: 48000, sources: [], decodes: [], waiting: [], hold: false, bad: false, short: 0, peak: 0,
    createGain: node,
    createBufferSource() {
      const src = { ...node(), buffer: null, onended: null, when: null, offset: null, stopAt: Infinity, done: false,
        start(when, offset) { this.when = when; this.offset = offset; ctx.sources.push(this) },
        stop(when = ctx.currentTime) { this.stopAt = Math.min(this.stopAt, when) },
        get endsAt() { return Math.min(this.stopAt, this.when + this.buffer.duration - this.offset) } }
      return src
    },
    decodeAudioData(bytes) {
      ctx.decodes.push(bytes.byteLength)
      const length = bytes.byteLength / FRAME_BYTES * FRAME - ctx.short
      return new Promise((res, rej) => { ctx.waiting.push(() => ctx.bad ? rej(new Error('no decoder')) : res({ length, duration: length / 48000 })) })
    },
  }
  return ctx
}
const tick = async () => { for (let i = 0; i < 12; i++) await null }
async function settle(ctx) {
  await tick()
  while (!ctx.hold && ctx.waiting.length > 0) { ctx.waiting.shift()(); await tick() }
}
/** Turns the clock `seconds` on in 50 ms steps, ending the sources it passes. */
async function turn(ctx, seconds) {
  for (const end = ctx.currentTime + seconds; ctx.currentTime < end - 1e-9;) {
    ctx.currentTime += 0.05
    for (const src of ctx.sources) if (!src.done && src.endsAt <= ctx.currentTime) { src.done = true; if (src.onended) src.onended() }
    await settle(ctx)
    ctx.peak = Math.max(ctx.peak, ctx.sources.filter((s) => !s.done).length + ctx.waiting.length)
  }
}
function makeSong(frames, { fail = false } = {}) {
  const ctx = fakeCtx(), master = {}, said = [], reported = [], fetched = []
  const mp3 = fakeMp3(frames)
  const fetch = async (url) => { fetched.push(url); if (fail) throw new Error('answered 404'); return mp3.buffer.slice(0) }
  const song = new BufferSong({ engine: { ctx, master }, url: 'music/x/y.mp3', report: (m) => reported.push(m), fetch })
  for (const type of ['play', 'playing', 'waiting', 'pause', 'ended', 'error']) song.addEventListener(type, () => said.push(type))
  return { ctx, master, song, said, reported, fetched, mp3 }
}

console.log('buffer song')
{
  const N = Math.round(SLICE_S * 48000 / FRAME), SEC = FRAME / 48000
  const index = indexMp3(fakeMp3(1234))
  check(index.sampleRate === 48000 && index.offsets.length === 1235 && index.offsets[0] === 310 + FRAME_BYTES && index.offsets.at(-1) === 310 + 1235 * FRAME_BYTES, 'the index holds every frame between the ID3v2 tag with its Info frame and the ID3v1 tag')
  let threw = false
  try { indexMp3(new Uint8Array(4000)) } catch { threw = true }
  check(threw, 'bytes with no mp3 frame throw')

  // 3.2 slices of song.
  const FRAMES = Math.round(3.2 * N), LENGTH = FRAMES * SEC
  const a = makeSong(FRAMES)
  check(a.song.paused && a.song.out.to === a.master && Number.isNaN(a.song.duration), 'a made song is paused, wired to the master, and has fetched nothing')
  a.song.volume = 0.125
  check(a.song.out.gain.value === 0.125 && a.song.volume === 0.125, 'its volume is its gain into the master')
  a.song.play()
  await settle(a.ctx)
  check(a.fetched.length === 1 && near(a.song.duration, LENGTH) && !a.song.paused, 'play fetches the file once and knows its length', `${a.song.duration.toFixed(2)} s`)
  check(a.ctx.decodes.join() === [(N + TAIL) * FRAME_BYTES, (N + LEAD + TAIL) * FRAME_BYTES].join(), 'it decodes its first two slices, the second with LEAD frames before it, each with TAIL after')
  const [s0, s1] = a.ctx.sources
  check(a.ctx.sources.length === 2 && near(s0.when, START_S) && s0.offset === 0 && near(s1.when, START_S + SLICE_S) && near(s1.offset, LEAD * SEC), 'the second slice starts where the first one\'s frames end, LEAD frames into its buffer')
  check(near(s0.stopAt, s1.when + XFADE_S) && s0.to.gain.ramps.at(-1).join() === ['ramp', 0, s0.stopAt].join() && s1.to.gain.ramps.slice(0, 2).join() === ['set', 0, s1.when, 'ramp', 1, s1.when + XFADE_S].join(), 'and they cross over XFADE_S: one ramps out as the other ramps in')
  check(a.said.join() === 'play,playing', 'it says play, then playing when its first slice is on the clock', a.said.join())
  await turn(a.ctx, 5)
  check(near(a.song.currentTime, 5 - START_S), 'its currentTime follows the context clock', a.song.currentTime.toFixed(3))
  await turn(a.ctx, LENGTH - 5.5)
  check(a.ctx.sources.length === 4 && a.ctx.sources.every((s, k) => near(s.when, START_S + k * SLICE_S)) && a.ctx.sources[3].stopAt === Infinity, 'every later slice lands on the same clock, and the last plays out its buffer')
  check(a.ctx.peak === 2, 'never more than two slices are decoded or sounding at once', `${a.ctx.peak}`)
  check(!a.song.ended && !a.song.paused, 'it has not ended half a second from its end')
  await turn(a.ctx, 1)
  check(a.song.ended && a.song.paused && a.said.slice(-2).join() === 'pause,ended' && a.song.bytes === null && near(a.song.currentTime, LENGTH), 'at its end it is ended and paused, says so, and lets its bytes go')

  // A seek, then a pause.
  const b = makeSong(FRAMES)
  b.song.currentTime = SLICE_S + 3
  b.song.play()
  await settle(b.ctx)
  check(b.ctx.sources.length === 2 && near(b.ctx.sources[0].when, START_S) && near(b.ctx.sources[0].offset, 3 + LEAD * SEC) && near(b.ctx.sources[1].when, START_S + SLICE_S - 3) && near(b.song.currentTime, SLICE_S + 3), 'started from a seek, it plays from that second of the slice holding it')
  await turn(b.ctx, 2)
  b.ctx.hold = true
  await turn(b.ctx, SLICE_S - 4.5)
  b.song.pause()
  check(b.song.paused && near(b.song.currentTime, SLICE_S + 3 + SLICE_S - 2.5 - START_S) && b.ctx.sources.every((s) => s.stopAt <= b.ctx.currentTime) && b.song.bytes === null && b.said.at(-1) === 'pause', 'a pause stops every source where the song stood and lets its bytes go')
  b.ctx.hold = false
  const before = b.ctx.sources.length
  await turn(b.ctx, 1)
  check(b.ctx.sources.length === before, 'a slice whose decode lands after the pause is not played')
  b.song.currentTime = 1
  b.song.play()
  await settle(b.ctx)
  check(b.fetched.length === 2 && b.ctx.sources.length === before + 2 && near(b.ctx.sources[before].offset, 1), 'played again, it fetches again and starts from the new seek')
  b.song.currentTime = SLICE_S * 2 + 1
  await settle(b.ctx)
  check(!b.song.paused && b.fetched.length === 2 && near(b.ctx.sources.at(-2).offset, 1 + LEAD * SEC) && b.ctx.sources.slice(before, before + 2).every((s) => s.stopAt <= b.ctx.currentTime), 'a seek while it plays restarts it there without a fetch')

  const c = makeSong(FRAMES)
  c.song.currentTime = LENGTH + 5
  c.song.play()
  await settle(c.ctx)
  check(c.song.ended && c.ctx.sources.length === 0, 'a seek past its end ends it at once')

  // What goes wrong.
  const d = makeSong(FRAMES, { fail: true })
  d.song.play()
  await settle(d.ctx)
  check(d.song.error !== null && d.song.error.message.includes('404') && d.said.at(-1) === 'error' && d.song.paused, 'a fetch that fails leaves it paused with an error', JSON.stringify(d.song.error))
  d.song.play()
  check(d.song.error === null && !d.song.paused, 'and playing it again tries afresh')
  await settle(d.ctx)
  const e = makeSong(FRAMES)
  e.ctx.bad = true
  e.song.play()
  await settle(e.ctx)
  check(e.song.error !== null && e.song.error.message === 'no decoder' && e.ctx.sources.length === 0, 'a decode that fails leaves an error')
  const f = makeSong(FRAMES)
  f.ctx.short = FRAME
  f.song.play()
  await settle(f.ctx)
  check(f.reported.length === 1 && f.reported[0].includes('slice 0') && f.ctx.sources.length === 2, 'a slice a frame short of its length is reported once and still played', f.reported.join(' | '))
  const g = makeSong(FRAMES)
  g.song.play()
  await settle(g.ctx)
  g.ctx.hold = true
  await turn(g.ctx, SLICE_S * 2 + 4)
  g.ctx.hold = false
  await settle(g.ctx)
  const lateSrc = g.ctx.sources[2]
  check(g.said.includes('waiting') && near(lateSrc.when, g.ctx.currentTime) && near(lateSrc.offset - LEAD * SEC, g.ctx.currentTime - START_S - 2 * SLICE_S), 'a slice decoded late starts part-way in, where the clock has got to, and says waiting', `${lateSrc.offset.toFixed(2)} s in`)

  // The player with buffer songs for elements, through one whole song.
  const ctx = fakeCtx(), engine = { muted: false, ctx, master: {} }
  const songs = []
  const music = new Music({ engine, random: mulberry(4), report: (m) => check(false, `no report: ${m}`), createElement: (url) => {
    const song = new BufferSong({ engine, url, report: () => {}, fetch: async () => fakeMp3(FRAMES).buffer })
    songs.push(song)
    return song
  } })
  let world = 100, heard = false, silentAfter = false
  for (let s = 0; s < PAUSE_S[1] + LENGTH + 5; s += 0.05) {
    world += 0.05
    music.update(0.05, { pool: 'caverns', indoors: false, seconds: world, lead: null })
    await turn(ctx, 0.05)
    if (music.playing !== null) heard = true
    else if (heard) { silentAfter = true; break }
  }
  check(heard && silentAfter && songs.length === 1 && songs[0].ended && ctx.sources.length === 4 && songs[0].volume === LEVEL, 'the player starts a buffer song after its silence and hears it end')
}

// --- a fake engine and fake elements ----------------------------------------------
// Music itself leaves the AudioContext to its songs: any touch of this one throws, and with it the whole gate.
function fakeEngine() {
  return { muted: false, ctx: new Proxy({}, { get(_, k) { throw new Error(`a song touched the AudioContext: ${String(k)}`) } }), master: new Proxy({}, { get(_, k) { throw new Error(`a song touched the master bus: ${String(k)}`) } }) }
}
function fakeElements() {
  const els = []
  const createElement = (url) => {
    const el = {
      src: url, preload: '', currentTime: 0, volume: 1, paused: true, ended: false, error: null, plays: 0, readyState: 4, networkState: 1, listeners: new Map(), refuse: null,
      play() {
        if (this.refuse !== null) return Promise.reject(this.refuse)
        this.paused = false; this.ended = false; this.plays++
        return Promise.resolve()
      },
      pause() { if (this.paused) return; this.paused = true; this.fire('pause') },
      addEventListener(type, fn) { this.listeners.set(type, fn) },
      fire(type) { this.listeners.get(type)() },
    }
    els.push(el)
    return el
  }
  return { els, createElement }
}
const STEP = 0.1
const make = (seed = 1) => {
  const engine = fakeEngine(), f = fakeElements()
  const reported = []
  const music = new Music({ engine, createElement: f.createElement, random: mulberry(seed), report: (m) => reported.push(m) })
  // `world` stands in for clock.seconds, a room's hour from long before she came.
  const m = { engine, music, reported, ...f, world: 5000 }
  m.step = (pool, indoors = false, lead = null) => { m.world += STEP; music.update(STEP, { pool, indoors, seconds: m.world, lead }) }
  /** Steps in `pool` until a song plays or `limit` seconds pass: the seconds it took, or null. */
  m.until = (pool, limit, indoors = false, lead = null) => {
    for (let s = STEP; s <= limit + 1e-9; s += STEP) { m.step(pool, indoors, lead); if (music.playing !== null) return s }
    return null
  }
  return m
}

console.log('player')
{
  // The first silence, over many seeds.
  let lo = Infinity, hi = -Infinity, fromPool = true
  for (let seed = 1; seed <= 40; seed++) {
    const m = make(seed)
    const t = m.until('forest-night', PAUSE_S[1] + 1)
    if (t === null) { lo = -1; break }
    lo = Math.min(lo, t); hi = Math.max(hi, t)
    if (m.music.playing.pool !== 'forest-night' || m.els[0].src !== `music/forest-night/${POOLS['forest-night'][m.music.playing.song]}`) fromPool = false
  }
  check(lo >= PAUSE_S[0] && hi <= PAUSE_S[1] + STEP, `the first song comes after ${PAUSE_S[0] / 60}-${PAUSE_S[1] / 60} minutes of silence`, `${lo.toFixed(1)}..${hi.toFixed(1)} s`)
  check(hi - lo > 60, 'the first silence varies seed to seed')
  check(fromPool, 'the song is drawn from the pool standing when the silence ends')

  const m = make(7)
  m.until('forest-day', PAUSE_S[1] + 1)
  const el = m.els[0]
  check(el.plays === 1 && !el.paused && el.currentTime === 0, 'the song plays from its start')
  check(el.volume === LEVEL && LEVEL === 0.25, 'at quarter volume')
  const w = m.music.wire()
  check(w[0] === 'forest-day' && w[1] === m.music.playing.song && Math.abs(w[2] - m.world) < 1e-6, 'its wire names the pool, the song and the world second it started')
  const half = MUSIC_VOLUMES.find((v) => v.name === '50%').gain
  m.music.setVolume(half)
  m.step('forest-day')
  check(el.volume === 0.125, 'the Music row at 50% plays a song at 0.125')
  m.music.setVolume(MUSIC_VOLUMES.find((v) => v.name === 'Off').gain)
  m.step('forest-day')
  check(el.volume === 0 && !el.paused, 'Off silences the song without stopping it')
  m.music.setVolume(1)
  m.engine.muted = true
  m.step('forest-day')
  check(el.volume === 0 && !el.paused, 'the Sound row mutes the song without stopping it')
  m.engine.muted = false
  m.step('forest-day')
  check(el.volume === LEVEL, 'and unmuted it comes back at its level')
  const late = make(2)
  late.music.setVolume(half)
  late.until('caverns', PAUSE_S[1] + 1)
  check(late.els[0].volume === 0.125, 'a song started after the row is set starts at its volume')

  // Indoors: quieter, still playing; out again: back to level.
  for (let i = 0; i < 20; i++) m.step('forest-day', true)
  check(!el.paused && m.music.playing !== null, 'going indoors does not stop the song')
  check(near(el.volume, LEVEL * INDOOR_GAIN) && INDOOR_GAIN === 0.7, 'indoors is 30% quieter', el.volume.toFixed(4))
  for (let i = 0; i < 20; i++) m.step('forest-day', false)
  check(near(el.volume, LEVEL), 'back out, the song returns to its level', el.volume.toFixed(4))

  // The song ends: a fresh silence, then another.
  el.ended = true
  m.step('forest-day')
  check(m.music.playing === null && m.music.wire()[1] === -1, 'an ended song leaves the player silent, and its wire says so')
  const gap = m.until('forest-day', PAUSE_S[1] + 1)
  check(gap !== null && gap >= PAUSE_S[0] - STEP && gap <= PAUSE_S[1] + STEP, 'the next song waits out a silence in PAUSE_S', `${gap} s`)

  // A pool change mid-song: a fade over FADE_OUT_S, the element paused when it lands.
  const playing = m.music.playing.track
  m.step('forest-night')
  check(m.music.playing === null && FADE_OUT_S === 10, 'a change of pool stops the song being the playing one')
  for (let i = 0; i < FADE_OUT_S / 2 / STEP; i++) m.step('forest-night')
  check(near(playing.el.volume, LEVEL / 2), 'and fades it to half at 5 s of the 10', playing.el.volume.toFixed(4))
  for (let s = 0; s < FADE_OUT_S / 2 - 1; s += STEP) m.step('forest-night')
  check(!playing.el.paused, 'the song sounds on through its fade')
  for (let s = 0; s < 1.5; s += STEP) m.step('forest-night')
  check(playing.el.paused && playing.el.volume === 0, 'and is paused, silent, when the fade lands')
  const after = m.until('forest-night', PAUSE_S[1] + 1)
  check(after !== null && after >= PAUSE_S[0] - FADE_OUT_S - 2 && m.music.playing.pool === 'forest-night', 'a silence follows the fade, then a song from the new pool')

  // Indoors is a level, not a pool: a town's song plays on through the door, and may start there.
  const h = make(3)
  h.until('human-town-day', PAUSE_S[1] + 1, true)
  check(h.music.playing !== null && h.music.playing.pool === 'human-town-day' && near(h.els[0].volume, LEVEL * INDOOR_GAIN), 'a song may start indoors, quieter')
  for (let i = 0; i < 50; i++) h.step('human-town-day', false)
  check(h.music.playing !== null, 'walking out of the house keeps the town\'s song')
  h.step('forest-day')
  check(h.music.playing === null && h.music.fading.length === 1, 'walking out of town fades it')

  // A failed load is said, and the player goes on to the next silence.
  const e = make(5)
  e.until('caverns', PAUSE_S[1] + 1)
  e.music.playing.track.el.error = { code: 4, message: 'no decoder' }
  e.step('caverns')
  check(e.reported.length === 1 && e.reported[0].includes('no decoder') && e.music.playing === null, 'a song that fails to load is reported and skipped', e.reported.join(' | '))

  {
  // What the browser does to an element on its own is heard.
  const w = make(6)
  w.until('caverns', PAUSE_S[1] + 1)
  const { el } = w.music.playing.track
  el.currentTime = 12.34
  el.fire('playing')
  el.fire('stalled')
  const said = w.music.snapshot().events
  check(said.map((x) => x.type).join() === 'playing,stalled' && said[1].at === 12.3 && said[1].ready === 4 && said[1].net === 1 && said[1].song === el.src.slice(el.src.lastIndexOf('/') + 1), 'an element event is logged with the song, where it stood and its load states', JSON.stringify(said))
  check(w.music.snapshot().events.length === 0, 'each event reaches one snapshot only')
  for (let i = 0; i < EVENTS_MAX + 5; i++) el.fire('waiting')
  check(w.music.snapshot().events.length === EVENTS_MAX, `the events wait for a snapshot capped at ${EVENTS_MAX}`)
  check(w.reported.length === 0, 'a song merely buffering is no warning', w.reported.join(' | '))
  el.pause()
  check(w.reported.length === 1 && w.reported[0].includes('the browser paused') && w.music.snapshot().events.at(-1).type === 'pause', 'a pause the music did not ask for is reported', w.reported.join(' | '))
  el.paused = false
  el.ended = true
  el.fire('pause')
  check(w.reported.length === 1, 'the pause a song ends on is no warning', w.reported.join(' | '))

  const q = make(7)
  q.until('forest-day', PAUSE_S[1] + 1)
  for (let i = 0; i < (FADE_OUT_S + 1) / STEP; i++) q.step('caverns')
  check(q.els.some((x) => x.paused) && q.reported.length === 0, 'the pause that ends a fade-out is no warning', q.reported.join(' | '))

  const r = make(8)
  const made = r.music.createElement
  r.music.createElement = (url) => Object.assign(made(url), { refuse: new DOMException('play() can only be initiated by a user gesture', 'NotAllowedError') })
  r.until('caverns', PAUSE_S[1] + 1)
  await Promise.resolve(); await Promise.resolve()
  check(r.reported.length === 1 && r.reported[0].includes('NotAllowedError') && r.reported[0].includes('user gesture'), 'a refused play() is reported with the reason it gave', r.reported.join(' | '))
  check(r.music.snapshot().events.some((x) => x.type === 'refused' && x.why.startsWith('NotAllowedError')), 'and the refusal reaches the trace')

  const n = make(9)
  for (let i = 0; i < (PAUSE_S[1] + 5) / STEP; i++) n.music.update(STEP, { pool: null, indoors: false, seconds: i * STEP, lead: { pool: 'caverns', song: 1, startS: 0 } })
  check(n.els.length === 0, 'standing in no pool, as ?nosongs does, makes no element at all, even with an owner playing')
  }

  let threw = false
  try { e.music.update(STEP, { pool: 'swamp', indoors: false, seconds: 0, lead: null }) } catch { threw = true }
  check(threw, 'an unknown pool throws')
}

console.log('following the owner')
{
  // In the owner's pool while it is silent: none of her own.
  const b = make(11)
  const quiet = { pool: 'human-town-day', song: -1, startS: 0 }
  check(b.until('human-town-day', PAUSE_S[1] * 2, false, quiet) === null, 'in the owner\'s pool, no song of her own while the owner is silent')

  // The owner starts a song beside her: she starts it too, at once, from its top.
  const now = { pool: 'human-town-day', song: 1, startS: b.world + 0.15 }
  b.step('human-town-day', false, now)
  check(b.music.playing?.song === 1 && b.music.playing.startS === now.startS && b.els.at(-1).currentTime <= LATE_S, 'the owner\'s song starts for her on the owner\'s second')
  check(b.els.at(-1).volume === LEVEL, 'joined on time, it starts at full level rather than fading in')
  for (let i = 0; i < 30; i++) b.step('human-town-day', false, now)
  check(b.els.at(-1).plays === 1, 'and is not restarted while the owner goes on playing it')

  // It ends here a beat before the owner says so: not played again.
  b.els.at(-1).ended = true
  for (let i = 0; i < 5; i++) b.step('human-town-day', false, now)
  check(b.music.playing === null && b.els.at(-1).plays === 1, 'a followed song that has ended is not started again on a late wire')

  // Walking into the owner's pool mid-song: the song at the owner's second, faded in.
  const c = make(12)
  for (let i = 0; i < 50; i++) c.step('forest-day')
  const mid = { pool: 'human-town-day', song: 0, startS: c.world - 60 }
  c.step('forest-day', false, mid)
  check(c.music.playing === null, 'outside the owner\'s pool, its song is not heard')
  c.step('human-town-day', false, mid)
  const joined = c.els.at(-1)
  check(c.music.playing?.song === 0 && Math.abs(joined.currentTime - (c.world - mid.startS)) < 1e-6 && joined.currentTime > 60, 'walking in mid-song, she hears it at the owner\'s second', `${joined.currentTime.toFixed(2)} s in`)
  const silentAtFirst = joined.volume === 0
  for (let i = 0; i < FADE_IN_S / 2 / STEP; i++) c.step('human-town-day', false, mid)
  const halfway = joined.volume
  for (let i = 0; i < FADE_IN_S / STEP; i++) c.step('human-town-day', false, mid)
  check(silentAtFirst && near(halfway, LEVEL / 2) && joined.volume === LEVEL, `and it fades in over ${FADE_IN_S} s`, halfway.toFixed(4))

  // Out and back in while it plays: faded out, then faded in again where the owner is.
  c.step('forest-day', false, mid)
  check(c.music.playing === null && c.music.fading.length === 1, 'stepping out of the owner\'s pool fades its song')
  for (let i = 0; i < 20; i++) c.step('forest-day', false, mid)
  c.step('human-town-day', false, mid)
  check(c.music.playing?.song === 0 && c.music.fading.length === 0 && Math.abs(joined.currentTime - (c.world - mid.startS)) < 1e-6 && joined.plays === 2, 'and stepping back in picks it up again at the owner\'s second')

  // Her own song when the owner's starts in her pool: hers fades, the owner's plays.
  const d = make(13)
  d.until('caverns', PAUSE_S[1] + 1)
  const own = d.music.playing.track
  const theirs = { pool: 'caverns', song: (d.music.playing.song + 1) % POOLS.caverns.length, startS: d.world }
  d.step('caverns', false, theirs)
  check(d.music.playing.song === theirs.song && d.music.fading.some((f) => f.track === own), 'the owner\'s song takes over from her own, hers fading')

  // Out of the owner's pool: her own silences, from a fresh one.
  const e = make(14)
  for (let i = 0; i < 100; i++) e.step('snow-day', false, { pool: 'snow-day', song: -1, startS: 0 })
  const t = e.until('snow-night', PAUSE_S[1] + 1, false, { pool: 'snow-day', song: -1, startS: 0 })
  check(t !== null && t >= PAUSE_S[0], 'out of the owner\'s pool she runs her own, after a fresh silence', `${t?.toFixed(1)} s`)
}

console.log('no pool')
{
  // Aloft: the song fades as for any pool change, and none starts however long she stays up.
  const m = make(9)
  m.until('forest-day', PAUSE_S[1] + 1)
  const own = m.music.playing.track
  m.step(null)
  check(m.music.playing === null && m.music.fading.some((f) => f.track === own) && m.music.wire() === null, 'with no pool the song fades out and the wire carries none')
  check(m.until(null, PAUSE_S[1] * 2) === null, 'with no pool no song starts, however long she stays')
  const t = m.until('forest-day', PAUSE_S[1] + 1)
  check(t !== null && t >= PAUSE_S[0], 'back on the ground a song comes after a fresh silence', `${t?.toFixed(1)} s`)
}

console.log(failures === 0 ? '\nall music checks pass' : `\n${failures} music check(s) FAILED`)
process.exit(failures === 0 ? 0 : 1)
