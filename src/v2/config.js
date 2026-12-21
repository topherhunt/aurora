// ---------------------------------------------------------------------------
// v2 constants (DESIGN.md §18). Three-free on purpose: the node gate, the
// worker and the renderer all read this file, and none of them may disagree
// about the size of a chunk or the depth of the tree.
//
// v1's numbers live in src/sim/terrain-height.js and src/terrain/quadtree.js
// and are NOT imported here. The two worlds share a coordinate box and nothing
// else -- see §18 "v2 does not replace v1".
// ---------------------------------------------------------------------------

// The world box: the quadtree's square root node. The generated island (src/v4) is the 4 km window in the middle of it and the sea floor runs on to the edges.
export const WORLD_SIZE = 8192
export const WORLD_HALF = WORLD_SIZE / 2

// Cells per chunk edge. Identical topology for every chunk at every depth is
// what lets terrain-v2.js pre-allocate fixed-size BatchedMesh slots and recycle
// a freed one for whatever arrives next. Changing this changes the LOD ceiling
// (see MAX_TRI_DEG) and the slot pool's memory, in that order.
export const CHUNK_RES = 16

// Derived; every chunk is exactly this size. Inner grid plus a skirt ring.
export const CHUNK_VERTS = (CHUNK_RES + 1) * (CHUNK_RES + 1) + 4 * (CHUNK_RES + 1)
export const CHUNK_INDICES = (CHUNK_RES * CHUNK_RES * 2 + 4 * CHUNK_RES * 2) * 3

// THE 8 METRE CHUNK, and the reason there is no smaller one.
//
// 8192 / 2^10 = 8 m leaf NODE, and a node holds CHUNK_RES cells, so the finest
// CELL is 50 cm. detail.js's fractal floor is 25 cm, so at 50 cm cells the field
// is one doubling short of exhausted rather than many.
//
// IT WAS 13 -- a 1 m node with 6.25 cm cells -- and the argument for it was that
// detail.js carries relief down to 25 cm, so the extra levels resolve something
// that is actually there. That argument is true and it is not sufficient,
// because of what the split rule does at close range. The rule floors range at
// the node's own half-size (see quadtree-v2.js), which means the node CONTAINING
// the camera splits all the way to the cap no matter how flat it is. At 13 that
// is a permanent staircase of 1 m chunks dragged everywhere she walks, and a
// chunk is 640 triangles whatever its size -- so the deepest tier was spending
// 640 triangles on one square metre of ground already closest to being flat
// underfoot. Over a 72-camera sweep of the real field, capping at 10 takes the
// worst-case selection from 152k triangles both eyes to 102k.
//
// IT WAS ALSO 11 FOR A DAY, and the measurement that sent it back is the useful
// half of this comment, because the argument for 11 is the seductive one: a 4 m
// leaf gives a 25 cm cell, which is EXACTLY the fractal floor, so the field
// would be sampled to exhaustion. It costs about +10% of leaves and +6 to 8k
// drawn triangles at every knob setting (256 -> 286 leaves and 80k -> 88k at
// triDeg 3.0; 142 -> 157 and 46k -> 51k at the XR route's 5.72). What it BUYS is
// 6 mm. RMS residual against the exact field is 1.00 cm at a 50 cm cell and
// 0.37 cm at 25 cm (check-v2-field.mjs "band limit"), and the reach was not the
// problem -- over 96 eye poses the 25 cm band covered ground to a median 8.9 m
// ahead, so it was under her feet and out into the middle distance and still
// invisible. There is no height detail at that scale to go and find. Anything
// that makes the near ground read as varied has to come from the NORMALS and the
// vertex colours the mesher already writes (see MOTTLE and BUMP in
// chunk-mesh-v2.js), which are free at draw time, and not from more vertices.
// Do not spend this level again without a field that has something in it.
//
// The cap is the SAME on desktop and in XR, deliberately. It was briefly a
// per-route override (13 on desktop, 10 in the headset) and that is the wrong
// trade for this project: a desktop that renders ground the headset cannot is a
// second fidelity story to keep in sync, and §18's whole premise is one world
// that looks the same in both. Consistency beats a better desktop.
export const MAX_DEPTH = 10

// Hard ceiling on simultaneously-resident chunks, and a fixed ~17 MB of GPU
// buffers. Overflow THROWS in terrain-v2.js rather than degrading, so this has
// to cover the worst selection at the finest reachable triDeg plus the pinned
// base layer plus LRU headroom.
//
// v1 ships 768 for MAX_DEPTH 10 over a 16 km world. v2 has the same cap over a
// world half the size -- an 8 m leaf against v1's 16 m -- so it is one level
// finer at the leaf while carrying one FEWER level of far-field coarse nodes,
// which are the numerous ones. Re-measure with check-v2.mjs section "slot pool"
// before moving MIN_TRI_DEG -- do not reason about it from this comment.
export const SLOT_COUNT = 1024

// Depths 0-2, pinned forever so there is always SOMETHING to draw: 1 + 4 + 16.
export const PINNED_CHUNKS = 21

// The overworld laid out on the island (src/v4/fetch-island.js), its far terrain tiles, and the skyline its water reflects, baked at build time (scripts/bake-world-plan.mjs, bake-far-tiles.mjs, bake-skyline.mjs).
export const WORLD_PLAN_URL = 'world/plan.json'
export const FAR_TILES_URL = 'world/far-tiles.bin'
export const SKYLINE_URL = 'world/skyline.bin'

// The one seed every generated thing in v2 is derived from: the prop banks, the
// scatters' placement, the shape of the rocks in the rock bank. It lives here
// rather than in main.js because the previewers need it too -- /gen-rock has to
// be able to resolve a shape id the running world printed (`shingle-1`) back to
// the seed that built it, and it can only do that against the same bank seed the
// world used. See NAMING ONE SHAPE in props/rock-bank.js.
export const SEED = 20260824
