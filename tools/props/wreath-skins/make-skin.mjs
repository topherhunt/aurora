// One look from looks.json to its picture: the bare wreath seen from the front -> a PAID restyle -> tmp/wreath-skins/<look>.png and, for git, masters/<look>.webp. pack.mjs then wraps the masters onto the mesh.
//   node --env-file=.env tools/props/wreath-skins/make-skin.mjs <look> --budget=<usd> [--model=id]
// Every paid call is appended to spend.jsonl, and a run refuses to start once the ledger would pass --budget.
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { generateImage, requireImageModel } from '../../characters/openrouter.mjs'
import { composeGrid, lambert, rasterise, writePng } from '../../creatures/human-skins/lib.mjs'
import { HERE, SHEETS, readWreath, wreathView } from './lib.mjs'

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')))
const [name] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const cfg = JSON.parse(readFileSync(path.join(HERE, 'looks.json'), 'utf8'))
const look = cfg.looks[name]
if (!look) throw new Error(`no look "${name}" in looks.json`)
const model = requireImageModel(args.model ?? 'black-forest-labs/flux-3-1-image')
const budget = Number(args.budget)
if (!(budget > 0)) throw new Error('--budget=<usd> is required for a paid restyle')
const LEDGER = path.join(HERE, 'spend.jsonl')
const spent = existsSync(LEDGER) ? readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).reduce((s, l) => s + JSON.parse(l).cost, 0) : 0
if (spent + model.usd > budget) throw new Error(`wreath-skins spend $${spent.toFixed(3)} + one image ($${model.usd}) would pass the $${budget} budget`)

const PX = 1024
const masters = path.join(HERE, 'masters')
for (const dir of [SHEETS, masters]) mkdirSync(dir, { recursive: true })
const control = path.join(SHEETS, 'control.png')
const bare = rasterise(readWreath(), wreathView(PX), (a, b, c, l0, l1, l2, n) => [96, 128, 92].map((v) => v * (0.5 + 0.6 * lambert(n, [-0.35, 0.6, 1]))))
writePng(control, composeGrid([bare], 1, PX))
const { buffer, cost } = await generateImage({ prompt: cfg.head + look.deco + cfg.tail, model: model.id, aspectRatio: '1:1', resolution: '1K', referenceImages: [readFileSync(control)] })
appendFileSync(LEDGER, JSON.stringify({ at: new Date().toISOString(), look: name, model: model.id, cost }) + '\n')
const sheet = path.join(SHEETS, `${name}.png`)
writeFileSync(sheet, buffer)
execFileSync('magick', [sheet, '-resize', '512x512!', '-quality', '88', '-define', 'webp:method=6', path.join(masters, `${name}.webp`)])
console.log(`painted ${name} $${cost.toFixed(4)}; wreath-skins total $${(spent + cost).toFixed(3)}`)
