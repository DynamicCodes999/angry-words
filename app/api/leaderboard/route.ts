import { today } from '@/lib/days'
import { toView } from '@/lib/game'
import { isFlooding } from '@/lib/guard'
import { comparisonOn, dailyResult, finishesOn, leaderboardOn } from '@/lib/leaderboard'
import { loadGame } from '@/lib/session'

/** How everyone did on today's word. There are no names in it, just counts. */
export async function GET(request: Request) {
  if (!leaderboardOn) return Response.json(null)
  if (isFlooding(request)) return new Response(null, { status: 429 })
  const day = today()
  const game = await loadGame()
  const result = game.day === day ? dailyResult(game, toView(game)) : undefined
  const [finishes, comparison] = await Promise.all([
    finishesOn(day), comparisonOn(day, result).catch(() => undefined),
  ])
  return Response.json({ day, finishes, comparison }, { headers: { 'Cache-Control': 'private, no-store' } })
}
