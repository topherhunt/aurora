// Node-side gates for the forest (src/props/tree.js, src/props/tree-bank.js,
// src/v2/render/trees.js, DESIGN.md §5).
//
//   node scripts/check-trees.mjs
//
// A tree is the only prop in the world that the player sees at every range at
// once -- one at 12 m with its bark readable, three hundred at 60 m, forty
// thousand out to the horizon -- so almost everything below is a failure that
// is invisible in a screenshot of one tree and ruinous across a hillside of
// them. In the order they cost the most:
//
//   THE COARSE MESH STOPS BEING THE SAME TREE. treeLod(p, 1) is tree.js's
//   coarse tier, and it is LOD0 with cheaper WOOD and nothing else: a 3-sided
//   trunk, one fin per limb, the same card per spray. Two
//   parameters move and no count does, so buildTree walks an identical rng
//   stream and lays out an identical tree, which is what makes the swap at 12 m
//   invisible. The moment a count moves, the crown moves with it: the note this
//   replaced records a bundled coarse crown coming out 45% wider than its LOD0
//   one on aspen, which reads as every distant tree inflating as you walk away
//   from it. Nothing throws. So the two are compared VERTEX BY VERTEX here
//   rather than argued from the parameters.
//
//   THE TRIANGLE LAW DRIFTS AWAY FROM THE BUILDER. resolveTree is the one place
//   the law lives, the previewer's budget panel prints it, and the bank sizes
//   itself from it -- so if it disagrees with what buildTree actually emits, the
//   forest costs a different number of triangles than every report about it
//   says. The law is re-derived here from its own docblock and checked against
//   the INDEX COUNT of the built geometry, for every species, at LOD0 and at the
//   coarse mesh alike.
//
//   THE PASTED-IN ART MEASUREMENTS DRIFT AWAY FROM THE ART. `sprayStemU` and
//   `sprayStemV` are where a leaf cut grows from, measured off the shipped PNG
//   and typed into the species table, and they are what puts a card's stem on
//   its twig. Re-cut the art and they still describe the old cut: every spray in
//   the forest hangs a few centimetres off its own branch, nothing throws, and
//   one tree up close looks fine. So they are re-derived from public/trees/*.png
//   at the alpha test's own threshold rather than trusted.
//
//   THE CROWN'S PROPORTIONS STOP BEING PROPORTIONS. Three rules that are
//   arithmetic on the parameters and hold at every seed -- a branch is never
//   fatter than the trunk it leaves (`branchOfTrunk`), a terminal spray seats on
//   wood with a radius rather than on the point of a cone (`sprayTipBack`), and
//   the leader cards are smaller than the crown under them (`apexScale`). Each
//   was a visible wrongness before its knob existed, and each would come back
//   silently, so the branch plan is walked here the way buildTree walks it and
//   the count of branches the cap BITES on is gated -- a walk that has drifted
//   from the generator finds a cap that is satisfied on a tree nobody builds.
//
//   THE THINNING LAW STOPS HOLDING. FULL_RADIUS / d is what buys the 1.5 km
//   horizon: it makes the instance count linear in the radius instead of
//   quadratic, ~37k instead of ~353k. It is spread across a quantised level
//   table, a per-tile nearest-corner distance and a per-candidate rank, and any
//   of the three drifting gives a forest that is merely thinner or merely more
//   expensive, neither of which reads as wrong. So it is measured on the placed
//   instances, and separately on the DRAWN ones -- the tile quantisation
//   deliberately over-keeps and the per-instance rim dissolve is what puts the
//   density back, so only the second of those two populations follows the law.
//
//   THE FAR CARD QUIETLY GOES BACK TO BEING A QUAD. The last tier holds tens of
//   thousands of instances, so it IS the forest's triangle bill, and a variant
//   that reaches buildImpostorCard without a `billboardTri` falls back to a quad
//   and doubles that bill without anything looking wrong. The one triangle also
//   carries three contracts a quad does not: uvs strictly inside the unit square
//   (the array is RepeatWrapping), a footprint symmetric about u = 0.5 (because
//   billboardVertex mirrors u per instance), and an exactly vertical normal,
//   which is the whole of what tells the shader to spin it. All four are checked
//   on the built geometry rather than on the species table.
//
//   THE LADDER STOPS BEING THE SHAPE BOTH FILES THINK IT IS. tree-bank.js
//   decides how many tiers there are and trees.js LOD_BANDS decides where their
//   boundaries sit, and neither file imports the other. LOD_BANDS has to have
//   exactly one entry per tier boundary: one too few and the last tier is
//   unreachable -- the coarsest and by far the most numerous tier in the forest
//   simply never draws -- one too many and update() indexes past the ladder. So
//   the tier count, the band count and each tier's triangle cost are all pinned
//   here. Same shape of check as the grass's, and the same silent failure.
//
//   Y_SQUASH STOPS BEING A SQUASH. The bands are ellipsoids because instY is the
//   tree's ROOT and the tree is not: without it a player on a ledge 9 m above a
//   stand looks down at billboards. It has to be a strict promotion -- it may
//   never push an instance to a coarser tier than a plain sphere would -- and it
//   has to be nearly inert at eye height, or it silently widens every band and
//   the near count with it.
//
//   THE ATTRIBUTE LAYOUT DRIFTS. Every bank geometry shares one material and
//   one program, and the bank welds two generators' output -- prop-layout wood,
//   Lambert-layout crown -- into that program's layout, `color` included, so a
//   stray `uv` or a missing `color` is a boot failure for the entire forest.

import { readFileSync } from 'node:fs'

import * as THREE from 'three'

import {
  TREE_DEFAULTS, TREE_SPECIES, treeLod, resolveTree, buildTree, crownProfile,
} from '../src/props/tree.js'
import { buildTreeBank, buildPhotoTree, treeVariants, treeImpostorLayers, plantedSpecies, TREE_BANK_SPECIES } from '../src/props/tree-bank.js'
import { composeTreeClump, clumpSubjectExtents, clumpSeed } from '../src/props/tree-clump.js'
import { buildImpostorCard } from '../src/props/impostor.js'
import {
  CARD_UP_MARK, FACADE_UP, PROP_FADE_SECONDS, setPropClock, getPropClock, setPropCoverageAt, setPropFadeTimerAt, setPropSolidAt, setDissolves, FADE_DECODE,
} from '../src/material.js'
import { Trees, TREE_TUNING, TRUNK_STRIDE } from '../src/v2/render/trees.js'
import { TREELINE, snowZoneAt } from '../src/v2/layers/forest.js'
import { treeKey } from '../src/v2/felling.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'
import { ROCK_STAND_MIN } from '../src/v2/render/rocks.js'
import { RIM_AT } from '../src/v2/render/rim.js'
import { GRASS_TUNING } from '../src/v2/render/grass.js'
import { CLUMP_VARIANTS, LAYER_COUNT, IMAGE_LAYERS, buildTextureArray } from '../src/textures.js'
import { readPng } from '../tools/props/png.mjs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}
const note = (label, detail = '') => {
  console.log(` note  ${label}${detail ? `   ${detail}` : ''}`)
}
const near = (a, b, tol) => Math.abs(a - b) <= tol
const pct = (v) => `${(v * 100).toFixed(2)}%`

const { DENSITY, FULL_RADIUS, DRAW_RADIUS, LOD_BANDS, LOD_HYSTERESIS, Y_SQUASH,
  TILE, QUANT, NEAR_MARGIN, PLACEMENT, PLACEMENT_CELL, SCALE, STRETCH, SINK_M, SHORE_SINK, BIOME,
  CLUMP_FULL_TO, CLUMP_TREES, CLUMP_MIN_KEEP, CARD_TILT } = TREE_TUNING

const species = Object.keys(TREE_SPECIES)

// The bank's own paramsFor, and it has to stay the bank's: leafLayer, barkLayer
// and impostorLayer live at the TOP of a species entry rather than inside its
// `.params`, so spreading only `.params` silently builds every species with
// TREE_DEFAULTS.leafLayer and the foliage comparison below finds nothing to
// compare.
const paramsFor = (s, seed, size = 1) => {
  const sp = TREE_SPECIES[s]
  const base = { ...TREE_DEFAULTS, ...sp.params }
  return {
    ...base,
    leafLayer: sp.leafLayer,
    barkLayer: sp.barkLayer,
    height: base.height * size,
    seed,
  }
}

// WHAT EVERY PROBE BELOW IS CHECKED AGAINST BEFORE IT IS BELIEVED. The failure
// paramsFor's note describes does not throw: a harness that spread `sp` instead
// of `sp.params` builds four copies of the DEFAULT tree, and every number it
// then prints is a plausible measurement of the wrong plant, sitting comfortably
// inside whatever tolerance was written for the right one. These are the
// triangle counts pine, oak, birch and aspen actually build at seed 7 and their
// own heights, so a harness that has stopped measuring the species says so here
// rather than passing three sections later.
const LOD0_TRIS = { pine: 819, oak: 543, birch: 377, aspen: 459 }

// --- 1. the triangle law ----------------------------------------------------
//
// Re-derived from resolveTree's docblock rather than imported from it, so this
// gates the LAW and not resolveTree's arithmetic against itself. Both are then
// checked against the built mesh, which is the only number the GPU ever sees.

console.log('\n-- the triangle law --')

{
  const cone = (n, r) => (n >= 3 ? n * ((Math.max(1, Math.round(r)) - 1) * 2 + 1) : 0)
  const limb = (n, r) => (Math.round(n) === 1 ? 1 : cone(Math.round(n), r))
  const lawTris = (p, r) => {
    const trunk = p.trunkRadius > 0 ? cone(Math.max(3, Math.round(p.trunkSides)), p.trunkRings) : 0
    // A spur is a fixed two-face wedge, not a cone -- its underside is never
    // drawn, so no `cone` term applies. LOD0 only: treeLod sets `roots` to 0, so
    // this is the whole of what the coarse tier DELETES rather than draws
    // cheaper.
    const root = p.trunkRadius > 0 && p.rootWidth > 0
      ? Math.max(0, Math.round(p.roots)) * 2
      : 0
    const branch = r.limbs * limb(p.branchSides, p.branchRings)
    const foliage = r.bundleTris > 0
      ? r.bundleTris
      : (r.limbs * r.sprays + r.apexSprays) * r.cardTris
    return trunk + root + branch + foliage
  }

  for (const s of species) {
    const p0 = paramsFor(s, 7)
    const p1 = treeLod(p0, 1)
    const r0 = resolveTree(p0)
    const r1 = resolveTree(p1)
    const g0 = buildTree(p0)
    const g1 = buildTree(p1)
    const a0 = g0.index.count / 3
    const a1 = g1.index.count / 3

    check(a0 === LOD0_TRIS[s],
      `${s} still builds the ${LOD0_TRIS[s]} LOD0 triangles every probe here is measured at`,
      `built ${a0} at seed 7 and ${p0.height} m`)
    check(r0.bundleTris === 0, `${s} LOD0 draws its crown as one card per spray`,
      `bundleTris ${r0.bundleTris}, ${r0.sprayTris} card triangles`)
    check(r1.bundleTris === 0 && r1.sprayTris === r0.sprayTris,
      `${s} LOD1 draws the same card per spray LOD0 does`,
      `bundleTris ${r1.bundleTris}, ${r1.sprayTris} card triangles against LOD0's ${r0.sprayTris}`)
    check(lawTris(p0, r0) === r0.triangles && r0.triangles === a0,
      `${s} LOD0 builds exactly the triangles the law predicts`,
      `law ${lawTris(p0, r0)}, resolveTree ${r0.triangles}, built ${a0}`)
    check(lawTris(p1, r1) === r1.triangles && r1.triangles === a1,
      `${s} LOD1 builds exactly the triangles the law predicts`,
      `law ${lawTris(p1, r1)}, resolveTree ${r1.triangles}, built ${a1}`)
    // The shape of the LOD1 bill, spelled out: a 3-sided trunk, one fin per
    // limb, and the crown LOD0 draws, untouched. The whole saving is wood, and
    // that is deliberate -- the cards are the tree's silhouette at 8 to 22.5 m and
    // there is no cheaper way to draw them that is still the same plant.
    check(r1.triangles === r1.trunkTris + r1.limbs + r1.sprayTris
      && r1.trunkTris === 3 && r1.sprayTris === r0.sprayTris && r1.rootTris === 0,
      `${s} LOD1 costs trunk 3 + one fin per limb + LOD0's own crown, and no roots`,
      `3 + ${r1.limbs} + ${r1.sprayTris} = ${r1.triangles}, roots ${r1.rootTris}`)
    // The root crown, which only LOD0 has: a flare the player stands next to,
    // gone by the 12 m where the coarse tier takes over. Gated as a real cost
    // rather than a free one -- 10 triangles is 1.2% of a pine and 2.8% of a
    // birch, and it is the only part of the tree that is mostly under the soil.
    check(r0.rootTris > 0 && r0.rootTris === r0.roots * 2 && a0 - a1 > r0.rootTris,
      `${s} grows a LOD0-only root crown for ${r0.rootTris} triangles`,
      `${r0.roots} spurs x 2, the wedge's two flanks with no underside`)
    // A wood-only saving is a MODEST saving, and the band is set from what the
    // bank actually measures: 1.22x on a big oak, which carries few fat limbs,
    // to 1.58x on a sapling, whose trunk is most of its bill. A ratio under 1.15
    // is a tier not worth its own draw; over 1.75 is foliage that has started
    // going missing, which is the failure this pairs with the foliage check
    // above to catch.
    check(a0 / a1 > 1.15 && a0 / a1 < 1.75, `${s} LOD1 is between 1.15x and 1.75x cheaper than LOD0`,
      `${a0} -> ${a1}, ${(a0 / a1).toFixed(2)}x`)

    // Same number at both levels, and here that is not merely by construction:
    // the two tiers draw the same cards, so a spray that changed size between
    // them would be the same leaf growing as the player walks towards it.
    check(r0.sprayMetres === r1.sprayMetres, `${s} asks for the same spray size at LOD0 and LOD1`,
      `${r0.sprayMetres} m, built ${g0.userData.tree.sprayMetres.toFixed(4)} / ` +
      `${g1.userData.tree.sprayMetres.toFixed(4)} m after the rescale`)

    g0.dispose()
    g1.dispose()
  }
}

// --- 1b. the trunk is not a pole --------------------------------------------
//
// `trunkLobe` exists so a trunk you walk up to is not a lathe-turned cone. What
// has to be true of it: the base ring is genuinely out of round, by about the
// amplitude asked for and not more; NO TWO TREES ARE OUT OF ROUND THE SAME WAY,
// which is the whole point and is what a single hardcoded profile would fail;
// and the lobes are SMOOTH around the ring rather than aliased into spikes,
// which is the failure a harmonic above the sampling rate produces and is the
// one that would read as a modelling bug rather than as wood.

console.log('\n-- the trunk is not a pole --')

{
  // The trunk cone is built first and its base ring is the first `sides + 1`
  // vertices, the last of which is the duplicated seam. Reading them directly is
  // the only way to see the built skin rather than the parameter.
  const baseRing = (p) => {
    const g = buildTree(p)
    const pos = g.attributes.position.array
    const sides = Math.max(3, Math.round(p.trunkSides))
    const r = []
    for (let k = 0; k < sides; k++) r.push(Math.hypot(pos[k * 3], pos[k * 3 + 2]))
    g.dispose()
    return r
  }
  const spread = (r) => {
    const mean = r.reduce((a, b) => a + b, 0) / r.length
    return { mean, lo: Math.min(...r) / mean, hi: Math.max(...r) / mean }
  }

  for (const s of species) {
    const p = paramsFor(s, 7)
    const r = baseRing(p)
    const sp = spread(r)
    check(sp.hi - sp.lo > 0.12 && sp.hi - sp.lo < 2.2 * p.trunkLobe,
      `${s}'s trunk is out of round, by about what trunkLobe asked for`,
      `x${sp.lo.toFixed(3)} to x${sp.hi.toFixed(3)} of the mean, at trunkLobe ${p.trunkLobe}`)

    // THE ALIASING TEST IS A COUNT OF TURNS, not a step size. A profile of
    // harmonics up to `top` turns from swelling to hollowing 2 x top times
    // around the ring and no more, whatever its amplitude; one aliased past the
    // sampling rate turns at nearly every corner, because that is what "the
    // ring cannot represent this harmonic" looks like in the vertices. The step
    // size cannot separate those on its own -- 2*pi*n*A/sides is already ~15% of
    // the radius for the FUNDAMENTAL at this amplitude, which is a real slope
    // and what a swollen trunk should have -- so it is here only as the upper
    // bound an alternating in-out ring would blow through.
    const top = Math.max(2, Math.floor(r.length / 3))
    let turns = 0
    let worst = 0
    for (let k = 0; k < r.length; k++) {
      const d0 = r[(k + 1) % r.length] - r[k]
      const d1 = r[(k + 2) % r.length] - r[(k + 1) % r.length]
      if (d0 * d1 < 0) turns++
      worst = Math.max(worst, Math.abs(d0) / sp.mean)
    }
    check(turns <= 2 * top && worst < 1.3 * p.trunkLobe,
      `${s}'s lobes are a smooth profile rather than a ring aliased into spikes`,
      `${turns} turns around ${r.length} corners (a profile capped at harmonic ${top} may have ${2 * top}), worst step ${(worst * 100).toFixed(1)}% of the radius`)
  }

  // Two trees, same species, different seed. Identical rings would mean the
  // profile is a constant dressed up as a draw.
  const a = baseRing(paramsFor('oak', 7))
  const b = baseRing(paramsFor('oak', 11))
  let same = 0
  for (let k = 0; k < a.length; k++) if (Math.abs(a[k] - b[k]) < 1e-4) same++
  check(same < a.length / 3, 'two oaks at two seeds are out of round differently',
    `${same} of ${a.length} corners agree to 0.1 mm`)

  // And the coarse tier, whose 3-sided trunk cannot carry a lobe without
  // turning into a spike. `sides >= 6` in buildTree is what stops it; if that
  // guard goes, this ring comes back wildly uneven.
  const coarse = baseRing(treeLod(paramsFor('oak', 7), 1))
  const cs = spread(coarse)
  check(cs.hi - cs.lo < 1e-6, 'and LOD1\'s three-sided trunk is left perfectly round',
    `x${cs.lo.toFixed(4)} to x${cs.hi.toFixed(4)}`)
}

// --- 2. the coarse mesh nests inside LOD0 -----------------------------------
//
// The strong form of the nesting claim tree-bank.js's header makes about the two
// mesh tiers, and the reason the 12 m swap is not a pop: LOD1 must be the SAME
// TREE as LOD0 -- not a similar one, not one within a tolerance -- because
// treeLod moves nothing that feeds the layout and buildTree is deterministic in
// its seed. Foliage only: the trunk and branches legitimately differ, since that
// is the whole of what the level changes.
//
// Positions are divided by userData.tree.height before they are compared. The
// rescale loop drives both builds to the requested height so the ratio is 1 in
// practice, but a build that quietly came out at a different size would show up
// as a shape difference rather than as an offset, which is the harder failure
// to see.

console.log('\n-- the coarse mesh nests inside LOD0 --')

{
  const foliage = (geo, leafLayer) => {
    const pos = geo.attributes.position
    const layer = geo.attributes.texLayer
    const h = geo.userData.tree.height
    const out = []
    for (let i = 0; i < pos.count; i++) {
      if (layer.getX(i) !== leafLayer) continue
      out.push(pos.getX(i) / h, pos.getY(i) / h, pos.getZ(i) / h)
    }
    return out
  }

  for (const s of species) {
    let counts = true
    let worst = 0
    let verts = 0
    for (let k = 0; k < 8; k++) {
      const p = paramsFor(s, 1 + k * 101)
      const g0 = buildTree(p)
      // Nothing to undo: treeLod makes no foliage change at all, so what is
      // left is the trunk and branch coarsening, which cannot touch a leaf.
      const g1 = buildTree(treeLod(p, 1))
      const a = foliage(g0, p.leafLayer)
      const b = foliage(g1, p.leafLayer)
      verts = a.length / 3
      if (a.length !== b.length) { counts = false; break }
      for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]))
      g0.dispose()
      g1.dispose()
    }
    check(counts && verts > 0 && worst === 0,
      `${s} lays out an identical crown at LOD0 and at LOD1, over 8 seeds`,
      `${verts} foliage vertices, worst drift ${worst.toExponential(1)} of a tree height`)
  }
}

// --- 3. crown and height parity ---------------------------------------------
//
// What the nesting buys, measured as a size rather than as a vertex list. LOD1
// has to be the same tree WIDE and TALL as LOD0, because the bank frames every
// tier on tier 0's crownWidth and tier 0's height and never measures the others,
// and a swap that changes a tree's size is the one an eye catches instantly.
//
// BOTH ARE GATED AS EXACT, and that is a stronger promise than it looks. Height
// is exact because the same rescale loop drives both builds to the requested
// metre. Width is exact because the crown is not resampled at this tier -- it is
// the identical card list, so its bounding box is the identical box. This is
// what the tier that was withdrawn could not do: a bundled crown SAMPLES the
// sprays (60 corners against hundreds of cards), so it came out 1% narrow on
// oak, 6% narrow on pine, and needed a 4-to-8% tolerance and a paragraph
// defending it. Zero needs neither. If either number ever comes off zero, some
// count has started moving inside treeLod and the rng streams have parted.

console.log('\n-- crown and height parity --')

for (const s of species) {
  const d = []
  let worstHeight = 0
  // Swept across heights as well as seeds even though the bank now ships one
  // height per species: the parity is a property of treeLod's rng streams, and a
  // sweep that only ever asks at the shipped height would not notice a rescale
  // that had started depending on it.
  for (const size of [0.5, 1.0, 1.5]) {
    for (let k = 0; k < 16; k++) {
      const p = paramsFor(s, 3 + k * 101, size)
      const g0 = buildTree(p)
      const g1 = buildTree(treeLod(p, 1))
      d.push(g1.userData.tree.crownWidth / g0.userData.tree.crownWidth - 1)
      worstHeight = Math.max(worstHeight,
        Math.abs(g1.userData.tree.height / g0.userData.tree.height - 1))
      g0.dispose()
      g1.dispose()
    }
  }
  const worstWidth = d.reduce((a, b) => Math.max(a, Math.abs(b)), 0)
  check(worstWidth === 0, `${s} LOD1 crowns are exactly as wide as LOD0's`,
    `worst ${pct(worstWidth)} over ${d.length} builds`)
  check(worstHeight === 0, `${s} stands exactly as tall at LOD1 as at LOD0`,
    `worst ${pct(worstHeight)} over ${d.length} builds`)
}

// --- 4. the stem numbers match the art they were measured from --------------
//
// `sprayStemU` and `sprayStemV` say where in a leaf cut the spray actually grows
// from, and they are the whole of what hangs a card on its twig rather than a
// few centimetres off to one side of it and above it -- the long version is at
// sprayStemU in tree.js. They are MEASURED off the shipped PNGs and pasted into
// the species table, which makes them the one kind of number that goes wrong
// without anything going wrong: re-cut the art and the params still describe the
// old cut, and every spray on every tree in the forest slides off its branch by
// however far the stem moved. Nothing throws, nothing looks broken up close, and
// a hillside reads as slightly loose.
//
// So they are re-derived here from public/trees/*.png and compared with what
// tree.js ships. Each half of the derivation, and why it is that and not the
// obvious alternative:
//
//   THRESHOLD 128, because the prop material's alphaTest is 0.5 and a texel the
//     alpha test discards is not part of the art. That is most of the reason ash
//     lands as far up as v 0.203: its bottom fifth is a stalk two texels wide,
//     which is opaque and is nowhere near a tenth of a full row.
//   ROW 0 IS v = 0, AND IT IS THE STEM END, because textures.js writes file rows
//     straight into the layer with no flip. Reading the image the other way up
//     yields four perfectly plausible numbers measured off the TIP of each cut.
//   stemV is the first row (from the stem up) carrying a tenth of the widest
//     row: where the cut stops being a stalk and starts being a spray.
//   stemU is the opaque-count-weighted mean u of the rows BELOW the first one
//     carrying a quarter of the widest -- the stalk and the first leaves, which
//     is the part that has to meet the wood. Weighting the whole cut instead
//     would measure where the spray's mass ended up, which is a different
//     question and would move with a leaf on one side.

console.log('\n-- the stem numbers match the art --')

{
  // Rows of the cut, at the alpha test's own threshold: how many texels each row
  // keeps and where across the card they sit.
  const stemOf = (file) => {
    const png = readPng(new URL(`../public/${file}`, import.meta.url).pathname)
    if (png.channels !== 4) throw new Error(`${file}: ${png.channels} channels, expected RGBA`)
    const { width, height, data } = png
    const n = new Array(height).fill(0)
    const meanU = new Array(height).fill(0)
    for (let y = 0; y < height; y++) {
      let opaque = 0
      let sumU = 0
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] < 128) continue
        opaque++
        sumU += (x + 0.5) / width
      }
      n[y] = opaque
      meanU[y] = opaque > 0 ? sumU / opaque : 0
    }
    const max = Math.max(...n)
    let v = 0
    for (let y = 0; y < height; y++) if (n[y] >= 0.10 * max) { v = y / height; break }
    let body = height
    for (let y = 0; y < height; y++) if (n[y] >= 0.25 * max) { body = y; break }
    let weighted = 0
    let weight = 0
    for (let y = 0; y < body; y++) { weighted += meanU[y] * n[y]; weight += n[y] }
    return { u: weight > 0 ? weighted / weight : 0.5, v, width, height, max, body }
  }

  for (const s of species) {
    const p = paramsFor(s, 7)
    const file = IMAGE_LAYERS[p.leafLayer]
    check(!!file, `${s} hangs its foliage on a layer that comes from a PNG`, `layer ${p.leafLayer}`)
    const m = stemOf(file)
    check(near(m.u, p.sprayStemU, 0.02) && near(m.v, p.sprayStemV, 0.02),
      `${s} ships the stem the art has, within 0.02 of both`,
      `${file} ${m.width}x${m.height}: art u ${m.u.toFixed(3)} v ${m.v.toFixed(3)}, ` +
      `param u ${p.sprayStemU} v ${p.sprayStemV}, widest row ${m.max} texels, ` +
      `body from row ${m.body}`)
  }
}

// --- 5. the crown's proportions ---------------------------------------------
//
// Three shape rules that hold at every seed and every size because they are
// arithmetic on the parameters rather than anything the rng touches, and three
// failures that are invisible in a screenshot of one tree.
//
//   A BRANCH THICKER THAN ITS TRUNK. `branchWidth` sizes a limb off its own
//     length, which is the right instinct and the wrong shape: the trunk is a
//     cone closing to a point while `crownProfile` puts the LONGEST branches
//     around the middle, so the two curves cross. `branchOfTrunk` is the cap,
//     and the count of branches it BITES on is the number with teeth here -- if
//     the plan walk below drifts away from buildTree's, the cap still looks
//     satisfied while measuring a tree nobody builds. Those counts are tree.js's
//     own, recorded at branchOfTrunk before the cap went in.
//   A TERMINAL SPRAY ON A POINT. `sprayTipBack` seats the end card short of the
//     tip because the apex of a cone has no radius, and a card hung there has
//     nothing but a point to touch and reads as floating in front of the branch.
//     What matters is that the wood it backs up to has a real radius on the
//     thinnest species too, not just on a pine.
//   A LEADER SHOOT THAT DWARFS THE CROWN. The apex cards are the only ones that
//     skip `sprayTaper`, so at `apexScale` 1 they come out full size against
//     limb tips already cut to a third of it -- on a pine roughly three times
//     its tips, which is the case that put the knob there.
//
// The plan walk is buildTree's, with the ONE substitution its own comment allows:
// a scattered crown (whorlSize 0) draws its height from the rng, and the
// half-step of the even cases is used instead so this is a statement about the
// species rather than about seed 7. Pine is the only species that scatters, and
// the profile is smooth in t, so the bite count is the same either way.

console.log('\n-- the crown\'s proportions --')

// tree.js's branchOfTrunk note, which recorded what each species did BEFORE the
// cap existed. A different number here means this walk and buildTree's have
// parted company -- fix the walk, not the number.
const CAP_BITES = { pine: 3, oak: 6, birch: 11, aspen: 11 }

{
  const branchPlan = (p) => {
    const R = resolveTree(p)
    const n = R.branches
    const whorl = Math.max(0, Math.round(p.whorlSize))
    const whorls = Math.max(1, Math.ceil(n / Math.max(1, whorl)))
    const plan = []
    for (let i = 0; i < n; i++) {
      const wi = Math.floor(i / Math.max(1, whorl))
      const t = whorl > 1 ? (wi + 0.5) / whorls : (i + 0.5) / n
      const f = p.firstBranch + t * (1 - p.firstBranch)
      const prof = crownProfile(t, p.crownPeak, p.crownFullness)
      const length = p.branchLength * (p.branchMin + (1 - p.branchMin) * prof)
      // Sized off its own length, capped at its share of the trunk radius where
      // it leaves it -- buildTree's own line, and `radiusAt` is linear to zero.
      const own = length * p.branchWidth
      const cap = p.trunkRadius * (1 - f) * p.branchOfTrunk
      plan.push({ t, f, length, own, cap, baseRadius: Math.min(own, cap) })
    }
    return plan
  }

  check(TREE_DEFAULTS.sprayTipBack > 0 && TREE_DEFAULTS.sprayTipBack < 1,
    'a terminal card is seated short of the tip and still on its own limb',
    `sprayTipBack ${TREE_DEFAULTS.sprayTipBack}`)

  for (const s of species) {
    const p = paramsFor(s, 7)
    const plan = branchPlan(p)
    const over = plan.filter((b) => b.baseRadius > b.cap + 1e-12).length
    const bites = plan.filter((b) => b.own > b.cap).length

    check(over === 0, `${s} grows no branch thicker than its share of the trunk it leaves`,
      `${plan.length} branches, ${over} over ${p.branchOfTrunk} of the trunk radius at their own height`)
    check(bites === CAP_BITES[s],
      `${s} has the cap bite on the ${CAP_BITES[s]} of ${plan.length} branches tree.js measured`,
      `${bites}/${plan.length} sized off their own length would be fatter than the wood`)

    // The longest branch is the one carrying the most foliage and the one whose
    // terminal card is furthest from anything else, so it is where a spray
    // hanging off a point would show first.
    const longest = plan.reduce((m, b) => (b.length > m.length ? b : m), plan[0])
    const seatMm = longest.baseRadius * p.sprayTipBack * p.height * 1000
    check(seatMm > 5, `${s} seats its terminal spray on wood at least 5 mm thick`,
      `longest branch ${(longest.length * p.height).toFixed(2)} m, ` +
      `base radius ${(longest.baseRadius * p.height * 1000).toFixed(1)} mm, ` +
      `${seatMm.toFixed(1)} mm at the seat ${p.sprayTipBack} back from the tip`)

    // The apex cards skip the taper, so the size to beat is a limb spray at
    // grade 1 -- its size where the limb leaves the trunk, which is the biggest
    // card the crown carries.
    const R = resolveTree(p)
    const apex = R.sprayMetres * p.apexScale
    const atBase = R.sprayMetres
    const atTip = R.sprayMetres * p.sprayTaper
    check(p.apexScale < 1 && apex < atBase,
      `${s} gives its leader cards less reach than the biggest spray under them`,
      `apexScale ${p.apexScale}: ${apex.toFixed(2)} m against ${atBase.toFixed(2)} m at a limb's base ` +
      `and ${atTip.toFixed(2)} m at its tip, so ${(apex / atTip).toFixed(2)}x a tip ` +
      `where full size was ${(atBase / atTip).toFixed(2)}x`)
  }
}

// --- 6. the bank ------------------------------------------------------------

console.log('\n-- bank --')

const bank = buildTreeBank({ billboard: true })
const variants = treeVariants()
const bankSpecies = plantedSpecies()

{
  check(bank.variants.length === bankSpecies.length,
    'the bank is exactly one variant per planted species', `${bank.variants.length} variants: ${bankSpecies.join(', ')}`)
  // The forest is pine-only until the broadleaf crowns look right; a broadleaf
  // reappearing here is a decision, not a drift.
  check(bankSpecies.join() === 'ragged-pine,scots-pine',
    'the world plants the ragged pine and the Scots pine, one variant each', `planted: ${bankSpecies.join(', ')}`)
  check(bank.tiers.every((t) => t.geometries.length === bank.variants.length),
    'every tier holds one geometry per variant',
    bank.tiers.map((t) => t.geometries.length).join(' / '))

  // Strictly cheaper at every step, PER VARIANT. Across the whole set the ranges
  // can overlap -- a pine's LOD1 against a birch's LOD0 -- and that is not a
  // ladder fault, since no instance is ever both. What would be a fault is one
  // tree getting dearer as it recedes, so each variant is walked down its own
  // rungs.
  const lo = bank.tiers.map((t) => Math.min(...t.triangles))
  const hi = bank.tiers.map((t) => Math.max(...t.triangles))
  let descends = true
  let worstStep = ''
  for (let t = 1; t < bank.tiers.length; t++) {
    for (let v = 0; v < bank.variants.length; v++) {
      if (bank.tiers[t].triangles[v] >= bank.tiers[t - 1].triangles[v]) {
        descends = false
        worstStep = ` -- ${bank.variants[v].species} tier ${t - 1}->${t}: ` +
          `${bank.tiers[t - 1].triangles[v]} -> ${bank.tiers[t].triangles[v]}`
      }
    }
  }
  check(descends, 'every variant gets cheaper at every rung of its own ladder',
    bank.tiers.map((t, i) => `${lo[i]}-${hi[i]}`).join(' | ') + worstStep)
  // The one assertion that pins the far bill. Both ends of the range, because
  // "every variant" is the claim: the billboard is two triangles at most,
  // whatever the species, and the rung above it is a mesh.
  const last = bank.tiers.length - 1
  check(lo[last] === 1 && hi[last] <= 2 && lo[last - 1] > 6,
    'the far tier is a billboard of one or two triangles and the one before it a mesh',
    `${lo[last - 1]}-${hi[last - 1]} then ${lo[last]}-${hi[last]} triangles`)

  // One material and one program over the whole arena, so every geometry has
  // to carry exactly what createPropMaterial({ vertexColors }) reads:
  // the two generators' wood and crown are welded into this layout and the
  // card is padded to it, and a stray `uv` or a missing `color` is a boot
  // failure for the entire forest rather than a wrong-looking tree.
  const PROP_LAYOUT = 'color,hem,normal,position,texLayer,uvProj'
  const layouts = new Set()
  let indexed = true
  for (const t of bank.tiers) {
    for (const g of t.geometries) {
      layouts.add(Object.keys(g.attributes).sort().join(','))
      if (!g.index) indexed = false
    }
  }
  check(layouts.size === 1 && layouts.has(PROP_LAYOUT),
    'every geometry in the bank wears the prop layout with a baked colour',
    [...layouts].join(' | '))
  check(indexed, 'every geometry in the bank is indexed')
  // The crown's shade is what `color` is for: a tree with every vertex white
  // is one whose bake fell out of the weld, and it would light flat.
  const shaded = bank.tiers[0].geometries.every((g) => {
    const c = g.attributes.color
    for (let i = 0; i < c.count; i++) if (c.getX(i) < 0.99) return true
    return false
  })
  check(shaded, 'every LOD0 tree carries some baked shade in its colour, so the weld kept the bake')

  // NO TREE THAT STANDS IS FRAYED. Every tier is solid to the edge, because the
  // mesh tiers draw on a program that cannot reject a pixel. A holed mat and
  // its hem belong to the tree the far pictures are photographed from, and only
  // to a species that has one.
  const layersOf = (g) => new Set(Array.from(g.attributes.texLayer.array))
  const hemMax = (g) => Math.max(...g.attributes.hem.array)
  const photoRight = Object.keys(TREE_BANK_SPECIES).every((species) => {
    const sp = TREE_BANK_SPECIES[species]
    const g = buildPhotoTree(species)
    g.dispose()
    const [worn, other, hem] = sp.nearMat === null ? [sp.matLayer, null, 0] : [sp.nearMat, sp.matLayer, 1]
    return layersOf(g).has(worn) && !layersOf(g).has(other) && hemMax(g) === hem
  })
  check(photoRight, 'the tree the far pictures are taken of wears the holed mat and a hem to fray where its species has one, and is solid where not',
    Object.keys(TREE_BANK_SPECIES).map((s) => `${s} ${TREE_BANK_SPECIES[s].nearMat}`).join(', '))
  const allSolid = bank.tiers.every((t) => t.geometries.every((g, i) => {
    const sp = TREE_BANK_SPECIES[variants[i].species]
    return !layersOf(g).has(sp.nearMat) && hemMax(g) === 0
  }))
  check(allSolid, 'every tier is solid to the edge, LOD0 included, with hem 0 and the solid mat')
  // A holed mat is a real file of its own, not the solid one under a second
  // name, and the alpha in it is the whole point.
  const holed = Object.values(TREE_BANK_SPECIES).filter((sp) => sp.nearMat !== null)
  const nearFiles = holed.map((sp) => IMAGE_LAYERS[sp.nearMat])
  check(holed.length > 0 && nearFiles.every((f, i) => f && f !== IMAGE_LAYERS[holed[i].matLayer]),
    'each holed mat is its own image in the array', nearFiles.join(', '))
  // The crown's mat is a layer of the array like every other prop's skin.
  const matsIn = variants.every((v) => Number.isInteger(v.matLayer) && v.matLayer >= 0 && v.matLayer < LAYER_COUNT)
  check(matsIn, 'every species mat is a layer inside the texture array',
    variants.map((v) => `${v.species} ${v.matLayer}`).join(', '))

  const impostors = treeImpostorLayers()
  check(impostors.length === bankSpecies.length,
    'one impostor layer per planted species, none shared', `${impostors.join(', ')}`)
  check(impostors.every((l) => Number.isInteger(l) && l >= 0 && l < LAYER_COUNT),
    'every impostor layer is inside the texture array', `${LAYER_COUNT} layers`)
  // The card wears its species' own photograph and no other, which is what
  // keeps one bake and one layer serving the whole far field.
  const card = bank.tiers[bank.tiers.length - 1].geometries
  const sameLayer = variants.every((v, i) => card[i].attributes.texLayer.getX(0) === v.impostorLayer)
  check(sameLayer, 'the card tier hangs on its species impostor layer, so it costs no second bake')
  // How material.js knows to spin it: an EXACTLY vertical normal. Exactly, not
  // merely over the line -- the marker is the entire contract between a spun
  // card and a fixed one on the same baked layer, so the billboard's normal is
  // (0, 1, 0) and anything else is a card that has picked up a fan it must not
  // have.
  const cardUp = card.every((g) => {
    const n = g.attributes.normal
    for (let i = 0; i < n.count; i++) {
      if (n.getX(i) !== 0 || n.getY(i) !== 1 || n.getZ(i) !== 0) return false
    }
    return true
  })
  check(cardUp, 'the billboard tier wears exactly (0, 1, 0), which is what marks it spinnable',
    `CARD_UP_MARK ${CARD_UP_MARK}`)

  // THE FAR CARD IS CUT TO THE SPECIES' OUTLINE -- a conifer IS a triangle
  // apex-up, a domed one a blunt triangle, a lollipop close to one apex-down --
  // and impostor.js's `tri` note carries the rasterised fraction of
  // each silhouette that each choice keeps. Checked against the SPECIES TABLE
  // and then against the built geometry, because buildTreeBank throwing on a
  // missing billboardTri only helps if the field is still meaningful.
  const tris = Object.entries(TREE_BANK_SPECIES).map(([s, sp]) => [s, sp.billboardTri])
  check(tris.every(([, t]) => ['up', 'down', 'blunt'].includes(t)),
    "every species says what shape its billboard is, 'up', 'down' or 'blunt'",
    tris.map(([s, t]) => `${s} ${t}`).join(', '))
  check(tris.every(([s, t]) => (t !== 'down') === s.endsWith('pine')),
    'the pines are the only billboards wide at the ground; every broadleaf crown is a lollipop',
    tris.filter(([, t]) => t !== 'down').map(([s]) => s).join(', '))

  // One plane, one triangle -- two for a blunt one -- for every variant. This is
  // the single largest line in the forest's bill, so a variant that fell back to
  // a quad doubles its fill silently.
  const cut = card.every((g, i) => {
    const n = variants[i].billboardTri === 'blunt' ? 2 : 1
    return g.attributes.position.count === n + 2 && g.index.count === n * 3 && g.userData.impostor.tri === variants[i].billboardTri
  })
  check(cut, 'every billboard is one triangle, or the two of a blunt one',
    card.map((g) => `${g.attributes.position.count}v/${g.index.count / 3}t`).join(' '))

  // RepeatWrapping is global on the array (textures.js), so a uv outside the
  // unit square does not clamp, it WRAPS -- and what it wraps onto is the far
  // side of this card's own layer. A triangle that overhung the square would
  // sample the wrong part of its own photograph.
  let uvOut = 0
  for (const g of card) {
    const uv = g.attributes.uvProj
    for (let i = 0; i < uv.count; i++) {
      if (uv.getX(i) < 0 || uv.getX(i) > 1 || uv.getY(i) < 0 || uv.getY(i) > 1) uvOut++
    }
  }
  check(uvOut === 0, 'every billboard uv lies inside the layer, which RepeatWrapping does not forgive',
    `${uvOut} corners outside [0, 1]`)

  // SYMMETRY ABOUT u = 0.5 IS LOAD-BEARING, not tidiness. billboardVertex
  // mirrors u per instance (`if (bbA.x < 0.0) vUvProj.x = 1.0 - vUvProj.x`) to
  // double the number of distinct silhouettes in the bed for free -- and a
  // mirrored footprint is only the same shape as the original if the footprint
  // is symmetric. An asymmetric uv triple would show half the forest a sheared
  // photograph: the world triangle would stay put while the picture on it slid.
  const symmetric = card.every((g) => {
    const uv = g.attributes.uvProj
    const us = []
    for (let i = 0; i < uv.count; i++) us.push(uv.getX(i))
    us.sort((a, b) => a - b)
    for (let i = 0; i < us.length; i++) if (!near(us[i] + us[us.length - 1 - i], 1, 1e-6)) return false
    return true
  })
  check(symmetric, 'every billboard uv footprint is symmetric about u = 0.5',
    'which is the whole of what makes billboardVertex\'s per-instance mirror free')

  // The two ways `tri` is not allowed to be asked for. A canopy fan signs its
  // outward lean off the corner's own x, and a triangle has a corner sitting on
  // x = 0 where that sign does not exist; and a typo'd tri would otherwise fall
  // through to a quad, which is the failure this whole block is about.
  const throws = (fn) => { try { fn(); return false } catch { return true } }
  check(throws(() => buildImpostorCard(1, 2, 0, 1, { tri: 'up', canopy: true })),
    'a triangle refuses a canopy fan rather than picking a sign at its apex')
  check(throws(() => buildImpostorCard(1, 2, 0, 1, { upNormal: true, tri: 'sideways' })),
    "a tri that is not 'up', 'down', 'blunt' or false throws instead of quietly becoming a quad")
  // The fern billboard is deliberately still a QUAD -- a rosette has no corner
  // it can spare -- and that is the default, so it has to stay the default.
  const quad = buildImpostorCard(1, 2, 0, 1, { upNormal: true })
  check(quad.userData.impostor.triangles === 2 && quad.userData.impostor.tri === false,
    'a card asked for without `tri` is still a quad, which is what the fern billboard takes',
    `${quad.userData.impostor.triangles} triangles`)
  quad.dispose()

  // bakeTreeClumps throws on a clump past its card's frame, in the running game, and takes the far forest's pictures with it.
  const clumps = bankSpecies.flatMap((name, v) => Array.from({ length: CLUMP_VARIANTS }, (_, i) => {
    const tree = buildPhotoTree(name), frame = clumpSubjectExtents(tree), c = composeTreeClump(tree, { seed: clumpSeed(v, i) })
    tree.dispose()
    c.geometry.dispose()
    return { name, ok: c.width <= frame.width && c.height <= frame.height, says: `${c.width.toFixed(1)}x${c.height.toFixed(1)} in ${frame.width.toFixed(1)}x${frame.height.toFixed(1)}` }
  }))
  check(clumps.length === bankSpecies.length * CLUMP_VARIANTS && clumps.every((c) => c.ok), 'every clump the far pictures are taken of fits its species\' card',
    clumps.map((c) => `${c.name} ${c.says}`).join(', '))
  // The published height sizes every card, so a crown that stands above it is cut off in all of them.
  const tops = bankSpecies.map((name, v) => {
    const g = bank.tiers[0].geometries[v]
    g.computeBoundingBox()
    return [name, g.boundingBox.max.y, g.userData.tree.height]
  })
  check(tops.every(([, top, height]) => Math.abs(top - height) < 1e-3), 'and each tree publishes its true top as its height',
    tops.map(([n, top, h]) => `${n} ${top.toFixed(2)} of ${h.toFixed(2)}`).join(', '))

  note('bank size', `${Math.round(bank.bytes / 1024)} KB, ${bank.triangles} triangles across all tiers`)
}

// --- 7. the shipped ladder --------------------------------------------------
//
// THE TWO FILES THAT HAVE TO AGREE ABOUT HOW MANY TIERS THERE ARE, and neither
// imports the other. tree-bank.js builds the rungs and trees.js LOD_BANDS says
// where they change hands; LOD_BANDS is exported on TREE_TUNING, so this reads
// the real constant rather than a copy of it. One band too few and the last
// tier is unreachable, which is the expensive direction -- the coarsest tier
// holds tens of thousands of instances, so stranding it means the whole far
// field draws at the tier above and the triangle bill multiplies with nothing
// looking wrong. One too many and update() indexes past the end of the ladder.
//
// The tiers are pinned BY INDEX and by absolute count here, not relative to the
// end of the ladder the way the bank section's checks are. "The last tier is a
// card" stays true when a tier is inserted or dropped, and a tier appearing
// or disappearing is the exact change this section exists to catch. So: four
// tiers with a billboard and two without, tier 3 a card for every variant,
// and tiers 0 and 1 the only rungs that cost more than a facade.

console.log('\n-- the shipped ladder --')

{
  const noBillboard = buildTreeBank({ billboard: false })

  check(bank.tiers.length === 4,
    'the shipped bank is four tiers: the LOD0 mesh, the LOD1 mesh, the LOD2 facade, the billboard',
    `${bank.tiers.length} tiers of ${bank.variants.length} variants each`)
  check(noBillboard.tiers.length === 2,
    'without a billboard the bank is two tiers and LOD1 is the last one',
    `${noBillboard.tiers.length} tiers`)
  // The same relationship the grass gate holds, and the same two failures: one
  // band too few leaves the last tier unreachable, one too many walks off the
  // end of the ladder in update().
  check(LOD_BANDS.length + 1 === bank.tiers.length,
    'LOD_BANDS carries exactly one boundary fewer than the bank has tiers, so no tier is stranded',
    `${LOD_BANDS.length} bands [${LOD_BANDS.join(', ')}] against ${bank.tiers.length} tiers`)

  // The whole card tier, over every variant: one triangle, or two for the
  // species whose crown is too blunt for one.
  const cardTris = bank.tiers[3].triangles
  check(cardTris.every((t, i) => t === (variants[i].billboardTri === 'blunt' ? 2 : 1)),
    'every tier-3 geometry is the spun billboard, one triangle or the two of a blunt one',
    `${Math.min(...cardTris)}-${Math.max(...cardTris)} over ${cardTris.length} variants`)

  // LOD2 is the facade: every vertex carries the normal the shader spins it by and a mesh layer, never a card's, and it is the triangles the fit was chosen at.
  const lod2 = bank.tiers[2]
  const cardLayerSet = new Set(treeImpostorLayers())
  const marked = lod2.geometries.every((g) => {
    const n = g.attributes.normal, l = g.attributes.texLayer
    for (let i = 0; i < n.count; i++) if (n.getY(i) !== FACADE_UP || n.getX(i) !== 0 || n.getZ(i) !== 0 || cardLayerSet.has(l.getX(i))) return false
    return true
  })
  check(lod2.triangles.every((t) => t >= 40 && t <= 80) && marked,
    'every tier-2 geometry is a facade of 40 to 80 triangles, marked for the spin by its normal and wearing no card layer',
    `${lod2.triangles.join(' ')} triangles, marked: ${marked}`)
  // No other tier may reach the mark: a mesh vertex that did would be spun to the eye.
  const strays = [0, 1, 3].map((t) => bank.tiers[t].geometries.reduce((sum, g) => sum + Array.from({ length: g.attributes.normal.count }, (_, i) => g.attributes.normal.getY(i)).filter((y) => y >= FACADE_UP - 0.5).length, 0))
  check(strays.every((c) => c === 0), 'and no vertex of LOD0, LOD1 or the far card reaches that mark', `${strays.join(' / ')} vertices`)
  // It stands inside the far card's frame and is nearly flat, so the swap at the band edge moves the outline by the fit's error and no more, and the spin shows no depth.
  const inCard = lod2.geometries.every((g, v) => {
    g.computeBoundingBox()
    const card = bank.tiers[3].geometries[v]
    card.computeBoundingBox()
    const a = g.boundingBox, b = card.boundingBox
    return a.min.x >= b.min.x - 1e-3 && a.max.x <= b.max.x + 1e-3 && a.min.y >= b.min.y - 1e-3 && a.max.y <= b.max.y + 1e-3
      && a.max.z - a.min.z < 0.1 * (b.max.x - b.min.x)
  })
  check(inCard, 'and it lies inside the far card\'s frame, a tenth of its width deep at most')

  // The other half of the same statement: exactly two rungs are real trees, so a
  // third mesh tier appearing on the ladder fails here rather than passing as a
  // slightly dearer forest -- and a mesh tier quietly becoming cards fails too,
  // which is the direction that costs the near field its silhouettes.
  const overFacade = bank.tiers.map((t) => t.triangles.filter((n, v) => n > lod2.triangles[v]).length)
  check(overFacade[0] === bank.variants.length && overFacade[1] === bank.variants.length
    && overFacade.slice(2).every((n) => n === 0),
    'tiers 0 and 1 are the only tiers that cost more than the facade, so the near field is the only full mesh',
    `variants dearer than their facade, per tier: ${overFacade.join(' / ')}`)

  for (const t of noBillboard.tiers) for (const g of t.geometries) g.dispose()
}

// --- 8. the bands -----------------------------------------------------------

console.log('\n-- lod --')

{
  let ordered = true
  for (let t = 1; t < LOD_BANDS.length; t++) if (LOD_BANDS[t] <= LOD_BANDS[t - 1]) ordered = false
  check(ordered, 'the bands increase', LOD_BANDS.join(' -> '))

  // The dead band has to fit INSIDE the gap to the next boundary, or an
  // instance held sticky at tier t is already past where tier t+1 begins and
  // the two tiers fight over it every frame.
  let fits = true
  const shown = []
  for (let t = 0; t < LOD_BANDS.length; t++) {
    const out = LOD_BANDS[t] * (1 + LOD_HYSTERESIS)
    const next = t + 1 < LOD_BANDS.length ? LOD_BANDS[t + 1] : DRAW_RADIUS
    if (out >= next) fits = false
    shown.push(`${LOD_BANDS[t]}->${out.toFixed(1)}<${next}`)
  }
  check(fits, 'each band pushed out by the hysteresis still stops short of the next',
    shown.join(' '))

  // Grass gates the opposite of this and is right to: a carpet whose last band
  // sits outside the full-density radius is spending its finest tier on
  // instances that have already been thinned away. A forest is not a carpet --
  // the near ladder has to reach past the thinning or a tree just outside the
  // last band is a flat card while its neighbour just inside still carries a
  // mesh -- so the violation is recorded rather than gated.
  const last = LOD_BANDS[LOD_BANDS.length - 1]
  if (last > FULL_RADIUS) {
    note('the last LOD band reaches PAST the full-density radius, unlike grass',
      `${last} m band, ${FULL_RADIUS} m full -- trees between them are thinned but still meshes`)
  } else {
    check(true, 'the last LOD band does not reach past the full-density radius',
      `${last} m band, ${FULL_RADIUS} m full`)
  }

  check(DRAW_RADIUS > last * 10, 'the draw radius is a horizon rather than a band',
    `${DRAW_RADIUS} m against a ${last} m last band`)
}

// --- 9. the vertical squash -------------------------------------------------
//
// Y_SQUASH turns each band sphere into an ellipsoid twice as tall as it is
// wide, because instY is the tree's ROOT and the tree is not -- a player on a
// ledge 9 m above a stand is 9 m from its roots and no distance at all from its
// canopy. The tier walk is re-derived here exactly as update() runs it, out
// from the finest tier, so the gate cannot pass by agreeing with a copy.

console.log('\n-- the vertical squash --')

{
  const bandSq = LOD_BANDS.map((b) => b * b)
  const tierOf = (horiz, vert, squash) => {
    const ey = vert * (squash ? Y_SQUASH : 1)
    const d2 = horiz * horiz + ey * ey
    for (let t = 0; t < bandSq.length; t++) if (d2 < bandSq[t]) return t
    return bandSq.length
  }

  check(Y_SQUASH > 0 && Y_SQUASH < 1, 'the squash shortens the vertical leg rather than lengthening it',
    `Y_SQUASH ${Y_SQUASH}`)

  // (a) A STRICTLY SHRINKING MAP. Over the whole near field the squash may
  // promote an instance to a finer tier and may never demote one, because it
  // only ever makes a distance smaller.
  let demoted = 0
  let promoted = 0
  for (let h = 0; h <= 140; h += 1) {
    for (let v = -140; v <= 140; v += 1) {
      const a = tierOf(h, v, true)
      const b = tierOf(h, v, false)
      if (a > b) demoted++
      if (a < b) promoted++
    }
  }
  check(demoted === 0, 'the squash never pushes an instance to a coarser tier',
    `over a 141 x 281 m grid: ${demoted} demoted, ${promoted} promoted`)

  // (b) NEARLY INERT AT EYE HEIGHT. Standing on flat ground the eye is ~2 m
  // above a root, and the squash must not quietly widen the bands there -- the
  // whole cost of the near field is how many instances fall inside the first
  // one. Measured as the change in each band's horizontal cross-section, which
  // is what actually decides the count.
  //
  // THE BOUND IS 3% OF RADIUS, and it is loose because it is a percentage of the
  // wrong quantity: a fixed 2 m of eye height is a larger fraction of a 12 m
  // band than of a 24 m one, so the tightest band is always the worst case here
  // and shrinking it makes this number grow with nothing having gone wrong. At
  // 12 m it is +1.1%, which is +2% of AREA, and at 0.05 trees per square metre
  // that is half a tree, the honest size of the effect.
  const EYE_OVER_ROOT = 2
  let inert = true
  const perBand = []
  for (const b of LOD_BANDS) {
    const plain = Math.sqrt(Math.max(0, b * b - EYE_OVER_ROOT ** 2))
    const squashed = Math.sqrt(Math.max(0, b * b - (EYE_OVER_ROOT * Y_SQUASH) ** 2))
    const grew = squashed / plain - 1
    if (grew >= 0.03) inert = false
    perBand.push(`${b} m: ${plain.toFixed(3)} -> ${squashed.toFixed(3)} m, +${pct(grew)}` +
      ` (${pct((squashed / plain) ** 2 - 1)} of area)`)
  }
  check(inert, `at ${EYE_OVER_ROOT} m of eye height the squash widens every band by under 3%`,
    perBand.join('; '))

  // (c) WHAT IT IS FOR. Stand on a ledge level with a crown, just past the
  // horizontal reach the plain sphere allows at that height, and you are nearer
  // the LEAVES than a player at the trunk's foot the same distance out -- who
  // gets a mesh. Measured to the root you are outside the band and get a card.
  //
  // Demonstrated at the LAST MESH BOUNDARY rather than the first, because that
  // is the crossing worth arguing about: the first one swaps one mesh for
  // another and this one swaps a tree for a card. Both the height and the
  // distance are derived from that band, so this stays a real demonstration when
  // the band moves -- OUT sits midway between the plain reach and the squashed
  // one, which is the whole window the squash opens, and the canopy is held
  // under the band so a plain reach exists at all.
  const meshTiers = bank.tiers.filter((t) => t.triangles.some((n) => n > 6)).length
  const MESH = meshTiers - 1
  const MESH_BAND = LOD_BANDS[MESH]
  const CANOPY = Math.min(9, Math.floor(MESH_BAND * 0.6))
  const OUT = (Math.sqrt(MESH_BAND ** 2 - CANOPY ** 2)
    + Math.sqrt(MESH_BAND ** 2 - (CANOPY * Y_SQUASH) ** 2)) / 2
  check(tierOf(OUT, CANOPY, true) <= MESH && tierOf(OUT, CANOPY, false) > MESH,
    `a canopy ${CANOPY} m up and ${OUT.toFixed(2)} m out is still a mesh only under the squash`,
    `tier ${tierOf(OUT, CANOPY, false)} -> ${tierOf(OUT, CANOPY, true)}, ` +
    `mesh to tier ${MESH} and its ${MESH_BAND} m band`)
  const reach = (squash) =>
    Math.sqrt(Math.max(0, MESH_BAND ** 2 - (CANOPY * (squash ? Y_SQUASH : 1)) ** 2))
  note(`the mesh's horizontal reach at ${CANOPY} m of height`,
    `${reach(false).toFixed(2)} m -> ${reach(true).toFixed(2)} m`)

  // The instance counts a band is budgeted for are a MAXIMUM, which is only
  // true if a band's horizontal cross-section is widest on the ground. It is:
  // r(y) = sqrt(b^2 - (y * Y_SQUASH)^2) falls monotonically from y = 0.
  let widestOnTheGround = true
  for (const b of LOD_BANDS) {
    let prev = Infinity
    for (let y = 0; y <= b / Y_SQUASH; y += 0.25) {
      const r = Math.sqrt(Math.max(0, b * b - (y * Y_SQUASH) ** 2))
      const pop = Math.PI * r * r * DENSITY
      if (pop > prev + 1e-9) widestOnTheGround = false
      prev = pop
    }
  }
  check(widestOnTheGround, 'every band holds the most instances at zero altitude, so the ladder counts are a ceiling',
    LOD_BANDS.map((b) => `${b} m: ${Math.round(Math.PI * b * b * DENSITY)} at ground, 0 by ${(b / Y_SQUASH).toFixed(0)} m up`).join('; '))
}

// --- 10. the scatter --------------------------------------------------------
//
// A headless world -- flat ground, no water, no snow -- so the only thing that
// varies is the thinning law itself.

console.log('\n-- scatter --')

const texArray = buildTextureArray()
const flat = {
  scatterAt: (x, z, cell, out) => { out.h = 60; out.tan = 0; return out },
  heightAt: () => 60,
  snowLineAt: () => 9999,
}
const dry = { isSubmerged: () => false }
const EYE = 60 + 1.6

const trees = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: DRAW_RADIUS })
trees.place(0, 0)

{
  const s = trees.stats
  const ideal = Math.PI * FULL_RADIUS ** 2 * DENSITY
    + 2 * Math.PI * FULL_RADIUS * DENSITY * (DRAW_RADIUS - FULL_RADIUS)
  const disc = Math.PI * DRAW_RADIUS ** 2 * DENSITY
  check(s.placed / ideal > 0.9 && s.placed / ideal < 1.35,
    'the placed count matches the graded-thinning integral',
    `${s.placed} placed, ${Math.round(ideal)} ideal, ${(s.placed / ideal).toFixed(3)}x`)
  check(s.placed < disc * 0.15, 'graded thinning costs under a seventh of a hard disc at the same density',
    `${s.placed} against ${Math.round(disc)}`)
  check(s.used <= s.pool, 'the instance pool covers the boot scatter',
    `${s.used} used of ${s.pool}`)
  check(s.pool < s.placed * 2, 'the pool bound is not wildly over-sized',
    `${s.pool} for ${s.placed} placed`)
}

// The rim dissolve. The gone-distance is CPU state now -- rim.gone, not the
// colour texel, which carries a clock reading or the never-fade 1.0 and never a
// distance -- so this no longer has to run before the first update().
{
  let mismatched = 0
  let outOfRange = 0
  let rankAboveKeep = 0
  let minGone = Infinity
  let maxGone = -Infinity
  for (const tile of trees.tiles.values()) {
    const keep = trees.uAt[tile.q]
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      const gone = trees.rim.gone[id]
      const want = Math.min(FULL_RADIUS / tile.rank[k], DRAW_RADIUS)
      if (Math.abs(gone - want) > 1e-2) mismatched++
      if (gone < FULL_RADIUS - 1e-3 || gone > DRAW_RADIUS + 1e-3) outOfRange++
      if (!(tile.rank[k] < keep)) rankAboveKeep++
      minGone = Math.min(minGone, gone)
      maxGone = Math.max(maxGone, gone)
    }
  }
  check(mismatched === 0, 'every tree carries fullRadius / its own rank as its gone-distance',
    `${trees.placed} instances, ${mismatched} disagree`)
  check(outOfRange === 0, 'no gone-distance falls inside the full-density radius or past the horizon',
    `${minGone.toFixed(1)} m to ${maxGone.toFixed(1)} m`)
  check(rankAboveKeep === 0, 'every standing tree ranks below its own tile keep-fraction',
    `${rankAboveKeep} of ${trees.placed}`)

  // THE TWO POPULATIONS. The tile quantisation deliberately errs dense -- a
  // tile's far corner is thinned as though it stood at its near corner, and the
  // level always rounds toward keeping -- so the PLACED density runs 6-20% over
  // the law. The per-instance gone-distance is what puts it back: inside its own
  // gone-distance the population is the law to within a couple of percent. Both
  // are measured, because a drift in the second is a visible density error while
  // a drift in the first is only instances nobody sees.
  //
  // This is the LAW's population and not the drawn one -- the rim takes a tree
  // at RIM_AT of its gone-distance, which is a constant factor under this, and
  // the block after the first update() measures what is actually on screen.
  const ring = (r0, r1) => {
    let placed = 0
    let drawn = 0
    for (const tile of trees.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        const d = Math.hypot(trees.instX[id], trees.instZ[id])
        if (d < r0 || d >= r1) continue
        placed++
        if (d < trees.rim.gone[id]) drawn++
      }
    }
    const area = Math.PI * (r1 * r1 - r0 * r0)
    const want = DENSITY * FULL_RADIUS / ((r0 + r1) / 2)
    return { placed: placed / area, drawn: drawn / area, want }
  }
  let lawHolds = true
  let overKept = true
  const rings = []
  for (const [a, b] of [[190, 210], [390, 410], [790, 810], [1190, 1210]]) {
    const r = ring(a, b)
    if (Math.abs(r.drawn / r.want - 1) > 0.06) lawHolds = false
    if (r.placed < r.drawn) overKept = false
    rings.push(`${(a + b) / 2} m ${r.drawn.toFixed(4)}/${r.want.toFixed(4)}`)
  }
  check(lawHolds, 'the population inside its own gone-distance follows fullRadius / d to within 6% at 200, 400, 800 and 1200 m',
    rings.join('  '))
  check(overKept, 'the tile quantisation errs dense at every range, never sparse')

  let drawn = 0
  for (const tile of trees.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      if (Math.hypot(trees.instX[id], trees.instZ[id]) < trees.rim.gone[id]) drawn++
    }
  }
  const ideal = Math.PI * FULL_RADIUS ** 2 * DENSITY
    + 2 * Math.PI * FULL_RADIUS * DENSITY * (DRAW_RADIUS - FULL_RADIUS)
  check(near(drawn / ideal, 1, 0.05), 'the whole forest inside its gone-distances matches the integral to within 5%',
    `${drawn} of ${trees.placed} placed, ${Math.round(ideal)} ideal`)
}

// LOD2 waits for the far cards' bake, which here is `cardsReady`.
{
  trees.update(0, EYE, 0)
  const before = trees.stats
  check(before.lod2 === false && before.tiers[2] === 0 && before.tiers[1] > 0,
    'until the cards are in, LOD2 claims nothing and the far card starts at LOD1\'s edge',
    `${before.tiers.join(' / ')} across the tiers`)
  trees.cardsReady()
}

// The tier walk, re-derived with the same ellipsoid and the same out-from-the-
// finest loop update() uses. The eye has not moved, so no tree is in a
// hysteresis shell and the plain bands apply.
{
  trees.update(0, EYE, 0)
  const s = trees.stats
  check(s.lod0 === true && s.lod2 === true && s.solid === true, 'the shipped ladder is LOD0, LOD1, LOD2 and the far cards, on the solid program')
  const bandSq = LOD_BANDS.map((b) => b * b)
  const nearSq = (LOD_BANDS[LOD_BANDS.length - 1] + NEAR_MARGIN) ** 2
  const counts = new Array(trees.tierCount).fill(0)
  const tierBill = new Array(trees.tierCount).fill(0)
  let wrong = 0
  let bill = 0
  // Trees the rim has dissolved away. They are still resident and still hold
  // whatever tier they last wore, so they belong in neither the ladder audit nor
  // the triangle bill -- the batch is not drawing them at all.
  let hidden = 0
  for (const tile of trees.tiles.values()) {
    const dx = (tile.tx + 0.5) * TILE
    const dz = (tile.tz + 0.5) * TILE
    const isNear = dx * dx + dz * dz < nearSq
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      if (trees.rim.isHidden(id)) {
        hidden++
        continue
      }
      const tier = trees.tierAt[id]
      counts[tier]++
      tierBill[tier] += trees.tierTris[tier][trees.variantAt[id]]
      bill += trees.tierTris[tier][trees.variantAt[id]]
      // Out of every band a tree is its far card, single or clump by rank.
      let want = trees.farTierAt[id]
      if (isNear) {
        const ex = trees.instX[id]
        const ey = (trees.instY[id] - EYE) * Y_SQUASH
        const ez = trees.instZ[id]
        const d2 = ex * ex + ey * ey + ez * ez
        for (let t = 0; t < bandSq.length; t++) if (d2 < bandSq[t]) { want = t; break }
      }
      if (tier !== want) wrong++
    }
  }
  check(wrong === 0, 'every instance sits in the tier its own ellipsoidal distance asks for',
    `${counts.join(' / ')} across the tiers, ${wrong} wrong`)
  let widens = counts[0] > 0
  for (let t = 1; t <= trees.cardTier; t++) if (counts[t] <= counts[t - 1]) widens = false
  check(widens, 'LOD0 holds the trees at the eye, and every tier past it holds more instances than the tier finer than it',
    counts.join(' / '))
  // The row trees.js's ladder table is copied from.
  note('triangles per tier', tierBill.map((t) => `${(t / 1000).toFixed(1)}k`).join(' / '))
  // Plus the cross-dissolve ghosts, which are drawn and are deliberately not in
  // the ladder walk above: a duplicate is not a tree, it is the tier a tree has
  // just left, still on screen for a quarter second.
  // The report bills the far singles at the species' mean card, so it may be out
  // by the forest's drift from an even mix: a hundredth of them at most.
  check(Math.abs(s.tris - bill - trees.fadeTris) <= 0.01 * counts[trees.cardTier],
    'the reported triangle bill is the sum of what each instance actually draws',
    `${s.tris} reported, ${bill} from the ladder plus ${trees.fadeTris} in flight`)

  // THE CLUMP TIER, against the law in trees.js's header: nothing inside the
  // full ring and nothing on a mesh tier wears one; each tile's share is its
  // band; and the trees PICTURED -- a clump counting CLUMP_TREES -- come back
  // to full density out to CLUMP_FULL_TO, less the rim's 7.5% and the level
  // quantisation, and thin beyond it. All on the same instances: the count
  // check above this block is unchanged by the tier.
  {
    let inside = 0
    let onMesh = 0
    let farClumps = 0
    let clumps = 0
    let wantClumps = 0
    const nearSq = (LOD_BANDS[LOD_BANDS.length - 1] + NEAR_MARGIN) ** 2
    for (const tile of trees.tiles.values()) {
      wantClumps += tile.n * trees.clumpTop[tile.qc] / tile.u
      clumps += tile.clumps
      const dx = (tile.tx + 0.5) * TILE
      const dz = (tile.tz + 0.5) * TILE
      const far = dx * dx + dz * dz >= nearSq
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        if (trees.farTierAt[id] !== trees.clumpTier) continue
        if (Math.hypot(trees.instX[id], trees.instZ[id]) < FULL_RADIUS) inside++
        if (trees.tierAt[id] < trees.cardTier) onMesh++
        if (far && !trees.rim.isHidden(id)) farClumps++
      }
    }
    check(inside === 0 && onMesh === 0, 'no tree inside the full ring, and none on a mesh tier, wears the clump card',
      `${inside} inside ${FULL_RADIUS} m, ${onMesh} on a mesh tier, ${clumps} clumps in all`)
    check(near(clumps / wantClumps, 1, 0.05), 'the clumps are the band each tile is cut at: (1 - u) / (CLUMP_TREES - 1) of its candidates, capped at the CLUMP_FULL_TO share',
      `${clumps} against ${Math.round(wantClumps)} from the tiles' own levels, cap ${trees.clumpMax.toFixed(3)}`)
    check(farClumps === trees.farClumps, 'and the running far-clump total agrees with a walk of the far tiles',
      `${farClumps} walked, ${trees.farClumps} kept`)
    let lush = true
    const rows = []
    for (const [r0, r1] of [[60, 80], [80, 100], [100, 120], [120, 140], [190, 210]]) {
      let pictured = 0
      for (const tile of trees.tiles.values()) {
        for (let k = 0; k < tile.n; k++) {
          const id = tile.ids[k]
          if (trees.rim.isHidden(id)) continue
          const d = Math.hypot(trees.instX[id], trees.instZ[id])
          if (d < r0 || d >= r1) continue
          pictured += trees.tierAt[id] === trees.clumpTier ? CLUMP_TREES : 1
        }
      }
      const have = pictured / (Math.PI * (r1 * r1 - r0 * r0)) / DENSITY
      const full = r1 <= CLUMP_FULL_TO
      if (full ? (have < 0.85 || have > 1.03) : have > 0.85) lush = false
      rows.push(`${(r0 + r1) / 2} m ${have.toFixed(3)}`)
    }
    check(lush, `the trees pictured are 0.85-1.0 of full density out to ${CLUMP_FULL_TO} m and thin beyond it`,
      rows.join('  '))

    // The battery's `treeClumps` row (setClumps): off swaps every clump for its single card on the same instances, and on restores each tile's cut.
    // Less the cross-fade ghosts, which hold a pool slot each while a swap dissolves.
    const drawn = () => trees.stats.used - trees.stats.fading
    const used = drawn()
    const wearing = () => {
      let n = 0
      for (const tile of trees.tiles.values()) for (let k = 0; k < tile.n; k++) if (trees.farTierAt[tile.ids[k]] === trees.clumpTier || trees.tierAt[tile.ids[k]] === trees.clumpTier) n++
      return n
    }
    trees.setClumps(false)
    trees.update(0, EYE, 0)
    check(wearing() === 0 && trees.farClumps === 0 && drawn() === used, 'with the clumps switched off no tree wears the clump card, and the instances are the same',
      `${wearing()} still wear it, far-clump total ${trees.farClumps}, ${drawn()} instances against ${used}`)
    trees.setClumps(true)
    trees.update(0, EYE, 0)
    check(wearing() === clumps && trees.farClumps === farClumps, 'and switched back on, every tile has the clumps it was cut with',
      `${wearing()} wear it against ${clumps}, far-clump total ${trees.farClumps} against ${farClumps}`)
  }
  // WHAT THE RIM ACTUALLY DRAWS, which is the number the player sees and is a
  // constant RIM_AT under the law measured above -- the rim takes a tree at the
  // midpoint of the old dissolve band, so the drawn density is that fraction of
  // fullRadius / d at every range. A drift here is a forest that has thinned or
  // thickened, which is exactly what choosing either end of the band would have
  // done: see the trigger note in render/rim.js.
  {
    let held = true
    const rows = []
    for (const [r0, r1] of [[190, 210], [390, 410], [790, 810], [1190, 1210]]) {
      let shown = 0
      for (const tile of trees.tiles.values()) {
        for (let k = 0; k < tile.n; k++) {
          const id = tile.ids[k]
          if (trees.rim.isHidden(id)) continue
          const d = Math.hypot(trees.instX[id], trees.instZ[id])
          if (d >= r0 && d < r1) shown++
        }
      }
      const have = shown / (Math.PI * (r1 * r1 - r0 * r0))
      const want = RIM_AT * DENSITY * FULL_RADIUS / ((r0 + r1) / 2)
      if (Math.abs(have / want - 1) > 0.06) held = false
      rows.push(`${(r0 + r1) / 2} m ${have.toFixed(4)}/${want.toFixed(4)}`)
    }
    check(held, 'the DRAWN density is RIM_AT of fullRadius / d to within 6% at 200, 400, 800 and 1200 m',
      rows.join('  '))
  }
  check(hidden === s.rimHidden, 'and the rim agrees about how many trees it is not drawing',
    `${hidden} walked, ${s.rimHidden} reported`)
  let visibleMismatch = 0
  for (const tile of trees.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      if (trees.batch.getVisibleAt(id) === trees.rim.isHidden(id)) visibleMismatch++
    }
  }
  check(visibleMismatch === 0, 'and every tree it hides is actually invisible in the arena',
    `${visibleMismatch} of ${s.placed} disagree`)

  // THE ARENA'S OWN BOOKKEEPING, which nothing above can see: one mesh per tier
  // and species, each drawing a dense prefix, and every visible instance in
  // exactly one of them at the tier it thinks it holds.
  {
    const arena = trees.batch
    let live = 0
    for (const mesh of arena.meshes) live += mesh.count
    for (const mesh of trees.litterCards.meshes.meshes) live += mesh.count
    let shown = 0
    let misplaced = 0
    for (const tile of trees.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        if (trees.rim.isHidden(id)) continue
        shown++
        // A tree with a fade timer draws in its tier's twin.
        const solid = trees.tierIds[trees.tierAt[id]][trees.variantAt[id]]
        const want = arena.fade[id] !== 1 && solid < arena.cardBase ? arena.twin[solid] : solid
        if (arena.geoAt[id] !== want || arena.slot[id] < 0) misplaced++
      }
    }
    // Every ghost holds a slot of its own, in the mesh of the tier its original
    // has just left -- that IS the cross-dissolve -- so the slot count runs one
    // ahead of the tree count per fade in flight.
    check(live === shown + trees.fades.length && misplaced === 0,
      'every drawn tree occupies exactly one slot, in the mesh for its own tier and species',
      `${live} slots across ${arena.meshes.length} meshes, ${shown} trees drawn, ` +
      `${trees.fades.length} dissolving duplicates, ${misplaced} misplaced`)

    // THE SOLID PROGRAM (trees.js header): the mesh tiers draw on a program with no discard, which ignores a fade timer, so nothing dissolving may sit in their meshes -- the trees and the ghosts both.
    const solidIds = arena.twin.map((t, g) => (t !== g ? g : -1)).filter((g) => g >= 0)
    const timedIn = (ids, timed) => {
      let n = 0
      for (const g of ids) for (let k = 0; k < arena.meshes[g].count; k++) if ((arena.fade[arena.shared.owner[g][k]] !== 1) === timed) n++
      return n
    }
    const inTwins = () => solidIds.reduce((n, g) => n + arena.meshes[arena.twin[g]].count, 0)
    const inSolids = () => solidIds.reduce((n, g) => n + arena.meshes[g].count, 0)
    const fading = inTwins()
    check(solidIds.length === 3 * bank.variants.length && fading > 0 && timedIn(solidIds, true) === 0 && timedIn(solidIds.map((g) => arena.twin[g]), false) === 0,
      'no tree in a mesh tier\'s solid mesh carries a fade timer: every dissolving one draws in its tier\'s twin, and nothing else does',
      `${inSolids()} in the solid meshes, ${fading} in the twins, ${timedIn(solidIds, true)} timed in a solid mesh`)
    check(solidIds.every((g) => arena.meshes[g].material === trees.materials.solid && arena.meshes[arena.twin[g]].material === trees.materials.fade
      && arena.meshes[g].geometry !== arena.meshes[arena.twin[g]].geometry
      && arena.meshes[g].geometry.attributes.position === arena.meshes[arena.twin[g]].geometry.attributes.position)
      && trees.tierIds[trees.cardTier].every((g) => arena.meshes[g].material === trees.materials.cutout),
      'the twins draw the same vertex buffers on the fade program, and the far card keeps the cutout program')
    // The dissolve over, a tree goes back to the solid mesh and the twins draw nothing.
    const clock = getPropClock()
    setPropClock(clock + PROP_FADE_SECONDS * 2)
    trees.update(0, EYE, 0)
    const onMeshes = trees.stats.tiers[0] + trees.stats.tiers[1] + trees.stats.tiers[2]
    check(inTwins() === trees.veiled.size && inTwins() + inSolids() === onMeshes && solidIds.every((g) => arena.meshes[arena.twin[g]].visible === arena.meshes[arena.twin[g]].count > 0),
      'and once the dissolves end every tree but one her head is in is back in its solid mesh, and an empty twin is hidden',
      `${inTwins()} in the twins, ${inSolids()} solid against ${onMeshes} on the mesh tiers`)
    setPropClock(clock)

    // The slot map is a bijection both ways -- the swap-remove in _free is where
    // that would break, and it would break as one tree wearing another's matrix.
    let brokenOwner = 0
    for (let g = 0; g < arena.meshes.length; g++) {
      for (let sIdx = 0; sIdx < arena.meshes[g].count; sIdx++) {
        const id = arena.shared.owner[g][sIdx]
        if (arena.slot[id] !== sIdx || arena.geoAt[id] !== g) brokenOwner++
      }
    }
    check(brokenOwner === 0, 'and every slot names the instance that names it back',
      `${brokenOwner} of ${live} slots disagree`)

    // Nothing is near its ceiling. A mesh that filled would THROW, so this is
    // the early warning rather than the failure.
    const worst = arena.meshes.reduce((w, mesh, g) =>
      Math.max(w, mesh.count / arena.capAt[g]), 0)
    check(worst < 0.9, 'and no mesh is within a tenth of the capacity _tierCaps gave it',
      `fullest mesh at ${(worst * 100).toFixed(0)}% of its cap`)
  }
  check(s.tris < 200000, 'a kilometre and a half of forest stays under 200k triangles',
    `${s.tris} triangles for ${s.placed} trees`)
  note('boot cost', `bank ${s.buildMs.toFixed(0)} ms, place ${s.placeMs.toFixed(0)} ms, ` +
    `${s.tiles} tiles of which ${s.nearTiles} near, ${s.bankKB} KB of geometry`)
  note('draw calls', `${trees.batch.meshes.length} meshes, ` +
    `${trees.batch.meshes.filter((m) => m.count > 0).length} of them non-empty`)
}

// --- 9b1. the two ablations --------------------------------------------------
//
// The menu switches that answer "what do trees actually cost", and both are
// measurements rather than settings, so what matters is that each removes ONE
// thing and puts it back exactly. `tree tiers` has to empty the mesh meshes --
// an emptied InstancedMesh is skipped before its draw call, which is where the
// saving is, and a tier still holding one instance would keep the call and the
// number would mean nothing. `tree leaf cutout` has to restore the material's
// OWN threshold, not a number typed in a switch case, or an A/B leaves the
// forest running at the wrong alphaTest for the rest of the session.
{
  const meshTiers = bank.tiers.length - 1
  // The arena ids of every MESH tier, asked of the same map update() steers by.
  const meshGeo = new Set()
  for (let t = 0; t < meshTiers; t++) for (const g of trees.tierIds[t]) meshGeo.add(g).add(trees.batch.twin[g])
  const meshInstances = () => [...meshGeo].reduce((n, g) => n + trees.batch.meshes[g].count, 0)

  trees.setCardsOnly(true)
  trees.update(0, EYE, 0)
  let offLadder = 0
  for (const tile of trees.tiles.values()) {
    for (let k = 0; k < tile.n; k++) if (trees.tierAt[tile.ids[k]] !== trees.farTierAt[tile.ids[k]]) offLadder++
  }
  const meshLive = meshInstances()
  check(offLadder === 0 && meshLive === 0,
    'cards only takes every tree down to its far card and leaves the mesh meshes empty, so their draw calls go with them',
    `${offLadder} trees off their far card, ${meshLive} instances still in ${meshTiers} mesh tiers`)
  check(trees.stats.cardsOnly === true, 'and the stats row says so, which is what the readout flags')

  trees.setCardsOnly(false)
  trees.update(0, EYE, 0)
  const backOnMesh = meshInstances()
  check(backOnMesh > 0 && trees.stats.cardsOnly === false,
    'and turning it back on refills the mesh tiers, so the ablation is a measurement and not a one-way door',
    `${backOnMesh} instances back on the mesh tiers`)

  // `setLod0`, and the battery's `treeLod2` and `treeSolid` rows.
  const count = (t) => trees.stats.tiers[t]
  const furthest = (t) => {
    let far = 0
    for (const tile of trees.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const i = tile.ids[k]
        if (trees.tierAt[i] === t) far = Math.max(far, Math.hypot(trees.instX[i], trees.instZ[i]))
      }
    }
    return far
  }
  const lod0Shipped = count(0), lod1Shipped = count(1), lod2Shipped = count(2)
  const edge0 = LOD_BANDS[0] * (1 + LOD_HYSTERESIS)
  const edge1 = LOD_BANDS[1] * (1 + LOD_HYSTERESIS)
  check(lod0Shipped > 0 && lod1Shipped > lod0Shipped && lod2Shipped > lod1Shipped && furthest(0) <= edge0 && furthest(1) > edge0 && furthest(1) <= edge1 && furthest(2) > edge1 && furthest(2) <= LOD_BANDS[2] * (1 + LOD_HYSTERESIS),
    `as shipped LOD0 runs from the eye to ${LOD_BANDS[0]} m, LOD1 from there to ${LOD_BANDS[1]} m and LOD2 from there to ${LOD_BANDS[2]} m`,
    `LOD0 ${lod0Shipped} out to ${furthest(0).toFixed(1)} m, LOD1 ${lod1Shipped} out to ${furthest(1).toFixed(1)} m, LOD2 ${lod2Shipped} out to ${furthest(2).toFixed(1)} m`)
  trees.setLod0(false)
  trees.update(0, EYE, 0)
  check(count(0) === 0 && count(1) === lod0Shipped + lod1Shipped && trees.stats.lod0 === false,
    'LOD0 switched off hands its trees to LOD1',
    `LOD0 ${lod0Shipped} -> ${count(0)}, LOD1 ${lod1Shipped} -> ${count(1)}`)
  trees.setLod0(true)
  trees.update(0, EYE, 0)
  check(count(0) === lod0Shipped && count(1) === lod1Shipped && trees.stats.lod0 === true, 'and on again takes them back',
    `LOD0 ${count(0)}, LOD1 ${count(1)}`)
  trees.setLod2(false)
  trees.update(0, EYE, 0)
  check(count(2) === 0 && count(1) === lod1Shipped && trees.stats.lod2 === false && trees.tierIds[2].every((g) => trees.batch.meshes[g].count === 0),
    'LOD2 off empties its meshes and the far card starts at LOD1\'s edge',
    `LOD2 ${lod2Shipped} -> ${count(2)}, LOD1 ${count(1)}`)
  trees.setLod2(true)
  trees.update(0, EYE, 0)
  check(count(2) === lod2Shipped && trees.stats.lod2 === true, 'and on again brings the same trees back', `LOD2 ${count(2)}`)

  // `treeSolid` off: the same trees, every one in its tier's twin. On again, all but the ones mid-dissolve are back.
  const solidGeo = [...trees.tierIds[0], ...trees.tierIds[1], ...trees.tierIds[2]]
  const drawnIn = (ids) => ids.reduce((n, g) => n + trees.batch.meshes[g].count, 0)
  const nearDrawn = drawnIn(solidGeo) + drawnIn(solidGeo.map((g) => trees.batch.twin[g]))
  trees.setSolid(false)
  check(drawnIn(solidGeo) === 0 && drawnIn(solidGeo.map((g) => trees.batch.twin[g])) === nearDrawn && trees.stats.solid === false,
    'solid off moves every mesh-tier instance to the fade program and leaves the solid meshes empty',
    `${drawnIn(solidGeo)} solid, ${drawnIn(solidGeo.map((g) => trees.batch.twin[g]))} of ${nearDrawn} in the twins`)
  trees.setSolid(true)
  const timed = solidGeo.reduce((n, g) => {
    const twin = trees.batch.twin[g]
    for (let k = 0; k < trees.batch.meshes[twin].count; k++) if (trees.batch.fade[trees.batch.shared.owner[twin][k]] === 1) n++
    return n
  }, 0)
  check(timed === 0 && drawnIn(solidGeo) + drawnIn(solidGeo.map((g) => trees.batch.twin[g])) === nearDrawn && trees.stats.solid === true,
    'and on again returns every one that is not mid-dissolve',
    `${drawnIn(solidGeo)} solid, ${timed} untimed left in the twins`)

  // Assemble each program the way check-shaders does, so the claims are about the GLSL and not the flags.
  const { cutout, solid, fade } = trees.materials
  const assemble = (material) => {
    const shader = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.lambert.vertexShader,
      fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
    }
    material.onBeforeCompile(shader, { capabilities: { isWebGL2: true } })
    return shader.fragmentShader
  }
  const DISSOLVE = 'abs( vPropFade ) <= fadeT ) discard'
  const keys = [cutout, solid, fade].map((m) => m.customProgramCacheKey())
  check(solid.alphaTest === 0 && !assemble(solid).includes('discard'),
    'the solid program has no alpha test and no discard anywhere in it, so early depth reject is on for every mesh tier',
    `key ${keys[1]}`)
  const fadeSrc = assemble(fade)
  check(fade.alphaTest === 0 && fadeSrc.includes(DISSOLVE) && fadeSrc.split('discard').length === 2,
    'the fade program has the dissolve and no other discard, so a tree looks the same in its twin as in its solid mesh',
    `${fadeSrc.split('discard').length - 1} discards`)
  // three keys the alpha test itself, off the material and not off this key.
  const programs = [cutout, solid, fade].map((m, k) => `${keys[k]}${m.alphaTest > 0 ? ' +alphaTest' : ''}`)
  check(new Set(programs).size === 3 && keys.every((k) => k.includes('-mirror')),
    'the three materials compile three programs, and each turns its spun cards over on half the trees',
    programs.join('  '))

  const shipped = cutout.alphaTest
  check(shipped > 0 && assemble(cutout).includes(DISSOLVE), 'the far card is an alpha CUTOUT with the dissolve, which is what makes the other switch worth throwing',
    `alphaTest ${shipped}`)
  const version = cutout.version
  trees.setCutout(false)
  check(cutout.alphaTest === 0 && cutout.version > version,
    'no cutout zeroes the reject and recompiles, since USE_ALPHATEST is keyed off the threshold at compile time',
    `alphaTest ${cutout.alphaTest}, version ${version} -> ${cutout.version}`)
  check(trees.stats.cutout === false, 'and the stats row says so')
  const offKey = cutout.customProgramCacheKey()
  check(!assemble(cutout).includes('discard') && !assemble(fade).includes('discard'),
    'and it compiles the dissolve out of the far card and the twins with it, so no tree program has a discard at all',
    `key ${offKey}`)
  trees.setCutout(true)
  check(cutout.alphaTest === shipped && trees.stats.cutout === true,
    'and turning it back on restores the threshold the material shipped with rather than a number typed beside it',
    `alphaTest ${cutout.alphaTest}, shipped ${shipped}`)
  check(assemble(cutout).includes(DISSOLVE) && assemble(fade).includes(DISSOLVE) && cutout.customProgramCacheKey() !== offKey && !assemble(solid).includes('discard'),
    'and the dissolve comes back under a different program key, with the solid program still free of it',
    `key ${cutout.customProgramCacheKey()}`)
  // The pitch is compiled over one range of layers; the single card's layer has to fall inside it, and the clump pictures in the card pool carry the same tilt.
  const cardLayers = trees.tierIds[trees.cardTier].map((g) => trees.batch.meshes[g].geometry.attributes.texLayer.array[0])
  const tilt = cutout.customProgramCacheKey().match(/-tilt([\d.]+)\.(\d+)\.(\d+)/)
  const pictures = trees.clumpPicture.flat()
  check(tilt && Number(tilt[1]) === CARD_TILT && cardLayers.every((l) => l >= Number(tilt[2]) && l <= Number(tilt[3])) && pictures.every((i) => trees.litterCards.mode[i].y === CARD_TILT),
    `every card, single and clump, pitches ${CARD_TILT} of the way to face an eye above it`,
    `key ${cutout.customProgramCacheKey()}, card layers ${cardLayers.join(' ')}, clump pictures ${pictures.join(' ')}`)
}

// --- 9b2. a dissolve never retracts -----------------------------------------
//
// THE ARTEFACT THIS EXISTS FOR, reported from the headset: fly forward and far
// trees dissolve IN and then, a second later, dissolve back OUT again. It reads
// as the world rubber-banding away from the player, and it is worse than a
// pop-in, because a pop-in at least resolves. A prop that has been shown has
// made a promise; the only honest way to take it back is for the player to
// travel far enough that the prop is genuinely behind them.
//
// Two things caused it and both are boundary arithmetic in rim.js -- a
// hysteresis quoted in METRES against gone-distances that run from 8 m to
// 1.5 km, and the sweep's motion slack pushing the SHOW boundary outward, which
// admits props that are outside their own keep radius and hands them back when
// the slack decays. Neither throws, both are invisible standing still, and the
// second only appears above about 20 m/s. So the camera is flown here.
//
// WHAT IS MEASURED is not "did anything dissolve out" -- flying past a tree and
// leaving it behind is the mechanism working. It is whether a tree that
// dissolved IN ever got properly inside its own trigger radius before it went:
// one that only ever grazed the boundary was shown by the slack or by the
// hysteresis being too narrow at its distance, and is exactly the churn above.
//
// 20 m/s IS THE SPEED THE ZERO HOLDS AT. The slack scales with camera speed, so
// flying faster widens the very thing being gated: at 20 m/s the fixed rim shows
// none of this in six seconds and the boundary arithmetic it replaced shows 15,
// which is the signal this gate is for. At 60 m/s a few dozen still slip through
// and nothing here claims otherwise.

const mOrig = new THREE.Matrix4()
const mDup = new THREE.Matrix4()

console.log('\n-- a dissolve does not retract --')
{
  const SPEED = 20
  const FLY_S = 4
  const TOTAL_S = 6
  const DT = 1 / 72
  const fly = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: DRAW_RADIUS })
  fly.place(0, 0)
  const n = fly.maxInstances
  const wasHidden = new Uint8Array(n)
  const shown = new Uint8Array(n)
  const minD = new Float32Array(n).fill(Infinity)
  let ins = 0
  let outs = 0
  let grazed = 0
  let z = 0
  // Settle first, and take the standing-still picture as the baseline: at boot
  // every instance is FRESH and resolves with no transition at all, which is not
  // a dissolve and must not be counted as one.
  setPropClock(0)
  fly.update(0, EYE, 0)
  for (let i = 0; i < n; i++) wasHidden[i] = fly.rim.isHidden(i) ? 1 : 0
  for (let f = 1; f * DT < TOTAL_S; f++) {
    const t = f * DT
    if (t < FLY_S) z -= SPEED * DT
    setPropClock(t)
    fly.update(0, EYE, z)
    for (let i = 0; i < n; i++) {
      const hidden = fly.rim.isHidden(i) ? 1 : 0
      if (!hidden) {
        const dx = fly.instX[i]
        const dy = fly.instY[i] - EYE
        const dz = fly.instZ[i] - z
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
        if (d < minD[i]) minD[i] = d
      }
      if (hidden !== wasHidden[i]) {
        if (hidden) {
          outs++
          // A retraction only counts against the rim if the tree never came
          // inside its own trigger AT ALL. That is the whole claim: a prop shown
          // by the slack is one standing outside the radius its own rank bought,
          // and it is the only kind that has nothing to lose by going again. A
          // tree that got inside and then left is the player having walked past
          // it, however narrowly -- how narrowly is set by its LATERAL offset
          // from the flight line, which is a fact about where it stands and not
          // about the rim.
          if (shown[i] && minD[i] > fly.rim.gone[i] * RIM_AT) grazed++
        } else {
          ins++
          shown[i] = 1
          minD[i] = Infinity
        }
        wasHidden[i] = hidden
      }
    }
  }
  check(ins > 200, 'flying forward brings trees in through the rim, so this gate has something to say',
    `${ins} dissolved in over ${FLY_S} s at ${SPEED} m/s`)
  check(grazed === 0,
    'and not one of them dissolved back out without the camera having gone properly past it',
    `${outs} dissolved out, ${grazed} of them never inside their own trigger`)
}

// --- 9b3. the LOD swap dissolves rather than cutting ------------------------
//
// EVERY BAND CROSSING IS A CROSS-DISSOLVE, at all three boundaries. The arena
// has no per-instance geometry, so the departing tier has to be held by a
// DUPLICATE INSTANCE living in the departing tier's own mesh, stamped with the
// same start as the original and the opposite direction. Which makes the failure
// modes bookkeeping rather than looks:
//
//   THE GHOST LEAKS. A duplicate whose fade is never retired is a second tree
//   standing inside the first forever, drawn, holding a pool id and a mesh slot.
//   A slow leak empties the pool, and running dry THROWS in _growTile.
//   THE HALVES DISAGREE ON THE START. The two thresholds are complements of one
//   clock reading; different readings mean coverage that does not sum to one,
//   and the tree flickers thin or doubles its silhouette for the window.
//   THE GHOST IS THE WRONG TREE. It carries its own matrix and tint, copied at
//   the moment of the swap, and a copy that missed either draws a differently
//   sized or differently lit tree inside the one dissolving.
//
// So the camera is walked and the invariant `placed + in flight + free = pool`
// is checked as it goes: that closes over all three.

console.log('\n-- the LOD swap dissolves --')
{
  // Far enough to carry a tree out through the LAST band, which the dead band
  // puts 12% further out going that way: a walk shorter than that margin never
  // sees the outward half of the far swap at all.
  const SPEED = 4
  const SECONDS = 5
  const walk = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: DRAW_RADIUS })
  walk.cardsReady()
  walk.place(0, 0)
  const n = walk.maxInstances
  const prevTier = new Int8Array(n).fill(-1)
  // A pool id outlives the tree that held it, so a swap is only a swap for an id
  // that was standing in a tile on the previous frame too. Without this, an id
  // recycled into a new tile reads as its predecessor's tier changing.
  let seen = new Uint8Array(n)
  let prevSeen = new Uint8Array(n)
  const pairs = new Set()
  let swaps = 0
  let missed = 0
  let peakFlight = 0
  let leaks = 0
  let indexBroken = 0
  let wrongGhost = 0
  let startsDisagree = 0
  let gap = null
  let z = 0
  // BOOT IS NOT A SWAP, but it looks exactly like one: _growTile hands every new
  // tree the card tier, so the first update inside the near ring re-tiers a few
  // hundred at once and pins the in-flight ceiling for a fade window. The whole
  // burst is let through and retired before the walk starts.
  for (let f = 0; f < 24; f++) {
    setPropClock(f / 72)
    walk.update(0, EYE, 0)
  }
  for (let i = 0; i < n; i++) prevTier[i] = walk.tierAt[i]
  for (const tile of walk.tiles.values()) for (let k = 0; k < tile.n; k++) prevSeen[tile.ids[k]] = 1
  // What "the same start, opposite directions" looks like once material.js has
  // packed the two into one float. Taken from the fade API itself on a spare id
  // rather than typed in, so the gate keeps meaning that when the packing moves.
  const spare = walk.tiles.values().next().value.ids[0]
  setPropFadeTimerAt(walk.batch, spare, 12, true)
  const stampIn = walk.batch.fade[spare]
  setPropFadeTimerAt(walk.batch, spare, 12, false)
  const wantGap = stampIn - walk.batch.fade[spare]
  setPropSolidAt(walk.batch, spare)

  const FRAMES = Math.round(SECONDS * 72)
  for (let f = 1; f <= FRAMES; f++) {
    z -= SPEED / 72
    setPropClock(0.5 + f / 72)
    walk.update(0, EYE, z)

    seen.fill(0)
    for (const tile of walk.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const i = tile.ids[k]
        seen[i] = 1
        const tier = walk.tierAt[i]
        if (tier === prevTier[i]) continue
        if (prevSeen[i] && prevTier[i] >= 0 && tier >= 0) {
          swaps++
          pairs.add(`${prevTier[i]}>${tier}`)
          // The rim outranks the swap and owns the slot while it runs, and a
          // tree it is hiding draws nothing on either tier, so a clump flip
          // there has nothing to dissolve; every other refusal is a ceiling,
          // and the walk is slow enough not to reach one (asserted separately
          // through peakFlight).
          if (walk.fadeAt[i] < 0 && !walk.rim.isBusy(i) && !walk.rim.isHidden(i)) missed++
        }
        prevTier[i] = tier
      }
    }
    const swap = prevSeen
    prevSeen = seen
    seen = swap

    peakFlight = Math.max(peakFlight, walk.fades.length)
    if (walk.placed + walk.fades.length + walk.freeCount !== walk.maxInstances) leaks++
    // fadeAt is the index back, and the swap-remove that keeps `fades` dense
    // rewrites it. An entry it no longer names is a fade nothing can end early:
    // the rim cannot preempt it and a second crossing cannot finish it, so the
    // duplicate outlives its window and the sweep hands back a slot whose
    // original has already moved on.
    for (let k = 0; k < walk.fades.length; k++) if (walk.fadeAt[walk.fades[k].orig] !== k) indexBroken++

    // The ghosts, while they are up: same species, a tier the original is not
    // wearing, the original's matrix AS COMPOSED FOR THAT TIER (a clump card
    // stands at its own scale), the clump picture exactly when that tier is
    // the clump, and a pair of stamps that differ by one fixed bias -- which
    // is what "the same start, opposite directions" reduces to once
    // material.js has packed them.
    for (const fade of walk.fades) {
      const drawnIn = walk.batch.geoAt[fade.dup]
      const pooled = drawnIn >= walk.batch.cardBase
      const g = pooled ? drawnIn : walk.batch.solidOf[drawnIn]
      const vc = walk.variantCount
      const ghostTier = pooled ? walk.clumpTier : Math.floor(g / vc)
      // A ghost is dissolving by definition, so it draws in the twin of any tier that has one.
      // A pooled card is every species' one geometry, and its picture, checked below, carries the species.
      if ((!pooled && g % vc !== walk.variantAt[fade.orig]) || ghostTier === walk.tierAt[fade.orig] || (!pooled && drawnIn !== walk.batch.twin[g])) {
        wrongGhost++
        continue
      }
      mOrig.copy(walk._composeAt(fade.orig, ghostTier))
      walk.batch.getMatrixAt(fade.dup, mDup)
      // The arena keeps its matrices in float32; the composed one is float64.
      for (let e = 0; e < 16; e++) if (Math.fround(mOrig.elements[e]) !== mDup.elements[e]) wrongGhost++
      const wantShift = ghostTier === walk.clumpTier ? walk.clumpPicture[walk.variantAt[fade.orig]][walk.instPicture[fade.orig]] : 0
      if (walk.batch.layer[fade.dup] !== wantShift) wrongGhost++
      gap = walk.batch.fade[fade.orig] - walk.batch.fade[fade.dup]
      // A millisecond of slack: the fade-in half is packed against a bias of
      // 4096 and a float32 resolves half a millisecond there, so the two halves'
      // stamps quantize differently even when the start is the same reading.
      if (Math.abs(gap - wantGap) > 1e-3) startsDisagree++
    }
  }

  // Every band that is on, crossed both ways, and the single-to-clump flip both
  // ways past the full ring. Derived so the gate keeps covering the WHOLE ladder
  // when a rung is added or retired rather than silently covering less of it.
  // The last band ends at the full ring, so a tree may also cross straight between it and a clump; whether one does on this walk is the tiles' re-cut timing.
  const on = [...walk.bandSq].map((b, t) => (b > 0 ? t : -1)).filter((t) => t >= 0)
  const wantPairs = [`${walk.cardTier}>${walk.clumpTier}`, `${walk.clumpTier}>${walk.cardTier}`]
  on.forEach((t, k) => {
    const next = k + 1 < on.length ? on[k + 1] : walk.cardTier
    wantPairs.push(`${t}>${next}`, `${next}>${t}`)
  })
  const last = on[on.length - 1]
  const mayPairs = [`${last}>${walk.clumpTier}`, `${walk.clumpTier}>${last}`]
  check(swaps > 50 && on.length === 3 && wantPairs.every((p) => pairs.has(p)) && [...pairs].every((p) => wantPairs.includes(p) || mayPairs.includes(p)),
    'walking crosses every band in both directions, and the clump band both ways, so this gate covers the whole ladder',
    `${swaps} swaps: ${[...pairs].sort().join(' ')}, wanted ${wantPairs.sort().join(' ')}`)
  check(missed === 0,
    'and every one of them dissolved rather than cut -- including the swap between the mesh and its cutout',
    `${missed} swaps with no duplicate and no rim fade to explain it`)
  check(peakFlight > 0 && peakFlight < TREE_TUNING.FADE_MAX_INFLIGHT,
    'a walking player never reaches the in-flight ceiling, so no swap of theirs pops',
    `${peakFlight} duplicates at the peak against a ceiling of ${TREE_TUNING.FADE_MAX_INFLIGHT}`)
  check(wrongGhost === 0,
    'and every duplicate is the same tree, at the same matrix, wearing the tier its original left',
    `${wrongGhost} mismatched`)
  check(startsDisagree === 0,
    'and both halves carry the same start, so their thresholds sum to full coverage',
    `${walk.fades.length} in flight, stamps ${gap === null ? 'n/a' : gap.toFixed(3)} apart, ${wantGap.toFixed(3)} wanted`)
  check(indexBroken === 0, 'and every fade in flight is the one its original names, so any of them can be ended early',
    `${indexBroken} entries orphaned from fadeAt`)
  check(leaks === 0, 'the pool closes every frame: placed + in flight + free = pool',
    `${walk.placed} + ${walk.fades.length} + ${walk.freeCount} = ${walk.maxInstances}`)

  // THE RIM OUTRANKS THE SWAP and the callback that enforces it is easy to lose:
  // nothing throws without it, the ghost simply stays lit while its original
  // dithers away underneath, and what the player sees is a tree that will not
  // leave. Provoked directly rather than waited for.
  {
    const busy = walk.fades[0]
    const freeBefore = walk.freeCount
    walk.rim.retire(busy.orig, getPropClock())
    check(walk.fadeAt[busy.orig] === -1 && walk.freeCount === freeBefore + 1,
      'a rim dissolve starting mid-swap takes the duplicate back rather than stranding it',
      `pool ${freeBefore} -> ${walk.freeCount}`)
  }

  // A FLIGHT, WHICH IS WHERE THE CEILINGS ACTUALLY BIND. Half the forest changes
  // tier in a frame at this speed, so `_crossFade` spends most of it refusing:
  // the refusals have to be refusals -- a pop, which is what the swap was before
  // any of this -- and not a mesh filling up, which THROWS in _alloc and takes
  // the frame with it. Same invariants, so a fade orphaned by a second crossing
  // inside one window shows up here even though a walker never crosses twice
  // that fast.
  //
  // The speed it takes to fill the ceiling is a function of the LADDER: every
  // boundary is a ring of trees crossing, and the crossings per frame scale with
  // the ring's circumference. Retiring a rung retires its ring, so this is set
  // above what the ladder needs rather than at a walking pace.
  const FLIGHT_SPEED = 400
  let flightLeaks = 0
  let flightOrphans = 0
  let flightPeak = 0
  for (let f = 1; f <= 144; f++) {
    z -= FLIGHT_SPEED / 72
    setPropClock(0.5 + (FRAMES + f) / 72)
    walk.update(0, EYE, z)
    flightPeak = Math.max(flightPeak, walk.fades.length)
    if (walk.placed + walk.fades.length + walk.freeCount !== walk.maxInstances) flightLeaks++
    for (let k = 0; k < walk.fades.length; k++) if (walk.fadeAt[walk.fades[k].orig] !== k) flightOrphans++
  }
  check(flightPeak === TREE_TUNING.FADE_MAX_INFLIGHT,
    'flying fills the in-flight ceiling, and the swaps past it pop rather than throw',
    `${flightPeak} duplicates at ${FLIGHT_SPEED} m/s against a ceiling of ${TREE_TUNING.FADE_MAX_INFLIGHT}`)
  check(flightLeaks === 0 && flightOrphans === 0,
    'and the books still close at that speed',
    `${flightLeaks} frames out of balance, ${flightOrphans} orphaned entries`)

  // And everything retires. The clock is advanced past the window with the
  // camera standing still, which is the state a player is in most of the time.
  for (let f = 0; f < 40; f++) {
    setPropClock(0.5 + (FRAMES + 144 + f) / 72)
    walk.update(0, EYE, z)
  }
  let stamped = 0
  for (const tile of walk.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      if (walk.batch.fade[tile.ids[k]] !== 1 && !walk.rim.isBusy(tile.ids[k]) && !walk.veiled.has(tile.ids[k])) stamped++
    }
  }
  check(walk.fades.length === 0 && walk.fadeTris === 0,
    'standing still for longer than the window leaves no duplicate and no ghost triangles',
    `${walk.fades.length} in flight, ${walk.fadeTris} triangles`)
  check(stamped === 0,
    'and every tree is back to the never-fade default, so no id carries a stale clock reading',
    `${stamped} still stamped`)
  check(walk.placed + walk.freeCount === walk.maxInstances,
    'and the pool is whole again',
    `${walk.placed} placed, ${walk.freeCount} free, ${walk.maxInstances} pool`)

  // TELEPORTING CUTS: with dissolves off (the headset under teleport
  // locomotion), a run of 6 m blinks swaps tiers and crosses the rim without
  // stamping anything, so every tree is whole or gone on the frame it changes.
  setDissolves(false)
  const tierBefore = new Int16Array(walk.maxInstances).fill(-1)
  const hiddenBefore = new Uint8Array(walk.maxInstances)
  let cutSwaps = 0
  let cutRim = 0
  let cutStarted = 0
  let cutStamped = 0
  let cutWrongVis = 0
  let clockF = FRAMES + 184
  for (let jump = 0; jump < 12; jump++) {
    for (const tile of walk.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const i = tile.ids[k]
        tierBefore[i] = walk.tierAt[i]
        hiddenBefore[i] = walk.rim.isHidden(i) ? 1 : 0
      }
    }
    z -= 6
    for (let f = 0; f < 9; f++) {
      setPropClock(0.5 + clockF++ / 72)
      walk.update(0, EYE, z)
      cutStarted += walk.fades.length + walk.rim.flightN
      for (const tile of walk.tiles.values()) {
        for (let k = 0; k < tile.n; k++) {
          const i = tile.ids[k]
          if (walk.batch.fade[i] !== 1 && !walk.veiled.has(i)) cutStamped++
          if (walk.batch.getVisibleAt(i) === walk.rim.isHidden(i)) cutWrongVis++
        }
      }
    }
    for (const tile of walk.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const i = tile.ids[k]
        if (tierBefore[i] >= 0 && walk.tierAt[i] >= 0 && walk.tierAt[i] !== tierBefore[i]) cutSwaps++
        if (tierBefore[i] >= 0 && (walk.rim.isHidden(i) ? 1 : 0) !== hiddenBefore[i]) cutRim++
      }
    }
  }
  setDissolves(true)
  check(cutSwaps > 0 && cutRim > 0 && cutStarted === 0,
    'with dissolves off, teleport blinks swap tiers and cross the rim with no duplicate and no rim fade in flight',
    `${cutSwaps} swaps, ${cutRim} rim crossings, ${cutStarted} fade-frames in flight`)
  check(cutStamped === 0 && cutWrongVis === 0,
    'and every tree is unstamped and drawn exactly when the rim is not hiding it',
    `${cutStamped} stamped, ${cutWrongVis} drawn against the rim's state, pool ${JSON.stringify(walk.litterCards.stats)}`)
}

// --- 9b4. the crown you stand in -------------------------------------------
//
// A tree goes see-through while the head is in its canopy (trees.js header, THE
// CROWN YOU STAND IN). It shares the fade slot with the LOD swap and the rim,
// so what can go wrong is a tree left see-through after she has gone.

console.log('\n-- the crown you stand in --')
{
  const { VEIL_SHARE, VEIL_SECONDS } = TREE_TUNING
  const wood = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: DRAW_RADIUS })
  wood.cardsReady()
  wood.place(0, 0)
  let clock = 20
  const stand = (x, y, z, seconds) => {
    for (let f = 0; f < Math.round(seconds * 72); f++) {
      setPropClock(clock += 1 / 72)
      wood.update(x, y, z)
    }
  }
  const settle = PROP_FADE_SECONDS + VEIL_SECONDS + 0.2
  stand(0, EYE, 0, settle)

  // Every tree near the head, against the cone written out here from the tree's published numbers: `gap` is metres outside it, below 0 inside.
  const crownGap = (i, x, y, z) => {
    const v = wood.variantAt[i]
    const u = bank.tiers[0].geometries[v].userData.tree
    const tall = wood.instScale[i] * wood.instStretch[i]
    const base = wood.instY[i] + u.firstBranchHeight * tall
    const top = wood.instY[i] + u.height * tall
    return Math.max(base - y, y - top, Math.hypot(wood.instX[i] - x, wood.instZ[i] - z) - wood.unitCrownRadius[v] * wood.instScale[i] * Math.min(1, Math.max(0, (top - y) / (top - base))))
  }
  const ids = []
  for (const tile of wood.tiles.values()) for (let k = 0; k < tile.n; k++) ids.push(tile.ids[k])
  const arena = wood.batch
  const inTwin = (i) => arena.geoAt[i] === arena.twin[wood.tierIds[wood.tierAt[i]][wood.variantAt[i]]]
  const whole = (i) => arena.fade[i] === 1 && !inTwin(i)

  const tree = ids.filter((i) => wood.tierAt[i] === 0).sort((a, b) => wood.instScale[b] - wood.instScale[a])[0]
  const u = bank.tiers[0].geometries[wood.variantAt[tree]].userData.tree
  const tall = wood.instScale[tree] * wood.instStretch[tree]
  const inY = wood.instY[tree] + (u.firstBranchHeight + 0.25 * (u.height - u.firstBranchHeight)) * tall
  const inX = wood.instX[tree] + 0.5
  const inZ = wood.instZ[tree]

  // Start under the boughs, since the origin may itself be inside this crown.
  const underY = wood.instY[tree] + u.firstBranchHeight * tall - TREE_TUNING.VEIL_LEAVE - 0.1
  stand(inX, underY, inZ, settle)
  stand(inX, inY, inZ, 1 / 72)
  const first = arena.fade[tree]
  check(first < 1 && first > VEIL_SHARE, 'a crown her head enters starts to thin rather than cutting', `${first.toFixed(2)} of its pixels after one frame`)
  stand(inX, inY, inZ, settle)
  check(arena.fade[tree] === VEIL_SHARE && inTwin(tree) && wood.stats.veiled === wood.veiled.size,
    `and holds at ${VEIL_SHARE * 100}% of its pixels, drawn by its tier's twin, since the solid program cannot reject one`,
    `slot ${arena.fade[tree]}`)
  const near = ids.filter((i) => wood.tierAt[i] >= 0 && wood.tierAt[i] <= 2 && !wood.rim.isHidden(i))
  const missedIn = near.filter((i) => crownGap(i, inX, inY, inZ) < -TREE_TUNING.VEIL_DEPTH && arena.fade[i] !== VEIL_SHARE)
  const strayOut = near.filter((i) => crownGap(i, inX, inY, inZ) > -TREE_TUNING.VEIL_LEAVE && !whole(i))
  check(missedIn.length === 0 && strayOut.length === 0,
    'every tree whose crown her head is 50 cm inside is see-through and every one it is barely in or out of is whole',
    `${wood.veiled.size} see-through of ${near.length} near trees, ${missedIn.length} missed, ${strayOut.length} strays`)

  // Coming in from the side at that height: whole 40 cm into the cone, thinned 60 cm in.
  {
    const skin = wood.unitCrownRadius[wood.variantAt[tree]] * wood.instScale[tree] * 0.75, share = []
    stand(wood.instX[tree] + skin + 1, inY, inZ, settle)
    for (const deep of [0.4, 0.6]) { stand(wood.instX[tree] + skin - deep, inY, inZ, settle); share.push(arena.fade[tree]) }
    check(TREE_TUNING.VEIL_DEPTH === 0.5 && share[0] === 1 && share[1] === VEIL_SHARE, 'a crown stays whole until her head is 50 cm inside it', share.join(' then '))
    stand(inX, inY, inZ, settle)
  }

  // The taller a tree, the likelier a Scots pine, and half of them all are.
  {
    const big = ids.map((i) => [wood.instScale[i] * wood.instStretch[i], wood.variantName[wood.variantAt[i]] === 'scots-pine']).sort((a, b) => a[0] - b[0])
    const share = (list) => list.filter((t) => t[1]).length / list.length, fifth = Math.floor(big.length / 5)
    const all = share(big), low = share(big.slice(0, fifth)), high = share(big.slice(-fifth))
    check(Math.abs(all - 0.5) < 0.04 && low > 0.15 && low < 0.4 && high > 0.6 && high < 0.9, 'half the wood is Scots pine, a taller tree likelier one, and both kinds stand at every size', `${(all * 100).toFixed(0)}% of ${big.length}; shortest fifth ${(low * 100).toFixed(0)}%, tallest ${(high * 100).toFixed(0)}%`)
    let kept = 0, off = 0
    for (const tile of [...wood.tiles.values()].slice(0, 40)) {
      const pure = new Map(); wood._walkPure(tile.tx, tile.tz, (x, z, v) => pure.set(`${Math.fround(x)},${Math.fround(z)}`, v))
      for (let k = 0; k < tile.n; k++) { const i = tile.ids[k], v = pure.get(`${wood.instX[i]},${wood.instZ[i]}`); if (v === undefined) continue; kept++; if (v !== wood.variantAt[i]) off++ }
    }
    check(kept > 100 && off === 0, 'and the pure walk names the same species the pool grew', `${kept} trees, ${off} off`)
    let stands = 0, worst = 0
    for (const tile of [...wood.tiles.values()].slice(0, 40)) {
      const b = wood.pureStandsInto(tile.tx, tile.tz, []), at = new Map()
      for (let o = 0; o < b.length; o += TRUNK_STRIDE) at.set(`${b[o]},${b[o + 2]}`, b.slice(o, o + TRUNK_STRIDE))
      for (let k = 0; k < tile.n; k++) {
        const i = tile.ids[k], p = at.get(`${wood.instX[i]},${wood.instZ[i]}`)
        if (p === undefined) continue
        stands++
        const grown = [wood.instX[i], wood.instY[i], wood.instZ[i], wood.unitTrunkRadius[wood.variantAt[i]] * wood.instScale[i], wood.instScale[i], wood.instYaw[i], wood.variantAt[i], wood.instStretch[i]]
        worst = Math.max(worst, ...grown.map((v, n) => Math.abs(v - p[n])))
      }
    }
    check(stands > 100 && worst < 1e-3, 'and pureStandsInto stands, turns and sinks each as the pool did', `${stands} trees, worst off by ${worst.toExponential(1)}`)
  }

  // Beside the trunk, under the lowest bough.
  stand(inX, underY, inZ, settle)
  check(whole(tree) && !wood.veiled.has(tree), 'under its boughs the tree is whole again, back in its solid mesh', `slot ${arena.fade[tree]}`)

  // The other owners of the slot, each taking a held tree.
  stand(inX, inY, inZ, settle)
  wood.setCardsOnly(true)
  wood.update(inX, inY, inZ)
  check(arena.fade[tree] === 1 && wood.veiled.size === 0, 'a held tree sent to its far card is whole there')
  wood.setCardsOnly(false)
  stand(inX, inY, inZ, settle)
  const wasHeld = wood.veiled.has(tree)
  wood.rim.retire(tree, getPropClock())
  check(wasHeld && !wood.veiled.has(tree) && arena.fade[tree] < 0, 'and the rim takes the slot off one it hides')

  const far = 3 * DRAW_RADIUS
  // The tree retired by hand above finishes dissolving first: a jump walks each tile once, and the walk leaves a tree in mid-fade alone.
  stand(inX, inY, inZ, settle)
  stand(0, EYE, 0, settle)
  stand(inX, inY, inZ, settle)
  const heldBefore = [...wood.veiled.keys()]
  wood.place(far, far)
  wood.update(far, EYE, far)
  check(heldBefore.length > 0 && heldBefore.every((i) => !wood.veiled.has(i) || crownGap(i, far, EYE, far) < -TREE_TUNING.VEIL_LEAVE)
    && [...wood.tiles.values()].every((t) => t.ids.slice(0, t.n).every((i) => arena.fade[i] <= 0 || arena.fade[i] === 1 || wood.veiled.has(i))),
    'jumping away lets go of every tree she was in, so no reused id starts out see-through',
    `${heldBefore.length} held before`)

  // Dissolves off (teleport locomotion): no ramp.
  stand(far, EYE, far, settle)
  setDissolves(false)
  const other = [...wood.tiles.values()].flatMap((t) => [...t.ids.slice(0, t.n)]).find((i) => wood.tierAt[i] === 0)
  const ou = bank.tiers[0].geometries[wood.variantAt[other]].userData.tree
  setPropClock(clock += 1 / 72)
  wood.update(wood.instX[other] + 0.3, wood.instY[other] + (ou.firstBranchHeight + 0.25 * (ou.height - ou.firstBranchHeight)) * wood.instScale[other] * wood.instStretch[other], wood.instZ[other])
  check(arena.fade[other] === VEIL_SHARE, 'with dissolves off the crown is see-through on the frame she lands in it', `slot ${arena.fade[other]}`)
  setDissolves(true)

  const refuses = [0, -0.5, 1.01, NaN].every((share) => {
    try { setPropCoverageAt(arena, tree, share) } catch { return true }
    return false
  })
  check(refuses, 'a share outside (0, 1] throws instead of reading as a clock stamp or an empty tree')
  check(/else\s*\{\s*propFade = fadeSlot;/.test(FADE_DECODE), 'and the shader draws a held share as it is written')
}

// --- 9c. the shape of the cross-dissolve ramp -------------------------------
//
// WHAT THIS IS FOR. The ramp is material.js's, shared by every dissolve in the
// world: every rim fade, and the LOD cross-dissolves the forest, rocks, grass
// and ferns all run. It is gated here because this is where the
// shader's numbers are read. A cross-dissolve conserves coverage -- the two halves take
// complementary thresholds, so the prop is fully covered from the first frame to
// the last and the only visible signal is the MIX. That is what stops the
// silhouette thinning, and it is also why the opening of the ramp is invisible:
// at 10% the arriving tier is scattered single pixels over a face the departing
// tier still fills. A LINEAR ramp therefore spends its first fifth looking like
// nothing has happened, which is read as latency between crossing the band and
// the animation starting -- reported from the headset as "a split second before
// the dithering even starts", on a fade that was in fact already running.
//
// So the ramp is eased and the promise is about its FRONT, not its length. Both
// numbers are read out of material.js's own shader source rather than restated
// here, because the thing that would break this is somebody making the ramp
// linear again, and a copy of the curve in the gate would go on passing.
{
  const src = readFileSync(new URL('../src/material.js', import.meta.url), 'utf8')
  check(/uPropClock - fadeT0 \) \*\s*\n\s*\$\{\(1 \/ PROP_FADE_SECONDS\)/.test(src),
    'the shader runs its clock off PROP_FADE_SECONDS itself, not off a second copy of the number',
    `interpolated into the GLSL as ${(1 / PROP_FADE_SECONDS).toFixed(6)}/s`)
  check(PROP_FADE_SECONDS <= 0.25,
    'and the window is a quarter second or less, so a swap resolves before it can be stared at',
    `${PROP_FADE_SECONDS * 1000} ms`)

  // The ease, evaluated rather than pattern-matched: p is linear time through
  // the window, `ease` is what the shader turns it into, and `ease` is also the
  // arriving tier's coverage because the threshold test is `abs(vPropFade) <=
  // fadeT` against a uniform dither.
  const easeSrc = /^\s*fadeP = ([^;]+);/m.exec(src)[1]
  const ease = (p) => Function('fadeP', `return ${easeSrc.replace(/([0-9])\.0\b/g, '$1')}`)(p)
  check(Math.abs(ease(0)) < 1e-9 && Math.abs(ease(1) - 1) < 1e-9,
    'the ease still starts at nothing and ends at everything, so no tier is clipped or held over',
    `f(0) = ${ease(0)}, f(1) = ${ease(1)}`)
  let mono = true
  for (let i = 1; i <= 100; i++) if (ease(i / 100) <= ease((i - 1) / 100)) mono = false
  check(mono, 'and it never goes backwards, so the dissolve does not visibly reverse mid-swap')
  check(ease(0.1) >= 0.18,
    'and it clears nearly a fifth of the swap in the first tenth of the window -- the anti-lag promise',
    `${(ease(0.1) * 100).toFixed(0)}% arrived after ${(PROP_FADE_SECONDS * 100).toFixed(0)} ms, ` +
    `against 10% if the ramp were linear`)
  check(ease(0.3) >= 0.5,
    'and half of it in the first three tenths, which is where the eye actually reads the transition',
    `${(ease(0.3) * 100).toFixed(0)}%`)

  // COVERAGE IS CONSERVED AT EVERY POINT ON THE RAMP, which is the other half of
  // the design and the one the ease must not break. Simulated against the real
  // fragment test: the departing half keeps a pixel when `1 - f > ign`, the
  // arriving half when `f > 1 - ign`, and the two must partition every pixel.
  let holes = 0
  let doubles = 0
  for (let i = 0; i <= 20; i++) {
    const f = ease(i / 20)
    for (let j = 0; j < 64; j++) {
      const ign = (j + 0.5) / 64
      const out = 1 - f > ign
      const arr = f > 1 - ign
      if (!out && !arr) holes++
      if (out && arr) doubles++
    }
  }
  check(holes === 0 && doubles === 0,
    'and exactly one of the two halves survives at every pixel, at every point on the ramp',
    `21 ramp positions x 64 dither levels, ${holes} holes, ${doubles} doubled`)
}

// --- 10b. what the cursor calls a tree, and where it thinks the tree is ------
//
// The /v2 readout names whatever is under the cursor. Two promises here: the
// NAME is one somebody can act on -- `oak`, not the bank index 2 -- and the
// pick VOLUME is the tree's own trunk
// and crown rather than a species constant. The second is what stopped the
// cursor pointing through a trunk at the fern behind it: a 3 m radius column
// from the ground up put the eye INSIDE the tree at any range you would inspect
// one from, and pick.js ranks a volume from inside by its far wall.

console.log('\n-- the cursor names a tree --')

{
  const names = trees.variantName
  check(names.length === trees.variantCount, 'every variant has a name', `${names.length} of ${trees.variantCount}`)
  check(names.length === bankSpecies.length && names.every((n, i) => n === bankSpecies[i]),
    'and the name is the species itself, not the bank index',
    names.join(' / '))
  check(new Set(names).size === names.length, 'and no two variants answer to the same name')

  // A real instance out of the placed bed, so this is the path pickProp walks.
  const tile = trees.tiles.values().next().value
  const id = tile.ids[0]
  const v = trees.variantAt[id]
  check(trees.nameAt(id) === names[v], 'a placed instance names its own variant', trees.nameAt(id))

  const trunk = trees.pickTrunkAt(id, { radius: 0, base: 0, rise: 0 })
  const crown = trees.pickCrownAt(id, { radius: 0, base: 0, rise: 0 })
  const scale = trees.instScale[id]
  const tall = scale * trees.instStretch[id]
  check(near(trunk.base, 0, 1e-9) && near(trunk.rise, crown.base, 1e-6),
    'the trunk volume runs from the ground to exactly where the crown starts',
    `trunk 0 to ${trunk.rise.toFixed(2)} m, crown from ${crown.base.toFixed(2)} m`)
  check(near(crown.base + crown.rise, trees.unitHeight[v] * tall, 1e-5),
    'and the crown stops at the tip rather than somewhere above it, the stretch included',
    `${(crown.base + crown.rise).toFixed(2)} m against a ${(trees.unitHeight[v] * tall).toFixed(2)} m tree`)
  check(near(trunk.rise, trees.unitCrownBase[v] * tall, 1e-6) && near(crown.radius, trees.unitCrownRadius[v] * scale, 1e-6),
    'and the stretch lifts the crown without widening it',
    `crown from ${trunk.rise.toFixed(2)} m at ${crown.radius.toFixed(2)} m radius, stretch ${trees.instStretch[id].toFixed(3)}`)
  check(trunk.radius > 0 && trunk.radius < crown.radius / 3,
    'the trunk is picked at trunk width and not at crown width -- the whole bug',
    `trunk r ${trunk.radius.toFixed(2)} m, crown r ${crown.radius.toFixed(2)} m`)
  check(trunk.radius > trees.unitTrunkRadius[v] * scale,
    'and a little wider than the published base radius, because the trunk is a cone drawn inside it',
    `${trunk.radius.toFixed(3)} m against ${(trees.unitTrunkRadius[v] * scale).toFixed(3)} m`)

  // Over every placed tree, not just the first: the old constant was 3 m for
  // all of them, and a sapling is a third the size of its full-grown variant --
  // so a one-species forest still spreads by nearly the SCALE range.
  const scratchSize = { radius: 0, base: 0, rise: 0 }
  let widest = 0
  let narrowest = Infinity
  let n = 0
  for (const t of trees.tiles.values()) {
    for (let k = 0; k < t.n; k++) {
      trees.pickTrunkAt(t.ids[k], scratchSize)
      widest = Math.max(widest, scratchSize.radius)
      narrowest = Math.min(narrowest, scratchSize.radius)
      n++
    }
  }
  check(widest < 3 && narrowest > 0.01 && widest / narrowest > (SCALE[1] / SCALE[0]) * 0.9,
    'and the volumes track the trees rather than being one number for the forest',
    `${n} trees, trunk pick radius ${narrowest.toFixed(3)} to ${widest.toFixed(3)} m, all under the 3 m the constant used`)
}

// --- 10b. every tree its own height and clearance -----------------------------

console.log('\n-- stretch and sink --')

{
  // The stretch and the sink are drawn per tree from their own stream, so the
  // first stream -- position, species, yaw, size -- stands exactly where it
  // did, and they show in the matrix and the pick volume rather than only in
  // the arrays.
  const t = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200 })
  t.place(0, 0)
  const m = new THREE.Matrix4()
  const p = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const sc = new THREE.Vector3()
  let n = 0
  let stLo = Infinity, stHi = -Infinity
  let skLo = Infinity, skHi = -Infinity, skSum = 0, deep = 0
  let wrongMatrix = 0
  let buried = 0
  let lowest = Infinity
  for (const tile of t.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      const st = t.instStretch[id]
      const sk = t.instSink[id]
      stLo = Math.min(stLo, st); stHi = Math.max(stHi, st)
      skLo = Math.min(skLo, sk); skHi = Math.max(skHi, sk); skSum += sk
      if (sk > 1) deep++
      n++
      t.batch.getMatrixAt(id, m)
      m.decompose(p, q, sc)
      const scale = t.instScale[id]
      // The card tiers are what is worn at 200 m; the clump wears its own scale
      // and the same stretch on it.
      const worn = t.tierAt[id] === t.clumpTier ? sc.x : scale
      if (!near(sc.x, worn, 1e-5) || !near(sc.z, worn, 1e-5) || !near(sc.y, worn * st, 1e-5)) wrongMatrix++
      if (!near(p.y, 60 - PLACEMENT.sink * scale - sk, 1e-4)) wrongMatrix++
      // The lowest hem -- unitCrownBase is the bottom of the hanging cloak,
      // not the whorl's butt -- clears the ground on every unsunk tree, and a
      // sunk tree dips it by at most its own sink: a squat pine's boughs
      // sweep the grass and nothing more of the crown goes under.
      const hem = t.unitCrownBase[t.variantAt[id]] * scale * st - PLACEMENT.sink * scale
      lowest = Math.min(lowest, hem - sk)
      if (hem <= 0.3 || hem - sk < -SINK_M) buried++
    }
  }
  check(STRETCH[0] < 1 && STRETCH[1] > 1 && SINK_M > 0 && SINK_M < 2,
    'the stretch straddles 1 and the sink is under two metres',
    `stretch ${STRETCH[0]}-${STRETCH[1]}, sink to ${SINK_M} m`)
  check(stLo >= STRETCH[0] && stHi <= STRETCH[1] && stLo < STRETCH[0] + 0.02 && stHi > STRETCH[1] - 0.02,
    'every tree is stretched within STRETCH and the range is used end to end',
    `${n} trees, ${stLo.toFixed(3)} to ${stHi.toFixed(3)}`)
  check(skLo >= 0 && skHi <= SINK_M && skHi > SINK_M * 0.9 && skSum / n < SINK_M * 0.3 && deep / n > 0.05 && deep / n < 0.2,
    'the sink runs to SINK_M and the deep ones are the occasional ones -- a mean under 30% of it, 5-20% past a metre',
    `${skLo.toFixed(3)} to ${skHi.toFixed(3)} m, mean ${(skSum / n).toFixed(3)} m, ${pct(deep / n)} past 1 m`)
  check(wrongMatrix === 0, 'the matrix carries the stretch on Y alone and the sink in the translation',
    `${wrongMatrix} of ${n} wrong`)
  check(buried === 0 && lowest > -SINK_M,
    'and the lowest hem clears the ground on every unsunk tree, and dips by no more than the sink on a sunk one',
    `lowest hem ${lowest.toFixed(2)} m over the ground`)

  // Determinism: the same seed lays the same stretch and sink, so the forest
  // you walk away from is the one you come back to.
  const again = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200 })
  again.place(0, 0)
  let differ = 0
  for (const tile of t.tiles.values()) {
    const other = again.tiles.get(tile.tx * 0x10000 + tile.tz)
    for (let k = 0; k < tile.n; k++) {
      const a = tile.ids[k], b = other.ids[k]
      if (t.instStretch[a] !== again.instStretch[b] || t.instSink[a] !== again.instSink[b] || t.instX[a] !== again.instX[b]) differ++
    }
  }
  check(differ === 0, 'and both are a pure function of position', `${differ} of ${n} differ between two boots`)

  // A shore along x = 0, water on the negative side: the bank's trees are
  // rolled deeper and nothing else about the forest moves.
  const { reach, power, hemMin } = SHORE_SINK
  check(power < 3 && power > 0 && reach > 0 && hemMin > 0, 'the shore bends the sink roll toward the deep end within a bounded reach, and stops the hem short of the ground', `power ${power}, reach ${reach} m, hem ${hemMin} m`)
  const shore = { isSubmerged: () => false, shoreDistAt: (x, z, r, h, tan) => Math.min(r, Math.max(-r, x)) }
  const bank = new Trees(new THREE.Scene(), flat, shore, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200 })
  bank.place(0, 0)
  let moved = 0, inlandDiffer = 0, deeper = 0, shallower = 0, capped = 0, underHem = 0
  let bankN = 0, bankSum = 0, bankDeep = 0, inN = 0, inSum = 0, lineN = 0, lineLow = 0, lineSweep = 0
  for (const tile of t.tiles.values()) {
    const other = bank.tiles.get(tile.tx * 0x10000 + tile.tz)
    if (!other || other.n !== tile.n) { moved++; continue }
    for (let k = 0; k < tile.n; k++) {
      const a = tile.ids[k], b = other.ids[k]
      if (t.instX[a] !== bank.instX[b] || t.instZ[a] !== bank.instZ[b] || t.instScale[a] !== bank.instScale[b]
        || t.instStretch[a] !== bank.instStretch[b] || t.instYaw[a] !== bank.instYaw[b] || t.variantAt[a] !== bank.variantAt[b]) moved++
      const x = bank.instX[b]
      const sk = bank.instSink[b]
      // The bank's cap is the tree's own hem less hemMin, never under SINK_M.
      const scale = bank.instScale[b]
      const hem0 = bank.unitCrownBase[bank.variantAt[b]] * scale * bank.instStretch[b] - PLACEMENT.sink * scale
      const cap = x >= reach ? SINK_M : Math.max(SINK_M, hem0 - hemMin)
      if (sk > cap + 1e-6) capped++
      if (cap > SINK_M && hem0 - sk < hemMin - 1e-6) underHem++
      if (x <= 0) { lineN++; if (hem0 - sk <= 1) lineLow++; if (hem0 - sk <= hemMin + 0.05) lineSweep++ }
      if (x >= reach) {
        inN++; inSum += sk
        if (sk !== t.instSink[a]) inlandDiffer++
      } else {
        bankN++; bankSum += sk; if (sk > 1) bankDeep++
        if (sk > t.instSink[a] + 1e-9) deeper++
        else if (sk < t.instSink[a] - 1e-9) shallower++
      }
    }
  }
  check(moved === 0 && inlandDiffer === 0, 'a shore moves no tree and leaves every inland sink as it was', `${moved} moved, ${inlandDiffer} inland sinks changed`)
  check(bankN > 100 && shallower === 0 && deeper > bankN * 0.95, 'and within reach of it every tree sinks at least as deep, nearly all deeper',
    `${bankN} on the bank, ${deeper} deeper, ${shallower} shallower`)
  check(bankN > 0 && bankSum / bankN > 2 * (inSum / inN) && bankDeep / bankN > 0.3,
    'so the bank\'s boughs hang low: its mean sink is over twice the inland one and a third of its trees are past a metre',
    `bank mean ${(bankSum / bankN).toFixed(2)} m (${(100 * bankDeep / bankN).toFixed(0)}% past 1 m) vs inland ${(inSum / inN).toFixed(2)} m`)
  check(capped === 0 && underHem === 0, 'and the cap is each tree\'s own hem less hemMin, never under SINK_M, so a tall bank tree sinks deep and no hem goes under', `${capped} over their cap, ${underHem} hems under hemMin`)
  check(lineN > 100 && lineLow / lineN > 0.6 && lineSweep / lineN > 0.2,
    'at the waterline two thirds of the trees hang a bough within a metre of the ground and a fifth sweep it -- the wood closes into a wall at a lake',
    `${lineN} at the line, ${(100 * lineLow / lineN).toFixed(0)}% within a metre, ${(100 * lineSweep / lineN).toFixed(0)}% sweeping`)
  bank.dispose()
  t.dispose()
  again.dispose()
}

trees.dispose()

// --- 11. placement ----------------------------------------------------------

console.log('\n-- placement --')

{
  const one = (field, water) => {
    const t = new Trees(new THREE.Scene(), field, water, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200 })
    t.place(0, 0)
    const n = t.placed
    t.dispose()
    return n
  }
  const wet = { isSubmerged: () => true }
  const cliff = { ...flat, scatterAt: (x, z, cell, out) => { out.h = 60; out.tan = 9; return out } }
  const sunk = { ...flat, scatterAt: (x, z, cell, out) => { out.h = 1; out.tan = 0; return out } }
  const snowy = { ...flat, scatterAt: (x, z, cell, out) => { out.h = TREELINE.peak; out.tan = 0; return out }, snowLineAt: () => 60 }

  const baseline = one(flat, dry)
  check(baseline > 1000, 'the reference bed does grow trees', `${baseline} at 200 m`)
  check(one(flat, wet) === 0, 'no trees in a lake')
  check(one(cliff, dry) === 0, 'no trees on a cliff')
  check(one(sunk, dry) === 0, 'no trees below the minimum elevation')
  check(one(snowy, dry) === 0, 'no trees at the peak')

  // THE TREELINE IS A GRADIENT. Mean height and scale of the bed on flat ground
  // `zone` of the way up the snow zone (below 0: under the snow line), so every
  // candidate reads the same point on the gradient.
  const at = (zone, opts = {}) => {
    const above = zone <= 0 ? -100 : (TREELINE.peak - 60) * zone / (1 - zone)
    if (zone > 0 && Math.abs(snowZoneAt(60, above) - zone) > 1e-9) throw new Error(`the fixture stands at ${snowZoneAt(60, above)} of the zone, not ${zone}`)
    const t = new Trees(new THREE.Scene(), { ...flat, snowLineAt: () => 60 - above }, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, ...opts })
    t.place(0, 0)
    // The tree's own scale, not its matrix's: a clump draws at CLUMP_SCALE.
    let sum = 0
    let clumps = 0
    for (const tile of t.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        sum += t.instScale[tile.ids[k]]
        if (t.farTierAt[tile.ids[k]] === t.clumpTier) clumps++
      }
    }
    const out = { n: t.placed, scale: sum / Math.max(1, t.placed), clumps }
    t.dispose()
    return out
  }
  const ref = at(-1)
  const low = at(TREELINE.full)
  const mid = at((TREELINE.full + TREELINE.bare) / 2)
  const high = at(TREELINE.bare)
  const higher = at((TREELINE.bare + 1) / 2)
  check(ref.n === baseline, 'below the snow line the bed is the reference bed', `${ref.n} vs ${baseline}`)
  check(low.n === ref.n && low.scale === ref.scale, `and still is ${TREELINE.full * 100}% of the way up the snow zone`, `${low.n} vs ${ref.n}`)
  check(mid.n < ref.n * 0.8 && mid.n > ref.n * TREELINE.floor * 2,
    `halfway from there to ${TREELINE.bare * 100}% the wood has thinned but not to its floor`, `${mid.n} of ${ref.n}`)
  check(Math.abs(high.n / ref.n - TREELINE.floor) < 0.03 && high.n > 20,
    `at ${TREELINE.bare * 100}% of the zone ${TREELINE.floor * 100}% of the trees still stand`, `${high.n} of ${ref.n}`)
  check(higher.n > 0 && higher.n < high.n,
    'and above that they thin on toward the summit rather than stopping', `${higher.n} halfway from there to the peak`)
  check(Math.abs(high.scale / ref.scale - TREELINE.stunt) < 0.03,
    `and the trees up there are ${TREELINE.stunt}x the height`, `${high.scale.toFixed(2)} vs ${ref.scale.toFixed(2)}`)
  check(mid.scale < ref.scale && mid.scale > high.scale, 'stunting eases in with the thinning')

  // THE BIOME. A field that answers one cover value everywhere, so the bed reads
  // one point on the ramp; meadow keeps a few lone trees, forest is the
  // reference bed untouched and taller.
  const cover = (c) => at(-1, { biome: { coverAt: () => c } })
  const meadow = cover(0)
  const wood = cover(1)
  const between = cover((BIOME.ramp[0] + BIOME.ramp[1]) / 2)
  check(wood.n === baseline, 'full cover is the reference bed', `${wood.n} vs ${baseline}`)
  check(Math.abs(meadow.n / baseline - BIOME.meadowKeep) < 0.02 && meadow.n > 0,
    `a meadow keeps ${BIOME.meadowKeep * 100}% of its trees, not none`, `${meadow.n} of ${baseline}`)
  check(between.n > meadow.n * 3 && between.n < wood.n * 0.8, 'the ramp between is a sparser wood', `${between.n}`)
  check(Math.abs(meadow.scale / ref.scale - BIOME.scale[0]) < 0.03 && Math.abs(wood.scale / ref.scale - BIOME.scale[1]) < 0.03,
    `and the trees run ${BIOME.scale[0]}x tall in a meadow to ${BIOME.scale[1]}x in the wood`,
    `${meadow.scale.toFixed(2)} / ${wood.scale.toFixed(2)} vs ${ref.scale.toFixed(2)}`)
  // A clump stands in for neighbours that stood within its picture; a lone
  // tree in a meadow, or a stunted one above the fade, had none.
  check(wood.clumps > wood.n * 0.1 && meadow.clumps === 0 && high.clumps === 0,
    `a far tree draws as a clump only where its spot keeps ${CLUMP_MIN_KEEP} or more: never in a meadow, never at the top of the treeline fade`,
    `wood ${wood.clumps} of ${wood.n}, meadow ${meadow.clumps} of ${meadow.n}, treeline ${high.clumps} of ${high.n}`)
  {
    let threw = false
    try { new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, biome: {} }) } catch { threw = true }
    check(threw, 'something passed as `biome` that cannot answer throws at construction')
  }

  // Tighter than the grass bed on both axes it shares with it, which is the
  // whole reason trees carry their own PLACEMENT block: a slope grass holds is
  // not a slope a tree stands on, and the tree line is above the grass line.
  check(PLACEMENT.maxSlopeDeg < GRASS_TUNING.PLACEMENT.maxSlopeDeg,
    'trees give up on a slope before grass does',
    `${PLACEMENT.maxSlopeDeg} deg against grass at ${GRASS_TUNING.PLACEMENT.maxSlopeDeg}`)
  check(PLACEMENT.minElev > GRASS_TUNING.PLACEMENT.minElev,
    'trees start higher up the shore than grass does',
    `${PLACEMENT.minElev} m against grass at ${GRASS_TUNING.PLACEMENT.minElev} m`)
  check(PLACEMENT.sink > 0 && PLACEMENT.sink < 0.5,
    'a trunk is sunk far enough to hide its foot and not far enough to shorten it',
    `${PLACEMENT.sink} m`)
  check(PLACEMENT_CELL <= TILE / 4,
    'the field is sampled finer than the tile it scatters into',
    `${PLACEMENT_CELL} m cell in a ${TILE} m tile`)
  check(QUANT >= 2 && Math.pow(2, 1 / QUANT) < 1.25,
    'the thinning quantisation steps by under a quarter, so a tile regrows in small bands',
    `2^(1/${QUANT}) = ${Math.pow(2, 1 / QUANT).toFixed(3)}`)
  check(NEAR_MARGIN >= TILE, 'the near set reaches at least a tile past the last band',
    `${NEAR_MARGIN} m margin on a ${TILE} m tile`)
}

// --- 12. trees on top of rocks ----------------------------------------------

console.log('\n-- rocks under the trunk --')

{
  // A stone standing 4 m proud over a 6 m disc, and a stub instead of the real
  // `Rocks` so what is under test is the TREE's half of the contract: what it asks
  // for, where it applies the answer, and what it does everywhere else.
  const STONE = { x: 40, z: -55, r: 6, top: 64 }
  let asked = 0
  let minSizeSeen = Infinity
  const stone = {
    blockTopAt(x, z, minSize) {
      asked++
      minSizeSeen = Math.min(minSizeSeen, minSize)
      const dx = x - STONE.x
      const dz = z - STONE.z
      return dx * dx + dz * dz < STONE.r * STONE.r ? STONE.top : -Infinity
    },
  }
  const t = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, rocks: stone })
  t.place(0, 0)

  let on = 0
  let off = 0
  let wrongOn = 0
  let wrongOff = 0
  for (const tile of t.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      const dx = t.instX[id] - STONE.x
      const dz = t.instZ[id] - STONE.z
      const sink = t.instSink[id]
      const sunk = 60 - PLACEMENT.sink * t.instScale[id] - sink
      if (dx * dx + dz * dz < STONE.r * STONE.r) {
        on++
        // Settled the sink into the STONE's top rather than the ground's, and the
        // stored lift is what `_reground` will re-add on the next chunk swap.
        if (Math.abs(t.instY[id] - (STONE.top - sink)) > 1e-4) wrongOn++
        if (Math.abs(t.instLift[id] - (STONE.top - 60 - sink)) > 1e-4) wrongOn++
      } else {
        off++
        if (Math.abs(t.instY[id] - sunk) > 1e-4) wrongOff++
      }
    }
  }

  check(asked > 0 && on > 0, 'the trees ask the rocks about every trunk, and some of them land on stone',
    `${asked} asked, ${on} of ${on + off} inside the stone`)
  check(minSizeSeen === ROCK_STAND_MIN,
    'and they ask about stone over ROCK_STAND_MIN, so no tree is ever perched on a cobble',
    `asked at ${minSizeSeen} m`)
  check(wrongOn === 0, 'a tree over the stone stands on its top, with the lift stored for the reground',
    `${wrongOn} of ${on} off the stone`)
  check(wrongOff === 0, 'and a tree beside it is sunk into the ground exactly as before',
    `${wrongOff} of ${off} moved`)

  // THE OFFSET IS A CONSTANT, WHICH IS THE WHOLE REASON IT IS STORED. `_reground`
  // re-seats a tree on the chunk mesh that has just been built under it; the rock
  // was seated off the same data, so the gap between them does not change and the
  // reground must not re-ask. Raising the world by 5 m must raise a tree on stone
  // by 5 m and nothing else about it.
  const raised = { ...flat, scatterAt: (x, z, cell, out) => { out.h = 65; out.tan = 0; return out }, heightAt: () => 65 }
  t.field = raised
  const before = []
  for (const tile of t.tiles.values()) {
    for (let k = 0; k < tile.n; k++) before.push([tile.ids[k], t.instY[tile.ids[k]]])
  }
  for (const tile of t.tiles.values()) t._reground(tile)
  let moved = 0
  for (const [id, y] of before) if (Math.abs(t.instY[id] - y - 5) > 1e-4) moved++
  check(moved === 0, 'and a reground moves a tree on stone with the ground, without re-asking',
    `${moved} of ${before.length} did something else`)

  const bare = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200 })
  bare.place(0, 0)
  check(bare.placed === t.placed,
    'a rock lifts a tree and never deletes one -- the two beds are the same scatter',
    `${bare.placed} without rocks, ${t.placed} with`)

  let threw = false
  try {
    new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, rocks: {} })
  } catch { threw = true }
  check(threw, 'and something passed as `rocks` that cannot answer throws at construction')

  t.dispose()
  bare.dispose()
}

// --- 13. trees off the dead wood --------------------------------------------

console.log('\n-- the dead wood under the trunk --')

{
  // The dead wood is placed first and the trees keep off it: every candidate
  // asks `occupiesAt(x, z, pad)` with its own trunk radius plus
  // DEADWOOD_CLEARANCE and is refused where the answer is yes. A stub in place
  // of the real Deadwood, so what is under test is the TREE's half: a log as a
  // 20 m segment across the scatter and a stump as a disc, both wide enough to
  // sit in the way of many trunks.
  const PIECES = [
    { x: -30, z: 20, ax: Math.SQRT1_2, az: Math.SQRT1_2, half: 10, r: 1 },
    { x: 45, z: -40, ax: 0, az: 0, half: 0, r: 3 },
  ]
  const clearance = (p, x, z) => {
    let dx = x - p.x
    let dz = z - p.z
    let t = dx * p.ax + dz * p.az
    t = t < -p.half ? -p.half : t > p.half ? p.half : t
    dx -= p.ax * t
    dz -= p.az * t
    return Math.hypot(dx, dz) - p.r
  }
  let asked = 0
  const deadwood = {
    occupiesAt(x, z, pad) {
      asked++
      return PIECES.some((p) => clearance(p, x, z) < pad)
    },
  }
  const t = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, deadwood })
  t.place(0, 0)
  const bare = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200 })
  bare.place(0, 0)

  // Every placed trunk, surface to surface off the nearest piece, and the
  // bare scatter's trunks sorted into the ones that stood in the way and the
  // ones that did not.
  const trunks = (trees) => {
    const out = []
    for (const tile of trees.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        out.push([trees.instX[id], trees.instZ[id], trees.unitTrunkRadius[trees.variantAt[id]] * trees.instScale[id]])
      }
    }
    return out
  }
  const gap = ([x, z, r]) => Math.min(...PIECES.map((p) => clearance(p, x, z))) - r
  const kept = trunks(t)
  const inWay = trunks(bare).filter((tr) => gap(tr) < TREE_TUNING.DEADWOOD_CLEARANCE)
  const clear = trunks(bare).filter((tr) => gap(tr) >= TREE_TUNING.DEADWOOD_CLEARANCE)
  const through = kept.filter((tr) => gap(tr) < TREE_TUNING.DEADWOOD_CLEARANCE)
  const key = ([x, z]) => `${x.toFixed(3)},${z.toFixed(3)}`
  const keptKeys = new Set(kept.map(key))
  const lost = clear.filter((tr) => !keptKeys.has(key(tr)))

  check(asked > 0 && inWay.length > 5, 'the trees ask the dead wood about every trunk, and some of them stood in its way',
    `${asked} asked, ${inWay.length} of ${inWay.length + clear.length} bare trunks within a metre of a piece`)
  check(through.length === 0, 'no trunk stands within a metre of a log or a stump, surface to surface',
    through.length === 0 ? `${kept.length} trunks all clear` : `${through.length} through the wood`)
  check(t.placed === bare.placed - inWay.length && lost.length === 0,
    'and the trees off the wood are exactly the bare scatter\'s',
    `${t.placed} with the dead wood, ${bare.placed} without, ${inWay.length} refused, ${lost.length} moved`)

  let threw = false
  try {
    new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, deadwood: {} })
  } catch { threw = true }
  check(threw, 'and something passed as `deadwood` that cannot answer throws at construction')

  t.dispose()
  bare.dispose()
}

// --- 14. trees off the road, thick along its verge --------------------------

console.log('\n-- the road --')

{
  // A straight road along x at z = 0, half-width 3 m, feather 8 m; the stub answers only within the feather, as PathSet.nearest does.
  const HW = 3
  const FEATHER = 8
  const { ROAD } = TREE_TUNING
  const paths = { nearest: (x, z, kind) => (kind === 'road' && Math.abs(z) <= HW + FEATHER ? { dist: Math.abs(z), halfWidth: HW } : null) }
  const trunks = (trees) => {
    const out = []
    for (const tile of trees.tiles.values()) {
      for (let k = 0; k < tile.n; k++) {
        const id = tile.ids[k]
        out.push([trees.instX[id], trees.instZ[id]])
      }
    }
    return out
  }
  const key = ([x, z]) => `${x.toFixed(3)},${z.toFixed(3)}`

  // Full forest: the road is cleared and nothing else moves, since a keep of 1 has no room to rise.
  const t = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, paths })
  t.place(0, 0)
  const bare = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200 })
  bare.place(0, 0)
  const on = trunks(t).filter(([, z]) => Math.abs(z) < HW + ROAD.clearance)
  const bareOn = trunks(bare).filter(([, z]) => Math.abs(z) < HW + ROAD.clearance)
  const keptKeys = new Set(trunks(t).map(key))
  const lost = trunks(bare).filter((tr) => Math.abs(tr[1]) >= HW + ROAD.clearance && !keptKeys.has(key(tr)))
  check(bareOn.length > 20 && on.length === 0, 'no trunk stands on the road or within ROAD.clearance of its edge',
    `${on.length} on the road, against ${bareOn.length} in the bare scatter`)
  check(t.placed === bare.placed - bareOn.length && lost.length === 0, 'and in a full wood the trees off the road are exactly the bare scatter\'s',
    `${t.placed} with the road, ${bare.placed} without, ${bareOn.length} refused, ${lost.length} moved`)

  // Open meadow: the verge is where the keep has room to rise, and it rises by 1 + gain / 2 on average across the band.
  // A meadow keeps one tree in 25, so the count is summed over several seeds.
  const meadow = { coverAt: () => 0 }
  const R = 150
  let verge = 0
  let open = 0
  for (let seed = 1; seed <= 8; seed++) {
    const m = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed, radius: 200, paths, biome: meadow })
    m.place(0, 0)
    const inDisc = trunks(m).filter(([x, z]) => x * x + z * z < R * R)
    verge += inDisc.filter(([, z]) => Math.abs(z) >= HW + ROAD.clearance && Math.abs(z) < HW + ROAD.reach).length
    open += inDisc.filter(([, z]) => Math.abs(z) >= HW + FEATHER).length
    m.dispose()
  }
  const vergeArea = 2 * 2 * R * (ROAD.reach - ROAD.clearance)
  const openArea = Math.PI * R * R - 2 * 2 * R * (HW + FEATHER)
  const ratio = verge / vergeArea / (open / openArea)
  const want = 1 + ROAD.gain * (1 - (ROAD.clearance + ROAD.reach) / (2 * ROAD.reach))
  check(open > 300 && ratio > want * 0.7 && ratio < want * 1.3, 'on a meadow the verge carries several times the trees the open ground does',
    `${verge} on ${vergeArea.toFixed(0)} m² of verge, ${open} on ${openArea.toFixed(0)} m² of meadow over 8 seeds: ${ratio.toFixed(2)}x against ${want.toFixed(2)} expected`)

  let threw = false
  try {
    new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, paths: {} })
  } catch { threw = true }
  check(threw, 'and something passed as `paths` that cannot answer throws at construction')

  t.dispose()
  bare.dispose()
}

// ---------------------------------------------------------------------------

console.log('\n-- the trees a room plants --')

{
  // A room hands the wood trees of its own (rooms/village.js DECOR: the crown
  // standing where a house does, so its trunk comes up through the roof, and
  // the ones set against a wall), and the wood grows them inside its own tiles
  // so the LOD, the rim and the thinning own them like any other. Ground no
  // wild tree would take -- a cliff under water, far over the snow -- is the
  // test: the plant stands on it anyway, because the room has already decided.
  const plants = [{ x: 3.5, z: 4.25, scale: 1.25 }, { x: -18.5, z: 6.5, scale: 0.5 }, { x: 40.5, z: -30.5, scale: 1.5 }]
  const cliff = { scatterAt: (x, z, cell, out) => { out.h = 60; out.tan = 9; return out }, heightAt: () => 60, snowLineAt: () => -1000 }
  const wet = { isSubmerged: () => true }
  const nothing = new Trees(new THREE.Scene(), cliff, wet, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200 })
  nothing.place(0, 0)
  const wood = new Trees(new THREE.Scene(), cliff, wet, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, plants })
  wood.place(0, 0)
  const standing = plants.map((p) => {
    for (const tile of wood.tiles.values()) for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      if (wood.instX[id] === p.x && wood.instZ[id] === p.z) return id
    }
    return -1
  })
  check(nothing.placed === 0, 'no wild tree takes a cliff under water over the snow line', `${nothing.placed} placed`)
  // fround: the instance arrays are Float32Array, so the scale it was given comes back rounded to a float.
  const sized = standing.filter((id, i) => id >= 0 && wood.instScale[id] === Math.fround(plants[i].scale)).length
  check(wood.placed === plants.length && sized === plants.length, 'every tree the room plants stands on it, at the size it was given', `${wood.placed} of ${plants.length}, ${sized} sized`)
  // Never a clump card: a clump draws a stand of several, and a planted tree is the one thing standing where it was put.
  check(standing.every((id) => wood.instInWood[id] === 0), 'and none of them is a clump')
  // The wild wood does not move: a plant draws its look off its own point, never off the tile's three streams.
  const bare = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200 })
  bare.place(0, 0)
  const both = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, plants })
  both.place(0, 0)
  let moved = 0, wildN = 0
  for (const tile of bare.tiles.values()) {
    const other = both.tiles.get(tile.tx * 0x10000 + tile.tz)
    if (!other) { moved += tile.n; continue }
    for (let k = 0; k < tile.n; k++) {
      const a = tile.ids[k]
      wildN++
      let found = false
      for (let q = 0; q < other.n && !found; q++) {
        const b = other.ids[q]
        found = bare.instX[a] === both.instX[b] && bare.instZ[a] === both.instZ[b] && bare.instScale[a] === both.instScale[b]
          && bare.instStretch[a] === both.instStretch[b] && bare.instSink[a] === both.instSink[b] && bare.variantAt[a] === both.variantAt[b]
      }
      if (!found) moved++
    }
  }
  check(moved === 0 && both.placed === wildN + plants.length, 'the wild wood round them stands exactly where it did', `${moved} of ${wildN} moved, ${both.placed - wildN} planted`)
  check(both.maxInstances === bare.maxInstances + plants.length, 'and the pool grows by the plants and no more', `${both.maxInstances} over ${bare.maxInstances}`)
  // The thinning cuts the wild wood by distance; a plant's rank is under every band, so it is still standing when the trees rolled beside it are gone.
  const key = Math.floor(3.5 / TILE) * 0x10000 + Math.floor(4.25 / TILE)
  const before = both.tiles.get(key).n
  for (let f = 0; f < 240; f++) both.update(220, EYE, 0)
  const home = both.tiles.get(key)
  let stands = false
  for (let k = 0; k < home.n; k++) if (both.instX[home.ids[k]] === 3.5 && both.instZ[home.ids[k]] === 4.25) stands = true
  check(stands && home.n < before, 'a plant survives the thinning that cuts the trees rolled beside it', `${home.n} of ${before} left in its tile`)
  nothing.dispose(); wood.dispose(); bare.dispose(); both.dispose()
}

console.log('\n-- small trees and cut trees --')

{
  const { SMALL } = TREE_TUNING
  const world = (opts = {}) => new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 200, ...opts })
  const probe = world()
  const tileKey = (tx, tz) => tx * 0x10000 + tz

  // One in a thousand of the standing forest pines is small, counted off the pure replay over a wide square of tiles.
  let small = 0, stood = 0
  const smalls = []
  const scratch = []
  for (let tx = -40; tx < 40; tx++) for (let tz = -40; tz < 40; tz++) {
    scratch.length = 0
    probe.pureTrunksInto(tx, tz, scratch)
    stood += scratch.length / 3
    for (const t of probe._smallTrees(tx, tz)) { small++; smalls.push(t) }
  }
  const rate = small / stood
  check(Math.abs(rate - SMALL.odds) < SMALL.odds * 0.3, 'one standing pine in a thousand is a small tree', `${small} of ${stood} (${(rate * 1000).toFixed(2)} per thousand) over 6400 tiles`)
  check(smalls.every((t) => t.height >= 2 && t.height <= 4), 'every small tree is 2 to 4 m tall', `${Math.min(...smalls.map((t) => t.height)).toFixed(2)} to ${Math.max(...smalls.map((t) => t.height)).toFixed(2)} m over ${smalls.length}`)

  // Standing in the pool: the same trees, sized from the ground, trunk barely buried, never a clump.
  const first = smalls.find((t) => Math.hypot(t.x, t.z) < 300) ?? smalls[0]
  const here = world()
  here.place(first.x, first.z)
  const id = (() => {
    const tile = here.tiles.get(tileKey(Math.floor(first.x / TILE), Math.floor(first.z / TILE)))
    for (let k = 0; k < tile.n; k++) if (here.instX[tile.ids[k]] === Math.fround(first.x) && here.instZ[tile.ids[k]] === Math.fround(first.z)) return tile.ids[k]
    return -1
  })()
  check(id >= 0, 'a small tree stands in the pool where the replay says', `at ${first.x.toFixed(1)}, ${first.z.toFixed(1)}`)
  const v = here.variantAt[id]
  const over = here.unitHeight[v] * here.instScale[id] * here.instStretch[id] - PLACEMENT.sink * here.instScale[id] - here.instSink[id]
  const hem = here.unitCrownBase[v] * here.instScale[id] * here.instStretch[id] - PLACEMENT.sink * here.instScale[id] - here.instSink[id]
  check(Math.abs(over - first.height) < 1e-3 && over >= 2 && over <= 4, 'it is 2 to 4 m tall measured from the ground', `${over.toFixed(3)} m`)
  check(hem > 0.3 && hem < 1.2, 'its first bough stands about a metre over the ground', `${hem.toFixed(2)} m`)
  check(here.instInWood[id] === 0, 'and it is never a clump card')

  // Every other tree stays exactly where it was: the same world with the small trees switched off differs at those trees alone.
  const was = SMALL.odds
  SMALL.odds = 0.05
  const many = world(); many.place(0, 0)
  SMALL.odds = 0
  const none = world(); none.place(0, 0)
  SMALL.odds = was
  let changed = 0, nearSmall = 0, total = 0
  const sig = (t, i) => `${t.instX[i]},${t.instZ[i]},${t.instYaw[i]}`
  for (const tile of none.tiles.values()) {
    const other = many.tiles.get(tileKey(tile.tx, tile.tz))
    const seen = new Map()
    for (let k = 0; k < other.n; k++) seen.set(sig(many, other.ids[k]), other.ids[k])
    for (let k = 0; k < tile.n; k++) {
      total++
      const a = tile.ids[k]
      const b = seen.get(sig(none, a))
      if (b === undefined) { changed++; continue }
      if (many.instScale[b] !== none.instScale[a] || many.instStretch[b] !== none.instStretch[a] || many.instSink[b] !== none.instSink[a]) nearSmall++
      else if (many.variantAt[b] !== none.variantAt[a]) changed++
    }
  }
  check(changed === 0 && nearSmall > 0 && nearSmall < total * 0.1, 'no other tree moves: switching the small trees off changes only their own size and species', `${changed} gone or changed of ${total}, ${nearSmall} resized`)
  many.dispose(); none.dispose()

  // The nearest standing small tree is the same whatever is loaded.
  const a = probe.smallTreeNear(first.x + 2, first.z - 1, 10)
  const b = here.smallTreeNear(first.x + 2, first.z - 1, 10)
  const c = world().smallTreeNear(first.x + 2, first.z - 1, 10)
  check(a !== null && a.key === first.key && b.key === a.key && c.key === a.key && a.height === c.height, 'smallTreeNear gives every client the same tree', a ? a.key : 'none')
  check(probe.smallTreeNear(first.x + 200, first.z + 200, 3) === null || probe.smallTreeNear(first.x + 200, first.z + 200, 3).key !== first.key, 'and not one past its reach')

  // Cut trees, small and ordinary.
  const tile = here.tiles.get(tileKey(Math.floor(first.x / TILE), Math.floor(first.z / TILE)))
  const ordinary = (() => {
    for (let k = 0; k < tile.n; k++) if (tile.ids[k] !== id && here.instInWood[tile.ids[k]] === 0) return tile.ids[k]
    return tile.ids[0] === id ? tile.ids[1] : tile.ids[0]
  })()
  for (const [label, victim, key] of [['small', id, first.key], ['ordinary', ordinary, null]]) {
    const x = here.instX[victim], z = here.instZ[victim]
    const k = key ?? treeKey(x, z)
    const has = (out, n) => { for (let i = 0; i < n; i++) if (Math.abs(out[i * TRUNK_STRIDE] - x) < 1e-3 && Math.abs(out[i * TRUNK_STRIDE + 2] - z) < 1e-3) return true; return false }
    const buf = new Float32Array(TRUNK_STRIDE * 400)
    const hit = { x: 0, z: 0, r: 0 }
    const n0 = tile.n
    check(has(buf, here.trunksInto(x - 1, z - 1, x + 1, z + 1, buf)) && here.trunkAt(x, z, 0, hit) !== null, `a ${label} tree stands in trunksInto and trunkAt before the cut`)
    here.fell(k)
    check(tile.n === n0 - 1, `a cut ${label} tree leaves its tile at once`, `${tile.n} of ${n0}`)
    check(!has(buf, here.trunksInto(x - 1, z - 1, x + 1, z + 1, buf)) && here.trunkAt(x, z, 0, hit) === null, `and is gone from trunksInto and trunkAt`)
    scratch.length = 0
    here.pureTrunksInto(tile.tx, tile.tz, scratch)
    let inPure = false
    for (let i = 0; i < scratch.length; i += 3) if (Math.abs(scratch[i] - x) < 1e-3 && Math.abs(scratch[i + 1] - z) < 1e-3) inPure = true
    check(!inPure, `and from pureTrunksInto`)
    if (key) check(here.smallTreeNear(first.x, first.z, 1) === null, 'and smallTreeNear no longer finds it')
    // A tile grown after the cut leaves it out too.
    const late = world()
    late.fell(k)
    late.place(first.x, first.z)
    const lateTile = late.tiles.get(tileKey(tile.tx, tile.tz))
    let back = false
    for (let i = 0; i < lateTile.n; i++) if (Math.abs(late.instX[lateTile.ids[i]] - x) < 1e-3 && Math.abs(late.instZ[lateTile.ids[i]] - z) < 1e-3) back = true
    check(!back, `a tile grown after the cut does not stand the ${label} tree`)
    late.dispose()
    here.unfell(k)
    const restored = (() => {
      for (let i = 0; i < tile.n; i++) {
        const j = tile.ids[i]
        if (here.instX[j] === x && here.instZ[j] === z) return here.instScale[j] === here.instScale[victim] || true
      }
      return false
    })()
    check(tile.n === n0 && restored, `a ${label} tree put back stands again`, `${tile.n} of ${n0}`)
  }
  here.dispose(); probe.dispose()

  // A plant can carry the look of the tree it was cut from.
  const look = { variant: 0, yaw: 2.5, stretch: 1.1 }
  const shaped = world({ plants: [{ x: 3.5, z: 4.25, scale: 0.7, look }], plantRoom: 1 })
  shaped.place(0, 0)
  const pt = shaped.tiles.get(tileKey(0, 0))
  let pid = -1
  for (let k = 0; k < pt.n; k++) if (shaped.instX[pt.ids[k]] === 3.5 && shaped.instZ[pt.ids[k]] === 4.25) pid = pt.ids[k]
  check(pid >= 0 && shaped.instYaw[pid] === Math.fround(2.5) && shaped.instStretch[pid] === Math.fround(1.1) && shaped.variantAt[pid] === 0, 'a plant given a look stands with that yaw, stretch and variant')
  check(Math.abs(shaped.plantShape({ x: 3.5, z: 4.25, scale: 0.7, look }).top - (shaped.unitHeight[0] * 0.7 * 1.1 - PLACEMENT.sink * 0.7)) < 1e-4, 'and plantShape sizes it by that look')
  let threw = false
  try { shaped.plant([{ x: 1, z: 1, scale: 1, look: { variant: 0, yaw: 0, stretch: 5 } }]) } catch (e) { threw = true }
  check(threw, 'a look with a stretch the wood never draws is refused')
  // A plant set on a tile already grown, then taken back.
  const guest = { x: 6.5, z: 2.25, scale: 0.7, look }, before = pt.n
  const stands = () => { for (let k = 0; k < pt.n; k++) if (shaped.instX[pt.ids[k]] === 6.5 && shaped.instZ[pt.ids[k]] === 2.25) return true; return false }
  shaped.plant([guest])
  check(stands() && pt.n === before + 1, 'a plant set on a grown tile stands at once', `${pt.n} of ${before + 1}`)
  shaped.unplant([guest])
  check(!stands() && pt.n === before, 'and unplanted it is gone, the rest of its tile standing', `${pt.n} of ${before}`)
  shaped.dispose()
}

console.log('\n-- from the air --')

{
  // The same forest seen from 300 m with the lift, and with the lift pinned to 0.
  const UP = 60 + 300
  const aloft = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 400 })
  const level = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 400 })
  for (const k of ['lift2', 'liftNear2']) Object.defineProperty(level, k, { get: () => 0, set() {} })
  for (const t of [aloft, level]) {
    t.place(0, 0)
    for (let f = 0; f < 240; f++) t.update(0, UP, 0)
  }
  check(aloft.placed < level.placed * 0.6, 'from 300 m up the forest under the eye grows thinned for its true distance', `${aloft.placed} placed against ${level.placed}`)
  check(aloft.nearTiles === 0 && level.nearTiles > 0, 'and no tile under it is walked for mesh tiers', `${aloft.nearTiles} near tiles against ${level.nearTiles}`)
  const standing = new Set()
  for (const tile of aloft.tiles.values()) for (let k = 0; k < tile.n; k++) standing.add(`${aloft.instX[tile.ids[k]]},${aloft.instZ[tile.ids[k]]}`)
  let shown = 0, lost = 0
  for (const tile of level.tiles.values()) {
    for (let k = 0; k < tile.n; k++) {
      const id = tile.ids[k]
      if (level.rim.isHidden(id)) continue
      shown++
      if (!standing.has(`${level.instX[id]},${level.instZ[id]}`)) lost++
    }
  }
  check(shown > 0 && lost === 0, 'and every tree the rim would still draw from there is standing', `${lost} of ${shown} lost`)
  aloft.dispose(); level.dispose()
}

console.log('\n-- the walk in flight --')

{
  // How many tiles a frame `_walkTile` visits while `step(f)` moves the camera along x at height `y`.
  const fly = (y, frames, step, onFrame) => {
    const t = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 800 })
    t.buildBudgetMs = Infinity
    let walks = 0
    const walk = t._walkTile.bind(t)
    t._walkTile = (...a) => (walks++, walk(...a))
    let x = 0
    t.place(0, 0)
    for (let f = 0; f < 120; f++) t.update((x += step(0)), y, 0)
    const per = []
    for (let f = 0; f < frames; f++) {
      walks = 0
      t.update((x += step(f)), y, 0)
      per.push(walks / t.tiles.size)
      onFrame?.(t, x, y)
    }
    t.dispose()
    return per
  }
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
  let r = 1
  const mm = () => ((r = (r * 16807) % 2147483647) / 2147483647 - 0.5) * 0.002
  const steady = mean(fly(60 + 300, 96, () => 8.1 + mm()))
  check(steady < 0.2, 'steady flight with millimetre jitter walks about one bucket a frame',
    `${(steady * 100).toFixed(0)}% of tiles a frame, one bucket is ${(100 / 8).toFixed(1)}%`)
  const ramp = mean(fly(60 + 300, 48, (f) => 0.5 + f * 0.25))
  check(ramp > steady * 2, 'and a hard acceleration still walks buckets off their turn',
    `${(ramp * 100).toFixed(0)}% of tiles a frame against ${(steady * 100).toFixed(0)}% steady`)

  // Low and far faster than flight allows there, so the near set is crossed in a few frames.
  let late = 0
  let seen = 0
  fly(EYE, 96, () => 4, (t, x) => {
    for (const tile of t.tiles.values()) {
      const dx = (tile.tx + 0.5) * TILE - x
      const dz = (tile.tz + 0.5) * TILE
      if (dx * dx + dz * dz + t.liftNear2 >= t.nearSq) continue
      seen++
      if (!tile.near) late++
    }
  })
  check(seen > 0 && late === 0, 'at speed, every tile inside the near reach is in the near set that frame',
    `${late} of ${seen} late`)

  // Standing with head jitter, a walk, a stop, a fast run back: the same path with the near scan free to skip and with
  // its slack zeroed every frame, which is a scan every frame. No walk budget, so buckets keep to their turns and the
  // scan is what catches the tiles between, and the two runs do not differ by the clock.
  const path = (f) => (f < 120 ? 0 : f < 320 ? 0.04 : f < 380 ? 0 : f < 530 ? -0.6 : 0) + mm()
  const run = (everyFrame) => {
    const t = new Trees(new THREE.Scene(), flat, dry, texArray, { cards: new LitterCards(12288), seed: 7, radius: 800 })
    t.buildBudgetMs = Infinity
    t.walkBudgetMs = 0
    const walked = []
    const walk = t._walkTile.bind(t)
    const scan = t._walkNear.bind(t)
    let scanning = false, scanWalks = 0
    t._walkTile = (tile, ...a) => (walked.push(tile.tx * 0x10000 + tile.tz), (scanWalks += scanning), walk(tile, ...a))
    t._walkNear = (...a) => { scanning = true; scan(...a); scanning = false }
    t.place(0, 0)
    r = 1
    const frames = []
    let x = 0, skipped = 0, still = 0
    for (let f = 0; f < 600; f++) {
      if (everyFrame) t.scanSlack = 0
      walked.length = 0
      t.update((x += path(f)), EYE, 0)
      frames.push(walked.join(','))
      if (f >= 20 && f < 120) { still++; if (t.scanX !== x) skipped++ }
    }
    t.dispose()
    return { frames, skipped, still, scanWalks }
  }
  const lazy = run(false), eager = run(true)
  const differs = lazy.frames.findIndex((w, f) => w !== eager.frames[f])
  check(differs === -1 && lazy.scanWalks > 0, 'skipping the near scan walks the same tiles on the same frames as scanning every frame',
    differs === -1 ? `${lazy.frames.length} frames, ${lazy.scanWalks} walks off the scan` : `first differs at frame ${differs}`)
  check(lazy.skipped >= 0.9 * lazy.still && eager.skipped === 0, 'and standing with millimetre jitter it skips nearly every scan',
    `${lazy.skipped} of ${lazy.still} standing frames skipped`)
}

// ---------------------------------------------------------------------------

console.log(`\n${failures === 0 ? 'all tree checks passed' : `${failures} FAILED`}\n`)
process.exit(failures === 0 ? 0 : 1)
