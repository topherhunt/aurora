import http from 'node:http'
import { appendFileSync, existsSync, mkdirSync, renameSync, statSync, writeFileSync, readFileSync, readdirSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'

const HOST = process.env.HOST || '127.0.0.1'
const PORT = Number(process.env.PORT || 3004)
const ROOM_CAP = Math.max(2, Number(process.env.ROOM_CAP || 8))
const TICK_MS = 50
const SILENCE_MS = 45_000
const MAX_PAYLOAD = 4096
// A client's diagnostic lines logged a connection, and a line's length (net.js Netplay.diag).
const DIAG_CAP = 300
const DIAG_MAX = 500

const rooms = new Map()
let serverTick = 0

// Perf traces POSTed by the headset (src/v2/perf-trace.js), one JSON file each,
// named by ISO time; read them back with `bash devops/fetch-traces.sh`. Public
// endpoint, so the body and the directory are both capped, and the directory
// loses its oldest traces at the cap: the newest is the one being looked for.
const TRACE_DIR = resolve(process.env.TRACE_DIR || join(import.meta.dirname, '../traces'))
const TRACE_MAX_BYTES = 1 << 20
const TRACE_MAX_FILES = 500
const BUILD_FILE = resolve(import.meta.dirname, '../../dist/build.json')
let toldNoBuildFile = false

// deploy.sh writes BUILD_FILE after its gates and build, so a local or gate-run server has none.
function buildInfo() {
  try {
    return JSON.parse(readFileSync(BUILD_FILE, 'utf8'))
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(`[trace] unreadable build info at ${BUILD_FILE}: ${err.message}`)
    else if (!toldNoBuildFile) {
      toldNoBuildFile = true
      console.log(`[trace] No build info at ${BUILD_FILE} (deploy.sh writes it after the build). Tagging traces as commit "unknown".`)
    }
    return { commit: 'unknown', dirtyFiles: 0 }
  }
}

function saveTrace(req, res) {
  const reply = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  const chunks = []
  let bytes = 0
  req.on('data', (c) => {
    bytes += c.length
    if (bytes > TRACE_MAX_BYTES) {
      reply(413, { error: 'trace over 1 MB' })
      req.destroy()
      return
    }
    chunks.push(c)
  })
  req.on('end', () => {
    try {
      const trace = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (!Array.isArray(trace.samples)) return reply(400, { error: 'a trace has a samples array' })
      mkdirSync(TRACE_DIR, { recursive: true })
      trace.git = buildInfo()
      trace.peer = req.headers['x-forwarded-for'] || req.socket.remoteAddress
      const id = new Date().toISOString().replace(/[:.]/g, '-')
      writeFileSync(join(TRACE_DIR, `${id}.json`), JSON.stringify(trace, null, 1), { flag: 'wx' })
      const held = readdirSync(TRACE_DIR).filter((f) => f.endsWith('.json')).sort()
      for (const old of held.slice(0, Math.max(0, held.length - TRACE_MAX_FILES))) unlinkSync(join(TRACE_DIR, old))
      console.log(`[trace] saved ${id} from ${trace.peer}`)
      reply(200, { ok: true, id })
    } catch (err) {
      console.error('[trace] rejected', err)
      reply(400, { error: String(err.message) })
    }
  })
}

// Voice notes POSTed by the headset (src/v2/voice-note.js): the Opus/WebM body as <time>.webm beside <time>.json, its
// x-note-context header (URI-encoded JSON) plus the deployed commit. `bash devops/fetch-notes.sh` moves them home; the
// .json lands first and the .webm is renamed into place, so a fetch mid-upload never takes half a note. Public
// endpoint, so the body and the count are capped, and a full inbox refuses with 507 rather than losing a note.
const NOTE_DIR = resolve(process.env.NOTE_DIR || join(import.meta.dirname, '../notes'))
const NOTE_MAX_BYTES = 4 << 20
const NOTE_MAX = 300
const WEBM_MAGIC = Buffer.from([0x1a, 0x45, 0xdf, 0xa3])

function saveNote(req, res) {
  const reply = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  const refuse = (status, error) => {
    reply(status, { error })
    req.resume()
  }
  const header = req.headers['x-note-context']
  if (typeof header !== 'string') return refuse(400, 'a note carries an x-note-context header')
  let context
  try {
    context = JSON.parse(decodeURIComponent(header))
  } catch (err) {
    return refuse(400, `x-note-context is not URI-encoded JSON: ${err.message}`)
  }
  mkdirSync(NOTE_DIR, { recursive: true })
  if (readdirSync(NOTE_DIR).filter((f) => f.endsWith('.webm')).length >= NOTE_MAX) return refuse(507, `the inbox holds ${NOTE_MAX} notes`)
  const chunks = []
  let bytes = 0
  req.on('data', (c) => {
    bytes += c.length
    if (bytes > NOTE_MAX_BYTES) {
      reply(413, { error: 'note over 4 MB' })
      req.destroy()
      return
    }
    chunks.push(c)
  })
  req.on('end', () => {
    try {
      const audio = Buffer.concat(chunks)
      if (!audio.subarray(0, 4).equals(WEBM_MAGIC)) return reply(400, { error: 'a note is a WebM file' })
      const id = new Date().toISOString().replace(/[:.]/g, '-')
      const peer = req.headers['x-forwarded-for'] || req.socket.remoteAddress
      writeFileSync(join(NOTE_DIR, `${id}.json`), JSON.stringify({ ...context, bytes: audio.length, git: buildInfo(), peer }, null, 1), { flag: 'wx' })
      writeFileSync(join(NOTE_DIR, `${id}.webm.part`), audio, { flag: 'wx' })
      renameSync(join(NOTE_DIR, `${id}.webm.part`), join(NOTE_DIR, `${id}.webm`))
      console.log(`[note] saved ${id} (${audio.length} bytes) from ${peer}`)
      reply(200, { ok: true, id })
    } catch (err) {
      console.error('[note] rejected', err)
      reply(400, { error: String(err.message) })
    }
  })
}

// Client warnings (src/v2/log-ship.js reportWarning) are appended, one line each, to client-log.txt beside the traces, so `devops/fetch-traces.sh` brings them home too. Public endpoint: the body is capped, and at LOG_MAX_BYTES the file drops its oldest lines down to LOG_KEEP_BYTES.
const LOG_FILE = join(TRACE_DIR, 'client-log.txt')
const LOG_BODY_MAX = 16 << 10
const LOG_MAX_BYTES = 1 << 20
const LOG_KEEP_BYTES = LOG_MAX_BYTES * 0.75

function trimLog() {
  if (!existsSync(LOG_FILE) || statSync(LOG_FILE).size < LOG_MAX_BYTES) return
  const text = readFileSync(LOG_FILE, 'utf8')
  writeFileSync(LOG_FILE, text.slice(text.indexOf('\n', text.length - LOG_KEEP_BYTES) + 1))
}

function saveLog(req, res) {
  const reply = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  const chunks = []
  let bytes = 0
  req.on('data', (c) => {
    bytes += c.length
    if (bytes > LOG_BODY_MAX) {
      reply(413, { error: 'log entry over 16 KB' })
      req.destroy()
      return
    }
    chunks.push(c)
  })
  req.on('end', () => {
    try {
      const { message, level = 'warn' } = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (typeof message !== 'string') return reply(400, { error: 'a log entry has a message string' })
      if (level !== 'warn' && level !== 'log') return reply(400, { error: `a log entry's level is warn or log, not ${level}` })
      mkdirSync(TRACE_DIR, { recursive: true })
      trimLog()
      const peer = req.headers['x-forwarded-for'] || req.socket.remoteAddress
      const commit = buildInfo().commit
      appendFileSync(LOG_FILE, `${new Date().toISOString()}  ${peer}  ${commit}  ${level.padEnd(4)}  ${message.replace(/\n/g, ' ')}\n`)
      reply(200, { ok: true })
    } catch (err) {
      console.error('[log] rejected', err)
      reply(400, { error: String(err.message) })
    }
  })
}

// A room owns the world clock as one anchor and one skip count: every client
// derives the hour from `anchorMs` locally (WorldClock.tick), so the first
// joiner spawns at CLOCK.startHour and everyone after sees the room's hour.
function roomFor(name) {
  let room = rooms.get(name)
  if (!room) {
    // `boats`: origin key -> the last state any client sent for a rowboat it
    // was moving, so a joiner finds the boats where they were left.
    // `loose`, `gone`, `taken` and `rev`: the things in the room, see applyThing.
    // `anchors`, `lured` and `crev`: the creatures someone is interacting with, see applyCreature.
    // `flares` and `frev`: the flares shot in the room, see applyFlare; `recalls` and `rrev` those recalled, see applyRecall.
    // `arrows` and `arev`: the arrows shot and where they landed, see applyShot.
    // `flames` and `mrev`: the flames lit on trees, ferns and sticks, see applyFlame; `bursts` and `brev` the cave caps' bursts, see applyBurst; `feeds` and `erev` the meals held to a player's mouth, see applyFeed.
    // `trust` and `trev`: which villager trusts which player, see applyTrust.
    // `chalk` and `krev`: the strokes drawn on cave walls, see applyChalk.
    // `lasting` and `grev`: felled trees, ornaments, sleighs and the rest that outlive the moment, see applyLasting.
    room = { clients: new Map(), anchorMs: Date.now(), skipHours: 0, boats: new Map(), loose: new Map(), gone: [], taken: [], rev: 0, anchors: new Map(), lured: new Map(), crev: 0, flares: [], frev: 0, arrows: [], arev: 0, recalls: [], rrev: 0, flames: [], mrev: 0, bursts: [], brev: 0, feeds: [], erev: 0, trust: new Map(), trev: 0, chalk: new Map(), krev: 0, lasting: new Map(), grev: 0, loot: new Map(), lrev: 0 }
    rooms.set(name, room)
  }
  return room
}

function validRoom(name) {
  return typeof name === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(name)
}

// `avatar` names a file under public/creatures/ on every peer's client, so it
// is held to the creature id alphabet rather than relayed as free text.
// `scale` is the client's size against the world, absent at 1. `foot` is the
// world height of the client's feet, which a peer stands its body on instead
// of guessing; absent from a client too old to send it. `asleep` is present only while it sleeps, `lying` only while it is in a bed: the yaw its pillow is toward, `foot` then the mattress.
// `music` is [pool, song index or -1, start in world seconds] (src/v2/audio/music.js wire).
function validPose(message) {
  return message && message.type === 'pose' && Array.isArray(message.pose) && message.pose.length === 21 &&
    message.pose.every((n) => Number.isFinite(n)) && Array.isArray(message.hands) && message.hands.length === 2 &&
    message.hands.every((v) => typeof v === 'boolean') &&
    (message.avatar === undefined || (typeof message.avatar === 'string' && /^[a-z0-9-]{1,32}$/.test(message.avatar))) &&
    (message.foot === undefined || Number.isFinite(message.foot)) &&
    (message.asleep === undefined || message.asleep === true) &&
    (message.lying === undefined || (Number.isFinite(message.lying) && Number.isFinite(message.foot))) &&
    (message.scale === undefined || (Number.isFinite(message.scale) && message.scale >= 0.05 && message.scale <= 20)) &&
    (message.music === undefined || (Array.isArray(message.music) && message.music.length === 3 && typeof message.music[0] === 'string' &&
      /^[a-z-]{1,32}$/.test(message.music[0]) && Number.isInteger(message.music[1]) && message.music[1] >= -1 && message.music[1] < 256 && Number.isFinite(message.music[2])))
}

// A pose may say where aboard a rowboat the client is (`aboard`: origin key,
// its head's place in the hull, its feet's height over the hull's datum and,
// while it holds the tiller, the handle's two angles)
// and, as the boat's authority, where the boat is (`boat`: origin, x, z, yaw,
// speed, yaw rate). Numbers only; the origin is the boat's tile key on every
// client. A client too old to send the fourth number of `aboard` sends three,
// and is relayed as it always was.
const finiteList = (v, ...lengths) => Array.isArray(v) && lengths.includes(v.length) &&
  v.every((x) => Number.isFinite(x)) && Number.isInteger(v[0])
function validBoats(message) {
  return (message.aboard === undefined || finiteList(message.aboard, 4, 6, 3)) &&
    (message.boat === undefined || finiteList(message.boat, 6))
}
const ROOM_BOATS_CAP = 32

// THE FLARES (src/v2/render/flares.js): [id, room, ox, oy, oz, tx, ty, tz,
// color, seed, rest], `rest` its metres across once arrived, `room` being the client's own room key (overworld or a
// village), kept FLARE_CAP deep so a late joiner sees the sky as it is. Each
// goes to every other client once, with its age in ms, so a shot still in
// flight is flown from where it is.
const FLARE_CAP = 64
function validFlare(f) {
  return Array.isArray(f) && f.length === 11 && typeof f[0] === 'string' && /^[0-9a-z]{1,16}$/.test(f[0]) &&
    typeof f[1] === 'string' && /^[a-z0-9:.-]{1,40}$/.test(f[1]) && f.slice(2, 8).every((n) => Number.isFinite(n)) &&
    Number.isInteger(f[8]) && f[8] >= 0 && f[8] <= 0xffffff && Number.isFinite(f[9]) && f[10] > 0 && f[10] <= 3
}

function applyFlare(room, client, flare, now) {
  if (room.flares.some((e) => e.data[0] === flare[0])) return
  room.flares.push({ data: flare, at: now, rev: ++room.frev, by: client.id })
  if (room.flares.length > FLARE_CAP) room.flares.shift()
}

/** The flares shot since this client last heard, none of them its own, each with its age in ms; null when there are none. */
function flaresFor(room, client, now) {
  const out = []
  for (const e of room.flares) if (e.rev > client.seenFrev && e.by !== client.id) out.push([...e.data, now - e.at])
  client.seenFrev = room.frev
  return out.length ? out : null
}

// A RECALL: [id, mx, my, mz], a flare flown back into a gun's muzzle. It leaves the room's flares, so a late joiner
// never sees it, and goes to every other client once with its age, kept FLARE_CAP deep so a newcomer's saved sky drops
// the ones recalled while it was away. Relayed even for an id the relay has forgotten, since a client may still hang it.
function validRecall(r) {
  return Array.isArray(r) && r.length === 4 && typeof r[0] === 'string' && /^[0-9a-z]{1,16}$/.test(r[0]) && r.slice(1).every((n) => Number.isFinite(n))
}

function applyRecall(room, client, recall, now) {
  if (room.recalls.some((e) => e.data[0] === recall[0])) return
  room.flares = room.flares.filter((e) => e.data[0] !== recall[0])
  room.recalls.push({ data: recall, at: now, rev: ++room.rrev, by: client.id })
  if (room.recalls.length > FLARE_CAP) room.recalls.shift()
}

/** The recalls since this client last heard, none of them its own, each with its age in ms; null when there are none. */
function recallsFor(room, client, now) {
  const out = []
  for (const e of room.recalls) if (e.rev > client.seenRrev && e.by !== client.id) out.push([...e.data, now - e.at])
  client.seenRrev = room.rrev
  return out.length ? out : null
}

// THE ARROWS (src/v2/archery.js): a shot, [id, room, x, y, z, dx, dy, dz, power], flown by every client alike, and once its
// shooter has seen it strike, its landing, [id, how, t, x, y, z, dx, dy, dz, rx, ry, rz, target], on the same entry. ARROW_CAP
// deep, so a late joiner finds the arrows standing where they are; one never landed is dropped after ARROW_LOST_MS.
const ARROW_CAP = 60
const ARROW_LOST_MS = 10000
const LANDINGS = ['ground', 'wood', 'body', 'lie', 'stone', 'hive', 'water']
function validShot(s) {
  return Array.isArray(s) && s.length === 9 && typeof s[0] === 'string' && /^[0-9a-z]{1,16}$/.test(s[0]) &&
    typeof s[1] === 'string' && /^[a-z0-9:.-]{1,40}$/.test(s[1]) && s.slice(2).every((n) => Number.isFinite(n)) &&
    Math.abs(Math.hypot(s[5], s[6], s[7]) - 1) <= 0.01 && s[8] >= 0 && s[8] <= 1
}

function validLanding(l) {
  return Array.isArray(l) && l.length === 13 && typeof l[0] === 'string' && /^[0-9a-z]{1,16}$/.test(l[0]) && LANDINGS.includes(l[1]) &&
    l.slice(2, 12).every((n) => Number.isFinite(n)) && l[2] >= 0 && Math.hypot(l[6], l[7], l[8]) > 0.9 &&
    (l[1] === 'body' ? typeof l[12] === 'string' && l[12].length <= 64 : l[12] === null)
}

function applyShot(room, client, shot, now) {
  if (room.arrows.some((e) => e.data[0] === shot[0])) return
  room.arrows.push({ data: shot, landing: null, at: now, rev: ++room.arev, by: client.id })
  if (room.arrows.length > ARROW_CAP) room.arrows.shift()
}

/** Its shooter's word on where an arrow landed; a second, or another client's, changes nothing. */
function applyLanding(room, client, landing) {
  const e = room.arrows.find((a) => a.data[0] === landing[0])
  if (e === undefined || e.landing !== null || e.by !== client.id) return
  e.landing = landing
  e.rev = ++room.arev
}

/** The arrows shot or landed since this client last heard, none of them its own, `[shot, ageMs, landing or null]` each; null when there are none. */
function arrowsFor(room, client, now) {
  room.arrows = room.arrows.filter((e) => e.landing !== null || now - e.at < ARROW_LOST_MS)
  const out = []
  for (const e of room.arrows) if (e.rev > client.seenArev && e.by !== client.id) out.push([e.data, now - e.at, e.landing])
  client.seenArev = room.arev
  return out.length ? out : null
}

// FLAMES (v2/render/wildfire.js): [id, room, x, y, z, lifeS], one lit on a tree, fern or ground stick, kept FLAME_CAP deep and sent once to every other client with its age in ms. A flame is a pure function of where and when, so each client burns its copy alone; only the lighting client spreads it.
const FLAME_CAP = 64
function validFlame(f) {
  return Array.isArray(f) && f.length === 6 && typeof f[0] === 'string' && /^[0-9a-z]{1,16}$/.test(f[0]) &&
    typeof f[1] === 'string' && /^[a-z0-9:.-]{1,40}$/.test(f[1]) && f.slice(2).every((n) => Number.isFinite(n)) && f[5] > 0 && f[5] <= 60
}

function applyFlame(room, client, flame, now) {
  if (room.flames.some((e) => e.data[0] === flame[0])) return
  room.flames.push({ data: flame, at: now, rev: ++room.mrev, by: client.id })
  if (room.flames.length > FLAME_CAP) room.flames.shift()
}

// BURSTS (eating.js, a cave cap's): [id, room, x, y, z], a flash and a bang where a player stood, sent once to every other client in the room with its age in ms while under BURST_S old.
const BURST_CAP = 16
const BURST_S = 3
function validBurst(b) {
  return Array.isArray(b) && b.length === 5 && typeof b[0] === 'string' && /^[0-9a-z]{1,16}$/.test(b[0]) &&
    typeof b[1] === 'string' && /^[a-z0-9:.-]{1,40}$/.test(b[1]) && b.slice(2).every((n) => Number.isFinite(n))
}

function applyBurst(room, client, burst, now) {
  if (room.bursts.some((e) => e.data[0] === burst[0])) return
  room.bursts.push({ data: burst, at: now, rev: ++room.brev, by: client.id })
  if (room.bursts.length > BURST_CAP) room.bursts.shift()
}

/** The bursts since this client last heard, none its own and none BURST_S old, each with its age in ms; null when there are none. */
function burstsFor(room, client, now) {
  const out = []
  for (const e of room.bursts) if (e.rev > client.seenBrev && e.by !== client.id && now - e.at < BURST_S * 1000) out.push([...e.data, now - e.at])
  client.seenBrev = room.brev
  return out.length ? out : null
}

// FEEDS (v2/main.js feedPeers): [id, to, kind, name, glow], a meal one player held to the mouth of client `to`, sent once to that client alone with its age in ms while under FEED_S old. `name` is a mushroom's or cave cap's, `glow` a cave cap's index in GLOWS; each null for anything else.
const FEED_CAP = 16
const FEED_S = 3
function validFeed(f) {
  return Array.isArray(f) && f.length === 5 && typeof f[0] === 'string' && /^[0-9a-z]{1,16}$/.test(f[0]) &&
    typeof f[1] === 'string' && /^[0-9a-f-]{1,40}$/.test(f[1]) && typeof f[2] === 'string' && /^[a-z]{1,12}$/.test(f[2]) &&
    (f[3] === null || (typeof f[3] === 'string' && /^[a-z ]{1,16}$/.test(f[3]))) && (f[4] === null || (Number.isInteger(f[4]) && f[4] >= 0 && f[4] < 8))
}

function applyFeed(room, feed, now) {
  if (room.feeds.some((e) => e.data[0] === feed[0])) return
  room.feeds.push({ data: feed, at: now, rev: ++room.erev })
  if (room.feeds.length > FEED_CAP) room.feeds.shift()
}

/** The meals held to this client's mouth since it last heard, none FEED_S old, each with its age in ms; null when there are none. */
function feedsFor(room, client, now) {
  const out = []
  for (const e of room.feeds) if (e.rev > client.seenErev && e.data[1] === client.id && now - e.at < FEED_S * 1000) out.push([...e.data, now - e.at])
  client.seenErev = room.erev
  return out.length ? out : null
}

/** The flames lit since this client last heard, none its own, each with its age in ms; null when there are none. */
function flamesFor(room, client, now) {
  const out = []
  for (const e of room.flames) if (e.rev > client.seenMrev && e.by !== client.id && now - e.at < e.data[5] * 1000) out.push([...e.data, now - e.at])
  client.seenMrev = room.mrev
  return out.length ? out : null
}

// TRUST (src/v2/trust.js): [village, villager, player], a villager of a
// village trusting a player, kept for the room's life (TRUST_CAP deep) and
// told to every other client once; each client sends its own saved ones again
// on every welcome, so a restarted relay learns them back.
const TRUST_CAP = 4096
const TRUST_BATCH = 64
function validTrust(t) {
  return Array.isArray(t) && t.length === 3 && typeof t[0] === 'string' && /^[0-9a-z]{1,8}$/.test(t[0]) &&
    Number.isInteger(t[1]) && t[1] >= 0 && t[1] < 256 && typeof t[2] === 'string' && /^[0-9a-z]{6,16}$/.test(t[2])
}

function applyTrust(room, client, list) {
  for (const t of list) {
    const key = t.join(' ')
    if (room.trust.has(key)) continue
    room.trust.set(key, { data: t, rev: ++room.trev, by: client.id })
    if (room.trust.size > TRUST_CAP) room.trust.delete(room.trust.keys().next().value)
  }
}

// LOOT (src/v2/loot.js): [place, bit], a thing taken from a place, kept and
// told like trust. The first to reach the relay wins; a later taker's client
// learns it was beaten when the entry comes back from a peer.
const LOOT_CAP = 4096
const LOOT_BATCH = 64
function validLoot(t) {
  return Array.isArray(t) && t.length === 2 && typeof t[0] === 'string' && /^[lrcdkb][0-9a-z]{1,12}$/.test(t[0]) && Number.isInteger(t[1]) && t[1] >= 0 && t[1] < 4096
}

function applyLoot(room, client, list) {
  for (const t of list) {
    const key = t.join(' ')
    if (room.loot.has(key)) continue
    room.loot.set(key, { data: t, rev: ++room.lrev, by: client.id })
    if (room.loot.size > LOOT_CAP) room.loot.delete(room.loot.keys().next().value)
  }
}

function lootFor(room, client) {
  if (client.seenLrev === room.lrev) return null
  const out = []
  for (const e of room.loot.values()) if (e.rev > client.seenLrev && e.by !== client.id) out.push(e.data)
  client.seenLrev = room.lrev
  return out.length ? out : null
}

/** The trust this client has not been told, none of it its own; null when there is none. */
function trustFor(room, client) {
  if (client.seenTrev === room.trev) return null
  const out = []
  for (const e of room.trust.values()) if (e.rev > client.seenTrev && e.by !== client.id) out.push(e.data)
  client.seenTrev = room.trev
  return out.length ? out : null
}

// CHALK (src/v2/caves/chalk.js): [system, id, player, points], a stroke on a
// cave's wall, `points` base64 of int16 triples. Kept for the room's life
// (CHALK_CAP deep, about 6 MB at the longest strokes) and told to every other
// client CHALK_SEND a snapshot; each client sends its own saved ones again on
// every welcome, like trust.
const CHALK_CAP = 4096
const CHALK_BATCH = 8
const CHALK_SEND = 32
// STROKE_MAX points, 6 bytes each, in base64.
const CHALK_B64 = 1600
function validChalk(t) {
  return Array.isArray(t) && t.length === 4 && Number.isInteger(t[0]) && t[0] >= 0 && t[0] < 2 ** 32 && Number.isInteger(t[1]) && t[1] >= 0 && t[1] < 2 ** 31 &&
    typeof t[2] === 'string' && /^[0-9a-z]{6,16}$/.test(t[2]) && typeof t[3] === 'string' && t[3].length > 0 && t[3].length % 8 === 0 && t[3].length <= CHALK_B64 && /^[A-Za-z0-9+/]+$/.test(t[3])
}

function applyChalk(room, client, list) {
  for (const t of list) {
    const key = `${t[2]} ${t[1]}`
    if (room.chalk.has(key)) continue
    room.chalk.set(key, { data: t, rev: ++room.krev, by: client.id })
    if (room.chalk.size > CHALK_CAP) room.chalk.delete(room.chalk.keys().next().value)
  }
}

/** Up to CHALK_SEND strokes this client has not been told, none of them its own; null when there are none. */
function chalkFor(room, client) {
  if (client.seenKrev === room.krev) return null
  const out = []
  let seen = room.krev
  for (const e of room.chalk.values()) {
    if (e.rev <= client.seenKrev || e.by === client.id) continue
    if (out.length === CHALK_SEND) { seen = e.rev - 1; break }
    out.push(e.data)
  }
  client.seenKrev = seen
  return out.length ? out : null
}

// LASTING THINGS (src/v2/lasting.js): [id, stamp, data], the newest stamp of an
// id winning, `data` null once the thing is gone. The relay knows nothing of
// the kinds. Kept for the room's life, LASTING_CAP deep, the longest untouched
// forgotten first, and told to every other client LASTING_SEND a snapshot; each
// client sends all it knows again on every welcome, like trust.
const LASTING_CAP = 4096
const LASTING_BATCH = 16
const LASTING_SEND = 48
const LASTING_DATA = 64
const LASTING_JSON = 640
// A stamp further ahead of this clock than this would win for good, so it is refused.
const LASTING_AHEAD_MS = 3_600_000
function validLasting(e, now) {
  return Array.isArray(e) && e.length === 3 && typeof e[0] === 'string' && /^[a-z]:[0-9a-z_.-]{1,40}$/.test(e[0]) && Number.isInteger(e[1]) && e[1] > 0 && e[1] < now + LASTING_AHEAD_MS &&
    (e[2] === null || (Array.isArray(e[2]) && e[2].length <= LASTING_DATA && e[2].every((v) => typeof v === 'string' || Number.isFinite(v)) && JSON.stringify(e[2]).length <= LASTING_JSON))
}

function applyLasting(room, client, list) {
  for (const e of list) {
    const was = room.lasting.get(e[0])
    if (was && (e[1] < was.data[1] || (e[1] === was.data[1] && JSON.stringify(e[2]) <= JSON.stringify(was.data[2])))) continue
    // Set anew, so the Map keeps the order of its revs.
    room.lasting.delete(e[0])
    room.lasting.set(e[0], { data: e, rev: ++room.grev, by: client.id })
    if (room.lasting.size > LASTING_CAP) room.lasting.delete(room.lasting.keys().next().value)
  }
}

/** Up to LASTING_SEND entries this client has not been told, none of them its own; null when there are none. */
function lastingFor(room, client) {
  if (client.seenGrev === room.grev) return null
  const out = []
  let seen = room.grev
  for (const e of room.lasting.values()) {
    if (e.rev <= client.seenGrev || e.by === client.id) continue
    if (out.length === LASTING_SEND) { seen = e.rev - 1; break }
    out.push(e.data)
  }
  client.seenGrev = seen
  return out.length ? out : null
}

// THE THINGS IN HANDS AND ON THE GROUND. What each client holds, what lies
// loose where someone let it go, and where anyone has pulled something out
// of a bed, so nobody else's bed grows it back. Every change steps the room's
// `rev`, and a client gets the changes past the rev it last saw in its next
// snapshot and nothing between changes: what anyone holds is a slot the
// client sends once, not with every pose.
//
// A SLOT is what hands.js packs for the backpack: kind, name, size, scale,
// tint, stowable, the instanced attributes, and a source's own fields: scalars (a
// variant), null, or three numbers (a cave cap's glow, or null for none); held to a small alphabet and to SLOT_MAX_JSON bytes since every
// client draws it, besides a jack-o'-lantern's `carve`, its cut mask as
// CARVE_B64 base64 (v2/render/pumpkins.js). A loose thing's POSE is [x, y, z, qx, qy, qz, qw], its VEL
// [vx, vy, vz] (a throw's flight; zero at rest) and its STATE 0 (still), 1
// (afloat) or 2 (in motion: let go, and the taker sends where it came to rest). The taken log is [key, x, z] entries as the taken
// registry keys them, kept to TAKEN_CAP with the oldest forgotten.
const SLOT_MAX_JSON = 512
const CARVE_B64 = 1368
const SLOT_MAX_ATTRS = 8
const ROOM_LOOSE_CAP = 24
// Kinds held loose apart from ROOM_LOOSE_CAP, up to their own count (v2 hands.js keep): the room's jack-o'-lanterns.
const ROOM_KEEPS = { 'jack-o-lantern': 20 }
const ROOM_GONE_CAP = 64
const TAKEN_CAP = 4096
const TAKEN_TRIM = 1024
const TAKE_MAX_PER_MESSAGE = 100
const HANDS = 3
const finite3 = (v) => Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n))
const validKey = (k) => typeof k === 'string' && /^[a-z0-9:-]{1,24}$/.test(k)
const validLooseId = (id) => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-z]{1,8}$/.test(id)

function validSlot(slot) {
  if (!slot || typeof slot !== 'object' || Array.isArray(slot)) return false
  if (!validKey(slot.kind) || typeof slot.name !== 'string' || slot.name.length > 32) return false
  if (!(Number.isFinite(slot.size) && slot.size > 0) || !finite3(slot.scale) || typeof slot.stowable !== 'boolean') return false
  if (slot.color !== null && !finite3(slot.color)) return false
  if (!slot.attrs || typeof slot.attrs !== 'object' || Array.isArray(slot.attrs)) return false
  const attrs = Object.entries(slot.attrs)
  if (attrs.length > SLOT_MAX_ATTRS) return false
  for (const [name, values] of attrs) if (!/^[A-Za-z]{1,24}$/.test(name) || !Array.isArray(values) || values.length > SLOT_MAX_ATTRS || !values.every((n) => Number.isFinite(n))) return false
  for (const [key, value] of Object.entries(slot)) {
    if (['kind', 'name', 'size', 'scale', 'stowable', 'color', 'attrs', 'carve'].includes(key)) continue
    if (!/^[A-Za-z]{1,24}$/.test(key)) return false
    if (!(Number.isFinite(value) || typeof value === 'boolean' || value === null || finite3(value) || (typeof value === 'string' && value.length <= 32))) return false
  }
  if (slot.carve !== undefined && !(typeof slot.carve === 'string' && slot.carve.length === CARVE_B64 && /^[A-Za-z0-9+/]+=*$/.test(slot.carve))) return false
  return JSON.stringify(slot).length <= SLOT_MAX_JSON + (slot.carve === undefined ? 0 : CARVE_B64 + 10)
}
const validPose7 = (p) => Array.isArray(p) && p.length === 7 && p.every((n) => Number.isFinite(n))
const validVel3 = (v) => Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n))

function validThing(message) {
  if (!message || typeof message !== 'object') return false
  switch (message.type) {
    case 'hold': return Number.isInteger(message.hand) && message.hand >= 0 && message.hand < HANDS && (message.slot === null || validSlot(message.slot))
    case 'loose': return validLooseId(message.id) && validSlot(message.slot) && validPose7(message.pose) && validVel3(message.vel) && [0, 1, 2].includes(message.state)
    case 'lift': return validLooseId(message.id)
    case 'take': return Array.isArray(message.list) && message.list.length > 0 && message.list.length <= TAKE_MAX_PER_MESSAGE &&
      message.list.every((e) => Array.isArray(e) && e.length === 3 && validKey(e[0]) && Number.isFinite(e[1]) && Number.isFinite(e[2]))
    default: return false
  }
}

function applyThing(room, client, message, now) {
  const rev = ++room.rev
  if (message.type === 'hold') {
    client.held[message.hand] = message.slot
    client.heldRev = rev
  } else if (message.type === 'loose') {
    // An id the room has forgotten stays forgotten: a thing settling with its owner after a peer lifted it is not put back.
    if (!room.loose.has(message.id) && room.gone.some(([id]) => id === message.id)) return
    // Full: the thing of its class lying there longest is forgotten, a kept kind's own or the rest's.
    const cap = ROOM_KEEPS[message.slot.kind]
    const counts = (l) => (cap === undefined ? !(l.slot.kind in ROOM_KEEPS) : l.slot.kind === message.slot.kind)
    let n = 0, oldest = null
    for (const [id, l] of room.loose) {
      if (!counts(l)) continue
      n++
      if (oldest === null || l.at < room.loose.get(oldest).at) oldest = id
    }
    if (!room.loose.has(message.id) && n >= (cap ?? ROOM_LOOSE_CAP)) forgetLoose(room, oldest, rev)
    const was = room.loose.get(message.id)
    room.loose.set(message.id, { slot: message.slot, pose: message.pose, vel: message.vel, state: message.state, by: client.id, rev, at: was ? was.at : now })
  } else if (message.type === 'lift') {
    if (room.loose.has(message.id)) forgetLoose(room, message.id, rev)
  } else if (message.type === 'take') {
    for (const e of message.list) room.taken.push(e)
    if (room.taken.length > TAKEN_CAP) {
      room.taken.splice(0, TAKEN_TRIM)
      for (const c of room.clients.values()) c.takenSent = Math.max(0, c.takenSent - TAKEN_TRIM)
    }
  }
}

function forgetLoose(room, id, rev) {
  room.loose.delete(id)
  room.gone.push([id, rev])
  if (room.gone.length > ROOM_GONE_CAP) room.gone.shift()
}

/** The changes past what this client has seen, or null when there are none. */
function thingsFor(room, client) {
  const seen = client.seenRev
  let out = null
  const held = []
  for (const peer of room.clients.values()) if (peer !== client && peer.heldRev > seen) held.push([peer.id, ...peer.held])
  if (held.length) (out ??= {}).held = held
  const loose = []
  for (const [id, l] of room.loose) if (l.rev > seen) loose.push([id, l.slot, l.pose, l.state, l.vel, l.by])
  if (loose.length) (out ??= {}).loose = loose
  // A client that has heard nothing yet has nothing to forget.
  const gone = []
  if (seen > 0) for (const [id, rev] of room.gone) if (rev > seen) gone.push(id)
  if (gone.length) (out ??= {}).gone = gone
  if (room.taken.length > client.takenSent) {
    (out ??= {}).take = room.taken.slice(client.takenSent)
    client.takenSent = room.taken.length
  }
  client.seenRev = room.rev
  return out
}

// THE CREATURES SOMEONE IS INTERACTING WITH (_notes/creature-sync.md). Every
// creature lives on a plan each client derives alike from the room's clock,
// so the room keeps only the latest ANCHOR of each creature a player has
// drawn off its plan and, for the swarms, the latest LURED set of each bed:
// replaced on every write, never appended, delivered to a client once past
// the `crev` it last heard, the whole of it to a newcomer.
//
// An ANCHOR is [key, T, x, y, z, heading, phraseIndex, mode, by, ...layer
// fields], T in the room's world seconds (WorldClock.seconds: real seconds
// since anchorMs plus a minute a skipped hour); `by` is stamped here with
// the sender's id, and a sender never hears its own back. A LURED set is
// [bedKey, layer, by, indices]. Both fall out of the room once a chapter
// old: a client rejects anything before the creature's own chapter start
// (score.js chapterOf) exactly, so the relay need only bound its memory,
// and the caps forget what was written longest ago.
const CHAPTER_S = 600 // src/sim/score.js CHAPTER_S
const ROOM_ANCHORS_CAP = 256
const ROOM_LURED_CAP = 64
const ANCHOR_MAX_JSON = 256
const ANCHOR_FIELDS = 9
const ANCHOR_MAX_FIELDS = 24
const LURED_MAX_INDICES = 64
// A minute of clock slop between a client and the room; past it an anchor is from a clock this room does not keep.
const ANCHOR_AHEAD_S = 60
const validCreatureKey = (k) => typeof k === 'string' && /^[a-z0-9:,-]{1,32}$/.test(k)
const validWord = (w) => typeof w === 'string' && /^[a-z]{1,12}$/.test(w)
const roomSeconds = (room, now) => (now - room.anchorMs) / 1000 + room.skipHours * 60

function validAnchor(a, seconds) {
  if (!Array.isArray(a) || a.length < ANCHOR_FIELDS || a.length > ANCHOR_MAX_FIELDS) return false
  if (!validCreatureKey(a[0]) || !Number.isFinite(a[1]) || a[1] > seconds + ANCHOR_AHEAD_S || a[1] < seconds - CHAPTER_S) return false
  for (let i = 2; i < 6; i++) if (!Number.isFinite(a[i])) return false
  if (!Number.isInteger(a[6]) || !validWord(a[7]) || a[8] !== null) return false
  for (let i = ANCHOR_FIELDS; i < a.length; i++) if (a[i] !== null && !Number.isFinite(a[i])) return false
  return JSON.stringify(a).length <= ANCHOR_MAX_JSON
}

function validLured(s) {
  return Array.isArray(s) && s.length === 4 && validCreatureKey(s[0]) && validWord(s[1]) && s[2] === null &&
    Array.isArray(s[3]) && s[3].length <= LURED_MAX_INDICES && s[3].every((i) => Number.isInteger(i) && i >= 0)
}

/** True when the message was a well-formed anchor or lured set and is now the room's. */
function applyCreature(room, client, message, now) {
  const seconds = roomSeconds(room, now)
  if (message.type === 'anchor') {
    if (!validAnchor(message.anchor, seconds)) return false
    const anchor = message.anchor.slice()
    anchor[8] = client.id
    replaceCreature(room.anchors, anchor[0], { data: anchor, t: seconds, rev: ++room.crev }, ROOM_ANCHORS_CAP)
    return true
  }
  if (!validLured(message.set)) return false
  const set = message.set.slice()
  set[2] = client.id
  replaceCreature(room.lured, `${set[1]}/${set[0]}`, { data: set, t: seconds, rev: ++room.crev }, ROOM_LURED_CAP)
  return true
}

/** Sets `key` in `map`, a full map first forgetting the entry written longest ago. */
function replaceCreature(map, key, entry, cap) {
  if (map.size >= cap && !map.has(key)) {
    let oldest = null
    for (const [k, e] of map) if (oldest === null || e.t < map.get(oldest).t) oldest = k
    map.delete(oldest)
  }
  map.set(key, entry)
}

/** A chapter on, an anchor or a lured set is one every client rejects on its own; the room forgets it. */
function expireCreatures(room, now) {
  const before = roomSeconds(room, now) - CHAPTER_S
  for (const [k, e] of room.anchors) if (e.t < before) room.anchors.delete(k)
  for (const [k, e] of room.lured) if (e.t < before) room.lured.delete(k)
}

/** The anchors and lured sets written since this client last heard, none of them its own, or null when there are none. */
function creaturesFor(room, client) {
  const seen = client.seenCrev
  let out = null
  const anchors = []
  for (const e of room.anchors.values()) if (e.rev > seen && e.data[8] !== client.id) anchors.push(e.data)
  if (anchors.length) (out ??= {}).anchors = anchors
  const lured = []
  for (const e of room.lured.values()) if (e.rev > seen && e.data[2] !== client.id) lured.push(e.data)
  if (lured.length) (out ??= {}).lured = lured
  client.seenCrev = room.crev
  return out
}

// Bounded so a bad client cannot fling the room's sun across years.
function validSkip(message) {
  return message && message.type === 'skip' && Number.isInteger(message.hours) && Math.abs(message.hours) <= 24
}

// A saved game's hour: the skip count outright, to the minute, bounded like a
// skip. Only a client alone in its room, or a room whose every client sleeps,
// may set it; otherwise the message is dropped and the room's clock stands.
function validClock(message, room) {
  return message && message.type === 'clock' && Number.isFinite(message.skipHours) && Math.abs(message.skipHours - room.skipHours) <= 24
}

function leave(client) {
  if (!client.room) return
  console.log(`[leave] ${client.tag}`)
  client.room.clients.delete(client.id)
  if (!client.room.clients.size) rooms.delete(client.roomName)
  client.room = null
}

function send(client, message) {
  if (client.ws.readyState === WebSocket.OPEN) client.ws.send(JSON.stringify(message))
}

const httpServer = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    res.end(JSON.stringify({ ok: true, service: 'aurora-relay', rooms: rooms.size }))
    return
  }
  if (req.url === '/trace' && req.method === 'POST') {
    saveTrace(req, res)
    return
  }
  if (req.url === '/log' && req.method === 'POST') {
    saveLog(req, res)
    return
  }
  if (req.url === '/note' && req.method === 'POST') {
    saveNote(req, res)
    return
  }
  res.writeHead(404)
  res.end('not found\n')
})

const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: MAX_PAYLOAD })

wss.on('connection', (ws, request) => {
  const url = new URL(request.url, 'http://127.0.0.1')
  const roomName = url.searchParams.get('room') || 'default'
  if (!validRoom(roomName)) {
    ws.close(1008, 'invalid room')
    return
  }
  const room = roomFor(roomName)
  if (room.clients.size >= ROOM_CAP) {
    ws.close(1013, 'room full')
    return
  }

  const client = {
    id: randomUUID(), ws, room, roomName, lastSeen: Date.now(), lastPoseAt: 0, pose: null, hands: [false, false], avatar: null, scale: 1, foot: null, asleep: false, lying: null, aboard: null, music: null,
    // What its hands hold, the rev that last changed, and how far through the room's things it has been told.
    held: new Array(HANDS).fill(null), heldRev: 0, seenRev: 0, takenSent: 0,
    // How far through the room's creatures it has been told.
    seenCrev: 0,
    // How far through the room's flares it has been told.
    seenFrev: 0,
    // And its arrows.
    seenArev: 0,
    // How far through the room's recalls it has been told.
    seenRrev: 0,
    // How far through the room's flames, bursts and feeds it has been told.
    seenMrev: 0,
    seenBrev: 0,
    seenErev: 0,
    // How far through the room's trust it has been told.
    seenTrev: 0,
    // How far through the room's chalk it has been told.
    seenKrev: 0,
    // How far through the room's lasting things it has been told.
    seenGrev: 0,
    seenLrev: 0,
    // Who it is in this relay's log, the diag lines it has said, and the message types it has sent malformed.
    tag: '',
    diags: 0,
    refused: new Set(),
  }
  // Its address (Caddy's X-Forwarded-For, else the socket's) and its id's head.
  client.tag = `${String(request.headers['x-forwarded-for'] || request.socket.remoteAddress).split(',')[0].trim()} ${client.id.slice(0, 8)}`
  room.clients.set(client.id, client)
  console.log(`[join] ${client.tag} room=${roomName} ${String(request.headers['user-agent'] || '-').slice(0, DIAG_MAX)}`)
  ws.isAlive = true
  ws.on('pong', () => { ws.isAlive = true; client.lastSeen = Date.now() })
  ws.on('message', (raw) => {
    // A malformed message is dropped, its type logged the first time this client sends one: a client and relay out of step drop silently otherwise.
    const refuse = (type) => {
      if (client.refused.has(type)) return
      client.refused.add(type)
      console.log(`[refused] ${client.tag} ${type} ${raw.toString().slice(0, DIAG_MAX)}`)
    }
    let message
    try { message = JSON.parse(raw.toString()) } catch { refuse('json'); return }
    const now = Date.now()
    // A client measures its clock against this one (net.js Netplay._pong): its own stamp back, and ours.
    if (message && message.type === 'ping' && Number.isFinite(message.t)) {
      send(client, { version: 1, type: 'pong', t: message.t, ms: now })
      return
    }
    // A client's diagnostic line (net.js Netplay.diag), into this log beside who said it.
    if (message && message.type === 'diag' && typeof message.text === 'string') {
      if (++client.diags <= DIAG_CAP) console.log(`[diag] ${client.tag} ${message.text.slice(0, DIAG_MAX).replace(/\s+/g, ' ')}`)
      return
    }
    if (validSkip(message)) {
      room.skipHours += message.hours
      client.lastSeen = now
      return
    }
    if (validClock(message, room)) {
      if (room.clients.size === 1 || [...room.clients.values()].every((c) => c.asleep)) room.skipHours = message.skipHours
      client.lastSeen = now
      return
    }
    if (message && ['hold', 'loose', 'lift', 'take'].includes(message.type)) {
      if (validThing(message)) {
        applyThing(room, client, message, now)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'flare') {
      if (validFlare(message.flare)) {
        applyFlare(room, client, message.flare, now)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'shot') {
      if (validShot(message.shot)) {
        applyShot(room, client, message.shot, now)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'landing') {
      if (validLanding(message.landing)) {
        applyLanding(room, client, message.landing)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'recall') {
      if (validRecall(message.recall)) {
        applyRecall(room, client, message.recall, now)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'flame') {
      if (validFlame(message.flame)) {
        applyFlame(room, client, message.flame, now)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'burst') {
      if (validBurst(message.burst)) {
        applyBurst(room, client, message.burst, now)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'feed') {
      if (validFeed(message.feed)) {
        applyFeed(room, message.feed, now)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'trust') {
      if (Array.isArray(message.trust) && message.trust.length <= TRUST_BATCH && message.trust.every(validTrust)) {
        applyTrust(room, client, message.trust)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'loot') {
      if (Array.isArray(message.loot) && message.loot.length <= LOOT_BATCH && message.loot.every(validLoot)) {
        applyLoot(room, client, message.loot)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'chalk') {
      if (Array.isArray(message.chalk) && message.chalk.length <= CHALK_BATCH && message.chalk.every(validChalk)) {
        applyChalk(room, client, message.chalk)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && message.type === 'lasting') {
      if (Array.isArray(message.lasting) && message.lasting.length <= LASTING_BATCH && message.lasting.every((e) => validLasting(e, now))) {
        applyLasting(room, client, message.lasting)
        client.lastSeen = now
      } else refuse(message.type)
      return
    }
    if (message && (message.type === 'anchor' || message.type === 'lured')) {
      if (applyCreature(room, client, message, now)) client.lastSeen = now
      else refuse(message.type)
      return
    }
    if (!validPose(message) || !validBoats(message)) { refuse(String(message?.type).slice(0, 24)); return }
    if (now - client.lastPoseAt < 20) return
    client.pose = message.pose
    client.hands = message.hands
    client.avatar = message.avatar ?? null
    client.scale = message.scale ?? 1
    client.foot = message.foot ?? null
    client.asleep = message.asleep === true
    client.lying = message.lying ?? null
    client.aboard = message.aboard ?? null
    client.music = message.music ?? null
    if (message.boat) {
      if (room.boats.size >= ROOM_BOATS_CAP && !room.boats.has(message.boat[0])) {
        // Full: the boat left alone longest makes room.
        let oldest = null
        for (const [origin, b] of room.boats) if (oldest === null || b.at < room.boats.get(oldest).at) oldest = origin
        room.boats.delete(oldest)
      }
      room.boats.set(message.boat[0], { state: message.boat, at: now })
    }
    client.lastPoseAt = now
    client.lastSeen = now
  })
  ws.on('close', () => leave(client))
  ws.on('error', () => leave(client))
  send(client, { version: 1, type: 'welcome', id: client.id, room: roomName, tick: serverTick })
})

setInterval(() => {
  const now = Date.now()
  serverTick++
  for (const room of rooms.values()) {
    expireCreatures(room, now)
    const boats = []
    for (const [origin, b] of room.boats) boats.push([origin, ...b.state.slice(1), now - b.at])
    for (const client of room.clients.values()) {
      if (now - client.lastSeen > SILENCE_MS) {
        client.ws.terminate()
        continue
      }
      const peers = []
      for (const peer of room.clients.values()) {
        if (peer === client || !peer.pose) continue
        const p = { id: peer.id, pose: peer.pose, hands: peer.hands, avatar: peer.avatar }
        if (peer.scale !== 1) p.scale = peer.scale
        if (peer.foot !== null) p.foot = peer.foot
        if (peer.aboard) p.aboard = peer.aboard
        if (peer.asleep) p.asleep = true
        if (peer.lying !== null) p.lying = peer.lying
        if (peer.music) p.music = peer.music
        peers.push(p)
      }
      // The clock rides on every snapshot rather than on welcome alone, so a
      // late joiner, a reconnect and a missed message all converge in one tick.
      // So do the boats, each with its sample's age for the client to dead-reckon by.
      // The things, the creatures, the flares, their recalls, the arrows, the flames, the bursts, the feeds, the trust, the chalk and the loot ride only when something changed since this client last heard.
      // The owner, whose music the room follows (src/v2/audio/music.js), is its oldest client: the Map keeps join order.
      const snapshot = { version: 1, type: 'snapshot', tick: serverTick, anchorMs: room.anchorMs, skipHours: room.skipHours, owner: room.clients.keys().next().value, peers, boats }
      const things = thingsFor(room, client)
      if (things) snapshot.things = things
      const creatures = creaturesFor(room, client)
      if (creatures) snapshot.creatures = creatures
      const flares = flaresFor(room, client, now)
      if (flares) snapshot.flares = flares
      const recalls = recallsFor(room, client, now)
      if (recalls) snapshot.recalls = recalls
      const arrows = arrowsFor(room, client, now)
      if (arrows) snapshot.arrows = arrows
      const flames = flamesFor(room, client, now)
      if (flames) snapshot.flames = flames
      const bursts = burstsFor(room, client, now)
      if (bursts) snapshot.bursts = bursts
      const feeds = feedsFor(room, client, now)
      if (feeds) snapshot.feeds = feeds
      const trust = trustFor(room, client)
      if (trust) snapshot.trust = trust
      const chalk = chalkFor(room, client)
      if (chalk) snapshot.chalk = chalk
      const lasting = lastingFor(room, client)
      if (lasting) snapshot.lasting = lasting
      const loot = lootFor(room, client)
      if (loot) snapshot.loot = loot
      send(client, snapshot)
    }
  }
}, TICK_MS)

setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) client.terminate()
    client.isAlive = false
    client.ping()
  }
}, 25_000)

httpServer.listen(PORT, HOST, () => console.log(`aurora relay listening on ${HOST}:${PORT}`))
