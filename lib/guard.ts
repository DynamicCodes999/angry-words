import 'server-only'
import type { Move } from './types.ts'

const REQUESTS_PER_MINUTE = 60

let minute = 0
const counts = new Map<string, number>()

// shortcut: counts live in one server instance, add a Vercel Firewall rate limit rule once there is real traffic
export function isFlooding(request: Request) {
  const now = Math.floor(Date.now() / 60_000)
  if (now !== minute) {
    minute = now
    counts.clear()
  }
  const ip = ipOf(request)
  const count = (counts.get(ip) ?? 0) + 1
  counts.set(ip, count)
  return count > REQUESTS_PER_MINUTE
}

/** Vercel sets this header itself, so players cannot fake it. */
export const ipOf = (request: Request) => request.headers.get('x-real-ip') ?? 'unknown'

/** Stops other websites from making moves with a player's cookie. */
export function isSameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  return origin !== null && URL.canParse(origin) && new URL(origin).host === request.headers.get('host')
}

export function parseMove(text: string): Move | null {
  if (text.length > 100) return null
  try {
    const { type, word } = JSON.parse(text)
    if (type === 'hint' || type === 'new') return { type }
    if (type === 'guess' && typeof word === 'string' && /^[a-z]{5}$/.test(word)) return { type, word }
  } catch {
    // Not JSON, so not a move.
  }
  return null
}
