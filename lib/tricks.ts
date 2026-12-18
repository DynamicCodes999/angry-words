import { guesses, normSays, rageOf, roast, stampFor, type Line } from './copy.ts'
import { hash, rotation, shuffle } from './trickOrder.ts'
import { wordNumber } from './days.ts'
import { eventOn } from './events.ts'
import type { Mark, View } from './types.ts'

// Two disjoint ten-card packs. Each pair of days gets one whole pack.
// Split the big board moves and put yoink and autocorrect in opposite packs.
const PACKS = [
  { board: ['flip', 'gravity', 'seesaw'], layout: ['mirror', 'keyboard'], typing: ['timer', 'ink', 'yoink', 'tiny', 'stamp'] },
  { board: ['spinner', 'quake'], layout: ['detour', 'scramble', 'zipper'], typing: ['echo', 'blackout', 'autocorrect', 'blind', 'mustache'] },
] as const
const BOARD = [...PACKS[0].board, ...PACKS[1].board] as const
const LAYOUT = [...PACKS[0].layout, ...PACKS[1].layout] as const
const TYPING = [...PACKS[0].typing, ...PACKS[1].typing] as const
export const REGULAR_PRANKS = [...BOARD, ...LAYOUT, ...TYPING] as const
export const PRANKS = [...REGULAR_PRANKS, 'wingdings'] as const
export const BLUFFS = ['win', 'wipe', 'ban', 'spoiler', 'loss', 'double', 'quit', 'noise'] as const
export type Prank = (typeof PRANKS)[number]
export type Bluff = (typeof BLUFFS)[number]
const FAMILIES = [BOARD, LAYOUT, TYPING] as const

/** Three monochrome symbol alphabets for the rare unreadable-font prank.
 * Avoids emoji codepoints so iOS, Android, macOS and Windows all draw crisp ink glyphs. */
const CIPHERS = [
  [...'✁✃✆✇✎✐✑✕✗✘✙✚✛✜✞✟✠✢✣✤✥✦✧✩✪✫'],
  [...'ΔΦΨΩΞΠΛΣΘΓ∂∇∀∃⊕⊗∞≈≠≡∫∑∏√∩∪'],
  [...'△▽◁▷◆◇◉◎◐◑◒◓◔◕☆★❖◈◬◭◮◯◰◱◲◳'],
] as const

export function cipherGlyph(letter: string, style: number) {
  const code = letter.toLowerCase().charCodeAt(0) - 97
  if (code < 0 || code >= 26) return letter
  const set = CIPHERS[((style % CIPHERS.length) + CIPHERS.length) % CIPHERS.length]
  return set[code]
}

type Puzzle = Pick<View, 'day' | 'daily' | 'id'>
const trickIndex = ({ day, daily, id }: Puzzle) => daily ? wordNumber(day) - 1 : hash(id)

/** Shuffle the halves of each pack together. A card from days 0–1 can
 * next show up on days 4–5, leaving at least two whole days between uses. */
function regularDraw(index: number, key: string): Prank[] {
  const pair = Math.floor(index / 2)
  const pack = PACKS[pair & 1]
  const seed = key + ':pair:' + pair
  const board = shuffle<Prank>(pack.board, seed + ':board')
  const layout = shuffle<Prank>(pack.layout, seed + ':layout')
  const typing = shuffle<Prank>(pack.typing, seed + ':typing')
  // One hand gets the extra board/layout card, the other a third typing trick.
  return shuffle([false, true], seed + ':split')[index & 1]
    ? [board[0], layout[0], ...typing.slice(0, 3)]
    : [...board.slice(1), ...layout.slice(1), ...typing.slice(3)]
}

/** The middle two days of a ten-day run belong to the same pack.
 * In each five-day half, that pack also appears on a complete pair of
 * days, so replacing either copy of a typing card keeps full coverage. */
function prankDraw(index: number, key: string): Prank[] {
  const draw = regularDraw(index, key)
  const block = Math.floor(index / 10)
  const start = block * 10
  const seed = key + ':symbols:' + block
  const center = start + shuffle([4, 5], seed)[0]
  // If day 5 repeats a card on days 8–9, sometimes swap that later
  // copy instead. Leave days 0–1 clear to protect the cooldown.
  const useLaterCopy = center === start + 5 && shuffle([false, true], seed + ':copy')[0]
  if (useLaterCopy ? index < start + 8 : index !== center) return draw
  const repeated = regularDraw(center, key).find(prank => (TYPING as readonly Prank[]).includes(prank))!
  return draw.map(prank => prank === repeated ? 'wingdings' : prank)
}

function bluffRotation(index: number, key: string) {
  const pair = Math.floor(index / 2)
  const start = (pair & 1) * 4
  const pack = shuffle(BLUFFS.slice(start, start + 4), key + ':bluffs:' + pair)
  return (index & 1) === 0 ? pack.slice(0, 2) : pack.slice(2)
}

// Gravity and detour need empty rows. Keep the timer and autocorrect clear
// of the last-guess questions and fake progress bar.
const BEFORE_FINAL = new Set<Prank>(['gravity', 'detour', 'timer', 'autocorrect'])

/** Keys are one-based guess numbers. The first guess is always safe.
 * A practice game has a fresh ID, so reloading keeps its draw too. */
export function dealTricks(puzzle: Puzzle) {
  const index = trickIndex(puzzle)
  const key = puzzle.daily ? 'daily' : puzzle.id
  const hand = shuffle(prankDraw(index, key), key + ':order:' + index)
  const opening = rotation<readonly Prank[]>(FAMILIES, index, key + ':opening:')
  const starters = hand.filter(prank => opening.includes(prank))
  // Neither pack has more than two restricted cards, so we can
  // always reserve both a legal finale and the right opening family.
  const last = hand.find(prank => !BEFORE_FINAL.has(prank) && (starters.length > 1 || prank !== starters[0]))!
  const first = starters.find(prank => prank !== last)!
  const middle = hand.filter(prank => prank !== first && prank !== last)
  if (middle[2] === 'detour') middle.unshift(middle.pop()!)
  const pranks: Partial<Record<number, Prank>> = { 2: first, 3: middle[0], 4: middle[1], 5: middle[2], 6: last }

  const bluffs: Partial<Record<number, Bluff>> = {}
  const turns = [3, 4, 5] as const
  const quiet = rotation(turns, index, key + ':quiet:')
  const misses = turns.filter(turn => turn !== quiet)
  bluffRotation(index, key).forEach((bluff, i) => { bluffs[misses[i]] = bluff })
  return { pranks, bluffs, index }
}

/** A bluff lasts only while its beat is on screen. It cannot change a saved row or score. */
export type Beat = Line & {
  marks: Mark[]
  stamp: string
  rage: number
  effect?: Bluff
}
type Opening = Line & { stamp: string; effect?: Beat['effect']; marks?: Mark[]; rage?: number }

export function beatsAfter(view: View, bluff?: Bluff): Beat[] {
  const { marks, word } = view.rows.at(-1)!
  const rage = rageOf(view)
  const left = 6 - view.rows.length
  const honest = eventOn(view.day)?.lies?.every((count) => count === 0)
  if (view.status === 'won') {
    const ending = rotation(['deny', 'concede', 'recount'], trickIndex(view), 'winner:')
    if (ending === 'concede') return [{ marks, says: 'fine. you win. don’t tell anyone.', stamp: 'GOT IT', rage: 0, look: 'happy' }]
    if (ending === 'recount') return [{ marks, says: 'i demand a recount.', stamp: 'RECOUNT', rage: 5 }]
    // Sunday can't turn a win gray. Give it a distinct reaction so a
    // Saturday or Monday recount doesn't repeat across the weekend.
    if (honest) return [{ marks, says: 'of course you win on my day off.', stamp: 'FINE!', rage: 5 }]
    return [{ marks: Array(5).fill('miss'), says: 'nope. definitely wrong.', stamp: 'WRONG', rage: 6 }]
  }
  if (view.status === 'lost') return [{ ...normSays(view), marks, stamp: 'OUT', rage }]

  function fake(first: Opening, stamp: string, says: string, means: string): Beat[] {
    return [{ marks, rage, ...first }, { marks, rage, stamp, says, means, look: 'laughing' }]
  }

  switch (bluff) {
    case 'win':
      return fake(
        {
          marks: honest ? marks : Array(5).fill('hit'),
          says: 'wait... you actually got it.',
          means: `Solved in ${view.rows.length}!`,
          stamp: '',
          effect: 'win',
          rage: 0,
          look: 'happy',
        },
        'SIKE!',
        honest ? 'i said you won. the tiles didn’t.' : 'those greens were on loan.',
        "You didn't win. Norm faked the results screen.",
      )
    case 'loss':
      return fake(
        {
          says: 'i count six. time to go home.',
          means: 'Out of guesses.',
          stamp: '',
          effect: 'loss',
          rage: 6,
          look: 'smug',
        },
        'RECOUNT',
        'i counted my thumbs again.',
        `You still have ${guesses(left)} left.`,
      )
    case 'wipe':
      return fake(
        {
          says: 'anyone seen a whole board?',
          means: 'The tiles disappeared.',
          stamp: '',
          effect: 'wipe',
          rage: 0,
        },
        'SIKE!',
        'found it. under my coffee mug.',
        'All your guesses are back.',
      )
    case 'double':
      return fake(
        {
          says: 'i heard two clicks.',
          means: 'Norm counted your guess twice.',
          stamp: '',
          effect: 'double',
          look: 'smug',
        },
        'JUST ONE',
        'oh. that was my knee.',
        `One guess used. You have ${guesses(left)} left.`,
      )
    case 'quit':
      return fake(
        {
          says: 'that’s it. i quit.',
          means: 'Norm walked out.',
          stamp: '',
          effect: 'quit',
          rage: 6,
        },
        'I’M BACK',
        'forgot my lunch.',
        'You can keep playing.',
      )
    case 'ban':
      return fake(
        {
          says: 'i’m filing a complaint.',
          means: 'Norm stamped your guess “Suspended”.',
          stamp: '',
          effect: 'ban',
          rage: 6,
          look: 'smug',
        },
        'OVERRULED',
        'fine. the stamp’s out of ink.',
        'Your guess counted as usual.',
      )
    case 'spoiler':
      return fake(
        {
          says: 'it’s PIZZA. there. i said it.',
          means: 'Norm claims he gave it away.',
          stamp: '',
          effect: 'spoiler',
          rage: 6,
        },
        'MY BAD',
        'wrong slip. that’s my lunch order.',
        'Keep guessing. Norm made that up.',
      )
    case 'noise':
      return fake(
        {
          says: `“${word.toUpperCase()}”? indoor voice, please.`,
          means: 'Norm wrote you up for shouting.',
          stamp: '',
          effect: 'noise',
          look: 'smug',
        },
        'DISMISSED',
        'oh. all the tiles are in caps.',
        'Your guess counted. No penalty.',
      )
  }
  return [{ marks, says: roast(view.rows, view.id), means: "That's not the word.", stamp: stampFor(view.rows), rage }]
}
