// Her backpack's one grid of cells (design/42-valuables.md, Carrying): each null or a packed slot (hands.js pack), things of a sort that stacks (items.js stackOf, sortOf) sharing a cell by its `count`.
// Every function works on the array of cells in place. Draws nothing.
import { sortOf, stackOf } from './items.js'
import { GEMS, ORES } from './talk/trade.js'

export const PACK = { cols: 5, rows: 4 }
export const PACK_SLOTS = PACK.cols * PACK.rows

/** How many things `slot` is. */
export function countOf(slot) {
  if (stackOf(slot.kind) === 1) return 1
  if (!Number.isInteger(slot.count) || slot.count < 1) throw new Error(`backpack: a ${slot.kind} with a count of ${slot.count}`)
  return slot.count
}

export const countIn = (cells, kind) => cells.reduce((n, s) => n + (s !== null && s.kind === kind ? countOf(s) : 0), 0)

/** How many more things of `slot`'s sort fit, on the stacks of it and in the free cells. */
export function roomFor(cells, slot) {
  const stack = stackOf(slot.kind), sort = sortOf(slot)
  return cells.reduce((n, s) => n + (s === null ? stack : sortOf(s) === sort ? stack - countOf(s) : 0), 0)
}

/** `slot` into the cells, whole or not at all: onto the stacks of its sort, whose look it takes, then the first free cells. False when it does not fit. */
export function stow(cells, slot) {
  let left = countOf(slot)
  const stack = stackOf(slot.kind), sort = sortOf(slot)
  if (roomFor(cells, slot) < left) return false
  if (stack === 1) { cells[cells.indexOf(null)] = slot; return true }
  for (const s of cells) {
    if (s === null || sortOf(s) !== sort) continue
    const n = Math.min(left, stack - s.count)
    s.count += n
    left -= n
  }
  while (left > 0) {
    const n = Math.min(left, stack)
    cells[cells.indexOf(null)] = { ...slot, count: n }
    left -= n
  }
  return true
}

/** Up to `n` of `kind` out of the cells, the last cells first; how many came out. */
export function takeOut(cells, kind, n) {
  let left = n
  for (let i = cells.length - 1; i >= 0 && left > 0; i--) {
    const s = cells[i]
    if (s === null || s.kind !== kind) continue
    const here = countOf(s), k = Math.min(left, here)
    if (k === here) cells[i] = null
    else s.count -= k
    left -= k
  }
  return n - left
}

/** Whether `give` fits once `take` is out of the cells, both `{ [kind]: n }`; what of `take` is not in them frees nothing. */
export function fits(cells, take, give) {
  const after = cells.map((s) => (s === null ? null : { ...s }))
  for (const [kind, n] of Object.entries(take)) takeOut(after, kind, n)
  return Object.entries(give).every(([kind, n]) => (stackOf(kind) > 1 ? stow(after, { kind, count: n }) : Array(n).fill(kind).every((k) => stow(after, { kind: k }))))
}

const rank = ({ kind }) => (kind === 'coin' ? 0 : GEMS.includes(kind) ? 1 : ORES.includes(kind) ? 3 : 2)

/** The cells in order: coins, gems, everything else from the smallest up, ores, then the free ones. Part stacks of a sort join. */
export function sortPack(cells) {
  const slots = cells.filter((s) => s !== null)
  cells.fill(null)
  for (const s of slots) if (stackOf(s.kind) === 1) stow(cells, s)
  for (const s of slots) if (stackOf(s.kind) > 1) stow(cells, s)
  const sorted = cells.filter((s) => s !== null).sort((a, b) => rank(a) - rank(b) || a.size - b.size || (sortOf(a) < sortOf(b) ? -1 : sortOf(a) > sortOf(b) ? 1 : countOf(b) - countOf(a)))
  cells.forEach((_, i) => { cells[i] = i < sorted.length ? sorted[i] : null })
}

/** What stands for a cell in its photograph: one of a stack, the same object for a sort however many there are, so it is photographed once; any other slot itself. */
export class Faces {
  constructor() { this.one = new Map() }

  of(slot) {
    if (slot === null || stackOf(slot.kind) === 1) return slot
    const sort = sortOf(slot)
    if (!this.one.has(sort)) this.one.set(sort, { ...slot, count: 1 })
    return this.one.get(sort)
  }
}
