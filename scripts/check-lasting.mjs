// The lasting things (src/v2/lasting.js, design/50-christmas.md) between clients, through the relay itself: the newest stamp wins whoever saved it, and a thing gone stays gone.
//
//   node scripts/check-lasting.mjs

import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { BATCH, DATA_MAX, JSON_MAX, Lasting, valid } from '../src/v2/lasting.js'

let failures = 0
function check(ok, name, detail = '') {
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `\n      ${detail}`}`)
  if (!ok) failures++
}
const throws = (fn) => { try { fn(); return false } catch { return true } }
const standing = (l) => JSON.stringify(l.save().sort((a, b) => (a[0] < b[0] ? -1 : 1)))

{
  let ms = 1000
  const a = new Lasting(() => ms)
  a.set('o:x.1', ['ruby', 1.23456789, 2, 3, 0])
  check(a.get('o:x.1').data[1] === 1.2346, 'numbers are kept to a tenth of a millimetre')
  a.set('o:x.1', ['ruby', 1, 2, 3, 1])
  check(a.get('o:x.1').stamp === 1001, 'a second change in the same millisecond still outranks the first', String(a.get('o:x.1').stamp))
  ms = 10
  a.set('o:x.1', ['ruby', 1, 2, 3, 0])
  check(a.get('o:x.1').stamp === 1002, 'a clock set back still outranks what it replaces')
  check(throws(() => a.set('bad id', [1])) && throws(() => a.set('o:y', [NaN])) && throws(() => a.set('o:y', [{}])), 'a malformed id or datum throws')
  check(!valid(['o:y', 5, Array(DATA_MAX + 1).fill(0)]) && !valid(['o:y', 5, ['x'.repeat(JSON_MAX)]]), 'data past the relay\'s bounds is refused')
}
{
  const early = new Lasting(() => 1000), late = new Lasting(() => 2000), heard = []
  early.set('t:a', ['stand'])
  late.set('t:a', null)
  check(late.save().length === 0, 'taking away what never was writes nothing')
  late.merge(early.save())
  late.on('t', (id, data, mine) => heard.push([id, data, mine]))
  check(heard.length === 1 && heard[0][1][0] === 'stand', 'a listener hears what already stands')
  late.set('t:a', null)
  check(late.get('t:a') === null && heard[1][1] === null && heard[1][2] === true, 'a thing taken away is gone and its listener told')
  const old = new Lasting(() => 3000)
  old.merge(early.save())
  old.merge(late.save())
  old.merge(early.save())
  check(old.get('t:a') === null, 'an older save does not bring back a thing taken away since')
  const hive = new Lasting(() => 1000)
  hive.set('h:a', ['knocked', 1, 'me'])
  hive.set('t:b', ['stand'])
  check(hive.get('h:a').data[0] === 'knocked' && hive.save().length === 1 && hive.save()[0][0] === 't:b', 'a hive knocked down stays down for the session, and no save keeps it')
  const p = new Lasting(() => 5), q = new Lasting(() => 5)
  p.set('s:1', ['p', 1]); q.set('s:1', ['q', 2])
  const ps = p.save(), qs = q.save()
  p.merge(qs); q.merge(ps)
  check(standing(p) === standing(q), 'two changes with one stamp settle on the same one everywhere')
}

const port = await new Promise((res, rej) => {
  const probe = createServer()
  probe.on('error', rej)
  probe.listen(0, '127.0.0.1', () => { const { port: n } = probe.address(); probe.close(() => res(n)) })
})
const server = spawn(process.execPath, ['server/src/main.js'], { env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) }, stdio: ['ignore', 'ignore', 'inherit'] })
process.on('exit', () => server.kill())
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function join(store) {
  for (let i = 0; ; i++) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?room=lasting`)
    const up = await new Promise((res) => { ws.addEventListener('open', () => res(true), { once: true }); ws.addEventListener('error', () => res(false), { once: true }) })
    if (up) {
      const peer = { ws, store, told: 0 }
      ws.addEventListener('message', (e) => {
        const m = JSON.parse(e.data)
        if (!m.lasting) return
        peer.told += m.lasting.length
        store.merge(m.lasting)
      })
      peer.flush = () => { while (store.unsent.size > 0) store.flush((lasting) => { ws.send(JSON.stringify({ version: 1, type: 'lasting', lasting })); return true }) }
      return peer
    }
    if (i === 40) throw new Error('the relay never answered')
    await wait(100)
  }
}
{
  const now = Date.now()
  const a = await join(new Lasting(() => now)), b = await join(new Lasting(() => now + 1))
  for (let i = 0; i < 100; i++) a.store.set(`o:tree.${i}`, ['jade', i, 2, 3, 0])
  check(a.store.unsent.size === 100 && BATCH < 100, 'a hundred ornaments owed')
  a.flush()
  await wait(500)
  check(standing(a.store) === standing(b.store) && b.told === 100, 'all of them reach the other player, each once', `${b.told} told`)
  check(a.told === 0, 'and none come back to who hung them')
  b.store.set('o:tree.7', null)
  b.flush()
  await wait(300)
  check(a.store.get('o:tree.7') === null, 'one she takes down is gone for them both')
  const stale = new Lasting(() => now - 5000)
  stale.set('o:tree.7', ['ruby', 0, 0, 0, 0])
  stale.set('o:tree.500', ['ruby', 5, 0, 0, 0])
  const c = await join(stale)
  c.flush()
  await wait(500)
  check(c.store.get('o:tree.7') === null && a.store.get('o:tree.7') === null, 'a newcomer\'s older save does not hang it again')
  check(a.store.get('o:tree.500') !== null && standing(a.store) === standing(b.store) && standing(b.store) === standing(c.store), 'but adds what only it knew, and all three agree')
  a.ws.send(JSON.stringify({ version: 1, type: 'lasting', lasting: [['o:far', now + 1e10, [1]], ['o:near', now, [1]]] }))
  await wait(300)
  check(b.store.get('o:far') === null && b.store.get('o:near') === null, 'a batch with a stamp far ahead is refused whole')
  for (const p of [a, b, c]) p.ws.close()
}
server.kill()
console.log(failures === 0 ? '\nlasting things: ok' : `\nlasting things: ${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
