// One look from looks.json to a master: the body's mannequin sheet -> a PAID restyle -> back-projected onto the body's UV square.
//   node --env-file=.env tools/creatures/human-skins/make-skin.mjs <look> --budget=<usd> [--model=id] [--reuse]
// Writes masters/<body>--<look>.webp (512 px) and keeps the restyled sheet at tmp/human-skins/<look>.png; --reuse projects that sheet
// again without paying. Every paid call is appended to spend.jsonl, and a run refuses to start once the ledger would pass --budget.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { generateImage, requireImageModel } from '../../characters/openrouter.mjs'
import { HERE, MASTER_PX, ROOT, composeGrid, controlViews, masterFile, readRgba, writePng } from './lib.mjs'
import { projectSheet } from './project.mjs'

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return i < 0 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)] }))
const [name] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const cfg = JSON.parse(readFileSync(path.join(HERE, 'looks.json'), 'utf8'))
const look = cfg.looks[name]
if (!look) throw new Error(`no look "${name}" in looks.json`)
const SHEETS = path.join(ROOT, 'tmp/human-skins')
mkdirSync(SHEETS, { recursive: true })

const sheet = path.join(SHEETS, `${name}.png`)
if (!(args.reuse && existsSync(sheet))) {
  const model = requireImageModel(args.model ?? 'google/gemini-3.1-flash-image')
  const budget = Number(args.budget)
  if (!(budget > 0)) throw new Error('--budget=<usd> is required for a paid restyle')
  const LEDGER = path.join(HERE, 'spend.jsonl')
  const spent = existsSync(LEDGER) ? readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).reduce((s, l) => s + JSON.parse(l).cost, 0) : 0
  if (spent + model.usd > budget) throw new Error(`human-skins spend $${spent.toFixed(3)} + one image ($${model.usd}) would pass the $${budget} budget`)
  const control = path.join(SHEETS, `${look.body}-control.png`)
  if (!existsSync(control)) writePng(control, composeGrid(controlViews(look.body), 2, MASTER_PX))
  const prompt = cfg.head.replace('{who}', look.who) + look.clothes + cfg.tail
  const { buffer, cost } = await generateImage({ prompt, model: model.id, aspectRatio: '1:1', resolution: '1K', referenceImages: [readFileSync(control)] })
  appendFileSync(LEDGER, JSON.stringify({ at: new Date().toISOString(), look: name, model: model.id, cost }) + '\n')
  writeFileSync(sheet, buffer)
  console.log(`restyled ${name} $${cost.toFixed(4)}; human-skins total $${(spent + cost).toFixed(3)}`)
}
const { image, stats } = projectSheet(look.body, readRgba(sheet))
const png = path.join(SHEETS, `${name}-master.png`)
writePng(png, image)
execFileSync('magick', [png, '-quality', '88', '-define', 'webp:method=6', masterFile(look.body, name)])
console.log(`wrote ${path.relative(ROOT, masterFile(look.body, name))}`, JSON.stringify(stats))
