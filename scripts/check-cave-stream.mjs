// The cave rock streams (design/39-caves.md §4): walked through a whole system, a CaveRoom fed by a ChunkStream holds every chunk's coarsest tier but each finer one only round her, so its rock stays bounded however far she walks, and every tier drawn near her is in.
// Meshes are stand-ins sized like a real chunk's tiers (meshing a whole system takes minutes); what is under test is the scheduling, the room's drops, and its buffers' reuse.

import * as THREE from 'three'
import { planCave } from '../src/v2/caves/build.js'
import { chunkList, chunkGap, LODS, CULL_M } from '../src/v2/caves/mesh.js'
import { ChunkStream, DROP_M } from '../src/v2/caves/stream.js'
import { CaveRoom } from '../src/v2/render/cave-room.js'
import { shapes } from './lib/mushroom-shapes.mjs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

// Vertices and indices per tier, about the mean of a real chunk's (seed 11).
const SIZE = [[520, 3000], [160, 900], [70, 330], [48, 186]]
// Every vertex of a stand-in tier carries its chunk and tier in x, so a geometry the room's compaction moved can be checked for its own data.
function fakeTier(region, key, lod) {
  const [v, n] = SIZE[lod]
  const position = new Float32Array(v * 3), index = new Uint32Array(n)
  for (let q = 0; q < v; q++) position[q * 3] = tag(key, lod)
  for (let t = 0; t < n; t++) index[t] = t % v
  return { lod, position, normal: new Float32Array(v * 3), color: new Float32Array(v * 3), glow: new Float32Array(v * 3), day: new Float32Array(v), index, parts: new Uint32Array([region, 0, n]) }
}

const cave = planCave({ seed: 11, entries: [{ x: 0, z: 0, dx: 1, dz: 0 }] })
const list = chunkList(cave.field)
const stream = new ChunkStream(list)
const ordinal = new Map(list.map(([i, j, k], n) => [`${i},${j},${k}`, n]))
const tag = (key, lod) => ordinal.get(key) * 8 + lod
const room = new CaveRoom(cave, 0, { uniforms: { uTorch: { value: [] }, uTorchInvReach: { value: [] }, uTorchTint: { value: [] } } }, new THREE.Texture(), new THREE.Texture(), new THREE.DataArrayTexture(), { uZenith: { value: 0 } }, shapes())
let compactions = 0
room.rock.optimize = ((o) => function () { compactions++; return o.call(this) })(room.rock.optimize)
room.stream = (at, drop) => {
  for (const [key, lod] of drop) stream.drop(key, lod)
  stream.setAt(at)
}
const region = cave.graph.nodes[cave.doors[0].node].region
// Everything the stream wants now, meshed and handed to the room; `order` collects what came, in order.
const pump = (order = []) => {
  for (let w = stream.next(); w !== null; w = stream.next()) {
    order.push(w)
    for (let lod = 0; lod < LODS.length; lod++) if ((w.tiers >> lod) & 1) room.addChunk({ key: w.chunk.key, ...fakeTier(region, w.chunk.key, lod) })
    stream.sent(w.chunk, w.tiers)
  }
  return order
}

// Her walk: the graph's nodes in order (through rock between some, which the stream does not mind), 4 m steps, WALK_M of it.
const WALK_M = 4000
const path = []
for (const n of cave.graph.nodes) {
  if (path.length * 4 > WALK_M) break
  const p = path.length > 0 ? path[path.length - 1] : n
  const steps = Math.max(1, Math.ceil(Math.hypot(n.x - p.x, n.y - p.y, n.z - p.z) / 4))
  for (let s = 1; s <= steps; s++) path.push({ x: p.x + ((n.x - p.x) * s) / steps, y: p.y + ((n.y - p.y) * s) / steps, z: p.z + ((n.z - p.z) * s) / steps })
}
const allTiers = list.length * SIZE.reduce((a, [v, n]) => a + v * 52 + n * 4, 0)
const lastTier = list.length * (SIZE[3][0] * 52 + SIZE[3][1] * 4)
let peak = 0, missing = 0, stale = 0
for (const p of path) {
  const eye = { x: p.x, y: p.y + 1.6, z: p.z }
  room.update(eye, false, 0, 0, 0, p.y)
  const order = pump()
  if (p === path[0]) {
    // On entry: the coarsest tier of all the rock in view before any finer tier, then the tier drawn at each chunk, nearest first.
    const shell = order.filter((w) => w.lod === LODS.length - 1 && w.gap < CULL_M).length
    const drawn = order.slice(shell).filter((w) => w.rank === 1)
    check(order.slice(0, shell).every((w) => w.rank === 0) && drawn.every((w, n) => n === 0 || w.gap >= drawn[n - 1].gap) && order.slice(shell, shell + drawn.length).every((w) => w.rank === 1), 'entering, the rock in view comes at its coarsest tier first, then each chunk at its drawn tier nearest first', `${shell} coarsest, then ${drawn.length} drawn of ${order.length}`)
  }
  room.update(eye, false, 0, 0, 0, p.y)
  const u = room.rockUsed
  peak = Math.max(peak, u.mv * 52 + u.mi * 4)
  for (const c of room.chunks.values()) {
    const d = chunkGap(c, eye.x, eye.y, eye.z)
    for (let l = 0; l < LODS.length; l++) {
      if (c.lods[l] === null && (l === LODS.length - 1 || d < LODS[l].to)) missing++
      if (c.lods[l] !== null && l < LODS.length - 1 && d > LODS[l].to + DROP_M) stale++
    }
  }
}
const mb = (b) => `${(b / 1e6).toFixed(0)} MB`
check(room.chunks.size === list.length, 'every chunk of the system arrived at its coarsest tier', `${room.chunks.size} of ${list.length}`)
check(missing === 0, 'at every step every chunk has its coarsest tier, and each finer one out to where it is drawn', `${missing} missing`)
check(stale === 0, 'no finer tier is held past where the room drops it', `${stale} held`)
check(peak < Math.max(lastTier * 4, allTiers / 4), `walked over ${path.length * 4} m, the rock buffers peak at a fraction of the whole system's`, `peak ${mb(peak)}, every tier ${mb(allTiers)}, coarsest tier ${mb(lastTier)}`)
// Every tier held, read back out of the batch: its own vertices, and indices into them in its own order.
let wrong = 0
const geom = room.rock.geometry
for (const [key, c] of room.chunks) {
  c.lods.forEach((parts, lod) => {
    if (parts === null) return
    for (const p of parts) {
      const r = room.rock.getGeometryRangeAt(p.geo)
      let ok = r.vertexCount === p.v && r.indexCount === p.n
      for (let q = 0; ok && q < p.v; q++) ok = geom.attributes.position.getX(r.vertexStart + q) === tag(key, lod)
      for (let t = 0; ok && t < p.n; t++) ok = geom.index.getX(r.indexStart + t) === r.vertexStart + (t % p.v)
      if (!ok) wrong++
    }
  })
}
check(compactions > 0 && wrong === 0, 'after the room compacts its rock, every tier it holds draws its own triangles', `${compactions} compactions, ${wrong} tiers wrong`)
room.dispose()

if (failures > 0) {
  console.log(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('\nall cave stream checks passed')
