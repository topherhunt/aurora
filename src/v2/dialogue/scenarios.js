// Moments to start the mock-up from (/talk-lab). Each is a whole scene, and any part of it can then be changed on the page. `who` is a part (cast.js `who`) that whichever town or castle it is set in must
// have; `regard` is what they already think of you; `chatter` names who you overhear first, by part.
import { newMemory, setRegard, insultsFor, everything } from './talk.js'
import { neighbours } from './chatter.js'

export const CLEAR = { place: 'street', hour: 'day', weather: 'clear', sword: false, hurt: false, regard: 0, start: 'them', lead: null, carry: [], coins: 60, chatter: null, world: { tree: 'none', lit: false, doors: 'bare', missing: false, dragon: false, strider: false, carved: false, trespass: false, wards: 'shut', unlocked: false, parts: {}, apart: {}, joined: {} } }
const scene = (id, title, blurb, over) => ({ id, title, blurb, ...CLEAR, ...over, world: { ...CLEAR.world, ...over.world } })

export const SCENARIOS = [
  scene('fox', 'The fox at the fence', 'A kind stranger stops you about someone whose supper is ready.', { who: 'farmer', lead: 'fox', carry: ['fish', 'carrot'] }),
  scene('pumpkin', 'A face in the pumpkin patch', 'Somebody has been at the crop with a knife.', { who: 'farmer', lead: 'pumpkin', world: { carved: true } }),
  scene('smith', 'The gruff smith', 'He wants iron. He does not want conversation.', { who: 'smith', place: 'work', lead: 'iron', carry: ['bogiron'], coins: 120 }),
  scene('hated', 'The smith hates you', 'You insulted him, and you still need a pickaxe.', { who: 'smith', place: 'work', start: 'you', regard: -4, carry: ['bogiron', 'ruby'], coins: 120 }),
  scene('boast', "The skald's dragon", 'He is boasting, he knows it, and he is watching your face.', { who: 'skald', place: 'fire', hour: 'evening', lead: 'boast' }),
  scene('child', 'A child is missing', 'A father who has not got time for you to be clever.', { who: 'parent', lead: 'missing', world: { missing: true } }),
  scene('tree', 'Yule, and no tree', 'The innkeeper has been standing in for it.', { who: 'inn', lead: 'tree', weather: 'snow' }),
  scene('baretree', 'The bare Yule tree', 'It is up. There is nothing on it.', { who: 'potion', lead: 'trimtree', carry: ['ruby', 'candle'], world: { tree: 'bare' } }),
  scene('doors', 'Bare doors', 'Something is missing from the street, and she would never ask.', { who: 'herb', lead: 'doors', weather: 'snow', carry: ['wreath'] }),
  scene('shy', 'The gold mushroom', 'You are carrying something, and someone shy has seen it.', { who: 'herb', lead: 'chanterelle', carry: ['chanterelle', 'porcini'] }),
  scene('caught', 'In her house', 'The door was open. She has just come home.', { who: 'farmer', place: 'home', start: 'you' }),
  scene('grudge', 'A bone to pick', 'You said something, and she has been thinking about it all day.', { who: 'potion', regard: -2 }),
  scene('gossip', 'Talking about you', 'Two neighbours, and what you said to a third.', { who: 'inn', start: 'you', chatter: ['inn', 'miner', 'you'], place: 'street' }),
  scene('dragon', 'The dragon came down', 'Nobody is quite themselves yet.', { who: 'miner', lead: 'dragon', world: { dragon: true } }),
  scene('road', 'Stopped on the road', 'There is something large up ahead.', { who: 'trapper', place: 'road', lead: 'strider', carry: ['fish'], world: { strider: true } }),
  scene('castle', "In the lord's rooms", 'You are somewhere you should not be.', { who: 'sentry', place: 'castle', lead: 'trespass', world: { trespass: true } }),
  scene('noises', 'Something under the floor', 'She has not slept, and it is not the draught.', { who: 'maid', place: 'castle', lead: 'noises' }),
  scene('lordkey', 'The lost key', 'The lord hid it from thieves. It worked.', { who: 'lord', place: 'castle', lead: 'lordkey' }),
  scene('egg', 'A quiet word', 'Someone who buys what nobody else will.', { who: 'thief', lead: 'egg' }),
  scene('friend', 'An old friend', 'She likes you, and she has something to tell you.', { who: 'inn', regard: 3, place: 'work', start: 'them' }),
]

/** Whom you could have insulted for `a` to tell `b` of, or undefined. */
export const wronged = (cast, a, b) => neighbours(cast, a, b).find((id) => insultsFor(cast, id, cast.person(id).temper).length > 0)

/** Whether `cast` has everyone scenario `s` needs. */
export function fitsCast(s, cast) {
  if ((s.place === 'castle') !== (cast.kind === 'castle')) return false
  return cast.who(s.who) !== null && (s.chatter ?? []).every((part) => part === 'you' || cast.who(part) !== null) && (s.lead !== 'fox' || cast.foxes[cast.who(s.who)] !== undefined)
}

/** Scenario `s` set in `cast`: its parts turned into people. */
export const setIn = (s, cast) => ({ ...s, who: cast.who(s.who), chatter: s.chatter && s.chatter.map((part) => (part === 'you' ? part : cast.who(part))) })

/** The memory a scene (setIn) opens with: what you carry, what they think of you and why, and, if two people are to talk about you, something you said to a third. */
export function setUp(scene, seed, cast) {
  const mem = newMemory()
  mem.carry = [...scene.carry]
  mem.coins = scene.coins
  if (scene.heardAll) mem.knows = everything(cast)
  setRegard(mem, cast, scene.who, scene.temper ?? cast.person(scene.who).temper, scene.regard, seed)
  if (scene.chatter?.[2] === 'you') {
    const [a, b] = scene.chatter, third = wronged(cast, a, b)
    if (third === undefined) throw new Error(`setUp: nobody in ${cast.name} to have been insulted`)
    delete mem.people[third]
    setRegard(mem, cast, third, cast.person(third).temper, -2, seed)
  }
  return mem
}
