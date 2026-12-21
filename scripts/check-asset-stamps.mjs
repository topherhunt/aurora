// The build's asset fingerprints (scripts/stamp-assets.mjs): which files get one, when it changes, and what the page does with it.
//
//   node scripts/check-asset-stamps.mjs

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { stampPage, stampTable } from './stamp-assets.mjs'

let failures = 0
function check(ok, name, detail = '') {
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `\n      ${detail}`}`)
  if (!ok) failures++
}

const dist = mkdtempSync(join(tmpdir(), 'stamp-assets-'))
const put = (rel, text) => { mkdirSync(join(dist, rel, '..'), { recursive: true }); writeFileSync(join(dist, rel), text) }
put('creatures/azure-dragon.glb', 'dragon v1')
put('creatures/snow-hare.glb', 'hare')
put('music/forest day/Song One.mp3', 'song')
put('cards.bin', 'cards')
put('assets/index-abc.js', 'code')
put('index.html', '<!doctype html><html><head><meta charset="UTF-8" />\n<script>early()</script></head><body><script type="module" src="/assets/index-abc.js"></script></body></html>')

const t1 = stampTable(dist)
check(Object.keys(t1).sort().join(' ') === '/cards.bin /creatures/azure-dragon.glb /creatures/snow-hare.glb /music/forest%20day/Song%20One.mp3', 'every named file is stamped, under its URL path, and not the pages or assets/', Object.keys(t1).join(' '))
check(Object.values(t1).every((v) => /^[\w-]{10}$/.test(v)), 'a stamp is 10 base64url characters', Object.values(t1).join(' '))
check(stampTable(dist)['/creatures/azure-dragon.glb'] === t1['/creatures/azure-dragon.glb'], 'a rebuild with the same bytes keeps the same stamp')
put('creatures/azure-dragon.glb', 'dragon v2, with a flinch')
const t2 = stampTable(dist)
check(t2['/creatures/azure-dragon.glb'] !== t1['/creatures/azure-dragon.glb'] && t2['/creatures/snow-hare.glb'] === t1['/creatures/snow-hare.glb'], 'changing one file changes its stamp alone')

const page = '<!doctype html><html><head><meta charset="UTF-8" />\n<script>early()</script></head></html>'
const once = stampPage(page, t1)
const twice = stampPage(once, t2)
check(once.indexOf('<meta charset') < once.indexOf('id="asset-stamps"') && once.indexOf('id="asset-stamps"') < once.indexOf('early()'), 'the stamps go after the charset and before the first script')
check(twice.split('id="asset-stamps"').length === 2 && twice.includes(t2['/creatures/azure-dragon.glb']) && !twice.includes(t1['/creatures/azure-dragon.glb']), 'stamping again replaces the block rather than adding one')
check(stampPage('<html><body>no code</body></html>', t1) === null, 'a page with no script is left alone')
check(!stampPage(page, { '/a</script><b>.glb': 'x' }).includes('a</script>'), 'a file name cannot close the stamp script')

// The block as a page runs it.
const fetched = []
const location = new URL('https://game.test/')
class Request { constructor(url, init) { this.url = String(url); this.init = init } }
const sandbox = { URL, Request, location, window: null, fetch: (input) => { fetched.push(input instanceof Request ? input.url : input); return 'response' } }
sandbox.window = sandbox
vm.runInNewContext(twice.match(/<script id="asset-stamps">([\s\S]*?)<\/script>/)[1], sandbox)
const { assetUrl } = sandbox.window
const stamped = `https://game.test/creatures/azure-dragon.glb?v=${t2['/creatures/azure-dragon.glb']}`
check(assetUrl('creatures/azure-dragon.glb') === stamped && assetUrl('/creatures/azure-dragon.glb') === stamped, 'a relative or rooted URL gets its file\'s stamp', assetUrl('creatures/azure-dragon.glb'))
check(assetUrl(encodeURI('music/forest day/Song One.mp3')).endsWith(`Song%20One.mp3?v=${t2['/music/forest%20day/Song%20One.mp3']}`), 'an encoded song path finds its stamp', assetUrl(encodeURI('music/forest day/Song One.mp3')))
check(assetUrl('assets/index-abc.js') === 'assets/index-abc.js' && assetUrl('world/missing.json') === 'world/missing.json', 'a hashed or unknown file is left as it is')
check(assetUrl(stamped) === stamped && assetUrl('https://elsewhere.test/creatures/azure-dragon.glb') === 'https://elsewhere.test/creatures/azure-dragon.glb', 'a stamped or foreign URL is left as it is')
check(assetUrl('blob:https://game.test/1234') === 'blob:https://game.test/1234' && assetUrl('data:,x') === 'data:,x', 'blob and data URLs are left as they are')
sandbox.window.fetch('/cards.bin', { cache: 'no-cache' })
sandbox.window.fetch(new Request('creatures/snow-hare.glb'))
sandbox.window.fetch('/ws')
check(fetched[0] === `https://game.test/cards.bin?v=${t2['/cards.bin']}` && fetched[1] === `https://game.test/creatures/snow-hare.glb?v=${t2['/creatures/snow-hare.glb']}` && fetched[2] === '/ws', 'fetch stamps a URL string or a Request, and passes anything else through', fetched.join(' '))

rmSync(dist, { recursive: true, force: true })
if (failures > 0) {
  console.error(`\n${failures} asset stamp check(s) failed`)
  process.exit(1)
}
console.log('\nasset stamp checks passed')
