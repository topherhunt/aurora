// One talk with one person: what they say, what you may say back, and what it does to how they regard you (design/51-dialogue.md). A page or the headset drives it with `choices()` and `choose(id)` and shows `log`.
// The words are in book/; this holds the rules. Three-free, and the same seed and the same choices give the same talk.
import { mulberry32 } from '../../sim/mathx.js'
import { hash32 } from '../../sim/score.js'
import { TEMPERS, REGARD, band } from './temper.js'
import { PEOPLE, PLACES, SETTING, whereabouts, way, fill } from './town.js'
import * as M from './book/moments.js'
import { LEADS, CAUGHT, GRUDGE } from './book/leads.js'
import { TOPICS, ABOUT_TRADE, ABOUT_TEMPER, ABOUT_CHILD, SMALL } from './book/topics.js'
import { ITEMS, WARES, SHOP_SAY, DEAL, GIFT } from './book/goods.js'

const MAX_CHOICES = 6, MAX_LIST = 8
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const land = (map, temper) => map[temper] ?? map.any
const WORDS = { 0: 'no', 1: 'one', 3: 'three', 5: 'five', 15: 'fifteen', 30: 'thirty', 40: 'forty', 50: 'fifty', 60: 'sixty', 100: 'a hundred' }
const coins = (n) => `${WORDS[n]} coins`
const priceOf = (w) => coins(w.coins) + (w.bogiron ? ` and ${WORDS[w.bogiron]} lumps of bog iron` : '') + (w.firestone ? ' and a firestone' : '')

// --- what is remembered -------------------------------------------------------------------------------------------------------

/** All that one player's talks leave behind. `knows` holds topic ids, and `@role` for people they have heard of. */
export const newMemory = () => ({ day: 1, coins: 60, carry: [], knows: ['striders', 'caves', 'yule'], people: {} })

/** What `role` holds about the player. */
export function person(mem, role) {
  mem.people[role] ??= { regard: 0, met: false, used: [], leads: [], grudges: [], deeds: [], verse: null }
  return mem.people[role]
}

/** A day passes: every dislike softens by one, and a dislike that is gone takes its grudges with it. */
export function nextDay(mem) {
  mem.day++
  for (const p of Object.values(mem.people)) {
    if (p.regard < 0) p.regard++
    if (p.regard >= 0) p.grudges = []
  }
}

/** Everything `role` can hold against you: the replies in the book that insult `temper`, on what they'd raise on any day, or when you first met. */
export function insultsFor(role, temper) {
  const from = Object.entries(LEADS).filter(([id, l]) => (l.who === null || l.who.includes(role)) && (!l.when || id === 'newcomer') && !l.friend).flatMap(([, l]) => l.replies)
  return [...from, ...SMALL[role]].filter((r) => r.grudge && !/\{/.test(r.sorry) && land(r.land, temper) === -1)
}

/** Starts `role` off at `regard`, with a real reason behind a dislike. For the mock-up's pickers. */
export function setRegard(mem, role, temper, regard, seed) {
  const p = person(mem, role)
  p.regard = regard
  p.met = p.met || regard !== 0
  if (regard >= 0) { p.grudges = []; return }
  if (p.grudges.length) return
  const all = insultsFor(role, temper)
  const r = all[hash32(seed, 77) % all.length]
  p.grudges.push({ text: r.grudge, gossip: r.gossip ?? null, sorry: r.sorry, day: 0 })
}

// --- where a person can be met --------------------------------------------------------------------------------------------------

/** The kinds of place `role` can be met in. Nobody lives apart from the inn or the potion shop's counter. */
export function placesFor(role) {
  const p = PEOPLE[role]
  if (p.away === 'road') return ['road', 'inn']
  if (p.away === 'castle') return ['castle']
  const atInn = p.at === 'inn'
  return ['street', ...(atInn && !p.shop ? [] : ['work']), ...(atInn && p.shop ? [] : ['inn']), ...(['inn', 'potions'].includes(p.home) ? [] : ['home'])]
}

/** Leads `ctx.who` could raise now, unseen first; `strict` leaves out those already raised. */
export function leadsFor(ctx, strict = true) {
  const place = ctx.place === 'home' ? 'street' : ctx.place
  return Object.keys(LEADS).filter((id) => {
    const l = LEADS[id]
    return (l.who === null || l.who.includes(ctx.who)) && (l.where === null || l.where.includes(place)) && (!l.when || l.when(ctx)) &&
      (!l.friend || ctx.mem.regard >= REGARD.friend) && !(strict && ctx.mem.leads.includes(id))
  })
}

// --- a talk -----------------------------------------------------------------------------------------------------------------------

/**
 * `scene`: { who, temper?, start: 'them' | 'you', place, hour, weather, sword, hurt, world: { tree, missing, dragon, strider, trespass }, lead?: a LEADS id, overheard?: 'you' | 'other', seed }.
 * `log` holds { who: 'them' | 'you' | 'stage' | 'learn', text, id?, note? }: `id` names the line in the book and `note` says why it was said, which only the mock-up shows.
 * `over` is null, or how it ended: 'bye' | 'left' (had to go) | 'walked' (insulted) | 'thrown' (out of the house) | 'shut' | 'avoid'.
 */
export class Talk {
  constructor(scene, mem) {
    this.scene = scene
    this.mem = mem
    this.who = scene.who
    this.p = PEOPLE[scene.who]
    this.temper = scene.temper ?? this.p.temper
    this.me = person(mem, scene.who)
    this.rand = mulberry32(hash32(scene.seed, mem.day, this.me.used.length))
    this.log = []
    this.over = null
    this.options = []
    this.queue = []
    this.asked = new Set()
    this.gifts = 0
    this.answers = 0
    this.warned = false
    this.lead = null
    // A shopkeeper in their own shop serves anyone, so they never walk off and never refuse a sale.
    this.counter = this.p.shop === true && scene.place === 'work'
    this.hereId = scene.place === 'work' ? this.p.at : scene.place === 'home' ? this.p.home : typeof SETTING[scene.place] === 'string' ? SETTING[scene.place] : null
    this.from = this.hereId ? PLACES[this.hereId] : SETTING[scene.place]
    const { he, him, his } = this.p.p
    this.more = { self: this.p.name, 'self.trade': this.p.trade, 'self.he': he, 'self.him': him, 'self.his': his }
    this.begin()
  }

  get ctx() {
    const { who, temper, me } = this, { place, hour, weather, hurt, world } = this.scene
    return { who, temper, place, hour, weather, hurt, world, carry: this.mem.carry, mem: me }
  }
  get shopOnly() { return this.counter && this.me.regard <= REGARD.shut }

  // --- saying ---

  chance(p) { return this.rand() < p }
  shuffle(list) {
    const a = [...list]
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
    return a
  }
  /** Whether a line would have them say their own name as if it were another's. */
  namesSelf(text, more) { return [...text.matchAll(/\{([a-z]+)[.}]/g)].some(([, k]) => (more[`role:${k}`] ?? k) === this.who && !(k in more) && !(k === 'inn' && /\{inn\.(way|dir|place)/.test(text))) }

  /**
   * A line of `pool`, the ones they've said least recently first. A pool is an array, or arrays by temper beside an `any`, which
   * a temper with fewer than two lines of its own also draws from, so nobody has only one thing to say.
   */
  pick(pool, path, more) {
    const usable = (lines = [], key) => lines.map((l, i) => ({ id: `${path}${key && `.${key}`}.${i}`, text: l.say ?? l, when: l.when })).filter((l) => (!l.when || l.when(this.ctx)) && !this.namesSelf(l.text, more))
    const ok = Array.isArray(pool) ? usable(pool, '') : usable(pool[this.temper], this.temper)
    if (!Array.isArray(pool) && ok.length < 2) ok.push(...usable(pool.any, 'any'))
    if (ok.length) {
      let fresh = ok.filter((l) => !this.me.used.includes(l.id))
      if (!fresh.length) {
        const last = this.me.used.filter((id) => ok.some((l) => l.id === id)).at(-1)
        this.me.used = this.me.used.filter((id) => !ok.some((l) => l.id === id))
        fresh = ok.length > 1 ? ok.filter((l) => l.id !== last) : ok
      }
      const l = fresh[Math.floor(this.rand() * fresh.length)]
      this.me.used.push(l.id)
      return l
    }
    throw new Error(`dialogue: nothing for ${this.who} (${this.temper}) to say at ${path}`)
  }

  /** They say a line; what it names, you can ask about from then on. */
  them(pool, path, note = '', more = {}) {
    const all = { ...this.more, ...more }
    const l = this.pick(pool, path, all)
    const heard = new Set()
    const text = fill(l.text, { speaker: this.who, from: this.from, more: all, heard })
    this.log.push({ who: 'them', id: l.id, text, note })
    learn(this.mem, text, heard, this.log)
    return text
  }
  you(text, id = null) { this.log.push({ who: 'you', id, text }) }
  stage(text) { this.log.push({ who: 'stage', text }) }

  /** Moves their regard and returns "why. Regard a to b." for the curtain. */
  move(by, why) {
    const was = this.me.regard
    this.me.regard = Math.max(REGARD.min, Math.min(REGARD.max, was + by))
    return this.me.regard === was ? `${why} Regard stays ${was}.` : `${why} Regard ${was} to ${this.me.regard}.`
  }

  end(how) { this.over = how; this.options = [] }

  // --- opening ---

  begin() {
    const { me, scene } = this
    const { name } = this.p
    const met = me.met
    const missing = this.who === 'parent' && scene.world.missing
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
    if (scene.start === 'them') {
      if (me.regard < 0 && (shut || !me.grudges.length)) { this.stage(`${name} sees you coming, and crosses over to be somewhere else.`); return this.end('avoid') }
      if (me.regard < 0) return this.raise('grudge', GRUDGE, { grudge: me.grudges.at(-1).text })
      const id = scene.lead ?? this.chooseLead()
      if (id) return this.raise(id, LEADS[id])
    }
    if (shut) { this.them(M.SHUT, 'SHUT', `Regard ${me.regard}: they will not talk to you.`); return this.end('shut') }
    this.greet(met)
  }

  chooseLead() {
    const all = leadsFor(this.ctx).length ? leadsFor(this.ctx) : leadsFor(this.ctx, false)
    // What is happening right now comes before small news, and a friend's secret before a stranger's question.
    const now = all.filter((id) => ['hurt', 'chanterelle', 'dragon', 'strider', 'trespass'].includes(id))
    const secrets = all.filter((id) => LEADS[id].friend)
    const from = now.length ? now : secrets.length && this.chance(0.6) ? secrets : all.filter((id) => !LEADS[id].friend)
    return from.length ? from[Math.floor(this.rand() * from.length)] : null
  }

  greet(met) {
    const { me, scene } = this
    const outdoors = scene.place === 'street' || scene.place === 'road'
    const b = band({ ...me, met })
    const about = `Regard ${me.regard}${met ? '' : ', first meeting'}, ${this.temper}.`
    const when = scene.hurt ? 'hurt' : outdoors && scene.weather !== 'clear' ? scene.weather : scene.hour === 'night' ? 'night' : null
    if (scene.overheard) this.them(M.OVERHEARD[scene.overheard], `OVERHEARD.${scene.overheard}`, 'You were listening in.')
    else if (me.verse && me.verse.day < this.mem.day && me.regard >= 0) { this.them(M.VERSE, 'VERSE', 'You gave him this line on another day.', { verse: me.verse.text }); me.verse = null }
    else if (when && b !== 'cold' && this.chance(when === 'hurt' ? 0.8 : 0.4)) this.them(M.GREET_WHEN[when], `GREET_WHEN.${when}`, `${about} Said because of: ${when}.`)
    else this.them(M.GREET[b], `GREET.${b}`, about)
    this.floor()
  }

  // --- their topic, and what you say to it ---

  raise(id, lead, more = {}) {
    this.lead = { id, lead }
    if (LEADS[id]) this.me.leads.push(id)
    for (const [slot, options] of Object.entries(lead.slots ?? {})) {
      const [said, small, wrong] = options[Math.floor(this.rand() * options.length)]
      Object.assign(this.more, { [slot]: said, [`${slot}Small`]: small, [`${slot}Right`]: said, [`${slot}Wrong`]: wrong })
    }
    if (this.scene.start === 'them' && id !== 'caught') this.stage(`${this.p.name} comes up to you.`)
    const said = this.them(lead.say, `${id}.say`, `${lead.title}. In the game: ${lead.real.file}, ${lead.real.what}.${lead.real.build ? ` Needs building: ${lead.real.build}.` : ''}`, more)
    this.show(this.replies(lead, said).map((r) => ({ id: r.id, text: this.mine(r.say), hint: this.hint(r.land), run: () => this.reply(r, id, more) })))
  }

  /** Up to four replies, always one that is safe with this temper and one that is not, when the book has them. */
  replies(lead, said) {
    const all = this.shuffle(lead.replies.filter((r) => !r.notFor?.includes(this.who) && (!r.needs || said.includes(r.needs))))
    const must = [all.find((r) => land(r.land, this.temper) >= 0), all.find((r) => land(r.land, this.temper) < 0)].filter(Boolean)
    return this.shuffle([...must, ...all.filter((r) => !must.includes(r))].slice(0, 4))
  }
  mine(text) { return fill(text, { speaker: null, from: this.from, more: this.more }) }
  hint(map) { return ['insults', 'neither', 'pleases'][land(map, this.temper) + 1] }

  reply(r, path, more = {}) {
    this.you(this.mine(r.say ?? r.ask), `${path}.${r.id}`)
    const l = land(r.land, this.temper)
    // An answer to being told off, or an apology made in words of the book.
    if (r.sorry === true) return this.lateSorry(l)
    this.queue.unshift(...(l < 0 ? [] : (r.then ?? []).filter((id) => !this.asked.has(id)).map((id) => ({ id, ...this.lead.lead.follow[id] }))))
    if (r.verse && l >= 0) this.me.verse = { text: r.verse, day: this.mem.day }
    if (l < 0) return this.insult(r, path, more)
    if (l > 0) this.please(r, path, more)
    else this.them(r.flat, `${path}.${r.id}.flat`, `Neither pleases nor insults someone ${this.temper}.`, more)
    if (r.leave) return this.end('left')
    this.floor()
  }

  please(r, path, more) {
    const why = `Pleased: someone ${this.temper} likes ${TEMPERS[this.temper].likes}.`
    if (r.deed) this.me.deeds.push({ text: r.deed, gossip: r.praise })
    this.them(r.good, `${path}.${r.id}.good`, this.move(REGARD.please, why), more)
  }

  insult(r, path, more) {
    const { me } = this
    const { walk, hates } = TEMPERS[this.temper]
    const note = this.move(REGARD.insult, `Insulted: someone ${this.temper} hates ${hates}.`)
    if (r.grudge) me.grudges.push({ text: r.grudge, gossip: r.gossip ?? null, sorry: r.sorry ? this.mine(r.sorry) : null, day: this.mem.day })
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
  forgiven(note) { this.me.grudges.pop(); return this.move(REGARD.forgiven, note) }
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
    const { me, mem } = this
    const open = (f, i, a) => !this.asked.has(f.id) && a.findIndex((x) => x.id === f.id) === i
    const back = { id: 'bye', text: 'Goodbye.', run: () => this.goodbye() }
    const shop = WARES[this.who] && this.counter ? [{ id: 'shop', text: 'What do you sell?', run: () => { this.you('What do you sell?'); this.shop() } }] : []
    const give = mem.carry.length ? [{ id: 'give', text: this.shopOnly ? 'I have something to sell.' : 'I have something for you...', run: () => this.giveMenu() }] : []
    if (this.shopOnly) return this.show([...shop, ...give, back])
    const sorry = me.regard < 0 && !this.asked.has('apology') && me.grudges.length ? [{ id: 'apology', text: 'I owe you an apology.', run: () => this.showSorry() }] : []
    const menus = [{ id: 'where', text: 'Where is...', run: () => this.whereMenu() }, { id: 'about', text: 'Tell me about...', run: () => this.aboutMenu() }]
    const room = Math.min(2, MAX_CHOICES - 1 - menus.length - shop.length - give.length - sorry.length)
    // Small talk fills what the follow-ups leave, one that would please them first in line, so you can always choose to be nice.
    const queue = this.queue.filter(open).slice(0, room), small = this.shuffle(SMALL[this.who].filter((f) => !f.when || f.when(this.scene.world)).filter(open))
    small.sort((a, b) => (land(b.land, this.temper) > 0) - (land(a.land, this.temper) > 0))
    const follow = [...queue, ...this.shuffle(small.slice(0, room - queue.length))]
      .map((f) => ({ id: `ask-${f.id}`, text: this.mine(f.ask), hint: f.land && this.hint(f.land), run: () => this.followUp(f) }))
    this.show([...shop, ...follow, ...menus, ...give, ...sorry, back])
  }

  followUp(f) {
    this.asked.add(f.id)
    const path = this.lead?.lead.follow?.[f.id] ? `${this.lead.id}.follow` : `SMALL.${this.who}`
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
    const n = items.length > MAX_LIST ? MAX_LIST - 1 : MAX_LIST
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
    const places = ['smithy', 'potions', 'inn', 'farm', 'cave', 'castle', 'next'].filter((id) => id !== this.hereId)
    const people = this.mem.knows.filter((k) => k[0] === '@' && k.slice(1) !== this.who).map((k) => k.slice(1))
    this.list([
      ...people.map((r) => ({ id: `who-${r}`, text: `${PEOPLE[r].name}?`, run: () => this.wherePerson(r) })),
      ...places.map((id) => ({ id: `place-${id}`, text: `${cap(PLACES[id].name)}?`, run: () => this.wherePlace(id) })),
    ].filter((o) => !this.asked.has(o.id)))
  }
  wherePlace(id) {
    const { name, look } = PLACES[id], { text } = way(this.from, id)
    this.asked.add(`place-${id}`)
    this.you(`Where is ${name}?`, `where.${id}`)
    if (this.refuses()) return
    this.them(M.WHERE.place, 'WHERE.place', 'Worked out from the map.', { What: cap(name), what: name, way: text, Way: cap(text), look, Look: cap(look) })
    this.answered()
  }
  wherePerson(role) {
    const { name, p, away, home } = PEOPLE[role]
    this.asked.add(`who-${role}`)
    this.you(`Where is ${name}?`, `where.${role}`)
    const lost = role === 'child' && this.scene.world.missing
    if (!lost && this.refuses()) return
    const id = away === 'castle' ? 'castle' : whereabouts(role, this.scene.hour)
    const more = { Who: name, who: name, him: p.him, He: cap(p.he) }
    if (lost) this.them(this.who === 'parent' ? M.WHERE.lost.parent : M.WHERE.lost.any, `WHERE.lost.${this.who === 'parent' ? 'parent' : 'any'}`, 'He is really gone, and really in the cave.', more)
    else if (id === null) this.them(M.WHERE.road, 'WHERE.road', 'He is on the road, not in town.', more)
    else if (id === this.hereId) this.them(M.WHERE.here, 'WHERE.here', `${name} is here at this hour.`, more)
    else {
      // Nobody says "Halvard's house" of the man's own home, or of their own.
      const at = PLACES[id].of === this.who ? 'my house' : id === home && PLACES[id].of === role ? 'home' : PLACES[id].name, { text } = way(this.from, id)
      this.them(M.WHERE.person, 'WHERE.person', `Where ${name} really is at this hour.`, { ...more, at, At: cap(at), way: text, Way: cap(text) })
    }
    this.answered()
  }

  // --- tell me about... ---

  aboutMenu() {
    const known = this.mem.knows.filter((k) => k !== `@${this.who}`).reverse()
    this.list(known.map((k) => k[0] === '@' ? { id: `about-${k}`, text: `${PEOPLE[k.slice(1)].name}`, run: () => this.aboutPerson(k.slice(1)) } : { id: `about-${k}`, text: cap(TOPICS[k].ask), run: () => this.aboutTopic(k) })
      .filter((o) => !this.asked.has(o.id)))
  }
  aboutTopic(k) {
    const t = TOPICS[k]
    this.asked.add(`about-${k}`)
    this.you(`Tell me about ${t.ask}.`, `about.${k}`)
    if (this.refuses()) return
    const source = `In the game: ${t.real.file}, ${t.real.what}.${t.real.build ? ` Needs building: ${t.real.build}.` : ''}`
    if (this.who === 'parent' && this.scene.world.missing && k !== 'caves') { this.them(M.WORRIED, 'WORRIED', 'His boy is missing.'); return this.answered() }
    if (t.who && !t.who.includes(this.who)) this.them(M.DUNNO, 'DUNNO', `Outside a ${this.p.trade}'s knowledge, so they name someone who does know.`, { expert: PEOPLE[t.expert].name, 'role:expert': t.expert })
    else if (t.trust && this.me.regard < REGARD.trust) this.them(M.UNTRUSTED, 'UNTRUSTED', `Told only at regard ${REGARD.trust} or better.`)
    else if (t.self?.role === this.who) this.them(t.self.any, `about.${k}.self`, source)
    else if (t.byWorld) { const w = t.byWorld(this.scene.world); this.them(t.say[w], `about.${k}.say.${w}`, source) } else this.them(t.say, `about.${k}.say`, source)
    this.meets(t)
    this.answered()
  }
  /** Being sent to an expert makes the expert someone you know of. */
  meets(t) {
    if (t.who && !t.who.includes(this.who)) learn(this.mem, '', new Set([t.expert]), this.log)
  }
  aboutPerson(role) {
    const { name, temper } = PEOPLE[role]
    this.asked.add(`about-@${role}`)
    this.you(`Tell me about ${name}.`, `about.${role}`)
    if (this.refuses()) return
    const who = { 'role:who': role }
    if (role === 'child') {
      const how = !this.scene.world.missing ? 'home' : this.who === 'parent' ? 'own' : 'missing'
      this.them(ABOUT_CHILD[how], `ABOUT_CHILD.${how}`, how === 'home' ? 'He is in town.' : 'He is really gone.', who)
    } else {
      this.them(ABOUT_TRADE[role], `ABOUT_TRADE.${role}`, 'What they really do.', who)
      this.them(ABOUT_TEMPER[temper], `ABOUT_TEMPER.${temper}`, `True, and useful: ${name} is ${temper}.`, who)
    }
    this.answered()
  }

  // --- I have something for you... ---

  giveMenu() {
    const { carry } = this.mem
    const buys = (i) => ITEMS[i].buyers?.includes(this.who)
    const items = [...new Set(carry)].filter((i) => !this.shopOnly || buys(i))
    this.list(items.map((i) => ({ id: `give-${i}`, text: cap(ITEMS[i].name) + (carry.filter((x) => x === i).length > 1 ? ` (you have ${carry.filter((x) => x === i).length})` : ''), run: () => this.hand(i) })))
  }
  drop(i) { this.mem.carry.splice(this.mem.carry.indexOf(i), 1) }
  hand(i) {
    const it = ITEMS[i]
    this.stage(`You hold out ${it.name}.`)
    if (!it.buyers?.includes(this.who)) return this.gift(i)
    const price = { price: coins(it.price), Price: cap(coins(it.price)) }
    const inShop = !WARES[this.who] || this.counter
    if (inShop) this.them(this.me.regard < 0 ? DEAL.rude : DEAL.offer, this.me.regard < 0 ? 'DEAL.rude' : 'DEAL.offer', `The game's price. ${cap(this.p.trade)}s buy these.`, price)
    else this.them(DEAL.later, 'DEAL.later', 'Buys only in their own shop.', price)
    const say = (k, run) => ({ id: k, text: DEAL.replies[k], run: () => { this.you(DEAL.replies[k], `DEAL.${k}`); run() } })
    this.show([
      ...(inShop ? [say('deal', () => { this.drop(i); this.mem.coins += it.price; this.them(DEAL.done, 'DEAL.done', `You have ${this.mem.coins} coins.`); this.floor() })] : []),
      ...(this.shopOnly ? [] : [say('gift', () => this.gift(i))]),
      say('no', () => { this.them(DEAL.no, 'DEAL.no', 'No hard feelings.'); this.floor() }),
    ])
  }
  gift(i) {
    const { worth } = ITEMS[i], { me } = this
    const things = GIFT.things[i]
    const role = things?.[this.who]
    const welcome = worth === 'odd' ? (i === 'spider' ? Boolean(things[this.temper]) : Boolean(role)) : true
    this.drop(i)
    const by = !welcome ? 0 : worth === 'rare' ? REGARD.rare : REGARD.common
    const again = this.gifts > 0
    const cold = me.regard < 0
    const note = !welcome ? 'Not a gift anyone wants. No harm done.' : this.move(by, worth === 'rare' ? 'A rare gift.' : 'A small gift.')
    if (welcome) this.gifts++
    if (worth === 'odd') this.them(role ?? things, role ? `GIFT.${i}.${this.who}` : `GIFT.${i}`, note)
    else if (again) this.them(GIFT.again, 'GIFT.again', note)
    else if (cold) this.them(GIFT.cold, 'GIFT.cold', note)
    else if (role || things?.[this.temper] || things?.any) this.them(role ?? things, role ? `GIFT.${i}.${this.who}` : `GIFT.${i}`, note)
    else this.them(GIFT[worth], `GIFT.${worth}`, note)
    this.floor()
  }

  // --- the shop ---

  shop() {
    const rude = this.me.regard < 0
    this.them(rude ? SHOP_SAY.offerRude : SHOP_SAY.offer, rude ? 'SHOP.offerRude' : 'SHOP.offer', `You have ${this.mem.coins} coins. They serve you whatever they think of you.`)
    this.show([
      ...WARES[this.who].map((w) => ({ id: `buy-${w.id}`, text: w.ask, run: () => this.price(w, rude) })),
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
    const { mem } = this
    const has = (i) => mem.carry.filter((x) => x === i).length
    this.you("I'll take it.", `buy.${w.id}`)
    if (mem.coins < w.coins || has('bogiron') < (w.bogiron ?? 0) || has('firestone') < (w.firestone ?? 0)) this.them(SHOP_SAY.short, 'SHOP.short', `You have ${mem.coins} coins, ${has('bogiron')} bog iron, ${has('firestone')} firestone.`, { price: priceOf(w) })
    else {
      mem.coins -= w.coins
      for (let k = 0; k < (w.bogiron ?? 0); k++) this.drop('bogiron')
      for (let k = 0; k < (w.firestone ?? 0); k++) this.drop('firestone')
      if (w.gives) mem.carry.push(w.gives)
      this.them(rude ? SHOP_SAY.soldRude : SHOP_SAY.sold, rude ? 'SHOP.soldRude' : 'SHOP.sold', `You have ${mem.coins} coins.`)
    }
    this.floor()
  }
}

/** Adds what a said `text` names to what the player can ask about, and notes it in `log`. `heard` holds the roles named. */
export function learn(mem, text, heard, log) {
  const found = [...[...heard].map((r) => [`@${r}`, PEOPLE[r].name]), ...Object.entries(TOPICS).filter(([, t]) => t.words.test(text)).map(([k, t]) => [k, t.ask])]
  for (const [k, name] of found) {
    if (mem.knows.includes(k)) continue
    mem.knows.push(k)
    log.push({ who: 'learn', text: `You can now ask about ${name}.` })
  }
}
