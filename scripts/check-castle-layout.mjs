// Node-side gates for the castle layout (src/v2/castles/layout.js) and its preview shells (shell.js).
//
//   node scripts/check-castle-layout.mjs
//
// Ways a layout goes wrong without throwing: a seed that differs between runs, too many seeds failing their layout, a passing
// layout with a stranded node, a route that does not run gate to summit along real edges, a summit that is not the castle's
// highest point, a route edge whose door sits on neither of its rooms, shells over their triangle budget, exterior faces that z-fight
// or crack open under the warp, door leaves hidden behind stone,
// collision that throws (over a wide seed sweep) or passes the walk's span cap, a castle without its doors, spirals and rope, or a
// dungeon whose chest she can reach without unlocking its door, or cannot reach with it, or that is over its triangle budget; wards
// outside 5-10, two on one way, fewer than 5 she must open to reach the summit, a ward order that leaves her facing a gem with no
// unspent code, or two runebooks sharing a code; a tower top short of its archery racks, too few runebooks up on tower tops, or one
// a prop or the way up keeps her from.
// What this can NOT check: whether the castle reads as a castle, or the maze is fun. That needs eyes, in gen-castle.html.

import { readdirSync, readFileSync } from 'node:fs'
import { castlePlan, openPlan } from '../src/v2/castles/plan.js'
import { castleSpot, ghostSpot } from '../src/v2/hideout-spot.js'
import { castleLayout, CASTLE, LADDER, packLayout } from '../src/v2/castles/layout.js'
import { WARDS, wardSearch } from '../src/v2/castles/wards.js'
import { DOOR_SLOT, exteriorGeometry, toGeometry, GATE_SLOT, interiorGeometries, interiorWarp, LEAD_SLOT, rayHit, STONE_SLOT, warpedProp, warpOf, WOOD_SLOT } from '../src/v2/castles/shell.js'
import { ropeArrays, ropeRange, ROPE_SLOT, withRope } from '../src/v2/castles/rope.js'
import { castleWindows, roomLights } from '../src/v2/castles/light.js'
import { SEG, SHAFT, SPIRAL, shaftsOf } from '../src/v2/castles/spiral.js'
import { rampAt, castleSolids, exteriorSpans, interiorSpans, spiralTreadAt, SPANS, SPAN_CAP } from '../src/v2/castles/solids.js'
import { dungeonPlan } from '../src/v2/castles/dungeon.js'
import { dungeonGeometry, dungeonLights } from '../src/v2/castles/dungeon-mesh.js'
import { courtProps, dungeonProps, roofFrame, roofProps, roomPlan, roomProps } from '../src/v2/castles/furnish.js'
import { courtGlow, GLOW } from '../src/v2/castles/glow.js'
import { CastleFolk, FOLK_SAYS, folkMoment, maidSays } from '../src/v2/render/castle-folk.js'
import { atRampFoot, insideCast, outsideCast } from '../src/v2/castles/cast.js'
import { fits } from '../src/v2/talk/caption.js'
import THREE from '../src/three-instance.js'

let failures = 0
function check(ok, label, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

const SEEDS = 200
const lays = []
for (let s = 1; s <= SEEDS; s++) lays.push(castleLayout(s))
const good = lays.filter((l) => l.stats.ok)

const sig = (l) => JSON.stringify([l.nodes.map((n) => [n.id, n.pos]), l.edges.map((e) => [e.a.id, e.b.id, e.kind])])
check([1, 7, 42].every((s) => sig(castleLayout(s)) === sig(lays[s - 1])), 'a seed lays out the same castle twice')
check(good.length >= SEEDS * 0.95, 'nineteen seeds in twenty lay out a castle that passes', `${good.length}/${SEEDS}`)
check(good.every((l) => l.stats.stranded === 0), 'a passing castle strands no node')

const routeOk = (l) => {
  const ns = l.route.nodes, es = l.route.edges
  if (ns[0].kind !== 'entry' || ns.at(-1).kind !== 'summit' || es.length !== ns.length - 1) return false
  return es.every((e, i) => l.edges.includes(e) && new Set([e.a, e.b]).has(ns[i]) && new Set([e.a, e.b]).has(ns[i + 1]))
}
check(good.every(routeOk), 'the route runs entry to summit along chosen edges')
check(good.every((l) => l.wards.length >= WARDS.min && l.wards.length <= WARDS.max && l.books.length > l.wards.length), 'a passing castle has 5-10 wards, a runebook for each and a spare', good.filter((l) => !(l.wards.length >= WARDS.min && l.wards.length <= WARDS.max)).map((l) => `${l.seed}:${l.wards.length}`).slice(0, 5).join(' '))
check(good.every((l) => new Set(l.wards.map((w) => w.edge)).size === l.wards.length), 'no two wards guard the same way')
const searched = good.map((l) => [l, wardSearch(l.nodes, l.edges, l.nodes.find((n) => n.kind === 'entry'), l.nodes.find((n) => n.kind === 'summit'), l.wards, l.books)])
const stuckWards = searched.filter(([, r]) => !r.ok).map(([l]) => l.seed)
check(stuckWards.length === 0, 'in every order she opens wards, she knows an unspent code for a gem she can reach, and ends with every room open', stuckWards.slice(0, 5).join(' '))
const tight = good.filter((l) => !wardSearch(l.nodes, l.edges, l.nodes.find((n) => n.kind === 'entry'), l.nodes.find((n) => n.kind === 'summit'), l.wards, l.books, 2).ok).map((l) => l.seed)
check(tight.length === 0, 'in every order she opens wards, wherever she has a choice of gems she has a code to spare', tight.slice(0, 5).join(' '))
const shortWards = searched.filter(([, r]) => r.toSummit < WARDS.min).map(([l, r]) => `${l.seed}:${r.toSummit}`)
check(shortWards.length === 0, 'every order she opens wards in opens at least 5 before the summit', shortWards.slice(0, 5).join(' '))
check(good.every((l) => new Set(l.books.map((b) => b.code.join())).size === l.books.length && l.books.every((b) => new Set(b.code).size === 3)), 'every runebook has its own code of three different runes')
check(good.every((l) => { const top = l.nodes.find((n) => n.kind === 'summit'); return l.nodes.every((n) => n === top || n.pos[1] < top.pos[1]) }), 'the summit is the highest node')

// Tower tops: she must be able to stand on `y` at (x, z), head clear, at her 0.3 m radius.
const standable = (ex, x, z, y) => [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3], [0.21, 0.21], [-0.21, 0.21], [0.21, -0.21], [-0.21, -0.21]].every(([u, v]) => {
  const n = exteriorSpans(ex, x + u, z + v)
  let floor = false
  for (let i = 0; i < n; i++) {
    if (Math.abs(SPANS.HI[i] - y) < 0.15) floor = true
    else if (SPANS.HI[i] > y + 0.25 && SPANS.LO[i] < y + 1.6) return false
  }
  return floor
})
const roofNodes = (l) => l.nodes.filter((n) => n.kind === 'roof' && !n.unused)
const unarmed = [], noSeat = [], unread = []
let tops = 0, seats = 0
for (const l of good) {
  const props = roofProps(l), sol = castleSolids(l)
  for (const n of roofNodes(l)) {
    tops++
    const f = roofFrame(l, n), here = props.filter((o) => o.y === f.y && o.x > f.rect[0] && o.x < f.rect[2] && o.z > f.rect[1] && o.z < f.rect[3])
    if (!['bowrack', 'arrows'].every((k) => here.some((o) => o.kind === k))) unarmed.push(`${l.seed}:${n.id}`)
    const seat = here.some((o) => o.kind === 'chair')
    if (seat) seats++
    if (!seat && !f.round) noSeat.push(`${l.seed}:${n.id}`)
  }
  sol.portals.books.forEach((b, j) => {
    if (!b.roof) return
    const n = l.books[j].node, f = roofFrame(l, n), ways = f.round || f.small ? f.portals : f.portals.slice(4), G = 0.15, y = f.y, seen = new Set(), todo = []
    const key = (i, k) => `${i},${k}`
    for (const [x, z] of ways) for (let a = -5; a <= 5; a++) for (let c = -5; c <= 5; c++) {
      const i = Math.round(x / G) + a, k = Math.round(z / G) + c
      if (!seen.has(key(i, k)) && Math.hypot(a, c) <= 5 && standable(sol.ex, i * G, k * G, y)) { seen.add(key(i, k)); todo.push([i, k]) }
    }
    if (!todo.length) unread.push(`${l.seed}:${n.id} no way onto it stands clear`)
    while (todo.length) {
      const [i, k] = todo.pop()
      for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const p = i + a, q = k + c
        if (seen.has(key(p, q)) || !standable(sol.ex, p * G, q * G, y)) continue
        seen.add(key(p, q)); todo.push([p, q])
      }
    }
    const reach = Math.min(...[...seen].map((s) => { const [i, k] = s.split(',').map(Number); return Math.hypot(i * G - b.at[0], k * G - b.at[2]) }))
    if (!(reach < 0.7) || Math.abs(b.at[1] - y - 1.3) > 0.2) unread.push(`${l.seed}:${n.id} ${reach.toFixed(2)} m off, ${(b.at[1] - y).toFixed(2)} m up`)
  })
}
const roofShare = good.filter((l) => l.books.some((b) => b.node.kind === 'roof')).length / good.length
check(!unarmed.length, `every used roof has two kinds of archery rack (${tops} roofs)`, unarmed.slice(0, 8).join(' '))
check(!noSeat.length, `every square roof has a chair (chairs on ${seats} of ${tops})`, noSeat.slice(0, 8).join(' '))
check(roofShare >= 0.85, 'most castles hide a runebook on a tower top', `${(roofShare * 100).toFixed(0)}% of castles`)
check(good.every((l) => l.books.every((b) => b.node.kind === 'room' || (b.node.kind === 'roof' && !b.node.unused))), 'a runebook lies only in a room or on a used roof')
check(!unread.length, 'she can walk from a way up to within reach of every tower-top runebook, at reading height', unread.slice(0, 8).join(' | '))

// A door belongs on the boundary of each room it joins.
const onRoom = (l, d, n) => n.kind !== 'room' || (d.axis === 'x'
  ? [n.x0, n.x0 + n.w].some((x) => Math.abs(d.x - l.X(x)) < 1e-6)
  : [n.z0, n.z0 + n.d].some((z) => Math.abs(d.z - l.Z(z)) < 1e-6))
const badDoor = good.flatMap((l) => l.edges.filter((e) => e.kind === 'door').filter((e) => !e.doors.every((d) => onRoom(l, d, e.a) && onRoom(l, d, e.b))).map((e) => `${l.seed}:${e.a.id}-${e.b.id}`))
check(badDoor.length === 0, 'every room door lies on both rooms\' walls', badDoor.slice(0, 3).join(' '))

const ms = good.map((l) => l.stats.ms).sort((a, b) => a - b)
console.log(`       layout ms: median ${ms[ms.length >> 1].toFixed(1)}, worst ${ms.at(-1).toFixed(1)}`)

const tri = (g) => g.position.length / 9
const ext = good.map((l) => tri(exteriorGeometry(l)))
const int = good.slice(0, 40).map((l) => interiorGeometries(l).reduce((a, s) => a + tri(s.geometry), 0))
check(Math.max(...ext) < 20000, 'an exterior shell stays under 20k triangles', `worst ${Math.max(...ext)}`)
check(Math.max(...int) < 110000, 'an interior shell stays under 110k triangles', `median ${[...int].sort((a, b) => a - b)[int.length >> 1]}, worst ${Math.max(...int)}`)

// Rays from 40 cm out in the room at each window pane and hanging: the pane (or cloth) must be hit first, with stone 1 cm or more
// behind it. A hanging's edge may run into a corner facet beside its wall.
const sunk = { window: [0, 0], hanging: [0, 0] }, sunkAt = []
for (const l of good.slice(0, 12)) {
  const warp = interiorWarp(l), tris = []
  for (const { geometry: g } of interiorGeometries(l)) for (const slot of [STONE_SLOT, WOOD_SLOT, LEAD_SLOT]) {
    const [start, count] = g.groups[slot], p = g.position
    for (let i = start; i < start + count; i += 3) tris.push({ slot, t: [0, 1, 2].map((k) => [p[(i + k) * 3], p[(i + k) * 3 + 1], p[(i + k) * 3 + 2]]) })
  }
  const items = castleWindows(l).map((w) => {
    const P = (u, y) => warp(w.x - w.nz * u - w.nx * 0.05, w.y + y, w.z + w.nx * u - w.nz * 0.05), hw = w.w / 2
    return { kind: 'window', n: [w.nx, 0, w.nz], C: [P(-hw, 0), P(hw, 0), P(hw, w.h), P(-hw, w.h)] }
  })
  for (const r of roomProps(l).filter((r) => r.kind === 'tapestry' || r.kind === 'banner')) {
    const o = warpedProp(warp, r), c = Math.cos(o.yaw), s = Math.sin(o.yaw), W = (u, y) => [o.x + u * c - o.d / 2 * s, o.y + y, o.z - u * s - o.d / 2 * c]
    const w = o.w / 2 - (r.kind === 'banner' ? 0.08 : 0), [y0, y1] = r.kind === 'banner' ? [1.4, 3.3] : [1.2, 3.4]
    items.push({ kind: 'hanging', n: [-s, 0, -c], C: [W(-w, y0), W(w, y0), W(w, y1), W(-w, y1)] })
  }
  for (const it of items) {
    const lo = [0, 1, 2].map((i) => Math.min(...it.C.map((p) => p[i])) - 1), hi = [0, 1, 2].map((i) => Math.max(...it.C.map((p) => p[i])) + 1)
    const near = tris.filter(({ t }) => [0, 1, 2].every((j) => Math.max(t[0][j], t[1][j], t[2][j]) >= lo[j] && Math.min(t[0][j], t[1][j], t[2][j]) <= hi[j]))
    const proud = [0.1, 0.37, 0.63, 0.9].every((a) => [0.1, 0.37, 0.63, 0.9].every((b) => {
      const q = [0, 1, 2].map((i) => (1 - b) * ((1 - a) * it.C[0][i] + a * it.C[1][i]) + b * ((1 - a) * it.C[3][i] + a * it.C[2][i])), from = q.map((v, i) => v - it.n[i] * 0.4)
      let first = null, stone = Infinity
      for (const tr of near) {
        const h = rayHit(from, it.n, ...tr.t)
        if (h === null || h < 0 || h > 1.2) continue
        if (first === null || h < first.h) first = { h, slot: tr.slot }
        if (tr.slot === STONE_SLOT) stone = Math.min(stone, h)
      }
      return first !== null && first.slot !== STONE_SLOT && stone - first.h >= 0.01
    }))
    sunk[it.kind][0]++
    if (!proud) { sunk[it.kind][1]++; sunkAt.push(`${l.seed}:${it.kind}@${it.C[0].map((v) => v.toFixed(1))}`) }
  }
}
// Looking up from anywhere on the floor through a doorway (on the room's side of an outer door's leaves), the first face overhead
// must face down: a box's missing bottom shows the sky through its culled top. Walls are left out, which a vertical ray grazes.
const leaky = [], openRoof = []
for (const l of good.slice(0, 12)) {
  const warp = interiorWarp(l), SH = CASTLE.storey * CASTLE.tall, byK = new Map()
  for (const { k, geometry: g } of interiorGeometries(l)) {
    const tris = [], p = g.position, nm = g.normal
    for (let i = 0; i < p.length / 3; i += 3) if (Math.abs(nm[i * 3 + 1]) > 0.5) tris.push({ ny: nm[i * 3 + 1], t: [0, 1, 2].map((j) => [p[(i + j) * 3], p[(i + j) * 3 + 1], p[(i + j) * 3 + 2]]) })
    byK.set(k, tris)
  }
  for (const e of l.edges) for (const d of e.doors) {
    const k = Math.round(d.y / CASTLE.storey), y = k * SH, hw = d.w / 2, tris = byK.get(k)
    const near = tris.filter(({ t }) => Math.abs(t[0][0] - d.x * CASTLE.scale) < 3 && Math.abs(t[0][2] - d.z * CASTLE.scale) < 3)
    const first = (o, n) => near.reduce((b, tr) => { const h = rayHit(o, n, ...tr.t); return h !== null && h > 0 && h < SH && (b === null || h < b.h) ? { h, ny: tr.ny } : b }, null)
    const inner = e.a.kind === 'room' && e.b.kind === 'room' && e.kind !== 'bridge', leafAt = 0.4 * CASTLE.scale - 0.05
    for (let r = -1; r <= 1; r += 0.1) for (const u of [-0.7, 0, 0.7]) {
      if (!inner && -d.side * r < leafAt + 0.02) continue
      const [a, b] = d.axis === 'x' ? [r, u * hw] : [u * hw, r], o = warp(d.x * CASTLE.scale + a, y + d.h - 0.15, d.z * CASTLE.scale + b)
      const floor = first(o, [0, -1, 0])
      if (floor === null || floor.h > d.h) continue
      const up = first(o, [0, 1, 0])
      if (up === null || up.ny > -0.5) leaky.push(`${l.seed}:k${k}@${o.map((v) => v.toFixed(1))}`)
    }
  }
  // Every square room's ceiling, off a 40 cm grid clear of its walls and spiral squares: where the storey above is split in two,
  // their inset slabs leave a strip between them that the room below must roof itself.
  const wells = shaftsOf(l).storeys.map((st) => [st.x, st.z]), S = CASTLE.scale
  for (const n of l.nodes) if (n.kind === 'room' && !n.sec.round) {
    const tris = [...byK.get(n.k), ...(byK.get(n.k + 1) || [])], y = n.k * SH + SH - 1
    for (let x = (l.X(n.x0) + 0.75) * S; x < (l.X(n.x0 + n.w) - 0.75) * S; x += 0.4) for (let z = (l.Z(n.z0) + 0.75) * S; z < (l.Z(n.z0 + n.d) - 0.75) * S; z += 0.4) {
      if (wells.some(([a, b]) => Math.abs(x - a) < SPIRAL.square + 0.3 && Math.abs(z - b) < SPIRAL.square + 0.3)) continue
      const o = warp(x, y, z)
      const roof = tris.some(({ ny, t }) => { if (ny > -0.5 || t.every((p) => p[0] < o[0]) || t.every((p) => p[0] > o[0]) || t.every((p) => p[2] < o[2]) || t.every((p) => p[2] > o[2])) return false; const h = rayHit(o, [0, 1, 0], ...t); return h !== null && h > 0 && h < 1.2 })
      if (!roof) openRoof.push(`${l.seed}:${n.id}@${o[0].toFixed(1)},${o[2].toFixed(1)}`)
    }
  }
}
check(leaky.length === 0, 'every doorway has stone facing down over it', `${leaky.length} leaks ${leaky.slice(0, 4).join(' ')}`)
check(openRoof.length === 0, "every square room's ceiling is stone overhead, where the storey above is split as well", `${openRoof.length} open ${openRoof.slice(0, 4).join(' ')}`)

// A rug or carpet reaching into a shaft's cell lies in its stone: no rug corner or edge midpoint within a shaft storey's box.
const airRugs = []
for (const l of good) {
  const { storeys } = shaftsOf(l)
  for (const r of roomProps(l).filter((r) => r.kind === 'rug' || r.kind === 'carpet')) {
    const c = Math.cos(r.yaw), s = Math.sin(r.yaw), pts = [-1, 0, 1].flatMap((u) => [-1, 0, 1].map((v) => [r.x + u * r.w / 2 * c + v * r.d / 2 * s, r.z - u * r.w / 2 * s + v * r.d / 2 * c]))
    for (const st of storeys) if (st.k === r.k && pts.some(([x, z]) => Math.max(Math.abs(x - st.x), Math.abs(z - st.z)) < SHAFT.box - 0.01)) airRugs.push(`${l.seed}:${r.kind}@${r.x.toFixed(1)},${r.z.toFixed(1)}`)
  }
}
check(airRugs.length === 0, "no rug or carpet reaches into a stair shaft's cell", airRugs.slice(0, 4).join(' '))

// The keep's ground storey holds the hall, kitchen and feast in one: its hearth, oven and cauldron, and benched long tables.
const noHall = [], hallSizes = []
for (const l of good) {
  const c = roomPlan(l).chambers.find((q) => q.role === 'hall'), props = roomProps(l)
  const mine = c && props.filter((o) => o.k === 0 && o.x > c.rect[0] && o.x < c.rect[2] && o.z > c.rect[1] && o.z < c.rect[3])
  const has = (kind) => mine.some((o) => o.kind === kind || kind === 'longtable' && o.kind === 'table')
  if (!c || c.k !== 0 || c.node.sec.kind !== 'keep' || !['hearth', 'oven', 'cauldron', 'longtable', 'bench'].every(has)) noHall.push(`${l.seed}${c ? ` ${['hearth', 'oven', 'cauldron', 'longtable', 'bench'].filter((k) => !has(k))}` : ''}`)
  else hallSizes.push((c.rect[2] - c.rect[0]) * (c.rect[3] - c.rect[1]))
}
hallSizes.sort((a, b) => a - b)
check(noHall.length === 0, "the keep's ground holds the hall: hearth, oven, cauldron and benched long tables", `${noHall.slice(0, 6).join(' | ')}  smallest ${hallSizes[0]?.toFixed(0)} m2, median ${hallSizes[hallSizes.length >> 1]?.toFixed(0)} m2`)

// A spiral stands outside every room: no chamber's air overlaps a shaft storey's cell.
const drumRooms = []
for (const l of good) for (const st of shaftsOf(l).storeys) for (const c of roomPlan(l).chambers) {
  const r = c.rect, h = SHAFT.box - 0.01
  if (c.k === st.k && r[0] < st.x + h && r[2] > st.x - h && r[1] < st.z + h && r[3] > st.z - h) drumRooms.push(`${l.seed}:${c.node.id}@${st.gx},${st.gz}`)
}
check(drumRooms.length === 0, 'no spiral drum stands inside a room', drumRooms.slice(0, 4).join(' '))

// A spiral's top or bottom storey with no doorway is a dead end, unless a ladder climbs on from its drum to the roof; a link's
// tunnel meets one back from the drum beside it.
const deadDrums = []
for (const l of good) {
  const { storeys } = shaftsOf(l)
  for (const st of storeys) {
    const ladder = l.edges.some((e) => e.ladder && e.ladder.k === st.k && Math.hypot(e.ladder.x * CASTLE.scale - st.x, e.ladder.z * CASTLE.scale - st.z) < SPIRAL.well)
    if (st.role !== 'pass' && !st.exits.length && !ladder) deadDrums.push(`${l.seed}:${st.gx},${st.gz}@${st.k}`)
    for (const e of st.exits) if (e.kind === 'link') {
      const [sx, sz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][e.c], back = storeys.find((q) => q.k === st.k && q.gx === st.gx + sx && q.gz === st.gz + sz)
      if (!back || !back.exits.some((f) => f.kind === 'link' && f.c === (e.c + 2) % 4)) deadDrums.push(`${l.seed}:${st.gx},${st.gz}@${st.k} link ${e.c}`)
    }
  }
}
check(deadDrums.length === 0, "every spiral's top and bottom storey opens onto a door, a room, the drum beside it or a roof ladder", deadDrums.slice(0, 4).join(' '))

// Every doorway opens off a flat landing or floor with head room over it, from the post to the drum: no tread rises or falls across
// its mouth, so she walks straight in and out. 258641 is a castle whose dungeon stair rose across a door's mouth.
const steppy = []
for (const l of [...good.slice(0, 40), castleLayout(258641)]) {
  const it = castleSolids(l).it
  for (const st of shaftsOf(l).storeys) for (const e of st.exits) {
    let wrong = null
    for (let i = 1; i < 8 && !wrong; i++) for (let r = SPIRAL.post + 0.3; r < SPIRAL.well - 0.05 && !wrong; r += 0.15) {
      const a = (e.o - 1 + i / 4) * SEG, n = interiorSpans(it, st.x + Math.cos(a) * r, st.z + Math.sin(a) * r, st.y + 0.5)
      let floor = -Infinity, ceil = Infinity
      for (let j = 0; j < n; j++) if (SPANS.HI[j] <= st.y + 0.5) floor = Math.max(floor, SPANS.HI[j]); else if (SPANS.LO[j] > st.y + 0.5) ceil = Math.min(ceil, SPANS.LO[j]); else floor = Infinity
      if (Math.abs(floor - st.y) > 0.05 || ceil - st.y < 2.4) wrong = `${l.seed}:${st.gx},${st.gz}@${st.k} ${e.kind}${e.c} floor ${(floor - st.y).toFixed(1)} head ${(ceil - st.y).toFixed(1)}`
    }
    if (wrong) steppy.push(wrong)
  }
}
check(steppy.length === 0, "every spiral doorway opens off a flat landing with head room, no tread across its mouth", steppy.slice(0, 4).join(' | '))

// A tunnel slanting to a door off its face's middle narrows: one aimed at the face line pinched to 0.47 m, leaving no spot to stand.
const segGap = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz) }
const pinched = []
for (const l of good) for (const st of shaftsOf(l).storeys) for (const e of st.exits) {
  const [a, b, c, d] = e.quads[0], w = Math.min(segGap(a, c, d), segGap(b, c, d), segGap(c, a, b), segGap(d, a, b))
  if (w < 0.8) pinched.push(`${l.seed}:${st.gx},${st.gz}@${st.k} ${e.kind}${e.c} ${w.toFixed(2)} m`)
}
check(pinched.length === 0, 'every spiral doorway tunnel is at least 0.8 m wide', pinched.slice(0, 4).join(' '))

// No ladder stands in front of a door: 3 m clear of the nearest point of every doorway of its room on its storey, drums included.
const ladderNear = []
for (const l of good) for (const e of l.edges) if (e.ladder) {
  const { x, z, k } = e.ladder
  for (const d of l.edges.filter((f) => f.a === e.a || f.b === e.a).flatMap((f) => f.doors)) {
    if (Math.abs(d.y - k * CASTLE.storey) > 0.1) continue
    const [n, t] = d.axis === 'x' ? [x - d.x, z - d.z] : [z - d.z, x - d.x], m = Math.hypot(n * CASTLE.scale, Math.max(0, Math.abs(t) * CASTLE.scale - d.w / 2))
    if (m < 3) ladderNear.push(`${l.seed}:${e.a.id}@k${k} ${m.toFixed(1)} m`)
  }
}
check(ladderNear.length === 0, 'every ladder stands 3 m clear of its room\'s doors', ladderNear.slice(0, 4).join(' '))

check(sunk.window[1] === 0 && sunk.hanging[1] <= sunk.hanging[0] * 0.03, 'every window pane, and nearly every tapestry and banner, stands 1 cm proud of its wall', `${sunk.window[1]}/${sunk.window[0]} panes, ${sunk.hanging[1]}/${sunk.hanging[0]} hangings sunk ${sunkAt.slice(0, 4).join(' ')}`)

// Two same-facing triangles sharing a plane z-fight; only a colour difference makes it visible. The straight (unwarped) shell is
// scanned, since the warp moves coincident faces together.
function zFights(g) {
  const p = g.position, c = g.color, buckets = new Map()
  for (let t = 0; t < p.length / 9; t++) {
    const v = [0, 1, 2].map((i) => [p[t * 9 + i * 3], p[t * 9 + i * 3 + 1], p[t * 9 + i * 3 + 2]])
    const e1 = v[1].map((x, i) => x - v[0][i]), e2 = v[2].map((x, i) => x - v[0][i])
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n)
    const u = n.map((x) => x / l), d = u[0] * v[0][0] + u[1] * v[0][1] + u[2] * v[0][2]
    const ax = [0, 1, 2].reduce((a, i) => (Math.abs(u[i]) > Math.abs(u[a]) ? i : a), 0)
    const key = [...u, d].map((x) => Math.round(x * 200)).join()
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push({ q: v.map((w) => w.filter((_, i) => i !== ax)), col: [c[t * 9], c[t * 9 + 1], c[t * 9 + 2]].map((x) => x.toFixed(3)).join() })
  }
  const sep = (A, B) => [A, B].some((T) => T.some((a, i) => {
    const b = T[(i + 1) % 3], n = [b[1] - a[1], a[0] - b[0]], pr = (P) => P.map((w) => w[0] * n[0] + w[1] * n[1])
    const l = Math.hypot(...n), [pa, pb] = [pr(A), pr(B)]
    return Math.min(...pa) >= Math.max(...pb) - 1e-3 * l || Math.min(...pb) >= Math.max(...pa) - 1e-3 * l
  }))
  let hits = 0
  for (const b of buckets.values()) for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (b[i].col !== b[j].col && !sep(b[i].q, b[j].q)) hits++
  return hits
}
const fights = good.slice(0, 30).map((l) => [l.seed, zFights(exteriorGeometry(l, { warp: false }))]).filter(([, h]) => h)
check(fights.length === 0, 'no two differently coloured exterior faces share a plane', fights.slice(0, 4).map(([s, h]) => `seed ${s}: ${h}`).join(', '))

// The warp moves each vertex on its own, so a vertex partway along another face's edge (a T-junction) opens a crack the sky shows
// through. Returns the widest such crack between faces turned alike (back-to-back faces of abutting bodies hide theirs).
function widestCrack(l) {
  const P = exteriorGeometry(l, { warp: false }).position, W = warpOf(l.seed, 1), ids = new Map(), V = [], adj = [], faces = new Map()
  const vid = (i) => { const k = [0, 1, 2].map((a) => Math.round(P[i * 3 + a] * 1e4)).join(); if (!ids.has(k)) { ids.set(k, V.length); V.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]) } return ids.get(k) }
  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], ek = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`)
  for (let t = 0; t < P.length / 9; t++) {
    const v = [0, 1, 2].map((k) => vid(t * 3 + k)), e1 = sub(V[v[1]], V[v[0]]), e2 = sub(V[v[2]], V[v[0]])
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3]
      if (!faces.has(ek(a, b))) faces.set(ek(a, b), []); faces.get(ek(a, b)).push(n); (adj[a] ??= new Set()).add(b); (adj[b] ??= new Set()).add(a)
    }
  }
  const grid = new Map(), cell = (p) => p.map((x) => Math.floor(x / 0.5)).join()
  V.forEach((p, i) => { if (!grid.has(cell(p))) grid.set(cell(p), []); grid.get(cell(p)).push(i) })
  const off = (A, d, p) => { const w = sub(p, A), t = dot(w, d) / dot(d, d); return [t, Math.hypot(...sub(w, d.map((x) => x * t)))] }
  let worst = { gap: 0 }
  for (const [key, ns] of faces) {
    const [a, b] = key.split(',').map(Number), A = V[a], d = sub(V[b], A), lo = A.map((x, i) => Math.floor(Math.min(x, V[b][i]) / 0.5)), hi = A.map((x, i) => Math.floor(Math.max(x, V[b][i]) / 0.5))
    if (Math.hypot(...d) < 0.05) continue
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const v of grid.get(`${x},${y},${z}`) || []) {
      const [t, o] = off(A, d, V[v])
      if (v === a || v === b || t <= 1e-3 || t >= 1 - 1e-3 || o > 2e-4) continue
      const mine = [...adj[v]].filter((w) => off(A, d, V[w])[1] < 2e-4).flatMap((w) => faces.get(ek(v, w)))
      if (!mine.some((m) => ns.some((n) => dot(m, n) > -0.5 * Math.hypot(...m) * Math.hypot(...n)))) continue
      const wa = W(...A), wb = W(...V[b]), gap = Math.hypot(...sub(W(...V[v]), wa.map((q, i) => q + (wb[i] - q) * t)))
      if (gap > worst.gap) worst = { gap, seed: l.seed, at: V[v].map((q) => q.toFixed(1)).join(' ') }
    }
  }
  return worst
}
const crack = good.slice(0, 30).map(widestCrack).reduce((a, b) => (b.gap > a.gap ? b : a))
check(crack.gap < 0.06, 'no exterior seam opens 6 cm under the warp', `widest ${(crack.gap * 100).toFixed(1)} cm, seed ${crack.seed} at ${crack.at}`)

// A leaf vanishes behind stone that stands across it: the warped wall sagging between its far-apart vertices, or a parapet running
// past a door onto its roof. Rays from 1.5 m out up each unbarred door's centreline must meet its leaf first for 4/5 of its height.
function leafSeen(l) {
  const g = exteriorGeometry(l), P = g.position, tris = [], leaf = []
  for (const [start, count, slot] of g.groups) for (let v = start; v < start + count; v += 3) {
    tris.push([0, 1, 2].map((j) => [P[(v + j) * 3], P[(v + j) * 3 + 1], P[(v + j) * 3 + 2]])); leaf.push(slot === DOOR_SLOT || slot === GATE_SLOT)
  }
  const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const box = tris.map((t) => [0, 1, 2].flatMap((k) => [Math.min(t[0][k], t[1][k], t[2][k]) - 0.01, Math.max(t[0][k], t[1][k], t[2][k]) + 0.01]))
  const first = (o, p) => {
    let best = Infinity, hit = -1
    const d = sub(p, o)
    tris.forEach(([A, B, C], i) => {
      if ([0, 1, 2].some((k) => Math.max(o[k], p[k]) < box[i][k * 2] || Math.min(o[k], p[k]) > box[i][k * 2 + 1])) return
      const f1 = sub(B, A), f2 = sub(C, A), h = cross(d, f2), det = dot(f1, h)
      if (Math.abs(det) < 1e-12) return
      const s = sub(o, A), u = dot(s, h) / det, q = cross(s, f1), w = dot(d, q) / det, t = dot(f2, q) / det
      if (u >= 0 && u <= 1 && w >= 0 && u + w <= 1 && t > 0 && t < best) { best = t; hit = i }
    })
    return hit >= 0 && leaf[hit]
  }
  let worst = Infinity
  for (const e of l.edges) if (e.a.out || e.b.out || e.kind === 'bridge') for (const d of e.doors) {
    if (d.look === 'barred') continue
    const n = d.axis === 'x' ? [d.side, 0, 0] : [0, 0, d.side], at = (y, r) => [d.x + n[0] * r, d.y + y, d.z + n[2] * r]
    let seen = 0
    for (let y = 0.1; y < d.h; y += 0.2) if (first(at(y, 1.5), at(y, -0.5))) seen += 0.2
    worst = Math.min(worst, seen / d.h)
  }
  return worst
}
const seen = good.slice(0, 60).map((l) => [l.seed, leafSeen(l)]), shortSeen = seen.filter(([, m]) => m < 0.8)
check(shortSeen.length === 0, "every door's leaves show 4/5 of their height past the stone in front of them", shortSeen.length ? shortSeen.slice(0, 4).map(([s, m]) => `seed ${s}: ${(m * 100).toFixed(0)}%`).join(', ') : `worst ${(Math.min(...seen.map(([, m]) => m)) * 100).toFixed(0)}%`)

const lowTri = good.slice(0, 40).map((l, i) => tri(exteriorGeometry(l, { full: false })) / ext[i])
check(Math.max(...lowTri) < 0.9, 'the mid-distance exterior is lighter than the full one', `worst ${(Math.max(...lowTri) * 100).toFixed(0)}% of full`)

// Collision: castleSolids throws where a portal has nowhere to set her down. Columns are sampled on a 0.5 m grid over each footprint,
// the interior at every storey.
let solidFail = null, worstEx = 0, worstIn = 0, portalsShort = [], ladderLoose = [], ladderPenned = []
for (const l of good.slice(0, 60)) {
  let sol
  try { sol = castleSolids(l) } catch (e) { solidFail ??= `seed ${l.seed}: ${e.message}`; continue }
  const x0 = l.X(0) - 8, x1 = l.X(l.cw) + 8, z0 = l.Z(0) - 8, z1 = l.Z(l.cd) + 16, top = Math.max(...l.sections.map((s) => s.floors ?? 1))
  for (let x = x0; x <= x1; x += 0.5) for (let z = z0; z <= z1; z += 0.5) {
    worstEx = Math.max(worstEx, exteriorSpans(sol.ex, x, z))
    for (let k = -1; k <= top; k++) worstIn = Math.max(worstIn, interiorSpans(sol.it, x * CASTLE.scale, z * CASTLE.scale, k * CASTLE.storey * CASTLE.tall + 0.5))
  }
  const P = sol.portals, want = l.edges.filter((e) => e.stair).length + 1
  if (P.doors.length === 0 || sol.it.spirals.length !== want || !P.rope || !P.chest) portalsShort.push(l.seed)
  // A ladder's back is to a wall or its drum's, and ahead of its foot she has floor and head room to walk past it; in a drum, whose
  // middle is its helix and hole, to stand before it (its doorways keep two segments off it).
  for (const d of P.ladders) {
    const drum = sol.it.spirals.some((q) => Math.hypot(q.x - d.x, q.z - d.z) < SPIRAL.well)
    const spans = (x, z) => { const n = interiorSpans(sol.it, x, z, d.bottom + 0.5); return Array.from({ length: n }, (_, i) => [SPANS.LO[i], SPANS.HI[i]]) }
    const at = (out, across) => [d.foot[0] + d.ux * out - d.uz * across, d.foot[1] + d.uz * out + d.ux * across]
    const walled = spans(d.x - d.ux * (LADDER.hatch + 0.25), d.z - d.uz * (LADDER.hatch + 0.25)).some(([lo, hi]) => lo <= d.bottom + 1.5 && hi >= d.bottom + 1.5)
    const open = (drum ? [0.6] : [0.6, 1, 1.4]).every((o) => (drum ? [0] : [-0.6, 0, 0.6]).every((a) => {
      const q = spans(...at(o, a))
      return q.some(([, hi]) => Math.abs(hi - d.bottom) < 0.3) && !q.some(([lo, hi]) => lo < d.bottom + 1.9 && hi > d.bottom + 0.35)
    }))
    if (!walled) ladderLoose.push(`${l.seed}:k${d.k} ${d.x.toFixed(1)},${d.z.toFixed(1)}`)
    if (!open) ladderPenned.push(`${l.seed}:k${d.k} ${d.x.toFixed(1)},${d.z.toFixed(1)}`)
  }
}
// A castle whose collision throws never loads in, so far more seeds are swept here than the grid above can afford.
for (let seed = 100000; seed < 103000 && solidFail === null; seed++) {
  const l = castleLayout(seed)
  if (l.stats.ok) try { castleSolids(l) } catch (e) { solidFail = `seed ${seed}: ${e.message}` }
}
for (const seed of [661222, 111589]) if (solidFail === null) try { const l = castleLayout(seed); if (l.stats.ok) castleSolids(l) } catch (e) { solidFail = `seed ${seed}: ${e.message}` }
check(solidFail === null, 'every castle\'s collision and portals build', solidFail ?? '')
check(worstEx < SPAN_CAP && worstIn < SPAN_CAP, 'no castle column passes the walk\'s span cap', `worst exterior ${worstEx}, interior ${worstIn} of ${SPAN_CAP}`)
check(portalsShort.length === 0, 'every castle has doors, its spirals, a rope and a chest', portalsShort.slice(0, 5).join(' '))
check(ladderLoose.length === 0, "every ladder stands with its back to a wall or its drum's", ladderLoose.slice(0, 5).join(' '))
check(ladderPenned.length === 0, 'ahead of every ladder there is room to walk past it', ladderPenned.slice(0, 5).join(' '))

// Court torches: 2-3 posts, apart, clear of the well and the gate guards' stands; their light baked, capped, and gone 10 m off.
const torchBad = [], glowBad = []
for (const l of good) {
  const props = courtProps(l), posts = props.filter((o) => o.kind === 'torch'), well = props.find((o) => o.kind === 'well')
  const gate = outsideCast(l).filter((o) => o.who === 'gate')
  if (posts.length < 2 || posts.length > 3 || posts.some((t, i) => posts.some((u, j) => j > i && Math.hypot(t.x - u.x, t.z - u.z) < 3)
    || (well !== undefined && Math.hypot(t.x - well.x, t.z - well.z) < 2.6) || gate.some((g) => Math.hypot(t.x - g.x, t.z - g.z) < 1))) torchBad.push(`${l.seed}:${posts.length}`)
}
for (const l of good.slice(0, 8)) {
  const glow = courtGlow(l, castleSolids(l)), posts = courtProps(l).filter((o) => o.kind === 'torch')
  const g = exteriorGeometry(l, { glow }), lit = g.light.filter((_, i) => i % 3 === 0)
  const best = posts.map((t) => Math.max(...Array.from({ length: 8 }, (_, k) => glow.at([t.x + 1.5 * Math.cos(k * Math.PI / 4), 0, t.z + 1.5 * Math.sin(k * Math.PI / 4)], [0, 1, 0])[0])))
  const far = posts.map((t) => glow.at([t.x + 30, 0, t.z], [0, 1, 0])[0])
  if (g.light.length !== g.position.length || Math.max(...lit) > GLOW.cap || best.some((b) => b < 0.3) || far.some((f) => f > 0)) glowBad.push(`${l.seed}: near ${best.map((b) => b.toFixed(2)).join(',')} max ${Math.max(...lit).toFixed(2)}`)
}
check(torchBad.length === 0, 'every court has 2-3 torch posts 3 m apart, clear of the well and the gate guards', torchBad.slice(0, 5).join(' '))
check(glowBad.length === 0, "a court torch lights the ground round it, every exterior vertex carries the bake under its cap, and none lights 30 m off", glowBad.slice(0, 3).join(' | '))
const glowFights = good.slice(0, 6).map((l) => [l.seed, zFights(exteriorGeometry(l, { warp: false, glow: courtGlow(l, castleSolids(l)) }))]).filter(([, h]) => h)
check(glowFights.length === 0, 'cutting the exterior for its bake makes no two coloured faces share a plane', glowFights.slice(0, 4).map(([s, h]) => `seed ${s}: ${h}`).join(', '))

// A teleport lob falls 0.26 m a sample at most: on every tread, at any phase, the first sample that meets a spiral is on that tread.
const lobThrough = []
for (const l of good.slice(0, 20)) {
  const it = castleSolids(l).it, SH = CASTLE.storey * CASTLE.tall, rise = SH / SPIRAL.steps / SPIRAL.treads
  for (const sp of it.spirals) for (let j = 0; j < SPIRAL.steps * SPIRAL.treads; j++) for (const r of [0.5, 1.2, SPIRAL.well - 0.05]) for (const phase of [0, 0.09, 0.18]) {
    const a = sp.a0 + sp.hand * (j + 0.5) * Math.PI / 8 / SPIRAL.treads, x = sp.x + Math.cos(a) * r, z = sp.z + Math.sin(a) * r, top = sp.k * SH + (j + 1) * rise
    let hit = null
    for (let y = top + 0.9 - phase; y > top - 1 && hit === null; y -= 0.26) hit = spiralTreadAt(it, x, y, z)
    if (hit === null || Math.abs(hit - top) > 1e-6) lobThrough.push(`${l.seed}:${sp.k}:${j}`)
  }
}
// Just inside a spiral's drum, under its hole, she stands on the tread under her, never falling past it.
const sliver = []
for (const l of good.slice(0, 20)) {
  const it = castleSolids(l).it, SH = CASTLE.storey * CASTLE.tall, rise = SH / SPIRAL.steps / SPIRAL.treads
  const { storeys } = shaftsOf(l)
  for (const sp of it.spirals) {
    const { lo } = storeys.find((st) => st.k === sp.k + 1 && st.x === sp.x && st.z === sp.z).hole
    for (let t = lo * SPIRAL.treads; t < SPIRAL.steps * SPIRAL.treads; t += 0.25) for (const r of [SPIRAL.well - 0.05, SPIRAL.well - 0.01]) {
    const a = sp.a0 + sp.hand * (t + 0.125) * Math.PI / 8 / SPIRAL.treads, j = Math.floor(t + 0.125), n = interiorSpans(it, sp.x + Math.cos(a) * r, sp.z + Math.sin(a) * r, (sp.k + 1) * SH)
    let floor = -Infinity
    for (let i = 0; i < n; i++) if (SPANS.HI[i] <= (sp.k + 1) * SH + 0.05) floor = Math.max(floor, SPANS.HI[i])
    if (floor < sp.k * SH + (j + 1) * rise - 0.01) sliver.push(`${l.seed}:${sp.k}:${j}@${r}`)
    }
  }
}
check(sliver.length === 0, "no sliver round a spiral's hole drops past its treads", `${sliver.length}: ${sliver.slice(0, 6).join(' ')}`)

check(lobThrough.length === 0, 'a teleport lob falling onto a spiral tread meets that tread', `${lobThrough.length}: ${lobThrough.slice(0, 6).join(' ')}`)

// The dungeon, walked on a 0.5 m grid from its foot chamber: a step is a floor within 0.45 m of the last with 1.7 m over it.
function walkDungeon(l, it) {
  const g = dungeonPlan(l), seen = new Set(), key = (i, j) => i + ',' + j
  const floorAt = (x, z, y) => {
    const n = interiorSpans(it, x, z, -5.5)
    for (let i = 0; i < n; i++) if (Math.abs(SPANS.HI[i] - y) <= 0.45 && (i + 1 === n || SPANS.LO[i + 1] - SPANS.HI[i] >= 1.7)) return SPANS.HI[i]
    return null
  }
  const { door } = g, start = [door.x - door.side * (door.axis === 'x' ? 1.5 : 0), door.z - door.side * (door.axis === 'z' ? 1.5 : 0)]
  const queue = [[Math.round(start[0] * 2), Math.round(start[1] * 2), -6]]
  seen.add(key(queue[0][0], queue[0][1]))
  while (queue.length) {
    const [i, j, y] = queue.pop()
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(i + a, j + b)
      if (seen.has(k)) continue
      const f = floorAt((i + a) / 2, (j + b) / 2, y)
      if (f === null || f > -5) continue
      seen.add(k)
      queue.push([i + a, j + b, f])
    }
  }
  const chest = dungeonProps(l).find((o) => o.kind === 'chest'), front = [chest.x + Math.sin(chest.yaw) * 0.8, chest.z + Math.cos(chest.yaw) * 0.8]
  const reached = [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => seen.has(key(Math.round(front[0] * 2) + a, Math.round(front[1] * 2) + b))))
  let air = 0
  for (let c = 0; c < g.W * g.D; c++) if (!Number.isNaN(g.lo[c])) air++
  return { reached, share: seen.size / 4 / air }
}
let dungeonOpen = [], dungeonShut = [], dungeonShare = 1, dungeonTri = 0, footOpen = []
for (const l of good.slice(0, 20)) {
  const sol = castleSolids(l)
  sol.it.unlocked = false
  if (walkDungeon(l, sol.it).reached) dungeonOpen.push(l.seed)
  sol.it.unlocked = true
  const w = walkDungeon(l, sol.it)
  if (!w.reached) dungeonShut.push(l.seed)
  dungeonShare = Math.min(dungeonShare, w.share)
  const dg = dungeonGeometry(l).geometry
  dungeonTri = Math.max(dungeonTri, tri(dg))
  // The stair foot runs out under the ground room's walls, past its slab: off the well's square, stone is overhead at the slab.
  const g = dungeonPlan(l), [fi0, fj0, fi1, fj1] = g.foot.cells, warp = interiorWarp(l)
  const lid = [dg, interiorGeometries(l).find((s) => s.k === 0).geometry].flatMap(({ position: p }) => Array.from({ length: p.length / 9 }, (_, i) => [0, 1, 2].map((j) => [p[i * 9 + j * 3], p[i * 9 + j * 3 + 1], p[i * 9 + j * 3 + 2]])))
    .filter((t) => Math.abs(t[0][0] - g.foot.x) < 7 && Math.abs(t[0][2] - g.foot.z) < 7)
  for (let i = fi0; i < fi1; i++) for (let j = fj0; j < fj1; j++) {
    const x = g.x0 + i + 0.5, z = g.z0 + j + 0.5
    if (Math.max(Math.abs(x - g.foot.x), Math.abs(z - g.foot.z)) < SPIRAL.square + 0.5) continue
    const o = warp(x, -1, z)
    if (!lid.some((t) => { const h = rayHit(o, [0, 1, 0], ...t); return h !== null && h > 0 && h < 1.2 })) footOpen.push(`${l.seed}@${x},${z}`)
  }
}
check(footOpen.length === 0, "a dungeon's stair foot is roofed out to its walls", footOpen.slice(0, 5).join(' '))
check(dungeonOpen.length === 0, 'a dungeon\'s chest is out of reach while its door is locked', dungeonOpen.slice(0, 5).join(' '))
check(dungeonShut.length === 0 && dungeonShare > 0.85, 'unlocked, she walks from the stair foot to its chest and most of the maze', `worst ${(dungeonShare * 100).toFixed(0)}% walked ${dungeonShut.slice(0, 5).join(' ')}`)
check(dungeonTri < 25000, 'a dungeon stays under 25k triangles', `worst ${dungeonTri}`)

// The gate guards on level ground and on a hill falling away from the gate: beside the ramp, clear of it and of the masonry, at its foot.
const gateBad = []
for (const l of good) for (const [name, fall] of [['level', 0], ['hill', 0.3]]) {
  const ex = castleSolids(l).ex, r = ex.ramps[0], ground = (x, z) => -CASTLE.raise - fall * Math.max(0, (r.axis === 'x' ? x - r.x : z - r.z) * r.side - 2)
  const pair = outsideCast(l).filter((o) => o.who === 'gate').map((q) => atRampFoot(q, ground)), t = (q) => (r.axis === 'x' ? q.x - r.x : q.z - r.z) * r.side
  const across = pair.map((q) => (r.axis === 'x' ? q.z - r.z : q.x - r.x)), over = rampAt(r, t(pair[0])).top - ground(pair[0].x, pair[0].z)
  if (pair.length !== 2 || across[0] * across[1] >= 0 || over > 0.05 || over < -0.3 || pair.some((q) => q.y !== ground(q.x, q.z) || exteriorSpans(ex, q.x, q.z) !== 0)) gateBad.push(`${l.seed} ${name}: ${over.toFixed(2)} m, ${pair.map((q) => exteriorSpans(ex, q.x, q.z))}`)
}
check(gateBad.length === 0, "two guards flank the ramp's foot on the open ground, on the level or a hillside", `${gateBad.length}: ${gateBad.slice(0, 4).join(' | ')}`)

// The household and garrison (render/castle-folk.js), less the two travellers a castle without a trail lacks.
const fewFolk = [], offFloor = [], noMaid = [], unvoiced = new Set(), noLore = []
const voiced = JSON.parse(readFileSync(new URL('../public/sounds/voice/moments.json', import.meta.url), 'utf8')).human
for (const l of good) {
  const sol = castleSolids(l), it = sol.it, inside = insideCast(l), outside = outsideCast(l)
  const lore = outside.filter((p) => p.who === 'lore'), { rope, ladders, chest } = sol.portals
  if (lore.length !== 1) noLore.push(`${l.seed}: ${lore.length} summit guards`)
  else {
    const g = lore[0], n = exteriorSpans(sol.ex, g.x, g.z), clear = Math.min(...[[rope.x, rope.z], [chest[0], chest[2]], ...ladders.flatMap((d) => [[d.hatch[0], d.hatch[2]], [d.roof[0], d.roof[2]]])].map(([x, z]) => Math.hypot(g.x - x, g.z - z)))
    if (n === 0 || Math.abs(SPANS.HI[n - 1] - g.y) > 0.1 || clear < 0.9) noLore.push(`${l.seed}: top ${n ? SPANS.HI[n - 1].toFixed(2) : '-'} at ${g.y.toFixed(2)}, ${clear.toFixed(2)} m clear`)
  }
  if (inside.length + outside.length < 10 || outside.filter((p) => p.who === 'watch').length < 3) fewFolk.push(l.seed)
  if (!inside.some((p) => p.who === 'maid') || ![true, false].every((h) => [true, false].every((u) => [null, 'shut', 'some', 'most', 'all'].every((t) => [true, false].every((k) => fits(maidSays(l, h, u, t, k).text) && maidSays(l, h, u, t, k).text.length > 0 && voiced[maidSays(l, h, u, t, k).moment]?.length > 0))))) noMaid.push(l.seed)
  for (const p of [...inside, ...outside]) {
    if (p.who !== 'maid') if (FOLK_SAYS[p.who] === undefined || FOLK_SAYS[p.who].flat().some((m) => !(m in voiced) || voiced[m].length === 0)) unvoiced.add(p.who)
  }
  for (const p of inside) {
    const n = interiorSpans(it, p.x, p.z, p.y + 0.5)
    let ok = false
    for (let i = 0; i < n; i++) if (Math.abs(SPANS.HI[i] - p.y) < 0.1 && (i + 1 === n || SPANS.LO[i + 1] - SPANS.HI[i] >= 1.7)) ok = true
    if (!ok) offFloor.push(`${l.seed}:${p.who}`)
  }
}
check(fewFolk.length === 0, 'every castle has 10+ folk besides its travellers, 3 of them on the walls', fewFolk.slice(0, 5).join(' '))
check(noLore.length === 0, 'every castle keeps a guard on its summit floor, 0.9 m clear of the chest, the rope and the way up', noLore.slice(0, 5).join(' | '))
check(noMaid.length === 0, 'every castle has its kitchen maid, her line within the caption and voiced at every ward tier', noMaid.slice(0, 5).join(' '))
let roll = 12345
const rand = () => ((roll = (roll * 16807) % 2147483647) / 2147483647)
const rolls = Array.from({ length: 400 }, () => folkMoment('gate', false, rand))
const spoken = rolls.filter((m) => m !== null && m !== 'pass.nod')
check(unvoiced.size === 0, 'every castle folk speaks, and talks among themselves, in recorded words', [...unvoiced].slice(0, 6).join(', '))
check(folkMoment('gate', true, rand) === 'castle.halt' && !rolls.includes('castle.halt') && spoken.some((m) => m.startsWith('castle.')) && spoken.some((m) => !m.startsWith('castle.')), 'a gate guard halts her first, then speaks castle and everyday lines', spoken.slice(0, 4).join(' '))
{
  // A gate guard, by the layer itself: asks a stranger who she is, never someone she has talked with.
  const at = new THREE.Vector3(), firstWords = (met) => {
    const person = { out: 1, puppet: {}, obj: { visible: true, getWorldPosition: () => at }, held: false, peer: null, greet: null, near: false, spoke: 0, leg: null, spec: { who: 'gate' }, mind: { id: 'castle.1.gate' } }
    const F = Object.assign(Object.create(CastleFolk.prototype), { inner: { visible: false }, outer: { visible: true }, cast: { site: 1, people: [person] }, hailAt: -Infinity, night: 0, tier: () => 0, household: () => ({ parts: {}, apart: {}, joined: {} }) })
    return F.barks({ x: 1, y: 0, z: 0 }, 5, 100, (id) => { if (id !== person.mind.id) throw new Error(`asked about ${id}`); return met }).map((b) => b.moment)
  }
  const known = Array.from({ length: 60 }, () => firstWords(true)).flat()
  check(firstWords(false).join() === 'castle.halt' && known.length > 10 && !known.includes('castle.halt'), 'a gate guard who has talked with her greets her as someone known', `${known.length} of 60 spoke`)
}
const silent = rolls.filter((m) => m === null).length / rolls.length, nods = rolls.filter((m) => m === 'pass.nod').length / rolls.length
check(silent > 0.2 && nods > 0.1 && spoken.length / rolls.length < 0.6, 'castle folk only sometimes speak to her, else nod or let her pass', `${(silent * 100).toFixed(0)}% silent, ${(nods * 100).toFixed(0)}% nod`)
{
  const said = (o) => new Set(Object.keys(FOLK_SAYS).flatMap((who) => Array.from({ length: 200 }, () => folkMoment(who, false, rand, o))).filter((m) => m !== null))
  const heard = (o) => [...said(o)].flatMap((m) => voiced[m].map((l) => l.replace(/\.r\d$/, '')))
  check([...said({ away: true })].join() === 'pass.nod' && [...said({ away: true, night: true })].join() === 'greet.evening', 'nobody visiting away from their post says what only fits there', [...said({ away: true })].join(' '))
  const day = heard({ night: false }).filter((l) => ['evening', 'late-to-be-out', 'long-night'].includes(l)), night = heard({ night: true }).filter((l) => ['morning', 'up-early', 'fine-day', 'good-day'].includes(l))
  check(day.length === 0 && night.length === 0 && heard({ night: true }).includes('long-night'), 'castle folk speak of the night by night and of the day by day', [...day, ...night].join(' '))
}
check(offFloor.length === 0, 'everyone inside stands on clear floor, 1.7 m under the ceiling', `${offFloor.length}: ${offFloor.slice(0, 6).join(' ')}`)

// The main thread reads a posted castlePlan and never lays a castle out itself: a layout costs a frame there several times over.
const planOff = []
// Deep equality that visits each object once: a layout is a graph with cycles, which node:util's compares over and over.
const alike = (a, b, seen = new Map()) => {
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return Object.is(a, b)
  if (seen.has(a)) return seen.get(a) === b
  seen.set(a, b)
  const [ea, eb] = [a, b].map((o) => (o instanceof Map || o instanceof Set ? [...o].entries() : Object.entries(o))).map((e) => [...e])
  return a.constructor === b.constructor && ea.length === eb.length && ea.every(([k, v], i) => k === eb[i][0] && alike(v, eb[i][1], seen))
}
for (const l of good.slice(0, 12)) {
  const fresh = castleLayout(l.seed), plan = openPlan(structuredClone(castlePlan(castleLayout(l.seed))))
  fresh.stats.ms = plan.lay.stats.ms // how long each took
  const off = Object.entries({
    layout: [packLayout(plan.lay), packLayout(fresh)], rooms: [roomPlan(plan.lay), roomPlan(fresh)], inside: [plan.inside, insideCast(fresh)], outside: [plan.outside, outsideCast(fresh)],
    roomLights: [plan.lights.rooms, roomLights(fresh)], dungeonLights: [plan.lights.dungeon, dungeonLights(fresh)], hideout: [plan.hideout, castleSpot(fresh)], ghost: [plan.ghost, ghostSpot(fresh)],
    cells: [plan.lay.X(1), fresh.X(1)],
  }).filter(([, [a, b]]) => a === undefined || !alike(a, b)).map(([k]) => k)
  if (off.length) planOff.push(`${l.seed}: ${off.join()}`)
}
check(planOff.length === 0, 'a castle plan posted from the worker says what a fresh layout does', planOff.join(' '))
const ropeOff = []
for (const l of good.slice(0, 20)) {
  const shell = exteriorGeometry(l), r = castleSolids(l).portals.rope, looks = ropeArrays(r), n = shell.position.length / 3
  const geo = toGeometry(withRope({ ...shell, light: shell.light ?? new Float32Array(n * 3) }, looks)), P = geo.getAttribute('position'), N = geo.getAttribute('normal'), slot = geo.getAttribute('slot')
  for (const [down, look] of [[false, looks.coil], [true, looks.hang]]) {
    const [start, count] = ropeRange(geo.groups, down)
    let ropes = 0, low = Infinity
    for (let i = start; i < start + count; i++) if (slot.getX(i) === ROPE_SLOT) { ropes++; low = Math.min(low, P.getY(i)) }
    if (count !== n + look.position.length / 3 || ropes !== look.position.length / 3) ropeOff.push(`${l.seed} ${down ? 'down' : 'coiled'} draws ${ropes} rope of ${count}`)
    if (down ? low > 0 : Math.abs(low - r.top) > 0.01) ropeOff.push(`${l.seed} ${down ? 'hangs' : 'lies'} at ${low.toFixed(2)}`)
  }
  const at = (a, i) => new THREE.Vector3().fromBufferAttribute(a, i)
  for (let i = 0; i < P.count; i += 3) {
    if (slot.getX(i) !== ROPE_SLOT) continue
    const p = at(P, i), face = at(P, i + 1).sub(p).cross(at(P, i + 2).sub(p))
    if (face.dot(at(N, i)) <= 0) { ropeOff.push(`${l.seed} rope triangle ${i / 3} faces in`); break }
  }
}
check(ropeOff.length === 0, "a castle's mesh draws its walls with the summit rope coiled on the roof, or hung to the ground", ropeOff.slice(0, 5).join(' | '))
const layers = readdirSync(new URL('../src/v2/render/', import.meta.url)).map((f) => `render/${f}`).filter((f) => f.endsWith('.js'))
const laidOut = ['main.js', ...layers].flatMap((f) => readFileSync(new URL(`../src/v2/${f}`, import.meta.url), 'utf8').split('\n').filter((s) => /\bcastleLayout\(/.test(s)).map((s) => `${f}: ${s.trim()}`))
check(laidOut.length === 1 && laidOut[0].includes('CASTLE_CARD.seed'), 'the main thread lays out no castle but the far card\'s', laidOut.join(' | '))

console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL CHECKS PASSED')
if (failures) process.exit(1)
