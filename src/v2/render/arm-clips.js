import THREE from '../../three-instance.js'
import { cloneBones } from './puppet.js'

const UP = new THREE.Vector3(0, 1, 0)

// Clips made here of the idle with one arm moved, for bodies that ship without them: the strike is a hammer's or an axe's blow, `take` reaches out for what she hands them, looks at it and puts it away at the belt, and `munch` takes it and eats it in bites (handovers.js, beast-gifts.js); those two are the left arm's, a worker's tool being in the right fist.
// Each key is [s, shoulder°, elbow°, in°]. Shoulder and elbow turn about the body's side axis (left shoulder to right, measured each key: a positive turn swings a hanging arm forward and up), and `in` tips a raised forearm toward the midline; each turn is conjugated into its bone's parent's frame, so it holds whatever way the rig's bones lie.
export const ARM_CLIPS = {
  strike: { arm: -1, s: 1.1, keys: [[0, 40, 60, 0], [0.45, 150, 100, 0], [0.62, 35, 25, 0], [0.8, 30, 30, 0], [1.1, 40, 60, 0]] },
  take: { arm: 1, s: 2, keys: [[0, 0, 0, 0], [0.5, 62, 22, 0], [0.85, 62, 22, 0], [1.3, 15, 95, 20], [1.6, 15, 95, 20], [2, -15, 50, 0]] },
  munch: { arm: 1, s: 3.6, keys: [[0, 0, 0, 0], [0.5, 62, 22, 0], [0.85, 62, 22, 0], [1.3, 90, 70, 60], [1.55, 80, 62, 50], [1.8, 90, 70, 60], [2.2, 40, 90, 30], [2.6, 90, 70, 60], [2.85, 80, 62, 50], [3.1, 90, 70, 60], [3.6, 0, 0, 0]] },
}

/** Clip `name` for `asset`, from its idle and the turns of ARM_CLIPS or those given. */
export function armClip(asset, name, { arm: which, s, keys } = ARM_CLIPS[name]) {
  const arm = asset.arms.find((a) => a.side === which), left = asset.arms.find((a) => a.side === 1), right = asset.arms.find((a) => a.side === -1)
  const copies = new Map()
  const rig = cloneBones(asset.root, copies)
  const byName = new Map([...copies.values()].map((b) => [b.name, b]))
  const bone = (called) => {
    const b = byName.get(THREE.PropertyBinding.sanitizeNodeName(called))
    if (!b) throw new Error(`armClip: no bone named ${called} to ${name} with`)
    return b
  }
  const S = bone(arm.shoulder), E = bone(arm.elbow), L = bone(left.shoulder), R = bone(right.shoulder)
  const idle = asset.clips.find((c) => c.name === 'idle')
  const mixer = new THREE.AnimationMixer(rig)
  const action = mixer.clipAction(idle).play()
  // The mixer rewrites a bone only when its idle value changes, and the idle holds the arm nearly still: without setting these two from their own tracks each key, every twist would stack on the last.
  const rest = [S, E].map((b) => {
    const track = idle.tracks.find((t) => t.name === `${b.name}.quaternion`)
    if (!track) throw new Error(`armClip: the idle clip does not turn ${b.name}`)
    return { b, at: track.createInterpolant() }
  })
  const side = new THREE.Vector3(), ahead = new THREE.Vector3(), at = new THREE.Vector3(), pw = new THREE.Quaternion(), turn = new THREE.Quaternion()
  const twist = (b, axis, deg) => {
    b.parent.getWorldQuaternion(pw)
    turn.setFromAxisAngle(axis, (deg * Math.PI) / 180)
    b.quaternion.premultiply(pw.clone().invert().multiply(turn).multiply(pw))
    b.updateMatrixWorld(true)
  }
  const times = [], sq = [], eq = []
  for (const [t, th, ph, inward] of keys) {
    action.time = t % idle.duration
    mixer.update(0)
    for (const r of rest) r.b.quaternion.fromArray(r.at.evaluate(t % idle.duration))
    rig.updateMatrixWorld(true)
    side.setFromMatrixPosition(R.matrixWorld).sub(at.setFromMatrixPosition(L.matrixWorld)).normalize()
    ahead.crossVectors(UP, side).normalize()
    twist(S, side, th)
    twist(E, side, ph)
    twist(E, ahead, inward * which)
    times.push(t)
    sq.push(...S.quaternion.toArray())
    eq.push(...E.quaternion.toArray())
  }
  const mine = [`${S.name}.quaternion`, `${E.name}.quaternion`]
  const tracks = idle.tracks.filter((t) => !mine.includes(t.name)).map((t) => t.clone())
  tracks.push(new THREE.QuaternionKeyframeTrack(mine[0], times, sq), new THREE.QuaternionKeyframeTrack(mine[1], times, eq))
  return new THREE.AnimationClip(name, s, tracks)
}

// The yeti's body's own meal: a longer forearm than the townsfolk's, turned less to reach its mouth.
export const FEED = { arm: 1, s: 3.6, keys: [[0, 0, 0, 0], [0.5, 62, 22, 0], [0.85, 62, 22, 0], [1.3, 20, 100, 60], [1.55, 25, 80, 50], [1.8, 20, 100, 60], [2.2, 15, 90, 30], [2.6, 20, 100, 60], [2.85, 25, 80, 50], [3.1, 20, 100, 60], [3.6, 0, 0, 0]] }

// A leafkin's own, both looping: what it is proudest of held high and shaken, and a thing held out to her.
const BOAST = { arm: 1, s: 1.6, keys: [[0, 160, 5, 0], [0.4, 148, 22, 0], [0.8, 160, 5, 0], [1.2, 148, 22, 0], [1.6, 160, 5, 0]] }
const OFFER = { arm: 1, s: 3.2, keys: [[0, 62, 22, 0], [1.6, 68, 16, 0], [3.2, 62, 22, 0]] }

/** A townsperson's asset given the clips of ARM_CLIPS. */
export function folkClips(asset) {
  for (const name of Object.keys(ARM_CLIPS)) asset.clips.push(armClip(asset, name))
  return asset
}

/** A leafkin's asset given the clips of leafkin-gifts.js. */
export function leafkinClips(asset) {
  asset.clips.push(armClip(asset, 'take'), armClip(asset, 'munch'), armClip(asset, 'boast', BOAST), armClip(asset, 'offer', OFFER))
  return asset
}

/** The yeti's asset given the clips it takes and eats things with. */
export function giftClips(asset) {
  asset.clips.push(armClip(asset, 'take'), armClip(asset, 'feed', FEED))
  return asset
}
