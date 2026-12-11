import { guesses, normSays, rageOf, roast, stampFor, type Line } from './copy.ts'
import type { Mark, View } from './types.ts'

/** Pranks happen while a guess is being typed, and only last until it is guessed. */
const PRANKS = ['autocorrect', 'yoink', 'keyboard', 'flip', 'timer'] as const
/** Bluffs happen right after a wrong guess, and Norm comes clean two seconds later. */
const BLUFFS = ['win', 'loss', 'wipe'] as const

export type Prank = (typeof PRANKS)[number]
export type Bluff = (typeof BLUFFS)[number]

/** Shuffled for every game: a prank on guesses 2 to 5, and a bluff after misses 3 to 5. */
export const dealTricks = () => ({ pranks: shuffle(PRANKS), bluffs: shuffle(BLUFFS) })

const shuffle = <T>(list: readonly T[]) =>
  list
    .map((item) => ({ item, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item)

/** One moment after a guess: what the newest row shows and what Norm does about it. */
export type Beat = Line & { marks: Mark[]; stamp: string; rage: number; wiped?: boolean }

/** Everything that happens after a guess, in order. The last word always goes to `normSays`. */
export function beatsAfter(view: View, bluff?: Bluff): Beat[] {
  const { marks } = view.rows.at(-1)!
  const rage = rageOf(view)
  const left = 6 - view.rows.length

  if (view.status === 'won') return [{ marks: all('miss'), says: "nah that's wrong you buggin", stamp: 'WRONG', rage: 6 }]
  if (view.status === 'lost') return [{ ...normSays(view), marks, stamp: 'HUGE L', rage }]

  switch (bluff) {
    case 'win':
      return [
        { marks: all('hit'), says: 'YOOO YOU GOT IT', stamp: 'YOU WIN', rage: 0, look: 'happy' },
        { marks, says: 'nah jk LMAOOO you really thought', means: "You didn't win. He was messing with you.", stamp: 'SIKE', rage, look: 'laughing' },
      ]
    case 'loss':
      return [
        { marks, says: 'game over you lost. go home', stamp: 'YOU LOSE', rage: 6 },
        { marks, says: 'nah jk you should see your face', means: `You didn't lose. You still have ${guesses(left)} left.`, stamp: 'JK', rage, look: 'laughing' },
      ]
    case 'wipe':
      return [
        { marks, says: 'oh no i deleted your whole game', stamp: 'DELETED', rage, wiped: true, look: 'smug' },
        { marks, says: 'jk i got it right here', means: "He hid your guesses for a second. They're all back.", stamp: 'JK', rage, look: 'laughing' },
      ]
  }
  return [{ marks, says: roast(view.rows), means: "That's not the word.", stamp: stampFor(view.rows), rage }]
}

const all = (mark: Mark): Mark[] => Array(5).fill(mark)
