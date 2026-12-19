import 'server-only'
import { randomInt, randomUUID } from 'node:crypto'
import { judgeCall } from './calls.ts'
import { today } from './days.ts'
import { DICTIONARY } from './dictionary.ts'
import { eventOn, WORD_VALUE } from './events.ts'
import { guessSuggestion } from './guessSuggestion.ts'
import { rarityOf } from './rarity.ts'
import { roll } from './secret.ts'
import type { Lie, Mark, Move, Row, ScoreLine, View } from './types.ts'
import { ANGRY_WORDS, ANSWERS, CLUES, dailyAnswer } from './words.ts'

export const TRIES = 6

const MARKS: Mark[] = ['hit', 'near', 'miss']
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'

/** How many tiles lie in each new row, unless the day's event says otherwise. The first row is honest so there is something to trust. */
const LIES_PER_ROW = [0, 1, 1, 1, 1, 0]

export type Game = {
  id: string
  day: string
  daily: boolean
  answer: string
  guesses: string[]
  hinted: boolean
  /** Daily only. Number of bluff rows correctly called before the reveal. */
  caught?: number
  /** Row indices exposed early by a Daily Truth Lens power-up. */
  exposed?: number[]
  /** Row indices kept 100% honest by a Truth Serum power-up. */
  honestRows?: number[]
  /** Remaining lie-free guesses granted by Truth Serum. */
  honestLeft?: number
  /** True when the player's 50% Rage Quit actually worked and forfeited the round. */
  forfeited?: boolean
  /** Per-player secret letter on Wild Wednesday. Stays gray on every non-winning guess. */
  wild?: string
}

/** A move the rules do not allow. The message is shown to the player. */
export class Nope extends Error {}

export class OffTheme extends Nope {
  readonly suggestion: string

  constructor(word: string, used: readonly string[]) {
    super('Daily needs anger or conflict.')
    this.suggestion = guessSuggestion(word, used)
  }
}

function pickWild(day: string) {
  return eventOn(day)?.wild ? ALPHABET[randomInt(ALPHABET.length)] : undefined
}

export function wildOf(game: Pick<Game, 'id' | 'day' | 'wild'>): string | undefined {
  if (!eventOn(game.day)?.wild) return undefined
  if (game.wild && /^[a-z]$/.test(game.wild)) return game.wild
  return ALPHABET[roll(game.id, 'wild') % ALPHABET.length]
}

export function dealDaily(day = today()): Game {
  const wild = pickWild(day)
  return { id: day, day, daily: true, answer: dailyAnswer(day), guesses: [], hinted: false, ...(wild && { wild }) }
}

function dealRandom(): Game {
  const day = today()
  const wild = pickWild(day)
  return { id: randomUUID(), day, daily: false, answer: ANSWERS[randomInt(ANSWERS.length)], guesses: [], hinted: false, ...(wild && { wild }) }
}

export function applyMove(game: Game, move: Move): Game {
  const playing = statusOf(game) === 'playing'
  if (move.type === 'new') {
    if (playing) throw new Nope('nah finish this one first')
    return dealRandom()
  }
  if (!playing) throw new Nope("this round is over.")
  if (move.type === 'hint') return { ...game, hinted: true }
  if (move.type === 'truth') {
    const row = game.guesses.length - 1
    if (row < 0) throw new Nope('Guess a word first.')
    const perRow = eventOn(game.day)?.lies ?? LIES_PER_ROW
    if (!perRow[row] || game.honestRows?.includes(row) || game.exposed?.includes(row)) throw new Nope('Nothing to expose on that row.')
    return { ...game, exposed: [...(game.exposed ?? []), row] }
  }
  if (move.type === 'serum') {
    const last = game.guesses.length - 1
    const exposed = last >= 0 && !game.exposed?.includes(last) ? [...(game.exposed ?? []), last] : game.exposed
    return { ...game, ...(exposed ? { exposed } : {}), honestLeft: (game.honestLeft ?? 0) + 2 }
  }
  if (move.type === 'forfeit') {
    return { ...game, forfeited: true }
  }
  if (!DICTIONARY.has(move.word)) throw new Nope("that's not a word. try another.")
  if (game.daily && !ANGRY_WORDS.has(move.word)) {
    throw new OffTheme(move.word, game.guesses)
  }
  if (game.guesses.includes(move.word)) throw new Nope('you already tried that one.')
  const nextIndex = game.guesses.length
  const useHonest = (game.honestLeft ?? 0) > 0
  return {
    ...game,
    guesses: [...game.guesses, move.word],
    ...(useHonest ? {
      honestLeft: (game.honestLeft ?? 0) - 1,
      honestRows: [...(game.honestRows ?? []), nextIndex],
    } : {}),
  }
}

/** Only the move that reveals a hidden row can earn credit for it. A stale tab
 * may be calling a different word on the same row. Never accept a client score. */
export function caughtBluff(before: View, after: View, move: Move): boolean {
  const call = move.call
  if (!before.daily || !call || (move.type !== 'guess' && move.type !== 'truth' && move.type !== 'serum')) return false
  const row = before.rows.at(-1)
  if (!row?.hiddenLies || call.row !== before.rows.length - 1 || call.word !== row.word) return false
  const revealed = after.rows[call.row]
  return revealed?.word === row.word && judgeCall(revealed, call.at) === 'caught'
}

function maskWild(word: string, marks: Mark[], wild?: string): Mark[] {
  return wild ? marks.map((m, i) => (word[i] === wild ? 'miss' : m)) : marks
}

export function toView(game: Game): View {
  const status = statusOf(game)
  const wild = wildOf(game)
  const truths = game.guesses.map((word) => {
    const base = mark(word, game.answer)
    return word === game.answer ? base : maskWild(word, base, wild)
  })
  return {
    id: game.id,
    day: game.day,
    daily: game.daily,
    status,
    rows: game.guesses.map((_, row) => rowOf(game, row, truths, wild)),
    score: scoreFor(game),
    clue: game.hinted || status !== 'playing' ? CLUES[game.answer] : null,
    answer: status === 'playing' ? null : game.answer,
    ...(status !== 'playing' && wild ? { wild } : {}),
    ...(status === 'playing' && (game.honestLeft ?? 0) > 0 ? { honestLeft: game.honestLeft } : {}),
  }
}

function statusOf({ guesses, answer, forfeited }: Game): View['status'] {
  if (guesses.at(-1) === answer) return 'won'
  if (forfeited) return 'lost'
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

function rowOf(game: Game, row: number, truths?: readonly Mark[][], wild?: string): Row {
  const perRow = eventOn(game.day)?.lies ?? LIES_PER_ROW
  const lieCount = game.honestRows?.includes(row) ? 0 : perRow[row]
  const lying = statusOf(game) === 'playing' && row === game.guesses.length - 1 && !game.exposed?.includes(row)
  const marked = markRow(game, row, lieCount, lying, truths, wild)
  marked.rarity = rarityOf(marked.word)
  return marked
}

/** Guesses to mark, and the seed for picking which tiles lie. */
type Marking = Pick<Game, 'id' | 'answer' | 'guesses'>

/** Only the newest row lies. Once there is another guess, it shows the truth and what it lied about. */
export function markRow(game: Marking, row: number, lieCount: number, lying: boolean, truths?: readonly Mark[][], wild?: string): Row {
  const word = game.guesses[row]
  const raw = mark(word, game.answer)
  const truth = truths?.[row] ?? (word === game.answer ? raw : maskWild(word, raw, wild))
  const lies = lieCount <= 0 || word === game.answer ? [] : liesFor(game, row, truth, truths, wild).slice(0, lieCount)
  return {
    word,
    angry: ANGRY_WORDS.has(word),
    marks: lying ? truth.map((real, i) => lies.find(({ at }) => at === i)?.showed ?? real) : truth,
    hiddenLies: lying ? lies.length : 0,
    lies: lying ? [] : lies,
  }
}

/** One possible lie per tile, with the most believable first. Never lie on the wild letter. */
function liesFor(game: Marking, row: number, truth: readonly Mark[], truths?: readonly Mark[][], wild?: string): Lie[] {
  const word = game.guesses[row]
  const candidates = truth.flatMap((real, at) =>
    word[at] === wild ? [] : MARKS.filter((m) => m !== real).map((showed) => {
      const lie = { at, showed }
      return { lie, obvious: Number(isObvious(game, row, lie, truths)), rank: roll(game.id, row, at, showed) }
    }))
  candidates.sort((a, b) => a.obvious - b.obvious || a.rank - b.rank)
  const used = new Set<number>()
  const picked: Lie[] = []
  for (const { lie } of candidates) {
    if (used.has(lie.at)) continue
    used.add(lie.at)
    picked.push(lie)
  }
  return picked
}

/** Would someone who remembers the earlier rows spot this lie right away? */
function isObvious(game: Marking, row: number, { at, showed }: Lie, truths?: readonly Mark[][]) {
  const letter = game.guesses[row][at]
  for (let i = 0; i < row; i++) {
    const word = game.guesses[i]
    const truth = truths?.[i] ?? mark(word, game.answer)
    if (word[at] === letter) return true
    if (showed === 'hit' && truth[at] === 'hit') return true
    let hasKnown = false
    let allMiss = true
    for (let j = 0; j < word.length; j++) {
      if (word[j] !== letter) continue
      hasKnown = true
      if (truth[j] !== 'miss') allMiss = false
    }
    if (showed === 'miss' ? (hasKnown && !allMiss) : (hasKnown && allMiss)) return true
  }
  return false
}

function scoreFor(game: Game): ScoreLine[] {
  const { guesses, hinted } = game
  const won = statusOf(game) === 'won'
  const event = eventOn(game.day)
  const angry = guesses.filter((word) => ANGRY_WORDS.has(word)).length
  const lines: ScoreLine[] = []
  if (won) lines.push({ label: `Solved in ${guesses.length}`, points: 100 * (TRIES + 1 - guesses.length) })
  if (angry) lines.push({ label: `Angry words guessed: ${angry}`, points: WORD_VALUE * angry })
  if (won && hinted) lines.push({ label: 'Used a hint', points: -WORD_VALUE })
  if (won && event?.winBonus) lines.push({ label: `Beat ${event.name}`, points: event.winBonus })
  const subtotal = lines.reduce((sum, line) => sum + line.points, 0)
  if (event?.double && subtotal > 0) lines.push({ label: event.name, points: subtotal })
  return lines
}
