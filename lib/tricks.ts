import { guesses, normSays, rageOf, roast, stampFor, type Line } from './copy.ts'
import { wordNumber } from './days.ts'
import { eventOn } from './events.ts'
import type { Mark, View } from './types.ts'

const BOARD = ['flip', 'gravity', 'spinner', 'quake'] as const
const LAYOUT = ['mirror', 'detour', 'keyboard', 'scramble'] as const
const TYPING = ['yoink', 'timer', 'ink', 'blackout', 'echo', 'autocorrect', 'blind', 'tiny'] as const
const RARE = ['wingdings'] as const
export const REGULAR_PRANKS = [...BOARD, ...LAYOUT, ...TYPING] as const
export const PRANKS = [...REGULAR_PRANKS, ...RARE] as const
export const BLUFFS = ['win', 'loss', 'wipe', 'double', 'quit', 'ban', 'spoiler'] as const
export type Prank = (typeof PRANKS)[number]
export type Bluff = (typeof BLUFFS)[number]
const FAMILIES: readonly (readonly Prank[])[] = [BOARD, LAYOUT, TYPING]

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

/** A repeatable shuffle for comic timing only. Never seed it with the answer. */
function hash(text: string) {
  let n = 2166136261
  for (const ch of text) n = Math.imul(n ^ ch.charCodeAt(0), 16777619)
  return n >>> 0
}

function shuffle<T>(list: readonly T[], key: string) {
  const shuffled = [...list]
  let seed = hash(key)
  for (let i = list.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = Math.floor((seed / 4294967296) * (i + 1))
    const item = shuffled[i]
    shuffled[i] = shuffled[j]
    shuffled[j] = item
  }
  return shuffled
}

/** Use the whole pool over a block of days. Reserve the last day first so the
 * following pack can avoid it without reconstructing every past puzzle. */
function rotation<T>(pool: readonly T[], day: number, key: string, days = 4) {
  const block = Math.floor(day / days)
  const slot = day - block * days
  const size = Math.floor(pool.length / days)
  const pack = (index: number) => shuffle(pool, key + index)
  const current = pack(block)
  if (slot === days - 1) return current.slice(0, size)
  const yesterday = new Set(pack(block - 1).slice(0, size))
  const rest = current.slice(size)
  const first = rest.filter((item) => !yesterday.has(item)).slice(0, size)
  if (slot === 0) return first
  const leftover = rest.filter((item) => !first.includes(item))
  return leftover.slice((slot - 1) * size, slot * size)
}

/** Deal 2 bluffs per day across the 7-bluff pool with zero back-to-back repeats and full 4-day coverage. */
function bluffRotation(day: number, key: string): [Bluff, Bluff] {
  const block = Math.floor(day / 4)
  const slot = day - block * 4
  const pack = (index: number) => shuffle(BLUFFS, key + index)
  const current = pack(block)
  if (slot === 3) return [current[0], current[1]]
  const yesterday = new Set(pack(block - 1).slice(0, 2))
  const rest = current.slice(2) // 5 bluffs
  const s0 = rest.filter((item) => !yesterday.has(item)).slice(0, 2)
  if (slot === 0) return [s0[0], s0[1]]
  const leftover = rest.filter((item) => !s0.includes(item)) // 3 bluffs
  if (slot === 1) return [leftover[0], leftover[1]]
  return [leftover[2], s0[0]]
}

type Puzzle = Pick<View, 'day' | 'daily' | 'id'>
const trickIndex = ({ day, daily, id }: Puzzle) => daily ? wordNumber(day) - 1 : hash(id)

function regularDraw(index: number, key: string): Prank[] {
  return [
    ...rotation(BOARD, index, key + ':board:'),
    ...rotation(LAYOUT, index, key + ':layout:'),
    ...rotation(TYPING, index, key + ':pranks:'),
  ]
}

function extraPrank(index: number, key: string, draw: Prank[]): Prank {
  // Reserve one slot per ten games for symbols. Skipping slot zero keeps
  // adjacent blocks from putting them on consecutive days.
  const block = Math.floor(index / 10)
  if (index - block * 10 === 1 + hash(key + ':rare:' + block) % 9) return 'wingdings'

  // Adjacent extras come from different families. Even after excluding
  // three days of regular draws, each family has at least a quarter left.
  const [family] = rotation(FAMILIES, index, key + ':extra:', FAMILIES.length)
  const used = new Set([...regularDraw(index - 1, key), ...draw, ...regularDraw(index + 1, key)])
  return shuffle(family.filter(prank => !used.has(prank)), key + ':pick:' + index)[0]
}

// Gravity and detour need empty rows. Keep the timer and autocorrect clear
// of the last-guess questions and fake progress bar.
const BEFORE_FINAL = new Set<Prank>(['gravity', 'detour', 'timer', 'autocorrect'])

/** Keys are one-based guess numbers. The first guess is always safe.
 * A practice game has a fresh ID, so reloading keeps its draw too. */
export function dealTricks(puzzle: Puzzle) {
  const index = trickIndex(puzzle)
  const key = puzzle.daily ? 'daily' : puzzle.id
  const draw = regularDraw(index, key)
  const hand = shuffle([...draw, extraPrank(index, key, draw)], key + ':order:' + index)
  const [opening] = rotation(FAMILIES, index, key + ':opening:', FAMILIES.length)
  const starters = hand.filter(prank => opening.includes(prank))
  // Five distinct tricks leave at least one legal finale. If only one
  // qualifies, the other four include a starter from every family.
  const last = hand.find(prank => !BEFORE_FINAL.has(prank) && (starters.length > 1 || prank !== starters[0]))!
  const first = starters.find(prank => prank !== last)!
  const middle = hand.filter(prank => prank !== first && prank !== last)
  if (middle[2] === 'detour') middle.unshift(middle.pop()!)
  const pranks: Partial<Record<number, Prank>> = { 2: first, 3: middle[0], 4: middle[1], 5: middle[2], 6: last }

  const bluffs: Partial<Record<number, Bluff>> = {}
  const turns = [3, 4, 5]
  const [quiet] = rotation(turns, index, key + ':quiet:', turns.length)
  const misses = turns.filter(turn => turn !== quiet)
  bluffRotation(index, key + ':bluffs:').forEach((bluff, i) => { bluffs[misses[i]] = bluff })
  return { pranks, bluffs, index }
}

/** A bluff lasts only while its beat is on screen. It cannot change a saved row or score. */
export type Beat = Line & {
  marks: Mark[]
  stamp: string
  rage: number
  effect?: 'win' | 'loss' | 'wipe' | 'double' | 'quit' | 'ban' | 'spoiler'
}
type Opening = Line & { stamp: string; effect?: Beat['effect']; marks?: Mark[]; rage?: number }

export function beatsAfter(view: View, bluff?: Bluff): Beat[] {
  const { marks } = view.rows.at(-1)!
  const rage = rageOf(view)
  const left = 6 - view.rows.length
  const honest = eventOn(view.day)?.lies?.every((count) => count === 0)
  if (view.status === 'won') {
    const ending = Math.abs(trickIndex(view)) % 3
    if (ending === 1) return [{ marks, says: 'fine. you win. don’t tell anyone.', stamp: 'GOT IT', rage: 0, look: 'happy' }]
    if (ending === 2 || honest) return [{ marks, says: 'i demand a recount.', stamp: 'RECOUNT', rage: 5 }]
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
          says: 'that’s game. out of tries.',
          means: 'Round over. Come back tomorrow.',
          stamp: '',
          effect: 'loss',
          rage: 6,
          look: 'smug',
        },
        'SIKE!',
        'haha you should’ve seen your face.',
        `You didn't lose. You still have ${guesses(left)} left.`,
      )
    case 'wipe':
      return fake(
        {
          says: 'oops. deleted your whole game. start over.',
          means: 'Board cleared. Guess 1 of 6.',
          stamp: '',
          effect: 'wipe',
          rage: 0,
        },
        'SIKE!',
        'found it. under my coffee mug.',
        "Your guesses are fine. Norm just hid the board to mess with you.",
      )
    case 'double':
      return fake(
        {
          says: 'heard you hit enter twice. that’s two guesses.',
          means: 'Counted twice. Two guesses spent.',
          stamp: '',
          effect: 'double',
          look: 'smug',
        },
        'JUST ONE',
        'must’ve been an echo. quit mashing enter.',
        `That only counted once. You still have ${guesses(left)} left.`,
      )
    case 'quit':
      return fake(
        {
          says: 'yeah i’m done. find another host.',
          means: 'Norm walked out.',
          stamp: '',
          effect: 'quit',
          rage: 6,
        },
        'I’M BACK',
        'forgot my tie. where were we?',
        'Norm pretended to walk out. Your game never stopped.',
      )
    case 'ban':
      return fake(
        {
          says: 'i’m suspending that guess.',
          means: 'Norm stamps your guess “SUSPENDED”.',
          stamp: '',
          effect: 'ban',
          rage: 6,
          look: 'smug',
        },
        'OVERRULED',
        'fine. the stamp’s out of ink.',
        "Your guess counts. Norm put the stamp away.",
      )
    case 'spoiler':
      return fake(
        {
          says: 'ugh whatever, the word is PIZZA. happy now?',
          means: 'Word leaked. Closing round.',
          stamp: '',
          effect: 'spoiler',
          rage: 6,
        },
        'LIED!',
        'sorry, that was my lunch order.',
        "It's definitely not PIZZA. Keep guessing.",
      )
  }
  return [{ marks, says: roast(view.rows, view.id), means: "That's not the word.", stamp: stampFor(view.rows), rage }]
}
