// Who runs a cave's creatures for the room (_notes/creature-sync.md, "The cave host"): of the players in one cave, the one with the lowest netplay id decides for every creature in it -- who it sees, wakes for, strikes, flees, eats -- and sends each one's state as an anchor; the rest step the same rules between anchors with those decisions left out, and ease onto each anchor as it lands. Alone or offline, she is the host.

import { CHAPTER_S, keyHash } from '../sim/score.js'

// A host anchor for each awake creature this often, and at once on any change a peer must see.
export const RESEND_S = 1
// A tally or a change of state older than this, room seconds, is history: counted, never acted on or voiced.
export const FRESH_S = 3
// The most of an anchor's age a peer steps through to catch up; the rest of a stale one only runs its timers out.
export const LAG_MAX_S = 2
// A peer's drawn creature eases onto a landed anchor over this, unless that is a jump past SNAP_M.
export const CORRECT_S = 1
export const SNAP_M = 6
// A local guess (a cut, a feed) stands this long against host anchors that have not heard of it yet.
export const GUESS_S = 1.5
// A peer counts as in this cave within its rooms' bounds by this much, in air there.
const MARGIN_M = 15

const bounds = new WeakMap()
function boundsOf(plan) {
  if (!bounds.has(plan)) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (const n of plan.graph.nodes) {
      x0 = Math.min(x0, n.x - n.rx); x1 = Math.max(x1, n.x + n.rx)
      z0 = Math.min(z0, n.z - n.rz); z1 = Math.max(z1, n.z + n.rz)
    }
    bounds.set(plan, { x0: x0 - MARGIN_M, x1: x1 + MARGIN_M, z0: z0 - MARGIN_M, z1: z1 + MARGIN_M })
  }
  return bounds.get(plan)
}

/** A cave creature's key: `prefix:seed:id`, and `:who` for a peer's tally on it, in base 36. */
export const caveKey = (prefix, seed, id, who = null) => `${prefix}:${seed.toString(36)}:${id.toString(36)}${who === null ? '' : `:${who.toString(36)}`}`
/** [seed36, id, who] of a cave key; who null on a creature's own. */
export function parseCaveKey(key) {
  const [, seed, id, who] = key.split(':')
  return [seed, parseInt(id, 36), who === undefined ? null : parseInt(who, 36)]
}
/** How much of a correction still shows, 1 when it landed to 0 CORRECT_S on. */
export const easing = (at, now) => Math.max(0, 1 - (now - at) / CORRECT_S)
/** An anchor's numbers must all be finite: a NaN would go out as null and the relay would refuse the lot. */
export function checkAnchor(a, layer) {
  for (let i = 1; i < a.length; i++) if (i !== 7 && i !== 8 && !Number.isFinite(a[i])) throw new Error(`${layer}: anchor ${a[0]} field ${i} is ${a[i]}`)
  return a
}

/** Each layer's anchors for the caves, its own sent and its peers' heard, kept a chapter so a cave entered later starts where the room left it. */
export class CaveAnchors {
  constructor() { this.map = new Map() }
  put(a) { this.map.set(a[0], a) }
  /** The kept anchors of cave `seed` with prefix `prefix`, oldest first; any a chapter old forgotten. */
  of(prefix, seed, seconds) {
    const head = `${prefix}:${seed.toString(36)}:`, out = []
    for (const [k, a] of this.map) {
      if (a[1] < seconds - CHAPTER_S) { this.map.delete(k); continue }
      if (k.startsWith(head)) out.push(a)
    }
    return out.sort((a, b) => a[1] - b[1])
  }
}

/** `cave`'s players in cave-local metres (y less `oy`), into the pooled `into`. */
export function localPlayers(cave, oy, into) {
  into.length = cave.players.length
  for (let i = 0; i < into.length; i++) {
    const p = cave.players[i], q = into[i] ?? (into[i] = { x: 0, y: 0, z: 0, feet: 0, who: 0, sword: false })
    q.x = p.x; q.y = p.y - oy; q.z = p.z; q.feet = p.feet - oy; q.who = p.who; q.sword = p.sword
  }
  return into
}

export class CaveHost {
  constructor() {
    // Everyone in her cave, her first: { x, y, z, feet, who, sword } in world metres, `who` a 32-bit hash of the netplay id, `sword` whether they hold one.
    this.players = []
    this.pool = []
    this.host = true
    this.me = 0
    // The room's clock, seconds: anchor times.
    this.seconds = 0
    this.whos = new Map()
  }

  /** Her alone, the host: what a layer with no shared CaveHost (a gate) does each step. */
  alone(eye, feet, seconds) {
    this.host = true
    this.me = 0
    this.seconds = seconds
    this.players.length = 0
    this._push(eye.x, eye.y, eye.z, feet, 0, false)
  }

  /** A gate's room: `players` [{ x, y, z, feet, who, sword? }] world, hers among them. */
  set(me, host, players, seconds) {
    this.me = me
    this.host = host
    this.seconds = seconds
    this.players.length = 0
    for (const p of players) this._push(p.x, p.y, p.z, p.feet, p.who, p.sword === true)
  }

  /** Each frame before the cave's creatures step: `plan` the cave she is in or null; her `eye` and `feet`, world; `id` her netplay id, null offline; `peers` their heads [{ x, y, z, foot, by, sword }]; `oy` the caves' y offset; `seconds` the room's clock; `sword` whether she holds one. */
  update(plan, eye, feet, id, peers, oy, seconds, sword) {
    this.seconds = seconds
    this.me = id === null ? 0 : this.whoOf(id)
    this.players.length = 0
    this.host = true
    this._push(eye.x, eye.y, eye.z, feet, this.me, sword)
    if (plan === null || id === null) return
    const b = boundsOf(plan)
    for (const p of peers) {
      if (p.y > oy / 2 || p.x < b.x0 || p.x > b.x1 || p.z < b.z0 || p.z > b.z1 || plan.field.at(p.x, p.y - oy, p.z) > 0) continue
      this._push(p.x, p.y, p.z, Number.isFinite(p.foot) ? Math.min(p.foot, p.y) : p.y - 1.6, this.whoOf(p.by), p.sword)
      if (p.by < id) this.host = false
    }
  }

  /** Player `who`, or null when not in this cave. */
  find(who) {
    for (const p of this.players) if (p.who === who) return p
    return null
  }

  /** The 32-bit `who` of netplay id `id`. */
  whoOf(id) {
    let w = this.whos.get(id)
    if (w === undefined) this.whos.set(id, (w = keyHash(id)))
    return w
  }

  _push(x, y, z, feet, who, sword) {
    if (typeof sword !== 'boolean') throw new Error(`CaveHost: player ${who}'s sword is ${sword}, not a boolean`)
    const p = this.pool[this.players.length] ?? (this.pool[this.players.length] = { x: 0, y: 0, z: 0, feet: 0, who: 0, sword: false })
    p.x = x; p.y = y; p.z = z; p.feet = feet; p.who = who; p.sword = sword
    this.players.push(p)
  }
}
