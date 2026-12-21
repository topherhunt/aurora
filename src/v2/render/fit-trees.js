// The fitted low-poly trees (design/52-low-poly-trees.md) standing in for the near trees, for the tree battery
// (perf-suite.js TREE_SUITE). Nothing here loads or draws until `load()`, which only that battery calls.
//
// While a variant is worn, every tree on one of the 3D mesh tiers (LOD0 and LOD1, out to LOD1's edge) is drawn as a
// fitted pine instead, at the same spot, yaw and height. The facades and cards beyond are untouched. The fitted trees have
// no wind, snow or dissolve.

import * as THREE from 'three'
import { gltfLoader } from './critters.js'
import { TREE_TUNING } from './trees.js'

const TREE = 'forest-pine-cone'
/** One triangle a leaf card, and six or eight corners a card. */
export const FIT_VARIANTS = ['blob-3-supported', 'blob-8-supported']
const LEVELS = ['high', 'mid']
/** Metres from the eye where the fitted LOD0 gives way to LOD1, and the share past it a tree holds LOD0. */
export const FIT_LOD0_M = 20
const HYSTERESIS = TREE_TUNING.LOD_HYSTERESIS
// Full forest holds about 114 trees inside LOD1's held edge.
const CAP = 512
// The mesh tiers of the trees' ladder that a variant replaces.
const MESH_TIERS = 2

// A card shrinks to its centre between 12 and 5 degrees from edge-on.
const SHRINK_GLSL = /* glsl */ `
attribute vec3 _centre;
attribute vec3 _facing;
attribute vec2 uv1;
varying vec2 vTileUv;
vec3 fitShrink( vec3 pos, mat4 toView ) {
  vec3 ray = normalize( ( toView * vec4( _centre, 1.0 ) ).xyz );
  float facing = abs( dot( normalize( mat3( toView ) * _facing ), ray ) );
  return mix( _centre, pos, smoothstep( 0.0872, 0.2079, facing ) );
}`

// A branch ribbon turns about its own length to face the eye. _axis is its direction times the signed half width, 0 on the trunk.
const BRANCH_GLSL = /* glsl */ `
attribute vec3 _spine;
attribute vec3 _axis;
vec3 fitBranch( vec3 pos, inout vec3 normal, mat4 toView ) {
  float half_ = length( _axis );
  if ( half_ == 0.0 ) return pos;
  mat3 turn = mat3( toView );
  vec3 eye = normalize( -( toView * vec4( _spine, 1.0 ) ).xyz );
  vec3 across = cross( normalize( turn * _axis ), eye );
  if ( dot( across, across ) < 1e-6 ) return _spine;
  vec3 side = normalize( transpose( turn ) * across );
  normal = normalize( normalize( transpose( turn ) * eye ) + ( half_ > 1e-4 ? side : vec3( 0.0 ) ) );
  return _spine + side * half_;
}`

/** `source` with `from` replaced by `to`; throws when three no longer writes `from`, which would drop the patch in silence. */
function swap(source, from, to) {
  if (!source.includes(from)) throw new Error(`fit-trees: the shader has no "${from}"`)
  return source.replace(from, to)
}

const LAMBERT = '#include <lights_lambert_pars_fragment>'
const wrapDiffuse = (fragment) => swap(fragment, LAMBERT, swap(
  THREE.ShaderChunk.lights_lambert_pars_fragment,
  'saturate( dot( geometryNormal, directLight.direction ) )',
  'saturate( ( dot( geometryNormal, directLight.direction ) + 0.5 ) / 1.5 )',
))

function leafMaterial(source, tile) {
  const material = new THREE.MeshLambertMaterial({ map: source.map, color: source.color, vertexColors: true, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.leafTile = { value: tile }
    let v = swap(shader.vertexShader, '#include <common>', `#include <common>\n${SHRINK_GLSL}`)
    v = swap(v, '#include <uv_vertex>', '#include <uv_vertex>\nvTileUv = uv1;')
    shader.vertexShader = swap(v, '#include <begin_vertex>', '#include <begin_vertex>\ntransformed = fitShrink( transformed, modelViewMatrix * instanceMatrix );')
    let f = swap(shader.fragmentShader, '#include <common>', '#include <common>\nuniform sampler2D leafTile;\nvarying vec2 vTileUv;')
    f = swap(f, '#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= texture2D( leafTile, vTileUv ).rgb;')
    // Both sides of a card light alike: this undoes three's flip of the back face.
    f = swap(f, '#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
    shader.fragmentShader = wrapDiffuse(f)
  }
  material.customProgramCacheKey = () => 'fit-leaves'
  return material
}

function barkMaterial(source) {
  const material = new THREE.MeshLambertMaterial({ map: source.map, color: source.color })
  material.onBeforeCompile = (shader) => {
    let v = swap(shader.vertexShader, '#include <common>', `#include <common>\n${BRANCH_GLSL}`)
    v = swap(v, '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 branchAt = fitBranch( position, objectNormal, modelViewMatrix * instanceMatrix );')
    shader.vertexShader = swap(v, '#include <begin_vertex>', '#include <begin_vertex>\ntransformed = branchAt;')
    shader.fragmentShader = wrapDiffuse(shader.fragmentShader)
  }
  material.customProgramCacheKey = () => 'fit-bark'
  return material
}

export class FitTrees {
  /**
   * @param scene       where the fitted trees are drawn
   * @param trees       the Trees whose near instances they stand in for
   * @param opts.patch  (material, cacheKey): the lighting patch the trees' own materials get
   */
  constructor(scene, trees, { patch }) {
    this.trees = trees
    this.patch = patch
    this.group = new THREE.Group()
    this.group.name = 'v2-trees-fit'
    scene.add(this.group)
    this.loading = null
    /** variant -> level index -> its InstancedMeshes, once loaded. */
    this.meshes = null
    this.worn = null
    this.shown = true
    // The trees drawn at each level, by instance id, and as of the last matrix write.
    this.ids = LEVELS.map(() => [])
    this.written = LEVELS.map(() => [])
    this.levelAt = new Int8Array(trees.maxInstances).fill(-1)
    this.matrices = LEVELS.map(() => new THREE.InstancedBufferAttribute(new Float32Array(CAP * 16), 16).setUsage(THREE.DynamicDrawUsage))
    this._m = new THREE.Matrix4()
    this._p = new THREE.Vector3()
    this._q = new THREE.Quaternion()
    this._s = new THREE.Vector3()
    this._up = new THREE.Vector3(0, 1, 0)
  }

  /** Fetches both variants, once; a failed load rejects and the next call tries again. */
  load() {
    this.loading ??= this._load().catch((err) => {
      this.loading = null
      throw err
    })
    return this.loading
  }

  async _load() {
    const loader = await gltfLoader()
    const tile = await new THREE.TextureLoader().loadAsync(`trees/fit/tiles/${TREE}-leaves.png`)
    tile.flipY = false
    tile.colorSpace = THREE.SRGBColorSpace
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping
    tile.anisotropy = 4
    const files = await Promise.all(FIT_VARIANTS.flatMap((variant) => LEVELS.map(async (level) => (
      { variant, level, scene: (await loader.loadAsync(`trees/fit/${TREE}/${variant}.${level}.glb`)).scene }
    ))))
    const meshes = {}
    for (const { variant, level, scene } of files) {
      const parts = []
      scene.updateMatrixWorld(true)
      scene.traverse((node) => { if (node.isMesh) parts.push(node) })
      const names = parts.map((p) => p.name).sort().join()
      if (names !== 'bark,leaves') throw new Error(`fit-trees: ${variant}.${level} holds meshes "${names}", not bark and leaves`)
      const box = new THREE.Box3().setFromObject(scene)
      meshes[variant] ??= []
      meshes[variant][LEVELS.indexOf(level)] = parts.map((part) => this._mesh(part, tile, variant, level, box.max.y))
    }
    this.meshes = meshes
    this._show()
  }

  _mesh(part, tile, variant, level, height) {
    const leaves = part.name === 'leaves'
    const geometry = part.geometry.applyMatrix4(part.matrixWorld)
    for (const name of leaves ? ['uv1', 'color', '_centre', '_facing'] : ['_spine', '_axis']) {
      if (!geometry.getAttribute(name)) throw new Error(`fit-trees: ${variant}.${level} ${part.name} has no ${name}`)
    }
    const material = leaves ? leafMaterial(part.material, tile) : barkMaterial(part.material)
    this.patch(material, leaves ? 'v2-fit-leaves' : 'v2-fit-bark')
    const mesh = new THREE.InstancedMesh(geometry, material, 1)
    // Every mesh of a level draws the same trees, so they share one matrix buffer.
    mesh.instanceMatrix = this.matrices[LEVELS.indexOf(level)]
    mesh.name = `v2-trees-fit-${variant}-${level}-${part.name}`
    mesh.userData.height = height
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.visible = false
    this.group.add(mesh)
    return mesh
  }

  /** Draw the near trees as `variant` (one of FIT_VARIANTS), or as themselves for null. */
  wear(variant) {
    if (variant !== null && !this.meshes) throw new Error(`fit-trees: ${variant} is not loaded; press "tree trace" or call v2fitTrees.load() first`)
    this.worn = variant
    const { batch, variantCount } = this.trees
    // Layers and not `visible`, which the trees' arena sets itself as its meshes fill and empty.
    for (let g = 0; g < MESH_TIERS * variantCount; g++) {
      for (const mesh of [batch.meshes[g], batch.meshes[batch.twin[g]]]) mesh.layers.mask = variant === null ? 1 : 0
    }
    // The next update writes every matrix: the two variants differ in height.
    for (const w of this.written) w.length = 0
    this._show()
  }

  /** The `trees` row. */
  setShown(on) {
    this.shown = on
    this._show()
  }

  _show() {
    if (!this.meshes) return
    for (const variant of FIT_VARIANTS) {
      this.meshes[variant].forEach((parts, l) => {
        for (const mesh of parts) {
          mesh.count = variant === this.worn ? this.written[l].length : 0
          mesh.visible = this.shown && mesh.count > 0
        }
      })
    }
  }

  /** Sorts the trees on a mesh tier into the fitted levels by their distance from the eye, measured as the trees' own ladder measures it. */
  _sort(camX, camY, camZ) {
    const { trees, ids, levelAt } = this
    for (const list of ids) list.length = 0
    const near2 = FIT_LOD0_M ** 2
    const held2 = (FIT_LOD0_M * (1 + HYSTERESIS)) ** 2
    for (const tile of trees.nearList) {
      for (let k = 0; k < tile.n; k++) {
        const i = tile.ids[k]
        const tier = trees.tierAt[i]
        if (tier < 0 || tier >= MESH_TIERS || trees.rim.isHidden(i)) { levelAt[i] = -1; continue }
        const dy = (trees.instY[i] - camY) * TREE_TUNING.Y_SQUASH
        const d2 = (trees.instX[i] - camX) ** 2 + dy * dy + (trees.instZ[i] - camZ) ** 2
        levelAt[i] = d2 < (levelAt[i] === 0 ? held2 : near2) ? 0 : 1
        ids[levelAt[i]].push(i)
      }
    }
  }

  /** How many trees a variant would replace now, by fitted level. */
  counts(camX, camY, camZ) {
    this._sort(camX, camY, camZ)
    return Object.fromEntries(LEVELS.map((level, l) => [level, this.ids[l].length]))
  }

  /** Once a frame, after the trees' own update. */
  update(camX, camY, camZ) {
    if (this.worn === null) return
    this._sort(camX, camY, camZ)
    let changed = false
    this.ids.forEach((ids, l) => {
      const written = this.written[l]
      if (ids.length === written.length && ids.every((id, k) => id === written[k])) return
      if (ids.length > CAP) throw new Error(`fit-trees: ${ids.length} near trees at ${LEVELS[l]}, over ${CAP}`)
      const { array } = this.matrices[l]
      const { height } = this.meshes[this.worn][l][0].userData
      ids.forEach((id, k) => this._matrix(id, height).toArray(array, k * 16))
      this.matrices[l].needsUpdate = true
      this.written[l] = ids.slice()
      changed = true
    })
    if (changed) this._show()
  }

  /** The tree's own spot, yaw and height. One scale on all axes: the shaders turn cards and branches in the tree's frame. */
  _matrix(id, height) {
    const { instX, instY, instZ, instYaw, instScale, instStretch, unitHeight, variantAt } = this.trees
    const s = instScale[id] * instStretch[id] * unitHeight[variantAt[id]] / height
    this._p.set(instX[id], instY[id], instZ[id])
    this._q.setFromAxisAngle(this._up, instYaw[id])
    return this._m.compose(this._p, this._q, this._s.set(s, s, s))
  }
}
