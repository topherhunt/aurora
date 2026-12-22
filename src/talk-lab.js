// /talk-lab: the dialogue mock-up (design/51-dialogue.md). Pick a scene, talk, and comment on any line. The rules and the words are in src/v2/dialogue; this only draws them.
import { Talk, nextDay, person, placesFor, leadsFor } from './v2/dialogue/talk.js'
import { hear, overhear, subjectsFor } from './v2/dialogue/chatter.js'
import { SCENARIOS, setUp, setIn, fitsCast, wronged } from './v2/dialogue/scenarios.js'
import { TEMPERS, REGARD } from './v2/dialogue/temper.js'
import { Cast } from './v2/dialogue/cast.js'
import { LEADS } from './v2/dialogue/book/leads.js'
import { SUBJECTS } from './v2/dialogue/book/chatter.js'
import { ITEMS } from './v2/dialogue/book/goods.js'
import { clipOf, gossipOf, playAll } from './talk-lab-voice.js'

const $ = (sel) => document.querySelector(sel)
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e }
const button = (cls, text, run) => { const b = el('button', cls, text); b.onclick = run; return b }
const answer = await fetch('/__dialogue-casts'), island = await answer.json()
if (!answer.ok) throw new Error(island.error)
const casts = [...island.towns, ...island.castles].map((d) => new Cast(d))
const castName = (c) => (c.kind === 'castle' ? `The castle near ${c.name}` : c.name)
// Who they are and what they do, as a picker lists them.
const listed = (p) => `${p.name}, ${p.trade}${p.id === cast.parent ? ` and ${cast.person(cast.child).name}'s parent` : ''}`

const PLACE_NAMES = { street: 'Out in the street', work: 'Where they work', fire: 'By the fire in the square', inn: 'At the inn', home: 'Inside their house', road: 'On the road', castle: 'At the castle' }
const REGARDS = { '-4': 'Will not speak to you', '-3': 'Loathes you', '-2': 'You insulted them', '-1': 'Still sore', 0: 'Neutral', 1: 'Warming to you', 2: 'Likes you', 3: 'A friend', 4: 'A dear friend' }
const HOURS = { morning: 'Morning', day: 'Midday', evening: 'Evening', night: 'Night' }
const WEATHERS = { clear: 'Clear', rain: 'Rain', snow: 'Snow' }

// `scene` is the whole of what the pickers show. `lines` is everything on the page, across talks; `mem` is what people remember.
// `cast` is the town or castle it is set in.
let cast, scene, scenario, mem, talk, seed = Date.now() % 1e6, lines = [], pendingChat = null

// Whether each new line is said aloud as it comes.
let sound = true

// --- the scene ---

function load(id, there = cast) {
  scenario = SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0]
  cast = there && fitsCast(scenario, there) ? there : casts.find((c) => fitsCast(scenario, c))
  scene = structuredClone({ temper: null, heardAll: false, ...setIn(scenario, cast) })
  history.replaceState(null, '', `#${scenario.id}`)
  restart()
}

/** Puts back in order whatever a changed picker made impossible, such as a guard in the smithy. */
function settle() {
  const places = placesFor(cast, scene.who)
  if (!places.includes(scene.place)) scene.place = places[0]
  if (scene.lead && !leadChoices().includes(scene.lead)) scene.lead = null
  if (cast.child === null) scene.world.missing = false
  // Who of the household can walk to whom, with as many wards open as the picker says (lib/casts.mjs households).
  if (cast.kind === 'castle') Object.assign(scene.world, cast.households[scene.world.wards])
  if (scene.chatter) scene.chatter = chatterFor(scene.chatter[2])
}
const leadChoices = () => leadsFor({ ...scene, cast, from: cast.places.square ?? cast.places.castle, more: {}, temper: scene.temper ?? cast.person(scene.who).temper, mem: { regard: scene.regard, leads: [], met: scene.regard !== 0 } }, false)
/** `scene.who` and a neighbour who could be on about `subject`, or null. */
function chatterFor(subject) {
  const other = cast.grown().find((r) => r !== scene.who && (subject === 'you' ? wronged(cast, scene.who, r) !== undefined : subjectsFor(scene.who, r, scene.world, { people: {} }, cast).includes(subject)))
  return other ? [scene.who, other, subject] : null
}

function restart() {
  settle()
  seed++
  lines = []
  mem = setUp(scene, seed, cast)
  pendingChat = null
  talk = null
  if (scene.chatter) {
    const [a, b, subject] = scene.chatter
    listen(a, b, subject)
  } else begin({ ...scene, seed })
}

/** A wreath put on their door: the lab has one state for them all, so only the first given goes up. */
function hang() {
  if (cast.kind !== 'town' || scene.world.doors !== 'bare') return false
  scene.world.doors = 'hung'
  drawPickers()
  return true
}
function begin(s) {
  talk = new Talk({ ...s, temper: s.temper ?? undefined, world: { ...s.world }, hang }, mem, cast)
  talk.shown = 0
  draw()
}

/** Two people talking, whom you can then walk up to. */
function listen(a, b, subject) {
  const o = overhear({ a, b, subject, world: scene.world, seed: seed++ }, mem, cast)
  talk = null
  lines.push({ who: 'stage', text: `${cast.person(a).name} and ${cast.person(b).name} are talking, and have not seen you.` })
  for (const l of o.lines) lines.push({ who: 'them', name: cast.person(l.who).name, role: l.who, id: l.id, text: l.text, said: l.said, note: `${SUBJECTS[o.subject].title}. In the game: ${SUBJECTS[o.subject].real.file}, ${SUBJECTS[o.subject].real.what}.` })
  for (const l of o.lines) lines.push(...hear(l, mem, cast))
  pendingChat = { a, b, about: o.about }
  draw()
}

const sceneFor = (who, over) => ({ ...scene, who, temper: who === scene.who ? scene.temper : null, place: placesFor(cast, who).includes(scene.place) && scene.place !== 'home' ? scene.place : placesFor(cast, who)[0], lead: null, overheard: null, sword: false, start: 'you', seed: seed++, ...over })

// --- drawing ---

/** Moves what the talk has said since last time onto the page. */
function take() {
  if (!talk) return
  for (const l of talk.log.slice(talk.shown)) lines.push({ ...l, name: l.who === 'them' ? cast.person(talk.who).name : null, role: talk.who, temper: talk.temper, regard: mem.people[talk.who].regard })
  talk.shown = talk.log.length
}

const HINTS = { pleases: 'good', convinces: 'good', insults: 'bad', 'makes it worse': 'bad' }

function draw() {
  take()
  const s = talk?.scene ?? scene
  const who = cast.person(s.who), town = cast.name
  const place = { street: `in the street in ${town}`, fire: `by the fire in ${town}`, work: `at ${cast.places[who.at]?.name} in ${town}`, inn: `at the inn in ${town}`, home: `inside ${who.name}'s house`, road: `on the road to ${town}`, castle: `at the castle near ${town}` }[s.place]
  $('.qa-where').textContent = `${who.name}, ${who.trade}, ${place}. ${HOURS[s.hour]}, ${WEATHERS[s.weather].toLowerCase()}.${mem.day > 1 ? ` Day ${mem.day}.` : ''}`

  const fresh = lines.filter((l) => (l.clip || l.said) && !l.voiced)
  for (const l of fresh) l.voiced = l.said ? gossipOf(cast.person(l.role), l.said) : clipOf(cast.person(l.role), l.clip)
  if (sound && navigator.userActivation.hasBeenActive && fresh.length) playAll(fresh.map((l) => l.voiced))

  const log = $('.qa-log')
  log.replaceChildren(...lines.map(drawLine))

  const choices = talk && !talk.over ? talk.choices() : []
  $('.qa-choices').replaceChildren(...choices.map((c, i) => {
    const b = button(`choice qa-choice qa-choice-${c.id.replace(/[^\w-]/g, '')}`, '', () => { talk.choose(c.id); draw() })
    if (c.hint) b.append(el('span', `hint ${HINTS[c.hint] ?? 'dim'}`, c.hint))
    b.append(el('span', 'dim', `${i + 1}  `), c.text)
    return b
  }), ...(choices.length ? [button('qa-comment-choices', 'Comment on these choices', (e) => commentBox(e.target, { choices: choices.map((c) => c.text) }))] : []))

  drawAfter()
  drawCurtain()
  drawPickers()
  for (const b of document.querySelectorAll('.scenario')) b.classList.toggle('on', b.dataset.id === scenario.id)
  const end = $('.qa-after').lastElementChild ?? $('.qa-choices').lastElementChild
  if (lines.length > 3) end?.scrollIntoView({ block: 'end', behavior: 'instant' })
  window.__shot = true
}

function drawLine(l, i) {
  const row = el('div', `line ${l.who} qa-line`)
  if (l.name && lines[i - 1]?.name !== l.name) row.append(el('span', 'name', l.name))
  // The book writes what a person does, rather than says, as *(does it)*.
  const deed = l.text.match(/^\*\((.*)\)\*$/)
  const said = el('span', 'said', deed ? deed[1] : l.text)
  if (deed) said.style.fontStyle = 'italic'
  row.append(said)
  if (l.voiced) {
    const b = button('say-so qa-play', '\u25b6', () => playAll([l.voiced]))
    b.title = `They say: ${l.voiced.line ?? l.text}`
    row.append(b)
  }
  if (l.note) row.append(el('div', 'note qa-note', l.note))
  if (l.who === 'them' || l.who === 'you') row.append(button('say-so qa-comment', '✎', () => commentBox(row, { line: l })))
  row.classList.toggle('commented', Boolean(l.commented))
  return row
}

const ENDS = {
  bye: 'You part on good enough terms.', left: 'They have things to do. You can walk up to them again.', walked: 'They walk off.',
  thrown: 'You are out in the street.', shut: 'They will not talk to you today. A dislike softens by one each day.', avoid: 'They have gone the other way.',
}
function drawAfter() {
  const row = $('.qa-after')
  row.replaceChildren()
  if (pendingChat && !talk) {
    for (const r of [pendingChat.a, pendingChat.b]) row.append(button('qa-walk-up-to', `Walk up to ${cast.person(r).name}`, () => { const { about } = pendingChat; pendingChat = null; begin(sceneFor(r, { overheard: about })) }))
    return
  }
  if (!talk?.over) return
  const { who } = talk, { name } = cast.person(who)
  row.append(el('div', 'dim', ENDS[talk.over]))
  row.lastChild.style.width = '100%'
  row.append(
    button('qa-walk-up', `Walk up to ${name} again`, () => next(`You walk up to ${name}.`, who, 'you')),
    button('qa-let-come', `Let ${name} come to you`, () => next(null, who, 'them')),
    button('qa-next-day', 'Wait a day', () => { nextDay(mem); lines.push({ who: 'stage', text: `A day passes. It is day ${mem.day}.` }); draw() }),
  )
  row.append(button('qa-listen', 'Listen to two neighbours', () => {
    const others = cast.grown().filter((r) => r !== who), pairs = others.flatMap((a) => others.filter((b) => b !== a).map((b) => [a, b]))
    const [a, b] = pairs[Math.floor(Math.random() * pairs.length)]
    const all = subjectsFor(a, b, scene.world, mem, cast)
    listen(a, b, all.includes('you') && Math.random() < 0.6 ? 'you' : null)
  }))
  const pick = el('select', 'qa-someone-else')
  pick.append(new Option('Go and find someone else...', ''), ...cast.grown().filter((r) => r !== who).map((r) => new Option(listed(cast.person(r)), r)))
  pick.onchange = () => next(`You go and find ${cast.person(pick.value).name}.`, pick.value, 'you')
  row.append(pick)
}
function next(text, who, start) {
  if (text) lines.push({ who: 'stage', text })
  begin(sceneFor(who, { start }))
}

function drawCurtain() {
  const box = $('.qa-curtain-panel')
  const who = talk?.who ?? scene.who
  const temper = talk?.temper ?? cast.person(who).temper
  const p = person(mem, who)
  const t = TEMPERS[temper]
  box.replaceChildren(...[
    `${cast.person(who).name} is ${temper}. Likes ${t.likes}. Hates ${t.hates}.`,
    `Regard ${p.regard}, from ${REGARD.min} to ${REGARD.max}. ${REGARDS[p.regard]}.`,
    p.grudges.length ? `Holds against you: ${p.grudges.map((g) => `"You ${g.text}."`).join(' ')}` : 'Holds nothing against you.',
    `You have ${mem.coins} coins${mem.carry.length ? ` and ${mem.carry.map((i) => ITEMS[i].name).join(', ')}` : ', and nothing to give'}.`,
  ].map((x) => el('p', '', x)))
}

// --- the pickers ---

function drawPickers() {
  const set = (fn) => { fn(); restart() }
  const select = (name, cls, options, value, change) => {
    const s = el('select', `qa-pick-${cls}`)
    for (const [v, text] of options) s.append(new Option(text, v, false, String(v) === String(value)))
    s.onchange = () => set(() => change(s.value))
    const l = el('label', '', '')
    l.append(el('span', 'dim', name), s)
    return l
  }
  const check = (name, cls, on, change) => {
    const l = el('label'), c = el('input', `qa-check-${cls}`)
    c.type = 'checkbox'
    c.checked = on
    c.onchange = () => set(() => change(c.checked))
    l.append(c, name)
    return l
  }
  const checks = (title, list) => { const d = el('div', 'checks'); d.append(el('b', '', title), ...list); d.firstChild.style.width = '100%'; return d }
  const coins = el('label'), n = el('input', 'qa-pick-coins')
  Object.assign(n, { type: 'number', min: 0, max: 999, value: scene.coins })
  n.onchange = () => set(() => { scene.coins = Math.max(0, Math.round(Number(n.value))) })
  coins.append(el('span', 'dim', 'Your coins'), n)
  const subjects = Object.keys(SUBJECTS).filter((id) => chatterFor(id))
  $('.qa-fields').replaceChildren(
    select('Town or castle', 'cast', casts.map((c, i) => [i, castName(c)]), casts.indexOf(cast), (v) => {
      cast = casts[v]
      const fits = fitsCast(scenario, cast) ? scenario : SCENARIOS.find((s) => fitsCast(s, cast))
      scenario = fits
      scene = structuredClone({ temper: null, heardAll: scene.heardAll, ...setIn(fits, cast) })
      history.replaceState(null, '', `#${fits.id}`)
    }),
    select('Person', 'who', cast.grown().map((r) => [r, listed(cast.person(r))]), scene.who, (v) => { scene.who = v; scene.temper = null }),
    select('Temperament', 'temper', [['', `Their own (${cast.person(scene.who).temper})`], ...Object.keys(TEMPERS).map((t) => [t, t])], scene.temper ?? '', (v) => { scene.temper = v || null }),
    select('They feel', 'regard', Object.keys(REGARDS).map(Number).sort((a, b) => a - b).map((r) => [r, `${REGARDS[r]} (${r})`]), scene.regard, (v) => { scene.regard = Number(v) }),
    select('Who starts', 'start', [['them', 'They come up to you'], ['you', 'You walk up to them']], scene.start, (v) => { scene.start = v }),
    select('They raise', 'lead', [['', 'Whatever suits'], ...leadChoices().map((id) => [id, LEADS[id].title])], scene.lead ?? '', (v) => { scene.lead = v || null; if (v) scene.start = 'them' }),
    select('Place', 'place', placesFor(cast, scene.who).map((p) => [p, PLACE_NAMES[p]]), scene.place, (v) => { scene.place = v }),
    select('Time', 'hour', Object.entries(HOURS), scene.hour, (v) => { scene.hour = v }),
    select('Weather', 'weather', Object.entries(WEATHERS), scene.weather, (v) => { scene.weather = v }),
    select('Overhear first', 'chatter', [['', 'Nobody'], ...subjects.map((id) => [id, SUBJECTS[id].title])], scene.chatter?.[2] ?? '', (v) => { scene.chatter = v ? chatterFor(v) : null }),
    select('Yule tree', 'tree', [['none', 'There is none'], ['bare', 'Up, but bare'], ['grand', 'Up and decorated'], ['lit', 'Decorated and candlelit']], scene.world.lit ? 'lit' : scene.world.tree, (v) => { scene.world.lit = v === 'lit'; scene.world.tree = v === 'lit' ? 'grand' : v }),
    select('Doors', 'doors', [['bare', 'No wreath on any'], ['hung', 'A wreath is up']], scene.world.doors, (v) => { scene.world.doors = v }),
    coins,
    checks('Today', [
      ...(cast.child === null ? [] : [check(`${cast.person(cast.child).name} is missing`, 'missing', scene.world.missing, (v) => { scene.world.missing = v })]),
      check('A dragon came down', 'dragon', scene.world.dragon, (v) => { scene.world.dragon = v }),
      check('A wild strider by the road', 'strider', scene.world.strider, (v) => { scene.world.strider = v }),
      check('A carved pumpkin left in town', 'carved', scene.world.carved, (v) => { scene.world.carved = v }),
      check("You are in the lord's rooms", 'trespass', scene.world.trespass, (v) => { scene.world.trespass = v }),
      ...(cast.kind === 'castle' ? [select('Wards', 'wards', [['shut', 'All shut'], ['some', 'Some open'], ['most', 'Most open'], ['all', 'All open']], scene.world.wards, (v) => { scene.world.wards = v }), check('The dungeon is open', 'unlocked', scene.world.unlocked, (v) => { scene.world.unlocked = v })] : []),
    ]),
    checks('You', [
      check('Sword drawn', 'sword', scene.sword, (v) => { scene.sword = v }),
      check('Hurt', 'hurt', scene.hurt, (v) => { scene.hurt = v }),
      check('Have heard of everything', 'heard', scene.heardAll, (v) => { scene.heardAll = v }),
    ]),
    checks('You carry', Object.keys(ITEMS).map((i) => check(ITEMS[i].name, `carry-${i}`, scene.carry.includes(i), (v) => { scene.carry = v ? [...scene.carry, i] : scene.carry.filter((x) => x !== i) }))),
  )
}

// --- comments ---

// Kept in the project's _notes/dialogue-comments.json by the dev server. Where there is none, or it was started before that file existed, they wait in this browser and are sent the next time the page finds it.
const URL_ = '/__dialogue-comments', WAITING = 'talk-lab-comments'
let comments = []
const waiting = () => JSON.parse(localStorage.getItem(WAITING) ?? '[]')
async function onFile(list) {
  const r = await fetch(URL_, list && { method: 'POST', body: JSON.stringify(list) })
  if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) throw new Error('to save them in the project, restart npm start')
  return r.json()
}
/** Applies `fn` to the list as it is on file now, so two open pages do not overwrite each other. */
async function change(fn) {
  let where
  try {
    comments = fn([...await onFile(), ...waiting()])
    await onFile(comments)
    localStorage.removeItem(WAITING)
    where = 'Comments are saved in the project.'
  } catch (e) {
    comments = fn(waiting())
    localStorage.setItem(WAITING, JSON.stringify(comments))
    where = `Comments are kept in this browser only (${e.message}).`
  }
  $('.qa-status').textContent = where
  drawComments()
}

/** A line as a comment keeps it: who said what, its id in the book, and the words of the recording heard with it. */
const told = (l) => ({ who: l.name ?? l.who, text: l.text, ...(l.id && { id: l.id }), ...(l.voiced && { heard: `${l.voiced.pack}: ${l.voiced.line ?? l.text}` }) })

function commentBox(after, about) {
  $('.comment-box')?.remove()
  const box = el('div', 'comment-box'), text = el('textarea', 'qa-comment-text'), row = el('div', 'row')
  text.placeholder = about.line ? 'What is wrong with this line, or good about it?' : 'What did you want to say that is not here?'
  row.append(button('qa-comment-save', 'Save', () => {
    if (!text.value.trim()) return
    const { line, choices } = about
    const now = new Date().toISOString()
    const c = { at: now, comment: text.value.trim(), scenario: scenario.id, where: castName(cast), who: line?.role ?? talk?.who ?? scene.who, name: line?.name ?? cast.person(talk?.who ?? scene.who).name, temper: line?.temper ?? talk?.temper ?? null, regard: line?.regard ?? null, ...(line ? { id: line.id, line: line.text } : { after: lines.at(-1)?.text ?? null, choices }), talk: lines.map(told) }
    if (line) line.commented = true
    box.remove()
    after.classList.add('commented')
    change((list) => [...list, c])
  }), button('', 'Cancel', () => box.remove()))
  box.append(text, row)
  after.after(box)
  text.focus()
}

function drawComments() {
  $('.qa-comment-count').textContent = comments.length
  $('.qa-comments-list').replaceChildren(...comments.map((c) => {
    const d = el('div', 'comment qa-comment-item')
    d.append(el('p', '', c.comment), el('p', 'dim', c.line ? `${c.name}: "${c.line}"` : `Choices after "${c.after}": ${c.choices.join(' / ')}`), button('', 'Delete', () => change((list) => list.filter((x) => x.at !== c.at))))
    return d
  }).reverse())
}

// --- wiring ---

$('.qa-scenarios').append(...SCENARIOS.map((s) => {
  const b = button(`scenario qa-scenario-${s.id}`, '', () => load(s.id))
  b.dataset.id = s.id
  b.append(el('b', '', s.title), el('span', 'dim', s.blurb))
  return b
}))
$('.qa-pickers').open = innerWidth > 860
$('.qa-again').onclick = restart
$('.qa-sound').onclick = () => { sound = !sound; $('.qa-sound').classList.toggle('on', sound); $('.qa-sound').textContent = sound ? 'Voices on' : 'Voices off' }
$('.qa-curtain').onclick = () => {
  const on = document.body.classList.toggle('show-curtain')
  $('.qa-curtain').classList.toggle('on', on)
  $('.qa-curtain-panel').hidden = !on
}
$('.qa-comments-open').onclick = () => $('.qa-comments').showModal()
$('.qa-comments-close').onclick = () => $('.qa-comments').close()
$('.qa-copy').onclick = async () => { await navigator.clipboard.writeText(JSON.stringify(comments, null, 2)); $('.qa-copy').textContent = 'Copied' }
addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea, dialog') || e.metaKey || e.ctrlKey || e.altKey) return
  const c = talk && !talk.over && talk.choices()[Number(e.key) - 1]
  if (c) { talk.choose(c.id); draw() }
})
change((list) => list)
load(location.hash.slice(1))
