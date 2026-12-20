// Yule in the towns (design/50-christmas.md): the state the talk reads, and what townsfolk say at each stage of dressing the town. Three-free and deterministic; the conversation (speak.js) and the remarks (conversations.js) supply the roll and the freshness.
import { hash32 } from '../../sim/score.js'

const BOOLS = ['townTree', 'hasDeer', 'hasSleigh', 'hasFelled']
const COUNTS = ['wreaths', 'doors', 'hung', 'baubles', 'candles', 'gems']

/** `state` checked: { townTree, wreaths, doors, hasDeer, hasSleigh, hasFelled, hung, baubles, candles, gems } (the last four what hangs on the town's tree: all, and by kind). Throws on anything else. */
export function yuleState(state) {
  for (const k of BOOLS) if (typeof state?.[k] !== 'boolean') throw new Error(`yule: state.${k} must be a boolean`)
  for (const k of COUNTS) if (!Number.isInteger(state[k]) || state[k] < 0) throw new Error(`yule: state.${k} must be a count`)
  return state
}

/** Wreaths a town is asked for: a third of its doors, at least one. */
export const wreathGoal = (doors) => Math.max(1, Math.ceil(doors / 3))

export const STAGES = ['wreaths', 'deer', 'sleigh', 'fell', 'haul', 'ornaments', 'baubles', 'candles', 'gems', 'merry']

/** A tree is bare under `bare` things hung, and fully dressed with `each` of every kind in DRESS_KINDS. */
export const DRESS = { bare: 10, each: 5 }
export const DRESS_KINDS = ['baubles', 'candles', 'gems']

/** The kind a tree of `counts` ({ baubles, candles, gems }) is shortest of, while any is under DRESS.each; else null. */
export function wanting(counts) {
  let best = null
  for (const k of DRESS_KINDS) if (counts[k] < DRESS.each && (best === null || counts[k] < counts[best])) best = k
  return best
}

/** The tree stage `state` is at: 'deer', 'sleigh', 'fell', 'haul' while no tree stands near the square; then 'ornaments' while it is bare, the kind it wants ('baubles', 'candles', 'gems'), and 'merry'. */
export function treeStage(state) {
  yuleState(state)
  if (!state.townTree) return state.hasFelled ? 'haul' : state.hasDeer ? (state.hasSleigh ? 'fell' : 'sleigh') : 'deer'
  return state.hung < DRESS.bare ? 'ornaments' : wanting(state) ?? 'merry'
}

/** Every stage worth speaking of now: the wreath stage while doors still lack one, and the tree stage. */
export function stagesNow(state) {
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
  baubles: ['innkeeper', 'trapper', 'herbalist'],
  candles: ['herbalist', 'healer', 'innkeeper', 'alchemist'],
  gems: ['miner', 'blacksmith', 'alchemist'],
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
      'We need a tree for the square, and a sleigh to haul it. Only a tame red-nosed deer will pull one. One in ten has the nose.',
      'Old stories say only a red-nosed deer will pull a sleigh. Rare, one in ten. Tame one, and a yeti will build the sleigh.',
      'A tree for the square wants a sleigh, and a sleigh wants a tame red-nosed deer. A yeti makes sleighs, for something shiny.',
      'A red-nosed deer, that is what pulls a sleigh. One in ten, mind. Offer it a carrot and be patient.',
      'The square wants a tree, but the haul is too much for us. A tame red-nosed deer on a sleigh could do it.',
    ],
    curt: ['No tree in the square. Tame a red-nosed deer to pull a sleigh.', 'Need a red-nosed deer. One in ten. Go on.'],
    leaf: ['Deer with red nose! One-in-ten! Tame it, pull sled. Hee!', 'Big tree need red-nose deer. Rare-rare. Tikka go look!'],
  },
  sleigh: {
    warm: [
      'Good, a deer. Now it wants a sleigh. Give a yeti something shiny and it will be so grateful it builds you one.',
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
      'The tree is up, bless you. Now dress it. Gems hang well, and candles. The finest baubles only the leafkin make.',
      'It is a bare tree yet. Hang gems and candles on it. Baubles too, if a leafkin will trade you one.',
      'A tree needs things to shine. Gems, candles, baubles. The leafkin alone make baubles, for a gem.',
      'Look at it, so plain. Hang some gems and candles on it. Leafkin baubles are the finest, if you can win one.',
      'Trim the tree, will you? Gems hang well, candles better. For baubles, find the leafkin with a gem ready.',
    ],
    curt: ['Tree is bare. Gems and candles. Leafkin make baubles.', 'Hang gems on the tree. Candles too.'],
    leaf: ['Tree plain! Hang shiny! Leafkin make bauble for gem!', 'Gem on tree pretty. Bauble pretty-pretty! Trade?'],
  },
  baubles: {
    warm: [
      'It wants baubles. Only the leafkin make them. Eat an ink cap to shrink small enough for their door, and trade them a gem.',
      'Baubles are the thing it lacks. You cannot buy them in town. The little folk trade one for a gem.',
      'A few baubles would finish it. The leafkin keep that craft to themselves, but they love a gem.',
      'More baubles, I say. The little leafkin folk make them, and nobody else. Take them gems.',
    ],
    curt: ['Needs baubles. Leafkin only. Trade them a gem.', 'Baubles. Ask the leafkin.'],
    leaf: ['Need bauble! Only leafkin make. Bring gem, Tikka trade!', 'Bauble from leafkin, gem from you. Hee!'],
  },
  candles: {
    warm: [
      'It wants candles. Melt beeswax in a pot over a fire and a candle comes up. Wax you get from a beehive.',
      'Candles come from beeswax. Find a hive, smoke the bees out with a torch, then knock it down once they have gone.',
      'For candles you want wax. Smoke a hive with a torch first, then knock it down and melt it in a pot.',
      'Wax comes from a beehive. Smoke the bees away with a torch, and only then knock it down. Melt it in a pot.',
      'Light it up with candles! Beeswax in a pot over a fire. Get the wax by smoking out a hive, then knocking it down.',
    ],
    curt: ['Needs candles. Melt beeswax in a pot.', 'Smoke out a hive, then knock it down. Wax in a pot.'],
    leaf: ['Candle from bee-house! Smoke bees, then knock house, melt in pot. Light!', 'Bee wax make candle! Pot on fire, candle float-up. Tikka try!'],
  },
  gems: {
    warm: [
      'More gems would make it sparkle. The caves are full of them, if you can get them out of the rock.',
      'It wants gems. There are veins of them deep in the caves.',
      'A few more gems, and it would catch the light from every side. Try the caves.',
      'Gems! It needs more gems. Down in the caves, they say, the walls glitter with them.',
    ],
    curt: ['Needs gems. Try the caves.', 'More gems. Caves.'],
    leaf: ['More shiny stone! Deep-deep cave! Hee!', 'Gem in cave-wall. Tikka dig!'],
  },
  merry: {
    warm: [
      'The tree is a wonder. Hang more on it, if you have it. A tree can never be too bright.',
      'Is it not the finest tree? It will be a sight from the hills.',
      'Thank you for the tree. Come back tomorrow, there is always something more to hang.',
      'What a Yule. Mind the candles, and a happy season to you.',
    ],
    curt: ['Fine tree. Thanks.', 'Happy Yule. Good tree.'],
    leaf: ['Big tree shiny! Leafkin happy! Hoola!', 'Pretty tree, pretty-pretty! Good Yule!'],
  },
}

const MOMENT = { wreaths: 'needs.yes', deer: 'talk.town', sleigh: 'answer.sure', fell: 'answer.sure', haul: 'talk.town', ornaments: 'needs.yes', baubles: 'answer.sure', candles: 'answer.sure', gems: 'answer.sure', merry: 'mood.content' }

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
  // Admiration (admiration()): glad of a bare tree, praising one that wants more {thing}, marvelling at one fully dressed.
  bare: { lines: ['A tree in the square at last! It looks a little bare, though.', 'Our very own tree. It wants more hung on it, mind.', 'What a fine tree. Bare as a bone, but fine.', 'A Yule tree! Now it only needs dressing.'], moment: 'mood.content' },
  wants: { lines: ['Oh, how pretty it is! It could do with more {thing}, though.', 'What a beauty. A few more {thing} and it would be perfect.', 'It is lovely, truly. If only it had more {thing}.', 'How it sparkles! More {thing} would finish it.'], moment: 'mood.content' },
  grand: { lines: ['Look at it! I have never seen a tree so beautifully dressed.', 'Gems, candles, baubles. It is a marvel. Thank you.', 'It is like something out of a story. So beautiful.', 'I could stand here all evening. What a tree!'], moment: 'observe.marvel' },
  leaf: { lines: ['Big tree! Shiny-shiny! Hoola!', 'Pretty tree! Leafkin look-look!', 'Candle! Light! Hee-hee!'], moment: 'observe.marvel' },
  baubleOffer: { lines: ['{gem}! Shiny gem! Leafkin make bauble, trade?', 'Ooh, {gem}. Leafkin make bauble for {gem}! Yes?', '{gem} give, bauble get. Pretty for tree!'], moment: 'trade.offer' },
}

/** The remark a tree of `counts` ({ hung, baubles, candles, gems }) draws, `{ kind, vars }`: 'bare' under DRESS.bare hung, 'wants' with the {thing} it is shortest of, else 'grand'. */
export function admiration(counts) {
  if (counts.hung < DRESS.bare) return { kind: 'bare', vars: {} }
  const thing = wanting(counts)
  return thing === null ? { kind: 'grand', vars: {} } : { kind: 'wants', vars: { thing } }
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
