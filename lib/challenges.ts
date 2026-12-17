import { judgeCall, type Calls } from './calls.ts'
import { eventOn } from './events.ts'
import type { Row, View } from './types.ts'

export type DailyChallenge = {
  id: 'catch-lie' | 'fast-solve' | 'angry-3' | 'no-hint' | 'cool-head' | 'rare-word'
  title: string
  goal: string
  reward: number
}

export type EvaluatedChallenge = DailyChallenge & { done: boolean }

function dayHash(day: string) {
  let n = 2166136261
  for (const ch of day) n = Math.imul(n ^ ch.charCodeAt(0), 16777619)
  return n >>> 0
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

/** Two deterministic daily goals that pay bonus Heat on completion. */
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
    { id: 'fast-solve', title: 'Quick temper', goal: 'Solve in 4 guesses or fewer', reward: 150 },
    { id: 'angry-3', title: 'Trash talker', goal: 'Play 3 angry words in one game', reward: 100 },
    { id: 'no-hint', title: 'No help needed', goal: 'Win without taking a real hint', reward: 100 },
    { id: 'cool-head', title: 'Cool head', goal: 'Win without hitting Rage quit', reward: 125 },
    { id: 'rare-word', title: 'Deep cuts', goal: 'Play a Rare, Epic, or Legendary word', reward: 125 },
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
  rageQuits: number,
): EvaluatedChallenge[] {
  const won = view.status === 'won'
  const event = eventOn(view.day)
  const petty = event?.weekday === 5
  const { caught } = countCalls(view.rows, calls)
  const angryCount = view.rows.filter((r) => r.angry).length
  const usedHint = view.score.some((s) => s.points < 0)
  const hasRare = view.rows.some((r) => r.rarity === 'Rare' || r.rarity === 'Epic' || r.rarity === 'Legendary')

  return dailyChallenges(view.day).map((item) => {
    let done = false
    switch (item.id) {
      case 'catch-lie':
        done = caught >= (petty ? 2 : 1)
        break
      case 'fast-solve':
        done = won && view.rows.length <= 4
        break
      case 'angry-3':
        done = angryCount >= 3
        break
      case 'no-hint':
        done = won && !usedHint
        break
      case 'cool-head':
        done = won && rageQuits === 0
        break
      case 'rare-word':
        done = hasRare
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
