import 'server-only'
import { cookies } from 'next/headers'
import { today } from './days.ts'
import { dealDaily, type Game } from './game.ts'
import { seal, unseal } from './secret.ts'

const PRODUCTION = process.env.NODE_ENV === 'production'
const COOKIE = PRODUCTION ? '__Host-angry' : 'angry'

/** The game in the player's cookie, or today's word if there is none from today. */
export async function loadGame(): Promise<Game> {
  const token = (await cookies()).get(COOKIE)?.value
  const game = token ? (unseal(token) as Game | null) : null
  return game?.day === today() ? game : dealDaily()
}

// shortcut: a player can restore an old cookie to take back a guess. The leaderboard has no names, so all that buys
// is a better bar on it. Keep games in Redis instead of the cookie if that ever matters.
export async function saveGame(game: Game) {
  const jar = await cookies()
  jar.set(COOKIE, seal(game), {
    httpOnly: true,
    secure: PRODUCTION,
    sameSite: 'strict',
    path: '/',
    maxAge: 60 * 60 * 24,
  })
}
