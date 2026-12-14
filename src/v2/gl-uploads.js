// Counts what a frame sends to the GPU: buffer and texture uploads, as calls and bytes. The perf trace reads it
// per sample, so an upload-heavy layer shows as the difference between two states. `take()` returns the total
// since the last take and resets it.

const BUFFER_CALLS = ['bufferSubData', 'bufferData']
// Per call, where its arguments hold [the first size, how many sizes, the format].
const TEXTURE_CALLS = { texSubImage2D: [4, 2, 6], texImage2D: [3, 2, 6], texSubImage3D: [5, 3, 8], texImage3D: [3, 3, 7] }

/** Bytes a data argument holds: `length` elements from `srcOffset` when a typed array is given with them, else the whole view; 0 for a size or a non-buffer source (an image's size is not known here). */
function bytesOf(data, srcOffset, length) {
  if (!ArrayBuffer.isView(data)) return data instanceof ArrayBuffer ? data.byteLength : 0
  if (data instanceof DataView) return data.byteLength
  return (length || data.length - (srcOffset || 0)) * data.BYTES_PER_ELEMENT
}

export class UploadCounter {
  constructor(gl) {
    this.calls = 0
    this.bytes = 0
    for (const name of BUFFER_CALLS) {
      const f = gl[name].bind(gl)
      gl[name] = (...args) => {
        this.calls++
        // bufferSubData(target, offset, data, srcOffset, length) and bufferData(target, data, usage, srcOffset, length).
        const [, a, b, c, d] = args
        this.bytes += name === 'bufferSubData' ? bytesOf(b, c, d) : bytesOf(a, c, d)
        return f(...args)
      }
    }
    const channels = new Map([[gl.RED, 1], [gl.RED_INTEGER, 1], [gl.DEPTH_COMPONENT, 1], [gl.ALPHA, 1], [gl.LUMINANCE, 1], [gl.RG, 2], [gl.RG_INTEGER, 2], [gl.RGB, 3], [gl.RGB_INTEGER, 3]])
    for (const [name, [at, sizes, format]] of Object.entries(TEXTURE_CALLS)) {
      const f = gl[name].bind(gl)
      gl[name] = (...args) => {
        this.calls++
        // The rectangle sent, not the view: a ranged upload (Texture.addUpdateRange) passes the whole array and sends a few texels of it.
        const view = args.find((arg) => ArrayBuffer.isView(arg))
        if (view) {
          let texels = 1
          for (let i = 0; i < sizes; i++) texels *= args[at + i]
          this.bytes += Math.min(view.byteLength, texels * (channels.get(args[format]) ?? 4) * view.BYTES_PER_ELEMENT)
        }
        return f(...args)
      }
    }
  }

  take() {
    const out = { calls: this.calls, bytes: this.bytes }
    this.calls = 0
    this.bytes = 0
    return out
  }
}
