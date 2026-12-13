import { candidates } from '@/lib/directory'
import { isFlooding } from '@/lib/guard'
import type { PublicRoom } from '@/lib/publicRooms'
import { redisOrDev } from '@/lib/redis'

const reply = (status: number, rooms: PublicRoom[] = []) => Response.json({ rooms }, {
  status, headers: { 'Cache-Control': 'private, no-store' },
})

export async function GET(request: Request) {
  if (!redisOrDev) return reply(503)
  if (isFlooding(request, 'rooms', 120)) return reply(429)
  try {
    const open = await candidates(Date.now())
    // An invite code still works after a room turns private. Never publish it.
    return reply(200, open.map(({ listing, host, count, settings }) => ({ listing, host, count, settings })))
  } catch {
    return reply(503)
  }
}
