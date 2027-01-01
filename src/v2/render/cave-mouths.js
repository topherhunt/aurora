// The cave mouths on the overworld (design/39-caves.md §2): at each, the tunnel mouth (tools/props/tunnel-mouth.mjs) let into the hill, and a lid over its opening that writes depth alone. The tunnel draws first, then the lid, then the water and the ground, which the lid keeps out of the opening. Past NEAR_M a mouth is one of the shared far cards.
import * as THREE from 'three'
import { MOUTH } from '../caves/sites.js'
import { LID_ORDER } from '../boats.js'
import { gltfLoader } from './critters.js'
import { cardPicture } from './litter-cards.js'
import { PropArena } from './prop-arena.js'
import { CLASS_EPS, C_ROCK, shade } from '../terrain/chunk-mesh-v2.js'
import { smoothstep } from '../../sim/mathx.js'

const NEAR_M = 50
const FAR_M = 220
// Metres of the way back a mouth keeps the rung it has.
const HYSTERESIS_M = 3
// The lip's lean back per metre up (tunnel-mouth.mjs LEAN), which the card takes too, and how far out of the mesh's face it stands.
const LEAN = Math.tan((20 * Math.PI) / 180)
const CARD_OUT = 0.3
// Where she comes out: metres out from the foot, on the level ground before the mouth.
const APRON_M = 3

/** The shipped tunnel: its geometry, the map it is photographed in, and its lid, a fan over the outline the GLB's extras carry. */
export async function loadTunnelMouth() {
  const url = 'gen-props/tunnel-mouth.glb'
  const gltf = await (await gltfLoader()).loadAsync(url)
  const meshes = []
  gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o) })
  if (meshes.length !== 1) throw new Error(`${url}: expected one mesh, found ${meshes.length}`)
  const { geometry, material } = meshes[0]
  if (!material.map || !geometry.getAttribute('color')) throw new Error(`${url}: needs a colour map and vertex colours`)
  return { geometry, map: material.map, lid: lidGeometry(gltf.scene.userData.lid) }
}

export function lidGeometry(ring) {
  if (!Array.isArray(ring) || ring.length < 3) throw new Error('the tunnel mouth carries no lid outline')
  const mid = [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / ring.length)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...mid, ...ring.flat()], 3))
  g.setIndex(ring.flatMap((_, i) => [0, i + 1, ((i + 1) % ring.length) + 1]))
  return g
}

// Where the cliff beside and over a mouth is asked its colour and slope: [metres in past the foot, metres across], clear of the cleft.
const CLIFF_SPOTS = [2, 3, 4, 5, 6].flatMap((s) => [-4.5, -3.5, 3.5, 4.5].map((t) => [s, t])).concat([5.5, 6.5, 7.5].flatMap((s) => [-1.5, 0, 1.5].map((t) => [s, t])))

/** The rock round mouth m as the terrain draws it, the steepest counting most: `tint` its colour over C_ROCK, which the tunnel's own is laid round, and `normal` the way it faces. */
export function cliffAt(m, field, layers) {
  const { altLo, altSpan } = field.bands, e = CLASS_EPS, rgb = [0, 0, 0]
  const tint = new THREE.Color(0, 0, 0), normal = new THREE.Vector3()
  let sum = 0
  for (const [s, t] of CLIFF_SPOTS) {
    const x = m.x - m.nx * s + m.nz * t, z = m.z - m.nz * s - m.nx * t, h = field.heightAt(x, z, e)
    const gx = (field.heightAt(x + e, z, e) - field.heightAt(x - e, z, e)) / (2 * e), gz = (field.heightAt(x, z + e, e) - field.heightAt(x, z - e, e)) / (2 * e)
    const ny = 1 / Math.hypot(gx, 1, gz), w = 0.02 + smoothstep(0.86, 0.62, ny)
    shade(h, ny, field.snowLineAt(x, z), layers.snow.band, layers.dirtAt(x, z), layers.shoreAt(x, z, h), altLo, altSpan, x, z, rgb, 0)
    tint.r += w * rgb[0]; tint.g += w * rgb[1]; tint.b += w * rgb[2]
    normal.x -= w * gx * ny; normal.y += w * ny; normal.z -= w * gz * ny
    sum += w
  }
  tint.setRGB(tint.r / sum / C_ROCK[0], tint.g / sum / C_ROCK[1], tint.b / sum / C_ROCK[2])
  return { tint, normal: normal.normalize() }
}

/** Mouth m's mesh frame in the world, `out` metres further out of the hill, leaning back `lean` a metre. */
function seatMatrix(m, out = 0, lean = 0) {
  const s = MOUTH.seat - out
  return new THREE.Matrix4().set(
    m.nz, -lean * m.nx, m.nx, m.x - m.nx * s,
    0, 1, 0, m.y + MOUTH.lift,
    -m.nx, -lean * m.nz, m.nz, m.z - m.nz * s,
    0, 0, 0, 1)
}

export class CaveMouths {
  /** `mouths` are the world plan's, `tunnel` loadTunnelMouth's answer, `stone` the cliffs' tile, `cards` the LitterCards that draws the far rung, `field` and `layers` the ground, whose colour each mouth takes. */
  constructor(mouths, scene, { tunnel, stone, cards, field, layers }) {
    this.mouths = mouths
    this.tunnel = tunnel
    this.material = new THREE.MeshLambertMaterial({ map: stone, vertexColors: true })
    this.lidMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })
    this.rocks = new THREE.InstancedMesh(tunnel.geometry, this.material, mouths.length)
    this.lids = new THREE.InstancedMesh(tunnel.lid, this.lidMaterial, mouths.length)
    this.rocks.name = 'v2-cavemouths-rock'
    this.lids.name = 'v2-cavemouths-lid'
    this.lids.renderOrder = LID_ORDER
    this.rocks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mouths.length * 3).fill(1), 3)
    for (const mesh of [this.rocks, this.lids]) { mesh.count = 0; mesh.visible = false; scene.add(mesh) }

    tunnel.geometry.computeBoundingBox()
    const { min, max } = tunnel.geometry.boundingBox
    this.cardBounds = { halfX: Math.max(-min.x, max.x), halfZ: Math.max(-min.z, max.z), height: max.y }
    this.cardSlots = cards
    this.picture = cards.addPicture({ ...cardPicture('fixed', this.cardBounds), slope: true })
    this.cards = PropArena.over(cards.meshes, mouths.length, 'v2-cavemouths-card', { budget: cards.claim('cave mouths', mouths.length) })
    this.seats = mouths.map((m) => {
      const id = this.cards.addInstance(0)
      const { tint, normal } = cliffAt(m, field, layers)
      const card = seatMatrix(m, CARD_OUT, LEAN)
      normal.toArray(card.elements, 8)
      this.cards.setMatrixAt(id, card)
      this.cards.setColorAt(id, tint)
      this.cards.setLayerShiftAt(id, this.picture)
      this.cards.setVisibleAt(id, false)
      return { id, matrix: seatMatrix(m), tint, rung: 'none' }
    })
  }

  get materials() { return [this.material] }

  /** Photograph the tunnel from the front into the card's picture. Call once the renderer is up. */
  bakeCard(renderer) {
    const { geometry, map } = this.tunnel
    const material = new THREE.MeshBasicMaterial({ map, vertexColors: true, toneMapped: false })
    // Stood upright: the card itself leans.
    const mesh = new THREE.Mesh(geometry, material)
    // Square on, depth does not show, and half of it keeps the tunnel's end within the baker's 20 m.
    mesh.scale.z = 0.5
    this.cardSlots.bake(renderer, this.picture, mesh, map, this.cardBounds, 'fixed')
    material.dispose()
    map.dispose()
  }

  /** The mouth whose middle her feet at (x, y, z) have passed, or null. */
  entered(x, y, z) {
    for (const m of this.mouths) {
      const dx = x - m.x, dz = z - m.z
      if (Math.abs(dx) > 8 || Math.abs(dz) > 8 || Math.abs(y - m.y) > 1.5) continue
      const s = -(dx * m.nx + dz * m.nz)
      if (s >= MOUTH.portal && s < MOUTH.portal + 2 && Math.abs(dx * m.nz - dz * m.nx) <= MOUTH.half) return m
    }
    return null
  }

  /** Mouth m's opening for a teleport lob: a point on its plane, facing out, its width and height, and the metres either side that catch one. */
  door(m) {
    return { x: m.x - m.nx * MOUTH.door, y: m.y, z: m.z - m.nz * MOUTH.door, nx: m.nx, nz: m.nz, w: 2 * MOUTH.half, h: MOUTH.doorH, depth: MOUTH.doorDepth }
  }

  /** The step before mouth m, facing out. */
  apron(m) {
    return { x: m.x + m.nx * APRON_M, y: m.y, z: m.z + m.nz * APRON_M }
  }

  update(camX, camY, camZ) {
    let moved = false
    for (let k = 0; k < this.mouths.length; k++) {
      const m = this.mouths[k], seat = this.seats[k]
      const d = Math.hypot(m.x - camX, m.y - camY, m.z - camZ)
      const near = NEAR_M + (seat.rung === 'mesh' ? HYSTERESIS_M : 0), far = FAR_M + (seat.rung === 'none' ? 0 : HYSTERESIS_M)
      const rung = d < near ? 'mesh' : d < far ? 'card' : 'none'
      if (rung === seat.rung) continue
      this.cards.setVisibleAt(seat.id, rung === 'card')
      moved ||= rung === 'mesh' || seat.rung === 'mesh'
      seat.rung = rung
    }
    if (!moved) return
    const near = this.seats.filter((seat) => seat.rung === 'mesh')
    for (const mesh of [this.rocks, this.lids]) {
      near.forEach((seat, i) => mesh.setMatrixAt(i, seat.matrix))
      mesh.count = near.length
      mesh.visible = near.length > 0
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    near.forEach((seat, i) => this.rocks.setColorAt(i, seat.tint))
    this.rocks.instanceColor.needsUpdate = true
  }

  dispose() {
    for (const seat of this.seats) this.cards.setVisibleAt(seat.id, false)
    for (const mesh of [this.rocks, this.lids]) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose() }
    this.material.dispose()
    this.lidMaterial.dispose()
  }
}
