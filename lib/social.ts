import 'server-only'
import { randomBytes } from 'node:crypto'
import { totalOf } from './copy.ts'
import { addDays, today } from './days.ts'
import { dbOrDev, dbReady, profileKey, sql } from './db.ts'
import { blockedNickname, displayNickname } from './nickname.ts'
import type { View } from './types.ts'

export class SocialError extends Error {}
const LIMIT = 50
const DAY = 86_400_000
const PAGE = 14
const defaultName = (key: string) => 'Player ' + key.slice(0, 5).toUpperCase()

type Result = { day: string; won: boolean; guesses: number; points: number }
type Profile = { name: string; created: number; scores: Map<string, Result>; friends: Set<string> }
type Local = { profiles: Map<string, Profile>; invites: Map<string, { code: string; until: number }> }

// Share temporary data across development routes. Never fall back to memory
// when a configured database is down or when running in production.
const scope = globalThis as typeof globalThis & { awSocial?: Local }
const memory = !dbReady() && dbOrDev ? scope.awSocial ??= { profiles: new Map(), invites: new Map() } : null
function local(key: string): Profile {
  const profile = memory?.profiles.get(key)
  if (!profile) throw new SocialError('Please sign in again.')
  return profile
}

export async function registerAccount(id: string) {
  const key = profileKey(id)
  const name = defaultName(key)
  if (memory) {
    if (!memory.profiles.has(key)) memory.profiles.set(key, { name, created: Date.now(), scores: new Map(), friends: new Set() })
    return
  }
  await sql('INSERT INTO public.aw_profiles (profile_key, name) VALUES ($1, $2) ON CONFLICT DO NOTHING', [key, name])
}

export async function rename(id: string, input: string) {
  const name = displayNickname(input)
  if (!name || blockedNickname(input) || blockedNickname(name)) throw new SocialError('Choose a friendly nickname with letters or numbers.')
  const key = profileKey(id)
  if (memory) local(key).name = name
  else await sql('UPDATE public.aw_profiles SET name = $2 WHERE profile_key = $1', [key, name])
}

// No browser-supplied scores, guesses or personal bests. The first finish wins
// even if two logged-in devices send results for the same day at once.
export async function saveFinish(id: string, view: View) {
  if (!view.daily || view.status === 'playing') return
  const key = profileKey(id)
  const score: Result = { day: view.day, won: view.status === 'won', guesses: view.rows.length, points: totalOf(view) }
  if (memory) {
    const history = local(key).scores
    if (!history.has(score.day)) history.set(score.day, score)
    return
  }
  await sql(`INSERT INTO public.aw_daily_results (profile_key, day, won, guesses, points)
    VALUES ($1, $2, $3, $4, $5) ON CONFLICT (profile_key, day) DO NOTHING`,
    [key, score.day, score.won, score.guesses, score.points])
}

function localHistory(key: string) {
  return [...local(key).scores.values()].sort((a, b) => b.day.localeCompare(a.day))
}

type Stats = { name: string; played: number; wins: number; points: number; best: number; streak: number; recent: Result[] }

// Project a page of scores without sending the entire history over HTTP.
// JSON dates are YYYY-MM-DD and never converted through a local time zone.
const recentScores = `(SELECT coalesce(json_agg(r ORDER BY r.day DESC), '[]')
  FROM (SELECT day, won, guesses, points FROM public.aw_daily_results
    WHERE profile_key = $1 ORDER BY day DESC LIMIT $2 OFFSET $3) r)`

export async function accountHistory(id: string, page = 0) {
  if (!Number.isSafeInteger(page) || page < 0 || page > 100000) throw new SocialError('Invalid page.')
  const key = profileKey(id)
  const start = page * PAGE
  if (memory) {
    const history = localHistory(key)
    return { page, total: history.length, recent: history.slice(start, start + PAGE) }
  }
  const [history] = await sql<{total: number; recent: Result[]}>(`
    SELECT count(*)::int AS total, ${recentScores} AS recent
    FROM public.aw_daily_results WHERE profile_key = $1`, [key, PAGE, start])
  return { page, ...history }
}

export async function accountStats(id: string, day = today()): Promise<Stats> {
  const key = profileKey(id)
  if (memory) {
    const history = localHistory(key)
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
    return { name: local(key).name, played: history.length, wins, points, best, streak, recent: history.slice(0, PAGE) }
  }

  // Consecutive wins have a constant (date - win number). A loss or a
  // skipped date changes the group. Yesterday's run lasts until today's loss.
  const [stats] = await sql<Stats>(`
    WITH history AS (
      SELECT day, won, points FROM public.aw_daily_results WHERE profile_key = $1
    ), wins AS (
      SELECT day, day - (row_number() OVER (ORDER BY day))::int AS series FROM history WHERE won
    ), runs AS (
      SELECT max(day) AS last_win, count(*)::int AS length FROM wins GROUP BY series
    ), totals AS (
      SELECT count(*)::int AS played, (count(*) FILTER (WHERE won))::int AS wins,
        coalesce(sum(points), 0)::int AS points, max(day) AS latest FROM history
    )
    SELECT name, played, wins, points, coalesce((SELECT max(length) FROM runs), 0) AS best,
      coalesce((SELECT length FROM runs WHERE last_win = latest AND latest IN ($4::date, $4::date - 1)), 0) AS streak,
      ${recentScores} AS recent
    FROM public.aw_profiles CROSS JOIN totals WHERE profile_key = $1`, [key, PAGE, 0, day])
  if (!stats) throw new SocialError('Please sign in again.')
  return stats
}

// Repeated requests, including simultaneous ones, reuse the same unexpired code.
export async function createInvite(id: string, now = Date.now()) {
  const key = profileKey(id)
  const code = randomBytes(6).toString('hex').toUpperCase()
  if (memory) {
    local(key)
    const pending = memory.invites.get(key)
    if (pending && pending.until > now) return pending.code
    memory.invites.set(key, { code, until: now + DAY })
    return code
  }
  const [invite] = await sql<{code: string}>(`
    INSERT INTO public.aw_invites AS i (owner_key, code, expires_at) VALUES ($1, $2, $3)
    ON CONFLICT (owner_key) DO UPDATE SET
      code = CASE WHEN i.expires_at <= $4 THEN excluded.code ELSE i.code END,
      expires_at = CASE WHEN i.expires_at <= $4 THEN excluded.expires_at ELSE i.expires_at END
    RETURNING code`, [key, code, new Date(now + DAY).toISOString(), new Date(now).toISOString()])
  return invite.code
}

export async function acceptInvite(id: string, input: string, now = Date.now()) {
  const key = profileKey(id)
  const code = input.toUpperCase().replace(/[ -]/g, '')
  const invalid = 'That code expired or was already used. Ask for a new one.'
  const own = 'That’s your own code. Send it to a friend.'
  const full = 'One of you already has 50 friends.'
  if (!/^[A-F0-9]{12}$/.test(code)) throw new SocialError('Enter all 12 characters of the friend code.')
  if (memory) {
    const owner = [...memory.invites].find(([, item]) => item.code === code && item.until > now)?.[0]
    if (!owner) throw new SocialError(invalid)
    if (owner === key) throw new SocialError(own)
    const a = local(key), b = local(owner)
    if (a.friends.size >= LIMIT || b.friends.size >= LIMIT) throw new SocialError(full)
    memory.invites.delete(owner)
    a.friends.add(owner)
    b.friends.add(key)
    return
  }
  const [row] = await sql<{result: string}>('SELECT public.aw_accept_invite($1, $2, $3) AS result',
    [key, code, new Date(now).toISOString()])
  if (row.result !== 'ok') throw new SocialError(row.result === 'self' ? own : row.result === 'full' ? full : invalid)
}

export async function removeFriend(id: string, other: string) {
  if (!/^[a-f0-9]{32}$/.test(other)) throw new SocialError('Invalid player.')
  const key = profileKey(id)
  if (memory) {
    if (local(key).friends.delete(other)) local(other).friends.delete(key)
    return
  }
  await sql('DELETE FROM public.aw_friendships WHERE first_key = $1 AND second_key = $2', [key, other].sort())
}

type Player = { key: string; me: boolean; name: string; result: Result | null }

export async function friendBoard(id: string, day = today()) {
  const me = profileKey(id)
  let players: Player[]
  if (memory) {
    const unlocked = local(me).scores.has(day)
    players = [me, ...local(me).friends].map(key => ({
      key, me: key === me, name: local(key).name, result: unlocked ? local(key).scores.get(day) ?? null : null,
    }))
  } else {
    // Mask results in the database query itself. A locked board contains
    // neither friends' scores nor information about who already finished.
    players = await sql<Player>(`
      WITH peers AS (
        SELECT $1::text AS profile_key
        UNION ALL SELECT CASE WHEN first_key = $1 THEN second_key ELSE first_key END
          FROM public.aw_friendships WHERE first_key = $1 OR second_key = $1
      )
      SELECT p.profile_key AS key, p.profile_key = $1 AS me, p.name,
        CASE WHEN s.day IS NOT NULL THEN json_build_object('day',s.day,'won',s.won,'guesses',s.guesses,'points',s.points) END AS result
      FROM peers JOIN public.aw_profiles p USING (profile_key)
      LEFT JOIN public.aw_daily_results s ON s.profile_key = p.profile_key AND s.day = $2
        AND EXISTS (SELECT 1 FROM public.aw_daily_results WHERE profile_key = $1 AND day = $2)`,
      [me, day])
  }
  const unlocked = players.some(player => player.me && !!player.result)
  players.sort((a, b) => Number(!!b.result) - Number(!!a.result)
    || Number(!!b.result?.won) - Number(!!a.result?.won)
    || (b.result?.points ?? 0) - (a.result?.points ?? 0)
    || a.name.localeCompare(b.name))
  return { day, unlocked, players }
}

export async function accountOverview(page: number) {
  const size = 20, start = page * size
  if (memory) {
    return { total: memory.profiles.size, recent: [...memory.profiles.values()].sort((a,b) => b.created - a.created)
      .slice(start, start + size).map(({ name, created, scores }) => ({ name, created, played: scores.size })) }
  }
  const [overview] = await sql<{ total: number; recent: { name: string; created: number; played: number }[] }>(`
    SELECT count(*)::int AS total, (SELECT coalesce(json_agg(r), '[]') FROM (
      SELECT name, floor(extract(epoch FROM created_at) * 1000)::bigint AS created,
        (SELECT count(*)::int FROM public.aw_daily_results s WHERE s.profile_key = p.profile_key) AS played
      FROM public.aw_profiles p ORDER BY created_at DESC, profile_key LIMIT $1 OFFSET $2
    ) r) AS recent FROM public.aw_profiles`, [size, start])
  return overview
}
