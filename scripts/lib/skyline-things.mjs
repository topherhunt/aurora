// Everything that stands still on the ground, as the skyline bake (scripts/bake-skyline.mjs) draws it: a flat list of upright shapes, for the overworld and for each leafkin village. Placed by the game's own code, so the water reflects what is there.
import { fileURLToPath } from 'node:url'
import THREE from '../../src/three-instance.js'
import { readGlbChunks } from '../../tools/tripo-pack.mjs'
import { buildRockBank } from '../../src/props/rock-bank.js'
import { keyHash } from '../../src/sim/score.js'
import { mulberry32 } from '../../src/sim/mathx.js'
import { FOREST_TINT } from '../../src/terrain/terrain-material.js'
import { ROCK_TILE_MEAN, buildTextureArray } from '../../src/textures.js'
import { CASTLE, castleLayout } from '../../src/v2/castles/layout.js'
import { SEED } from '../../src/v2/config.js'
import { V2Height } from '../../src/v2/height/field.js'
import { RELIEF_SHIPPED } from '../../src/v2/height/relief.js'
import { BiomeField } from '../../src/v2/layers/biome.js'
import { toWorld } from '../../src/v2/layers/castles.js'
import { POST_HEIGHT, TOWER } from '../../src/v2/layers/labyrinths.js'
import { Layers } from '../../src/v2/layers/layers.js'
import { STONE_BRIDGE } from '../../src/v2/layers/roads.js'
import { PLANK, SCAFFOLD, levelY } from '../../src/v2/layers/scaffold.js'
import { townsOccupyAt } from '../../src/v2/layers/towns.js'
import { lakeLevelOf } from '../../src/v2/layers/water-bodies.js'
import { Boulders } from '../../src/v2/render/boulders.js'
import { Deadwood, deadwoodBankFrom } from '../../src/v2/render/deadwood.js'
import { Entrances, SCREEN_POOL, mouthBankFrom } from '../../src/v2/render/entrances.js'
import { rollHouse } from '../../src/v2/render/house-exterior.js'
import { LeafkinGround } from '../../src/v2/render/leafkin-ground.js'
import { LitterCards } from '../../src/v2/render/litter-cards.js'
import { GEN_PROP_LODS, ladderBounds, ladderGeometries } from '../../src/v2/render/gen-props.js'
import { HOUSE_BOUNDS, RoomProps } from '../../src/v2/render/room-props.js'
import { Rocks } from '../../src/v2/render/rocks.js'
import { Roosts } from '../../src/v2/render/roosts.js'
import { Shell } from '../../src/v2/render/shell.js'
import { DENSITY, TILE, Trees } from '../../src/v2/render/trees.js'
import { WaterSurfaces } from '../../src/v2/render/water-surfaces.js'
import { WOOD, buildVillage, plotsOccupy, rollVillage, villageBiome } from '../../src/v2/rooms/village.js'

// One thing is STRIDE numbers: x, z, the ground under it, half its width, its height, how far its edges fall from its top (0 a block, 1 a spire), its linear colour, and how far off it is drawn in the far and the near layer.
export const STRIDE = 11
const TREE = { half: 0.26, spike: 0.85, reach: 1100 } // `half` over the height; past `reach` the ground's own forest tint stands for the trees
const FAR = 1500 // m, the furthest anything else is drawn
const ROCK_SPIKE = 0.4
const LOW = 0.3 // m; anything that shows less is left out

// Linear albedo, the means of the textures they are built from (public/buildings, public/gen-props).
const SLATE = [0.0385, 0.0385, 0.0385], SHAKE = [0.113, 0.086, 0.067], PANTILE = [0.154, 0.042, 0.027], THATCH = [0.185, 0.105, 0.038]
const ROOF = { slate: SLATE, shake: SHAKE, pantile: PANTILE, thatch: THATCH }
const STONE = [0.234, 0.245, 0.244], TIMBER = [0.133, 0.085, 0.046]
const STUMP = [0.0994, 0.0669, 0.0484], LOG = [0.0544, 0.0442, 0.0231]
// A leafkin roof by its skin, tinted as house-exterior.js MAT tints it.
const HUT = { leaf: [0.154, 0.121, 0.063], shake: [0.095, 0.065, 0.046], thatch: [0.185, 0.1, 0.032] }

/** A list of things. `reach` is for what must show further than its own width carries it; the rest stop where a direction of the bake is twice as wide as they are. */
class Things {
  constructor() { this.at = [] }
  add(x, z, foot, half, tall, spike, [r, g, b], reach = 0) {
    const row = [x, z, foot, half, tall, spike, r, g, b, reach || Math.min(FAR, half * 394), reach || half * 98]
    if (!row.every(Number.isFinite) || !(half > 0) || !(tall > 0)) throw new Error(`skyline-things: a thing of ${row}`)
    this.at.push(...row)
  }
  tree(x, z, foot, tall, half = tall * TREE.half) { this.add(x, z, foot, half, tall, TREE.spike, FOREST_TINT, TREE.reach) }
}

// The props whose shapes it reads, which the bake's key in vite.config.js covers.
const PROPS = new URL('../../public/gen-props/', import.meta.url)
/** gen-prop-node.mjs's readShippedLadder, off modules the bake key can follow. */
function shippedLadder(id, options) {
  let move = null
  const tiers = ['', ...Array.from({ length: GEN_PROP_LODS }, (_, k) => `-lod${k + 1}`)].map((tier) => {
    const file = fileURLToPath(new URL(`${id}${tier}.glb`, PROPS)), { json, bin } = readGlbChunks(file)
    const read = (i) => {
      const { bufferView, byteOffset = 0, componentType, count, type } = json.accessors[i], view = json.bufferViews[bufferView]
      const Kind = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[componentType], width = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type]
      if (!Kind || !width || (view.byteStride ?? width * Kind.BYTES_PER_ELEMENT) !== width * Kind.BYTES_PER_ELEMENT) throw new Error(`${file}: accessor ${i} is not a plain array`)
      const o = bin.byteOffset + (view.byteOffset ?? 0) + byteOffset
      return new Kind(bin.buffer.slice(o, o + count * width * Kind.BYTES_PER_ELEMENT))
    }
    const { attributes, indices } = json.meshes[0].primitives[0], pos = read(attributes.POSITION)
    const box = new THREE.Box3().setFromArray(pos)
    move ??= [-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2]
    return { pos: pos.map((p, i) => p + move[i % 3]), nrm: read(attributes.NORMAL), uv: read(attributes.TEXCOORD_0), idx: Array.from(read(indices)) }
  })
  const geometries = ladderGeometries(tiers, options)
  return { geometries, map: new THREE.Texture(), bounds: ladderBounds(geometries[0]) }
}

let kit = null
/** What the game's scatters are built from, made once. */
const kitOf = () => (kit ??= {
  textures: buildTextureArray(),
  bank: buildRockBank(),
  deadwood: deadwoodBankFrom({ stump: shippedLadder('stump-rotting'), log: shippedLadder('log-fallen', { longAxisZ: true }) }),
})
const scene = () => new THREE.Scene()
const plain = (m) => m
const tiles = (lo, hi, T, visit) => { for (let tz = Math.floor(lo[1] / T); tz * T < hi[1]; tz++) for (let tx = Math.floor(lo[0] / T); tx * T < hi[0]; tx++) visit(tx, tz) }
const waterOf = (layers, field) => {
  const w = new WaterSurfaces({ water: { material: new THREE.ShaderMaterial(), group: new THREE.Group() }, layers, field })
  w.rebuild()
  return w
}

const v = new THREE.Vector3(), m4 = new THREE.Matrix4(), tint = new THREE.Color()
/** Adds one rock: `geometry` posed by `m`, as wide and as high as the part of it above the ground and the water. */
function addRock(things, geometry, m, colour, field, level) {
  const p = geometry.attributes.position
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, top = -Infinity
  const cx = m.elements[12], cz = m.elements[14], floor = Math.max(field.heightAt(cx, cz), level(cx, cz) ?? -Infinity)
  for (const above of [true, false]) {
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m)
      top = Math.max(top, v.y)
      if (above && v.y < floor) continue
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z)
    }
    if (x1 > x0 && z1 > z0) break
  }
  if (top - floor < LOW) return
  things.add((x0 + x1) / 2, (z0 + z1) / 2, floor, (x1 - x0 + z1 - z0) / 4, top - floor, ROCK_SPIKE, [colour.r * ROCK_TILE_MEAN[0], colour.g * ROCK_TILE_MEAN[1], colour.b * ROCK_TILE_MEAN[2]])
}

/** Every rock of every bed between `lo` and `hi`, grown and let go a tile at a time: the pools hold only what one eye sees. */
function addRocks(things, rocks, lo, hi, field, level) {
  for (const bed of rocks.beds) {
    const { tiers } = bed.shape
    tiles(lo, hi, bed.tile, (tx, tz) => {
      const key = tx * 0x10000 + tz
      if (bed.tiles.has(key)) throw new Error('skyline-things: the rocks are already grown')
      bed._growTile({ key, tx, tz, q: 0 })
      const tile = bed.tiles.get(key)
      if (tile === undefined) return
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        bed.batch.getColorAt(id, tint)
        addRock(things, tiers[1], m4.fromArray(bed.instM, id * 16), tint, field, level)
      }
      bed._evict(key, tile)
    })
    if (bed.rejected.pool) throw new Error(`skyline-things: the ${bed.cfg.name} bed's pool ran dry`)
  }
}

function addDeadwood(things, deadwood, lo, hi, field, level) {
  tiles(lo, hi, 50, (tx, tz) => {
    const { n, at } = deadwood._plan(tx, tz)
    for (let k = 0; k < n; k++) {
      const [x, z, variant, yaw, scale] = at.subarray(k * 15, k * 15 + 5), r = deadwood.vRadius[variant] * scale
      const put = (px, pz, half, tall, colour) => {
        const h = field.heightAt(px, pz), foot = Math.max(h, level(px, pz) ?? -Infinity)
        if (h + tall - foot >= LOW) things.add(px, pz, foot, half, h + tall - foot, 0.1, colour)
      }
      if (!deadwood.isLog[variant]) { put(x, z, r, deadwood.vHeight[variant] * scale, STUMP); continue }
      const long = deadwood.vLong[variant] * scale, parts = Math.max(1, Math.round(long / (4 * r)))
      for (let s = 0; s < parts; s++) { const d = ((s + 0.5) / parts - 0.5) * long; put(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, long / parts / 2, 2 * r, LOG) }
    }
  })
}

/** What stands on the overworld between `lo` and `hi`, for planShipped()'s island, and the room key of each leafkin village: `{ at, villages, counts }`. */
export function overworldThings({ plan, layers, field, world }, lo, hi) {
  const { textures, bank, deadwood: woodBank } = kitOf()
  const things = new Things(), counts = {}
  let seen = 0
  const count = (name) => { const n = things.at.length / STRIDE; counts[name] = n - seen; seen = n }
  const level = lakeLevelOf(layers), water = waterOf(layers, field), towns = world.townPlan.towns, biome = new BiomeField({ seed: SEED, ground: field })
  const cards = new LitterCards(16384)

  const keepOut = (x, z, r) => townsOccupyAt(towns, x, z, r) || layers.clefts.occupiesAt(x, z, r)
  const rocks = new Rocks(scene(), field, water, layers, textures, { seed: SEED, hollows: plan.leafkin, bank, keepOut })
  addRocks(things, rocks, lo, hi, field, level)
  count('rocks')
  const deadwood = new Deadwood(scene(), field, water, layers, { seed: SEED, bank: woodBank, biome, cards })
  addDeadwood(things, deadwood, lo, hi, field, level)
  count('stumps and pieces of log')
  const roosts = new Roosts(scene(), field, water, layers, { seed: SEED, spots: plan.roosts, rocks, deadwood, cards, egg: null, textures, patch: plain })
  for (let k = 0; k < plan.roosts.length; k++) {
    roosts._growTile(k)
    const { site, stones } = roosts.tiles.get(k)
    for (const st of stones) {
      const x = site.x + st.x, z = site.z + st.z, h = field.heightAt(x, z), tall = site.y + st.top - h
      if (tall >= LOW) things.add(x, z, h, (st.across + st.depth) / 4, tall, ROCK_SPIKE, st.color.map((c, k) => c * ROCK_TILE_MEAN[k]))
    }
  }
  count('roost stones')

  // The wood as every client grows it, off the ground everything else keeps.
  const trees = new Trees(scene(), field, water, textures, {
    cards, seed: SEED, biome, paths: layers.paths, plantRoom: SCREEN_POOL,
    deadwood: { occupiesAt: (x, z, pad) => keepOut(x, z, pad) || deadwood.occupiesAt(x, z, pad) || roosts.occupiesAt(x, z, pad) },
  })
  const flat = []
  tiles(lo, hi, TILE, (tx, tz) => trees.pureSpiresInto(tx, tz, flat))
  for (let k = 0; k < flat.length; k += 4) things.tree(...flat.slice(k, k + 4))
  count('trees')

  // The leafkin entrances: the stones and pines that flank each one, and its key, which is its village's.
  const entrances = new Entrances(scene(), field, water, rocks, { seed: SEED, radius: 60, bank: mouthBankFrom(shippedLadder('cave-mouth')), cards, ground: new LeafkinGround({ field, water, rocks }), trees })
  const hollow = rocks.beds.find((b) => b.cfg.hollow), boulder = rocks.boulder().tiers[1], villages = []
  for (const spot of plan.leafkin) {
    const tx = Math.floor(spot.x / hollow.tile), tz = Math.floor(spot.z / hollow.tile), key = tx * 0x10000 + tz
    hollow._growTile({ key, tx, tz, q: 0 })
    entrances.place(spot.x, spot.z)
    const site = entrances.sites().find((s) => Math.hypot(s.x - spot.x, s.z - spot.z) < 30)
    if (!site) throw new Error(`skyline-things: no entrance at ${spot.id}`)
    villages.push(site.key)
    rocks.hollowTintAt(spot.x, spot.z, tint)
    for (const f of site.flank) {
      if (f.kind === 'pine') things.tree(f.x, f.z, f.y, f.top - f.y)
      else addRock(things, boulder, m4.fromArray(f.m), tint, field, level)
    }
    hollow._evict(key, hollow.tiles.get(key))
  }
  count('entrance stones and pines')

  for (const t of towns) {
    for (const { box, y, plan: p } of t.buildings) {
      const roof = ROOF[p.roofKind]
      if (!roof) throw new Error(`skyline-things: no colour for a ${p.roofKind} roof`)
      things.add(box.x, box.z, y, (box.hx + box.hz) / 2, p.stats.ridgeY, 0.35, roof, FAR)
    }
    for (const { kind, box, y } of t.works) {
      if (kind === 'smithy' || kind === 'shed') things.add(box.x, box.z, y, (box.hx + box.hz) / 2, kind === 'smithy' ? 4 : 3, 0.35, SHAKE, FAR)
      if (kind === 'woodpile') things.add(box.x, box.z, y, (box.hx + box.hz) / 2, 1, 0.1, TIMBER)
    }
  }
  // A bridge is a row of blocks along its deck, up to its parapet.
  for (const { x, y, z, yaw, scale } of world.roadPlan.bridges) for (let k = -2; k <= 2; k++) {
    const d = (k / 2.5) * STONE_BRIDGE.xb * scale[0]
    things.add(x + Math.cos(yaw) * d, z - Math.sin(yaw) * d, y, STONE_BRIDGE.xb * scale[0] * 0.2, 2 * scale[1], 0.02, STONE, FAR)
  }
  for (const site of world.castlePlan.sites) {
    const lay = castleLayout(site.seed)
    for (const s of lay.sections) things.add(...toWorld(site, lay.X(s.x0 + s.w / 2), lay.Z(s.z0 + s.d / 2)), site.y, ((s.w + s.d) / 4) * CASTLE.cell, s.floors * CASTLE.storey + 1.5, 0.05, STONE, FAR)
  }
  for (const site of world.labyrinthPlan.sites) {
    const { cx, cz, rOuter } = site
    for (let k = 0; k < 16; k++) {
      const x = cx + rOuter * Math.cos((k * Math.PI) / 8), z = cz + rOuter * Math.sin((k * Math.PI) / 8)
      things.add(x, z, field.heightAt(x, z), rOuter * 0.2, POST_HEIGHT, 0.02, TIMBER, FAR)
    }
    const { towers, scaffold } = biome.labyrinths.mazeOf(site)
    if (scaffold) { const foot = field.heightAt(cx, cz); things.add(cx, cz, foot, (SCAFFOLD.bay * SCAFFOLD.bays) / 2, levelY(scaffold, (x, z) => field.heightAt(x, z), PLANK) - foot, 0.02, TIMBER, FAR) }
    for (const { x, z } of towers) things.add(x, z, field.heightAt(x, z), TOWER.half, TOWER.height, 0.02, TIMBER, FAR)
  }
  count('built things')
  return { at: things.at, villages, counts }
}

/** A leafkin village's ground, as main.js builds the room of that key: `{ room, shell, layers, field, heightAt }`, heightAt falling away outside the shell. */
export function villageGround(key) {
  const { textures, bank } = kitOf()
  const spec = rollVillage(keyHash(key), HOUSE_BOUNDS), shell = new Shell(scene(), bank, textures, spec.shell)
  const room = buildVillage({ spec, shell, house: HOUSE_BOUNDS })
  const layers = Layers.deserialize(room.doc), field = new V2Height({ heightmap: room.heightmap, layers, seed: SEED, relief: RELIEF_SHIPPED })
  return { room, shell, layers, field, heightAt: (x, z) => (Math.hypot(x, z) < room.ground.rimAt(Math.atan2(z, x)) ? field.heightAt(x, z) : -100) }
}

/** What stands in a village, and the stone it is inside: `{ at, stone, away }`, the shell's linear colour and its mean distance from the middle. */
export function villageThings(key, { room, layers, field }) {
  const { textures, bank, deadwood: woodBank } = kitOf()
  const things = new Things(), level = lakeLevelOf(layers), water = waterOf(layers, field), { bounds } = room.ground, seed = keyHash(key)
  const lo = [bounds.x - bounds.r, bounds.z - bounds.r], hi = [bounds.x + bounds.r, bounds.z + bounds.r], cards = new LitterCards(16384)
  const rocks = new Rocks(scene(), field, water, layers, textures, { seed: SEED, hollows: null, bank, bounds, keepOut: null })
  addRocks(things, rocks, lo, hi, field, level)
  const biome = villageBiome(SEED, room.clearing, layers.paths)
  const deadwood = new Deadwood(scene(), field, water, layers, { seed: SEED, bank: woodBank, biome, bounds, cards })
  addDeadwood(things, deadwood, lo, hi, field, level)

  const huts = new RoomProps(scene(), field, { props: room.props, clearing: room.clearing, seed, textures, glowMap: new THREE.Texture(), patch: plain })
  const rand = mulberry32(seed)
  for (const h of huts.props) things.add(h.x, h.z, h.y, h.eave, h.top - h.y, 0.65, HUT[rollHouse(Math.floor(rand() * 2 ** 31), h.height).skin], FAR)
  const stones = new Boulders(scene(), field, rocks, { boulders: room.decor.boulders, seed })
  for (const s of stones.stones) {
    stones.batch.getMatrixAt(s.id, m4)
    stones.batch.getColorAt(s.id, tint)
    addRock(things, rocks.boulder().tiers[1], m4, tint, field, level)
  }

  const posts = [...room.lamps, ...room.stools]
  const trees = new Trees(scene(), field, water, textures, {
    cards, seed: SEED, density: DENSITY * WOOD.density, biome, bounds, paths: layers.paths,
    deadwood: { occupiesAt: (x, z, pad) => deadwood.occupiesAt(x, z, pad) || huts.occupiesAt(x, z, pad) || plotsOccupy(room.gardens, x, z, pad) || posts.some((p) => Math.hypot(p.x - x, p.z - z) < 0.3 + pad) },
  })
  const flat = []
  tiles(lo, hi, TILE, (tx, tz) => trees.pureSpiresInto(tx, tz, flat))
  for (let k = 0; k < flat.length; k += 4) things.tree(...flat.slice(k, k + 4))
  for (const p of [...room.decor.trees, ...room.wood]) { const s = trees.plantShape(p); things.tree(p.x, p.z, field.heightAt(p.x, p.z), s.top, s.crown) }

  rocks.tintAt(0, 0, 'forest', tint)
  let away = 0
  for (let k = 0; k < 24; k++) away += room.ground.rimAt((k * Math.PI) / 12) / 24
  return { at: things.at, stone: [tint.r * ROCK_TILE_MEAN[0], tint.g * ROCK_TILE_MEAN[1], tint.b * ROCK_TILE_MEAN[2]], away }
}
