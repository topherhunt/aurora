// Headless check of the dev-only model viewer (/models): every model is in a batch; then on its own dev server and Chrome, the list draws a
// still for every model, the filters narrow it, a creature opens with a cell per clip and its tiers and original, every far marionette plays, the spider's
// tiers draw one at a time, the frog's and the crab's baked clips play at every tier, a static prop opens as one view, a people mesh and the wreath offer their skins and the child follows the people, and Back returns to the list where it was. Fails on console errors. Set SHOT_DIR to also save a screenshot of each view.
//
//   node scripts/check-models.mjs

import { spawn } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { batchOf, readBatches } from '../tools/models/batch.mjs'
import { modelIndex } from '../tools/models/index.mjs'
import { parse } from '../src/v2/render/marionettes.js'

const ROOT = resolve(import.meta.dirname, '..')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const VITE_PORT = 5196
const CDP_PORT = 9342
const PROFILE = join(tmpdir(), 'aurora-models-check')
const BASE = `http://localhost:${VITE_PORT}/models`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let failures = 0
function check(ok, name, detail = '') {
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `\n      ${detail}`}`)
  if (!ok) failures++
}

const index = modelIndex(ROOT)
const batches = readBatches()
const tagged = batchOf()
const untagged = index.filter((m) => !tagged.has(m.of ?? m.id)).map((m) => m.id)
check(untagged.length === 0, 'every model is in a batch (node tools/models/batch.mjs <ids>)', untagged.join(', '))
const fox = index.find((m) => m.id === 'red-fox')
if (!fox || !fox.marionette || !fox.clips.length) throw new Error('red-fox should be an animated creature with a marionette')
if (!fox.orig) throw new Error('red-fox should have its generated mesh in tools/creatures/work')
const dragon = index.find((m) => m.id === 'azure-dragon')
const deaths = dragon.clips.filter((c) => c.startsWith('die-'))
const spider = index.find((m) => m.id === 'birch-spider')
// The spider's tiers are named `birch-spider-lodN` where the others are `-lodN-mesh`: its LOD0 must draw its own triangles alone.
const spiderL0 = (() => {
  const b = readFileSync(join(ROOT, 'public', spider.glb))
  const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)))
  return j.meshes.find((m) => m.name === 'birch-spider').primitives.reduce((n, p) => n + j.accessors[p.indices].count / 3, 0)
})()
const man = index.find((m) => m.id === 'human-male-a'), child = index.find((m) => m.of === 'human-male-a')
if (!man || !man.skins || !child) throw new Error('the Man should carry his skins, and the child be drawn on him')
const wreath = index.find((m) => m.id === 'wreath')
const fern = index.find((m) => m.set === 'props library' && !m.clips.length)
if (!fern) throw new Error('no static model in the props library')

rmSync(PROFILE, { recursive: true, force: true })
const vite = spawn('npx', ['vite', '--port', String(VITE_PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, AURORA_HTTP: '1' } })
const chrome = spawn('/usr/bin/perl', ['-e', 'alarm shift; exec @ARGV', '900', CHROME,
  '--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${PROFILE}`,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1400,900', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })
process.on('exit', () => { vite.kill(); chrome.kill() })
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130))

async function until(what, fn, ms = 60_000) {
  const end = Date.now() + ms
  for (;;) {
    try { const v = await fn(); if (v) return v } catch {}
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await sleep(250)
  }
}

await until('dev server', async () => (await fetch(BASE)).ok)
const page = await until('chrome', async () => (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find((t) => t.type === 'page'))
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let nextId = 0
const pending = new Map()
const problems = []
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data)
  if (msg.id && pending.has(msg.id)) {
    const { res, rej } = pending.get(msg.id)
    pending.delete(msg.id)
    msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result)
  } else if (msg.method === 'Runtime.exceptionThrown') problems.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 300))
  else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(JSON.stringify(msg.params.args.map((a) => a.value ?? a.description)).slice(0, 300))
  else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push(`${msg.params.entry.text} ${msg.params.entry.url ?? ''}`)
}
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++nextId
  pending.set(id, { res, rej })
  ws.send(JSON.stringify({ id, method, params }))
})
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
const count = (sel) => ev(`document.querySelectorAll('${sel}').length`)
const visible = (sel) => ev(`[...document.querySelectorAll('${sel}')].filter((e) => !e.hidden).length`)
const shot = async (name) => {
  if (!process.env.SHOT_DIR) return
  writeFileSync(join(process.env.SHOT_DIR, name), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
}
const setFilter = (cls, value) => ev(`(() => { const s = document.querySelector('.${cls}'); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event(s.tagName === 'INPUT' ? 'input' : 'change')) })()`)

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false })

try {
  await send('Page.navigate', { url: BASE })
  await until('the grid', async () => (await count('.qa-tile')) > 0)
  check(await count('.qa-tile') === index.length, `the list has one tile per model (${index.length})`)
  check(await ev(`document.querySelector('.qa-count').textContent`) === `${index.length} of ${index.length}`, 'the count reads N of N')
  check(await count('canvas') === 1, 'one shared canvas')

  // Scroll the whole list so every missing still is queued, then wait for the queue to drain.
  await until('every still drawn', async () => {
    await ev('window.scrollBy(0, 600)')
    const atEnd = await ev('document.documentElement.scrollHeight - innerHeight - scrollY < 2')
    return atEnd && (await ev('window.__models.queued')) === 0 && (await count('.qa-tile .qa-still')) + (await count('.qa-still-error')) === index.length
  }, 900_000)
  const errs = await ev(`[...document.querySelectorAll('.qa-still-error')].map((e) => e.closest('.tile').dataset.id + ': ' + e.textContent).join('\\n      ')`)
  check(errs === '', 'every model drew a still', errs)
  await ev('window.scrollTo(0, 0)')
  await shot('models-list.png')

  await setFilter('qa-search', 'fox')
  check(await visible('.qa-tile') === index.filter((m) => [m.id, m.name, m.kind, m.plan, m.set].some((s) => s && s.toLowerCase().includes('fox'))).length, 'search "fox" leaves the foxes')
  await setFilter('qa-search', '')
  await setFilter('qa-kind', 'flora')
  check(await visible('.qa-tile') === index.filter((m) => m.kind === 'flora').length, 'the type filter leaves only flora')
  check(await ev(`location.search`) === '?kind=flora', 'the filter is kept in the URL', await ev('location.search'))
  await setFilter('qa-kind', '')
  await setFilter('qa-batch', String(batches.length))
  check(await visible('.qa-tile') === index.filter((m) => m.batch === batches.length).length, 'the batch filter leaves the latest batch')
  await setFilter('qa-batch', '')
  await setFilter('qa-kind', 'creature')

  // Open the fox from the list, deep enough down that coming back has to restore the scroll.
  await ev(`document.querySelector('.qa-tile[data-id="red-fox"]').scrollIntoView({ block: 'center' })`)
  const listY = await ev('scrollY')
  await ev(`document.querySelector('.qa-tile[data-id="red-fox"]').click()`)
  await until('fox cells', async () => (await count('.qa-clip')) === fox.clips.length)
  check(true, `#red-fox has one cell per clip (${fox.clips.length})`)
  check(await ev(`[...document.querySelectorAll('#clips .label')].map((e) => e.textContent).join(',')`) === fox.clips.join(','), 'its cells are labelled by clip, idle first')
  const lods = await ev(`[...document.querySelectorAll('.qa-lod')].map((b) => b.textContent).join(',')`)
  check(lods === 'LOD0,far marionette,original', 'its tier buttons are LOD0, far marionette, original', lods)
  check(/triangles/.test(await ev(`document.querySelector('.qa-stats').textContent`)), 'its stats give a triangle count')
  check(await count('.qa-tiers tr') === 2, 'its tier table lists every tier')
  await shot('models-red-fox.png')

  const before = await ev('JSON.stringify(window.__models.orbit)')
  const r = await ev(`(() => { const r = document.querySelector('.qa-clip').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x + 60, y: r.y, button: 'left', buttons: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x + 60, y: r.y, button: 'left', clickCount: 1 })
  check(await ev('JSON.stringify(window.__models.orbit)') !== before, 'a drag turns the view')
  check(await ev(`document.querySelector('.qa-cell').classList.contains('focus') && document.querySelectorAll('.qa-cell.focus').length === 1`), 'a click focuses that cell alone')
  const zoom = () => ev('window.__models.orbit.zoom')
  const z0 = await zoom()
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: r.x, y: r.y, deltaX: 0, deltaY: 200 })
  const z1 = await zoom()
  check(z1 !== z0, 'the wheel zooms over the focused cell')
  // A point of the model's middle plane, taken from under the cursor, is under it still after the zoom.
  const spot = `(() => { const v = window.__models.detailViews[0], b = document.querySelector('.qa-clip').getBoundingClientRect(); return { v, x: 80 / b.width, y: 60 / b.height, w: b.width / 2, h: b.height / 2 } })()`
  await sleep(200)
  await ev(`(() => { const { v, x, y } = ${spot}, c = v.body.frame.center; window.__held = c.clone().set(x, y, c.clone().project(v.camera).z).unproject(v.camera) })()`)
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: r.x + 40, y: r.y - 30, deltaX: 0, deltaY: -400 })
  await sleep(300)
  const slid = await ev(`(() => { const { v, x, y, w, h } = ${spot}, p = window.__held.clone().project(v.camera); return Math.hypot((p.x - x) * w, (p.y - y) * h) })()`)
  check(await zoom() < z1 && slid < 1, 'zooming in keeps what is under the cursor under it', `it slid ${slid} px`)
  const z2 = await zoom()
  const r2 = await ev(`(() => { const r = document.querySelectorAll('.qa-clip')[1].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  const y0 = await ev(`document.querySelector('#detail').scrollTop`)
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: r2.x, y: r2.y, deltaX: 0, deltaY: 200 })
  await sleep(300)
  check(await zoom() === z2 && (await ev(`document.querySelector('#detail').scrollTop`)) > y0, 'the wheel over another cell scrolls the page')
  await ev(`document.querySelector('#detail').scrollTop = 0`)

  await ev(`document.querySelector('.qa-lod-orig').click()`)
  await until('the original', async () => (await ev(`window.__models.mode`)) === 'orig' && (await count('.qa-clip')) === 1)
  check(/^original: [\d,]+ triangles/.test(await ev(`document.querySelector('.qa-stats').textContent`)), 'the original opens as one view with its triangle count')
  await shot('models-red-fox-orig.png')
  await ev(`document.querySelector('.qa-lod-LOD0').click()`)
  await until('LOD0', async () => (await ev(`window.__models.mode`)) === 'LOD0' && (await count('.qa-clip')) === fox.clips.length)
  check(true, 'LOD0 shows every clip again')

  await ev(`document.querySelector('.qa-back').click()`)
  await until('the list', () => ev(`!document.querySelector('#detail').classList.contains('open')`))
  check(Math.abs((await ev('scrollY')) - listY) < 2, 'Back returns the list to where it was scrolled', `${await ev('scrollY')} vs ${listY}`)
  check(await ev(`location.search`) === '?kind=creature' && await ev(`location.hash`) === '', 'Back keeps the filter and drops the hash', await ev('location.href'))

  await ev(`location.hash = 'birch-spider'`)
  await until('the spider', async () => (await count('.qa-clip')) === spider.clips.length && /^LOD0:/.test(await ev(`document.querySelector('.qa-stats').textContent`)))
  check(await ev(`[...document.querySelectorAll('.qa-lod')].map((b) => b.textContent).join(',')`) === 'LOD0,LOD1,LOD2,LOD3,far marionette,far card,original', 'the spider offers its four tiers, far marionette, far card and original')
  const spiderStats = await ev(`document.querySelector('.qa-stats').textContent`)
  check(spiderStats.startsWith(`LOD0: ${spiderL0} triangles`), `the spider's LOD0 draws its own ${spiderL0} triangles, not every tier stacked`, spiderStats)
  check(await count('.qa-clips-note') === 1, 'the spider says the game never plays its clips')
  await shot('models-spider.png')
  await ev(`document.querySelector('.qa-lod-card').click()`)
  await until('the far card', async () => (await ev(`window.__models.mode`)) === 'card' && (await count('.qa-clip')) === 1)
  check(/far card, top/.test(await ev(`document.querySelector('.qa-stats').textContent`)), 'the far card says what kind it is')

  for (const s of index.filter((m) => m.marionette)) {
    const b = readFileSync(join(ROOT, `public/creatures/marionettes/${s.id}.bin`))
    const clips = parse(s.id, b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).head.clips.map((c) => c.name)
    await ev(`location.hash = ${JSON.stringify(s.id)}`)
    await until(`${s.id}'s page`, async () => (await ev(`location.hash`)) === `#${s.id}` && (await count('.qa-lod-marionette')) === 1 && (await ev(`document.querySelector('.qa-head .dim').textContent.startsWith(${JSON.stringify(s.id)})`)))
    await ev(`document.querySelector('.qa-lod-marionette').click()`)
    await until(`${s.id}'s marionette`, async () => (await ev('window.__models.mode')) === 'marionette' && (await count('.qa-clip')) === clips.length)
    check(await ev(`[...document.querySelectorAll('#clips .cell')].map((e) => e.dataset.clip).join(',')`) === clips.join(','), `${s.id}'s far marionette plays each of its ${clips.length} clips in a cell of its own`)
    await sleep(400)
    await shot(`models-marionette-${s.id}.png`)
  }

  // Clips baked in an -anim.bin and played by the game's shader: a cell each, drawn and moving, at every tier.
  for (const m of index.filter((x) => x.baked)) {
    await ev(`location.hash = ${JSON.stringify(m.id)}`)
    for (const key of ['LOD0', ...m.rungs.map((r) => `LOD${r.n}`)]) {
      await until(`${m.id}'s ${key} button`, async () => (await ev(`document.querySelector('.qa-head .dim').textContent.startsWith(${JSON.stringify(m.id)})`)) && (await count(`.qa-lod-${key}`)) === 1)
      await ev(`document.querySelector('.qa-lod-${key}').click()`)
      await until(`${m.id} at ${key}`, async () => (await ev('window.__models.mode')) === key && (await count('.qa-clip')) === m.clips.length && (await ev(`document.querySelector('.qa-stats').textContent.startsWith('${key}:')`)))
      const poses = () => ev(`window.__models.detailViews.map((v) => v.body.baked.at.toArray().join())`)
      const first = await poses(), moved = new Set()
      await until(`every clip of ${m.id} moving at ${key}`, async () => { (await poses()).forEach((p, i) => { if (p !== first[i]) moved.add(i) }); return moved.size === m.clips.length })
      check(await ev(`[...document.querySelectorAll('#clips .label')].map((e) => e.textContent).sort().join(',')`) === [...m.clips].sort().join(','), `${m.id} plays each of its ${m.clips.length} baked clips in a cell of its own at ${key}`)
      if (key === 'LOD0') await shot(`models-${m.id}.png`)
    }
  }

  // Stepping through the list keeps the picked tier: a model without it shows LOD0, and the next one with it has it again.
  const steps = (await ev(`[...document.querySelectorAll('.qa-tile')].map((t) => t.dataset.id)`)).map((id) => index.find((m) => m.id === id))
  const from = steps.findIndex((m, i) => m.marionette && steps[i + 1] && !steps[i + 1].marionette)
  const back = steps.findIndex((m, i) => i > from + 1 && m.marionette)
  if (from < 0 || back < 0) throw new Error('the creature list has no model without a marionette between two that have one')
  const settled = (id) => until(`${id}'s page`, async () => (await ev('location.hash')) === `#${id}` && (await ev(`document.querySelector('.qa-head .dim').textContent.startsWith(${JSON.stringify(id)})`)) && (await count('.qa-clip')) > 0)
  await ev(`location.hash = ${JSON.stringify(steps[from].id)}`)
  await settled(steps[from].id)
  await ev(`document.querySelector('.qa-lod-marionette').click()`)
  await until('its marionette', async () => (await ev('window.__models.mode')) === 'marionette')
  const kept = []
  for (let i = from + 1; i <= back; i++) {
    await ev(`document.querySelector('.qa-next').click()`)
    await settled(steps[i].id)
    kept.push(`${steps[i].id}:${await ev('window.__models.mode')}`)
  }
  check(kept.join() === steps.slice(from + 1, back + 1).map((m) => `${m.id}:${m.marionette ? 'marionette' : 'LOD0'}`).join(), 'Next keeps the far marionette picked, past a model that has none', kept.join())
  await ev(`document.querySelector('.qa-lod-LOD0').click()`)

  // A pool of clips: one cell that plays them in turn, opened by a click into a page of each.
  await ev(`location.hash = 'azure-dragon'`)
  await until('the dragon', async () => (await count('.qa-clip')) === dragon.clips.length - deaths.length + 1)
  // The breath over two rounds of its cell: the seconds of the clip its flame was seen in, and out of.
  await ev(`document.querySelector('.qa-breath').scrollIntoView({ block: 'center', behavior: 'instant' }); window.__sounds = 0; HTMLMediaElement.prototype.play = async function () { window.__sounds++ }`)
  const breath = await ev(`(async () => {
    const f = window.__models.detailViews.find((v) => v.body.flames).body.flames, lit = [], dark = []
    let most = 0, farthest = 0
    for (const end = performance.now() + 5800; performance.now() < end;) {
      const at = (await new Promise(requestAnimationFrame)) / 1000 % 2.9
      await new Promise((r) => setTimeout(r))
      ;(f.mesh.visible ? lit : dark).push(at)
      most = Math.max(most, f.count)
      for (const j of f.at.slice(0, f.count)) farthest = Math.max(farthest, j.x)
    }
    return { from: Math.min(...lit), to: Math.max(...lit), before: dark.some((t) => t < 0.8), most, farthest, sounds: window.__sounds }
  })()`)
  check(breath.from >= 0.79 && breath.to <= 2.41 && breath.before && breath.most > 5 && breath.farthest > 10, 'its breathe-fire cell draws the flame leaving its snout after it draws back, flying out metres ahead and burning out before the clip repeats', JSON.stringify(breath))
  check(breath.sounds === 0, 'silent until asked')
  await ev(`document.querySelector('.qa-breath-sound').click()`)
  await until('the sound of the fire', async () => (await ev('window.__sounds')) > 0, 20_000)
  check(true, 'asked, it plays the sound of the fire with the burst')
  await until('the flame', async () => (await ev(`window.__models.detailViews.find((v) => v.body.flames).body.flames.count`)) > 12)
  await shot('models-breath.png')
  await ev(`document.querySelector('#detail').scrollTop = 0`)
  check(await count('.qa-pool') === 1 && await ev(`document.querySelector('.qa-pool').dataset.pool`) === 'die', 'the dragon has one cell per clip, its deaths sharing one')
  check(new RegExp(`^${deaths.length} versions`).test(await ev(`document.querySelector('.qa-pool-count').textContent`)), `that cell says it is a pool of ${deaths.length}`)
  await ev(`document.querySelector('.qa-pool').scrollIntoView({ block: 'center' })`)
  const playing = new Set()
  await until('every death played in the cell', async () => { playing.add(await ev(`document.querySelector('.qa-pool-playing').textContent`)); playing.delete(''); return playing.size === deaths.length }, 45_000)
  check(true, 'and plays every one of them in turn, named', [...playing].join(' | '))
  await shot('models-dragon.png')
  const poolY = await ev(`document.querySelector('#detail').scrollTop`)
  const poolAt = () => ev(`(() => { const r = document.querySelector('.qa-pool .qa-clip').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  const press = async (p, dx) => {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 })
    if (dx) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x + dx, y: p.y, button: 'left', buttons: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x + dx, y: p.y, button: 'left', clickCount: 1 })
  }
  await press(await poolAt(), 40)
  await sleep(200)
  check(await ev('location.hash') === '#azure-dragon', 'a drag on it turns the view and opens nothing')
  await press(await poolAt(), 0)
  await until('the pool opened', async () => (await count('.qa-clip')) === deaths.length && (await count('.qa-pool')) === 0)
  check(await ev('location.hash') === '#azure-dragon/die' && await ev(`[...document.querySelectorAll('.qa-cell')].map((c) => c.dataset.clip).sort().join(',')`) === [...deaths].sort().join(','), 'a click on it opens the pool: a cell for every death')
  check(await ev(`document.querySelector('.qa-crumb-name').textContent + '/' + document.querySelector('.qa-crumb-pool-name').textContent`) === `${dragon.name}/die`, 'under a breadcrumb of the dragon and the pool')
  await sleep(1200)
  await shot('models-dragon-die.png')
  await ev(`document.querySelector('.qa-lod-LOD1').click()`)
  await until('the pool at LOD1', async () => (await ev(`window.__models.mode`)) === 'LOD1' && (await count('.qa-clip')) === deaths.length)
  check(true, 'its tiers switch in place')
  await ev(`document.querySelector('.qa-crumb-name').click()`)
  await until('the dragon again', async () => (await ev('location.hash')) === '#azure-dragon' && (await count('.qa-pool')) === 1 && (await count('.qa-clip')) === dragon.clips.length - deaths.length + 1)
  check(Math.abs(await ev(`document.querySelector('#detail').scrollTop`) - poolY) < 2, 'the breadcrumb goes back up to the dragon, scrolled where it was')

  await setFilter('qa-kind', '')
  await ev(`location.hash = ${JSON.stringify(fern.id)}`)
  await until('the static view', async () => (await count('#clips.one .qa-clip')) === 1)
  check(true, `#${fern.id} opens as one big view`)
  check(await count('.qa-lod') >= 2, 'a library model offers its tiers', await ev(`[...document.querySelectorAll('.qa-lod')].map((b) => b.textContent).join(',')`))
  await shot('models-static.png')

  await ev(`location.hash = 'human-male-a'`)
  await until('the man and his skins', async () => (await count('.qa-clip')) === man.clips.length && (await count('.qa-skins .qa-skin canvas')) === man.skins.length, 120_000)
  check(await ev(`[...document.querySelectorAll('.qa-skin .label')].map((e) => e.textContent).join(',')`) === man.skins.map((s) => s.name).join(','), 'the Man offers a labelled still of every skin he wears')
  const mapOf = `(() => { const maps = new Set(); for (const v of window.__models.detailViews) v.body.root.traverse((o) => { if (o.isMesh) maps.add(o.material.map.uuid) }); return [...maps].join(',') })()`
  const was = await ev(mapOf)
  await ev(`document.querySelectorAll('.qa-skin')[2].click()`)
  await until('the new skin', async () => (await ev(mapOf)) !== was)
  check(!(await ev(mapOf)).includes(','), 'a picked skin dresses every view of the Man')
  check(await ev(`document.querySelectorAll('.qa-skin')[2].classList.contains('on') && document.querySelectorAll('.qa-skin.on').length === 1`), 'the picked skin is marked alone')
  await shot('models-man-skins.png')

  await ev(`location.hash = 'wreath'`)
  await until('the wreath and its skins', async () => (await count('#clips.one .qa-clip')) === 1 && (await count('.qa-skins .qa-skin canvas')) === wreath.skins.length, 120_000)
  check(wreath.skins.length === 10 && await ev(`[...document.querySelectorAll('.qa-skin .label')].map((e) => e.textContent).join(',')`) === wreath.skins.map((s) => s.name).join(','), 'the wreath offers a labelled still of each of its ten looks')
  for (const i of [1, 9]) {
    const before = await ev(mapOf)
    await ev(`document.querySelectorAll('.qa-skin')[${i}].click()`)
    await until('the new look', async () => (await ev(mapOf)) !== before)
    check(await ev(`document.querySelectorAll('.qa-skin')[${i}].classList.contains('on') && document.querySelectorAll('.qa-skin.on').length === 1`), `${wreath.skins[i].name}, picked, dresses the view and is marked alone`)
    await sleep(500)
    await shot(`models-wreath-${i}.png`)
  }
  const order = await ev(`[...document.querySelectorAll('.qa-tile')].map((t) => t.dataset.id)`)
  check(order.indexOf(child.id) === Math.max(...index.filter((m) => m.set === 'creatures' && m.skins).map((m) => order.indexOf(m.id))) + 1, 'the child follows the people meshes in the list')
  await ev(`location.hash = ${JSON.stringify(child.id)}`)
  await until('the child', async () => (await count('.qa-clip')) === man.clips.length && (await count('.qa-child-note')) === 1)
  check(await count('.qa-skins') === 0, 'the child wears its own skin alone')
  check(await ev(`window.__models.detailViews.every((v) => v.body.root.scale.toArray().every((x, i) => Math.abs(x - ${JSON.stringify(child.scale)}[i]) < 1e-6))`), 'every view of the child is scaled and squashed as the game draws it')
  await shot('models-child.png')

  check(await ev(`document.querySelector('.qa-detail-error') === null`), 'no error panel')
  check(problems.length === 0, 'no console errors', problems.join('\n      '))
} catch (e) {
  check(false, 'check ran to completion', `${e.stack}\n${problems.join('\n')}`)
}

ws.close()
vite.kill()
chrome.kill()
console.log(failures === 0 ? 'ok' : `${failures} failure(s)`)
process.exit(failures === 0 ? 0 : 1)
