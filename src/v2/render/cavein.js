// The cave-in pile (caves/cavein.js fits it): the stones of caves/cavein-pile.js, settled by tools/cavein/settle.mjs, in unit space, merged into one geometry per LOD tier, each vertex carrying a `tone`, its stone's shade times how buried it sits among its neighbours. Built once and shared by every choke.
import THREE from '../../three-instance.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mulberry32 } from '../../sim/mathx.js'
import { buildRock } from '../../props/rock.js'
import { PILE } from '../caves/cavein-pile.js'
import { CAVEIN_SHAPES } from './cavein-shapes.js'

// The rock detail each tier builds every stone at, finest first.
export const CAVEIN_TIERS = [3, 1, 0]
// Rung changes, in metres of eye distance per metre of the tile's largest extent; caves/mesh.js CULL_M culls it.
export const CAVEIN_LOD_AT = [0.7, 2.5]
export const CAVEIN_LOD_HYSTERESIS = 0.12

let built = null
const q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), v = new THREE.Vector3()
// Metres to unit space (caves/cavein.js): over the pile's top every way.
const unit = new THREE.Matrix4().makeScale(1 / PILE.top, 1 / PILE.top, 1 / PILE.top)

/** The pile's stones, once: each { shape, matrix (its mesh to metres), centre and radius in metres, tone }. */
export function caveinStones() {
  if (built) return built.stones
  const rand = mulberry32(0xca5e)
  const stones = PILE.stones.map((st) => {
    const g = buildRock({ ...CAVEIN_SHAPES[st.shape], detail: 1 })
    const k = st.size / g.userData.rock.measured.width
    const matrix = new THREE.Matrix4().compose(p.fromArray(st.p), q.fromArray(st.q), s.set(k, k, k))
    g.applyMatrix4(matrix)
    g.computeBoundingSphere()
    const { center, radius } = g.boundingSphere
    g.dispose()
    return { shape: st.shape, matrix, center: center.clone(), radius, tone: 0.78 + 0.34 * rand() }
  })
  built = { stones, tiers: null }
  return stones
}

/** The pile merged per CAVEIN_TIERS tier: { geometry (position, normal, tone), stones, tris }. */
export function caveinTiers() {
  const stones = caveinStones()
  if (built.tiers) return built.tiers
  built.tiers = CAVEIN_TIERS.map((detail) => {
    const parts = stones.map((st) => {
      const g = buildRock({ ...CAVEIN_SHAPES[st.shape], detail })
      g.deleteAttribute('uvProj')
      g.deleteAttribute('texLayer')
      g.applyMatrix4(st.matrix)
      const pos = g.getAttribute('position'), tone = new Float32Array(pos.count)
      for (let i = 0; i < pos.count; i++) tone[i] = st.tone * buried(stones, st, v.fromBufferAttribute(pos, i))
      g.setAttribute('tone', new THREE.BufferAttribute(tone, 1))
      g.applyMatrix4(unit)
      return g
    })
    const sheet = curtain().applyMatrix4(unit)
    const geometry = mergeGeometries([...parts, sheet], false)
    for (const g of [...parts, sheet]) g.dispose()
    return { geometry, stones: parts.length, tris: geometry.index.count / 3 }
  })
  return built.tiers
}

// Two black sheets through the pile's middle, one across it and one along it, each INSET metres under its top (cavein-pile.js's grid), so whichever way a tile is turned no light shows through the gaps between its stones and no sheet stands clear of them.
const INSET = 0.1
function curtain() {
  const { nx, nz, x0, z0, cell, height } = PILE
  const i0 = Math.round(-x0 / cell), j0 = Math.round(-z0 / cell)
  const across = Array.from({ length: nx }, (_, i) => [x0 + i * cell, 0, height[j0 * nx + i] / 100 - INSET])
  const along = Array.from({ length: nz }, (_, j) => [0, z0 + j * cell, height[j * nx + i0] / 100 - INSET])
  const pos = [], index = []
  for (const line of [across, along]) {
    for (let k = 0; k + 1 < line.length; k++) {
      const [a, b] = [line[k], line[k + 1]]
      if (a[2] <= 0 && b[2] <= 0) continue
      const n = pos.length / 3
      pos.push(a[0], 0, a[1], a[0], Math.max(0, a[2]), a[1], b[0], 0, b[1], b[0], Math.max(0, b[2]), b[1])
      index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3, n, n + 1, n + 2, n + 1, n + 3, n + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1))
  g.setIndex(index)
  return g
}

// How much light reaches point `at` (metres) of stone `own` among its neighbours, 0.35 to 1: darker the deeper it sits inside another stone's reach and the lower it is on the pile.
function buried(stones, own, at) {
  let k = 1
  for (const st of stones) {
    if (st === own) continue
    const r = st.radius * 1.3, d = at.distanceTo(st.center)
    if (d < r) k *= 0.7 + 0.3 * (d / r)
  }
  return Math.max(0.35, k * (0.8 + 0.2 * Math.min(1, Math.max(0, at.y / PILE.top))))
}
