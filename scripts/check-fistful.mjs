// Node-side gates for pressing and holding the purse's brown cells (src/v2/ui/fistful.js).
//
//   node scripts/check-fistful.mjs

import { FIST, Fistful } from '../src/v2/ui/fistful.js'

let failures = 0
const check = (ok, what, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` -- ${detail}` : ''}`)
}

const DT = 1 / 72
/** A purse and one hand, as main.js keeps them. */
function build(purse, held = null) {
  const w = { purse, held }
  w.fist = new Fistful({
    take(key, kind) {
      if (purse[kind] === 0) return false
      purse[kind]--
      w.held = { kind, n: w.held !== null && w.held.kind === kind ? w.held.n + 1 : 1 }
      return true
    },
    stow() { purse[w.held.kind] += w.held.n; w.held = null },
  })
  w.press = (kind) => w.fist.press('right', kind, w.held === null ? null : w.held.kind, purse[kind])
  w.run = (s, down, kind) => { for (let t = 0; t < s - 1e-9; t += DT) w.fist.step(DT, down, kind) }
  w.click = (kind) => { w.press(kind); w.run(0.1, true, kind); w.run(DT, false, kind) }
  return w
}

console.log('Fistful')
{
  const w = build({ coin: 20, ruby: 3 })
  w.click('coin')
  check(w.held.n === 1 && w.purse.coin === 19, 'a click with an empty hand takes one')
  w.click('ruby')
  check(w.held === null && w.purse.coin === 20 && w.purse.ruby === 3, 'a click on another kind\'s cell puts the coins back in their own, and takes no ruby')
  w.click('coin')
  w.click('coin')
  check(w.held === null && w.purse.coin === 20, 'and so does a click on the coins\' own')
}
{
  const w = build({ coin: 50, ruby: 0 })
  w.press('coin')
  w.run(FIST.holdS + 2 + DT, true, 'coin')
  check(w.held.n >= 11 && w.held.n <= 12, 'held down, it takes five a second', `${w.held.n} in ${(FIST.holdS + 2).toFixed(2)} s`)
  const n = w.held.n
  w.run(1, false, 'coin')
  check(w.held.n === n, 'and stops at the release, keeping what it took')
  w.press('coin')
  w.run(FIST.holdS + 0.5, true, 'coin')
  w.run(DT, false, 'coin')
  check(w.held !== null && w.held.n > n, 'a hold on the same cell adds to the fistful rather than putting it back', `${w.held.n}`)
  w.click('ruby')
  check(w.held === null && w.purse.coin === 50, 'a fistful goes back by way of an empty cell too')
}
{
  const w = build({ coin: 3, ruby: 2 })
  w.press('coin')
  w.run(3, true, 'coin')
  check(w.held.n === 3 && w.purse.coin === 0, 'a hold takes no more than there are')
  w.click('coin')
  check(w.held === null && w.purse.coin === 3, 'and the fistful that emptied its cell goes back to it')
  w.press('coin')
  w.run(0.1, true, 'coin')
  w.run(2, true, 'ruby')
  check(w.held.kind === 'coin' && w.held.n === 1 && w.purse.ruby === 2, 'a hold that slides off its cell takes nothing from the next')
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
