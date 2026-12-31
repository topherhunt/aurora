// A flame that burns her, told to the room as one anchor (creature-net.js) so everyone sees her flash red and hears the hit.
import { SINGE } from './singe.js'

export class PeerBurns {
  /** `struck(id)`: the peer `id` has just been burned. */
  constructor(struck) {
    this.struck = struck
    this.outbox = []
  }

  /** She, `tag` to the room (hands.js), was burned at `now`, her head at `at`. */
  burned(tag, now, at) {
    this.outbox.push([`hu:${tag}`, now, at.x, at.y, at.z, 0, -1, 'burn', null])
  }

  pending(into) {
    for (const a of this.outbox) into.push(a)
    this.outbox.length = 0
    return into
  }

  /** The room hands a newcomer each player's last burn, however old: only one still flashing counts. */
  apply(anchor, now) {
    if (now - anchor[1] < SINGE.pulse) this.struck(anchor[8])
  }
}
