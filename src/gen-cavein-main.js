import THREE from './three-instance.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { caveinTiers, CAVEIN_LOD_AT } from './v2/render/cavein.js'
import { PILE } from './v2/caves/cavein-pile.js'
import { CAVEIN, caveinTiles, caveinSpan } from './v2/caves/cavein.js'
import { CULL_M } from './v2/caves/mesh.js'
import { ROCK_TILE_MEAN } from './textures.js'

// The cave-in bench (gen-cavein.html): the passage `wide` x `rise` with its pile tiles in, shaded as cave-room.js's PILE stone under a torch at the eye, and what it costs: stones and triangles per tier, and per distance.

// Cave-ins per cave and tiles per cave-in, from tmp/cavein-census.mjs over caves 11-18.
const CENSUS = 'Over eight caves: 2-11 cave-ins a cave (mean 7.5), 1-2 tiles each (mean 1.1).'

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.outputColorSpace = THREE.SRGBColorSpace
document.body.appendChild(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x020306)
const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 300)
const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(0, 2.5, 0)

const stone = new THREE.TextureLoader().load('rocks/stone.png')
stone.colorSpace = THREE.SRGBColorSpace
stone.wrapS = stone.wrapT = THREE.RepeatWrapping
const material = new THREE.ShaderMaterial({
  uniforms: { uStone: { value: stone }, uEye: { value: camera.position } },
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
attribute float tone;
varying vec3 vP;
varying vec3 vN;
varying float vTone;
void main() {
  vTone = tone;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vP = w.xyz;
  mat3 m = mat3(modelMatrix) * mat3(instanceMatrix);
  vN = normalize(m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))));
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragmentShader: /* glsl */ `
uniform sampler2D uStone;
uniform vec3 uEye;
varying vec3 vP;
varying vec3 vN;
varying float vTone;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 w = pow(abs(n), vec3(4.0));
  w /= w.x + w.y + w.z;
  vec2 s = vec2(1.0 / 2.2);
  vec3 t = texture2D(uStone, vP.zy * s).rgb * w.x + texture2D(uStone, vP.xz * s).rgb * w.y + texture2D(uStone, vP.xy * s).rgb * w.z;
  vec3 alb = vec3(0.17, 0.155, 0.14) * vTone * mix(vec3(1.0), t / vec3(${ROCK_TILE_MEAN.map((v) => v.toFixed(4)).join(', ')}), 0.85);
  vec3 l = uEye + vec3(0.3, -0.3, 0.0) - vP;
  float d = length(l), k = clamp(1.0 - d / 18.0, 0.0, 1.0);
  vec3 lit = vec3(1.0, 0.72, 0.45) * 2.6 * k * k * (0.3 + 0.7 * max(dot(n, l / d), 0.0)) + vec3(0.1, 0.16, 0.2) * (0.5 + 0.5 * n.y);
  gl_FragColor = vec4(alb * lit, 1.0);
  #include <colorspace_fragment>
}`,
})
const wallMaterial = new THREE.MeshBasicMaterial({ color: 0x0b0a09, side: THREE.DoubleSide })

const tiers = caveinTiers()
const stats = document.getElementById('stats')
const tierTable = document.querySelector('.qa-tiers')
const distTable = document.querySelector('.qa-distance')
document.querySelector('.qa-census').textContent = CENSUS
let lod = 'auto'
let showWalls = true
let group = null
let meshes = []
let walls = null
let size = 1

// The ladder's size (cave-room.js _ladder): the tile's largest extent over the unit box 2 radius x 1 x 2 radius; the eye's distance is to the tile's foot, as _pick measures it.
const tierAt = (d) => (d > CULL_M ? tiers.length : CAVEIN_LOD_AT.filter((b) => d / size >= b).length)

function rebuild() {
  if (group !== null) scene.remove(group)
  group = new THREE.Group()
  const wide = Number(document.getElementById('wide').value), rise = Number(document.getElementById('rise').value)
  const tiles = caveinTiles(wide, rise, Number(document.getElementById('seed').value))
  size = Math.max(2 * CAVEIN.radius * tiles[0].sx, tiles[0].sy)
  const along = Math.max(...tiles.map((t) => caveinSpan(t.turn, t.sx, t.sz, 0).along))
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3()
  meshes = tiers.map((t) => {
    const mesh = new THREE.InstancedMesh(t.geometry, material, tiles.length)
    tiles.forEach((tile, i) => mesh.setMatrixAt(i, m.compose(p.set(tile.u - wide / 2, -tile.sink, 0), q.setFromEuler(new THREE.Euler(0, tile.turn, 0)), s.set(tile.sx, tile.sy, tile.sz))))
    group.add(mesh)
    return mesh
  })
  // The passage: floor, walls and roof, a box open at both ends, so what the tiles bury shows as buried.
  const len = 2 * along + 8
  walls = new THREE.Group()
  const slab = (w, x, y, rz) => { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2).rotateZ(rz), wallMaterial); g.position.set(x, y, 0); walls.add(g) }
  slab(wide, 0, 0, 0)
  slab(wide, 0, rise, 0)
  slab(rise, -wide / 2, rise / 2, Math.PI / 2)
  slab(rise, wide / 2, rise / 2, Math.PI / 2)
  walls.visible = showWalls
  group.add(walls)
  scene.add(group)
  controls.target.set(0, rise / 2, 0)
  camera.position.set(0.15 * wide, 0.45 * rise, 2.2 * along)

  stats.textContent = `${tiles.length} tile${tiles.length > 1 ? 's' : ''} of ${tiles[0].sx.toFixed(1)} x ${tiles[0].sy.toFixed(1)} x ${tiles[0].sz.toFixed(1)} m (per unit of the pile's top), turned ${tiles.map((t) => `${Math.round((t.turn * 180) / Math.PI)}°`).join(', ')}; ${PILE.stones.length} stones settled in a ${PILE.wide} m passage to ${PILE.top.toFixed(2)} m high (each stone here ${(tiles[0].sx / PILE.top).toFixed(2)} x ${(tiles[0].sy / PILE.top).toFixed(2)} its baked size), around two black sheets through its middle; one draw call per tier in use`
  tierTable.innerHTML = '<tr><th>tier</th><th>stones</th><th>tris / tile</th><th>tris here</th><th>drawn from</th></tr>' + tiers.map((t, i) => `<tr><td>LOD${i}</td><td>${t.stones}</td><td>${t.tris}</td><td>${t.tris * tiles.length}</td><td>${i === 0 ? 0 : (CAVEIN_LOD_AT[i - 1] * size).toFixed(0)} m</td></tr>`).join('')
  const ds = [2, 5, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 90]
  const max = tiers[0].tris * tiles.length
  distTable.innerHTML = '<tr><th>eye at</th><th>tier</th><th>tris</th><th class="bar"></th></tr>' + ds.map((d) => {
    const r = tierAt(d), tris = r < tiers.length ? tiers[r].tris * tiles.length : 0
    return `<tr><td>${d} m</td><td>${r < tiers.length ? `LOD${r}` : 'culled'}</td><td>${tris}</td><td class="bar"><span style="width:${(100 * tris) / max}%"></span></td></tr>`
  }).join('')
}

for (const id of ['wide', 'rise', 'seed']) document.getElementById(id).addEventListener('input', rebuild)
for (const b of document.querySelectorAll('.qa-lod')) {
  b.addEventListener('click', () => {
    lod = b.dataset.lod
    for (const o of document.querySelectorAll('.qa-lod')) o.classList.toggle('on', o === b)
  })
}
document.getElementById('wire').addEventListener('click', (e) => {
  material.wireframe = !material.wireframe
  e.target.classList.toggle('on', material.wireframe)
})
document.getElementById('walls').addEventListener('click', (e) => {
  showWalls = !showWalls
  walls.visible = showWalls
  e.target.classList.toggle('on', showWalls)
})

function resize() {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()
rebuild()
renderer.setAnimationLoop(() => {
  controls.update()
  const r = lod === 'auto' ? tierAt(camera.position.length()) : Number(lod)
  meshes.forEach((m, i) => { m.visible = i === r })
  renderer.render(scene, camera)
})
