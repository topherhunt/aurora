// The overworld's towns, names, roads, cave mouths, labyrinths and their trails as one plan, which scripts/bake-world-plan.mjs lays at build time and the client lays live only when the baked one was laid against other inputs. Three-free.
import { planBuilding } from '../../buildings/plan.js'
import { TOWN, planTowns } from './towns.js'
import { nameTowns } from './names.js'
import { planRoads, roadLines, townArms } from './roads.js'
import { doorFoot, layTrails, mouthFoot } from './trails.js'
import { Labyrinths, layLabyrinth } from './labyrinths.js'
import { castleDoor, siteCastle } from './castles.js'
import { earlyFetch } from '../early-fetch.js'
import { cyrb53 } from '../hash.js'
import { traceShore, shoreKey } from '../render/shoreline.js'
import { fieldRecord } from './trades.js'

// A leafkin's trail starts this far from the middle of the hollow boulder it lives in, clear of the largest (render/rocks.js HOLLOW).
const LEAFKIN_CLEAR = 16
// A labyrinth's gate looks at its path's first point past this from its middle.
const GATE_LOOK = 45

/**
 * Lays out the world's given `places` (world-v4/plan.json), for applyWorldPlan to put in the layers: towns round the ends of the roads, their names, the road web and its signs, and a trail from every cave mouth, labyrinth, castle and leafkin's hollow.
 * `field` is the live V2Height over `layers`, which hold no roads yet: every place seats on the island's own ground.
 */
export function planWorld({ places, field, layers, seed }) {
  if (field.layers !== layers) throw new Error('planWorld: field must be the live height over layers')
  const surface = (x, z) => field.heightAt(x, z)
  const lines = roadLines({ roads: places.roads, towns: places.towns, surface })
  const castles = places.castles.map((c) => siteCastle(c, { surface, layers }))
  const mouths = places.caves.map(({ x, z, y, nx, nz }, id) => ({ id, x, z, y, nx, nz }))
  const pathOf = (id) => {
    const path = places.paths.find((p) => p.a === id)
    if (path === undefined) throw new Error(`planWorld: ${id} has no path`)
    return Array.from({ length: path.pts.length / 3 }, (_, i) => [path.pts[i * 3], path.pts[i * 3 + 2]])
  }
  const labyrinths = places.labyrinths.map(({ id, x, z }, k) => {
    const pts = pathOf(id), [toX, toZ] = pts.find((p) => Math.hypot(p[0] - x, p[1] - z) > GATE_LOOK) ?? pts.at(-1)
    return layLabyrinth({ k, cx: x, cz: z, toX, toZ, seed })
  })
  const labs = new Labyrinths({ seed, ground: field })
  const doors = new Map()
  mouths.forEach((m, k) => doors.set(places.caves[k].id, { ...m, kind: 'cave', k, prefix: 'trail', foot: mouthFoot }))
  castles.forEach((s, k) => doors.set(s.id, { ...castleDoor(s, surface), kind: 'castle', k, prefix: 'keep', foot: doorFoot }))
  labyrinths.forEach((s, k) => doors.set(places.labyrinths[k].id, { ...gateDoor(s, labs, surface), kind: 'labyrinth', k, prefix: 'lane', foot: doorFoot }))
  places.leafkin.forEach(({ id, x, z }, k) => {
    const pts = pathOf(id), [px, pz] = pts.find((p) => Math.hypot(p[0] - x, p[1] - z) > LEAFKIN_CLEAR) ?? pts.at(-1)
    const d = Math.hypot(px - x, pz - z), nx = (px - x) / d, nz = (pz - z) / d
    const fx = x + nx * LEAFKIN_CLEAR, fz = z + nz * LEAFKIN_CLEAR
    doors.set(id, { id, x: fx, z: fz, nx, nz, y: surface(fx, fz), kind: 'leafkin', k, prefix: 'leaf', foot: doorFoot })
  })
  const laid = layTrails({ paths: places.paths, ends: doors, lines, towns: places.towns, surface })
  const trailsOf = (kind) => {
    const mine = laid.filter((t) => t.kind === kind).sort((a, b) => a.k - b.k)
    return { records: mine.map((t) => t.record), trails: mine.map((t) => t.trail) }
  }
  const trailPts = laid.map((t) => t.record.pts)

  const arms = places.towns.map((_, t) => townArms(lines, places.towns, t))
  const crosses = (t, pts) => pts.some((p) => Math.hypot(p[0] - t.x, p[2] - t.z) < TOWN.road.reach)
  const townPlan = planTowns({ sites: places.towns.map(({ x, z }, t) => ({ x, z, arms: arms[t], trails: trailPts.filter((p) => crosses({ x, z }, p)) })), surface, layers, seed })
  nameTowns(townPlan.towns, { ground: surface, layers, seed })
  const roadPlan = planRoads({ lines, arms, towns: townPlan.towns, trails: trailPts, surface, seed })
  const trailPlan = trailsOf('cave'), leafkinPlan = trailsOf('leafkin')
  const labyrinthPlan = { sites: labyrinths, ...trailsOf('labyrinth') }, castlePlan = { sites: castles, ...trailsOf('castle') }
  return { townPlan, roadPlan, mouths, trailPlan, labyrinthPlan, castlePlan, leafkinPlan }
}

// A labyrinth's gate, between its torches, as trails.js layTrails takes a door.
function gateDoor(s, labs, surface) {
  const { torches: [[ax, az], [bx, bz]], mouth } = labs.mazeOf(s)
  const x = (ax + bx) / 2, z = (az + bz) / 2, d = Math.hypot(mouth[0] - x, mouth[1] - z)
  return { id: `${s.rx},${s.rz}`, x, z, nx: (mouth[0] - x) / d, nz: (mouth[1] - z) / d, y: surface(x, z) }
}

/** What a plan was laid against: the island's `places`, its layers document before Layers.deserialize, and the seed. The planner's code ships in the same deploy as the bake. */
export const worldPlanKey = ({ places, doc, seed }) => cyrb53(JSON.stringify([places, doc, seed]))

// Each building plan travels as the planBuilding inputs plus the two fields layoutTown seats it with, since the full plan is half the file and regenerates in ~20 ms for the lot. A post's `gate` is its first tether's `reach` and townPlan.records is every town's records: both are shared objects that JSON would split, so they are dropped here and rejoined in unpack.
export function packWorldPlan({ townPlan, roadPlan, mouths, trailPlan, labyrinthPlan, castlePlan, leafkinPlan }) {
  const towns = townPlan.towns.map((t) => ({
    ...t,
    buildings: t.buildings.map((b) => ({
      ...b,
      plan: { seed: b.plan.seed, style: b.plan.style, roof: b.plan.roofKind, plinthBottom: b.plan.plinthBottom, groundY: b.plan.steps ? b.plan.steps.groundY : null },
    })),
    posts: t.posts.map(({ gate, ...p }) => p),
  }))
  return { towns, roadPlan, mouths, trailPlan, labyrinthPlan, castlePlan, leafkinPlan }
}

export function unpackWorldPlan({ towns, roadPlan, mouths, trailPlan, labyrinthPlan, castlePlan, leafkinPlan }) {
  for (const t of towns) {
    for (const b of t.buildings) {
      const p = b.plan
      b.plan = planBuilding({ seed: p.seed, kind: b.kind, style: p.style, roof: p.roof })
      b.plan.plinthBottom = p.plinthBottom
      b.plan.wealth = b.wealth
      if (b.plan.steps) b.plan.steps.groundY = p.groundY
    }
    for (const post of t.posts) post.gate = post.tethers[0].reach
  }
  return { townPlan: { towns, records: towns.flatMap((t) => t.records) }, roadPlan, mouths, trailPlan, labyrinthPlan, castlePlan, leafkinPlan }
}

/** Puts a laid or unpacked plan in the layers: every road's record, the towns' farm fields, a cleft cut into the face at each cave mouth, and the labyrinths' and castles' footprints. The boot and the bake both reach the ground through this, so a shore baked against it is traced on the boot's ground. */
export function applyWorldPlan(layers, { townPlan, roadPlan, mouths, trailPlan, labyrinthPlan, castlePlan, leafkinPlan }) {
  for (const { records } of [townPlan, roadPlan, trailPlan, labyrinthPlan, castlePlan, leafkinPlan]) layers.addGenerated(records)
  layers.setFields(townPlan.towns.flatMap((t) => t.works.filter((w) => w.kind === 'field').map(fieldRecord)))
  layers.setClefts(mouths.map((m) => [m.x, m.z, m.nx, m.nz, m.y]))
  layers.setLabyrinthSites(labyrinthPlan.sites)
  layers.setCastleSites(castlePlan.sites)
}

// The traced shores (shoreline.js) of the lakes that carry no ring of their own, by lake id, for WaterSurfaces.rebuild's `baked`. `layers` must be as the boot has them when the water is built: the plan's records, the fields and the clefts all reshape the ground a shore is traced on.
export function packShores(layers, field) {
  const mm = (ring) => Array.from(ring, (v) => Math.round(v * 1000) / 1000)
  const out = {}
  for (const lake of layers.lakes.lakes.values()) {
    if (lake.ring) continue
    const s = traceShore(lake, field)
    out[lake.id] = {
      key: shoreKey(lake),
      shore: { polygons: s.polygons.map((p) => ({ outer: mm(p.outer), holes: p.holes.map(mm), area: p.area })), slabs: s.slabs, vertices: s.vertices, samples: 0 },
    }
  }
  return out
}

/** The baked `{ key, plan, shores }`, or null when the deploy carries none (the dev server answers index.html for a missing file). */
export async function loadWorldPlan(url) {
  const res = await earlyFetch(url, { cache: 'no-cache' })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`load ${url} failed: HTTP ${res.status}`)
  const text = await res.text()
  if (text.trimStart().startsWith('<')) return null
  return JSON.parse(text)
}
