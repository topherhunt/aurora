// Bakes public/brick-bench/ for the brick bench (src/brick-bench.js) from the Pocket game's shipped props: every kind its human villages place, whole,
// and the layout of the village with the most prop triangles.
//   node tools/brick-bench/bake.mjs [pocket-game folder]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const POCKET = resolve(process.argv[2] ?? join(ROOT, '../pocket-game'))
const OUT = join(ROOT, 'public/brick-bench')
const { MeshoptDecoder } = await import(join(POCKET, 'node_modules/meshoptimizer/index.js'))
await MeshoptDecoder.ready

const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const FULL = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }

function readGlb(path) {
  const b = readFileSync(path)
  const n = b.readUInt32LE(12)
  const j = JSON.parse(b.subarray(20, 20 + n))
  const bin = b.subarray(28 + n)
  const view = (i) => {
    const v = j.bufferViews[i]
    const x = v.extensions?.EXT_meshopt_compression
    if (!x) return { bytes: new Uint8Array(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)), stride: v.byteStride }
    const bytes = new Uint8Array(x.count * x.byteStride)
    MeshoptDecoder.decodeGltfBuffer(bytes, x.count, x.byteStride, bin.subarray(x.byteOffset ?? 0, (x.byteOffset ?? 0) + x.byteLength), x.mode, x.filter)
    return { bytes, stride: x.byteStride }
  }
  const accessor = (i) => {
    const a = j.accessors[i]
    const C = TYPES[a.componentType]
    const w = WIDTH[a.type]
    const { bytes, stride = w * C.BYTES_PER_ELEMENT } = view(a.bufferView)
    const out = new Float64Array(a.count * w)
    for (let k = 0; k < a.count; k++) {
      const at = (a.byteOffset ?? 0) + k * stride
      const row = new C(bytes.slice(at, at + w * C.BYTES_PER_ELEMENT).buffer)
      for (let c = 0; c < w; c++) out[k * w + c] = a.normalized ? Math.max(-1, row[c] / FULL[a.componentType]) : row[c]
    }
    return out
  }
  const prims = j.meshes.flatMap((m) => m.primitives)
  const nodes = j.nodes.filter((o) => o.mesh !== undefined)
  if (prims.length !== 1 || nodes.length !== 1) throw new Error(`${path}: expected one mesh in one node`)
  const node = nodes[0]
  if (['scale', 'translation', 'rotation'].some((k) => node[k]) || node.matrix?.some((v, i) => v !== (i % 5 ? 0 : 1))) throw new Error(`${path}: a moved node is not handled`)
  const p = prims[0]
  const pos = accessor(p.attributes.POSITION)
  const uvT = j.materials[p.material].pbrMetallicRoughness.baseColorTexture.extensions?.KHR_texture_transform
  if (uvT?.rotation) throw new Error(`${path}: a turned texture is not handled`)
  const uv = accessor(p.attributes.TEXCOORD_0).map((v, i) => v * (uvT?.scale?.[i % 2] ?? 1) + (uvT?.offset?.[i % 2] ?? 0))
  const tex = j.textures[j.materials[p.material].pbrMetallicRoughness.baseColorTexture.index]
  const image = j.images[tex.extensions?.EXT_texture_webp?.source ?? tex.source]
  let map
  if (image.uri) map = readFileSync(join(path, '..', image.uri))
  else { const v = j.bufferViews[image.bufferView]; map = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength) }
  return { pos, nrm: accessor(p.attributes.NORMAL), uv, idx: accessor(p.indices), map }
}

const sizes = readFileSync(join(POCKET, 'src/v2/render/town-props.js'), 'utf8')
function sizeOf(id) {
  const line = sizes.match(new RegExp(`^  '?${id}'?: \\{ size: ([\\d.]+)`, 'm'))
  if (!line) throw new Error(`no size for ${id} in town-props.js`)
  return Number(line[1])
}

const { towns } = JSON.parse(readFileSync(join(POCKET, 'public/world-v19/towns.json')))
const ids = [...new Set(towns.flatMap((t) => t.props.map((p) => p.id)))].sort()
const mesh = []
const maps = []
let meshAt = 0
let mapAt = 0
const push = (arr) => { const b = Buffer.from(arr.buffer); const at = meshAt; const pad = Buffer.alloc((4 - (b.length % 4)) % 4); mesh.push(b, pad); meshAt += b.length + pad.length; return at }
const kinds = ids.map((id) => {
  const { pos, nrm, uv, idx, map } = readGlb(join(POCKET, `public/gen-props/${id}.glb`))
  const box = () => [0, 1, 2].map((c) => { let lo = Infinity, hi = -Infinity; for (let i = c; i < pos.length; i += 3) { lo = Math.min(lo, pos[i]); hi = Math.max(hi, pos[i]) } return [lo, hi] })
  let b = box()
  const scale = sizeOf(id) / Math.max(...b.map(([lo, hi]) => hi - lo))
  const turn = b[2][1] - b[2][0] > b[0][1] - b[0][0] // the long axis lies along x, as the village lays it
  for (let i = 0; i < pos.length; i += 3) {
    for (let c = 0; c < 3; c++) pos[i + c] *= scale
    if (turn) for (const a of [pos, nrm]) [a[i], a[i + 2]] = [a[i + 2], -a[i]]
  }
  b = box()
  const move = [-(b[0][0] + b[0][1]) / 2, -b[1][0], -(b[2][0] + b[2][1]) / 2]
  for (let i = 0; i < pos.length; i++) pos[i] += move[i % 3]
  if (uv.some((v) => v < -1e-3 || v > 1.001)) throw new Error(`${id}: UVs leave 0..1`)
  const row = { id, tris: idx.length / 3, verts: pos.length / 3, pos: push(new Float32Array(pos)), nrm: push(new Float32Array(nrm)), uv: push(new Float32Array(uv)), idx: push(new Uint16Array(idx)), map: [mapAt, map.length] }
  if (row.verts > 65535) throw new Error(`${id}: too many vertices for 16-bit indices`)
  maps.push(map)
  mapAt += map.length
  return row
})
const trisOf = new Map(kinds.map((k) => [k.id, k.tris]))
const load = (t) => t.props.reduce((n, p) => n + trisOf.get(p.id), 0)
const town = towns.reduce((a, t) => (load(t) > load(a) ? t : a))
const r3 = (v) => Math.round(v * 1000) / 1000
const props = town.props.map((p) => [ids.indexOf(p.id), r3(p.x - town.x), r3(p.z - town.z), p.yaw])
mkdirSync(OUT, { recursive: true })
writeFileSync(join(OUT, 'mesh.bin'), Buffer.concat(mesh))
writeFileSync(join(OUT, 'maps.bin'), Buffer.concat(maps))
writeFileSync(join(OUT, 'data.json'), JSON.stringify({ town: town.id, kinds, props }))
console.log(`${kinds.length} kinds, ${kinds.reduce((n, k) => n + k.tris, 0)} triangles; ${town.id}: ${props.length} props, ${load(town)} triangles; mesh ${(meshAt / 1e6).toFixed(2)} MB, maps ${(mapAt / 1e6).toFixed(2)} MB`)
