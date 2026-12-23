/**
 * One item of items.json (a prompt, its longest side in metres, a triangle budget, a map size) from words to the model the
 * game loads, public/gen-props/items/<id>.glb. Everything runs in this repo; design/43-remesh.md "Static meshes".
 *
 *   node --env-file=.env tools/props/gen/make.mjs image <id ...>                    (paid, about $0.07 each) a new candidate, picked if it is the first
 *   node --env-file=.env tools/props/gen/make.mjs mesh <id ...> [--resume taskId]   (paid, $0.01-0.13 each) the picked image, meshed densely
 *   node tools/props/gen/make.mjs build <id ...> [--cloud]                          the picked mesh, collapsed and textured in Blender into work/<id>/built/
 *   node tools/props/gen/make.mjs ship <id ...>                                     that build, copied into public/
 *
 * Look at the picture before meshing it, and at the build before shipping it. More than one build goes to Modal (--cloud).
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateImage } from '../../characters/openrouter.mjs'
import { blenderBinary } from '../../mesh/remesh.mjs'
import { batchOf } from '../../models/batch.mjs'
import { pickCandidate, readState, runTrellis, saveCandidate, workDir } from './workspace.mjs'

const ROOT = path.resolve(import.meta.dirname, '../../..')
const ROSTER = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'items.json'), 'utf8'))
const rel = (f) => path.relative(ROOT, f)

async function image({ id, prompt, style = ROSTER.style }) {
  const full = `${prompt} ${style}`
  const { buffer, cost } = await generateImage({ prompt: full, model: ROSTER.model, aspectRatio: '1:1' })
  const file = saveCandidate(id, buffer, cost, { prompt: full, aspectRatio: '1:1', model: ROSTER.model })
  const first = readState(id).picked === null
  if (first) pickCandidate(id, file)
  console.log(`${id}: candidates/${file}  $${cost.toFixed(3)}${first ? '  (picked)' : ''}`)
}

async function mesh({ id }, resume) {
  const r = await runTrellis(id, { resume })
  console.log(`${id}: ${r.path}  $${r.usd}${r.autoPicked ? '  (picked)' : ''}`)
}

/** still.py's arguments for one item, its files under `root`. */
function blenderArgs({ id, longestM, tris, px }, root) {
  const { pickedMesh } = readState(id)
  if (!pickedMesh) throw new Error(`${id}: no picked mesh -- run make.mjs mesh first`)
  const at = (f) => path.join(root, rel(f))
  return ['--background', '--factory-startup', '--python-exit-code', '1', '--python', path.join(root, 'tools/mesh/adaptive/still.py'), '--',
    '--dense', at(path.join(workDir(id), 'meshes', pickedMesh)), '--longest', String(longestM), '--tris', String(tris), '--px', String(px), '--any-way-up', '--out', at(builtDir(id))]
}
const builtDir = (id) => path.join(workDir(id), 'built')

function build(items, cloud) {
  for (const { id } of items) {
    fs.rmSync(builtDir(id), { recursive: true, force: true })
    fs.mkdirSync(builtDir(id), { recursive: true })
  }
  if (cloud) {
    const scripts = ['tools/mesh', 'tools/mesh/adaptive'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.py')).map((f) => `${d}/${f}`))
    const jobs = items.map((item) => ({ id: item.id, on: 'blender', out: rel(builtDir(item.id)), cmds: [['blender', '--threads', '8', ...blenderArgs(item, '/repo')]],
      files: [...scripts, rel(path.join(workDir(item.id), 'meshes', readState(item.id).pickedMesh))] }))
    const list = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'make-')), 'jobs.json')
    fs.writeFileSync(list, JSON.stringify(jobs))
    const run = spawnSync('modal', ['run', 'tools/cloud/run.py', '--jobs', list], { cwd: ROOT, stdio: 'inherit' })
    fs.rmSync(path.dirname(list), { recursive: true })
    if (run.error) throw run.error
  } else {
    for (const item of items) {
      const run = spawnSync(blenderBinary(), blenderArgs(item, ROOT), { encoding: 'utf8', maxBuffer: 64 << 20 })
      if (run.error) throw run.error
      if (run.status !== 0) throw new Error(`${item.id}: Blender exited ${run.status}\n${run.stdout.slice(-2000)}\n${run.stderr.slice(-2000)}`)
    }
  }
  for (const { id } of items) {
    if (!fs.existsSync(path.join(builtDir(id), 'mesh.glb'))) throw new Error(`${id}: the build wrote no mesh.glb`)
    const { mesh: m, textures: { mesh: t }, seconds } = JSON.parse(fs.readFileSync(path.join(builtDir(id), 'metrics.json'), 'utf8'))
    console.log(`${id}: ${m.tris} tris, surface error ${m.distance.mean}%, ${t.px} px map, colour error ${t.rms}, ${seconds} s -> ${rel(builtDir(id))}/mesh.glb`)
  }
}

function ship({ id }) {
  const out = path.join(ROOT, 'public/gen-props/items', `${id}.glb`)
  fs.copyFileSync(path.join(builtDir(id), 'mesh.glb'), out)
  console.log(`${id}: ${rel(out)} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`)
  if (!batchOf().has(id)) console.log(`${id} is in no review batch: node tools/models/batch.mjs --latest ${id}`)
}

const [step, ...rest] = process.argv.slice(2)
const cloudAt = rest.indexOf('--cloud'), cloud = cloudAt >= 0 && rest.splice(cloudAt, 1).length > 0
const resumeAt = rest.indexOf('--resume'), resume = resumeAt < 0 ? null : rest.splice(resumeAt, 2)[1]
if (!['image', 'mesh', 'build', 'ship'].includes(step) || !rest.length) throw new Error('usage: make.mjs image|mesh|build|ship <id ...> [--cloud] [--resume taskId]')
if (resumeAt >= 0 && (step !== 'mesh' || !resume || rest.length !== 1)) throw new Error('--resume takes a task id, for the mesh step of one item')
const items = rest.map((id) => ROSTER.items.find((i) => i.id === id) ?? (() => { throw new Error(`${id} is not in tools/props/gen/items.json`) })())
if (step === 'build') build(items, cloud)
else if (step === 'ship') items.forEach(ship)
else await Promise.all(items.map((item) => (step === 'image' ? image(item) : mesh(item, resume))))
