// The far rung of every puppet: a body `show`n on FAR is drawn by the one marionette pool (marionettes.js), written afresh each time baked-puppet.js flushes, so a layer only steps its ladder. design/56-marionettes.md.
import THREE from '../../three-instance.js'
import { FAR } from './critters.js'

let pool = null
// The skinned puppets (puppet.js) on the far rung or leaving it; the baked ones are baked-puppet.js's own.
const skinned = new Set()
// `{ group, put }`: the layers that pose their far bodies themselves, having no puppets (farLayer).
const layers = new Set()
// Puppets whose every clip is known to be in their marionette.
const whole = new WeakSet()
const WHITE = new THREE.Color(1, 1, 1)
const _color = new THREE.Color()
const _placed = new THREE.Matrix4()
const _turn = new THREE.Matrix4()

/** The pool the far rung draws in, null for none: until one is set and loaded, a far body draws nothing. */
export function setFarPool(next) { pool = next }

/** True if `o` and every ancestor are visible and the chain ends in a scene. */
export function drawn(o) {
  for (; o; o = o.parent) {
    if (!o.visible) return false
    if (o.isScene) return true
  }
  return false
}

/** True while a puppet's far rung has anything to draw. */
export const onFar = (p) => p.to === FAR || (p.from === FAR && p.fade < 1)

/** A skinned puppet, after any change of rung. */
export function trackFar(p) {
  if (onFar(p)) skinned.add(p)
  else skinned.delete(p)
}

/** Has `put(pool)` called at every flush in which `group` is drawn, to put a layer's far bodies; returns what ends it. */
export function farLayer(group, put) {
  const layer = { group, put }
  layers.add(layer)
  return () => layers.delete(layer)
}

/** Starts a flush: back to what the wildlife put itself this frame, or to nothing while its layer is hidden. False with no pool to draw in. */
export function beginFar() {
  if (!pool?.ready) return false
  pool.rewind(pool.owner !== null && drawn(pool.owner))
  return true
}

/** Puppet `p`'s share of the pool, in its `farTint` where its `tint` holds something other than a colour (lithians.js). `glide` [vx, vy, vz, turn] carries it `seconds` on from its group's matrix, as the baked bodies' shader does. */
export function putFar(p, { skin = 0, hue = 0, glide = null, seconds = 0 } = {}) {
  const settled = p.fade >= 1
  const fade = p.to === FAR ? (settled ? 1 : p.fade) : -(1 - p.fade)
  let at = p.group.matrixWorld
  if (glide !== null && seconds > 0) {
    const e = at.elements
    _placed.copy(at).setPosition(0, 0, 0).premultiply(_turn.makeRotationY(glide[3] * seconds))
    at = _placed.setPosition(e[12] + glide[0] * seconds, e[13] + glide[1] * seconds, e[14] + glide[2] * seconds)
  }
  const kind = pool.kind(p.marionette)
  // Any clip, not only this one: a rare one missing would otherwise throw only when something far away first plays it.
  if (!whole.has(p)) {
    for (const name of p.actions.keys()) if (!kind.clips.has(name)) throw new Error(`far-bodies: the marionette "${p.marionette}" lacks the clip "${name}" -- make it in tools/marionettes/species.mjs and re-bake`)
    whole.add(p)
  }
  const clip = p.current ? p.current.getClip().name : p.restClip
  pool.put(kind, clip, at, p.clipTime, fade, _color.copy(p.mats.plain.color).multiply(p.farTint ?? p.tint ?? WHITE), skin, hue)
}

/** Ends a flush: the skinned puppets, the layers without any, then the upload. */
export function endFar() {
  for (const { group, put } of layers) if (drawn(group)) put(pool)
  for (const p of skinned) {
    if (!drawn(p.group)) continue
    p.group.updateWorldMatrix(true, false)
    putFar(p)
  }
  pool.end()
}
