// The frog as the marionette cutter takes a body (puppet.js loadSkinnedAsset's shape). It ships no skeleton, only each bone's skin matrix a frame (frog-anim.js), so its bones and clips are made here from those.
import THREE from '../../src/three-instance.js'
import { FROG_CLIPS } from '../../src/v2/render/frog-anim.js'
import { BONES } from '../creatures/frog-bones.mjs'

const chain = (side, ...names) => ({ chain: names.map((n) => `${n}.${side}`) })
const EXTRAS = {
  frame: { yaw: 0, t: [0, 0, 0] }, spine: ['Hips', 'Chest'], head: ['Head'], tail: [], arms: [],
  squats: true, // its haunches stand out from its sides, so their skin is leg, not flank
  legs: ['R', 'L'].flatMap((s) => [chain(s, 'Thigh', 'Shin', 'Foot'), chain(s, 'Arm', 'Forearm', 'Hand')]),
}

/** `{ root, skeleton, tiers, map, clips, extras }` from the frog's skinned geometry, its colour map and its parsed animation. A bone is rigid here: a croak's swell, which is scale, is left out. */
export function frogBody(geometry, map, anim) {
  const box = new THREE.Box3().setFromBufferAttribute(geometry.attributes.position)
  const bones = BONES.map(({ name }) => Object.assign(new THREE.Bone(), { name: THREE.PropertyBinding.sanitizeNodeName(name) }))
  const up = BONES.map((b) => BONES.findIndex((p) => p.name === b.parent))
  const bind = BONES.map((b) => new THREE.Matrix4().makeTranslation(...b.at))
  BONES.forEach((b, i) => {
    bones[i].position.set(...b.at)
    if (up[i] < 0) return
    bones[i].position.sub(new THREE.Vector3(...BONES[up[i]].at))
    bones[up[i]].add(bones[i])
  })
  const root = bones[up.indexOf(-1)]
  root.updateMatrixWorld(true)

  const half = THREE.DataUtils.fromHalfFloat, one = new THREE.Vector3(1, 1, 1)
  const q = new THREE.Quaternion(), t = new THREE.Vector3(), s = new THREE.Vector3(), local = new THREE.Matrix4()
  const worldAt = (row, b) => {
    const m = Array.from({ length: 12 }, (_, k) => half(anim.data[(row * anim.bones + b) * 12 + k]))
    return new THREE.Matrix4().set(...m, 0, 0, 0, 1).multiply(bind[b])
  }
  const clips = FROG_CLIPS.map((name) => {
    const { base, frames, seconds } = anim[name], times = [], turns = bones.map(() => []), moves = bones.map(() => [])
    for (let f = 0; f <= frames; f++) {
      times.push((f / frames) * seconds)
      const world = bones.map((_, b) => { worldAt(base + f, b).decompose(t, q, s); return new THREE.Matrix4().compose(t, q, one) })
      bones.forEach((_, b) => {
        local.copy(world[b])
        if (up[b] >= 0) local.premultiply(world[up[b]].clone().invert())
        local.decompose(t, q, s)
        turns[b].push(...q.toArray())
        moves[b].push(...t.toArray())
      })
    }
    return new THREE.AnimationClip(name, seconds, bones.flatMap((b, i) => [
      new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, turns[i]),
      new THREE.VectorKeyframeTrack(`${b.name}.position`, times, moves[i]),
    ]))
  })
  return { root, skeleton: new THREE.Skeleton(bones), tiers: [geometry], map, clips, extras: { ...EXTRAS, height: box.max.y, span: box.max.x - box.min.x } }
}
