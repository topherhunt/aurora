// Every cave system of the shipped world, planned and built as entering it does: a throw anywhere here is a cave that fails under her (design/39-caves.md §4). Four threads, a few minutes. What it can NOT check: the GPU, and a headset's memory.

import { readFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import * as THREE from 'three'
import { planCave } from '../src/v2/caves/build.js'
import { chunkGap, chunkList, CHUNK, meshChunk } from '../src/v2/caves/mesh.js'
import { caveEntries, groupSystems, siteCellars } from '../src/v2/caves/sites.js'
import { routeFrom, veinsOf } from '../src/v2/caves/veins.js'
import { CaveWalk } from '../src/v2/caves/walk.js'
import { CaveRoom } from '../src/v2/render/cave-room.js'
import { Dreapers } from '../src/v2/render/dreapers.js'
import { Eyeless } from '../src/v2/render/eyeless.js'
import { SEED, SPAWN } from '../src/v2/config.js'
import { Heightmap } from '../src/v2/height/heightmap.js'
import { V2Height } from '../src/v2/height/field.js'
import { RELIEF_SHIPPED } from '../src/v2/height/relief.js'
import { Layers } from '../src/v2/layers/layers.js'
import { planWorld } from '../src/v2/layers/world-plan.js'

const OY = -2000
const THREADS = 4
// Outside the shipped world: a system whose pool 106 has rock standing over its middle.
const PAST = [{
  name: 'seed 4188488404', seed: 4188488404, entries: [
    { x: -51.708162762224674, z: -123.21750493720174, dx: 0.7834499753055021, dz: -0.6214548545098092 },
    { x: 44.58854300901294, z: -120.40699860081077, dx: 0.15034947687330794, dz: -0.9886329120578187, cellar: true },
    { x: -121.40905447304249, z: -49.36195248737931, dx: 0.30438830093308616, dz: 0.9525480367178703, cellar: true },
  ],
}]

async function shipped() {
  const root = new URL('../public/world/', import.meta.url)
  const hm = await Heightmap.read({ path: new URL('height.png', root), metaPath: new URL('height.json', root) })
  const layers = Layers.deserialize(JSON.parse(readFileSync(new URL('layers.json', root), 'utf8')))
  const field = new V2Height({ heightmap: hm, layers: new Layers(), seed: SEED, relief: RELIEF_SHIPPED })
  field.setLayers(layers)
  const { mouths, townPlan } = planWorld({ heightmap: hm, ground: (x, z) => hm.sample(x, z), field, surface: (x, z) => field.heightAt(x, z), layers, seed: SEED, spawn: SPAWN })
  const cellars = siteCellars(townPlan.towns, SEED)
  return groupSystems(mouths, SEED, cellars).map((s) => ({ name: `system ${s.id} (mouths ${s.mouths.join(' ')})`, seed: s.seed, entries: caveEntries(s, mouths, cellars) }))
}

// The path of the first NaN among `o`'s plain numbers, or null.
function nanIn(o, path, depth = 0) {
  if (typeof o === 'number') return Number.isNaN(o) ? path : null
  if (o === null || typeof o !== 'object' || ArrayBuffer.isView(o) || depth > 6) return null
  for (const k in o) { const at = nanIn(o[k], `${path}.${k}`, depth + 1); if (at !== null) return at }
  return null
}

// What enterCave and the first frames do, less the GPU; the stage it threw at, or null.
function build(sys) {
  let stage = 'plan'
  try {
    const plan = planCave(sys)
    const { field, graph, props, lights, doors } = plan
    const nan = nanIn({ graph, props, lights, doors }, 'plan')
    if (nan !== null) throw new Error(`NaN at ${nan}`)
    stage = 'room'
    const value = () => ({ value: [] })
    const room = new CaveRoom(plan, OY, { uniforms: { uTorch: value(), uTorchInvReach: value(), uTorchTint: value() } }, new THREE.Texture(), new THREE.Texture(), new THREE.DataArrayTexture(), { uZenith: { value: 0 } })
    stage = 'walk'
    const walk = new CaveWalk(field, graph, props.obstacles, OY)
    walk.fishWorld()
    for (const [i, d] of doors.entries()) {
      const y = walk.heightAt(d.x, d.z, d.y + OY)
      if (!(Math.abs(y - d.y - OY) < 1.5)) throw new Error(`door ${i} arrives ${(y - d.y - OY).toFixed(1)} m off its floor`)
    }
    stage = 'veins'
    veinsOf(room)
    for (const d of doors) for (const to of ['treasure', 'exit']) routeFrom(room, { x: d.x, y: d.y + OY, z: d.z }, to)
    stage = 'dreapers'
    const dreapers = new Dreapers({ draw: false })
    dreapers.setCave(room)
    stage = 'eyeless'
    const eyeless = new Eyeless()
    eyeless.setCave(room)
    stage = 'mesh'
    for (const [i, j, k] of chunkList(field)) {
      const c = { x: (i + 0.5) * CHUNK, y: (j + 0.5) * CHUNK, z: (k + 0.5) * CHUNK }
      if (!doors.some((d) => chunkGap(c, d.x, d.y, d.z) < 8)) continue
      meshChunk(field, i, j, k, lights).forEach((m, lod) => { if (m !== null) room.addChunk({ key: `${i},${j},${k}`, lod, ...m }) })
    }
    stage = 'dispose'
    // An instanced mesh not disposed leaves its matrices on the GPU.
    let held = 0
    room.group.traverse((o) => { if (o.isInstancedMesh) { held++; o.addEventListener('dispose', () => held--) } })
    dreapers.setCave(null)
    eyeless.setCave(null)
    room.dispose()
    if (held > 0) throw new Error(`${held} instanced meshes not freed`)
    return null
  } catch (err) {
    return `${stage}: ${err.stack.split('\n').slice(0, 2).join(' ')}`
  }
}

if (isMainThread) {
  const list = [...(await shipped()), ...PAST]
  const threw = []
  let next = 0
  await Promise.all(Array.from({ length: THREADS }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url))
    const deal = () => { if (next < list.length) w.postMessage(list[next++]); else w.terminate().then(resolve) }
    w.on('message', ({ name, why }) => { if (why !== null) threw.push(`${name}: ${why}`); deal() })
    w.on('error', reject)
    deal()
  })))
  for (const t of threw) console.log(`       ${t}`)
  const ok = list.length > 100 && threw.length === 0
  console.log(`${ok ? '  ok  ' : ' FAIL '} every shipped cave system plans, builds and meshes round its doors   ${threw.length} of ${list.length} threw`)
  process.exit(ok ? 0 : 1)
} else {
  parentPort.on('message', (sys) => parentPort.postMessage({ name: sys.name, why: build(sys) }))
}
