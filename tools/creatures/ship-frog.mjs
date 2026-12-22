/**
 * Ship the frog: the bogpip on the rig of rig-frog.mjs, its 1000-triangle mesh and a quarter-count LOD2 (frogs.js draws
 * two mesh tiers and a far card), and its clips (anim/clips/frog/*.json) baked into one bone texture. Writes
 * public/creatures/bogpip.glb, bogpip-lod2.glb, bogpip.webp and bogpip-anim.bin (src/v2/render/frog-anim.js reads it).
 *
 *   node tools/creatures/ship-frog.mjs [--out DIR]
 *
 * A frame of a clip is one texture row: each bone's delta from the bind pose, a 3x4 in three half-float RGBA texels --
 * baked-puppet.js's layout. File: u32 header length, header JSON padded to 4 bytes, then the texels. `{ bones, rows,
 * clips: [{ name, base, frames, seconds }] }`; a clip is `frames + 1` rows, its end time included.
 *
 * A SPEC is `{ note, seconds, fps, loop, shapes, tracks }`, times in fractions of the clip, angles in degrees, lengths in
 * mesh units (a frog is 1 long). A track is `[[t, value], ...]`, coming to rest at each key:
 *   lift fore pitch yaw roll      the whole body, turned about the hips (pitch up is positive)
 *   chest.*  head.*               pitch, yaw, roll of that bone
 *   throat  belly                 how far each is blown up: 0.5 is half as big again
 *   hind front, or one leg        a leg's shape: hind.R hind.L front.R front.L, or the pair at once
 * A shape gives each segment of a leg `[pitch, splay, yaw]`, a turn from the bind pose against the BODY, not against the
 * segment above it: pitch in the leg's upright plane, nose up positive (a thigh or a foot, which point forward, swing down
 * and back to -180; a shin, which points back, swings down to 90), splay rolled out from the body, yaw swung outward
 * round the upright. The left leg mirrors the right. `rest` is the bind pose.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { easeAt } from './anim/curve.mjs'
import { SELF_BAKED } from './anim/build.mjs'
import { BONES } from './frog-bones.mjs'
import { loadFrog } from './rig-frog.mjs'
import { skinnedLadder } from './skin-ladder.mjs'
import { magick, viewOf } from '../tripo-pack.mjs'
import { TEX_PX_SMALL } from './creature-roster.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const outArg = process.argv.indexOf('--out')
const OUT = outArg < 0 ? path.join(HERE, '../../public/creatures') : path.resolve(process.argv[outArg + 1])
const SPECS = path.join(HERE, 'anim/clips/frog')
export const ID = 'bogpip'
/** The clips in the texture, in row order. */
const CLIPS = ['idle', 'croak', 'hop', 'swim', 'held']
const LEGS = { hind: ['Thigh', 'Shin', 'Foot'], front: ['Arm', 'Forearm', 'Hand'] }
const BODY = ['lift', 'fore', 'pitch', 'yaw', 'roll', 'throat', 'belly', ...['chest', 'head'].flatMap((b) => ['pitch', 'yaw', 'roll'].map((a) => `${b}.${a}`))]

if (!SELF_BAKED.has('frog')) throw new Error('ship-frog: build.mjs must list frog in SELF_BAKED')
const { json, bin, prim, mesh } = loadFrog()

// --- the pose at a time -----------------------------------------------------

const RAD = Math.PI / 180
const REST = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]

function readSpec(name) {
  const spec = JSON.parse(fs.readFileSync(path.join(SPECS, `${name}.json`), 'utf8'))
  const known = new Set([...BODY, ...Object.keys(LEGS), ...Object.keys(LEGS).flatMap((l) => [`${l}.R`, `${l}.L`])])
  for (const [track, keys] of Object.entries(spec.tracks)) {
    if (!known.has(track)) throw new Error(`${name}: no handle ${track}`)
    keys.forEach(([t], i) => { if (t < 0 || t > 1 || (i > 0 && t <= keys[i - 1][0])) throw new Error(`${name}: ${track}'s keys must climb from 0 to 1`) })
    if (spec.loop && (keys[0][0] !== 0 || keys.at(-1)[0] !== 1 || JSON.stringify(keys[0][1]) !== JSON.stringify(keys.at(-1)[1]))) throw new Error(`${name}: ${track} does not close its loop`)
  }
  return spec
}

const ease = (keys, t) => easeAt(keys.map(([at, v]) => ({ t: at, v })), t)

/** A leg's segments' angles at `t`: its own track, else its pair's, else at rest. */
function legAt(spec, leg, side, t) {
  const keys = spec.tracks[`${leg}.${side}`] ?? spec.tracks[leg]
  if (!keys) return REST
  const shapes = keys.map(([at, name]) => {
    const shape = name === 'rest' ? REST : spec.shapes[name]
    if (!shape) throw new Error(`no shape ${name}`)
    return { at, shape }
  })
  return REST.map((r, seg) => r.map((_, a) => ease(shapes.map(({ at, shape }) => [at, shape[seg][a]]), t)))
}

const turn = (pitch, splay, yaw) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-splay * RAD, -yaw * RAD, pitch * RAD, 'YXZ'))
/** `m` about the point `p`, which goes to `to`. */
const about = (m, p, to = p) => new THREE.Matrix4().makeTranslation(...to).multiply(m).multiply(new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))

/** Each bone's delta from the bind pose with `spec` at `t`. */
function poseAt(spec, t) {
  const at = (handle) => (spec.tracks[handle] ? ease(spec.tracks[handle], t) : 0)
  const bone = Object.fromEntries(BONES.map((b) => [b.name, b]))
  const out = {}
  // Skin alone swells: `frame` is the same bone unswollen, for what hangs from it.
  const frame = {}
  const [hx, hy, hz] = bone.Hips.at
  const body = turn(at('pitch'), at('roll'), at('yaw'))
  frame.Hips = about(body, bone.Hips.at, [hx + at('fore'), hy + at('lift'), hz])
  frame.Chest = frame.Hips.clone().multiply(about(turn(at('chest.pitch'), at('chest.roll'), at('chest.yaw')), bone.Chest.at))
  frame.Head = frame.Chest.clone().multiply(about(turn(at('head.pitch'), at('head.roll'), at('head.yaw')), bone.Head.at))
  frame.Throat = frame.Chest
  const swell = (k) => new THREE.Matrix4().makeScale(1 + k, 1 + k, 1 + k)
  out.Hips = frame.Hips
  out.Head = frame.Head
  out.Chest = frame.Chest.clone().multiply(about(swell(at('belly')), [0.12, 0.42, 0]))
  out.Throat = frame.Throat.clone().multiply(about(swell(at('throat')), bone.Throat.at))
  for (const [leg, segments] of Object.entries(LEGS)) {
    for (const side of ['R', 'L']) {
      const angles = legAt(spec, leg, side, t)
      const s = side === 'R' ? 1 : -1
      segments.forEach((seg, k) => {
        const b = bone[`${seg}.${side}`]
        const joint = new THREE.Vector3(...b.at).applyMatrix4(frame[b.parent])
        const [pitch, splay, yaw] = angles[k]
        frame[b.name] = out[b.name] = about(body.clone().multiply(turn(pitch, s * splay, s * yaw)), b.at, joint.toArray())
      })
    }
  }
  return BONES.map((b) => out[b.name])
}

// --- the bake ---------------------------------------------------------------

const header = { bones: BONES.length, rows: 0, clips: [] }
const rowsOut = []
for (const name of CLIPS) {
  const spec = readSpec(name)
  const frames = Math.round(spec.seconds * spec.fps)
  header.clips.push({ name, base: header.rows, frames, seconds: spec.seconds })
  for (let f = 0; f <= frames; f++) {
    for (const { elements: e } of poseAt(spec, f / frames)) rowsOut.push(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14])
  }
  header.rows += frames + 1
}
const texels = Uint16Array.from(rowsOut, (x) => THREE.DataUtils.toHalfFloat(x))
let head = Buffer.from(JSON.stringify(header), 'utf8')
head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 0x20)])
const len = Buffer.alloc(4)
len.writeUInt32LE(head.length, 0)
fs.writeFileSync(path.join(OUT, `${ID}-anim.bin`), Buffer.concat([len, head, Buffer.from(texels.buffer)]))
console.log(`ship ${ID}-anim.bin: ${header.bones} bones x ${header.rows} rows, ${header.clips.map((c) => `${c.name} ${c.frames + 1} rows over ${c.seconds.toFixed(2)} s`).join(', ')}`)

// --- the colour map ---------------------------------------------------------

const mat = json.materials[prim.material]
const image = json.images[json.textures[mat.pbrMetallicRoughness.baseColorTexture.index].extensions.EXT_texture_webp.source]
const tmp = path.join(OUT, `${ID}.src.webp`)
fs.writeFileSync(tmp, viewOf(json, bin, image.bufferView))
try {
  magick([tmp, '-resize', `${TEX_PX_SMALL}x${TEX_PX_SMALL}`, '-alpha', 'off', '-quality', '90', path.join(OUT, `${ID}.webp`)])
} finally {
  fs.rmSync(tmp)
}

// --- the ladder -------------------------------------------------------------

/** One tier as a GLB: positions, normals, uvs, joints, weights, indices, the shared WebP by uri. */
function writeTier(file, t) {
  const n = t.positions.length / 3
  const arrays = [
    { data: Float32Array.from(t.positions), type: 'VEC3', comp: 5126, minmax: true },
    { data: Float32Array.from(t.normals), type: 'VEC3', comp: 5126 },
    { data: Float32Array.from(t.uvs), type: 'VEC2', comp: 5126 },
    { data: Uint8Array.from(t.joints), type: 'VEC4', comp: 5121 },
    { data: Float32Array.from(t.weights), type: 'VEC4', comp: 5126 },
    { data: Uint16Array.from(t.indices), type: 'SCALAR', comp: 5123, index: true },
  ]
  if (n > 65535) throw new Error(`${file}: ${n} vertices do not fit 16-bit indices`)
  const parts = [], views = [], accessors = []
  let off = 0
  for (const a of arrays) {
    const bytes = Buffer.from(a.data.buffer, a.data.byteOffset, a.data.byteLength)
    views.push({ buffer: 0, byteOffset: off, byteLength: bytes.length, target: a.index ? 34963 : 34962 })
    const acc = { bufferView: views.length - 1, componentType: a.comp, count: a.index ? a.data.length : n, type: a.type }
    if (a.minmax) {
      const b = new THREE.Box3().setFromArray(a.data)
      acc.min = b.min.toArray(); acc.max = b.max.toArray()
    }
    accessors.push(acc)
    const pad = (4 - (bytes.length % 4)) % 4
    parts.push(bytes, Buffer.alloc(pad))
    off += bytes.length + pad
  }
  const gltf = {
    asset: { version: '2.0', generator: 'tools/creatures/ship-frog.mjs' },
    extensionsUsed: ['EXT_texture_webp'],
    extensionsRequired: ['EXT_texture_webp'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: ID, mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, JOINTS_0: 3, WEIGHTS_0: 4 }, indices: 5, material: 0 }] }],
    materials: [{ name: ID, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 } }],
    textures: [{ extensions: { EXT_texture_webp: { source: 0 } } }],
    images: [{ uri: `${ID}.webp`, mimeType: 'image/webp' }],
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: off }],
  }
  let j = Buffer.from(JSON.stringify(gltf), 'utf8')
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)])
  const b = Buffer.concat(parts)
  const h = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8)
  h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + j.length + b.length, 8)
  jh.writeUInt32LE(j.length, 0); jh.writeUInt32LE(0x4e4f534a, 4)
  bh.writeUInt32LE(b.length, 0); bh.writeUInt32LE(0x004e4942, 4)
  fs.writeFileSync(path.join(OUT, file), Buffer.concat([h, jh, j, bh, b]))
}

const ladder = skinnedLadder(mesh, [0.25])
ladder.forEach((t, k) => writeTier(k ? `${ID}-lod2.glb` : `${ID}.glb`, t))
console.log(`ship ${ID}.glb ladder: ${ladder.map((t) => t.indices.length / 3).join('/')} triangles`)
