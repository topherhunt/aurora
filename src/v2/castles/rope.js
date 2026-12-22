// The summit rope, drawn as part of its castle's exterior mesh: coiled on the roof `back` m in from where it hangs until she clicks it
// (render/castles.js ropeOn), then hanging from `lift` over the roof to the foot of the face. A ray within `grab` of the coil or the
// hanging top takes it. three itself is a stub in the castle worker, so the tubes are laid out by hand.
import { CASTLE } from './layout.js'
import { SLOT_COUNT } from './shell.js'

export const ROPE = { r: 0.017, sides: 7, coil: 0.22, rings: 6, back: 2.2, lift: 0.45, grab: 0.35 }
/** The rope's material slot, after the shell's own. */
export const ROPE_SLOT = SLOT_COUNT

/** The unit from where the rope `r` (portals().rope) hangs in toward the summit. */
export const ropeBack = (r) => { const u = r.from[0] - r.x, v = r.from[1] - r.z, l = Math.hypot(u, v); return [u / l, v / l] }

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** Onto `out`, a tube of ROPE.r through `hoops`, each { c: centre, e, f: units across it with e x f along the tube, v: its texture v }. */
function tube(hoops, out) {
  const at = ({ c, e, f, v }, k) => {
    const b = (k / ROPE.sides) * 2 * Math.PI, n = [0, 1, 2].map((i) => e[i] * Math.cos(b) + f[i] * Math.sin(b))
    out.normal.push(...n)
    out.position.push(c[0] + n[0] * ROPE.r, c[1] + n[1] * ROPE.r, c[2] + n[2] * ROPE.r)
    out.uv.push(k / ROPE.sides, v)
  }
  for (let j = 0; j + 1 < hoops.length; j++) for (let k = 0; k < ROPE.sides; k++) {
    const [p, q] = [hoops[j], hoops[j + 1]]
    at(p, k); at(p, k + 1); at(q, k + 1)
    at(p, k); at(q, k + 1); at(q, k)
  }
}

/** A straight run from a to b, its texture tiling square along it. */
function run(a, b, out) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), t = d.map((x) => x / L)
  const s = cross(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t), sl = Math.hypot(...s), e = s.map((x) => x / sl), f = cross(t, e)
  tube([{ c: a, e, f, v: 0 }, { c: b, e, f, v: L / (4 * Math.PI * ROPE.r) }], out)
}

/** A flat coil of `n` rings about (x, z) at height `y`, its outer turns laid again on top. */
function rings(n, x, y, z, out) {
  for (let i = 0; i < n; i++) {
    const up = i >= n - Math.floor(n / 3) ? 1 : 0, rad = ROPE.coil - 2.1 * ROPE.r * (up ? n - 1 - i : i), h = y + ROPE.r * (1 + 1.8 * up)
    tube(Array.from({ length: 17 }, (_, j) => {
      const a = (j / 16) * 2 * Math.PI, e = [Math.cos(a), 0, Math.sin(a)]
      return { c: [x + e[0] * rad, h, z + e[2] * rad], e, f: [0, 1, 0], v: (a * rad) / (4 * Math.PI * ROPE.r) }
    }), out)
  }
}

/** The two looks of rope `r` as castle-local arrays: `coil` on the roof, and `hang`, over the parapet and down the face. */
export function ropeArrays(r) {
  const [u, v] = ropeBack(r), top = r.top + ROPE.lift, tie = [r.x + u * ROPE.back, top, r.z + v * ROPE.back]
  const empty = () => ({ position: [], normal: [], uv: [] }), coil = empty(), hang = empty()
  rings(ROPE.rings, tie[0], r.top, tie[2], coil)
  rings(1, tie[0], r.top, tie[2], hang)
  run([tie[0], r.top + ROPE.r, tie[2]], tie, hang)
  run(tie, [r.x, top, r.z], hang)
  run([r.x, top, r.z], [r.x, -CASTLE.raise, r.z], hang)
  return { coil, hang }
}

/** Shell arrays `d` with the rope's looks on either end, coil first, so a draw range over all but one end shows the other
 * (ropeRange): white, and unlit by the court's fires. */
export function withRope(d, { coil, hang }) {
  const nc = coil.position.length / 3, nd = d.position.length / 3, total = nc + nd + hang.position.length / 3, out = {}
  for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    out[k] = new Float32Array(total * w)
    out[k].set(coil[k]); out[k].set(d[k], nc * w); out[k].set(hang[k], (nc + nd) * w)
  }
  out.color = new Float32Array(total * 3).fill(1)
  out.color.set(d.color, nc * 3)
  out.light = new Float32Array(total * 3)
  out.light.set(d.light, nc * 3)
  out.groups = [[0, nc, ROPE_SLOT], ...d.groups.map(([s, n, slot]) => [s + nc, n, slot]), [nc + nd, total - nc - nd, ROPE_SLOT]]
  return out
}

/** The draw range [start, count] over a withRope geometry's `groups` with the rope let `down`, or coiled. */
export function ropeRange(groups, down) {
  const coil = groups[0], hang = groups[groups.length - 1]
  return down ? [coil.count, hang.start + hang.count - coil.count] : [0, hang.start]
}
