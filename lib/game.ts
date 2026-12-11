import 'server-only'
import { randomInt, randomUUID } from 'node:crypto'
import { today } from './days.ts'
import { DICTIONARY } from './dictionary.ts'
import { eventOn } from './events.ts'
import { roll } from './secret.ts'
import type { Lie, Mark, Move, Row, ScoreLine, View } from './types.ts'
import { ANGRY_WORDS, CLUES } from './words.ts'

export const TRIES = 6

const MARKS: Mark[] = ['hit', 'near', 'miss']

/** How many tiles lie in each new row, unless the day's event says otherwise. The first row is honest so there is something to trust. */
const LIES_PER_ROW = [0, 1, 1, 1, 1, 0]

export type Game = {
  id: string
  day: string
  daily: boolean
  answer: string
  guesses: string[]
  hinted: boolean
}

/** A move the rules do not allow. The message is shown to the player. */
export class Nope extends Error {}

export function dealDaily(day = today()): Game {
  // Ordered by the secret, so this file does not give away tomorrow's word.
  const words = Object.keys(CLUES).sort((a, b) => roll('order', a) - roll('order', b))
  const dayNumber = Date.parse(day) / 86_400_000
  return { id: day, day, daily: true, answer: words[dayNumber % words.length], guesses: [], hinted: false }
}

function dealRandom(): Game {
  const words = Object.keys(CLUES)
  return { id: randomUUID(), day: today(), daily: false, answer: words[randomInt(words.length)], guesses: [], hinted: false }
}

export function applyMove(game: Game, move: Move): Game {
  const playing = statusOf(game) === 'playing'
  if (move.type === 'new') {
    if (playing) throw new Nope('nah finish this one first')
    return dealRandom()
  }
  if (!playing) throw new Nope("it's over bro")
  if (move.type === 'hint') return { ...game, hinted: true }
  if (!DICTIONARY.has(move.word)) throw new Nope("that's not a word, you buggin")
  if (game.guesses.includes(move.word)) throw new Nope('you already tried that lol')
  return { ...game, guesses: [...game.guesses, move.word] }
}

export function toView(game: Game): View {
  const status = statusOf(game)
  return {
    day: game.day,
    daily: game.daily,
    status,
    rows: game.guesses.map((_, row) => rowOf(game, row)),
    score: scoreFor(game),
    clue: game.hinted || status !== 'playing' ? CLUES[game.answer] : null,
    answer: status === 'playing' ? null : game.answer,
  }
}

function statusOf({ guesses, answer }: Game): View['status'] {
  if (guesses.at(-1) === answer) return 'won'
  return guesses.length >= TRIES ? 'lost' : 'playing'
}

/** Standard Wordle marking: each letter of the answer can only be claimed once. */
export function mark(guess: string, answer: string): Mark[] {
  const unclaimed = [...answer].filter((letter, i) => letter !== guess[i])
  return [...guess].map((letter, i) => {
    if (letter === answer[i]) return 'hit'
    const claim = unclaimed.indexOf(letter)
    if (claim < 0) return 'miss'
    unclaimed.splice(claim, 1)
    return 'near'
  })
}

/** Only the newest row lies. Once there is another guess, it shows the truth and what it lied about. */
function rowOf(game: Game, row: number): Row {
  const word = game.guesses[row]
  const truth = mark(word, game.answer)
  const perRow = eventOn(game.day)?.lies ?? LIES_PER_ROW
  const lies = word === game.answer ? [] : liesFor(game, row).slice(0, perRow[row])
  const lying = statusOf(game) === 'playing' && row === game.guesses.length - 1
  return {
    word,
    angry: ANGRY_WORDS.has(word),
    marks: lying ? truth.map((real, i) => lies.find(({ at }) => at === i)?.showed ?? real) : truth,
    hiddenLies: lying ? lies.length : 0,
    lies: lying ? [] : lies,
  }
}

/** One possible lie per tile, with the most believable first. */
function liesFor(game: Game, row: number): Lie[] {
  const truth = mark(game.guesses[row], game.answer)
  return truth
    .flatMap((real, at) => MARKS.filter((m) => m !== real).map((showed) => ({ at, showed })))
    .sort((a, b) => Number(isObvious(game, row, a)) - Number(isObvious(game, row, b)) || rank(a) - rank(b))
    .filter((lie, i, all) => all.findIndex((other) => other.at === lie.at) === i)

  function rank({ at, showed }: Lie) {
    return roll(game.id, row, at, showed)
  }
}

/** Would someone who remembers the earlier rows spot this lie right away? */
function isObvious(game: Game, row: number, { at, showed }: Lie) {
  const letter = game.guesses[row][at]
  return game.guesses.slice(0, row).some((word) => {
    const truth = mark(word, game.answer)
    if (word[at] === letter) return true
    if (showed === 'hit' && truth[at] === 'hit') return true
    const known = truth.filter((_, i) => word[i] === letter)
    return showed === 'miss' ? known.some((m) => m !== 'miss') : known.length > 0 && known.every((m) => m === 'miss')
  })
}

function scoreFor(game: Game): ScoreLine[] {
  const { guesses, hinted } = game
  const won = statusOf(game) === 'won'
  const event = eventOn(game.day)
  const angry = guesses.filter((word) => ANGRY_WORDS.has(word)).length
  const lines: ScoreLine[] = []
  if (won) lines.push({ label: `Solved in ${guesses.length}`, points: 100 * (TRIES + 1 - guesses.length) })
  if (angry) lines.push({ label: `Angry words guessed: ${angry}`, points: 50 * angry })
  if (won && hinted) lines.push({ label: 'Used a hint', points: -50 })
  if (won && event?.winBonus) lines.push({ label: `Beat ${event.name}`, points: event.winBonus })
  const subtotal = lines.reduce((sum, line) => sum + line.points, 0)
  if (event?.double && subtotal > 0) lines.push({ label: event.name, points: subtotal })
  return lines
}
