// Plays a castle through in the real game: headless Chrome on the page itself, moved by her own Player on the live collision and worked with real keys and clicks.
//
//   node scripts/check-castle-play.mjs [--castle=<n>] [--shots=<dir>] [--url=<dev server>] [--verbose]
//
// From outside, castle <n> (0 the nearest to spawn): a teleport over a parapet; in at a door; for every ward, a runebook she can reach is walked to and its code pressed at the gem; the dungeon's key, door and chest; the summit's chest; the rope to the ground.
// Fails on a place she cannot walk to, a press that does nothing, a rune or book not drawn, a death, or any error the page throws or logs.
// Long walks run at 72 steps a second of her time, not the clock's, so the frame loop sees only where they end; doors, ladders and the rope run on the clock.
// About 3 minutes a castle; two run side by side. It cannot see: other players, the headset's own controls, or how the castle looks.
// It never joins a room: the page's WebSocket is dead, so a relay's loot ledger is not touched. Not in `npm run check`: it needs Chrome and boots the whole world.

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d
const NTH = Number(arg('castle', '0')), SHOTS = arg('shots', null), VERBOSE = process.argv.includes('--verbose'), W = 640, H = 400
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function until(fn, ms, what) {
  for (const end = Date.now() + ms; ;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await sleep(100)
  }
}
let failures = 0
function check(ok, label, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${detail ? `   ${detail}` : ''}`)
}
if (!existsSync(CHROME)) { console.log('SKIP  check-castle-play: no Google Chrome'); process.exit(0) }

/** Before the page's own scripts: no relay, no hot reload under a run, nothing written to the server's logs, and the cursor left free. */
function sealPage() {
  window.WebSocket = class extends EventTarget { constructor() { super(); this.readyState = 0 } send() {} close() {} }
  Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 })
  const real = window.fetch, posts = ['/__log', '/log', '/note']
  window.fetch = (url, init) => (posts.includes(new URL(url.url ?? url, location.href).pathname) ? Promise.resolve(new Response('{}')) : real.call(window, url, init))
  navigator.sendBeacon = () => true
  Element.prototype.requestPointerLock = () => Promise.reject(new Error('sealed'))
}

/** In the page: where her steps can take her through the castle, inside and out, and her legs and eyes. */
async function installPlay(siteId) {
  const { ROPE, ropeBack } = await import('/src/v2/castles/rope.js')
  const G = 0.4, N9 = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], RISE = 0.5, MARGIN = 6
  const p = v2player, C = v2castles, c = C.live.get(siteId), s = c.site, P = c.solids.portals, V3 = p.rig.position.constructor
  const cos = Math.cos(s.yaw), sin = Math.sin(s.yaw)
  const world = (u, v) => [s.x + u * cos + v * sin, s.z - u * sin + v * cos]
  const local = (x, z) => [(x - s.x) * cos - (z - s.z) * sin, (x - s.x) * sin + (z - s.z) * cos]
  const outWalk = v2walk
  const spots = [...P.doors.map((d) => [d.ext.x, d.ext.z]), ...P.ladders.map((l) => [l.hatch[0], l.hatch[2]])]
  const box = [0, 1].map((a) => [Math.min(...spots.map((q) => q[a])) - MARGIN, Math.max(...spots.map((q) => q[a])) + MARGIN])
  const cells = new Map(), queue = []
  const surf = () => (C.inside ? 'in' : 'out')
  const baseY = (sp) => (sp === 'in' ? c.innerStone.oy : s.y)
  const add = (k, sp, u, v, y) => {
    let cell = cells.get(k)
    if (cell === undefined) { cells.set(k, cell = { sp, u, v, y, to: [], gates: [] }); queue.push(cell) }
    return cell
  }
  const push = (sp, i, j, y) => add(`${sp}${i},${j},${Math.round(y * 10)}`, sp, i * G, j * G, y)
  /** Where she stands or a door sets her down: off the grid, which can fall in a wall there. */
  const spot = (sp, u, v, y) => add(`${sp}${u.toFixed(1)}/${v.toFixed(1)}/${y.toFixed(1)}`, sp, u, v, y)
  const isOpen = (i) => i < 0 || (c.solids.it.open & (1 << i)) !== 0
  const near = (cell, u, v, y, r) => Math.hypot(cell.u - u, cell.v - v) < r && Math.abs(cell.y - y) < RISE
  /** Before the leaves `p` (a portal's, `hw` its half width), near enough to walk in. */
  const before = (cell, p, hw) => { const x = cell.u - p.x, z = cell.v - p.z, off = Math.abs(x * p.nx + z * p.nz); return off < 1.1 && Math.abs(x * p.nz - z * p.nx) < Math.max(0.3, hw - 0.15) && Math.abs(cell.y - p.y) < RISE }
  /** The doors and ladders a cell stands at, as steps to the other side. */
  const gatesOf = (cell) => {
    const out = []
    P.doors.forEach((d, i) => {
      if (cell.sp === 'in' && before(cell, d.int, d.hw) && isOpen(d.ward)) out.push({ kind: 'door', i, at: [d.int.x, d.int.z], face: [d.ext.nx, d.ext.nz], to: spot('out', d.out[0], d.out[2], d.out[1]) })
      if (cell.sp === 'out' && before(cell, d.ext, d.hw) && isOpen(d.ward)) out.push({ kind: 'door', i, at: [d.ext.x, d.ext.z], face: [-d.ext.nx, -d.ext.nz], to: spot('in', d.in[0], d.in[2], d.in[1]) })
    })
    P.ladders.forEach((l, i) => {
      if (cell.sp === 'in' && near(cell, l.foot[0] + l.ux * 0.6, l.foot[1] + l.uz * 0.6, l.bottom, 0.4)) out.push({ kind: 'ladder', i, at: l.foot, face: [-l.ux, -l.uz], to: spot('out', l.roof[0], l.roof[2], l.roof[1]) })
      if (cell.sp === 'out' && Math.hypot(cell.u - l.hatch[0], cell.v - l.hatch[2]) < 1.3 && Math.abs(cell.y - l.hatch[1]) < 0.6) out.push({ kind: 'hatch', i, at: [l.hatch[0], l.hatch[2]], face: null, to: spot('in', l.down[0], l.down[2], l.down[1]) })
    })
    return out
  }
  /** Whether `cell` is on a trap door, which takes her down the moment she is on it (Castles.portalAt), with a hand's width over. */
  const takes = (cell) => cell.sp === 'out' && P.ladders.some((l) => Math.hypot(cell.u - l.hatch[0], cell.v - l.hatch[2]) < 0.8 && Math.abs(cell.y - l.hatch[1]) < 0.7)
  /** Floods on from the queue on the surface she is on; the other side's cells wait until she is there. */
  const flood = () => {
    const clear = new Map()
    const sp = surf(), walk = v2walk, stone = C.inside ? c.innerStone : null, by = baseY(sp), wait = [], hint = stone && stone.hint
    const body = Object.create(p); Object.defineProperty(body, 'th', { value: walk }); body._origin = p._origin.clone()
    const SUB = sp === 'in' ? 0.1 : 0.2
    while (queue.length) {
      const cell = queue.pop()
      if (cell.sp !== sp) { wait.push(cell); continue }
      cell.to.length = 0
      cell.gates = gatesOf(cell)
      if (sp === 'out' && (cell.u < box[0][0] || cell.u > box[0][1] || cell.v < box[1][0] || cell.v > box[1][1])) continue
      const ci = Math.round(cell.u / G), cj = Math.round(cell.v / G)
      for (const [a, b] of N9) {
        const len = Math.hypot((ci + a) * G - cell.u, (cj + b) * G - cell.v)
        if (len < 1e-6) continue
        const n = Math.ceil(len / SUB), [wx, wz] = world(cell.u, cell.v), [ex, ez] = world((ci + a) * G, (cj + b) * G)
        const dx = (ex - wx) / n, dz = (ez - wz) / n
        let x = wx, z = wz, y = cell.y + by, ok = true
        for (let k = 0; k < n && ok; k++) {
          if (stone) stone.hint = y
          const h = body._walkable(x, z, y, dx, dz, len / n)
          ok = !Number.isNaN(h) && y - h < 1
          if (ok) {
            // Both ways along a step ask the same points, to 2 mm across and 2 cm up.
            const top = Math.max(y, h), key = `${Math.round((x + dx - s.x) * 500)},${Math.round((z + dz - s.z) * 500)},${Math.round(top * 50)}`
            if (!clear.has(key)) clear.set(key, walk.fits(x + dx, z + dz, top))
            ok = clear.get(key)
            // A door can set her down with a shoulder at the wall, and she steps clear of it.
            if (!ok && !walk.fits(x, z, y)) { body._origin.x = x; body._origin.z = z; body.standY = y; body._inStone = null; ok = !body._enters(x + dx, z + dz, y, h, null) }
          }
          if (ok) { x += dx; z += dz; y = walk.heightAt(x, z, y) }
        }
        if (ok) cell.to.push(push(sp, ci + a, cj + b, y - by))
      }
    }
    if (stone) stone.hint = hint
    queue.push(...wait)
  }
  const feet = () => { const o = p.originPosition(), [u, v] = local(o.x, o.z), sp = surf(); return { sp, u, v, y: o.y - baseY(sp) } }
  const here = () => {
    const f = feet()
    return spot(f.sp, f.u, f.v, f.y)
  }
  const face = (x, y, z) => {
    const e = p.camera.getWorldPosition(new V3())
    p.rig.rotation.set(0, 0, 0)
    p.camera.rotation.order = 'YXZ'
    p.camera.rotation.set(Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)), Math.atan2(-(x - e.x), -(z - e.z)), 0)
    p.rig.updateMatrixWorld(true)
  }
  const STILL = { move: 0, strafe: 0, lift: 0, turn: 0, unstick: false, instant: false }
  /** Her steps to local (u, v), her own Player on her own ground: false if she stops short, as she does at an edge she would be hurt off. */
  const stepTo = (u, v, tol) => {
    const [x, z] = world(u, v), o = p.rig.position
    for (let t = 0; t < 300; t++) {
      if (Math.hypot(x - o.x, z - o.z) < tol) return true
      if (C.inside) c.innerStone.hint = p.standY
      face(x, o.y + 1.6, z)
      const was = play.where(), back = [o.x, o.y, o.z, p.standY]
      p.update(1 / 72, { move: 1, strafe: 0, lift: 0, turn: 0, unstick: false, instant: false })
      play.walked += 1.4 / 72
      if (back[3] - p.standY > 4) {
        p.teleportTo(back[0], back[2], back[3])
        o.y = p.smoothY = back[1]
        return false
      }
      if (p._fallTop === null && p.fell === 0) play.footing = was
      if (p.fell > 4) play.falls.push(`${p.fell.toFixed(1)} m to ${play.where()}, off ${play.footing}, bound for ${u.toFixed(1)}, ${v.toFixed(1)}`)
    }
    return false
  }
  /** The rope's coil on the roof, or once let down its top over the edge. */
  const grip = () => { const down = C.ropesDown.has(s.id), [a, b] = ropeBack(P.rope), k = down ? 0 : ROPE.back; return [P.rope.x + a * k, P.rope.top + (down ? ROPE.lift : 0.06), P.rope.z + b * k] }
  const targetOf = (t) => {
    if (t.kind === 'gem') { const w = P.wards[t.i]; return { sp: 'in', u: w.gem[0], v: w.gem[2], y: w.y, r: 1.4, side: (q) => (q.u - w.x) * w.nx + (q.v - w.z) * w.nz > 0.3 } }
    if (t.kind === 'book') { const b = P.books[t.i]; return { sp: b.roof ? 'out' : 'in', u: b.at[0], v: b.at[2], y: b.at[1] - 1.2, r: 2.2 } }
    if (t.kind === 'key') { const k = P.dungeon.key; return { sp: 'in', u: k[0], v: k[2], y: k[1] - 0.8, r: 1.2 } }
    if (t.kind === 'lock') { const d = P.dungeon.door; return { sp: 'in', u: d.x + d.nx * 0.8, v: d.z + d.nz * 0.8, y: d.y, r: 0.6 } }
    if (t.kind === 'hoard') { const k = P.dungeon.chest; return { sp: 'in', u: k[0], v: k[2], y: k[1] - 0.6, r: 1.25 } }
    if (t.kind === 'chest') return { sp: 'out', u: P.chest[0], v: P.chest[2], y: P.chest[1], r: 1.25 }
    if (t.kind === 'rope') { const g = grip(); return { sp: 'out', u: g[0], v: g[2], y: P.rope.top, r: 1.5, rise: 0.3 } }
    throw new Error(`no target ${t.kind}`)
  }
  const play = window.v2play = {
    walked: 0, searchMs: 0, falls: [], P, feet, face, inside: () => C.inside === c,
    counts: { wards: P.wards.length, books: P.books.length, doors: P.doors.length, ladders: P.ladders.length },
    /** Every step struck off since the last time allowed again: whether there were any. */
    forgive() { let n = 0; for (const q of cells.values()) if (q.bad?.size) { n += q.bad.size; q.bad = undefined } play.spared = (play.spared ?? 0) + n; return n > 0 && play.spared < 60 },
    /** Every cell by an opened ward or door asked again. */
    reopen(kind, i) {
      const w = kind === 'ward' ? P.wards[i] : P.dungeon.door
      for (const q of cells.values()) if (q.sp === 'in' ? Math.hypot(q.u - w.x, q.v - w.z) < 3 : P.doors.some((d) => d.ward === i && Math.hypot(q.u - d.ext.x, q.v - d.ext.z) < 3)) queue.push(q)
    },
    /** The way from here through the fewest doors to one of `list`: which one, or -1. With none, to the nearest door to somewhere not yet searched: -2. */
    plan(list) {
      for (let t = 0; t < 300 && p._fallTop !== null; t++) p.update(1 / 72, STILL)
      const start = here(), t = performance.now(); flood(); play.searchMs += performance.now() - t
      const goals = list.map(targetOf), from = new Map([[start, null]]), wait = new Set(queue)
      const goalAt = (q) => q.refused ? -1 : goals.findIndex((g) => q.sp === g.sp && Math.abs(q.y - g.y) < (g.rise ?? 1.3) && Math.hypot(q.u - g.u, q.v - g.v) < g.r && (!g.side || g.side(q)))
      let end = null, fresh = null, which = -1
      for (let ring = [start], next = []; ring.length && end === null; ring = next, next = []) {
        for (let i = 0; i < ring.length && end === null; i++) {
          const q = ring[i]
          if ((which = goalAt(q)) >= 0) { end = q; break }
          if (fresh === null && wait.has(q)) fresh = q
          for (const r of q.to) if (!takes(r) && !from.has(r) && !q.bad?.has(r)) { from.set(r, { q, gate: null }); ring.push(r) }
          for (const g of q.gates) if (!from.has(g.to)) { from.set(g.to, { q, gate: g }); next.push(g.to) }
        }
      }
      play.end = end
      if (end === null) { end = fresh; which = fresh === null ? -1 : -2 }
      play.path = []
      for (let q = end; q !== null && from.get(q) !== null; q = from.get(q).q) play.path.unshift({ cell: q, ...from.get(q) })
      return which
    },
    /** Walks the planned way up to its next door or ladder: `{ done }`, or `{ gate }` to be gone through on the clock. A step the search allowed and her legs do not is struck off: `{ snag }`. */
    go() {
      while (play.path.length) {
        const { cell, q, gate } = play.path.shift()
        if (gate !== null) {
          const [x, z] = world(...gate.at), f = gate.face ? world(gate.at[0] + gate.face[0] * 3, gate.at[1] + gate.face[1] * 3) : [x, z]
          face(f[0], p.rig.position.y + 1.6, f[1])
          play.landing = cell
          return { gate: `${gate.kind} ${gate.i}` }
        }
        if (!stepTo(cell.u, cell.v, 0.15) || Math.abs(feet().y - cell.y) > RISE) { (q.bad ??= new Set()).add(cell); return { snag: play.where() } }
      }
      return { done: true }
    },
    /** Whether she stands where the way ended a moment after it; if not (a chest's edge she slid up on), that spot is struck off. */
    settled() { const f = feet(), e = play.end, ok = Math.hypot(f.u - e.u, f.v - e.v) < 0.4 && Math.abs(f.y - e.y) < 0.25; if (!ok) e.refused = true; return ok },
    landed() { const f = feet(), l = play.landing; return f.sp === l.sp && Math.hypot(f.u - l.u, f.v - l.v) < 3 && Math.abs(f.y - l.y) < 1 },
    /** The fade after a door over, so she has her keys again. */
    clear: () => p.camera.children.every((o) => o.renderOrder !== 1e6 || !o.visible),
    where() { const f = feet(); return `${f.sp} ${f.u.toFixed(2)}, ${f.v.toFixed(2)} at ${f.y.toFixed(2)}` },
    aimLocal(sp, u, y, v) { const [x, z] = world(u, v); face(x, y + baseY(sp), z) },
    aimGem(i) { const m = c.wardSet.wards[i].gem.getWorldPosition(new V3()); face(m.x, m.y, m.z) },
    panel() { let m = null; C.scene.traverse((o) => { if (o.name === 'qa-rune-panel') m = o }); return m },
    panelOpen: () => play.panel().parent.visible,
    aimRune(k) {
      const m = play.panel(), q = m.geometry.parameters, cell = q.width / 6
      const at = m.localToWorld(new V3(-q.width / 2 + cell * ((k % 6) + 0.5), -q.height / 2 + cell * (k < 6 ? 1.5 : 0.5), 0))
      face(at.x, at.y, at.z)
    },
    /** Things lying within `r` m of local (u, y, v): [kind, world spot]. */
    lying(sp, [u, y, v], r) {
      const [x, z] = world(u, v), out = []
      C.scene.traverse((o) => { if (o.name === 'v2-items') for (const m of o.children) { const e = m.instanceMatrix.array, q = [e[12], e[13], e[14]]; if (Math.hypot(q[0] - x, q[1] - y - baseY(sp), q[2] - z) < r) out.push([m.name.slice(8), q]) } })
      return out
    },
    /** Whether a runebook is on screen by book `j`, wearing the atlas. */
    bookDrawn(j) {
      const b = P.books[j], [x, z] = world(b.at[0], b.at[2]), y = b.at[1] + baseY(b.roof ? 'out' : 'in')
      let ok = false
      C.scene.traverseVisible((o) => {
        if (o.name !== 'qa-runebooks' || o.material.uniforms.uRunes.value !== C.runes()) return
        for (let k = 0; k < o.count; k++) { const e = o.instanceMatrix.array, m = o.localToWorld(new V3(e[k * 16 + 12], e[k * 16 + 13], e[k * 16 + 14])); if (Math.hypot(m.x - x, m.y - y, m.z - z) < 0.3) ok = b.code.every((r, a) => o.geometry.getAttribute('aCode').array[k * 3 + a] === r) }
      })
      return ok
    },
    /** Each rune's share of its atlas cell inked. */
    ink() {
      const t = C.runes()
      if (t === null) return null
      const g = document.createElement('canvas'); g.width = t.image.width; g.height = t.image.height
      const x = g.getContext('2d'); x.drawImage(t.image, 0, 0)
      const w = g.width / 10
      return Array.from({ length: 10 }, (_, i) => { const d = x.getImageData(i * w, 0, w, g.height).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 128) n++; return +(n / (d.length / 4)).toFixed(3) })
    },
    aimRope() { const [u, y, v] = grip(); play.aimLocal('out', u, y, v) },
    /** What a click from where she stands and looks would meet, for a failure's message. */
    facing() {
      const e = p.camera.getWorldPosition(new V3()), d = p.camera.getWorldDirection(new V3()), talk = window.v2conversations
      return JSON.stringify({ at: play.where(), rope: !!C.ropeOn(e, d, 2), ropeFar: !!C.ropeOn(e, d, 9), down: C.ropesDown.has(s.id), ground: p.th === window.v2walk, inside: C.inside === c, holding: v2hands.holding('desk')?.kind ?? null, talking: talk.open, person: !!talk.aimed(e, d, 1), look: [d.x, d.y, d.z].map((q) => +q.toFixed(2)) })
    },
    /** What the search has covered, for a failure's message. */
    searched() {
      const by = { in: 0, out: 0 }, lv = new Set(), gates = new Set()
      for (const q of cells.values()) { if (q.to.length) { by[q.sp]++; lv.add(`${q.sp} ${Math.round(q.y)}`) } for (const g of q.gates) gates.add(`${g.kind} ${g.i} from ${q.sp}`) }
      const from = new Set([here()])
      for (const q of from) { for (const t of q.to) if (!takes(t)) from.add(t); for (const g of q.gates) from.add(g.to) }
      return JSON.stringify({ at: play.where(), fromHere: from.size, ...by, untried: queue.length, levels: [...lv], gates: [...gates] })
    },
  }
}

/** In the page: places on the roofs, as `v2play.lobs`, with a way { ux, uz } over a parapet she cannot walk and a teleport may cross. */
function findLobs() {
  const p = v2player, P = v2play.P, s = v2castles.sites.find((q) => v2castles.live.get(q.id)?.solids?.portals === P), c = Math.cos(s.yaw), n = Math.sin(s.yaw)
  const home = p.rig.position.clone(), lobs = v2play.lobs = []
  v2play.home = () => p.teleportTo(home.x, home.z, home.y)
  const clear = (x, z) => { const a = (x - s.x) * c - (z - s.z) * n, b = (x - s.x) * n + (z - s.z) * c; return [...P.ladders.map((l) => [l.hatch[0], l.hatch[2]]), ...P.doors.map((d) => [d.ext.x, d.ext.z])].every(([u, v]) => Math.hypot(a - u, b - v) > 1.8) }
  const roofs = [...P.ladders.map((l) => l.roof), ...P.doors.map((d) => d.out)].filter((r) => r[1] > 2)
  for (const [u, y, v] of roofs) spot: for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
    const a = u + i * 0.4, b = v + j * 0.4, x = s.x + a * c + b * n, z = s.z - a * n + b * c, h = v2walk.heightAt(x, z, s.y + y)
    if (Math.abs(h - s.y - y) > 0.1 || !v2walk.fits(x, z, h) || !clear(x, z)) continue
    p.teleportTo(x, z, h)
    for (let k = 0; k < 16; k++) for (const d of [2, 3, 4]) {
      const ux = Math.cos(k * Math.PI / 8), uz = Math.sin(k * Math.PI / 8), tx = x + ux * d, tz = z + uz * d, th = v2walk.heightAt(tx, tz, h)
      if (h - th < 1 || h - th > 18 || !clear(tx, tz) || !v2walk.fits(tx, tz, th) || p.dropsInSlot(tx, tz, th)) continue
      if (!p.vaults(tx, tz, th) || p.pathFrom(x, z, tx, tz, h, th)) continue
      lobs.push({ x, z, h, ux, uz })
      break spot
    }
  }
  v2play.home()
  return lobs.length
}

const profile = mkdtempSync(join(tmpdir(), 'castle-play-'))
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
let server = null, chrome = null, ws = null
const troubles = [], harms = [], snags = []
let stage = 'boot'
try {
  let url = arg('url', null)
  if (url === null) {
    const { createServer } = await import('vite')
    process.env.AURORA_HTTP = '1'
    server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 6390, strictPort: false, hmr: false, watch: null } })
    await server.listen()
    url = `http://127.0.0.1:${server.httpServer.address().port}/`
  }
  // The alarm outlives this script, so a killed run leaves no Chrome drawing.
  chrome = spawn('/usr/bin/perl', ['-e', 'alarm shift; exec @ARGV', '600', CHROME, '--headless=new', '--use-angle=metal', '--ignore-certificate-errors', '--mute-audio', '--no-first-run',
    `--window-size=${W},${H}`, '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' })
  process.on('exit', () => chrome.kill('SIGKILL'))
  const portFile = join(profile, 'DevToolsActivePort')
  const port = await until(() => existsSync(portFile) && Number(readFileSync(portFile, 'utf8').split('\n')[0]), 30000, 'Chrome')
  const page = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'), 10000, 'a page')
  ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  let id = 0
  const pending = new Map()
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.method === 'Runtime.exceptionThrown') troubles.push(`${stage}: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`)
    if (m.method === 'Runtime.consoleAPICalled') {
      const text = m.params.args.map((a) => a.value ?? a.description).join(' ')
      if (m.params.type === 'error' || m.params.type === 'assert') troubles.push(`${stage}: ${text}`)
      if (text.startsWith('[vitals]')) harms.push(`${stage}: ${text.slice(9)}`)
    }
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result) }
  }
  const send = (method, params = {}) => new Promise((res, rej) => { pending.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params })) })
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  const frames = (n) => run(`new Promise((r) => { let n = ${n}; const f = () => (n-- > 0 ? requestAnimationFrame(f) : r(0)); f() })`)
  const click = async () => {
    await frames(1)
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: W / 2, y: H / 2, button: 'left', clickCount: 1, pointerType: 'mouse' })
    await frames(2)
  }
  const key = (type, k, code) => send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) })
  const forward = async (done, ms, what) => {
    await key('keyDown', 'w', 'KeyW')
    try { await until(() => run(done), ms, what) } catch (err) { throw new Error(`${err.message}; she is now ${await run('v2play.where()')}`) } finally { await key('keyUp', 'w', 'KeyW') }
  }
  const shoot = async (name) => { if (SHOTS) writeFileSync(join(SHOTS, `${name}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')) }
  /** To the nearest of `list`, through every door and ladder on the way: which one, or -1 when she can walk to none. */
  const reach = async (...list) => {
    for (let tries = 0; tries < 80; tries++) {
      const which = await run(`v2play.plan(${JSON.stringify(list)})`)
      // A step struck off may be passable from another side: every one is tried again before she gives up.
      if (which === -1) { if (await run('v2play.forgive()')) continue; return -1 }
      const r = await run('v2play.go()')
      if (r.snag) { snags.push(r.snag); continue }
      if (r.done && which >= 0) { await frames(2); if (await run('v2play.settled()')) return which; continue }
      if (VERBOSE) console.log(`        ${((Date.now() - t0) / 1000).toFixed(0)}s ${stage}: ${r.gate} from ${await run('v2play.where()')}`)
      await forward('v2play.landed()', 15000, `${r.gate} to take her through, from ${await run('v2play.where()')}`)
      await run('new Promise((r) => { const f = () => (v2play.clear() ? r(0) : requestAnimationFrame(f)); f() })')
    }
    throw new Error(`80 tries at ${JSON.stringify(list)}, from ${await run('v2play.where()')}`)
  }
  const t0 = Date.now(), lap = (what) => console.log(`-- ${what} (${((Date.now() - t0) / 1000).toFixed(0)} s)`)
  await send('Runtime.enable'); await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false })
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${sealPage})()` })
  await send('Page.navigate', { url })
  await until(() => run(`!!document.getElementById('boot')?.classList.contains('gone') && !!window.v2castleFolk && !!window.v2hands`).catch(() => false), 45000, 'the world to boot').catch(async (err) => {
    throw new Error(`${err.message}: ${await run(`JSON.stringify({ at: location.href, boot: document.getElementById('boot')?.innerText, gone: document.getElementById('boot')?.className, folk: !!window.v2castleFolk, hands: !!window.v2hands })`)}`)
  })
  lap('booted')

  stage = 'approach'
  const site = await run(`(() => { const p = v2player.rig.position, s = [...v2castles.sites].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[${NTH}]; return s && { id: s.id, x: s.x, y: s.y, z: s.z, seed: s.seed } })()`)
  if (!site) throw new Error(`the world has no castle ${NTH}`)
  console.log(`castle ${site.id}, seed ${site.seed}`)
  await run(`(v2player.setFlying(true), v2player.rig.position.set(${site.x}, ${site.y + 60}, ${site.z}), 0)`)
  await until(() => run(`v2castles.live.get(${JSON.stringify(site.id)})?.state === 'ready'`), 60000, 'the castle to build')
  await until(() => run('v2castles.runes() !== null'), 60000, 'the runes: a picture one is cut from never came')
  await run(`(${installPlay})(${JSON.stringify(site.id)}).then(() => 0)`)
  const n = await run('v2play.counts'), ink = await run('v2play.ink()')
  console.log(`      ${JSON.stringify(n)}`)
  check(ink.every((v) => v > 0.02 && v < 0.95), 'every rune is drawn in the atlas', ink.join(' '))
  // Set down before a ground door, as the road brings her.
  await run(`(() => { const P = v2play.P, d = P.doors.filter((d) => d.ward < 0).sort((a, b) => a.ext.y - b.ext.y)[0], s = v2castles.live.get(${JSON.stringify(site.id)}).site
    const u = d.out[0], v = d.out[2]; v2player.setFlying(false)
    v2player.teleportTo(s.x + u * Math.cos(s.yaw) + v * Math.sin(s.yaw), s.z - u * Math.sin(s.yaw) + v * Math.cos(s.yaw), s.y + d.out[1]) })()`)
  await frames(5)
  await shoot('0-gate')

  stage = 'lob'
  const lobs = await run(`(${findLobs})()`)
  let lob = null
  // Where a lob comes down hangs on its pitch, so each place tries a few until one lands her over the parapet.
  for (let i = 0; i < lobs && !lob; i++) for (const slope of [0.3, 0, -0.3, -0.6, -1]) {
    await run(`(() => { const l = v2play.lobs[${i}]; v2player.teleportTo(l.x, l.z, l.h); v2play.face(l.x + l.ux * 3, l.h + 1.6 + ${slope * 3}, l.z + l.uz * 3) })()`)
    // The reach is whole again this long after the last landing.
    await sleep(1500)
    const hurt = harms.length
    await key('keyDown', 't', 'KeyT'); await frames(4)
    if (SHOTS) await shoot('lob-before')
    await key('keyUp', 't', 'KeyT'); await frames(5)
    const drop = await run(`(() => { const l = v2play.lobs[${i}], o = v2player.originPosition(); return Math.hypot(o.x - l.x, o.z - l.z) > 0.5 && l.h - o.y >= 1 && !v2player.pathFrom(l.x, l.z, o.x, o.z, l.h, o.y) ? l.h - o.y : 0 })()`)
    if (drop) { lob = { drop, hurt: harms.slice(hurt) }; break }
  }
  check(lob !== null, 'a teleport takes her over a parapet to the level below', lob ? `${lob.drop.toFixed(1)} m down` : `${lobs} places tried`)
  if (lob) {
    check((lob.hurt.length > 0) === lob.drop > 4, 'and the fall hurts only past 4 m', `${lob.drop.toFixed(1)} m; ${lob.hurt.join('; ') || 'unhurt'}`)
    await shoot('lob-after')
    const l = await run('v2play.lobs[0]')
    await run(`(v2player.teleportTo(${l.x}, ${l.z}, ${l.h}), v2play.face(${l.x + l.ux * 3}, ${l.h + 1.6}, ${l.z + l.uz * 3}), 0)`); await frames(5)
    await key('keyDown', ' ', 'Space'); await key('keyUp', ' ', 'Space'); await frames(3)
    const at = await run('[v2player.originPosition().x, v2player.originPosition().z, v2player.flying]')
    check(at[2] && Math.hypot(at[0] - l.x, at[1] - l.z) < 0.3, 'Space at a parapet only starts her flying')
    await run('(v2player.setFlying(false), 0)')
  }
  await run('v2play.home()'); await frames(5)

  // Wards, each on the nearest unspent book's code.
  const fov = await run('v2player.camera.fov'), open = new Set(), spent = new Set(), read = new Set()
  let undrawn = []
  while (open.size < n.wards) {
    stage = `ward ${open.size + 1} of ${n.wards}`
    const books = [...Array(n.books).keys()].filter((j) => !spent.has(j)), gems = [...Array(n.wards).keys()].filter((i) => !open.has(i))
    const book = books[await reach(...books.map((i) => ({ kind: 'book', i })))] ?? -1
    if (book < 0) throw new Error(`${open.size} wards open and no unspent runebook in reach: ${await run('v2play.searched()')}`)
    await run(`(() => { const b = v2play.P.books[${book}]; v2play.aimLocal(b.roof ? 'out' : 'in', b.at[0], b.at[1], b.at[2]) })()`)
    await frames(4)
    read.add(book)
    if (!(await run(`v2play.bookDrawn(${book})`))) undrawn.push(book)
    if (SHOTS) {
      await run('(v2player.camera.fov = 14, v2player.camera.updateProjectionMatrix())'); await frames(3)
      await shoot(`book-${book}`)
      await run(`(v2player.camera.fov = ${fov}, v2player.camera.updateProjectionMatrix())`)
    }
    const ward = gems[await reach(...gems.map((i) => ({ kind: 'gem', i })))] ?? -1
    if (ward < 0) throw new Error(`${open.size} wards open and no shut one's gem in reach: ${await run('v2play.searched()')}`)
    const code = await run(`v2play.P.books[${book}].code`)
    const cast = async (runes) => {
      for (let k = 0; k < 4 && !(await run('v2play.panelOpen()')); k++) { await run(`v2play.aimGem(${ward})`); await click() }
      if (!(await run('v2play.panelOpen()'))) throw new Error(`a click on ward ${ward}'s gem opens no rune panel, from ${await run('v2play.where()')}`)
      if (open.size === 0) await shoot('panel')
      for (const r of runes) { await run(`v2play.aimRune(${r})`); await click() }
      if (await run('v2play.panelOpen()')) throw new Error(`three runes pressed at ward ${ward} and the panel is still open`)
      return run(`(v2castles.inside.solids.it.open & ${1 << ward}) !== 0`)
    }
    if (open.size === 0) {
      const wrong = [code[1], code[0], code[2]], codes = await run('v2play.P.books.map((b) => b.code.join())')
      if (codes.includes(wrong.join())) throw new Error('pick another wrong code')
      const was = harms.length, opened = await cast(wrong)
      check(!opened && harms.length === was + 1 && harms.at(-1).includes('ward: -'), 'a wrong code leaves the ward shut and hurts her', harms.at(-1))
      await frames(3)
    }
    if (!(await cast(code))) throw new Error(`book ${book}'s code did not open ward ${ward}`)
    if (await run(`v2castles.inside.wardSet.books[${book}].live`)) throw new Error(`book ${book} is not spent on ward ${ward}`)
    open.add(ward); spent.add(book)
    await run(`v2play.reopen('ward', ${ward})`)
    lap(`ward ${ward} opened on book ${book}'s code`)
  }
  check(open.size === n.wards, 'she opens every ward, each on a runebook she walked to and read', `${open.size} wards`)
  check(!undrawn.length, 'every runebook she reads is drawn with its runes', undrawn.join(' '))

  /** Everything lying at `spot` picked up and stowed: the kinds taken. */
  const loot = async (sp, spot, want) => {
    const got = []
    await until(() => run(`v2play.lying('${sp}', ${JSON.stringify(spot)}, 1).length >= ${want}`), 10000, `${want} things to lie there`)
    for (let tries = 0; tries < 12; tries++) {
      const [thing] = await run(`v2play.lying('${sp}', ${JSON.stringify(spot)}, 1)`)
      if (!thing) return got
      await run(`(v2play.face(${thing[1].join()}), 0)`)
      await click()
      const kind = await run(`v2hands.holding('desk')?.kind ?? null`)
      if (kind === null) continue
      got.push(kind)
      await key('keyDown', 'v', 'KeyV'); await key('keyUp', 'v', 'KeyV')
      await until(() => run(`v2hands.holding('desk') === null`), 3000, `the ${kind} to go in her pack`)
      if (kind === 'key') return got
    }
    throw new Error(`took ${got.join(', ') || 'nothing'} and something still lies there`)
  }
  const D = await run('v2play.P.dungeon')
  stage = 'dungeon'
  check(await reach({ kind: 'lock' }) === 0, "she can walk to the dungeon's door")
  await run(`v2play.aimLocal('in', ${D.door.x}, ${D.door.y + 1.6}, ${D.door.z})`)
  await key('keyDown', 'w', 'KeyW'); await sleep(1500); await key('keyUp', 'w', 'KeyW')
  check(!(await run('v2castles.inside.solids.it.unlocked')), 'without the key it stays locked')
  check(await reach({ kind: 'key' }) === 0, "she can walk to the dungeon's key")
  check((await loot('in', D.key, 1)).includes('key'), 'and pick it up')
  await reach({ kind: 'lock' })
  await run(`v2play.aimLocal('in', ${D.door.x}, ${D.door.y + 1.6}, ${D.door.z})`)
  await forward('v2castles.inside.solids.it.unlocked', 15000, 'the key to open the dungeon')
  await run(`v2play.reopen('dungeon')`)
  check(await reach({ kind: 'hoard' }) === 0, "with it the door opens and she can walk to the dungeon's chest")
  await shoot('dungeon-chest')
  const hoard = await loot('in', D.chest, 2)
  check(hoard.includes('coin') && hoard.length === 2, 'and empty it', hoard.join(', '))
  lap('dungeon done')

  stage = 'summit'
  check(await reach({ kind: 'chest' }) === 0, 'she can climb to the summit')
  await shoot('summit')
  const chest = await run('v2play.P.chest'), prize = await loot('out', [chest[0], chest[1] + 0.2, chest[2]], 3)
  check(prize.includes('coin') && prize.length >= 3, 'and empty its chest', prize.join(', '))
  const pull = async () => {
    if (await reach({ kind: 'rope' }) !== 0) throw new Error('she cannot walk to the rope')
    await run('v2play.aimRope()')
    await click()
  }
  await pull()
  const loose = await run(`v2castles.ropesDown.has(${JSON.stringify(site.id)})`)
  check(loose, 'a click lets the rope down', loose ? '' : await run('v2play.facing()'))
  await shoot('rope')
  const top = await run('v2play.feet().y')
  await pull()
  await until(() => run('v2player.held'), 5000, 'her to take hold of the rope')
  await until(() => run('!v2player.held && v2player.standY !== null'), 60000, 'the rope to bring her down')
  const down = await run(`(() => { const o = v2player.originPosition(); return { y: v2play.feet().y, over: o.y - v2walk.heightAt(o.x, o.z, o.y) } })()`)
  check(top - down.y > 10 && Math.abs(down.over) < 0.3, 'and it brings her to the ground', `${(top - down.y).toFixed(0)} m down`)
  await shoot('ground')
  lap(`walked ${(await run('v2play.walked')).toFixed(0)} m, ${(await run('v2play.searchMs') / 1000).toFixed(0)} s of it spent searching the floor`)
  const falls = await run('v2play.falls')
  check(!falls.length, 'she never falls on the way', falls.join('; '))
  console.log(`      ${snags.length} steps the search allowed that she could not walk, each walked round`)
} catch (err) {
  check(false, `${stage}: ${err.message}`)
  if (SHOTS && ws) console.log(err.stack)
} finally {
  if (harms.length) console.log(`      hurt: ${harms.join(' | ')}`)
  check(!harms.some((h) => / 0 left/.test(h)), 'she lives')
  check(!troubles.length, 'the page throws and logs no error', [...new Set(troubles)].slice(0, 5).join('\n        '))
  if (ws) ws.close()
  if (chrome) chrome.kill('SIGKILL')
  if (server) await server.close()
  await sleep(300)
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
