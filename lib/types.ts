import type { Outfit } from './outfit.ts'
import type { PartyTrick, RatedSummary, RankFlex } from './rankTiers.ts'
import type { Arena, RoomSettings } from './roomSettings.ts'
import type { TrapId } from './shop.ts'

/** The faces Norm makes. */
export type Look = 'mad' | 'happy' | 'laughing' | 'smug'

export type Mark = 'hit' | 'near' | 'miss'

/** A tile that lied, and the color it showed. */
export type Lie = { at: number; showed: Mark }

export type Row = {
  word: string
  marks: Mark[]
  /** How many tiles in this row are lying right now. */
  hiddenLies: number
  /** The tiles that were lying. Filled in once the next guess exposes them. */
  lies: Lie[]
  /** A themed guess earns points in solo play and a hot pass in a room. */
  angry: boolean
  /** English subtitle frequency of a submitted Daily guess. */
  rarity?: 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary'
  /** Who typed it, in Hot Head. */
  by?: string
}

export type ScoreLine = { label: string; points: number }

/** Everything the browser is allowed to know about a game. */
export type View = {
  /** UTC day in Daily, random round ID in practice. Independent of the answer. */
  id: string
  day: string
  daily: boolean
  status: 'playing' | 'won' | 'lost'
  rows: Row[]
  score: ScoreLine[]
  /** What the word means. Null until the player asks for a hint or the game ends. */
  clue: string | null
  /** Null until the game is over. */
  answer: string | null
  /** Secret wild letter on Wild Wednesday. Omitted until the game is over. */
  wild?: string
  /** Remaining lie-free guesses granted by a Truth Serum power-up. */
  honestLeft?: number
}

export type Move = (
  | { type: 'guess'; word: string }
  | { type: 'hint' } | { type: 'truth' } | { type: 'serum' } | { type: 'forfeit' } | { type: 'new' }
) & { call?: { row: number; at: number; word: string } }

/** Rubber duck's index in HECKLES. */
export const DUCK = 2

/** Casual bot turns have a shorter fuse than long human turns. Milliseconds. */
export const BOT_CLOCK = 8_000

/** Hot Head: friends pass Norm around until he blows up on someone. */
export type PartyPlayer = {
  outfit: Outfit
  id: string
  name: string
  out: boolean
  left: boolean
  solves: number
  passes: number
  lives: number
  /** Progress toward the next life. Zero at the cap or during knockout. */
  points: number
  /** Public Hot Head Elo rating shown in Ranked lobbies and matches. */
  rating?: number
  /** Active Ranked win streak (3+ displays fire on the 3D name tag). */
  winStreak?: number
  /** Ranked-exclusive 3D cosmetic tier unlocked by peak rating. */
  rankFlex?: RankFlex
  /** True for AI bot opponents in Casual Hot Head. */
  bot?: boolean
}

/** Everything a player in a Hot Head room is allowed to know. The word stays hidden until the round is over. */
export type PartyView = {
  code: string
  /** A fresh public identifier for every match, including rematches in the same seats. */
  matchId: string
  arena: Arena
  settings: RoomSettings
  status: 'lobby' | 'playing' | 'over'
  host: string
  players: PartyPlayer[]
  round: number
  rows: Row[]
  /** Who has Norm right now. Null between rounds. */
  holder: string | null
  /** Remaining server time on this turn, refreshed on each update. */
  turnMs: number | null
  /** How close he is to blowing up, from 0 to 6. */
  rage: number
  /** He is pretending to blow up. */
  faking: boolean
  /** The last pass went the other way around the room. */
  reversed: boolean
  /** Whoever has Norm gets their on-screen keyboard knocked into ABC order. */
  dropped: boolean
  /** Classic Angry Words typing trick Norm pulls on the active player (scales with Elo in Ranked). */
  trick?: PartyTrick
  /** What the word means. He lets it slip once he's mad enough. */
  clue: string | null
  /** Also revealed when a departure ends a match before the fuse blows. */
  finalWord?: string
  /** On a head-to-head solve, lostHeart identifies the opponent who lost a life. */
  ended: { how: 'boom' | 'solved'; who: string; answer: string; lostHeart?: string } | null
  /** Only the public break between rounds has a countdown. */
  nextRound: { inMs: number; first: string | null } | null
  /** A spectator tossed something at Norm. `line` picks from the heckles, `at` tells one yell from the next. */
  heckle: { from: string; line: number; at: number } | null
  /** Active trap on the current turn (duck bounce, ink bomb, cipher hex, or time thief). */
  duck?: { from: string; target: string; phase: 'armed' | 'bounced' | 'spent'; kind?: TrapId }
  /** Player IDs who have already spent their own personal trap this round. */
  usedTraps?: string[]
  /** The map hazard on this turn. Only the server chooses its effect. */
  mapAction?: { from: string; target: string; arena: Arena; revenge: boolean }
  /** Shared throw cooldown during and immediately after a map hazard. */
  mapCooldown?: boolean
  /** Eliminated players who have already taken revenge this match. */
  usedRevenge?: string[]
  /** Remaining lie-free turns in Casual Hot Head granted by Truth Serum. */
  honestTurns?: number
  winner: string | null
  /** Time left to read the results before this room returns to its lobby. */
  returnInMs?: number
  /** Settled Elo deltas after a Rated match finishes. */
  ratedResult?: RatedSummary
  /** Milliseconds until bots auto-fill an empty Casual Quickplay lobby. */
  botFillInMs?: number | null
}

/** The HTTP layer substitutes a per-tab cookie handle for the private room token. */
export type Seat = { code: string; id: string; token: string }

/** What whoever has Norm has typed so far. */
export type Draft = { by: string; letters: string; round: number; row: number; matchId?: string }

// Old tabs can finish their match without the new identifiers. New tabs
// identify the match as well as the turn, since rematches reuse seats.
type MatchSeat = Pick<Seat, 'code' | 'token'> & { matchId?: string }
type TurnSeat = MatchSeat & { round?: number; row?: number }

export type PartyMove =
  | { type: 'create'; name: string; outfit?: Outfit }
  | (MatchSeat & { type: 'settings'; settings: RoomSettings })
  | { type: 'quickplay'; name: string; outfit?: Outfit; auto?: boolean }
  | { type: 'playBots'; name: string; outfit?: Outfit; auto?: boolean }
  | { type: 'ratedQuickplay'; name: string; outfit?: Outfit; auto?: boolean }
  | { type: 'publicJoin'; listing: string; name: string; outfit?: Outfit; auto?: boolean }
  | { type: 'join'; code: string; name: string; outfit?: Outfit; auto?: boolean }
  | { type: 'leave'; code: string; token: string }
  | (MatchSeat & { type: 'outfit'; outfit: Outfit })
  | (MatchSeat & { type: 'start' | 'again' | 'addBot' | 'fillBots' })
  | (TurnSeat & { type: 'truth' | 'serum' | 'clue' })
  | (TurnSeat & { type: 'guess'; word: string })
  | (TurnSeat & { type: 'heckle'; line: number; trap?: TrapId; target?: string })
  | { type: 'mapAction'; code: string; token: string; matchId: string; target: string; round: number; row: number }
  | (TurnSeat & { type: 'draft'; letters: string })
