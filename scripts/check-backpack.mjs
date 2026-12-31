// Node-side gates for the backpack's cells: what stacks, what fits and how they sort (src/v2/backpack.js).
//
//   node scripts/check-backpack.mjs

import { Faces, PACK, PACK_SLOTS, countIn, fits, roomFor, sortPack, stow, takeOut } from '../src/v2/backpack.js'
import { ITEMS, itemSlot, stackOf } from '../src/v2/items.js'
import { GEMS, ORES } from '../src/v2/talk/trade.js'
import { gained, spoilId } from '../src/v2/spoils.js'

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
  check(roomFor(c, itemSlot('coin')) === 180 && roomFor(c, itemSlot('ruby')) === 20, 'the room for a kind counts its part stacks and the free cells')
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

{
  const cap = (name, size = 0.2) => ({ kind: 'mushroom', name, variant: 1, size, count: 1 }), carrot = () => ({ kind: 'carrot', name: 'carrot', size: 0.2, count: 1 })
  const c = empty(4), list = () => c.map((s) => (s === null ? '-' : `${s.name}:${s.count}`)).join(' ')
  for (let i = 0; i < 6; i++) stow(c, carrot())
  check(list() === 'carrot:5 carrot:1 - -', 'carrots stack to five, and the sixth opens another cell', list())
  stow(c, cap('porcini')); stow(c, cap('chanterelle')); stow(c, cap('porcini', 0.3))
  check(list() === 'carrot:5 carrot:1 porcini:2 chanterelle:1' && c[2].size === 0.2, 'mushrooms stack by species, taking the look of the first', list())
  check(roomFor(c, cap('porcini')) === 3 && roomFor(c, cap('parasol')) === 0 && !stow(c, cap('parasol')), 'and a third species has no room on the others\' stacks')
  const fish = (name) => ({ kind: 'fish', name, size: 0.3, count: 1 }), f = empty(3)
  for (let i = 0; i < 6; i++) stow(f, fish('perch'))
  stow(f, fish('trout'))
  check(f.map((s) => `${s.name}:${s.count}`).join(' ') === 'perch:5 perch:1 trout:1', 'fish stack to five by species', f.map((s) => `${s?.name}:${s?.count}`).join(' '))
  const faces = new Faces()
  check(faces.of(c[0]) === faces.of(c[1]) && faces.of(c[2]) !== faces.of(c[3]) && faces.of(c[2]).name === 'porcini' && faces.of(null) === null, 'one photograph serves every stack of a sort')
  const lit = (glow) => ({ kind: 'cavecap', name: 'porcini', species: 0, glow, size: 0.3, count: 1 }), d = empty(3)
  for (const g of [null, [0, 1, 0], [0, 1, 0]]) stow(d, lit(g))
  check(d[0].count === 1 && d[1].count === 2 && d[2] === null, 'a glowing cave cap stacks only with caps of its glow')
  let threw = false
  try { stow(empty(), { kind: 'mushroom', count: 1 }) } catch { threw = true }
  check(threw, 'a mushroom of no species throws')
}

{
  const none = new Set(), text = (slots) => slots.map((s) => `${s.kind}:${s.count ?? 1}`).join(' ')
  const doc = { backpack: [itemSlot('coin', 10), null], chest: [itemSlot('ruby', 2)], held: { right: itemSlot('sword') }, lanterns: { overworld: [['00000000-a', itemSlot('ruby', 3), [0, 0, 0, 0, 0, 0, 1]]] } }
  const carried = [itemSlot('coin', 25), itemSlot('ruby', 9), itemSlot('sword'), null, { kind: 'mushroom', name: 'porcini', size: 0.2, count: 3 }]
  check(text(gained(carried, doc, none)) === 'coin:15 ruby:4', 'dying leaves what the save does not give back, counting its pack, chest, hands and the spoils since picked up', text(gained(carried, doc, none)))
  check(text(gained(carried, doc, new Set(['00000000-a']))) === 'coin:15 ruby:7', 'and spoils still lying are not taken for ones she picked up', text(gained(carried, doc, new Set(['00000000-a']))))
  check(text(gained(carried, null, none)) === 'coin:25 ruby:9 sword:1', 'with no save it leaves every valuable, and no food', text(gained(carried, null, none)))
  check(gained([itemSlot('coin', 4)], doc, none).length === 0, 'and nothing when she has less than the save')
  check(Array.from({ length: 200 }, spoilId).every((id) => /^[0-9a-f]{8}-[0-9a-z]{1,8}$/.test(id)), 'a spoil\'s id is one the relay takes')
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
