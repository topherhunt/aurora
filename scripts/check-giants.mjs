// Gates for the green giants (src/v2/render/giants.js; DESIGN.md §41), in a labyrinth sited on flat synthetic ground.
//
//   node scripts/check-giants.mjs
//
// Three to a labyrinth, one a metre over the posts and two half as tall. The round: from the middle through every cell and back,
// closed-form, the same on two clients at two frame rates, never out of the maze. Her: seen ahead within NOTICE_M, not behind,
// not high on a tower. The tall one never holds, eats or comes to be fed: it chases and strikes her until a flare, a spider or her
// sword scares it. The half-sized pick, carry and munch carrots, do not see her through a wall, come to be fed the food in her hand,
// and at her empty-handed scream, at most once in SCREAM_EVERY_S, drop what they hold and flee. The room: an anchor a second while
// live, and a peer that hears them has the giant doing the same.

import * as THREE from 'three'
import { Labyrinths, POST_HEIGHT, layLabyrinth } from '../src/v2/layers/labyrinths.js'
import { Giants, roundOf, roundAt, ROUND_SPEED, STOMP_SPEED, HEIGHT_M, SIZES, REACH_M, BLOW, MUSHROOM, NONE, NOTICE_M, FORGET_M, ABOVE_M, ANCHOR_S, NOTICE_HALF, SCARE_M, COWER_S, FLEE_S, STARTLE_S, DREAD_M, SCREAM_EVERY_S, MUNCH_S, PICK_S, FED_S, PATIENCE_S, reachOf, standOf } from '../src/v2/render/giants.js'
import { CRITTER_GLB } from '../src/v2/render/critters.js'
import { setPuppetMode } from '../src/v2/render/baked-puppet.js'
import { readGlb } from '../tools/creatures/apply-rig-edit.mjs'

setPuppetMode('skinned')

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

const ground = {
  scatterAt: (x, z, cell, out) => { out.h = 0; out.tan = 0; return out },
  layers: { lakes: { levelAt: () => null }, paths: { riverLevelAt: () => null, nearest: () => null }, labyrinthSites: [layLabyrinth({ k: 0, cx: 0, cz: 0, toX: 0, toZ: 1, seed: 11 })] },
}
const labyrinths = new Labyrinths({ seed: 11, ground })
const site = labyrinths.siteAt(0, 0)
const m = labyrinths.mazeOf(site)
const total = m.cells.length
const walk = { heightAt: () => 0, normalAt: (x, z, e, out) => { out.x = 0; out.y = 1; out.z = 0; return out } }

// A stand-in body on the shipped yeti's numbers: a box on a root, a spine and two three-joint legs, carrying every clip at its shipped length.
const { json } = readGlb(new URL(`../public/${CRITTER_GLB.snowman}`, import.meta.url))
const biped = json.scenes[json.scene ?? 0].extras.biped
function makeAsset() {
  const root = new THREE.Bone()
  const spine = new THREE.Bone()
  spine.name = 'Spine'
  root.add(spine)
  const bones = [root, spine], legs = []
  for (const id of ['L', 'R']) {
    const chain = ['Hip', 'Knee', 'Foot'].map((n) => { const b = new THREE.Bone(); b.name = `${n}${id}`; return b })
    chain[0].position.set(0, biped.height * 0.55, (id === 'L' ? 0.3 : -0.3) * biped.width)
    chain[1].position.set(biped.height * 0.1, -biped.height * 0.27, 0)
    chain[2].position.set(-biped.height * 0.1, -biped.height * 0.26, 0)
    root.add(chain[0]); chain[0].add(chain[1]); chain[1].add(chain[2])
    bones.push(...chain)
    legs.push({ id, chain: chain.map((b) => b.name) })
  }
  // The wrist and knuckle its fist is found by.
  for (const [n, y] of [['bone_13', 0.29], ['bone_14', 0.2]]) { const b = new THREE.Bone(); b.name = n; b.position.set(0, biped.height * y, 0); root.add(b); bones.push(b) }
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()))
  const tiers = [(() => {
    const g = new THREE.BoxGeometry(biped.span, biped.height, biped.width).translate(0, biped.height / 2, 0)
    const n = g.getAttribute('position').count
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4))
    return g
  })()]
  const clips = json.animations.map((a) => {
    const dur = Math.max(...a.samplers.map((s) => json.accessors[s.input].max[0]))
    return new THREE.AnimationClip(a.name, dur, [new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, dur], [0, 0, 0, 1, 0, 0, 0, 1])])
  })
  return { root, skeleton, tiers, clips, map: null, extras: biped, ...biped, legs }
}
// Hands that only tell what their carriers were asked.
const record = (kind) => ({ record: (n) => ({ kind, variant: n % 7 }) })
function makeHands() {
  const log = []
  return {
    log,
    carriers: 0,
    carry(key, span) {
      this.carriers++
      const c = { key, span, kind: null, at: null, scattered: false, released: false, add: (rec) => { c.kind = rec.kind }, grip: (x, y, z) => { c.at = [x, y, z] }, scatter: () => { c.scattered = true }, release: () => { c.released = true; this.carriers-- } }
      log.push(c)
      return c
    },
  }
}
const make = () => new Giants(new THREE.Scene(), labyrinths, { walk, hands: makeHands(), carrots: record('carrot'), mushrooms: record('mushroom'), asset: makeAsset() })
const FAR = [site.cx + 100, 1.6, site.cz]
const step = (g, t0, t1, fps, her = FAR, { lures = [], each = null, feed = () => { throw new Error('fed unasked') } } = {}) => {
  for (let t = t0; t <= t1 + 1e-9; t += 1 / fps) { g.update(her[0], her[1], her[2], t, [], 1 / fps, lures, feed); if (each) each(t) }
}
// Giant `i` of the labyrinth.
const giantOf = (g, i = 0) => g.slots.find((c) => c.laid && c.key === `gg:${site.rx},${site.rz}${i ? `,${i}` : ''}`)
const alone = (g, c) => { for (const o of g.slots) if (o.laid && o !== c) g._unlay(o) }
const nodeOf = (c) => labyrinths.nodeAt(site, c.sx, c.sz)
// Whether the straight line between two points runs through a wall.
const walled = (x0, z0, x1, z1) => {
  for (let f = 0; f <= 1; f += 0.005) if (labyrinths.wallAt(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f)) return true
  return false
}
// Her head `d` m along the line ahead of the giant (`side` 1) or behind it (-1), turned `off` radians off its heading.
function herAt(c, side, d, off = 0) {
  return [c.sx + Math.cos(c.sh + off) * d * side, 1.6, c.sz - Math.sin(c.sh + off) * d * side]
}
// Giant `i` alone on a fresh client at the first second from `t0` that `ok(c)` holds: { g, c, t }.
function when(i, ok, t0 = 1000) {
  const g = make()
  step(g, t0, t0, 20)
  const c = giantOf(g, i)
  alone(g, c)
  let t = t0
  for (; !ok(c); t += 0.25) {
    if (t > t0 + 2000) throw new Error('check-giants: no such moment in 2000 s')
    step(g, t, t + 0.25, 20)
  }
  g.pending()
  g.voices([])
  return { g, c, t }
}
const open = (d, side = 1, off = 0) => (c) => { const h = herAt(c, side, d, off); return c.clip === 'walk' && labyrinths.nodeAt(site, h[0], h[2]) !== -1 && !walled(c.sx, c.sz, h[0], h[2]) }
const lure = (kind, at) => ({ kind, x: at[0], y: at[1] - 0.4, z: at[2], by: null })
const anchorsOf = (list, c, mode) => list.filter((x) => x[0] === c.key && x[7] === mode)

console.log('the round')
{
  const round = roundOf(m, 12345, true)
  const n = round.xs.length - 1
  const at = (id) => (id === total ? m.middle : m.cells[id])
  const visited = new Set()
  for (let i = 0; i <= n; i++) for (let id = 0; id < total; id++) if (round.xs[i] === at(id)[0] && round.zs[i] === at(id)[1]) visited.add(id)
  check(round.xs[0] === m.middle[0] && round.xs[n] === m.middle[0] && round.zs[n] === m.middle[1], 'it begins and ends in the middle')
  check(visited.size === total, 'it stands in every cell', `${visited.size}/${total}`)
  let out = 0, fast = 0, moved = 0, unheld = 0, held = 0
  const p = {}, q = {}
  for (let t = 0; t < round.length; t += 0.25) {
    roundAt(round, t - round.offset, p)
    if (labyrinths.nodeAt(site, p.x, p.z) === -1) out++
    if (p.act === 'munch' && p.hold === NONE) unheld++
    if (p.hold !== NONE) held++
    roundAt(round, t + 0.25 - round.offset, q)
    const d = Math.hypot(q.x - p.x, q.z - p.z)
    if (d > 0.25 * ROUND_SPEED * 1.02) fast++
    if (p.act !== 'walk' && q.act === p.act && q.since === p.since && d > 1e-9) moved++
  }
  check(out === 0 && fast === 0, 'its whole length inside the outer wall, at its walking pace', `${out} out, ${fast} too fast, ${(round.length / 60).toFixed(1)} min long`)
  const runs = (act) => round.acts.filter((a, i) => a === act && round.since[i] !== round.since[i - 1]).length
  check(runs('pick') > 10 && runs('pick') === runs('munch'), 'a shy one picks carrots all along it, and munches each', `${runs('pick')} picked, ${runs('munch')} munched, ${(round.length / runs('pick')).toFixed(0)} s apart`)
  check(moved === 0 && unheld === 0, 'standing for each, its fist full through every munch')
  check(held / (round.length * 4) > 0.25 && round.holds[0] === NONE && round.acts[n - 1] !== 'pick', 'a carrot in its fist a good part of it, and none where the round closes', `${((held / (round.length * 4)) * 100).toFixed(0)}%`)
  const tall = roundOf(m, 12345, false), stood = new Set(tall.xs.map((x, i) => `${x},${tall.zs[i]}`))
  check(m.cells.every((c) => stood.has(`${c[0]},${c[1]}`)) && tall.holds.every((h) => h === NONE) && tall.acts.every((a) => a === 'walk' || a === 'idle'), 'the tall one stands in every cell too, and never picks, holds or munches', [...new Set(tall.acts)].join(' '))
}

console.log('\nthe bodies')
{
  const g = make()
  step(g, 1000, 1000, 60)
  const three = SIZES.map((_, i) => giantOf(g, i))
  check(three.every((c) => c !== undefined) && g.stats.laid === 3, 'three giants laid for the labyrinth within reach')
  check(Math.abs(three[0].k * biped.height - (POST_HEIGHT + 1)) < 1e-9 && three.slice(1).every((c) => Math.abs(c.k * biped.height - (POST_HEIGHT + 1) / 2) < 1e-9), `one stands ${HEIGHT_M} m, a metre over the posts, and two half that`)
  check(new Set(three.map((c) => `${c.sx.toFixed(1)},${c.sz.toFixed(1)}`)).size === 3, 'each somewhere else on a round of its own')
  check(g.plain.color.g > 1.5 * g.plain.color.r && g.plain.color.g > 1.5 * g.plain.color.b, 'they are green')
}

console.log('\nthe room clock')
{
  const a = make(), b = make()
  let apart = 0, fists = 0, tall = 0
  const ta = new Map()
  step(a, 1000, 1180, 60, FAR, { each: () => { for (let i = 0; i < 3; i++) { const c = giantOf(a, i); ta.set(`${i},${c.rec.tick}`, [c.sx, c.sz, c.hand, c.clip, c.stepStart]) } } })
  step(b, 1000, 1180, 23, FAR, { each: () => { for (let i = 0; i < 3; i++) { const c = giantOf(b, i), o = ta.get(`${i},${c.rec.tick}`); if (c.hand !== NONE) { if (i === 0) tall++; else fists++ } if (!o || Math.hypot(o[0] - c.sx, o[1] - c.sz) > 1e-9 || o[2] !== c.hand || o[3] !== c.clip || o[4] !== c.stepStart) apart++ } } })
  check(apart === 0 && fists > 0 && tall === 0, 'two clients at 60 and 23 fps have all three at one pose, in one clip from one tick, holding the same, the tall one nothing, for 180 s', `${apart} apart`)
  const late = make()
  step(late, 1180, 1180, 60)
  const same = [0, 1, 2].every((i) => { const x = giantOf(late, i), y = giantOf(b, i); return x.clip === y.clip && x.hand === y.hand && Math.abs(x.stepStart - y.stepStart) <= 1 && Math.hypot(x.sx - y.sx, x.sz - y.sz) < 0.1 })
  check(same, 'and one that comes in late has them so too')
}

console.log('\na shy one\'s carrot')
{
  const { g, c, t } = when(1, (c) => c.state === 'round' && c.hand !== NONE && c.clip === 'walk')
  // Her head near enough to draw it, up where it does not look.
  const up = () => [c.sx, ABOVE_M + 3, c.sz]
  step(g, t, t + 0.2, 20, up())
  const held = g.hands.log.at(-1)
  check(held !== undefined && held.kind === 'carrot' && held.at !== null && !held.released && Math.hypot(held.at[0] - c.x, held.at[2] - c.z) < c.size, 'a carrot drawn in its fist', JSON.stringify(held?.at?.map((v) => +v.toFixed(2))))
  let t1 = t + 0.2
  while (c.clip !== 'munch' && t1 < t + 120) { step(g, t1, t1 + 0.25, 20, up()); t1 += 0.25 }
  g.voices([])
  let bites = []
  step(g, t1, t1 + MUNCH_S + 0.5, 20, up(), { each: () => bites.push(...g.voices([])) })
  check(bites.length >= 2 && bites.every((v) => v.sound === 'eat' && v.rule === 'giantMutter'), 'a crunch as it bites', `${bites.length} in ${MUNCH_S} s`)
  check(c.hand === NONE && g.hands.log.at(-1).released && !g.hands.log.at(-1).scattered && g.hands.carriers === 0, 'and eaten, it is gone from its fist')
}

console.log('\nseeing her')
// Four ticks from `t` of her kept `d` off it at that bearing as it walks and turns, `up` above her standing head.
const kept = (g, c, t, side, d, off = 0, up = 0) => {
  for (let i = 1; i <= 4; i++) { const at = herAt(c, side, d, off); at[1] += up; step(g, t + i * 0.05, t + i * 0.05, 20, at) }
}
for (const i of [0, 1]) {
  const who = i === 0 ? 'the tall one' : 'a half-sized one', seen = i === 0 ? 'chase' : 'flee'
  for (const [side, off, label] of [[-1, 0, 'behind it'], [1, NOTICE_HALF + 0.15, 'off to its left'], [1, -NOTICE_HALF - 0.15, 'off to its right']]) {
    const { g, c, t } = when(i, open(5, side, off))
    kept(g, c, t, side, 5, off)
    check(c.state === 'round', `${who}: 5 m ${label}, she is not seen`, c.state)
  }
  const a = when(i, open(NOTICE_M - 3))
  kept(a.g, a.c, a.t, 1, NOTICE_M + 1)
  check(a.c.state === 'round', `${who}: ${NOTICE_M + 1} m dead ahead, nor there`, a.c.state)
  kept(a.g, a.c, a.t + 0.2, 1, NOTICE_M - 3, 0, ABOVE_M)
  check(a.c.state === 'round', `${who}: nor ahead of it but ${ABOVE_M} m up a tower`, a.c.state)
  const o = when(i, open(NOTICE_M - 3))
  kept(o.g, o.c, o.t, 1, NOTICE_M - 3)
  check(o.c.state === seen, `${who}: ${NOTICE_M - 3} m ahead in the open, she is`, o.c.state)
  const b = when(i, (c) => { const h = herAt(c, 1, 6); return c.clip === 'walk' && labyrinths.nodeAt(site, h[0], h[2]) !== -1 && !labyrinths.wallAt(h[0], h[2]) && walled(c.sx + Math.cos(c.sh) * 1.5, c.sz - Math.sin(c.sh) * 1.5, c.sx + Math.cos(c.sh) * 4.5, c.sz - Math.sin(c.sh) * 4.5) })
  step(b.g, b.t, b.t + 0.15, 20, herAt(b.c, 1, 6))
  check(b.c.state === (i === 0 ? 'chase' : 'round'), `${who}: 6 m ahead behind a palisade, she is ${i === 0 ? 'too, over its top' : 'not'}`, b.c.state)
}

console.log('\nthe tall one after her')
{
  // She stands in the open with a carrot held out, a mushroom by it: it wants neither.
  const { g, c, t } = when(0, open(NOTICE_M - 4))
  const her = herAt(c, 1, NOTICE_M - 4)
  const lures = [lure('carrot', her), lure('mushroom', her)]
  const states = new Set()
  let out = 0, fast = 0, px = c.sx, pz = c.sz, pk = c.rec.tick, blows = 0, elsewhere = 0, anchors = 0, fists = 0, swungAt = -1
  step(g, t, t + 0.1, 20, her, { lures })
  step(g, t + 0.15, t + 60, 20, her, { lures, each: (u) => {
    if (nodeOf(c) === -1) out++
    if (Math.hypot(c.sx - px, c.sz - pz) > (STOMP_SPEED * (c.rec.tick - pk)) / 20 + 1e-6) fast++
    px = c.sx; pz = c.sz; pk = c.rec.tick
    states.add(c.state)
    if (c.hand !== NONE) fists++
    if (c.state === 'swing' && swungAt < 0) swungAt = u - t
    for (const b of g.drainBlows()) { blows++; if (b.hp !== BLOW || b.x !== c.sx || b.z !== c.sz) elsewhere++ }
    anchors += g.pending().filter((a) => a[0] === c.key && (a[7] === 'chase' || a[7] === 'swing')).length
  } })
  check([...states].sort().join() === 'chase,swing' && fists === 0 && g.voices([]).length === 0, 'a carrot and a mushroom held out to it, it only chases and swings, its fist empty', [...states].join(' '))
  check(swungAt > 0 && out === 0 && fast === 0, `it reaches her inside the maze at no more than ${STOMP_SPEED} m/s`, `${swungAt.toFixed(1)} s, ${out} out, ${fast} too fast`)
  check(blows >= 10 && elsewhere === 0 && Math.hypot(c.sx - her[0], c.sz - her[2]) <= REACH_M + 0.05, `its blows land on her, ${BLOW} HP each, from where it stands`, `${blows} in 60 s`)
  check(anchors >= 55 / ANCHOR_S, 'an anchor a second as it goes', `${anchors} in 60 s`)
  step(g, t + 60.05, t + 61, 20)
  check(c.state === 'back' && anchorsOf(g.pending(), c, 'rejoin').length === 1, `past ${FORGET_M} m she is forgotten, a rejoin owed`, c.state)
  let t1 = t + 61
  while (c.state !== 'round' && t1 < t + 600) { t1 += 0.5; step(g, t1, t1 + 0.45, 20) }
  check(c.state === 'round', 'and it walks back to its round', c.state)

  // Step back as it swings and the blow misses.
  const miss = when(0, open(NOTICE_M - 4)), at = herAt(miss.c, 1, NOTICE_M - 4)
  let u = miss.t
  while (miss.c.state !== 'swing') { u += 0.05; step(miss.g, u, u, 20, at) }
  const off = herAt(miss.c, 1, REACH_M + 2)
  while (miss.c.state === 'swing') { u += 0.05; step(miss.g, u, u, 20, off) }
  check(miss.g.drainBlows().length === 0 && miss.c.state === 'chase', 'she steps out of its reach as it swings: no blow lands, and it comes on', miss.c.state)
}
{
  // Within its reach across a palisade, in every pair of cells with no way between them: it goes round to her, and strikes her only from her own side.
  const { g, c, t } = when(0, open(NOTICE_M - 4))
  let u = t, pairs = 0, through = 0, struck = 0, late = 0
  step(g, u, u + 0.1, 20, herAt(c, 1, NOTICE_M - 4))
  u += 0.15
  for (let a = 0; a < total; a++) for (let b = 0; b < total; b++) {
    const [ax, az] = m.cells[a], [bx, bz] = m.cells[b], d = Math.hypot(bx - ax, bz - az)
    // Only where the way round is short: on a long one she passes FORGET_M off and is forgotten.
    if (a === b || d > REACH_M + 0.6 || pairs >= 12 || m.ways[a].some((w) => w.to === b) || labyrinths.pathOf(site, a, b, []).length > 20) continue
    // Each stands off its cell's middle toward the other, she a hand from the wall on some.
    const near = 0.25 + (pairs % 3) * 0.2
    const at = (f) => [ax + (bx - ax) * f, az + (bz - az) * f]
    const [gx, gz] = at(near / d), [hx, hz] = at(1 - near / d)
    if (!walled(gx, gz, hx, hz) || labyrinths.nodeAt(site, hx, hz) !== b || labyrinths.nodeAt(site, gx, gz) !== a) continue
    pairs++
    // First mid-swing as the wall comes between them, then as it chases.
    const her = [hx, 1.6, hz]
    c.sx = gx; c.sz = gz; c.sh = Math.atan2(-(hz - gz), hx - gx)
    let hit = false
    for (const end = u + 90; u < end && !hit; u += 0.05) {
      step(g, u, u, 20, her)
      for (const blow of g.drainBlows()) { if (walled(blow.x, blow.z, hx, hz)) through++; else hit = true }
    }
    if (hit) struck++; else late++
  }
  check(pairs >= 6 && through === 0, 'she a wall away and in its reach, no blow comes through the palisade', `${through} through, ${pairs} pairs`)
  check(struck === pairs, 'and it comes round to her side and strikes her there', `${late} of ${pairs} never reached in 90 s`)
}
{
  // The flare: it cowers, harmless, then comes on again if she is near, else goes back to its round.
  const { g, c, t } = when(0, open(NOTICE_M - 4))
  const her = herAt(c, 1, NOTICE_M - 4)
  step(g, t, t + 0.2, 20, her)
  g.pending()
  const n = g.scare(her[0], her[2]), said = g.voices([]), owed = anchorsOf(g.pending(), c, 'cower')[0]
  check(n === 1 && c.state === 'cower' && said.length === 1 && said[0].rule === 'giantScream' && said[0].rate < 0.5 && owed?.[12] === 1, 'a flare stops its chase: it cowers, screaming deep, its anchor telling it will chase again', c.state)
  const x0 = c.sx, z0 = c.sz
  step(g, t + 0.25, t + COWER_S - 0.5, 20, her)
  check(c.state === 'cower' && Math.hypot(c.sx - x0, c.sz - z0) < 1e-9 && g.drainBlows().length === 0, `for ${COWER_S} s it holds where it crouches, harmless`, c.state)
  step(g, t + COWER_S - 0.45, t + COWER_S + 1, 20, her)
  check(c.state === 'chase' || c.state === 'swing', 'then, she still near, it takes up its chase', c.state)
  const b = when(0, open(5))
  b.g.scare(b.c.sx, b.c.sz)
  step(b.g, b.t + 0.05, b.t + COWER_S + 0.5, 20)
  check(b.c.state === 'back', 'one scared on its round, she far, walks back to it', b.c.state)
}
{
  // Her spider and her sword: it flees at once, crying out every time.
  const { g, c, t } = when(0, open(NOTICE_M - 2))
  g.dread = true
  step(g, t, t + 0.1, 20, herAt(c, 1, NOTICE_M - 2))
  check(c.state === 'chase', `her spider ${NOTICE_M - 2} m off, it comes on`, c.state)
  const cries = []
  let blows = 0, u = t + 0.1
  for (let i = 0; i < 2; i++) {
    while (c.state !== 'chase') { u += 0.05; step(g, u, u, 20, herAt(c, 1, DREAD_M + 2)) }
    const her = herAt(c, 1, DREAD_M - 1)
    u += 0.05
    step(g, u, u + 0.1, 20, her)
    cries.push(...g.voices([]).map((v) => `${c.state} ${c.clip} ${v.sound}`))
    step(g, u + 0.15, u + FLEE_S - 0.3, 20, her, { each: () => { blows += g.drainBlows().length } })
    u += FLEE_S - 0.3
    if (i === 0) check(c.state === 'flee' && Math.hypot(c.sx - her[0], c.sz - her[2]) > DREAD_M, `for ${FLEE_S} s it runs from her`, `${Math.hypot(c.sx - her[0], c.sz - her[2]).toFixed(1)} m off`)
  }
  check(cries.length === 2 && cries.every((s) => s === 'flee walk leafkinScream') && blows === 0, `within ${DREAD_M} m it bellows and flees, harmless, as often as she does it`, cries.join(', '))
  const s = when(0, open(NOTICE_M - 4)), at = herAt(s.c, 1, NOTICE_M - 4)
  step(s.g, s.t, s.t + 0.2, 20, at)
  s.g.cut([{ x: s.c.x + 0.3, y: s.c.y + 1.5, z: s.c.z }], s.t + 0.2)
  const cry = s.g.voices([])
  check(s.c.state === 'flee' && cry.length === 1 && cry[0].sound === 'humanScreamMan2' && anchorsOf(s.g.pending(), s.c, 'wound').length === 1, 'cut as it chases her, it cries out in pain and flees, a wound anchor owed', s.c.state)
}

console.log('\na shy one, her hands empty')
{
  const { g, c, t } = when(1, (c) => c.state === 'round' && c.hand !== NONE && open(NOTICE_M - 4)(c))
  const her = herAt(c, 1, NOTICE_M - 4)
  step(g, t, t + 0.1, 20, her)
  const said = g.voices([]), owed = anchorsOf(g.pending(), c, 'flee')[0]
  check(c.state === 'flee' && c.clip === 'recoil' && said.length === 1 && said[0].sound === 'leafkinScream' && said[0].rule === 'giantScream' && said[0].rate < 0.7, 'it starts back, screaming', `${c.clip} ${said.map((v) => v.sound)}`)
  check(c.hand === NONE && g.hands.log.at(-1).scattered && g.hands.log.at(-1).released, 'and drops its carrot')
  check(owed !== undefined && owed[10] === NONE && Math.abs(owed[9] - owed[1] - STARTLE_S - FLEE_S) < 0.1, 'a flee anchor owed, carrying its end and its empty fist', JSON.stringify(owed))
  let out = 0, fast = 0, screams = 0, anchors = 0, px = c.sx, pz = c.sz, pk = c.rec.tick
  step(g, t + 0.15, t + STARTLE_S + FLEE_S - 0.2, 20, her, { each: () => {
    if (nodeOf(c) === -1) out++
    if (Math.hypot(c.sx - px, c.sz - pz) > (STOMP_SPEED * (c.rec.tick - pk)) / 20 + 1e-6) fast++
    px = c.sx; pz = c.sz; pk = c.rec.tick
    screams += g.voices([]).length
    anchors += anchorsOf(g.pending(), c, 'flee').length
  } })
  check(c.state === 'flee' && out === 0 && fast === 0, `then stomps off inside the maze at no more than ${STOMP_SPEED} m/s`, `${out} out, ${fast} too fast`)
  const offs = []
  let seen = 0
  for (let n = 0; n < 12; n++) {
    const f = when(1 + (n % 2), open(NOTICE_M - 4), 2000 + 170 * n), at = herAt(f.c, 1, NOTICE_M - 4)
    step(f.g, f.t, f.t + STARTLE_S + FLEE_S - 0.2, 20, at)
    offs.push(Math.hypot(f.c.sx - at[0], f.c.sz - at[2]))
    if (!walled(f.c.sx, f.c.sz, at[0], at[2])) seen++
  }
  offs.sort((a, b) => a - b)
  check(offs[6] > 12 && offs[0] > NOTICE_M - 4 && seen <= 2, 'and of a dozen so frightened, most end far off and out of her sight', `${offs[0].toFixed(1)} to ${offs[11].toFixed(1)} m, half past ${offs[6].toFixed(1)}; ${seen} still in sight`)
  check(anchors >= FLEE_S / ANCHOR_S - 1 && screams === 0, 'an anchor a second while live', `${anchors}`)
  let t1 = t + STARTLE_S + FLEE_S - 0.15
  step(g, t1, t1 + 0.4, 20)
  check(c.state === 'back' && anchorsOf(g.pending(), c, 'rejoin').length === 1, 'and goes back to its round, a rejoin owed', c.state)
  let backOut = 0
  while (c.state !== 'round' && t1 < t + 600) { t1 += 0.5; step(g, t1, t1 + 0.45, 20, FAR, { each: () => { if (nodeOf(c) === -1) backOut++ } }) }
  check(c.state === 'round' && backOut === 0, 'walking inside the maze', `${(t1 - t).toFixed(0)} s after the scream`)

  // Seen again and again, each giant screams but once in SCREAM_EVERY_S.
  const s = when(1, open(NOTICE_M - 4))
  const cries = []
  let frights = 0
  for (let u = s.t; u < s.t + 4 * SCREAM_EVERY_S; u += 0.05) {
    const was = s.c.state
    s.g.update(...(was === 'flee' ? FAR : herAt(s.c, 1, 2.5)), u, [], 0.05, [], null)
    if (was !== 'flee' && s.c.state === 'flee') frights++
    for (const v of s.g.voices([])) if (v.rule === 'giantScream') cries.push(u)
  }
  const gap = Math.min(...cries.slice(1).map((v, i) => v - cries[i]))
  check(frights > cries.length && cries.length >= 3 && gap >= SCREAM_EVERY_S - 0.1, `frightened over and over, it screams no oftener than every ${SCREAM_EVERY_S} s`, `${frights} frights, ${cries.length} screams, ${gap.toFixed(0)} s apart at the least`)
}

console.log('\na shy one, food in her hand')
for (const [i, kind] of [[1, 'carrot'], [2, 'mushroom']]) {
  const who = i === 1 ? 'the one' : 'the other'
  const { g, c, t } = when(i, open(NOTICE_M - 3))
  const her = herAt(c, 1, NOTICE_M - 3)
  // Held to her chest, then out to it.
  const food = lure(kind, her)
  step(g, t, t + 0.1, 20, her, { lures: [food] })
  check(c.state === 'greet' && g.voices([]).length === 0 && anchorsOf(g.pending(), c, 'greet').length === 1, `${who}: a ${kind} in her hand, it comes to her, unscreaming, and a greet anchor owed`, c.state)
  let fast = 0, px = c.sx, pz = c.sz, pk = c.rec.tick
  step(g, t + 0.15, t + 20, 20, her, { lures: [food], each: () => { if (Math.hypot(c.sx - px, c.sz - pz) > (ROUND_SPEED * (c.rec.tick - pk)) / 20 + 1e-6) fast++; px = c.sx; pz = c.sz; pk = c.rec.tick } })
  const d = Math.hypot(c.sx - her[0], c.sz - her[2])
  const facing = Math.abs(Math.sin((c.sh - Math.atan2(-(her[2] - c.sz), her[0] - c.sx)) / 2)) < 0.05
  check(c.state === 'greet' && c.clip === 'idle' && fast === 0 && facing && d > reachOf(c.size) && d <= standOf(c.size) + 0.6, `${who}: it walks up and waits before her, short of taking it off her chest`, `${d.toFixed(2)} m off`)
  const f = 1 - (reachOf(c.size) - 0.1) / d
  const out = { ...food, x: her[0] + (c.sx - her[0]) * f, z: her[2] + (c.sz - her[2]) * f }
  check(d * f < 1.2, `${who}: within an arm's reach of her`, `${(d * f).toFixed(2)} m`)
  g.pending()
  const was = c.hand
  let fed = []
  step(g, t + 20.05, t + 20.1, 20, her, { lures: [out], feed: (l) => { fed.push(l); return { kind, variant: 3 } } })
  const said = g.voices([])
  const owed = anchorsOf(g.pending(), c, 'munch')[0]
  check(fed.length === 1 && fed[0] === out && c.state === 'munch' && c.clip === 'munch' && c.hand === (kind === 'mushroom' ? MUSHROOM + 3 : 3) && was !== c.hand, `${who}: held out, it takes it and munches`, c.state)
  check(said.some((v) => v.sound === 'leafkinSqueal') && g.hands.log.at(-1).kind === kind && owed?.[10] === c.hand, `${who}: squealing, the ${kind} in its fist, and a munch anchor owed`)
  step(g, t + 20.15, t + 20 + MUNCH_S + 4, 20, her)
  check(c.hand === NONE && c.state !== 'flee' && c.state !== 'greet' && g.voices([]).every((v) => v.rule !== 'giantScream'), `${who}: eaten, it goes back to its round, and her empty hands do not frighten it`, c.state)
  const late = t + 20 + FED_S + 5
  let t1 = t + 20 + MUNCH_S + 4
  while (t1 < late || !(c.state === 'round' && open(5)(c))) { t1 += 0.25; step(g, t1, t1 + 0.2, 20) }
  step(g, t1 + 0.25, t1 + 0.3, 20, herAt(c, 1, 5))
  check(c.state === 'flee', `${who}: after ${FED_S} s they do again`, c.state)

  const away = when(i, open(5))
  const there = herAt(away.c, 1, 5)
  step(away.g, away.t, away.t + 0.5, 20, there, { lures: [lure(kind, there)] })
  const st = away.c.state
  step(away.g, away.t + 0.55, away.t + 0.5 + PATIENCE_S - 0.2, 20, there)
  const waited = away.c.state
  step(away.g, away.t + 0.5 + PATIENCE_S - 0.15, away.t + 0.5 + PATIENCE_S + 0.3, 20, there)
  check(st === 'greet' && waited === 'greet' && away.c.state === 'flee', `${who}: the ${kind} put away untasted, it waits ${PATIENCE_S} s and takes fright`, `${st}, ${waited}, ${away.c.state}`)
}
{
  // A peer's carrot is not hers; two within reach of one carrot take it once.
  const { g, c, t } = when(1, open(NOTICE_M - 3))
  const her = herAt(c, 1, NOTICE_M - 3)
  step(g, t, t + 0.1, 20, her, { lures: [{ ...lure('carrot', her), by: 'client-7' }] })
  check(c.state === 'flee', "a peer's carrot beside her does not make it friendly to her", c.state)
  const two = make()
  step(two, 1000, 1000, 20)
  const pair = [giantOf(two, 1), giantOf(two, 2)]
  two._unlay(giantOf(two, 0))
  const spot = m.cells[0]
  for (const [i, q] of pair.entries()) { q.sx = spot[0] + 0.4 * i; q.sz = spot[1]; two._golive(q, null, q.rec.tick); two._greet(q, q.rec.tick) }
  let taken = 0
  const at = [spot[0], 1.6, spot[1]]
  step(two, 1000.05, 1000.05, 20, at, { lures: [lure('carrot', at)], feed: () => { taken++; return { kind: 'carrot', variant: 0 } } })
  check(taken === 1 && pair.filter((q) => q.state === 'munch').length === 1, 'two giants reaching for one carrot: one has it', `${taken}`)
}

console.log('\na shy one: her spider, a flare, her sword')
{
  const a = when(1, open(DREAD_M + 2))
  const far = herAt(a.c, 1, DREAD_M + 2)
  a.g.dread = true
  step(a.g, a.t, a.t + 0.05, 20, far, { lures: [lure('carrot', far)] })
  check(a.c.state === 'greet', `a spider in her other hand ${DREAD_M + 2} m off, her carrot still brings it`, a.c.state)
  const near = herAt(a.c, 1, DREAD_M - 1)
  step(a.g, a.t + 0.1, a.t + 0.15, 20, near, { lures: [lure('carrot', near)] })
  check(a.c.state === 'flee', `within ${DREAD_M} m it flees the spider, carrot or no`, a.c.state)

  const lit = when(1, open(5, -1))
  lit.g.dread = lit.g.glow = true
  step(lit.g, lit.t, lit.t + 0.05, 20, herAt(lit.c, -1, 5))
  check(lit.c.state === 'flee', 'a lit lantern behind it is seen', lit.c.state)

  const b = when(1, (c) => c.hand !== NONE && c.clip === 'walk')
  const x0 = b.c.sx, z0 = b.c.sz
  check(b.g.scare(x0 + SCARE_M + 1, z0) === 0 && b.g.scare(x0 + SCARE_M - 1, z0) === 1 && b.c.state === 'cower' && b.c.clip === 'cower' && b.c.hand === NONE, `a flare past ${SCARE_M} m is ignored; one nearer sets it cowering, its carrot dropped`, b.c.state)
  const said = b.g.voices([]), owed = anchorsOf(b.g.pending(), b.c, 'cower')[0]
  check(said.length === 1 && said[0].sound === 'leafkinScream' && said[0].rate < 0.6, "it screams the leafkin's scream, deepened", JSON.stringify(said[0]))
  check(owed !== undefined && Math.abs(owed[9] - (owed[1] + COWER_S)) < 0.06, 'a cower anchor owed, carrying its end')
  step(b.g, b.t + 0.05, b.t + COWER_S - 0.5, 20)
  check(b.c.state === 'cower' && Math.hypot(b.c.sx - x0, b.c.sz - z0) < 1e-9 && b.g.scare(x0, z0) === 0, `for ${COWER_S} s it holds where it crouches, and a second flare is nothing`, b.c.state)
  step(b.g, b.t + COWER_S - 0.45, b.t + COWER_S + 0.5, 20)
  check(b.c.state === 'back', 'and after it, walks back to its round', b.c.state)

  const s = when(1, open(5))
  s.g.cut([{ x: s.c.x + HEIGHT_M, y: s.c.y + 1, z: s.c.z }], s.t)
  check(s.c.state === 'round' && s.g.voices([]).length === 0, 'a swing that misses it is nothing', s.c.state)
  s.g.cut([{ x: s.c.x + 0.3, y: s.c.y + 1.5, z: s.c.z }], s.t)
  const cry = s.g.voices([]), wound = anchorsOf(s.g.pending(), s.c, 'wound')[0]
  check(s.c.state === 'flee' && s.c.live.by === null && cry.length === 1 && cry[0].sound === 'humanScreamMan2', 'her blade in its body sets it crying out in pain and fleeing', `${s.c.state} ${cry.map((v) => v.sound)}`)
  check(wound !== undefined && Math.abs(wound[9] - (wound[1] + FLEE_S)) < 0.1, 'a wound anchor owed, carrying its end')
  s.g.cut([{ x: s.c.x + 0.3, y: s.c.y + 1.5, z: s.c.z }], s.t + 2)
  check(s.g.voices([]).length === 0, 'a fleeing giant cut again does not cry out again')
}

console.log('\nthe room')
{
  // Every anchor one client owes, through JSON as the relay carries it and 0.15 s late, to another whose own player is far off.
  const follow = (i, label, play, want) => {
    const { g, c, t } = play.when ?? when(i, open(NOTICE_M - 3))
    const peer = make()
    step(peer, t - 0.5, t - 0.05, 20)
    const pc = giantOf(peer, i)
    alone(peer, pc)
    const mail = []
    const states = new Set(), heard = [], mine = []
    let apart = 0, odd = 0, n = 0
    const her = herAt(c, 1, NOTICE_M - 3)
    for (let u = t; u < t + play.secs; u += 0.05) {
      play.act?.(g, c, u - t, u)
      const held = play.hold ? play.hold(u - t, c, her) : null
      g.update(...her, u, [], 0.05, held ? [held] : [], () => ({ kind: held.kind, variant: 2 }))
      for (const a of g.pending()) { if (JSON.stringify(a).length > 256) throw new Error('an anchor past 256 bytes'); mail.push([u + 0.15, JSON.parse(JSON.stringify(a))]) }
      while (mail.length && mail[0][0] <= u) { const [, a] = mail.shift(); a[8] = 'client-7'; peer.apply(a, u) }
      peer.update(...FAR, u, [{ x: her[0], y: her[1], z: her[2], by: 'client-7' }], 0.05, [], null)
      mine.push(...g.voices([]).map((v) => v.sound)); heard.push(...peer.voices([]).map((v) => v.sound))
      states.add(pc.state)
      n++
      if (Math.hypot(pc.sx - c.sx, pc.sz - c.sz) > 0.6) apart++
      if (pc.state !== c.state || pc.hand !== c.hand || pc.clip !== c.clip) odd++
    }
    check(want.every((s) => states.has(s)) && apart === 0 && odd / n < 0.08, `${label}: a peer has it the same`, `${[...states].join(' ')}, ${apart} ticks apart, ${odd} of ${n} in another clip or fist`)
    check(mine.length > 0 && mine.join() === heard.join(), `${label}: and hears the same`, `${mine.join(' ')} | ${heard.join(' ')}`)
  }
  follow(1, 'frightened', { secs: 25 }, ['flee', 'back'])
  follow(1, 'fed', { secs: 30, hold: (s, c, her) => {
    if (s > 10) return null
    const at = lure('mushroom', her), d = Math.hypot(c.sx - her[0], c.sz - her[2])
    if (s > 8) { const f = Math.max(0, 1 - 1 / d); at.x += (c.sx - her[0]) * f; at.z += (c.sz - her[2]) * f }
    return c.state === 'munch' ? null : at
  } }, ['greet', 'munch', 'back'])
  let shot = false
  follow(2, 'a flare', { secs: 20, hold: (s, c, her) => lure('carrot', her), act: (g, c, s) => { if (s > 2 && !shot) { shot = true; g.scare(c.sx, c.sz) } } }, ['greet', 'cower'])
  let cowed = false
  follow(0, 'the tall one, flared in its chase', { secs: 34, act: (g, c, s) => { if (s > 12 && !cowed) { cowed = true; g.scare(c.sx, c.sz) } } }, ['chase', 'swing', 'cower'])
  follow(0, 'the tall one, shown a spider', { secs: 12, act: (g, c, s) => { g.dread = s > 2 } }, ['chase', 'flee'])
  let hit = false
  follow(1, 'her sword', { secs: 16, hold: (s, c, her) => lure('carrot', her), act: (g, c, s, u) => { if (s > 2 && !hit) { hit = true; g.cut([{ x: c.x, y: c.y + 1, z: c.z }], u) } } }, ['greet', 'flee'])

  // A joiner told of an old scream does not hear it.
  const j = make()
  step(j, 1000, 1001, 20)
  const jc = giantOf(j)
  j.apply([jc.key, 1001, m.cells[0][0], 0, m.cells[0][1], 0, -1, 'flee', 'client-7', 1008, NONE, 996, 1], 1001.05)
  check(jc.state === 'flee' && jc.live.by === 'client-7' && j.voices([]).length === 0 && Math.hypot(jc.sx - m.cells[0][0], jc.sz - m.cells[0][1]) < 0.2, "a peer's giant goes live where the anchor has it, a scream long past unheard", jc.state)

  // A peer's blow on a giant this client is running reaches it; any other word of that peer's does not.
  const r = when(1, open(NOTICE_M - 3))
  step(r.g, r.t, r.t + 1, 20, herAt(r.c, 1, NOTICE_M - 3), () => null)
  r.g.scare(r.c.sx, r.c.sz)
  const told = (mode, T) => [r.c.key, T, r.c.sx, 0, r.c.sz, 0, -1, mode, 'client-7', T + FLEE_S, NONE, T, 1]
  r.g.apply(told('flee', r.t + 1.1), r.t + 1.1)
  check(r.c.live.by === null && r.c.state === 'cower', "a peer's word on a giant this client runs is ignored", r.c.state)
  r.g.apply(told('wound', r.t + 1.1), r.t + 1.1)
  check(r.c.live.by === 'client-7' && r.c.state === 'flee', "a peer's wound to it sets it fleeing", r.c.state)
}

console.log(failures === 0 ? '\nall giant checks passed' : `\n${failures} giant check(s) FAILED`)
process.exit(failures === 0 ? 0 : 1)
