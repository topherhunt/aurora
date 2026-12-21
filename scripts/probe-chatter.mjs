// What two neighbours' chatter sounds like (talk/chat.js EXCHANGES), clip by clip, with each speaker's tone to her.
//   node scripts/probe-chatter.mjs [--pairs 12] [--turns 12] [--seed 1]

import { readFileSync } from 'node:fs'
import { SEED } from '../src/v2/config.js'
import { planShipped } from './lib/island.mjs'
import { TalkWorld } from '../src/v2/talk/world.js'
import { Conversation } from '../src/v2/talk/speak.js'
import { chatterStep } from '../src/v2/talk/chat.js'
import { LinePicker } from '../src/v2/talk/lines.js'
import { Rapport } from '../src/v2/talk/rapport.js'
import { QuestLog, questsFor } from '../src/v2/talk/quests.js'
import { HUMAN } from '../tools/voice/atoms.js'
import { stubPack } from './lib/stub-pack.mjs'

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : Number(process.argv[i + 1]) }
const { world: { townPlan: { towns } } } = await planShipped({ apply: false })
const world = new TalkWorld(SEED, towns)
const table = JSON.parse(readFileSync(new URL('../public/sounds/voice/moments.json', import.meta.url), 'utf8'))
const text = new Map(HUMAN.map((u) => [u.id, u.text]))
const picker = new LinePicker(table, SEED)

let state = arg('--seed', 1) >>> 0
const rand = () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const epoch = 3
const quests = questsFor(world, epoch)
const ctxFor = (mind, hour) => ({
  world, rapport: new Rapport(), quests, log: new QuestLog(), epoch, from: { x: 0, z: 0 }, hour, known: new Set(),
  pack: stubPack({}), wants: null, inWorkshop: false, inShop: false, armed: false, wronged: false, yule: null, witness: null, trip: null,
})
const people = world.towns.flatMap((t) => t.minds).filter((m) => m.kind === 'human')
const tally = new Map()
let now = 0
for (let p = 0; p < arg('--pairs', 12); p++) {
  const a = people[(rand() * people.length) | 0]
  const town = world.towns.find((t) => t.minds.includes(a))
  const mates = town.minds.filter((m) => m !== a && m.kind === 'human')
  const b = mates[(rand() * mates.length) | 0]
  const hour = [7, 12, 16, 19, 23][(rand() * 5) | 0]
  const who = (m) => {
    const c = new Conversation(m, ctxFor(m, hour))
    const T = m.traits
    return `${m.name} ${c.tone}${c._worried() ? ' WORRIED' : ''} k${T.kindness.toFixed(1)} c${T.chattiness.toFixed(1)} w${T.wariness.toFixed(1)}`
  }
  console.log(`\n--- ${hour}h  A: ${who(a)}  |  B: ${who(b)}`)
  let at = null
  for (let i = 0; i < arg('--turns', 12); i++) {
    const m = i % 2 === 0 ? a : b
    const tone = new Conversation(m, ctxFor(m, hour)).tone
    const step = chatterStep(m, ctxFor(m, hour), at, { hour, r: rand(), alt: rand() })
    if (step === null) { console.log('  -- they part'); break }
    now += 4
    const k = `${tone} ${step.moment === null ? 'hush' : step.at.ex}`
    tally.set(k, (tally.get(k) ?? 0) + 1)
    if (step.moment === null) { console.log(`  ${i % 2 === 0 ? 'A' : 'B'} ...`); continue }
    const pick = picker.pick(m, step.moment, { now, force: true, only: step.only })
    at = step.at
    const said = pick === null ? `(unrecorded: ${step.only.map((id) => text.get(id)).join(' / ')})` : text.get(pick.line.slice(0, pick.line.indexOf('.')))
    console.log(`  ${i % 2 === 0 ? 'A' : 'B'} ${step.at.ex}.${step.at.step} ${step.moment.padEnd(18)} ${said}`)
  }
}
console.log('\n--- exchanges by tone')
for (const [k, n] of [...tally].sort()) console.log(`  ${k}: ${n}`)
