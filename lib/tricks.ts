import { guesses, normSays, rageOf, roast, stampFor, type Line } from './copy.ts'
import { wordNumber } from './days.ts'
import { eventOn } from './events.ts'
import type { Mark, View } from './types.ts'

const BOARD = ['flip', 'gravity', 'spinner'] as const
const LAYOUT = ['mirror', 'detour', 'keyboard'] as const
const TYPING = ['yoink', 'timer', 'ink', 'blackout', 'echo', 'autocorrect'] as const
const RARE = ['wingdings'] as const
export const REGULAR_PRANKS = [...BOARD, ...LAYOUT, ...TYPING] as const
export const PRANKS = [...REGULAR_PRANKS, ...RARE] as const
export const BLUFFS = ['win', 'loss', 'wipe', 'tax', 'double', 'quit'] as const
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

/** Use the whole pool over three days. Reserve the last day first so the
 * following pack can avoid it without reconstructing every past puzzle. */
function rotation<T>(pool: readonly T[], day: number, key: string) {
  const block = Math.floor(day / 3)
  const slot = day - block * 3
  const size = Math.floor(pool.length / 3)
  const pack = (index: number) => shuffle(pool, key + index)
  const current = pack(block)
  if (slot === 2) return current.slice(0, size)
  const yesterday = new Set(pack(block - 1).slice(0, size))
  const rest = current.slice(size)
  const first = rest.filter((item) => !yesterday.has(item)).slice(0, size)
  return slot === 0 ? first : rest.filter((item) => !first.includes(item))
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
  const finalePool: Prank[] = ['ink', 'blackout', 'flip', 'mirror', 'spinner', 'echo']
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
  effect?: 'wipe' | 'tax' | 'double' | 'quit'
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
      return fake({ marks: honest ? marks : Array(5).fill('hit'), says: 'you got it!', stamp: 'YOU WIN', rage: 0, look: 'happy' },
        'FAKE', honest ? 'i said it. the tiles didn’t.' : 'those greens were on loan.', "You didn't win. He was messing with you.")
    case 'loss':
      return fake({ says: 'game over you lost. go home', stamp: 'YOU LOSE', rage: 6 },
        'KIDDING', 'you should see your face.', `You didn't lose. You still have ${guesses(left)} left.`)
    case 'wipe':
      return fake({ says: 'oh no i deleted your whole game', stamp: 'DELETED', effect: 'wipe', look: 'smug' },
        'FOUND', 'found them under my tie.', "He hid your guesses for a second. They're all back.")
    case 'tax':
      return fake({ says: 'i’m keeping your points. rent’s due.', stamp: 'TAXED', effect: 'tax', look: 'smug' },
        'REFUND', 'fine. keep the change.', 'Your points are safe. Norm only hid the score.')
    case 'double':
      return fake({ says: 'i heard you press enter twice.', stamp: '×2', effect: 'double' },
        'JUST ONE', 'must’ve been an echo.', `That counted once. You have ${guesses(left)} left.`)
    case 'quit':
      return fake({ says: 'that’s it. find another guy.', stamp: 'I QUIT', effect: 'quit', rage: 6 },
        'I’M BACK', 'forgot my tie.', 'Norm quit for a second. Your game kept going.')
  }
  return [{ marks, says: roast(view.rows, view.id), means: "That's not the word.", stamp: stampFor(view.rows), rage }]
}
