// Gates for the green giants (src/v2/render/giants.js; DESIGN.md §41), in a labyrinth sited on flat synthetic ground.
//
//   node scripts/check-giants.mjs
//
// Its round: from the middle through every cell and back, closed-form, the same on two clients at two frame rates, and
// never out of the maze. Her: noticed ahead within NOTICE_M and not behind, nor high on a tower; chased inside the maze
// at CHASE_SPEED; struck for BLOW once in reach; forgotten past FORGET_M, a rejoin owed, and the round taken up
// again. A flare within SCARE_M: it cowers COWER_S, screaming, then takes up her chase or its round. The room: an anchor a
// second while live, a peer put live on its player by one, and cowering by a cower anchor. Her holding a spider: it bellows
// and flees FLEE_S, a flee anchor owed and heard. Her sword in it: it cries out and flees, a wound anchor owed and heard.

import * as THREE from 'three'
import { Labyrinths, POST_HEIGHT } from '../src/v2/layers/labyrinths.js'
import { Giants, roundOf, roundAt, ROUND_SPEED, HEIGHT_M, NOTICE_M, FORGET_M, REACH_M, BLOW, CHASE_SPEED, ABOVE_M, ANCHOR_S, NOTICE_HALF, SCARE_M, COWER_S, FLEE_S, DREAD_M } from '../src/v2/render/giants.js'
import { CRITTER_GLB } from '../src/v2/render/critters.js'
import { LOD_TIERS } from '../src/v2/render/snowmen.js'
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
  layers: { lakes: { levelAt: () => null }, paths: { riverLevelAt: () => null, nearest: () => null }, labyrinthSites: null },
}
const labyrinths = new Labyrinths({ seed: 11, ground })
let site = null
for (let r = 0; site === null && r < 8; r++) site = labyrinths.siteOf(r, 0)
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
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()))
  const tiers = Array.from({ length: LOD_TIERS }, () => {
    const g = new THREE.BoxGeometry(biped.span, biped.height, biped.width).translate(0, biped.height / 2, 0)
    const n = g.getAttribute('position').count
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4))
    return g
  })
  const clips = json.animations.map((a) => {
    const dur = Math.max(...a.samplers.map((s) => json.accessors[s.input].max[0]))
    return new THREE.AnimationClip(a.name, dur, [new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, dur], [0, 0, 0, 1, 0, 0, 0, 1])])
  })
  return { root, skeleton, tiers, clips, map: null, extras: biped, ...biped, legs }
}
const make = () => new Giants(new THREE.Scene(), labyrinths, { walk, asset: makeAsset() })
const FAR = [site.cx + 100, 1.6, site.cz]
const step = (g, t0, t1, fps, her = FAR, each = null) => {
  for (let t = t0; t <= t1 + 1e-9; t += 1 / fps) { g.update(her[0], her[1], her[2], t, [], 1 / fps); if (each) each(t) }
}
const giantOf = (g) => g.slots.find((c) => c.laid && c.site === site)

console.log('the round')
{
  const round = roundOf(m, 12345)
  const n = round.xs.length - 1
  const at = (id) => (id === total ? m.middle : m.cells[id])
  const visited = new Set()
  for (let i = 0; i <= n; i++) for (let id = 0; id < total; id++) if (round.xs[i] === at(id)[0] && round.zs[i] === at(id)[1]) visited.add(id)
  check(round.xs[0] === m.middle[0] && round.xs[n] === m.middle[0] && round.zs[n] === m.middle[1], 'it begins and ends in the middle')
  check(visited.size === total, 'it stands in every cell', `${visited.size}/${total}`)
  let out = 0, fast = 0
  const p = { x: 0, z: 0, moving: false }, q = { x: 0, z: 0, moving: false }
  for (let t = 0; t < round.length; t += 0.25) {
    roundAt(round, t, p)
    if (labyrinths.nodeAt(site, p.x, p.z) === -1) out++
    roundAt(round, t + 0.25, q)
    if (Math.hypot(q.x - p.x, q.z - p.z) > 0.25 * ROUND_SPEED * 1.02) fast++
  }
  check(out === 0 && fast === 0, 'its whole length inside the outer wall, at its walking pace', `${out} out, ${fast} too fast, ${(round.length / 60).toFixed(1)} min long`)
}

console.log('\nthe body')
{
  const g = make()
  step(g, 1000, 1000, 60)
  const c = giantOf(g)
  check(c !== undefined && g.stats.laid === 1, 'one giant laid for the labyrinth within reach')
  check(Math.abs(c.k * biped.height - (POST_HEIGHT + 1)) < 1e-9 && HEIGHT_M === POST_HEIGHT + 1, `it stands ${HEIGHT_M} m, a metre over the posts`)
  check(g.plain.color.g > 1.5 * g.plain.color.r && g.plain.color.g > 1.5 * g.plain.color.b, 'it is green')
}

console.log('\nthe room clock')
{
  const a = make(), b = make()
  step(a, 1000, 1090, 60)
  step(b, 1000, 1090, 23)
  const ca = giantOf(a), cb = giantOf(b)
  const r = roundAt(ca.round, ca.rec.tick / 20, { x: 0, z: 0, moving: false })
  check(Math.hypot(ca.sx - cb.sx, ca.sz - cb.sz) < 1e-9 && ca.state === 'round' && cb.state === 'round', 'two clients at 60 and 23 fps have it at the one pose after 90 s', `${Math.hypot(ca.sx - cb.sx, ca.sz - cb.sz).toExponential(1)} m apart`)
  check(Math.hypot(ca.sx - r.x, ca.sz - r.z) < 1e-9, 'and that pose is its round, closed-form in world time')
}

// Her head `d` m along the line ahead of the giant (`side` 1) or behind it (-1), turned `off` radians off its heading.
function herAt(c, side, d, off = 0) {
  return [c.sx + Math.cos(c.sh + off) * d * side, 1.6, c.sz - Math.sin(c.sh + off) * d * side]
}

console.log('\nher')
{
  const g = make()
  step(g, 1000, 1001, 30)
  const c = giantOf(g)
  const behind = herAt(c, -1, NOTICE_M - 2)
  step(g, 1001, 1001.2, 30, behind)
  check(c.state === 'round', `${NOTICE_M - 2} m behind it, she is not noticed`, c.state)
  for (const off of [NOTICE_HALF + 0.15, -NOTICE_HALF - 0.15]) step(g, 1001.2, 1001.4, 30, herAt(c, 1, NOTICE_M - 2, off))
  check(c.state === 'round', `${NOTICE_M - 2} m off to either side past its quarter circle, she is not noticed`, c.state)
  step(g, 1001.4, 1001.6, 30, herAt(c, 1, NOTICE_M + 1))
  check(c.state === 'round', `${NOTICE_M + 1} m dead ahead, she is not noticed`, c.state)
  const g2 = make()
  step(g2, 1000, 1001, 30)
  const c2 = giantOf(g2)
  step(g2, 1001, 1001.2, 30, [...herAt(c2, 1, NOTICE_M - 2).slice(0, 1), 1.6 + ABOVE_M + 1, herAt(c2, 1, NOTICE_M - 2)[2]])
  check(c2.state === 'round', `ahead of it but ${ABOVE_M + 1} m up a tower, she is not noticed`, c2.state)
  const g3 = make()
  step(g3, 1000, 1001, 30)
  const c3 = giantOf(g3)
  const ahead = herAt(c3, 1, NOTICE_M - 2)
  step(g3, 1001, 1001.2, 30, ahead)
  check(c3.state === 'chase' && g3.pending().some((x) => x[0] === c3.key && x[7] === 'chase' && x[8] === null), `${NOTICE_M - 2} m ahead, she is noticed and chased, and a chase anchor owed`, c3.state)

  // She stands still in a cell inside: it comes for her along the graph, inside, never faster than CHASE_SPEED, and strikes once in reach.
  const g4 = make()
  step(g4, 1000, 1001, 30)
  const c4 = giantOf(g4)
  // Along its round to a moment a cell a few openings from its own, so the way to her never runs past FORGET_M, lies in its quarter circle.
  let target = null, t0 = 1001
  for (; t0 < 1600 && target === null; t0 += 2) {
    step(g4, t0, t0 + 2, 30)
    const hops = new Map([[labyrinths.nodeAt(site, c4.sx, c4.sz), 0]])
    for (const [id, h] of hops) if (h < 4) for (const w of m.ways[id]) if (!hops.has(w.to)) hops.set(w.to, h + 1)
    for (const id of hops.keys()) {
      if (id === total) continue
      const d = Math.hypot(m.cells[id][0] - c4.sx, m.cells[id][1] - c4.sz)
      const a = Math.atan2(-(m.cells[id][1] - c4.sz), m.cells[id][0] - c4.sx) - c4.sh
      if (d > REACH_M + 0.5 && d < NOTICE_M - 0.3 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < NOTICE_HALF * 0.8) target = m.cells[id]
    }
  }
  const her = [target[0], 1.6, target[1]]
  let out = 0, fast = 0, px = c4.sx, pz = c4.sz, pk = c4.rec.tick, walked = 0, swungAt = -1, blows = 0, blowFrom = 0, anchors = 0
  step(g4, t0, t0 + 120, 30, her, (t) => {
    if (labyrinths.nodeAt(site, c4.sx, c4.sz) === -1) out++
    const d = Math.hypot(c4.sx - px, c4.sz - pz)
    if (d > (CHASE_SPEED * (c4.rec.tick - pk)) / 20 + 1e-6) fast++
    if (swungAt < 0) walked += d
    px = c4.sx; pz = c4.sz; pk = c4.rec.tick
    if (c4.state === 'swing' && swungAt < 0) swungAt = t
    for (const b of g4.drainBlows()) { blows += b.hp; if (b.x !== c4.sx || b.z !== c4.sz) blowFrom++ }
    anchors += g4.pending().filter((x) => x[0] === c4.key).length
  })
  check(swungAt > 0, 'it reaches her standing in a cell and swings', `${swungAt > 0 ? (swungAt - t0).toFixed(1) : '-'} s, ${walked.toFixed(0)} m walked`)
  check(out === 0, 'never out of the maze on the way', `${out} ticks out`)
  check(fast === 0, `never faster than ${CHASE_SPEED} m/s`, `${fast} frames too fast`)
  check(blows > 0 && blows % BLOW === 0, `its blows land on her ${BLOW} HP at a time`, `${blows} HP in 120 s`)
  check(blowFrom === 0, 'each blow comes from where it stands, for her shield', `${blowFrom} from elsewhere`)
  check(Math.hypot(c4.sx - her[0], c4.sz - her[2]) <= REACH_M + 0.05, 'it stands within reach of her')
  check(anchors >= 100 / ANCHOR_S, 'an anchor a second while live', `${anchors} in 120 s`)

  // She walks off past FORGET_M: forgotten, a rejoin owed, and it walks back to its round.
  const gone = [site.cx + FORGET_M + site.rOuter + 5, 1.6, site.cz]
  step(g4, t0 + 120.03, t0 + 121, 30, gone)
  check(c4.state === 'back' && g4.pending().some((x) => x[0] === c4.key && x[7] === 'rejoin'), `past ${FORGET_M} m she is forgotten and a rejoin owed`, c4.state)
  let backOut = 0
  step(g4, t0 + 121.03, t0 + 600, 10, gone, () => { if (labyrinths.nodeAt(site, c4.sx, c4.sz) === -1) backOut++ })
  check(c4.state === 'round' && backOut === 0, 'and it walks back inside the maze to its round', `${c4.state}, ${backOut} ticks out`)

  // A peer hears the authority's anchor: its giant is put there, live on that client's player.
  const peer = make()
  step(peer, 1000, 1001, 30)
  const pc = giantOf(peer)
  peer.apply([pc.key, 1001, m.cells[0][0], 0, m.cells[0][1], 0, -1, 'chase', 'client-7', 0], 1001.05)
  check(pc.live !== null && pc.live.by === 'client-7' && pc.state === 'chase' && Math.hypot(pc.sx - m.cells[0][0], pc.sz - m.cells[0][1]) < 0.2, "a peer's giant goes live on the anchor's player where the anchor has it", `${pc.state}`)
}

console.log('\nthe flare')
{
  // Chasing her, a flare from where she stands: it cowers where it is, screams, owes a cower anchor, and lands no blow.
  const g = make()
  step(g, 1000, 1001, 30)
  const c = giantOf(g)
  const her = herAt(c, 1, NOTICE_M - 2)
  step(g, 1001, 1001.2, 30, her)
  g.pending()
  const far = g.scare(c.sx + SCARE_M + 1, c.sz)
  const n = g.scare(her[0], her[2])
  const said = g.voices([])
  const owed = g.pending().find((x) => x[0] === c.key && x[7] === 'cower')
  check(far === 0 && n === 1 && c.state === 'cower' && c.clip === 'cower' && c.speed === 0, `a flare past ${SCARE_M} m is ignored; one from her sets it cowering`, c.state)
  check(said.length === 1 && said[0].sound === 'leafkinScream' && said[0].rule === 'giantScream' && said[0].rate < 0.5, "it screams the leafkin's scream, deepened", JSON.stringify(said[0]))
  check(owed !== undefined && Math.abs(owed[9] - (owed[1] + COWER_S)) < 0.06 && owed[10] === 1, 'a cower anchor owed, carrying its end and that it then chases', JSON.stringify(owed))
  const x0 = c.sx, z0 = c.sz
  let blows = 0
  step(g, 1001.23, 1001 + COWER_S - 0.5, 30, her, () => { blows += g.drainBlows().length })
  check(c.state === 'cower' && Math.hypot(c.sx - x0, c.sz - z0) < 1e-9 && blows === 0 && g.scare(her[0], her[2]) === 0, `for ${COWER_S} s it holds where it crouches, harmless, and a second flare is nothing`, `${c.state}, ${blows} HP`)
  step(g, 1001 + COWER_S - 0.47, 1001 + COWER_S + 1, 30, her)
  check(c.state === 'chase' || c.state === 'swing', 'then, she still near, it takes up her chase', c.state)

  // On its round, her far: cowering, then back to its round.
  const g2 = make()
  step(g2, 1000, 1001, 30)
  const c2 = giantOf(g2)
  check(g2.scare(c2.sx + SCARE_M - 1, c2.sz) === 1 && c2.state === 'cower', 'a giant on its round cowers too')
  const owed2 = g2.pending().find((x) => x[0] === c2.key && x[7] === 'cower')
  step(g2, 1001.03, 1001 + COWER_S + 1, 30)
  check(owed2[10] === 0 && c2.state === 'back' && g2.pending().some((x) => x[0] === c2.key && x[7] === 'rejoin'), 'and after it, walks back to its round, a rejoin owed', c2.state)

  // A peer hears the cower anchor: its giant cowers there and screams.
  const peer = make()
  step(peer, 1000, 1001, 30)
  const pc = giantOf(peer)
  peer.apply([pc.key, 1001, m.cells[0][0], 0, m.cells[0][1], 0, -1, 'cower', 'client-7', 1001 + COWER_S, 1], 1001.05)
  check(pc.state === 'cower' && pc.live.by === 'client-7' && peer.voices([]).length === 1, "a peer's giant cowers on a cower anchor, and screams", pc.state)
}

console.log('\nher spider')
{
  // Chasing her, she holds up a spider: it bellows, owes a flee anchor, and runs from her for FLEE_S, landing no blow.
  const g = make()
  step(g, 1000, 1001, 30)
  const c = giantOf(g)
  step(g, 1001, 1001.2, 30, herAt(c, 1, NOTICE_M - 2))
  g.voices([])
  g.pending()
  g.dread = true
  step(g, 1001.2, 1001.23, 30, herAt(c, 1, DREAD_M + 2))
  check(c.state === 'chase', `${DREAD_M + 2} m off, her spider does not put it to flight`, c.state)
  const her = herAt(c, 1, DREAD_M - 1)
  const d0 = Math.hypot(c.sx - her[0], c.sz - her[2])
  step(g, 1001.23, 1001.3, 30, her)
  const said = g.voices([]).filter((v) => v.sound !== undefined)
  const owed = g.pending().find((x) => x[0] === c.key && x[7] === 'flee')
  check(c.state === 'flee' && said.length === 1 && said[0].rule === 'giantScream', 'held up, a spider sets the giant chasing her bellowing and fleeing', c.state)
  check(owed !== undefined && Math.abs(owed[9] - (owed[1] + FLEE_S)) < 0.1, 'a flee anchor owed, carrying its end', JSON.stringify(owed))
  let blows = 0, out = 0
  step(g, 1001.33, 1001 + FLEE_S - 1, 30, her, () => { blows += g.drainBlows().length; if (labyrinths.nodeAt(site, c.sx, c.sz) === -1) out++ })
  check(c.state === 'flee' && blows === 0 && out === 0 && Math.hypot(c.sx - her[0], c.sz - her[2]) > d0 + 2, `for ${FLEE_S} s it runs from her inside the maze, harmless`, `${c.state}, ${blows} HP, ${Math.hypot(c.sx - her[0], c.sz - her[2]).toFixed(1)} m off, ${out} ticks out`)

  // On its round, it sees her with a spider: it flees at once rather than chase.
  const g2 = make()
  step(g2, 1000, 1001, 30)
  const c2 = giantOf(g2)
  g2.dread = true
  step(g2, 1001, 1001.2, 30, herAt(c2, 1, DREAD_M - 1))
  check(c2.state === 'flee', `a giant on its round that sees her holding a spider within ${DREAD_M} m flees instead of chasing`, c2.state)
  const g3 = make()
  step(g3, 1000, 1001, 30)
  const c3 = giantOf(g3)
  g3.dread = true
  step(g3, 1001, 1001.2, 30, herAt(c3, 1, NOTICE_M - 2))
  check(c3.state === 'chase', `one that sees her holding a spider ${NOTICE_M - 2} m off chases`, c3.state)
  const g4 = make()
  step(g4, 1000, 1001, 30)
  const c4 = giantOf(g4)
  g4.dread = g4.glow = true
  step(g4, 1001, 1001.2, 30, herAt(c4, -1, NOTICE_M - 2))
  check(c4.state === 'chase', `one that sees her lit lantern ${NOTICE_M - 2} m behind it chases`, c4.state)

  // A peer hears the flee anchor: its giant flees too.
  const peer = make()
  step(peer, 1000, 1001, 30)
  const pc = giantOf(peer)
  peer.apply([pc.key, 1001, m.cells[0][0], 0, m.cells[0][1], 0, -1, 'flee', 'client-7', 1001 + FLEE_S, 0], 1001.05)
  check(pc.state === 'flee' && pc.live.by === 'client-7', "a peer's giant flees on a flee anchor", pc.state)
}

console.log('\nher sword')
{
  // Chasing her, her blade lands: it cries out, owes a wound anchor, and runs from her for FLEE_S, landing no blow.
  const g = make()
  step(g, 1000, 1001, 30)
  const c = giantOf(g)
  const her = herAt(c, 1, REACH_M + 1)
  step(g, 1001, 1001.2, 30, her)
  g.voices([])
  g.pending()
  g.cut([{ x: c.x + HEIGHT_M, y: c.y + 1, z: c.z }], 1001.2)
  check(c.state === 'chase' && g.voices([]).length === 0, 'a swing that misses it is nothing', c.state)
  const d0 = Math.hypot(c.sx - her[0], c.sz - her[2])
  g.cut([{ x: c.x + 0.3, y: c.y + 1.5, z: c.z }], 1001.2)
  const said = g.voices([])
  const owed = g.pending().find((x) => x[0] === c.key && x[7] === 'wound')
  check(c.state === 'flee' && said.length === 1 && said[0].sound === 'humanScreamMan2' && said[0].rule === 'giantScream', 'her blade in its body sets it crying out in pain and fleeing', `${c.state} ${JSON.stringify(said)}`)
  check(owed !== undefined && Math.abs(owed[9] - (owed[1] + FLEE_S)) < 0.1, 'a wound anchor owed, carrying its end', JSON.stringify(owed))
  g.cut([{ x: c.x + 0.3, y: c.y + 1.5, z: c.z }], 1003)
  check(g.voices([]).length === 0, 'a fleeing giant cut again does not cry out again')
  let blows = 0
  step(g, 1001.23, 1001 + FLEE_S - 1, 30, her, () => { blows += g.drainBlows().length })
  check(c.state === 'flee' && blows === 0 && Math.hypot(c.sx - her[0], c.sz - her[2]) > d0 + 2, `for ${FLEE_S} s it runs from her, harmless`, `${c.state}, ${blows} HP`)

  // A giant on its round, cut, flees too.
  const g2 = make()
  step(g2, 1000, 1001, 30)
  const c2 = giantOf(g2)
  g2.cut([{ x: c2.x, y: c2.y + 1, z: c2.z }], 1001)
  check(c2.state === 'flee' && c2.live.by === null, 'a giant on its round, cut, flees, this client its authority', c2.state)

  // A peer hears the wound anchor: its giant cries out and flees too.
  const peer = make()
  step(peer, 1000, 1001, 30)
  const pc = giantOf(peer)
  peer.voices([])
  peer.apply([pc.key, 1001, m.cells[0][0], 0, m.cells[0][1], 0, -1, 'wound', 'client-7', 1001 + FLEE_S, 0], 1001.05)
  const peerSaid = peer.voices([])
  check(pc.state === 'flee' && pc.live.by === 'client-7' && peerSaid.length === 1 && peerSaid[0].sound === 'humanScreamMan2', "a peer's giant cries out and flees on a wound anchor", pc.state)
}

console.log(failures === 0 ? '\nall giant checks passed' : `\n${failures} giant check(s) FAILED`)
process.exit(failures === 0 ? 0 : 1)
