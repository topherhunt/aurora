// Whether any castle on the island can trap her, by foot or by code (design/44-castles.md Collision, design/46-castle-wards.md Planning).
//
//   node scripts/check-castle-drops.mjs [castle index...]
//
// Each castle's outside is flooded with the real Player's steps and teleport lobs over waist-high walls and off ledges.
// Fails on a place reached inside stone or with no way out by foot, and on any order of opening wards, from any place reached so, that
// leaves her without an unspent code she can reach for a gem she can reach. The inside is flooded with every ward open for the same traps, then each step tried again with them shut.

import { readFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import THREE from '../src/three-instance.js'
import { Player } from '../src/player.js'
import { WalkSurface } from '../src/v2/walk.js'
import { castleLayout, CASTLE } from '../src/v2/castles/layout.js'
import { castleSolids, exteriorSpans, interiorSpans, SPANS } from '../src/v2/castles/solids.js'
import { spentBooks } from '../src/v2/castles/wards.js'

const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
const SUB = 0.05, SUB_IN = 0.1, MARGIN = 5
// More places than any castle has: past it she is wandering through stone, and the flood stops with what it has.
const PLACES = 120000
// Trapped places found before the search stops: each is slow to prove.
const TRAPPED = 40
// Lobs: bearings, distances out (metres) and one ledge cell in LOB_EVERY each way tried. Every cell beside a wall also tries NEAR out over it, to the first that lands.
const LOB_WAYS = 16, LOB_REACH = [1.5, 2.25, 3, 4, 5, 6], LOB_EVERY = 4
const NEAR = Array.from({ length: 23 }, (_, i) => 0.4 + i * 0.1)

// The stone is read once per 5 mm, on the 5 mm itself, so what a spot by a face holds never hangs on who asked first.
function rig(ground, columns) {
  const memo = new Map(), pool = [], at = { hint: 0 }
  const stone = {
    columnAt(x, z, _m, out, foot) {
      const f = foot === undefined ? at.hint : foot, i = Math.round(x * 200), b = Math.round(z * 200), a = i * 32 + (columns.storey ? Math.floor((f + 0.5) / columns.storey) : 0)
      let row = memo.get(a)
      if (row === undefined) memo.set(a, row = new Map())
      let v = row.get(b)
      if (v === undefined) { const n = columns.read(i / 200, b / 200, f + 0.5); row.set(b, v = pool.length); pool.push(n + 0.5); for (let i = 0; i < n; i++) pool.push(SPANS.LO[i], SPANS.HI[i]) }
      const n = pool[v] - 0.5
      for (let i = 0; i < n * 2; i++) out[i] = pool[v + 1 + i]
      return n
    },
    deckAt: () => columns.storey !== undefined,
  }
  const surface = new WalkSurface({ heightAt: () => ground }, stone, { trunkAt: () => false }), group = new THREE.Group(), cam = new THREE.PerspectiveCamera()
  cam.position.y = 1.6; group.add(cam)
  return { at, surface, player: new Player(group, cam, surface) }
}

/** One step of her walk from (x, z), feet at `y`: the foot height at its end, or NaN when refused. */
function step({ at, player }, x, z, y, dx, dz) {
  at.hint = y
  const h = player._walkable(x, z, y, dx, dz, Math.hypot(dx, dz))
  if (Number.isNaN(h)) return NaN
  player._origin.x = x; player._origin.z = z; player.standY = y; player._inStone = null
  return player._enters(x + dx, z + dz, y, h, null) ? NaN : h
}

/** Her walk from cell `q` to the next of the grid at (a, b): where it ends, or null when refused. */
function cross(w, q, a, b, G, sub) {
  const tx = (q.i + a) * G - q.x, tz = (q.j + b) * G - q.z, n = Math.ceil(Math.hypot(tx, tz) / sub), dx = tx / n, dz = tz / n
  let { x, z, y } = q
  for (let s = 0; s < n; s++) {
    if (Number.isNaN(step(w, x, z, y, dx, dz))) return null
    x += dx; z += dz; w.at.hint = y; y = w.surface.heightAt(x, z, y)
  }
  return { x, y, z }
}

/** Every place she gets to from `seeds` on a grid of `G` m, crossed in steps of `sub`: cells { x, z, y, to, leaps, away }, `to` walked and `leaps` one-way by lob. A landing keeps its exact spot. */
function flood(w, seeds, G, sub, box, leaps) {
  const { player, surface } = w, cells = [], ids = new Map()
  const push = (x, z, y, exact) => {
    const i = Math.round(x / G), j = Math.round(z / G), k = `${i},${j},${Math.round(y * 5)}`
    if (!ids.has(k)) { ids.set(k, cells.length); cells.push({ i, j, x: exact ? x : i * G, z: exact ? z : j * G, y, to: [], leaps: [] }) }
    return ids.get(k)
  }
  for (const [x, y, z] of seeds) push(x, z, y, true)
  /** Where a lob from `q`, `d` m along unit (ux, uz), lands her, or null: with `over`, only where her legs could not go. */
  const lob = (q, ux, uz, d, over) => {
    const x = q.x + ux * d, z = q.z + uz * d, y = surface.heightAt(x, z, q.y)
    if (y > q.y + 0.5 || !surface.fits(x, z, y) || player.dropsInSlot(x, z, y)) return null
    const vaults = player.vaults(x, z, y)
    if (over ? !vaults || player.pathFrom(q.x, q.z, x, z, q.y, y) : !vaults && !player.pathFrom(q.x, q.z, x, z, q.y, y)) return null
    return push(x, z, y, true)
  }
  for (let c = 0; c < cells.length && cells.length < PLACES; c++) {
    const q = cells[c]
    if (box && (q.x < box[0] || q.x > box[1] || q.z < box[2] || q.z > box[3])) { q.away = true; continue }
    let ledge = false
    for (const [a, b] of N8) {
      const e = cross(w, q, a, b, G, sub)
      if (e) { q.to.push(push(e.x, e.z, e.y)); if (q.y - e.y > surface.reach) ledge = true; continue }
      if (!leaps) continue
      stand(w, q)
      const r = Math.hypot(a, b)
      for (const d of NEAR) {
        const l = lob(q, a / r, b / r, d, true)
        if (l !== null) { ledge = true; q.leaps.push(l); break }
      }
    }
    if (!leaps || !ledge || q.i % LOB_EVERY || q.j % LOB_EVERY) continue
    stand(w, q)
    for (let k = 0; k < LOB_WAYS; k++) for (const d of LOB_REACH) {
      const l = lob(q, Math.cos(k * 2 * Math.PI / LOB_WAYS), Math.sin(k * 2 * Math.PI / LOB_WAYS), d, false)
      if (l !== null) q.leaps.push(l)
    }
  }
  cells.endless = cells.length >= PLACES
  return cells
}

function stand({ player }, q) {
  player.rig.position.set(q.x, q.y, q.z)
  player.standY = q.y
}

/** The cells among `cells` with no way by foot to one `home` marks: asked of the grid, then of fine steps, which find a gap the grid straddles and add it to the cell's `to`. */
function trapped(w, cells, G, home) {
  const back = cells.map(() => []), good = cells.map((q) => home(q)), queue = []
  cells.forEach((q, i) => { for (const t of q.to) back[t].push(i); if (good[i]) queue.push(i) })
  for (let i = 0; i < queue.length; i++) for (const b of back[queue[i]]) if (!good[b]) { good[b] = true; queue.push(b) }
  const near = new Map()
  cells.forEach((q, i) => { if (good[i]) { const k = `${q.i},${q.j}`; near.set(k, [...(near.get(k) ?? []), i]) } })
  const stuck = [], out = (q, i) => {
    if (good[i]) return true
    const seen = new Set(), todo = [[q.x, q.z, q.y]]
    for (let n = 0; n < todo.length && n < 6000; n++) {
      const [x, z, y] = todo[n]
      const t = near.get(`${Math.round(x / G)},${Math.round(z / G)}`)?.find((c) => Math.abs(cells[c].y - y) < 0.2)
      if (t !== undefined) { q.to.push(t); return true }
      for (const [a, b] of N8) {
        const h = step(w, x, z, y, a * SUB, b * SUB), X = x + a * SUB, Z = z + b * SUB, k = `${Math.round(X / SUB)},${Math.round(Z / SUB)},${Math.round(h * 4)}`
        if (!Number.isNaN(h) && !seen.has(k)) { seen.add(k); todo.push([X, Z, h]) }
      }
    }
    return false
  }
  for (let i = 0; i < cells.length && stuck.length < TRAPPED; i++) if (!out(cells[i], i)) stuck.push(cells[i])
  return stuck
}

const pos = (q) => `(${q.x.toFixed(1)}, ${q.y.toFixed(2)}, ${q.z.toFixed(1)})`
const bits = (v) => { let c = 0; for (; v; v &= v - 1) c++; return c }

/** Each node's strongly connected part of the graph `to`, numbered so that every arc leads to an equal or lower number. */
function parts(to) {
  const n = to.length, id = new Int32Array(n), low = new Int32Array(n), part = new Int32Array(n).fill(-1), next = new Int32Array(n), stack = []
  let count = 0, made = 0
  for (let r = 0; r < n; r++) {
    if (id[r]) continue
    const path = [r]
    id[r] = low[r] = ++count; stack.push(r)
    while (path.length) {
      const v = path[path.length - 1]
      if (next[v] < to[v].length) {
        const t = to[v][next[v]++]
        if (!id[t]) { id[t] = low[t] = ++count; stack.push(t); path.push(t) } else if (part[t] < 0) low[v] = Math.min(low[v], id[t])
        continue
      }
      path.pop()
      if (path.length) low[path[path.length - 1]] = Math.min(low[path[path.length - 1]], low[v])
      if (low[v] === id[v]) { let t; do { t = stack.pop(); part[t] = made } while (t !== v); made++ }
    }
  }
  return { part, made }
}

/**
 * Every order she can open the wards in, over the floor she really walks: `cells` outside and `rooms` inside, `shut` the inside with its wards and dungeon shut.
 * After each ward she may go on to any place she can reach and be left there, so each is asked for an unspent code and a gem to use it on.
 */
function lockSearch(lay, P, cells, rooms, w, shut, IG) {
  const O = cells.length, to = [], arcs = [], near = (q, p, r) => Math.hypot(q.x - p[0], q.z - p[2]) < r && Math.abs(q.y - p[1]) < 0.5
  const wardOf = (a, b) => P.wards.findIndex((v) => Math.hypot((a.x + b.x) / 2 - v.x, (a.z + b.z) / 2 - v.z) < 1.8 && Math.abs(a.y - v.y) < 1)
  for (const q of cells) to.push([...q.to, ...q.leaps])
  for (const q of rooms) {
    const n = to.push([]) - 1
    for (const t of q.to) {
      const e = rooms[t]
      if (cross(shut, q, e.i - q.i, e.j - q.j, IG, SUB_IN)) to[n].push(O + t)
      else { const k = wardOf(q, e); if (k >= 0) arcs.push([n, O + t, k]) }
    }
  }
  const at = (list, p, base) => { const i = list.findIndex((q) => near(q, p, 0.3)); if (i < 0) throw new Error(`nothing stands at ${p.map((v) => v.toFixed(1))}`); return base + i }
  const way = (out, inn, ward) => {
    const o = at(cells, out, 0), n = at(rooms, inn, O)
    cells.forEach((q, i) => { if (near(q, out, 0.6)) arcs.push([i, n, ward]) })
    rooms.forEach((q, i) => { if (near(q, inn, 0.6)) arcs.push([O + i, o, ward]) })
  }
  P.doors.forEach((d) => way(d.out, d.in, d.ward))
  P.ladders.forEach((l) => way(l.roof, l.down, -1))
  // Beyond the castle's edge she walks round to the way in.
  const start = at(cells, P.doors.filter((d) => d.ward < 0).sort((a, b) => a.out[1] - b.out[1])[0].out, 0)
  cells.forEach((q, i) => { if (q.away) to[i].push(start) })
  for (const [a, b, k] of arcs) if (k < 0) to[a].push(b)
  const { part, made } = parts(to), next = Array.from({ length: made }, () => new Set()), gated = Array.from({ length: made }, () => []), sees = new Uint32Array(made), gems = new Uint32Array(made), spot = []
  to.forEach((l, i) => { spot[part[i]] ??= i; for (const t of l) if (part[t] !== part[i]) next[part[i]].add(part[t]) })
  for (const [a, b, k] of arcs) if (k >= 0 && part[a] !== part[b]) gated[part[a]].push([part[b], k])
  const gemAt = P.wards.map(() => new Set())
  /** Whether nothing stands between her eyes' height at `q` and `p`. */
  const clear = (g, q, p) => { const n = Math.ceil(Math.hypot(p[0] - q.x, p[2] - q.z) / 0.1); g.at.hint = q.y; for (let i = 0; i < n; i++) if (g.surface.crossed(q.x + (p[0] - q.x) * i / n, q.z + (p[2] - q.z) * i / n, q.y + 1.2, q.y + 1.5)) return false; return true }
  const mark = (list, base, g, roof) => list.forEach((q, i) => {
    P.books.forEach((b, j) => { if (b.roof === roof && Math.hypot(q.x - b.at[0], q.z - b.at[2]) < 1.8 && Math.abs(b.at[1] - 1.3 - q.y) < 0.8 && clear(g, q, b.at)) sees[part[base + i]] |= 1 << j })
    if (!roof) P.wards.forEach((v, k) => { if (Math.hypot(q.x - v.gem[0], q.z - v.gem[2]) < 1.4 && Math.abs(q.y - v.y) < 0.5 && (q.x - v.x) * v.nx + (q.z - v.z) * v.nz > 0.3 && clear(g, q, v.gem)) { gems[part[base + i]] |= 1 << k; gemAt[k].add(part[base + i]) } })
  })
  mark(cells, 0, w, true); mark(rooms, O, shut, false)
  const full = (1 << P.wards.length) - 1, seen = new Set(), locks = new Set(), todo = [[0, part[start]]], name = (p) => { const i = spot[p]; return i < O ? `outside ${pos(cells[i])}` : `inside ${pos(rooms[i - O])}` }
  while (todo.length) {
    const [open, p] = todo.pop(), key = open * made + p
    if (seen.has(key)) continue
    seen.add(key)
    const in_ = new Set([p]); let books = 0, gem = 0, last = true
    for (const q of in_) { books |= sees[q]; gem |= gems[q]; for (const t of next[q]) in_.add(t); for (const [t, k] of gated[q]) if (open & (1 << k)) in_.add(t) }
    gem &= ~open
    const unspent = bits(books) - bits(open)
    if (open !== full) { if (unspent < 1 || !gem) { locks.add(`${name(p)} with wards ${open.toString(2)} open: books ${books.toString(2)}, gems ${gem.toString(2)}`); last = false } }
    else if (bits(books) < P.books.length) locks.add(`${name(p)}, all open, sees only books ${books.toString(2)}`)
    // The places she can be left: the lowest-numbered parts, which lead nowhere new.
    for (const t of in_) if (t !== p && ![...next[t]].length) todo.push([open, t])
    if (last && unspent > 0) for (let i = 0; i < P.wards.length; i++) if (gem & (1 << i)) for (const g of gemAt[i]) if (in_.has(g)) todo.push([open | (1 << i), g])
  }
  return { states: seen.size, locks: [...locks] }
}

function audit(n, seed) {
  const lay = castleLayout(seed), { ex, it, portals: P } = castleSolids(lay)
  const X = lay.sections.flatMap((s) => [lay.X(s.x0), lay.X(s.x0 + s.w)]), Z = lay.sections.flatMap((s) => [lay.Z(s.z0), lay.Z(s.z0 + s.d)])
  const out = rig(-CASTLE.raise, { read: (x, z) => exteriorSpans(ex, x, z) }), G = 0.2
  const exits = [...P.doors.map((d) => d.out), ...P.ladders.map((l) => l.roof)]
  const cells = flood(out, exits, G, SUB, [Math.min(...X) - MARGIN, Math.max(...X) + MARGIN, Math.min(...Z) - MARGIN, Math.max(...Z) + MARGIN], true)
  const by = (list) => (q) => list.some((p) => Math.hypot(q.x - p[0], q.z - p[2]) < 0.6 && Math.abs(q.y - p[1]) < 0.5)
  const buried = (w) => (q) => { w.at.hint = q.y; return w.surface.crossed(q.x, q.z, q.y + w.surface.reach, q.y + w.surface.height) }
  const outTrap = trapped(out, cells, G, (q) => q.away || by(exits)(q))
  it.open = (1 << lay.wards.length) - 1
  it.unlocked = true
  const inside = { read: (x, z, f) => interiorSpans(it, x, z, f), storey: CASTLE.storey * CASTLE.tall }, inn = rig(it.base, inside), IG = 0.4
  const ways = [...P.doors.map((d) => d.in), ...P.ladders.map((l) => l.down)]
  const rooms = flood(inn, ways, IG, SUB_IN, null, false), stuck = trapped(inn, rooms, IG, by(ways)), sunk = rooms.filter(buried(inn))
  it.open = 0
  it.unlocked = false
  const locks = lockSearch(lay, P, cells, rooms, out, rig(it.base, inside), IG)
  return {
    n, seed, wards: P.wards.length, books: P.books.length, places: cells.length, leaps: cells.reduce((a, q) => a + q.leaps.length, 0), inside: rooms.length, ...locks,
    buried: [...cells.filter(buried(out)), ...sunk].map(pos),
    trapped: [...outTrap.map(pos), ...stuck.map((q) => `inside ${pos(q)}`)],
    endless: [cells, rooms].flatMap((l, i) => (l.endless ? [i ? 'inside' : 'outside'] : [])),
    fallen: rooms.filter((q) => q.y < it.base + 1).map(pos),
  }
}

if (!isMainThread) {
  parentPort.on('message', ({ n, seed }) => parentPort.postMessage(audit(n, seed)))
} else {
  let failures = 0
  const check = (ok, label, detail = '') => { if (!ok) failures++; console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`) }
  const all = JSON.parse(readFileSync('public/world-v4/plan.json', 'utf8').split('\n')[0]).castles, only = process.argv.slice(2).map(Number)
  const jobs = all.map((c, n) => ({ n, seed: c.seed })).filter((j) => !only.length || only.includes(j.n)), results = []
  await Promise.all([0, 1].map(() => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url)), next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else { w.terminate(); done() } }
    w.on('error', fail)
    w.on('message', (r) => { results.push(r); console.log(`      castle ${r.n}: ${r.places} places outside, ${r.leaps} lobs, ${r.inside} places inside; ${r.wards} wards, ${r.books} runebooks, ${r.states} ward states`); next() })
    next()
  })))
  const list = (k) => results.filter((r) => r[k].length).map((r) => `castle ${r.n} (${r[k].length}): ${r[k].slice(0, 5).join(' | ')}`).join('\n         ')
  check(results.length > 0 && results.every((r) => r.leaps > 100), 'every castle has walls she can lob over')
  check(!list('endless'), 'the castle holds her: nowhere does she walk on without end', list('endless'))
  check(!list('buried'), 'nowhere she walks, drops or lobs to is inside stone', list('buried'))
  check(!list('fallen'), 'she never falls through a floor inside', list('fallen'))
  check(!list('trapped'), 'from everywhere she gets to she can walk out, or to a door or hatch', list('trapped'))
  check(results.every((r) => r.books === r.wards), 'every castle has exactly one runebook for each ward')
  check(!list('locks'), 'whatever wards she opens and wherever she drops, she has a code in reach for a gem in reach, and ends with the castle open', list('locks'))
  // Two players at one gem each mark a runebook; only one may count, or the castle runs out of codes.
  check(spentBooks(0b1, 0b101) === 0b1 && spentBooks(0b11, 0b101) === 0b101 && spentBooks(0b111, 0b10) === 0b10 && spentBooks(0, 0b11) === 0, 'no more codes count as spent than there are wards open')
  if (failures) { console.error(`\n${failures} castle drop check(s) failed`); process.exit(1) }
  console.log('\nall castle drop checks passed')
}
