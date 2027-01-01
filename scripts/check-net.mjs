import { spawn } from 'node:child_process'
import { Netplay, interpolate } from '../src/net.js'

// The client's own lerp, before the relay is spun up: the foot follows the head
// rather than stepping to the newer sample, or a peer walking a slope stairs down
// it every send. A peer from a client too old to send one gets none, and
// avatar-rig.js falls back to reading the ground.
{
  const frame = (y, foot) => ({ pose: [0, y, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1], hands: [false, false], ...(foot === undefined ? {} : { foot }) })
  const half = interpolate(frame(1, 10), frame(2, 11), 0.5)
  if (half.foot !== 10.5) throw new Error(`foot should lerp with the head: got ${half.foot}`)
  if (interpolate(frame(1), frame(2), 0.5).foot !== undefined) throw new Error('a peer that sends no foot should be given none')
  if (interpolate(frame(1), frame(2, 11), 0.5).foot !== 11) throw new Error('the first foot of a peer that has just started sending one should be taken whole')
}

// The clock offset: a device 1.5 s behind the relay reads the relay's clock off the quickest round trip, not the latest.
{
  const n = { pings: [], offsetMs: 0, time: { anchorMs: 0, skipHours: 0, offsetMs: 0 } }
  const pong = Netplay.prototype._pong
  // Local clock 1500 ms behind: the relay stamps its reply at the midpoint of the trip.
  const trip = (sent, rtt, skew = 0) => pong.call(n, { t: sent, ms: sent + 1500 + rtt / 2 + skew }, sent + rtt)
  trip(1000, 40)
  trip(2000, 400, 150)
  if (n.offsetMs !== 1500 || n.time.offsetMs !== 1500) throw new Error(`a slow, lopsided trip should not move the offset: got ${n.offsetMs}`)
  trip(3000, 10)
  if (n.offsetMs !== 1500) throw new Error(`the quickest trip's offset should be believed: got ${n.offsetMs}`)
  // The relay's log hears the clock once it has settled, and again only when it moves.
  const said = []
  const m = { pings: [], offsetMs: 0, time: null, clockSaid: null, diag: (line) => said.push(line) }
  const at = (sent, rtt, offset) => pong.call(m, { t: sent, ms: sent + offset + rtt / 2 }, sent + rtt)
  for (let i = 0; i < 12; i++) at(i * 1000, 40, 1500)
  at(20_000, 20, 1550)
  at(21_000, 10, 1700)
  if (said.length !== 2 || said[0] !== 'clock offset 1500 ms, rtt 40 ms' || said[1] !== 'clock offset 1700 ms, rtt 10 ms') throw new Error(`the clock should be said settled and on a move past 100 ms: got ${JSON.stringify(said)}`)
}

const WebSocket = globalThis.WebSocket
if (!WebSocket) throw new Error('check-net requires a Node version with the WebSocket client (Node 22+)')

const port = 34127
const server = spawn(process.execPath, ['server/src/main.js'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let relayLog = ''
server.stdout.on('data', (chunk) => { relayLog += chunk })
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
try {
  await wait(150)
  const open = () => new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?room=check-net`)
    ws.addEventListener('open', () => resolve(ws), { once: true })
    ws.addEventListener('error', reject, { once: true })
  })
  const first = await open()
  const second = await open()
  const pose = Array.from({ length: 21 }, (_, i) => (i % 7 === 6 ? 1 : i / 10))
  const nextSnapshot = (ws, accept) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('snapshot timeout')), 1000)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && message.peers.length && accept(message.peers[0])) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message.peers[0])
      }
    }
    ws.addEventListener('message', onMessage)
  })
  // An avatar id that is not a creature id is dropped with its whole message,
  // so the first pose the peer ever sees is the well-formed one after it.
  first.send(JSON.stringify({ version: 1, type: 'pose', pose: pose.map((v) => -v), hands: [true, false], avatar: '../etc' }))
  await wait(30)
  first.send(JSON.stringify({ version: 1, type: 'pose', pose, hands: [true, false], avatar: 'blacksmith', foot: 12.5, aboard: [7, 0.1, 0.2, 0.3] }))
  const peer = await nextSnapshot(second, () => true)
  if (peer.pose.join(',') !== pose.join(',') || peer.hands[0] !== true) throw new Error('pose round-trip mismatch')
  if (peer.avatar !== 'blacksmith') throw new Error(`avatar round-trip mismatch: got ${JSON.stringify(peer.avatar)}`)
  // The feet: where the sender stands, so a peer draws its body there rather than
  // reading its own ground under a guess at where the feet are. Aboard a boat the
  // fourth number of `aboard` carries the same height in the hull's frame.
  if (peer.foot !== 12.5) throw new Error(`foot round-trip mismatch: got ${JSON.stringify(peer.foot)}`)
  if (peer.aboard?.join(',') !== '7,0.1,0.2,0.3') throw new Error(`aboard round-trip mismatch: got ${JSON.stringify(peer.aboard)}`)
  // At the tiller the handle's two angles follow.
  await wait(30)
  first.send(JSON.stringify({ version: 1, type: 'pose', pose, hands: [false, true], avatar: 'blacksmith', aboard: [7, 0.1, 0.2, 0.3, 0.5, -0.1] }))
  const steering = await nextSnapshot(second, (p) => p.hands[1] === true && p.hands[0] === false)
  if (steering.aboard?.join(',') !== '7,0.1,0.2,0.3,0.5,-0.1') throw new Error(`tiller round-trip mismatch: got ${JSON.stringify(steering.aboard)}`)
  // A client too old to send the rise sends three, and is relayed as it always was.
  await wait(30)
  first.send(JSON.stringify({ version: 1, type: 'pose', pose, hands: [true, true], avatar: 'blacksmith', aboard: [7, 0.1, 0.2] }))
  const older = await nextSnapshot(second, (p) => p.hands[0] === true && p.hands[1] === true)
  if (older.aboard?.length !== 3) throw new Error(`a three-number aboard should still relay: got ${JSON.stringify(older.aboard)}`)
  // Without the field the relay says null, which the client reads as "dress by id hash".
  await wait(30)
  first.send(JSON.stringify({ version: 1, type: 'pose', pose, hands: [false, false] }))
  const bare = await nextSnapshot(second, (p) => p.hands[0] === false)
  if (bare.avatar !== null) throw new Error(`avatar should be null when unsent, got ${JSON.stringify(bare.avatar)}`)
  if (bare.foot !== undefined) throw new Error(`foot should be absent when unsent, got ${JSON.stringify(bare.foot)}`)
  // The music (src/v2/audio/music.js wire) rides the pose to the peer; a malformed one drops the whole pose.
  await wait(30)
  first.send(JSON.stringify({ version: 1, type: 'pose', pose, hands: [false, true], music: ['forest-day', 'x', 0] }))
  await wait(30)
  first.send(JSON.stringify({ version: 1, type: 'pose', pose, hands: [true, false], music: ['forest-day', 2, 1234.5] }))
  const sung = await nextSnapshot(second, (p) => p.music !== undefined)
  if (sung.hands[1] !== false || sung.music.join() !== 'forest-day,2,1234.5') throw new Error(`music should round-trip and a bad one be dropped, got ${JSON.stringify(sung)}`)
  // The room clock: every snapshot carries the room's anchor and skip count,
  // a skip from one client reaches the other, and an unbounded skip is dropped.
  const nextClock = (ws, accept) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('clock snapshot timeout')), 1000)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && accept(message)) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message)
      }
    }
    ws.addEventListener('message', onMessage)
  })
  // A ping comes back to its sender alone, its own stamp and the relay's clock beside it.
  const pong = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('pong timeout')), 1000)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type !== 'pong') return
      clearTimeout(timer)
      first.removeEventListener('message', onMessage)
      resolve(message)
    }
    first.addEventListener('message', onMessage)
    first.send(JSON.stringify({ version: 1, type: 'ping', t: 12345 }))
  })
  if (pong.t !== 12345 || Math.abs(pong.ms - Date.now()) > 1000) throw new Error(`a ping should come back with its stamp and the relay's clock, got ${JSON.stringify(pong)}`)
  // A diag line lands in the relay's log beside the sender's address and id, and the join before it names the device.
  first.send(JSON.stringify({ version: 1, type: 'diag', text: '[net] Villagers pop\n{"m":4.2}' }))
  await wait(100)
  const diagLine = relayLog.split('\n').find((l) => l.startsWith('[diag] '))
  if (!/^\[diag\] 127\.0\.0\.1 [0-9a-f]{8} \[net\] Villagers pop \{"m":4\.2\}$/.test(diagLine)) throw new Error(`a diag should be logged on one line with its sender: got ${JSON.stringify(diagLine)}`)
  const tag = diagLine.split(' ').slice(1, 3).join(' ')
  if (!relayLog.split('\n').some((l) => l === `[join] ${tag} room=check-net node`)) throw new Error(`the join should name the sender and its device: ${JSON.stringify(relayLog)}`)
  const startedAt = Date.now()
  const clock = await nextClock(second, () => true)
  if (!Number.isFinite(clock.anchorMs) || clock.anchorMs > startedAt || startedAt - clock.anchorMs > 5000) throw new Error(`anchorMs should be the room's creation time, got ${clock.anchorMs} at ${startedAt}`)
  if (clock.skipHours !== 0) throw new Error(`a fresh room has no skips, got ${clock.skipHours}`)
  // The owner, whose music the room follows, is its oldest client.
  if (clock.owner !== sung.id) throw new Error(`the owner should be the first client ${sung.id}, got ${JSON.stringify(clock.owner)}`)
  first.send(JSON.stringify({ version: 1, type: 'skip', hours: 1000 }))
  first.send(JSON.stringify({ version: 1, type: 'skip', hours: 6.5 }))
  first.send(JSON.stringify({ version: 1, type: 'skip', hours: 6 }))
  const skipped = await nextClock(second, (m) => m.skipHours !== 0)
  if (skipped.skipHours !== 6) throw new Error(`only the bounded integer skip should land, got ${skipped.skipHours}`)
  if (skipped.anchorMs !== clock.anchorMs) throw new Error('a skip must not move the anchor')
  // A saved game's hour sets the skip count outright, but only from a room of
  // one: with company it is dropped, so the next skip lands on 6, not 9.5.
  first.send(JSON.stringify({ version: 1, type: 'clock', skipHours: 9.5 }))
  first.send(JSON.stringify({ version: 1, type: 'skip', hours: 1 }))
  const kept = await nextClock(second, (m) => m.skipHours !== 6)
  if (kept.skipHours !== 7) throw new Error(`a clock from a client with company should be dropped, got ${kept.skipHours}`)
  // A room that all sleeps may set it: one sleeper is not enough, both are, and a sleeper's pose says so to the other.
  first.send(JSON.stringify({ version: 1, type: 'pose', pose, hands: [false, false], asleep: true, lying: 1.25, foot: 0.6 }))
  await wait(30)
  first.send(JSON.stringify({ version: 1, type: 'clock', skipHours: 9.5 }))
  first.send(JSON.stringify({ version: 1, type: 'skip', hours: 1 }))
  const oneAsleep = await nextClock(second, (m) => m.skipHours !== 7)
  if (oneAsleep.skipHours !== 8) throw new Error(`a clock with a peer awake should be dropped, got ${oneAsleep.skipHours}`)
  const sleeper = await nextSnapshot(second, (p) => p.asleep === true)
  if (sleeper.hands[0] !== false) throw new Error('a sleeper\'s pose should relay with its flag')
  if (sleeper.lying !== 1.25 || sleeper.foot !== 0.6) throw new Error('a sleeper\'s bed and mattress should relay with its pose')
  second.send(JSON.stringify({ version: 1, type: 'pose', pose, hands: [false, false], asleep: true }))
  await wait(30)
  first.send(JSON.stringify({ version: 1, type: 'clock', skipHours: 19.25 }))
  const slept = await nextClock(second, (m) => m.skipHours !== 8)
  if (slept.skipHours !== 19.25) throw new Error(`a clock from a room that all sleeps should land, got ${slept.skipHours}`)
  first.send(JSON.stringify({ version: 1, type: 'clock', skipHours: 7 }))
  await nextClock(second, (m) => m.skipHours === 7)
  first.send(JSON.stringify({ version: 1, type: 'pose', pose, hands: [false, false] }))
  second.send(JSON.stringify({ version: 1, type: 'pose', pose, hands: [false, false] }))
  await wait(30)
  // The things in hands and on the ground: a hold, a loose thing, a lift and a
  // take each reach the other client once, as a `things` block on the next
  // snapshot, and a snapshot between changes carries no block at all.
  const nextThings = (ws, accept, ms = 1000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('things timeout')), ms)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && message.things && accept(message.things)) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message.things)
      }
    }
    ws.addEventListener('message', onMessage)
  })
  const slot = { kind: 'mushroom', name: 'fly agaric', variant: 2, size: 0.21, color: [0.8, 0.2, 0.1], scale: [1.2, 1.2, 1.2], stowable: true, attrs: {} }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  // A slot past the alphabet is dropped with its message: the good hold after it is the first the peer hears.
  for (let i = 0; i < 2; i++) first.send(JSON.stringify({ version: 1, type: 'hold', hand: 0, slot: { ...slot, name: 'x'.repeat(40) } }))
  first.send(JSON.stringify({ version: 1, type: 'hold', hand: 0, slot }))
  const held = await nextThings(second, (t) => t.held)
  // Its sender's first malformed hold is logged, the second not.
  const refusals = relayLog.split('\n').filter((l) => /^\[refused\] \S+ [0-9a-f]{8} hold /.test(l))
  if (refusals.length !== 1 || !/^\[refused\] 127\.0\.0\.1 [0-9a-f]{8} hold \{"version":1,"type":"hold"/.test(refusals[0])) throw new Error(`a malformed hold should be logged as refused, once: ${JSON.stringify(refusals)}`)
  if (held.held.length !== 1 || held.held[0].length !== 4 || !same(held.held[0][1], slot) || held.held[0][2] !== null || held.held[0][3] !== null) throw new Error(`hold round-trip mismatch: ${JSON.stringify(held.held)}`)
  const firstId = held.held[0][0]
  if (held.loose || held.gone || held.take) throw new Error(`a hold alone should carry nothing else: ${JSON.stringify(held)}`)
  // Nothing changed: the next snapshots carry no things.
  await wait(120)
  const idle = await nextClock(second, () => true)
  if ('things' in idle) throw new Error(`an idle room should send no things, got ${JSON.stringify(idle.things)}`)
  // She also hears nothing of her own hand.
  await wait(120)
  const mine = await nextClock(first, () => true)
  if ('things' in mine) throw new Error(`the holder should not hear her own hold back, got ${JSON.stringify(mine.things)}`)
  // A cave cap's glow, three numbers or null, rides its slot.
  for (const glow of [[0.2, 0.9, 0.5], null]) {
    const cap = { kind: 'cavecap', name: 'fly agaric', species: 3, glow, size: 0.4, color: null, scale: [2, 2, 2], stowable: true, attrs: {} }
    first.send(JSON.stringify({ version: 1, type: 'hold', hand: 1, slot: cap }))
    const capHeld = await nextThings(second, (t) => t.held)
    if (!same(capHeld.held[0][2], cap)) throw new Error(`a cave cap held should reach the peer: ${JSON.stringify(capHeld.held)}`)
  }
  first.send(JSON.stringify({ version: 1, type: 'hold', hand: 1, slot: null }))
  await nextThings(second, (t) => t.held)
  const pose7 = [1, 2, 3, 0, 0, 0, 1]
  first.send(JSON.stringify({ version: 1, type: 'loose', id: 'deadbeef-1', slot, pose: pose7, vel: [0, 2, -7], state: 2 }))
  const loose = await nextThings(second, (t) => t.loose)
  if (loose.held) throw new Error('a loose thing should not resend the hold')
  if (loose.loose.length !== 1 || !same(loose.loose[0], ['deadbeef-1', slot, pose7, 2, [0, 2, -7], firstId])) throw new Error(`loose round-trip mismatch: ${JSON.stringify(loose.loose)}`)
  // The same id again is an update: the rest pose, once.
  const rest = [1, 0.5, 3, 0, 0.7, 0, 0.7]
  first.send(JSON.stringify({ version: 1, type: 'loose', id: 'deadbeef-1', slot, pose: rest, vel: [0, 0, 0], state: 0 }))
  const rested = await nextThings(second, (t) => t.loose)
  if (rested.loose.length !== 1 || rested.loose[0][3] !== 0 || !same(rested.loose[0][2], rest)) throw new Error(`loose update mismatch: ${JSON.stringify(rested.loose)}`)
  first.send(JSON.stringify({ version: 1, type: 'take', list: [['mushroom', 1.5, 2.5], ['spider:rock3', -4, 8]] }))
  first.send(JSON.stringify({ version: 1, type: 'take', list: [['mushroom', 1.5, 'nan']] }))
  const took = await nextThings(second, (t) => t.take)
  if (!same(took.take, [['mushroom', 1.5, 2.5], ['spider:rock3', -4, 8]])) throw new Error(`take round-trip mismatch: ${JSON.stringify(took.take)}`)
  first.send(JSON.stringify({ version: 1, type: 'lift', id: 'deadbeef-1' }))
  const gone = await nextThings(second, (t) => t.gone)
  if (!same(gone.gone, ['deadbeef-1']) || gone.loose) throw new Error(`lift round-trip mismatch: ${JSON.stringify(gone)}`)
  // The lifted id settling late with its owner is not put back.
  first.send(JSON.stringify({ version: 1, type: 'loose', id: 'deadbeef-1', slot, pose: rest, vel: [0, 0, 0], state: 0 }))
  await wait(120)
  const late = await nextClock(second, () => true)
  if ('things' in late) throw new Error(`a lifted id should stay gone, got ${JSON.stringify(late.things)}`)
  // A newcomer hears the room as it stands: the hand, the taken log, not the lifted thing.
  const third = await open()
  const fresh = await nextThings(third, () => true)
  if (!fresh.held || fresh.held.length !== 1 || fresh.held[0][0] !== firstId || !same(fresh.held[0][1], slot)) throw new Error(`newcomer should hear the held slot: ${JSON.stringify(fresh.held)}`)
  if (!same(fresh.take, [['mushroom', 1.5, 2.5], ['spider:rock3', -4, 8]])) throw new Error(`newcomer should hear the taken log: ${JSON.stringify(fresh.take)}`)
  if (fresh.loose || fresh.gone) throw new Error(`newcomer should hear nothing of a lifted thing: ${JSON.stringify(fresh)}`)
  third.close()
  // The ground holds 24 loose things; the twenty-fifth forgets the one lying there longest, and the room hears it go.
  for (let i = 0; i < 25; i++) {
    first.send(JSON.stringify({ version: 1, type: 'loose', id: `deadbeef-c${i.toString(36)}`, slot, pose: pose7, vel: [0, 0, 0], state: 0 }))
    if (i === 0) await wait(20)
  }
  const ids = new Set()
  let forgotten = null
  const until = Date.now() + 1500
  while (!forgotten && Date.now() < until) {
    const t = await nextThings(second, () => true, 1500)
    for (const l of t.loose ?? []) ids.add(l[0])
    for (const id of t.gone ?? []) { ids.delete(id); forgotten = id }
  }
  if (forgotten !== 'deadbeef-c0') throw new Error(`the oldest loose thing should be forgotten at the cap, got ${forgotten}`)
  if (ids.size !== 24 || ids.has('deadbeef-c0')) throw new Error(`24 loose things should remain, got ${ids.size}`)
  // A jack-o'-lantern's cut mask rides its slot past SLOT_MAX_JSON; one of the wrong length is dropped with its message.
  const lantern = { kind: 'jack-o-lantern', name: "jack-o'-lantern", size: 0.36, scale: [1, 1, 1], color: [1, 1, 1], stowable: true, lit: true, attrs: {}, carve: `${'A/8+'.repeat(341)}AA==` }
  first.send(JSON.stringify({ version: 1, type: 'loose', id: 'deadbeef-j0', slot: { ...lantern, carve: lantern.carve.slice(4) }, pose: pose7, vel: [0, 0, 0], state: 0 }))
  first.send(JSON.stringify({ version: 1, type: 'loose', id: 'deadbeef-j1', slot: lantern, pose: pose7, vel: [0, 0, 0], state: 0 }))
  const carved = await nextThings(second, (t) => t.loose)
  if (carved.loose.length !== 1 || carved.loose[0][0] !== 'deadbeef-j1' || !same(carved.loose[0][1], lantern)) throw new Error(`a carved lantern should cross the relay whole, and a bad mask not at all: ${JSON.stringify(carved.loose).slice(0, 200)}`)
  if (carved.gone) throw new Error(`a lantern on a full ground should forget nothing else: ${JSON.stringify(carved.gone)}`)
  // Lanterns are kept apart, 20 of them: the twenty-first forgets the oldest lantern and nothing else.
  for (let i = 2; i <= 21; i++) first.send(JSON.stringify({ version: 1, type: 'loose', id: `deadbeef-j${i.toString(36)}`, slot: lantern, pose: pose7, vel: [0, 0, 0], state: 0 }))
  const lanternsGone = []
  const lanternsUntil = Date.now() + 1500
  while (!lanternsGone.includes('deadbeef-j1') && Date.now() < lanternsUntil) lanternsGone.push(...((await nextThings(second, () => true, 1500)).gone ?? []))
  if (!same(lanternsGone, ['deadbeef-j1'])) throw new Error(`the twenty-first lantern should forget the oldest lantern alone, got ${JSON.stringify(lanternsGone)}`)
  // The creatures someone is interacting with: an anchor reaches the other
  // client once with its sender's id on it, a second for the same key replaces
  // the first, a malformed one is dropped, a lured set rides the same block, a
  // newcomer hears the whole map, and the cap forgets the oldest.
  const nextCreatures = (ws, accept, ms = 1000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('creatures timeout')), ms)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && message.creatures && accept(message.creatures)) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message.creatures)
      }
    }
    ws.addEventListener('message', onMessage)
  })
  const roomT = () => (Date.now() - clock.anchorMs) / 1000 + 7 * 60
  const anchorOf = (key, T, extra = []) => ({ version: 1, type: 'anchor', anchor: [key, T, 1.5, 2.25, -3, 0.75, 4, 'lure', null, ...extra] })
  const T1 = roomT()
  // Each of these is dropped with its message: a key outside the alphabet, a mode that is not a word, a by that is not null, a T from another chapter or another clock, a field past the cap.
  first.send(JSON.stringify(anchorOf('ST:0,0:1', T1)))
  first.send(JSON.stringify({ ...anchorOf('st:0,0:1', T1), anchor: ['st:0,0:1', T1, 1.5, 2.25, -3, 0.75, 4, 'Lure!', null] }))
  first.send(JSON.stringify({ ...anchorOf('st:0,0:1', T1), anchor: ['st:0,0:1', T1, 1.5, 2.25, -3, 0.75, 4, 'lure', 'someone'] }))
  first.send(JSON.stringify(anchorOf('st:0,0:1', T1 - 700)))
  first.send(JSON.stringify(anchorOf('st:0,0:1', T1 + 120)))
  first.send(JSON.stringify(anchorOf('st:0,0:1', T1, Array.from({ length: 16 }, () => 1))))
  first.send(JSON.stringify(anchorOf('st:0,0:1', T1, [null, 0.5])))
  const heard = await nextCreatures(second, (c) => c.anchors)
  if (heard.anchors.length !== 1 || heard.lured) throw new Error(`one good anchor should arrive alone: ${JSON.stringify(heard)}`)
  const a1 = heard.anchors[0]
  if (a1[0] !== 'st:0,0:1' || a1[1] !== T1 || a1[2] !== 1.5 || a1[7] !== 'lure' || a1[8] !== firstId || a1.length !== 11 || a1[9] !== null || a1[10] !== 0.5) throw new Error(`anchor round-trip mismatch: ${JSON.stringify(a1)}`)
  await wait(120)
  const quiet = await nextClock(second, () => true)
  if ('creatures' in quiet) throw new Error(`an idle room should send no creatures, got ${JSON.stringify(quiet.creatures)}`)
  await wait(120)
  const own = await nextClock(first, () => true)
  if ('creatures' in own) throw new Error(`the sender should not hear her own anchor back, got ${JSON.stringify(own.creatures)}`)
  // The next anchor for the key replaces it: the peer hears one, the newer.
  const T2 = roomT()
  first.send(JSON.stringify({ version: 1, type: 'anchor', anchor: ['st:0,0:1', T2, 9, 9, 9, 0, 5, 'rejoin', null] }))
  const replaced = await nextCreatures(second, (c) => c.anchors)
  if (replaced.anchors.length !== 1 || replaced.anchors[0][1] !== T2 || replaced.anchors[0][7] !== 'rejoin') throw new Error(`a second anchor should replace the first: ${JSON.stringify(replaced.anchors)}`)
  // A lured set, by stamped the same way; one with a bad index is dropped.
  first.send(JSON.stringify({ version: 1, type: 'lured', set: ['3,-2', 'fish', null, [1, -1]] }))
  first.send(JSON.stringify({ version: 1, type: 'lured', set: ['3,-2', 'fish', null, [1, 4, 7]] }))
  const lured = await nextCreatures(second, (c) => c.lured)
  if (lured.anchors || lured.lured.length !== 1 || !same(lured.lured[0], ['3,-2', 'fish', firstId, [1, 4, 7]])) throw new Error(`lured round-trip mismatch: ${JSON.stringify(lured)}`)
  // A newcomer hears the whole map in one block.
  const fourth = await open()
  const all = await nextCreatures(fourth, () => true)
  if (all.anchors?.length !== 1 || all.anchors[0][1] !== T2 || all.lured?.length !== 1 || all.lured[0][3][2] !== 7) throw new Error(`newcomer should hear the whole creature map: ${JSON.stringify(all)}`)
  fourth.close()
  // The room holds 256 anchors; the 257th key forgets the one written longest ago.
  const T3 = roomT()
  for (let i = 0; i < 256; i++) first.send(JSON.stringify(anchorOf(`fx:${i},0:0`, T3)))
  await wait(300)
  const fifth = await open()
  const capped = await nextCreatures(fifth, () => true)
  const keys = new Set(capped.anchors.map((a) => a[0]))
  if (keys.size !== 256 || keys.has('st:0,0:1') || !keys.has('fx:0,0:0') || !keys.has('fx:255,0:0')) throw new Error(`the cap should forget the oldest anchor: ${keys.size} kept, stag ${keys.has('st:0,0:1') ? 'kept' : 'gone'}`)
  fifth.close()
  // A flare reaches the other client once with its age, never its shooter; a malformed one, one resting no size, and a repeated id are dropped; a newcomer hears the sky.
  const nextFlares = (ws) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('flares timeout')), 1000)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && message.flares) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message.flares)
      }
    }
    ws.addEventListener('message', onMessage)
  })
  const flareOf = (id, rest = 0.3) => [id, 'leafkin:hollow:3.5:-12.0', 1, 2, 3, 40, 90, -60, 0x30ff50, 0.37, rest]
  first.send(JSON.stringify({ version: 1, type: 'flare', flare: [...flareOf('bad'), 1] }))
  first.send(JSON.stringify({ version: 1, type: 'flare', flare: flareOf('Bad Id') }))
  first.send(JSON.stringify({ version: 1, type: 'flare', flare: flareOf('nosize', 0) }))
  first.send(JSON.stringify({ version: 1, type: 'flare', flare: flareOf('f1') }))
  first.send(JSON.stringify({ version: 1, type: 'flare', flare: flareOf('f1') }))
  const shot = await nextFlares(second)
  if (shot.length !== 1 || !same(shot[0].slice(0, 11), flareOf('f1')) || !(shot[0][11] >= 0 && shot[0][11] < 500)) throw new Error(`flare round-trip mismatch: ${JSON.stringify(shot)}`)
  await wait(120)
  const shooter = await nextClock(first, () => true)
  if ('flares' in shooter) throw new Error(`the shooter should not hear her own flare back, got ${JSON.stringify(shooter.flares)}`)
  await wait(120)
  const later = await nextClock(second, () => true)
  if ('flares' in later) throw new Error(`a flare should be heard once, got ${JSON.stringify(later.flares)}`)
  const sixth = await open()
  const sky = await nextFlares(sixth)
  if (sky.length !== 1 || sky[0][0] !== 'f1' || !(sky[0][11] >= 200)) throw new Error(`newcomer should hear the sky, aged: ${JSON.stringify(sky)}`)
  sixth.close()
  // A shot reaches the other client once and never its shooter; only its shooter can land it, once; malformed ones are dropped; a newcomer hears both.
  const nextArrows = (ws) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('arrows timeout')), 1000)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && message.arrows) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message.arrows)
      }
    }
    ws.addEventListener('message', onMessage)
  })
  const arrowOf = (id, power = 0.8) => [id, 'overworld', 1, 2, 3, 0, 0, -1, power]
  const landingAt = (id, how = 'wood', target = null) => [id, how, 0.5, 1, 2, -20, 0, 0, -1, 1, 2, -20, target]
  const say = (ws, type, value) => ws.send(JSON.stringify({ version: 1, type, [type]: value }))
  say(first, 'shot', arrowOf('Bad Id'))
  say(first, 'shot', arrowOf('hard', 2))
  say(first, 'shot', arrowOf('a1'))
  say(first, 'shot', arrowOf('a1'))
  const loosed = await nextArrows(second)
  if (loosed.length !== 1 || !same(loosed[0][0], arrowOf('a1')) || !(loosed[0][1] >= 0 && loosed[0][1] < 500) || loosed[0][2] !== null) throw new Error(`shot round-trip mismatch: ${JSON.stringify(loosed)}`)
  say(second, 'landing', landingAt('a1', 'stone'))
  say(first, 'landing', landingAt('a1', 'wood', 'p:x'))
  say(first, 'landing', landingAt('a1'))
  say(first, 'landing', landingAt('a1', 'ground'))
  const stuck = await nextArrows(second)
  if (stuck.length !== 1 || !same(stuck[0][2], landingAt('a1'))) throw new Error(`landing round-trip mismatch: ${JSON.stringify(stuck)}`)
  await wait(120)
  const archer = await nextClock(first, () => true)
  if ('arrows' in archer) throw new Error(`the shooter should not hear her own arrow back, got ${JSON.stringify(archer.arrows)}`)
  const comer = await open()
  const standing = await nextArrows(comer)
  if (standing.length !== 1 || standing[0][0][0] !== 'a1' || !same(standing[0][2], landingAt('a1'))) throw new Error(`newcomer should find the arrow where it stands: ${JSON.stringify(standing)}`)
  comer.close()
  // A recall reaches every other client once with its age, never its recaller; a malformed one is dropped; a newcomer hears the recall and not the flare.
  const nextRecalls = (ws) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('recalls timeout')), 1000)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && message.recalls) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message)
      }
    }
    ws.addEventListener('message', onMessage)
  })
  second.send(JSON.stringify({ version: 1, type: 'recall', recall: ['f1', 1, 2] }))
  second.send(JSON.stringify({ version: 1, type: 'recall', recall: ['f1', 1, 2, 3] }))
  const back = (await nextRecalls(first)).recalls
  if (back.length !== 1 || !same(back[0].slice(0, 4), ['f1', 1, 2, 3]) || !(back[0][4] >= 0 && back[0][4] < 500)) throw new Error(`recall round-trip mismatch: ${JSON.stringify(back)}`)
  await wait(120)
  const recaller = await nextClock(second, () => true)
  if ('recalls' in recaller) throw new Error(`the recaller should not hear her own recall back, got ${JSON.stringify(recaller.recalls)}`)
  const sweeper = await open()
  const swept = await nextRecalls(sweeper)
  if ('flares' in swept || swept.recalls.length !== 1 || swept.recalls[0][0] !== 'f1') throw new Error(`newcomer should hear the recall and not the recalled flare: ${JSON.stringify({ flares: swept.flares, recalls: swept.recalls })}`)
  sweeper.close()
  // A cave cap's burst reaches the other client once with its age, never its eater; a malformed one and a repeated id are dropped.
  const nextBursts = (ws) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('bursts timeout')), 1000)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && message.bursts) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message.bursts)
      }
    }
    ws.addEventListener('message', onMessage)
  })
  const burstOf = (id) => [id, 'cave:7:2', 1, -1998.5, 3]
  first.send(JSON.stringify({ version: 1, type: 'burst', burst: [...burstOf('bad'), 1] }))
  first.send(JSON.stringify({ version: 1, type: 'burst', burst: ['Bad Id', 'cave:7:2', 1, 2, 3] }))
  first.send(JSON.stringify({ version: 1, type: 'burst', burst: ['nan', 'cave:7:2', 1, null, 3] }))
  first.send(JSON.stringify({ version: 1, type: 'burst', burst: burstOf('b1') }))
  first.send(JSON.stringify({ version: 1, type: 'burst', burst: burstOf('b1') }))
  const boomed = await nextBursts(second)
  if (boomed.length !== 1 || !same(boomed[0].slice(0, 5), burstOf('b1')) || !(boomed[0][5] >= 0 && boomed[0][5] < 500)) throw new Error(`burst round-trip mismatch: ${JSON.stringify(boomed)}`)
  await wait(120)
  const eater = await nextClock(first, () => true)
  if ('bursts' in eater) throw new Error(`the eater should not hear her own burst back, got ${JSON.stringify(eater.bursts)}`)
  await wait(120)
  const echo = await nextClock(second, () => true)
  if ('bursts' in echo) throw new Error(`a burst should be heard once, got ${JSON.stringify(echo.bursts)}`)
  // A meal held to a player's mouth reaches that player once with its age, and no one else; a malformed one and a repeated id are dropped.
  const bystander = await open()
  const nextFeeds = (ws) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('feeds timeout')), 1000)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && message.feeds) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message.feeds)
      }
    }
    ws.addEventListener('message', onMessage)
  })
  const feedOf = (id) => [id, firstId, 'cavecap', 'porcini', 2]
  second.send(JSON.stringify({ version: 1, type: 'feed', feed: [...feedOf('bad'), 1] }))
  second.send(JSON.stringify({ version: 1, type: 'feed', feed: ['e0', firstId, 'cavecap', 'porcini', 9] }))
  second.send(JSON.stringify({ version: 1, type: 'feed', feed: ['e1', firstId, 'Carrot', null, null] }))
  second.send(JSON.stringify({ version: 1, type: 'feed', feed: feedOf('m1') }))
  second.send(JSON.stringify({ version: 1, type: 'feed', feed: feedOf('m1') }))
  const fed = await nextFeeds(first)
  if (fed.length !== 1 || !same(fed[0].slice(0, 5), feedOf('m1')) || !(fed[0][5] >= 0 && fed[0][5] < 500)) throw new Error(`feed round-trip mismatch: ${JSON.stringify(fed)}`)
  await wait(120)
  for (const [who, ws] of [['its feeder', second], ['a bystander', bystander], ['its eater again', first]]) {
    const later = await nextClock(ws, () => true)
    if ('feeds' in later) throw new Error(`${who} should hear no feed, got ${JSON.stringify(later.feeds)}`)
  }
  bystander.close()
  // Trust reaches the other client once, never its teller; a malformed batch is dropped whole; a newcomer hears it all.
  const nextTrust = (ws) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('trust timeout')), 1000)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && message.trust) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message.trust)
      }
    }
    ws.addEventListener('message', onMessage)
  })
  first.send(JSON.stringify({ version: 1, type: 'trust', trust: [['k3x', 2, 'abc123def456'], ['k3x', 256, 'abc123def456']] }))
  first.send(JSON.stringify({ version: 1, type: 'trust', trust: [['k3x', 2, 'abc123def456'], ['k3x', 5, 'abc123def456']] }))
  first.send(JSON.stringify({ version: 1, type: 'trust', trust: [['k3x', 2, 'abc123def456']] }))
  const told = await nextTrust(second)
  if (!same(told, [['k3x', 2, 'abc123def456'], ['k3x', 5, 'abc123def456']])) throw new Error(`trust round-trip mismatch: ${JSON.stringify(told)}`)
  await wait(120)
  const teller = await nextClock(first, () => true)
  if ('trust' in teller) throw new Error(`the teller should not hear her own trust back, got ${JSON.stringify(teller.trust)}`)
  await wait(120)
  const again = await nextClock(second, () => true)
  if ('trust' in again) throw new Error(`trust should be told once, got ${JSON.stringify(again.trust)}`)
  const seventh = await open()
  const known = await nextTrust(seventh)
  if (known.length !== 2) throw new Error(`newcomer should hear all the room's trust: ${JSON.stringify(known)}`)
  seventh.close()
  // Chalk likewise; and a backlog past CHALK_SEND reaches a newcomer over several snapshots, every stroke once.
  const nextChalk = (ws) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('chalk timeout')), 1000)
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'snapshot' && message.chalk) {
        clearTimeout(timer)
        ws.removeEventListener('message', onMessage)
        resolve(message.chalk)
      }
    }
    ws.addEventListener('message', onMessage)
  })
  const stroke = (id) => [123456789, id, 'abc123def456', 'AAABAAIA']
  first.send(JSON.stringify({ version: 1, type: 'chalk', chalk: [stroke(0), [1, 1, 'abc123def456', 'AAA=']] }))
  first.send(JSON.stringify({ version: 1, type: 'chalk', chalk: [stroke(0), stroke(1)] }))
  const drawn = await nextChalk(second)
  if (!same(drawn, [stroke(0), stroke(1)])) throw new Error(`chalk round-trip mismatch: ${JSON.stringify(drawn)}`)
  await wait(120)
  const drawer = await nextClock(first, () => true)
  if ('chalk' in drawer) throw new Error(`the drawer should not hear her own chalk back, got ${JSON.stringify(drawer.chalk)}`)
  for (let i = 2; i < 50; i += 8) first.send(JSON.stringify({ version: 1, type: 'chalk', chalk: Array.from({ length: 8 }, (_, k) => stroke(i + k)) }))
  await wait(120)
  const eighth = await open()
  const backlog = []
  while (backlog.length < 50) {
    const part = await nextChalk(eighth)
    if (part.length > 32) throw new Error(`a snapshot should carry at most 32 strokes, got ${part.length}`)
    backlog.push(...part)
  }
  if (new Set(backlog.map((t) => t[1])).size !== 50 || backlog.length !== 50) throw new Error(`newcomer should hear every stroke once: ${backlog.map((t) => t[1]).join()}`)
  eighth.close()
  // Alone, the clock lands to the minute, and one past the bound is dropped.
  second.close()
  await wait(120)
  first.send(JSON.stringify({ version: 1, type: 'clock', skipHours: 100 }))
  first.send(JSON.stringify({ version: 1, type: 'clock', skipHours: 12.25 }))
  const alone = await nextClock(first, (m) => m.skipHours !== 7)
  if (alone.skipHours !== 12.25 || alone.anchorMs !== clock.anchorMs) throw new Error(`a clock from a room of one should land within the bound, got ${alone.skipHours}`)
  console.log('net relay check: OK (the foot lerps with the head client-side; pose, hands, avatar, foot and a rider\'s place aboard round-trip, a three-number aboard from an older client too; malformed avatar dropped; music round-trips, a malformed one dropped, and the oldest client is named owner; a ping comes back with the relay\'s clock and the quickest trip\'s offset is believed, said to the relay\'s log settled and on a move; a diag line is logged beside its sender\'s address, id and device; room clock anchor and skip relayed, a saved hour lands only from a room of one or a room that all sleeps, and a sleeper\'s flag relays; hold, loose, lift and take relayed once, nothing between changes, a newcomer hears the room as it stands, the loose cap forgets the oldest; creature anchors and lured sets relayed once with the sender stamped, replaced not appended, malformed ones dropped, the whole map to a newcomer, the anchor cap forgets the oldest; a flare relayed once with its age, not to its shooter, malformed and repeated ones dropped, the sky to a newcomer; a recall likewise, the recalled flare gone from the sky a newcomer hears; a cave cap\'s burst likewise, not to its eater; a meal held to a mouth to that player alone, once, malformed and repeated ones dropped; trust relayed once, not to its teller, a malformed batch dropped, all of it to a newcomer; chalk likewise, a backlog trickled to a newcomer 32 a snapshot)')
  first.close()
  second.close()
} finally {
  server.kill('SIGTERM')
}
