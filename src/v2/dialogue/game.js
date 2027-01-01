// The dialogue engine's (talk.js) hold on the running game: her pack as a talk's purse, the day turning over, the errands between her and a person, what is saved, and a talk told a line at a time. Three-free.

import { strHash } from '../talk/speak.js'
import { swap } from '../talk/trade.js'
import { ITEMS } from './book/goods.js'
import { newMemory, nextDay } from './talk.js'

/** A game day (clock.js), over which a dislike softens by one. */
export const DAY_S = 1440
// Away longer than this, no dislike is left to soften.
const DAYS_AWAY = 8
// Lines of one person remembered as said, in the save.
const USED = 40
/** Seconds a line stays up before the next comes by itself. */
export const readS = (text) => 2.5 + text.split(' ').length / 3

// The book's item ids where they differ from the pack's kinds (items.js), and the loose things only a hand carries, as `drop` takes them.
const KIND = { bogiron: 'bog-iron', flares: 'flare-charges' }
const ID = Object.fromEntries(Object.entries(KIND).map(([id, kind]) => [kind, id]))
const LOOSE = { bow: ['bow'], flaregun: ['flaregun'], fish: ['fish'], carrot: ['carrot'], spider: ['spider'], porcini: ['mushroom', 'porcini'], chanterelle: ['mushroom', 'chanterelle'] }

/** The book's id for a held thing of `kind` (and `name`, a mushroom's), or null when the book has no name for it. */
export function itemOf(kind, name) {
  const id = kind === 'mushroom' ? name : ID[kind] ?? kind
  return ITEMS[id] === undefined ? null : id
}

/** Her pack as a Talk's bag (talk.js Pocket is the mock-up's). `pack` is main.js's. */
export class PackBag {
  constructor(pack) {
    this.pack = pack
  }

  get coins() {
    return this.pack.count('coin')
  }

  /** What she carries that the book has a name for, as item ids, one an item. */
  items() {
    return this.pack.carried().flatMap(({ kind, name, n }) => {
      const id = itemOf(kind, name)
      return id === null ? [] : Array(n).fill(id)
    })
  }

  /** `take` for `give`, both `{ [id]: n }`: null once done, else 'short' or 'full' with nothing moved. */
  trade(take, give) {
    const kinds = (o) => Object.fromEntries(Object.entries(o).filter(([id]) => LOOSE[id] === undefined).map(([id, n]) => [KIND[id] ?? id, n]))
    const loose = Object.entries(take).filter(([id]) => LOOSE[id] !== undefined), have = this.items()
    if (loose.some(([id, n]) => have.filter((i) => i === id).length < n)) return 'short'
    const no = swap(this.pack, kinds(take), kinds(give))
    if (no !== null) return no.short.length > 0 ? 'short' : 'full'
    for (const [id, n] of loose) for (let k = 0; k < n; k++) this.pack.drop(...LOOSE[id])
    return null
  }
}

/** Brings `mem` to the day it is at world `seconds`, dislikes softening once for each day gone by. */
export function passDays(mem, seconds) {
  const today = Math.floor(seconds / DAY_S)
  if (today > mem.day) {
    mem.day = Math.max(mem.day, today - DAYS_AWAY)
    while (mem.day < today) nextDay(mem)
  }
  // A room's clock may be behind the one she left.
  mem.day = today
}

/** The part of the day the book writes for at `hour` (0-24). */
export const hourWord = (hour) => (hour < 5 || hour >= 21.5 ? 'night' : hour < 10 ? 'morning' : hour < 17.5 ? 'day' : 'evening')

/** The book's word for a town's tree as christmas.js `yule` tells it (null: no Yule running). */
export const treeWord = (yule) => (yule === null || !yule.townTree ? 'none' : yule.hung < 10 ? 'bare' : 'grand')

/** The book's word for a town's doors as christmas.js `yule` tells it: 'bare' with no wreath on any, 'hung' with one or more, 'none' with no Yule running. */
export const doorsWord = (yule) => (yule === null ? 'none' : yule.wreaths === 0 ? 'bare' : 'hung')

const who = (world, id, slot) => {
  const m = world.person(id), he = m.voice.he
  return { [slot]: m.name, [`${slot}.town`]: world.townOf(m).name, [`${slot}.he`]: he ? 'he' : 'she', [`${slot}.He`]: he ? 'He' : 'She', [`${slot}.him`]: he ? 'him' : 'her' }
}

/**
 * The errand between her and person `id` now, as a Talk scene's `{ errand, did }`: thanks owed her, then a message she carries for them, then one they would send. `quests` is the epoch's live ones
 * (quests.js questsFor) and `log` hers; `did` moves the log on as the talk goes.
 */
export function errandFor(id, { world, quests, log }) {
  const mine = [...log.of.values()], find = (test) => mine.find(({ quest, state }) => test(quest, state))
  const to = (q) => ({ ...who(world, q.to, 'to'), words: q.words[0], bond: q.bond })
  const over = (key) => (q) => ({ [key]: () => log.set(q.id, 'done') })
  const make = (kind, q, more, did, words) => ({ errand: { id: kind, key: q.id, more, words }, did })
  let e = null, hit = find((q, s) => q.kind === 'missing-child' && q.giver === id && s === 'found')
  if (hit) e = make('childback', hit.quest, {}, over('childback.say')(hit.quest))
  if (e === null && (hit = find((q, s) => q.kind === 'message' && q.giver === id && (s === 'delivered' || s === 'garbled')))) {
    const kind = hit.state === 'delivered' ? 'wordback' : 'wordwrong'
    e = make(kind, hit.quest, to(hit.quest), over(`${kind}.say`)(hit.quest))
  }
  if (e === null && (hit = find((q, s) => q.kind === 'message' && q.to === id && s === 'accepted'))) {
    const q = hit.quest, kind = q.ghost === null ? 'bringword' : 'ghostword', he = !q.ghost?.she
    const from = q.ghost === null ? who(world, q.giver, 'from') : { from: q.ghost.name, 'from.he': he ? 'he' : 'she', 'from.He': he ? 'He' : 'She', 'from.him': he ? 'him' : 'her' }
    const did = { [`${kind}.right`]: () => log.set(q.id, 'delivered') }
    for (let k = 0; k < 4; k++) did[`${kind}.wrong${k}`] = () => log.set(q.id, 'garbled')
    e = make(kind, q, from, did, q.choices.map((i) => [q.words[i], i === 0]))
  }
  if (e === null) {
    const ask = [...quests.values()].find((q) => q.kind === 'message' && q.giver === id && log.state(q.id) === null)
    if (ask !== undefined) e = make('askword', ask, to(ask), { 'askword.yes': () => log.accept(ask) })
  }
  const child = [...quests.values()].find((q) => q.kind === 'missing-child' && q.giver === id)
  const steps = { ...e?.did, ...(child !== undefined && { 'missing.go': () => log.accept(child) }) }
  return { errand: e?.errand ?? null, did: (what) => steps[what]?.() }
}

/** Drops from `log` what can no longer come to anything in `epoch`: errands done with, children home again, and any naming someone who isn't in `world`. A ghost's stays, as its rest does. */
export function pruneQuests(log, world, epoch) {
  for (const [id, { quest, state }] of log.of) {
    const past = !id.endsWith(`:${epoch}`), child = quest.kind === 'missing-child'
    const gone = [quest.giver, quest.to, quest.child].some((p) => p !== null && p !== undefined && !world.people.has(p))
    if (gone || (past && !quest.ghost && (state === 'done' || (child && state === 'accepted')))) log.of.delete(id)
  }
}

/** How she stands with everyone, as the save holds it: `leafkin` the topics leafkin have told her, `mem` talk.js's memory less her purse, and her errands. */
export function saveTalk(leafkin, mem, log) {
  const people = Object.fromEntries(Object.entries(mem.people).map(([id, p]) => [id, { ...p, used: p.used.slice(-USED) }]))
  return { topics: [...leafkin], day: mem.day, knows: mem.knows, people, quests: [...log.of.values()] }
}

/** Puts `saved` (saveTalk's) back into `leafkin`, `mem` and `log`; null for someone who has met nobody. */
export function loadTalk(saved, leafkin, mem, log) {
  leafkin.clear()
  log.of.clear()
  Object.assign(mem, newMemory())
  if (saved === null) return
  for (const t of saved.topics) leafkin.add(t)
  Object.assign(mem, { day: saved.day, knows: [...saved.knows], people: structuredClone(saved.people) })
  for (const q of saved.quests) log.of.set(q.quest.id, structuredClone(q))
}

/** The town's sight of things that came near it, kept a day. */
export class Sightings {
  constructor() {
    this.at = new Map()
  }

  /** `kind` was seen at (x, z): each of `towns` ({ x, z, radius }, in order) within `m` of its edge saw it. */
  see(kind, x, z, towns, m, seconds) {
    for (let i = 0; i < towns.length; i++) if (Math.hypot(x - towns[i].x, z - towns[i].z) < towns[i].radius + m) this.at.set(`${kind}:${i}`, seconds)
  }

  recent(kind, town, seconds) {
    const at = this.at.get(`${kind}:${town}`)
    return at !== undefined && seconds - at < DAY_S && seconds >= at
  }
}

/** A Talk told a line at a time. `line` is the last thing they said (a log entry, or null before they say any), `rows()` what she may press under it. */
export class Telling {
  constructor(talk) {
    this.talk = talk
    this.read = 0
    this.line = null
    this.next()
  }

  /** Whether they have more to say before she can answer. */
  get more() {
    return this.talk.log.slice(this.read).some((l) => l.who === 'them')
  }

  /** The next thing they say, or null when they are waiting on her. */
  next() {
    const { log } = this.talk
    while (this.read < log.length) {
      const l = log[this.read++]
      if (l.who === 'them') return (this.line = l)
    }
    return null
  }

  /** `[{ id, text, kind }]` for the dialog panel's list. */
  rows() {
    if (this.more) return [{ id: 'more', text: 'Go on.', kind: 'more' }]
    if (this.talk.over !== null) return []
    return this.talk.choices().map(({ id, text }) => ({ id, text, kind: id === 'bye' || id === 'back' ? 'back' : 'stem' }))
  }

  /** Row `id` pressed: what they say to it, or null when only the rows change. */
  press(id) {
    if (id !== 'more') this.talk.choose(id)
    return this.next()
  }
}

/** A whole number, never negative, from strings and numbers: the same for every player. */
export const seedOf = (...parts) => strHash(parts.join(':')) >>> 0
