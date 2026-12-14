// The shared pather (src/v2/pathing.js): round a wall, through a gap only as wide as its capsule and under a roof only as high, giving up
// past giveUpM or after persistS without nearing and taking up again once its target moves, one plan at a time spread over frames
// within PATH.frameMs of each, and in a real cave.
import { PATH, Pather } from '../src/v2/pathing.js'
import { planCave } from '../src/v2/caves/build.js'
import { CaveWalk } from '../src/v2/caves/walk.js'

let failures = 0
const check = (ok, label, detail = '') => {
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `   ${detail}` : ''}`)
}

const H = 10
// Open ground at H; boxes of rock 3 m high; roofs, boxes of open ground under a ceiling `roof` m up.
const flat = (rocks, roofs = []) => {
  const inside = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1
  return {
    inside: (x, z) => rocks.some((b) => inside(b, x, z)),
    heightAt: (x, z) => (rocks.some((b) => inside(b, x, z)) ? H + 3 : H),
    obstacleAt: () => null,
    ceilingAt: (x, z) => { const r = roofs.find((b) => inside(b, x, z)); return r === undefined ? Infinity : H + r.roof },
  }
}
const gait = (o = {}) => ({ radius: 0.4, height: 1, step: 0.05, slope: 1, giveUpM: 40, persistS: 20, progressM: 1, ...o })
const DT = 1 / 30, V = 1.5

// Walks a creature from (x, z) toward (tx, tz) by its route for up to `s` seconds: its track, whether its capsule's rim ever stood in rock, and where it ended.
const walk = (w, g, x, z, tx, tz, near, s, pather = new Pather(w)) => {
  const r = pather.route(g), me = { x, y: H, z }, out = { x: 0, z: 0 }, track = []
  let hit = 0
  for (let t = 0; t < s; t += DT) {
    const to = pather.steer(r, me, tx, tz, near, t, out)
    if (to === null) { if (Math.hypot(tx - me.x, tz - me.z) <= near + 0.05) break; continue }
    const d = Math.hypot(to.x - me.x, to.z - me.z), k = Math.min(1, V * DT / Math.max(d, 1e-9))
    me.x += (to.x - me.x) * k; me.z += (to.z - me.z) * k
    track.push(me.x, me.z)
    const rim = g.radius - 0.1
    if ([[0, 0], [rim, 0], [-rim, 0], [0, rim], [0, -rim]].some(([dx, dz]) => w.inside(me.x + dx, me.z + dz))) hit++
  }
  const far = Math.max(...track.filter((_, i) => i % 2).map(Math.abs))
  return { me, hit, far, left: Math.hypot(tx - me.x, tz - me.z), pather, r }
}

{
  console.log('\nround, through and under')
  const wall = flat([{ x0: 5, x1: 6, z0: -7, z1: 7 }])
  const a = walk(wall, gait(), 0, 0, 12, 0, 1, 60)
  check(a.hit === 0 && a.left <= 1.05 && a.far > 7, 'round a wall 14 m long across its way, never in it', `${a.left.toFixed(2)} m short, ${a.far.toFixed(1)} m out, ${a.hit} frames in it`)
  check(walk(flat([]), gait(), 0, 0, 12, 0, 1, 60).r.direct, 'on open ground it plans no path, heading straight for it')

  // A wall 24 m long with a gap 1.2 m wide: a narrow creature goes through it, a wide one round. Its capsule is read to half a cell (0.25 m).
  const gap = flat([{ x0: 5, x1: 6, z0: -12, z1: -0.6 }, { x0: 5, x1: 6, z0: 0.6, z1: 12 }])
  const thin = walk(gap, gait({ radius: 0.25 }), 0, 3, 12, 3, 1, 60), wide = walk(gap, gait({ radius: 0.9 }), 0, 3, 12, 3, 1, 90)
  check(thin.hit === 0 && thin.left <= 1.05 && thin.far < 5, 'a 0.5 m wide one goes through a 1.2 m gap', `${thin.left.toFixed(2)} m short, ${thin.far.toFixed(1)} m out`)
  check(wide.hit === 0 && wide.left <= 1.05 && wide.far > 12, 'a 1.8 m wide one goes round it', `${wide.left.toFixed(2)} m short, ${wide.far.toFixed(1)} m out`)

  // The same gap, open but under a roof 1.2 m up: a short creature ducks under it, a tall one goes round.
  const arch = flat([{ x0: 5, x1: 6, z0: -12, z1: -1.5 }, { x0: 5, x1: 6, z0: 1.5, z1: 12 }], [{ x0: 4, x1: 7, z0: -1.5, z1: 1.5, roof: 1.2 }])
  const low = walk(arch, gait({ height: 1 }), 0, 0, 12, 0, 1, 60), tall = walk(arch, gait({ height: 1.5 }), 0, 0, 12, 0, 1, 90)
  check(low.left <= 1.05 && low.far < 2, 'a 1 m tall one goes under a 1.2 m roof', `${low.far.toFixed(1)} m out`)
  check(tall.left <= 1.05 && tall.far > 12, 'a 1.5 m tall one goes round it', `${tall.far.toFixed(1)} m out`)
}

{
  console.log('\ngiving up')
  const p = new Pather(flat([])), out = { x: 0, z: 0 }, me = { x: 0, y: H, z: 0 }
  const r = p.route(gait({ giveUpM: 40 }))
  check(p.steer(r, me, 45, 0, 1, 0, out) === null && r.gaveUp, 'it gives up on one past its giveUpM')
  check(p.steer(r, me, 39, 0, 1, 1, out) !== null, 'and takes it up again once it comes back in reach')

  // Shut in a ring of rock it cannot reach: after persistS without nearing it gives up, until its target moves resetM.
  const ring = flat([{ x0: 8, x1: 9, z0: -3, z1: 3 }, { x0: 15, x1: 16, z0: -3, z1: 3 }, { x0: 8, x1: 16, z0: -3, z1: -2 }, { x0: 8, x1: 16, z0: 2, z1: 3 }])
  const q = new Pather(ring), g = gait({ persistS: 5 }), s = q.route(g), at = { x: 0, y: H, z: 0 }
  let quit = NaN
  for (let t = 0; t < 30 && Number.isNaN(quit); t += DT) {
    const to = q.steer(s, at, 12, 0, 1, t, out)
    if (to === null) { if (s.gaveUp) quit = t; continue }
    const d = Math.hypot(to.x - at.x, to.z - at.z), k = Math.min(1, V * DT / Math.max(d, 1e-9))
    at.x += (to.x - at.x) * k; at.z += (to.z - at.z) * k
  }
  check(quit > g.persistS && quit < g.persistS + 10, `shut away from it, it gives up ${g.persistS} s after it stops nearing`, `at ${quit.toFixed(1)} s, ${Math.hypot(12 - at.x, at.z).toFixed(1)} m off`)
  check(q.steer(s, at, 12, 0.5 * PATH.resetM, 1, quit + 1, out) === null, `a target moved under ${PATH.resetM} m keeps it given up`)
  let back = null
  for (let t = quit + 2; back === null && t < quit + 2 + PATH.replanS * 3; t += DT) back = q.steer(s, at, 12 - PATH.resetM - 0.5, 0, 1, t, out)
  check(back !== null && !s.gaveUp, `moved ${PATH.resetM} m, it tries again`)
}

{
  console.log('\nthe budget')
  // A budget so small each frame reads a cell or two: a plan spreads over frames, and a second route waits for it.
  const p = new Pather(flat([{ x0: 5, x1: 6, z0: -7, z1: 7 }]), { frameMs: 0.01 }), out = { x: 0, z: 0 }, me = { x: 0, y: H, z: 0 }
  const a = p.route(gait()), b = p.route(gait())
  let t = 0, bWaited = true
  for (; p.stats.plans === 0 && t < 30; t += DT) {
    p.steer(a, me, 12, 0, 1, t, out)
    if (p.job !== null) bWaited &&= p.steer(b, me, 12, 0, 1, t, out) === null && b.planT === -Infinity
  }
  check(p.stats.plans === 1 && p.stats.frames > 10 && a.path.length > 0 && bWaited, 'a plan over its frame\'s budget goes on over the frames after, the next route waiting', `${p.stats.frames} frames`)
  for (; p.stats.plans === 1 && t < 30; t += DT) p.steer(b, me, 12, 0, 1, t, out)
  check(p.stats.plans === 2 && b.path.length > 0, 'then the next route plans')
  const planned = p.stats.frames
  p.steer(a, me, 12, 0, 1, a.planT + 0.5 * PATH.replanS, out)
  check(p.stats.frames === planned, `a route replans no sooner than ${PATH.replanS} s`)
}

{
  console.log('\nin a real cave')
  // Along each walkway of four caves up to 30 m long, end to end, for a creature as big as a bone drake: that it is found, and what each frame of it costs.
  const OY = -2000, slices = [], frames = []
  let whole = 0, plans = 0
  for (const seed of [11, 12, 13, 14]) {
    const sys = planCave({ seed, entries: [{ x: 0, z: 0, dx: 0, dz: 1 }] })
    const cw = new CaveWalk(sys.field, sys.graph, sys.props.obstacles, OY)
    const p = new Pather(cw), out = { x: 0, z: 0 }
    for (const e of sys.graph.edges) {
      if (e.kind !== 'walk' || e.pts.at(-1).s > 30) continue
      const a = e.pts[0], b = e.pts.at(-1), r = p.route(gait({ radius: 0.4, height: 1.2 }))
      cw.hintY = a.y + OY + 0.5
      const from = { x: a.x, y: cw.heightAt(a.x, a.z), z: a.z }, hint = cw.hintY
      let t = 1000 * plans, n = 0
      for (; (n === 0 || p.job !== null) && n < 2000; n++, t += DT) {
        const t0 = performance.now()
        p.steer(r, from, b.x, b.z, 1, t, out)
        slices.push(performance.now() - t0)
      }
      if (cw.hintY !== hint) throw new Error('the pather left the cave walk\'s hintY moved')
      frames.push(n)
      plans++
      if (r.whole) whole++
    }
  }
  const at = (v, q) => [...v].sort((a, b) => a - b)[Math.floor(q * (v.length - 1))]
  check(whole >= 0.9 * plans, 'nine walkways in ten it finds its way along, the rest too far round or too tight for it', `${whole} of ${plans}`)
  // Its steps of work are a few tenths of a millisecond; the worst frame is the runtime's collector, so the 99th percentile is held.
  check(at(slices, 0.99) < PATH.frameMs + 0.5, `no frame spends much over its ${PATH.frameMs} ms on it`, `${at(slices, 0.99).toFixed(2)} ms the 99th percentile, ${at(slices, 1).toFixed(2)} ms the worst`)
  check(at(frames, 0.9) * DT < 1, 'nearly every plan done inside a second', `${at(frames, 0.5)} frames the median, ${at(frames, 0.9)} the 90th percentile, ${at(frames, 1)} the worst`)
}

console.log(failures === 0 ? '\nall pathing checks passed' : `\n${failures} pathing check(s) failed`)
process.exit(failures === 0 ? 0 : 1)
