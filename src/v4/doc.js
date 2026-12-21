// The baked plan as the layers document (src/v2/layers/doc.js) the engine reads: the sea and the lakes, the snowline, the roads and paths as painted ground.
import { DOC_VERSION, validate } from '../v2/layers/doc.js'
import { ROAD } from '../v2/layers/roads.js'
import { TRAIL } from '../v2/layers/trails.js'
import { snowDoc } from './waters.js'

// The sea is one uncarved lake at 0 m, larger than the world.
const SEA = { id: 'l1', x: 0, z: 0, y: 0, rx: 10000, rz: 10000, rot: 0, shape: 1, carve: 0, depth: 8 }
const points = (pts, width) => Array.from({ length: pts.length / 3 }, (_, i) => [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], width])

export function docOf(plan, { lakes = true, ponds = true, snow = true, ways = true } = {}) {
  return validate({
    v: DOC_VERSION,
    snow: snow ? snowDoc(plan.snow) : { base: 2000, band: plan.snow.band, points: [] },
    lakes: [SEA, ...(lakes ? plan.lakes : []), ...(ponds ? plan.ponds : [])],
    rivers: [],
    roads: ways ? [...plan.roads.map((r) => ({ id: r.id, pts: points(r.pts, ROAD.width) })), ...plan.paths.map((p) => ({ id: p.id, feather: TRAIL.feather, pts: points(p.pts, TRAIL.width) }))] : [],
  })
}
