// An older build's saved game brought up to this one (src/v2/saves.js): a save of the old world keeps what she carries and wakes her at the island's start.
import { readFileSync } from 'node:fs'
import { PACK_SLOTS, countIn } from '../src/v2/backpack.js'
import { ITEMS, itemSlot } from '../src/v2/items.js'
import { LANTERN, UNCUT } from '../src/v2/render/pumpkins.js'
import { skinOf } from '../src/v2/render/skins.js'
import { SAVE_WORLD, migrateSave } from '../src/v2/saves.js'
import { CHEST_SLOTS } from '../src/v2/ui/chest-panel.js'
import { MAX_HP } from '../src/v2/vitals.js'

let failures = 0
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures++ }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const { spawn } = JSON.parse(readFileSync(new URL('../public/world-v4/plan.json', import.meta.url), 'utf8'))
const flint = { kind: 'flint', n: 1 }, sword = { kind: 'sword', n: 1 }, fern = { kind: 'fern', n: 1 }
const old = {
  x: 912, y: 84, z: -2520, rigYaw: 1, camYaw: 0.2, camPitch: 0.1, room: 'leafkin', door: { key: 'hollow:1:2', x: 1, y: 2, z: 3 },
  house: { town: 4, at: [0, 0, 0] }, castle: { site: '3,-2', at: [0, 0, 0] }, cave: { sys: 7, door: 0, at: [0, 0, 0] },
  backpack: [flint, null, fern, { kind: LANTERN }, ...new Array(8).fill(null)], held: { right: sword, left: fern }, purse: { coin: 137, ruby: 3, jade: 0 },
  chest: [sword, ...new Array(CHEST_SLOTS - 1).fill(null)], flares: [['f1', 0, 0, 0]], flint: true, hp: 12, hour: 3, size: 2,
  loot: [['r1', [0]]], lasting: [['t', 1]], lanterns: { overworld: [['l', {}, [0, 0, 0, 0, 0, 0, 1]]] }, pets: { overworld: [1] }, chalk: { a: 1 }, drumsStilled: ['3,4'], trust: {}, talk: { topics: ['x'] },
}
const now = migrateSave(structuredClone(old), spawn)

console.log('a save of the old world')
check(now.world === SAVE_WORLD && now.x === spawn.x && now.z === spawn.z && now.rigYaw === spawn.yaw && now.room === 'overworld', `wakes her at the island's start, ${spawn.x}, ${spawn.z}`)
check([now.house, now.castle, now.cave, now.door].every((v) => v === null), 'indoors nowhere')
check(now.backpack[0].kind === 'flint' && same(now.backpack[3], { kind: LANTERN, carve: UNCUT }) && countIn(now.backpack, 'fern') === 0 && now.backpack.length === PACK_SLOTS, 'with her backpack, in the grid of today')
check(same(now.held, { right: sword }), 'and what her hands held')
check(countIn(now.backpack, 'coin') === 137 && now.backpack.filter((s) => s?.kind === 'coin').every((s) => s.count <= 100) && countIn(now.backpack, 'ruby') === 3 && countIn(now.backpack, 'jade') === 0 && !('purse' in now), 'and her purse, poured into stacks')
check(same(now.chest, old.chest), 'and her chest')
check(now.hp === MAX_HP, 'at full health')
check([now.loot, now.lasting, now.flares].every((v) => v.length === 0) && same(now.lanterns, {}) && !['pets', 'chalk', 'drumsStilled', 'trust', 'talk', 'size', 'hour'].some((k) => k in now), 'and nothing of the places she had been')

console.log('a save from before the towns were laid out anew')
const mate = { met: true, regard: 2, grudges: [], deeds: [] }
const moved = { ...now, towns: undefined, x: 5, y: 6, z: 7, house: { town: { t: 3, i: 10 }, at: [0, 0, 0] }, lasting: [['w:3.10', 5, [1, 2]], ['k:t3.10', 5, [0]], ['k:c12.0', 5, [0]], ['t:1_2', 5, [1]]],
  talk: { topics: ['x'], day: 4, knows: ['caves', '@town3:1', 'fox@town3:1', '@castle:9:0:1'], people: { 'town3:1': mate, 'castle:9:0:1': mate }, quests: [{ quest: { id: 'msg:town3:1' }, state: 'found' }] } }
const anew = migrateSave(structuredClone(moved), spawn)
check(anew.house === null && anew.x === spawn.x && anew.y === spawn.y && anew.z === spawn.z && anew.rigYaw === spawn.yaw, "made in a town house, wakes her at the island's start")
check(same(anew.lasting.map(([id]) => id), ['k:c12.0', 't:1_2']), 'loses the hung wreaths and the hearth wax, and no other lasting thing')
check(same(anew.talk, { topics: ['x'], day: 4, knows: ['caves', '@castle:9:0:1'], people: { 'castle:9:0:1': mate }, quests: [] }), 'and what the townsfolk made of her, but not the castle folk')
check(same(anew.backpack, now.backpack) && same(anew.chest, now.chest) && same(anew.held, now.held), 'and keeps all she carries')
const hut = migrateSave({ ...structuredClone(moved), house: { k: 2, at: [0, 0, 0] } }, spawn)
check(hut.house.k === 2 && hut.x === 5 && hut.z === 7, "one made in a leafkin's house stays there")
check(same(migrateSave(structuredClone(anew), null), anew), 'and migrated again nothing moves')

console.log('older saves still')
const eight = migrateSave({ ...structuredClone(old), purse: undefined, backpack: old.backpack.slice(0, 8), chest: undefined, flares: undefined }, spawn)
check(eight.backpack.length === PACK_SLOTS && !('purse' in eight) && eight.chest.length === CHEST_SLOTS && eight.flares === undefined, 'one from before the purse gains the rest of the grid, a chest and the flare gun')
const rich = migrateSave({ ...structuredClone(old), backpack: new Array(12).fill(sword), purse: { coin: 1000 } }, spawn)
check(countIn(rich.backpack, 'coin') === 800 && rich.chest[1].kind === 'coin' && rich.chest[1].count === 200, 'and coins past the free cells wait in her chest')
let threw = false
try { migrateSave({ ...structuredClone(old), purse: undefined }, spawn) } catch { threw = true }
check(threw, 'one with no purse and twelve slots throws')

console.log('a save of the island')
const here = { ...now, x: 10, z: 20, hp: 5, loot: [['r1', [0]]], room: 'leafkin' }
check(same(migrateSave(structuredClone(here), null), { ...here }), 'comes back as it was')

const foods = { ...here, backpack: here.backpack.with(5, { kind: 'carrot', name: 'carrot' }).with(6, { kind: 'mushroom', name: 'porcini' }).with(7, { kind: 'fish', name: 'perch' }), held: { right: { kind: 'mushroom', name: 'chanterelle' }, left: sword }, chest: here.chest.with(2, { kind: 'carrot', name: 'carrot' }) }
const larder = migrateSave(structuredClone(foods), null)
check([larder.backpack[5], larder.backpack[6], larder.backpack[7], larder.held.right, larder.chest[2]].every((s) => s.count === 1) && same(larder.held.left, sword) && same(migrateSave(structuredClone(larder), null), larder), 'carrots, mushrooms and fish from before they stacked each count one')

const met = migrateSave({ ...structuredClone(here), talk: { topics: ['x'] } }, null).talk
check(same(met, { topics: ['x'], day: 1, knows: ['striders', 'caves', 'yule'], people: {}, quests: [] }) && same(migrateSave({ ...structuredClone(here), talk: met }, null).talk, met), "and one that kept only leafkin's topics has met nobody")

const spoken = { ...met, people: { 't0:1': { regard: -2, deeds: [{ text: 'x', gossip: 'offered to fetch us a Yule tree' }, { text: 'y', gossip: "offered to find {me}'s key" }, { text: 'z', gossip: 'opened one of the wards' }], grudges: ['walked right into {me.his} house', 'laughed at {me}', 'called {me} a liar', 'called {me} a poor thing', null].map((gossip) => ({ text: 'You did.', gossip, sorry: 's', day: 1 })) } } }
const tales = migrateSave({ ...structuredClone(here), talk: spoken }, null)
check(same(tales.talk.people['t0:1'].grudges, ['barged', 'laughed', 'accused', 'rude', 'rude'].map((tale) => ({ text: 'You did.', sorry: 's', day: 1, tale }))) && same(tales.talk.people['t0:1'].deeds, [{ tale: 'offered' }, { tale: 'opened' }]), 'what neighbours said of her in sentences becomes tales they can tell')
check(same(migrateSave(structuredClone(tales), null).talk, tales.talk), 'and migrated again it stays')

const bare = { kind: 'wreath', n: 1, attrs: {} }, worn = { ...bare, attrs: { aSkin: [6] } }, skinIn = (s) => s.attrs.aSkin[0]
const wreathy = { ...here, backpack: here.backpack.with(5, bare).with(6, worn), held: { right: sword, left: bare }, chest: here.chest.with(2, bare), lasting: [['w:3.12', 500, [2]], ['w:3.13', 500, [1, 8]], ['w:3.14', 500, null], ['k:a', 500, [1]]] }
const hung = migrateSave(structuredClone(wreathy), null)
check([hung.backpack[5], hung.held.left, hung.chest[2]].every((s) => Number.isInteger(skinIn(s)) && skinIn(s) < ITEMS.wreath.skins) && skinIn(hung.backpack[6]) === 6, 'her wreaths from before they had skins each get one, and one with a skin keeps it')
check(hung.lasting[0][1] === 501 && hung.lasting[0][2][0] === 2 && hung.lasting[0][2][1] < ITEMS.wreath.skins && same(hung.lasting.slice(1), wreathy.lasting.slice(1)), "a hung one's is newer than the room's copy, and no other entry changes")
const oldCrab = { kind: 'crab', size: 0.3, attrs: { aAnim: [0, 0, 0, 0], aHue: [-0.6] } }, newCrab = { ...oldCrab, attrs: { aAnim: [0, 0, 0, 0], aGrey: [0.4] } }
const crabby = migrateSave(structuredClone({ ...here, backpack: here.backpack.with(5, oldCrab).with(6, newCrab), held: { right: sword, left: oldCrab }, chest: here.chest.with(2, oldCrab) }), null)
check([crabby.backpack[5], crabby.held.left, crabby.chest[2]].every((s) => same(s.attrs, { aAnim: [0, 0, 0, 0], aGrey: [0] })) && same(crabby.backpack[6], newCrab), "her crabs' old hue turns become shell greys, and one with a grey keeps it")
check(same(migrateSave(structuredClone(hung), null), hung), 'and migrated again nothing moves')

const stone = { kind: 'rock', size: 0.3, scale: [1, 1, 1], attrs: {} }
const stony = migrateSave(structuredClone({ ...here, backpack: here.backpack.with(5, stone), held: { right: sword, left: stone }, chest: here.chest.with(2, stone) }), null)
check(stony.backpack[5] === null && stony.chest[2] === null && !('left' in stony.held) && same(stony.held.right, sword), 'rocks she carried in an older save are gone from her backpack, chest and hands, and her sword is not')

const robbed = { ...here, lasting: [['h:a_b', 500, ['empty', 1, 'me']], ['k:a', 500, [1]], ['h:c_d', 500, ['gone', 0, 'me']]] }
check(same(migrateSave(structuredClone(robbed), null).lasting, [['k:a', 500, [1]]]), 'a hive knocked down in an older save hangs again')

const deer = Array.from({ length: 200 }, (_, i) => `st:${i},-3:0`), red = deer.find((k) => skinOf('stag', k) === 1), dull = deer.find((k) => skinOf('stag', k) === 0)
const herd = { ...here, pets: { overworld: [{ key: red, meals: 2, plain: false }, { key: red, meals: 0, plain: true }, { key: dull, meals: 0, plain: false }], 'village:1': [{ key: red, meals: 0 }] } }
const skinned = migrateSave(structuredClone(herd), null)
check(same(skinned.pets.overworld, [{ key: red, meals: 2, skin: 'red-nose' }, { key: red, meals: 0, skin: 'plain' }, { key: dull, meals: 0, skin: 'plain' }]), 'a pet saved as plain or not gets the skin it wore by name')
check(same(skinned.pets['village:1'], [{ key: red, meals: 0, skin: 'plain' }]), 'and one from before there were skins is plain')
check(same(migrateSave(structuredClone(skinned), null), skinned), 'and migrated again nothing moves')

if (failures) throw new Error(`check-saves: ${failures} failure${failures === 1 ? '' : 's'}`)
