// A pack in the shape of main.js's, over the real backpack cells (src/v2/backpack.js), with empty hands. Like the real one it throws on a kind it cannot hold.
import { PACK_SLOTS, countIn, fits, roomFor, stow, takeOut } from '../../src/v2/backpack.js'
import { KIND as FLINT } from '../../src/v2/flint.js'
import { ITEMS, stackOf } from '../../src/v2/items.js'

/** What her pack may hold (main.js PACKABLE): the items, plus the roosts' eggs and the flint and steel. */
export const PACKABLE = new Set([...Object.keys(ITEMS), 'egg', FLINT])

/** `have` counts by kind, in `slots` cells. `n` reads the counts back. */
export function stubPack(have = {}, slots = PACK_SLOTS) {
  const cells = new Array(slots).fill(null)
  const known = (k) => { if (!PACKABLE.has(k)) throw new Error(`pack: no item ${k}`); return k }
  const pack = {
    get n() { return Object.fromEntries([...PACKABLE].map((k) => [k, countIn(cells, k)]).filter(([, n]) => n > 0)) },
    count: (k) => countIn(cells, known(k)),
    fits: (take, give) => fits(cells, take, give),
    held: () => null,
    holds: () => false,
    add(k, n = 1) {
      if (roomFor(cells, { kind: known(k) }) < n) return false
      if (stackOf(k) > 1) stow(cells, { kind: k, count: n })
      else for (let i = 0; i < n; i++) stow(cells, { kind: k })
      return true
    },
    remove(k, n = 1) { if (pack.count(k) < n) return false; takeOut(cells, k, n); return true },
  }
  for (const [k, n] of Object.entries(have)) if (n > 0 && !pack.add(k, n)) throw new Error(`stubPack: ${n} ${k} do not fit in ${slots} cells`)
  return pack
}
