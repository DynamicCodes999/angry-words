import { cookies } from 'next/headers'
import { after } from 'next/server'
import { endPresence, recordParty, touchSeat } from '@/lib/activity'
import { ipOf, isFlooding, isRoomCode, isSameOrigin, parsePartyMove } from '@/lib/guard'
import { Nope } from '@/lib/game'
import { roomMove, roomWatcher } from '@/lib/roomSeat'
import { isChange, listen, lookAt, NicknameError, partyOn } from '@/lib/party'
import { createHumanPass, hasHumanPass, HUMAN_COOKIE, turnstileRequired, verifyTurnstile } from '@/lib/turnstile'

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

  const params = new URL(request.url).searchParams
  const code = params.get('code')
  if (!isRoomCode(code)) return refuse(400, 'that code is 4 letters')
  const watcher = roomWatcher(params.get('player'), (await cookies()).getAll())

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
      let keystroke: ReturnType<typeof setTimeout> | undefined
      let lastBotDraft = ''
      let asked = 0
      let online: string | undefined
      let authorized = false
      let pulse: (() => Promise<boolean>) | undefined
      let pulsedAt = 0
      const ownDraft = watcher ? `{"by":"${watcher.id}"` : ''

      async function refresh() {
        const mine = ++asked
        clearTimeout(keystroke)
        const now = Date.now()
        const seen = await lookAt(code!, now, watcher)
        // A newer look is already on its way.
        if (mine !== asked || done.signal.aborted) return
        if (online && !seen?.online) void endPresence(online)
        if (!seen?.authorized) {
          write('event: gone\ndata: {}\n\n')
          return stop()
        }
        if (seen.online && seen.online !== online) void touchSeat(seen.online)
        authorized = true
        online = seen.online
        pulse = seen.pulse
        if (!pulse) pulsedAt = 0
        else if (now - pulsedAt >= 10_000) {
          pulsedAt = now
          void pulse().catch(() => {})
        }
        write(`data: ${JSON.stringify(seen.view)}\n\n`)
        clearTimeout(wake)
        if (seen.wakeAt) wake = setTimeout(() => refresh().catch(stop), seen.wakeAt - Date.now() + 30)

        // The room clock still owns the submission. Stream only the prefix
        // that's due, without reading Redis or replaying old keys on reconnect.
        const typing = seen.typing
        const matchId = seen.view.matchId
        function typeNext() {
          if (!typing || mine !== asked || done.signal.aborted) return
          const step = typing(Date.now())
          if (!step) return
          if (step.draft) {
            const payload = JSON.stringify({ ...step.draft, matchId })
            if (payload !== lastBotDraft) write(`event: draft\ndata: ${payload}\n\n`)
            lastBotDraft = payload
          }
          if (step.nextAt !== undefined && !done.signal.aborted) {
            keystroke = setTimeout(typeNext, Math.max(1, step.nextAt - Date.now()))
          }
        }
        if (typing) typeNext()
        else lastBotDraft = ''
      }

      async function pingHost() {
        const current = pulse
        if (!current) return
        pulsedAt = Date.now()
        // A missed subscription update must not leave a host watching an old lobby.
        if (!await current() && pulse === current && !done.signal.aborted) await refresh()
      }

      const ping = setInterval(() => {
        write(': still here\n\n')
        if (online && !done.signal.aborted) void touchSeat(online)
        if (!done.signal.aborted) void pingHost().catch(stop)
      }, PING_EVERY)
      const end = setTimeout(() => stop(), STREAM_LASTS)
      stop = () => {
        if (done.signal.aborted) return
        done.abort()
        clearTimeout(wake)
        clearTimeout(keystroke)
        clearTimeout(end)
        clearInterval(ping)
        try {
          controller.close()
        } catch {
          // The browser already hung up.
        }
      }
      request.signal.addEventListener('abort', () => stop())

      listen(code!, (message) => {
        if (isChange(message)) return refresh().catch(stop)
        if (authorized && (!ownDraft || !message.startsWith(ownDraft))) write(`event: draft\ndata: ${message}\n\n`)
      }, done.signal)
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

  const rawText = await request.text()
  if (rawText.length > 3072) return refuse(400, 'something broke. reload the page')
  let turnstileToken: unknown
  let moveText = rawText
  if (rawText.includes('turnstileToken')) {
    try {
      const parsed = JSON.parse(rawText) as Record<string, unknown>
      turnstileToken = parsed.turnstileToken
      delete parsed.turnstileToken
      moveText = JSON.stringify(parsed)
    } catch {
      return refuse(400, 'something broke. reload the page')
    }
  }

  const move = parsePartyMove(moveText)
  if (!move) return refuse(400, 'something broke. reload the page')

  if (move.type === 'create' && isFlooding(request, 'host', 10)) return refuse(429, 'Wait a minute before creating another room.')
  if (!('token' in move) && move.type !== 'create' && isFlooding(request, 'join', 40)) {
    return refuse(429, 'Too many attempts. Try joining again in a minute.')
  }

  const jar = await cookies()
  const needsHuman = move.type === 'join' || move.type === 'quickplay' || move.type === 'ratedQuickplay' || move.type === 'publicJoin'
  let passedHuman = false
  if (needsHuman && turnstileRequired() && !hasHumanPass(jar.get(HUMAN_COOKIE)?.value)) {
    const clientIp = request.headers.get('cf-connecting-ip') ?? ipOf(request)
    const ok = await verifyTurnstile(turnstileToken, clientIp)
    if (!ok) return reply(403, { error: 'Complete the quick human check first.', field: 'turnstile' })
    passedHuman = true
  }

  try {
    const result = await roomMove(move, jar)
    if (!result) return refuse(401, 'Your seat expired. Allow game cookies and rejoin the room.')
    if (passedHuman) {
      const pass = createHumanPass()
      jar.set(pass.name, pass.value, pass.options)
    }
    const { activity, ...body } = result
    if (activity) {
      const acceptedAt = Date.now()
      after(() => recordParty(activity, acceptedAt))
    }
    return reply(200, body)
  } catch (error) {
    if (error instanceof NicknameError) return reply(422, { error: error.message, field: 'nickname' })
    if (error instanceof Nope) return refuse(422, error.message)
    throw error
  }
}

const refuse = (status: number, error: string) => reply(status, { error })

const reply = (status: number, body: object) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
