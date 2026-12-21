// Gossip pieces (tools/voice/gossip.mjs) joined into running speech. Plain sample work, so the build, the game and the mock-up all cut and join alike.

// A 10 ms window is speech above `gate`; `before` and `after` more are kept. Trimming what was decoded, too, drops the silence an MP3 encoder adds, whichever browser decodes it.
const EDGE = { winS: 0.01, gate: 0.004, before: 1, after: 3 }
// Pieces of one sentence overlap by `lapS` under short fades; `gapS` parts two sentences.
export const JOIN = { lapS: 0.015, inS: 0.005, outS: 0.02, gapS: 0.28 }

/** `s` without the silence at either end. */
export function trim(s, rate) {
  const w = Math.round(EDGE.winS * rate), n = Math.floor(s.length / w)
  const loud = (i) => {
    let sum = 0
    for (let j = i * w; j < (i + 1) * w; j++) sum += s[j] * s[j]
    return Math.sqrt(sum / w) > EDGE.gate
  }
  let a = 0, z = n - 1
  while (a < n && !loud(a)) a++
  if (a === n) throw new Error('stitch: a piece is silent')
  while (!loud(z)) z--
  return s.slice(Math.max(0, a - EDGE.before) * w, Math.min(s.length, (z + 1 + EDGE.after) * w))
}

/** One turn as samples: `said` a list of sentences, each a list of trimmed pieces. */
export function stitch(said, rate) {
  const fadeIn = Math.round(JOIN.inS * rate), fadeOut = Math.round(JOIN.outS * rate)
  const spots = []
  let at = 0
  said.forEach((pieces, i) => {
    if (i > 0) at += Math.round((JOIN.gapS + JOIN.lapS) * rate)
    for (const p of pieces) {
      spots.push([p, at])
      at += p.length - Math.round(JOIN.lapS * rate)
    }
  })
  const [last, from] = spots.at(-1)
  const out = new Float32Array(from + last.length)
  for (const [p, t] of spots) for (let j = 0; j < p.length; j++) out[t + j] += p[j] * Math.min(1, j / fadeIn, (p.length - j) / fadeOut)
  return out
}
