// The cave-in's stone shapes: the boulder's recipe broken along fracture planes, so they read as rubble rather than river stones. Shared by render/cavein.js and the pile's bake (tools/cavein/settle.mjs), which must build the same rocks.
import { rockParams } from '../../props/rock-bank.js'

export const CAVEIN_SHAPES = [
  { seed: 101, squash: 0.62, elongate: 1.15, cuts: 3 },
  { seed: 202, squash: 0.74, elongate: 1.45, cuts: 4 },
  { seed: 303, squash: 0.85, elongate: 1.2, cuts: 2 },
  { seed: 404, squash: 0.55, elongate: 1.6, cuts: 5 },
  { seed: 505, squash: 0.78, elongate: 1.0, cuts: 3 },
  { seed: 606, squash: 0.5, elongate: 1.3, cuts: 4 },
].map((s) => ({ ...rockParams(s.seed), ...s, cutDepth: 0.6 }))
