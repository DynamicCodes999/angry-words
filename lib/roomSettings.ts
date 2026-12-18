export const MAPS = ['rooftop', 'volcano', 'boardroom'] as const
export type Arena = typeof MAPS[number]
export const MAP_NAMES: Record<Arena, string> = {
  rooftop: 'Rooftop', volcano: 'Volcano', boardroom: 'Boardroom',
}

export type RoomSettings = {
  public: boolean
  rated?: boolean
  /** Leave unset to rotate through all three locations, including in older rooms. */
  map?: Arena
  seats: number
  turnSeconds: number
  lives: number
  heartCap: number
  pointsPerHeart: number
}

export const OPTIONS = {
  seats: [2, 3, 4, 5, 6, 7, 8],
  turnSeconds: [8, 10, 15, 20, 30, 45, 60, 75],
  lives: [1, 2, 3, 4, 5],
  heartCap: [1, 2, 3, 4, 5],
  pointsPerHeart: [300, 450, 600, 900, 1200],
} as const

// Casual Hot Head defaults to 1m 15s (75s) of thinking time; hosts can lower it in Room settings.
export const DEFAULT_SETTINGS: RoomSettings = {
  public: false, seats: 8, turnSeconds: 75, lives: 1, heartCap: 1, pointsPerHeart: 600,
}

export function formatTurnTime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  const mins = Math.floor(seconds / 60)
  const rem = seconds % 60
  return rem ? `${mins}m ${rem}s` : `${mins}m`
}

/** Standard competitive ruleset for Ranked Hot Head matches (Best of 3, 30s starting clock). */
export const RATED_RULES = {
  turnSeconds: 30,
  lives: 2,
  heartCap: 2,
  pointsPerHeart: 600,
} as const

export function ratedSettings(seats = 2): RoomSettings {
  return { public: true, rated: true, seats, ...RATED_RULES }
}

export const HEART_POINTS = { pass: 50, angry: 100, solve: 250 } as const

const BASE_KEYS = new Set(Object.keys(DEFAULT_SETTINGS))

/** Accept the complete set of choices only. A malformed edit must never publish a private room. */
export function readRoomSettings(input: unknown): RoomSettings | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const keys = Object.keys(input)
  for (const key of keys) {
    if (!BASE_KEYS.has(key) && key !== 'rated' && key !== 'map') return null
  }
  const settings = input as RoomSettings
  if (!Object.hasOwn(settings, 'public') || typeof settings.public !== 'boolean') return null
  if (Object.hasOwn(settings, 'rated') && typeof settings.rated !== 'boolean') return null
  const map = Object.hasOwn(settings, 'map') ? settings.map : undefined
  if (Object.hasOwn(settings, 'map') && (!map || !MAPS.includes(map) || settings.rated)) return null
  for (const key of Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]) {
    const choices: readonly number[] = OPTIONS[key]
    if (!Object.hasOwn(settings, key) || !choices.includes(settings[key])) return null
  }
  if (settings.lives > settings.heartCap) return null
  if (settings.rated) {
    if (
      !settings.public ||
      settings.turnSeconds !== RATED_RULES.turnSeconds ||
      settings.lives !== RATED_RULES.lives ||
      settings.heartCap !== RATED_RULES.heartCap ||
      settings.pointsPerHeart !== RATED_RULES.pointsPerHeart
    ) return null
    return {
      public: true,
      rated: true,
      seats: settings.seats,
      turnSeconds: settings.turnSeconds,
      lives: settings.lives,
      heartCap: settings.heartCap,
      pointsPerHeart: settings.pointsPerHeart,
    }
  }
  return {
    public: settings.public,
    ...(map ? { map } : {}),
    seats: settings.seats,
    turnSeconds: settings.turnSeconds,
    lives: settings.lives,
    heartCap: settings.heartCap,
    pointsPerHeart: settings.pointsPerHeart,
  }
}
