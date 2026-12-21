// The baked island on disk (public/world-v4/) and back: height.bin, the 2 m window; sea.bin, the 8 m sea floor round it; plan.json, everything placed; stages.bin, the earlier layers' heights, which only the viewer loads.
import { N } from './grid.js'
import { BASE_N, STAGES } from './base.js'
import { decodeGrid, encodeGrid, toCm, toMetres } from './codec.js'

export const BAKE_DIR = 'world-v4'
const EARLIER = STAGES.slice(0, -1)

/** The files of a generated island: name -> bytes. */
export async function packIsland(g) {
  const last = toCm(g.heights.ponds), parts = []
  let after = last
  for (const name of [...EARLIER].reverse()) { // each as its difference from the layer after it
    const cm = toCm(g.heights[name])
    parts.unshift(await encodeGrid(cm.map((v, k) => v - after[k]), N))
    after = cm
  }
  const head = new Uint32Array(parts.map((p) => p.length)), stages = new Uint8Array(head.byteLength + head.reduce((a, b) => a + b, 0))
  stages.set(new Uint8Array(head.buffer))
  let at = head.byteLength
  for (const p of parts) { stages.set(p, at); at += p.length }
  return { 'height.bin': await encodeGrid(last, N), 'sea.bin': await encodeGrid(toCm(g.sea), BASE_N), 'stages.bin': stages, 'plan.json': new TextEncoder().encode(JSON.stringify(g.plan)) }
}

/** What the game loads: { plan, h, sea } in metres. `read(name)` gives a file's bytes. */
export async function loadIsland(read) {
  const [h, sea, plan] = await Promise.all([read('height.bin').then((b) => decodeGrid(b, N)), read('sea.bin').then((b) => decodeGrid(b, BASE_N)), read('plan.json')])
  return { plan: JSON.parse(new TextDecoder().decode(plan)), h: toMetres(h), sea: toMetres(sea) }
}

/** The heights after each layer, { massif, valleys, eased, rock, places, ponds }, from the final ones. */
export async function loadStages(read, h) {
  const bytes = await read('stages.bin'), head = new Uint32Array(bytes.slice(0, EARLIER.length * 4).buffer), out = { ponds: h }
  let at = bytes.length, after = toCm(h)
  for (let s = EARLIER.length - 1; s >= 0; s--) {
    at -= head[s]
    const next = after
    after = (await decodeGrid(bytes.slice(at, at + head[s]), N)).map((v, k) => v + next[k])
    out[EARLIER[s]] = toMetres(after)
  }
  return out
}
