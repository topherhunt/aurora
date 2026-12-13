// Trace-only A/B switches over a layer's draw or the XR target, so the perf battery can tell per-instance work from fill.

/** Draw half of `mesh`'s instances while `on`: a saving that tracks the count is vertex/instance work, one that does not is fill. */
export function halveDraw(mesh, on) {
  const base = (mesh.userData.drawHooks ??= { before: mesh.onBeforeRender, after: mesh.onAfterRender })
  let live = 0
  mesh.onBeforeRender = on ? (...a) => { base.before.apply(mesh, a); live = mesh.count; mesh.count = live >> 1 } : base.before
  mesh.onAfterRender = on ? (...a) => { mesh.count = live; base.after.apply(mesh, a) } : base.after
}

/** Compile `material` without its alpha-test discard while `off`, so the draw gets early-Z back; the cutout shows as full quads or solids. */
export function dropDiscard(material, off, alphaTest = 0.5) {
  material.alphaTest = off ? 0 : alphaTest
  material.needsUpdate = true
}

const XR_TARGET_GL = ['__webglFramebuffer', '__webglMultisampledFramebuffer', '__webglDepthbuffer', '__webglDepthRenderbuffer', '__webglColorRenderbuffer']

/** The current layers-path XR target, or null. An XRWebGLLayer session draws into the browser's own framebuffer, whose sample count is the browser's. */
function xrTarget(renderer) {
  const target = renderer.getRenderTarget()
  if (!renderer.xr.isPresenting || !target || !target.isXRRenderTarget) return null
  return renderer.properties.get(target).__useDefaultFramebuffer === undefined ? target : null
}

/**
 * Rebuild the XR projection target at `samples` MSAA samples; false when no layers-path XR target is current. three fixes the count at session start
 * and keeps the framebuffers in private properties, so this deletes them and lets setRenderTarget run its first-frame setup again. Call it at the top
 * of an XR frame, where three has just made the XR target current. The session's textures are only re-attached by three's next frame, so this frame
 * draws into an incomplete framebuffer and `readXrSamples` belongs to the frame after. `target.dispose()` is not a shortcut: it deletes the session's
 * swapchain texture too.
 */
export function setXrSamples(renderer, samples) {
  const target = xrTarget(renderer)
  if (!target) return false
  const props = renderer.properties.get(target)
  const gl = renderer.getContext()
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.deleteFramebuffer(props.__webglFramebuffer)
  if (props.__webglMultisampledFramebuffer) gl.deleteFramebuffer(props.__webglMultisampledFramebuffer)
  for (const rb of [props.__webglDepthbuffer, props.__webglDepthRenderbuffer, ...(props.__webglColorRenderbuffer ?? [])]) if (rb) gl.deleteRenderbuffer(rb)
  for (const k of XR_TARGET_GL) delete props[k]
  target.samples = samples
  renderer.setRenderTarget(target)
  return true
}

/** What GL reports for the XR target at the top of an XR frame: { got, complete }, or null when no layers-path XR target is current. */
export function readXrSamples(renderer) {
  if (!xrTarget(renderer)) return null
  const gl = renderer.getContext()
  return { got: gl.getParameter(gl.SAMPLES), complete: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE }
}
