// Yule checks (design/50-christmas.md): the townsfolk's talk at each stage, the door wreaths and the tree's helpers.
import { readFileSync } from 'node:fs'
import { SEED } from '../src/v2/config.js'
import { planShipped } from './lib/island.mjs'
import { villageMinds } from '../src/v2/talk/mind.js'
import { TalkWorld } from '../src/v2/talk/world.js'
import { Rapport } from '../src/v2/talk/rapport.js'
import { QuestLog, questsFor, hideouts } from '../src/v2/talk/quests.js'
import { Conversation } from '../src/v2/talk/speak.js'
import { fits } from '../src/v2/talk/caption.js'
import { LinePicker } from '../src/v2/talk/lines.js'
import { HUMAN } from '../tools/voice/atoms.js'
import { stubPack } from './lib/stub-pack.mjs'
import { ADVICE, DRESS, REMARKS, STAGES, yuleState, treeStage, stagesNow, stageFor, knows, noIdea, remark, admiration, wreathGoal, baubleDeal } from '../src/v2/talk/yule.js'
import { BOUGHS_PER_WREATH, VARIANTS, WREATH, canMake, doorFor, hangPlace, parseWreathId, variantFor, wreathData, wreathId } from '../src/v2/wreaths-door.js'
import { Christmas } from '../src/v2/christmas.js'
import { ITEMS, itemSlot } from '../src/v2/items.js'
import { HELP, chooseHelpers, helpersNeeded, placeAt } from '../src/v2/town-help.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}
const throws = (fn) => { try { fn(); return false } catch { return true } }

const { world: { townPlan: { towns } } } = await planShipped({ apply: false })

const world = new TalkWorld(SEED, towns)
// Stand-in hideouts: a cave mouth 300 m off each town but the last, which has none, and a castle by the first.
const fakeCaves = towns.slice(0, -1).map((t, i) => ({ system: i, mouth: i, x: t.x + 300 * Math.sin(i * 2.4), z: t.z - 300 * Math.cos(i * 2.4) }))
const fakeKeeps = [{ site: 'k0', x: towns[0].x + 200, z: towns[0].z }]
world.seatHideouts(hideouts(towns, fakeCaves, fakeKeeps))
const EPOCH = 7
const quests = questsFor(world, EPOCH)

// -- state -------------------------------------------------------------------------------------------------
const base = { townTree: false, wreaths: 0, doors: 9, hasDeer: false, hasSleigh: false, hasFelled: false, hung: 0, baubles: 0, candles: 0, gems: 0 }
check(throws(() => yuleState({ ...base, hung: -1 })) && throws(() => yuleState({ ...base, townTree: 1 })) && throws(() => yuleState({ ...base, gems: undefined })), 'state: a missing, mistyped or negative field throws')
check(wreathGoal(0) === 1 && wreathGoal(9) === 3 && wreathGoal(10) === 4, 'state: a town is asked for a third of its doors in wreaths, at least one')
const STAGE_STATES = {
  deer: base,
  sleigh: { ...base, hasDeer: true },
  fell: { ...base, hasDeer: true, hasSleigh: true },
  haul: { ...base, hasDeer: true, hasSleigh: true, hasFelled: true },
  ornaments: { ...base, townTree: true, hung: 9, baubles: 3, candles: 3, gems: 3 },
  baubles: { ...base, townTree: true, hung: 12, baubles: 1, candles: 5, gems: 6 },
  candles: { ...base, townTree: true, hung: 12, baubles: 6, candles: 0, gems: 6 },
  gems: { ...base, townTree: true, hung: 14, baubles: 5, candles: 5, gems: 4 },
  merry: { ...base, townTree: true, hung: 15, baubles: 5, candles: 5, gems: 5 },
}
for (const [stage, st] of Object.entries(STAGE_STATES)) check(treeStage(st) === stage, `stage: ${stage} is the tree stage of ${JSON.stringify(st)}`)
check(treeStage({ ...base, townTree: true, hung: 10, baubles: 2, candles: 2, gems: 6 }) === 'baubles', 'stage: a tree short of two kinds asks for the scarcer, baubles first on a tie')
check(stagesNow(base)[0] === 'wreaths' && stagesNow({ ...base, wreaths: 3 })[0] === 'deer', 'stage: wreaths come first while doors lack them, and drop out once the goal is met')

// -- every line fits and is voiced --------------------------------------------------------------------------
const table = JSON.parse(readFileSync(new URL('../public/sounds/voice/moments.json', import.meta.url), 'utf8'))
const moments = Object.keys(table.human)
const all = []
const REGISTERS = ['warm', 'curt', 'leaf']
for (const stage of STAGES) {
  const { need, clues } = ADVICE[stage]
  for (const k of REGISTERS) for (const t of need[k]) all.push([`${stage}.need.${k}`, t])
  for (const c of clues) for (const k of REGISTERS) for (const t of c[k]) all.push([`${stage}.${c.gives}.${k}`, t])
  check(need.warm.length >= 4 && need.curt.length >= 2 && need.leaf.length >= 2 && clues.every((c) => REGISTERS.every((k) => c[k].length >= 2)), `lines: ${stage}'s wish and each clue have several wordings`)
}
for (const [k, set] of Object.entries(REMARKS)) {
  for (const t of set.lines) all.push([`remark.${k}`, t.replace('{gem}', 'sapphire').replace('{thing}', 'candles')])
  check(set.lines.length >= 3, `lines: remark ${k} has at least three wordings`)
  check(moments.includes(set.moment), `lines: remark ${k} voices moment ${set.moment}`)
}
const tooLong = all.filter(([, t]) => !fits(t))
check(tooLong.length === 0, `lines: all ${all.length} fit the caption`, tooLong.slice(0, 2).map(([k, t]) => `${k}: ${t}`).join(' | '))
check(all.every(([, t]) => !/\u2014/.test(t)), 'lines: no em dashes')
check(new Set(all.map(([, t]) => t)).size === all.length, 'lines: no wording is used twice')

// -- the talk, through the real Conversation ----------------------------------------------------------------
const mindsAll = world.towns.flatMap((t) => t.minds)
const leaf = villageMinds(12345, 6, [0, 1, 2, 3, 4, 0])
const ctxFor = (yule, rapport = new Rapport(), more = {}) => ({ world, rapport, quests, log: new QuestLog(), epoch: 7, from: { x: 0, z: 0 }, hour: 12, known: new Set(), pack: stubPack(), wants: null, inWorkshop: false, inShop: false, armed: false, wronged: false, yule, witness: null, trip: null, ...more })
const needOf = (stage) => REGISTERS.flatMap((k) => ADVICE[stage].need[k])
const clueOf = (stage, n) => REGISTERS.flatMap((k) => ADVICE[stage].clues[n][k])
// The engine may lead a line with a word or two (words.js dress); the advice stays whole inside it.
const has = (lines, text) => lines.some((l) => text.includes(l))
const talk = (mind, st, rapport, salt = 0) => new Conversation(mind, ctxFor(st, rapport), salt).say('talk:yule')
const owners = new Map()
for (const [stage, st] of Object.entries({ wreaths: base, ...STAGE_STATES })) {
  const st2 = stage === 'wreaths' ? base : st
  const speakers = mindsAll.filter((m) => stageFor(m, st2) === stage && knows(m, stage))
  check(speakers.length > 0, `reach: ${stage} is known by someone (${speakers.length} of ${mindsAll.length})`)
  const said = new Set()
  for (const m of speakers.slice(0, 60)) {
    const line = talk(m, st2, new Rapport())
    said.add(line.text)
    if (!fits(line.text)) { check(false, `reach: ${stage} line ${m.id} fits once dressed`, line.text); break }
    if (!has(needOf(stage), line.text)) { check(false, `reach: ${stage} speaker ${m.id}, first asked, says only the wish`, line.text); break }
  }
  const lines = new Set([...said].map((t) => needOf(stage).find((l) => t.includes(l))))
  check(lines.size >= 2, `reach: ${stage}'s wish has variety across speakers`, `${lines.size}`)
  owners.set(stage, [...lines])
}
for (const [a, sa] of owners) for (const [b, sb] of owners) if (a < b) check(!sa.some((t) => sb.includes(t)), `reach: ${a} and ${b} wish for different things`)

// Asked on, one who knows the step gives its clues one at a time and in order, then says them again; one who does not says so, and names somebody of their own town who does.
for (const stage of STAGES.filter((x) => x !== 'merry')) {
  const st = stage === 'wreaths' ? base : { ...STAGE_STATES[stage], wreaths: 3 }, clues = ADVICE[stage].clues
  const m = mindsAll.find((x) => stageFor(x, st) === stage && knows(x, stage)), rap = new Rapport()
  const asks = Array.from({ length: clues.length + 2 }, () => talk(m, st, rap))
  check(has(needOf(stage), asks[0].text) && clues.every((_, n) => has(clueOf(stage, n), asks[n + 1].text)) && has(clueOf(stage, 0), asks.at(-1).text), `asked on: ${stage} is told a clue at a time, in order`, asks.map((l) => l.text).join(' | '))
  check(asks[0].moment === 'needs.yes' && asks.slice(1, -1).every((l) => l.moment === 'answer.muse') && asks.at(-1).moment === 'answer.again', `asked on: ${stage} is voiced as a wish, then a thought, then "like I said"`)
  const lost = mindsAll.filter((x) => !stagesNow(st).some((s) => knows(x, s))).slice(0, 40)
  let named = 0, wrong = null
  for (const x of lost) {
    const r2 = new Rapport()
    talk(x, st, r2)
    const line = talk(x, st, r2), first = stagesNow(st)[0]
    if (!has(REGISTERS.flatMap((k) => noIdea(k === 'leaf' ? leaf[0] : x, k === 'curt' ? 'curt' : 'plain').list), line.text) || line.moment !== 'answer.unknown') wrong = line.text
    if (line.about.length === 0) continue
    named++
    const to = world.person(line.about[0].id)
    if (to.town !== x.town || to.id === x.id || !knows(to, first) || !line.text.includes(to.name)) wrong = line.text
  }
  check(wrong === null, `asked on: one who cannot help with ${stage} says so, and sends her to a neighbour who can`, wrong ?? `${lost.length} such, ${named} name someone`)
}
const brought = new Conversation(mindsAll[0], ctxFor(base), 0)
check([0, 1, 2].every(() => has(STAGES.flatMap(needOf), brought.yule(false).text)), 'one who brings Yule up unasked only ever wishes')
const chip = (c) => c.menu().find((x) => x.topic === 'talk:yule').label
check(chip(new Conversation(mindsAll[0], ctxFor(base), 0)) === 'Is the town ready for Yule?' && chip(brought) === 'How can I help with Yule?', 'told of the wish, she may ask how to help')
check(mindsAll.filter((m) => knows(m, 'deer')).length < mindsAll.length * 0.8 && mindsAll.filter((m) => knows(m, 'deer')).length > 0, 'reach: different people know different steps')

// A standing tree is never asked for again, and no town advice names a step already done.
const NEEDS_TREE = /red-nosed|sleigh|chop|fell |haul|hitch|yeti/i
const lateLines = []
for (const stage of ['ornaments', 'candles', 'merry']) for (const m of mindsAll.slice(0, 120)) lateLines.push(talk(m, STAGE_STATES[stage], new Rapport()).text)
check(lateLines.every((t) => !NEEDS_TREE.test(t)), 'no line asks for a deer, sleigh or felling once a tree stands', lateLines.find((t) => NEEDS_TREE.test(t)) ?? '')
const earlyLines = []
for (const stage of ['deer', 'sleigh', 'fell', 'haul']) for (const m of mindsAll.slice(0, 120)) earlyLines.push(talk(m, STAGE_STATES[stage], new Rapport()).text)
check(earlyLines.every((t) => !/baubles?|candles?|gems/i.test(t) || /wreath/i.test(t)), 'no line asks for ornaments while the town has no tree')

// The chip and the lead follow the Yule state, whatever the date.
const sample = mindsAll[0]
const off = new Conversation(sample, ctxFor(null), 0)
check(off.yule() === null && !off.menu().some((c) => c.topic === 'talk:yule'), 'with no Yule state: no Yule lead and no Yule chip')
const on = new Conversation(sample, ctxFor(base), 0)
check(on.yule() !== null && on.menu().some((c) => c.topic === 'talk:yule'), 'with a Yule state: a Yule lead and a Yule chip')
check(throws(() => new Conversation(sample, ctxFor({ ...base, hung: -2 }), 0)), 'a malformed ctx.yule throws')

// One answer a line: a wish holds none of its stage's answers, and a clue only its own and those told before it.
const ANSWERS = {
  wreaths: { boughs: /bough|pine|twig/i, knife: /knife|sharp/i, three: /three/i },
  deer: { nose: /red.nose|nose|\bdeer\b/i, rare: /\bten\b|rare|many deer/i, carrot: /carrot/i, later: /sleigh|sled|yeti|snow-giant/i },
  sleigh: { sleigh: /sleigh|\bsled/i, yeti: /yeti|snow-giant/i, shiny: /shiny|sparkle|\bgem/i, later: /chop|sword|small pine/i },
  fell: { small: /small|little|not much taller/i, turns: /turns|looks|look at|knows|point/i, chop: /chop|sword|axe|blade/i, later: /\bthree\b|lift/i },
  haul: { load: /sleigh|\bsled/i, raise: /three|lift|raise|many hands/i, later: /gem|candle|bauble/i },
  ornaments: { gems: /\bgem|shiny stone/i, candles: /candle|fire-stick/i, baubles: /bauble/i, later: /leafkin|wax|hive|cave/i },
  baubles: { leafkin: /leafkin/i, trade: /\bgem|trade/i, shrink: /ink cap/i },
  candles: { wax: /wax|hive|bee/i, smoke: /smoke|torch/i, knock: /knock|bonk/i, pot: /\bpot\b/i },
  gems: { caves: /cave/i, pickaxe: /pick/i },
  merry: {},
}
for (const stage of STAGES) {
  const { need, clues } = ADVICE[stage], re = ANSWERS[stage], order = clues.map((c) => c.gives)
  check(JSON.stringify(order) === JSON.stringify(Object.keys(re).filter((k) => k !== 'later')), `one answer a line: ${stage} has its clues in order`)
  const early = [], silent = []
  // Leafkin name themselves in every line, so theirs are not held to it.
  for (const k of ['warm', 'curt']) {
    for (const t of need[k]) for (const [key, x] of Object.entries(re)) if (x.test(t)) early.push(`${key}: ${t}`)
    clues.forEach((c, n) => {
      for (const t of c[k]) for (const [key, x] of Object.entries(re)) if (x.test(t) && !order.slice(0, n + 1).includes(key)) early.push(`${key}: ${t}`)
    })
  }
  for (const c of clues) for (const t of c.warm) if (!re[c.gives].test(t)) silent.push(`${c.gives}: ${t}`)
  check(early.length === 0, `one answer a line: ${stage} never gives the next one away`, early.join(' | '))
  check(silent.length === 0, `one answer a line: ${stage}'s clues each give theirs`, silent.join(' | '))
}

// The recorded words behind a line: a wish must sound like one, never like a local content with their town.
const picker = new LinePicker(table, 1)
const heardWith = (m, line) => new Set(Array.from({ length: 40 }, (_, i) => picker.pick(m, line.moment, { now: i * 100, force: true, only: line.only })?.line.split('.')[0]))
const WISHFUL = ['now-you-ask', 'one-thing', 'use-a-hand']
const wishes = mindsAll.slice(0, 60).map((m) => [m, talk(m, STAGE_STATES.deer, new Rapport())])
check(wishes.every(([m, l]) => [...heardWith(m, l)].every((id) => WISHFUL.includes(id))), 'voice: "the square wants a tree" is said wanting help', [...new Set(wishes.flatMap(([m, l]) => [...heardWith(m, l)]))].map((id) => HUMAN.find((h) => h.id === id)?.text ?? id).join(' / '))
check(Object.values(REMARKS).every((x) => x.only === undefined || x.only.every((id) => table.human[x.moment].some((l) => l.startsWith(`${id}.`)))), 'voice: every clip a remark is held to is recorded for its moment')

// Never the same wording twice running from one person, over many asks.
let repeats = 0
for (const m of mindsAll.slice(0, 40)) {
  const r = new Rapport()
  let last = null
  for (let n = 0; n < 8; n++) {
    const text = talk(m, STAGE_STATES.deer, r, n).text
    if (text === last) repeats++
    last = text
  }
}
check(repeats === 0, 'the same person never words the same advice twice running', `${repeats} repeats`)

// Leafkin speak pidgin: no "I", short, and about the stage.
const leafLines = leaf.map((m) => talk(m, STAGE_STATES.ornaments, new Rapport()).text)
check(leafLines.every((t) => has(needOf('ornaments').concat(needOf('wreaths')), t)) && leafLines.every((t) => !/\bI\b/.test(t)), 'leafkin speak pidgin about the stage, without "I"')
const offers = [0, 0.4, 0.8].map((r) => remark('baubleOffer', r, { gem: 'ruby' }).text)
check(offers.every((t) => /ruby/.test(t) && /bauble/i.test(t) && !/\bI\b/.test(t)) && new Set(offers).size === 3, 'a leafkin offers a bauble for a named gem, three ways')
const deal = baubleDeal('ruby')
check(deal.id === 'bauble:ruby' && deal.take.ruby === 1 && deal.give.bauble === 1, 'the bauble deal is a gem for a bauble')
check(throws(() => remark('baubleOffer', 0.1)) && throws(() => remark('nope', 0.1)), 'a remark with a missing slot or an unknown kind throws')

// A leafkin trades a bauble for a gem, Yule state or none (none in the village, where no Christmas world is built), and the pack ends up holding it.
const peck = leaf[0]
const gemPack = () => stubPack({ ruby: 1 })
const townDeals = new Conversation(peck, ctxFor(base, new Rapport(), { pack: gemPack() }), 0)
const outDeals = new Conversation(peck, ctxFor(null, new Rapport(), { pack: gemPack() }), 0)
check([townDeals, outDeals].every((c) => c.menu().some((m) => m.topic === 'trade:take:bauble:ruby')), 'a leafkin offers a bauble for a ruby, in the village too')
const bag = gemPack()
const done = new Conversation(peck, ctxFor(base, new Rapport(), { pack: bag }), 0)
done.say('trade:offer')
done.say('trade:take:bauble:ruby')
check(bag.count('ruby') === 0 && bag.count('bauble') === 1, 'taking the deal swaps her ruby for a bauble')

// Remarks.
const adm = (hung, baubles, candles, gems) => { const a = admiration({ hung, baubles, candles, gems }); return a.kind + (a.vars.thing ? `:${a.vars.thing}` : '') }
check(adm(0, 0, 0, 0) === 'bare' && adm(DRESS.bare - 1, 3, 3, 3) === 'bare' && adm(9, 9, 0, 0) === 'bare', 'admiration: under ten hung, it is glad of the tree but finds it bare')
check(adm(10, 10, 0, 0) === 'wants:candles' && adm(12, 4, 4, 4) === 'wants:baubles' && adm(13, 5, 5, 3) === 'wants:gems' && adm(11, 6, 1, 4) === 'wants:candles', 'admiration: ten or more, it praises the tree and asks for the kind it is shortest of')
check(adm(15, 5, 5, 5) === 'grand' && adm(30, 9, 8, 13) === 'grand', 'admiration: five of every kind, it marvels')
check(remark('wants', 0.1, { thing: 'baubles' }).text.includes('baubles') && throws(() => remark('wants', 0.1)), 'the wants remark names the thing, and needs one')
check(new Set(REMARKS.haul.lines.map((l, i) => remark('haul', (i + 0.5) / REMARKS.haul.lines.length).text)).size === REMARKS.haul.lines.length, 'a felled tree seen hauled has all its wordings reachable')
check(REMARKS.haul.lines.every((l) => /help|hand|take|corner|coming|let me/i.test(l)), 'everyone seeing a hauled tree marvels and offers to help')

// -- wreaths ---------------------------------------------------------------------------------------------------
check(wreathId(3, 12) === 'w:3.12' && parseWreathId('w:3.12').join() === '3,12' && throws(() => parseWreathId('x:3.12')), 'wreath id is w:<town>.<door>')
check(BOUGHS_PER_WREATH === 3 && !canMake(2) && canMake(3) && canMake(7), 'three boughs make a wreath')
const vs = new Set()
for (let d = 0; d < 40; d++) vs.add(variantFor(1, d))
check(vs.size === VARIANTS && wreathData(1, 5, 7).join() === `${variantFor(1, 5)},7`, 'door variants cover all and the data is [variant, skin]')
const { looks } = JSON.parse(readFileSync(new URL('../tools/props/wreath-skins/looks.json', import.meta.url), 'utf8'))
check(new Set(Array.from({ length: 1000 }, () => itemSlot('wreath').attrs.aSkin[0])).size === ITEMS.wreath.skins && ITEMS.wreath.skins === Object.keys(looks).length, 'a new wreath takes any of the looks painted for it')
// Christmas's own hanging, over a stand-in store.
const hooks = new Map(), store = { each: (_, f) => hooks.forEach((_, id) => f(id)), set: (id, data) => hooks.set(id, data) }
const hangOn = (t, i, skin = 0) => Christmas.prototype.hangOn.call({ w: { store, play: () => {}, townDoor: () => ({}) }, _wreathed: Christmas.prototype._wreathed }, t, i, skin)
check(hangOn(2, 7, 4) && hooks.get('w:2.7')?.join() === `${variantFor(2, 7)},4` && !hangOn(2, 7, 5) && hooks.get('w:2.7')[1] === 4 && hangOn(2, 8, 6) && hooks.get('w:2.8')[1] === 6 && hooks.size === 2, 'a wreath given goes up on their door as a lasting entry in its own skin, and never twice on one')
for (let i = 0; hooks.size < WREATH.cap; i++) hooks.set(wreathId(9, i), wreathData(9, i, 0))
check(!hangOn(3, 1) && hooks.size === WREATH.cap, 'no wreath goes up past the cap')
const doorA = { key: '0.1', t: 0, i: 1, x: 10, y: 5, z: 10, nx: 0, nz: 1 }
const doorB = { key: '0.2', t: 0, i: 2, x: 12, y: 5, z: 10, nx: 0, nz: 1 }
const place = hangPlace(doorA)
check(place.z > doorA.z && Math.abs(place.y - (5 + WREATH.height)) < 1e-9 && Math.abs(place.yaw) < 1e-9, 'a wreath hangs in front of the door at its height, face out')
check(new Set(Array.from({ length: VARIANTS }, (_, v) => hangPlace(doorA, v).tilt)).size === VARIANTS && Math.abs(hangPlace(doorA, 0).tilt) < 0.2, 'each variant hangs a little differently askew')
check(doorFor({ x: 10.2, y: 5, z: 10.8 }, [doorB, doorA], new Set()).key === '0.1', 'a wreath dropped by a door hangs on the nearest')
check(doorFor({ x: 10.2, y: 5, z: 10.8 }, [doorA, doorB], new Set(['0.1'])).key === '0.2', 'a door already wreathed is skipped')
check(doorFor({ x: 10, y: 5, z: 20 }, [doorA], new Set()) === null && doorFor({ x: 10, y: 5, z: 8.5 }, [doorA], new Set()) === null && doorFor({ x: 10, y: 9, z: 10.5 }, [doorA], new Set()) === null, 'out of reach, behind the door or a floor up, it hangs on nothing')
check(doorFor({ x: 11, y: 5, z: 10.5 }, [doorB, doorA], new Set()).key === doorFor({ x: 11, y: 5, z: 10.5 }, [doorA, doorB], new Set()).key, 'a tie in distance goes the same way whatever the order')

// -- town help ---------------------------------------------------------------------------------------------------
const tree = { id: 't:4.9', tip: { x: 100, z: 100 } }
const folk = Array.from({ length: 9 }, (_, i) => ({ key: i, x: 100 + 3 + i * 2, z: 100 + (i % 3), able: true, free: true }))
const pick = (players, list = folk) => chooseHelpers({ tree, players, folk: list })
check(helpersNeeded(0) === 3 && helpersNeeded(1) === 2 && helpersNeeded(2) === 1 && helpersNeeded(3) === 0 && helpersNeeded(5) === 0, 'helpers fill the places players leave, up to three people')
for (const players of [0, 1, 2, 3, 4]) check(pick(players).length === helpersNeeded(players), `help: ${players} gripping, ${helpersNeeded(players)} come, never more than needed`)
check(JSON.stringify(pick(1)) === JSON.stringify(pick(1, [...folk].reverse().map((f) => ({ ...f })))), 'two clients with the folk in a different order pick the same helpers and places')
check(pick(0).map((h) => h.key).join() === '0,1,2' && pick(0).map((h) => h.place).join() === '0,1,2' && pick(1).map((h) => h.place).join() === '1,2', 'the nearest come first, each to a place of its own')
check(pick(0, folk.map((f, i) => (i === 0 ? { ...f, able: false } : i === 1 ? { ...f, free: false } : f))).every((h) => h.key >= 2), 'those who cannot lift and the busy do not come')
check(pick(0, folk.map((f) => ({ ...f, x: f.x + 40 }))).length === 0 && pick(0, folk.slice(0, 1)).length === 1, 'nobody beyond sight comes, and fewer folk than needed is no error')
check(pick(0).every((h) => h.admireS >= HELP.admire[0] && h.admireS <= HELP.admire[1]), 'they admire it a few moments')

// The places beside a tree as it goes up, from lying to upright, at 2 m and at 4 m.
for (const length of [2, 4]) {
  const crown = length * 0.28, bearing = 0.8, foot = { x: 10, y: 5, z: -20 }
  const at = (theta) => [0, 1, 2].map((n) => placeAt({ foot, theta, bearing, length, crown }, n))
  const lying = at(Math.PI / 2)
  const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  check(lying.every((p) => Math.abs(gap(p, p.toward) - HELP.out) < 1e-9 && Math.abs(p.y - foot.y) < 1e-9), `${length} m: beside a lying tree they stand ${HELP.out} m off its trunk, hands down on it`)
  let closest = Infinity, jump = 0, high = 0, off = 0, was = lying
  for (let k = 1; k <= 400; k++) {
    const now = at((Math.PI / 2) * (1 - k / 400))
    for (let a = 0; a < 3; a++) {
      jump = Math.max(jump, gap(now[a], was[a]))
      high = Math.max(high, now[a].y - foot.y)
      off = Math.max(off, gap(now[a], now[a].toward))
      for (let b = a + 1; b < 3; b++) closest = Math.min(closest, gap(now[a], now[b]))
    }
    was = now
  }
  check(closest > 0.6, `${length} m: no two helpers stand in each other as it goes up`, `${closest.toFixed(2)} m`)
  check(jump < 0.03, `${length} m: they walk in under it without a jump`, `${(jump * 1000).toFixed(0)} mm in a 400th of the way`)
  check(high <= HELP.reach + 1e-9 && off < 1.3, `${length} m: their hands stay within reach of the trunk or its boughs`, `${high.toFixed(2)} m up, ${off.toFixed(2)} m off`)
  check(lying[0].strain === HELP.strain[0] && Math.abs(at(0.5)[0].strain - HELP.strain[1]) < 1e-9, `${length} m: they strain hardest while it will not budge`)
}

console.log(failures === 0 ? '\ncheck-yule: all ok' : `\ncheck-yule: ${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
