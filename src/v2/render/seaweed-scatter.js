import THREE from '../../three-instance.js'
import { mulberry32, smoothstep } from '../../sim/mathx.js'
import { CURRENT } from '../../water.js'
import { FADE_FRAGMENT, FADE_VERTEX, IGN_GLSL, PROP_FADE_SECONDS, dissolvesOn, getPropClock, propClockUniform, setPropFadeTimerAt, setPropSolidAt } from '../../material.js'
import { tileSeed, walkTiles } from './critters.js'
import { cardPicture } from './litter-cards.js'
import { PropArena } from './prop-arena.js'
import { seaweedGeometry, seaweedMaterial } from './seaweed.js'
import { checkDrawnGround, drawnHeight, heightUnder, redrawnSince } from './drawn-ground.js'

// Seaweed on lake and river beds: clump SEED of render/seaweed.js, instanced, near her as its mesh (one draw call) and farther as a picture of the shared litter cards.
//
// The water within RADIUS of her is cut into TILE-metre tiles, each rolling its sites from its tile seed (critters.js
// tileSeed), so a bed is a pure function of position like the fish beds. A clump stands only where the water over its
// root is its height plus TOP_GAP_M: its tip is never nearer the surface than TOP_GAP_M, so nothing grows in less than 2 m
// of water. A slow two-octave noise field (densityAt) thins the beds: dense ground takes patches and loose singles,
// sparse ground only the odd single.

export const SEAWEED_SCATTER = {
  seed: 42,
  tile: 12,
  // Within NEAR_M of her (level) a clump is its mesh, past it its card, re-sorted each SPLIT_M she moves.
  nearM: 15,
  splitM: 1,
  // A clump more than CULL_M from her (level) has no card (UNDERWATER.visibility is 20 m), and at most `cards` stand at once. Tiles are walked from the middle of her own, so RADIUS is CULL_M plus two half-diagonals (hers off that middle, a clump's off its tile's) plus a patch's widest spread.
  cullM: 30,
  cards: 1024,
  radius: 52,
  // Noise cells of the density field in metres, coarse and fine, and the fine octave's weight.
  field: [48, 17],
  fine: 0.35,
  // Single clumps rolled per tile, each kept at `floor` odds on the sparsest ground, rising to 1 on the densest.
  singles: 4,
  floor: 0.12,
  // Every clump, single or in a patch, stands evenly anywhere in this many metres.
  heightM: [1, 6],
  // One patch rolled per tile, kept at `odds` times density squared: `count` clumps within `spread` metres.
  patch: { odds: 0.7, count: [10, 30], spread: [2, 5] },
  topGapM: 1,
  // Metres of tip travel per metre of clump height at peak current, and seconds of phase lag per metre down the current.
  sway: 0.08,
  lag: 0.12,
  // A wave climbing every blade: `wave` metres crest to crest, a crest every `period` seconds, swinging `amp` metres at the tip and none at the holdfast; `across` of it runs edgewise a quarter out of step, so a blade writhes rather than flaps.
  ripple: { wave: 2.6, period: 5, amp: 0.12, across: 0.5 },
  capacity: 2048,
}

const lattice = (i, j, seed) => tileSeed(i, j, seed) / 4294967296

function octave(x, z, cell, seed) {
  const fx = x / cell, fz = z / cell
  const i = Math.floor(fx), j = Math.floor(fz)
  const sx = smoothstep(0, 1, fx - i), sz = smoothstep(0, 1, fz - j)
  const a = lattice(i, j, seed), b = lattice(i + 1, j, seed), c = lattice(i, j + 1, seed), d = lattice(i + 1, j + 1, seed)
  return a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sz
}

/** How thickly the bed at (x, z) grows, 0 (bare but for the odd single) to 1 (patch after patch). */
export function densityAt(x, z, worldSeed) {
  const C = SEAWEED_SCATTER
  const n = (1 - C.fine) * octave(x, z, C.field[0], worldSeed ^ 0x5ea3eed) + C.fine * octave(x, z, C.field[1], worldSeed ^ 0x3b1d)
  return smoothstep(0.38, 0.68, n)
}

/**
 * The clumps of tile (tx, tz): [{ x, y, z, h, yaw }], `y` the bed and `h` the clump's height in metres. `levelAt(x, z)` is
 * the water surface or null on dry land, `bedAt(x, z)` the ground.
 */
export function weedSites(tx, tz, worldSeed, levelAt, bedAt) {
  const C = SEAWEED_SCATTER
  const P = C.patch
  const rand = mulberry32(tileSeed(tx, tz, worldSeed))
  const sites = []
  const grow = (x, z, [lo, hi], r) => {
    const h = lo + (hi - lo) * r()
    const yaw = r() * Math.PI * 2
    const level = levelAt(x, z)
    if (level === null) return
    const y = bedAt(x, z)
    if (level - y < h + C.topGapM) return
    sites.push({ x, y, z, h, yaw })
  }
  // Every roll the main stream owes is drawn whether or not its site is kept, and a patch rolls its members from a seed of its own, so a refused site leaves the stream where an accepted one would.
  for (let i = 0; i < C.singles; i++) {
    const x = (tx + rand()) * C.tile, z = (tz + rand()) * C.tile
    const keep = rand()
    const r = mulberry32((rand() * 4294967296) >>> 0)
    if (keep < C.floor + (1 - C.floor) * densityAt(x, z, worldSeed)) grow(x, z, C.heightM, r)
  }
  const cx = (tx + rand()) * C.tile, cz = (tz + rand()) * C.tile
  const keep = rand()
  const r = mulberry32((rand() * 4294967296) >>> 0)
  if (keep < P.odds * densityAt(cx, cz, worldSeed) ** 2) {
    const n = Math.round(P.count[0] + (P.count[1] - P.count[0]) * r())
    const spread = P.spread[0] + (P.spread[1] - P.spread[0]) * r()
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2
      const d = spread * Math.sqrt(r())
      grow(cx + Math.cos(a) * d, cz + Math.sin(a) * d, C.heightM, r)
    }
  }
  return sites
}

/**
 * The turn about Y at which the side view (from +Z) covers the most picture: blades are flat ribbons, so at a bad turn
 * most stand edge-on or behind one another and the card shows two. Counted on a coarse grid of the projected triangles.
 */
export function cardYaw(geo, reach, steps = 36, grid = 48) {
  const pos = geo.attributes.position
  const index = geo.index.array
  const height = geo.boundingBox.max.y
  const cells = new Uint8Array(grid * grid)
  const px = new Float32Array(pos.count), py = new Float32Array(pos.count)
  let best = 0, bestYaw = 0
  for (let k = 0; k < steps; k++) {
    // A half turn photographs the mirror image, so half a circle of turns covers every picture.
    const yaw = (k / steps) * Math.PI
    const c = Math.cos(yaw), s = Math.sin(yaw)
    for (let i = 0; i < pos.count; i++) {
      px[i] = ((pos.getX(i) * c + pos.getZ(i) * s) / reach + 1) * 0.5 * grid
      py[i] = (pos.getY(i) / height) * grid
    }
    cells.fill(0)
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t], b = index[t + 1], d = index[t + 2]
      const area = (px[b] - px[a]) * (py[d] - py[a]) - (px[d] - px[a]) * (py[b] - py[a])
      if (Math.abs(area) < 1e-9) continue
      const x0 = Math.max(0, Math.floor(Math.min(px[a], px[b], px[d]))), x1 = Math.min(grid - 1, Math.ceil(Math.max(px[a], px[b], px[d])))
      const y0 = Math.max(0, Math.floor(Math.min(py[a], py[b], py[d]))), y1 = Math.min(grid - 1, Math.ceil(Math.max(py[a], py[b], py[d])))
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const cx = x + 0.5, cy = y + 0.5
          const w0 = ((px[b] - px[a]) * (cy - py[a]) - (cx - px[a]) * (py[b] - py[a])) / area
          const w1 = ((px[d] - px[b]) * (cy - py[b]) - (cx - px[b]) * (py[d] - py[b])) / area
          const w2 = ((px[a] - px[d]) * (cy - py[d]) - (cx - px[d]) * (py[a] - py[d])) / area
          if (w0 >= 0 && w1 >= 0 && w2 >= 0) cells[y * grid + x] = 1
        }
      }
    }
    let covered = 0
    for (let i = 0; i < cells.length; i++) covered += cells[i]
    if (covered > best) { best = covered; bestYaw = yaw }
  }
  return bestYaw
}

const TAU = (Math.PI * 2).toFixed(6)

/** material.js's per-instance dissolve for the clump: `aPropFade` stamps, the prop clock, and the screen-space stipple. */
function withFade(shader) {
  shader.uniforms.uPropClock = propClockUniform()
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uPropClock;\nvarying float vPropFade;\n#define PROP_FADE_ATTRIBUTE\nattribute float aPropFade;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${FADE_VERTEX}`)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying float vPropFade;\n${IGN_GLSL}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${FADE_FRAGMENT}`)
}

const SWAY_DECL = 'uniform float uSwayT;\nuniform float uSwayGeoH;\nuniform vec2 uSwayDir;'
const SWAY_VARS = /* glsl */ `
    vec3 swRoot = instanceMatrix[3].xyz;
    float swK2 = dot( instanceMatrix[0].xyz, instanceMatrix[0].xyz );
    float swK = sqrt( swK2 );
    float swHash = fract( sin( dot( swRoot.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    float swFrac = transformed.y / uSwayGeoH;`
// A wave climbing each blade along its own bearing (seaweed.js `blade`, at its own phase and the clump's hash).
const RIPPLE_GLSL = /* glsl */ `
    float swRip = ${TAU} * ( transformed.y * swK / ${SEAWEED_SCATTER.ripple.wave.toFixed(4)} - uSwayT / ${SEAWEED_SCATTER.ripple.period.toFixed(4)} + swHash ) + blade.z;
    transformed.xz += ( blade.xy * sin( swRip ) + vec2( -blade.y, blade.x ) * ( ${SEAWEED_SCATTER.ripple.across.toFixed(4)} * cos( swRip ) ) ) * ( ${SEAWEED_SCATTER.ripple.amp.toFixed(4)} * swFrac / swK );`
// The current's along-and-across of water.js currentDrift, leaning the whole clump by its height squared.
const LEAN_GLSL = /* glsl */ `
    float swT = uSwayT + dot( swRoot.xz, uSwayDir ) * ${SEAWEED_SCATTER.lag.toFixed(4)} + swHash * 2.0;
    float swAlong = ${CURRENT.slowShare.toFixed(4)} * sin( ${TAU} * swT / ${CURRENT.slow.toFixed(4)} ) + ${(1 - CURRENT.slowShare).toFixed(4)} * sin( ${TAU} * swT / ${CURRENT.fast.toFixed(4)} + 1.7 );
    float swAcross = ${CURRENT.cross.toFixed(4)} * sin( ${TAU} * swT / ${(CURRENT.slow * 0.61).toFixed(4)} + 0.9 );
    vec3 swWorld = vec3( uSwayDir.x * swAlong - uSwayDir.y * swAcross, 0.0, uSwayDir.y * swAlong + uSwayDir.x * swAcross ) * ( ${SEAWEED_SCATTER.sway.toFixed(4)} * swFrac * swFrac * uSwayGeoH * swK );
    // Back through the instance's rotation and scale, so the lean runs down the current in the world whatever the clump's yaw.
    transformed += transpose( mat3( instanceMatrix ) ) * swWorld / swK2;`

export class SeaweedScatter {
  /**
   * @param height V2Height: heightAt(x, z); @param water WaterSurfaces: levelAt(x, z)
   * @param patch (material, cacheKey) => lights the clump's material
   * @param cards the LitterCards that draw the far clumps
   * @param ground TerrainV2, whose drawn bed each clump roots in (drawn-ground.js); without it, the field
   */
  constructor(scene, height, water, { seed, patch, cards, ground = null }) {
    checkDrawnGround(ground, 'SeaweedScatter')
    if (typeof height.heightAt !== 'function') throw new Error('SeaweedScatter needs a height field with heightAt')
    if (typeof water.levelAt !== 'function') throw new Error('SeaweedScatter needs WaterSurfaces, for levelAt')
    const C = SEAWEED_SCATTER
    this.height = height
    this.ground = ground
    this.gver = ground ? ground.groundVersion : 0
    this.water = water
    this.seed = seed
    this.tiles = new Map()
    const geo = seaweedGeometry(C.seed)
    geo.computeBoundingBox()
    this.geoHeight = geo.boundingBox.max.y
    // Round about the stem, since the card photographs the clump turned to cardYaw.
    const pos = geo.attributes.position
    let reach = 0
    for (let i = 0; i < pos.count; i++) reach = Math.max(reach, Math.hypot(pos.getX(i), pos.getZ(i)))
    this.bounds = { halfX: reach, halfZ: reach, height: this.geoHeight }
    const heading = (CURRENT.heading * Math.PI) / 180
    this.uniforms = {
      uSwayT: { value: 0 },
      uSwayGeoH: { value: this.geoHeight },
      uSwayDir: { value: new THREE.Vector2(Math.sin(heading), -Math.cos(heading)) },
    }

    this.material = seaweedMaterial()
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec3 blade;\n${SWAY_DECL}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n  {${SWAY_VARS}${RIPPLE_GLSL}${LEAN_GLSL}\n  }`)
      withFade(shader)
    }
    patch(this.material, 'v2-seaweed')
    this.mesh = this._layer(geo, this.material, 'v2-seaweed')
    scene.add(this.mesh)

    // The far rung: the clump's side view as one spun picture of the shared litter cards, standing still. Its picture arrives with bakeCard; until then no card stands.
    this.litterCards = cards
    this.cardPicture = cards.addPicture(cardPicture('spun', this.bounds))
    this.cards = PropArena.over(cards.meshes, C.cards, 'v2-seaweed-card', { budget: cards.claim('seaweed', C.cards) })
    // The card each far clump stands on, and the cards free to stand another.
    this.cardOf = new Map()
    this.cardFree = []
    this.cardReady = false
    // Each clump's rung at the last split, and the clumps crossing NEAR_M: drawn on both rungs for PROP_FADE_SECONDS, the one dithering in as the other dithers out.
    this.rungs = new Map()
    this.fading = new Map()

    this.at = null
    this.splitAt = null
    this._m = new THREE.Matrix4()
    this._q = new THREE.Quaternion()
    this._s = new THREE.Vector3()
    this._p = new THREE.Vector3()
    this._up = new THREE.Vector3(0, 1, 0)
  }

  _layer(geo, material, name) {
    const mesh = new THREE.InstancedMesh(geo, material, SEAWEED_SCATTER.capacity)
    geo.setAttribute('aPropFade', new THREE.InstancedBufferAttribute(new Float32Array(SEAWEED_SCATTER.capacity).fill(1), 1))
    mesh.name = name
    // Instances span the whole radius; the one bounding sphere would have to be the radius anyway.
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.visible = false
    return mesh
  }

  /** Photograph the clump into its picture and start standing the far clumps as cards. Once. */
  bakeCard(renderer) {
    if (this.cardReady) throw new Error('SeaweedScatter.bakeCard: already baked')
    // Double-sided like the clump, or every blade whose back faces the camera drops out of the picture.
    const material = new THREE.MeshBasicMaterial({ map: this.material.map, toneMapped: false, alphaTest: 0.5, side: THREE.DoubleSide })
    const subject = new THREE.Mesh(this.mesh.geometry, material)
    subject.rotation.y = cardYaw(this.mesh.geometry, this.bounds.halfX)
    this.litterCards.bake(renderer, this.cardPicture, subject, null, this.bounds, 'spun')
    material.dispose()
    this.cardReady = true
    this.splitAt = null
  }

  /**
   * Brings the tiles in reach of (x, z) up to date (on crossing into a new tile) and re-sorts the clumps between the mesh
   * and the card (on moving SPLIT_M), and sets the sway to wall-clock second `t` (the clock water.js currentDrift runs on).
   */
  place(x, z, t) {
    this.uniforms.uSwayT.value = t
    const C = SEAWEED_SCATTER
    const gx = Math.floor(x / C.tile), gz = Math.floor(z / C.tile)
    if (this.at === null || this.at[0] !== gx || this.at[1] !== gz) {
      this.at = [gx, gz]
      const changed = walkTiles(
        this.tiles, (gx + 0.5) * C.tile, (gz + 0.5) * C.tile, C.tile, C.radius,
        (tx, tz) => this._tile(tx, tz),
        () => {},
      )
      if (changed > 0) this.splitAt = null
    }
    if (this.ground && this.ground.groundVersion !== this.gver) this._reground()
    // A finished dissolve re-splits at once, dropping the departed rung's copy.
    const now = getPropClock()
    for (const t0 of this.fading.values()) if (!(now - t0 >= 0 && now - t0 <= PROP_FADE_SECONDS)) this.splitAt = null
    if (this.splitAt !== null && Math.hypot(x - this.splitAt[0], z - this.splitAt[1]) < C.splitM) return
    this.splitAt = [x, z]
    this._split(x, z)
  }

  _tile(tx, tz) {
    const sites = weedSites(tx, tz, this.seed, (px, pz) => this.water.levelAt(px, pz), (px, pz) => this.height.heightAt(px, pz))
    for (const s of sites) s.y = drawnHeight(this.ground, s.x, s.z, s.y)
    const mats = new Float32Array(sites.length * 16)
    sites.forEach((s, i) => {
      const k = s.h / this.geoHeight
      this._q.setFromAxisAngle(this._up, s.yaw)
      this._m.compose(this._p.set(s.x, s.y, s.z), this._q, this._s.set(k, k, k)).toArray(mats, i * 16)
    })
    return { tx, tz, sites, mats }
  }

  /** Root again every clump of the tiles whose drawn bed has been redrawn. */
  _reground() {
    const since = this.gver
    this.gver = this.ground.groundVersion
    const size = SEAWEED_SCATTER.tile
    for (const { tx, tz, sites, mats } of this.tiles.values()) {
      if (sites.length === 0 || !redrawnSince(this.ground, tx * size, tz * size, (tx + 1) * size, (tz + 1) * size, since)) continue
      sites.forEach((s, i) => {
        s.y = heightUnder(this.ground, this.height, s.x, s.z)
        mats[i * 16 + 13] = s.y
        const id = this.cardOf.get(s)
        if (id !== undefined) this.cards.setMatrixAt(id, this._m.fromArray(mats, i * 16))
      })
      this.splitAt = null
    }
  }

  /** Clumps within NEAR_M of (x, z) into the mesh, the rest within CULL_M onto cards (or nowhere, before the card is baked). */
  _split(x, z) {
    const C = SEAWEED_SCATTER
    const near2 = C.nearM * C.nearM, cull2 = C.cullM * C.cullM
    const now = getPropClock()
    const fade = this.cardReady && dissolvesOn()
    const rungs = new Map()
    const carded = new Set()
    // The cards she has left behind are freed before any is stood, so a long step never needs both places' cards at once.
    for (const [s, id] of this.cardOf) {
      if ((s.x - x) ** 2 + (s.z - z) ** 2 > cull2) this._drop(s, id)
    }
    let n = 0
    const put = (near, s, mats, i, t0, arriving) => {
      if (near) {
        const k = n++
        if (k === C.capacity) throw new Error(`SeaweedScatter: more than ${C.capacity} clumps near her`)
        this.mesh.instanceMatrix.array.set(mats.subarray(i * 16, i * 16 + 16), 16 * k)
        if (t0 === null) setPropSolidAt(this.mesh, k)
        else setPropFadeTimerAt(this.mesh, k, t0, arriving)
        return
      }
      carded.add(s)
      let id = this.cardOf.get(s)
      if (id === undefined) {
        id = this.cardFree.length > 0 ? this.cardFree.pop() : this._card()
        this.cardOf.set(s, id)
        this.cards.setMatrixAt(id, this._m.fromArray(mats, i * 16))
      }
      if (t0 === null) setPropSolidAt(this.cards, id)
      else setPropFadeTimerAt(this.cards, id, t0, arriving)
      this.cards.setVisibleAt(id, true)
    }
    for (const t of this.tiles.values()) {
      t.sites.forEach((s, i) => {
        const dx = s.x - x, dz = s.z - z, d2 = dx * dx + dz * dz
        const near = d2 <= near2
        rungs.set(s, near)
        const was = this.rungs.get(s)
        // A clump turning back mid-dissolve restarts from now; the stipple jumps once, as the surface LODs' do.
        if (fade && was !== undefined && was !== near) this.fading.set(s, now)
        let t0 = this.fading.get(s) ?? null
        if (t0 !== null && !(now - t0 >= 0 && now - t0 <= PROP_FADE_SECONDS)) {
          this.fading.delete(s)
          t0 = null
        }
        if (near || (this.cardReady && d2 <= cull2)) put(near, s, t.mats, i, t0, true)
        if (t0 !== null) put(!near, s, t.mats, i, t0, false)
      })
    }
    for (const s of this.fading.keys()) if (!rungs.has(s)) this.fading.delete(s)
    for (const [s, id] of this.cardOf) if (!carded.has(s)) this._drop(s, id)
    this.rungs = rungs
    this.mesh.count = n
    this.mesh.visible = n > 0
    this.mesh.instanceMatrix.needsUpdate = true
  }

  _card() {
    if (this.cardOf.size === SEAWEED_SCATTER.cards) throw new Error(`SeaweedScatter: more than ${SEAWEED_SCATTER.cards} clumps on cards`)
    const id = this.cards.addInstance(0)
    this.cards.setLayerShiftAt(id, this.cardPicture)
    return id
  }

  _drop(site, id) {
    this.cards.setVisibleAt(id, false)
    this.cardOf.delete(site)
    this.cardFree.push(id)
  }

  dispose() {
    this.cards.dispose()
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.map.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }
}
