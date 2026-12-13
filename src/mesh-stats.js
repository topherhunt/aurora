/**
 * What a loaded model costs to draw: triangles in range, and each colour map's NATIVE size --
 * the image the file carries, not a twin a bench resampled for preview.
 */
export function meshStats(object) {
  let tris = 0
  const maps = new Set()
  object.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry
    tris += Math.min(g.drawRange.count, g.index ? g.index.count : g.attributes.position.count) / 3
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.map) maps.add(m.map)
  })
  const textures = [...maps].map((t) => (t.image.width ? `${t.image.width}x${t.image.height}` : 'not decoded yet'))
  return { tris: Math.round(tris), textures: [...new Set(textures)] }
}

/** Fills `el` with the stats line; an embedded FBX texture decodes after load, so it refills once that lands. */
export function showMeshStats(el, object) {
  const { tris, textures } = meshStats(object)
  el.textContent = `${tris.toLocaleString('en')} tris · texture ${textures.length ? textures.join(', ') : 'none'}`
  object.traverse((o) => {
    if (!o.isMesh) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.map?.image && !m.map.image.width) m.map.image.addEventListener('load', () => showMeshStats(el, object), { once: true })
    }
  })
}
