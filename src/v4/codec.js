// Height grids as files: whole centimetres, each stored as what it adds to the plane through its three neighbours, high bytes then low, gzipped. Runs in the browser, a worker and node.
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())

export const MID = 20000 // the height (cm) stored as 0, so 16 bits hold -127 m to 527 m

/** Metres to whole centimetres over MID; the sea bed in steps of 10 cm from 3 m down and 50 cm from 20 m down. */
export const toCm = (h) => Int16Array.from(h, (v) => {
  const step = v > -3 ? 1 : v > -20 ? 10 : 50, cm = Math.round((v * 100) / step) * step - MID
  if (!(cm >= -32768 && cm <= 32767)) throw new Error(`toCm: ${v} m is outside what 16 bits hold`)
  return cm
})
export const toMetres = (cm) => Float32Array.from(cm, (v) => (v + MID) / 100)

export async function encodeGrid(cm, n) {
  const out = new Uint8Array(cm.length * 2)
  for (let k = 0; k < cm.length; k++) {
    const i = k % n, left = i > 0 ? cm[k - 1] : 0, up = k >= n ? cm[k - n] : 0, corner = i > 0 && k >= n ? cm[k - n - 1] : 0, d = (cm[k] - left - up + corner) & 0xffff
    out[k] = d >> 8
    out[cm.length + k] = d & 255
  }
  return pipe(out, new CompressionStream('gzip'))
}

export async function decodeGrid(bytes, n) {
  const raw = await pipe(bytes, new DecompressionStream('gzip')), m = n * n, cm = new Int16Array(m)
  if (raw.length !== m * 2) throw new Error(`decodeGrid: ${raw.length} bytes, a ${n} grid is ${m * 2}`)
  for (let k = 0; k < m; k++) {
    const i = k % n, left = i > 0 ? cm[k - 1] : 0, up = k >= n ? cm[k - n] : 0, corner = i > 0 && k >= n ? cm[k - n - 1] : 0
    cm[k] = ((raw[k] << 8) | raw[m + k]) + left + up - corner // Int16Array wraps as the encoder did
  }
  return cm
}
