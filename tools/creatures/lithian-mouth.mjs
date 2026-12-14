/**
 * The Lithian's mouth, cut and added to the 2000-triangle tier before it is skinned (rig-lithian.mjs).
 *
 * The shell is split along the lip line read off the TRELLIS original (`lineY`), forward of the mouth
 * corners, each cut point becoming an upper and a lower copy GAP apart, so the decimated tiers see a rim
 * and keep the slit open. Each lip is closed by a cap of rings shrinking to a recessed centre (palate
 * above, tongue below), the rings carrying the lip vertex's UV inward, and a throat wall joins the two
 * caps' back edges, flat until the jaw drops.
 *
 * Nothing per-vertex survives shipping but position, normal, uv and skin, so the mouth's darkness rides
 * as SKIN WEIGHT on two marker joints that never move off their parent, Palate (Head) and Tongue (Jaw),
 * which render/lithians.js reads back as darkness.
 */

const smooth = (u) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c) }
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l) }

/** The lip line in the rig frame: y over z, from the snout tip back to the mouth corners at CORNER_Z. */
const TIP = { z: -0.64, y: 0.148 }
export const CORNER_Z = -0.49
const CORNER_Y = 0.14
export const lineY = (z) => CORNER_Y + (TIP.y - CORNER_Y) * smooth((CORNER_Z - z) / (CORNER_Z - TIP.z))
const GAP = 0.0015
/** Rings from the lip to the cap's centre, how far the centre sits into the head, and the chord's points between the corners. */
const RINGS = 3, PALATE_D = 0.02, TONGUE_D = 0.014, CHORD = 3
/** Behind the corners the jaw's pull fades out over JAW_FADE in z and JAW_DROP below the line. */
const JAW_FADE = 0.06, JAW_DROP = 0.015

const key = (p) => p.map((v) => Math.round(v * 1e6)).join(',')

/**
 * Cut `V` (rig frame), `N`, `UV` and `I` and add the caps. Returns the new arrays and, per
 * vertex, `part` (+1 upper lip side, -1 lower, 0 neither), `mark` ('palate', 'tongue' or null)
 * and `amount` (the weight that marker takes).
 */
export function cutMouth({ V, N, UV, I }, midX) {
  V = V.map((p) => [...p]); N = N.map((n) => [...n]); UV = UV.map((t) => [...t])
  const part = new Int8Array(V.length + 4096)
  const mark = [], amount = []
  const g = (p) => p[1] - lineY(p[2])
  const side = V.map((p) => (g(p) >= 0 ? 1 : -1))
  const weld = V.map(key)

  // An edge is cut where its crossing lies forward of the corners and some triangle on it is cut on two edges, so the slit always ends at a vertex.
  const crossing = (a, b) => {
    const ga = g(V[a]), gb = g(V[b])
    const t = Math.min(0.85, Math.max(0.15, ga / (ga - gb)))
    return { t, p: lerp3(V[a], V[b], t) }
  }
  const edgeKey = (a, b) => (weld[a] < weld[b] ? `${weld[a]}|${weld[b]}` : `${weld[b]}|${weld[a]}`)
  const tris = []
  for (let i = 0; i < I.length; i += 3) tris.push([I[i], I[i + 1], I[i + 2]])
  const cut = new Set()
  for (const [a, b, c] of tris) for (const [x, y] of [[a, b], [b, c], [c, a]]) {
    if (side[x] !== side[y] && crossing(x, y).p[2] < CORNER_Z) cut.add(edgeKey(x, y))
  }
  const cutsOf = (t) => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]].map(([x, y]) => cut.has(edgeKey(x, y)))
  for (let changed = true; changed;) {
    changed = false
    const twice = new Set()
    for (const t of tris) {
      const k = cutsOf(t)
      if (k.filter(Boolean).length === 2) [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]].forEach(([x, y], e) => { if (k[e]) twice.add(edgeKey(x, y)) })
    }
    for (const e of cut) if (!twice.has(e)) { cut.delete(e); changed = true }
  }
  if (!cut.size) throw new Error('lithian-mouth: the lip line cuts nothing')

  // Each cut edge's point as an upper and a lower vertex, per index pair, so a UV seam keeps its two UVs.
  const copies = new Map()
  const copy = (a, b) => {
    const id = a < b ? `${a},${b}` : `${b},${a}`
    if (!copies.has(id)) {
      const { t, p } = crossing(a, b)
      const n = norm(lerp3(N[a], N[b], t)), uv = [UV[a][0] + (UV[b][0] - UV[a][0]) * t, UV[a][1] + (UV[b][1] - UV[a][1]) * t]
      const at = (s) => { V.push([p[0], p[1] + (s * GAP) / 2, p[2]]); N.push(n); UV.push(uv); part[V.length - 1] = s; return V.length - 1 }
      copies.set(id, { up: at(1), down: at(-1) })
    }
    return copies.get(id)
  }
  const pick = (m, s) => (s > 0 ? m.up : m.down)
  const out = []
  const lips = { 1: [], [-1]: [] }
  for (const t of tris) {
    const k = cutsOf(t), n = k.filter(Boolean).length
    if (n === 0) { out.push(t); continue }
    if (n === 2) {
      const r = k[0] && k[2] ? 0 : k[0] && k[1] ? 1 : 2 // the vertex both cut edges share
      const L = t[r], B = t[(r + 1) % 3], C = t[(r + 2) % 3]
      const mB = copy(L, B), mC = copy(L, C), s = side[L]
      out.push([L, pick(mB, s), pick(mC, s)], [pick(mB, -s), B, C], [pick(mB, -s), C, pick(mC, -s)])
      lips[s].push([pick(mB, s), pick(mC, s)])
      lips[-s].push([pick(mB, -s), pick(mC, -s)])
    } else {
      const r = k.indexOf(true), A = t[r], B = t[(r + 1) % 3], C = t[(r + 2) % 3]
      const m = copy(A, B)
      out.push([A, pick(m, side[A]), C], [pick(m, side[B]), B, C])
      for (const s of [1, -1]) lips[s].push([pick(m, s), C])
    }
  }
  for (let v = 0; v < part.length && v < V.length; v++) if (!part[v] && V[v][2] < CORNER_Z) part[v] = side[v]
  const caps = {}
  for (const s of [1, -1]) caps[s] = cap(V, N, UV, out, chain(V, lips[s], s), s, midX, mark, amount, part)
  throat(V, N, UV, out, caps, mark, amount)
  while (mark.length < V.length) { mark.push(null); amount.push(0) }
  return { V, N, UV, I: Uint32Array.from(out.flat()), part: part.slice(0, V.length), mark, amount }
}

/** The lip's edges in order, corner to corner, as vertex indices: one per welded point. */
function chain(V, edges, s) {
  const id = new Map(), adj = new Map()
  for (const [a, b] of edges) {
    const ka = key(V[a]), kb = key(V[b])
    if (!id.has(ka)) id.set(ka, a)
    if (!id.has(kb)) id.set(kb, b)
    for (const [x, y] of [[ka, kb], [kb, ka]]) { if (!adj.has(x)) adj.set(x, new Set()); adj.get(x).add(y) }
  }
  const ends = [...adj].filter(([, n]) => n.size === 1).map(([k]) => k)
  if (ends.length !== 2) throw new Error(`lithian-mouth: the ${s > 0 ? 'upper' : 'lower'} lip has ${ends.length} ends, not 2`)
  const start = ends.sort((a, b) => V[id.get(a)][0] - V[id.get(b)][0])[0] // -x corner first
  const path = [start]
  for (let prev = null, at = start; path.length < adj.size;) {
    const next = [...adj.get(at)].find((k) => k !== prev)
    if (next === undefined || adj.get(at).size > 2) throw new Error(`lithian-mouth: the ${s > 0 ? 'upper' : 'lower'} lip branches or breaks`)
    prev = at; at = next; path.push(at)
  }
  return path.map((k) => id.get(k))
}

/**
 * A lip's cap: rings from the lip (and the chord between the corners) into a centre DEPTH into the head.
 * Its texture is the band outside the lip mirrored in across it, each point stepping from its lip vertex
 * away from that vertex's outermost shell neighbour; a neighbour across a UV seam lends nothing.
 */
function cap(V, N, UV, out, lip, s, midX, mark, amount, part) {
  const away = new Map(lip.map((v) => {
    let o = null
    for (const t of out) if (t.includes(v)) for (const w of t) if (!part[w] || part[w] === s) if (o === null || s * (V[w][1] - lineY(V[w][2])) > s * (V[o][1] - lineY(V[o][2]))) o = w
    const du = [UV[v][0] - UV[o][0], UV[v][1] - UV[o][1]], len = Math.hypot(...sub3(V[o], V[v]))
    return [v, Math.hypot(...du) < 0.05 && len > 0 ? du.map((x) => x / len) : [0, 0]]
  }))
  const mirror = (v, p) => { const d = Math.hypot(...sub3(p, V[v])), [du, dv] = away.get(v); return [UV[v][0] + du * d, UV[v][1] + dv * d] }
  const a = V[lip[0]], b = V[lip[lip.length - 1]]
  const chord = []
  for (let k = 1; k <= CHORD; k++) {
    const p = lerp3(b, a, k / (CHORD + 1))
    V.push([p[0], p[1] + (s * GAP) / 2, p[2]]); N.push([0, -s, 0]); UV.push(UV[k <= CHORD / 2 ? lip[lip.length - 1] : lip[0]])
    setMark(mark, amount, V.length - 1, s > 0 ? 'palate' : 'tongue', 1); part[V.length - 1] = s
    chord.push(V.length - 1)
  }
  const ring0 = [...lip, ...chord]
  const ctr = [0, 1, 2].map((k) => ring0.reduce((t, v) => t + V[v][k], 0) / ring0.length)
  const deep = [midX, ctr[1] + s * (s > 0 ? PALATE_D : TONGUE_D), ctr[2]]
  const rings = [ring0]
  for (let r = 1; r < RINGS; r++) {
    rings.push(ring0.map((v, i) => {
      const p = lerp3(V[v], deep, r / RINGS)
      V.push(p); N.push([0, -s, 0]); UV.push(i < lip.length ? mirror(v, p) : UV[v])
      setMark(mark, amount, V.length - 1, s > 0 ? 'palate' : 'tongue', Math.max((r / RINGS) ** 0.7, i >= lip.length ? 1 : 0))
      part[V.length - 1] = s
      return V.length - 1
    }))
  }
  V.push(deep); N.push([0, -s, 0]); UV.push(mirror(lip[lip.length >> 1], deep))
  setMark(mark, amount, V.length - 1, s > 0 ? 'palate' : 'tongue', 1); part[V.length - 1] = s
  const centre = V.length - 1
  const face = [0, -s, 0]
  const tri = (x, y, z) => {
    const n = cross(sub3(V[y], V[x]), sub3(V[z], V[x]))
    out.push(n[0] * face[0] + n[1] * face[1] + n[2] * face[2] >= 0 ? [x, y, z] : [x, z, y])
  }
  const m = ring0.length
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m
      tri(rings[r][i], rings[r][j], rings[r + 1][j]); tri(rings[r][i], rings[r + 1][j], rings[r + 1][i])
    }
  }
  const last = rings[rings.length - 1]
  for (let i = 0; i < m; i++) tri(last[i], last[(i + 1) % m], centre)
  return { corners: [lip[0], lip[lip.length - 1]], chord }
}

/** The back of the mouth: the palate's chord to the tongue's, corner to corner. */
function throat(V, N, UV, out, caps, mark, amount) {
  const up = caps[1], down = caps[-1]
  const top = [up.corners[1], ...up.chord, up.corners[0]]
  const bottom = [down.corners[1], ...down.chord, down.corners[0]]
  for (let i = 0; i + 1 < top.length; i++) {
    out.push([top[i], bottom[i], bottom[i + 1]], [top[i], bottom[i + 1], top[i + 1]])
  }
}

function setMark(mark, amount, v, name, w) {
  while (mark.length <= v) { mark.push(null); amount.push(0) }
  mark[v] = name; amount[v] = w
}

/** How much of a vertex the jaw takes: all of the lower lip's side forward of the corners, fading out behind them below the line. */
export function jawShare(p, part) {
  if (part > 0) return 0
  if (part < 0) return 1
  if (p[2] < CORNER_Z) return 0
  return smooth((CORNER_Z + JAW_FADE - p[2]) / JAW_FADE) * smooth((lineY(p[2]) - p[1]) / JAW_DROP)
}
