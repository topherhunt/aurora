// The perf trace's battery (perf-trace.js): which debug-panel toggles it takes
// away, in what groups, and how long it measures each. Edit this file to aim a
// trace -- comment a group out to drop it, add a group to chase a new suspect.
// Every key is a QUEST_TOGGLE_ROWS key in main.js, and a state lists only the
// rows it turns OFF; everything else stays as it was when the run started.

/** Ms thrown away after a state is applied (shader compiles, re-placement), then ms measured. */
export const SETTLE_MS = 1000
export const MEASURE_MS = 3000

/** A baseline is re-measured after this many states, so thermal drift can be divided out. */
export const BASELINE_EVERY = 3

/** A group whose removal saves at least this many median frame ms (mean of both rounds) is drilled into. */
export const DRILL_MIN_MS = 0.7
/** Cap on drilled states, so a run with many guilty groups still ends inside two minutes. */
export const MAX_DRILL = 10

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

// The default battery (29 steps, just under two minutes): what the ground still costs now it draws last and sorted, where the trees' cost sits, and
// MSAA. An A/B group turns OFF the toggle that names its experiment; one that changes no draw has an audit line reading NOTHING. `rows` and
// `everything` keep the floor.
const GPU_GROUPS = [
  { name: 'terrain', off: ['terrain'], drill: [] },
  // The ground without its texture fetches: what the stipple costs on the fragments the draw order leaves.
  { name: 'no stipple', off: ['terrainStipple'], drill: [] },
  // The shipped draw order undone a half at a time, so each saving reads NEGATIVE: chunks in slot order, then the ground ahead of the props.
  { name: 'ground unsorted', off: ['terrainSort'], drill: [] },
  { name: 'ground first', off: ['terrainLast'], drill: [] },
  { name: 'trees', off: ['trees'], drill: [] },
  // The two mesh tiers drawn as cards: the near meshes' share of `trees`.
  { name: 'trees as cards', off: ['treeMeshes'], drill: [] },
  // No discard in the tree program, so cards and leaves are solid rectangles that hide what is behind them: the ceiling on any discard-free tree.
  // Clump cards keep their cutout (they draw from the litter card pool).
  { name: 'solid trees', off: ['treeCutout'], drill: [] },
  // Unchanged by the draw order (transparent pass): the control against the last run.
  { name: 'water', off: ['water', 'reflections'], drill: [] },
  // 2 MSAA samples for 4; each sample's `xrSamples` is the GL readback.
  { name: 'msaa 2x', off: ['msaa2'], drill: [] },
  { name: 'rows', off: ROWS, drill: [], once: true },
  { name: 'everything', off: [...ROWS, 'world'], drill: [], once: true },
]

// `?suite=full`: every layer group and its drills.
const FULL_GROUPS = [
  { name: 'scatter', off: ['litter', 'boulders', 'ferns', 'grass', 'trees'], drill: ladder(['litter', 'boulders', 'ferns', 'grass', 'trees']) },
  {
    name: 'animals', off: ['animals'],
    drill: [
      { name: 'water critters', off: ['fish', 'frogs', 'crabs'] },
      { name: 'insects', off: ['butterflies', 'grasshoppers', 'fireflies', 'spiders'] },
      { name: 'fireflies', off: ['fireflies'] },
      { name: 'wildlife', off: ['wildlife'] },
      { name: 'snowmen+leafkin', off: ['snowmen', 'leafkin'] },
      { name: 'dragons', off: ['dragons'] },
    ],
  },
  {
    name: 'sky+fire', off: ['aurora', 'clouds', 'precip', 'fire'],
    drill: [
      { name: 'aurora', off: ['aurora'] },
      { name: 'sky probe', off: ['skyProbe'] },
      { name: 'clouds', off: ['clouds'] },
      { name: 'precip', off: ['precip'] },
      { name: 'fire', off: ['fire'] },
    ],
  },
  { name: 'water', off: ['water', 'reflections'], drill: [{ name: 'reflections', off: ['reflections'] }] },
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
export const GROUPS = suite === null ? GPU_GROUPS : SUITES[suite]
