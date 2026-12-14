// Dev-server plugin: GET /__creature-index lists every base model in public/creatures/*.glb
// (LOD rungs `*-lodN.glb` are skipped) with its clip names and body-plan kind.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const LOD_RUNG = /-lod\d+\.glb$/

// Header is 12 bytes, then the JSON chunk: length at byte 12, type at 16, data from 20.
function readGlbJson(file) {
  const b = readFileSync(file)
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a GLB`)
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'))
}

// The kind is the single key of the scene extras (biped, wyvern, quadruped...), or null for a model with none.
export function creatureIndex(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.glb') && !LOD_RUNG.test(f))
    .sort()
    .map((f) => {
      const id = f.slice(0, -4)
      const json = readGlbJson(resolve(dir, f))
      const kinds = Object.keys(json.scenes[0].extras ?? {})
      return {
        id,
        url: `creatures/${f}`,
        clips: (json.animations ?? []).map((a) => a.name),
        kind: kinds[0] ?? null,
        puppet: existsSync(resolve(dir, `${id}-anim.bin`)),
      }
    })
}

export function creatureIndexPlugin() {
  return {
    name: 'aurora:creature-index',
    apply: 'serve',
    configureServer(server) {
      const dir = resolve(server.config.root, 'public/creatures')
      server.middlewares.use('/__creature-index', (_req, res) => {
        res.setHeader('content-type', 'application/json')
        try {
          res.end(JSON.stringify(creatureIndex(dir)))
        } catch (e) {
          res.statusCode = 500
          res.end(JSON.stringify({ error: String(e.message) }))
        }
      })
    },
  }
}
