// Lays the overworld's towns, roads, cave mouths, labyrinths and trails out on the shipped island and writes them as world/plan.json, which the client reads instead of laying them (src/v2/layers/world-plan.js). vite.config.js runs it for `npm run build` and for the dev server.
//
//   node scripts/bake-world-plan.mjs <out.json>

import { writeFileSync } from 'node:fs'
import { SEED } from '../src/v2/config.js'
import { packShores, packWorldPlan, worldPlanKey } from '../src/v2/layers/world-plan.js'
import { planShipped } from './lib/island.mjs'

const out = process.argv[2]
if (!out) throw new Error('usage: node scripts/bake-world-plan.mjs <out.json>')
const t0 = performance.now()
const { plan, doc, layers, field, world } = await planShipped()
const shores = packShores(layers, field)
const text = JSON.stringify({ key: worldPlanKey({ places: plan, doc, seed: SEED }), plan: packWorldPlan(world), shores })
writeFileSync(out, text)
console.log(`[bake-world-plan] ${world.townPlan.towns.length} towns, ${world.roadPlan.ways.length} ways, ${Object.keys(shores).length} lake shores, ${(text.length / 1024).toFixed(0)} KB in ${(performance.now() - t0).toFixed(0)} ms -> ${out}`)
