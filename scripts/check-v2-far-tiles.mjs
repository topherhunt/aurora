// Gate for the baked far tiles (src/v2/terrain/tin.js, design/18 "Far tiles are baked"): the tile set, bake/replay determinism, the file format, the staleness key, the TIN chunk the mesher draws from a tile, its restipple, and which tiles an edit marks stale.
//
//   node scripts/check-v2-far-tiles.mjs
//
// The field is the shipped island without its towns and roads: this gate checks the mechanics, not the shipped file. The worker round trip and the GPU are not covered.

import { CHUNK_INDICES, CHUNK_RES, CHUNK_VERTS, WORLD_HALF, WORLD_SIZE } from '../src/v2/config.js'
import { RELIEF_KNOBS } from '../src/v2/height/relief.js'
import { buildChunkV2, restippleTin } from '../src/v2/terrain/chunk-mesh-v2.js'
import { FAR_DEPTH, FAR_MIN_SIZE, FAR_N, FAR_WIDE, FINE_HALF, bakeTile, farNodes, farTilesKey, latticeOf, packFarTiles, packPoints, replayTile, unpackFarTiles, unpackPoints } from '../src/v2/terrain/tin.js'
import { TerrainV2 } from '../src/v2/terrain/terrain-v2.js'
import { EYE_HALF_ANGLE, inCone } from '../src/v2/terrain/quadtree-v2.js'
import { HALF } from '../src/v4/grid.js'
import { ISLAND_RELIEF } from '../src/v4/world.js'
import { openShipped } from './lib/island.mjs'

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
    check(new Set(nodes.map((n) => n.key)).size === nodes.length, 'tile keys are unique')
    const covers = (d, half) => {
      const at = nodes.filter((n) => n.depth === d)
      return at.every((n) => n.x >= -half && n.z >= -half && n.x + n.size <= half && n.z + n.size <= half) && at.reduce((a, n) => a + n.size * n.size, 0) === (2 * half) ** 2
    }
    check(Array.from({ length: FAR_WIDE + 1 }, (_, d) => covers(d, WORLD_HALF)).every(Boolean), 'every depth to FAR_WIDE covers the world')
    check(Array.from({ length: FAR_DEPTH - FAR_WIDE }, (_, d) => covers(FAR_WIDE + 1 + d, FINE_HALF)).every(Boolean) && FINE_HALF === HALF, 'every finer depth covers the island\'s window and no more')
    check(nodes.at(-1).size === FAR_MIN_SIZE && FAR_MIN_SIZE === WORLD_SIZE / 2 ** FAR_DEPTH, 'the finest tiles are FAR_MIN_SIZE')
    check(nodes.every((n) => n.x === -WORLD_HALF + n.ix * n.size && n.z === -WORLD_HALF + n.iz * n.size), 'tile origins follow the quadtree')
  }

  const { heightmap: hm, layers, field } = await openShipped()
  const doc = layers.serialize()
  // Two land tiles a depth, spread over it.
  const picks = []
  for (let d = 3; d <= FAR_DEPTH; d++) {
    const land = nodes.filter((n) => n.depth === d && field.heightAt(n.x + n.size / 2, n.z + n.size / 2) > 5)
    picks.push(land[Math.floor(land.length * 0.37)], land[Math.floor(land.length * 0.71)])
  }

  console.log('\nbake and replay')
  const baked = new Map()
  {
    // The triangles as lattice points, in an order of their own: the two number their vertices differently.
    const trianglesOf = (t) => {
      const out = []
      for (let e = 0; e < t.V.length; e += 3) {
        const p = [0, 1, 2].map((k) => t.py[t.V[e + k]] * t.n + t.px[t.V[e + k]])
        const m = p.indexOf(Math.min(...p))
        out.push(`${p[m]},${p[(m + 1) % 3]},${p[(m + 2) % 3]}`)
      }
      return out.sort().join(' ')
    }
    let replayed = 0, worst = 0
    for (const n of picks) {
      const side = latticeOf(n.size), pitch = n.size / (side - 1)
      const T = new Float64Array(side * side)
      for (let j = 0; j < side; j++) for (let k = 0; k < side; k++) T[j * side + k] = field.heightAt(n.x + k * pitch, n.z + j * pitch, pitch)
      const b = bakeTile(T, side)
      if (trianglesOf(replayTile(b.points, side)) === trianglesOf(b.tin)) replayed++
      baked.set(n.key, { node: n, T, ...b })
      worst = Math.max(worst, b.maxError)
    }
    check(replayed === picks.length, 'the points alone triangulate to the baked triangles', `${replayed}/${picks.length}`)
    const odd = [0, 1, 255, 256, 511, 767, 5000, FAR_N * FAR_N - 1]
    check(unpackPoints(packPoints(odd)).join() === odd.join(), 'points round-trip across every gap length', `${packPoints(odd).length} bytes for ${odd.length}`)
    check(throws(() => packPoints([5, 5])), 'points out of order throw')
    check(Number.isFinite(worst) && worst >= 0, 'bakeTile reports its error left', `${worst.toFixed(2)} m worst`)
  }

  console.log('\nfile')
  {
    const tiles = nodes.map((n) => (baked.has(n.key) ? baked.get(n.key).points : new Uint8Array(0)))
    const bytes = packFarTiles('k123', tiles)
    const back = unpackFarTiles(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
    check(back.key === 'k123', 'the key round-trips')
    check(nodes.every((n, i) => (tiles[i].length === 0 ? back.tileOf(n) === null : back.tileOf(n).join() === tiles[i].join())), 'every tile round-trips under its node, an empty one as null')
    const below = 2 ** (FAR_DEPTH + 1)
    check(back.tileOf({ depth: FAR_DEPTH + 1, ix: below / 2, iz: below / 2 }) === null && back.tileOf({ depth: FAR_DEPTH, ix: 0, iz: 0 }) === null, 'a node finer than the tiles, or outside the window, has none')
    const bad = new Uint8Array(bytes)
    bad[0] ^= 1
    check(throws(() => unpackFarTiles(bad.buffer)), 'a wrong magic throws')
    check(throws(() => unpackFarTiles(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength - 4))), 'a truncated file throws')
    const long = new Uint8Array(bytes.byteLength + 1)
    long.set(bytes)
    check(throws(() => unpackFarTiles(long.buffer)), 'trailing bytes throw')
  }

  console.log('\nstaleness key')
  {
    const raw = hm.toRaw()
    const k0 = farTilesKey(doc, ISLAND_RELIEF, raw)
    check(k0 === farTilesKey(JSON.parse(JSON.stringify(doc)), ISLAND_RELIEF, raw), 'the same inputs give the same key')
    const doc2 = JSON.parse(JSON.stringify(doc))
    doc2.snow.base += 1
    check(farTilesKey(doc2, ISLAND_RELIEF, raw) !== k0, 'a document change changes the key')
    const knob = RELIEF_KNOBS[0].key
    check(farTilesKey(doc, { ...ISLAND_RELIEF, [knob]: ISLAND_RELIEF[knob] + 0.5 }, raw) !== k0, 'a relief change changes the key', knob)
    const data = raw.data.slice()
    data[data.length >> 1] += 1
    check(farTilesKey(doc, ISLAND_RELIEF, { ...raw, data }) !== k0, 'one heightmap texel changes the key')
  }

  console.log('\nTIN chunk')
  {
    const cam = { x: 0, y: 40, z: 0 }
    let sized = 0, up = 0, exact = 0, onLattice = 0, worstGap = 0, near = 0, stippled = 0
    for (const { node: n, T, points, maxError } of baked.values()) {
      const r = buildChunkV2(field, layers, { ox: n.x, oz: n.z, size: n.size, res: CHUNK_RES, cam, tin: points })
      if (r.positions.length === CHUNK_VERTS * 3 && r.indices.length === CHUNK_INDICES && r.tin.tris <= CHUNK_INDICES / 3) sized++
      const P = r.positions, s = r.tin.surface, I = s.idx, V = s.xs.length
      let faceUp = I.every((v, k) => v === r.indices[k])
      for (let t = 0; t < I.length / 3; t++) {
        const a = I[3 * t] * 3, b = I[3 * t + 1] * 3, c = I[3 * t + 2] * 3
        if ((P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]) <= 0) faceUp = false
      }
      if (faceUp) up++
      let gap = 0
      for (let i = 0; i < V; i++) gap = Math.max(gap, Math.abs(s.at(P[i * 3], P[i * 3 + 2]) - P[i * 3 + 1]))
      if (gap === 0) exact++
      // The drawn surface against the lattice the tile was baked from: no worse than the error the bake reported.
      const side = latticeOf(n.size), pitch = n.size / (side - 1)
      let lat = 0
      for (let j = 0; j < side; j += 4) for (let k = 0; k < side; k += 4) lat = Math.max(lat, Math.abs(s.at(k * pitch, j * pitch) - T[j * side + k]))
      if (lat <= maxError + 0.01) onLattice++
      worstGap = Math.max(worstGap, lat - maxError)
      // Its edge meets the grid chunk beside it within the bake's error.
      const g = buildChunkV2(field, layers, { ox: n.x, oz: n.z, size: n.size, res: CHUNK_RES, cam })
      let edge = 0
      for (let i = 0; i <= CHUNK_RES; i++) edge = Math.max(edge, Math.abs(s.at(0, (i * n.size) / CHUNK_RES) - g.positions[(i * (CHUNK_RES + 1)) * 3 + 1]))
      if (edge <= maxError + Math.max(0.01, g.skirtDepth)) near++
      const feet = { x: n.x + n.size / 2, y: s.at(n.size / 2, n.size / 2) + 1.6, z: n.z + n.size / 2 }
      const fresh = buildChunkV2(field, layers, { ox: n.x, oz: n.z, size: n.size, res: CHUNK_RES, cam: feet, tin: points })
      const span = r.stipple.slice()
      restippleTin(span, s, r.tin.rim, r.stipFloor, n.x, n.z, feet)
      const drawn = (V + r.tin.rim.length) * 4
      if (span.subarray(0, drawn).every((v, k) => v === fresh.stipple[k]) && r.stipple.subarray(0, drawn).some((v, k) => v !== span[k])) stippled++
    }
    const m = baked.size
    check(sized === m, 'a TIN chunk fills exactly one slot', `${sized}/${m}`)
    check(up === m, 'every surface triangle faces up', `${up}/${m}`)
    check(exact === m, 'groundAt (TinSurface.at) returns each vertex height exactly', `${exact}/${m}`)
    check(onLattice === m, 'the drawn TIN is within the baked error of its lattice', `${onLattice}/${m}, worst over ${worstGap.toFixed(3)} m`)
    check(near === m, 'its west edge meets the grid chunk within the baked error and a skirt', `${near}/${m}`)
    check(stippled === m, 'restippleTin from its middle matches a fresh build from there, skirts included', `${stippled}/${m}`)
    check(buildChunkV2(field, layers, { ox: 0, oz: 0, size: 16, res: CHUNK_RES, cam }).tin === null, 'a chunk with no tile is the grid')
  }

  console.log('\nwhat a change marks stale')
  {
    const t = Object.create(TerrainV2.prototype)
    Object.assign(t, { far: null, _farStale: [], farStatus: 'off' })
    t._farMoved(null)
    check(t._farStale.length === 0 && t.farStatus === 'off', 'with no tiles loaded a change marks nothing')
    t.far = { key: 'k', tileOf: (n) => n.key }
    const stale = () => nodes.filter((n) => t._tileOf(n) === null)
    check(stale().length === 0, 'until a change every tile is drawn')
    const leaf = nodes.find((n) => n.depth === FAR_DEPTH)
    t._farMoved({ minX: leaf.x + 4, maxX: leaf.x + 8, minZ: leaf.z + 4, maxZ: leaf.z + 8 })
    const want = nodes.filter((n) => leaf.x >= n.x && leaf.x < n.x + n.size && leaf.z >= n.z && leaf.z < n.z + n.size)
    check(want.length === FAR_DEPTH + 1 && stale().map((n) => n.key).join() === want.map((n) => n.key).join(), 'a change inside one tile turns it and its ancestors to grid', `${stale().length}`)
    check(t.farStatus === 'stale', 'and farStatus says so', t.farStatus)
    t._farMoved(null)
    check(stale().length === nodes.length, 'a whole-world change turns every tile to grid')
  }

  console.log('\nthe visible set')
  {
    // A camera walked and turned about a field of chunks, through update()'s own gate: whatever her eye's cone touches must be flagged visible on every frame, and a still head must cost nothing.
    const t = Object.create(TerrainV2.prototype)
    const shown = new Map(), cache = new Map()
    for (let i = -20; i < 20; i++) for (let j = -20; j < 20; j++) {
      const n = { x: i * 64, z: j * 64, size: 64, depth: 9 }, key = `${i},${j}`
      cache.set(key, { node: n, slot: { instanceId: key }, visible: false, tris: 1 })
    }
    Object.assign(t, { cache, _render: new Set(cache.keys()), info: new Map(), cullDeg: (70 * Math.PI) / 180, _sight: null, stats: {}, batch: { setVisibleAt: (id, v) => shown.set(id, v) } })
    let passes = 0, holes = 0
    const frame = (cam) => { t._cam = cam; if (!t._sameSight(cam)) { passes++; t._syncVisibility() } for (const [key, e] of cache) if (!e.visible && inCone(cam, e.node.x, e.node.z, 64, EYE_HALF_ANGLE)) holes++ }
    for (let i = 0; i < 720; i++) frame({ x: i * 0.04, y: 20, z: i * 0.01, yaw: 3 * Math.sin(i / 120) })
    check(holes === 0 && passes < 720, 'walking and turning, no chunk her eyes could see is ever hidden', `${holes} over 720 frames, ${passes} passes`)
    passes = 0
    for (let i = 0; i < 90; i++) frame({ x: 0.05 * Math.sin(i), y: 20, z: 0, yaw: 3.14 + 0.005 * Math.sin(i) })
    check(passes === 1, 'a still head, swaying, is worked out once', `${passes} in 90 frames`)
    t._sight = null
    frame({ x: 0, y: 20, z: 0, yaw: 3.14 })
    check(passes === 2, 'and again when a chunk or the selection changes')
  }

  console.log('\na load that fails')
  {
    const t = Object.create(TerrainV2.prototype)
    Object.assign(t, { tiles: null, far: null, _farStale: [], farStatus: 'off' })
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
    check(t.farStatus === 'failed, see console' && t.far === null, 'farStatus says it failed and no tiles are used', t.farStatus)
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
