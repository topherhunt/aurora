// Node-side gates for the procedural mushrooms (src/props/mushroom.js,
// src/props/mushroom-texture.js and src/props/mushroom-bank.js).
//
//   node scripts/check-mushrooms.mjs
//
// A mushroom is the first prop in this project that is a SURFACE OF REVOLUTION
// WITH A POLAR UV, and every failure below is one of the two things that costs:
// a parametrisation that does not close, or a winding that does not agree with
// the normals it was authored beside. Neither throws. Both are invisible until
// you are standing under one.
//
//   THE ATTRIBUTE LAYOUT DRIFTS. Same boot failure as rocks and ferns:
//   BatchedMesh fixes its attribute set from the first geometry it is handed and
//   `_validateGeometry` throws on any later one that disagrees, so a stray `uv`
//   on a mushroom takes the whole prop batch down rather than the mushroom.
//
//   THE TRIANGLE FORMULA STOPS BEING TRUE. `mushroomTriangles` is what the bench
//   prices a tier with before it is built and what any budget is written
//   against. It is a closed-form transcription of what `addMushroom` emits --
//   which is to say a duplication -- so the only thing that keeps it honest is
//   building the geometry and counting.
//
//   THE MUSHROOM STOPS BEING THE HEIGHT IT SAYS. `height` is in metres and the
//   generator hits it by building at unit scale, measuring and rescaling,
//   because `capRise`, `stemCurve` and `cluster` all move the top. A funnel cap
//   (`capRise` < 0) and a leaning stem are the two cases where the measured top
//   is not the obvious one, so they are the two that get bracketed here.
//
//   THE WINDING INVERTS. The prop material is DoubleSide, so an inverted face
//   still draws -- it is lit by a normal pointing into the solid, which reads as
//   a patch of the mushroom that is dark when it should be bright and does not
//   move with the sun. Nothing else in the pipeline notices.
//
//   THE POLAR SEAM COMES BACK. A polar UV needs a duplicated vertex column at
//   theta = 0 = TAU because one vertex cannot hold both u = 0 and u = 1. Those
//   duplicates must be coincident in space AND agree about their normal;
//   mushroom.js takes normals from the parametric surface rather than from the
//   triangles for exactly this reason, and if that ever reverts to
//   `computeVertexNormals` the duplicates get half a neighbourhood each and
//   every cap in the world grows a bright meridian from apex to rim.
//
//   A UV ESCAPES ITS CELL. The sheets are 2x2 grids of 64 px cells and a
//   mushroom picks its colour by addressing one of them. A UV a texel outside
//   its cell does not fail -- it samples the mushroom NEXT DOOR, so a white
//   gilled cap gets a hairline of the brown one all the way round its rim.
//
//   A SHEET GETS A HOLE, OR A MERIDIAN. The shared prop material runs
//   `alphaTest: 0.5` with `transparent: false`, so a texel under 128 alpha is
//   not a soft edge -- it is a hole punched clean through the cap. And the cap
//   chart's u axis is an ANGLE, so a cell whose left and right columns disagree
//   paints a seam down every cap that wears it.
//
// Sections 11 to 15 gate the BANK instead of the generator, and the failures
// there are a different family -- nothing about one mushroom is wrong, and the
// ladder around it is:
//
//   THE CARD IS A PICTURE, NOT A GEOMETRY. The far tier is the shared litter card (render/litter-cards.js), spun in its own shader; the bank hands back only per-variant extents, built at each variant's measured height. Section 12 gates them.

import * as THREE from 'three'
import { MUSHROOM_DEFAULTS, buildMushroom, mushroomTriangles } from '../src/props/mushroom.js'
import {
  mushroomCapSheet, mushroomCaveSheet, mushroomFleshSheet, MUSHROOM_CELL_PX,
  capCell, fleshCell, CAP_FOREST, CAP_CAVE, FLESH,
} from '../src/props/mushroom-texture.js'
import {
  MUSHROOM_NAMES, MUSHROOM_SPECIES,
  MUSHROOM_MESH_RADIAL,
  mushroomVariants, mushroomParams,
  buildMushroomBank, mushroomBankTriangles,
} from '../src/props/mushroom-bank.js'
import { PROP_STEPS, propCull } from '../src/v2/render/gen-props.js'
import { LAYER, LAYER_COUNT, buildTextureArray } from '../src/textures.js'
import { MUSHROOM_CARD_DEG, MUSHROOM_STEPS, Mushrooms, tintFor } from '../src/v2/render/mushrooms.js'
import { MushroomPool } from '../src/v2/render/mushroom-pool.js'
import { createPropMaterial } from '../src/material.js'
import { mushroomShapes } from '../src/props/mushroom-shapes.js'
import { LOD_DEG, distAt } from '../src/v2/render/critters.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'
import { taken, TOLERANCE_M } from '../src/v2/taken.js'
import { readFileSync } from 'node:fs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

// A spread of SHAPES rather than of seeds, for the same reason check-rocks.mjs
// spreads shapes: the noise field is not where the bugs are. Every knob that
// changes the vertex layout is moved by at least one entry here, and the corners
// that switch a whole block on or off -- `underside`, `gillBlades`, `ring`,
// `stemHeight: 0`, `cluster` -- are each bracketed from both sides.
//
// THREE OF THOSE BRACKETS ARE WRITTEN OUT EXPLICITLY RATHER THAN LEFT TO THE
// DEFAULT, and all for the same reason: the default moved under them.
// `gillDepth` defaults to 0, which flattens every blade to zero area, so the
// shapes with blades give them depth.
// `underside` has flipped default before, so every shape that means to exercise
// the gill sheet says `underside: true` out loud -- left implicit, six of these
// shapes would have quietly stopped building an underside at all and the blades,
// which mushroom.js only emits when there is an underside to hang them from,
// would have gone with it. `stemCurve` defaults non-zero, and section 5's absolute
// reference ("the cap top faces the sky") can only be asserted on a mushroom
// that is standing up straight, so the shapes it leans on say `stemCurve: 0`.
const SHAPES = [
  { name: 'default', over: {} },
  { name: 'fly agaric', over: { radial: 10, capRings: 3, underside: true, underRings: 2, ring: 0.55, bulb: 0.4, capCell: 1, fleshCell: 0 } },
  { name: 'button', over: { radial: 6, capRings: 2, underside: true, underRings: 1, inroll: 0.5, capRise: 0.34, margin: -0.03, umbo: 0.05, stemCurve: 0 } },
  { name: 'parasol', over: { radial: 12, stemRadial: 8, capRings: 3, capCurve: 5.5, capRise: 0.14, ring: 0.4, stemRings: 4, stemCurve: 0.3, capCell: 2, fleshCell: 3 } },
  { name: 'funnel', over: { capRise: -0.18, capCurve: 1.6, wavy: 0.22, lobes: 5, underside: true, underRings: 2, stemCurve: 0, capCell: 3, fleshCell: 2 } },
  { name: 'cave giant', over: { height: 3, radial: 14, stemRadial: 12, capRings: 3, underside: true, underRings: 3, stemRings: 5, gillBlades: 24, gillDepth: 0.66, ring: 0.7, capLayer: LAYER.MUSHROOM_CAP_CAVE, capCell: 1, fleshCell: 3 } },
  { name: 'no underside', over: { underside: false, radial: 5, capRings: 1, stemRings: 1, stemCurve: 0 } },
  { name: 'blades, no ring', over: { gillBlades: 12, gillDepth: 0.66, ring: 0, radial: 9, underside: true, underRings: 2 } },
  // stemRadial 6 against radial 9 is the case the ring block cares about: the
  // skirt's inner edge has to land on the stalk, so it is swept with the STEM's
  // column count and not the cap's.
  { name: 'ring, no blades', over: { gillBlades: 0, ring: 0.8, radial: 9, stemRadial: 6, underside: true } },
  { name: 'leaning', over: { lean: 0.35, stemCurve: 0.5, stemRings: 4, stemTaper: -0.4, capTilt: 0.12 } },
  // stemRadial 1 is below the floor on purpose. A prism needs three sides and
  // both addMushroom and layout() below clamp to it; a clamp only one of them
  // applies is a vertex-count mismatch that section 1 would catch, which is
  // exactly what this entry is here to make it catch.
  { name: 'troop', over: { cluster: 6, clusterSpread: 0.7, radial: 7, stemRadial: 1, ring: 0.3 } },
  // stemHeight 0 is the bracket fungus: no stem block, no ring block, and the
  // cap attaches at y = 0 instead of riding a frame.
  { name: 'bracket', over: { stemHeight: 0, capTilt: 0.5, sweep: Math.PI, capRadius: 0.6, underside: true, gillBlades: 6, gillDepth: 0.66 } },
  { name: 'troop of brackets', over: { cluster: 3, stemHeight: 0, underside: true, gillBlades: 5, gillDepth: 0.66, radial: 6 } },
]

console.log(`\n=== mushroom checks, ${SHAPES.length} shapes ===\n`)

// ---------------------------------------------------------------------------
// The vertex layout, transcribed from addMushroom's emission order.
//
// Sections 5, 6 and 7 all need to know WHICH SURFACE a vertex belongs to, and
// there is no attribute that says so -- `texLayer` distinguishes cap from flesh
// but not underside from stem from ring. So the blocks are re-derived here from
// the same parameters addMushroom reads, and then section 1 asserts the total
// against the geometry. That assertion is what makes this transcription safe: if
// the emission order ever changes, the vertex count stops matching and every
// section built on this fails loudly rather than checking the wrong vertices.
//
// One stride serves every member of a clump: a clump varies age, lean and cap
// curvature per member, and none of those change how many vertices a member
// emits.
// ---------------------------------------------------------------------------

function layout(over) {
  const p = { ...MUSHROOM_DEFAULTS, ...over }
  const cols = Math.max(3, Math.round(p.radial))
  // The stem and its ring are swept with their OWN column count. addMushroom
  // splits the two knobs deliberately -- a cap is a broad silhouette where every
  // facet shows and a stalk is a few millimetres wide in its own cap's shadow --
  // so a transcription that reuses `cols` here counts vertices that were never
  // emitted, and does it silently on every mushroom in the file.
  const stemCols = Math.max(3, Math.round(p.stemRadial))
  const capRings = Math.max(1, Math.round(p.capRings))
  const underRings = Math.max(1, Math.round(p.underRings))
  const stemRings = Math.max(1, Math.round(p.stemRings))
  const blades = Math.max(0, Math.round(p.gillBlades))
  const hasStem = p.stemHeight > 1e-4
  const closed = p.sweep >= Math.PI * 2 - 1e-6

  const blocks = []
  let at = 0
  // `wraps` says whether this block's first and last column are the same point
  // in space -- true for anything swept the whole way round the axis. The stem
  // and the ring are always swept full circle; the cap and its underside follow
  // `sweep`, which a bracket cuts short.
  const grid = (name, rows, wraps, c = cols) => {
    blocks.push({ name, first: at, rows, cols: c, verts: rows * (c + 1), wraps })
    at += rows * (c + 1)
  }

  grid('cap', capRings + 1, closed)
  if (p.underside) grid('underside', underRings + 1, closed)
  if (blades > 0 && p.underside) {
    blocks.push({ name: 'blades', first: at, rows: 0, cols: 0, verts: blades * 4, wraps: false })
    at += blades * 4
  }
  if (hasStem) grid('stem', stemRings + 1, true, stemCols)
  if (hasStem && p.ring > 1e-4) grid('ring', 2, true, stemCols)

  return { stride: at, blocks, cluster: Math.max(1, Math.round(p.cluster)), p }
}

// Which block a vertex index falls in, across every member of a clump.
function blockOf(lay, vertex) {
  const local = vertex % lay.stride
  for (const b of lay.blocks) if (local >= b.first && local < b.first + b.verts) return b
  throw new Error(`vertex ${vertex} falls outside the transcribed layout`)
}

// ---------------------------------------------------------------------------
// 1. Attribute layout, and the vertex count the rest of this file stands on.
// ---------------------------------------------------------------------------

console.log('geometry')

const LAYOUT = ['normal', 'position', 'texLayer', 'uvProj'] // sorted
{
  let wrongAttrs = 0
  let unindexed = 0
  let nan = 0
  let wrongCount = 0
  let firstWrong = ''
  for (const shape of SHAPES) {
    const geo = buildMushroom(shape.over)
    // The SET, not just presence. An extra attribute is exactly as fatal as a
    // missing one, and it is the more likely of the two to be added by accident.
    const names = Object.keys(geo.attributes).sort()
    if (names.join(',') !== LAYOUT.join(',')) {
      wrongAttrs++
      if (!firstWrong) firstWrong = `${shape.name}: ${names.join(',')}`
    }
    if (!geo.index) unindexed++
    for (const a of ['position', 'normal', 'uvProj', 'texLayer']) {
      if (!geo.attributes[a]) continue
      for (const v of geo.attributes[a].array) if (!Number.isFinite(v)) { nan++; break }
    }
    const lay = layout(shape.over)
    const want = lay.stride * lay.cluster
    if (geo.attributes.position.count !== want) {
      wrongCount++
      if (!firstWrong) firstWrong = `${shape.name}: ${geo.attributes.position.count} verts, layout says ${want}`
    }
    geo.dispose()
  }
  check(wrongAttrs === 0, 'every geometry is exactly { position, normal, uvProj, texLayer }',
    wrongAttrs === 0 ? `${SHAPES.length} shapes` : `${wrongAttrs} wrong -- ${firstWrong}`)
  check(unindexed === 0, 'every geometry is indexed (the triangle count the scatter prices with needs it)', `${unindexed} not`)
  check(nan === 0, 'no NaN in any attribute', `${nan} shapes with NaN`)
  check(wrongCount === 0, 'the vertex layout this file assumes is the one addMushroom emits',
    wrongCount === 0 ? 'cap / underside / blades / stem / ring, per member' : firstWrong)
}

// ---------------------------------------------------------------------------
// 2. mushroomTriangles is the truth, not the intention.
// ---------------------------------------------------------------------------

console.log('\ntriangle formula')

{
  let mismatch = null
  let total = 0
  for (const shape of SHAPES) {
    const geo = buildMushroom(shape.over)
    const built = geo.index.count / 3
    const predicted = mushroomTriangles(shape.over)
    if (built !== predicted && mismatch === null) {
      mismatch = `${shape.name}: predicted ${predicted}, built ${built}`
    }
    total += built
    geo.dispose()
  }
  check(mismatch === null, 'mushroomTriangles() equals index.count / 3 for every shape',
    mismatch === null ? `${SHAPES.length} shapes, ${total} triangles` : mismatch)
}

// ---------------------------------------------------------------------------
// 3. It sits on the ground and is the height it says.
//
// Both halves matter and they fail differently. A mushroom whose min.y is not 0
// floats or is buried, and the scatter has no way to know. A mushroom whose
// measured height is not `height` breaks the size classes the scatter sorts by,
// so a 3 m cave mushroom gets scattered at forest-floor density.
// ---------------------------------------------------------------------------

console.log('\nground and height')

const HEIGHTS = [0.05, 0.09, 0.22, 1.4, 3.0]
{
  let offGround = null
  let wrongHeight = null
  let worstGround = 0
  let worstHeight = 0
  let builds = 0
  for (const shape of SHAPES) {
    for (const height of HEIGHTS) {
      const geo = buildMushroom({ ...shape.over, height })
      geo.computeBoundingBox()
      const bb = geo.boundingBox
      const groundErr = Math.abs(bb.min.y)
      const heightErr = Math.abs(bb.max.y - bb.min.y - height)
      if (groundErr > worstGround) worstGround = groundErr
      if (heightErr > worstHeight) worstHeight = heightErr
      if (groundErr > 1e-5 && offGround === null) offGround = `${shape.name} at ${height} m: min.y ${bb.min.y.toExponential(2)}`
      if (heightErr > 1e-4 && wrongHeight === null) wrongHeight = `${shape.name} at ${height} m: measured ${(bb.max.y - bb.min.y).toFixed(5)}`
      builds++
      geo.dispose()
    }
  }
  check(offGround === null, 'every mushroom stands on y = 0',
    offGround === null ? `${builds} builds, worst |min.y| ${worstGround.toExponential(1)}` : offGround)
  check(wrongHeight === null, 'every mushroom is exactly `height` metres tall, funnels and leaners included',
    wrongHeight === null ? `worst error ${worstHeight.toExponential(1)} m` : wrongHeight)
}

// ---------------------------------------------------------------------------
// 4. The stalk does not come up through its own cap.
//
// A dome sits above the stem tip and cannot penetrate anything. A FUNNEL can:
// with `capRise` negative the cap profile's low point is the axis, which is
// exactly where the stalk is, so a chanterelle built naively wears its own stem
// through the middle of its cap. addMushroom answers this with `capLift`,
// raising the cap until its surface meets the stalk at the stalk's INSCRIBED
// radius; this is the gate that keeps that true.
//
// THE TEST IS A RAY CAST, AND IT IS CAST ALONG THE STEM'S OWN TANGENT AT THE
// TOP RATHER THAN ALONG WORLD UP. That distinction is the difference between
// testing the geometry and testing the pose. `stemCurve` walks the cap off the
// world axis -- 0.7 radians is forty degrees -- and a world-vertical ray fired
// from the joint of a cap tilted that far escapes past the rim with nothing at
// all wrong: the joint is still tucked under the cap along the cap's OWN axis,
// which is the axis the overhang is built about. Anything phrased in radius
// from the origin has the same flaw and worse.
//
// Only the stalk's TOP ring is cast from, and only the CAP is cast at. The top
// ring is the only one that can penetrate, since every ring below it is further
// from the cap by construction; and the cap is the only surface whose cover
// counts, because the underside is optional.
//
// CALIBRATED BY BREAKING IT: with `capLift` forced to zero in mushroom.js this
// section fails on `funnel` -- and off this file, on all 54 chanterelle cells of
// the /gen-mushroom variant matrix, 4 of 4 stalk-top vertices proud on every
// one. It is a real gate rather than a tautology, and `funnel` is the shape
// carrying it: it is the only entry in SHAPES with a negative `capRise`, so
// deleting that one shape silently retires the whole section.
// ---------------------------------------------------------------------------

console.log('\nstalk and cap')

{
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const centroid = (pts) => [0, 1, 2].map((k) => pts.reduce((s, q) => s + q[k], 0) / pts.length)
  const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l] }

  // Moller-Trumbore, in the general-direction form -- the ray is the stem's
  // tangent, which points wherever `stemCurve` and `lean` left it.
  const hits = (o, d, tris) => {
    for (const [a, b, c] of tris) {
      const e1 = sub(b, a)
      const e2 = sub(c, a)
      const pv = cross(d, e2)
      const det = dot(e1, pv)
      if (Math.abs(det) < 1e-14) continue
      const inv = 1 / det
      const tv = sub(o, a)
      const u = dot(tv, pv) * inv
      if (u < 0 || u > 1) continue
      const qv = cross(tv, e1)
      const v = dot(d, qv) * inv
      if (v < 0 || u + v > 1) continue
      if (dot(e2, qv) * inv > 1e-9) return true
    }
    return false
  }

  let firstProud = null
  let castsMade = 0
  let shapesTested = 0
  for (const shape of SHAPES) {
    const lay = layout(shape.over)
    const stem = lay.blocks.find((b) => b.name === 'stem')
    const cap = lay.blocks.find((b) => b.name === 'cap')
    // No stem is nothing to hide (the bracket fungus). A cap swept less than the
    // whole way round genuinely does not cover the axis, and asserting that it
    // does would be asserting a bug.
    if (!stem || !cap.wraps) continue
    shapesTested++

    const geo = buildMushroom(shape.over)
    const pos = geo.attributes.position.array
    const idx = geo.index.array
    const at = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]

    // Cap triangles, split per member of the clump: a troop's members lean
    // outward independently, so member 2's cap is no defence for member 0's
    // stalk and must not be allowed to stand in for it.
    const capTris = Array.from({ length: lay.cluster }, () => [])
    for (let f = 0; f < idx.length; f += 3) {
      const b = blockOf(lay, idx[f])
      if (b.name !== 'cap') continue
      capTris[Math.floor(idx[f] / lay.stride)].push([at(idx[f]), at(idx[f + 1]), at(idx[f + 2])])
    }

    for (let m = 0; m < lay.cluster; m++) {
      const row = (r) => {
        const out = []
        const base = m * lay.stride + stem.first + r * (stem.cols + 1)
        // Column `stem.cols` is the duplicate of column 0, so it is skipped --
        // casting from it twice would double one vertex's vote.
        for (let j = 0; j < stem.cols; j++) out.push(at(base + j))
        return out
      }
      const top = row(stem.rows - 1)
      const d = unit(sub(centroid(top), centroid(row(stem.rows - 2))))
      for (const v of top) {
        // Start a hair back down the stalk, so a joint sitting exactly on the
        // cap surface counts as covered rather than as a coin flip on a plane.
        const o = [v[0] - d[0] * 1e-6, v[1] - d[1] * 1e-6, v[2] - d[2] * 1e-6]
        castsMade++
        if (!hits(o, d, capTris[m]) && firstProud === null) {
          firstProud = `${shape.name}, member ${m}: a stalk-top vertex at (${v.map((n) => n.toFixed(3)).join(', ')}) has no cap above it`
        }
      }
    }
    geo.dispose()
  }

  check(firstProud === null, 'every vertex of the stalk top has cap over it, funnels included',
    firstProud === null ? `${castsMade} rays from ${shapesTested} stemmed shapes` : firstProud)
}

// ---------------------------------------------------------------------------
// 5. The winding agrees with the normals.
//
// For every triangle, the geometric face normal (the cross product of its two
// edges, which is what the rasteriser calls the front face) must point the same
// way as the average of its three authored vertex normals. On a single-sided
// material a disagreement is an invisible face; on this one -- DoubleSide, with
// `normal *= faceDirection` undone in src/material.js -- it is a face lit by a
// normal pointing into the solid, which is a permanently dark patch that does
// not move with the sun.
//
// GILL BLADES ARE EXCLUDED, BY IDENTITY RATHER THAN BY TOLERANCE. A blade is a
// free-standing fin, not part of a closed surface: mushroom.js emits ONE quad
// per blade and says out loud why -- "the shared prop material is already
// `side: DoubleSide` and undoes three's back-face normal flip ... so a single
// quad is lit by its AUTHORED normal from both sides". A fin has no outside, so
// which way it is wound carries no information and asserting a sign on it would
// be asserting a coin flip. What IS asserted about them is below: the two
// triangles of one blade must at least agree with EACH OTHER, since a quad
// folded against itself is a real bug that this exclusion would otherwise hide.
// ---------------------------------------------------------------------------

console.log('\nwinding')

{
  let firstBad = null
  let checked = 0
  let worstDot = 1
  let foldedBlades = 0
  // Tallied per surface as well as reported once, because "the underside" and
  // "one triangle of the underside" are different bugs with different causes.
  const perBlock = new Map()
  const totalBlock = new Map()
  for (const shape of SHAPES) {
    const geo = buildMushroom(shape.over)
    const lay = layout(shape.over)
    // The two triangles of one blade quad share their first index, which is what
    // groups them here.
    const bladeSign = new Map()
    const pos = geo.attributes.position.array
    const nrm = geo.attributes.normal.array
    const idx = geo.index.array

    for (let f = 0; f < idx.length; f += 3) {
      const i0 = idx[f], i1 = idx[f + 1], i2 = idx[f + 2]
      const block = blockOf(lay, i0)

      const ax = pos[i1 * 3] - pos[i0 * 3]
      const ay = pos[i1 * 3 + 1] - pos[i0 * 3 + 1]
      const az = pos[i1 * 3 + 2] - pos[i0 * 3 + 2]
      const bx = pos[i2 * 3] - pos[i0 * 3]
      const by = pos[i2 * 3 + 1] - pos[i0 * 3 + 1]
      const bz = pos[i2 * 3 + 2] - pos[i0 * 3 + 2]
      const cx = ay * bz - az * by
      const cy = az * bx - ax * bz
      const cz = ax * by - ay * bx
      const len = Math.hypot(cx, cy, cz)
      if (len < 1e-12) {
        if (firstBad === null) firstBad = `${shape.name} ${block.name} tri ${f / 3}: zero-area face`
        continue
      }

      const vx = (nrm[i0 * 3] + nrm[i1 * 3] + nrm[i2 * 3]) / 3
      const vy = (nrm[i0 * 3 + 1] + nrm[i1 * 3 + 1] + nrm[i2 * 3 + 1]) / 3
      const vz = (nrm[i0 * 3 + 2] + nrm[i1 * 3 + 2] + nrm[i2 * 3 + 2]) / 3
      const vlen = Math.hypot(vx, vy, vz)
      const dot = (cx * vx + cy * vy + cz * vz) / (len * Math.max(1e-12, vlen))

      if (block.name === 'blades') {
        // Fins: only self-consistency. Both triangles of one quad are measured
        // against the same authored normal, so if their signs disagree the quad
        // is folded against itself.
        const sign = dot > 0
        if (bladeSign.has(i0)) {
          if (bladeSign.get(i0) !== sign) foldedBlades++
        } else {
          bladeSign.set(i0, sign)
        }
        continue
      }

      checked++
      if (dot < worstDot) worstDot = dot
      totalBlock.set(block.name, (totalBlock.get(block.name) || 0) + 1)
      if (dot <= 0) {
        perBlock.set(block.name, (perBlock.get(block.name) || 0) + 1)
        if (firstBad === null) {
          firstBad = `${shape.name} ${block.name} tri ${f / 3} (verts ${i0},${i1},${i2}): dot ${dot.toFixed(4)}`
        }
      }
    }
    geo.dispose()
  }
  const tally = [...totalBlock.keys()]
    .map((k) => `${k} ${perBlock.get(k) || 0}/${totalBlock.get(k)}`)
    .join(', ')
  check(firstBad === null, 'every closed-surface triangle is wound to match its vertex normals',
    firstBad === null ? `${checked} triangles, worst dot ${worstDot.toFixed(3)}`
      : `first ${firstBad}; inverted per surface: ${tally}`)
  check(foldedBlades === 0, 'a gill blade is one flat quad, not a folded one', `${foldedBlades} folded`)

  // AND THE PAIR HAS TO POINT OUT OF THE SOLID, not merely agree with itself.
  //
  // Agreement alone is half a test, and the half it misses is the worse one: a
  // surface whose winding AND normals are both inverted is perfectly
  // self-consistent and perfectly wrong -- it draws (DoubleSide) and is lit from
  // inside. So one absolute reference is nailed down here, and it needs no
  // frames or conventions to state: THE TOP OF A CAP FACES THE SKY and THE
  // UNDERSIDE FACES THE GROUND. True of a dome, a cone, a parasol and a funnel
  // alike -- a funnel is a bowl, and the inside of a bowl still looks up.
  //
  // Only upright, single mushrooms are measured, because `capTilt`, `lean`,
  // `stemCurve` and a clump's outward flop all tip the cap on purpose and there
  // is no fixed sign to assert once they do.
  let firstInward = null
  let sampled = 0
  for (const shape of SHAPES) {
    const p = { ...MUSHROOM_DEFAULTS, ...shape.over }
    if (p.capTilt !== 0 || p.lean !== 0 || p.stemCurve !== 0 || Math.round(p.cluster) !== 1) continue
    const lay = layout(shape.over)
    const geo = buildMushroom(shape.over)
    const nrm = geo.attributes.normal.array
    const capRings = Math.max(1, Math.round(p.capRings))

    for (const b of lay.blocks) {
      if (b.name === 'cap') {
        // Rows in the inner half of the cap, skipping the apex row -- its
        // normal is surfaceNormal's degenerate fallback, a hard-coded (0,1,0),
        // so it is up whether or not anything else is.
        for (let r = 1; r < b.rows; r++) {
          if (r / capRings > 0.5) break
          for (let j = 0; j <= b.cols; j++) {
            const i = b.first + r * (b.cols + 1) + j
            sampled++
            if (nrm[i * 3 + 1] <= 0 && firstInward === null) {
              firstInward = `${shape.name} cap vertex ${i}: normal.y ${nrm[i * 3 + 1].toFixed(3)}, the cap top faces down`
            }
          }
        }
      } else if (b.name === 'underside') {
        // Row 0 is the inner edge at the stem top, under the solid, so it faces
        // the ground whatever the profile above it does.
        for (let j = 0; j <= b.cols; j++) {
          const i = b.first + j
          sampled++
          if (nrm[i * 3 + 1] >= 0 && firstInward === null) {
            firstInward = `${shape.name} underside vertex ${i}: normal.y ${nrm[i * 3 + 1].toFixed(3)}, the gills face up`
          }
        }
      }
    }
    geo.dispose()
  }
  check(firstInward === null, 'and the pair points out of the solid -- cap top up, gills down',
    firstInward === null ? `${sampled} normals on upright mushrooms` : firstInward)
}

// ---------------------------------------------------------------------------
// 6. No polar seam.
//
// Column 0 and column `cols` of every ring of every full-sweep block are the
// SAME POINT at theta = 0 = TAU, duplicated only so u can run 0..1. If their
// positions drift the cap has a crack in it; if their normals disagree it has a
// meridian, which is the failure mushroom.js abandoned `computeVertexNormals`
// to avoid. A bracket's cap is swept less than the whole way round, so its
// columns are genuinely different points and it is skipped -- its stem, which is
// still a full tube, is not.
// ---------------------------------------------------------------------------

console.log('\npolar seam')

{
  let badPos = null
  let badNormal = null
  let pairs = 0
  let worstGap = 0
  let worstDot = 1
  for (const shape of SHAPES) {
    const geo = buildMushroom(shape.over)
    const lay = layout(shape.over)
    const pos = geo.attributes.position.array
    const nrm = geo.attributes.normal.array

    for (let m = 0; m < lay.cluster; m++) {
      for (const b of lay.blocks) {
        if (!b.wraps || b.rows === 0) continue
        for (let r = 0; r < b.rows; r++) {
          const a = m * lay.stride + b.first + r * (b.cols + 1)
          const z = a + b.cols
          const gap = Math.hypot(
            pos[a * 3] - pos[z * 3],
            pos[a * 3 + 1] - pos[z * 3 + 1],
            pos[a * 3 + 2] - pos[z * 3 + 2],
          )
          const dot = nrm[a * 3] * nrm[z * 3] + nrm[a * 3 + 1] * nrm[z * 3 + 1] + nrm[a * 3 + 2] * nrm[z * 3 + 2]
          if (gap > worstGap) worstGap = gap
          if (dot < worstDot) worstDot = dot
          if (gap > 1e-6 && badPos === null) badPos = `${shape.name} ${b.name} ring ${r}: ${gap.toExponential(2)} m apart`
          if (dot < 0.999 && badNormal === null) badNormal = `${shape.name} ${b.name} ring ${r}: dot ${dot.toFixed(4)}`
          pairs++
        }
      }
    }
    geo.dispose()
  }
  check(badPos === null, 'the theta = 0 and theta = TAU columns are the same point',
    badPos === null ? `${pairs} pairs, worst gap ${worstGap.toExponential(1)} m` : badPos)
  check(badNormal === null, 'and they agree about their normal, so there is no meridian',
    badNormal === null ? `worst dot ${worstDot.toFixed(6)}` : badNormal)
}

// ---------------------------------------------------------------------------
// 7. Every UV stays inside the cell it declared.
//
// A UV outside its cell does not fail -- it samples the NEIGHBOURING mushroom,
// which is a hairline of the wrong colour round the rim of every cap that wears
// the cell. Which cell a vertex should be in is decided by its `texLayer`: the
// cap sheet takes `capCell`, and the flesh sheet -- underside, gill blades,
// stem and ring alike -- takes `fleshCell`.
//
// Both sheets are a 2x2 grid of 64 px cells inset by one texel on every side,
// so a legal UV lives in [cell + 1/128, cell + 1/2 - 1/128] on either. Section
// 7b then asserts the stronger thing the CAP has to satisfy, which the box
// alone does not catch.
// ---------------------------------------------------------------------------

console.log('\nsheet cells')

const SHEET_GRID = 2
const CELL_UV = 1 / SHEET_GRID
const INSET = 1 / 128

{
  let escaped = null
  let unknownLayer = null
  let verts = 0
  let cellsSeen = new Set()
  for (const shape of SHAPES) {
    const p = { ...MUSHROOM_DEFAULTS, ...shape.over }
    const geo = buildMushroom(shape.over)
    const uv = geo.attributes.uvProj.array
    const lay = geo.attributes.texLayer.array

    for (let i = 0; i < lay.length; i++) {
      let cell
      if (lay[i] === p.capLayer) cell = p.capCell
      else if (lay[i] === p.fleshLayer) cell = p.fleshCell
      else {
        if (unknownLayer === null) unknownLayer = `${shape.name} vertex ${i}: texLayer ${lay[i]}`
        continue
      }
      cellsSeen.add(`${lay[i]}:${cell}`)
      const u0 = (cell % SHEET_GRID) * CELL_UV + INSET
      const u1 = (cell % SHEET_GRID) * CELL_UV + CELL_UV - INSET
      const v0 = Math.floor(cell / SHEET_GRID) * CELL_UV + INSET
      const v1 = Math.floor(cell / SHEET_GRID) * CELL_UV + CELL_UV - INSET
      const u = uv[i * 2]
      const v = uv[i * 2 + 1]
      // 1e-6 for the float32 the attribute is stored as; the inset itself is
      // 1/128, four orders of magnitude larger, so this cannot mask an escape.
      const inU = u >= u0 - 1e-6 && u <= u1 + 1e-6
      const inV = v >= v0 - 1e-6 && v <= v1 + 1e-6
      if (!(inU && inV) && escaped === null) {
        escaped = `${shape.name} vertex ${i} (layer ${lay[i]}, cell ${cell}): uv ${u.toFixed(5)},${v.toFixed(5)} outside [${u0.toFixed(5)}..${u1.toFixed(5)}] x [${v0.toFixed(5)}..${v1.toFixed(5)}]`
      }
      verts++
    }
    geo.dispose()
  }
  check(unknownLayer === null, 'every vertex wears either the cap layer or the flesh layer',
    unknownLayer === null ? '' : unknownLayer)
  check(escaped === null, 'every uvProj lies inside its own cell, inset on all four sides so no sample crosses into a neighbour',
    escaped === null ? `${verts} vertices, ${cellsSeen.size} distinct (layer, cell) pairs` : escaped)
  // A test that only ever exercised cell 0 would pass with the cell offset
  // dropped entirely, which is the one edit this section exists to catch.
  check(cellsSeen.size >= 4, 'and the spread of shapes actually addresses cells other than 0',
    [...cellsSeen].sort().join(' '))
}

// ---------------------------------------------------------------------------
// 7b. The cap's UV is a planar projection, which is the whole reason the spots
// stopped being sliced.
//
// Section 7 only proves no cap UV leaves its cell. That is satisfied by the
// polar chart this replaced, and the polar chart is what put a kink through
// every wart near the crown: it handed each of the `radial` apex triangles a
// wedge of the chart and let the GPU interpolate the ANGLE linearly across it,
// which the true angle does not do. An inner-ring wart is 1.02 wedges wide on a
// 9-gon, so every one of them was cut by an edge.
//
// The property that kills that artefact is not resolution, it is AFFINITY: UV
// must be an affine map of the cap's own position. A triangle's position is
// already linear in its barycentric coordinates, so an affine UV is
// interpolated EXACTLY by the hardware and triangle count stops mattering to
// the texture. That is the whole claim, and it is checked by fitting the map
// by least squares over every cap vertex and requiring the residual to be
// zero: anything nonlinear -- an atan2 creeping back in, a radius passed
// through a curve -- shows up here and nowhere else.
//
// Fitted rather than compared against a formula because the cap frame is free
// to be rotated and tipped (`capSide` / `capFwd` / `capTilt` / `lean`) and a
// cluster carries several caps at several scales, so only the SHAPE of the map
// is being asserted, not any particular one.
//
// The apex collapse is then a corollary worth stating on its own, because it is
// the artefact in its most visible form: the `cols + 1` coincident vertices at
// the apex used to carry `cols + 1` different u values, which is what made the
// middle of the cap a pinwheel of wedges.
// ---------------------------------------------------------------------------

{
  // A cluster is several caps in one buffer, each with its own origin, its own
  // scale and its own axis, so they are fitted separately. capLayer is worn by
  // exactly one loop in mushroom.js -- the cap top -- and each member writes its
  // grid in one go, so a maximal contiguous run of cap-layer vertices is one
  // cap.
  let worstResid = 0
  let worstRadius = 0
  let at = ''
  let runs = 0
  let capVerts = 0
  for (const shape of SHAPES) {
    const p = { ...MUSHROOM_DEFAULTS, ...shape.over }
    const geo = buildMushroom(shape.over)
    const uv = geo.attributes.uvProj.array
    const pos = geo.attributes.position.array
    const lay = geo.attributes.texLayer.array
    const cu = (p.capCell % SHEET_GRID) * CELL_UV + CELL_UV / 2
    const cv = Math.floor(p.capCell / SHEET_GRID) * CELL_UV + CELL_UV / 2
    const half = (CELL_UV - 2 * INSET) / 2

    const groups = []
    for (let i = 0; i < lay.length; i++) {
      if (lay[i] !== p.capLayer) continue
      if (groups.length > 0 && groups[groups.length - 1].at(-1) === i - 1) groups[groups.length - 1].push(i)
      else groups.push([i])
    }
    if (groups.length === 0) throw new Error(`check-mushrooms: ${shape.name} has no cap vertices`)

    for (const ids of groups) {
      capVerts += ids.length
      for (const i of ids) {
        worstRadius = Math.max(worstRadius, Math.hypot(uv[i * 2] - cu, uv[i * 2 + 1] - cv))
      }
      if (ids.length < 6) continue // too few samples to say anything about a fit
      runs++

      // Least squares by modified Gram-Schmidt on the three centred position
      // columns. Orthogonalising rather than solving normal equations because a
      // FLAT cap (no rise, no umbo, no margin) has a constant y and a singular
      // Gram matrix, and a flat cap is the case most worth checking.
      const n = ids.length
      let mx = 0, my = 0, mz = 0, mu = 0, mv = 0
      for (const i of ids) {
        mx += pos[i * 3]; my += pos[i * 3 + 1]; mz += pos[i * 3 + 2]
        mu += uv[i * 2]; mv += uv[i * 2 + 1]
      }
      mx /= n; my /= n; mz /= n; mu /= n; mv /= n
      const cols = [
        ids.map((i) => pos[i * 3] - mx),
        ids.map((i) => pos[i * 3 + 1] - my),
        ids.map((i) => pos[i * 3 + 2] - mz),
      ]
      const scale = Math.max(...cols.map((c) => Math.hypot(...c)))
      const basis = []
      for (const col of cols) {
        const q = col.slice()
        for (const b of basis) {
          let d = 0
          for (let k = 0; k < n; k++) d += q[k] * b[k]
          for (let k = 0; k < n; k++) q[k] -= d * b[k]
        }
        const len = Math.hypot(...q)
        if (len <= 1e-7 * scale) continue // a direction the cap does not span
        for (let k = 0; k < n; k++) q[k] /= len
        basis.push(q)
      }
      const du = ids.map((i) => uv[i * 2] - mu)
      const dv = ids.map((i) => uv[i * 2 + 1] - mv)
      for (const b of basis) {
        let a = 0, c = 0
        for (let k = 0; k < n; k++) { a += du[k] * b[k]; c += dv[k] * b[k] }
        for (let k = 0; k < n; k++) { du[k] -= a * b[k]; dv[k] -= c * b[k] }
      }
      let resid = 0
      for (let k = 0; k < n; k++) resid = Math.max(resid, Math.hypot(du[k], dv[k]))
      if (resid > worstResid) at = `${shape.name}, a run of ${n} cap vertices`
      worstResid = Math.max(worstResid, resid)
    }
    geo.dispose()
  }
  // 1e-6 of a cell is under a thousandth of a texel and comfortably above
  // float32's own resolution on a number of order 0.25, which is what uvProj is
  // stored as. Anything structural is orders of magnitude above it.
  check(worstResid < 1e-6 && runs >= SHAPES.length,
    "the cap's UV is EXACTLY affine in the cap's own position, so the GPU interpolates it without error",
    `${runs} caps fitted over ${capVerts} vertices, worst residual ${worstResid.toExponential(1)} of a cell${at === '' ? '' : ` (${at})`}`)

  // And the projected disc is inscribed in the cell EXACTLY: capMaxR is measured
  // over the grid that is emitted, so some vertex sits on the rim of the
  // inscribed circle and none sits outside it. Too big overflows the inset and
  // samples the neighbouring cell; too small throws away resolution.
  const HALF = (CELL_UV - 2 * INSET) / 2
  check(Math.abs(worstRadius - HALF) < 1e-6,
    'and its disc is inscribed in the cell exactly -- it touches the inset and never crosses it',
    `widest cap UV ${worstRadius.toFixed(5)} from its cell centre, inset half-span ${HALF.toFixed(5)}`)
}

// The apex collapse, stated on its own because it is the artefact at its worst.
{
  let worst = 0
  let at = ''
  let groups = 0
  for (const shape of SHAPES) {
    const p = { ...MUSHROOM_DEFAULTS, ...shape.over }
    const geo = buildMushroom(shape.over)
    const uv = geo.attributes.uvProj.array
    const pos = geo.attributes.position.array
    const lay = geo.attributes.texLayer.array
    const seen = new Map()
    for (let i = 0; i < lay.length; i++) {
      if (lay[i] !== p.capLayer) continue
      const k = `${pos[i * 3].toFixed(6)},${pos[i * 3 + 1].toFixed(6)},${pos[i * 3 + 2].toFixed(6)}`
      if (!seen.has(k)) { seen.set(k, [uv[i * 2], uv[i * 2 + 1]]); continue }
      const [u0, v0] = seen.get(k)
      const gap = Math.hypot(uv[i * 2] - u0, uv[i * 2 + 1] - v0)
      if (gap > worst) { worst = gap; at = `${shape.name} at ${k}` }
    }
    groups += seen.size
    geo.dispose()
  }
  check(worst < 1e-6,
    'and cap vertices that share a position share a UV -- the apex fan is ONE texel, not `radial` of them',
    worst < 1e-6 ? `${groups} distinct cap positions, worst disagreement ${worst.toExponential(1)}`
                 : `${at}: UVs differ by ${worst.toFixed(5)}`)
}

// ---------------------------------------------------------------------------
// 8. The sheets are opaque.
//
// Not a nicety. The shared prop material runs `alphaTest: 0.5` with
// `transparent: false`, so a texel under 128 alpha is discarded outright: not a
// soft edge, a hole straight through the cap. mushroom-texture.js writes 255
// everywhere and says so; this is what keeps that true after somebody adds a
// pattern that writes four bytes instead of three.
// ---------------------------------------------------------------------------

console.log('\nsheet alpha')

const SHEETS = [
  ['cap (forest)', mushroomCapSheet()],
  ['cap (cave)', mushroomCaveSheet()],
  ['flesh', mushroomFleshSheet()],
]
const SHEET_PX = MUSHROOM_CELL_PX * SHEET_GRID

for (const [name, px] of SHEETS) {
  check(px.length === SHEET_PX * SHEET_PX * 4, `the ${name} sheet is ${SHEET_PX}x${SHEET_PX} RGBA`,
    `${px.length} bytes`)
  let holes = 0
  let dimmest = 255
  for (let i = 3; i < px.length; i += 4) {
    if (px[i] !== 255) holes++
    if (px[i] < dimmest) dimmest = px[i]
  }
  check(holes === 0, `the ${name} sheet is opaque everywhere -- alphaTest 0.5 punches holes, not soft edges`,
    holes === 0 ? 'all alpha 255' : `${holes} texels under 255, dimmest ${dimmest}`)
}

// ---------------------------------------------------------------------------
// 9. Every cell closes across its angular seam.
//
// Both sheet kinds paint a pattern that runs AROUND the axis of revolution, so
// both have a place where angle 0 meets angle 1. If the generator is not
// periodic there, every mushroom wearing that cell gets a line painted from
// apex to rim. The two kinds put that seam in different places, so they are
// measured differently:
//
//   A FLESH CELL IS A POLAR CHART -- u is the angle outright. Its seam is the
//   join between the last pixel column and the first, which RepeatWrapping
//   makes adjacent on the real surface.
//
//   A CAP CELL IS A DISC seen from above, so its angle is atan2 of the texel's
//   offset from the centre and its seam is the +x RAY: the two pixel rows
//   straddling the centre line, compared across the right half of the disc.
//   The disc layout is why the cap's spots stopped being sliced (section 7b),
//   but it does not make the seam go away -- the pattern layer on top of the
//   grain (fibres, wrinkles, warts) is still genuinely radial and still has to
//   close. Only the columns inside the disc for BOTH rows are compared, so the
//   clamped corners cannot pad the statistic with flat texels.
//
// THIS IS MEASURED OVER EIGHT SEEDS PER CELL, not over the one raster that ships,
// and that is the whole design of the gate. A single raster cannot answer the
// question: `scarlet`'s warts are hard white edges on red, and whether one of
// them happens to straddle the seam swings the measured step from 0.12x to 0.78x
// of the cell's worst interior step -- across nothing but the seed. A threshold
// tight enough to catch a real break fails an unlucky wart; one loose enough to
// pass the wart catches nothing. Averaged over seeds the wart lands on the seam
// sometimes and not others, so the average reports the GENERATOR's periodicity
// instead of one roll of the dice. A genuinely non-periodic cell is broken at
// every seed and the average does not rescue it.
//
// Both bounds are scale-free -- ratios against the cell's own interior. An
// absolute byte threshold was tried first and had to go for the same reason:
// there is no byte count that separates a hard wart edge from a discontinuity.
//
//   VS THE WORST INTERIOR STEP, mean under 0.85. The seam is 1 of ~60 adjacent
//   pairs, so on a continuous cell it is rarely the worst; a discontinuity
//   almost always is. Real cells measure 0.01x to 0.76x, the binding case being
//   cap `violet`. That margin is thinner than it looks in isolation, so it was
//   checked across five independent eight-seed blocks per cell: the block means
//   move by at most 0.09x and no cell's mean reaches 0.8x.
//
//   VS THE MEDIAN INTERIOR STEP, mean under 1.7. Catches the cell that is smooth
//   nearly everywhere and has one hard interior edge, which would give the first
//   bound a large denominator to hide behind. Real cells measure 0.01x to 1.12x.
//
// CALIBRATION. Every cell was re-rendered with its wrap deliberately broken. A
// flesh cell's columns were resampled into one fewer, so it no longer completes
// a turn, and a column of an unrelated cell pasted at the join; a cap disc was
// resampled at a squeezed ANGLE, 63/64 of a turn spread over the whole disc, so
// the pattern fails to meet itself at the ray. Interiors left as smooth as they
// were. The two bounds together flag 9 of the 12 while passing all 12 real cells
// at every seed. Stated rather than rounded up: the misses are flesh `buff`, cap
// `ivory` and cap `verdigris`, each of which varies slowly enough around the
// axis that a broken join barely moves any statistic. This gate is a guard
// against a coarse mistake, not a proof of periodicity -- the proof is
// structural, in wrapNoise's modulo lattice and in wrapDelta.
// ---------------------------------------------------------------------------

console.log('\nsheet seams')

const SEAM_VS_MAX = 0.85
const SEAM_VS_MEDIAN = 1.7
const SEAM_SEEDS = 8

// MEAN per-channel difference down two whole pixel lines, not the worst single
// pixel. A seam is a line you see along its whole length, so the mean is the
// statistic that matches the artefact; a max is dominated by whichever single
// wart edge happens to cross the line, which is a feature of the art rather
// than a discontinuity in it.
function columnStep(px, n, x0, x1) {
  let sum = 0
  for (let y = 0; y < n; y++) {
    for (let c = 0; c < 3; c++) {
      sum += Math.abs(px[(y * n + x0) * 4 + c] - px[(y * n + x1) * 4 + c])
    }
  }
  return sum / (n * 3)
}

// The same, for two rows of a disc, over the right half only and only where
// both rows are inside the circle.
function rowStep(px, n, y0, y1) {
  const d0 = ((y0 + 0.5) / n) * 2 - 1
  const d1 = ((y1 + 0.5) / n) * 2 - 1
  const lim = Math.sqrt(Math.max(0, 1 - Math.max(d0 * d0, d1 * d1)))
  let sum = 0
  let cols = 0
  for (let x = n / 2; x < n; x++) {
    if (((x + 0.5) / n) * 2 - 1 > lim) break
    for (let c = 0; c < 3; c++) {
      sum += Math.abs(px[(y0 * n + x) * 4 + c] - px[(y1 * n + x) * 4 + c])
    }
    cols++
  }
  // Under 8 columns the row pair is a sliver of rim and its step is noise.
  return cols >= 8 ? sum / (cols * 3) : null
}

// Floored denominators, so a cell that is flat along some line cannot divide by
// ~0 and report an infinite ratio on a difference nobody could see.
function ratios(seam, steps) {
  steps.sort((a, b) => a - b)
  return {
    seam,
    vsMax: seam / Math.max(0.5, steps[steps.length - 1]),
    vsMedian: seam / Math.max(0.5, steps[steps.length >> 1]),
  }
}

function fleshSeam(px, n) {
  const steps = []
  for (let x = 0; x < n - 1; x++) steps.push(columnStep(px, n, x, x + 1))
  return ratios(columnStep(px, n, n - 1, 0), steps)
}

function capSeam(px, n) {
  const steps = []
  for (let y = 0; y < n - 1; y++) {
    if (y === n / 2 - 1) continue // the seam pair itself
    const s = rowStep(px, n, y, y + 1)
    if (s !== null) steps.push(s)
  }
  return ratios(rowStep(px, n, n / 2 - 1, n / 2), steps)
}

for (const [name, specs, render, measure, seam] of [
  ['cap (forest)', CAP_FOREST, capCell, capSeam, 'the +x ray'],
  ['cap (cave)', CAP_CAVE, capCell, capSeam, 'the +x ray'],
  ['flesh', FLESH, fleshCell, fleshSeam, 'the u wrap'],
]) {
  let bad = null
  let worstMax = 0
  let worstMed = 0
  for (const spec of specs) {
    let sumMax = 0
    let sumMed = 0
    let shipped = 0
    for (let k = 0; k < SEAM_SEEDS; k++) {
      const r = measure(render({ ...spec, seed: spec.seed + k * 7 }), MUSHROOM_CELL_PX)
      sumMax += r.vsMax
      sumMed += r.vsMedian
      if (k === 0) shipped = r.seam
    }
    const vsMax = sumMax / SEAM_SEEDS
    const vsMed = sumMed / SEAM_SEEDS
    if (vsMax > worstMax) worstMax = vsMax
    if (vsMed > worstMed) worstMed = vsMed
    if ((vsMax > SEAM_VS_MAX || vsMed > SEAM_VS_MEDIAN) && bad === null) {
      bad = `${spec.name}: over ${SEAM_SEEDS} seeds the seam step averages ${vsMax.toFixed(2)}x the worst interior step and ${vsMed.toFixed(2)}x the median (shipped seed's seam step ${shipped.toFixed(1)}/255)`
    }
  }
  check(bad === null, `the ${name} sheet closes across ${seam} in all ${specs.length} cells`,
    bad === null ? `over ${SEAM_SEEDS} seeds each: worst mean ${worstMax.toFixed(2)}x the worst interior step, ${worstMed.toFixed(2)}x the median` : bad)
}

// And the packing is not scrambling them: whatever the generator produced has
// to be what lands in the sheet, or every measurement above is of a cell nobody
// ever samples. Read back against the very offsets capUV/cellUV hand the
// shader, so a packer that disagreed with either would be caught here rather
// than showing up as a mushroom wearing its neighbour.
{
  const SHEET_W = MUSHROOM_CELL_PX * SHEET_GRID
  let mismatch = null
  let compared = 0
  let cells = 0
  for (const [name, specs, render, sheet] of [
    ['cap (forest)', CAP_FOREST, capCell, mushroomCapSheet()],
    ['cap (cave)', CAP_CAVE, capCell, mushroomCaveSheet()],
    ['flesh', FLESH, fleshCell, mushroomFleshSheet()],
  ]) {
    specs.forEach((spec, cell) => {
      const px = render(spec)
      const ox = (cell % SHEET_GRID) * MUSHROOM_CELL_PX
      const oy = Math.floor(cell / SHEET_GRID) * MUSHROOM_CELL_PX
      cells++
      for (let y = 0; y < MUSHROOM_CELL_PX; y++) {
        for (let x = 0; x < MUSHROOM_CELL_PX * 4; x++) {
          compared++
          if (sheet[(oy + y) * SHEET_W * 4 + ox * 4 + x] !== px[y * MUSHROOM_CELL_PX * 4 + x] && mismatch === null) {
            mismatch = `${name} cell ${cell} (${spec.name}) differs from its generator at row ${y}, byte ${x}`
          }
        }
      }
    })
  }
  check(mismatch === null, 'and the packer puts each cell where its capUV/cellUV says it is',
    mismatch === null ? `${(compared / 1024).toFixed(0)}k bytes compared, ${cells} cells` : mismatch)
}

// ---------------------------------------------------------------------------
// 10. The layer registry.
//
// Three slices of the shared DataArrayTexture, and the only thing standing
// between them and somebody else's texture is that these constants are distinct
// and inside LAYER_COUNT. A collision is a SILENT RE-SKIN: nothing throws, the
// mushroom simply wears bark. An index past LAYER_COUNT writes off the end of
// the upload buffer instead.
// ---------------------------------------------------------------------------

console.log('\nlayers')

{
  const named = ['MUSHROOM_CAP', 'MUSHROOM_CAP_CAVE', 'MUSHROOM_FLESH']
  const missing = named.filter((k) => typeof LAYER[k] !== 'number')
  check(missing.length === 0, 'the three mushroom layers exist in src/textures.js',
    missing.length === 0 ? named.map((k) => `${k}=${LAYER[k]}`).join(' ') : `missing ${missing.join(', ')}`)

  const mine = named.map((k) => LAYER[k])
  check(new Set(mine).size === mine.length, 'and they are three distinct slices, not one wearing three names',
    mine.join(' '))
  const over = named.filter((k) => !(LAYER[k] < LAYER_COUNT))
  check(over.length === 0, 'and all three are inside LAYER_COUNT',
    over.length === 0 ? `< ${LAYER_COUNT}` : over.map((k) => `${k}=${LAYER[k]}`).join(', '))

  // The whole registry, not just the mushroom's corner of it: two names sharing
  // an index is the same silent re-skin whoever it happens to.
  const byIndex = new Map()
  const collisions = []
  for (const [k, v] of Object.entries(LAYER)) {
    if (byIndex.has(v)) collisions.push(`${byIndex.get(v)} and ${k} both = ${v}`)
    else byIndex.set(v, k)
  }
  check(collisions.length === 0, 'no two LAYER entries share an index',
    collisions.length === 0 ? `${Object.keys(LAYER).length} names, ${byIndex.size} indices, ${LAYER_COUNT} slices`
      : collisions.join('; '))
}

// ---------------------------------------------------------------------------
// 11. The bank is three tiers of ninety, in one attribute layout, over two
// hundred and seventy distinct buffers.
//
// Everything above this line is about ONE mushroom. From here down it is about
// the BANK -- the whole distance ladder, built once at load by
// buildMushroomBank and handed straight to a BatchedMesh -- and the failures
// change character with it.
//
// THE ATTRIBUTE SET IS THE SAME HARD REQUIREMENT SECTION 1 STATES, asserted a
// second time because the card tier does not come from addMushroom. It comes
// from buildImpostorCard, which is shared with the trees and the ferns, so a
// tree-driven edit there lands in the mushroom batch without anybody looking at
// this prop. BatchedMesh fixes its attribute set from the FIRST geometry it is
// given and `_validateGeometry` throws on any later one that disagrees, so a
// single stray attribute on a single card does not degrade the cards -- it
// takes the whole prop layer down at construction.
//
// THREE TIERS OF NINETY AND NOTHING SHARED. Every tier is 90 slots long so that
// a band index and a variant id stay independent lookups, and every slot holds
// its OWN buffer -- the card included, because it is sized to the variant it
// stands in for rather than to the species' middle size. render/mushrooms.js
// dedupes on object identity before it sizes the arena, which is defensive
// against exactly the edit this section would otherwise miss: hoist the card
// build out of the variant loop and nothing throws and nothing looks wrong, but
// the size-0.8 instances grow 25% at the swap and the `bytes` the bank reports
// stop describing the bank in the batch.
// ---------------------------------------------------------------------------

console.log('\nbank')

const BANK_SEED = 1
const BANK = buildMushroomBank({ seed: BANK_SEED })
const VARIANTS = mushroomVariants()

// The distinct geometry objects behind the tier arrays, in first-seen order --
// the same identity dedupe render/mushrooms.js does before it sizes the arena.
const DISTINCT = []
{
  const seen = new Set()
  for (const tier of BANK.tiers) {
    for (const g of tier.geometries) {
      if (seen.has(g)) continue
      seen.add(g)
      DISTINCT.push(g)
    }
  }
}

{
  const lens = BANK.tiers.map((t) => t.geometries.length)
  const want = VARIANTS.length
  check(BANK.tiers.length === MUSHROOM_MESH_RADIAL.length && lens.every((n) => n === want) && BANK.cards.length === want,
    `the bank is ${MUSHROOM_MESH_RADIAL.length} mesh tiers deep with one card picture per variant, and every tier holds one slot per variant`,
    `${BANK.tiers.length} tiers of ${lens.join('/')}; mushroomVariants() is ${want}, one per species, and MUSHROOM_NAMES holds ${MUSHROOM_NAMES.length}`)

  let wrongAttrs = ''
  let unindexed = 0
  for (const g of DISTINCT) {
    const names = Object.keys(g.attributes).sort()
    if (names.join(',') !== LAYOUT.join(',') && !wrongAttrs) wrongAttrs = names.join(',')
    if (!g.index) unindexed++
  }
  check(wrongAttrs === '', 'every bank geometry is exactly { position, normal, uvProj, texLayer }',
    wrongAttrs === '' ? `${DISTINCT.length} distinct geometries, meshes and cards alike` : `first wrong set: ${wrongAttrs}`)
  check(unindexed === 0, 'and every one of them is indexed (the triangle count the scatter prices with needs it)',
    `${unindexed} not`)

  // Section 2 proves the formula against buildMushroom's own output; this
  // proves the BANK is built from the parameters the formula was priced with.
  // The count itself does not depend on the seed -- it falls out of the ring and
  // column counts -- so what this catches is a bank that resolves a variant's
  // multipliers differently from mushroomParams, which would price ninety
  // meshes against ninety other meshes.
  let offBy = null
  const meshTris = MUSHROOM_MESH_RADIAL.map(() => 0)
  MUSHROOM_MESH_RADIAL.forEach((radial, t) => {
    VARIANTS.forEach((v, i) => {
      const built = BANK.tiers[t].geometries[i].index.count / 3
      const predicted = mushroomTriangles(mushroomParams(v, BANK_SEED + i * 101, t))
      meshTris[t] += built
      if (built !== predicted && offBy === null) {
        offBy = `tier ${t} (radial ${radial}) variant ${i} (${v.species}): built ${built}, mushroomTriangles says ${predicted}`
      }
    })
  })
  check(offBy === null, 'every mesh-tier slot is exactly mushroomTriangles(mushroomParams(variant, tier))',
    offBy === null ? `${MUSHROOM_MESH_RADIAL.length} tiers x ${VARIANTS.length} meshes, ${meshTris.join(' + ')} triangles` : offBy)

  // And the price the bench quotes before anything is allocated is that same
  // total. mushroomBankTriangles never builds a geometry, so this is the only
  // thing standing between it and a budget written against a bank that does not
  // exist.
  const priced = mushroomBankTriangles({ seed: BANK_SEED })
  const pricedOk = priced.mesh.length === meshTris.length
    && priced.mesh.every((n, t) => n === meshTris[t])
  check(pricedOk && priced.variants === VARIANTS.length,
    'and mushroomBankTriangles() prices those same mesh tiers without building them',
    `priced ${priced.mesh.join(' + ')} over ${priced.variants} variants, built ${meshTris.join(' + ')} over ${VARIANTS.length}`)

  // Every mesh slot has its own buffer, so a mesh sized for one variant is never worn by another.
  const wantDistinct = VARIANTS.length * BANK.tiers.length
  check(DISTINCT.length === wantDistinct,
    `every slot has its own buffer -- ${BANK.tiers.length} tiers x ${VARIANTS.length} variants`,
    `${DISTINCT.length} distinct, want ${wantDistinct}`)

  check(BANK.triangles === priced.meshTotal,
    'and buildMushroomBank() and mushroomBankTriangles() agree on what that arena costs',
    `built ${BANK.triangles}, priced ${priced.meshTotal}`)

  // The pop the per-variant card extents exist to remove: each card must stand as tall as the finest mesh it replaces, within the margin impostorCardExtents adds around the silhouette.
  let worstPop = 0
  let worstPopAt = ''
  VARIANTS.forEach((v, i) => {
    const mesh = BANK.tiers[0].geometries[i]
    mesh.computeBoundingBox()
    const mh = mesh.boundingBox.max.y - mesh.boundingBox.min.y
    const cardErr = Math.abs((2 * BANK.cards[i].hh) / mh - 1)
    if (cardErr > worstPop) {
      worstPop = cardErr
      worstPopAt = `${v.species} size ${v.size}`
    }
  })
  check(worstPop < 0.10,
    'and no card is more than 10% the wrong height for the mesh it replaces, so the LOD swap does not resize the mushroom',
    `worst ${(worstPop * 100).toFixed(1)}% at ${worstPopAt}; a card cut for one size and worn by a 0.8 one would be 25%`)
}

// ---------------------------------------------------------------------------
// One mesh, ten shapes: the table gives back every species' own mesh, and one InstancedMesh draws the bed, the held and the potted.
// ---------------------------------------------------------------------------

console.log('\none mesh, ten shapes')

{
  const S = mushroomShapes(BANK.tiers[0].geometries)
  const { data, width } = S.texture.image, idx = S.geometry.index.array
  const texel = (row, v, t) => data.subarray((row * width + v * 3 + t) * 4, (row * width + v * 3 + t) * 4 + 4)
  let worst = 0, strays = 0, area = 0, capless = 0
  S.geometries.forEach((g, row) => {
    const { position: p, normal: n, uvProj: uv, texLayer: layer } = g.attributes
    let caps = 0
    for (let v = 0; v < p.count; v++) {
      const a = texel(row, v, 0), b = texel(row, v, 1), c = texel(row, v, 2)
      const want = [p.getX(v), p.getY(v), p.getZ(v), uv.getX(v), n.getX(v), n.getY(v), n.getZ(v), uv.getY(v), layer.getX(v)]
      ;[...a, ...b, c[0]].forEach((x, i) => { worst = Math.max(worst, Math.abs(x - want[i])) })
      caps += c[1]
    }
    if (caps === 0 || caps === p.count) capless++
    for (let i = 0; i < idx.length; i += 3) {
      if (i < g.index.count) {
        for (let k = 0; k < 3; k++) if (idx[i + k] !== g.index.array[i + k]) strays++
        continue
      }
      const [A, B, C] = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(texel(row, idx[i + k], 0)))
      area = Math.max(area, B.sub(A).cross(C.sub(A)).length())
    }
  })
  check(S.geometries.length === 10 && worst === 0 && strays === 0, 'the shared mesh put in each row is that species\' own mesh, vertex for vertex', `worst ${worst}, ${strays} stray indices`)
  check(area === 0, 'and the ring a species lacks has no area', `${area}`)
  check(capless === 0, 'and every row marks some of its vertices as cap and some not')
}

{
  const scene = new THREE.Scene()
  const material = createPropMaterial(new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1), { instancedFade: true })
  const pool = new MushroomPool(scene, BANK.tiers[0].geometries, material, 3, { scatter: 8, held: 4, over: 3 })
  const at = (row, x, hers) => pool.put({ kind: 'mushroom', geometry: pool.shapes.geometries[row], color: [1, 0.5, 0.25] }, new THREE.Matrix4().makeTranslation(x, 0, 0), hers)
  const rows = (set) => {
    const m = set.meshes[0], shift = m.geometry.getAttribute('aLayerShift')
    return Array.from({ length: m.count }, (_, i) => `${shift.getX(i) - 3}@${m.instanceMatrix.array[i * 16 + 12]}`).sort().join(' ')
  }
  const frame = () => { pool.begin(); at(1, 10, true); at(4, 20, false); at(7, 30, false); pool.end() }
  frame()
  check(rows(pool.set) === '1@10 4@20 7@30' && pool.overSet.meshes[0].count === 0, 'mushrooms held, carried and lying are rows of the one mesh, each its species\'', rows(pool.set))
  const pots = pool.stand([{ variant: 2, matrix: new THREE.Matrix4().makeTranslation(40, 0, 0), color: new THREE.Color(1, 1, 1) }])
  check(rows(pool.set) === '1@10 2@40 4@20 7@30', 'and so is a potted one', rows(pool.set))
  pots.dispose()
  pool.place(null, true)
  check(rows(pool.set) === '4@20 7@30' && rows(pool.overSet) === '1@10', 'with the menu open hers alone move to the mesh among her hands', `${rows(pool.set)} | ${rows(pool.overSet)}`)
  let drawn = null
  pool.place({ drawHeld: (held, n, raised) => { drawn = { n, raised } } }, false)
  check(rows(pool.set) === '' && rows(pool.overSet) === '' && drawn?.n === 3 && !drawn.raised, 'in a cave they are the cave\'s to draw, and none is drawn twice')
  pool.place(null, false)
  pool.begin()
  pool.end()
  check(rows(pool.set) === '' && !pool.set.meshes[0].visible, 'and the mesh is hidden once nothing is held')
  pool.dispose()
}

// ---------------------------------------------------------------------------
// 12. One photograph per species, shown by the shared litter card.
//
// Five atlas layers hold the bake (the atlas is also the bake's texture source); the far card is a picture in render/litter-cards.js, so a variant carries only extents. Every card is spun, stands on y = 0, and is centred over its origin.
// ---------------------------------------------------------------------------

console.log('\nimpostor layers and cards')

{
  const layers = MUSHROOM_NAMES.map((n) => MUSHROOM_SPECIES[n].impostorLayer)
  check(layers.length === MUSHROOM_NAMES.length && new Set(layers).size === layers.length && layers.every((n) => n < LAYER_COUNT),
    'each species bakes into its own atlas layer, inside LAYER_COUNT', `${layers.join(' ')} for ${MUSHROOM_NAMES.join(', ')}`)

  const sheets = [LAYER.MUSHROOM_CAP, LAYER.MUSHROOM_CAP_CAVE, LAYER.MUSHROOM_FLESH]
  const clash = layers.filter((n) => sheets.includes(n))
  check(clash.length === 0, 'and none of them collides with a mushroom sheet layer -- a card is not a cap texture',
    clash.length === 0 ? `impostors ${layers.join(' ')} vs sheets ${sheets.join(' ')}` : `${clash.join(', ')} in both`)

  const bad = BANK.cards.map((c, i) => ({ c, i })).filter(({ c }) => c.kind !== 'spun' || c.cx !== 0 || !(c.hw > 0) || Math.abs(c.cy - c.hh) > 1e-9)
  check(bad.length === 0, 'every variant\'s card is a spun picture standing on y = 0',
    bad.length === 0 ? `${BANK.cards.length} cards, widths ${BANK.cards.map((c) => (2 * c.hw).toFixed(2)).join(' ')} m` : bad.map(({ i }) => VARIANTS[i].species).join(', '))

  const pool = new LitterCards(4096)
  const pictures = BANK.cards.map((c) => pool.addPicture(c))
  check(pool.cardTris === 2 && new Set(pictures).size === pictures.length,
    'and each takes its own picture slot in the pool, a quad of two triangles', `${pictures.join(' ')}`)
}

// ---------------------------------------------------------------------------
// 15. The ladder is an arc rule over each variant's span.
//
// The mesh holds to MUSHROOM_CARD_DEG and the card is culled at propCull(span);
// the layer's radius is the cull of the biggest cap the bank can grow, so no
// variant is clipped by it and no tile is walked beyond it.
// ---------------------------------------------------------------------------

console.log('\ndistance bands')

{
  const rows = VARIANTS.map((v, i) => {
    const geo = buildMushroom(mushroomParams(v, BANK_SEED + i * 101))
    const u = geo.userData.mushroom
    geo.dispose()
    return { species: v.species, span: Math.max(u.height, u.spread) }
  })
  const spans = rows.map((r) => r.span)
  check(Math.max(...spans) / Math.min(...spans) < 1.5,
    'the species are of one size class, so none is a wasted mesh and none dwarfs the rest in view', rows.map((r) => `${r.species} ${r.span.toFixed(3)}`).join(', '))
  const reach = (span, k) => distAt(span, LOD_DEG) * MUSHROOM_STEPS[k]
  check(Math.abs(reach(0.25, 0) - 6) < 0.01, 'a 25 cm mushroom becomes a card at 6 m', `${reach(0.25, 0).toFixed(3)} m, ${MUSHROOM_CARD_DEG} degrees`)
  check(MUSHROOM_STEPS[1] === PROP_STEPS[2], 'and the card is culled where propCull culls it', `${MUSHROOM_STEPS.map((s) => s.toFixed(2)).join(' ')}`)
  for (const r of rows) {
    console.log(`        ${r.species.padEnd(13)} span ${r.span.toFixed(3)} m: mesh to ${reach(r.span, 0).toFixed(2)}, card to ${propCull(r.span).toFixed(1)} m`)
  }
  check(rows.every((r) => reach(r.span, 0) < reach(r.span, 1) && Math.abs(reach(r.span, 1) - propCull(r.span)) < 1e-9),
    'every variant\'s card reaches past its mesh, to where propCull culls it', rows.length + ' variants')

  const src = readFileSync(new URL('../src/v2/render/mushrooms.js', import.meta.url), 'utf8')
  const dm = src.match(/^const DRAW_RADIUS = ([0-9.]+)/m)
  if (!dm) {
    throw new Error('check-mushrooms: no `const DRAW_RADIUS = ...` in src/v2/render/mushrooms.js -- this section can no longer read the radius it gates')
  }
  const jm = src.match(/^const SIZE_JITTER = \[([^\]]*)\]/m)
  if (!jm) {
    throw new Error('check-mushrooms: no `const SIZE_JITTER = [...]` in src/v2/render/mushrooms.js -- this section can no longer read the jitter it gates')
  }
  const maxJitter = Math.max(...jm[1].split(',').map((s) => Number(s.trim())))
  const biggest = [...rows].sort((a, b) => b.span - a.span)[0]
  const cull = propCull(biggest.span * maxJitter)
  check(cull < Number(dm[1]),
    'and the biggest cap the bank can grow is culled inside the DRAW_RADIUS ceiling, so the layer radius is the arc cull',
    `${biggest.species} ${biggest.span.toFixed(3)} m x ${maxJitter} jitter culls at ${cull.toFixed(1)} m, ceiling ${dm[1]} m`)
}

// ---------------------------------------------------------------------------
// Her hand. A cap near the hand is found, pulled out and handed over as the
// finest tier's geometry with its own tint and scale, and a bed grown again
// from the same seed comes up without it and with nothing else moved, because
// every roll is spent before the registry is asked.
{
  const GROUND = 60
  const field = {
    scatterAt: (x, z, cell, out) => { out.h = GROUND; out.tan = 0; return out },
    heightAndSlopeAt: () => ({ h: GROUND, tan: 0, gx: 0, gz: 0 }),
    heightAt: () => GROUND,
    snowLineAt: () => 9999,
    bands: { altLo: 0, altSpan: 900 },
  }
  const water = { isSubmerged: () => false, levelAt: () => null, shoreDistAt: (x, z, reach) => reach }
  const layers = { dirtAt: () => 0, shoreAt: () => 0, snow: { base: 780, band: 90 }, paths: { nearest: () => null } }
  const textures = buildTextureArray()
  // A tree every 3 m, honouring the half-open box.
  const grove = {
    anchorsInto: (x0, z0, x1, z1, out) => {
      let n = 0
      for (let x = Math.ceil(x0 / 3) * 3; x < x1; x += 3) {
        for (let z = Math.ceil(z0 / 3) * 3; z < z1; z += 3) {
          if ((n + 1) * 4 > out.length) return n
          out[n * 4] = x
          out[n * 4 + 1] = GROUND
          out[n * 4 + 2] = z
          out[n * 4 + 3] = 0.3
          n++
        }
      }
      return n
    },
  }
  const grow = (ground = null) => {
    const m = new Mushrooms(new THREE.Scene(), field, water, layers, textures, [grove], { seed: 7, cards: new LitterCards(4096), ground })
    m.place(0, 0)
    // One sweep turns the fresh placements solid; until then the rim hides them from a hand.
    m.update(0, GROUND + 1.6, 0)
    return m
  }
  const standing = (m) => {
    const rows = []
    for (const tile of m.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        rows.push(`${m.instX[id].toFixed(3)},${m.instZ[id].toFixed(3)},${m.instSpan[id].toFixed(4)},${m.variantAt[id]}`)
      }
    }
    return rows.sort().join('|')
  }
  taken.clear()
  {
    // The drawn terrain stands off the field, then a chunk over x >= 5 (mid-tile) redraws at another height. The matrix is what is drawn, so it is what is read.
    const SINK = 0.012
    let lift = () => -0.15
    let changed = null
    const ground = { groundVersion: 1, groundAt: (x, z) => GROUND + lift(x, z), groundChangedSince: (x, z, v) => changed !== null && v < 2 && changed(x, z) }
    const g = grow(ground)
    const mat = new THREE.Matrix4()
    const off = () => {
      let worst = 0
      for (const tile of g.tiles.values()) for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        g.batch.getMatrixAt(id, mat)
        const scale = g.instSpan[id] / g.variantSpan[g.variantAt[id]]
        const want = GROUND + lift(g.instX[id], g.instZ[id]) - SINK * scale
        worst = Math.max(worst, Math.abs(mat.elements[13] - want), Math.abs(g.instY[id] - want))
      }
      return worst
    }
    check(g.placed > 0 && off() < 1e-3, 'every cap stands on the drawn terrain, not the field', `worst ${(off() * 100).toFixed(1)} cm`)
    lift = (x) => (x >= 5 ? 0.1 : -0.15)
    changed = (x) => x >= 5
    ground.groundVersion = 2
    g.update(0, GROUND + 1.6, 0)
    check(off() < 1e-3, 'and follows it when a chunk over part of its tile redraws', `worst ${(off() * 100).toFixed(1)} cm`)
  }
  const m = grow()
  const before = m.placed
  check(before > 0, 'a grove grows mushrooms', `${before} caps`)
  let tile0 = null
  let id0 = -1
  for (const tile of m.tiles.values()) {
    for (let k = 0; k < tile.n && id0 < 0; k++) if (!m.rim.isHidden(tile.ids[k])) { tile0 = tile; id0 = tile.ids[k] }
    if (id0 >= 0) break
  }
  const x = m.instX[id0]
  const y = m.instY[id0]
  const z = m.instZ[id0]
  const size = m.instSpan[id0]
  const hit = m.pickAt(x, y + size * 0.5, z, 0.1)
  check(hit !== null && hit.id === id0 && hit.tile === tile0 && hit.size === size && hit.dist === 0, 'pickAt finds the cap around the hand', hit ? `id ${hit.id} ${hit.dist.toFixed(3)} m` : 'null')
  check(m.pickAt(x, y + size + 5, z, 0.1) === null, 'and nothing five metres above it')
  const rec = m.take(hit)
  check(rec.kind === 'mushroom' && m.bank.variants.some((v) => v.species === rec.name) && rec.size === size && rec.geometry instanceof THREE.BufferGeometry && rec.material === m.material && rec.color.length === 3 && rec.scale[0] > 0 && rec.scale[0] === rec.scale[1] && rec.scale[1] === rec.scale[2] && rec.stowable === true,
    'take hands back the record: the finest tier, the shared material, its tint and scale', JSON.stringify({ name: rec.name, size: rec.size.toFixed(3), scale: rec.scale[0].toFixed(3) }))
  const dress = m.dress({ kind: 'mushroom', variant: rec.variant })
  check(Number.isInteger(rec.variant) && dress.geometry === rec.geometry && dress.material === rec.material, 'dress puts a packed record back on its variant\'s geometry and the shared material', `variant ${rec.variant}`)
  let wrong = 0
  try { m.dress({ kind: 'carrot', variant: rec.variant }) } catch { wrong++ }
  try { m.dress({ kind: 'mushroom', variant: 999 }) } catch { wrong++ }
  check(wrong === 2, 'and throws for another kind or an unknown variant', `${wrong} of 2`)
  let stillListed = false
  for (let k = 0; k < tile0.n; k++) if (tile0.ids[k] === id0) stillListed = true
  check(m.placed === before - 1 && m.tierAt[id0] === -1 && !stillListed && taken.has('mushroom', x, z), 'and the cap is out of the ground and on the registry', `${m.placed} of ${before}`)
  const again = grow()
  check(again.placed === before - 1 && standing(again) === standing(m), 'a bed grown again from the seed comes up without it, nothing else moved', `${again.placed} caps`)
  let twice = false
  try { m.take(hit) } catch { twice = true }
  check(twice, 'taking it twice throws')
  taken.clear()
  const whole = grow()
  check(whole.placed === before && standing(whole) !== standing(m), 'and with the registry cleared it grows back', `${whole.placed} caps`)
  {
    // A peer's take: evicted by key and spot within the registry's tolerance, a rim-hidden one as readily as a shown one; a foreign key, an empty spot and a spot already emptied are false.
    // A cap with no neighbour inside the registry's tolerance, or the second evict would find the neighbour.
    const alone = (tile, id) => {
      for (let k = 0; k < tile.n; k++) {
        const o = tile.ids[k]
        if (o !== id && Math.abs(whole.instX[o] - whole.instX[id]) < 3 * TOLERANCE_M && Math.abs(whole.instZ[o] - whole.instZ[id]) < 3 * TOLERANCE_M) return false
      }
      return true
    }
    let te = null, ie = -1
    for (const tile of whole.tiles.values()) {
      for (let k = 0; k < tile.n && ie < 0; k++) if (whole.rim.isHidden(tile.ids[k]) && alone(tile, tile.ids[k])) { te = tile; ie = tile.ids[k] }
      if (ie >= 0) break
    }
    const hiddenOne = ie >= 0
    if (ie < 0) for (const tile of whole.tiles.values()) { if (tile.n && alone(tile, tile.ids[0])) { te = tile; ie = tile.ids[0]; break } }
    const ex = whole.instX[ie], ez = whole.instZ[ie]
    const n0 = whole.placed
    check(whole.evict('carrot', ex, ez) === false && whole.evict('mushroom', ex + 5, ez) === false && whole.placed === n0, 'evict is false for a foreign key or an empty spot')
    check(whole.evict('mushroom', ex + 0.03, ez - 0.03) === true && whole.placed === n0 - 1 && !te.ids.subarray(0, te.n).includes(ie) && taken.has('mushroom', ex, ez), `evict pulls the cap a peer took, ${hiddenOne ? 'rim-hidden' : 'shown'}, and records its spot`)
    check(whole.evict('mushroom', ex, ez) === false, 'and is false for the spot once emptied')
  }
  again.dispose()
  whole.dispose()
  m.dispose()

  // Each cap's colour wanders a little from its species' own: every channel stays within a modest band of 1, and the wander is real.
  const mul = [0, 0, 0]
  for (const name of MUSHROOM_NAMES) {
    const lo = [9, 9, 9], hi = [0, 0, 0]
    for (let i = 0; i < 400; i++) {
      tintFor(name, (i * 0.618) % 1, (i * 0.414) % 1, (i * 0.732) % 1, mul)
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], mul[k]); hi[k] = Math.max(hi[k], mul[k]) }
    }
    const spread = Math.max(...hi.map((h, k) => h - lo[k]))
    check(spread > 0.02 && Math.min(...lo) > 0.75 && Math.max(...hi) < 1.55, `${name}: the tint varies from cap to cap but stays a minor shift`, `channels ${lo.map((l, k) => `${l.toFixed(2)}-${hi[k].toFixed(2)}`).join(' ')}`)
  }

  // The card pool is new every room while the atlas photographs are taken once: fillCards must carry them into a fresh pool.
  const room2 = grow()
  const atlas = textures.image.data
  const stride = room2.cards.stride
  for (const name of MUSHROOM_NAMES) atlas.fill(200, MUSHROOM_SPECIES[name].impostorLayer * stride, (MUSHROOM_SPECIES[name].impostorLayer + 1) * stride)
  room2.fillCards()
  const blank = room2.cardPicture.filter((i) => room2.cards.pixels(i)[0] !== 200)
  check(blank.length === 0, 'fillCards copies the photographed atlas layers into a fresh pool\'s pictures', `${blank.length} blank of ${room2.cardPicture.length}`)
  const tight = new LitterCards(1)
  tight.claim('a', 1)
  let overflowed = null
  try { tight.claim('b', 5) } catch (err) { overflowed = err }
  check(overflowed === null, 'a claim past the pool\'s capacity is only recorded, not thrown')
  room2.dispose()
}

console.log(`\n${failures === 0 ? 'all mushroom checks passed' : `${failures} FAILED`}\n`)
process.exit(failures === 0 ? 0 : 1)
