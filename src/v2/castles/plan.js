// What the main thread needs of a castle's layout, worked out once in the castle worker and posted as plain data: the layout itself,
// its room plan, its cast, what lights its rooms, and its dungeon's corners. The main thread never lays a castle out as she plays.
import { openLayout, packLayout } from './layout.js'
import { roomPlan, seatRoomPlan } from './furnish.js'
import { insideCast, outsideCast } from './cast.js'
import { roomLights } from './light.js'
import { dungeonLights } from './dungeon-mesh.js'
import { castleSpot, ghostSpot } from '../hideout-spot.js'

/** `{ lay, rooms, inside, outside, lights: { rooms, dungeon }, hideout, ghost }` of layout `lay` (cast.js, light.js, hideout-spot.js). */
export const castlePlan = (lay) => ({
  lay: packLayout(lay), rooms: roomPlan(lay), inside: insideCast(lay), outside: outsideCast(lay),
  lights: { rooms: roomLights(lay), dungeon: dungeonLights(lay) }, hideout: castleSpot(lay), ghost: ghostSpot(lay),
})

/** A posted castlePlan with its layout's functions back. */
export function openPlan(plan) {
  const lay = openLayout(plan.lay)
  seatRoomPlan(lay, plan.rooms)
  return { ...plan, lay }
}
