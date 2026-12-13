// The cave caps for her hands (src/v2/render/cave-caps.js) over a cave's own mushroom rows: what is picked, what a take hands her and hides, and a peer's take.
import * as THREE from 'three'
import { planCave } from '../src/v2/caves/build.js'
import { CAP } from '../src/v2/render/cave-room.js'
import { CaveCaps, KIND } from '../src/v2/render/cave-caps.js'
import { taken } from '../src/v2/taken.js'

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
caps.material = new THREE.MeshBasicMaterial()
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
check(rec.kind === KIND && rec.glow === c.m.glow && rec.size === c.m.h && rec.stowable && rec.species === c.species && Math.abs(caps._geometry(c.species).height * rec.scale[1] - c.m.h) < 1e-9, 'a take hands her that cap at its height, glow and all', `${rec.name}`)
check(hidden[c.i] === 1 && taken.has(KIND, c.m.x, c.m.z) && caps.pickAt(...mid, 0.05)?.c !== c, 'and it is gone from the rock, and recorded taken')

const d = room.caps.find((q) => q !== c && !hidden[q.i])
check(!caps.evict('chalk', d.m.x, d.m.z) && !caps.evict(KIND, 1e6, 1e6), 'evict ignores another kind or a cap it does not have')
check(caps.evict(KIND, d.m.x, d.m.z) && hidden[d.i] === 1 && taken.has(KIND, d.m.x, d.m.z), 'a peer\'s take hides that cap here and records it')
check(caps.dress({ kind: KIND, species: c.species }).geometry === rec.geometry, 'a packed cap dresses back into its species\' mesh')

console.log(`\n${failures === 0 ? 'all cave cap checks passed' : `${failures} cave cap check(s) FAILED`}\n`)
process.exit(failures === 0 ? 0 : 1)
