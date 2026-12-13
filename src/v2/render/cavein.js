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
// Metres to unit space: x by the passage's width, y and z by the pile's top.
const unit = new THREE.Matrix4().makeScale(1 / PILE.wide, 1 / PILE.top, 1 / PILE.top)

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
    const sheet = curtain()
    const geometry = mergeGeometries([...parts, sheet], false)
    for (const g of [...parts, sheet]) g.dispose()
    return { geometry, stones: parts.length, tris: geometry.index.count / 3 }
  })
  return built.tiers
}

// A black sheet wall to wall and floor to roof through the pile's crest, both faces, so no light shows through the gaps between its stones.
function curtain() {
  const crest = PILE.profile.indexOf(Math.max(...PILE.profile)), z = (PILE.z0 + crest * PILE.dz) / PILE.top
  const front = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, z)
  const back = front.clone().rotateY(Math.PI).translate(0, 0, 2 * z)
  const both = mergeGeometries([front, back], false)
  front.dispose()
  back.dispose()
  both.deleteAttribute('uv')
  both.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(both.getAttribute('position').count), 1))
  return both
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
