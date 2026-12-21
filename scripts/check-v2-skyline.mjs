// Gate for the baked skyline the water reflects (src/v2/skyline-file.js, render/skyline.js, design/11-water.md): the compass the bake and the shader share, the file, and where a lake's vertices look in it.
//
//   node scripts/check-v2-skyline.mjs
//
// The volumes here are small made-up ones: what the bake marches, and how the water looks, are not covered. What the bake stands on the ground (lib/skyline-things.mjs) is, over the whole island and one village.

import { diamondDir, diamondOf, gridTransform, packSkyline, sheetKey, unpackSkyline } from '../src/v2/skyline-file.js'
import { lakeBox } from '../src/v2/layers/water-bodies.js'
import { NO_SKYLINE, Skyline } from '../src/v2/render/skyline.js'
import { WaterSurfaces } from '../src/v2/render/water-surfaces.js'
import { openShipped, planShipped } from './lib/island.mjs'
import { STRIDE, overworldThings, villageGround, villageThings } from './lib/skyline-things.mjs'
import * as THREE from 'three'

export async function run() {
  let failures = 0
  const check = (ok, label, detail = '') => {
    if (!ok) failures++
    console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
  }
  const rejects = async (f) => { try { await f(); return false } catch { return true } }

  console.log('\n=== v2 skyline ===\n')

  console.log('compass')
  {
    const bearings = Array.from({ length: 512 }, (_, i) => (i + 0.5) / 512)
    const off = Math.max(...bearings.map((a) => Math.abs(diamondOf(...diamondDir(a)) - a)))
    check(off < 1e-9, 'every bearing survives the trip to a direction and back', `worst ${off.toExponential(1)}`)
    check(bearings.every((a) => Math.abs(Math.hypot(...diamondDir(a)) - 1) < 1e-9), 'directions are unit length')
    // skylineAt's arithmetic, as written in SKYLINE_GLSL.
    const shader = (x, z) => { const s = x / (Math.abs(x) + Math.abs(z) + 1e-5); return z >= 0 ? 0.25 - 0.25 * s : 0.75 + 0.25 * s }
    check(bearings.every((a) => Math.abs(shader(...diamondDir(a)) - a) < 1e-4), 'the shader\'s bearing is the bake\'s')
  }

  const { layers, field } = await openShipped()
  const lakes = [...layers.lakes.lakes.values()]
  const sea = lakes.find((l) => l.id === 'l1'), pond = lakes.find((l) => l.id !== 'l1')
  const W = 16, H = 16
  const sheetOf = (lake, isSea) => {
    const b = lakeBox(lake)
    const grid = gridTransform({ x0: b.minX, x1: b.maxX, nx: 6, u0: 3, z0: b.minZ, z1: b.maxZ, nz: 5, v0: 7 }, W, H)
    return { key: sheetKey(lake), sea: isSea, near: grid, far: grid }
  }
  const header = { near: { W, H, D: 8 }, far: { W, H, D: 8 }, snow: { n: 4, half: 100, lo: 10, hi: 50 }, sheets: { [sea.id]: sheetOf(sea, true), [pond.id]: sheetOf(pond, false) }, villages: {} }
  const bytes = (n, k) => Uint8Array.from({ length: n }, (_, i) => (i * k) % 251)
  const parts = () => [bytes(W * H * 8 * 4, 7), bytes(W * H * 8 * 4, 11), bytes(16, 13)]

  console.log('\nfile')
  const packed = await packSkyline(header, ...parts())
  const bake = await unpackSkyline(packed)
  {
    const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
    check(JSON.stringify(bake.header) === JSON.stringify(header) && [bake.near, bake.far, bake.snow].every((p, i) => same(p, parts()[i])), 'header and volumes come back as they were packed')
    const [near, far, snow] = parts()
    check(await rejects(() => packSkyline(header, near.subarray(1), far, snow)), 'a volume of the wrong size is refused')
  }

  console.log('\nplaces')
  {
    const sky = new Skyline()
    let uploads = 0
    sky.wear(bake, () => uploads++)
    check(uploads === 3 && sky.uniforms.uSkyNear.value.image.depth === 8, 'wearing a bake uploads its two volumes and its snow map')

    const b = lakeBox(pond), t = header.sheets[pond.id].near
    const corners = Float32Array.from([b.minX, 0, b.minZ, b.maxX, 0, b.maxZ])
    const aSky = new Float32Array(12).fill(9)
    sky.place(pond, corners, aSky, 0, 2)
    const close = (a, v) => Math.abs(a - v) < 1e-4
    check([t[4], t[6], t[4], t[6], t[5], t[7], t[5], t[7]].every((v, i) => close(aSky[i], v)) && aSky[8] === 9, 'a lake\'s corners land on its first and last probes, and no other vertex is written', `${[...aSky].slice(0, 6).map((v) => v.toFixed(3))}`)

    const warn = console.warn
    let warned = 0
    console.warn = () => warned++
    sky.place({ ...pond, x: pond.x + 5 }, corners, aSky, 0, 2)
    console.warn = warn
    check(warned === 1 && aSky.subarray(0, 8).every((v) => v === NO_SKYLINE), 'a lake moved since the bake reflects no land, and says so')
  }

  const { at, villages, counts } = overworldThings(await planShipped(), [-1760, -1640], [1760, 1640])
  const village = villages[0], ground = villageGround(village)
  console.log('\nthings')
  {
    check(villages.length > 0 && Object.values(counts).every((n) => n > 0), 'the island gives rocks, dead wood, roosts, trees, entrances and buildings', Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(', '))
    check(at.length % STRIDE === 0 && Array.from(at).every(Number.isFinite), 'every number of every thing is finite')
    const inside = villageThings(village, ground)
    check(inside.at.length / STRIDE > 100 && inside.away > 10 && inside.away < 100, 'a village gives its huts, trees and stones, and the stone round it nearer than the shader puts snow on', `${inside.at.length / STRIDE} things, ${inside.away.toFixed(0)} m`)
  }

  console.log('\nsurfaces')
  {
    const water = { material: new THREE.MeshBasicMaterial(), group: new THREE.Group(), uniforms: {} }
    const surfaces = new WaterSurfaces({ water, layers, field })
    surfaces.rebuild()
    const attr = () => surfaces.merged.geometry.attributes.aSky.array
    check(attr().length > 0 && attr().every((v) => v === NO_SKYLINE), 'with no skyline every vertex reflects the sky alone')
    const sky = new Skyline()
    const all = { ...header, sheets: Object.fromEntries(lakes.map((l) => [l.id, sheetOf(l, l === sea)])) }
    sky.wear({ ...bake, header: all }, () => {})
    surfaces.setSkyline(sky)
    const texels = attr().filter((v) => v > 0).length, seas = attr().filter((v) => v === -1).length
    check(texels > 0 && seas > 0 && texels + seas === attr().length && attr().every((v) => v <= 1), 'a skyline reaches every vertex of every lake, the sea by its own mark', `${attr().length / 4} vertices`)
    const room = new WaterSurfaces({ water, layers: ground.layers, field: ground.field })
    room.rebuild()
    const home = [...ground.layers.lakes.lakes.values()][0], sheet = sheetOf(home, false), t = sheet.near
    sky.wear({ ...bake, header: { ...all, villages: { [village]: sheet } } }, () => {})
    room.setSkyline(sky, village)
    const seen = room.merged.geometry.attributes.aSky.array, streams = [...room.meshes.values()].filter((m) => m.userData.kind !== 'lake').length
    const slack = 1e-6
    check(streams > 0 && seen.every((v, i) => v >= t[i % 2 ? 6 : 4] - slack && v <= t[i % 2 ? 7 : 5] + slack), 'a village\'s pond and streams all look inside its own sheet', `${streams} streams, ${seen.length / 4} vertices`)
    const other = new THREE.MeshBasicMaterial()
    surfaces.wear(other)
    check(surfaces.merged.material === other, 'wear() changes what the drawn mesh is made of')
    surfaces.rebuild()
    check(surfaces.merged.material === other && attr().every((v) => v !== NO_SKYLINE), 'a rebuild keeps the material and the skyline')
  }

  console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`}\n`)
  if (failures > 0) throw new Error(`check-v2-skyline: ${failures} check(s) failed`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((e) => {
    console.error(e.message)
    process.exit(1)
  })
}
