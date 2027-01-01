// Node-side gates for the spiders (src/v2/render/spiders.js).
//
//   node scripts/check-spiders.mjs
//
// The scatter runs against a synthetic wood on flat ground: a stand of trunks
// of several girths (straight cones and crooked, lobed boles, one a sapling too
// thin to host), a sphere boulder, a six-metre pillar, a cobble and a stone
// just under two metres, both too small to host, a boulder under a pond, a flat slab and a buried stone with no wall to
// climb, a boulder on a puddle's bank, and a tree and a rock far off.
// Everything below is a way a spider can go wrong without anything throwing: a
// group of none or six; a spider on the terrain, off its surface, under the
// ground, in the water or above the climb; spiders mostly on the tops of
// things; a spider on a sapling, a cobble, a stone under two metres, a drowned
// rock, a slab or a buried stone; a scatter that is not the same twice; a spider that never moves,
// walks off its stone or climbs past three metres; one left spinning in the
// air when its stone is gone, or left behind when its trunk re-seats; a near
// spider drawn as a card or a far one as a mesh, a mesh on the wrong tier, a
// spider drawn twice or not at all, legs that swing while it sits or hold still
// while it walks, a leg baked onto the body or a body vertex onto a leg, or one
// that does not rear up when she is close; one that does not run from her body
// at arm's length or only from her head, runs toward her, no faster than its
// walk, is heard setting off twice, stops short while it is still gaining
// ground, or runs on once it can gain no more or is three metres off, or bolts
// again while she stands over it; a host above the snow line with a group on
// it; a card that is two quads, or that does not lie where its spider clings at
// its tilt; a scatter all one colour, a spider lighter than the map or darker
// than TINT_DARK, one tinted blue rather than brown, or an instance or a card
// not carrying its spider's own tint; a frame that costs more than a scatter is allowed to.
// And, because the life is on the score (src/sim/score.js): two clients on
// different frame rates that draw the same second differently, one joining the
// wood mid-crawl that does not cross the rest of the scoot where the others see
// it, a release that does not reach the room, or does not put the one spider on
// the one spot on the client it reaches (the only thing a spider sends), and a
// bolt out of that release that the two clients do not run stride for stride,
// down to where it calms and the life it takes up there. The shipped
// GLB is checked for shape too -- a skinned tier per rung of the ladder, the
// skeleton naming its legs and its six clips -- because the world loads it by
// name and bakes the legs off its skeleton.
//
// What this can NOT check: whether they look like spiders, or how the crawl
// reads. That needs eyes, in the world.

import * as THREE from 'three'
import fs from 'node:fs'
import {
  Spiders, SHIPPED_TIERS, MESH_TIER, LOD_TIERS, MESH_RUNGS, CARD_RUNGS, rungReach, SIZE_M, GROUND_SCALE, CLIMB_M, GROUP, GROUND_ROAM_M, GROUND_FLEE_M, ROCK_MIN_SIZE, TRUNK_MIN_R, FLAT_NY, MAX, SINK, WALL_M, FLEE_M, FLEE_TO_M, FLEE_HASTE, STALL_S, STRIDE, AMP_EASE_S, REAR_RAD, TINT_DARK, TINT_BROWN, TILE, HUNT,
} from '../src/v2/render/spiders.js'
import { TICK_S } from '../src/sim/score.js'
import { WALK } from '../src/v2/walk.js'
import { PERCH_STRIDE } from '../src/v2/render/rocks.js'
import { TRUNK_STRIDE } from '../src/v2/render/trees.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'
import { CRITTER_GLB, critterCardExtents, TIER_TINTS } from '../src/v2/render/critters.js'
import { taken } from '../src/v2/taken.js'
import { TEX_PX_SMALL } from '../tools/creatures/creature-roster.mjs'
import { webpSize } from '../tools/tripo-pack.mjs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

// --- the synthetic wood ----------------------------------------------------------
const GROUND = 5
// Her eyes over her feet: every update below takes her head and puts her feet this far under it.
const EYE = 1.65
// A world clock per layer, wound on by the frame lengths it is ticked with: the spiders read world seconds (src/sim/score.js), not frame lengths, and a gate that frames a second instance on a different step must not wind the first one's clock.
const clocks = new WeakMap()
const tick = (k, x, y, z, dt, peers = null) => {
  const t = (clocks.get(k) ?? 0) + dt
  clocks.set(k, t)
  return k.update(x, y, z, t, y - EYE, peers)
}
// Frame forward until `pred` holds of the layer, her head wherever `at` puts it; throws rather than looping for ever, because a gate that silently never got there checks nothing. The frame comes first, so the state read is one the layer stepped with her there: a spider she has been away from carries the state it was culled in, which is any state at all.
const windTo = (k, at, pred, cap = 4000) => {
  for (let f = 0; f < cap; f++) {
    tick(k, ...at(), 1 / 60)
    if (pred()) return f
  }
  throw new Error('check-spiders: never got to the moment the gate wanted')
}
// Her head straight over a spider, inside its card rung by more than the ladder's hysteresis: simulated and drawn, too far to alarm it (ALERT_M is 1.2 m; the smallest spider's card rung starts at 1.8 m), and over its own tile, so the tiles walked from under her hold while it is watched.
const nearTo = (c) => [c.x, c.y + rungReach(c.size, MESH_RUNGS) * 0.8, c.z]
// Back over the middle of the wood, high enough that nobody is simulated: the tiles her last stand walked from under the wood come back, with their spiders placed afresh.
const home = () => tick(spiders, 0, GROUND + 40, 0, 0)
// The snow line is a hundred metres up, except where a test lowers it.
let snowLine = GROUND + 100
const height = { heightAt: () => GROUND, snowLineAt: () => snowLine }
const POND = { x: 30, z: 30, r: 6 }
// And a puddle a boulder stands in, its level a hand over the ground.
const PUDDLE = { x: -14, z: 12, r: 3, y: GROUND + 0.3 }
// And a pool a test lays down wherever it needs one, a metre deep.
let POOL = null
const levelAt = (x, z) => (Math.hypot(x - POND.x, z - POND.z) < POND.r ? GROUND + 1 : Math.hypot(x - PUDDLE.x, z - PUDDLE.z) < PUDDLE.r ? PUDDLE.y : POOL !== null && Math.hypot(x - POOL.x, z - POOL.z) < POOL.r ? GROUND + 1 : null)
const water = { levelAt, isSubmerged: (x, z, g) => { const l = levelAt(x, z); return l !== null && g < l } }

// Trunks: base radius, height and stretch. Each is its own variant of the trees' LOD0 profile, a unit-tall trunk the stub scales by the height, its Y by the stretch on top, and turns by the yaw, as Trees.trunksInto says: the oaks crooked and lobed, the rest straight eight-sided cones; the pine and the thin birch are two-ring cones, a base ring straight to the apex, the shape the shipped pine has. The thin birch's bark thins under TRUNK_MIN_R two metres up, which caps its climb there. The pine and the first oak are stretched either way, so a seat that ignored the stretch would sit off their bark by millimetres.
const TAU = Math.PI * 2
const TRUNKS = [
  { name: 'oak', x: 2, z: 0, r0: 0.35, height: 15, stretch: 0.8, yaw: 0.7 },
  { name: 'pine', x: -3, z: 4, r0: 0.2, height: 12, stretch: 1.25, yaw: 2.1 },
  { name: 'birch', x: 6, z: -5, r0: 0.12, height: 9, stretch: 1, yaw: 4.0 },
  { name: 'birch2', x: -6, z: -6, r0: 0.08, height: 8, stretch: 1, yaw: 5.5 },
  { name: 'oak2', x: 9, z: 6, r0: 0.4, height: 18, stretch: 1, yaw: 3.3 },
  { name: 'sapling', x: 0, z: 8, r0: 0.03, height: 2, stretch: 1, yaw: 0 },
  { name: 'far', x: 80, z: 80, r0: 0.3, height: 12, stretch: 1, yaw: 1 },
]
/** A trunkProfile in tree.js's shape: rings of `sides` corners about their own centres, the apex last. */
function makeProfile(t) {
  const ur = t.r0 / t.height
  const crooked = t.name.startsWith('oak')
  const rings = crooked
    ? [{ y: 0, cx: 0, cz: 0, r: ur }, { y: 0.3, cx: 0.03, cz: 0.01, r: ur * 0.8 }, { y: 0.62, cx: 0.05, cz: -0.02, r: ur * 0.55 }, { y: 0.9, cx: 0.06, cz: -0.03, r: 0 }]
    : t.name === 'pine' || t.name === 'birch2'
      ? [{ y: 0, cx: 0, cz: 0, r: ur }, { y: 1, cx: 0, cz: 0, r: 0 }]
      : [{ y: 0, cx: 0, cz: 0, r: ur }, { y: 1 / 3, cx: 0, cz: 0, r: ur * 2 / 3 }, { y: 2 / 3, cx: 0, cz: 0, r: ur / 3 }, { y: 1, cx: 0, cz: 0, r: 0 }]
  const sides = crooked ? 9 : 8
  const y = new Float32Array(rings.length)
  const radius = new Float32Array(rings.length)
  const centre = new Float32Array(rings.length * 3)
  const corners = new Float32Array(rings.length * sides * 3)
  rings.forEach((ring, r) => {
    y[r] = ring.y
    radius[r] = ring.r
    centre[r * 3] = ring.cx; centre[r * 3 + 1] = ring.y; centre[r * 3 + 2] = ring.cz
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * TAU
      const radius = ring.r * (crooked ? 1 + 0.1 * Math.cos(2 * a + 0.4) : 1)
      const o = (r * sides + k) * 3
      corners[o] = ring.cx + Math.cos(a) * radius; corners[o + 1] = ring.y; corners[o + 2] = ring.cz + Math.sin(a) * radius
    }
  })
  return { sides, y, radius, centre, corners }
}
// Rocks: a sphere sits with its centre `cy` over the ground (0: on it); a pillar is a vertical cylinder of radius r and height h. The slab is a knee-high disc, the buried stone a sphere showing a hand's height of crown, the wader a sphere on the puddle's bank whose near side dips into the water.
const ROCKS = [
  { name: 'sphere', kind: 'sphere', x: -8, z: 2, r: 1.5 },
  { name: 'pillar', kind: 'pillar', x: 4, z: 10, r: 0.8, h: 6 },
  { name: 'cobble', kind: 'sphere', x: -2, z: -3, r: 0.2 },
  { name: 'small', kind: 'sphere', x: 14, z: 2, r: 0.9 },
  { name: 'drowned', kind: 'sphere', x: POND.x, z: POND.z, r: 1.5 },
  { name: 'slab', kind: 'pillar', x: 12, z: -10, r: 1.5, h: 0.25 },
  { name: 'buried', kind: 'sphere', x: -12, z: -12, r: 1.5, cy: -1.3 },
  { name: 'wader', kind: 'sphere', x: PUDDLE.x + PUDDLE.r + 0.5, z: PUDDLE.z, r: 1.5 },
  { name: 'far', kind: 'sphere', x: -80, z: 80, r: 2 },
]
const sizeOf = (b) => (b.kind === 'sphere' ? 2 * b.r : Math.max(2 * b.r, b.h))
const hullOf = (b) => (b.kind === 'sphere' ? b.r * 1.1 : Math.max(b.r, b.h / 2) * 1.1)
let liveTrunks = []
let liveRocks = []
// Where the trunks' origins sit; moved to stand in for a chunk re-seating its trees.
let trunkY = GROUND - 0.1
// Who the trunks and the rocks tell when one lands, goes or moves (Trees.onMoved, Rocks.onMoved).
const treeDependents = [], rockDependents = []
const tellTrunks = (list = TRUNKS) => { for (const t of list) for (const moved of treeDependents) moved(t.x, t.z, t.r0) }
const tellRocks = (list = ROCKS) => { for (const b of list) for (const moved of rockDependents) moved(b.x, b.z, hullOf(b)) }
const trees = {
  onMoved(moved) { treeDependents.push(moved) },
  trunkProfile: TRUNKS.map(makeProfile),
  trunksInto(x0, z0, x1, z1, out) {
    let w = 0
    for (const t of liveTrunks) {
      if (t.x < x0 || t.x >= x1 || t.z < z0 || t.z >= z1) continue
      const o = w * TRUNK_STRIDE
      out[o] = t.x; out[o + 1] = trunkY; out[o + 2] = t.z; out[o + 3] = t.r0; out[o + 4] = t.height; out[o + 5] = t.yaw; out[o + 6] = TRUNKS.indexOf(t); out[o + 7] = t.stretch
      w++
    }
    return w
  },
}
/** Nearest hit of one rock on the ray, or Infinity; `out` written like Rocks.rayAt, the normal facing the ray. */
function rayRock(b, x, y, z, dx, dy, dz, reach, out) {
  let best = Infinity
  let nx = 0, ny = 0, nz = 0
  const px = x - b.x, pz = z - b.z
  if (b.kind === 'sphere') {
    const py = y - GROUND - (b.cy ?? 0)
    const bb = px * dx + py * dy + pz * dz
    const cc = px * px + py * py + pz * pz - b.r * b.r
    const disc = bb * bb - cc
    if (disc < 0) return Infinity
    const sq = Math.sqrt(disc)
    for (const t of [-bb - sq, -bb + sq]) {
      if (t <= 0 || t > reach || t >= best) continue
      if (y + dy * t < GROUND) continue
      best = t
      nx = (px + dx * t) / b.r; ny = (py + dy * t) / b.r; nz = (pz + dz * t) / b.r
    }
  } else {
    const a = dx * dx + dz * dz
    const bb = px * dx + pz * dz
    const cc = px * px + pz * pz - b.r * b.r
    if (a > 1e-12) {
      const disc = bb * bb - a * cc
      if (disc >= 0) {
        const sq = Math.sqrt(disc)
        for (const t of [(-bb - sq) / a, (-bb + sq) / a]) {
          if (t <= 0 || t > reach || t >= best) continue
          const hy = y + dy * t
          if (hy < GROUND || hy > GROUND + b.h) continue
          best = t
          nx = (px + dx * t) / b.r; ny = 0; nz = (pz + dz * t) / b.r
        }
      }
    }
    if (Math.abs(dy) > 1e-12) {
      const t = (GROUND + b.h - y) / dy
      if (t > 0 && t <= reach && t < best) {
        const hx = px + dx * t, hz = pz + dz * t
        if (hx * hx + hz * hz <= b.r * b.r) { best = t; nx = 0; ny = 1; nz = 0 }
      }
    }
  }
  if (best === Infinity) return Infinity
  if (nx * dx + ny * dy + nz * dz > 0) { nx = -nx; ny = -ny; nz = -nz }
  out.x = x + dx * best; out.y = y + dy * best; out.z = z + dz * best
  out.nx = nx; out.ny = ny; out.nz = nz
  out.ox = b.x; out.oz = b.z; out.size = sizeOf(b)
  return best
}
const rocks = {
  rays: 0,
  onMoved(moved) { rockDependents.push(moved) },
  perchesInto(x0, z0, x1, z1, out) {
    let w = 0
    for (const b of liveRocks) {
      if (b.x < x0 || b.x >= x1 || b.z < z0 || b.z >= z1) continue
      const o = w * PERCH_STRIDE
      out[o] = b.x; out[o + 1] = GROUND - 0.3; out[o + 2] = b.z; out[o + 3] = hullOf(b); out[o + 4] = sizeOf(b)
      w++
    }
    return w
  },
  rayAt(x, y, z, dx, dy, dz, reach, minSize, out) {
    this.rays++
    if (Math.abs(Math.hypot(dx, dy, dz) - 1) > 1e-6) throw new Error('rayAt wants a unit direction')
    let best = Infinity
    for (const b of liveRocks) {
      if (sizeOf(b) < minSize) continue
      const d = rayRock(b, x, y, z, dx, dy, dz, Math.min(reach, best), out)
      if (d < best) best = d
    }
    return best
  },
}
/** How far a point is off a rock's surface, in metres. */
const offRock = (b, c) => {
  if (b.kind === 'sphere') return Math.abs(Math.hypot(c.x - b.x, c.y - GROUND, c.z - b.z) - b.r)
  const radial = Math.abs(Math.hypot(c.x - b.x, c.z - b.z) - b.r)
  return c.y <= GROUND + b.h + 1e-6 ? radial : Math.abs(c.y - GROUND - b.h)
}
/** How far a point is off the trunk's own triangles -- the bark as tree.js's addCone winds it from the profile, scaled, stretched and yawed as the stub places it. */
const _tri = new THREE.Triangle()
const _p = new THREE.Vector3()
const _q = new THREE.Vector3()
function offTrunk(t, c) {
  const prof = trees.trunkProfile[TRUNKS.indexOf(t)]
  const { sides, y, corners } = prof
  const cy = Math.cos(t.yaw), sy = Math.sin(t.yaw)
  const wx = c.x - t.x, wz = c.z - t.z
  _p.set((wx * cy - wz * sy) / t.height, (c.y - trunkY) / (t.height * t.stretch), (wx * sy + wz * cy) / t.height)
  const P = (r, k) => new THREE.Vector3().fromArray(corners, (r * sides + (k % sides)) * 3)
  let best = Infinity
  for (let r = 0; r < y.length - 1; r++) {
    for (let k = 0; k < sides; k++) {
      for (const tri of [[P(r, k), P(r, k + 1), P(r + 1, k + 1)], [P(r, k), P(r + 1, k + 1), P(r + 1, k)]]) {
        _tri.set(...tri).closestPointToPoint(_p, _q)
        best = Math.min(best, _q.distanceTo(_p))
      }
    }
  }
  return best * t.height
}
/** Whether a normal points away from the trunk's centre line at the spider's height, in the world. */
function outwardOfTrunk(t, c) {
  const { y, centre } = trees.trunkProfile[TRUNKS.indexOf(t)]
  const fy = (c.y - trunkY) / (t.height * t.stretch)
  let r = 0
  while (r < y.length - 2 && y[r + 1] <= fy) r++
  const f = (fy - y[r]) / (y[r + 1] - y[r])
  const lx = centre[r * 3] + (centre[(r + 1) * 3] - centre[r * 3]) * f
  const lz = centre[r * 3 + 2] + (centre[(r + 1) * 3 + 2] - centre[r * 3 + 2]) * f
  const cy = Math.cos(t.yaw), sy = Math.sin(t.yaw)
  const ax = t.x + t.height * (lx * cy + lz * sy)
  const az = t.z + t.height * (lz * cy - lx * sy)
  return c.nx * (c.x - ax) + c.nz * (c.z - az) > 0
}
const GROUND_HOST = { name: 'ground' }
const hostOf = (c) => (c.host.kind === 'ground' ? GROUND_HOST : (c.host.kind === 'tree' ? TRUNKS : ROCKS).find((h) => h.x === c.host.x && h.z === c.host.z))
const offSurface = (c) => (c.host.kind === 'tree' ? offTrunk(hostOf(c), c) : c.host.kind === 'rock' ? offRock(hostOf(c), c) : Math.abs(c.y - GROUND))

// --- the shipped asset ---------------------------------------------------------
{
  const file = new URL(`../public/${CRITTER_GLB.spider}`, import.meta.url)
  check(fs.existsSync(file), `${CRITTER_GLB.spider} is shipped -- run tools/creatures/ship-spider.mjs`)
  if (fs.existsSync(file)) {
    const buf = fs.readFileSync(file)
    check(buf.toString('latin1', 0, 4) === 'glTF', 'the spider GLB has a glTF header')
    const jsonLen = buf.readUInt32LE(12)
    const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen))
    const names = (json.meshes ?? []).map((m) => m.name)
    check(names.length === SHIPPED_TIERS && names.join(',') === ['birch-spider', ...Array.from({ length: SHIPPED_TIERS - 1 }, (_, k) => `birch-spider-lod${k + 1}`)].join(','), `${SHIPPED_TIERS} tiers, the pick then lod1 up, one for each rung of the ladder`, names.join(','))
    const tris = (json.meshes ?? []).map((m) => json.accessors[m.primitives[0].indices].count / 3)
    check(tris.every((t, k) => k === 0 || t < tris[k - 1]) && tris[tris.length - 1] >= 50, 'each tier is coarser than the last and the coarsest is still a spider and not a smear', tris.join('/'))
    check((json.meshes ?? []).every((m) => m.primitives.length === 1 && m.primitives[0].attributes.JOINTS_0 !== undefined && m.primitives[0].attributes.WEIGHTS_0 !== undefined && m.primitives[0].material === 0), 'every tier is skinned, one primitive, on the one material')
    const skin = json.skins?.[0]
    check(json.skins?.length === 1 && skin.joints.length === 42 && json.nodes[skin.skeleton].name === 'Pedicel', 'one skeleton of 42 joints rooted at the Pedicel', `${skin?.joints.length} joints`)
    const legBones = (skin?.joints ?? []).map((j) => json.nodes[j].name).filter((n) => /^Leg[1-4](Hip|Knee|Ankle|Foot)\.(L|R)$/.test(n))
    check(legBones.length === 32, 'the skeleton names its eight legs, Leg1 to Leg4 by side, hip to foot -- the legs are baked off these names', `${legBones.length} leg bones`)
    check((json.nodes ?? []).filter((n) => n.skin !== undefined).length === SHIPPED_TIERS && (json.nodes ?? []).filter((n) => n.skin !== undefined).every((n) => n.skin === 0), 'every tier node wears the one skin')
    const clips = (json.animations ?? []).map((a) => a.name)
    check(clips.join(',') === 'walk,run,idle,alert,eat,rest', 'the six clips, walk run idle alert eat rest', clips.join(','))
    const joints = new Set(skin?.joints ?? [])
    check((json.animations ?? []).every((a) => a.channels.every((ch) => joints.has(ch.target.node))), 'every clip channel targets a joint of the skeleton')
    check((json.animations ?? []).every((a) => a.samplers.every((s) => json.accessors[s.input].min !== undefined && json.accessors[s.input].max !== undefined)), 'every sampler input carries min and max')
    check(!fs.existsSync(new URL('../public/creatures/birch-spider-lod1.glb', import.meta.url)) && !fs.existsSync(new URL('../public/creatures/birch-spider-lod4.glb', import.meta.url)), 'no separate ladder files beside it: the tiers are in the one GLB')
    const image = json.images?.[0]
    check(image?.uri === 'birch-spider.webp' && image.bufferView === undefined && json.images.length === 1, 'the one image is the packed WebP beside the GLB', JSON.stringify(json.images))
    if (image?.uri && fs.existsSync(new URL(image.uri, file))) {
      const { width, height: h } = webpSize(fs.readFileSync(new URL(image.uri, file)))
      check(width === TEX_PX_SMALL && h === TEX_PX_SMALL, `the colour map is ${TEX_PX_SMALL}px square`, `${width}x${h}`)
    } else check(false, 'the WebP is shipped')
    check(json.extensionsRequired?.includes('EXT_texture_webp') && json.textures?.[0]?.extensions?.EXT_texture_webp?.source === 0, 'the texture declares EXT_texture_webp')
    const pbr = json.materials?.[0]?.pbrMetallicRoughness
    check(json.materials?.length === 1 && pbr?.metallicFactor === 0 && pbr.roughnessFactor === 1 && pbr.metallicRoughnessTexture === undefined && json.materials[0].normalTexture === undefined, 'one matte material, colour only')
  }
}

// --- a stand-in asset: two slabs on a skeleton of a body, a head and eight hips, six clips ---------------
// A slab a metre square and 0.25 high; its two side faces (x = +-0.5) are the legs, four a side by z, each vertex there weighted to its hip, and everything between is the body on the Pedicel.
const LEG_Z = [-0.375, -0.125, 0.125, 0.375]
const legOfVertex = (x, z) => (Math.abs(x) < 0.5 - 1e-6 ? -1 : Math.min(3, Math.floor((z + 0.5) / 0.25)) * 2 + (x > 0 ? 1 : 0))
function makeAsset({ legs = true } = {}) {
  const root = new THREE.Bone()
  root.name = 'Pedicel'
  const head = new THREE.Bone()
  head.name = 'Head'
  head.position.set(0, 0.1, -0.6)
  root.add(head)
  const bones = [root, head]
  if (legs) {
    for (let n = 0; n < 4; n++) {
      for (const side of ['L', 'R']) {
        const hip = new THREE.Bone()
        // Named as the GLB names it, then sanitised as GLTFLoader sanitises every node name (the dot goes), so the bake sees what the world sees.
        hip.name = THREE.PropertyBinding.sanitizeNodeName(`Leg${n + 1}Hip.${side}`)
        hip.position.set(side === 'L' ? -0.5 : 0.5, 0.125, LEG_Z[n])
        root.add(hip)
        bones.push(hip)
      }
    }
  }
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()))
  // Both slabs carry the four hips a side: the drawn tier (MESH_TIER) must name every leg.
  const tiers = [4, 4].map((seg) => {
    const geo = new THREE.BoxGeometry(1, 0.25, 1, seg, 1, seg).translate(0, 0.125, 0)
    const pos = geo.getAttribute('position')
    const n = pos.count
    const idx = new Uint16Array(n * 4)
    const wgt = new Float32Array(n * 4)
    for (let v = 0; v < n; v++) {
      const leg = legs ? legOfVertex(pos.getX(v), pos.getZ(v)) : -1
      idx[v * 4] = leg < 0 ? 0 : 2 + leg
      wgt[v * 4] = 1
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4))
    return geo
  })
  const clips = [['walk', 0.9], ['run', 0.42], ['idle', 3.2], ['alert', 3], ['eat', 1.6], ['rest', 5.2]].map(([name, dur]) =>
    new THREE.AnimationClip(name, dur, [new THREE.QuaternionKeyframeTrack('Pedicel.quaternion', [0, dur], [0, 0, 0, 1, 0, 0, 0, 1])]))
  return { root, skeleton, tiers, clips, map: null }
}

// --- construction and the shader hook -----------------------------------------
const scene = new THREE.Scene()
const spiders = new Spiders(scene, height, water, { seed: 34, trees, rocks, cards: new LitterCards(4096), assets: makeAsset() })
check(spiders.loaded && Math.abs(spiders.span - 1) < 1e-6 && Math.abs(spiders.bodyH - 0.25) < 1e-6, 'asset set: span 1, body 0.25 high', `span ${spiders.span} body ${spiders.bodyH}`)
check(spiders.material.isMeshLambertMaterial && spiders.materials === undefined, 'ONE material for every mesh spider, and nothing else to patch')
check(spiders.meshes.length === LOD_TIERS && spiders.meshes.every((m, k) => m.isInstancedMesh && !m.isSkinnedMesh && m.material === spiders.material && m.count === 0 && m.instanceMatrix.count === MAX && m.geometry === spiders.asset.tiers[MESH_TIER + k] && m.geometry.getAttribute('aGait') === spiders.gaits[k] && m.geometry.getAttribute('aLeg')?.itemSize === 2) && spiders.asset.tiers[0].getAttribute('aLeg') === undefined, `${LOD_TIERS} InstancedMesh, no skeleton on it, the asset's tier ${MESH_TIER} with its legs baked on and its gaits per instance, none drawn yet; the pick untouched, for the card`)
check(spiders.gaits.every((g) => g.isInstancedBufferAttribute && g.itemSize === 2 && g.count === MAX), 'a gait -- phase and amplitude -- per instance per tier')
check(!spiders.cardReady && spiders.cardCount === 0 && spiders.batch.children.length === LOD_TIERS && spiders.meshes.every((m) => spiders.batch.children.includes(m)), 'the card is not drawn until baked, and the tiers are the whole batch')
{
  // The legs as baked onto the drawn tier: a side-face vertex swings with its leg, a body vertex never does.
  const geo = spiders.asset.tiers[MESH_TIER]
  const pos = geo.getAttribute('position')
  const leg = geo.getAttribute('aLeg')
  let bodyStill = true, legMoves = true, halves = new Set(), reachOne = new Map()
  for (let v = 0; v < pos.count; v++) {
    const l = legOfVertex(pos.getX(v), pos.getZ(v))
    if (l < 0) { if (leg.getX(v) !== 0 || leg.getY(v) !== 0) bodyStill = false; continue }
    if (!(leg.getY(v) > 0 && leg.getY(v) <= 1 + 1e-6)) legMoves = false
    halves.add(`${l}:${leg.getX(v)}`)
    reachOne.set(l, Math.max(reachOne.get(l) ?? 0, leg.getY(v)))
  }
  check(bodyStill && legMoves, 'a body vertex is baked 0,0 and every leg vertex a depth in (0, 1]')
  check(reachOne.size === 8 && [...reachOne.values()].every((r) => Math.abs(r - 1) < 1e-6), 'every one of the eight legs reaches 1 at its furthest vertex', `${reachOne.size} legs`)
  const half = (l) => [...halves].filter((h) => h.startsWith(`${l}:`)).map((h) => +h.split(':')[1])
  check([0, 3, 4, 7].every((l) => half(l).length === 1 && half(l)[0] === 0) && [1, 2, 5, 6].every((l) => half(l).length === 1 && Math.abs(half(l)[0] - Math.PI) < 1e-6), 'the alternating tetrapod: L1 R2 L3 R4 step together, R1 L2 R3 L4 half a cycle behind')
  let threw = false
  try { new Spiders(scene, height, water, { seed: 1, trees, rocks, cards: new LitterCards(4096), assets: makeAsset({ legs: false }) }) } catch { threw = true }
  check(threw, 'a skeleton naming no legs is refused at setAsset')
}
{
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>\n#include <map_fragment>\n#include <dithering_fragment>\n' }
  spiders.material.onBeforeCompile(shader)
  check(shader.vertexShader.includes('attribute vec2 aLeg;') && shader.vertexShader.includes('attribute vec2 aGait;') && /transformed\.z -= legSwing \* sin\( legAt \)/.test(shader.vertexShader) && shader.vertexShader.indexOf('#include <begin_vertex>') < shader.vertexShader.indexOf('legSwing'), 'the legs are the vertex shader: the swing is added to `transformed` after begin_vertex, phased by the instance\'s gait and the vertex\'s leg')
  check(!shader.fragmentShader.includes('uHue') && !shader.vertexShader.includes('aHue') && !shader.fragmentShader.includes('discard'), 'nothing per-spider in the fragment and no discard in it, so it does not cost a tiled GPU its early-Z')
  check(spiders.material.customProgramCacheKey() === 'spiders-legs', 'one program for every tier')
  // The tint row (critters.js tierTintSplice): the one mesh is the shipped MESH_TIER, so it wears that tier's colour, not tier 0's.
  const tint = shader.uniforms.uTierTint.value
  const want = TIER_TINTS[MESH_TIER].color.getHex()
  const near = (v, byte) => Math.abs(v * 255 - byte) < 1
  check(/<dithering_fragment>\nif \( uTierTint\.w > 0\.5 \) gl_FragColor\.rgb = uTierTint\.xyz;/.test(shader.fragmentShader) && near(tint.x, (want >> 16) & 255) && near(tint.y, (want >> 8) & 255) && near(tint.z, want & 255), `the tint row paints the mesh tier ${MESH_TIER}'s own colour over the output`, `#${want.toString(16)}`)
  const pic = spiders.cardPicture
  const lc = spiders.litterCards
  const ext = critterCardExtents(spiders.bounds)
  check(pic >= 0 && lc.mode[pic].x === 2 && Math.abs(lc.box[pic].z - ext.hx) < 1e-6 && Math.abs(lc.box[pic].w - ext.hz) < 1e-6 && lc.box[pic].y === 0, 'the card is a FIXED picture of the shared pool, as wide as the body and as long, centred on the quad\'s own origin', `picture ${pic}, ${lc.box[pic].z.toFixed(3)} x ${lc.box[pic].w.toFixed(3)}`)
  check(spiders.cards.layer.every((v) => v === pic) && lc.claimed === 16, 'every slot\'s card instance wears that picture, and the pool was told the 16 cards a crowd draws at once', `claimed ${lc.claimed}`)
}

// --- placement -----------------------------------------------------------------
const alive = (of = spiders) => of.slots.filter((c) => c.host !== null)
liveTrunks = TRUNKS
liveRocks = ROCKS
const SEEDS = 40
const pool = []
const groupSizes = { tree: [], rock: [], ground: [] }
const hosted = { tree: 0, rock: 0, ground: 0 }
const hostedOf = new Map()
let dropped = 0
for (let seed = 1; seed <= SEEDS; seed++) {
  const k = new Spiders(scene, height, water, { seed, trees, rocks, cards: new LitterCards(4096), assets: makeAsset() })
  k.place(0, 0)
  dropped += k.overflow + k.saturated
  for (const t of k.tiles.values()) {
    for (const h of t.hosts.values()) {
      if (!h.spiders.length) continue
      groupSizes[h.kind].push(h.spiders.length)
      hosted[h.kind]++
      const name = hostOf(h.spiders[0]).name
      hostedOf.set(name, (hostedOf.get(name) ?? 0) + 1)
    }
  }
  for (const c of alive(k)) pool.push({ ...c, host: c.host })
  k.dispose()
}
spiders.place(0, 0)
{
  check(dropped === 0, 'nothing was dropped for want of room, over every seed')
  check(pool.length >= 3 * SEEDS, 'the wood carries spiders', `${pool.length} over ${SEEDS} seeds; one seed: ${JSON.stringify(spiders.stats)}`)
  for (const kind of ['tree', 'rock', 'ground']) {
    const [lo, hi] = GROUP[kind]
    const sizes = groupSizes[kind]
    check(sizes.length > 0 && sizes.every((n) => n >= lo && n <= hi) && Math.min(...sizes) === lo && Math.max(...sizes) === hi, `every ${kind} group is ${lo} to ${hi}, and both ends are seen`, `${sizes.join(' ')}`)
  }
  check(hosted.tree > 0 && hosted.rock > 0 && hosted.ground > 0, 'groups on trees, on rocks and on the ground alike', `${hosted.tree} tree groups, ${hosted.rock} rock groups, ${hosted.ground} on the ground`)
  check(!hostedOf.has('sapling') && !hostedOf.has('cobble') && !hostedOf.has('small') && !hostedOf.has('drowned') && !hostedOf.has('far'), `none on the sapling (under ${TRUNK_MIN_R} m), the cobble or the ${sizeOf(ROCKS.find((b) => b.name === 'small'))} m stone (under ${ROCK_MIN_SIZE} m), the drowned rock or anything far off`, [...hostedOf.keys()].join(', '))
  check(!hostedOf.has('slab') && !hostedOf.has('buried'), `none on the slab or the buried stone: no ${WALL_M} m of wall to climb`, [...hostedOf.keys()].join(', '))
  const waders = pool.filter((c) => hostOf(c).name === 'wader')
  const wet = waders.filter((c) => levelAt(c.x, c.z) !== null)
  check(hostedOf.has('wader') && wet.every((c) => c.y > PUDDLE.y + 0.04), 'the boulder on the puddle\'s bank carries spiders, none of them at the waterline on its wet side', `${waders.length} spiders, ${wet.length} over the water, lowest ${wet.length ? (Math.min(...wet.map((c) => c.y)) - PUDDLE.y).toFixed(2) : '-'} m over it`)
  check(pool.every((c) => c.ny > -0.3), 'no spider hangs from a ceiling', `lowest ny ${Math.min(...pool.map((c) => c.ny)).toFixed(2)}`)
  const climbers = pool.filter((c) => c.host.kind !== 'ground')
  const grounders = pool.filter((c) => c.host.kind === 'ground')
  check(climbers.every((c) => c.size >= SIZE_M[0] - 1e-6 && c.size <= SIZE_M[1] + 1e-6), `every climbing spider is ${SIZE_M[0]} to ${SIZE_M[1]} m`, `${Math.min(...climbers.map((c) => c.size)).toFixed(3)} to ${Math.max(...climbers.map((c) => c.size)).toFixed(3)} m`)
  check(grounders.length > 0 && grounders.every((c) => c.size >= SIZE_M[0] * GROUND_SCALE - 1e-6 && c.size <= SIZE_M[1] * GROUND_SCALE + 1e-6) && Math.max(...grounders.map((c) => c.size)) > SIZE_M[1] * GROUND_SCALE * 0.8, `every ground spider is ${SIZE_M[0] * GROUND_SCALE} to ${SIZE_M[1] * GROUND_SCALE} m, half the climbers`, `${grounders.length} of them, ${Math.min(...grounders.map((c) => c.size)).toFixed(3)} to ${Math.max(...grounders.map((c) => c.size)).toFixed(3)} m`)
  check(grounders.every((c) => Math.abs(c.y - GROUND) < 1e-9 && Math.abs(c.ny - 1) < 1e-9 && Math.abs(c.ty) < 1e-9 && Math.abs(Math.hypot(c.tx, c.tz) - 1) < 1e-9 && levelAt(c.x, c.z) === null), 'a ground spider stands on the flat ground, its normal up and its heading level, and out of the water')
  const oneTiles = alive().filter((c) => c.host.kind === 'ground').map((c) => `${Math.floor(c.x / 16)},${Math.floor(c.z / 16)}`)
  check(grounders.every((c) => Math.hypot(c.x - c.host.x, c.z - c.host.z) < 1e-9) && oneTiles.length > 0 && new Set(oneTiles).size === oneTiles.length && oneTiles.length < spiders.tiles.size, 'a ground spider stands at its tile\'s own point, one a tile at most and not in every tile', `${oneTiles.length} in ${spiders.tiles.size} tiles`)
  const hs = pool.map((c) => c.y - GROUND)
  check(hs.every((h) => h >= 0 && h <= CLIMB_M + 1e-6), `every spider is 0 to ${CLIMB_M} m up`, `${Math.min(...hs).toFixed(2)} to ${Math.max(...hs).toFixed(2)} m`)
  check(Math.max(...hs) > 2 && Math.min(...hs) < 0.3, 'and the climb is used, top and bottom')
  const pillar = pool.filter((c) => hostOf(c).name === 'pillar')
  check(pillar.length > 0 && pillar.every((c) => c.y - GROUND <= CLIMB_M) && Math.max(...pillar.map((c) => c.y - GROUND)) > 1.5, `the 6 m pillar's spiders stop at ${CLIMB_M} m and some climb past 1.5`, `${pillar.length} spiders, highest ${Math.max(...pillar.map((c) => c.y - GROUND)).toFixed(2)} m`)
  const off = pool.map(offSurface)
  check(off.every((d) => d < 1e-4), 'every spider sits on its host\'s own surface', `worst ${Math.max(...off).toExponential(2)} m`)
  check(pool.every((c) => Math.abs(Math.hypot(c.nx, c.ny, c.nz) - 1) < 1e-6 && Math.abs(c.tx * c.nx + c.ty * c.ny + c.tz * c.nz) < 1e-6), 'unit normal, heading in the tangent plane')
  const flat = climbers.filter((c) => c.ny > FLAT_NY).length / climbers.length
  check(flat < 0.15, `few sit on top of anything (normal rising past ${FLAT_NY})`, `${(flat * 100).toFixed(0)}% flat`)
  const onTrees = pool.filter((c) => c.host.kind === 'tree')
  check(onTrees.every((c) => Math.abs(c.ny) < 0.2 && outwardOfTrunk(hostOf(c), c)), 'a tree spider clings to the bark, its normal off the trunk\'s centre line and near level, the crooked boles\' lean and all', `ny ${Math.min(...onTrees.map((c) => c.ny)).toFixed(3)} to ${Math.max(...onTrees.map((c) => c.ny)).toFixed(3)}`)
  check(onTrees.some((c) => hostOf(c).name.startsWith('oak')) && onTrees.some((c) => !hostOf(c).name.startsWith('oak')), 'on the crooked boles and the straight cones alike')
  const onPine = onTrees.filter((c) => hostOf(c).name === 'pine')
  check(onPine.length > 0 && onPine.some((c) => c.y - GROUND > 2), 'a two-ring cone, base ring straight to the apex, is climbed to the top of the climb', `${onPine.length} on the pine, highest ${onPine.length ? Math.max(...onPine.map((c) => c.y - GROUND)).toFixed(2) : '-'} m`)
  const onThin = onTrees.filter((c) => hostOf(c).name === 'birch2')
  check(onThin.length > 0 && onThin.every((c) => c.y - GROUND <= 1.9 + 1e-6) && onThin.some((c) => c.y - GROUND > 1.5), `and the thin birch only up to where its bark thins under ${TRUNK_MIN_R} m, two metres up`, `${onThin.length} on it, highest ${onThin.length ? Math.max(...onThin.map((c) => c.y - GROUND)).toFixed(2) : '-'} m`)
  // Determinism: the same seed lays the same spiders twice, and place() after leave puts them back where they were.
  const again = new Spiders(scene, height, water, { seed: 34, trees, rocks, cards: new LitterCards(4096), assets: makeAsset() })
  again.place(0, 0)
  const key = (of) => alive(of).map((c) => `${c.x.toFixed(4)},${c.y.toFixed(4)},${c.z.toFixed(4)},${c.size.toFixed(4)},${c.tr.toFixed(4)},${c.tg.toFixed(4)},${c.tb.toFixed(4)}`).sort().join('|')
  check(key(again) === key(spiders) && alive(spiders).length > 0, 'the scatter, tints and all, is a pure function of the seed', `${alive(spiders).length} spiders`)
  again.dispose()
  // The tint: a run from the map's own colour (1, 1, 1) down through darker and browner -- never lighter than the map, never below TINT_DARK, green and blue never over red and blue never over green -- and spread well across it.
  {
    const all = alive()
    const inRange = all.every((c) => c.tr <= 1 + 1e-9 && c.tr >= TINT_DARK - 1e-9 && c.tg <= c.tr + 1e-9 && c.tb <= c.tg + 1e-9 && c.tg >= c.tr * (1 - TINT_BROWN.g) - 1e-9 && c.tb >= c.tr * (1 - TINT_BROWN.b) - 1e-9)
    const shades = all.map((c) => c.tr), warmths = all.map((c) => 1 - c.tb / c.tr)
    check(inRange && Math.max(...shades) - Math.min(...shades) > 0.3 && Math.max(...warmths) - Math.min(...warmths) > 0.3, 'every spider is tinted between the map and dark brown, and the scatter is spread across the range', `shade ${Math.min(...shades).toFixed(2)}..${Math.max(...shades).toFixed(2)}, warmth ${Math.min(...warmths).toFixed(2)}..${Math.max(...warmths).toFixed(2)}`)
    check(spiders.meshes.every((m) => m.instanceColor?.isInstancedBufferAttribute && m.instanceColor.count === MAX), 'the tint rides in instanceColor on every tier')
  }
  // A tile whose hosts land late gets its spiders when the trees and rocks say so.
  liveTrunks = []
  liveRocks = []
  const late = new Spiders(scene, height, water, { seed: 34, trees, rocks, cards: new LitterCards(4096), assets: makeAsset() })
  late.place(0, 0)
  check(alive(late).length > 0 && alive(late).every((c) => c.host.kind === 'ground'), 'no trunks and no rocks, only the ground\'s spiders', `${alive(late).length} on the ground`)
  liveTrunks = TRUNKS
  liveRocks = ROCKS
  tellTrunks()
  tellRocks()
  // dt 0: the frames only rescan, no spell runs on. The wood's own layer is framed the same way, since the first frame of a spell seats a spider at the second it opens, wherever it was placed.
  for (let f = 0; f < 200; f++) { tick(late, 0, GROUND + 1.6, 0, 0); tick(spiders, 0, GROUND + 1.6, 0, 0) }
  check(key(late) === key(spiders), 'hosts that land after place() get their spiders when they say so, the same ones')
  late.dispose()
  // Above the snow line, the same hosts carry nobody.
  snowLine = GROUND - 1
  const snowed = new Spiders(scene, height, water, { seed: 34, trees, rocks, cards: new LitterCards(4096), assets: makeAsset() })
  snowed.place(0, 0)
  check(snowed.stats.hosts === spiders.stats.hosts && alive(snowed).length === 0, 'a host above the snow line carries no group', `${snowed.stats.hosts} hosts, ${alive(snowed).length} spiders`)
  snowed.dispose()
  snowLine = GROUND + 100
  // A trunk re-seated with its chunk takes its spiders with it, when the trees say so.
  const treeSpiders = alive().filter((c) => c.host.kind === 'tree')
  const ys = treeSpiders.map((c) => c.y)
  trunkY += 0.3
  tellTrunks()
  for (let f = 0; f < spiders.tiles.size + 2; f++) tick(spiders, 0, GROUND + 40, 0, 0)
  check(treeSpiders.every((c, i) => Math.abs(c.y - ys[i] - 0.3) < 1e-5 && offTrunk(hostOf(c), c) < 1e-3), 'a trunk that re-seats 0.3 m up takes its spiders with it, still on the bark')
  trunkY -= 0.3
  tellTrunks()
  for (let f = 0; f < spiders.tiles.size + 2; f++) tick(spiders, 0, GROUND + 40, 0, 0)
  check(treeSpiders.every((c, i) => Math.abs(c.y - ys[i]) < 1e-5), 'and back down')
}

// --- the crawl -----------------------------------------------------------------
{
  // Standing in the middle of the wood: every spider is on its own rung by its size, and the ones past their cull are neither drawn nor simulated.
  const HER = [0, GROUND + EYE, 0]
  const before = alive().map((c) => ({ c, x: c.x, y: c.y, z: c.z, left: c.left }))
  spiders.setCard()
  check(spiders.cardReady, 'setCard starts the far cards')
  let ms = 0
  const states = new Set()
  const clipsSeen = new Set()
  let worstOff = 0
  let worstH = [Infinity, -Infinity]
  // The legs, every frame: a spider well into a scoot swings them half a stride and its phase runs; sitting, they are still and its phase holds. Only the middle of a phrase is counted -- the swing eases up over AMP_EASE_S at either end of a scoot.
  const gaitWas = new Map()
  const cardWas = new Map()
  let cardFrames = 0, cardMoved = 0
  const legs = { walking: 0, sitting: 0, wrong: 0, phase: 0, over: 0 }
  // Card-rung spiders are stepped every CARD_EVERY frames and draw no legs, so only the mesh rungs are held to this.
  // A card's shader walk (litter-cards.js): from one write, its drift must carry it onto the next, wherever the spider holds one phrase across both.
  const D = spiders.cards.drift
  const walk = { steps: 0, drifting: 0, worst: 0 }
  for (let f = 0; f < 600; f++) {
    const wrote = new Map()
    for (const c of alive()) {
      gaitWas.set(c, c.gait)
      if (c.rung === MESH_RUNGS && c.cardOn) {
        cardWas.set(c, c.m.slice())
        wrote.set(c, { t: c.cardT, phrase: c.phrase, at: [0, 1, 2].map((a) => spiders.cards.mat[c.id * 16 + 12 + a]), v: [0, 1, 2].map((a) => D[c.id * 4 + a]) })
      }
    }
    const t0 = performance.now()
    tick(spiders, ...HER, 1 / 60)
    ms += performance.now() - t0
    for (const [c, w] of wrote) {
      if (!c.cardOn || c.cardT === w.t || c.phrase !== w.phrase || !c.drifting) continue
      walk.steps++
      if (w.v.some((v) => v !== 0)) walk.drifting++
      const now = [0, 1, 2].map((a) => spiders.cards.mat[c.id * 16 + 12 + a])
      walk.worst = Math.max(walk.worst, Math.hypot(...now.map((x, a) => x - (w.at[a] + w.v[a] * (c.cardT - w.t)))))
    }
    for (const [c, m] of cardWas) {
      if (c.rung !== MESH_RUNGS || !c.cardOn) { cardWas.delete(c); continue }
      cardFrames++
      if (c.m.some((v, i) => v !== m[i])) cardMoved++
    }
    for (const c of alive()) {
      if (c.rung >= MESH_RUNGS) continue
      if (!(c.amp >= 0 && c.amp <= STRIDE.run / 2 + 1e-9)) legs.over++
      const middle = c.phrase !== null && c.elapsed > AMP_EASE_S && c.phrase.dur - c.elapsed > AMP_EASE_S
      if (middle) {
        if (c.state === 'go') { legs.walking++; if (c.amp !== STRIDE[c.clip] / 2) legs.wrong++; if (c.gait === gaitWas.get(c)) legs.phase++ }
        if (c.state === 'pause') { legs.sitting++; if (c.amp !== 0) legs.wrong++; if (c.gait !== gaitWas.get(c)) legs.phase++ }
      }
      states.add(c.state)
      clipsSeen.add(c.clip)
      worstOff = Math.max(worstOff, offSurface(c))
      worstH = [Math.min(worstH[0], c.y - GROUND), Math.max(worstH[1], c.y - GROUND)]
    }
  }
  check(cardFrames > 60 && cardMoved > 0 && cardMoved <= cardFrames / 3, 'a spider on the card rung is stepped every fourth frame, not every one', `${cardMoved} of ${cardFrames} spider-frames moved a matrix`)
  // The drift is a straight line and a trunk crawl an arc, so it lands a chord's sag off on a tree; a card's first write has no velocity yet.
  check(walk.steps > 10 && walk.drifting >= walk.steps * 0.9 && walk.worst < 5e-3, 'and between steps its card walks on in the shader, to within 5 mm of where the next step of the same phrase puts it', `${walk.steps} steps, ${walk.drifting} drifting, worst ${(walk.worst * 1000).toFixed(3)} mm off`)
  const sim = before.filter(({ c }) => c.rung < CARD_RUNGS)
  const moved = sim.filter(({ c, x, y, z }) => Math.hypot(c.x - x, c.y - y, c.z - z) > 0.02)
  check(sim.length >= 3 && moved.length > sim.length / 2, 'most of the spiders within their cull have crawled somewhere in ten seconds', `${moved.length} of ${sim.length}, ${before.length} alive`)
  const frozen = before.filter(({ c }) => c.rung >= CARD_RUNGS)
  check(frozen.length > 0 && frozen.every(({ c, x, y, z, left }) => c.x === x && c.y === y && c.z === z && c.left === left), 'and the ones past it have not moved, being frozen where they were placed', `${frozen.length} frozen`)
  check(states.has('go') && states.has('pause'), 'they crawl and they pause', [...states].join(', '))
  check(['walk', 'idle'].every((n) => clipsSeen.has(n)) && !clipsSeen.has('alert'), 'walking and idling, with nobody reared up while she is far', [...clipsSeen].join(', '))
  check(worstOff < 0.02, 'no spider left its surface', `worst ${worstOff.toFixed(4)} m`)
  check(worstH[0] >= -1e-6 && worstH[1] <= CLIMB_M + 1e-6, `no spider went under the ground or over ${CLIMB_M} m`, `${worstH[0].toFixed(2)} to ${worstH[1].toFixed(2)} m`)
  check(alive().every((c) => Math.abs(Math.hypot(c.nx, c.ny, c.nz) - 1) < 1e-4 && Math.abs(c.tx * c.nx + c.ty * c.ny + c.tz * c.nz) < 1e-3 && Math.abs(Math.hypot(c.tx, c.ty, c.tz) - 1) < 1e-4), 'unit normal and unit tangent heading still, after the crawl')
  const rockOnTop = alive().filter((c) => c.host.kind === 'rock' && c.ny > FLAT_NY).length
  check(rockOnTop <= Math.ceil(alive().filter((c) => c.host.kind === 'rock').length * 0.2), 'the rock crawlers keep to the faces', `${rockOnTop} on top`)
  // The ladder, by each spider's own size: the mesh to rungReach(size, 3), the card to rungReach(size, 4), nothing past; a rung is left a tenth past its edge.
  const dist = (c) => Math.hypot(c.x - HER[0], c.y - HER[1], c.z - HER[2])
  const onRung = (c) => (c.rung === 0 || dist(c) >= rungReach(c.size, c.rung - 1) * 0.9 - 1e-9) && (c.rung === CARD_RUNGS || dist(c) <= rungReach(c.size, c.rung) * 1.1 + 1e-9)
  const meshed = alive().filter((c) => c.rung < MESH_RUNGS), carded = alive().filter((c) => c.rung === MESH_RUNGS), culled = alive().filter((c) => c.rung === CARD_RUNGS)
  check(alive().every(onRung) && meshed.every((c) => c.lod === 0) && carded.every((c) => c.lod === LOD_TIERS), 'every spider is on the rung its size and distance earn: the mesh to 36 sizes, the card to 72, nothing past', alive().filter((c) => !onRung(c)).map((c) => `${c.size.toFixed(2)} m at ${dist(c).toFixed(1)} m on rung ${c.rung}`).join(', '))
  check(meshed.length > 0 && carded.length > 0 && culled.length > 0 && spiders.stats.meshes[0] === meshed.length && spiders.cardCount === carded.length && spiders.litterCards.stats.used === carded.length, 'from the middle of the wood some are meshes, some cards and some culled, each drawn once or not at all', `${meshed.length} meshes, ${carded.length} cards, ${culled.length} culled of ${alive().length}`)
  check(legs.walking > 0 && legs.sitting > 0 && legs.wrong === 0 && legs.over === 0, 'a spider in the middle of a scoot swings its legs half a stride, sitting not at all, and never more than half the run', `${legs.walking} walking and ${legs.sitting} sitting spider-frames, ${legs.wrong} wrong`)
  check(legs.phase === 0, 'the phase runs while it walks and holds while it sits', `${legs.phase} wrong`)
  const perFrame = ms / 600
  check(perFrame < 3, `a frame of ${alive().length} spiders costs under 3 ms`, `${perFrame.toFixed(3)} ms, ${rocks.rays} rays`)
  // The card lies where its spider clings, sunk into the surface, its up along the normal. The card is its slot's own instance.
  const c = [...spiders.tiles.values()].flatMap((t) => [...t.hosts.values()]).flatMap((h) => h.spiders).find((c) => c.rung === MESH_RUNGS)
  const m = spiders.cards.getMatrixAt(c.id, new THREE.Matrix4())
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
  m.decompose(p, q, s)
  // The shared quad is XY, its normal +Z: laid down about X, the quad's up is the heading and its normal the surface's.
  const up = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
  const fwd = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
  const k = c.size / spiders.span
  const sink = SINK * spiders.bodyH * k
  check(Math.abs(s.x - k) < 1e-6 && Math.abs(s.y - k) < 1e-6 && p.distanceTo(new THREE.Vector3(c.x - c.nx * sink + c.nx * spiders.cardLift * k, c.y - c.ny * sink + c.ny * spiders.cardLift * k, c.z - c.nz * sink + c.nz * spiders.cardLift * k)) < 1e-5, 'the first card is at its spider\'s size, at the body\'s middle height over its sunk seat', `scale ${s.x.toFixed(3)}, sink ${sink.toFixed(4)} m`)
  const ct = spiders.cards.getColorAt(c.id, new THREE.Color())
  check(Math.abs(ct.r - c.tr) < 1e-6 && Math.abs(ct.g - c.tg) < 1e-6 && Math.abs(ct.b - c.tb) < 1e-6, 'and carries its spider\'s tint', `${c.tr.toFixed(3)} ${c.tg.toFixed(3)} ${c.tb.toFixed(3)}`)
  check(up.distanceTo(new THREE.Vector3(c.nx, c.ny, c.nz)) < 1e-5 && fwd.distanceTo(new THREE.Vector3(c.tx, c.ty, c.tz)) < 1e-5, 'its up is the surface normal and its face is its heading')
  check(spiders.stats.dropped === 0, 'no stone went from under anybody', `${spiders.stats.dropped} dropped`)
}

// --- the top of the climb, a stone gone from under a spider ---------------------
{
  // The band the wander folds into, read off a pillar spider's whole life rather than a hundred and twenty frames of it: every seat it will ever hold is on the pillar's own side, between its foot and the top of the climb, and the climb is used.
  const p = alive().find((c) => hostOf(c).name === 'pillar')
  const pillar = hostOf(p)
  const st = { u: 0, v: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, tx: 0, ty: 1, tz: 0, r: 1 }
  let top = -Infinity, foot = Infinity, offStone = 0, lost = 0
  for (let seg = 0; seg < 400; seg++) {
    if (spiders._seatAt(p, seg, st) === null) { lost++; continue }
    top = Math.max(top, st.y - GROUND); foot = Math.min(foot, st.y - GROUND)
    offStone = Math.max(offStone, offRock(pillar, st))
  }
  check(lost === 0 && top <= CLIMB_M + 1e-6 && foot >= 0 && top > 1.5 && offStone < 1e-4, `every seat of a pillar spider's life is on the stone, under the ${CLIMB_M} m climb, and the climb is used`, `${foot.toFixed(2)} to ${top.toFixed(2)} m, ${lost} nowhere to stand, off ${offStone.toExponential(2)} m`)
  // And the crawl between them keeps to it: half a minute on the pillar, never off the stone and never over the climb.
  let crawlTop = -Infinity, crawlOff = 0
  for (let f = 0; f < 1800; f++) {
    tick(spiders, ...nearTo(p), 1 / 60)
    crawlTop = Math.max(crawlTop, p.y - GROUND)
    crawlOff = Math.max(crawlOff, offRock(pillar, p))
  }
  check(crawlTop <= CLIMB_M + 0.01 && crawlOff < 1e-3 && p.y - GROUND >= 0, 'and half a minute of the crawl between them stays on the stone under the climb', `topped at ${crawlTop.toFixed(3)} m, off ${crawlOff.toExponential(2)} m`)
  // A spider lifted off its stone is back on it the next frame: its seat comes from its score, not from where it happens to be.
  const s = alive().find((c) => hostOf(c).name === 'sphere')
  const sphere = hostOf(s)
  s.x += s.nx; s.y += s.ny; s.z += s.nz
  tick(spiders, ...nearTo(s), 1 / 60)
  check(s.host !== null && offRock(sphere, s) < 1e-4, 'a spider lifted into the air is back on its stone the next frame, its seat being its score\'s and not its own', `off ${offRock(sphere, s).toExponential(2)} m`)
  tellRocks([sphere])
  tick(spiders, ...nearTo(s), 0)
  check(s.host !== null && hostOf(s) === sphere && offRock(sphere, s) < 1e-4 && s.y > GROUND, 'told its stone has stirred, it re-reads it and is back on the sphere', `off ${offRock(sphere, s).toExponential(2)} m`)
  // The sphere itself gone: every spider on it is taken away, and the slots come back.
  const onSphere = alive().filter((c) => hostOf(c).name === 'sphere')
  const freeBefore = spiders.free.length
  liveRocks = ROCKS.filter((b) => b.name !== 'sphere')
  tellRocks([sphere])
  // Each in turn within her cull, since only a simulated spider re-reads its stone.
  for (const c of onSphere) for (let f = 0; f < 12; f++) tick(spiders, ...nearTo(c), 0)
  check(onSphere.length > 0 && onSphere.every((c) => c.host === null) && spiders.stats.dropped === onSphere.length && spiders.free.length === freeBefore + onSphere.length, 'the sphere gone from under them, its spiders are taken away and their slots freed', `${onSphere.length} dropped`)
  check(![...spiders.tiles.values()].some((t) => [...t.hosts.values()].some((h) => h.spiders.some((c) => c.host === null))), 'and no host still lists one')
  check(alive().every((c) => offSurface(c) < 0.02), 'everyone else is where they were')
  liveRocks = ROCKS
}

// --- the ground spider: turned by water and its tether, and its flight ---------------------
{
  const g = alive().find((c) => c.host.kind === 'ground')
  // The tether is the band its seat wanders, not a turn at the edge: over four hundred spells -- hours of its life -- every seat it holds is dry ground within GROUND_ROAM_M of its point, and the band is used.
  const st = { u: 0, v: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, tx: 0, ty: 1, tz: 0, r: 1 }
  let far = 0, wet = 0, lost = 0
  for (let seg = 0; seg < 400; seg++) {
    if (spiders._seatAt(g, seg, st) === null) { lost++; continue }
    far = Math.max(far, Math.hypot(st.x - g.host.x, st.z - g.host.z))
    if (levelAt(st.x, st.z) !== null) wet++
  }
  check(lost === 0 && wet === 0 && far <= GROUND_ROAM_M + 1e-9 && far > GROUND_ROAM_M / 3, `every seat of a ground spider's life is dry ground within ${GROUND_ROAM_M} m of its point, and the roam is used`, `out to ${far.toFixed(2)} m, ${wet} wet, ${lost} nowhere to stand`)
  // And the crossing between two dry seats is read for water as it goes: a pool over the far half of the one it is on holds it at the last dry step rather than under the surface.
  windTo(spiders, () => nearTo(g), () => g.state === 'go' && g.phrase.dur - g.elapsed > 1)
  const { from, to } = g.phrase
  const leg = Math.hypot(to.u - from.u, to.v - from.v)
  POOL = { x: from.u + (to.u - from.u) * 0.75, z: from.v + (to.v - from.v) * 0.75, r: Math.max(0.05, leg * 0.3) }
  spiders._between(g, from, to, 1)
  check(leg > 0.05 && levelAt(g.x, g.z) === null && Math.hypot(g.x - from.u, g.z - from.v) < leg * 0.75, 'a crossing that dips into water holds at the last dry step of it', `${Math.hypot(g.x - from.u, g.z - from.v).toFixed(3)} m of a ${leg.toFixed(3)} m crossing`)
  // A pool over the eastern half of its whole roam: half a minute of crawling and never a wet frame.
  POOL = { x: g.host.x + GROUND_ROAM_M, z: g.host.z, r: GROUND_ROAM_M }
  let wetFrames = 0
  for (let f = 0; f < 1800; f++) { tick(spiders, ...nearTo(g), 1 / 60); if (levelAt(g.x, g.z) !== null) wetFrames++ }
  check(wetFrames === 0, 'and a pool over half its roam is never walked into', `${wetFrames} wet frames of 1800`)
  POOL = null
  // Her body a hand off: it bolts straight away from her, is heard, and calms once FLEE_TO_M off.
  tick(spiders, ...nearTo(g), 1 / 60)
  const her = [g.x - (0.2 + WALK.radius), GROUND + EYE, g.z]
  tick(spiders, ...her, 1 / 60)
  check(g.state === 'flee' && g.clip === 'run' && spiders.startled([])[0] === g && g.tx > 0.9 && Math.abs(g.ey - GROUND) < 1e-9, 'her feet a hand off, a ground spider bolts straight away from her at the run, heard as it sets off', `${g.state} heading tx ${g.tx.toFixed(2)}`)
  let frames = 0
  while (g.state === 'flee' && frames++ < 600) tick(spiders, ...her, 1 / 60)
  check(g.state !== 'flee' && Math.hypot(g.x - her[0], g.z - her[2]) - WALK.radius >= GROUND_FLEE_M - 0.15 && Math.abs(g.y - GROUND) < 1e-9, `and calms ${GROUND_FLEE_M} m off, still on the ground`, `${g.state} after ${frames} frames, ${(Math.hypot(g.x - her[0], g.z - her[2]) - WALK.radius).toFixed(2)} m off`)
  // Left alone it walks on rather than sitting: over ten seconds with her off at its card rung, a pause is the rare exception.
  let paused = 0
  for (let f = 0; f < 600; f++) { tick(spiders, ...nearTo(g), 1 / 60); if (g.state === 'pause') paused++ }
  check(paused < 60 && g.state !== 'flee', 'and, left alone, walks on with hardly a pause', `${paused} of 600 frames paused`)
  // Three of them from where they were placed, ten seconds each with her at its card rung: hardly a pause, a hand's breadth (a 10 cm spider walks a centimetre a second) or more crawled, never past the tether, off the ground or into the water.
  const ground = { frames: 0, paused: 0, strayed: 0, moved: 0, n: 0 }
  // Picked one at a time: her move to the next one's column can walk the tiles from under the ones not yet watched.
  const watched = new Set([g])
  for (let i = 0; i < 3; i++) {
    const c = alive().find((c) => c.host.kind === 'ground' && !watched.has(c))
    if (!c) break
    watched.add(c)
    const x0 = c.x, z0 = c.z
    ground.n++
    for (let f = 0; f < 600; f++) {
      tick(spiders, ...nearTo(c), 1 / 60)
      ground.frames++
      if (c.state === 'pause') ground.paused++
      if (Math.hypot(c.x - c.host.x, c.z - c.host.z) > GROUND_ROAM_M + 0.05 || Math.abs(c.y - GROUND) > 1e-9 || levelAt(c.x, c.z) !== null) ground.strayed++
    }
    if (Math.hypot(c.x - x0, c.z - z0) > 0.05) ground.moved++
  }
  check(ground.n === 3 && ground.paused < ground.frames * 0.1 && ground.moved === ground.n, 'three more ground spiders hardly ever stop, and every one crawls a hand\'s breadth or more in ten seconds', `${ground.paused} of ${ground.frames} frames paused, ${ground.moved} of ${ground.n} moved`)
  check(ground.strayed === 0, `none strayed past ${GROUND_ROAM_M} m from its point, left the ground or walked into the water`, `${ground.strayed} strayed frames`)
}

// --- a peer's body startles one too ---------------------------------------------
{
  // Her own head is straight overhead, metres up and no threat; the peer stands beside the spider. Nothing about this client's player moves, so a flight here is the peer's doing.
  const c = alive().find((x) => x.host.kind === 'ground' && x.state !== 'flee')
  const peerAt = (x, y, z, foot) => [{ x, y, z, foot, by: 'peer' }]
  windTo(spiders, () => nearTo(c), () => c.state !== 'flee')
  check(c.state !== 'flee', 'a spider with only her overhead is not fleeing')
  // A peer whose head is three metres up and whose feet are unknown is a head and nothing else: standing over the spider it is out of FLEE_M of it.
  tick(spiders, ...nearTo(c), 1 / 60, peerAt(c.x - 0.4, c.y + 3, c.z, NaN))
  check(c.state !== 'flee', 'and a peer that sends no foot is its head alone, which three metres up startles nobody')
  // The same peer with its feet on the ground, a hand from the spider, and standing still while it runs: a body from its feet to its head.
  const stand = peerAt(c.x - 0.4, c.y + 1.6, c.z, c.y)
  tick(spiders, ...nearTo(c), 1 / 60, stand)
  check(c.state === 'flee' && c.clip === 'run' && spiders.startled([]).includes(c) && c.tx > 0.9, 'but standing beside it, it bolts from the peer and not from her, and is heard', `${c.state} heading tx ${c.tx.toFixed(2)}`)
  let frames = 0
  while (c.state === 'flee' && frames++ < 900) tick(spiders, ...nearTo(c), 1 / 60, stand)
  const off = Math.hypot(c.x - stand[0].x, c.z - stand[0].z) - WALK.radius
  check(c.state !== 'flee' && frames < 900 && off >= GROUND_FLEE_M - 0.15, `and calms ${GROUND_FLEE_M} m off the peer, as it would off her`, `${c.state} after ${frames} frames, ${off.toFixed(2)} m off`)
  // And a head alone is a body where it is: a peer's head down at the spider startles it with no foot sent.
  const d = alive().find((x) => x.host.kind === 'ground' && x !== c)
  windTo(spiders, () => nearTo(d), () => d.state !== 'flee')
  const crouch = peerAt(d.x - 0.4, d.y, d.z, NaN)
  tick(spiders, ...nearTo(d), 1 / 60, crouch)
  check(d.state === 'flee', 'a peer\'s head down at a spider startles it with no foot of its own')
  // Left calm again, so the checks below meet the wood as they found it.
  let calming = 0
  while (d.state === 'flee' && calming++ < 900) tick(spiders, ...nearTo(d), 1 / 60, crouch)
  check(d.state !== 'flee', 'and it calms once away from that head too', `after ${calming} frames`)
}

// --- the ear hears the spiders --------------------------------------------------
// bodies() is what the ambience reads for the crawl loop: the slots themselves, `speed > 0` on the ones on the move, a pause at speed 0.
{
  home()
  const w = alive().find((c) => c.host.kind === 'tree')
  windTo(spiders, () => nearTo(w), () => w.state === 'go')
  const listed = spiders.bodies([])
  check(listed.length === alive().length && listed.includes(w) && w.speed > 0, 'every seated spider is listed, the walker at its pace', `${listed.length} of ${alive().length}`)
  windTo(spiders, () => nearTo(w), () => w.state === 'pause')
  check(w.speed === 0 && spiders.bodies([]).includes(w), 'the scoot over, the walker sits at speed 0 and stays listed')
  spiders.batch.visible = false
  check(spiders.bodies([]).length === 0, 'a hidden layer lists nobody')
  spiders.batch.visible = true
}

// --- near: the tiers, the legs, the rear-up ------------------------------------------------
{
  home()
  const target = alive().find((c) => c.host.kind === 'tree')
  const at = (d) => [target.x + target.nx * d, target.y, target.z + target.nz * d]
  // Out along the normal, so the distance is exactly d.
  let her = at(0)
  const tiersAt = (d, frames = 2) => {
    for (let f = 0; f < frames; f++) { her = at(d); tick(spiders, ...her, 1 / 60) }
    return target.lod
  }
  const drawn = () => spiders.stats.meshes.reduce((a, b) => a + b, 0) + spiders.cardCount
  // A flight steps on the world's ticks, so mid-tick the drawn pose runs on along the heading by what is left of the step, its legs with it.
  const lead = (c) => (c.state === 'flee' ? c.speed * TICK_S * c.alpha : 0)
  const seat = (c) => { const sink = SINK * spiders.bodyH * c.size / spiders.span, d = lead(c); return new THREE.Vector3(c.x + c.tx * d - c.nx * sink, c.y + c.ty * d - c.ny * sink, c.z + c.tz * d - c.nz * sink) }
  const gaitOf = (c) => { const d = lead(c); return d > 0 ? (c.gait + (2 * Math.PI * d * spiders.span) / (c.size * STRIDE.run)) % (2 * Math.PI) : c.gait }
  /** The instance of tier k standing where the spider is, or -1. */
  const instanceOf = (k, c) => {
    const a = spiders.meshes[k].instanceMatrix.array
    const p = seat(c)
    for (let i = 0; i < spiders.meshes[k].count; i++) if (Math.abs(a[i * 16 + 12] - p.x) < 1e-5 && Math.abs(a[i * 16 + 13] - p.y) < 1e-5 && Math.abs(a[i * 16 + 14] - p.z) < 1e-5) return i
    return -1
  }
  // Well inside its own top rung -- a spider is a hand's breadth across, so that is centimetres and not metres, which is inside FLEE_M and sets it running: on the move either way, so its legs swing for the matrix check and it is not reared up. Held a tenth of a second, which is ticks of the flight and not one part-tick frame, so the swing has eased up off nothing.
  const close = rungReach(target.size, 0) / 2
  const t1 = tiersAt(close, 6)
  const i1 = instanceOf(0, target)
  check(t1 === 0 && i1 >= 0 && spiders.meshes[0].count >= 1, `${close.toFixed(2)} m off, the spider is an instance of the mesh`, `tier ${t1}, instance ${i1}`)
  {
    const m = new THREE.Matrix4().fromArray(spiders.meshes[0].instanceMatrix.array, i1 * 16)
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
    m.decompose(p, q, s)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q)
    const k = target.size / spiders.span
    check(Math.abs(s.x - k) < 1e-6 && up.distanceTo(new THREE.Vector3(target.nx, target.ny, target.nz)) < 1e-5 && fwd.distanceTo(new THREE.Vector3(target.tx, target.ty, target.tz)) < 1e-5, 'the instance stands where the spider is at its size, its up the bark\'s normal and its nose along its heading')
    const g = spiders.gaits[0].array
    check(Math.abs(g[i1 * 2] - gaitOf(target)) < 1e-6 && Math.abs(g[i1 * 2 + 1] - target.amp) < 1e-6 && target.amp > 0, 'and carries its gait: the phase and a swing', `phase ${gaitOf(target).toFixed(3)} amp ${target.amp.toFixed(4)}`)
    const t = spiders.meshes[0].instanceColor.array
    check(Math.abs(t[i1 * 3] - target.tr) < 1e-6 && Math.abs(t[i1 * 3 + 1] - target.tg) < 1e-6 && Math.abs(t[i1 * 3 + 2] - target.tb) < 1e-6, 'and its tint', `${target.tr.toFixed(3)} ${target.tg.toFixed(3)} ${target.tb.toFixed(3)}`)
  }
  // The phase runs one cycle a stride of the seat, at whatever pace the scoot it is on was dealt. Her body that close set it fleeing; back on its own crossing with her 2 m off, out of FLEE_M of it.
  {
    // She stands still for it: a spider fleeing a head that keeps stepping round the trunk to face it never gets anywhere to calm down.
    const spot = at(2)
    windTo(spiders, () => spot, () => target.state === 'go' && target.elapsed > AMP_EASE_S && target.phrase.dur - target.elapsed > 0.5)
    const was = target.gait
    const { speed, clip } = target
    tiersAt(2, 1)
    const turned = (target.gait - was + 2 * Math.PI) % (2 * Math.PI)
    check(target.state === 'go' && speed > 0 && Math.abs(turned - (2 * Math.PI * speed * (1 / 60) * spiders.span) / (target.size * STRIDE[clip])) < 1e-9, 'a frame\'s scoot turns the phase by that step over the stride', `${turned.toFixed(4)} rad at ${speed.toFixed(4)} m/s`)
  }
  const simulated = () => alive().filter((c) => c.rung < CARD_RUNGS).length
  check(alive().every((c) => (c.rung < MESH_RUNGS) === (c.lod === 0)) && drawn() === simulated() && spiders.stats.meshes[target.lod] >= 1, 'every spider on a mesh rung is a mesh and every one on the card rung a card, each drawn once, and the culled not at all', `tiers ${spiders.stats.meshes.join('/')}, ${spiders.cardCount} cards, ${simulated()} of ${alive().length} simulated`)
  // The four mesh rungs are all the one mesh: on the second and at the end of the fourth alike.
  const mid = rungReach(target.size, 1) * Math.SQRT2, last = rungReach(target.size, MESH_RUNGS - 1) * 0.95
  const tMid = tiersAt(mid), rMid = target.rung, iMid = instanceOf(0, target)
  check(tMid === 0 && rMid === 2 && iMid >= 0, `at ${mid.toFixed(2)} m, on the second rung, it is the one mesh`, `tier ${tMid}, rung ${rMid} for a ${target.size.toFixed(2)} m spider`)
  const tLast = tiersAt(last)
  check(tLast === 0 && target.rung === MESH_RUNGS - 1 && instanceOf(0, target) >= 0, `and at ${last.toFixed(2)} m, on the fourth, still`, `tier ${tLast}, rung ${target.rung}`)
  // Stepping past the mesh rungs: the next frame it is a card, and NOTHING is drawn twice. Past the card rung it is gone, and frozen.
  const cardAt = rungReach(target.size, MESH_RUNGS - 1) * 1.15
  const tCard = tiersAt(cardAt, 1)
  check(tCard === LOD_TIERS && target.rung === MESH_RUNGS && instanceOf(0, target) < 0 && drawn() === simulated(), `at ${cardAt.toFixed(2)} m, past the fourth rung by more than its hysteresis, it is a card the next frame, a mesh or a card and never both`, `tiers ${spiders.stats.meshes.join('/')}, ${spiders.cardCount} cards, ${simulated()} simulated`)
  const cullAt = rungReach(target.size, MESH_RUNGS) * 1.15
  const wasAt = [target.x, target.y, target.z]
  for (let f = 0; f < 2; f++) tick(spiders, target.x, target.y + cullAt, target.z, 1 / 60)
  check(target.rung === CARD_RUNGS && target.x === wasAt[0] && target.y === wasAt[1] && target.z === wasAt[2] && drawn() === simulated() && instanceOf(0, target) < 0, `at ${cullAt.toFixed(2)} m, past the card rung, it is neither drawn nor simulated`, `rung ${target.rung}, ${drawn()} drawn of ${alive().length}`)
  // Reared up when she is close and sitting, the instance pitched nose-up about its seat; back to its business, and flat, when she goes. Caught at the start of a sit long enough to hold through the ease.
  windTo(spiders, () => at(3), () => target.state === 'pause' && target.phrase.dur - target.elapsed > 4)
  tiersAt(1.0, 3)
  check(target.clip === 'alert' && target.rear > 0 && target.rear < 1, 'a sitting spider with her head a metre off is alert and rearing', `rear ${target.rear.toFixed(3)}`)
  tiersAt(1.0, 120)
  {
    const i = instanceOf(target.lod, target)
    const m = new THREE.Matrix4().fromArray(spiders.meshes[target.lod].instanceMatrix.array, i * 16)
    const q = new THREE.Quaternion()
    m.decompose(new THREE.Vector3(), q, new THREE.Vector3())
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q)
    const n = new THREE.Vector3(target.nx, target.ny, target.nz), t = new THREE.Vector3(target.tx, target.ty, target.tz)
    check(target.rear === 1 && i >= 0 && Math.abs(up.angleTo(n) - REAR_RAD) < 1e-5 && Math.abs(fwd.angleTo(t) - REAR_RAD) < 1e-5 && fwd.dot(n) > 0 && Math.abs(up.dot(new THREE.Vector3().crossVectors(n, t.clone().negate()))) < 1e-6, `two seconds on it is fully reared: the instance pitched ${REAR_RAD} rad nose-up off the bark about its seat`, `rear ${target.rear}, up off normal ${up.angleTo(n).toFixed(3)} rad`)
    check(target.amp === 0, 'and its legs hold still while it rears', `amp ${target.amp}`)
  }
  tiersAt(3, 3)
  check(target.clip !== 'alert' && target.rear < 1, 'and drops it when she steps back, easing down', `${target.clip} rear ${target.rear.toFixed(3)}`)
  tiersAt(3, 120)
  check(target.rear === 0, 'flat again two seconds on')
  // Her BODY closer than FLEE_M -- here her waist, her head a metre off -- and it flees: at FLEE_HASTE times the run, heard once as it sets off, for the far side of the trunk and the top of the climb.
  const run = (c, her, frames) => { for (let f = 0; f < frames; f++) tick(spiders, ...her, 1 / 60) }
  const bodyDist = (c, her) => Math.hypot(c.x - her[0], Math.max(0, c.y - her[1], her[1] - EYE - c.y), c.z - her[2]) - WALK.radius
  const flee = (c) => {
    // The spider stood a metre up its host and given a life from there (the calm after a flight takes the same path), and her coming from afar to stand on the ground a hand off the surface, so the nearest point of her is level with it and her crown is under the top of the climb.
    if (c.host.kind === 'tree') { c.h = c.host.hLo + 1; spiders._placeTree(c) }
    spiders._rekey(c, clocks.get(spiders))
    const her = [c.x + c.nx * (0.2 + WALK.radius), GROUND + EYE, c.z + c.nz * (0.2 + WALK.radius)]
    tick(spiders, c.x + c.nx * 5, her[1], c.z + c.nz * 5, 1 / 60)
    tick(spiders, ...her, 1 / 60)
    const fled = spiders.startled([])
    // Toward the nearest point of her body, level with the spider.
    const away = c.tx * (her[0] - c.x) + c.tz * (her[2] - c.z)
    tick(spiders, ...her, 1 / 60)
    return { her, fled, away, twice: spiders.startled([]).length, still: c.state === 'flee' }
  }
  const t = flee(target)
  // The run gait is STRIDE.run a 0.42 s cycle (spiders.js GAIT), at the body's scale.
  const runSpeed = (STRIDE.run / 0.42) * target.size / spiders.span
  check(target.state === 'flee' && target.clip === 'run', `her body 0.2 m off and her head ${Math.hypot(0.2 + WALK.radius, GROUND + EYE - target.y).toFixed(2)} m off, the spider flees at the run`, `${target.state} ${target.clip}`)
  {
    // The drawn phase over a stretch of frames, against the ground the flight covers in that stretch -- ticks stepped and the part-tick lead alike -- so it holds whatever the frames fall on. Under half a cycle of it, so the turn does not wrap.
    const was = gaitOf(target), t0 = target.tick + target.alpha
    run(target, t.her, 3)
    const turned = (gaitOf(target) - was + 2 * Math.PI) % (2 * Math.PI)
    const crossed = target.speed * (target.tick + target.alpha - t0) * TICK_S
    check(Math.abs(target.speed - FLEE_HASTE * runSpeed) < 1e-9 && crossed > 0 && Math.abs(turned - (2 * Math.PI * crossed * spiders.span) / (target.size * STRIDE.run)) < 1e-9, `${FLEE_HASTE} times as fast as its run, the legs cycling ${FLEE_HASTE} times as fast to match`, `${target.speed.toFixed(3)} m/s, ${(turned / (2 * Math.PI) / (crossed / target.speed)).toFixed(2)} cycles a second`)
  }
  check(t.fled.length === 1 && t.fled[0] === target && t.twice === 0 && t.still, 'it is listed as startled the frame it sets off and never again while it runs')
  check(t.away < 0.05 && target.ty > 0.3, 'it makes for the far side of the trunk and the top of the climb, not toward her', `heading ty ${target.ty.toFixed(2)}, toward her ${t.away.toFixed(2)}`)
  // She stands there: it keeps running up past her, gaining nothing on her body until it clears her crown, and calms where it is once it is there, and does not bolt again while she stays.
  const h0 = target.h, d1 = bodyDist(target, t.her)
  run(target, t.her, 60)
  check(target.state === 'flee' && target.h > h0 + 0.15, 'a second on it is still running, up the trunk past her', `${h0.toFixed(2)} -> ${target.h.toFixed(2)} m up`)
  // Through to the frame the flight ends: it takes up a life from where it stopped, so it is still there that frame.
  let fleeing = 0
  while (target.state === 'flee' && fleeing++ < 20 * 60) run(target, t.her, 1)
  const d2 = bodyDist(target, t.her)
  check(fleeing < 20 * 60 && target.state !== 'flee' && target.clip !== 'run' && d2 < FLEE_TO_M && d2 > d1 + 0.5 && target.h > target.host.hHi - 0.1, `having got as far as the trunk allows -- the top of the climb, the far side -- it calms down there, off the run`, `${target.state} at ${d2.toFixed(2)} m, ${target.h.toFixed(2)} m up of ${target.host.hHi.toFixed(2)}`)
  run(target, t.her, 60)
  check(target.state !== 'flee' && spiders.startled([]).length === 0, 'and does not bolt again while she stands under it')
  // She steps back and returns: it bolts again, once.
  const back = [t.her[0] + target.nx * 2, t.her[1], t.her[2] + target.nz * 2]
  run(target, back, 5)
  const again = flee(target)
  check(target.state === 'flee' && again.fled.length === 1, 'she steps back and comes again, and it bolts again')
  // Mid-flight she is suddenly FLEE_TO_M off: it calms at once.
  const off = [target.x + target.nx * (FLEE_TO_M + WALK.radius + 0.5), GROUND + EYE, target.z + target.nz * (FLEE_TO_M + WALK.radius + 0.5)]
  run(target, off, 1)
  check(target.state === 'pause', `and calms the moment she is ${FLEE_TO_M} m off`, target.state)
  // A rock spider flees the same way, along its face.
  const p = alive().find((c) => hostOf(c).name === 'pillar')
  const r = flee(p)
  check(p.state === 'flee' && r.fled[0] === p && r.away < 0.05 && Math.abs(p.tx * p.nx + p.ty * p.ny + p.tz * p.nz) < 1e-6 && Math.abs(Math.hypot(p.tx, p.ty, p.tz) - 1) < 1e-6, 'a rock spider flees too, along its face and not toward her', `toward her ${r.away.toFixed(2)}`)
  // Her head alone, high over a spider at her feet, is not her body: no flight, only the rear-up.
  const low = alive().find((c) => c !== target && c !== p && c.host.kind === 'tree') ?? target
  tick(spiders, low.x + low.nx * (0.2 + WALK.radius), low.y + EYE - 0.1, low.z + low.nz * (0.2 + WALK.radius), 1 / 60)
  check(low.state === 'flee', 'her feet beside a spider low on the trunk, her head far above it, it flees her feet', low.state)
  let threw = false
  try { spiders.update(0, GROUND, 0, 1 / 60, GROUND + 1) } catch { threw = true }
  check(threw, 'feet over her head throws')
  spiders.batch.visible = false
  flee(target)
  check(spiders.startled([]).length === 0 && target.state === 'flee', 'a hidden layer lists no startled spider')
  spiders.batch.visible = true
  // A spider's matrix is rebuilt only when it has moved or turned: a paused rock spider whose stone has not stirred writes nothing new.
  const still = alive().find((c) => c.host.kind === 'rock' && c !== p)
  windTo(spiders, () => nearTo(still), () => still.state === 'pause' && still.rear === 0 && still.phrase.dur - still.elapsed > 2)
  tick(spiders, ...nearTo(still), 1 / 60)
  let writes = 0
  const kept = still.m.slice()
  // Every index write to its matrix counted; reads go to the array itself, whose getters want it and not the proxy as their receiver.
  still.m = new Proxy(still.m, { set(m, k, v) { writes++; m[k] = v; return true }, get(m, k) { const v = m[k]; return typeof v === 'function' ? v.bind(m) : v } })
  const scan = spiders._scan
  let scans = 0
  spiders._scan = function (t) { scans++; return scan.call(this, t) }
  for (let f = 0; f < 44; f++) tick(spiders, ...nearTo(still), 1 / 60)
  delete spiders._scan
  check(scans === 0, 'and no tile is scanned again while no tree or rock has stirred', `${scans} scans in 44 frames`)
  check(writes === 0 && !still.dirty && kept.every((v, i) => v === still.m[i]), 'a sitting spider keeps its matrix from frame to frame rather than composing it again', `${writes} writes over 44 frames`)
}

// --- at an eighth of her size a spider near her runs at her and bites -------------
{
  const hits = []
  const k = new Spiders(scene, height, water, { seed: 34, trees, rocks, cards: new LitterCards(4096), assets: makeAsset(), harm: (n) => hits.push(n) })
  k.place(0, 0)
  tick(k, 0, GROUND + 3, 0, 1 / 60)
  const c = alive(k).find((s) => s.host.kind === 'ground')
  const her = [c.x + 1.5, GROUND + EYE, c.z]
  const run = (s) => { for (let f = 0; f < s * 60; f++) tick(k, ...her, 1 / 60) }
  run(1)
  check(c.state !== 'hunt' && hits.length === 0, 'her full size 1.5 m off, it pays her no mind', c.state)
  k.sized(0.125)
  run(12)
  const off = Math.hypot(c.x - her[0], c.z - her[2])
  check(c.state === 'hunt' && off <= c.size + 0.01 && hits.length >= 2 && hits.every((n) => n === HUNT.harm), `at an eighth of her size it runs to her and bites, ${HUNT.harm} a bite`, `${c.state} ${off.toFixed(2)} m off, bites ${hits.join(' ')}`)
  k.sized(1)
  run(1)
  check(c.state !== 'hunt', 'grown, it gives up the hunt', c.state)
  k.dispose()
}

// --- two clients see the one wood -----------------------------------------------
// Before the hands below: `taken` is a module-global, and a spider caught there would be missing from every wood rolled after.
{
  // Her head three metres up over the middle of the wood: everything near is simulated, and her body is out of FLEE_M of all of it, so nothing here is on a flight until the drop below sets one off.
  const HEAD = GROUND + 3
  const frame = (k, t) => k.update(0, HEAD, 0, t, HEAD - EYE)
  const pose = (of) => alive(of).map((c) => `${c.key}|${c.x.toFixed(9)},${c.y.toFixed(9)},${c.z.toFixed(9)}|${c.tx.toFixed(9)},${c.ty.toFixed(9)},${c.tz.toFixed(9)}|${c.state}|${c.clip}|${c.gait.toFixed(9)},${c.amp.toFixed(9)}`).sort().join('\n')
  const make = () => { const k = new Spiders(scene, height, water, { seed: 34, trees, rocks, cards: new LitterCards(4096), assets: makeAsset() }); k.place(0, 0); return k }
  const slow = make()
  const fast = make()
  // One at 24 fps from the wood's first second; one at 144 with a stutter every seventh frame, joining at the same second.
  let a = 4000
  frame(slow, a)
  for (let f = 0; f < 24 * 90; f++) { a += 1 / 24; frame(slow, a) }
  frame(slow, 4090)
  let b = 4000
  frame(fast, b)
  for (let f = 0; f < 900; f++) { b += f % 7 === 0 ? 0.4 : 1 / 144; frame(fast, b) }
  frame(fast, 4090)
  check(pose(slow) === pose(fast) && alive(slow).length > 0, 'two clients on different frame rates draw the same wood at the same world second', `${alive(slow).length} spiders`)
  check(alive(slow).every((c) => c.state !== 'flee'), 'and nobody was startled into a flight over the ninety seconds')
  const joined = make()
  frame(joined, 4090)
  check(pose(joined) === pose(slow), 'and so does one meeting the wood at that second, from its first frame')
  // One that walks up mid-scoot, half a spell later, still agrees.
  const late = make()
  frame(late, 4103.5)
  frame(slow, 4103.5)
  check(pose(late) === pose(slow), 'and one arriving in the middle of a scoot crawls the rest of it the same')
  check(alive(slow).some((c) => c.state === 'go'), 'and a spider was mid-scoot at that second', `${alive(slow).filter((c) => c.state === 'go').length} of ${alive(slow).length}`)
  check(slow.pending().length === 0 && typeof slow.applyLured !== 'function', 'and a spider on its plan owes the room nothing: no anchor, no lured set')
  check(slow.rand === undefined, 'and nothing in a spider\'s life is dealt off dice this client keeps -- the layer holds none: every roll is off the spider\'s own name, or off the ground it stands on')

  // The one thing a spider does send: the release, without which a peer watches it go into a hand and never land.
  const loose = (of) => alive(of).filter((c) => c.member === -1)
  const looseDress = (of) => loose(of).map((c) => `${c.key}|${c.x.toFixed(9)},${c.y.toFixed(9)},${c.z.toFixed(9)}|${c.size.toFixed(9)},${c.tr.toFixed(9)},${c.tg.toFixed(9)},${c.tb.toFixed(9)},${c.gait0.toFixed(9)}|${c.state}|${c.ex.toFixed(9)},${c.ez.toFixed(9)}`).sort().join('\n')
  const rec = { kind: 'spider', size: 0.317, color: [0.61, 0.33, 0.22], attrs: { aGait: [1.23] } }
  // Let go at arm's length in front of her, as a hand lets one go: a spider dropped further off than it flees is already where it wants to be and never runs.
  check(slow.release(rec, 0.0004, GROUND + 1, 0.6004, { x: 0.0004, y: HEAD, z: 0 }, 4103.5), 'a spider let go here is let go')
  const owed = slow.pending()
  check(owed.length === 1 && slow.pending().length === 0, 'and is owed to the room once', `${owed.length} anchor`)
  const drop = owed[0]
  check(drop[0].startsWith('sp:') && /^[a-z0-9:,-]{1,32}$/.test(drop[0]) && drop[7] === 'drop' && drop[8] === null && Number.isInteger(drop[6]), 'as one anchor in mode drop under the spiders\' prefix', drop[0])
  check(JSON.stringify(drop).length <= 256, 'inside the relay\'s 256 bytes', `${JSON.stringify(drop).length} bytes`)
  drop[8] = 'peer'
  // The peer hears of it two tenths of a second late, its own frame already past the drop: the flight starts at the second on the wire either way, and the ticks it missed are caught up on its next frame.
  frame(late, 4103.7)
  late.apply(drop, 4103.7)
  check(loose(late).length === 1 && late.pending().length === 0, 'the peer told of it lets the same spider go, and owes it nobody')
  check(looseDress(late) === looseDress(slow), 'on the same key, in the same tint, bolting for the same spot', loose(slow)[0].key)
  late.apply(drop, 4103.7)
  check(loose(late).length === 1, 'and a second telling -- a fresh welcome -- lets no second spider go')
  slow.apply(drop, 4103.5)
  check(loose(slow).length === 1, 'nor does her own drop come back to her')
  // And then the bolt itself, on two frame rates: it runs on the world's ticks off the second on the wire, and every roll in it -- the heading's jitter, a bounce off a wall -- is drawn off the spider's own name and the tick, so the two clients run it stride for stride.
  const flight = (of) => loose(of).map((c) => `${c.key}|${c.state}|${c.clip}|${c.tick},${c.alpha.toFixed(9)}|${c.x.toFixed(9)},${c.y.toFixed(9)},${c.z.toFixed(9)}|${c.tx.toFixed(9)},${c.ty.toFixed(9)},${c.tz.toFixed(9)}|${c.gait.toFixed(9)},${c.amp.toFixed(9)}|${c.ex.toFixed(9)},${c.ey.toFixed(9)},${c.ez.toFixed(9)}`).sort().join('\n')
  const spot = [loose(slow)[0].x, loose(slow)[0].z]
  let c1 = 4103.5, c2 = 4103.7
  const wind = (to) => {
    while (c1 + 1 / 30 < to) { c1 += 1 / 30; frame(slow, c1) }
    while (c2 + 1 / 111 < to) { c2 += 1 / 111; frame(late, c2) }
    c1 = c2 = to; frame(slow, to); frame(late, to)
  }
  wind(4104.3)
  check(loose(slow)[0].state === 'flee' && flight(late) === flight(slow), 'the two run it stride for stride: mid-bolt, a second on, the one spider is on the one spot at the one point of its stride', `${Math.hypot(loose(slow)[0].x - spot[0], loose(slow)[0].z - spot[1]).toFixed(2)} m out`)
  wind(4123.5)
  check(loose(slow)[0].state !== 'flee' && Math.hypot(loose(slow)[0].x - spot[0], loose(slow)[0].z - spot[1]) > 0.5, 'the bolt runs out and it calms where it got to', `${loose(slow)[0].state} ${Math.hypot(loose(slow)[0].x - spot[0], loose(slow)[0].z - spot[1]).toFixed(2)} m out`)
  check(flight(late) === flight(slow) && pose(late) === pose(slow), 'and twenty seconds on the two still hold it on the one spot, calmed on the same tick and on the same life since')
  // A drop out where this client holds no tile: refused, and that client never sees that spider.
  const away = { x: POND.x + 400, z: POND.z + 400 }
  check(!late.tiles.has(Math.floor(away.x / TILE) * 0x10000 + Math.floor(away.z / TILE)), 'and no tile is resident four hundred metres out')
  late.apply([drop[0], 4123.5, away.x, GROUND, away.z, 0, 0, 'drop', 'peer', away.x + 1, away.z, 0.3, 0.5, 0.5, 0.5, 0], 4123.5)
  check(loose(late).length === 1, 'where a drop lets no spider go')
  slow.dispose(); fast.dispose(); joined.dispose(); late.dispose()
}

// --- her hand: a spider picked off its host, the host never regrowing it, one let go of fleeing on the ground --
{
  const k = new Spiders(scene, height, water, { seed: 34, trees, rocks, cards: new LitterCards(4096), assets: makeAsset() })
  k.place(0, 0)
  const c = alive(k).find((g) => g.host.kind === 'tree')
  const host = c.host
  check(k.pickAt(c.x, c.y, c.z, 0.3) === null, 'a spider not yet on the ladder is not picked')
  // Her head over it: the tiles about it fill, so the count is taken after.
  tick(k, ...nearTo(c), 1 / 60)
  const before = alive(k).length
  const hit = k.pickAt(c.x + c.nx * 0.1, c.y + c.ny * 0.1, c.z + c.nz * 0.1, 0.3)
  check(hit !== null && hit.c === c && hit.size === c.size, 'a drawn one is, from a hand just off the bark', hit ? `${hit.dist.toFixed(3)} m` : 'null')
  const rec = k.take(hit)
  check(rec.kind === 'spider' && rec.size === c.size && rec.geometry === k.asset.tiers[MESH_TIER] && rec.material === k.material && rec.attrs.aGait[1] === 0 && rec.color[0] === c.tr && rec.scale[0] === rec.scale[1] && rec.stowable === true, 'take hands back the record', JSON.stringify({ size: rec.size, scale: rec.scale[0] }))
  const g0 = k.drawn('aGait', rec)
  await new Promise((r) => setTimeout(r, 50))
  const g1 = k.drawn('aGait', rec)
  check(g0[1] < 0 && g1[1] < 0 && g1[0] > g0[0], 'held, its legs squirm: a negative swing whose phase runs on', `${g0.map((v) => v.toFixed(2))} then ${g1.map((v) => v.toFixed(2))}`)
  const { geometry: _g, material: _m, ...slot } = rec
  check(k.dress(slot).geometry === rec.geometry && k.dress(slot).material === rec.material, 'dress puts the packed record back on the mesh tier and material')
  k.loaded = false
  check(k.dress(slot) === null, 'and is null before the asset lands')
  k.loaded = true
  let wrong = false
  try { k.dress({ ...slot, kind: 'crab' }) } catch { wrong = true }
  check(wrong, 'and throws for another kind')
  check(c.host === null && !host.spiders.includes(c) && alive(k).length === before - 1, 'and the spider is off its trunk')
  const again = new Spiders(scene, height, water, { seed: 34, trees, rocks, cards: new LitterCards(4096), assets: makeAsset() })
  again.place(0, 0)
  tick(again, ...nearTo(c), 1 / 60)
  // By host and place in its group, which a flee does not change.
  const key = (of) => alive(of).map((g) => `${g.host.kind},${g.host.x},${g.host.z},${g.member},${g.size.toFixed(4)}`).sort().join('|')
  check(key(again) === key(k) && alive(again).length === before - 1, 'the trunk regrows without it, and nothing else moved', `${alive(again).length} of ${before}`)
  {
    // A peer's pick: evicted by host and member within the registry's tolerance; another member's key, a foreign key, an empty spot and a place once emptied are false.
    const e = alive(again)[0]
    const eh = e.host
    const n0 = alive(again).length
    check(again.evict(`spider:${eh.kind}${e.member + 100}`, eh.x, eh.z) === false && again.evict('butterfly', eh.x, eh.z) === false && again.evict(`spider:${eh.kind}${e.member}`, eh.x + 5, eh.z) === false && alive(again).length === n0, 'evict is false for another member, a foreign key or an empty spot')
    check(again.evict(`spider:${eh.kind}${e.member}`, eh.x + 0.03, eh.z - 0.03) === true && e.host === null && !eh.spiders.includes(e) && alive(again).length === n0 - 1 && taken.has(`spider:${eh.kind}${e.member}`, eh.x, eh.z), 'evict picks the spider a peer took off its host and records the place')
    check(again.evict(`spider:${eh.kind}${e.member}`, eh.x, eh.z) === false, 'and is false for the place once emptied')
  }
  again.dispose()
  // Let go on open ground: it runs from her.
  const head = { x: 20, y: GROUND + EYE, z: 20, yaw: 0 }
  const ok = k.release(rec, 20.2, GROUND + 1, 20, head)
  const loose = alive(k).find((g) => g.member === -1)
  check(ok && loose && loose.host.kind === 'ground' && loose.size === rec.size && loose.state === 'flee', 'release puts it on the ground under the hand, fleeing', loose ? loose.state : 'none')
  check(Math.abs(loose.y - GROUND) < 0.1 && Math.abs(loose.x - 20.2) < 0.01, 'where the hand was', `${loose.x.toFixed(2)}, ${loose.y.toFixed(2)}`)
  const d0 = Math.hypot(loose.x - head.x, loose.z - head.z)
  for (let i = 0; i < 5 * 60; i++) tick(k, head.x, head.y, head.z, 1 / 60)
  const d1 = Math.hypot(loose.x - head.x, loose.z - head.z)
  check(d1 > d0 + 0.5, 'it runs from her feet', `${d0.toFixed(2)} to ${d1.toFixed(2)} m in 5 s`)
  check(k.release({ ...rec, kind: 'spider' }, POND.x, GROUND, POND.z, head) === false, 'and is refused over the water')
  k.dispose()
}

spiders.dispose()
check(spiders.batch.parent === null, 'dispose takes the batch out of the scene')

console.log(`\n${failures === 0 ? 'all spider checks passed' : `${failures} FAILED`}\n`)
process.exit(failures === 0 ? 0 : 1)
