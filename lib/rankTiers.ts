/** Client-safe Hot Head rank tiers, rating constants, and formatting helpers. */

export const STARTING_RATING = 1000
export const MIN_RATING = 100

export type RankTierId = 'calm' | 'mild' | 'steaming' | 'heated' | 'furious' | 'meltdown'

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
  tier: RankTier
  rank: number | null
}

export type RankedEntry = {
  rank: number
  name: string
  rating: number
  tier: RankTier
  wins: number
  games: number
}

export type RatingChange = {
  id: string
  before: number
  after: number
  delta: number
  promoted?: RankTierId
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

export function ratedTableLabel(seats: number): string {
  return seats === 2 ? '1V1' : `2–${seats}P`
}
