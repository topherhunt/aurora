// What a townsperson says on eating what she handed them (render/townsfolk.js meal), by what it did to them; a scare is a scream, not a line. Three-free.

const LINES = {
  thanks: ['Oh, thank you! I feel wonderful.', 'How kind of you. I feel ever so much better.', 'Delicious! I feel like new.', 'Thank you, friend. That warms me right through.'],
  wonder: ['Oh... look at the colours of everything!', 'Have the trees always shone like that?', 'I can see so far. It is beautiful.', 'Everything is glowing. How wonderful.', 'The sky... I never saw it so clear.', 'Oh my. Oh my, look at it all.', 'Is the whole world singing, or only me?'],
  poison: ['Ugh... my stomach. What was in that?', 'I feel sick. Why would you give me that?', 'Oh, that was foul. I do not feel well at all.'],
  hurt: ['Ow! That was bitter.', 'Ugh, that stings. What a nasty thing to eat.'],
}
const MOMENT = { thanks: 'give.thanks', wonder: 'observe.marvel', poison: 'nv.cough', hurt: 'nv.cough' }

/** The line `{ text, moment }` for a meal's `react` (eating.js MEAL_REACTS, or null) and `hurt`, rolled by `r` (0..1); null for a scare or a meal that did nothing. */
export function mealLine(react, hurt, r) {
  const k = react === 'scare' ? null : react !== null ? react : hurt ? 'hurt' : null
  if (k === null) return null
  const list = LINES[k]
  return { text: list[Math.min(list.length - 1, (r * list.length) | 0)], moment: MOMENT[k] }
}
