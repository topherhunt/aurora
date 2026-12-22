// Node-side gates for the marionettes (src/v2/render/marionettes.js) and their trial crowd (marionette-trial.js), on the shipped creature files.
//
//   node scripts/check-marionettes.mjs
//
// What can go wrong without throwing: a species whose rest and poses are in different frames (a body in pieces, or lying on its side); a bone no part carries (a limb left out of every picture); a loop that takes a body nearer or farther than the battery says.

import * as THREE from 'three'
import { QUADS, TILE, bakePoses, buildSpecies, partsOf, rigOf } from '../src/v2/render/marionettes.js'
import { COUNT, FAR_M, NEAR_M, ROSTER, layLoops } from '../src/v2/render/marionette-trial.js'
import { cloneBones } from '../src/v2/render/puppet.js'
import { picturelessGlb } from './lib/people-rigs.mjs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}

let pictures = 0
for (const spec of ROSTER) {
  console.log(spec.url)
  const gltf = await picturelessGlb(spec.url)
  const meshes = []
  gltf.scene.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o) })
  meshes.sort((a, b) => b.geometry.index.count - a.geometry.index.count)
  const { skeleton, geometry } = meshes[0]
  const extras = spec.extras === null ? null : gltf.scene.userData[spec.extras]
  const asset = { root: skeleton.bones.find((b) => !b.parent?.isBone), skeleton, clips: gltf.animations, extras }
  const rig = rigOf(skeleton.bones, skeleton.boneInverses, extras)

  const parts = partsOf(rig)
  const carried = parts.flatMap((p) => p.joints).sort((a, b) => a - b)
  check(carried.length === rig.joints.length && carried.every((j, i) => j === i), 'every bone is in exactly one part', `${carried.length} of ${rig.joints.length}, ${parts.length} parts`)

  const P = geometry.attributes.position, v = new THREE.Vector3(), box = new THREE.Box3()
  for (let i = 0; i < P.count; i++) box.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(rig.square))
  const size = box.getSize(new THREE.Vector3())
  const at = (n) => rig.joints.find((j) => j.name === n).at
  check(Math.abs(box.min.y) < 0.03 * Math.max(size.x, size.y), 'at rest its feet are on the ground', `lowest ${box.min.y.toFixed(3)}`)
  if (!spec.tall) check(at(rig.head.at(-1)).x > at(rig.spine[0]).x, 'its head is ahead of its hips, along +X')

  // The clip through the table's poses against the clip through three's own skeleton, at a frame the baker did not start on.
  const { data, frames, joints, seconds } = bakePoses(asset, rig, spec.clip)
  const copies = new Map(), root = cloneBones(asset.root, copies), mixer = new THREE.AnimationMixer(root)
  mixer.clipAction(asset.clips.find((c) => c.name === spec.clip)).play()
  const f = Math.floor(frames / 3)
  mixer.setTime((f / frames) * seconds)
  root.updateMatrixWorld(true)
  let worst = 0
  const q = new THREE.Quaternion(), want = new THREE.Vector3(), got = new THREE.Vector3()
  for (let i = 0; i < P.count; i += 37) {
    const w = [0, 1, 2, 3].map((k) => geometry.attributes.skinWeight.getComponent(i, k)), j = geometry.attributes.skinIndex.getComponent(i, w.indexOf(Math.max(...w)))
    want.fromBufferAttribute(P, i).applyMatrix4(skeleton.boneInverses[j]).applyMatrix4(copies.get(skeleton.bones[j]).matrixWorld)
    if (extras === null) want.applyMatrix4(rig.square)
    const o = (f * joints + j) * 8
    got.fromBufferAttribute(P, i).applyMatrix4(rig.square).applyQuaternion(q.fromArray(data, o)).add(v.fromArray(data, o + 4))
    worst = Math.max(worst, want.distanceTo(got))
  }
  check(worst < 0.01 * Math.max(size.x, size.y), 'its baked poses put its skin where the skeleton does', `worst ${worst.toFixed(4)} of ${Math.max(size.x, size.y).toFixed(2)}`)

  // The table, with a studio that only counts.
  const studio = { tiles: [], shoot() { this.tiles.push(null); return [0, 1, 0, 1] } }
  const build = buildSpecies(studio, geometry, rig, Math.max(size.x, size.y), size.y, 0.3)
  let step = build.next()
  while (!step.done) step = build.next()
  pictures += studio.tiles.length
  check(step.value.length > parts.length / 2 && step.value.length <= QUADS && step.value.every((r) => r.every(Number.isFinite)), `its rows fit the shared mesh's ${QUADS} quads and are all numbers`, `${step.value.length} rows, ${studio.tiles.length} pictures`)
}
console.log('the pictures')
check(Math.ceil(pictures / (256 / TILE) ** 2) <= 256, "every species' pictures fit the 256 layers WebGL2 promises", `${pictures} pictures`)

console.log('the crowd')
const heading = 2.1
const loops = layLoops({ x: 50, z: -80, heading, n: COUNT, kinds: ROSTER, dry: () => true })
const ranges = loops.map((l) => { const d = Math.hypot(l.cx - 50, l.cz + 80); return [d - l.r, d + l.r] })
check(loops.length === COUNT && ranges.every(([a, b]) => a >= NEAR_M - 1e-6 && b <= FAR_M + 1e-6), `${COUNT} bodies, each loop ${NEAR_M} to ${FAR_M} m off all the way round`, `${Math.min(...ranges.map((r) => r[0])).toFixed(1)} to ${Math.max(...ranges.map((r) => r[1])).toFixed(1)}`)
check(ranges.filter(([a]) => a < 80).length > 20 && ranges.filter(([, b]) => b > 140).length > 20, 'near and far are both populated')
check(new Set(loops.map((l) => l.kind)).size === ROSTER.length, 'every species is in it')
check(loops.every((l) => Math.cos(Math.atan2(l.cx - 50, l.cz + 80) - heading) > Math.cos(0.51)), 'every loop is centred in the view she had')
const east = layLoops({ x: 0, z: 0, heading: 0, n: COUNT, kinds: ROSTER, dry: (x) => x > 0 })
check(east.every((l) => l.cx - l.r > -1e-6), 'no loop crosses ground that is not dry')
check(layLoops({ x: 0, z: 0, heading: 0, n: COUNT, kinds: ROSTER, dry: () => false }) === null, 'with no dry ground there is no crowd')

console.log(failures ? `\n${failures} FAILED` : '\nall marionette checks passed')
process.exit(failures ? 1 : 0)
