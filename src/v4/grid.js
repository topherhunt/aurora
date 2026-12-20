// The island's window: the middle 4096 m of the 8192 m world at 2 m, on the 256 m tile lines (src/v3/tiles.js). Texel (i, j) sits at
// (-HALF + i * CELL, -HALF + j * CELL). Outside it there is only sea bed, held at the 8 m base.
export const N = 2049, CELL = 2, HALF = 2048

export const at = (i, j) => j * N + i
export const texel = (v) => Math.max(0, Math.min(N - 1, Math.round((v + HALF) / CELL)))
export const cellAt = (x, z) => texel(z) * N + texel(x)
export const xOf = (k) => -HALF + (k % N) * CELL
export const zOf = (k) => -HALF + ((k / N) | 0) * CELL

/** Bilinear height at (x, z), clamped to the window. */
export function sample(h, x, z) {
  const u = Math.max(0, Math.min(N - 1.001, (x + HALF) / CELL)), v = Math.max(0, Math.min(N - 1.001, (z + HALF) / CELL))
  const i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * N + i
  return (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fz) + (h[k + N] * (1 - fx) + h[k + N + 1] * fx) * fz
}

/** Rise over run at texel k, over `s` texels either way. */
export function slopeAt(h, k, s = 1) {
  const i = k % N, j = (k / N) | 0
  const i0 = Math.max(0, i - s), i1 = Math.min(N - 1, i + s), j0 = Math.max(0, j - s), j1 = Math.min(N - 1, j + s)
  return Math.hypot((h[j * N + i1] - h[j * N + i0]) / ((i1 - i0) * CELL), (h[j1 * N + i] - h[j0 * N + i]) / ((j1 - j0) * CELL))
}

// One box pass of radius R along the rows, written transposed, so two of them blur both ways and end the right way round.
function pass(src, R) {
  const out = new Float32Array(N * N)
  for (let j = 0; j < N; j++) {
    let s = 0, c = 0
    const row = j * N
    for (let i = -R; i < N; i++) {
      if (i + R < N) { s += src[row + i + R]; c++ }
      if (i - R - 1 >= 0) { s -= src[row + i - R - 1]; c-- }
      if (i >= 0) out[i * N + j] = s / c
    }
  }
  return out
}

/** A blur of about sigma `metres`: three box passes, near enough a Gaussian. */
export function blur(h, metres) {
  const R = Math.max(1, Math.round(metres / CELL))
  let out = h
  for (let p = 0; p < 3; p++) out = pass(pass(out, R), R)
  return out
}

/** The p-quantile of a list. */
export const quantile = (list, p) => Float32Array.from(list).sort()[Math.min(list.length - 1, Math.floor(list.length * p))]
