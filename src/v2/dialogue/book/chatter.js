// People talking to each other, in the recorded pieces of gossip.js. A scene is one subject in four turns: `open` (the first speaker), an `answer` by the other's temper, `more` from the first, and the other's `last` word.
// Any opening goes with any answer and any detail of the same subject, so write each to stand after all of them. {x} is the neighbour a scene is about (or the first of a castle tie, {y} the second), {me} the person you did something to, {keeper} a fox's farmer and {lord} the castle's:
// each becomes their piece, or "I" when it is the speaker. A turn is a string, or { when, say } with `when` a key of the world that must be true, or 'boy', the missing child being one. `notWith` are roles a subject can't be raised by or to.

/**
 * What you did, as others tell it: the id kept with a person's grudges and deeds (talk.js), alone or as 'id/what it was about'. One not here is a deed of gossip.js done to that person.
 */
export const TALES = { opened: 'stranger opened >door', brought: 'stranger brought >weeone', hung: 'stranger hung >wreath' }
/** The tales that speak well of you. */
export const GOOD = new Set(['offered', 'kind', 'helped', 'gave', 'sorry', ...Object.keys(TALES)])

const EACH = (list) => ({ proud: list, gruff: list, shy: list, boastful: list, kind: list, jolly: list })

export const SUBJECTS = {
  // {tale} is what you did and {about} what it was about; a tale with no {about} takes the lines without one.
  you: {
    title: 'You, and what you did', needs: 'gossip', cues: [],
    real: { file: 'src/v2/dialogue/chatter.js', what: 'something you really did to somebody here' },
    open: ['hear/{tale}', 'guess/{tale}', 'between/{tale}', '{tale}'],
    answer: {
      bad: { proud: ['no', 'really'], gruff: ['tsk'], shy: ['dear', 'sigh'], boastful: ['really'], kind: ['dear'], jolly: ['no', 'gods'] },
      good: { proud: ['really'], gruff: ['nice'], shy: ['like'], boastful: ['really'], kind: ['nice', 'like'], jolly: ['gods', 'like'] },
    },
    // What the answer goes on to ask, which the next turn tells.
    ask: { about: 'whathappened', felt: 'howtake' },
    // By the temper of {me}.
    more: {
      bad: { proud: ['{me} badly'], gruff: ['{me} furious'], shy: ['{me} quiet'], boastful: ['{me} goingon', '{me} badly'], kind: ['{me} heart'], jolly: ['{me} badly'] },
      good: { proud: ['{me} proud'], gruff: ['{me} delighted'], shy: ['{me} joy'], boastful: ['{me} proud'], kind: ['{me} delighted'], jolly: ['{me} sang'] },
      sorry: EACH(['{me} forgave']),
      brought: EACH(['{me} joy']),
    },
    last: {
      bad: { proud: ['shame', 'stood'], gruff: ['nocall', 'saysorry'], shy: ['dontlike', 'nocall'], boastful: ['stood', 'trouble'], kind: ['saysorry', 'nocall'], jolly: ['shame', 'trouble'] },
      good: { proud: ['abouttime'], gruff: ['goodfor', 'abouttime'], shy: ['glad'], boastful: ['seenit', 'goodfor'], kind: ['glad'], jolly: ['goodfor', 'seenit'] },
    },
    // The last word of someone who can't stand {me}.
    rival: ['served', 'expect', 'chuckle/served'],
  },
  tree: {
    title: 'The Yule tree', of: 'town', real: { file: 'src/v2/talk/yule.js', what: 'the tree as it stands today' }, byWorld: (w) => w.tree,
    open: {
      none: ['tree none', 'sigh/tree none'],
      bare: ['tree bare', 'sigh/tree bare'],
      grand: [{ when: 'lit', say: 'tree lit' }, { when: 'lit', say: 'hear/tree lit' }, 'everybody delighted/about >tree', 'hear/everybody sang/about >tree'],
    },
    answer: {
      none: { proud: ['tsk/ought'], gruff: ['tsk'], shy: ['dear'], boastful: ['ought'], kind: ['dear'], jolly: ['no'] },
      bare: { proud: ['tsk/ought'], gruff: ['tsk'], shy: ['dear'], boastful: ['ought'], kind: ['dear'], jolly: ['no'] },
      grand: { proud: ['abouttime'], gruff: ['nice'], shy: ['like'], boastful: ['really'], kind: ['nice'], jolly: ['gods'] },
    },
    more: { none: ['nobody brought >atree', 'everybody asked >atree'], bare: ['everybody asked >gem'], grand: ['me joy', 'everybody joy'] },
    last: { none: ['ought', 'sigh'], bare: ['ought', 'sigh'], grand: ['glad', 'like'] },
  },
  doors: {
    title: 'Wreaths, or none', of: 'town', when: (w) => w.doors !== 'none', byWorld: (w) => w.doors, real: { file: 'src/v2/wreaths-door.js', what: "the wreaths on the town's doors, or that there are none" },
    open: { bare: ['nobody hung >wreath', 'sigh/nobody hung >wreath'], hung: ['somebody hung >wreath', 'hear/somebody hung >wreath'] },
    answer: {
      bare: { proud: ['tsk'], gruff: ['tsk'], shy: ['dear'], boastful: ['really'], kind: ['dear'], jolly: ['no'] },
      hung: { proud: ['abouttime'], gruff: ['nice'], shy: ['like'], boastful: ['really'], kind: ['nice'], jolly: ['gods'] },
    },
    more: { bare: ['everybody asked >wreath'], hung: ['everybody delighted'] },
    last: { bare: ['ought', 'sigh/ought'], hung: ['glad', 'like'] },
  },
  missing: {
    title: 'The missing child', of: 'town', when: (w) => w.missing, notWith: ['parent', 'child'], real: { file: 'src/v2/talk/quests.js', what: 'the child who is really gone, and where he was going' },
    open: ['weeone missing', 'hear/weeone missing'],
    answer: { proud: ['no/whathappened'], gruff: ['gods/whathappened'], shy: ['dear/whathappened'], boastful: ['no/whathappened'], kind: ['dear/whathappened'], jolly: ['gods/whathappened'] },
    more: ['weeone looking >gem/{parent} worried', 'weeone looking >gem/everybody worried'],
    // "I hope he's found soon."
    last: [{ when: 'boy', say: 'hope' }, { when: 'boy', say: 'ought/hope' }, 'ought', 'dear/ought'],
  },
  dragon: {
    title: 'The dragon that came down', when: (w) => w.dragon, real: { file: 'src/v2/render/dragons.js', what: 'a dragon that really came down near town' },
    open: ['dragon cameDown', 'hear/dragon cameDown'],
    answer: { proud: ['no/whathappened'], gruff: ['gods'], shy: ['no/whathappened'], boastful: ['really/whathappened'], kind: ['dear/allright'], jolly: ['gods/whathappened'] },
    more: ['everybody ranaway >dragon', 'everybody scared'],
    last: ['doors', 'trouble', 'dontlike'],
  },
  fox: {
    title: "A farm's fox", needs: 'fox', real: { file: 'src/v2/render/wildlife.js', what: "a fox at every farm's fence each evening" },
    open: ['fox near', 'hear/fox near'],
    answer: { proud: ['really'], gruff: ['really'], shy: ['no'], boastful: ['really'], kind: ['really'], jolly: ['no'] },
    more: ['{keeper} fed >fox'],
    last: ['funny', 'like', 'nice'],
  },
  noises: {
    title: 'The noises below', of: 'castle', when: (w) => !w.unlocked, real: { file: 'src/v2/render/castle-folk.js', what: 'the dungeon under every castle, and what walks in it' },
    open: ['somebody noise', 'hear/somebody noise'],
    answer: { proud: ['really/who'], gruff: ['tsk'], shy: ['no'], boastful: ['really/who'], kind: ['dear/allright'], jolly: ['gods/who'] },
    more: ['everybody scared/{lord} lost >key', 'everybody scared'],
    last: ['doors', 'trouble', 'dontlike'],
  },
  wards: {
    title: 'The wards', of: 'castle', real: { file: 'src/v2/castles/wards.js', what: 'the sealed doors, and the people the wards caught inside' },
    byWorld: (w) => (w.wards === 'all' ? 'open' : 'shut'),
    open: { shut: ['door shut', 'sigh/door shut'], open: ['door open', 'hear/door open'] },
    answer: {
      shut: { proud: ['tsk/ought'], gruff: ['tsk'], shy: ['dear'], boastful: ['ought'], kind: ['dear/allright'], jolly: ['no'] },
      open: { proud: ['abouttime'], gruff: ['nice'], shy: ['glad'], boastful: ['really'], kind: ['glad'], jolly: ['gods'] },
    },
    more: { shut: ['everybody worried'], open: ['everybody joy', 'everybody delighted'] },
    last: { shut: ['ought', 'trouble', 'sigh'], open: ['like', 'nice', 'glad'] },
  },
  // A castle's household (castles/household.js) says who can walk to whom: these are raised only when it is so.
  reunion: {
    title: 'Together again', of: 'castle', reunited: true, real: { file: 'src/v2/castles/household.js', what: 'the two talking, whom a shut ward kept apart and who walk to each other now' },
    open: ['stranger opened >door', 'hear/stranger opened >door', 'door open'],
    answer: { proud: ['abouttime'], gruff: ['abouttime', 'nice'], shy: ['glad'], boastful: ['seenit'], kind: ['glad'], jolly: ['gods'] },
    more: ['me joy', 'everybody joy', 'everybody delighted'],
    last: ['goodfor', 'glad', 'like'],
  },
  // {x} and {y} are the two of a tie (cast.js ties): x took the fancy to y, or x is the one above stairs in the feud.
  fancy: {
    title: 'A fancy', of: 'castle', needs: 'tie', tie: 'fancy', real: { file: 'src/v2/castles/household.js', what: 'one of the household sweet on another, whom they go to see more than anyone' },
    open: ['{x} fancy >{y}', 'guess/{x} fancy >{y}', 'between/{x} fancy >{y}'],
    answer: { proud: ['really'], gruff: ['tsk', 'really'], shy: ['no', 'like'], boastful: ['really', 'laugh'], kind: ['like', 'nice'], jolly: ['laugh', 'gods'] },
    more: ['{x} seenwith >{y}', '{y} quiet', '{y} laughedoff'],
    last: ['like', 'funny', 'seenit', 'chuckle'],
  },
  feud: {
    title: 'A feud', of: 'castle', needs: 'tie', tie: 'feud', real: { file: 'src/v2/castles/household.js', what: 'one above stairs and one below at odds, who never go to see each other' },
    open: ['{x} shouted >{y}', 'hear/{x} fight >{y}', '{x} wouldnt >{y}', 'guess/{x} rude >{y}'],
    answer: { proud: ['again', 'no/whathappened'], gruff: ['tsk', 'again'], shy: ['dear/whathappened'], boastful: ['really/whathappened'], kind: ['dear/whathappened'], jolly: ['again', 'no/whathappened'] },
    more: ['about >food', 'about >work', '{y} furious', '{x} goingon'],
    last: ['trouble', 'nocall', 'expect', 'funny', 'tsk/trouble'],
  },

  neighbour: {
    title: 'A neighbour', neighbour: true, real: { file: 'src/v2/dialogue/book/topics.js', what: "how that person really takes things, by their temperament" },
    // The whole scene but its answer is by {x}'s temper, so what is overheard is true and useful.
    open: {
      proud: ['somebody laughed >{x}/about >work'], gruff: ['me kind >{x}'], shy: ['somebody shouted >{x}'], boastful: ['somebody wouldnt >{x}'], kind: ['me night/{x} helped >me'], jolly: ['{x} sang'],
    },
    answer: {
      proud: { proud: ['no/howtake'], gruff: ['tsk/howtake'], shy: ['dear/howtake'], boastful: ['really/howtake'], kind: ['dear/howtake'], jolly: ['no/howtake'] },
      gruff: EACH(['nice/howtake', 'really/howtake']),
      shy: { proud: ['no/howtake'], gruff: ['tsk/howtake'], shy: ['dear/howtake'], boastful: ['really/howtake'], kind: ['dear/howtake'], jolly: ['no/howtake'] },
      boastful: { proud: ['really/howtake'], gruff: ['tsk/howtake'], shy: ['dear/howtake'], boastful: ['no/howtake'], kind: ['dear/howtake'], jolly: ['laugh/howtake'] },
      kind: { proud: ['really'], gruff: ['nice'], shy: ['dear'], boastful: ['really'], kind: ['dear'], jolly: ['no'] },
      jolly: { proud: ['again'], gruff: ['again'], shy: ['no'], boastful: ['again'], kind: ['really'], jolly: ['laugh'] },
    },
    more: { proud: ['{x} badly'], gruff: ['{x} furious'], shy: ['{x} quiet'], boastful: ['{x} goingon'], kind: ['{x} worried'], jolly: ['everybody laughedoff', 'everybody delighted'] },
    last: { proud: ['nocall', 'saysorry'], gruff: ['funny', 'chuckle/funny'], shy: ['nocall', 'shame'], boastful: ['chuckle', 'expect', 'funny'], kind: ['like', 'glad'], jolly: ['seenit', 'like'] },
  },
}
