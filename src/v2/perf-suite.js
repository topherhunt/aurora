// The perf trace's battery (perf-trace.js): which debug-panel toggles it takes
// away, in what groups, and how long it measures each. Edit this file to aim a
// trace -- comment a group out to drop it, add a group to chase a new suspect.
// Every key is a QUEST_TOGGLE_ROWS key in main.js, and a state lists only the
// rows it turns OFF; everything else stays as it was when the run started.

/** Ms thrown away after a state is applied (shader compiles, re-placement) unless its suite sets its own `settleMs`, then ms measured. */
export const SETTLE_MS = 1000
export const MEASURE_MS = 3000

/** A baseline is re-measured after this many states, so thermal drift can be divided out. */
export const BASELINE_EVERY = 3

/** A group whose removal saves at least this many median frame ms (mean of both rounds) is drilled into. */
export const DRILL_MIN_MS = 0.7
/** Cap on drilled states, so a run with many guilty groups still ends inside two minutes. */
export const MAX_DRILL = 10

/**
 * Frame ms of GPU ballast (perf-trace.js Ballast) every step carries but the census and a `bare` group. A frame cannot
 * read below vsync or the main thread's floor, so a GPU cut larger than the bare frame's margin over them is clipped;
 * under the ballast the same cut reads whole. `?ballast=0` runs without it.
 */
const ballast = new URLSearchParams(location.search).get('ballast')
export const BALLAST_MS = ballast === null ? 5 : Number(ballast)
if (!(BALLAST_MS >= 0)) throw new Error(`?ballast=${ballast} is not a number of ms`)

const VILLAGE = ['huts', 'towns', 'townsfolk']
const ROWS = ['terrain', 'trees', 'boulders', 'grass', 'ferns', 'litter', 'animals', 'aurora', 'clouds', 'precip', 'water', 'reflections', 'fire', ...VILLAGE]

/** The layers (perf-census.js layerOf) `everything` may still draw; trace-report flags any other in that step's audit. */
export const ALWAYS_DRAWN = ['sky', 'rig']

/**
 * Cumulative-removal drill: rung k turns off the first k+1 `parts`, so each rung's saving minus the one before is
 * that part's marginal cost with the earlier ones already gone. The last rung is the group itself and is left out.
 * Order the parts by expected cost, costliest first. trace-report prints the marginals.
 */
const ladder = (parts) => parts.slice(0, -1).map((_, k) => ({ name: parts.slice(0, k + 1).join('+'), off: parts.slice(0, k + 1) }))

// Each group is measured twice (forward, then reverse) unless `once`; its `drill` states
// once, and only when the group crossed DRILL_MIN_MS.

// The GPU cuts measured alone (_notes/perf-ledger.md), stacked one at a time: near trees as cards, the lake, the ground's stipple.
const STACK = ['treeMeshes', 'water', 'terrainStipple']

// The animals row's parts (`?suite=full`). Their js and rend savings hold whatever is holding the frame; their frame-ms savings only once the main thread is.
const ANIMALS = {
  name: 'animals', off: ['animals'],
  drill: [
    { name: 'water critters', off: ['fish', 'frogs', 'crabs'] },
    { name: 'insects', off: ['butterflies', 'grasshoppers', 'fireflies', 'spiders'] },
    { name: 'fireflies', off: ['fireflies'] },
    { name: 'wildlife', off: ['wildlife'] },
    { name: 'snowmen+leafkin', off: ['snowmen', 'leafkin'] },
    { name: 'dragons', off: ['dragons'] },
  ],
}

// The default battery (about two minutes), every step under the ballast: a row's saving is its GPU cost down to
// the main thread's floor (_notes/perf-ledger.md), which the `+animals` rows lower to vsync; a `+animals` row less the `animals`
// row is that cut's GPU cost. `bare` is the frame as it ships, and its saving is the ballast.
const GPU_GROUPS = [
  { name: 'bare', off: [], bare: true, drill: [] },
  { name: 'animals', off: ['animals'], drill: [] },
  { name: 'trees+animals', off: ['trees', 'animals'], drill: [] },
  { name: 'solid trees+animals', off: ['treeCutout', 'animals'], drill: [] },
  { name: 'trees as cards+animals', off: ['treeMeshes', 'animals'], drill: [] },
  // The near tiers on the program their dissolves use (a saving below `animals` is what the solid program buys), then the far card from LOD1's edge.
  { name: 'trees on fade program+animals', off: ['treeSolid', 'animals'], drill: [] },
  { name: 'no lod2+animals', off: ['treeLod2', 'animals'], drill: [] },
  { name: 'water+animals', off: ['water', 'animals'], drill: [] },
  { name: 'gpu stack', off: STACK, drill: [] },
  { name: 'rows', off: ROWS, drill: [], once: true },
  { name: 'everything', off: [...ROWS, 'world'], drill: [], once: true },
]

// `?suite=full`: every layer group and its drills.
const FULL_GROUPS = [
  { name: 'scatter', off: ['litter', 'boulders', 'ferns', 'grass', 'trees'], drill: ladder(['litter', 'boulders', 'ferns', 'grass', 'trees']) },
  ANIMALS,
  {
    name: 'sky+fire', off: ['aurora', 'clouds', 'precip', 'fire'],
    drill: [
      { name: 'aurora', off: ['aurora'] },
      { name: 'clouds', off: ['clouds'] },
      { name: 'precip', off: ['precip'] },
      { name: 'fire', off: ['fire'] },
    ],
  },
  { name: 'water', off: ['water'], drill: [] },
  // A Leafkin village's fixtures, a human town's buildings, and a town's people and striders. Drills for layers the
  // current room lacks are skipped (host.present).
  { name: 'village', off: VILLAGE, drill: [...['towns', 'townsfolk', 'huts'].map((k) => ({ name: k, off: [k] })), { name: 'people', off: ['townsPeople'] }, { name: 'striders', off: ['townsStriders'] }, { name: 'hearth+forge', off: ['townsFires'] }] },
  // Litter's five batches one at a time. The wind, halve and no-discard A/Bs are settled (_notes/perf-ledger.md); their rows stay in main.js.
  { name: 'litter parts', off: ['litter'], drill: ['Pebbles', 'Sticks', 'Mushrooms', 'Deadwood', 'Bones'].map((k) => ({ name: k.toLowerCase(), off: [`litter${k}`] })) },
  // The ground alone, everything else on: its own saving, where `rows but terrain` only brackets it from the empty world.
  { name: 'terrain', off: ['terrain'], drill: [] },
  // Every row off: its audit is what no row covers, and `rows but terrain` puts only the ground back.
  { name: 'rows', off: ROWS, drill: [], once: true },
  { name: 'rows but terrain', off: ROWS.filter((k) => k !== 'terrain'), drill: [], once: true },
  // The floor: every row off and `world` hiding whatever is left, so only ALWAYS_DRAWN draws. Its per-stage laps
  // (samples[].stages) and waitMs say where a frame's cost is when no layer is drawing.
  { name: 'everything', off: [...ROWS, 'world'], drill: [], once: true },
]

// `?suite=scatter`: each scatter layer taken away alone (about a minute), for its own frame-ms and triangle saving; run it at `?fbscale=1` and `?fbscale=0.7` to split each saving into fill and the rest.
const SCATTER_GROUPS = ['trees', 'grass', 'ferns', 'boulders', 'litter'].map((k) => ({ name: k, off: [k], drill: [] }))

const SUITES = { full: FULL_GROUPS, scatter: SCATTER_GROUPS }
const suite = new URLSearchParams(location.search).get('suite')
if (suite !== null && !(suite in SUITES)) throw new Error(`?suite=${suite} is not a battery; the choices are ${Object.keys(SUITES).join(', ')}`)
export const SUITE = { name: suite ?? 'default', settleMs: SETTLE_MS, groups: suite === null ? GPU_GROUPS : SUITES[suite] }

// The `tree trace` button's battery (design/55-ragged-trees.md): the old pine swapped in for the near trees, twice, so the samples run new, old, new, old, new. A `swap` step puts something in instead of taking it away, so its saving is negative where the old pine costs more.
export const TREE_SUITE = {
  name: 'trees', settleMs: SETTLE_MS,
  groups: [{ name: 'old pine', off: ['treeNew'], swap: true, drill: [] }],
}

// The `water trace` button's battery: the live-cube water swapped in for the baked, twice, so the samples run baked, live, baked, live, baked. The long settle covers the live water's compile and the filling of its cubes, which only it captures.
export const WATER_SUITE = {
  name: 'water', settleMs: 5000,
  groups: [{ name: 'old water', off: ['bakedWater'], swap: true, drill: [] }],
}

// The `marionette trace` button's battery (design/56-marionettes.md): its crowd's far cards against the same bodies as marionettes, then the crowd taken away, which prices it on cards.
export const MARIONETTE_SUITE = {
  name: 'marionettes', settleMs: SETTLE_MS,
  groups: [{ name: 'marionettes', off: ['farCards'], swap: true, drill: [] }, { name: 'crowd', off: ['testCrowd'], drill: [] }],
}
