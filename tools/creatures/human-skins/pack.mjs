// Packs each body's masters into its runtime strip, public/creatures/skins/<body>.webp: 256 px wide, one 256 px layer per trade it wears,
// in TRADES.wear order (layer n-1 at row n-1, as render/skins.js reads a strip), alpha opaque.
//   node tools/creatures/human-skins/pack.mjs
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { TRADES } from '../../../src/v2/layers/trades.js'
import { CREATURES_DIR, TILE_PX, masterFile } from './lib.mjs'

const dir = path.join(CREATURES_DIR, 'skins')
mkdirSync(dir, { recursive: true })
for (const [body, trades] of Object.entries(TRADES.wear)) {
  const masters = trades.map((t) => masterFile(body, t))
  const missing = masters.filter((f) => !existsSync(f))
  if (missing.length) throw new Error(`${body}: no master for ${missing.map((f) => path.basename(f)).join(', ')} -- make-skin.mjs makes one`)
  const out = path.join(dir, `${body}.webp`)
  execFileSync('magick', [...masters.flatMap((f) => ['(', f, '-filter', 'Lanczos', '-resize', `${TILE_PX}x${TILE_PX}!`, ')']), '-append', '-alpha', 'off', '-quality', '86', '-define', 'webp:method=6', out])
  console.log(`wrote ${path.relative(process.cwd(), out)}: ${trades.length} layers, ${(statSync(out).size / 1024).toFixed(0)} KB`)
}
