// Reads a brick bench run's traces (../brick-bench.js) into costs and verdicts; the page and scripts/brick-bench-report.mjs both print them.
// A cost is a phase's mean frame minus the baselines either side of it. Under the ballast every frame is over budget, so a cost shows whole.
import { BASE } from './plan.js'

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
const sd = (xs) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) }
const quantile = (xs, q) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))]
const median = (xs) => quantile(xs, 0.5)

function baselineAt(bases, t, of) {
  const before = bases.filter((b) => b.t <= t).at(-1)
  const after = bases.find((b) => b.t > t)
  if (!before || !after) return of(before ?? after)
  return of(before) + (of(after) - of(before)) * ((t - before.t) / (after.t - before.t))
}

/** Least squares of `y` on the columns of `rows`; null when the columns do not tell apart. */
function fit(rows, y) {
  const n = rows[0].length
  const m = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => rows.reduce((a, r) => a + r[i] * r[j], 0)), rows.reduce((a, r, k) => a + r[i] * y[k], 0)])
  for (let i = 0; i < n; i++) {
    const p = m.slice(i).reduce((best, r, k) => (Math.abs(r[i]) > Math.abs(m[best][i]) ? k + i : best), i)
    ;[m[i], m[p]] = [m[p], m[i]]
    if (Math.abs(m[i][i]) < 1e-9) return null
    for (let k = 0; k < n; k++) if (k !== i) { const f = m[k][i] / m[i][i]; for (let j = i; j <= n; j++) m[k][j] -= f * m[i][j] }
  }
  return m.map((r, i) => r[n] / r[i])
}

/** `{ rows: { chapter: [row] }, noise, fits, verdicts }` of a run's traces. */
export function analyse(all) {
  // A chapter cut short and run again counts once, whole.
  const traces = all.filter((t) => !t.error || !all.some((u) => u.bench === t.bench && !u.error))
  const chapters = {}
  const wobble = []
  for (const t of traces) {
    const samples = t.samples.filter((s) => s.dt.length >= 8 && !s.hidden)
    const bases = samples.filter((s) => s.name === BASE)
    for (let i = 1; i < bases.length - 1; i++) wobble.push(mean(bases[i].dt) - baselineAt([bases[i - 1], bases[i + 1]], bases[i].t, (b) => mean(b.dt)))
    const byName = Map.groupBy(samples.filter((s) => s.name !== BASE), (s) => s.name)
    const rows = (chapters[t.bench] ??= [])
    for (const [name, list] of byName) {
      const bare = list[0].bare
      const over = (of) => (bases.length ? list.map((s) => of(s) - baselineAt(bases, s.t, of)) : list.map(of))
      const cost = bare ? [] : over((s) => mean(s.dt))
      const all = list.flatMap((s) => s.dt)
      const gpu = list.map((s) => s.gpuMs).filter((v) => v !== null)
      rows.push({
        name, bare, n: list.length, stats: list[0].stats, calls: list[0].calls,
        ms: mean(list.map((s) => mean(s.dt))), p95: quantile(all, 0.95), max: Math.max(...all),
        cost: bare ? null : mean(cost), spread: bare ? null : Math.max(...cost) - Math.min(...cost),
        render: mean(over((s) => median(s.render))), js: mean(list.map((s) => median(s.js))), firstRender: Math.max(...list.map((s) => s.firstRenderMs)), build: Math.max(...list.map((s) => s.buildMs)),
        gpu: gpu.length ? mean(gpu) : null,
      })
    }
  }
  const noise = wobble.length > 2 ? sd(wobble) : null
  const find = (ch, name) => chapters[ch]?.find((r) => r.name === name)
  const pool = [...(chapters.head ?? []), ...(chapters.scale ?? []), ...(chapters.size ?? [])].filter((r) => r.cost !== null && !/behind/.test(r.name))
  const perM = (r) => r.stats.tris / 1e6
  const bricks = pool.filter((r) => /^bricks/.test(r.name))
  const merged = pool.filter((r) => /^merged/.test(r.name))
  const fits = {}
  if (bricks.length > 4) { const f = fit(bricks.map((r) => [1, perM(r), r.stats.instances / 1000]), bricks.map((r) => r.cost)); if (f) fits.bricks = { fixed: f[0], perMillionTris: f[1], perThousandBricks: f[2] } }
  if (merged.length > 2) { const f = fit(merged.map((r) => [1, perM(r)]), merged.map((r) => r.cost)); if (f) fits.merged = { fixed: f[0], perMillionTris: f[1] } }

  // Flat, the screen's refresh hides every cost.
  if (traces.some((t) => t.context.desktop)) return { chapters, noise, fits: {}, verdicts: ['nothing: this ran flat, not in VR, so its times mean nothing'] }
  const verdicts = []
  const short = traces.find((t) => t.context.ballast?.short)
  if (short) verdicts.push(`WARNING: the ballast never filled the frame (${short.context.ballast.ladder.at(-1)[1]} ms, short of ${short.context.ballast.targetMs}), so costs read too small: go by gpu, render and the biggest scenes`)
  for (const t of traces) {
    const empty = t.samples.filter((s) => s.name === BASE && !s.hidden && s.dt.length)
    const refresh = 1000 / (t.context.frameRate || 80)
    if (empty.length && mean(empty.map((s) => mean(s.dt))) < refresh + 1) verdicts.push(`WARNING: ${t.bench}'s empty frame was not over budget (${mean(empty.map((s) => mean(s.dt))).toFixed(1)} ms against a ${refresh.toFixed(1)} ms refresh), so its costs read too small: run it again`)
  }
  const ms = (v) => `${v.toFixed(2)} ms`
  const a = find('head', 'merged')
  const b = find('head', 'bricks-100')
  if (a && b) {
    const gap = b.cost - a.cost
    const sure = noise === null ? 0 : (2 * noise * Math.SQRT2) / Math.sqrt(Math.min(a.n, b.n))
    const call = gap + sure <= 0.3 ? 'PASS' : gap - sure > 0.3 ? 'FAIL' : 'TOO CLOSE TO CALL'
    verdicts.push(`${call}: one village costs ${ms(a.cost)} merged and ${ms(b.cost)} as bricks of 100, ${ms(gap)} more (give or take ${ms(sure)}; the rule is at most 0.30)`)
  }
  for (const [kind, rows] of [['merged', merged], ['bricks', bricks.filter((r) => /-100/.test(r.name))]]) {
    const list = rows.filter((r) => r.stats.realTris).sort((x, y) => x.stats.realTris - y.stats.realTris)
    const steps = list.slice(1).map((r, i) => ({ at: r.stats.realTris, slope: (r.cost - list[i].cost) / ((r.stats.realTris - list[i].stats.realTris) / 1e6) })).filter((s) => Number.isFinite(s.slope))
    if (steps.length) verdicts.push(`${kind}: ms per extra million triangles at each step up: ${steps.map((s) => `${Math.round(s.at / 1000)}k ${s.slope.toFixed(1)}`).join(', ')} (a jump is a ceiling)`)
  }
  const sizes = (chapters.size ?? []).filter((r) => r.cost !== null && / x4$/.test(r.name)).sort((x, y) => x.cost - y.cost)
  if (sizes.length) verdicts.push(`cheapest brick for the same props: ${sizes[0].name.split(' ')[0]} at ${ms(sizes[0].cost)}; within 0.3 ms of it: ${sizes.slice(1).filter((r) => r.cost - sizes[0].cost < 0.3).map((r) => r.name.split(' ')[0]).join(', ') || 'none'}`)
  const one = find('textures', 'one array')
  if (one) verdicts.push(`texture sets against one array: ${chapters.textures.filter((r) => r !== one).map((r) => `${r.name} ${r.cost - one.cost >= 0 ? '+' : ''}${(r.cost - one.cost).toFixed(2)}`).join(', ')} ms`)
  return { chapters, noise, fits, verdicts }
}

const pad = (v, n) => String(v ?? '-').padStart(n)
const num = (v, d = 2) => (v === null || v === undefined ? '-' : v.toFixed(d))

/** The tables as text lines. */
export function tables({ chapters, noise, fits, verdicts }) {
  const out = ['WHAT IT SAYS', ...verdicts.map((v) => `  ${v}`), `  baseline wobble ${num(noise)} ms`]
  if (fits.bricks) out.push(`  bricks cost about ${num(fits.bricks.fixed)} ms + ${num(fits.bricks.perMillionTris)} a million triangles (padding included) + ${num(fits.bricks.perThousandBricks, 3)} a thousand bricks`)
  if (fits.merged) out.push(`  merged costs about ${num(fits.merged.fixed)} ms + ${num(fits.merged.perMillionTris)} a million triangles`)
  for (const [id, rows] of Object.entries(chapters)) {
    out.push('', `${id.toUpperCase().padEnd(33)}   cost spread  frame   p95    max  render    js  gpu  calls     tris  bricks    MB  build  first`)
    for (const r of rows) out.push(`${r.name.padEnd(33)} ${pad(num(r.cost), 6)} ${pad(num(r.spread), 6)} ${pad(num(r.ms), 6)} ${pad(num(r.p95, 1), 5)} ${pad(num(r.max, 1), 6)} ${pad(num(r.render), 7)} ${pad(num(r.js), 5)} ${pad(num(r.gpu, 1), 4)} ${pad(r.calls, 6)} ${pad(r.stats?.tris, 8)} ${pad(r.stats?.instances, 7)} ${pad(r.stats ? num((r.stats.bytes + r.stats.tableBytes + r.stats.textureBytes) / 1e6, 1) : '-', 5)} ${pad(num(r.build, 0), 6)} ${pad(num(r.firstRender, 0), 6)}`)
  }
  out.push('', 'ms throughout. cost: frame over the empty baseline, with the ballast on. render: script time in the draw over the baseline. calls: both eyes.')
  return out
}
