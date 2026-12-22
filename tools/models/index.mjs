// The model viewer's index (models.html): every shipped model file -- public/creatures, public/gen-props and its items, and the unused
// public/props library -- plus each creature previewed before it ships (PREVIEW), with what the page needs to list, filter and open it. A model's grid still is drawn once by the page and kept in
// tmp/model-thumbs/, named by a key of the files it reads, so a re-ship draws it again.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { batchOf, readBatches } from './batch.mjs'
import { CREATURES } from '../creatures/creature-roster.mjs'
import { TRADES } from '../../src/v2/layers/trades.js'

const WREATHS = JSON.parse(fs.readFileSync(new URL('../props/wreath-skins/looks.json', import.meta.url), 'utf8')).looks

export const THUMBS = 'tmp/model-thumbs'
// Raise it when models-main.js draws its stills differently: every key changes, so every still is drawn again.
const THUMB_REV = 2
const RUNG = /-lod(\d+)\.glb$/
// The townsfolk (tools/characters/characters.json).
const NPCS = new Set(JSON.parse(fs.readFileSync(new URL('../characters/characters.json', import.meta.url), 'utf8')).characters.map((c) => c.id))

// The far card each model's layer bakes: striders.js, frogs.js and bone-drakes.js 'heading'; crabs.js and spiders.js a
// top-down 'top'; carrots.js and the skull of bones.js 'spun'; deadwood.js's log, bones.js's skeleton and
// rowboats.js 'axial'; entrances.js 'fixed'. A model a layer starts baking a card for joins this table.
const CARDS = {
  'frost-strider': 'heading', bogpip: 'heading', 'bone-drake': 'heading',
  'shore-crab': 'top', 'birch-spider': 'top',
  carrot: 'spun', 'stump-rotting': 'spun', 'skull-elk': 'spun',
  'log-fallen': 'axial', 'skeleton-deer': 'axial', 'rowboat-viking': 'axial',
  'cave-mouth': 'fixed',
}
// Models whose GLB clips the game never plays, and what moves them instead.
const CLIPS_UNPLAYED = { 'birch-spider': 'spiders.js swings its legs in the vertex shader (bakeLegs) and never plays these clips.' }
// Where a model's generation work dir lives: its `state.json` names the picked mesh, kept in `meshes/` as generated (before any remesh).
const WORK = { creatures: 'tools/creatures/work', 'gen-props': 'tools/props/gen/work', items: 'tools/props/gen/work' }
// A creature not shipped yet shows from its work dir: `preview/lod<N>.glb`, a tier a file, facing +X. Once public/creatures has it, that is what shows.
const PREVIEW = /^lod(\d+)\.glb$/
const GEN_PROP_KIND = { 'house-leafkin': 'building', 'bridge-stone': 'building', carrot: 'flora' }
const LIBRARY_FLORA = /tree|gen_|bush|grass|fern|horsetail/

const titleCase = (id) => id.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase())
// A person shown in a trade its mesh is squashed for: not a model file of its own, so it rides its mesh's batch.
const CHILD = 'child-villager-2'

/** A GLB's JSON chunk. */
function glbJson(file) {
  const fd = fs.openSync(file, 'r')
  try {
    const head = Buffer.alloc(20)
    fs.readSync(fd, head, 0, 20, 0)
    if (head.toString('latin1', 0, 4) !== 'glTF') throw new Error(`models: ${file} is not a GLB`)
    const json = Buffer.alloc(head.readUInt32LE(12))
    fs.readSync(fd, json, 0, json.length, 20)
    return JSON.parse(json.toString('utf8'))
  } finally { fs.closeSync(fd) }
}

/** The clip names of a baked `<id>-anim.bin`: a length, then a JSON header. */
function bakedClips(file) {
  const b = fs.readFileSync(file)
  return JSON.parse(b.toString('utf8', 4, 4 + b.readUInt32LE(0))).clips.map((c) => c.name)
}

/** Keep `webp`, the page's still of `id` under `key`, in place of any older one. */
export function saveThumb(root, id, key, webp) {
  if (!/^[a-z0-9_-]+$/.test(id) || !/^[0-9a-f]{12}$/.test(key)) throw new Error(`models: bad thumb name ${id}@${key}`)
  const dir = path.join(root, THUMBS)
  fs.mkdirSync(dir, { recursive: true })
  for (const n of fs.readdirSync(dir)) if (n.startsWith(`${id}@`)) fs.rmSync(path.join(dir, n))
  fs.writeFileSync(path.join(dir, `${id}@${key}.webp`), webp)
}

/** The picked generated GLB of model `id` in `set`, as a path under `root`, or null when it has no work dir or picked GLB here. */
function origFile(root, set, id) {
  if (!WORK[set]) return null
  const state = path.join(root, WORK[set], id, 'state.json')
  if (!fs.existsSync(state)) return null
  const pick = JSON.parse(fs.readFileSync(state, 'utf8')).pickedMesh
  if (!pick?.endsWith('.glb')) return null
  const file = path.join(WORK[set], id, 'meshes', pick)
  if (!fs.existsSync(path.join(root, file))) throw new Error(`models: ${id}'s state.json picks ${file}, which is not on disk`)
  return file
}

/**
 * Every model as { id, kind, name, set, plan, glb, rungs, clips, baked, clipsNote, orig, unused, layers, card, marionette, batch, thumb, thumbKey, bytes }.
 * `rungs` are the `<id>-lodN.glb` files beside it as [{ n, glb }]; `baked` is the URL of the `<id>-anim.bin` its clips live in, drawn by its
 * layer's shader (src/model-baked.js), or null; `layers` maps a mesh name to the texture the game draws it with in place of the GLB's stub, null for one coloured by its vertices (the props library);
 * `card` the far card the game bakes of it (CARDS); `marionette` the bytes of its baked marionette (tools/marionettes/), or null; `clipsNote` CLIPS_UNPLAYED's; `orig` the URL of its generated mesh as picked (origFile).
 * A people mesh has `skins`, the trades it wears (TRADES.wear), and the wreath its looks (tools/props/wreath-skins/looks.json), each `{ name }` in the order of `strip`, the file they are in. The child, `of` the mesh it
 * is drawn on, wears `skin` (its 0-based layer) and is drawn at `scale` [x, y, z], its stature over the mesh's and its squash.
 */
export function modelIndex(root) {
  const out = []
  const scan = (dir, set, kindOf, extra = () => ({})) => {
    const served = dir.replace(/^public/, '')
    for (const f of fs.readdirSync(path.join(root, dir)).filter((n) => n.endsWith('.glb') && !RUNG.test(n)).sort()) {
      const id = f.slice(0, -4)
      const rungs = fs.readdirSync(path.join(root, dir))
        .map((n) => n.match(new RegExp(`^${id}-lod(\\d+)\\.glb$`)))
        .filter(Boolean)
        .map((m) => ({ n: Number(m[1]), glb: `${served}/${m[0]}` }))
        .sort((a, b) => a.n - b.n)
      const json = glbJson(path.join(root, dir, f))
      const bin = path.join(root, dir, `${id}-anim.bin`), baked = fs.existsSync(bin)
      const far = path.join(root, dir, 'marionettes', `${id}.bin`)
      out.push({
        id, set, file: `${dir}/${f}`, glb: `${served}/${f}`, rungs,
        clips: (baked ? bakedClips(bin) : (json.animations ?? []).map((a) => a.name)).sort((x, y) => (y === 'idle') - (x === 'idle')),
        plan: Object.keys(json.scenes[0].extras ?? {})[0] ?? null,
        baked: baked ? `${served}/${id}-anim.bin` : null,
        clipsNote: CLIPS_UNPLAYED[id] ?? null,
        orig: origFile(root, set, id) && `/__models/orig/${set}/${id}.glb`,
        unused: false, layers: null, card: CARDS[id] ?? null, marionette: fs.existsSync(far) ? fs.statSync(far).size : null,
        images: (json.images ?? []).map((i) => i.uri).filter(Boolean).map((u) => `${dir}/${u}`),
        ...kindOf(id), ...extra(id),
      })
    }
  }
  const roster = new Map(CREATURES.map((c) => [c.id, c]))
  scan('public/creatures', 'creatures', (id) => ({ kind: NPCS.has(id) ? 'npc' : 'creature', name: roster.get(id)?.label ?? titleCase(id) }))
  for (const { id, label } of CREATURES) {
    const dir = path.join(WORK.creatures, id, 'preview')
    if (out.some((m) => m.id === id) || !fs.existsSync(path.join(root, dir))) continue
    const [base, ...rungs] = fs.readdirSync(path.join(root, dir)).map((f) => f.match(PREVIEW)).filter(Boolean)
      .map(([f, n]) => ({ n: Number(n), glb: `/__models/preview/${id}/${f}` })).sort((a, b) => a.n - b.n)
    if (base?.n !== 0) throw new Error(`models: ${dir} has no lod0.glb`)
    out.push({
      id, set: 'preview', file: `${dir}/lod0.glb`, glb: base.glb, rungs, clips: [], plan: null, baked: null, clipsNote: null,
      orig: origFile(root, 'creatures', id) && `/__models/orig/creatures/${id}.glb`,
      unused: true, layers: null, card: null, marionette: null, images: [], kind: 'creature', name: label,
    })
  }
  scan('public/gen-props', 'gen-props', (id) => ({ kind: GEN_PROP_KIND[id] ?? 'prop', name: titleCase(id) }))
  scan('public/gen-props/items', 'items', (id) => ({ kind: 'prop', name: titleCase(id) }))
  const library = new Map(JSON.parse(fs.readFileSync(path.join(root, 'public/props/manifest.json'), 'utf8')).assets.map((a) => [a.id, a]))
  scan('public/props/assets', 'props library', (id) => {
    const a = library.get(id)
    if (!a) throw new Error(`models: public/props/assets/${id}.glb is not in public/props/manifest.json`)
    return { kind: a.class === 'structure' ? 'building' : LIBRARY_FLORA.test(id) ? 'flora' : 'prop', name: titleCase(id) }
  }, (id) => ({
    unused: true,
    layers: Object.fromEntries(library.get(id).lods.map((l) => [l.name, l.layer && `/props/${l.layer}`])),
  }))

  for (const m of out) if (TRADES.wear[m.id]) {
    m.skins = TRADES.wear[m.id].map((trade) => ({ name: titleCase(trade.replace(/-\d+$/, '')) }))
    m.strip = `public/creatures/skins/${m.id}.webp`
  }
  Object.assign(out.find((m) => m.id === 'wreath'), { skins: Object.values(WREATHS).map(({ label }) => ({ name: label })), strip: 'public/gen-props/items/wreath-skins.webp' })
  for (const m of out) if (m.strip) m.images.push(m.strip)
  const mesh = Object.keys(TRADES.wear).find((id) => TRADES.wear[id].includes(CHILD)), base = out.find((m) => m.id === mesh)
  const k = TRADES.heightM[CHILD] / roster.get(mesh).sizeM, squash = TRADES.squash[CHILD]
  out.push({ ...base, id: 'villager-child', name: 'Villager child', of: mesh, skins: null, skin: TRADES.wear[mesh].indexOf(CHILD), scale: [k, k * squash, k], orig: null, marionette: null, images: [...base.images] })

  const seen = new Set()
  for (const m of out) {
    if (seen.has(m.id)) throw new Error(`models: two model files are named ${m.id}`)
    seen.add(m.id)
  }
  for (const id of Object.keys(CARDS)) if (!seen.has(id)) throw new Error(`models: CARDS names ${id}, which no model file is`)

  const batches = batchOf()
  for (const m of out) {
    m.batch = batches.get(m.of ?? m.id) ?? null
    const files = [m.file, ...m.images, ...(m.layers ? Object.values(m.layers).filter(Boolean).map((u) => `public${u}`) : [])]
      .map((f) => [f, fs.statSync(path.join(root, f))])
    delete m.images
    delete m.file
    m.bytes = files.reduce((n, [, s]) => n + s.size, 0)
    m.thumbKey = crypto.createHash('sha1').update(JSON.stringify([THUMB_REV, files.map(([f, s]) => [f, s.mtimeMs, s.size])])).digest('hex').slice(0, 12)
    m.thumb = fs.existsSync(path.join(root, THUMBS, `${m.id}@${m.thumbKey}.webp`)) ? `/__models/thumb/${m.id}@${m.thumbKey}.webp` : null
  }
  return out
}

/** Dev server: GET /__models is { models, batches }; GET /__models/thumb/<id>@<key>.webp a kept still; GET /__models/preview/<id>/lod<N>.glb a preview's tier; POST /__models/thumb?id=&key= keeps one. */
export function modelsPlugin() {
  return {
    name: 'aurora:models-index',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__models', async (req, res) => {
        const root = server.config.root
        const at = new URL(req.url, 'http://x')
        try {
          if (at.pathname.startsWith('/thumb/')) {
            const name = decodeURIComponent(at.pathname.slice('/thumb/'.length))
            if (!/^[a-z0-9_-]+@[0-9a-f]{12}\.webp$/.test(name)) throw new Error(`models: no thumb ${name}`)
            res.setHeader('content-type', 'image/webp')
            res.setHeader('cache-control', 'max-age=31536000, immutable')
            return res.end(fs.readFileSync(path.join(root, THUMBS, name)))
          }
          if (at.pathname.startsWith('/orig/')) {
            const m = decodeURIComponent(at.pathname).match(/^\/orig\/([a-z-]+)\/([a-z0-9_-]+)\.glb$/)
            const file = m && origFile(root, m[1], m[2])
            if (!file) throw new Error(`models: no original at ${at.pathname}`)
            res.setHeader('content-type', 'model/gltf-binary')
            return res.end(fs.readFileSync(path.join(root, file)))
          }
          if (at.pathname.startsWith('/preview/')) {
            const m = at.pathname.match(/^\/preview\/([a-z0-9-]+)\/(lod\d+\.glb)$/)
            if (!m) throw new Error(`models: no preview at ${at.pathname}`)
            res.setHeader('content-type', 'model/gltf-binary')
            return res.end(fs.readFileSync(path.join(root, WORK.creatures, m[1], 'preview', m[2])))
          }
          if (at.pathname === '/thumb' && req.method === 'POST') {
            const chunks = []
            for await (const c of req) chunks.push(c)
            saveThumb(root, at.searchParams.get('id'), at.searchParams.get('key'), Buffer.concat(chunks))
            return res.end('{}')
          }
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ models: modelIndex(root), batches: readBatches().map(({ ids, ...b }) => ({ ...b, count: ids.length })) }))
        } catch (e) {
          res.statusCode = 500
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: String(e?.stack ?? e) }))
        }
      })
    },
  }
}
