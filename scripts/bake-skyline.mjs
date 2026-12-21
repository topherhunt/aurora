// Bakes what the water of the overworld and of the leafkin villages reflects (src/v2/skyline-file.js, design/11-water.md) and writes it as world/skyline.bin: for a grid of probes over every sheet of water, how high the ground and everything standing on it (lib/skyline-things.mjs) rise along each compass direction, their colour, and how far off they are. vite.config.js runs it for `npm run build` and for the dev server.
//
//   node scripts/bake-skyline.mjs <out.bin>
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { smoothstep } from '../src/sim/mathx.js'
import { FOREST_TINT, FOREST_TINT_NEAR, FOREST_TINT_FAR, PLAIN_GRASS_TONE } from '../src/terrain/terrain-material.js'
import { SEED } from '../src/v2/config.js'
import { BiomeField } from '../src/v2/layers/biome.js'
import { forestKeepAt } from '../src/v2/layers/forest.js'
import { Layers } from '../src/v2/layers/layers.js'
import { lakeBox, lakeLevelOf } from '../src/v2/layers/water-bodies.js'
import { villageBiome } from '../src/v2/rooms/village.js'
import { FAR_REACH, NEAR, diamondDir, diamondOf, gridTransform, packSkyline, sheetKey } from '../src/v2/skyline-file.js'
import { shade } from '../src/v2/terrain/chunk-mesh-v2.js'
import { islandHeight } from '../src/v4/world.js'
import { openShipped, planShipped } from './lib/island.mjs'
import { STRIDE, overworldThings, villageGround, villageThings } from './lib/skyline-things.mjs'

// `sea`: half the side of the square its probes fill; past it the last one stands in.
const LAYERS = {
  near: { az: 128, lake: 15, sea: 80, seaHalf: 1900, from: 4, to: NEAR, grow: 1.045 },
  far: { az: 512, lake: 30, sea: 100, seaHalf: 2600, from: NEAR, to: FAR_REACH, grow: 1.03 },
}
const EYE = 0.2 // m over the water a probe looks from
// The far layer marches the ground off a grid of heights and colours this many metres apart, over the land and its shallows.
const GROUND = { x0: -1760, z0: -1640, pitch: 4, nx: 888, nz: 840 }
const VILLAGE = 9 // m between the probes over a village's pond and streams
const BUCKET = 100
const SNOW = { half: 1750, n: 64 }

const stepsOf = ({ from, to, grow }) => { const out = []; for (let r = from; r < to; r *= grow) out.push(r); return out }

/** Things sorted into BUCKET squares from (x0, z0): `starts` holds where each square's run begins and `reaches` how far off its furthest-drawn thing is seen, [far, near]. */
function bucketed(at, x0, z0, bx, bz) {
  const n = at.length / STRIDE, side = (v, lo, most) => Math.max(0, Math.min(most - 1, Math.floor((v - lo) / BUCKET)))
  const keys = Uint32Array.from({ length: n }, (_, i) => side(at[i * STRIDE + 1], z0, bz) * bx + side(at[i * STRIDE], x0, bx))
  const order = Uint32Array.from(keys, (_, i) => i).sort((a, b) => keys[a] - keys[b] || a - b)
  const shared = (length) => new Float32Array(new SharedArrayBuffer(length * 4))
  const list = shared(at.length), starts = shared(bx * bz + 1), reaches = shared(bx * bz * 2)
  order.forEach((i, k) => {
    for (let c = 0; c < STRIDE; c++) list[k * STRIDE + c] = at[i * STRIDE + c]
    starts[keys[i] + 1]++
    for (const c of [0, 1]) reaches[keys[i] * 2 + c] = Math.max(reaches[keys[i] * 2 + c], at[i * STRIDE + 9 + c])
  })
  for (let k = 0; k < bx * bz; k++) starts[k + 1] += starts[k]
  return { list, starts, reaches, x0, z0, bx, bz }
}

if (isMainThread) {
  const out = process.argv[2]
  if (!out) throw new Error('usage: node scripts/bake-skyline.mjs <out.bin>')
  const t0 = performance.now()
  const shipped = await planShipped(), { layers, field } = shipped, level = lakeLevelOf(layers)
  const { at, villages, counts } = overworldThings(shipped, [GROUND.x0, GROUND.z0], [-GROUND.x0, -GROUND.z0])
  const things = bucketed(at, GROUND.x0, GROUND.z0, Math.ceil((-2 * GROUND.x0) / BUCKET), Math.ceil((-2 * GROUND.z0) / BUCKET))
  const thingsAt = performance.now()

  const ground = new Float32Array(new SharedArrayBuffer(GROUND.nx * GROUND.nz * 16))
  const threads = Math.max(1, Math.min(8, availableParallelism() - 1))
  const workers = Array.from({ length: threads }, () => new Worker(new URL(import.meta.url), { workerData: { doc: layers.serialize(), ground, things } }))
  /** Hands `list` out a job at a time; their answers, in its order. */
  const run = (list) => {
    let next = 0
    const answers = []
    return Promise.all(workers.map((w) => new Promise((ok, fail) => {
      let doing = -1
      const feed = () => { if (next < list.length) w.postMessage(list[(doing = next++)]); else { w.off('message', take); w.off('error', fail); ok() } }
      const take = (answer) => { answers[doing] = answer; feed() }
      w.on('message', take)
      w.on('error', fail)
      feed()
    }))).then(() => answers)
  }
  // Each village is baked whole by one worker; the far layer's ground is laid beside them.
  const rows = []
  for (let j = 0; j < GROUND.nz; j += 20) rows.push({ rows: [j, Math.min(GROUND.nz, j + 20)] })
  const rooms = (await run([...villages.map((village) => ({ village })), ...rows])).slice(0, villages.length)

  // --- the probes: a grid over each sheet, and which of them float ---
  const lakes = [...layers.lakes.lakes.values()], jobs = []
  const volumes = {}
  for (const [name, L] of Object.entries(LAYERS)) {
    const grids = lakes.map((lake) => {
      const sea = lake.rx > 4000, b = sea ? { minX: -L.seaHalf, maxX: L.seaHalf, minZ: -L.seaHalf, maxZ: L.seaHalf } : lakeBox(lake), space = sea ? L.sea : L.lake
      return { lake, sea, x0: b.minX, x1: b.maxX, z0: b.minZ, z1: b.maxZ, nx: Math.ceil((b.maxX - b.minX) / space) + 1, nz: Math.ceil((b.maxZ - b.minZ) / space) + 1 }
    })
    // A village's near probes, and the one far probe that holds the stone all round it.
    const roomGrids = rooms.map((r) => ({ lake: { id: r.village }, ...r.box, wet: r.wet, ...(name === 'near' ? { nx: r.nx, nz: r.nz } : { nx: 1, nz: 1, wet: [[0, 0]] }) }))
    const { W, H } = pack([...grids, ...roomGrids])
    const data = new Uint8Array(new SharedArrayBuffer(W * H * L.az * 4))
    volumes[name] = { W, H, D: L.az, grids: [...grids, ...roomGrids], data }
    roomGrids.forEach((g, k) => {
      const texels = rooms[k][name]
      for (let a = 0; a < L.az; a++) for (let j = 0; j < g.nz; j++) {
        const from = ((a % (texels.length / (g.nx * g.nz * 4))) * g.nz + j) * g.nx * 4
        data.set(texels.subarray(from, from + g.nx * 4), ((a * H + g.v0 + j) * W + g.u0) * 4)
      }
    })
    for (const g of grids) {
      const wetAt = (x, z) => level(x, z) === g.lake.y && field.heightAt(x, z) < g.lake.y
      g.wet = []
      for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
        const x = g.x0 + ((g.x1 - g.x0) * i) / (g.nx - 1), z = g.z0 + ((g.z1 - g.z0) * j) / (g.nz - 1)
        if (wetAt(x, z)) g.wet.push([i, j, x, z])
      }
      // A pond that slips between the probes gets one, at its deepest.
      if (!g.wet.length) {
        let low = Infinity, at = null
        for (let z = g.z0; z <= g.z1; z += 2) for (let x = g.x0; x <= g.x1; x += 2) { const h = field.heightAt(x, z); if (h < low && wetAt(x, z)) { low = h; at = [x, z] } }
        if (!at) throw new Error(`bake-skyline: lake ${g.lake.id} has no water to stand a probe on`)
        g.wet.push([Math.round(((at[0] - g.x0) / (g.x1 - g.x0)) * (g.nx - 1)), Math.round(((at[1] - g.z0) / (g.z1 - g.z0)) * (g.nz - 1)), ...at])
      }
      for (let k = 0; k < g.wet.length; k += 12) jobs.push({ layer: name, W, H, data, probes: g.wet.slice(k, k + 12).map(([i, j, x, z]) => [g.u0 + i, g.v0 + j, x, g.lake.y, z]) })
    }
  }

  await run(jobs)
  await Promise.all(workers.map((w) => w.terminate()))

  // A probe on dry land takes its nearest floating neighbour, so the shore never blends toward a view from inside the bank.
  for (const { W, H, D, grids, data } of Object.values(volumes)) {
    for (const g of grids) {
      const wet = new Set(g.wet.map(([i, j]) => j * g.nx + i))
      for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
        if (wet.has(j * g.nx + i)) continue
        let best = null, bd = Infinity
        for (const p of g.wet) { const d = (p[0] - i) ** 2 + (p[1] - j) ** 2; if (d < bd) { bd = d; best = p } }
        const from = (g.v0 + best[1]) * W + g.u0 + best[0], to = (g.v0 + j) * W + g.u0 + i
        for (let a = 0; a < D; a++) { const o = a * W * H; data.copyWithin((o + to) * 4, (o + from) * 4, (o + from) * 4 + 4) }
      }
    }
  }

  const lines = Float32Array.from({ length: SNOW.n ** 2 }, (_, k) => layers.snowLineAt(-SNOW.half + ((k % SNOW.n) + 0.5) * ((2 * SNOW.half) / SNOW.n), -SNOW.half + (Math.floor(k / SNOW.n) + 0.5) * ((2 * SNOW.half) / SNOW.n)))
  const lo = Math.floor(Math.min(...lines)), hi = Math.ceil(Math.max(...lines))
  const { near, far } = volumes, size = ({ W, H, D }) => ({ W, H, D })
  const header = {
    near: size(near), far: size(far), snow: { ...SNOW, lo, hi },
    sheets: Object.fromEntries(lakes.map((lake, i) => [lake.id, { key: sheetKey(lake), sea: near.grids[i].sea, near: gridTransform(near.grids[i], near.W, near.H), far: gridTransform(far.grids[i], far.W, far.H) }])),
    villages: Object.fromEntries(rooms.map((r, i) => [r.village, { key: r.key, near: gridTransform(near.grids[lakes.length + i], near.W, near.H), far: gridTransform(far.grids[lakes.length + i], far.W, far.H) }])),
  }
  const bytes = await packSkyline(header, new Uint8Array(near.data), new Uint8Array(far.data), Uint8Array.from(lines, (v) => Math.round(((v - lo) / (hi - lo)) * 255)))
  writeFileSync(out, bytes)
  const say = (v) => `${v.W}x${v.H}x${v.D}, ${(v.data.length / 2 ** 20).toFixed(1)} MB, ${v.grids.reduce((s, g) => s + g.wet.length, 0)} probes afloat`
  console.log(`[bake-skyline] ${(bytes.length / 2 ** 20).toFixed(1)} MB in ${((performance.now() - t0) / 1000).toFixed(1)} s on ${threads} threads -> ${out}\n  near ${say(near)}\n  far ${say(far)}\n  ${Object.entries(counts).map(([name, n]) => `${n} ${name}`).join(', ')} (${((thingsAt - t0) / 1000).toFixed(1)} s), ${rooms.length} villages, snow line ${lo} to ${hi} m`)
} else {
  const { doc, ground, things } = workerData
  const layers = Layers.deserialize(doc), field = islandHeight(await openShipped(), layers)
  const ISLAND = { layers, field, heightAt: (x, z) => field.heightAt(x, z), biome: new BiomeField({ seed: SEED, ground: field }), things }
  const GREEN = [0.45, 0.92, 0.45], SNOW_ALBEDO = 0.65

  /** The ground's drawn colour at (x, z): terrain-material.js's plain ground. `bare` leaves out its snow and `trees` (0..1) lays on the forest's far tint. */
  const albedoAt = ({ layers, field, biome }, x, z, h, bare, tint, out) => {
    const tan = Math.hypot(field.heightAt(x + 2, z, 4) - field.heightAt(x - 2, z, 4), field.heightAt(x, z + 2, 4) - field.heightAt(x, z - 2, 4)) / 4
    const line = field.snowLineAt(x, z)
    shade(h, 1 / Math.hypot(tan, 1), bare ? 1e6 : line, layers.snow.band, layers.dirtAt(x, z), layers.shoreAt(x, z, h), field.bands.altLo, field.bands.altSpan, x, z, out, 0)
    const green = smoothstep(0.004, 0.03, out[1] - Math.max(out[0], out[2])) * PLAIN_GRASS_TONE, snow = smoothstep(0.3, 0.6, out[2])
    const forest = tint * forestKeepAt(h, tan, h - line, biome, x, z)
    for (let k = 0; k < 3; k++) {
      const v = out[k] * (1 + (GREEN[k] - 1) * green) * (1 + (SNOW_ALBEDO - 1) * snow)
      out[k] = v + (FOREST_TINT[k] - v) * forest
    }
  }

  const { x0, z0, pitch, nx, nz } = GROUND
  /** The gridded ground's height at (x, z); under the sea off its edge. */
  const roughAt = (x, z) => {
    const fx = (x - x0) / pitch, fz = (z - z0) / pitch, i = Math.floor(fx), j = Math.floor(fz)
    if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return -100
    const u = fx - i, v = fz - j, o = (j * nx + i) * 4, p = o + nx * 4
    return (ground[o] * (1 - u) + ground[o + 4] * u) * (1 - v) + (ground[p] * (1 - u) + ground[p + 4] * u) * v
  }

  const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)))
  const setups = Object.fromEntries(Object.entries(LAYERS).map(([name, L]) => {
    const steps = stepsOf(L)
    return [name, { ...L, far: name === 'far', steps, dirs: Array.from({ length: L.az }, (_, a) => diamondDir((a + 0.5) / L.az)), top: new Float64Array(L.az), dist: new Float64Array(L.az), sum: new Float64Array(L.az * 4) }]
  }))
  const c = [0, 0, 0]
  let order = new Float64Array(4096)

  /** One probe afloat at (x, y, z) in `world`, into texel (i, j) of the W x H volume `data`. */
  function probe({ az, from, to, grow, far, steps, dirs, top, dist, sum }, world, data, W, H, [i, j, x, y, z]) {
    const eye = y + EYE
    top.fill(0)
    dist.fill(0)
    sum.fill(0)
    const { list, starts, reaches, bx, bz } = world.things, which = far ? 0 : 1, least = far ? from : 2
    // The things in view, nearest first: each number holds the distance in centimetres over the row.
    let n = 0
    for (let b = 0; b < bx * bz; b++) {
      const u = world.things.x0 + (b % bx) * BUCKET, v = world.things.z0 + Math.floor(b / bx) * BUCKET
      if (Math.hypot(Math.max(u - x, 0, x - u - BUCKET), Math.max(v - z, 0, z - v - BUCKET)) > Math.min(reaches[b * 2 + which], to)) continue
      for (let k = starts[b]; k < starts[b + 1]; k++) {
        const r = Math.hypot(list[k * STRIDE] - x, list[k * STRIDE + 1] - z)
        if (r < least || r > to || r >= list[k * STRIDE + 9 + which]) continue
        if (n === order.length) { const more = new Float64Array(n * 2); more.set(order); order = more }
        order[n++] = Math.round(r * 100) * 2 ** 20 + k
      }
    }
    order.subarray(0, n).sort()

    // What a direction holds is the mean of all it passes on the way out, each weighted by the slice of view it shows over what stands before it.
    const rise = (a, e, r, g, b, d) => {
      const w = e - top[a]
      top[a] = e
      dist[a] += d * w
      sum[a * 4] += r * w
      sum[a * 4 + 1] += g * w
      sum[a * 4 + 2] += b * w
      sum[a * 4 + 3] += w
    }
    const splat = (o) => {
      const ex = list[o] - x, ez = list[o + 1] - z, r = Math.hypot(ex, ez), half = list[o + 3], base = list[o + 2] - eye, tall = list[o + 4], spike = list[o + 5]
      const mid = diamondOf(ex, ez) * az - 0.5, w = Math.ceil((half / r) * az * 0.25) + 1
      // At least a direction's own width, or a far tree falls between two of them and vanishes.
      const cover = Math.max(half, (r * 2.6) / az)
      for (let k = Math.floor(mid) - w; k <= Math.ceil(mid) + w; k++) {
        const a = ((k % az) + az) % az, side = Math.abs(ex * dirs[a][1] - ez * dirs[a][0])
        if (side > cover || ex * dirs[a][0] + ez * dirs[a][1] < 0) continue
        const e = (base + tall * (1 - spike * (side / cover))) / r
        if (e > top[a]) rise(a, e, list[o + 6], list[o + 7], list[o + 8], r)
      }
    }
    let next = 0
    for (let s = 0; s <= steps.length; s++) {
      const r = s < steps.length ? steps[s] : Infinity
      for (; next < n && order[next] < r * 100 * 2 ** 20; next++) splat((order[next] % 2 ** 20) * STRIDE)
      if (r === Infinity) break
      for (let a = 0; a < az; a++) {
        const px = x + dirs[a][0] * r, pz = z + dirs[a][1] * r
        const h = far ? roughAt(px, pz) : world.heightAt(px, pz), e = (h - eye) / r
        if (e <= top[a]) continue
        if (far) {
          const o = (Math.round((pz - z0) / pitch) * nx + Math.round((px - x0) / pitch)) * 4
          rise(a, e, ground[o + 1], ground[o + 2], ground[o + 3], r)
        } else {
          albedoAt(world, px, pz, h, false, smoothstep(FOREST_TINT_NEAR, FOREST_TINT_FAR, r), c)
          rise(a, e, ...c, r)
        }
      }
    }
    for (let a = 0; a < az; a++) {
      const o = ((a * H + j) * W + i) * 4, n = sum[a * 4 + 3]
      const [r, g, b] = n ? [sum[a * 4] / n, sum[a * 4 + 1] / n, sum[a * 4 + 2] / n] : FOREST_TINT
      data[o] = byte(Math.sqrt(r))
      data[o + 1] = byte(Math.sqrt(g))
      data[o + 2] = byte(Math.sqrt(far ? (n ? dist[a] / n : to) / FAR_REACH : b))
      data[o + 3] = byte(Math.sqrt(top[a] / Math.hypot(1, top[a])))
    }
  }

  /** A leafkin village's sheet: a probe on the water nearest each point of a grid over its pond and streams, and the stone round it all as the far layer's every direction. */
  function village(key) {
    const g = villageGround(key), { layers, field, room, heightAt } = g, { at, stone, away } = villageThings(key, g), { r } = room.ground.bounds
    const world = { layers, field, heightAt, biome: villageBiome(SEED, room.clearing, layers.paths), things: bucketed(at, -r, -r, 1, 1) }
    const lakes = [...layers.lakes.lakes.values()], afloat = []
    if (lakes.length !== 1) throw new Error(`bake-skyline: ${key} has ${lakes.length} ponds`)
    for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) { const y = layers.waterLevelAt(x, z); if (y !== null && heightAt(x, z) > -100 && heightAt(x, z) < y) afloat.push([x, y, z]) }
    const span = (c) => afloat.reduce(([lo, hi], p) => [Math.min(lo, p[c]), Math.max(hi, p[c])], [Infinity, -Infinity])
    const [x0, x1] = span(0), [z0, z1] = span(2), nx = Math.ceil((x1 - x0) / VILLAGE) + 1, nz = Math.ceil((z1 - z0) / VILLAGE) + 1
    const near = new Uint8Array(nx * nz * LAYERS.near.az * 4), wet = []
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const gx = x0 + ((x1 - x0) * i) / (nx - 1), gz = z0 + ((z1 - z0) * j) / (nz - 1), off = (p) => Math.hypot(p[0] - gx, p[2] - gz)
      const best = afloat.reduce((a, b) => (off(b) < off(a) ? b : a))
      if (off(best) > VILLAGE * 0.7) continue
      wet.push([i, j])
      probe(setups.near, world, near, nx, nz, [i, j, ...best])
    }
    return { village: key, key: sheetKey(lakes[0]), box: { x0, x1, z0, z1 }, nx, nz, wet, near, far: Uint8Array.of(byte(Math.sqrt(stone[0])), byte(Math.sqrt(stone[1])), byte(Math.sqrt(away / FAR_REACH)), 255) }
  }

  parentPort.on('message', (job) => {
    let answer = null
    if (job.rows) {
      for (let j = job.rows[0]; j < job.rows[1]; j++) for (let i = 0; i < nx; i++) {
        const o = (j * nx + i) * 4, x = x0 + i * pitch, z = z0 + j * pitch, h = field.heightAt(x, z, pitch)
        ground[o] = h
        if (h < 0) continue
        albedoAt(ISLAND, x, z, h, true, 1, c)
        ground.set(c, o + 1)
      }
    } else if (job.village) answer = village(job.village)
    else for (const p of job.probes) probe(setups[job.layer], ISLAND, job.data, job.W, job.H, p)
    parentPort.postMessage(answer)
  })
}

/** Lays the grids out on shelves, tallest first, at the width that wastes least: sets each one's `u0`, `v0` and returns the sheet's size. */
function pack(grids) {
  const tall = [...grids].sort((a, b) => b.nz - a.nz || b.nx - a.nx || (a.lake.id < b.lake.id ? -1 : 1))
  const lay = (W) => {
    let u = 0, v = 0, shelf = 0
    const at = tall.map((g) => {
      if (u + g.nx > W) { u = 0; v += shelf; shelf = 0 }
      shelf ||= g.nz
      return [(u += g.nx) - g.nx, v]
    })
    return { W, H: v + shelf, at }
  }
  let best = null
  for (let W = Math.max(...grids.map((g) => g.nx)); W <= 512; W++) { const l = lay(W); if (l.H <= 512 && (!best || l.W * l.H < best.W * best.H)) best = l }
  if (!best) throw new Error('bake-skyline: the probes do not fit a 512 x 512 sheet')
  tall.forEach((g, i) => { [g.u0, g.v0] = best.at[i] })
  return best
}
