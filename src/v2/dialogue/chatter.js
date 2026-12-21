// Two people talking to each other within earshot (design/51-dialogue.md §Chatter): one subject, opened, answered by temperament, enlarged on and closed. Three-free, seeded.
import { mulberry32 } from '../../sim/mathx.js'
import { hash32 } from '../../sim/score.js'
import { PEOPLE, PLACES, fill } from './town.js'
import { learn } from './talk.js'
import { SUBJECTS } from './book/chatter.js'

/** What anyone in town could tell of you: [{ me: role, text, kind: 'good' | 'bad' }], text still holding its {me}. */
export function gossip(mem) {
  return Object.entries(mem.people).flatMap(([me, p]) => [
    ...p.grudges.filter((g) => g.gossip).map((g) => ({ me, text: g.gossip, kind: 'bad' })),
    ...p.deeds.filter((d) => d.gossip).map((d) => ({ me, text: d.gossip, kind: 'good' })),
  ])
}

/** Which subjects `a` and `b` could be on about, as SUBJECTS ids. */
export function subjectsFor(a, b, world, mem) {
  return Object.keys(SUBJECTS).filter((id) => {
    const s = SUBJECTS[id]
    if (s.needs === 'gossip') return gossip(mem).some((g) => g.me !== a && g.me !== b)
    return (!s.when || s.when(world)) && !s.notWith?.some((r) => r === a || r === b)
  })
}

/** The talk between `a` and `b`: { subject, lines: [{ role, id, text }], learned: [log entries], about: 'you' | 'other' }. `subject` may be null for any that fits. */
export function overhear({ a, b, subject = null, world, seed }, mem) {
  const rand = mulberry32(hash32(seed, mem.day, 9))
  const one = (list) => list[Math.floor(rand() * list.length)]
  const id = subject ?? one(subjectsFor(a, b, world, mem))
  const s = SUBJECTS[id]
  const others = Object.keys(PEOPLE).filter((r) => r !== a && r !== b && !PEOPLE[r].child && !PEOPLE[r].away)
  const x = one(others)
  const more = { 'role:x': x }
  // Names the pool a line came from, for its id.
  let from = ''
  let pools = { open: s.open, answer: s.answer, more: s.more, last: s.last }
  if (s.needs === 'gossip') {
    const g = one(gossip(mem).filter((v) => v.me !== a && v.me !== b))
    more['role:me'] = g.me
    from = `.${g.kind}`
    more.did = fill(g.text, { speaker: null, from: PLACES.square, more })
    pools = { open: s.open, answer: s.answer[g.kind], more: s.more[g.kind], last: s.last[g.kind] }
  } else if (s.byWorld) {
    const w = s.byWorld(world)
    from = `.${w}`
    pools = { open: s.open[w], answer: s.answer[w], more: s.more[w], last: s.last[w] }
  } else if (s.neighbour) {
    const t = PEOPLE[x].temper
    from = `.${t}`
    pools = { open: s.open[t], answer: s.answer, more: s.more[t], last: s.last }
  }
  const lines = [], learned = []
  const say = (role, part, list) => {
    // Nobody names themselves, or the one they are talking to, as if they were someone else.
    const named = (l) => [...l.matchAll(/\{([a-z]+)[.}]/g)].some(([, k]) => { const r = more[`role:${k}`] ?? k; return r === a || r === b })
    const ok = list.map((text, i) => ({ text, i })).filter((l) => !named(l.text))
    if (!ok.length) throw new Error(`chatter: ${a} and ${b} have no ${part} for ${id}`)
    const l = one(ok), heard = new Set()
    const text = fill(l.text, { speaker: role, from: PLACES.square, more, heard })
    lines.push({ role, id: `chatter.${id}.${part}${from}${part === 'answer' ? `.${PEOPLE[role].temper}` : ''}.${l.i}`, text })
    learn(mem, text, heard, learned)
  }
  say(a, 'open', pools.open)
  say(b, 'answer', pools.answer[PEOPLE[b].temper])
  say(a, 'more', pools.more)
  say(b, 'last', pools.last)
  return { subject: id, lines, learned, about: s.needs === 'gossip' ? 'you' : 'other' }
}
