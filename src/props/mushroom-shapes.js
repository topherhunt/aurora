import THREE from '../three-instance.js'
import { LAYER } from '../textures.js'
import { caveMushroomGeometries } from './mushroom-bank.js'

// Every mushroom species as one mesh: a geometry read only for its vertex numbers, and a float texture of what each species does with
// each vertex, so one instanced draw holds them all (design/24-mushrooms.md "One mesh, ten shapes"). Row r of the table is one
// species: MUSHROOM_NAMES in order wearing the forest's cap sheet, then the same five wearing the cave's.

export const FOREST_ROW = 0
export const CAVE_ROW = 5
const ROWS = 10
// Texels per vertex: position and u, normal and v, then atlas layer and whether it is the cap.
const TEXELS = 3

/**
 * `forest` is the bank's geometry per species (mushroom-bank.js). Returns `{ geometry, texture, geometries, bounds }`: `geometry` the
 * shared mesh, `geometries[row]` that species' own real positions and index, for centres, photographs and checks, which the same
 * shaders draw too: each carries `aVert`, and stubs of the instanced attributes hands.js _solo copies.
 */
export function mushroomShapes(forest) {
  const geometries = [...forest, ...caveMushroomGeometries()]
  if (geometries.length !== ROWS) throw new Error(`mushroom-shapes: ${geometries.length} species rows, not ${ROWS}`)
  // The fullest is the one whose species has a ring; the ring is emitted last, so a ringless mesh is a prefix of it.
  const full = geometries.reduce((a, b) => (b.index.count > a.index.count ? b : a))
  const verts = full.getAttribute('position').count
  const data = new Float32Array(verts * TEXELS * ROWS * 4)
  geometries.forEach((g, row) => {
    const p = g.getAttribute('position').array, n = g.getAttribute('normal').array, uv = g.getAttribute('uvProj').array, layer = g.getAttribute('texLayer').array
    for (let i = 0; i < g.index.count; i++) if (g.index.array[i] !== full.index.array[i]) throw new Error(`mushroom-shapes: species row ${row} is not the shared mesh at index ${i}`)
    const capLayer = row < CAVE_ROW ? LAYER.MUSHROOM_CAP : LAYER.MUSHROOM_CAP_CAVE, count = layer.length
    for (let v = 0; v < verts; v++) {
      // A vertex this species lacks sits on its first: triangles of no area.
      const s = v < count ? v : 0, o = (row * verts + v) * TEXELS * 4
      data.set([p[s * 3], p[s * 3 + 1], p[s * 3 + 2], uv[s * 2], n[s * 3], n[s * 3 + 1], n[s * 3 + 2], uv[s * 2 + 1], layer[s], layer[s] === capLayer ? 1 : 0], o)
    }
    if (g.getAttribute('aVert') === undefined) {
      g.setAttribute('aVert', vertexNumbers(count))
      g.setAttribute('aLayerShift', new THREE.InstancedBufferAttribute(new Float32Array(1), 1))
      g.setAttribute('aPropFade', new THREE.InstancedBufferAttribute(new Float32Array(1).fill(1), 1))
    }
  })
  const texture = new THREE.DataTexture(data, verts * TEXELS, ROWS, THREE.RGBAFormat, THREE.FloatType)
  texture.name = 'mushroom-shapes'
  texture.needsUpdate = true

  const bounds = new THREE.Box3()
  for (const g of geometries) {
    g.computeBoundingBox()
    bounds.union(g.boundingBox)
  }
  return { geometry: sharedGeometry(full, bounds), texture, geometries, bounds }
}

/** The shared mesh again with instanced attributes of its own, for another pool. */
export function shapeGeometry(shapes) {
  return sharedGeometry(shapes.geometry, shapes.bounds)
}

function vertexNumbers(n) {
  return new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)
}

function sharedGeometry(src, bounds) {
  const geo = new THREE.BufferGeometry()
  // The shader reads neither, but three compiles a lit material flat-shaded for a geometry with no normals.
  for (const name of ['position', 'normal', 'aVert']) geo.setAttribute(name, src.getAttribute(name))
  geo.setIndex(src.index)
  geo.boundingBox = bounds.clone()
  geo.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere())
  return geo
}

/** The vertex shader's reader: `row` is a GLSL float expression for the instance's row. shapeRead() fills the globals the attributes of a plain mushroom mesh would be, uvProj and texLayer by name. */
export function shapeGlsl(row) {
  return /* glsl */ `
attribute float aVert;
uniform highp sampler2D uShapes;
vec3 shapePos;
vec3 shapeNormal;
vec2 uvProj;
float texLayer;
float shapeCap;
void shapeRead() {
  ivec2 at = ivec2(int(aVert + 0.5) * ${TEXELS}, int(${row} + 0.5));
  vec4 a = texelFetch(uShapes, at, 0);
  vec4 b = texelFetch(uShapes, at + ivec2(1, 0), 0);
  vec4 c = texelFetch(uShapes, at + ivec2(2, 0), 0);
  shapePos = a.xyz;
  shapeNormal = b.xyz;
  uvProj = vec2(a.w, b.w);
  texLayer = c.x;
  shapeCap = c.y;
}
`
}

/**
 * Makes a createPropMaterial material (instancedFade, no layerShift) draw the shapes, the instance's row being `aLayerShift` less
 * `base`. Called before lighting.patch, which chains onto what is here.
 */
export function wearShapes(material, shapes, base) {
  const inner = material.onBeforeCompile, key = material.customProgramCacheKey
  const uShapes = { value: shapes.texture }, uShapeBase = { value: base }
  material.onBeforeCompile = function (shader, renderer) {
    inner.call(this, shader, renderer)
    Object.assign(shader.uniforms, { uShapes, uShapeBase })
    const swap = (from, to) => {
      if (shader.vertexShader.split(from).length !== 2) throw new Error(`mushroom-shapes: the prop vertex shader has "${from}" ${shader.vertexShader.split(from).length - 1} times, not once`)
      shader.vertexShader = shader.vertexShader.replace(from, () => to)
    }
    swap('attribute float texLayer;', '')
    swap('attribute vec2 uvProj;', `attribute float aLayerShift;\nuniform float uShapeBase;${shapeGlsl('aLayerShift - uShapeBase')}`)
    swap('void main() {', 'void main() {\n  shapeRead();')
    swap('#include <beginnormal_vertex>', 'vec3 objectNormal = shapeNormal;')
    swap('#include <begin_vertex>', 'vec3 transformed = shapePos;')
  }
  material.customProgramCacheKey = function () { return `${key.call(this)}-shapes` }
}
