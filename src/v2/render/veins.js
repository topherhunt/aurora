import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { GEMS } from '../caves/veins.js'

// Ore veins and gems on a cave's walls (caves/veins.js places them), drawn as the item each yields: a few of the kind's own mesh and
// material (items.js, lit by the facing torch), one InstancedMesh per kind. Each piece is set into the rock as drawn (caves/surface.js), turned
// any way at all and sunk a rolled share of its depth along its triangle's normal: tier 0 strays from the field by more than a gem is deep, so a piece seated on the field hides behind the wall. A vein is
// drawn only while a torch reaches it, since out of every torch's reach it would draw black on black and a cave holds ~150 of them at 500
// triangles a piece. Nothing is drawn until setLooks, nor a vein before the drawn rock around it has arrived.

// Each piece's longest side in metres and how many to a vein; the share of its depth along its normal that is in the rock, rolled a piece.
export const VEIN_PIECES = { ore: { size: [0.45, 0.7], count: [2, 3] }, gem: { size: [0.18, 0.3], count: [2, 4] } }
export const VEIN_EMBED = [0.4, 0.9]
// How far from its spot on the wall plane a piece looks for the drawn rock.
const SEAT_REACH = 1

/** The wall frame about `n`, out of the wall: t sideways along it, b = n x t. */
function frame(n) {
  const t = Math.hypot(n.x, n.z) < 1e-6 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(-n.z, 0, n.x).normalize()
  return { n, t, b: new THREE.Vector3().crossVectors(n, t) }
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _at = new THREE.Vector3()
const _hit = [0, 0, 0, 0, 0, 0, 0]

/** Each vein's pieces as rolled, cave-local and not yet seated: [{ id, kind, x, y, z, n: the vein's unit normal, seated: false, pieces: [{ wall: [Vector3]
 *  spots on the wall plane to try in turn, size, turn: a uniformly random Quaternion, embed, at, nrm, q: null until seated, out: null until setLooks }] }].
 *  Deterministic: each vein rolls from its own id. */
export function veinPieces(veins) {
  return veins.map((v) => {
    let h = 2166136261
    for (const ch of v.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
    const rand = mulberry32(h >>> 0)
    const spec = GEMS.includes(v.kind) ? VEIN_PIECES.gem : VEIN_PIECES.ore
    const { n, t, b } = frame(new THREE.Vector3(v.nx, v.ny, v.nz).normalize())
    const count = spec.count[0] + Math.floor(rand() * (spec.count[1] - spec.count[0] + 1))
    const spread = spec.size[1] * 0.9
    const pieces = Array.from({ length: count }, () => {
      const size = spec.size[0] + rand() * (spec.size[1] - spec.size[0])
      const ot = (rand() - 0.5) * spread, ob = (rand() - 0.5) * spread
      // Off an edge of the wall the nearest rock faces elsewhere: the piece moves in toward the vein, which is on the rock.
      const wall = [1, 0.5, 0].map((f) => new THREE.Vector3(v.x, v.y, v.z).addScaledVector(t, ot * f).addScaledVector(b, ob * f))
      const u = rand(), a = rand() * Math.PI * 2, c = rand() * Math.PI * 2
      const turn = new THREE.Quaternion(Math.sqrt(1 - u) * Math.sin(a), Math.sqrt(1 - u) * Math.cos(a), Math.sqrt(u) * Math.sin(c), Math.sqrt(u) * Math.cos(c))
      const embed = VEIN_EMBED[0] + rand() * (VEIN_EMBED[1] - VEIN_EMBED[0])
      return { wall, size, turn, embed, at: null, nrm: null, q: null, out: null }
    })
    return { id: v.id, kind: v.kind, x: v.x, y: v.y, z: v.z, n, seated: false, pieces }
  })
}

// Lays vein `v`'s pieces on `surface`'s drawn rock: the nearest triangle facing out the way the vein does, its normal the piece's. False, and nothing
// laid, where the rock there has not arrived.
function seat(v, surface) {
  for (const p of v.pieces) {
    let ok = false
    for (const w of p.wall) {
      if (!surface.nearest(w.x, w.y, w.z, SEAT_REACH, _hit)) continue
      ok = w === p.wall[p.wall.length - 1] || _hit[3] * v.n.x + _hit[4] * v.n.y + _hit[5] * v.n.z > 0.5
      if (ok) break
    }
    if (!ok) return false
    p.at = new THREE.Vector3(_hit[0], _hit[1], _hit[2])
    // On the vein's own spot a triangle facing back into the rock (a fold the clustering left) gives way to the vein's normal.
    p.nrm = _hit[3] * v.n.x + _hit[4] * v.n.y + _hit[5] * v.n.z > 0.5 ? new THREE.Vector3(_hit[3], _hit[4], _hit[5]) : v.n.clone()
    const f = frame(p.nrm)
    // The frame's z is out of the rock, so the piece's depth along its normal is its turned mesh's along z (setLooks).
    p.q = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(f.t, f.b, p.nrm)).multiply(p.turn)
  }
  v.seated = true
  return true
}

/** The vein layer, in `group` (cave-local, offset `oy` in y from the world the torches are in), its pieces laid on `surface` (caves/surface.js, the rock as drawn). */
export class VeinLayer {
  constructor(group, oy, veins, surface) {
    this.group = group
    this.oy = oy
    this.surface = surface
    this.veins = veinPieces(veins)
    this.mined = new Set()
    // kind -> { mesh, scale (metres to the worn geometry's units) }; empty until setLooks.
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
      const span = w.geometry.boundingBox.getSize(new THREE.Vector3())
      const mesh = new THREE.InstancedMesh(w.geometry, w.material, cap)
      mesh.name = `cave-vein-${kind}`
      mesh.frustumCulled = false
      mesh.count = 0
      mesh.visible = false
      this.group.add(mesh)
      this.kinds.set(kind, { mesh, scale: 1 / Math.max(span.x, span.y, span.z) })
    }
    // Each piece's centre out of its foot along the normal, over its size: the mesh's extent along the turned z, cut at the piece's embed.
    const z = new THREE.Vector3()
    for (const v of this.veins) {
      const pos = worn.get(v.kind).geometry.attributes.position.array, { scale } = this.kinds.get(v.kind)
      for (const p of v.pieces) {
        z.set(0, 0, 1).applyQuaternion(_q.copy(p.turn).invert())
        let lo = Infinity, hi = -Infinity
        for (let i = 0; i < pos.length; i += 3) {
          const d = pos[i] * z.x + pos[i + 1] * z.y + pos[i + 2] * z.z
          if (d < lo) lo = d
          if (d > hi) hi = d
        }
        p.out = -(lo + p.embed * (hi - lo)) * scale
      }
    }
    this.dirty = true
  }

  /** The drawn rock of the `size` m cube at cave-local (x, y, z) has changed: the veins a piece of which could lie on it are laid again when next lit. */
  unseat(x, y, z, size) {
    const m = SEAT_REACH + 1
    for (const v of this.veins) {
      if (v.seated && v.x > x - m && v.x < x + size + m && v.y > y - m && v.y < y + size + m && v.z > z - m && v.z < z + size + m) { v.seated = false; this.dirty = true }
    }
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
        // A vein is laid when first lit, by when the rock around her has streamed in.
        if (on === 1 && !v.seated && !seat(v, this.surface)) on = 0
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
      const { mesh, scale } = this.kinds.get(v.kind)
      for (const p of v.pieces) {
        _m.compose(_at.copy(p.at).addScaledVector(p.nrm, p.size * p.out), p.q, _s.setScalar(p.size * scale))
        mesh.setMatrixAt(mesh.count++, _m)
        this.drawn++
      }
    }
    for (const { mesh } of this.kinds.values()) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.visible = mesh.count > 0
    }
  }

  /** The meshes go; the geometry and material are the items' own and stay. */
  dispose() {
    for (const k of this.kinds.values()) { k.mesh.removeFromParent(); k.mesh.dispose() }
    this.kinds.clear()
  }
}
