/**
 * The Rumpus's mouth, cut into its tier in the rig's frame before it is skinned (rig-rumpus.mjs), and the paint inside it.
 *
 * Every shell vertex is labelled upper or lower by LIP, the line down the middle of the painted tooth band. The band is
 * folded into teeth, so stray patches are relabelled until each side is one piece: on a closed shell that leaves one
 * loop between them, and the stretch of it from corner to corner becomes the slit, each cut point an upper and a lower
 * copy GAP apart so the decimated tiers keep it open. A palate, a floor with a tongue, and a throat wall between their
 * back edges close the inside. Those come last in the index, on islands of their own in a strip added to the colour map.
 */

const smooth = (u) => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c) }
const lerp = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t)
const weldKey = (p) => p.map((v) => Math.round(v * 1e6)).join(',')

/** Headings are degrees about MID (x, z), 0 dead ahead, + the creature's right. LIP is the line's y by |heading|. */
export const MID = [0.09, -0.36]
const LIP = [[0, 0.252], [20, 0.2535], [35, 0.257], [45, 0.261], [55, 0.2655], [65, 0.269], [80, 0.271]]
/** The corners' headings, where the painted teeth end; the left side's run further back. The slit ends at the next vertex past each. */
const CORNERS = [-70, 64]
const GAP = 0.0015
/** The tooth band as [heading, bottom, top]: the left side's teeth run on past the corner. BAND_R is how far out from MID it reaches. */
const TEETH = [
  [-105, 0.27, 0.2795], [-95, 0.2655, 0.2815], [-88, 0.267, 0.2825], [-75, 0.2645, 0.2795], [-60, 0.2605, 0.2795], [-50, 0.2555, 0.276],
  [-38, 0.251, 0.2705], [-30, 0.247, 0.2675], [-20, 0.245, 0.2643], [-10, 0.243, 0.263], [0, 0.2425, 0.2623], [10, 0.2433, 0.2623], [20, 0.244, 0.2635],
  [30, 0.2463, 0.265], [40, 0.249, 0.268], [50, 0.2528, 0.2725], [57, 0.258, 0.276], [61, 0.261, 0.2755],
]
const BAND_R = 0.22
/** How much of a tooth vertex's normal is the band's outward one; the rest is its own facet's. */
const TOOTH_FACE = 0.8
/** The chord's points between the corners. The palate and floor run back from the lip with only TUCK of rise, behind the folds of the shut teeth, before the palate rises and the tongue stands up in the middle. */
const CHORD = 3, TUCK = 0.003, PALATE = 0.03, TONGUE = 0.005
/** Behind the corners the jaw's pull fades out over FADE back and DROP below the line. */
const FADE = 0.06, DROP = 0.02
/** There it also dies away down the throat, from the first height to the second, so the chest and shoulders stay put. */
const THROAT_Y = [0.2, 0.16]
/** Under this it is paw, not chin. */
const CHIN_Y = 0.15

/** The colour map's side grows by this, for the inside's islands; their texels per unit. */
export const MAP_GROW = 1.25
const DENSITY = 190

export const heading = (p) => (Math.atan2(p[0] - MID[0], MID[1] - p[2]) * 180) / Math.PI
export function lipY(p) {
  const h = Math.abs(heading(p)), k = LIP.findIndex(([d]) => d >= h)
  if (k < 0) return LIP[LIP.length - 1][1]
  if (k === 0) return LIP[0][1]
  const [[h0, y0], [h1, y1]] = [LIP[k - 1], LIP[k]]
  return y0 + ((h - h0) / (h1 - h0)) * (y1 - y0)
}

/** How far inside the painted tooth band `p` is, in metres: negative outside it. */
export function toothDepth(p) {
  const h = heading(p), k = TEETH.findIndex(([d]) => d >= h)
  if (k <= 0 || Math.hypot(p[0] - MID[0], p[2] - MID[1]) > BAND_R) return -Infinity
  const [, low, high] = lerp(TEETH[k - 1], TEETH[k], (h - TEETH[k - 1][0]) / (TEETH[k][0] - TEETH[k - 1][0]))
  return Math.min(p[1] - low, high - p[1])
}

/** `n` turned `w` of the way to straight out from MID at `p`, so the folded teeth catch the light as one row. */
function faceOut(p, n, w) {
  const h = (heading(p) * Math.PI) / 180, t = lerp(n, [Math.sin(h), 0, -Math.cos(h)], w), l = Math.hypot(...t)
  return t.map((x) => x / l)
}

/** Each welded vertex's side, +1 above the line and -1 below, with every patch cut off from its side's main piece given to the other. */
function sides(at, tris) {
  const side = new Map([...at].map(([k, p]) => [k, p[1] >= lipY(p) ? 1 : -1]))
  const near = new Map([...at.keys()].map((k) => [k, new Set()]))
  for (const t of tris) for (let i = 0; i < 3; i++) { near.get(t[i]).add(t[(i + 1) % 3]); near.get(t[(i + 1) % 3]).add(t[i]) }
  for (let round = 0, moved = true; moved; round++) {
    if (round > 50) throw new Error('rumpus-mouth: the two sides never settle into one piece each')
    moved = false
    for (const s of [1, -1]) {
      const seen = new Set(), pieces = []
      for (const k of at.keys()) {
        if (seen.has(k) || side.get(k) !== s) continue
        const piece = [k]
        seen.add(k)
        for (const q of piece) for (const n of near.get(q)) if (!seen.has(n) && side.get(n) === s) { seen.add(n); piece.push(n) }
        pieces.push(piece)
      }
      pieces.sort((a, b) => b.length - a.length)
      for (const k of pieces.slice(1).flat()) { side.set(k, -s); moved = true }
    }
  }
  return side
}

/** The loop between the sides from corner to corner, left to right: its welded edges [a, b], and the two vertices it ends at. */
function slit(at, tris, side) {
  const edge = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`)
  const ends = (e) => e.split('|')
  const mid = (e) => lerp(...ends(e).map((k) => at.get(k)), 0.5)
  const on = new Map()
  tris.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3]
      if (side.get(a) === side.get(b)) continue
      if (!on.has(edge(a, b))) on.set(edge(a, b), [])
      on.get(edge(a, b)).push(i)
    }
  })
  for (const [e, t] of on) if (t.length !== 2) throw new Error(`rumpus-mouth: ${t.length} triangles on edge ${e} -- the shell is not closed`)
  const crossings = new Map()
  for (const [e, ts] of on) for (const t of ts) crossings.set(t, [...(crossings.get(t) ?? []), e])
  const within = (e) => { const h = heading(mid(e)); return h > CORNERS[0] && h < CORNERS[1] }
  const start = [...on.keys()].sort((a, b) => Math.abs(heading(mid(a))) - Math.abs(heading(mid(b))))[0]
  const walk = (tri) => {
    const edges = []
    for (let e = start, t = tri; ;) {
      const next = crossings.get(t).find((x) => x !== e)
      if (next === start) throw new Error('rumpus-mouth: the lip line never reaches a corner')
      if (!within(next)) return { edges, end: tris[t].find((k) => !ends(e).includes(k)) }
      edges.push(next)
      e = next
      t = on.get(e).find((x) => x !== t)
    }
  }
  const [p, q] = on.get(start).map(walk)
  const [l, r] = at.get(p.end)[0] < at.get(q.end)[0] ? [p, q] : [q, p]
  return { edges: [...l.edges.reverse(), start, ...r.edges], ends: [l.end, r.end], edge }
}

/**
 * Cut `V` (rig frame), `N`, `UV` (pairs) and `I` and add the inside. Returns the new arrays; per vertex `part` (+1 above the
 * slit, -1 below) and `from` ([a, b, t], the source vertices it lies between, or null for an inside vertex); `inner`, how many
 * of the last triangles are palate, floor and throat wall, in that order; `rim`, the slit as points from corner to corner; and
 * `ahead(p)`, metres in front of the line between the corners.
 */
export function cutMouth({ V, N, UV, I }, mapPx) {
  V = V.map((p) => [...p]); N = N.map((n) => [...n]); UV = UV.map((t) => t.map((x) => x / MAP_GROW))
  const weld = V.map(weldKey), at = new Map(weld.map((k, v) => [k, V[v]]))
  const tris = []
  for (let i = 0; i < I.length; i += 3) tris.push([I[i], I[i + 1], I[i + 2]])
  const welded = tris.map((t) => t.map((v) => weld[v]))
  const side = sides(at, welded)
  const { edges, ends, edge } = slit(at, welded, side)
  const cut = new Set(edges)
  const part = weld.map((k) => side.get(k)), from = V.map((_, v) => [v, v, 0])

  const copies = new Map(), lips = { 1: new Map(), [-1]: new Map() }
  const copy = (a, b, s) => {
    if (a > b) [a, b] = [b, a]
    const id = `${a},${b}`
    if (!copies.has(id)) {
      const ga = V[a][1] - lipY(V[a]), gb = V[b][1] - lipY(V[b])
      // Welded twins meet the edge from either end, so the crossing is clamped alike both ways.
      const t = ga * gb < 0 ? Math.min(0.85, Math.max(0.15, ga / (ga - gb))) : 0.5
      const p = lerp(V[a], V[b], t), n = lerp(N[a], N[b], t), l = Math.hypot(...n), uv = lerp(UV[a], UV[b], t)
      const made = {}
      for (const q of [1, -1]) {
        V.push([p[0], p[1] + (q * GAP) / 2, p[2]]); N.push(n.map((x) => x / l)); UV.push(uv); part.push(q); from.push([a, b, t])
        made[q] = V.length - 1
        if (!lips[q].has(edge(weld[a], weld[b]))) lips[q].set(edge(weld[a], weld[b]), V.length - 1)
      }
      copies.set(id, made)
    }
    return copies.get(id)[s]
  }
  const out = []
  tris.forEach((t, i) => {
    const k = [0, 1, 2].map((e) => cut.has(edge(welded[i][e], welded[i][(e + 1) % 3]))), n = k.filter(Boolean).length
    if (n === 0) { out.push(t); return }
    if (n === 1) {
      const r = k.indexOf(true), A = t[r], B = t[(r + 1) % 3], C = t[(r + 2) % 3]
      out.push([A, copy(A, B, part[A]), C], [copy(A, B, part[B]), B, C])
      return
    }
    const r = k[0] && k[2] ? 0 : k[0] && k[1] ? 1 : 2 // the vertex both cut edges share
    const L = t[r], B = t[(r + 1) % 3], C = t[(r + 2) % 3], s = part[L]
    out.push([L, copy(L, B, s), copy(L, C, s)], [copy(L, B, -s), B, C], [copy(L, B, -s), C, copy(L, C, -s)])
  })

  V.forEach((p, v) => { if (toothDepth(p) > 0) N[v] = faceOut(p, N[v], TOOTH_FACE) })

  const [left, right] = ends.map((k) => at.get(k))
  const run = [right[0] - left[0], right[2] - left[2]], len = Math.hypot(...run)
  const ahead = (p) => ((p[0] - left[0]) * run[1] - (p[2] - left[2]) * run[0]) / len
  const px = mapPx * MAP_GROW
  // A corner belongs to both sides, so the inside's copies of it take the shell's side and with that its skin.
  const add = (p, s, uv, n = [0, -s, 0]) => {
    const k = ends.indexOf(weldKey(p))
    V.push(p); N.push(n); UV.push(uv.map((x) => x / px)); part.push(k < 0 ? s : side.get(ends[k])); from.push(null)
    return V.length - 1
  }
  const chords = {}, inner = []
  for (const s of [1, -1]) {
    const lip = [left, ...edges.map((e) => V[lips[s].get(e)]), right]
    const chord = Array.from({ length: CHORD }, (_, k) => lerp(right, left, (k + 1) / (CHORD + 1))).map((p) => [p[0], p[1] + (s * GAP) / 2, p[2]])
    const ring = [...lip, ...chord], mid = [0, 1, 2].map((k) => ring.reduce((t, p) => t + p[k], 0) / ring.length)
    // The ring runs left, front, right, so its triangles face up as listed: the floor's way, the palate's reversed.
    const face = (x, y, z) => out.push(s < 0 ? [x, y, z] : [x, z, y])
    // A plan view of the mouth, the palate's island in the new strip's left end and the floor's beside it.
    const uv = (p) => [(s > 0 ? 34 : 94) + (p[0] - MID[0]) * DENSITY, mapPx + 40 + (p[2] + 0.43) * DENSITY]
    const rim = ring.map((p) => add([...p], s, uv(p), faceOut(p, [0, -s, 0], TOOTH_FACE)))
    const ring1 = [], first = out.length
    for (let i = 0; i < ring.length; i += 2) {
      const p = lerp(ring[i], mid, 0.45)
      p[1] = ring[i][1] + s * TUCK
      ring1.push(add(p, s, uv(p)))
    }
    const centre = add([mid[0], mid[1] + s * (s > 0 ? PALATE : TONGUE), mid[2]], s, uv(mid))
    ring1.forEach((a, i) => {
      const b = ring1[(i + 1) % ring1.length], r0 = rim[2 * i], r1 = rim[(2 * i + 1) % rim.length], r2 = rim[(2 * i + 2) % rim.length]
      face(r0, r1, a)
      if (2 * i + 1 < rim.length) face(r1, r2, b)
      face(r1, b, a)
      face(a, b, centre)
    })
    inner.push(out.length - first)
    chords[s] = [right, ...chord, left]
  }
  const wall = (s) => chords[s].map((p, i) => add([...p], s, [8 + i * 10, mapPx + 80 + (s > 0 ? 0 : 6)]))
  const top = wall(1), bottom = wall(-1)
  for (let i = 0; i + 1 < top.length; i++) out.push([top[i], bottom[i], bottom[i + 1]], [top[i], bottom[i + 1], top[i + 1]])
  return { V, N, UV, I: Uint32Array.from(out.flat()), part, from, inner: [...inner, 2 * CHORD + 2], rim: [left, ...edges.map((e) => lerp(V[lips[1].get(e)], V[lips[-1].get(e)], 0.5)), right], ahead }
}

/** How much of a vertex the jaw takes: all of it below the slit, none above, fading out behind the corners. */
export function jawShare(p, part, { ahead }) {
  if (part > 0 || p[1] < CHIN_Y) return 0
  const a = ahead(p)
  return a >= 0 ? 1 : smooth(1 + a / FADE) * smooth((lipY(p) - p[1]) / DROP) * smooth((p[1] - THROAT_Y[1]) / (THROAT_Y[0] - THROAT_Y[1]))
}

/** How firmly a vertex is the head's alone: wholly from the corners forward, so nothing but the jaw opens the slit. */
export const skullShare = (p, { ahead }) => (p[1] < CHIN_Y ? 0 : smooth(1 + ahead(p) / FADE))
