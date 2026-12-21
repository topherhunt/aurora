/**
 * Build animation clips for a rigged creature.
 *
 *   node tools/creatures/anim/build.mjs <id> [clip ...] [--sheet] [--view side]
 *
 * Clips are JSON specs in ./clips/<plan>, `plan` being the body plan the rig map
 * names -- `quadruped`, `wyvern`. A fox and a two-legged dragon do not share a
 * walk: one lands four feet in a lateral sequence, the other alternates two and
 * counterweights with its tail, and a wyvern additionally flies. Each spec
 * becomes `anim-<name>.glb` in the creature's work dir, which is exactly what
 * the /gen-creature bench globs, so a rebuilt clip shows up in the dropdown with
 * no bench change.
 *
 * Every build prints its diagnostics. Those numbers, not the eye, are what say a
 * foot is planted -- see `diagnose()` in gait.mjs. `--sheet` additionally renders
 * a contact sheet per clip, which is for judging whether the result reads as an
 * animal rather than whether it is numerically sound.
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bakeClip } from './bake.mjs'
import { diagnose, solveClip } from './gait.mjs'
import { readRigMap, workDir } from './rig-map.mjs'
import { fitClip } from './fit.mjs'
import { poseClip } from './pose.mjs'
import { qConj, qMul, qNorm } from './skeleton.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../../..')
export const CLIPS = path.join(HERE, 'clips')

/** A rig map that does not say is a quadruped -- that is what every Tripo rig is. */
export const DEFAULT_PLAN = 'quadruped'
/** Clip families baked by their own tool (ship-crab.mjs): specs here, but not solved by this pipeline. */
export const SELF_BAKED = new Set(['crab'])
export const plans = () => fs.readdirSync(CLIPS, { withFileTypes: true }).filter((e) => e.isDirectory() && !SELF_BAKED.has(e.name)).map((e) => e.name)

function planDir(plan) {
  const dir = path.join(CLIPS, plan)
  if (!fs.existsSync(dir)) throw new Error(`no clip specs for body plan "${plan}" -- have ${plans().join(', ')}`)
  return dir
}

/** Every clip of `plan`, or with `id` only those it ships: a spec naming a `cast` belongs to those creatures alone. */
export const clipNames = (plan = DEFAULT_PLAN, id = null) => fs.readdirSync(planDir(plan))
  .filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''))
  .filter((name) => id === null || (readSpec(name, plan).cast ?? [id]).includes(id))

export function readSpec(name, plan = DEFAULT_PLAN) {
  const file = path.join(planDir(plan), `${name}.json`)
  if (!fs.existsSync(file)) throw new Error(`no ${plan} clip spec "${name}" -- have ${clipNames(plan).join(', ')}`)
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

/** The body plan whose clip library this creature is animated from. */
export const planOf = (map) => map.plan ?? DEFAULT_PLAN

/** The rig a clip is built against, same preference order as the Blender export. */
export function rigFile(id) {
  const dir = workDir(id)
  const found = ['rig-fixed.glb', 'rig.glb'].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f))
  if (!found) throw new Error(`no rig for "${id}" -- rig it first`)
  return found
}

/**
 * A clip spec, with this creature's own tuning laid over it.
 *
 * The library is shared, and a spec's numbers are relative so they mostly carry
 * across bodies -- but only mostly. `stride` scales by wheelbase, and the snow
 * hare's is 1.9x the fox's on shorter legs, so the trot that suits a fox reaches
 * past what a hare can straighten into. Retuning the shared spec would drag
 * every other creature along with it, so the fix belongs to the animal: the rig
 * map may carry `clipTweaks: { <clip>: { <key>: value } }`, laid over the top
 * level of the spec. Shallow on purpose -- a tweak that had to reach inside a
 * pose's keyframes is a spec of its own, not a tweak.
 */
export function tunedSpec(name, map) {
  const spec = readSpec(name, planOf(map))
  return { ...spec, ...((map.clipTweaks ?? {})[name] ?? {}) }
}

/** A gait spec places feet and solves IK; a pose spec interpolates hand-authored keyframes. Sitting has no footfall cycle, so it cannot come from a gait. One with a `fit` is then laid onto this creature's own body. */
const solve = (source, map, spec) => (spec.kind !== 'pose' ? solveClip : spec.fit ? fitClip : poseClip)(source, map, spec)

/**
 * `joins: { start, end, over }` names the clips this one is cut from and to: its first and last frames become the opening frame of each,
 * the difference easing away over `over` seconds. Baked puppets cannot crossfade, so a clip that skips this pops at the cut.
 */
export function joinClip(solved, source, map, { start, end, over = 0.3 }) {
  const last = solved.times.length - 1
  for (const [clip, at] of [[start, 0], [end, last]]) {
    if (!clip) continue
    const to = solve(source, map, tunedSpec(clip, map))
    const share = solved.times.map((t) => { const u = Math.max(0, 1 - Math.abs(t - solved.times[at]) / over); return u * u * (3 - 2 * u) })
    for (const [joint, q] of solved.tracks) {
      const target = to.tracks.get(joint)
      if (!target) throw new Error(`joins "${clip}", which does not move ${solved.skel.name(joint)}`)
      let turn = qMul(target.slice(0, 4), qConj(q.slice(at * 4, at * 4 + 4)))
      if (turn[3] < 0) turn = turn.map((v) => -v)
      share.forEach((s, i) => { if (s > 0) q.splice(i * 4, 4, ...qMul(qNorm([turn[0] * s, turn[1] * s, turn[2] * s, 1 - s + turn[3] * s]), q.slice(i * 4, i * 4 + 4))) })
    }
    const move = [0, 1, 2].map((k) => to.rootTranslations[k] - solved.rootTranslations[at * 3 + k])
    share.forEach((s, i) => { for (let k = 0; k < 3; k++) solved.rootTranslations[i * 3 + k] += move[k] * s })
  }
}

export function buildClip(id, name) {
  const map = readRigMap(id)
  const spec = tunedSpec(name, map)
  const source = rigFile(id)
  const solved = solve(source, map, spec)
  if (spec.joins) joinClip(solved, source, map, spec.joins)
  const out = path.join(workDir(id), `anim-${name}.glb`)
  const baked = bakeClip({
    source, out, name,
    times: solved.times,
    tracks: solved.tracks,
    root: solved.root,
    rootTranslations: solved.rootTranslations,
  })
  return { ...baked, stats: diagnose(solved), spec, map }
}

/** Render a contact sheet beside the clip, for judging it by eye. */
export function renderSheet(id, name, view = 'side', frames = 8) {
  const dir = workDir(id)
  const map = readRigMap(id)
  const out = path.join(dir, 'sheets', `${name}-${view}.png`)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const blender = process.env.BLENDER
    || (fs.existsSync('/Applications/Blender.app/Contents/MacOS/Blender')
      ? '/Applications/Blender.app/Contents/MacOS/Blender' : 'blender')
  execFileSync(blender, [
    '--background', '--factory-startup', '--python', path.join(HERE, 'sheet.py'), '--',
    '--in', path.join(dir, `anim-${name}.glb`),
    '--out', out,
    '--forward', String(map.frame.forward[0]), String(map.frame.forward[2]),
    '--ground', String(map.ground),
    '--frames', String(frames),
    '--view', view,
  ], { stdio: ['ignore', 'pipe', 'inherit'] })
  return out
}

const mm = (v) => `${(v * 1000).toFixed(1)}mm`

function main() {
  const args = process.argv.slice(2)
  const id = args.find((a) => !a.startsWith('--'))
  if (!id) throw new Error(`usage: build.mjs <id> [clip ...] [--sheet] -- body plans: ${plans().join(', ')}`)
  const view = args.includes('--view') ? args[args.indexOf('--view') + 1] : 'side'
  const wanted = args.filter((a) => !a.startsWith('--') && a !== id && a !== view)
  const plan = planOf(readRigMap(id))
  const names = wanted.length ? wanted : clipNames(plan, id)
  console.log(`${id}  body plan: ${plan}`)

  for (const name of names) {
    const { out, channels, duration, samples, stats } = buildClip(id, name)
    console.log(`${name.padEnd(8)} ${channels} channels, ${samples} samples, ${duration.toFixed(2)}s`
      + `  -> ${path.relative(ROOT, out)}`)
    console.log(`         slide ${mm(stats.stanceSlide)}  ik ${mm(stats.ikStance)}/${mm(stats.ikSwing)}`
      + `  float ${mm(stats.stanceFloat)}  sink ${mm(stats.penetration)}`
      + `  loop ${(stats.loopGap * 180 / Math.PI).toFixed(2)} deg  speed ${stats.speed.toFixed(2)} m/s`)
    if (args.includes('--sheet')) console.log(`         sheet ${path.relative(ROOT, renderSheet(id, name, view))}`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
