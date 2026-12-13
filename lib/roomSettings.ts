export type RoomSettings = {
  public: boolean
  seats: number
  turnSeconds: number
  lives: number
  heartCap: number
  pointsPerHeart: number
}

export const OPTIONS = {
  seats: [2, 3, 4, 5, 6, 7, 8],
  turnSeconds: [8, 10, 15, 20, 25, 30],
  lives: [1, 2, 3, 4, 5],
  heartCap: [1, 2, 3, 4, 5],
  pointsPerHeart: [300, 450, 600, 900, 1200],
} as const

// Existing rooms keep the same rules, including a full 20 seconds on each pass.
export const DEFAULT_SETTINGS: RoomSettings = {
  public: false, seats: 8, turnSeconds: 20, lives: 1, heartCap: 1, pointsPerHeart: 600,
}

export const HEART_POINTS = { pass: 50, angry: 100, solve: 250 } as const

/** Accept the complete set of choices only. A malformed edit must never publish a private room. */
export function readRoomSettings(input: unknown): RoomSettings | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  if (Object.keys(input).length !== Object.keys(DEFAULT_SETTINGS).length) return null
  const settings = input as RoomSettings
  if (!Object.hasOwn(settings, 'public') || typeof settings.public !== 'boolean') return null
  for (const key of Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]) {
    const choices: readonly number[] = OPTIONS[key]
    if (!Object.hasOwn(settings, key) || !choices.includes(settings[key])) return null
  }
  return settings.lives <= settings.heartCap ? { ...settings } : null
}
