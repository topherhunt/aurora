// Which chunk tier the cave worker meshes next (design/39-caves.md §4). Every chunk's coarsest tier is kept for the whole system (flight draws it everywhere); each finer tier only within FETCH_M past the gap it is drawn to. CaveRoom drops a finer tier past DROP_M and hands the drop back, so a system's resident rock is bounded by her surroundings, not by how much of it she has walked.

import { CHUNK, LODS, CULL_M, chunkGap } from './mesh.js'

export const FETCH_M = 16
// Past FETCH_M, so a tier at the edge is not dropped and refetched as she sways.
export const DROP_M = 32
const LAST = LODS.length - 1
const ALL = (1 << LODS.length) - 1

/** The tiers wanted at chunk gap `d`, as a bitmask over LODS. */
export function wantedTiers(d) {
  let m = 1 << LAST
  for (let l = 0; l < LAST; l++) if (d < LODS[l].to + FETCH_M) m |= 1 << l
  return m
}

/** True when CaveRoom drops tier `l` at chunk gap `d`. */
export function dropsTier(l, d) {
  return l < LAST && d > LODS[l].to + DROP_M
}

/**
 * How soon tier `l` of a chunk at gap `d` holding tiers `sent` is meshed, lowest first: 0 the coarsest tier of a chunk in view with none (the coarsest costs about 1/40 of the finest, so no rock she could see is missing for long), 1 the tier drawn at `d`, 2 any other wanted tier.
 */
export function rankOf(l, d, sent) {
  if (l === LAST && sent === 0 && d < CULL_M) return 0
  if (d < LODS[l].to && (l === 0 || d >= LODS[l - 1].to)) return 1
  return 2
}

export class ChunkStream {
  /** `list` is chunkList's [i, j, k]s. */
  constructor(list) {
    this.chunks = list.map(([i, j, k]) => ({ i, j, k, key: `${i},${j},${k}`, x: (i + 0.5) * CHUNK, y: (j + 0.5) * CHUNK, z: (k + 0.5) * CHUNK, sent: 0 }))
    this.byKey = new Map(this.chunks.map((c) => [c.key, c]))
    this.at = null
    // The wanted tiers not yet sent, [{ chunk, lod, rank, gap }] soonest last, rebuilt once she moves or a tier is dropped.
    this.queue = null
  }

  /** Her cave-local position, which orders and decides what is meshed. */
  setAt(at) {
    this.at = { x: at.x, y: at.y, z: at.z }
    this.queue = null
  }

  /** Tier `lod` of chunk `key` dropped by the room: meshed again once wanted. */
  drop(key, lod) {
    const c = this.byKey.get(key)
    if (c === undefined || ((c.sent >> lod) & 1) === 0) throw new Error(`ChunkStream: drop of tier ${lod} of ${key}, which was never sent`)
    c.sent &= ~(1 << lod)
    this.queue = null
  }

  _build() {
    const { x, y, z } = this.at
    const q = []
    for (const c of this.chunks) {
      if (c.sent === ALL) continue
      const gap = chunkGap(c, x, y, z)
      const want = wantedTiers(gap) & ~c.sent
      for (let l = 0; l < LODS.length; l++) if ((want >> l) & 1) q.push({ chunk: c, lod: l, rank: rankOf(l, gap, c.sent), gap, dist: Math.hypot(c.x - x, c.y - y, c.z - z) })
    }
    q.sort((a, b) => b.rank - a.rank || b.gap - a.gap || b.dist - a.dist)
    this.queue = q
  }

  /** The tier to mesh next, { chunk, lod, tiers (its bit), rank, gap (chunkGap from her) }, or null with every wanted tier sent; peek() is the same without taking it. The caller meshes it and calls sent(). */
  next() {
    const w = this.peek()
    if (w !== null) this.queue.pop()
    return w
  }

  peek() {
    if (this.queue === null) this._build()
    const q = this.queue
    while (q.length > 0) {
      const w = q[q.length - 1]
      if (((w.chunk.sent >> w.lod) & 1) === 0) return { ...w, tiers: 1 << w.lod }
      q.pop()
    }
    return null
  }

  /** `tiers` of `chunk` posted (an empty tier counts: it is never asked for again). */
  sent(chunk, tiers) {
    chunk.sent |= tiers
  }
}
