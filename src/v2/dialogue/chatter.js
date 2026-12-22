// Two people talking to each other within earshot (design/51-dialogue.md §Chatter): one subject, opened, answered by temperament, enlarged on and closed, in the recorded pieces of book/gossip.js. Three-free, seeded.
import { mulberry32 } from '../../sim/mathx.js'
import { hash32 } from '../../sim/score.js'
import { learn } from './talk.js'
import { GOOD, SUBJECTS, TALES } from './book/chatter.js'
import { broken, called, sentences, wordsOf } from './book/gossip.js'
import { reunited, together } from '../castles/household.js'

/** Whether `a` can speak of person `id` to `b` by their role and be understood: it is neither of them (but `a` may tell of themselves), nor called what either is, nor "a traveller", who would be somebody new at each mention. */
const speakable = (cast, id, a, b) => {
  const as = (who) => called(cast.person(who).role)
  return id !== b && as(id) !== as(b) && (id === a || (as(id) !== as(a) && as(id) !== 'traveller'))
}

/** What `a` could tell `b` of you: [{ me: whom you did it to, deed, about, kind: 'good' | 'bad' }], `about` null when it was about nothing in particular. */
export function gossip(mem, cast, a, b) {
  return Object.entries(mem.people).filter(([me]) => cast.people[me] && speakable(cast, me, a, b)).flatMap(([me, p]) => [...p.grudges, ...p.deeds].map(({ tale }) => {
    const [deed, about = null] = tale.split('/')
    return { me, deed, about, kind: GOOD.has(deed) ? 'good' : 'bad' }
  }))
}

/** Whose farm fox `a` could tell `b` of. */
const keepers = (cast, a, b) => Object.keys(cast.foxes).filter((id) => speakable(cast, id, a, b))
/** The two of castle tie `tie` ('feud' or 'fancy', cast.js) `a` could tell `b` of, as [x, y], or null: both able to walk to each other now and sayable by role. */
const tied = (cast, tie, a, b, world) => {
  const pair = cast.ties[tie]
  if (pair === null) return null
  const [x, y] = pair
  return together(world, x, y) && speakable(cast, x, a, b) && speakable(cast, y, a, b) ? pair : null
}
/** Whom `a` and `b` could be on about: grown-ups who live here and are neither of them. */
export const neighbours = (cast, a, b) => cast.grown().filter((id) => id !== a && speakable(cast, id, a, b))

/** Which subjects `a` and `b` (people of `cast`) could be on about, `a` raising it, as SUBJECTS ids. */
export function subjectsFor(a, b, world, mem, cast) {
  return Object.keys(SUBJECTS).filter((id) => {
    const s = SUBJECTS[id]
    if (s.of && s.of !== cast.kind) return false
    if (s.needs === 'gossip') return gossip(mem, cast, a, b).length > 0
    if (s.needs === 'fox') return keepers(cast, a, b).length > 0
    if (s.neighbour) return neighbours(cast, a, b).length > 0
    if (s.needs === 'tie') return tied(cast, s.tie, a, b, world) !== null
    if (s.reunited) return reunited(world, a, b)
    return (!s.when || s.when(world)) && !s.notWith?.some((r) => cast.is(a, r) || cast.is(b, r))
  })
}

/** What hearing `line` (one of overhear's) teaches you, as log entries. */
export function hear(line, mem, cast) {
  const log = []
  // The fox goes by "the fox" here and by name in a talk.
  learn(mem, cast, line.fox === null ? line.text : `${line.text} ${cast.foxes[line.fox].name}`, line.heard, log)
  return log
}

/**
 * The talk between `a` and `b`: { subject, lines: [{ who, id, said, text, heard, fox }], about: 'you' | 'other' }: `said` its sentences of pieces (audio/stitch.js) and `text` their words, `heard` whom it tells you of and `fox` whose fox, or null (hear()).
 * `subject` may be null for any that fits; the words depend only on the subject, the seed and the day unless it is gossip.
 */
export function overhear({ a, b, subject = null, world, seed }, mem, cast) {
  const rand = mulberry32(hash32(seed, mem.day, 9))
  const one = (list) => list[Math.floor(rand() * list.length)]
  const id = subject ?? one(subjectsFor(a, b, world, mem, cast))
  const s = SUBJECTS[id], tb = cast.person(b).temper
  // What a line's `when` may ask.
  const now = { ...world, boy: cast.child !== null && cast.person(cast.child).p.he === 'he' }
  // Whom a slot stands for.
  const who = { lord: cast.who('lord'), parent: cast.parent }
  let pools = { open: s.open, answer: s.answer[tb], more: s.more, last: s.last }, fox = null, tale = null
  if (s.needs === 'gossip') {
    tale = one(gossip(mem, cast, a, b))
    who.me = tale.me
    const { kind, me } = tale
    pools = {
      open: s.open.map((l) => l.replace('{tale}', TALES[tale.deed] ?? `stranger ${tale.deed} >{me}`)), answer: s.answer[kind][tb],
      more: (s.more[tale.deed] ?? s.more[kind])[cast.person(me).temper], last: kind === 'bad' && me !== a && cast.person(b).rival === me ? s.rival : s.last[kind][tb],
    }
    if (tale.about !== null) {
      pools.answer = pools.answer.map((l) => `${l}/${s.ask.about}`)
      pools.more = pools.more.map((l) => `about >${tale.about}/${l}`)
    } else if (tb !== 'gruff' && rand() < 0.5) pools.answer = pools.answer.map((l) => `${l}/${s.ask.felt}`) // the gruff don't ask how anyone took it
  } else if (s.needs === 'fox') {
    who.keeper = one(keepers(cast, a, b))
    fox = who.keeper
  } else if (s.byWorld) {
    const w = s.byWorld(world)
    pools = { open: s.open[w], answer: s.answer[w][tb], more: s.more[w], last: s.last[w] }
  } else if (s.needs === 'tie') {
    [who.x, who.y] = tied(cast, s.tie, a, b, world)
  } else if (s.neighbour) {
    who.x = one(neighbours(cast, a, b))
    const t = cast.person(who.x).temper
    pools = { open: s.open[t], answer: s.answer[t][tb], more: s.more[t], last: s.last[t] }
  }

  const piece = (speaker, key) => (who[key] === speaker ? 'me' : called(cast.person(who[key]).role))
  /** `line` as `speaker` would say it to `other`, or null if they can't. */
  const fill = (line, speaker, other) => {
    const slots = [...line.matchAll(/\{(\w+)\}/g)].map(([, k]) => k)
    if (slots.some((k) => who[k] === undefined || who[k] === null || !speakable(cast, who[k], speaker, other))) return null
    const turn = line.replace(/\{(\w+)\}/g, (_, k) => piece(speaker, k))
    return turn.split('/').some((x) => broken(x.trim().split(/\s+/)) !== null) && slots.some((k) => who[k] === speaker) ? null : { slots, turn }
  }
  // Those a role tells apart from everyone else here.
  const alone = (p) => Object.values(cast.people).filter((q) => called(q.role) === called(cast.person(p).role)).length === 1
  const lines = [], used = { [a]: new Set(), [b]: new Set() }
  const say = (speaker, other, part) => {
    // Nobody says the same thing twice.
    const ok = pools[part].filter((l) => !l.when || now[l.when]).map((l) => fill(l.say ?? l, speaker, other)).filter((l) => l !== null && !l.turn.split('/').some((x) => used[speaker].has(x)))
    if (!ok.length) throw new Error(`chatter: ${a} and ${b} of ${cast.name} have no ${part} for ${id}`)
    const { slots, turn } = one(ok), said = sentences(turn), heard = new Set(slots.map((k) => who[k]).filter((p) => p !== speaker && alone(p)))
    for (const x of turn.split('/')) used[speaker].add(x)
    if (id === 'missing' && turn.includes('weeone')) heard.add(cast.child)
    lines.push({ who: speaker, id: `chatter.${id}.${part}`, said, text: wordsOf(said), heard, fox: said.flat().some((k) => k === 'fox' || k === '>fox') ? fox : null })
  }
  say(a, b, 'open')
  say(b, a, 'answer')
  say(a, b, 'more')
  say(b, a, 'last')
  return { subject: id, lines, about: tale === null ? 'other' : 'you' }
}
