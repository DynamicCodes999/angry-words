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
export const BLUFFS = ['win', 'loss', 'wipe', 'tax', 'double', 'quit', 'ban', 'spoiler'] as const
export type Prank = (typeof PRANKS)[number]
export type Bluff = (typeof BLUFFS)[number]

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

/** Use the whole pool over four days. Reserve the last day first so the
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

type Puzzle = Pick<View, 'day' | 'daily' | 'id'>
const trickIndex = ({ day, daily, id }: Puzzle) => daily ? wordNumber(day) - 1 : hash(id)

/** Keys are one-based guess numbers. The first guess is always safe.
 * A practice game has a fresh ID, so reloading keeps its draw too. */
export function dealTricks(puzzle: Puzzle) {
  const index = trickIndex(puzzle)
  const key = puzzle.daily ? 'daily' : puzzle.id
  // A big board trick before anyone can block it, then a layout change
  // while there are still spare rows for the typing line to hop between.
  const [layoutTurn, typingTurn] = shuffle([3, 4], key + ':typing:' + index)
  const [typing, fifth] = rotation(TYPING, index, key + ':pranks:')
  // Keep the unreadable font rare: once per 10 puzzles, never back-to-back.
  const rareBlock = Math.floor(index / 10)
  const rareSlot = 1 + (hash(key + ':rare:' + rareBlock) % 9)
  const rareHit = ((index % 10) + 10) % 10 === rareSlot
  const core: Partial<Record<number, Prank>> = {
    2: rotation(BOARD, index, key + ':board:')[0],
    [layoutTurn]: rotation(LAYOUT, index, key + ':layout:')[0],
    [typingTurn]: rareHit ? 'wingdings' : typing,
    5: fifth,
  }
  // On the final guess (guess 6), Norm is fuming and unleashes one last nasty trick
  // (favoring ink spills whenever ink was not already used earlier in this puzzle).
  const used = new Set(Object.values(core))
  const finalePool: Prank[] = ['ink', 'blackout', 'flip', 'mirror', 'spinner', 'echo', 'quake', 'blind', 'tiny', 'scramble']
  const finale = !used.has('ink')
    ? 'ink'
    : shuffle(finalePool.filter(p => !used.has(p)), key + ':finale:' + index)[0] ?? 'blackout'
  const pranks: Partial<Record<number, Prank>> = { ...core, 6: finale }
  const bluffs: Partial<Record<number, Bluff>> = {}
  const misses = shuffle([3, 4, 5], key + ':miss:' + index)
  rotation(BLUFFS, index, key + ':bluffs:').forEach((bluff, i) => { bluffs[misses[i]] = bluff })
  return { pranks, bluffs, index }
}

/** A bluff lasts only while its beat is on screen. It cannot change a saved row or score. */
export type Beat = Line & {
  marks: Mark[]
  stamp: string
  rage: number
  effect?: 'win' | 'loss' | 'wipe' | 'tax' | 'double' | 'quit' | 'ban' | 'spoiler'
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
        honest ? 'i said it. the tiles didn’t, nerd.' : 'SIKE!! those greens were on loan, punk.',
        "You didn't win. Norm faked the victory screen.",
      )
    case 'loss':
      return fake(
        {
          says: 'game over. out of guesses.',
          means: 'Round ended. Better luck tomorrow.',
          stamp: '',
          effect: 'loss',
          rage: 6,
          look: 'smug',
        },
        'SIKE!',
        'haha you should’ve seen your face, nerd.',
        `You didn't lose. You still have ${guesses(left)} left.`,
      )
    case 'wipe':
      return fake(
        {
          says: 'oops. deleted your whole game. start over.',
          means: 'Session reset. Guess 1 of 6.',
          stamp: '',
          effect: 'wipe',
          rage: 0,
        },
        'SIKE!',
        'SIKE!! haha bro you really thought i wiped your board.',
        "Your guesses weren't deleted. Norm just reset the screen to mess with you.",
      )
    case 'tax':
      return fake(
        {
          says: 'i’m garnishing your heat. rent’s due.',
          means: 'Balance deducted: -100% Heat.',
          stamp: '',
          effect: 'tax',
          look: 'smug',
        },
        'REFUND',
        'fine. keep the change, punk.',
        'Your points are safe. Norm only faked the deduction.',
      )
    case 'double':
      return fake(
        {
          says: 'heard you press enter twice. that’s two guesses.',
          means: 'Duplicate entry recorded (-2 guesses).',
          stamp: '',
          effect: 'double',
          look: 'smug',
        },
        'JUST ONE',
        'must’ve been an echo. stop mashing enter.',
        `That only counted once. You still have ${guesses(left)} left.`,
      )
    case 'quit':
      return fake(
        {
          says: 'nah i’m done. find another host.',
          means: 'Norm left the game.',
          stamp: '',
          effect: 'quit',
          rage: 6,
        },
        'I’M BACK',
        'SIKE! forgot my tie. plus ur still buns.',
        'Norm pretended to quit. Your game never stopped.',
      )
    case 'ban':
      return fake(
        {
          says: 'that guess was so buns i banned your account.',
          means: 'Error 403: Account permanently suspended.',
          stamp: '',
          effect: 'ban',
          rage: 6,
          look: 'smug',
        },
        'JK!',
        'jk. who else am i gonna roast, nerd?',
        "You're not banned. Norm just popped up a fake ban notice.",
      )
    case 'spoiler':
      return fake(
        {
          says: 'ugh whatever, the word is PIZZA. happy now?',
          means: 'Answer spoiled. Round voided.',
          stamp: '',
          effect: 'spoiler',
          rage: 6,
        },
        'LIED!',
        'haha bro that’s not even the word. ur gullible.',
        "It's definitely not PIZZA. Keep guessing.",
      )
  }
  return [{ marks, says: roast(view.rows, view.id), means: "That's not the word.", stamp: stampFor(view.rows), rage }]
}
