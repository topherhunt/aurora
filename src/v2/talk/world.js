// What there is to talk about (_notes/conversation-and-quests.md): the towns, their buildings and their people as named things with places, built from layers/towns.js `planTowns` and the seed. Every answer an NPC gives is a claim about one of these, so it can be checked by walking there. Three-free.

import { mulberry32 } from '../../sim/mathx.js'
import { hash32 } from '../../sim/score.js'
import { castMinds, townName } from './mind.js'
import { townNews } from './town-news.js'

// North is -z (sim/horizon.js), east +x.
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
// [metres under which, words]. Walkers go about 1 m/s.
const BANDS = [[6, 'right here'], [25, "a stone's throw"], [90, 'a short walk'], [400, 'a fair walk'], [1500, 'a long walk'], [Infinity, 'a long road']]

export const TRADE_PLACE = { smith: 'the smithy', potions: 'the potion shop', inn: 'the inn', farm: 'the farm' }
// What players ask for by title, and the body that holds it.
export const TITLES = { elder: 'jarlsthane', smith: 'blacksmith', potionmaster: 'alchemist', innkeeper: 'innkeeper', healer: 'healer' }

export function compass(dx, dz) {
  const a = Math.atan2(dx, -dz)
  return COMPASS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]
}

export function band(d) {
  return BANDS.find(([m]) => d < m)[1]
}

export class TalkWorld {
  /** `towns` as planTowns returns them, in order. */
  constructor(seed, towns) {
    this.seed = seed
    this.towns = towns.map((town, index) => ({ town, index, name: townName(seed, index), minds: castMinds(seed, town, index) }))
    this.people = new Map()
    for (const t of this.towns) for (const m of t.minds) this.people.set(m.id, m)
    this._news = new Map()
    this.seatDeer(null)
    // Each town's missing-child hideout (quests.js hideouts), none until seated.
    this.hideouts = this.towns.map(() => null)
  }

  /** Town `index`'s gossip (town-news.js), rolled once the hideouts and roosts it tells of are seated. */
  news(index) {
    if (!this._news.has(index)) this._news.set(index, townNews(this, this.towns[index]))
    return this._news.get(index)
  }

  /** Seats each town's hideout, `list` as quests.js hideouts returns it, one a town. */
  seatHideouts(list) {
    if (list.length !== this.towns.length) throw new Error(`TalkWorld: ${list.length} hideouts for ${this.towns.length} towns`)
    this.hideouts = list
    this._news.clear()
  }

  /**
   * Seats the roosts near the towns, `sites`, and the town whose man took credit for a dragon his pet deer fought off: the one nearest any of `sites` (roosts, `{ x, z }`), else a seeded pick. Sets and returns `deer`, `{ town, owner }`, `owner` that town's grown-up of greatest boast, or null in a world with no towns (a glade).
   */
  seatDeer(sites) {
    this.roosts = sites ?? []
    this._news.clear()
    this.deer = null
    if (this.towns.length === 0) return null
    let town
    if (sites === null || sites.length === 0) town = Math.min(this.towns.length - 1, (mulberry32(hash32(this.seed, 0xdee7))() * this.towns.length) | 0)
    else {
      const near = (t) => Math.min(...sites.map((s) => Math.hypot(s.x - t.town.x, s.z - t.town.z)))
      town = this.towns.reduce((best, t) => (near(t) < near(this.towns[best]) ? t.index : best), 0)
    }
    const folk = this.towns[town].minds.filter((m) => m.cls !== 'child').sort((a, b) => b.traits.boast - a.traits.boast || a.index - b.index)
    if (folk.length === 0) throw new Error(`TalkWorld: town ${town} has no grown-up to own the deer`)
    this.deer = { town, owner: folk[0].id }
    return this.deer
  }

  person(id) {
    const m = this.people.get(id)
    if (m === undefined) throw new Error(`TalkWorld: no person ${id}`)
    return m
  }

  /** The one of town `index`'s folk in body `body`: a town holds at most one of each. */
  folk(index, body) {
    const m = this.towns[index].minds.find((o) => o.body === body)
    if (m === undefined) throw new Error(`TalkWorld: town ${index} has no ${body}`)
    return m
  }

  townOf(mind) {
    return this.towns[mind.town]
  }

  /** The town whose ground (x, z) is on, or null out in the wild. */
  townAt(x, z) {
    return this.towns.find(({ town }) => Math.hypot(x - town.x, z - town.z) <= town.radius) ?? null
  }

  /** The nearest town to (x, z) other than `except` (an index or null). */
  nearestTown(x, z, except = null) {
    let best = null
    for (const t of this.towns) {
      if (t.index === except) continue
      const d = Math.hypot(x - t.town.x, z - t.town.z)
      if (best === null || d < best.d) best = { t, d }
    }
    if (best === null) throw new Error('TalkWorld: no towns')
    return best.t
  }

  /** What building `bi` of town entry `t` is called: its trade's place, else its keeper's house. */
  buildingLabel(t, bi) {
    const b = t.town.buildings[bi]
    if (b.trade !== undefined && TRADE_PLACE[b.trade]) return TRADE_PLACE[b.trade]
    const owner = t.minds.find((m) => m.home === bi && m.cls !== 'child')
    return owner ? `${owner.name}'s house` : `the empty ${b.kind}`
  }

  /** Where `mind` is found most days: `{ x, z, label, building }`, at their work when it has a place of its own, else at home. */
  placeOf(mind) {
    const t = this.townOf(mind)
    if (mind.trade === 'smith' && mind.work !== null) {
      const w = t.town.works[mind.work]
      return { x: w.x, z: w.z, label: 'the smithy', building: null }
    }
    return this.buildingPlace(t, mind.home)
  }

  buildingPlace(t, bi) {
    const b = t.town.buildings[bi]
    return { x: b.x, z: b.z, label: this.buildingLabel(t, bi), building: bi }
  }

  /** The person of town entry `t` holding title `title` (TITLES), or null. */
  titled(t, title) {
    const body = TITLES[title]
    if (body === undefined) throw new Error(`TalkWorld: no title ${title}`)
    return t.minds.find((m) => m.body === body) ?? null
  }

  /** How to get from `from` to `to` ({x, z}) in words: `{ dir, far, d, near }`, `near` the label of a named place within 12 m of `to` in town entry `t` (other than `to` itself), for "by the inn". */
  way(from, to, t = null) {
    const dx = to.x - from.x
    const dz = to.z - from.z
    const d = Math.hypot(dx, dz)
    let near = null
    if (t !== null) {
      if (Math.hypot(to.x - t.town.x, to.z - t.town.z) < 12) near = 'the fire'
      else {
        let best = 12
        t.town.buildings.forEach((b, bi) => {
          const e = Math.hypot(b.x - to.x, b.z - to.z)
          if (e > 0.5 && e < best && b.trade !== undefined && TRADE_PLACE[b.trade]) { best = e; near = TRADE_PLACE[b.trade] }
        })
      }
    }
    return { dir: compass(dx, dz), far: band(d), d, near }
  }
}
