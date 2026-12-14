// Eating what she holds, and what the mushrooms do to her after: design/33-vitals.md §Eating.

import { GLOWS } from './caves/regions.js'

export const EAT = {
  // Held within `mouth` m (times her size) of her mouth for `holdS` s, and it is eaten.
  holdS: 2,
  mouth: 0.16,
  heal: 10,
  harm: 10,
  // Her size, as a multiple of her full height, the same in every room: eased to each new target over `easeS` s, in ratio.
  size: { min: 1 / 8, max: 4, easeS: 6 },
  // Each effect fades in over `inS`, holds to `s`, then fades out over `outS`.
  agaric: { s: 15, inS: 3, outS: 3, m: 500, rgba: [0.25, 1, 0.3, 0.32] },
  porcini: { s: 60, inS: 3, outS: 3, guard: 0.5, rgba: [0.4, 0.22, 0.06, 0.22], most: 0.75 },
  chanterelle: { s: 300, inS: 3, outS: 3, m: 10, rgba: [0, 0, 0, 0.45] },
  // The ghost cap (skeletons.js grows it by the bone-folk): pale and floaty, falls free and her lob under `lift` of gravity.
  ghost: { s: 15, inS: 2, outS: 3, lift: 0.25, rgba: [0.78, 0.9, 1, 0.24] },
  // A cave cap (cave-caps.js), design/33-vitals.md §Cave caps: one effect from the pool its glow names (POOL_OF_GLOW), a second from all three `second` of the time, and its harm, which a helpful one spares her `spare` of the time.
  // A fading effect comes on over `inS` and is gone over `fadeS`; `mend` and `poison` give or take `hp` a second for `s`, poison never past her last HP; `slow` is her pace at its worst; `dreaper` her size while she is one.
  cavecap: {
    harmful: ['poison', 'douse', 'ambush', 'slow', 'blind'],
    helpful: ['mend', 'clear', 'sparks', 'exit', 'gem'],
    strange: ['ripple', 'shrink', 'grow', 'burst', 'mouth', 'dreaper'],
    second: 0.5, spare: 0.5, inS: 3, fadeS: 120,
    mend: { s: 60, hp: 2 },
    poison: { s: 30, hp: 4, rgba: [0.45, 0.55, 0.08, 0.2] },
    ripple: { s: 120, inS: 3, outS: 3 },
    slow: 0.4,
    dreaper: 1.15,
    rgba: [0, 0, 0, 1],
  },
  pulseHz: 0.6,
}

// Every meal a pet eats past the one that tamed it grows it by `grow` (and heals an animal with hp SINGE.hp); whoever fed it last is the one it follows.
export const MEAL = { grow: 0.05 }

// The pool a cave cap's first effect comes from, by its glow in GLOWS' order (blue, green, violet); an unlit one's is harmful.
const POOL_OF_GLOW = ['helpful', 'helpful', 'strange']
// Second effects that would undo or repeat the first.
const CLASHES = [['shrink', 'grow'], ['mend', 'dreaper']]
const clashes = (a, b) => a === b || CLASHES.some(([x, y]) => (a === x && b === y) || (a === y && b === x))

/** The pool ('harmful', 'helpful' or 'strange') a cave cap glowing `glow` (a GLOWS colour, matched by value since a relayed record carries a copy, or null) draws its first effect from. */
export function capPool(glow) {
  if (glow === null) return 'harmful'
  const i = GLOWS.findIndex((g) => g.every((c, n) => c === glow[n]))
  if (i < 0) throw new Error(`capPool: ${JSON.stringify(glow)} is no cave glow`)
  return POOL_OF_GLOW[i]
}

/** A cave cap's effects and harm drawn by `rand`: its first effect from the pool its glow names, a second from all three EAT.cavecap.second of the time. */
function capDraw(rec, rand) {
  const C = EAT.cavecap, pool = capPool(rec.glow)
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const effects = [pick(C[pool])]
  if (rand() < C.second) effects.push(pick([...C.harmful, ...C.helpful, ...C.strange].filter((e) => !clashes(effects[0], e))))
  return { effects, harm: pool === 'helpful' && rand() < C.spare ? 0 : EAT.harm }
}

// What shows on a townsperson for each of her effects (mealOf), the most alarming of a meal's winning: the cave caps' effects, the mushrooms by name, and the plain foods.
export const MEAL_REACTS = ['scare', 'poison', 'wonder', 'thanks']
const MEAL_SHOWS = {
  blind: 'scare', ambush: 'scare', douse: 'scare', slow: 'scare', burst: 'scare', mouth: 'scare', dreaper: 'scare',
  poison: 'poison', mend: 'thanks', clear: 'wonder', sparks: 'wonder', exit: 'wonder', gem: 'wonder', ripple: 'wonder',
  'fly agaric': 'wonder', ghostcap: 'wonder', carrot: 'thanks', fish: 'thanks', candy: 'thanks',
}
const MEAL_SIZES = { shrink: 0.5, grow: 2, 'ink cap': 0.5, parasol: 2 }

/** What eating `rec` from her hand does to a townsperson, drawn by `rand` as Effects.eat draws hers: `{ size, react, hurt }`, `size` a factor on its height (1 for none), `react` one of MEAL_REACTS or null, `hurt` whether it harmed them. */
export function mealOf(rec, rand = Math.random) {
  if (!edible(rec)) throw new Error(`mealOf: ${rec && rec.kind} is not food`)
  const cap = rec.kind === 'cavecap' ? capDraw(rec, rand) : null
  const effects = cap !== null ? cap.effects : [rec.kind === 'mushroom' ? rec.name : rec.kind]
  let size = 1, react = null
  for (const e of effects) {
    if (e in MEAL_SIZES) size *= MEAL_SIZES[e]
    const r = MEAL_SHOWS[e]
    if (r !== undefined && (react === null || MEAL_REACTS.indexOf(r) < MEAL_REACTS.indexOf(react))) react = r
  }
  return { size, react, hurt: cap !== null ? cap.harm > 0 : rec.kind === 'mushroom' }
}

/** Whether her `size` is `k` of her full size or less; the ease lands a hair off its target. */
export const atMost = (size, k) => size <= k * (1 + 1e-6)

export const MUSHROOMS = ['ink cap', 'parasol', 'fly agaric', 'porcini', 'chanterelle']

/** Whether a held record (hands.js) is a thing she can eat. */
export function edible(rec) {
  if (rec === null) return false
  if (rec.kind === 'mushroom' && !MUSHROOMS.includes(rec.name)) throw new Error(`edible: no mushroom named ${rec.name}`)
  return rec.kind === 'carrot' || rec.kind === 'fish' || rec.kind === 'candy' || rec.kind === 'mushroom' || rec.kind === 'ghostcap' || rec.kind === 'cavecap'
}

/** 0..1 for an effect `e` begun `t` s ago: in over e.inS, held to e.s, out over e.outS. */
function level(e, t) {
  if (t < 0 || t >= e.s + e.outS) return 0
  return Math.min(1, t / e.inS, (e.s + e.outS - t) / e.outS)
}

/** 0..1 for a fading cave cap effect begun `t` s ago: in over inS, then down to nothing at fadeS. */
function fade(t) {
  const C = EAT.cavecap
  if (t < 0 || t >= C.fadeS) return 0
  return Math.min(1, t / C.inS, 1 - t / C.fadeS)
}

/** Each hand's time at her mouth with an edible thing in it; `step` is true on the frame it is eaten. */
export class Bites {
  constructor() { this.held = new Map() }

  step(key, atMouth, dt) {
    if (!atMouth) { this.held.delete(key); return false }
    const t = (this.held.get(key) ?? 0) + dt
    if (t < EAT.holdS) { this.held.set(key, t); return false }
    this.held.delete(key)
    return true
  }

  /** 0..1 of the way to a bite for hand `key`. */
  progress(key) { return (this.held.get(key) ?? 0) / EAT.holdS }

  clear() { this.held.clear() }
}

/**
 * The mushrooms' effects on her, stepped by `update(dt)`. `size` is her size
 * (eased, never reverting); the rest are timed and are not saved.
 */
export class Effects {
  constructor(size = 1) {
    this.t = 0
    this.from = this.to = this.size = size
    this.sizeT = Infinity
    this.agaric = -Infinity
    this.chanterelle = -Infinity
    this.ghost = -Infinity
    // When each timed cave cap effect began; `dreaper` lasts until a mend or her death, `unform` when the last one ended.
    this.cave = { blind: -Infinity, slow: -Infinity, clear: -Infinity, sparks: -Infinity, exit: -Infinity, gem: -Infinity, ripple: -Infinity, mend: -Infinity, poison: -Infinity, dreaper: -Infinity }
    this.unform = -Infinity
    // Whole HP the mend and the poison now running have given and taken (_dose).
    this.given = { mend: 0, poison: 0 }
    this.porcini = []
    this._tint = [0, 0, 0, 0]
  }

  /** What eating the thing `rec` does now: { heal, harm, sound, effects } for main.js to carry out, `effects` a cave cap's EAT.cavecap effects (none for anything else). `rand` makes a cave cap's draws. */
  eat(rec, rand = Math.random) {
    if (!edible(rec)) throw new Error(`Effects.eat: ${rec && rec.kind} is not food`)
    if (rec.kind === 'ghostcap') { this.ghost = this.t; return { heal: 0, harm: 0, sound: 'zoomBack', effects: [] } }
    if (rec.kind === 'cavecap') {
      const { effects, harm } = capDraw(rec, rand)
      for (const e of effects) this._cave(e)
      return { heal: 0, harm, sound: effects.includes('shrink') ? 'zoom' : effects.includes('grow') ? 'zoomBack' : null, effects }
    }
    if (rec.kind !== 'mushroom') return { heal: EAT.heal, harm: 0, sound: null, effects: [] }
    let sound = null
    switch (rec.name) {
      case 'ink cap': this._resize(0.5); sound = 'zoom'; break
      case 'parasol': this._resize(2); sound = 'zoomBack'; break
      case 'fly agaric': this.agaric = this.t; break
      case 'porcini': this.porcini.push(this.t); break
      case 'chanterelle': this.chanterelle = this.t; break
    }
    return { heal: 0, harm: EAT.harm, sound, effects: [] }
  }

  /** A cave cap's effect `e` begun on her; what happens in the world (douse, ambush, burst, mouth) is main.js's to carry out. */
  _cave(e) {
    switch (e) {
      case 'douse': case 'ambush': case 'burst': case 'mouth': return
      case 'shrink': this._resize(0.5); return
      case 'grow': this._resize(2); return
      case 'dreaper': if (!this.dreaper) this.cave.dreaper = this.t; return
      case 'mend':
        if (this.dreaper) { this.cave.dreaper = -Infinity; this.unform = this.t }
        break
    }
    if (!(e in this.cave)) throw new Error(`Effects: no cave cap effect ${e}`)
    this.cave[e] = this.t
    if (e in this.given) this.given[e] = 0
  }

  _resize(k) {
    const S = EAT.size
    this.from = this.size
    this.to = Math.min(S.max, Math.max(S.min, this.to * k))
    this.sizeT = 0
  }

  update(dt) {
    this.t += dt
    if (this.sizeT < EAT.size.easeS) {
      this.sizeT = Math.min(EAT.size.easeS, this.sizeT + dt)
      const u = this.sizeT / EAT.size.easeS, s = u * u * (3 - 2 * u)
      this.size = this.from * Math.pow(this.to / this.from, s)
    }
    const P = EAT.porcini
    this.porcini = this.porcini.filter((t0) => this.t - t0 < P.s + P.outS)
  }

  /** Her size set at once, no easing: a loaded save. */
  setSize(size) {
    const S = EAT.size
    if (!(size >= S.min && size <= S.max)) throw new Error(`Effects.setSize: ${size} outside ${S.min}..${S.max}`)
    this.from = this.to = this.size = size
    this.sizeT = Infinity
  }

  /** Back to her own size at once, every effect gone: a new game. */
  reset() {
    this.setSize(1)
    this.clear()
  }

  /** Every timed effect gone, her size kept: a revival. */
  clear() {
    this.agaric = this.chanterelle = this.ghost = -Infinity
    for (const e of Object.keys(this.cave)) this.cave[e] = -Infinity
    this.unform = -Infinity
    this.porcini.length = 0
  }

  /** 0..1, the fly agaric's sight of what is hidden. */
  get seeing() { return level(EAT.agaric, this.t - this.agaric) }

  /** 0..1, the chanterelle's hold on the animals: 1 while they turn on her, fading as it wears off. */
  get dread() { return level(EAT.chanterelle, this.t - this.chanterelle) }

  /** Whether the animals within EAT.chanterelle.m come for her. */
  get maddened() { return this.t - this.chanterelle < EAT.chanterelle.s }

  /** 0..1, the ghost cap's paleness. */
  get ghostly() { return level(EAT.ghost, this.t - this.ghost) }

  /** Whether the ghost cap holds her up: falls free, her lob lighter. */
  get floating() { return this.t - this.ghost < EAT.ghost.s + EAT.ghost.outS }

  /** 0..1, a cave cap's blindness. */
  get blind() { return fade(this.t - this.cave.blind) }

  /** Her pace, 1 or under: a cave cap's slow, wearing off. */
  get pace() { return 1 - (1 - EAT.cavecap.slow) * fade(this.t - this.cave.slow) }

  /** 0..1, a cave cap's light on the cave, as when she flies at 1. */
  get clearSight() { return fade(this.t - this.cave.clear) }

  /** 0..1, a cave cap's sparks over the cave's creatures, ores and gems. */
  get sparking() { return fade(this.t - this.cave.sparks) }

  /** 0..1, a cave cap's trail of lights toward the way out. */
  get exitTrail() { return fade(this.t - this.cave.exit) }

  /** 0..1, a cave cap's trail of lights toward a gem (main.js picks which). */
  get gemTrail() { return fade(this.t - this.cave.gem) }

  /** 0..1, the cave's walls swaying for her. */
  get rippling() { return level(EAT.cavecap.ripple, this.t - this.cave.ripple) }

  /** Whether she is a dreaper, until a mend or her death. */
  get dreaper() { return this.cave.dreaper !== -Infinity }

  /** Her size as a dreaper against her own, eased over inS on the way in and out: 1 to EAT.cavecap.dreaper. */
  get form() {
    const C = EAT.cavecap
    const u = this.dreaper ? Math.min(1, (this.t - this.cave.dreaper) / C.inS) : Math.max(0, 1 - (this.t - this.unform) / C.inS)
    return 1 + (C.dreaper - 1) * u
  }

  /** Whole HP a cave cap's mend gives her since the last call. */
  mended() { return this._dose('mend') }

  /** Whole HP a cave cap's poison takes since the last call; main.js keeps her last HP. */
  poisoned() { return this._dose('poison') }

  /** Whole HP the dose `name` owes since the last call, its `hp` a second for its `s`; a second dose starts the count again. */
  _dose(name) {
    if (this.cave[name] === -Infinity) return 0
    const D = EAT.cavecap[name]
    // The epsilon: summed frame times fall a hair short of a whole second, and a renewed dose would drop that HP.
    const due = Math.floor(D.hp * Math.min(D.s, this.t - this.cave[name]) + 1e-6)
    const n = due - this.given[name]
    this.given[name] = due
    return n
  }

  /** What a blow does to her: halved for every porcini she is under, from the frame after it was eaten, so its own harm lands whole. */
  get guard() {
    const P = EAT.porcini
    return Math.pow(P.guard, this.porcini.filter((t0) => this.t > t0 && this.t - t0 < P.s).length)
  }

  /** The wash over her sight, [r, g, b, a], each effect laid over the last: the porcini's brown, the agaric's green, the chanterelle's black, the ghost cap's pale, a cave cap's poison and blindness. */
  get tint() {
    const out = this._tint
    out[0] = out[1] = out[2] = out[3] = 0
    const pulse = 0.7 + 0.3 * Math.sin(2 * Math.PI * EAT.pulseHz * this.t)
    const P = EAT.porcini
    const brown = Math.min(P.most, this.porcini.reduce((a, t0) => a + level(P, this.t - t0), 0) * P.rgba[3])
    over(out, P.rgba, brown * pulse)
    over(out, EAT.agaric.rgba, this.seeing * EAT.agaric.rgba[3] * pulse)
    over(out, EAT.chanterelle.rgba, this.dread * EAT.chanterelle.rgba[3])
    over(out, EAT.ghost.rgba, this.ghostly * EAT.ghost.rgba[3] * pulse)
    const poison = EAT.cavecap.poison
    if (this.t - this.cave.poison < poison.s) over(out, poison.rgba, poison.rgba[3] * pulse)
    over(out, EAT.cavecap.rgba, this.blind * EAT.cavecap.rgba[3])
    if (out[3] > 0) for (let i = 0; i < 3; i++) out[i] /= out[3]
    return out
  }
}

/** Lay colour `rgb` at alpha `a` over the premultiplied `out`. */
function over(out, rgb, a) {
  if (a <= 0) return
  for (let i = 0; i < 3; i++) out[i] = rgb[i] * a + out[i] * (1 - a)
  out[3] = a + out[3] * (1 - a)
}

/** A tinny buzz in the ears, a second long and looping clean: a thin square-ish whine at 230 Hz, wavering at 7 Hz. */
export function buzzBuffer(ctx) {
  const rate = ctx.sampleRate
  const buf = ctx.createBuffer(1, rate, rate)
  const out = buf.getChannelData(0)
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    const ph = 2 * Math.PI * 230 * t + 0.6 * Math.sin(2 * Math.PI * 7 * t)
    let v = 0
    for (let h = 1; h <= 9; h += 2) v += Math.sin(h * ph) / h
    out[i] = 0.5 * v * (0.75 + 0.25 * Math.sin(2 * Math.PI * 7 * t))
  }
  return buf
}

/** A cave cap's burst, two seconds: a thump falling from 110 Hz to 35 Hz under a crack of noise, the noise darkening as it rumbles away. */
export function burstBuffer(ctx) {
  const rate = ctx.sampleRate
  const buf = ctx.createBuffer(1, 2 * rate, rate)
  const out = buf.getChannelData(0)
  let ph = 0, low = 0, seed = 1
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    ph += (2 * Math.PI * (35 + 75 * Math.exp(-t * 6))) / rate
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const k = 0.02 + 0.5 * Math.exp(-t * 12)
    low += k * (seed / 2 ** 31 - 1 - low)
    out[i] = Math.min(1, t * 400) * (0.8 * Math.sin(ph) * Math.exp(-t * 3) + 1.6 * low * Math.exp(-t * 2.2))
  }
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  for (let i = 0; i < out.length; i++) out[i] *= 0.9 / peak
  return buf
}

/** `buf` played backward, as a new buffer. */
export function reversedBuffer(ctx, buf) {
  const back = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate)
  for (let c = 0; c < buf.numberOfChannels; c++) back.getChannelData(c).set(buf.getChannelData(c).slice().reverse())
  return back
}
