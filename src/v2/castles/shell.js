// Castle preview shells for gen-castle.html: the exterior the layout implies (sections, battlements, the doors, flights and bridges
// its chosen edges use) and the interior rooms at CASTLE.scale. Sections are lofted footprints with bevelled, jittered corners and a
// root crown and a flared top; every vertex then goes through one position-only warp, which keeps coincident vertices coincident (see
// src/buildings/v2/warp.js). The court floor and gate ramps are a separate flagstone mesh. Z-fight rules: design/44-castles.md, Shell.
import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { makeWarp } from '../../buildings/v2/warp.js'
import { CASTLE, LADDER } from './layout.js'
import { courtProps, roofProps, roomProps, roomPlan, PARTITION } from './furnish.js'
import { SEG, SHAFT, shaftsOf, SPIRAL } from './spiral.js'
import { castleWindows, faceShade, interiorLight, PANE, roomLights } from './light.js'
import { Mesher as HouseMesher, bedMesh, frame, kit } from '../render/house-mesher.js'

const C = CASTLE.cell, H = CASTLE.storey, S = CASTLE.scale, V = CASTLE.tall
// Metres of mesh per stone tile (public/buildings/castle_stone.webp, about 30 cm courses).
export const UV_METRES = 4
// Metres per plank tile (public/buildings/timber_plank.png, textures.js LAYER.TIMBER_PLANK).
export const PLANK_METRES = 0.72
// Material slots, as geometry groups: castle stone, planks, door leaves (public/buildings/door.png once across each), gates
// (public/buildings/castle_gate.png once across both leaves), straw (public/buildings/thatch.png, as roofs) and leaded panes
// (render/town-interior.js leadedTexture, as town windows), book cloth (public/interiors/linen.webp), and the court's flagstones
// (public/terrain/cobble.webp). Each slot's tile metres.
export const STONE_SLOT = 0, WOOD_SLOT = 1, DOOR_SLOT = 2, GATE_SLOT = 3, THATCH_SLOT = 4, LEAD_SLOT = 5, CLOTH_SLOT = 6, COBBLE_SLOT = 7
const SLOTS = [UV_METRES, PLANK_METRES, 1, 1, 1.6, 0.5, 0.1, 3]
export const SLOT_COUNT = SLOTS.length
// castle_gate.png's arch rises this fraction of the doors' height, so the gate's arch is drawn to match it.
const GATE_ARCH = 0.34
// sRGB hex to linear, as THREE.Color(hex) gives it; three itself is a stub in the castle worker (vite.config.js noThreeInWorkers).
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
export const rgb = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255].map((v) => lin(v / 255))
const STONE = { keep: rgb(0x8d877c), hall: rgb(0x958b7a), gate: rgb(0x8a857d), tower: rgb(0x878580), lookout: rgb(0x7d7d84), wall: rgb(0x8b867e) }
const BAND = rgb(0x6f6a63), SLATE = rgb(0x3f4652), DARK = rgb(0x15120f), GOLD = rgb(0xc9a33a)
const FLOOR = { keep: rgb(0x7a5a3a), hall: rgb(0x80603e), gate: rgb(0x6d6a66), tower: rgb(0x6d6a66), lookout: rgb(0x75645f) }
const INNER = rgb(0xb8b0a2), STEP = rgb(0x8f8a83), FLAG = [1, 1, 1], LEAF = [1, 1, 1], GLASS_TINT = rgb(0xc8d8e0)

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a) => Math.hypot(...a)
const norm = (a) => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l] }
/** Point (s, t) of the bilinear patch over corners P going round. */
const bilinear = (P, s, t) => [0, 1, 2].map((i) => (1 - s) * (1 - t) * P[0][i] + s * (1 - t) * P[1][i] + s * t * P[2][i] + (1 - s) * t * P[3][i])
export const warpOf = (seed, s) => makeWarp({ strength: 1, seed, amp: 0.22 * s, scale: 6 * s, amp2: 0.05 * s, scale2: 1.8 * s, leanX: 0, leanZ: 0, leanPow: 1 })

const HEXA_FACES = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]

export class Mesher {
  /** With `lit` (light.js interiorLight, glow.js courtGlow) each vertex carries its light, and a quad is cut into cells of
   * `lit.split(centre, n, corners)` metres (0: whole); with `fixed` [fill, torch, window] every face takes that, shaded by which
   * way it faces. */
  constructor(seed, warp = null, full = true, lit = null) {
    this.bufs = SLOTS.map(() => ({ p: [], n: [], c: [], uv: [], l: [] })); this.slot = STONE_SLOT; this.rng = mulberry32(seed); this.warp = warp; this.full = full
    this.lit = lit; this.fixed = null
  }
  tint(col, j = 0.08) { const f = 1 + (this.rng() - 0.5) * j; return col.map((v) => v * f) }
  /** Draws `fn` into material slot `slot`, unwarped when `straight`. */
  with(slot, fn, straight = false) {
    const [s0, w0] = [this.slot, this.warp]
    this.slot = slot; if (straight) this.warp = null
    fn()
    this.slot = s0; this.warp = w0
  }
  /** A quad a-b-c-d facing the side of normal hint n, with UVs `uv` per corner when given. */
  quad(a, b, c, d, col, n, uv) {
    const cell = this.lit && !this.fixed && !uv ? this.lit.split([0, 1, 2].map((i) => (a[i] + c[i]) / 2), norm(n), [a, b, c, d]) : 0
    const nu = cell && Math.ceil(Math.max(len(sub(b, a)), len(sub(c, d))) / cell), nv = cell && Math.ceil(Math.max(len(sub(d, a)), len(sub(c, b))) / cell)
    if (nu * nv <= 1) { this.face([a, b, c], n, col, uv && [uv[0], uv[1], uv[2]]); this.face([a, c, d], n, col, uv && [uv[0], uv[2], uv[3]]); return }
    // Cut for its light: the cells lie on the bilinear surface of the warped corners, so the quad's edges stay where its uncut
    // neighbours' are.
    const w = [a, b, c, d].map((p) => (this.warp ? this.warp(p[0], p[1], p[2]) : p)), un = norm(cross(sub(b, a), sub(d, a)))
    const nr = dot(un, n) < 0 ? un.map((v) => -v) : un, grid = []
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const r = bilinear([a, b, c, d], i / nu, j / nv); grid.push([r, bilinear(w, i / nu, j / nv), this.lit.at(r, nr)]) }
    const G = (i, j) => grid[i * (nv + 1) + j]
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const g = [G(i, j), G(i + 1, j), G(i + 1, j + 1), G(i, j + 1)]
      for (const [x, y, z] of [[0, 1, 2], [0, 2, 3]]) this.face([g[x][0], g[y][0], g[z][0]], n, col, undefined, [g[x][1], g[y][1], g[z][1]], [g[x][2], g[y][2], g[z][2]])
    }
  }
  tri(a, b, c, col, away) { this.face([a, b, c], sub(a, away), col) }
  /** One triangle wound to face the side of hint n (each half of a bent quad on its own), its normal taken from the warped corners
   * and its UVs and light from the unwarped ones, UVs projected along the main axis in the slot's tile metres (or `uv`). `warped`
   * gives the corners' places in place of the warp, and `light` their light. Degenerate triangles are dropped. */
  face(raw, n, col, uv, warped, light) {
    let nr = cross(sub(raw[1], raw[0]), sub(raw[2], raw[0]))
    if (len(nr) < 1e-9) return
    if (dot(nr, n) < 0) { raw = [raw[0], raw[2], raw[1]]; nr = nr.map((v) => -v); if (uv) uv = [uv[0], uv[2], uv[1]]; if (warped) warped = [warped[0], warped[2], warped[1]]; if (light) light = [light[0], light[2], light[1]] }
    const w = warped || raw.map((p) => (this.warp ? this.warp(p[0], p[1], p[2]) : p))
    const fn = cross(sub(w[1], w[0]), sub(w[2], w[0]))
    if (len(fn) < 1e-10) return
    const u = norm(fn), ax = Math.abs(nr[0]) > Math.abs(nr[1]) && Math.abs(nr[0]) > Math.abs(nr[2]) ? 0 : Math.abs(nr[1]) > Math.abs(nr[2]) ? 1 : 2
    const b = this.bufs[this.slot], T = SLOTS[this.slot], fs = this.fixed && faceShade(u), un = this.lit && !this.fixed && norm(nr)
    for (let i = 0; i < 3; i++) {
      b.p.push(...w[i]); b.n.push(...u); b.c.push(...col)
      if (this.fixed) b.l.push(this.fixed[0] * fs, this.fixed[1] * fs, this.fixed[2] * fs)
      else if (light) b.l.push(...light[i])
      else if (this.lit) b.l.push(...this.lit.at(raw[i], un))
      if (uv) b.uv.push(...uv[i])
      else b.uv.push(ax === 0 ? raw[i][2] / T : raw[i][0] / T, ax === 1 ? raw[i][2] / T : raw[i][1] / T)
    }
  }
  box(x0, y0, z0, x1, y1, z1, col, bottom = false) {
    const [xa, xb] = [Math.min(x0, x1), Math.max(x0, x1)], [za, zb] = [Math.min(z0, z1), Math.max(z0, z1)]
    const P = (x, y, z) => [x ? xb : xa, y ? y1 : y0, z ? zb : za]
    this.quad(P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1), col, [1, 0, 0])
    this.quad(P(0, 0, 0), P(0, 1, 0), P(0, 1, 1), P(0, 0, 1), col, [-1, 0, 0])
    this.quad(P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1), col, [0, 1, 0])
    if (bottom) this.quad(P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1), col, [0, -1, 0])
    this.quad(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1), col, [0, 0, 1])
    this.quad(P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0), col, [0, 0, -1])
  }
  /** Eight corners, bottom ring then top ring, each ring going round; `open` leaves the bottom face off, and `hidden` the faces on those corners. */
  hexa(v, col, open = false, hidden = []) {
    const mid = v.reduce((a, p) => [a[0] + p[0] / 8, a[1] + p[1] / 8, a[2] + p[2] / 8], [0, 0, 0])
    for (const f of (open ? HEXA_FACES.slice(1) : HEXA_FACES).filter((f) => !hidden.some((h) => f.join() === h.join()))) {
      const q = f.map((i) => v[i]), c = q.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0])
      this.quad(...q, col, sub(c, mid))
    }
  }
  /** One mesh as plain arrays (toGeometry makes it a BufferGeometry), a group per material slot in SLOTS order (empty slots keep their empty group). */
  arrays() {
    const cat = (k) => { const a = new Float32Array(this.bufs.reduce((n, b) => n + b[k].length, 0)); let o = 0; for (const b of this.bufs) { a.set(b[k], o); o += b[k].length } return a }
    let at = 0
    const groups = this.bufs.map((b, i) => { const g = [at, b.p.length / 3, i]; at += b.p.length / 3; return g })
    const out = { position: cat('p'), normal: cat('n'), color: cat('c'), uv: cat('uv'), groups }
    const lit = this.bufs.reduce((a, b) => a + b.l.length, 0)
    if (lit && lit !== out.position.length) throw new Error(`castle mesh: light on ${lit / 3} of ${out.position.length / 3} vertices`)
    if (lit) out.light = cat('l')
    return out
  }
}

/** A shell mesh's arrays as a BufferGeometry: a group per slot, and each vertex's slot for a material that draws them all at once
 * (render/castles.js tiled). */
export function toGeometry(d) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3))
  g.setAttribute('color', new THREE.BufferAttribute(d.color, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2))
  if (d.light) g.setAttribute('light', new THREE.BufferAttribute(d.light, 3))
  const slots = new Float32Array(d.position.length / 3)
  for (const [start, count, slot] of d.groups) { g.addGroup(start, count, slot); slots.fill(slot, start, start + count) }
  g.setAttribute('slot', new THREE.BufferAttribute(slots, 1))
  return g
}

// Footprints are convex loops of [x, z].
const centroid = (P) => P.reduce((a, p) => [a[0] + p[0] / P.length, a[1] + p[1] / P.length], [0, 0])
const lerp2 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
const at3 = (p, y) => [p[0], y, p[1]]
/** Outward unit normals, edge i running P[i] to P[i+1]. */
export function edgeNormals(P) {
  const c = centroid(P)
  return P.map((p, i) => {
    const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l, (p[0] - q[0]) / l]
    return n[0] * ((p[0] + q[0]) / 2 - c[0]) + n[1] * ((p[1] + q[1]) / 2 - c[1]) < 0 ? [-n[0], -n[1]] : n
  })
}
/** The loop with edge i pushed out by d[i] (or a number for all); where two collinear edges differ, their shared vertex takes the smaller. */
export function offsetLoop(P, N, d) {
  const D = (i) => (typeof d === 'number' ? d : d[i])
  return P.map((p, i) => {
    const j = (i + P.length - 1) % P.length, n1 = N[j], n2 = N[i], d1 = D(j), d2 = D(i)
    const det = n1[0] * n2[1] - n1[1] * n2[0]
    if (Math.abs(det) < 1e-3) { const dd = Math.min(d1, d2); return [p[0] + n2[0] * dd, p[1] + n2[1] * dd] }
    return [p[0] + (d1 * n2[1] - n1[1] * d2) / det, p[1] + (n1[0] * d2 - d1 * n2[0]) / det]
  })
}

/** A section's ground loop: a 12- or 16-gon whose edge midpoints touch the cell faces (doors sit there), or the rect with each corner
 * cut askew in two facets and every side broken at half cells so the warp has vertices to bend. `corner` flags the facet joints. */
function footprint(lay, s, rng) {
  const [x0, z0, x1, z1] = [lay.X(s.x0), lay.Z(s.z0), lay.X(s.x0 + s.w), lay.Z(s.z0 + s.d)]
  if (s.round) {
    const n = rng() < 0.5 ? 12 : 16, R = (x1 - x0) / 2 / Math.cos(Math.PI / n), c = [(x0 + x1) / 2, (z0 + z1) / 2]
    const pts = Array.from({ length: n }, (_, i) => { const a = (i + 0.5) * Math.PI * 2 / n, r = R * (1 + (rng() - 0.5) * 0.02); return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r] })
    return { pts, corner: pts.map(() => false) }
  }
  const K = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
  const cut = K.map(() => [0.6 + rng() * 0.6, 0.6 + rng() * 0.6, 0.1 + rng() * 0.3])
  const toward = (p, q, d) => lerp2(p, q, d / Math.hypot(q[0] - p[0], q[1] - p[1]))
  const pts = [], corner = []
  for (let i = 0; i < 4; i++) {
    const c = K[i], q = K[(i + 1) % 4], [a, b, t] = cut[i]
    const A = toward(c, K[(i + 3) % 4], a), B = toward(c, q, b)
    pts.push(A, lerp2(lerp2(A, B, 0.5), c, t), B); corner.push(false, true, false)
    const L = Math.hypot(q[0] - c[0], q[1] - c[1])
    for (let u = C / 2; u < L - cut[(i + 1) % 4][0] - 0.3; u += C / 2) if (u > b + 0.3) { pts.push(toward(c, q, u)); corner.push(false) }
  }
  return { pts, corner }
}

/** The section in the cell beside (x, z), or null. */
const beside = (lay, x, z) => lay.occAt(Math.floor((x - lay.X(0)) / C), Math.floor((z - lay.Z(0)) / C))

/** Ring heights and outward offsets: a footing deep below ground, a root crown spreading at grade, a narrow jittered waist, a slow
 * swell, then a corbelled flare. Rings from BAND_FROM up are the band. */
export const ROOT = 0.8
/** How far a door's leaves stand out of its wall's plane, past the root crown at the ground: the wall's faces are flat between
 * vertices metres apart while each leaf corner takes the warp on its own, so a thinner margin lets the wall sag over the leaves. */
export const doorDepth = (d) => (d.y === 0 ? ROOT : 0) + 0.3
const profile = (top, fl, j) => [[-6, ROOT + 0.5], [0, ROOT], [0.9, ROOT * 0.45], [2.4, ROOT * 0.12], [top * 0.5, j()], [top * 0.75, 0.06 + j()],
  [top - 1.1, 0.16 + j()], [top - 0.55, fl * 0.8], [top, fl]]
const BAND_FROM = 6

/** A section's footprint and its neighbours: which faces stay plumb (`touch`), the hard planes its rings clamp to, and which
 * parapet edges it cedes. Takes `rng` first, before sectionShell's own draws, so solids.js reproduces the shell exactly. */
export function sectionFrame(lay, s, rng) {
  const top = s.floors * H, fl = s.kind === 'hall' ? 0.25 : 0.7
  const { pts, corner } = footprint(lay, s, rng)
  const N = edgeNormals(pts), n = pts.length, nx = (i) => (i + 1) % n
  // A face against a neighbour that reaches the flare stays plumb, or the two flares would cross into one another.
  const touch = pts.map((p, i) => {
    const q = pts[nx(i)], by = beside(lay, (p[0] + q[0]) / 2 + N[i][0] * C / 2, (p[1] + q[1]) / 2 + N[i][1] * C / 2)
    return !!by && by !== s && by.kind !== 'wall' && by.floors * H > top - 1.2
  })
  // A box side that a tall neighbour stands against is a hard plane for every ring, else bevel facets, which probe a diagonal
  // cell, flare into the neighbour and their caps overlap. Along it one parapet stands, the taller section's (on a tie, the earlier).
  const tall = (by) => !!by && by !== s && by.kind !== 'wall' && by.floors * H > top - 1.2
  const sides = [[0, lay.X(s.x0), 1, s.d, (i) => lay.occAt(s.x0 - 1, s.z0 + i)], [0, lay.X(s.x0 + s.w), -1, s.d, (i) => lay.occAt(s.x0 + s.w, s.z0 + i)],
    [1, lay.Z(s.z0), 1, s.w, (i) => lay.occAt(s.x0 + i, s.z0 - 1)], [1, lay.Z(s.z0 + s.d), -1, s.w, (i) => lay.occAt(s.x0 + i, s.z0 + s.d)]]
    .map(([ax, v, dir, cnt, cell]) => ({ ax, v, dir, on: Array.from({ length: cnt }, (_, i) => cell(i)).some(tall) })).filter((d) => d.on)
  const clamp = (p) => { for (const d of sides) p[d.ax] = d.dir > 0 ? Math.max(p[d.ax], d.v) : Math.min(p[d.ax], d.v); return p }
  const onSide = (p) => sides.some((d) => Math.abs(p[d.ax] - d.v) < 1e-6)
  // A round ring's edges run along such a side without lying on it: one within a parapet's thickness would stand across its doors.
  const along = (p, q) => sides.find((d) => Math.abs(p[d.ax] - d.v) < 0.4 && Math.abs(q[d.ax] - d.v) < 0.4 && Math.abs(q[d.ax] - p[d.ax]) < 0.31 * Math.hypot(q[0] - p[0], q[1] - p[1]))
  // A round neighbour meets the plane only at its middle; past ROUND_MEET its facets fall away and leave the drop open.
  const ROUND_MEET = 0.9, mid = (o, k) => (k === 0 ? lay.X(o.x0 + o.w / 2) : lay.Z(o.z0 + o.d / 2))
  const me = lay.sections.indexOf(s), wins = (o, k, at) => tall(o) && (!!o.round === !!s.round ? o.floors * H > top || (o.floors * H === top && lay.sections.indexOf(o) < me)
    : !o.round || (o.floors * H > top && Math.abs(at - mid(o, k)) < ROUND_MEET))
  // Such an edge splits where the neighbour across it changes, so each part cedes on its own: a part past the neighbour's end
  // keeps its parapet, or its roof edge opens on the drop. `cuts` gives each edge's cut parameters, so every ring is cut alike.
  const cuts = (T) => T.map((p, i) => {
    const q = T[(i + 1) % T.length], d = along(p, q)
    if (!d) return []
    const k = 1 - d.ax, o = k === 0 ? lay.X(0) : lay.Z(0), lo = Math.min(p[k], q[k]) + 0.05, hi = Math.max(p[k], q[k]) - 0.05, at = []
    for (let g = o + Math.ceil((lo - o) / C) * C; g < hi; g += C) at.push(g)
    for (const r of lay.sections) if (r.round && (d.ax === 0 ? lay.X(d.dir > 0 ? r.x0 + r.w : r.x0) : lay.Z(d.dir > 0 ? r.z0 + r.d : r.z0)) === d.v) at.push(mid(r, k) - ROUND_MEET, mid(r, k) + ROUND_MEET)
    return at.filter((g) => g > lo && g < hi).map((g) => (g - p[k]) / (q[k] - p[k])).sort((a, b) => a - b).filter((t, j, a) => !j || t - a[j - 1] > 1e-6)
  })
  const split = (T) => cutLoop(T, cuts(T))
  const ceded = (p, q) => {
    const d = along(p, q)
    if (!d) return false
    const a = d.v - d.dir * C / 2, o = (p[1 - d.ax] + q[1 - d.ax]) / 2
    return wins(d.ax === 0 ? beside(lay, a, o) : beside(lay, o, a), 1 - d.ax, o)
  }
  return { top, fl, pts, corner, N, n, nx, touch, clamp, onSide, cuts, split, ceded }
}
/** The loop with each point that doubles back along a straight run (a clamp folds bevel facets onto its plane) moved onto its nearer
 * neighbour: the fold's faces overlap, and an edge passing a vertex it doesn't share cracks under the warp. Keeps the point count. */
function unfold(L) {
  const back = (i) => {
    const a = L[(i + L.length - 1) % L.length], p = L[i], b = L[(i + 1) % L.length]
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) < 1e-6 && (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]) < -1e-9
  }
  for (let i = L.findIndex((_, k) => back(k)), guard = 0; i >= 0; i = L.findIndex((_, k) => back(k))) {
    if (++guard > 4 * L.length) throw new Error('castle shell: a ring folds without end')
    const a = L[(i + L.length - 1) % L.length], b = L[(i + 1) % L.length], p = L[i]
    L[i] = [...(Math.hypot(p[0] - a[0], p[1] - a[1]) < Math.hypot(p[0] - b[0], p[1] - b[1]) ? a : b)]
  }
  return L
}
const cutLoop = (L, ts) => L.flatMap((p, i) => [p, ...ts[i].map((t) => lerp2(p, L[(i + 1) % L.length], t))])
/** The loop without repeated points, whose zero-length edges have no normal. */
const cleanLoop = (L) => L.filter((p, i) => { const a = L[(i + L.length - 1) % L.length]; return Math.hypot(p[0] - a[0], p[1] - a[1]) > 1e-4 })

function sectionShell(m, lay, s, rng) {
  const { top, fl, pts, corner, N, n, nx, touch, clamp, onSide, cuts, ceded } = sectionFrame(lay, s, rng)
  const col = m.tint(STONE[s.kind]), band = m.tint(BAND)
  const j = () => (rng() - 0.5) * 0.06
  const rings = profile(top, fl, j).map(([y, off], r) => {
    const loop = offsetLoop(pts, N, touch.map((t) => (t && r >= BAND_FROM ? 0 : off)))
    if (r > 1) loop.forEach((p, i) => { if (corner[i]) { p[0] += (rng() - 0.5) * 0.1; p[1] += (rng() - 0.5) * 0.1 } })
    return { y, loop: r ? unfold(loop.map(clamp)) : loop }
  })
  // The parapet's cuts run down every ring and through the roof, so each of its vertices is one the wall and roof share.
  const ts = s.roof.unused ? pts.map(() => []) : cuts(rings.at(-1).loop), cut = rings.map((r) => cutLoop(r.loop, ts))
  const edge = ts.flatMap((t, i) => t.map(() => i).concat(i)), cn = edge.length, cx = (k) => (k + 1) % cn
  for (let r = 0; r + 1 < rings.length; r++) {
    const A = cut[r], B = cut[r + 1], ya = rings[r].y, yb = rings[r + 1].y
    for (let k = 0; k < cn; k++) m.quad(at3(A[k], ya), at3(A[cx(k)], ya), at3(B[cx(k)], yb), at3(B[k], yb), r >= BAND_FROM ? band : col, [N[edge[k]][0], 0, N[edge[k]][1]])
  }
  const T = rings.at(-1).loop, c = centroid(T)
  if (s.roof.unused) spire(m, T, N, touch, clamp, onSide, top, Math.min(s.w, s.d) * C * 1.1 + 1, rng)
  else {
    const R = cut.at(-1)
    for (let k = 0; k < cn; k++) m.tri(at3(c, top), at3(R[k], top), at3(R[cx(k)], top), col, at3(c, top - 1))
    const Q = cleanLoop(R)
    parapet(m, Q, top, col, Q.map((p, i) => ceded(p, Q[(i + 1) % Q.length])), rng)
  }
  // Arrow slits on the faces of each upper storey that nothing taller stands against.
  if (m.full) for (let k = 1; k < s.floors; k++) for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[nx(i)], L = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (L < 0.9) continue
    const mid = lerp2(p, q, 0.5), by = beside(lay, mid[0] + N[i][0] * C / 2, mid[1] + N[i][1] * C / 2)
    if ((by && by !== s && by.floors * H > k * H + 1) || rng() < 0.65) continue
    const o = [mid[0] + N[i][0] * 0.07, mid[1] + N[i][1] * 0.07], t = [(q[0] - p[0]) / L * 0.15, (q[1] - p[1]) / L * 0.15], y0 = k * H + 1.3, y1 = k * H + 2.5
    m.quad([o[0] - t[0], y0, o[1] - t[1]], [o[0] + t[0], y0, o[1] + t[1]], [o[0] + t[0], y1, o[1] + t[1]], [o[0] - t[0], y1, o[1] - t[1]], DARK, [N[i][0], 0, N[i][1]])
  }
}

/** A parapet round the top loop T, merlons standing on it edge by edge; edges flagged in `skip` are left open. */
function parapet(m, T, y, col, skip, rng) {
  const NT = edgeNormals(T), I = offsetLoop(T, NT, -0.36), y1 = y + 0.6, y2 = y + 1.2
  for (let i = 0; i < T.length; i++) {
    const i2 = (i + 1) % T.length, h = [NT[i][0], 0, NT[i][1]]
    if (skip[i]) continue
    // An open neighbour edge leaves this run's end showing.
    const along = [T[i2][0] - T[i][0], 0, T[i2][1] - T[i][1]]
    if (skip[(i + T.length - 1) % T.length]) m.quad(at3(T[i], y), at3(I[i], y), at3(I[i], y1), at3(T[i], y1), col, along.map((v) => -v))
    if (skip[i2]) m.quad(at3(T[i2], y), at3(I[i2], y), at3(I[i2], y1), at3(T[i2], y1), col, along)
    m.quad(at3(T[i], y), at3(T[i2], y), at3(T[i2], y1), at3(T[i], y1), col, h)
    m.quad(at3(I[i], y), at3(I[i2], y), at3(I[i2], y1), at3(I[i], y1), col, h.map((v) => -v))
    m.quad(at3(T[i], y1), at3(T[i2], y1), at3(I[i2], y1), at3(I[i], y1), col, [0, 1, 0])
    const L = Math.hypot(T[i2][0] - T[i][0], T[i2][1] - T[i][1]), cnt = L < 0.7 ? 0 : Math.max(1, Math.round(L / 1.3)), w = Math.min(0.6, L / cnt * 0.55) / L
    for (let k = 0; k < cnt; k++) {
      const t0 = (k + 0.5) / cnt - w / 2, t1 = t0 + w
      const q = [lerp2(T[i], T[i2], t0), lerp2(T[i], T[i2], t1), lerp2(I[i], I[i2], t1), lerp2(I[i], I[i2], t0)]
      merlon(m, q, y1, y2, col, rng)
    }
  }
}

/** A merlon on base quad q (four [x, z] going round at y0), its top flared and every corner jittered, so no edge meets square. */
function merlon(m, q, y0, y1, col, rng) {
  if (!m.full) return
  const c = centroid(q), f = 1.1 + rng() * 0.08, h = y1 + (rng() - 0.5) * 0.16, J = () => (rng() - 0.5) * 0.06
  const base = q.map((p) => at3([p[0] + J(), p[1] + J()], y0))
  const top = q.map((p) => at3([c[0] + (p[0] - c[0]) * f + J(), c[1] + (p[1] - c[1]) * f + J()], h + J()))
  m.hexa([...base, ...top], col)
}

/** A two-stage spire over loop T: a shallow lower skirt and a steep upper needle, so the profile is concave. On a clamped side the
 * skirt starts from T's own vertices: a clamped offset slides along the plane, and its edge would pass T's corners unshared. */
function spire(m, T, N, touch, clamp, onSide, y, lift, rng) {
  const E = offsetLoop(T, N, touch.map((t) => (t ? 0 : 0.25))).map((p, i) => (onSide(T[i]) ? T[i] : clamp(p))), c = centroid(T), slate = m.tint(SLATE), ym = y + lift * 0.38
  const shrink = 0.4 + rng() * 0.06, M = E.map((p) => lerp2(c, p, shrink)), apex = [c[0], y + lift, c[1]]
  for (let i = 0; i < T.length; i++) {
    const i2 = (i + 1) % T.length
    m.quad(at3(T[i], y), at3(T[i2], y), at3(E[i2], y), at3(E[i], y), slate, [0, -1, 0])
    m.quad(at3(E[i], y), at3(E[i2], y), at3(M[i2], ym), at3(M[i], ym), slate, [N[i][0], 1, N[i][1]])
    m.tri(at3(M[i], ym), at3(M[i2], ym), apex, slate, at3(c, ym))
  }
}

/** A wall's parapet, standing on the outer edge of its top ring: the outer face shares that edge's vertices, so the warp bends both
 * alike and no sky shows between them. Merlons stand along [m0, m1]. */
function crenels(m, P, us, out, inn, nOut, m0, m1, y, col, rng) {
  const y1 = y + 0.6, v = (i) => out[i] + inn * 0.36
  for (let i = 0; i + 1 < us.length; i++) {
    m.quad(P(us[i], out[i], y), P(us[i + 1], out[i + 1], y), P(us[i + 1], out[i + 1], y1), P(us[i], out[i], y1), col, nOut)
    m.quad(P(us[i], v(i), y), P(us[i + 1], v(i + 1), y), P(us[i + 1], v(i + 1), y1), P(us[i], v(i), y1), col, nOut.map((x) => -x))
    m.quad(P(us[i], out[i], y1), P(us[i + 1], out[i + 1], y1), P(us[i + 1], v(i + 1), y1), P(us[i], v(i), y1), col, [0, 1, 0])
  }
  const c = out[0] + inn * 0.18, n = Math.max(2, Math.round((m1 - m0) / 1.3)), Q = (u, w) => { const p = P(u, w, 0); return [p[0], p[2]] }
  for (let i = 0; i < n; i++) {
    const u = m0 + (m1 - m0) * (i + 0.5) / n
    merlon(m, [Q(u - 0.3, c - 0.18), Q(u + 0.3, c - 0.18), Q(u + 0.3, c + 0.18), Q(u - 0.3, c + 0.18)], y1, y + 1.2, col, rng)
  }
}

/** A curtain wall's stations along it, every half cell from its end buried 0.6 m in one tower to the other's. */
function wallStations(lay, s) {
  const alongX = s.axis === 'x'
  const a0 = (alongX ? lay.X(s.x0) : lay.Z(s.z0)) - 0.6, a1 = (alongX ? lay.X(s.x0 + s.w) : lay.Z(s.z0 + s.d)) + 0.6
  const us = [a0]
  for (let u = a0 + C / 2; u < a1 - 0.5; u += C / 2) us.push(u)
  us.push(a1)
  return us
}
/** The court-side rail's runs [u0, u1] along curtain wall s, on its stations, open over each landing a flight brings up to it. */
export function wallRails(lay, s) {
  const us = wallStations(lay, s), cc = s.axis === 'x' ? lay.Z(s.z0) + C / 2 : lay.X(s.x0) + C / 2, inn = s.axis === 'x' ? s.inner[1] : s.inner[0]
  const lands = lay.edges.filter((e) => e.flight && e.flight.axis === s.axis && Math.abs(e.flight.c0 - (cc + inn * CASTLE.wallT / 2)) < 0.01)
    .map(({ flight: f }) => [Math.min(f.a1, f.a1 - Math.sign(f.a1 - f.a0) * f.landing), Math.max(f.a1, f.a1 - Math.sign(f.a1 - f.a0) * f.landing)])
  const runs = []
  for (let i = 0; i + 1 < us.length; i++) {
    if (lands.some(([l0, l1]) => us[i] < l1 && l0 < us[i + 1])) continue
    if (runs.length && runs.at(-1)[1] === us[i]) runs.at(-1)[1] = us[i + 1]
    else runs.push([us[i], us[i + 1]])
  }
  return runs
}

/** A curtain wall lofted like a section, its ends buried 0.6 m in the towers, its court face barely flaring. */
function wallShell(m, lay, s, rng) {
  const col = m.tint(STONE.wall), band = m.tint(BAND), top = 2 * H, half = CASTLE.wallT / 2, fl = 0.45
  const alongX = s.axis === 'x', inn = alongX ? s.inner[1] : s.inner[0]
  const a0 = (alongX ? lay.X(s.x0) : lay.Z(s.z0)) - 0.6, a1 = (alongX ? lay.X(s.x0 + s.w) : lay.Z(s.z0 + s.d)) + 0.6
  const cc = alongX ? lay.Z(s.z0) + C / 2 : lay.X(s.x0) + C / 2
  const us = wallStations(lay, s)
  const P = (u, v, y) => (alongX ? [u, y, v] : [v, y, u])
  const j = () => (rng() - 0.5) * 0.06
  const rings = profile(top, fl, j).map(([y, off], r) => ({
    y, out: us.map(() => cc - inn * (half + off + (r > 1 && r < BAND_FROM ? j() : 0))), in: us.map(() => cc + inn * (half + (r >= BAND_FROM ? 0.06 : Math.min(off, 0.3)))),
  }))
  const nOut = alongX ? [0, 0, -inn] : [-inn, 0, 0]
  for (let r = 0; r + 1 < rings.length; r++) {
    const A = rings[r], B = rings[r + 1], cl = r >= BAND_FROM ? band : col
    for (let i = 0; i + 1 < us.length; i++) {
      m.quad(P(us[i], A.out[i], A.y), P(us[i + 1], A.out[i + 1], A.y), P(us[i + 1], B.out[i + 1], B.y), P(us[i], B.out[i], B.y), cl, nOut)
      m.quad(P(us[i], A.in[i], A.y), P(us[i + 1], A.in[i + 1], A.y), P(us[i + 1], B.in[i + 1], B.y), P(us[i], B.in[i], B.y), col, nOut.map((v) => -v))
    }
  }
  const T = rings.at(-1)
  for (let i = 0; i + 1 < us.length; i++) m.quad(P(us[i], T.out[i], top), P(us[i + 1], T.out[i + 1], top), P(us[i + 1], T.in[i + 1], top), P(us[i], T.in[i], top), col, [0, 1, 0])
  crenels(m, P, us, T.out, inn, nOut, a0 + 0.6, a1 - 0.6, top, col, rng)
  // The court-side rail: the parapet's wall without merlons, its court face on the wall's, so the warp bends both alike.
  const y1 = top + 0.6, v = T.in[0], w = v - inn * 0.36, along = alongX ? [1, 0, 0] : [0, 0, 1]
  for (const [r0, r1] of wallRails(lay, s)) {
    const ui = us.filter((u) => u >= r0 && u <= r1)
    for (let i = 0; i + 1 < ui.length; i++) {
      m.quad(P(ui[i], v, top), P(ui[i + 1], v, top), P(ui[i + 1], v, y1), P(ui[i], v, y1), col, nOut.map((x) => -x))
      m.quad(P(ui[i], w, top), P(ui[i + 1], w, top), P(ui[i + 1], w, y1), P(ui[i], w, y1), col, nOut)
      m.quad(P(ui[i], v, y1), P(ui[i + 1], v, y1), P(ui[i + 1], w, y1), P(ui[i], w, y1), col, [0, 1, 0])
    }
    if (r0 > a0) m.quad(P(r0, v, top), P(r0, w, top), P(r0, w, y1), P(r0, v, y1), col, along.map((x) => -x))
    if (r1 < a1) m.quad(P(r1, v, top), P(r1, w, top), P(r1, w, y1), P(r1, v, y1), col, along)
  }
}

/** A flight of solid steps from the ground along `axis`, ending in a flat landing. Each side is one face per step whose back edge
 * carries the step behind's top corner, so no vertex sits partway along an edge for the warp to open. */
function flight(m, f, col, scale = 1) {
  const n = f.steps, dir = Math.sign(f.a1 - f.a0), run = Math.abs(f.a1 - f.a0) - f.landing
  const P = (u, y, c) => (f.axis === 'x' ? [u * scale, y * scale, c * scale] : [c * scale, y * scale, u * scale])
  const along = f.axis === 'x' ? [dir, 0, 0] : [0, 0, dir], across = f.axis === 'x' ? [0, 0, 1] : [1, 0, 0], cs = [[f.c0, Math.sign(f.c0 - f.c1)], [f.c1, Math.sign(f.c1 - f.c0)]]
  let yp = -1
  for (let i = 0; i < n; i++) {
    const u0 = f.a0 + dir * run * i / n, u1 = i === n - 1 ? f.a1 : f.a0 + dir * run * (i + 1) / n
    // The landing stops just short of the cap it meets: the warp bends two tessellations of one plane apart by a few cm.
    const y = i === n - 1 ? f.rise - 0.08 : f.rise * (i + 1) / n
    m.quad(P(u0, yp, f.c0), P(u0, yp, f.c1), P(u0, y, f.c1), P(u0, y, f.c0), col, along.map((v) => -v))
    m.quad(P(u0, y, f.c0), P(u1, y, f.c0), P(u1, y, f.c1), P(u0, y, f.c1), col, [0, 1, 0])
    for (const [c, sg] of cs) {
      const h = across.map((v) => v * sg)
      if (yp > -1) m.face([P(u0, -1, c), P(u1, -1, c), P(u0, yp, c)], h, col)
      m.face([P(u0, yp, c), P(u1, -1, c), P(u1, y, c)], h, col)
      m.face([P(u0, yp, c), P(u1, y, c), P(u0, y, c)], h, col)
    }
    yp = y
  }
  m.quad(P(f.a1, -1, f.c0), P(f.a1, -1, f.c1), P(f.a1, yp, f.c1), P(f.a1, yp, f.c0), col, along)
}

/** Door leaves `hw` either side of `base` (its foot's middle) and `h` tall, facing horizontal n: a door's one, or a gate's pair
 * under an arch, its spandrels up to `h` filled in stone tinted `col`. */
export function leaves(m, base, n, hw, h, gate, col) {
  // The viewer's right, looking at the face.
  const r = [n[2], 0, -n[0]], P = (u, y) => [base[0] + r[0] * u, base[1] + y, base[2] + r[2] * u]
  if (!gate) return m.with(DOOR_SLOT, () => m.quad(P(-hw, 0), P(hw, 0), P(hw, h), P(-hw, h), LEAF, n, [[0, 0], [1, 0], [1, 1], [0, 1]]))
  const y0 = h * (1 - GATE_ARCH), arc = Array.from({ length: 9 }, (_, i) => [hw * Math.cos(i * Math.PI / 8), y0 + h * GATE_ARCH * Math.sin(i * Math.PI / 8)])
  const UV = ([u, y]) => [(u + hw) / (2 * hw), y / h], mid = [0, y0 / 2]
  const ring = [[-hw, 0], [hw, 0], ...arc]
  m.with(GATE_SLOT, () => ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; m.face([P(...mid), P(...p), P(...q)], n, LEAF, [UV(mid), UV(p), UV(q)]) }))
  for (let i = 0; i < 8; i++) { const c = i < 4 ? [hw, h] : [-hw, h]; m.face([P(...c), P(...arc[i]), P(...arc[i + 1])], n, col) }
}

/** A door as its leaves with a stone frame, bars over them when barred. A ground door stands proud of the root crown as a portal,
 * or the flare would bury it. */
function doorway(m, d, col) {
  const depth = doorDepth(d), o = d.side * depth, hw = d.w / 2
  const along = (u0, u1, y0, y1, t0, t1, bottom) => (d.axis === 'x' ? m.box(d.x + t0, y0, d.z + u0, d.x + t1, y1, d.z + u1, col, bottom) : m.box(d.x + u0, y0, d.z + t0, d.x + u1, y1, d.z + t1, col, bottom))
  const n = d.axis === 'x' ? [d.side, 0, 0] : [0, 0, d.side]
  leaves(m, d.axis === 'x' ? [d.x + o, d.y, d.z] : [d.x, d.y, d.z + o], n, hw, d.h, d.look === 'gate', col)
  const t0 = Math.min(-d.side * 0.1, d.side * (depth + 0.13)), t1 = Math.max(-d.side * 0.1, d.side * (depth + 0.13))
  // Jambs and lintel are each closed, so the seam where the lintel rests on them can open under the warp without showing through.
  along(-hw - 0.25, -hw, d.y, d.y + d.h, t0, t1)
  along(hw, hw + 0.25, d.y, d.y + d.h, t0, t1)
  along(-hw - 0.25, hw + 0.25, d.y + d.h, d.y + d.h + 0.3, t0, t1, true)
  if (d.look === 'barred' && m.full) for (const u of [-0.35, 0, 0.35]) along(u - 0.04, u + 0.04, d.y, d.y + d.h, o, o + d.side * 0.08)
}

/** A deck on a stone arch springing from the two faces it joins, a door's height over the walk or roof it crosses (`clear`) so it
 * never hangs before a door onto that walk. The ends run 0.3 m into the masonry, so no end face lies in a wall's plane. Sides,
 * rails and deck share the arch's stations: the warp moves each vertex on its own, so a long face over many short ones cracks. */
function bridge(m, b, col) {
  const A0 = Math.min(b.a0, b.a1), A1 = Math.max(b.a0, b.a1), mid = (A0 + A1) / 2, half = (A1 - A0) / 2
  const rise = Math.min(half * 0.75, 2.4, b.y - 0.6 - b.clear - 2.5), spring = b.y - 0.6 - rise, W = 1.1
  const us = [A0 - 0.3], ys = [spring]
  for (let i = 0; i <= 10; i++) { const t = i / 5 - 1; us.push(mid + t * half); ys.push(spring + rise * Math.sqrt(1 - t * t)) }
  us.push(A1 + 0.3); ys.push(spring)
  const P = (u, c, y) => (b.axis === 'x' ? [u, y, c] : [c, y, u]), across = b.axis === 'x' ? [0, 0, 1] : [1, 0, 0], ry = b.y + 0.9
  for (let i = 0; i + 1 < us.length; i++) {
    const [u0, u1, y0, y1] = [us[i], us[i + 1], ys[i], ys[i + 1]]
    for (const s of [-1, 1]) {
      const o = b.c + s * W, r = b.c + s * 0.8, n = across.map((v) => v * s)
      m.quad(P(u0, o, y0), P(u1, o, y1), P(u1, o, ry), P(u0, o, ry), col, n)
      m.quad(P(u0, r, b.y), P(u1, r, b.y), P(u1, r, ry), P(u0, r, ry), col, n.map((v) => -v))
      m.quad(P(u0, r, ry), P(u1, r, ry), P(u1, o, ry), P(u0, o, ry), col, [0, 1, 0])
    }
    m.quad(P(u0, b.c - 0.8, b.y), P(u1, b.c - 0.8, b.y), P(u1, b.c + 0.8, b.y), P(u0, b.c + 0.8, b.y), col, [0, 1, 0])
    // The soffit faces the arch's centre; the flat ends inside the masonry face down.
    const n = i === 0 || i === us.length - 2 ? [0, -1, 0] : sub(P(mid, b.c, spring), P((u0 + u1) / 2, b.c, (y0 + y1) / 2))
    m.quad(P(u0, b.c - W, y0), P(u1, b.c - W, y1), P(u1, b.c + W, y1), P(u0, b.c + W, y0), col, n)
  }
}

/** A flagstone ramp falling 30 deg out of a ground door, long enough to dive into a hillside: a cambered top with bevelled edges,
 * widening and jittered station by station, its sides skirted below its foot. */
function ramp(m, d) {
  const s = d.side, flat = ROOT + 0.4, run = 11, slope = Math.tan(Math.PI / 6), deep = 0.05 - run * slope - 0.5, J = (a) => (m.rng() - 0.5) * a
  const P = (t, u, y) => (d.axis === 'x' ? [d.x + s * t, y, d.z + u] : [d.x + u, y, d.z + s * t])
  const out = d.axis === 'x' ? [s, 0, 0] : [0, 0, s], side = d.axis === 'x' ? [0, 0, 1] : [1, 0, 0]
  const ts = [-0.3, flat]
  for (let k = 1; k <= 8; k++) ts.push(flat + run * k / 8 + (k < 8 ? J(0.5) : 0))
  // Across each station: bevel foot, edge, crown, edge, bevel foot; the first station stays square inside the door.
  const rows = ts.map((t, k) => {
    const y = 0.05 - Math.max(0, t - flat) * slope + (k > 1 ? J(0.08) : 0), hw = d.w / 2 + 0.3 + Math.max(0, t - flat) / run * 0.9
    const e = k ? 0.3 + J(0.12) : 0.3, a = k ? J(0.15) : 0, b = k ? J(0.15) : 0
    return [[-hw - e + a, y - 0.3], [-hw + a, y], [J(0.2), y + 0.05], [hw + b, y], [hw + e + b, y - 0.3]].map(([u, yy]) => P(t, u, yy))
  })
  const down = (p) => [p[0], deep, p[2]], up = (k) => [side[0] * k, 1, side[2] * k], hint = [up(-1), up(0), up(0), up(1)]
  for (let k = 0; k + 1 < rows.length; k++) {
    const A = rows[k], B = rows[k + 1]
    for (let i = 0; i < 4; i++) m.quad(A[i], B[i], B[i + 1], A[i + 1], FLAG, hint[i])
    m.quad(A[0], B[0], down(B[0]), down(A[0]), FLAG, side.map((v) => -v))
    m.quad(A[4], B[4], down(B[4]), down(A[4]), FLAG, side)
  }
  const E = rows.at(-1)
  for (let i = 0; i < 4; i++) m.quad(E[i], E[i + 1], down(E[i + 1]), down(E[i]), FLAG, out)
}

/** The court's flagstone floor, solid so no terrain need show under it, and a ramp out of every door the entry uses. Unwarped, so
 * both stay true. The floor runs COURT_RUN into the ring's cells, under the walls' court faces (0.8 m in,
 * then flared and warped) but short of their outer faces. */
export const COURT_RUN = 1.6
export function courtGeometry(lay, glow = null) {
  const m = new Mesher(lay.seed, null, true, glow)
  m.slot = COBBLE_SLOT
  m.box(lay.X(0) - COURT_RUN, -1, lay.Z(0) - COURT_RUN, lay.X(lay.cw) + COURT_RUN, 0.05, lay.Z(lay.cd) + COURT_RUN, FLAG)
  for (const e of lay.edges) if (e.a.kind === 'entry') ramp(m, e.doors[0])
  return m.arrays()
}

/** `warp: false` builds the straight shell, which the gate scans for coplanar overlaps (the warp moves coincident faces together).
 * `full: false` is the mid-distance tier: no merlons, arrow slits, door bars or props. `glow` (glow.js courtGlow) bakes the flames' light. */
export function exteriorGeometry(lay, { warp = true, full = true, glow = null } = {}) {
  const m = new Mesher(lay.seed, warp ? warpOf(lay.seed, 1) : null, full, glow)
  lay.sections.forEach((s, i) => {
    const rng = mulberry32(lay.seed * 131 + i)
    if (s.kind === 'wall') wallShell(m, lay, s, rng)
    else sectionShell(m, lay, s, rng)
  })
  for (const e of lay.edges) {
    const seen = e.a.out || e.b.out || e.kind === 'bridge'
    if (seen) for (const d of e.doors) doorway(m, d, m.tint(BAND))
    if (e.flight) flight(m, e.flight, m.tint(STONE.wall))
    if (e.bridge) bridge(m, e.bridge, m.tint(STONE.wall))
    m.with(WOOD_SLOT, () => {
      if (!e.ladder) return
      // The roof hatch: the trap door the ladder's inside shows (planks in a frame, two iron straps, a ring), turned to the ladder the same way.
      const { x, z, k, ux, uz } = e.ladder, r = LADDER.lid, y = (k + 1) * H, i = r - 0.04
      const bar = (u0, u1, w0, w1, y0, y1, col) => {
        const q = [[u0, w0], [u1, w0], [u1, w1], [u0, w1]].map(([u, w]) => [x - u * uz - w * ux, z + u * ux - w * uz])
        m.hexa(q.map(([a, b]) => [a, y0, b]).concat(q.map(([a, b]) => [a, y1, b])), col)
      }
      bar(-r, r, -r, r, y, y + 0.17, m.tint(DARKWOOD))
      bar(-i, i, -i, i, y + 0.17, y + 0.2, PLANK)
      for (const w of [-0.5, 0.5]) bar(-i, i, w * i - 0.03, w * i + 0.03, y + 0.2, y + 0.215, IRON)
      bar(-0.05, 0.05, -0.07, -0.04, y + 0.2, y + 0.23, IRON)
    }, true)
  }
  // The summit chest, open: its lid stands up behind it.
  const [sx, sy, sz] = lay.nodes.find((n) => n.kind === 'summit').pos
  m.with(WOOD_SLOT, () => {
    m.box(sx - 0.5, sy - 0.4, sz - 0.3, sx + 0.5, sy + 0.2, sz + 0.3, PLANK)
    m.box(sx - 0.52, sy + 0.2, sz - 0.36, sx + 0.52, sy + 0.8, sz - 0.28, DARKWOOD)
    m.box(sx - 0.53, sy + 0.05, sz - 0.31, sx + 0.53, sy + 0.12, sz + 0.31, GOLD)
  }, true)
  if (full) for (const o of [...courtProps(lay), ...roofProps(lay)]) prop(m, o)
  return m.arrays()
}

// Prop colours multiply the plank or stone texture; cloth and straw ride the planks.
const PLANK = rgb(0xe6d6bf), DARKWOOD = rgb(0x9c8068), LADDER_WOOD = rgb(0xd9bf98), CLOTH = rgb(0xd9cfb8), STRAW = rgb(0xf2d98a), RED = rgb(0xa8342c), IRON = rgb(0x4a4744), EMBER = rgb(0xff9a3c), ROPE = rgb(0xe0c890)
const BLUE = rgb(0x3a5a9a), GREEN = rgb(0x4f7a3a), CLAY = rgb(0xb06a40), BREAD = rgb(0xd2a060), SAND = rgb(0xd8c49a), WATER = rgb(0x3d6a78), PARCH = rgb(0xead9a8), PEWTER = rgb(0x9a9894)
const COAL = rgb(0x3a3634), BONE = rgb(0xe8e0c8), HAM = rgb(0xa05040), CROPS = [GREEN, rgb(0xd87a30), rgb(0xd8c8d0), rgb(0xa88a5a)]
// Book cloth, render/interior.js BINDINGS as linear colours.
const BOOKS = [0x411618, 0x4a2120, 0x182339, 0x141929, 0x372315, 0x423224, 0x172b1a, 0x4c381a].map(rgb)
// Wall hangings and anything else picked by where it stands, so it is the same in every build.
const DYES = [RED, BLUE, GREEN]
const dye = (o) => DYES[Math.abs(Math.floor(o.x * 7.3 + o.z * 13.1)) % 3]
// Kinds hung high on a wall or from the ceiling, left out of a storey's waist-high cut.
const HIGH = new Set(['chandelier', 'banner', 'tapestry', 'herbs', 'sconce', 'shields', 'hams', 'chains'])

/** A furnish.js prop record drawn from primitives in its own frame: u along its width, v along its depth (its back at -d/2),
 * y up from its floor. Everything is planks but the well's stone. */
export const BED_TOP = 0.55
/** The house bed (render/house-mesher.js bedMesh) in prop o's place, its headboard at -v, drawn flat into m's slots and light. */
function houseBed(m, o, posts) {
  const M = { grain: new HouseMesher(), linen: new HouseMesher() }, rng = mulberry32(Math.abs(Math.floor(o.x * 61.3 + o.z * 89.9)) + 1)
  const col = { wood: m.tint(DARKWOOD), mattress: m.tint(CLOTH.map((v) => v * 0.8), 0.05), blanket: m.tint(dye(o), 0.08), linen: m.tint(CLOTH, 0.05) }
  bedMesh(M, kit(rng), frame(o.x, o.y, o.z, o.yaw + Math.PI), { wid: o.w, len: o.d, top: BED_TOP, posts, pillows: o.w > 1.2 ? 2 : 1, coarse: true }, col)
  for (const [H, slot] of [[M.grain, WOOD_SLOT], [M.linen, CLOTH_SLOT]]) m.with(slot, () => {
    const P = (i) => [H.pos[i * 3], H.pos[i * 3 + 1], H.pos[i * 3 + 2]], N = (i) => [H.nrm[i * 3], H.nrm[i * 3 + 1], H.nrm[i * 3 + 2]]
    for (let t = 0; t < H.idx.length; t += 3) {
      const [a, b, c] = [H.idx[t], H.idx[t + 1], H.idx[t + 2]]
      m.face([P(a), P(b), P(c)], [0, 1, 2].map((k) => N(a)[k] + N(b)[k] + N(c)[k]), [H.tint[a * 3], H.tint[a * 3 + 1], H.tint[a * 3 + 2]])
    }
  })
}

export function prop(m, o) {
  const c = Math.cos(o.yaw), s = Math.sin(o.yaw)
  let W = (u, y, v) => [o.x + u * c + v * s, o.y + y, o.z - u * s + v * c]
  // Only what hangs overhead (`under`) draws its bottom.
  const blk = (u0, y0, v0, u1, y1, v1, col, under = false) => m.hexa([W(u0, y0, v0), W(u1, y0, v0), W(u1, y0, v1), W(u0, y0, v1), W(u0, y1, v0), W(u1, y1, v0), W(u1, y1, v1), W(u0, y1, v1)], col, !under)
  // An n-gon prism of radius r: its sides and the cap at `y1`. Upright about (u, v), or a log lying along u with its axis at (y, v).
  const ring = (P, n, col, cap, out) => {
    for (let i = 0; i < n; i++) m.quad(P(i, 0), P(i + 1, 0), P(i + 1, 1), P(i, 1), col, out(i + 0.5))
    for (let i = 1; i < n - 1; i++) m.face([P(0, 1), P(i, 1), P(i + 1, 1)], cap, col)
  }
  const prism = (u, v, y0, y1, r, n, col) => {
    const ang = (i) => i * Math.PI * 2 / n
    ring((i, t) => W(u + Math.cos(ang(i)) * r, t ? y1 : y0, v + Math.sin(ang(i)) * r), n, col, [0, 1, 0], (i) => [Math.cos(ang(i)) * c + Math.sin(ang(i)) * s, 0, -Math.cos(ang(i)) * s + Math.sin(ang(i)) * c])
  }
  const log = (u0, u1, y, v, r, col) => {
    const ang = (i) => i * Math.PI / 3, P = (i, t) => W(t ? u1 : u0, y + Math.cos(ang(i)) * r, v + Math.sin(ang(i)) * r)
    ring(P, 6, col, [c, 0, -s], (i) => [Math.sin(ang(i)) * s, Math.cos(ang(i)), Math.sin(ang(i)) * c])
    for (let i = 1; i < 5; i++) m.face([P(0, 0), P(i, 0), P(i + 1, 0)], [-c, 0, s], col)
  }
  // A disc of radius r facing +v, about (u, y), from v0 to v1, both faces drawn.
  const drum = (u, y, v0, v1, r, n, col) => {
    const ang = (i) => i * Math.PI * 2 / n, P = (i, t) => W(u + Math.cos(ang(i)) * r, y + Math.sin(ang(i)) * r, t ? v1 : v0)
    ring(P, n, col, [s, 0, c], (i) => [Math.cos(ang(i)) * c, Math.sin(ang(i)), -Math.cos(ang(i)) * s])
    for (let i = 1; i < n - 1; i++) m.face([P(0, 0), P(i, 0), P(i + 1, 0)], [-s, 0, -c], col)
  }
  // The one barrel: `len` long, bulging from 0.85 r at its heads to r, in 4 bands of 9 staves under two iron hoops. Standing on
  // (u, y, v), or lying with its belly on y and its axis along 'u' or 'v'.
  const barrel = (u, y, v, len, r, lying = null, col = wood, hoops = true) => {
    const N = 9, rad = (t) => r * (0.85 + 0.15 * (1 - (2 * t - 1) ** 2))
    const at = (t, i, rr = rad(t)) => {
      const a = t * len, p = Math.cos((i / N) * Math.PI * 2) * rr, q = Math.sin((i / N) * Math.PI * 2) * rr
      return lying === 'u' ? W(u - len / 2 + a, y + r + p, v + q) : lying === 'v' ? W(u + q, y + r + p, v - len / 2 + a) : W(u + p, y + a, v + q)
    }
    const band = (t0, t1, cl, out = 0) => {
      for (let i = 0; i < N; i++) {
        const q = [at(t0, i, rad(t0) + out), at(t0, i + 1, rad(t0) + out), at(t1, i + 1, rad(t1) + out), at(t1, i, rad(t1) + out)]
        m.quad(...q, cl, sub(at((t0 + t1) / 2, i + 0.5), at((t0 + t1) / 2, 0, 0)))
      }
    }
    for (let k = 0; k < 4; k++) band(k / 4, (k + 1) / 4, col)
    if (hoops) for (const t of [0.12, 0.82]) band(t, t + 0.06, IRON, 0.012)
    // A barrel lying along v has its back to the wall, so only its front end is capped.
    for (const t of lying === 'u' ? [0, 1] : [1]) for (let i = 1; i < N - 1; i++) m.face([at(t, 0), at(t, i), at(t, i + 1)], sub(at(t, 0, 0), at(1 - t, 0, 0)), col)
  }
  // Barrels stacked in rows of `n` and n - 1, each upper one in the saddle of two below: lying along v, or standing.
  const stack = (n, lying) => {
    const r = 0.33, len = 0.9, pitch = lying ? 2 * r + 0.01 : 2 * r + 0.02
    for (let row = 0; row < 2; row++) for (let i = 0; i < n - row; i++) {
      const u = (i - (n - row - 1) / 2) * pitch
      barrel(u, lying ? row * pitch * Math.sin(Math.PI / 3) : row * len, 0, len, r, lying ? 'v' : null, m.tint(PLANK, 0.16))
    }
  }
  const legs = (hw, hd, h, t, col) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) blk(a * hw - t, 0, b * hd - t, a * hw + t, h, b * hd + t, col) }
  const w = o.w / 2, d = o.d / 2, wood = m.tint(PLANK, 0.16), stone = m.tint(STONE.wall, 0.1)
  const masonry = (fn) => m.with(STONE_SLOT, fn)
  m.with(WOOD_SLOT, () => {
    switch (o.kind) {
      case 'barrel': barrel(0, 0, 0, 0.9, 0.33); break
      case 'stack3': stack(2, true); break
      case 'stack5': stack(3, true); break
      case 'stand3': stack(2, false); break
      case 'stand5': stack(3, false); break
      case 'crate': blk(-w, 0, -d, w, 0.8, d, wood); blk(-w - 0.02, 0.36, -d - 0.02, w + 0.02, 0.44, d + 0.02, DARKWOOD); break
      case 'sacks': for (const u of [-0.22, 0.22]) blk(u - 0.2, 0, -d, u + 0.2, 0.55, d, m.tint(CLOTH, 0.12)); blk(-0.2, 0.55, -0.25, 0.2, 0.9, 0.25, m.tint(CLOTH, 0.12)); break
      case 'bench': blk(-w, 0.4, -d, w, 0.47, d, wood); for (const u of [-w + 0.15, w - 0.15]) blk(u - 0.05, 0, -d + 0.05, u + 0.05, 0.4, d - 0.05, DARKWOOD); break
      case 'table': case 'longtable': blk(-w, 0.74, -d, w, 0.82, d, wood); legs(w - 0.12, d - 0.12, 0.74, 0.05, DARKWOOD); break
      case 'stool': blk(-w, 0.42, -d, w, 0.47, d, wood); blk(-0.05, 0, -0.05, 0.05, 0.42, 0.05, DARKWOOD); break
      case 'bed': houseBed(m, o, false); break
      case 'chest': blk(-w, 0, -d, w, 0.5, d, wood); blk(-w - 0.02, 0.5, -d - 0.02, w + 0.02, 0.6, d + 0.02, DARKWOOD); blk(-0.08, 0.32, d, 0.08, 0.5, d + 0.03, GOLD); break
      case 'rack':
        for (const u of [-w + 0.05, w - 0.05]) blk(u - 0.05, 0, -0.05, u + 0.05, 1.6, 0.05, DARKWOOD)
        for (const y of [0.3, 1.3]) blk(-w, y, -0.04, w, y + 0.06, 0.04, DARKWOOD)
        for (let u = -w + 0.25; u < w - 0.2; u += 0.22) blk(u - 0.02, 0.05, 0.06, u + 0.02, 1.9, 0.1, wood)
        break
      case 'shelf': {
        // The town bookcase (render/town-interior.js bookcase): five boards, rows of books spines out, a gap now and then, the last
        // one in a row leaning. Seeded by where it stands, so the storey and its cut twin draw the same books.
        const T = 1.8, rng = mulberry32(Math.abs(Math.floor(o.x * 97.1 + o.z * 131.7)) + 1)
        for (const u of [-w, w - 0.05]) blk(u, 0, -d, u + 0.05, T - 0.05, d, DARKWOOD)
        blk(-w + 0.05, 0, -d, w - 0.05, T - 0.05, -d + 0.03, DARKWOOD)
        blk(-w - 0.04, T - 0.05, -d, w + 0.04, T, d + 0.03, DARKWOOD)
        for (let i = 0; i < 5; i++) {
          const y = 0.06 + (i * (T - 0.15)) / 5
          blk(-w + 0.05, y, -d + 0.03, w - 0.05, y + 0.03, d, wood)
          if (i === 0 && rng() < 0.5) continue
          const row = [], y0 = y + 0.03, v1 = d - 0.02
          for (let u = -w + 0.07; u < w - 0.1;) {
            const t = 0.04 + rng() * 0.05, h = 0.19 + rng() * 0.08, deep = 0.2 + rng() * 0.06
            if (u + t > w - 0.07) break
            if (rng() < 0.08) { u += t * 2; row.push(null); continue }
            const lean = u + t > w - 0.16 && rng() < 0.4 ? h * 0.25 : 0
            row.push({ u, t, h, v0: v1 - deep, lean, col: BOOKS[Math.floor(rng() * BOOKS.length)].map((x) => x * (0.85 + rng() * 0.3)) })
            u += t + 0.002 + lean * 1.2
          }
          // An upright book draws its spine, top, and only the parts of its sides that stand above its neighbours.
          m.with(CLOTH_SLOT, () => row.forEach((b, i) => {
            if (!b) return
            const { u, t, h, v0, lean, col } = b, top = y0 + h
            if (lean) return m.hexa([W(u, y0, v0), W(u + t, y0, v0), W(u + t, y0, v1), W(u, y0, v1), W(u + lean, top, v0), W(u + t + lean, top, v0), W(u + t + lean, top, v1), W(u + lean, top, v1)], col, true)
            m.quad(W(u, y0, v1), W(u + t, y0, v1), W(u + t, top, v1), W(u, top, v1), col, [0, 0, 1])
            m.quad(W(u, top, v0), W(u + t, top, v0), W(u + t, top, v1), W(u, top, v1), col, [0, 1, 0])
            for (const [n, x, s] of [[row[i - 1], u, -1], [row[i + 1], u + t, 1]]) {
              const low = y0 + (n && !n.lean ? Math.min(n.h, h) : 0)
              if (low < top) m.quad(W(x, low, v0), W(x, low, v1), W(x, top, v1), W(x, top, v0), col, [s, 0, 0])
            }
          }))
        }
        break
      }
      case 'hay':
        // Three bales, each its own size so no two faces share a plane.
        m.with(THATCH_SLOT, () => {
          blk(-w, 0, -d, -0.03, 0.4, d - 0.02, m.tint(STRAW, 0.12)); blk(0.02, 0, -d + 0.02, w, 0.41, d, m.tint(STRAW, 0.12))
          blk(-0.42, 0.4, -d + 0.04, 0.5, 0.8, d - 0.03, m.tint(STRAW, 0.12))
        })
        break
      case 'cart':
        blk(-w, 0.55, -d, w, 0.65, d, wood)
        for (const u of [-w, w - 0.06]) blk(u, 0.65, -d, u + 0.06, 1.0, d, wood)
        blk(-0.04, 0.45, d, 0.04, 0.55, d + 1.2, DARKWOOD)
        for (const u of [-w - 0.08, w + 0.02]) log(u, u + 0.06, 0.45, 0.2, 0.45, DARKWOOD)
        break
      case 'well':
        m.with(STONE_SLOT, () => prism(0, 0, 0, 0.8, 0.8, 10, m.tint(STONE.wall)))
        prism(0, 0, 0.6, 0.62, 0.62, 10, DARK)
        for (const u of [-0.72, 0.66]) blk(u, 0.8, -0.06, u + 0.06, 2.2, 0.06, DARKWOOD)
        blk(-0.8, 2.2, -0.08, 0.8, 2.3, 0.08, DARKWOOD)
        prism(0, 0, 1.5, 1.8, 0.1, 6, ROPE)
        break
      case 'dummy': blk(-0.05, 0, -0.05, 0.05, 1.6, 0.05, DARKWOOD); blk(-0.45, 1.25, -0.04, 0.45, 1.32, 0.04, DARKWOOD); blk(-0.2, 0.8, -0.15, 0.2, 1.45, 0.15, m.tint(STRAW, 0.1)); blk(-0.12, 1.45, -0.12, 0.12, 1.7, 0.12, m.tint(CLOTH, 0.1)); break
      case 'throne':
        blk(-w, 0, -d, w, 0.5, d, DARKWOOD); blk(-w, 0.5, -d, w, 1.7, -d + 0.12, DARKWOOD)
        for (const u of [-w, w - 0.1]) blk(u, 0.5, -d, u + 0.1, 0.8, d, DARKWOOD)
        blk(-w + 0.08, 0.5, -d + 0.12, w - 0.08, 0.56, d - 0.05, RED); blk(-w - 0.02, 1.62, -d - 0.02, w + 0.02, 1.76, -d + 0.14, GOLD)
        break
      case 'brazier': legs(0.2, 0.2, 0.7, 0.025, IRON); prism(0, 0, 0.7, 0.95, 0.3, 8, IRON); prism(0, 0, 0.95, 1.0, 0.24, 8, EMBER); break
      case 'torch':
        m.with(STONE_SLOT, () => prism(0, 0, 0, 0.18, 0.15, 6, m.tint(STONE.wall)))
        prism(0, 0, 0.18, 1.9, 0.04, 6, DARKWOOD); prism(0, 0, 1.9, 2.1, 0.11, 6, IRON); prism(0, 0, 2.06, 2.13, 0.08, 6, EMBER)
        break
      case 'banner': blk(-w, 3.3, -d, w, 3.36, d + 0.04, DARKWOOD); blk(-w + 0.08, 1.4, -d + 0.02, w - 0.08, 3.3, -d + 0.04, m.tint(RED, 0.1)); blk(-0.2, 2.2, -d + 0.035, 0.2, 2.6, -d + 0.05, GOLD); break
      case 'woodpile':
        // Each log's own length, so no two end caps share a plane.
        for (let row = 0; row < 2; row++) for (let i = 0; i < 3 - row; i++) {
          const j = (row * 3 + i) * 0.013
          log(-w + j, w - 0.04 + j, 0.12 + row * 0.19, -d + 0.14 + (i + row * 0.5) * 0.2, 0.11, m.tint(DARKWOOD, 0.2))
        }
        break
      case 'hearth':
        masonry(() => {
          blk(-w, 0, -d, w, 0.15, d, stone)
          for (const u of [-w, w - 0.35]) blk(u, 0.15, -d, u + 0.35, 1.3, d, stone)
          blk(-w - 0.1, 1.3, -d, w + 0.1, 1.5, d + 0.1, stone)
          blk(-w + 0.2, 1.5, -d, w - 0.2, 3.4, -d + 0.6, stone)
        })
        blk(-w + 0.35, 0.15, -d, w - 0.35, 1.3, -d + 0.12, DARK)
        blk(-0.45, 0.15, -0.25, 0.45, 0.19, 0.25, EMBER)
        for (const v of [-0.12, 0.12]) log(-0.5 + v, 0.5 + v, 0.26, v, 0.08, DARKWOOD)
        break
      case 'oven':
        masonry(() => { blk(-w, 0, -d, w, 0.9, d, stone); prism(0, -0.05, 0.9, 1.45, 0.55, 8, stone) })
        blk(-0.3, 0.25, d - 0.01, 0.3, 0.6, d + 0.02, DARK)
        break
      case 'cauldron':
        legs(0.26, 0.26, 0.55, 0.025, IRON)
        prism(0, 0, 0.2, 0.72, 0.33, 8, IRON); prism(0, 0, 0.72, 0.74, 0.28, 8, GREEN)
        log(-0.25, 0.25, 0.06, 0, 0.05, DARKWOOD)
        break
      case 'bunk':
        legs(w - 0.03, d - 0.03, 1.9, 0.04, DARKWOOD)
        for (const y of [0.25, 1.25]) {
          blk(-w, y, -d, w, y + 0.1, d, DARKWOOD, y > 1)
          blk(-w + 0.05, y + 0.1, -d + 0.05, w - 0.05, y + 0.25, d - 0.05, m.tint(CLOTH, 0.12))
          blk(-w + 0.15, y + 0.25, -d + 0.12, w - 0.15, y + 0.33, -d + 0.4, m.tint(CLOTH, 0.05))
        }
        break
      case 'shields':
        for (const [i, u] of [-0.52, 0, 0.52].entries()) {
          const col = DYES[(i + Math.abs(Math.floor(o.x))) % 3]
          blk(u - 0.22, 1.75, -d, u + 0.22, 2.1, -d + 0.06, col); blk(u - 0.15, 1.5, -d, u + 0.15, 1.75, -d + 0.06, col)
          blk(u - 0.06, 1.8, -d + 0.05, u + 0.06, 1.92, -d + 0.1, GOLD)
        }
        break
      case 'armour':
        blk(-0.25, 0, -0.2, 0.25, 0.06, 0.2, DARKWOOD); blk(-0.04, 0.06, -0.04, 0.04, 1.45, 0.04, DARKWOOD)
        blk(-0.2, 0.6, -0.12, 0.2, 0.9, 0.12, m.tint(CLOTH, 0.1)); blk(-0.22, 0.9, -0.13, 0.22, 1.5, 0.13, IRON)
        blk(-0.3, 1.4, -0.14, 0.3, 1.55, 0.14, IRON); blk(-0.12, 1.55, -0.12, 0.12, 1.85, 0.12, IRON)
        break
      case 'arrows':
        prism(0, 0, 0, 0.6, 0.22, 8, wood)
        for (let i = 0; i < 7; i++) {
          const a = i * 2.4, r = 0.05 + (i % 3) * 0.05, u = Math.cos(a) * r, v = Math.sin(a) * r, h = 1.0 + (i % 2) * 0.05
          blk(u - 0.01, 0.5, v - 0.01, u + 0.01, h, v + 0.01, PLANK); blk(u - 0.02, h, v - 0.02, u + 0.02, h + 0.1, v + 0.02, RED)
        }
        break
      case 'grind':
        legs(0.32, 0.15, 0.62, 0.03, DARKWOOD)
        masonry(() => drum(0, 0.75, -0.06, 0.06, 0.3, 10, stone))
        drum(0, 0.75, -0.3, -0.06, 0.03, 4, IRON); drum(0, 0.75, 0.06, 0.3, 0.03, 4, IRON)
        break
      case 'anvil':
        blk(-0.18, 0, -0.15, 0.18, 0.45, 0.15, DARKWOOD); blk(-0.12, 0.45, -0.08, 0.12, 0.6, 0.08, IRON)
        blk(-0.3, 0.6, -0.12, 0.28, 0.75, 0.12, IRON); blk(0.27, 0.64, -0.06, 0.38, 0.73, 0.06, IRON)
        break
      case 'dais': masonry(() => blk(-w, 0, -d, w, 0.3, d, stone)); blk(-w + 0.2, 0.3, -d + 0.2, w - 0.2, 0.32, d - 0.2, RED); break
      case 'carpet':
        blk(-w + 0.05, 0, -d + 0.02, w - 0.05, 0.03, d - 0.02, RED)
        for (const u of [-w, w - 0.12]) blk(u, 0, -d + 0.03, u + 0.12, 0.035, d - 0.03, GOLD)
        break
      case 'tapestry':
        blk(-w - 0.05, 3.4, -d - 0.05, w + 0.05, 3.46, -d + 0.06, DARKWOOD, true)
        blk(-w, 1.2, -d + 0.01, w, 3.4, -d + 0.04, m.tint(dye(o), 0.1), true)
        blk(-w + 0.1, 1.3, -d + 0.035, w - 0.1, 1.36, -d + 0.05, GOLD); blk(-0.3, 2.0, -d + 0.035, 0.3, 2.8, -d + 0.05, GOLD)
        break
      case 'chandelier':
        for (const v of [-0.46, 0.46]) blk(-0.5, 3.6, v - 0.04, 0.5, 3.66, v + 0.04, IRON, true)
        for (const u of [-0.46, 0.46]) blk(u - 0.04, 3.61, -0.44, u + 0.04, 3.65, 0.44, IRON, true)
        blk(-0.48, 3.62, -0.02, 0.48, 3.68, 0.02, IRON, true); blk(-0.02, 3.63, -0.48, 0.02, 3.69, 0.48, IRON, true)
        blk(-0.02, 3.69, -0.02, 0.02, H * V - 0.25, 0.02, IRON)
        for (const [u, v] of [[-0.45, -0.45], [0.45, -0.45], [0.45, 0.45], [-0.45, 0.45]]) prism(u, v, 3.66, 3.88, 0.03, 4, CLOTH)
        break
      case 'fourposter': houseBed(m, o, true); break
      case 'wardrobe':
        blk(-w, 0, -d, w, 1.95, d, DARKWOOD); blk(-w - 0.04, 1.92, -d + 0.01, w + 0.04, 2.0, d + 0.04, DARKWOOD)
        blk(-0.015, 0.1, d - 0.01, 0.015, 1.85, d + 0.015, IRON)
        for (const u of [-0.08, 0.05]) blk(u, 0.9, d - 0.01, u + 0.03, 1.1, d + 0.03, GOLD)
        break
      case 'desk':
        blk(-w, 0.72, -d, w, 0.8, d, wood); legs(w - 0.08, d - 0.08, 0.72, 0.04, DARKWOOD)
        blk(w - 0.45, 0.45, -d + 0.05, w - 0.05, 0.72, d - 0.05, DARKWOOD)
        break
      case 'rug': blk(-w, 0, -d, w, 0.02, d, m.tint(dye(o), 0.1)); blk(-w + 0.15, 0, -d + 0.15, w - 0.15, 0.025, d - 0.15, GOLD); blk(-w + 0.3, 0, -d + 0.3, w - 0.3, 0.03, d - 0.3, m.tint(dye(o), 0.2)); break
      case 'altar':
        masonry(() => blk(-w, 0, -d, w, 0.95, d, stone))
        blk(-w - 0.02, 0.95, -d - 0.02, w + 0.02, 1.0, d + 0.02, CLOTH); blk(-0.25, 0.55, d - 0.01, 0.25, 1.01, d + 0.03, RED)
        blk(-0.1, 1.0, -d + 0.1, 0.1, 1.3, -d + 0.16, GOLD)
        for (const u of [-0.55, 0.55]) prism(u, 0, 1.0, 1.28, 0.03, 4, CLOTH)
        break
      case 'maptable':
        blk(-w, 0.75, -d, w, 0.83, d, wood); legs(w - 0.12, d - 0.12, 0.75, 0.05, DARKWOOD)
        blk(-w + 0.2, 0.83, -d + 0.15, w - 0.2, 0.835, d - 0.15, PARCH)
        break
      case 'cot':
        blk(-w, 0.3, -d, w, 0.38, d, wood); legs(w - 0.05, d - 0.05, 0.3, 0.03, DARKWOOD)
        blk(-w + 0.04, 0.38, -d + 0.04, w - 0.04, 0.5, d - 0.04, m.tint(CLOTH, 0.12))
        break
      case 'workbench':
        blk(-w, 0.82, -d, w, 0.9, d, wood); legs(w - 0.08, d - 0.08, 0.82, 0.05, DARKWOOD)
        blk(-w + 0.1, 0.2, -d + 0.1, w - 0.1, 0.25, d - 0.1, DARKWOOD)
        blk(-w + 0.1, 0.9, -0.1, -w + 0.3, 1.05, 0.1, IRON); blk(0.1, 0.9, -0.25, 0.9, 0.95, 0.0, m.tint(PLANK, 0.1))
        break
      case 'bucket': prism(0, 0, 0, 0.4, 0.18, 8, wood); prism(0, 0, 0.28, 0.31, 0.19, 8, IRON); prism(0, 0, 0.4, 0.405, 0.15, 8, WATER); break
      case 'basket': prism(0, 0, 0, 0.35, 0.24, 8, m.tint(STRAW, 0.1)); prism(0, 0, 0.35, 0.45, 0.2, 6, BREAD); break
      case 'candles':
        prism(0, 0, 0, 0.05, 0.15, 6, IRON); blk(-0.02, 0.05, -0.02, 0.02, 1.2, 0.02, IRON)
        prism(0, 0, 1.2, 1.23, 0.08, 6, IRON); prism(0, 0, 1.23, 1.35, 0.03, 4, CLOTH)
        break
      case 'cask':
        for (const u of [-w + 0.2, w - 0.3]) blk(u, 0, -d + 0.05, u + 0.1, 0.2, d - 0.05, DARKWOOD)
        barrel(0, 0.08, 0, 2 * w - 0.1, 0.4, 'u')
        blk(w - 0.06, 0.4, -0.03, w + 0.04, 0.46, 0.03, DARKWOOD)
        break
      case 'herbs':
        blk(-w, 2.4, -d - 0.05, w, 2.45, -d + 0.06, DARKWOOD, true)
        for (let u = -w + 0.18; u < w - 0.1; u += 0.36) blk(u - 0.08, 1.95 + (u * 5 % 0.1), -d + 0.02, u + 0.08, 2.4, -d + 0.15, m.tint(GREEN, 0.3), true)
        break
      case 'sconce':
        blk(-0.04, 2.0, -d - 0.06, 0.04, 2.08, 0.06, IRON, true); prism(0, 0.08, 2.05, 2.2, 0.06, 6, IRON)
        blk(-0.025, 2.2, 0.055, 0.025, 2.3, 0.105, DARKWOOD)
        break
      case 'target': {
        // A straw boss standing at the record's back, leant back about its foot until its top is `o.lean` past it.
        const b = -d + 0.02, a = Math.asin(o.lean / 1.42), ca = Math.cos(a), sa = Math.sin(a), up = W
        W = (u, y, v) => up(u, y * ca + (v - b) * sa, b + (v - b) * ca - y * sa)
        m.with(THATCH_SLOT, () => drum(0, 0.72, b, b + 0.2, 0.7, 12, m.tint(STRAW, 0.1)))
        m.with(CLOTH_SLOT, () => { drum(0, 0.72, b + 0.2, b + 0.22, 0.5, 12, CLOTH); drum(0, 0.72, b + 0.22, b + 0.24, 0.32, 10, RED); drum(0, 0.72, b + 0.24, b + 0.26, 0.14, 8, GOLD) })
        W = up
        break
      }
      case 'pell': blk(-0.2, 0, -0.2, 0.2, 0.1, 0.2, DARKWOOD); prism(0, 0, 0.1, 1.6, 0.1, 6, DARKWOOD); prism(0, 0, 0.9, 1.1, 0.11, 6, ROPE); break
      case 'yard': blk(-w, 0, -d, w, 0.02, d, SAND); break
      case 'forge':
        masonry(() => {
          blk(-w, 0, -d, w, 0.8, d, stone)
          blk(-0.95, 0.8, -d, 0.25, 2.3, -d + 0.35, stone); blk(-0.65, 2.3, -d, -0.05, 3.8, -d + 0.3, stone)
        })
        blk(-0.75, 0.8, -0.55, 0.05, 0.84, 0.15, EMBER); blk(0.4, 0.8, -0.3, 0.95, 0.95, 0.3, DARKWOOD)
        break
      case 'trough':
        for (const u of [-w, w - 0.06]) blk(u, 0, -d, u + 0.06, 0.6, d, wood)
        for (const v of [-d, d - 0.06]) blk(-w + 0.06, 0, v, w - 0.06, 0.6, v + 0.06, wood)
        blk(-w + 0.06, 0, -d + 0.06, w - 0.06, 0.48, d - 0.06, WATER)
        break
      case 'block': prism(0, 0, 0, 0.5, 0.28, 8, DARKWOOD); blk(0.02, 0.45, -0.03, 0.07, 0.85, 0.03, m.tint(PLANK, 0.1)); blk(-0.04, 0.48, -0.12, 0.08, 0.56, 0.0, IRON); break
      case 'bowrack':
        for (const u of [-w + 0.01, w - 0.09]) blk(u, 0, -d, u + 0.08, 1.5, -d + 0.08, DARKWOOD)
        for (const y of [0.25, 1.2]) blk(-w + 0.09, y, -d, w - 0.09, y + 0.05, -d + 0.08, DARKWOOD)
        for (let u = -w + 0.3; u < w - 0.2; u += 0.3) blk(u - 0.015, 0.3, -d + 0.1, u + 0.015, 1.45, -d + 0.13, DARKWOOD)
        break
      case 'stones':
        masonry(() => {
          for (const [u, v, y0, y1, r, n] of [[-0.2, -0.15, 0, 0.3, 0.22, 6], [0.2, 0.05, 0, 0.25, 0.2, 5], [-0.05, 0.22, 0, 0.22, 0.18, 5], [0, 0, 0.25, 0.45, 0.17, 5]]) prism(u, v, y0, y1, r, n, m.tint(STONE.wall, 0.2))
        })
        break
      case 'jug': prism(0, 0, 0, 0.22, 0.08, 6, CLAY); prism(0, 0, 0.22, 0.28, 0.05, 6, CLAY); break
      case 'bowl': prism(0, 0, 0, 0.07, 0.12, 6, DARKWOOD); break
      case 'loaf': blk(-w, 0, -d, w, 0.1, d, BREAD); break
      case 'cup': prism(0, 0, 0, 0.1, 0.045, 5, PEWTER); break
      case 'candle': prism(0, 0, 0, 0.17, 0.025, 4, CLOTH); break
      case 'book': blk(-w, 0, -d, w, 0.05, d, dye(o)); break
      case 'chair': blk(-w, 0.42, -d, w, 0.47, d, wood); legs(w - 0.04, d - 0.04, 0.42, 0.025, DARKWOOD); blk(-w, 0.47, -d, w, 1.0, -d + 0.05, DARKWOOD); break
      case 'dresser':
        blk(-w, 0, -d, w, 0.95, d, DARKWOOD); blk(-w - 0.03, 0.95, -d, w + 0.03, 1.0, d + 0.03, wood)
        for (const y of [0.12, 0.4, 0.68]) { blk(-w + 0.06, y, d - 0.01, w - 0.06, y + 0.22, d + 0.02, wood); blk(-0.04, y + 0.09, d + 0.02, 0.04, y + 0.13, d + 0.04, GOLD) }
        break
      case 'grain':
        for (const u of [-0.42, 0, 0.42]) blk(u - 0.19, 0, -d + 0.02, u + 0.19, 0.32, d - 0.08, m.tint(CLOTH, 0.14))
        for (const u of [-0.21, 0.21]) blk(u - 0.18, 0.32, -d + 0.06, u + 0.18, 0.62, d - 0.14, m.tint(CLOTH, 0.14))
        blk(-0.3, 0, d - 0.07, 0.25, 0.04, d, SAND)
        break
      case 'veg': {
        const crop = CROPS[Math.abs(Math.floor(o.x * 5.1 + o.z * 3.7)) % 4]
        for (const u of [-w, w - 0.05]) blk(u, 0, -d, u + 0.05, 0.45, d, wood)
        for (const v of [-d, d - 0.05]) blk(-w + 0.05, 0, v, w - 0.05, 0.45, v + 0.05, wood)
        blk(-w + 0.05, 0, -d + 0.05, w - 0.05, 0.36, d - 0.05, m.tint(crop, 0.2))
        for (const [u, v] of [[-0.2, -0.13], [0.04, -0.15], [0.24, -0.1], [-0.12, 0.13], [0.15, 0.14]]) prism(u, v, 0.36, 0.45, 0.09, 5, m.tint(crop, 0.25))
        break
      }
      case 'kegs':
        for (const v of [-d + 0.1, d - 0.16]) blk(-w + 0.03, 0, v, w - 0.03, 0.06, v + 0.06, DARKWOOD)
        for (const [u, y] of [[-0.39, 0.06], [0, 0.06], [0.39, 0.06], [-0.195, 0.4], [0.195, 0.4]]) barrel(u, y, 0, 0.52, 0.19, 'v', m.tint(PLANK, 0.16), false)
        break
      case 'jars':
        for (const u of [-w, w - 0.06]) blk(u, 0, -d, u + 0.06, 0.6, d, DARKWOOD)
        for (const y of [0.05, 0.5]) blk(-w + 0.06, y, -d, w - 0.06, y + 0.04, d, wood)
        for (const [i, y] of [0.09, 0.54].entries()) for (let u = -w + 0.2; u < w - 0.15; u += 0.27) {
          const h = 0.18 + ((u * 13 + i * 7) % 1 + 1) % 1 * 0.12
          prism(u, 0, y, y + h, 0.09, 6, i ? PEWTER : CLAY); prism(u, 0, y + h, y + h + 0.04, 0.05, 6, i ? CLAY : DARKWOOD)
        }
        break
      case 'coal':
        blk(-w, 0, -d, w, 0.4, -d + 0.05, wood)
        for (const u of [-w, w - 0.05]) blk(u, 0, -d + 0.05, u + 0.05, 0.4, d, wood)
        blk(-w + 0.05, 0, -d + 0.05, w - 0.05, 0.24, d - 0.05, COAL)
        for (const [u, v, r] of [[-0.15, -0.1, 0.22], [0.18, 0.02, 0.18], [-0.02, 0.18, 0.15]]) prism(u, v, 0.24, 0.34, r, 5, m.tint(COAL, 0.3))
        break
      case 'hams':
        blk(-w, 2.4, -d - 0.05, w, 2.45, -d + 0.06, DARKWOOD, true)
        for (let u = -w + 0.2; u < w - 0.1; u += 0.4) {
          blk(u - 0.01, 2.25, -d + 0.07, u + 0.01, 2.4, -d + 0.09, ROPE, true)
          blk(u - 0.1, 1.9, -d + 0.02, u + 0.1, 2.25, -d + 0.16, m.tint(HAM, 0.2), true)
        }
        break
      case 'chains':
        blk(-w, 1.85, -d, w, 1.95, -d + 0.04, IRON, true)
        for (const u of [-0.3, 0.3]) {
          for (let i = 0; i < 5; i++) blk(u - 0.015 + (i % 2) * 0.01, 1.73 - 0.12 * i, -d + 0.02, u + 0.015 + (i % 2) * 0.01, 1.85 - 0.12 * i, -d + 0.06, IRON, true)
          blk(u - 0.06, 1.1, -d + 0.02, u + 0.06, 1.25, -d + 0.12, IRON, true)
        }
        break
      case 'straw': blk(-w, 0, -d, w, 0.07, d, m.tint(STRAW, 0.3)); blk(-w + 0.2, 0.07, -d + 0.15, w - 0.3, 0.14, d - 0.2, m.tint(STRAW, 0.3)); break
      case 'bones':
        for (const [u0, v0, u1, v1] of [[-0.4, -0.2, 0.05, -0.15], [-0.3, 0.05, -0.25, 0.28], [0.0, 0.1, 0.38, 0.15], [-0.1, -0.1, -0.05, 0.05]]) blk(u0, 0, v0, u1, 0.04, v1, m.tint(BONE, 0.15))
        prism(0.28, -0.12, 0, 0.13, 0.09, 6, BONE); blk(0.22, 0, -0.04, 0.34, 0.04, 0.02, m.tint(BONE, 0.2))
        break
      case 'wreck': {
        // A barrel stove in: its staves broken off at uneven heights, more lying by it.
        const ang = (i) => i * Math.PI / 4, r = 0.3, at = (i, y) => W(-0.12 + Math.cos(ang(i)) * r, y, Math.sin(ang(i)) * r)
        for (let i = 0; i < 8; i++) {
          const h = 0.2 + ((i * 0.37) % 0.5), a = ang(i + 0.5), n = [Math.cos(a) * c + Math.sin(a) * s, 0, -Math.cos(a) * s + Math.sin(a) * c]
          m.quad(at(i, 0), at(i + 1, 0), at(i + 1, h), at(i, h), wood, n); m.quad(at(i + 1, 0), at(i, 0), at(i, h), at(i + 1, h), wood, n.map((x) => -x))
        }
        prism(-0.12, 0, 0, 0.03, 0.29, 8, DARKWOOD)
        for (const [u, v] of [[0.25, -0.3], [0.32, 0.05]]) blk(u, 0, v, u + 0.08, 0.03, v + 0.55, wood)
        break
      }
      case 'cage':
        blk(-w, 0, -d, w, 0.05, d, IRON)
        for (let t = -w + 0.1; t < w - 0.05; t += 0.2) for (const [u, v] of [[t, -d + 0.03], [t + 0.1, d - 0.03], [-w + 0.03, t + 0.1], [w - 0.03, t]]) blk(u - 0.015, 0.05, v - 0.015, u + 0.015, 1.9, v + 0.015, IRON)
        for (const v of [-d, d - 0.05]) blk(-w, 1.9, v, w, 1.95, v + 0.05, IRON, true)
        for (const u of [-w, w - 0.05]) blk(u, 1.9, -d + 0.05, u + 0.05, 1.95, d - 0.05, IRON, true)
        break
      default: throw new Error(`castle prop: no mesh for '${o.kind}'`)
    }
  }, true)
}

/** Prop records (furnish.js) as one geometry: what the checks scan for each kind on its own. */
export function propGeometry(records, seed = 1) {
  const m = new Mesher(seed)
  for (const o of records) prop(m, o)
  return m.arrays()
}

/** Warp w blended bilinearly between its values at the corners of the slab square round (cx, cz): what stands in a well bends as
 * one piece, and its floor meets the slab round the square edge to edge. */
export function wellWarp(w, cx, cz) {
  const Q = SPIRAL.square
  return (x, y, z) => bilinear([w(cx - Q, y, cz - Q), w(cx + Q, y, cz - Q), w(cx + Q, y, cz + Q), w(cx - Q, y, cz + Q)], (x - cx + Q) / (2 * Q), (z - cz + Q) / (2 * Q))
}
/** Draws fn with m's warp swapped for its wellWarp round (cx, cz) within the slab square, so the drum bends with its floor while
 * what reaches out of the square (a tunnel's jambs) meets the walls under the full warp. */
function inWell(m, cx, cz, fn) {
  const w = m.warp, Q = SPIRAL.square + 1e-6
  if (w) { const ww = wellWarp(w, cx, cz); m.warp = (x, y, z) => (Math.abs(x - cx) <= Q && Math.abs(z - cz) <= Q ? ww : w)(x, y, z) }
  fn()
  m.warp = w
}

/** Shaft storey st (spiral.js shaftsOf): the drum's inner face, open at each doorway under its lintel, each doorway's tunnel out
 * through the stone, and a partition on each face onto the rest of the room. `low` stops them at the cut twin's waist height. */
export function shaftStorey(m, st, low) {
  const { x: cx, z: cz, y } = st, top = y + (low ? 1.4 : H * V - 0.3), r0 = SPIRAL.well, r1 = r0 + SPIRAL.wall, dy = Math.min(y + SPIRAL.door, top)
  const P = (a, r, yy) => [cx + Math.cos(a) * r, yy, cz + Math.sin(a) * r], at = (p, yy) => [p[0], yy, p[1]]
  const doorway = new Set(st.exits.flatMap((e) => [(e.o + 15) % 16, e.o])), wall = m.tint(INNER)
  inWell(m, cx, cz, () => {
    for (let j = 0; j < 16; j++) {
      const a = j * SEG, b = a + SEG, y0 = doorway.has(j) ? dy : y
      if (y0 < top) m.quad(P(a, r0, y0), P(b, r0, y0), P(b, r0, top), P(a, r0, top), wall, [-Math.cos(a + SEG / 2), 0, -Math.sin(a + SEG / 2)])
    }
    for (const e of st.exits) {
      const a = e.o * SEG, ht = Math.min(y + e.h, top)
      for (const [b, sg] of [[a - SEG, 1], [a + SEG, -1]]) m.quad(P(b, r0, y), P(b, r1, y), P(b, r1, dy), P(b, r0, dy), wall, [-Math.sin(b) * sg, 0, Math.cos(b) * sg])
      if (dy < top) for (const b of [a - SEG, a]) {
        m.quad(P(b, r0, dy), P(b + SEG, r0, dy), P(b + SEG, r1, dy), P(b, r1, dy), wall, [0, -1, 0])
        if (ht > dy) m.quad(P(b, r1, dy), P(b + SEG, r1, dy), P(b + SEG, r1, ht), P(b, r1, ht), wall, [Math.cos(b + SEG / 2), 0, Math.sin(b + SEG / 2)])
      }
      const [A, J1, J2, B] = e.quads[0], inward = (p, q, o) => { const n = [q[1] - p[1], p[0] - q[0]], s = Math.sign(n[0] * (o[0] - p[0]) + n[1] * (o[1] - p[1])), l = Math.hypot(...n); return [s * n[0] / l, 0, s * n[1] / l] }
      m.quad(at(A, y), at(J1, y), at(J1, ht), at(A, ht), wall, inward(A, J1, B))
      m.quad(at(B, y), at(J2, y), at(J2, ht), at(B, ht), wall, inward(B, J2, A))
      if (!low) m.quad(at(A, ht), at(J1, ht), at(J2, ht), at(B, ht), wall, [0, -1, 0])
    }
  })
  // A face onto the room's unsealed cells is a partition, running into the room's wall beside it or to the next partition.
  const { box, partition, room, roomH } = SHAFT
  for (let c = 0; c < 4; c++) if (st.open[c]) {
    const [nx, nz] = [Math.round(Math.cos(c * Math.PI / 2)), Math.round(Math.sin(c * Math.PI / 2))], reach = (q) => (st.same[q] ? box : box - 1.15)
    const piece = (w0, w1, y0) => {
      const [x0, z0] = [cx + nx * partition - nz * w0, cz + nz * partition + nx * w0], [x1, z1] = [cx + nx * box - nz * w1, cz + nz * box + nx * w1]
      if (w1 - w0 > 0.01 && y0 < top) m.box(x0, y0, z0, x1, top, z1, wall, y0 > y)
    }
    const w0 = -reach((c + 3) % 4), w1 = reach((c + 1) % 4)
    if (!st.exits.some((e) => e.c === c)) { piece(w0, w1, y); continue }
    piece(w0, -room, y); piece(room, w1, y)
    if (!low) piece(-room, room, y + roomH)
  }
}

/** A spiral flight about interior (cx, cz) from storey floor y, climbing from bearing a0 the way hand `hand` turns: its steps and
 * post; `last` when none climbs on from its landing. */
export function spiralSteps(m, cx, cz, y, a0, hand, last) {
  const SH = H * V, { well, post, steps, treads, cap } = SPIRAL, n = steps * treads, rise = SH / n, turn = hand * SEG / treads
  const P = (ang, rad, yy) => [cx + Math.cos(ang) * rad, yy, cz + Math.sin(ang) * rad]
  inWell(m, cx, cz, () => {
    for (let i = 0; i < n; i++) {
      const a = a0 + i * turn, b = a + turn, y0 = y + i * rise, y1 = y0 + rise
      const v = [P(a, post, y0), P(a, well, y0), P(b, well, y0), P(b, post, y0), P(a, post, y1), P(a, well, y1), P(b, well, y1), P(b, post, y1)]
      m.hexa(v, m.tint(STEP), false, [[3, 0, 4, 7], [1, 2, 6, 5]])
    }
    const col = m.tint(STEP), t = y + SH + (last ? cap - 0.45 : 0)
    m.box(cx - post, y, cz - post, cx + post, t, cz + post, col)
    if (last) {
      // A newel's cap and spike: a post ending flush with the landing's slab would flicker against it.
      const q = post + 0.06, c = [cx, t + 0.45, cz]
      m.box(cx - q, t, cz - q, cx + q, t + 0.1, cz + q, col)
      const B = [[-q, -q], [q, -q], [q, q], [-q, q]].map(([u, v]) => [cx + u, t + 0.1, cz + v])
      for (let i = 0; i < 4; i++) m.tri(B[i], B[(i + 1) % 4], c, col, [cx, t, cz])
    }
  })
}

/** The spur along the first edge of a helix's last hole (spiral.js shaftsOf `hole`), on the storey from floor y up to wallTop,
 * where the floor over the low steps would drop to the high ones. */
function spur(m, cx, cz, y, hole, wallTop) {
  const { well, wall: t } = SPIRAL
  inWell(m, cx, cz, () => {
    const b = hole.a0 + hole.hand * hole.lo * SEG, u = [Math.cos(b), Math.sin(b)], v = [hole.hand * Math.sin(b), -hole.hand * Math.cos(b)]
    const q = [[0, 0], [well + t, 0], [well + t, t], [0, t]].map(([r, s]) => [cx + u[0] * r + v[0] * s, cz + u[1] * r + v[1] * s])
    m.hexa(q.map((p) => at3(p, y)).concat(q.map((p) => at3(p, wallTop))), m.tint(INNER))
  })
}

/** The interior's warp. It bends walls across but leaves every height true, so floors stay level under the props and the walk. */
export function interiorWarp(lay) {
  const w = warpOf(lay.seed + 1, S * 0.6)
  return (x, y, z) => { const p = w(x, y, z); return [p[0], y, p[2]] }
}
/** Prop record o moved with the walls about it, so what stands against one stays against it. Props themselves are drawn straight. */
export const warpedProp = (warp, o) => { const [x, , z] = warp(o.x, o.y, o.z); return { ...o, x, z } }

/** How far along ray `n` from p triangle (a, b, c) lies (negative: behind p), or null if the ray misses it. */
export function rayHit(p, n, a, b, c) {
  const e1 = sub(b, a), e2 = sub(c, a), q = cross(n, e2), det = dot(e1, q)
  if (Math.abs(det) < 1e-12) return null
  const tv = sub(p, a), u = dot(tv, q) / det, r = cross(tv, e1), v = dot(n, r) / det
  return u < 0 || u > 1 || v < 0 || u + v > 1 ? null : dot(e2, r) / det
}
// A long wall's light cells lie on the flat between its warped corners, up to 20 cm off the warp at any one point, so what hangs
// on it takes no warp of its own: it is moved out along -n (toward the room) until each of points `pts` stands 2.5 cm proud of the
// stone drawn so far (flat positions `tris`). Stone more than 15 cm in front of the median is a jamb or corner facet beside the
// wall, which an edge may run into.
function seatOn(tris, pts, n) {
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])) - 0.6), hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])) + 0.6)
  const near = []
  for (let i = 0; i < tris.length; i += 9) {
    const t = [[tris[i], tris[i + 1], tris[i + 2]], [tris[i + 3], tris[i + 4], tris[i + 5]], [tris[i + 6], tris[i + 7], tris[i + 8]]]
    if ([0, 1, 2].every((j) => Math.max(t[0][j], t[1][j], t[2][j]) >= lo[j] && Math.min(t[0][j], t[1][j], t[2][j]) <= hi[j])) near.push(t)
  }
  const ts = pts.map((p) => Math.min(...near.map((tr) => { const h = rayHit(p, n, ...tr); return h !== null && h > -0.3 && h < 0.5 ? h : Infinity })))
    .filter((t) => t < Infinity).sort((a, b) => a - b)
  if (ts.length === 0) throw new Error(`castle: nothing to seat on behind ${pts[0].map((v) => v.toFixed(1))}`)
  const mid = ts[ts.length >> 1]
  return 0.025 - ts.find((t) => t > mid - 0.15)
}
const GRID = [0.02, 0.35, 0.65, 0.98].flatMap((s) => [0.02, 0.35, 0.65, 0.98].map((t) => [s, t]))
// Hangings seated flat on their wall, and the cloth each must keep proud: [u half-width less, y0, y1] at its back plane.
const SEATED = { tapestry: [0, 1.2, 3.4], banner: [0.08, 1.4, 3.3] }

/** One geometry per storey, so a cut can hide the storeys above it. Interior units are exterior metres times CASTLE.scale. */
export function interiorGeometries(lay) {
  const { X, Z } = lay
  const meshers = new Map(), warp = interiorWarp(lay), light = interiorLight(roomLights(lay)), flat = { at: light.at, split: () => 0 }, shafts = shaftsOf(lay)
  const at = (k) => { if (!meshers.has(k)) meshers.set(k, new Mesher(lay.seed * 31 + k, warp, true, k >= 0 ? light : flat)); return meshers.get(k) }
  const SH = H * V, WT = 0.3, INSET = 0.4
  lay.nodes.forEach((n, ni) => {
    if (n.kind !== 'room') return
    const y = n.k * SH
    for (const [m, low] of [[at(n.k), false], [at(-1 - n.k), true]]) {
      const rng = mulberry32(lay.seed * 977 + ni)
      const ex = [X(n.x0), Z(n.z0), X(n.x0 + n.w), Z(n.z0 + n.d)]
      const [ix0, iz0, ix1, iz1] = [(ex[0] + INSET) * S, (ex[1] + INSET) * S, (ex[2] - INSET) * S, (ex[3] - INSET) * S]
      const mine = lay.edges.filter((e) => e.a === n || e.b === n)
      // The shaft storeys this storey's slab is cut round: a hole where a flight arrives from below, whole under one that only
      // climbs from it.
      const sq = shafts.storeys.filter((st) => st.node === n).map((st) => ({ st, cx: st.x, cz: st.z, hole: st.hole }))
      const Q = SPIRAL.square, Rh = SPIRAL.well, floor = m.tint(FLOOR[n.sec.kind])
      // A grid on every square's sides, so each square meets whole edges of the slab cells round it.
      const xs = [...new Set([ix0, ix1, ...sq.flatMap((w) => [w.cx - Q, w.cx + Q])])].sort((p, q) => p - q)
      const zs = [...new Set([iz0, iz1, ...sq.flatMap((w) => [w.cz - Q, w.cz + Q])])].sort((p, q) => p - q)
      if (xs[0] < ix0 || xs[xs.length - 1] > ix1 || zs[0] < iz0 || zs[zs.length - 1] > iz1) throw new Error(`castle ${lay.seed}: a spiral's square leaves room ${n.id}'s slab`)
      for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
        const mx = (xs[i] + xs[i + 1]) / 2, mz = (zs[j] + zs[j + 1]) / 2
        if (!sq.some((w) => Math.abs(mx - w.cx) < Q && Math.abs(mz - w.cz) < Q)) m.box(xs[i], y - 0.3, zs[j], xs[i + 1], y, zs[j + 1], floor, true)
      }
      // Each square filled, top and under, but over a hole's segments, where its rim lines the hole: square corners fall on segment
      // bearings, so a filled segment is one triangle.
      for (const w of sq) inWell(m, w.cx, w.cz, () => {
        const { cx, cz, hole } = w, c = [cx, cz]
        const ring = (a, r) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r], toSquare = (a) => ring(a, Q / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))))
        const both = (q) => {
          for (const [yy, away] of [[y, y - 1], [y - 0.3, y + 1]]) {
            m.tri(at3(q[0], yy), at3(q[1], yy), at3(q[2], yy), floor, at3(q[0], away))
            if (q[3]) m.tri(at3(q[0], yy), at3(q[2], yy), at3(q[3], yy), floor, at3(q[0], away))
          }
        }
        const rim = (p, q, nn) => m.quad(at3(p, y - 0.3), at3(q, y - 0.3), at3(q, y), at3(p, y), floor, nn)
        // Bearing segment j (j to j+1 sixteenths) is the arriving flight's segment v; a flight turning back reaches it from its far edge.
        const local = (j) => { const m = (((hole.hand * (j - Math.round(hole.a0 / SEG))) % 16) + 16) % 16; return hole.hand > 0 ? m : (m + 15) % 16 }
        const holed = (j) => hole && local(j) >= hole.lo && local(j) < SPIRAL.steps
        for (let j = 0; j < 16; j++) {
          const a = j * SEG, b = a + SEG
          if (w.st.spur && local(j) === hole.lo - 1) {
            // A slot in the slab under the spur, so her shoulder on the steps below clears the hole's first edge.
            const bb = hole.a0 + hole.hand * hole.lo * SEG, u = [Math.cos(bb), Math.sin(bb)], v = [hole.hand * Math.sin(bb), -hole.hand * Math.cos(bb)], t = SPIRAL.wall
            const [E, F] = Math.cos(a - bb) > 0.99 ? [toSquare(a), toSquare(b)] : [toSquare(b), toSquare(a)], f = t / ((F[0] - cx) * v[0] + (F[1] - cz) * v[1])
            const c1 = [cx + (F[0] - cx) * f, cz + (F[1] - cz) * f], P1 = ring(bb, Rh), P2 = [P1[0] + v[0] * t, P1[1] + v[1] * t]
            both([c1, F, P2]); both([F, E, P2]); both([E, P1, P2])
            rim(P1, P2, [-u[0], 0, -u[1]]); rim(P2, c1, [-v[0], 0, -v[1]])
            continue
          }
          if (!holed(j)) { both([c, toSquare(a), toSquare(b)]); continue }
          both([ring(a, Rh), ring(b, Rh), toSquare(b), toSquare(a)])
          rim(ring(a, Rh), ring(b, Rh), [-Math.cos(a + SEG / 2), 0, -Math.sin(a + SEG / 2)])
        }
        if (hole) for (const [j, sg] of w.st.spur ? [[SPIRAL.steps, -1]] : [[hole.lo, 1], [SPIRAL.steps, -1]]) { const a = hole.a0 + hole.hand * j * SEG; rim(c, ring(a, Rh), [-Math.sin(a) * sg * hole.hand, 0, Math.cos(a) * sg * hole.hand]) }
      })
      // The ceiling is the next storey's floor slabs; the top storey's is stone of its own. Where the storey above is split, the
      // strip between its rooms' inset slabs is stone too, a centimetre under them and lapping 30 cm in under their edges: edges
      // shared exactly would meet only at common corners, and the warp opens a crack along the rest.
      if (!low) {
        const up = lay.nodes.filter((u) => u.kind === 'room' && u.sec === n.sec && u.k === n.k + 1)
        if (!up.length) m.box(ix0, y + SH - 0.3, iz0, ix1, y + SH, iz1, m.tint(INNER), true)
        const over = up.map((u) => [(lay.X(u.x0) + INSET) * S, (lay.Z(u.z0) + INSET) * S, (lay.X(u.x0 + u.w) - INSET) * S, (lay.Z(u.z0 + u.d) - INSET) * S])
        const cuts = (lo, hi, i) => [...new Set([lo, hi, ...over.flatMap((r) => [r[i], r[i + 2]]).filter((v) => v > lo && v < hi)])].sort((p, q) => p - q)
        const cx = cuts(ix0, ix1, 0), cz = cuts(iz0, iz1, 1), lid = m.tint(INNER), LAP = 0.3
        if (up.length) for (let i = 0; i + 1 < cx.length; i++) for (let j = 0; j + 1 < cz.length; j++) {
          const mx = (cx[i] + cx[i + 1]) / 2, mz = (cz[j] + cz[j + 1]) / 2
          if (over.some((r) => mx > r[0] && mx < r[2] && mz > r[1] && mz < r[3])) continue
          m.box(Math.max(ix0, cx[i] - LAP), y + SH - 0.31, Math.max(iz0, cz[j] - LAP), Math.min(ix1, cx[i + 1] + LAP), y + SH - 0.02, Math.min(iz1, cz[j + 1] + LAP), lid, true)
        }
      }
      const doors = mine.flatMap((e) => e.doors).filter((d) => d.axis === 'x' ? Math.abs(d.x - ex[0]) < 1e-6 || Math.abs(d.x - ex[2]) < 1e-6 : Math.abs(d.z - ex[1]) < 1e-6 || Math.abs(d.z - ex[3]) < 1e-6)
      const wall = m.tint(INNER), top = y + (low ? 1.4 : SH - 0.3)
      if (n.sec.round) {
        // Twelve slabs round the room; the slab a door faces opens the door's width under a lintel. Edge i is centred on bearing (i + 1) * 30 deg.
        const cx = (ex[0] + ex[2]) / 2 * S, cz = (ex[1] + ex[3]) / 2 * S, R = (ex[2] - ex[0] - 2 * INSET) / 2 * S / Math.cos(Math.PI / 12)
        const O = Array.from({ length: 12 }, (_, i) => [cx + Math.cos((i + 0.5) * Math.PI / 6) * R, cz + Math.sin((i + 0.5) * Math.PI / 6) * R])
        const I = offsetLoop(O, edgeNormals(O), -WT)
        for (let i = 0; i < 12; i++) {
          const i2 = (i + 1) % 12, b = (i + 1) * Math.PI / 6
          const d = doors.find((dd) => Math.abs(Math.atan2(Math.sin(Math.atan2(dd.z * S - cz, dd.x * S - cx) - b), Math.cos(Math.atan2(dd.z * S - cz, dd.x * S - cx) - b))) < 0.1)
          const slab = (o0, o1, i0, i1, y0) => y0 < top && m.hexa([o0, o1, i1, i0].map((p) => at3(p, y0)).concat([o0, o1, i1, i0].map((p) => at3(p, top))), wall)
          if (!d) { slab(O[i], O[i2], I[i], I[i2], y); continue }
          const cut = (P, Q) => {
            const ex = Q[0] - P[0], ez = Q[1] - P[1], l2 = ex * ex + ez * ez, t = ((d.x * S - P[0]) * ex + (d.z * S - P[1]) * ez) / l2, h = d.w / 2 / Math.sqrt(l2)
            return [t - h, t + h].map((v) => [P[0] + ex * v, P[1] + ez * v])
          }
          const [oa, ob] = cut(O[i], O[i2]), [ia, ib] = cut(I[i], I[i2])
          slab(O[i], oa, I[i], ia, y); slab(ob, O[i2], ib, I[i2], y); slab(oa, ob, ia, ib, y + d.h)
        }
      } else {
        // Walls round the room's inset rect, broken by its doors, each corner cut by an askew facet slab.
        const cut = [0, 1, 2, 3].map(() => [0.45 + rng() * 0.45, 0.45 + rng() * 0.45])
        const [c00, c10, c11, c01] = cut
        for (const [axis, plane, lo, hi, t0, t1] of [['x', ex[0], iz0 + c00[1], iz1 - c01[1], ix0, ix0 + WT], ['x', ex[2], iz0 + c10[1], iz1 - c11[1], ix1 - WT, ix1], ['z', ex[1], ix0 + c00[0], ix1 - c10[0], iz0, iz0 + WT], ['z', ex[3], ix0 + c01[0], ix1 - c11[0], iz1 - WT, iz1]]) {
          const gaps = doors.filter((d) => d.axis === axis && Math.abs((axis === 'x' ? d.x : d.z) - plane) < 1e-6)
            .map((d) => [(axis === 'x' ? d.z : d.x) * S - d.w / 2, (axis === 'x' ? d.z : d.x) * S + d.w / 2, d.h]).sort((p, q) => p[0] - q[0])
          const piece = (u0, u1, y0, y1) => (u1 - u0 > 0.01) && (axis === 'x' ? m.box(t0, y0, u0, t1, y1, u1, wall, y0 > y) : m.box(u0, y0, t0, u1, y1, t1, wall, y0 > y))
          let u = lo
          for (const [g0, g1, gh] of gaps) { piece(u, g0, y, top); if (y + gh < top) piece(g0, g1, y + gh, top); u = g1 }
          piece(u, hi, y, top)
        }
        for (const [[px, pz], [cx, cz]] of [[[ix0, iz0], c00], [[ix1, iz0], c10], [[ix1, iz1], c11], [[ix0, iz1], c01]]) {
          const ux = px === ix0 ? 1 : -1, uz = pz === iz0 ? 1 : -1
          const q = [[px, pz + uz * cz], [px + ux * cx, pz], [px + ux * cx, pz + uz * WT], [px + ux * WT, pz + uz * cz]]
          m.hexa(q.map((p) => at3(p, y)).concat(q.map((p) => at3(p, top))), wall)
        }
      }
      for (const { st } of sq) {
        shaftStorey(m, st, low)
        if (st.spur) spur(m, st.x, st.z, y, st.hole, top)
        const f = shafts.flights.find((q) => q.k === st.k && q.x === st.x && q.z === st.z)
        if (f) spiralSteps(m, f.x, f.z, y, f.a0, f.hand, f.last)
      }
      for (const e of mine) if (e.ladder) m.with(WOOD_SLOT, () => {
        // Round rails and rungs against the wall behind the hatch (u across, w back toward the wall), up to the roof hatch's trap door
        // under the ceiling: planks in a frame, two iron straps and a ring.
        const lx = e.ladder.x * S, lz = e.ladder.z * S, c = -e.ladder.uz, s = e.ladder.ux, trap = y + SH - LADDER.trap
        const plan = (u, w) => [lx + u * c - w * s, lz + u * s + w * c]
        const bar = (u0, u1, v0, v1, y0, y1, col = DARKWOOD) => {
          const q = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, w]) => plan(u, w))
          m.hexa(q.map((p) => at3(p, y0)).concat(q.map((p) => at3(p, y1))), col)
        }
        const pole = (a, b, r, col) => {
          const d = norm(sub(b, a)), e1 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], e2 = norm(cross(d, e1))
          const out = (t) => [0, 1, 2].map((j) => Math.cos(t) * e1[j] + Math.sin(t) * e2[j])
          const rim = (p, i) => { const o = out(i * Math.PI * 2 / 7); return [p[0] + o[0] * r, p[1] + o[1] * r, p[2] + o[2] * r] }
          for (let i = 0; i < 7; i++) m.quad(rim(a, i), rim(a, i + 1), rim(b, i + 1), rim(b, i), col, out((i + 0.5) * Math.PI * 2 / 7))
        }
        const H3 = (u, h) => at3(plan(u, LADDER.rails), h), wood = m.tint(LADDER_WOOD)
        for (const o of [-LADDER.half, LADDER.half]) pole(H3(o, y), H3(o, trap), 0.035, wood)
        for (let r = LADDER.rung; r < trap - y; r += LADDER.rung) pole(H3(-LADDER.half, y + r), H3(LADDER.half, y + r), 0.022, wood)
        bar(-0.6, 0.6, -0.6, 0.6, trap, trap + 0.08, PLANK)
        for (const [u0, u1, v0, v1] of [[-0.66, 0.66, -0.66, -0.56], [-0.66, 0.66, 0.56, 0.66], [-0.66, -0.56, -0.56, 0.56], [0.56, 0.66, -0.56, 0.56]]) bar(u0, u1, v0, v1, trap - 0.02, trap + 0.08)
        for (const v of [-0.3, 0.3]) bar(-0.56, 0.56, v - 0.05, v + 0.05, trap - 0.03, trap, IRON)
        bar(-0.08, 0.08, -0.12, -0.08, trap - 0.12, trap, IRON)
      }, true)
    }
  })
  // The gap between two rooms' inset walls at a door: a threshold slab and jambs, and a lintel over it. A door out of the
  // castle (or onto a bridge) is closed by its leaves just past its wall, which take the player out at a touch.
  // A round room's wall over a doorway is one slab lying flat between far-apart warped corners, so the frame on that side runs
  // through the wall to where the slab's inner face really is, or the sky shows between them.
  const G = INSET * S, walls = new Map([...meshers].filter(([k]) => k >= 0).map(([k, m]) => [k, m.bufs[STONE_SLOT].p.slice()]))
  for (const e of lay.edges) for (const d of e.doors) {
    const k = Math.round(d.y / H), y = k * SH, cx = d.x * S, cz = d.z * S, hw = d.w / 2, top = y + SH - 0.3, dh = d.h
    const along = (a0, a1, b0, b1, y0, y1, col, m) => (d.axis === 'x' ? m.box(cx + a0, y0, cz + b0, cx + a1, y1, cz + b1, col, y0 > y + 0.5) : m.box(cx + b0, y0, cz + a0, cx + b1, y1, cz + a1, col, y0 > y + 0.5))
    const reach = (sg, base) => {
      const round = [e.a, e.b].some((n) => n.kind === 'room' && n.sec.round && Math.sign(d.axis === 'x' ? lay.X(n.x0) + lay.X(n.x0 + n.w) - 2 * d.x : lay.Z(n.z0) + lay.Z(n.z0 + n.d) - 2 * d.z) === sg)
      if (!round || y + dh + 0.2 > top) return base
      const pts = [-0.8, -0.3, 0.3, 0.8].flatMap((u) => [0.3, 0.7].map((t) => warp(...(d.axis === 'x' ? [cx + sg * (G + WT), y + dh + t * (top - y - dh), cz + u * hw] : [cx + u * hw, y + dh + t * (top - y - dh), cz + sg * (G + WT)]))))
      return Math.max(base, G + WT + seatOn(walls.get(k), pts, d.axis === 'x' ? [-sg, 0, 0] : [0, 0, -sg]) - 0.035)
    }
    const inner = e.a.kind === 'room' && e.b.kind === 'room' && e.kind !== 'bridge'
    const [r0, r1, back] = inner ? [reach(-1, G), reach(1, G), 0] : [0, 0, reach(-d.side, G + 0.05)]
    for (const m of [at(k), at(-1 - k)]) {
      const wtop = m === at(k) ? top : y + 1.4
      if (inner) {
        along(-r0, r1, -hw - WT, hw + WT, y - 0.3, y + 0.01, m.tint(FLOOR.gate), m)
        for (const sgn of [-1, 1]) along(-r0, r1, sgn > 0 ? hw : -hw - WT, sgn > 0 ? hw + WT : -hw, y, wtop, m.tint(INNER), m)
        if (y + dh < wtop) along(-r0, r1, -hw, hw, y + dh, wtop, m.tint(INNER), m)
      } else {
        const o = -d.side * (G - 0.05), n = d.axis === 'x' ? [-d.side, 0, 0] : [0, 0, -d.side], s = -d.side
        leaves(m, d.axis === 'x' ? [cx + o, y, cz] : [cx, y, cz + o], n, hw, dh, d.look === 'gate', m.tint(INNER))
        // A frame from behind the leaves into the room's wall, lapping their edges, or the void past the wall shows round them.
        const [a0, a1] = [s * (G - 0.15), s * back].sort((p, q) => p - q), lap = 0.06
        along(a0, a1, -hw - 0.1, hw + 0.1, y - 0.3, y + 0.01, m.tint(FLOOR.gate), m)
        for (const sgn of [-1, 1]) along(a0, a1, sgn > 0 ? hw - lap : -hw - 0.1, sgn > 0 ? hw + 0.1 : -hw + lap, y, Math.min(wtop, y + dh + 0.1), m.tint(INNER), m)
        if (y + dh < wtop) along(a0, a1, -hw - 0.1, hw + 0.1, y + dh - lap, Math.min(wtop, y + dh + 0.1), m.tint(INNER), m)
      }
    }
  }
  // Partitions, stone through to the slab above, open under a lintel at their doorway; the cut twin's stop at waist height.
  const PT = PARTITION.t / 2
  for (const w of roomPlan(lay).walls) for (const [m, low] of [[at(w.k), false], [at(-1 - w.k), true]]) {
    const top = w.y + (low ? 1.42 : SH - 0.2), col = m.tint(INNER)
    const piece = (u0, u1, y0) => (w.axis === 'x' ? m.box(w.at - PT, y0, u0, w.at + PT, top, u1, col, y0 > w.y) : m.box(u0, y0, w.at - PT, u1, top, w.at + PT, col, y0 > w.y))
    piece(w.lo - 0.15, w.door[0], w.y); piece(w.door[1], w.hi + 0.15, w.y)
    if (!low) piece(w.door[0], w.door[1], w.y + PARTITION.doorH)
  }
  // Windows: a stone frame standing proud of the wall round a pane the shader lights by the hour, barred when it is big.
  const stone = new Map([...meshers].filter(([k]) => k >= 0).map(([k, m]) => [k, m.bufs[STONE_SLOT].p.slice()]))
  for (const w of castleWindows(lay)) {
    const k = Math.round((w.y - 1) / SH), m = at(k), col = m.tint(INNER), r = [-w.nz, 0, w.nx], F = 0.14
    const P = (u, y, v) => [w.x + r[0] * u - w.nx * v, w.y + y, w.z + r[2] * u - w.nz * v]
    const hw = w.w / 2, pane = [P(-hw, 0, 0.05), P(hw, 0, 0.05), P(hw, w.h, 0.05), P(-hw, w.h, 0.05)]
    const C = pane.map((p) => warp(...p)), off = seatOn(stone.get(k), GRID.map(([s, t]) => bilinear(C, s, t)), [w.nx, 0, w.nz])
    m.warp = (x, y, z) => { const p = warp(x, y, z); return [p[0] - w.nx * off, y, p[2] - w.nz * off] }
    // The frame's back reaches as deep as the wall was before the seat.
    const slab = (u0, y0, v0, u1, y1, v1, c) => m.hexa([P(u0, y0, v0), P(u1, y0, v0), P(u1, y0, v1), P(u0, y0, v1), P(u0, y1, v0), P(u1, y1, v0), P(u1, y1, v1), P(u0, y1, v1)], c)
    const back = -0.02 - Math.max(off, 0)
    slab(-hw - F, -0.12, back, hw + F, 0, 0.18, col); slab(-hw - F, w.h, back, hw + F, w.h + F, 0.12, col)
    for (const u of [-hw - F, hw]) slab(u, 0, back, u + F, w.h, 0.1, col)
    const lit = m.lit
    m.lit = { at: () => [0, 0, PANE], split: () => 0 }
    m.with(LEAD_SLOT, () => m.quad(...pane, GLASS_TINT, [-w.nx, 0, -w.nz], [[0, 0], [w.w / 0.5, 0], [w.w / 0.5, w.h / 0.5], [0, w.h / 0.5]]))
    m.lit = lit
    if (w.w >= 1) m.with(WOOD_SLOT, () => { slab(-0.03, 0, 0.06, 0.03, w.h, 0.1, IRON); slab(-hw, w.h * 0.55 - 0.03, 0.06, hw, w.h * 0.55 + 0.03, 0.1, IRON) })
    m.warp = warp
  }
  // Props take the light of the floor under them, or of the wall they hang on, shaded only by which way each face looks.
  for (const r of roomProps(lay)) {
    let o = warpedProp(warp, r)
    if (r.kind in SEATED) {
      const [inset, y0, y1] = SEATED[r.kind], c = Math.cos(o.yaw), s = Math.sin(o.yaw), u = o.w / 2 - inset, v = -o.d / 2 + 0.01
      const C = [[-u, y0], [u, y0], [u, y1], [-u, y1]].map(([a, y]) => [o.x + a * c + v * s, o.y + y, o.z - a * s + v * c])
      const off = seatOn(stone.get(o.k), GRID.map(([p, q]) => bilinear(C, p, q)), [-s, 0, -c])
      o = { ...o, x: o.x + s * off, z: o.z + c * off }
    }
    const back =[r.x - Math.sin(r.yaw) * r.d / 2, r.y + 2.2, r.z - Math.cos(r.yaw) * r.d / 2]
    const sample = r.kind === 'chandelier' ? light.at([r.x, r.y + 3.6, r.z], [0, -1, 0]) : HIGH.has(r.kind) ? light.at(back, [Math.sin(r.yaw), 0, Math.cos(r.yaw)]) : light.at([r.x, r.y, r.z], [0, 1, 0])
    for (const m of HIGH.has(o.kind) ? [at(o.k)] : [at(o.k), at(-1 - o.k)]) { m.fixed = sample; prop(m, o); m.fixed = null }
  }
  // Negative keys hold each storey's waist-high-wall twin, drawn when that storey is the plan cut.
  return [...meshers.entries()].filter(([k]) => k >= 0).sort((p, q) => p[0] - q[0])
    .map(([k, m]) => ({ k, geometry: m.arrays(), low: meshers.get(-1 - k).arrays() }))
}
