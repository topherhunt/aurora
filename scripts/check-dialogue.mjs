// The dialogue book and its rules (src/v2/dialogue, design/51-dialogue.md): walks thousands of whole talks and holds every line in them to the first rule, that what people talk about is really there.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mulberry32 } from '../src/sim/mathx.js'
import { hash32 } from '../src/sim/score.js'
import { fits } from '../src/v2/talk/caption.js'
import { TEMPERS, REGARD } from '../src/v2/dialogue/temper.js'
import { Cast } from '../src/v2/dialogue/cast.js'
import { Talk, Pocket, newMemory, person, setRegard, nextDay, placesFor, leadsFor, insultsFor, everything, usable } from '../src/v2/dialogue/talk.js'
import { PackBag, Telling, itemOf, seedOf } from '../src/v2/dialogue/game.js'
import { hear, overhear, subjectsFor } from '../src/v2/dialogue/chatter.js'
import { SCENARIOS, CLEAR, setUp, setIn, fitsCast } from '../src/v2/dialogue/scenarios.js'
import { LEADS, CAUGHT, GRUDGE } from '../src/v2/dialogue/book/leads.js'
import { ERRANDS } from '../src/v2/dialogue/book/errands.js'
import { MESSAGES, GHOST_WORDS } from '../src/v2/talk/quests.js'
import { TOPICS, SMALL } from '../src/v2/dialogue/book/topics.js'
import { SUBJECTS, TALES } from '../src/v2/dialogue/book/chatter.js'
import { someReunited } from '../src/v2/castles/household.js'
import { DID, broken, called } from '../src/v2/dialogue/book/gossip.js'
import { JOIN } from '../src/v2/audio/stitch.js'
import { TALK } from '../src/v2/conversations.js'
import { TOWNSFOLK } from '../src/v2/render/townsfolk.js'
import { gossipPick } from '../src/v2/talk/lines.js'
import { VOICE } from '../src/v2/talk/mind.js'
import { ITEMS, WARES } from '../src/v2/dialogue/book/goods.js'
import * as MOMENTS from '../src/v2/dialogue/book/moments.js'
import * as TOPIC_BOOK from '../src/v2/dialogue/book/topics.js'
import * as GOODS from '../src/v2/dialogue/book/goods.js'
import { clipFor } from '../src/v2/dialogue/book/clips.js'
import { islandCasts } from './lib/casts.mjs'
import { stubPack } from './lib/stub-pack.mjs'

// A choice is one short line, so eight of them sit on the panel uncramped.
const BUTTON = 40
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

// Every town and castle of the shipped island, and who in them has each role; a parent is one as well as their trade.
const { towns, castles } = await islandCasts()
const casts = [...towns, ...castles].map((d) => new Cast(d))
const having = {}
for (const cast of casts) for (const id of cast.grown()) for (const part of [cast.person(id).role, ...(id === cast.parent ? ['parent'] : [])]) (having[part] ??= []).push([cast, id])
const roles = Object.keys(having)
let turn = 0
/** Someone with `part`, a different town or castle each time. */
const someone = (part, ok = () => true) => { const all = having[part].filter(([c, id]) => ok(c, id)); return all.length ? all[turn++ % all.length] : null }

// --- the book as written ---

const strings = []
const walk = (v, path) => {
  if (typeof v === 'string') strings.push([path, v])
  else if (v instanceof RegExp || typeof v === 'function' || v === null) return
  else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!['real', 'who', 'where', 'then', 'notFor', 'notWith', 'title', 'id', 'expert', 'worth', 'buyers', 'needs', 'gives', 'when', 'with', 'local', 'of', 'byWorld'].includes(k)) walk(x, `${path}.${k}`)
}
for (const [n, m] of Object.entries({ LEADS, ERRANDS, CAUGHT, GRUDGE, ...MOMENTS, ...TOPIC_BOOK, ...GOODS })) walk(m, n)

// What no player could ever go and find. A creature or relation goes off this list when the game has it.
const ABSENT = /\b(goats?|cows?|goose|geese|pony|ponies|pigs?|hens?|sheep|dogs?|cats?|horses?|cockerels?|mules?|livestock|weaver|baker|priest|brothers?|sisters?|husband|wife|cousins?|aunt|uncle|daughters?|grandmother)\b/i
check('no line speaks of an animal, trade or relative the game does not have', strings.filter(([, t]) => ABSENT.test(t)).map(([p, t]) => `${p}: ${t}`))
const everyName = new Set(casts.flatMap((c) => [c.name, ...Object.values(c.people).map((p) => p.name), ...Object.values(c.foxes).map((f) => f.name)]))
const NAMES = new RegExp(`\\b(${[...everyName].join('|')})\\b`, 'g')
// The Yule quest is told one step at a time: an answer holds one thing you did not know, besides whatever the question named.
const STEPS = { sleigh: /sleigh/i, yeti: /yeti/i, nose: /red.nose/i, gem: /\bgems?\b/i, three: /\bthree\b/i, leafkin: /leafkin/i, cap: /ink cap/i, wax: /wax/i, smoke: /smok|torch/i, pine: /\bpine/i, knife: /knife/i }
const told = [...['tree', 'trimtree', 'doors'].flatMap((id) => [...LEADS[id].replies, ...Object.values(LEADS[id].follow)]), ...[TOPICS.yule, TOPICS.wreaths].flatMap((t) => Object.values(t.say).map((say) => ({ say })))]
check('one answer about Yule gives away one step at most', told.flatMap((x) => {
  const asked = x.ask ?? (typeof x.say === 'string' ? x.say : '')
  const lines = [x.good, x.flat, x.bad, typeof x.say === 'object' ? Object.values(x.say) : []].flat(2).filter(Boolean).map((t) => t.say ?? t)
  return lines.filter((t) => Object.values(STEPS).filter((re) => re.test(t) && !re.test(asked)).length > 1)
}))
check('people and places are slots, never written into a line', strings.filter(([, t]) => t.search(NAMES) >= 0).map(([p, t]) => `${p}: ${t}`))
check('no em dashes', strings.filter(([, t]) => t.includes('\u2014')).map(([p]) => p))

const reals = [...Object.entries({ ...LEADS, ...ERRANDS, CAUGHT, GRUDGE }), ...Object.entries(TOPICS), ...Object.entries(SUBJECTS)]
check('every subject points at something in the game', reals.filter(([, x]) => !x.real?.what || !existsSync(resolve(root, x.real.file))).map(([id, x]) => `${id}: ${x.real?.file}`))

const landOf = (r, t) => r.land[t] ?? r.land.any
const badLand = []
for (const [id, l] of Object.entries({ ...LEADS, ...ERRANDS, CAUGHT, GRUDGE }).filter(([, x]) => x.replies)) {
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
check('everyone has something real to hold against you', casts.flatMap((c) => c.grown().flatMap((id) => tempers.filter((t) => !insultsFor(c, id, t).length).map((t) => `${c.person(id).role}, ${t}`))))

// --- whole talks ---

const WORLDS = [{}, { missing: true }, { tree: 'bare', doors: 'hung' }, { tree: 'grand', doors: 'none', dragon: true }, { tree: 'grand', lit: true }, { strider: true, carved: true, trespass: true, wards: 'some' }, { wards: 'all', unlocked: true }]
const ITEM_IDS = Object.keys(ITEMS)
const clips = JSON.parse(readFileSync(resolve(root, 'public/sounds/voice/moments.json'), 'utf8')).human, voiced = new Set()
const long = [], mute = [], wide = [], dead = [], untrue = [], wrong = [], unsold = [], stuck = [], crowded = [], unheard = [], lies = []
const ends = {}
let talks = 0, lines = 0

const names = new Map(), audited = new Set()
function namesOf(cast) {
  if (!names.has(cast)) names.set(cast, new Set([cast.name, cast.places.next.name, ...Object.values(cast.people).map((p) => p.name), ...Object.values(cast.foxes).map((f) => f.name)]))
  return names.get(cast)
}
function audit(talk, s, from = 0) {
  const here = namesOf(s.cast)
  for (const l of talk.log.slice(from)) {
    if (l.who === 'learn' || l.who === 'stage') continue
    lines++
    // The same words from the same person in the same world pass or fail the same way.
    const key = `${s.who}|${s.world.missing}${s.world.tree}${s.world.doors}|${l.id}|${l.text}`
    if (audited.has(key)) continue
    audited.add(key)
    if (l.id && !seen.has(l.id)) seen.set(l.id, l.text)
    if (!fits(l.text)) long.push(`${l.id}: ${l.text}`)
    if (/[{}]|undefined|NaN/.test(l.text)) wrong.push(`${l.id}: ${l.text}`)
    if (/^[a-z]/.test(l.text) || /[.!?] [a-z]/.test(l.text.replace(/\.\.\. [a-z]/g, ''))) wrong.push(`${l.id}, lower case: ${l.text}`)
    if (l.clip) voiced.add(l.clip)
    if (l.who !== 'you' && l.said === undefined && (l.clip === undefined || (l.clip !== null && !clips[l.clip]?.length))) mute.push(`${l.id}: ${l.clip}`)
    if (l.who !== 'them') continue
    for (const [n] of l.text.matchAll(NAMES)) if (!here.has(n) && !s.errand?.names.includes(n)) untrue.push(`there is no ${n} in ${s.cast.name}: ${l.text}`)
    if (new RegExp(`\\b${s.cast.person(s.who).name}\\b`).test(l.text) && !/newcomer/.test(l.id)) wrong.push(`${s.who} names themselves: ${l.text}`)
    const w = s.world
    if (!w.missing && /missing|didn't come back|isn't home/.test(l.text)) untrue.push(`nobody is missing: ${l.text}`)
    if (w.tree === 'none' && /tree's up|tree is up|it's up|on the tree\b/i.test(l.text)) untrue.push(`there is no tree: ${l.text}`)
    if (w.doors !== 'bare' && !l.id?.startsWith('doors.') && /not a wreath on|no wreath|isn't one in the whole town|not one (door|green)|clean bare door/i.test(l.text)) untrue.push(`no door is known to be bare: ${l.text}`)
    if (w.doors !== 'hung' && /wreath up|hung a wreath|one up in town/i.test(l.text)) untrue.push(`no wreath is up: ${l.text}`)
    if (w.tree !== 'none' && /we need a tree|no tree|haven't (got )?one/i.test(l.text)) untrue.push(`there is a tree: ${l.text}`)
  }
}

function play(s, mem, rand, bag = new Pocket(mem)) {
  const talk = new Talk(s, mem, s.cast, bag), telling = new Telling(talk)
  talks++
  let steps = 0
  while (!talk.over) {
    const all = talk.choices()
    if (!all.length) { dead.push(`${s.cast.person(s.who).role} ${talk.temper} ${s.place} ${mem.people[s.who].regard}: no choices after ${talk.log.at(-1).id}`); break }
    if (all.length > 8) crowded.push(`${s.cast.person(s.who).role}: ${all.length} choices`)
    if (new Set(all.map((c) => c.text)).size !== all.length) crowded.push(`${s.cast.person(s.who).role}: the same choice twice: ${all.map((c) => c.text)}`)
    for (const c of all) if (c.text.length > BUTTON) wide.push(`${c.id} (${c.text.length}): ${c.text}`)
    if (++steps > 400) { stuck.push(`${s.who} ${talk.temper}: still going after 400 choices`); break }
    // Mostly don't leave, or the walks never go deep; past 60 choices, take any way out, since a shopkeeper would serve you all day.
    const stay = all.filter((c) => !['bye', 'back', 'page'].includes(c.id))
    const from = steps < 60 && stay.length && rand() < 0.93 ? stay : all.filter((c) => steps < 60 || ['bye', 'back', 'nothing', 'no'].includes(c.id) || !stay.length).concat(steps < 60 ? [] : all.slice(-1))
    const { id } = from[Math.floor(rand() * from.length)], said = talk.log.length
    // Pressed as the panel presses it, once she has heard them out.
    while (telling.more) telling.press('more')
    telling.press(id)
    if (talk.log.length === said && talk.over === null && talk.choices().map((c) => c.id).join() === all.map((c) => c.id).join()) unheard.push(id)
  }
  ends[talk.over] = (ends[talk.over] ?? 0) + 1
  audit(talk, s)
  return talk
}

// Whatever is said to you could have been said another way: every line of every walk below is picked from at least two that were true there and then.
const single = new Set(), pickOne = Talk.prototype.pick
let ways = []
Talk.prototype.pick = function (pool, path, more) {
  const could = usable(this.ctx, pool, path, { speaker: this.who, from: this.from, more }).map((l) => l.id)
  ways.push(could)
  if (could.length < 2) single.add(`${path} (${this.temper})`)
  return pickOne.call(this, pool, path, more)
}

let seed = 1
const rand = mulberry32(20261221)
/** World `over` in `cast`, with a castle's household as its wards leave it (lib/casts.mjs households). */
const worldIn = (cast, over) => ({ ...CLEAR.world, ...over, ...(cast.child === null && { missing: false }), ...(cast.kind === 'castle' && cast.households[over.wards ?? 'shut']) })
const HOURS = ['morning', 'day', 'evening', 'night'], SKIES = ['clear', 'rain', 'snow']
/** Two talks with a night between them, as a player would, from a memory that has heard of everything. */
function twice(cast, who, temper, place, regard, start, hour) {
  // Coprime with the hour and weather, so every world meets every one of them.
  const world = worldIn(cast, WORLDS[seed % WORLDS.length])
  const mem = newMemory()
  mem.knows = everything(cast)
  mem.coins = 500
  mem.carry = [ITEM_IDS[seed % ITEM_IDS.length], ITEM_IDS[(seed * 5 + 3) % ITEM_IDS.length], 'bogiron', 'bogiron', 'bogiron', 'firestone']
  setRegard(mem, cast, who, temper, regard, seed)
  const s = { cast, who, temper, start, place, hour, weather: SKIES[seed % 3], sword: seed % 29 === 0, hurt: seed % 7 === 0, world, seed: seed++ }
  for (let k = 0; k < 2; k++) { play({ ...s, start: k === 0 ? start : 'you', seed: s.seed * 10 + k, sword: s.sword && k === 0 }, mem, rand); if (k === 0) nextDay(mem) }
}
// Every role in every temper, wherever they can be met and whatever they think of you.
for (const role of roles) for (const temper of tempers) for (let regard = REGARD.min; regard <= REGARD.max; regard++) for (const start of ['them', 'you']) {
  const [cast, who] = someone(role)
  for (const place of placesFor(cast, who)) twice(cast, who, temper, place, regard, start, HOURS[seed % 4])
}
// Everyone on the island as they are, at every hour: half the time going by the hour, half with the others scattered as the game may find them, some of them away.
for (const cast of casts) for (const p of Object.values(cast.people)) if (!p.child) for (const place of placesFor(cast, p.id)) for (const hour of HOURS) {
  const spots = Object.values(cast.places).filter((x) => !x.far), n = seed
  cast.live = seed % 2 && cast.kind === 'town' ? (id) => { const h = hash32(n, id.length, id.charCodeAt(id.length - 1)) % 9; return h < 2 ? null : h < 5 ? { x: cast.places.square.x + 25 * h, z: cast.places.square.z + 90 } : spots[(h + n) % spots.length] } : null
  twice(cast, p.id, p.temper, place, (seed % 8) - 4, seed % 2 ? 'them' : 'you', hour)
  cast.live = null
}

// Every lead, forced, to every temper that may raise it. One memory throughout, so they work through their lines rather than repeat them.
for (const [id, l] of Object.entries(LEADS)) {
  const raisers = (l.who ?? roles).filter((r) => having[r] && (!l.local || having[r].some(([c]) => c.kind === 'town')))
  if (!raisers.length) dead.push(`${id}: nobody on the island raises it`)
  for (const role of raisers) for (const temper of tempers) for (let round = 0; round < 2; round++) {
    const found = someone(role, (c, who) => (!l.local || c.kind === 'town') && placesFor(c, who).some((p) => l.where === null || l.where.includes(p)) && (id !== 'fox' || c.foxes[who]) && (id !== 'missing' || c.child) && (id !== 'freed' || someReunited(c.households.some)) && (id !== 'wellfree' || someReunited(c.households.all, who)))
    if (found === null) { if (!l.where || l.where.includes('castle') || having[role].some(([c]) => c.kind === 'town')) dead.push(`${id}: ${role} is never where it can be raised`); continue }
    const [cast, who] = found, mem = newMemory(), place = placesFor(cast, who).find((p) => l.where === null || l.where.includes(p))
    for (let k = 0; k < 10; k++) {
      setRegard(mem, cast, who, temper, l.friend ? 3 : 0, k)
      mem.carry = ['chanterelle']
      person(mem, who).met = false
      const world = worldIn(cast, { tree: id === 'trimtree' ? 'bare' : 'none', doors: id === 'doors' ? 'bare' : 'none', missing: id === 'missing', dragon: id === 'dragon', strider: true, carved: true, trespass: true, wards: id === 'freed' ? ['some', 'most', 'all'][k % 3] : id === 'wellfree' ? 'all' : 'shut' })
      play({ ...CLEAR, cast, who, temper, place, world, hurt: id === 'hurt', lead: id, seed: seed++ }, mem, rand)
    }
  }
}

// What the skald makes of you goes round the town: the skald's own line once, the next day, and a few neighbours after that.
const spread = [], leadless = []
for (const cast of casts.filter((c) => c.kind === 'town' && c.who('skald') !== null)) for (const verse of LEADS.saga.replies.map((r) => r.verse).filter(Boolean)) for (let k = 0; k < 4; k++) {
  const mem = newMemory(), skald = cast.who('skald'), others = cast.grown().filter((id) => id !== skald)
  person(mem, skald).verse = { text: verse, day: mem.day, told: false, heard: [] }
  const greeted = (who) => {
    const s = { ...CLEAR, cast, who, start: 'you', place: placesFor(cast, who).find((p) => p !== 'home'), seed: seed++ }, t = new Talk(s, mem, cast)
    audit(t, s)
    return t.log.some((l) => l.who === 'them' && l.text.includes(verse))
  }
  if ([skald, ...others].some(greeted)) spread.push(`${cast.name}: heard the same day`)
  mem.day++
  const round = others.filter(greeted).length
  if (round !== Math.min(3, others.length)) spread.push(`${cast.name}: ${round} of ${others.length} neighbours have heard it`)
  if (!greeted(skald) || greeted(skald)) spread.push(`${cast.name}: the skald says it other than once`)
}
check("the skald's verse about you goes round the town the next day", spread)

// The man at the well: what he brings you first, and one of the things you can ask him, is that he is always there, or once the wards let him, that he can leave and likes it best there.
const wellSilent = []
for (const cast of casts.filter((c) => c.kind === 'castle' && c.who('yard') !== null)) for (const wards of ['shut', 'all']) {
  const who = cast.who('yard'), world = worldIn(cast, { wards }), free = someReunited(world, who), scene = { ...CLEAR, cast, who, place: 'castle', world }
  if (free !== (wards === 'all')) wellSilent.push(`${cast.name}, wards ${wards}: he ${free ? 'can' : 'cannot'} call on someone new`)
  for (let k = 0; k < 20; k++) {
    const came = new Talk({ ...scene, start: 'them', seed: seed++ }, newMemory(), cast), asked = new Talk({ ...scene, start: 'you', seed: seed++ }, newMemory(), cast)
    if (came.lead?.id !== (free ? 'wellfree' : 'well')) wellSilent.push(`${cast.name}, wards ${wards}: he raises ${came.lead?.id}`)
    if (!asked.choices().some((c) => c.id === (free ? 'ask-roam' : 'ask-atwell'))) wellSilent.push(`${cast.name}, wards ${wards}: he cannot be asked about it`)
  }
}
check('the man at the well brings up the well before anything else, and can be asked about it', wellSilent)

// Everyone in a castle can be asked where a runebook is while a ward is shut, two ways, and says where the one she can get to is: out of doors for a tower top, indoors for a room.
const unhinted = [], KIND = { roof: /outside|out (in|under|and)|up and out|the wind|weather/i, room: /indoors|inside/i, near: /same floor|right floor|this floor/i }
for (const cast of casts.filter((c) => c.kind === 'castle')) for (const who of cast.grown()) for (const temper of tempers) for (const wards of ['shut', 'all']) {
  const world = worldIn(cast, { wards }), { book } = cast.guide(who, wards), s = { ...CLEAR, cast, who, temper, place: 'castle', world, start: 'you', seed: seed++ }, t = new Talk(s, newMemory(), cast), at = `${cast.name}, ${who} (${temper}), wards ${wards}`
  const told = (talk) => { audit(talk, s); const { text, id } = talk.log.findLast((l) => l.who === 'them'); if (!text.toLowerCase().includes(book.where) || !KIND[book.kind].test(text) || !id.startsWith(`WHERE.book.${book.kind}.`)) unhinted.push(`${at}: ${book.kind} ${book.where}: ${text}`) }
  t.choose('where')
  const offered = t.choices().some((c) => c.id === 'room-book')
  if (offered !== (wards === 'shut')) unhinted.push(`${at}: ${offered ? 'asked' : 'cannot be asked'}`)
  if (!offered) continue
  t.choose('room-book')
  told(t)
  if (!LEADS.wards.who.includes(cast.person(who).role)) continue
  const raised = new Talk({ ...s, start: 'them', lead: 'wards', seed: seed++ }, newMemory(), cast)
  raised.choose('how')
  if (!raised.choices().some((c) => c.id === 'ask-books')) { if (!raised.over) unhinted.push(`${at}: cannot be asked where the books are`); continue }
  raised.choose('ask-books')
  told(raised)
}
check('everyone in a castle can say where a runebook she can get to is, until every ward is open', unhinted)

// A lead about the world is raised only while it is so.
for (const cast of casts) for (const who of cast.grown()) {
  const raised = (over, id) => leadsFor({ cast, who, temper: 'kind', place: 'street', hour: 'day', weather: 'clear', hurt: false, world: CLEAR.world, carry: [], mem: person(newMemory(), who), ...over }).includes(id)
  for (const hour of HOURS) if (raised({ hour }, 'fox') !== (cast.foxes[who] !== undefined && ['morning', 'day'].includes(hour))) leadless.push(`${cast.name}, ${who}: the fox, ${hour}`)
  for (const doors of ['none', 'hung']) if (raised({ world: { ...CLEAR.world, doors } }, 'doors')) leadless.push(`${cast.name}, ${who}: bare doors, when they are ${doors}`)
  if (raised({}, 'pumpkin')) leadless.push(`${cast.name}, ${who}: a carved pumpkin nobody carved`)
}
if (!casts.some((c) => c.grown().some((who) => c.foxes[who]))) leadless.push('no farmer has a fox')
check('nobody looks for a fox that is at the fence, a carved pumpkin that is not there, or a wreath where one hangs', leadless)

// A town with one thing on its mind does not have every neighbour in turn tell you of it.
const nagged = []
for (const cast of casts.filter((c) => c.kind === 'town')) for (let k = 0; k < 6; k++) {
  const mem = newMemory(), raised = []
  for (const who of cast.grown().slice(0, 6)) {
    const place = placesFor(cast, who).find((p) => p !== 'home'), s = { ...CLEAR, cast, who, place, seed: seed++ }
    const t = new Talk(s, mem, cast), fresh = leadsFor(t.ctx).filter((id) => !LEADS[id].friend && !raised.includes(id))
    const id = t.lead.id
    if (raised.includes(id) && fresh.length) nagged.push(`${cast.name}: ${cast.person(who).role} raises ${id} again`)
    raised.push(id)
  }
}
check('no neighbour repeats what another has raised while they have something of their own to say', nagged)

// A wreath given goes on their own door where there is room, and only then do they say so; the scene is asked while she still has it, to read its skin.
const hanging = []
for (const role of roles) for (const temper of tempers) for (const room of [true, false, undefined]) for (let k = 0; k < 2; k++) {
  const [cast, who] = someone(role), mem = newMemory()
  let hung = 0
  mem.carry = ['wreath', 'wreath']
  const s = { ...CLEAR, cast, who, temper, start: 'you', place: placesFor(cast, who).find((p) => p !== 'home'), world: { ...CLEAR.world, doors: cast.kind === 'town' ? 'bare' : 'none' }, seed: seed++, ...(room !== undefined && { hang: () => { hung++; if (mem.carry.length !== 2) hanging.push(`${role}: asked to hang it once it had left her`); return room } }) }
  const t = new Talk(s, mem, cast)
  t.choose('give')
  t.choose('give-wreath')
  const line = t.log.findLast((l) => l.who === 'them').text
  if (hung !== (room === undefined ? 0 : 1)) hanging.push(`${role}: asked to hang it ${hung} times`)
  if (/on my door/.test(line) !== (room === true)) hanging.push(`${role}, ${room ? 'hung' : 'not hung'}: ${line}`)
  if ((s.world.doors === 'hung') !== (room === true)) hanging.push(`${role}: the doors are ${s.world.doors} after`)
  audit(t, s)
}
check('a wreath they say is going on their door goes on it', hanging)

// Every topic, asked of everyone in every temper and world, until they have said all they know.
for (const role of roles) for (const temper of tempers) for (const over of WORLDS) for (const k of [...Object.keys(TOPICS), '@child', '@parent', '@trade']) {
  const [cast, who] = someone(role)
  const others = cast.grown().filter((x) => x !== who)
  const know = k === 'fox' ? Object.keys(cast.foxes).map((x) => `fox@${x}`)[0] : k === '@child' || k === '@parent' ? cast[k.slice(1)] && `@${cast[k.slice(1)]}` : k === '@trade' ? `@${others[seed % others.length]}` : k
  if (!know || know === `@${who}`) continue
  const world = worldIn(cast, over)
  const mem = newMemory()
  mem.knows = [know]
  for (let n = 0; n < 4; n++) {
    setRegard(mem, cast, who, temper, 1, n)
    const s = { ...CLEAR, cast, who, temper, start: 'you', place: placesFor(cast, who).find((p) => p !== 'home'), world, seed: seed++ }
    const t = new Talk(s, mem, cast)
    talks++
    // A parent whose child is missing raises it first, and has to be answered.
    while (!t.over && !t.choices().some((c) => c.id === 'about')) t.choose(t.choices().at(-1).id)
    if (t.over) continue
    const [menu, item] = k === '@child' && n % 2 ? ['where', `who-${cast.child}`] : ['about', `about-${know}`]
    t.choose(menu)
    if (t.choices().some((c) => c.id === item)) t.choose(item)
    else dead.push(`${role} cannot be asked ${item}: ${t.choices().map((c) => c.id)}`)
    audit(t, s)
  }
}

// Everything you can ask someone about their trade: asked again they answer otherwise, and the next person you ask doesn't say what you have just heard while they've anything else to say.
const again = [], echoed = []
for (const role of Object.keys(SMALL).filter((k) => having[k])) for (const temper of tempers) for (const f of SMALL[role]) for (let k = 0; k < 4; k++) {
  const [cast, who] = someone(role), mem = newMemory(), other = cast.grown().find((x) => x !== who), told = [], could = []
  for (const id of [who, who, other]) {
    const s = { ...CLEAR, cast, who: id, temper, start: 'you', place: placesFor(cast, id).find((p) => p !== 'home'), world: worldIn(cast, role === 'parent' ? { missing: false } : {}), seed: seed++ }, t = new Talk(s, mem, cast)
    if (t.over || (f.when && !f.when(t.ctx))) break
    t.role = role
    const from = t.log.length
    ways = []
    t.followUp(f)
    could.push(ways[0])
    audit(t, s, from)
    told.push(t.log.slice(from).find((l) => l.who === 'them'))
    if (id === who) mem.people[who].regard = 0
  }
  if (told.length > 1 && told[0].text === told[1].text) again.push(`SMALL.${role}.${f.id} (${temper}): ${told[0].text}`)
  const heard = told.slice(0, 2).map((l) => l.id)
  if (told.length === 3 && heard.includes(told[2].id) && could[2].some((id) => !heard.includes(id))) echoed.push(`SMALL.${role}.${f.id} (${temper}): ${told[2].text}`)
}
check('the same question to the same person gets another answer', again)
check('a neighbour does not say what another has just told you', echoed)

// What you've never asked someone is offered first; a question comes round again only when nothing else is left, or as the one kind word on offer.
const reasked = []
for (const role of Object.keys(SMALL).filter((k) => having[k] && k !== 'parent')) for (const temper of tempers) for (let k = 0; k < SMALL[role].length; k++) {
  const [cast, who] = someone(role, (c, id) => id !== c.parent), mem = newMemory(), done = SMALL[role].filter((_, i) => i !== k)
  person(mem, who).used.push(...done.map((f) => `SMALL.${role}.${f.id}.0`))
  const t = new Talk({ ...CLEAR, cast, who, temper, start: 'you', place: placesFor(cast, who).find((p) => p !== 'home'), seed: seed++ }, mem, cast), f = SMALL[role][k]
  if (f.when && !f.when(t.ctx)) continue
  const asks = t.choices().filter((c) => c.id.startsWith('ask-')), old = asks.filter((c) => done.some((d) => c.id === `ask-${d.id}`))
  if (old.length > 1 || (old.length && old[0].hint !== 'pleases')) reasked.push(`${role} ${temper}: ${asks.map((c) => c.text).join(' / ')}`)
}
check('questions you have not asked someone are offered first', reasked)

// Every errand between you and anyone it could be with, taken up, put off and got wrong.
const errands = []
for (const [id, e] of Object.entries(ERRANDS)) for (const role of id === 'childback' ? ['parent'] : roles) for (const temper of tempers) for (let k = 0; k < (id === 'childback' ? 24 : 8); k++) {
  const found = someone(role, (c) => c.kind === 'town' && (id !== 'childback' || c.child))
  if (found === null) continue
  const [cast, who] = found, other = casts[(casts.indexOf(cast) + 1) % towns.length], strangers = other.grown().map((g) => other.person(g)).filter((g) => g.name !== cast.person(who).name), them = strangers[k % strangers.length]
  const set = id === 'ghostword' ? GHOST_WORDS : MESSAGES, words = set[k % set.length], [name, town] = id === 'ghostword' ? ['Lady Ysolde', null] : [them.name, other.name]
  const more = id === 'childback' ? {} : { to: name, 'to.town': town, 'to.he': them.p.he, 'to.He': them.p.he === 'he' ? 'He' : 'She', bond: 'an old friend', from: name, 'from.town': town, 'from.he': them.p.he, 'from.He': them.p.he === 'he' ? 'He' : 'She', 'from.him': them.p.him, words: words[0] }
  const said = [], mem = newMemory()
  const s = { ...CLEAR, cast, who, temper, start: k % 2 ? 'you' : 'them', place: 'street', seed: seed++, errand: { id, key: `test:${k}`, more, names: [name, town], ...(e.replies ? {} : { words: words.map((w, i) => [w, i === 0]) }) }, did: (what) => said.push(what) }
  const talk = new Talk(s, mem, cast)
  talks++
  // Brought up by them at once, or by you on the open floor.
  while (!talk.over && !said.includes(`${id}.say`)) talk.choose((talk.choices().find((c) => c.id === 'errand') ?? talk.choices()[0]).id)
  if (!said.includes(`${id}.say`)) { if (talk.over !== 'walked' && talk.over !== 'left') errands.push(`${id}: ${role} ${temper} never came to it: ${talk.over}`); continue }
  const all = talk.choices()
  for (const c of all) if (c.text.length > BUTTON) wide.push(`${id}.${c.id} (${c.text.length}): ${c.text}`)
  if (all.length < 3) errands.push(`${id}: only ${all.length} replies for ${role} ${temper}`)
  talk.choose(all[k % all.length].id)
  audit(talk, s)
  if (id === 'askword' && !said.includes('askword.yes') && !talk.over) {
    const late = talk.choices().find((c) => c.id === 'errand')
    if (late) { talk.choose('errand'); audit(talk, s) }
    if (late && !said.includes('askword.yes')) errands.push('a message put off cannot be taken after all')
  }
}
check('every errand can be taken up, done and thanked for', errands)

// A shop with your hands and pack full, and a town that has no smith to have carved the pumpkin.
for (const role of Object.keys(WARES)) for (let k = 0; k < 12; k++) {
  const [cast, who] = someone(role), mem = newMemory()
  const t = new Talk({ ...CLEAR, who, start: 'you', place: 'work', seed: seed++ }, mem, cast, Object.assign(new Pocket(mem), { trade: () => 'full' }))
  for (const c of ['shop', `buy-${WARES[role][0].id}`, 'take']) t.choose(c)
  audit(t, { ...CLEAR, cast, who })
}
for (const cast of casts) if (cast.kind === 'town' && cast.byRole.farmer && !cast.byRole.smith) for (const temper of tempers) for (let k = 0; k < 12; k++) play({ ...CLEAR, cast, who: cast.byRole.farmer, temper, start: 'them', place: 'street', lead: 'pumpkin', seed: seed++ }, newMemory(), rand)

// What is only told to a friend, asked for by someone who isn't one.
for (const role of ['herb', 'potion', 'healer']) for (const temper of tempers) for (let k = 0; k < 6; k++) {
  const [cast, who] = someone(role), mem = newMemory()
  setRegard(mem, cast, who, temper, 0, seed)
  mem.knows.push('mushrooms')
  const s = { ...CLEAR, cast, who, temper, start: 'you', place: 'work', seed: seed++ }, t = new Talk(s, mem, cast)
  for (const c of ['about', 'about-mushrooms']) t.choose(c)
  audit(t, s)
}

// You walk up to two people you were listening to.
for (const role of roles) for (const temper of tempers) for (const overheard of ['you', 'other']) for (let k = 0; k < 4; k++) {
  const [cast, who] = someone(role)
  play({ ...CLEAR, cast, who, temper, start: 'you', place: placesFor(cast, who)[0], overheard, seed: seed++ }, newMemory(), rand)
}

for (const role of Object.keys(WARES)) for (const temper of tempers) for (let regard = REGARD.min; regard <= 0; regard++) for (const start of ['them', 'you']) {
  const [cast, who] = someone(role)
  const mem = newMemory()
  mem.coins = 500
  mem.carry = ['bogiron', 'bogiron', 'bogiron', 'firestone']
  setRegard(mem, cast, who, temper, regard, seed)
  const t = new Talk({ ...CLEAR, who, temper, start, place: 'work', seed: seed++ }, mem, cast)
  while (!t.over && !t.choices().some((c) => c.id === 'shop')) t.choose(t.choices().at(-1).id)
  if (t.over) { unsold.push(`${role} ${temper} at ${regard} would not serve you: ${t.over}`); continue }
  t.choose('shop')
  if (t.choices().some((c) => /coin/.test(c.text))) unsold.push(`${role} puts a price on a choice`)
  t.choose(`buy-${WARES[role][0].id}`)
  t.choose('take')
  if (mem.coins === 500) unsold.push(`${role} ${temper} at ${regard} took no coins: ${t.log.at(-1).text}`)
}
check('a shopkeeper in their shop sells to anyone, however they are hated', unsold)
{
  const flint = [], [cast, who] = someone('smith'), pack = stubPack({ coin: 20 })
  pack.carried = () => []
  const mem = newMemory(), t = new Talk({ ...CLEAR, who, start: 'you', place: 'work', seed: seed++ }, mem, cast, new PackBag(pack))
  for (const c of ['shop', 'buy-flint', 'take']) t.choose(c)
  if (pack.count('flint') !== 1 || pack.count('coin') !== 5) flint.push(`20 coins became ${JSON.stringify(pack.n)}: ${t.log.at(-1).text}`)
  check('a blacksmith sells a flint and steel for 15 coins', flint)
}

{
  // What nobody takes from her hand (drop-dial.js dropNeedsHold) can be given in a talk; the castle key has no one to go to.
  const bad = [], [cast, who] = someone('farmer')
  for (const kind of ['sword', 'shield', 'pickaxe', 'knife', 'flint', 'flare-charges', 'bow', 'flaregun']) {
    // The bow and the gun are outside the pack's counted kinds (main.js PACKABLE), and go by drop.
    const loose = ['bow', 'flaregun'].includes(kind) ? [kind] : [], pack = stubPack(loose.length > 0 ? {} : { [kind]: 1 }), id = itemOf(kind)
    const left = () => loose.length + (pack.n[kind] ?? 0)
    pack.carried = () => (left() > 0 ? [{ kind, n: left() }] : [])
    pack.drop = (k) => { loose.splice(loose.indexOf(k), 1) }
    const mem = newMemory(), t = new Talk({ ...CLEAR, who, start: 'you', place: 'work', seed: 1 }, mem, cast, new PackBag(pack))
    if (!t.choices().some((c) => c.id === 'give')) { bad.push(`${kind}: no way to offer it`); continue }
    t.choose('give')
    t.choose(`give-${id}`)
    if (left() !== 0 || !(mem.people[who].regard > 0)) bad.push(`${kind}: she has ${left()}, regard ${mem.people[who].regard}`)
  }
  check('a sword, a bow, the gun and the rest she must mean to part with are given in a talk', bad)
}

// Compliments and gifts add up, with no limit but the top of the scale.
const kindness = []
for (const role of roles) for (const temper of tempers) {
  const [cast, who] = someone(role)
  const mem = newMemory()
  const place = placesFor(cast, who)[0]
  mem.carry = ['fish', 'fish', 'fish']
  const t = new Talk({ ...CLEAR, who, temper, start: 'you', place, seed: seed++ }, mem, cast)
  for (let k = 0; k < 3; k++) { t.choose('give'); t.choose('give-fish') }
  if (mem.people[who].regard !== 3) kindness.push(`${role} ${temper}: three gifts in one talk left regard at ${mem.people[who].regard}`)
  mem.people[who].regard = 0
  for (let k = 0; k < 3; k++) {
    const talk = new Talk({ ...CLEAR, who, temper, start: 'you', place, seed: seed++ }, mem, cast)
    const nice = talk.choices().find((c) => c.hint === 'pleases')
    if (nice) talk.choose(nice.id)
  }
  if (mem.people[who].regard !== 3) kindness.push(`${role} ${temper}: a kind word in each of three talks left regard at ${mem.people[who].regard}`)
}
check('every gift and every compliment counts, and everyone can be paid one', kindness)

// The scenarios on the page, in every town or castle that can hold them.
for (const base of SCENARIOS) {
  const fit = casts.filter((c) => fitsCast(base, c))
  if (!fit.length) dead.push(`scenario ${base.id}: no town or castle has everyone in it`)
  for (const cast of fit) for (let k = 0; k < 6; k++) {
    const sc = { ...setIn(base, cast), cast }, mem = setUp(sc, k, cast), { temper } = cast.person(sc.who)
    if (!placesFor(cast, sc.who).includes(sc.place)) dead.push(`scenario ${sc.id}: ${sc.who} is never at ${sc.place}`)
    if (sc.lead && !leadsFor({ ...sc, from: cast.places.square ?? cast.places.castle, more: {}, temper, mem: person(mem, sc.who) }).includes(sc.lead)) dead.push(`scenario ${sc.id}: its lead ${sc.lead} is not one ${sc.who} could raise there`)
    const o = sc.chatter && overhear({ a: sc.chatter[0], b: sc.chatter[1], subject: sc.chatter[2] === 'you' ? 'you' : null, world: sc.world, seed: k }, mem, cast), overheard = o?.about
    for (const l of o?.lines ?? []) hear(l, mem, cast)
    play({ ...sc, overheard, seed: k + 1 }, mem, rand)
  }
}

// People talking to each other: every pair in every town and castle, on every subject they could be on.
const tales = [...new Set([...[...Object.values(LEADS), ...Object.values(ERRANDS), CAUGHT, GRUDGE].flatMap((l) => [...(l.replies ?? []), ...Object.values(l.follow ?? {}), l]), ...Object.values(SMALL).flat(), ...Object.values(TOPICS)].flatMap((r) => [r.gossip, r.praise]).filter(Boolean)), 'gave', 'hung', 'sorry', 'rude']
check('everything you can do to someone is a tale neighbours have the words for', tales.filter((t) => {
  const [deed, about] = t.split('/')
  return (TALES[deed] === undefined && DID[deed] === undefined) || (about !== undefined && broken(['about', `>${about}`]) !== null)
}))
const ROLES = new Set(Object.values(casts).flatMap((c) => Object.values(c.people).map((p) => called(p.role))))
const gossiped = new Set(), slow = [], strangers = []
const packs = Object.fromEntries(['gossip-man', 'gossip-woman'].map((p) => [p, JSON.parse(readFileSync(resolve(root, `public/sounds/voice/${p}.json`), 'utf8')).lines]))
/** Seconds `who` takes over `said`, at the slowest anyone speaks. */
const runs = (who, said) => {
  const pick = gossipPick({ pack: who.child ? 'girl' : who.p.he === 'he' ? 'man' : 'woman', rate: 1 - VOICE.rate, tilt: 0 }, said)
  return (said.flat().reduce((s, k) => s + packs[pick.pack][k][2] - JOIN.lapS, 0) + (said.length - 1) * (JOIN.gapS + JOIN.lapS)) / pick.rate
}
for (const cast of casts) {
  const ids = cast.grown(), mem = newMemory()
  for (const id of ids) for (const g of insultsFor(cast, id, cast.person(id).temper)) person(mem, id).grudges.push({ text: g.grudge, tale: g.gossip ?? 'rude' })
  for (const id of ids) person(mem, id).deeds.push(...tales.filter((t) => (t !== 'opened' || cast.kind === 'castle') && (!/weeone|brought/.test(t) || cast.child !== null)).map((tale) => ({ tale })))
  for (const a of ids) for (const b of ids) if (a !== b) for (const over of WORLDS) {
    const world = worldIn(cast, over)
    for (const subject of subjectsFor(a, b, world, mem, cast)) {
      const o = overhear({ a, b, subject, world, seed: seed++ }, mem, cast)
      let free = 0
      o.lines.forEach((l, i) => {
        const turnS = TOWNSFOLK.talk.turnS, due = 0.2 + Math.floor(i / 2) * (turnS[0] + turnS[1]) + (i % 2) * turnS[0], at = Math.max(due, free), who = cast.person(l.who), tokens = l.said.map((s) => s.join(' ')).join('/')
        free = at + runs(who, l.said) + TALK.breathS
        if (at - due > 3 || free > TOWNSFOLK.talk.s[0]) slow.push(`${subject}: ${(at - due).toFixed(1)} s late, done at ${free.toFixed(1)}: ${l.text}`)
        gossiped.add(tokens)
        const here = new Set(Object.values(cast.people).map((p) => called(p.role))), other = called(cast.person(l.who === a ? b : a).role)
        for (const k of l.said.flat().map((x) => x.replace('>', ''))) if (ROLES.has(k) && (!here.has(k) || k === other || k === called(who.role))) strangers.push(`${who.role} to ${other} in ${cast.name}: ${l.text}`)
      })
      audit({ log: o.lines.map((l) => ({ ...l, who: 'chat' })) }, { cast, who: a, world })
      for (const l of o.lines) hear(l, mem, cast)
      for (const l of o.lines) if (l.text.includes(cast.person(l.who).name)) wrong.push(`${l.who} names themselves: ${l.text}`)
    }
  }
}

check('neighbours speak only of who is there, and call neither of the two by role', strangers)
check('a talk between neighbours is over before they part, and no turn waits long', slow)
// {x} is anybody, and a tale may come with what it was about.
const turnsOf = (v, path) => (typeof v === 'string' ? [[path, v]] : Array.isArray(v) || v?.say === undefined ? Object.entries(v).flatMap(([k, x]) => turnsOf(x, `${path}.${k}`)) : [[path, v.say]])
const turnsIn = Object.entries(SUBJECTS).flatMap(([id, s]) => ['open', 'answer', 'more', 'last', 'ask', 'rival'].filter((k) => s[k]).flatMap((k) => turnsOf(s[k], `${id}.${k}`)))
const heardTurns = [...gossiped]
check('every turn of gossip can be reached', [...turnsIn, ...Object.entries(TALES)].filter(([, t]) => {
  const re = new RegExp(`(^|/)${t.replace(/\{tale\}/g, 'stranger [^/]+').replace(/\{\w+\}/g, '\\w+')}(/|$)`)
  return !heardTurns.some((h) => re.test(h))
}).map(([p, t]) => `${p}: ${t}`))
check('every line fits the headset caption', long)
check('every line has a recorded clip that fits it, or is silent on purpose', mute)
{
  // What each clip would say over a line it clashes with, by temper.
  const clash = [], want = (id, temper, moment) => { const got = clipFor(id, 'x', temper); if (got !== moment) clash.push(`${id}, ${temper}: ${got}`) }
  for (const temper of tempers) {
    for (const [id, l] of Object.entries(LEADS)) for (const r of l.replies ?? []) if (r.say.endsWith('?') && r.good && !['missing.when', 'fox.heard', 'tree.which', 'strider.dontknow', 'dragon.you'].includes(`${id}.${r.id}`)) want(`${id}.${r.id}.good.0`, temper, 'say.easy')
    for (const [role, list] of Object.entries(SMALL)) for (const f of list) if (f.good) { const got = clipFor(`SMALL.${role}.${f.id}.good.0`, 'x', temper); if ((got === 'say.easy') !== (f.ask.endsWith('?') || f.id === 'story')) clash.push(`SMALL.${role}.${f.id}, ${temper}: ${got}`) }
    want('WHERE.shut.any.0', temper, 'say.easy')
  }
  for (const temper of ['shy', 'kind']) for (const [id, moment] of [['GREET.cold.0', 'say.greet.cold.soft'], ['BYE.cold.0', 'say.bye.cold.soft'], ['trespass.say.0', 'say.trespass.soft'], ['visitor.say.0', 'say.visitor.soft'], ['grudge.say.0', 'say.grudge.soft'], ['SHUT.0', 'say.shut.soft']]) want(id, temper, moment)
  check('an answer sounds like an answer, and the shy and the kind never sound stern', clash)
}
check('every clip of the dialogue book is used by some line', Object.keys(clips).filter((m) => /^say\./.test(m) && !voiced.has(m)))
check('nothing is ever said to you in the only way it could be', [...single])
check('no talk is left with nothing to choose', dead)
check('no talk goes round for ever', stuck)
check(`every choice is at most ${BUTTON} characters`, wide)
check('choices are few and never the same twice', crowded)
check('every choice pressed on the panel does something', unheard)
check('slots are filled, and nobody speaks of themselves by name', wrong)
check('nobody says a thing that is not so today', untrue)
for (const how of ['bye', 'left', 'walked', 'thrown', 'shut', 'avoid']) if (!ends[how]) lies.push(how)
check('every way a talk can end happens', lies)

// A line nothing can reach is a line nobody vetted by playing.
const said = [...seen.values()]
const book = strings.filter(([p]) => /\.\d+(\.say)?$/.test(p) && !/slots|SORRY|WARES/.test(p))
const unsaid = book.filter(([, t]) => { const re = new RegExp(`^${t.split(/\{[^}]+\}/).map((x) => x.replace(/[.*+?^$()|[\]\\]/g, '\\$&')).join('.+')}$`); return !said.some((s) => re.test(s)) })
check('every line in the book can be reached', unsaid.map(([p, t]) => `${p}: ${t}`))
check('a seed is never negative, so it can index a list', Array.from({ length: 200 }, (_, k) => seedOf('t0:1', k)).filter((s) => !(Number.isInteger(s) && s >= 0)))
console.log(`     ${talks} talks, ${lines} lines, all ${book.length - unsaid.length} of ${book.length} in the book; ends ${JSON.stringify(ends)}`)
process.exit(failed ? 1 : 0)
