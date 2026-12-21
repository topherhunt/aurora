// Gate for src/v2/pick.js: the terrain raymarch and the prop pick, against fixtures.
//
//   node scripts/check-v2-pick.mjs

import { fileURLToPath } from 'node:url'

import { WORLD_SIZE } from '../src/v2/config.js'
import { raymarchGround, pickProp } from '../src/v2/pick.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

const near = (a, b, tol) => Math.abs(a - b) <= tol

// --- section 1: the raymarch -------------------------------------------------
//
// Two sines and a fine ripple, so the surface has both a long wavelength the
// coarse march strides over and a short one the near-field step has to resolve.

function sectionRaymarch() {
  console.log('\nraymarch against an analytic field')

  const field = {
    calls: 0,
    heightAt(x, z) {
      this.calls++
      return 40 * Math.sin(x * 0.01) + 25 * Math.cos(z * 0.013) + 6 * Math.sin(x * 0.21 + z * 0.17)
    },
  }

  // Aim from a fixed eye at a spread of headings and depression angles.
  const origin = { x: -120, y: 160, z: 65 }
  // Worst missed crossing, by range band. The step is proportional to range, so
  // the ability to tunnel through a ripple crest is too: reporting one number
  // for the whole ray would hide where the schedule is exact and where it is
  // approximate. Under 50 m the step is at most 50 cm and nothing in a field
  // like this can hide inside it; past that a grazing ray can clip a crest.
  const BANDS = [50, 500, Infinity]
  const early = [0, 0, 0]
  let worstOffRay = 0
  let worstResidual = 0
  let hits = 0
  let marchCalls = 0

  for (let i = 0; i < 48; i++) {
    const yaw = (i / 48) * Math.PI * 2
    const pitch = -0.05 - (i % 6) * 0.12
    const dir = { x: Math.cos(pitch) * Math.cos(yaw), y: Math.sin(pitch), z: Math.cos(pitch) * Math.sin(yaw) }
    field.calls = 0
    const hit = raymarchGround(field, origin, dir)
    marchCalls += field.calls
    if (!hit) continue
    hits++

    // ON THE SURFACE: the returned y is the field at the returned xz by
    // construction, so what this really measures is that the point is on the RAY
    // too -- perpendicular distance from the line, which is where a bisection
    // that converged to the wrong bracket would show up.
    const t = (hit.x - origin.x) * dir.x + (hit.y - origin.y) * dir.y + (hit.z - origin.z) * dir.z
    const off = Math.hypot(hit.x - (origin.x + dir.x * t), hit.y - (origin.y + dir.y * t), hit.z - (origin.z + dir.z * t))
    worstOffRay = Math.max(worstOffRay, off)
    worstResidual = Math.max(worstResidual, Math.abs(hit.y - field.heightAt(hit.x, hit.z)))

    // FIRST crossing, not just any crossing: walk the ray up to the hit and make
    // sure it never dipped under the field on the way. Sampled at 5 cm, the
    // march's own near-field step, so the walk cannot miss what the march caught.
    const steps = Math.ceil(t / 0.05)
    for (let k = 1; k < steps; k++) {
      const s = (t * k) / steps
      const below = field.heightAt(origin.x + dir.x * s, origin.z + dir.z * s) - (origin.y + dir.y * s)
      const band = BANDS.findIndex((edge) => s < edge)
      early[band] = Math.max(early[band], below)
    }
  }

  check(hits >= 40, 'downward rays find the ground', `${hits}/48 hit`)
  check(worstOffRay < 0.01, 'the hit lies on the ray to under 1 cm', `worst ${worstOffRay.toExponential(2)} m off the line`)
  check(worstResidual < 0.01, 'the hit lies on the surface to under 1 cm', `worst ${worstResidual.toExponential(2)} m`)
  check(
    early[0] < 0.01,
    'inside 50 m the hit is the FIRST crossing, to under 1 cm',
    `worst prior penetration ${early[0].toExponential(2)} m`
  )
  // Measured, not asserted away: pick.js's header says the far field can tunnel
  // a crest and this is the number behind that sentence.
  console.log(`        worst missed crossing by range: <50 m ${early[0].toExponential(1)} m, 50-500 m ${early[1].toFixed(2)} m, >500 m ${early[2].toFixed(2)} m`)
  console.log(`        ~${Math.round(marchCalls / 48)} heightAt calls per pick`)

  // The march has to reach the far side of the world, and the world size has
  // moved twice mid-build. A ray that lands 9 km out must still find ground.
  {
    const flat = { heightAt: () => 0 }
    const far = raymarchGround(flat, { x: 0, y: 900, z: 0 }, { x: Math.sqrt(0.99), y: -0.1, z: 0 })
    check(far !== null, 'the default range reaches the far side of the world', far ? `hit at ${Math.round(far.x)} m out, world diagonal ${Math.round(Math.hypot(WORLD_SIZE, WORLD_SIZE))} m` : 'MISSED -- maxDist is shorter than the world')
  }

  // Misses. Both of them return null rather than a plausible-looking point.
  check(raymarchGround(field, origin, { x: 0, y: 1, z: 0 }) === null, 'a ray fired at the sky returns null')
  check(
    raymarchGround(field, { x: 0, y: -400, z: 0 }, { x: 0, y: -1, z: 0 }) === null,
    'a ray starting below the surface returns null'
  )
  // A shallow ray over a flat-ish patch runs out of world rather than wrapping.
  check(
    raymarchGround(field, { x: 0, y: 4000, z: 0 }, { x: 1, y: -0.0001, z: 0 }) === null,
    'a ray that skims past the world without touching it returns null'
  )

  // THE 6 CM CLAIM. A 30 cm-wide bump 3.5 m away -- the scale v2 resolves and v1
  // does not -- and the same pick with v1's 1 m near step, which strides over it.
  {
    const bump = { heightAt: (x) => Math.exp(-(((x - 3.5) / 0.15) ** 2)) }
    const eye = { x: 0, y: 0.9, z: 0 }
    const along = { x: 1, y: 0, z: 0 }
    const fine = raymarchGround(bump, eye, along)
    const coarse = raymarchGround(bump, eye, along, { nearStep: 1 })
    check(fine !== null && near(fine.x, 3.42, 0.12), 'a 30 cm feature at 3.5 m is not stepped over', fine ? `hit at x ${fine.x.toFixed(3)}` : 'MISSED')
    check(coarse === null, "and v1's 1 m step DOES miss it, so this check measures what it claims", coarse ? `hit at x ${coarse.x.toFixed(3)}` : 'missed as expected')
  }
}

// --- section 2: naming the prop under the cursor -----------------------------
//
// pickProp exists so a variant can be QUOTED, and its whole value is that the
// name it prints belongs to the thing being looked at. Every failure mode here
// is silent in the view: a sign slip in the cylinder solve names the tree behind
// you, a slab that stops too low names nothing when you look up at a crown, and
// the degenerate branch is only ever reached by looking straight down, which is
// exactly the pose someone naming a mushroom is in and exactly the one nobody
// tests by hand. So the geometry is asserted rather than eyeballed.
//
// It is a DEPTH test: what it ranks by is the first cylinder FACE the forward ray
// crosses, not how close the ray passes to an instance's axis, which would let a
// small prop beat a large one whose face already fills the crosshair. The two
// differ by the volume's own radius, which the range assertion below pins down.
function sectionPick() {
  console.log('\n-- prop picking')

  // The scatters' public shape, and only that: pickProp duck-types across six
  // modules, so a fixture that offered more than tiles/instX/instY/instZ plus a
  // variant array would be testing something no scatter promises.
  const mk = (pts) => ({
    tiles: new Map([[0, { n: pts.length, ids: pts.map((_, i) => i) }]]),
    instX: Float32Array.from(pts.map((p) => p[0])),
    instY: Float32Array.from(pts.map((p) => p[1])),
    instZ: Float32Array.from(pts.map((p) => p[2])),
    variantAt: Uint16Array.from(pts.map((p) => p[3])),
  })
  const src = (pts, radius, rise) => [{ label: 'tree', sys: mk(pts), idKey: 'variantAt', radius, rise }]

  const eye = { x: 0, y: 1.7, z: 0 }
  const fwd = { x: 0, y: 0, z: -1 }
  const tree = [[0, 0, -20, 7]]

  const level = pickProp(src(tree, 3, 26), eye, fwd, 100)
  check(level !== null && level.label === 'tree' && level.variant === 7, 'a trunk ahead is named, with its variant')
  check(level !== null && near(level.dist, 17, 1e-3),
    'and the range is to the face the ray crosses, not to the axis three metres behind it',
    `${level?.dist.toFixed(3)} m against a trunk at 20 m inside a 3 m volume`)

  // The clamp's whole job. At 30 degrees up the ray passes the trunk's foot by
  // 11 m and only meets the capsule 13 m up it, so an unclamped solve or a
  // volume that stops at chest height both report nothing here -- and "nothing"
  // is what you get for pointing at any canopy at all.
  const up = { x: 0, y: Math.sin(Math.PI / 6), z: -Math.cos(Math.PI / 6) }
  check(pickProp(src(tree, 3, 26), eye, up, 100) !== null, 'a crown 13 m up the axis is still named')
  check(pickProp(src(tree, 3, 8), eye, up, 100) === null, 'and a volume that ends below it is not stretched to reach')

  check(pickProp(src(tree, 3, 26), eye, fwd, 10) === null, 'a prop past the ground range is hidden by the hill')
  check(pickProp(src([[4, 0, -20, 7]], 3, 26), eye, fwd, 100) === null, 'a trunk 4 m off a 3 m volume is a miss')
  check(pickProp(src([[0, 0, 20, 7]], 3, 26), eye, fwd, 100) === null, 'and one behind the camera is never named')

  const two = pickProp(src([[0, 0, -40, 1], [0, 0, -20, 2]], 3, 26), eye, fwd, 100)
  check(two !== null && two.variant === 2, 'the NEAR one wins when the ray passes through both', `named ${two?.variant}`)

  // The degenerate branch: the ray's horizontal length is zero looking straight
  // down, and that is the quadratic's leading coefficient, so the circle solve
  // has to be skipped entirely and the height slab left to decide alone.
  const down = pickProp(src([[0.05, 0, 0, 3]], 0.18, 0.3), eye, { x: 0, y: -1, z: 0 }, 100)
  check(down !== null && down.variant === 3, 'a mushroom underfoot survives the straight-down singularity')

  let threw = false
  try {
    pickProp([{ label: 'tree', sys: mk(tree), idKey: 'shapeAt', radius: 3, rise: 26 }], eye, fwd, 100)
  } catch {
    threw = true
  }
  check(threw, 'a source naming a variant array the scatter does not have throws')

  // --- a prop that is two cylinders ------------------------------------------
  //
  // The reported bug, as geometry. A tree used to be ONE 3 m x 26 m cylinder,
  // which is the crown's width taken all the way to the ground, and standing
  // 2 m from the trunk put the eye INSIDE it. pickProp ranks an inside-out
  // volume by its far wall -- 5 m away, out the back of the tree -- so a fern
  // standing 3.5 m out, between the eye and that wall, won and the readout said
  // "fern" while the cursor was on bark. The volumes below are the ones Trees
  // now builds off its own published measurements: a 0.51 m trunk to the first
  // branch at 2.69 m, and a 3.27 m crown from there to the 9 m tip (oak-2).
  const oak = mk([[0, 0, -2, 6]])
  const trunkOf = (s, id, out) => { out.radius = 0.51; out.base = 0; out.rise = 2.69; return out }
  const crownOf = (s, id, out) => { out.radius = 3.27; out.base = 2.69; out.rise = 6.31; return out }
  const nameOf = () => 'oak-2'
  const twoPart = [
    { label: 'fern', sys: mk([[0, 0, -3.5, 4]]), idKey: 'variantAt', radius: 0.6, rise: 1.2 },
    { label: 'tree', sys: oak, idKey: 'variantAt', nameAt: nameOf, sizeAt: trunkOf },
    { label: 'tree', sys: oak, idKey: 'variantAt', nameAt: nameOf, sizeAt: crownOf },
  ]

  // Aiming at the middle of the clear trunk, from inside what the old volume was.
  const atTrunk = { x: 0, y: 1.35 - eye.y, z: -2 }
  const tl = Math.hypot(atTrunk.x, atTrunk.y, atTrunk.z)
  const aim = { x: atTrunk.x / tl, y: atTrunk.y / tl, z: atTrunk.z / tl }
  const bark = pickProp(twoPart, eye, aim, 100)
  check(bark !== null && bark.label === 'tree' && bark.name === 'oak-2',
    'the cursor on a trunk names the tree, not the fern standing behind it',
    `said ${bark === null ? 'nothing' : `${bark.label} ${bark.name}`}`)
  check(bark !== null && bark.dist < 1.6,
    'and it stops at the bark rather than out the far side of the tree',
    `${bark?.dist.toFixed(2)} m to a trunk face 1.49 m away`)

  // The other half of the same promise: the volume must not claim air. At 2 m
  // the old 3 m column named the tree while the cursor was a metre and a half
  // clear of it, which is how the fern behind it lost in the first place.
  const wide = { x: 1.2, y: 1.35 - eye.y, z: -2 }
  const wl = Math.hypot(wide.x, wide.y, wide.z)
  check(pickProp(twoPart, eye, { x: wide.x / wl, y: wide.y / wl, z: wide.z / wl }, 100) === null,
    'and aiming 1.2 m to the side of a 0.51 m trunk names nothing at all')

  // `base` is what lets the crown sit above the trunk instead of on the ground.
  // Without it the second cylinder starts at y = 0 and the pair is just the old
  // fat column again.
  const high = { x: 0, y: 5 - eye.y, z: -2 }
  const hl = Math.hypot(high.x, high.y, high.z)
  const canopy = pickProp(twoPart, eye, { x: high.x / hl, y: high.y / hl, z: high.z / hl }, 100)
  check(canopy !== null && canopy.name === 'oak-2', 'the crown 5 m up is named by the raised cylinder')
  const only = [{ label: 'tree', sys: oak, idKey: 'variantAt', nameAt: nameOf, sizeAt: crownOf }]
  const under = { x: 2.5, y: 1.0 - eye.y, z: -2 }
  const ul = Math.hypot(under.x, under.y, under.z)
  check(pickProp(only, eye, { x: under.x / ul, y: under.y / ul, z: under.z / ul }, 100) === null,
    'and the ground under that crown is not inside it -- `base` lifts the volume, it does not just make it taller')
}

export async function run() {
  console.log('\n=== v2 picking ===')
  sectionRaymarch()
  sectionPick()
  console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`}\n`)
  // THROWS rather than returning the count, because check-v2.mjs's aggregator
  // only catches: it calls `await mod.run()` and ignores what comes back, so a
  // section that returns its failure count reports FAIL lines and then lets the
  // whole gate print ALL SECTIONS PASSED. The count is still returned for a
  // caller that wants it, on the path where there is nothing to return but 0.
  if (failures > 0) throw new Error(`check-v2-pick: ${failures} check(s) failed`)
  return failures
}

// argv[1] is undefined under `node -e`, and comparing it to a string is false
// rather than a crash -- which is what an aggregator importing run() needs.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await run()
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
