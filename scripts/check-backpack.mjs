// Node-side gates for the backpack's cells: what stacks, what fits and how they sort (src/v2/backpack.js).
//
//   node scripts/check-backpack.mjs

import { PACK, PACK_SLOTS, countIn, fits, roomFor, sortPack, stow, takeOut } from '../src/v2/backpack.js'
import { ITEMS, itemSlot, stackOf } from '../src/v2/items.js'
import { GEMS, ORES } from '../src/v2/talk/trade.js'

let failures = 0
const check = (ok, what, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` -- ${detail}` : ''}`)
}
const empty = (n = PACK_SLOTS) => new Array(n).fill(null)
const show = (cells) => cells.map((s) => (s === null ? '-' : stackOf(s.kind) > 1 ? `${s.kind}:${s.count}` : s.kind)).join(' ')

console.log('Backpack')
check(PACK.cols === 5 && PACK.rows === 4 && PACK_SLOTS === 20, 'it is five cells by four')
check(stackOf('coin') === 100 && GEMS.every((k) => stackOf(k) === 20), 'coins stack to 100 a cell and gems to 20')
check(ORES.every((k) => stackOf(k) === 1) && ['sword', 'shield', 'pickaxe', 'egg'].every((k) => stackOf(k) === 1), 'ores, tools and eggs do not stack')

{
  const c = empty(3)
  stow(c, itemSlot('coin', 90))
  check(stow(c, itemSlot('coin', 30)) && show(c) === 'coin:100 coin:20 -', 'coins top up their stack before they open another cell', show(c))
  check(roomFor(c, 'coin') === 180 && roomFor(c, 'ruby') === 20, 'the room for a kind counts its part stacks and the free cells')
  const was = show(c)
  check(!stow(c, itemSlot('coin', 181)) && show(c) === was, 'a stack that does not all fit is refused whole')
  const sword = itemSlot('sword')
  check(stow(c, sword) && c[2] === sword && !stow(c, itemSlot('pickaxe')), 'a tool takes a cell of its own, and a full pack refuses another')
  check(takeOut(c, 'coin', 30) === 30 && show(c) === 'coin:90 - sword', 'coins come out of the last stack first, and an emptied cell is free', show(c))
  check(takeOut(c, 'coin', 500) === 90 && countIn(c, 'coin') === 0, 'no more come out than there are')
}
{
  const c = empty(2)
  stow(c, itemSlot('coin', 60))
  stow(c, itemSlot('bog-iron'))
  const was = show(c)
  check(!fits(c, { coin: 50 }, { sword: 1 }) && fits(c, { coin: 60 }, { sword: 1 }) && fits(c, { 'bog-iron': 1 }, { sword: 1 }), 'a purchase fits when what she pays empties a cell for it')
  check(fits(c, {}, { coin: 40 }) && !fits(c, {}, { coin: 41 }) && show(c) === was, 'coins fit up to the stack\'s cap, and asking changes nothing')
}
{
  const c = empty(), ore = itemSlot(ORES[0]), sword = itemSlot('sword'), knife = itemSlot('knife')
  c[0] = ore; c[3] = sword; c[4] = itemSlot('ruby', 15); c[7] = itemSlot('coin', 70); c[9] = knife; c[12] = itemSlot('ruby', 10); c[19] = itemSlot('coin', 50)
  sortPack(c)
  check(show(c.slice(0, 4)) === 'coin:100 coin:20 ruby:20 ruby:5', 'sorted, coins come first and gems next, part stacks joined', show(c))
  check(c[4] === knife && c[5] === sword && c[6] === ore && c.slice(7).every((s) => s === null), 'then the rest from the smallest up, with ore last and the free cells after it', show(c))
  const was = show(c)
  sortPack(c)
  check(show(c) === was, 'sorting again changes nothing')
}
{
  const kinds = Object.keys(ITEMS).slice(0, PACK_SLOTS), c = kinds.map((k) => itemSlot(k)).reverse()
  while (c.length < PACK_SLOTS) c.push(null)
  sortPack(c)
  const middle = c.filter((s) => s !== null && s.kind !== 'coin' && !GEMS.includes(s.kind) && !ORES.includes(s.kind))
  check(kinds.every((k) => countIn(c, k) === 1), 'one of everything survives the sort')
  check(middle.every((s, i) => i === 0 || middle[i - 1].size <= s.size), 'and what is neither money nor ore runs from the smallest to the largest', show(c))
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
