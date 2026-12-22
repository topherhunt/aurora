// The mushrooms' shape table for a gate that builds a CaveRoom, as main.js hands it one from the world's pool.
import { buildMushroomBank } from '../../src/props/mushroom-bank.js'
import { mushroomShapes } from '../../src/props/mushroom-shapes.js'

export const shapes = () => mushroomShapes(buildMushroomBank({ seed: 1 }).tiers[0].geometries)
