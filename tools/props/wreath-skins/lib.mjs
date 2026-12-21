// The wreath skins' shared pieces (design/50-christmas.md "Wreath skins"): the shipped wreath read from its GLB, and its front view for the human skins' rasteriser.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readAccessor, readGlb } from '../../creatures/apply-rig-edit.mjs'

export const HERE = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(HERE, '../../..')
export const GLB = path.join(ROOT, 'public/gen-props/items/wreath.glb')
/** The restyled pictures as the image model returned them, kept out of git. */
export const SHEETS = path.join(ROOT, 'tmp/wreath-skins')
/** Metres of the wreath's frame across a picture of it, and the height its middle is at. */
export const SPAN = 0.98
export const MID_Y = -0.015

/** The mesh as the rasteriser reads a body. */
export function readWreath(file = GLB) {
  const { json, bin } = readGlb(file)
  const p = json.meshes[0].primitives[0], a = p.attributes
  const get = (i) => readAccessor(json, bin, i)
  return { positions: get(a.POSITION), normals: get(a.NORMAL), uvs: get(a.TEXCOORD_0), indices: get(p.indices) }
}

/** The wreath in a `px` square, its face to the camera; `az` radians round it. */
export function wreathView(px, az = 0) {
  const s = px / SPAN, sin = Math.sin(az), cos = Math.cos(az)
  return {
    W: px, H: px,
    project(q, i, out) {
      out[0] = px / 2 + (q[i] * cos - q[i + 2] * sin) * s
      out[1] = px / 2 - (q[i + 1] - MID_Y) * s
      out[2] = -q[i] * sin - q[i + 2] * cos
      return out
    },
  }
}
