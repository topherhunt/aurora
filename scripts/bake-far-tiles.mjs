// Bakes the terrain's triangulated tiles (src/v2/terrain/tin.js) against the shipped island and writes them as world/far-tiles.bin, which the client draws its 16 m and coarser chunks from. vite.config.js runs it for `npm run build` and for the dev server.
//
//   node scripts/bake-far-tiles.mjs <out.bin>

import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { CHUNK_RES, SEED } from '../src/v2/config.js'
import { hearthsReach, labyrinthTorchesNear } from '../src/v2/hearth-light.js'
import { BiomeField } from '../src/v2/layers/biome.js'
import { Layers } from '../src/v2/layers/layers.js'
import { FAR_WIDE, bakeTile, farNodes, farTilesKey, latticeOf, packFarTiles } from '../src/v2/terrain/tin.js'
import { ISLAND_RELIEF, islandHeight } from '../src/v4/world.js'
import { openShipped, planShipped } from './lib/island.mjs'

// Nodes this size and smaller stay grid wherever a road, a cleft, a farm field or a baked glow lies, all painted per vertex on ground too smooth to earn vertices.
const PAINT_MAX = 64
// Nodes finer than 256 m stay grid where the ground is all deeper than this.
const SEA_BED = -3

if (isMainThread) {
  const out = process.argv[2]
  if (!out) throw new Error('usage: node scripts/bake-far-tiles.mjs <out.bin>')
  const t0 = performance.now()
  // The document the terrain workers are sent at boot (main.js): the island's layers with the world plan applied.
  const { heightmap, layers, world } = await planShipped()
  const doc = layers.serialize()
  const key = farTilesKey(doc, ISLAND_RELIEF, heightmap.toRaw())
  const hearths = world.townPlan.towns.map((t) => ({ x: t.x, y: t.y, z: t.z }))
  const nodes = [...farNodes()]
  const tiles = new Array(nodes.length).fill(new Uint8Array(0))
  // One job a node down to 256 m, and one everything finer inside each 256 m node.
  const jobs = nodes.filter((n) => n.depth <= FAR_WIDE).map((n) => [n])
  const at = new Map(nodes.map((n, i) => [n.key, i]))
  const under = new Map()
  for (const n of nodes) {
    if (n.depth <= FAR_WIDE) continue
    const s = n.depth - FAR_WIDE
    const id = `${n.ix >> s},${n.iz >> s}`
    if (!under.has(id)) under.set(id, [])
    under.get(id).push(n)
  }
  jobs.push(...under.values())
  const threads = Math.max(1, Math.min(8, availableParallelism() - 1))
  let next = 0
  const worst = new Map()
  await Promise.all(
    Array.from({ length: threads }, () => new Promise((ok, fail) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { doc, hearths } })
      const feed = () => (next < jobs.length ? w.postMessage(jobs[next++]) : w.terminate().then(ok))
      w.on('message', (made) => {
        for (const { key: k, size, points, maxError } of made) {
          tiles[at.get(k)] = points
          const s = worst.get(size) ?? { n: 0, bytes: 0, sum: 0, max: 0 }
          worst.set(size, { n: s.n + 1, bytes: s.bytes + points.length, sum: s.sum + maxError, max: Math.max(s.max, maxError) })
        }
        feed()
      })
      w.on('error', fail)
      feed()
    }))
  )
  const bytes = packFarTiles(key, tiles)
  writeFileSync(out, bytes)
  const rows = [...worst].sort((a, b) => a[0] - b[0]).map(([size, s]) => `  ${size} m: ${s.n} tiles, ${(s.bytes / s.n).toFixed(0)} bytes each, error left ${(s.sum / s.n).toFixed(2)} m on average, ${s.max.toFixed(2)} m worst`)
  console.log(`[bake-far-tiles] ${(bytes.byteLength / 2 ** 20).toFixed(1)} MB in ${((performance.now() - t0) / 1000).toFixed(1)} s on ${threads} threads -> ${out}\n${rows.join('\n')}`)
} else {
  // The terrain worker's field (worker.js onInit): the document deserialized fresh.
  const layers = Layers.deserialize(workerData.doc)
  const field = islandHeight(await openShipped(), layers)
  const { labyrinths } = new BiomeField({ seed: SEED, ground: field })
  const painted = ({ x, z, size }) => {
    const step = size / CHUNK_RES
    const box = [x - step, z - step, x + size + step, z + size + step]
    return layers.paths.overlaps(...box) || layers.clefts.overlaps(...box) || layers.fields.overlaps(...box) || hearthsReach(workerData.hearths, x, z, size, step) || labyrinthTorchesNear(labyrinths, x, z, size, step).length > 0
  }
  const sampled = (x, z, pitch, n) => {
    const T = new Float64Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) T[j * n + i] = field.heightAt(x + i * pitch, z + j * pitch, pitch)
    return T
  }
  const deep = (T) => T.every((h) => h < SEA_BED)
  parentPort.on('message', (job) => {
    const made = []
    const bake = (node, T) => {
      const { points, maxError } = bakeTile(T, latticeOf(node.size))
      made.push({ key: node.key, size: node.size, points, maxError })
    }
    // Every size under 256 m has one pitch, so a 128 m node's samples serve all the nodes inside it.
    for (const top of job) {
      const n = latticeOf(top.size)
      if (top.depth <= FAR_WIDE) {
        bake(top, sampled(top.x, top.z, top.size / (n - 1), n))
        continue
      }
      if (top.depth > FAR_WIDE + 1) continue
      // A look at a 4 m pitch, with 5 m to spare for what it steps over, saves sampling open sea.
      if (sampled(top.x, top.z, 4, 33).every((h) => h < SEA_BED - 5)) continue
      const pitch = top.size / (n - 1)
      const block = sampled(top.x, top.z, pitch, n)
      for (const node of job) {
        if (node.x < top.x || node.z < top.z || node.x >= top.x + top.size || node.z >= top.z + top.size) continue
        if (node.size <= PAINT_MAX && painted(node)) continue
        const m = latticeOf(node.size)
        const i0 = (node.x - top.x) / pitch, j0 = (node.z - top.z) / pitch
        const T = new Float64Array(m * m)
        for (let j = 0; j < m; j++) T.set(block.subarray((j0 + j) * n + i0, (j0 + j) * n + i0 + m), j * m)
        if (!deep(T)) bake(node, T)
      }
    }
    parentPort.postMessage(made)
  })
}
