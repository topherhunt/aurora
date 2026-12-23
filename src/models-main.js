// models.html: every shipped model (tools/models/index.mjs) four to a row under a filter bar, each as a still the page draws once and the dev
// server keeps; `#<id>` opens one in 3D with each of its clips side by side, turned, zoomed and panned together (a pool of clips the
// game picks one of at random is one cell, playing them in turn; `#<id>/<pool>` shows each on its own), and a switch between its LOD
// tiers, its far marionette (v2/render/marionettes.js), the far card the game bakes of it and the generated mesh it came from; a people mesh with a pick of the trades it wears as skins, and the wreath of its looks. One
// WebGL canvas fixed over the page draws each detail view into its element's rectangle.

import THREE from './three-instance.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { cullTripoBackfaces } from './tripo-culling.js'
import { AXIS_VIEWS, SPUN_VIEWS, bakeCritterCard, setCritterCard, spunBounds } from './v2/render/critters.js'
import { LitterCards } from './v2/render/litter-cards.js'
import { PropArena } from './v2/render/prop-arena.js'
import { loadRowboatsBank } from './v2/render/rowboats.js'
import { facingNormal } from './material.js'
import { TEX_SIZE } from './textures.js'
import { loadBaked } from './model-baked.js'
import { loadItemSkins } from './v2/items.js'
import { loadWear } from './v2/render/people.js'
import { BREATH, BREATH_LIGHT, TONGUES, mouthTrack, tongues } from './v2/render/dragon-fire.js'
import { flicker } from './v2/render/fire.js'
import { Marionettes, loadMarionette } from './v2/render/marionettes.js'
import { TRI_WILDFIRE, TriFlames } from './v2/render/fire-tris.js'

const $ = (s, el = document) => el.querySelector(s)
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e }

const res = await fetch('/__models')
const index = res.headers.get('content-type')?.startsWith('application/json') ? await res.json() : { error: 'models.html reads its index from the dev server: run npm start.' }
if (index.error) { document.body.append(h('div', 'err', index.error)); throw new Error(index.error) }
const KIND_ORDER = ['creature', 'npc', 'prop', 'flora', 'building']
const MODELS = index.models.filter((m) => !m.of).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name))
// The child follows the people meshes it is drawn on.
MODELS.splice(MODELS.findLastIndex((m) => m.set === 'creatures' && m.skins) + 1, 0, ...index.models.filter((m) => m.of))
const byId = new Map(MODELS.map((m) => [m.id, m]))
const BATCHES = index.batches

// --- drawing ------------------------------------------------------------------

const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.setClearColor(0x000000, 0)
renderer.setScissorTest(true)

function makeScene() {
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xe4ecff, 0x5b4c3c, 1.8))
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2)
  sun.position.set(3, 5, 2)
  scene.add(sun)
  return scene
}

// Creatures and people face +X, everything else +Z. An orbit is azimuth from the model's front toward its right, elevation, a zoom on the
// framing distance, and a pan in view heights.
const VIEWS = { three: [0.75, 0.32], front: [0, 0.08], side: [Math.PI / 2, 0.08], back: [Math.PI, 0.08], top: [0.75, 1.45] }
const orbitOf = (name) => ({ theta: VIEWS[name][0], phi: VIEWS[name][1], zoom: 1, panX: 0, panY: 0 })
const faceOf = (m) => (m.kind === 'creature' || m.kind === 'npc' ? 0 : Math.PI / 2)

function aim(camera, frame, orbit, face, aspect) {
  camera.aspect = aspect
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  const d = (frame.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.05 * orbit.zoom
  const c = Math.cos(orbit.phi), theta = orbit.theta + face
  camera.position.set(frame.center.x + d * c * Math.cos(theta), frame.center.y + d * Math.sin(orbit.phi), frame.center.z + d * c * Math.sin(theta))
  camera.near = d / 50
  camera.far = d * 4
  camera.lookAt(frame.center)
  camera.updateMatrixWorld()
  const span = 2 * d * half, e = camera.matrixWorld.elements
  camera.position.x += -orbit.panX * span * e[0] + orbit.panY * span * e[4]
  camera.position.y += -orbit.panX * span * e[1] + orbit.panY * span * e[5]
  camera.position.z += -orbit.panX * span * e[2] + orbit.panY * span * e[6]
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
}

// --- loading: a GLB's meshes sorted into its LOD tiers ---------------------------------

// A tier is named on its mesh's node or an ancestor's: `<id>-lodN-mesh` or `<id>-lodN` (shipped creatures), `lodN` (the baked bridge),
// `<id>_LODN` and `<id>_BB` (the props library). Anything else is LOD0, so a missed name draws every tier stacked as one.
function tierName(name) {
  const m = name.match(/-lod(\d+)(?:-mesh)?$/) ?? name.match(/^lod(\d+)$/) ?? name.match(/_LOD(\d+)$/)
  if (m) return `LOD${m[1]}`
  return /_BB$/.test(name) ? 'bb' : null
}
function tierOf(o, scene) {
  for (let p = o; p && p !== scene; p = p.parent) { const t = tierName(p.name); if (t) return t }
  return 'LOD0'
}

const texLoader = new THREE.TextureLoader()
const layerTextures = new Map()
// The props library's real maps are loose layers (GLB carries a black stub); exported by glTF, so their UVs are top-left origin.
const layerTexture = (url) => {
  if (!layerTextures.has(url)) layerTextures.set(url, texLoader.loadAsync(url).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return t }))
  return layerTextures.get(url)
}

// A GLB is loaded once and cloned per view; its materials become a matte Lambert, which also keeps TRELLIS's guessed metalness from
// rendering black without an environment map.
const gltfs = new Map()
const loader = new GLTFLoader()
function loadGlb(url, layers) {
  if (!gltfs.has(url)) gltfs.set(url, loader.loadAsync(url).then(async (gltf) => {
    cullTripoBackfaces(gltf.scene)
    const meshes = []
    gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o) })
    for (const o of meshes) {
      const m = o.material
      let map = m.map
      if (layers) {
        let p = o
        while (p !== gltf.scene && !(p.name in layers)) p = p.parent
        if (p === gltf.scene) throw new Error(`models: ${url}'s mesh ${o.name} is not in public/props/manifest.json`)
        map = layers[p.name] && (await layerTexture(layers[p.name]))
      }
      o.material = new THREE.MeshLambertMaterial({
        map, normalMap: m.normalMap, color: map ? 0xffffff : m.color, vertexColors: m.vertexColors,
        side: layers ? THREE.DoubleSide : m.side, alphaTest: m.alphaTest || (layers || m.transparent ? 0.5 : 0),
      })
      o.userData.tier = tierOf(o, gltf.scene)
      o.frustumCulled = false
    }
    const keys = [...new Set(meshes.map((o) => o.userData.tier))]
    gltf.tiers = keys.sort((a, b) => (a === 'bb') - (b === 'bb') || a.localeCompare(b, undefined, { numeric: true }))
    gltf.stats = new Map(gltf.tiers.map((t) => [t, meshStats(meshes.filter((o) => o.userData.tier === t))]))
    gltf.frames = new Map()
    return gltf
  }))
  return gltfs.get(url)
}

/** Drop a GLB the grid drew a still of. Disposing frees only GPU storage, so a view still holding it uploads it again. */
async function forgetGlb(url) {
  const gltf = await gltfs.get(url)
  gltfs.delete(url)
  gltf.scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose() } })
}

function meshStats(meshes) {
  let tris = 0
  const maps = new Set()
  for (const o of meshes) {
    tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3
    const img = o.material.map?.image
    if (img) maps.add(`${img.width}×${img.height}`)
  }
  return { tris: Math.round(tris), maps: [...maps].join(', ') || 'none' }
}

// A one-shot clip holds its last pose this long before it repeats, so its end can be read.
const HOLD_S = { die: 1.2, death: 1.2, dead: 1.2, attack: 0.5, recoil: 0.5, flinch: 0.5, grab: 0.5, headbutt: 0.5, snap: 0.5, stomp: 0.5, 'breathe-fire': 0.5, takeoff: 0.5, land: 0.5 }

/** What a clip is of: itself, or the pool the game picks it from, named in its GLB (tools/creatures/ship-skinned.mjs `variantOf`). */
const actionOf = (clip) => clip.userData.variantOf ?? clip.name
/** `clips` by action, idle first: a list of one, or a pool's. */
const actionsOf = (clips) => new Map([...Map.groupBy(clips, actionOf)].sort(([x], [y]) => (y === 'idle') - (x === 'idle')))

/** A pose function for `root` in `clips`, one after another: call it with a time in seconds. `onClip` hears each as it starts. */
function poser(root, clips, onClip = () => {}) {
  const mixer = new THREE.AnimationMixer(root)
  const spans = clips.map((c) => c.duration + (HOLD_S[actionOf(c)] ?? 0))
  const round = spans.reduce((a, b) => a + b)
  let playing = null
  return (t) => {
    let at = t % round, i = 0
    while (i < clips.length - 1 && at >= spans[i]) at -= spans[i++]
    if (clips[i] !== playing) {
      playing = clips[i]
      mixer.stopAllAction()
      mixer.clipAction(playing).play()
      onClip(playing)
    }
    mixer.setTime(Math.min(at, playing.duration - 1e-3))
  }
}

/** `gltf`'s meshes of `tier` alone, in a clone of their own. */
function cloneTier(gltf, tier) {
  const root = gltf.animations.length ? cloneSkinned(gltf.scene) : gltf.scene.clone()
  root.traverse((o) => { if (o.isMesh) o.visible = o.userData.tier === tier })
  return root
}

/** The box of what `root` draws, as posed: a skinned mesh's bind pose can lie anywhere until its bones move it. */
function boxOf(root) {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3()
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return
    if (o.isSkinnedMesh) o.computeBoundingBox()
    box.union(new THREE.Box3().copy(o.isSkinnedMesh ? o.boundingBox : (o.geometry.computeBoundingBox(), o.geometry.boundingBox)).applyMatrix4(o.matrixWorld))
  })
  if (box.isEmpty()) throw new Error('models: a tier with nothing to draw')
  return box
}

function frameOf(box) {
  return { center: box.getCenter(new THREE.Vector3()), radius: Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 0.02) }
}

/** One tier's frame, posed in its first clip: every clip of the tier shares it, so they line up. */
function tierFrame(gltf, tier) {
  if (!gltf.frames.has(tier)) {
    const root = cloneTier(gltf, tier)
    if (gltf.animations.length) poser(root, [gltf.animations[0]])(0)
    gltf.frames.set(tier, frameOf(boxOf(root)))
  }
  return gltf.frames.get(tier)
}

/** One tier's body playing `clips` in turn, or at rest with none. */
function glbBody(gltf, tier, clips, onClip) {
  const root = cloneTier(gltf, tier)
  const pose = clips.length ? poser(root, clips, onClip) : null
  return { root, tick: (t) => { if (pose) pose(t) }, frame: tierFrame(gltf, tier), dispose() {} }
}

/** The dragon's `clip` of breathing, at the size it stands in the game, with the game's own flame leaving its snout; `loud` plays the burst's sound with it. */
function breathBody(gltf, tier, clip) {
  const body = glbBody(gltf, tier, [clip])
  const { sizeM, span } = gltf.scene.userData.dragon
  const k = sizeM / span
  let mesh = null
  body.root.traverse((o) => { if (o.isSkinnedMesh && o.userData.tier === 'LOD0') mesh = o })
  const mouth = mouthTrack(mesh, (t) => { body.tick(t); body.root.updateMatrixWorld(true) })
  body.root.scale.setScalar(k)
  const burst = { at: BREATH.from, stop: Infinity, x: 0, y: 0, z: 0, heading: 0, k, span, mouth }
  const flames = new TriFlames(TONGUES, TRI_WILDFIRE)
  const light = new THREE.PointLight(0xff8a3c, 0, BREATH_LIGHT.reach, 0)
  const audio = new Audio('/sounds/dragon-fire-breath.mp3')
  const round = clip.duration + HOLD_S[clip.name]
  const jets = []
  let last = 0
  return {
    root: new THREE.Group().add(body.root, flames.group, light), flames, audio, loud: false,
    // Its view is twice as wide as it is high, and holds the jet ahead of it too.
    frame: { center: body.frame.center.clone().multiplyScalar(k).add(new THREE.Vector3(BREATH.reach * 0.6, 0, 0)), radius: body.frame.radius * k * 1.4 },
    tick(t) {
      body.tick(t)
      const at = t % round
      jets.length = 0
      tongues(burst, at, jets)
      jets.forEach((j, i) => flames.place(i, j.x, j.y, j.z, j))
      flames.count = jets.length
      flames.update(t, [1, 1, 1])
      const mid = jets[jets.length >> 1]
      light.intensity = mid ? BREATH_LIGHT.strength * flicker(t, 0) : 0
      if (mid) light.position.copy(mid)
      if (this.loud && last < BREATH.from && at >= BREATH.from) { audio.currentTime = 0; audio.play() }
      last = at
    },
    dispose() { flames.dispose(); audio.pause() },
  }
}

// --- skins: a people mesh in a trade's (people.js), the child scaled and squashed as the game draws it, and the wreath in one of its looks (items.js) ---

/** The skin a view starts in: the child's own, else the one last picked on this mesh, else its first. */
const skinPick = new Map()
const skinOf = (m) => (m.of ? m.skin : skinPick.get(m.id) ?? 0)
const isSkinned = (m) => Boolean(m.skins || m.of)
/** Every skin of `m`'s mesh, a texture each. */
const skinMaps = async (m) => (await (m.set === 'items' ? loadItemSkins(m.id) : loadWear(m.of ?? m.id))).maps

/** A material for `gltf`'s meshes wearing skin `i` of `m`'s mesh: set its `map` to change the skin of every view it dresses. */
async function skinMaterial(m, gltf, i) {
  const maps = await skinMaps(m)
  let proto = null
  gltf.scene.traverse((o) => { if (o.isMesh && proto === null) proto = o.material })
  const mat = proto.clone()
  mat.map = maps[i]
  return mat
}

/** `body` dressed in `mat`, and for the child drawn at its scale, its frame with it. */
function dress(body, m, mat) {
  body.root.traverse((o) => { if (o.isMesh) o.material = mat })
  if (!m.scale) return body
  const s = new THREE.Vector3().fromArray(m.scale)
  body.root.scale.copy(s)
  body.frame = { center: body.frame.center.clone().multiply(s), radius: body.frame.radius * Math.max(...m.scale) }
  return body
}

/** The tiers a model can show, in order: those inside its GLB, then its `-lodN.glb` rungs, each with the file and the tier in it. */
async function tiersOf(m) {
  const base = await loadGlb(m.glb, m.layers)
  const out = base.tiers.map((t) => ({ key: t, url: m.glb, tier: t }))
  for (const r of m.rungs) {
    if (out.some((t) => t.key === `LOD${r.n}`)) throw new Error(`models: ${m.id} has a LOD${r.n} both inside its GLB and beside it`)
    out.push({ key: `LOD${r.n}`, url: r.glb, tier: 'LOD0' })
  }
  return out.sort((a, b) => (a.key === 'bb') - (b.key === 'bb') || a.key.localeCompare(b.key, undefined, { numeric: true }))
}

/** The generated mesh as picked, before any remesh: every mesh in its file, at rest. */
async function origBody(m) {
  const gltf = await loadGlb(m.orig, null)
  const root = gltf.scene.clone()
  const meshes = []
  root.traverse((o) => { if (o.isMesh) { o.visible = true; meshes.push(o) } })
  const s = meshStats(meshes)
  return { root, tick() {}, frame: frameOf(boxOf(root)), stats: `original: ${s.tris.toLocaleString()} triangles · texture ${s.maps}`, dispose() {} }
}

// --- the far card: photographed by the game's own bake (critters.js), as the game's layer photographs this model -----------------------

const CARD_VIEWS = { spun: SPUN_VIEWS, fixed: SPUN_VIEWS, top: ['top'], axial: AXIS_VIEWS }

/** Lit as the card pool lights its cards (litter-cards.js _material): the same normal for the whole picture, up turned toward the eye. */
function cardMaterial(map) {
  const material = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${facingNormal('1.0')}`)
  }
  return material
}

/** The boat's card, drawn by the game's own pool, which picks among its four pictures. */
async function boatCardBody(m) {
  const gltf = await loadGlb(m.glb, m.layers), bank = await loadRowboatsBank(), cards = new LitterCards(1)
  const first = cards.addViews(bank.views)
  cards.bakeViews(renderer, first, bank.tiers[0].geometries[0], bank.map, bank.views)
  const one = PropArena.over(cards.meshes, 1, 'models-boat-card', { budget: cards.claim('models', 1) })
  const id = one.addInstance(0)
  one.setMatrixAt(id, new THREE.Matrix4())
  one.setLayerShiftAt(id, first)
  one.setVisibleAt(id, true)
  return {
    root: cards.group, tick() {}, frame: tierFrame(gltf, 'LOD0'),
    stats: `far card, views: 2 triangles · side, quarter, end and top pictures ${TEX_SIZE}×${TEX_SIZE} each`,
    dispose: () => cards.dispose(),
  }
}

async function cardBody(m) {
  if (m.card === 'views') return boatCardBody(m)
  const gltf = await loadGlb(m.glb, m.layers)
  const subject = cloneTier(gltf, 'LOD0')
  subject.traverse((o) => {
    if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ map: o.material.map, color: o.material.color, vertexColors: o.material.vertexColors, side: o.material.side, toneMapped: false, alphaTest: 0.5 })
  })
  if (gltf.animations.length) poser(subject, [gltf.animations.find((c) => c.name === 'idle') ?? gltf.animations[0]])(0)
  // Stood on the ground and centred, as the game's loader stands it (critters.js loadCritterGlb) and the bake expects.
  const box = boxOf(subject), whole = box.getSize(new THREE.Vector3()), foot = box.getCenter(new THREE.Vector3()).setY(box.min.y)
  // The bake's cameras stand 10 m out with a 20 m far plane, so the subject is photographed at unit size and the quad scaled back up.
  const size = Math.max(whole.x / 2, whole.y, whole.z / 2)
  const unit = { halfX: whole.x / 2 / size, halfZ: whole.z / 2 / size, height: whole.y / size }
  // A spun card stands in for every side, so it is as wide as the widest (litter-cards.js `bake`).
  const turning = m.card === 'spun'
  const bounds = turning ? spunBounds(unit) : unit
  const views = CARD_VIEWS[m.card]
  subject.scale.setScalar(1 / size)
  subject.position.copy(foot).multiplyScalar(-1 / size)
  const texture = bakeCritterCard(renderer, subject, null, bounds, views)
  const quad = new THREE.Mesh(new THREE.BufferGeometry(), cardMaterial(texture))
  setCritterCard(quad, bounds, views)
  const root = new THREE.Group().add(quad)
  root.scale.setScalar(size)
  root.position.copy(foot)
  const eye = new THREE.Vector3()
  // A spun card turns all the way to the eye.
  const face = turning ? (camera) => {
    root.updateMatrixWorld()
    root.worldToLocal(eye.copy(camera.position))
    quad.rotation.y = Math.atan2(eye.x, eye.z)
  } : null
  return {
    root, tick() {}, face, frame: tierFrame(gltf, 'LOD0'),
    stats: `far card, ${m.card}: ${2 * views.length} triangles · picture ${TEX_SIZE * views.length}×${TEX_SIZE}`,
    dispose: () => { texture.dispose(); quad.geometry.dispose(); quad.material.dispose() },
  }
}

// --- the far marionette: the game's own pool, holding one body in its `coat()` (Marionettes.put's `skin`) -----------------------------------------------

function marionetteBody(file, clip, frame, coat) {
  const pool = new Marionettes({ max: 1 }), kind = pool.add(file), at = new THREE.Matrix4()
  pool.finish()
  return {
    root: new THREE.Group().add(pool.mesh), frame,
    tick(t) {
      pool.begin()
      pool.put(kind, clip.name, at, t % clip.seconds, 1, undefined, coat())
      pool.end()
    },
    dispose() { pool.dispose() },
  }
}

// --- stills -------------------------------------------------------------------------

const THUMB_PX = 512
const thumbTarget = new THREE.WebGLRenderTarget(THUMB_PX, THUMB_PX, { samples: 4, colorSpace: THREE.SRGBColorSpace })
const SKIN_THUMB_PX = 192
const skinTarget = new THREE.WebGLRenderTarget(SKIN_THUMB_PX, SKIN_THUMB_PX, { samples: 4, colorSpace: THREE.SRGBColorSpace })
const GRID_ORBIT = orbitOf('three')

/** `m`'s LOD0 in its first clip, a skinned one in skin `skin`, drawn at the grid's 3/4 view into `target`: an ImageData, top row first. */
async function still(m, target, skin) {
  const gltf = await loadGlb(m.glb, m.layers)
  const body = glbBody(gltf, 'LOD0', gltf.animations.filter((c) => c.name === m.clips[0]))
  const mat = isSkinned(m) ? await skinMaterial(m, gltf, skin) : null
  if (mat) dress(body, m, mat)
  body.tick(0.4)
  const scene = makeScene()
  scene.add(body.root)
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100)
  aim(camera, body.frame, GRID_ORBIT, faceOf(m), 1)
  const n = target.width
  renderer.setRenderTarget(target)
  renderer.setScissor(0, 0, n, n)
  renderer.setViewport(0, 0, n, n)
  renderer.clear()
  renderer.render(scene, camera)
  const px = new Uint8Array(n * n * 4)
  renderer.readRenderTargetPixels(target, 0, 0, n, n, px)
  renderer.setRenderTarget(null)
  mat?.dispose()
  // Bottom row first and premultiplied by the antialiased edge's coverage; a 2D canvas wants top row first and straight alpha.
  const img = new ImageData(n, n), row = n * 4
  for (let y = 0; y < n; y++) img.data.set(px.subarray((n - 1 - y) * row, (n - y) * row), y * row)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const al = d[i + 3]
    if (al > 0 && al < 255) for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, (d[i + k] * 255) / al)
  }
  return img
}

/** Draw `m`'s still, hand it to the dev server to keep, and return a URL for it now. */
async function drawThumb(m) {
  const img = await still(m, thumbTarget, skinOf(m))
  forgetGlb(m.glb)
  const canvas = new OffscreenCanvas(THUMB_PX, THUMB_PX)
  canvas.getContext('2d').putImageData(img, 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 })
  if (blob.type !== 'image/webp') throw new Error(`models: this browser encoded the still as ${blob.type}, not WebP`)
  const saved = await fetch(`/__models/thumb?id=${m.id}&key=${m.thumbKey}`, { method: 'POST', body: blob })
  if (!saved.ok) throw new Error(`models: the dev server refused ${m.id}'s still: ${await saved.text()}`)
  return URL.createObjectURL(blob)
}

// --- the grid -------------------------------------------------------------------

const tiles = new Map() // id -> tile element
for (const m of MODELS) {
  const tile = h('a', `tile qa-tile qa-${m.kind}`)
  tile.href = `#${m.id}`
  tile.dataset.id = m.id
  const view = h('div', 'view')
  if (m.thumb) { const img = h('img', 'qa-still'); img.loading = 'lazy'; img.src = m.thumb; img.alt = m.name; view.append(img) }
  else view.append(h('div', 'note qa-drawing', 'drawing its still'))
  const cap = h('div', 'cap')
  cap.append(h('b', '', m.name))
  if (m.unused) cap.append(h('span', 'pill pill-warn qa-unused', 'unused'))
  if (BATCHES.length > 1 && m.batch === BATCHES.length) cap.append(h('span', 'pill', 'new'))
  tile.append(view, cap, h('div', 'dim', [m.kind, m.plan, m.set, m.clips.length ? `${m.clips.length} clips` : null].filter(Boolean).join(' / ')))
  tiles.set(m.id, tile)
  $('#grid').append(tile)
}

// A still missing or out of date is drawn as its tile nears the viewport, one at a time.
const queue = []
let drawing = false
const observer = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { observer.unobserve(e.target); queue.push(e.target) }
  pump()
}, { rootMargin: '100% 0px' })
for (const [id, tile] of tiles) if (!byId.get(id).thumb) observer.observe(tile)

async function pump() {
  if (drawing) return
  drawing = true
  for (let tile; (tile = queue.shift());) {
    const m = byId.get(tile.dataset.id)
    const view = $('.view', tile)
    try {
      const img = h('img', 'qa-still')
      img.src = await drawThumb(m)
      img.alt = m.name
      view.replaceChildren(img)
    } catch (err) {
      view.replaceChildren(h('div', 'note err qa-still-error', String(err.message ?? err)))
      console.error(m.id, err)
    }
  }
  drawing = false
}

// --- the filter bar ---------------------------------------------------------------

const params = new URLSearchParams(location.search)
const FILTERS = [...document.querySelectorAll('#list-bar select')]
const LABEL = { kind: 'every type', plan: 'every body plan', set: 'every source', batch: 'every batch' }
for (const sel of FILTERS) {
  const key = sel.dataset.key
  sel.append(new Option(LABEL[key], ''))
  if (key === 'batch') {
    for (const b of [...BATCHES].reverse()) {
      const o = new Option(`Batch ${b.n}${b.n === BATCHES.length ? ' (latest)' : ''}: ${b.count}`, String(b.n))
      o.title = `${b.date}: ${b.note}`
      sel.append(o)
    }
  } else {
    const values = [...new Set(MODELS.map((m) => m[key]).filter(Boolean))]
    sel.append(...values.sort((a, b) => (key === 'kind' ? KIND_ORDER.indexOf(a) - KIND_ORDER.indexOf(b) : a.localeCompare(b))).map((v) => new Option(v, v)))
  }
  sel.value = params.get(key) ?? ''
  sel.addEventListener('change', applyFilters)
}
const search = $('.qa-search')
search.value = params.get('q') ?? ''
search.addEventListener('input', applyFilters)

let shown = []
function applyFilters() {
  const q = search.value.trim().toLowerCase()
  const want = Object.fromEntries(FILTERS.map((s) => [s.dataset.key, s.value]))
  const query = new URLSearchParams(Object.entries({ ...want, q }).filter(([, v]) => v))
  history.replaceState(history.state, '', `${location.pathname}${query.size ? '?' + query : ''}${location.hash}`)
  shown = MODELS.filter((m) => {
    for (const [k, v] of Object.entries(want)) if (v && String(m[k]) !== v) return false
    return !q || [m.id, m.name, m.kind, m.plan, m.set].some((s) => s && s.toLowerCase().includes(q))
  })
  const on = new Set(shown)
  for (const m of MODELS) tiles.get(m.id).hidden = !on.has(m)
  $('.qa-count').textContent = `${shown.length} of ${MODELS.length}`
  const note = BATCHES.find((b) => String(b.n) === want.batch)
  $('.qa-batch-note').textContent = note ? `${note.date}: ${note.note}` : ''
}
applyFilters()

// --- the detail view ----------------------------------------------------------------

const modeLabel = (k) => (k === 'marionette' ? 'far marionette' : k === 'card' ? 'far card' : k === 'orig' ? 'original' : k === 'bb' ? 'billboard' : k)
let mode = 'LOD0'
// The tier last picked, kept from model to model: one without it shows its LOD0.
let wantedMode = 'LOD0'

const detailOrbit = orbitOf('three')
let detailViews = []
let detailOpen = false
let openToken = 0
let poolY = 0 // where a model's page was scrolled when one of its pools was opened
let listY = 0, lastId = null // where the list was scrolled when a detail opened, and the model seen last
let skinMat = null // the material every view of an open skinned model wears
// A person's skin stills, drawn once a page, one at a time.
const skinStills = new Map()
let skinQueue = Promise.resolve()
const skinStill = (m, i) => {
  const key = `${m.id}:${i}`
  if (!skinStills.has(key)) skinStills.set(key, (skinQueue = skinQueue.then(() => still(m, skinTarget, i))))
  return skinStills.get(key)
}
const WIRE = new THREE.MeshBasicMaterial({ color: 0x000000, wireframe: true, transparent: true, opacity: 0.35 })

// The triangles over a static mesh; a skinned body moves out from under a still overlay, so it gets none.
function showWire(on) {
  for (const v of detailViews) {
    const meshes = []
    v.body.root.traverse((o) => { if (o.isMesh) meshes.push(o) })
    for (const o of meshes) {
      if (o.userData.wire) o.removeFromParent()
      else if (on && o.visible && !o.isSkinnedMesh && !o.isInstancedMesh && !o.userData.baked) { const w = new THREE.Mesh(o.geometry, WIRE); w.userData.wire = true; o.add(w) }
    }
  }
}

const kb = (n) => `${Math.round(n / 1024).toLocaleString()} KB`

/** The page of model `id`, or of its pool of clips `pool` alone; `sameModel` keeps the orbit and the tier. */
async function openDetail(id, pool, sameModel = false) {
  const token = ++openToken
  clearDetail()
  if (!detailOpen) listY = scrollY
  detailOpen = true
  $('#detail').classList.add('open')
  document.body.style.overflow = 'hidden'
  if (!sameModel) { $('#detail').scrollTop = 0; Object.assign(detailOrbit, orbitOf('three')) }
  const m = byId.get(id)
  $('.qa-crumb-name').textContent = m ? m.name : id
  $('.qa-prev').hidden = $('.qa-next').hidden = pool !== null
  $('.qa-crumb-pool').hidden = pool === null
  $('.qa-crumb-name').classList.toggle('up', pool !== null)
  $('.qa-crumb-pool-name').textContent = pool ?? ''
  if (!m) throw new Error(`models: no model "${id}"`)
  lastId = id

  const head = $('.qa-head')
  const batch = BATCHES.find((b) => b.n === m.batch)
  const facts = [m.kind, m.plan, m.set, m.unused && 'unused by the game', batch ? `batch ${batch.n} (${batch.date})` : 'in no batch'].filter(Boolean)
  const stats = h('p', 'stats qa-stats')
  head.append(h('h2', '', pool ? `${m.name}: ${pool}` : m.name), h('div', 'dim', `${m.id} -- ${facts.join(' / ')}`), stats)

  const tiers = await tiersOf(m)
  if (token !== openToken) return
  const keys = [...tiers.map((t) => t.key), ...(m.marionette && !pool ? ['marionette'] : []), ...(m.card && !pool ? ['card'] : []), ...(m.orig && !pool ? ['orig'] : [])]
  mode = keys.includes(wantedMode) ? wantedMode : 'LOD0'
  for (const k of keys) {
    const b = h('button', `qa-lod qa-lod-${k}${k === mode ? ' on' : ''}`, modeLabel(k))
    b.addEventListener('click', () => { wantedMode = k; openDetail(id, pool, true) })
    $('.qa-lods').append(b)
  }

  // Every tier's size, so a tier is judged against the rest of its ladder.
  const table = h('table', 'tiers qa-tiers')
  table.append(h('tr', '', ''))
  table.rows[0].append(h('th', '', 'tier'), h('th', '', 'triangles'), h('th', '', 'texture'))
  for (const t of tiers) {
    const s = (await loadGlb(t.url, m.layers)).stats.get(t.tier)
    const tr = h('tr', t.key === mode ? 'on' : '')
    tr.append(h('td', '', modeLabel(t.key)), h('td', 'num', s.tris.toLocaleString()), h('td', '', s.maps))
    table.append(tr)
  }
  if (token !== openToken) return
  head.append(table, h('p', 'dim', `${m.glb} · ${kb(m.bytes)} with its textures${m.rungs.length ? ` · rungs ${m.rungs.map((r) => `-lod${r.n}`).join(', ')}` : ''}`))
  if (m.baked) head.append(h('p', 'dim qa-baked', `Its clips are baked in ${m.id}-anim.bin and played by its layer's own shader, here as in the game.`))
  if (m.clipsNote) head.append(h('p', 'dim qa-clips-note', `In the game: ${m.clipsNote}`))
  if (m.of) {
    const base = byId.get(m.of), [k, ky] = m.scale
    head.append(h('p', 'qa-child-note', `Not a mesh of its own, and no duplicate: this is the ${base.name}'s mesh (${base.glb}) in its ${base.skins[m.skin].name} skin, scaled to ${Math.round(k * 100)}% and squashed to ${Math.round((ky / k) * 100)}% of that in height, as the game draws every child. It is here to judge how the clips and the movement read at that size.`))
  }
  if (m.skins && !pool) {
    const grid = h('div', 'skins qa-skins')
    head.append(h('p', 'dim', `${m.set === 'items' ? `The ${m.skins.length} looks a new ${m.id} picks from at random` : 'Every trade this mesh wears'}, each a skin in ${m.strip}. Pick one to dress the views.`), grid)
    m.skins.forEach((s, i) => {
      const b = h('button', `skin qa-skin${i === skinOf(m) ? ' on' : ''}`)
      const view = h('div', 'view')
      b.append(h('div', 'label', s.name), view)
      b.addEventListener('click', () => {
        skinPick.set(m.id, i)
        for (const c of grid.children) c.classList.toggle('on', c === b)
        if (skinMat) skinMaps(m).then((maps) => { skinMat.map = maps[i] })
      })
      grid.append(b)
      skinStill(m, i).then((img) => {
        const c = h('canvas')
        c.width = c.height = SKIN_THUMB_PX
        c.getContext('2d').putImageData(img, 0, 0)
        view.append(c)
      })
    })
  }

  const box = $('#clips')
  const show = (body, label) => {
    const cell = h('div', 'cell qa-cell')
    const view = h('div', 'view qa-clip')
    const name = h('div', 'label', label)
    cell.append(view, name)
    box.append(cell)
    const scene = makeScene()
    scene.add(body.root)
    detailViews.push({ el: view, scene, body, face: faceOf(m), camera: new THREE.PerspectiveCamera(30, 1, 0.01, 100) })
    return { cell, name }
  }
  if (mode === 'card' || mode === 'orig') {
    const body = await (mode === 'card' ? cardBody(m) : origBody(m))
    if (token !== openToken) { body.dispose(); return }
    box.classList.add('one')
    stats.textContent = body.stats
    show(body, modeLabel(mode))
  } else if (mode === 'marionette') {
    const [file, gltf] = await Promise.all([loadMarionette(m.id), loadGlb(m.glb, m.layers)])
    if (token !== openToken) return
    stats.textContent = `far marionette: ${file.head.rows * 2} triangles, ${file.head.pictures} pictures of 32×32, ${kb(m.marionette)}. Every creature's marionette shares one draw; zoom out to see it as the game shows it.`
    for (const clip of file.head.clips) show(marionetteBody(file, clip, tierFrame(gltf, 'LOD0'), () => (m.skins ? skinOf(m) + 1 : 0)), clip.name).cell.dataset.clip = clip.name
  } else {
    const t = tiers.find((x) => x.key === mode)
    const gltf = await loadGlb(t.url, m.layers)
    if (token !== openToken) return
    const s = gltf.stats.get(t.tier)
    stats.textContent = `${modeLabel(mode)}: ${s.tris.toLocaleString()} triangles · texture ${s.maps}`
    const baked = m.baked ? await loadBaked(m, t.url, Number(t.key.slice(3))) : null
    if (token !== openToken) return
    const actions = actionsOf(gltf.animations)
    if (pool && !(actions.get(pool)?.length > 1)) throw new Error(`models: ${id} has no pool of clips "${pool}"`)
    box.classList.toggle('one', actions.size === 0 && !baked)
    if (pool) head.append(h('p', 'qa-pool-note', `${actions.get(pool).length} versions of ${pool}: one is picked at random each time.`))
    if (isSkinned(m)) {
      const mat = await skinMaterial(m, gltf, skinOf(m))
      if (token !== openToken) { mat.dispose(); return }
      skinMat = mat
    }
    const add = (clips, label, onClip) => {
      const body = glbBody(gltf, t.tier, clips, onClip)
      return show(skinMat ? dress(body, m, skinMat) : body, label)
    }
    const styleOf = (clip) => clip.userData.style ?? clip.name
    if (pool) for (const clip of actions.get(pool)) add([clip], styleOf(clip)).cell.dataset.clip = clip.name
    else if (baked) {
      let proto = null
      gltf.scene.traverse((o) => { if (o.isMesh && proto === null) proto = o.material })
      for (const clip of baked.clips) show(baked.body(clip, proto), clip.name).cell.dataset.clip = clip.name
    } else if (actions.size === 0) add([], 'static mesh')
    else for (const [action, clips] of actions) {
      if (action === 'breathe-fire') {
        const body = breathBody(gltf, t.tier, clips[0])
        const { cell, name } = show(body, action)
        cell.classList.add('wide', 'qa-breath')
        const sound = h('button', 'cell-btn qa-breath-sound', 'Play its sound')
        sound.addEventListener('click', () => { body.loud = sound.classList.toggle('on'); if (!body.loud) body.audio.pause() })
        name.append(sound)
        continue
      }
      if (clips.length === 1) { add(clips, action); continue }
      const playing = h('span', 'dim qa-pool-playing')
      const { cell, name } = add(clips, action, (clip) => { playing.textContent = `${clips.indexOf(clip) + 1}. ${styleOf(clip)}` })
      cell.classList.add('pool', 'qa-pool')
      cell.dataset.pool = action
      name.append(' ', playing, h('button', 'cell-btn qa-pool-count', `${clips.length} versions \u203a`))
    }
  }
  if (box.children.length === 1) box.firstChild.classList.add('focus')
  showWire($('.qa-wire').checked)
}

function clearDetail() {
  for (const v of detailViews) v.body.dispose()
  detailViews = []
  skinMat?.dispose()
  skinMat = null
  $('.qa-head').replaceChildren()
  $('.qa-lods').replaceChildren()
  $('#clips').replaceChildren()
  $('#clips').classList.remove('one')
}

function closeDetail() {
  clearDetail()
  openToken++
  if (!detailOpen) return
  detailOpen = false
  $('#detail').classList.remove('open')
  document.body.style.overflow = ''
  // Put the list back where it was, and bring the model seen last into view if Prev/Next moved off it.
  scrollTo({ top: listY, behavior: 'instant' })
  if (lastId === null) return
  const tile = tiles.get(lastId)
  const r = tile.getBoundingClientRect()
  if (r.height && (r.top < $('#list-bar').offsetHeight || r.bottom > innerHeight)) tile.scrollIntoView({ block: 'center', behavior: 'instant' })
}

function draw(nowMs) {
  requestAnimationFrame(draw)
  const t = nowMs / 1000
  const W = innerWidth, H = innerHeight
  const size = renderer.getSize(new THREE.Vector2())
  if (size.x !== W || size.y !== H) renderer.setSize(W, H, false)
  renderer.setScissor(0, 0, W, H)
  renderer.setViewport(0, 0, W, H)
  renderer.clear()
  if (!detailOpen) return
  const top = $('#detail .bar').getBoundingClientRect().bottom
  for (const v of detailViews) {
    const r = v.el.getBoundingClientRect()
    if (r.bottom <= top || r.top >= H || r.right <= 0 || r.left >= W) continue
    v.body.tick(t)
    aim(v.camera, v.body.frame, detailOrbit, v.face, r.width / r.height)
    v.body.face?.(v.camera)
    const clipTop = Math.max(r.top, top)
    renderer.setViewport(r.left, H - r.bottom, r.width, r.height)
    renderer.setScissor(r.left, H - r.bottom, r.width, r.bottom - clipTop)
    renderer.render(v.scene, v.camera)
  }
}
requestAnimationFrame(draw)

// Every detail view shares one orbit: a drag turns, a shift-drag pans and the wheel zooms them all toward the cursor. The wheel zooms only over the cell
// last clicked, so it still scrolls the page everywhere else.
let drag = null
let dragged = 0 // how far the last press on a view moved, px: short of CLICK_PX it was a click
const CLICK_PX = 4
$('#clips').addEventListener('pointerdown', (e) => {
  const cell = e.target.closest('.cell')
  if (cell && !cell.dataset.pool) for (const c of $('#clips').children) c.classList.toggle('focus', c === cell)
  const view = e.target.closest('.view')
  if (!view) return
  dragged = 0
  drag = { x: e.clientX, y: e.clientY, pan: e.shiftKey, h: view.getBoundingClientRect().height }
  view.setPointerCapture(e.pointerId)
})
$('#clips').addEventListener('pointermove', (e) => {
  if (!drag) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  dragged += Math.hypot(dx, dy)
  if (drag.pan) { detailOrbit.panX += dx / drag.h; detailOrbit.panY += dy / drag.h }
  else {
    detailOrbit.theta += dx * 0.01
    detailOrbit.phi = THREE.MathUtils.clamp(detailOrbit.phi + dy * 0.01, -1.4, 1.5)
  }
  Object.assign(drag, { x: e.clientX, y: e.clientY })
})
addEventListener('pointerup', () => { drag = null })
$('#clips').addEventListener('click', (e) => {
  const cell = e.target.closest('.cell')
  if (!cell?.dataset.pool || (e.target.closest('.view') && dragged >= CLICK_PX)) return
  history.pushState({ fromList: fromList(), fromModel: true }, '', `${location.pathname}${location.search}#${at().id}/${cell.dataset.pool}`)
  route()
})
$('#clips').addEventListener('wheel', (e) => {
  const view = e.target.closest('.cell.focus .view')
  if (!view) return
  e.preventDefault()
  const zoom = THREE.MathUtils.clamp(detailOrbit.zoom * Math.exp(e.deltaY * 0.001), 0.05, 4)
  // What is under the cursor stays there: the pan, in view heights like the cursor's offset from the middle, grows about it.
  const r = view.getBoundingClientRect(), k = detailOrbit.zoom / zoom
  const x = (e.clientX - r.left - r.width / 2) / r.height, y = (e.clientY - r.top - r.height / 2) / r.height
  detailOrbit.panX = x + (detailOrbit.panX - x) * k
  detailOrbit.panY = y + (detailOrbit.panY - y) * k
  detailOrbit.zoom = zoom
}, { passive: false })
$('#clips').addEventListener('dblclick', () => Object.assign(detailOrbit, orbitOf('three')))
for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => Object.assign(detailOrbit, orbitOf(b.dataset.view)))
$('.qa-wire').addEventListener('change', (e) => showWire(e.target.checked))

/** What the URL names: a model, and the pool of its clips opened on its own, if one is. */
const at = () => {
  const [id, pool = null] = decodeURIComponent(location.hash.slice(1)).split('/')
  return { id, pool }
}
// A page opened from the one above it goes back with the browser's own Back, so Back and the breadcrumb agree; Prev/Next replace the entry.
const fromList = () => history.state !== null && history.state.fromList === true
const fromModel = () => history.state !== null && history.state.fromModel === true
const toList = () => {
  if (fromList()) return history.go(fromModel() ? -2 : -1)
  history.pushState(null, '', `${location.pathname}${location.search}`)
  route()
}
const toModel = () => {
  if (fromModel()) return history.back()
  history.pushState(null, '', `${location.pathname}${location.search}#${at().id}`)
  route()
}
const step = (by) => {
  const { id, pool } = at()
  const i = shown.findIndex((m) => m.id === id)
  if (i < 0 || pool) return
  history.replaceState({ fromList: fromList() }, '', `${location.pathname}${location.search}#${shown[(i + by + shown.length) % shown.length].id}`)
  route()
}
$('#grid').addEventListener('click', (e) => {
  const tile = e.target.closest('.tile')
  if (!tile || e.metaKey || e.ctrlKey) return
  e.preventDefault()
  history.pushState({ fromList: true }, '', `${location.pathname}${location.search}#${tile.dataset.id}`)
  route()
})
$('.qa-back').addEventListener('click', (e) => { e.preventDefault(); toList() })
$('.qa-crumb-name').addEventListener('click', () => { if (at().pool) toModel() })
$('.qa-prev').addEventListener('click', () => step(-1))
$('.qa-next').addEventListener('click', () => step(1))
addEventListener('keydown', (e) => {
  if (!detailOpen || e.target.closest?.('input, select')) return
  if (e.key === 'Escape') (at().pool ? toModel : toList)()
  if (e.key === 'ArrowLeft') step(-1)
  if (e.key === 'ArrowRight') step(1)
  if (e.key === 'l' || e.key === 'L') {
    const buttons = [...$('.qa-lods').children]
    if (!buttons.length) return
    buttons[(buttons.findIndex((b) => b.classList.contains('on')) + 1) % buttons.length].click()
  }
})

// Back fires both popstate and hashchange; the second finds the page already where the URL says.
let routed = { id: '', pool: null }
function route() {
  const { id, pool } = at(), was = routed
  if (id === was.id && pool === was.pool) return
  routed = { id, pool }
  if (!id) return closeDetail()
  const sameModel = id === was.id
  if (sameModel && pool) poolY = $('#detail').scrollTop
  openDetail(id, pool, sameModel).then(() => { if (sameModel) $('#detail').scrollTop = pool ? 0 : poolY }).catch((err) => { $('.qa-head').append(h('div', 'err qa-detail-error', String(err.message ?? err))); console.error(err) })
}
addEventListener('hashchange', route)
addEventListener('popstate', route)
route()

window.__models = { MODELS, get detailViews() { return detailViews }, get mode() { return mode }, orbit: detailOrbit, get queued() { return queue.length + drawing } }
