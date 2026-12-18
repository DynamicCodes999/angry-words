import { judgeCall, type Calls } from './calls.ts'
import { eventOn } from './events.ts'
import { decisionsFrom, PREFERENCES } from './privacy.ts'
import type { Row, View } from './types.ts'

export type ChallengeId =
  | 'catch-lie'
  | 'sniper'
  | 'angry-4'
  | 'one-vowel'
  | 'double-letter'
  | 'rare-word'
  | 'hot-opener'
  | 'clean-sweep'

export type DailyChallenge = {
  id: ChallengeId
  title: string
  goal: string
  reward: number
}

export type EvaluatedChallenge = DailyChallenge & { done: boolean }

export type GoalProgress = {
  day: string
  doneCount: number
  active: [ChallengeId, ChallengeId]
  // A remounted results page must never score the fresh pair against the old board.
  last?: { id: string; goals: [ChallengeId, ChallengeId]; done: ChallengeId[] }
}

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u'])
const GOALS_KEY = 'angry-goals'
const GOALS_SESSION_KEY = 'angry-goals-session'

function dayHash(text: string) {
  let n = 2166136261
  for (const ch of text) n = Math.imul(n ^ ch.charCodeAt(0), 16777619)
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

export function challengePool(day: string): DailyChallenge[] {
  const event = eventOn(day)
  const noLies = event?.lies?.every((n) => n === 0) ?? false
  const petty = event?.weekday === 5

  return [
    ...(!noLies ? [{
      id: 'catch-lie' as const,
      title: 'Lie detector',
      goal: petty ? 'Catch 2 of Norm’s lies' : 'Catch one of Norm’s lies',
      reward: 150,
    }] : []),
    { id: 'sniper', title: 'Sniper', goal: 'Solve in 3 tries or fewer', reward: 175 },
    { id: 'angry-4', title: 'Full rage', goal: 'Play 4 angry words in one game', reward: 150 },
    { id: 'one-vowel', title: 'Vowel diet', goal: 'Use just one vowel in a guess', reward: 125 },
    { id: 'double-letter', title: 'Seeing double', goal: 'Use the same letter twice in a guess', reward: 125 },
    { id: 'rare-word', title: 'Deep cuts', goal: 'Play a Rare, Epic, or Legendary word', reward: 150 },
    { id: 'hot-opener', title: 'Hot opener', goal: 'Open with an angry word and match two letters', reward: 125 },
    { id: 'clean-sweep', title: 'Sharp memory', goal: 'Win without reusing a confirmed gray letter', reward: 150 },
  ]
}

/** Two deterministic starting stunts for a UTC day. */
export function dailyChallenges(day: string): DailyChallenge[] {
  const pool = challengePool(day)
  const h = dayHash(day)
  const first = pool[h % pool.length]
  const rest = pool.filter((item) => item.id !== first.id)
  const second = rest[(h >>> 5) % rest.length]
  return [first, second]
}

function defaultProgress(day: string): GoalProgress {
  const [a, b] = dailyChallenges(day)
  return { day, doneCount: 0, active: [a.id, b.id] }
}

function sanitizeProgress(raw: unknown, day: string): GoalProgress | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Partial<GoalProgress>
  if (data.day !== day || !Array.isArray(data.active) || data.active.length !== 2) return null
  const pool = challengePool(day)
  const ids = new Set(pool.map((c) => c.id))
  const [a, b] = data.active
  if (!ids.has(a) || !ids.has(b) || a === b) return null
  const doneCount = typeof data.doneCount === 'number' && Number.isFinite(data.doneCount) && data.doneCount >= 0
    ? Math.floor(data.doneCount)
    : 0
  const last = data.last
  const valid = last && typeof last.id === 'string' && last.id.length <= 64 &&
    Array.isArray(last.goals) && last.goals.length === 2 && last.goals[0] !== last.goals[1] &&
    last.goals.every(id => ids.has(id)) && Array.isArray(last.done) &&
    last.done.length <= 2 && last.done.every(id => last.goals.includes(id))
  return { day, doneCount, active: [a, b], ...(valid ? { last } : {}) }
}

let memoryProgress: GoalProgress | null = null
let loadedGoals: string | null = null
const goalListeners = new Set<() => void>()

function notifyGoals() {
  for (const fn of goalListeners) fn()
}

export function subscribeGoals(fn: () => void) {
  goalListeners.add(fn)
  const changed = (event: StorageEvent) => {
    if (event.key === GOALS_KEY || event.key === null) fn()
  }
  window.addEventListener('storage', changed)
  return () => {
    window.removeEventListener('storage', changed)
    goalListeners.delete(fn)
  }
}

export function resetGoalProgress() {
  memoryProgress = null
  loadedGoals = null
  if (typeof window !== 'undefined') {
    try { sessionStorage.removeItem(GOALS_SESSION_KEY) } catch { /* Storage blocked. */ }
  }
  notifyGoals()
}

export function readGoalProgress(day: string, persistLocal: boolean): GoalProgress {
  if (persistLocal && typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(GOALS_KEY)
      if (saved && saved !== loadedGoals) {
        const parsed = sanitizeProgress(JSON.parse(saved), day)
        if (parsed) {
          loadedGoals = saved
          memoryProgress = parsed
        }
      }
    } catch { /* Continue in this tab. */ }
  }
  if (memoryProgress && memoryProgress.day === day) return memoryProgress
  if (typeof window !== 'undefined') {
    try {
      const parsed = sanitizeProgress(JSON.parse(sessionStorage.getItem(GOALS_SESSION_KEY) ?? 'null'), day)
      if (parsed) return (memoryProgress = parsed)
    } catch { /* Storage blocked or malformed. */ }
  }
  memoryProgress = defaultProgress(day)
  return memoryProgress
}

function saveGoalProgress(next: GoalProgress, persistLocal: boolean) {
  memoryProgress = next
  if (typeof window !== 'undefined') {
    const raw = JSON.stringify(next)
    try { sessionStorage.setItem(GOALS_SESSION_KEY, raw) } catch { /* Storage blocked. */ }
    if (persistLocal) {
      try {
        if (decisionsFrom(localStorage.getItem(PREFERENCES), Date.now()).stats?.allowed) {
          localStorage.setItem(GOALS_KEY, raw)
          loadedGoals = raw
        }
      } catch { /* Storage blocked. */ }
    }
  }
  notifyGoals()
  return next
}

/** A player may opt in from Results, after the completed goals have already rotated. */
export function persistCurrentGoals() {
  if (memoryProgress?.last) saveGoalProgress(readGoalProgress(memoryProgress.day, true), true)
}

/** Shuffle any completed goal slot(s) into fresh ones from the pool so players always have new goals. */
export function advanceGoals(
  day: string,
  completedIds: readonly ChallengeId[],
  persistLocal: boolean,
  roundId?: string,
): GoalProgress {
  const current = readGoalProgress(day, persistLocal)
  if (roundId && current.last?.id === roundId) return current
  const completed = new Set(completedIds)
  if (!current.active.some((id) => completed.has(id))) return current

  const pool = challengePool(day)
  const nextActive: ChallengeId[] = [...current.active]
  let count = current.doneCount

  for (let slot = 0; slot < 2; slot++) {
    const id = nextActive[slot]
    if (!completed.has(id)) continue
    count++
    const other = nextActive[1 - slot]
    const candidates = pool.filter((item) => item.id !== other && !completed.has(item.id))
    const pickFrom = candidates.length > 0 ? candidates : pool.filter((item) => item.id !== other)
    const h = dayHash(`${day}:shuffle:${count}:${slot}:${id}`)
    nextActive[slot] = pickFrom[h % pickFrom.length].id
  }

  return saveGoalProgress({
    day,
    doneCount: count,
    active: [nextActive[0], nextActive[1]],
    ...(roundId ? { last: { id: roundId, goals: current.active, done: current.active.filter(id => completed.has(id)) } } : {}),
  }, persistLocal)
}

export function activeChallenges(day: string, progress?: GoalProgress): DailyChallenge[] {
  const pool = challengePool(day)
  if (!progress || progress.day !== day) return dailyChallenges(day)
  const byId = new Map(pool.map((c) => [c.id, c]))
  const list = progress.active.map((id) => byId.get(id)).filter((c): c is DailyChallenge => Boolean(c))
  return list.length === 2 ? list : dailyChallenges(day)
}

export function evaluateChallenges(
  view: View,
  calls: Calls,
  _rageQuits: number,
  progress?: GoalProgress,
): EvaluatedChallenge[] {
  const receipt = progress?.last
  if (progress?.day === view.day && receipt?.id === view.id) {
    return activeChallenges(view.day, { ...progress, active: receipt.goals })
      .map(goal => ({ ...goal, done: receipt.done.includes(goal.id) }))
  }
  const won = view.status === 'won'
  const event = eventOn(view.day)
  const petty = event?.weekday === 5
  const { caught } = countCalls(view.rows, calls)
  const angryCount = view.rows.filter((r) => r.angry).length
  const hasRare = view.rows.some((r) => r.rarity === 'Rare' || r.rarity === 'Epic' || r.rarity === 'Legendary')
  const firstRow = view.rows[0]
  const firstColored = firstRow ? firstRow.marks.filter((m) => m !== 'miss').length : 0

  return activeChallenges(view.day, progress).map((item) => {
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
