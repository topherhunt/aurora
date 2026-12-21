// The house host (house-host.js): several clients in one leafkin house, each on its own frame time, their anchors and their hands' messages carried between them as the relay would, LAG_S late. What one sees of the residents the others see: who is home, where each is and what it does, and what a player on any of them hands it or says to it.
//
//   node scripts/check-house-host.mjs

import * as THREE from 'three'
import { keyHash } from '../src/sim/score.js'
import { CARRIERS } from '../src/v2/hands.js'
import { HouseHost } from '../src/v2/house-host.js'
import { setPuppetMode } from '../src/v2/render/baked-puppet.js'
import { makeSettledMaterial } from '../src/v2/render/puppet.js'
import { Residents } from '../src/v2/render/residents.js'
import { rollInterior } from '../src/v2/rooms/interior.js'
import { SEAT, biped, fakeHands, makeAsset } from './lib/leafkin-stand-in.mjs'

// The stand-in has no bake.
setPuppetMode('skinned')

let failures = 0
function check(ok, title, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? ' ok  ' : ' FAIL'} ${title}${detail ? `   ${detail}` : ''}`)
}

const LAG_S = 0.1
const TICK = 1 / 120
const AT = { ox: 500, oy: 20, oz: -300 }
const room = rollInterior({ seed: 5, index: 0, height: 5 })
const VILLAGERS = [{ id: 3, size: 1, pace: 1, feast: false }, { id: 4, size: 1.05, pace: 0.95, feast: false }]
const FAR = { x: AT.ox + 400, y: AT.oy, z: AT.oz }
const CENTRE = { x: AT.ox, y: AT.oy, z: AT.oz }
let longest = 0

/** What server/src/main.js validAnchor passes, stamped by a client of the longest id. */
function relayed(a, by, seconds) {
  const bad = a.length < 9 || a.length > 24 || !/^[a-z0-9:,-]{1,32}$/.test(a[0]) || !(a[1] <= seconds + 60 && a[1] >= seconds - 600) || a.slice(2, 6).some((v) => !Number.isFinite(v)) || !Number.isInteger(a[6]) || !/^[a-z]{1,12}$/.test(a[7]) || a[8] !== null || a.slice(9).some((v) => v !== null && !Number.isFinite(v))
  if (bad) throw new Error(`check-house-host: the relay would refuse ${JSON.stringify(a)}`)
  const out = JSON.parse(JSON.stringify(a))
  out[8] = 'c'.repeat(24)
  longest = Math.max(longest, JSON.stringify(out).length)
  out[8] = by
  return out
}

/** A room of players about one house: `seed` the village's, `trusting` the residents all trust them. */
class World {
  constructor(seed, trusting = true) {
    Object.assign(this, { seed, t: 1000, n: 0, mail: [], last: new Map(), clients: [], trusted: new Set(), trusting, inside: new Map(VILLAGERS.map((v) => [v.id, v])) })
  }

  /** A client called `id`, stepping every `every` ticks, her feet at `feet` (world), outside till enter(). */
  join(id, every, feet) {
    const hands = fakeHands()
    // No carrier free, so a feast never asks the stand-in for the fist it lacks.
    hands.carriers = CARRIERS
    hands.tag = keyHash(id).toString(16).padStart(8, '0')
    const c = { id, every, feet, hands, net: new HouseHost(), res: null, heard: [], lure: null }
    // hands-net.js: a thing entrusted, let fall or lifted, told to the others.
    hands.sent = (m) => this.post(c, m)
    const fall = hands.letFall, lift = hands.lift
    hands.letFall = (item, mine, ...v) => { fall(item, mine, ...v); if (mine) this.post(c, { type: 'fall', id: item.netId }) }
    hands.lift = (item) => { lift(item); this.post(c, { type: 'lift', id: item.netId }) }
    for (const a of this.last.values()) c.net.apply(a, this.t)
    this.clients.push(c)
    return c
  }

  post(from, m) { this.mail.push({ at: this.t + LAG_S, from, m }) }

  enter(c) {
    this.look(c, CENTRE)
    c.res = new Residents(new THREE.Scene(), room, { asset: makeAsset(), plain: makeSettledMaterial('villagers'), patch: () => {}, sitY: SEAT * biped.height, who: [...this.inside.values()], seed: this.seed, ...AT, hands: c.hands, mushrooms: { record: () => ({ kind: 'mushroom' }) }, take: c.hands.take, trade: () => ({ kind: 'stick' }), bite: () => {}, net: c.net, folk: (id) => VILLAGERS.find((v) => v.id === id) })
  }

  exit(c) { c.res.dispose(); c.res = null; c.feet = FAR }

  quit(c) { if (c.res !== null) this.exit(c); this.clients.splice(this.clients.indexOf(c), 1) }

  look(c, feet) {
    const peers = this.clients.filter((o) => o !== c).map((o) => ({ x: o.feet.x, y: o.feet.y + 1.2, z: o.feet.z, foot: o.feet.y, by: o.id }))
    c.net.update({ x: AT.ox, z: AT.oz, r: room.R + 1, floor: AT.oy - 0.5 }, feet, c.id, peers, this.t)
  }

  /** What `c` sees held up: hers, and the others' as hands.js lures has a peer's. */
  lures(c) {
    return this.clients.filter((o) => o.lure !== null && o.hands.held.includes(o.lure)).map((o) => (o === c ? o.lure : { ...o.lure, by: o.id }))
  }

  tick() {
    this.t += TICK
    this.n++
    for (const c of this.clients) {
      if (this.n % c.every !== 0) continue
      const due = this.mail.filter((e) => e.at <= this.t && e.from !== c && !(e.got ?? (e.got = new Set())).has(c))
      for (const e of due) { e.got.add(c); this.deliver(c, e.m) }
      const out = []
      c.net.pending(out)
      for (const a of out) {
        const sent = relayed(a, c.id, this.t)
        this.last.set(sent[0], sent)
        this.post(c, { type: 'anchor', a: sent })
      }
      if (c.res === null) continue
      this.look(c, c.feet)
      c.res.sync(this.inside)
      c.res.update(c.every * TICK, () => {}, c.feet, this.lures(c), (id) => this.trusting || this.trusted.has(id))
      for (const v of c.res.voices([])) c.heard.push(v.sound)
      for (const id of c.res.befriended([])) this.trusted.add(id)
    }
    if (this.n % 240 === 0) this.mail = this.mail.filter((e) => e.at > this.t - 2)
  }

  deliver(c, m) {
    if (m.type === 'anchor') { c.net.apply(m.a, this.t); return }
    const item = c.hands.loose.find((o) => o.netId === m.id)
    if (m.type === 'loose') { if (item === undefined) { const sent = c.hands.sent; c.hands.sent = null; c.hands.entrust({ kind: m.kind }, m.x, m.y, m.z, new THREE.Quaternion(), m.id).state = 'fall'; c.hands.sent = sent } }
    else if (m.type === 'fall') { if (item !== undefined) item.state = 'fall' }
    else c.hands.netLift(m.id)
  }

  run(s, each = null) { for (let i = 0; i < s / TICK; i++) { this.tick(); each?.() } }

  /** Runs till `done()`, for `s` seconds at most; whether it came. */
  till(done, s) { for (let i = 0; i < s / TICK; i++) { this.tick(); if (done()) return true } return false }
}

const by = (c, id) => c.res.all.find((r) => r.id === id)
const doing = (r) => [r.state, r.phase, r.clip, r.spot === null ? '' : r.spot.kind, r.gift === null ? '' : r.gift.act].join('.')
/** How two clients' houses compare while `s` seconds run: the share of the time each resident does the same on both, and the furthest apart one is drawn. */
function compare(w, a, b, s) {
  let n = 0, same = 0, far = 0, who = '', people = true
  w.run(s, () => {
    if (w.n % 12 !== 0) return
    const ids = (c) => c.res.all.filter((r) => r.state !== 'gone' && r.state !== 'leave').map((r) => r.id).sort((x, y) => x - y).join()
    if (ids(a) !== ids(b)) people = false
    for (const r of a.res.all) {
      const o = by(b, r.id)
      if (o === undefined || r.state === 'gone' || o.state === 'gone') continue
      n++
      if (doing(r) === doing(o)) same++
      const d = Math.hypot(r.pose.x - o.pose.x, r.pose.y - o.pose.y, r.pose.z - o.pose.z)
      if (d > far) { far = d; who = `${r.id} ${doing(r)} / ${doing(o)}` }
    }
  })
  return { same: same / n, far, who, people, text: `${(100 * same / n).toFixed(1)}% alike, ${far.toFixed(2)} m at most (${who})` }
}
const agree = (o) => o.same > 0.95 && o.far < 0.4
/** Where a player stands to face resident `r`, `off` m before it. */
const before = (r, off) => ({ x: AT.ox + r.x + Math.sin(r.heading) * off, y: AT.oy + r.y, z: AT.oz + r.z + Math.cos(r.heading) * off })
const over = (r, kind) => ({ kind, by: null, x: AT.ox + r.x, y: AT.oy + r.y + r.size * 0.5, z: AT.oz + r.z })
const hold = (c, lure) => { c.lure = lure; c.hands.held.length = 0; if (lure !== null) c.hands.held.push(lure) }
/** The village seed whose house has `n` homebodies. */
function seedWith(n) {
  for (let seed = 1; seed < 60; seed++) {
    const w = new World(seed), c = w.join('aaaa', 4, CENTRE)
    w.enter(c)
    if (c.res.all.length === VILLAGERS.length + n) return seed
  }
  throw new Error(`check-house-host: no house with ${n} homebodies`)
}
const FULL = seedWith(2), BARE = seedWith(0)

console.log('two and three in one house')
{
  const w = new World(FULL)
  const a = w.join('mmmm', 3, CENTRE)
  w.enter(a)
  w.run(20)
  const b = w.join('pppp', 5, CENTRE)
  w.enter(b)
  const people = (c) => c.res.all.map((r) => `${r.id} ${r.size.toFixed(4)} ${r.pace.toFixed(4)}`).sort().join('; ')
  check(people(a) === people(b) && a.res.all.length === 4, 'the same villagers and homebodies are home on both', people(b))
  check(a.res.all.every((r) => Math.hypot(r.x - by(b, r.id).x, r.z - by(b, r.id).z) < 0.4 && by(b, r.id).state === r.state), 'one coming in finds them where the first has them', a.res.all.map((r) => `${doing(r)} / ${doing(by(b, r.id))}`).join('; '))
  const two = compare(w, a, b, 180)
  check(agree(two) && two.people, 'over three minutes both see each do the same in the same place', two.text)
  check(!b.net.host && a.net.host, 'the lowest id decides')

  w.inside.delete(3)
  let left = new Set()
  w.till(() => { for (const c of [a, b]) if (by(c, 3) === undefined) left.add(c); return left.size === 2 }, 60)
  check(left.size === 2, 'a villager going out walks out on both')
  w.run(5)
  w.inside.set(3, VILLAGERS[0])
  w.run(1)
  const back = compare(w, a, b, 20)
  check(by(a, 3) !== undefined && by(b, 3) !== undefined && agree(back), 'one coming home comes in on both', back.text)

  const c = w.join('zzzz', 6, CENTRE)
  w.enter(c)
  w.run(1)
  const late = compare(w, b, c, 30)
  check(agree(late), 'a third come late agrees with the others', late.text)
  const was = a.res.all.map((r) => [r.id, r.x, r.z, r.state])
  w.quit(a)
  w.run(0.3)
  check(b.net.host && !c.net.host && was.every(([id, x, z]) => Math.hypot(by(b, id).x - x, by(b, id).z - z) < 0.8), 'the one deciding gone, the next takes over from where each was')
  const after = compare(w, b, c, 60)
  check(agree(after) && after.people, 'and the two left agree', after.text)
  const d = w.join('aaaa', 4, CENTRE)
  w.enter(d)
  w.run(1)
  check(d.net.host && !b.net.host, 'a lower id come in decides from then on')
  const low = compare(w, d, c, 60)
  check(agree(low) && low.people, 'and all agree with it', low.text)
  check([b, c, d].every((o) => people(o) === people(b)) && b.res.all.length === 4, 'the same four are still home on all three')
  for (const o of [b, c, d]) w.exit(o)
  w.run(30)
  w.enter(b)
  w.run(2)
  check(b.res.all.length === 4 && b.net.host && b.res.all.every((r) => Number.isFinite(r.x + r.y + r.z)), 'the house left empty and come back to goes on')
}

console.log('handed things by the one who does not decide')
{
  /** B gives villager 3 a `kind` until it does `act` with it: the world, both clients and it on each. */
  const give = (kind, act) => {
    for (let tries = 0; tries < 60; tries++) {
      const w = new World(BARE), a = w.join('aaaa', 3, FAR), b = w.join('bbbb', 4, CENTRE)
      a.feet = CENTRE
      w.enter(a)
      w.run(0.2 + tries * 0.3)
      w.enter(b)
      // The act is B's roll: another along its stream each try.
      for (let i = 0; i < tries; i++) b.res.rand()
      if (!w.till(() => by(a, 3).level === 0 && a.res.free(by(a, 3)) && by(a, 3).hold > 6, 90)) continue
      const ra = by(a, 3), rb = by(b, 3)
      hold(b, over(rb, kind))
      w.till(() => { if (b.lure !== null && b.hands.held.length > 0) { b.feet = before(rb, 1); Object.assign(b.lure, over(rb, kind)) } return rb.gift !== null }, 8)
      if (rb.gift?.act === act) return { w, a, b, ra, rb, id: rb.gift.id }
    }
    throw new Error(`check-house-host: no ${act} came up`)
  }
  const things = (c) => c.hands.loose.map((o) => `${o.rec.kind} ${o.netId} ${o.state}`).join()

  const ate = give('carrot', 'eat')
  ate.w.run(0.4)
  check(ate.ra.gift?.id === ate.id && things(ate.a) === things(ate.b) && ate.a.hands.loose[0].state === 'grip', 'a carrot from B is in its fist on both, the one thing', things(ate.a))
  check(ate.ra.about === ate.b.net.me && ate.rb.about === ate.b.net.me, 'and it faces B on both')
  ate.w.run(5)
  check(ate.a.hands.loose.length === 0 && ate.b.hands.loose.length === 0 && ate.ra.gift === null && ate.rb.gift === null && ate.a.heard.includes('leafkinSqueal') && ate.b.heard.includes('leafkinSqueal'), 'it eats it and squeals on both')

  const flung = give('bone', 'fling')
  flung.w.run(4)
  check([flung.a, flung.b].every((c) => c.hands.loose.length === 1 && c.hands.loose[0].state === 'fall' && c.heard.includes('leafkinScream')) && flung.a.hands.falls.length === 1, 'a bone is flung once, seen by both', things(flung.b))

  const swap = give('coin', 'swap')
  swap.w.till(() => swap.ra.phase === 'offer', 10)
  swap.w.run(0.5)
  check(swap.rb.phase === 'offer' && things(swap.a) === things(swap.b) && swap.b.hands.loose.length === 1 && swap.b.hands.loose[0].rec.kind === 'stick', 'its swap is held out as the one thing on both', things(swap.b))
  swap.b.hands.lift(swap.b.hands.loose[0])
  swap.w.run(1)
  check(swap.ra.gift === null && swap.rb.gift === null && swap.ra.phase !== 'sulk' && swap.a.hands.loose.length === 0, 'B takes it, and it is taken for both', doing(swap.rb))

  const hat = give('wreath', 'wear')
  hat.w.run(8)
  check(hat.ra.gift?.act === 'wear' && hat.rb.gift?.act === 'wear' && hat.rb.state !== 'gift', 'a wreath is worn about the house on both', doing(hat.rb))
  const worn = compare(hat.w, hat.a, hat.b, 20)
  check(agree(worn), 'and they agree on where', worn.text)
  hat.w.quit(hat.a)
  hat.w.run(10)
  check(hat.b.net.host && hat.rb.gift?.act === 'wear' && hat.b.hands.loose.length === 1, 'and still when A has gone')

  // Two at once: A has it talking as B's thing goes over.
  const both = give('carrot', 'eat')
  both.a.res.hold(both.ra)
  both.w.run(4)
  check(both.a.hands.loose.length === both.b.hands.loose.length && both.rb.gift === null && both.ra.gift === null, 'a thing given as another player takes it up is settled alike on both', `${things(both.a)} / ${things(both.b)}`)
}

console.log('a shy one, and talk')
{
  const w = new World(BARE, false), a = w.join('aaaa', 3, CENTRE), b = w.join('bbbb', 4, CENTRE)
  // The other trusts them for now, so only the one comes to the mushroom.
  w.trusted.add(4)
  // A out of everyone's way, up at the roof.
  a.feet = { ...CENTRE, y: CENTRE.y + 4 }
  w.enter(a); w.enter(b)
  const off = { ...CENTRE, y: CENTRE.y + 4 }
  b.feet = off
  const up = () => by(a, 3).level === 0 && a.res.free(by(a, 3)) && by(a, 3).hold > 4
  w.till(up, 200)
  const ra = by(a, 3), rb = by(b, 3)
  b.feet = before(rb, 1.2)
  w.run(3)
  const facing = (r) => Math.cos(Math.atan2(b.feet.x - AT.ox - r.x, b.feet.z - AT.oz - r.z) - r.heading)
  check(ra.state === 'cower' && rb.state === 'cower' && facing(ra) > 0.95 && facing(rb) > 0.95, 'one that does not trust them cowers from B on both', `${ra.state} ${rb.state}, ${facing(ra).toFixed(2)} ${facing(rb).toFixed(2)}`)
  const g = room.ringPts.reduce((p, q) => (Math.hypot(q.x - ra.x, q.z - ra.z) > Math.hypot(p.x - ra.x, p.z - ra.z) ? q : p))
  b.feet = { x: AT.ox + g.x, y: AT.oy, z: AT.oz + g.z }
  hold(b, { kind: 'mushroom', by: null, x: b.feet.x, y: b.feet.y + 1, z: b.feet.z })
  const came = w.till(() => rb.state === 'court' && rb.phase === 'wait', 30)
  check(came && ra.state === 'court', "B's mushroom draws it round the ring on both", `${doing(ra)} / ${doing(rb)}`)
  Object.assign(b.lure, over(rb, 'mushroom'))
  w.run(1)
  check(b.hands.eaten.length === 1 && a.hands.eaten.length === 0 && ra.feast && rb.feast && w.trusted.has(3) && ra.state !== 'court', 'held over it, it takes the mushroom out of B\'s hand and goes to eat it on both', `${doing(ra)} / ${doing(rb)}`)
  hold(b, null)
  b.feet = off

  // The other, frightened.
  w.trusted.delete(4)
  const sa = by(a, 4), sb = by(b, 4)
  w.till(() => sa.level === 0 && a.res.free(sa) && sa.hold > 4, 200)
  hold(b, { kind: 'bone', by: null, x: 0, y: 0, z: 0 })
  b.feet = before(sb, 1.5)
  Object.assign(b.lure, { x: b.feet.x, y: b.feet.y + 1, z: b.feet.z })
  const looked = w.till(() => sb.state === 'spook', 4)
  check(looked && sa.state === 'spook', "B's bone frightens one on both", `${doing(sa)} / ${doing(sb)}`)
  hold(b, null)
  b.feet = off
  const calm = compare(w, a, b, 30)
  check(agree(calm), 'and both see where it runs', calm.text)

  w.trusting = true
  w.till(() => ra.level === 0 && a.res.free(ra) && ra.hold > 4, 300)
  b.feet = before(rb, 1)
  w.run(0.1)
  check(b.res.talkers([]).includes(rb), 'B can talk with one on its floor', doing(rb))
  b.res.hold(rb)
  check(b.res.held(rb) && b.res.arrived(rb), 'held at once on B')
  w.run(1)
  a.feet = before(ra, 1.4)
  w.run(1)
  check(b.res.held(rb) && ra.state === 'her' && ra.her.who === b.net.me && !a.res.held(ra) && !a.res.talkers([]).includes(ra) && facing(ra) > 0.95, 'and stood talking to B on A, who cannot take it up', doing(ra))
  b.res.gesture(rb, 'wave')
  w.run(0.5)
  check(ra.clip === 'wave' && rb.clip === 'wave', "its gesture to B is A's to see", `${ra.clip} / ${rb.clip}`)
  w.run(20)
  check(b.res.held(rb) && b.res.arrived(rb), 'the talk goes on as long as B does')
  b.res.release(rb)
  w.run(0.5)
  check(!b.res.held(rb) && ra.her === null && ra.state !== 'her' && rb.state === ra.state, 'let go, it goes back about its home on both', `${doing(ra)} / ${doing(rb)}`)

  a.feet = { ...CENTRE, y: CENTRE.y + 4 }
  w.till(() => ra.level === 0 && a.res.free(ra) && ra.hold > 4, 300)
  b.feet = { ...CENTRE, x: CENTRE.x + room.ring.x + room.ring.r, z: CENTRE.z + room.ring.z }
  w.run(0.1)
  const agreed = b.res.approach(rb, 1.2)
  const met = w.till(() => b.res.arrived(rb), 30)
  w.run(0.3)
  check(agreed && met && ra.her?.who === b.net.me && Math.abs(Math.hypot(AT.ox + ra.x - b.feet.x, AT.oz + ra.z - b.feet.z) - 1.2) < 0.2, 'sent to B it comes round the ring on both', `${doing(ra)} / ${doing(rb)}`)
  w.exit(b)
  w.run(0.5)
  check(ra.her === null, 'B gone from the house, it is let go')
}

check(longest <= 256, 'every anchor fits the relay', `${longest} bytes`)
console.log(failures === 0 ? '\nall ok' : `\n${failures} failing`)
process.exit(failures === 0 ? 0 : 1)
