// Node-side gates for the inns' storage chest (src/v2/ui/chest-panel.js, design/38-town-interiors.md).
//
//   node scripts/check-storage-chest.mjs

import { PACK_SLOTS, countIn } from '../src/v2/backpack.js'
import { itemSlot } from '../src/v2/items.js'
import { CHEST, CHEST_PANEL, CHEST_SLOTS, ChestPanel, chestCells, intoChest, outOfChest, putIn } from '../src/v2/ui/chest-panel.js'

let failures = 0
const check = (ok, what) => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`)
}

const store = () => ({ backpack: new Array(PACK_SLOTS).fill(null), chest: new Array(CHEST_SLOTS).fill(null) })

console.log('Storage chest')
check(CHEST.cols === 6 && CHEST.rows === 8 && CHEST_SLOTS === 48, 'the chest has 6 x 8 = 48 slots')
{
  const s = store(), sword = itemSlot('sword')
  s.backpack[3] = sword
  check(intoChest(s, 3) === 'moved' && s.chest[0] === sword && s.backpack[3] === null, 'a backpack slot moves to the chest\'s first free slot')
  check(outOfChest(s, 0) === 'moved' && s.backpack[0] === sword && s.chest[0] === null, 'a chest slot moves back to the backpack\'s first free slot')
}
{
  const s = store()
  s.backpack[0] = itemSlot('coin', 100)
  s.backpack[1] = itemSlot('coin', 30)
  intoChest(s, 0)
  check(intoChest(s, 1) === 'moved' && s.chest[0].count === 130 && s.chest.filter((c) => c !== null).length === 1, 'stacks of a kind join in one slot of the chest, past what a backpack cell holds')
  check(outOfChest(s, 0) === 'moved' && s.backpack[0].count === 100 && s.backpack[1].count === 30 && s.chest[0] === null, 'and come out into as many backpack cells as they need')
}
{
  const s = store()
  s.backpack.fill(itemSlot('sword'))
  s.backpack[4] = itemSlot('ruby', 15)
  s.chest[2] = itemSlot('ruby', 12)
  check(outOfChest(s, 2) === 'moved' && s.backpack[4].count === 20 && s.chest[2].count === 7, 'with little room, as much of a stack as fits comes out and the rest stays')
  check(outOfChest(s, 2) === 'full' && s.chest[2].count === 7 && countIn(s.backpack, 'ruby') === 20, 'and with none, nothing moves')
}
{
  const s = store()
  s.chest.fill(itemSlot('sword'))
  s.backpack[0] = itemSlot('pickaxe')
  s.backpack[1] = itemSlot('coin', 2)
  check(intoChest(s, 0) === 'full' && s.backpack[0].kind === 'pickaxe', 'a full chest refuses a backpack slot and leaves it where it was')
  check(intoChest(s, 1) === 'full' && s.backpack[1].count === 2, 'a full chest refuses a stack of a new kind')
  s.backpack.fill(itemSlot('pickaxe'))
  check(outOfChest(s, 5) === 'full' && s.chest[5].kind === 'sword', 'a full backpack refuses a chest slot and leaves it in the chest')
  check(outOfChest(store(), 0) === 'empty' && intoChest(store(), 0) === 'empty', 'an empty cell moves nothing')
}
// A hand holding `slot`, as putIn asks of it: its record, and `put` to empty it.
const hand = (slot, stowable = true) => {
  const h = { rec: { ...slot, stowable }, put: () => { h.rec = null; return slot } }
  return h
}
const drop = (s, area, i, h) => putIn(s, area, i, h.rec, h.put)
for (const [area, side] of [['pack', 'backpack'], ['chest', 'chest']]) {
  const where = area === 'pack' ? 'the backpack' : 'the chest'
  {
    const s = store(), sword = itemSlot('sword'), h = hand(sword)
    check(drop(s, area, 7, h) === 'moved' && s[side][7] === sword && h.rec === null, `a held thing goes into the free cell of ${where} she clicks`)
  }
  {
    const s = store(), axe = itemSlot('pickaxe'), sword = itemSlot('sword'), h = hand(sword)
    s[side][0] = axe
    check(drop(s, area, 0, h) === 'moved' && s[side][0] === axe && s[side][1] === sword && h.rec === null, `clicked on a taken cell of ${where}, it goes to the first free one and what was there stays`)
  }
  {
    const s = store(), h = hand(itemSlot('coin', 5))
    s[side][2] = itemSlot('coin', 30)
    check(drop(s, area, 9, h) === 'moved' && s[side][2].count === 35 && s[side][9] === null, `a held fistful joins its stack in ${where}`)
    const t = store()
    check(drop(t, area, 9, hand(itemSlot('coin', 5))) === 'moved' && t[side][9].count === 5, 'and with no stack yet starts one where she clicks')
  }
  {
    const s = store(), h = hand(itemSlot('sword'))
    s[side].fill(itemSlot('pickaxe'))
    check(drop(s, area, 4, h) === 'full' && h.rec !== null && s[side].every((c) => c.kind === 'pickaxe'), `with ${where} full it stays in her hand`)
    const t = store(), big = hand(itemSlot('sword'), false)
    check(drop(t, area, 4, big) === 'big' && big.rec !== null && t[side].every((c) => c === null), `a thing too big to stow stays in her hand, off ${where}`)
  }
}
{
  const panel = Object.assign(Object.create(ChestPanel.prototype), { at: { x: 0, z: 0 }, group: { visible: true } })
  const left = (d, scale = 1) => panel.left({ x: d, y: 1.6, z: 0 }, scale)
  check(CHEST_PANEL.leave === 5 && !left(4.9) && left(5.1) && left(0.6, 0.1), 'she has left the chest once she is more than 5 m from it, at her scale')
  panel.group.visible = false
  check(!left(9), 'and a shut panel is not shut again')
}
{
  const { cells, w, h } = chestCells()
  check(new Set(cells.filter((c) => c.area !== 'close').map((c) => c.side)).size === 1, 'the cells of both sides are one size')
  const overlap = cells.some((a, i) => cells.some((b, j) => i < j && Math.abs(a.x - b.x) < (a.side + b.side) / 2 && Math.abs(a.y - b.y) < (a.side + b.side) / 2))
  const inside = cells.every((c) => c.x - c.side / 2 >= 0 && c.x + c.side / 2 <= w && c.y - c.side / 2 >= 0 && c.y + c.side / 2 <= h)
  const n = (a) => cells.filter((c) => c.area === a).length
  check(!overlap && inside, `the panel's ${cells.length} cells lie apart and on its ${w.toFixed(2)} x ${h.toFixed(2)} m`)
  check(n('pack') === PACK_SLOTS && n('chest') === CHEST_SLOTS && n('close') === 1, 'the panel shows every backpack cell, every chest slot and a close button')
  const right = Math.min(...cells.filter((c) => c.area === 'chest').map((c) => c.x - c.side / 2))
  check(cells.filter((c) => c.area === 'pack').every((c) => c.x + c.side / 2 < right), 'what she carries is on the left, the chest on the right')
}

console.log(failures === 0 ? '\nall ok' : `\n${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
