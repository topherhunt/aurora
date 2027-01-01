// Node-side gates for pressing and holding the backpack's stacks (src/v2/ui/fistful.js).
//
//   node scripts/check-fistful.mjs

import { countIn, stow } from '../src/v2/backpack.js'
import { itemSlot } from '../src/v2/items.js'
import { FIST, Fistful } from '../src/v2/ui/fistful.js'

let failures = 0
const check = (ok, what, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` -- ${detail}` : ''}`)
}

const DT = 1 / 72
/** The backpack's `cells` and one hand, as main.js keeps them. */
function build(cells) {
  const w = { cells, held: null }
  w.count = (kind) => countIn(cells, kind)
  w.fist = new Fistful({
    take(key, i) {
      const s = cells[i]
      if (s === null) return false
      w.held = { kind: s.kind, n: w.held !== null && w.held.kind === s.kind ? w.held.n + 1 : 1 }
      if (s.count === 1) cells[i] = null
      else s.count--
      return true
    },
    stow() { stow(cells, itemSlot(w.held.kind, w.held.n)); w.held = null },
  })
  w.press = (i) => w.fist.press('right', i, w.held === null ? null : w.held.kind, cells[i] === null ? null : cells[i].kind)
  w.run = (s, down, i) => { for (let t = 0; t < s - 1e-9; t += DT) w.fist.step(DT, down, i) }
  w.click = (i) => { w.press(i); w.run(0.1, true, i); w.run(DT, false, i) }
  return w
}
const COIN = 0, RUBY = 1, FREE = 2
const bag = (coins, rubies) => [itemSlot('coin', coins), itemSlot('ruby', rubies), null]

console.log('Fistful')
{
  const w = build(bag(20, 3))
  w.click(COIN)
  check(w.held.n === 1 && w.count('coin') === 19, 'a click with an empty hand takes one')
  w.click(RUBY)
  check(w.held === null && w.count('coin') === 20 && w.count('ruby') === 3, 'a click on another kind\'s stack puts the coins back on their own, and takes no ruby')
  w.click(COIN)
  w.click(COIN)
  check(w.held === null && w.count('coin') === 20, 'and so does a click on the coins\' own')
}
{
  const w = build(bag(50, 1))
  w.press(COIN)
  w.run(FIST.holdS + 2 + DT, true, COIN)
  check(w.held.n >= 11 && w.held.n <= 12, 'held down, it takes five a second', `${w.held.n} in ${(FIST.holdS + 2).toFixed(2)} s`)
  const n = w.held.n
  w.run(1, false, COIN)
  check(w.held.n === n, 'and stops at the release, keeping what it took')
  w.press(COIN)
  w.run(FIST.holdS + 0.5, true, COIN)
  w.run(DT, false, COIN)
  check(w.held !== null && w.held.n > n, 'a hold on the same stack adds to the fistful rather than putting it back', `${w.held.n}`)
  w.click(FREE)
  check(w.held === null && w.count('coin') === 50, 'a fistful goes back by way of an empty cell too')
}
{
  const w = build(bag(200, 1))
  w.press(COIN)
  w.run(FIST.holdS + FIST.evenS + 4.5, true, COIN)
  check(w.held.n >= 100 && w.held.n + w.count('coin') === 200, 'held on past two seconds it quickens, so a hundred take under seven', `${w.held.n} in ${(FIST.holdS + FIST.evenS + 4.5).toFixed(2)} s`)
  w.run(4, true, COIN)
  check(w.held.n === 200 && w.cells[COIN] === null, 'and stops at the last of them however fast it goes', `${w.held.n}`)
}
{
  const w = build(bag(3, 2))
  w.press(COIN)
  w.run(3, true, COIN)
  check(w.held.n === 3 && w.count('coin') === 0 && w.cells[COIN] === null, 'a hold takes no more than there are, and leaves the cell free')
  w.click(COIN)
  check(w.held === null && w.count('coin') === 3, 'and the fistful that emptied its cell goes back by it')
  w.press(COIN)
  w.run(0.1, true, COIN)
  w.run(2, true, RUBY)
  check(w.held.kind === 'coin' && w.held.n === 1 && w.count('ruby') === 2, 'a hold that slides off its cell takes nothing from the next')
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
