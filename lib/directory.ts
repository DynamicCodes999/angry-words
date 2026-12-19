import 'server-only'
import { randomBytes } from 'node:crypto'
import type { Room } from './party.ts'
import type { PublicRoom } from './publicRooms.ts'
import { matchRating } from './rankTiers.ts'
import { hasRedis, redis } from './redis.ts'

export const ROOM_LASTS = 2 * 3_600
// Allow two missed 20-second host pings. Invite links outlive discovery.
const LEASE = 60_000
export const CHANGED = 'changed'
const INDEX = 'hothead:open'
const LIMIT = 32
type Candidate = PublicRoom & { code: string }

// Keep only this server-side card in the index. Never copy the room or its players.
function card(room: Room) {
  const { listing, code, settings, players } = room
  if (!listing || !settings?.public || room.status !== 'lobby' || players.length >= settings.seats) return ''
  const host = players.find(p => p.id === room.host && !p.left)
  if (!host) return ''
  const { seats, turnSeconds, lives, heartCap, pointsPerHeart, rated, map } = settings
  return JSON.stringify({
    listing, code, host: host.name, count: players.length,
    settings: { public: true, ...(rated ? { rated: true } : {}), ...(map ? { map } : {}), seats, turnSeconds, lives, heartCap, pointsPerHeart },
    ...(rated ? { rating: matchRating(players) } : {}),
  } satisfies Candidate)
}

// Separate route modules and development reloads need to see the same rooms.
type Entry = { saved: string; expires: number; card: string; pulse: number }
const rooms = ((globalThis as { hotHeadDirectory?: Map<string, Entry> }).hotHeadDirectory ??= new Map())

function prune() {
  const now = Date.now()
  // Writes move each room to the back, in expiry order.
  for (const [code, entry] of rooms) {
    if (entry.expires > now) break
    rooms.delete(code)
  }
}

export async function load(code: string): Promise<string | null> {
  if (!hasRedis) {
    prune()
    return rooms.get(code)?.saved ?? null
  }
  const [saved] = await redis(['GET', `room:${code}`])
  return saved as string | null
}

/** Only the server can turn a listing into an invite code. Prefer fuller lobbies among recent hosts. */
export async function candidates(now: number): Promise<Candidate[]> {
  let cards: string[]
  if (hasRedis) {
    const [recent] = await redis(['ZREVRANGEBYSCORE', INDEX, '+inf', '(' + (now - LEASE), 'LIMIT', 0, LIMIT])
    cards = recent as string[]
  } else {
    prune()
    cards = Array.from(rooms.values()).filter(e => e.card && e.pulse > now - LEASE)
      .sort((a, b) => b.pulse - a.pulse).slice(0, LIMIT).map(e => e.card)
  }
  return cards.map((raw): Candidate => JSON.parse(raw))
    .sort((a, b) => b.count - a.count || a.listing.localeCompare(b.listing))
}

/** A clicked listing can slip off the first page before the player joins.
 * The lookup lives only as long as the host pulse. The CAS still checks it. */
export async function findListing(listing: string, now: number) {
  if (hasRedis) {
    const [code] = await redis(['GET', `hothead:listing:${listing}`])
    return typeof code === 'string' ? [{ code, listing }] : []
  }
  prune()
  for (const [code, entry] of rooms) {
    if (entry.card && entry.pulse > now - LEASE && JSON.parse(entry.card).listing === listing) return [{ code, listing }]
  }
  return []
}

/** A private room becoming public gets a new handle. A full lobby keeps its handle and lease. */
export function save(code: string, before: string | null, room: Room, now: number, requireFresh = false, hostMove = false) {
  const previous: Room | null = before ? JSON.parse(before) : null
  if (room.settings?.public && room.status === 'lobby' && room.players.length) {
    room.listing = previous?.host === room.host && previous.listing ? previous.listing : randomBytes(16).toString('hex')
  } else {
    delete room.listing
  }
  // A visitor can advance the results timer. Only a host move or their next
  // verified heartbeat may advertise the returning lobby to strangers.
  const reopening = previous && previous.status !== 'lobby'
  const renew = !!room.listing && (!previous?.listing || previous.host !== room.host) && (!reopening || hostMove)
  return swap(code, before, room, now, previous ? card(previous) : '', renew, requireFresh)
}

/** Called only by a verified host stream. A late ping cannot republish an old room state. */
export async function renewListing(room: Room, now: number) {
  if (!room.listing || !room.settings?.public || room.status !== 'lobby') return false
  return swap(room.code, JSON.stringify(room), room, now, '', true, false)
}

// A seat and its directory change commit together. A separate short-lived host
// pulse lets a vacancy reopen a full room without giving guests the power to
// keep an abandoned room visible.
async function swap(code: string, before: string | null, room: Room, now: number,
  oldCard: string, renew: boolean, requireFresh: boolean) {
  if (requireFresh && !oldCard) return false
  const after = JSON.stringify(room)
  const next = card(room)
  if (!hasRedis) {
    prune()
    const entry = rooms.get(code)
    if ((entry?.saved ?? null) !== before) return false
    const last = entry?.pulse ?? -Infinity
    if (requireFresh && last <= now - LEASE) return false
    const pulse = !room.listing ? -Infinity : renew ? Math.max(last, now) : last
    // A heartbeat only updates discovery. It must not extend room retention.
    if (entry && before === after) {
      entry.pulse = pulse
      return true
    }
    rooms.delete(code)
    rooms.set(code, { saved: after, expires: Date.now() + ROOM_LASTS * 1000, card: next, pulse })
    return true
  }
  // A quick match can finish before the previous 60s lease expires. Scope it
  // to its listing, so a rematch cannot reuse that earlier host heartbeat.
  const keys = [`room:${code}`, INDEX, `hothead:host:${room.listing ?? code}`]
  if (renew) keys.push(`hothead:listing:${room.listing}`)
  const [saved] = await redis(['EVAL', SWAP, keys.length, ...keys,
    before ?? '', after, ROOM_LASTS, oldCard, next, now, now - LEASE, LEASE, Number(renew), Number(requireFresh), `party:${code}`, CHANGED, code])
  return saved === 1
}

const SWAP = `
if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end
local old, nextCard = ARGV[4], ARGV[5]
local now, cutoff = tonumber(ARGV[6]), tonumber(ARGV[7])
local renew, requireFresh = ARGV[9] == '1', ARGV[10] == '1'
if old ~= '' or nextCard ~= '' or renew then
  local pulse = tonumber(redis.call('GET', KEYS[3]))
  if requireFresh and (not pulse or pulse <= cutoff) then return 0 end
  if renew then
    pulse = math.max(now, pulse or now)
    if ARGV[1] == ARGV[2] then
      pulse = math.min(pulse, cutoff + redis.call('PTTL', KEYS[1]))
    end
    redis.call('SET', KEYS[3], pulse, 'PX', ARGV[8])
    redis.call('SET', KEYS[4], ARGV[13], 'PX', ARGV[8])
  end
  if old ~= '' then redis.call('ZREM', KEYS[2], old) end
  if nextCard ~= '' and pulse and pulse > cutoff then
    redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', ARGV[7])
    redis.call('ZADD', KEYS[2], pulse, nextCard)
    redis.call('PEXPIRE', KEYS[2], ARGV[8])
  end
end
if ARGV[1] ~= ARGV[2] then
  redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
  if ARGV[1] ~= '' then redis.call('PUBLISH', ARGV[11], ARGV[12]) end
end
return 1`
