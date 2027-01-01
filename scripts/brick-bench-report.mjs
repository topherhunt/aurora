// Print a brick bench run (src/brick-bench.js) from tmp/traces.
//   node scripts/brick-bench-report.mjs [runId | --list]   the latest run, that one, or every run
//   ... --pictures <folder>                                also write the pictures of the same-picture check there
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { analyse, tables } from '../src/brick-bench/analyse.js'

const DIR = resolve(import.meta.dirname, '../tmp/traces')
const args = process.argv.slice(2)
const folder = args.includes('--pictures') ? args.splice(args.indexOf('--pictures'), 2)[1] : null
const runs = Map.groupBy((existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.json')).sort() : []).map((f) => JSON.parse(readFileSync(join(DIR, f), 'utf8'))).filter((t) => t.mode === 'brick-bench'), (t) => t.runId)
if (args[0] === '--list') {
  for (const [id, list] of runs) console.log(`${id}  ${list[0].context.desktop ? 'FLAT' : 'VR'}  ${list.map((t) => t.bench + (t.error ? '!' : '')).join(' ')}`)
  process.exit(0)
}
const id = args[0] ?? [...runs.keys()].at(-1)
const traces = runs.get(id)
if (!traces) throw new Error(`no brick bench run ${id ?? ''} in ${DIR}`)
const c = traces[0].context
console.log(`run ${id}  ${c.desktop ? 'FLAT, NOT VR: the times mean nothing' : 'VR'}  ${c.userAgent.match(/Quest[ \d]*(Pro)?/)?.[0] ?? 'desktop'}  ${c.town}`)
console.log(`chapters: ${traces.map((t) => `${t.bench}${t.error ? ` (${t.error.split('\n')[0]})` : ''} ${t.seconds} s`).join(', ')}; of ${traces[0].plan.join(', ')}`)
for (const t of traces) {
  const { frameRate, frameRateAtEnd, ballast, msaa, crashed, xr } = t.context
  console.log(`  ${t.bench}: ${frameRate} Hz, ${frameRateAtEnd} at the end; ballast ${ballast ? `${ballast.found} steps, bare ${ballast.bareMs} ms, aimed at ${ballast.targetMs}` : 'none'}; samples ${msaa ? msaa.got : '-'}; layer ${xr ? JSON.stringify(xr.layer) : '-'}${crashed.length ? `; page died on ${crashed.join(', ')}` : ''}`)
  for (const s of t.skipped ?? []) console.log(`    skipped ${s.name}: ${s.why}`)
  const odd = t.samples.filter((s) => s.glError || s.hidden || s.driftDeg > 20)
  if (odd.length) console.log(`    doubtful: ${odd.map((s) => `${s.name}${s.glError ? ` GL error ${s.glError}` : ''}${s.hidden ? ' hidden (left out)' : ''}${s.driftDeg > 20 ? ` head turned ${s.driftDeg} deg` : ''}`).join(', ')}`)
}
const limits = traces.map((t) => t.context.limits).find(Boolean)
if (limits) { const { extensions, ...rest } = limits; console.log(`limits: ${Object.entries(rest).map(([k, v]) => `${k} ${v}`).join(', ')}\n  ${extensions.length} extensions: ${extensions.join(' ')}`) }
const check = traces.map((t) => t.context.check).find(Boolean)
if (check) {
  console.log(`pictures against merged (pixels off by more than 16 levels, of the ${check.covered} the props cover): ${check.rows.map((r) => `${r.name} ${(r.off * 100).toFixed(2)}%`).join(', ')}; GL error ${check.glError}`)
  if (folder) { mkdirSync(folder, { recursive: true }); for (const [name, url] of Object.entries(check.pictures)) writeFileSync(join(folder, `${name.replace(/\W+/g, '-')}.jpg`), Buffer.from(url.split(',')[1], 'base64')) }
}
console.log(`\n${tables(analyse(traces)).join('\n')}`)
