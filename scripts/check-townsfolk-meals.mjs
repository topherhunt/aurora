// Node-side gates for a townsperson eating what she hands them (src/v2/render/townsfolk.js meal, eating.js mealOf, talk/meal.js).
//
//   node scripts/check-townsfolk-meals.mjs
//
// What can go wrong without throwing: a meal that shows nothing, a size that never comes back, a scare that does not send them running, a peer whose townsperson ate nothing, or a line for a meal that did nothing.

import { TOWNSFOLK, Townsfolk } from '../src/v2/render/townsfolk.js'
import { TRADES } from '../src/v2/layers/trades.js'
import { mealOf } from '../src/v2/eating.js'
import { mealLine } from '../src/v2/talk/meal.js'
import { Conversations, TALK } from '../src/v2/conversations.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}
const M = TOWNSFOLK.meal

/** A layer with only what the pose and a meal read, and townsperson 7 of town 2 standing at the origin on its sim. */
function standing() {
  const T = Object.create(Townsfolk.prototype)
  T.bodies = TRADES.bodies.map(() => ({ durations: { idle: 2, walk: 1, run: 0.7 }, gait: { walk: 1.2, run: 3.5 } }))
  T.walk = { heightAt: () => 0, crossed: () => false, obstacleAt: () => null }
  T.dread = []
  T.screamed = []
  T.fed = new Map()
  T.ate = []
  T.outbox = []
  T.offer = { lure: null, c: null, t: 0 }
  T._shove = () => {}
  const c = { id: 7, fedKey: '2:7', grow: 1, red: false, body: 0, k: 1, size: 1.7, pace: 1, graph: null, x: 0, z: 0, y: 0, px: 0, pz: 0, py: 0, heading: 0, ph: 0, hop: 0, phop: 0, mount: null, job: null, state: 'stand', hidden: false, clip: 'idle', cue: 1, from: -1, speed: 0, greet: null, storm: null, lag: false, flee: null, scream: 0, saddle: null, cool: 0, gcue: 0, shove: { x: 0, z: 0, bx: 0, bz: 0, r: 0, ask: 0 }, side: 1, stuck: 0, pose: { x: 0, y: 0, z: 0, heading: 0, hop: 0 } }
  const far = { x: 100, z: 100 }
  const frame = (t, dt = 1 / 30) => { T.now = t; T._pose(c, 1, far, t, dt) }
  return { T, c, frame }
}
const her = { x: -3, y: 0, z: 0 }

{
  check(mealOf({ kind: 'carrot' }).react === 'thanks' && !mealOf({ kind: 'carrot' }).hurt, 'a carrot leaves them thankful and unhurt')
  const ink = mealOf({ kind: 'mushroom', name: 'ink cap' }), par = mealOf({ kind: 'mushroom', name: 'parasol' })
  check(ink.size === 0.5 && par.size === 2 && ink.hurt, 'an ink cap halves them, a parasol doubles them, and a mushroom stings as it stings her', `${ink.size}, ${par.size}`)
  check(mealOf({ kind: 'mushroom', name: 'fly agaric' }).react === 'wonder', 'a fly agaric sets them wondering')
  check(mealLine('scare', true, 0.5) === null && mealLine(null, false, 0.5) === null, 'a scare is a scream and a meal that did nothing says nothing')
  check(mealLine(null, true, 0.99).moment === 'nv.cough' && mealLine('thanks', false, 0).moment === 'give.thanks', 'a hurt coughs and a thanks gives thanks')
}

{
  const { T, c, frame } = standing()
  T.hadMeal(c.fedKey, 10, { size: 2, react: null, hurt: false }, her, 10)
  const f = T.fed.get(c.fedKey)
  const mid = T._grown(f, 10 + M.easeS / 2), full = T._grown(f, 10 + M.easeS), back = T._grown(f, 10 + M.sizeS + M.easeS)
  check(mid > 1 && mid < 2 && full === 2 && back === 1, `grown, it eases to twice its height and back after ${M.sizeS} s`, `${mid.toFixed(2)}, ${full}, ${back}`)
  T.hadMeal(c.fedKey, 12 + M.easeS, { size: 4, react: null, hurt: false }, her, 12 + M.easeS)
  check(T._grown(T.fed.get(c.fedKey), 20 + M.easeS) === M.max, `meals compound, up to ${M.max} times its height`)
  T.hadMeal(c.fedKey, 5, { size: 0.5, react: null, hurt: false }, her, 30)
  check(T._grown(T.fed.get(c.fedKey), 20 + M.easeS) === M.max, 'a meal older than the last is not eaten twice')
  frame(10)
}

{
  const { T, c, frame } = standing()
  T.hadMeal(c.fedKey, 0, { size: 1, react: 'scare', hurt: true }, her, 0)
  let t = 0
  frame(t)
  check(c.flee !== null && c.pose.clip === 'run', 'a scaring meal sets it running', `clip ${c.pose.clip}`)
  for (; t < 2; t += 1 / 30) frame(t)
  check(c.pose.x > 3, 'it runs away from where it ate', `x ${c.pose.x.toFixed(2)}`)
  check(T.screams([]).length === 1, 'it screams as it bolts')
  for (; t < M.scareS + TOWNSFOLK.dread.s + 1; t += 1 / 30) frame(t)
  check(c.flee === null, `${M.scareS} s on, it is over its fright`)
  check(T.drainAte([]).length === 1 && T.drainAte([]).length === 0, 'the meal is told to the talk once')
}

{
  const { T, c, frame } = standing()
  T.hadMeal(c.fedKey, 0, { size: 1, react: 'wonder', hurt: false }, her, 0)
  const heads = new Set()
  for (let t = 0; t < M.wonderS - 1; t += 1 / 30) { frame(t); heads.add(Math.round(c.pose.heading * 4)) }
  check(heads.size > 4 && c.lag, 'wondering, it stands looking about', `${heads.size} headings`)
  const [e] = T.drainAte([])
  check(e.react === 'wonder' && e.until === M.wonderS && e.key === '2:7', `the talk hears it wonder for ${M.wonderS} s`, JSON.stringify(e))
}

{
  const { T, c, frame } = standing()
  T.hadMeal(c.fedKey, 0, { size: 1, react: 'poison', hurt: true }, her, 0)
  const f = T.fed.get(c.fedKey)
  check(T._flinched(f, 0.5) === 0 && T._flinched(f, M.flinchS + 0.5) === M.flinchS && T._flinched(f, M.poisonS + 1) < M.poisonS, `poisoned, it flinches every ${M.flinchS} s for ${M.poisonS} s`)
  frame(0.2)
  check(c.lag && c.pose.clip !== 'run', 'a flinch stands it still')
}

{
  const { T, c } = standing()
  const peer = standing().T
  T.now = 3
  T.hadMeal(c.fedKey, 3, { size: 2, react: 'thanks', hurt: false }, her, 3)
  peer.apply(['ts:f2,7', 3, -3, 0, 0, 0, -1, 'thanks', 'peer', 2, 0], 3.2)
  const a = T.fed.get('2:7'), b = peer.fed.get('2:7')
  check(b !== undefined && JSON.stringify(a) === JSON.stringify(b), 'a peer hearing the meal feeds the same townsperson the same', JSON.stringify(b))
  peer.apply(['ts:f2,7', 3, -3, 0, 0, 0, -1, 'none', null, 2, 0], 3.2)
  check(peer.drainAte([]).length === 1, 'an anchor of its own is not eaten again')
  const late = standing().T
  late.apply(['ts:f2,7', 3, -3, 0, 0, 0, -1, 'thanks', 'peer', 2, 0], 3 + M.holdS + 5)
  check(late.fed.has('2:7') && late.drainAte([]).length === 0, 'a meal heard late still sizes it but says nothing')
}

{
  const C = Object.create(Conversations.prototype)
  const p = { kind: 'town', t: 2, c: { fedKey: '2:7' }, mind: {} }, said = []
  Object.assign(C, { now: 0, wonders: [], _people: (into) => [...into, p], _remark: (q, line) => said.push([q, line]) })
  C._ate({ key: '2:7', react: 'thanks', hurt: false, until: 0 }, her)
  C._ate({ key: '2:8', react: 'thanks', hurt: false, until: 0 }, her)
  C._ate({ key: '2:7', react: 'scare', hurt: true, until: 0 }, her)
  check(said.length === 1 && said[0][0] === p && said[0][1].moment === 'give.thanks', 'the one fed says its thanks, one not drawn says nothing, and a scare is no line', said.length)
  said.length = 0
  C._ate({ key: '2:7', react: 'wonder', hurt: false, until: M.wonderS }, her)
  for (; C.now < M.wonderS + 20; C.now += 0.5) C._wonder(her)
  const [lo, hi] = TALK.wonderEvery
  check(said.length >= 1 + Math.floor((M.wonderS - hi) / hi) && said.length <= 1 + Math.ceil(M.wonderS / lo) && said.every(([, l]) => l.moment === 'observe.marvel'), `wondering, it marvels every ${lo}-${hi} s and stops after ${M.wonderS} s`, `${said.length} lines`)
}

console.log(failures ? `\n${failures} failing` : '\nall ok')
process.exit(failures ? 1 : 0)
