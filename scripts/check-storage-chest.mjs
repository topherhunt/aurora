// Node-side gates for the inns' storage chest (src/v2/ui/chest-panel.js, design/38-town-interiors.md).
//
//   node scripts/check-storage-chest.mjs

import { CHEST, CHEST_SLOTS, chestCells, intoChest, outOfChest } from '../src/v2/ui/chest-panel.js'
import { SMALL } from '../src/v2/items.js'

let failures = 0
const check = (ok, what) => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`)
}

const store = () => ({
  backpack: new Array(12).fill(null),
  purse: Object.fromEntries(SMALL.map((k) => [k, 0])),
  chest: new Array(CHEST_SLOTS).fill(null),
  small: SMALL,
  slot: (kind, count) => ({ kind, ...(SMALL.includes(kind) ? { count } : {}) }),
})
const coin = SMALL[0]

console.log('Storage chest')
check(CHEST.cols === 6 && CHEST.rows === 8 && CHEST_SLOTS === 48, 'the chest has 6 x 8 = 48 slots')
{
  const s = store(), sword = { kind: 'sword' }
  s.backpack[3] = sword
  check(intoChest(s, { area: 'pack', i: 3 }) === 'moved' && s.chest[0] === sword && s.backpack[3] === null, 'a backpack slot moves to the chest\'s first free slot')
  check(outOfChest(s, 0) === 'moved' && s.backpack[0] === sword && s.chest[0] === null, 'a chest slot moves back to the backpack\'s first free slot')
}
{
  const s = store()
  s.purse[coin] = 7
  check(intoChest(s, { area: 'purse', kind: coin }) === 'moved' && s.purse[coin] === 0 && s.chest[0].kind === coin && s.chest[0].count === 7, 'the purse\'s whole count of a kind goes into the chest as one stack')
  s.purse[coin] = 5
  intoChest(s, { area: 'purse', kind: coin })
  check(s.chest[0].count === 12 && s.chest.filter((c) => c !== null).length === 1, 'more of a kind joins its stack in the chest')
  check(outOfChest(s, 0) === 'moved' && s.purse[coin] === 12 && s.chest[0] === null, 'a stack comes out into the purse')
}
{
  const s = store()
  s.chest.fill({ kind: 'sword' })
  s.backpack[0] = { kind: 'axe' }
  s.purse[coin] = 2
  check(intoChest(s, { area: 'pack', i: 0 }) === 'full' && s.backpack[0].kind === 'axe', 'a full chest refuses a backpack slot and leaves it where it was')
  check(intoChest(s, { area: 'purse', kind: coin }) === 'full' && s.purse[coin] === 2, 'a full chest refuses a new kind from the purse')
  s.backpack.fill({ kind: 'axe' })
  check(outOfChest(s, 5) === 'full' && s.chest[5].kind === 'sword', 'a full backpack refuses a chest slot and leaves it in the chest')
  check(outOfChest(store(), 0) === 'empty' && intoChest(store(), { area: 'purse', kind: coin }) === 'empty', 'an empty cell moves nothing')
}
{
  const { cells, w, h } = chestCells(SMALL, 12, 4)
  const overlap = cells.some((a, i) => cells.some((b, j) => i < j && Math.abs(a.x - b.x) < (a.side + b.side) / 2 && Math.abs(a.y - b.y) < (a.side + b.side) / 2))
  const inside = cells.every((c) => c.x - c.side / 2 >= 0 && c.x + c.side / 2 <= w && c.y - c.side / 2 >= 0 && c.y + c.side / 2 <= h)
  const n = (a) => cells.filter((c) => c.area === a).length
  check(!overlap && inside, `the panel's ${cells.length} cells lie apart and on its ${w.toFixed(2)} x ${h.toFixed(2)} m`)
  check(n('purse') === SMALL.length && n('pack') === 12 && n('chest') === CHEST_SLOTS && n('close') === 1, 'the panel shows the purse, the backpack, every chest slot and a close button')
  const right = Math.min(...cells.filter((c) => c.area === 'chest').map((c) => c.x - c.side / 2))
  check(cells.filter((c) => c.area === 'pack' || c.area === 'purse').every((c) => c.x + c.side / 2 < right), 'what she carries is on the left, the chest on the right')
}

console.log(failures === 0 ? '\nall ok' : `\n${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
