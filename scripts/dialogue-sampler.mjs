// Writes _notes/dialogue-sampler.md: scenes from the dialogue book as trees, with every way each thing can be answered. Played on the real engine in the island's real towns, so a line shows only where it could be said.
// node scripts/dialogue-sampler.mjs
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { islandCasts } from './lib/casts.mjs'
import { Cast } from '../src/v2/dialogue/cast.js'
import { Talk, newMemory, placesFor, usable } from '../src/v2/dialogue/talk.js'
import { SCENARIOS, CLEAR, setUp, setIn, fitsCast } from '../src/v2/dialogue/scenarios.js'
import { SMALL } from '../src/v2/dialogue/book/topics.js'
import { TEMPERS } from '../src/v2/dialogue/temper.js'

const { towns, castles } = await islandCasts()
const casts = [...towns, ...castles].map((d) => new Cast(d)), tempers = Object.keys(TEMPERS)

/** Every way each thing they said could have been put, in the order they said them. */
let picks = []
const pickOne = Talk.prototype.pick
Talk.prototype.pick = function (pool, path, more) {
  const at = { speaker: this.who, from: this.from, more }
  picks.push({ path, texts: usable(this.ctx, pool, path, at).map((l) => this.cast.fill(l.text, { ...at, heard: new Set() })) })
  return pickOne.call(this, pool, path, more)
}

const out = [], say = (depth, text) => out.push(`${'  '.repeat(depth)}- ${text}`)
const MOOD = { pleases: ' *(pleases)*', insults: ' *(insults)*' }

/** The talk after choosing `path` from the start, and what was said since the last choice. */
function replay(sc, cast, path) {
  const t = new Talk(sc, setUp(sc, 1, cast), cast)
  path.forEach((id, i) => { if (i === path.length - 1) picks = []; t.choose(id) })
  return t
}
function answers(depth, list) {
  for (const { path, texts } of list) {
    if (/^(WARN|LEAVE)/.test(path)) continue
    say(depth, `**They say one of ${texts.length}:**`)
    for (const x of texts) say(depth + 1, `"${x}"`)
  }
}
/** Each choice open after `path`, what it gets, and the follow-ups it opens, `deep` choices down. */
function tree(sc, cast, path, depth, deep) {
  const t = replay(sc, cast, path)
  const menus = []
  for (const c of t.choices()) {
    if (/^(where|about|give|shop|bye)$/.test(c.id)) { menus.push(c.text); continue }
    picks = []
    const next = replay(sc, cast, [...path, c.id])
    say(depth, `**You:** "${c.text}"${MOOD[c.hint] ?? ''}`)
    answers(depth + 1, picks)
    if (next.over) say(depth + 1, `*(the talk is over: ${next.over})*`)
    else if (deep > 1) tree(sc, cast, [...path, c.id], depth + 1, deep - 1)
  }
  if (menus.length) say(depth, `Also open: ${menus.map((m) => `"${m}"`).join(', ')}`)
}

out.push('# Dialogue sampler', '', 'Written by `node scripts/dialogue-sampler.mjs` from the dialogue book, so rerun it rather than edit it. Rules and reasons: `design/51-dialogue.md`.', '', '**How to read it.** Each scene is one person in a real town. Under each thing you can say is every line they might answer with, of which you hear one. The person\'s temperament picks the pool, so the same choice with a different neighbour gets different lines. *Pleases* and *insults* are how a choice lands on this person; the game never shows you that.', '')

out.push('## Scenes', '')
for (const id of ['fox', 'pumpkin', 'boast', 'dragon', 'castle', 'noises', 'caught']) {
  const base = SCENARIOS.find((s) => s.id === id), cast = casts.find((c) => fitsCast(base, c))
  const sc = { ...setIn(base, cast), cast, seed: 1 }, p = cast.person(sc.who)
  out.push(`### ${base.title}`, '', `${p.name}, a ${p.temper} ${base.who === 'inn' ? 'innkeeper' : base.who}, in ${cast.name}. ${base.blurb}`, '')
  picks = []
  new Talk(sc, setUp(sc, 1, cast), cast)
  answers(0, picks)
  tree(sc, cast, [], 0, 2)
  out.push('')
}

out.push('## What you can ask, by trade', '', 'When you walk up to someone, two of their questions are offered, the ones you have never asked that person first. Here are all of them for two trades, with every answer. Every other trade has a list of the same length.', '')
for (const role of ['guard', 'farmer']) {
  out.push(`### ${role[0].toUpperCase()}${role.slice(1)}`, '')
  for (const f of SMALL[role]) {
    say(0, `**"${f.ask}"**`)
    for (const [k, how] of [['good', 'if it pleases them'], ['say', 'anyone'], ['flat', 'if it is all one to them'], ['bad', 'if it insults them']]) {
      if (!f[k]) continue
      const who = f.land && k !== 'say' ? tempers.filter((t) => Math.sign(f.land[t] ?? f.land.any ?? 0) === { good: 1, flat: 0, bad: -1 }[k]) : []
      if (f.land && k !== 'say' && !who.length) continue
      say(1, `*${how}${who.length ? ` (${who.join(', ')})` : ''}*`)
      for (const [t, l] of Array.isArray(f[k]) ? f[k].map((l) => [null, l]) : Object.entries(f[k]).flatMap(([t, ls]) => ls.map((l) => [t, l]))) say(2, `"${l.say ?? l}"${t && t !== 'any' ? ` *(${t})*` : ''}`)
    }
  }
  out.push('')
}

out.push('## The same thing, again and again', '', 'One player, one memory. Each walks up to somebody, asks the first question offered, and leaves.', '')
for (const role of ['guard', 'farmer']) {
  const mem = newMemory(), all = casts.filter((c) => c.kind === 'town').flatMap((c) => c.grown().filter((id) => c.person(id).role === role).map((id) => [c, id]))
  if (all.length < 2) throw new Error(`dialogue-sampler: the island has fewer than two of ${role}`)
  const [a, b] = all
  out.push(`### Two ${role}s`, '')
  for (const [[cast, who], n] of [[a, 1], [a, 2], [a, 3], [b, 1], [b, 2]]) {
    const t = new Talk({ ...CLEAR, cast, who, start: 'you', place: placesFor(cast, who)[0], seed: n * 7 }, mem, cast), p = cast.person(who)
    const c = t.choices().find((x) => x.id.startsWith('ask-'))
    t.choose(c.id)
    say(0, `${p.name} (${p.temper}), visit ${n}`)
    for (const l of t.log) if (l.who === 'you' || l.who === 'them') say(1, `${l.who === 'you' ? 'You' : p.name}: "${l.text}"`)
  }
  out.push('')
}
writeFileSync(resolve(import.meta.dirname, '../_notes/dialogue-sampler.md'), `${out.join('\n')}\n`)
console.log(`_notes/dialogue-sampler.md: ${out.length} lines`)
