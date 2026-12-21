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

/**
 * What is said of a stage, one thing at a time: `need` first, which only wishes and never says how, then each of `clues` in turn as she asks again. A clue `gives` one answer (scripts/check-yule.mjs holds it to that), so a line never lays out the next step.
 */
export const ADVICE = {
  wreaths: {
    need: {
      warm: ['The doors look so bare this Yule. It makes the whole street sad.', 'I wish our doors had something green on them.', 'Not ready at all. Every door is as plain as in spring.', 'Nothing cheers a door at Yule like a wreath, and look at ours.'],
      curt: ['Bare doors. Nothing is ready.', 'No. Look at the doors.'],
      leaf: ['Big-folk doors all plain. Sad-sad.', 'Big-folk want green ring on door!'],
    },
    clues: [
      { gives: 'boughs', warm: ['Wreaths are best made of pine boughs. The low ones are easy to reach.', 'Pine makes the best wreath. It smells of Yule for weeks.'], curt: ['Pine boughs.', 'Wreaths are pine, mostly.'], leaf: ['Pine twig make good ring!', 'Ring is pine. Smell nice-nice!'] },
      { gives: 'knife', warm: ['Do not tear at the pine. A knife takes a bough off clean.', 'Any small knife will cut a pine bough.'], curt: ['Use a knife.', 'A knife cuts them.'], leaf: ['Sharp-sharp cut twig!', 'Knife cut twig. Careful fingers!'] },
      { gives: 'three', warm: ['Three boughs make a ring, if you bend them well.', 'One bough is a twig and two are a mess. Three make a wreath.'], curt: ['Three to a wreath.', 'Takes three boughs.'], leaf: ['Three twig, one ring!', 'One, two, three twig! Ring!'] },
    ],
  },
  deer: {
    need: {
      warm: ['The square wants a tree, but the haul is too much for us.', 'If only we had a tree in the square. None of us can drag one so far.', 'It is not Yule without a tree, and the woods are a long way off.', 'We talk of a Yule tree every year. Then we think of our backs.'],
      curt: ['No tree. Too heavy to haul.', 'No. The square has no tree.'],
      leaf: ['Big-folk want big tree. Too heavy! Hee!', 'Big-folk square has no tree. Aww.'],
    },
    clues: [
      { gives: 'nose', warm: ['Old stories tell of a deer with a red nose that would pull whatever you tied to it.', 'They say a red-nosed deer once hauled a tree to every town. I would love to see it.'], curt: ['A red-nosed deer could haul it. So they say.', 'Find a deer with a red nose.'], leaf: ['Deer with red nose! Strong-strong!', 'Red-nose deer pull big things!'] },
      { gives: 'rare', warm: ['Red noses are rare. You might look at ten deer before you see one.', 'One deer in ten has the red nose, or so the old folk say.'], curt: ['One deer in ten, about.', 'Red noses are rare. Keep looking.'], leaf: ['Look-look many deer! One has nose!', 'Red nose rare-rare.'] },
      { gives: 'carrot', warm: ['Deer are shy, but I never met one that could walk away from a carrot.', 'Hold out a carrot and stand very still. That is how you befriend a deer.'], curt: ['Deer like carrots.', 'Try a carrot on it.'], leaf: ['Deer love crunchy carrot!', 'Give deer carrot. Friend!'] },
    ],
  },
  sleigh: {
    need: {
      warm: ['Still no tree. That deer of yours could bring one, if it had something to put it on.', 'What a deer! It could haul a tree here, but it cannot carry one on its back.', 'The square is as bare as ever. Your deer looks willing, though.', 'We still want a tree. I suppose your deer would only drag it through the mud.'],
      curt: ['No tree yet. Your deer has nothing to pull.', 'Good deer. Still no tree.'],
      leaf: ['Red-nose deer! But no tree yet. Hmm.', 'Deer strong! What deer pull?'],
    },
    clues: [
      { gives: 'sleigh', warm: ['What you want is a sleigh. Nobody here can make one, sadly.', 'A deer wants a sleigh behind it. I could not tell you who sells one.'], curt: ['You need a sleigh. We have none.', 'Get a sleigh.'], leaf: ['Deer want sled!', 'Sled go swish-swish!'] },
      { gives: 'yeti', warm: ['They say the yetis built the first sleighs, up in the high snow.', 'You will laugh, but they say it takes a yeti to build a good sleigh.'], curt: ['Yetis make sleighs. So they say.', 'Ask a yeti.'], leaf: ['Snow-giant make sled!', 'Yeti good at sled. Big hands!'] },
      { gives: 'shiny', warm: ['Yetis cannot resist a thing that sparkles.', 'Never show a yeti a gem unless you mean to part with it.'], curt: ['Yetis like shiny things.', 'Bring the yeti a gem.'], leaf: ['Snow-giant love shiny!', 'Shiny stone make yeti happy!'] },
    ],
  },
  fell: {
    need: {
      warm: ['A deer and a sleigh! Now all we lack is the tree itself.', 'You have a sleigh! Oh, I can almost see a tree in the square.', 'We are so close. An empty sleigh is a sad thing at Yule.', 'Not yet, but with that sleigh of yours it will not be long.'],
      curt: ['You have the sleigh. We have no tree.', 'Still no tree.'],
      leaf: ['Sled empty! Sled want tree!', 'No tree on sled yet. Hee!'],
    },
    clues: [
      { gives: 'small', warm: ['Pick a small pine. We could never stand a big one up.', 'Not too grand a tree, mind. One not much taller than you will do.'], curt: ['A small one.', 'Small pine. Not a big one.'], leaf: ['Little tree! Big tree squash leafkin!', 'Small-small tree good.'] },
      { gives: 'turns', warm: ['Watch where your deer looks when you both stand still. It may be a good little tree.', 'A red-nosed deer has an eye for trees, they say. See which way it turns.'], curt: ['Watch which way the deer turns.', 'The deer knows a good tree.'], leaf: ['Deer look at tree! Follow nose!', 'Red nose point at tree!'] },
      { gives: 'chop', warm: ['A sword will do for an axe, on a trunk that thin.', 'You need no axe. A few good swings of a sword will have it down.'], curt: ['A sword will cut it.', 'Chop it with your sword.'], leaf: ['Chop-chop tree!', 'Swing blade, tree fall!'] },
    ],
  },
  haul: {
    need: {
      warm: ['You found a tree! The square is waiting for it.', 'A tree at last! I can hardly wait to see it here.', 'I hear a tree has come down in the woods. Is it for us?', 'Nearly! Bring that tree of yours home.'],
      curt: ['There is a tree down. Bring it here.', 'Tree is cut. Square is still empty.'],
      leaf: ['Tree fall down! Big-folk want it!', 'Tree go to big-folk town!'],
    },
    clues: [
      { gives: 'load', warm: ['A tree that size will ride on a sleigh. Lay it along the bed.', 'Get it onto the sleigh and the deer will do the rest.'], curt: ['Put it on the sleigh.', 'Load the sleigh.'], leaf: ['Tree on sled! Swish!', 'Put tree on sled!'] },
      { gives: 'raise', warm: ['It takes three to stand a tree up. Take hold of the tip and we will come running.', 'Nobody can raise a tree alone. Lift the tip, and some of us will lend a hand.'], curt: ['Takes three to raise it. We will help.', 'Lift the tip. We will help.'], leaf: ['Many hands push tree up-up!', 'Three big-folk lift tree!'] },
    ],
  },
  ornaments: {
    need: {
      warm: ['It stands, bless you! But oh, how plain it looks.', 'We have a tree! Now I lie awake thinking how bare it is.', 'A fine green tree. It wants something on its boughs, that is all.', 'Almost. A bare tree looks a little lonely, I always think.'],
      curt: ['Tree is up. Tree is bare.', 'It looks plain.'],
      leaf: ['Tree plain! Tree want pretty!', 'Nothing on tree. Aww.'],
    },
    clues: [
      { gives: 'gems', warm: ['Anything that sparkles looks well on a tree. Gems do, if you can spare some.', 'I always think a gem on a bough catches the light so well.'], curt: ['Hang gems on it.', 'Gems look good on a tree.'], leaf: ['Shiny stone on tree!', 'Gem on tree. Ooh!'] },
      { gives: 'candles', warm: ['Little candles on the boughs, that is what I remember from when I was small.', 'A tree lit with candles is the finest sight of the winter.'], curt: ['Candles would help.', 'Put candles on it.'], leaf: ['Little fire-stick on tree!', 'Candle on tree. Glow-glow!'] },
      { gives: 'baubles', warm: ['Have you ever seen a glass bauble? They say one can hold the whole sky.', 'What it wants is baubles, round and bright. I have not seen one in years.'], curt: ['Baubles. If you can find any.', 'A tree should have baubles.'], leaf: ['Bauble! Round-round pretty!', 'Bauble best thing on tree!'] },
    ],
  },
  baubles: {
    need: {
      warm: ['It is lovely, but a tree should have more baubles.', 'A few more baubles would finish it.', 'So near! I only wish there were more baubles on it.', 'It could do with baubles. You cannot buy them in any town, though.'],
      curt: ['Needs baubles.', 'More baubles.'],
      leaf: ['Tree need more bauble!', 'More round-pretty!'],
    },
    clues: [
      { gives: 'leafkin', warm: ['Only the leafkin know how to make baubles. They keep the craft to themselves.', 'Every bauble I ever saw came from the leafkin, and nobody else makes them.'], curt: ['Leafkin make them. Nobody else.', 'Only the leafkin make baubles.'], leaf: ['Leafkin make bauble! Only leafkin!', 'Bauble is leafkin thing. Hee!'] },
      { gives: 'trade', warm: ['The leafkin give nothing away, but they will trade a bauble for a gem.', 'Go to the leafkin with a gem in your pack. They do love a trade.'], curt: ['One gem, one bauble.', 'Take the leafkin a gem.'], leaf: ['Gem for bauble! Trade?', 'Bring gem, get bauble!'] },
      { gives: 'shrink', warm: ['The leafkin live behind a very small door. An ink cap makes you small enough, they say.', 'How do you visit the leafkin? Eat an ink cap, and hope it wears off.'], curt: ['Eat an ink cap. You will fit their door.', 'Ink caps shrink you.'], leaf: ['Eat ink cap, be small like leafkin!', 'Ink cap make big-folk little!'] },
    ],
  },
  candles: {
    need: {
      warm: ['It is lovely by day, but it goes dark at night. It wants more candles.', 'Think how it would glow with more candles on it.', 'So near! If only it had more candles.', 'I would dearly love to see more candles on it.'],
      curt: ['Needs candles.', 'More candles.'],
      leaf: ['Tree dark! Want candle!', 'More glow-stick on tree!'],
    },
    clues: [
      { gives: 'wax', warm: ['A good candle is made of beeswax. We have none left, I am afraid.', 'You want beeswax for candles. Look for a hive hanging in the trees.'], curt: ['Candles are beeswax.', 'Get wax from a hive.'], leaf: ['Bee-house has wax!', 'Bee make wax. Buzz!'] },
      { gives: 'smoke', warm: ['Never touch a hive with the bees at home. The smoke of a torch sends them off.', 'Bees cannot bear smoke. Hold a torch near the hive and wait.'], curt: ['Smoke the bees out. Use a torch.', 'Bees hate torch smoke.'], leaf: ['Smoke make bee go away!', 'Bee no like smoke!'] },
      { gives: 'knock', warm: ['Once the bees have gone, a good knock brings the hive down.', 'With the bees away, you can knock the hive off its bough.'], curt: ['Bees gone? Knock the hive down.', 'Knock it down after.'], leaf: ['No bee? Knock bee-house!', 'Bee-house go bonk!'] },
      { gives: 'pot', warm: ['Melt the beeswax in a pot over a fire. That is all there is to a candle.', 'Drop beeswax in a hot pot, and up comes a candle.'], curt: ['Melt the wax in a pot.', 'Wax goes in a hot pot.'], leaf: ['Wax in hot pot!', 'Pot melt wax. Candle float up!'] },
    ],
  },
  gems: {
    need: {
      warm: ['A few more gems and it would catch the light from every side.', 'It is lovely, but it could sparkle more. It wants gems.', 'So near! I keep thinking a few more gems would do it.', 'If only it had more gems on it. It would shine like the stars.'],
      curt: ['Needs gems.', 'More gems.'],
      leaf: ['More shiny stone!', 'Tree want more gem!'],
    },
    clues: [
      { gives: 'caves', warm: ['Gems come out of the caves, if you can bear the dark.', 'They say the cave walls glitter, deep down. I have never dared look.'], curt: ['Gems are in the caves.', 'Try the caves.'], leaf: ['Deep cave have shiny!', 'Cave wall twinkle!'] },
      { gives: 'pickaxe', warm: ['You will not pull a gem out of rock with your fingers. It takes a pickaxe.', 'Miners swear by three hard strikes of a pickaxe.'], curt: ['Take a pickaxe.', 'You need a pickaxe.'], leaf: ['Pick go tok-tok-tok!', 'Pick hit wall, gem pop!'] },
    ],
  },
  merry: {
    need: {
      warm: ['The tree is a wonder. I go out of my way just to walk past it.', 'Is it not the finest tree? You must be able to see it from the hills.', 'Ready? Look at that tree! I have never seen the town so happy.', 'It is the best Yule in years, and we have you to thank.'],
      curt: ['Fine tree. Thanks.', 'Happy Yule. Good tree.'],
      leaf: ['Big tree shiny! Leafkin happy! Hoola!', 'Pretty tree, pretty-pretty! Good Yule!'],
    },
    clues: [],
  },
}

// What one who knows no more says, asked how to help; from a helpful speaker, who would know follows it.
const NO_IDEA = {
  warm: ['I would not know where to begin.', 'How to go about it, I could not say.', 'I only wish I knew how.'],
  curt: ['Not my line.', 'I would not know.', 'Do not ask me.'],
  leaf: ['Leafkin not know. Hee.', 'Not know! Ask big-folk.'],
}

const register = (mind, tone) => (mind.kind === 'leafkin' ? 'leaf' : tone === 'curt' ? 'curt' : 'warm')
const PRAISE = ['the-life', 'cant-complain', 'chuckle', 'sigh-content']

/** The wish `mind` voices at `stage` in `tone` ('cheery', 'plain' or 'curt'): its wordings (`list`), voice `moment` and the clips of it that suit (`only`). */
export const needFor = (stage, mind, tone) => ({ list: ADVICE[stage].need[register(mind, tone)], ...(stage === 'merry' ? { moment: 'mood.content', only: PRAISE } : { moment: 'needs.yes', only: null }) })

/** Clue `n` of `stage` for `mind`, as needFor's shape: each once in order, then round again with "Like I said". Null when the stage has none. */
export function clueFor(stage, mind, tone, n) {
  const { clues } = ADVICE[stage]
  if (clues.length === 0) return null
  return { gives: clues[n % clues.length].gives, list: clues[n % clues.length][register(mind, tone)], moment: n < clues.length ? 'answer.muse' : 'answer.again', only: null }
}

/** One of the wordings of having no idea, as needFor's shape. */
export const noIdea = (mind, tone) => ({ list: NO_IDEA[register(mind, tone)], moment: 'answer.unknown', only: ['no-idea', 'couldnt-tell'] })

/** The stage `mind` speaks of at `state`: the first of `stagesNow` they know, the wreaths first; else the first, which they can only wish for. */
export function stageFor(mind, state) {
  const now = stagesNow(state)
  return now.find((s) => knows(mind, s)) ?? now[0]
}

/** Of `minds`, whom one who does not know `stage` would send her to: one whose work it is, else any grown soul who knows; or null. */
export function knowerOf(minds, stage) {
  const grown = minds.filter((m) => m.cls !== 'child' && knows(m, stage))
  return grown.find((m) => KNOWS[stage].includes(m.body)) ?? grown[0] ?? null
}

// "Never get tired of that" and "I don't believe it" are wrong of a tree that still wants something.
const ADMIRE = ['well-ill-be', 'look-at-that']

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
  bare: { lines: ['A tree in the square at last! It looks a little bare, though.', 'Our very own tree. It wants more hung on it, mind.', 'What a fine tree. Bare as a bone, but fine.', 'A Yule tree! Now it only needs dressing.'], moment: 'observe.marvel', only: ADMIRE },
  wants: { lines: ['Oh, how pretty it is! It could do with more {thing}, though.', 'What a beauty. A few more {thing} and it would be perfect.', 'It is lovely, truly. If only it had more {thing}.', 'How it sparkles! More {thing} would finish it.'], moment: 'observe.marvel', only: ADMIRE },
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

/** Remark `{ text, moment, only }` of `kind` (a REMARKS key), wording rolled by `r` (0..1), `{gem}` filled from `vars`. */
export function remark(kind, r, vars = {}) {
  const set = REMARKS[kind]
  if (set === undefined) throw new Error(`yule: no remark ${kind}`)
  const text = set.lines[Math.min(set.lines.length - 1, (r * set.lines.length) | 0)].replace(/\{(\w+)\}/g, (_, k) => {
    if (vars[k] === undefined) throw new Error(`yule: remark ${kind} needs {${k}}`)
    return vars[k]
  })
  return { text, moment: set.moment, only: set.only ?? null }
}

/** The deal a leafkin offers: a gem for a bauble, in trade.js's deal shape. The integrator adds the 'bauble' item and its NAME. */
export const baubleDeal = (gem) => ({ id: `bauble:${gem}`, take: { [gem]: 1 }, give: { bauble: 1 } })
