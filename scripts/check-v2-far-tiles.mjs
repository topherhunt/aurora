// Gate for the baked far tiles (src/v2/terrain/tin.js, design/18 "Far tiles are baked"): the tile set, bake/replay determinism, the file format, the staleness key, the TIN chunk the mesher draws from a tile, and which tiles an edit marks stale.
//
//   node scripts/check-v2-far-tiles.mjs
//
// The field is height.png + layers.json without the world plan: this gate checks the mechanics, not the shipped file. The worker round trip and the GPU are not covered.

import { readFileSync } from 'node:fs'
import { CHUNK_INDICES, CHUNK_RES, CHUNK_VERTS, WORLD_HALF, WORLD_SIZE } from '../src/v2/config.js'
import { Heightmap } from '../src/v2/height/heightmap.js'
import { V2Height } from '../src/v2/height/field.js'
import { RELIEF_KNOBS, RELIEF_SHIPPED } from '../src/v2/height/relief.js'
import { Layers } from '../src/v2/layers/layers.js'
import { buildChunkV2 } from '../src/v2/terrain/chunk-mesh-v2.js'
import { FAR_DEPTH, FAR_MIN_SIZE, FAR_N, TinSurface, bakeTile, farNodes, farTilesKey, packFarTiles, replayTile, unpackFarTiles } from '../src/v2/terrain/tin.js'
import { TerrainV2 } from '../src/v2/terrain/terrain-v2.js'

export async function run() {
  let failures = 0
  const check = (ok, label, detail = '') => {
    if (!ok) failures++
    console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
  }
  const throws = (f) => {
    try {
      f()
      return false
    } catch {
      return true
    }
  }

  console.log(`\n=== v2 far tiles, ${FAR_MIN_SIZE} m and up, lattice ${FAR_N} ===\n`)

  console.log('tile set')
  const nodes = [...farNodes()]
  {
    const want = Array.from({ length: FAR_DEPTH + 1 }, (_, d) => 4 ** d).reduce((a, b) => a + b, 0)
    check(nodes.length === want, 'one tile per quadtree node of depth 0..FAR_DEPTH', `${nodes.length}/${want}`)
    check(new Set(nodes.map((n) => n.key)).size === nodes.length, 'tile keys are unique')
    const leaves = nodes.filter((n) => n.depth === FAR_DEPTH)
    check(leaves.every((n) => n.size === FAR_MIN_SIZE) && leaves.reduce((a, n) => a + n.size * n.size, 0) === WORLD_SIZE * WORLD_SIZE, 'the finest tiles are FAR_MIN_SIZE and cover the world')
    check(nodes.every((n) => n.x === -WORLD_HALF + n.ix * n.size && n.z === -WORLD_HALF + n.iz * n.size), 'tile origins follow the quadtree')
  }

  const root = new URL('../public/world/', import.meta.url)
  const hm = await Heightmap.read({ path: new URL('height.png', root), metaPath: new URL('height.json', root) })
  const doc = JSON.parse(readFileSync(new URL('layers.json', root), 'utf8'))
  const layers = Layers.deserialize(doc)
  const field = new V2Height({ heightmap: hm, layers, relief: RELIEF_SHIPPED })
  const picks = nodes.filter((n) => n.depth >= 3 && (n.ix * 7 + n.iz * 3) % 23 === 0).slice(0, 8)

  console.log('\nbake and replay')
  const baked = new Map()
  {
    const T = new Float64Array(FAR_N * FAR_N)
    let replayed = 0, worst = 0
    for (const n of picks) {
      const pitch = n.size / (FAR_N - 1)
      for (let j = 0; j < FAR_N; j++) for (let k = 0; k < FAR_N; k++) T[j * FAR_N + k] = field.heightAt(n.x + k * pitch, n.z + j * pitch, pitch)
      const b = bakeTile(T)
      const back = replayTile(b.inserts)
      if (back.V.length === b.tin.V.length && back.V.every((v, i) => v === b.tin.V[i])) replayed++
      baked.set(n.key, { node: n, T: T.slice(), ...b })
      worst = Math.max(worst, b.maxError)
    }
    check(replayed === picks.length, 'the inserts alone replay to the baked triangles', `${replayed}/${picks.length}`)
    check(Number.isFinite(worst) && worst >= 0, 'bakeTile reports its error left', `${worst.toFixed(2)} m worst`)
  }

  console.log('\nfile')
  {
    const tiles = nodes.map((n) => (baked.has(n.key) ? baked.get(n.key).inserts : new Uint32Array(0)))
    const bytes = packFarTiles('k123', tiles)
    const back = unpackFarTiles(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
    check(back.key === 'k123', 'the key round-trips')
    check(nodes.every((n, i) => back.tiles.get(n.key).length === tiles[i].length && back.tiles.get(n.key).every((v, k) => v === tiles[i][k])), 'every tile round-trips under its node key')
    const bad = new Uint8Array(bytes)
    bad[0] ^= 1
    check(throws(() => unpackFarTiles(bad.buffer)), 'a wrong magic throws')
    check(throws(() => unpackFarTiles(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength - 4))), 'a truncated file throws')
    const long = new Uint8Array(bytes.byteLength + 4)
    long.set(bytes)
    check(throws(() => unpackFarTiles(long.buffer)), 'trailing words throw')
  }

  console.log('\nstaleness key')
  {
    const raw = hm.toRaw()
    const k0 = farTilesKey(doc, RELIEF_SHIPPED, raw)
    check(k0 === farTilesKey(JSON.parse(JSON.stringify(doc)), RELIEF_SHIPPED, raw), 'the same inputs give the same key')
    const doc2 = JSON.parse(JSON.stringify(doc))
    doc2.snow.base += 1
    check(farTilesKey(doc2, RELIEF_SHIPPED, raw) !== k0, 'a document change changes the key')
    const knob = RELIEF_KNOBS[0].key
    check(farTilesKey(doc, { ...RELIEF_SHIPPED, [knob]: RELIEF_SHIPPED[knob] + 0.5 }, raw) !== k0, 'a relief change changes the key', knob)
    const data = raw.data.slice()
    data[data.length >> 1] += 1
    check(farTilesKey(doc, RELIEF_SHIPPED, { ...raw, data }) !== k0, 'one heightmap texel changes the key')
  }

  console.log('\nTIN chunk')
  {
    const cam = { x: 0, y: 40, z: 0 }
    let sized = 0, up = 0, exact = 0, onLattice = 0, worstGap = 0, near = 0
    for (const { node: n, T, inserts, maxError } of baked.values()) {
      const r = buildChunkV2(field, layers, { ox: n.x, oz: n.z, size: n.size, res: CHUNK_RES, cam, tin: inserts })
      if (r.positions.length === CHUNK_VERTS * 3 && r.indices.length === CHUNK_INDICES && r.tin.tris <= CHUNK_INDICES / 3) sized++
      const P = r.positions, I = r.indices, V = r.tin.verts
      let faceUp = true
      for (let t = 0; t < r.tin.surfTris; t++) {
        const a = I[3 * t] * 3, b = I[3 * t + 1] * 3, c = I[3 * t + 2] * 3
        if ((P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]) <= 0) faceUp = false
      }
      if (faceUp) up++
      const xs = new Float32Array(V), zs = new Float32Array(V), hs = new Float32Array(V)
      for (let i = 0; i < V; i++) [xs[i], hs[i], zs[i]] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]
      const s = new TinSurface(xs, zs, hs, I.slice(0, r.tin.surfTris * 3), r.tin.surfTris, n.size)
      let gap = 0
      for (let i = 0; i < V; i++) gap = Math.max(gap, Math.abs(s.at(xs[i], zs[i]) - hs[i]))
      if (gap === 0) exact++
      // The drawn surface against the lattice the tile was baked from: no worse than the error the bake reported.
      const pitch = n.size / (FAR_N - 1)
      let lat = 0
      for (let j = 0; j < FAR_N; j += 4) for (let k = 0; k < FAR_N; k += 4) lat = Math.max(lat, Math.abs(s.at(k * pitch, j * pitch) - T[j * FAR_N + k]))
      if (lat <= maxError + 0.01) onLattice++
      worstGap = Math.max(worstGap, lat - maxError)
      // Its edge meets the grid chunk beside it within the bake's error.
      const g = buildChunkV2(field, layers, { ox: n.x, oz: n.z, size: n.size, res: CHUNK_RES, cam })
      let edge = 0
      for (let i = 0; i <= CHUNK_RES; i++) edge = Math.max(edge, Math.abs(s.at(0, (i * n.size) / CHUNK_RES) - g.positions[(i * (CHUNK_RES + 1)) * 3 + 1]))
      if (edge <= maxError + 0.01) near++
    }
    const m = baked.size
    check(sized === m, 'a TIN chunk fills exactly one slot', `${sized}/${m}`)
    check(up === m, 'every surface triangle faces up', `${up}/${m}`)
    check(exact === m, 'groundAt (TinSurface.at) returns each vertex height exactly', `${exact}/${m}`)
    check(onLattice === m, 'the drawn TIN is within the baked error of its lattice', `${onLattice}/${m}, worst over ${worstGap.toFixed(3)} m`)
    check(near === m, 'its west edge is within the baked error of the grid chunk', `${near}/${m}`)
    check(buildChunkV2(field, layers, { ox: 0, oz: 0, size: FAR_MIN_SIZE, res: CHUNK_RES, cam }).tin === null, 'a chunk with no tile is the grid')
  }

  console.log('\nwhat an edit marks stale')
  {
    const t = Object.create(TerrainV2.prototype)
    Object.assign(t, { far: null, _farStale: new Set(), farStatus: 'off' })
    t._farMoved(null)
    check(t._farStale.size === 0 && t.farStatus === 'off', 'with no tiles loaded an edit marks nothing')
    t.far = { key: 'k', tiles: new Map() }
    const leaf = nodes.find((n) => n.depth === FAR_DEPTH && n.ix === 9 && n.iz === 21)
    t._farMoved({ minX: leaf.x + 10, maxX: leaf.x + 20, minZ: leaf.z + 10, maxZ: leaf.z + 20 })
    const want = nodes.filter((n) => leaf.x >= n.x && leaf.x < n.x + n.size && leaf.z >= n.z && leaf.z < n.z + n.size).map((n) => n.key)
    check(t._farStale.size === FAR_DEPTH + 1 && want.every((k) => t._farStale.has(k)), 'an edit inside one tile marks it and its ancestors', `${t._farStale.size}`)
    check(t.farStatus === `${FAR_DEPTH + 1} stale, save to rebake`, 'the panel says how many are stale', t.farStatus)
    t._farMoved(null)
    check(t._farStale.size === nodes.length, 'a whole-world change marks every tile')
  }

  console.log('\na load that fails')
  {
    const t = Object.create(TerrainV2.prototype)
    Object.assign(t, { tiles: null, far: null, _farStale: new Set(), farStatus: 'off' })
    const realFetch = globalThis.fetch
    globalThis.fetch = async () => new Response('the bake threw', { status: 500 })
    let thrown = null
    try {
      await t.loadFarTiles('world/far-tiles.bin', new Uint8Array(0))
    } catch (e) {
      thrown = e
    } finally {
      globalThis.fetch = realFetch
    }
    check(thrown !== null && thrown.message.includes('the bake threw'), 'it rejects with the server\'s answer', thrown?.message)
    check(t.farStatus === 'failed, see console' && t.far === null, 'the panel says it failed and no tiles are used', t.farStatus)
  }

  console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`}\n`)
  if (failures > 0) throw new Error(`check-v2-far-tiles: ${failures} check(s) failed`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((e) => {
    console.error(e.message)
    process.exit(1)
  })
}
