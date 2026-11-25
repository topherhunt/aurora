import THREE from './three-instance.js'
import { SKY_GLSL, makeSkyUniforms, writeSkyUniforms } from './sky-glsl.js'

// ---------------------------------------------------------------------------
// Sky dome: a vertical gradient, a horizon glow that tracks the sun's azimuth,
// the sun disc, and the moon with a real terminator.
//
// THE SHADING ITSELF LIVES IN sky-glsl.js, because the water reflects it and
// there must be exactly one implementation of what the sky looks like in a given
// direction. This file owns the dome: its geometry, its place in the draw order,
// and the once-per-frame write of the uniforms both consumers read. See the
// header of sky-glsl.js for why that split exists.
//
// What this replaces is `scene.background = FOG_COLOR`, a single flat colour.
// Flat is not merely dull, it actively costs depth: real sky is deep overhead
// and pale at the horizon because you are looking through far more atmosphere
// sideways than up, and that gradient is one of the cues the eye uses to place
// the horizon at infinity. Without it the sky reads as a wall a few hundred
// metres out, which fights the fog doing the opposite job on the terrain.
//
// Drawn as an inverted sphere rather than a cubemap or a fullscreen pass:
//   - No texture, so nothing to author, load, or spend a KTX2 round trip on.
//   - A gradient sampled per-fragment from the view ray has no banding to speak
//     of, where an 8-bit cubemap of a smooth gradient bands badly on a headset.
//   - It costs one draw of 80 triangles, shaded only where sky is visible.
//
// The dome follows the camera each frame (see update). It has to: at a 9000 m
// radius inside a 16 km world, walking a kilometre would visibly slide the sun
// across the sky. Following the camera POSITION but not its rotation is what
// makes it read as infinitely far away, and it keeps the sky correctly fixed to
// the world when a snap turn rotates the rig underneath her.
//
// EVERY COLOUR HERE IS A UNIFORM, not a constant. The whole day-night cycle is
// clock.js choosing values and this shader drawing them; there is no second
// "night sky" path, no crossfade between two domes, and no branch on time of
// day anywhere below. That is why sunset works: it is not a special case, it is
// just where the numbers happen to be at 17:40.
// ---------------------------------------------------------------------------

// Comfortably inside the camera's 20000 m far plane, comfortably outside the
// terrain's draw distance so no peak ever pokes through it.
const RADIUS = 9000

export class Sky {
  constructor(scene) {
    // Public, and shared BY REFERENCE with water.js -- see sky-glsl.js. Anything
    // reading these must not write them; `update` below is the only writer.
    this.uniforms = makeSkyUniforms()

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          // Direction in WORLD space, so the gradient and the sun stay put
          // while the head turns. The dome is never scaled or rotated, so the
          // local position is already the world direction from its centre.
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        ${SKY_GLSL}

        void main() {
          // 1.0: the dome is the one surface that draws the sun's and the moon's
          // hard discs. Water passes 0.0 and adds its own broadened highlight.
          gl_FragColor = vec4( skyRadiance( normalize( vDir ), 1.0 ), 1.0 );
          #include <colorspace_fragment>

          // ---- Dither, AFTER the trip to sRGB.
          //
          // The night sky is a smooth gradient across nearly the whole field of
          // view at very low brightness, which is the exact worst case for an
          // 8-bit framebuffer: the bands are several degrees wide and they move
          // with the head. A quarter-LSB of hash noise breaks them up and is
          // itself invisible.
          //
          // It has to be applied here, not in linear space, because near black
          // one 8-bit code step is about 0.0003 in linear -- an amplitude that
          // matters at the top of the range does nothing at the bottom, and one
          // that works at the bottom is a snowstorm at the top. In sRGB the
          // step is 1/255 everywhere by definition.
          float dither = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
          gl_FragColor.rgb += ( dither - 0.5 ) / 255.0;
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })

    // 80 TRIANGLES, AND THE TESSELLATION IS VISUALLY FREE. The camera sits at
    // the dome's exact centre (update() puts it there every frame), so a
    // fragment's perspective-correct `vDir` is the point on the chord that the
    // pixel actually looks at, and the direction from the centre to that point
    // IS the view ray -- exactly, at any density. Nothing here is shaded from
    // the geometry; the gradient, the sun disc and the moon are all computed
    // per fragment from that direction. A denser dome buys literally nothing.
    //
    // Detail 1 rather than a bare icosahedron because the chords cut the sphere
    // inward: 20 faces put the nearest surface at 7152 m, 80 at 8408 m, against
    // the 8914 m of the 960-triangle UV sphere this replaces. The dome has to
    // stay outside everything the world draws, and holding that clearance is
    // worth 60 triangles.
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(RADIUS, 1), this.material)
    this.mesh.name = 'sky'
    // Drawn LAST among the opaques, depth-tested against everything they wrote,
    // so early-Z rejects every dome fragment behind a ridge and the sky is
    // shaded only where sky shows -- a fifth to a half of an eye rather than
    // all of it (§10). 950 is past the boats' depth-only lids (900), which
    // must land before anything they occlude, and short of the overlays and
    // the menu (998+), which draw over the sky. Never culled: the camera is
    // always inside it, which frustum culling against its bounding sphere
    // handles correctly, but the flag costs nothing and removes a class of
    // surprise.
    this.mesh.renderOrder = 950
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }

  // Call once per frame, before render, with her head position in world space
  // and the current clock state.
  //
  // Position only: the rotation must stay identity, so that a snap turn -- which
  // rotates the rig, i.e. spins the world around her -- carries the sun with the
  // world rather than dragging it along with her view.
  //
  // Takes a position rather than the camera on purpose. In XR the camera's
  // matrixWorld is written by the XR manager DURING render, from the pose, so
  // reading it here would be a frame stale; the caller already has the current
  // head position from the player.
  update(head, state) {
    this.mesh.position.copy(head)
    writeSkyUniforms(this.uniforms, state)
  }

  // The cloud texture (public/world/clouds.png, scripts/make-clouds.mjs),
  // handed in by the host rather than loaded here so the gates can build a Sky
  // in node. Clouds draw once it has arrived and while `clouds` is on.
  setClouds(texture) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.colorSpace = THREE.NoColorSpace
    this.uniforms.uClouds.value = texture
    this.clouds = true
  }

  get clouds() { return this.uniforms.uCloud.value.w > 0.5 }
  set clouds(on) { this.uniforms.uCloud.value.w = on && this.uniforms.uClouds.value !== null ? 1 : 0 }

  dispose() {
    this.mesh.geometry.dispose()
    this.material.dispose()
  }
}
