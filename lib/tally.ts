import { addDays } from './days.ts'
import type { View } from './types.ts'

/** Kept in this browser only. The streak, played and won only count the daily word. */
export type Tally = {
  total: number
  played: number
  won: number
  streak: number
  best: number
  /** The last daily word this browser finished. */
  lastDay: string
  lastWon: boolean
}

const KEY = 'angry-words'
const EMPTY: Tally = { total: 0, played: 0, won: 0, streak: 0, best: 0, lastDay: '', lastWon: false }

export function readTally(): Tally {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return EMPTY
  }
}

export function saveTally(tally: Tally) {
  try {
    localStorage.setItem(KEY, JSON.stringify(tally))
  } catch {
    // Keep results playable even if this browser cannot save a streak.
  }
}

/** Counts a finished game. Practice words only add points, and a daily word only counts once. */
export function addGame(tally: Tally, view: View, points: number): Tally {
  const total = tally.total + points
  if (!view.daily || tally.lastDay === view.day) return { ...tally, total }
  const won = view.status === 'won'
  const keptGoing = tally.lastWon && tally.lastDay === addDays(view.day, -1)
  const streak = won ? (keptGoing ? tally.streak + 1 : 1) : 0
  return {
    total,
    played: tally.played + 1,
    won: tally.won + Number(won),
    streak,
    best: Math.max(tally.best, streak),
    lastDay: view.day,
    lastWon: won,
  }
}

/** A streak is gone once a day gets skipped, even before the next game is finished. */
export const streakOn = (tally: Tally, day: string) =>
  tally.lastDay === day || tally.lastDay === addDays(day, -1) ? tally.streak : 0
