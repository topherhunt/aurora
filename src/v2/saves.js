// A saved game from an older build brought up to this one, before anything reads it (main.js readSave).
import { SMALL } from './items.js'
import { LANTERN, UNCUT } from './render/pumpkins.js'
import { CHEST_SLOTS } from './ui/chest-panel.js'
import { MAX_HP } from './vitals.js'

/** Which world a save's places are in. A save of another world keeps what she carries and nothing else. */
export const SAVE_WORLD = 4

/** One slot of an old backpack or hand: a fern is no longer carried, and a jack-o'-lantern from before carving is uncut. */
const slotOf = (slot) => (slot === null || slot.kind === 'fern' ? null : slot.kind === LANTERN && slot.carve === undefined ? { ...slot, carve: UNCUT } : slot)

/** `doc` as this build saves it. `spawn` is the island's (plan.json `spawn`), where a save of another world wakes her; a save of this one needs none. */
export function migrateSave(doc, spawn) {
  if (doc.world !== SAVE_WORLD) {
    // The purse came with four more slots.
    if (doc.purse === undefined && doc.backpack.length !== 8) throw new Error(`v2: a save with no purse has ${doc.backpack.length} slots, not 8`)
    const backpack = doc.purse === undefined ? [...doc.backpack, null, null, null, null] : doc.backpack
    const held = Object.entries(doc.held ?? {}).map(([key, slot]) => [key, slotOf(slot)]).filter(([, slot]) => slot !== null)
    doc = {
      world: SAVE_WORLD, room: 'overworld', x: spawn.x, y: spawn.y, z: spawn.z, rigYaw: spawn.yaw, camYaw: 0, camPitch: 0,
      house: null, castle: null, cave: null, door: null,
      backpack: backpack.map(slotOf), held: Object.fromEntries(held), purse: doc.purse, chest: doc.chest ?? new Array(CHEST_SLOTS).fill(null),
      // Absent, they have a load give her the flare gun and the flint she never had.
      flares: doc.flares === undefined ? undefined : [], flint: doc.flint,
      hp: MAX_HP, loot: [], lasting: [], lanterns: {},
    }
  }
  // A small kind the purse did not yet know counts none.
  return { ...doc, purse: { ...Object.fromEntries(SMALL.map((k) => [k, 0])), ...doc.purse } }
}
