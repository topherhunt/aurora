// ---------------------------------------------------------------------------
// What the small Tripo creatures scattered in the world share: loading a shipped
// GLB into plain geometry arrays, walking a tile grid around the player, the
// LOD ladder a creature steps down as it shrinks in her view, and the cross
// card a creature may be drawn as instead -- see the notes at each. The
// scatters themselves are frogs.js, crabs.js and butterflies.js.
// ---------------------------------------------------------------------------

import THREE from '../../three-instance.js'
import { HEAD_EYE_GLSL } from '../../head-eye.js'
import { cullTripoBackfaces } from '../../tripo-culling.js'
import { TEX_SIZE } from '../../textures.js'
import { PROP_FADE_SECONDS, getPropClock, setPropFadeTimerAt, setPropSolidAt } from '../../material.js'
import { SUPERSAMPLE, downsample, dilate } from '../../props/impostor.js'
import { CardHash, bakedCard, cardsOn, keepCard } from '../../props/card-cache.js'

// What tools/creatures/ship.mjs writes for each critter, relative to the page like avatar.js's URLs: the pick, and its ladder as critterLodUrl.
export const CRITTER_GLB = {
  // Skinned, with its clips baked beside it (tools/creatures/ship-frog.mjs, frog-anim.js).
  frog: 'creatures/bogpip.glb',
  crab: 'creatures/shore-crab.glb',
  butterfly: 'creatures/meadow-butterfly.glb',
  grasshopper: 'creatures/meadow-grasshopper.glb',
  // Three skinned tiers over one skin, with its clips (tools/creatures/ship-spider.mjs); no -lod ladder beside it.
  spider: 'creatures/birch-spider.glb',
  // The wandering quadrupeds (tools/creatures/ship-quadruped.mjs): three skinned
  // tiers over one skin and the whole clip library each; no -lod ladder beside
  // them. See render/wildlife.js and render/puppet.js.
  stag: 'creatures/moor-stag.glb',
  fox: 'creatures/red-fox.glb',
  hare: 'creatures/snow-hare.glb',
  // The biped above the snow line (tools/creatures/ship-biped.mjs): the same shape, with the human clip library. See render/snowmen.js.
  snowman: 'creatures/abominable-snowman.glb',
  // The village biped (ship-biped.mjs too): the human library. See render/leafkin.js.
  leafkin: 'creatures/leafkin.glb',
  // The hand-rigged skeleton (tools/creatures/rig-skeleton.mjs), the human library. See render/skeletons.js.
  boneFriend: 'creatures/bone-friend.glb',
  // The four-legged dragon (tools/creatures/ship-dragon.mjs), on its own dragon clip library. See render/dragons.js.
  dragon: 'creatures/azure-dragon.glb',
  // The cave's sleeping boulder (tools/creatures/ship-lithian.mjs), on its own lithian clip library. See render/lithians.js.
  lithian: 'creatures/lithian.glb',
  // The crystal lizard (tools/creatures/ship-chimeskink.mjs), on the lizard clip library. See render/chimeskinks.js.
  chimeskink: 'creatures/chimeskink.glb',
  // The cave's wild card (tools/creatures/ship-rumpus.mjs), on its own rumpus clip library. See render/rumpuses.js.
  rumpus: 'creatures/rumpus.glb',
}
export const critterLodUrl = (url, level) => url.replace(/\.glb$/, `-lod${level}.glb`)

export async function gltfLoader() {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  return new GLTFLoader()
}

/**
 * A shipped Tripo creature as one baked geometry: the single mesh's node
 * transform applied, feet moved to y = 0, horizontal centre at the origin --
 * or moved by `origin`, the move the result reports, so a ladder tier lands
 * in register with its pick. The result has the shape `setCritterAsset` takes
 * -- plain arrays plus the colour map (tools/creatures/ship.mjs) -- so a gate
 * can build the same thing by hand.
 *
 * Tripo normalises the longest axis to about one unit, so `span` (the longer
 * horizontal extent) is what a caller divides its metres by to scale the
 * creature. Every shipped critter faces +X after its node transform, which
 * ship.mjs turns by the roster's faceTurnDeg to make so.
 */
export async function loadCritterGlb(url, { origin = null } = {}) {
  const loader = await gltfLoader()
  const gltf = await loader.loadAsync(url)
  cullTripoBackfaces(gltf.scene)
  gltf.scene.updateMatrixWorld(true)
  const meshes = []
  gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o) })
  if (meshes.length !== 1) throw new Error(`${url}: expected one mesh, found ${meshes.length}`)
  const mesh = meshes[0]
  const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
  if (!geo.index) throw new Error(`${url}: mesh is not indexed`)
  for (const name of ['position', 'normal', 'uv']) {
    if (!geo.getAttribute(name)) throw new Error(`${url}: mesh has no ${name} attribute`)
  }
  geo.computeBoundingBox()
  const box = geo.boundingBox
  // Centred over its feet; or moved as given, which is how a ladder tier follows its pick.
  const move = origin ?? [-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2]
  geo.translate(...move)
  const mat = mesh.material
  const map = mat.map
  if (!map) throw new Error(`${url}: material has no base colour map`)
  // The raw Tripo pick carries its 2048 ORM and normal maps too, which the loader would already have decoded by now.
  if (mat.roughnessMap || mat.metalnessMap || mat.normalMap) throw new Error(`${url}: carries Tripo's raw maps -- run tools/creatures/ship.mjs`)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  mat.dispose()
  // A skinned creature's bone influences (a baked animation's, e.g. frog-anim.js), or null.
  const si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight')
  return {
    pos: geo.getAttribute('position').array,
    nrm: geo.getAttribute('normal').array,
    uv: geo.getAttribute('uv').array,
    idx: Array.from(geo.index.array),
    skinIndex: si ? Float32Array.from(si.array) : null,
    skinWeight: sw ? Float32Array.from(sw.array) : null,
    map,
    origin: move,
  }
}

// ---------------------------------------------------------------------------
// THE GLINT. A Tripo creature that sits wet in the air -- the frogs, the
// crabs; not the fish, which are under the water whose surface does their
// shining for them -- wears a Standard material with a hand-set uniform
// roughness and metalness 0, not the Lambert everything else wears: the extra
// term is the sun's GGX lobe on wet skin or shell. The roughness is uniform by
// decision: Tripo's per-texel roughness map was tried here and is too
// inaccurate to ship (design/27-creature-pipeline.md). The lobe is scaled by
// GLINT: the full lobe catches an edge -- a jaw, a rim -- harder than wet
// reads, and half of it does not. No environment map exists, so the indirect
// specular is nothing and the glint is the sun's alone; lighting.js gates it
// with the same shadow as the diffuse.
// ---------------------------------------------------------------------------

export const GLINT = 0.5

/** Splice the glint scale into a Standard material's fragment shader, from its onBeforeCompile. */
export function glint(shader) {
  shader.fragmentShader = shader.fragmentShader
    // lighting.js splices its shadow multiply into the same slot, ahead of this line; the two commute.
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.directSpecular *= ${GLINT.toFixed(2)};`)
}

// ---------------------------------------------------------------------------
// THE HUE. One Tripo mesh wears one colour map, so without this every frog on
// a bank is the same frog. Each instance carries its own turn round the colour
// wheel in `aHue` (radians, either way), applied to the sampled map in the
// fragment stage as a rotation about the grey axis in linear RGB, so a green
// frog's neighbour is olive and the next one brown; the frogs' instanceColor
// tint and the fish's brightness ride on top through three's own vColor. The
// card wears it too, so a creature keeps its colour when it goes far.
// ---------------------------------------------------------------------------

/** The turn of `diffuseColor` by `vHue` radians about the grey axis, shared by every program that wears `aHue`. */
export const HUE_FRAGMENT = /* glsl */ `
  {
    const vec3 hueK = vec3( 0.57735027 );
    float hueC = cos( vHue );
    float hueS = sin( vHue );
    diffuseColor.rgb = max( vec3( 0.0 ), diffuseColor.rgb * hueC + cross( hueK, diffuseColor.rgb ) * hueS + hueK * dot( hueK, diffuseColor.rgb ) * ( 1.0 - hueC ) );
  }`

/** The per-channel multiply that takes linear `mean` where HUE_FRAGMENT's turn by `radians` would: exact for that one colour, near it for a picture of one hue. For a card in a pool that carries instanceColor and no aHue. */
export function hueTurnTint(mean, radians, out) {
  if (!(mean.r > 0 && mean.g > 0 && mean.b > 0)) throw new Error(`hueTurnTint: a mean channel is 0 (${mean.r}, ${mean.g}, ${mean.b})`)
  const c = Math.cos(radians)
  const s = Math.sin(radians) * 0.57735027
  const grey = ((mean.r + mean.g + mean.b) / 3) * (1 - c)
  return out.setRGB(
    Math.max(0, mean.r * c + (mean.b - mean.g) * s + grey) / mean.r,
    Math.max(0, mean.g * c + (mean.r - mean.b) * s + grey) / mean.g,
    Math.max(0, mean.b * c + (mean.g - mean.r) * s + grey) / mean.b
  )
}

/**
 * Splice the hue turn into a material's shaders, from its onBeforeCompile. The
 * turn is PER INSTANCE and the mesh must carry an `aHue` instanced attribute:
 * that is what keeps a varied scatter on one material and one draw. A creature
 * drawn as a skinned mesh of its own gets no hue at all, a uniform being the
 * only place it could sit and a uniform costing a material an animal --
 * puppet.js makePuppetMaterials says the rest.
 */
export function hueVary(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aHue;\nvarying float vHue;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHue = aHue;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vHue;')
    .replace('#include <map_fragment>', `#include <map_fragment>\n${HUE_FRAGMENT}`)
}

/** The `aHue` attribute for `n` instances, set on the mesh's geometry and returned for the caller to write. */
export function makeHueAttribute(mesh, n) {
  const hue = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)
  hue.setUsage(THREE.DynamicDrawUsage)
  mesh.geometry.setAttribute('aHue', hue)
  return hue
}

/**
 * The asset onto an InstancedMesh's (empty) geometry. Returns the baked bounds
 * the caller sizes and seats the creature by: `span` is the longer horizontal
 * extent, `height` the top of the mesh over its feet.
 */
export function setCritterAsset(mesh, material, asset, label) {
  const n = asset.pos.length / 3
  if (asset.uv.length !== n * 2 || asset.nrm.length !== n * 3) throw new Error(`${label}: asset attribute lengths disagree`)
  const geo = mesh.geometry
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(asset.pos), 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(asset.nrm), 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(asset.uv), 2))
  geo.setIndex(asset.idx)
  geo.computeBoundingBox()
  // A sphere computed while the geometry was empty (radius -1) culls every later photograph of it into an empty card.
  geo.computeBoundingSphere()
  const b = geo.boundingBox
  if (asset.map) {
    material.map = asset.map
    material.needsUpdate = true
  }
  mesh.visible = true
  return { span: Math.max(b.max.x - b.min.x, b.max.z - b.min.z), height: b.max.y - b.min.y, halfX: (b.max.x - b.min.x) / 2, halfZ: (b.max.z - b.min.z) / 2 }
}

// ---------------------------------------------------------------------------
// THE LOD LADDER, THE SAME ONE FOR EVERY CREATURE IN THE WORLD. A thing that
// moves -- turns, hops, is seen from every side -- is drawn as its mesh at
// every distance, stepping down its decimated tiers as it shrinks in her view.
// The rungs are APPARENT SIZE: tier 0 holds until the body subtends less than
// LOD_DEG of arc, and each rung after it holds until half the arc of the one
// above, which is twice the distance. LOD_RUNGS mesh rungs, so a body is drawn
// as a mesh out to an eighth of LOD_DEG. For a 2.2 m stag that is 10, 20, 40,
// 80 m; for a 1.4 m fox 6, 13, 25, 50; for a 0.5 m hare 2.2, 4.5, 9, 18.
//
// Arc and body-count are the same ladder -- a body subtends LOD_DEG at a fixed
// number of its own lengths away -- but degrees are the units the eye works in,
// so that is the dial.
//
// SIZE IS THE BODY'S LARGEST EXTENT, whichever axis that is -- a stag's length,
// a snowman's height -- because that is what fills her view. Each layer works
// out its own creature's and passes it in; nothing here guesses.
//
// A rung is left only past its edge by LOD_HYSTERESIS, in either direction, so
// a creature standing on a threshold does not flicker between two meshes as her
// head moves. Culling is the same rule with nothing under it, and a culled
// creature stops being simulated too: past CULL_KEEP of the cull range a layer
// that remembers where its creatures wandered to may forget, and place the next
// one from home. The cost of a low rung is a mesh that still reads as its animal
// at its size, which is the decimator's job (src/mesh/decimate.js), not a card's.
//
// ONE MORE RUNG, AS A CARD, IS OPTIONAL. A layer that passes CARD_RUNGS instead
// of LOD_RUNGS hangs a further doubling under the mesh rungs -- twice the mesh
// cull, 160 m for that stag -- where the creature is drawn as a single spun
// quad (SPUN_VIEWS below) instead of a mesh with a skeleton on it. At that
// distance the body is a dozen pixels tall and a photograph of it is
// indistinguishable from the mesh, so what the rung buys is presence: an animal
// that was already there as she walked toward it rather than one that appeared
// out of nothing at the mesh cull. `cullRange` and `forgetRange` take the same
// count, so a card layer's cull and forget are measured from the card rung and
// the whole ladder moves together.
//
// THE CROSS CARD, further below, is the other kind of card: a creature seen in
// one fixed pose from one side -- the crab, clinging to its rock -- drawn on two
// crossed quads under the mesh's own matrix rather than turned to her.
// ---------------------------------------------------------------------------

// Mesh rungs on the ladder, and so skinned tiers a shipped creature carries.
export const LOD_RUNGS = 4
// The ladder with the spun card rung under it, for a layer that draws one.
export const CARD_RUNGS = LOD_RUNGS + 1
// The arc a body has shrunk to when tier 0 gives way. Each rung below it holds
// to half the arc of the one above, so each reaches LOD_STEP times as far.
export const LOD_DEG = 12.7
export const LOD_STEP = 2
// How far past a rung a creature must go before it leaves it, and how far short before it comes back.
export const LOD_HYSTERESIS = 0.1
// Rung k's reach over rung 0's, for critterTier; more rungs than any ladder has.
const POW2 = Float64Array.from({ length: 8 }, (_, k) => LOD_STEP ** k)
// How far past the cull a placement is worth remembering, as a fraction of the cull range.
export const CULL_KEEP = 1.5

/** The distance at which a body of `size` metres subtends `deg` of arc. */
export const distAt = (size, deg) => size / (2 * Math.tan((deg * Math.PI) / 360))
/** How far a body of `size` metres is drawn at rung `k`, and at the last rung how far it is drawn at all. */
export const lodReach = (size, k) => distAt(size, LOD_DEG) * LOD_STEP ** k
/** Past this a creature is neither drawn nor simulated. */
export const cullRange = (size, rungs = LOD_RUNGS) => lodReach(size, rungs - 1)
/** And past this its layer may forget where it had wandered to. */
export const forgetRange = (size, rungs = LOD_RUNGS) => cullRange(size, rungs) * CULL_KEEP

/**
 * The rung a body of `size` metres at `dist` metres is drawn at, given the rung
 * it was last drawn at. `rungs` is how many the creature has -- a layer with a
 * shorter ladder than LOD_RUNGS passes its own count -- and the return is
 * `rungs` for a body past the last of them, meaning not drawn. `prev` of -1 is
 * no rung yet, and takes the edges as they are.
 */
export function critterTier(size, dist, prev, rungs = LOD_RUNGS) {
  if (rungs > POW2.length) throw new Error(`critterTier: ${rungs} rungs is more than the ${POW2.length} the step table holds`)
  return ladderTier(distAt(size, LOD_DEG), POW2, rungs, dist, prev)
}

/**
 * The same, for a ladder whose rungs are not evenly spaced: rung k holds to
 * `base * steps[k]` metres. The static props draw two mesh tiers and a card
 * (deadwood.js, bones.js) and want the card's reach where the animals' is,
 * so their steps run 1, 2, 16 rather than doubling. The hysteresis rule is
 * the one rule, here, for every ladder in the world.
 */
export function ladderTier(base, steps, rungs, dist, prev) {
  for (let k = 0; k < rungs; k++) {
    const reach = base * steps[k]
    // The edge, pushed away from the rung it is on so crossing it takes a real move.
    const edge = k === prev ? reach * (1 + LOD_HYSTERESIS) : k === prev - 1 ? reach * (1 - LOD_HYSTERESIS) : reach
    if (dist <= edge) return k
  }
  return rungs
}

// ---------------------------------------------------------------------------
// THE TINT ROW (`critter LOD tint`): a flat colour a tier -- green, yellow,
// orange, red for the four mesh tiers, blue for a card -- so which tier a body
// is drawing on is a thing she can see from across the meadow rather than
// guess at. Halving triangles on a smooth mesh barely moves the silhouette,
// which is the whole point of an LOD and also why a swap is unverifiable by
// eye without this. A creature shipped as one mesh (a fish, a grasshopper, the
// spiders' single tier) wears the colour of the tier it ships.
//
// Two ways in, by what the material is. Meshes that share ONE material across
// their tiers -- a puppet's skinned tiers, the frogs' instanced tiers -- are
// swapped onto TIER_TINTS[k], unlit and flat, instance colour ignored. A
// material whose vertex work IS the silhouette -- a card's spin and cutout, a
// spider's legs, a fish's swim -- keeps its program and paints over its final
// colour through tierTintSplice(), a uniform per tier switched by the row.
// Painted after dithering, so like TIER_TINTS it takes no haze or night.
// ---------------------------------------------------------------------------
const TIER_TINT_HEX = [0x4caf50, 0xffd54f, 0xff9800, 0xe53935, 0x42a5f5]
/** The tier index a card wears: the one under the mesh rungs. */
export const CARD_TIER = LOD_RUNGS
export const TIER_TINTS = TIER_TINT_HEX.map((color) => {
  const m = new THREE.MeshBasicMaterial({ color })
  m.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '') }
  m.customProgramCacheKey = () => 'tier-tint'
  return m
})
// sRGB components and the switch: painted onto the encoded output, so no colour management applies.
const TIER_TINT_UNIFORMS = TIER_TINT_HEX.map((hex) => ({ value: new THREE.Vector4(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, 0) }))
let tierTint = false

/** Flat-colour every creature by the tier it is drawing, for confirming the ladder by walking it. */
export function setTierTint(on) {
  tierTint = on
  for (const u of TIER_TINT_UNIFORMS) u.value.w = on ? 1 : 0
}
export const tierTintOn = () => tierTint

/** Splice the tint of tier `k` over a material's output, from its onBeforeCompile; `only`, a GLSL bool, narrows it to the fragments that are a creature's. */
export function tierTintSplice(shader, k, only = null) {
  if (!(k >= 0 && k < TIER_TINT_UNIFORMS.length)) throw new Error(`tierTintSplice: no tint for tier ${k}`)
  shader.uniforms.uTierTint = TIER_TINT_UNIFORMS[k]
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec4 uTierTint;')
    .replace('#include <dithering_fragment>', `#include <dithering_fragment>\nif ( uTierTint.w > 0.5${only === null ? '' : ` && ${only}`} ) gl_FragColor.rgb = uTierTint.xyz;`)
}

// ---------------------------------------------------------------------------
// THE CROSS CARD. Past CARD_M from her head a creature is drawn as two quads
// crossed at its body's middle, each the mesh photographed off the loaded GLB
// from one of the VIEWS below -- the side on the XY plane, the front on the YZ
// plane, the top on the XZ plane -- under the SAME instance matrix as the mesh, so a
// card sits, tilts, turns and swells exactly as the body it stands in for; it
// is not turned to the camera. Both quads are double-sided, and a quad's back
// face shows its picture mirrored: the true other side of a bilateral animal
// on the side quad, the belly where the back should be under the top one.
//
// The card is a cutout (alphaTest). Its normals are all straight up and the
// double-sided flip is undone, so both planes and both faces of each take the
// same light and the seam between them is not a step in brightness.
//
// A card may also be ONE quad: a creature that is flat against whatever it
// stands on and is seen from above it -- the spider on its trunk -- wants only
// the top view, and a side quad would stand out of the bark edge-on.
// ---------------------------------------------------------------------------
// Metres to the crab's mesh edge, and so its card's start (crabs.js).
export const CARD_M = 10.4
// The bake: each view is TEX_SIZE px square, side by side in the order the views are listed; the picture frames the body with this margin each side so the alpha edge is not the texel edge.
const CARD_MARGIN = 0.06

// The spun card's vertex work: turn the quad about the instance's own Y to face
// her, in object space so the instance matrix lands it exactly. Spun about Y and
// not about the view axis, because a card spun spherically LIES DOWN as she
// looks along it from above -- a standing animal seen from a ridge would tip its
// nose at her -- and a body that stands on the ground wants the ground's up.
//
// `mixed` gates the spin per VERTEX on an `aSpin` attribute (1 spun, 0 left
// where the instance matrix put it), for a card that is one spun quad and one
// fixed quad in the same geometry (setSpunTopCard). `uv` names the varying whose x
// the yaw mirrors. `tilt`, a GLSL float expression, pitches the quad about its
// base toward an eye above it by that fraction of the eye's elevation, as
// material.js's billboardVertex does for the tree cards: a plant card wants it,
// a standing animal does not.
export const billboardVertex = (mixed, uv = 'vMapUv', tilt = null) => /* glsl */ `
  {
    vec4 bbOrigin = instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
    vec4 bbAxis = instanceMatrix * vec4( 1.0, 0.0, 0.0, 0.0 );
    bbOrigin = modelMatrix * bbOrigin;
    bbAxis = modelMatrix * bbAxis;
    vec2 bbA = normalize( vec2( bbAxis.x, bbAxis.z ) );
    // Degenerate only with her exactly on the axis, where any facing is right.
    vec2 bbTo = ${HEAD_EYE_GLSL}.xz - bbOrigin.xz;
    float bbLen = length( bbTo );
    vec2 bbF = bbLen > 1e-4 ? bbTo / bbLen : vec2( 0.0, 1.0 );${tilt ? `
    // Local +Z is what the spin turns to face her, so a negative pitch leans the top away.
    float bbPitch = atan( bbOrigin.y - ${HEAD_EYE_GLSL}.y, bbLen ) * ( ${tilt} );
    vec2 bbPC = vec2( cos( bbPitch ), sin( bbPitch ) );
    transformed.yz = vec2( transformed.y * bbPC.x - transformed.z * bbPC.y, transformed.y * bbPC.y + transformed.z * bbPC.x );` : ''}
    // Screen-right in world XZ, then the rotation taking the instance's yaw onto it: bbR * conj(bbA).
    vec2 bbR = vec2( bbF.y, -bbF.x );
    vec2 bbC = vec2( bbR.x * bbA.x + bbR.y * bbA.y, bbR.y * bbA.x - bbR.x * bbA.y );
    vec2 bbSpun = vec2( transformed.x * bbC.x - transformed.z * bbC.y, transformed.x * bbC.y + transformed.z * bbC.x );
    ${mixed ? 'transformed.xz = mix( transformed.xz, bbSpun, aSpin );' : 'transformed.xz = bbSpun;'}
    // The yaw the spin threw away picks which way the picture reads: two silhouettes from one bake, stable per instance.
    if ( bbA.x < 0.0 ${mixed ? '&& aSpin > 0.5' : ''}) ${uv}.x = 1.0 - ${uv}.x;
  }`

// A card that keeps the side view along the body's own heading, so the animal reads as facing the way it walks from
// every side. It turns about Y only as far as keeps its normal within 45 degrees of her (no edge-on sliver), choosing
// the nearer of the two such turns; the picture is never mirrored.
export const HEADING_CARD_VERTEX = /* glsl */ `
  {
    vec4 bbOrigin = modelMatrix * ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) );
    vec4 bbAxis = modelMatrix * ( instanceMatrix * vec4( 1.0, 0.0, 0.0, 0.0 ) );
    vec2 bbA = normalize( bbAxis.xz );
    vec2 bbTo = ${HEAD_EYE_GLSL}.xz - bbOrigin.xz;
    float bbLen = length( bbTo );
    vec2 bbF = bbLen > 1e-4 ? bbTo / bbLen : vec2( 0.0, 1.0 );
    vec2 bbN = vec2( -bbA.y, bbA.x );
    float bbD = dot( bbN, bbF );
    if ( abs( bbD ) < 0.70710678 ) {
      vec2 bbP = vec2( -bbF.y, bbF.x );
      float bbSide = dot( bbN, bbP ) >= 0.0 ? 1.0 : -1.0;
      // Only the F half flips with the face she sees; negating the P half too would swing the nose past her, 135 degrees off.
      vec2 bbN2 = 0.70710678 * ( ( bbD >= 0.0 ? bbF : -bbF ) + bbSide * bbP );
      vec2 bbA2 = vec2( bbN2.y, -bbN2.x );
      vec2 bbC = vec2( bbA2.x * bbA.x + bbA2.y * bbA.y, bbA2.y * bbA.x - bbA2.x * bbA.y );
      transformed.xz = vec2( transformed.x * bbC.x - transformed.z * bbC.y, transformed.x * bbC.y + transformed.z * bbC.x );
    }
  }`
// What a `mixed` material declares at <common>, ahead of the body at <begin_vertex>.
export const SPIN_ATTRIBUTE = 'attribute float aSpin;'

/**
 * A pooled card's dissolve as one signed number, in FADE_FRAGMENT's terms: POSITIVE keeps that share of the pixel hash's low side, NEGATIVE of its high side, 1 is whole. The card cross-dissolves against a puppet whose cut the layer drives frame by frame, so the two must read the same number on the same frame or the silhouette thins: the pool decodes a held share only for the low side (material.js FADE_DECODE), so the stamp is back-dated to decode to `fade` this frame, and is rewritten every frame the dissolve runs.
 */
export function setCardFadeAt(view, id, fade) {
  if (fade === 1) return setPropSolidAt(view, id)
  // FADE_DECODE eases p to p * (2 - p): a fade-out stamp decodes to 1 - eased, a fade-in to -eased.
  const p = 1 - Math.sqrt(1 - (fade >= 0 ? 1 - fade : -fade))
  setPropFadeTimerAt(view, id, getPropClock() - p * PROP_FADE_SECONDS, fade < 0)
}

/** The picture's extents in the unit mesh's frame: the body's box grown by CARD_MARGIN, feet a little below y = 0. */
export function critterCardExtents({ halfX, halfZ, height }) {
  const grow = 1 + 2 * CARD_MARGIN
  return { hx: halfX * grow, hz: halfZ * grow, y0: (height / 2) * (1 - grow), y1: (height / 2) * (1 + grow) }
}

// The crab's card is its top alone: a crab is seen from above, clinging to a rock, and a side quad would show flat-on.
export const CRAB_VIEWS = ['top']

/**
 * One view's camera, in the unit mesh's frame: where it stands (ten units out
 * from the body's middle, `at`), which way is up in its picture, and its
 * orthographic frame -- half-width `w`, `top` and `bottom` along `up`. The
 * quad for the view is this same frame laid in the world, so the picture and
 * the quad agree by construction: see cardCorner.
 */
function cardView(name, { hx, hz, y0, y1 }) {
  const yMid = (y0 + y1) / 2
  const at = new THREE.Vector3(0, yMid, 0)
  const y = new THREE.Vector3(0, 1, 0)
  switch (name) {
    // From +Z: +X to the right.
    case 'side': return { at, from: new THREE.Vector3(0, yMid, 10), up: y, w: hx, top: y1 - yMid, bottom: y0 - yMid }
    // From above, laid flat at the body's middle: +X to the right, -Z up the picture.
    case 'top': return { at, from: new THREE.Vector3(0, yMid + 10, 0), up: new THREE.Vector3(0, 0, -1), w: hx, top: hz, bottom: -hz }
    // Head on, from +X: -Z to the right. Crossed with 'side' this is the card a standing animal wants, where 'top' would be a plate lying in its back.
    case 'front': return { at, from: new THREE.Vector3(10, yMid, 0), up: y, w: hz, top: y1 - yMid, bottom: y0 - yMid }
    default: throw new Error(`critter card: no view named ${name}`)
  }
}

/** The world point at picture coordinates (u, v) of a view, u 0..1 left to right and v 0..1 bottom to top -- three's camera basis, so `right` is up x (from - at). */
function cardCorner(view, u, v, out) {
  const right = new THREE.Vector3().subVectors(view.from, view.at).normalize()
  right.crossVectors(view.up, right)
  return out.copy(view.at)
    .addScaledVector(right, (2 * u - 1) * view.w)
    .addScaledVector(view.up, view.bottom + (view.top - view.bottom) * v)
}

/** One or two views make a card; anything else is a mistake, not a bigger card. */
function checkViews(views) {
  if (!Array.isArray(views) || views.length < 1 || views.length > 2) throw new Error('critter card: a card is one or two quads')
}

/**
 * The quads, one per view, onto a card InstancedMesh's (empty) geometry, sized
 * to `bounds` from setCritterAsset. Each quad reads its view's strip of the
 * picture, 1 / n of its width where n is the count of views.
 */
export function setCritterCard(mesh, bounds, views) {
  checkViews(views)
  const n = views.length
  const ext = critterCardExtents(bounds)
  const pos = []
  const uv = []
  const nrm = []
  const p = new THREE.Vector3()
  views.forEach((name, f) => {
    const view = cardView(name, ext)
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      cardCorner(view, u, v, p)
      pos.push(p.x, p.y, p.z)
      uv.push((f + u) / n, v)
      nrm.push(0, 1, 0)
    }
  })
  const geo = mesh.geometry
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2))
  geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7].slice(0, 6 * n))
  geo.computeBoundingBox()
}

// A card that is one quad turned to her in the vertex shader (createGenPropMaterial's `billboard`): the side view, as wide as the piece's widest side, since it stands in for every side.
export const SPUN_VIEWS = ['side']
export const spunBounds = (b) => ({ ...b, halfX: Math.max(b.halfX, b.halfZ) })

// A card that is BOTH: the side view spun to her about the instance's Y and the
// top view lying flat where the instance matrix put it, four triangles. The
// dragons' roost wears it (roosts.js): a low round mound whose one profile
// stands in for every side and whose plan is the thing she sees from a wing or
// a summit, where a spun quad alone would be a plate on edge.
export const SPUN_TOP_VIEWS = ['side', 'top']

/**
 * SPUN_TOP_VIEWS' quads onto a card mesh, with the `aSpin` vertex attribute a
 * `mixed` billboard material (createGenPropMaterial) gates the spin on: 1 on
 * the side quad, 0 on the top.
 */
export function setSpunTopCard(mesh, bounds) {
  setCritterCard(mesh, spunBounds(bounds), SPUN_TOP_VIEWS)
  mesh.geometry.setAttribute('aSpin', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 1, 0, 0, 0, 0]), 1))
}

// A card for a thing lying along its own Z: its length, seen from beside it.
export const AXIS_VIEWS = ['front']

/**
 * Photograph the loaded creature for its card: each view the quads of `views`
 * show, orthographic and unlit (the card is lit where it is drawn, like the
 * mesh), supersampled and dilated like the props' impostors, side by side in
 * one TEX_SIZE-high texture. Needs the renderer, so the world calls it once the
 * GLB has landed.
 *
 * `subject` is either the BufferGeometry to photograph -- wrapped here in an
 * unlit Mesh over `map` -- or an Object3D ALREADY POSED AND ALREADY WEARING ITS
 * OWN unlit material. The second form is what a skinned creature needs: its
 * vertices sit wherever the rig left them and mean nothing until the bones move
 * them, so a plain Mesh over a skinned geometry photographs a heap.
 *
 * A production build serves the strip from card-cache.js when it was baked at
 * deploy. The key reads a map's size and name, not its pixels.
 */
export function bakeCritterCard(renderer, subject, map, bounds, views) {
  const geometry = subject.isBufferGeometry ? subject : null
  if (geometry && !map) throw new Error('bakeCritterCard: the asset has no colour map to photograph')
  checkViews(views)
  // Without the cut an opaque material writes a cutout map's clear texels as alpha 1, baking them in as black.
  const material = geometry ? new THREE.MeshBasicMaterial({ map, toneMapped: false, alphaTest: 0.5 }) : null
  const scene = new THREE.Scene()
  scene.add(geometry ? new THREE.Mesh(geometry, material) : subject)
  scene.updateMatrixWorld(true)

  let cardKey = null
  if (cardsOn()) {
    const hash = new CardHash().text(JSON.stringify({ bounds, views }))
    scene.traverse((o) => {
      hash.nums(o.matrixWorld.elements)
      if (!o.isMesh) return
      const m = o.material.map
      hash.geometry(o.geometry).text(`${m?.name}:${m?.image?.width}x${m?.image?.height}`)
      if (o.morphTargetInfluences) hash.nums(o.morphTargetInfluences)
      if (o.isSkinnedMesh) for (const bone of o.skeleton.bones) hash.nums(bone.matrixWorld.elements)
    })
    cardKey = hash.key
  }
  const data = (cardKey && bakedCard(cardKey)) || photographViews(renderer, scene, bounds, views)
  if (cardKey) keepCard(cardKey, data)
  if (material) material.dispose()
  // A lent subject goes back out of this throwaway scene, so its parent is not a dead one.
  else scene.remove(subject)

  const texture = new THREE.DataTexture(data, TEX_SIZE * views.length, TEX_SIZE, THREE.RGBAFormat, THREE.UnsignedByteType)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}

/** bakeCritterCard's live photographs, side by side in one TEX_SIZE-high strip. Restores the render target and clear state it found. */
function photographViews(renderer, scene, bounds, views) {
  const ext = critterCardExtents(bounds)
  const big = TEX_SIZE * SUPERSAMPLE
  const target = new THREE.WebGLRenderTarget(big, big, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    colorSpace: THREE.SRGBColorSpace,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  })
  const prevTarget = renderer.getRenderTarget()
  const prevClear = renderer.getClearColor(new THREE.Color())
  const prevAlpha = renderer.getClearAlpha()
  // XR off for the capture: this runs when the GLB lands, which may be after
  // she has entered VR, and a presenting renderer photographs the headset's
  // view instead of the rig's -- see captureLayer in props/impostor.js.
  const prevXR = renderer.xr.enabled
  renderer.xr.enabled = false
  renderer.setRenderTarget(target)
  renderer.setClearColor(0x000000, 0)

  const raw = new Uint8Array(big * big * 4)
  const shots = views.map((name) => {
    const view = cardView(name, ext)
    const cam = new THREE.OrthographicCamera(-view.w, view.w, view.top, view.bottom, 0.1, 20)
    cam.position.copy(view.from)
    cam.up.copy(view.up)
    cam.lookAt(view.at)
    cam.updateMatrixWorld(true)
    renderer.clear(true, true, false)
    renderer.render(scene, cam)
    renderer.readRenderTargetPixels(target, 0, 0, big, big, raw)
    const px = downsample(raw, big)
    dilate(px)
    return px
  })

  renderer.xr.enabled = prevXR
  renderer.setRenderTarget(prevTarget)
  renderer.setClearColor(prevClear, prevAlpha)
  target.dispose()

  // GL hands rows back bottom first, which is the row order a DataTexture's v runs in, so a view's bottom is at v = 0 with no flip.
  const n = shots.length
  const data = new Uint8Array(TEX_SIZE * n * TEX_SIZE * 4)
  const row = TEX_SIZE * 4
  for (let y = 0; y < TEX_SIZE; y++) {
    shots.forEach((px, i) => data.set(px.subarray(y * row, (y + 1) * row), y * n * row + i * row))
  }
  return data
}

export const tileKey = (tx, tz) => tx * 0x10000 + tz

/**
 * A tile's seed, from its own coordinates and the world seed -- the same mix as
 * ferns.js, so a scatter is a pure function of position and not of visit order.
 */
export function tileSeed(tx, tz, seed) {
  let h =
    Math.imul(tx | 0, 0x27d4eb2d) ^ Math.imul(tz | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return (h ^ (h >>> 15)) >>> 0
}

/**
 * Bring `tiles` (Map keyed by tileKey) to the set of `tile`-metre tiles whose
 * centre lies within `radius` of (cx, cz): `enter(tx, tz)` makes the state for a
 * new tile and `leave(state)` releases one that has gone. Given a TileQueue,
 * a new tile is queued for it rather than entered. Returns how many changed,
 * so a caller can tell an idle frame from a move.
 */
export function walkTiles(tiles, cx, cz, tile, radius, enter, leave, later = null) {
  let changed = 0
  const r2 = radius * radius
  for (const [key, t] of tiles) {
    const dx = (t.tx + 0.5) * tile - cx
    const dz = (t.tz + 0.5) * tile - cz
    if (dx * dx + dz * dz > r2) {
      leave(t)
      tiles.delete(key)
      changed++
    }
  }
  const n = Math.ceil(radius / tile)
  const gx = Math.floor(cx / tile)
  const gz = Math.floor(cz / tile)
  for (let tx = gx - n; tx <= gx + n; tx++) {
    for (let tz = gz - n; tz <= gz + n; tz++) {
      const dx = (tx + 0.5) * tile - cx
      const dz = (tz + 0.5) * tile - cz
      if (dx * dx + dz * dz > r2) continue
      const key = tileKey(tx, tz)
      if (tiles.has(key)) continue
      if (later !== null) { later.want(tx, tz, key); continue }
      tiles.set(key, enter(tx, tz))
      changed++
    }
  }
  if (later !== null) later.prune(cx, cz, r2)
  return changed
}

/**
 * A walkTiles layer's new tiles, entered by the shared build budget (build-budget.js) rather than all on the frame
 * she crosses into them: nearest and biggest first, a few a frame, and none while her eyes are higher over the
 * ground than the layer's reach. Residency is local: what a tile holds is a function of its key and the time, not
 * of when it is entered (creature-sync.md). A layer's place() enters at once and clears this.
 */
export class TileQueue {
  constructor(tiles, tile, enter) {
    this.tiles = tiles
    this.tile = tile
    this.enter = enter
    this.queue = []
    this.keys = new Set()
  }

  want(tx, tz, key) {
    if (this.keys.has(key)) return
    this.keys.add(key)
    this.queue.push({ tx, tz, key })
  }

  /** Drops the queued tiles whose centres are beyond sqrt(r2) of (cx, cz), so every one left is still wanted. */
  prune(cx, cz, r2) {
    const q = this.queue
    for (let i = q.length - 1; i >= 0; i--) {
      const dx = (q[i].tx + 0.5) * this.tile - cx
      const dz = (q[i].tz + 0.5) * this.tile - cz
      if (dx * dx + dz * dz <= r2) continue
      this.keys.delete(q[i].key)
      q[i] = q[q.length - 1]
      q.pop()
    }
  }

  grow(job) {
    this.keys.delete(job.key)
    if (!this.tiles.has(job.key)) this.tiles.set(job.key, this.enter(job.tx, job.tz))
  }

  clear() {
    this.queue.length = 0
    this.keys.clear()
  }

  /** Hands `layer`'s tile enters to `scheduler` (BuildScheduler.add's opts), held while her eyes are over `reach` above the tiles; sets `layer.later`. */
  static schedule(layer, scheduler, tile, reach, enter, opts) {
    const q = new TileQueue(layer.tiles, tile, enter)
    scheduler.add(q, (job) => q.grow(job), { ...opts, tile, reach })
    layer.later = q
  }
}
