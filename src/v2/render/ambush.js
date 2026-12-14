// A cave cap's ambush eaten above ground (eating.js, main.js eatFrom): DREAPER.ambush.n dreapers called up pathM off from where she ate, closing on her over the ground, keeping by her until homeS, then walking off and fading. The eater's client relays a mark of where she stands every AMBUSH.markS (`da:<call>,<n>`, mode 'mark'); every client walks the same crew from the same marks at a fixed step (`_sim`), so the room sees one ambush. The look is the cave dreapers' own asset (render/dreapers.js), lent by `asset()`.

import THREE from '../../three-instance.js'
import { hash32, swing } from '../../sim/score.js'
import { snap } from '../creature-net.js'
import { COATS, COAT_BASE, CLIPS, DREAPER } from './dreapers.js'
import { groundFeet, makePuppetMaterials, makeSettledMaterial } from './puppet.js'
import { makePuppet } from './baked-puppet.js'
import { LOD_TIERS } from './snowmen.js'
import { critterTier } from './critters.js'

export const AMBUSH = { markS: 2, stepS: 0.1, keepM: 3, threatenS: 2, goS: 10, fadeS: 1, mutterS: [6, 14] }
const WIRE = 'da'
const PLANTED = new Set(['idle'])
const ONE_SHOT = new Set()
const UP = new THREE.Vector3(0, 1, 0)
const _quat = new THREE.Quaternion()
const _pos = new THREE.Vector3()
const _scl = new THREE.Vector3()
const unit = (...ints) => hash32(...ints) / 4294967296

export class Ambush {
  /** `heightAt(x, z)` the ground; `asset()` the dreapers' loaded asset, or null while it loads (asking starts the load). */
  constructor(scene, { heightAt, asset }) {
    this.heightAt = heightAt
    this.asset = asset
    this.calls = new Map()
    this.outbox = []
    this.said = []
    this.group = new THREE.Group()
    this.group.name = 'v2-ambush'
    scene.add(this.group)
    this.plain = makeSettledMaterial('ambush')
    this.plain.color.setRGB(...COAT_BASE)
    this.mats = Array.from({ length: DREAPER.ambush.n }, () => makePuppetMaterials('ambush', this.plain))
    this.materials = [this.plain, ...this.mats.flatMap((m) => [m.in, m.out])]
    this.free = null
    this.durations = null
    this.frame = 0
  }

  /** She ate an ambush at (x, z): her call, its first mark relayed. */
  call(x, z, now) {
    const id = Math.floor(Math.random() * 2 ** 31).toString(36)
    this._mark(id, 0, snap(now), snap(x), snap(z), true)
    this.outbox.push([`${WIRE}:${id},0`, snap(now), snap(x), 0, snap(z), 0, -1, 'mark', null])
  }

  /** Each frame with her at (x, z): her calls' next marks, every markS while they last. */
  follow(x, z, now) {
    for (const [id, c] of this.calls) {
      if (!c.mine || now - c.t0 >= DREAPER.homeS) continue
      const n = Math.floor((now - c.t0) / AMBUSH.markS)
      if (n <= c.sent) continue
      c.sent = n
      this._mark(id, n, snap(now), snap(x), snap(z), true)
      this.outbox.push([`${WIRE}:${id},${n}`, snap(now), snap(x), 0, snap(z), 0, -1, 'mark', null])
    }
  }

  apply(anchor, now) {
    const [key, T, x, , z, , , mode, by] = anchor
    if (by === null) return
    if (mode !== 'mark' || ![T, x, z].every(Number.isFinite)) throw new Error(`Ambush: no mark ${JSON.stringify(anchor)}`)
    const [id, n] = key.slice(WIRE.length + 1).split(',')
    if (T + DREAPER.homeS + AMBUSH.goS < now) return
    this._mark(id, Number(n), T, x, z, false)
  }

  pending(into = []) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
    return into
  }

  _mark(id, n, T, x, z, mine) {
    let c = this.calls.get(id)
    if (c === undefined) {
      c = { id, mine, marks: [], t0: Infinity, crew: [], simT: Infinity, sent: 0, seed: hash32(...[...id].map((ch) => ch.charCodeAt(0))) }
      this.calls.set(id, c)
    }
    if (c.marks.some((m) => m.n === n)) return
    c.marks.push({ n, T, x, z })
    c.marks.sort((a, b) => a.n - b.n)
    if (n === 0) c.t0 = T
    c.simT = Infinity
  }

  /** Call `c`'s crew walked from its first mark to `now` at AMBUSH.stepS, from the start when a mark came since; false until its first mark is heard. */
  _sim(c, now) {
    const first = c.marks[0]
    if (first.n !== 0) return false
    const { n, pathM } = DREAPER.ambush
    if (c.crew.length === 0) c.crew = Array.from({ length: n }, (_, i) => ({ i, side: unit(c.seed, 1) * 2 * Math.PI + (i * 2 * Math.PI) / n, x: 0, z: 0, h: 0, speed: 0, at: Infinity, clip: 'walk', cue: 0, coat: new THREE.Color(...COATS[(c.seed + i) % COATS.length].map((v, k) => v / COAT_BASE[k])), puppet: null, lod: LOD_TIERS, mutter: c.t0 + 1 + i * 2 }))
    if (c.simT === Infinity) {
      c.simT = c.t0
      for (const d of c.crew) Object.assign(d, { x: first.x + pathM * Math.cos(d.side), z: first.z - pathM * Math.sin(d.side), h: d.side + Math.PI, speed: 0, at: Infinity })
    }
    const S = AMBUSH.stepS
    for (; c.simT + S <= now; c.simT += S) {
      const s = c.simT + S
      let m = first
      for (const k of c.marks) if (k.T <= s) m = k
      for (const d of c.crew) {
        if (s - c.t0 < DREAPER.homeS) {
          const gx = m.x + AMBUSH.keepM * Math.cos(d.side), gz = m.z - AMBUSH.keepM * Math.sin(d.side)
          const dx = gx - d.x, dz = gz - d.z, dist = Math.hypot(dx, dz)
          if (dist > 0.3) {
            const step = Math.min(dist, DREAPER.chaseMps * S)
            d.x += (dx / dist) * step
            d.z += (dz / dist) * step
            d.h = Math.atan2(-dz, dx)
            d.speed = DREAPER.chaseMps
            if (dist > 1.5) d.at = Infinity
          } else {
            d.speed = 0
            if (d.at === Infinity) d.at = s
            d.h += swing(d.h, Math.atan2(-(m.z - d.z), m.x - d.x)) * Math.min(1, 4 * S)
          }
        } else {
          d.x += Math.cos(d.side) * DREAPER.walkMps * S
          d.z -= Math.sin(d.side) * DREAPER.walkMps * S
          d.h = d.side
          d.speed = DREAPER.walkMps
        }
        const clip = d.speed > DREAPER.walkMps ? 'run' : d.speed > 0 ? 'walk' : s - d.at < AMBUSH.threatenS ? 'threaten' : 'idle'
        if (clip !== d.clip) { d.clip = clip; d.cue++ }
      }
    }
    return true
  }

  /** `fn(x, y, z)` at each of the crew's heads, for the townsfolk's dread. */
  heads(fn) {
    for (const c of this.calls.values()) for (const d of c.crew) fn(d.x, this.heightAt(d.x, d.z) + DREAPER.heightM, d.z)
  }

  /** The feet `{ x, y, z }` of her own calls' crew into `into`, for the leafkin's dread, which her client alone raises (render/villagers.js formed). */
  feet(into) {
    for (const c of this.calls.values()) if (c.mine) for (const d of c.crew) into.push({ x: d.x, y: this.heightAt(d.x, d.z), z: d.z })
    return into
  }

  /** Their mutters since the last call, for the ear (audio/ambience.js `voiced`). */
  voices(into) {
    for (const v of this.said) into.push(v)
    this.said.length = 0
    return into
  }

  update(dt, her, now) {
    this.frame++
    for (const [id, c] of this.calls) {
      if (now > Math.min(c.t0, c.marks[c.marks.length - 1].T) + DREAPER.homeS + AMBUSH.goS + AMBUSH.fadeS) { for (const d of c.crew) this._release(d); this.calls.delete(id); continue }
      if (!this._sim(c, now)) continue
      for (const d of c.crew) if (now >= d.mutter && now - c.t0 < DREAPER.homeS) {
        const [lo, hi] = AMBUSH.mutterS
        d.mutter = now + lo + Math.random() * (hi - lo)
        this.said.push({ sound: `dreaperChatter${1 + Math.floor(Math.random() * 4)}`, rule: 'dreaperChatter', rate: 1, x: d.x, y: this.heightAt(d.x, d.z) + DREAPER.heightM * 0.85, z: d.z })
      }
    }
    if (this.calls.size === 0) return
    if (this.free === null) {
      const asset = this.asset()
      if (asset === null) return
      this._dress(asset)
    }
    const A = this.asset(), k = DREAPER.heightM / A.height
    for (const c of this.calls.values()) {
      const gone = now > c.t0 + DREAPER.homeS + AMBUSH.goS
      for (const d of c.crew) {
        const y = this.heightAt(d.x, d.z), dist = Math.hypot(d.x - her.x, y - her.y, d.z - her.z)
        d.lod = gone || dist > DREAPER.awakeM ? LOD_TIERS : critterTier(DREAPER.heightM, dist, d.lod, LOD_TIERS)
        if (d.lod >= LOD_TIERS) {
          if (d.puppet !== null) { d.puppet.show(-1); d.puppet.step(dt); if (d.puppet.done) this._release(d) }
          continue
        }
        if (d.puppet === null) {
          if (this.free.length === 0) continue
          d.puppet = this.free.pop()
          this.group.add(d.puppet.group)
        }
        const p = d.puppet
        p.show(d.lod)
        p.play(d.clip, d.cue)
        p.mixer.timeScale = d.speed > 0 ? d.speed / (A.gait[d.clip === 'run' ? 'run' : 'walk'] * k) : 1
        if (p.baked) p.tint.copy(d.coat)
        groundFeet(p, { x: d.x, y, z: d.z, heading: d.h, k, speed: d.speed, clip: d.clip }, this, PLANTED, (this.frame + d.i) % 6 === 0)
        p.step(dt)
        _pos.set(d.x, y, d.z)
        _quat.setFromAxisAngle(UP, d.h)
        _scl.setScalar(k)
        p.group.matrix.compose(_pos, _quat, _scl)
        p.group.matrixWorldNeedsUpdate = true
      }
    }
  }

  _dress(asset) {
    this.durations = Object.fromEntries(asset.clips.map((c) => [c.name, c.duration]))
    for (const name of CLIPS) if (!(this.durations[name] > 0)) throw new Error(`Ambush: the asset carries no ${name} clip`)
    this.plain.map = asset.map
    this.plain.needsUpdate = true
    this.free = this.mats.map((mats) => {
      for (const m of [mats.in, mats.out]) { m.map = asset.map; m.color.setRGB(...COAT_BASE); m.needsUpdate = true }
      return makePuppet(asset, mats, { clipFade: 0.25, oneShot: ONE_SHOT })
    })
  }

  _release(d) {
    if (d.puppet === null) return
    d.puppet.release()
    this.group.remove(d.puppet.group)
    this.free.push(d.puppet)
    d.puppet = null
  }

  dispose() {
    this.group.removeFromParent()
    for (const m of this.materials) m.dispose()
  }
}
