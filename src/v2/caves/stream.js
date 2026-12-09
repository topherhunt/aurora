// Which chunk tiers the cave worker meshes next (design/39-caves.md §4). Every chunk's coarsest tier is kept for the whole system (flight draws it everywhere); each finer tier only within FETCH_M past the gap it is drawn to. CaveRoom drops a finer tier past DROP_M and hands the drop back, so a system's resident rock is bounded by her surroundings, not by how much of it she has walked.

import { CHUNK, LODS, chunkGap } from './mesh.js'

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

export class ChunkStream {
  /** `list` is chunkList's [i, j, k]s. */
  constructor(list) {
    this.chunks = list.map(([i, j, k]) => ({ i, j, k, key: `${i},${j},${k}`, x: (i + 0.5) * CHUNK, y: (j + 0.5) * CHUNK, z: (k + 0.5) * CHUNK, sent: 0 }))
    this.byKey = new Map(this.chunks.map((c) => [c.key, c]))
    this.at = null
  }

  /** Her cave-local position, which orders and decides what is meshed. */
  setAt(at) {
    this.at = { x: at.x, y: at.y, z: at.z }
  }

  /** Tier `lod` of chunk `key` dropped by the room: meshed again once wanted. */
  drop(key, lod) {
    const c = this.byKey.get(key)
    if (c === undefined || ((c.sent >> lod) & 1) === 0) throw new Error(`ChunkStream: drop of tier ${lod} of ${key}, which was never sent`)
    c.sent &= ~(1 << lod)
  }

  /** The chunk nearest `at` (centre distance) with a wanted tier not yet sent: { chunk, tiers (bitmask), dist }, or null. The caller meshes it and calls sent(). */
  next() {
    const { x, y, z } = this.at
    let best = null, bd = Infinity, tiers = 0
    for (const c of this.chunks) {
      if (c.sent === ALL) continue
      const d = Math.hypot(c.x - x, c.y - y, c.z - z)
      if (d >= bd) continue
      const want = wantedTiers(chunkGap(c, x, y, z)) & ~c.sent
      if (want === 0) continue
      best = c
      bd = d
      tiers = want
    }
    return best === null ? null : { chunk: best, tiers, dist: bd }
  }

  /** `tiers` of `chunk` posted (an empty tier counts: it is never asked for again). */
  sent(chunk, tiers) {
    chunk.sent |= tiers
  }
}
