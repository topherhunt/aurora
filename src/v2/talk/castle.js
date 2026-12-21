// A castle's folk by name, and how far its wards are open. What they say is the dialogue book's (src/v2/dialogue/book). Three-free.

const TITLE = { lord: ['Lord', 'Lady'], steward: ['Steward', 'Steward'], cook: ['Cook', 'Cook'], maid: ['Maid', 'Maid'], servant: ['', ''], guard: ['Guard', 'Guard'], watch: ['Guard', 'Guard'], gate: ['Guard', 'Guard'], lore: ['Old', 'Old'], yard: ['', ''], traveller: ['', ''] }
const NAMES = [
  ['Osric', 'Bertram', 'Aldo', 'Godric', 'Wulf', 'Edmund', 'Hamo', 'Piers', 'Tobin', 'Ulric', 'Rolf', 'Anselm'],
  ['Hulda', 'Maud', 'Edith', 'Agnes', 'Sigrid', 'Rowena', 'Elsbet', 'Ida', 'Gisla', 'Wenna', 'Alys', 'Brida'],
]

/** The name castle folk `who` (castle-folk.js) goes by, `he` its pronoun, `h` a hash fixing which. */
export function castleName(who, he, h) {
  const given = NAMES[he ? 0 : 1][h % NAMES[0].length], title = TITLE[who][he ? 0 : 1]
  return title === '' ? given : `${title} ${given}`
}

/** How far `open` of a castle's `total` wards are open: 'shut' none, 'some' under half, 'most' half or more but not all, 'all'. */
export function wardTier(open, total) {
  if (!Number.isInteger(open) || !Number.isInteger(total) || total < 1 || open < 0 || open > total) throw new Error(`wardTier: ${open} of ${total} wards`)
  if (open === 0) return 'shut'
  if (open === total) return 'all'
  return open * 2 < total ? 'some' : 'most'
}
