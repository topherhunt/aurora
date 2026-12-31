// The creatures an arrow can strike (design/57-archery.md): what of each it meets, whose hurt it is, and the frame an arrow in it rides.
//
// A target is `<prefix>:<key>`, the key its layer's own, the same on every client; a cave's carry its seed, so an arrow left in one cave is in nobody of another. An arrow's numbers are metres in its body's rigid frame: feet at the origin, +X the way it faces.
// Who hurts it: every client hears of the landing and calls `wound`, and one of them acts. That is the client already steering the creature, else the shooter's; a layer no client shares is hurt on each.

import THREE from '../three-instance.js'
import { damageOf } from './archery.js'
import { SINGE, SWORD } from './singe.js'
import { STANDING as DRAGON } from './render/dragons.js'
import { STANDING as DRAKE } from './render/bone-drakes.js'
import { STANDING as LITHIAN } from './render/lithians.js'

// The tip goes this far in, or to the middle of a body thinner than that.
const SINK_M = 0.14
const STEP_M = 0.03
// Two crossings nearer than this are the one skin, met at an edge.
const SKIN_M = 0.005
const Y = new THREE.Vector3(0, 1, 0)
const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const ONE = new THREE.Vector3(1, 1, 1)
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _d = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _inv = new THREE.Matrix4()
const _best = new THREE.Matrix4()

/** The rigid part of a drawn body's matrix, `oy` higher, into `out`; its scale. */
function rigid(matrix, oy, out) {
  matrix.decompose(_p, _q, _s)
  _p.y += oy
  out.compose(_p, _q, ONE)
  return Math.max(_s.x, _s.z)
}
const posed = (c, out) => { out.compose(_p.set(c.x, c.y, c.z), _q.setFromAxisAngle(Y, c.heading), ONE); return true }
const ofPuppet = (c, oy, out) => {
  if (c.puppet === null || c.puppet === undefined) return false
  rigid(c.puppet.group.matrix, oy, out)
  return true
}
/** The drawn body's frame, or where it stands when it is too far off to have a mesh. */
const drawn = (c, out) => ofPuppet(c, 0, out) || posed(c, out)

/** `shape` (walk.js shapeAt) in metres and `h` high, each `k` a unit. */
const sized = (shape, k, h) => ({ f: shape.f * k, s: shape.s * k, half: shape.half * k, r: shape.r * k, cross: shape.cross, h })
const upright = (h, r = 0.2) => ({ f: 0, s: 0, half: 0, r: r * h, cross: false, h })
const skins = new WeakMap()
/** A four-legged body's mesh at rest as drawn, in its own units: `tris`, nine numbers a triangle, and its extent. */
function skinOf(asset) {
  let g = skins.get(asset)
  if (g !== undefined) return g
  // The file's vertices lie on the rig's diagonal; `frame` turns them as the root joint does.
  const { yaw, t } = asset.frame, c = Math.cos(yaw), s = Math.sin(yaw)
  const geo = asset.tiers[0], pos = geo.getAttribute('position'), index = geo.index
  const tris = new Float32Array(index.count * 3)
  let x0 = Infinity, x1 = -Infinity, top = 0, r = 0
  for (let i = 0; i < index.count; i++) {
    const v = index.getX(i), px = pos.getX(v), pz = pos.getZ(v)
    const x = c * px + s * pz + t[0], y = pos.getY(v) + t[1], z = -s * px + c * pz + t[2]
    tris.set([x, y, z], i * 3)
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); top = Math.max(top, y); r = Math.max(r, Math.abs(z))
  }
  skins.set(asset, g = { tris, f: (x0 + x1) / 2, half: (x1 - x0) / 2, r, top })
  return g
}
/** A four-legged body's shape, `k` metres a unit. */
function legged(asset, k) {
  const g = skinOf(asset)
  return { tris: g.tris, k, f: g.f * k, s: 0, half: g.half * k, r: g.r * k, cross: false, h: g.top * k }
}
/** The least t past `from` where o + t * d, in metres, crosses a triangle of `shape`, from either side; Infinity for none. */
function crossing({ tris, k }, o, d, from) {
  const ox = o.x / k, oy = o.y / k, oz = o.z / k, dx = d.x / k, dy = d.y / k, dz = d.z / k
  let best = Infinity
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i], ay = tris[i + 1], az = tris[i + 2]
    const ux = tris[i + 3] - ax, uy = tris[i + 4] - ay, uz = tris[i + 5] - az
    const vx = tris[i + 6] - ax, vy = tris[i + 7] - ay, vz = tris[i + 8] - az
    const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx
    const det = ux * px + uy * py + uz * pz
    if (det === 0) continue
    const sx = ox - ax, sy = oy - ay, sz = oz - az
    const u = (sx * px + sy * py + sz * pz) / det
    if (u < 0 || u > 1) continue
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux
    const v = (dx * qx + dy * qy + dz * qz) / det
    if (v < 0 || u + v > 1) continue
    const t = (vx * qx + vy * qy + vz * qz) / det
    if (t >= from && t < best) best = t
  }
  return best
}

const caveKey = (L, id) => `${L.plan.seed}:${id}`
const inCave = (L, key) => (L.plan === null ? undefined : L.list.find((d) => caveKey(L, d.id) === key))
const drawnInCave = (L) => (L.plan === null ? [] : L.list.filter((d) => d.state !== 'dead' && d.puppet !== null))
/** A cave layer of `shape`, hurt by `hurt(L, id, share)`: any client's blow goes to the cave's host by the layer's own tally. */
const caveKind = (shape, hurt) => ({
  bodies: drawnInCave,
  key: (c, L) => caveKey(L, c.id),
  find: inCave,
  frame: (c, L, out) => ofPuppet(c, L.oy, out),
  shape,
  wound(L, key, share, now, mine) {
    const c = inCave(L, key)
    if (mine && c !== undefined && c.state !== 'dead') hurt(L, c.id, share)
  },
})
const points = (share, full) => Math.max(1, Math.round(share * full))
const scaleOf = (c) => c.puppet.group.matrix.getMaxScaleOnAxis()

// Per prefix: `bodies(L)` those standing, `key(c, L)`, `find(L, key)` one by key, fallen ones too, `frame(c, L, out)`, `shape(c, L)`, and `wound` or `stone`.
const KINDS = {
  w: {
    layer: 'wildlife',
    bodies: (L) => L.bodies([]).filter((c) => c.act !== 'dead'),
    key: (c) => c.key,
    find: (L, key) => L.byKey.get(key) ?? L.corpses.find((f) => f.c.key === key)?.c,
    frame: (c, L, out) => drawn(c, out),
    shape: (c) => legged(c.sp.asset, c.k),
    wound: (L, key, share, now, mine) => L.shot(key, points(share, SWORD.hp), mine, now),
  },
  s: {
    layer: 'wildStriders',
    bodies: (L) => [...L.live.values()].filter((m) => m.fell === null && m !== L.ridden),
    key: (m) => m.key,
    find: (L, key) => L.live.get(key),
    frame: (m, L, out) => ofPuppet(m, 0, out) || posed(m.pose, out),
    shape: (m, L) => { const l = L.inner.asset.sizeM * m.pose.size; return { f: 0, s: 0, half: 0.25 * l, r: 0.2 * l, cross: false, h: L.inner.asset.height * L.inner.k * m.pose.size } },
    wound: (L, key, share, now, mine) => L.shot(key, points(share, SWORD.hp), mine),
  },
  y: {
    layer: 'snowmen',
    bodies: (L) => L.slots.filter((c) => (c.tile !== null || c.loose) && c.puppet && c.state !== 'dead'),
    key: (c) => c.key,
    find: (L, key) => L.slots.find((c) => c.key === key && c.puppet),
    frame: (c, L, out) => ofPuppet(c, 0, out),
    shape: (c) => upright(c.size),
    wound: (L, key, share, now, mine) => { if (mine) L.shot(key, points(share, SWORD.hp)) },
  },
  g: {
    layer: 'giants',
    bodies: (L) => L.bodies([]),
    key: (c) => c.key,
    find: (L, key) => L.slots.find((c) => c.laid && c.key === key),
    frame: (c, L, out) => drawn(c, out),
    shape: (c) => upright(c.size),
    wound: (L, key, share, now, mine) => { if (mine) L.shot(key) },
  },
  d: {
    layer: 'dragons',
    bodies: (L) => [...L.byKey.values()].filter((d) => d.fell === null),
    key: (d) => d.key,
    find: (L, key) => L.byKey.get(key),
    frame: (d, L, out) => drawn(d, out),
    shape: (d, L) => sized(DRAGON, d.k, L.asset.height * d.k),
    wound: (L, key, share, now, mine) => { if (mine) L.shot(key, points(share, SINGE.hp), now) },
  },
  b: {
    layer: 'skeletons',
    bodies: (L) => L.list.filter((b) => b.puppet && b.state !== 'pile'),
    key: (b) => b.key,
    find: (L, key) => L.list.find((b) => b.key === key),
    frame: (b, L, out) => ofPuppet(b, 0, out),
    shape: (b) => upright(b.size),
    wound: (L, key, share, now, mine) => { if (mine) L.shot(key, now) },
  },
  k: {
    layer: 'boneDrakes',
    stone: true,
    bodies: (L) => [...L.drakes.values()].filter((c) => c.puppet),
    frame: (c, L, out) => ofPuppet(c, 0, out),
    shape: (c, L) => (c.rise < 0.5 ? sized(L.rests[c.rest].shape, c.k, 0.5 * L.asset.height * c.k) : sized(DRAKE, c.k, L.asset.height * c.k)),
  },
  l: {
    layer: 'lithians',
    stone: true,
    bodies: drawnInCave,
    frame: (d, L, out) => ofPuppet(d, L.oy, out),
    shape: (d, L) => sized(L.rests !== null && L._skin(d) < 0.5 ? L.rests[d.rest] : LITHIAN, d.size, L.heightOf(d)),
  },
  x: {
    layer: 'spiders',
    ...caveKind((s) => ({ f: 0, s: 0, half: 0, r: 0.3 * s.size, cross: false, h: 0.4 * s.size }), (L, id, share) => L.hurt(id, points(share, SINGE.hp))),
    bodies: (L) => L.spiders.filter((s) => s.state !== 'dead' && s.frame !== null),
    key: (s, L) => caveKey(L, s.id),
    find: (L, key) => L.spiders.find((s) => caveKey(L, s.id) === key),
    frame: (s, L, out) => { if (s.frame === null) return false; rigid(s.frame, L.oy, out); return true },
    // Each client runs its own spiders, so each hurts its own.
    wound(L, key, share) {
      const s = this.find(L, key)
      if (s !== undefined && s.state !== 'dead') L.hurt(s.id, points(share, SINGE.hp))
    },
  },
  // A person: brawls.js has them wherever she is.
  h: {
    layer: 'people',
    bodies: (L) => L.targets(),
    key: (c) => c.fedKey,
    find: (L, key) => L.find(key)?.c,
    frame: (c, L, out) => L.frame(c.fedKey, out),
    shape: (c) => upright(c.size * c.grow, 0.14),
    wound: (L, key, share, now, mine) => { if (mine) L.hit(key) },
  },
  p: null, // a player's, main.js arrowBody
  e: { layer: 'dreapers', ...caveKind((d, L) => upright(L.asset.height * scaleOf(d)), (L, id, share) => L.hurt(id, points(share, SINGE.hp))) },
  c: { layer: 'chimeskinks', ...caveKind((s, L) => legged(L.asset, scaleOf(s)), (L, id) => L.hurt(id)) },
  r: { layer: 'rumpuses', ...caveKind((s, L) => legged(L.asset, scaleOf(s)), (L, id) => L.hurt(id)) },
}

/** How far (x, z) is from the axis of `shape`, squared. */
function offAxis(shape, x, z) {
  const u = shape.cross ? z - shape.s : x - shape.f, v = shape.cross ? x - shape.f : z - shape.s
  const t = Math.max(-shape.half, Math.min(shape.half, u))
  return (u - t) ** 2 + v * v
}

/** Where a-b, in a body's own frame, enters `shape`: 0..1 along it, or null. */
export function enters(a, b, shape) {
  if (shape.tris !== undefined) {
    const t = crossing(shape, a, _d.subVectors(b, a), 0)
    return t <= 1 ? t : null
  }
  const n = Math.max(1, Math.ceil(a.distanceTo(b) / STEP_M)), r2 = shape.r * shape.r
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = a.y + (b.y - a.y) * t
    if (y >= 0 && y <= shape.h && offAxis(shape, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) <= r2) return t
  }
  return null
}

/** How deep past the point `at` an arrow going along unit `d` sticks: SINK_M, or less where it would come out the far side of the axis, or go past the middle of a leg. */
export function sink(at, d, shape) {
  if (shape.tris !== undefined) {
    const out = crossing(shape, at, d, SKIN_M)
    return out === Infinity ? 0 : Math.min(SINK_M, out / 2)
  }
  let deep = 0, was = offAxis(shape, at.x, at.z)
  for (let s = STEP_M; s <= SINK_M; s += STEP_M) {
    const now = offAxis(shape, at.x + d.x * s, at.z + d.z * s)
    if (now > was) break
    was = now
    deep = s
  }
  return deep
}

/**
 * The first creature of `layers` (by KINDS' layer names; null for one not there) that the flight from `a` to `b` meets before `limit` of the way: null, or `k` along it with, for flesh, `target` and `at` and `d` the tip and its way in the body's frame, or, for one of stone, `stone`, the point and the normal out of it as Surfaces.strike has them.
 */
export function strikeCreature(a, b, limit, layers) {
  let best = null, k = limit
  const len = a.distanceTo(b)
  for (const [prefix, kind] of Object.entries(KINDS)) {
    if (kind === null) continue
    const L = layers[kind.layer]
    if (!L) continue
    for (const c of kind.bodies(L)) {
      if (!kind.frame(c, L, _m)) continue
      const shape = kind.shape(c, L), e = _m.elements
      const reach = shape.h + shape.half + shape.r + Math.abs(shape.f) + Math.abs(shape.s) + len
      if (Math.abs(e[12] - a.x) > reach || Math.abs(e[13] - a.y) > reach || Math.abs(e[14] - a.z) > reach) continue
      _inv.copy(_m).invert()
      const t = enters(_a.copy(a).applyMatrix4(_inv), _b.copy(b).applyMatrix4(_inv), shape)
      if (t === null || t >= k) continue
      k = t
      best = { prefix, kind, c, L, shape }
      _best.copy(_m)
    }
  }
  if (best === null) return null
  const { prefix, kind, c, L, shape } = best
  _inv.copy(_best).invert()
  const at = _a.copy(a).applyMatrix4(_inv).lerp(_b.copy(b).applyMatrix4(_inv), k).clone()
  const d = _d.subVectors(b, a).normalize().transformDirection(_inv).clone()
  if (!kind.stone) return { k, target: `${prefix}:${kind.key(c, L)}`, at: at.addScaledVector(d, sink(at, d, shape)), d }
  // Out from its middle, or back the way it came where it struck the top.
  const ux = shape.cross ? shape.f : shape.f + Math.max(-shape.half, Math.min(shape.half, at.x - shape.f))
  const uz = shape.cross ? shape.s + Math.max(-shape.half, Math.min(shape.half, at.z - shape.s)) : shape.s
  const n = new THREE.Vector3(at.x - ux, 0, at.z - uz)
  if (at.y > shape.h - 0.05 || n.lengthSq() < 1e-6) n.set(0, 1, 0)
  n.normalize().transformDirection(_best)
  at.applyMatrix4(_best).addScaledVector(n, 0.02)
  return { k, stone: { kind: 'stone', x: at.x, y: at.y, z: at.z, nx: n.x, ny: n.y, nz: n.z, k } }
}

const kindOf = (target) => {
  const i = target.indexOf(':'), kind = KINDS[target.slice(0, i)]
  if (!kind || kind.stone) throw new Error(`arrow-targets: no such body ${target}`)
  return [kind, target.slice(i + 1)]
}

/** The frame the creature `target` carries its arrows in, into `out`; false while it is not here. */
export function creatureFrame(target, layers, out) {
  const [kind, key] = kindOf(target), L = layers[kind.layer]
  if (!L) return false
  const c = kind.find(L, key)
  return c !== undefined && kind.frame(c, L, out)
}

/** The creature `target` struck by an arrow drawn to `power`, `mine` if this client shot it, at world time `now`. */
export function woundCreature(target, power, mine, now, layers) {
  const [kind, key] = kindOf(target), L = layers[kind.layer], share = damageOf(power)
  if (L && share > 0) kind.wound(L, key, share, now, mine)
}
