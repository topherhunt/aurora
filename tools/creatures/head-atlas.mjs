// The head-weighted colour atlas every skinned creature ships with (design/27-creature-pipeline.md, "the head
// atlas"): its own UV islands repacked with the head's scaled up to twice the side, so the face gets up to four
// times the texels and the body gives up a little. head-atlas.py does the pack and the texture in Blender.

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parsePairs, snapRgb } from '../mesh/palette-snap.mjs'
import { readState, rigTier, workDir } from './workspace.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function blenderBinary() {
  const guesses = [process.env.BLENDER, '/Applications/Blender.app/Contents/MacOS/Blender', 'blender'].filter(Boolean)
  for (const b of guesses) if (b === 'blender' || fs.existsSync(b)) return b
  throw new Error(`no Blender found -- tried ${guesses.join(', ')}. Set BLENDER=/path/to/blender.`)
}

/**
 * The joints whose weight makes a triangle head: the deepest joint of the rig map's neck-up chain whose subtree
 * holds some triangle at half its weight (a chain can end on a tip joint that holds none), and every joint under
 * it. The roster's `headAtlas.joints` overrides this where the chain stops short of the head, as the stag's stops
 * at its neck.
 */
export function headJoints(json, whole, map) {
  const joints = json.skins[0].joints
  const names = joints.map((n) => json.nodes[n].name)
  const under = (n) => [n, ...(json.nodes[n].children ?? []).filter((c) => joints.includes(c)).flatMap(under)]
  const { joints: J, weights: W, indices: I } = whole
  for (const name of [...map.head].reverse()) {
    if (!names.includes(name)) throw new Error(`head chain joint ${name} is not in the skin`)
    const set = new Set(under(joints[names.indexOf(name)]).map((n) => joints.indexOf(n)))
    const held = (v) => { let s = 0; for (let k = 0; k < 4; k++) if (set.has(J[v * 4 + k])) s += W[v * 4 + k]; return s }
    for (let t = 0; t < I.length; t += 3) {
      if (held(I[t]) + held(I[t + 1]) + held(I[t + 2]) >= 1.5) return [...set].map((j) => names[j])
    }
  }
  throw new Error(`no joint of the head chain ${JSON.stringify(map.head)} holds a triangle`)
}

/**
 * `whole` (shipSkinned's tier-0 arrays) re-laid onto the head atlas, the atlas as a PNG, and a line for the log.
 * A creature picked from a sealed remesh is baked from its dense source; any other is resampled from the colour
 * map in `file`, the rig GLB `json` was read from. A rig that cut its tier and moved it names the cut one as the map's `tier`. `meta` is the creature's roster entry.
 * `far`, the arrays of the ready-made far tier the rig map names (`far: { rig, tier }`), is laid on the same map and comes back as `far`.
 */
export function headAtlas(id, file, json, whole, map, texPx, meta, far = null) {
  const override = meta.headAtlas ?? {}
  const head = override.joints ?? headJoints(json, whole, map)
  const args = ['--glb', file, '--head', head.join(','), '--px', String(texPx)]
  if (override.maxY !== undefined) args.push('--max-y', String(override.maxY))
  if (override.k !== undefined) args.push('--k', String(override.k))
  const dense = denseSource(id)
  if (dense) args.push('--dense', dense.dense, '--tier', map.tier ? path.join(workDir(id), map.tier) : dense.tier)
  if (far && !dense) throw new Error(`${id}: a ready-made far tier is baked from the dense source, and this pick has none`)
  if (far) args.push('--far', path.join(workDir(id), map.far.rig), '--far-tier', path.join(workDir(id), map.far.tier))

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'head-atlas-'))
  try {
    const out = path.join(dir, 'atlas')
    try {
      execFileSync(blenderBinary(), ['--background', '--factory-startup', '--python-exit-code', '1', '--python', path.join(ROOT, 'tools/creatures/head-atlas.py'), '--', ...args, '--out', out], { stdio: 'pipe' })
    } catch (e) {
      throw new Error(`${id}: head-atlas.py failed\n${e.stderr?.toString() ?? e.message}`)
    }
    const { vmap, uv, index, stats } = JSON.parse(fs.readFileSync(`${out}.json`, 'utf8'))
    /** `src`'s triangles, which start at corner `first` and vertex `base` of the atlas mesh, in their new layout. */
    const relaid = (src, first, base) => {
      const own = [], renumber = new Map()
      const indices = src.indices.map((was, t) => {
        const n = index[first + t]
        if (vmap[n] - base !== was) throw new Error(`${id}: the head atlas lost corner ${first + t} -- head-atlas.py reordered the mesh`)
        if (!renumber.has(n)) { renumber.set(n, own.length); own.push(n) }
        return renumber.get(n)
      })
      const pick = (arr, k) => {
        const o = new arr.constructor(own.length * k)
        own.forEach((n, i) => { for (let j = 0; j < k; j++) o[i * k + j] = arr[(vmap[n] - base) * k + j] })
        return o
      }
      return {
        positions: pick(src.positions, 3), normals: pick(src.normals, 3), uvs: Float32Array.from(own.flatMap((n) => [uv[n * 2], uv[n * 2 + 1]])),
        indices: Uint32Array.from(indices), joints: pick(src.joints, 4), weights: pick(src.weights, 4),
      }
    }
    return {
      mesh: relaid(whole, 0, 0),
      far: far && relaid(far, whole.indices.length, whole.positions.length / 3),
      image: dense && !stats.kept && meta.paletteSnap ? snapPng(`${out}.png`, meta.paletteSnap) : fs.readFileSync(`${out}.png`),
      line: `head ${head.join('+')} x${stats.k}${stats.kept ? ', under the floor: layout kept' : dense ? ' baked' : ''}: ${(stats.headSurface * 100).toFixed(1)}% of the surface takes ${(stats.headUv * 100).toFixed(0)}% of the map,`
        + ` head ${stats.head[0]}->${stats.head[1]} body ${stats.body[0]}->${stats.body[1]}${far ? ` far ${stats.far}` : ''} texels/unit`,
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

/** A sealed-remesh pick's dense TRELLIS mesh and the tier its rig was built from (rigTier), or null for a Tripo pick. */
export function denseSource(id) {
  const state = readState(id)
  const picked = (state.meshes ?? []).find((m) => m.file === state.pickedMesh)
  if (!picked?.lods?.some((l) => l.kind === 'remesh' && l.level === 1)) return null
  return { dense: path.join(workDir(id), 'meshes', state.pickedMesh), tier: path.join(workDir(id), rigTier(id)) }
}

/** A PNG through palette-snap's colour shift, as PNG bytes. */
function snapPng(file, { pairs, strength }) {
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', file]).toString().split(' ').map(Number)
  const rgb = snapRgb(execFileSync('magick', [file, '-depth', '8', 'rgb:-'], { maxBuffer: 1 << 28 }), parsePairs(pairs), strength)
  return execFileSync('magick', ['-size', `${w}x${h}`, '-depth', '8', 'rgb:-', 'png:-'], { input: rgb, maxBuffer: 1 << 28 })
}
