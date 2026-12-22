// Node-side gates for the marionettes (design/56-marionettes.md): the cutter (src/v2/render/marionette-cut.js), the shipped files (public/creatures/marionettes/), the pool (marionettes.js) and the trial crowd (marionette-trial.js), on the shipped creature files.
//
//   node scripts/check-marionettes.mjs
//
// What can go wrong without throwing: a species whose rest and poses are in different frames (a body in pieces, or lying on its side); a bone no part carries (a limb left out of every picture); a file baked from a mesh, skin or clip that has since changed; a loop that takes a body nearer or farther than the battery says.
// Not checked: what the pictures look like. That needs eyes, in /models.

import * as THREE from 'three'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { BlindStudio, bakePoses, cut, partsOf, rigOf } from '../src/v2/render/marionette-cut.js'
import { BUMP, COLS, HEAD_END, Marionettes, TILE, parse } from '../src/v2/render/marionettes.js'
import { COUNT, FAR_M, NEAR_M, ROSTER, layLoops } from '../src/v2/render/marionette-trial.js'
import { parseFrogAnim } from '../src/v2/render/frog-anim.js'
import { cloneBones } from '../src/v2/render/puppet.js'
import { frogBody } from '../tools/marionettes/frog-body.js'
import { SPECIES, skinFiles } from '../tools/marionettes/species.mjs'
import { picturelessGlb } from './lib/people-rigs.mjs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}
const DIR = 'public/creatures/marionettes'
const bytesOf = (path) => { const b = readFileSync(path); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
const farthest = (a, b, of = (x) => x) => { let w = a.length === b.length ? 0 : Infinity; for (let i = 0; i < a.length && w < Infinity; i++) w = Math.max(w, Math.abs(of(a[i]) - of(b[i]))); return w }

const files = []
/** A body with no bones: its geometry as loadCritterGlb (critters.js) hands it to the bake, centred over its feet. */
const stillBody = (spec, mesh) => {
  mesh.updateWorldMatrix(true, false)
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
  g.computeBoundingBox()
  const { min, max } = g.boundingBox
  g.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2)
  return spec.body({ skeleton: null, tiers: [g], map: null })
}
/** Its skeleton and clips against the poses the cutter bakes of them; returns its size. */
const checkRig = (spec, asset, geometry) => {
  const { skeleton, extras } = asset
  const rig = rigOf(skeleton.bones, skeleton.boneInverses, extras)
  const parts = partsOf(rig)
  const carried = parts.flatMap((p) => p.joints).sort((a, b) => a - b)
  check(carried.length === rig.joints.length && carried.every((j, i) => j === i), 'every bone is in exactly one part', `${carried.length} of ${rig.joints.length}, ${parts.length} parts`)

  const P = geometry.attributes.position, v = new THREE.Vector3(), box = new THREE.Box3()
  for (let i = 0; i < P.count; i++) box.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(rig.square))
  const size = box.getSize(new THREE.Vector3()), big = Math.max(size.x, size.y)
  const at = (n) => rig.joints.find((j) => j.name === n).at
  check(Math.abs(box.min.y) < 0.03 * big, 'at rest its feet are on the ground', `lowest ${box.min.y.toFixed(3)}`)
  if (!ROSTER.find((r) => r.url === spec.url)?.tall) check(at(rig.head.at(-1)).x > at(rig.spine[0]).x, 'its head is ahead of its hips, along +X')

  // Each clip through the table's poses against the same clip through three's own skeleton, a third of the way in.
  let worst = 0, off = ''
  const all = rig.joints.map((_, i) => i), q = new THREE.Quaternion(), want = new THREE.Vector3(), got = new THREE.Vector3()
  for (const { name } of asset.clips) {
    const { data, frames, seconds } = bakePoses(asset, rig, name, all)
    const copies = new Map(), root = cloneBones(asset.root, copies), mixer = new THREE.AnimationMixer(root)
    mixer.clipAction(asset.clips.find((c) => c.name === name)).play()
    const f = Math.floor(frames / 3)
    mixer.setTime((f / (frames - 1)) * seconds)
    root.updateMatrixWorld(true)
    for (let i = 0; i < P.count; i += 37) {
      const w = [0, 1, 2, 3].map((k) => geometry.attributes.skinWeight.getComponent(i, k)), j = geometry.attributes.skinIndex.getComponent(i, w.indexOf(Math.max(...w)))
      want.fromBufferAttribute(P, i).applyMatrix4(skeleton.boneInverses[j]).applyMatrix4(copies.get(skeleton.bones[j]).matrixWorld)
      if (extras === null) want.applyMatrix4(rig.square)
      const o = (f * all.length + j) * 8
      got.fromBufferAttribute(P, i).applyMatrix4(rig.square).applyQuaternion(q.fromArray(data, o)).add(v.fromArray(data, o + 4))
      if (want.distanceTo(got) > worst) { worst = want.distanceTo(got); off = name }
    }
  }
  check(worst < 0.01 * big, `its baked poses put its skin where the skeleton does, on all ${asset.clips.length} clips`, `worst ${worst.toFixed(4)} of ${big.toFixed(2)}, ${off}`)
  return big
}
for (const spec of SPECIES) {
  console.log(spec.id)
  const gltf = await picturelessGlb(spec.url)
  const meshes = []
  gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o) })
  meshes.sort((a, b) => b.geometry.index.count - a.geometry.index.count)
  const { skeleton: shipped, geometry } = meshes[0]
  const asset = spec.still ? stillBody(spec, meshes[0]) : spec.body(spec.anim
    ? frogBody(geometry, null, parseFrogAnim(bytesOf(`public/${spec.anim}`)))
    : { root: shipped.bones.find((b) => !b.parent?.isBone), skeleton: shipped, tiers: [geometry], clips: gltf.animations, extras: spec.extras === null ? null : gltf.scene.userData[spec.extras] })
  const big = spec.still ? 1 : checkRig(spec, asset, geometry)

  // The shipped file against the same cut made here, and against the skin its pictures were taken from.
  const file = parse(spec.id, bytesOf(`${DIR}/${spec.id}.bin`)), made = cut(asset, new BlindStudio(1 + spec.coats))
  files.push(file)
  const { skin, ...head } = file.head
  const half = THREE.DataUtils.fromHalfFloat
  const rows = farthest(file.rows, made.rows), poses = farthest(file.poses, made.poses, half)
  const same = JSON.stringify(head) === JSON.stringify(made.head)
  check(same && rows < 1e-3 * Math.max(1, big) && poses < 2e-3 * Math.max(1, big), 'its shipped file is what its mesh and clips cut to today (else: node tools/marionettes/bake.mjs)', `${head.rows} quads, ${head.pictures} pictures; rows off by ${rows.toExponential(1)}, poses by ${poses.toExponential(1)}${same ? '' : ', heads differ'}`)
  const hash = createHash('sha1')
  for (const f of skinFiles(spec)) hash.update(readFileSync(`public/${f}`))
  if (spec.still) check(head.joints === 1 && head.clips.length === 1 && head.clips[0].name === 'still' && head.clips[0].frames === 1, 'it has one pose, in one clip, still')
  const caps = Array.from({ length: head.rows }, (_, i) => file.rows.subarray(i * COLS * 4, (i + 1) * COLS * 4)).filter((r) => r[11] === HEAD_END)
  if (!spec.still) check(caps.length === 1 && caps[0][20] === 0 && caps[0][21] === 0, 'its head seen from above or below is at the middle of its head')
  check(skin === hash.digest('hex'), 'and its pictures were taken from the skins it ships')
  check(file.rows.every(Number.isFinite) && file.poses.every((h) => Number.isFinite(half(h))), 'and every number in it is one')
}
check(readdirSync(DIR).filter((f) => f.endsWith('.bin')).sort().join() === SPECIES.map((s) => `${s.id}.bin`).sort().join(), 'no file is shipped for a species off the list')

console.log('the pool')
const pool = new Marionettes({ max: 4 })
for (const f of files) pool.add({ ...f, rgba: new Uint8Array(f.head.pictures * TILE * TILE * 4), facing: new Uint8Array(f.head.pictures * (TILE / BUMP) ** 2 * 2) })
pool.finish()
{
  const { image } = pool.uniforms.uPics.value
  check(image.depth <= 256, "every species' pictures fit the 256 layers WebGL2 promises", `${image.depth} layers`)
  const threw = (f) => { try { f() } catch (e) { return e.message } return '' }
  const stag = pool.kind('moor-stag'), M = new THREE.Matrix4()
  const clip = stag.clips.get('walk')
  const frame = (s) => { pool.begin(); pool.put(stag, 'walk', M, s); return pool.a.getZ(0) }
  check(Math.abs(frame(clip.seconds / 2) - (clip.frames - 1) / 2) < 1e-3 && frame(1e4) === clip.frames - 1 && frame(-1) === 0, "a clip runs from its first frame to its last and holds at either end")
  pool.begin()
  pool.put(stag, 'walk', M, 0, 0.5, new THREE.Color(1, 0.5, 0.25), 2, 0.7)
  check(pool.k.getZ(0) === 2 * stag.skinPictures && pool.k.getW(0) === Math.fround(0.7) && pool.mesh.instanceColor.getY(0) === 0.5, 'a coat is its own set of pictures, and the colour and hue ride along')
  check(threw(() => pool.put(stag, 'walk', M, 0, 1, undefined, 9)).includes('coats'), 'a coat it was not photographed in throws')
  pool.begin()
  pool.put(stag, 'walk', M, 0)
  pool.mark(null)
  pool.put(stag, 'walk', M, 0)
  pool.rewind(true)
  const kept = pool.n
  pool.rewind(false)
  check(kept === 1 && pool.n === 0, 'a rewind goes back to the mark, or drops what was put before it too')
  pool.begin()
  pool.put(stag, 'walk', M, 0)
  pool.end()
  check(pool.mesh.visible && pool.mesh.count === 1, 'a body put is drawn')
  pool.begin()
  pool.end()
  check(!pool.mesh.visible && pool.mesh.count === 0, 'and with none, the mesh is hidden')
  check(threw(() => pool.put(stag, 'moonwalk', M, 0)).includes('no clip') && threw(() => pool.kind('yeti')).includes('no species'), 'a clip or species it does not have throws')
  pool.begin()
  for (let i = 0; i < 4; i++) pool.put(stag, 'walk', M, 0)
  check(threw(() => pool.put(stag, 'walk', M, 0)).includes('full'), 'and so does a body past the most it holds')
}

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
