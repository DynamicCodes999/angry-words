import 'server-only'
import { today } from './days.ts'
import { finishesOn } from './leaderboard.ts'
import { hasRedis, redis, redisOrDev } from './redis.ts'
import type { View } from './types.ts'

const MINUTE = 60_000
const WINDOW = 48 * 60
const ONLINE = 'activity:online'
const fields = [
  'daily.started', 'daily.guesses', 'daily.won', 'daily.lost',
  'practice.started', 'practice.guesses', 'practice.won', 'practice.lost',
  'party.started', 'party.guesses', 'party.solves',
]

// The play, party and admin routes can be separate modules in development.
type Memory = {
  minutes: Map<number, Map<string, number>>
  online: Map<string, number>
}
const memory = ((globalThis as { angryActivity?: Memory }).angryActivity ??= {
  minutes: new Map(), online: new Map(),
})

const minuteKey = (m: number) => `activity:m:${m}`
const hourKey = (m: number) => `activity:h:${Math.floor(m / 60)}`
const prune = (minute: number) => {
  for (const m of memory.minutes.keys()) if (m <= minute - WINDOW) memory.minutes.delete(m)
}

// One atomic write. Each copy expires 48h after the start of its bucket.
// Once an hour is only partly in the window, we read the minutes instead.
const ADD = `
for i, key in ipairs(KEYS) do
  for j = 3, #ARGV do redis.call('HINCRBY', key, ARGV[j], 1) end
  redis.call('EXPIREAT', key, ARGV[i])
end
return 1`

async function increment(keys: string[], now: number) {
  if (!redisOrDev) return
  const m = Math.floor(now / MINUTE)
  if (hasRedis) {
    const startOfHour = Math.floor(m / 60) * 60
    // Metrics must never turn a committed move into a failed move.
    await redis(['EVAL', ADD, 2, minuteKey(m), hourKey(m), (m + WINDOW) * 60,
      (startOfHour + WINDOW) * 60, ...keys]).catch(() => {})
    return
  }
  prune(m)
  const counts = memory.minutes.get(m) ?? new Map<string, number>()
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1)
  memory.minutes.set(m, counts)
}

/** Call once after an accepted solo guess. A game starts with its first row. */
export async function recordSolo(view: View, now = Date.now()) {
  const last = view.rows.at(-1)
  if (!last) return
  const mode = view.daily ? 'daily' : 'practice'
  const keys = [last.word, mode + '.guesses']
  if (view.rows.length === 1) keys.push(mode + '.started')
  if (view.status !== 'playing') keys.push(mode + '.' + view.status)
  await increment(keys, now)
}

export type PartyActivity = { type: 'start' } | { type: 'guess'; word: string; solved: boolean }

export async function recordParty(event: PartyActivity, now = Date.now()) {
  if (event.type === 'start') return increment(['party.started'], now)
  const keys = [event.word, 'party.guesses']
  if (event.solved) keys.push('party.solves')
  await increment(keys, now)
}

// One call per connected seat every 20s, even in quiet lobbies. A copied tab
// or an SSE reconnect renews the same short-lived entry. No other metrics
// include the seat fingerprint.
const PULSE = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
redis.call('EXPIRE', KEYS[1], 60)
return 1`

function pruneOnline(now: number) {
  for (const [key, at] of memory.online) if (at <= now - MINUTE) memory.online.delete(key)
}

export async function touchSeat(fingerprint: string, now = Date.now()) {
  if (!redisOrDev) return
  if (hasRedis) {
    await redis(['EVAL', PULSE, 1, ONLINE, now - MINUTE, now, fingerprint]).catch(() => {})
    return
  }
  pruneOnline(now)
  memory.online.set(fingerprint, now)
}

/** A confirmed departure or completed match ends presence immediately.
 * A network disconnect alone can be an SSE reconnect in another tab. */
export async function endPresence(fingerprint: string) {
  if (!redisOrDev) return
  if (hasRedis) await redis(['ZREM', ONLINE, fingerprint]).catch(() => {})
  else memory.online.delete(fingerprint)
}

export async function activePlayers(now = Date.now()): Promise<number | null> {
  if (!redisOrDev) return null
  if (!hasRedis) {
    pruneOnline(now)
    return memory.online.size
  }
  const [count] = await redis(['ZCOUNT', ONLINE, '(' + (now - MINUTE), '+inf']).catch(() => [])
  return typeof count === 'number' ? count : null
}

// Merge in Redis so even the full rankings transfer at most one count per
// spelling. A search reads only the requested word and fixed summary fields.
const TOTALS = `
local totals = {}
for _, key in ipairs(KEYS) do
  if #ARGV > 0 then
    local counts = redis.call('HMGET', key, unpack(ARGV))
    for i, field in ipairs(ARGV) do
      totals[field] = (totals[field] or 0) + (tonumber(counts[i]) or 0)
    end
  else
    local counts = redis.call('HGETALL', key)
    for i = 1, #counts, 2 do
      local field = counts[i]
      totals[field] = (totals[field] or 0) + tonumber(counts[i + 1])
    end
  end
end
local result = {}
for field, count in pairs(totals) do
  table.insert(result, field)
  table.insert(result, count)
end
return result`

async function totalsAt(now: number, word?: string) {
  const minute = Math.floor(now / MINUTE)
  const totals = new Map<string, number>()
  if (!hasRedis) {
    prune(minute)
    for (const [m, counts] of memory.minutes) {
      if (m > minute) continue
      for (const [field, n] of counts) totals.set(field, (totals.get(field) ?? 0) + n)
    }
    return totals
  }
  // The last 2,880 minute buckets, including the current minute. Only
  // the oldest partial hour needs its individual minute counts.
  const keys: string[] = []
  let start = minute - WINDOW + 1
  for (; start % 60; start++) keys.push(minuteKey(start))
  for (; start <= minute; start += 60) keys.push(hourKey(start))
  const [reply] = await redis(['EVAL', TOTALS, keys.length, ...keys, ...(word ? [...fields, word] : [])])
  if (!Array.isArray(reply)) throw new Error('Activity unavailable')
  for (let i = 0; i < reply.length; i += 2) totals.set(reply[i], Number(reply[i + 1]))
  return totals
}

/** Admin only. The leaderboard counts one completed Daily per IP per UTC day.
 * A daily IP hash cannot identify unique players across days or modes. */
export async function activitySummary(word?: string, now = Date.now()) {
  if (!redisOrDev) throw new Error('Activity unavailable')
  const query = word?.trim().toLowerCase()
  if (query && !/^[a-z]{5}$/.test(query)) throw new Error('Enter a five-letter word.')
  const [totals, active, finishes] = await Promise.all([
    totalsAt(now, query), activePlayers(now), finishesOn(today(now)).catch(() => null),
  ])
  const count = (key: string) => totals.get(key) ?? 0
  const solo = (mode: string) => ({
    started: count(mode + '.started'), guesses: count(mode + '.guesses'),
    won: count(mode + '.won'), lost: count(mode + '.lost'),
  })
  const words = query ? [{ word: query, count: count(query) }] : [...totals]
    .filter(([key]) => /^[a-z]{5}$/.test(key))
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, 25)
  return {
    daily: solo('daily'), practice: solo('practice'),
    party: { started: count('party.started'), guesses: count('party.guesses'), solves: count('party.solves') },
    active, words,
    dailyFinishersToday: finishes?.reduce((n, value) => n + value, 0) ?? null,
  }
}
