// What a trace or a voice note says about the moment it was taken: what is open, where she is, what she looks at, who and what
// is round her, and what she carries. main.js gathers the facts; this turns them into a small plain object, and sceneLines
// prints one for scripts/trace-report.mjs and scripts/inbox.mjs. Three-free.
import { countOf } from './backpack.js'

// A voice note's context travels in one HTTP header, which Node caps with the rest at 16 KB: these keep it well under
// (scripts/check-voice-notes.mjs).
// `gazeM` is how far main.js looks for a prop. An interior stands 250 m or more over the world, past creatureM and personM, so what is outside it drops out.
export const SCENE = { creatures: 8, people: 6, places: 6, creatureM: 120, personM: 40, placeM: 800, gazeM: 200 }
// How far a body's middle may lie off the line of her gaze and still be what she looks at: metres, plus metres a metre away.
const GAZE = { side: 0.6, spread: 0.05, chest: 0.8 }

const r1 = (v) => Math.round(v * 10) / 10

/**
 * facts: {
 *   eye, gaze       her head and the unit way it faces, world
 *   open            what is open (main.js openNow), or null
 *   where           where she is (main.js sceneWhere), plain data
 *   ground, prop    where her gaze meets the terrain ({ x, y, z }), and the prop on the way ({ name, t }); null for none
 *   creatures       [{ name, x, y, z }], people the same, places [{ name, x, z }]
 *   held            { [hand]: kind or null }
 *   pack            the backpack's cells (backpack.js)
 *   body            her hp and what is on her, plain data
 * }
 * Every `m` is metres from her, every `deg` degrees off her gaze across the ground, right positive.
 */
export function sceneContext({ eye, gaze, open, where, ground, prop, creatures, people, places, held, pack, body }) {
  const from = (o) => {
    const x = o.x - eye.x, z = o.z - eye.z
    return { m: Math.hypot(x, o.y === undefined ? 0 : o.y - eye.y, z), deg: Math.round((Math.atan2(z * gaze.x - x * gaze.z, x * gaze.x + z * gaze.z) * 180) / Math.PI) }
  }
  const near = (list, reach, most) => list.map((o) => ({ name: o.name, ...from(o) })).filter((o) => o.m <= reach).sort((a, b) => a.m - b.m).slice(0, most).map((o) => ({ ...o, m: r1(o.m) }))

  // Creatures by kind, so a flock is one entry: its nearest and how many.
  const kinds = new Map()
  for (const c of near(creatures, SCENE.creatureM, Infinity)) {
    if (kinds.has(c.name)) kinds.get(c.name).n++
    else kinds.set(c.name, { ...c, n: 1 })
  }

  const cells = {}
  for (const s of pack) if (s !== null) cells[s.kind] = (cells[s.kind] ?? 0) + countOf(s)

  return {
    open, where,
    looking: lookedAt({ eye, gaze, ground, prop, bodies: [...creatures, ...people] }),
    creatures: [...kinds.values()].slice(0, SCENE.creatures),
    people: near(people, SCENE.personM, SCENE.people),
    places: near(places, SCENE.placeM, SCENE.places),
    held, pack: cells, body,
  }
}

/** `{ name, m, at }` of what her gaze meets first: a body it passes close to, the prop, or the ground; null for none of them: the sky, or an interior's walls. */
function lookedAt({ eye, gaze, ground, prop, bodies }) {
  const along = (t) => ({ x: Math.round(eye.x + gaze.x * t), y: Math.round(eye.y + gaze.y * t), z: Math.round(eye.z + gaze.z * t) })
  const groundT = ground === null ? Infinity : Math.hypot(ground.x - eye.x, ground.y - eye.y, ground.z - eye.z)
  let best = null
  if (prop !== null && prop.t < groundT) best = prop
  else if (ground !== null) best = { name: 'ground', t: groundT }
  // A body a step past the ground or the prop still counts: her gaze falls at its feet or passes through a crown.
  const far = (best === null ? Infinity : best.t) + 2
  let bestMiss = 1
  for (const b of bodies) {
    const x = b.x - eye.x, y = b.y + GAZE.chest - eye.y, z = b.z - eye.z
    const t = x * gaze.x + y * gaze.y + z * gaze.z
    if (t <= 0 || t > far) continue
    const miss = Math.hypot(x - gaze.x * t, y - gaze.y * t, z - gaze.z * t) / (GAZE.side + GAZE.spread * t)
    if (miss < bestMiss) { bestMiss = miss; best = { name: b.name, t } }
  }
  return best === null ? null : { name: best.name, m: r1(best.t), at: along(best.t) }
}

const side = (deg) => (Math.abs(deg) <= 20 ? 'ahead' : Math.abs(deg) >= 160 ? 'behind' : `${Math.abs(deg)}° ${deg > 0 ? 'right' : 'left'}`)

/** A sceneContext as lines of text. */
export function sceneLines(s) {
  if (s.error !== undefined) return [`scene could not be read: ${s.error}`]
  const lines = []
  const row = (label, items) => { if (items.length > 0) lines.push(`${label}: ${items.join(', ')}`) }
  row('where', Object.entries(s.where).filter(([, v]) => v !== null && v !== false).map(([k, v]) => (v === true ? k : `${k} ${typeof v === 'object' ? Object.values(v).join('/') : v}`)))
  row('open', s.open === null ? [] : [s.open])
  row('looking at', s.looking === null ? [s.where.world === undefined ? 'the room' : 'the sky'] : [`${s.looking.name}, ${s.looking.m} m off at (${s.looking.at.x}, ${s.looking.at.y}, ${s.looking.at.z})`])
  row('people', s.people.map((p) => `${p.name} ${p.m} m ${side(p.deg)}`))
  row('creatures', s.creatures.map((c) => `${c.n > 1 ? `${c.n} ` : ''}${c.name} ${c.m} m ${side(c.deg)}`))
  row('places', s.places.map((p) => `${p.name} ${p.m} m ${side(p.deg)}`))
  row('holding', Object.entries(s.held).filter(([, k]) => k !== null).map(([hand, k]) => `${k} (${hand})`))
  row('pack', Object.entries(s.pack).map(([k, n]) => (n > 1 ? `${n} ${k}` : k)))
  row('body', Object.entries(s.body).filter(([, v]) => v !== null && v !== false).map(([k, v]) => (v === true ? k : `${k} ${v}`)))
  return lines
}
