// The light in a house or a castle, as a cave's: main.js puts the sun out and sets the hemisphere to the room's light at her head, so everything that wears the world's light (hands, players, held things, torches' light on them) wears the room's.
// A pooled body's tint is the light where it stands over hers, so it matches the walls beside it wherever she is. The rooms' own shaders keep their bakes.
import THREE from '../../three-instance.js'

// How long her light takes to follow her through a doorway, and the share of it a face turned down keeps.
const EASE_S = 0.25, UNDER = 0.65
const _at = new THREE.Color()

export class RoomLight {
  constructor() {
    this.here = new THREE.Color(1, 1, 1)
    this.view = null
    /** Sets colour `out` to the tint of a body lit from (x, y, z) in the world. */
    this.tint = (x, y, z, out) => {
      if (this.view === null) throw new Error('RoomLight.tint: she is in no room')
      this.view.lightAt(x, y, z, out)
      return out.setRGB(out.r / this.here.r, out.g / this.here.g, out.b / this.here.b)
    }
  }

  /** Each frame, before anything takes a tint: `view` the room she is in, whose `lightAt(x, y, z, out)` is its light on a body (world metres, linear), or null; `eye` her head. */
  step(dt, view, eye) {
    if (view !== null) {
      view.lightAt(eye.x, eye.y, eye.z, _at)
      if (view === this.view) this.here.lerp(_at, 1 - Math.exp(-dt / EASE_S))
      else this.here.copy(_at)
    }
    this.view = view
  }

  /** The world's lights set to the room's, over what the hour wrote this frame: `uniforms` lighting.js's, whose night lift and terrain shade know no roof. */
  wear(sun, hemi, fog, uniforms) {
    sun.intensity = 0
    // A Lambert face gives back its light over PI.
    hemi.intensity = Math.PI
    hemi.color.copy(this.here)
    hemi.groundColor.copy(this.here).multiplyScalar(UNDER)
    uniforms.uNightLift.value.setRGB(0, 0, 0)
    uniforms.uSkyFloor.value = 1
    uniforms.uFarLight.value.set(1, 1)
    fog.density = 0
  }
}
