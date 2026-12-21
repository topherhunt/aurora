import THREE from '../../three-instance.js'
import { clamp, lerp, mulberry32 } from '../../sim/mathx.js'
import { swing } from '../../sim/score.js'

// ---------------------------------------------------------------------------
// A DRAGON'S BREATH: a burst of flame tongues out of its snout. Every tongue is
// a pure function of the burst and the time, so each client draws the same
// burst from the synced pose it opened at; they ride the wildfire's one flame
// draw (wildfire.js `jets`). Which things it lights and whom it burns are the
// steering client's (dragons.js _blow).
// ---------------------------------------------------------------------------

/**
 * In seconds of the `breathe-fire` clip, metres, and radians: the flame is out
 * `from`..`to`, reaches `reach` ahead of the snout, sweeps `sweep` either side
 * as the head does (his right first) and falls `drop` on the way; `half` is the hitbox's half angle.
 * It is asked at each of `strikes`, of `light` things at most a time, and burns
 * her `hp` once a burst. A dragon breathes no oftener than every `rest` s.
 */
export const BREATH = { from: 0.8, to: 1.85, dur: 2.4, reach: 10, sweep: 0.18, drop: 0.2, half: 0.35, strikes: [1.05, 1.4, 1.8], light: 2, hp: 20, rest: 8 }
// Its light: one lamp at the middle tongue in the air, reaching `reach` m.
export const BREATH_LIGHT = { strength: 2, reach: 14 }
// A burst's tongues, evenly let out; how long each lives; its radius and its length leaving the snout and at its fullest, for a body BODY_M long. Fresh ones fly a metre apart, so each is longer than that and the burst reads as one jet.
export const TONGUES = 32
export const TONGUE_S = 0.55
const RADIUS = [0.2, 0.85]
const LENGTH = [1.9, 3]
const BODY_M = 9

const RAND = (() => {
  const rand = mulberry32(0xf12e)
  return Array.from({ length: TONGUES }, () => ({ side: rand() * 2 - 1, up: rand() * 2 - 1, far: 0.8 + 0.3 * rand(), big: 0.75 + 0.5 * rand(), phase: rand() * 6.28 }))
})()

/** The bearing off the body's own that the flame leaves along, `s` seconds into the burst. */
const sweepAt = (s) => lerp(-BREATH.sweep, BREATH.sweep, clamp(s / (BREATH.to - BREATH.from), 0, 1))

/** The snout's track over a burst, a burst's `mouth`: the middle of the body's dozen foremost vertices at five moments of it, in the unit frame of the skinned `mesh`, whose bones `pose(t)` puts at second t of the breathe-fire clip. */
export function mouthTrack(mesh, pose) {
  const v = new THREE.Vector3()
  pose((BREATH.from + BREATH.to) / 2)
  const fore = Array.from({ length: mesh.geometry.getAttribute('position').count }, (_, i) => ({ i, x: mesh.getVertexPosition(i, v).x }))
  const tip = fore.sort((a, b) => b.x - a.x).slice(0, 12)
  return [0, 0.25, 0.5, 0.75, 1].map((f) => {
    pose(lerp(BREATH.from, BREATH.to, f))
    const at = { x: 0, y: 0, z: 0 }
    for (const { i } of tip) {
      mesh.getVertexPosition(i, v)
      for (const axis of ['x', 'y', 'z']) at[axis] += v[axis] / tip.length
    }
    return at
  })
}

/** Into `out`: where the snout is `s` seconds into burst `b`, in the world. */
export function mouthAt(b, s, out) {
  const f = clamp(s / (BREATH.to - BREATH.from), 0, 1) * (b.mouth.length - 1)
  const i = Math.min(b.mouth.length - 2, Math.floor(f)), p = b.mouth[i], q = b.mouth[i + 1], w = f - i
  const x = lerp(p.x, q.x, w) * b.k, z = lerp(p.z, q.z, w) * b.k
  const c = Math.cos(b.heading), n = Math.sin(b.heading)
  out.x = b.x + x * c + z * n
  out.y = b.y + lerp(p.y, q.y, w) * b.k
  out.z = b.z - x * n + z * c
  return out
}

const _mouth = { x: 0, y: 0, z: 0 }

/** Burst `b`'s live tongues at world time `now` pushed onto `into`, as wildfire.js jets: a foot, the way each points, height, radius and phase. `b.stop` is when a burst cut short let out its last. */
export function tongues(b, now, into) {
  const size = (b.k * b.span) / BODY_M
  for (let i = 0; i < TONGUES; i++) {
    const s = (i / TONGUES) * (BREATH.to - BREATH.from)
    if (b.at + s > b.stop) break
    const u = (now - b.at - s) / TONGUE_S
    if (u <= 0 || u >= 1) continue
    const r = RAND[i]
    const out = 1 - (1 - u) ** 1.6
    const h = b.heading + sweepAt(s) + r.side * 0.13
    const pitch = -BREATH.drop + r.up * 0.09
    const dist = out * BREATH.reach * r.far
    const wane = r.big * Math.min(1, (1 - u) / 0.3) * size
    const radius = lerp(RADIUS[0], RADIUS[1], u ** 0.7) * wane
    mouthAt(b, s, _mouth)
    // It curls upward as it burns out.
    const ax = Math.cos(h), ay = Math.sin(pitch) + 1.2 * u * u, az = -Math.sin(h)
    const n = Math.hypot(ax, ay, az)
    into.push({
      x: _mouth.x + ax * dist, y: _mouth.y + Math.sin(pitch) * dist + 0.7 * u * u * size, z: _mouth.z + az * dist,
      along: { x: ax / n, y: ay / n, z: az / n }, height: lerp(LENGTH[0], LENGTH[1], u) * wane, radius, phase: r.phase,
    })
  }
}

/** Whether (x, y, z) is in burst `b`'s hitbox `s` seconds in: within its half angle, and as far as the flame has reached. Beside the snout itself it is, whatever the angle. */
export function inBreath(b, s, x, y, z) {
  mouthAt(b, s, _mouth)
  const dx = x - _mouth.x, dz = z - _mouth.z, d = Math.hypot(dx, dz)
  const reach = BREATH.reach * Math.min(1, s / (TONGUE_S * 0.6))
  if (d > reach || Math.abs(y - _mouth.y + Math.sin(BREATH.drop) * d) > 3) return false
  return d < 1 || Math.abs(swing(b.heading, Math.atan2(-dz, dx))) < BREATH.half
}
