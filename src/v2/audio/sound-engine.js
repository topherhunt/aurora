// ---------------------------------------------------------------------------
// SoundEngine: the Web Audio half of the ambience. It knows nothing about the
// world -- Ambience (ambience.js) decides WHAT plays and hands this WHERE and
// HOW LOUD. Raw Web Audio rather than three's Audio classes, so the loop
// crossfade below can be scheduled sample-accurately rather than from the frame
// loop.
//
// THREE BUSES, `air`, `near` and `water`. Every sound of the world above the
// surface goes through `air`; her own body, the door, the UI and anyone inside
// the walls with her through `near`; the underwater loop is the only thing on
// `water`. Submersion is one gain swap between them, which is what silences a
// croak already in flight the instant her head goes under, with no per-sound
// bookkeeping. Indoors, `air` passes through the house's walls (INDOORS):
// dulled and quietened, `near` untouched, and in stone ringing (HALL).
//
// DIRECTION IS THE PANNER, DISTANCE IS OURS. A positioned sound sits at its
// true world position so the equal-power pan puts it on the right side of her
// head, but the panner's own distance rolloff is switched off (rolloffFactor 0):
// Ambience fades every sound by its own rule, and two rolloffs stacked would
// make a frog three metres off inaudible.
//
// THE ONE-SHOTS ARE BUDGETED. Every voice is a live resampler on the audio
// thread until its clip ends, so a shot quieter than VOICE_FLOOR is not started
// at all (a hare's step at forty metres is a voice for nothing), and no more
// than MAX_VOICES play at once: a shot past the cap displaces the quietest one
// playing if it is louder than that, and is dropped if it is not. The gain
// asked for is the whole loudness, the panner having no rolloff, so it is the
// right thing to rank on. Loops are not counted: they are the bed itself, a
// fixed handful, and a footfall should never cut the wind.
//
// FAR IS A TREATMENT, NOT JUST A LEVEL. A shot given its `distance` in metres
// is dulled, wetted and late by it, the three things besides loudness that say
// how far off a sound is: a low-pass whose cutoff falls with the metres (air
// soaks up the highs first), a send into one shared VALLEY REVERB that grows
// with them (the direct sound shrinks with distance, the reflected field
// hardly does, so a far sound is mostly wash), and a start delayed by the
// speed of sound, so a roar seen at 250 m lands three-quarters of a second
// after the mouth opens. A shot may also ask for `echo`: a send into one
// shared pair of feedback delays, each return duller than the last, which is
// what a roar does off two hillsides. The reverb's impulse is synthesized at
// boot -- decaying low-passed noise -- and both buses hang off `air`, so the
// surface silences them with everything else. The convolver is the one dear
// node here, which is why there is one of it and not one per voice.
// ---------------------------------------------------------------------------

import { mulberry32 } from '../../sim/mathx.js'

// The last node before the speakers: whatever the mix sums to over `db` is held down to it, since past full scale the output is cut flat and crackles. Below it the mix passes as it was.
export const LIMIT = { db: -3, ratio: 20, attack: 0.002, release: 0.15 }
// A DynamicsCompressor raises everything by 0.6 of the dB it would take off a full-scale signal (the Web Audio spec's make-up gain); this takes it back off.
export const LIMIT_TRIM = 10 ** ((0.6 * LIMIT.db * (1 - 1 / LIMIT.ratio)) / 20)

export const VOICE_FLOOR = 0.01
export const MAX_VOICES = 24
// A displaced voice is faded out over this, not cut: a cut is a click.
const CULL_FADE_S = 0.03

// How far ahead of the clock a loop's next cycle is scheduled. Longer than the
// worst frame gap (tick clamps at 100 ms) so a hitch never leaves a gap in the
// brook; short enough that a stop() has little already-queued sound to cut.
const LOOP_LOOKAHEAD_S = 0.4

// The far treatment, by a shot's `distance` in metres. The low-pass cutoff is
// LP_MAX * AIR_M / (AIR_M + d), floored at LP_MIN: 18 kHz beside her, 9 kHz at
// 40 m, 2.5 kHz at 250 m. The reverb send is WET_MAX * d / (d + WET_M) of the
// voice's own gain: a tenth at 3 m, half at 30 m, nine tenths at 250 m.
export const SPEED_OF_SOUND = 343
export const LP_MAX = 18000
export const LP_MIN = 800
export const AIR_M = 40
/** The far treatment's low-pass cutoff in Hz at `metres`. */
export const airCutoff = (metres) => Math.max(LP_MIN, (LP_MAX * AIR_M) / (AIR_M + metres))
// `bright` on a shot: the lows under `hp` Hz cut and a `db` shelf over `shelf` Hz, for a clip recorded muffled heard in the open air.
export const BRIGHT = { hp: 300, shelf: 1500, db: 9 }
export const TILT_HZ = 1200
export const WET_M = 30
export const WET_MAX = 0.8
// The valley reverb's impulse: seconds long, its -60 dB point, the pre-delay
// before the first reflection, and the one-pole cutoff on the noise, so the
// tail is the dull wash of hillsides and not a bathroom. REVERB_LEVEL is its
// return into `air`.
export const REVERB_S = 2.4
export const REVERB_RT60 = 1.8
export const REVERB_PRE_S = 0.03
export const REVERB_LP = 2500
export const REVERB_LEVEL = 0.6
// The echo: two taps, [delay s, feedback], each looped through a low-pass at
// ECHO_LP so every return is duller; ECHO_LEVEL is their return into `air`,
// and they feed the reverb too, so a return is as washed as a far sound.
export const ECHO_TAPS = [[0.47, 0.32], [1.05, 0.25]]
export const ECHO_LP = 1500
export const ECHO_LEVEL = 0.7
// The cave's echo (`cave` on a shot): taps as the echo's but short and bright, a rock room's slap and ring. Returned onto `near`, not `air`, which a cave puts behind the house's walls (setIndoors).
export const CAVE_TAPS = [[0.07, 0.5], [0.13, 0.45], [0.23, 0.4]]
export const CAVE_LP = 3000
export const CAVE_LEVEL = 0.5
// A stone hall's echo (setIndoors `stone`, a castle): `send` of everything on `near` into taps as the cave's, a little longer for the bigger rooms, returned straight to master: back onto `near` it would feed itself.
export const HALL = { taps: [[0.11, 0.45], [0.19, 0.4], [0.31, 0.35]], lp: 2500, send: 0.5, level: 0.25 }
// The world outside heard through a house's walls: `air`'s low-pass cutoff (Hz) and level indoors, eased over `tau` seconds. Crickets and songbirds are nearly all above 2.5 kHz: a cutoff much lower than this silences them outright.
export const INDOORS = { lp: 1100, gain: 0.25, tau: 0.3 }
// `walled` on a shot, while indoors: a further low-pass and level on top of INDOORS, so a voice outside (leafkin chatter) comes dark and low where the walls' own cutoff stays up for the crickets.
export const WALLED = { lp: 450, gain: 0.5 }

// Equal-power fade curve, sampled once; scaled per cycle by the cycle's gain.
const FADE_STEPS = 32
const FADE_IN = new Float32Array(FADE_STEPS)
const FADE_OUT = new Float32Array(FADE_STEPS)
for (let i = 0; i < FADE_STEPS; i++) {
  const t = (i / (FADE_STEPS - 1)) * (Math.PI / 2)
  FADE_IN[i] = Math.sin(t)
  FADE_OUT[i] = Math.cos(t)
}
// cos(pi/2) is 6e-17, not 0: pin the ends so a cycle lands on true silence.
FADE_IN[FADE_STEPS - 1] = 1
FADE_OUT[FADE_STEPS - 1] = 0

function scaled(curve, k) {
  const out = new Float32Array(curve.length)
  for (let i = 0; i < curve.length; i++) out[i] = curve[i] * k
  return out
}

function setParam(param, value, now, tau) {
  if (param && typeof param.setTargetAtTime === 'function') param.setTargetAtTime(value, now, tau)
}

/** The valley's impulse response: REVERB_S of low-passed noise decaying to -60 dB at REVERB_RT60, silent for the pre-delay; a fresh noise per channel so the tail has width. Seeded, so two boots sound the same. */
function valleyImpulse(ctx) {
  const sr = ctx.sampleRate
  const n = Math.ceil(REVERB_S * sr)
  const buffer = ctx.createBuffer(2, n, sr)
  const rand = mulberry32(0x5eed)
  const k = 1 - Math.exp((-2 * Math.PI * REVERB_LP) / sr)
  const pre = Math.floor(REVERB_PRE_S * sr)
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    let lp = 0
    for (let i = pre; i < n; i++) {
      lp += k * (rand() * 2 - 1 - lp)
      data[i] = lp * Math.pow(10, (-3 * (i - pre)) / sr / REVERB_RT60)
    }
  }
  return buffer
}

/** A delay per [seconds, feedback] tap fed from `send`, each looped back through a low-pass at `lp`, so every return is duller than the last, and all returned into `out`. */
function feedbackTaps(ctx, send, taps, lp, out) {
  for (const [seconds, feedback] of taps) {
    const delay = ctx.createDelay(seconds)
    delay.delayTime.value = seconds
    const dull = ctx.createBiquadFilter()
    dull.type = 'lowpass'
    dull.frequency.value = lp
    const back = ctx.createGain()
    back.gain.value = feedback
    send.connect(delay)
    delay.connect(dull)
    dull.connect(back)
    back.connect(delay)
    dull.connect(out)
  }
}

export class SoundEngine {
  /** @param ctx  an AudioContext; built here when not given, suspended until unlock(). */
  constructor({ ctx = null } = {}) {
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!AC) throw new Error('SoundEngine: no AudioContext in this environment')
      ctx = new AC()
    }
    this.ctx = ctx
    this.master = ctx.createGain()
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = LIMIT.db
    limiter.knee.value = 0
    limiter.ratio.value = LIMIT.ratio
    limiter.attack.value = LIMIT.attack
    limiter.release.value = LIMIT.release
    const trim = ctx.createGain()
    trim.gain.value = LIMIT_TRIM
    this.master.connect(limiter)
    limiter.connect(trim)
    trim.connect(ctx.destination)
    // The songs feed `master` (buffer-song.js); music.js also reads this for the Sound row.
    this.muted = false
    this.air = ctx.createGain()
    this.walls = ctx.createBiquadFilter()
    this.walls.type = 'lowpass'
    this.walls.frequency.value = LP_MAX
    this.through = ctx.createGain()
    this.air.connect(this.walls)
    this.walls.connect(this.through)
    this.through.connect(this.master)
    this.near = ctx.createGain()
    this.near.connect(this.master)
    this.water = ctx.createGain()
    this.water.gain.value = 0
    this.water.connect(this.master)
    // The valley reverb and the echo, both on air: `reverb` and `echo` are what a voice sends into.
    this.reverb = ctx.createConvolver()
    this.reverb.buffer = valleyImpulse(ctx)
    const reverbOut = ctx.createGain()
    reverbOut.gain.value = REVERB_LEVEL
    this.reverb.connect(reverbOut)
    reverbOut.connect(this.air)
    this.echo = ctx.createGain()
    const echoOut = ctx.createGain()
    echoOut.gain.value = ECHO_LEVEL
    echoOut.connect(this.air)
    echoOut.connect(this.reverb)
    feedbackTaps(ctx, this.echo, ECHO_TAPS, ECHO_LP, echoOut)
    this.cave = ctx.createGain()
    const caveOut = ctx.createGain()
    caveOut.gain.value = CAVE_LEVEL
    caveOut.connect(this.near)
    feedbackTaps(ctx, this.cave, CAVE_TAPS, CAVE_LP, caveOut)
    this.hall = ctx.createGain()
    this.hall.gain.value = 0
    this.near.connect(this.hall)
    const hallOut = ctx.createGain()
    hallOut.gain.value = HALL.level
    hallOut.connect(this.master)
    feedbackTaps(ctx, this.hall, HALL.taps, HALL.lp, hallOut)
    this.buffers = new Map()
    this.loops = new Set()
    // The one-shots playing, { src, g, nodes, gain }, and the shots lost: under the floor, or to the cap (dropped at it, or displaced by a louder one).
    this.voices = []
    this.inside = false
    this.floored = 0
    this.culled = 0
  }

  get oneShots() {
    return this.voices.length
  }

  /** Browsers start a context suspended until a user gesture; call from one. Idempotent. */
  unlock() {
    if (this.ctx.state !== 'running') this.ctx.resume()
  }

  get running() {
    return this.ctx.state === 'running'
  }

  /** Fetch and decode every clip in `manifest` ({ name: url }). Rejects on the first clip that fails, naming it. */
  async load(manifest) {
    const jobs = Object.entries(manifest).map(async ([name, url]) => {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`SoundEngine: ${name} -- ${url} answered ${res.status}`)
      const bytes = await res.arrayBuffer()
      const buffer = await this.ctx.decodeAudioData(bytes)
      this.buffers.set(name, buffer)
    })
    await Promise.all(jobs)
  }

  has(name) {
    return this.buffers.has(name)
  }

  buffer(name) {
    const b = this.buffers.get(name)
    if (!b) throw new Error(`SoundEngine: no clip named ${name} is loaded`)
    return b
  }

  /** Seconds a clip runs at rate 1. */
  duration(name) {
    return this.buffer(name).duration
  }

  /**
   * Where her ears are and which way they face. World units, called once a
   * frame from the camera's world matrix.
   */
  setListener(px, py, pz, fx, fy, fz, ux, uy, uz) {
    const L = this.ctx.listener
    const now = this.ctx.currentTime
    if (L.positionX) {
      // A short smoothing constant, not a snap: the head moves every frame and a
      // stepped position is a zipper on every panned source.
      setParam(L.positionX, px, now, 0.02)
      setParam(L.positionY, py, now, 0.02)
      setParam(L.positionZ, pz, now, 0.02)
      setParam(L.forwardX, fx, now, 0.02)
      setParam(L.forwardY, fy, now, 0.02)
      setParam(L.forwardZ, fz, now, 0.02)
      setParam(L.upX, ux, now, 0.02)
      setParam(L.upY, uy, now, 0.02)
      setParam(L.upZ, uz, now, 0.02)
    } else {
      L.setPosition(px, py, pz)
      L.setOrientation(fx, fy, fz, ux, uy, uz)
    }
  }

  /** Whole-scene mute/unmute; the quest panel's `sound` row. */
  setMuted(muted) {
    this.muted = muted
    setParam(this.master.gain, muted ? 0 : 1, this.ctx.currentTime, 0.05)
  }

  /**
   * Cross the two buses. `wet` 1 is head under: air silent, the underwater loop
   * up. Fast on the way down so nothing airborne survives the surface; a little
   * slower coming up, so the ear gets a beat of the water leaving.
   */
  setSubmerged(wet) {
    const now = this.ctx.currentTime
    setParam(this.air.gain, wet ? 0 : 1, now, wet ? 0.04 : 0.15)
    setParam(this.near.gain, wet ? 0 : 1, now, wet ? 0.04 : 0.15)
    setParam(this.water.gain, wet ? 1 : 0, now, wet ? 0.08 : 0.1)
  }

  /** Put the house's walls between her and `air`, or take them away. `stone` walls (a castle) also ring with everything on `near` (HALL). */
  setIndoors(inside, { stone = false } = {}) {
    if (stone && !inside) throw new Error('SoundEngine.setIndoors: stone walls need her inside')
    this.inside = inside
    const now = this.ctx.currentTime
    setParam(this.walls.frequency, inside ? INDOORS.lp : LP_MAX, now, INDOORS.tau)
    setParam(this.through.gain, inside ? INDOORS.gain : 1, now, INDOORS.tau)
    setParam(this.hall.gain, stone ? HALL.send : 0, now, INDOORS.tau)
  }

  _panner() {
    const p = this.ctx.createPanner()
    p.panningModel = 'equalpower'
    p.distanceModel = 'inverse'
    p.refDistance = 1
    p.rolloffFactor = 0
    return p
  }

  _place(panner, x, y, z, tau) {
    if (panner.positionX) {
      const now = this.ctx.currentTime
      setParam(panner.positionX, x, now, tau)
      setParam(panner.positionY, y, now, tau)
      setParam(panner.positionZ, z, now, tau)
    } else {
      panner.setPosition(x, y, z)
    }
  }

  /**
   * Fire a clip once. `at` is a world position {x, y, z} for a directional
   * sound, or null for one with no bearing (her own footsteps, the cricket bed).
   * `distance` in metres gives the shot the far treatment (dulled, wetted,
   * late; see the top), `air` times that for the dulling and wetting alone
   * (over 1 a sound small at the source, lost faster; under 1 one kept near-dry), and `echo` is its send, 0-1 of its gain, into the
   * valley echo, `cave` the same into the cave's. `tilt` in dB lifts (or, negative, dulls) everything over TILT_HZ: a
   * speaker's own timbre (audio/voices.js). Returns the source, or null when the shot is not started:
   * under the floor, over the cap, or while the context is still suspended --
   * its clock is frozen then, so every shot started would queue on the same
   * instant and the lot would fire together the moment unlock() lands.
   */
  play(name, { rate = 1, gain = 1, at = null, bus = 'air', distance = 0, air = 1, echo = 0, cave = 0, bright = false, walled = false, tilt = 0 } = {}) {
    if (!(rate > 0)) throw new Error(`SoundEngine.play(${name}): rate must be positive, got ${rate}`)
    if (!(gain >= 0)) throw new Error(`SoundEngine.play(${name}): gain must be non-negative, got ${gain}`)
    if (!(distance >= 0)) throw new Error(`SoundEngine.play(${name}): distance must be non-negative, got ${distance}`)
    if (!(air > 0)) throw new Error(`SoundEngine.play(${name}): air must be positive, got ${air}`)
    if (!(echo >= 0 && echo <= 1)) throw new Error(`SoundEngine.play(${name}): echo must be 0-1, got ${echo}`)
    if (!(cave >= 0 && cave <= 1)) throw new Error(`SoundEngine.play(${name}): cave must be 0-1, got ${cave}`)
    if (!this.running) return null
    if (walled && this.inside) gain *= WALLED.gain
    if (gain < VOICE_FLOOR) {
      this.floored++
      return null
    }
    if (this.voices.length >= MAX_VOICES) {
      let quietest = this.voices[0]
      for (const v of this.voices) if (v.gain < quietest.gain) quietest = v
      if (quietest.gain >= gain) {
        this.culled++
        return null
      }
      this._cull(quietest)
    }
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    src.buffer = this.buffer(name)
    src.playbackRate.value = rate
    const g = ctx.createGain()
    g.gain.value = gain
    const nodes = [src, g]
    let head = src
    if (distance > 0) {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = airCutoff(air * distance)
      src.connect(lp)
      head = lp
      nodes.push(lp)
    }
    if (bright) {
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = BRIGHT.hp
      const shelf = ctx.createBiquadFilter()
      shelf.type = 'highshelf'
      shelf.frequency.value = BRIGHT.shelf
      shelf.gain.value = BRIGHT.db
      head.connect(hp)
      hp.connect(shelf)
      head = shelf
      nodes.push(hp, shelf)
    }
    if (tilt !== 0) {
      const shelf = ctx.createBiquadFilter()
      shelf.type = 'highshelf'
      shelf.frequency.value = TILT_HZ
      shelf.gain.value = tilt
      head.connect(shelf)
      head = shelf
      nodes.push(shelf)
    }
    if (walled && this.inside) {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = WALLED.lp
      head.connect(lp)
      head = lp
      nodes.push(lp)
    }
    head.connect(g)
    let tail = g
    if (at) {
      const p = this._panner()
      if (p.positionX) {
        p.positionX.value = at.x
        p.positionY.value = at.y
        p.positionZ.value = at.z
      } else {
        p.setPosition(at.x, at.y, at.z)
      }
      g.connect(p)
      tail = p
      nodes.push(p)
    }
    tail.connect(this[bus])
    // The sends leave before the panner: a wash and a hillside's return have no one bearing.
    if (distance > 0) {
      const send = ctx.createGain()
      send.gain.value = (WET_MAX * air * distance) / (air * distance + WET_M)
      g.connect(send)
      send.connect(this.reverb)
      nodes.push(send)
    }
    for (const [amount, into] of [[echo, this.echo], [cave, this.cave]]) {
      if (amount === 0) continue
      const send = ctx.createGain()
      send.gain.value = amount
      g.connect(send)
      send.connect(into)
      nodes.push(send)
    }
    const voice = { src, g, nodes, gain }
    this.voices.push(voice)
    src.onended = () => this._release(voice)
    src.start(ctx.currentTime + distance / SPEED_OF_SOUND)
    return src
  }

  /** The voice has ended, on its own or culled: off the graph, and out of the budget if it is still counted. */
  _release(voice) {
    const i = this.voices.indexOf(voice)
    if (i >= 0) this.voices.splice(i, 1)
    for (const n of voice.nodes) n.disconnect()
  }

  /** Displace a playing voice: out of the budget now, a short fade to silence, then the stop; onended takes it off the graph. */
  _cull(voice) {
    this.culled++
    this.voices.splice(this.voices.indexOf(voice), 1)
    const now = this.ctx.currentTime
    setParam(voice.g.gain, 0, now, CULL_FADE_S / 3)
    voice.src.stop(now + CULL_FADE_S)
  }

  /** A self-crossfading loop; see LoopVoice. Idle until start(). `name` may be a list of clips, one drawn at random each cycle. */
  loop(name, opts = {}) {
    const voice = new LoopVoice(this, name, opts)
    this.loops.add(voice)
    return voice
  }

  /** A loop given up: stopped and no longer ticked. */
  unloop(voice) {
    if (!this.loops.delete(voice)) throw new Error('SoundEngine.unloop: not one of this engine\'s loops')
    voice.stop()
  }

  /** Once a frame: lets every running loop queue its next cycle. */
  update() {
    for (const v of this.loops) v._tick()
  }
}

/**
 * A clip played end to end forever, each pass crossfaded into the next; given
 * a list of clips, each pass is one of them drawn at random (a campfire's four
 * takes in no order), so `name` is the list joined with '|' and `names` the list.
 *
 * Every cycle re-rolls three things: the crossfade into the next cycle
 * (LOOP_XFADE_S), its playback rate, and its gain -- and the last two WALK
 * rather than jump: a step of at most LOOP_STEP from the previous cycle, held
 * inside [0.9, 1.1] for rate and inside `gain` for level, so a brook drifts in
 * pitch over a minute rather than lurching every four seconds. The rate walk is
 * why a cycle's length is not the clip's: it is duration / rate.
 *
 * `level` is the caller's fader on top of all that -- distance, enter/exit --
 * and lives on a separate gain node so the per-cycle envelopes never fight it.
 * A tune is not a brook: `rate` narrows the walk's range and `drift` its step
 * (0 holds the rate rolled at construction), and `muffle` puts a low-pass
 * after the level, its cutoff the caller's (setCutoff), for a sound heard
 * through a wall. `next`, if given, is asked before each cycle and may name the
 * clip to play in place of the draw (null for the draw): one take swapped into a bed.
 *
 * `exact` is for a rhythm: the one clip as a single source looping natively, so every pass is the same length to the
 * sample, with no crossfade and its gain as rolled at construction. `true` loops the whole clip; `[from, to]` seconds
 * loops that span of it (whole bars), starting at `from`. Its rate holds unless the caller sets it (setRate).
 */
export const LOOP_XFADE_S = [0.1, 1.0]
export const LOOP_RATE = [0.9, 1.1]
export const LOOP_STEP = 0.05

export class LoopVoice {
  constructor(engine, name, { bus = 'air', directional = false, gain = [0.7, 1.0], rate = LOOP_RATE, drift = LOOP_STEP, muffle = false, next = null, exact = false, rand = Math.random } = {}) {
    this.engine = engine
    this.next = next
    this.names = Array.isArray(name) ? name : [name]
    if (this.names.length === 0) throw new Error('LoopVoice: no clip named')
    if (exact && (this.names.length !== 1 || next !== null)) throw new Error(`LoopVoice(${this.names.join('|')}): an exact loop plays one clip`)
    if (Array.isArray(exact) && !(exact.length === 2 && exact[0] >= 0 && exact[1] > exact[0])) throw new Error(`LoopVoice(${this.names[0]}): an exact span is [from, to] seconds, got ${JSON.stringify(exact)}`)
    this.exact = exact
    this.name = this.names.join('|')
    this.rand = rand
    this.gainRange = gain
    this.rateRange = rate
    this.drift = drift
    const ctx = engine.ctx
    this.level = ctx.createGain()
    this.level.gain.value = 0
    this.filter = null
    if (muffle) {
      this.filter = ctx.createBiquadFilter()
      this.filter.type = 'lowpass'
      this.filter.frequency.value = LP_MAX
    }
    this.panner = directional ? engine._panner() : null
    const out = this.filter ?? this.level
    if (this.filter) this.level.connect(this.filter)
    if (this.panner) {
      out.connect(this.panner)
      this.panner.connect(engine[bus])
    } else {
      out.connect(engine[bus])
    }
    this.rate = rate[0] + rand() * (rate[1] - rate[0])
    this.cycleGain = gain[0] + rand() * (gain[1] - gain[0])
    this.active = false
    // ctx time the next cycle starts, and how long its fade-in is (the previous cycle's fade-out).
    this.nextAt = 0
    this.nextFadeIn = 0
    this.sources = []
  }

  start() {
    if (this.active) return
    this.active = true
    this.nextAt = this.engine.ctx.currentTime + 0.01
    this.nextFadeIn = LOOP_XFADE_S[0]
    if (!this.exact) return
    const buffer = this.engine.buffer(this.names[0])
    if (Array.isArray(this.exact) && this.exact[1] > buffer.duration) throw new Error(`LoopVoice(${this.name}): the exact span ends past the clip's ${buffer.duration} s`)
    this._play(buffer, this.nextAt, this.cycleGain, this.exact)
  }

  /** Fade `level` to zero over `fade` seconds and stop queuing cycles; the sources still queued are cut when the fade lands. */
  stop(fade = 0.5) {
    if (!this.active) return
    this.active = false
    const now = this.engine.ctx.currentTime
    this.level.gain.cancelScheduledValues(now)
    this.level.gain.setTargetAtTime(0, now, fade / 3)
    for (const s of this.sources) s.stop(now + fade)
    this.sources.length = 0
  }

  setLevel(v, tau = 0.15) {
    if (!(v >= 0)) throw new Error(`LoopVoice(${this.name}).setLevel: got ${v}`)
    setParam(this.level.gain, v, this.engine.ctx.currentTime, tau)
  }

  setPosition(x, y, z) {
    if (!this.panner) throw new Error(`LoopVoice(${this.name}) is not directional; it has no position`)
    this.engine._place(this.panner, x, y, z, 0.1)
  }

  /** The low-pass cutoff in Hz, on a muffled loop. */
  setCutoff(hz, tau = 0.15) {
    if (!this.filter) throw new Error(`LoopVoice(${this.name}) is not muffled; it has no cutoff`)
    if (!(hz > 0)) throw new Error(`LoopVoice(${this.name}).setCutoff: got ${hz}`)
    setParam(this.filter.frequency, hz, this.engine.ctx.currentTime, tau)
  }

  /** An exact loop's playback rate (pitch with it), eased in over `tau`. */
  setRate(r, tau = 0.15) {
    if (!this.exact) throw new Error(`LoopVoice(${this.name}) is not exact; its rate walks`)
    if (!(r > 0)) throw new Error(`LoopVoice(${this.name}).setRate: got ${r}`)
    this.rate = r
    for (const s of this.sources) setParam(s.playbackRate, r, this.engine.ctx.currentTime, tau)
  }

  /** Walk a value by at most `step`, held inside [lo, hi]. */
  static walk(v, lo, hi, rand, step = LOOP_STEP) {
    const next = v + (rand() * 2 - 1) * step
    return next < lo ? lo : next > hi ? hi : next
  }

  _tick() {
    if (!this.active || this.exact) return
    const ctx = this.engine.ctx
    // A frame that stalled past the lookahead (a shader compile, entering VR)
    // has left a gap in the loop already; skip to now rather than queue the
    // missed cycles into the past. The browser clamps a past automation time
    // to the present, which would put this cycle's two curves on the same
    // instant and throw.
    if (this.nextAt < ctx.currentTime) {
      this.nextAt = ctx.currentTime + 0.01
      this.nextFadeIn = LOOP_XFADE_S[0]
    }
    while (this.nextAt < ctx.currentTime + LOOP_LOOKAHEAD_S) this._cycle()
  }

  /** `buffer` from `start` at the voice's rate through a gain of its own into `level`, held in `sources` till it ends; `loop` true repeats it natively, `[from, to]` that span of it. */
  _play(buffer, start, gain, loop) {
    const ctx = this.engine.ctx
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = loop !== false
    const from = Array.isArray(loop) ? loop[0] : 0
    if (Array.isArray(loop)) { src.loopStart = from; src.loopEnd = loop[1] }
    src.playbackRate.value = this.rate
    const env = ctx.createGain()
    env.gain.value = gain
    src.connect(env)
    env.connect(this.level)
    src.start(start, from)
    this.sources.push(src)
    src.onended = () => {
      src.disconnect()
      env.disconnect()
      const i = this.sources.indexOf(src)
      if (i >= 0) this.sources.splice(i, 1)
    }
    return { src, env }
  }

  _cycle() {
    const asked = this.next ? this.next() : null
    const buffer = this.engine.buffer(asked ?? (this.names.length === 1 ? this.names[0] : this.names[Math.floor(this.rand() * this.names.length)]))
    const start = this.nextAt
    const dur = buffer.duration / this.rate
    const fadeIn = this.nextFadeIn
    // The crossfade OUT of this cycle, capped so two fades never overlap inside one clip.
    let xfade = LOOP_XFADE_S[0] + this.rand() * (LOOP_XFADE_S[1] - LOOP_XFADE_S[0])
    if (xfade > dur / 2 - fadeIn / 2) xfade = Math.max(0.05, dur / 2 - fadeIn / 2)

    // Two curves and nothing between them: a curve occupies its whole span, and
    // any other event landing on its end point is an overlap the browser throws
    // on. The param holds the fade-in's last value (the cycle gain) until the
    // fade-out begins.
    const { src, env } = this._play(buffer, start, 0, false)
    env.gain.setValueCurveAtTime(scaled(FADE_IN, this.cycleGain), start, fadeIn)
    env.gain.setValueCurveAtTime(scaled(FADE_OUT, this.cycleGain), start + dur - xfade, xfade)
    src.stop(start + dur + 0.01)

    this.nextAt = start + dur - xfade
    this.nextFadeIn = xfade
    this.rate = LoopVoice.walk(this.rate, this.rateRange[0], this.rateRange[1], this.rand, this.drift)
    this.cycleGain = LoopVoice.walk(this.cycleGain, this.gainRange[0], this.gainRange[1], this.rand)
  }
}
