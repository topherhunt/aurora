// Sculpt the cave tunnel mouth to public/gen-props/tunnel-mouth.glb: a rock lip round a craggy tunnel whose vertex colours fall to black DEPTH in, wearing the cliffs' stone tile. One tier: past its range the game draws a card.
//
//   node tools/props/tunnel-mouth.mjs
//
// Metres. +Z comes out of the hillside, Y is up, the floor is y = 0 and the hill's face z = 0. One open sheet runs from the lip's buried skirt over its crest and down the tunnel to a closed end, seen from the front and from inside only.
// It is sculpted dense, broken into tilted slabs, then decimated, and shaded smooth. The GLB's extras carry `lid`, the outline of the hole's depth-only lid (render/cave-mouths.js). check-caves holds it against the ground at every mouth.
import { writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { decimateLadder } from '../../src/mesh/decimate.js'
import { clamp01, lerp, smoothstep } from '../../src/sim/mathx.js'
import { CLIFF_METRES } from '../../src/terrain/terrain-material.js'
import { ROCK_TILE_MEAN } from '../../src/textures.js'
import { Noise3 } from '../../src/v2/caves/noise3.js'
import { C_ROCK } from '../../src/v2/terrain/chunk-mesh-v2.js'
import { glb } from '../../scripts/lib/bridge-glb.mjs'

const OUT = new URL('../../public/gen-props/tunnel-mouth.glb', import.meta.url)
// The boulders' and cliffs' tile, by its path from the GLB.
const STONE = '../rocks/stone.png'
const TRIANGLES = 1000
const DEPTH = 10
// The lip leans back this much per metre up, 20 degrees, to lie on a slope: its floor stands further out than its crown.
const LEAN = Math.tan((20 * Math.PI) / 180)
// Every open edge above the floor lies at least this far behind the leaning face.
const SKIRT_Z = -3.2
const AROUND = 128
// The decimator's importance for the lip and the first of the tunnel over the dark behind.
const LIP_HOLD = 0.3
// Linear albedo, laid round the terrain's C_ROCK: the game tints each mouth by its cliff's colour over that (cave-mouths.js cliffAt).
const WARM = C_ROCK.map((v, c) => lerp(v, [0.098, 0.086, 0.068][c], 0.4)), COOL = C_ROCK.map((v, c) => lerp(v, [0.07, 0.074, 0.082][c], 0.4)), DUST = [0.09, 0.074, 0.054]

// The sheet's profile: [z, metres outside the tunnel's wall], from the skirt over the crest to the tunnel's throat.
const LIP = [[-3.5, 0.95], [-1.4, 1.05], [-0.4, 1.2], [0.2, 1.05], [0.6, 0.7], [0.6, 0.32], [0.25, 0.08], [-0.4, 0]]
// The same underfoot: a tongue of rock standing out past the walls, its nose rounding over and down into the ground.
const SILL = [[-3.5, 1.3], [0.4, 1.55], [1.8, 1.5], [2.45, 1.15], [2.4, 0.7], [1.95, 0.34], [1.2, 0.1], [-0.4, 0]]
// The share of the sheet's length the profile takes, and where along it the crest is.
const LIP_SHARE = 0.48, CREST = 0.26
// The lid's outline: where along the sheet it runs (just inside the lip's front), its points, and how far into the rock it is let, so no gap shows round it.
const LID_S = LIP_SHARE * 0.75, LID_POINTS = 24, LID_IN = 0.12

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
  const a = t * Math.PI * 2 - Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a)
  // 1 under the middle of the floor, gone at the walls' waist, so the tongue is round in plan too.
  const sill = 1 - smoothstep(-1, 0.1, cy)
  let z, out
  if (s < LIP_SHARE) {
    const u = (s / LIP_SHARE) * (LIP.length - 1), i = Math.min(Math.floor(u), LIP.length - 2), f = u - i
    const at = (k) => lerp(lerp(LIP[i][k], LIP[i + 1][k], f), lerp(SILL[i][k], SILL[i + 1][k], f), sill)
    z = at(0)
    out = at(1)
  } else {
    z = lerp(LIP.at(-1)[0], -DEPTH - 0.6, (s - LIP_SHARE) / (1 - LIP_SHARE))
    out = 0
  }
  const d = clamp01(-z / DEPTH)
  // An egg leaning to one side, its foot cut by the floor.
  const w = lerp(1.75, 1.2, d), h = lerp(1.75, 1.35, d), mid = 1.3
  let r = 1 / Math.hypot(cx / w, cy / h)
  if (cy < 0) r = Math.min(r, mid / -cy)
  // The end closes to a point past the fade, where all is black.
  r *= 1 - smoothstep(DEPTH, DEPTH + 0.6, -z)
  // The lip is lower over the crown, to stay under the ground behind it.
  const ragged = 1 + 0.3 * (1 - sill) * noise.at2(cx * 1.3 + 9, cy * 1.3)
  r += out * lerp(1, 0.7, smoothstep(0.5, 0.9, cy)) * ragged
  if (z > 0) z *= (1 - 0.35 * sill * Math.min(cx * cx * 2, 1)) * (1 + lerp(0.35, 0.12, sill) * noise.at2(cx * 1.7, cy * 1.7 + 4))
  return new THREE.Vector3(cx * r + 0.18 * cy * r * (1 - d) - 1.1 * d * d, mid + cy * r - 0.15 * d * d, z)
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
    // The buried skirt stays flat, so it costs few triangles, and the sill is smoother than the walls.
    const bare = s < CREST ? smoothstep(-1.8, -0.8, p.z) : 1
    const low = s < LIP_SHARE ? lerp(0.35, 1, smoothstep(-0.2, 1, p.y)) : 1
    const slabs = bare * low * (0.5 * big.off + 0.16 * small.off) * lerp(1, 0.45, smoothstep(0.1, 0.6, depth)) * (1 - smoothstep(0.97, 1, depth))
    const push = lerp(slabs, 0.07 * noise.at2(p.x * 1.4, p.z * 1.4), floor)
    // Toward the axis in the tunnel, where the surface normal would fold the corner of floor and wall.
    const axis = base(t + 0.5, s).add(p).multiplyScalar(0.5).sub(p).normalize()
    if (depth < 1) n.lerp(axis, smoothstep(0.45, -0.1, p.z) * (1 - floor)).normalize()
    p.addScaledVector(n, push)
    p.z -= LEAN * Math.max(p.y, 0) * (s < CREST ? 1 : smoothstep(-6, -0.4, p.z))
    pos.push(p.x, p.y, p.z)

    // Set-back slabs sit in shade, and each slab has a tone of its own, 1 on the whole.
    const tone = (1 + 0.16 * big.shade + 0.12 * small.shade) * lerp(0.76, 1.24, smoothstep(-0.28, 0.28, push))
    const warm = clamp01(0.5 + 0.9 * noise.at3(p.x * 0.5, p.y * 0.5, p.z * 0.5))
    for (let c = 0; c < 3; c++) col.push(lerp(lerp(COOL[c], WARM[c], warm) * tone, DUST[c], floor * 0.7))
    if (j === along) continue
    const a = j * AROUND + i, b = j * AROUND + ((i + 1) % AROUND), c = a + AROUND, d = b + AROUND
    indices.push(a, b, c, b, d, c)
  }
  return { positions: pos, indices, col, rows: along }
}

/** The daylight left at a point of the tunnel: gone DEPTH in, and gone from the roof before the floor. */
function daylight(y, z) {
  const inside = clamp01(-(z + LEAN * Math.max(y, 0)) / 1.2)
  return (1 - clamp01(-z / DEPTH)) ** 1.6 * lerp(1, lerp(0.5, 1, smoothstep(2.8, 0, y)), inside)
}

/** `tier` shaded smooth, with a vertex per box-projection plane a corner's faces use, all sharing its one normal. The colour is over the tile's mean, so the two multiply to the sculpt's albedo. */
function dress(tier, col, rows) {
  const P = tier.positions, I = tier.indices, faces = I.length / 3
  const v = (i) => new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
  const key = (i) => `${P[i * 3].toFixed(5)},${P[i * 3 + 1].toFixed(5)},${P[i * 3 + 2].toFixed(5)}`
  const area = [], normals = new Map()
  for (let f = 0; f < faces; f++) {
    const a = v(I[f * 3])
    area.push(v(I[f * 3 + 1]).sub(a).cross(v(I[f * 3 + 2]).sub(a)))
    for (let k = 0; k < 3; k++) { const q = key(I[f * 3 + k]); if (!normals.has(q)) normals.set(q, new THREE.Vector3()); normals.get(q).add(area[f]) }
  }
  for (const n of normals.values()) n.normalize()
  const pos = [], nrm = [], color = [], uv = [], idx = [], made = new Map()
  // The picture's axes on a face turned mostly to X, to Y, to Z, as the cliffs lay it.
  const PLANES = [[2, 1], [0, 2], [0, 1]]
  for (let f = 0; f < faces; f++) for (let k = 0; k < 3; k++) {
    const [ex, ey, ez] = area[f].toArray().map(Math.abs), plane = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2
    const i = I[f * 3 + k], q = key(i), n = normals.get(q), id = `${q}|${plane}`
    if (!made.has(id)) {
      made.set(id, pos.length / 3)
      pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
      nrm.push(n.x, n.y, n.z)
      const s = tier.sourceVertex[i] * 3, outside = Math.floor(tier.sourceVertex[i] / AROUND) / rows < CREST
      const day = outside ? 1 : daylight(P[i * 3 + 1], P[i * 3 + 2])
      for (let c = 0; c < 3; c++) color.push((col[s + c] * day) / ROCK_TILE_MEAN[c])
      uv.push(...PLANES[plane].map((a) => P[i * 3 + a] / CLIFF_METRES))
    }
    idx.push(made.get(id))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(new THREE.Uint16BufferAttribute(idx, 1))
  return g
}

/** Throws if any of `g`'s open edge above the floor stops short of SKIRT_Z, where she could look behind it. */
function verifySkirt(g) {
  const p = g.getAttribute('position'), I = g.index.array, edges = new Map()
  const key = (i) => `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`
  for (let f = 0; f < I.length; f += 3) for (let k = 0; k < 3; k++) {
    const a = I[f + k], b = I[f + ((k + 1) % 3)], q = [key(a), key(b)].sort().join('|')
    edges.set(q, { n: (edges.get(q)?.n ?? 0) + 1, ends: [a, b] })
  }
  const open = [...edges.values()].filter((e) => e.n === 1).flatMap((e) => e.ends)
  if (!open.some((i) => p.getY(i) > 3)) throw new Error('the skirt has no open edge over the crown')
  for (const i of open) if (p.getY(i) > 0 && p.getZ(i) > SKIRT_Z - LEAN * p.getY(i) && p.getZ(i) > -DEPTH) throw new Error(`the skirt ends at ${key(i)}, short of ${-SKIRT_Z} m behind the face`)
}

/** Throws unless every ray from in front of the hole, and from eyes standing in it, ends on a front face, nothing past DEPTH is lit, and a walker fits. */
function verify(g) {
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  const eye = new THREE.Vector3(0, 1.6, 4), ray = new THREE.Raycaster()
  for (let x = -0.9; x <= 0.91; x += 0.3) for (let y = 0.3; y <= 2.41; y += 0.3) {
    ray.set(eye, new THREE.Vector3(x, y, 0).sub(eye).normalize())
    const hits = ray.intersectObject(mesh), hit = hits[0]
    // The black end may crumple, as long as rock faces her behind it.
    if (!hits.some((q) => q.face.normal.dot(ray.ray.direction) < 0)) throw new Error(`a hole in the rock seen through (${x.toFixed(1)}, ${y.toFixed(1)})`)
    if (hit.face.normal.dot(ray.ray.direction) > 0 && hit.point.z > -DEPTH) throw new Error(`a back face seen through (${x.toFixed(1)}, ${y.toFixed(1)}) at ${hit.point.toArray().map((v) => v.toFixed(2))}`)
    if (Math.abs(x) < 0.7 && y < 2.2 && hit.point.z > -1 && hit.point.y > 0.3) throw new Error(`rock in the doorway at (${x.toFixed(1)}, ${y.toFixed(1)}), z ${hit.point.z.toFixed(2)}`)
  }
  for (const z of [5, 3, 1.7, 0.8]) for (const x of [-1, 0, 1]) for (let yaw = -80; yaw <= 80; yaw += 2) for (let pitch = -60; pitch <= 60; pitch += 2) {
    const a = THREE.MathUtils.degToRad(yaw), b = THREE.MathUtils.degToRad(pitch)
    ray.set(new THREE.Vector3(x, 1.6, z), new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)))
    const hit = ray.intersectObject(mesh)[0]
    if (hit && hit.face.normal.dot(ray.ray.direction) > 0 && hit.point.z > -DEPTH) throw new Error(`a back face seen from (${x}, ${z}) at ${hit.point.toArray().map((v) => v.toFixed(2))}`)
  }
  // Square on, as the far card is photographed, the lip hides all of the tunnel's outside above the ground.
  for (let x = -3.5; x < 3.8; x += 0.073) for (let y = 0.01; y < 5; y += 0.073) {
    ray.set(new THREE.Vector3(x, y, 4), new THREE.Vector3(0, 0, -1))
    const hit = ray.intersectObject(mesh)[0]
    if (hit && hit.face.normal.z < 0 && hit.point.z < -2 && hit.point.z > -DEPTH) throw new Error(`the tunnel shows past its lip at (${x.toFixed(2)}, ${y.toFixed(2)})`)
  }
  const p = g.getAttribute('position'), c = g.getAttribute('color')
  for (let i = 0; i < p.count; i++) if (p.getZ(i) <= -DEPTH && c.getX(i) + c.getY(i) + c.getZ(i) > 0) throw new Error(`lit rock at z ${p.getZ(i)}`)
}

/** The lid's outline, `[[x, y, z]]` round the hole. */
function lid() {
  const ring = Array.from({ length: LID_POINTS }, (_, i) => { const p = base(i / LID_POINTS, LID_S); p.z -= LEAN * Math.max(p.y, 0); return p })
  const mid = ring.reduce((m, p) => m.add(p), new THREE.Vector3()).divideScalar(LID_POINTS)
  return ring.map((p) => p.add(p.clone().sub(mid).setLength(LID_IN)).toArray().map((v) => +v.toFixed(3)))
}

const { col, rows, ...dense } = sculpt()
const [tier] = decimateLadder(dense, [TRIANGLES], { uvMode: 'drop', hold: (x, y, z) => (z > -1.5 - LEAN * Math.max(y, 0) ? LIP_HOLD : 0) })
const mouth = dress(tier, col, rows)
verify(mouth)
verifySkirt(mouth)
const bytes = glb([mouth], { lid: lid() }, { NORMAL: 'normal', COLOR_0: 'color', TEXCOORD_0: 'uv' }, 'aurora tools/props/tunnel-mouth.mjs', STONE)
writeFileSync(OUT, bytes)
const { min, max } = mouth.boundingBox
console.log(`tunnel-mouth.glb: ${(bytes.byteLength / 1024).toFixed(1)} KB, ${mouth.index.count / 3} triangles, ${mouth.getAttribute('position').count} vertices, ${min.toArray().map((v) => v.toFixed(2))} to ${max.toArray().map((v) => v.toFixed(2))}`)
