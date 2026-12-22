// node tools/trees/ragged/measure.mjs [id ...] : each tree's cost figures beside the current pine's (design/55-ragged-trees.md). Ids are in trees.js; none means all.
import { shading, shape } from './measure.js'
import { TREES, buildTree } from './trees.js'

const ids = process.argv.slice(2), at = [8, 16], base = at.map((d) => shading(buildTree('current').geometry, d))
const times = (v, b) => `${(v / b).toFixed(2)}x`
for (const id of ids.length ? ids : Object.keys(TREES)) {
  const { foliage, geometry } = buildTree(id), s = shape(foliage), t = geometry.userData.tree
  console.log(`\n${id}: ${geometry.index.count / 3} triangles, ${geometry.attributes.position.count} vertices`)
  console.log(`  foliage: ${s.pieces} pieces, ${(s.slivers * 100).toFixed(1)}% slivers, ${s.area.toFixed(0)} m2`)
  console.log(`  crown ${t.crownWidth.toFixed(2)} m wide, lowest leaf ${t.firstBranchHeight.toFixed(2)} m`)
  at.forEach((d, i) => { const r = shading(geometry, d); console.log(`  at ${d} m: shaded ${times(r.shaded, base[i].shaded)} every layer, ${times(r.shadedZ, base[i].shadedZ)} with depth reject; covers ${times(r.covered, base[i].covered)}`) })
}
