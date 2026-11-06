// ---------------------------------------------------------------------------
// Music: an occasional song for the place she is in (DESIGN.md §30, The score).
// Each POOLS key is a folder of public/music/; poolFor() names the one for
// where she stands and the hour. Silence of PAUSE_S comes before the first
// song and after every one, a song is drawn at random from the pool standing
// when the silence ends, and it plays to its end unless the pool changes
// under it, which fades it out over FADE_OUT_S. Indoors (only ever a town's
// or a glade's house) the song goes on, and may start, at INDOOR_GAIN.
//
// THE ROOM OWNER LEADS. Every client puts wire() on its pose; the relay names
// the owner (its oldest client). A client in the owner's pool follows it
// instead of its own silences: the owner's song, from the world second it
// started at (clock.seconds, the same on every client), faded in over
// FADE_IN_S when joined late, and no song of its own while the owner is
// silent. Out of the owner's pool it runs its own, from a fresh silence.
//
// THE SONGS ARE STREAMED, NOT DECODED: a decoded three-minute song is 60 MB of
// PCM. Each is an HTMLMediaElement made the first time it is drawn.
//
// THEY STAY OUT OF THE AUDIOCONTEXT. Fed through createMediaElementSource, a
// playing song held one Quest 2's audio clock and whole process at about half
// speed (_notes/perf-ledger.md, The malaise). So a song's level is its
// el.volume, set each frame: its fade times the room, the Music row
// (MUSIC_VOLUMES) and the Sound row (engine.muted). No three, no DOM beyond
// the elements: the gate hands in a fake engine, a fake element factory, a
// seeded random and its own `report`.
//
// THE ELEMENTS ARE WATCHED. The browser can pause or refuse a song on its own,
// and the page sees that only here: each element's EL_EVENTS go into `events`,
// which the ambient traces drain (snapshot), and a refused play() or a pause
// nobody asked for also goes to `report`.
// ---------------------------------------------------------------------------

/** Each pool's songs, public/-relative under music/<pool>/. check-music.mjs pins these to the folders on disk; the wire carries a song as its index here. poolFor() never names `climbing` yet. */
export const POOLS = {
  'castle-day': ['Stone Reverberating 1.m4a', 'Stone Reverberating 2.m4a', 'Stone Reverberating 3.m4a'],
  'castle-night': ['Pas de Pierre 1-.m4a', 'Pas de Pierre 2+.m4a'],
  caverns: ['Abyss 1.mp3', 'Abyss 2.mp3', 'Abyss 3.mp3', 'Abyss 4.mp3', 'Caverns 5.mp3', 'Caverns 6.mp3'],
  'forest-day': ['Home Beyond the Vale - 1.mp3', 'Home Beyond the Vale - 2.mp3', 'Home Beyond the Vale - 4 - compass.mp3', 'Home Beyond the Vale - 5.mp3', 'Home Beyond the Vale - 6 - every day.mp3', 'Home Beyond the Vale - 8 - only stories.mp3'],
  'forest-night': ['mirror moors 1.mp3', 'mirror moors 2.mp3', 'mirror moors 3.mp3', 'mirror moors 4.mp3', 'mirror moors 5.mp3'],
  'human-town-day': ['02 Clockwork Continent.mp3', 'Salt and Copper - Meridians.mp3', 'The Ship Awaits - 4 - seaspray, victory.mp3'],
  'human-town-night': ['05 Day after Day.mp3', 'The Ship Awaits - 2 - dogs and children, peace.mp3'],
  climbing: ['Windstrong 1-.m4a', 'Windstrong 2+.m4a', 'Windstrong 3+.m4a'],
  'leafkin-glade': ['Caverns 1.mp3', 'Caverns 2.mp3', 'Caverns 3.mp3', 'Caverns 4.mp3', 'OH - Swamp - Soft raindrops.mp3'],
  'snow-day': ['OH - Snow - White Silence 1.mp3', 'OH - Snow - White Silence 2.mp3', 'The Ship Awaits - bonechill, snow and swamp.mp3'],
  'snow-night': ['Nighttime snowstorm ambience (loop).mp3'],
  underwater: ['20261014-th-nocturnal-pulse.mp3'],
}
export const songUrl = (pool, song) => `music/${pool}/${POOLS[pool][song]}`

/** The silence before each song, seconds. */
export const PAUSE_S = [180, 360]
export const LEVEL = 0.25
export const FADE_OUT_S = 10
/** A followed song joined more than LATE_S into it fades in over FADE_IN_S; one joined sooner just starts. */
export const FADE_IN_S = 3
export const LATE_S = 1
/** Indoors: the song's level is multiplied by INDOOR_GAIN, eased over INDOOR_TAU. */
export const INDOOR_GAIN = 0.7
export const INDOOR_TAU = 0.3
/** The settings panel's Music row, in the order a press steps through: a multiplier on LEVEL. */
export const MUSIC_VOLUMES = [{ name: 'On', gain: 1 }, { name: '50%', gain: 0.5 }, { name: 'Off', gain: 0 }]
/** What an element is heard saying, and how many of those wait for the next snapshot. */
const EL_EVENTS = ['play', 'playing', 'pause', 'waiting', 'stalled', 'suspend', 'seeking', 'seeked', 'error', 'ended']
export const EVENTS_MAX = 32
const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null)

/** Metres above the ground or water past which no song plays. */
export const ALOFT_M = 40

/** The pool for where she is, or null for none: under water over everything, then a cave, ALOFT_M up (`aloft`, metres) none, then a castle (its grounds or inside), the glade room, a town's ground, above the snowline, else the forest; day by `day` (dayness >= 0.5). */
export function poolFor({ underwater, cave, aloft, castle, glade, town, aboveSnow, day }) {
  if (underwater) return 'underwater'
  if (cave) return 'caverns'
  if (aloft > ALOFT_M) return null
  const half = day ? 'day' : 'night'
  if (castle) return `castle-${half}`
  if (glade) return 'leafkin-glade'
  if (town) return `human-town-${half}`
  return aboveSnow ? `snow-${half}` : `forest-${half}`
}

/** A peer's wire() as `{ pool, song, startS }`, or null when it is not one this build can play (an older or newer client's pools). */
export function musicFromWire(w) {
  if (!Array.isArray(w) || w.length !== 3 || !(w[0] in POOLS) || !Number.isInteger(w[1]) || w[1] < -1 || w[1] >= POOLS[w[0]].length || !Number.isFinite(w[2])) return null
  return { pool: w[0], song: w[1], startS: w[2] }
}

export class Music {
  /**
   * @param engine         a SoundEngine (or the gate's fake), read for `muted`.
   * @param createElement  url -> an HTMLMediaElement (or the gate's fake); `new Audio(url)`.
   * @param random         () -> [0, 1); Math.random.
   * @param volume         the Music row's multiplier, one of MUSIC_VOLUMES.
   * @param report         message -> void: where a misbehaving element is told of (log-ship.js reportWarning).
   */
  constructor({ engine, createElement = (url) => new Audio(encodeURI(url)), random = Math.random, volume = 1, report }) {
    if (!engine) throw new Error('Music: missing engine')
    if (!report) throw new Error('Music: missing report')
    this.report = report
    this.engine = engine
    this.createElement = createElement
    this.random = random
    this.fader = volume
    // The indoor multiplier, easing to INDOOR_GAIN or 1.
    this.room = 1
    // url -> { el, url, level, slope, pausing }: `level` is its fade, moving `slope` a second; `pausing` that the next pause is ours.
    this.tracks = new Map()
    this.silence = this._rollPause()
    // { track, pool, song, startS } while a song plays; the fading tracks with the seconds each has left.
    this.playing = null
    this.fading = []
    this.pool = null
    this.following = false
    // The followed song's `pool/song@startS` since she came into the owner's pool, so one that has ended here is not started again while the owner still says it plays.
    this.heard = null
    // performance.now() when the last song ended or began its fade, for the traces (snapshot).
    this.stoppedAt = null
    this.events = []
  }

  setVolume(gain) {
    this.fader = gain
  }

  _rollPause() {
    return PAUSE_S[0] + (PAUSE_S[1] - PAUSE_S[0]) * this.random()
  }

  _track(url) {
    let t = this.tracks.get(url)
    if (t === undefined) {
      const el = this.createElement(url)
      el.preload = 'auto'
      t = { el, url, level: 0, slope: 0, pausing: false }
      this.tracks.set(url, t)
      for (const type of EL_EVENTS) el.addEventListener(type, () => this._heard(t, type))
    }
    return t
  }

  /** Element event `type` on `track`; `why` what a refused play() said. */
  _heard(track, type, why = null) {
    const { el, url } = track
    this.events.push({ t: r1(performance.now() / 1000), song: url.slice(url.lastIndexOf('/') + 1), type, at: r1(el.currentTime), ready: el.readyState, net: el.networkState, why })
    if (this.events.length > EVENTS_MAX) this.events.shift()
    if (type !== 'pause') return
    if (!track.pausing && !el.ended) this.report(`[music] the browser paused ${url}`)
    track.pausing = false
  }

  _sound(track) {
    track.el.volume = this.engine.muted ? 0 : track.level * this.room * this.fader
  }

  /** Song `song` of `pool` from `offset` seconds in, which the room calls world second `startS`. */
  _start(pool, song, startS, offset) {
    const track = this._track(songUrl(pool, song))
    this.fading = this.fading.filter((f) => f.track !== track)
    const late = offset > LATE_S
    track.level = late ? 0 : LEVEL
    track.slope = late ? LEVEL / FADE_IN_S : 0
    this._sound(track)
    track.el.currentTime = offset
    this.playing = { track, pool, song, startS }
    const p = track.el.play()
    if (p && typeof p.catch === 'function') p.catch((err) => {
      this._heard(track, 'refused', `${err.name}: ${err.message}`)
      this.report(`[music] ${track.url} would not play: ${err.name}: ${err.message}`)
    })
  }

  _fade() {
    const { track } = this.playing
    track.slope = -track.level / FADE_OUT_S
    this.fading.push({ track, left: FADE_OUT_S })
    this.playing = null
    this.stoppedAt = performance.now()
  }

  /** For the ambient traces: the song and where it is, the silence left, seconds since the last song stopped, how many of the made elements are sounding, and the element events since the last snapshot, which leave `events` here. */
  snapshot() {
    const p = this.playing
    let live = 0
    for (const t of this.tracks.values()) if (!t.el.paused) live++
    return {
      pool: this.pool,
      song: p === null ? null : POOLS[p.pool][p.song],
      at: p === null ? null : r1(p.track.el.currentTime),
      left: p === null ? null : r1(p.track.el.duration - p.track.el.currentTime),
      ready: p === null ? null : p.track.el.readyState,
      following: this.following,
      silenceLeft: p === null && !this.following ? r1(this.silence) : null,
      sinceStop: this.stoppedAt === null ? null : r1((performance.now() - this.stoppedAt) / 1000),
      elements: this.tracks.size,
      live,
      fading: this.fading.length,
      events: this.events.splice(0),
    }
  }

  /** What the pose carries: `[pool, song or -1, startS]`. */
  wire() {
    if (this.pool === null) return null
    return this.playing === null ? [this.pool, -1, 0] : [this.pool, this.playing.song, Math.round(this.playing.startS * 100) / 100]
  }

  /**
   * Once a frame: `dt` seconds, `pool` a POOLS key for where she is or null for none (poolFor),
   * `indoors` whether she is in a house, `seconds` the room's world clock and
   * `lead` the room owner's musicFromWire() (null when she is the owner, or it is
   * unknown).
   */
  update(dt, { pool, indoors, seconds, lead }) {
    if (pool !== null && !(pool in POOLS)) throw new Error(`Music.update: no pool ${pool}`)
    this.pool = pool
    this.room += ((indoors ? INDOOR_GAIN : 1) - this.room) * (1 - Math.exp(-dt / INDOOR_TAU))
    this.fading = this.fading.filter((f) => {
      f.left -= dt
      if (f.left > 0) return true
      f.track.level = 0
      f.track.slope = 0
      f.track.pausing = !f.track.el.paused
      f.track.el.pause()
      return false
    })
    for (const track of this.tracks.values()) {
      track.level = Math.min(LEVEL, Math.max(0, track.level + track.slope * dt))
      this._sound(track)
    }
    if (this.playing !== null) {
      const { el, url } = this.playing.track
      if (el.error) this.report(`[music] ${url} failed to load: ${el.error.code} ${el.error.message}`)
      if (el.error || el.ended) {
        this.playing = null
        this.stoppedAt = performance.now()
        this.silence = this._rollPause()
      } else if (this.playing.pool !== pool) {
        this._fade()
        this.silence = this._rollPause()
      }
    }
    const follow = lead !== null && lead.pool === pool
    if (follow) {
      this.following = true
      if (lead.song < 0) return
      const key = `${lead.pool}/${lead.song}@${lead.startS}`
      if (key === this.heard) return
      this.heard = key
      if (this.playing !== null) this._fade()
      this._start(pool, lead.song, lead.startS, Math.max(0, seconds - lead.startS))
      return
    }
    if (this.following) {
      this.following = false
      this.heard = null
      this.silence = this._rollPause()
    }
    if (this.playing !== null || pool === null) return
    this.silence -= dt
    if (this.silence <= 0) this._start(pool, Math.floor(this.random() * POOLS[pool].length), seconds, 0)
  }
}
