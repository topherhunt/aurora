// Builds the adaptive tier of each named TRELLIS creature: adaptive_lod.py in Blender, one at a time under a 4 GB
// RSS watchdog, into tools/creatures/work/<id>/adaptive/ (cur/tex/mesh/both.glb and metrics.json), at the triangle
// budget of its remesh level-1 tier. mesh.glb, the adaptive geometry under a plain unwrap, is installed as
// meshes/<stem>-adaptive.glb, which rigTier() then hands the rig script; the head atlas weights its texels at ship
// time. Design: design/43-remesh.md "Adaptive collapse and weighted texels".
//   node tools/mesh/adaptive/build.mjs <id ...> [-- extra adaptive_lod.py args]
import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { blenderBinary } from '../remesh.mjs'
import { readState, workDir } from '../../creatures/workspace.mjs'

const ROOT = path.resolve(import.meta.dirname, '../../..')
const LIMIT_KB = 4 * 1024 * 1024
const glbJson = (f) => {
  const b = fs.readFileSync(f)
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString())
}
const trisOf = (f) => {
  const j = glbJson(f)
  return Math.round(j.meshes.flatMap((m) => m.primitives).reduce((s, p) => s + j.accessors[p.indices].count / 3, 0))
}

function assetOf(id) {
  const dir = workDir(id)
  const state = readState(id)
  const picked = (state.meshes ?? []).find((m) => m.file === state.pickedMesh)
  if (!picked?.lods?.some((l) => l.kind === 'remesh' && l.level === 1)) throw new Error(`${id}: its pick has no sealed remesh tier, so no dense TRELLIS source to collapse`)
  const stem = state.pickedMesh.replace(/\.glb$/, '')
  const current = path.join(dir, 'meshes', `${stem}-lod1.glb`)
  const rig = path.join(dir, 'rig-fixed.glb')
  // The rig scripts turn the tier by YAW_DEGREES (if any) before binding; the head and seam fields are turned back by it.
  const script = path.join(ROOT, 'tools/creatures', `rig-${id}.mjs`)
  const yaw = fs.existsSync(script) ? Number(fs.readFileSync(script, 'utf8').match(/^const YAW_DEGREES = (-?[\d.]+)$/m)?.[1] ?? 0) : 0
  const head = fs.existsSync(rig) && glbJson(rig).nodes.some((n) => n.name === 'Head')
  return {
    id, dense: path.join(dir, 'meshes', state.pickedMesh), current, tris: trisOf(current), out: path.join(dir, 'adaptive'), install: path.join(dir, 'meshes', `${stem}-adaptive.glb`),
    ...(head ? { rig, yaw } : {}),
  }
}

// By full path: a bare 'ps' spends a process id on every PATH folder it misses.
function rssKb(pid) {
  try {
    return Number(execFileSync('/bin/ps', ['-o', 'rss=', '-p', String(pid)]).toString().trim()) || 0
  } catch {
    return 0
  }
}

function runOne(a, extra) {
  fs.mkdirSync(a.out, { recursive: true })
  const args = ['--background', '--factory-startup', '--python-exit-code', '1', '--python', path.join(import.meta.dirname, 'adaptive_lod.py'), '--',
    '--dense', a.dense, '--current', a.current, '--tris', String(a.tris), '--out', a.out, '--uv-k', '2',
    ...(a.rig ? ['--rig', a.rig, '--head-bone', 'Head', '--rig-yaw', String(a.yaw)] : []), ...extra]
  return new Promise((resolve, reject) => {
    const t0 = Date.now()
    const child = spawn(blenderBinary(), args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let peak = 0, killed = false, tail = ''
    const watch = setInterval(() => {
      const kb = rssKb(child.pid)
      peak = Math.max(peak, kb)
      if (kb > LIMIT_KB && !killed) {
        killed = true
        child.kill('SIGKILL')
      }
    }, 1000)
    child.stdout.on('data', (d) => {
      for (const line of d.toString().split('\n')) if (line.startsWith('pilot: ')) console.log(`${a.id} ${line.slice(7)}`)
      tail = (tail + d).slice(-4000)
    })
    child.stderr.on('data', (d) => { tail = (tail + d).slice(-4000) })
    child.on('close', (code) => {
      clearInterval(watch)
      const summary = `${a.id}: exit ${code}, peak ${(peak / 1048576).toFixed(2)} GB, ${((Date.now() - t0) / 1000).toFixed(0)} s`
      if (killed) return reject(new Error(`${summary} -- killed over the 4 GB limit`))
      // adaptive_lod.py leaves by os._exit(0) once everything is written, so a missing mesh.glb is a failure too.
      if (code !== 0 || !fs.existsSync(path.join(a.out, 'mesh.glb'))) return reject(new Error(`${summary}\n${tail}`))
      console.log(summary)
      resolve()
    })
  })
}

const sep = process.argv.indexOf('--')
const ids = process.argv.slice(2, sep < 0 ? undefined : sep)
const extra = sep < 0 ? [] : process.argv.slice(sep + 1)
if (!ids.length) throw new Error('usage: node tools/mesh/adaptive/build.mjs <id ...> [-- adaptive_lod.py args]')
for (const a of ids.map(assetOf)) {
  fs.rmSync(path.join(a.out, 'mesh.glb'), { force: true })
  await runOne(a, extra)
  fs.copyFileSync(path.join(a.out, 'mesh.glb'), a.install)
  console.log(`${a.id}: installed ${path.relative(ROOT, a.install)} -- rerun rig-${a.id}.mjs, its clips and its ship script`)
}
