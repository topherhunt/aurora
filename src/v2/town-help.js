// Townsfolk who lend a hand with a dragged tree (design/50-christmas.md "players count first"). Pure and deterministic: every client, given the same tree and the same folk, picks the same helpers, spots and times, so nothing about the helping travels on the wire.
import { hash32 } from '../sim/score.js'

/** `people` hands that hold a tree's tip in all, `sight` m the villagers must be within (and see it from), `spacing` m between places, `radius` m of the arc from the tip, `speed` m/s they walk at, `lag` s of reaction at most, `admire` s they stay after it is let go, at least and at most. */
export const HELP = { people: 3, sight: 30, spacing: 1.1, radius: 1.2, speed: 1.4, lag: 1.5, admire: [3, 6] }

/** Helpers wanted when `players` grip the tip: three people in all, players first. */
export const helpersNeeded = (players) => Math.max(0, HELP.people - players)

const strKey = (k) => [...String(k)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)

/** Place `n` (0-based) at a tree's tip `tip` ({ x, z }) whose trunk lies toward `back` ({ x, z }, a unit vector from the tip along the trunk): on the arc beside the tip, alternating sides, `spacing` m apart, and the heading that faces the tip. */
export function spotAt(tip, back, n) {
  const side = n % 2 === 0 ? 1 : -1
  const step = Math.floor(n / 2) + 1
  const a = Math.atan2(back.x, back.z) + side * (Math.PI / 2 + (step - 1) * 2 * Math.asin(HELP.spacing / (2 * HELP.radius)))
  const x = tip.x + Math.sin(a) * HELP.radius
  const z = tip.z + Math.cos(a) * HELP.radius
  return { x, z, face: Math.atan2(tip.x - x, tip.z - z) }
}

/**
 * Who comes to help and what they do. `tree`: `{ id, tip: { x, z }, back: { x, z } }` (`id` the lasting tree key); `players` how many hold the tip; `folk` each `{ key, x, z, grown, awake, free, sees }`, `free` meaning not indoors, hidden, missing or on a job, `sees` that they have the tree in sight. `since` the clock second the tree began to be dragged.
 * Returns `[{ key, spot: { x, z, face }, from: { x, z }, arriveAt, admireS, dist }]`, nearest first, as many as `helpersNeeded(players)` and no more: `arriveAt` the clock second they stand at the spot, `admireS` how long they admire the tree after it is let go before going back to their day.
 */
export function chooseHelpers({ tree, players, folk, since }) {
  const need = helpersNeeded(players)
  const near = []
  for (const f of folk) {
    if (!f.grown || !f.awake || !f.free || !f.sees) continue
    const d = Math.hypot(f.x - tree.tip.x, f.z - tree.tip.z)
    if (d <= HELP.sight) near.push({ f, d })
  }
  near.sort((a, b) => a.d - b.d || (a.f.key < b.f.key ? -1 : a.f.key > b.f.key ? 1 : 0))
  return near.slice(0, need).map(({ f, d }, n) => {
    const spot = spotAt(tree.tip, tree.back, players + n)
    const h = hash32(strKey(tree.id), strKey(f.key))
    const walk = Math.hypot(f.x - spot.x, f.z - spot.z) / HELP.speed
    return { key: f.key, spot, from: { x: f.x, z: f.z }, arriveAt: since + (h % 1000) / 1000 * HELP.lag + walk, admireS: HELP.admire[0] + ((h >>> 10) % 1000) / 1000 * (HELP.admire[1] - HELP.admire[0]), dist: d }
  })
}
