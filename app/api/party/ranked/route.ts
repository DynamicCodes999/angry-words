import { cookies } from 'next/headers'
import { isFlooding } from '@/lib/guard'
import { partyOn } from '@/lib/party'
import { getRankProfile, resolveRatingId, topRanked } from '@/lib/ranking'

export async function GET(request: Request) {
  if (!partyOn) return Response.json({ error: "playing with friends isn't on yet" }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  if (isFlooding(request, 'ranked', 60)) return Response.json({ error: 'yo chill. too many tries, wait a minute' }, { status: 429, headers: { 'Cache-Control': 'no-store' } })

  const ratingId = await resolveRatingId(await cookies(), false)
  const [me, top] = await Promise.all([getRankProfile(ratingId), topRanked()])
  return Response.json({ me, top }, { headers: { 'Cache-Control': 'no-store' } })
}
