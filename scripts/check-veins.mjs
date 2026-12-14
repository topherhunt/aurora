// Ore veins, gems and the routes to them (caves/veins.js, render/veins.js) over several planned caves.
//
//   node scripts/check-veins.mjs
//
// What this can NOT check is how they look; shoot a screenshot for that.

import THREE from '../src/three-instance.js'
import { planCave } from '../src/v2/caves/build.js'
import { columnAt } from '../src/v2/caves/props.js'
import { buildNet, shortest, nearestVertex } from '../src/v2/caves/route.js'
import { veinsOf, routeFrom, veinList, VEINS, GEMS } from '../src/v2/caves/veins.js'
import { VeinLayer, VEIN_EMBED } from '../src/v2/render/veins.js'
import { Surface } from '../src/v2/caves/surface.js'
import { drawnSurface, CHUNK } from '../src/v2/caves/mesh.js'

let failures = 0
function check(ok, title, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? ' ok  ' : ' FAIL'} ${title}${detail ? `   ${detail}` : ''}`)
}

const OY = -2000
const SYSTEMS = [
  { seed: 11, entries: [{ x: 0, z: 0, dx: 1, dz: 0 }] },
  { seed: 12, entries: [{ x: 0, z: 0, dx: 0, dz: 1 }, { x: 90, z: 140, dx: -0.6, dz: -0.8 }] },
  { seed: 13, entries: [{ x: -60, z: 0, dx: 1, dz: 0 }, { x: 60, z: 10, dx: -1, dz: 0 }, { x: 0, z: 120, dx: 0, dz: -1 }] },
  { seed: 16, entries: [{ x: 0, z: 0, dx: 0, dz: -1 }, { x: 100, z: 0, dx: 0, dz: -1 }, { x: 200, z: 0, dx: 0, dz: -1 }, { x: 100, z: -180, dx: 0, dz: 1 }] },
]

const inEllipse = (n, v) => { const dx = v.x - n.x, dz = v.z - n.z, c = Math.cos(n.rot), s = Math.sin(n.rot); return Math.hypot((dx * c + dz * s) / n.rx, (dz * c - dx * s) / n.rz) }
let all = 0, great = 0
const byKind = {}
let sparse = 0, dense = 0, sparseNodes = 0, denseNodes = 0
for (const sys of SYSTEMS) {
  const plan = planCave(sys)
  const tag = `system ${sys.seed}`
  const list = veinList(plan)
  const system = { plan, oy: OY, mined: new Set() }
  const world = veinsOf(system)
  all += list.length
  list.forEach((v) => { byKind[v.kind] = (byKind[v.kind] ?? 0) + 1 })
  check(list.length >= 40, `${tag}: the walls carry veins and gems`, `${list.length}`)
  check(new Set(world.map((v) => v.id)).size === world.length && world.every((v) => /^\d+:\d+$/.test(v.id)), `${tag}: every id is unique`)
  const keys = ['id', 'kind', 'x', 'y', 'z', 'nx', 'ny', 'nz']
  check(world.every((v) => keys.every((k) => k in v && (k === 'id' || k === 'kind' || Number.isFinite(v[k])))) && world.every((v, i) => v.y === list[i].y + OY), `${tag}: veinsOf gives {id, kind, x, y, z, nx, ny, nz} in world metres`)

  const f = plan.field
  const lift = list.map((v) => v.y - v.floor)
  check(lift.every((h) => h >= VEINS.height[0] && h <= VEINS.height[1]), `${tag}: each sits 0.5 to 2 m above the floor`, `${Math.min(...lift).toFixed(2)}..${Math.max(...lift).toFixed(2)} m`)
  check(list.every((v) => Math.abs(f.at(v.x, v.y, v.z)) < 0.35 && f.at(v.x + v.nx * 0.5, v.y + v.ny * 0.5, v.z + v.nz * 0.5) < 0), `${tag}: each is on the wall face with its normal into the air`)

  const net = buildNet(plan.graph)
  const mouths = plan.graph.nodes.filter((n) => n.kind === 'mouth')
  const costs = mouths.map((m) => shortest(net, net.nodeV[m.i]).cost)
  // The net's nearest vertex can sit a few metres off a vein, so the gate allows 15 m.
  const walked = (v) => Math.min(...costs.map((c) => c[nearestVertex(net, v.x, v.floor, v.z)]))
  const near = list.filter((v) => walked(v) < VEINS.minPath - 15)
  check(near.length === 0, `${tag}: none within 100 m of a mouth by path`, `${near.length} nearer; shortest ${Math.min(...list.map(walked)).toFixed(0)} m`)
  check(list.every((v) => v.path >= VEINS.minPath), `${tag}: the placer's own distance bound is 100 m or more`)

  const lode = list.filter((v) => v.kind === 'lodestone')
  check(lode.every((v) => v.path >= VEINS.lodePath), `${tag}: lodestone lies only in the deeper regions`, `${lode.length} lodestone, nearest ${lode.length ? Math.min(...lode.map((v) => v.path)).toFixed(0) : '-'} m`)
  const rime = list.filter((v) => v.kind === 'rimesilver')
  const gn = plan.graph.nodes.find((n) => n.great)
  if (gn === undefined) check(rime.length === 0, `${tag}: no great cavern, no rimesilver`)
  else {
    great++
    check(rime.length >= VEINS.rime[0] && rime.length <= VEINS.rime[1], `${tag}: 5 to 10 rimesilver veins`, `${rime.length}`)
    check(rime.every((v) => inEllipse(gn, v) < 1.35), `${tag}: rimesilver only in the great cavern`)
  }
  const gems = list.filter((v) => GEMS.includes(v.kind))
  const nooks = plan.graph.nooks
  check(gems.length > 0 && gems.every((v) => nooks.some((k) => k.pts.some((p) => Math.hypot(p.x - v.x, p.z - v.z) < 4))), `${tag}: every gem sits in a nook`, `${gems.length} gems`)

  // Commoner with depth: veins per node, nodes by their walking distance from the nearest mouth.
  for (const n of plan.graph.nodes) {
    if (n.kind === 'mouth') continue
    const d = Math.min(...costs.map((c) => c[net.nodeV[n.i]]))
    if (d >= 100 && d < 250) sparseNodes++
    if (d >= 400) denseNodes++
  }
  for (const v of list) { const w = walked(v); if (w >= 100 && w < 250) sparse++; if (w >= 400) dense++ }

  // Routes.
  const door = plan.doors[0]
  const from = { x: door.x, y: door.y + OY, z: door.z }
  const checkRoute = (r, start, title) => {
    const floorOk = r.every((p) => { const c = columnAt(f, p.x, p.z, p.y - OY + 0.6); return c !== null && Math.abs(c.floor - (p.y - OY)) < 0.12 })
    let gap = 0
    for (let i = 1; i < r.length; i++) gap = Math.max(gap, Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z))
    check(floorOk && gap <= 2.6 && r[0].x === start.x && r[0].z === start.z, title, `${r.length} points, longest horizontal step ${gap.toFixed(2)} m`)
  }
  const t1 = routeFrom(system, from, 'treasure')
  check(t1 !== null, `${tag}: a route to treasure exists from the door`)
  if (t1) {
    checkRoute(t1, from, `${tag}: the treasure route is walkable floor in horizontal steps of 2.5 m or less`)
    const end = t1[t1.length - 1]
    const nearest = world.filter((v) => Math.hypot(v.x - end.x, v.z - end.z) < 1.2)
    check(nearest.length > 0, `${tag}: the treasure route ends at a vein or gem`)
    // Hiding mined ones moves the destination to another.
    const gone = new Set(nearest.map((v) => v.id))
    const t2 = routeFrom({ ...system, mined: gone }, from, 'treasure')
    const e2 = t2 && t2[t2.length - 1]
    check(t2 !== null && Math.hypot(e2.x - end.x, e2.z - end.z) > 0.5, `${tag}: a mined vein is no longer led to`)
    check(routeFrom({ ...system, mined: new Set(list.map((v) => v.id)) }, from, 'treasure') === null, `${tag}: with everything mined there is no treasure route`)
    const far = [...world].sort((a, b) => Math.hypot(b.x - end.x, b.z - end.z) - Math.hypot(a.x - end.x, a.z - end.z))
    const pick = far.find((v) => routeFrom(system, from, v.id) !== null)
    const r = pick && routeFrom(system, from, pick.id)
    const last = r && r[r.length - 1]
    check(r && Math.hypot(last.x - pick.x, last.z - pick.z) < 1.2 && routeFrom({ ...system, mined: new Set([pick.id]) }, from, pick.id) === null, `${tag}: a vein's id leads to that vein, and nowhere once it is mined`)
    let unknown = false
    try { routeFrom(system, from, 'no-such-vein') } catch { unknown = true }
    check(unknown, `${tag}: an unknown vein id throws`)
  }
  const x1 = routeFrom(system, t1 ? t1[t1.length - 1] : from, 'exit')
  check(x1 !== null, `${tag}: a way out exists from the deepest vein reached`)
  if (x1) {
    checkRoute(x1, t1 ? t1[t1.length - 1] : from, `${tag}: the exit route is walkable floor in horizontal steps of 2.5 m or less`)
    const end = x1[x1.length - 1]
    check(mouths.some((m) => Math.hypot(m.x - end.x, m.z - end.z) < 3), `${tag}: the exit route ends at a mouth`)
    const near = routeFrom(system, t1 ? t1[t1.length - 1] : from, 'exit', 3)
    let ground = 0
    for (let i = 1; i < near.length; i++) ground += Math.hypot(near[i].x - near[i - 1].x, near[i].z - near[i - 1].z)
    check(near.length < x1.length && ground >= 3 && near.every((p, i) => p.x === x1[i].x && p.y === x1[i].y && p.z === x1[i].z), `${tag}: a route with a reach is the full route's start, at least that far across the ground`, `${near.length} of ${x1.length} points, ${ground.toFixed(1)} m`)
  }
  let threw = false
  try { routeFrom({ plan, oy: OY }, from, 'exit') } catch { threw = true }
  check(threw, `${tag}: a system with no mined set throws`)

  // The draw: each kind as its item's own mesh and material, only while a torch reaches it.
  const group = new THREE.Group()
  // The rock as drawn, none of it arrived until it is let in.
  const v0 = list[0]
  let held = true
  const surface = new Surface((key) => (held ? null : drawnSurface(plan.field, ...key.split(',').map(Number))))
  const layer = new VeinLayer(group, OY, list, surface)
  const torches = Array.from({ length: 4 }, () => new THREE.Vector4())
  const inv = new Float32Array(4).fill(1 / 15)
  layer.update(torches, inv)
  check(group.children.length === 0, `${tag}: nothing is drawn before the item looks land`)
  const worn = new Map(Object.keys(byKind).map((k) => [k, { geometry: new THREE.BoxGeometry(1, 2, 0.5), material: new THREE.MeshLambertMaterial() }]))
  for (const g of worn.values()) g.geometry.computeBoundingBox()
  layer.setLooks(worn)
  const kinds = new Set(list.map((v) => v.kind))
  check(group.children.length === kinds.size && group.children.every((m) => m.geometry === worn.get(m.name.replace('cave-vein-', '')).geometry && m.material === worn.get(m.name.replace('cave-vein-', '')).material), `${tag}: one instanced mesh per kind, wearing that item's geometry and material`, `${kinds.size} kinds`)
  layer.update(torches, inv)
  check(layer.drawn === 0, `${tag}: with every torch out no vein is drawn`)
  torches[0].set(v0.x + 2, v0.y + OY, v0.z, 1)
  layer.update(torches, inv)
  check(!layer.veins[0].seated, `${tag}: a vein whose rock has not arrived is not drawn`)
  held = false
  for (const key of [...surface.buckets.keys()]) surface.drop(key)
  const [ci, cj, ck] = [v0.x, v0.y, v0.z].map((a) => Math.floor(a / CHUNK))
  layer.unseat(ci * CHUNK, cj * CHUNK, ck * CHUNK, CHUNK)
  layer.update(torches, inv)
  const lit = layer.drawn
  const reached = list.filter((v) => Math.hypot(v.x - v0.x - 2, v.y - v0.y, v.z - v0.z) < 16)
  check(lit > 0 && layer.veins[0].seated && lit === layer.veins.filter((p) => reached.some((v) => v.id === p.id)).reduce((n, p) => n + p.pieces.length, 0), `${tag}: once its rock arrives, a torch draws the pieces of the veins within its reach`, `${reached.length} veins, ${lit} pieces`)
  layer.setMined(new Set([v0.id]))
  layer.update(torches, inv)
  check(layer.drawn === lit - layer.veins[0].pieces.length, `${tag}: a mined vein is no longer drawn`)
  // Each piece lies on the drawn rock: its foot on a tier-0 triangle, turned out of it; and seating every vein in the cave is cheap.
  layer.setMined(new Set())
  for (let k = 0; k < 4; k++) torches[k].set(0, 0, 0, 1)
  inv.fill(1e-4)
  layer.update(torches, inv)
  // Timed once the rock is meshed, which the worker does in the game.
  for (const v of layer.veins) layer.unseat(v.x, v.y, v.z, 0)
  const t0 = performance.now()
  layer.update(torches, inv)
  const seatMs = performance.now() - t0
  let pieces = 0, onRock = 0, worst = 0
  const hit = [0, 0, 0, 0, 0, 0, 0]
  for (const v of layer.veins) for (const p of v.pieces) {
    pieces++
    if (!v.seated || !surface.nearest(p.at.x, p.at.y, p.at.z, 0.1, hit)) { worst = Infinity; continue }
    // Tier 0 can sit a few dm inside the field's rock where it rounds a hollow: the open air is out along the piece's normal, not necessarily at its foot.
    const out = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6].some((d) => plan.field.at(p.at.x + p.nrm.x * d, p.at.y + p.nrm.y * d, p.at.z + p.nrm.z * d) < 0)
    if (hit[6] < 1e-3 && out) onRock++
    worst = Math.max(worst, hit[6])
  }
  check(onRock === pieces, `${tag}: every piece lies on the drawn rock, open air out along its normal`, `${onRock} of ${pieces}, worst ${worst.toFixed(4)} m off`)
  check(seatMs < 30, `${tag}: laying every vein in the cave is cheap`, `${seatMs.toFixed(0)} ms for ${layer.veins.length} veins`)
  inv.fill(1 / 15)
  for (let k = 1; k < 4; k++) torches[k].set(0, 0, 0, 0)
  torches[0].set(v0.x + 2, v0.y + OY, v0.z, 1)
  // Each drawn piece sinks VEIN_EMBED of its depth along its normal into the rock: its box's corners, as drawn, either side of the plane through its foot.
  layer.update(torches, inv)
  const embeds = [], m0 = new THREE.Matrix4(), corner = new THREE.Vector3(), seen = new Map()
  for (const v of layer.veins) {
    if (layer.lit[layer.veins.indexOf(v)] === 0) continue
    const mesh = group.children.find((c) => c.name === `cave-vein-${v.kind}`)
    for (const p of v.pieces) {
      const i = seen.get(mesh) ?? 0
      seen.set(mesh, i + 1)
      mesh.getMatrixAt(i, m0)
      let lo = Infinity, hi = -Infinity
      for (let c = 0; c < 8; c++) {
        const d = corner.set(c & 1 ? 0.5 : -0.5, c & 2 ? 1 : -1, c & 4 ? 0.25 : -0.25).applyMatrix4(m0).sub(p.at).dot(p.nrm)
        lo = Math.min(lo, d); hi = Math.max(hi, d)
      }
      embeds.push(-lo / (hi - lo))
    }
  }
  const [e0, e1] = [Math.min(...embeds), Math.max(...embeds)]
  check(embeds.length > 0 && e0 >= VEIN_EMBED[0] - 1e-4 && e1 <= VEIN_EMBED[1] + 1e-4, `${tag}: every piece is sunk ${VEIN_EMBED[0] * 100}-${VEIN_EMBED[1] * 100}% of its depth into the rock`, `${embeds.length} pieces, ${(e0 * 100).toFixed(0)}-${(e1 * 100).toFixed(0)}%`)
  layer.dispose()
  check(group.children.length === 0, `${tag}: dispose takes the meshes away`)
}

console.log(`\nall systems ${all} veins; kinds ${JSON.stringify(byKind)}`)
const sp = sparse / sparseNodes, dn = dense / denseNodes
check(sparseNodes > 0 && denseNodes > 0 && dn > sp * 1.3, 'veins grow commoner with depth (per node, 400 m and deeper vs 100 to 250 m)', `${sp.toFixed(2)} vs ${dn.toFixed(2)} per node`)
check(great > 0, 'a cave with a great cavern was tested', `${great}`)

// The same seed places the same veins.
const again = SYSTEMS[0]
const a = veinsOf({ plan: planCave(again), oy: OY, mined: new Set() })
const b = veinsOf({ plan: planCave(again), oy: OY, mined: new Set() })
check(a.length > 0 && JSON.stringify(a) === JSON.stringify(b), 'the same seed places the same veins on every client', `${a.length}`)

if (failures > 0) { console.log(`\n${failures} failures`); process.exit(1) }
console.log('\nall ok')
