import THREE from '../three-instance.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GRIP as KNIFE_GRIP } from './knife.js'
import { loadStrip } from './render/skins.js'

// The valuables and the smith's tools (design/42-valuables.md): one Hands source for every kind in ITEMS, each
// wearing its shipped mesh (public/gen-props/items/<kind>.glb, design/43 "Adaptive collapse"), or a `built` one's mesh made in code. Small kinds stack: a record
// of one carries `count`, in a hand a fistful of any size, in a backpack cell (backpack.js) up to its `stack`. Loot
// lying in the world -- a plinth's gem, a roost's hoard, a dead dragon's gems -- is a spot laid here against a
// place in the loot ledger (loot.js), drawn while the ledger says it is still there.

// `size` is the longest side in metres; `stack` how many share one backpack cell; `skins` how many looks its strip (<kind>-skins.webp) holds, one picked at random when it is made and carried as its record's `attrs.aSkin`.
export const ITEMS = {
  coin: { name: 'coin', stack: 100, size: 0.04 },
  jade: { name: 'jade', stack: 20, size: 0.05 },
  ruby: { name: 'ruby', stack: 20, size: 0.05 },
  sapphire: { name: 'sapphire', stack: 20, size: 0.05 },
  diamond: { name: 'diamond', stack: 20, size: 0.05 },
  bauble: { name: 'bauble', stack: 20, size: 0.07, built: true },
  candle: { name: 'beeswax candle', stack: 20, size: 0.12 },
  beehive: { name: 'beehive', stack: 1, size: 0.66 },
  bough: { name: 'pine bough', stack: 20, size: 0.34, built: true },
  wreath: { name: 'wreath', stack: 1, size: 0.7, skins: 10 },
  'bog-iron': { name: 'bog iron', stack: 1, size: 0.16 },
  lodestone: { name: 'lodestone', stack: 1, size: 0.16 },
  rimesilver: { name: 'rimesilver', stack: 1, size: 0.16 },
  firestone: { name: 'firestone', stack: 1, size: 0.16 },
  pickaxe: { name: 'pickaxe', stack: 1, size: 0.6 },
  sword: { name: 'sword', stack: 1, size: 0.9 },
  shield: { name: 'shield', stack: 1, size: 0.6 },
  'flare-charges': { name: 'flare charges', stack: 1, size: 0.2 },
  knife: { name: 'knife', stack: 1, size: 0.26 },
  key: { name: 'iron key', stack: 1, size: 0.14, built: true },
}
// Food picked in the world that shares a cell: its records carry `count` as ITEMS' small kinds do, but a hand only ever holds one.
const FOOD_STACK = { carrot: 5, mushroom: 5, cavecap: 5, fish: 5 }
/** How many of `kind` share a backpack cell: 1 for what doesn't stack. */
export const stackOf = (kind) => (kind in ITEMS ? ITEMS[kind].stack : FOOD_STACK[kind] ?? 1)
/** What slots must have in common to share a cell: the kind, a mushroom's or a fish's species, and a cave cap's glow, which decides what eating it does. */
export function sortOf({ kind, name, glow }) {
  if (kind !== 'mushroom' && kind !== 'cavecap' && kind !== 'fish') return kind
  if (!name) throw new Error(`sortOf: a ${kind} with no species`)
  return kind === 'cavecap' ? `${kind} ${name} ${glow}` : `${kind} ${name}`
}
/** The kinds a hand can hold a fistful of. */
export const SMALL = Object.keys(ITEMS).filter((k) => ITEMS[k].stack > 1)

/** `count` of `kind`, packed for a cell or a hand. */
export function itemSlot(kind, count = 1) {
  const def = ITEMS[kind]
  if (!def) throw new Error(`itemSlot: no item ${kind}`)
  const s = { kind, name: def.name, size: def.size, scale: [1, 1, 1], color: null, stowable: true, attrs: def.skins ? { aSkin: [Math.floor(Math.random() * def.skins)] } : {} }
  if (def.stack > 1) s.count = count
  else if (count !== 1) throw new Error(`itemSlot: ${count} of a ${kind}, which does not stack`)
  return s
}

// How a tool sits in a controller's grip (hands.js addSource `holds`): `at` the point of it, in its own frame, in the fist, and
// `q` its turn in the grip frame. The grip's -Z runs up the controller's handle, about 40 deg above where a Touch controller
// points (xr-hands.js RAY, about (±0.12, -0.6, -0.8) in the grip), so a tool along it stands up out of the fist; TOOL_PITCH_DEG lays it
// down toward the pointing line, its working end leading a little above where the hand points.
export const TOOL_PITCH_DEG = 25
const toolPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(-TOOL_PITCH_DEG))
// The shipped pickaxe lies with its haft along +X to the head and its points along Z: the haft up the grip's -Z, the points fore and aft.
const pickFrame = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)))
// The shipped sword lies with its blade along -Z, its flat in XZ: the edges turned to the grip's Y.
const swordFrame = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)
// The shipped knife lies with its point along -X and its edge +Z, its flat in XZ (knife.js): the point up the grip's -Z, the edge down.
const knifeFrame = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)))
// The shipped shield's face (its boss) is +Y and its bar runs along Z: the face turned down the pointing line (xr-hands.js RAY), out from her.
const SHIELD_FACE = new THREE.Vector3(0, -0.6, -0.8)
const shieldFrame = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), SHIELD_FACE, new THREE.Vector3(1, 0, 0).cross(SHIELD_FACE)))
export const HOLDS = {
  // A hand's width up from the butt of the 0.6 m haft.
  pickaxe: { at: new THREE.Vector3(-0.2, 0, 0), q: toolPitch.clone().multiply(pickFrame) },
  knife: { at: KNIFE_GRIP, q: toolPitch.clone().multiply(knifeFrame) },
  // The middle of the hilt, between the crossguard (0.19) and the pommel (0.37).
  sword: { at: new THREE.Vector3(0, 0, 0.29), q: toolPitch.clone().multiply(swordFrame) },
  // The fist behind the boss, clear of the bar (-0.05) and the board.
  shield: { at: new THREE.Vector3(0, -0.1, 0), q: shieldFrame },
}
export const itemUrl = (kind) => `gen-props/items/${kind}.glb`

// How a shipped kind is drawn over its texture, whose bake alone reads as dull rock. `ramp` [dark, light, from, to] remaps the texture's
// linear luminance from..to (about its 5th..95th percentile) onto two linear colours, keeping its relief and losing its hue; `spec` is the
// glint's linear colour and `shine` its Phong exponent, under the sun and the torch alike (main.js patchTool's torchFacing). The sun's and the
// torches' light falls on it as white, as bright as its strongest channel, so a torch's orange leaves its colour alone; `glow` lifts faint light, so a
// gem stands out of the rock at the edge of a torch's reach. A kind with no look is a plain Lambert. A cave's veins wear these too (render/veins.js).
const GLINT = [0.4, 0.4, 0.4]
export const LOOKS = {
  coin: { ramp: [[0.3, 0.15, 0.03], [1, 0.72, 0.26], 0.06, 0.18], spec: [0.85, 0.65, 0.3], shine: 60, glow: 0 },
  'bog-iron': { ramp: [[0.05, 0.012, 0.008], [0.45, 0.12, 0.05], 0.03, 0.15], spec: [0.12, 0.1, 0.09], shine: 14, glow: 0.6 },
  lodestone: { ramp: [[0.02, 0.026, 0.04], [0.2, 0.25, 0.36], 0.012, 0.055], spec: [0.3, 0.34, 0.4], shine: 30, glow: 0.6 },
  rimesilver: { ramp: [[0.15, 0.15, 0.16], [0.7, 0.7, 0.72], 0.25, 0.72], spec: [0.5, 0.5, 0.5], shine: 50, glow: 0.6 },
  jade: { ramp: [[0.02, 0.09, 0.04], [0.1, 0.6, 0.22], 0.06, 0.12], spec: [0.15, 0.3, 0.2], shine: 40, glow: 1.2 },
  ruby: { ramp: [[0.12, 0.005, 0.01], [0.85, 0.06, 0.09], 0.015, 0.16], spec: GLINT, shine: 120, glow: 1.2 },
  sapphire: { ramp: [[0.005, 0.02, 0.15], [0.15, 0.35, 0.95], 0.025, 0.28], spec: GLINT, shine: 120, glow: 1.2 },
  diamond: { ramp: [[0.16, 0.45, 0.6], [0.75, 0.97, 1], 0.09, 0.29], spec: GLINT, shine: 120, glow: 1.2 },
}

const LOOK_LIGHT_GLSL = /* glsl */ `
  #include <aomap_fragment>
  vec3 lookLit = reflectedLight.directDiffuse / max( diffuseColor.rgb, vec3( 0.001 ) );
  float lookLight = max( lookLit.r, max( lookLit.g, lookLit.b ) );
  reflectedLight.directDiffuse = diffuseColor.rgb * max( lookLight, uLookGlow * sqrt( lookLight ) );
  vec3 lookGlint = reflectedLight.directSpecular / max( material.specularColor, vec3( 0.001 ) );
  reflectedLight.directSpecular = material.specularColor * max( lookGlint.r, max( lookGlint.g, lookGlint.b ) );`

function lookMaterial(map, look) {
  if (!look) return new THREE.MeshLambertMaterial({ map })
  const material = new THREE.MeshPhongMaterial({ map, specular: new THREE.Color(...look.spec), shininess: look.shine })
  const [dark, light, from, to] = look.ramp
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRampDark = { value: new THREE.Vector3(...dark) }
    shader.uniforms.uRampLight = { value: new THREE.Vector3(...light) }
    shader.uniforms.uRampSpan = { value: new THREE.Vector2(from, to) }
    shader.uniforms.uLookGlow = { value: look.glow }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRampDark;\nuniform vec3 uRampLight;\nuniform vec2 uRampSpan;\nuniform float uLookGlow;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix( uRampDark, uRampLight, smoothstep( uRampSpan.x, uRampSpan.y, dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );')
      .replace('#include <aomap_fragment>', LOOK_LIGHT_GLSL)
  }
  material.customProgramCacheKey = () => 'item-ramp'
  return material
}

const ITEM_SKIN_PX = 128
/** A kind's skins as skins.js loadStrip has them. */
export const loadItemSkins = (kind) => loadStrip(`gen-props/items/${kind}-skins.webp`, ITEM_SKIN_PX, ITEMS[kind].skins)

/** `geometry`'s own buffers under an instanced `aSkin` with room for `cap`, the layer of the skin each instance wears. */
export function skinnedGeometry(geometry, cap) {
  const geo = new THREE.BufferGeometry()
  for (const [name, attr] of Object.entries(geometry.attributes)) geo.setAttribute(name, attr)
  geo.setIndex(geometry.index)
  geo.setAttribute('aSkin', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1))
  geo.boundingBox = geometry.boundingBox
  geo.boundingSphere = geometry.boundingSphere
  return geo
}

/** A Lambert in `skins` (a DataArrayTexture), the layer from `aSkin`. Its `map`, the GLB's own, is what a far card is photographed in. */
function skinnedMaterial(map, skins) {
  const material = new THREE.MeshLambertMaterial({ map })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSkins = { value: skins }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSkin;\nflat varying float vSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = aSkin;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uSkins;\nflat varying float vSkin;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= texture( uSkins, vec3( vMapUv, vSkin ) ).rgb;')
  }
  material.customProgramCacheKey = () => 'item-skins'
  return material
}

/** A shipped mesh as critters.js loadCritterGlb hands it over (origin [0, 0, 0]), centred on its box and scaled to `size` along its longest side. */
export function wornGeometry(asset, size) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(asset.pos), 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(asset.nrm), 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(asset.uv), 2))
  geo.setIndex(asset.idx)
  geo.computeBoundingBox()
  const box = geo.boundingBox
  const c = box.getCenter(new THREE.Vector3())
  const s = size / Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z)
  geo.translate(-c.x, -c.y, -c.z)
  geo.scale(s, s, s)
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  return geo
}

/** A bauble's paint: `hex` over a white ball and its gold cap. */
export const baubleMaterial = (hex) => new THREE.MeshPhongMaterial({ color: hex, vertexColors: true, specular: 0x999999, shininess: 60 })

/** A leafkin's bauble (kind 'bauble'): a ball under a cap and a ring, vertex-coloured, centred, ITEMS.bauble.size tall. */
export function buildBauble() {
  const paint = (g, ...rgb) => {
    const n = g.attributes.position.count, a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) a.set(rgb, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(a, 3))
    return g
  }
  const geometry = mergeGeometries([
    paint(new THREE.SphereGeometry(0.029, 12, 8), 1, 1, 1),
    paint(new THREE.CylinderGeometry(0.008, 0.009, 0.008, 8).translate(0, 0.031, 0), 0.85, 0.62, 0.2),
    paint(new THREE.TorusGeometry(0.004, 0.0012, 4, 8).translate(0, 0.0368, 0), 0.85, 0.62, 0.2),
  ])
  geometry.computeBoundingBox()
  geometry.center()
  geometry.scale(1, ITEMS.bauble.size / (geometry.boundingBox.max.y - geometry.boundingBox.min.y), 1)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return { geometry, material: baubleMaterial(0xc81e1e) }
}

/** A cut pine bough (kind 'bough'): a twig along X with needled sprays off it, vertex-coloured, centred, ITEMS.bough.size long. */
export function buildBough() {
  const at = [], rgb = []
  const tri = (a, b, c, ...col) => { at.push(...a, ...b, ...c); rgb.push(...col, ...col, ...col.map((v) => v * 1.5)) }
  const L = ITEMS.bough.size
  for (const [dy, dz] of [[0.006, 0], [0, 0.006]]) tri([-L / 2, -dy, -dz], [-L / 2, dy, dz], [L / 3, 0, 0], 0.16, 0.09, 0.04)
  for (let i = 0; i < 16; i++) {
    const u = i / 15, x = -L * 0.3 + u * L * 0.72, side = i % 2 ? 1 : -1, reach = L * (0.3 - 0.2 * u), lift = ((i * 7) % 5 - 2) * 0.011
    tri([x - 0.02, 0, 0], [x + 0.025, 0, 0], [Math.min(L / 2, x + reach * 0.7), lift, side * reach], 0.05, 0.2 + 0.04 * (i % 3), 0.08)
    if (i % 2) tri([x - 0.015, 0, 0], [x + 0.02, 0, 0], [Math.min(L / 2, x + reach * 0.8), reach * 0.45, side * reach * 0.3], 0.06, 0.25, 0.1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
  geometry.center()
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

const PILE_MAX = 6
// Metres from her eye past which a spot is not drawn: each is a draw of its own, and too small to make out any farther.
export const SIGHT = 10
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()

export class Items {
  /** `loot` the ledger (loot.js); `patch` (material) => material, the world's lighting on every kind's material, without which a cave (no sun, no sky) draws them black. The spots are drawn in `group`, for the caller to add to its scene. */
  constructor(loot, patch) {
    if (typeof patch !== 'function') throw new Error('Items: a patch for the world lighting')
    this.loot = loot
    this.patch = patch
    this.group = new THREE.Group()
    this.group.name = 'v2-items'
    this.worn = new Map()
    this.holds = HOLDS
    // { place, bit, kind, count, x, y, z, yaw, mesh }
    this.spots = []
    // Layers with items of their own standing in the world (a tree's ornaments, a door's wreath), each `{ pickAt, take }` as this is: hands.js knows one source a kind.
    this.shelves = new Set()
  }

  /** A kind's mesh as critters.js loadCritterGlb hands it over, worn as wornGeometry makes it; `skins` the array texture of a kind that has them. */
  wear(kind, asset, skins = null) {
    const def = ITEMS[kind]
    if (!def) throw new Error(`Items.wear: no item ${kind}`)
    if (this.worn.has(kind)) throw new Error(`Items.wear: ${kind} twice`)
    if (Boolean(def.skins) !== (skins !== null)) throw new Error(`Items.wear: ${kind} ${def.skins ? 'without its' : 'has no'} skins`)
    const geometry = wornGeometry(asset, def.size)
    if (skins === null) this.wearBuilt(kind, geometry, lookMaterial(asset.map, LOOKS[kind]))
    else this.wearBuilt(kind, skinnedGeometry(geometry, 1), skinnedMaterial(asset.map, skins))
  }

  /** A kind's mesh, already centred and ITEMS[kind].size long. */
  wearBuilt(kind, geometry, material) {
    if (!ITEMS[kind]) throw new Error(`Items.wearBuilt: no item ${kind}`)
    if (this.worn.has(kind)) throw new Error(`Items.wear: ${kind} twice`)
    this.worn.set(kind, { geometry, material: this.patch(material) })
    for (const spot of this.spots) if (spot.kind === kind) this._draw(spot)
  }

  /** Thing `bit` of ledger `place` lies at (x, y, z): `count` of a small kind, one of a large. Nothing if it was taken. */
  lay(place, bit, kind, x, y, z, count = 1) {
    const def = ITEMS[kind]
    if (!def) throw new Error(`Items.lay: no item ${kind}`)
    if (!Number.isInteger(count) || count < 1 || (def.stack === 1 && count !== 1)) throw new Error(`Items.lay: ${count} of a ${kind}`)
    if (this.loot.taken(place, bit)) return
    if (this.spots.some((s) => s.place === place && s.bit === bit)) return
    const spot = { place, bit, kind, count, x, y, z, yaw: ((bit * 2.39996) % 1) * Math.PI * 2, mesh: null }
    this.spots.push(spot)
    if (this.worn.has(kind)) this._draw(spot)
  }

  /** Thing `bit` of `place` withdrawn without being taken (a gift its giver took back); nothing if it is not lying there, as when it was taken first. */
  unlay(place, bit) {
    const i = this.spots.findIndex((s) => s.place === place && s.bit === bit)
    if (i < 0) return
    if (this.spots[i].mesh) this.group.remove(this.spots[i].mesh)
    this.spots.splice(i, 1)
  }

  /** Every spot gone, for a world being rebuilt. */
  clear() {
    for (const spot of this.spots) if (spot.mesh) this.group.remove(spot.mesh)
    this.spots.length = 0
  }

  _draw(spot) {
    const { geometry, material } = this.worn.get(spot.kind)
    const n = ITEMS[spot.kind].stack > 1 ? Math.min(PILE_MAX, Math.ceil(spot.count / 10)) : 1
    const mesh = new THREE.InstancedMesh(geometry, material, n)
    mesh.name = `v2-item-${spot.kind}`
    const r = ITEMS[spot.kind].size
    for (let i = 0; i < n; i++) {
      const a = spot.yaw + i * 2.39996
      const d = i === 0 ? 0 : r * 0.9 * Math.sqrt(i)
      _q.setFromEuler(_e.set(ITEMS[spot.kind].stack > 1 ? Math.PI / 2 : 0, a, 0))
      _m.compose(new THREE.Vector3(spot.x + Math.cos(a) * d, spot.y + geometry.boundingBox.max.y, spot.z + Math.sin(a) * d), _q, new THREE.Vector3(1, 1, 1))
      mesh.setMatrixAt(i, _m)
    }
    mesh.computeBoundingSphere()
    this.group.add(mesh)
    spot.mesh = mesh
  }

  /** One frame: spots the room has looted since are gone, and those past SIGHT of her eye not drawn. */
  update(x, y, z) {
    for (let i = this.spots.length - 1; i >= 0; i--) {
      const spot = this.spots[i]
      if (!this.loot.taken(spot.place, spot.bit)) {
        if (spot.mesh) spot.mesh.visible = (spot.x - x) ** 2 + (spot.y - y) ** 2 + (spot.z - z) ** 2 < SIGHT * SIGHT
        continue
      }
      if (spot.mesh) this.group.remove(spot.mesh)
      this.spots.splice(i, 1)
    }
  }

  pickAt(x, y, z, reach) {
    let best = null
    for (const spot of this.spots) {
      if (!spot.mesh) continue
      const dist = Math.max(0, Math.hypot(spot.x - x, spot.y - y, spot.z - z) - ITEMS[spot.kind].size)
      if (dist < reach && (!best || dist < best.dist)) best = { dist, size: ITEMS[spot.kind].size, spot, x: spot.x, y: spot.y, z: spot.z }
    }
    for (const shelf of this.shelves) {
      const hit = shelf.pickAt(x, y, z, reach)
      if (hit !== null && (!best || hit.dist < best.dist)) best = { ...hit, shelf }
    }
    return best
  }

  take(hit) {
    if (hit.shelf) return hit.shelf.take(hit)
    const { spot } = hit
    if (!this.loot.take(spot.place, spot.bit)) throw new Error(`Items.take: ${spot.place} ${spot.bit} was taken already`)
    this.group.remove(spot.mesh)
    this.spots.splice(this.spots.indexOf(spot), 1)
    return this.record(spot.kind, spot.count)
  }

  /** A record of `count` of `kind`, dressed: for a mined vein, a smith's sale, a trade. */
  record(kind, count = 1) {
    const rec = { ...this.slot(kind, count), ...this.worn.get(kind) }
    if (!rec.geometry) throw new Error(`Items.record: the ${kind} has not landed its mesh`)
    return rec
  }

  /** Half of `kind`'s mesh along its longest side, in its own frame, into `out`: wear centres it, so its two ends are at +out and -out. */
  half(kind, out) {
    const worn = this.worn.get(kind)
    if (!worn) throw new Error(`Items.half: the ${kind} has not landed its mesh`)
    const { min, max } = worn.geometry.boundingBox
    const x = max.x - min.x, y = max.y - min.y, z = max.z - min.z
    return out.set(x >= y && x >= z ? x / 2 : 0, y > x && y >= z ? y / 2 : 0, z > x && z > y ? z / 2 : 0)
  }

  dress(slot) {
    return this.worn.has(slot.kind) ? this.worn.get(slot.kind) : null
  }

  slot(kind, count = 1) { return itemSlot(kind, count) }
}
