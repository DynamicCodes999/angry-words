import { judgeCall, type Calls } from './calls.ts'
import { eventOn } from './events.ts'
import type { Row, View } from './types.ts'

export type DailyChallenge = {
  id: 'catch-lie' | 'sniper' | 'angry-4' | 'one-vowel' | 'double-letter' | 'rare-word' | 'hot-opener' | 'clean-sweep'
  title: string
  goal: string
  reward: number
}

export type EvaluatedChallenge = DailyChallenge & { done: boolean }

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u'])

function dayHash(day: string) {
  let n = 2166136261
  for (const ch of day) n = Math.imul(n ^ ch.charCodeAt(0), 16777619)
  return n >>> 0
}

function vowelCount(word: string) {
  let count = 0
  for (const ch of word.toLowerCase()) if (VOWELS.has(ch)) count++
  return count
}

function hasDoubleLetter(word: string) {
  const seen = new Set<string>()
  for (const ch of word.toLowerCase()) {
    if (seen.has(ch)) return true
    seen.add(ch)
  }
  return false
}

function reusedConfirmedGray(rows: readonly Row[]) {
  const confirmed = new Set<string>()
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    for (const ch of row.word) {
      if (confirmed.has(ch)) return true
    }
    // Only trust rows whose lies have already been exposed (or had 0 lies).
    if (row.hiddenLies === 0) {
      for (let j = 0; j < row.word.length; j++) {
        const ch = row.word[j]
        const anyHit = row.marks.some((m, idx) => row.word[idx] === ch && m !== 'miss')
        if (row.marks[j] === 'miss' && !anyHit) confirmed.add(ch)
      }
    }
  }
  return false
}

export function countCalls(rows: readonly Row[], calls: Calls) {
  let caught = 0
  let missed = 0
  let totalLies = 0
  rows.forEach((row, index) => {
    if (row.lies.length > 0) totalLies++
    const verdict = judgeCall(row, calls[index])
    if (verdict === 'caught') caught++
    else if (verdict === 'missed') missed++
  })
  return { caught, missed, totalLies }
}

/** Two deterministic daily stunts that change how you play today's puzzle. */
export function dailyChallenges(day: string): DailyChallenge[] {
  const event = eventOn(day)
  const noLies = event?.lies?.every((n) => n === 0) ?? false
  const petty = event?.weekday === 5

  const pool: DailyChallenge[] = [
    ...(!noLies ? [{
      id: 'catch-lie' as const,
      title: 'Lie detector',
      goal: petty ? 'Catch 2 of Norm’s lies' : 'Catch one of Norm’s lies',
      reward: 150,
    }] : []),
    { id: 'sniper', title: 'Sniper', goal: 'Solve in 3 tries or fewer', reward: 175 },
    { id: 'angry-4', title: 'Full rage', goal: 'Play 4 angry words in one game', reward: 150 },
    { id: 'one-vowel', title: 'Vowel diet', goal: 'Play a guess with only 1 vowel', reward: 125 },
    { id: 'double-letter', title: 'Seeing double', goal: 'Play a guess with a repeated letter', reward: 125 },
    { id: 'rare-word', title: 'Deep cuts', goal: 'Play a Rare, Epic, or Legendary word', reward: 150 },
    { id: 'hot-opener', title: 'Hot opener', goal: 'Open with an angry word hitting 2+ colors', reward: 125 },
    { id: 'clean-sweep', title: 'Sharp memory', goal: 'Win reusing 0 confirmed gray letters', reward: 150 },
  ]

  const h = dayHash(day)
  const first = pool[h % pool.length]
  const rest = pool.filter((item) => item.id !== first.id)
  const second = rest[(h >>> 5) % rest.length]
  return [first, second]
}

export function evaluateChallenges(
  view: View,
  calls: Calls,
  _rageQuits: number,
): EvaluatedChallenge[] {
  const won = view.status === 'won'
  const event = eventOn(view.day)
  const petty = event?.weekday === 5
  const { caught } = countCalls(view.rows, calls)
  const angryCount = view.rows.filter((r) => r.angry).length
  const hasRare = view.rows.some((r) => r.rarity === 'Rare' || r.rarity === 'Epic' || r.rarity === 'Legendary')
  const firstRow = view.rows[0]
  const firstColored = firstRow ? firstRow.marks.filter((m) => m !== 'miss').length : 0

  return dailyChallenges(view.day).map((item) => {
    let done = false
    switch (item.id) {
      case 'catch-lie':
        done = caught >= (petty ? 2 : 1)
        break
      case 'sniper':
        done = won && view.rows.length <= 3
        break
      case 'angry-4':
        done = angryCount >= 4
        break
      case 'one-vowel':
        done = view.rows.some((r) => vowelCount(r.word) === 1)
        break
      case 'double-letter':
        done = view.rows.some((r) => hasDoubleLetter(r.word))
        break
      case 'rare-word':
        done = hasRare
        break
      case 'hot-opener':
        done = Boolean(firstRow?.angry && firstColored >= 2)
        break
      case 'clean-sweep':
        done = won && !reusedConfirmedGray(view.rows)
        break
    }
    return { ...item, done }
  })
}

export function shareDramaLine(view: View, calls: Calls, rageQuits: number): string {
  const { caught, missed, totalLies } = countCalls(view.rows, calls)
  const parts: string[] = []
  if (view.status === 'lost') parts.push('🤬 Norm won')
  else if (view.rows.length <= 3) parts.push('😡 Norm fumed')
  else if (view.rows.length >= 5) parts.push('🔥 Down to the wire')
  else parts.push('😤 Beat Norm')

  if (totalLies > 0) {
    if (caught > 0) parts.push(`🕵️ ${caught}/${totalLies} ${totalLies === 1 ? 'lie' : 'lies'} caught`)
    else if (missed > 0) parts.push(`🤡 Fooled ${missed === 1 ? 'once' : `${missed}x`}`)
  }
  if (rageQuits > 0) parts.push(`🚪 ${rageQuits} rage ${rageQuits === 1 ? 'quit' : 'quits'}`)
  return parts.join(' · ')
}
