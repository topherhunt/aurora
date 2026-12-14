/**
 * Mesh a creature's picked candidate image with TRELLIS.2 on Runware (paid, about $0.01-0.13 a mesh), filed as
 * work/<id>/meshes/<n>.glb. Then the sealed remesh and the adaptive tier: design/27 "New meshes come from TRELLIS.2".
 *
 *   node --env-file=.env tools/creatures/trellis.mjs <id> [--resume <taskId>]
 */

import { runTrellis } from './workspace.mjs'

const args = process.argv.slice(2)
const at = args.indexOf('--resume')
const resume = at < 0 ? null : args.splice(at, 2)[1]
const [id] = args
if (!id) throw new Error('usage: trellis.mjs <id> [--resume <taskId>]')
const r = await runTrellis(id, {}, { resume })
console.log(`${r.path}  $${r.usd}${r.autoPicked ? '  (picked)' : '  (not picked: pick it on the bench or with pickMesh)'}`)
