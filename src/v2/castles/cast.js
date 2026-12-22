// Who lives in a castle and where each stands (design/44-castles.md §Garrison), from its layout alone: worked out in the castle
// worker (plan.js) and drawn by render/castle-folk.js. Three-free.
import { CASTLE } from './layout.js'
import { courtProps, roomPlan, roomProps } from './furnish.js'
import { toLocal } from '../layers/castles.js'
import { RAMP_END, rampAt } from './solids.js'

// Clear metres round a chamber stand: from a prop's footprint, and from a portal; and how far off the summit's centre its guard stands.
// `gate` is a gate guard's clear metres from the ramp's edge, its bevel included.
export const STAND = { clear: 0.45, portal: 1.4, lore: 1.2, gate: 1 }

// Who is inside: their body, the chamber roles they may stand in (first found), what they stand by, and their clip.
const INSIDE = [
  { who: 'lord', body: 'jarlsthane', rooms: ['throne'], by: 'dais', clip: 'idle' },
  { who: 'steward', body: 'skald', rooms: ['throne'], by: 'steward', clip: 'talk-gesture' },
  { who: 'cook', body: 'farmer', rooms: ['hall'], by: ['hearth', 'oven', 'cauldron'], clip: 'gather' },
  { who: 'maid', body: 'innkeeper', rooms: ['hall'], by: ['longtable'], clip: 'idle' },
  { who: 'servant', body: 'shepherd', rooms: ['library', 'hall'], by: ['dresser', 'shelf', 'longtable', 'table'], clip: 'gather' },
  { who: 'servant', body: 'herbalist', rooms: ['bedchamber', 'guest'], by: ['fourposter', 'wardrobe', 'bed'], clip: 'gather' },
  { who: 'servant', body: 'healer', rooms: ['pantry', 'cellar', 'store', 'granary'], by: ['barrel', 'sacks', 'grain', 'cask'], clip: 'gather' },
  { who: 'guard', body: 'guard', rooms: ['barracks', 'armoury', 'guard'], by: ['rack', 'anvil', 'grind', 'bunk'], clip: 'idle' },
  { who: 'guard', body: 'guard', rooms: ['treasury', 'bedchamber'], by: ['chest', 'fourposter', 'table'], clip: 'idle' },
]
const WALL_GUARDS = ['shieldmaiden', 'battlemage', 'guard']
const GATE_GUARDS = ['guard', 'shieldmaiden']
const TRAVELLERS = ['hunter', 'trapper']
// Props a stand may overlap: flat on the floor, or on the wall above head height.
const UNDERFOOT = new Set(['rug', 'carpet', 'chandelier', 'sconce', 'banner', 'tapestry', 'herbs', 'hams', 'chains', 'shields'])

const SH = CASTLE.storey * CASTLE.tall
const frame = (o, u, v) => [o.x + u * Math.cos(o.yaw) + v * Math.sin(o.yaw), o.z - u * Math.sin(o.yaw) + v * Math.cos(o.yaw)]
export const facing = (nx, nz) => Math.atan2(-nz, nx)

/** A stand in chamber `c` of the props `props`: the clear floor point nearest `want` (interior [x, z]), kept from `taken`. */
function standIn(c, props, taken, want) {
  const [x0, z0, x1, z1] = c.rect, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, near = props.filter((o) => o.k === c.k && !UNDERFOOT.has(o.kind))
  let best = null, bestD = Infinity
  for (let x = x0 + 0.5; x <= x1 - 0.5; x += 0.25) for (let z = z0 + 0.5; z <= z1 - 0.5; z += 0.25) {
    if (c.round && Math.hypot(x - cx, z - cz) > (x1 - x0) / 2 - 0.6) continue
    if (c.portals.some((p) => Math.hypot(p[0] - x, p[1] - z) < STAND.portal)) continue
    if (taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < 1.1)) continue
    if (near.some((o) => {
      const dx = x - o.x, dz = z - o.z, u = dx * Math.cos(o.yaw) - dz * Math.sin(o.yaw), v = dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw)
      return Math.hypot(Math.max(0, Math.abs(u) - o.w / 2), Math.max(0, Math.abs(v) - o.d / 2)) < STAND.clear
    })) continue
    const d = Math.hypot(x - want[0], z - want[1])
    if (d < bestD) { bestD = d; best = [x, z] }
  }
  return best
}

/** The inside cast of `lay`, in interior metres: `{ who, body, clip, x, y, z, h, room }`, h the local heading, room its chamber. */
export function insideCast(lay) {
  const { chambers } = roomPlan(lay), props = roomProps(lay), taken = [], out = []
  for (const p of INSIDE) {
    const c = p.rooms.map((r) => chambers.find((q) => q.role === r)).find((q) => q !== undefined)
    if (c === undefined) continue
    const y = c.k * SH, mine = props.filter((o) => o.k === c.k && o.x > c.rect[0] && o.x < c.rect[2] && o.z > c.rect[1] && o.z < c.rect[3])
    const dais = mine.find((o) => o.kind === 'dais')
    if (p.by === 'dais' && dais !== undefined) {
      // On the dais at the throne's side, looking down the hall.
      const [x, z] = frame(dais, Math.min(1, dais.w / 2 - 0.35), -0.2)
      out.push({ ...p, x, y: y + 0.3, z, h: facing(Math.sin(dais.yaw), Math.cos(dais.yaw)), room: c })
      taken.push([x, z])
      continue
    }
    let want = [(c.rect[0] + c.rect[2]) / 2, (c.rect[1] + c.rect[3]) / 2], look = null
    if (p.by === 'steward' && dais !== undefined) { want = frame(dais, 0, dais.d / 2 + 1.4); look = [dais.x, dais.z] }
    else if (Array.isArray(p.by)) {
      const o = mine.filter((q) => p.by.includes(q.kind)).sort((a, b) => Math.hypot(a.x - want[0], a.z - want[1]) - Math.hypot(b.x - want[0], b.z - want[1]))[0]
      if (o !== undefined) { want = frame(o, 0, o.d / 2 + 0.55); look = [o.x, o.z] }
    }
    const at = standIn(c, props, taken, want)
    if (at === null) continue
    taken.push(at)
    const [lx, lz] = look === null ? [want[0] + 1, want[1]] : look
    out.push({ ...p, x: at[0], y, z: at[1], h: look === null ? facing(Math.cos(lay.seed), Math.sin(lay.seed)) : facing(lx - at[0], lz - at[1]), room: c })
  }
  return out
}

/** Where gate guard `i` stands beside `ramp` (as solids.js has them), `t` m out of its door: castle-local [x, z]. */
function besideRamp(ramp, i, t) {
  const u = (i ? 1 : -1) * (rampAt(ramp, t).hw + STAND.gate), out = ramp.side * t
  return ramp.axis === 'x' ? [ramp.x + out, ramp.z + u] : [ramp.x + u, ramp.z + out]
}

/** Gate guard `q` of an outsideCast moved to the ramp's foot, where it meets the ground: `ground(x, z)` is castle-local, as its y is. */
export function atRampFoot(q, ground) {
  const { ramp, i } = q.gate, clear = (t) => rampAt(ramp, t).top - Math.max(...[0, 1].map((k) => ground(...besideRamp(ramp, k, t))))
  // From the foot on level ground outward, for a hill that falls away.
  let t = 3.5
  while (t < RAMP_END - 1 && clear(t) > 0) t += 0.25
  const [x, z] = besideRamp(ramp, i, t)
  return { ...q, x, y: ground(x, z), z }
}

/** The outside cast of `lay` but its travellers, in exterior metres, heights unset but the summit guard's: on the longest wall walks
 * a guard pacing `{ path: [[x, z], [x, z]] }` (or on one cell, standing to look out), and gate, well and summit stands. A gate guard's is for level ground: atRampFoot. */
export function outsideCast(lay) {
  const out = [], span = (n) => Math.max(n.sec.w, n.sec.d)
  const walks = lay.nodes.filter((n) => n.kind === 'walk').sort((p, q) => span(q) - span(p))
  walks.slice(0, WALL_GUARDS.length).forEach((n, i) => {
    const s = n.sec, a = [lay.X(s.x0), lay.Z(s.z0)], b = [lay.X(s.x0 + s.w), lay.Z(s.z0 + s.d)], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const alongX = s.w > s.d, half = (alongX ? b[0] - a[0] : b[1] - a[1]) / 2 - 1.5
    if (half < 1) { out.push({ who: 'watch', body: WALL_GUARDS[i], clip: 'idle', x: mid[0], z: mid[1], h: facing(mid[0], mid[1]) }); return }
    const path = alongX ? [[mid[0] - half, mid[1]], [mid[0] + half, mid[1]]] : [[mid[0], mid[1] - half], [mid[0], mid[1] + half]]
    out.push({ who: 'watch', body: WALL_GUARDS[i], clip: 'walk', path, x: mid[0], z: mid[1], h: 0 })
  })
  const door = lay.edges.find((e) => e.a.kind === 'entry').doors[0], ramp = { x: door.x, z: door.z, axis: door.axis, side: door.side, hw: door.w / 2 }
  const h = door.axis === 'x' ? facing(door.side, 0) : facing(0, door.side)
  GATE_GUARDS.forEach((body, i) => {
    const { y, ...stand } = atRampFoot({ who: 'gate', body, clip: 'idle', gate: { ramp, i }, h }, () => -CASTLE.raise)
    out.push(stand)
  })
  // The summit guard, on the side of the chest farthest from the rope and the way up, looking out. The chest can stand off the
  // middle of a small round lookout, so a spot must lie 0.6 m inside its outer face.
  const summit = lay.nodes.find((n) => n.kind === 'summit'), [sx, sy, sz] = summit.pos, rope = lay.edges.find((e) => e.rope).rope
  const sec = summit.sec, cx = (lay.X(sec.x0) + lay.X(sec.x0 + sec.w)) / 2, cz = (lay.Z(sec.z0) + lay.Z(sec.z0 + sec.d)) / 2
  const hx = (lay.X(sec.x0 + sec.w) - lay.X(sec.x0)) / 2 - 0.6, hz = (lay.Z(sec.z0 + sec.d) - lay.Z(sec.z0)) / 2 - 0.6
  const onFloor = (x, z) => (sec.round ? Math.hypot(x - cx, z - cz) <= hx : Math.abs(x - cx) <= hx && Math.abs(z - cz) <= hz)
  const keep = [[rope.x, rope.z]]
  for (const e of lay.edges) {
    if (e.a !== summit && e.b !== summit) continue
    // The hatch, and where solids.js portals sets her off it: spotNear's first bearing 1.2 m out, fanning from the castle's middle,
    // clear of the chest.
    if (e.ladder) {
      const { x, z } = e.ladder, a0 = Math.atan2(-z, -x)
      const off = Array.from({ length: 16 }, (_, i) => a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8).map((a) => [x + Math.cos(a) * 1.2, z + Math.sin(a) * 1.2])
      const land = off.find(([px, pz]) => onFloor(px, pz) && Math.hypot(px - sx, pz - sz) > 0.7)
      if (land === undefined) throw new Error(`castle ${lay.seed}: no landing off the summit hatch`)
      keep.push([x, z], land)
    }
    if (e.kind === 'step') keep.push([e.pts[1][0], e.pts[1][2]])
    for (const d of e.doors) if (Math.abs(d.y - (sy - 0.4)) < 0.1) keep.push([d.x, d.z])
  }
  const clear = ([ux, uz]) => Math.min(...keep.map(([x, z]) => Math.hypot(sx + ux * STAND.lore - x, sz + uz * STAND.lore - z)))
  const bearings = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]).filter(([ux, uz]) => onFloor(sx + ux * STAND.lore, sz + uz * STAND.lore))
  if (!bearings.length) throw new Error(`castle ${lay.seed}: no floor for the summit guard`)
  const [ux, uz] = bearings.reduce((a, b) => (clear(b) > clear(a) ? b : a))
  out.push({ who: 'lore', body: 'guard', clip: 'idle', x: sx + ux * STAND.lore, y: sy - 0.4, z: sz + uz * STAND.lore, h: facing(ux, uz) })
  const well = courtProps(lay).find((o) => o.kind === 'well')
  if (well !== undefined) out.push({ who: 'yard', body: 'woodcutter', clip: 'gather', x: well.x + 1.35, z: well.z, h: facing(-1, 0) })
  return out
}

/** The travellers along `trail` ([[x, y, z, w]] world, or null for none) from `site`, who come after its outsideCast. */
export function travellers(site, trail) {
  if (trail === null) return []
  const pts = trail.map((p) => { const [x, z] = toLocal(site, p[0], p[2]); return [x, p[1] - site.y, z] })
  return TRAVELLERS.map((body, i) => ({ who: 'traveller', body, clip: 'walk', trail: pts, offset: i * 0.5, x: pts[0][0], z: pts[0][2], h: 0 }))
}
