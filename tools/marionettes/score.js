// How far a species' marionette is from its mesh, drawn side by side under the /models page's lights: `bake.mjs --score` prints it.
import THREE from '../../src/three-instance.js'
import { COLS, END, Marionettes, loadMarionette } from '../../src/v2/render/marionettes.js'
import { cloneBones } from '../../src/v2/render/puppet.js'
import { rigOf } from '../../src/v2/render/marionette-cut.js'
import { loadBody } from './load.js'

const PX = 96 // about what a body covers where the game hands over to its marionette
const HEADINGS = 24, HEIGHTS = [8, 35] // round the body, and degrees above it
const SUNS = { page: [3, 5, 2], front: [0, 0.4, 1], behind: [0, 0.4, -1], left: [-1, 0.4, 0], right: [1, 0.4, 0], overhead: [0, 1, 0], sky: null, flat: null } // `flat` lights every facing alike, so it compares the colours alone

async function pngOf(canvas) {
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** `{ outline, colour, light, sheet }` of `spec`: `outline` and `colour` a number a heading (0 is ahead, 90 its right side; share of the pixels either covers that only one does, and the mean difference where both do), `light` the marionette's brightness over the mesh's, where both cover, for each sun, turning with the eye, `sheet` a png of both. `end`, if given, stands in for the torso's end cards' `{ from, reach }`; `suns` the ones to try. */
export async function score(renderer, spec, end = null, suns = Object.keys(SUNS)) {
  const asset = await loadBody(spec), file = await loadMarionette(spec.id)
  if (end) {
    for (let r = 0; r < file.head.rows; r++) {
      const at = r * COLS * 4
      if (file.rows[at + 11] !== END) continue
      const lo = file.rows[at + 20], hi = file.rows[at + 21], mid = (lo + hi) / 2
      file.rows[at + 20] = mid + (lo - mid) * end.reach; file.rows[at + 21] = mid + (hi - mid) * end.reach; file.rows[at + 22] = end.from
    }
  }
  const pool = new Marionettes({ max: 1 }), kind = pool.add(file), I = new THREE.Matrix4()
  pool.finish()
  const copies = new Map(), root = cloneBones(asset.root, copies), stand = new THREE.Group()
  const mesh = new THREE.SkinnedMesh(asset.tiers[0], new THREE.MeshLambertMaterial({ map: asset.map, alphaTest: 0.5 }))
  stand.add(root, mesh)
  if (asset.extras === null) stand.applyMatrix4(rigOf(asset.skeleton.bones, asset.skeleton.boneInverses, null).square)
  mesh.bind(new THREE.Skeleton(asset.skeleton.bones.map((b) => copies.get(b)), asset.skeleton.boneInverses), new THREE.Matrix4())
  mesh.frustumCulled = false
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff1dc, 2.2), sky = new THREE.HemisphereLight(0xe4ecff, 0x5b4c3c, 1.8)
  scene.add(sky, sun, stand, pool.mesh)
  const mixer = new THREE.AnimationMixer(root)
  const rt = new THREE.WebGLRenderTarget(PX, PX, { type: THREE.HalfFloatType, samples: 4 })
  const cam = new THREE.PerspectiveCamera(14, 1, 0.01, 1000), at = new THREE.Vector3()
  const shot = (which) => {
    stand.visible = which === 'mesh'
    pool.mesh.visible = which !== 'mesh'
    renderer.setRenderTarget(rt)
    renderer.setClearColor(0, 0)
    renderer.clear()
    renderer.render(scene, cam)
    const raw = new Uint16Array(PX * PX * 4)
    renderer.readRenderTargetPixels(rt, 0, 0, PX, PX, raw)
    return Float32Array.from(raw, THREE.DataUtils.fromHalfFloat)
  }
  const outline = new Array(HEADINGS).fill(0), colour = new Array(HEADINGS).fill(0), light = {}
  const clips = [...new Set(['idle', 'walk', 'fly'].filter((c) => kind.clips.has(c)))]
  const moments = clips.flatMap((c) => [0.1, 0.6].map((u) => [c, u * kind.clips.get(c).seconds]))
  const pose = (name, t) => {
    mixer.stopAllAction()
    mixer.clipAction(asset.clips.find((c) => c.name === name)).play()
    mixer.setTime(t)
    stand.updateMatrixWorld(true)
    pool.begin(); pool.put(kind, name, I, t); pool.end()
    mesh.computeBoundingSphere()
    at.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld)
  }
  const look = (h, up) => {
    const a = (h / HEADINGS) * 2 * Math.PI, e = THREE.MathUtils.degToRad(up), d = mesh.boundingSphere.radius / Math.sin(THREE.MathUtils.degToRad(7))
    cam.position.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(d).add(at)
    cam.lookAt(at)
    cam.updateMatrixWorld(true)
  }
  // Under the page's sun, at its first moment: a row of the mesh over a row of the marionette for each height, a heading a column.
  const sheet = new OffscreenCanvas(PX * HEADINGS, PX * HEIGHTS.length * 2), ink = sheet.getContext('2d')
  ink.fillStyle = '#7d8a99'
  ink.fillRect(0, 0, sheet.width, sheet.height)
  const show = (px, x, y) => {
    const img = ink.getImageData(x, y, PX, PX)
    for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) {
      const from = ((PX - 1 - j) * PX + i) * 4, to = (j * PX + i) * 4
      if (px[from + 3] > 0.5) for (let k = 0; k < 3; k++) img.data[to + k] = 255 * Math.min(1, px[from + k]) ** (1 / 2.2)
    }
    ink.putImageData(img, x, y)
  }
  const luma = (px, i) => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
  for (const sunName of suns) {
    const dir = SUNS[sunName]
    let lit = 0, want = 0
    sun.intensity = dir ? 2.2 : 0
    sky.groundColor.set(sunName === 'flat' ? 0xe4ecff : 0x5b4c3c)
    for (const [name, t] of moments) {
      pose(name, t)
      for (const up of HEIGHTS) for (let h = 0; h < HEADINGS; h += sunName === 'page' ? 1 : 4) {
        look(h, up)
        if (dir) { sun.position.set(...dir); if (sunName !== 'page') sun.position.applyQuaternion(cam.quaternion) }
        const a = shot('mesh'), b = shot('marionette')
        if (sunName === 'page' && name === moments[0][0] && t === moments[0][1]) { const y = HEIGHTS.indexOf(up) * 2 * PX; show(a, h * PX, y); show(b, h * PX, y + PX) }
        let one = 0, both = 0, off = 0, la = 0, lb = 0
        for (let i = 0; i < a.length; i += 4) {
          const p = a[i + 3] > 0.5, q = b[i + 3] > 0.5
          if (p && q) { both++; la += luma(a, i); lb += luma(b, i); for (let k = 0; k < 3; k++) off += Math.abs(Math.sqrt(a[i + k]) - Math.sqrt(b[i + k])) / 3 } else if (p || q) one++
        }
        if (!both) throw new Error(`score: "${spec.id}" is not in view`)
        want += la / both; lit += lb / both
        if (sunName === 'page') { const w = 1 / moments.length / HEIGHTS.length; outline[h] += w * one / (one + both); colour[h] += w * off / Math.max(both, 1) }
      }
    }
    light[sunName] = lit / want
  }
  renderer.setRenderTarget(null)
  rt.dispose(); pool.dispose(); mesh.material.dispose()
  return { outline, colour, light, sheet: await pngOf(sheet) }
}
