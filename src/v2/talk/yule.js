// Yule in the towns (design/50-christmas.md): the season, the state the talk reads, and what townsfolk say at each stage of dressing the town. Three-free and deterministic; the conversation (speak.js) and the remarks (conversations.js) supply the roll and the freshness.
import { hash32 } from '../../sim/score.js'

/** Season runs 1 December to 6 January inclusive by the player's local date; `override` is 1, 0 or null (`?yule=`). */
export function inSeason(dateMs, override = null) {
  if (override === 1 || override === '1') return true
  if (override === 0 || override === '0') return false
  if (override !== null) throw new Error(`yule: override must be 1, 0 or null, not ${override}`)
  const d = new Date(dateMs)
  if (Number.isNaN(d.getTime())) throw new Error(`yule: bad date ${dateMs}`)
  return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6)
}

const BOOLS = ['season', 'townTree', 'hasDeer', 'hasSleigh', 'hasFelled']
const COUNTS = ['wreaths', 'doors', 'hung', 'lit']

/** `state` checked: { season, townTree, wreaths, doors, hasDeer, hasSleigh, hasFelled, hung, lit }. Throws on anything else. */
export function yuleState(state) {
  for (const k of BOOLS) if (typeof state?.[k] !== 'boolean') throw new Error(`yule: state.${k} must be a boolean`)
  for (const k of COUNTS) if (!Number.isInteger(state[k]) || state[k] < 0) throw new Error(`yule: state.${k} must be a count`)
  return state
}

/** Wreaths a town is asked for: a third of its doors, at least one. */
export const wreathGoal = (doors) => Math.max(1, Math.ceil(doors / 3))

export const STAGES = ['wreaths', 'deer', 'sleigh', 'fell', 'haul', 'ornaments', 'candles', 'merry']

/** The tree stage `state` is at: 'deer', 'sleigh', 'fell', 'haul' while no tree stands near the square, then 'ornaments', 'candles', 'merry'. */
export function treeStage(state) {
  yuleState(state)
  if (!state.townTree) return state.hasFelled ? 'haul' : state.hasDeer ? (state.hasSleigh ? 'fell' : 'sleigh') : 'deer'
  return state.hung < 3 ? 'ornaments' : state.lit === 0 ? 'candles' : 'merry'
}

/** Every stage worth speaking of now: the wreath stage while doors still lack one, and the tree stage. Empty out of season. */
export function stagesNow(state) {
  if (!state.season) return []
  const out = [treeStage(state)]
  if (state.wreaths < wreathGoal(state.doors)) out.unshift('wreaths')
  return out
}

// Who knows which step: a body that works the step always does, anyone else by a roll on their id.
const KNOWS = {
  deer: ['hunter', 'trapper', 'shepherd', 'woodcutter'],
  sleigh: ['blacksmith', 'woodcutter', 'miner'],
  fell: ['woodcutter', 'hunter', 'farmer'],
  haul: ['woodcutter', 'farmer', 'shepherd'],
  ornaments: ['innkeeper', 'alchemist', 'skald'],
  candles: ['herbalist', 'healer', 'innkeeper', 'alchemist'],
  wreaths: ['herbalist', 'woodcutter', 'farmer', 'innkeeper'],
  merry: [],
}
const ODDS = 0.3

/** Whether `mind` knows `stage`; a skald knows them all, a child only the wreaths and the deer. */
export function knows(mind, stage) {
  if (mind.body === 'skald') return true
  if (mind.cls === 'child') return stage === 'deer' || stage === 'wreaths' || stage === 'merry'
  if (stage === 'merry') return true
  return KNOWS[stage].includes(mind.body) || hash32(`${mind.id}:yule:${stage}`) % 1000 < ODDS * 1000
}

// Advice: warm wordings (at least four per stage), a curt pair, and the leafkin's.
export const ADVICE = {
  wreaths: {
    warm: [
      'The doors look bare. Cut pine boughs with a knife, make a wreath of three, and hang it on a door.',
      'We want wreaths on our doors. Three boughs from a pine make one, and a knife does the cutting.',
      'Could you bring us a wreath? Cut boughs off a pine, work three into a ring, and hang it by a door.',
      'Nothing cheers a door like a wreath. Take your knife to the low pine boughs and make us one.',
      'A wreath on every door would be grand. Pine boughs, a knife, three to the ring. Easy as pie.',
    ],
    curt: ['Doors need wreaths. Pine boughs, knife, three each.', 'Make a wreath. Cut boughs, hang it up.'],
    leaf: ['Tikka cut pine twigs, make ring, hang on big-folk door! Pretty-pretty!', 'Big-folk want green ring on door. Pine twigs, three. Hee!'],
  },
  deer: {
    warm: [
      'We need a tree for the square, but nobody can haul one. Find a red-nosed deer. One in ten is born with it. Tame it.',
      'Old stories say a red-nosed deer will pull a sleigh. Rare, one in ten. Find one and make a friend of it.',
      'If you want a tree in the square, you want a red-nosed deer first. They are rare. Be kind and patient with it.',
      'A deer with a red nose, that is what we need to haul the tree. One in ten, mind. Offer it a carrot.',
      'The square wants a tree, but the haul is too much for us. A tame red-nosed deer could do it.',
    ],
    curt: ['No tree in the square. Find a red-nosed deer, tame it.', 'Need a red-nosed deer. One in ten. Go on.'],
    leaf: ['Deer with red nose! One-in-ten! Tame it, pull big tree. Hee!', 'Big tree need red-nose deer. Rare-rare. Tikka go look!'],
  },
  sleigh: {
    warm: [
      'Good, a deer. Now it wants a sleigh. A yeti will build one, if you bring it something shiny.',
      'The deer needs a sleigh. The yeti in the high snow makes them, for a shiny thing. A gem pleases it.',
      'A sleigh, that is the next step. Yetis are good with wood and fond of shiny things. Take it a gem.',
      'Your deer will want a sleigh behind it. Ask a yeti nicely, and bring something that glitters.',
    ],
    curt: ['Deer needs a sleigh. Yeti builds one for something shiny.', 'Get a sleigh. Yeti. Bring a gem.'],
    leaf: ['Deer need sled! Snow-giant make sled for shiny. Tikka bring gem!', 'Sled from yeti! Yeti love shiny. Bring-bring!'],
  },
  fell: {
    warm: [
      'Hitch the deer to the sleigh and go through the woods. Find a good small tree, and chop it down.',
      'Now for the tree. Take the sleigh into the woods, pick a small straight one, and bring it down with your sword.',
      'You have the deer and the sleigh. Go and find a good little tree. Not too big, we have to stand it up.',
      'Off to the woods, then. A small, tidy tree is best. Chop it and load it on the sleigh.',
    ],
    curt: ['Hitch the deer, find a small tree, chop it.', 'Go to the woods. Small tree. Chop it.'],
    leaf: ['Hitch deer, go forest! Small tree good. Chop-chop!', 'Sled and deer go! Find little tree, chop it, load it!'],
  },
  haul: {
    warm: [
      'You have the tree! Bring it to the square on the sleigh, take it off, and stand it up near the middle.',
      'Splendid, a felled tree. Haul it to town, lift it off the sleigh, and stand it up where we can all see.',
      'Bring the tree home, then. Unload it in the square and stand it upright. We will help hold it.',
      'Take it to the square, take it off the sleigh, and stand it up. We will cheer.',
    ],
    curt: ['Bring the tree to the square. Stand it up.', 'Tree to the square, then stand it up.'],
    leaf: ['Bring tree to big-folk square! Unload, stand-up! Hoola!', 'Tree go to town! Stand it up-up!'],
  },
  ornaments: {
    warm: [
      'The tree is up, bless you. Now it wants hanging with gems and baubles. Leafkin make lovely baubles.',
      'It is a bare tree yet. Hang a gem or a bauble on it. The leafkin will make you a bauble for a gem.',
      'A tree needs something to shine. Gems, baubles, anything pretty. Try the leafkin for baubles.',
      'Look at it, so plain. Hang some gems on it. Leafkin baubles are the finest, if you can win one.',
      'Trim the tree, will you? Gems hang well. For baubles, ask a leafkin and have a gem ready.',
    ],
    curt: ['Tree needs gems and baubles. Leafkin make baubles.', 'Hang gems on the tree. Baubles too.'],
    leaf: ['Tree plain! Hang shiny! Leafkin make bauble for gem!', 'Gem on tree pretty. Bauble pretty-pretty! Trade?'],
  },
  candles: {
    warm: [
      'It wants candles now. Knock a beehive down with a stick or sword, and torch smoke will calm the bees.',
      'Candles are made from beehives. Knock one down, smoke the bees with a torch, and drop it in a kettle over a fire.',
      'For candles you want wax. A beehive in a kettle over a fire gives it, and a candle floats up.',
      'Take the candle that floats up from the kettle, once the hive has melted. Smoke the bees first, mind.',
      'Light it up with candles! Knock down a hive, calm the bees with torch smoke, melt it in a kettle.',
    ],
    curt: ['Tree needs candles. Hive in a kettle over a fire.', 'Candles from beehives. Smoke the bees first.'],
    leaf: ['Candle from bee-house! Smoke bees, knock house, melt in pot. Light!', 'Bee wax make candle! Pot on fire, candle float-up. Tikka try!'],
  },
  merry: {
    warm: [
      'The tree is lovely. Hang more on it, if you have it. A tree can never be too bright.',
      'Is it not the finest tree? More candles and more gems and it will be a sight from the hills.',
      'Thank you for the tree. Come back tomorrow, there is always something more to hang.',
      'What a Yule. Mind the candles, and a happy season to you.',
    ],
    curt: ['Fine tree. Thanks.', 'Happy Yule. Good tree.'],
    leaf: ['Big tree shiny! Leafkin happy! Hoola!', 'Pretty tree, pretty-pretty! Good Yule!'],
  },
}

const MOMENT = { wreaths: 'needs.yes', deer: 'talk.town', sleigh: 'answer.sure', fell: 'answer.sure', haul: 'talk.town', ornaments: 'needs.yes', candles: 'answer.sure', merry: 'mood.content' }

/** The wordings (list) and voice moment of `stage` for `mind` speaking in `tone` ('cheery', 'plain' or 'curt'). */
export function adviceFor(stage, mind, tone) {
  const a = ADVICE[stage]
  if (a === undefined) throw new Error(`yule: no stage ${stage}`)
  const list = mind.kind === 'leafkin' ? a.leaf : tone === 'curt' ? a.curt : a.warm
  return { list, moment: MOMENT[stage] }
}

/** The stage `mind` speaks of at `state`, or null: the first of `stagesNow` they know, the wreaths first. A speaker that knows none says the town wants dressing. */
export function stageFor(mind, state) {
  for (const s of stagesNow(state)) if (knows(mind, s)) return s
  return null
}

// What anyone says when asked and they know no particular step.
export const GENERAL = {
  warm: ['The town ought to be dressed for Yule. Ask around, someone will know where to begin.', 'We have not made much of Yule this year. Wreaths and a tree would do wonders.', 'Yule is upon us and the town looks plain. Perhaps you could help.', 'I do wish the town were decked for Yule. Others know better than I how.'],
  curt: ['Town needs decorating.', 'Yule. Nothing is ready.'],
  leaf: ['Big-folk want Yule things. Ask big-folk.', 'Big-folk busy with green-things. Hee.'],
}

/** A line of standing remarks, by occasion: `haul` seeing a felled tree dragged, `help` as they take a place at it, `stood` the tree raised, `wreath` a wreath hung on a door. */
export const REMARKS = {
  haul: {
    lines: ['Look at that! A tree, all the way here! Let me help.', 'By the stars, a whole tree. Wait, let me help you with it.', 'Would you look at that. Hold on, I will lend a hand.', 'A Yule tree! Let me take a corner of it.', 'Well I never! Let me help get that into the square.', 'There she comes with a tree! Hold on, I am coming to help.'],
    moment: 'observe.marvel',
  },
  help: {
    lines: ['I have it. Go on, I have it.', 'Heave! There we go.', 'Steady now. Mind the branches.', 'Many hands, as they say.', 'Up we go. Slowly, slowly.'],
    moment: 'social.agree',
  },
  stood: {
    lines: ['It stands! Oh, thank you, thank you.', 'What a beauty. It looks as if it grew here.', 'Hurrah! The square has its tree.', 'Straight as an arrow. You are a wonder.', 'Oh, it makes the whole square cheerful. Thank you!', 'A tree in the square. I could weep.'],
    moment: 'give.thanks',
  },
  wreath: {
    lines: ['A wreath! Thank you, that is just the thing.', 'Oh, how lovely. It makes the door look warm.', 'That wreath suits it so well. Thank you.', 'A wreath for us? How kind you are.', 'It smells of pine. Thank you, friend.'],
    moment: 'give.thanks',
  },
  // Admiration by how much hangs on the tree and how many candles burn.
  dim: { lines: ['A nice start. It wants more hung on it.', 'It is a fine tree. A little bare, though.', 'It is standing, anyhow. Perhaps a few more gems?'], moment: 'mood.content' },
  some: { lines: ['It is coming along. A gem here, a bauble there.', 'Now it begins to sparkle.', 'Lovely. Every one you hang makes it prettier.'], moment: 'mood.content' },
  rich: { lines: ['Oh, look how it shines. So many gems!', 'It is quite a sight with all that on it.', 'Is that a bauble? And another! Splendid.'], moment: 'observe.marvel' },
  lit: { lines: ['The candles! Oh, it is like a little star.', 'Look at it glow. Candles on the tree, how grand.', 'With the candles lit it is a miracle.', 'I could stand here all evening. All those candles.'], moment: 'observe.marvel' },
  leaf: { lines: ['Big tree! Shiny-shiny! Hoola!', 'Pretty tree! Leafkin look-look!', 'Candle! Light! Hee-hee!'], moment: 'observe.marvel' },
  baubleOffer: { lines: ['{gem}! Shiny gem! Leafkin make bauble, trade?', 'Ooh, {gem}. Leafkin make bauble for {gem}! Yes?', '{gem} give, bauble get. Pretty for tree!'], moment: 'trade.offer' },
}

/** How a tree wears what hangs on it: 'dim' (under 4 hung), 'some' (under 10), 'rich', or 'lit' once any candle burns and at least 4 hang. */
export function admiration(hung, lit) {
  if (lit > 0 && hung >= 4) return 'lit'
  return hung < 4 ? 'dim' : hung < 10 ? 'some' : 'rich'
}

/** Remark `{ text, moment }` of `kind` (a REMARKS key), wording rolled by `r` (0..1), `{gem}` filled from `vars`. */
export function remark(kind, r, vars = {}) {
  const set = REMARKS[kind]
  if (set === undefined) throw new Error(`yule: no remark ${kind}`)
  const text = set.lines[Math.min(set.lines.length - 1, (r * set.lines.length) | 0)].replace(/\{(\w+)\}/g, (_, k) => {
    if (vars[k] === undefined) throw new Error(`yule: remark ${kind} needs {${k}}`)
    return vars[k]
  })
  return { text, moment: set.moment }
}

/** The deal a leafkin offers: a gem for a bauble, in trade.js's deal shape. The integrator adds the 'bauble' item and its NAME. */
export const baubleDeal = (gem) => ({ id: `bauble:${gem}`, take: { [gem]: 1 }, give: { bauble: 1 } })
