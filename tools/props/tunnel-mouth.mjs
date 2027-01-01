// Sculpt the cave tunnel mouth to public/gen-props/tunnel-mouth.glb: a rock lip round a craggy tunnel whose vertex colours fall to black DEPTH in.
//
//   node tools/props/tunnel-mouth.mjs
//
// Metres. +Z comes out of the hillside, Y is up, the floor is y = 0 and the hill's face z = 0. One open sheet runs from the lip's buried skirt over its crest and down the tunnel to a closed end, seen from the front and from inside only.
// It is sculpted dense, broken into tilted slabs, then decimated, so the triangles land on the slabs' edges.
import { writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { decimateLadder } from '../../src/mesh/decimate.js'
import { clamp01, lerp, smoothstep } from '../../src/sim/mathx.js'
import { Noise3 } from '../../src/v2/caves/noise3.js'
import { glb } from '../../scripts/lib/bridge-glb.mjs'

const OUT = new URL('../../public/gen-props/tunnel-mouth.glb', import.meta.url)
const TIERS = [1000, 340]
const DEPTH = 10
// The wall of the notch it stands in (src/v2/layers/clefts.js).
const WALL_H = 5
const AROUND = 128
// The decimator's importance for the lip and the first of the tunnel over the dark behind.
const LIP_HOLD = 0.3
const CREASE = Math.cos((34 * Math.PI) / 180)
// Linear albedo, the terrain's C_ROCK_WARM and C_ROCK_COOL (chunk-mesh-v2.js), so the lip belongs to the cliff it stands in.
const WARM = [0.098, 0.086, 0.068], COOL = [0.07, 0.074, 0.082], DUST = [0.09, 0.074, 0.054]

// The sheet's profile: [z, metres outside the tunnel's wall], from the skirt to the tunnel's throat.
const LIP = [[-1.5, 1.45], [-0.6, 1.3], [0.2, 1.05], [0.6, 0.7], [0.6, 0.32], [0.25, 0.08], [-0.4, 0]]

// Boulders fallen or bedded round the opening: centre, radius.
const BOULDERS = [
  [[-2.15, 0.25, 0.95], 0.85], [[-1.75, 0.1, 1.75], 0.45], [[2.2, 0.3, 0.75], 0.95], [[2.75, 0.05, 1.6], 0.5],
  [[-2.35, 2.35, 0.35], 0.8], [[1.5, 3.1, 0.6], 0.9], [[-0.55, 3.5, 0.15], 0.7], [[2.55, 1.9, 0.3], 0.75],
]

const noise = new Noise3(7121)

/** The slab holding p: { off, k }, how far it stands out of the wall (-1..1, tilted) and a shade of its own. */
function slab(x, y, z, size, seed) {
  const X = x / size, Y = (y / size) * 1.5, Z = z / size
  const i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z)
  let best = Infinity, next = Infinity, off = 0, beside = 0, shade = 0
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (let c = k - 1; c <= k + 1; c++) {
    const h = (n) => noise._h(a + seed, b + n * 57, c - seed)
    const dx = X - (a + 0.5 + 0.45 * h(1)), dy = Y - (b + 0.5 + 0.45 * h(2)), dz = Z - (c + 0.5 + 0.45 * h(3))
    const d = dx * dx + dy * dy + dz * dz
    if (d >= next) continue
    const o = 0.6 * h(4) + 0.7 * (h(5) * dx + h(6) * dy + h(7) * dz)
    if (d >= best) { next = d; beside = o; continue }
    next = best; beside = off
    best = d; off = o
    shade = h(8)
  }
  // The joint between two slabs is a short ramp: a sheer step decimates to slivers.
  return { off: lerp((off + beside) / 2, off, smoothstep(0, 0.22, next - best)), shade }
}

/** The undisplaced sheet at `t` round (0 the floor's middle) and `s` along (0 the skirt, 1 the end). */
function base(t, s) {
  const LIP_SHARE = 0.42
  let z, out
  if (s < LIP_SHARE) {
    const u = (s / LIP_SHARE) * (LIP.length - 1), i = Math.min(Math.floor(u), LIP.length - 2), f = u - i
    z = lerp(LIP[i][0], LIP[i + 1][0], f)
    out = lerp(LIP[i][1], LIP[i + 1][1], f)
  } else {
    z = lerp(LIP.at(-1)[0], -DEPTH - 0.6, (s - LIP_SHARE) / (1 - LIP_SHARE))
    out = 0
  }
  const d = clamp01(-z / DEPTH)
  const a = t * Math.PI * 2 - Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a)
  // An egg leaning to one side, its foot cut by the floor.
  const w = lerp(1.75, 1.2, d), h = lerp(1.75, 1.35, d), mid = 1.3
  let r = 1 / Math.hypot(cx / w, cy / h)
  if (cy < 0) r = Math.min(r, mid / -cy)
  // The end closes to a point past the fade, where all is black.
  r *= 1 - smoothstep(DEPTH, DEPTH + 0.6, -z)
  // The lip is thickest at the jambs, lower over the crown to stay under the notch's 5 m wall, and only a sill underfoot.
  const up = lerp(0.22, 1, smoothstep(-0.75, -0.1, cy)) * lerp(1, 0.7, smoothstep(0.5, 0.9, cy)) * (1 + 0.3 * noise.at2(cx * 1.3 + 9, cy * 1.3))
  r += out * up
  const sill = 1 - smoothstep(-0.75, -0.1, cy)
  if (z > 0) z *= 1 + 0.35 * noise.at2(cx * 1.7, cy * 1.7 + 4) + 0.5 * sill
  return new THREE.Vector3(cx * r + 0.18 * cy * r * (1 - d) - 1.6 * d * d, mid + cy * r - 0.5 * d * d, z)
}

function sculpt() {
  const along = 150
  const pos = [], col = [], indices = []
  const du = new THREE.Vector3(), dv = new THREE.Vector3(), n = new THREE.Vector3()
  for (let j = 0; j <= along; j++) for (let i = 0; i < AROUND; i++) {
    const t = i / AROUND, s = Math.min(j / along, 1 - 1e-4)
    const p = base(t, s), e = 0.004
    du.copy(base(t + 0.02, s)).sub(base(t - 0.02, s))
    dv.copy(base(t, Math.min(s + e, 1))).sub(base(t, Math.max(s - e, 0)))
    n.crossVectors(du, dv).normalize()
    const depth = clamp01(-p.z / DEPTH)
    const floor = Math.max(smoothstep(0.55, 0.9, n.y), smoothstep(1.6, 1.1, Math.abs(p.x))) * smoothstep(0.7, 0.2, p.y)
    const big = slab(p.x, p.y, p.z, 1.15, 11), small = slab(p.x, p.y, p.z, 0.48, 83)
    const slabs = (0.5 * big.off + 0.16 * small.off) * lerp(1, 0.45, smoothstep(0.1, 0.6, depth)) * (1 - smoothstep(0.97, 1, depth))
    const push = lerp(slabs, 0.07 * noise.at2(p.x * 1.4, p.z * 1.4), floor)
    // Toward the axis in the tunnel, where the surface normal would fold the corner of floor and wall.
    const axis = base(t + 0.5, s).add(p).multiplyScalar(0.5).sub(p).normalize()
    if (depth < 1) n.lerp(axis, smoothstep(0.45, -0.1, p.z) * (1 - floor)).normalize()
    p.addScaledVector(n, push)
    pos.push(p.x, p.y, p.z)

    // Set-back slabs sit in shade, and each slab has a tone of its own.
    const tone = (1 + 0.16 * big.shade + 0.12 * small.shade) * lerp(0.62, 1.12, smoothstep(-0.28, 0.22, push))
    const warm = clamp01(0.5 + 0.9 * noise.at3(p.x * 0.5, p.y * 0.5, p.z * 0.5))
    for (let c = 0; c < 3; c++) col.push(lerp(lerp(COOL[c], WARM[c], warm) * tone, DUST[c], floor * 0.7))
    if (j === along) continue
    const a = j * AROUND + i, b = j * AROUND + ((i + 1) % AROUND), c = a + AROUND, d = b + AROUND
    indices.push(a, b, c, b, d, c)
  }
  for (const [at, radius] of BOULDERS) boulder(new THREE.Vector3(...at), radius, pos, col, indices)
  return { positions: pos, indices, col }
}

/** A ball cut flat by planes about it, appended to the sheet. */
function boulder(at, radius, pos, col, indices) {
  const ball = mergeVertices(new THREE.IcosahedronGeometry(1, 9).deleteAttribute('uv').deleteAttribute('normal'))
  const P = ball.getAttribute('position'), first = pos.length / 3, v = new THREE.Vector3()
  const h = (n) => noise._h(Math.round(at.x * 100), Math.round(at.y * 100), n)
  const cuts = Array.from({ length: 13 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 13, a = i * 2.39996 + h(i) * 0.7, w = Math.sqrt(1 - y * y)
    return { n: new THREE.Vector3(Math.cos(a) * w, y, Math.sin(a) * w), d: 0.68 + 0.16 * h(i + 40), shade: h(i + 80) }
  })
  const warm = clamp01(0.5 + 0.6 * h(200))
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i)
    let reach = 1, shade = 0
    for (const c of cuts) { const q = c.d / Math.max(v.dot(c.n), 1e-6); if (q < reach) { reach = q; shade = c.shade } }
    v.multiplyScalar(reach * radius)
    const y = v.y / radius
    pos.push(at.x + v.x * 1.1, at.y + v.y * 0.9, at.z + v.z)
    const tone = (1 + 0.18 * shade) * lerp(0.6, 1.1, smoothstep(-0.8, 0.3, y))
    for (let c = 0; c < 3; c++) col.push(lerp(COOL[c], WARM[c], warm) * tone)
  }
  for (const i of ball.index.array) indices.push(first + i)
}

/** The daylight left at a point: gone DEPTH in, and gone from the roof before the floor. */
function daylight(y, z) {
  const inside = clamp01(-z / 1.2)
  return (1 - clamp01(-z / DEPTH)) ** 1.6 * lerp(1, lerp(0.5, 1, smoothstep(2.8, 0, y)), inside)
}

/** `tier` with a vertex per smooth group: faces meeting at more than CREASE keep their edge. */
function facet(tier, col) {
  const P = tier.positions, I = tier.indices, faces = I.length / 3
  const v = (i) => new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
  const key = (i) => `${P[i * 3].toFixed(5)},${P[i * 3 + 1].toFixed(5)},${P[i * 3 + 2].toFixed(5)}`
  const area = [], at = new Map()
  for (let f = 0; f < faces; f++) {
    const a = v(I[f * 3])
    area.push(v(I[f * 3 + 1]).sub(a).cross(v(I[f * 3 + 2]).sub(a)))
    for (let k = 0; k < 3; k++) { const q = key(I[f * 3 + k]); if (!at.has(q)) at.set(q, []); at.get(q).push(f) }
  }
  const unit = area.map((n) => n.clone().normalize())
  const pos = [], nrm = [], color = [], idx = [], made = new Map()
  for (let f = 0; f < faces; f++) for (let k = 0; k < 3; k++) {
    const i = I[f * 3 + k], q = key(i), n = new THREE.Vector3()
    for (const g of at.get(q)) if (unit[g].dot(unit[f]) >= CREASE) n.add(area[g])
    n.normalize()
    const id = `${q}|${n.x.toFixed(3)},${n.y.toFixed(3)},${n.z.toFixed(3)}`
    if (!made.has(id)) {
      made.set(id, pos.length / 3)
      pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
      nrm.push(n.x, n.y, n.z)
      const s = tier.sourceVertex[i] * 3, day = daylight(P[i * 3 + 1], P[i * 3 + 2])
      color.push(col[s] * day, col[s + 1] * day, col[s + 2] * day)
    }
    idx.push(made.get(id))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setIndex(new THREE.Uint16BufferAttribute(idx, 1))
  return g
}

/** Throws unless every ray from in front of the hole ends on a front face, nothing past DEPTH is lit, and a walker fits. */
function verify(g, name) {
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  const eye = new THREE.Vector3(0, 1.6, 4), ray = new THREE.Raycaster()
  for (let x = -0.9; x <= 0.91; x += 0.3) for (let y = 0.3; y <= 2.41; y += 0.3) {
    ray.set(eye, new THREE.Vector3(x, y, 0).sub(eye).normalize())
    const hit = ray.intersectObject(mesh)[0]
    if (!hit) throw new Error(`${name}: a hole in the rock seen through (${x.toFixed(1)}, ${y.toFixed(1)})`)
    if (hit.face.normal.dot(ray.ray.direction) > 0) throw new Error(`${name}: a back face seen through (${x.toFixed(1)}, ${y.toFixed(1)}) at ${hit.point.toArray().map((v) => v.toFixed(2))}`)
    if (Math.abs(x) < 0.7 && y < 2.2 && hit.point.z > -1 && hit.point.y > 0.3) throw new Error(`${name}: rock in the doorway at (${x.toFixed(1)}, ${y.toFixed(1)}), z ${hit.point.z.toFixed(2)}`)
  }
  g.computeBoundingBox()
  if (g.boundingBox.max.y > WALL_H - 0.2) throw new Error(`${name}: ${g.boundingBox.max.y.toFixed(2)} m tall, over the notch's wall`)
  const p = g.getAttribute('position'), c = g.getAttribute('color')
  for (let i = 0; i < p.count; i++) if (p.getZ(i) <= -DEPTH && c.getX(i) + c.getY(i) + c.getZ(i) > 0) throw new Error(`${name}: lit rock at z ${p.getZ(i)}`)
}

const { col, ...dense } = sculpt()
const tiers = decimateLadder(dense, TIERS, { uvMode: 'drop', hold: (x, y, z) => (z > -1.5 ? LIP_HOLD : 0) }).map((t) => facet(t, col))
tiers.forEach((g, i) => {
  verify(g, `lod${i}`)
  const { min, max } = g.boundingBox
  console.log(`lod${i}: ${g.index.count / 3} triangles, ${g.getAttribute('position').count} vertices, ${min.toArray().map((v) => v.toFixed(2))} to ${max.toArray().map((v) => v.toFixed(2))}`)
})
const bytes = glb(tiers, undefined, { NORMAL: 'normal', COLOR_0: 'color' }, 'aurora tools/props/tunnel-mouth.mjs')
writeFileSync(OUT, bytes)
console.log(`tunnel-mouth.glb: ${(bytes.byteLength / 1024).toFixed(1)} KB`)
