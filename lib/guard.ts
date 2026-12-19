import 'server-only'
import { readOutfit } from './outfit.ts'
import { HECKLES } from './copy.ts'
import { readRoomSettings } from './roomSettings.ts'
import { isTrapId } from './shop.ts'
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
    const { type, word, call } = JSON.parse(text)
    if (call !== undefined && (!Number.isInteger(call?.row) || call.row < 0 || call.row >= 6 ||
      !Number.isInteger(call.at) || call.at < 0 || call.at > 4 ||
      typeof call.word !== 'string' || !/^[a-z]{5}$/.test(call.word))) return null
    const pick = call === undefined ? {} : { call: { row: call.row, at: call.at, word: call.word } }
    if (type === 'hint' || type === 'forfeit' || type === 'new') return { type }
    if (type === 'truth' || type === 'serum') return { type, ...pick }
    if (type === 'guess' && typeof word === 'string' && /^[a-z]{5}$/.test(word)) return { type, word, ...pick }
  } catch {
    // Not JSON, so not a move.
  }
  return null
}

export const isRoomCode = (code: unknown): code is string => typeof code === 'string' && /^[A-Z]{4}$/.test(code)

export function parsePartyMove(text: string): PartyMove | null {
  if (text.length > 512) return null
  try {
    const { type, code, token, name, word, line, trap, letters, auto, outfit: raw, settings: rules, listing, target, round, row, matchId } = JSON.parse(text)
    const outfit = readOutfit(raw)
    if (raw !== undefined && !outfit) return null
    if (auto !== undefined && typeof auto !== 'boolean') return null
    const settings = readRoomSettings(rules)
    if (rules !== undefined && (!settings || (type !== 'create' && type !== 'settings'))) return null
    if (type === 'create' || type === 'join' || type === 'quickplay' || type === 'playBots' || type === 'ratedQuickplay' || type === 'publicJoin') {
      if (typeof name !== 'string' || name.length > 40) return null
      const customization = outfit ? { outfit } : {}
      // Never publish a host who explicitly requested privacy in an older client.
      // Ask them to reload. Current clients edit settings only inside the lobby.
      if (type === 'create' && settings?.public === false) return null
      if (type === 'create') return { type, name, ...customization }
      const entrant = { name, ...customization, ...(auto === true && { auto }) }
      if (type === 'quickplay' || type === 'playBots' || type === 'ratedQuickplay') return { type, ...entrant }
      if (type === 'publicJoin') {
        if (typeof listing !== 'string' || !/^[0-9a-f]{32}$/.test(listing)) return null
        return { type, listing, ...entrant }
      }
      return isRoomCode(code) ? { type, code, ...entrant } : null
    }
    if (!isRoomCode(code)) return null
    if (typeof token !== 'string' || !/^[0-9a-f]{32}$/.test(token)) return null
    if (type === 'leave') return { type, code, token }
    if (matchId !== undefined && (typeof matchId !== 'string' || !/^[a-f0-9]{16}$/.test(matchId))) return null
    const seat = { code, token, ...(matchId !== undefined && { matchId }) }
    if (type === 'settings' && settings) return { type, ...seat, settings }
    if (type === 'outfit' && outfit) return { type, ...seat, outfit }
    if (type === 'start' || type === 'again' || type === 'addBot' || type === 'fillBots') return { type, ...seat }
    // Clients that send a match ID must include the full turn on gameplay moves.
    const timed = round !== undefined || row !== undefined
    if (!timed && matchId !== undefined) return null
    if (timed && (!Number.isSafeInteger(round) || round < 1 || !Number.isSafeInteger(row) || row < 0)) return null
    const turn = { ...seat, ...(timed && { round, row }) }
    if (type === 'truth' || type === 'serum' || type === 'clue') return { type, ...turn }
    if (type === 'mapAction') {
      if (matchId === undefined || typeof target !== 'string' || !/^[a-f0-9]{8}$/.test(target)) return null
      return { type, code, token, matchId, target, round, row }
    }
    if (type === 'guess' && typeof word === 'string' && /^[a-z]{5}$/.test(word)) {
      return { type, ...turn, word }
    }
    if (type === 'heckle' && Number.isInteger(line) && line >= 0 && line < HECKLES.length) {
      if (trap !== undefined && !isTrapId(trap)) return null
      if (!timed && target === undefined) return { type, code, token, line }
      if (!timed || typeof target !== 'string' || !/^[a-f0-9]{8}$/.test(target)) return null
      return { type, ...turn, line, ...(trap && trap !== 'duck' ? { trap } : {}), target }
    }
    if (type === 'draft' && typeof letters === 'string' && /^[a-z]{0,5}$/.test(letters)) {
      return { type, ...turn, letters }
    }
  } catch {
    // Not JSON, so not a move.
  }
  return null
}
