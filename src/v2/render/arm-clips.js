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

/** Clip `name` for `asset`, from its idle (or the clip `of`) and the turns of ARM_CLIPS or those given. */
export function armClip(asset, name, { arm: which, s, keys, of = 'idle' } = ARM_CLIPS[name]) {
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
  const idle = asset.clips.find((c) => c.name === of)
  const mixer = new THREE.AnimationMixer(rig)
  const action = mixer.clipAction(idle).play()
  // The mixer rewrites a bone only when its idle value changes, and the idle holds the arm nearly still: without setting these two from their own tracks each key, every twist would stack on the last.
  const rest = [S, E].map((b) => {
    const track = idle.tracks.find((t) => t.name === `${b.name}.quaternion`)
    if (!track) throw new Error(`armClip: the ${of} clip does not turn ${b.name}`)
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

// A fighter's run at her (brawls.js), its sword arm up.
const CHARGE_KEYS = [0, 0.25, 0.5, 0.75, 1]
const RAISED = [105, 45, 0]

// One beaten in a fight (brawls.js): down onto the seat and flat on the back, lying there, and up again, from the shipped sit, lie and sleep. Each entry is the clip and its time at `u` 0..1 of the way.
const SEATED_S = 1.4, FLAT_S = 1.7
export const FALL_S = 1.3
export const RISE_S = 2.4
const down = (u) => (u < 0.5 ? ['sit', SEATED_S * (2 * u) ** 1.4] : ['lie', FLAT_S * (2 * u - 1) ** 1.4])
const BEATEN = {
  fall: { s: FALL_S, at: down },
  fallen: { s: 4, at: (u) => ['sleep', 3.99 * u] },
  rise: { s: RISE_S, at: (u) => down(1 - u) },
}
// How far a bone's middle lies off the ground under it, in parts of the height: those clips are a bed's and a stool's, so the hips are let down until the lowest part of the body touches.
export const THICK = { Pelvis: 0.085, Spine1: 0.09, Spine2: 0.09, Chest: 0.1, Neck: 0.1, Head: 0.13 }
export const LIMB = 0.02

/** Clip `name` of BEATEN for `asset`; the fall leaves `asset.tumble`, the hips `[x, y, z, tip back]` through it in parts of the height, for the arrows in the body (brawls.js). */
function beatenClip(asset, name) {
  const { s, at } = BEATEN[name], copies = new Map(), rig = cloneBones(asset.root, copies), bones = [...copies.values()]
  const n = Math.ceil(s * (name === 'fallen' ? 3 : 15)), times = [], turns = bones.map(() => []), hips = [], tumble = [], p = new THREE.Vector3(), chest = new THREE.Vector3()
  const read = new Map(['sit', 'lie', 'sleep'].map((clip) => {
    const c = asset.clips.find((q) => q.name === clip)
    if (!c) throw new Error(`beatenClip: no ${clip} clip`)
    return [clip, new Map(c.tracks.map((t) => [t.name, t.createInterpolant()]))]
  }))
  const still = bones.map((b) => b.quaternion.clone()), root = rig.name
  for (let i = 0; i <= n; i++) {
    const [clip, t] = at(i / n), tracks = read.get(clip)
    bones.forEach((b, j) => {
      const q = tracks.get(`${b.name}.quaternion`)
      if (q) b.quaternion.fromArray(q.evaluate(t))
      else b.quaternion.copy(still[j])
    })
    rig.position.fromArray(tracks.get(`${root}.position`).evaluate(t))
    rig.updateMatrixWorld(true)
    let gap = Infinity
    for (const b of bones) gap = Math.min(gap, p.setFromMatrixPosition(b.matrixWorld).y - (THICK[b.name] ?? LIMB) * asset.height)
    if (name === 'fall') {
      p.setFromMatrixPosition(rig.matrixWorld)
      p.y -= Math.max(0, gap)
      chest.setFromMatrixPosition(bones.find((b) => b.name === 'Chest').matrixWorld)
      chest.y -= Math.max(0, gap)
      tumble.push([p.x / asset.height, p.y / asset.height, p.z / asset.height, Math.atan2(p.x - chest.x, chest.y - p.y)])
    }
    times.push((s * i) / n)
    hips.push(rig.position.x, rig.position.y - Math.max(0, gap), rig.position.z)
    bones.forEach((b, j) => turns[j].push(...b.quaternion.toArray()))
  }
  if (name === 'fall') asset.tumble = tumble.map(([x, y, z, a]) => [x, y, z, a - tumble[0][3]])
  return new THREE.AnimationClip(name, s, [new THREE.VectorKeyframeTrack(`${root}.position`, times, hips), ...bones.map((b, j) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, turns[j]))])
}

/** A townsperson's asset given the clips of ARM_CLIPS, the charge and those of BEATEN. */
export function folkClips(asset) {
  const run = asset.clips.find((c) => c.name === 'run')
  if (!run) throw new Error('folkClips: no run clip')
  for (const name of Object.keys(ARM_CLIPS)) asset.clips.push(armClip(asset, name))
  asset.clips.push(armClip(asset, 'charge', { arm: -1, s: run.duration, of: 'run', keys: CHARGE_KEYS.map((u) => [u * run.duration, ...RAISED]) }))
  for (const name of Object.keys(BEATEN)) asset.clips.push(beatenClip(asset, name))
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
