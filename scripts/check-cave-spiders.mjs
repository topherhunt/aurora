// The cave spiders (render/cave-spiders.js): giants on walls and ceilings, medium and small crawlers on walls and floors; they flee her body, giants hiss and back away from a torch, HP, never attack; the ones under PICK_M can be picked up and let go.
//
//   node scripts/check-cave-spiders.mjs
//
// The shader and how they look are not checked here.

import THREE from '../src/three-instance.js'
import { planCave } from '../src/v2/caves/build.js'
import { CaveSpiders, BREEDS, SPIDER, PICK_M, TAKEN, TINT, TICK_S } from '../src/v2/render/cave-spiders.js'
import { TINT_DARK, MESH_TIER } from '../src/v2/render/spiders.js'
import { taken } from '../src/v2/taken.js'
import { WALK } from '../src/v2/walk.js'
import { MOUTH_CLEAR_M, pastMouths } from '../src/v2/caves/route.js'
import { netsOf } from '../src/v2/render/stalkers.js'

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
const AWAKE = Object.fromEntries(Object.entries(BREEDS).map(([b, v]) => [b, v.awakeM]))
const wake = (m) => { for (const b of Object.keys(BREEDS)) BREEDS[b].awakeM = m === null ? AWAKE[b] : m }

// Darker than the wood spiders: every channel of the cave spider's multiplier on the shipped map is under the darkest wood spider's.
check(TINT.every((c) => c < TINT_DARK), 'a cave spider is tinted darker than the darkest wood spider', `${TINT.map((c) => c.toFixed(3)).join(', ')} vs ${TINT_DARK}`)
check(BREEDS.giant.size[0] >= PICK_M && BREEDS.medium.size[1] < PICK_M && BREEDS.small.size[1] < BREEDS.medium.size[0], 'giants are too big to pick up; medium and small ones are not')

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

let ceilings = 0, walls = 0, giantsAll = 0
for (const sys of SYSTEMS) {
  const plan = planCave(sys)
  const tag = `system ${sys.seed}`
  const f = plan.field
  const cs = new CaveSpiders(new THREE.Group(), {}, '', plan, OY)
  const far = { x: 1e5, y: OY, z: 1e5 }
  cs.update(DT, far, noLights, far.y - 1.6)
  check(!cs.mesh.visible && cs.mesh.count === 0, `${tag}: nothing is drawn before the shipped spider lands`)
  const asset = shipped()
  cs.setAsset(asset)
  let threw = false
  try { cs.update(DT, far, noLights, far.y + 1) } catch { threw = true }
  check(threw, `${tag}: an update with her feet over her eye throws`)

  // Seating.
  const giants = cs.spiders.filter((s) => s.breed === 'giant')
  const crawlers = cs.spiders.filter((s) => s.breed !== 'giant')
  giantsAll += giants.length
  check(giants.length >= 2 && giants.length <= SPIDER.giants, `${tag}: giants are seated`, `${giants.length}`)
  check(cs.spiders.every((s) => pastMouths(plan, netsOf(plan).net, ...s.p)), `${tag}: every spider is seated ${MOUTH_CLEAR_M} m or more in from the mouths, walking`)
  check(giants.every((s) => Math.abs(f.at(...s.p)) < 0.35 && s.n[1] <= 0.6 && s.size >= PICK_M), `${tag}: each giant starts on a wall or ceiling, not a floor`)
  const mouths = plan.graph.nodes.filter((q) => q.kind === 'mouth')
  check(giants.every((s) => mouths.every((m) => Math.hypot(m.x - s.p[0], m.z - s.p[2]) > 20)), `${tag}: no giant at a mouth`)
  const medium = crawlers.filter((s) => s.breed === 'medium'), small = crawlers.filter((s) => s.breed === 'small')
  const inBreed = (s) => s.size >= BREEDS[s.breed].size[0] && s.size <= BREEDS[s.breed].size[1]
  check(medium.length >= 20 && small.length >= 60 && crawlers.every(inBreed), `${tag}: medium and small crawlers are seated, each its breed's size`, `${medium.length} medium, ${small.length} small`)
  const onFloor = crawlers.filter((s) => s.n[1] > 0.6).length, onWall = crawlers.filter((s) => Math.abs(s.n[1]) < 0.5).length
  check(crawlers.every((s) => Math.abs(f.at(...s.p)) < 0.05) && onFloor > crawlers.length / 3 && onWall > 0, `${tag}: crawlers start on the rock, on floors and on walls`, `${onFloor} on floors, ${onWall} on walls`)

  // The rest runs on the giants and a share of the crawlers, all awake, her far off.
  cs.spiders = [...giants, ...crawlers.filter((_, i) => i % Math.ceil(crawlers.length / 40) === 0)]
  const sample = cs.spiders.filter((s) => s.breed !== 'giant')
  wake(1e9)

  // Crawling, no light: 90 s. Each stays on the rock, a giant never on a floor, and most move.
  const start = cs.spiders.map((s) => [...s.p])
  let off = 0, floors = 0, crawlFloors = 0, steps = 0
  for (let i = 0; i < 90 * 72; i++) {
    cs.update(DT, far, noLights, far.y - 1.6)
    if (i % 24 === 0) for (const s of cs.spiders) {
      steps++
      if (Math.abs(f.at(...s.p)) > 0.35) off++
      if (s.breed !== 'giant') { if (s.n[1] > 0.61) crawlFloors++; continue }
      if (s.n[1] > 0.61) floors++
      if (s.n[1] < -0.5) ceilings++
      else if (Math.abs(s.n[1]) < 0.5) walls++
    }
  }
  const moved = cs.spiders.map((s, i) => Math.hypot(s.p[0] - start[i][0], s.p[1] - start[i][1], s.p[2] - start[i][2]))
  check(off === 0 && floors === 0, `${tag}: over 90 s every sampled position stays on the rock, and no giant's on the floor`, `${steps} samples, ${off} off the rock, ${floors} giants on a floor`)
  check(crawlFloors > 0, `${tag}: crawlers walk the floors`, `${crawlFloors} samples on a floor`)
  const went = cs.spiders.filter((s, i) => moved[i] > Math.min(1, s.size * 2))
  check(went.length >= Math.ceil(cs.spiders.length / 2), `${tag}: most spiders crawl somewhere`, `${went.length} of ${cs.spiders.length} moved over twice their span (up to 1 m)`)

  // The light: a torch 2 m off a giant on the open side, 45 degrees off its wall so that away from it is a way along the wall, makes it hiss, then back off with its face to the light.
  const s0 = cs.spiders[0]
  const hissed = []
  cs.onHiss = (s) => hissed.push(s.id)
  const open = [0, 1, 2].map((k) => s0.p[k] + (s0.n[k] + s0.h[k]) * Math.SQRT2)
  const torch = new THREE.Vector4(open[0], open[1] + OY, open[2], 1)
  const lights = [torch, ...noLights.slice(1)]
  const d0 = Math.hypot(s0.p[0] - open[0], s0.p[1] - open[1], s0.p[2] - open[2])
  for (let i = 0; i < 72 * 0.5; i++) cs.update(DT, far, lights, far.y - 1.6)
  check(hissed.includes(s0.id) && s0.state === 'hiss', `${tag}: a torch 2 m off the wall makes the giant hiss and rear`, `state ${s0.state}, rear ${s0.rear.toFixed(2)}`)
  check(sample.every((s) => !hissed.includes(s.id)), `${tag}: a crawler does not hiss at a torch`)
  // Reared as the woods' spiders rear: its drawn up axis pitched off the wall's normal.
  const up = new THREE.Vector3().setFromMatrixColumn(new THREE.Matrix4().fromArray(cs.mesh.instanceMatrix.array, 0), 1).normalize()
  const pitch = Math.acos(Math.min(1, up.dot(new THREE.Vector3(...s0.n))))
  check(s0.rear > 0.5 && pitch > 0.2, `${tag}: rearing pitches its body off the wall`, `${pitch.toFixed(2)} rad at rear ${s0.rear.toFixed(2)}`)
  const startAt = [...s0.p]
  for (let i = 0; i < 72 * 6; i++) cs.update(DT, far, lights, far.y - 1.6)
  const toLight = [open[0] - s0.p[0], open[1] - s0.p[1], open[2] - s0.p[2]]
  const dn = Math.hypot(...toLight)
  const movedAway = Math.hypot(s0.p[0] - startAt[0], s0.p[1] - startAt[1], s0.p[2] - startAt[2])
  check(dn > d0 + 0.2, `${tag}: it backs away from the light`, `moved ${movedAway.toFixed(2)} m, now ${dn.toFixed(2)} m from the torch (was ${d0.toFixed(2)})`)
  check(s0.state !== 'retreat' || (s0.face[0] * toLight[0] + s0.face[1] * toLight[1] + s0.face[2] * toLight[2]) / dn > 0, `${tag}: backing away it keeps its face to the light`)
  torch.w = 0
  for (let i = 0; i < 72 * 4; i++) cs.update(DT, far, noLights, far.y - 1.6)
  check(s0.state === 'wander' || s0.state === 'pause', `${tag}: with the light gone it goes back to crawling`, s0.state)

  // Her body: a crawler on the floor she comes within a metre of runs from her, rustling, and calms once she is far or it is cornered.
  const runner = sample.find((s) => s.n[1] > 0.6 && s.state !== 'dead')
  const off0 = WALK.radius + 1
  const her = { x: runner.p[0] + off0, y: runner.p[1] + OY + 1.6, z: runner.p[2] }
  const herD = () => Math.hypot(runner.p[0] - her.x, runner.p[2] - her.z) - WALK.radius
  cs.voices([])
  cs.update(TICK_S, her, noLights, her.y - 1.6)
  check(runner.state === 'flee' && runner.clip === 'run' && 1 < SPIDER.fleeM + runner.size / 2, `${tag}: a crawler 1 m off her body flees`, `state ${runner.state}, clip ${runner.clip}`)
  const fright = cs.voices([]).filter((v) => Math.abs(v.x - runner.p[0]) < 1 && Math.abs(v.z - runner.p[2]) < 1)
  check(fright.length >= 1 && fright.every((v) => v.sound === 'crawl' && v.rate > 0 && v.gain > 0), `${tag}: it rustles as it takes fright`, `${fright.length} rustles`)
  let calmAt = -1
  // A small one runs its fleeToM at under 0.2 m/s.
  for (let i = 0; i < 72 * 60 && calmAt < 0; i++) {
    cs.update(DT, her, noLights, her.y - 1.6)
    if (runner.state !== 'flee') calmAt = i / 72
  }
  check(herD() > 1 + 0.1 && calmAt > 0, `${tag}: it gets away from her and calms`, `${herD().toFixed(2)} m off her body, calm after ${calmAt.toFixed(1)} s`)
  for (let i = 0; i < 72; i++) cs.update(DT, her, noLights, her.y - 1.6)
  check(runner.state !== 'flee' || herD() >= SPIDER.fleeM + runner.size / 2, `${tag}: calmed, it does not run again until she has left and come back`, `state ${runner.state}`)

  // HP and death.
  const s1 = cs.spiders[1]
  const maxHp = BREEDS[s1.breed].hp
  const died = []
  cs.onDeath = (s) => died.push(s.id)
  const r1 = cs.hurt(s1.id, 3)
  check(r1.hp === maxHp - 3 && !r1.dead && died.length === 0, `${tag}: a hurt spider keeps the rest of its HP`, `${r1.hp}/${maxHp}`)
  const r2 = cs.hurt(s1.id, 999)
  const frozen = [...s1.p]
  for (let i = 0; i < 72 * 4; i++) cs.update(DT, far, noLights, far.y - 1.6)
  check(r2.dead && r2.hp === 0 && died.length === 1 && died[0] === s1.id && s1.state === 'dead' && frozen.every((c, k) => c === s1.p[k]), `${tag}: at 0 HP the death hook fires once and the spider stays put`, `died ${died.join(',')}`)
  cs.hurt(s1.id, 3)
  check(died.length === 1, `${tag}: a corpse does not die twice`)
  cs.remove(s1.id)
  check(!cs.spiders.some((s) => s.id === s1.id) && cs.list().every((l) => Number.isFinite(l.x) && Number.isFinite(l.y) && l.y < 0 && l.hp >= 0 && l.maxHp === BREEDS[l.breed].hp), `${tag}: remove drops it and list() gives world positions`)
  threw = false
  try { cs.hurt(9999, 1) } catch { threw = true }
  check(threw, `${tag}: hurting an unknown spider throws`)

  // The mesh.
  cs.update(DT, far, noLights, far.y - 1.6)
  const m = cs.mesh
  const tier = asset.tiers[MESH_TIER]
  check(m.isInstancedMesh && m.visible && m.count === cs.spiders.length && cs.tris === tier.index.count / 3 && cs.material.uniforms.uMap.value === asset.map, `${tag}: one instanced mesh draws them, the shipped spider's drawn tier in its own map`, `${m.count} instances, ${cs.tris} triangles each`)
  const leg = cs.geometry.getAttribute('aLeg')
  check(leg !== undefined && leg.array.some((v, i) => i % 2 === 1 && v > 0.9) && tier.getAttribute('iPose') === undefined && tier.getAttribute('skinIndex') !== undefined, `${tag}: its legs are baked onto a copy, the woods' tier left as it was`)
  for (let i = 0; i < 72 * 8 && !cs.spiders.some((q) => q.clip !== null); i++) cs.update(DT, far, noLights, far.y - 1.6)
  cs.update(DT, far, noLights, far.y - 1.6)
  const pose = cs.pose.array
  const swinging = cs.spiders.filter((q, i) => q.clip !== null && pose[i * 3 + 1] > 0).length
  check(swinging > 0, `${tag}: a crawling spider's legs swing`, `${swinging} of ${cs.spiders.length} drawn`)
  for (const i of [0, cs.spiders.length - 1]) {
    const sz = new THREE.Vector3().setFromMatrixColumn(new THREE.Matrix4().fromArray(m.instanceMatrix.array, i * 16), 0).length()
    check(Math.abs(sz - cs.spiders[i].size) < 1e-3, `${tag}: a ${cs.spiders[i].breed} spider is drawn its size across its legs`, `${sz.toFixed(2)} m at size ${cs.spiders[i].size.toFixed(2)}`)
  }
  wake(null)

  // Picking up: never a giant; one under PICK_M comes off the rock, and its seat stays empty in the cave built again.
  check(giants.every((g) => { const h = cs.pickAt(g.p[0], g.p[1] + OY, g.p[2], 0.5); return h === null || h.s.breed !== 'giant' }), `${tag}: a hand on a giant does not pick it up`)
  const prey = sample.find((s) => s.state !== 'dead' && cs.spiders.includes(s))
  const hit = cs.pickAt(prey.p[0], prey.p[1] + OY, prey.p[2], 0.3)
  check(hit !== null && hit.s === prey && hit.dist === 0 && hit.size === prey.size, `${tag}: a hand on a crawler picks it`, hit === null ? 'no hit' : `${hit.s.breed} ${hit.size.toFixed(2)} m`)
  const got = cs.take(hit)
  check(got === prey && !cs.spiders.includes(prey) && taken.has(TAKEN, prey.home[0], prey.home[1]), `${tag}: take lifts it off and records its seat`)
  const again = new CaveSpiders(new THREE.Group(), {}, '', plan, OY)
  check(!again.spiders.some((s) => s.home !== null && s.home[0] === prey.home[0] && s.home[1] === prey.home[1]) && again.spiders.length === giants.length + crawlers.length - 1, `${tag}: the cave built again does not seat the one she took`, `${again.spiders.length} seated`)

  // Letting go, a metre over a floor spider with open air there: seated on the floor under the hand, in flight from her; not when the room is full, and never a giant.
  const spot = again.spiders.find((s) => s.breed !== 'giant' && s.n[1] > 0.8 && f.at(s.p[0], s.p[1] + 1.1, s.p[2]) < 0)
  const n0 = again.spiders.length
  const ok = again.release({ kind: 'spider', size: prey.size }, spot.p[0], spot.p[1] + OY + 1, spot.p[2])
  const back = again.spiders.at(-1)
  check(ok && again.spiders.length === n0 + 1 && back.home === null && back.state === 'flee' && back.size === prey.size && back.breed === (prey.size >= BREEDS.medium.size[0] ? 'medium' : 'small') && Math.abs(f.at(...back.p)) < 0.05 && Math.abs(back.p[1] - spot.p[1]) < 0.5, `${tag}: a spider let go lands on the rock under the hand and runs`, `${ok}, ${back.breed} at ${(back.p[1] - spot.p[1]).toFixed(2)} m off the floor there`)
  const cap = again.cap
  again.cap = again.spiders.length
  check(again.release({ kind: 'spider', size: prey.size }, spot.p[0], spot.p[1] + OY + 1, spot.p[2]) === false, `${tag}: a full cave lets the hand drop it as a thing instead`)
  again.cap = cap
  threw = false
  try { again.release({ kind: 'spider', size: PICK_M }, spot.p[0], spot.p[1] + OY + 1, spot.p[2]) } catch { threw = true }
  check(threw, `${tag}: letting go a spider too big to have held throws`)

  // A peer's take.
  const peerTook = again.spiders.find((s) => s.home !== null && s.breed !== 'giant')
  check(!again.evict('spider:tree0', peerTook.home[0], peerTook.home[1]) && !again.evict(TAKEN, 1e6, 1e6), `${tag}: evict ignores a woods key or a seat it does not have`)
  check(again.evict(TAKEN, peerTook.home[0], peerTook.home[1]) && !again.spiders.includes(peerTook) && taken.has(TAKEN, peerTook.home[0], peerTook.home[1]), `${tag}: a peer's take evicts that spider here`)

  // The cost: her on a floor among them all, each breed awake only within its awakeM.
  again.setAsset(asset)
  const herOn = { x: spot.p[0], y: spot.p[1] + OY + 1.6, z: spot.p[2] }
  for (let i = 0; i < 72; i++) again.update(DT, herOn, noLights, herOn.y - 1.6)
  const t0 = performance.now()
  for (let i = 0; i < 72 * 10; i++) again.update(DT, herOn, noLights, herOn.y - 1.6)
  const ms = (performance.now() - t0) / (72 * 10)
  check(ms < 0.5, `${tag}: an update among them all costs under 0.5 ms`, `${ms.toFixed(3)} ms for ${again.spiders.length} spiders, ${again.mesh.count} awake`)
  again.dispose()
  cs.dispose()
}
check(giantsAll >= 6, 'caves seat giant spiders', `${giantsAll} over ${SYSTEMS.length} caves`)
check(ceilings > 0 && walls > 0, 'giants are found on ceilings and on walls', `${ceilings} ceiling samples, ${walls} wall samples`)
check(TICK_S > 0, 'the sim steps in fixed ticks')

if (failures > 0) { console.log(`\n${failures} failures`); process.exit(1) }
console.log('\nall ok')
