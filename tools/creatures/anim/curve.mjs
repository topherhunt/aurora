/**
 * The curves a pose handle follows between its keys. A knot is `{ t, v, hit }`, `hit` marking an impact: reached still speeding up, as a fall is, and left from rest.
 */

const smooth = (u) => u * u * (3 - 2 * u)

/** `[a, b]`, the knots either side of `t`, and their index; or the value itself at or past an end. */
function segment(knots, t) {
  if (t <= knots[0].t) return { v: knots[0].v }
  const last = knots[knots.length - 1]
  if (t >= last.t) return { v: last.v }
  let i = 0
  while (knots[i + 1].t < t) i++
  return { i, a: knots[i], b: knots[i + 1] }
}

/** Comes to rest at every knot. */
export function easeAt(knots, t) {
  const { v, a, b } = segment(knots, t)
  return v ?? a.v + (b.v - a.v) * smooth((t - a.t) / (b.t - a.t))
}

/** The speed through knot `i`: zero at the ends and at a turn, else the weighted harmonic mean of the speeds either side, which never overshoots a knot (Fritsch-Butland). */
function speedAt(knots, i) {
  const was = knots[i - 1], key = knots[i], next = knots[i + 1]
  if (!was || !next) return 0
  const h0 = key.t - was.t, h1 = next.t - key.t
  const d0 = (key.v - was.v) / h0, d1 = (next.v - key.v) / h1
  if (d0 * d1 <= 0) return 0
  return (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1)
}

/** Runs through the knots on one curve, resting only at the ends, at a turn and after a hit. */
export function flowAt(knots, t) {
  const { v, i, a, b } = segment(knots, t)
  if (v !== undefined) return v
  if (a.v === b.v) return a.v
  const h = b.t - a.t
  const slope = (b.v - a.v) / h
  const leave = a.hit ? 0 : speedAt(knots, i)
  // Constant acceleration from `leave` covers the segment when it arrives at twice the mean speed less `leave`.
  const arrive = b.hit ? Math.max(0, 2 - leave / slope) * slope : speedAt(knots, i + 1)
  const u = (t - a.t) / h
  return a.v + (b.v - a.v) * smooth(u) + h * u * (1 - u) * (leave * (1 - u) - arrive * u)
}
