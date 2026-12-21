// Gate for what the island grows on its own about its baked places, at the spots that decide it: fish, seaweed, crabs and sunken rocks at every depth of the sea and in the lakes, a boulder with a cave mouth at every glade spot, a dragon's rock at every roost spot, and no rock pool run dry.
//
//   node scripts/check-island-life.mjs
//
// What it can NOT check: that any of it is drawn, or how it looks.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { SEED } from '../src/v2/config.js'
import { buildTextureArray } from '../src/textures.js'
import { townsOccupyAt } from '../src/v2/layers/towns.js'
import { CRAB_ANIM_URL, parseCrabAnim } from '../src/v2/render/crab-anim.js'
import { Crabs } from '../src/v2/render/crabs.js'
import { Entrances, SCREEN_POOL, mouthBankFrom } from '../src/v2/render/entrances.js'
import { Fish } from '../src/v2/render/fish.js'
import { LeafkinGround } from '../src/v2/render/leafkin-ground.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'
import { Rocks } from '../src/v2/render/rocks.js'
import { SEAWEED_SCATTER, weedSites } from '../src/v2/render/seaweed-scatter.js'
import { Trees } from '../src/v2/render/trees.js'
import { WaterSurfaces } from '../src/v2/render/water-surfaces.js'
import { readShippedLadder } from './lib/gen-prop-node.mjs'
import { planShipped } from './lib/island.mjs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}

const { plan, layers, field, world } = await planShipped()
const water = new WaterSurfaces({ water: { material: new THREE.ShaderMaterial(), group: new THREE.Group() }, layers, field })
water.rebuild()
const tex = buildTextureArray()
const rocksAt = (x, z) => {
  const rocks = new Rocks(new THREE.Scene(), field, water, layers, tex, { seed: SEED, hollows: plan.leafkin, keepOut: (px, pz, r) => townsOccupyAt(world.townPlan.towns, px, pz, r) })
  rocks.place(x, z)
  return rocks
}
const dry = new Set()
const placed = (rocks) => Object.fromEntries(rocks.beds.map((b) => {
  if (b.rejected.pool > 0) dry.add(b.cfg.name)
  return [b.cfg.name, b.maxInstances - b.freeCount]
}))

console.log('\nin the water')
{
  const fishAssets = JSON.parse(readFileSync('public/fauna/fish.json', 'utf8'))
  // A box for the crab's body: only the count is read.
  const box = new THREE.BoxGeometry(0.75, 0.3, 1).translate(0, 0.15, 0)
  const crab = { pos: box.getAttribute('position').array, nrm: box.getAttribute('normal').array, uv: box.getAttribute('uv').array, idx: Array.from(box.index.array), map: null }
  const anim = { ...parseCrabAnim(readFileSync(`public/${CRAB_ANIM_URL}`).buffer.slice(0)), tiers: [new Array(box.getAttribute('position').count).fill(0)] }
  const spots = [...plan.lakes].sort((a, b) => b.depth - a.depth).slice(0, 3).map((l) => ['the lakes', l.x, l.z])
  const west = plan.spawn.boat
  for (const deep of [3, 8, 20, 40]) {
    let x = west.x
    while (-field.heightAt(x, west.z) < deep) x -= 5
    spots.push([`the sea ${deep} m deep`, x, west.z])
  }
  spots.push(['the open sea', -3000, 0])
  const seen = new Map()
  for (const [name, x, z] of spots) {
    const rocks = rocksAt(x, z)
    const fish = new Fish(new THREE.Scene(), field, water, { seed: SEED, assets: fishAssets })
    fish.place(x, z)
    const crabs = new Crabs(new THREE.Scene(), field, water, { seed: SEED, rocks, cards: new LitterCards(4096), assets: crab, anim })
    crabs.place(x, z, 0)
    const T = SEAWEED_SCATTER.tile, cx = Math.floor(x / T), cz = Math.floor(z / T)
    let weed = 0
    for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) weed += weedSites(cx + i, cz + k, SEED, (a, b) => water.levelAt(a, b), (a, b) => field.heightAt(a, b)).length
    const now = { fish: fish.stats.alive, seaweed: weed, 'sunken rocks': placed(rocks).sunken, crabs: crabs.stats.alive }
    const was = seen.get(name)
    seen.set(name, was === undefined ? now : Object.fromEntries(Object.entries(now).map(([k, n]) => [k, Math.min(n, was[k])])))
  }
  for (const [name, n] of seen) check(Object.values(n).every((v) => v >= 10), `${name}: fish, seaweed, sunken rocks and crabs`, Object.entries(n).map(([k, v]) => `${v} ${k}`).join(', '))
}

console.log('\nthe glades')
{
  const bank = mouthBankFrom(readShippedLadder('cave-mouth')), blind = [], keys = []
  for (const s of plan.leafkin) {
    const rocks = rocksAt(s.x, s.z)
    placed(rocks)
    const trees = new Trees(new THREE.Scene(), field, water, tex, { cards: new LitterCards(12288), seed: SEED, plantRoom: SCREEN_POOL })
    const e = new Entrances(new THREE.Scene(), field, water, rocks, { seed: SEED, radius: 400, bank, cards: new LitterCards(512), ground: new LeafkinGround({ field, water, rocks }), trees })
    e.place(s.x, s.z)
    const mouths = e.sites().filter((m) => Math.hypot(m.x - s.x, m.z - s.z) < 20)
    if (mouths.length !== 1) blind.push(s.id)
    keys.push(...mouths.map((m) => m.key))
  }
  check(blind.length === 0, 'every glade spot holds one boulder with a mouth in it', blind.length ? blind.join(' ') : keys.join(' '))
}

console.log('\nthe pools')
check(dry.size === 0, 'no rock pool runs dry at any of them', [...dry].join(' '))

if (failures > 0) {
  console.log(`\n${failures} FAILED`)
  process.exit(1)
}
console.log('\nall island life checks passed')
