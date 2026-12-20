// Node-side gate for the sleigh (src/v2/sleighs.js): motion, sync, harness, cargo.
//
//   node scripts/check-sleighs.mjs

import { Lasting } from '../src/v2/lasting.js'
import { Sleighs, STEP_S, HOLD_M, V_MAX, MAX_SLEIGHS, WRITE_HZ, RUNNER, BED, poseMatrix, toWorld } from '../src/v2/sleighs.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

// ---- a room: one real Lasting a client, each write told to the others at once -

function makeRoom() {
  const clients = []
  let now = 1_000_000
  const room = {
    client() {
      const store = new Lasting(() => ++now), set = store.set.bind(store)
      store.sets = 0
      store.set = (id, data) => {
        store.sets++
        set(id, data)
        store.flush((list) => { for (const o of clients) if (o !== store) o.merge(list); return true })
      }
      if (clients.length > 0) store.merge(clients[0].save())
      clients.push(store)
      return store
    },
    get: (id) => clients[0].get(id),
  }
  return room
}

const flat = () => 0
const never = () => false
const mk = (room, over = {}) => {
  const store = over.store ?? room.client()
  const world = {
    lead: null,
    here: new Set(['p:me', 'p:you', 'd:k1', 'd:k2']),
    blocked: never,
    ground: flat,
    ...over.world,
  }
  const s = new Sleighs({
    store,
    playerId: over.id ?? 'me',
    groundAt: (x, z) => world.ground(x, z),
    blockedAt: (x, z, r) => world.blocked(x, z, r),
    present: (pb) => world.here.has(pb),
    leadOf: (pb) => (typeof world.lead === 'function' ? world.lead(pb) : world.lead),
    ownsDeer: (k) => (over.owns ?? ['k1']).includes(k),
    snowAt: (x) => x > 100,
  })
  return { s, world, store }
}

function run(s, seconds, hz, each) {
  const dt = 1 / hz
  const n = Math.round(seconds * hz)
  for (let i = 0; i < n; i++) {
    each?.(i * dt)
    s.update(dt)
  }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

// ---- never sideways -----------------------------------------------------------

{
  const room = makeRoom()
  const { s, world } = mk(room)
  s.spawn('s:a', 0, 0, 0)
  s.clickFront('s:a', { handEmpty: true, hand: 0 })
  let t = 0
  world.lead = () => ({ x: 8 * Math.sin(t * 0.7), y: 1, z: 8 * Math.cos(t * 0.5) + 3 })
  const sl = s.get('s:a')
  let worst = 0, last = { ...sl.d }, travelled = 0
  const dt = 1 / 90
  for (let i = 0; i < 90 * 40; i++) {
    t += dt
    s.update(dt)
    const dx = sl.d.x - last.x, dz = sl.d.z - last.z
    const step = Math.hypot(dx, dz)
    const yawMid = last.yaw + ((sl.d.yaw - last.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) / 2
    const lateral = Math.abs(dx * Math.cos(yawMid) - dz * Math.sin(yawMid))
    if (step > 1e-4) worst = Math.max(worst, lateral / step)
    travelled += step
    last = { ...sl.d }
  }
  check(travelled > 30, 'it follows a lead round a circle', `${travelled.toFixed(1)} m travelled`)
  check(worst < 0.05, 'never sideways: lateral part of every step under 5%', `worst ${(worst * 100).toFixed(2)}%`)
}

// ---- settles at the right distance ------------------------------------------

for (const [pb, hold] of [['p:me', HOLD_M.p], ['d:k1', HOLD_M.d]]) {
  const room = makeRoom()
  const { s, world } = mk(room)
  s.spawn('s:a', 0, 0, 0)
  const sl = s.get('s:a')
  if (pb === 'p:me') s.clickFront('s:a', { handEmpty: true, hand: 0 })
  else {
    s.clickFront('s:a', { handEmpty: true, hand: 0 })
    s.clickDeer({ key: 'k1', ownerId: 'me', harnessable: true })
  }
  world.lead = { x: 6, y: 1, z: 2 }
  run(s, 15, 72)
  const d = dist(sl.d, world.lead)
  check(Math.abs(d - hold) < 0.15, `${pb === 'p:me' ? 'behind a hand' : 'behind a deer'}: settles at ${hold} m`, `${d.toFixed(3)} m`)
  check(s.speed(sl) === 0, '  and has come to a stop')
  const brg = Math.atan2(world.lead.x - sl.d.x, world.lead.z - sl.d.z)
  check(Math.abs(Math.atan2(Math.sin(brg - sl.d.yaw), Math.cos(brg - sl.d.yaw))) < 0.1, '  and its front is toward the lead')
}

// ---- catches up after 20 m ---------------------------------------------------

{
  const room = makeRoom()
  const { s, world } = mk(room)
  s.spawn('s:a', 0, 0, 0)
  s.clickFront('s:a', { handEmpty: true, hand: 0 })
  world.lead = { x: 0, y: 1, z: 20 }
  const sl = s.get('s:a')
  let minD = Infinity, vmax = 0, boings = 0, tReach = null
  run(s, 14, 72, (t) => {
    const d = dist(sl.d, world.lead)
    minD = Math.min(minD, d)
    vmax = Math.max(vmax, s.speed(sl))
    if (tReach === null && d < HOLD_M.p + 0.3) tReach = t
  })
  const ev = []
  check(tReach !== null && tReach < 8, 'after a 20 m gap it is back at the hold within 8 s', `${tReach?.toFixed(1)} s`)
  check(minD > HOLD_M.p - 0.4, 'it does not overshoot wildly', `closest ${minD.toFixed(2)} m, hold ${HOLD_M.p}`)
  check(vmax <= V_MAX + 1e-6, 'it never exceeds V_MAX', `${vmax.toFixed(2)}`)
  void ev, boings
  // boing event fires once as the spring takes hold
  const room2 = makeRoom()
  const w = mk(room2)
  w.s.spawn('s:a', 0, 0, 0)
  w.s.clickFront('s:a', { handEmpty: true, hand: 0 })
  w.world.lead = { x: 0, y: 1, z: 20 }
  let n = 0
  run(w.s, 10, 72, () => {})
  const w2 = mk(makeRoom())
  w2.s.spawn('s:a', 0, 0, 0)
  w2.s.clickFront('s:a', { handEmpty: true, hand: 0 })
  w2.world.lead = { x: 0, y: 1, z: 20 }
  for (let i = 0; i < 720; i++) n += w2.s.update(1 / 72).filter((e) => e.type === 'boing').length
  check(n === 1, 'one boing event as the spring takes hold', `${n}`)
}

// ---- never rests in a blocked disc -----------------------------------------

{
  const room = makeRoom()
  const trunk = { x: 0, z: 5, r: 1.2 }
  const blocked = (x, z, r) => Math.hypot(x - trunk.x, z - trunk.z) < trunk.r + r
  const { s, world } = mk(room, { world: { blocked } })
  s.spawn('s:a', 0, -3, 0)
  s.clickFront('s:a', { handEmpty: true, hand: 0 })
  // the hold point (1.8 m short of a lead at z 6.8) is inside the trunk's disc
  world.lead = { x: 0, y: 1, z: 7 }
  const sl = s.get('s:a')
  let passedThrough = false
  run(s, 20, 72, () => { if (blocked(sl.d.x, sl.d.z, 0)) passedThrough = true })
  check(passedThrough, 'it may pass over a trunk while moving')
  const rest = { x: sl.d.x, z: sl.d.z }
  check(!blocked(rest.x, rest.z, 0.8), 'it does not rest inside the trunk', `${rest.x.toFixed(2)}, ${rest.z.toFixed(2)}`)
  const before = { ...sl.d }
  run(s, 3, 72)
  check(dist(before, sl.d) < 0.01, '  and stays put (no dither)', `${dist(before, sl.d).toFixed(4)} m`)
  check(s.speed(sl) === 0, '  and is at rest')
  check(dist(sl.d, world.lead) < HOLD_M.p + 0.2, '  and still within reach of the lead', `${dist(sl.d, world.lead).toFixed(2)} m`)
}

// ---- tilt on a known plane -----------------------------------------------------

{
  const room = makeRoom()
  const a = 0.3, b = -0.15
  const { s } = mk(room, { world: { ground: (x, z) => 2 + a * x + b * z } })
  const yaw = 0.7
  s.spawn('s:a', 4, -2, yaw)
  run(s, 3, 90)
  const sl = s.get('s:a')
  const pitch = Math.atan(a * Math.sin(yaw) + b * Math.cos(yaw))
  const roll = Math.atan(a * Math.cos(yaw) - b * Math.sin(yaw))
  check(Math.abs(sl.d.pitch - pitch) < 1e-3, 'pitch matches the plane under the runners', `${sl.d.pitch.toFixed(4)} vs ${pitch.toFixed(4)}`)
  check(Math.abs(sl.d.roll - roll) < 1e-3, 'roll matches the plane', `${sl.d.roll.toFixed(4)} vs ${roll.toFixed(4)}`)
  check(Math.abs(sl.d.y - (2 + a * 4 + b * -2)) < 1e-3, 'it sits at the plane height', `${sl.d.y.toFixed(4)}`)
  const m = sl.matrix
  check(Math.abs(m[9] - Math.sin(pitch)) < 1e-3, 'the matrix front tips up by the pitch')
  const upDotNormal = (m[4] * -a + m[5] + m[6] * -b) / Math.hypot(a, 1, b)
  check(upDotNormal > 0.999, 'the matrix up is the plane normal', upDotNormal.toFixed(5))
  void RUNNER
}

// ---- 72 Hz against 90 Hz -------------------------------------------------------

{
  const out = []
  for (const hz of [72, 90]) {
    const room = makeRoom()
    const { s, world } = mk(room, { world: { ground: (x, z) => Math.sin(x * 0.4) * Math.cos(z * 0.3) } })
    s.spawn('s:a', 0, 0, 0)
    s.clickFront('s:a', { handEmpty: true, hand: 0 })
    let t = 0
    world.lead = () => ({ x: 7 * Math.sin(t * 0.5), y: 1, z: 7 * Math.sin(t * 0.3) + 4 })
    const dt = 1 / hz
    const n = Math.round(12 * hz)
    for (let i = 0; i < n; i++) { t += dt; s.update(dt) }
    out.push({ ...s.get('s:a').d })
  }
  const d = dist(out[0], out[1])
  check(d < 0.3, 'the same place at 72 and 90 Hz', `${d.toFixed(3)} m`)
  check(Math.abs(out[0].yaw - out[1].yaw) < 0.15, '  and the same heading', `${Math.abs(out[0].yaw - out[1].yaw).toFixed(3)} rad`)
}

// ---- newest four only -----------------------------------------------------------

{
  const room = makeRoom()
  const { s } = mk(room)
  for (let i = 0; i < 6; i++) s.spawn(`s:${i}`, i * 5, 0, 0)
  const ids = s.list().map((x) => x.id).sort()
  check(ids.length === MAX_SLEIGHS && ids.join() === 's:2,s:3,s:4,s:5', 'only the 4 newest stamps exist', ids.join())
  // a late joiner sees the same four
  const j = mk(room, { id: 'you' })
  check(j.s.list().map((x) => x.id).sort().join() === ids.join(), 'a joiner reads the same four from the store')
  // a newer rewrite of an old one brings it back and pushes another out
  const room2 = makeRoom()
  const c = room2.client()
  for (let i = 0; i < 4; i++) c.set(`s:${i}`, ['me', i, 0, 0, 0, 0, 0, ''])
  const a = mk(room2, { store: c })
  c.set('s:9', ['you', 0, 0, 0, 0, 0, 0, ''])
  check(a.s.list().map((x) => x.id).sort().join() === 's:1,s:2,s:3,s:9', 'a newer entry from a peer pushes the oldest out')
  let threw = false
  try { c.set('s:bad', ['x']) } catch { threw = true }
  check(threw, 'a malformed entry fails loudly')
}

// ---- peers converge, write rate -----------------------------------------------

{
  const room = makeRoom()
  const A = mk(room, { id: 'me' })
  const B = mk(room, { id: 'you' })
  A.s.spawn('s:a', 0, 0, 0)
  const slA = A.s.get('s:a'), slB = B.s.get('s:a')
  check(!!slB, 'a peer learns of the sleigh from the store')
  A.s.clickFront('s:a', { handEmpty: true, hand: 0 })
  let t = 0
  A.world.lead = () => ({ x: 6 * Math.sin(t * 0.6), y: 1, z: 6 * Math.cos(t * 0.6) + 8 })
  const hz = 72
  const w0 = A.store.sets ?? 0
  let worstLag = 0
  for (let i = 0; i < 12 * hz; i++) {
    t += 1 / hz
    A.s.update(1 / hz)
    B.s.update(1 / hz)
    if (t > 3) worstLag = Math.max(worstLag, dist(slA.d, slB.d))
  }
  const movingWrites = A.store.sets - w0
  check(movingWrites <= WRITE_HZ * 12 + 3, 'writes are at most 5 a second while moving', `${movingWrites} in 12 s`)
  check(worstLag < 1.2, 'the peer trails the mover by under 1.2 m in motion', `${worstLag.toFixed(2)} m`)
  A.world.lead = { x: 3, y: 1, z: 3 }
  run(A.s, 0.01, hz)
  for (let i = 0; i < 12 * hz; i++) { A.s.update(1 / hz); B.s.update(1 / hz) }
  check(dist(slA.d, slB.d) < 0.03, 'at rest the peer lands on the mover', `${dist(slA.d, slB.d).toFixed(4)} m`)
  check(Math.abs(slA.d.pitch - slB.d.pitch) < 0.01 && Math.abs(slA.d.yaw - slB.d.yaw) < 0.02, '  with the same heading and pitch', `${slA.d.pitch} ${slB.d.pitch} ${slA.d.yaw} ${slB.d.yaw}`)
  const w1 = A.store.sets
  for (let i = 0; i < 5 * hz; i++) { A.s.update(1 / hz); B.s.update(1 / hz) }
  check(A.store.sets === w1, 'nothing is written once it is at rest', `${A.store.sets - w1} writes`)
  const e = room.get('s:a')
  check(Math.abs(e.data[1] - slA.d.x) < 0.02 && Math.abs(e.data[3] - slA.d.z) < 0.02, '  and the last write is where it rests')
}

// ---- harness ---------------------------------------------------------------------

{
  const room = makeRoom()
  const A = mk(room, { id: 'me', owns: ['k1'] })
  const B = mk(room, { id: 'you', owns: ['k2'] })
  A.s.spawn('s:a', 0, 0, 0)
  A.s.spawn('s:b', 9, 0, 0)
  let r = A.s.clickFront('s:a', { handEmpty: false, hand: 1 })
  check(!r.ok && r.refusal === 'hand-full', 'a full hand cannot take the rein')
  r = A.s.clickDeer({ key: 'k1', ownerId: 'me', harnessable: true })
  check(!r.ok && r.refusal === 'no-rein', 'a deer is refused without a rein')
  r = A.s.clickFront('s:a', { handEmpty: true, hand: 1 })
  check(r.ok && r.action === 'attach' && room.get('s:a').data[7] === 'p:me', 'an empty hand on the front attaches the rein')
  r = A.s.clickFront('s:b', { handEmpty: true, hand: 0 })
  check(!r.ok && r.refusal === 'rein-held-elsewhere', 'only one rein at a time')
  r = B.s.clickFront('s:a', { handEmpty: true, hand: 0 })
  check(!r.ok && r.refusal === 'pulled-by-other', 'a peer cannot take a held rein')
  A.world.lead = { x: 0, y: 1, z: 2 }
  A.world.hand = null
  check(A.s.reins(A.s.get('s:a')).length === 1, 'a hand rein is one segment')
  r = A.s.clickDeer({ key: 'k1', ownerId: 'me', harnessable: false })
  check(!r.ok && r.refusal === 'not-harnessable', 'a deer that is not harnessable is refused')
  r = A.s.clickDeer({ key: 'k1', ownerId: 'me', harnessable: true })
  check(r.ok && room.get('s:a').data[7] === 'd:k1', 'a harnessable deer takes the rein over')
  const segs = A.s.reins(A.s.get('s:a'))
  check(segs.length === 2 && segs.every((q) => q.length === 7 && q.every(Number.isFinite)), 'a deer rein is two finite segments of 7 numbers')
  check(segs.every((q) => q[6] >= 0 && q[6] <= 0.35), '  with a sag in range')
  r = A.s.clickFront('s:b', { handEmpty: true, hand: 0 })
  check(r.ok, 'the free hand can take another sleigh')
  r = A.s.clickDeer({ key: 'k1', ownerId: 'me', harnessable: true })
  check(!r.ok && r.refusal === 'deer-busy', 'a deer already pulling is busy')
  r = A.s.clickFront('s:b', { handEmpty: true, hand: 0 })
  check(r.ok && r.action === 'detach' && room.get('s:b').data[7] === '', 'clicking the front again detaches')
  // a new connection gives her a new id
  A.s.clickFront('s:b', { handEmpty: true, hand: 0 })
  A.s.rename('me2')
  check(room.get('s:b').data[0] === 'me2' && room.get('s:b').data[7] === 'p:me2' && A.s.myRein !== null, 'a new id keeps the rein in her hand')
  A.s.rename('me')
  A.s.clickFront('s:b', { handEmpty: true, hand: 0 })
  // a deer owned by a peer is handed to that peer's client
  A.s.clickFront('s:b', { handEmpty: true, hand: 0 })
  A.s.clickDeer({ key: 'k2', ownerId: 'you', harnessable: true })
  check(room.get('s:b').data[0] === 'you' && room.get('s:b').data[7] === 'd:k2', 'a peer-owned deer makes the peer the mover')
  // a vanished puller lets go
  B.world.here.delete('d:k2')
  B.s.update(0.016)
  check(room.get('s:b').data[7] === 'd:k2', 'a puller out of sight a moment keeps the rein')
  run(B.s, 2.2, 72)
  check(room.get('s:b').data[7] === '', 'a puller who vanished lets go')
  // a rein with no hand holding it is released on load
  const c = room.client()
  c.set('s:z', ['me', 0, 0, 20, 0, 0, 0, 'p:me'])
  const C = mk(room, { store: c, id: 'me' })
  void C
  check(room.get('s:z').data[7] === '', 'a stored hand rein nobody holds is let go')
}

// ---- cargo, picks, sound ----------------------------------------------------------

{
  const room = makeRoom()
  const A = mk(room, { id: 'me' })
  A.s.spawn('s:a', 0, 0, 0.5)
  const sl = A.s.get('s:a')
  A.s.update(0.1)
  check(A.s.canLoad('s:a').ok, 'a still sleigh can be loaded')
  const bp = A.s.bedPose(sl)
  const want = toWorld(sl.matrix, BED.x, BED.y, BED.z)
  check(Math.hypot(bp[12] - want[0], bp[13] - want[1], bp[14] - want[2]) < 1e-9 && bp[0] === sl.matrix[0], 'the bed matrix is the drawn sleigh matrix at the bed')
  room.client().set('t:1_2', ['load', 'me', 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 's:a'])
  check(A.s.cargoOf('s:a') === '1_2' || A.s.cargoOf('s:a') === 't:1_2', 'cargo is read from the tree entry', String(A.s.cargoOf('s:a')))
  const f = A.s.canLoad('s:a')
  check(!f.ok && f.refusal === 'full', 'at most one tree')
  A.s.clickFront('s:a', { handEmpty: true, hand: 0 })
  A.world.lead = { x: 0, y: 1, z: 15 }
  A.s.update(0.2)
  const mv = A.s.canUnload('s:a')
  check(!mv.ok && mv.refusal === 'moving', 'cargo is refused while the sleigh pulls away')
  // cargo rides the bed exactly as it goes
  let worst = 0
  run(A.s, 4, 72, () => {
    const q = A.s.bedPose(sl)
    const w = toWorld(sl.matrix, BED.x, BED.y, BED.z)
    worst = Math.max(worst, Math.hypot(q[12] - w[0], q[13] - w[1], q[14] - w[2]))
  })
  check(worst < 1e-9, 'the bed pose follows the sleigh exactly through a drive', `${worst}`)
  A.world.lead = { x: 0, y: 1, z: 40 }
  run(A.s, 1.5, 72)
  const g = A.s.gliding()
  check(g.length === 1 && g[0].speed > 1 && g[0].snow === false, 'a moving sleigh is listed gliding, on grass', JSON.stringify(g[0]))
  const E = mk(makeRoom(), { id: 'me' })
  E.s.spawn('s:s', 300, 0, 0)
  E.s.clickFront('s:s', { handEmpty: true, hand: 0 })
  E.world.lead = { x: 300, y: 1, z: 10 }
  E.s.update(0.5); E.s.update(0.5)
  const gs = E.s.gliding()
  check(gs.length === 1 && gs[0].snow === true, 'on snow it says snow')
  // picks
  const m = sl.matrix
  const fr = toWorld(m, 0, 0.5, 1.0)
  const fwd = [m[8], m[9], m[10]]
  const hit = A.s.pickRay(fr[0] + fwd[0] * 3, fr[1] + fwd[1] * 3 + 0.1, fr[2] + fwd[2] * 3, -fwd[0], -fwd[1], -fwd[2], 10)
  check(hit?.id === 's:a' && hit.part === 'front', 'a ray at the front picks the front')
  const bd = toWorld(m, 0, 0.45, -0.2)
  const hit2 = A.s.pickRay(bd[0], bd[1] + 3, bd[2], 0, -1, 0, 10)
  check(hit2?.id === 's:a' && hit2.part === 'bed', 'a ray from above picks the bed')
  check(A.s.pickRay(0, 50, 0, 1, 0, 0, 10) === null, 'a ray at nothing picks nothing')
  const nh = A.s.nearHand(bd[0], bd[1] + 0.3, bd[2], 0.4)
  check(nh?.part === 'bed' && nh.dist < 0.4, 'a hand over the bed is in reach of the bed')
  check(A.s.nearHand(0, 40, 0, 0.4) === null, 'a far hand reaches nothing')
}

// ---- a matrix is a rotation -----------------------------------------------------

{
  const m = poseMatrix({ x: 1, y: 2, z: 3, yaw: 1.1, pitch: 0.3, roll: -0.2 })
  const dot = (i, j) => m[i * 4] * m[j * 4] + m[i * 4 + 1] * m[j * 4 + 1] + m[i * 4 + 2] * m[j * 4 + 2]
  check([dot(0, 0), dot(1, 1), dot(2, 2)].every((v) => Math.abs(v - 1) < 1e-12) && [dot(0, 1), dot(0, 2), dot(1, 2)].every((v) => Math.abs(v) < 1e-12), 'the pose matrix is orthonormal')
  check(Math.abs(m[8] - Math.sin(1.1) * Math.cos(0.3)) < 1e-9, 'yaw 0 faces +z, a positive yaw turns toward +x')
}

console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
