// Saves what a build is made of on top of its commit, so a headset trace's world can be built again on this Mac
// (tmp/predict): the uncommitted diff and the untracked files, in tmp/builds/<id>/. Prints the id, which deploy.sh
// builds in as VITE_BUILD_ID and every trace carries as context.build. A clean tree's id is its commit and saves nothing.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const root = join(import.meta.dirname, '..')
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 1 << 30 })
const commit = git('rev-parse', '--short', 'HEAD').toString().trim()
const diff = git('diff', '--binary', 'HEAD')
const untracked = git('ls-files', '--others', '--exclude-standard', '-z').toString().split('\0').filter((f) => f && lstatSync(join(root, f)).isFile())

if (diff.length === 0 && untracked.length === 0) console.log(commit)
else {
  const hash = createHash('sha256').update(diff)
  for (const f of untracked) hash.update(f).update(readFileSync(join(root, f)))
  const id = `${commit}-${hash.digest('hex').slice(0, 8)}`
  const dir = join(root, 'tmp/builds', id)
  if (!existsSync(join(dir, 'tracked.diff'))) {
    for (const f of untracked) {
      const to = join(dir, 'untracked', f)
      mkdirSync(dirname(to), { recursive: true })
      copyFileSync(join(root, f), to)
    }
    mkdirSync(dir, { recursive: true })
    // Last, so a save cut short is not taken for a whole one.
    writeFileSync(join(dir, 'tracked.diff'), diff)
  }
  console.log(id)
}
