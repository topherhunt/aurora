// Gates for the alternate animal skins (src/v2/render/skins.js, public/creatures/skins/).
//
//   node scripts/check-skins.mjs
//
// A skin is a pure draw from the animal's key, so every client agrees; the shipped strips must match the table or a layer reads past the array.

import { readFileSync } from 'node:fs'
import { SKINS, SKIN_FILES, SKIN_PX, skinOf, isRedNosed, skinTint } from '../src/v2/render/skins.js'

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
}

console.log('the red nose')
{
  const ks = keys('st')
  const red = ks.filter(isRedNosed).length / N
  check(Math.abs(red - 0.1) < 0.01, 'one stag in ten has the red nose', `${(red * 100).toFixed(1)}%`)
  check(ks.every((k) => isRedNosed(k) === (skinOf('stag', k) === 1)), 'and its coat is the red-nose layer, nothing else')
  check(throws(() => skinOf('moose', 'x')), 'an unknown species fails loudly')
}

if (failures) { console.log(`\n${failures} FAILED`); process.exit(1) }
console.log('\nall ok')
