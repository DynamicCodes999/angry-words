import 'server-only'
import { roll } from './secret.ts'

// Upstash names these UPSTASH_*, and Vercel's Redis add-on names them KV_*.
const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN

const TWO_DAYS = 2 * 86_400
const MONTH = 30 * 86_400

/** Off on the live site until Redis is connected. Development counts in memory instead. */
export const leaderboardOn = Boolean(REDIS_URL && REDIS_TOKEN) || process.env.NODE_ENV !== 'production'

const memory = { players: new Set<string>(), days: new Map<string, number[]>() }

/**
 * Counts one finished daily word. `finish` is 0 to 5 for a win in 1 to 6 guesses, and 6 for a loss.
 * Each IP address counts once a day, so clearing cookies and replaying the word changes nothing.
 * The address is hashed with the secret before it is stored.
 */
export async function countFinish(day: string, ip: string, finish: number) {
  const player = `player:${day}:${roll('player', day, ip)}`
  const counts = `finishes:${day}`

  if (!REDIS_URL) {
    if (memory.players.has(player)) return
    memory.players.add(player)
    const today = memory.days.get(day) ?? Array(7).fill(0)
    today[finish]++
    memory.days.set(day, today)
    return
  }

  const [isNew] = await redis(['SET', player, 1, 'NX', 'EX', TWO_DAYS])
  if (isNew === 'OK') await redis(['HINCRBY', counts, finish, 1], ['EXPIRE', counts, MONTH])
}

/** How many players finished each way on a day, in the same order `countFinish` uses. */
export async function finishesOn(day: string): Promise<number[]> {
  if (!REDIS_URL) return memory.days.get(day) ?? Array(7).fill(0)
  const [counts] = await redis(['HMGET', `finishes:${day}`, 0, 1, 2, 3, 4, 5, 6])
  return (counts as (string | null)[]).map(Number)
}

/** Sends commands to Upstash's REST API, so there is no Redis client to install. */
async function redis(...commands: (string | number)[][]) {
  const response = await fetch(`${REDIS_URL}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
    body: JSON.stringify(commands),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`Redis answered ${response.status}`)
  const replies: { result?: unknown; error?: string }[] = await response.json()
  return replies.map(({ result, error }) => {
    if (error) throw new Error(`Redis: ${error}`)
    return result
  })
}
