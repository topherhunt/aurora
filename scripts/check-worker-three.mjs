// Every worker the game starts, run against the throwing three-instance.js a build gives it (vite.config.js noThreeInWorkers). Dev and
// the other gates hand workers the real three, so a render module pulled into a worker's imports passes them all and only dies deployed.
// A worker whose imports touch three at all also needs a real job here: only a run proves its code paths stay off the stub.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { registerHooks } from 'node:module'

const STUB = "export default new Proxy({}, { get(_, k) { throw new Error(`THREE.${String(k)} in a worker bundle, where three-instance.js is a stub`) } })"
registerHooks({
  resolve: (spec, ctx, next) => (/(^|\/)three-instance\.js$/.test(spec) ? { url: `data:text/javascript,${encodeURIComponent(STUB)}`, shortCircuit: true } : next(spec, ctx)),
})

let failures = 0
function check(ok, label, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`)
}

const posts = []
globalThis.self = globalThis
globalThis.postMessage = (m) => posts.push(m)

const stub = await import('../src/three-instance.js')
let threw = false
try { void stub.default.Color } catch { threw = true }
check(threw, 'three is the throwing stub in this run')

const jsFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? jsFiles(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : []))
const workers = jsFiles('src').flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/new Worker\(\s*new URL\('([^']+)'/g)].map((m) => new URL(m[1], pathToFileURL(join(process.cwd(), f))).href))
check(workers.length >= 8, 'found the workers the game starts', `${workers.length}`)

const castleWorker = pathToFileURL(join(process.cwd(), 'src/v2/castles/worker.js')).href
for (const url of workers) {
  const name = url.slice(url.indexOf('/src/') + 1)
  let error = null
  try { await import(url) } catch (e) { error = e }
  check(error === null, `${name} loads`, error ? error.message : '')
  if (url === castleWorker && error === null) {
    const job = self.onmessage
    for (const seed of [3, 7, 42]) {
      posts.length = 0
      job({ data: { id: 1, seed } })
      const reply = posts[0]
      check(reply !== undefined && reply.error === undefined && reply.interior.position.length > 0, `the castle worker builds seed ${seed}`, reply?.error?.split('\n')[0] ?? '')
    }
  }
}

console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL CHECKS PASSED')
if (failures) process.exit(1)
