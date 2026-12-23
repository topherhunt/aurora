// A castle household's ties and visits (src/v2/castles/household.js, nav.js) on every shipped castle, with every ward shut and open:
// a tie the lord is in, a feud not between one above stairs and one below, or a fancy or friendship that is also the feud; a route
// point off the floor folk stand on; a plan that differs between two runs, sends the lord, a keeper or a feuding pair visiting, uses
// one person twice, or runs past its block; reunited pairs never picked where opened wards make some; nobody ever walking out of
// doors, or the man at the well never leaving it; and, by castle-folk.js itself run for one player indoors and one in the court, the
// two disagreeing on where anyone is, someone drawn in both places or neither, or a talk that names the wrong place for one who is out.
import { planShipped } from './lib/island.mjs'
import { castleLayout } from '../src/v2/castles/layout.js'
import { castleSolids } from '../src/v2/castles/solids.js'
import { keyChamber } from '../src/v2/castles/furnish.js'
import { householdWays, navGrid, navNode } from '../src/v2/castles/nav.js'
import { VISIT, guestAt, householdTies, ofHousehold, visitPlan } from '../src/v2/castles/household.js'
import { insideCast, outsideCast } from '../src/v2/castles/cast.js'
import { CastleFolk } from '../src/v2/render/castle-folk.js'
import { hereName, whereabouts } from '../src/v2/talk/castle-ways.js'
import THREE from '../src/three-instance.js'
import { castleCast } from '../src/v2/dialogue/cast.js'

let failed = false
const check = (name, bad) => {
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${name}${bad.length ? `: ${bad.length}` : ''}`)
  for (const b of bad.slice(0, 6)) console.log(`       ${b}`)
  if (bad.length) failed = true
}
const UP = new Set(['steward', 'guard']), DOWN = new Set(['cook', 'maid', 'servant']), BLOCKS = 300
const same = (p, i, j) => p !== null && ((p[0] === i && p[1] === j) || (p[0] === j && p[1] === i))
const { world: plan } = await planShipped({ apply: false })
const bad = { ties: [], cast: [], floor: [], plan: [], reunion: [], out: [], well: [], agree: [], named: [] }

/** castle-folk.js at castle `site` for a player whose view is `view` (0 indoors, 1 in the court), its puppets stubs, its ways `ways`. */
function client(site, plan, ways, view) {
  const stub = () => ({ baked: false, group: new THREE.Group(), show() {}, step() {}, play() {} }), F = Object.create(CastleFolk.prototype)
  Object.assign(F, { inner: new THREE.Group(), outer: new THREE.Group(), castles: { planOf: () => plan, nearestDrawn: () => site }, ground: () => site.y, region: () => ({ towns: [{ name: 'Here', x: 0, z: 0 }], caves: [] }), trails: [], wards: () => ({ open: 0, total: 0, mask: ways.mask }), people: () => ({ fedNow: () => null }), tint() {}, casts: new Map(), talking: new Set(), outbox: [], cast: null, her: {}, ways: { site: site.id, ways }, asked: null, _folk: () => ({ then: (f) => f({}) }), _enter(p) { p.puppet = stub() }, _torches() {} })
  F.inner.name = 'v2-castle-folk-inside'; F.outer.name = 'v2-castle-folk-outside'
  return { F, at: (seconds) => F.update(1 / 60, seconds, { x: site.x, y: site.y, z: site.z }, view === 0 ? site : null, site.y + 320, 0, seconds) }
}
for (const site of plan.castlePlan.sites) {
  const lay = castleLayout(site.seed), inside = insideCast(lay), outside = outsideCast(lay), specs = [...inside, ...outside].filter(ofHousehold), whos = specs.map((s) => s.who), homes = specs.map((s) => (s.room !== undefined ? [s.x, s.y, s.z, 0] : [s.x, 0, s.z, 1])), well = whos.indexOf('yard')
  const keeps = specs.map((s) => s.who === 'guard' && ['treasury', 'bedchamber'].includes(s.room.role)), ties = householdTies(site.seed, inside.map((s) => s.who)), at = `${site.id}`
  const lord = (p) => p !== null && p.some((i) => whos[i] === 'lord')
  if (ties.feud !== null && !(UP.has(whos[ties.feud[0]]) && DOWN.has(whos[ties.feud[1]]))) bad.ties.push(`${at}: feud ${ties.feud.map((i) => whos[i])}`)
  if (lord(ties.fancy) || (ties.fancy !== null && (whos[ties.fancy[0]] === whos[ties.fancy[1]] || same(ties.feud, ...ties.fancy)))) bad.ties.push(`${at}: fancy ${ties.fancy.map((i) => whos[i])}`)
  for (const f of ties.friends) if (lord(f) || same(ties.feud, ...f) || same(ties.fancy, ...f)) bad.ties.push(`${at}: friends ${f.map((i) => whos[i])}`)

  const folk = inside.map((spec, i) => ({ group: 'inside', i, spec })), cast = castleCast(site, folk, { towns: [{ name: 'Here', x: 0, z: 0 }], caves: [], key: keyChamber(lay).c.role })
  const id = (i) => `castle:${site.seed}:inside:${i}`
  if (ties.feud !== null && (cast.ties.feud.join() !== ties.feud.map(id).join() || cast.people[id(ties.feud[0])].rival !== id(ties.feud[1]) || cast.people[id(ties.feud[1])].rival !== id(ties.feud[0]))) bad.cast.push(`${at}: feud ${cast.ties.feud}`)
  if ((ties.fancy === null ? null : ties.fancy.map(id).join()) !== (cast.ties.fancy === null ? null : cast.ties.fancy.join())) bad.cast.push(`${at}: fancy ${cast.ties.fancy}`)
  for (const [i, j] of ties.friends) if (!cast.people[id(i)].friends.includes(id(j)) || !cast.people[id(j)].friends.includes(id(i))) bad.cast.push(`${at}: friends ${i} ${j}`)

  const g = navGrid(castleSolids(lay)), every = (1 << lay.wards.length) - 1
  let visits = 0, reunions = 0, could = false, outings = 0, his = 0, busiest = null
  for (const mask of [0, every]) {
    const ways = householdWays(g, homes, mask)
    for (const [k, r] of Object.entries(ways.routes)) for (const [x, y, z, o] of r) {
      const n = navNode(g, [x, y, z, o], mask)
      if (n < 0 || Math.abs(g.y[n] - y) > 0.05) bad.floor.push(`${at} mask ${mask} route ${k}: (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`)
    }
    for (let block = 0; block < BLOCKS; block++) {
      const vs = visitPlan(site.seed, block, whos, homes, ways, ties, keeps)
      if (JSON.stringify(vs) !== JSON.stringify(visitPlan(site.seed, block, whos, homes, ways, ties, keeps))) bad.plan.push(`${at} block ${block}: differs between runs`)
      const used = vs.flatMap((v) => [v.guest, v.host])
      if (new Set(used).size !== used.length) bad.plan.push(`${at} block ${block}: someone in two visits`)
      for (const v of vs) {
        const walk = v.way.len / VISIT.pace
        if (whos[v.guest] === 'lord' || keeps[v.guest] || same(ties.feud, v.guest, v.host)) bad.plan.push(`${at} block ${block}: ${whos[v.guest]} visits ${whos[v.host]}`)
        if (v.way.len < VISIT.minM || v.way.len > VISIT.maxM || VISIT.arriveS - walk < 0 || VISIT.leaveS + walk > VISIT.blockS) bad.plan.push(`${at} block ${block}: a way of ${v.way.len.toFixed(1)} m`)
        if (guestAt(v, VISIT.blockS - 1e-6) !== null || guestAt(v, (VISIT.arriveS + VISIT.leaveS) / 2).still !== true) bad.plan.push(`${at} block ${block}: the guest is not home by the block's end, or not there midway`)
        const crosses = v.way.pts.some((q, k) => k > 0 && q[3] !== v.way.pts[k - 1][3])
        if (crosses && mask === every) { outings++; busiest ??= block }
        if (v.guest === well && mask === every) his++
        if (mask === every) { visits++; if (ways.apart[v.guest] !== ways.apart[v.host]) reunions++ }
      }
    }
    if (mask === every) could = whos.some((_, gi) => whos.some((_, h) => gi !== h && ways.part[gi] >= 0 && ways.part[gi] === ways.part[h] && ways.apart[gi] !== ways.apart[h] && whos[gi] !== 'lord' && !keeps[gi] && !same(ties.feud, gi, h)))
  }
  if (outings === 0) bad.out.push(`${at}: none of ${visits} visits`)
  if (well >= 0 && his === 0) bad.well.push(`${at}: never in ${BLOCKS} blocks`)
  if (busiest !== null) {
    // Every ward open, through a block with someone going through a door.
    const plan = { lay, inside, outside }, ways = householdWays(g, homes, every), [a, b] = [0, 1].map((view) => client(site, plan, ways, view))
    const crossed = new Set()
    for (let u = 0; u < VISIT.blockS; u += 0.5) {
      const t = busiest * VISIT.blockS + u
      // Twice: a body is made the frame after its person first comes into view.
      for (const c of [a, a, b, b]) c.at(t)
      const drawn = [a, b].map(({ F }) => new Set(F._seen().map((p) => p.wire)))
      a.F.cast.people.forEach((p, i) => {
        const q = b.F.cast.people[i], o = p.obj.position
        if (p.out !== q.out || o.distanceTo(q.obj.position) > 1e-6) bad.agree.push(`${at} at ${u} s: ${p.wire} in two places`)
        if (u > 30 && p.obj.visible && drawn.filter((s) => s.has(p.wire)).length !== 1) bad.agree.push(`${at} at ${u} s: ${p.wire} drawn by ${drawn.filter((s) => s.has(p.wire)).length} of 2`)
        if (p.out !== p.base) crossed.add(p)
        if (p.leg !== null) {
          const other = a.F.cast.home.people.find((c) => c.leg === null && c !== p), said = a.F.guide(site, other.mind.id).people[p.mind.id], is = hereName(lay, site.yaw, whereabouts(lay, [o.x, o.y, o.z, p.out]))
          if (said !== null && (said !== is || (p.out === 1) !== /court|walk/.test(said))) bad.named.push(`${at} at ${u} s: ${p.wire} is ${is}, said to be ${said}`)
        }
      })
    }
    if (crossed.size === 0) bad.agree.push(`${at}: nobody went through a door in block ${busiest}`)
  }
  if (could && reunions === 0) bad.reunion.push(`${at}: none of ${visits} visits`)
  console.log(`     ${at}: ${visits} visits in ${BLOCKS} blocks with every ward open, ${reunions} of them reunions, ${outings} through the open air, ${his} by the man at the well; feud ${ties.feud === null ? '-' : ties.feud.map((i) => whos[i]).join('/')}, fancy ${ties.fancy === null ? '-' : ties.fancy.map((i) => whos[i]).join('/')}`)
}
check('ties keep the lord out, set one above stairs against one below, and never overlap', bad.ties)
check("the dialogue cast's ties are the household's", bad.cast)
check('every route point stands on a floor folk can stand on', bad.floor)
check('visits are the same every run, sent by those free to go, one each, and over within the block', bad.plan)
check('where opened wards reunite people, some visits are reunions', bad.reunion)
check('with every ward open, people go out of doors and in again on their visits', bad.out)
check('the man at the well sometimes leaves it', bad.well)
check('a player indoors and one in the court agree where everyone is, and one of them sees each', bad.agree)
check('the talk says where someone out on a visit is now', bad.named)
process.exit(failed ? 1 : 0)
