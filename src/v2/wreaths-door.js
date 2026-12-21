// Door wreaths (design/50-christmas.md): boughs cut with the knife, a wreath made of them, the doors it hangs on. Pure rules; the hung ones are drawn in the ornaments' pool (christmas.js).
import { hash32 } from '../sim/score.js'

export const BOUGHS_PER_WREATH = 3
export const VARIANTS = 4
/** A hung wreath, metres: its middle over the sill and off the door face, how near the door she must drop it, how far its mesh and its card draw, how flat it is pressed, how far each variant hangs askew (radians), and how many the world holds. */
export const WREATH = { height: 1.7, out: 0.11, reach: 2.2, near: 40, far: 400, flat: 0.55, askew: 0.07, cap: 96 }

/** Whether `boughs` make a wreath, and how many are left over. */
export const canMake = (boughs) => boughs >= BOUGHS_PER_WREATH
export const wreathId = (town, door) => `w:${town}.${door}`

/** How askew a wreath hangs on town `town` door `door`, rolled from the door. */
export const variantFor = (town, door) => hash32(town, door, 0x77726561) % VARIANTS
/** The lasting entry's data for a wreath in `skin` (its record's `attrs.aSkin`, a layer of wreath-skins.webp) on that door. */
export const wreathData = (town, door, skin) => [variantFor(town, door), skin]

/** `[town, door]` from a lasting id `w:<town>.<door>`; throws on any other id. */
export function parseWreathId(id) {
  const m = /^w:(\d+)\.(\d+)$/.exec(id)
  if (m === null) throw new Error(`wreaths-door: not a wreath id: ${id}`)
  return [Number(m[1]), Number(m[2])]
}

/** Where a wreath hangs on `door` ({ x, y, z, nx, nz }: the sill and its outward normal, main.js townDoor): the ring's centre, the yaw that turns its face out and `variant`'s tilt. */
export function hangPlace(door, variant = 0) {
  return { x: door.x + door.nx * WREATH.out, y: door.y + WREATH.height, z: door.z + door.nz * WREATH.out, yaw: Math.atan2(door.nx, door.nz), tilt: (variant - (VARIANTS - 1) / 2) * WREATH.askew }
}

/**
 * The door a wreath dropped at `p` ({ x, y, z }) hangs on: the nearest of `doors` (`{ key, t, i, x, y, z, nx, nz }`) within WREATH.reach of its sill, in front of it, that is not in `hung` (a Set of keys). Ties go to the lower key, so every client picks alike. Null when none.
 */
export function doorFor(p, doors, hung) {
  let best = null
  let bestD = WREATH.reach
  for (const d of doors) {
    if (hung.has(d.key) || Math.abs(p.y - d.y) > 2.5) continue
    const dx = p.x - d.x
    const dz = p.z - d.z
    if (dx * d.nx + dz * d.nz < -0.3) continue
    const dist = Math.hypot(dx, dz)
    if (dist < bestD || (dist === bestD && best !== null && d.key < best.key)) {
      best = d
      bestD = dist
    }
  }
  return best
}
