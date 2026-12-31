// Gates for the palisade labyrinths (src/v2/layers/labyrinths.js, render/palisades.js; DESIGN.md §41), on the shipped world.
//
//   node scripts/check-labyrinths.mjs [every=1]
//
// Pure, every labyrinth: the cells are one maze -- every cell reached from the one entrance, one door to the middle --
// and every point of wall line stands under a post's face or in a crack no wider than CRACK.width. Walked, every `every`th labyrinth: flooded on a
// quarter-metre grid by WalkSurface's own heightAt and fits against Palisades' columnAt, every cell is reached from
// outside, and with the gate plugged none is. Climbed, on the first labyrinth's towers: the desktop's walk up a ladder onto its deck
// and back down unhurt, a hold that keeps her height until she walks, and a walk off the held ladder priced as a fall.
// The scaffolds: the ways up drop as often as they must, the ropes drawn are the nets that stop her, no teleport lob passes a net, and no hand takes a rung through one.
// A tower labyrinth's middle counts as reached at its scaffold's ground ladder's foot; the scaffold itself is gated by check-labyrinth-walls and check-labyrinth-clock.

import * as THREE from 'three'

import { planShipped } from './lib/island.mjs'
import { BiomeField } from '../src/v2/layers/biome.js'
import { CARROTS, CRACK, DEAD_ENDS_MAX, POST_FACE, POST_GIRTH, POST_HEIGHT, POST_R, POST_STRIDE, TOWER } from '../src/v2/layers/labyrinths.js'
import { Palisades } from '../src/v2/render/palisades.js'
import { DROPS, GROUND, PLANK, PLANK_NODE, SCAFFOLD, SIDES, edgeOf, fewestDrops, frameOf, graphOf, inHatch, levelY, nodeOf, placeOf, reachFrom } from '../src/v2/layers/scaffold.js'
import { NET, netPanels, netRopes, scaffoldLadders } from '../src/v2/render/scaffold-parts.js'
import { WalkSurface, netLanding } from '../src/v2/walk.js'
import { LOCOMOTION, Player } from '../src/player.js'
import { CLIMB, Climb } from '../src/v2/climb.js'
import { SEED, WORLD_HALF } from '../src/v2/config.js'

const EVERY = Number(process.argv[2] ?? 1)
const MIN_LABYRINTHS = 20
// A corridor leaves the walker's centre a band about 0.75 m across; a 0.5 m grid cannot step diagonally through it.
const GRID = 0.25

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}

const { field } = await planShipped()
const labyrinths = new BiomeField({ seed: SEED, ground: field }).labyrinths

const sites = labyrinths.sitesIn(-WORLD_HALF, -WORLD_HALF, WORLD_HALF, WORLD_HALF).slice()
check(sites.length >= MIN_LABYRINTHS, `the world holds at least ${MIN_LABYRINTHS} labyrinths`, `${sites.length}`)

console.log('\nthe maze and its posts')
let worstGap = 0
const girths = [Infinity, -Infinity]
let towerCount = 0, carrotCount = 0, deadMost = 0
// Half the widest crack, and 2 mm for the line bending between two posts.
const HALF_CRACK = CRACK.width[1] / 2 + 0.002
for (const s of sites) {
  const m = labyrinths.mazeOf(s)
  const { sectors, offs, wallCw, wallIn, wallOut } = m
  const rings = sectors.length
  const label = `labyrinth at (${s.cx.toFixed(0)}, ${s.cz.toFixed(0)})`
  // Through open walls only, from the entrance cell.
  const seen = new Uint8Array(offs[rings])
  const queue = [offs[rings - 1] + m.entrance]
  seen[queue[0]] = 1
  const go = (k, j) => { const id = offs[k] + j; if (!seen[id]) { seen[id] = 1; queue.push(id) } }
  for (let q = 0; q < queue.length; q++) {
    let k = 0
    while (queue[q] >= offs[k + 1]) k++
    const j = queue[q] - offs[k], n = sectors[k]
    if (!wallCw[k][j]) go(k, (j + 1) % n)
    if (!wallCw[k][(j - 1 + n) % n]) go(k, (j - 1 + n) % n)
    if (k > 0 && !wallIn[k][j]) go(k - 1, Math.floor((j * sectors[k - 1]) / n))
    if (k + 1 < rings) {
      const f = sectors[k + 1] / n
      for (let i = 0; i < f; i++) if (!wallIn[k + 1][j * f + i]) go(k + 1, j * f + i)
    }
  }
  const reached = seen.reduce((a, b) => a + b, 0)
  const ways = wallOut.length - wallOut.reduce((a, b) => a + b, 0)
  const doors = wallIn[0].length - wallIn[0].reduce((a, b) => a + b, 0)
  check(reached === offs[rings] && ways === 1 && doors === 1 && m.torches.length === 2,
    `${label}: every cell reached from the one entrance, one door to the middle, two torches`,
    `${reached}/${offs[rings]} reached, ${ways} ways in, ${doors} doors, ${m.torches.length} torches`)

  // The towers: at least TOWER.least, each post clear of every wall (a centimetre's kiss allowed).
  let clash = 0
  for (const t of m.towers) for (const [x, z] of t.corners) if (labyrinths.wallAt(x, z, POST_R * TOWER.girth - 0.01)) clash++
  towerCount += m.towers.length
  if (m.towers.length < TOWER.least || clash > 0) check(false, `${label}: at least ${TOWER.least} towers, their posts clear of the walls`, `${m.towers.length} towers, ${clash} posts in a wall`)

  // The dead ends' carrots: 1 to CARROTS.most in each, on its node, clear of walls and tower posts.
  const dead = m.cells.map((_, id) => id).filter((id) => m.ways[id].length === 1)
  const per = new Map(dead.map((id) => [id, 0]))
  let astray = 0
  for (const [x, z] of labyrinths.carrotsOf(s)) {
    const id = labyrinths.nodeAt(s, x, z)
    if (per.has(id)) per.set(id, per.get(id) + 1)
    if (!per.has(id) || labyrinths.wallAt(x, z, 0.05) || m.towers.some((t) => t.corners.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < POST_R * TOWER.girth + 0.05))) astray++
  }
  const counts = [...per.values()]
  carrotCount += counts.reduce((a, b) => a + b, 0)
  deadMost = Math.max(deadMost, dead.length)
  if (dead.length === 0 || dead.length > DEAD_ENDS_MAX || astray > 0 || counts.some((n) => n < 1 || n > CARROTS.most)) check(false, `${label}: 1 to ${CARROTS.most} carrots at every dead end, clear of walls and posts`, `${dead.length} dead ends, ${astray} astray, ${Math.min(...counts)}-${Math.max(...counts)} each`)

  // Every point of every wall line under a post's face (its mean radius at its girth) or in a crack at most CRACK.width wide, and no line's girths scaled far past POST_GIRTH to land it.
  const posts = labyrinths.postsOf(s)
  const H = 1, grid = new Map()
  for (let i = 0; i < posts.length; i += POST_STRIDE) {
    const key = Math.floor(posts[i] / H) * 65536 + Math.floor(posts[i + 1] / H)
    if (!grid.has(key)) grid.set(key, [])
    const girth = posts[i + 6]
    grid.get(key).push(posts[i], posts[i + 1], POST_R * POST_FACE * girth)
    girths[0] = Math.min(girths[0], girth)
    girths[1] = Math.max(girths[1], girth)
  }
  const nearest = (x, z) => {
    let best = Infinity
    const gx = Math.floor(x / H), gz = Math.floor(z / H)
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const list = grid.get((gx + dx) * 65536 + gz + dz)
      if (list) for (let q = 0; q < list.length; q += 3) best = Math.min(best, Math.hypot(list[q] - x, list[q + 1] - z) - list[q + 2])
    }
    return best
  }
  let gap = 0
  const seg = m.segments
  for (let k = 0; k < seg.length; k += 4) {
    const L = Math.hypot(seg[k + 2] - seg[k], seg[k + 3] - seg[k + 1])
    for (let t = 0; t <= L; t += 0.05) gap = Math.max(gap, nearest(seg[k] + ((seg[k + 2] - seg[k]) * t) / L, seg[k + 1] + ((seg[k + 3] - seg[k + 1]) * t) / L))
  }
  worstGap = Math.max(worstGap, gap)
  if (gap > HALF_CRACK) check(false, `${label}: every point of wall under a post or a crack`, `${(gap * 2).toFixed(3)} m crack`)
}
check(worstGap <= HALF_CRACK, `every labyrinth: every point of wall under a post or a crack at most ${CRACK.width[1]} m`, `widest ${(worstGap * 2).toFixed(3)} m`)
check(true, 'every labyrinth: its towers', `${towerCount} in all`)
check(true, `every labyrinth: 1 to ${CARROTS.most} carrots at every dead end, at most ${DEAD_ENDS_MAX} dead ends`, `${carrotCount} carrots, most dead ends ${deadMost}`)
check(girths[0] > POST_GIRTH[0] * 0.7 && girths[1] < POST_GIRTH[1] * 1.3, 'every labyrinth: girths within 30% of POST_GIRTH (a metre-long line scales by up to a quarter)', `${girths[0].toFixed(2)}-${girths[1].toFixed(2)}`)

// The drums' reach (ambience.js RULES.drums): along every eighth of a turn, heard just inside the reach and not just past it, rising toward the middle, and the middle only within it.
{
  const R = 20, out = {}
  let bad = 0
  for (const s of sites) {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, ux = Math.cos(a), uz = Math.sin(a)
      let edge = 1
      while (labyrinths.insideAt(s.cx + ux * edge, s.cz + uz * edge)) edge += 0.05
      const at = (d) => labyrinths.nearness(s.cx + ux * d, s.cz + uz * d, R, out) ? { ...out } : null
      const inReach = at(edge + R - 0.2), past = at(edge + R + 0.2), wall = at(edge - 0.2), mid = at(0.5), ring0 = at(s.centre + 1.5)
      if (!inReach || past || inReach.near > 0.02 || inReach.middle || !wall || wall.near <= inReach.near || wall.middle || !mid || !mid.middle || mid.near !== 1 || ring0.middle || inReach.s !== s) bad++
    }
  }
  check(bad === 0, 'every labyrinth: its drums heard to 20 m past its outline, rising toward the middle, which is only its middle', `${bad} bearings wrong`)
}

// The giant's graph (mazeOf `ways`): one piece from the middle, every node found where it is by nodeAt, and every leg -- a node, the opening, the next node -- WAY_PAD clear of the walls.
{
  const WAY_PAD = 0.25
  let split = 0, lost = 0, legs = 0, grazed = 0
  for (const s of sites) {
    const m = labyrinths.mazeOf(s), total = m.cells.length
    const at = (id) => (id === total ? m.middle : m.cells[id])
    const seen = new Uint8Array(total + 1), queue = [total]
    seen[total] = 1
    for (let q = 0; q < queue.length; q++) for (const w of m.ways[queue[q]]) if (!seen[w.to]) { seen[w.to] = 1; queue.push(w.to) }
    if (queue.length !== total + 1) split++
    for (let id = 0; id <= total; id++) {
      if (labyrinths.nodeAt(s, ...at(id)) !== id) lost++
      for (const w of m.ways[id]) {
        legs++
        const pts = [at(id), [w.x, w.z], at(w.to)]
        let hit = false
        for (let p = 0; p < 2 && !hit; p++) {
          const [ax, az] = pts[p], [bx, bz] = pts[p + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1)
          for (let i = 0; i <= n && !hit; i++) hit = labyrinths.wallAt(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, WAY_PAD)
        }
        if (hit) grazed++
      }
    }
  }
  check(split === 0, 'every labyrinth: the giant\'s graph is one piece, the middle to every cell', `${split} split`)
  check(lost === 0, 'every labyrinth: nodeAt finds every cell\'s and the middle\'s node where it is', `${lost} lost`)
  check(grazed === 0, `every labyrinth: every leg of the graph ${WAY_PAD} m clear of the walls`, `${grazed}/${legs} grazed`)
}

// aimOf, a dragon's way on foot: from outside opposite the gate to the middle, and back out to outside a quarter turn round, stepping 0.2 m at its aim, never on a wall's line.
{
  const STEP = 0.2, aim = [0, 0]
  let stuck = 0, walled = 0
  const walk = (s, x, z, tx, tz) => {
    for (let n = 0; n < 4000; n++) {
      if (Math.hypot(tx - x, tz - z) < STEP) return true
      labyrinths.aimOf(s, x, z, tx, tz, aim)
      const d = Math.hypot(aim[0] - x, aim[1] - z)
      x += ((aim[0] - x) / d) * Math.min(STEP, d)
      z += ((aim[1] - z) / d) * Math.min(STEP, d)
      if (labyrinths.wallAt(x, z, 0)) { walled++; return true }
    }
    stuck++
    return false
  }
  for (const s of sites) {
    const m = labyrinths.mazeOf(s), a = Math.atan2(m.mouth[1] - s.cz, m.mouth[0] - s.cx), r = s.reach + 3
    walk(s, s.cx - Math.cos(a) * r, s.cz - Math.sin(a) * r, ...m.middle)
    walk(s, ...m.middle, s.cx + Math.cos(a + Math.PI / 2) * r, s.cz + Math.sin(a + Math.PI / 2) * r)
  }
  check(stuck === 0, 'every labyrinth: aimOf walks in by the gate to the middle and back out', `${stuck} stuck`)
  check(walled === 0, 'every labyrinth: aimOf\'s way never crosses a wall\'s line', `${walled} walls crossed`)
}

console.log('\nthe walker in the walls')
// Palisades' stone answers off the labyrinths and the field alone, so the gate walks the shipped columnAt without the meshes.
const palisades = Object.assign(Object.create(Palisades.prototype), { labyrinths, field, _ladders: new WeakMap() })
let plug = null
const plugStone = {
  columnAt: (x, z, _min, out) => {
    if (plug === null) return 0
    const [ax, az, bx, bz] = plug, dx = bx - ax, dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    if ((x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 >= POST_R * POST_R) return 0
    out[0] = -Infinity
    out[1] = Infinity
    return 1
  },
  blockTopAt: () => -Infinity,
}
const walk = new WalkSurface(field, { columnAt: () => 0, blockTopAt: () => -Infinity }, { trunkAt: () => false })
walk.addStone(palisades)
walk.addStone(plugStone)

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
// A flood over [x0, x1] x [z0, z1] from `starts` on the grid, by the walker's step: her foot height carried, the next
// tread whatever heightAt finds within her reach, climbed only as Player._walkable allows, and only where she fits.
const MAX_TAN = Math.tan((LOCOMOTION.maxSlopeDeg * Math.PI) / 180)
const climbs = (x, z, h0, dx, dz, h1) => (h1 - h0) / GRID <= MAX_TAN ||
  (walk.heightAt(x + dx * LOCOMOTION.stride, z + dz * LOCOMOTION.stride, h0) - h0) / LOCOMOTION.stride <= MAX_TAN
function flood(x0, z0, x1, z1, starts) {
  const w = Math.round((x1 - x0) / GRID) + 1, h = Math.round((z1 - z0) / GRID) + 1
  const y = new Float64Array(w * h).fill(NaN)
  const queue = []
  for (const [sx, sz] of starts) {
    const i = Math.round((sx - x0) / GRID), j = Math.round((sz - z0) / GRID)
    const x = x0 + i * GRID, z = z0 + j * GRID
    const foot = walk.heightAt(x, z)
    if (!Number.isNaN(y[j * w + i]) || !walk.fits(x, z, foot)) continue
    y[j * w + i] = foot
    queue.push(j * w + i)
  }
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q], i = k % w, j = (k / w) | 0
    for (const [di, dj] of STEPS) {
      const a = i + di, b = j + dj
      if (a < 0 || b < 0 || a >= w || b >= h || !Number.isNaN(y[b * w + a])) continue
      const x = x0 + a * GRID, z = z0 + b * GRID
      const foot = walk.heightAt(x, z, y[k])
      if (!climbs(x0 + i * GRID, z0 + j * GRID, y[k], di, dj, foot) || !walk.fits(x, z, foot)) continue
      y[b * w + a] = foot
      queue.push(b * w + a)
    }
  }
  // A cell centre counts as reached when the grid node nearest it, or one beside it, is: a centre can fall within a capsule of a wall's end.
  return {
    at: (x, z) => {
      const i = Math.round((x - x0) / GRID), j = Math.round((z - z0) / GRID)
      for (const [di, dj] of [[0, 0], ...STEPS]) if (!Number.isNaN(y[(j + dj) * w + i + di])) return true
      return false
    },
  }
}

for (let si = 0; si < sites.length; si += EVERY) {
  const s = sites[si]
  const m = labyrinths.mazeOf(s)
  const label = `labyrinth at (${s.cx.toFixed(0)}, ${s.cz.toFixed(0)})`
  const pad = s.reach + 2
  const bx0 = s.cx - pad, bz0 = s.cz - pad, bx1 = s.cx + pad, bz1 = s.cz + pad
  const ring = []
  for (let t = 0; t <= 2 * pad; t += GRID) ring.push([bx0 + t, bz0], [bx0 + t, bz1], [bx0, bz0 + t], [bx1, bz0 + t])
  // A tower's cell counts at its ladder's foot, the middle at the altar's front (a scaffold's, at its ground ladder's foot): the tower and the plinth stand on their centres.
  const towerAt = new Map(m.towers.map((t) => [t.cell, [t.x + t.ux * TOWER.foot, t.z + t.uz * TOWER.foot]]))
  const marks = m.cells.map((c, id) => towerAt.get(id) ?? c)
  if (m.scaffold === null) marks.push([m.altar.x + m.altar.ux * 0.9, m.altar.z + m.altar.uz * 0.9])
  else marks.push(scaffoldLadders(m.scaffold, (x, z) => field.heightAt(x, z)).filter((l) => l.ground).map((l) => [l.x, l.z])[0])
  const missedFrom = () => {
    const f = flood(bx0, bz0, bx1, bz1, ring)
    return marks.map((p, id) => id).filter((id) => !f.at(...marks[id]))
  }
  const nameOf = (id) => id === m.cells.length ? (m.scaffold === null ? 'the altar' : 'the scaffold\'s ladder') : towerAt.has(id) ? `tower ${id}'s ladder` : `cell ${id}`
  plug = null
  const missed = missedFrom()
  check(missed.length === 0, `${label}: the walker reaches every cell, every ladder's foot and the altar from outside`, missed.length ? `missed ${missed.map(nameOf).join(', ')}` : `${marks.length} marks`)
  // The outer wall is lines[0], one arc from the gate's far post round to its near one: plug the chord between its ends.
  const outer = m.lines[0].xz
  plug = [outer[0], outer[1], outer[outer.length - 2], outer[outer.length - 1]]
  const shut = marks.length - missedFrom().length
  plug = null
  check(shut === 0, `${label}: and with the gate plugged, none`, `${shut} reached`)
}

console.log('\nthe climber on the towers')
{
  const DT = 1 / 60
  const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera()
  rig.add(camera)
  camera.position.y = 1.6
  const player = new Player(rig, camera, walk)
  const climb = new Climb(player, [palisades], () => { throw new Error('a palisade ladder has no act') })
  const still = () => ({ move: 0, strafe: 0, lift: 0, turn: 0, unstick: false, instant: true })
  // Faces her along (fx, fz) and walks `move` for up to `secs`, the climb first as main.js runs it; the worst fall on the way.
  const walkFor = (fx, fz, move, secs, until = () => false) => {
    rig.rotation.set(0, Math.atan2(-fx, -fz), 0)
    rig.updateMatrixWorld(true)
    let fell = 0
    for (let t = 0; t < secs && !until(); t += DT) {
      const input = { ...still(), move }
      climb.desk(DT, input, fx, fz)
      player.update(DT, input)
      rig.updateMatrixWorld(true)
      fell = Math.max(fell, player.fell)
    }
    return fell
  }
  const m = labyrinths.mazeOf(sites[0])
  let ups = 0, downs = 0, holds = 0, drops = 0, pulls = 0, backs = 0, lands = 0, early = 0
  for (const t of m.towers) {
    const deck = field.heightAt(t.x, t.z) + TOWER.deck
    const fx = t.x + t.ux * TOWER.foot, fz = t.z + t.uz * TOWER.foot
    player.teleportTo(fx + t.ux * 0.3, fz + t.uz * 0.3)
    const upFell = walkFor(-t.ux, -t.uz, 1, 15, () => !player.held && Math.abs(player.standY - deck) < 0.05)
    if (upFell === 0 && Math.abs(player.standY - deck) < 0.05 && Math.hypot(rig.position.x - t.x, rig.position.z - t.z) < 0.3) ups++
    const downFell = walkFor(t.ux, t.uz, 1, 15, () => !player.held && player.standY < deck - 1)
    if (downFell === 0 && Math.abs(player.standY - field.heightAt(fx, fz)) < 0.1) downs++
    // Held halfway up, a still second keeps her there; walking back off the ladder is a fall from there.
    player.teleportTo(fx, fz)
    player.hold(field.heightAt(fx, fz) + 4)
    const heldY = rig.position.y
    for (let t2 = 0; t2 < 1; t2 += DT) player.update(DT, still())
    if (rig.position.y === heldY && player.held) holds++
    if (walkFor(-t.ux, -t.uz, -1, 4) > 3.5) drops++
    // A headset hand grips a rung at chest height and draws down 0.8 m: she rises 0.8 m and stays when it lets go.
    player.teleportTo(fx, fz)
    const y0 = rig.position.y, hand = new THREE.Vector3(t.x + t.ux * TOWER.ladderOut, 0, t.z + t.uz * TOWER.ladderOut)
    for (let i = 0; i <= 40; i++) {
      hand.y = rig.position.y + 1.2 - (0.8 * i) / 40
      if (i === 0) climb.take('right', hand, [{ x: fx, y: y0 + 1.2, z: fz }])
      climb.pull('right', true, hand)
    }
    climb.pull('right', false, hand)
    for (let t2 = 0; t2 < 1; t2 += DT) player.update(DT, still())
    if (Math.abs(rig.position.y - y0 - 0.8) < 0.02 && player.held) pulls++
    // Round the back of the ladder, between it and the tower: the hand touches its rungs and takes none.
    const bx = t.x + t.ux * (TOWER.ladderOut - 0.3), bz = t.z + t.uz * (TOWER.ladderOut - 0.3)
    player.teleportTo(bx, bz, field.heightAt(bx, bz))
    if (climb.take('right', hand.set(t.x + t.ux * TOWER.ladderOut, rig.position.y + 1.2, t.z + t.uz * TOWER.ladderOut), [{ x: bx, y: rig.position.y + 1.2, z: bz }]) && !player.held) backs++
    climb.pull('right', false, hand)
    // Climbing, her waist still under the deck and then over it: whether a spot on the deck is a walk from where a teleport starts.
    player.teleportTo(fx, fz)
    hand.set(t.x + t.ux * TOWER.ladderOut, rig.position.y + 1.2, t.z + t.uz * TOWER.ladderOut)
    climb.take('right', hand, [{ x: fx, y: hand.y, z: fz }])
    player.hold(deck - CLIMB.waist - 0.05)
    if (climb.deck() !== null) early++
    player.hold(deck - CLIMB.waist + 0.05)
    const from = climb.deck(), on = { x: t.x - t.ux * 0.3, z: t.z - t.uz * 0.3 }
    if (from !== null && player.pathFrom(from.x, from.z, on.x, on.z, from.y, deck) && !player.pathFrom(fx, fz, on.x, on.z, rig.position.y, deck)) lands++
    climb.pull('right', false, hand)
  }
  const n = m.towers.length
  const across = { x: 0, z: 0 }, [wx, wz] = m.lines[0].xz, wy = field.heightAt(wx, wz) + POST_HEIGHT
  const onTop = palisades.onWallTop(wx, wz, wy, across), { x: nx, z: nz } = across
  check(onTop && Math.abs(Math.hypot(nx, nz) - 1) < 1e-6 && !palisades.onWallTop(wx, wz, wy - 1, across) && !palisades.onWallTop(wx + nx, wz + nz, wy, across),
    'feet at a wall\'s top are on its points, with the unit across it; a metre lower or a metre off, not')
  check(ups === n, 'every tower: walked up its ladder onto its deck, unhurt', `${ups}/${n}`)
  check(downs === n, 'and walked off its deck down the ladder to its foot, unhurt', `${downs}/${n}`)
  check(pulls === n, 'a gripped rung drawn down 0.8 m lifts her 0.8 m, held when the hand lets go', `${pulls}/${n}`)
  check(lands === n && early === 0, 'up a ladder to her waist through its deck she can teleport onto it, and no sooner', `${lands}/${n}, ${early} sooner`)
  check(backs === n, "from behind a tower's ladder a hand touches its rungs and takes none", `${backs}/${n}`)
  check(holds === n && drops === n, 'held 4 m up, she stays; walking back off the ladder is a fall from there', `${holds}/${n} held, ${drops}/${n} fell`)
}

console.log('\nthe scaffolds and their nets')
{
  const ground = (x, z) => field.heightAt(x, z)
  const scaffolds = sites.map((s) => labyrinths.mazeOf(s).scaffold).filter((sc) => sc !== null)
  const drops = scaffolds.map((sc) => fewestDrops(graphOf(sc)))
  check(DROPS >= 2 && drops.every((d) => d >= DROPS), `every way to a plank drops at least ${DROPS} ledges`, `${scaffolds.length} scaffolds, fewest ${Math.min(...drops)}`)

  // Over the nets' frames: each rope on a panel, and no point of a panel further from a rope than half a mesh.
  const EPS = 0.02
  let loose = 0, gaps = 0, ropes = 0
  for (const sc of scaffolds.slice(0, 12)) {
    const { floors, walls } = netPanels(sc), rods = []
    netRopes(sc, ground, (...r) => rods.push(r))
    ropes += rods.length
    const onNet = (a, y, b) => {
      for (let l = 1; l <= SCAFFOLD.floors; l++) {
        const foot = levelY(sc, ground, l)
        if (Math.abs(y - foot) < 0.04 && floors[l].some((r) => a > r[0] - EPS && a < r[1] + EPS && b > r[2] - EPS && b < r[3] + EPS)) return true
        if (y > foot - 0.04 && y < foot + SCAFFOLD.wall + EPS && walls[l].some((w) => Math.abs((w.onA ? a : b) - w.line) < EPS && (w.onA ? b : a) > w.lo - EPS && (w.onA ? b : a) < w.hi + EPS)) return true
      }
      return false
    }
    for (const [a0, y0, b0, a1, y1, b1] of rods) for (let k = 0; k <= 10; k++) if (!onNet(a0 + ((a1 - a0) * k) / 10, y0 + ((y1 - y0) * k) / 10, b0 + ((b1 - b0) * k) / 10)) loose++
    const roped = (a, y, b) => rods.some(([a0, y0, b0, a1, y1, b1]) => {
      const u = a1 - a0, v = y1 - y0, w = b1 - b0, t = Math.max(0, Math.min(1, ((a - a0) * u + (y - y0) * v + (b - b0) * w) / (u * u + v * v + w * w)))
      return Math.hypot(a - a0 - u * t, y - y0 - v * t, b - b0 - w * t) <= NET.strand / 2 + 0.03
    })
    for (let l = 1; l <= SCAFFOLD.floors; l++) {
      const foot = levelY(sc, ground, l)
      for (const [a0, a1, b0, b1] of floors[l]) for (let i = 0; i <= 7; i++) for (let j = 0; j <= 7; j++) if (!roped(a0 + ((a1 - a0) * i) / 7, foot, b0 + ((b1 - b0) * j) / 7)) gaps++
      for (const w of walls[l]) for (let i = 0; i <= 7; i++) for (let j = 0; j <= 7; j++) {
        const t = w.lo + ((w.hi - w.lo) * i) / 7, y = foot + (SCAFFOLD.wall * j) / 7
        if (!roped(w.onA ? w.line : t, y, w.onA ? t : w.line)) gaps++
      }
    }
  }
  check(loose === 0 && gaps === 0, 'every rope lies on a net that stops her, and every net is roped across', `${ropes} ropes, ${loose} off a net, ${gaps} bare spots`)

  // Lobs as main.js aimTeleport throws them, from the middle of every floored bay all round and at five pitches. Where one ends is read off the panels at 1 cm: the first net on its way is the last it may pass.
  const V = 6.5, G = 9.81, STEP = 0.04
  // A step's chord strays a couple of millimetres off the lob, so a panel's own edge is not asked.
  const EDGE = 0.005
  const inRect = (r, a, b) => a > r[0] + EDGE && a < r[1] - EDGE && b > r[2] + EDGE && b < r[3] - EDGE
  let lobs = 0, sunk = 0, floorless = 0
  for (const sc of scaffolds.slice(0, 12)) {
    const { floors, walls } = netPanels(sc)
    const frame = (p) => [(p.x - sc.cx) * sc.ux + (p.z - sc.cz) * sc.uz, (p.x - sc.cx) * sc.vx + (p.z - sc.cz) * sc.vz]
    const passes = (p, q) => {
      const [a0, b0] = frame(p), [a1, b1] = frame(q)
      for (let l = 1; l <= SCAFFOLD.floors; l++) {
        const foot = levelY(sc, ground, l)
        const t = (foot - p.y) / (q.y - p.y), a = a0 + (a1 - a0) * t, b = b0 + (b1 - b0) * t
        if (p.y > foot && q.y <= foot && floors[l].some((r) => inRect(r, a, b))) return true
        if (p.y > foot && p.y < foot + SCAFFOLD.wall - EDGE) for (const w of walls[l]) {
          const [u0, u1, v] = w.onA ? [a0, a1, b0] : [b0, b1, a0]
          if ((u0 - w.line) * (u1 - w.line) < 0 && v > w.lo + EDGE && v < w.hi - EDGE) return true
        }
      }
      return false
    }
    for (let l = 1; l <= SCAFFOLD.floors; l++) {
      const foot = levelY(sc, ground, l)
      for (let c = 0; c < SCAFFOLD.bays ** 2; c++) {
        if (!sc.floor[l][c]) continue
        const a = (Math.floor(c / SCAFFOLD.bays) - (SCAFFOLD.bays - 1) / 2) * SCAFFOLD.bay, b = ((c % SCAFFOLD.bays) - (SCAFFOLD.bays - 1) / 2) * SCAFFOLD.bay
        const o = { x: sc.cx + sc.ux * a + sc.vx * b, y: foot + 1.2, z: sc.cz + sc.uz * a + sc.vz * b }
        for (let h = 0; h < 16; h++) for (const pitch of [-1.2, -0.8, -0.4, 0, 0.4]) {
          const vx = Math.cos((h * Math.PI) / 8) * Math.cos(pitch) * V, vz = Math.sin((h * Math.PI) / 8) * Math.cos(pitch) * V, vy = Math.sin(pitch) * V
          const at = (t) => ({ x: o.x + vx * t, y: o.y + vy * t - 0.5 * G * t * t, z: o.z + vz * t })
          let net = null, tNet = 0
          for (let i = 1; i < 40 && net === null && at(i * STEP).y > foot - 1; i++) {
            net = netLanding(walk, at((i - 1) * STEP), at(i * STEP))
            tNet = STEP * (i - 1 + (net === null ? 1 : net.share))
          }
          lobs++
          for (let t = 0; t + 0.002 <= tNet; t += 0.002) if (passes(at(t), at(t + 0.002))) { sunk++; break }
          if (net === null) continue
          // Set down on the highest net, the plank's or the ground, under where the lob stopped.
          const p = at(tNet), [pa, pb] = frame(p)
          let want = -Infinity
          for (let q = 1; q <= SCAFFOLD.floors; q++) if (levelY(sc, ground, q) <= p.y + 0.02 && floors[q].some((r) => inRect(r, pa, pb))) want = levelY(sc, ground, q)
          if (net.hit.y < want - 0.03 || net.hit.y > p.y + 0.05) floorless++
        }
      }
    }
  }
  check(lobs > 10000 && sunk === 0, 'no teleport lob passes a net', `${sunk} of ${lobs}`)
  check(floorless === 0, 'a lob stopped by a net lands on the floor under it, not the storey below', `${floorless}`)

  // A hand at chest height on each ladder's rungs: her body beside its foot takes one and is set on the foot; behind its face, net wall or none, it touches and takes none.
  const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera()
  rig.add(camera)
  const player = new Player(rig, camera, walk), climb = new Climb(player, [palisades], () => {})
  let fronts = 0, backs = 0, netted = 0, taken = 0, footed = 0, through = 0, missed = 0
  for (const sc of scaffolds) {
    for (const l of scaffoldLadders(sc, ground)) {
      const hand = { x: l.px, y: l.bottom + 1.3, z: l.pz }
      const sx = l.x - l.uz * 0.2, sz = l.z + l.ux * 0.2
      player.teleportTo(sx, sz, l.bottom)
      fronts++
      if (climb.take('left', hand, [{ x: sx, y: l.bottom + 1.2, z: sz }]) && player.held) taken++
      if (Math.hypot(rig.position.x - l.x, rig.position.z - l.z) < 1e-6) footed++
      climb.pull('left', false, hand)
      const bx = l.px - l.ux * 0.6, bz = l.pz - l.uz * 0.6
      player.teleportTo(l.x, l.z, l.bottom)
      backs++
      if (palisades.screenAcross({ x: bx, y: l.bottom + 1.2, z: bz }, hand) !== Infinity) netted++
      const touched = climb.take('left', hand, [{ x: bx, y: l.bottom + 1.2, z: bz }])
      if (player.held) through++
      if (!touched) missed++
      climb.pull('left', false, hand)
    }
  }
  check(taken === fronts && footed === fronts, 'a hand takes the rungs of every scaffold ladder from beside its foot, and sets her on the foot', `${taken}/${fronts} taken, ${footed} on the foot`)
  check(netted > 50 && netted < backs && through === 0 && missed === 0, 'from behind its face, through a net wall or out in the open, it touches the rungs and takes none', `${through}/${backs} taken, ${netted} behind a net`)
}

console.log('\nthe scaffolds walked, climbed and teleported')
{
  const DT = 1 / 60, N = SCAFFOLD.bays, B = SCAFFOLD.bay
  const ground = (x, z) => field.heightAt(x, z)
  const scaffolds = sites.map((s) => labyrinths.mazeOf(s).scaffold).filter((sc) => sc !== null)
  const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera()
  rig.add(camera)
  camera.position.y = 1.6
  const player = new Player(rig, camera, walk), climb = new Climb(player, [palisades], () => { throw new Error('a scaffold ladder has no act') })
  const still = () => ({ move: 0, strafe: 0, lift: 0, turn: 0, unstick: false, instant: true })
  // Faces her along (fx, fz) and walks for up to `secs` until `until()`; on a ladder's edge the desktop's climb first, as main.js runs it off the headset.
  const walkFor = (fx, fz, move, secs, until, desk = false) => {
    rig.rotation.set(0, Math.atan2(-fx, -fz), 0)
    rig.updateMatrixWorld(true)
    for (let t = 0; t < secs && !until(); t += DT) {
      const input = { ...still(), move }
      if (desk) climb.desk(DT, input, fx, fz)
      player.update(DT, input)
      rig.updateMatrixWorld(true)
    }
  }
  // Lanes across a bay, from its middle line out.
  const LANES = [0, 0.15, -0.15, 0.3, -0.3]
  // Walks her straight at (x, z) until she is past it.
  const walkTo = (x, z) => {
    const dx = x - rig.position.x, dz = z - rig.position.z, d = Math.hypot(dx, dz)
    walkFor(dx / d, dz / d, 1, 2, () => (rig.position.x - x) * dx + (rig.position.z - z) * dz >= 0)
  }
  const settle = () => { for (let t = 0; t < 1.5; t += DT) player.update(DT, still()) }
  let spots = 0, fit = 0, posts = 0, holed = 0, hops = 0, hopped = 0, scaffoldsDone = 0
  const edges = { walk: 0, drop: 0, up: 0, down: 0 }
  const failed = { walk: [], teleport: [], drop: [], up: [], down: [] }
  const unreached = []
  for (const sc of scaffolds) {
    const name = `scaffold at (${sc.cx.toFixed(0)}, ${sc.cz.toFixed(0)})`
    // Bay (i, j)'s middle on level l, moved (oa, ob) in the frame.
    const at = (l, i, j, oa = 0, ob = 0) => {
      const a = (i - (N - 1) / 2) * B + oa, b = (j - (N - 1) / 2) * B + ob
      return { x: sc.cx + sc.ux * a + sc.vx * b, y: levelY(sc, ground, l), z: sc.cz + sc.uz * a + sc.vz * b }
    }
    // Whether she can stand at (oa, ob) from bay (i, j)'s middle: on its floor, not over a hatch, her capsule clear.
    const standable = (l, i, j, oa, ob) => {
      const t = at(l, i, j, oa, ob)
      return !inHatch(sc, l, i, j, (i - (N - 1) / 2) * B + oa, (j - (N - 1) / 2) * B + ob) && walk.fits(t.x, t.z, t.y, null)
    }
    // The node her feet stand on: a floored bay of the level they are on, the plank, or the ground.
    const nodeHere = () => {
      const x = rig.position.x, z = rig.position.z, y = player.standY
      const a = (x - sc.cx) * sc.ux + (z - sc.cz) * sc.uz, b = (x - sc.cx) * sc.vx + (z - sc.cz) * sc.vz
      const l = Math.round((y - levelY(sc, ground, 0)) / SCAFFOLD.rise), i = Math.floor(a / B + N / 2), j = Math.floor(b / B + N / 2)
      if (Math.abs(y - levelY(sc, ground, l)) > 0.05 || l < 1 || l > PLANK) return Math.abs(y - ground(x, z)) < 0.05 ? GROUND : -1
      if (l === PLANK) return PLANK_NODE
      return i >= 0 && j >= 0 && i < N && j < N && sc.floor[l][i * N + j] ? nodeOf(l, i, j) : -1
    }
    const done = []
    for (const [from, to, kind] of graphOf(sc)) {
      if (to < 0) continue
      edges[kind]++
      const p = placeOf(from), q = placeOf(to)
      let ok = false
      if (kind === 'walk' || kind === 'drop') {
        // Its sides: a walk's toward its bay, a drop's into an unwalled pit over its landing (to the ground, every such pit).
        const sides = SIDES.filter(([di, dj], d) => {
          const i2 = p.i + di, j2 = p.j + dj
          if (i2 < 0 || j2 < 0 || i2 >= N || j2 >= N || sc.walls[p.l][edgeOf(p.i, p.j, d)]) return false
          return q.l === 0 ? !sc.floor[p.l][i2 * N + j2] : q.i === i2 && q.j === j2
        })
        // Along a lane of its bay, round a hatch over its middle: on the floor near the middle, to 0.3 m short of the edge, across it to the next bay's lane, and on to near its middle. A drop walks its lane on into the pit.
        ok = sides.length > 0 && sides.every(([di, dj]) => {
          const pt = (l, i, j, along, across) => at(l, i, j, along * di - across * dj, along * dj + across * di)
          const stand = (l, i, j, along, across) => standable(l, i, j, along * di - across * dj, along * dj + across * di)
          const near = (l, i, j, sign) => LANES.map((o) => [0, 0.3 * sign].find((g) => stand(l, i, j, g, o)) ?? null)
          const out = near(p.l, p.i, p.j, 1), into = kind === 'walk' ? near(q.l, q.i, q.j, -1) : null
          const routes = []
          for (let a = 0; a < LANES.length; a++) {
            if (out[a] === null) continue
            if (kind === 'drop') routes.push([pt(p.l, p.i, p.j, out[a], LANES[a])])
            else for (let b = 0; b < LANES.length; b++) if (into[b] !== null) routes.push([pt(p.l, p.i, p.j, out[a], LANES[a]), pt(p.l, p.i, p.j, 0.45, LANES[a]), pt(q.l, q.i, q.j, -0.45, LANES[b]), pt(q.l, q.i, q.j, into[b], LANES[b])])
          }
          routes.sort((u, v) => (u.length > 1 ? Math.hypot(u[1].x - u[2].x, u[1].z - u[2].z) : 0) - (v.length > 1 ? Math.hypot(v[1].x - v[2].x, v[1].z - v[2].z) : 0))
          const walked = routes.some((w) => {
            player.teleportTo(w[0].x, w[0].z, w[0].y)
            if (kind === 'drop') {
              walkFor(sc.ux * di + sc.vx * dj, sc.uz * di + sc.vz * dj, 1, 2, () => player.standY < w[0].y - 1)
              settle()
              return nodeHere() === to
            }
            for (const v of w.slice(1)) walkTo(v.x, v.z)
            return nodeHere() === to && player.fell === 0
          })
          // The teleport's question, as main.js `lands` asks it, hop by hop along the route: the line walked from her feet ends on the landing.
          if (kind === 'walk' && !routes.some((w) => w.every((v, k) => k === 0 || (walk.fits(v.x, v.z, v.y, null) && player.pathFrom(w[k - 1].x, w[k - 1].z, v.x, v.z, w[k - 1].y, v.y))))) failed.teleport.push(`${name} ${from}->${to}`)
          return walked
        })
      } else {
        const ld = sc.ladders.find((d) => kind === 'up' ? nodeOf(d.l, d.i, d.j) === from && nodeOf(d.l + 1, d.i, d.j) === to : nodeOf(d.l + 1, d.i, d.j) === from && nodeOf(d.l, d.i, d.j) === to)
        const l = scaffoldLadders(sc, ground)[sc.ladders.indexOf(ld)]
        if (kind === 'up') {
          player.teleportTo(l.x + l.ux * 0.3, l.z + l.uz * 0.3, l.bottom)
          walkFor(-l.ux, -l.uz, 1, 15, () => !player.held && Math.abs(player.standY - l.top) < 0.05, true)
        } else {
          player.teleportTo(l.exitX, l.exitZ, l.top)
          walkFor(l.x - l.exitX, l.z - l.exitZ, 1, 15, () => !player.held && player.standY < l.top - 1, true)
          settle()
        }
        ok = !player.held && nodeHere() === to
      }
      if (ok) done.push([from, to, kind])
      else failed[kind].push(`${name} ${from}->${to}`)
    }
    const reach = reachFrom(done, () => true)
    if (reach.has(PLANK_NODE)) scaffoldsDone++
    else unreached.push(name)

    for (let l = 1; l <= SCAFFOLD.floors; l++) {
      const y = levelY(sc, ground, l)
      for (let c = 0; c < N * N; c++) {
        const ci = Math.floor(c / N), cj = c % N, m = at(l, ci, cj)
        if (!sc.floor[l][c] || inHatch(sc, l, ci, cj, (ci - (N - 1) / 2) * B, (cj - (N - 1) / 2) * B)) continue
        spots++
        if (!standable(l, ci, cj, 0, 0)) continue
        fit++
        // Into each of its four corner posts for a second: she stops at the post and never falls through the floor beside it.
        for (const [di, dj] of [[-0.5, -0.5], [-0.5, 0.5], [0.5, -0.5], [0.5, 0.5]]) {
          const p = at(l, ci + di, cj + dj), dx = p.x - m.x, dz = p.z - m.z
          player.teleportTo(m.x, m.z, y)
          let hole = null
          walkFor(dx, dz, 1, 1, () => {
            if (player.standY >= y - 0.3) return false
            hole = frameOf(sc, rig.position.x, rig.position.z, [0, 0, 0, 0])
            return true
          })
          posts++
          if (hole !== null && hole[2] >= 0 && sc.floor[l][hole[2] * N + hole[3]] && !inHatch(sc, l, hole[2], hole[3], hole[0], hole[1])) holed++
        }
        // Over a pit to the floored bay beyond it on the same level: a teleport would walk the floor under the pit, so it is refused.
        for (const [di, dj] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const pi = ci + di, pj = cj + dj, fi = ci + 2 * di, fj = cj + 2 * dj
          if (fi < 0 || fj < 0 || fi >= N || fj >= N || sc.floor[l][pi * N + pj] || !sc.floor[l][fi * N + fj]) continue
          const f = at(l, fi, fj)
          hops++
          if (player.pathFrom(m.x, m.z, f.x, f.z, y, y)) hopped++
        }
      }
    }
  }
  check(fit === spots, 'her capsule fits at the middle of every floored bay of every scaffold (but where a hatch covers it), under the plank and its altar too', `${fit}/${spots}`)
  check(posts > 1000 && holed === 0, 'walking into a corner post from a bay\'s middle never drops her through the floor beside it', `${holed}/${posts}`)
  check(hops > 50 && hopped === 0, 'no teleport hops a pit to the far bay of the same level', `${hopped}/${hops}`)
  for (const kind of ['walk', 'drop', 'up', 'down']) {
    check(failed[kind].length === 0, `every scaffold's ${kind} edge is done for real, ${kind === 'walk' ? 'walked bay to bay' : kind === 'drop' ? 'walked off into the pit onto the bay under it' : kind === 'up' ? 'climbed from its foot onto the floor above' : 'climbed from the floor above down to its foot'}`, `${failed[kind].length} failed of ${edges[kind]}${failed[kind].length ? `: ${failed[kind].slice(0, 4).join('; ')}` : ''}`)
  }
  check(failed.teleport.length === 0, 'and every walk edge is teleported too, hop by hop along such a route', `${failed.teleport.length} failed of ${edges.walk}${failed.teleport.length ? `: ${failed.teleport.slice(0, 4).join('; ')}` : ''}`)
  check(scaffoldsDone === scaffolds.length, 'every scaffold\'s plank is reached from the ground by those walks, drops and climbs', unreached.slice(0, 4).join('; ') || `${scaffoldsDone}/${scaffolds.length}`)
}

console.log(failures === 0 ? '\nall labyrinth checks passed' : `\n${failures} labyrinth check(s) FAILED`)
process.exit(failures === 0 ? 0 : 1)
