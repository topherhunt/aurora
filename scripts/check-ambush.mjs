// Node-side gates for a cave cap's ambush eaten above ground (src/v2/render/ambush.js).
//
//   node scripts/check-ambush.mjs
//
// What can go wrong without throwing: a peer whose crew stands somewhere else, a crew that never reaches her or never leaves, a mark the relay drops, or a call that is never let go.

import { AMBUSH, Ambush } from '../src/v2/render/ambush.js'
import { DREAPER } from '../src/v2/render/dreapers.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}
const KEY = /^[a-z0-9:,-]{1,32}$/
const layer = () => new Ambush({ add() {} }, { heightAt: () => 0, asset: () => null })
const crewOf = (a) => [...a.calls.values()][0].crew.map((d) => [d.x, d.z])
const off = (p, q) => Math.max(...p.map(([x, z], i) => Math.hypot(x - q[i][0], z - q[i][1])))
// She walks off at 0.8 m/s for 20 s, then stands.
const her = (t) => ({ x: 100 + 0.8 * Math.min(t, 20), y: 0, z: 40 })

{
  const me = layer(), peer = layer(), DT = 1 / 30
  const heard = [], bad = []
  me.call(her(0).x, her(0).z, 0)
  let t = 0
  for (; t <= 50; t += DT) {
    me.follow(her(t).x, her(t).z, t)
    me.update(DT, her(t), t)
    for (const a of me.pending()) { if (!KEY.test(a[0]) || a.length < 9 || a[8] !== null) bad.push(a[0]); heard.push([...a.slice(0, 8), 'me', ...a.slice(9)]) }
    // The peer hears each mark 0.4 s late.
    while (heard.length > 0 && heard[0][1] + 0.4 <= t) peer.apply(heard.shift(), t)
    peer.update(DT, her(t), t)
  }
  check(bad.length === 0, 'every mark is one the relay keeps', bad.join(', '))
  const mine = crewOf(me), theirs = crewOf(peer)
  check(mine.length === DREAPER.ambush.n && off(mine, theirs) < 1e-9, 'a peer hearing her marks late walks the same crew', `${off(mine, theirs).toExponential(1)} m apart`)
  const h = her(t), d = mine.map(([x, z]) => Math.hypot(x - h.x, z - h.z))
  check(Math.max(...d) < AMBUSH.keepM + 2.5, `called ${DREAPER.ambush.pathM} m off, by 50 s they keep ${AMBUSH.keepM} m by her as she walks`, d.map((v) => v.toFixed(1)).join(', '))
  const start = [...me.calls.values()][0]
  check(start.marks.length === 1 + Math.floor((t - DT) / AMBUSH.markS), `she marks where she stands every ${AMBUSH.markS} s`, `${start.marks.length} marks`)
  let late = 0
  for (; t <= DREAPER.homeS + AMBUSH.goS - 1; t += DT) { me.follow(her(t).x, her(t).z, t); me.update(DT, her(t), t); const sent = me.pending().length; if (t > DREAPER.homeS) late += sent }
  check(late === 0, `past ${DREAPER.homeS} s she marks no more`, `${late}`)
  const tEnd = DREAPER.homeS + AMBUSH.goS - 1, e = her(tEnd)
  const gone = crewOf(me).map(([x, z]) => Math.hypot(x - e.x, z - e.z))
  check(Math.min(...gone) > AMBUSH.keepM + (AMBUSH.goS - 2) * DREAPER.walkMps * 0.5, `after ${DREAPER.homeS} s they walk off`, gone.map((v) => v.toFixed(1)).join(', '))
  for (let t = tEnd; t < tEnd + 3; t += DT) me.update(DT, e, t)
  check(me.calls.size === 0, 'then the call is let go')
  const said = me.voices([])
  check(said.length >= DREAPER.ambush.n && said.every((v) => /^dreaperChatter[1-4]$/.test(v.sound)), 'they mutter as they come', `${said.length}`)
}

{
  const late = layer()
  late.apply(['da:zz,3', 6, 0, 0, 0, 0, -1, 'mark', 'peer'], 7)
  late.update(1 / 30, { x: 0, y: 0, z: 0 }, 7)
  check([...late.calls.values()][0].crew.length === 0, 'a call whose first mark never came draws nothing')
  late.update(1 / 30, { x: 0, y: 0, z: 0 }, 6 + DREAPER.homeS + AMBUSH.goS + AMBUSH.fadeS + 1)
  check(late.calls.size === 0, 'and is let go all the same')
  late.apply(['da:yy,0', 0, 0, 0, 0, 0, -1, 'mark', 'peer'], 500)
  check(late.calls.size === 0, 'a mark heard after its call is over is not taken up')
  let threw = false
  try { late.apply(['da:yy,0', 0, 0, 0, 0, 0, -1, 'gone', 'peer'], 0) } catch { threw = true }
  check(threw, 'a mark in another mode throws')
}

{
  const a = layer(), feet = []
  a.call(0, 0, 0)
  a.update(1 / 30, { x: 0, y: 0, z: 0 }, 1)
  a.apply(['da:pp,0', 0, 10, 0, 10, 0, -1, 'mark', 'peer'], 1)
  a.update(1 / 30, { x: 0, y: 0, z: 0 }, 1.1)
  let heads = 0
  a.heads(() => heads++)
  check(heads === 2 * DREAPER.ambush.n && a.feet(feet).length === DREAPER.ambush.n, 'every crew frightens townsfolk, but only her own calls the leafkin\'s dread')
}

console.log(failures ? `\n${failures} failing` : '\nall ok')
process.exit(failures ? 1 : 0)
