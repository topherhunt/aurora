// Surface nets over the cave field (design/39-caves.md §4): one vertex per sign-changing voxel, one quad per sign-changing edge. Pure; runs in the cave worker.
//
// Each tier samples the field at its own voxel, the field told that spacing (setRes) so it skips noise too fine to show. A chunk meshes a cell past its faces and cuts the mesh at its box, so same-tier neighbours meet at the same points (the lattice is global). Where tiers meet, the two cut the wall at different places in the face plane; past tier 0 a chunk hangs a curtain from its cut edge into the rock in that plane, which fills the gap and is hidden everywhere else.

import { Earcut } from 'three/src/extras/Earcut.js'
import { PALETTES } from './regions.js'

export const CHUNK = 16
// Each LOD's voxel and the chunk gap CaveRoom draws it out to; all tile the same chunks. Past the last nothing is drawn, and only her region and those it touches ever are. The 2 m and 4 m tiers can drop a thin wall or close a narrow passage, which the black fog past 25 m hides.
export const LODS = [{ voxel: 0.5, to: 10 }, { voxel: 1, to: 25 }, { voxel: 2, to: 50 }, { voxel: 4, to: 80 }]
export const CULL_M = LODS[LODS.length - 1].to

/** The tier of `lods` (one per LODS tier, null where missing) drawn at chunk gap `d`: the one wanted there, else the nearest present, since a tier may still be meshing or too coarse to catch a small surface. -1 past CULL_M or with none. */
export function drawnLod(lods, d) {
  const want = LODS.findIndex((l) => d < l.to)
  let lod = -1
  if (want >= 0) for (let l = 0; l < LODS.length; l++) if (lods[l] !== null && (lod < 0 || Math.abs(l - want) < Math.abs(lod - want))) lod = l
  return lod
}

/** The regions drawn from inside region `r`: it and the regions it touches. */
export function drawnRegions(graph, r) {
  return new Set([r, ...graph.regions[r].touch])
}

/** Metres from (x, y, z) to the nearest point of chunk `c`'s box, `c` holding its centre in x, y, z. */
export function chunkGap(c, x, y, z) {
  const h = CHUNK / 2
  return Math.hypot(Math.max(0, Math.abs(x - c.x) - h), Math.max(0, Math.abs(y - c.y) - h), Math.max(0, Math.abs(z - c.z) - h))
}

/** The chunk coordinates [i, j, k] worth building: those any prim's box reaches. */
export function chunkList(field) {
  const out = new Set()
  for (const p of field.prims) {
    for (let k = Math.floor(p.z0 / CHUNK); k <= Math.floor(p.z1 / CHUNK); k++) {
      for (let j = Math.floor(p.y0 / CHUNK); j <= Math.floor(p.y1 / CHUNK); j++) {
        for (let i = Math.floor(p.x0 / CHUNK); i <= Math.floor(p.x1 / CHUNK); i++) out.add(`${i},${j},${k}`)
      }
    }
  }
  return [...out].map((s) => s.split(',').map(Number))
}

// How deep a curtain hangs from its rim edge at most (m): past the widest gap between two tiers' cut lines.
const CURTAIN_M = 4

// Chunk [ci, cj, ck]'s surface-nets mesh at `voxel`, sampled a voxel past each face, with quads for the edges 0..last on each axis: { list (primsIn), pos, index }, or null where the chunk holds no surface.
function surfaceNets(field, ci, cj, ck, voxel, last) {
  const CELLS = Math.round(CHUNK / voxel)
  const S = CELLS + 3
  const idx = (i, j, k) => ((k + 1) * S + (j + 1)) * S + (i + 1)
  const ox = ci * CHUNK, oy = cj * CHUNK, oz = ck * CHUNK
  const pad = voxel * 2
  const list = field.primsIn(ox - pad, oy - pad, oz - pad, ox + CHUNK + pad, oy + CHUNK + pad, oz + CHUNK + pad)
  if (list.length === 0) return null
  const f = new Float32Array(S * S * S)
  let air = false, rock = false
  // Down each column innermost: at() keeps a column's floor bump and relief for the next sample.
  for (let k = -1; k <= CELLS + 1; k++) {
    for (let i = -1; i <= CELLS + 1; i++) {
      for (let j = -1; j <= CELLS + 1; j++) {
        const v = field.at(ox + i * voxel, oy + j * voxel, oz + k * voxel, list)
        f[idx(i, j, k)] = v
        if (v < 0) air = true; else rock = true
      }
    }
  }
  if (!air || !rock) return null

  // A vertex in every cell (-1..CELLS) whose corners disagree, at the mean of its edge crossings.
  const vid = new Int32Array(S * S * S).fill(-1)
  const pos = []
  const corner = new Float32Array(8)
  for (let k = -1; k <= CELLS; k++) {
    for (let j = -1; j <= CELLS; j++) {
      for (let i = -1; i <= CELLS; i++) {
        let mask = 0
        for (let c = 0; c < 8; c++) {
          const v = f[idx(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]
          corner[c] = v
          if (v < 0) mask |= 1 << c
        }
        if (mask === 0 || mask === 255) continue
        let sx = 0, sy = 0, sz = 0, n = 0
        for (let c = 0; c < 8; c++) {
          for (let b = 0; b < 3; b++) {
            const d = c | (1 << b)
            if (d === c) continue
            const a0 = corner[c], a1 = corner[d]
            if ((a0 < 0) === (a1 < 0)) continue
            const t = a0 / (a0 - a1)
            sx += (c & 1) + (b === 0 ? t : 0)
            sy += ((c >> 1) & 1) + (b === 1 ? t : 0)
            sz += (c >> 2) + (b === 2 ? t : 0)
            n++
          }
        }
        vid[idx(i, j, k)] = pos.length / 3
        pos.push(ox + (i + sx / n) * voxel, oy + (j + sy / n) * voxel, oz + (k + sz / n) * voxel)
      }
    }
  }

  // A quad across every edge whose ends disagree, wound to face the air.
  const index = []
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d)
  }
  for (let k = 0; k <= last; k++) {
    for (let j = 0; j <= last; j++) {
      for (let i = 0; i <= last; i++) {
        const v = f[idx(i, j, k)]
        const air0 = v < 0
        if (air0 !== (f[idx(i + 1, j, k)] < 0)) quad(vid[idx(i, j - 1, k - 1)], vid[idx(i, j, k - 1)], vid[idx(i, j, k)], vid[idx(i, j - 1, k)], air0)
        if (air0 !== (f[idx(i, j + 1, k)] < 0)) quad(vid[idx(i - 1, j, k - 1)], vid[idx(i - 1, j, k)], vid[idx(i, j, k)], vid[idx(i, j, k - 1)], air0)
        if (air0 !== (f[idx(i, j, k + 1)] < 0)) quad(vid[idx(i - 1, j - 1, k)], vid[idx(i, j - 1, k)], vid[idx(i, j, k)], vid[idx(i - 1, j, k)], air0)
      }
    }
  }
  if (index.length === 0) return null
  return { list, pos, index }
}

// Mesh `m` cut to chunk [ci, cj, ck]'s box: { list, pos, index, rim, lo (the box's low corner) }, every edge the cut leaves on a face in `rim` as u, w, face (axis * 2, +1 on the high side). Neighbours at one tier cut the same triangles at the same plane, so they meet at the same points.
function clipToBox(m, ci, cj, ck) {
  const lo = [ci * CHUNK, cj * CHUNK, ck * CHUNK]
  const P = m.pos, pos = P.slice(), index = [], rim = [], cuts = new Map()
  const inside = (v) => {
    for (let a = 0; a < 3; a++) if (P[v * 3 + a] < lo[a] || P[v * 3 + a] > lo[a] + CHUNK) return false
    return true
  }
  for (let t = 0; t < m.index.length; t += 3) {
    const tri = [m.index[t], m.index[t + 1], m.index[t + 2]]
    if (tri.every(inside)) { index.push(...tri); continue }
    let poly = tri.map((v) => ({ p: [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], v, on: 0 }))
    for (let face = 0; face < 6 && poly.length >= 3; face++) {
      const ax = face >> 1, hi = face & 1, plane = lo[ax] + hi * CHUNK
      const keep = (q) => (hi ? q.p[ax] <= plane : q.p[ax] >= plane)
      const out = []
      for (let s = 0; s < poly.length; s++) {
        const q = poly[s], r = poly[(s + 1) % poly.length]
        if (keep(q)) { if (q.p[ax] === plane) q.on |= 1 << face; out.push(q) }
        if (keep(q) !== keep(r)) {
          const u = (plane - q.p[ax]) / (r.p[ax] - q.p[ax])
          const p = [0, 1, 2].map((x) => q.p[x] + (r.p[x] - q.p[x]) * u)
          p[ax] = plane
          out.push({ p, v: -1, on: (q.on & r.on) | (1 << face) })
        }
      }
      poly = out
    }
    if (poly.length < 3) continue
    const ids = poly.map((q) => {
      if (q.v >= 0) return q.v
      const key = q.p.map((x) => x.toFixed(5)).join(',')
      if (!cuts.has(key)) { cuts.set(key, pos.length / 3); pos.push(...q.p) }
      return cuts.get(key)
    })
    for (let s = 1; s + 1 < ids.length; s++) if (ids[0] !== ids[s] && ids[s] !== ids[s + 1] && ids[0] !== ids[s + 1]) index.push(ids[0], ids[s], ids[s + 1])
    for (let s = 0; s < poly.length; s++) {
      const n = (s + 1) % poly.length, both = poly[s].on & poly[n].on
      if (ids[s] !== ids[n]) for (let face = 0; face < 6; face++) if (both & (1 << face)) rim.push(ids[s], ids[n], face)
    }
  }
  return { list: m.list, pos, index, rim, lo }
}

// Hangs a curtain from every rim edge of `m` into `m.pos` and `m.index`: a strip in the face plane, from the cut edge into the tier's own rock, which the rim bounds there (rock lies on each edge's e × outward side, as its triangle is wound to face the air). Each strip hangs CURTAIN_M or until it meets another rim edge; neighbouring strips share their far edge in runs, and all is cut to the face's square, whose outside belongs to other chunks. It faces out of the chunk, so it shows only through the gap where a neighbour meshed at another tier cuts the wall elsewhere. Returns, per vertex, the rim vertex whose shading it wears (-1 for its own).
export function hangCurtains(m) {
  const pos = m.pos, rim = m.rim, lo = m.lo, tops = []
  const cross = (ax, ay, bx, by) => ax * by - ay * bx
  for (let face = 0; face < 6; face++) {
    const ax = face >> 1, b = (ax + 1) % 3, c = (ax + 2) % 3, sign = face & 1 ? 1 : -1
    const edges = []
    for (let r = 0; r < rim.length; r += 3) if (rim[r + 2] === face) edges.push(rim[r], rim[r + 1])
    if (edges.length === 0) continue
    const X = (v) => pos[v * 3 + b], Y = (v) => pos[v * 3 + c]
    const perp = (u, w) => { const ex = X(w) - X(u), ey = Y(w) - Y(u), l = Math.hypot(ex, ey); return l < 1e-9 ? null : [(ey * sign) / l, (-ex * sign) / l] }
    const sum = new Map()
    for (let e = 0; e < edges.length; e += 2) {
      const p = perp(edges[e], edges[e + 1])
      if (p === null) continue
      for (const v of [edges[e], edges[e + 1]]) { const q = sum.get(v) ?? [0, 0, 0]; q[0] += p[0]; q[1] += p[1]; q[2]++; sum.set(v, q) }
    }
    // A strip's side at a joint of two edges runs along their mean, so neighbouring strips share it; at a pinch where more edges meet, the mean can point into the air, so each strip there runs square off its own edge.
    const mean = new Map()
    const side = (v, p) => {
      const q = sum.get(v), l = Math.hypot(q[0], q[1])
      if (q[2] !== 2 || l < 1e-6 || (q[0] * p[0] + q[1] * p[1]) / l < 0.3) return p
      if (!mean.has(v)) mean.set(v, [q[0] / l, q[1] / l])
      return mean.get(v)
    }
    const strips = []
    for (let e = 0; e < edges.length; e += 2) {
      const u = edges[e], w = edges[e + 1], p = perp(u, w)
      if (p === null) continue
      const du = side(u, p), dw = side(w, p), ux = X(u), uy = Y(u), wx = X(w), wy = Y(w), ex = wx - ux, ey = wy - uy, gx = dw[0] - du[0], gy = dw[1] - du[1]
      let D = CURTAIN_M
      // Converging sides would fold the strip.
      const den = cross(du[0], du[1], -dw[0], -dw[1])
      if (Math.abs(den) > 1e-12) { const s = cross(ex, ey, -dw[0], -dw[1]) / den, r = cross(du[0], du[1], ex, ey) / den; if (s > 1e-4 && r > 1e-4) D = Math.min(D, s, r) }
      // The strip swept to depth s first meets another edge at one of that edge's ends or where it crosses a side.
      const sideHit = (ox, oy, dx, dy, px, py, qx, qy) => {
        const sx = qx - px, sy = qy - py, d = cross(dx, dy, sx, sy)
        if (Math.abs(d) < 1e-12) return Infinity
        const s = cross(px - ox, py - oy, sx, sy) / d, r = cross(px - ox, py - oy, dx, dy) / d
        return s > 1e-4 && r >= 0 && r <= 1 ? s : Infinity
      }
      // Depth at which the strip reaches point v: solve v = u + t e + s (du + t (dw - du)) for t in [0, 1].
      const endHit = (v) => {
        const rx = X(v) - ux, ry = Y(v) - uy, A = -cross(ex, ey, gx, gy), B = cross(rx, ry, gx, gy) - cross(ex, ey, du[0], du[1]), C = cross(rx, ry, du[0], du[1])
        let ts = []
        if (Math.abs(A) > 1e-12) { const q = B * B - 4 * A * C; if (q >= 0) ts = [(-B - Math.sqrt(q)) / (2 * A), (-B + Math.sqrt(q)) / (2 * A)] } else if (Math.abs(B) > 1e-12) ts = [-C / B]
        let best = Infinity
        for (const t of ts) {
          if (t < -1e-9 || t > 1 + 1e-9) continue
          const dx = du[0] + t * gx, dy = du[1] + t * gy, s = ((rx - t * ex) * dx + (ry - t * ey) * dy) / (dx * dx + dy * dy)
          if (s > 1e-4) best = Math.min(best, s)
        }
        return best
      }
      const minX = Math.min(ux, wx, ux + du[0] * D, wx + dw[0] * D), maxX = Math.max(ux, wx, ux + du[0] * D, wx + dw[0] * D)
      const minY = Math.min(uy, wy, uy + du[1] * D, wy + dw[1] * D), maxY = Math.max(uy, wy, uy + du[1] * D, wy + dw[1] * D)
      for (let o = 0; o < edges.length; o += 2) {
        if (o === e) continue
        const a0 = edges[o], a1 = edges[o + 1], px = X(a0), py = Y(a0), qx = X(a1), qy = Y(a1)
        if (Math.max(px, qx) < minX || Math.min(px, qx) > maxX || Math.max(py, qy) < minY || Math.min(py, qy) > maxY) continue
        if (a0 !== u && a0 !== w) D = Math.min(D, endHit(a0))
        if (a1 !== u && a1 !== w) D = Math.min(D, endHit(a1))
        D = Math.min(D, sideHit(ux, uy, du[0], du[1], px, py, qx, qy), sideHit(wx, wy, dw[0], dw[1], px, py, qx, qy))
      }
      if (D >= 0.05) strips.push({ u, w, du, dw, D, rock: Math.sign(cross(ex, ey, du[0], du[1])) })
    }
    // Strips sharing a joint's side chain along the rim, and a run of up to RUN of them hangs from one far edge: k rim edges cost k + 1 triangles, not 2k. A run grows only while every joint inside it hangs at least as deep as its far edge (less EPS) and none of its triangles folds, so it stays within its strips, which stay out of other rim edges.
    const EPS = 0.05, RUN = 12
    const from = new Map()
    for (const s of strips) from.set(s.u, s)
    const next = (s) => { const n = from.get(s.w); return n !== undefined && n !== s && n.du === s.dw && n.rock === s.rock ? n : null }
    const prev = new Map()
    for (const s of strips) { const n = next(s); if (n !== null) prev.set(n, s) }
    const done = new Set()
    const chains = []
    for (const s0 of strips) {
      if (done.has(s0)) continue
      let s = s0
      while (prev.has(s) && prev.get(s) !== s0 && !done.has(prev.get(s))) s = prev.get(s)
      const chain = []
      for (let t = s; t !== null && !done.has(t); t = next(t)) { done.add(t); chain.push(t) }
      chains.push(chain)
    }
    const square = [[0, lo[b], 0], [0, lo[b] + CHUNK, 1], [1, lo[c], 0], [1, lo[c] + CHUNK, 1]]
    const inSquare = (q) => q[0] >= lo[b] && q[0] <= lo[b] + CHUNK && q[1] >= lo[c] && q[1] <= lo[c] + CHUNK
    const vid = (q) => {
      if (q[2] >= 0) return q[2]
      tops.push(q[3])
      const p = [0, 0, 0]
      p[ax] = pos[q[3] * 3 + ax]; p[b] = q[0]; p[c] = q[1]
      pos.push(...p)
      q[2] = pos.length / 3 - 1
      return q[2]
    }
    for (const chain of chains) {
      const n = chain.length, rock = chain[0].rock, flip = rock * sign <= 0
      // Near points P[0..n] are rim vertices; far points F[0..n] hang at each joint, as deep as both strips there allow.
      const P = [chain[0].u, ...chain.map((s) => s.w)].map((v) => [X(v), Y(v), v, v])
      const F = P.map((p, i) => {
        const d = i < n ? chain[i].du : chain[n - 1].dw, D = Math.min(i > 0 ? chain[i - 1].D : Infinity, i < n ? chain[i].D : Infinity)
        return [p[0] + d[0] * D, p[1] + d[1] * D, -1, p[3]]
      })
      const area = (A, B, C) => cross(B[0] - A[0], B[1] - A[1], C[0] - A[0], C[1] - A[1]) * rock
      // The run a..z's triangles, near edges before `k` fanned from F[a] and the rest from F[z]; null if any folds.
      const zip = (a, z) => {
        const fx = F[z][0] - F[a][0], fy = F[z][1] - F[a][1], fl = Math.hypot(fx, fy)
        for (let i = a + 1; i < z; i++) if (fl > 1e-9 && cross(fx, fy, F[i][0] - F[a][0], F[i][1] - F[a][1]) * rock / fl < -EPS) return null
        for (let k = Math.round((a + z) / 2), tries = 0; tries <= z - a; tries++, k = a + ((k - a + 1) % (z - a + 1))) {
          const tris = []
          for (let i = a; i < z; i++) tris.push([P[i], P[i + 1], i < k ? F[a] : F[z]])
          tris.push([P[k], F[z], F[a]])
          if (tris.every((t) => area(...t) > 1e-6)) return tris
        }
        return null
      }
      for (let a = 0; a < n; ) {
        let z = a + 1, best = zip(a, z)
        if (best === null) { best = [[P[a], P[a + 1], F[a + 1]], [P[a], F[a + 1], F[a]]].filter((t) => area(...t) > 1e-9) }
        for (let y = z + 1; y <= n && y - a <= RUN; y++) { const t = zip(a, y); if (t === null) break; best = t; z = y }
        const poly0 = [...P.slice(a, z + 1), F[z], F[a]]
        if (poly0.every(inSquare)) {
          for (const tri of best) { const ids = tri.map(vid); if (flip) ids.reverse(); m.index.push(...ids) }
        } else {
          // A run past the square is cut to it whole and triangulated again: cutting each of its fan triangles costs about a third more.
          let poly = poly0
          for (const [k, lim, hi] of square) {
            const keep = (q) => (hi ? q[k] <= lim : q[k] >= lim), out = []
            for (let s = 0; s < poly.length; s++) {
              const q = poly[s], r = poly[(s + 1) % poly.length]
              if (keep(q)) out.push(q)
              if (keep(q) !== keep(r)) { const f = (lim - q[k]) / (r[k] - q[k]), x = [q[0] + (r[0] - q[0]) * f, q[1] + (r[1] - q[1]) * f, -1, q[3]]; x[k] = lim; out.push(x) }
            }
            poly = out
          }
          poly = poly.filter((q, s) => Math.hypot(q[0] - poly[(s + 1) % poly.length][0], q[1] - poly[(s + 1) % poly.length][1]) > 1e-6)
          if (poly.length >= 3) {
            const tris = Earcut.triangulate(poly.flatMap((q) => [q[0], q[1]]))
            const ids = poly.map(vid)
            for (let t = 0; t < tris.length; t += 3) {
              const A = poly[tris[t]], B = poly[tris[t + 1]], C = poly[tris[t + 2]], o = area(A, B, C)
              if (Math.abs(o) < 1e-9) continue
              const tri = o > 0 ? [ids[tris[t]], ids[tris[t + 1]], ids[tris[t + 2]]] : [ids[tris[t]], ids[tris[t + 2]], ids[tris[t + 1]]]
              if (flip) tri.reverse()
              m.index.push(...tri)
            }
          }
        }
        a = z
      }
    }
  }
  const top = new Int32Array(pos.length / 3).fill(-1)
  top.set(tops, top.length - tops.length)
  return top
}

/**
 * Meshes tier `lod` of chunk [ci, cj, ck]. `lights` are [{ x, y, z, color, reach, power }] baked into the glow attribute where they can see the wall, or into the `day` scalar for a light with `day` set, which the room tints by the hour.
 * Null where the tier has no surface, else { position, normal, color, glow, day, index, parts } typed arrays, the triangles grouped by region and `parts` holding [region, first index, index count] for each group.
 */
export function meshTier(field, ci, cj, ck, lights, lod) {
  return tierNets(field, ci, cj, ck, lod, (m) => {
    // She always stands on the finer side of a seam between tiers (tiers go by distance, and face neighbours span the same box across it), so only the coarser side's curtain is ever seen, and tier 0 is never the coarser side.
    const top = lod === 0 ? new Int32Array(m.pos.length / 3).fill(-1) : hangCurtains(m)
    return shade(field, m.list, lights, ci * CHUNK, cj * CHUNK, ck * CHUNK, m.pos, m.index, top)
  })
}

/** Tier `lod`'s mesh of chunk [ci, cj, ck] cut to its box, before curtains and shading, { list, pos (every lattice vertex, cut away or not, then the cut points), index, rim, lo }, handed to `then` with the field still read at the tier's spacing; null where it has no surface. */
export function tierNets(field, ci, cj, ck, lod, then = (m) => m) {
  const voxel = LODS[lod].voxel
  // Tier 0 reads the full field, which she walks on and the chalk is drawn on.
  field.setRes(lod === 0 ? 0 : voxel)
  try {
    const m = surfaceNets(field, ci, cj, ck, voxel, Math.round(CHUNK / voxel))
    if (m === null) return null
    const cut = clipToBox(m, ci, cj, ck)
    return cut.index.length === 0 ? null : then(cut)
  } finally {
    field.setRes(0)
  }
}

/** Every tier of chunk [ci, cj, ck], one meshTier entry per LODS tier. */
export function meshChunk(field, ci, cj, ck, lights) {
  return LODS.map((_, lod) => meshTier(field, ci, cj, ck, lights, lod))
}

/** Tier 0's surface for chunk [ci, cj, ck] as she walks it, uncut: the edges it owns, reaching a cell past its low faces so neighbours overlap. { pos, index } plain arrays in cave-local metres, or null where it has none. */
export function drawnSurface(field, ci, cj, ck) {
  const m = surfaceNets(field, ci, cj, ck, LODS[0].voxel, Math.round(CHUNK / LODS[0].voxel) - 1)
  return m === null ? null : { pos: m.pos, index: m.index }
}

/** The lights whose reach touches the CHUNK cube at (ox, oy, oz). */
export function lightsIn(lights, ox, oy, oz) {
  return lights.filter((l) => l.x + l.reach > ox && l.x - l.reach < ox + CHUNK && l.y + l.reach > oy && l.y - l.reach < oy + CHUNK && l.z + l.reach > oz && l.z - l.reach < oz + CHUNK)
}

// Floats rockAt writes: normal, colour, glow, daylight.
export const ROCK_AT = 10

/** The rock as baked at surface point (x, y, z): into `out` its normal, region colour under occlusion and grain, the glow of the lights in `near` and their daylight (out[9]). Returns its region. The room asks it at a prop's foot, so the prop wears the rock it stands on. */
export function rockAt(field, x, y, z, near, out, list) {
  const e = 0.25
  let nx = field.at(x - e, y, z, list) - field.at(x + e, y, z, list)
  let ny = field.at(x, y - e, z, list) - field.at(x, y + e, z, list)
  let nz = field.at(x, y, z - e, list) - field.at(x, y, z + e, list)
  const nl = Math.hypot(nx, ny, nz) || 1
  nx /= nl; ny /= nl; nz /= nl
  out[0] = nx; out[1] = ny; out[2] = nz

  // Occlusion: how much rock crowds the open air just off the wall.
  let occ = 0
  for (const s of [0.5, 1.2, 2.4]) occ += Math.max(0, s + field.at(x + nx * s, y + ny * s, z + nz * s, list)) / s
  const ao = Math.max(0.35, 1 - occ * 0.32)

  field.at(x, y, z, list)
  const region = field.owner < 0 ? 0 : field.prims[field.owner].region
  const pal = PALETTES[field.graph.regions[region].palette]
  const band = Math.sin(y * 1.9 + 2.2 * field.noise.at3(x * 0.15, y * 0.3, z * 0.15))
  const base = ny > 0.65 ? pal.floor : band > 0.55 ? pal.vein : pal.rock
  const grain = 0.85 + 0.3 * (0.5 + 0.5 * field.floorNoise.at2(x * 3.1 + y * 1.7, z * 3.1 - y * 1.3))
  out[3] = base[0] * ao * grain; out[4] = base[1] * ao * grain; out[5] = base[2] * ao * grain

  let gr = 0, gg = 0, gb = 0, gd = 0
  for (const l of near) {
    const lx = l.x - x, ly = l.y - y, lz = l.z - z
    const d = Math.hypot(lx, ly, lz)
    if (d >= l.reach) continue
    const facing = (lx * nx + ly * ny + lz * nz) / (d || 1)
    if (facing <= 0) continue
    let lit = 1
    for (let s = 1; s < 5 && lit > 0; s++) if (field.at(x + (lx * s) / 5, y + (ly * s) / 5, z + (lz * s) / 5) > 0.25) lit = 0
    const fall = (1 - d / l.reach) ** 2 * facing * lit * l.power
    if (l.day) gd += fall
    else { gr += l.color[0] * fall; gg += l.color[1] * fall; gb += l.color[2] * fall }
  }
  out[6] = gr * ao; out[7] = gg * ao; out[8] = gb * ao
  out[9] = gd * ao
  return region
}

// Keeps only the vertices a triangle uses and shades them (rockAt); a vertex with a `top` wears its shading.
function shade(field, list, lights, ox, oy, oz, pos, index, top) {
  const used = new Uint8Array(pos.length / 3)
  for (const v of index) used[v] = 1
  const remap = new Int32Array(used.length).fill(-1)
  let count = 0
  for (let v = 0; v < used.length; v++) if (used[v]) remap[v] = count++
  const position = new Float32Array(count * 3)
  const normal = new Float32Array(count * 3)
  const color = new Float32Array(count * 3)
  const glow = new Float32Array(count * 3)
  const day = new Float32Array(count)
  const regionOf = new Int32Array(count)
  const near = lightsIn(lights, ox, oy, oz)
  const rock = new Float32Array(ROCK_AT)
  for (let v = 0; v < used.length; v++) {
    const o = remap[v]
    if (o < 0) continue
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]
    position[o * 3] = x; position[o * 3 + 1] = y; position[o * 3 + 2] = z
    if (top[v] >= 0) {
      const t = remap[top[v]]
      regionOf[o] = regionOf[t]
      for (const a of [normal, color, glow]) a.copyWithin(o * 3, t * 3, t * 3 + 3)
      day[o] = day[t]
      continue
    }
    regionOf[o] = rockAt(field, x, y, z, near, rock, list)
    normal.set(rock.subarray(0, 3), o * 3)
    color.set(rock.subarray(3, 6), o * 3)
    glow.set(rock.subarray(6, 9), o * 3)
    day[o] = rock[9]
  }
  // Triangles grouped by their first vertex's region, so the room can draw a region's share of the chunk alone.
  const byRegion = new Map()
  for (let t = 0; t < index.length; t += 3) {
    const r = regionOf[remap[index[t]]]
    if (!byRegion.has(r)) byRegion.set(r, [])
    byRegion.get(r).push(t)
  }
  const out = new (count > 65535 ? Uint32Array : Uint16Array)(index.length)
  const parts = new Int32Array(byRegion.size * 3)
  let w = 0, p = 0
  for (const [r, tris] of byRegion) {
    parts[p++] = r; parts[p++] = w; parts[p++] = tris.length * 3
    for (const t of tris) { out[w++] = remap[index[t]]; out[w++] = remap[index[t + 1]]; out[w++] = remap[index[t + 2]] }
  }
  return { position, normal, color, glow, day, index: out, parts }
}
