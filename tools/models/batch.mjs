// The review batches of tools/models/batches.json: each model belongs to the one batch it was first handed to Topher in, so models.html can
// show him only the newest. Tag new models when they ship (scripts/check-models.mjs fails on an untagged one):
//   node tools/models/batch.mjs [--latest] [--note "what this batch is"] <id ...>
// starts the next batch, or with --latest adds to the newest one.
import fs from 'node:fs'
import path from 'node:path'

const FILE = path.resolve(import.meta.dirname, 'batches.json')

/** The batches in order, `{ n, date, note, ids }`, numbered from 1. */
export function readBatches() {
  const { batches } = JSON.parse(fs.readFileSync(FILE, 'utf8'))
  batches.forEach((b, i) => { if (b.n !== i + 1) throw new Error(`batches.json: batch ${i + 1} is numbered ${b.n}`) })
  return batches
}

/** id -> batch number. Throws on an id in two batches. */
export function batchOf() {
  const out = new Map()
  for (const b of readBatches()) for (const id of b.ids) {
    if (out.has(id)) throw new Error(`batches.json: ${id} is in batch ${out.get(id)} and batch ${b.n}`)
    out.set(id, b.n)
  }
  return out
}

// One batch a line, so a new batch is a one-line diff.
export const writeBatches = (batches) => fs.writeFileSync(FILE, `{\n  "batches": [\n${batches.map((b) => '    ' + JSON.stringify(b)).join(',\n')}\n  ]\n}\n`)

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2)
  const latest = args.includes('--latest')
  const noteAt = args.indexOf('--note')
  const note = noteAt < 0 ? null : args[noteAt + 1]
  const ids = args.filter((a, i) => !a.startsWith('--') && i !== noteAt + 1)
  if (!ids.length) throw new Error('batch.mjs: name the ids to tag')
  const known = batchOf()
  const tagged = ids.filter((id) => known.has(id))
  if (tagged.length) throw new Error(`batch.mjs: already tagged: ${tagged.map((id) => `${id} (batch ${known.get(id)})`).join(', ')}`)
  const batches = readBatches()
  if (latest) {
    batches.at(-1).ids.push(...ids)
    batches.at(-1).ids.sort()
  } else {
    if (!note) throw new Error('batch.mjs: a new batch needs --note "what it is"')
    batches.push({ n: batches.length + 1, date: new Date().toISOString().slice(0, 10), note, ids: [...ids].sort() })
  }
  writeBatches(batches)
  console.log(`batch ${batches.at(-1).n}: ${batches.at(-1).ids.length} models`)
}
