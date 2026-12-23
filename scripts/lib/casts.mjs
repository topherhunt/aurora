// Every town and castle of the shipped island as dialogue casts (src/v2/dialogue/cast.js), for the gate and the mock-up's page.
import { SEED } from '../../src/v2/config.js'
import { TalkWorld } from '../../src/v2/talk/world.js'
import { hideouts } from '../../src/v2/talk/quests.js'
import { castleCast, townCast } from '../../src/v2/dialogue/cast.js'
import { keyChamber } from '../../src/v2/castles/furnish.js'
import { castleLayout } from '../../src/v2/castles/layout.js'
import { insideCast, outsideCast, travellers } from '../../src/v2/castles/cast.js'
import { directions } from '../../src/v2/talk/castle-ways.js'
import { toWorld } from '../../src/v2/layers/castles.js'
import { castleSolids } from '../../src/v2/castles/solids.js'
import { navGrid, navNode, navParts } from '../../src/v2/castles/nav.js'
import { ofHousehold, someKept, someReunited } from '../../src/v2/castles/household.js'
import { planShipped } from './island.mjs'

// castle-folk.js's groups, as its people's ids name them.
const INSIDE = 'v2-castle-folk-inside', OUTSIDE = 'v2-castle-folk-outside'

/** `{ world, towns, castles }`: the TalkWorld, and each town's and castle's cast as plain data. */
export async function islandCasts() {
  const { world: plan } = await planShipped({ apply: false })
  return castsOf(plan)
}

/** islandCasts' over a laid-out world `plan` (world-plan.js planWorld). */
export function castsOf(plan) {
  const world = new TalkWorld(SEED, plan.townPlan.towns), sites = plan.castlePlan.sites
  const gates = sites.map((site) => { const [x, z] = toWorld(site, site.gate[0], site.gate[1]); return { site: site.id, x, z } })
  const caves = plan.mouths.map((m, mouth) => ({ system: m.system, mouth, x: m.x, z: m.z }))
  world.seatHideouts(hideouts(plan.townPlan.towns, caves, gates))
  const towns = world.towns.map(({ name, town }) => ({ name, x: town.x, z: town.z }))
  return {
    world,
    towns: world.towns.map((_, i) => townCast(world, i, { caves, castles: gates })),
    castles: sites.map((site) => {
      // The way in is a stub: only who walks it matters here.
      const lay = castleLayout(site.seed)
      const folk = [...insideCast(lay).map((s, i) => ({ group: INSIDE, i, spec: s })), ...[...outsideCast(lay), ...travellers(site, [[site.x, site.y, site.z, 1]])].map((s, i) => ({ group: OUTSIDE, i, spec: s }))]
      const cast = castleCast(site, folk, { towns, caves, key: keyChamber(lay).c.role }), specs = Object.fromEntries(Object.keys(cast.people).map((id, i) => [id, folk[i].spec])), every = (1 << lay.wards.length) - 1
      // Who of the household can walk to whom (a talk's world.parts, apart and joined, castles/household.js) with every ward shut, open,
      // and some open: `some` one ward open or shut that reunites people and keeps others apart, `most` one that reunites and keeps
      // nobody apart, each where there is one.
      const g = navGrid(castleSolids(lay)), house = folk.filter((f) => ofHousehold(f.spec)), ids = house.map(({ group, i }) => `castle:${site.seed}:${group}:${i}`)
      const label = (mask) => { const L = navParts(g, mask); return Object.fromEntries(house.map(({ group, spec }, k) => { const n = navNode(g, group === INSIDE ? [spec.x, spec.y, spec.z, 0] : [spec.x, 0, spec.z, 1], mask); return [ids[k], n < 0 ? -1 : L[n]] })) }
      const apart = label(0), joined = label(every), reach = (mask) => ({ parts: label(mask), apart, joined })
      const masks = lay.wards.flatMap((_, k) => [1 << k, every & ~(1 << k)]).map(reach), shut = reach(0)
      const some = masks.find((h) => someReunited(h) && someKept(h)) ?? shut, most = masks.find((h) => someReunited(h) && !someKept(h)) ?? shut
      return { ...cast, guides: Object.fromEntries(Object.keys(specs).map((id) => [id, { shut: directions(lay, site.yaw, specs, id, 0, 0), all: directions(lay, site.yaw, specs, id, every, every) }])), households: { shut, some, most, all: reach(every) } }
    }),
  }
}
