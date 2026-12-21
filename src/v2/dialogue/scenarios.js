// Moments to start the mock-up from (/talk-lab). Each is a whole scene, and any part of it can then be changed on the page. `regard` is what they already think of you; `chatter` names who you overhear first.
import { PEOPLE } from './town.js'
import { newMemory, setRegard, insultsFor } from './talk.js'
import { gossip } from './chatter.js'
import { TOPICS } from './book/topics.js'

export const CLEAR = { place: 'street', hour: 'day', weather: 'clear', sword: false, hurt: false, regard: 0, start: 'them', lead: null, carry: [], coins: 60, chatter: null, world: { tree: 'none', missing: false, dragon: false, strider: false, trespass: false } }
const scene = (id, title, blurb, over) => ({ id, title, blurb, ...CLEAR, ...over, world: { ...CLEAR.world, ...over.world } })

export const SCENARIOS = [
  scene('fox', 'The fox at the fence', 'A kind stranger stops you about someone who is late for supper.', { who: 'farmer', lead: 'fox', carry: ['fish', 'carrot'] }),
  scene('smith', 'The gruff smith', 'He wants iron. He does not want conversation.', { who: 'smith', place: 'work', lead: 'iron', carry: ['bogiron'], coins: 120 }),
  scene('hated', 'The smith hates you', 'You insulted him, and you still need a pickaxe.', { who: 'smith', place: 'work', start: 'you', regard: -4, carry: ['bogiron', 'ruby'], coins: 120 }),
  scene('boast', "The skald's dragon", 'He is boasting, he knows it, and he is watching your face.', { who: 'skald', place: 'inn', hour: 'evening', lead: 'boast' }),
  scene('child', 'A child is missing', 'A father who has not got time for you to be clever.', { who: 'parent', lead: 'missing', world: { missing: true } }),
  scene('tree', 'Yule, and no tree', 'The innkeeper has been standing in for it.', { who: 'inn', lead: 'tree', weather: 'snow' }),
  scene('baretree', 'The bare Yule tree', 'It is up. There is nothing on it.', { who: 'potion', lead: 'trimtree', carry: ['ruby', 'candle'], world: { tree: 'bare' } }),
  scene('shy', 'The gold mushroom', 'You are carrying something, and someone shy has seen it.', { who: 'herb', lead: 'chanterelle', carry: ['chanterelle', 'porcini'] }),
  scene('caught', 'In her house', 'The door was open. She has just come home.', { who: 'farmer', place: 'home', start: 'you' }),
  scene('grudge', 'A bone to pick', 'You said something, and she has been thinking about it all day.', { who: 'potion', regard: -2 }),
  scene('gossip', 'Talking about you', 'Two neighbours, and what you said to a third.', { who: 'inn', start: 'you', chatter: ['inn', 'miner', 'you'], place: 'street' }),
  scene('dragon', 'The dragon came down', 'Nobody is quite themselves yet.', { who: 'miner', lead: 'dragon', world: { dragon: true } }),
  scene('road', 'Stopped on the road', 'There is something large up ahead.', { who: 'trapper', place: 'road', lead: 'strider', carry: ['fish'], world: { strider: true } }),
  scene('castle', "In the lord's rooms", 'You are somewhere you should not be.', { who: 'guard', place: 'castle', lead: 'trespass', world: { trespass: true } }),
  scene('friend', 'An old friend', 'She likes you, and she has something to tell you.', { who: 'inn', regard: 3, place: 'work', start: 'them' }),
]

/** The memory a scene opens with: what you carry, what they think of you and why, and, if two people are to talk about you, something you said to a third. */
export function setUp(scene, seed) {
  const mem = newMemory()
  mem.carry = [...scene.carry]
  mem.coins = scene.coins
  if (scene.heardAll) mem.knows = [...Object.keys(TOPICS), ...Object.keys(PEOPLE).map((r) => `@${r}`)]
  setRegard(mem, scene.who, scene.temper ?? PEOPLE[scene.who].temper, scene.regard, seed)
  if (scene.chatter?.[2] === 'you') {
    const third = Object.keys(PEOPLE).find((r) => !scene.chatter.includes(r) && !PEOPLE[r].child && !PEOPLE[r].away && insultsFor(r, PEOPLE[r].temper).some((x) => x.gossip))
    for (let k = seed; !gossip(mem).some((g) => g.me === third); k++) {
      mem.people[third] = undefined
      setRegard(mem, third, PEOPLE[third].temper, -2, k)
    }
  }
  return mem
}
