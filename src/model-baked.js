// The model viewer's player for a creature whose clips are baked in `<id>-anim.bin` and drawn by its layer's own shader: the same
// mesh as the game loads and the same GLSL, one body a view, its `aAnim` a uniform in place of the per-instance attribute.

import THREE from './three-instance.js'
import { loadCritterGlb } from './v2/render/critters.js'
import { CRAB_ANIM_NORMAL, CRAB_ANIM_PARS, CRAB_ANIM_VERTEX, loadCrabAnim } from './v2/render/crab-anim.js'
import { FROG_ANIM_NORMAL, FROG_ANIM_PARS, FROG_ANIM_VERTEX, FROG_CLIPS, loadFrogAnim } from './v2/render/frog-anim.js'

const float = (array, size) => new THREE.BufferAttribute(Float32Array.from(array), size)
// Mesh units a second, for a clip that runs on distance covered and not on time: about a crab's middling scuttle (crabs.js SPEED).
const WALK_PACE = 0.36

const PLAYERS = {
  bogpip: {
    load: loadFrogAnim, sampler: 'uFrogAnim', pars: FROG_ANIM_PARS, normal: FROG_ANIM_NORMAL, vertex: FROG_ANIM_VERTEX,
    clips: (anim) => FROG_CLIPS.map((name) => anim[name]),
    bind(geo, asset) { geo.setAttribute('skinIndex', float(asset.skinIndex, 4)); geo.setAttribute('skinWeight', float(asset.skinWeight, 4)) },
  },
  'shore-crab': {
    load: loadCrabAnim, sampler: 'uCrabAnim', pars: CRAB_ANIM_PARS, normal: CRAB_ANIM_NORMAL, vertex: CRAB_ANIM_VERTEX,
    clips: (anim) => anim.clips,
    bind(geo, asset, anim, lod) {
      if (anim.tiers[lod].length !== asset.pos.length / 3) throw new Error(`models: the crab's animation binds ${anim.tiers[lod].length} vertices of LOD${lod}, which has ${asset.pos.length / 3}`)
      geo.setAttribute('aBone', float(anim.tiers[lod], 1))
    },
  },
}

/** Model `m`'s tier `lod`, drawn from the file at `url`: `{ clips, body(clip, material) }`, a body playing `clip` in a loop. */
export async function loadBaked(m, url, lod) {
  const player = PLAYERS[m.id]
  if (!player) throw new Error(`models: ${m.baked} has no player in model-baked.js`)
  const [pick, anim] = await Promise.all([loadCritterGlb(m.glb), player.load(m.baked)])
  // A rung is moved as its pick is: the clips are baked about the pick's feet.
  const asset = url === m.glb ? pick : await loadCritterGlb(url, { origin: pick.origin })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', float(asset.pos, 3))
  geo.setAttribute('normal', float(asset.nrm, 3))
  geo.setAttribute('uv', float(asset.uv, 2))
  geo.setIndex(asset.idx)
  player.bind(geo, asset, anim, lod)
  geo.computeBoundingSphere()

  const clips = player.clips(anim)
  // The rows a clip fills: its frames, and in some files the first again after the last.
  const rowsOf = (clip) => Math.min(...clips.map((c) => c.base).filter((b) => b > clip.base), anim.rows) - clip.base
  const body = (clip, proto) => {
    const at = { value: new THREE.Vector4(clip.base, clip.base, 0, 1) }
    const material = proto.clone()
    material.map = asset.map
    material.onBeforeCompile = (shader) => {
      shader.uniforms[player.sampler] = { value: anim.texture }
      shader.uniforms.aAnim = at
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${player.pars.replace('attribute vec4 aAnim;', 'uniform vec4 aAnim;')}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${player.normal}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${player.vertex}`)
    }
    material.customProgramCacheKey = () => `baked-${m.id}`
    const mesh = new THREE.Mesh(geo, material)
    mesh.frustumCulled = false
    mesh.userData.baked = true
    const seconds = clip.seconds || clip.cycle / WALK_PACE
    const rows = rowsOf(clip)
    return {
      root: new THREE.Group().add(mesh), baked: { clip, at: at.value },
      // Room for limbs flung past the rest pose.
      frame: { center: geo.boundingSphere.center.clone(), radius: geo.boundingSphere.radius * 1.2 },
      tick(t) {
        const f = ((t / seconds) % 1) * clip.frames, r = Math.floor(f)
        at.value.set(clip.base + r, clip.base + ((r + 1) % rows), f - r, 1)
      },
      dispose() { material.dispose() },
    }
  }
  return { clips, body }
}
