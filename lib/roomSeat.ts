import 'server-only'
import { randomBytes } from 'node:crypto'
import type { PartyActivity } from './activity.ts'
import { act, ROOM_LASTS, type RatingContext } from './party.ts'
import { resolveRatingId } from './ranking.ts'
import type { PartyMove, PartyView, Seat } from './types.ts'

const production = process.env.NODE_ENV === 'production'
const cookieName = (handle: string) => (production ? '__Secure-' : '') + 'hh-seat-' + handle
const options = { path: '/api/party', httpOnly: true, secure: production, sameSite: 'strict' as const }
type Jar = {
  get: (name: string) => { value: string } | undefined
  set: (name: string, value: string, flags: { path: string; httpOnly: boolean; secure: boolean; sameSite: 'strict' | 'lax'; maxAge: number }) => unknown
}

/** A tab selects its public seat ID. Only the matching HTTP-only cookie can
 * vouch for it, including when the browser holds several seats in one room. */
export function roomWatcher(id: string | null, cookies: { name: string; value: string }[]) {
  if (!id || !/^[0-9a-f]{8}$/.test(id)) return
  const proofs = new Set(cookies.filter(c => c.name.startsWith(cookieName(''))).map(c => c.value))
  return { id, proofs }
}

/** The per-tab handle selects a cookie. Neither the response JSON nor tab storage
 * contains the room credential, even if a previous Daily document is restored. */
type MoveResult = { view?: PartyView; seat?: Seat; activity?: PartyActivity } | null
export async function roomMove(move: Extract<PartyMove, { type: 'draft' }>, jar: Jar): Promise<{ activity?: PartyActivity } | null>
export async function roomMove(move: Exclude<PartyMove, { type: 'draft' }>, jar: Jar): Promise<{ view: PartyView; seat?: Seat; activity?: PartyActivity } | null>
export async function roomMove(move: PartyMove, jar: Jar): Promise<MoveResult>
export async function roomMove(move: PartyMove, jar: Jar): Promise<MoveResult> {
  const existingRank = move.type === 'draft' ? null : await resolveRatingId(jar, false)
  const rating: RatingContext = {
    id: existingRank,
    ensure: () => resolveRatingId(jar, true),
  }

  if ('token' in move) {
    const name = cookieName(move.token)
    const secret = jar.get(name)?.value
    if (!secret) return null
    if (move.type === 'draft') {
      await act({ ...move, token: secret })
      return {}
    }
    const { view, activity } = await act({ ...move, token: secret }, undefined, rating)
    if (move.type === 'leave') jar.set(name, '', { ...options, maxAge: 0 })
    else jar.set(name, secret, { ...options, maxAge: ROOM_LASTS })
    return { view, activity }
  }

  const { view, seat } = await act(move, undefined, rating)
  if (!seat) throw new Error('Missing room seat')
  const handle = randomBytes(16).toString('hex')
  jar.set(cookieName(handle), seat.token, { ...options, maxAge: ROOM_LASTS })
  return { view, seat: { code: seat.code, id: seat.id, token: handle } }
}
