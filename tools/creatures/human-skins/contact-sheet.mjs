// Each skin drawn on its body from the front, back and both sides, one row a skin, labelled.
//   node tools/creatures/human-skins/contact-sheet.mjs <out.png> <body>:<skin.webp>[:label] ...
import { execFileSync } from 'node:child_process'
import { composeGrid, lambert, makeView, rasterise, readBody, readRgba, sample, uvAt, writePng } from './lib.mjs'

const [out, ...specs] = process.argv.slice(2)
if (!out || !specs.length) throw new Error('usage: contact-sheet.mjs <out.png> <body>:<skin.webp>[:label] ...')
const CELL = 300, ANGLES = [0, Math.PI, Math.PI / 2, -Math.PI / 2]
const cells = []
const bodies = new Map()
for (const spec of specs) {
  const [id, file] = spec.split(':')
  if (!bodies.has(id)) bodies.set(id, readBody(id))
  const t = bodies.get(id)
  const skin = readRgba(file)
  for (const az of ANGLES) {
    const view = makeView(az, CELL, CELL, { halfH: 0.54 })
    cells.push(rasterise(t, view, (a, b, c, l0, l1, l2, n) => {
      const [u, v] = uvAt(t, a, b, c, l0, l1, l2, skin)
      const col = sample(skin, u, v)
      const k = 0.78 + 0.22 * lambert(n, [-view.dir[0] - 0.35 * view.right[0], 0.6, -view.dir[2] - 0.35 * view.right[2]])
      return [col[0] * k, col[1] * k, col[2] * k]
    }))
  }
}
writePng(out, composeGrid(cells, ANGLES.length, CELL))
const labels = specs.map((s) => s.split(':')[2] ?? s.split(':')[1].split('/').pop().replace(/\.webp$/, ''))
execFileSync('magick', [out, '-font', '/System/Library/Fonts/Helvetica.ttc', '-fill', 'black', '-pointsize', '15', ...labels.flatMap((l, i) => ['-annotate', `+6+${i * CELL + 16}`, l]), out])
console.log('wrote', out)
