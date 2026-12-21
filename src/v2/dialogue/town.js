// Who and what is really there: the roster, the places and what is true today, and the slots a line fills from them. A person is
// only ever a slot, so a line cannot name anyone who isn't here (design/51-dialogue.md §The first rule). This is the mock-up's town;
// in the game the same shape comes from the town she is in. Three-free.

const man = { he: 'he', him: 'him', his: 'his', man: 'man' }
const woman = { he: 'she', him: 'her', his: 'her', man: 'woman' }

// By role, which is what lines name. `at` is where they are by day; a child is not spoken to.
export const PEOPLE = {
  farmer: { name: 'Hedda', trade: 'farmer', temper: 'kind', p: woman, at: 'farm', home: 'farm' },
  smith: { name: 'Halvard', trade: 'blacksmith', temper: 'gruff', p: man, at: 'smithy', home: 'smithhouse', shop: true },
  potion: { name: 'Sigrun', trade: 'alchemist', temper: 'proud', p: woman, at: 'potions', home: 'potions', shop: true },
  inn: { name: 'Maren', trade: 'innkeeper', temper: 'jolly', p: woman, at: 'inn', home: 'inn', shop: true },
  herb: { name: 'Tove', trade: 'herbalist', temper: 'shy', p: woman, at: 'herbhouse', home: 'herbhouse' },
  parent: { name: 'Arne', trade: 'woodcutter', temper: 'kind', p: man, at: 'woodhouse', home: 'woodhouse' },
  miner: { name: 'Ketil', trade: 'miner', temper: 'jolly', p: man, at: 'minerhouse', home: 'minerhouse' },
  skald: { name: 'Orm', trade: 'skald', temper: 'boastful', p: man, at: 'inn', home: 'inn' },
  trapper: { name: 'Kare', trade: 'trapper', temper: 'gruff', p: man, at: null, home: null, away: 'road' },
  guard: { name: 'Sten', trade: 'castle guard', temper: 'gruff', p: man, at: null, home: null, away: 'castle' },
  mage: { name: 'Freydis', trade: 'battlemage', temper: 'proud', p: woman, at: null, home: null, away: 'castle' },
  child: { name: 'Finn', trade: 'child', temper: 'kind', p: man, at: 'square', home: 'woodhouse', child: true },
}

export const TOWN = 'Ravenby'

// Metres east and south of the square. `look` is how you'd know it.
export const PLACES = {
  square: { name: 'the square', x: 0, z: 0, look: 'the open ground in the middle' },
  smithy: { name: 'the smithy', x: -40, z: -12, look: 'the open side and the tile roof' },
  potions: { name: 'the potion shop', x: 30, z: -38, look: 'the shelf of jars' },
  inn: { name: 'the inn', x: 12, z: 24, look: 'the biggest door' },
  farm: { name: 'the farm', x: 96, z: 44, look: 'the fence and the pumpkins' },
  smithhouse: { name: "Halvard's house", of: 'smith', x: -52, z: 14, look: 'the house nearest the smithy' },
  herbhouse: { name: "Tove's house", of: 'herb', x: 58, z: -64, look: 'the last house before the trees' },
  woodhouse: { name: "Arne's house", of: 'parent', x: -66, z: 58, look: 'the woodpile' },
  minerhouse: { name: "Ketil's house", of: 'miner', x: 40, z: 66, look: 'the house below the inn' },
  next: { name: 'Ostmere', x: 260, z: -1900, look: 'the signpost at the edge of town', far: true },
  cave: { name: 'the cave', x: -420, z: -390, look: 'a dark mouth at the foot of the cliff', far: true },
  castle: { name: 'Hollinfell castle', x: 900, z: 1300, look: 'the towers', far: true },
}
// Where each scene is set, for directions.
export const SETTING = { street: 'square', inn: 'inn', road: { x: 120, z: -500 }, castle: 'castle' }

/** The place `id` a person is at by `hour`: work by day, the inn of an evening, bed at night. */
export function whereabouts(role, hour) {
  const p = PEOPLE[role]
  if (p.at === null) return null
  if (hour === 'night') return p.home
  if (hour === 'evening' && !['farm', 'potions'].includes(p.home)) return 'inn'
  return p.at
}

const DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
/** "a short walk east": the way from `from` to place `id`, each { x, z }. */
export function way(from, id) {
  const to = PLACES[id]
  const dx = to.x - from.x, dz = to.z - from.z
  const d = Math.hypot(dx, dz)
  const dir = DIRS[Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + 8) % 8]
  return { dir, text: d < 50 ? `just over there, to the ${dir}` : d < 200 ? `a short walk ${dir}` : d < 700 ? `a fair walk ${dir}` : `a long walk ${dir}` }
}

const cap = (s) => s[0].toUpperCase() + s.slice(1)

/**
 * Fills a line's {slots}: {smith} a person by role, {smith.he} their pronoun ({smith.He} capital), {town}, {next}, {castle},
 * {cave.way} the way there ({Cave.way} capital), and whatever `more` holds. `heard` collects the roles it names. Throws on a slot nobody fills, and on a speaker naming themselves.
 */
export function fill(text, { speaker, from, more = {}, heard = null }) {
  return text.replace(/\{([\w.]+)\}/g, (_, key) => {
    if (more[key] !== undefined) return more[key]
    const [a, b] = key.split('.')
    if (a === 'town') return TOWN
    const role = more[`role:${a}`] ?? a
    const p = PEOPLE[role]
    // A place and a person can share an id (the inn); a place is asked for by .way or .place.
    if (b === 'way') return a === a.toLowerCase() ? way(from, a).text : cap(way(from, a.toLowerCase()).text)
    if (b === 'dir') return way(from, a).dir
    if (b === 'place') return PLACES[a].name
    if (p !== undefined) {
      if (role === speaker) throw new Error(`dialogue: ${speaker} names themselves in ${JSON.stringify(text)}`)
      heard?.add(role)
      if (b === undefined) return p.name
      const low = b.toLowerCase()
      if (b === 'trade') return p.trade
      if (p.p[low] === undefined) throw new Error(`dialogue: no slot {${key}} in ${JSON.stringify(text)}`)
      return b === low ? p.p[low] : cap(p.p[low])
    }
    if (b === undefined && PLACES[a] !== undefined) return PLACES[a].name
    throw new Error(`dialogue: no slot {${key}} in ${JSON.stringify(text)}`)
  })
}
