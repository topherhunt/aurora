// Node-side gates for the shared tile-build budget (src/v2/build-budget.js).
//
//   node scripts/check-build-budget.mjs

import { BuildScheduler } from '../src/v2/build-budget.js'
import { TileQueue, WALK_M, walkTiles } from '../src/v2/render/critters.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

const layer = () => {
  const l = { tile: 10, queue: [{ tx: 0, tz: 0 }], grown: 0 }
  l._growTile = () => { l.grown++ }
  return l
}

{
  // A room swap: main.js's disposeRoom clears the scheduler, and buildRoom adds the next room's layers under the same names.
  const s = new BuildScheduler(4)
  const spent = s.spent
  const old = layer()
  s.add(old, undefined, { name: 'trees' })
  let threw = null
  try { s.add(layer(), undefined, { name: 'trees' }) } catch (e) { threw = e }
  check(threw !== null, 'a second source under a name already taken throws')
  s.clear()
  const next = layer()
  threw = null
  try { s.add(next, undefined, { name: 'trees' }) } catch (e) { threw = e }
  check(threw === null, 'after clear, the next room adds its layers under the same names', threw?.message ?? '')
  old.queue.push({ tx: 0, tz: 0 })
  s.run(0, 0)
  check(old.grown === 0 && next.grown === 1, 'a cleared layer is never grown again; the new one is', `old ${old.grown}, new ${next.grown}`)
  check(s.spent === spent && Object.keys(spent).join() === 'trees', 'clear keeps the one spent object the trace windows hold', Object.keys(spent).join())
}

{
  // A creature layer's tiles walked through the budget (critters.js TileQueue): queued, not entered, then grown nearest first and held while she is high over them.
  const s = new BuildScheduler(1000)
  const host = { tiles: new Map(), entered: [] }
  TileQueue.schedule(host, s, 16, 40, (tx, tz) => { host.entered.push(`${tx},${tz}`); return { tx, tz } }, { name: 'crabs' })
  const walk = (x) => walkTiles(host.tiles, x, 0, 16, 40, () => { throw new Error('entered in the walk') }, () => {}, host.later)
  walk(0)
  const queued = host.later.queue.length
  check(host.tiles.size === 0 && queued > 0, 'with a queue, the walk enters nothing and queues every tile in range', `${queued} queued`)
  walk(0)
  check(host.later.queue.length === queued, 'a second walk queues nothing twice', `${host.later.queue.length}`)
  let reads = 0
  const has = host.tiles.has
  host.tiles.has = function (k) { reads++; return has.call(this, k) }
  for (let i = 0; i < 90; i++) walk(0.1 * Math.sin(i))
  check(reads === 0, 'standing still, her head swaying, no tile is looked up', `${reads} in 90 frames`)
  walk(WALK_M + 0.01)
  check(reads > 0, 'and a step walks them again')
  reads = 0
  host.later.clear()
  walk(WALK_M + 0.01)
  check(reads > 0 && host.later.queue.length === queued, 'as does a clear, which queues them all again')
  delete host.tiles.has
  s.run(0, 0, () => 60)
  check(host.entered.length === 0, '60 m over the ground, no tile within 40 m of her eyes is entered', `${host.entered.length} entered`)
  s.run(0, 0)
  check(host.tiles.size === queued && host.later.queue.length === 0, 'on the ground they are all entered', `${host.tiles.size} of ${queued}`)
  const first = host.entered[0].split(',').map(Number)
  check(Math.hypot((first[0] + 0.5) * 16, (first[1] + 0.5) * 16) < 16, 'the tile under her first', host.entered[0])
  walk(400)
  check(host.later.queue.every((j) => Math.hypot((j.tx + 0.5) * 16 - 400, (j.tz + 0.5) * 16) <= 40), 'a walk away drops the tiles queued behind her')
}

console.log(`\n${failures === 0 ? 'all build-budget checks passed' : `${failures} build-budget check(s) FAILED`}\n`)
process.exit(failures === 0 ? 0 : 1)
