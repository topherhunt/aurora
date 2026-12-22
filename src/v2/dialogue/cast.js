// Who and what is really there: the people, places and foxes of the town or castle a talk happens in, and the slots a line fills from them. A person is only ever a slot, so a line cannot name anyone who isn't
// here (design/51-dialogue.md §The first rule): one that would is not offered (`can`). People are keyed by their mind's id (talk/mind.js); the book is looked up by `role`. Three-free.

import { hash32 } from '../../sim/score.js'
import { castleName } from '../talk/castle.js'
import { bodyVoice } from '../talk/mind.js'
import { householdTies } from '../castles/household.js'

const ROLE = {
  blacksmith: 'smith', alchemist: 'potion', innkeeper: 'inn', farmer: 'farmer', herbalist: 'herb', miner: 'miner', skald: 'skald', trapper: 'trapper', guard: 'guard', battlemage: 'mage',
  woodcutter: 'wood', fisherman: 'fisher', hunter: 'hunter', shepherd: 'shepherd', thief: 'thief', healer: 'healer', shieldmaiden: 'maiden', jarlsthane: 'thane', 'child-villager-2': 'child',
}
const TRADE = { herbalist: 'herbalist', thief: 'traveller', guard: 'town guard', jarlsthane: "jarl's man", 'child-villager-2': 'child' }
/** The one at the head of each trade building, and what stands there. */
const SHOPS = { potions: { id: 'potions', name: 'the potion shop', look: 'the shelf of jars' }, inn: { id: 'inn', name: 'the inn', look: 'the biggest door' }, farm: { id: 'farm', name: 'the farm', look: 'the fence and the pumpkins' } }
// Castle folk (render/castle-folk.js `who`), the guard, watch and gate being all one part in the book.
const KEEP = { lord: 'lord', steward: 'steward', cook: 'cook', maid: 'maid', servant: 'servant', guard: 'sentry', watch: 'sentry', gate: 'sentry', lore: 'lore', yard: 'yard', traveller: 'rover' }
// The tempers each of them may have, by post: a keep needs all sorts.
const KEEP_TEMPER = {
  lord: ['proud', 'boastful', 'jolly', 'kind'], steward: ['proud', 'gruff', 'shy'], cook: ['gruff', 'jolly', 'kind', 'proud'], maid: ['shy', 'jolly', 'kind'], servant: ['shy', 'jolly', 'kind', 'gruff'],
  sentry: ['gruff', 'proud', 'jolly', 'boastful', 'kind', 'shy'], lore: ['boastful', 'kind', 'gruff'], yard: ['jolly', 'kind', 'shy'], rover: ['jolly', 'gruff', 'boastful', 'kind'],
}
const KEEP_TRADE = { lord: 'lord', steward: 'steward', cook: 'cook', maid: 'maid', servant: 'servant', sentry: 'castle guard', lore: 'castle guard', yard: 'castle hand', rover: 'traveller' }

const FOXES = [
  'Bertil', 'Kipper', 'Crumb', 'Butters', 'Biscuit', 'Thimble', 'Gravy', 'Button', 'Pudding', 'Bramble', 'Nutmeg', 'Toffee', 'Barley', 'Pocket', 'Turnip', 'Muffin',
  'Clove', 'Buckle', 'Tinder', 'Dumpling', 'Smudge', 'Marrow', 'Pepper', 'Whisk', 'Acorn', 'Rascal', 'Socks', 'Crumpet', 'Pickle', 'Ember',
]
/** The coats a farm's fox may wear (render/skins.js SKINS.fox, null its plain red): how a farmer says it, within a sentence, and how a poor listener has it. */
export const FOX_COATS = [
  { coat: null, mark: 'Red as a rusty nail', small: 'red as a rusty nail', wrong: 'All white' },
  { coat: 'white', mark: 'White from nose to tail', small: 'white from nose to tail', wrong: 'Red all over' },
  { coat: 'silver', mark: 'Silver from nose to tail', small: 'silver from nose to tail', wrong: 'Red all over' },
  { coat: 'calico', mark: 'Patches in three colors', small: 'patches in three colors', wrong: 'Plain red' },
  { coat: 'piebald', mark: 'Big white patches', small: 'big white patches', wrong: 'Plain silver' },
]
/** The fox that comes to farm `farm` (0, 1) of town `town`: `{ name, coat, mark, small, wrong }`, no two on the island of one name. */
export function farmFox(town, farm) {
  return { name: FOXES[(town * 2 + farm) % FOXES.length], ...FOX_COATS[(town + farm * 2) % FOX_COATS.length] }
}
/** Which buildings of town `town` a fox visits, by index, in farm order: its farms. */
export const foxFarms = (town) => town.buildings.flatMap((b, i) => (b.trade === 'farm' ? [i] : []))

const cap = (s) => s[0].toUpperCase() + s.slice(1)
const words = (he, child) => (he ? { he: 'he', him: 'him', his: 'his', man: child ? 'boy' : 'man' } : { he: 'she', him: 'her', his: 'her', man: child ? 'girl' : 'woman' })

/** The temperament a talk is written for, from a mind's traits (talk/mind.js TRAITS): whichever they lean to most. A soldier's wariness comes out gruff or proud, never shy. */
export function temperOf(t, soldier = false) {
  const lean = Object.fromEntries(['accuracy', 'chattiness', 'boast', 'wariness', 'greed', 'kindness'].map((k) => [k, t[k] - 0.5]))
  const score = {
    boastful: lean.boast * 1.15 - 0.06,
    shy: (lean.wariness - lean.chattiness) * 0.8 - 0.02,
    jolly: (lean.chattiness + lean.kindness) * 0.75,
    kind: lean.kindness * 1.1 - lean.greed * 0.3,
    gruff: (-lean.chattiness - lean.kindness) * 0.8,
    proud: lean.accuracy * 0.75 + lean.greed * 0.4 - lean.kindness * 0.2,
  }
  if (soldier) {
    const stern = t.accuracy + t.greed > 1 ? 'proud' : 'gruff'
    score[stern] = Math.max(score[stern], score.shy)
    delete score.shy
  }
  return Object.keys(score).reduce((a, b) => (score[b] > score[a] ? b : a))
}

const nearest = (list, x, z) => list.reduce((best, p) => (best === null || Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best), null)
const far = (p, name, look) => p && { name, look, x: p.x, z: p.z, far: true }

/**
 * Town `index` of `world` (talk/world.js TalkWorld, its hideouts seated) as plain data for a Cast. `caves` and `castles` are every cave mouth and castle gate, { x, z }; `guests` the minds of folk
 * from other towns who are standing in this one.
 */
export function townCast(world, index, { caves, castles, guests = [] }) {
  const t = world.towns[index], { town } = t
  const places = { square: { name: 'the square', look: 'the fire in the middle', x: town.x, z: town.z } }
  town.buildings.forEach((b) => { const s = SHOPS[b.trade]; if (s) places[s.id] ??= { ...s, x: b.x, z: b.z } })
  const smith = t.minds.find((m) => m.trade === 'smith' && m.work !== null)
  if (smith) places.smithy = { name: 'the smithy', look: 'the open side and the tile roof', x: town.works[smith.work].x, z: town.works[smith.work].z }
  const inn = town.buildings.findIndex((b) => b.trade === 'inn')
  const people = {}
  const add = (m, guest) => {
    const role = ROLE[m.body], child = m.cls === 'child'
    if (role === undefined) throw new Error(`townCast: ${m.body} has no role`)
    const trade = guest ? undefined : town.buildings[m.home].trade
    let home = null
    if (!guest) {
      home = SHOPS[trade]?.id ?? `house${m.home}`
      if (trade === 'farm' && (places.farm.x !== town.buildings[m.home].x || places.farm.z !== town.buildings[m.home].z)) home = `house${m.home}`
      if (places[home] === undefined) {
        const b = town.buildings[m.home], owner = t.minds.find((o) => o.home === m.home && o.cls !== 'child')
        places[home] = { name: `${owner.name}'s ${trade === 'farm' ? 'farm' : 'house'}`, of: owner.id, x: b.x, z: b.z }
      }
    }
    const at = guest || child || role === 'guard' || role === 'maiden' ? 'square' : role === 'smith' && places.smithy ? 'smithy' : home
    people[m.id] = {
      id: m.id, role, name: m.name, trade: TRADE[m.body] ?? m.body, temper: temperOf(m.traits, m.cls === 'guard'), p: words(m.voice.he, child), at, home, child, guest,
      lodger: !guest && m.home === inn && role !== 'inn' && !child, shop: !guest && ((role === 'smith' && places.smithy !== undefined) || role === 'potion' || role === 'inn'),
      household: guest ? [] : m.household.map((i) => t.minds[i].id), friends: guest ? [] : m.friends.map((i) => t.minds[i].id), rival: guest || m.rival === null ? null : t.minds[m.rival].id,
    }
  }
  for (const m of t.minds) add(m, false)
  for (const m of guests) add(m, true)
  const hide = world.hideouts[index]
  const castle = hide?.kind === 'castle' ? hide : nearest(castles, town.x, town.z), cave = hide?.kind === 'cave' ? hide : nearest(caves, town.x, town.z)
  if (castle) places.castle = far(castle, 'the old castle', 'the towers')
  if (cave) places.cave = far(cave, 'the cave', 'a dark hole in the rock')
  const other = world.nearestTown(town.x, town.z, index)
  places.next = far(other.town, other.name, 'the roofs')
  const child = t.minds.find((m) => m.cls === 'child'), parent = child?.household.map((i) => t.minds[i]).find((m) => m.cls !== 'child')
  const foxes = {}
  foxFarms(town).forEach((b, k) => { const owner = t.minds.find((m) => m.home === b && m.cls !== 'child'); if (owner) foxes[owner.id] = farmFox(index, k) })
  return { kind: 'town', index, name: t.name, people, places, child: parent ? child.id : null, parent: parent?.id ?? null, hide: hide?.kind ?? null, foxes }
}

const KEY_ROOM = { throne: 'the great hall', treasury: 'the treasury', bedchamber: "the lord's bedchamber" }

/** Castle `site` (layers/castles.js) as plain data for a Cast: `folk` [{ group, i, spec }] its people, `spec` castle-folk.js's and `group` its scene group's name; `towns` [{ name, x, z }] and `caves` [{ x, z }] everywhere; `key` the role of the room its dungeon key lies in (castles/furnish.js keyChamber). */
export function castleCast(site, folk, { towns, caves, key }) {
  const near = nearest(towns, site.x, site.z), places = { castle: { name: 'this castle', look: 'the towers', x: site.x, z: site.z }, next: far(near, near.name, 'the roofs') }
  const cave = nearest(caves, site.x, site.z)
  if (cave) places.cave = far(cave, 'the cave', 'a dark hole in the rock')
  const people = {}
  for (const { group, i, spec } of folk) {
    const role = KEEP[spec.who], { he } = bodyVoice(spec.body), id = `castle:${site.seed}:${group}:${i}`
    if (role === undefined) throw new Error(`castleCast: ${spec.who} has no role`)
    let h = hash32(site.seed, i + 80) >>> 16, name = castleName(spec.who, he, h)
    // Nobody shares a given name, so "Godric" is always one man.
    const given = (s) => s.split(' ').at(-1)
    while (Object.values(people).some((p) => given(p.name) === given(name))) name = castleName(spec.who, he, ++h)
    const tempers = KEEP_TEMPER[role]
    people[id] = {
      id, role, name, trade: KEEP_TRADE[role], temper: tempers[(hash32(site.seed, 81) + i) % tempers.length], p: words(he, false), at: 'castle', home: 'castle', child: false, guest: false, lodger: false, shop: false, household: [], friends: [], rival: null,
    }
  }
  // The household within (those with a room) and its ties: friends, a feud as [the one above stairs, the one below], and a fancy.
  const home = folk.filter((f) => f.spec.room !== undefined), inside = home.map(({ group, i }) => `castle:${site.seed}:${group}:${i}`)
  const ties = householdTies(site.seed, home.map((f) => f.spec.who)), ids = (pair) => (pair === null ? null : pair.map((k) => inside[k]))
  for (const [a, b] of ties.friends.map(ids)) { people[a].friends.push(b); people[b].friends.push(a) }
  if (ties.feud !== null) { const [a, b] = ids(ties.feud); people[a].rival = b; people[b].rival = a }
  return { kind: 'castle', index: null, name: near.name, people, places, key: KEY_ROOM[key], child: null, parent: null, hide: null, foxes: {}, ties: { feud: ids(ties.feud), fancy: ids(ties.fancy) } }
}

const DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
const SLOT = /\{([\w.]+)\}/g

/** The people and places of one town or castle, and the words for them. `data` is townCast's or castleCast's. */
export class Cast {
  constructor(data) {
    Object.assign(this, data)
    /** Where a person truly stands now, `(id) => { x, z } | null` (null: not in town), or null to go by the hour (the mock-up). */
    this.live = null
    /** What castle person `id` can tell of the way about it by its wards' tier (castle-ways.js directions), `(id, wards)`; null in a town. */
    this.guide = data.guides === undefined ? null : (id, wards) => data.guides[id][wards === 'all' ? 'all' : 'shut']
    this.byRole = {}
    for (const p of Object.values(this.people)) if (!p.guest) this.byRole[p.role] ??= p.id
    for (const p of Object.values(this.people)) this.byRole[p.role] ??= p.id
  }

  person(id) {
    const p = this.people[id]
    if (p === undefined) throw new Error(`Cast: nobody ${id} in ${this.name}`)
    return p
  }

  /** Whether person `id` is `part`: their role, or the missing child's `parent`, whatever they do for a living. */
  is(id, part) { return part === 'parent' ? id === this.parent : this.person(id).role === part }

  /** The person a slot or a part names, as an id, or null when nobody here is one. */
  who(part, more = {}) {
    const key = more[`role:${part}`] ?? part
    if (this.people[key]) return key
    return (key === 'parent' ? this.parent : key === 'child' ? this.child ?? this.byRole.child : this.byRole[key]) ?? null
  }

  /** The grown-ups who live here, as ids. */
  grown() { return Object.values(this.people).filter((p) => !p.child && !p.guest).map((p) => p.id) }

  /** The place a person is at by `hour`: work by day, the fire of an evening, bed at night. */
  whereabouts(id, hour) {
    const p = this.person(id)
    if (this.kind === 'castle') return 'castle'
    return hour === 'evening' ? 'square' : hour === 'night' ? p.home : p.at
  }

  /** Where a person is, `{ x, z, id }` with `id` the place there or null for out in the open, or null when they are away. */
  locate(id, hour) {
    if (this.live === null) { const at = this.whereabouts(id, hour); return at === null ? null : { ...this.places[at], id: at } }
    const at = this.live(id)
    return at === null ? null : { x: at.x, z: at.z, id: this.placeAt(at) }
  }

  /** The id of the place at { x, z }, or null for out in the open. */
  placeAt(at) {
    let best = null, d = 14
    for (const [id, p] of Object.entries(this.places)) { const e = Math.hypot(p.x - at.x, p.z - at.z); if (!p.far && e < d) { best = id; d = e } }
    return best
  }

  /** "a short walk east": the way from `from` to `to`, each { x, z }. */
  way(from, to) {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz)
    const dir = DIRS[Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + 8) % 8]
    return { dir, text: d < 50 ? `just over there, to the ${dir}` : d < 200 ? `a short walk ${dir}` : d < 700 ? `a fair walk ${dir}` : `a long walk ${dir}` }
  }

  /**
   * What slot `key` says, or null when nothing here can fill it: {smith} a person by part, {smith.he} their pronoun ({smith.He} capital), {town} (at a castle, the nearest), {here}, {key} the room a castle's dungeon key is in, a place's {cave},
   * {cave.place}, {cave.way} the way there ({Cave.way} capital) and {cave.dir}, and whatever `more` holds.
   */
  slot(key, { speaker, from, more = {}, heard = null }) {
    if (more[key] !== undefined) return more[key]
    const [a, b] = key.split('.')
    if (key === 'town') return this.name
    if (key === 'key' || key === 'Key') return this.key ? (key === 'key' ? this.key : cap(this.key)) : null
    if (key === 'here') return this.kind === 'castle' ? 'this castle' : this.name
    // A place and a person can share an id (the inn); a place is asked for by .way, .dir or .place.
    if (['way', 'dir', 'place'].includes(b)) {
      const low = a.toLowerCase(), place = this.places[low === 'hide' ? this.hide : low]
      if (place === undefined) return null
      const said = b === 'place' ? place.name : this.way(from, place)[b === 'way' ? 'text' : 'dir']
      return a === low ? said : cap(said)
    }
    const id = this.who(a, more)
    if (id !== null) {
      if (id === speaker) return null
      const p = this.people[id]
      heard?.add(id)
      if (b === undefined) return p.name
      const low = b.toLowerCase(), said = low === 'trade' ? p.trade : p.p[low]
      if (said === undefined) throw new Error(`Cast: no slot {${key}}`)
      return b === low ? said : cap(said)
    }
    return b === undefined ? this.places[a === 'hide' ? this.hide : a]?.name ?? null : null
  }

  /** Whether `text` can be said here by `speaker`: everyone and everything it names is here, and none of them is the speaker. */
  can(text, at) { return [...text.matchAll(SLOT)].every(([, key]) => this.slot(key, { ...at, heard: null }) !== null) }

  /** `text` with its slots filled. `at.heard` collects the ids of the people it names. */
  fill(text, at) {
    return text.replace(SLOT, (_, key) => {
      const said = this.slot(key, at)
      if (said === null) throw new Error(`Cast: ${at.speaker} of ${this.name} cannot say {${key}} in ${JSON.stringify(text)}`)
      return said
    })
  }
}
