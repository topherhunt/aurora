// The ways the brick bench (../brick-bench.js) can draw the same village of props. A brick is N loose triangles; a table texture holds every corner
// (position, normal, UV, tint in one RGBA32UI texel), and a brick instance names which N triangles it shows, where, and with which map.
import * as THREE from 'three'

const TABLE_W = 2048
const CELL = [20, 15] // a block-layout brick of 100 triangles
const CELLS = Math.floor(TABLE_W / CELL[0])
const SPAN = 8 // metres a kind's x, y or z may span in the table's 16 bits: x and z from -4, y from -1
const PACK = 64 // metres either way in the packed mesh's 16 bits
const SET = 1000 // in a branching draw, a layer number is set * SET + layer

const rand = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

const VERTEX = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform float uZero;
out vec2 vUv; out vec3 vNormal; out vec3 vTint; flat out float vLayer;
#ifdef TABLE
uniform usampler2D uTable;
uniform int uRows;
vec3 octNormal(uint v) {
  vec2 e = vec2(float(v & 255u), float((v >> 8) & 255u)) / 127.5 - 1.0;
  vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
  return normalize(n);
}
#endif
#ifdef PULLED
uniform sampler2D uPlaces;
#elif defined(PLACED)
in vec4 place; in vec4 look;
#endif
#ifndef TABLE
in vec3 position; in vec3 normal; in vec2 uv;
#endif
#ifdef MERGED
in float layer; in vec3 tint;
#endif
#ifdef PACKED
in vec4 extra;
#endif
void main() {
  vec3 p, n; vec2 t; vec3 c = vec3(1.0);
  #ifdef PULLED
    int row = gl_VertexID / CORNERS, corner = gl_VertexID - row * CORNERS;
    ivec2 at = ivec2((row & 1023) * 2, row >> 10);
    vec4 place = texelFetch(uPlaces, at, 0), look = texelFetch(uPlaces, at + ivec2(1, 0), 0);
  #elif defined(TABLE)
    int corner = gl_VertexID;
  #endif
  #ifdef TABLE
    #ifdef BLOCKS
      int cell = int(place.w);
      ivec2 texel = ivec2((cell % ${CELLS}) * ${CELL[0]} + corner % ${CELL[0]}, (cell / ${CELLS}) * ${CELL[1]} + corner / ${CELL[0]});
    #else
      int k = int(place.w) * CORNERS + corner;
      ivec2 texel = ivec2(k & ${TABLE_W - 1}, k >> ${Math.log2(TABLE_W)});
    #endif
    uvec4 d = texelFetch(uTable, texel, 0);
    p = vec3(float(d.x & 65535u), float(d.x >> 16), float(d.y & 65535u)) * ${(SPAN / 65535).toExponential(8)} - vec3(4.0, 1.0, 4.0);
    n = octNormal(d.y >> 16);
    t = vec2(float(d.z & 65535u), float(d.z >> 16)) / 65535.0;
    c = vec3(float(d.w & 255u), float((d.w >> 8) & 255u), float((d.w >> 16) & 255u)) / 255.0;
    #if FETCHES > 1
      for (int i = 1; i < FETCHES; i++) c += vec3(texelFetch(uTable, texel + ivec2(0, i * uRows), 0).xyz) * uZero;
    #endif
  #else
    p = position; n = normal; t = uv;
  #endif
  #if defined(PLACED) || defined(PULLED)
    p = vec3(place.x + p.x * look.x + p.z * look.y, place.y + p.y, place.z - p.x * look.y + p.z * look.x);
    n = vec3(n.x * look.x + n.z * look.y, n.y, -n.x * look.y + n.z * look.x);
    vLayer = look.z;
  #elif defined(PACKED)
    p *= ${PACK}.0;
    vLayer = extra.x; c = extra.yzw / 255.0;
  #else
    vLayer = layer; c = tint;
  #endif
  vUv = t; vNormal = n; vTint = c;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`

const FRAGMENT = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DArray;
in vec2 vUv; in vec3 vNormal; in vec3 vTint; flat in float vLayer;
uniform sampler2DArray map;
#if TEX == 1
uniform sampler2DArray map1, map2, map3;
#endif
uniform float uFade;
out vec4 outColor;
void main() {
  #ifdef DISCARD
    if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard;
  #endif
  #if TEX == 0
    vec4 texel = texture(map, vec3(vUv, vLayer));
  #elif TEX == 1
    int set = int(vLayer) / ${SET};
    vec3 at = vec3(vUv, float(int(vLayer) - set * ${SET}));
    vec2 dx = dFdx(vUv), dy = dFdy(vUv);
    vec4 texel;
    if (set == 0) texel = textureGrad(map, at, dx, dy);
    else if (set == 1) texel = textureGrad(map1, at, dx, dy);
    else if (set == 2) texel = textureGrad(map2, at, dx, dy);
    else texel = textureGrad(map3, at, dx, dy);
  #else
    vec2 q = clamp(floor(vUv * 2.0), 0.0, 1.0);
    vec4 texel = textureGrad(map, vec3(vUv * 2.0 - q, vLayer * 4.0 + q.x + q.y * 2.0), dFdx(vUv) * 2.0, dFdy(vUv) * 2.0);
  #endif
  vec3 n = normalize(vNormal);
  vec3 light = mix(vec3(0.27, 0.22, 0.17), vec3(0.65, 0.75, 0.9), n.y * 0.5 + 0.5) + vec3(1.0, 0.95, 0.85) * max(0.0, dot(n, vec3(0.487, 0.811, 0.324)));
  outColor = vec4(pow(texel.rgb * vTint * light, vec3(1.0 / 2.2)), 1.0);
}`

const DEFINES = {
  merged: { MERGED: 1 },
  packed: { PACKED: 1 },
  loose: { MERGED: 1 },
  kinds: { PLACED: 1 },
  bricks: { PLACED: 1, TABLE: 1 },
  pulled: { PULLED: 1, TABLE: 1 },
}

/** Everything baked for the bench, fetched and decoded: `{ kinds, props, images }`. */
export async function loadData() {
  const get = async (name) => {
    const res = await fetch(`/brick-bench/${name}`)
    if (!res.ok) throw new Error(`/brick-bench/${name} answered ${res.status}`)
    return res
  }
  const [data, mesh, maps] = await Promise.all([get('data.json').then((r) => r.json()), get('mesh.bin').then((r) => r.arrayBuffer()), get('maps.bin').then((r) => r.arrayBuffer())])
  const kinds = data.kinds.map((k) => ({
    id: k.id, tris: k.tris, verts: k.verts,
    pos: new Float32Array(mesh, k.pos, k.verts * 3), nrm: new Float32Array(mesh, k.nrm, k.verts * 3), uv: new Float32Array(mesh, k.uv, k.verts * 2), idx: new Uint16Array(mesh, k.idx, k.tris * 3),
  }))
  const images = await Promise.all(data.kinds.map(({ map: [at, size] }) => createImageBitmap(new Blob([new Uint8Array(maps, at, size)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })))
  return { town: data.town, kinds, props: data.props, images, widths: images.map((i) => i.width) }
}

export class Draws {
  constructor(renderer, data) {
    this.renderer = renderer
    this.data = data
    this.tables = new Map()
    this.textures = new Map()
  }

  /** Where each prop of `villages` overlaid villages stands: the same layout, turned about its middle. */
  places(villages) {
    const out = []
    for (let v = 0; v < villages; v++) {
      const turn = v * 2.39996
      const c = Math.cos(turn)
      const s = Math.sin(turn)
      for (const [kind, x, z, yaw] of this.data.props) out.push({ kind, x: x * c + z * s, z: -x * s + z * c, cos: Math.cos(yaw + turn), sin: Math.sin(yaw + turn) })
    }
    return out
  }

  /** The corner table for bricks of `n`: `{ texture, rows, first, count, shapes }`, `first[kind]` its first brick and `count[kind]` how many. */
  table(n, { blocks = false, fetches = 1, full = false } = {}) {
    const key = [n, blocks, fetches, full].join()
    if (this.tables.has(key)) return this.tables.get(key)
    const t0 = performance.now()
    const { kinds } = this.data
    const first = []
    const count = kinds.map((k) => Math.ceil(k.tris / n))
    let shapes = 0
    for (const c of count) { first.push(shapes); shapes += c }
    if (blocks && n * 3 !== CELL[0] * CELL[1]) throw new Error('the block layout is for bricks of 100')
    const rows = blocks ? Math.ceil(shapes / CELLS) * CELL[1] : Math.ceil((shapes * n * 3) / TABLE_W)
    const height = full ? TABLE_W : rows * fetches
    const copies = full ? Math.floor((TABLE_W * TABLE_W) / (shapes * n * 3)) : 1
    const data = new Uint32Array(TABLE_W * height * 4)
    const u16 = (v) => Math.max(0, Math.min(65535, Math.round(v * 65535)))
    const oct = (x, y, z) => {
      const l = Math.abs(x) + Math.abs(y) + Math.abs(z)
      let [a, b] = [x / l, y / l]
      if (z < 0) [a, b] = [(1 - Math.abs(b)) * (a < 0 ? -1 : 1), (1 - Math.abs(a)) * (b < 0 ? -1 : 1)]
      return Math.round((a + 1) * 127.5) | (Math.round((b + 1) * 127.5) << 8)
    }
    const near = [-4, -1, -4]
    kinds.forEach((k, ki) => {
      for (let i = 0; i < k.idx.length; i++) {
        const v = k.idx[i]
        const q = [0, 1, 2].map((c) => {
          const f = (k.pos[v * 3 + c] - near[c]) / SPAN
          if (f < 0 || f > 1) throw new Error(`${k.id} is too large for the corner table`)
          return u16(f)
        })
        const brick = first[ki] + Math.floor(i / (n * 3))
        const corner = i % (n * 3)
        const texel = blocks
          ? (Math.floor(brick / CELLS) * CELL[1] + Math.floor(corner / CELL[0])) * TABLE_W + (brick % CELLS) * CELL[0] + (corner % CELL[0])
          : brick * n * 3 + corner
        data[texel * 4] = q[0] | (q[1] << 16)
        data[texel * 4 + 1] = q[2] | (oct(k.nrm[v * 3], k.nrm[v * 3 + 1], k.nrm[v * 3 + 2]) << 16)
        data[texel * 4 + 2] = u16(k.uv[v * 2]) | (u16(k.uv[v * 2 + 1]) << 16)
        data[texel * 4 + 3] = 0xffffff
      }
    })
    const size = shapes * n * 3 * 4
    for (let c = 1; c < copies; c++) data.copyWithin(c * size, 0, size)
    for (let f = 1; f < fetches; f++) data.copyWithin(f * rows * TABLE_W * 4, 0, rows * TABLE_W * 4)
    const texture = new THREE.DataTexture(data, TABLE_W, height, THREE.RGBAIntegerFormat, THREE.UnsignedIntType)
    texture.internalFormat = 'RGBA32UI'
    texture.minFilter = texture.magFilter = THREE.NearestFilter
    texture.needsUpdate = true
    const t1 = performance.now()
    this.renderer.initTexture(texture)
    const table = { texture, rows, first, count, shapes, copies, bytes: data.byteLength, buildMs: t1 - t0, uploadMs: performance.now() - t1 }
    this.tables.set(key, table)
    return table
  }

  /** The maps' pixels, each stretched to `px` square; `tiles` cuts every map into four layers of half that. */
  pixels(px, tiles) {
    const { images } = this.data
    const ctx = new OffscreenCanvas(px, px).getContext('2d', { willReadFrequently: true })
    const out = new Uint8Array(px * px * 4 * images.length)
    const side = tiles ? px / 2 : px
    const layer = side * side * 4
    images.forEach((image, i) => {
      ctx.clearRect(0, 0, px, px)
      ctx.drawImage(image, 0, 0, px, px)
      if (!tiles) out.set(ctx.getImageData(0, 0, px, px).data, i * layer)
      else for (let q = 0; q < 4; q++) out.set(ctx.getImageData((q & 1) * side, (q >> 1) * side, side, side).data, (i * 4 + q) * layer)
    })
    for (let i = 3; i < out.length; i += 4) out[i] = 255
    return out
  }

  array(data, side, layers) {
    const t = new THREE.DataArrayTexture(data, side, side, layers)
    t.colorSpace = THREE.SRGBColorSpace
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = 4
    t.needsUpdate = true
    this.renderer.initTexture(t)
    return t
  }

  /** The texture arrays of `mode`: 'one' (every map in one), 'split' into `k`, 'big' (256 layers) or 'tiles' (a map over four layers of half the size). */
  maps(mode, k = 1) {
    const key = `${mode}${k}`
    if (this.textures.has(key)) return this.textures.get(key)
    const t0 = performance.now()
    const n = this.data.images.length
    const px = 256
    const layer = px * px * 4
    let arrays
    if (mode === 'tiles') arrays = [this.array(this.pixels(px, true), px / 2, n * 4)]
    else {
      const all = (this.decoded ??= this.pixels(px, false))
      if (mode === 'big') {
        const data = new Uint8Array(layer * 256)
        for (let i = 0; i < 256; i++) data.set(all.subarray((i % n) * layer, ((i % n) + 1) * layer), i * layer)
        arrays = [this.array(data, px, 256)]
      } else arrays = Array.from({ length: k }, (_, s) => {
        const own = Array.from({ length: n }, (_, i) => i).filter((i) => i % k === s)
        const data = new Uint8Array(layer * own.length)
        own.forEach((i, to) => data.set(all.subarray(i * layer, (i + 1) * layer), to * layer))
        return this.array(data, px, own.length)
      })
    }
    const bytes = arrays.reduce((a, t) => a + Math.round(t.image.data.byteLength * 4 / 3), 0)
    const set = { arrays, bytes, ms: performance.now() - t0 }
    this.textures.set(key, set)
    return set
  }

  material(defines, uniforms) {
    return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, defines, uniforms: { uZero: { value: 0 }, uFade: { value: 1 }, ...uniforms } })
  }

  /**
   * One way of drawing `villages` villages. `v` is a DEFINES key; for bricks and pulled `n` is the triangles a brick and `table` the table's options.
   * `tex` is a maps() mode or 'branch' (four arrays in one draw), `sets` the arrays drawn by a call each, `layers` 'real', 'same' or 'shuffled'.
   */
  build({ v, n = 100, villages = 1, tex = 'one', sets = 1, layers = 'real', table: options, discard = false }) {
    const t0 = performance.now()
    const { kinds } = this.data
    const places = this.places(villages)
    const realTris = places.reduce((a, p) => a + kinds[p.kind].tris, 0)
    const split = tex === 'branch' ? 4 : sets
    const maps = this.maps(tex === 'branch' || sets > 1 ? 'split' : tex, split)
    const defines = { ...DEFINES[v], TEX: tex === 'branch' ? 1 : tex === 'tiles' ? 2 : 0, FETCHES: options?.fetches ?? 1 }
    if (discard) defines.DISCARD = 1
    const uniforms = { map: { value: maps.arrays[0] } }
    if (tex === 'branch') for (const i of [1, 2, 3]) uniforms[`map${i}`] = { value: maps.arrays[i] }
    const r = rand(7)
    const layerCount = tex === 'big' ? 256 : kinds.length
    const layerOf = (kind) => {
      if (layers === 'same') return 0
      if (layers === 'shuffled') return Math.floor(r() * layerCount)
      if (tex === 'big') return kind + kinds.length * Math.floor(r() * Math.ceil((256 - kind) / kinds.length)) // any of the layers that hold its map
      if (tex === 'branch') return (kind % 4) * SET + Math.floor(kind / 4)
      return Math.floor(kind / sets)
    }
    const meshes = []
    const stats = { realTris, tris: realTris, corners: realTris * 3, verts: 0, instances: 0, bytes: 0, tableBytes: 0, textureBytes: maps.bytes, textureMs: maps.ms }
    const add = (geometry, set = 0) => {
      const mesh = new THREE.Mesh(geometry, this.material(defines, { ...uniforms, ...(set ? { map: { value: maps.arrays[set] } } : {}) }))
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100)
      mesh.frustumCulled = false
      meshes.push(mesh)
      return mesh
    }
    const attribute = (geometry, name, array, width, normalized = false, instanced = false) => {
      geometry.setAttribute(name, instanced ? new THREE.InstancedBufferAttribute(array, width, normalized).setUsage(THREE.DynamicDrawUsage) : new THREE.BufferAttribute(array, width, normalized))
      stats.bytes += array.byteLength
    }

    if (v === 'merged' || v === 'packed' || v === 'loose') {
      if (split > 1) throw new Error('a merged mesh has one array')
      const loose = v === 'loose'
      const verts = places.reduce((a, p) => a + (loose ? kinds[p.kind].tris * 3 : kinds[p.kind].verts), 0)
      const packed = v === 'packed'
      const position = packed ? new Int16Array(verts * 4) : new Float32Array(verts * 3)
      const normal = packed ? new Int8Array(verts * 4) : new Float32Array(verts * 3)
      const uv = packed ? new Uint16Array(verts * 2) : new Float32Array(verts * 2)
      const layer = packed ? null : new Float32Array(verts)
      const tint = packed ? null : new Float32Array(verts * 3).fill(1)
      const extra = packed ? new Uint8Array(verts * 4).fill(255) : null
      const index = loose ? null : new Uint32Array(realTris * 3)
      const w = packed ? 4 : 3
      const [ps, ns, us] = packed ? [32767 / PACK, 127, 65535] : [1, 1, 1]
      let to = 0
      let at = 0
      for (const p of places) {
        const k = kinds[p.kind]
        const own = layerOf(p.kind)
        const count = loose ? k.idx.length : k.verts
        if (index) for (let i = 0; i < k.idx.length; i++) index[at++] = to + k.idx[i]
        for (let i = 0; i < count; i++, to++) {
          const f = loose ? k.idx[i] : i
          const [x, y, z, a, b, c] = [k.pos[f * 3], k.pos[f * 3 + 1], k.pos[f * 3 + 2], k.nrm[f * 3], k.nrm[f * 3 + 1], k.nrm[f * 3 + 2]]
          position[to * w] = (p.x + x * p.cos + z * p.sin) * ps
          position[to * w + 1] = y * ps
          position[to * w + 2] = (p.z - x * p.sin + z * p.cos) * ps
          normal[to * w] = (a * p.cos + c * p.sin) * ns
          normal[to * w + 1] = b * ns
          normal[to * w + 2] = (-a * p.sin + c * p.cos) * ns
          uv[to * 2] = Math.max(0, Math.min(1, k.uv[f * 2])) * us
          uv[to * 2 + 1] = Math.max(0, Math.min(1, k.uv[f * 2 + 1])) * us
          if (packed) extra[to * 4] = own
          else layer[to] = own
        }
      }
      const g = new THREE.BufferGeometry()
      attribute(g, 'position', position, w, packed)
      attribute(g, 'normal', normal, w, packed)
      attribute(g, 'uv', uv, 2, packed)
      if (packed) attribute(g, 'extra', extra, 4)
      else { attribute(g, 'layer', layer, 1); attribute(g, 'tint', tint, 3) }
      if (index) { g.setIndex(new THREE.BufferAttribute(index, 1)); stats.bytes += index.byteLength }
      stats.verts = verts
      add(g)
    } else if (v === 'kinds') {
      for (const [ki, list] of Map.groupBy(places, (p) => p.kind)) {
        const k = kinds[ki]
        const g = new THREE.InstancedBufferGeometry()
        attribute(g, 'position', k.pos, 3)
        attribute(g, 'normal', k.nrm, 3)
        attribute(g, 'uv', k.uv, 2)
        attribute(g, 'place', new Float32Array(list.flatMap((p) => [p.x, 0, p.z, 0])), 4, false, true)
        attribute(g, 'look', new Float32Array(list.flatMap((p) => [p.cos, p.sin, layerOf(ki), 1])), 4, false, true)
        g.setIndex(new THREE.BufferAttribute(k.idx, 1))
        g.instanceCount = list.length
        stats.verts += k.verts * list.length
        stats.instances += list.length
        add(g)
      }
    } else {
      const table = this.table(n, options)
      defines.CORNERS = n * 3
      if (options?.blocks) defines.BLOCKS = 1
      uniforms.uTable = { value: table.texture }
      uniforms.uRows = { value: table.rows }
      Object.assign(stats, { tableBytes: table.bytes, tableShapes: table.shapes * table.copies, tableBuildMs: table.buildMs, tableUploadMs: table.uploadMs })
      for (let s = 0; s < sets; s++) {
        const place = []
        const look = []
        for (const p of places) {
          if (sets > 1 && p.kind % sets !== s) continue
          for (let b = 0; b < table.count[p.kind]; b++) {
            place.push(p.x, 0, p.z, table.first[p.kind] + b + table.shapes * Math.floor(r() * table.copies))
            look.push(p.cos, p.sin, layerOf(p.kind), 1)
          }
        }
        const count = place.length / 4
        if (!count) continue
        stats.instances += count
        if (v === 'pulled') {
          const rows = Math.ceil(count / 1024)
          const data = new Float32Array(2048 * rows * 4)
          for (let i = 0; i < count; i++) for (let c = 0; c < 4; c++) { data[i * 8 + c] = place[i * 4 + c]; data[i * 8 + 4 + c] = look[i * 4 + c] }
          const t = new THREE.DataTexture(data, 2048, rows, THREE.RGBAFormat, THREE.FloatType)
          t.needsUpdate = true
          uniforms.uPlaces = { value: t }
          stats.bytes += data.byteLength
          const g = new THREE.BufferGeometry()
          g.setDrawRange(0, count * n * 3)
          add(g).userData.places = t
        } else {
          const g = new THREE.InstancedBufferGeometry()
          attribute(g, 'place', new Float32Array(place), 4, false, true)
          attribute(g, 'look', new Float32Array(look), 4, false, true)
          g.setDrawRange(0, n * 3)
          g.instanceCount = count
          add(g, s)
        }
      }
      stats.tris = stats.instances * n
      stats.corners = stats.tris * 3
      stats.verts = stats.corners
    }
    stats.draws = meshes.length
    stats.buildMs = performance.now() - t0
    return { meshes, stats, maps, table: v === 'bricks' ? this.table(n, options) : null }
  }

  /** Frees what `build` made. The large arrays and the full table go too; the rest are kept for the next phase. */
  drop(built) {
    for (const m of built.meshes) {
      m.geometry.dispose()
      m.userData.places?.dispose()
      // The material is not disposed: that would drop its program, and the next phase would compile it again. Let go of its textures, or their pixels stay.
      for (const u of Object.values(m.material.uniforms)) u.value = null
    }
    for (const [key, t] of this.textures) if (key !== 'one1') { t.arrays.forEach((a) => a.dispose()); this.textures.delete(key) }
    for (const [key, t] of this.tables) if (t.copies > 1 || t.bytes > 16e6) { t.texture.dispose(); this.tables.delete(key) }
  }
}

/** A function to call before each frame that does one kind of streaming work on a built brick draw. */
export function updater(renderer, built, { rows = 0, tableRows = 0, layer = null }) {
  const gl = renderer.getContext()
  const bind = (target, texture) => {
    const { state } = renderer
    state.activeTexture(gl.TEXTURE0)
    state.bindTexture(target, renderer.properties.get(texture).__webglTexture)
    for (const [name, value] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_ROW_LENGTH, 0]]) state.pixelStorei(name, value)
  }
  let turn = 0
  if (rows) {
    const { place, look } = built.meshes[0].geometry.attributes
    const all = rows === 'all'
    const runs = all ? 1 : rows / 5
    return () => {
      turn++
      for (const a of [place, look]) {
        if (!all) for (let i = 0; i < runs; i++) {
          const first = Math.floor(((i + (turn % 7) / 7) / runs) * (place.count - 5))
          a.addUpdateRange(first * 4, 20)
        }
        a.needsUpdate = true
      }
    }
  }
  if (tableRows) {
    const { texture } = built.table
    const data = texture.image.data.slice(0, tableRows * TABLE_W * 4)
    return () => { bind(gl.TEXTURE_2D, texture); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TABLE_W, tableRows, gl.RGBA_INTEGER, gl.UNSIGNED_INT, data) }
  }
  const array = built.maps.arrays[0]
  const { width, data } = array.image
  const levels = []
  for (let side = width; side >= 1; side >>= 1) {
    // Box-filtered from the level above, so a layer sent with its own mips looks as generateMipmap would leave it.
    const above = levels.at(-1)?.pixels
    const pixels = above ? new Uint8Array(side * side * 4) : data.slice(0, width * width * 4)
    if (above) for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) for (let c = 0; c < 4; c++) {
      const at = (y * 2 * side * 2 + x * 2) * 4 + c
      pixels[(y * side + x) * 4 + c] = (above[at] + above[at + 4] + above[at + side * 8] + above[at + side * 8 + 4]) / 4
    }
    levels.push({ side, pixels })
  }
  return () => {
    bind(gl.TEXTURE_2D_ARRAY, array)
    const send = layer === 'mips' ? levels : levels.slice(0, 1)
    send.forEach(({ side, pixels }, l) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, 0, side, side, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels))
    if (layer === 'generate') gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  }
}
