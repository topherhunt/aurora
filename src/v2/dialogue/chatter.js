// Two people talking to each other within earshot (design/51-dialogue.md §Chatter): one subject, opened, answered by temperament, enlarged on and closed. Three-free, seeded.
import { mulberry32 } from '../../sim/mathx.js'
import { hash32 } from '../../sim/score.js'
import { learn } from './talk.js'
import { SUBJECTS } from './book/chatter.js'
import { clipFor } from './book/clips.js'

/** What anyone of `cast` could tell of you: [{ me: a person's id, text, kind: 'good' | 'bad' }], text still holding its {me}. */
export function gossip(mem, cast) {
  return Object.entries(mem.people).filter(([me]) => cast.people[me]).flatMap(([me, p]) => [
    ...p.grudges.filter((g) => g.gossip).map((g) => ({ me, text: g.gossip, kind: 'bad' })),
    ...p.deeds.filter((d) => d.gossip).map((d) => ({ me, text: d.gossip, kind: 'good' })),
  ])
}

/** Whose farm fox `a` and `b` could be on about: owners who are neither of them. */
const keepers = (cast, a, b) => Object.keys(cast.foxes).filter((id) => id !== a && id !== b)

/** Which subjects `a` and `b` (people of `cast`) could be on about, as SUBJECTS ids. */
export function subjectsFor(a, b, world, mem, cast) {
  return Object.keys(SUBJECTS).filter((id) => {
    const s = SUBJECTS[id]
    if (s.of && s.of !== cast.kind) return false
    if (s.needs === 'gossip') return gossip(mem, cast).some((g) => g.me !== a && g.me !== b)
    if (s.needs === 'fox') return keepers(cast, a, b).length > 0
    if (s.neighbour) return cast.grown().some((x) => x !== a && x !== b)
    return (!s.when || s.when(world)) && !s.notWith?.some((r) => cast.is(a, r) || cast.is(b, r))
  })
}

/** What hearing `line` (one of overhear's) teaches you, as log entries. */
export function hear(line, mem, cast) {
  const log = []
  learn(mem, cast, line.text, line.heard, log)
  return log
}

/** The talk between `a` and `b`: { subject, lines: [{ who, id, text, clip, heard }], about: 'you' | 'other' }, `heard` whom the line names (hear()). `subject` may be null for any that fits; the words depend only on the subject, the seed and the day unless it is gossip. */
export function overhear({ a, b, subject = null, world, seed }, mem, cast) {
  const rand = mulberry32(hash32(seed, mem.day, 9))
  const one = (list) => list[Math.floor(rand() * list.length)]
  const id = subject ?? one(subjectsFor(a, b, world, mem, cast))
  const s = SUBJECTS[id], at = cast.places.square ?? cast.places.castle
  const others = cast.grown().filter((r) => r !== a && r !== b), x = others.length ? one(others) : null
  const more = x === null ? {} : { 'role:x': x }
  // Names the pool a line came from, for its id.
  let from = ''
  let pools = { open: s.open, answer: s.answer, more: s.more, last: s.last }
  if (s.needs === 'gossip') {
    const g = one(gossip(mem, cast).filter((v) => v.me !== a && v.me !== b))
    more['role:me'] = g.me
    from = `.${g.kind}`
    more.did = cast.fill(g.text, { speaker: null, from: at, more })
    pools = { open: s.open, answer: s.answer[g.kind], more: s.more[g.kind], last: s.last[g.kind] }
  } else if (s.needs === 'fox') {
    more['role:keeper'] = one(keepers(cast, a, b))
    more.fox = cast.foxes[more['role:keeper']].name
  } else if (s.byWorld) {
    const w = s.byWorld(world)
    from = `.${w}`
    pools = { open: s.open[w], answer: s.answer[w], more: s.more[w], last: s.last[w] }
  } else if (s.neighbour) {
    const t = cast.person(x).temper
    from = `.${t}`
    pools = { open: s.open[t], answer: s.answer, more: s.more[t], last: s.last }
  }
  const lines = []
  // Nobody names themselves, or the one they are talking to, as if they were someone else.
  const named = (text) => [...text.matchAll(/\{([a-z]+)(?:\.(\w+))?\}/gi)].some(([, k, part]) => !['way', 'dir', 'place'].includes(part) && more[k] === undefined && [a, b].includes(cast.who(k, more)))
  const say = (who, part, list) => {
    const { temper } = cast.person(who)
    const ok = list.map((l, i) => ({ text: l.say ?? l, when: l.when, i })).filter((l) => (!l.when || l.when({ cast, world })) && !named(l.text) && cast.can(l.text, { speaker: who, from: at, more }))
    if (!ok.length) throw new Error(`chatter: ${a} and ${b} of ${cast.name} have no ${part} for ${id}`)
    const l = one(ok), heard = new Set()
    const text = cast.fill(l.text, { speaker: who, from: at, more, heard })
    const line = `chatter.${id}.${part}${from}${part === 'answer' ? `.${temper}` : ''}.${l.i}`
    lines.push({ who, id: line, text, clip: clipFor(line, text, cast.person(who).temper), heard })
  }
  say(a, 'open', pools.open)
  say(b, 'answer', pools.answer[cast.person(b).temper])
  say(a, 'more', pools.more)
  say(b, 'last', pools.last)
  return { subject: id, lines, about: s.needs === 'gossip' ? 'you' : 'other' }
}
