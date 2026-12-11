import { today } from '@/lib/days'
import { isFlooding } from '@/lib/guard'
import { finishesOn, leaderboardOn } from '@/lib/leaderboard'

/** How everyone did on today's word. There are no names in it, just counts. */
export async function GET(request: Request) {
  if (!leaderboardOn) return Response.json(null)
  if (isFlooding(request)) return new Response(null, { status: 429 })
  const day = today()
  return Response.json({ day, finishes: await finishesOn(day) }, { headers: { 'Cache-Control': 'no-store' } })
}
