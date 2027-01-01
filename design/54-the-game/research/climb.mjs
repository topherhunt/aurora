// Walks the finale needs, over bare terrain: the shortest way from Gråkam and from castle K0 to the table knoll, at three limits on the slope between steps. Lakes are not walked. Bare ground past 30 degrees slides her.
import { lakeLevelOf } from '../../../src/v2/layers/water-bodies.js'
import { planShipped } from '../../../scripts/lib/island.mjs'

const { field, layers } = await planShipped()
const lake = lakeLevelOf(layers)
const S = 4, X0 = -420, Z0 = -320, N = 190
const at = (x, z) => Math.round((z - Z0) / S) * N + Math.round((x - X0) / S)
const h = new Float32Array(N * N), wet = new Uint8Array(N * N)
for (let k = 0; k < N * N; k++) {
  const x = X0 + (k % N) * S, z = Z0 + Math.floor(k / N) * S, l = lake(x, z)
  h[k] = field.heightAt(x, z)
  wet[k] = l !== null && h[k] < l ? 1 : 0
}
const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
function walk(from, to, cap) {
  const d = new Float32Array(N * N).fill(Infinity), todo = new Set([from])
  d[from] = 0
  while (todo.size) {
    let k = -1
    for (const t of todo) if (k < 0 || d[t] < d[k]) k = t
    if (k === to) return d[k]
    todo.delete(k)
    for (const [i, j] of steps) {
      const x = (k % N) + i, z = Math.floor(k / N) + j, q = z * N + x
      if (x < 0 || z < 0 || x >= N || z >= N || wet[q]) continue
      const run = Math.hypot(i, j) * S
      if (Math.abs(h[q] - h[k]) / run > cap || d[k] + run >= d[q]) continue
      d[q] = d[k] + run
      todo.add(q)
    }
  }
  return null
}
const table = at(-170, -90)
for (const [name, x, z] of [['Gråkam', -206, 145], ['K0', -126, 309]]) for (const deg of [25, 30, 42]) {
  const m = walk(at(x, z), table, Math.tan(deg * Math.PI / 180))
  console.log(`${name} to the table, no step over ${deg} degrees: ${m === null ? 'no way' : `${Math.round(m)} m`}`)
}
