// The surface she walks on, which is not the height field alone: a boulder is
// ground too. This is the object Player holds as its terrain, and the one the
// teleport arc flies against, so the two agree by construction about what can
// be stood on.
//
// heightAt is the field lifted to the top of any rock over the point, and
// slopeAt is taken off THAT, which is the whole collision model for stone: a
// rock's side is a step in the height, the slope limiter reads it as a wall
// too steep to climb, and its top is a surface with a slope like any other. A
// rock she can scramble onto is one whose top is within WALK.reach, exactly
// the rule the ground already follows. Dead wood is stone too, once it is
// placed (addStone): a low log is a step, a tall stump a wall, a buried log
// nothing. Tree trunks cannot be climbed and are a separate question -- see
// obstacleAt.
//
// SHE IS A CAPSULE, NOT A POINT ON A MAP. Asked from a foot height, heightAt
// reads the rock as spans of stone on the vertical line (Rocks.columnAt) and
// takes as ground only what she could step up onto; stone above that is over
// her head, and fits() is what says whether it is far enough over. That is
// what lets her walk under an overhang that the topmost-surface answer read as
// a wall, and it is the whole of the capsule: nine vertical lines, hers and
// eight at her shoulder, against the same triangles the props are seated on.
// The field itself cannot overhang and the trunks run ground to canopy, so the
// altitude only ever matters for stone.

// Metres of ladder size below which a stone is clutter she walks over rather
// than ground she stands on. Half the ROCK_STAND_MIN the props use: a prop on a
// half-metre cobble looks perched, but a walker stepping up onto one does not.
const ROCK_WALK_MIN = 0.5
// The trunk footprint is widened by this so she stops at the bark rather than
// with her origin on the axis.
export const TRUNK_PAD = 0.15
// Half of LOCOMOTION.stride, the same 1.5 m the slope limiter measures over,
// so slopeAt and the limiter keep asking the same question.
const SLOPE_EPS = 0.75
// Half the span slipAt reads the ground under her feet over, metres at her full size.
const SLIP_EPS = 0.4

// Her capsule at full size; a WalkSurface holds these times its scale.
export const WALK = {
  // Metres of rise, from where her feet are, within which a stone's top is a
  // step she can take rather than a ceiling. A waist-high mantle. Below
  // `height` by enough that a ledge is never both a step and a bump at once,
  // and it is the ceiling on a vertical stone face she can walk straight up:
  // the slope limiter's stride rule allows 1.79 m of rise over 1.5 m, which on
  // a rock's flank would be a wall, and this caps stone at a rise a person
  // could actually get a knee onto.
  reach: 1.2,
  // Metres above her feet that stone may not intrude below. Her crown, with a
  // hand's clearance; the headset's real height is not consulted.
  height: 1.9,
  // Her shoulder. Where the RING columns of fits() are dropped.
  radius: 0.3,
}

// Rocks on one vertical line, [bottom, top] pairs. Eight is far past what any
// point in the world has stacked over it; a column that fills it is reported as
// truncated by Rocks.columnAt and treated here as blocked, never as clear.
const SPAN_CAP = 8
const spans = new Float64Array(SPAN_CAP * 2)
// Her shoulder, as the vertical lines fits() drops round her. The slide Player
// takes along stone is the tangent of the push these points give, so they must
// be the shape that collides too: a push read off a finer ring than the one
// that collides points her into a notch of the coarse one, and she stops dead
// at every corner. Four points (a plus) stair-step round a curved wall.
const RING = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)])

export class WalkSurface {
  /**
   * `scale` is her size against the world (DESIGN.md §30, her half size in a
   * glade): her reach, her crown, her shoulder, the stone she steps over and
   * the pace slopeAt measures over all shrink with her, while the stone and
   * the trunks stay what they are.
   */
  constructor(field, rocks, trees, { scale = 1 } = {}) {
    if (!field || !rocks || !trees) throw new Error('WalkSurface: needs the field, the rocks and the trees')
    this.field = field
    this.trees = trees
    this.setScale(scale)
    // Every layer that is stone to her, the rocks first. Each answers
    // `columnAt(x, z, minSize, out)` and `blockTopAt(x, z, minSize)` in
    // Rocks' terms and is read on its own into the one span buffer; one with
    // a `deckAt(x, z)` says where its top is a floor she stands level on.
    // heightAt and crossed pass a fifth, her foot height: a layer may then run a
    // span's top to Infinity while she is under it, so she never stands on it
    // from below (palisades.js).
    this.stone = [rocks]
    // Layers of bodies that stand in her way as a trunk does (addBody).
    this.bodies = []
    this._water = null
  }

  /** Her size against the world, from now: what the constructor's `scale` sets. */
  setScale(scale) {
    if (!(scale > 0)) throw new Error(`WalkSurface: scale must be positive, not ${scale}`)
    this.scale = scale
    this.reach = WALK.reach * scale
    this.height = WALK.height * scale
    this.radius = WALK.radius * scale
    this.rockMin = ROCK_WALK_MIN * scale
    this.trunkPad = TRUNK_PAD * scale
    this.slopeEps = SLOPE_EPS * scale
  }

  /**
   * The water she swims in: `levelAt(x, z)` answers the drawn surface over the
   * point or null on dry land, and `flowAt(x, z, out)` the river's current as
   * WaterSurfaces.flowAt does. A room's walk with none (a house) is all dry.
   */
  setWater(levelAt, flowAt) {
    if (typeof levelAt !== 'function' || typeof flowAt !== 'function') throw new Error('WalkSurface.setWater: needs levelAt(x, z) and flowAt(x, z, out) functions')
    this._water = levelAt
    this._flow = flowAt
  }

  /** The water surface over (x, z), or null where there is none. */
  waterAt(x, z) {
    return this._water === null ? null : this._water(x, z)
  }

  /** The current's weight at (x, z), 0..1, its unit direction into out.x/out.z; 0 with no water. */
  flowAt(x, z, out) {
    return this._water === null ? 0 : this._flow(x, z, out)
  }

  /**
   * Another layer of stone -- the dead wood -- added after construction
   * because it is placed on the ground she already has.
   */
  addStone(layer) {
    if (!layer || typeof layer.columnAt !== 'function' || typeof layer.blockTopAt !== 'function') {
      throw new Error('WalkSurface.addStone: needs a layer with columnAt and blockTopAt')
    }
    this.stone.push(layer)
  }

  /** Another layer whose bodies are trunks to her: `bodyAt(x, z, pad, out, skip)` answers as obstacleAt, never for `skip`. */
  addBody(layer) {
    if (!layer || typeof layer.bodyAt !== 'function') throw new Error('WalkSurface.addBody: needs a layer with bodyAt')
    this.bodies.push(layer)
  }

  removeBody(layer) {
    const i = this.bodies.indexOf(layer)
    if (i < 0) throw new Error('WalkSurface.removeBody: not a body layer of this walk')
    this.bodies.splice(i, 1)
  }

  /**
   * The ground at (x, z). Without `y`, the field or the highest stone over the
   * point, whichever is higher -- what a teleport arc, a spawn or a HUD readout
   * wants. With `y`, her current foot height, the highest stone whose top is
   * within her reach of her feet, else the field: stone further up is over her
   * head and not ground at all.
   */
  heightAt(x, z, y) {
    const h = this.field.heightAt(x, z)
    let best = h
    if (y === undefined) {
      for (let s = 0; s < this.stone.length; s++) {
        // The stone's own surface, not the prop seat Rocks settles into it: a
        // teleport landed on the seat stands inside the boulder and rides up to
        // the top the walker's columnAt read gives on the next frame.
        const top = this.stone[s].blockTopAt(x, z, this.rockMin, false)
        if (top > best) best = top
      }
      return best
    }
    const ceiling = y + this.reach
    for (let s = 0; s < this.stone.length; s++) {
      const n = this.stone[s].columnAt(x, z, this.rockMin, spans, y)
      for (let i = 0; i < n; i++) {
        const top = spans[i * 2 + 1]
        if (top > best && top <= ceiling) best = top
      }
    }
    return best
  }

  /**
   * Whether her capsule fits standing at (x, z) with her feet at `standY`: no
   * stone crosses the head volume (standY + reach, standY + height) on her own
   * vertical line or on the RING at her shoulder (`radius`, hers by default). A stone topping out inside
   * `reach` is a step beside her and does not count, whatever its height.
   *
   * When it does not fit, `out` gets the plan direction AWAY from the stone as a
   * unit vector -- opposite the mean of the RING points in stone -- for the
   * caller to slide along, or zero when it is her own line that is blocked and
   * there is no side to favour. Untouched when she fits.
   */
  fits(x, z, standY, out, radius = this.radius) {
    const lo = standY + this.reach
    const hi = standY + this.height
    if (this.crossed(x, z, lo, hi)) {
      if (out) out.x = out.z = 0
      return false
    }
    let px = 0
    let pz = 0
    let hit = 0
    for (let k = 0; k < RING.length; k++) {
      if (!this.crossed(x + RING[k][0] * radius, z + RING[k][1] * radius, lo, hi)) continue
      hit++
      px -= RING[k][0]
      pz -= RING[k][1]
    }
    if (hit === 0) return true
    if (out) {
      const len = Math.hypot(px, pz)
      // Stone all round, or on opposite sides: a slot with no side to favour.
      out.x = len > 1e-9 ? px / len : 0
      out.z = len > 1e-9 ? pz / len : 0
    }
    return false
  }

  /**
   * The underside of the lowest stone over (x, z) from `y` up -- a roof, an
   * overhang -- or Infinity under the sky; -Infinity when `y` itself is in
   * stone. What flight is held under (Player._fly).
   */
  ceilingAt(x, z, y) {
    let low = Infinity
    for (let s = 0; s < this.stone.length; s++) {
      const n = this.stone[s].columnAt(x, z, this.rockMin, spans)
      if (n >= SPAN_CAP) return -Infinity
      for (let i = 0; i < n; i++) {
        const bottom = spans[i * 2]
        if (bottom <= y && y <= spans[i * 2 + 1]) return -Infinity
        if (bottom > y && bottom < low) low = bottom
      }
    }
    return low
  }

  /** The top of the tread under (x, y, z) when that is in a stair as a teleport lob meets it, each tread filled up to the next one's top so the flight is one block; else null. From a layer's optional `stairAt`. */
  stairAt(x, y, z) {
    for (let s = 0; s < this.stone.length; s++) {
      const top = this.stone[s].stairAt ? this.stone[s].stairAt(x, y, z) : null
      if (top !== null) return top
    }
    return null
  }

  /** Where the segment from `a` to `b` first meets a sheet too thin for a lob's samples to find, as a share of it, or Infinity. From a layer's optional `screenAcross` (a rope net). */
  screenAcross(a, b) {
    let best = Infinity
    for (const s of this.stone) if (s.screenAcross) best = Math.min(best, s.screenAcross(a, b))
    return best
  }

  /** The floor at (x, z) under feet at `foot`: heightAt, or a net between that and her, which heightAt misses inside a net wall's own width. */
  floorUnder(x, z, foot) {
    const y = this.heightAt(x, z, foot), top = foot + this.reach
    const t = this.screenAcross({ x, y: top, z }, { x, y: y - 0.01, z })
    return t === Infinity ? y : Math.max(y, top + (y - 0.01 - top) * t)
  }

  /** Whether any stone on the vertical line through (x, z) crosses (lo, hi), `lo` her feet plus her reach as fits asks it. */
  crossed(x, z, lo, hi) {
    for (let s = 0; s < this.stone.length; s++) {
      const n = this.stone[s].columnAt(x, z, this.rockMin, spans, lo - this.reach)
      if (n >= SPAN_CAP) return true
      for (let i = 0; i < n; i++) {
        if (spans[i * 2 + 1] > lo && spans[i * 2] < hi) return true
      }
    }
    return false
  }

  /**
   * Unit normal by central difference over `eps`, off the composed walk
   * surface -- or straight up on a stone's deck (a boat's sole), whose slope
   * is its own and not the lake bed's a stride either side of it. With `y`,
   * every height is asked from that foot height (heightAt's `y`), so an awning
   * over her is not a cliff beside her.
   */
  normalAt(x, z, eps = this.slopeEps, out = { x: 0, y: 1, z: 0 }, y) {
    for (let s = 0; s < this.stone.length; s++) {
      if (this.stone[s].deckAt && this.stone[s].deckAt(x, z)) { out.x = out.z = 0; out.y = 1; return out }
    }
    const dx = (this.heightAt(x + eps, z, y) - this.heightAt(x - eps, z, y)) / (2 * eps)
    const dz = (this.heightAt(x, z + eps, y) - this.heightAt(x, z - eps, y)) / (2 * eps)
    const len = Math.hypot(dx, 1, dz)
    out.x = -dx / len
    out.y = 1 / len
    out.z = -dz / len
    return out
  }

  /**
   * The bare ground's slope under feet at `y`, as a tangent, its downhill unit into out.x/out.z; 0 where she stands on stone (a
   * stair, a deck, a boulder) or on a `built` field, a house's floor and cellar stair. Read off the field across SLIP_EPS: over a stride it would drag her off the lip of a cliff she stands back from.
   */
  slipAt(x, z, y, out) {
    const f = this.field
    if (f.built || y - f.heightAt(x, z) > 0.01) return 0
    const eps = SLIP_EPS * this.scale
    const dx = (f.heightAt(x + eps, z) - f.heightAt(x - eps, z)) / (2 * eps)
    const dz = (f.heightAt(x, z + eps) - f.heightAt(x, z - eps)) / (2 * eps)
    const tan = Math.hypot(dx, dz)
    out.x = tan > 0 ? -dx / tan : 0
    out.z = tan > 0 ? -dz / tan : 0
    return tan
  }

  /** Slope in radians, the convention Player compares against maxSlopeDeg. */
  slopeAt(x, z, eps = this.slopeEps, y) {
    return Math.acos(Math.min(1, this.normalAt(x, z, eps, undefined, y).y))
  }

  /**
   * The tree trunk or body (addBody) standing on (x, z) as its padded footprint
   * {x, z, r}, or null; a body that is `skip` is passed over. Player slides
   * around it; the teleport arc stops at it. `pad` is hers unless given.
   */
  obstacleAt(x, z, out, skip = null, pad = this.trunkPad) {
    if (this.trees.trunkAt(x, z, pad, out)) return out
    for (const layer of this.bodies) if (layer.bodyAt(x, z, pad, out, skip)) return out
    return null
  }
}

/**
 * A body's footprint as obstacleAt answers it, if (x, z) is in it: `shape` { f, s, half, r, cross } is a capsule centred f along
 * its forward (cos h, -sin h) and s along its side (sin h, cos h), reaching `half` either way along the forward, or along the side
 * where `cross`, all times k; r is widened by `pad`. Into `out` its axis's nearest point and padded r, so she slides round the axis.
 */
export function shapeAt(x, z, bx, bz, h, k, shape, pad, out) {
  const lim = k * (Math.abs(shape.f) + Math.abs(shape.s) + shape.half + shape.r) + pad
  if (Math.abs(x - bx) > lim || Math.abs(z - bz) > lim) return null
  const c = Math.cos(h), s = Math.sin(h)
  const cx = bx + k * (shape.f * c + shape.s * s), cz = bz + k * (shape.s * c - shape.f * s)
  const ux = shape.cross ? s : c, uz = shape.cross ? c : -s, r = k * shape.r + pad
  const t = Math.max(-k * shape.half, Math.min(k * shape.half, (x - cx) * ux + (z - cz) * uz))
  const ax = cx + t * ux, az = cz + t * uz
  if ((x - ax) ** 2 + (z - az) ** 2 > r * r) return null
  out.x = ax; out.z = az; out.r = r
  return out
}

/** The capsule shape (shapeAt) inside a pose's bounding box, its x forward and z to the side: along its longer side, reaching 0.45 of it. */
export function boxShape(box, per = 1) {
  const lx = (box.max.x - box.min.x) / per, lz = (box.max.z - box.min.z) / per, cross = lz > lx
  const r = 0.45 * Math.min(lx, lz)
  return { f: (box.max.x + box.min.x) / 2 / per, s: (box.max.z + box.min.z) / 2 / per, half: Math.max(0, 0.45 * Math.max(lx, lz) - r), r, cross }
}

/** Where a teleport lob's run from `a` to `b` is stopped by a net (WalkSurface.screenAcross): `{ share, hit }`, `share` of the run flown, a hair short of the net, and `hit` the floor under her there; null when nothing is in the way. */
export function netLanding(walk, a, b) {
  const t = walk.screenAcross(a, b)
  if (t === Infinity) return null
  const share = Math.max(0, t - 0.02 / Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z))
  const x = a.x + (b.x - a.x) * share, y = a.y + (b.y - a.y) * share, z = a.z + (b.z - a.z) * share
  return { share, hit: { x, y: walk.floorUnder(x, z, y - walk.reach + 0.01), z } }
}

/** Whether a landing at `h` is a net she would have to climb to: teleporting to it from feet at `foot` skips the maze's ladder. */
export const overhead = (walk, h, foot) => h.y > foot + walk.reach && walk.screenAcross({ x: h.x, y: h.y + 0.05, z: h.z }, { x: h.x, y: h.y - 0.05, z: h.z }) !== Infinity

/** floorUnder from feet at `foot`, or null where a cave answers a wall there (Player._floorAt). */
function floorFrom(walk, x, z, foot) {
  const y = walk.floorUnder(x, z, foot)
  return typeof walk.solidAt === 'function' && y > foot + walk.reach ? null : y
}

/** Slides the refused landing `hit` back toward `feet` by `step` at a time, up to `max`, to the first spot `lands` takes; whether one did. */
export function slideBack(walk, hit, feet, step, max, k, lands) {
  const d = Math.hypot(hit.x - feet.x, hit.z - feet.z), ux = (feet.x - hit.x) / d, uz = (feet.z - hit.z) / d
  for (let s = step; s <= max && s < d; s += step) {
    const x = hit.x + ux * s, z = hit.z + uz * s, y = floorFrom(walk, x, z, hit.y + 0.05 * k)
    if (y === null) continue
    const q = { x, y, z, wall: false }
    if (lands(q)) { Object.assign(hit, q); return true }
  }
  return false
}

/** Where a teleport lob that crossed into something at `end`, clear just before at `back`, sets her: on the tread of a stair, one
 * block to the lob (into its side or the wall over it), else on the highest ground at or a hair above the crossing, read at `back`.
 * Inside a crate, a bed or a wall the floor's top is buried in one span with the box, and the column there gives the storey under it.
 * In a notch of a cave's wall with no floor to it, `wall` is true and the landing is where the lob stopped, for slideBack only. */
export function lobLanding(walk, back, end, k) {
  const ground = floorFrom(walk, back.x, back.z, end.y - walk.reach + 0.05 * k)
  if (ground === null) return { ...back, wall: true }
  const tread = walk.stairAt(end.x, end.y, end.z) !== null ? walk.stairAt(end.x, end.y, end.z) : walk.stairAt(back.x, ground + 0.01, back.z)
  return tread !== null ? { x: end.x, y: tread, z: end.z } : { x: back.x, y: ground, z: back.z }
}
