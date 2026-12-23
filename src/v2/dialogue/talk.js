// One talk with one person: what they say, what you may say back, and what it does to how they regard you (design/51-dialogue.md). A page or the headset drives it with `choices()` and `choose(id)` and shows `log`.
// The words are in book/; this holds the rules. Three-free, and the same seed and the same choices give the same talk.
import { mulberry32 } from '../../sim/mathx.js'
import { hash32 } from '../../sim/score.js'
import { TEMPERS, REGARD, band } from './temper.js'
import * as M from './book/moments.js'
import { LEADS, CAUGHT, GRUDGE } from './book/leads.js'
import { ERRANDS } from './book/errands.js'
import { TOPICS, ABOUT_TRADE, ABOUT_PARENT, ABOUT_TEMPER, ABOUT_CHILD, SMALL } from './book/topics.js'
import { ITEMS, WARES, SHOP_SAY, DEAL, GIFT } from './book/goods.js'
import { clipFor } from './book/clips.js'

// A panel never holds more than MAX_LIST choices, its way back included.
const MAX_CHOICES = 6, MAX_LIST = 8
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const land = (map, temper) => map[temper] ?? map.any
const WORDS = { 0: 'no', 1: 'one', 3: 'three', 5: 'five', 15: 'fifteen', 25: 'twenty-five', 30: 'thirty', 40: 'forty', 50: 'fifty', 60: 'sixty', 75: 'seventy-five', 100: 'a hundred', 150: 'a hundred and fifty', 200: 'two hundred' }
const coins = (n) => `${WORDS[n]} coins`
const priceOf = (w) => coins(w.coins) + (w.bogiron ? ` and ${WORDS[w.bogiron]} lumps of bog iron` : '') + (w.firestone ? ' and a firestone' : '')

// --- what is remembered -------------------------------------------------------------------------------------------------------

/** All that one player's talks leave behind. `knows` holds topic ids, `@<id>` for people they have heard of and `fox@<id>` for the fox of that person's farm. `coins` and `carry` are the mock-up's (Pocket). */
export const newMemory = () => ({ day: 1, coins: 60, carry: [], knows: ['striders', 'caves', 'yule'], people: {} })

/** What the player carries, as a talk needs it: the mock-up's, kept in the memory beside the rest. The game's is its pack (game.js PackBag). */
export class Pocket {
  constructor(mem) { this.mem = mem }
  get coins() { return this.mem.coins }
  /** The goods.js ITEMS carried, one id apiece. */
  items() { return this.mem.carry }
  /** Hands over `take` for `give`, each of ids and 'coin' to counts, all or nothing: null once done, else 'short' of what it takes or 'full'. */
  trade(take, give) {
    const { mem } = this
    const has = (k) => (k === 'coin' ? mem.coins : mem.carry.filter((x) => x === k).length)
    if (Object.entries(take).some(([k, n]) => has(k) < n)) return 'short'
    for (const [k, n] of Object.entries(take)) if (k === 'coin') mem.coins -= n; else for (let i = 0; i < n; i++) mem.carry.splice(mem.carry.indexOf(k), 1)
    for (const [k, n] of Object.entries(give)) if (k === 'coin') mem.coins += n; else if (ITEMS[k]) for (let i = 0; i < n; i++) mem.carry.push(k)
    return null
  }
}

/** What person `id` holds about the player. */
export function person(mem, id) {
  mem.people[id] ??= { regard: 0, met: false, used: [], leads: [], grudges: [], deeds: [], verse: null }
  return mem.people[id]
}

// How many of the skald's neighbours greet you with your verse.
const HEARERS = 3

// How many good turns of yours each person has to tell of.
const DEEDS = 3
/** Person record `p` has `tale` (chatter.js TALES) to tell of you, for good. */
const praise = (p, tale) => { p.deeds = [...p.deeds.filter((d) => d.tale !== tale), { tale }].slice(-DEEDS) }

/** Every id `mem.knows` can hold among the people of `cast`. */
export const everything = (cast) => [...Object.keys(TOPICS).filter((k) => k !== 'fox'), ...Object.keys(cast.foxes).map((id) => `fox@${id}`), ...Object.keys(cast.people).map((id) => `@${id}`)]

/** A day passes: every dislike softens by one, and a dislike that is gone takes its grudges with it. */
export function nextDay(mem) {
  mem.day++
  for (const p of Object.values(mem.people)) {
    if (p.regard < 0) p.regard++
    if (p.regard >= 0) p.grudges = []
  }
}

/** Small talk for person `id`: anyone's, their trade's, and a parent's about the child. */
const smallFor = (cast, id) => [...SMALL.any, ...SMALL[cast.person(id).role], ...(id === cast.parent ? SMALL.parent : [])]

// Leads that only a first meeting brings up.
const FIRST_MET = new Set(['newcomer', 'visitor'])

/** Everything person `id` can hold against you: the replies in the book that insult `temper`, on what they'd raise on any day, or when you first met. */
export function insultsFor(cast, id, temper) {
  const from = Object.entries(LEADS).filter(([k, l]) => raisedBy(cast, id, l) && (!l.when || FIRST_MET.has(k)) && !l.friend).flatMap(([, l]) => l.replies)
  return [...from, ...smallFor(cast, id)].filter((r) => r.grudge && !/\{/.test(r.sorry + r.grudge) && land(r.land, temper) === -1)
}

/** Starts person `id` off at `regard`, with a real reason behind a dislike. For the mock-up's pickers. */
export function setRegard(mem, cast, id, temper, regard, seed) {
  const p = person(mem, id)
  p.regard = regard
  p.met = p.met || regard !== 0
  if (regard >= 0) { p.grudges = []; return }
  if (p.grudges.length) return
  const all = insultsFor(cast, id, temper)
  const r = all[hash32(seed, 77) % all.length]
  p.grudges.push({ text: r.grudge, tale: r.gossip ?? 'rude', sorry: r.sorry, day: 0 })
}

// --- where a person can be met --------------------------------------------------------------------------------------------------

/**
 * The kinds of place person `id` can be met in: 'street', 'fire' (the square of an evening), 'work' (their counter, field or doorstep), 'inn' (one who lodges there), 'home' (you are inside their house),
 * 'road' and 'castle'.
 */
export function placesFor(cast, id) {
  if (cast.kind === 'castle') return ['castle']
  const p = cast.person(id)
  if (p.guest) return ['street', 'fire']
  return ['street', 'fire', ...(p.lodger ? ['inn'] : p.at === 'square' ? [] : ['work']), ...(['inn', 'potions'].includes(p.home) ? [] : ['home']), ...(p.shop ? [] : ['road'])]
}

/** Whether person `id` is one who brings up `lead`. */
const raisedBy = (cast, id, lead) => (lead.who === null || lead.who.some((r) => cast.is(id, r))) && !(lead.local && (cast.person(id).guest || cast.kind === 'castle'))

/** The lines of `pool` that `at.speaker` can say now, as { id, text }: those that are true (`when`) and name only who and what is here. A temper with fewer than two of its own draws on `any` too. */
export function usable(ctx, pool, path, at) {
  const of = (lines = [], key) => lines.map((l, i) => ({ id: `${path}${key && `.${key}`}.${i}`, text: l.say ?? l, when: l.when })).filter((l) => (!l.when || l.when(ctx)) && ctx.cast.can(l.text, at))
  if (Array.isArray(pool)) return of(pool, '')
  const own = of(pool[ctx.temper], ctx.temper)
  return own.length < 2 ? [...own, ...of(pool.any, 'any')] : own
}

/** What person `p` (Cast.person) of `temper` makes of being given `i`, a goods.js item or null for a thing the book has no name for: `{ welcome, by, pool, path }`, `by` what it is worth in regard and the last two their lines for it. `regard` is theirs for her, `again` whether she has just given them something else. */
function giftOf(i, p, temper, regard, again) {
  const worth = i === null ? 'common' : ITEMS[i].worth, things = i === null ? undefined : GIFT.things[i], role = things?.[p.role]
  const welcome = worth === 'odd' ? (i === 'spider' ? Boolean(things[temper]) : Boolean(role)) : true
  const by = !welcome ? 0 : worth === 'rare' ? REGARD.rare : REGARD.common
  const own = { pool: role ?? things, path: role ? `GIFT.${i}.${p.role}` : `GIFT.${i}` }
  const said = worth === 'odd' ? own
    : again ? { pool: GIFT.again, path: 'GIFT.again' }
      : regard < 0 ? { pool: GIFT.cold, path: 'GIFT.cold' }
        : role || things?.[temper] || things?.any ? own : { pool: GIFT[worth], path: `GIFT.${worth}` }
  return { welcome, by, ...said }
}

const clampRegard = (r) => Math.max(REGARD.min, Math.min(REGARD.max, r))

const slotsOf = ({ name, trade, p: { he, him, his } }) => ({ self: name, 'self.trade': trade, 'self.he': he, 'self.him': him, 'self.his': his })

/**
 * Person `who` of `cast` handed `i` outside a talk (render/handovers.js), a goods.js item or null for a thing the book has no name for: their words, `{ text, clip }` as a Talk's log has them. `scene` is a Talk's, `mine` whether she gave it herself, when it moves their regard; `hung` a wreath put up on their door, `again` as giftOf has it, `r` 0..1 which line.
 */
export function thanksFor(cast, who, i, { mem, scene, mine, hung, again, r }) {
  const p = cast.person(who), { temper } = p, me = person(mem, who), more = slotsOf(p)
  const { welcome, by, pool, path } = giftOf(i, p, temper, mine ? me.regard : 0, again)
  if (mine) {
    me.regard = clampRegard(me.regard + by)
    if (welcome) praise(me, hung ? 'hung' : 'gave')
  }
  const { place, at: from, hour, weather, hurt, world } = scene
  const lines = usable({ cast, who, temper, place, from, more, hour, weather, hurt, world, carry: [], mem: me, hung }, pool, path, { speaker: who, from, more })
  if (!lines.length) throw new Error(`dialogue: nothing for ${p.role} (${temper}) of ${cast.name} to say at ${path}`)
  const l = lines[Math.floor(r * lines.length)], text = cast.fill(l.text, { speaker: who, from, more, heard: new Set() })
  return { text, clip: clipFor(l.id, text, temper) }
}

/** Leads `ctx.who` could raise now, unseen first; `strict` leaves out those already raised. */
export function leadsFor(ctx, strict = true) {
  // The fire is where they sit of an evening, as good as an inn; indoors with them is as good as the street.
  const at = { street: ['street'], home: ['street'], fire: ['street', 'inn'] }[ctx.place] ?? [ctx.place]
  return Object.keys(LEADS).filter((id) => {
    const l = LEADS[id]
    return raisedBy(ctx.cast, ctx.who, l) && (l.where === null || l.where.some((w) => at.includes(w))) && (!l.when || l.when(ctx)) &&
      (!l.friend || ctx.mem.regard >= REGARD.friend) && !(strict && ctx.mem.leads.includes(id)) &&
      usable(ctx, l.say, '', { speaker: ctx.who, from: ctx.from, more: { ...ctx.more, ...l.with?.(ctx) } }).length > 0
  })
}

// --- a talk -----------------------------------------------------------------------------------------------------------------------

/** Where a scene on the road is set when it does not say, metres east and south of the town. */
const ROAD = { x: 120, z: -500 }

/**
 * `cast` (cast.js) is who and what is really here. `scene`: { who: a person's id, temper?, start: 'them' | 'you', place: one of placesFor's, at?: { x, z } where they stand, hour, weather, sword, hurt,
 * world: { tree, doors (game.js treeWord, doorsWord), missing, dragon, strider, lit (candles burn on its Yule tree), carved (a carved pumpkin lies about the town), trespass, and of a castle wards (talk/castle.js wardTier), unlocked (its dungeon), parts, apart and joined (castles/household.js) }, lead?: a LEADS id, overheard?: 'you' | 'other', seed }.
 * `errand` is what is between you and them today, or null: { id: one of ERRANDS, key: the quest's, more: the slots it fills, words?: the ways you might say the message, [text, right] }.
 * `hang()`, if there is one, puts a wreath they were given on their own door, and says whether it could.
 * `did(what)` is told each reply as `<lead>.<reply>`, and each ERRANDS record as they raise it, `<errand>.say`.
 * `log` holds { who: 'them' | 'you' | 'stage' | 'learn', text, id?, note?, clip? }: `id` names the line in the book, `clip` is the voice moment it is said with (null: silent), and `note` says why it was said, which only the mock-up shows.
 * `over` is null, or how it ended: 'bye' | 'left' (had to go) | 'walked' (insulted) | 'thrown' (out of the house) | 'shut' | 'avoid'.
 */
export class Talk {
  constructor(scene, mem, cast, bag = new Pocket(mem)) {
    this.scene = scene
    this.mem = mem
    this.bag = bag
    this.cast = cast
    this.who = scene.who
    this.p = cast.person(scene.who)
    this.role = this.p.role
    this.temper = scene.temper ?? this.p.temper
    this.me = person(mem, scene.who)
    this.rand = mulberry32(hash32(scene.seed, mem.day, this.me.used.length))
    this.log = []
    this.over = null
    this.options = []
    this.queue = []
    this.asked = new Set()
    this.gifts = 0
    this.hung = false
    this.answers = 0
    this.warned = false
    this.lead = null
    this.errand = scene.errand ? this.errandOf(scene.errand) : null
    // A shopkeeper in their own shop serves anyone, so they never walk off and never refuse a sale.
    this.counter = this.p.shop === true && scene.place === 'work'
    this.hereId = scene.at ? cast.placeAt(scene.at) : { work: this.p.at, home: this.p.home, inn: 'inn', castle: 'castle', road: null }[scene.place] ?? (scene.place === 'road' ? null : 'square')
    this.from = scene.at ?? (this.hereId ? cast.places[this.hereId] : { x: cast.places.square.x + ROAD.x, z: cast.places.square.z + ROAD.z })
    this.more = { ...slotsOf(this.p), ...(scene.errand && scene.errand.more) }
    this.begin()
  }

  get ctx() {
    const { who, temper, me } = this, { place, hour, weather, hurt, world } = this.scene
    return { cast: this.cast, who, temper, place, from: this.from, more: this.more, hour, weather, hurt, world, carry: this.bag.items(), mem: me, hung: this.hung }
  }
  get shopOnly() { return this.counter && this.me.regard <= REGARD.shut }

  // --- saying ---

  chance(p) { return this.rand() < p }
  shuffle(list) {
    const a = [...list]
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
    return a
  }
  /** Whether they have anything to say from `pool`. */
  says(pool, more = {}) { return usable(this.ctx, pool, '', { speaker: this.who, from: this.from, more: { ...this.more, ...more } }).length > 0 }

  /** A line of `pool` (an array, or arrays by temper beside an `any`): one they haven't said to you, and nobody else has either where there is such a one. Once they've said them all, any but the last. */
  pick(pool, path, more) {
    const ok = usable(this.ctx, pool, path, { speaker: this.who, from: this.from, more })
    if (!ok.length) throw new Error(`dialogue: nothing for ${this.role} (${this.temper}) of ${this.cast.name} to say at ${path}`)
    let fresh = ok.filter((l) => !this.me.used.includes(l.id))
    if (!fresh.length) {
      const last = this.me.used.filter((id) => ok.some((l) => l.id === id)).at(-1)
      this.me.used = this.me.used.filter((id) => !ok.some((l) => l.id === id))
      fresh = ok.length > 1 ? ok.filter((l) => l.id !== last) : ok
    }
    const others = Object.values(this.mem.people).filter((p) => p !== this.me), unheard = fresh.filter((l) => !others.some((p) => p.used.includes(l.id)))
    if (unheard.length) fresh = unheard
    const l = fresh[Math.floor(this.rand() * fresh.length)]
    this.me.used.push(l.id)
    return l
  }

  /** They say a line; what it names, you can ask about from then on. */
  them(pool, path, note = '', more = {}) {
    const all = { ...this.more, ...more }
    const l = this.pick(pool, path, all)
    const heard = new Set()
    const text = this.cast.fill(l.text, { speaker: this.who, from: this.from, more: all, heard })
    this.log.push({ who: 'them', id: l.id, text, note, clip: clipFor(l.id, text, this.temper) })
    learn(this.mem, this.cast, text, heard, this.log)
    return text
  }
  you(text, id = null) { this.log.push({ who: 'you', id, text }) }
  stage(text) { this.log.push({ who: 'stage', text }) }

  /** Moves their regard and returns "why. Regard a to b." for the curtain. */
  move(by, why) {
    const was = this.me.regard
    this.me.regard = clampRegard(was + by)
    return this.me.regard === was ? `${why} Regard stays ${was}.` : `${why} Regard ${was} to ${this.me.regard}.`
  }

  did(what) { if (this.scene.did) this.scene.did(what) }

  end(how) { this.over = how; this.options = [] }

  // --- opening ---

  begin() {
    const { me, scene } = this
    const { name } = this.p
    const met = me.met
    const missing = this.who === this.cast.parent && scene.world.missing
    if (scene.sword) {
      this.stage(`You are holding your sword.`)
      this.them(M.SWORD, 'SWORD', 'Your sword is drawn.')
      this.show([
        { id: 'away', text: "Sorry. There, it's away.", run: () => { scene.sword = false; this.open(met, missing, name) } },
        { id: 'kept', text: 'No. It stays where it is.', run: () => { this.them(M.SWORD_KEPT, 'SWORD_KEPT', 'You kept the sword out.'); this.counter ? this.floor() : this.end('walked') } },
      ])
    } else this.open(met, missing, name)
    me.met = true
  }

  open(met, missing, name) {
    const { me, scene } = this
    const shut = me.regard <= REGARD.shut
    if (scene.place === 'home' && me.regard <= 0 && !missing) {
      this.stage(`You are inside ${name}'s house, and nobody asked you in. ${name} finds you there.`)
      if (shut) { this.them(M.ANGER.thrown, 'ANGER.thrown', `Regard ${me.regard}: you are not let speak.`); return this.end('thrown') }
      return this.raise('caught', CAUGHT)
    }
    if (missing) return this.raise('missing', LEADS.missing)
    if (this.shopOnly) { this.them(M.SHOP_ONLY, 'SHOP_ONLY', `Regard ${me.regard}: trade is all that is left.`); return this.floor() }
    // Thanks come first of all; a favour is asked once, and never of someone they dislike.
    if (this.errand && !shut && (!this.errand.lead.ask || (this.errand.id === 'askword' && me.regard >= 0 && !me.leads.includes(this.errand.key)))) return this.raise(this.errand.id, this.errand.lead)
    if (scene.start === 'them') {
      if (me.regard < 0 && (shut || !me.grudges.length)) { this.stage(`${name} sees you coming, and crosses over to be somewhere else.`); return this.end('avoid') }
      if (me.regard < 0) return this.raise('grudge', GRUDGE, { grudge: me.grudges.at(-1).text })
      const id = scene.lead ?? this.chooseLead()
      if (id) return this.raise(id, LEADS[id])
    }
    if (shut) { this.them(M.SHUT, 'SHUT', `Regard ${me.regard}: they will not talk to you.`); return this.end('shut') }
    this.greet(met)
  }

  /** ERRANDS record `id` with today's names in it, and for a message you bring, your four ways of saying it as its replies. */
  errandOf({ id, key, words }) {
    const e = ERRANDS[id]
    const replies = words ? words.map(([say, right], i) => ({ id: right ? 'right' : `wrong${i}`, say, land: { any: right ? 1 : 0 }, settles: true, good: e.good, flat: e.flat })) : e.replies
    return { id, key, lead: { ...e, replies } }
  }

  chooseLead() {
    const all = leadsFor(this.ctx).length ? leadsFor(this.ctx) : leadsFor(this.ctx, false)
    // What is happening right now, and what is theirs alone to say, come before small news, and a friend's secret before a stranger's question.
    const now = all.filter((id) => ['hurt', 'chanterelle', 'dragon', 'strider', 'trespass'].includes(id) || (LEADS[id].own && !this.me.leads.includes(id)))
    const secrets = all.filter((id) => LEADS[id].friend)
    // Small news you have had from a neighbour comes last, or a whole street tells you the same thing.
    const told = new Set(Object.keys(this.cast.people).flatMap((id) => this.mem.people[id]?.leads ?? []))
    const news = all.filter((id) => !LEADS[id].friend), fresh = news.filter((id) => !told.has(id))
    const from = now.length ? now : secrets.length && this.chance(0.6) ? secrets : fresh.length ? fresh : news
    return from.length ? from[Math.floor(this.rand() * from.length)] : null
  }

  greet(met) {
    const { me, scene } = this
    const outdoors = scene.place === 'street' || scene.place === 'road'
    const b = band({ ...me, met })
    const about = `Regard ${me.regard}${met ? '' : ', first meeting'}, ${this.temper}.`
    const when = scene.hurt ? 'hurt' : outdoors && scene.weather !== 'clear' ? scene.weather : scene.hour === 'night' ? 'night' : null
    if (scene.overheard) this.them(M.OVERHEARD[scene.overheard], `OVERHEARD.${scene.overheard}`, 'You were listening in.')
    else if (me.verse && !me.verse.told && me.verse.day < this.mem.day && me.regard >= 0) { this.them(M.VERSE, 'VERSE', 'You gave them this line on another day.', { verse: me.verse.text }); me.verse.told = true }
    else if (this.heardVerse() !== null && me.regard >= 0) { const v = this.heardVerse(); this.them(M.HEARD, 'HEARD', 'You gave the skald this line on another day.', { verse: v.text }); v.heard.push(scene.who) }
    else if (when && b !== 'cold' && this.chance(when === 'hurt' ? 0.8 : 0.4)) this.them(M.GREET_WHEN[when], `GREET_WHEN.${when}`, `${about} Said because of: ${when}.`)
    else this.them(M.GREET[b], `GREET.${b}`, about)
    this.floor()
  }

  /** The verse the skald here has made of you, if this neighbour may greet you with it, else null. */
  heardVerse() {
    const skald = this.cast.who('skald'), v = skald === null || skald === this.who ? null : this.mem.people[skald]?.verse
    return v && v.day < this.mem.day && v.heard.length < HEARERS && !v.heard.includes(this.who) ? v : null
  }

  // --- their topic, and what you say to it ---

  raise(id, lead, more = {}) {
    this.lead = { id, lead }
    if (LEADS[id]) this.me.leads.push(id)
    else if (ERRANDS[id]) this.me.leads.push(this.errand.key)
    Object.assign(this.more, lead.with?.(this.ctx))
    if (lead.praise) praise(this.me, lead.praise)
    if (this.scene.start === 'them' && id !== 'caught') this.stage(`${this.p.name} comes up to you.`)
    const said = this.them(lead.say, `${id}.say`, `${lead.title}. In the game: ${lead.real.file}, ${lead.real.what}.${lead.real.build ? ` Needs building: ${lead.real.build}.` : ''}${lead.earns ? ` ${this.move(lead.earns, 'You earned this.')}` : ''}`, more)
    if (ERRANDS[id]) this.did(`${id}.say`)
    this.show(this.replies(lead, said).map((r) => ({ id: r.id, text: this.mine(r.say), hint: this.hint(r.land), run: () => this.reply(r, id, more) })))
  }

  /** Up to four replies, always one that is safe with this temper and one that is not, when the book has them. */
  replies(lead, said) {
    const all = this.shuffle(lead.replies.filter((r) => !r.notFor?.includes(this.role) && (!r.needs || said.includes(r.needs)) && this.fits(r)))
    const must = [all.find((r) => land(r.land, this.temper) >= 0), all.find((r) => land(r.land, this.temper) < 0)].filter(Boolean)
    return this.shuffle([...must, ...all.filter((r) => !must.includes(r))].slice(0, 4))
  }
  /** Whether a reply or a question can be put here: its own words, and what it would be answered with. */
  fits(r) {
    const l = r.land ? land(r.land, this.temper) : 0, mine = { speaker: null, from: this.from, more: this.more }
    return this.cast.can(r.ask ?? r.say, mine) && (r.sorry === true || this.says(l > 0 ? r.good ?? r.say : l < 0 ? r.bad : r.flat ?? r.say)) && (l >= 0 || !r.sorry || r.sorry === true || this.cast.can(r.sorry, mine))
  }
  mine(text) { return this.cast.fill(text, { speaker: null, from: this.from, more: this.more }) }
  hint(map) { return ['insults', 'neither', 'pleases'][land(map, this.temper) + 1] }

  reply(r, path, more = {}) {
    this.you(this.mine(r.say ?? r.ask), `${path}.${r.id}`)
    this.did(`${path}.${r.id}`)
    if (r.settles) this.asked.add('errand')
    const l = land(r.land, this.temper)
    // An answer to being told off, or an apology made in words of the book.
    if (r.sorry === true) return this.lateSorry(l)
    this.queue.unshift(...(l < 0 ? [] : (r.then ?? []).filter((id) => !this.asked.has(id)).map((id) => ({ id, ...this.lead.lead.follow[id] }))))
    if (r.verse && l >= 0) this.me.verse = { text: r.verse, day: this.mem.day, told: false, heard: [] }
    if (l < 0) return this.insult(r, path, more)
    if (l > 0) this.please(r, path, more)
    else this.them(r.flat, `${path}.${r.id}.flat`, `Neither pleases nor insults someone ${this.temper}.`, more)
    if (r.leave) return this.end('left')
    this.floor()
  }

  please(r, path, more) {
    const why = `Pleased: someone ${this.temper} likes ${TEMPERS[this.temper].likes}.`
    if (r.praise) praise(this.me, r.praise)
    this.them(r.good, `${path}.${r.id}.good`, this.move(REGARD.please, why), more)
  }

  insult(r, path, more) {
    const { me } = this
    const { walk, hates } = TEMPERS[this.temper]
    const note = this.move(REGARD.insult, `Insulted: someone ${this.temper} hates ${hates}.`)
    if (r.grudge) me.grudges.push({ text: r.grudge, tale: r.gossip ?? 'rude', sorry: r.sorry ? this.mine(r.sorry) : null, day: this.mem.day })
    this.them(r.bad, `${path}.${r.id}.bad`, note, more)
    if (this.scene.place === 'home') { this.them(M.ANGER.thrown, 'ANGER.thrown', 'Insulted in their own house.'); return this.end('thrown') }
    if (this.shopOnly) { this.them(M.SHOP_ONLY, 'SHOP_ONLY', `Regard ${me.regard}, but a shopkeeper always serves you.`); return this.floor() }
    if (!this.counter && (me.regard <= REGARD.shut || this.chance(walk))) return this.storm(me.regard <= REGARD.shut ? 'That was the last straw.' : `${cap(this.temper)}: walks off ${Math.round(walk * 100)} times in 100.`)
    this.them(M.ANGER.wait, 'ANGER.wait', this.counter ? "It's their shop, so they stay. One chance to apologize." : `Stays for one apology, as ${100 - Math.round(walk * 100)} in 100 do.`)
    this.show(this.apologies())
  }
  storm(note) { this.them(M.ANGER.exit, 'ANGER.exit', note); this.end('walked') }

  // --- saying sorry ---

  /** The insult's own apology and three from the book, one of them always good enough for this temper. */
  apologies() {
    const own = this.me.grudges.at(-1)?.sorry
    const kinds = this.shuffle(Object.keys(M.SORRY).filter((k) => k !== 'own'))
    const good = kinds.find((k) => land(M.SORRY[k].land, this.temper) === 1)
    const bad = kinds.find((k) => land(M.SORRY[k].land, this.temper) === -1)
    const picked = own ? [good, bad, ...kinds.filter((k) => k !== good && k !== bad)].slice(0, 3) : [good, ...kinds.filter((k) => k !== good)].slice(0, 4)
    const list = picked.map((k) => ({ k, text: M.SORRY[k].say[Math.floor(this.rand() * M.SORRY[k].say.length)] }))
    if (own) list.push({ k: 'own', text: own })
    return this.shuffle(list).map(({ k, text }) => ({
      id: `sorry-${k}`, text, hint: ['makes it worse', 'may do', 'convinces'][land(M.SORRY[k].land, this.temper) + 1],
      run: () => { this.you(text, `SORRY.${k}`); this.apologize(land(M.SORRY[k].land, this.temper)) },
    }))
  }
  forgiven(note) { this.me.grudges.pop(); praise(this.me, 'sorry'); return this.move(REGARD.forgiven, note) }
  apologize(l) {
    if (l === 1 || (l === 0 && this.chance(0.5))) {
      this.them(M.ANGER.calm, 'ANGER.calm', this.forgiven(l === 1 ? 'That convinced them.' : 'That only half convinced them, and it was enough this time.'))
      return this.floor()
    }
    const why = l === 0 ? 'That only half convinced them, and it was not enough.' : `That made it worse: someone ${this.temper} hates ${TEMPERS[this.temper].hates}.`
    if (!this.counter) return this.storm(why)
    this.them(M.LATE_SORRY_NO, 'LATE_SORRY_NO', why)
    this.floor()
  }
  lateSorry(l) {
    this.asked.add('apology')
    if (l === 1 || (l === 0 && this.chance(0.5))) this.them(M.LATE_SORRY, 'LATE_SORRY', this.forgiven('They accept it.'))
    else this.them(M.LATE_SORRY_NO, 'LATE_SORRY_NO', 'Not yet. You can try again the next time you talk.')
    this.floor()
  }

  // --- the open floor ---

  show(options) { this.options = options }
  choices() { return this.options.map(({ id, text, hint }) => ({ id, text, hint })) }
  choose(id) {
    const o = this.options.find((x) => x.id === id)
    if (!o) throw new Error(`dialogue: no choice ${id} among ${this.options.map((x) => x.id)}`)
    o.run()
  }

  floor() {
    const { me, errand } = this
    const open = (f, i, a) => !this.asked.has(f.id) && a.findIndex((x) => x.id === f.id) === i
    const back = { id: 'bye', text: 'Goodbye.', run: () => this.goodbye() }
    const shop = WARES[this.role] && this.counter ? [{ id: 'shop', text: 'What do you sell?', run: () => { this.you('What do you sell?'); this.shop() } }] : []
    const give = this.bag.items().length ? [{ id: 'give', text: this.shopOnly ? 'I have something to sell.' : 'I have something for you...', run: () => this.giveMenu() }] : []
    if (this.shopOnly) return this.show([...shop, ...give, back])
    const sorry = me.regard < 0 && !this.asked.has('apology') && me.grudges.length ? [{ id: 'apology', text: 'I owe you an apology.', run: () => this.showSorry() }] : []
    const menus = [{ id: 'where', text: 'Where is...', run: () => this.whereMenu() }, { id: 'about', text: 'Tell me about...', run: () => this.aboutMenu() }]
    const word = errand?.lead.ask && !this.asked.has('errand') && (errand.id !== 'askword' || me.regard >= 0) ? [{ id: 'errand', text: this.mine(errand.lead.ask), run: () => this.takeUp() }] : []
    const room = Math.min(2 - word.length, MAX_CHOICES - 1 - word.length - menus.length - shop.length - give.length - sorry.length)
    // Small talk fills what the follow-ups leave: what you've never asked this person first (an `own` topic before the rest), and always one that would please them, so you can choose to be nice.
    const book = this.queue.some((f) => f.book) ? this.guide.book : null
    const queue = this.queue.filter(open).filter((f) => (f.book ? book !== null : this.fits(f))).slice(0, room), slots = room - queue.length
    const small = this.shuffle(smallFor(this.cast, this.who).filter((f) => (!f.when || f.when(this.ctx)) && this.fits(f)).filter(open))
    const before = (f) => me.used.some((id) => id.startsWith(`SMALL.${this.role}.${f.id}.`)), pleases = (f) => land(f.land, this.temper) > 0
    small.sort((a, b) => before(a) - before(b) || Boolean(b.own) - Boolean(a.own))
    const chat = small.slice(0, slots), kind = small.find(pleases)
    if (chat.length && kind && !chat.some(pleases)) chat[chat.length - 1] = kind
    const follow = [...queue, ...this.shuffle(chat)]
      .map((f) => ({ id: `ask-${f.id}`, text: this.mine(f.ask), hint: f.land && this.hint(f.land), run: () => (f.book ? this.whereBook(book, this.mine(f.ask), `${this.lead.id}.follow.${f.id}`) : this.followUp(f)) }))
    this.show([...shop, ...word, ...follow, ...menus, ...give, ...sorry, back])
  }

  /** The errand brought up by you: a message you have for them, or one you'd said you wouldn't take. */
  takeUp() {
    const { id, lead } = this.errand
    if (id === 'askword') { this.lead = this.errand; return this.reply(lead.replies.find((r) => r.id === 'yes'), id) }
    this.you(this.mine(lead.ask), `${id}.ask`)
    this.raise(id, lead)
  }

  followUp(f) {
    this.asked.add(f.id)
    const path = this.lead?.lead.follow?.[f.id] ? `${this.lead.id}.follow` : `SMALL.${this.role}`
    const l = f.land ? land(f.land, this.temper) : 0
    if (l < 0) { this.you(this.mine(f.ask), `${path}.${f.id}`); return this.insult(f, path, {}) }
    this.you(this.mine(f.ask), `${path}.${f.id}`)
    for (const id of (f.then ?? []).filter((id) => !this.asked.has(id)).reverse()) this.queue.unshift({ id, ...this.lead.lead.follow[id] })
    if (l > 0) this.please({ ...f, good: f.good ?? f.say }, path, {})
    else this.them(f.say ?? f.flat, `${path}.${f.id}`, 'A follow-up. It moves nothing.')
    this.answered()
  }

  /** After an answer: a warning when their patience runs out, one more, and then they go, with no hard feelings. */
  answered() {
    this.answers++
    if (this.counter || this.answers < TEMPERS[this.temper].patience) return this.floor()
    if (this.warned) { this.them(M.LEAVE, 'LEAVE', 'Time to get on. No hard feelings, and you can walk up to them again.'); return this.end('left') }
    this.warned = true
    this.them(M.WARN, 'WARN', `${this.answers} answers is what someone ${this.temper} has time for.`)
    this.floor()
  }

  goodbye() {
    this.you('Goodbye.')
    const b = this.me.regard < 0 ? 'cold' : this.me.regard > 0 ? 'warm' : 'ok'
    this.them(M.BYE[b], `BYE.${b}`, `Regard ${this.me.regard}.`)
    this.end('bye')
  }

  showSorry() {
    this.you('I owe you an apology.')
    this.show(this.apologies().map((o) => ({ ...o, run: () => { this.you(o.text, o.id); this.lateSorry(land(M.SORRY[o.id.slice(6)].land, this.temper)) } })))
  }

  /** A list too long for one screen, with the way back always on it. */
  list(items, page = 0) {
    const n = items.length > MAX_LIST - 1 ? MAX_LIST - 2 : MAX_LIST - 1
    const at = items.slice(page * n, (page + 1) * n)
    const next = items.length > n ? [{ id: 'more', text: 'Something else...', run: () => this.list(items, (page + 1) * n < items.length ? page + 1 : 0) }] : []
    this.show([...at, ...next, { id: 'back', text: 'Never mind.', run: () => this.floor() }])
  }

  /** Someone who dislikes you says no to your face, more often the more they dislike you. Never a lie. */
  refuses() {
    const odds = -this.me.regard / 3
    if (odds <= 0 || !this.chance(odds)) return false
    this.them(M.REFUSE, 'REFUSE', `Regard ${this.me.regard}: refuses ${Math.round(odds * 100)} times in 100. They say so; they never lie.`)
    this.counter ? this.floor() : this.end('walked')
    return true
  }

  // --- where is... ---

  whereMenu() {
    const places = ['smithy', 'potions', 'inn', 'farm', 'cave', 'castle', 'next'].filter((id) => this.cast.places[id] && id !== this.hereId)
    const people = this.known('@').filter((id) => id !== this.who), { places: rooms, book } = this.guide ?? { places: [], book: null }
    this.list([
      ...(this.guide === null ? [] : [{ id: 'room-here', text: 'Where are we now?', run: () => this.whereHere() }]),
      ...(book === null ? [] : [{ id: 'room-book', text: 'A floating rune book?', run: () => this.whereBook(book, 'Where can I find a rune book?', 'where.book') }]),
      ...rooms.map((r) => ({ id: `room-${r.id}`, text: `${cap(r.name)}?`, run: () => this.whereRoom(r) })),
      ...people.map((id) => ({ id: `who-${id}`, text: `${this.cast.person(id).name}?`, run: () => this.wherePerson(id) })),
      ...places.map((id) => ({ id: `place-${id}`, text: `${cap(this.cast.places[id].name)}?`, run: () => this.wherePlace(id) })),
    ].filter((o) => !this.asked.has(o.id)))
  }
  /** Whom of this cast you have heard of (`kind` '@'), or whose foxes ('fox@'), newest first. */
  known(kind) { return this.mem.knows.filter((k) => k.startsWith(kind) && this.cast.people[k.slice(kind.length)]).map((k) => k.slice(kind.length)).reverse() }
  /** What they can tell you of the way about their castle, or null in a town. */
  get guide() { return this.cast.guide === null ? null : this.cast.guide(this.who, this.scene.world.wards) }
  whereHere() {
    this.asked.add('room-here')
    this.you('Where are we now?', 'where.here')
    if (this.refuses()) return
    this.them(M.WHERE.room, 'WHERE.room', 'The room they stand in.', { room: this.guide.here })
    this.answered()
  }
  /** `book` is castle-ways.js bookHint's, as it was when the question was offered. */
  whereBook(book, asked, id) {
    this.asked.add('room-book').add('books')
    this.you(asked, id)
    if (this.refuses()) return
    this.them(M.WHERE.book[book.kind], `WHERE.book.${book.kind}`, 'A real book, not yet spent, with no shut ward in the way.', { where: book.where, Where: cap(book.where) })
    this.answered()
  }
  whereRoom({ id, name, way, ward }) {
    this.asked.add(`room-${id}`)
    this.you(`How do I get to ${name}?`, `where.${id}`)
    if (this.refuses()) return
    const kind = way === null ? 'inside' : way === 'near' ? 'near' : way === 'shut' ? 'shut' : 'route'
    this.them(M.WHERE[kind], `WHERE.${kind}`, ward === null ? "Walked out over the castle's real rooms and stairs." : 'A shut ward really bars the way.', { What: cap(name), what: name, ...(way && { way, Way: cap(way) }), ...(ward && { ward }) })
    this.answered()
  }
  wherePlace(id) {
    const { name, look } = this.cast.places[id], { text } = this.cast.way(this.from, this.cast.places[id])
    this.asked.add(`place-${id}`)
    this.you(`Where is ${name}?`, `where.${id}`)
    if (this.refuses()) return
    this.them(M.WHERE.place, 'WHERE.place', 'Worked out from the map.', { What: cap(name), what: name, way: text, Way: cap(text), look, Look: cap(look) })
    this.answered()
  }
  wherePerson(id) {
    const { cast } = this, { name, p, home } = cast.person(id)
    this.asked.add(`who-${id}`)
    this.you(`Where is ${name}?`, `where.${id}`)
    const lost = id === cast.child && this.scene.world.missing
    if (!lost && this.refuses()) return
    const more = { 'role:who': id, Who: name }, at = lost ? null : cast.locate(id, this.scene.hour)
    if (lost) this.them(this.who === cast.parent ? M.WHERE.lost.parent : M.WHERE.lost.any, `WHERE.lost.${this.who === cast.parent ? 'parent' : 'any'}`, `${cap(p.he)} is really gone, and really there.`, more)
    else if (at === null) this.them(M.WHERE.road, 'WHERE.road', `${name} is not in town.`, more)
    else if (this.guide !== null) {
      const room = this.guide.people[id]
      this.them(room === null ? M.WHERE.here : M.WHERE.post, room === null ? 'WHERE.here' : 'WHERE.post', `Where ${name} is posted.`, { ...more, ...(room && { room }) })
    } else if ((at.id !== null && at.id === this.hereId) || Math.hypot(at.x - this.from.x, at.z - this.from.z) < 12) this.them(M.WHERE.here, 'WHERE.here', `${name} is here at this hour.`, more)
    else {
      const { text } = cast.way(this.from, at), way = { way: text, Way: cap(text) }
      if (at.id === null) this.them(M.WHERE.out, 'WHERE.out', `Where ${name} really is.`, { ...more, ...way })
      else {
        // Nobody says "Halvard's house" of the man's own home, or of their own.
        const { of, name: place } = cast.places[at.id], said = of === this.who ? 'my house' : at.id === home && of === id ? 'home' : place
        this.them(M.WHERE.person, 'WHERE.person', `Where ${name} really is at this hour.`, { ...more, ...way, at: said, At: cap(said) })
      }
    }
    this.answered()
  }

  // --- tell me about... ---

  aboutMenu() {
    const topics = this.mem.knows.filter((k) => TOPICS[k]).reverse()
    this.list([
      ...this.known('@').filter((id) => id !== this.who).map((id) => ({ id: `about-@${id}`, text: this.cast.person(id).name, run: () => this.aboutPerson(id) })),
      ...this.known('fox@').map((id) => ({ id: `about-fox@${id}`, text: `${this.cast.foxes[id].name} the fox`, run: () => this.aboutTopic('fox', id) })),
      ...topics.map((k) => ({ id: `about-${k}`, text: cap(TOPICS[k].ask), run: () => this.aboutTopic(k) })),
    ].filter((o) => !this.asked.has(o.id)))
  }
  /** `owner`, for the fox topic, is whose farm it comes to. */
  aboutTopic(k, owner = null) {
    const t = TOPICS[k], { cast } = this, fox = cast.foxes[owner], key = owner === null ? k : `${k}@${owner}`
    const more = owner === null ? {} : { 'role:owner': owner, fox: fox.name, mark: fox.mark, markSmall: fox.small }
    this.asked.add(`about-${key}`)
    this.you(`Tell me about ${owner === null ? t.ask : `${fox.name} the fox`}.`, `about.${k}`)
    if (this.refuses()) return
    const source = `In the game: ${t.real.file}, ${t.real.what}.${t.real.build ? ` Needs building: ${t.real.build}.` : ''}`
    if (this.who === cast.parent && this.scene.world.missing) { this.them(M.WORRIED, 'WORRIED', 'Their child is missing.'); return this.answered() }
    if (cast.kind === 'castle' && t.castle) this.them(t.castle, `about.${k}.castle`, source)
    else if (t.who && !t.who.some((r) => cast.is(this.who, r))) {
      const expert = [t.expert, ...t.who].map((r) => cast.who(r)).find((id) => id !== null && id !== this.who) ?? null
      if (expert === null) this.them(M.NOBODY, 'NOBODY', `Nobody in ${cast.name} knows.`)
      else {
        this.them(M.DUNNO, 'DUNNO', `Outside a ${this.p.trade}'s knowledge, so they name someone who does know.`, { 'role:expert': expert })
      }
    } else if (t.trust && this.me.regard < REGARD.trust) this.them(M.UNTRUSTED, 'UNTRUSTED', `Told only at regard ${REGARD.trust} or better.`)
    else if (owner === this.who) this.them(t.self, `about.${k}.self`, source, more)
    else if (t.byWorld) { const w = t.byWorld(this.scene.world); this.them(t.say[w], `about.${k}.say.${w}`, source) } else this.them(t.say, `about.${k}.say`, source, more)
    this.answered()
  }
  aboutPerson(id) {
    const { cast } = this, { name, temper, role, p } = cast.person(id)
    this.asked.add(`about-@${id}`)
    this.you(`Tell me about ${name}.`, `about.${role}`)
    if (this.refuses()) return
    const who = { 'role:who': id }
    if (role === 'child') {
      const how = id !== cast.child || !this.scene.world.missing ? 'home' : this.who === cast.parent ? 'own' : 'missing'
      this.them(ABOUT_CHILD[how], `ABOUT_CHILD.${how}`, how === 'home' ? `${cap(p.he)} is in town.` : `${cap(p.he)} is really gone.`, who)
    } else {
      this.them(ABOUT_TRADE[role], `ABOUT_TRADE.${role}`, 'What they really do.', who)
      if (id === cast.parent) this.them(ABOUT_PARENT, 'ABOUT_PARENT', 'Whose boy he is.', who)
      this.them(ABOUT_TEMPER[temper], `ABOUT_TEMPER.${temper}`, `True, and useful: ${name} is ${temper}.`, who)
    }
    this.answered()
  }

  // --- I have something for you... ---

  giveMenu() {
    const carry = this.bag.items()
    const buys = (i) => ITEMS[i].buyers?.includes(this.role)
    const items = [...new Set(carry)].filter((i) => !this.shopOnly || buys(i))
    this.list(items.map((i) => ({ id: `give-${i}`, text: cap(ITEMS[i].name) + (carry.filter((x) => x === i).length > 1 ? ` (you have ${carry.filter((x) => x === i).length})` : ''), run: () => this.hand(i) })))
  }
  hand(i) {
    const it = ITEMS[i]
    this.stage(`You hold out ${it.name}.`)
    if (!it.buyers?.includes(this.role)) return this.gift(i)
    const price = { price: coins(it.price), Price: cap(coins(it.price)) }
    const inShop = !WARES[this.role] || this.counter
    if (inShop) this.them(this.me.regard < 0 ? DEAL.rude : DEAL.offer, this.me.regard < 0 ? 'DEAL.rude' : 'DEAL.offer', `The game's price. ${cap(this.p.trade)}s buy these.`, price)
    else this.them(DEAL.later, 'DEAL.later', 'Buys only in their own shop.', price)
    const say = (k, run) => ({ id: k, text: DEAL.replies[k], run: () => { this.you(DEAL.replies[k], `DEAL.${k}`); run() } })
    this.show([
      ...(inShop ? [say('deal', () => { this.hands({ [i]: 1 }, { coin: it.price }); this.them(DEAL.done, 'DEAL.done', `You have ${this.bag.coins} coins.`); this.floor() })] : []),
      ...(this.shopOnly ? [] : [say('gift', () => this.gift(i))]),
      say('no', () => { this.them(DEAL.no, 'DEAL.no', 'No hard feelings.'); this.floor() }),
    ])
  }
  /** Hands over what they were just shown to have. */
  hands(take, give = {}) {
    const why = this.bag.trade(take, give)
    if (why) throw new Error(`dialogue: ${why} of ${JSON.stringify(take)}, which was just held out`)
  }
  gift(i) {
    const { welcome, by, pool, path } = giftOf(i, this.p, this.temper, this.me.regard, this.gifts > 0)
    // Before it leaves her pack, where the scene reads which wreath it is.
    this.hung = i === 'wreath' && this.scene.hang !== undefined && this.scene.hang()
    this.hands({ [i]: 1 })
    if (this.hung) this.scene.world.doors = 'hung'
    const note = !welcome ? 'Not a gift anyone wants. No harm done.' : this.move(by, ITEMS[i].worth === 'rare' ? 'A rare gift.' : 'A small gift.')
    if (welcome) {
      this.gifts++
      praise(this.me, this.hung ? 'hung' : 'gave')
    }
    this.them(pool, path, note)
    this.floor()
  }

  // --- the shop ---

  shop() {
    const rude = this.me.regard < 0
    this.them(rude ? SHOP_SAY.offerRude : SHOP_SAY.offer, rude ? 'SHOP.offerRude' : 'SHOP.offer', `You have ${this.bag.coins} coins. They serve you whatever they think of you.`)
    this.show([
      ...WARES[this.role].map((w) => ({ id: `buy-${w.id}`, text: w.ask, run: () => this.price(w, rude) })),
      { id: 'nothing', text: 'Nothing today.', run: () => { this.you('Nothing today.'); this.them(SHOP_SAY.nothing, 'SHOP.nothing'); this.floor() } },
    ])
  }
  /** They name the price only once you ask after the thing, as a shopkeeper would. */
  price(w, rude) {
    const price = priceOf(w)
    this.you(w.ask, `price.${w.id}`)
    this.them(rude ? SHOP_SAY.priceRude : SHOP_SAY.price, rude ? 'SHOP.priceRude' : 'SHOP.price', "The game's price.", { price, Price: cap(price) })
    this.show([
      { id: 'take', text: "I'll take it.", run: () => this.buy(w, rude) },
      { id: 'other', text: 'What else do you have?', run: () => { this.you('What else do you have?'); this.shop() } },
      { id: 'nothing', text: 'Not today.', run: () => { this.you('Not today.'); this.them(SHOP_SAY.nothing, 'SHOP.nothing'); this.floor() } },
    ])
  }
  buy(w, rude) {
    this.you("I'll take it.", `buy.${w.id}`)
    const take = { coin: w.coins, ...(w.bogiron && { bogiron: w.bogiron }), ...(w.firestone && { firestone: w.firestone }) }
    const why = this.bag.trade(take, { [w.id]: 1 }), note = `You have ${this.bag.coins} coins.`
    if (why === 'short') this.them(SHOP_SAY.short, 'SHOP.short', note, { price: priceOf(w) })
    else if (why === 'full') this.them(SHOP_SAY.full, 'SHOP.full', note)
    else this.them(rude ? SHOP_SAY.soldRude : SHOP_SAY.sold, rude ? 'SHOP.soldRude' : 'SHOP.sold', note)
    this.floor()
  }
}

/** Adds what a said `text` names to what the player can ask about, and notes it in `log`. `heard` holds the ids of the people named. */
export function learn(mem, cast, text, heard, log) {
  const found = [
    ...[...heard].map((id) => [`@${id}`, cast.person(id).name]),
    ...Object.entries(cast.foxes).filter(([, f]) => new RegExp(`\\b${f.name}\\b`).test(text)).map(([id, f]) => [`fox@${id}`, `${f.name} the fox`]),
    ...Object.entries(TOPICS).filter(([, t]) => t.words?.test(text)).map(([k, t]) => [k, t.ask]),
  ]
  for (const [k, name] of found) {
    if (mem.knows.includes(k)) continue
    mem.knows.push(k)
    log.push({ who: 'learn', text: `You can now ask about ${name}.` })
  }
}
