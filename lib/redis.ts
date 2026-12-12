import 'server-only'

// Upstash names these UPSTASH_*, and Vercel's Redis add-on names them KV_*.
const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN

export const hasRedis = Boolean(REDIS_URL && REDIS_TOKEN)

/** Features that need Redis are off on the live site until it is connected. Development keeps things in memory. */
export const redisOrDev = hasRedis || process.env.NODE_ENV !== 'production'

/** Sends commands to Upstash's REST API, so there is no Redis client to install. */
export async function redis(...commands: (string | number)[][]) {
  const response = await fetch(`${REDIS_URL}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
    body: JSON.stringify(commands),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`Redis answered ${response.status}`)
  const replies: { result?: unknown; error?: string }[] = await response.json()
  return replies.map(({ result, error }) => {
    if (error) throw new Error(`Redis: ${error}`)
    return result
  })
}

/** Calls `heard` with every message published on `channel` until `signal` aborts or Upstash hangs up. */
export async function subscribe(channel: string, heard: (message: string) => void, signal: AbortSignal) {
  const response = await fetch(`${REDIS_URL}/subscribe/${channel}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, Accept: 'text/event-stream' },
    signal,
  })
  if (!response.ok || !response.body) throw new Error(`Redis answered ${response.status}`)

  // Upstash sends lines like "data: message,<channel>,<message>". The first one says it's listening.
  const prefix = `data: message,${channel},`
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let partial = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return
    const lines = (partial + value).split('\n')
    partial = lines.pop()!
    for (const line of lines.map((l) => l.replace(/\r$/, ''))) {
      if (line.startsWith(prefix)) heard(line.slice(prefix.length))
    }
  }
}
