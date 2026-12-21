// The six temperaments and the rules of regard (design/51-dialogue.md §Replies, §Regard). Three-free.

// `walk`: odds of walking off when insulted. `patience`: answers on the open floor before they warn that they must go.
export const TEMPERS = {
  proud: { walk: 0.8, patience: 5, likes: 'specific praise, and being asked how it is done', hates: 'jokes at their expense, and empty praise' },
  gruff: { walk: 0.75, patience: 4, likes: 'getting to the point', hates: 'flattery, fuss and pity' },
  shy: { walk: 0.6, patience: 5, likes: 'gentleness and patience', hates: 'teasing and being pushed' },
  boastful: { walk: 0.5, patience: 7, likes: 'wonder, and "then what happened?"', hates: 'being doubted or outdone' },
  kind: { walk: 0.2, patience: 7, likes: 'honesty, thanks, and care for others', hates: "coldness about someone else's trouble" },
  jolly: { walk: 0.15, patience: 7, likes: 'playing along', hates: 'being corrected or lectured' },
}

// Every compliment, gift and apology counts, however many you give. A limit of one a day was tried, and only made it harder to reason about how to improve your relationships with people.
export const REGARD = {
  min: -4, max: 4,
  insult: -2, please: 1, common: 1, rare: 2, forgiven: 1,
  // Trust topics open at `trust`; friend leads and secrets at `friend`; at `shut` they will not speak to you.
  trust: 1, friend: 3, shut: -4,
}

/** Which greeting `mem` (talk.js person memory) draws. */
export function band(mem) {
  if (mem.regard < 0) return 'cold'
  if (mem.regard >= REGARD.friend) return 'friend'
  if (mem.regard > 0) return 'warm'
  return mem.met ? 'known' : 'new'
}
