// What she had gathered since her last save and lost by dying or loading (design/42-valuables.md, What a death leaves).
// Draws nothing: main.js lays it on the ground, and keeps it with the lanterns left about.
import { countOf } from './backpack.js'
import { ITEMS, sortOf, stackOf } from './items.js'

const leaves = (slot) => slot !== null && (slot.kind in ITEMS || slot.kind === 'egg')

/** A room id for a thing laid down before the relay has named her (server/src/main.js validLooseId). */
export function spoilId() {
  const [a, b] = globalThis.crypto.getRandomValues(new Uint32Array(2))
  return `${a.toString(16).padStart(8, '0')}-${b.toString(36)}`
}

/**
 * The valuables among `carried` (packed slots or nulls) that save `doc` (null, a new game) does not give back, as slots. What it
 * gives back is all she carried in it and the spoils it left lying, but for those whose ids are in `lying`, there still.
 */
export function gained(carried, doc, lying) {
  const back = new Map()
  const count = (slot) => { if (leaves(slot)) back.set(sortOf(slot), (back.get(sortOf(slot)) ?? 0) + countOf(slot)) }
  if (doc !== null) {
    for (const slot of [...doc.backpack, ...doc.chest, ...Object.values(doc.held ?? {})]) count(slot)
    for (const [id, slot] of Object.values(doc.lanterns).flat()) if (!lying.has(id)) count(slot)
  }
  const out = []
  for (const slot of carried) {
    if (!leaves(slot)) continue
    const sort = sortOf(slot), n = countOf(slot), kept = Math.min(n, back.get(sort) ?? 0)
    back.set(sort, (back.get(sort) ?? 0) - kept)
    if (n > kept) out.push(stackOf(slot.kind) === 1 ? slot : { ...slot, count: n - kept })
  }
  return out
}
