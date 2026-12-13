import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { totalOf } from './copy.ts'
import { addDays, today } from './days.ts'
import { blockedNickname, displayNickname } from './nickname.ts'
import { hasRedis, redis, redisOrDev } from './redis.ts'
import type { View } from './types.ts'

export class SocialError extends Error {}
const LIMIT = 50
const DAY = 86_400
const registry = 'aw:accounts'
const names = 'aw:names'
const player = (id: string) => createHash('sha256').update('angry-words:profile:' + id).digest('hex').slice(0, 32)
const results = (key: string) => 'aw:daily:' + key
const friends = (key: string) => 'aw:friends:' + key
const sent = (key: string) => 'aw:sent:' + key
const invite = (code: string) => 'aw:invite:' + code
const defaultName = (key: string) => 'Player ' + key.slice(0, 5).toUpperCase()

type Result = { day: string; won: boolean; guesses: number; points: number }
type Profile = { name: string; created: number; scores: Map<string, Result>; friends: Set<string> }
type Local = { profiles: Map<string, Profile>; invites: Map<string, { code: string; until: number }> }

// The dev server can load routes in different module graphs.
const scope = globalThis as typeof globalThis & { awSocial?: Local }
const memory = scope.awSocial ??= { profiles: new Map(), invites: new Map() }
function local(key: string): Profile {
  const profile = memory.profiles.get(key)
  if (!profile) throw new SocialError('Please sign in again.')
  return profile
}

export async function registerAccount(id: string) {
  if (!redisOrDev) throw new Error('Account storage unavailable')
  const key = player(id)
  const name = defaultName(key)
  if (hasRedis) {
    await redis(['ZADD', registry, 'NX', Date.now(), key], ['HSETNX', names, key, name])
  } else if (!memory.profiles.has(key)) {
    memory.profiles.set(key, { name, created: Date.now(), scores: new Map(), friends: new Set() })
  }
}

export async function rename(id: string, input: string) {
  const name = displayNickname(input)
  if (!name || blockedNickname(input) || blockedNickname(name)) throw new SocialError('Choose a friendly nickname with letters or numbers.')
  if (hasRedis) await redis(['HSET', names, player(id), name])
  else local(player(id)).name = name
}

// No browser-supplied scores, guesses or personal bests. The first finish wins
// even if two logged-in devices send results for the same day at once.
export async function saveFinish(id: string, view: View) {
  if (!view.daily || view.status === 'playing' || !redisOrDev) return
  const key = player(id)
  const score: Result = { day: view.day, won: view.status === 'won', guesses: view.rows.length, points: totalOf(view) }
  if (hasRedis) await redis(['HSETNX', results(key), score.day, JSON.stringify(score)])
  else {
    const history = local(key).scores
    if (!history.has(score.day)) history.set(score.day, score)
  }
}

export async function accountStats(id: string, day = today()) {
  const key = player(id)
  let name: string, history: Result[]
  if (hasRedis) {
    const [alias, rows] = await redis(['HGET', names, key], ['HVALS', results(key)])
    name = String(alias ?? defaultName(key))
    history = (rows as string[]).map(row => JSON.parse(row))
  } else {
    name = local(key).name
    history = [...local(key).scores.values()]
  }
  history.sort((a, b) => b.day.localeCompare(a.day))
  let best = 0, run = 0, streak = 0
  let wins = 0, points = 0, previous = ''
  const latest = history[0]?.day
  for (const score of history) {
    points += score.points
    if (score.won) wins++
    run = score.won ? (score.day === previous ? run + 1 : 1) : 0
    previous = addDays(score.day, -1)
    best = Math.max(run, best)
    if (latest && (latest === day || latest === addDays(day, -1)) && score.won && score.day === addDays(latest, -streak)) streak++
  }
  return { name, played: history.length, wins, points, best, streak, recent: history.slice(0, 14) }
}

// An invite is a one-use capability, never a public account ID. Repeated
// clicks return the same unexpired code. Atomic redemption links BOTH sides.
export async function createInvite(id: string, now = Date.now()) {
  const key = player(id)
  const code = randomBytes(6).toString('hex').toUpperCase()
  if (!hasRedis) {
    const pending = memory.invites.get(key)
    if (pending && pending.until > now) return pending.code
    memory.invites.set(key, { code, until: now + DAY * 1000 })
    return code
  }
  const [result] = await redis(['EVAL', `
    local current = redis.call('GET', KEYS[1])
    if current then return current end
    if not redis.call('SET', KEYS[2], ARGV[1], 'NX', 'EX', ARGV[3]) then return false end
    redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
    return ARGV[2]
  `, 2, sent(key), invite(code), key, code, DAY])
  if (!result) throw new SocialError('Please try creating a new code.')
  return String(result)
}

export async function acceptInvite(id: string, input: string, now = Date.now()) {
  const key = player(id)
  const code = input.toUpperCase().replace(/[ -]/g, '')
  const invalid = 'That code expired or was already used. Ask for a new one.'
  if (!/^[A-F0-9]{12}$/.test(code)) throw new SocialError('Enter all 12 characters of the friend code.')
  const owner = hasRedis ? (await redis(['GET', invite(code)]))[0] as string | null
    : [...memory.invites].find(([, item]) => item.code === code && item.until > now)?.[0]
  if (!owner) throw new SocialError(invalid)
  if (owner === key) throw new SocialError('That’s your own code. Send it to a friend.')
  const full = 'One of you already has 50 friends.'
  if (!hasRedis) {
    const a = local(key), b = local(owner)
    if (a.friends.size >= LIMIT || b.friends.size >= LIMIT) throw new SocialError(full)
    memory.invites.delete(owner)
    a.friends.add(owner)
    b.friends.add(key)
    return
  }
  const [ok] = await redis(['EVAL', `
    if redis.call('GET', KEYS[1]) ~= ARGV[1] or redis.call('GET', KEYS[2]) ~= ARGV[2] then return 0 end
    if redis.call('SCARD', KEYS[3]) >= tonumber(ARGV[4]) or redis.call('SCARD', KEYS[4]) >= tonumber(ARGV[4]) then return -1 end
    redis.call('DEL', KEYS[1], KEYS[2])
    redis.call('SADD', KEYS[3], ARGV[1])
    redis.call('SADD', KEYS[4], ARGV[3])
    return 1
  `, 4, invite(code), sent(owner), friends(key), friends(owner), owner, code, key, LIMIT])
  if (ok !== 1) throw new SocialError(ok === -1 ? full : invalid)
}

export async function removeFriend(id: string, other: string) {
  if (!/^[a-f0-9]{32}$/.test(other)) throw new SocialError('Invalid player.')
  const key = player(id)
  if (hasRedis) {
    await redis(['EVAL', `redis.call('SREM', KEYS[1], ARGV[1])
      return redis.call('SREM', KEYS[2], ARGV[2])`, 2, friends(key), friends(other), other, key])
  } else if (local(key).friends.delete(other)) local(other).friends.delete(key)
}

export async function friendBoard(id: string, day = today()) {
  const me = player(id)
  const peers = hasRedis ? (await redis(['SMEMBERS', friends(me)]))[0] as string[] : [...local(me).friends]
  const ids = [me, ...peers]
  // Even unfinished players can see and manage their friend list. Never
  // send anyone else's result until the viewer has also finished today.
  const [aliases, ...scores] = hasRedis
    ? await redis(['HMGET', names, ...ids], ...ids.map(key => ['HGET', results(key), day]))
    : [ids.map(key => local(key).name), ...ids.map(key => JSON.stringify(local(key).scores.get(day)))]
  const unlocked = Boolean(scores[0])
  const players = ids.map((key, i) => ({
    key, me: key === me, name: (aliases as string[])[i] ?? defaultName(key),
    result: unlocked && scores[i] ? JSON.parse(String(scores[i])) as Result : null,
  }))
  players.sort((a, b) => Number(!!b.result) - Number(!!a.result)
    || Number(!!b.result?.won) - Number(!!a.result?.won)
    || (b.result?.points ?? 0) - (a.result?.points ?? 0)
    || a.name.localeCompare(b.name))
  return { day, unlocked, players }
}

export async function accountOverview(page: number) {
  const size = 20, start = page * size
  if (!hasRedis) {
    return { total: memory.profiles.size, recent: [...memory.profiles.values()].sort((a,b) => b.created - a.created)
      .slice(start, start + size).map(({ name, created, scores }) => ({ name, created, played: scores.size })) }
  }
  const [total, list] = await redis(['ZCARD', registry], ['ZREVRANGE', registry, start, start + size - 1, 'WITHSCORES'])
  const entries = list as string[]
  const keys = entries.filter((_, i) => i % 2 === 0)
  const [aliases, ...counts] = keys.length ? await redis(['HMGET', names, ...keys], ...keys.map(key => ['HLEN', results(key)])) : []
  return { total: Number(total), recent: keys.map((key, i) => ({
    name: (aliases as string[])[i] ?? defaultName(key), created: Number(entries[2 * i + 1]), played: Number(counts[i]),
  })) }
}
