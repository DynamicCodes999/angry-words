import 'server-only'
import { hasRedis, redis, redisOrDev } from './redis.ts'
import { roll } from './secret.ts'
import type { Game } from './game.ts'
import type { View } from './types.ts'

const TWO_DAYS = 2 * 86_400
const MONTH = 30 * 86_400

export const leaderboardOn = redisOrDev

type LocalFinishes = { players: Set<string>; days: Map<string, number[]> }
const memory = (globalThis as { angryFinishes?: LocalFinishes }).angryFinishes ??= {
  players: new Set(), days: new Map(),
}
const samples = (globalThis as { angrySamples?: Map<string, Map<string, number>> }).angrySamples ??= new Map()

type DailyResult = { words: string[]; perfect: boolean | null }

/** Only compare the submitted words of a completed Daily. Either fake counts on
 * Friday. With no bluff rows (including Sunday) there's no perfect-call contest. */
export function dailyResult(game: Game, view: View): DailyResult | undefined {
  if (!game.daily || game.forfeited || view.status === 'playing') return
  const bluffs = view.rows.filter(row => row.lies.length > 0).length
  return {
    words: [...new Set(game.guesses)],
    perfect: bluffs > 0 ? game.caught === bluffs : null,
  }
}

// Claim the daily slot and increment the two anonymous totals together, even on
// concurrent submissions. The player key stores only 1, never words or calls.
const COUNT = `
if not redis.call('SET', KEYS[1], 1, 'NX', 'EX', ARGV[1]) then return 0 end
redis.call('HINCRBY', KEYS[2], ARGV[3], 1)
redis.call('EXPIRE', KEYS[2], ARGV[2])
for i = 5, #ARGV do redis.call('HINCRBY', KEYS[3], ARGV[i], 1) end
redis.call('EXPIREAT', KEYS[3], ARGV[4])
return 1`

/** One result per IP address per UTC day. Slots 0–5 are wins in 1–6 guesses, 6 is a loss. */
export async function countFinish(day: string, ip: string, finish: number, result?: DailyResult) {
  const player = `player:${day}:${roll('player', day, ip)}`
  // Keep a separate sample size. Older leaderboard entries have no word data.
  const fields = result ? ['games', ...result.words.map(word => 'w:' + word)] : []
  if (result && result.perfect !== null) fields.push('bluffs')
  if (result?.perfect) fields.push('perfect')

  if (!hasRedis) {
    if (memory.players.has(player)) return
    memory.players.add(player)
    const today = memory.days.get(day) ?? Array(7).fill(0)
    today[finish]++
    memory.days.set(day, today)
    const totals = samples.get(day) ?? new Map<string, number>()
    for (const field of fields) totals.set(field, (totals.get(field) ?? 0) + 1)
    samples.set(day, totals)
    return
  }

  await redis(['EVAL', COUNT, 3, player, `finishes:${day}`, `comparisons:${day}`,
    TWO_DAYS, MONTH, finish, Date.parse(day) / 1000 + TWO_DAYS, ...fields])
}

/** How many players finished each way on a day, in the same order `countFinish` uses. */
export async function finishesOn(day: string): Promise<number[]> {
  if (!hasRedis) return memory.days.get(day) ?? Array(7).fill(0)
  const [counts] = await redis(['HMGET', `finishes:${day}`, 0, 1, 2, 3, 4, 5, 6])
  return (counts as (string | null)[]).map(Number)
}

export type Comparison = {
  games: number
  words: Record<string, number>
  bluffs?: { games: number; perfect: number; mine: boolean }
}

/** The sealed game determines the only words a caller may look up. */
export async function comparisonOn(day: string, result?: DailyResult): Promise<Comparison | undefined> {
  if (!result) return
  const fields = ['games', 'bluffs', 'perfect', ...result.words.map(word => 'w:' + word)]
  const [counts] = hasRedis
    ? await redis(['HMGET', `comparisons:${day}`, ...fields])
    : [fields.map(field => samples.get(day)?.get(field) ?? 0)]
  const [games, bluffs, perfect, ...words] = (counts as (string | number | null)[]).map(Number)
  if (games < 10) return
  return {
    games,
    words: Object.fromEntries(result.words.map((word, i) => [word, words[i]])),
    ...(bluffs >= 10 && result.perfect !== null && { bluffs: { games: bluffs, perfect, mine: result.perfect } }),
  }
}
