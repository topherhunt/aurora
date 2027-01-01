// The brick bench's chapters, most important first: each is `{ id, title, rounds, hold, phases }`, a phase `{ name, spec, ... }`. An odd round runs the
// phases backwards, so heat and drift cancel between a pair. A phase with `spec: null` draws nothing and is the baseline the others are read against.
// `behind` puts the village at her back, so only the vertex work is left; `bare` runs without the ballast; `grow` names a ladder whose later rungs are
// skipped once one is far over budget.
export const BASE = 'empty'

const brick = (o = {}) => ({ v: 'bricks', n: 100, villages: 1, ...o })
const ladder = (v, counts, extra = {}) => counts.map((villages) => ({ name: `${v}${extra.n ? `-${extra.n}` : ''} x${villages}`, spec: { v, villages, ...extra }, grow: v }))

export const CHAPTERS = [
  {
    id: 'head', title: 'one village, each way', rounds: 4, hold: 2000, phases: [
      { name: 'merged', spec: { v: 'merged' } },
      { name: 'bricks-100', spec: brick() },
      { name: 'loose', spec: { v: 'loose' } },
      { name: 'packed', spec: { v: 'packed' } },
      { name: 'pulled-100', spec: { v: 'pulled', n: 100 } },
      { name: 'kinds', spec: { v: 'kinds' } },
    ],
  },
  {
    id: 'scale', title: 'more triangles', rounds: 2, hold: 1200, phases: [
      ...ladder('merged', [2, 4, 8, 16]),
      ...ladder('bricks', [2, 4, 8, 16, 32], { n: 100 }),
      ...ladder('loose', [4, 8]),
      ...[['merged', { v: 'merged', villages: 4 }], ['bricks-100', brick({ villages: 4 })], ['bricks-100', brick({ villages: 16 })]].map(([name, spec]) => ({ name: `${name} x${spec.villages} behind`, spec, behind: true })),
      { name: 'nothing bare', spec: null, bare: true },
      ...[['merged', { v: 'merged' }], ['bricks-100', brick()]].flatMap(([name, spec]) => [4, 16].map((villages) => ({ name: `${name} x${villages} bare`, spec: { ...spec, villages }, bare: true }))),
    ],
  },
  {
    id: 'size', title: 'brick sizes and instance counts', rounds: 2, hold: 1200, phases: [
      ...[12, 25, 50, 100, 200, 400, 800].map((n) => ({ name: `bricks-${n} x4`, spec: brick({ n, villages: 4 }) })),
      ...[25, 12].map((n) => ({ name: `bricks-${n} x16`, spec: brick({ n, villages: 16 }), grow: 'instances' })),
      { name: 'bricks-12 x16 behind', spec: brick({ n: 12, villages: 16 }), behind: true },
    ],
  },
  {
    id: 'textures', title: 'texture sets', rounds: 2, hold: 1200, phases: [
      { name: 'one array', spec: brick({ villages: 4 }) },
      { name: 'one layer', spec: brick({ villages: 4, layers: 'same' }) },
      { name: 'shuffled layers', spec: brick({ villages: 4, layers: 'shuffled' }) },
      { name: 'map over four 128 layers', spec: brick({ villages: 4, tex: 'tiles' }) },
      { name: 'four arrays, one draw', spec: brick({ villages: 4, tex: 'branch' }) },
      ...[4, 8, 16].map((sets) => ({ name: `${sets} arrays, ${sets} draws`, spec: brick({ villages: 4, sets }) })),
      { name: '256 layers of 256', spec: brick({ villages: 4, tex: 'big' }) },
    ],
  },
  {
    id: 'table', title: 'the corner table', rounds: 2, hold: 1200, phases: [
      { name: 'one fetch', spec: brick({ villages: 4 }) },
      { name: 'three fetches', spec: brick({ villages: 4, table: { fetches: 3 } }) },
      { name: 'six fetches', spec: brick({ villages: 4, table: { fetches: 6 } }) },
      { name: 'block layout', spec: brick({ villages: 4, table: { blocks: true } }) },
      { name: 'full 2048 table', spec: brick({ villages: 4, table: { full: true } }) },
    ],
  },
  {
    id: 'updates', title: 'streaming', rounds: 2, hold: 1200, phases: [
      { name: 'still', spec: brick({ villages: 4 }) },
      ...[5, 50, 500, 'all'].map((rows) => ({ name: `${rows} bricks moved a frame`, spec: brick({ villages: 4 }), update: { rows } })),
      ...[1, 32].map((tableRows) => ({ name: `${tableRows * 32} KB of table a frame`, spec: brick({ villages: 4 }), update: { tableRows } })),
      { name: 'one map a frame, own mips', spec: brick({ villages: 4 }), update: { layer: 'mips' } },
      { name: 'one map a frame, generateMipmap', spec: brick({ villages: 4 }), update: { layer: 'generate' } },
    ],
  },
  {
    id: 'dissolve', title: 'with a dissolve in the shader', rounds: 2, hold: 1200, phases: [
      { name: 'merged', spec: { v: 'merged', villages: 4 } },
      { name: 'merged, dissolve', spec: { v: 'merged', villages: 4, discard: true } },
      { name: 'bricks', spec: brick({ villages: 4 }) },
      { name: 'bricks, dissolve', spec: brick({ villages: 4, discard: true }) },
    ],
  },
]

const BASE_EVERY = 4

/** A chapter's phases in the order they run, a baseline first, last and after every few. */
export function schedule(chapter) {
  const out = [{ name: BASE, spec: null, round: 0 }]
  let since = 0
  for (let round = 0; round < chapter.rounds; round++) {
    const list = round % 2 ? [...chapter.phases].reverse() : chapter.phases
    for (const p of list) {
      out.push({ ...p, round })
      if (++since === BASE_EVERY) { out.push({ name: BASE, spec: null, round }); since = 0 }
    }
  }
  if (out.at(-1).name !== BASE) out.push({ name: BASE, spec: null, round: chapter.rounds - 1 })
  return out
}
