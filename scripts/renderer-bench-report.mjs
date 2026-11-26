// Print a renderer bench run (src/renderer-bench.js) from tmp/traces.
//   node scripts/renderer-bench-report.mjs           the latest run
//   node scripts/renderer-bench-report.mjs <runId>   that one
//   node scripts/renderer-bench-report.mjs --list    every run
// Each phase appears twice in the mirrored order; the summary averages the pair. "per draw" is render ms per extra draw between 10 and 250.

import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const DIR = resolve(import.meta.dirname, '../tmp/traces')
const traces = (existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.json')).sort() : [])
  .map((f) => ({ f, t: JSON.parse(readFileSync(join(DIR, f), 'utf8')) }))
  .filter(({ t }) => t.mode === 'renderer-bench')
const runs = Map.groupBy(traces, ({ t }) => t.runId)
const device = (t) => t.context.userAgent.match(/Quest[ \d]*(Pro)?/)?.[0].trim() ?? 'desktop'

if (process.argv[2] === '--list') {
  for (const [id, list] of runs) console.log(`${id}  ${device(list[0].t).padEnd(7)}  ${list[0].t.git.commit}  ${list.map(({ t }) => t.bench + (t.error ? '!' : '')).join(' ')}`)
  process.exit(0)
}
const runId = process.argv[2] ?? [...runs.keys()].at(-1)
if (!runId) throw new Error(`no renderer bench traces in ${DIR}`)
const run = runs.get(runId)
if (!run) throw new Error(`no run ${runId}; runs: ${[...runs.keys()].join(', ')}`)

const pad = (v, n) => String(v ?? '-').padStart(n)
const mean = (xs) => Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100
const phaseMean = (t, draws, js, key) => mean(t.samples.filter((s) => s.draws === draws && s.js === js).map((s) => s[key]))

const first = run[0].t
console.log(`run ${runId}  ${device(first)}  git ${first.git.commit}${first.git.dirtyFiles ? ` +${first.git.dirtyFiles} dirty` : ''}  ${run.length} of ${first.plan.length} modes\n`)
const summary = []
for (const { f, t } of run) {
  const c = t.context
  if (t.error) {
    const t0 = c.stages[0][1]
    console.log(`${t.bench}  FAILED: ${t.error}  stages ${c.stages.map(([name, at]) => `${name} +${((at - t0) / 1000).toFixed(1)} s`).join(', ')}  (${f})\n`)
    continue
  }
  const layer = c.layer ? `${c.layer.kind} ${c.layer.width}x${c.layer.height}${c.layer.arrayLength ? ` x${c.layer.arrayLength}` : ''} foveation ${c.layer.fixedFoveation ?? '?'}` : 'no layer'
  console.log(`${t.bench}  ${c.desktop ? 'FLAT, NOT VR' : 'VR'}  backend ${c.backend}  multiview ${c.multiview}  ${layer}  samples ${c.samples ?? '-'}  ${c.frameRate ?? '-'} Hz (end ${c.frameRateAtEnd ?? '-'})  features ${(c.enabledFeatures ?? []).join(',') || '-'}  warm-up ${c.warmup.ms} ms${c.warmup.capped ? ' CAPPED, still compiling' : ''}, first frames ${c.warmup.firstFramesMs.join(' ')}  (${f})`)
  console.log('   draws   js  calls  render p50   p95  frame p50   p95    max  frames')
  for (const s of t.samples) console.log(`  ${pad(s.draws, 6)} ${pad(s.js, 4)} ${pad(s.drawCalls, 6)} ${pad(s.renderMedian, 10)} ${pad(s.renderP95, 5)} ${pad(s.dtMedian, 10)} ${pad(s.dtP95, 5)} ${pad(s.dtMax, 6)} ${pad(s.frames, 7)}`)
  console.log()
  const lo = phaseMean(t, 10, 0, 'renderMedian')
  const hi = phaseMean(t, 250, 0, 'renderMedian')
  summary.push({ bench: t.bench, perDraw: Math.round(((hi - lo) / 240) * 1000) / 1000, r86: phaseMean(t, 86, 0, 'renderMedian'), f86: phaseMean(t, 86, 0, 'dtMedian'), f250: phaseMean(t, 250, 0, 'dtMedian'), fJs: phaseMean(t, 86, 6, 'dtMedian') })
}
console.log('mode          render ms/draw  render@86  frame@86  frame@250  frame@86+6ms js')
for (const s of summary) console.log(`${s.bench.padEnd(12)} ${pad(s.perDraw, 15)} ${pad(s.r86, 10)} ${pad(s.f86, 9)} ${pad(s.f250, 10)} ${pad(s.fJs, 15)}`)
