import THREE from './three-instance.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TriFlames, TRI_FIRE } from './v2/render/fire-tris.js'
import { ScrollFlames, SCROLL_FIRE } from './v2/render/fire-scroll.js'
import { Flames, FIRE, CAMPFIRE, TORCH, flicker } from './v2/render/fire.js'
import { ShardFlames, SHARD_CAMPFIRE, SHARD_TORCH, SHARD_LAMP, SHARD_CANDLE } from './fire-shards.js'

// ---------------------------------------------------------------------------
// /test-fire-looks: the scroll-card flame (fire-scroll.js) on its knobs, beside the flames the world has drawn: the additive noise card of the glade lamps and hearths (fire.js), the triangle-shard cloud (fire-shards.js) and the shipped cel flame (fire-tris.js). `?scale=` campfire|torch|lamp|glade|candle, `?show=` a comma list of scroll,card,shards,cel.
// ---------------------------------------------------------------------------

// `card` is the knob set the world gave the card flame at that size; its `radius` is the card's half-width, so it keeps that set's ratio to the height.
// `cardSize` scales the noise card's set; at 1 the card is drawn at the set's own metres, as the game draws it.
const SCALES = {
  campfire: { height: 0.9, radius: 0.35, y: 0.15, spacing: 1.6, prop: 'logs', sparkSize: 1, card: CAMPFIRE, cardSize: 1, shards: SHARD_CAMPFIRE },
  torch: { height: 0.24, radius: 0.07, y: 1.1, spacing: 0.6, prop: 'stick', sparkSize: 2, card: TORCH, cardSize: 1, shards: SHARD_TORCH },
  lamp: { height: 0.32, radius: 0.1, y: 1.2, spacing: 0.8, prop: 'post', sparkSize: 2, card: FIRE, cardSize: 1, shards: SHARD_LAMP },
  // The leafkin glade lamps' wick: FIRE at their LAMP.flame of 0.35.
  glade: { height: 0.112, radius: 0.035, y: 1.0, spacing: 0.35, prop: 'post', sparkSize: 2, card: FIRE, cardSize: 0.35, shards: SHARD_LAMP },
  candle: { height: 0.06, radius: 0.012, y: 0.2, spacing: 0.25, prop: 'candle', sparkSize: 2, card: FIRE, cardSize: 0.06 / FIRE.height, shards: SHARD_CANDLE },
}
const SYSTEMS = { scroll: 'scroll card (new)', card: 'noise card (campfires, torches)', shards: 'shards (pre-cel)', cel: 'cel (lamps, candles)' }

const url = new URL(location.href)
const showParam = url.searchParams.get('show')
const state = {
  scale: SCALES[url.searchParams.get('scale')] ? url.searchParams.get('scale') : 'campfire',
  show: new Set(showParam ? showParam.split(',').filter((k) => SYSTEMS[k]) : Object.keys(SYSTEMS)),
  jumpy: false, flicker: false, speed: 1, bg: 0,
}
const knobs = { ...SCROLL_FIRE }
// The noise card's editable knob sets, one per preset; a scale draws its own at s.height / preset.height of the set's size.
const cardSets = new Map([[CAMPFIRE, { ...CAMPFIRE }], [TORCH, { ...TORCH }], [FIRE, { ...FIRE }]])
const cardKnobs = () => cardSets.get(SCALES[state.scale].card)
let cardX = null

// --- scene ------------------------------------------------------------------

const stage = document.getElementById('stage')
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.outputColorSpace = THREE.SRGBColorSpace
stage.appendChild(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 200)
const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
scene.add(new THREE.HemisphereLight(0x36466a, 0x0a0c10, 0.35))
const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshLambertMaterial({ color: 0x1c2418 }))
ground.rotation.x = -Math.PI / 2
scene.add(ground)

const props = new THREE.Group()
scene.add(props)
const WOOD = new THREE.MeshLambertMaterial({ color: 0x2a1c10 })
const STONE = new THREE.MeshLambertMaterial({ color: 0x3a3a3c })
const WAX = new THREE.MeshLambertMaterial({ color: 0xf0e4c4, emissive: 0xa89a78 })
const lights = []

function addProp(kind, x, s) {
  if (kind === 'logs') {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.3
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.8, 6), WOOD)
      log.position.set(x + Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12)
      log.rotation.set(Math.PI / 2 - 0.55, a, 0, 'YXZ')
      props.add(log)
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), STONE)
      stone.position.set(x + Math.cos(a) * 0.62, 0.06, Math.sin(a) * 0.62)
      props.add(stone)
    }
  } else {
    const r = { post: [0.04, 0.06], stick: [0.025, 0.03], candle: [0.013, 0.013] }[kind]
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r[0], r[1], s.y, 6), kind === 'candle' ? WAX : WOOD)
    m.position.set(x, s.y / 2, 0)
    props.add(m)
  }
  const light = new THREE.PointLight(0xff8a30, 1.5, s.height * 6, 1.5)
  light.position.set(x, s.y + s.height * 0.35, 0)
  props.add(light)
  lights.push(light)
}

const scroll = new ScrollFlames(1, knobs)
const card = new Flames(1, FIRE)
const shards = new ShardFlames(1, SHARD_CAMPFIRE)
const cel = new TriFlames(1, { ...TRI_FIRE })
scene.add(scroll.mesh, card.group, shards.group, cel.group)

const tags = []
function tag(text, x, s) {
  const el = document.createElement('div')
  el.className = 'tag'
  el.textContent = text
  stage.appendChild(el)
  tags.push({ el, at: new THREE.Vector3(x, 0, s.radius * 2) })
}

function layout() {
  const s = SCALES[state.scale]
  cel.shared.uSparkSize.value = s.sparkSize
  card.set(cardKnobs())
  shards.set(s.shards)
  props.clear()
  lights.length = 0
  for (const t of tags) t.el.remove()
  tags.length = 0
  scroll.count = cel.count = shards.count = card.count = 0
  cardX = null
  const shown = Object.keys(SYSTEMS).filter((k) => state.show.has(k))
  shown.forEach((k, i) => {
    const x = (i - (shown.length - 1) / 2) * s.spacing
    const at = { height: s.height, radius: s.radius, phase: 1.3 }
    if (k === 'scroll') scroll.place(0, x, s.y, 0, at)
    if (k === 'card') cardX = x
    if (k === 'shards') shards.place(0, x, s.y, 0, at)
    if (k === 'cel') cel.place(0, x, s.y, 0, at)
    addProp(s.prop, x, s)
    if (shown.length > 1) tag(SYSTEMS[k], x, s)
  })
  placeCard()
  cardShows.forEach((f) => f())
  controls.target.set(0, s.y + s.height * 0.5, 0)
  const d = Math.max(s.height * 3.5, s.spacing * Math.max(2, shown.length) * 0.8)
  camera.position.set(0, controls.target.y + d * 0.2, d)
  url.searchParams.set('scale', state.scale)
  url.searchParams.set('show', shown.join(','))
  history.replaceState(null, '', url)
  for (const b of scalesEl.children) b.classList.toggle('on', b.dataset.key === state.scale)
  for (const b of systemsEl.children) b.classList.toggle('on', state.show.has(b.dataset.key))
}

function placeCard() {
  if (cardX === null) return
  const s = SCALES[state.scale], k = cardKnobs()
  card.place(0, cardX, s.y, 0, { height: k.height * s.cardSize, radius: k.radius * s.cardSize, phase: 1.3 })
}

// --- controls ---------------------------------------------------------------

function buttons(el, keys, label, onClick) {
  for (const k of keys) {
    const b = document.createElement('button')
    b.textContent = label(k)
    b.dataset.key = k
    b.className = `qa-${el.id}-${k}`
    b.addEventListener('click', () => { onClick(k); layout() })
    el.appendChild(b)
  }
}
const scalesEl = document.getElementById('scales')
buttons(scalesEl, Object.keys(SCALES), (k) => k, (k) => { state.scale = k })
const systemsEl = document.getElementById('systems')
buttons(systemsEl, Object.keys(SYSTEMS), (k) => SYSTEMS[k], (k) => { if (!state.show.delete(k)) state.show.add(k) })

// `obj` is the object edited, or a function returning it when that changes with the scale.
function slider(parent, obj, key, min, max, step, help, onChange) {
  const get = typeof obj === 'function' ? obj : () => obj
  const row = document.createElement('div')
  row.className = 'row'
  row.innerHTML = `<label title="${help}">${key}</label><input type="range" class="qa-${parent.id}-${key}" min="${min}" max="${max}" step="${step}" /><span class="v"></span>`
  const input = row.querySelector('input'), out = row.querySelector('.v')
  const show = () => { input.value = get()[key]; out.textContent = get()[key].toFixed(2) }
  input.addEventListener('input', () => { get()[key] = Number(input.value); out.textContent = get()[key].toFixed(2); onChange?.() })
  show()
  parent.appendChild(row)
  return show
}

const _c = new THREE.Color()
function colorRow(parent, obj, key, help, onChange) {
  const get = typeof obj === 'function' ? obj : () => obj
  const row = document.createElement('div')
  row.className = 'row'
  row.innerHTML = `<label title="${help}">${key.replace('Color', '')}</label><input type="color" class="qa-${parent.id}-${key}" /><span class="v"></span>`
  const input = row.querySelector('input')
  input.addEventListener('input', () => { _c.set(input.value); get()[key] = [_c.r, _c.g, _c.b].map((v) => +v.toFixed(3)); onChange() })
  parent.appendChild(row)
  const show = () => { input.value = '#' + _c.setRGB(...get()[key]).getHexString() }
  show()
  return show
}

const apply = () => scroll.set(knobs)
// [key, min, max, step, help]
const KNOB_ROWS = [
  ['tilt', 0, 1, 0.05, 'how far the card pitches toward an eye above, as a fraction of its elevation'],
  ['width', 0.3, 1, 0.01, 'the teardrop at its widest, as a fraction of the card'],
  ['speed', 0, 4, 0.05, 'flame heights a second the noise rises'],
  ['stretch', 0.1, 2, 0.01, 'noise tiles per flame height: lower is taller streaks'],
  ['grain', 0.1, 3, 0.01, 'noise tiles per card width: higher is more, thinner tongues'],
  ['erode', 0, 2.5, 0.01, 'how much the noise eats the teardrop at the tip (a third of it at the foot)'],
  ['soft', 0.01, 0.6, 0.01, 'the edge\'s fade: low is a hard cel edge, high a glow'],
  ['core', 0.05, 1, 0.01, 'how deep into the flame the colour reaches hot'],
  ['gain', 0.2, 3, 0.05, 'brightness'],
]
const slidersEl = document.getElementById('sliders')
const shows = KNOB_ROWS.map(([k, min, max, step, help]) => slider(slidersEl, knobs, k, min, max, step, help, apply))

const colorsEl = document.getElementById('colors')
const colorShows = [['hotColor', 'the hot end, at the core'], ['edgeColor', 'the cool end, at the frayed edge']].map(([key, help]) => colorRow(colorsEl, knobs, key, help, apply))

const applyCard = () => { card.set(cardKnobs()); placeCard() }
// [key, min, max, step, help]; height and radius are the set's metres, which the bench scales to the scale shown.
const CARD_ROWS = [
  ['height', 0.05, 1.6, 0.01, 'the flame\'s height in metres (campfire 0.83, torch 0.24; the glade and candle scales shrink the lamp set): raise it to stretch the flame taller'],
  ['radius', 0.03, 1.2, 0.01, 'the card\'s half-width in metres: the room the outline has to blow about in'],
  ['width', 0.2, 1, 0.01, 'the still teardrop at its widest, as a fraction of the card\'s half-width'],
  ['speed', 0, 5, 0.05, 'noise scroll, cycles a second'],
  ['stretch', 0.2, 4, 0.01, 'noise cycles per flame height: lower is longer, taller licks'],
  ['turb', 0, 1.5, 0.01, 'how far the noise blows the outline about at the tip, in half-widths (a sixth of it at the foot)'],
  ['cut', 0, 2, 0.01, 'how hard the noise tears tongues off the tip'],
  ['sway', 0, 0.5, 0.01, 'how far the whole flame leans at the tip, in half-widths'],
  ['edge', 0.02, 1, 0.01, 'the feathered rim\'s width: low is a crisp outline'],
  ['core', 0.35, 1, 0.01, 'where the body turns to the near-white core: lower is more core'],
  ['gain', 0.2, 4, 0.05, 'brightness (additive, so it also brightens what is behind)'],
  ['sheets', 1, 3, 1, '1 is a billboard; 2 or 3 are fixed crossed cards, for a fire seen from above'],
  ['tilt', 0, 1, 0.05, 'how far a billboard pitches toward an eye above it, as a fraction of the eye\'s elevation'],
]
const cardSlidersEl = document.getElementById('card-sliders')
const cardColorsEl = document.getElementById('card-colors')
const cardShows = [
  ...CARD_ROWS.map(([k, min, max, step, help]) => slider(cardSlidersEl, cardKnobs, k, min, max, step, help, applyCard)),
  ...[['edgeColor', 'the translucent rim'], ['tipColor', 'the tongues and the upper half'], ['hotColor', 'the body'], ['coreColor', 'the near-white core, lower half only']]
    .map(([key, help]) => colorRow(cardColorsEl, cardKnobs, key, help, applyCard)),
]
document.getElementById('card-reset').addEventListener('click', () => {
  const preset = SCALES[state.scale].card
  Object.assign(cardKnobs(), preset)
  cardShows.forEach((f) => f())
  applyCard()
})
document.getElementById('card-copy').addEventListener('click', () => navigator.clipboard.writeText(JSON.stringify(cardKnobs())))

const benchEl = document.getElementById('bench')
slider(benchEl, state, 'speed', 0, 3, 0.05, 'the clock rate')
slider(benchEl, state, 'bg', 0, 1, 0.01, 'the sky behind, black to noon')

let paused = false, spinning = false
const toggle = (id, fn) => document.getElementById(id).addEventListener('click', (e) => e.target.classList.toggle('on', fn()))
toggle('jumpy', () => (state.jumpy = !state.jumpy))
toggle('flicker', () => (state.flicker = !state.flicker))
toggle('pause', () => (paused = !paused))
toggle('spin', () => (spinning = !spinning))
document.getElementById('reset').addEventListener('click', () => {
  Object.assign(knobs, SCROLL_FIRE)
  shows.forEach((f) => f())
  colorShows.forEach((f) => f())
  apply()
})
document.getElementById('copy').addEventListener('click', () => navigator.clipboard.writeText(JSON.stringify(knobs)))

// --- the loop ---------------------------------------------------------------

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight
  renderer.setSize(w, h, false)
  renderer.domElement.style.width = w + 'px'
  renderer.domElement.style.height = h + 'px'
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)

const glow = [1, 1, 1]
const statsEl = document.getElementById('stats')
const _v = new THREE.Vector3()
let t = 0, last = performance.now(), frames = 0, msAcc = 0, lastPanel = 0, roll = 1, lastRoll = 0, shardLod = 0
function frame() {
  const now = performance.now()
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
  last = now
  if (!paused) t += dt * state.speed
  if (spinning) {
    const r = Math.hypot(camera.position.x - controls.target.x, camera.position.z - controls.target.z)
    const a = Math.atan2(camera.position.z - controls.target.z, camera.position.x - controls.target.x) + dt * 0.4
    camera.position.x = controls.target.x + Math.cos(a) * r
    camera.position.z = controls.target.z + Math.sin(a) * r
  }
  controls.update()
  if (now - lastRoll > 50) { roll = 0.5 + 0.5 * Math.random(); lastRoll = now }
  const level = state.jumpy ? roll : flicker(t, 0)
  for (const l of lights) l.intensity = 1.5 * level
  glow.fill(state.flicker ? level : 1)
  scroll.update(t, glow)
  card.update(t, glow)
  const lods = shards.update(t, glow, camera.position)
  shardLod = shards.count ? lods[0] : '-'
  cel.update(t, glow)
  const bg = state.bg
  renderer.setClearColor(new THREE.Color(0.02 + bg * 0.4, 0.03 + bg * 0.55, 0.06 + bg * 0.9))
  renderer.render(scene, camera)

  const w = stage.clientWidth, h = stage.clientHeight
  for (const tg of tags) {
    _v.copy(tg.at).project(camera)
    tg.el.style.display = _v.z < 1 ? '' : 'none'
    tg.el.style.left = ((_v.x + 1) / 2) * w + 'px'
    tg.el.style.top = ((1 - _v.y) / 2) * h + 6 + 'px'
  }

  frames++
  msAcc += dt * 1000
  if (now - lastPanel > 500) {
    const info = renderer.info.render
    statsEl.textContent = `${(msAcc / frames).toFixed(1)} ms · ${info.calls} draws · tris: scroll ${scroll.triangles()}, card ${card.triangles()}, shards ${shards.triangles()} (lod ${shardLod}), cel ${cel.triangles()}`
    frames = 0
    msAcc = 0
    lastPanel = now
  }
  requestAnimationFrame(frame)
}

try {
  resize()
  layout()
  requestAnimationFrame(frame)
  requestAnimationFrame(() => requestAnimationFrame(() => { window.__shot = true }))
} catch (e) {
  document.getElementById('err').textContent = String(e.stack || e)
  window.PROBE_ERR = String(e)
  throw e
}
