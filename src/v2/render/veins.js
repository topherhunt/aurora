import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { GEMS } from '../caves/veins.js'

// Ore veins and gems on a cave's walls (caves/veins.js places them), drawn as the item each yields: a few of the kind's own mesh and
// material (items.js, lit by the facing torch), scaled up and sunk part way into the rock, one InstancedMesh per kind. A vein is drawn only
// while a torch reaches it, since out of every torch's reach it would draw black on black and a cave holds ~150 of them at 500 triangles a
// piece. Nothing is drawn until setLooks.

// Each piece's longest side in metres and how many to a vein; a piece sinks VEIN_SINK of its size into the wall.
export const VEIN_PIECES = { ore: { size: [0.45, 0.7], count: [2, 3] }, gem: { size: [0.18, 0.3], count: [2, 4] } }
export const VEIN_SINK = 0.05

/** The wall frame at a vein: n out of the wall, t sideways along it, b = n x t. */
function frame(v) {
  const n = new THREE.Vector3(v.nx, v.ny, v.nz).normalize()
  const t = Math.hypot(n.x, n.z) < 1e-6 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-n.z, 0, n.x).normalize()
  return { n, t, b: new THREE.Vector3().crossVectors(n, t) }
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _s = new THREE.Vector3()

/** Each vein's pieces, cave-local: [{ id, kind, x, y, z, pieces: [{ at: Vector3, q: Quaternion, size }] }]. Deterministic: each vein rolls from its own id. */
export function veinPieces(veins) {
  return veins.map((v) => {
    let h = 2166136261
    for (const ch of v.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
    const rand = mulberry32(h >>> 0)
    const spec = GEMS.includes(v.kind) ? VEIN_PIECES.gem : VEIN_PIECES.ore
    const { n, t, b } = frame(v)
    const count = spec.count[0] + Math.floor(rand() * (spec.count[1] - spec.count[0] + 1))
    const spread = spec.size[1] * 0.9
    const pieces = Array.from({ length: count }, () => {
      const size = spec.size[0] + rand() * (spec.size[1] - spec.size[0])
      const at = new THREE.Vector3(v.x, v.y, v.z).addScaledVector(t, (rand() - 0.5) * spread).addScaledVector(b, (rand() - 0.5) * spread).addScaledVector(n, -VEIN_SINK * size)
      // Local z out of the wall, spun about it and tipped a little; setLooks turns each kind's thinnest side onto local z.
      const q = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(t, b, n)).multiply(_q.setFromEuler(_e.set((rand() - 0.5) * 0.7, (rand() - 0.5) * 0.7, rand() * Math.PI * 2)))
      return { at, q, size }
    })
    return { id: v.id, kind: v.kind, x: v.x, y: v.y, z: v.z, pieces }
  })
}

/** The vein layer, in `group` (cave-local, offset `oy` in y from the world the torches are in). */
export class VeinLayer {
  constructor(group, oy, veins) {
    this.group = group
    this.oy = oy
    this.veins = veinPieces(veins)
    this.mined = new Set()
    // kind -> { mesh, scale (metres to the worn geometry's units), align (its thinnest side onto +z) }; empty until setLooks.
    this.kinds = new Map()
    this.lit = new Uint8Array(this.veins.length)
    this.dirty = true
    // Pieces drawn after the last update.
    this.drawn = 0
  }

  /** `worn` items.js Items.worn: kind -> { geometry, material }, every vein kind landed. */
  setLooks(worn) {
    if (this.kinds.size > 0) throw new Error('VeinLayer.setLooks: twice')
    const counts = new Map()
    for (const v of this.veins) counts.set(v.kind, (counts.get(v.kind) ?? 0) + v.pieces.length)
    for (const [kind, cap] of counts) {
      const w = worn.get(kind)
      if (w === undefined) throw new Error(`VeinLayer.setLooks: no worn ${kind}`)
      const box = w.geometry.boundingBox
      const span = box.getSize(new THREE.Vector3())
      const thin = span.x <= span.y && span.x <= span.z ? new THREE.Vector3(1, 0, 0) : span.y <= span.z ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1)
      const mesh = new THREE.InstancedMesh(w.geometry, w.material, cap)
      mesh.name = `cave-vein-${kind}`
      mesh.frustumCulled = false
      mesh.count = 0
      this.group.add(mesh)
      this.kinds.set(kind, { mesh, scale: 1 / Math.max(span.x, span.y, span.z), align: new THREE.Quaternion().setFromUnitVectors(thin, new THREE.Vector3(0, 0, 1)) })
    }
    this.dirty = true
  }

  /** Veins whose ids are in `mined` are gone from the walls. */
  setMined(mined) {
    this.mined = mined
    this.dirty = true
  }

  /** Each frame: `torches` lighting.js's uTorch (world xyz, w strength) and `invReach` its uTorchInvReach. */
  update(torches, invReach) {
    if (this.kinds.size === 0) return
    let changed = this.dirty
    for (let i = 0; i < this.veins.length; i++) {
      const v = this.veins[i]
      let on = 0
      if (!this.mined.has(v.id)) {
        for (let k = 0; k < torches.length; k++) {
          const tw = torches[k]
          if (tw.w > 0 && Math.hypot(tw.x - v.x, tw.y - this.oy - v.y, tw.z - v.z) < 1 / invReach[k] + 1) { on = 1; break }
        }
      }
      if (this.lit[i] !== on) { this.lit[i] = on; changed = true }
    }
    if (!changed) return
    this.dirty = false
    for (const k of this.kinds.values()) k.mesh.count = 0
    this.drawn = 0
    for (let i = 0; i < this.veins.length; i++) {
      if (this.lit[i] === 0) continue
      const v = this.veins[i]
      const { mesh, scale, align } = this.kinds.get(v.kind)
      for (const p of v.pieces) {
        _m.compose(p.at, _q.multiplyQuaternions(p.q, align), _s.setScalar(p.size * scale))
        mesh.setMatrixAt(mesh.count++, _m)
        this.drawn++
      }
    }
    for (const k of this.kinds.values()) k.mesh.instanceMatrix.needsUpdate = true
  }

  /** The meshes go; the geometry and material are the items' own and stay. */
  dispose() {
    for (const k of this.kinds.values()) { k.mesh.removeFromParent(); k.mesh.dispose() }
    this.kinds.clear()
  }
}
