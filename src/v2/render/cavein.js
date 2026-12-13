// The cave-in pile (caves/cavein.js fits it): a fixed, seeded heap of fractured stones in unit space, merged into one geometry per LOD tier, each vertex carrying a `tone`, its stone's shade times how buried it sits among its neighbours. Built once and shared by every choke.
import THREE from '../../three-instance.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mulberry32 } from '../../sim/mathx.js'
import { buildRock } from '../../props/rock.js'
import { rockParams } from '../../props/rock-bank.js'
import { CAVEIN, caveinHeight } from '../caves/cavein.js'

// The stones' shapes: the boulder's recipe broken along fracture planes, so they read as rubble rather than river stones.
const SHAPES = [
  { seed: 101, squash: 0.62, elongate: 1.15, cuts: 3 },
  { seed: 202, squash: 0.74, elongate: 1.45, cuts: 4 },
  { seed: 303, squash: 0.85, elongate: 1.2, cuts: 2 },
  { seed: 404, squash: 0.55, elongate: 1.6, cuts: 5 },
  { seed: 505, squash: 0.78, elongate: 1.0, cuts: 3 },
  { seed: 606, squash: 0.5, elongate: 1.3, cuts: 4 },
].map((s) => ({ ...rockParams(s.seed), ...s, cutDepth: 0.6 }))
// The heap: its heightmap cell, the radius its first and last stones are dropped at, the share of a stone's height sunk into what it rests on, the stones it stops at, and how far past the walls and roof it reaches.
const CELL = 0.02
const R = [0.26, 0.06]
const NEST = 0.35
const MAX = 60
const PAST = 0.06
// The core that guarantees no light through it, whatever the stones leave: GRID cols x rows of stones at z 0, behind the rest, stood CORE_TALL times their height.
const GRID = [3, 5]
const CORE_TALL = 1.5
// Per tier, finest first: the subdivision a stone of unit radius at least `big` is built at, a smaller one, and a core one, and the radius under which a stone is left out.
export const CAVEIN_TIERS = [
  { big: 0.25, bigDetail: 3, smallDetail: 2, coreDetail: 1, drop: 0 },
  { big: 0.2, bigDetail: 1, smallDetail: 1, coreDetail: 1, drop: 0 },
  { big: 0.2, bigDetail: 0, smallDetail: 0, coreDetail: 0, drop: 0.1 },
]
// Rung changes, in metres of eye distance per metre of the tile's largest extent; caves/mesh.js CULL_M culls it.
export const CAVEIN_LOD_AT = [0.7, 2.5]
export const CAVEIN_LOD_HYSTERESIS = 0.12

let built = null

/** The heap's stones, once: each { shape, x, y, z, r, yaw, tipX, tipZ, tone, core }, (x, y, z) its foot. */
export function caveinStones() {
  if (built) return built.stones
  const rand = mulberry32(0xca5e)
  const rr = (a, b) => a + (b - a) * rand()
  const measured = SHAPES.map((p) => buildRock({ ...p, detail: 1 }).userData.rock.measured)
  const tall = measured.map((m) => m.height / m.width)
  const stones = []
  for (let j = 0; j < GRID[1]; j++) {
    for (let i = 0; i < GRID[0]; i++) {
      const shape = (i + j * GRID[0]) % SHAPES.length, r = 0.5 / GRID[0] + 0.1
      stones.push({ shape, x: (i + 0.5) / GRID[0] - 0.5, y: (j / GRID[1]) * (1 + PAST) - 0.05, z: rr(-0.05, 0.05), r, yaw: rr(0, 6.28), tipX: rr(-0.2, 0.2), tipZ: rr(-0.2, 0.2), tone: 0.8, core: true, k: (2 * r) / measured[shape].width })
    }
  }
  const half = 0.5 + PAST, nu = 2 * Math.ceil(half / CELL) + 1, nv = 2 * Math.ceil(CAVEIN.along / CELL) + 1
  const top = new Float32Array(nu * nv), cap = new Float32Array(nu * nv)
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) cap[j * nu + i] = caveinHeight((j - (nv - 1) / 2) * CELL) * (1 + PAST)
  const all = []
  for (let c = 0; c < top.length; c++) if (cap[c] > 0.02) all.push(c)
  const room = all.reduce((a, c) => a + cap[c], 0)
  let want = all.slice(), fill = 0
  for (let t = 0; t < 6000 && stones.length < MAX + GRID[0] * GRID[1]; t++) {
    if (t % 20 === 0) {
      want = want.filter((c) => top[c] < cap[c] - 0.02)
      if (want.length === 0) break
      fill = all.reduce((a, c) => a + Math.min(top[c], cap[c]), 0) / room
    }
    // Drawn toward the middle, so the passage is shut before the flanks are dressed.
    let c0 = want[Math.floor(rand() * want.length)]
    for (let k = 0; k < 2; k++) {
      const c = want[Math.floor(rand() * want.length)]
      if (Math.abs(Math.floor(c / nu) - (nv >> 1)) < Math.abs(Math.floor(c0 / nu) - (nv >> 1))) c0 = c
    }
    const shape = Math.floor(rand() * SHAPES.length)
    const r = (R[0] + (R[1] - R[0]) * fill ** 1.2) * rr(0.75, 1.25), h = 2 * r * tall[shape]
    const i0 = c0 % nu, j0 = Math.floor(c0 / nu), reach = Math.ceil(r / CELL)
    let rest = 0
    for (let j = Math.max(0, j0 - reach); j <= Math.min(nv - 1, j0 + reach); j++) {
      for (let i = Math.max(0, i0 - reach); i <= Math.min(nu - 1, i0 + reach); i++) {
        if (Math.hypot(i - i0, j - j0) * CELL <= 0.7 * r) rest = Math.max(rest, top[j * nu + i])
      }
    }
    const base = rest - NEST * h
    if (base + 0.5 * h > cap[c0]) continue
    for (let j = Math.max(0, j0 - reach); j <= Math.min(nv - 1, j0 + reach); j++) {
      for (let i = Math.max(0, i0 - reach); i <= Math.min(nu - 1, i0 + reach); i++) {
        const d = (Math.hypot(i - i0, j - j0) * CELL) / (0.9 * r), c = j * nu + i
        if (d < 1) top[c] = Math.max(top[c], base + h * Math.sqrt(1 - d * d))
      }
    }
    const x = (i0 - (nu - 1) / 2 + rr(-0.5, 0.5)) * CELL, z = (j0 - (nv - 1) / 2 + rr(-0.5, 0.5)) * CELL
    stones.push({ shape, x, y: base, z, r, yaw: rr(0, 6.28), tipX: rr(-0.45, 0.45), tipZ: rr(-0.45, 0.45), tone: rr(0.78, 1.12), core: false, k: (2 * r) / measured[shape].width })
  }
  built = { stones, tiers: null }
  return stones
}

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3()

/** The heap merged per CAVEIN_TIERS tier: { geometry (position, normal, tone), stones, tris }. */
export function caveinTiers() {
  const stones = caveinStones()
  if (built.tiers) return built.tiers
  const cache = new Map()
  const shapeAt = (shape, detail) => {
    const key = `${shape}:${detail}`
    if (!cache.has(key)) cache.set(key, buildRock({ ...SHAPES[shape], detail }))
    return cache.get(key)
  }
  built.tiers = CAVEIN_TIERS.map((tier) => {
    const parts = []
    for (const st of stones) {
      if (!st.core && st.r < tier.drop) continue
      const g = shapeAt(st.shape, st.core ? tier.coreDetail : st.r >= tier.big ? tier.bigDetail : tier.smallDetail).clone()
      g.deleteAttribute('uvProj')
      g.deleteAttribute('texLayer')
      e.set(st.tipX, st.yaw, st.tipZ, 'YXZ')
      m4.compose(p.set(st.x, st.y, st.z), q.setFromEuler(e), s.set(st.k, st.core ? st.k * CORE_TALL : st.k, st.k))
      g.applyMatrix4(m4)
      const pos = g.getAttribute('position'), tone = new Float32Array(pos.count)
      for (let v = 0; v < pos.count; v++) tone[v] = st.tone * buried(stones, st, pos.getX(v), pos.getY(v), pos.getZ(v))
      g.setAttribute('tone', new THREE.BufferAttribute(tone, 1))
      parts.push(g)
    }
    const geometry = mergeGeometries(parts, false)
    for (const g of parts) g.dispose()
    return { geometry, stones: parts.length, tris: (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3 }
  })
  for (const g of cache.values()) g.dispose()
  return built.tiers
}

// How much light reaches a point of stone `own` among its neighbours, 0.35 to 1: darker the deeper it sits inside another stone's reach and the lower it is on the pile.
function buried(stones, own, x, y, z) {
  let v = 1
  for (const st of stones) {
    if (st === own) continue
    const r = st.r * 1.6, d = Math.hypot(x - st.x, y - (st.y + st.r * 0.6), z - st.z)
    if (d < r) v *= 0.7 + 0.3 * (d / r)
  }
  return Math.max(0.35, v * (0.8 + 0.2 * Math.min(1, Math.max(0, y))))
}
