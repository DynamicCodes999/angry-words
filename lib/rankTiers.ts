/** Client-safe Hot Head rank tiers, rating constants, and formatting helpers. */

export const STARTING_RATING = 1000
export const MIN_RATING = 100

export type RankTierId = 'calm' | 'mild' | 'steaming' | 'heated' | 'furious' | 'meltdown'
export type RankFlex = 'heated' | 'furious' | 'meltdown'

export type RankTier = {
  id: RankTierId
  name: string
  min: number
}

export const RANK_TIERS: readonly RankTier[] = [
  { id: 'calm', name: 'Calm', min: 0 },
  { id: 'mild', name: 'Mild', min: 950 },
  { id: 'steaming', name: 'Steaming', min: 1100 },
  { id: 'heated', name: 'Heated', min: 1250 },
  { id: 'furious', name: 'Furious', min: 1450 },
  { id: 'meltdown', name: 'Meltdown', min: 1700 },
]

export type RankProfile = {
  rating: number
  peak: number
  games: number
  wins: number
  streak: number
  tier: RankTier
  flex?: RankFlex
  rank: number | null
}

export type RankedEntry = {
  rank: number
  name: string
  rating: number
  tier: RankTier
  wins: number
  games: number
  streak?: number
}

export type RatingChange = {
  id: string
  before: number
  after: number
  delta: number
  promoted?: RankTierId
  bounty?: number
}

export type RatedSummary = {
  settled: boolean
  reason?: string
  changes: Record<string, RatingChange>
}

export function tierFor(rating: number): RankTier {
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (rating >= RANK_TIERS[i].min) return RANK_TIERS[i]
  }
  return RANK_TIERS[0]
}

/** Ranked-exclusive 3D cosmetic tier unlocked by reaching Heated / Furious / Meltdown peak Elo. */
export function flexFor(peak: number, games = 1): RankFlex | undefined {
  if (games <= 0) return undefined
  if (peak >= 1700) return 'meltdown'
  if (peak >= 1450) return 'furious'
  if (peak >= 1250) return 'heated'
  return undefined
}

/** Ranked turn clock starts at 30s and speeds up as your Elo climbs: 30s -> 25s (Heated) -> 20s (Furious) -> 15s (Meltdown). */
export function rankedTurnSeconds(rating: number): number {
  if (rating >= 1700) return 15
  if (rating >= 1450) return 20
  if (rating >= 1250) return 25
  return 30
}

export type PartyTrick = 'flip' | 'mirror' | 'blackout' | 'ink' | 'echo' | 'wingdings' | 'quake' | 'scramble' | 'blind' | 'tiny'

export type TrickTier = {
  label: string
  chance: number
  pool: readonly PartyTrick[]
}

/** Higher Ranked Elo unlocks harder Norm tricks and higher trigger odds. */
export function trickTierFor(rating: number): TrickTier {
  if (rating < 950) return { label: 'None', chance: 0, pool: [] }
  if (rating < 1100) return { label: 'Light', chance: 18, pool: ['blackout', 'echo', 'tiny'] }
  if (rating < 1250) return { label: 'Medium', chance: 32, pool: ['blackout', 'echo', 'flip', 'ink', 'quake', 'tiny'] }
  if (rating < 1450) return { label: 'Heavy', chance: 48, pool: ['blackout', 'echo', 'flip', 'ink', 'mirror', 'quake', 'blind', 'tiny'] }
  if (rating < 1700) return { label: 'Furious', chance: 65, pool: ['flip', 'ink', 'mirror', 'blackout', 'echo', 'quake', 'blind', 'scramble', 'tiny', 'wingdings'] }
  return { label: 'Meltdown', chance: 80, pool: ['flip', 'ink', 'mirror', 'quake', 'blind', 'scramble', 'wingdings', 'blackout', 'tiny'] }
}

export function matchRating(players: readonly { rating?: number }[]): number {
  if (!players.length) return STARTING_RATING
  const total = players.reduce((sum, p) => sum + (p.rating ?? STARTING_RATING), 0)
  return Math.round(total / players.length)
}

export function ratedTableLabel(seats: number): string {
  return seats === 2 ? '1V1' : `2–${seats}P`
}
