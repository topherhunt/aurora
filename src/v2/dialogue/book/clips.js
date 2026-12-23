// Which recorded clip goes with each spoken line (design/51-dialogue.md, "Voice"). The words are only ever text; a clip is a short sound of the same act and mood, so it can never say something else than the text does.
// A key is the front of a line's id and the longest that fits wins; the value is a moment of tools/voice/atoms.js, or null for a line that is a second breath of the one before, and silent.

import { LEADS } from './leads.js'
import { SMALL } from './topics.js'

const CLIPS = {
  'GREET.new': 'say.greet', 'GREET.known': 'say.greet', 'GREET.warm': 'say.greet.warm', 'GREET.friend': 'say.greet.warm', 'GREET.cold': 'say.greet.cold',
  'GREET_WHEN.hurt': 'say.hurt', 'GREET_WHEN.rain': 'say.greet.wet', 'GREET_WHEN.snow': 'say.greet.wet', 'GREET_WHEN.night': 'say.greet.night',
  'OVERHEARD.you': 'say.caughtout', 'OVERHEARD.other': 'say.listening', VERSE: 'say.tale', HEARD: 'say.wonder',
  SWORD: 'say.sword', SWORD_KEPT: 'say.exit', SHUT: 'say.shut', SHOP_ONLY: 'say.shoponly',
  'ANGER.exit': 'say.exit', 'ANGER.thrown': 'say.thrown', 'ANGER.wait': 'say.wait', 'ANGER.calm': 'say.forgive',
  LATE_SORRY: 'say.forgive', LATE_SORRY_NO: 'say.notyet',
  REFUSE: 'say.refuse', UNTRUSTED: 'say.untrusted', DUNNO: 'say.refer', NOBODY: 'say.dunno', WORRIED: 'say.worried',
  WARN: 'say.warn', LEAVE: 'say.leave', 'BYE.ok': 'say.bye', 'BYE.warm': 'say.bye.warm', 'BYE.cold': 'say.bye.cold',
  WHERE: 'say.where', 'WHERE.here': 'say.here', 'WHERE.lost': 'say.worried', 'WHERE.shut': 'say.easy',
  about: 'say.tell', ABOUT_TRADE: 'say.easy', ABOUT_PARENT: null, ABOUT_TEMPER: null, ABOUT_CHILD: 'say.easy', 'ABOUT_CHILD.own': 'say.worried', 'ABOUT_CHILD.missing': 'say.worried',
  SMALL: 'say.easy',
  // A question that comes with an offer or some concern is met with pleasure first (ASKED).
  'fox.heard.good': 'say.pleased', 'tree.which.good': 'say.pleased', 'strider.dontknow.good': 'say.pleased', 'dragon.you.good': 'say.pleased',

  'DEAL.offer': 'say.dealoffer', 'DEAL.rude': 'say.dealoffer.cold', 'DEAL.later': 'say.deallater', 'DEAL.done': 'say.dealdone', 'DEAL.no': 'say.dealoff',
  GIFT: 'say.thanks', 'GIFT.rare': 'say.thanks.rare', 'GIFT.again': 'say.thanks.again', 'GIFT.cold': 'say.thanks.cold', 'GIFT.spider': 'say.oddgift', 'GIFT.chanterelle': 'say.oddgift',
  'SHOP.offer': 'say.shop', 'SHOP.offerRude': 'say.shop.cold', 'SHOP.price': 'say.price', 'SHOP.priceRude': 'say.price.cold', 'SHOP.sold': 'say.sold', 'SHOP.soldRude': 'say.sold.cold',
  'SHOP.short': 'say.short', 'SHOP.full': 'say.dealoff', 'SHOP.nothing': 'say.dealoff',

  // What they come up to you with: the leads that are not simply news.
  'boast.say': 'say.tale', 'riddle.say': 'say.riddle', 'chanterelle.say': 'say.alarm', 'strider.say': 'say.alarm', 'hurt.say': 'say.hurt', 'dragon.say': 'say.dragon', 'noises.say': 'say.noises',
  'rubies.say': 'say.wonder', 'newcomer.say': 'say.wonder', 'visitor.say': 'say.visitor', 'well.say': 'say.greet', 'freed.say': 'say.wonder',
  'egg.say': 'say.secret', 'yetiface.say': 'say.secret', 'rabbitway.say': 'say.secret',
  'business.say': 'say.halt', 'trespass.say': 'say.trespass', 'caught.say': 'say.caught', 'grudge.say': 'say.grudge', 'missing.say': 'say.missing',
  'bringword.say': 'say.wonder', 'bringword.right': 'say.thanks', 'ghostword.say': 'say.wonder', 'ghostword.right': 'say.thanks.rare', 'wordback.say': 'say.thanks', 'wordwrong.say': 'say.easy', 'childback.say': 'say.thanks.rare',
}
// The rest, by what they are the end of: a reaction, a lead, an answer to a follow-up.
const KINDS = [
  [/^missing\..*\.good\b/, 'say.missing.hope'], [/^missing\..*\.bad\b/, 'say.missing.hurt'], [/^missing\./, 'say.worried'],
  [/^(caught|grudge)\..*\.good\b/, 'say.forgive'], [/^hurt\..*\.good\b/, 'say.flat'], [/^noises\..*\.good\b/, 'say.flat'], [/^trespass\..*\.good\b/, 'say.flat'],
  [/\.good\b/, 'say.pleased'], [/\.bad\b/, 'say.insulted'], [/\.flat\b/, 'say.flat'], [/\.follow\./, 'say.easy'], [/^\w+\.say\b/, 'say.raise'],
]
const TONE = { shy: 'soft', kind: 'soft', gruff: 'curt', proud: 'curt' }
// The moments recorded in a second delivery.
const TONED = new Set(['say.greet.soft', 'say.greet.curt', 'say.greet.warm.curt', 'say.raise.soft', 'say.raise.curt', 'say.pleased.soft', 'say.pleased.curt', 'say.insulted.soft', 'say.wait.soft', 'say.exit.soft', 'say.forgive.soft', 'say.thanks.curt',
  'say.greet.cold.soft', 'say.visitor.soft', 'say.trespass.soft', 'say.grudge.soft', 'say.notyet.soft', 'say.shut.soft', 'say.bye.cold.soft'])
// What you say to them that is a question: a good or plain answer to one opens as an answer, not as approval of what you said.
const ASKED = new Set([
  ...Object.entries(LEADS).flatMap(([id, l]) => [...(l.replies ?? []).map((r) => [`${id}.${r.id}`, r.say]), ...Object.entries(l.follow ?? {}).map(([k, f]) => [`${id}.follow.${k}`, f.ask])]),
  ...Object.keys(SMALL).flatMap((role) => [...SMALL.any, ...SMALL.parent, ...SMALL[role]].map((f) => [`SMALL.${role}.${f.id}`, f.ask])),
  ['SMALL.lore.story', '?'],
].filter(([, said]) => said.endsWith('?')).map(([id]) => id))

function base(id) {
  const parts = id.split('.')
  // A reaction to small talk is a reaction first and small talk second.
  const reaction = /^SMALL\..*\.(good|bad)\b/.test(id)
  for (let n = parts.length; n > 0 && !reaction; n--) {
    const key = parts.slice(0, n).join('.')
    if (key in CLIPS) return CLIPS[key]
  }
  const kind = KINDS.find(([re]) => re.test(id))
  if (!kind) throw new Error(`dialogue: no clip for ${id}`)
  return (kind[1] === 'say.pleased' || kind[1] === 'say.flat') && ASKED.has(id.replace(/\.(good|flat)\b.*$/, '')) ? 'say.easy' : kind[1]
}

/** The moment said with line `id`, whose words are `text`, by someone of `temper`; null for a silent one. */
export function clipFor(id, text, temper) {
  // A stage direction, *(turns his back)*, is something done.
  if (text.startsWith('*(')) return null
  const moment = base(id)
  const toned = `${moment}.${TONE[temper]}`
  return TONED.has(toned) ? toned : moment
}
