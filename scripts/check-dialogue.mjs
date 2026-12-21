// The dialogue book and its rules (src/v2/dialogue, design/51-dialogue.md): walks thousands of whole talks and holds every line in them to the first rule, that what people talk about is really there.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { mulberry32 } from '../src/sim/mathx.js'
import { fits } from '../src/v2/talk/caption.js'
import { TEMPERS, REGARD } from '../src/v2/dialogue/temper.js'
import { PEOPLE, PLACES } from '../src/v2/dialogue/town.js'
import { Talk, newMemory, person, setRegard, nextDay, placesFor, leadsFor, insultsFor } from '../src/v2/dialogue/talk.js'
import { overhear, subjectsFor } from '../src/v2/dialogue/chatter.js'
import { SCENARIOS, CLEAR, setUp } from '../src/v2/dialogue/scenarios.js'
import { LEADS, CAUGHT, GRUDGE } from '../src/v2/dialogue/book/leads.js'
import { TOPICS, SMALL } from '../src/v2/dialogue/book/topics.js'
import { SUBJECTS } from '../src/v2/dialogue/book/chatter.js'
import { ITEMS, WARES } from '../src/v2/dialogue/book/goods.js'
import * as MOMENTS from '../src/v2/dialogue/book/moments.js'
import * as TOPIC_BOOK from '../src/v2/dialogue/book/topics.js'
import * as GOODS from '../src/v2/dialogue/book/goods.js'

const root = resolve(import.meta.dirname, '..')
let failed = 0
const seen = new Map()
function check(name, bad) {
  const list = [...new Set(bad)]
  if (!list.length) return console.log(`ok   ${name}`)
  failed++
  console.log(`FAIL ${name}: ${list.length}`)
  for (const b of list.slice(0, 40)) console.log(`       ${b}`)
}
const tempers = Object.keys(TEMPERS)
const speakers = Object.keys(PEOPLE).filter((r) => !PEOPLE[r].child)

// --- the book as written ---

const strings = []
const walk = (v, path) => {
  if (typeof v === 'string') strings.push([path, v])
  else if (v instanceof RegExp || typeof v === 'function' || v === null) return
  else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!['real', 'who', 'where', 'then', 'notFor', 'notWith', 'title', 'id', 'expert', 'worth', 'buyers', 'needs', 'gives'].includes(k)) walk(x, `${path}.${k}`)
}
for (const [n, m] of Object.entries({ LEADS, CAUGHT, GRUDGE, SUBJECTS, ...MOMENTS, ...TOPIC_BOOK, ...GOODS })) walk(m, n)

// What no player could ever go and find. A creature or relation goes off this list when the game has it.
const ABSENT = /\b(goats?|cows?|goose|geese|pony|ponies|pigs?|hens?|sheep|dogs?|cats?|horses?|cockerels?|mules?|livestock|weaver|baker|priest|brothers?|sisters?|husband|wife|cousins?|aunt|uncle|daughters?|grandmother)\b/i
check('no line speaks of an animal, trade or relative the game does not have', strings.filter(([, t]) => ABSENT.test(t)).map(([p, t]) => `${p}: ${t}`))
const NAMES = new RegExp(`\\b(${[...Object.values(PEOPLE).map((p) => p.name), PLACES.next.name, PLACES.castle.name].join('|')})\\b`)
// The Yule quest is told one step at a time: an answer holds one thing you did not know, besides whatever the question named.
const STEPS = { sleigh: /sleigh/i, yeti: /yeti/i, nose: /red.nose/i, gem: /\bgems?\b/i, three: /\bthree\b/i, leafkin: /leafkin/i, cap: /ink cap/i, wax: /wax/i, smoke: /smok|torch/i }
const told = [...['tree', 'trimtree'].flatMap((id) => [...LEADS[id].replies, ...Object.values(LEADS[id].follow)]), ...Object.values(TOPICS.yule.say).map((say) => ({ say }))]
check('one answer about Yule gives away one step at most', told.flatMap((x) => {
  const asked = x.ask ?? (typeof x.say === 'string' ? x.say : '')
  const lines = [x.good, x.flat, x.bad, typeof x.say === 'object' ? Object.values(x.say) : []].flat(2).filter(Boolean)
  return lines.filter((t) => Object.values(STEPS).filter((re) => re.test(t) && !re.test(asked)).length > 1)
}))
check('people and places are slots, never written into a line', strings.filter(([, t]) => NAMES.test(t)).map(([p, t]) => `${p}: ${t}`))
check('no em dashes', strings.filter(([, t]) => t.includes('\u2014')).map(([p]) => p))

const reals = [...Object.entries({ ...LEADS, CAUGHT, GRUDGE }), ...Object.entries(TOPICS), ...Object.entries(SUBJECTS)]
check('every subject points at something in the game', reals.filter(([, x]) => !x.real?.what || !existsSync(resolve(root, x.real.file))).map(([id, x]) => `${id}: ${x.real?.file}`))

const landOf = (r, t) => r.land[t] ?? r.land.any
const badLand = []
for (const [id, l] of Object.entries({ ...LEADS, CAUGHT, GRUDGE })) {
  for (const t of tempers) {
    const lands = l.replies.filter((r) => !r.needs).map((r) => landOf(r, t))
    if (lands.some((x) => ![-1, 0, 1].includes(x))) badLand.push(`${id}: a reply does not say how it lands on someone ${t}`)
    if (!lands.some((x) => x >= 0)) badLand.push(`${id}: nothing safe to say to someone ${t}`)
  }
  for (const r of [...l.replies, ...Object.values(l.follow ?? {})]) {
    for (const f of r.then ?? []) if (!l.follow?.[f]) badLand.push(`${id}.${r.id}: no follow-up ${f}`)
    if (r.land && r.sorry !== true && id !== 'GRUDGE' && tempers.some((t) => landOf(r, t) < 0) && !(r.bad && r.grudge && r.sorry)) badLand.push(`${id}.${r.id ?? r.ask}: an insult needs bad, grudge and sorry`)
  }
}
for (const [role, list] of Object.entries(SMALL)) for (const r of list) if (tempers.some((t) => landOf(r, t) < 0) && !(r.bad && r.grudge && r.sorry)) badLand.push(`SMALL.${role}.${r.id}: an insult needs bad, grudge and sorry`)
check('every reply lands on every temper, with something safe to say and words for an insult', badLand)
check('everyone has something real to hold against you', speakers.flatMap((r) => tempers.filter((t) => !insultsFor(r, t).length).map((t) => `${r}, ${t}`)))

// --- whole talks ---

const WORLDS = [{}, { missing: true }, { tree: 'bare' }, { tree: 'grand', dragon: true }, { strider: true, trespass: true }]
const ITEM_IDS = Object.keys(ITEMS)
const long = [], dead = [], untrue = [], wrong = [], unsold = [], stuck = [], crowded = [], lies = []
const ends = {}
let talks = 0, lines = 0

function audit(talk, s, from = 0) {
  for (const l of talk.log.slice(from)) {
    if (l.who === 'learn' || l.who === 'stage') continue
    lines++
    if (l.id && !seen.has(l.id)) seen.set(l.id, l.text)
    if (!fits(l.text)) long.push(`${l.id}: ${l.text}`)
    if (/[{}]|undefined|NaN/.test(l.text)) wrong.push(`${l.id}: ${l.text}`)
    if (/^[a-z]/.test(l.text) || /[.!?] [a-z]/.test(l.text.replace(/\.\.\. [a-z]/g, ''))) wrong.push(`${l.id}, lower case: ${l.text}`)
    if (l.who !== 'them') continue
    if (new RegExp(`\\b${PEOPLE[s.who].name}\\b`).test(l.text) && !/newcomer/.test(l.id)) wrong.push(`${s.who} names themselves: ${l.text}`)
    const w = s.world
    if (!w.missing && /missing|didn't come back|isn't home/.test(l.text)) untrue.push(`nobody is missing: ${l.text}`)
    if (w.tree === 'none' && /tree's up|tree is up|it's up|on the tree\b/i.test(l.text)) untrue.push(`there is no tree: ${l.text}`)
    if (w.tree !== 'none' && /we need a tree|no tree|haven't (got )?one/i.test(l.text)) untrue.push(`there is a tree: ${l.text}`)
  }
}

function play(s, mem, rand) {
  const talk = new Talk(s, mem)
  talks++
  let steps = 0
  while (!talk.over) {
    const all = talk.choices()
    if (!all.length) { dead.push(`${s.who} ${talk.temper} ${s.place} ${mem.people[s.who].regard}: no choices after ${talk.log.at(-1).id}`); break }
    if (all.length > 9) crowded.push(`${s.who}: ${all.length} choices`)
    if (new Set(all.map((c) => c.text)).size !== all.length) crowded.push(`${s.who}: the same choice twice: ${all.map((c) => c.text)}`)
    for (const c of all) if (!fits(c.text)) long.push(`choice ${c.id}: ${c.text}`)
    if (++steps > 400) { stuck.push(`${s.who} ${talk.temper}: still going after 400 choices`); break }
    // Mostly don't leave, or the walks never go deep; past 60 choices, take any way out, since a shopkeeper would serve you all day.
    const stay = all.filter((c) => !['bye', 'back', 'more'].includes(c.id))
    const from = steps < 60 && stay.length && rand() < 0.93 ? stay : all.filter((c) => steps < 60 || ['bye', 'back', 'nothing', 'no'].includes(c.id) || !stay.length).concat(steps < 60 ? [] : all.slice(-1))
    talk.choose(from[Math.floor(rand() * from.length)].id)
  }
  ends[talk.over] = (ends[talk.over] ?? 0) + 1
  audit(talk, s)
  return talk
}

let seed = 1
const rand = mulberry32(20261221)
for (const who of speakers) for (const temper of tempers) for (const place of placesFor(who)) for (let regard = REGARD.min; regard <= REGARD.max; regard++) for (const start of ['them', 'you']) for (let n = 0; n < 2; n++) {
  // Coprime with the hour and weather below, so every world meets every one of them.
  const world = { ...CLEAR.world, ...WORLDS[seed % WORLDS.length] }
  const mem = newMemory()
  mem.knows.push(...Object.keys(TOPICS).filter((k) => !mem.knows.includes(k)), ...Object.keys(PEOPLE).map((r) => `@${r}`))
  mem.coins = 500
  mem.carry = [ITEM_IDS[seed % ITEM_IDS.length], ITEM_IDS[(seed * 5 + 3) % ITEM_IDS.length], 'bogiron', 'bogiron', 'bogiron', 'firestone']
  setRegard(mem, who, temper, regard, seed)
  const s = { who, temper, start, place, hour: ['morning', 'day', 'evening', 'night'][seed % 4], weather: ['clear', 'rain', 'snow'][seed % 3], sword: seed % 29 === 0, hurt: seed % 7 === 0, world, seed: seed++ }
  // Two talks and a night between them, as a player would.
  for (let k = 0; k < 2; k++) { play({ ...s, start: k === 0 ? start : 'you', seed: s.seed * 10 + k, sword: s.sword && k === 0 }, mem, rand); if (k === 0) nextDay(mem) }
}

// Every lead, forced, to every temper that may raise it. One memory throughout, so they work through their lines rather than repeat them.
for (const [id, l] of Object.entries(LEADS)) for (const who of l.who ?? speakers.filter((r) => !PEOPLE[r].away)) for (const temper of tempers) {
  const mem = newMemory()
  const place = placesFor(who).find((p) => l.where === null || l.where.includes(p))
  if (!place) { dead.push(`${id}: ${who} is never where it can be raised`); continue }
  for (let k = 0; k < 18; k++) {
    setRegard(mem, who, temper, l.friend ? 3 : 0, k)
    mem.carry = ['chanterelle']
    play({ ...CLEAR, who, temper, place, world: { tree: id === 'trimtree' ? 'bare' : 'none', missing: id === 'missing', dragon: id === 'dragon', strider: true, trespass: true }, hurt: id === 'hurt', lead: id, seed: seed++ }, mem, rand)
  }
}

// Every topic, asked of everyone in every temper and world, until they have said all they know.
for (const who of speakers) for (const temper of tempers) for (const over of WORLDS) for (const k of [...Object.keys(TOPICS), '@child']) {
  const world = { ...CLEAR.world, ...over }
  const mem = newMemory()
  mem.knows = [k]
  for (let n = 0; n < 4; n++) {
    setRegard(mem, who, temper, 1, n)
    const s = { ...CLEAR, who, temper, start: 'you', place: placesFor(who).find((p) => p !== 'home'), world, seed: seed++ }
    const t = new Talk(s, mem)
    talks++
    // A father with a missing child raises it himself, and has to be answered first.
    while (!t.over && !t.choices().some((c) => c.id === 'about')) t.choose(t.choices().at(-1).id)
    if (t.over) continue
    const [menu, item] = k === '@child' && n % 2 ? ['where', 'who-child'] : ['about', `about-${k}`]
    t.choose(menu)
    if (t.choices().some((c) => c.id === item)) t.choose(item)
    else dead.push(`${who} cannot be asked ${item}`)
    audit(t, s)
  }
}

// You walk up to two people you were listening to.
for (const who of speakers) for (const temper of tempers) for (const overheard of ['you', 'other']) for (let k = 0; k < 4; k++) play({ ...CLEAR, who, temper, start: 'you', place: placesFor(who)[0], overheard, seed: seed++ }, newMemory(), rand)

for (const who of Object.keys(WARES)) for (const temper of tempers) for (let regard = REGARD.min; regard <= 0; regard++) for (const start of ['them', 'you']) {
  const mem = newMemory()
  mem.coins = 500
  mem.carry = ['bogiron', 'bogiron', 'bogiron', 'firestone']
  setRegard(mem, who, temper, regard, seed)
  const t = new Talk({ ...CLEAR, who, temper, start, place: 'work', seed: seed++ }, mem)
  while (!t.over && !t.choices().some((c) => c.id === 'shop')) t.choose(t.choices().at(-1).id)
  if (t.over) { unsold.push(`${who} ${temper} at ${regard} would not serve you: ${t.over}`); continue }
  t.choose('shop')
  if (t.choices().some((c) => /coin/.test(c.text))) unsold.push(`${who} puts a price on a choice`)
  t.choose(`buy-${WARES[who][0].id}`)
  t.choose('take')
  if (mem.coins === 500) unsold.push(`${who} ${temper} at ${regard} took no coins: ${t.log.at(-1).text}`)
}
check('a shopkeeper in their shop sells to anyone, however they are hated', unsold)

// Compliments and gifts add up, with no limit but the top of the scale.
const kindness = []
for (const who of speakers) {
  const mem = newMemory()
  const place = placesFor(who)[0]
  mem.carry = ['fish', 'fish', 'fish']
  const t = new Talk({ ...CLEAR, who, start: 'you', place, seed: seed++ }, mem)
  for (let k = 0; k < 3; k++) { t.choose('give'); t.choose('give-fish') }
  if (mem.people[who].regard !== 3) kindness.push(`${who}: three gifts in one talk left regard at ${mem.people[who].regard}`)
  mem.people[who].regard = 0
  for (let k = 0; k < 3; k++) {
    const talk = new Talk({ ...CLEAR, who, start: 'you', place, seed: seed++ }, mem)
    const nice = talk.choices().find((c) => c.hint === 'pleases')
    if (nice) talk.choose(nice.id)
  }
  if (mem.people[who].regard !== 3) kindness.push(`${who}: a kind word in each of three talks left regard at ${mem.people[who].regard}`)
}
check('every gift and every compliment counts, and everyone can be paid one', kindness)

// The scenarios on the page, each through several seeds.
for (const sc of SCENARIOS) for (let k = 0; k < 40; k++) {
  const mem = setUp(sc, k)
  const temper = PEOPLE[sc.who].temper
  if (!placesFor(sc.who).includes(sc.place)) dead.push(`scenario ${sc.id}: ${sc.who} is never at ${sc.place}`)
  if (sc.lead && !leadsFor({ ...sc, temper, mem: person(mem, sc.who) }).includes(sc.lead)) dead.push(`scenario ${sc.id}: its lead ${sc.lead} is not one ${sc.who} could raise there`)
  const overheard = sc.chatter && overhear({ a: sc.chatter[0], b: sc.chatter[1], subject: sc.chatter[2], world: sc.world, seed: k }, mem).about
  play({ ...sc, overheard, seed: k + 1 }, mem, rand)
}

// People talking to each other: every pair, subject and world.
const town = speakers.filter((r) => !PEOPLE[r].away)
for (const a of town) for (const b of town) if (a !== b) for (const over of WORLDS) {
  const world = { ...CLEAR.world, ...over }
  for (let k = 0; k < 18; k++) {
    const mem = newMemory()
    for (const r of town) for (const g of insultsFor(r, PEOPLE[r].temper).filter((x) => x.gossip)) person(mem, r).grudges.push({ text: g.grudge, gossip: g.gossip })
    for (const l of Object.values(LEADS)) for (const r of l.replies.filter((x) => x.praise)) if (l.who) person(mem, l.who[0]).deeds.push({ text: r.deed, gossip: r.praise })
    for (const subject of subjectsFor(a, b, world, mem)) {
      const o = overhear({ a, b, subject, world, seed: seed++ }, mem)
      audit({ log: o.lines.map((l) => ({ ...l, who: 'chat' })) }, { who: a, world })
      for (const l of o.lines) if (l.text.includes(PEOPLE[l.role].name)) wrong.push(`${l.role} names themselves: ${l.text}`)
    }
  }
}

check('every line fits the headset caption', long)
check('no talk is left with nothing to choose', dead)
check('no talk goes round for ever', stuck)
check('choices are few and never the same twice', crowded)
check('slots are filled, and nobody speaks of themselves by name', wrong)
check('nobody says a thing that is not so today', untrue)
for (const how of ['bye', 'left', 'walked', 'thrown', 'shut', 'avoid']) if (!ends[how]) lies.push(how)
check('every way a talk can end happens', lies)

// A line nothing can reach is a line nobody vetted by playing.
const said = [...seen.values()]
const book = strings.filter(([p]) => /\.\d+(\.say)?$/.test(p) && !/slots|SORRY|WARES/.test(p))
const unsaid = book.filter(([, t]) => { const re = new RegExp(`^${t.split(/\{[^}]+\}/).map((x) => x.replace(/[.*+?^$()|[\]\\]/g, '\\$&')).join('.+')}$`); return !said.some((s) => re.test(s)) })
check('every line in the book can be reached', unsaid.map(([p, t]) => `${p}: ${t}`))
console.log(`     ${talks} talks, ${lines} lines, all ${book.length - unsaid.length} of ${book.length} in the book; ends ${JSON.stringify(ends)}`)
process.exit(failed ? 1 : 0)
