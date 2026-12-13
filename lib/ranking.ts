import 'server-only'
import { randomBytes } from 'node:crypto'
import { getAccount } from './auth.ts'
import { profileKey } from './db.ts'
import { flexFor, MIN_RATING, STARTING_RATING, tierFor, type RankedEntry, type RankFlex, type RankProfile, type RatedSummary, type RatingChange } from './rankTiers.ts'
import { hasRedis, redis } from './redis.ts'
import { seal, unseal } from './secret.ts'

const PRODUCTION = process.env.NODE_ENV === 'production'
const COOKIE = PRODUCTION ? '__Secure-hh-rank' : 'hh-rank'
const COOKIE_MAX_AGE = 365 * 86_400
const COOKIE_OPTIONS = { path: '/', httpOnly: true, secure: PRODUCTION, sameSite: 'lax' as const }

const RANK_ZSET = 'hothead:ranks'
const RANK_META = 'hothead:rank:meta'
const TOP_LIMIT = 25

type StoredRank = {
  name: string
  rating: number
  peak: number
  games: number
  wins: number
  streak?: number
  updatedAt: number
}

type Jar = {
  get: (name: string) => { value: string } | undefined
  set: (name: string, value: string, flags: typeof COOKIE_OPTIONS & { maxAge: number }) => unknown
}

// Share dev ratings across Next.js route modules.
const devRanks = ((globalThis as { hotHeadRanks?: Map<string, StoredRank> }).hotHeadRanks ??= new Map())

/** Reset in-memory dev ratings (used by unit tests). */
export function clearLocalRanks() {
  devRanks.clear()
}

const isGuestId = (value: unknown): value is string => typeof value === 'string' && /^guest:[0-9a-f]{32}$/.test(value)

/** Resolve the caller's server-side rating identity (signed-in account or signed guest cookie). */
export async function resolveRatingId(jar: Jar, issueGuest = false): Promise<string | null> {
  const account = await getAccount()
  if (account) return 'acct:' + profileKey(account.id)
  const raw = jar.get(COOKIE)?.value
  const existing = raw ? unseal(raw) : null
  if (isGuestId(existing)) return existing
  if (!issueGuest) return null
  const created = 'guest:' + randomBytes(16).toString('hex')
  jar.set(COOKIE, seal(created), { ...COOKIE_OPTIONS, maxAge: COOKIE_MAX_AGE })
  return created
}

export async function getStoredRank(ratingId: string): Promise<StoredRank | null> {
  if (!hasRedis) return devRanks.get(ratingId) ?? null
  const [raw] = await redis(['HGET', RANK_META, ratingId])
  if (typeof raw !== 'string') return null
  try {
    return JSON.parse(raw) as StoredRank
  } catch {
    return null
  }
}

export type RankSnapshot = {
  rating: number
  winStreak: number
  rankFlex?: RankFlex
}

export async function getRankSnapshot(ratingId: string | null | undefined): Promise<RankSnapshot> {
  if (!ratingId) return { rating: STARTING_RATING, winStreak: 0 }
  const stored = await getStoredRank(ratingId)
  if (!stored) return { rating: STARTING_RATING, winStreak: 0 }
  return {
    rating: stored.rating,
    winStreak: stored.streak ?? 0,
    rankFlex: flexFor(stored.peak, stored.games),
  }
}

export async function getRatingNumber(ratingId: string | null | undefined): Promise<number> {
  return (await getRankSnapshot(ratingId)).rating
}

export async function getRankProfile(ratingId: string | null): Promise<RankProfile> {
  if (!ratingId) {
    return { rating: STARTING_RATING, peak: STARTING_RATING, games: 0, wins: 0, streak: 0, tier: tierFor(STARTING_RATING), rank: null }
  }
  const stored = await getStoredRank(ratingId)
  if (!stored || stored.games === 0) {
    return { rating: STARTING_RATING, peak: STARTING_RATING, games: 0, wins: 0, streak: 0, tier: tierFor(STARTING_RATING), rank: null }
  }
  let rank: number | null = null
  if (hasRedis) {
    const [pos] = await redis(['ZREVRANK', RANK_ZSET, ratingId])
    if (typeof pos === 'number') rank = pos + 1
  } else {
    const sorted = [...devRanks.entries()]
      .filter(([, r]) => r.games > 0)
      .sort((a, b) => b[1].rating - a[1].rating || b[1].wins - a[1].wins || a[0].localeCompare(b[0]))
    const idx = sorted.findIndex(([id]) => id === ratingId)
    if (idx >= 0) rank = idx + 1
  }
  const flex = flexFor(stored.peak, stored.games)
  return {
    rating: stored.rating,
    peak: stored.peak,
    games: stored.games,
    wins: stored.wins,
    streak: stored.streak ?? 0,
    tier: tierFor(stored.rating),
    ...(flex ? { flex } : {}),
    rank,
  }
}

export async function topRanked(limit = TOP_LIMIT): Promise<RankedEntry[]> {
  if (!hasRedis) {
    return [...devRanks.entries()]
      .filter(([, r]) => r.games > 0)
      .sort((a, b) => b[1].rating - a[1].rating || b[1].wins - a[1].wins || a[0].localeCompare(b[0]))
      .slice(0, limit)
      .map(([, r], i) => ({
        rank: i + 1,
        name: r.name,
        rating: r.rating,
        tier: tierFor(r.rating),
        wins: r.wins,
        games: r.games,
        ...(r.streak && r.streak >= 3 ? { streak: r.streak } : {}),
      }))
  }
  const [ids] = await redis(['ZREVRANGE', RANK_ZSET, 0, limit - 1])
  const list = Array.isArray(ids) ? (ids as string[]) : []
  if (!list.length) return []
  const [raws] = await redis(['HMGET', RANK_META, ...list])
  const metas = Array.isArray(raws) ? (raws as (string | null)[]) : []
  const out: RankedEntry[] = []
  for (let i = 0; i < list.length; i++) {
    const raw = metas[i]
    if (typeof raw !== 'string') continue
    try {
      const r = JSON.parse(raw) as StoredRank
      if (!r.games) continue
      out.push({
        rank: out.length + 1,
        name: r.name,
        rating: r.rating,
        tier: tierFor(r.rating),
        wins: r.wins,
        games: r.games,
        ...(r.streak && r.streak >= 3 ? { streak: r.streak } : {}),
      })
    } catch {
      // Skip malformed entry.
    }
  }
  return out
}

export type Competitor = {
  id: string
  ratingId?: string
  name: string
  rating: number
  games: number
  wins: number
  peak: number
  streak?: number
  won: boolean
  left: boolean
  /** Higher means survived longer. Winner gets Infinity. */
  outOrder: number
  solves: number
  passes: number
}

/** Pure pairwise multiplayer Elo calculation for 2 to 8 players. */
export function computeMultiplayerElo(competitors: readonly Competitor[]): Record<string, RatingChange> {
  const n = competitors.length
  if (n < 2) return {}

  // Sort best placement first: winner, then highest outOrder (survived longest), then solves, then passes.
  const ordered = [...competitors].sort((a, b) =>
    Number(b.won) - Number(a.won) ||
    b.outOrder - a.outOrder ||
    b.solves - a.solves ||
    b.passes - a.passes
  )

  const place = new Map<string, number>()
  ordered.forEach((c, idx) => place.set(c.id, idx))
  const brokeHotStreak = competitors.some(c => !c.won && (c.streak ?? 0) >= 3)

  const changes: Record<string, RatingChange> = {}
  for (const a of competitors) {
    let scoreDiff = 0
    const rankA = place.get(a.id)!
    for (const b of competitors) {
      if (a.id === b.id) continue
      const rankB = place.get(b.id)!
      const expected = 1 / (1 + 10 ** ((b.rating - a.rating) / 400))
      const actual = rankA < rankB ? 1 : rankA > rankB ? 0 : 0.5
      scoreDiff += actual - expected
    }
    const k = a.games < 10 ? 40 : 24
    let delta = Math.round((k * scoreDiff) / (n - 1))
    // Reward a real victory with at least +2, and never reward an early quitter.
    if (a.won && delta < 2) delta = 2
    const bounty = a.won && brokeHotStreak ? 5 : 0
    delta += bounty
    if (a.left && !a.won && delta > 0) delta = 0
    const after = Math.max(MIN_RATING, a.rating + delta)
    const actualDelta = after - a.rating
    const beforeTier = tierFor(a.rating)
    const afterTier = tierFor(after)
    changes[a.id] = {
      id: a.id,
      before: a.rating,
      after,
      delta: actualDelta,
      ...(afterTier.min > beforeTier.min ? { promoted: afterTier.id } : {}),
      ...(bounty ? { bounty } : {}),
    }
  }
  return changes
}

export type MatchPlayerForRating = {
  id: string
  ratingId?: string
  name: string
  won: boolean
  left: boolean
  outOrder: number
  solves: number
  passes: number
}

/**
 * Load current server-side ratings for all seats, compute Elo changes, and
 * return both the summary to attach to the room and a commit function to run
 * ONLY after the room CAS succeeds.
 */
export async function prepareRatedSettlement(players: readonly MatchPlayerForRating[], now = Date.now()): Promise<{
  summary: RatedSummary
  nextMeta?: Record<string, { winStreak: number; rankFlex?: RankFlex }>
  commit: () => Promise<void>
}> {
  if (players.length < 2) {
    return { summary: { settled: false, reason: 'Need at least 2 players for a ranked match.', changes: {} }, commit: async () => {} }
  }
  const ids = players.map(p => p.ratingId).filter((id): id is string => !!id)
  const unique = new Set(ids)
  if (ids.length !== players.length) {
    return { summary: { settled: false, reason: 'Missing rating profile. Match unranked.', changes: {} }, commit: async () => {} }
  }
  if (unique.size < players.length) {
    return { summary: { settled: false, reason: 'Same player in multiple seats. Match unranked.', changes: {} }, commit: async () => {} }
  }

  const storedList = await Promise.all(players.map(p => getStoredRank(p.ratingId!)))
  const competitors: Competitor[] = players.map((p, i) => {
    const s = storedList[i]
    return {
      ...p,
      rating: s?.rating ?? STARTING_RATING,
      games: s?.games ?? 0,
      wins: s?.wins ?? 0,
      peak: s?.peak ?? STARTING_RATING,
      streak: s?.streak ?? 0,
    }
  })

  const changes = computeMultiplayerElo(competitors)
  const updates: { ratingId: string; record: StoredRank }[] = competitors.map((c) => {
    const change = changes[c.id]
    const nextRating = change.after
    const nextStreak = c.won ? (c.streak ?? 0) + 1 : 0
    return {
      ratingId: c.ratingId!,
      record: {
        name: c.name,
        rating: nextRating,
        peak: Math.max(c.peak, nextRating),
        games: c.games + 1,
        wins: c.wins + (c.won ? 1 : 0),
        streak: nextStreak,
        updatedAt: now,
      },
    }
  })

  const nextMeta: Record<string, { winStreak: number; rankFlex?: RankFlex }> = {}
  competitors.forEach((c, i) => {
    const rec = updates[i].record
    nextMeta[c.id] = { winStreak: rec.streak ?? 0, rankFlex: flexFor(rec.peak, rec.games) }
  })

  const commit = async () => {
    if (!hasRedis) {
      for (const { ratingId, record } of updates) devRanks.set(ratingId, record)
      return
    }
    const commands: (string | number)[][] = []
    for (const { ratingId, record } of updates) {
      commands.push(['ZADD', RANK_ZSET, record.rating, ratingId])
      commands.push(['HSET', RANK_META, ratingId, JSON.stringify(record)])
    }
    await redis(...commands)
  }

  return { summary: { settled: true, changes }, nextMeta, commit }
}
