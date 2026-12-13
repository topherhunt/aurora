import THREE from './three-instance.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { showMeshStats } from './mesh-stats.js'

// Dev-server only: the clips are read from tools/creatures/work (gitignored) through /__creature-assets.
// Each anim-<clip>.glb carries the whole skinned mesh, so a clip is shown by swapping in its own scene.
const ID = 'rumpus'
const WORK = `/tools/creatures/work/${ID}`
const $ = (sel) => document.querySelector(sel)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.setSize(innerWidth, innerHeight)
renderer.outputColorSpace = THREE.SRGBColorSpace
document.body.appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x0a0e16)
scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x2a2018, 1.6))
const sun = new THREE.DirectionalLight(0xffffff, 2.2)
sun.position.set(1.5, 3, 2)
scene.add(sun)
const ground = new THREE.Group()
ground.add(new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x3a3a40 })),
  new THREE.GridHelper(2, 20, 0x2b4a72, 0x1a2638))
scene.add(ground)

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.01, 50)
const controls = new OrbitControls(camera, renderer.domElement)

// The rig faces -z. Framed once, from the first clip's bind bounds, so a later clip keeps the user's orbit.
let framed = null
function frame(object) {
  object.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(object, true) // precise: a skinned mesh's raw geometry bounds ignore its bones
  const size = box.getSize(new THREE.Vector3())
  const span = Math.max(size.x, size.z)
  ground.scale.setScalar(span * 1.5)
  controls.target.set(0, size.y * 0.45, 0)
  camera.position.set(span * 1.5, size.y * 1.8, -span * 1.8)
  controls.update()
  return `${size.z.toFixed(2)} m long, ${size.y.toFixed(2)} m tall`
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
})

const status = (text, err = false) => {
  $('#status').textContent = text
  $('#status').classList.toggle('err', err)
}

const loader = new GLTFLoader()
const loaded = new Map()
let model = null, mixer = null, skeleton = null

async function play(name, button) {
  if (!loaded.has(name)) {
    const [gltf, spec] = await Promise.all([
      loader.loadAsync(`${WORK}/anim-${name}.glb`),
      fetch(`/tools/creatures/anim/clips/${ID}/${name}.json`).then((r) => {
        if (!r.ok) throw new Error(`no spec for ${name}: HTTP ${r.status}`)
        return r.json()
      }),
    ])
    if (gltf.animations.length !== 1) throw new Error(`anim-${name}.glb holds ${gltf.animations.length} clips, expected 1`)
    loaded.set(name, { gltf, loops: spec.loops !== false, kind: spec.kind === 'pose' ? 'pose' : 'gait' })
  }
  const { gltf, loops, kind } = loaded.get(name)
  if (model) scene.remove(model, skeleton)
  model = gltf.scene
  framed ??= frame(model)
  showMeshStats($('.qa-mesh-stats'), model)
  skeleton = new THREE.SkeletonHelper(model)
  skeleton.visible = $('.qa-skeleton').checked
  scene.add(model, skeleton)
  mixer = new THREE.AnimationMixer(model)
  const action = mixer.clipAction(gltf.animations[0])
  if (!loops) {
    action.setLoop(THREE.LoopOnce)
    action.clampWhenFinished = true
  }
  action.play()
  for (const b of document.querySelectorAll('.qa-clip')) b.classList.toggle('on', b === button)
  status(`${name} -- ${kind}, ${gltf.animations[0].duration.toFixed(2)}s${loops ? ', loops' : ', once (click again to replay)'} · ${framed}`)
}

async function clipButtons() {
  const res = await fetch(`/__creature-assets?id=${ID}`)
  if (!res.ok) throw new Error(`/__creature-assets: HTTP ${res.status} -- this page needs the dev server`)
  const { anims } = await res.json()
  if (!anims.length) throw new Error(`no anim-*.glb in ${WORK} -- run node tools/creatures/anim/build.mjs ${ID}`)
  const names = anims.map((f) => f.slice('anim-'.length, -'.glb'.length))
  for (const name of names) {
    const b = document.createElement('button')
    b.className = `qa-clip qa-clip-${name}`
    b.textContent = name
    b.onclick = () => play(name, b).catch((e) => status(e.message, true))
    $('.qa-clips').append(b)
  }
  return names
}

async function soundButtons() {
  const manifest = await (await fetch('/tools/sfx/manifest.json')).json()
  const sounds = manifest.filter((j) => j.id.startsWith(`${ID}-`))
  for (const { id, prompt } of sounds) {
    const url = `/sounds/${id}.mp3`
    const b = document.createElement('button')
    b.className = `qa-sound qa-sound-${id}`
    b.textContent = id.slice(ID.length + 1)
    b.title = prompt
    $('.qa-sounds').append(b)
    const head = await fetch(url, { method: 'HEAD' })
    if (!head.ok) {
      b.classList.add('missing')
      b.textContent += ' (not generated)'
      continue
    }
    b.onclick = () => new Audio(url).play().catch((e) => status(`${id}: ${e.message}`, true))
  }
}

$('.qa-skeleton').onchange = (e) => { if (skeleton) skeleton.visible = e.target.checked }

const timer = new THREE.Timer()
renderer.setAnimationLoop((t) => {
  timer.update(t)
  mixer?.update(timer.getDelta() * Number($('.qa-speed').value))
  renderer.render(scene, camera)
})

const names = await clipButtons()
const first = names.includes('idle') ? 'idle' : names[0]
await play(first, document.querySelector(`.qa-clip-${first}`))
await soundButtons()
