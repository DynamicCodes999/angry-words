import 'server-only'
import { readOutfit } from './outfit.ts'
import { HECKLES } from './copy.ts'
import type { Move, PartyMove } from './types.ts'

const REQUESTS_PER_MINUTE = 60

let minute = 0
const counts = new Map<string, number>()

// shortcut: counts live in one server instance, add a Vercel Firewall rate limit rule once there is real traffic
/** Each `kind` of request has its own count. Hot Head checks in every second, and friends on one wifi share an address. */
export function isFlooding(request: Request, kind = 'play', perMinute = REQUESTS_PER_MINUTE) {
  const now = Math.floor(Date.now() / 60_000)
  if (now !== minute) {
    minute = now
    counts.clear()
  }
  const key = `${kind}:${ipOf(request)}`
  const count = (counts.get(key) ?? 0) + 1
  counts.set(key, count)
  return count > perMinute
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

export const isRoomCode = (code: unknown): code is string => typeof code === 'string' && /^[A-Z]{4}$/.test(code)

export function parsePartyMove(text: string): PartyMove | null {
  if (text.length > 300) return null
  try {
    const { type, code, token, name, word, line, letters, auto, outfit: raw } = JSON.parse(text)
    const outfit = readOutfit(raw)
    if (raw !== undefined && !outfit) return null
    const customization = outfit ? { outfit } : {}
    if (type === 'create' && typeof name === 'string' && name.length <= 40) return { type, name, ...customization }
    if (!isRoomCode(code)) return null
    if (type === 'join' && typeof name === 'string' && name.length <= 40) return { type, code, name, ...customization, ...(auto === true && { auto }) }
    if (typeof token !== 'string' || !/^[0-9a-f]{32}$/.test(token)) return null
    if (type === 'outfit' && outfit) return { type, code, token, outfit }
    if (type === 'start' || type === 'again' || type === 'leave') return { type, code, token }
    if (type === 'guess' && typeof word === 'string' && /^[a-z]{5}$/.test(word)) return { type, code, token, word }
    if (type === 'heckle' && Number.isInteger(line) && line >= 0 && line < HECKLES.length) return { type, code, token, line }
    if (type === 'draft' && typeof letters === 'string' && /^[a-z]{0,5}$/.test(letters)) return { type, code, token, letters }
  } catch {
    // Not JSON, so not a move.
  }
  return null
}
