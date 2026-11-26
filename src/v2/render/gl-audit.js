// Live-context diagnostics for the trace context: the headset has no console to read.

/** Programs that failed to link or compile, as `{ name, log }`. */
export function failedPrograms(renderer) {
  return (renderer.info.programs ?? [])
    .filter((p) => p.diagnostics && p.diagnostics.runnable === false)
    .map((p) => ({ name: p.name, log: `${p.diagnostics.programLog ?? ''} ${p.diagnostics.vertexShader?.log ?? ''} ${p.diagnostics.fragmentShader?.log ?? ''}`.trim().slice(0, 300) }))
}

/** Per data texture of every BatchedMesh and every material uniform: whether the GPU copy matches the CPU array, read back from the live context. */
export function textureAudit(renderer, scene) {
  const gl = renderer.getContext()
  const seen = new Set()
  const found = []
  const add = (tex, name) => { if (tex?.isDataTexture && !seen.has(tex)) { seen.add(tex); found.push([name, tex]) } }
  scene.traverse((o) => {
    const label = o.name || o.type
    if (o.isBatchedMesh) { add(o._matricesTexture, `${label} matrices`); add(o._indirectTexture, `${label} indirect`); add(o._colorsTexture, `${label} colors`) }
    for (const m of [o.material].flat()) {
      if (!m) continue
      for (const u of [m.uniforms, m.userData?.shader?.uniforms]) if (u) for (const [k, v] of Object.entries(u)) add(v?.value, `${label} ${k}`)
    }
  })
  const prev = gl.getParameter(gl.FRAMEBUFFER_BINDING)
  const fb = gl.createFramebuffer()
  const out = []
  for (const [name, tex] of found) {
    const handle = renderer.properties.get(tex).__webglTexture
    const { width, height, data } = tex.image
    const row = { name, size: `${width}x${height}`, version: `${tex.version}/${renderer.properties.get(tex).__version}` }
    if (!handle || !data) { out.push({ ...row, note: handle ? 'no cpu data' : 'never uploaded' }); continue }
    const uint = data instanceof Uint32Array || data instanceof Uint16Array
    const rows = Math.min(height, 8)
    const gpu = uint ? new Uint32Array(width * rows) : new Float32Array(width * rows * 4)
    try {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, handle, 0)
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { out.push({ ...row, note: 'not readable' }); continue }
      if (uint) gl.readPixels(0, 0, width, rows, gl.RED_INTEGER, gl.UNSIGNED_INT, gpu)
      else if (data instanceof Float32Array) gl.readPixels(0, 0, width, rows, gl.RGBA, gl.FLOAT, gpu)
      else { out.push({ ...row, note: `skipped ${data.constructor.name}` }); continue }
    } catch (e) { out.push({ ...row, note: String(e.message).slice(0, 80) }); continue }
    let bad = 0, first = null
    for (let i = 0; i < gpu.length; i++) if (gpu[i] !== data[i]) { bad++; first ??= `[${i}] cpu ${data[i]} gpu ${gpu[i]}` }
    out.push({ ...row, compared: gpu.length, bad, first })
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, prev)
  gl.deleteFramebuffer(fb)
  return out
}
