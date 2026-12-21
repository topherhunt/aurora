// Bakes what the overworld's water reflects (src/v2/skyline-file.js, design/11-water.md) and writes it as world/skyline.bin: for a grid of probes over every sheet of water, how high the ground, the trees and the buildings rise along each compass direction, their colour, and how far off they are. vite.config.js runs it for `npm run build` and for the dev server.
//
//   node scripts/bake-skyline.mjs <out.bin>
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import THREE from '../src/three-instance.js'
import { smoothstep } from '../src/sim/mathx.js'
import { FOREST_TINT, FOREST_TINT_NEAR, FOREST_TINT_FAR, PLAIN_GRASS_TONE } from '../src/terrain/terrain-material.js'
import { buildTextureArray } from '../src/textures.js'
import { CASTLE, castleLayout } from '../src/v2/castles/layout.js'
import { SEED } from '../src/v2/config.js'
import { BiomeField } from '../src/v2/layers/biome.js'
import { toWorld } from '../src/v2/layers/castles.js'
import { forestKeepAt } from '../src/v2/layers/forest.js'
import { POST_HEIGHT, TOWER } from '../src/v2/layers/labyrinths.js'
import { Layers } from '../src/v2/layers/layers.js'
import { PLANK, SCAFFOLD, levelY } from '../src/v2/layers/scaffold.js'
import { townsOccupyAt } from '../src/v2/layers/towns.js'
import { lakeBox, lakeLevelOf } from '../src/v2/layers/water-bodies.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'
import { TILE, Trees } from '../src/v2/render/trees.js'
import { FAR_REACH, NEAR, diamondDir, diamondOf, gridTransform, packSkyline, sheetKey } from '../src/v2/skyline-file.js'
import { shade } from '../src/v2/terrain/chunk-mesh-v2.js'
import { islandHeight } from '../src/v4/world.js'
import { openShipped, planShipped } from './lib/island.mjs'

// `sea`: half the side of the square its probes fill; past it the last one stands in.
const LAYERS = {
  near: { az: 128, lake: 15, sea: 80, seaHalf: 1900, from: 4, to: NEAR, grow: 1.045 },
  far: { az: 512, lake: 30, sea: 100, seaHalf: 2600, from: NEAR, to: FAR_REACH, grow: 1.03 },
}
const EYE = 0.2 // m over the water a probe looks from
// The far layer marches the ground off a grid of heights and colours this many metres apart, over the land and its shallows.
const GROUND = { x0: -1760, z0: -1640, pitch: 4, nx: 888, nz: 840 }
const SPIRE = { half: 0.26, spike: 0.85 } // a tree's half width over its height, and how far its edges fall from its tip
const TREE_REACH = 1100 // m; past it the ground's own forest tint stands for the trees
const BUILT_REACH = 1500
const BUCKET = 100
const SNOW = { half: 1750, n: 64 }

// Linear albedo, the means of the textures they are built from (public/buildings).
const SLATE = [0.0385, 0.0385, 0.0385], SHAKE = [0.113, 0.086, 0.067], PANTILE = [0.154, 0.042, 0.027], THATCH = [0.185, 0.105, 0.038]
const ROOF = { slate: SLATE, shake: SHAKE, pantile: PANTILE, thatch: THATCH }
const STONE = [0.234, 0.245, 0.244], TIMBER = [0.133, 0.085, 0.046]

const stepsOf = ({ from, to, grow }) => { const out = []; for (let r = from; r < to; r *= grow) out.push(r); return out }

if (isMainThread) {
  const out = process.argv[2]
  if (!out) throw new Error('usage: node scripts/bake-skyline.mjs <out.bin>')
  const t0 = performance.now()
  const { layers, field, world } = await planShipped()
  const biome = new BiomeField({ seed: SEED, ground: field }), level = lakeLevelOf(layers), towns = world.townPlan.towns

  // --- what stands on the ground ---
  // The wood as every client grows it, off the ground the buildings keep; dead wood and boulders, which turn a few trees away, are left out.
  const water = { isSubmerged: (x, z, h) => { const l = level(x, z); return l !== null && h < l } }
  const deadwood = { occupiesAt: (x, z, pad) => townsOccupyAt(towns, x, z, pad) || layers.clefts.occupiesAt(x, z, pad) }
  const wood = new Trees(new THREE.Scene(), field, water, buildTextureArray(), { cards: new LitterCards(12288), seed: SEED, biome, paths: layers.paths, deadwood })
  const flat = []
  for (let tz = Math.floor(GROUND.z0 / TILE); tz * TILE < -GROUND.z0; tz++) for (let tx = Math.floor(GROUND.x0 / TILE); tx * TILE < -GROUND.x0; tx++) wood.pureSpiresInto(tx, tz, flat)
  // Sorted into BUCKET squares: `starts` holds where each one's run of [x, z, ground, height] begins.
  const bx = Math.ceil((-2 * GROUND.x0) / BUCKET), bz = Math.ceil((-2 * GROUND.z0) / BUCKET)
  const bucketOf = (x, z) => Math.floor((z - GROUND.z0) / BUCKET) * bx + Math.floor((x - GROUND.x0) / BUCKET)
  const n = flat.length / 4, order = Uint32Array.from({ length: n }, (_, i) => i), keys = Uint32Array.from(order, (i) => bucketOf(flat[i * 4], flat[i * 4 + 1]))
  order.sort((a, b) => keys[a] - keys[b] || a - b)
  const trees = new Float32Array(new SharedArrayBuffer(n * 16)), starts = new Uint32Array(new SharedArrayBuffer((bx * bz + 1) * 4))
  order.forEach((i, k) => { for (let c = 0; c < 4; c++) trees[k * 4 + c] = flat[i * 4 + c]; starts[keys[i] + 1]++ })
  for (let k = 0; k < bx * bz; k++) starts[k + 1] += starts[k]

  /** [x, z, foot, half width, height, spike, r, g, b] */
  const built = []
  for (const t of towns) {
    for (const { box, y, plan } of t.buildings) {
      const roof = ROOF[plan.roofKind]
      if (!roof) throw new Error(`bake-skyline: no colour for a ${plan.roofKind} roof`)
      built.push([box.x, box.z, y, (box.hx + box.hz) / 2, plan.stats.ridgeY, 0.35, ...roof])
    }
    for (const { kind, box, y } of t.works) if (kind === 'smithy' || kind === 'shed') built.push([box.x, box.z, y, (box.hx + box.hz) / 2, kind === 'smithy' ? 4 : 3, 0.35, ...SHAKE])
  }
  for (const site of world.castlePlan.sites) {
    const lay = castleLayout(site.seed)
    for (const s of lay.sections) {
      const [x, z] = toWorld(site, lay.X(s.x0 + s.w / 2), lay.Z(s.z0 + s.d / 2))
      built.push([x, z, site.y, ((s.w + s.d) / 4) * CASTLE.cell, s.floors * CASTLE.storey + 1.5, 0.05, ...STONE])
    }
  }
  for (const site of world.labyrinthPlan.sites) {
    const { cx, cz, rOuter } = site
    for (let k = 0; k < 16; k++) {
      const x = cx + rOuter * Math.cos((k * Math.PI) / 8), z = cz + rOuter * Math.sin((k * Math.PI) / 8)
      built.push([x, z, field.heightAt(x, z), rOuter * 0.2, POST_HEIGHT, 0.02, ...TIMBER])
    }
    const { towers, scaffold } = biome.labyrinths.mazeOf(site)
    if (scaffold) { const foot = field.heightAt(cx, cz); built.push([cx, cz, foot, (SCAFFOLD.bay * SCAFFOLD.bays) / 2, levelY(scaffold, (x, z) => field.heightAt(x, z), PLANK) - foot, 0.02, ...TIMBER]) }
    for (const { x, z } of towers) built.push([x, z, field.heightAt(x, z), TOWER.half, TOWER.height, 0.02, ...TIMBER])
  }
  for (const b of built) if (!b.every(Number.isFinite)) throw new Error(`bake-skyline: a building of ${b}`)

  // --- the probes: a grid over each sheet, and which of them float ---
  const lakes = [...layers.lakes.lakes.values()], jobs = []
  const volumes = {}
  for (const [name, L] of Object.entries(LAYERS)) {
    const grids = lakes.map((lake) => {
      const sea = lake.rx > 4000, b = sea ? { minX: -L.seaHalf, maxX: L.seaHalf, minZ: -L.seaHalf, maxZ: L.seaHalf } : lakeBox(lake), space = sea ? L.sea : L.lake
      return { lake, sea, x0: b.minX, x1: b.maxX, z0: b.minZ, z1: b.maxZ, nx: Math.ceil((b.maxX - b.minX) / space) + 1, nz: Math.ceil((b.maxZ - b.minZ) / space) + 1 }
    })
    const { W, H } = pack(grids)
    const data = new Uint8Array(new SharedArrayBuffer(W * H * L.az * 4))
    volumes[name] = { W, H, D: L.az, grids, data }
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
      for (let k = 0; k < g.wet.length; k += 12) jobs.push({ layer: name, W, H, y: g.lake.y, probes: g.wet.slice(k, k + 12).map(([i, j, x, z]) => [g.u0 + i, g.v0 + j, x, z]) })
    }
  }

  const ground = new Float32Array(new SharedArrayBuffer(GROUND.nx * GROUND.nz * 16))
  const rows = []
  for (let j = 0; j < GROUND.nz; j += 20) rows.push({ rows: [j, Math.min(GROUND.nz, j + 20)] })
  const threads = Math.max(1, Math.min(8, availableParallelism() - 1))
  const shared = { doc: layers.serialize(), ground, trees, starts, bx, bz, built, near: volumes.near.data, far: volumes.far.data }
  const workers = Array.from({ length: threads }, () => new Worker(new URL(import.meta.url), { workerData: shared }))
  const run = (list) => {
    let next = 0
    return Promise.all(workers.map((w) => new Promise((ok, fail) => {
      const feed = () => { if (next < list.length) w.postMessage(list[next++]); else { w.off('message', feed); w.off('error', fail); ok() } }
      w.on('message', feed)
      w.on('error', fail)
      feed()
    })))
  }
  await run(rows)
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
  }
  const bytes = await packSkyline(header, new Uint8Array(near.data), new Uint8Array(far.data), Uint8Array.from(lines, (v) => Math.round(((v - lo) / (hi - lo)) * 255)))
  writeFileSync(out, bytes)
  const say = (v) => `${v.W}x${v.H}x${v.D}, ${(v.data.length / 2 ** 20).toFixed(1)} MB, ${v.grids.reduce((s, g) => s + g.wet.length, 0)} probes afloat`
  console.log(`[bake-skyline] ${(bytes.length / 2 ** 20).toFixed(1)} MB in ${((performance.now() - t0) / 1000).toFixed(1)} s on ${threads} threads -> ${out}\n  near ${say(near)}\n  far ${say(far)}\n  ${n} trees, ${built.length} built things, snow line ${lo} to ${hi} m`)
} else {
  const { doc, ground, trees, starts, bx, bz, built } = workerData
  const layers = Layers.deserialize(doc), field = islandHeight(await openShipped(), layers), biome = new BiomeField({ seed: SEED, ground: field })
  const { altLo, altSpan } = field.bands, GREEN = [0.45, 0.92, 0.45], SNOW_ALBEDO = 0.65

  /** The ground's drawn colour at (x, z): terrain-material.js's plain ground. `bare` leaves out its snow and `trees` (0..1) lays on the forest's far tint. */
  const albedoAt = (x, z, h, bare, tint, out) => {
    const tan = Math.hypot(field.heightAt(x + 2, z, 4) - field.heightAt(x - 2, z, 4), field.heightAt(x, z + 2, 4) - field.heightAt(x, z - 2, 4)) / 4
    const line = field.snowLineAt(x, z)
    shade(h, 1 / Math.hypot(tan, 1), bare ? 1e6 : line, layers.snow.band, layers.dirtAt(x, z), layers.shoreAt(x, z, h), altLo, altSpan, x, z, out, 0)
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
    return [name, { ...L, far: name === 'far', data: workerData[name], steps, dirs: Array.from({ length: L.az }, (_, a) => diamondDir((a + 0.5) / L.az)), top: new Float64Array(L.az), dist: new Float64Array(L.az), sum: new Float64Array(L.az * 4), ridge: new Float32Array(L.az * (steps.length + 1)) }]
  }))
  const c = [0, 0, 0]

  function probe({ az, from, to, grow, far, data, steps, dirs, top, dist, sum, ridge }, W, H, y, [i, j, x, z]) {
    const eye = y + EYE, S = steps.length + 1
    top.fill(0)
    dist.fill(0)
    sum.fill(0)
    // What a direction holds is the mean of all it passes on the way up, each weighted by the slice of view it fills.
    const add = (a, w, r, g, b, d) => { dist[a] += d * w; sum[a * 4] += r * w; sum[a * 4 + 1] += g * w; sum[a * 4 + 2] += b * w; sum[a * 4 + 3] += w }
    for (let a = 0; a < az; a++) {
      const [dx, dz] = dirs[a]
      for (let s = 0; s < steps.length; s++) {
        const r = steps[s], px = x + dx * r, pz = z + dz * r
        ridge[a * S + s] = top[a]
        const h = far ? roughAt(px, pz) : field.heightAt(px, pz), e = (h - eye) / r
        if (e <= top[a]) continue
        if (far) {
          const o = (Math.round((pz - z0) / pitch) * nx + Math.round((px - x0) / pitch)) * 4
          add(a, e - top[a], ground[o + 1], ground[o + 2], ground[o + 3], r)
        } else {
          albedoAt(px, pz, h, false, smoothstep(FOREST_TINT_NEAR, FOREST_TINT_FAR, r), c)
          add(a, e - top[a], ...c, r)
        }
        top[a] = e
      }
      ridge[a * S + S - 1] = top[a]
    }
    const splat = (tx, tz, ty, half, tall, spike, cr, cg, cb) => {
      const ex = tx - x, ez = tz - z, r = Math.hypot(ex, ez)
      if (r < (far ? from : 2) || r > to) return
      const mid = diamondOf(ex, ez) * az - 0.5, w = Math.ceil((half / r) * az * 0.25) + 1
      // At least a direction's own width, or a far tree falls between two of them and vanishes.
      const cover = Math.max(half, (r * 2.6) / az), s = Math.max(0, Math.floor(Math.log(r / from) / Math.log(grow)))
      for (let k = Math.floor(mid) - w; k <= Math.ceil(mid) + w; k++) {
        const a = ((k % az) + az) % az, side = Math.abs(ex * dirs[a][1] - ez * dirs[a][0])
        if (side > cover || ex * dirs[a][0] + ez * dirs[a][1] < 0) continue
        // Only what clears the ground in front of it is seen.
        const e = (ty + tall * (1 - spike * (side / cover)) - eye) / r, shown = e - ridge[a * S + s]
        if (shown <= 0) continue
        add(a, Math.min(tall / r, shown) * 1.3, cr, cg, cb, r)
        if (e > top[a]) top[a] = e
      }
    }
    const reach = far ? TREE_REACH : to + BUCKET / 2, half = SPIRE.half
    const u0 = Math.max(0, Math.floor((x - reach - x0) / BUCKET)), u1 = Math.min(bx - 1, Math.floor((x + reach - x0) / BUCKET))
    const v0 = Math.max(0, Math.floor((z - reach - z0) / BUCKET)), v1 = Math.min(bz - 1, Math.floor((z + reach - z0) / BUCKET))
    for (let v = v0; v <= v1; v++) for (let t = starts[v * bx + u0] ?? 0, end = u1 < u0 ? 0 : starts[v * bx + u1 + 1]; t < end; t++) {
      const o = t * 4, tall = trees[o + 3]
      if ((trees[o] - x) ** 2 + (trees[o + 1] - z) ** 2 < reach * reach) splat(trees[o], trees[o + 1], trees[o + 2], tall * half, tall, SPIRE.spike, ...FOREST_TINT)
    }
    for (const b of built) if (Math.hypot(b[0] - x, b[1] - z) < BUILT_REACH) splat(...b)
    for (let a = 0; a < az; a++) {
      const o = ((a * H + j) * W + i) * 4, n = sum[a * 4 + 3]
      const [r, g, b] = n ? [sum[a * 4] / n, sum[a * 4 + 1] / n, sum[a * 4 + 2] / n] : FOREST_TINT
      data[o] = byte(Math.sqrt(r))
      data[o + 1] = byte(Math.sqrt(g))
      data[o + 2] = byte(Math.sqrt(far ? (n ? dist[a] / n : to) / FAR_REACH : b))
      data[o + 3] = byte(Math.sqrt(top[a] / Math.hypot(1, top[a])))
    }
  }

  parentPort.on('message', (job) => {
    if (job.rows) {
      for (let j = job.rows[0]; j < job.rows[1]; j++) for (let i = 0; i < nx; i++) {
        const o = (j * nx + i) * 4, x = x0 + i * pitch, z = z0 + j * pitch, h = field.heightAt(x, z, pitch)
        ground[o] = h
        if (h < 0) continue
        albedoAt(x, z, h, true, 1, c)
        ground.set(c, o + 1)
      }
    } else for (const p of job.probes) probe(setups[job.layer], job.W, job.H, job.y, p)
    parentPort.postMessage(null)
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
