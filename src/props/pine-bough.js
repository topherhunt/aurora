import THREE from '../three-instance.js'
import { LAYER } from '../textures.js'
import { mulberry32 } from '../sim/mathx.js'
import { buildFoliageV8, buildTrunkV8, treeV8Lod, treeV8Species } from './tree-v8.js'

// What the ragged pine and the Scots pine are made of: one bough as one connected sheet of opaque needles, and the frame that turns a crown of them into the `{ trunk, foliage, stats }` tree-bank.js welds. The method, and how to grow another species by it: design/55-ragged-trees.md.

const UP = new THREE.Vector3(0, 1, 0)

/** A pine standing on tree-v8.js's own trunk, with `crown(ctx)` for its boughs: `{ position, normal, uv, shade, index, bark }` as plain arrays, `bark` 1 on a vertex of wood. `tier` 1 is LOD1: the same tree off the same draws, `ctx.coarse` asking the crown for its fewer triangles. */
export function buildPine(seed, crown, tier) {
  if (tier !== 0 && tier !== 1) throw new Error(`buildPine: no mesh tier ${tier}`)
  const params = treeV8Species('pine')
  const { geometry: full, frame, tree } = buildTrunkV8(params)
  const wood = tier === 0 ? full : buildTrunkV8(treeV8Lod(params, tier)).geometry
  if (wood !== full) full.dispose()
  const c = crown({
    H: frame.height, trunkAt: frame.at, rand: mulberry32(seed), coarse: tier === 1,
    /** tree-v8.js's crown, for a pine that starts from it. */
    current() {
      const g = buildFoliageV8(params, frame), a = g.attributes
      return { position: a.position.array, shade: Array.from({ length: a.color.count }, (_, i) => a.color.getX(i)) }
    },
  })
  const { geometry: trunk, foliage } = split(wood, c)
  const box = foliage.boundingBox, at = foliage.attributes.position
  let radius = 0
  for (let i = 0; i < at.count; i++) radius = Math.max(radius, Math.hypot(at.getX(i), at.getZ(i)))
  return {
    trunk, foliage,
    stats: {
      // A leader's tuft may stand above the trunk's own top; every card is framed to this.
      height: Math.max(tree.height, box.max.y), belowGround: tree.belowGround, trunkDiameter: tree.trunkDiameter, trunkProfile: tree.trunkProfile,
      crownWidth: radius * 2, crownBase: box.min.y, crownTop: box.max.y, triangles: (trunk.index.count + foliage.index.count) / 3,
    },
  }
}

/** The crown's bare limbs join the trunk's geometry, its needles are the foliage. A triangle is all one or the other. */
function split(wood, c) {
  const n = c.position.length / 3
  for (const [k, s] of [['normal', 3], ['uv', 2], ['shade', 1], ['bark', 1]]) if (c[k].length !== n * s) throw new Error(`pine crown: ${k} has ${c[k].length} values, wants ${n * s}`)
  const part = (bark) => {
    const at = new Map(), out = { position: [], normal: [], uv: [], color: [], index: [] }
    c.index.forEach((i) => {
      if (c.bark[i] !== bark) return
      if (!at.has(i)) {
        at.set(i, at.size)
        out.position.push(...c.position.slice(i * 3, i * 3 + 3)); out.normal.push(...c.normal.slice(i * 3, i * 3 + 3)); out.uv.push(...c.uv.slice(i * 2, i * 2 + 2))
        out.color.push(c.shade[i], c.shade[i], c.shade[i])
      }
      out.index.push(at.get(i))
    })
    if (out.index.length % 3) throw new Error('pine crown: a triangle is part wood and part needles')
    return out
  }
  const build = (sets, index) => {
    const g = new THREE.BufferGeometry()
    for (const [name, size, values] of sets) g.setAttribute(name, new THREE.Float32BufferAttribute(values, size))
    g.setIndex(index)
    g.computeBoundingBox()
    return g
  }
  const needles = part(0), limbs = part(1), w = wood.attributes, nw = w.position.count, nl = limbs.position.length / 3
  const geometry = build([
    ['position', 3, [...w.position.array, ...limbs.position]], ['normal', 3, [...w.normal.array, ...limbs.normal]], ['uvProj', 2, [...w.uvProj.array, ...limbs.uv]],
    ['texLayer', 1, [...w.texLayer.array, ...new Array(nl).fill(LAYER.BARK_PINE)]], ['color', 3, [...new Array(nw * 3).fill(1), ...limbs.color]],
  ], [...wood.index.array, ...limbs.index.map((i) => i + nw)])
  wood.dispose()
  return { geometry, foliage: build([['position', 3, needles.position], ['normal', 3, needles.normal], ['uv', 2, needles.uv], ['color', 3, needles.color]], needles.index) }
}

/** The crown's lighting rule: a face normal turned to its sky side, then `sky` of the way to straight up. */
function skyNormal(n, sky) {
  const v = n.clone()
  if (v.y < 0) v.negate()
  if (v.lengthSq() < 1e-12) v.copy(UP)
  return v.normalize().lerp(UP, sky).normalize()
}

export const emptyCrown = () => ({ position: [], normal: [], uv: [], shade: [], index: [], bark: [] })

// How many points of a bough's spine and of each side's outline LOD1 keeps between butt and end.
const COARSE = { spine: 1, hem: 3 }

const cross2 = (pts, a, b, c) => pts[b].clone().sub(pts[a]).cross(pts[c].clone().sub(pts[a])).length()

/** How far across the thinnest way a triangle is, metres. */
const fat = (pts, a, b, c) => cross2(pts, a, b, c) / Math.max(pts[a].distanceTo(pts[b]), pts[b].distanceTo(pts[c]), pts[c].distanceTo(pts[a]), 1e-6)

/** The chain `ids` with its ends and the `keep` inner points its shape needs most: the one spanning the least area goes first. */
function thin(pts, ids, keep) {
  const out = [...ids]
  while (out.length > keep + 2) {
    let least = Infinity, at = 0
    for (let i = 1; i < out.length - 1; i++) { const a = cross2(pts, out[i - 1], out[i], out[i + 1]); if (a < least) { least = a; at = i } }
    out.splice(at, 1)
  }
  return out
}

/** Fills between two chains that share both ends: of every way to zip them, the one with the fewest slivers. */
function zip(pts, spine, hem, face) {
  const m = spine.length - 1, n = hem.length - 1, memo = new Map()
  const from = (i, j) => {
    if (i === m && j === n) return [0, null]
    const key = i * 100 + j; if (memo.has(key)) return memo.get(key)
    let best = [-1e9, null]
    for (const [a, b] of [[i + 1, j], [i, j + 1]]) {
      if (a > m || b > n) continue
      const t = [spine[i], a > i ? spine[a] : hem[b], hem[j]], real = t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2], w = real ? fat(pts, ...t) : 1
      const score = from(a, b)[0] + Math.min(w, 0.3) - (w < 0.06 ? 1 : 0)
      if (score > best[0]) best = [score, [a, b, real && t]]
    }
    memo.set(key, best); return best
  }
  for (let i = 0, j = 0; i < m || j < n;) { const [a, b, t] = from(i, j)[1]; if (t) face(...t); i = a; j = b }
}

/**
 * Adds one bough to the crown `out`: a spine of points, zipped each side to a chain of notch bottoms, with blunt teeth outside it, all one connected sheet.
 * `hem(side, u)` is the full-width outline, `teeth` a side's count, `cut` how deep ordinary notches go and `split` the rare big ones.
 */
export function sheet(out, ctx, o) {
  const { rand, spine, hem, teeth, cut, split, splitChance, reach, ripple, shade, tone = 1, sky = 0.5, outward = 0.2 } = o
  const R = (a, b) => a + (b - a) * rand()
  const base0 = spine[0], along = spine[spine.length - 1].clone().sub(base0).normalize()
  // Texture runs over each half's own flat plane, so a steep fold cannot stretch the needles.
  const flat = {}; for (const s of [1, -1]) { const d = hem(s, 0.5).sub(base0); flat[s] = d.addScaledVector(along, -d.dot(along)).normalize() }
  const at = [0]; for (let i = 1; i < spine.length; i++) at.push(at[i - 1] + spine[i].distanceTo(spine[i - 1]))
  const L = at[at.length - 1]; for (let i = 0; i < at.length; i++) at[i] /= L
  const ridge = (u) => { let j = 0; while (j < at.length - 2 && u > at[j + 1]) j++; return spine[j].clone().lerp(spine[j + 1], (u - at[j]) / (at[j + 1] - at[j])) }
  const pts = [], uvs = [], sh = [], tris = []
  const add = (p, side, u, edge) => { pts.push(p); const d = p.clone().sub(base0); uvs.push([side ? side * d.dot(flat[side]) : 0, d.dot(along)]); sh.push(shade(p, u, edge) * tone); return pts.length - 1 }
  const ids = spine.map((p, j) => add(p.clone(), 0, at[j], j === spine.length - 1 ? 1 : 0))
  const lastSpine = spine.length - 1
  const up = hem(1, 0.5).sub(ridge(0.5)).cross(ridge(0.7).sub(ridge(0.3))); if (up.y < 0) up.negate(); up.normalize()
  for (const side of [1, -1]) {
    const n = Math.max(2, teeth + (rand() < 0.3 ? -1 : rand() < 0.4 ? 1 : 0))
    const on = (u, t, lift) => { const a = ridge(u), b = hem(side, u), w = a.distanceTo(b); return [a.lerp(b, t).addScaledVector(up, lift * w), side] }
    const us = [0]; for (let i = 1; i < n; i++) us.push(((i + R(-0.24, 0.24)) / n) * 0.93); us.push(1)
    const val = [ids[0]]
    for (let i = 1; i < n; i++) {
      const deep = rand() < splitChance
      const t = 1 - (deep ? R(...split) : R(...cut)), [p, x] = on(us[i], t, R(-1, 1) * ripple)
      val.push(add(p, x, us[i], 0.35 + 0.45 * t * (deep ? 0.6 : 1)))
    }
    val.push(ids[lastSpine])
    const face = (a, b, c) => (side > 0 ? tris.push(a, b, c) : tris.push(a, c, b))
    const outline = [ids[0]]
    if (!ctx.coarse) zip(pts, ids, val, face)
    for (let k = 0; k < n; k++) {
      const du = us[k + 1] - us[k], lift = R(-1, 0.6) * ripple
      const tip = (f, m = 1) => { const u = Math.min(0.97, us[k] + du * f), [p, x] = on(u, R(...reach) * m, lift); return add(p, x, u, 1) }
      const two = rand() < 0.62 && k < n - 1
      // A tooth that comes out as a sliver is drawn again, and left off if it never fills out.
      for (let go = 0; go < 6; go++) {
        const mark = pts.length, x = two ? tip(R(0.2, 0.4), R(0.9, 1)) : tip(R(0.5, 0.85)), y = two ? tip(R(0.72, 0.98)) : x
        const faces = two ? [[val[k], x, y], [val[k], y, val[k + 1]]] : [[val[k], x, val[k + 1]]]
        if (faces.every((f) => fat(pts, ...f) >= 0.07)) { if (!ctx.coarse) faces.forEach((f) => face(...f)); outline.push(...new Set([x, y])); break }
        pts.length = uvs.length = sh.length = mark
      }
      outline.push(val[k + 1])
    }
    if (ctx.coarse) zip(pts, thin(pts, ids, COARSE.spine), thin(pts, outline, COARSE.hem), face)
  }
  const nrm = pts.map(() => new THREE.Vector3())
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = tris.slice(t, t + 3), f = pts[b].clone().sub(pts[a]).cross(pts[c].clone().sub(pts[a])); if (f.y < 0) f.negate()
    for (const i of [a, b, c]) nrm[i].add(f)
  }
  const base = out.position.length / 3, turn = R(0, 6.283), cs = Math.cos(turn), sn = Math.sin(turn), du = rand(), dv = rand()
  pts.forEach((p, i) => {
    const q = p.clone().sub(ctx.trunkAt(Math.min(1, Math.max(0, p.y / ctx.H)))).setY(0).normalize(), m = skyNormal(nrm[i], sky).addScaledVector(q, outward).normalize(), [x, y] = uvs[i]
    out.position.push(p.x, p.y, p.z); out.normal.push(m.x, m.y, m.z); out.uv.push(du + x * cs - y * sn, dv + x * sn + y * cs)
    out.shade.push(Math.min(1, Math.max(0.08, sh[i]))); out.bark.push(0)
  })
  out.index.push(...tris.map((i) => i + base))
}
