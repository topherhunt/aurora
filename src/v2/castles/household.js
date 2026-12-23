// A castle household's ties and its walks between rooms and out of doors (design/44-castles.md §Garrison), by the clock and so alike
// in every client. Three-free; people go by their index in the household: the insideCast, then the man at the well. Routes come from
// nav.js householdWays, and points are its [x, y, z, out].
import { hash32 } from '../../sim/score.js'

// Who serves above stairs and who below: a feud runs between the two.
const UP = new Set(['steward', 'guard']), DOWN = new Set(['cook', 'maid', 'servant'])
const isPair = (p, i, j) => p !== null && ((p[0] === i && p[1] === j) || (p[0] === j && p[1] === i))
/** Seconds in a block, in which one or two of them go to see another: they set off to arrive at `arriveS`, stay till `leaveS`
 * and walk home at `pace` m/s, by routes `minM` to `maxM` long, stopping `stopM` short of whom they came to see. */
export const VISIT = { blockS: 360, arriveS: 140, leaveS: 220, pace: 0.9, minM: 4, maxM: 126, stopM: 1.1, again: 0.5 }

/** Who of a castle is of its household: everyone inside, and the man at the well. */
export const ofHousehold = (spec) => spec.room !== undefined || spec.who === 'yard'

/** The household's ties, from inside castle folk `whos` (their `who`s): `{ friends: [[i, j]], feud: [up, down] | null, fancy: [i, j] | null }`.
 * The lord is in none, and a fancy is between two people called by different roles and not the two who feud. */
export function householdTies(seed, whos) {
  const pick = (list, salt) => (list.length === 0 ? null : list[hash32(seed, salt) % list.length])
  const ids = whos.map((_, i) => i), pairs = ids.flatMap((i) => ids.filter((j) => j > i).map((j) => [i, j]))
  const feud = pick(pairs.filter(([i, j]) => (UP.has(whos[i]) && DOWN.has(whos[j])) || (DOWN.has(whos[i]) && UP.has(whos[j]))).map(([i, j]) => (UP.has(whos[i]) ? [i, j] : [j, i])), 1)
  const fancy = pick(pairs.filter((p) => !p.some((i) => whos[i] === 'lord') && whos[p[0]] !== whos[p[1]] && !isPair(feud, p[0], p[1])), 2)
  const friends = []
  for (const i of ids) {
    const mates = ids.filter((j) => j !== i && whos[j] !== 'lord' && whos[i] !== 'lord' && !isPair(feud, i, j) && !isPair(fancy, i, j))
    const j = pick(mates, 10 + i)
    if (j !== null && !friends.some((p) => p.includes(i) && p.includes(j))) friends.push(i < j ? [i, j] : [j, i])
  }
  return { friends, feud, fancy }
}

const flat = (p, q) => Math.sqrt((q[0] - p[0]) * (q[0] - p[0]) + (q[2] - p[2]) * (q[2] - p[2]))

/** `pts` with their running lengths along the ground, a doorway between indoors and out taking none: `{ pts, lens, len }`. */
function measured(pts) {
  const lens = [0]
  for (let k = 1; k < pts.length; k++) lens.push(lens[k - 1] + (pts[k - 1][3] === pts[k][3] ? flat(pts[k - 1], pts[k]) : 0))
  return { pts, lens, len: lens[lens.length - 1] }
}

/** The way from `home` ([x, y, z, out], where the guest stands) by route `r` (nav.js points, from the guest's floor to the host's), ending
 * VISIT.stopM short of the host along it, or null when that leaves too little to walk. */
function wayTo(home, r) {
  const pts = [home, ...r.slice(1)], { lens, len } = measured(pts), end = len - VISIT.stopM
  if (end < VISIT.minM) return null
  let k = 1
  while (lens[k] < end) k++
  const f = (end - lens[k - 1]) / (lens[k] - lens[k - 1]), a = pts[k - 1], b = pts[k]
  return measured([...pts.slice(0, k), [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, b[3]]])
}

/** Block `block`'s visits: `[{ guest, host, way }]`, `way` measured, with `ways` householdWays' for `homes` ([x, y, z, out] by person) and
 * `whos` their `who`s; `keeps` whether a person keeps a room they may not leave (the lord's rooms' guard). Reunited pairs (apart while
 * every ward was shut) are likeliest, then a fancy, then friends; those who feud never call on each other. */
export function visitPlan(seed, block, whos, homes, ways, ties, keeps) {
  const cands = []
  for (let g = 0; g < whos.length; g++) for (let h = 0; h < whos.length; h++) {
    if (g === h || whos[g] === 'lord' || keeps[g] || isPair(ties.feud, g, h) || ways.part[g] < 0 || ways.part[g] !== ways.part[h]) continue
    const r = g < h ? ways.routes[`${g}:${h}`] : [...ways.routes[`${h}:${g}`]].reverse()
    if (r === undefined) throw new Error(`visitPlan: ${g} and ${h} share a floor but have no route`)
    const way = wayTo(homes[g], r)
    // A way that ends on the far side of the host's own doorway would have them talk through the wall.
    if (way === null || way.len > VISIT.maxM || way.pts[way.pts.length - 1][3] !== homes[h][3]) continue
    const weight = 1 + (ways.apart[g] !== ways.apart[h] ? 3 : 0) + (isPair(ties.fancy, g, h) ? 3 : 0) + (ties.friends.some((p) => isPair(p, g, h)) ? 2 : 0)
    cands.push({ guest: g, host: h, way, weight })
  }
  const out = [], count = 1 + (hash32(seed, block, 3) % 1000 < VISIT.again * 1000 ? 1 : 0)
  for (let k = 0; k < count; k++) {
    const free = cands.filter((c) => !out.some((v) => [v.guest, v.host].some((i) => i === c.guest || i === c.host)))
    const total = free.reduce((s, c) => s + c.weight, 0)
    if (total === 0) break
    let r = hash32(seed, block, 4 + k) % total, c = 0
    while (r >= free[c].weight) r -= free[c++].weight
    out.push({ guest: free[c].guest, host: free[c].host, way: free[c].way })
  }
  return out
}

/** Where along visit `v`'s way its guest is `u` seconds into the block: `{ along, still }` (metres from home; `still` once there),
 * or null while home. */
export function guestAt(v, u) {
  const walk = v.way.len / VISIT.pace, out = VISIT.arriveS - walk
  if (u < out || u >= VISIT.leaveS + walk) return null
  if (u < VISIT.arriveS) return { along: (u - out) * VISIT.pace, still: false }
  if (u < VISIT.leaveS) return { along: v.way.len, still: true }
  return { along: v.way.len - (u - VISIT.leaveS) * VISIT.pace, still: false }
}

// A talk's world holds the household's floors by person id as castle-folk.js household gives them: `parts` now, `apart` with every
// ward shut, `joined` with every ward open (-1 for none; empty outside a castle).
/** Whether `x` and `y` can walk to each other now. */
export const together = (w, x, y) => w.parts[x] >= 0 && w.parts[x] === w.parts[y]
/** Whether `x` and `y` can walk to each other now and could not with every ward shut. */
export const reunited = (w, x, y) => together(w, x, y) && w.apart[x] !== w.apart[y]
/** Whether anyone (or `who`, if given) can walk now to someone a shut ward kept them from. */
export const someReunited = (w, who) => Object.keys(w.parts).some((x) => (who === undefined || x === who) && Object.keys(w.parts).some((y) => reunited(w, x, y)))
/** Whether a ward still shut keeps anyone (or `who`, if given) from someone. */
export const someKept = (w, who) => Object.keys(w.parts).some((x) => (who === undefined || x === who) && Object.keys(w.parts).some((y) => w.joined[x] >= 0 && w.joined[x] === w.joined[y] && w.parts[x] !== w.parts[y]))

/** The point `along` m down measured `way`, and the unit way it runs there: `{ x, y, z, out, ux, uz }`. */
export function pointOn(way, along) {
  const { pts, lens } = way, d = Math.max(0, Math.min(way.len, along))
  let k = 1
  while (k < pts.length - 1 && lens[k] < d) k++
  const a = pts[k - 1], b = pts[k], L = lens[k] - lens[k - 1], f = L > 0 ? (d - lens[k - 1]) / L : 0
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, out: b[3], ux: L > 0 ? (b[0] - a[0]) / L : 0, uz: L > 0 ? (b[2] - a[2]) / L : 1 }
}
