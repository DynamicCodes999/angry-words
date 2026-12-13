import { activePlayers } from '@/lib/activity'
import { isFlooding } from '@/lib/guard'

/** This public endpoint only returns a total, never rooms or seat IDs. */
export async function GET(request: Request) {
  if (isFlooding(request, 'online', 120)) {
    return Response.json({ active: null }, { status: 429, headers: { 'Cache-Control': 'no-store' } })
  }
  const active = await activePlayers()
  return Response.json({ active }, {
    headers: { 'Cache-Control': active === null ? 'no-store' : 'public, max-age=0, s-maxage=5' },
  })
}
