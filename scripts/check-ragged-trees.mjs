// Gate for the ragged trees (design/55-ragged-trees.md): what makes them cheap, and the swap the `tree trace` battery runs. No browser.
//
//   node scripts/check-ragged-trees.mjs
import * as THREE from 'three'
import { shading, shape } from '../tools/trees/ragged/measure.js'
import { TREES, buildTree } from '../tools/trees/ragged/trees.js'
import { buildTextureArray } from '../src/textures.js'
import { LitterCards } from '../src/v2/render/litter-cards.js'
import { NearPines } from '../src/v2/render/near-pines.js'
import { Trees } from '../src/v2/render/trees.js'

let failures = 0
function check(ok, what, detail) {
  if (!ok) failures++
  console.log(`${ok ? 'pass' : 'FAIL'}  ${what}${detail ? `  (${detail})` : ''}`)
}

const NEAR = [8, 16], today = NEAR.map((d) => shading(buildTree('current').geometry, d).shaded)
for (const id of Object.keys(TREES).filter((k) => k !== 'current')) {
  console.log(`\n-- ${id} --`)
  const { foliage, geometry } = buildTree(id), s = shape(foliage), tris = geometry.index.count / 3, again = buildTree(id).geometry
  check(tris <= 1000, 'the whole tree is at most 1000 triangles', `${tris}`)
  check(s.slivers === 0, 'no leaf triangle is a sliver', `${(s.slivers * 100).toFixed(1)}%`)
  check(s.pieces <= 45, 'the foliage is a few connected boughs, not loose leaves', `${s.pieces} pieces`)
  NEAR.forEach((d, i) => { const x = shading(geometry, d).shaded / today[i]; check(x <= 1, `at ${d} m it shades no more than the current pine, every layer counted`, `${x.toFixed(2)}x`) })
  const low = geometry.userData.tree.firstBranchHeight
  check(low >= 2, 'its lowest leaf is over her head', `${low.toFixed(2)} m`)
  check(Object.values(geometry.attributes).every((a) => a.array.every(Number.isFinite)), 'every vertex value is a finite number')
  check(Object.entries(geometry.attributes).every(([k, a]) => a.array.every((x, i) => x === again.attributes[k].array[i])), 'a second build is the same tree')
}

console.log('\n-- the swap --')
const flat = { scatterAt: (x, z, cell, out) => { out.h = 60; out.tan = 0; return out }, heightAt: () => 60, snowLineAt: () => 9999 }
const trees = new Trees(new THREE.Scene(), flat, { isSubmerged: () => false }, buildTextureArray(), { cards: new LitterCards(12288), seed: 7, radius: 300 })
trees.place(0, 0)
const near = new NearPines(trees), shipped = trees.batch.meshes.map((m) => m.geometry), trisOf = (m) => m.geometry.index.count / 3
const swapped = new Set(near.meshes), fades = near.meshes.map((m) => m.geometry.getAttribute('aPropFade'))
for (const id of ['ragged', 'scots']) {
  near.wear(id)
  const want = buildTree(id).geometry.index.count / 3
  check(near.meshes.every((m) => trisOf(m) === want), `${id}: every near mesh and its dissolving twin draw it`, `${near.meshes.length} meshes of ${want}`)
  check(near.meshes.every((m, i) => m.geometry.getAttribute('aPropFade') === fades[i]), `${id}: each mesh keeps its own fades`)
  check(trees.batch.meshes.every((m, i) => swapped.has(m) || m.geometry === shipped[i]), `${id}: the facades and cards are untouched`)
}
let threw = false
try { near.wear('oak') } catch { threw = true }
check(threw, 'a pine it does not know throws')
let freed = 0
for (const id of ['ragged', 'scots']) for (const g of near.sets[id]) g.addEventListener('dispose', () => freed++)
near.dispose()
check(trees.batch.meshes.every((m, i) => m.geometry === shipped[i]), 'disposed, every mesh holds its shipped geometry again')
check(freed === near.meshes.length * 2, 'and the new geometry is freed', `${freed} freed`)
trees.dispose()

console.log(failures ? `\n${failures} FAILED` : '\nall ragged tree checks passed')
process.exit(failures ? 1 : 0)
