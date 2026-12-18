import { hash32, keyHash } from '../sim/score.js'

// Petting a tame animal (wildlife.js, wild-striders.js, frogs.js): an empty
// hand stroked through its body, hers or a peer's. The pet's authority -- the
// client whose pet it is -- alone counts strokes, takes the pet or turns it
// away inside PET.coolS of the last, and tells the room in the animal's own
// anchor, so every client sees the one reaction and hears the one sound.

export const PET = {
  // A second pet this soon after the last is no pet at all: no sound, no reaction.
  coolS: 15,
  // A stroke: this much hand path, measured against the animal so walking beside it with a hand in it is none, within windowS.
  strokeM: 0.25,
  windowS: 1.5,
  // Faster than this between two frames is a teleport or a lost controller, not a stroke.
  maxMps: 3,
  // How far past a body a hand, or a desktop click's ray, still touches it.
  slackM: 0.1,
}

/** Each hand's stroke through whichever body it is in, measured relative to that body. */
export class Strokes {
  constructor() {
    this.by = new Map()
  }

  /**
   * Hand `id` at (x, y, z) relative to the body keyed `key` at `now`: true
   * the frame its path through that body reaches PET.strokeM inside
   * PET.windowS. A hand in no body passes `key` null.
   */
  stroke(id, key, x, y, z, now) {
    let s = this.by.get(id)
    if (key === null) { if (s) s.key = null; return false }
    if (!s) this.by.set(id, s = { key: null, path: 0, start: 0, x: 0, y: 0, z: 0, t: 0 })
    if (s.key !== key || now - s.start > PET.windowS) Object.assign(s, { key, path: 0, start: now })
    else {
      const d = Math.hypot(x - s.x, y - s.y, z - s.z), dt = now - s.t
      if (dt > 0 && d / dt <= PET.maxMps) s.path += d
    }
    s.x = x; s.y = y; s.z = z; s.t = now
    if (s.path < PET.strokeM) return false
    s.key = null
    return true
  }
}

/** Whether a pet at `now` counts: none yet, or the last (`at`) PET.coolS ago or more. */
export const petCounts = (at, now) => at === null || now - at >= PET.coolS

/** The reaction to the `n`th pet (counted from 1) of the animal keyed `key`: a roll on both, so every client picks the same, never the last one's twice running. */
export function petClip(clips, key, n) {
  if (clips.length < 2) throw new Error(`petting: a pool of ${clips.length} reactions`)
  const roll = (i) => hash32(keyHash(key), i)
  let at = roll(1) % clips.length
  for (let i = 2; i <= n; i++) at = (at + 1 + (roll(i) % (clips.length - 1))) % clips.length
  return clips[at]
}
