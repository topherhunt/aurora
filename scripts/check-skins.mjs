// Gates for the alternate animal skins (src/v2/render/skins.js, public/creatures/skins/).
//
//   node scripts/check-skins.mjs
//
// A skin is a pure draw from the animal's key, so every client agrees; the shipped strips must match the table or a layer reads past the array.

import { readFileSync } from 'node:fs'
import { SKINS, SKIN_FILES, SKIN_PX, skinOf, skinTint } from '../src/v2/render/skins.js'
import { Coats, FIRST, SLOTS } from '../src/v2/coats.js'
import { JSON_MAX, Lasting } from '../src/v2/lasting.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}
const throws = (fn) => { try { fn() } catch { return true } return false }

const N = 20000
const keys = (prefix) => Array.from({ length: N }, (_, i) => `${prefix}:${(i % 97) - 40},${(i * 7) % 89}:${i % 5}`)
const PREFIX = { stag: 'st', fox: 'fx', hare: 'hr' }

for (const sp of Object.keys(SKINS)) {
  console.log(sp)
  const ks = keys(PREFIX[sp]), n = SKINS[sp].length
  const count = new Array(n + 1).fill(0)
  for (const k of ks) count[skinOf(sp, k)]++
  check(ks.every((k) => skinOf(sp, k) === skinOf(sp, k)), 'a key always draws the same skin')
  check(count.every((c, i) => i <= n) && count.length === n + 1, 'every layer is inside the table', `0..${n}`)
  const share = 1 - count[0] / N
  const want = SKINS[sp].reduce((a, s) => a + s.p, 0)
  check(Math.abs(share - want) < 0.02, 'the share of non-plain animals matches the table', `${(share * 100).toFixed(1)}% vs ${(want * 100).toFixed(1)}%`)
  check(count.slice(1).every((c) => c > 0), 'every coat is drawn by someone')
  check(skinTint(sp, 0) === 1 && SKINS[sp].every((s, i) => skinTint(sp, i + 1) === s.tint), 'a plain coat keeps all of its tint, the others the table\'s share')
  const buf = readFileSync(new URL(`../public/creatures/skins/${SKIN_FILES[sp]}.webp`, import.meta.url))
  const vp8x = buf.toString('latin1', 12, 16) === 'VP8X'
  const w = vp8x ? 1 + buf.readUIntLE(24, 3) : buf.readUInt16LE(26) & 0x3fff
  const h = vp8x ? 1 + buf.readUIntLE(27, 3) : buf.readUInt16LE(28) & 0x3fff
  check(w === SKIN_PX && h === SKIN_PX * n, 'the shipped strip is 256 px wide and one layer per coat', `${w}x${h}`)
  // VP8X's alpha flag: a coat's alpha is how much of it glows after dark.
  check((vp8x && (buf[20] & 0x10) !== 0) === (sp === 'stag'), sp === 'stag' ? 'the strip carries the red nose\'s glow in its alpha' : 'nothing on it glows')
}

console.log('the red nose')
{
  const ks = keys('st')
  const red = ks.filter((k) => skinOf('stag', k) === 1).length / N
  check(Math.abs(red - 0.1) < 0.01, 'one stag in ten has the red nose', `${(red * 100).toFixed(1)}%`)
  check(throws(() => skinOf('moose', 'x')), 'an unknown species fails loudly')
}

console.log('the first of a play session')
{
  let ms = 1000
  const room = () => new Lasting(() => ++ms)
  // Every entry of one store told to the other, as the relay does.
  const tell = (a, b) => b.merge([...a.entries.values()])
  const coated = (sp) => [...new Set(keys(PREFIX[sp]))].filter((k) => skinOf(sp, k) !== 0)
  const A = room(), a = new Coats(A)
  for (const sp of Object.keys(SKINS)) {
    const ks = coated(sp).slice(0, 40)
    for (const k of ks) { a.woke(sp, k); a.woke(sp, k) }
    check(ks.slice(0, FIRST).every((k) => a.of(sp, k) === 0) && ks.slice(FIRST).every((k) => a.of(sp, k) === skinOf(sp, k)), `the first ${FIRST} ${sp}s to wake are plain though each drew a coat, and every one after wears what it drew`)
  }
  a.woke('wolf', 'wf:1,1:0')
  check(!a.isPlain('wf:1,1:0'), 'a species with one coat is not counted')
  const B = room(), b = new Coats(B), told = []
  b.changed = (k) => told.push(k)
  tell(A, B)
  const st = coated('stag'), red = st.find((k) => skinOf('stag', k) === 1)
  check(st.every((k) => a.of('stag', k) === b.of('stag', k)), 'another player sees every one of them in the same coat')
  check(told.length === 3 * FIRST && st.slice(0, FIRST).every((k) => told.includes(k)), 'and is told of each that changed', `${told.length}`)
  for (const k of st.slice(100, 120)) b.woke('stag', k)
  tell(B, A)
  check(st.every((k) => a.of('stag', k) === b.of('stag', k)) && a.of('stag', st[100]) === 0 && a.of('stag', st[0]) === 0, 'the second player\'s own first ten are plain to both, and take nothing from the first player\'s')
  a.begin()
  for (const k of st.slice(200, 220)) a.woke('stag', k)
  check(st.slice(200, 200 + FIRST).every((k) => a.of('stag', k) === 0) && a.of('stag', st[200 + FIRST]) !== 0 && a.of('stag', st[0]) === 0, 'a loaded game counts ten more, and the last ones do not change coat')
  check(A.save().length === 0, 'none of it is written into a save')
  const c = new Coats(room())
  c.keep(red, 'plain')
  for (const k of st.slice(0, 20)) c.woke('stag', k)
  check(!c.redNosed(red) && c.idOf(red) === 'plain' && !c.isPlain(red) && st.filter((k) => c.isPlain(k)).length === FIRST, 'a pet tamed plain is plain after a load, and is none of the ten')
  const D = room(), d = new Coats(D), E = room(), e = new Coats(E), heard = []
  e.changed = (k) => heard.push(k)
  d.woke('stag', red)
  tell(D, E)
  check(d.idOf(red) === 'plain' && e.idOf(red) === 'plain', 'a red-nosed stag met wild in a new game may be one of the ten')
  d.begin()
  d.keep(red, 'red-nose')
  tell(D, E)
  check(d.redNosed(red) && e.redNosed(red) && heard.length === 2, 'and loaded as a pet saved with its red nose it has it again, for every player')
  e.woke('stag', red)
  tell(E, D)
  check(d.redNosed(red) && e.redNosed(red), 'which no other player\'s first ten take from it')
  check(D.save().length === 0, 'the pets\' own records in the save keep it, not the lasting things')
  const drew = st.find((k) => skinOf('stag', k) === 2)
  d.keep(drew, 'dapple')
  check(d.idOf(drew) === 'dapple', 'a pet wears its saved skin whatever its key draws')
  check(throws(() => d.keep(red, 'tartan')), 'a skin nobody painted fails loudly')
  const far = (i) => `st:-${1000 + i},-${2000 + i}:10`
  for (let i = 0; i < SLOTS * 3; i++) { a.begin(); for (let j = 0; j < FIRST; j++) a.woke('stag', far(i * FIRST + j)) }
  const entries = [...A.entries.values()]
  check(entries.length <= SLOTS * 3 && entries.every((e) => JSON.stringify(e[2]).length < JSON_MAX) && a.isPlain(far(SLOTS * 3 * FIRST - 1)) && !a.isPlain(far(0)), 'many play sessions in one room reuse the slots longest untouched', `${entries.length} entries`)
}

if (failures) { console.log(`\n${failures} FAILED`); process.exit(1) }
console.log('\nall ok')
