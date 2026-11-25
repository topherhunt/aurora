// The draw audit: for one frame, what each drawable put on screen, read as the change in renderer.info around that
// object's own draw. The rows therefore sum to the frame's totals by construction, and what is left over (`other`) is
// draws no scene object made: the background, or a render nested inside the main one. The trace battery takes one per
// step (perf-trace.js), so a step that claims to switch a layer off is checked against what was still drawn.
// Counts are two-eye sums, as renderer.info is. Hooks exist only between arm() and take().

import { layerOf, isDepth } from './perf-census.js'

/** Rows kept per pass; the rest fold into one `(rest)` row so the sums still hold. */
const MAX_ROWS = 48

/** The object's name, else its nearest named ancestor's with the object's type. */
function nameOf(obj) {
  if (obj.name) return obj.name
  for (let o = obj.parent; o; o = o.parent) if (o.name) return `${o.name}/${obj.type}`
  return obj.type
}

const instancesOf = (obj, geometry) => (obj.isBatchedMesh ? obj._multiDrawCount : obj.isInstancedMesh ? obj.count : Number.isFinite(geometry.instanceCount) ? geometry.instanceCount : 1)

export class DrawAudit {
  /**
   * @param scene     the main scene
   * @param renderer  whose info.render is read
   * @param mainPass  (renderer, camera) => whether a draw with this camera is the main pass (Census.mainPass)
   * @param shares    (object) => [[owner, instances]] for a mesh several layers draw through (the litter cards), else null;
   *                  its row is split by owner, in proportion, so a layer's cards are seen to leave with the layer
   */
  constructor(scene, renderer, mainPass, shares) {
    this.scene = scene
    this.renderer = renderer
    this.mainPass = mainPass
    this.shares = shares
    this.armed = false
  }

  /** Hooks every drawable in the scene for the next frame. */
  arm() {
    if (this.armed) throw new Error('DrawAudit.arm: already armed')
    this.armed = true
    this.hooked = []
    this.main = new Map()
    this.off = new Map()
    const info = this.renderer.info.render
    let calls0 = 0
    let tris0 = 0
    this.scene.traverse((obj) => {
      if (!(obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite)) return
      const key = `${layerOf(obj)}|${nameOf(obj)}`
      const before = obj.onBeforeRender
      const after = obj.onAfterRender
      this.hooked.push({ obj, before, after, ownBefore: Object.prototype.hasOwnProperty.call(obj, 'onBeforeRender'), ownAfter: Object.prototype.hasOwnProperty.call(obj, 'onAfterRender') })
      // The object's own hooks run outside the bracket, so a render one of them starts is not counted as this draw.
      obj.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
        before.call(obj, renderer, scene, camera, geometry, material, group)
        calls0 = info.calls
        tris0 = info.triangles
      }
      obj.onAfterRender = (renderer, scene, camera, geometry, material, group) => {
        if (!isDepth(material)) {
          const rows = this.mainPass(renderer, camera) ? this.main : this.off
          let row = rows.get(key)
          if (!row) rows.set(key, row = { objects: new Map(), calls: 0, tris: 0 })
          row.calls += info.calls - calls0
          row.tris += info.triangles - tris0
          row.objects.set(obj, info.calls > calls0 ? instancesOf(obj, geometry) : 0)
          row.shares = this.shares(obj)
        }
        after.call(obj, renderer, scene, camera, geometry, material, group)
      }
    })
  }

  /** Removes the hooks without a result. */
  disarm() {
    for (const h of this.hooked) {
      if (h.ownBefore) h.obj.onBeforeRender = h.before
      else delete h.obj.onBeforeRender
      if (h.ownAfter) h.obj.onAfterRender = h.after
      else delete h.obj.onAfterRender
    }
    this.hooked = null
    this.armed = false
  }

  /**
   * Call after the main render of the hooked frame, with that frame's { calls, tris }. Returns
   * { calls, tris, main, off, other }: the frame's totals; per pass, rows of [layer, name, objects, instances, calls,
   * tris] by triangles (an object whose draw issued no call still counts as an object: three set its program up); and
   * `other`, [calls, tris] of the frame's totals that no main-pass row accounts for.
   */
  take(frame) {
    this.disarm()
    const table = (rows) => {
      const out = [...rows].flatMap(([key, row]) => {
        const [layer, name] = key.split('|')
        let inst = 0
        for (const n of row.objects.values()) inst += n
        const whole = [layer, name, row.objects.size, inst, row.calls, row.tris]
        const byOwner = new Map()
        for (const [owner, n] of row.shares ?? []) byOwner.set(owner, (byOwner.get(owner) ?? 0) + n)
        const shares = [...byOwner].sort((a, b) => b[1] - a[1])
        const total = shares.reduce((s, [, n]) => s + n, 0)
        if (total === 0) return [whole]
        // The largest owner carries the object, the calls and the rounding, so the split still sums to the mesh.
        const split = shares.map(([owner, n]) => [owner, `${name}:${owner}`, 0, n, 0, Math.round((row.tris * n) / total)])
        split[0][2] = whole[2]
        split[0][4] = whole[4]
        split[0][5] += row.tris - split.reduce((s, r) => s + r[5], 0)
        return split
      }).sort((a, b) => b[5] - a[5] || b[4] - a[4])
      if (out.length <= MAX_ROWS) return out
      const rest = out.slice(MAX_ROWS).reduce((sum, r) => { for (let i = 2; i < 6; i++) sum[i] += r[i]; return sum }, ['(rest)', `${out.length - MAX_ROWS} more names`, 0, 0, 0, 0])
      return [...out.slice(0, MAX_ROWS), rest]
    }
    const main = table(this.main)
    const result = {
      calls: frame.calls, tris: frame.tris, main, off: table(this.off),
      other: [frame.calls - main.reduce((s, r) => s + r[4], 0), frame.tris - main.reduce((s, r) => s + r[5], 0)],
    }
    this.main = this.off = null
    return result
  }
}
