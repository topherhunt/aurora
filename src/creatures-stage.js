// Many 3D views through ONE WebGL context: a fixed canvas sits behind the page and each frame every
// on-screen cell is drawn into its own scissored rectangle of it.
import THREE from './three-instance.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'

// A one-shot clip holds its last pose this long before it repeats, so its end can be read.
const HOLD_S = { die: 1.2, death: 1.2, dead: 1.2, attack: 0.5, recoil: 0.5, flinch: 0.5, grab: 0.5, headbutt: 0.5, snap: 0.5, stomp: 0.5 }
const LOD_MESH = /-lod\d+-mesh$/
const FOV = 30
const AZIMUTH = THREE.MathUtils.degToRad(50)
const ELEVATION = THREE.MathUtils.degToRad(20)

export class Stage {
  constructor(onError) {
    this.loader = new GLTFLoader()
    this.files = new Map()
    this.cells = []
    this.clock = new THREE.Clock()
    this.zoomEl = null
    const canvas = document.createElement('canvas')
    canvas.className = 'qa-creatures-canvas'
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:0;pointer-events:none;'
    document.body.prepend(canvas)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.setScissorTest(true)
    this.renderer.setAnimationLoop(() => {
      try {
        this.frame()
      } catch (e) {
        this.renderer.setAnimationLoop(null)
        onError(e)
      }
    })
    this.onError = onError
    // Clicking a cell gives it the wheel; clicking anywhere else gives the wheel back to the page.
    document.addEventListener('pointerdown', (e) => {
      const hit = this.cells.find((c) => c.controls && c.el.contains(e.target))
      this.zoomEl = hit ? hit.el : null
      for (const c of this.cells) this.setZoom(c)
    }, { capture: true })
  }

  setZoom(cell) {
    if (!cell.controls) return
    cell.controls.enableZoom = cell.el === this.zoomEl
    cell.el.classList.toggle('zoom-on', cell.el === this.zoomEl)
  }

  // opts: { model: glb url, clip: name or null (rest pose), orbit: bool }
  add(el, opts) {
    this.cells.push({ el, opts, loaded: false, startS: this.clock.getElapsedTime() })
  }

  clear() {
    for (const c of this.cells) c.controls?.dispose()
    this.cells = []
    this.zoomEl = null
  }

  file(url) {
    let f = this.files.get(url)
    if (!f) {
      f = this.loader.loadAsync(url)
      this.files.set(url, f)
    }
    return f
  }

  // Cells load on first sight, so a long grid fetches only what is scrolled to.
  async load(cell) {
    const gltf = await this.file(cell.opts.model)
    const model = cloneSkinned(gltf.scene)
    // The GLB carries its LOD rungs as sibling meshes; only the full-detail mesh is shown.
    for (const lod of model.children.filter((o) => LOD_MESH.test(o.name))) lod.removeFromParent()
    const { scene, camera, focus, reach, distance } = frameModel(model)
    if (!this.cells.includes(cell)) return
    cell.scene = scene
    cell.camera = camera
    if (cell.opts.orbit) {
      const controls = new OrbitControls(camera, cell.el)
      controls.target.copy(focus)
      controls.enablePan = false
      controls.zoomToCursor = true
      controls.minDistance = reach * 0.15
      controls.maxDistance = distance * 2
      controls.enableDamping = true
      controls.maxPolarAngle = THREE.MathUtils.degToRad(88)
      controls.update()
      cell.controls = controls
      this.setZoom(cell)
    }
    if (cell.opts.clip !== null) {
      const clip = gltf.animations.find((a) => a.name === cell.opts.clip)
      if (!clip) throw new Error(`${cell.opts.model} has no clip "${cell.opts.clip}"`)
      cell.mixer = new THREE.AnimationMixer(model)
      cell.mixer.clipAction(clip).play()
      cell.clip = clip
    }
  }

  frame() {
    const r = this.renderer
    const w = window.innerWidth
    const h = window.innerHeight
    const size = r.getSize(new THREE.Vector2())
    if (size.x !== w || size.y !== h) r.setSize(w, h, false)
    r.setScissor(0, 0, w, h)
    r.setClearColor(0x000000, 0)
    r.clear()
    const now = this.clock.getElapsedTime()
    for (const cell of this.cells) {
      const rect = cell.el.getBoundingClientRect()
      if (rect.bottom < 0 || rect.top > h || rect.right < 0 || rect.left > w || rect.width === 0) continue
      if (!cell.loaded) {
        cell.loaded = true
        cell.el.dataset.loading = '1'
        this.load(cell).then(() => { delete cell.el.dataset.loading; cell.el.dataset.ready = '1' }).catch(this.onError)
      }
      const { scene, camera } = cell
      if (!scene) continue
      if (cell.mixer) {
        // Time is set, not stepped: each cell loops on its own schedule and a one-shot holds its end pose.
        const d = cell.clip.duration
        const t = (now - cell.startS) % (d + (HOLD_S[cell.clip.name] ?? 0))
        cell.mixer.setTime(Math.min(t, d - 1e-3))
      }
      cell.controls?.update()
      camera.aspect = rect.width / rect.height
      camera.updateProjectionMatrix()
      const y = h - rect.bottom
      r.setViewport(rect.left, y, rect.width, rect.height)
      r.setScissor(rect.left, y, rect.width, rect.height)
      r.render(scene, camera)
    }
  }
}

// A model on a ground disc under hemisphere + sun light, with a camera framing its bounding sphere.
function frameModel(model) {
  model.traverse((o) => { if (o.isMesh) o.frustumCulled = false })
  const box = new THREE.Box3().setFromObject(model)
  const sphere = box.getBoundingSphere(new THREE.Sphere())
  const reach = Math.max(sphere.radius, 0.05)
  const focus = new THREE.Vector3(sphere.center.x, box.min.y + (box.max.y - box.min.y) * 0.45, sphere.center.z)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#2a2e36')
  const sun = new THREE.DirectionalLight('#fff2dd', 2.2)
  sun.position.set(-2 * reach, 4 * reach, 1.6 * reach)
  const disc = new THREE.Mesh(new THREE.CircleGeometry(reach * 1.6, 64), new THREE.MeshStandardMaterial({ color: '#4f5a35', roughness: 1 }))
  disc.rotation.x = -Math.PI / 2
  const grid = new THREE.GridHelper(reach * 3.2, 16, '#6f7a52', '#5f6a45')
  grid.position.y = reach * 0.002
  scene.add(model, new THREE.HemisphereLight('#d8dcff', '#4a3f30', 1.2), sun, disc, grid)
  const camera = new THREE.PerspectiveCamera(FOV, 1, reach / 100, reach * 40)
  const distance = (reach * 0.9) / Math.sin(THREE.MathUtils.degToRad(FOV / 2))
  camera.position.set(
    focus.x + distance * Math.cos(ELEVATION) * Math.sin(AZIMUTH),
    focus.y + distance * Math.sin(ELEVATION),
    focus.z + distance * Math.cos(ELEVATION) * Math.cos(AZIMUTH),
  )
  camera.lookAt(focus)
  return { scene, camera, focus, reach, distance }
}
