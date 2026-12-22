// Marionettes: far creatures that still move, every species in one draw (design/56-marionettes.md).
//
// A creature is up to QUADS loose quads, one or two a body part, each hung on the bones it belongs to and wearing a small picture of that part. A species is rows of a table texture; its clips are a baked pose texture; its pictures are tiles of one array texture. The vertex shader does the rest, so a body costs the CPU one matrix and one clip position a frame. Species come ready cut from public/creatures/marionettes/ (marionette-cut.js, tools/marionettes/bake.mjs).
import THREE from '../../three-instance.js'
import { CARD_TIER, HUE_FRAGMENT, tierTintSplice } from './critters.js'
import { HEAD_EYE_DECL, HEAD_EYE_GLSL, bindHeadEye } from '../../head-eye.js'

export const QUADS = 32 // in the shared mesh; a species' unused ones collapse
export const COLS = 8 // texels a row
// How a quad is hung; the shader's branches say what each does.
export const ROUND = 1, END = 2, FLAT = 3, HEAD_END = 4, HEAD = 5, PANEL = 6
export const TILE = 32
// Clear texels round each picture, so the mips the shader is held to (MAX_LOD) never blend two pictures.
export const GUTTER = 2
// How much coarser the pictures of which way the surface faces are.
export const BUMP = 2
const MAX_LOD = 3
const SHEET = 256 // px square, one array layer
export const ACROSS = SHEET / TILE
const PER_SHEET = ACROSS * ACROSS
const POSE_W = 1024
const WHITE = new THREE.Color(1, 1, 1)

// ---- a species' file ------------------------------------------------------------------------------

/** A species' name: its creature file's, bare. */
export const marionetteId = (url) => url.match(/([^/]+)\.glb$/)[1]

/** The bytes marionette-cut.js `pack` wrote: `{ id, head, rows, poses, webp }`. */
export function parse(id, buffer) {
  const n = new DataView(buffer).getUint32(0, true)
  if (n > 65536) throw new Error(`marionettes: "${id}" is not a marionette file`)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)))
  const r = 4 + n, p = r + head.rows * COLS * 16, w = p + head.texels * 8
  return { id, head, rows: new Float32Array(buffer.slice(r, p)), poses: new Uint16Array(buffer.slice(p, w)), webp: new Uint8Array(buffer, w) }
}

/** Fetches and decodes one species; `add` takes the result. */
export async function loadMarionette(id) {
  const res = await fetch(`creatures/marionettes/${id}.bin`)
  if (!res.ok) throw new Error(`marionettes: "${id}" answered ${res.status}`)
  const file = parse(id, await res.arrayBuffer())
  const sheet = await createImageBitmap(new Blob([file.webp], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const { width } = sheet, height = Math.ceil(file.head.pictures / ACROSS) * TILE
  if (sheet.height !== height + height / BUMP) throw new Error(`marionettes: "${id}" has a sheet ${sheet.height} px high for ${file.head.pictures} pictures`)
  const ctx = new OffscreenCanvas(width, sheet.height).getContext('2d', { willReadFrequently: true })
  ctx.drawImage(sheet, 0, 0)
  const { data } = ctx.getImageData(0, 0, width, sheet.height)
  sheet.close()
  // Colour on the left half, coverage on the right, and under them how far the surface faces right, then up.
  const rgba = new Uint8Array(SHEET * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < SHEET; x++) {
    const from = (y * width + x) * 4, to = (y * SHEET + x) * 4
    rgba[to] = data[from]; rgba[to + 1] = data[from + 1]; rgba[to + 2] = data[from + 2]; rgba[to + 3] = data[from + SHEET * 4]
  }
  const w = SHEET / BUMP, facing = new Uint8Array(w * (height / BUMP) * 2)
  for (let y = 0; y < height / BUMP; y++) for (let x = 0; x < w; x++) {
    const from = ((height + y) * width + x) * 4, to = (y * w + x) * 2
    facing[to] = data[from]; facing[to + 1] = data[from + w * 4]
  }
  return { ...file, rgba, facing }
}

// ---- the pool -------------------------------------------------------------------------------------

const VERT = /* glsl */ `
  uniform highp sampler2D uPose;
  uniform highp sampler2D uTable;
  attribute vec4 aInstA;
  attribute vec4 aKind; // which species, signed dissolve, its coat's first picture past the plain one's, radians of hue
  varying vec2 vMUv;
  flat varying vec3 vMLayer; // and the dissolve and hue
  flat varying vec3 vMUp; // the picture's upright, in view space
  ${HEAD_EYE_DECL}
  vec4 mTexel( float i ) { int n = int( i + 0.5 ); return texelFetch( uPose, ivec2( n % ${POSE_W}, n / ${POSE_W} ), 0 ); }
  vec3 mRot( vec4 q, vec3 v ) { vec3 t = 2.0 * cross( q.xyz, v ); return v + q.w * t + cross( q.xyz, t ); }
  // The bone's pose this moment: aInstA = ( first texel, frames, frame position, joints ).
  void mBone( float j, out vec4 q, out vec3 t ) {
    float f0 = floor( aInstA.z ), f1 = mod( f0 + 1.0, aInstA.y ), u = aInstA.z - f0;
    float b0 = aInstA.x + ( f0 * aInstA.w + j ) * 2.0, b1 = aInstA.x + ( f1 * aInstA.w + j ) * 2.0;
    vec4 qa = mTexel( b0 ), qb = mTexel( b1 );
    q = normalize( mix( qa, dot( qa, qb ) < 0.0 ? - qb : qb, u ) );
    t = mix( mTexel( b0 + 1.0 ).xyz, mTexel( b1 + 1.0 ).xyz, u );
  }
  vec4 mRow( int c ) { return texelFetch( uTable, ivec2( c, int( aKind.x + 0.5 ) * ${QUADS} + int( position.z + 0.5 ) ), 0 ); }
`
const BODY = /* glsl */ `
  vec3 mFront = vec3( 0.0 );
  vec3 mP = vec3( 0.0 );
  vMUp = vec3( 0.0, 1.0, 0.0 );
  vMUv = vec2( 0.0 ); vMLayer = vec3( 0.0, aKind.y, aKind.w );
  vec4 m0 = mRow( 0 ), m1 = mRow( 1 ), m2 = mRow( 2 ), m7 = mRow( 7 );
  vec2 c = position.xy; // 0..1 across and along
  vec2 at01 = c; // where in the picture
  if ( m2.w > 0.5 ) {
    mat3 im = mat3( instanceMatrix );
    vec3 eye = ( ${HEAD_EYE_GLSL} - instanceMatrix[ 3 ].xyz ) * im / dot( im[ 0 ], im[ 0 ] ); // hers, in the creature's own frame
    vec4 qA, qB; vec3 tA, tB;
    mBone( m0.w, qA, tA );
    mBone( m1.w, qB, tB );
    vec3 A = mRot( qA, m0.xyz ) + tA, B = mRot( qB, m1.xyz ) + tB;
    vec4 r; vec3 n, up, right; float view = 0.0;
    if ( m2.w < 1.5 || abs( m2.w - 5.0 ) < 0.5 ) { // ROUND and HEAD: runs down its bone, spun about it to face her
      vec3 ax = B - A; float len = length( ax ); ax /= max( len, 1e-5 );
      vec3 e = eye - 0.5 * ( A + B );
      vec3 r0 = mRot( qA, m2.xyz ); r0 = normalize( r0 - ax * dot( r0, ax ) );
      vec3 r1 = cross( ax, r0 );
      n = normalize( e - ax * dot( e, ax ) );
      vec2 az = vec2( dot( n, r0 ), dot( n, r1 ) );
      view = abs( az.x ) >= abs( az.y ) ? ( az.x > 0.0 ? 0.0 : 2.0 ) : ( az.y > 0.0 ? 1.0 : 3.0 );
      if ( m2.w > 4.5 ) { view = mod( floor( atan( az.y, az.x ) / 0.78539816 + 0.5 ) + 8.0, 8.0 ); r = mRow( 3 ); }
      else r = mRow( 3 + int( view ) );
      up = ax; right = cross( up, n );
      mP = A + up * mix( r.x, r.y, c.y ) * len / m7.y + right * mix( r.z, r.w, c.x );
      if ( m2.w > 4.5 && abs( dot( normalize( e ), ax ) ) > 0.75 ) mP = A;
    } else if ( m2.w < 2.5 || abs( m2.w - 4.0 ) < 0.5 ) { // END and HEAD_END: the part seen end-on, square to its bone, which narrows to nothing from the side
      vec3 ax = normalize( B - A );
      vec3 e = normalize( eye - 0.5 * ( A + B ) );
      float f = dot( e, ax ); view = f >= 0.0 ? 0.0 : 1.0;
      n = f >= 0.0 ? ax : - ax;
      up = mRot( qA, m2.xyz ); up = normalize( up - ax * dot( up, ax ) ); right = cross( up, n );
      r = mRow( 3 + int( view ) );
      vec4 ln = mRow( 5 );
      mP = A + ax * mix( ln.x, ln.y, 0.5 + 0.3 * f ) + up * mix( r.x, r.y, c.y ) + right * mix( r.z, r.w, c.x );
      if ( abs( f ) < ( m2.w > 3.5 ? 0.75 : ln.z ) ) mP = A;
    } else if ( m2.w > 5.5 ) { // PANEL: four corners, each on its own bone; the picture is where they lay at rest
      vec4 m3 = mRow( 3 ), m4 = mRow( 4 ), qC, qD; vec3 tC, tD;
      mBone( m3.w, qC, tC );
      mBone( m4.w, qD, tD );
      vec3 C = mRot( qC, m3.xyz ) + tC, D = mRot( qD, m4.xyz ) + tD;
      vec3 rest = c.y < 0.5 ? ( c.x < 0.5 ? m0.xyz : m1.xyz ) : ( c.x < 0.5 ? m4.xyz : m3.xyz );
      mP = c.y < 0.5 ? ( c.x < 0.5 ? A : B ) : ( c.x < 0.5 ? D : C );
      n = normalize( cross( C - A, D - B ) );
      view = dot( eye - 0.25 * ( A + B + C + D ), n ) >= 0.0 ? 0.0 : 1.0;
      up = mRow( 5 ).xyz; r = mRow( 6 );
      vec2 on = vec2( dot( rest - m0.xyz, cross( up, m2.xyz ) ), dot( rest - m0.xyz, up ) );
      at01 = ( on - r.zx ) / ( r.wy - r.zx );
      if ( view > 0.5 ) at01.x = 1.0 - at01.x;
      n = view < 0.5 ? n : - n;
      up = mRot( qA, up ); up = normalize( up - n * dot( up, n ) );
    } else { // FLAT: stays at its bones' own angle, each edge on its own bone
      vec3 nA = mRot( qA, m2.xyz );
      view = dot( eye - A, nA ) >= 0.0 ? 0.0 : 1.0;
      r = mRow( 3 + int( view ) );
      vec3 up0 = m1.xyz - m0.xyz, n0 = view < 0.5 ? m2.xyz : - m2.xyz;
      vec3 rest = m0.xyz + up0 * mix( r.x, r.y, c.y ) + cross( up0, n0 ) * mix( r.z, r.w, c.x );
      mP = c.y < 0.5 ? mRot( qA, rest ) + tA : mRot( qB, rest ) + tB;
      n = view < 0.5 ? nA : - nA;
      up = mRot( qA, up0 ); up = normalize( up - n * dot( up, n ) );
    }
    // The frame its photographed directions are in: the quad's own, as it is drawn.
    objectNormal = n;
    vMUp = normalize( normalMatrix * im * up );
    mFront = mP + normalize( eye - mP ) * m7.z;
    vec2 sz = vec2( r.w - r.z, r.y - r.x );
    float pic = m7.x + aKind.z + view, cell = mod( pic, ${PER_SHEET}.0 );
    vec2 inTile = 0.5 + ( at01 - 0.5 ) * sz / max( sz.x, sz.y ) * ${((TILE - 2 * GUTTER) / TILE).toFixed(6)};
    vMUv = ( vec2( mod( cell, ${ACROSS}.0 ), floor( cell / ${ACROSS}.0 ) ) + inTile ) / ${ACROSS}.0;
    vMLayer.x = floor( pic / ${PER_SHEET}.0 );
  }
`
const FRAG_COMMON = /* glsl */ `
  uniform highp sampler2DArray uPics;
  uniform mediump sampler2DArray uFacing;
  varying vec2 vMUv;
  flat varying vec3 vMLayer;
  flat varying vec3 vMUp;
  float mLod;
  vec4 mPicture() {
    // The same screen-space noise as the puppets' (puppet.js), so the two halves of a hand-over tile: a positive dissolve keeps its low side, a negative one its high.
    if ( abs( vMLayer.y ) < 1.0 ) {
      float ign = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
      if ( abs( vMLayer.y ) <= ( vMLayer.y < 0.0 ? 1.0 - ign : ign ) ) discard;
    }
    vec2 dx = dFdx( vMUv ) * ${SHEET}.0, dy = dFdy( vMUv ) * ${SHEET}.0;
    mLod = 0.5 * log2( max( max( dot( dx, dx ), dot( dy, dy ) ), 1e-8 ) );
    return textureLod( uPics, vec3( vMUv, vMLayer.x ), clamp( mLod, 0.0, ${MAX_LOD}.0 ) );
  }
  // Which way the surface there faces, in view space, on a quad facing n; mPicture first.
  vec3 mFacing( vec3 n ) {
    vec2 b = ( textureLod( uFacing, vec3( vMUv, vMLayer.x ), clamp( mLod - ${Math.log2(BUMP)}.0, 0.0, ${MAX_LOD - Math.log2(BUMP)}.0 ) ).xy * 255.0 - 128.0 ) / 127.0;
    return normalize( cross( vMUp, n ) * b.x + vMUp * b.y + n * sqrt( max( 0.0, 1.0 - dot( b, b ) ) ) );
  }
`

/** Upload only the first `n` instances of an attribute. */
function sendFirst(attribute, n) {
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0, n * attribute.itemSize)
  attribute.needsUpdate = true
}

/** Every species' marionette in one InstancedMesh. `add` each species, `finish` once, then a frame is `begin`, a `put` a body, `end`. The caller adds `mesh` to its scene, on the identity (the bodies' matrices are the world's), and may patch its material's lighting. */
export class Marionettes {
  /** @param max  bodies drawn at once, all species together. @param ids  the species `load` brings in; without them, `add` each and `finish`. */
  constructor({ max, ids = [] }) {
    this.max = max
    this.ids = ids
    this.loading = null
    this.kinds = new Map() // by id
    this.files = []
    this.texels = this.pictures = this.n = this.direct = 0
    this.owner = null
    this.uniforms = { uPose: { value: null }, uTable: { value: null }, uPics: { value: null }, uFacing: { value: null } }
    const g = new THREE.BufferGeometry(), pos = [], ix = []
    for (let q = 0; q < QUADS; q++) { pos.push(0, 0, q, 1, 0, q, 1, 1, q, 0, 1, q); const b = q * 4; ix.push(b, b + 1, b + 2, b, b + 2, b + 3) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    g.setIndex(ix)
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aInstA', this.a)
    g.setAttribute('aKind', this.k)
    const material = new THREE.MeshLambertMaterial({ alphaTest: 0.42, side: THREE.DoubleSide })
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms)
      bindHeadEye(s.uniforms)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <skinbase_vertex>', BODY).replace('#include <skinning_vertex>', 'transformed = mP;')
        // The include stays, for lighting.js to splice on.
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 mF = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( mFront, 1.0 );\ngl_Position.z = mF.z / mF.w * gl_Position.w;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_COMMON}`)
        .replace('#include <map_fragment>', `diffuseColor *= mPicture();\nif ( vMLayer.z != 0.0 ) { float vHue = vMLayer.z; ${HUE_FRAGMENT} }`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = mFacing( normalize( vNormal ) );\nvec3 nonPerturbedNormal = normal;')
      tierTintSplice(s, CARD_TIER)
    }
    material.customProgramCacheKey = () => 'marionette'
    this.mesh = new THREE.InstancedMesh(g, material, max)
    this.mesh.name = 'marionettes'
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage)
    // One mesh for bodies all round her: whoever calls `put` culls.
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.visible = false
  }

  /** Fetches the pool's own species, once however often it is asked; `put` may be called when it resolves. */
  load() {
    return this.loading ??= Promise.all(this.ids.map(loadMarionette)).then((files) => {
      for (const file of files) this.add(file)
      this.finish()
    })
  }

  /** One species (`loadMarionette`); returns the kind `put` takes: `{ id, rows, clips }`, `rows` its quads. */
  add(file) {
    if (this.files === null) throw new Error('marionettes: a species added after finish')
    if (this.kinds.has(file.id)) throw new Error(`marionettes: "${file.id}" added twice`)
    const { head } = file
    if (head.rows > QUADS) throw new Error(`marionettes: "${file.id}" has ${head.rows} quads, the shared mesh ${QUADS}`)
    const clips = new Map(head.clips.map((c) => [c.name, { start: this.texels + c.start, frames: c.frames, fps: (c.frames - 1) / c.seconds, seconds: c.seconds }]))
    const kind = { id: file.id, index: this.files.length, rows: head.rows, joints: head.joints, skins: head.skins, skinPictures: head.pictures / head.skins, clips }
    this.kinds.set(file.id, kind)
    this.files.push({ file, texel: this.texels, picture: this.pictures })
    this.texels += head.texels
    this.pictures += Math.ceil(head.pictures / ACROSS) * ACROSS // whole rows of tiles, so its sheet copies in one piece
    return kind
  }

  /** True once `put` may be called. */
  get ready() { return this.files === null }

  kind(id) {
    const k = this.kinds.get(id)
    if (!k) throw new Error(`marionettes: no species "${id}"`)
    return k
  }

  /** Builds the textures from every species added. */
  finish() {
    const table = new Float32Array(this.files.length * QUADS * COLS * 4)
    const pose = new Uint16Array(POSE_W * Math.ceil(this.texels / POSE_W) * 4)
    const sheets = Math.ceil(this.pictures / PER_SHEET), pics = new Uint8Array(sheets * SHEET * SHEET * 4)
    const turned = new Uint8Array(sheets * (SHEET / BUMP) ** 2 * 2)
    this.files.forEach(({ file, texel, picture }, i) => {
      const o = i * QUADS * COLS * 4
      table.set(file.rows, o)
      for (let r = 0; r < file.head.rows; r++) table[o + r * COLS * 4 + 28] += picture
      pose.set(file.poses, texel * 4)
      pics.set(file.rgba, picture * TILE * TILE * 4)
      turned.set(file.facing, picture * (TILE / BUMP) ** 2 * 2)
    })
    const data = (px, w, type) => { const t = new THREE.DataTexture(px, w, px.length / 4 / w, THREE.RGBAFormat, type); t.needsUpdate = true; return t }
    this.uniforms.uTable.value = data(table, COLS, THREE.FloatType)
    this.uniforms.uPose.value = data(pose, POSE_W, THREE.HalfFloatType)
    const array = (px, w, format, colorSpace) => {
      const t = new THREE.DataArrayTexture(px, w, w, sheets)
      t.format = format
      t.colorSpace = colorSpace
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.magFilter = THREE.LinearFilter
      t.generateMipmaps = true
      t.needsUpdate = true
      return t
    }
    this.uniforms.uPics.value = array(pics, SHEET, THREE.RGBAFormat, THREE.SRGBColorSpace)
    this.uniforms.uFacing.value = array(turned, SHEET / BUMP, THREE.RGFormat, THREE.NoColorSpace)
    this.files = null
  }

  begin() { this.n = this.direct = 0 }

  /** Body of `kind` at `matrix`, `seconds` into its clip `name`, from 0 to its length: a looping one's caller wraps it. `fade` under 1 dissolves it (its sign picks the side of the noise it keeps); `color` multiplies its pictures; `skin` is the coat, 0 its own; `hue` turns them, radians. */
  put(kind, name, matrix, seconds, fade = 1, color = WHITE, skin = 0, hue = 0) {
    const i = this.n++
    if (i >= this.max) throw new Error('marionettes: the pool is full')
    const c = kind.clips.get(name)
    if (!c) throw new Error(`marionettes: "${kind.id}" has no clip "${name}"`)
    if (!(skin >= 0 && skin < kind.skins)) throw new Error(`marionettes: "${kind.id}" has ${kind.skins} coats, no number ${skin}`)
    this.mesh.setMatrixAt(i, matrix)
    color.toArray(this.mesh.instanceColor.array, i * 3)
    this.a.setXYZW(i, c.start, c.frames, THREE.MathUtils.clamp(seconds * c.fps, 0, c.frames - 1), kind.joints)
    this.k.setXYZW(i, kind.index, fade, skin * kind.skinPictures, hue)
  }

  /** What was put since `begin` is `owner`'s, an Object3D, and shows only while that does; the puppets' far rungs follow it, every flush (far-bodies.js). */
  mark(owner) {
    this.owner = owner
    this.direct = this.n
  }

  /** Back to the mark, or, `keep` false, to nothing; `end` follows. */
  rewind(keep) { this.n = keep ? this.direct : 0 }

  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (this.n > 0) for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor, this.a, this.k]) sendFirst(a, this.n)
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
    for (const u of Object.values(this.uniforms)) u.value?.dispose()
  }
}
