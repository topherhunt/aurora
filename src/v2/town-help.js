// Townsfolk who lend a hand with a dragged tree (design/50-christmas.md "Helpers"). Pure and deterministic: every client, given the same tree and the same folk, picks the same helpers and stands them at the same places, so nothing about the helping travels on the wire.
import { hash32 } from '../sim/score.js'

/** `people` hands that raise a tree in all, `sight` m the villagers must be within, `admire` s they stay once it stands, at least and at most. A place is `out` m to the side of the trunk, the first pair `from` m back from its tip and each pair after `row` m further, never within `shoulder` m; `reach` m is as high as hands push. `strain` s of the heave clip they dip and lift by, on a tree that lies and on one going up. */
export const HELP = { people: 3, sight: 30, admire: [3, 6], out: 0.5, from: 0.5, row: 0.8, shoulder: 0.65, reach: 1.65, strain: [0.45, 0.12] }

/** Helpers wanted when `players` grip the tip: three people in all, players first. */
export const helpersNeeded = (players) => Math.max(0, HELP.people - players)

const strKey = (k) => [...String(k)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)

/**
 * Place `n` (0-based) beside a tree: `foot` { x, y, z } its cut, `theta` from upright and `bearing` (the way its tip points), `length` and `crown` its box's (felling.js). They stand in pairs across the trunk, facing it, and walk in toward the foot under it as it goes up, until they push at the boughs of a standing one.
 * Written into `out`: { x, z, y (the trunk's height there, where the hands go), toward: { x, z } (the trunk over the ground there), strain }.
 */
export function placeAt({ foot, theta, bearing, length, crown }, n, out = { toward: {} }) {
  const row = Math.floor(n / 2), side = n % 2 === 0 ? 1 : -1
  const sin = Math.sin(theta), cos = Math.max(0, Math.cos(theta))
  const back = (r) => Math.min(Math.max(0.5, length - HELP.from - r * HELP.row), cos > 1e-6 ? HELP.reach / cos : Infinity) * sin
  // Going up, the trunk comes over one spot for all of them: each pair keeps a shoulder's width behind the one before it.
  let at = Math.max(back(0), HELP.shoulder / 2)
  for (let r = 1; r <= row; r++) at = Math.min(back(r), at - HELP.shoulder)
  const over = Math.max(0, Math.min(back(row), at))
  // The trunk's height over there; near upright that is its foot, and the hands go in among the boughs instead.
  const high = Math.min(Math.max(0.5, length - HELP.from - row * HELP.row) * cos, HELP.reach)
  const up = cos * cos * (3 - 2 * cos)
  const y = Math.min(high, (sin > 1e-6 ? Math.min(high, (over / sin) * cos) : 0) * (1 - up) + high * up)
  const off = side * Math.max(HELP.out, 0.75 * crown * cos)
  const bx = Math.sin(bearing), bz = Math.cos(bearing)
  out.x = foot.x + bx * at + bz * off
  out.z = foot.z + bz * at - bx * off
  out.y = foot.y + y
  out.toward.x = foot.x + bx * over
  out.toward.z = foot.z + bz * over
  const down = Math.min(1, Math.max(0, (theta - 1.1) / 0.3))
  out.strain = HELP.strain[1] + (HELP.strain[0] - HELP.strain[1]) * down
  return out
}

/**
 * Who comes to help. `tree`: `{ id, tip: { x, z } }` (`id` the lasting tree key); `players` how many hold the tip; `folk` each `{ key, x, z, able, free }`, `able` meaning grown and with a body that lifts, `free` not indoors, held or on a job.
 * Returns `[{ key, place, admireS, dist }]`, nearest first, as many as `helpersNeeded(players)` and no more: `place` for placeAt, `admireS` how long they admire the tree once it stands.
 */
export function chooseHelpers({ tree, players, folk }) {
  const near = []
  for (const f of folk) {
    if (!f.able || !f.free) continue
    const d = Math.hypot(f.x - tree.tip.x, f.z - tree.tip.z)
    if (d <= HELP.sight) near.push({ f, d })
  }
  near.sort((a, b) => a.d - b.d || (a.f.key < b.f.key ? -1 : a.f.key > b.f.key ? 1 : 0))
  return near.slice(0, helpersNeeded(players)).map(({ f, d }, n) => {
    const h = hash32(strKey(tree.id), strKey(f.key))
    return { key: f.key, place: players + n, admireS: HELP.admire[0] + (h % 1000) / 1000 * (HELP.admire[1] - HELP.admire[0]), dist: d }
  })
}
