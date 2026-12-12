const DAY = 86_400_000

// shortcut: word #1 is Dec 11, 2026. Move it to launch day if the site goes live later.
export const FIRST_DAY = '2026-12-11'

/** Today's date in UTC, as YYYY-MM-DD. Everyone gets the new word at midnight UTC. */
export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10)

export const addDays = (day: string, days: number) => today(Date.parse(day) + days * DAY)

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)

/** The number people see and share, like "Angry Words #12". */
export const wordNumber = (day: string) => daysBetween(FIRST_DAY, day) + 1

export const untilNextWord = (now = Date.now()) => DAY - (now % DAY)
