// Bakes the far terrain's triangulated tiles (src/v2/terrain/tin.js) against the shipped world and writes them as world/far-tiles.bin, which the client draws its 256 m and coarser chunks from. vite.config.js runs it for `npm run build` and for the dev server.
//
//   node scripts/bake-far-tiles.mjs <out.bin>

import { readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { SEED, SPAWN } from '../src/v2/config.js'
import { Heightmap } from '../src/v2/height/heightmap.js'
import { V2Height } from '../src/v2/height/field.js'
import { RELIEF_SHIPPED } from '../src/v2/height/relief.js'
import { Layers } from '../src/v2/layers/layers.js'
import { applyWorldPlan, planWorld } from '../src/v2/layers/world-plan.js'
import { FAR_N, bakeTile, farNodes, farTilesKey, packFarTiles, replayTile } from '../src/v2/terrain/tin.js'

const root = new URL('../public/world/', import.meta.url)
const readHeight = () => Heightmap.read({ path: new URL('height.png', root), metaPath: new URL('height.json', root) })

if (isMainThread) {
  const out = process.argv[2]
  if (!out) throw new Error('usage: node scripts/bake-far-tiles.mjs <out.bin>')
  const t0 = performance.now()
  // The document the terrain workers are sent at boot (main.js): the authored layers with the world plan applied.
  const hm = await readHeight()
  const layers = Layers.deserialize(JSON.parse(readFileSync(new URL('layers.json', root), 'utf8')))
  const field = new V2Height({ heightmap: hm, layers: new Layers(), seed: SEED, relief: RELIEF_SHIPPED })
  field.setLayers(layers)
  applyWorldPlan(layers, planWorld({ heightmap: hm, ground: (x, z) => hm.sample(x, z), field, surface: (x, z) => field.heightAt(x, z), layers, seed: SEED, spawn: SPAWN }))
  const doc = layers.serialize()
  const key = farTilesKey(doc, RELIEF_SHIPPED, hm.toRaw())
  const nodes = [...farNodes()]
  const tiles = new Array(nodes.length)
  const threads = Math.max(1, Math.min(8, availableParallelism() - 1))
  let next = 0
  let worst = 0
  await Promise.all(
    Array.from({ length: threads }, () => new Promise((ok, fail) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { doc } })
      const feed = () => (next < nodes.length ? w.postMessage(next++) : w.terminate().then(ok))
      w.on('message', ({ i, inserts, maxError }) => {
        tiles[i] = inserts
        if (maxError > worst) worst = maxError
        feed()
      })
      w.on('error', fail)
      feed()
    }))
  )
  const bytes = packFarTiles(key, tiles)
  writeFileSync(out, bytes)
  const verts = tiles.reduce((n, t) => n + t.length + 4, 0)
  console.log(`[bake-far-tiles] ${nodes.length} tiles, ${(verts / nodes.length).toFixed(0)} vertices each, worst error left ${worst.toFixed(2)} m, ${(bytes.byteLength / 1024).toFixed(0)} KB in ${((performance.now() - t0) / 1000).toFixed(1)} s on ${threads} threads -> ${out}`)
} else {
  // The terrain worker's field (worker.js onInit): the document deserialized fresh, no seed.
  const field = new V2Height({ heightmap: await readHeight(), layers: Layers.deserialize(workerData.doc), relief: RELIEF_SHIPPED })
  const nodes = [...farNodes()]
  const T = new Float64Array(FAR_N * FAR_N)
  parentPort.on('message', (i) => {
    const n = nodes[i]
    const pitch = n.size / (FAR_N - 1)
    for (let j = 0; j < FAR_N; j++) for (let k = 0; k < FAR_N; k++) T[j * FAR_N + k] = field.heightAt(n.x + k * pitch, n.z + j * pitch, pitch)
    const { inserts, maxError, tin } = bakeTile(T)
    // The client rebuilds the triangulation from the inserts alone; that it lands on these triangles is what makes the file mean anything.
    const back = replayTile(inserts)
    if (back.V.length !== tin.V.length || back.V.some((v, k) => v !== tin.V[k])) throw new Error(`bake-far-tiles: tile ${n.key} does not replay to the triangles it was baked as`)
    parentPort.postMessage({ i, inserts, maxError })
  })
}
