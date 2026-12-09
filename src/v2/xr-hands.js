import THREE from '../three-instance.js'
import { describeReason, reportWarning } from './log-ship.js'

// Where a Touch controller points, in its grip space (the oculus-touch-v3 / Touch Pro / Touch Plus ray), which the pointer, the teleport lob and the tool grips
// (items.js TOOL_PITCH_DEG) are tuned against. The grip's own -Z is pitched well above it.
const RAY = {
  left: { origin: new THREE.Vector3(0.0065, -0.0186, -0.05), direction: new THREE.Vector3(0.12394785839500175, -0.5944043672340157, -0.7945567170519814) },
  right: { origin: new THREE.Vector3(-0.0065, -0.0186, -0.05), direction: new THREE.Vector3(-0.12394785839500175, -0.5944043672340157, -0.7945567170519814) },
}

/** One controller: `grip` follows its XR grip space under the rig, shown only while a controller is matched to it; `onTrigger` runs on each trigger press. */
export class XrHand {
  constructor(key) {
    this.key = key
    this.grip = new THREE.Group()
    this.grip.name = `${key}-grip`
    this.grip.visible = false
    this.source = null
    // The pointing ray in the grip's frame; shared, not to be written.
    this.rayOrigin = RAY[key].origin
    this.rayDirection = RAY[key].direction
    this.onTrigger = null
    this.triggerWas = false
    this.raycaster = new THREE.Raycaster()
    this.raycaster.far = 1000
  }

  get connected() { return this.source !== null }

  /** The pointing ray, in the world, into `this.raycaster`. */
  aim() {
    this.grip.updateMatrixWorld()
    this.raycaster.ray.origin.copy(this.rayOrigin).applyMatrix4(this.grip.matrixWorld)
    this.raycaster.ray.direction.copy(this.rayDirection).transformDirection(this.grip.matrixWorld)
    return this.raycaster
  }

  /** A buzz; a hand with no controller or no actuator is silent. The browser may refuse one (a controller dropping out mid-pulse), and an uncaught refusal is a fatal unhandled rejection. */
  pulse(intensity, ms) {
    const actuator = this.source?.gamepad.hapticActuators?.[0]
    if (actuator) actuator.pulse(intensity, ms).catch((r) => reportWarning(`haptic pulse refused: ${r instanceof Error ? r.message : describeReason(r)}`))
  }
}

/** Once a frame, before anything reads the grips: match controllers to `hands`, pose each grip from `frame` against the renderer's reference space (so Player.liftXR and recenterXR move hands and head together), and fire trigger presses. */
export function updateXrHands(hands, renderer, frame) {
  for (const h of hands) h.source = null
  const session = renderer.xr.getSession()
  // A tracked bare hand is not a controller, gamepad or not. inputSources is not a real Array: index it.
  if (session) for (let i = 0; i < session.inputSources.length; i++) {
    const src = session.inputSources[i]
    const h = hands.find((x) => x.key === src.handedness)
    if (h && src.gamepad && !src.hand && src.gripSpace) h.source = src
  }
  const space = frame ? renderer.xr.getReferenceSpace() : null
  for (const h of hands) {
    h.grip.visible = h.source !== null
    if (h.source === null || !frame) { h.triggerWas = false; continue }
    // A frame with tracking lost keeps the last pose.
    const pose = frame.getPose(h.source.gripSpace, space)
    if (pose) {
      h.grip.matrix.fromArray(pose.transform.matrix)
      h.grip.matrix.decompose(h.grip.position, h.grip.quaternion, h.grip.scale)
    }
    const pressed = h.source.gamepad.buttons[0].pressed
    if (pressed && !h.triggerWas && h.onTrigger) h.onTrigger()
    h.triggerWas = pressed
  }
}
