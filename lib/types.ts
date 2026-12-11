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
  /** The guess was itself an angry word, so it scored. */
  angry: boolean
}

export type ScoreLine = { label: string; points: number }

/** Everything the browser is allowed to know about a game. */
export type View = {
  day: string
  daily: boolean
  status: 'playing' | 'won' | 'lost'
  rows: Row[]
  score: ScoreLine[]
  /** What the word means. Null until the player asks for a hint or the game ends. */
  clue: string | null
  /** Null until the game is over. */
  answer: string | null
}

export type Move = { type: 'guess'; word: string } | { type: 'hint' } | { type: 'new' }
