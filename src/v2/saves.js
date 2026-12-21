// A saved game from an older build brought up to this one, before anything reads it (main.js readSave).
import { PACK_SLOTS, roomFor, stow } from './backpack.js'
import { newMemory } from './dialogue/talk.js'
import { itemSlot } from './items.js'
import { LANTERN, UNCUT } from './render/pumpkins.js'
import { CHEST_SLOTS, stowInChest } from './ui/chest-panel.js'
import { MAX_HP } from './vitals.js'

/** Which world a save's places are in. A save of another world keeps what she carries and nothing else. */
export const SAVE_WORLD = 4

/** One slot of an old backpack or hand: a fern is no longer carried, and a jack-o'-lantern from before carving is uncut. */
const slotOf = (slot) => (slot === null || slot.kind === 'fern' ? null : slot.kind === LANTERN && slot.carve === undefined ? { ...slot, carve: UNCUT } : slot)

/** `doc` as this build saves it. `spawn` is the island's (plan.json `spawn`), where a save of another world wakes her; a save of this one needs none. */
export function migrateSave(doc, spawn) {
  if (doc.world !== SAVE_WORLD) {
    const held = Object.entries(doc.held ?? {}).map(([key, slot]) => [key, slotOf(slot)]).filter(([, slot]) => slot !== null)
    doc = {
      world: SAVE_WORLD, room: 'overworld', x: spawn.x, y: spawn.y, z: spawn.z, rigYaw: spawn.yaw, camYaw: 0, camPitch: 0,
      house: null, castle: null, cave: null, door: null,
      backpack: doc.backpack.map(slotOf), held: Object.fromEntries(held), purse: doc.purse, chest: doc.chest ?? new Array(CHEST_SLOTS).fill(null),
      // Absent, they have a load give her the flare gun and the flint she never had.
      flares: doc.flares === undefined ? undefined : [], flint: doc.flint,
      hp: MAX_HP, loot: [], lasting: [], lanterns: {},
    }
  }
  return talked(pursed(doc))
}

/** `doc` with what she knows from talk as dialogue/game.js saveTalk has it: a save from when only topics were kept has met nobody. */
function talked(doc) {
  if (doc.talk === undefined || doc.talk.people !== undefined) return doc
  return { ...doc, talk: { ...doc.talk, day: 1, knows: newMemory().knows, people: {}, quests: [] } }
}

/** `doc` with one kind of cell: a backpack of 8 slots, or of 12 beside a `purse` of counts by kind, becomes PACK_SLOTS cells with the purse in stacks. What will not fit goes to the chest. */
function pursed(doc) {
  if (doc.purse === undefined && doc.backpack.length === PACK_SLOTS) return doc
  if (doc.purse === undefined && doc.backpack.length !== 8) throw new Error(`v2: a save with no purse has ${doc.backpack.length} slots, not 8 or ${PACK_SLOTS}`)
  const { purse = {}, ...rest } = doc
  const backpack = [...doc.backpack, ...new Array(PACK_SLOTS - doc.backpack.length).fill(null)], chest = [...doc.chest]
  for (const [kind, n] of Object.entries(purse)) {
    const here = Math.min(n, roomFor(backpack, kind))
    if (here > 0) stow(backpack, itemSlot(kind, here))
    if (n > here && !stowInChest(chest, itemSlot(kind, n - here))) throw new Error(`v2: a save with no room for ${n - here} ${kind}`)
  }
  return { ...rest, backpack, chest }
}
