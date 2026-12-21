// Who each person is beneath their trade (_notes/conversation-and-quests.md): a name, a household, friends and a rival, and a temperament, rolled from the world seed and the town so every client meets the same people. Three-free.

import { mulberry32 } from '../../sim/mathx.js'
import { hash32 } from '../../sim/score.js'
import { TRADES } from '../layers/trades.js'
import { quirkOf } from './quirks.js'

const SALT = { town: 7101, mind: 7102, ties: 7103, leafkin: 7104, voice: 7105 }

export const TRAITS = ['honesty', 'accuracy', 'chattiness', 'boast', 'wariness', 'greed', 'kindness']

// Added to a uniform roll before clamping: what a body's trade or class leans toward.
const LEAN = {
  travel: { honesty: -0.1, wariness: 0.1 },
  guard: { honesty: 0.15, wariness: 0.25, chattiness: -0.15 },
  child: { accuracy: -0.3, wariness: -0.3, boast: 0.15, greed: -0.2 },
  thief: { honesty: -0.4, greed: 0.3 },
  skald: { boast: 0.4, chattiness: 0.35, accuracy: -0.1 },
  healer: { kindness: 0.35, honesty: 0.15 },
  trapper: { chattiness: -0.25, accuracy: 0.15 },
  innkeeper: { chattiness: 0.35, wariness: -0.15 },
  blacksmith: { greed: 0.2, honesty: 0.1 },
  alchemist: { accuracy: 0.2, boast: 0.15 },
  jarlsthane: { wariness: 0.2, boast: 0.15 },
  herbalist: { kindness: 0.2, accuracy: 0.1 },
  shepherd: { kindness: 0.1 },
}

// Each body's baked voice (tools/voice/pack.mjs) and pronoun, as tools/characters/characters.json tags its avatar.
const FEMALE = new Set(['farmer', 'fisherman', 'innkeeper', 'herbalist', 'alchemist', 'thief', 'healer', 'shieldmaiden', 'battlemage'])
const GIRLS = new Set(['child-villager-1', 'child-villager-3'])
const BOYS = new Set(['child-villager-2', 'child-traveler-1'])
// A person's own sound over their body's voice: playbackRate within 1 +- `rate`, a treble tilt within +- `tilt` dB.
export const VOICE = { rate: 0.05, tilt: 3, leafkinRate: 1.5 }

/** The voice body `body` speaks with: `{ pack, he }`, `he` false for she. */
export function bodyVoice(body) {
  if (body === 'leafkin') return { pack: 'leafkin', he: false }
  if (GIRLS.has(body)) return { pack: 'girl', he: false }
  if (BOYS.has(body)) return { pack: 'boy', he: true }
  return FEMALE.has(body) ? { pack: 'woman', he: false } : { pack: 'man', he: true }
}

function voiceOf(rand, body) {
  const { pack, he } = bodyVoice(body)
  const rate = (pack === 'leafkin' ? VOICE.leafkinRate : 1) * (1 + (rand() * 2 - 1) * VOICE.rate)
  return { pack, he, rate, tilt: (rand() * 2 - 1) * VOICE.tilt }
}

// Each person's name goes with how they look; no two in a town share one.
const WOMEN = [
  'Ragna', 'Tove', 'Sigrun', 'Ylva', 'Asta', 'Gisela', 'Solveig', 'Hilde', 'Ingrid', 'Brynja', 'Freydis', 'Gunnhild', 'Thora', 'Dagny', 'Signe', 'Embla', 'Liv',
  'Wenna', 'Mara', 'Runa', 'Kelda', 'Jorun', 'Bodil', 'Hedda', 'Maren', 'Vigdis',
]
const MEN = [
  'Eirik', 'Halvard', 'Bjarni', 'Torvald', 'Leif', 'Orm', 'Arne', 'Sten', 'Kare', 'Ulf', 'Ivar', 'Rune', 'Finn', 'Hakon', 'Odd', 'Tomas', 'Edvin', 'Alvar', 'Esben',
  'Ketil', 'Njal', 'Yngve',
]
const TOWN_HEAD = ['Brack', 'Ost', 'Hollin', 'Gray', 'Ash', 'Thorn', 'Elder', 'Fenn', 'Kettle', 'Mire', 'Wolf', 'Stone', 'Birch', 'Raven', 'Cold', 'Haw']
const TOWN_TAIL = ['water', 'ry', 'stead', 'by', 'ford', 'mere', 'holt', 'wick', 'dale', 'fell', 'heim', 'vik', 'ness', 'garth']
const LEAFKIN_NAMES = ['Pip', 'Nub', 'Tuk', 'Mossle', 'Burr', 'Snib', 'Quill', 'Dob', 'Fennick', 'Wort', 'Grub', 'Tansy', 'Lumm', 'Skib', 'Hob', 'Peck']

const pick = (rand, list) => list[(rand() * list.length) | 0]
const clamp01 = (v) => Math.max(0, Math.min(1, v))

function temperament(rand, leans) {
  const t = {}
  for (const k of TRAITS) {
    // The mean of two rolls: most people sit near the middle, the extremes are rare and so remembered.
    let v = (rand() + rand()) / 2
    for (const lean of leans) v += lean?.[k] ?? 0
    t[k] = clamp01(v)
  }
  return t
}

/** Town `index`'s name, the same on every client. */
export function townName(seed, index) {
  const rand = mulberry32(hash32(seed, SALT.town, index))
  const head = pick(rand, TOWN_HEAD)
  let tail = pick(rand, TOWN_TAIL)
  if (head.toLowerCase().endsWith(tail[0])) tail = TOWN_TAIL[(TOWN_TAIL.indexOf(tail) + 1) % TOWN_TAIL.length]
  return head + tail
}

/** A mind for each of the town's folk (layers/towns.js `town.folk`), in folk order: `{ id, kind, name, body, trade, cls, home, work, household, friends, rival, traits, voice, quirk }`, ties as folk indexes. */
export function castMinds(seed, town, townIndex) {
  const rand = mulberry32(hash32(seed, SALT.mind, townIndex))
  const women = [...WOMEN], men = [...MEN]
  const voices = mulberry32(hash32(seed, SALT.voice, townIndex))
  const minds = town.folk.map((f, i) => {
    const cls = TRADES.roles[f.body]
    if (cls === undefined) throw new Error(`castMinds: ${f.body} has no class in TRADES.roles`)
    const names = bodyVoice(f.body).he ? men : women
    const name = names.splice((rand() * names.length) | 0, 1)[0]
    return { id: `${town.id}:${i}`, index: i, kind: 'human', town: townIndex, name, body: f.body, trade: f.trade, cls, home: f.home, work: f.work, household: [], friends: [], rival: null, traits: temperament(rand, [LEAN[cls], LEAN[f.body]]), voice: voiceOf(voices, f.body) }
  })
  for (const m of minds) m.quirk = quirkOf(seed, m)
  // Lodgers at the inn are nobody's household; a child there is the innkeeper's.
  const inn = town.buildings.findIndex((b) => b.trade === 'inn')
  const lodges = (m) => m.home === inn && m.trade !== 'inn' && m.cls !== 'child'
  for (const m of minds) if (!lodges(m)) m.household = minds.filter((o) => o !== m && o.home === m.home && !lodges(o)).map((o) => o.index)
  const ties = mulberry32(hash32(seed, SALT.ties, townIndex))
  for (const m of minds) {
    const others = minds.filter((o) => o !== m && !m.household.includes(o.index))
    while (m.friends.length < 2 && others.length > 0) {
      const o = others.splice((ties() * others.length) | 0, 1)[0]
      if (o.rival === m.index) continue
      m.friends.push(o.index)
      if (!o.friends.includes(m.index)) o.friends.push(m.index)
    }
    if (m.rival === null && ties() < 0.4) {
      const free = others.filter((o) => o.rival === null && !m.friends.includes(o.index))
      if (free.length > 0) {
        const o = pick(ties, free)
        m.rival = o.index
        o.rival = m.index
      }
    }
  }
  return minds
}

/** A leafkin's mind. Leafkin are honest and spacey, wary until fed. */
function leafkinMind(seed, i, name, home, rand, voices) {
  const lean = { honesty: 0.2, accuracy: -0.25, wariness: 0.3, boast: -0.1 }
  return { id: `lk${seed.toString(36)}:${i}`, index: i, kind: 'leafkin', name, body: 'leafkin', trade: 'gather', cls: 'leafkin', home, work: null, household: [], friends: [], rival: null, traits: temperament(rand, [lean]), voice: voiceOf(voices, 'leafkin') }
}

/** Minds for a leafkin village's `count` villagers seeded `seed` (villagers.js), `homes[i]` villager i's house. */
export function villageMinds(seed, count, homes) {
  const rand = mulberry32(hash32(seed, SALT.leafkin))
  const names = [...LEAFKIN_NAMES]
  const voices = mulberry32(hash32(seed, SALT.voice))
  const minds = Array.from({ length: count }, (_, i) => {
    const name = names.length > 0 ? names.splice((rand() * names.length) | 0, 1)[0] : `${pick(rand, LEAFKIN_NAMES)}-${i}`
    return leafkinMind(seed, i, name, homes[i], rand, voices)
  })
  for (const m of minds) m.household = minds.filter((o) => o !== m && o.home === m.home).map((o) => o.index)
  return minds
}

/** The mind of homebody `id` (render/residents.js) of house `home`, the same for a seed and id every session, so her rapport with it keeps. */
export function homebodyMind(seed, id, home) {
  const rand = mulberry32(hash32(seed, SALT.leafkin, id))
  return leafkinMind(seed, id, pick(rand, LEAFKIN_NAMES), home, rand, mulberry32(hash32(seed, SALT.voice, id)))
}
