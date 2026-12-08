// The giant cave spiders (render/cave-spiders.js): crawl on walls and ceilings, hiss and back away from a torch, HP, never attack.
//
//   node scripts/check-cave-spiders.mjs
//
// The shader and how they look are not checked here.

import THREE from '../src/three-instance.js'
import { planCave } from '../src/v2/caves/build.js'
import { CaveSpiders, SPIDER, SPAN_M, TINT, TICK_S } from '../src/v2/render/cave-spiders.js'
import { TINT_DARK, MESH_TIER } from '../src/v2/render/spiders.js'

let failures = 0
function check(ok, title, detail = '') {
  if (!ok) failures++
  console.log(`${ok ? ' ok  ' : ' FAIL'} ${title}${detail ? `   ${detail}` : ''}`)
}

const OY = -2000
const SYSTEMS = [
  { seed: 11, entries: [{ x: 0, z: 0, dx: 1, dz: 0 }] },
  { seed: 12, entries: [{ x: 0, z: 0, dx: 0, dz: 1 }, { x: 90, z: 140, dx: -0.6, dz: -0.8 }] },
  { seed: 13, entries: [{ x: -60, z: 0, dx: 1, dz: 0 }, { x: 60, z: 10, dx: -1, dz: 0 }, { x: 0, z: 120, dx: 0, dz: -1 }] },
]
const noLights = [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)]
const DT = 1 / 72

// Darker than the wood spiders: every channel of the cave spider's multiplier on the shipped map is under the darkest wood spider's.
check(TINT.every((c) => c < TINT_DARK), 'a cave spider is tinted darker than the darkest wood spider', `${TINT.map((c) => c.toFixed(3)).join(', ')} vs ${TINT_DARK}`)

// A stand-in for the shipped spider (render/spiders.js shippedSpider; node cannot decode its map): a slab a unit across, feet at y 0, forward -Z, its outer quarters skinned to the eight Leg hips as GLTFLoader names them.
function shipped() {
  const root = new THREE.Bone()
  root.name = 'Pedicel'
  const bones = [root]
  for (let n = 0; n < 4; n++) for (const side of ['L', 'R']) {
    const hip = new THREE.Bone()
    hip.name = THREE.PropertyBinding.sanitizeNodeName(`Leg${n + 1}Hip.${side}`)
    hip.position.set(side === 'L' ? -0.25 : 0.25, 0.1, -0.375 + n * 0.25)
    root.add(hip)
    bones.push(hip)
  }
  root.updateMatrixWorld(true)
  const skeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()))
  const tiers = [8, 6, 4, 2].map((seg) => {
    const geo = new THREE.BoxGeometry(1, 0.25, 1, seg, 1, seg).translate(0, 0.125, 0)
    const pos = geo.getAttribute('position')
    const idx = new Uint16Array(pos.count * 4), wgt = new Float32Array(pos.count * 4)
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v), z = pos.getZ(v)
      idx[v * 4] = Math.abs(x) < 0.25 ? 0 : 1 + Math.min(3, Math.floor((z + 0.5) / 0.25)) * 2 + (x > 0 ? 1 : 0)
      wgt[v * 4] = 1
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4))
    return geo
  })
  return { skeleton, tiers, map: new THREE.Texture() }
}

let total = 0, ceilings = 0, walls = 0
for (const sys of SYSTEMS) {
  const plan = planCave(sys)
  const tag = `system ${sys.seed}`
  const group = new THREE.Group()
  const cs = new CaveSpiders(group, {}, '', plan, OY)
  const n = cs.spiders.length
  cs.update(DT, { x: cs.spiders[0].p[0], y: cs.spiders[0].p[1] + OY, z: cs.spiders[0].p[2] }, noLights)
  check(!cs.mesh.visible && cs.mesh.count === 0, `${tag}: nothing is drawn before the shipped spider lands`)
  const asset = shipped()
  cs.setAsset(asset)
  total += n
  check(n >= 2 && n <= SPIDER.max, `${tag}: spiders are seated`, `${n}`)
  const f = plan.field
  check(cs.spiders.every((s) => Math.abs(f.at(...s.p)) < 0.35 && s.n[1] <= 0.6), `${tag}: each starts on a wall or ceiling, not a floor`)
  const mouths = plan.graph.nodes.filter((q) => q.kind === 'mouth')
  check(cs.spiders.every((s) => mouths.every((m) => Math.hypot(m.x - s.p[0], m.z - s.p[2]) > 20)), `${tag}: none at a mouth`)

  // Crawling, no light: 90 s. Each stays on the rock, never on a floor, and some move.
  const start = cs.spiders.map((s) => [...s.p])
  const sleepM = SPIDER.sleepM
  SPIDER.sleepM = 1e9
  const eye = { x: cs.spiders[0].p[0], y: cs.spiders[0].p[1] + OY, z: cs.spiders[0].p[2] }
  let off = 0, floors = 0, steps = 0
  const t0 = performance.now()
  for (let i = 0; i < 90 * 72; i++) {
    cs.update(DT, eye, noLights)
    if (i % 24 === 0) for (const s of cs.spiders) {
      steps++
      if (Math.abs(f.at(...s.p)) > 0.35) off++
      if (s.n[1] > 0.61) floors++
      if (s.n[1] < -0.5) ceilings++
      else if (Math.abs(s.n[1]) < 0.5) walls++
    }
  }
  SPIDER.sleepM = sleepM
  const ms = (performance.now() - t0) / (90 * 72)
  const moved = cs.spiders.map((s, i) => Math.hypot(s.p[0] - start[i][0], s.p[1] - start[i][1], s.p[2] - start[i][2]))
  check(off === 0 && floors === 0, `${tag}: over 90 s every sampled position stays on the rock and off the floor`, `${steps} samples, ${off} off the rock, ${floors} on a floor`)
  check(moved.filter((d) => d > 1).length >= Math.ceil(n / 2), `${tag}: most spiders crawl somewhere`, `${moved.filter((d) => d > 1).length} of ${n} moved over 1 m, farthest ${Math.max(...moved).toFixed(1)} m`)
  check(ms < 1, `${tag}: an update costs under 1 ms`, `${ms.toFixed(3)} ms for ${n} spiders (all awake)`)

  // The light: a torch 3 m from a spider on the open side makes it hiss, then back off with its face to the light.
  const s0 = cs.spiders[0]
  const hissed = []
  cs.onHiss = (s) => hissed.push(s.id)
  const open = [s0.p[0] + s0.n[0] * 2, s0.p[1] + s0.n[1] * 2, s0.p[2] + s0.n[2] * 2]
  const torch = new THREE.Vector4(open[0], open[1] + OY, open[2], 1)
  const lights = [torch, ...noLights.slice(1)]
  const d0 = Math.hypot(s0.p[0] - open[0], s0.p[1] - open[1], s0.p[2] - open[2])
  for (let i = 0; i < 72 * 0.5; i++) cs.update(DT, eye, lights)
  check(hissed.includes(s0.id) && s0.state === 'hiss', `${tag}: a torch 2 m off the wall makes the spider hiss and rear`, `state ${s0.state}, rear ${s0.rear.toFixed(2)}`)
  // Reared as the woods' spiders rear: its drawn up axis pitched off the wall's normal.
  const i0 = cs.spiders.filter((q) => Math.hypot(q.p[0] - eye.x, q.p[1] + OY - eye.y, q.p[2] - eye.z) <= SPIDER.drawM).indexOf(s0)
  const up = new THREE.Vector3().setFromMatrixColumn(new THREE.Matrix4().fromArray(cs.mesh.instanceMatrix.array, i0 * 16), 1).normalize()
  const pitch = Math.acos(Math.min(1, up.dot(new THREE.Vector3(...s0.n))))
  check(i0 >= 0 && s0.rear > 0.5 && pitch > 0.2, `${tag}: rearing pitches its body off the wall`, `${pitch.toFixed(2)} rad at rear ${s0.rear.toFixed(2)}`)
  const startAt = [...s0.p]
  for (let i = 0; i < 72 * 6; i++) cs.update(DT, eye, lights)
  const toLight = [open[0] - s0.p[0], open[1] - s0.p[1], open[2] - s0.p[2]]
  const dn = Math.hypot(...toLight)
  const movedAway = Math.hypot(s0.p[0] - startAt[0], s0.p[1] - startAt[1], s0.p[2] - startAt[2])
  check(dn > d0 + 0.2, `${tag}: it backs away from the light`, `moved ${movedAway.toFixed(2)} m, now ${dn.toFixed(2)} m from the torch (was ${d0.toFixed(2)})`)
  check(s0.state !== 'retreat' || (s0.face[0] * toLight[0] + s0.face[1] * toLight[1] + s0.face[2] * toLight[2]) / dn > 0, `${tag}: backing away it keeps its face to the light`)
  torch.w = 0
  for (let i = 0; i < 72 * 4; i++) cs.update(DT, eye, noLights)
  check(s0.state === 'wander' || s0.state === 'pause', `${tag}: with the light gone it goes back to crawling`, s0.state)

  // HP and death.
  const s1 = cs.spiders[1]
  const died = []
  cs.onDeath = (s) => died.push(s.id)
  const r1 = cs.hurt(s1.id, 5)
  check(r1.hp === SPIDER.hp - 5 && !r1.dead && died.length === 0, `${tag}: a hurt spider keeps the rest of its HP`, `${r1.hp}/${SPIDER.hp}`)
  const r2 = cs.hurt(s1.id, 999)
  const frozen = [...s1.p]
  for (let i = 0; i < 72 * 4; i++) cs.update(DT, eye, noLights)
  check(r2.dead && r2.hp === 0 && died.length === 1 && died[0] === s1.id && s1.state === 'dead' && frozen.every((c, k) => c === s1.p[k]), `${tag}: at 0 HP the death hook fires once and the spider stays put`, `died ${died.join(',')}`)
  cs.hurt(s1.id, 3)
  check(died.length === 1, `${tag}: a corpse does not die twice`)
  cs.remove(s1.id)
  check(!cs.spiders.some((s) => s.id === s1.id) && cs.list().every((l) => Number.isFinite(l.x) && Number.isFinite(l.y) && l.y < 0 && l.hp >= 0), `${tag}: remove drops it and list() gives world positions`)
  let threw = false
  try { cs.hurt(9999, 1) } catch { threw = true }
  check(threw, `${tag}: hurting an unknown spider throws`)
  const m = cs.mesh
  const tier = asset.tiers[MESH_TIER]
  check(m.isInstancedMesh && m.visible && m.count === cs.spiders.filter((q) => Math.hypot(q.p[0] - eye.x, q.p[1] + OY - eye.y, q.p[2] - eye.z) <= SPIDER.drawM).length && cs.tris === tier.index.count / 3 && cs.material.uniforms.uMap.value === asset.map, `${tag}: one instanced mesh draws them, the shipped spider's drawn tier in its own map`, `${m.count} instances, ${cs.tris} triangles each`)
  const leg = cs.geometry.getAttribute('aLeg')
  check(leg !== undefined && leg.array.some((v, i) => i % 2 === 1 && v > 0.9) && tier.getAttribute('iPose') === undefined && tier.getAttribute('skinIndex') !== undefined, `${tag}: its legs are baked onto a copy, the woods' tier left as it was`)
  const pose = cs.pose.array
  const inRange = () => cs.spiders.filter((q) => Math.hypot(q.p[0] - eye.x, q.p[1] + OY - eye.y, q.p[2] - eye.z) <= SPIDER.drawM)
  for (let i = 0; i < 72 * 8 && !inRange().some((q) => q.clip !== null); i++) cs.update(DT, eye, noLights)
  cs.update(DT, eye, noLights)
  const drawn = inRange()
  const swinging = drawn.filter((q, i) => q.clip !== null && pose[i * 3 + 1] > 0).length
  check(swinging > 0, `${tag}: a crawling spider's legs swing`, `${swinging} of ${drawn.length} drawn`)
  const box = new THREE.Box3().setFromBufferAttribute(asset.tiers[0].getAttribute('position'))
  const sz = new THREE.Vector3().setFromMatrixColumn(new THREE.Matrix4().fromArray(m.instanceMatrix.array, 0), 0).length() * (box.max.x - box.min.x)
  const s0d = cs.spiders.find((q) => Math.hypot(q.p[0] - eye.x, q.p[1] + OY - eye.y, q.p[2] - eye.z) <= SPIDER.drawM)
  check(Math.abs(sz - s0d.size * SPAN_M) < 1e-3, `${tag}: drawn SPAN_M across its legs a unit of size`, `${sz.toFixed(2)} m at size ${s0d.size.toFixed(2)}`)
  cs.dispose()
}
check(total >= 6, 'caves seat giant spiders', `${total} over ${SYSTEMS.length} caves`)
check(ceilings > 0 && walls > 0, 'they are found on ceilings and on walls', `${ceilings} ceiling samples, ${walls} wall samples`)
check(TICK_S > 0, 'the sim steps in fixed ticks')

if (failures > 0) { console.log(`\n${failures} failures`); process.exit(1) }
console.log('\nall ok')
