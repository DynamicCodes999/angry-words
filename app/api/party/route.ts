import { isFlooding, isRoomCode, isSameOrigin, parsePartyMove } from '@/lib/guard'
import { Nope } from '@/lib/game'
import { act, isChange, listen, lookAt, partyOn } from '@/lib/party'

/** Platforms cut long requests off, so the stream ends itself first and the browser opens a new one. */
const STREAM_LASTS = 240_000
const PING_EVERY = 20_000

// shortcut: one open request per player, move to a realtime service (Ably, PartyKit) if rooms get busy
/**
 * Streams a room to one player as server-sent events: the whole room whenever it changes,
 * and each letter as whoever has Norm types it.
 */
export async function GET(request: Request) {
  if (!partyOn) return refuse(404, "playing with friends isn't on yet")
  if (isFlooding(request, 'watch', 60)) return refuse(429, 'yo chill. too many tries, wait a minute')

  const code = new URL(request.url).searchParams.get('code')
  if (!isRoomCode(code)) return refuse(400, 'that code is 4 letters')

  const done = new AbortController()
  const encoder = new TextEncoder()
  let stop = () => {}

  const stream = new ReadableStream({
    start(controller) {
      const write = (text: string) => {
        if (done.signal.aborted) return
        try {
          controller.enqueue(encoder.encode(text))
        } catch {
          stop()
        }
      }
      let wake: ReturnType<typeof setTimeout> | undefined
      let asked = 0

      async function refresh() {
        const mine = ++asked
        const seen = await lookAt(code!)
        // A newer look is already on its way.
        if (mine !== asked) return
        if (!seen) {
          write('event: gone\ndata: {}\n\n')
          return stop()
        }
        write(`data: ${JSON.stringify(seen.view)}\n\n`)
        clearTimeout(wake)
        if (seen.wakeAt) wake = setTimeout(refresh, seen.wakeAt - Date.now() + 30)
      }

      const ping = setInterval(() => write(': still here\n\n'), PING_EVERY)
      const end = setTimeout(() => stop(), STREAM_LASTS)
      stop = () => {
        if (done.signal.aborted) return
        done.abort()
        clearTimeout(wake)
        clearTimeout(end)
        clearInterval(ping)
        try {
          controller.close()
        } catch {
          // The browser already hung up.
        }
      }
      request.signal.addEventListener('abort', () => stop())

      listen(code!, (message) => (isChange(message) ? refresh() : write(`event: draft\ndata: ${message}\n\n`)), done.signal)
        .catch(() => {})
        .finally(() => stop())
      // How long the browser waits before reconnecting once this stream ends.
      write('retry: 1000\n\n')
      refresh().catch(() => stop())
    },
    cancel: () => stop(),
  })

  return new Response(stream, {
    // no-transform stops `next start` from gzipping the stream, which would hold events back.
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' },
  })
}

export async function POST(request: Request) {
  if (!partyOn) return refuse(404, "playing with friends isn't on yet")
  if (!isSameOrigin(request)) return refuse(403, 'something broke. reload the page')
  // Every letter the holder types is a request, and friends on one wifi share an address.
  if (isFlooding(request, 'party', 600)) return refuse(429, 'yo chill. too many tries, wait a minute')

  const move = parsePartyMove(await request.text())
  if (!move) return refuse(400, 'something broke. reload the page')

  try {
    return reply(200, await act(move))
  } catch (error) {
    if (error instanceof Nope) return refuse(422, error.message)
    throw error
  }
}

const refuse = (status: number, error: string) => reply(status, { error })

const reply = (status: number, body: object) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
