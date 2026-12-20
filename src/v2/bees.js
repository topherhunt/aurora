// ---------------------------------------------------------------------------
// BEES (design/50 Bees): which trees carry a hive, the hive's lasting state, and where each bee of its swarm is. THREE-FREE; render/bees.js draws what beesInto writes.
//
// A hive is a pure function of its tree's place, and a bee one of the hive, its lasting entry `[state, roomSeconds]` (`h:<treeKey>` in lasting.js), the clock and the swarm's middle. An entry is `[HANGING, 0]` (also what no entry means), `[KNOCKED, t]` (knocked down at room second t: an angry swarm for ANGRY_S, then it disperses) or `[GONE, t, onHer]` (scared by a lit torch or left behind at t; `onHer` is 1 when the swarm had left its hive, so it disperses from where it was).
//
// An angry swarm is after one player, `target`, the same for every client. Its middle is the one thing that moves step by step (chase), on every client for itself: all of them start it at the hive and steer it at the same player, so any difference between two shrinks as it flies. The target's own client alone says when she has lost it (lost) and takes its damage (damageDue).
// ---------------------------------------------------------------------------

export const HANGING = 'hanging'
export const KNOCKED = 'knocked'
export const GONE = 'gone'

// One tree in HIVE_ODDS is drawn for a hive (about a quarter of them hold one), slung from the underside of a bough with its middle 1.5 to 3 m over the ground, where no bough between it and the open side droops lower than it and hides it. A tree with no such bough in SPOTS tries has none.
export const HIVE_ODDS = 1 / 160
export const HEIGHT_M = [1.5, 3]
// Metres from the bough down to the hive's middle, and from the bark out to it.
export const SLING_M = 0.24
export const OUT_M = [0.45, 1]
const SPOTS = 24
// How far out past the hive its tree is searched for a bough that hides it, and in what steps, in metres.
const OPEN_M = 2.6
const OPEN_STEP_M = 0.15
export const IDLE_N = 10
export const ANGRY_N = 20
export const ANGRY_S = 30
export const DPS = 2
// An angry swarm's pace, and how far off her head must get for it to lose her.
export const CHASE_MPS = 3
export const LOSE_M = 20
// Bees of a swarm count as in reach of the target while the swarm's centre is within this of her head.
export const REACH_M = 1.8
// A lit tip this near a swarm's centre scares it for good (a torch at arm's length is within it of her own head); it buzzes BUZZ_S, then flies off for DISPERSE_S.
export const SCARE_M = 1.8
export const BUZZ_S = 0.8
export const DISPERSE_S = 3
// Floats beesInto writes a bee: x, y, z, vx, vy, vz, seed, scale.
export const BEE_FLOATS = 8
const VEL_DT = 0.03
const TAU = Math.PI * 2

const hash32 = (x) => {
  x ^= x >>> 16
  x = Math.imul(x, 0x7feb352d)
  x ^= x >>> 15
  x = Math.imul(x, 0x846ca68b)
  x ^= x >>> 16
  return x >>> 0
}
const hashStr = (s) => {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return hash32(h)
}
/** A number in [0, 1) from a hash `h`, a bee or purpose index and a lane. */
const draw = (h, i, lane) => hash32((h ^ Math.imul(i + 1, 0x9e3779b9) ^ Math.imul(lane + 1, 0x85ebca6b)) >>> 0) / 4294967296
const smooth = (t) => t * t * (3 - 2 * t)
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t)

/** A trunk's x and z in centimetres, base 36, joined by an underscore (design/50). */
export const treeKey = (x, z) => `${Math.round(x * 100).toString(36)}_${Math.round(z * 100).toString(36)}`

/**
 * The hive on the tree `trunk` = { x, z, y: ground height, r: trunk radius in metres }, or null. `under(x, z)` is the height of the lowest bough over a spot, or null.
 * @returns {{ key: string, id: string, hash: number, x: number, y: number, z: number } | null}
 */
export function hiveOf(trunk, under) {
  const key = treeKey(trunk.x, trunk.z)
  const h = hashStr(key)
  if (draw(h, 0, 0) >= HIVE_ODDS) return null
  for (let i = 0; i < SPOTS; i++) {
    const a = draw(h, i, 1) * TAU
    const off = trunk.r + OUT_M[0] + (OUT_M[1] - OUT_M[0]) * draw(h, i, 2)
    const x = trunk.x + Math.cos(a) * off, z = trunk.z + Math.sin(a) * off
    const bough = under(x, z)
    if (bough === null) continue
    const y = bough - SLING_M
    if (y - trunk.y < HEIGHT_M[0] || y - trunk.y > HEIGHT_M[1]) continue
    if (openSide(trunk, a, off, y, under)) return { key, id: `h:${key}`, hash: h, x, y, z }
  }
  return null
}

/** Whether no bough on the line out from the trunk at bearing `a` hangs lower than the hive at `off` metres and height `y`. */
function openSide(trunk, a, off, y, under) {
  for (let d = off + OPEN_STEP_M; d <= off + OPEN_M; d += OPEN_STEP_M) {
    const bough = under(trunk.x + Math.cos(a) * d, trunk.z + Math.sin(a) * d)
    if (bough !== null && bough < y) return false
  }
  return true
}

/** Hives by tree, cached, and each hive's lasting entry. */
export class Hives {
  constructor() {
    this.cache = new Map()
    this.entries = new Map()
  }

  /** The hive on `trunk` (see hiveOf), or null. */
  of(trunk, under) {
    const key = treeKey(trunk.x, trunk.z)
    let hive = this.cache.get(key)
    if (hive === undefined) {
      hive = hiveOf(trunk, under)
      this.cache.set(key, hive)
    }
    return hive
  }

  entry(key) {
    return this.entries.get(key) ?? [HANGING, 0]
  }

  set(key, entry) {
    this.entries.set(key, entry)
  }
}

/** The state `[KNOCKED, now]` a hanging hive becomes when knocked down, or null when it is not hanging. */
export const knock = (entry, now) => (entry[0] === HANGING ? [KNOCKED, now] : null)

/** What the swarm is doing at room second `now`: { phase: 'idle' | 'angry' | 'buzz' | 'disperse' | 'none', age: seconds into the phase, onHer }. */
export function phaseOf(entry, now) {
  const [state, at] = entry
  if (state === HANGING) return { phase: 'idle', age: 0, onHer: false }
  if (state === KNOCKED) {
    const age = now - at
    if (age < 0) return { phase: 'idle', age: 0, onHer: false }
    if (age < ANGRY_S) return { phase: 'angry', age, onHer: true }
    if (age < ANGRY_S + DISPERSE_S) return { phase: 'disperse', age: age - ANGRY_S, onHer: true }
    return { phase: 'none', age: 0, onHer: true }
  }
  if (state === GONE) {
    const age = now - at
    const onHer = entry[2] === 1
    if (age < 0) return { phase: onHer ? 'angry' : 'idle', age: 0, onHer }
    if (age < BUZZ_S) return { phase: 'buzz', age, onHer }
    if (age < BUZZ_S + DISPERSE_S) return { phase: 'disperse', age: age - BUZZ_S, onHer }
    return { phase: 'none', age: 0, onHer }
  }
  throw new Error(`bees: unknown hive state ${state}`)
}

/** How many bees the swarm shows at `now`. */
export function countOf(entry, now) {
  const { phase, onHer } = phaseOf(entry, now)
  if (phase === 'none') return 0
  if (phase === 'idle' || (phase === 'buzz' && !onHer)) return IDLE_N
  return ANGRY_N
}

// One bee's orbit round a centre at second t: a circle with a bob, a radius, a rate and a direction of its own. `scale` tightens the radius, `rate` speeds it.
function orbit(h, i, t, [rLo, rHi], [wLo, wHi], bob, scale, rate, out) {
  const r = (rLo + (rHi - rLo) * draw(h, i, 4)) * scale
  const w = (wLo + (wHi - wLo) * draw(h, i, 5)) * (draw(h, i, 6) < 0.5 ? -1 : 1) * rate
  const ph = draw(h, i, 7) * TAU
  out[0] = r * Math.cos(w * t + ph)
  out[2] = r * Math.sin(w * t + ph)
  out[1] = r * bob * Math.sin(w * 1.3 * t + draw(h, i, 8) * TAU)
}
const IDLE_ORBIT = [[0.15, 0.45], [3, 6], 0.6]
const HEAD_ORBIT = [[0.5, 1.1], [2.5, 4.5], 0.45]
const _o = [0, 0, 0]
const _p = [0, 0, 0]

// Bee i's place at second t into `out` (3 numbers), the swarm's middle at `at`. `entry`'s phase picks the form.
function place(hive, entry, i, now, at, out) {
  const h = hive.hash
  const { phase, age, onHer } = phaseOf(entry, now)
  if (phase === 'idle') {
    orbit(h, i, now, ...IDLE_ORBIT, 1, 1, _o)
    out[0] = hive.x + _o[0]; out[1] = hive.y + _o[1]; out[2] = hive.z + _o[2]
    return 1
  }
  if (onHer && !at) throw new Error('bees: a swarm off its hive needs its middle')
  if (phase === 'angry') {
    const delay = 0.5 * draw(h, i, 9)
    const e = smooth(clamp01((age - delay) / (0.9 + 0.7 * draw(h, i, 10))))
    orbit(h, i, now, ...IDLE_ORBIT, 1, 1, _o)
    orbit(h, i, now, ...HEAD_ORBIT, 1, 1, _p)
    out[0] = at.x + _o[0] + (_p[0] - _o[0]) * e
    out[1] = at.y + _o[1] + (_p[1] - _o[1]) * e
    out[2] = at.z + _o[2] + (_p[2] - _o[2]) * e
    return 1
  }
  // Buzz and dispersal start from an orbit about the hive (a swarm that was idle) or about its middle (one off its hive); buzz tightens and speeds it.
  const spec = onHer ? HEAD_ORBIT : IDLE_ORBIT
  const base = onHer ? at : hive
  if (phase === 'buzz') {
    orbit(h, i, now, ...spec, 0.5, 2.5, _o)
    const j = 0.03 * Math.sin(now * 37 + i * 5.1)
    out[0] = base.x + _o[0] + j; out[1] = base.y + _o[1] - j; out[2] = base.z + _o[2] + j
    return 1
  }
  const t0 = now - age
  orbit(h, i, t0, ...spec, 0.5, 2.5, _o)
  const az = draw(h, i, 11) * TAU
  const up = 0.3 + 0.7 * draw(h, i, 12)
  const dx = Math.cos(az), dz = Math.sin(az)
  const dl = Math.hypot(dx, up, dz)
  const d = 2.5 * age + 2 * age * age
  out[0] = base.x + _o[0] + (dx / dl) * d
  out[1] = base.y + _o[1] + (up / dl) * d
  out[2] = base.z + _o[2] + (dz / dl) * d
  return 1 - smooth(clamp01((age - 0.4 * DISPERSE_S) / (0.6 * DISPERSE_S)))
}

/**
 * Write the swarm's bees at room second `now` into `out` from `offset`, BEE_FLOATS each (x, y, z, velocity, seed, scale; a scale of 0 is not to be drawn). Returns how many.
 * @param at { x, y, z } the swarm's middle (chase); needed whenever the entry is KNOCKED or GONE with onHer.
 */
export function beesInto(hive, entry, now, at, out, offset = 0) {
  const n = countOf(entry, now)
  const a = [0, 0, 0], b = [0, 0, 0]
  for (let i = 0; i < n; i++) {
    const scale = place(hive, entry, i, now, at, a)
    place(hive, entry, i, now - VEL_DT, at, b)
    const o = offset + i * BEE_FLOATS
    out[o] = a[0]; out[o + 1] = a[1]; out[o + 2] = a[2]
    out[o + 3] = (a[0] - b[0]) / VEL_DT; out[o + 4] = (a[1] - b[1]) / VEL_DT; out[o + 5] = (a[2] - b[2]) / VEL_DT
    out[o + 6] = draw(hive.hash, i, 13)
    out[o + 7] = scale
  }
  return n
}

/** An angry swarm's middle `at`, moved in place for `dt` seconds toward the head it is after. */
export function chase(at, target, dt) {
  const dx = target.x - at.x, dy = target.y - at.y, dz = target.z - at.z
  const d = Math.hypot(dx, dy, dz), k = d > CHASE_MPS * dt ? (CHASE_MPS * dt) / d : 1
  at.x += dx * k; at.y += dy * k; at.z += dz * k
  return at
}

/** Whether a head has got away from the swarm with its middle at `at`. */
export const lost = (at, head) => Math.hypot(at.x - head.x, at.y - head.y, at.z - head.z) > LOSE_M

/**
 * The entry a lit torch makes of this hive, or null: some `tip` ({ x, y, z } of a lit torch) is within SCARE_M of the middle of an idle swarm (the hive) or an angry one (`at`). Scared for good: write the entry to the store.
 */
export function torchScares(hive, entry, now, at, tips) {
  const { phase } = phaseOf(entry, now)
  if (phase !== 'idle' && phase !== 'angry') return null
  const c = phase === 'idle' ? hive : at
  for (const t of tips) {
    if (Math.hypot(t.x - c.x, t.y - c.y, t.z - c.z) < SCARE_M) return [GONE, now, phase === 'angry' ? 1 : 0]
  }
  return null
}

/** Hit points a swarm with its middle at `at` does the player whose head is at `head` between room seconds t0 and t1: DPS a second while in reach and angry. Not applied. */
export function damageDue(entry, t0, t1, at, head) {
  if (entry[0] !== KNOCKED || Math.hypot(at.x - head.x, at.y - head.y, at.z - head.z) >= REACH_M) return 0
  return DPS * Math.max(0, Math.min(t1, entry[1] + ANGRY_S) - Math.max(t0, entry[1]))
}
