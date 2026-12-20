// Bake the v4 island: node scripts/bake-terrain-v4.mjs [seed]. Writes public/world-v4/ (src/v4/bake.js has the files).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { generate } from '../src/v4/generate.js'
import { BAKE_DIR, packIsland } from '../src/v4/bake.js'

const dir = `public/${BAKE_DIR}`
const seed = process.argv[2] === undefined ? JSON.parse(readFileSync(`${dir}/plan.json`, 'utf8')).seed : Number(process.argv[2])
if (!Number.isInteger(seed)) throw new Error(`bake-terrain-v4: ${process.argv[2]} is not a whole number`)
const files = await packIsland(generate({ seed, log: (s) => console.log(`  ${s}`) }))
mkdirSync(dir, { recursive: true })
for (const [name, bytes] of Object.entries(files)) {
  writeFileSync(`${dir}/${name}`, bytes)
  console.log(`${name} ${(bytes.length / 1e6).toFixed(2)} MB`)
}
