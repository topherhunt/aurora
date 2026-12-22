import THREE from '../three-instance.js'

// Bare limbs that turn about their own length to face her. A limb is a flat strip, and a tree has no attribute to spare for its axis, so a limb vertex carries it as its normal, LIMB_MARK long to tell it from a real one, and its signed half width as uvProj.x. The geometry stands tilted by `limbOffset`, so whatever draws it without `limbTurn` (material.js) still shows a limb; the shader takes that tilt off and puts the strip square to the eye.

/** The length of a limb's normal: under FACADE_UP's 1.5 whichever way it points. */
export const LIMB_MARK = 1.4
/** How far along [across, up] a limb's strip stands from its centre line in the geometry, per metre of half width. */
export const LIMB_TILT = [0.75, 0.65]

/** The marked normal of a limb running along `along`. */
export const limbNormal = (along) => along.clone().setLength(LIMB_MARK)

/** Where a vertex 1 m of half width out stands from the centre line of a limb with marked normal `n`. */
export const limbOffset = (n) => new THREE.Vector3(-n.z, 0, n.x).setLength(LIMB_TILT[0]).setY(LIMB_TILT[1])

const isLimb = (x, y, z) => x * x + y * y + z * z > 1.5 && y < 1.5

/** Swaps every marked normal in the array `n` for the one a still limb is lit by: mostly up, leaning outward. */
export function plainLimbNormals(n) {
  for (let i = 0; i < n.length; i += 3) if (isLimb(n[i], n[i + 1], n[i + 2])) {
    const flat = Math.hypot(n[i], n[i + 2])
    n[i] *= 0.6 / flat; n[i + 1] = 0.8; n[i + 2] *= 0.6 / flat
  }
}

/** Vertex stage, before `defaultnormal_vertex`: the limb's own frame facing the head at `eye` (world, GLSL), and its round normal. Declares limbOn, limbS, limbAxis for LIMB_VERTEX. */
export const limbNormalGlsl = (eye) => /* glsl */ `
  float limbOn = step( 1.5, dot( normal, normal ) ) * step( normal.y, 1.5 );
  vec3 limbAxis = vec3( 0.0 ), limbS = vec3( 0.0 );
  if ( limbOn > 0.0 ) {
    mat4 limbM = modelMatrix;
    #ifdef USE_INSTANCING
      limbM = modelMatrix * instanceMatrix;
    #endif
    #ifdef USE_BATCHING
      limbM = modelMatrix * batchingMatrix;
    #endif
    // Hers in the tree's own frame: the matrix's columns are square to each other, so each reads off alone.
    vec3 limbD = ${eye} - limbM[ 3 ].xyz;
    vec3 limbEye = vec3( dot( limbM[ 0 ].xyz, limbD ) / dot( limbM[ 0 ].xyz, limbM[ 0 ].xyz ), dot( limbM[ 1 ].xyz, limbD ) / dot( limbM[ 1 ].xyz, limbM[ 1 ].xyz ), dot( limbM[ 2 ].xyz, limbD ) / dot( limbM[ 2 ].xyz, limbM[ 2 ].xyz ) );
    limbAxis = normalize( normal );
    vec3 limbF = limbEye - position;
    limbF = normalize( limbF - limbAxis * dot( limbF, limbAxis ) + vec3( 0.0, 1e-5, 0.0 ) );
    limbS = cross( limbAxis, limbF );
    objectNormal = normalize( limbF + limbS * sign( uvProj.x ) );
  }`

/** After `begin_vertex` and `color_vertex`: stands the strip square to her, and shades it round, over the flat shade it carries: lighter where it faces the sky, darker where it faces the ground. */
export const LIMB_VERTEX = /* glsl */ `
  if ( limbOn > 0.0 ) {
    vec3 limbOff = normalize( vec3( - limbAxis.z, 0.0, limbAxis.x ) ) * ${LIMB_TILT[0].toFixed(2)} + vec3( 0.0, ${LIMB_TILT[1].toFixed(2)}, 0.0 );
    transformed += ( limbS - limbOff ) * uvProj.x;
    vColor.rgb *= mix( 0.8, 2.0, smoothstep( -0.6, 0.5, objectNormal.y ) );
  }`
