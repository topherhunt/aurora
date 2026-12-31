// A saved game from an older build brought up to this one, before anything reads it (main.js readSave).
import { hash32 } from '../sim/score.js'
import { PACK_SLOTS, roomFor, stow } from './backpack.js'
import { newMemory } from './dialogue/talk.js'
import { ITEMS, itemSlot, stackOf } from './items.js'
import { LANTERN, UNCUT } from './render/pumpkins.js'
import { skinId, skinOf, speciesOf } from './render/skins.js'
import { CHEST_SLOTS, stowInChest } from './ui/chest-panel.js'
import { MAX_HP } from './vitals.js'
import { parseWreathId } from './wreaths-door.js'

/** Which world a save's places are in. A save of another world keeps what she carries and nothing else. */
export const SAVE_WORLD = 4
/** Which layout of the towns a save's houses, doors and townsfolk are numbered by: raise it when planTowns lays them out anew. */
export const SAVE_TOWNS = 2

/** Whether `doc`'s places are this build's; migrateSave needs the island's spawn for one whose are not. */
export const placed = (doc) => doc.world === SAVE_WORLD && doc.towns === SAVE_TOWNS

/** One slot of an old backpack or hand: a fern is no longer carried, and a jack-o'-lantern from before carving is uncut. */
const slotOf = (slot) => (slot === null || slot.kind === 'fern' ? null : slot.kind === LANTERN && slot.carve === undefined ? { ...slot, carve: UNCUT } : slot)

/** `doc` as this build saves it. `spawn` is the island's (plan.json `spawn`), where a save of another world wakes her; one that is `placed` needs none. */
export function migrateSave(doc, spawn) {
  if (doc.world !== SAVE_WORLD) {
    const held = Object.entries(doc.held ?? {}).map(([key, slot]) => [key, slotOf(slot)]).filter(([, slot]) => slot !== null)
    doc = {
      world: SAVE_WORLD, towns: SAVE_TOWNS, room: 'overworld', x: spawn.x, y: spawn.y, z: spawn.z, rigYaw: spawn.yaw, camYaw: 0, camPitch: 0,
      house: null, castle: null, cave: null, door: null,
      backpack: doc.backpack.map(slotOf), held: Object.fromEntries(held), purse: doc.purse, chest: doc.chest ?? new Array(CHEST_SLOTS).fill(null),
      // Absent, they have a load give her the flare gun and the flint she never had.
      flares: doc.flares === undefined ? undefined : [], flint: doc.flint,
      hp: MAX_HP, loot: [], lasting: [], lanterns: {},
    }
  }
  return skinned(rehived(shelled(counted(wreathed(taled(talked(unrocked(pursed(resettled(doc, spawn))))))))))
}

/** `doc` without what is numbered by an older layout of the towns: hung wreaths, wax in house hearths, and all between her and the townsfolk. One made in a town house wakes at `spawn`. */
function resettled(doc, spawn) {
  if (doc.towns === SAVE_TOWNS) return doc
  const { talk, ...rest } = doc
  const out = { ...rest, towns: SAVE_TOWNS, lasting: doc.lasting.filter(([id]) => !/^(w:|k:t)/.test(id)) }
  if (talk !== undefined) out.talk = talk.people === undefined ? talk : {
    ...talk, quests: [], knows: talk.knows.filter((k) => !/^(fox)?@town/.test(k)), people: Object.fromEntries(Object.entries(talk.people).filter(([id]) => !id.startsWith('town'))),
  }
  return doc.house?.town === undefined ? out : { ...out, house: null, x: spawn.x, y: spawn.y, z: spawn.z, rigYaw: spawn.yaw, camYaw: 0, camPitch: 0 }
}

/** `doc` with the id of its skin on every pet: an older one said only whether it was `plain` or wore what its key draws, and one from before skins said nothing and was plain. */
function skinned(doc) {
  if (doc.pets === undefined) return doc
  const pet = (p) => {
    if (p.skin !== undefined) return p
    const { plain = true, ...rest } = p, species = speciesOf(p.key)
    return { ...rest, skin: skinId(species, plain ? 0 : skinOf(species, p.key)) }
  }
  return { ...doc, pets: Object.fromEntries(Object.entries(doc.pets).map(([room, list]) => [room, list.map(pet)])) }
}

/** `doc` with no rocks in it: an older one could hold the loose stones she once picked up. */
function unrocked(doc) {
  const slot = (s) => (s?.kind === 'rock' ? null : s)
  return {
    ...doc, backpack: doc.backpack.map(slot), chest: doc.chest.map(slot),
    ...(doc.held !== undefined && { held: Object.fromEntries(Object.entries(doc.held).filter(([, s]) => s.kind !== 'rock')) }),
  }
}

/** `doc` with every hive back in its tree. */
const rehived = (doc) => ({ ...doc, lasting: doc.lasting.filter(([id]) => !id.startsWith('h:')) })

/** `doc` with a count of one on every carrot, mushroom and fish from before they stacked. */
function counted(doc) {
  const slot = (s) => (s === null || stackOf(s.kind) === 1 || s.count !== undefined ? s : { ...s, count: 1 })
  return {
    ...doc, backpack: doc.backpack.map(slot), chest: doc.chest.map(slot),
    ...(doc.held !== undefined && { held: Object.fromEntries(Object.entries(doc.held).map(([key, s]) => [key, slot(s)])) }),
  }
}

/** `doc` with every crab's shell as a grey of 0..1: an older one kept a hue turn of up to 0.6 radians either way. */
function shelled(doc) {
  const slot = (s) => {
    if (s === null || s.kind !== 'crab' || s.attrs.aHue === undefined) return s
    const { aHue, ...attrs } = s.attrs
    return { ...s, attrs: { ...attrs, aGrey: [Math.min(1, Math.max(0, (aHue[0] + 0.6) / 1.2))] } }
  }
  return {
    ...doc, backpack: doc.backpack.map(slot), chest: doc.chest.map(slot),
    ...(doc.held !== undefined && { held: Object.fromEntries(Object.entries(doc.held).map(([key, s]) => [key, slot(s)])) }),
  }
}

/** `doc` with a skin on every wreath: one from before they had any gets its by its door, so every save of a room agrees, or by its cell. A hung one's stamp moves on, to win over the room's copy. */
function wreathed(doc) {
  const n = ITEMS.wreath.skins
  const slot = (s, i) => (s === null || s.kind !== 'wreath' || s.attrs.aSkin !== undefined ? s : { ...s, attrs: { aSkin: [i % n] } })
  const entry = ([id, stamp, data]) => {
    if (!id.startsWith('w:') || data === null || data.length !== 1) return [id, stamp, data]
    const [town, door] = parseWreathId(id)
    return [id, stamp + 1, [data[0], hash32(town, door, 0x736b696e) % n]]
  }
  return {
    ...doc, backpack: doc.backpack.map(slot), chest: doc.chest.map(slot), lasting: doc.lasting.map(entry),
    ...(doc.held !== undefined && { held: Object.fromEntries(Object.entries(doc.held).map(([key, s], i) => [key, slot(s, i)])) }),
  }
}

/** `doc` with what she knows from talk as dialogue/game.js saveTalk has it: a save from when only topics were kept has met nobody. */
function talked(doc) {
  if (doc.talk === undefined || doc.talk.people !== undefined) return doc
  return { ...doc, talk: { ...doc.talk, day: 1, knows: newMemory().knows, people: {}, quests: [] } }
}

// What neighbours said you did, in the sentences an older save kept, as the tales of dialogue/book/gossip.js.
const GRUDGE_TALES = [[/walked (right )?in|waiting for/, 'barged'], [/laughed/, 'laughed'], [/called .*(thief|liar|cheat)/, 'accused']]
const DEED_TALES = [[/^opened/, 'opened'], [/^offered|^said yes/, 'offered']]

/** `doc` with everyone's grudges and your deeds as tales. */
function taled(doc) {
  if (doc.talk === undefined) return doc
  const tale = (x, known, rest) => known.find(([re]) => re.test(x.gossip ?? ''))?.[1] ?? rest
  const grudge = (g) => { if (g.tale !== undefined) return g; const { gossip, ...kept } = g; return { ...kept, tale: tale(g, GRUDGE_TALES, 'rude') } }
  const deeds = (list) => [...new Set(list.map((d) => d.tale ?? tale(d, DEED_TALES, 'kind')))].map((t) => ({ tale: t }))
  const people = Object.fromEntries(Object.entries(doc.talk.people).map(([id, p]) => [id, { ...p, grudges: p.grudges.map(grudge), deeds: deeds(p.deeds) }]))
  return { ...doc, talk: { ...doc.talk, people } }
}

/** `doc` with one kind of cell: a backpack of 8 slots, or of 12 beside a `purse` of counts by kind, becomes PACK_SLOTS cells with the purse in stacks. What will not fit goes to the chest. */
function pursed(doc) {
  if (doc.purse === undefined && doc.backpack.length === PACK_SLOTS) return doc
  if (doc.purse === undefined && doc.backpack.length !== 8) throw new Error(`v2: a save with no purse has ${doc.backpack.length} slots, not 8 or ${PACK_SLOTS}`)
  const { purse = {}, ...rest } = doc
  const backpack = [...doc.backpack, ...new Array(PACK_SLOTS - doc.backpack.length).fill(null)], chest = [...doc.chest]
  for (const [kind, n] of Object.entries(purse)) {
    const here = Math.min(n, roomFor(backpack, { kind }))
    if (here > 0) stow(backpack, itemSlot(kind, here))
    if (n > here && !stowInChest(chest, itemSlot(kind, n - here))) throw new Error(`v2: a save with no room for ${n - here} ${kind}`)
  }
  return { ...rest, backpack, chest }
}
