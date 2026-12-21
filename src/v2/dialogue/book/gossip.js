// The words gossip is made of (design/53-gossip-grammar.md). A villager's sentence is a run of recorded pieces: who, what they did, to whom. A piece goes by its token, which is also its name in the gossip voice packs:
// a bare id opens a sentence or carries on with it ('farmer' "the farmer"), '>' closes one ('>farmer', said with the voice falling). tools/voice/gossip.mjs records them.

// People and creatures that both open and close a sentence.
const WHO = {
  stranger: 'the stranger', farmer: 'the farmer', innkeeper: 'the innkeeper', alchemist: 'the alchemist', smith: 'the blacksmith', skald: 'the skald', guard: 'the guard', trapper: 'the trapper', miner: 'the miner',
  fisher: 'the fisher', shepherd: 'the shepherd', hunter: 'the hunter', woodcutter: 'the woodcutter', herbalist: 'the herbalist', healer: 'the healer', battlemage: 'the battlemage', shieldmaiden: 'the shieldmaiden', thane: "the jarl's man",
  weeone: 'the wee one', traveller: 'a traveller', lord: 'his lordship', steward: 'the steward', cook: 'the cook', maid: 'the maid', servant: 'one of the servants', yardhand: 'the yard hand', everybody: 'everybody',
  dragon: 'the dragon', wolf: 'a wolf', fox: 'the fox', strider: 'a strider', yeti: 'a yeti', littlefolk: 'one of the little folk', ghost: 'a ghost', tree: 'the Yule tree', door: 'the sealed door',
}
const OPEN_ONLY = { somebody: 'somebody', nobody: 'nobody' }
const THINGS = {
  something: 'something', wreath: 'a wreath', gem: 'a gem', key: 'the dungeon key', food: 'the food', money: 'money', work: 'the work', weather: 'the weather', animals: 'the animals', house: 'the house', atree: 'a tree', sleigh: 'the sleigh',
}
export const DID = {
  rude: 'was rude to', laughed: 'laughed at', accused: 'pointed the finger at', shouted: 'shouted at', barged: 'walked in, uninvited, on', refused: 'refused to help', wouldnt: "wouldn't listen to", stolefrom: 'stole from', lied: 'lied to',
  fight: 'picked a fight with', ranaway: 'ran away from', trick: 'played a trick on', attacked: 'went for',
  kind: 'was kind to', helped: 'helped', offered: 'offered to help', gave: 'gave a present to', sorry: 'said sorry to', saved: 'saved',
  fancy: 'took a fancy to', married: 'married', deal: 'did a deal with', seenwith: 'was seen with',
  asked: 'was asking about', looking: 'went looking for', found: 'found', brought: 'brought back', lost: 'lost', stole: 'stole', hid: 'hid', broke: 'broke', mess: 'made a mess of', made: 'made', hung: 'hung up', fed: 'was feeding',
  chased: 'chased off', killed: 'killed', burned: 'set fire to', opened: 'opened', saw: 'saw',
}
export const HAPPENED = {
  missing: 'went missing', home: 'came home safe', hurt: 'got hurt', ill: 'fell ill', died: 'died', night: 'was up all night', drunk: 'had too much to drink', left: 'left town', near: 'came right up to the houses',
  cameDown: 'came down out of the sky', noise: 'was making noises in the night', secret: 'was keeping a secret', sang: 'got up and sang', bare: 'is still bare', none: "still isn't here", lit: 'is all lit up', shut: 'is still shut', open: 'is open at last',
}
export const FELT = {
  furious: 'was furious', heart: 'was heartbroken', joy: 'cried for joy', badly: 'took it badly', scared: 'was scared stiff', worried: 'was worried sick', delighted: 'was delighted', proud: 'was ever so proud', laughedoff: 'just laughed',
  quiet: "wouldn't say a word", goingon: 'is still going on about it', jealous: 'was green with envy', ashamed: 'was ashamed', forgave: 'forgave and forgot',
}
// Before a thing or a person ("It was all about | the work."), and before a whole sentence ("And then | the farmer was furious.").
export const LEADS_ON = { about: 'It was all about', then: 'And then' }
/** Said whole. */
export const WHOLE = {
  whathappened: 'What happened?', howtake: 'How did that go down?', who: 'Who was it?', again: 'Again!', infront: 'In front of everyone.', nolook: 'When nobody was looking.', lastnight: 'Just last night.', fornothing: 'For no reason at all.',
  accident: 'It was an accident.', nowho: 'Nobody knows who did it.',
  shame: 'Shame on them.', nocall: 'There was no call for that.', served: 'Served them right.', saysorry: "They'd better say sorry.", expect: 'What did they expect?', stood: "I'd never have stood for it.", trouble: "There'll be trouble.",
  ought: 'Somebody ought to do something.', allright: 'Is everyone all right?', goodfor: 'Good for them!', abouttime: 'About time, too.', glad: "I'm so glad.", seenit: "I wish I'd seen it!",
}
/** Whole phrases the dialogue voices already had: token -> [words, their recording]. */
export const REUSED = {
  hear: ['Did you hear?', 'did-you-hear.r1'], guess: ["You'll never guess...", 'never-guess.r1'], between: ['Between you and me...', 'between-us.r1'], goon: ['Go on...', 'go-on.r2'], no: ['No!', 'no.r1'], really: ['Really?', 'really.r1'],
  gods: ['By the gods!', 'by-the-gods.r1'], dear: ['Oh dear.', 'oh-dear.r1'], nice: ["Well, that's nice.", 'well-thats-nice.r1'], like: ['Oh, I like that.', 'like-that.r1'], dontlike: ["I don't like this.", 'dont-like-this.r1'],
  doors: ['Keep your doors shut tonight.', 'doors-shut.r1'], hope: ["I hope he's found soon.", 'hope-found.r1-he'], funny: ['Funny old world.', 'funny-world.r1'],
  laugh: ['(laughs)', 'laugh.r1'], chuckle: ['(chuckles)', 'chuckle.r1'], sigh: ['(sighs)', 'sigh-worried.r1'], tsk: ['(tuts)', 'tsk.r1'],
}

/** Every piece there is: token -> its words. */
export const PIECES = {}
const add = (token, text) => {
  if (PIECES[token] !== undefined) throw new Error(`gossip: two pieces go by ${token}`)
  PIECES[token] = text
}
for (const [k, t] of Object.entries(WHO)) { add(k, t); add(`>${k}`, t) }
add('me', 'I'); add('>me', 'me')
for (const [k, t] of Object.entries(THINGS)) add(`>${k}`, t)
for (const set of [OPEN_ONLY, DID, HAPPENED, FELT, LEADS_ON, WHOLE]) for (const [k, t] of Object.entries(set)) add(k, t)
for (const [k, [t]] of Object.entries(REUSED)) add(k, t)

const whole = (k) => WHOLE[k] !== undefined || REUSED[k] !== undefined
const opens = (k) => k === 'me' || WHO[k] !== undefined || OPEN_ONLY[k] !== undefined

/** What is wrong with one sentence (its tokens), or null: a whole phrase alone; who + what they did + to whom; who + what happened or how they felt; "It was all about" + a closer; any of the middle two after "And then". */
export function broken(s) {
  const bad = s.find((k) => PIECES[k] === undefined)
  if (bad !== undefined) return `no piece ${bad}`
  const shape = s.map((k) => (whole(k) ? 'w' : opens(k) ? 'o' : DID[k] ? 'd' : HAPPENED[k] ? 'h' : FELT[k] ? 'f' : k === 'about' ? 'a' : k === 'then' ? 't' : 'c')).join('')
  if (!/^(w|ac|t?o(dc|h|f))$/.test(shape)) return `no sentence goes ${s.join(' ')}`
  // "I is still going on about it."
  if (s.includes('me') && /^(is|still) /.test(PIECES[s.at(-1)])) return `"I" does not go with ${s.at(-1)}`
  return null
}

/** `'hear/stranger rude >farmer'` as sentences of tokens; throws at one that can't be said. */
export const sentences = (turn) => turn.split('/').map((s) => {
  const list = s.trim().split(/\s+/), why = broken(list)
  if (why !== null) throw new Error(`gossip: "${turn}": ${why}`)
  return list
})

/** What a turn says, in words. */
export const wordsOf = (said) => said.map((s) => {
  const t = s.map((k) => PIECES[k]).join(' ')
  return whole(s[0]) ? t : `${t[0].toUpperCase()}${t.slice(1)}.`
}).join(' ')

// What a role (cast.js) is called behind their back.
const CALLED = { smith: 'smith', potion: 'alchemist', inn: 'innkeeper', farmer: 'farmer', herb: 'herbalist', miner: 'miner', skald: 'skald', trapper: 'trapper', guard: 'guard', mage: 'battlemage', wood: 'woodcutter', fisher: 'fisher', hunter: 'hunter',
  shepherd: 'shepherd', thief: 'traveller', healer: 'healer', maiden: 'shieldmaiden', thane: 'thane', child: 'weeone', lord: 'lord', steward: 'steward', cook: 'cook', maid: 'maid', servant: 'servant', sentry: 'guard', lore: 'guard', yard: 'yardhand', rover: 'traveller' }
/** The token for `role`. */
export function called(role) {
  if (CALLED[role] === undefined) throw new Error(`gossip: nobody says what a ${role} is called`)
  return CALLED[role]
}
