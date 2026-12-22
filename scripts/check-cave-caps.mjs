// The cave caps for her hands (src/v2/render/cave-caps.js) over a cave's own mushroom rows: what is picked, what a take hands her and hides, and a peer's take.
import * as THREE from 'three'
import { planCave } from '../src/v2/caves/build.js'
import { CAP, CaveRoom } from '../src/v2/render/cave-room.js'
import { CaveCaps, KIND } from '../src/v2/render/cave-caps.js'
import { taken } from '../src/v2/taken.js'
import { CAVE_ROW, capMean, caveCardCaps, luminance } from '../src/props/mushroom-shapes.js'
import { MUSHROOM_NAMES } from '../src/props/mushroom-bank.js'
import { CAP_FOREST, mushroomCaveSheet } from '../src/props/mushroom-texture.js'
import { LAYER } from '../src/textures.js'
import { shapes } from './lib/mushroom-shapes.mjs'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? ' ok  ' : ' FAIL'} ${label}${detail === '' ? '' : `   ${detail}`}`)
}

const OY = -2000
const plan = planCave({ seed: 3, entries: [{ x: 0, z: 0, dx: 1, dz: 0 }] })
// The CaveRoom's caps as its mushroom loop lists them, each its own ladder row.
const hidden = new Uint8Array(plan.props.mush.length)
const room = {
  oy: OY,
  caps: plan.props.mush.map((m, i) => (m.h < CAP.pickM ? { m, ladder: { hidden }, i, species: Math.floor(m.seed * 5) } : null)).filter((c) => c !== null),
  hideCap(c) { c.ladder.hidden[c.i] = 1 },
}
const caps = new CaveCaps()
const SHAPES = shapes()
caps.pool = { shapes: SHAPES, material: new THREE.MeshBasicMaterial() }
check(caps.pickAt(0, 0, 0, 1) === null, 'above ground nothing is picked')
caps.setRoom(room)

const c = room.caps.find((q) => q.m.glow !== null && q.m.up[1] === 1 && q.m.h > 0.3)
const mid = [c.m.x, c.m.y + OY + c.m.h / 2, c.m.z]
const hit = caps.pickAt(...mid, 0.2)
check(hit !== null && hit.c === c && hit.dist === 0 && hit.size === c.m.h, 'a hand at a cap\'s middle picks that cap', `${hit && hit.size.toFixed(2)} m`)
check(caps.pickAt(mid[0], mid[1] + 3, mid[2], 0.2) === null, 'a hand 3 m above it picks nothing')
const slow = (x, y, z, reach) => {
  let best = null
  for (const q of room.caps) {
    if (hidden[q.i]) continue
    const k = (0.5 * q.m.h) / Math.hypot(...q.m.up)
    const d = Math.hypot(q.m.x + q.m.up[0] * k - x, q.m.y + q.m.up[1] * k + OY - y, q.m.z + q.m.up[2] * k - z) - 0.5 * q.m.h
    if (d < reach && (best === null || d < best.d)) best = { q, d }
  }
  return best === null ? null : best.q
}
let agree = 0
for (const q of room.caps.slice(0, 400)) {
  const p = [q.m.x + 0.7, q.m.y + OY + 0.4, q.m.z - 0.5]
  if ((caps.pickAt(...p, 1.2)?.c ?? null) === slow(...p, 1.2)) agree++
}
check(agree === 400, 'the grid finds what a scan of every cap finds', `${agree} of 400`)

const rec = caps.take(hit)
check(rec.kind === KIND && rec.glow === c.m.glow && rec.size === c.m.h && rec.stowable && rec.species === c.species && Math.abs(caps._geometry(c.species).userData.mushroom.height * rec.scale[1] - c.m.h) < 1e-9, 'a take hands her that cap at its height, glow and all', `${rec.name}`)
check(hidden[c.i] === 1 && taken.has(KIND, c.m.x, c.m.z) && caps.pickAt(...mid, 0.05)?.c !== c, 'and it is gone from the rock, and recorded taken')

const d = room.caps.find((q) => q !== c && !hidden[q.i])
check(!caps.evict('chalk', d.m.x, d.m.z) && !caps.evict(KIND, 1e6, 1e6), 'evict ignores another kind or a cap it does not have')
check(caps.evict(KIND, d.m.x, d.m.z) && hidden[d.i] === 1 && taken.has(KIND, d.m.x, d.m.z), 'a peer\'s take hides that cap here and records it')
check(caps.dress({ kind: KIND, species: c.species }).geometry === rec.geometry, 'a packed cap dresses back into its species\' mesh')

// Each species' card against the cave cap sheet its own mesh reads, sampled across the triangles of its cap.
{
  const sheet = mushroomCaveSheet(), side = Math.sqrt(sheet.length / 4), px = new THREE.Color(), cards = caveCardCaps(SHAPES)
  const worst = MUSHROOM_NAMES.map((name, i) => {
    const g = SHAPES.geometries[CAVE_ROW + i], uv = g.getAttribute('uvProj'), layer = g.getAttribute('texLayer'), sum = new THREE.Color(0, 0, 0)
    let area = 0
    for (let t = 0; t < g.index.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => g.index.getX(t + k))
      if (layer.getX(a) !== LAYER.MUSHROOM_CAP_CAVE) continue
      const w = Math.abs((uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) - (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a)))
      for (const [p, q] of [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6], [0.2, 0.2]]) {
        const at = (get) => Math.floor((get(a) * (1 - p - q) + get(b) * p + get(c) * q) * side)
        const o = (at((v) => uv.getY(v)) * side + at((v) => uv.getX(v))) * 4
        sum.add(px.setRGB(sheet[o] / 255, sheet[o + 1] / 255, sheet[o + 2] / 255, THREE.SRGBColorSpace).multiplyScalar(w))
        area += w
      }
    }
    const mesh = sum.multiplyScalar(1 / area), light = luminance(capMean(CAP_FOREST[[0, 1, 3, 2, 2][i]])), k = cards[i]
    return Math.max(Math.abs(k.x * light - mesh.r), Math.abs(k.y * light - mesh.g), Math.abs(k.z * light - mesh.b)) / luminance(mesh)
  })
  check(worst.every((e) => e < 0.2), 'a cave card\'s cap averages the colour its mesh\'s cap wears', worst.map((e, i) => `${MUSHROOM_NAMES[i]} ${(100 * e).toFixed(0)}%`).join(', '))
  check(cards.every((k) => k.w > 0.3 && k.w < 0.6), 'and starts where the cap does, above the stem', cards.map((k) => k.w.toFixed(2)).join(' '))
}

// The real room: every species in the one mesh and the one card, and what she holds after them in the mesh.
{
  const value = () => ({ value: [] })
  const cave = new CaveRoom(plan, OY, { uniforms: { uTorch: value(), uTorchInvReach: value(), uTorchTint: value() } }, new THREE.Texture(), new THREE.Texture(), new THREE.DataArrayTexture(), { uZenith: { value: 0 } }, SHAPES)
  const everywhere = cave.everyRegion
  const [mesh, card] = cave.mush.meshes, shape = mesh.geometry.getAttribute('iShape')
  check(cave.mush.meshes.length === 2 && cave.mush.n === plan.props.mush.length, 'a cave draws all its mushrooms with one mesh and one card', `${cave.mush.n} mushrooms`)
  const species = new Set(Array.from(cave.mush.src.iShape).filter((_, i) => i % 2 === 0))
  check([...species].sort().join() === '5,6,7,8,9', 'each on its species\' cave row', [...species].join())
  cave._pick(c.m.x, c.m.y, c.m.z, everywhere)
  const own = mesh.count
  const held = [{ row: 6, matrix: new THREE.Matrix4().makeTranslation(1, OY + 2, 3), color: null, glow: [0, 1, 0], hers: true }, { row: 0, matrix: new THREE.Matrix4(), color: [1, 1, 1], glow: null, hers: false }]
  cave.drawHeld(held, 2, false)
  check(own > 0 && mesh.count === own + 2 && shape.getX(own) === 6 && shape.getY(own) === 0 && Math.abs(mesh.instanceMatrix.array[own * 16 + 13] - 2) < 1e-6, 'one she holds is drawn after them in the same mesh, at its cave height', `${own} + 2`)
  cave._pick(c.m.x, c.m.y, c.m.z, everywhere)
  check(mesh.count === own + 2 && shape.getX(own) === 6, 'and is still there when the room picks its rungs again')
  cave.drawHeld(held, 2, true)
  check(mesh.count === own + 1 && shape.getX(own) === 0, 'hers leaves it while the menu is open')
  cave.drawHeld(held, 0, false)
  check(mesh.count === own && card.count + own <= cave.mush.n, 'and an empty hand leaves the cave\'s own')
}

console.log(`\n${failures === 0 ? 'all cave cap checks passed' : `${failures} cave cap check(s) FAILED`}\n`)
process.exit(failures === 0 ? 0 : 1)
