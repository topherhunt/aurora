// Meshes one cave system off the main thread (design/39-caves.md §4): plans it from { seed, entries }, then streams the tiers ChunkStream wants round her, nearest first, each chunk's tiers in one message, and 'near' once every chunk within NEAR_M of her is out; 'bad' for one that would not mesh. { id, at, drop, near } moves her, hands back the tiers the room dropped, and with `near` asks for 'near' again.

import { planCave } from './build.js'
import { chunkList, meshChunk } from './mesh.js'
import { ChunkStream } from './stream.js'

const NEAR_M = 28
// The current job: { id, cave, stream, near (a 'near' owed), done (its first idle logged) }, or null.
let cur = null
let running = false

self.onmessage = (ev) => {
  const d = ev.data
  if (d.cancel) { cur = null; return }
  if (d.seed !== undefined) {
    const cave = planCave({ seed: d.seed, entries: d.entries })
    cur = { id: d.id, cave, stream: new ChunkStream(chunkList(cave.field)), near: true, done: false }
    cur.stream.setAt(d.from)
  } else {
    if (cur === null || d.id !== cur.id) return
    for (const [key, lod] of d.drop) cur.stream.drop(key, lod)
    cur.stream.setAt(d.at)
    if (d.near) cur.near = true
  }
  if (!running) { running = true; next() }
}

function next() {
  const s = cur
  if (s === null) { running = false; return }
  const t0 = performance.now()
  while (performance.now() - t0 < 30) {
    const w = s.stream.next()
    if (s.near && (w === null || w.dist > NEAR_M)) {
      s.near = false
      self.postMessage({ id: s.id, type: 'near' })
    }
    if (w === null) {
      if (!s.done) { s.done = true; self.postMessage({ id: s.id, type: 'done', chunks: s.stream.chunks.length }) }
      running = false
      return
    }
    const { i, j, k, key } = w.chunk
    let meshed = []
    try {
      meshed = meshChunk(s.cave.field, i, j, k, s.cave.lights)
    } catch (err) {
      // One hole in the drawn rock, said out loud, not the end of her cave: she walks on the field.
      self.postMessage({ id: s.id, type: 'bad', key, message: String(err.stack) })
    }
    const tiers = [], transfer = []
    meshed.forEach((m, lod) => {
      if (m === null || ((w.tiers >> lod) & 1) === 0) return
      tiers.push({ lod, ...m })
      transfer.push(m.position.buffer, m.normal.buffer, m.color.buffer, m.glow.buffer, m.day.buffer, m.index.buffer, m.parts.buffer)
    })
    s.stream.sent(w.chunk, w.tiers)
    if (tiers.length > 0) self.postMessage({ id: s.id, type: 'chunk', key, tiers }, transfer)
  }
  setTimeout(next, 0)
}
