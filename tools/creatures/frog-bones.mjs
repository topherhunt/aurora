/**
 * The frog's sixteen bones, for its rig (rig-frog.mjs) and its marionette (tools/marionettes/frog-body.js).
 * A bone is `{ name, parent, at, path, r }`: it turns about `at`, and holds the skin near `path` (a polyline) of radius `r`.
 * All in the shipped frame: facing +X, feet on y = 0, centred over the origin.
 */

// Right-side limbs (+Z); the left ones mirror them.
const LIMBS = {
  Thigh: { parent: 'Hips', at: [-0.27, 0.25, 0.17], path: [[-0.25, 0.25, 0.18], [-0.12, 0.23, 0.22]], r: 0.07 },
  Shin: { parent: 'Thigh', at: [-0.1, 0.18, 0.23], path: [[-0.12, 0.17, 0.24], [-0.44, 0.14, 0.23]], r: 0.05 },
  Foot: { parent: 'Shin', at: [-0.46, 0.13, 0.22], path: [[-0.44, 0.07, 0.23], [-0.36, 0.02, 0.24], [-0.15, 0.02, 0.27]], r: 0.035 },
  Arm: { parent: 'Chest', at: [0.16, 0.36, 0.16], path: [[0.16, 0.33, 0.18], [0.13, 0.19, 0.22]], r: 0.06 },
  Forearm: { parent: 'Arm', at: [0.13, 0.16, 0.22], path: [[0.14, 0.14, 0.22], [0.23, 0.06, 0.2]], r: 0.045 },
  Hand: { parent: 'Forearm', at: [0.25, 0.05, 0.2], path: [[0.27, 0.03, 0.2], [0.34, 0.02, 0.25]], r: 0.035 },
}
const mirror = ([x, y, z]) => [x, y, -z]
export const BONES = [
  { name: 'Hips', parent: null, at: [-0.15, 0.28, 0], path: [[-0.3, 0.26, 0], [-0.05, 0.3, 0]], r: 0.19 },
  { name: 'Chest', parent: 'Hips', at: [0.02, 0.33, 0], path: [[0.05, 0.32, 0], [0.22, 0.38, 0]], r: 0.17 },
  { name: 'Head', parent: 'Chest', at: [0.24, 0.46, 0], path: [[0.32, 0.5, 0], [0.42, 0.47, 0]], r: 0.12 },
  { name: 'Throat', parent: 'Chest', at: [0.27, 0.38, 0], path: [[0.3, 0.33, 0]], r: 0.1 },
  ...['R', 'L'].flatMap((side) => Object.entries(LIMBS).map(([name, b]) => ({
    ...b,
    name: `${name}.${side}`,
    parent: b.parent in LIMBS ? `${b.parent}.${side}` : b.parent,
    at: side === 'R' ? b.at : mirror(b.at),
    path: side === 'R' ? b.path : b.path.map(mirror),
  }))),
]
