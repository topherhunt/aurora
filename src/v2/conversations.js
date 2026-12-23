// Talking with people and with leafkin: what each says to the others voiced where they stand, her hail (a trigger pulled at someone, or a key to whomever she faces), the dialog panel while they talk, and
// those who come to her unasked -- outdoors, or in the house or castle she is in. People's words are dialogue/* (design/51-dialogue.md), leafkin's talk/* (_notes/conversation-and-quests.md, "In the headset");
// this is when and where.

import { TalkWorld } from './talk/world.js'
import { homebodyMind, villageMinds } from './talk/mind.js'
import { Chat, chatterStep, wantsHer } from './talk/chat.js'
import * as trade from './talk/trade.js'
import { DialogGrid, GRID } from './talk/grid.js'
import { LinePicker, gossipPick, leafkinTier } from './talk/lines.js'
import { epochOf, questsFor } from './talk/quests.js'
import { RAPPORT } from './talk/rapport.js'
import { LK } from './talk/leafkin.js'
import { wardTier } from './talk/castle.js'
import { Voices } from './audio/voices.js'
import { aimedAt } from './talk/aim.js'
import { jeer } from './talk/armed.js'
import { mealLine } from './talk/meal.js'
import { remark, yuleState } from './talk/yule.js'
import { DialogPanel } from './ui/dialog-panel.js'
import { roadHail } from './talk/road.js'
import { ghostSays } from './talk/ghost.js'
import { Cast, townCast } from './dialogue/cast.js'
import { hear, overhear, subjectsFor } from './dialogue/chatter.js'
import { ERRANDS } from './dialogue/book/errands.js'
import { REGARD } from './dialogue/temper.js'
import { Talk, person, placesFor, thanksFor } from './dialogue/talk.js'
import { PackBag, Telling, errandFor, hourWord, itemOf, passDays, pruneQuests, doorsWord, readS, seedOf, treeWord } from './dialogue/game.js'

export const TALK = {
  // Metres, at her scale: whom a hail reaches, and past which a conversation is over.
  hail: 3,
  leave: 4.5,
  // Her gaze must be within acos(face) of them.
  face: 0.85,
  // Seconds between a townsperson's words of wonder while a meal has them wondering (render/townsfolk.js meal).
  wonderEvery: [8, 14],
  // Seconds in which another thing handed to the same one is another, to them (render/handovers.js).
  againS: 120,
  // Seconds their last line stays up, past its reading at `wordsPerS`.
  linger: 2.5,
  wordsPerS: 3,
  // Mouth height over the feet, of their height.
  mouth: 0.9,
  // Seconds between looks for someone to come to her; how near they must be, how close they come, how far off she must get for them to give up, how long they wait, and how long before the same one is asked again; the odds one with nothing pressing comes, by where, and seconds of peace after a talk before they do.
  approach: { every: 6, m: 12, come: 1.4, lose: 24, wait: 15, again: 300, town: 0.35, castle: 0.35, road: 0.5, rest: 45 },
  // Seconds one who stormed off is not to be spoken to.
  stormed: 8,
  // Metres, at her scale: within which she overhears two people's talk with each other; the odds they talk of her when they have heard something.
  overhearM: 8,
  gossip: 0.25,
  // Seconds of quiet between one's words and the other's answer, when the first ran long.
  breathS: 0.25,
  // Metres from their shop, bench or forge a person is still at it, and from the square they are at its fire.
  workM: 8,
  fireM: 25,
  // Her with a sword in town: seconds between looks for a passer-by to jeer, within `m` m, each at most once an `again`.
  jeer: { every: 4, m: 6, again: 90 },
  // Seconds past which a pair's next turn is a fresh conversation.
  pairGap: 30,
  // Seconds a hailed one takes to turn to her before answering, at least and at most.
  answer: [1.2, 1.8],
}

// How near a town a dragon roost stands to be one its people speak of, m.
const ROOST_NEAR = 1500

const between = ([a, b]) => a + Math.random() * (b - a)
const EMPTY = Array.from({ length: GRID.cols * GRID.rows }, () => ({ text: '', kind: 'empty' }))
// How a talk ends that has them storm off, and what a person does with their hands as they speak, by the line.
const OFFENDED = new Set(['walked', 'thrown', 'shut', 'avoid'])
const GESTURES = ['talk-gesture', 'talk-nod', 'talk-gesture', 'talk-shrug']

const FREE = new Set(['walk', 'stand', 'gaze', 'sit', 'talk', 'greet', 'peer', 'court', 'chide'])

export class Conversations {
  /**
   * `towns` planTowns' (the same `townsfolk.towns`); `villagers` the room's leafkin village or null, `villageSeed` its seed. `mem` (dialogue/talk.js newMemory: what people think of her and what she knows),
   * `known`, `rapport` (leafkin's) and `log` (quests.js) outlive the room. `upload` puts a canvas on the GPU; `engine()` is the SoundEngine once it is open, else null. `pack` is what she carries (main.js),
   * `roosts` the dragon roosts or null in a village (the deer town stands near one), and `wrongs` the glade she wronged: `{ wronged(): boolean, witness(): villager id or null }`. `heard(p)` puts a point
   * {x, y, z} where her ears hear it, in place. `caves` and `castles` are every cave mouth and castle gate, { x, z }, and `hideouts` each town's (quests.js hideouts), or null in a village.
   * `castle()` is the castle folk (render/castle-folk.js) or null. `yule(town)` is talk/yule.js's state for town index `town` (null outside towns), or null where no Christmas world is built (a village).
   * `hang(town, door, skin)` puts a wreath in `skin` on door `door` of town index `town`, false when it can't.
   * `around(at)` is `{ weather, hurt, strider }` at world `at`; `sights` a game.js Sightings of dragons; `lanterns()` every carved pumpkin lying loose, { x, z }; `unlocked(site)` whether castle `site`'s dungeon is; `putOut()` puts her out of the house she is in.
   */
  constructor(scene, { seed, towns, townsfolk, villagers, villageSeed, mem, known, rapport, log, upload, engine, pack, roosts, wrongs, heard, caves, castles, hideouts, castle, yule = () => null, hang, around, sights, lanterns, unlocked, putOut }) {
    this.yuleState = yule
    this.world = new TalkWorld(seed, towns)
    if (hideouts !== null) this.world.seatHideouts(hideouts)
    Object.assign(this, { mem, caves, castles, hang, around, sights, lanterns, unlocked, putOut })
    // Each town's or castle's people as the talk knows them (dialogue/cast.js), by town and who is visiting, or by site.
    this.casts = new Map()
    this.bag = new PackBag(pack)
    this.pack = pack
    this.wrongs = wrongs
    this.heard = heard
    if (roosts) {
      this.world.seatDeer(roosts.all().filter((site) => this.world.towns.some(({ town }) => Math.hypot(site.x - town.x, site.z - town.z) < ROOST_NEAR)))
    }
    this.townsfolk = townsfolk
    this.villagers = villagers
    this.castle = castle
    this.village = villagers ? villageMinds(villageSeed, villagers.all.length, villagers.all.map((c) => villagers.graph.doorNodes.indexOf(c.home))) : []
    this.villageSeed = villageSeed
    this.homebodies = new Map()
    this.known = known
    this.rapport = rapport
    this.log = log
    this.engine = engine
    this.panel = new DialogPanel(scene, upload)
    this.grid = new DialogGrid()
    this.picker = null
    fetch('sounds/voice/moments.json').then((r) => {
      if (!r.ok) throw new Error(`Conversations: moments.json answered ${r.status}`)
      return r.json()
    }).then((table) => { this.picker = new LinePicker(table, seed) })
    this.voices = null
    this.pointed = null
    this.now = 0
    this.epoch = null
    this.quests = null
    this.chat = null
    this.coming = null
    this.hailed = false
    // Random per session, so a talk's wording is not the same each time the game loads.
    this.salt = (Math.random() * 2 ** 30) | 0
    // Seconds until which each person leaves her be, until which each is not asked to come to her again, and until which one who stormed off is not to be spoken to, by mind id; and until which nobody comes who needn't.
    this.alone = new Map()
    this.asked = new Map()
    this.stormed = new Map()
    this.rest = 0
    this.pairs = new Map()
    this.turns = []
    // The people's talk with each other she last heard, `{ key, ids, lines, about, at }`: its lines, and when the last of them was.
    this.exchange = null
    // A chider's scold, a passer-by's jeer or a ghost's word on the panel with no conversation open: `{ c, until, ghost }` (`ghost` a ghost's quest id, else null), or null.
    this.scold = null
    // The ghost quest whose ghost has spoken to her since she last came near it, or null.
    this.haunting = null
    // The house she is in, `{ residents, t }` (`t` its town, null in a village), or null: its residents are whom she talks with.
    this.room = null
    // Seconds until which each townsperson leaves her sword be, by mind id; the alive towns whose guard has come to her about it.
    this.jeered = new Map()
    this.warned = new Set()
    this.dreaded = false
    // The townsfolk a meal has wondering (render/townsfolk.js drainAte): `{ key, until, next }`, `next` their next words.
    this.wonders = []
    // When she last handed each townsperson something, by fedKey.
    this.handed = new Map()
  }

  /** The key's hail, to whomever she faces. */
  hail() {
    this.hailed = true
  }

  /** Whom her pointer picks (a world ray, `dir` unit length): aimedAt's `{ person, t }`, or null, always null mid-conversation. */
  aimed(origin, dir, scale) {
    return this.chat !== null || this.dreaded ? null : aimedAt(origin, dir, TALK.hail * scale, scale, this._people([]))
  }

  /** Everyone drawn near enough to talk to, `{ name, x, y, z }` each, at the feet. */
  people() {
    return this._people([]).map(({ c, mind }) => ({ name: mind.name, x: c.pose.x, y: c.pose.y, z: c.pose.z }))
  }

  /** The hail of an aimed() `person`. */
  hailAimed(person) {
    this.pointed = person
  }

  get open() {
    return this.chat !== null
  }

  dispose() {
    if (this.chat) this._end()
    if (this.coming) this._unhold(this.coming.p)
    this.panel.group.removeFromParent()
  }

  /** A leafkin's view of the moment with `p.mind`. */
  _ctx(p, mind) {
    const epoch = this._refresh(), held = this.pack.held(), witness = this.wrongs.witness()
    return {
      world: this.world, rapport: this.rapport, quests: this.quests, log: this.log, epoch, from: { x: p.c.pose.x, z: p.c.pose.z }, hour: this.hour, known: this.known,
      pack: this.pack, wants: held !== null && trade.wants(mind, held) ? held : null, inWorkshop: false, inShop: false, armed: false,
      yule: this._yule(p), wronged: this.wrongs.wronged(), witness: witness !== null ? this.village[witness].id : null, trip: null,
    }
  }

  // -- people, as the talk knows them ----------------------------------------------------------------------------

  /** The Cast person `p` is of: the castle's, the town they are in (its guests among them), or on the road their home town's. */
  _cast(p) {
    if (p.kind === 'castle') {
      const cast = this._cached(`c${p.c.site.id}`, () => this.castle().castOf(p.c.site), null)
      cast.guide = (id) => this.castle().guide(p.c.site, id)
      return cast
    }
    const t = p.kind === 'road' ? p.mind.town : p.t, alive = this.townsfolk.alive.get(t)
    const guests = alive === undefined ? [] : alive.life.all.filter((c) => c.origin !== null && c.state !== 'away').map((c) => this.world.folk(c.origin.town, c.origin.body))
    return this._cached(`t${t}:${guests.map((m) => m.id).join()}`, () => townCast(this.world, t, { caves: this.caves, castles: this.castles, guests }), t)
  }

  _cached(key, make, t) {
    let cast = this.casts.get(key)
    if (cast === undefined) {
      if (this.casts.size > 40) this.casts.clear()
      cast = new Cast(make())
      if (t !== null) cast.live = (id) => this._whereIs(cast, t, id)
      this.casts.set(key, cast)
    }
    return cast
  }

  /** Where person `id` of town `t`'s cast is now, { x, z }: as drawn, by the hour while the town is too far to be, or null when they are away from it. */
  _whereIs(cast, t, id) {
    const m = this.world.person(id), alive = this.townsfolk.alive.get(t)
    if (m.town === t && this.townsfolk.missing.has(`${t}:${m.index}`)) return null
    if (alive === undefined) return cast.places[cast.whereabouts(id, hourWord(this.hour))]
    const c = alive.life.all.find((q) => (m.town === t ? q.id === m.index && !q.guest : q.origin !== null && q.origin.town === m.town && this.world.folk(q.origin.town, q.origin.body) === m))
    if (c === undefined || c.state === 'away') return null
    return c.hidden ? cast.places[cast.person(id).home] ?? null : { x: c.pose.x, z: c.pose.z }
  }

  /** What is true round `p` that the book's lines turn on (talk.js `scene.world`). */
  _worldAt(p, near) {
    if (p.kind === 'castle') {
      const folk = this.castle(), { open, total } = folk.wards(p.c.site)
      return { tree: 'none', doors: 'none', missing: false, dragon: false, strider: false, carved: false, trespass: folk.trespassed(p.c), lit: false, wards: wardTier(open, total), unlocked: this.unlocked(p.c.site), ...folk.household(p.c.site) }
    }
    const t = p.kind === 'road' ? p.mind.town : p.t
    const yule = this.yuleState(t)
    return { tree: treeWord(yule), doors: doorsWord(yule), missing: this.lost().some(({ child }) => child.town === t), dragon: this.sights.recent('dragon', t, this.now), strider: near.strider, lit: yule !== null && yule.townTree && yule.candles > 0, carved: this._carvedIn(this.townsfolk.towns[t]), trespass: false }
  }

  /** Whether a carved pumpkin lies about `town`. */
  _carvedIn(town) { return this.lanterns().some((l) => Math.hypot(l.x - town.x, l.z - town.z) < town.radius) }

  /** Where `p` is standing, in the talk's words, and the point it counts from: `{ place, at }`. */
  _place(p, cast) {
    const { pose } = p.c, may = placesFor(cast, p.mind.id), one = (...list) => list.find((w) => may.includes(w))
    if (p.kind === 'castle') return { place: 'castle', at: { x: p.c.site.x, z: p.c.site.z } }
    if (p.kind === 'road') return { place: 'road', at: { x: pose.x, z: pose.z } }
    const who = cast.person(p.mind.id)
    if (p.res !== null) {
      const b = this.townsfolk.towns[p.t].buildings[p.res.room.index % 256]
      return { place: b.trade === 'inn' || b.trade === 'potions' ? one(...(who.shop ? ['work'] : []), 'inn', 'work', 'street') : one('home', 'street'), at: { x: b.x, z: b.z } }
    }
    const at = { x: pose.x, z: pose.z }, within = (id, m) => Math.hypot(at.x - cast.places[id].x, at.z - cast.places[id].z) < m
    if (who.at !== 'square' && (p.c.state === 'work' || within(who.at, TALK.workM)) && may.includes('work')) return { place: 'work', at }
    return { place: ['evening', 'night'].includes(hourWord(this.hour)) && within('square', TALK.fireM) ? 'fire' : 'street', at }
  }

  /** What is between her and `p` today (game.js errandFor). */
  _errand(p) {
    this._refresh()
    return this.world.people.has(p.mind.id) ? errandFor(p.mind.id, { world: this.world, quests: this.quests, log: this.log }) : { errand: null, did() {} }
  }

  /** Puts `wreath` (its slot's `attrs`) up on `p`'s own door; whether it could. */
  _hangFor(p, { aSkin: [skin] }) { return p.kind === 'town' && p.mind.town === p.t && this.hang(p.t, p.mind.home, skin) }

  /** Their Talk with her begun, `start` 'them' or 'you' whoever spoke first. */
  _begin({ p, start, overheard }) {
    const cast = this._cast(p), near = this.around(p.c.pose), { errand, did } = this._errand(p)
    const scene = {
      who: p.mind.id, start, ...this._place(p, cast), hour: hourWord(this.hour), weather: near.weather, hurt: near.hurt, sword: p.kind === 'town' && this.pack.holds('sword'),
      world: this._worldAt(p, near), overheard, errand, did, hang: () => this._hangFor(p, this.pack.next('wreath').attrs), seed: (Math.random() * 2 ** 30) | 0,
    }
    return new Telling(new Talk(scene, this.mem, cast, this.bag))
  }

  /** The Yule state this talk reads: the town's, or null outside a town (or before the Christmas world is up). */
  _yule(p) {
    const st = this.yuleState(p.kind === 'town' ? p.t : null)
    return st !== null ? yuleState(st) : null
  }

  /** Townsperson `id` of alive town `t` says Yule remark `kind` (talk/yule.js REMARKS) unasked, in their own voice, worded by `roll` 0..1; nothing when they are not drawn near. */
  yuleRemark(kind, t, id, head, roll, vars) {
    const p = this._townsperson(`${t}:${id}`)
    if (p !== null) this._remark(p, remark(kind, roll, vars), head)
  }

  /** The quests live now, rolled afresh each epoch but for a missing child she has taken on and not seen home: that one stays until she has. Returns the epoch. */
  _refresh() {
    const epoch = epochOf(this.now)
    if (epoch === this.epoch) return epoch
    this.epoch = epoch
    this.quests = questsFor(this.world, epoch)
    for (const { quest, state } of this.log.of.values()) {
      if (quest.kind !== 'missing-child' || state === 'done') continue
      for (const [id, q] of this.quests) if (q.kind === 'missing-child' && q.town === quest.town) this.quests.delete(id)
      this.quests.set(quest.id, quest)
    }
    pruneQuests(this.log, this.world, epoch)
    return epoch
  }

  /** The missing children out there now, each `{ quest, child }` (`child` the townsperson's mind). */
  lost(into = []) {
    this._refresh()
    for (const q of this.quests.values()) {
      if (q.kind !== 'missing-child') continue
      const state = this.log.state(q.id)
      if (state !== 'found' && state !== 'done') into.push({ quest: q, child: this.world.person(q.child) })
    }
    return into
  }

  /** Each missing child kept out of their town (Townsfolk.setMissing), told only when the set changes. */
  _hide() {
    const keys = new Set(this.lost().map(({ child }) => `${child.town}:${child.index}`))
    const was = this.townsfolk.missing
    if (keys.size !== was.size || [...keys].some((k) => !was.has(k))) this.townsfolk.setMissing(keys)
  }

  /** She has found quest `id`'s child, who goes home; taken on now if she never was asked. */
  found(id) {
    const q = this.quests.get(id)
    if (q === undefined) throw new Error(`Conversations: no quest ${id}`)
    this.log.accept(q)
    this.log.set(id, 'found')
  }

  /** The message quest of castle `site`'s ghost (quests.js ghostMessage), or null when no ghost haunts it. */
  ghostOf(site) {
    this._refresh()
    for (const q of this.quests.values()) if (q.kind === 'message' && q.ghost !== null && q.ghost.site === site) return q
    return null
  }

  /**
   * Once a frame in its castle: ghost quest `q`'s ghost floating `at` ({ x, y, z }, its feet) speaks (talk/ghost.js) on the
   * panel as she comes within `near` m of it, once each time she comes, calling `spoke()` as it does. Returns whether it
   * is still there to be drawn: until it is at rest and its last line has been read.
   */
  haunt(q, at, head, near, spoke) {
    const d = Math.hypot(at.x - head.x, at.z - head.z)
    if (d > 1.5 * near) this.haunting = null
    else if (d < near && this.haunting !== q.id && this.chat === null) {
      this.haunting = q.id
      const line = ghostSays(q, this.log, this.world)
      if (line !== null) {
        this.scold = { c: { pose: at }, until: this.now + TALK.linger + line.text.split(' ').length / TALK.wordsPerS, ghost: q.id, res: null }
        this.panel.show(q.ghost.name, line.text, EMPTY)
        spoke()
        const voice = { pack: q.ghost.she ? 'woman' : 'man', he: !q.ghost.she, rate: 0.92, tilt: -2 }
        this.bark({ id: `ghost:${q.id}`, kind: 'human', voice }, line.mood === null ? 'castle.ghost' : 'castle.ghost.rest', { x: at.x, y: at.y + 1.5, z: at.z }, head, { reply: true })
      }
    }
    return this.log.state(q.id) !== 'done' || (this.scold !== null && this.scold.ghost === q.id)
  }

  /** Whether she is neither talking nor has someone coming to her. */
  idle() {
    return this.chat === null && this.coming === null
  }

  /** A line for `moment` from `mind`, one with no town (castle folk, a ghost), at its `mouth` ({ x, y, z }); `reply` always plays,
   * `only` limits it to those utterance ids. */
  bark(mind, moment, mouth, head, { reply = false, only = null } = {}) {
    if (this.picker === null || this.voices === null && !this._voices()) return
    const pick = this.picker.pick(mind, moment, { now: this.now, force: reply, only })
    if (pick !== null) this.voices.say(pick, mouth, Math.hypot(mouth.x - head.x, mouth.y - head.y, mouth.z - head.z), { reply })
  }

  /** `text` on the panel as `name`'s over world point `at` ({ x, y, z }) unless she is talking, for as long as a scold's. */
  say(name, text, at) {
    if (this.chat !== null) return
    this.scold = { c: { pose: at }, until: this.now + TALK.linger + text.split(' ').length / TALK.wordsPerS, ghost: null, res: null }
    this.panel.show(name, text, EMPTY)
  }

  /** Leafkin `id` of house `home`: a villager, or a homebody of that house. One mind each, since a conversation's `coming` compares them. */
  _leafkin(id, home) {
    if (id < this.village.length) return this.village[id]
    let mind = this.homebodies.get(id)
    if (mind === undefined) {
      mind = homebodyMind(this.villageSeed, id, home)
      this.homebodies.set(id, mind)
    }
    return mind
  }

  /** Townsperson `id` of alive town `t`, or null for a guest, whose mind is of its home town. */
  _townMind(t, id) {
    const entry = this.world.towns[t]
    if (entry.town !== this.townsfolk.towns[t]) throw new Error(`Conversations: town ${t} is not the townsfolk's`)
    return entry.minds[id] ?? null
  }

  /** The house's residents (render/residents.js, town-residents.js) she is among, or null outdoors. */
  get _res() {
    return this.room === null ? null : this.room.residents
  }

  /** Everyone drawn near enough to talk to: `{ kind, c, mind, t, res, trip }`, `res` the residents `c` is one of, else null, and `trip` (speak.js ctx) one's who is away from home. Travellers on the road are their home towns' folk, kind 'road'. */
  _people(into) {
    if (this.room !== null) {
      const { residents: res, t } = this.room
      for (const c of res.talkers([])) {
        const mind = t === null ? this._leafkin(c.id, res.room.index) : this._townMind(t, c.id)
        if (mind !== null) into.push({ kind: t === null ? 'village' : 'town', c, mind, t, res, trip: null })
      }
      return into
    }
    if (this.townsfolk) {
      for (const [t, { life }] of this.townsfolk.alive) {
        for (const c of life.all) {
          if (!c.puppet || c.missing || c.brawl || (c.hidden && c.greet === null)) continue
          const mind = this._mindOf(t, c)
          if (mind !== null) into.push({ kind: 'town', c, mind, t, res: null, trip: mind.town === t ? null : { to: t, arrived: true } })
        }
      }
      for (const { c, j, k } of this.townsfolk.road.values()) {
        if (!c.puppet || c.brawl || (c.hidden && c.greet === null)) continue
        into.push({ kind: 'road', c, mind: this.world.folk(j.from, this.townsfolk.journeys.bodies[j.members[k].body]), t: null, res: null, trip: { to: j.to, arrived: false } })
      }
    }
    if (this.villagers) for (const c of this.villagers.all) if (c.puppet && !c.hidden) into.push({ kind: 'village', c, mind: this.village[c.id], res: null })
    const folk = this.castle()
    if (folk !== null) for (const c of folk.talkers([])) into.push({ kind: 'castle', c, mind: c.mind, res: null })
    return into
  }

  /** Once a frame. `head` her eye (world), `gaze` her look flattened to a unit {x, z}, `scale` hers, `trusts(id)` whether villager `id` trusts her; `room` the house she is in (this.room), `indoors` whether she is somewhere no one talks (a cave). */
  /** `dreaded`: she is a dreaper (eating.js), whom everyone flees and no one talks with; `ate` the townsfolk's meals since last frame (Townsfolk.drainAte) and `handed` the thanks they owe (Handovers.drain). */
  update(dt, { seconds, head, gaze, scale, hour, trusts, indoors, room, dreaded = false, ate = [], handed = [] }) {
    this.now = seconds
    passDays(this.mem, seconds)
    this.head = head
    this.dreaded = dreaded
    if (dreaded) {
      if (this.chat) this._end()
      if (this.coming) { this._unhold(this.coming.p); this.coming = null }
      this.pointed = null
      this.hailed = false
    }
    if (this.townsfolk) this._hide()
    this.hour = hour
    this.scale = scale
    this.trusts = trusts
    this.room = room
    const away = indoors || room !== null
    if (away) this._drain()
    else this._chatter(head)
    if (this.coming && this.coming.p.res !== this._res) { this._unhold(this.coming.p); this.coming = null }
    if (this.chat) this._keep(head, scale, indoors)
    else if (this.scold) this._keepScold(head, scale, indoors || this.scold.res !== this._res)
    const hailing = this.pointed !== null ? this.pointed : this.hailed ? this._faced(head, gaze, scale, this._people([])) : null
    this.pointed = null
    this.hailed = false
    if (hailing !== null && this.chat === null && !indoors) this._hail(hailing)
    if (this.townsfolk) for (const t of this.warned) if (!this.townsfolk.alive.has(t)) this.warned.delete(t)
    if (this.chat === null && this.scold === null && !away && !dreaded && Math.floor(seconds / TALK.jeer.every) !== Math.floor((seconds - dt) / TALK.jeer.every)) this._jeer(head, scale)
    for (const e of handed) this._thank(e, head)
    for (const e of ate) this._ate(e, head)
    this._wonder(head)
    if (this.coming) this._wait(head)
    else if (this.chat === null && !indoors && !dreaded && Math.floor(seconds / TALK.approach.every) !== Math.floor((seconds - dt) / TALK.approach.every)) this._approach(head, scale)
  }

  // -- their chatter with each other ----------------------------------------------------------------------------

  _chatter(head) {
    const turns = this.turns
    if (this.townsfolk) for (const v of this.townsfolk.chatter(turns.splice(0))) {
      const [a, b] = v.turn % 2 === 0 ? [v.id, v.partner] : [v.partner, v.id], all = this.townsfolk.alive.get(v.town).life.all
      this._overheard({ kind: 'town', c: all[v.id], mind: this._mindOf(v.town, all[v.id]), t: v.town, res: null }, [a, b].map((id) => this._mindOf(v.town, all[id])), v.chat, v.turn, v, head)
    }
    if (this.villagers) for (const v of this.villagers.chatter(turns.splice(0))) {
      this._turn(this.village[v.id], `v:${Math.min(v.id, v.partner)}:${Math.max(v.id, v.partner)}`, v.x, v.y, v.z, head)
    }
    if (this.villagers) for (const v of this.villagers.chides(turns.splice(0))) this._scold(v, head)
    const folk = this.castle()
    if (folk !== null) for (const { a, b, chat, turn, mouth } of folk.chatter(head, this.now)) {
      const c = turn % 2 === 0 ? a : b
      this._overheard({ kind: 'castle', c, mind: c.mind, res: null }, [a.mind, b.mind], chat, turn, mouth, head)
    }
  }

  /** Turn `turn` of the talk `chat` between people `[a, b]` (minds, `a` its opener), said by `p` at `mouth`: the same words in every client but for what she alone has given them to gossip of. It is sound alone, never on the panel; within TALK.overhearM she learns what it names. */
  _overheard(p, [a, b], chat, turn, mouth, head) {
    if (this.chat !== null && (this.chat.p.mind === a || this.chat.p.mind === b)) return
    const cast = this._cast(p), key = `${a.id}:${b.id}:${chat}`
    let x = this.pairs.get(key)
    if (x === undefined) {
      for (const [k, was] of this.pairs) if (was.time !== undefined && this.now - was.time > TALK.pairGap) this.pairs.delete(k)
      const world = this._worldAt(p, { strider: false }), seed = seedOf(key), all = subjectsFor(a.id, b.id, world, this.mem, cast), shared = all.filter((id) => id !== 'you')
      const subject = all.length > shared.length && (seed % 100) / 100 < TALK.gossip ? 'you' : shared[Math.floor(seed / 100) % shared.length]
      x = { ...overhear({ a: a.id, b: b.id, subject, world, seed }, this.mem, cast), time: this.now, spoken: Promise.resolve() }
      this.pairs.set(key, x)
    }
    x.time = this.now
    const line = x.lines[turn]
    if (line === undefined) return
    const d = Math.hypot(mouth.x - head.x, mouth.y - head.y, mouth.z - head.z)
    if (d < TALK.overhearM * this.scale && this.chat === null) {
      hear(line, this.mem, cast)
      this.exchange = { ids: [a.id, b.id], about: x.about, at: this.now }
    }
    if (this.voices === null && !this._voices()) return
    // A long turn runs past its slot (townsfolk.js talk.turnS), and the answer waits for it.
    const { voices } = this, at = { x: mouth.x, y: mouth.y, z: mouth.z }, outside = this._outside(p)
    x.spoken = x.spoken.then(() => voices.say(gossipPick(p.mind.voice, line.said), at, d, { outside })).then((s) => new Promise((done) => { setTimeout(done, s > 0 ? (s + TALK.breathS) * 1000 : 0) }))
  }

  /** The mind of `c`, one of alive town `t`'s people or a guest there. */
  _mindOf(t, c) {
    return this._townMind(t, c.id) ?? (c.origin === null ? null : this.world.folk(c.origin.town, c.origin.body))
  }

  /** Their turns unheard, from behind walls. */
  _drain() {
    if (this.townsfolk) this.townsfolk.chatter(this.turns.splice(0))
    if (this.villagers) {
      this.villagers.chatter(this.turns.splice(0))
      this.villagers.chides(this.turns.splice(0))
    }
    this.turns.length = 0
  }

  /** A chider's scold at her (villagers.js chide). */
  _scold(v, head) {
    this._remark({ kind: 'village', c: this.villagers.all[v.id], mind: this.village[v.id], res: null }, { text: LK.scold[(Math.random() * LK.scold.length) | 0], moment: 'tell.caught' }, head)
  }

  /** A passer-by's jeer at her sword in town (talk/armed.js), from someone near who is free and no guard. */
  _jeer(head, scale) {
    if (!this.pack.holds('sword')) return
    for (const p of this._people([])) {
      const c = p.c
      if (p.kind !== 'town' || p.mind.cls === 'guard' || c.hidden || c.lag || c.job !== null || c.state === 'work') continue
      if (Math.hypot(c.pose.x - head.x, c.pose.z - head.z) > TALK.jeer.m * scale || (this.jeered.get(p.mind.id) ?? -Infinity) > this.now) continue
      this.jeered.set(p.mind.id, this.now + TALK.jeer.again)
      this._remark(p, jeer(p.mind, Math.random()), head)
      return
    }
  }

  /** A townsperson's words on what she fed them (talk/meal.js), and their wonder kept up while it lasts. */
  _ate({ key, react, hurt, until }, head) {
    this.wonders = this.wonders.filter((w) => w.key !== key)
    if (until > this.now) this.wonders.push({ key, until, next: this.now + between(TALK.wonderEvery) })
    const p = this._townsperson(key)
    const line = mealLine(react, hurt, Math.random())
    if (p !== null && line !== null) this._remark(p, line, head)
  }

  /** A townsperson's thanks for what they were just handed (render/handovers.js); her own gift moves their regard, and a wreath goes up on their door. A peer's wreath has its giver's client to hang it, so what becomes of it is not said here. */
  _thank({ key, kind, name, attrs, mine, r }, head) {
    const p = this._townsperson(key)
    if (p === null) return
    const item = itemOf(kind, name), near = this.around(p.c.pose), last = this.handed.get(key)
    if (mine) this.handed.set(key, this.now)
    const hung = mine && item === 'wreath' && this._hangFor(p, attrs)
    const scene = { ...this._place(p, this._cast(p)), hour: hourWord(this.hour), weather: near.weather, hurt: near.hurt, world: this._worldAt(p, near) }
    const { text, clip } = thanksFor(this._cast(p), p.mind.id, item === 'wreath' && !mine ? null : item, { mem: this.mem, scene, mine, hung, again: mine && last !== undefined && this.now - last < TALK.againS, r })
    this._remark(p, { text, moment: clip }, head)
  }

  /** Each wondering townsperson's next words, while their wonder lasts. */
  _wonder(head) {
    this.wonders = this.wonders.filter((w) => w.until > this.now)
    for (const w of this.wonders) {
      if (this.now < w.next) continue
      w.next = this.now + between(TALK.wonderEvery)
      const p = this._townsperson(w.key)
      if (p !== null) this._remark(p, mealLine('wonder', false, Math.random()), head)
    }
  }

  /** The townsperson whose fedKey (render/townsfolk.js) is `key` as _people has them, or null when not drawn near. */
  _townsperson(key) {
    return this._people([]).find((p) => p.c.fedKey === key) ?? null
  }

  /** `line` ({ text, moment }, `moment` null for a silent one) called at her by `p` unasked: on the panel over them unless she is talking, and in their voice. */
  _remark(p, line, head) {
    if (this.chat === null) {
      this.scold = { c: p.c, until: this.now + TALK.linger + line.text.split(' ').length / TALK.wordsPerS, ghost: null, res: p.res }
      this.panel.show(p.mind.name, line.text, EMPTY)
    }
    if (line.moment !== null) this._voice(p, line, 'native', head)
  }

  /** `parted`: whoever spoke is not on her side of the walls. */
  _keepScold(head, scale, parted) {
    if (parted || this.now >= this.scold.until) { this.scold = null; this.panel.hide(); return }
    this.panel.place(head, this.scold.c.pose, scale)
  }

  /** Leafkin `mind`'s turn in its pair's chatter: the next step of their exchange (chat.js EXCHANGES), which only a line heard moves on. */
  _turn(mind, pair, x, y, z, head) {
    if (this.chat !== null && this.chat.p.mind === mind) return
    if (this.picker === null || this.voices === null && !this._voices()) return
    const was = this.pairs.get(pair)
    const step = chatterStep(mind, this._ctx({ kind: 'village', c: { pose: { x, z } } }, mind), was === undefined || this.now - was.time > TALK.pairGap ? null : was.at, { hour: this.hour, r: Math.random(), alt: Math.random() })
    if (step === null) return
    if (step.moment === null) { this.pairs.set(pair, { at: step.at, time: this.now }); return }
    const pick = this.picker.pick(mind, step.moment, { now: this.now, tier: 'native', only: step.only })
    if (pick === null) return
    this.pairs.set(pair, { at: step.at, time: this.now })
    this.voices.say(pick, { x, y, z }, Math.hypot(x - head.x, y - head.y, z - head.z), { outside: true })
  }

  _voices() {
    const engine = this.engine()
    if (engine !== null) this.voices = new Voices(engine)
    return this.voices !== null
  }

  // -- her conversation ---------------------------------------------------------------------------------------

  /** Whom she faces within reach, or null. */
  _faced(head, gaze, scale, people) {
    let best = null, bestCos = TALK.face
    for (const p of people) {
      const dx = p.c.pose.x - head.x, dz = p.c.pose.z - head.z, d = Math.hypot(dx, dz)
      if (d > TALK.hail * scale || d === 0) continue
      const cos = (dx * gaze.x + dz * gaze.z) / d
      if (cos > bestCos) { best = p; bestCos = cos }
    }
    return best
  }

  _hail(p) {
    if ((this.stormed.get(p.mind.id) ?? -Infinity) > this.now) return
    // One who came to her is already facing her, and answers at once.
    const came = this.coming !== null && this.coming.p.mind === p.mind, approached = came && this.coming.hailed
    if (this.coming && !came) this._unhold(this.coming.p)
    this.coming = null
    this.scold = null
    const [lo, hi] = TALK.answer, answerAt = approached ? this.now : this.now + lo + Math.random() * (hi - lo)
    if (p.kind !== 'village') { this._meet(p, came ? 'them' : 'you', answerAt); return }
    const trusted = this.trusts(p.c.id)
    // A leafkin that trusts her is at least as warm as a fed one (RAPPORT.fed).
    if (trusted) {
      const warmth = this.rapport.get(p.mind.id).warmth
      if (warmth < RAPPORT.fed) this.rapport.warm(p.mind.id, RAPPORT.fed - warmth)
    }
    this._hold(p)
    this.chat = { p, chat: new Chat(p.mind, this._ctx(p, p.mind), { trusted, busy: this._busy(p), approached, salt: this.salt++ }), closing: null, trusted, answerAt }
    this.grid.reset()
  }

  /** Her talk with person `p`, `start` 'them' when it was they who came: its first line comes at `answerAt`. */
  _meet(p, start, answerAt) {
    this._hold(p)
    const x = this.exchange, overheard = start === 'you' && x !== null && x.ids.includes(p.mind.id) && this.now - x.at < 10 ? (x.about === 'you' ? 'you' : 'other') : undefined
    this.chat = { p, start, overheard, telling: null, more: Infinity, full: false, closing: null, answerAt }
  }

  /** Their first line, once they have turned to her. */
  _open(head) {
    const { p, chat } = this.chat
    this.chat.answerAt = null
    if (p.kind !== 'village') {
      this.chat.telling = this._begin(this.chat)
      this._tell(this.chat.telling.line, head, this.chat.start === 'you' ? 'wave' : null)
      return
    }
    // Left be, they turn her off before a word is weighed.
    const line = (this.alone.get(p.mind.id) ?? -Infinity) > this.now ? chat._end(chat.conv._line('Go. Bye.', 'talk-shrug', { moment: 'mood.busy' }), 'declined') : chat.open()
    this._answer(line, head)
  }

  /** Whether leafkin `p` is about something. */
  _busy(p) {
    return p.res === null && !FREE.has(p.c.state)
  }

  /** Cell or row `hit` (a raycast hit) pressed on the dialog panel: whether the panel took it. */
  press(hit, head) {
    if (this.chat === null || this.chat.answerAt !== null) return false
    const i = this.panel.indexAt(hit)
    if (i < 0) return false
    if (this.chat.closing !== null) return true
    if (this.chat.telling !== null) {
      const { telling } = this.chat, row = this._rows()[i]
      if (row === undefined) return true
      // The sword goes from her hand into her pack as she says so.
      if (row.id === 'away' && this._drawn() && !this.pack.stowSword()) { this.chat.full = true; this.panel.setRows(this._rows()); return true }
      this._tell(telling.press(row.id), head)
      return true
    }
    const menu = this.chat.chat.menu()
    const topic = this.grid.press(menu, i)
    if (topic === null) this.panel.setCells(this.grid.cells(menu))
    else this._answer(this.chat.chat.ask(topic), head)
    return true
  }

  /** Whether they have just asked about the sword in her hand. */
  _drawn() {
    return this.chat.telling.line !== null && this.chat.telling.line.id.startsWith('SWORD.')
  }

  /** What she can say now: that her sword is away only with room in her pack for it. */
  _rows() {
    const rows = this.chat.telling.rows()
    return this._drawn() && (this.chat.full || !this.pack.fits({}, { sword: 1 })) ? rows.filter((r) => r.id !== 'away') : rows
  }

  /** Person's `line` (a talk.js log entry; null when only what she can say has changed) said and shown over her replies; the one after it comes once it is read, and the talk is over once the last is. */
  _tell(line, head, gesture = null) {
    const { p, telling } = this.chat
    this.chat.more = Infinity
    if (line !== null) {
      this._gesture(p, gesture ?? GESTURES[seedOf(line.id, telling.read) % GESTURES.length])
      if (line.clip !== null) this._voice(p, { moment: line.clip }, 'native', head)
    }
    const shown = telling.line === null ? 0 : readS(telling.line.text)
    if (telling.more) this.chat.more = this.now + shown
    else if (telling.talk.over !== null) this.chat.closing = this.now + shown
    if (telling.line === null) this.panel.hide()
    else this.panel.showList(p.mind.name, telling.line.text, this._rows())
  }

  /** Leafkin's `line`. */
  _answer(line, head) {
    const { p, chat } = this.chat
    this._gesture(p, line.gesture, line.toward)
    this._voice(p, line, leafkinTier(this.chat.trusted, this.rapport.standing(p.mind.id)), head)
    if (line.alone !== undefined) this.alone.set(p.mind.id, this.now + line.alone)
    if (line.ended) {
      this.chat.closing = this.now + TALK.linger + line.text.split(' ').length / TALK.wordsPerS
      this.panel.show(p.mind.name, line.text, EMPTY)
    } else this.panel.show(p.mind.name, line.text, this.grid.cells(chat.menu()))
  }

  _gesture(p, clip, toward = null) {
    if (p.res !== null) p.res.gesture(p.c, clip, toward)
    else if (p.kind === 'castle') this.castle().gesture(p.c, clip, this.now)
    else if (p.kind === 'town' || p.kind === 'road') this.townsfolk.gesture(p.c, clip, this.now, toward)
    else this.villagers.gesture(p.c.id, clip, this.now, toward)
  }

  /** `line`'s moment ({ moment, only }) in `p`'s voice where she stands. */
  _voice(p, line, tier, head) {
    if (this.picker === null || this.voices === null && !this._voices()) return
    const pick = this.picker.pick(p.mind, line.moment, { now: this.now, tier, force: true, only: line.only ?? null })
    if (pick !== null) this.voices.say(pick, this._heard(p.c), this._far(p.c, head), { reply: true, outside: this._outside(p) })
  }

  /** `c`'s mouth where her ears hear it (`heard`: a house's room is heard out at its door). */
  _heard(c) {
    return this.heard({ x: c.pose.x, y: c.pose.y + TALK.mouth * c.size, z: c.pose.z })
  }

  /** Whether `p` speaks out in the open, behind the walls when she is indoors: not a house's resident, nor castle folk, whose drawn cast is always the one on her side of the walls. */
  _outside(p) {
    if (p.res === undefined) throw new Error(`Conversations: ${p.mind.id} has no res`)
    return p.res === null && p.kind !== 'castle'
  }

  /** Metres from `c`'s mouth to her `head`. */
  _far(c, head) {
    return Math.hypot(c.pose.x - head.x, c.pose.y + TALK.mouth * c.size - head.y, c.pose.z - head.z)
  }

  /** The open conversation kept up: the panel before her, or over once she walks off or their last line has been read. */
  _keep(head, scale, indoors) {
    const { p, closing } = this.chat
    const d = Math.hypot(p.c.pose.x - head.x, p.c.pose.z - head.z)
    if (indoors || p.c.brawl || (p.kind === 'castle' && !p.c.held) || p.res !== this._res || (p.res !== null && !p.res.held(p.c)) || d > TALK.leave * scale || (closing !== null && this.now >= closing)) { this._end(); return }
    if (this.chat.answerAt !== null) {
      if (this.now < this.chat.answerAt) return
      this._open(head)
    }
    if (this.now >= this.chat.more) this._tell(this.chat.telling.next(), head)
    this.panel.place(head, p.c.pose, scale)
  }

  /** The talk over: they go back to what they were doing, or storm off from her, out of their own house her with them. */
  _end() {
    const { p, telling } = this.chat, over = telling === null || telling === undefined ? null : telling.talk.over
    this.chat = null
    this.panel.hide()
    this.grid.reset()
    if (p.kind !== 'village') {
      this.rest = this.now + TALK.approach.rest
      this.asked.set(p.mind.id, this.now + TALK.approach.again)
    }
    if (!OFFENDED.has(over) || (p.res !== null && !p.res.held(p.c))) { this._unhold(p); return }
    this.stormed.set(p.mind.id, this.now + TALK.stormed)
    if (p.res !== null) p.res.storm(p.c, this.head)
    else if (p.kind === 'castle') this.castle().storm(p.c, this.now, this.head)
    else this.townsfolk.storm(p.c, this.now, this.head)
    if (over === 'thrown' && this.room !== null) this.putOut()
  }

  /** Whether she has ever talked with person `id` (a mind id). */
  met(id) { return id in this.mem.people && this.mem.people[id].met }

  _hold(p) {
    if (p.res !== null) p.res.hold(p.c)
    else if (p.kind === 'castle') this.castle().hold(p.c)
    else if (p.kind === 'town' || p.kind === 'road') this.townsfolk.hold(p.c, this.now)
    else this.villagers.hold(p.c.id, this.now)
  }

  _unhold(p) {
    if (p.res !== null) p.res.release(p.c)
    else if (p.kind === 'castle') this.castle().release(p.c)
    else if (p.kind === 'town' || p.kind === 'road') this.townsfolk.release(p.c, this.now)
    else this.villagers.release(p.c.id)
  }

  // -- one who comes to her ------------------------------------------------------------------------------------

  /** Now and then someone near her and free comes over: a leafkin that trusts her and wants something of her or is the friendly sort; a person at once with something that will not wait (_presses), else at their odds. With a sword in her hand in town, only a guard comes, once a visit. Each is asked once an `again`. */
  _approach(head, scale) {
    const A = TALK.approach, armed = this.pack.holds('sword')
    const near = this._people([]).filter((p) => (this.alone.get(p.mind.id) ?? -Infinity) <= this.now && this._free(p) && (p.kind === 'castle' || Math.hypot(p.c.pose.x - head.x, p.c.pose.z - head.z) <= A.m * scale))
    for (const p of near) {
      const id = p.mind.id
      if (p.kind === 'village') {
        const ctx = this._ctx(p, p.mind), ask = ctx.wants === null ? id : `${id}:${ctx.wants}`
        if ((this.asked.get(ask) ?? -Infinity) > this.now) continue
        this.asked.set(ask, this.now + A.again)
        if (wantsHer(p.mind, ctx, Math.random()) && this._come(p, A.come * scale)) return
        continue
      }
      if (armed && p.kind === 'town') {
        if (p.res !== null || p.mind.cls !== 'guard' || this.warned.has(p.t)) continue
        this.warned.add(p.t)
        if (this._come(p, A.come * scale)) return
        continue
      }
      if ((this.asked.get(id) ?? -Infinity) > this.now) continue
      const presses = this._presses(p)
      if (!presses && this.now < this.rest) continue
      this.asked.set(id, this.now + A.again)
      if ((presses || (person(this.mem, id).regard >= 0 && Math.random() < A[p.kind])) && this._come(p, A.come * scale)) return
    }
  }

  /** Whether `p` can leave what it is doing for her. */
  _free({ kind, c, res }) {
    if (kind === 'castle') return !c.held && c.greet === null && c.storm === null && this.castle().reaches(c)
    if (kind === 'road') return c.greet === null && !c.lag
    if (res !== null) return res.free(c) && (kind !== 'village' || this.trusts(c.id))
    if (kind === 'town') return c.greet === null && !c.lag && !c.hidden && c.job === null && c.state !== 'work' && c.state !== 'sit'
    return !this.villagers.talking.has(c.id) && FREE.has(c.state) && this.trusts(c.id)
  }

  /** Whether person `p` has something for her that will not wait: a child missing, thanks or a complaint owed her, or her somewhere she should not be. */
  _presses(p) {
    const me = person(this.mem, p.mind.id)
    if (p.kind === 'castle') return this.castle().trespassed(p.c)
    if (p.mind.id === this._cast(p).parent && this.lost().some(({ quest, child }) => child.town === p.mind.town && this.log.state(quest.id) === null)) return true
    if (p.res !== null && me.regard <= 0 && this._place(p, this._cast(p)).place === 'home') return true
    if (me.regard <= REGARD.shut) return false
    const { errand } = this._errand(p)
    return (errand !== null && !ERRANDS[errand.id].ask) || (me.regard < 0 && me.grudges.length > 0)
  }

  /** `p` sets out to within `come` m of her; a rider pulls up where it is. Whether it does. */
  _come(p, come) {
    if (p.res !== null) { if (!p.res.approach(p.c, come)) return false }
    else if (p.kind === 'castle') this.castle().approach(p.c, come)
    else if (p.kind === 'village') this.villagers.approach(p.c.id, this.now, come)
    else if (p.c.mount) this.townsfolk.hold(p.c, this.now)
    else this.townsfolk.approach(p.c, this.now, come)
    this.coming = { p, until: Infinity, hailed: false }
    return true
  }

  /** The one coming to her: a person near enough speaks up; a leafkin, or a rider too far off, hails her and waits, and left waiting goes back to what it was doing. */
  _wait(head) {
    const { p } = this.coming
    const greet = p.res !== null ? (p.res.held(p.c) ? { at: p.res.arrived(p.c) ? 0 : Infinity } : null) : p.kind !== 'village' ? p.c.greet : this.villagers.talking.get(p.c.id)
    if (!greet) { this.coming = null; return }
    if (greet.at !== Infinity && p.kind !== 'village' && Math.hypot(p.c.pose.x - head.x, p.c.pose.z - head.z) < TALK.hail * this.scale) {
      this.coming = null
      this.scold = null
      this._meet(p, 'them', this.now)
      return
    }
    if (!this.coming.hailed && greet.at !== Infinity) {
      this.coming.hailed = true
      this.coming.until = this.now + TALK.approach.wait
      if (p.kind === 'road') this._remark(p, roadHail(Math.random()), head)
      else this._voice(p, { moment: 'hail.attention' }, 'native', head)
    }
    if (this.now >= this.coming.until || (p.res === null && Math.hypot(p.c.pose.x - head.x, p.c.pose.z - head.z) > TALK.approach.lose * this.scale)) {
      this._unhold(p)
      this.coming = null
    }
  }
}
