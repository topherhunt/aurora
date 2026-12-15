// Bones in a cave: PER_CAVE deer skeletons (CaveRoom.layBones) and as many sleeping bone drakes (bone-drakes.js, on the
// world `caveWorld` makes), one to a chamber or cavern. Seeded apart from placeProps, so the cave's props stay where they
// were. A drake's site keeps the floor its ring walks clear, level and dry; a skeleton's only the floor it lies on.

import THREE from '../../three-instance.js'
import { mulberry32 } from '../../sim/mathx.js'
import { keyHash } from '../../sim/score.js'
import { columnAt } from '../caves/props.js'
import { reliefAt } from '../caves/graph.js'
import { place } from '../loot.js'
import { RING_PER_M } from './bone-drakes.js'
import { RIBCAGE, SKELETON_LENGTH, boneTint } from './bones.js'
import { TORCH_GAIN } from './cave-room.js'
import { wet } from './stalkers.js'
import { CaveWalk } from '../caves/walk.js'
import { Pather } from '../pathing.js'
import { shapeAt } from '../walk.js'

const PER_CAVE = 3
// Spots tried in a room for one kind.
const TRIES = 24
// The disc kept clear, per metre of its length: a drake's ring and half its length more, a skeleton's half its length;
// level within LEVEL_M, with HEAD_K of its length plus HEAD_M of headroom, and no arrival spot within DOOR_M of it.
const CLEAR_K = { drake: RING_PER_M + 0.6, skeleton: 0.6 }
const LEVEL_M = 0.45
const HEAD_K = 0.6
const HEAD_M = 0.3
const DOOR_M = 3
// A room's floor sags up to FLOOR_M under its relief in a dish.
const FLOOR_M = 1.5
// Metres apart, flat: a cave's ground answers for the site nearest, so no two discs may meet on any floor.
const SPACING = 2 * CLEAR_K.drake * SKELETON_LENGTH[1] + 1

/** The cave's sites, cave-local: [{ i, x, y, z, yaw, length, rest, drake }], `y` the floor. Pure in the plan. */
export function boneSites(plan) {
  const rand = mulberry32(plan.seed ^ 0xb04e5)
  const rooms = plan.graph.nodes.filter((n) => n.kind === 'chamber' || n.kind === 'cavern')
  for (let i = rooms.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rooms[i], rooms[j]] = [rooms[j], rooms[i]]
  }
  const sites = []
  let drakes = 0, skeletons = 0
  // A room tries for whichever is behind; a drake, needing the most floor, first, and a skeleton only while it would not lead.
  for (const n of rooms) {
    if (drakes >= PER_CAVE && skeletons >= PER_CAVE) break
    const rest = rand(), yaw = rand() * 2 * Math.PI, size = rand()
    const kinds = drakes <= skeletons ? [true, false] : [false, true]
    for (const drake of kinds) {
      if (drake ? drakes >= PER_CAVE : skeletons >= PER_CAVE || skeletons > drakes) continue
      const s = siteIn(plan, sites, n, rand, size, drake)
      if (s === null) continue
      sites.push({ i: sites.length, ...s, yaw, rest, drake })
      if (drake) drakes++
      else skeletons++
      break
    }
  }
  return sites
}

/** The skeletons a cave lays (boneSites' rows that are no drake's) as a body layer of its walk (CaveWalk.addBody), each its ribcage; `bank` the bones' mesh bank. */
export function caveRibs(rows, bank, oy) {
  const v = bank.variants.find((b) => b.kind === 'skeleton')
  if (v === undefined) throw new Error('caveRibs: the bones\' bank has no skeleton')
  const ribs = rows.map((b) => ({ x: b.x, y: b.y + oy, z: b.z, yaw: b.yaw, k: b.length / v.long }))
  return {
    bodyAt(x, z, pad, out, skip, walk) {
      for (const b of ribs) if (walk.level(b.y, b.y + v.height * b.k) && shapeAt(x, z, b.x, b.z, b.yaw, b.k, RIBCAGE, pad, out) !== null) return out
      return null
    },
  }
}

// A spot in room n clear for one, its length shrinking from `size` of the span to the least over the tries; or null.
function siteIn(plan, sites, n, rand, size, drake) {
  for (let t = 0; t < TRIES; t++) {
    const a = rand() * 2 * Math.PI, rho = 0.55 * Math.sqrt(rand())
    const lx = Math.cos(a) * rho * n.rx, lz = Math.sin(a) * rho * n.rz, c = Math.cos(n.rot), s = Math.sin(n.rot)
    const x = n.x + lx * c - lz * s, z = n.z + lx * s + lz * c
    const length = SKELETON_LENGTH[0] + (SKELETON_LENGTH[1] - SKELETON_LENGTH[0]) * size * (1 - t / (TRIES - 1))
    const y = clearAt(plan, sites, x, z, n.y + reliefAt(n, x, z), length, drake)
    if (y !== null) return { x, y, z, length }
  }
  return null
}

// The floor at (x, z) if a disc round it is clear for a `length` m drake or skeleton, else null; the floor as props.js stands on it.
function clearAt(plan, sites, x, z, base, length, drake) {
  const { field } = plan, R = CLEAR_K[drake ? 'drake' : 'skeleton'] * length
  if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < SPACING)) return null
  const col = columnAt(field, x, z, base + 1.2)
  if (col === null || col.floor < base - FLOOR_M) return null
  const y = col.floor
  if (plan.doors.some((d) => Math.hypot(d.x - x, d.z - z) < R + DOOR_M)) return null
  if (plan.props.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < R + o.r && o.y1 > y - 0.5 && o.y0 < y + 3)) return null
  for (const r of [0, R / 3, (2 * R) / 3, R]) {
    const n = r === 0 ? 1 : Math.ceil((2 * Math.PI * r) / 1.5)
    for (let k = 0; k < n; k++) {
      const px = x + Math.cos((k / n) * 2 * Math.PI) * r, pz = z + Math.sin((k / n) * 2 * Math.PI) * r
      const p = columnAt(field, px, pz, y + 1.2)
      if (p === null || Math.abs(p.floor - y) > LEVEL_M || p.roof - p.floor < HEAD_K * length + HEAD_M) return null
      if (wet(plan, px, p.floor, pz)) return null
    }
  }
  return y
}

/** The BoneDrakes world of a cave at world height `oy`: its drake sites' homes, their ground the floor of the site nearest, `colour(site)` the floor's linear colour there. Each is tinted as the skeletons CaveRoom lays are, times the TORCH_GAIN their shader has and a drake's material lacks. */
export function caveWorld(plan, oy, sites, colour) {
  const drakes = sites.filter((s) => s.drake)
  const tag = (plan.seed >>> 0).toString(36)
  const at = place('b', keyHash(`bc:${tag}`))
  const homes = new Map()
  let pather = null
  for (const s of drakes) {
    const key = `bd:c${tag}-${s.i}`
    homes.set(key, { key, i: s.i, x: s.x, z: s.z, yaw: s.yaw, length: s.length, rest: s.rest, tint: boneTint(colour(s), new THREE.Color()).multiplyScalar(TORCH_GAIN).toArray() })
  }
  const nearest = (x, z) => {
    let best = null, bd = Infinity
    for (const s of drakes) {
      const d = (s.x - x) ** 2 + (s.z - z) ** 2
      if (d < bd) { bd = d; best = s }
    }
    if (best === null) throw new Error('caveWorld: the ground asked of a cave with no drakes')
    return best
  }
  return {
    homes,
    ground: {
      heightAt(x, z) {
        const p = columnAt(plan.field, x, z, nearest(x, z).y + 1.2)
        return p === null ? NaN : p.floor + oy
      },
    },
    water: { isSubmerged: (x, z, y) => wet(plan, x, y - oy, z) },
    wakeBit: (h) => ({ place: at, bit: h.i }),
    // Its own walk, whose hintY is the pather's to set; made for the first drake a player leads.
    get pather() {
      if (pather === null) pather = new Pather(new CaveWalk(plan.field, plan.graph, plan.props.obstacles, oy), { wet: (x, z, y) => wet(plan, x, y - oy, z) })
      return pather
    },
  }
}
