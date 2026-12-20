// /terrain-v4: fly round the baked island (public/world-v4/), flip through its layers, copy where you stand. Drawn by the game's own v2 engine; _TERRAIN_V4_PROGRESS.md has what each layer does. URL: ?at=x,y,z,yaw,pitch (what Copy coords gives), &layer=, &graph=1, &seed=N for another island, generated in a worker. The sun is held at noon.
import THREE from '../three-instance.js'
import { VRButton } from 'three/addons/webxr/VRButton.js'
import { WORLD_SIZE } from '../v2/config.js'
import { Heightmap } from '../v2/height/heightmap.js'
import { V2Height } from '../v2/height/field.js'
import { RELIEF_DEFAULTS } from '../v2/height/relief.js'
import { Layers } from '../v2/layers/layers.js'
import { lakeLevelOf } from '../v2/layers/water-bodies.js'
import { LOD, MIN_TRI_DEG } from '../v2/terrain/quadtree-v2.js'
import { TerrainV2 } from '../v2/terrain/terrain-v2.js'
import { WaterSurfaces } from '../v2/render/water-surfaces.js'
import { WorldClock } from '../clock.js'
import { WorldLighting } from '../lighting.js'
import { Sky } from '../sky.js'
import { Input } from '../input.js'
import { Player, LOCOMOTION } from '../player.js'
import { buildTextureArray, loadImageLayers } from '../textures.js'
import { setPropClock } from '../material.js'
import { FineJitter } from '../v3/fine.js'
import { Pines } from '../v3/pines.js'
import { TileStore } from '../v3/tiles.js'
import { BAKE_DIR, loadIsland, loadStages } from './bake.js'
import { docOf } from './doc.js'
import { Graph, MARKS, outline } from './graph.js'
import { CELL } from './grid.js'
import { snowLine } from './waters.js'
import { WindowPager, baseRaw, fineOf } from './window.js'

// What the buttons show, each adding to the one before: which of the generator's heights, and what of the plan is drawn on them.
const LAYERS = [
  { id: 'massif', key: '1', name: 'Massif and bumps', stage: 'massif' },
  { id: 'valleys', key: '2', name: 'Valleys raised', stage: 'valleys' },
  { id: 'eased', key: 'E', name: 'Regions eased', stage: 'eased' },
  { id: 'rock', key: 'K', name: 'Cliffs and peaks', stage: 'rock' },
  { id: 'lakes', key: '3', name: 'Lakes', stage: 'rock', lakes: true },
  { id: 'snow', key: '4', name: 'Snow', stage: 'rock', lakes: true, snow: true },
  { id: 'places', key: '5', name: 'Places and roads', stage: 'places', lakes: true, snow: true, ways: true },
]
// A meadow green for the ground: the game's own is as dark as its roads, and waits for grass to stand on it.
const GREEN = { size: 2, world: WORLD_SIZE, classes: new Uint8Array(4), palette: new Float32Array([0.085, 0.15, 0.05]) }
const COARSE = LOD.triDeg // what the headset always gets here
const HAZE = 0.2 // of the game's, so the far side can be read

const $ = (id) => document.getElementById(id), query = new URLSearchParams(location.search)
const boot = $('boot'), bootLog = $('bootlog')
const say = (line) => { bootLog.className = ''; bootLog.textContent = line; boot.classList.remove('gone') }
const fail = (err) => { console.error(err); say(`/terrain-v4 failed\n\n${err?.stack ?? err}`); bootLog.className = 'bad' }

const stage = $('stage'), renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(1)
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.xr.enabled = true
renderer.xr.setFoveation(1.0)
stage.appendChild(renderer.domElement)
document.body.appendChild(VRButton.createButton(renderer))
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9fb4cc)
scene.fog = new THREE.FogExp2(0x9fb4cc, 0.0001)
const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight()
scene.add(sun, hemi)
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 20000), rig = new THREE.Group()
camera.rotation.order = 'YXZ'
rig.add(camera)
scene.add(rig)
function resize() {
  renderer.setSize(stage.clientWidth, stage.clientHeight, false)
  camera.aspect = stage.clientWidth / Math.max(1, stage.clientHeight)
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

const clock = new WorldClock({ seed: 1, hour: 12 }), lighting = new WorldLighting(), sky = new Sky(scene)
const atlas = buildTextureArray() // the road's cobbles and the pines
// Unlit: a lake's plane carries no normals.
const water = { material: new THREE.MeshBasicMaterial({ color: 0x2b4a66 }), group: new THREE.Group() }
scene.add(water.group)

// --- the island ---------------------------------------------------------------

let island = null // { plan, sea, heights: { stage: Float32Array } }
let layer = LAYERS.find((l) => l.id === query.get('layer')) ?? LAYERS.at(-1)
let height = null, lakeAt = null, world = null, graph = null, pines = null, player = null, busy = true

const read = async (name) => {
  const r = await fetch(`/${BAKE_DIR}/${name}`)
  if (!r.ok) throw new Error(`${name}: ${r.status}`)
  return new Uint8Array(await r.arrayBuffer())
}

const generated = (seed) => new Promise((resolve, reject) => {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => {
    if (data.line) return say(`Generating seed ${seed}\n\n${data.line}`)
    worker.terminate()
    resolve(data.island)
  }
  worker.onerror = (e) => { worker.terminate(); reject(new Error(`seed ${seed}: ${e.message}`)) }
  worker.postMessage({ seed })
})

function build() {
  const h = island.heights[layer.stage], plan = island.plan, fine = fineOf(plan)
  const heightmap = Heightmap.fromRaw(baseRaw({ h, sea: island.sea })), store = new TileStore({ cell: CELL })
  heightmap.attachTiles(store) // before V2Height, which takes a view of the map that carries the tiles with it
  const layers = Layers.deserialize(docOf(plan, { lakes: !!layer.lakes, snow: !!layer.snow, ways: !!layer.ways }))
  height = new V2Height({ heightmap, layers, seed: plan.seed, relief: RELIEF_DEFAULTS, detail: new FineJitter(fine) })
  lakeAt = lakeLevelOf(layers)
  const terrain = new TerrainV2(scene, { heightmapRaw: heightmap.toRaw(), doc: layers.serialize(), relief: RELIEF_DEFAULTS, fine, workers: 2, axis: true, atlas, ground: GREEN, tiles: { cell: CELL } })
  const pager = new WindowPager({ h, store, baseTexel: heightmap.texelSize, terrain })
  lighting.patch(terrain.material, { mode: 'fragment', cacheKey: 'v2-terrain-shadow-axis', worldPosVarying: 'vWorldPos' })
  const surfaces = new WaterSurfaces({ water, layers, field: height })
  surfaces.rebuild()
  world = { terrain, pager, surfaces }
}

function drop() {
  if (world === null) return
  world.surfaces.dispose()
  world.pager.dispose()
  world.terrain.dispose()
  world = null
}

/** Stand the world up as `next`, around her where she is. */
async function show(next) {
  layer = next
  if (!island.heights[layer.stage]) {
    say('Loading the earlier layers')
    island.heights = await loadStages(read, island.heights.places)
  }
  drop()
  build()
  if (pines) { pines.heights.clear(); pines.last.x = NaN }
  if (player) rig.position.y = Math.max(rig.position.y, ground.heightAt(rig.position.x, rig.position.z))
  for (const b of $('layers').children) b.classList.toggle('on', b.dataset.id === layer.id)
  boot.classList.add('gone')
}

async function open(seed) {
  let next
  if (seed === null) {
    const { plan, h, sea } = await loadIsland(read)
    next = { plan, sea, heights: { places: h }, baked: true }
  } else next = { ...(await generated(seed)), baked: false }
  island = next
  $('seed').value = island.plan.seed
  graph?.dispose()
  graph = new Graph(scene, island.plan)
  showGraph(graphOn)
  await show(layer)
}

/** Run one change of island or layer at a time; a press during one is dropped. */
async function change(work) {
  if (busy) return
  busy = true
  for (const b of document.querySelectorAll('#layers button, #seeds button')) b.disabled = true
  try { await work() } catch (err) { fail(err) } finally {
    busy = false
    for (const b of document.querySelectorAll('#layers button, #seeds button')) b.disabled = false
  }
}

// What she walks on: the ground, or the water over it, which is level.
const waterAt = (x, z) => lakeAt(x, z) ?? -Infinity
const ground = {
  heightAt: (x, z) => Math.max(height.heightAt(x, z), waterAt(x, z)),
  slopeAt: (x, z) => (height.heightAt(x, z) <= waterAt(x, z) ? 0 : height.slopeAt(x, z)),
}

// --- the panel ------------------------------------------------------------------

for (const l of LAYERS) {
  const b = document.createElement('button')
  b.className = `qa-layer-${l.id}`
  b.dataset.id = l.id
  b.innerHTML = `${l.name}<kbd>${l.key}</kbd>`
  b.addEventListener('click', () => { b.blur(); change(() => show(l)) })
  $('layers').append(b)
}

let graphOn = query.get('graph') === '1'
function showGraph(on) {
  graphOn = on
  graph.group.visible = on
  graph.roosts.visible = $('roosts').checked
  $('legend').hidden = !on
  $('graph').classList.toggle('on', on)
  $('graph').firstChild.textContent = on ? 'Hide Graph' : 'Show Graph'
}
$('legend').innerHTML = Object.entries(MARKS).map(([kind, m]) => {
  const mark = `<svg width="13" height="13" viewBox="0 0 64 64"><path d="${outline(m.shape, 64)}" fill="${m.colour}" stroke="#fff" stroke-width="5"/></svg> <span class="qa-count-${kind}"></span>`
  return kind === 'roosts' ? `<label>${mark}<input type="checkbox" id="roosts" /></label>` : `<span>${mark}</span>`
}).join('')
$('roosts').addEventListener('change', () => showGraph(graphOn))
$('graph').addEventListener('click', () => { $('graph').blur(); if (graph) showGraph(!graphOn) })

const coords = () => `seed=${island.plan.seed}&layer=${layer.id}&at=${[rig.position.x.toFixed(1), rig.position.y.toFixed(1), rig.position.z.toFixed(1), look.yaw.toFixed(3), look.pitch.toFixed(3)].join(',')}`
const copyText = $('copy').firstChild
const copyCoords = () => navigator.clipboard.writeText(coords()).then(() => 'Copied', () => 'The browser refused').then((said) => { copyText.textContent = said; setTimeout(() => { copyText.textContent = 'Copy coords' }, 1200) })
$('copy').addEventListener('click', () => { $('copy').blur(); if (player) copyCoords() })
$('trees').addEventListener('change', (e) => { if (pines) pines.group.visible = e.target.checked })
$('seeds').addEventListener('submit', (e) => {
  e.preventDefault()
  const seed = Number($('seed').value)
  if (!Number.isInteger(seed) || seed < 1) return
  document.activeElement.blur()
  change(async () => {
    await open(seed)
    standAt(island.plan.spawn)
  })
})

function readout() {
  const { x, z } = rig.position, y = height.heightAt(x, z), level = lakeAt(x, z), plan = island.plan
  const over = y - snowLine(plan.snow, x, z), slope = (Math.atan(height.slopeAt(x, z)) * 180) / Math.PI
  const rows = [
    ['island', `seed ${plan.seed}, ${island.baked ? 'baked' : 'made here'}`],
    ['x, z', `${x.toFixed(0)}, ${z.toFixed(0)}`],
    ['ground', level !== null && level > y ? `${(level - y).toFixed(1)} m under water` : `${y.toFixed(0)} m, ${slope.toFixed(0)}&deg;`],
    ['snowline', `${Math.abs(over).toFixed(0)} m ${over > 0 ? 'below' : 'above'} here`],
    ['you', player.flying ? `flying ${(rig.position.y - ground.heightAt(x, z)).toFixed(0)} m up` : 'walking'],
    ['frames', `${fps.toFixed(0)} a second`],
  ]
  $('readout').innerHTML = rows.map(([k, v]) => `<tr><td class="k">${k}</td><td class="n">${v}</td></tr>`).join('')
  for (const [kind, m] of Object.entries(MARKS)) document.querySelector(`.qa-count-${kind}`).textContent = `${plan[kind].length} ${m.label}${m.label === 'leafkin' ? '' : 's'}`
}

// --- moving: the game's Player, as on /terrain-v3 -----------------------------------

const held = new Set(), look = { yaw: 0, pitch: -0.1 }
const moveInput = { move: 0, strafe: 0, lift: 0, turn: 0, unstick: false, instant: true, flyDirection: null }
const ACTIONS = { KeyW: 'forward', KeyA: 'left', KeyS: 'back', KeyD: 'right', ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', Space: 'up', ShiftLeft: 'down', ShiftRight: 'down' }
let lastTap = -Infinity
addEventListener('keydown', (e) => {
  if (e.target.matches?.('input[type=number]') || e.metaKey || e.ctrlKey || !player) return
  if (e.code === 'Space') e.preventDefault()
  if (e.repeat) return
  if (ACTIONS[e.code]) held.add(ACTIONS[e.code])
  if (e.code === 'KeyC') copyCoords()
  if (e.code === 'KeyG') showGraph(!graphOn)
  const pressed = LAYERS.find((l) => e.code === `Digit${l.key}` || e.code === `Key${l.key}`)
  if (pressed) change(() => show(pressed))
  if (e.code !== 'Space') return
  const landing = e.timeStamp - lastTap < 320
  lastTap = landing ? -Infinity : e.timeStamp
  player.setFlying(!landing)
})
addEventListener('keyup', (e) => held.delete(ACTIONS[e.code]))
addEventListener('blur', () => held.clear())
renderer.domElement.addEventListener('click', () => { renderer.domElement.requestPointerLock()?.catch?.(() => {}) })
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return
  look.yaw -= e.movementX * 0.0022
  look.pitch = Math.max(-1.5, Math.min(1.5, look.pitch - e.movementY * 0.0022))
})

const input = new Input(renderer)
function readInput() {
  const axis = (a, b) => (held.has(a) ? 1 : 0) - (held.has(b) ? 1 : 0)
  if (renderer.xr.isPresenting) {
    const state = input.update(), [rx, ry] = state.connected ? state.right.axes : [0, 0]
    Object.assign(moveInput, { move: -ry, strafe: 0, lift: 0, turn: rx, instant: false })
    return
  }
  Object.assign(moveInput, { move: axis('forward', 'back'), strafe: axis('right', 'left'), lift: axis('up', 'down'), turn: axis('turnRight', 'turnLeft'), instant: true })
  camera.rotation.set(look.pitch, look.yaw, 0)
  camera.position.set(0, LOCOMOTION.eyeHeight, 0)
}

/** On the ground at a place, looking at the massif. */
function standAt({ x, z }) {
  player.setFlying(false)
  player.spawnAt(x, z)
  rig.rotation.y = 0
  look.yaw = Math.atan2(x, z)
  look.pitch = 0.05
}

async function start() {
  const seed = query.get('seed'), baked = JSON.parse(new TextDecoder().decode(await read('plan.json'))).seed
  await open(seed === null || Number(seed) === baked ? null : Number(seed))
  pines = new Pines(scene, atlas, (x, z) => { const y = height.heightAt(x, z); return y <= waterAt(x, z) ? -1 : y })
  lighting.patch(pines.material, { mode: 'vertex', cacheKey: 'v3-pine' })
  loadImageLayers(atlas).then(() => pines.bakeCards(renderer)).catch(fail)
  player = new Player(rig, camera, ground)
  standAt(island.plan.spawn)
  const at = query.get('at')?.split(',').map(Number)
  if (at) {
    if (at.length !== 5 || at.some(Number.isNaN)) throw new Error(`?at= wants x,y,z,yaw,pitch, got ${query.get('at')}`)
    player.setFlying(true)
    rig.position.set(at[0], at[1], at[2])
    look.yaw = at[3]
    look.pitch = at[4]
  }
  busy = false
  window.__v4 = { rig, look, player, coords, heightOf: () => height, terrainOf: () => world.terrain }
}

// --- frame ----------------------------------------------------------------------

const head = new THREE.Vector3()
let last = performance.now(), fps = 0, spent = 0, frames = 0
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000)
  spent += now - last
  last = now
  if (!player || world === null) return
  readInput()
  player.update(dt, moveInput)
  const state = clock.state()
  sun.position.set(state.lightDir.x, state.lightDir.y, state.lightDir.z)
  sun.color.setRGB(...state.lightColor, THREE.SRGBColorSpace)
  sun.intensity = state.lightIntensity
  hemi.color.setRGB(...state.hemiSky, THREE.SRGBColorSpace)
  hemi.groundColor.setRGB(...state.hemiGround, THREE.SRGBColorSpace)
  hemi.intensity = state.hemiIntensity
  lighting.update(state)
  scene.fog.color.setRGB(...state.fog, THREE.SRGBColorSpace)
  scene.fog.density = state.hazeDensity * HAZE
  scene.background.copy(scene.fog.color)
  camera.getWorldPosition(head)
  // The near plane climbs with her height, or the sea and its floor fight each other far off.
  const near = Math.max(0.1, Math.min(8, Math.round((head.y - ground.heightAt(head.x, head.z)) / 25) / 4))
  if (near !== camera.near) { camera.near = near; camera.updateProjectionMatrix() }
  sky.update(head, state)
  LOD.triDeg = $('fine').checked && !renderer.xr.isPresenting ? MIN_TRI_DEG : COARSE
  world.pager.update(head.x, head.z) // before the terrain picks what to mesh
  world.terrain.update({ x: head.x, y: head.y, z: head.z, yaw: player.headYaw() }) // not look.yaw, which is half a turn off and would put the fine ground behind her
  world.surfaces.updateLod(head.x, head.z, world.terrain) // after it
  setPropClock(now / 1000)
  pines.update(head)
  if (graphOn) graph.update(head)
  renderer.render(scene, camera)
  frames++
  if (spent >= 500) { fps = (frames * 1000) / spent; spent = frames = 0; readout() }
})

start().catch(fail)
