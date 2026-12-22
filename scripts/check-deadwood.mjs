// Node-side gates for the dead wood: the procedural generator behind the
// /gen-deadwood bench (src/props/deadwood.js) and the world's scatter
// (src/v2/render/deadwood.js), which now places the generated stump and log
// shipped in public/gen-props/ and is tested against those files.
//
//   node scripts/check-deadwood.mjs
//
// A snag and a fallen log are the first props in this project whose SILHOUETTE
// IS THE ASSET. A rock is a blob and reads as a blob at any tessellation; a
// mushroom is a surface of revolution and reads as one however few sides it has.
// Dead wood is a crooked near-cylinder, and the crookedness is the entire
// difference between a fallen log and a length of dowel. Everything below exists
// because that crookedness can be lost, or never arrive, without anything
// throwing.
//
//   THE ATTRIBUTE LAYOUT DRIFTS. Same boot failure as rocks, ferns and
//   mushrooms: BatchedMesh fixes its attribute set from the first geometry it is
//   handed and `_validateGeometry` throws on any later one that disagrees, so a
//   stray `uv` on a log takes down the whole prop batch rather than the log. The
//   layout is `position / normal / uvProj / texLayer` plus an identity index, and
//   it is not negotiable.
//
//   THE COST FORMULA STOPS BEING TRUE. `deadwoodCost` is what the bench prices a
//   tier with before it builds it, and what the §5 budget is argued against. It
//   is a closed-form transcription of what `buildDeadwood` emits -- a
//   duplication -- so the only thing keeping it honest is building and counting.
//
//   THE PIECE STOPS SITTING ON THE GROUND. Dead wood is bedded by being CUT OFF
//   at y = 0 rather than by being placed, so `sink` and `roll` and `pitch` all
//   move where that cut lands. A piece whose minimum y drifts above zero hovers;
//   one that drifts below buries its own moss line. Neither throws, and on a
//   ground that is itself displaced neither is obvious.
//
//   A COARSE TIER STRAIGHTENS THE SPINE. This is the one that actually bit. The
//   tier table cuts sides and rings, and they are not worth the same: sides buy
//   roundness, which at LOD distance is doing nothing, and rings buy the spine.
//   Measured on a 3 m log, dropping to one ring took its plan width from 1.03 m
//   to 0.63 m -- the bend is what makes a log wander sideways further than it is
//   thick, and one ring cannot hold a bend. The result is a dowel that pops into
//   a log at the switch distance. So the tier table is gated structurally (T1
//   keeps every ring) AND the built result is measured against T0.
//
//   THE WINDING INVERTS. The prop material is DoubleSide, so a back-to-front
//   triangle still draws -- lit by a normal pointing into the solid, which reads
//   as a patch of trunk that is dark when it should be bright and does not move
//   with the sun. Nothing else in the pipeline notices.
//
//   MOSS AND SNOW SILENTLY NEVER ARRIVE. Neither is a property of this geometry.
//   Both are the shared prop material's global uniforms selected by TEXTURE
//   LAYER, so dead wood weathers if and only if its bark and heartwood layers are
//   named in MOSS_LAYERS and SNOW_WOOD_LAYERS in src/textures.js. Rename a layer,
//   or point a variant at a layer nobody listed, and the log is simply never
//   mossy -- with no error, at any distance, in any weather.
//
// What this can NOT check: whether it looks like dead wood. That needs eyes, and
// on a headset (§17). /gen-deadwood is where that happens.

import {
  DEADWOOD_TIERS, DEADWOOD_DEFAULTS, DEADWOOD_VARIANTS, BUDGET_TRIS,
  deadwoodParams, buildDeadwood, buildSnag, buildLog, deadwoodCost,
  deadwoodRim, MAX_JAG, JAG_FULL,
} from '../src/props/deadwood.js'
import {
  DEADWOOD_LOD_AT, DEADWOOD_CULL, DEADWOOD_NAMES,
} from '../src/props/deadwood.js'
import {
  DEADWOOD_SEEDS, buildDeadwoodBank, deadwoodImpostorLayers, deadwoodImpostorLayer, cardAzimuth,
} from '../src/props/deadwood-bank.js'
import { impostorCardExtents } from '../src/props/impostor.js'
import { Deadwood, TILE as DEADWOOD_TILE, RUNGS, SNAG_HEIGHT, LOG_LENGTH, PLACED_LOGS, deadwoodBankFrom } from '../src/v2/render/deadwood.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'
import { GEN_PROP_LODS, PROP_MESH_TIERS, PROP_STEPS, propCull, propReach } from '../src/v2/render/gen-props.js'
import { LOD_DEG, LOD_HYSTERESIS, distAt, ladderTier } from '../src/v2/render/critters.js'
import { readShippedLadder } from './lib/gen-prop-node.mjs'
import { WalkSurface, WALK } from '../src/v2/walk.js'
import { LAYER, LAYER_COUNT, MOSS_LAYERS, SNOW_WOOD_LAYERS, SNOW_CARD_LAYERS } from '../src/textures.js'
import { MOSS, SNOW_ROCK, PROP_FADE_SECONDS, getPropClock, setPropClock } from '../src/material.js'
import { LIFT_A, LIFT_B, idsOf, matrixGap, movingGround, raised } from './lib/moving-ground.mjs'
import * as THREE from 'three'
import fs from 'node:fs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

const VARIANTS = Object.keys(DEADWOOD_VARIANTS)
const TIERS = DEADWOOD_TIERS.map((t, i) => i)
const arr = (geo, name) => geo.getAttribute(name).array

// Build every variant at every tier once, up front: nearly every gate below
// wants the same set, and building 24 of these twice is 24 pieces of noise in
// the output for no extra coverage.
const built = new Map()
for (const name of VARIANTS) {
  for (const tier of TIERS) {
    built.set(`${name}/${tier}`, buildDeadwood({ ...deadwoodParams(name, 7), tier }))
  }
}
const get = (name, tier) => built.get(`${name}/${tier}`)

// --- the tier table itself ---------------------------------------------------

{
  console.log('\nthe LOD tier table')

  check(DEADWOOD_TIERS.length === BUDGET_TRIS.length,
    'a budget for every tier', `${DEADWOOD_TIERS.length} tiers, ${BUDGET_TRIS.length} budgets`)

  const sides = DEADWOOD_TIERS.map((t) => t.sides)
  check(sides.every((s) => s >= 3), 'every tier has at least 3 sides', sides.join(' > '))
  check(sides.every((s, i) => i === 0 || s < sides[i - 1]),
    'and sides fall strictly with the tier', sides.join(' > '))

  // The measured regression, gated at its cause. T1 exists to be used at the
  // distance where the shape still reads, so it may lose facets and nothing
  // else; T2 may halve the rings but not gut them.
  const rm = DEADWOOD_TIERS.map((t) => t.ringMul)
  check(rm[0] === 1.0, 'T0 is the full sampling', `ringMul ${rm[0]}`)
  check(rm[1] === 1.0, 'T1 keeps EVERY ring -- it may lose sides only', `ringMul ${rm[1]}`)
  check(rm.every((m, i) => i === 0 || m <= rm[i - 1]), 'ringMul never rises with the tier', rm.join(' >= '))
  check(rm.every((m) => m >= 0.5), 'and no tier keeps under half the rings', rm.join(', '))

  // STUBS SURVIVE EVERY MESH TIER, and this assertion is the reverse of the one
  // it replaces. Dropping them below T0 was cheap and wrong: a stub is the only
  // feature on the whole prop that breaks the silhouette OUTWARD, so it is worth
  // more per triangle at distance than anything else here, not less. What T1
  // gives up is the stub's thickness, not the stub -- see `stubFlat`.
  const sm = DEADWOOD_TIERS.map((t) => t.stubMul)
  check(sm.every((m) => m === 1.0), 'stubs survive every mesh tier', sm.join(', '))
  const sf = DEADWOOD_TIERS.map((t) => t.stubFlat)
  check(sf[0] === false && sf.slice(1).every((f) => f === true),
    'and below T0 each one is a single card rather than a cone', sf.join(', '))
}

// --- cost formula vs. what gets built ---------------------------------------

{
  console.log('\ndeadwoodCost against the built triangle count')

  let worst = ''
  const bad = []
  for (const name of VARIANTS) {
    for (const tier of TIERS) {
      const geo = get(name, tier)
      const u = geo.userData.deadwood
      const cost = deadwoodCost(deadwoodParams(name, 7), tier)
      if (cost.triangles !== u.triangles) bad.push(`${name} T${tier}: cost ${cost.triangles} built ${u.triangles}`)
      if (cost.tier !== u.tier) bad.push(`${name} T${tier}: named ${cost.tier} vs ${u.tier}`)
      // The split matters as much as the total: the bench reports where the
      // budget went, and a barrel/cap/stub split that is right only in sum is a
      // lie about which knob to turn.
      if (cost.barrel !== u.barrelTris || cost.caps !== u.capTris || cost.stubTris !== u.stubTris) {
        bad.push(`${name} T${tier}: split ${cost.barrel}/${cost.caps}/${cost.stubTris} vs ${u.barrelTris}/${u.capTris}/${u.stubTris}`)
      }
      if (tier === 0) worst = `${name} ${u.triangles}`
    }
  }
  check(bad.length === 0, 'every variant at every tier costs exactly what it said it would',
    bad.length === 0 ? `${VARIANTS.length * TIERS.length} builds` : bad.join('; '))

  // And the formula has to be pure arithmetic, not a cache of the last build.
  //
  // A SNAG is the subject, because a log's stub count is a per-seed roll now (see
  // LOG_ROLLS) and two seeds of one log legitimately cost different numbers of
  // triangles. That is not a hole in the claim: the check above builds every
  // variant and compares the formula against the mesh, so what is being ruled out
  // here is the cost reading state it should not, and a snag says it cleanly.
  const a = deadwoodCost(deadwoodParams('stump-3m-oak', 1), 0)
  const b = deadwoodCost(deadwoodParams('stump-3m-oak', 999), 0)
  check(a.triangles === b.triangles, 'and a snag\'s cost does not depend on the seed', `${a.triangles} == ${b.triangles}`)
  // The other half of the same coin: the log's roll has to be VISIBLE to the
  // formula, or the bench's budget table would print one number while the world
  // drew another.
  const rolled = new Set()
  for (let s = 1; s <= 24; s++) rolled.add(deadwoodCost(deadwoodParams('log-4m-oak', s), 0).triangles)
  check(rolled.size > 1, 'while a log\'s stub roll moves it',
    `${rolled.size} triangle counts over 24 seeds: ${[...rolled].sort((x, y) => x - y).join(', ')}`)
  void worst
}

// --- the §5 budget -----------------------------------------------------------

{
  console.log(`\nDESIGN.md §5: dead wood files under bush, at ${BUDGET_TRIS.join(' / ')}`)

  for (const tier of TIERS) {
    const over = []
    let max = 0
    for (const name of VARIANTS) {
      const n = get(name, tier).userData.deadwood.triangles
      max = Math.max(max, n)
      if (n > BUDGET_TRIS[tier]) over.push(`${name} ${n}`)
    }
    check(over.length === 0, `T${tier} fits ${BUDGET_TRIS[tier]} triangles`,
      over.length === 0 ? `worst ${max}` : `over: ${over.join(', ')}`)
  }
}

// --- bedding -----------------------------------------------------------------

{
  console.log('\nsitting on the ground')

  // THE RULE IS ABOUT THE TRUNK, and the split is what this block is really
  // checking. A branch stub is allowed to pass through y = 0 -- a branch under a
  // fallen trunk is in the soil -- so a min taken over every vertex would say
  // nothing about whether the piece is bedded. What must hold is that the TRUNK
  // touches the plane and does not dip through it, on every variant and at every
  // tier, and that is what makes a log rest along its belly rather than on the
  // two stubs that happen to hang lowest. `trunkVertices` is where the generator
  // says the barrel and its end faces stop.
  const hover = []
  const buried = []
  let deepestStub = 0
  for (const name of VARIANTS) {
    for (const tier of TIERS) {
      const geo = get(name, tier)
      const pos = arr(geo, 'position')
      const trunk = geo.userData.deadwood.trunkVertices * 3
      let min = Infinity
      for (let i = 1; i < trunk; i += 3) min = Math.min(min, pos[i])
      for (let i = trunk + 1; i < pos.length; i += 3) deepestStub = Math.min(deepestStub, pos[i])
      if (min > 1e-5) hover.push(`${name} T${tier} +${min.toFixed(4)}`)
      if (min < -1e-5) buried.push(`${name} T${tier} ${min.toFixed(4)}`)
    }
  }
  check(hover.length === 0, 'no TRUNK hovers -- every piece rests on y = 0',
    hover.length === 0 ? `${VARIANTS.length * TIERS.length} builds` : hover.join(', '))
  check(buried.length === 0, 'and no trunk hangs below it', buried.length === 0 ? 'min y == 0 on the barrel' : buried.join(', '))
  // Evidence rather than a threshold, and it is the number that says the split is
  // doing something: if no stub ever went under, the trunk-only rule would be
  // indistinguishable from the old all-vertices one and this block would be
  // passing for the wrong reason.
  check(deepestStub < -1e-3, 'and a stub is free to pass into the soil',
    `deepest stub ${(deepestStub * 100).toFixed(1)} cm under the plane`)

  // A log lies down and a snag stands up, and the difference is not cosmetic:
  // material.js's moss height cue measures from the instance root, so a piece
  // that is standing when it should be lying is clean where it should be green.
  const lying = []
  for (const name of VARIANTS) {
    const u = get(name, 0).userData.deadwood
    const flat = u.measured.height < u.measured.span * 0.5
    if (u.kind === 'log' && !flat) lying.push(`${name} stands: h ${u.measured.height.toFixed(2)} of ${u.measured.span.toFixed(2)}`)
    if (u.kind === 'snag' && flat) lying.push(`${name} lies: h ${u.measured.height.toFixed(2)} of ${u.measured.span.toFixed(2)}`)
  }
  check(lying.length === 0, 'logs lie down and snags stand up',
    lying.length === 0 ? 'by measured height against spine length' : lying.join('; '))
}

// --- the attribute layout ----------------------------------------------------

{
  console.log('\nthe attribute layout BatchedMesh will lock to')

  const WANT = ['position', 'normal', 'uvProj', 'texLayer']
  const wrong = []
  const badIndex = []
  for (const name of VARIANTS) {
    for (const tier of TIERS) {
      const geo = get(name, tier)
      const got = Object.keys(geo.attributes).sort()
      if (got.join(',') !== [...WANT].sort().join(',')) wrong.push(`${name} T${tier}: ${got.join(',')}`)

      const idx = geo.getIndex()
      const n = geo.getAttribute('position').count
      if (!idx) badIndex.push(`${name} T${tier}: no index`)
      else if (idx.count !== n) badIndex.push(`${name} T${tier}: index ${idx.count} vs ${n} vertices`)
      else {
        for (let i = 0; i < idx.count; i++) {
          if (idx.array[i] !== i) { badIndex.push(`${name} T${tier}: index[${i}] = ${idx.array[i]}`); break }
        }
      }
    }
  }
  check(wrong.length === 0, `exactly ${WANT.join(' / ')} and nothing else`,
    wrong.length === 0 ? WANT.join(',') : wrong.join('; '))
  check(badIndex.length === 0, 'and an identity index over a non-indexed mesh',
    badIndex.length === 0 ? 'index[i] == i' : badIndex.join('; '))

  // Vertex counts have to be a whole number of triangles at three vertices each,
  // or the identity index above is walking off the end of somebody's face.
  const ragged = []
  for (const name of VARIANTS) {
    for (const tier of TIERS) {
      const geo = get(name, tier)
      const u = geo.userData.deadwood
      const n = geo.getAttribute('position').count
      if (n !== u.triangles * 3) ragged.push(`${name} T${tier}: ${n} verts for ${u.triangles} tris`)
    }
  }
  check(ragged.length === 0, 'and three vertices for every triangle', ragged.length === 0 ? 'no shared vertices' : ragged.join('; '))
}

// --- numbers that are actually numbers ---------------------------------------

{
  console.log('\nfinite geometry')

  const nan = []
  const stubby = []
  for (const name of VARIANTS) {
    for (const tier of TIERS) {
      const geo = get(name, tier)
      for (const attr of ['position', 'normal', 'uvProj', 'texLayer']) {
        const a = arr(geo, attr)
        for (let i = 0; i < a.length; i++) {
          if (!Number.isFinite(a[i])) { nan.push(`${name} T${tier} ${attr}[${i}] = ${a[i]}`); break }
        }
      }
      const nrm = arr(geo, 'normal')
      for (let i = 0; i < nrm.length; i += 3) {
        const len = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2])
        if (Math.abs(len - 1) > 1e-3) { stubby.push(`${name} T${tier} |n| = ${len.toFixed(4)}`); break }
      }
    }
  }
  check(nan.length === 0, 'no NaN or Infinity anywhere in any attribute',
    nan.length === 0 ? `${VARIANTS.length * TIERS.length} builds x 4 attributes` : nan.join('; '))
  check(stubby.length === 0, 'and every normal is unit length', stubby.length === 0 ? '|n| == 1' : stubby.join('; '))
}

// --- winding ----------------------------------------------------------------

{
  console.log('\nwinding, against the normals it was authored beside')

  // EXCEPT ON THE RIBBON THE PIECE IS LYING ON. buildDeadwood beds a piece by
  // clamping every trunk vertex below the ground to y = 0, and it does that
  // AFTER emitTri has measured each face and blended its normals (deadwood.js
  // says so where MAX_LEAN is applied). So a face that straddled the plane comes
  // out with two corners dragged up onto it and a third left below: the triangle
  // is folded over, its geometric normal no longer resembles the shell normal it
  // was authored beside, and the dot goes negative. That is the clamp's doing,
  // not a winding error -- the same faces are wound correctly before it runs.
  //
  // A clamped vertex is the only way a coordinate lands on EXACTLY 0, so that is
  // the test, and the count of what it skips is printed rather than swallowed.
  // The skipped set is the buried belly and the roots; the barrel above the soil,
  // both end caps and every stub are still judged, so a real flip -- which turns
  // whole rings at a time -- still has nowhere to hide.
  const flipped = []
  let judged = 0
  let bedded = 0
  for (const name of VARIANTS) {
    for (const tier of TIERS) {
      const geo = get(name, tier)
      const p = arr(geo, 'position')
      const n = arr(geo, 'normal')
      let bad = 0
      for (let f = 0; f < p.length; f += 9) {
        if (p[f + 1] === 0 || p[f + 4] === 0 || p[f + 7] === 0) { bedded++; continue }
        judged++
        const ax = p[f + 3] - p[f], ay = p[f + 4] - p[f + 1], az = p[f + 5] - p[f + 2]
        const bx = p[f + 6] - p[f], by = p[f + 7] - p[f + 1], bz = p[f + 8] - p[f + 2]
        const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx
        // Against the average of the three stored normals: on a smoothed face
        // the stored normals lean away from the face, but never past ninety
        // degrees -- past that the face is inside out.
        const mx = (n[f] + n[f + 3] + n[f + 6]) / 3
        const my = (n[f + 1] + n[f + 4] + n[f + 7]) / 3
        const mz = (n[f + 2] + n[f + 5] + n[f + 8]) / 3
        if (cx * mx + cy * my + cz * mz <= 0) bad++
      }
      if (bad > 0) flipped.push(`${name} T${tier}: ${bad} faces`)
    }
  }
  const pct = (bedded / (judged + bedded) * 100).toFixed(0)
  check(flipped.length === 0, 'every face winds the way its normals point',
    flipped.length === 0
      ? `no inside-out triangles in ${judged} faces (${bedded}, ${pct}%, sit on the ground clamp and are not judged)`
      : flipped.join('; '))

  // AND THE SAME QUESTION ASKED SOMEWHERE THE ANSWER CANNOT BE A TAUTOLOGY.
  //
  // The test above is blind on exactly one kind of face. A cap is emitted flat
  // (smooth = 0), which makes each stored vertex normal a COPY of the face
  // normal, so the dot product is 1 whichever way the triangle is wound. Both
  // caps were in fact wound inside out -- the top of every snag was a backface,
  // which is what "the top face is just black" looks like -- and the assertion
  // above stayed green through all of it, comparing the value to itself.
  //
  // So the caps are asked a question with an outside answer: which way do they
  // point in the WORLD. On a snag the spine runs up +Y and no rotation is
  // applied, so the top cap must have a positive Y and the butt cap a negative
  // one, whatever `cup` does to the middle of the fan -- a bored hollow is a
  // funnel whose walls still face up, tilted inward by atan(depth/radius) and
  // never past horizontal. Logs are not sampled here, and do not need to be:
  // they are the same fan under a rigid rotation, which cannot turn a face over.
  const facing = []
  for (const name of VARIANTS) {
    if (get(name, 0).userData.deadwood.kind !== 'snag') continue
    for (const tier of TIERS) {
      const geo = get(name, tier)
      const p = arr(geo, 'position')
      // The cap block's extent comes from the cost model rather than from
      // guessing at the geometry: barrel first, then the two fans, then stubs.
      const cost = deadwoodCost(deadwoodParams(name, 7), tier)
      const half = cost.caps / 2
      for (let i = 0; i < cost.caps; i++) {
        const f = (cost.barrel + i) * 9
        const ax = p[f + 3] - p[f], ay = p[f + 4] - p[f + 1], az = p[f + 5] - p[f + 2]
        const bx = p[f + 6] - p[f], by = p[f + 7] - p[f + 1], bz = p[f + 8] - p[f + 2]
        const ny = az * bx - ax * bz
        // buildCap(1) runs first, so the first half is the top.
        const want = i < half ? 1 : -1
        if (ny * want <= 0) facing.push(`${name} T${tier} ${i < half ? 'top' : 'butt'} cap face ${i}`)
      }
    }
  }
  check(facing.length === 0, 'and a snag\'s end caps face out of the snag, not into it',
    facing.length === 0 ? 'top cap up, butt cap down, at every tier' : `${facing.length} inverted: ${facing.slice(0, 4).join('; ')}`)
}

// --- the LOD ladder is one shape ---------------------------------------------

{
  console.log('\nthe tiers are the same swept surface, sampled coarser')

  // `span` and `buttDiameter` come straight off the parameters rather than off
  // the sampling, so if the tiers ever disagree about them the coarse tier is
  // not asking the same shape function -- which is the whole purity claim.
  const drift = []
  for (const name of VARIANTS) {
    const base = get(name, 0).userData.deadwood.measured
    for (const tier of TIERS.slice(1)) {
      const m = get(name, tier).userData.deadwood.measured
      if (Math.abs(m.span - base.span) > 1e-6) drift.push(`${name} T${tier} span ${m.span} vs ${base.span}`)
      if (Math.abs(m.buttDiameter - base.buttDiameter) > 1e-6) drift.push(`${name} T${tier} butt ${m.buttDiameter} vs ${base.buttDiameter}`)
    }
  }
  check(drift.length === 0, 'every tier agrees on spine length and butt diameter',
    drift.length === 0 ? 'exactly, to the float' : drift.join('; '))

  // And the measured extent has to survive. A coarse tier is an inscribed
  // polygon so it is ALWAYS smaller, but the two kinds of dimension lose their
  // size for completely different reasons and are worth holding to completely
  // different standards.
  //
  //   THE LONG AXIS is how far the piece reaches along its own spine -- the
  //   height of a snag, the length of a log. Sides do not touch it; it is carried
  //   by the ring count and by nothing else, so a coarse tier has no honest
  //   reason to lose any of it. Held at 0.90, which is loose only because a
  //   jagged break ring (a stump at jagCount 7) samples fewer teeth on 3 sides
  //   and so genuinely misses its own tallest spike, at 93%.
  //
  //   THE TWO CROSS AXES are the cross-section, and there a coarse tier is a
  //   triangle inscribed in what T0 drew as an octagon. That loses about a
  //   quarter by construction -- the worst orientation of a 3-gon inscribes at
  //   cos(60 deg) = 50% of the circle it is cut from -- and today's spread runs
  //   68% to 94%. So 0.62 is a REGRESSION FLOOR, not a quality bound: it sits
  //   between the measured worst case and the 56% that the straightened-spine
  //   bug produced, and it is deliberately not tightened towards 68%, because a
  //   variant whose lobes happen to phase away from a T2 vertex angle would fail
  //   a tighter one while being perfectly correct. The detail line prints the
  //   tightest margin so this drifting can be watched rather than discovered.
  const LONG_FLOOR = 0.9
  const CROSS_FLOOR = 0.62

  // The ceilings are not one number either, and for the mirror image of the
  // reason the floors are not. Along the SPINE both tiers sample the same two
  // ends, so a coarse tier that reaches FURTHER is a bug and 1.02 is slack for
  // the float; that is the old bound and it stays.
  //
  // ACROSS the spine a coarse tier is legitimately allowed to be wider. Neither
  // tier draws the swept surface -- both inscribe a polygon in it -- and T0's
  // octagon already gives away up to 1 - cos(pi/8) = 7.6% on its worst axis. A
  // triangle whose three angles happen to land on fatter lobes than any of the
  // octagon's eight can therefore out-measure it without either being wrong, up
  // to 1/cos(pi/8) = 1.082. So the cross ceiling is the octagon's own inscription
  // loss plus float slack, NOT a number fitted to today's build: the widest log runs
  // 104% and would have to reach 109% to mean anything had actually grown.
  const LONG_CEIL = 1.02
  const CROSS_CEIL = 1.09
  const shrunk = []
  let tightLong = Infinity, tightLongAt = ''
  let tightCross = Infinity, tightCrossAt = ''
  let wideCross = 0, wideCrossAt = ''
  for (const name of VARIANTS) {
    const base = get(name, 0).userData.deadwood.measured
    // Which axis is the spine's is a property of the KIND, not of which box
    // dimension happens to be biggest: a snag's spine is up however squat it is,
    // and `stump` is a snag that is two and a half times wider than it is tall.
    // A log's spine is along the ground, and `roll` and `pitch` decide which of
    // the two horizontal axes carries it.
    const axes = ['width', 'height', 'depth']
    const kind = get(name, 0).userData.deadwood.kind
    const longAxis = kind === 'snag' ? 'height' : (base.depth >= base.width ? 'depth' : 'width')
    for (const tier of TIERS.slice(1)) {
      const m = get(name, tier).userData.deadwood.measured
      for (const axis of axes) {
        const ratio = m[axis] / base[axis]
        const isLong = axis === longAxis
        const floor = isLong ? LONG_FLOOR : CROSS_FLOOR
        if (isLong && ratio < tightLong) { tightLong = ratio; tightLongAt = `${name} T${tier}` }
        if (!isLong && ratio < tightCross) { tightCross = ratio; tightCrossAt = `${name} T${tier} ${axis}` }
        if (!isLong && ratio > wideCross) { wideCross = ratio; wideCrossAt = `${name} T${tier} ${axis}` }
        if (ratio < floor) shrunk.push(`${name} T${tier} ${axis} ${(ratio * 100).toFixed(0)}% (${isLong ? 'spine' : 'cross'})`)
        const ceil = isLong ? LONG_CEIL : CROSS_CEIL
        if (ratio > ceil) shrunk.push(`${name} T${tier} ${axis} ${(ratio * 100).toFixed(0)}% -- coarse tier is BIGGER (${isLong ? 'spine' : 'cross'})`)
      }
    }
  }
  const pct = (x) => `${(x * 100).toFixed(0)}%`
  check(shrunk.length === 0, 'the spine keeps its reach and the cross-section keeps its wander',
    shrunk.length === 0
      ? `spine >= ${pct(LONG_FLOOR)}, tightest ${pct(tightLong)} at ${tightLongAt}; cross ${pct(CROSS_FLOOR)}..${pct(CROSS_CEIL)}, tightest ${pct(tightCross)} at ${tightCrossAt}, widest ${pct(wideCross)} at ${wideCrossAt}`
      : shrunk.join('; '))
}

// --- determinism -------------------------------------------------------------

{
  console.log('\nthe seed is the whole state')

  const same = (a, b) => {
    const x = arr(a, 'position'), y = arr(b, 'position')
    if (x.length !== y.length) return false
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false
    return true
  }
  const p = deadwoodParams('log-4m-oak', 42)
  check(same(buildDeadwood(p), buildDeadwood(p)), 'the same parameters build the same log, to the float')
  check(!same(buildDeadwood(p), buildDeadwood({ ...p, seed: 43 })),
    'and a different seed builds a different one', 'not a constant wearing a seed')

  // The two named builders are the only thing distinguishing a snag from a log
  // for a caller, so they have to actually override kind rather than pass it on.
  check(buildSnag({ seed: 3 }).userData.deadwood.kind === 'snag', 'buildSnag builds a snag')
  check(buildLog({ seed: 3 }).userData.deadwood.kind === 'log', 'buildLog builds a log')
  check(buildLog({ seed: 3, kind: 'snag' }).userData.deadwood.kind === 'log',
    'and buildLog wins over a kind passed in beside it', 'the builder IS the kind')
}

// --- the layers, and whether the weather can find them -----------------------

{
  console.log('\ntexture layers')

  const used = new Set()
  const outOfRange = []
  const fractional = []
  for (const name of VARIANTS) {
    for (const tier of TIERS) {
      const geo = get(name, tier)
      const u = geo.userData.deadwood
      const want = new Set([u.barkLayer, u.woodLayer])
      for (const v of arr(geo, 'texLayer')) {
        used.add(v)
        if (!Number.isInteger(v)) fractional.push(`${name} T${tier}: ${v}`)
        if (!want.has(v)) outOfRange.push(`${name} T${tier}: layer ${v} is neither bark ${u.barkLayer} nor wood ${u.woodLayer}`)
      }
    }
  }
  check(fractional.length === 0, 'texLayer is a whole slice index, never an interpolation',
    fractional.length === 0 ? `${used.size} distinct layers used` : fractional.slice(0, 3).join('; '))
  check(outOfRange.length === 0, 'and every face wears its own piece\'s bark or heartwood',
    outOfRange.length === 0 ? [...used].sort((a, b) => a - b).join(', ') : outOfRange.slice(0, 3).join('; '))

  const over = [...used].filter((v) => !(v < LAYER_COUNT))
  check(over.length === 0, `and every layer is inside LAYER_COUNT`,
    over.length === 0 ? `< ${LAYER_COUNT}` : over.join(', '))

  // The gate that catches the silent one. Moss and snow are chosen in
  // src/material.js by layer index, so a layer nobody listed simply never
  // weathers -- no error, ever, at any distance.
  const noMoss = [...used].filter((v) => !MOSS_LAYERS.includes(v))
  const noSnow = [...used].filter((v) => !SNOW_WOOD_LAYERS.includes(v))
  check(noMoss.length === 0, 'every layer dead wood uses can grow moss (MOSS_LAYERS)',
    noMoss.length === 0 ? `${MOSS_LAYERS.length} mossy layers` : `unlisted: ${noMoss.join(', ')}`)
  check(noSnow.length === 0, 'and can catch snow (SNOW_WOOD_LAYERS)',
    noSnow.length === 0 ? `${SNOW_WOOD_LAYERS.length} snowy wood layers` : `unlisted: ${noSnow.join(', ')}`)

  check(DEADWOOD_DEFAULTS.barkLayer === LAYER.BARK && DEADWOOD_DEFAULTS.woodLayer === LAYER.TIMBER_BEAM,
    'and the defaults reuse the living trees\' bark and the buildings\' timber',
    `bark ${DEADWOOD_DEFAULTS.barkLayer}, wood ${DEADWOOD_DEFAULTS.woodLayer} -- zero new texture layers`)
}

// --- the UV ------------------------------------------------------------------

{
  console.log('\nthe projected UV')

  const bad = []
  for (const name of VARIANTS) {
    for (const tier of TIERS) {
      const geo = get(name, tier)
      const u = geo.userData.deadwood
      if (!(u.uRepeat > 0)) bad.push(`${name} T${tier}: uRepeat ${u.uRepeat}`)
      if (!(u.texMetres > 0)) bad.push(`${name} T${tier}: texMetres ${u.texMetres}`)
      // Bark is a tiling texture, so the UV is free to leave [0,1] -- what it
      // cannot do is run away. A hundred repeats over a 8 m log is a moire.
      const uv = arr(geo, 'uvProj')
      let max = 0
      for (let i = 0; i < uv.length; i++) max = Math.max(max, Math.abs(uv[i]))
      if (max > 64) bad.push(`${name} T${tier}: |uv| reaches ${max.toFixed(1)}`)
    }
  }
  check(bad.length === 0, 'tiles at a sane rate and repeats a sane number of times',
    bad.length === 0 ? 'uRepeat > 0, |uv| <= 64' : bad.join('; '))

  const fractionBad = []
  for (const name of VARIANTS) {
    const f = get(name, 0).userData.deadwood.barkFraction
    if (!(f >= 0 && f <= 1)) fractionBad.push(`${name}: ${f}`)
  }
  check(fractionBad.length === 0, 'and the reported bark fraction is a fraction',
    fractionBad.length === 0 ? 'in [0,1]' : fractionBad.join('; '))
}

// --- the bench's reads against the shader's frozen constants -----------------
//
// This one is here because it already happened. src/material.js's MOSS object
// lost `edge` when moss went from a hard cut to a blend, and /gen-deadwood went
// on reading `MOSS.edge` -- which is not an error in JS, it is `undefined`, and
// it did not become an error until `.toFixed(2)` was called on it in the browser.
// Nothing caught it: check-shaders validates the GLSL, the gates above validate
// the geometry, and the bench's read of a frozen JS object sits between the two.
//
// It is the session's own finding turned on itself. Every gate that failed today
// stayed green while the thing underneath it changed, because it re-implemented
// its subject instead of interrogating it -- and then I froze two objects, said
// so, and shipped a page that read a property one of them no longer had. So this
// interrogates: it scrapes the property names the bench actually reads out of the
// bench's own source and asks the real objects whether they have them.
{
  console.log('\nthe bench reads properties that exist')

  const bench = fs.readFileSync(new URL('../src/gen-deadwood-main.js', import.meta.url), 'utf8')
  const OBJECTS = { MOSS, SNOW_ROCK }
  const missing = []
  let read = 0
  for (const [name, obj] of Object.entries(OBJECTS)) {
    // `\b` before the name so MOSS_LAYERS and friends are not mistaken for it.
    for (const m of bench.matchAll(new RegExp(`\\b${name}\\.([A-Za-z_$][\\w$]*)`, 'g'))) {
      read++
      if (!(m[1] in obj)) missing.push(`${name}.${m[1]}`)
    }
  }
  check(read > 0, 'found the reads to check at all', `${read} property reads in gen-deadwood-main.js`)
  check(missing.length === 0, 'every shader constant the bench prints is still exported',
    missing.length === 0 ? `${Object.keys(OBJECTS).join(' + ')}, all defined`
      : `undefined: ${[...new Set(missing)].join(', ')}`)
}

// --- the procedural bank ----------------------------------------------------
//
// What buildDeadwoodBank hands the /gen-deadwood bench, in the shape a scatter
// indexes, and the three things about it that a scatter cannot survive being
// wrong.
//
//   THE TIERS GO OUT OF STEP. A scatter indexes `tierIds[tier][variant]`, so a
//   tier that came back a different length than its neighbours reads off the end
//   of one array and hands the arena an undefined geometry id -- or worse,
//   silently draws variant 12 where variant 30 was asked for.
//
//   THE MEASUREMENTS GO MISSING. `long`, `height` and `radius` are hung on the
//   variant records by buildDeadwoodBank from the geometry it just built, and a
//   scatter seats every piece with them. An undefined there is a NaN in a
//   matrix, which does not throw: the instance simply never appears.
//
//   THE CARD IS SMALLER THAN THE MESH IT REPLACES. A card framed tighter than
//   the piece it stands in for makes the log visibly shrink as the player backs
//   away from it.
{
  console.log('\nthe procedural bank is built in the shape a scatter indexes')

  const bank = buildDeadwoodBank({ billboard: true })
  const want = DEADWOOD_NAMES.length * DEADWOOD_SEEDS
  const lens = bank.tiers.map((t) => t.geometries.length)
  check(bank.tiers.length === 3, 'three tiers: mesh, coarse mesh, billboard', `${bank.tiers.length} tiers`)
  check(lens.every((n) => n === want) && bank.variants.length === want,
    'every tier carries one geometry per variant slot',
    `${want} slots (${DEADWOOD_NAMES.length} names x ${DEADWOOD_SEEDS} seeds), tiers ${lens.join('/')}`)

  const cardTris = bank.tiers[2].triangles
  check(cardTris.every((n) => n === 2), 'and the billboard tier is one quad each',
    `${cardTris[0]} tris`)

  const unmeasured = bank.variants
    .filter((v) => !(v.long > 0) || !(v.height > 0) || !(v.radius > 0))
    .map((v) => v.name)
  check(unmeasured.length === 0, 'every variant carries the extents the scatter seats it by',
    unmeasured.length === 0 ? 'long, height and radius all positive and finite'
      : `missing on: ${[...new Set(unmeasured)].join(', ')}`)

  // The quad against the piece, through the same impostorCardExtents the bake
  // frames with -- so this is the SWAP being checked, not the arithmetic.
  const tight = []
  bank.tiers[2].geometries.forEach((g, i) => {
    const v = bank.variants[i]
    const ext = impostorCardExtents({ width: v.long, height: v.height })
    const pos = g.attributes.position.array
    let w = 0
    let h = 0
    // HORIZONTAL DISTANCE FROM THE AXIS, not the X extent: a log's card is fixed
    // and turned to the azimuth it was photographed at, so its width lies along
    // Z and reading X alone would measure it as nothing at all.
    for (let k = 0; k < pos.length; k += 3) {
      w = Math.max(w, Math.hypot(pos[k], pos[k + 2]) * 2)
      h = Math.max(h, pos[k + 1])
    }
    // A hair of tolerance for the float round-trip through the attribute array.
    if (w < v.long - 1e-3 || h < v.height - 1e-3) {
      tight.push(`${v.name}: card ${w.toFixed(2)}x${h.toFixed(2)} < mesh ${v.long.toFixed(2)}x${v.height.toFixed(2)}`)
    }
    if (w > ext.width + 1e-3 || h > ext.height + 1e-3) {
      tight.push(`${v.name}: card ${w.toFixed(2)}x${h.toFixed(2)} overshoots the frame`)
    }
  })
  check(tight.length === 0, 'and each billboard covers the piece it stands in for',
    tight.length === 0 ? 'card >= mesh extents, and within the baked frame' : tight.join('; '))

  // A LOG'S CARD DOES NOT SPIN AND A SNAG'S DOES, which is the fix for the log
  // that changed heading every time the LOD swapped. Three things have to agree
  // or the tier is wrong in a way nothing else here would catch:
  //
  //   THE MARKER. material.js spins a card iff `normal.y > CARD_UP_MARK`, so the
  //   log's normal has to be horizontal and the snag's vertical. This is the
  //   whole of the behaviour and it is one number.
  //
  //   THE AIM. A fixed card is only right if it lies in the plane the camera was
  //   at when the picture was taken -- bakeImpostor stands at (sin a, 0, cos a),
  //   so the normal must point THERE. Checked against cardAzimuth, which is also
  //   what the bake reads, so the two cannot be set apart by hand.
  //
  //   THE SPAN. The log is built lying down its own +Z, so a card carrying its
  //   length has to span Z and not X. Measured as the quad's actual extent.
  const spin = []
  bank.tiers[2].geometries.forEach((g, i) => {
    const v = bank.variants[i]
    const log = v.kind === 'log'
    const n = g.attributes.normal.array
    const pos = g.attributes.position.array
    const az = log ? cardAzimuth(v.kind) : 0
    const wantN = log ? [Math.sin(az), 0, Math.cos(az)] : [0, 1, 0]
    for (let k = 0; k < n.length; k += 3) {
      if (Math.hypot(n[k] - wantN[0], n[k + 1] - wantN[1], n[k + 2] - wantN[2]) > 1e-6) {
        spin.push(`${v.name}: normal ${[n[k], n[k + 1], n[k + 2]].map((q) => q.toFixed(2))} not ${wantN}`)
        break
      }
    }
    if (g.userData.impostor.upNormal !== !log) spin.push(`${v.name}: upNormal ${g.userData.impostor.upNormal}`)
    if (g.userData.impostor.azimuth !== az) spin.push(`${v.name}: baked at ${az}, quad at ${g.userData.impostor.azimuth}`)
    let ax = 0
    let azx = 0
    for (let k = 0; k < pos.length; k += 3) {
      ax = Math.max(ax, Math.abs(pos[k]))
      azx = Math.max(azx, Math.abs(pos[k + 2]))
    }
    // The long axis is Z for a log and X for a snag, and the other one is flat.
    if (log ? !(azx > 0.1 && ax < 1e-6) : !(ax > 0.1 && azx < 1e-6)) {
      spin.push(`${v.name}: spans x=${ax.toFixed(2)} z=${azx.toFixed(2)}`)
    }
  })
  check(spin.length === 0, 'the log\'s card is fixed and aimed at its own bake angle, the snag\'s spins',
    spin.length === 0 ? `logs face ${(cardAzimuth('log') * 180 / Math.PI).toFixed(0)} degrees and span Z; snags carry the up marker`
      : spin.slice(0, 4).join('; '))

  // The bake and the quad read the SAME function for the angle. Source, because
  // the failure this rules out is somebody re-typing the quarter turn at one of
  // the two sites: the two would still each be self-consistent and every number
  // above would still pass, with the card showing a log end-on.
  const bankSrc = fs.readFileSync(new URL('../src/props/deadwood-bank.js', import.meta.url), 'utf8')
  check(
    /azimuth: cardAzimuth\(kind\)/.test(bankSrc) && /azimuth: spun \? 0 : cardAzimuth\(v\.kind\)/.test(bankSrc),
    'and the photograph and the quad take their angle from one place',
    'cardAzimuth is read by both cardSubject and the card build')

  const imp = deadwoodImpostorLayers()
  check(new Set(imp).size === imp.length && imp.every((l) => l >= 0 && l < LAYER_COUNT),
    'the impostor layers are distinct and inside the atlas', `${imp.join(', ')} of ${LAYER_COUNT}`)
  // And the per-kind lookup lands in the same two slots the variants carry. The
  // bench bakes through deadwoodImpostorLayer (gen-deadwood-main.js) into what it
  // believes is the world's slot, so a kind that resolved to the wrong layer
  // would photograph a log over the snag's card and nothing on this page would
  // say so -- the bench would look right, having overwritten the evidence.
  const wrongSlot = bank.variants.filter((v) => deadwoodImpostorLayer(v.kind) !== v.impostorLayer)
  check(wrongSlot.length === 0, 'and one kind\'s card is in one layer, whoever asks',
    wrongSlot.length === 0 ? `snag ${deadwoodImpostorLayer('snag')}, log ${deadwoodImpostorLayer('log')}, over ${bank.variants.length} slots`
      : `${wrongSlot.length} disagree, first ${wrongSlot[0].name}`)
  // A billboard's vertex normal says nothing about the surface it is a picture
  // of -- vertical on the snag, horizontal on the log -- so it must take its
  // snow as a coverage fraction off the card list rather than off the
  // normal-dependent hard-surface recipe, which reads that normal and would
  // paint the snag's whole card white and the log's not at all. Same reason
  // the tree impostors are on this list. Not on MOSS_LAYERS, also like the
  // trees: a 20 m card is not the place to resolve a moss patch.
  const offCard = imp.filter((l) => !SNOW_CARD_LAYERS.includes(l))
  check(offCard.length === 0, 'and both take their snow as a flat card',
    offCard.length === 0 ? 'in SNOW_CARD_LAYERS' : `missing: ${offCard.join(', ')}`)

  for (const t of bank.tiers) for (const g of t.geometries) g.dispose()

  check(DEADWOOD_LOD_AT.length === DEADWOOD_TIERS.length &&
      DEADWOOD_LOD_AT.every((k, i) => k > 0 && (i === 0 || k > DEADWOOD_LOD_AT[i - 1])),
    'the bench\'s LOD thresholds ascend and there is one per mesh tier',
    `${DEADWOOD_LOD_AT.join(' / ')} m per metre for ${DEADWOOD_TIERS.map((t) => t.name).join('/')} + card`)
  check(DEADWOOD_CULL > 0, 'and the cull is an absolute distance', `${DEADWOOD_CULL} m`)
}

// --- the shipped bank -------------------------------------------------------
//
// What the world's scatter actually draws: the generated stump and log off
// public/gen-props/, read in node exactly as loadGenProp frames them, through
// the same deadwoodBankFrom the browser uses. Same three hazards as above, on
// the files that ship rather than on a generator -- and the ladder is four
// decimated tiers plus a card now, not the bench's three: the stump's one
// spun quad, the log's length on two quads crossed about its core.
/** The shipped bank, fresh: the scatter takes its geometries by reference and disposes them. */
const shippedBank = () => deadwoodBankFrom({
  stump: readShippedLadder('stump-rotting'),
  log: readShippedLadder('log-fallen', { longAxisZ: true }),
})
{
  console.log('\nthe shipped bank is built for the scatter that indexes it')

  const bank = shippedBank()
  const lens = bank.tiers.map((t) => t.geometries.length)
  check(bank.tiers.length === PROP_MESH_TIERS.length && RUNGS === bank.tiers.length + 1 && PROP_MESH_TIERS[0] === 0,
    'the pick, the drawn decimated tier and the card, one rung each',
    `shipped tiers ${PROP_MESH_TIERS.join('/')} of ${GEN_PROP_LODS + 1} and the card: ${bank.tiers.length} mesh tiers, ${RUNGS} rungs`)
  check(lens.every((n) => n === 2) && bank.variants.length === 2,
    'every tier carries one geometry per variant slot', `stump + log, tiers ${lens.join('/')}`)
  const tris = bank.tiers.map((t) => t.geometries.map((g) => g.index.count / 3))
  const descending = bank.variants.every((_v, i) =>
    tris.slice(0, -1).every((t, k) => k === 0 || t[i] < tris[k - 1][i]))
  check(descending, 'and each mesh tier is coarser than the one before it',
    bank.variants.map((v, i) => `${v.name} ${tris.slice(0, -1).map((t) => t[i]).join('/')}`).join(', '))

  const unmeasured = bank.variants.filter((v) =>
    !(v.long > 0 && v.height > 0 && v.radius > 0 && v.lodSize > 0))
  check(unmeasured.length === 0, 'every variant carries the metres the scatter seats it by',
    unmeasured.length === 0
      ? bank.variants.map((v) => `${v.name} ${v.long.toFixed(2)} long, ${v.height.toFixed(2)} high, r ${v.radius.toFixed(2)}`).join('; ')
      : unmeasured.map((v) => v.name).join(', '))
  const kinds = bank.variants.map((v) => v.kind)
  check(kinds.includes('snag') && kinds.includes('log'), 'one stands and one lies', kinds.join(', '))
  // The log is loaded with its long axis turned onto Z, which is the axis
  // `_seat` pitches it along; a log measured longer across than along would be
  // seated on its width and hang its ends over the hill.
  const log = bank.variants[kinds.indexOf('log')]
  check(log.long > 2 * log.radius, 'and the log lies along its own Z',
    `${log.long.toFixed(2)} long against ${(2 * log.radius).toFixed(2)} wide`)

  // The card's picture must cover the piece it stands in for at the swap: the stump's spun card its widest side, the log's axial card its length and height.
  const tooSmall = []
  const shape = []
  bank.variants.forEach((v, i) => {
    const c = bank.cards[i]
    const pb = bank.bounds[i]
    const wide = 2 * c.hw
    if (wide < Math.max(pb.width, pb.long) - 1e-3 || 2 * c.hh < pb.height - 1e-3) {
      tooSmall.push(`${v.name}: card ${wide.toFixed(2)} x ${(2 * c.hh).toFixed(2)} for a piece ${Math.max(pb.width, pb.long).toFixed(2)} x ${pb.height.toFixed(2)}`)
    }
    if (c.kind !== (v.kind === 'log' ? 'axial' : 'spun')) shape.push(`${v.name}: ${c.kind}`)
  })
  check(tooSmall.length === 0, 'and the card is at least as big as the piece it replaces',
    tooSmall.length === 0 ? 'both cards cover their pick' : tooSmall.join('; '))
  check(shape.length === 0, 'the stump\'s card is spun and the log\'s is turned about its own length',
    shape.length === 0 ? 'stump spun, log axial' : shape.join('; '))
  for (const t of bank.tiers) for (const g of t.geometries) g.dispose()

  // THE ARTEFACT THE RELATIVE LADDER EXISTS TO CLOSE, stated as an inequality
  // that holds for every size at once. Distance is measured from the instance
  // ORIGIN, which sits at the middle of the piece, so the closest a player can
  // get to a piece of ladder size L while still being outside it is L/2 -- at
  // its tip. Under a FLAT ladder that number grew with the piece and the
  // threshold did not, which is how a player touching a 20 m log's end was
  // looking at T1. Per metre, the tip is at 0.5 whatever the size is, so one
  // comparison against the first rung settles it for the whole bank.
  check(propReach(1, 0) > 0.5,
    'and a piece is on its finest mesh when the player is touching its tip',
    `T0 holds to ${propReach(1, 0).toFixed(2)}x the ladder size against a tip at 0.5x`)
  // The mesh gives way to the card at half the first rung's arc, where a piece
  // is about as tall on a headset as the card has texels, and the cull is the
  // card's edge at the animals' card reach (critters.js: LOD_DEG halved four times).
  const cardArc = 2 * Math.atan(1 / (2 * propReach(1, RUNGS - 2))) * 180 / Math.PI
  check(Math.abs(cardArc - LOD_DEG / 2) < 0.05 && PROP_STEPS[RUNGS - 1] === 16 && propCull(1) === propReach(1, RUNGS - 1),
    'the mesh holds to half the first rung\'s arc, the card to the animals\' card reach, and the cull is the card\'s edge',
    `per metre: ${Array.from({ length: RUNGS }, (_, k) => propReach(1, k).toFixed(1)).join(' / ')} m; the card takes over at ${cardArc.toFixed(2)} deg`)
}

// --- the scatter seats a long thing on a hill -------------------------------
//
// THE ONE THING THIS FAMILY DOES THAT NO OTHER SCATTER IN /v2 DOES. Every other
// prop is small enough to drop on a single height sample; a 3 m log is not, and
// render/deadwood.js._seat answers that by sampling the ground under each end
// and pitching to the line between them.
//
// That pitch is a rotation about a world axis derived from the yaw, and its SIGN
// is a coin flip that nothing else in the pipeline can catch. Get it backwards
// and the correction runs the wrong way: instead of levelling the log into the
// hill it doubles the tilt, so the uphill end lifts about half a metre into the
// air on a 20% slope. It still draws, it still lights correctly, and it looks
// like a physics bug rather than like a sign error.
//
// So this places the real scatter on a synthetic hill of known gradient and asks
// the only question the user actually asked: is there daylight under anything.
// A log is checked at its two ends and a stump around its base rim, because a
// stump does not pitch -- it stands vertical and sinks, which is what a tree
// that grew toward the light and then broke would do.
// What the scatter needs from the rest of the world, stubbed. Shared by the
// blocks below.
const MOCK_WATER = { isSubmerged: () => false }
const MOCK_LAYERS = {
  paths: { nearest: () => null },
  snow: { base: 900, band: 40 },
  dirtAt: () => 0,
}

{
  console.log('\nnothing lies with a gap under it')

  const m = new THREE.Matrix4()
  const v = new THREE.Vector3()
  const floating = []
  let sampled = 0

  // How much daylight is none. NOT zero, and the reason is geometry rather than
  // slack: a rigid body on a curved surface touches it at a finite number of
  // points and lifts between them, so the only question is by how much. Three
  // centimetres is under the terrain mesh's own faceting at these distances and
  // is a fortieth of the radius of the log it would be showing under -- and the
  // failures this gate is for are 10 to 50 cm, an end lifted by a sign error or
  // a belly arched over a rise. There is no band between the two to argue about.
  const GAP_TOL = 0.03

  // Flat, then a fifth, then the steepest the placement rule will accept, then a
  // rolling ridge. Flat is not a throwaway: it is the case where the pitch must
  // be exactly zero, and a sign error hides there. The ridge is not either -- see
  // the midpoint probe below.
  const MAX_TAN = Math.tan((25 * Math.PI) / 180)
  const GROUNDS = [
    { name: 'flat', h: () => 60, tan: () => 0 },
    { name: '1 in 5', h: (x) => 60 + x * 0.2, tan: () => 0.2 },
    { name: '25 degrees', h: (x) => 60 + x * MAX_TAN, tan: () => MAX_TAN },
    // CONVEX GROUND, which is the one shape a two-end seat gets wrong by
    // construction: seated on the mean of its ends, a log lying across a rise is
    // a chord under an arc and the ground pushes up between them, leaving the
    // belly in the air with both ends buried. A sine rather than a single crest
    // so that a real share of the placements land on convex arcs rather than the
    // handful that happen to straddle one ridge line.
    { name: 'ridge', h: (x) => 60 + 3 * Math.sin(x * 0.15), tan: (x) => Math.abs(0.45 * Math.cos(x * 0.15)) },
  ]
  for (const g of GROUNDS) {
    const groundAt = g.h
    const field = {
      heightAt: (x) => groundAt(x),
      heightAndSlopeAt: (x) => ({ h: groundAt(x), tan: g.tan(x) }),
      snowLineAt: () => 900,
      bands: { altLo: 0, altSpan: 100 },
    }
    const dw = new Deadwood(new THREE.Scene(), field, MOCK_WATER, MOCK_LAYERS, { seed: 7, bank: shippedBank(), cards: new LitterCards(4096) })
    dw.place(0, 0)
    if (dw.placed === 0) floating.push(`${g.name}: nothing placed at all`)

    for (const tile of dw.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        const vi = dw.variantAt[id]
        dw.batch.getMatrixAt(id, m)
        // A log down its CORE AXIS, its belly a core radius under each point
        // whichever way it rolled; a stump at eight points around its BUTT
        // RIM at local y = 0, where buildDeadwood cuts the piece flat.
        //
        // The midpoint is what tests the crest term in `_seat`: the ends alone
        // are satisfied by a chord seat, and a chord seat on convex ground is
        // exactly the arch this gate exists to catch.
        const probes = []
        let belly = 0
        if (dw.isLog[vi]) {
          // Nine points down the axis, so five of them are NOT the ones `_seat`
          // sampled. A seat checked only where it looked is not a check.
          for (let s = -1; s <= 1.0001; s += 0.25) probes.push([dw.vCoreX[vi], dw.vCoreY[vi], s * dw.vLong[vi] * 0.5])
          belly = dw.vRadius[vi] * (dw.instSize[id] / dw.vLod[vi])
        } else {
          // The four `_seat` samples and the four diagonals it did not, for
          // the same reason.
          const r = dw.vRadius[vi]
          const d = r * Math.SQRT1_2
          probes.push([r, 0, 0], [-r, 0, 0], [0, 0, r], [0, 0, -r], [d, 0, d], [d, 0, -d], [-d, 0, d], [-d, 0, -d])
        }
        for (const [ox, oy, oz] of probes) {
          v.set(ox, oy, oz).applyMatrix4(m)
          sampled++
          const gap = v.y - belly - groundAt(v.x)
          if (gap > GAP_TOL) {
            floating.push(
              `${g.name} ${dw.isLog[vi] ? 'log' : 'stump'} ` +
              `${dw.bank.variants[vi].name}: ${(gap * 100).toFixed(1)} cm of daylight`
            )
          }
        }
      }
    }
    dw.dispose()
  }

  check(sampled > 0, 'found pieces to probe at all', `${sampled} contact points over four grounds`)
  check(floating.length === 0, 'every log and stump meets the ground it was seated on',
    floating.length === 0 ? 'flush or embedded at every contact point, flat to 25 degrees and over a ridge'
      : `${floating.length} floating: ${floating.slice(0, 4).join('; ')}`)
}

// --- and the forest keeps off it --------------------------------------------
//
// The dead wood is placed BEFORE the trees, and it is the trees that keep off
// it: `occupiesAt(x, z, pad)` says whether a trunk of radius `pad` at (x, z)
// would stand in a piece, and trees.js asks it for every candidate
// (check-trees.mjs holds the forest's side). Four things to hold, and they fail
// in different directions:
//
//   THE FOOTPRINT. What `occupiesAt` says agrees, point for point, with the
//   pieces actually placed, measured off the instance arrays -- a log as the
//   segment it is, a stump as its flare.
//
//   NON-RESIDENT GROUND. The dead wood's tiles grow on a frame budget and its
//   grid ends where the forest's does, so a tree can be placed before the log
//   under it exists. A piece is a pure function of position (`_plan`), so the
//   answer 3 km out, past the grid, is the piece that will lie there when she
//   arrives.
//
//   THE SALT. trees.js and render/deadwood.js hash a tile with the same
//   `tileSeed` off the same world seed, both on 25 m tiles, and both spend
//   their first two draws on x and z. Unsalted, the first tree candidate of
//   every tile stood in the first piece of dead wood of that tile. Tested
//   against the positions the unsalted stream produces, next to a control at
//   positions no stream produces.
//
//   THE COVER. Full density under the canopy and a quarter of it in the open,
//   off the biome field's coverAt, and no biome at all is full cover.
{
  console.log('\nand the forest keeps off it')

  const field = {
    heightAt: () => 60,
    heightAndSlopeAt: () => ({ h: 60, tan: 0 }),
    snowLineAt: () => 900,
    bands: { altLo: 0, altSpan: 100 },
  }
  const SEED = 7
  const TILE = 25
  const PAD = 0.5
  const make = (opts) => new Deadwood(new THREE.Scene(), field, MOCK_WATER, MOCK_LAYERS,
    { seed: SEED, bank: shippedBank(), cards: new LitterCards(4096), ...opts })

  // Every placed piece's plan footprint, read back off the batch's own arrays:
  // the core axis in plan (a stump has half 0) and the core radius at the
  // instance's scale. Flat ground, so the pitch foreshortens nothing and this
  // is exactly what `occupiesAt` claims.
  const footprints = (dw) => {
    const out = []
    for (const tile of dw.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        const v = dw.variantAt[id]
        out.push({
          x: dw.instX[id], z: dw.instZ[id],
          ax: Math.sin(dw.instYaw[id]), az: Math.cos(dw.instYaw[id]),
          half: dw.instHalf[id], r: dw.vRadius[v] * (dw.instSize[id] / dw.vLod[v]),
        })
      }
    }
    return out
  }
  const inside = (pieces, x, z, pad) => pieces.some((p) => {
    let dx = x - p.x
    let dz = z - p.z
    let t = dx * p.ax + dz * p.az
    t = t < -p.half ? -p.half : t > p.half ? p.half : t
    dx -= p.ax * t
    dz -= p.az * t
    const r = p.r + pad
    return dx * dx + dz * dz < r * r
  })

  // THE FOOTPRINT. Full density out to 200 m so every tile the probe can reach
  // holds its whole plan, then a metre grid over the middle 200 m.
  const full = make({ radius: 200, fullRadius: 200 })
  full.place(0, 0)
  const pieces = footprints(full)
  let probed = 0
  let occupied = 0
  let disagree = 0
  for (let z = -100; z <= 100; z++) {
    for (let x = -100; x <= 100; x++) {
      probed++
      const said = full.occupiesAt(x, z, PAD)
      if (said) occupied++
      if (said !== inside(pieces, x, z, PAD)) disagree++
    }
  }
  check(pieces.length > 50 && occupied > 0 && occupied < probed * 0.5,
    'placed enough pieces to cover some ground and not all of it',
    `${pieces.length} pieces, ${occupied}/${probed} grid points occupied`)
  check(disagree === 0, 'occupiesAt agrees with the placed pieces at every grid point',
    disagree === 0 ? 'a log as its segment, a stump as its flare, padded by the trunk' : `${disagree} disagree`)

  // NON-RESIDENT GROUND. The first scatter is resident around the origin only,
  // to its own radius; the second is placed at (3000, 0), past that, and is
  // what the first's answers there are held against.
  const near = make({})
  near.place(0, 0)
  const FAR = 3000
  check(near.radius < FAR - 200, 'the scatter\'s own grid ends short of the far ground', `${near.radius.toFixed(0)} m`)
  const far = make({ radius: 200, fullRadius: 200 })
  far.place(FAR, 0)
  const farPieces = footprints(far)
  let farProbed = 0
  let farOccupied = 0
  let farDisagree = 0
  for (let z = -100; z <= 100; z += 2) {
    for (let x = FAR - 100; x <= FAR + 100; x += 2) {
      farProbed++
      const said = near.occupiesAt(x, z, PAD)
      if (said) farOccupied++
      if (said !== inside(farPieces, x, z, PAD)) farDisagree++
    }
  }
  let resident = 0
  for (const tile of near.tiles.values()) if (Math.abs(tile.tx * TILE - FAR) < 150) resident++
  check(resident === 0 && farOccupied > 0 && farDisagree === 0,
    'and answers for ground it has not grown yet',
    `${farOccupied}/${farProbed} points ${FAR} m out occupied with ${resident} tiles resident there, ` +
    `${farDisagree} disagree with a scatter placed there`)
  far.dispose()

  // THE SALT. trees.js's own hash and PRNG, copied rather than imported
  // because neither is exported: if the forest ever changes either one this
  // stops simulating the collision it names, so the control below is what
  // keeps the number honest.
  const mulberry32 = (a) => () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const tileSeed = (tx, tz, seed) => {
    let h =
      Math.imul(tx | 0, 0x27d4eb2d) ^ Math.imul(tz | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1)
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
    return (h ^ (h >>> 15)) >>> 0
  }
  const REACH = 20
  const naive = []
  for (let tz = -REACH; tz <= REACH; tz++) {
    for (let tx = -REACH; tx <= REACH; tx++) {
      const rand = mulberry32(tileSeed(tx, tz, SEED))
      naive.push([(tx + rand()) * TILE, (tz + rand()) * TILE])
    }
  }
  const TRUNK = 0.35 + 1
  const hitRate = (at) => at.filter(([x, z]) => near.occupiesAt(x, z, TRUNK)).length / at.length
  const onNaive = hitRate(naive)
  const control = hitRate(naive.map(([x, z]) => [x + TILE * 0.5, z + TILE * 0.37]))
  // Unsalted, every tile's first tree candidate IS its first piece of dead
  // wood and the rate is near 1; salted it is the incidental rate, a few
  // percent of the ground under a segment or a flare.
  check(onNaive < 0.2, 'the scatter does not draw the forest\'s own positions',
    `${(onNaive * 100).toFixed(1)}% of every tile's first tree candidate refused (unsalted would be near 100%)`)
  check(Math.abs(onNaive - control) < 0.1,
    'and refuses no more of a forest on its own grid than of one beside it',
    `${(onNaive * 100).toFixed(1)}% against the control's ${(control * 100).toFixed(1)}%`)
  near.dispose()

  // THE COVER. Full cover places exactly what no biome places; a world that is
  // forest on one side of x = 0 and open on the other keeps a quarter in the
  // open. Full density to 600 m so the count on each side is the plan's, and
  // 600 rather than 300 because at 0.00075/m^2 a 300 m disc holds too few
  // pieces for the ratio to settle inside the tolerance.
  const canopy = make({ radius: 600, fullRadius: 600, biome: { coverAt: () => 1 } })
  canopy.place(0, 0)
  const bare = make({ radius: 600, fullRadius: 600 })
  bare.place(0, 0)
  check(canopy.placed === bare.placed && canopy.rejected.open === 0,
    'full cover places exactly what no biome places',
    `${canopy.placed} under a closed canopy, ${bare.placed} with no biome`)
  const split = make({ radius: 600, fullRadius: 600, biome: { coverAt: (x) => (x < 0 ? 1 : 0) } })
  split.place(0, 0)
  let wood = 0
  let open = 0
  for (const p of footprints(split)) if (p.x < 0) wood++; else open++
  const ratio = open / wood
  check(wood > 200 && split.rejected.open > 0 && Math.abs(ratio - 0.25) < 0.06,
    'and the open ground keeps a quarter of the forest\'s density',
    `${open} pieces in the open against ${wood} under the canopy (${ratio.toFixed(2)}, ${split.rejected.open} refused)`)
  let threw = false
  try { make({ biome: {} }) } catch { threw = true }
  check(threw, 'a biome without coverAt is refused loudly')

  full.dispose()
  canopy.dispose()
  bare.dispose()
  split.dispose()
}

// --- and it comes out the size it was asked for, in metres ------------------
//
// THE BUG THIS BLOCK EXISTS FOR was a stump half a metre tall. The scatter used
// to roll a shared MULTIPLIER over the bank's own sizes, and the bank's stumps
// are built at 0.82 m and at 1.95 m -- so the same 0.7x floor that made the tall
// one a respectable 1.4 m turned the short one into a doorstop. The fix was to
// state the band in METRES and let the scale be whatever each variant needs, and
// the only way to check a fix like that is to measure the placed instances.
//
// Measured off the batch's own matrices rather than off the constants, because
// the constants are what the bug agreed with: SIZE_RANGE said [0.7, 5.8] and was
// perfectly self-consistent while shipping half-metre stumps.
{
  console.log('\nand it comes out the size it was asked for')

  const field = {
    heightAt: () => 40,
    heightAndSlopeAt: () => ({ h: 40, tan: 0 }),
    snowLineAt: () => 900,
    bands: { altLo: 0, altSpan: 100 },
  }
  const dw = new Deadwood(new THREE.Scene(), field, MOCK_WATER, MOCK_LAYERS, { seed: 11, bank: shippedBank(), cards: new LitterCards(4096) })
  dw.place(0, 0)

  const m = new THREE.Matrix4()
  const outside = []
  let snags = 0
  let logs = 0
  let snagLo = Infinity
  let snagHi = 0
  for (const tile of dw.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      const vi = dw.variantAt[id]
      dw.batch.getMatrixAt(id, m)
      const scale = Math.hypot(m.elements[0], m.elements[1], m.elements[2])
      const log = dw.isLog[vi] === 1
      // The dimension each kind is BANDED by: a standing thing is judged by how
      // tall it is and a fallen one by how long. Both come off the built mesh.
      const size = (log ? dw.vLong[vi] : dw.vHeight[vi]) * scale
      const band = log ? LOG_LENGTH : SNAG_HEIGHT
      if (log) logs++
      else {
        snags++
        snagLo = Math.min(snagLo, size)
        snagHi = Math.max(snagHi, size)
      }
      // A hair of tolerance at each end for the float32 round trip through the
      // instance matrix, and nothing more -- a piece outside the band by a
      // centimetre is a rounding artefact, one outside it by half a metre is the
      // bug back again.
      if (size < band[0] - 0.01 || size > band[1] + 0.01) {
        outside.push(`${dw.bank.variants[vi].name} at ${size.toFixed(2)} m, band ${band[0]}-${band[1]}`)
      }
    }
  }

  check(snags > 0 && logs > 0, 'placed both kinds to measure',
    `${snags} standing, ${logs} fallen`)
  check(outside.length === 0, 'every piece lands inside its own kind\'s metre band',
    outside.length === 0 ? `snags ${SNAG_HEIGHT.join('-')} m by height, logs ${LOG_LENGTH.join('-')} m by length`
      : `${outside.length} outside: ${outside.slice(0, 3).join('; ')}`)
  // The half-metre stump, named. This is the check that would have caught it.
  check(snagLo >= SNAG_HEIGHT[0] - 0.01, 'and no stump is a doorstop',
    `shortest standing piece ${snagLo.toFixed(2)} m against a floor of ${SNAG_HEIGHT[0]} m`)
  // ...and that the band is a RANGE and not a constant. A scale that collapsed
  // to one value would satisfy every check above.
  check(snagHi - snagLo > (SNAG_HEIGHT[1] - SNAG_HEIGHT[0]) * 0.4,
    'and the size actually varies rather than sitting at one value',
    `standing pieces span ${snagLo.toFixed(2)}-${snagHi.toFixed(2)} m`)
  dw.dispose()
}

// --- every log lies the same side up, and every stump leans its own way -------
//
// Every mesh variant compiles to ONE program (gen-props.js keys it on the card
// flags alone), so the arena's calls switch material, not program. The far card is the shared pool's own program.
{
  console.log('\nits variants draw through one program')
  const dw = new Deadwood(new THREE.Scene(), { heightAt: () => 40, heightAndSlopeAt: () => ({ h: 40, tan: 0 }), snowLineAt: () => 900, bands: { altLo: 0, altSpan: 100 } },
    MOCK_WATER, MOCK_LAYERS, { seed: 11, bank: shippedBank(), cards: new LitterCards(4096) })
  const meshKeys = new Set(dw.meshMaterials.map((m) => m.customProgramCacheKey()))
  check(meshKeys.size === 1 && dw.meshMaterials.length === 2, 'one program key across the mesh variants', [...meshKeys].join(', '))

  // Placed logs (the roosts' nests) are instances of those same meshes, out of a room of their own.
  const draws = dw.batch.shared.meshes.length
  const placed = dw.placedLogs(PLACED_LOGS - 1, 'gate-logs')
  const id = placed.arena.addInstance(placed.ids[0])
  check(dw.batch.shared.meshes.length === draws && placed.arena.geoAt[id] === placed.ids[0] && placed.ids.length === placed.tris.length && placed.tris.every((t, i) => t > 0 && (i === 0 || t < placed.tris[i - 1])),
    'placedLogs hands a view of the log in the scatter\'s own meshes, a geometry id and falling triangles per mesh tier', `${placed.tris.join(' > ')} tris, ${draws} meshes`)
  check(placed.long > 0 && placed.radius > 0 && placed.radius < placed.long / 2 && Number.isFinite(placed.core.x + placed.core.y),
    'with the shipped log\'s length, girth and axis', `${placed.long.toFixed(2)} m long, ${placed.radius.toFixed(2)} m radius, core ${placed.core.x.toFixed(2)}, ${placed.core.y.toFixed(2)}`)
  let over = null
  try { dw.placedLogs(2, 'gate-over') } catch (e) { over = e.message }
  check(over !== null && over.includes('PLACED_LOGS'), 'and throws past PLACED_LOGS', over ?? 'no throw')
}

// A log is not rolled about its length: the shipped mesh's map is shadowed on
// its underside and its stubs stand off one side, and a rolled log showed both
// to the sun. A stump leans a few degrees about a random bearing. Both are read
// off the placed matrices: the roll as where the log's local +X ends up, the
// lean as how far the stump's local +Y is from vertical.
{
  console.log('\nevery log lies the same side up, and every stump leans its own way')

  const field = {
    heightAt: () => 40,
    heightAndSlopeAt: () => ({ h: 40, tan: 0 }),
    snowLineAt: () => 900,
    bands: { altLo: 0, altSpan: 100 },
  }
  const dw = new Deadwood(new THREE.Scene(), field, MOCK_WATER, MOCK_LAYERS, { seed: 11, bank: shippedBank(), cards: new LitterCards(4096) })
  dw.place(0, 0)

  const m = new THREE.Matrix4()
  const ax = new THREE.Vector3()
  const rolls = []
  const leans = []
  const swung = []
  for (const tile of dw.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      const vi = dw.variantAt[id]
      dw.batch.getMatrixAt(id, m)
      if (dw.isLog[vi]) {
        // On flat ground there is no pitch, so local +X's rise is the roll alone.
        ax.set(1, 0, 0).transformDirection(m)
        rolls.push(Math.atan2(ax.y, Math.hypot(ax.x, ax.z)))
        // The instance is the core, not the box: the mesh's core axis lands on
        // the instance origin, a core radius over the flat ground. Seated by
        // the box's centre instead, a log lay a twentieth of its length to one
        // side of where the walker was told it was.
        const s = dw.instSize[id] / dw.vLod[vi]
        ax.set(dw.vCoreX[vi], dw.vCoreY[vi], 0).applyMatrix4(m)
        const off = Math.hypot(ax.x - dw.instX[id], ax.y - dw.instY[id], ax.z - dw.instZ[id])
        const belly = dw.instY[id] - dw.vRadius[vi] * s - 40
        if (off > 1e-3 || belly > 0.03 || belly < -dw.vRadius[vi] * s) {
          swung.push(`log at ${dw.instX[id].toFixed(0)},${dw.instZ[id].toFixed(0)}: core ${off.toFixed(3)} m off its origin, belly ${belly.toFixed(3)} m over the ground`)
        }
      } else {
        ax.set(0, 1, 0).transformDirection(m)
        leans.push(Math.acos(Math.min(1, ax.y)) * 180 / Math.PI)
      }
    }
  }
  const spread = (a) => Math.max(...a) - Math.min(...a)
  check(rolls.length > 5 && leans.length > 5, 'placed both kinds to measure',
    `${rolls.length} logs, ${leans.length} stumps`)
  check(spread(rolls) < 1e-6 && Math.abs(rolls[0]) < 1e-6, 'no log is rolled about its own length: the shipped side stays up',
    `local +X rises between ${(Math.min(...rolls) * 180 / Math.PI).toFixed(2)} and ${(Math.max(...rolls) * 180 / Math.PI).toFixed(2)} degrees`)
  check(swung.length === 0, 'and each sits by its own core, which stays on its seat',
    swung.length === 0 ? `${rolls.length} cores on their origins, bellies on the ground` : `${swung.length} swung: ${swung.slice(0, 3).join('; ')}`)
  check(Math.max(...leans) <= 6.01 && Math.max(...leans) > 3 && Math.min(...leans) < 2,
    'the stumps lean a little, by different amounts, and never past six degrees',
    `leans span ${Math.min(...leans).toFixed(1)}-${Math.max(...leans).toFixed(1)} degrees`)
  dw.dispose()
}

// --- and it is stone to her ------------------------------------------------------
//
// `columnAt` and `blockTopAt` are the rock's questions (v2/walk.js): the spans
// of wood on a vertical line, from which the walker decides step, wall or
// nothing BY HEIGHT, the way she does with a boulder -- a low log is walked
// over, a tall stump's flank is a wall, a log the ground has swallowed is
// under her feet. Not a footprint she is held off: that stopped her dead at a
// log lying entirely under the ground. Checked span by span on the placed
// scatter, then through the walk surface itself.
//
// AND THE STONE IS THE WOOD, NOT THE BOX. The shipped stump's footprint is its
// root flare, twice the trunk across, and a walker stopped at the flare's
// radius stood a stride short of the bark; the shipped log's stubs all stand
// off one side, so a cylinder down its box's centre at its box's half-width
// let her nearly into the wood on one side and stopped her a metre off it on
// the other. So the stump's stone is measured off the trunk band of the mesh
// and the log's off the core its cross-sections agree on.
{
  console.log('\nand it is stone to her')

  const GROUND = 40
  const field = {
    heightAt: () => GROUND,
    heightAndSlopeAt: () => ({ h: GROUND, tan: 0 }),
    snowLineAt: () => 900,
    bands: { altLo: 0, altSpan: 100 },
  }
  const dw = new Deadwood(new THREE.Scene(), field, MOCK_WATER, MOCK_LAYERS, { seed: 11, bank: shippedBank(), cards: new LitterCards(4096) })
  dw.place(0, 0)

  const spans = new Float64Array(16)
  const wrong = []
  let probed = 0
  // Two pieces may overlap -- the scatter keeps no clearance between its own
  // -- so a span is judged this piece's by its top and bottom alone.
  const mine = (x, z, bottom, top, minSize = 0) => {
    const n = dw.columnAt(x, z, minSize, spans)
    for (let i = 0; i < n; i++) {
      if (Math.abs(spans[i * 2] - bottom) < 1e-3 && Math.abs(spans[i * 2 + 1] - top) < 1e-3) return true
    }
    return false
  }
  // Whether any span answered is a chord of this piece -- what a miss must
  // not return: a stump's is its whole span, a log's is centred on its axis
  // and no taller than its diameter. A neighbour's span there (the scatter
  // keeps no clearance between its own) is neither.
  const chord = (x, z, log, y, bottom, top) => {
    const n = dw.columnAt(x, z, 0, spans)
    for (let i = 0; i < n; i++) {
      const b = spans[i * 2]
      const t = spans[i * 2 + 1]
      if (log ? Math.abs(b + t - 2 * y) < 1e-3 && t <= top + 1e-3 : Math.abs(b - bottom) < 1e-3 && Math.abs(t - top) < 1e-3) return true
    }
    return false
  }
  for (const tile of dw.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      const vi = dw.variantAt[id]
      const x = dw.instX[id]
      const y = dw.instY[id]
      const z = dw.instZ[id]
      const r = dw.instR[id]
      const half = dw.instHalf[id]
      const s = dw.instSize[id] / dw.vLod[vi]
      const log = dw.isLog[vi] === 1
      const name = `${dw.bank.variants[vi].name} at ${x.toFixed(0)},${z.toFixed(0)}`
      // On flat ground a log has no pitch: its origin is its axis, a core
      // radius over the seat, and the span there is the core's diameter; a
      // stump's is its seat to its height.
      const bottom = log ? y - r : y
      const top = log ? y + r : y + dw.vHeight[vi] * s
      probed++
      if (!mine(x, z, bottom, top)) { wrong.push(`${name}: no span of its own on its origin`); continue }
      if (Math.abs(dw.blockTopAt(x, z, 0) - top) > 1e-3 && dw.blockTopAt(x, z, 0) < top) wrong.push(`${name}: blockTopAt under its top`)
      if (mine(x, z, bottom, top, dw.instSize[id] + 1)) wrong.push(`${name}: answers under minSize`)
      // Half a radius out from the axis, across it: a log's chord shortens,
      // a stump's does not; a hair past the radius neither is there.
      const ax = Math.sin(dw.instYaw[id])
      const az = Math.cos(dw.instYaw[id])
      const c = Math.sqrt(r * r - r * r * 0.25)
      if (!mine(x - az * r * 0.5, z + ax * r * 0.5, log ? y - c : bottom, log ? y + c : top)) wrong.push(`${name}: wrong chord beside its axis`)
      if (chord(x - az * (r + 0.01), z + ax * (r + 0.01), log, y, bottom, top)) wrong.push(`${name}: still stone past its radius`)
      if (log) {
        // Flat ends: the axis span just inside the end, nothing just past it.
        if (!mine(x + ax * (half - 0.01), z + az * (half - 0.01), bottom, top)) wrong.push(`${name}: no span just inside its +Z end`)
        if (chord(x + ax * (half + 0.01), z + az * (half + 0.01), log, y, bottom, top)) wrong.push(`${name}: still stone past its +Z end`)
      }
    }
  }
  check(probed > 10, 'found pieces to walk into', `${probed} pieces`)
  const stump = dw.bank.variants.findIndex((v) => v.kind === 'snag')
  const log = dw.bank.variants.findIndex((v) => v.kind === 'log')
  check(dw.vSolid[stump] < dw.vRadius[stump] * 0.6 && dw.vSolid[stump] > dw.vHeight[stump] * 0.1,
    'a stump is stone at its trunk, not at its root flare',
    `trunk ${dw.vSolid[stump].toFixed(3)} against a flare of ${dw.vRadius[stump].toFixed(3)} per metre of height`)
  check(dw.vSolid[log] === dw.vRadius[log], 'and a log at its own thickness',
    `${dw.vSolid[log].toFixed(3)} per metre of length`)
  // The cylinder is the mesh's core: most of the pick's vertices sit inside
  // its radius of the axis and nearly all within half again, and it is thinner
  // than the box the stubs widen.
  {
    const p = dw.bank.tiers[0].geometries[log].attributes.position.array
    const n = p.length / 3
    let inside = 0
    let near = 0
    for (let i = 0; i < p.length; i += 3) {
      const d = Math.hypot(p[i] - dw.vCoreX[log], p[i + 1] - dw.vCoreY[log])
      if (d <= dw.vSolid[log]) inside++
      if (d <= dw.vSolid[log] * 1.5) near++
    }
    check(inside / n >= 0.6 && near / n >= 0.9 && dw.vSolid[log] < dw.bank.bounds[log].width * 0.5 - 1e-3,
      'and the cylinder runs down the core of the log\'s mesh',
      `axis ${dw.vCoreX[log].toFixed(3)},${dw.vCoreY[log].toFixed(3)} in the pick, ${(inside / n * 100).toFixed(0)}% of its vertices inside the radius, ${(near / n * 100).toFixed(0)}% within half again, box half-width ${(dw.bank.bounds[log].width * 0.5).toFixed(3)}`)
  }
  check(wrong.length === 0, 'every stump is a standing cylinder and every log a lying one on the vertical line',
    wrong.length === 0 ? 'the span on the axis, the chord beside it, nothing past the radius or the ends, nothing under minSize'
      : `${wrong.length} wrong: ${wrong.slice(0, 4).join('; ')}`)
  check(dw.columnAt(1e6, 1e6, 0, spans) === 0 && dw.blockTopAt(1e6, 1e6, 0) === -Infinity,
    'and ground past the scatter reads as clear', 'no tile, no span')

  // Through the walk surface, on the rock's terms: a log whose top is within
  // her reach is the ground under her feet, a stump taller than her a wall
  // she does not fit against, and with the ground raised over every log --
  // the ground swallowing it, five metres covering the thickest -- none of
  // them is anything to her.
  const NO_ROCKS = { columnAt: () => 0, blockTopAt: () => -Infinity }
  const NO_TREES = { trunkAt: () => null }
  const walk = new WalkSurface({ heightAt: () => GROUND }, NO_ROCKS, NO_TREES)
  walk.addStone(dw)
  const RAISED = GROUND + 5
  const raised = new WalkSurface({ heightAt: () => RAISED }, NO_ROCKS, NO_TREES)
  raised.addStone(dw)
  let steps = 0
  let walls = 0
  let swallowed = 0
  let logs = 0
  let crossed = 0
  const misread = []
  for (const tile of dw.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      const vi = dw.variantAt[id]
      const x = dw.instX[id]
      const z = dw.instZ[id]
      const s = dw.instSize[id] / dw.vLod[vi]
      if (dw.isLog[vi]) {
        logs++
        const top = dw.instY[id] + dw.instR[id]
        // The scatter does not keep off itself, so a log may lie across
        // another or beside a stump; the step is asked only of a log that is
        // the one piece of wood on its own centre line and at her shoulder
        // round it, where `fits` drops its ring.
        let alone = dw.columnAt(x, z, 0, spans) === 1
        for (const [rx, rz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const n = dw.columnAt(x + rx * WALK.radius, z + rz * WALK.radius, 0, spans)
          // Its own span there is a chord: centred on its axis, no taller than its diameter.
          for (let i = 0; i < n; i++) {
            if (Math.abs(spans[i * 2] + spans[i * 2 + 1] - 2 * dw.instY[id]) > 1e-3 || spans[i * 2 + 1] > top + 1e-3) alone = false
          }
        }
        if (!alone) crossed++
        else if (top - GROUND <= WALK.reach) {
          steps++
          if (Math.abs(walk.heightAt(x, z, GROUND) - top) > 1e-6 || !walk.fits(x, z, GROUND, null)) misread.push(`log at ${x.toFixed(0)},${z.toFixed(0)}: a step she is not lifted onto`)
        }
        if (top > RAISED) misread.push(`log at ${x.toFixed(0)},${z.toFixed(0)}: tops the raised ground`)
        else if (!alone) continue
        else if (raised.heightAt(x, z, RAISED) !== RAISED || raised.heightAt(x, z) !== RAISED || !raised.fits(x, z, RAISED, null)) misread.push(`log at ${x.toFixed(0)},${z.toFixed(0)}: swallowed by the ground yet still in her way`)
        else swallowed++
      } else {
        const top = dw.instY[id] + dw.vHeight[vi] * s
        if (top < GROUND + WALK.height) continue
        walls++
        if (walk.heightAt(x, z, GROUND) !== GROUND || walk.fits(x, z, GROUND, null)) misread.push(`stump at ${x.toFixed(0)},${z.toFixed(0)}: a wall she fits against`)
      }
    }
  }
  check(steps > 3 && walls > 3, 'placed low logs and tall stumps to walk at', `${steps} logs within reach, ${walls} stumps over her crown`)
  check(misread.length === 0 && swallowed === logs - crossed, 'a low log is a step, a tall stump a wall, and a log under the ground nothing at all',
    misread.length === 0 ? `${steps} steps, ${walls} walls, ${swallowed} of ${logs} logs swallowed by ground 5 m up, ${crossed} logs against another piece` : `${misread.length} misread: ${misread.slice(0, 4).join('; ')}`)
  dw.dispose()
}

// --- and it steps down its ladder at the same APPARENT size, whatever size it is
//
// THE BUG THIS BLOCK EXISTS FOR is a player standing at the end of a long log
// and looking at five-sided geometry. The ladder used to be flat metres, and the
// distance a tier is chosen by is measured from the instance ORIGIN -- the
// middle of the piece -- so a 20 m log put its own tip 10 m out, past where the
// old ladder had already handed the whole thing to T1.
//
// Measured on the placed scatter and not on the constants, for the reason the
// metre-band block above gives: the flat ladder was perfectly self-consistent,
// and a check that read the same constant the scatter reads would have passed.
// What is asserted is the RELATION between an instance's own size and the
// distance at which its tier changes, walked over every placed piece -- the
// creatures' rungs (critters.js) -- and that each piece is culled at its own
// size's range, through the rim's gone-distance, out to twice the last mesh
// rung. Drawn to the biggest piece's cull, so the grid reaches the kilometre
// a 20 m log's card holds to.
{
  console.log('\nand it steps down its ladder at the same apparent size')

  const field = {
    heightAt: () => 40,
    heightAndSlopeAt: () => ({ h: 40, tan: 0 }),
    snowLineAt: () => 900,
    bands: { altLo: 0, altSpan: 100 },
  }
  const dw = new Deadwood(new THREE.Scene(), field, MOCK_WATER, MOCK_LAYERS, { seed: 23, bank: shippedBank(), cards: new LitterCards(4096) })
  dw.place(0, 0)
  // Her eye, over the mock field's ground: a walk at 1.6 over ground at 40 is
  // 38 m under it, and no piece is ever within its mesh band of that.
  const EYE = 41.6

  const biggest = Math.max(...dw.bank.variants.map((v, i) => v.lodSize * dw.sHi[i]))
  check(Math.abs(dw.radius - propCull(biggest)) < 1e-6 && Math.abs(biggest - LOG_LENGTH[1]) < 1e-6,
    'the grid reaches the biggest piece the bank can place at its cull',
    `${dw.radius.toFixed(0)} m for a ${biggest.toFixed(1)} m piece, ${dw.tiles.size} tiles, a pool of ${dw.maxInstances}`)
  let culls = 0
  let cullWrong = 0
  let thinnedEarly = 0
  let thinnedOnCard = 0
  for (const tile of dw.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      culls++
      const own = propCull(dw.instSize[id])
      const gone = dw.rim.gone[id]
      // Its own cull, unless the graded thinning or the draw radius takes it sooner.
      if (!(Math.abs(gone - own) < 1e-3 || (gone < own && gone <= Math.min(dw.fullRadius / tile.rank[k], dw.radius) + 1e-3))) cullWrong++
      // And the thinning only ever takes a piece off its CARD: never inside its
      // last mesh rung, whatever its size. A 12 m log used to go at 250 m of
      // its 850 with a rank drawn in metres.
      if (gone < propReach(dw.instSize[id], RUNGS - 2) - 1e-3) thinnedEarly++
      else if (gone < own - 1e-3) thinnedOnCard++
    }
  }
  check(culls > 200 && cullWrong === 0, 'every piece is culled at its own size\'s range',
    `${culls} pieces, a 2 m stump at ${propCull(2).toFixed(0)} m and a ${LOG_LENGTH[1]} m log at ${propCull(LOG_LENGTH[1]).toFixed(0)}`)
  check(thinnedEarly === 0 && thinnedOnCard > 0,
    'and the graded thinning takes a piece off its card, never off a mesh rung',
    `${thinnedOnCard} of ${culls} resident pieces thinned inside their card rung, ${thinnedEarly} inside a mesh rung`)

  // The bank's own ladder size is what the scatter scales, so the two have to
  // agree before anything measured off the instance means anything.
  const lodMismatch = dw.bank.variants.filter((v, i) =>
    Math.abs(dw.vLod[i] - Math.max(v.long, 2 * v.radius, v.height)) > 1e-4)
  check(lodMismatch.length === 0,
    'every variant\'s ladder size is the longest axis of the piece it shipped',
    lodMismatch.length === 0 ? dw.bank.variants.map((v) => `${v.name} ${v.lodSize.toFixed(2)}`).join(', ')
      : `${lodMismatch.length} disagree: ${lodMismatch.slice(0, 3).map((v) => v.name).join(', ')}`)

  // Drive the frame path from a few vantage points and check every near piece's
  // chosen tier against its own size. `update` is what actually assigns tiers;
  // `place` births everything on the card.
  const wrong = []
  let sizes = 0
  let unlit = 0
  let farMesh = null
  // Six vantages: the mesh band is nine sizes, and at this density one vantage
  // can stand in a void the width of it.
  for (const [cx, cz] of [[0, 0], [30, 12], [-45, 60], [200, 200], [-300, 100], [500, -400]]) {
    // Twice: the first pass promotes off the card, and hysteresis only ever
    // makes a piece STICKIER at its current tier, so a second pass at the same
    // place is the settled answer.
    dw.update(cx, EYE, cz)
    dw.update(cx, EYE, cz)
    for (const tile of dw.tiles.values()) {
      if (!tile.near) continue
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        // `update` re-tiers only what the rim is actually drawing, so a piece
        // the rim has dissolved (or has not faded in yet) still carries the tier
        // it was born on, which is the card. Asking those about their tier is
        // asking about a piece that is drawing nothing.
        if (dw.rim.isHidden(id)) { unlit++; continue }
        const size = dw.instSize[id]
        const tier = dw.tierAt[id]
        const d = Math.hypot(dw.instX[id] - cx, dw.instY[id] - EYE, dw.instZ[id] - cz)
        sizes++
        // The rung the piece's own size wants at this distance, with no rung
        // held. Hysteresis holds a piece on the rung it is on until it is
        // LOD_HYSTERESIS inside the edge, so the coarsest it may legitimately
        // be is the strict rung at the distance pushed out by that. One-sided:
        // too coarse for how big the thing looks is the artefact, and too fine
        // is only ever a few triangles.
        const want = Math.min(dw.cardTier, ladderTier(distAt(size, LOD_DEG), PROP_STEPS, RUNGS, d / (1 - LOD_HYSTERESIS), -1))
        if (tier > want) {
          wrong.push(`${dw.bank.variants[dw.variantAt[id]].name} ${size.toFixed(1)} m at ${d.toFixed(1)} m on T${tier}, wants T${want}`)
        }
        // The relative ladder's promise, the other way round: the farthest
        // piece still drawn as a mesh, which is a big one out where a small
        // one would long since be a card.
        if (tier < dw.cardTier && (!farMesh || d > farMesh.d)) farMesh = { size, d, tier }
      }
    }
  }

  check(sizes > 30, 'walked enough placed pieces to measure a ladder',
    `${sizes} instance-frames, ${unlit} more the rim was not drawing`)
  check(wrong.length === 0, 'no piece is coarser than its own apparent size allows',
    wrong.length === 0 ? `rungs at ${Array.from({ length: RUNGS - 1 }, (_, k) => propReach(1, k).toFixed(1)).join('/')} m per metre of ladder size`
      : `${wrong.length} too coarse: ${wrong.slice(0, 3).join('; ')}`)
  const smallMeshReach = propReach(dw.minLod, RUNGS - 2)
  check(farMesh !== null && farMesh.d > smallMeshReach * 2,
    'and a long log is still a mesh well past where the smallest piece is carded',
    farMesh ? `${farMesh.size.toFixed(1)} m piece on T${farMesh.tier} at ${farMesh.d.toFixed(1)} m; a ${dw.minLod.toFixed(1)} m piece is a card past ${smallMeshReach.toFixed(1)}` : 'none seen')
  dw.dispose()
}

// --- and every step of that ladder dissolves rather than cuts ------------------
//
// The tier is chosen by the block above; this one walks the same ground with the
// prop clock running and watches each change of tier on a drawn piece start a
// quarter-second cross-dissolve, card step included: a ghost off the pool in the
// mesh the piece left, at the piece's own matrix, stamped with the same start
// as the piece's fade-in. Only the rim's own transition may stand in for one,
// and a walk this slow never reaches a ceiling. Then the walk stops and the
// sweep hands every ghost back, so the pool closes before and after.
{
  console.log('\nand every step of that ladder dissolves rather than cuts')

  const field = {
    heightAt: () => 40,
    heightAndSlopeAt: () => ({ h: 40, tan: 0 }),
    snowLineAt: () => 900,
    bands: { altLo: 0, altSpan: 100 },
  }
  const dw = new Deadwood(new THREE.Scene(), field, MOCK_WATER, MOCK_LAYERS, { seed: 23, bank: shippedBank(), cards: new LitterCards(4096) })
  dw.place(0, 0)
  // Her eye over the mock field's ground, as above.
  const EYE = 41.6
  const prevTier = Int8Array.from(dw.tierAt)
  const closes = () => dw.placed + dw.fades.length + dw.freeCount === dw.maxInstances
  let steps = 0
  let cut = 0
  let cardSteps = 0
  let wrongGhost = 0
  let gapWrong = 0
  let leaks = 0
  let peak = 0
  let gap = null
  const mOrig = new THREE.Matrix4()
  const mDup = new THREE.Matrix4()
  // Both stamps are one biased clock negated (material.js): the same start in
  // opposite directions is a fixed difference of biases.
  const wantGap = -(4096 - 1)
  let z = 0
  // A brisk 6 m/s for a minute: the scatter is sparse, and a stroll steps too few.
  for (let f = 1; f <= 60 * 72; f++) {
    z -= 6 / 72
    setPropClock(0.5 + f / 72)
    dw.update(0, EYE, z)
    for (const tile of dw.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const i = tile.ids[k]
        const tier = dw.tierAt[i]
        if (tier === prevTier[i]) continue
        if (prevTier[i] >= 0 && !dw.rim.isHidden(i)) {
          steps++
          if (prevTier[i] === dw.cardTier || tier === dw.cardTier) cardSteps++
          if (dw.fadeAt[i] < 0 && !dw.rim.isBusy(i)) cut++
        }
        prevTier[i] = tier
      }
    }
    peak = Math.max(peak, dw.fades.length)
    if (!closes()) leaks++
    for (const fade of dw.fades) {
      if (dw.batch.geoAt[fade.dup] === dw.batch.geoAt[fade.orig]) wrongGhost++
      dw.batch.getMatrixAt(fade.orig, mOrig)
      dw.batch.getMatrixAt(fade.dup, mDup)
      for (let e = 0; e < 16; e++) if (mOrig.elements[e] !== mDup.elements[e]) { wrongGhost++; break }
      gap = dw.batch.fade[fade.orig] - dw.batch.fade[fade.dup]
      if (Math.abs(gap - wantGap) > 1e-3) gapWrong++
    }
  }
  check(steps > 20 && cardSteps > 0 && steps > cardSteps, 'walking steps drawn pieces along the ladder, the card step and the mesh step among them',
    `${steps} steps, ${cardSteps} on or off the card, ${peak} dissolving at the peak`)
  check(cut === 0, 'and every one of them dissolved rather than cut',
    `${cut} steps with no ghost and no rim fade to stand in for one`)
  check(wrongGhost === 0 && gapWrong === 0,
    'every ghost wears the mesh its piece left at the piece\'s own matrix, stamped with the same start',
    `${wrongGhost} ghosts wrong, ${gapWrong} stamps off, ${gap === null ? 'n/a' : gap.toFixed(3)} apart for ${wantGap} wanted`)
  check(leaks === 0, 'and the pool closes every frame: placed + dissolving + free = pool',
    `${dw.placed} + ${dw.fades.length} + ${dw.freeCount} = ${dw.maxInstances}`)
  const t = getPropClock()
  setPropClock(t + PROP_FADE_SECONDS + 1 / 72)
  dw.update(0, EYE, z)
  check(dw.fades.length === 0 && dw.fadeTris === 0 && closes(),
    'standing still a quarter second later, every ghost is back in the pool and no triangle is counted for it',
    `${dw.fades.length} in flight, ${dw.fadeTris} triangles, ${dw.stats.used} used of ${dw.maxInstances}`)
  dw.dispose()
}

// ---------------------------------------------------------------------------
// DRIFTWOOD. Submerged ground used to be an unconditional rejection and is now a
// rate that only LOGS may draw against, which is three separate claims:
//
//   A LAKE BED GETS LOGS, and about half of what the dry rule would have put
//   there. Measured against a control with the same seed and no water at all, so
//   the denominator is the number of sites the rest of placement actually
//   offered rather than one this gate worked out for itself.
//
//   IT GETS NO STUMPS. The asymmetry is the design and it is easy to lose in a
//   refactor -- a stump standing on a lake bed is the failure mode.
//
//   A RIVER BED COUNTS AS A LAKE BED. The river-path clearance is what used to
//   keep dead wood out of a watercourse, so a log admitted to the water has to
//   be exempt from it or the riverbed stays swept clean while the lake fills up.
//   Dry ground keeps the clearance, and that is checked in the same run.
// ---------------------------------------------------------------------------
{
  console.log('\nand the drowned ground gets driftwood, not stumps')

  const field = {
    heightAt: () => 40,
    heightAndSlopeAt: () => ({ h: 40, tan: 0 }),
    snowLineAt: () => 900,
    bands: { altLo: 0, altSpan: 100 },
  }
  // A 170 m disc of lake on the origin, and a 12 m river ribbon lying straight
  // across it down the x axis. Every other placement test passes on this ground,
  // which is the point: the only thing that can reject a piece here is water.
  // Full density across the whole disc, so the share below is measured on a
  // few dozen sites rather than a thinned dozen.
  const LAKE = 170
  const RIBBON = 6
  const inLake = (x, z) => Math.hypot(x, z) < LAKE
  const inRibbon = (z) => Math.abs(z) < RIBBON
  const LAKE_WATER = { isSubmerged: (x, z) => inLake(x, z) }
  const RIVER_LAYERS = {
    ...MOCK_LAYERS,
    paths: { nearest: (x, z, kind) => (kind === 'river' ? { dist: Math.abs(z), halfWidth: RIBBON } : null) },
  }

  const run = (water, layers) => {
    const d = new Deadwood(new THREE.Scene(), field, water, layers, { seed: 21, bank: shippedBank(), cards: new LitterCards(4096), fullRadius: LAKE + 30 })
    d.place(0, 0)
    return d
  }
  const tally = (d) => {
    const t = { wetLogs: 0, wetSnags: 0, dryLogs: 0, ribbonLogs: 0, dryRibbonLogs: 0 }
    for (const tile of d.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        const log = d.isLog[d.variantAt[id]] === 1
        const x = d.instX[id]
        const z = d.instZ[id]
        if (inLake(x, z)) {
          if (log) t.wetLogs++
          else t.wetSnags++
          if (log && inRibbon(z)) t.ribbonLogs++
        } else {
          if (log) t.dryLogs++
          if (log && inRibbon(z)) t.dryRibbonLogs++
        }
      }
    }
    return t
  }

  const dry = run(MOCK_WATER, MOCK_LAYERS)
  const wet = run(LAKE_WATER, MOCK_LAYERS)
  const dryT = tally(dry)
  const wetT = tally(wet)

  check(dryT.wetLogs > 20, 'the lake bed holds enough sites to measure',
    `${dryT.wetLogs} logs land inside the ${LAKE} m disc with the water taken away`)
  check(wetT.wetLogs > 0, 'a lake bed gets driftwood',
    `${wetT.wetLogs} logs lying under water`)
  check(wetT.wetSnags === 0, 'and not one stump stands in it',
    wetT.wetSnags === 0 ? 'no standing piece is submerged' : `${wetT.wetSnags} snags underwater`)
  const share = wetT.wetLogs / dryT.wetLogs
  check(share > 0.35 && share < 0.65, 'and it keeps about half of what the dry rule would have put there',
    `${(share * 100).toFixed(0)}% of ${dryT.wetLogs}, against the half PLACEMENT.submerged asks for`)
  // EXACTLY equal, not approximately: the roll that admits a drowned log is drawn
  // last in the candidate's stream precisely so that adding it moved nothing on
  // dry land. A difference of one here means the stream shifted.
  check(wetT.dryLogs === dryT.dryLogs, 'and dry ground is placed exactly as it was',
    `${wetT.dryLogs} logs outside the lake either way`)

  const riverDry = run(MOCK_WATER, RIVER_LAYERS)
  const riverWet = run(LAKE_WATER, RIVER_LAYERS)
  const rdT = tally(riverDry)
  const rwT = tally(riverWet)

  check(rdT.ribbonLogs === 0 && rdT.dryRibbonLogs === 0,
    'the river clearance keeps dead wood out of a watercourse on dry ground',
    `${rdT.ribbonLogs + rdT.dryRibbonLogs} logs inside the ${RIBBON} m ribbon with no water under it`)
  check(rwT.ribbonLogs > 0, 'and a river BED is water, so a log may lie in it',
    `${rwT.ribbonLogs} logs in the drowned stretch of the ribbon`)
  check(rwT.dryRibbonLogs === 0, 'while the dry stretch of the same river stays clear',
    `${rwT.dryRibbonLogs} logs in the ribbon beyond the lake`)

  for (const d of [dry, wet, riverDry, riverWet]) d.dispose()
}

// --- `jag` means the same thing on every seed --------------------------------
//
// The old rim was `min(MAX_JAG, jag * lattice^3)`, which made the slider a
// CEILING: the lattice is redrawn per seed, so one stump's peaks saturated the
// clamp into a shattered top and the next stump's never got near it and came out
// a smooth cone. Nothing threw. The only symptom was that asking for "quite
// broken" got you broken on some seeds and conical on others.
//
// The second version fixed that and overshot: a cosine comb of evenly spaced,
// near-equally deep teeth is consistent and reads as a machined crown. So the
// claims below are a PAIR, and each is only meaningful with the other beside it --
// how much rim is eaten has to be steady, and how it is arranged has to not be.
//
// All of it is measured off `deadwoodRim`, which is `endT` itself rather than the
// rim recovered from a mesh: a stub tip and the bored funnel put vertices at
// heights that have nothing to do with where the wood ends.
{
  console.log('\nand a broken top is as broken as it was asked to be')

  const ANGLES = 720
  const SEEDS = 200
  const stumpP = { ...deadwoodParams('stump-3m-oak', 1), tier: 0 }
  const depthOf = (rim) => rim.reduce((a, t) => a + (1 - t), 0) / rim.length
  const rims = []
  for (let seed = 1; seed <= SEEDS; seed++) rims.push(deadwoodRim({ ...stumpP, seed }, 1, ANGLES))

  // 1. THE DEEPEST NOTCH IS EXACTLY WHAT THE SLIDER ASKED FOR, on every seed. This
  //    is the promise that replaces the old ceiling: the notch depths are a fixed
  //    ladder that always has a top rung, so `jag1` names a depth that is actually
  //    cut rather than one the seed might not reach.
  const want = MAX_JAG * Math.min(1, stumpP.jag1 / JAG_FULL)
  const deep = rims.map((rim) => Math.max(...rim.map((t) => 1 - t)))
  check(Math.min(...deep) > want - 0.002 && Math.max(...deep) < want + 0.002,
    'the deepest notch is exactly the bite jag1 names, on every seed',
    `${SEEDS} seeds all cut ${(Math.min(...deep) * 100).toFixed(1)}-${(Math.max(...deep) * 100).toFixed(1)}% of the length, against ${(want * 100).toFixed(1)}% asked for`)

  // 2. AND HOW MUCH RIM GOES ALTOGETHER stays in a band. Not near-exact, and it
  //    should not be: the splinters are unevenly spaced and unevenly broad, so
  //    which rung lands on a wide tooth moves the total. A quarter is the width of
  //    that in practice, and it is the price of not looking cut.
  const lo = Math.min(...rims.map(depthOf))
  const hi = Math.max(...rims.map(depthOf))
  const mean = rims.reduce((a, r) => a + depthOf(r), 0) / rims.length
  check(hi - lo < mean * 0.35,
    'and the rim as a whole is eaten about equally hard on every seed',
    `${SEEDS} seeds bite ${(lo * 100).toFixed(1)}-${(hi * 100).toFixed(1)}% of the length, mean ${(mean * 100).toFixed(1)}%, spread ${((hi - lo) / mean * 100).toFixed(0)}% of it`)

  // 3. AND IT SCALES. Half the slider is half the rim, which is what makes the
  //    number on the bench mean anything. Exact, because both readings share a
  //    seed and so share the whole comb -- only `bite` differs.
  const full = depthOf(deadwoodRim({ ...stumpP, jag1: JAG_FULL }, 1, ANGLES))
  const half = depthOf(deadwoodRim({ ...stumpP, jag1: JAG_FULL / 2 }, 1, ANGLES))
  check(Math.abs(half / full - 0.5) < 0.01 && full < MAX_JAG,
    'and half the slider takes half the rim',
    `${(full * 100).toFixed(1)}% at ${JAG_FULL}, ${(half * 100).toFixed(1)}% at ${JAG_FULL / 2}, under the ${(MAX_JAG * 100).toFixed(0)}% ceiling`)

  // 4. NOT A CROWN OF EVEN SPIKES, which is the whole reason for the ladder and
  //    the uneven cells. The readable test is how often a splinter is broad enough
  //    to hold TWO neighbouring vertices up at the rim: never, and every stump has
  //    a single vertex on each spike and reads as machined; always, and the notches
  //    stop registering. About half is what was asked for, and it is a property of
  //    JAG_SLAB_HI against the tier's side count, so it belongs in a gate.
  //
  //    "Up" is within a tenth of the deepest bite the slider allows -- a fixed
  //    depth rather than a per-seed one, so a savage seed cannot move the bar.
  const sides = DEADWOOD_TIERS[0].sides
  const runs = []
  for (let seed = 1; seed <= SEEDS; seed++) {
    const rim = deadwoodRim({ ...stumpP, seed }, 1, sides)
    const up = rim.map((t) => (1 - t) < want * 0.1)
    // Circular, so start the walk at a vertex that is already down -- otherwise a
    // run wrapping the seam gets counted as two short ones.
    const start = up.indexOf(false)
    if (start < 0) { runs.push(sides); continue }
    let run = 0
    let worst = 0
    for (let k = 0; k < sides; k++) {
      run = up[(start + k) % sides] ? run + 1 : 0
      if (run > worst) worst = run
    }
    runs.push(worst)
  }
  const paired = runs.filter((r) => r >= 2).length / SEEDS
  check(paired > 0.35 && paired < 0.65,
    'and about half of stumps keep two adjacent vertices up at the rim',
    `${(paired * 100).toFixed(0)}% of ${SEEDS} seeds, over ${sides} sides`)
  // ...and no more than two, which was the standing rule before "about half" was
  // added to it. Three in a row is a fifth of the ring holding station, which is
  // the conical top the whole rewrite exists to prevent.
  const worstRun = Math.max(...runs)
  check(worstRun <= 2,
    'and no more than two, ever',
    `longest run ${worstRun} of ${sides} sides over ${SEEDS} seeds`)
}

// --- a stump meets the ground as a crown of roots ---------------------------
//
// `roots` breaks the flare collar into N buttresses that alternate OUT at each
// fin and IN at each gap. It is an angular modulation of the radius field and
// costs no triangles, so the only thing that can go wrong with it is silent: get
// the period wrong against the tier's side count and the ring ALIASES, which
// does not throw, does not change the triangle count, and shows up as a base
// that wanders lopsidedly round the trunk instead of a crown.
//
// So this measures the alternation itself: build each stump twice, once with the
// crown off, pair the two vertex for vertex -- same seed, same topology, same
// order -- and read the signed radius difference round the base.
//
// ON A STRAIGHT SPINE, which is the one liberty this block takes. `bend` and
// `kink` slide each ring's CENTRE sideways, so a vertex's angle about the origin
// is not its angle about its own ring and the bins collide. The crown is an
// angular claim and a straight spine is the frame the claim is stated in.
{
  console.log('\nand a stump meets the ground as a crown of roots')

  const sides = DEADWOOD_TIERS[0].sides
  const STRAIGHT = { tier: 0, bend: 0, kink: 0 }
  const stumps = VARIANTS.filter((n) => DEADWOOD_VARIANTS[n].p.kind !== 'log')
  const bad = []
  let reach = 0
  let pinch = 0
  for (const name of stumps) {
    const p = { ...deadwoodParams(name, 7), ...STRAIGHT }
    const plain = buildDeadwood({ ...p, roots: 0 }).getAttribute('position')
    const crown = buildDeadwood(p).getAttribute('position')
    if (plain.count !== crown.count) { bad.push(`${name}: the crown changed the vertex count`); continue }

    const bins = new Array(sides).fill(0)
    for (let i = 0; i < plain.count; i++) {
      const d = Math.hypot(crown.getX(i), crown.getZ(i)) - Math.hypot(plain.getX(i), plain.getZ(i))
      if (Math.abs(d) < 1e-5) continue
      const ang = (Math.atan2(plain.getZ(i), plain.getX(i)) + Math.PI * 2) % (Math.PI * 2)
      const k = Math.round((ang / (Math.PI * 2)) * sides) % sides
      if (Math.abs(d) > Math.abs(bins[k])) bins[k] = d
      reach = Math.max(reach, d)
      pinch = Math.min(pinch, d)
    }

    // Every side has to have moved -- a zero bin is an aliased ring, which is the
    // exact failure this block is here for.
    const dead = bins.filter((d) => d === 0).length
    if (dead > 0) { bad.push(`${name}: ${dead} of ${sides} sides did not move at all`); continue }
    // ...and the sign has to flip TWICE PER ROOT, once on the way out of each fin
    // and once on the way back in. That is what "alternates in and out" means, and
    // it is the number that goes wrong under aliasing: sample five roots on a side
    // count they do not divide and the fins land at a different phase in every
    // lobe, so some lobes lose one of their two crossings entirely.
    //
    // Not `flips === sides`, which was the same claim back when there were exactly
    // two samples per root. Fifteen sides over five roots gives three, so a lobe
    // reads (out, in, in) and one of its three steps is flat.
    const wanted = 2 * Math.round(DEADWOOD_DEFAULTS.roots)
    let flips = 0
    for (let k = 0; k < sides; k++) if (Math.sign(bins[k]) !== Math.sign(bins[(k + 1) % sides])) flips++
    if (flips !== wanted) bad.push(`${name}: ${flips} sign changes round the base, wanted ${wanted}`)
  }

  check(stumps.length > 0, 'found stumps to measure', `${stumps.length} standing variants`)
  check(bad.length === 0, 'the base alternates out and in, once per root, on every stump',
    bad.length === 0 ? `${sides} sides, ${DEADWOOD_DEFAULTS.roots} roots, ${2 * DEADWOOD_DEFAULTS.roots} sign changes round the base`
      : bad.slice(0, 3).join('; '))
  // And it is a real displacement rather than a millimetre nobody would see.
  check(reach > 0.05 && pinch < -0.005,
    'and the fins reach out while the gaps pinch in',
    `out ${(reach * 100).toFixed(1)} cm, in ${(pinch * 100).toFixed(1)} cm, on ${stumps.join(', ')}`)

  // A LOG HAS NO CROWN. Buttresses are what a trunk does where it dives into
  // soil; a piece broken out of the middle of one never had them, and a ring of
  // fins on the end of something lying on its side reads as a cog.
  const logs = VARIANTS.filter((n) => DEADWOOD_VARIANTS[n].p.kind === 'log')
  let moved = 0
  for (const name of logs) {
    const p = { ...deadwoodParams(name, 7), tier: 0 }
    const a = buildDeadwood({ ...p, roots: 0 }).getAttribute('position').array
    const b = buildDeadwood(p).getAttribute('position').array
    for (let i = 0; i < a.length; i++) moved = Math.max(moved, Math.abs(a[i] - b[i]))
  }
  check(logs.length > 0 && moved === 0, 'and a fallen log grows none',
    `${logs.length} log variants, all identical with the crown forced off`)
}

{
  console.log('\nit lies on the ground the terrain draws, and follows when that is redrawn')
  const flat = { heightAt: () => 40, heightAndSlopeAt: () => ({ h: 40, tan: 0 }), snowLineAt: () => 900, bands: { altLo: 0, altSpan: 100 } }
  const make = (f, ground) => {
    const dw = new Deadwood(new THREE.Scene(), f, MOCK_WATER, MOCK_LAYERS, { seed: 11, bank: shippedBank(), cards: new LitterCards(4096), ground })
    dw.place(0, 0)
    return dw
  }
  const ground = movingGround(() => 40, LIFT_A)
  const bed = make(flat, ground), onA = make(raised(flat, LIFT_A), null), onB = make(raised(flat, LIFT_B), null)
  const ids = idsOf(bed)
  const gapA = matrixGap(THREE, bed.batch, onA.batch, ids)
  check(ids.length > 20 && gapA < 1e-4, 'grown, every log and stump lies as one on that ground would, pitch and all', `${ids.length} pieces, off by ${gapA.toFixed(4)}`)
  ground.redraw(LIFT_B)
  bed.update(0, 41.6, 0)
  const gapB = matrixGap(THREE, bed.batch, onB.batch, ids)
  check(gapB < 1e-4, 'and again once the ground is redrawn', `off by ${gapB.toFixed(4)}`)
  // Redrawn only past the edge of the tile a log was seeded in, where one end of it lies.
  const poking = [...bed.tiles.values()].flatMap((t) => [...t.ids.subarray(0, t.n)].map((id) => ({ id, edge: (t.tx + 1) * DEADWOOD_TILE })))
    .find(({ id, edge }) => bed.instX[id] + Math.abs(Math.sin(bed.instYaw[id])) * bed.instHalf[id] > edge + 0.3)
  if (!poking) throw new Error('no log in this seed crosses its tile\'s edge')
  const was = new THREE.Matrix4(), is = new THREE.Matrix4()
  bed.batch.getMatrixAt(poking.id, was)
  ground.redraw((x, z) => LIFT_B(x, z) - 1, (x) => x > poking.edge)
  bed.update(0, 41.6, 0)
  bed.batch.getMatrixAt(poking.id, is)
  check(!was.equals(is), 'a log tips when only the ground under its end is redrawn')
  bed.dispose(); onA.dispose(); onB.dispose()
}

// ---------------------------------------------------------------------------

console.log(`\n${failures === 0 ? 'all deadwood checks passed' : `${failures} FAILED`}\n`)
process.exit(failures === 0 ? 0 : 1)
