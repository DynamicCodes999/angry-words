import { after } from 'next/server'
import { getAccount } from '@/lib/auth'
import { recordSolo } from '@/lib/activity'
import { saveFinish } from '@/lib/social'
import { applyMove, caughtBluff, Nope, OffTheme, toView } from '@/lib/game'
import { ipOf, isFlooding, isSameOrigin, parseMove } from '@/lib/guard'
import { countFinish, dailyResult, leaderboardOn } from '@/lib/leaderboard'
import { loadGame, saveGame } from '@/lib/session'

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return refuse(403, 'something broke. reload the page')
  if (isFlooding(request)) return refuse(429, 'yo chill. too many tries, wait a minute')

  const move = parseMove(await request.text())
  if (!move) return refuse(400, 'something broke. reload the page')

  try {
    const current = await loadGame()
    // An old tab must never spend the first try or hint on a new puzzle.
    const expected = request.headers.get('x-angry-game')
    if (expected !== null && expected !== current.id) {
      return reply(409, { error: 'The puzzle changed. Loading your new board.', view: toView(current) })
    }
    const currentView = toView(current)
    // If a phone or stale tab still shows a playable board after the cookie finished, send back the real board so it resyncs cleanly.
    if (move.type !== 'new' && currentView.status !== 'playing') {
      return reply(409, { error: 'this round is over.', view: currentView })
    }
    const game = applyMove(current, move)
    const view = toView(game)
    if (caughtBluff(currentView, view, move)) game.caught = (current.caught ?? 0) + 1
    await saveGame(game)

    if (move.type === 'guess') {
      const acceptedAt = Date.now()
      after(() => recordSolo(view, acceptedAt))
    }
    if (move.type === 'guess' && game.daily && view.status !== 'playing') {
      // Auth can refresh its cookies here. Never turn a successful move
      // into a rejected guess if an optional service goes offline.
      try {
        const account = await getAccount()
        if (account) await saveFinish(account.id, view)
      } catch { console.warn('Daily account result could not be saved.') }
    }

    // Only completed boards count. Practice and forfeits are excluded.
    if (move.type === 'guess' && game.daily && view.status !== 'playing' && leaderboardOn) {
      const finish = view.status === 'won' ? view.rows.length - 1 : 6
      await countFinish(game.day, ipOf(request), finish, dailyResult(game, view)).catch(() => console.warn('Leaderboard not updated.'))
    }
    return reply(200, view)
  } catch (error) {
    if (error instanceof OffTheme) return reply(422, { error: error.message, suggestion: error.suggestion })
    if (error instanceof Nope) return refuse(422, error.message)
    throw error
  }
}

const refuse = (status: number, error: string) => reply(status, { error })

const reply = (status: number, body: object) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
