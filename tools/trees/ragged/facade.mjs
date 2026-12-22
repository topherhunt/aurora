// Fits a tree's LOD2 facade, a few solid fans in its far card's frame, and writes the module: node tools/trees/ragged/facade.mjs <ragged|scots> <triangles> [--dry]
// --dry prints the fit and writes nothing. How it works, and when to refit: design/55-ragged-trees.md "The far tiers".
import { writeFileSync } from 'node:fs'
import { buildRaggedPine } from '../../../src/props/pine-ragged.js'
import { buildScotsPine } from '../../../src/props/pine-scots.js'
import { buildTrunkV8, treeV8Lod, treeV8Species } from '../../../src/props/tree-v8.js'
import { impostorCardExtents } from '../../../src/props/impostor.js'

// `gain` brings each part's shade to the far card's picture (shoot.mjs `measure` prints the match).
const KINDS = {
  ragged: { build: buildRaggedPine, name: 'RAGGED_PINE_FACADE', file: 'pine-ragged-facade.js', label: 'ragged pine', gain: { crown: 0.98, trunk: 0.51 } },
  scots: { build: buildScotsPine, name: 'SCOTS_PINE_FACADE', file: 'pine-scots-facade.js', label: 'Scots pine', gain: { crown: 0.99, trunk: 0.51 } },
}
const [id, want] = process.argv.slice(2), dry = process.argv.includes('--dry'), kind = KINDS[id], budget = Number(want)
if (!kind || !(budget >= 20)) throw new Error('usage: facade.mjs <ragged|scots> <triangles> [--dry]')

const SHADE = 1.2     // a pixel's whole shade wrong costs this many pixels of silhouette wrong
const HIDDEN = 0.02   // and a pixel drawn behind another costs this many
const DEPTH = 0.1     // the share of z the tier keeps: orders the boughs, too little for near and far ones to slide apart
const CELLS = 256
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

const full = kind.build(0), mid = kind.build(1)
const card = impostorCardExtents({ width: full.stats.crownWidth, height: full.stats.height })
const { width: W, height: H, sink: SINK } = card

function grid(G) {
  const N = G * G, g = { G, N, cov: new Uint8Array(N), zb: new Float32Array(N), sh: new Float32Array(N), drawn: 0 }
  g.clear = () => { g.cov.fill(0); g.zb.fill(-Infinity); g.drawn = 0 }
  g.tri = (a, b, c) => {
    const X = (p) => (p.x / W + 0.5) * G, Y = (p) => (1 - (p.y + SINK) / H) * G
    const ax = X(a), ay = Y(a), bx = X(b), by = Y(b), cx = X(c), cy = Y(c), area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (Math.abs(area) < 1e-9) return
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(G - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(G - 1, Math.floor(Math.max(ay, by, cy) - 0.5))
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5
      const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, w2 = 1 - w0 - w1
      if (w0 < 0 || w1 < 0 || w2 < 0) continue
      g.drawn++
      const z = w0 * a.z + w1 * b.z + w2 * c.z, i = y * G + x
      if (z > g.zb[i]) { g.zb[i] = z; g.cov[i] = 1; g.sh[i] = w0 * a.s + w1 * b.s + w2 * c.s }
    }
  }
  g.pieces = (ps) => { g.clear(); for (const p of ps) for (let k = 1; k + 1 < p.v.length; k++) g.tri(p.v[0], p.v[k], p.v[k + 1]) }
  // Held to the full mesh, which is what the card is a picture of.
  g.clear()
  for (const geo of [full.foliage, full.trunk]) { const at = reader(geo), ix = geo.index.array; for (let k = 0; k < ix.length; k += 3) g.tri(at(ix[k]), at(ix[k + 1]), at(ix[k + 2])) }
  g.refCov = g.cov.slice(); g.refSh = g.sh.slice()
  g.cost = () => {
    let wrong = 0, shade = 0, covered = 0
    for (let i = 0; i < N; i++) { covered += g.cov[i]; if (g.cov[i] !== g.refCov[i]) wrong++; else if (g.cov[i]) shade += Math.abs(g.sh[i] - g.refSh[i]) }
    return wrong + SHADE * shade + HIDDEN * (g.drawn - covered)
  }
  return g
}
function reader(geo) {
  const P = geo.attributes.position, C = geo.attributes.color
  return (i) => ({ x: P.getX(i), y: P.getY(i), z: P.getZ(i), s: C ? C.getX(i) : 1 })
}
const fit = grid(CELLS)
const costOf = (ps) => { fit.pieces(ps); return fit.cost() }

// -- the start: every coarse bough's outline as a fan, and the trunk as one triangle ---------------------------
/** The foliage's connected sheets, each as its list of triangles. */
function sheets(geo) {
  const ix = geo.index.array, root = Array.from({ length: geo.attributes.position.count }, (_, i) => i)
  const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }
  for (let t = 0; t < ix.length; t += 3) { root[find(ix[t])] = find(ix[t + 1]); root[find(ix[t + 1])] = find(ix[t + 2]) }
  const out = new Map()
  for (let t = 0; t < ix.length; t += 3) { const r = find(ix[t]); if (!out.has(r)) out.set(r, []); out.get(r).push([ix[t], ix[t + 1], ix[t + 2]]) }
  return [...out.values()]
}
/** The sheet's own edge as one loop of vertices, or null when it has not exactly one. */
function rim(tris) {
  const next = new Map(), edges = new Set(tris.flatMap(([a, b, c]) => [`${a},${b}`, `${b},${c}`, `${c},${a}`]))
  for (const e of edges) { const [a, b] = e.split(',').map(Number); if (!edges.has(`${b},${a}`)) { if (next.has(a)) return null; next.set(a, b) } }
  const first = Math.min(...next.keys()), loop = [first]
  for (let i = next.get(first); i !== first; i = next.get(i)) { if (i === undefined || loop.length > next.size) return null; loop.push(i) }
  return loop.length === next.size ? loop : null
}
function hull(ps) {
  const s = [...ps].sort((a, b) => a.x - b.x || a.y - b.y), cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && cr(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p) } h.pop(); return h }
  return [...half(s), ...half(s.reverse())]
}
const start = []
{
  const at = reader(mid.foliage), uvAt = mid.foliage.attributes.uv
  for (const tris of sheets(mid.foliage)) {
    const ids = [...new Set(tris.flat())], loop = rim(tris), all = hull(ids.map(at))
    fit.clear(); tris.forEach((t) => fit.tri(...t.map(at)))
    const own = fit.cov.slice(), off = (v) => { fit.pieces([{ v }]); let n = 0; for (let i = 0; i < fit.N; i++) if (fit.cov[i] !== own[i]) n++; return n }
    const edge = loop?.map(at), v = edge && off(edge) <= off(all) ? edge : all
    // The needle tile lies flat in the card's plane at the mesh's own scale, 1 unit a metre.
    const du = uvAt.getX(ids[0]) - v[0].x, dv = uvAt.getY(ids[0]) - v[0].y
    start.push({ wood: false, v, uv: (p) => [p.x + du, p.y + dv] })
  }
  const wood = buildTrunkV8(treeV8Lod(treeV8Species('pine'), 1)).geometry, tAt = reader(wood), T = wood.attributes.uvProj
  const feet = [], tops = []
  for (let i = 0; i < T.count; i++) (tAt(i).y < 1e-6 ? feet : tops).push(i)
  feet.sort((a, b) => tAt(a).x - tAt(b).x); tops.sort((a, b) => tAt(b).y - tAt(a).y)
  const ids = [feet[0], feet.at(-1), tops[0]], [a, b, c] = ids.map(tAt), [ua, ub, uc] = ids.map((i) => [T.getX(i), T.getY(i)])
  const d = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  const uv = (p) => { const w1 = ((p.x - a.x) * (c.y - a.y) - (p.y - a.y) * (c.x - a.x)) / d, w2 = ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / d; return [0, 1].map((k) => ua[k] + w1 * (ub[k] - ua[k]) + w2 * (uc[k] - ua[k])) }
  start.push({ wood: true, v: [{ ...a, s: 1, foot: true }, { ...b, s: 1, foot: true }, { ...c, s: 1 }], uv })
}
const trisOf = (ps) => ps.reduce((n, p) => n + p.v.length - 2, 0)

/** Drops the outline point or whole bough that costs least a triangle saved, down to `n` triangles. */
function simplify(ps, n) {
  let cur = costOf(ps)
  while (trisOf(ps) > n) {
    const over = trisOf(ps) - n; let best = null
    ps.forEach((p, i) => {
      if (p.wood) return
      const whole = p.v.length - 2, offer = (next, saved) => { const rate = (costOf(next) - cur) / saved; if (!best || rate < best.rate) best = { rate, next } }
      if (whole <= over) offer(ps.filter((_, k) => k !== i), whole)
      if (whole > 1) p.v.forEach((_, k) => offer(ps.map((o, j) => (j === i ? { ...p, v: p.v.filter((_, m) => m !== k) } : o)), 1))
    })
    if (!best) throw new Error(`simplify: nothing left to drop at ${trisOf(ps)} triangles`)
    ps = best.next; cur = costOf(ps)
  }
  return ps.map((p) => ({ ...p, v: p.v.map((v) => ({ ...v })) }))
}
/** Coordinate descent on each point's place in the card's plane and on its shade. */
function refine(ps) {
  let cur = costOf(ps)
  const go = (v, key, to) => {
    if ((key === 'y' && (v.foot || to < -SINK || to > H - SINK)) || (key === 'x' && Math.abs(to) > W / 2)) return false
    const was = v[key]; v[key] = to
    const c = costOf(ps); if (c < cur - 1e-9) { cur = c; return true }
    v[key] = was; return false
  }
  for (let r = 0; r < 4; r++) {
    for (const step of [0.32, 0.16, 0.08, 0.04, 0.02]) for (const p of ps) for (const v of p.v) for (const k of ['x', 'y']) go(v, k, v[k] + step) || go(v, k, v[k] - step)
    for (const d of [0.2, 0.1, 0.05]) for (const p of ps) if (!p.wood) for (const v of p.v) go(v, 's', clamp(v.s + d, 0, 1)) || go(v, 's', clamp(v.s - d, 0, 1))
  }
  return ps
}

// Falling to the budget in stages lets the boughs that stay spread into what the dropped ones held.
let ps = start
for (const n of [budget * 2, Math.round(budget * 1.4), budget]) if (trisOf(ps) > n) ps = refine(simplify(ps, n))
const ref = fit.refCov.reduce((s, x) => s + x, 0); let added = 0, lost = 0, shade = 0, both = 0
fit.pieces(ps)
for (let i = 0; i < fit.N; i++) { if (fit.cov[i] && !fit.refCov[i]) added++; if (!fit.cov[i] && fit.refCov[i]) lost++; if (fit.cov[i] && fit.refCov[i]) { both++; shade += Math.abs(fit.sh[i] - fit.refSh[i]) } }
console.log(`${id} ${trisOf(ps)} triangles, ${ps.length - 1} boughs of ${start.length - 1}: silhouette +${(added / ref * 100).toFixed(1)}% -${(lost / ref * 100).toFixed(1)}%, shade off ${(shade / both).toFixed(3)}, drawn ${(fit.drawn / (both + added)).toFixed(2)}x its area`)
if (dry) process.exit(0)

// Front to back, so what a nearer bough hides is rejected before it is shaded.
ps.sort((a, b) => Math.max(...b.v.map((v) => v.z)) - Math.max(...a.v.map((v) => v.z)))
const position = [], shades = [], uv = [], index = []; let trunk
for (const p of ps) {
  const base = shades.length
  if (p.wood) trunk = { first: base, count: p.v.length }
  for (const v of p.v) { position.push(v.x, v.y, v.z); shades.push(v.s); uv.push(...p.uv(v)) }
  for (let k = 1; k + 1 < p.v.length; k++) {
    const [a, b, c] = [p.v[0], p.v[k], p.v[k + 1]], ccw = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0
    index.push(base, ...(ccw ? [base + k, base + k + 1] : [base + k + 1, base + k]))
  }
}
const rows = (a, per) => { const out = []; for (let i = 0; i < a.length; i += per) out.push(`    ${a.slice(i, i + per).map((x) => +x.toFixed(4)).join(', ')},`); return out.join('\n') }
const out = new URL(`../../../src/props/${kind.file}`, import.meta.url)
writeFileSync(out, `// The ${kind.label}'s LOD2, ${index.length / 3} triangles in its far card's frame (x across, y up from the foot, z toward the eye, metres). Generated by tools/trees/ragged/facade.mjs: never edit by hand, refit when the tree changes. The fields are tree-bank.js buildFacade's.
export const ${kind.name} = {
  card: { width: ${W}, height: ${H}, sink: ${SINK} },
  depth: ${DEPTH},
  gain: { crown: ${kind.gain.crown}, trunk: ${kind.gain.trunk} },
  trunk: { first: ${trunk.first}, count: ${trunk.count} },
  position: [
${rows(position, 12)}
  ],
  shade: [
${rows(shades, 20)}
  ],
  uv: [
${rows(uv, 12)}
  ],
  index: [
${rows(index, 30)}
  ],
}
`)
console.log(`wrote ${out.pathname}`)
