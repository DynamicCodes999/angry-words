import 'server-only'
import { mark } from './game.ts'
import type { Lie } from './types.ts'

// Fixed teaching examples. Only these rows cross the client boundary.
function example(answer: string, word: string, lie: Lie, explanation: string) {
  const truth = mark(word, answer)
  const shown = truth.map((color, i) => i === lie.at ? lie.showed : color)
  return { answer, word, truth, shown, explanation }
}

export const bluffLesson = [
  example('wrath', 'brawl', { at: 3, showed: 'miss' },
    'Norm hid the W in gray. It starts WRATH, so the W in fourth place turns yellow.'),
  example('glare', 'angry', { at: 0, showed: 'hit' },
    'The green A was bait. GLARE has an A in third place, so the first tile should be yellow.'),
  example('surly', 'bully', { at: 2, showed: 'near' },
    'The first L turns from yellow to gray. Green matches count first, so the second L claims the only L in SURLY.'),
]

export type BluffExample = (typeof bluffLesson)[number]
