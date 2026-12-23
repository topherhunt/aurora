// The boats' tiller (v2/boats.js steers by it): a handle over the stern, a shaft bent down behind the hull and a rudder blade in the water, one rigid piece turning on a pin at the stern post's tip. Built in the rowboat pick's units (about 3.3 m to one) and cut from its colour map, so it joins the hull's own geometry and costs no draw.
import THREE from '../../three-instance.js'

/** The handle from the hinge to its end, and its fall toward her at rest, radians. */
export const HANDLE = { long: 0.3, slope: 0.3 }

// A patch of the hull's colour map that is clean plank, its grain along u, and the length of tiller it covers before it runs back the other way.
const WOOD = { u0: 0.33, u1: 0.51, v0: 0.56, v1: 0.62, long: 0.42 }
// Where a section's corners are cut, as a share of its half-widths: 0.6 a rounded plank, 0.414 a round bar.
const PLANK = 0.6
const ROUND = 0.414

const down = (s) => -s * Math.tan(HANDLE.slope)
// Stations [aft, up, half-width across, half-width in the tiller's plane] from the hinge.
const BAR = [
  ...[[0.3, 0.004], [0.297, 0.0085], [0.287, 0.0095], [0.278, 0.0068], [0.24, 0.0078], [0.19, 0.0068], [0.18, 0.0105], [0.165, 0.0085], [0, 0.0125]].map(([s, r]) => [-s, down(s), r, r]),
  [0.045, 0.004, 0.0125, 0.0125],
  [0.08, -0.014, 0.012, 0.0125],
  [0.1, -0.055, 0.0115, 0.012],
  [0.137, -0.37, 0.009, 0.01],
  [0.139, -0.385, 0.004, 0.004],
]
const BLADE = [
  [0.133, -0.255, 0.003, 0.012],
  [0.137, -0.262, 0.009, 0.022],
  [0.149, -0.3, 0.0115, 0.036],
  [0.156, -0.37, 0.0115, 0.044],
  [0.158, -0.43, 0.01, 0.046],
  [0.157, -0.455, 0.0075, 0.04],
  [0.155, -0.465, 0.003, 0.026],
]
const PIN = [
  [0, -0.05, 0.006, 0.006],
  [0, -0.046, 0.0165, 0.0165],
  [0, -0.018, 0.0165, 0.0165],
  [0, -0.012, 0.0095, 0.0095],
  [0, 0.014, 0.0095, 0.0095],
  [0, 0.016, 0.0155, 0.0155],
  [0, 0.022, 0.0145, 0.0145],
  [0, 0.026, 0.005, 0.005],
]

/** An eight-sided bar through `stations`, its corners cut at `cut` and shaded round, closed at both ends. */
function loft(stations, cut, out) {
  const first = out.pos.length / 3
  const ring = [[1, -cut], [1, cut], [cut, 1], [-cut, 1], [-1, cut], [-1, -cut], [-cut, -1], [cut, -1]]
  const { pos, uv, index } = out
  let along = 0
  const push = (x, y, z, v) => {
    const t = (along / WOOD.long) % 2
    pos.push(x, y, z)
    uv.push(WOOD.u0 + (WOOD.u1 - WOOD.u0) * (t > 1 ? 2 - t : t), WOOD.v0 + (WOOD.v1 - WOOD.v0) * v)
  }
  const n = stations.length
  push(0, stations[0][1], stations[0][0], 0.5)
  stations.forEach(([a, y, hx, hy], i) => {
    const p = stations[Math.max(0, i - 1)], q = stations[Math.min(n - 1, i + 1)]
    const ta = q[0] - p[0], ty = q[1] - p[1], l = Math.hypot(ta, ty)
    if (i > 0) along += Math.hypot(a - p[0], y - p[1])
    ring.forEach(([rx, ry], j) => push(rx * hx, y + (ry * hy * ta) / l, a - (ry * hy * ty) / l, (j < 4 ? j : 7 - j) / 3))
    if (i === 0) return
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8, r0 = first + 1 + (i - 1) * 8, r1 = r0 + 8
      index.push(r0 + j, r0 + k, r1 + j, r0 + k, r1 + k, r1 + j)
    }
  })
  push(0, stations[n - 1][1], stations[n - 1][0], 0.5)
  const last = pos.length / 3 - 1, end = last - 8
  for (let j = 0; j < 8; j++) {
    const k = (j + 1) % 8
    index.push(first, first + 1 + k, first + 1 + j, last, end + j, end + k)
  }
}

/** The tiller hinged at `hinge` on a hull whose bow is at `bow` along Z: a geometry at rest, whose vertices from `moving` on turn about the hinge and the rest are the pin. */
export function tillerGeometry(hinge, bow) {
  const out = { pos: [], uv: [], index: [] }
  loft(PIN, ROUND, out)
  const moving = out.pos.length / 3
  loft(BAR, ROUND, out)
  loft(BLADE, PLANK, out)
  // Aft is away from the bow: half a turn about the hinge, which keeps the winding.
  for (let i = 0; i < out.pos.length; i += 3) {
    out.pos[i] = hinge.x - bow * out.pos[i]
    out.pos[i + 1] += hinge.y
    out.pos[i + 2] = hinge.z - bow * out.pos[i + 2]
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2))
  geometry.setIndex(out.index)
  geometry.computeVertexNormals()
  return { geometry, moving }
}
