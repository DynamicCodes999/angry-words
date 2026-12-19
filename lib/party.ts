import 'server-only'
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import type { PartyActivity } from './activity.ts'
import { botTyping, botWord, type BotInput } from './botTurn.ts'
import { CHANGED, candidates, findListing, load, renewListing, save } from './directory.ts'
import { DICTIONARY } from './dictionary.ts'
import { mark, markRow, Nope } from './game.ts'
import { blockedNickname, displayNickname } from './nickname.ts'
import { preset, type Outfit } from './outfit.ts'
import { getRankSnapshot, prepareRatedSettlement, type RankSnapshot } from './ranking.ts'
import { matchRating, rankedTurnSeconds, STARTING_RATING, trickTierFor, type PartyTrick, type RatedSummary, type RankFlex } from './rankTiers.ts'
import { hasRedis, redis, redisOrDev, subscribe } from './redis.ts'
import { DEFAULT_SETTINGS, HEART_POINTS, MAPS, ratedSettings, type RoomSettings } from './roomSettings.ts'
import { roll } from './secret.ts'
import { RANKED_TRAPS, type TrapId } from './shop.ts'
import { BOT_CLOCK, DUCK, type Draft, type PartyMove, type PartyView, type Seat } from './types.ts'
import { ANGRY_WORDS, CLUES, deck } from './words.ts'

export const partyOn = redisOrDev

// Heat, hints and fake-outs build across the whole round, independent of the turn clock.
const HEAT_MIN = 35_000
const HEAT_MAX = 60_000
/** How long everyone gets to look at the word before the next round. */
const BREAK = 6_000
const FAKE_OUT = 2_500
const HECKLE_SHOWS = 3_000
const BOT_FILL_DELAY = 10_000
// Older rooms without settings were never listed. Keep them and solo bot games private.
const PRIVATE_SETTINGS: RoomSettings = { ...DEFAULT_SETTINGS, public: false }

const BOT_NAMES = ['SaltBot', 'FumeBot', 'SpicyBot', 'RantBot', 'GrumpBot', 'CrankBot', 'BoilBot'] as const
export { ROOM_LASTS } from './directory.ts'
// No vowels, so a code can't spell anything.
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'

export type Player = {
  outfit?: Outfit
  id: string
  token: string
  name: string
  out: boolean
  left: boolean
  solves: number
  passes?: number
  lives?: number
  points?: number
  /** Server-only rating identity. Never included in PartyView. */
  ratingId?: string
  /** Public Hot Head Elo rating shown in Ranked rooms. */
  rating?: number
  /** Active Ranked win streak (3+ shows fire on the 3D name tag). */
  winStreak?: number
  /** Ranked-exclusive 3D cosmetic unlocked by peak rating. */
  rankFlex?: RankFlex
  /** Increasing elimination order (1 = first out). Used for 2-8 player Elo placements. */
  outOrder?: number
  /** True for AI bot opponents in Casual Hot Head. */
  bot?: boolean
}

export type RatingContext = {
  id?: string | null
  ensure?: () => Promise<string | null>
}

/** A room as the server keeps it. Anything random comes from `seed`, so every request works out the same fuse. */
export type Room = {
  code: string
  mapStart?: number
  settings?: RoomSettings
  listing?: string
  seed: string
  status: PartyView['status']
  host: string
  players: Player[]
  round: number
  answer: string
  guesses: { word: string; by: string }[]
  holder: string | null
  direction: 1 | -1
  reversed: boolean
  fuseLit: number
  turnEndsAt?: number
  /** Compatibility with seats saved before the 20-second clock. */
  safeUntil?: number
  ended: (NonNullable<PartyView['ended']> & { at: number }) | null
  heckle: PartyView['heckle']
  duck?: PartyView['duck']
  /** Player IDs who have already spent their personal trap this round. */
  usedTraps?: string[]
  /** Row indices exposed early by a Casual Truth Lens power-up. */
  exposed?: number[]
  /** Row indices kept 100% honest by Casual Truth Serum. */
  honestRows?: number[]
  /** Remaining lie-free turns granted by Casual Truth Serum. */
  honestTurns?: number
  /** Whether someone paid Heat to unlock the word's clue this round. */
  clueUnlocked?: boolean
  winner: string | null
  outCount?: number
  ratedResult?: RatedSummary
  /** When an empty Casual Quickplay lobby auto-fills with bots and starts. */
  botFillAt?: number
  /** Private, frozen when the bot receives Norm. Later power-ups cannot change its draft. */
  botInput?: BotInput
  /** When the active bot player submits its next guess. */
  botActAt?: number
}

const pendingReads = new Map<string, Promise<string | null>>()

/** Coalesce simultaneous read-only room loads on Redis so an 8-player room shares one GET. */
function loadShared(code: string) {
  if (!hasRedis) return load(code)
  const existing = pendingReads.get(code)
  if (existing) return existing
  const request = load(code).finally(() => pendingReads.delete(code))
  pendingReads.set(code, request)
  return request
}

/** What everyone in the room sees right now, and when that changes next on its own. Null if there is no such room. */
export async function lookAt(code: string, now = Date.now(), watcher?: { id: string; proofs: Set<string> }) {
  const saved = await loadShared(code)
  if (!saved) return null
  const before = JSON.parse(saved) as Room
  let room = catchUp(JSON.parse(saved), now)
  if ((before.botFillAt !== undefined || before.botActAt !== undefined || room.players.some(p => p.bot)) && JSON.stringify(room) !== saved) {
    if (await save(room.code, saved, room, now)) {
      if (!hasRedis) dev.news.emit(room.code, CHANGED)
    } else {
      const latest = await load(room.code)
      if (latest) room = catchUp(JSON.parse(latest), now)
    }
  }
  if (room.status === 'over' && room.settings?.rated && !room.ratedResult) {
    room = await settleRated(room, saved, now)
  }
  const seat = watcher && room.players.find(p => p.id === watcher.id && !p.left && watcher.proofs.has(p.token))
  const online = seat && room.status !== 'over' ? createHash('sha256').update(seat.token).digest('base64url') : undefined
  // A guest waiting in a lobby cannot keep an absent host in Quickplay.
  const pulse = seat?.id === room.host && room.status === 'lobby' && room.settings?.public
    ? (at = Date.now()) => renewListing(room, at)
    : undefined
  const typing = seat && room.botInput && room.holder && !room.ended && !room.settings?.rated
    ? botTyping(room.botInput, room.holder, room.round, room.guesses.length, room.botActAt, boomAt(room))
    : undefined
  return { view: toPartyView(room, now), wakeAt: wakeAt(room, now), online, authorized: !!seat, pulse, typing }
}

function matchPlayersForRating(room: Room) {
  return room.players.map((p) => ({
    id: p.id,
    ratingId: p.ratingId,
    name: p.name,
    won: room.winner === p.id,
    left: p.left,
    outOrder: room.winner === p.id ? Number.MAX_SAFE_INTEGER : (p.outOrder ?? 0),
    solves: p.solves,
    passes: p.passes ?? 0,
  }))
}

async function settleRated(room: Room, beforeSaved: string, now: number): Promise<Room> {
  const { summary, nextMeta, commit } = await prepareRatedSettlement(matchPlayersForRating(room), now)
  room.ratedResult = summary
  if (summary.settled) {
    for (const p of room.players) {
      const change = summary.changes[p.id]
      if (change) p.rating = change.after
      const meta = nextMeta?.[p.id]
      if (meta) {
        p.winStreak = meta.winStreak
        p.rankFlex = meta.rankFlex
      }
    }
  }
  if (await save(room.code, beforeSaved, room, now)) {
    if (summary.settled) await commit()
    if (!hasRedis) dev.news.emit(room.code, CHANGED)
    return room
  }
  const latest = await load(room.code)
  return latest ? catchUp(JSON.parse(latest), now) : room
}

/** Makes a move and saves it. A new player also gets back their seat. */
export async function act(move: Extract<PartyMove, { type: 'draft' }>, now?: number, rating?: RatingContext): Promise<{ activity?: PartyActivity }>
export async function act(move: Exclude<PartyMove, { type: 'draft' }>, now?: number, rating?: RatingContext): Promise<{ view: PartyView; seat?: Seat; activity?: PartyActivity }>
export async function act(move: PartyMove, now?: number, rating?: RatingContext): Promise<{ view?: PartyView; seat?: Seat; activity?: PartyActivity }>
export async function act(move: PartyMove, now = Date.now(), rating?: RatingContext): Promise<{ view?: PartyView; seat?: Seat; activity?: PartyActivity }> {
  let resolvedId: string | null | undefined = rating?.id
  const getRatingId = async (issue: boolean) => {
    if (resolvedId) return resolvedId
    if (issue && rating?.ensure) resolvedId = await rating.ensure()
    return resolvedId ?? null
  }

  if (move.type === 'create') {
    const ratingId = await getRatingId(false)
    const snap = ratingId ? await getRankSnapshot(ratingId) : undefined
    for (let tries = 0; tries < 8; tries++) {
      const player = newPlayer(move.name, [], move.outfit, false, ratingId, snap)
      const room = newRoom(newCode(), player)
      if (await save(room.code, null, room, now)) return { view: toPartyView(room, now), seat: seatOf(room, player) }
    }
    throw new Error('No free room code after 8 tries')
  }
  if (move.type === 'draft') return showDraft(move, now)
  if (move.type === 'playBots') return startBotRoom(move, now, getRatingId)
  if (move.type === 'quickplay' || move.type === 'publicJoin') return joinPublic(move, now, getRatingId)
  if (move.type === 'ratedQuickplay') return joinRatedQuickplay(move, now, getRatingId)

  // Two moves at once would erase each other, so a move only saves if the room hasn't changed since it was read.
  let submittedTurn: { round: number; row: number } | undefined
  for (let tries = 0; tries < 8; tries++) {
    const saved = await load(move.code)
    if (!saved) throw new Nope("that room's gone. start a new one")
    const room = catchUp(JSON.parse(saved), now)
    let player: Player | undefined
    if (move.type === 'join') {
      const ratingId = await getRatingId(!!room.settings?.rated)
      const snap = ratingId ? await getRankSnapshot(ratingId) : undefined
      player = newPlayer(move.name, room.players, move.outfit, move.auto, ratingId, snap)
    } else {
      player = room.players.find((p) => p.token === move.token)
    }
    if (!player || player.left) throw new Nope("you're not in this room. join it again")
    if (move.type === 'guess') {
      // Keep even a legacy submission on its first turn across a storage retry.
      // A duck can give the same player the next turn, too.
      submittedTurn ??= { round: move.round ?? room.round, row: move.row ?? room.guesses.length }
      checkTurn(room, submittedTurn)
    }
    const wasLobby = room.status === 'lobby'
    applyMove(room, player, move, now)
    // Ensure host switching a lobby to Rated has a server rating ID + live rating.
    if (move.type === 'settings' && room.settings?.rated && !player.ratingId) {
      const ratingId = await getRatingId(true)
      if (ratingId) {
        const snap = await getRankSnapshot(ratingId)
        player.ratingId = ratingId
        player.rating = snap.rating
        player.winStreak = snap.winStreak
        player.rankFlex = snap.rankFlex
      }
    }
    if ((move.type === 'start' || move.type === 'again') && room.settings?.rated) {
      await Promise.all(room.players.map(async (p) => {
        if (!p.ratingId) return
        const snap = await getRankSnapshot(p.ratingId)
        p.rating = snap.rating
        p.winStreak = snap.winStreak
        p.rankFlex = snap.rankFlex
      }))
      if (move.type === 'start' && room.status === 'playing') {
        // Re-sync initial turn clock to the refreshed high-Elo speed.
        room.turnEndsAt = now + turnLength(room)
      }
    }
    let commitRating: (() => Promise<void>) | undefined
    if (room.status === 'over' && room.settings?.rated && !room.ratedResult) {
      const settled = await prepareRatedSettlement(matchPlayersForRating(room), now)
      room.ratedResult = settled.summary
      if (settled.summary.settled) {
        for (const p of room.players) {
          const change = settled.summary.changes[p.id]
          if (change) p.rating = change.after
          const meta = settled.nextMeta?.[p.id]
          if (meta) {
            p.winStreak = meta.winStreak
            p.rankFlex = meta.rankFlex
          }
        }
        commitRating = settled.commit
      }
    }
    // Losing a race to throw shouldn't broadcast a duplicate or compete with a pass.
    const after = JSON.stringify(room)
    if (after === saved) return { view: toPartyView(room, now) }
    if (await save(room.code, saved, room, now)) {
      if (commitRating) await commitRating()
      if (!hasRedis) dev.news.emit(room.code, CHANGED)
      // A race can retry the move, and a second start can be a no-op.
      // Report only the transition that actually committed.
      const activity: PartyActivity | undefined = move.type === 'guess'
        ? { type: 'guess', word: move.word, solved: room.answer === move.word }
        : move.type === 'start' && wasLobby && room.status === 'playing' ? { type: 'start' } : undefined
      return { view: toPartyView(room, now), seat: move.type === 'join' ? seatOf(room, player) : undefined, activity }
    }
  }
  throw new Nope('too much going on. try that again')
}

/** Join an open Rated room, or create a public Rated 1v1 table waiting for a challenger. */
/** Join the closest-Elo open Ranked room, or create a public Ranked 1v1 table waiting for a challenger. */
async function joinRatedQuickplay(
  move: Extract<PartyMove, { type: 'ratedQuickplay' }>,
  now: number,
  getRatingId: (issue: boolean) => Promise<string | null>,
) {
  const name = checkedName(move.name)
  const ratingId = await getRatingId(true)
  const snap = ratingId ? await getRankSnapshot(ratingId) : undefined
  const myRating = snap?.rating ?? STARTING_RATING
  const open = (await candidates(now))
    .filter(c => c.settings.rated)
    .sort((a, b) =>
      Math.abs((a.rating ?? STARTING_RATING) - myRating) - Math.abs((b.rating ?? STARTING_RATING) - myRating) ||
      b.count - a.count ||
      a.listing.localeCompare(b.listing),
    )
  for (const { code, listing } of open) {
    for (let tries = 0; tries < 8; tries++) {
      const before = await load(code)
      if (!before) break
      const room: Room = JSON.parse(before)
      if (room.listing !== listing || room.status !== 'lobby' || !room.settings?.public || !room.settings.rated ||
        !room.players.length || room.players.length >= room.settings.seats) break
      if (room.players.some(p => p.name.toLowerCase() === name.toLowerCase())) break
      if (ratingId && room.players.some(p => p.ratingId === ratingId)) break
      const player = newPlayer(move.name, room.players, move.outfit, move.auto, ratingId, snap)
      room.players.push(player)
      if (!await save(code, before, room, now, true)) continue
      if (!hasRedis) dev.news.emit(code, CHANGED)
      return { view: toPartyView(room, now), seat: seatOf(room, player) }
    }
  }
  for (let tries = 0; tries < 8; tries++) {
    const player = newPlayer(move.name, [], move.outfit, move.auto, ratingId, snap)
    const room = newRoom(newCode(), player, ratedSettings(2))
    if (await save(room.code, null, room, now)) return { view: toPartyView(room, now), seat: seatOf(room, player) }
  }
  throw new Error('No free room code after 8 tries')
}

/** Instant 1-click Casual match against 2 clearly labeled bots. */
async function startBotRoom(
  move: Extract<PartyMove, { type: 'playBots' }>,
  now: number,
  getRatingId: (issue: boolean) => Promise<string | null>,
) {
  const ratingId = await getRatingId(false)
  const snap = ratingId ? await getRankSnapshot(ratingId) : undefined
  for (let tries = 0; tries < 8; tries++) {
    const player = newPlayer(move.name, [], move.outfit, move.auto, ratingId, snap)
    const room = newRoom(newCode(), player, { ...PRIVATE_SETTINGS })
    addBotsToRoom(room, 2)
    room.outCount = 0
    for (const p of room.players) Object.assign(p, { lives: DEFAULT_SETTINGS.lives, points: 0, outOrder: undefined })
    room.status = 'playing'
    startRound(room, now, player.id)
    if (await save(room.code, null, room, now)) return { view: toPartyView(room, now), seat: seatOf(room, player) }
  }
  throw new Error('No free room code after 8 tries')
}

/** Listings are hints, never authorization. Recheck the exact listing and
 * room rules on every retry, including when two players want the last seat. */
async function joinPublic(
  move: Extract<PartyMove, { type: 'quickplay' | 'publicJoin' }>,
  now: number,
  getRatingId: (issue: boolean) => Promise<string | null>,
) {
  const name = checkedName(move.name)
  const open = move.type === 'publicJoin'
    ? await findListing(move.listing, now)
    : (await candidates(now)).filter(c => !c.settings.rated)
  let duplicate = false
  for (const { code, listing } of open) {
    for (let tries = 0; tries < 8; tries++) {
      const before = await load(code)
      if (!before) break
      const room: Room = JSON.parse(before)
      if (room.listing !== listing || room.status !== 'lobby' || !room.settings?.public ||
        !room.players.length || room.players.length >= room.settings.seats) break
      if (room.players.some(p => p.name.toLowerCase() === name.toLowerCase())) {
        duplicate = true
        break
      }
      const ratingId = await getRatingId(!!room.settings.rated)
      const snap = ratingId ? await getRankSnapshot(ratingId) : undefined
      const player = newPlayer(move.name, room.players, move.outfit, move.auto, ratingId, snap)
      room.players.push(player)
      delete room.botFillAt
      if (!await save(code, before, room, now, true)) continue
      if (!hasRedis) dev.news.emit(code, CHANGED)
      return { view: toPartyView(room, now), seat: seatOf(room, player) }
    }
  }
  if (duplicate) throw new NicknameError('That name is taken. Try a different nickname.')
  if (move.type === 'quickplay') {
    const ratingId = await getRatingId(false)
    const snap = ratingId ? await getRankSnapshot(ratingId) : undefined
    for (let tries = 0; tries < 8; tries++) {
      const player = newPlayer(move.name, [], move.outfit, move.auto, ratingId, snap)
      const room = newRoom(newCode(), player)
      room.botFillAt = now + BOT_FILL_DELAY
      if (await save(room.code, null, room, now)) return { view: toPartyView(room, now), seat: seatOf(room, player) }
    }
    throw new Error('No free room code after 8 tries')
  }
  throw new Nope('That room is no longer open. Try another one.')
}

function checkTurn(room: Room, { round, row }: { round?: number; row?: number }) {
  if ((round !== undefined || row !== undefined) && (room.round !== round || room.guesses.length !== row)) {
    throw new Nope('That turn has ended.')
  }
}

/** Whoever has Norm shows everyone what they're typing. Nothing is saved. */
async function showDraft(move: Extract<PartyMove, { type: 'draft' }>, now: number) {
  const { code, token, letters } = move
  const saved = await loadShared(code)
  if (!saved) throw new Nope("that room's gone. start a new one")
  const room = catchUp(JSON.parse(saved), now)
  const player = room.players.find((p) => p.token === token)
  if (!player || room.holder !== player.id) throw new Nope("it's someone else's turn.")
  checkTurn(room, move)
  const draft: Draft = { by: player.id, letters, round: room.round, row: room.guesses.length }
  await tell(code, JSON.stringify(draft))
  return {}
}

export function applyMove(room: Room, player: Player, move: Exclude<PartyMove, { type: 'draft' | 'quickplay' | 'playBots' | 'ratedQuickplay' | 'publicJoin' }>, now: number) {
  const isHost = room.host === player.id
  const settings = room.settings ?? PRIVATE_SETTINGS
  switch (move.type) {
    case 'join':
      if (!room.players.length) throw new Nope("That room has closed.")
      if (room.status !== 'lobby') throw new Nope('wait for the host to open the next game')
      if (room.players.length >= settings.seats) throw new Nope(`room's full. ${settings.seats} max`)
      room.players.push(player)
      delete room.botFillAt
      return
    case 'settings':
      if (!isHost || player.left) throw new Nope('Only the host can change room settings.')
      if (room.settings?.rated) throw new Nope('Ranked rooms use fixed rules.')
      if (room.status !== 'lobby') throw new Nope('Change room settings between games.')
      if (move.settings.rated && room.players.some(p => p.bot)) throw new Nope('Bots are disabled in Ranked.')
      if (move.settings.seats < room.players.length) throw new Nope('Keep a seat for everyone already here.')
      room.settings = move.settings
      if (!move.settings.public) delete room.botFillAt
      return
    case 'outfit':
      if (room.status !== 'lobby') throw new Nope('Change your player between games.')
      player.outfit = move.outfit
      return
    case 'addBot':
      if (!isHost || room.status !== 'lobby') return
      if (room.settings?.rated) throw new Nope('Bots are disabled in Ranked.')
      if (room.players.length >= settings.seats) throw new Nope(`room's full. ${settings.seats} max`)
      addBotsToRoom(room, 1)
      delete room.botFillAt
      return
    case 'fillBots':
      if (!isHost || room.status !== 'lobby') return
      if (room.settings?.rated) throw new Nope('Bots are disabled in Ranked.')
      delete room.botFillAt
      if (room.players.length < 3) addBotsToRoom(room, Math.min(2, settings.seats - room.players.length))
      delete room.ratedResult
      room.outCount = 0
      for (const p of room.players) Object.assign(p, { lives: settings.lives, points: 0, outOrder: undefined })
      room.status = 'playing'
      startRound(room, now, player.id)
      return
    case 'start':
      if (!isHost || room.status !== 'lobby') return
      if (room.players.length < 2) throw new Nope('you need at least 2 people')
      delete room.botFillAt
      delete room.ratedResult
      room.outCount = 0
      for (const p of room.players) Object.assign(p, { lives: settings.lives, points: 0, outOrder: undefined })
      room.status = 'playing'
      startRound(room, now, room.players[roll(room.seed, 'first') % room.players.length].id)
      return
    case 'again':
      if (!isHost || room.status !== 'over') return
      if (room.settings?.rated) throw new Nope('Find a new Ranked match to play again.')
      delete room.ratedResult
      room.outCount = 0
      room.players = room.players.filter((p) => !p.left).map((p) => ({
        ...p, out: false, solves: 0, passes: 0, lives: settings.lives, points: 0, outOrder: undefined,
      }))
      // Continue the rotation on a rematch even though the round number resets.
      room.mapStart = (MAPS.indexOf(arenaFor(room)) + 1) % MAPS.length
      // A new seed deals new words and new fuses, so the next game starts over at round 1.
      Object.assign(room, { status: 'lobby', seed: randomUUID(), round: 0, guesses: [], holder: null, ended: null, heckle: null, winner: null })
      return
    case 'leave':
      return leave(room, player, now)
    case 'heckle':
      if (player.left || room.status !== 'playing' || room.ended || !room.holder || player.id === room.holder) return
      // A simultaneous throw loses the race quietly. The first is broadcast to everyone.
      if (room.heckle && now - room.heckle.at < HECKLE_SHOWS) return
      // Bind the trap to the turn the thrower saw, even on a storage retry.
      // Throws from older clients have no turn information and stay cosmetic.
      if (move.target !== undefined) {
        if (move.target !== room.holder || move.round !== room.round || move.row !== room.guesses.length) return
        if (move.line === DUCK) {
          const kind: TrapId = move.trap ?? 'duck'
          if (room.settings?.rated && !RANKED_TRAPS.has(kind)) throw new Nope('That trap is banned in Ranked.')
          if (room.usedTraps?.includes(player.id)) return
          if (room.duck?.phase === 'armed') return
          room.usedTraps = [...(room.usedTraps ?? []), player.id]
          if (kind === 'steal') {
            const currentEnd = boomAt(room)
            // A late throw must never give the holder extra time.
            room.turnEndsAt = Math.min(currentEnd, Math.max(now + 5_000, currentEnd - 4_000))
            room.duck = { from: player.id, target: room.holder, phase: 'spent', kind: 'steal' }
          } else {
            room.duck = { from: player.id, target: room.holder, phase: 'armed', ...(kind !== 'duck' ? { kind } : {}) }
          }
        }
      }
      room.heckle = { from: player.id, line: move.line, at: now }
      return
    case 'truth': {
      if (room.settings?.rated) throw new Nope('Power-ups are disabled in Ranked.')
      if (room.status !== 'playing' || room.ended) throw new Nope('Round is not active.')
      const last = room.guesses.length - 1
      if (last <= 0 || last >= 5 || room.honestRows?.includes(last) || room.exposed?.includes(last)) {
        throw new Nope('Nothing to expose on that row.')
      }
      room.exposed = [...(room.exposed ?? []), last]
      return
    }
    case 'serum': {
      if (room.settings?.rated) throw new Nope('Power-ups are disabled in Ranked.')
      if (room.status !== 'playing' || room.ended) throw new Nope('Round is not active.')
      const last = room.guesses.length - 1
      if (last > 0 && last < 5 && !room.exposed?.includes(last)) {
        room.exposed = [...(room.exposed ?? []), last]
      }
      room.honestTurns = (room.honestTurns ?? 0) + 3
      return
    }
    case 'clue': {
      if (room.settings?.rated) throw new Nope('Clues are disabled in Ranked.')
      if (room.status !== 'playing' || room.ended) throw new Nope('Round is not active.')
      if (room.clueUnlocked) return
      room.clueUnlocked = true
      return
    }
    case 'guess':
      return guess(room, player, move.word, now)
  }
}

function guess(room: Room, player: Player, word: string, now: number) {
  if (room.status !== 'playing' || room.ended) throw new Nope('hold up, next word is coming')
  if (room.holder !== player.id) throw new Nope("it's someone else's turn.")
  if (!DICTIONARY.has(word)) throw new Nope("that's not a word. try another.")
  if (room.guesses.some((g) => g.word === word)) throw new Nope('somebody already tried that one.')

  const guessIndex = room.guesses.length
  room.guesses.push({ word, by: player.id })
  if ((room.honestTurns ?? 0) > 0) {
    room.honestTurns = (room.honestTurns ?? 0) - 1
    room.honestRows = [...(room.honestRows ?? []), guessIndex]
  }
  const angry = ANGRY_WORDS.has(word)
  earnHeart(room, player, word === room.answer ? HEART_POINTS.solve : angry ? HEART_POINTS.angry : HEART_POINTS.pass)
  if (word === room.answer) {
    player.solves++
    delete room.duck
    room.ended = { how: 'solved', who: player.id, answer: room.answer, at: now }
    room.holder = null
    // In Ranked (Best of 3), solving a word wins the round and takes 1 life from your opponent.
    if (room.settings?.rated) {
      for (const other of room.players) {
        if (other.id === player.id || other.out) continue
        other.lives = Math.max(0, (other.lives ?? room.settings.lives) - 1)
        if (other.lives === 0) {
          other.out = true
          other.points = 0
          room.outCount = (room.outCount ?? 0) + 1
          other.outOrder = room.outCount
        }
      }
      if (alive(room).length < 2) finish(room)
    }
    return
  }
  // A hot pass sends Norm back the other way. Ordinary passes can still surprise you.
  player.passes = (player.passes ?? 0) + 1
  // Count the pass and keep its row, but send Norm back once with a fresh turn.
  if (!angry && room.duck?.phase === 'armed' && (room.duck.kind ?? 'duck') === 'duck' && room.duck.target === player.id) {
    room.duck.phase = 'bounced'
    room.reversed = false
    room.turnEndsAt = now + turnLength(room)
    scheduleBot(room, now)
    return
  }
  // A hot pass (angry word) reverses direction, but never twice in a row so Norm does not ping-pong two players.
  const reverse = angry && !room.reversed
  room.reversed = alive(room).length > 2 && reverse
  if (room.reversed) room.direction = room.direction === 1 ? -1 : 1
  passToNext(room, player.id, now)
}

/** Only valid, new guesses count. Extra points carry over until the player reaches the cap. */
function earnHeart(room: Room, player: Player, earned: number) {
  const settings = room.settings ?? PRIVATE_SETTINGS
  const lives = player.lives ?? settings.lives
  if (lives >= settings.heartCap) return
  const points = (player.points ?? 0) + earned
  player.lives = Math.min(settings.heartCap, lives + Math.floor(points / settings.pointsPerHeart))
  player.points = player.lives === settings.heartCap ? 0 : points % settings.pointsPerHeart
}

function passToNext(room: Room, from: string, now: number) {
  if (room.duck) room.duck.phase = 'spent'
  room.holder = nextAfter(room, from)
  if (!room.holder) {
    clearBot(room)
    return
  }
  room.turnEndsAt = now + turnLength(room)
  scheduleBot(room, now)
}

function leave(room: Room, player: Player, now: number) {
  if (room.status === 'lobby') room.players = room.players.filter((p) => p !== player)
  else {
    if (!player.out) {
      room.outCount = (room.outCount ?? 0) + 1
      player.outOrder = room.outCount
    }
    Object.assign(player, { out: true, left: true, lives: 0, points: 0 })
  }

  const stillHere = room.players.filter((p) => !p.left)
  const humansLeft = stillHere.filter((p) => !p.bot)
  if (!humansLeft.length && room.players.some(p => p.bot)) {
    if (room.status === 'lobby') room.players = []
    else finish(room)
    return
  }
  if (room.host === player.id && stillHere.length) room.host = (humansLeft[0] ?? stillHere[0]).id
  if (room.holder === player.id) passToNext(room, player.id, now)
  if (room.status === 'playing' && alive(room).length < 2) finish(room)
}

function addBotsToRoom(room: Room, count: number) {
  const settings = room.settings ?? PRIVATE_SETTINGS
  for (let i = 0; i < count; i++) {
    if (room.players.length >= settings.seats) break
    const taken = new Set(room.players.map(p => p.name.toLowerCase()))
    const name = BOT_NAMES.find(n => !taken.has(n.toLowerCase())) ?? `Bot${room.players.length + 1}`
    const used = new Set(room.players.map((p, idx) => p.outfit?.style ?? preset(idx).style))
    let styleIdx = 0
    while (used.has(styleIdx)) styleIdx++
    room.players.push({
      id: randomBytes(4).toString('hex'),
      token: randomBytes(16).toString('hex'),
      name,
      outfit: { ...preset(styleIdx), accent: (styleIdx % 3) + 1 },
      out: false,
      left: false,
      solves: 0,
      lives: settings.lives,
      points: 0,
      bot: true,
    })
  }
}

function clearBot(room: Room) {
  delete room.botActAt
  delete room.botInput
}

function pickBotWord(room: Room) {
  const rows = room.guesses.map(({ word }, i) => {
    const known = i === 0 || i >= 5 || i < room.guesses.length - 1 ||
      room.honestRows?.includes(i) || room.exposed?.includes(i)
    return known ? { word, marks: mark(word, room.answer) } : { word }
  })
  return botWord(room.seed, room.round, rows)
}

function scheduleBot(room: Room, now: number) {
  clearBot(room)
  if (room.status !== 'playing' || room.ended || !room.holder || room.settings?.rated) return
  const holder = room.players.find(p => p.id === room.holder)
  if (!holder?.bot) return
  // Even a bot that times out shouldn't leave everyone waiting a full minute.
  room.turnEndsAt = Math.min(boomAt(room), now + BOT_CLOCK)
  const word = pickBotWord(room)
  if (!word) return
  room.botInput = { word, start: now }
  const burnt = Math.min(5, Math.floor((6 * (now - room.fuseLit)) / heatSpan(room)))
  const panicChance = burnt >= 5 ? 36 : burnt >= 4 && room.guesses.length >= 3 ? 22 : 0
  if (roll(room.seed, room.round, room.guesses.length, 'bot-panic') % 100 < panicChance) return
  const duration = 3_100 + roll(room.seed, room.round, room.guesses.length, 'bot-ms') % 1_850
  room.botActAt = now + duration
}

/** Works out everything that happened since the room was saved: bot auto-fill, bot turns, fuses that ran out and rounds that started. */
export function catchUp(room: Room, now: number): Room {
  if (room.status === 'lobby' && room.botFillAt && now >= room.botFillAt) {
    const startAt = room.botFillAt
    delete room.botFillAt
    if (!room.settings?.rated && room.players.length === 1) {
      const settings = room.settings ?? PRIVATE_SETTINGS
      addBotsToRoom(room, Math.min(2, settings.seats - room.players.length))
      room.outCount = 0
      for (const p of room.players) Object.assign(p, { lives: settings.lives, points: 0, outOrder: undefined })
      room.status = 'playing'
      startRound(room, startAt, room.players[0].id)
    }
  }
  let guard = 0
  while (room.status === 'playing' && guard++ < 40) {
    if (room.ended) {
      const nextRound = room.ended.at + BREAK
      if (now < nextRound) break
      startRound(room, nextRound, nextAfter(room, room.ended.who))
      continue
    }
    const boom = boomAt(room)
    const holder = room.players.find((p) => p.id === room.holder)
    if (holder?.bot && !room.settings?.rated && room.botActAt && room.botActAt < boom && now >= room.botActAt) {
      const actAt = room.botActAt
      // A pre-update room can still have a pending submission without a draft.
      const word = room.botInput?.word ?? pickBotWord(room)
      clearBot(room)
      if (word) {
        guess(room, holder, word, actAt)
        continue
      }
    }
    if (now < boom) break
    if (!holder) break
    holder.lives = (holder.lives ?? (room.settings ?? PRIVATE_SETTINGS).lives) - 1
    holder.out = holder.lives === 0
    if (holder.out) {
      holder.points = 0
      room.outCount = (room.outCount ?? 0) + 1
      holder.outOrder = room.outCount
    }
    delete room.duck
    clearBot(room)
    room.ended = { how: 'boom', who: holder.id, answer: room.answer, at: boom }
    room.holder = null
    if (alive(room).length < 2) finish(room)
  }
  return room
}

function startRound(room: Room, at: number, holder: string | null) {
  room.round++
  delete room.duck
  delete room.usedTraps
  delete room.exposed
  delete room.honestRows
  delete room.honestTurns
  delete room.clueUnlocked
  // The room's own shuffle of the answers, so no word comes up twice in one room.
  const words = deck(room.seed)
  Object.assign(room, {
    answer: words[(room.round - 1) % words.length],
    guesses: [],
    holder,
    direction: 1 as const,
    reversed: false,
    heckle: null,
    fuseLit: at,
    turnEndsAt: at + turnLength(room),
    ended: null,
  })
  scheduleBot(room, at)
}

function finish(room: Room) {
  delete room.duck
  delete room.usedTraps
  delete room.exposed
  delete room.honestRows
  delete room.honestTurns
  delete room.clueUnlocked
  clearBot(room)
  delete room.botFillAt
  room.status = 'over'
  room.holder = null
  room.winner = alive(room)[0]?.id ?? room.ended?.who ?? null
}

const alive = (room: Room) => room.players.filter((p) => !p.out)

/** The next player still in, going the way Norm is going. */
function nextAfter(room: Room, id: string) {
  const { players, direction } = room
  const from = players.findIndex((p) => p.id === id)
  for (let step = 1; step <= players.length; step++) {
    const next = players[(from + step * direction + players.length * step) % players.length]
    if (!next.out && next.id !== id) return next.id
  }
  return null
}

/** When the room next changes by itself: Norm getting madder, faking, blowing up, the next round, a heckle fading. */
export function wakeAt(room: Room, now: number): number | null {
  const times = room.heckle ? [room.heckle.at + HECKLE_SHOWS] : []
  if (room.status === 'lobby' && room.botFillAt) times.push(room.botFillAt)
  if (room.status === 'playing' && room.ended) times.push(room.ended.at + BREAK)
  if (room.status === 'playing' && !room.ended) {
    const fuse = heatSpan(room)
    // Heat stays at five during a late handoff, right up to the actual boom.
    for (let step = 1; step <= 5; step++) times.push(room.fuseLit + (fuse * step) / 6)
    times.push(boomAt(room))
    if (room.botActAt) times.push(room.botActAt)
    const fake = fakeOutAt(room)
    if (fake !== null) times.push(fake, fake + FAKE_OUT)
  }
  const later = times.filter((time) => time > now)
  return later.length ? Math.min(...later) : null
}

const heatSpan = (room: Room) => HEAT_MIN + (roll(room.seed, room.round, 'fuse') % (HEAT_MAX - HEAT_MIN))
const turnLength = (room: Room) => {
  const settings = room.settings ?? PRIVATE_SETTINGS
  if (settings.rated) return rankedTurnSeconds(matchRating(room.players)) * 1000
  return settings.turnSeconds * 1000
}
const boomAt = (room: Room) => room.turnEndsAt ?? Math.max(room.fuseLit + turnLength(room), room.safeUntil ?? 0)

/** About half the rounds, Norm fakes blowing up somewhere in the middle. */
function fakeOutAt(room: Room) {
  if (roll(room.seed, room.round, 'fake') % 2) return null
  return room.fuseLit + heatSpan(room) * (0.3 + (roll(room.seed, room.round, 'fake at') % 30) / 100)
}

export function toPartyView(room: Room, now: number): PartyView {
  const settings = room.settings ?? PRIVATE_SETTINGS
  const playing = room.status === 'playing' && !room.ended
  const fuse = heatSpan(room)
  const burnt = playing ? Math.min(5, Math.floor((6 * (now - room.fuseLit)) / fuse)) : 0
  const fakeAt = playing ? fakeOutAt(room) : null
  const marking = { id: `${room.seed}:${room.round}`, answer: room.answer, guesses: room.guesses.map((g) => g.word) }
  const truths = marking.guesses.map((word) => mark(word, room.answer))
  const last = room.guesses.length - 1

  const lastAngry = last >= 0 && ANGRY_WORDS.has(room.guesses[last].word)
  let trick: PartyTrick | undefined
  if (playing && last >= 0 && room.duck?.phase !== 'bounced') {
    if (settings.rated) {
      const tier = trickTierFor(matchRating(room.players))
      if (tier.pool.length && (roll(room.seed, room.round, last, 'trick-hit') % 100) < tier.chance) {
        trick = tier.pool[roll(room.seed, room.round, last, 'trick-pick') % tier.pool.length]
      }
    } else {
      const chance = lastAngry ? 38 : 26
      if ((roll(room.seed, room.round, last, 'trick-hit') % 100) < chance) {
        const pool: readonly PartyTrick[] = burnt >= 4
          ? ['flip', 'mirror', 'blackout', 'ink', 'echo', 'quake', 'blind', 'tiny', 'scramble', 'wingdings']
          : ['flip', 'mirror', 'blackout', 'ink', 'echo', 'quake', 'blind', 'tiny']
        trick = pool[roll(room.seed, room.round, last, 'trick-pick') % pool.length]
      }
    }
  }

  if (playing && room.duck?.phase === 'armed' && room.duck.target === room.holder) {
    if (room.duck.kind === 'ink') trick = 'ink'
    else if (room.duck.kind === 'cipher') trick = 'wingdings'
    else if (room.duck.kind === 'quake') trick = 'quake'
    else if (room.duck.kind === 'blind') trick = 'blind'
    else if (room.duck.kind === 'scramble') trick = 'scramble'
  }
  const effectiveSettings = settings.rated
    ? { ...settings, turnSeconds: rankedTurnSeconds(matchRating(room.players)) }
    : settings

  return {
    code: room.code,
    arena: arenaFor(room),
    settings: effectiveSettings,
    status: room.status,
    host: room.host,
    players: room.players.map(({ id, name, out, left, solves, passes = 0, outfit, lives, points = 0, rating, winStreak, rankFlex, bot }, i) => ({
      id, name, out, left, solves, passes, outfit: outfit ?? preset(i), points,
      lives: out ? 0 : room.status === 'lobby' ? effectiveSettings.lives : lives ?? effectiveSettings.lives,
      ...(settings.rated && rating !== undefined ? { rating } : {}),
      ...(winStreak && winStreak >= 3 ? { winStreak } : {}),
      ...(rankFlex ? { rankFlex } : {}),
      ...(bot ? { bot: true } : {}),
    })),
    round: room.round,
    // Keep the angry flag for the hot-pass animation. Lies stop after 5 guesses or while Truth Serum is active so rounds wrap up cleanly.
    rows: room.guesses.map((g, row) => {
      const lieCount = row > 0 && row < 5 && !room.honestRows?.includes(row) ? 1 : 0
      return { ...markRow(marking, row, lieCount, playing && row === last && !room.exposed?.includes(row), truths), by: g.by }
    }),
    holder: room.holder,
    turnMs: playing ? Math.max(0, boomAt(room) - now) : null,
    rage: room.ended?.how === 'boom' ? 6 : room.status === 'lobby' ? 2 : burnt,
    faking: fakeAt !== null && now >= fakeAt && now < fakeAt + FAKE_OUT,
    reversed: playing && room.reversed,
    dropped: playing && room.duck?.phase !== 'bounced' && last >= 0 &&
      (lastAngry || roll(room.seed, room.round, last, 'drop') % 100 < 12),
    ...(trick ? { trick } : {}),
    ...(room.status === 'over' ? { finalWord: room.answer } : {}),
    clue: room.status === 'over' || room.ended || room.clueUnlocked ? CLUES[room.answer] : null,
    ended: room.ended && { how: room.ended.how, who: room.ended.who, answer: room.ended.answer },
    nextRound: room.status === 'playing' && room.ended ? {
      inMs: Math.max(0, room.ended.at + BREAK - now),
      first: nextAfter(room, room.ended.who),
    } : null,
    heckle: playing && room.heckle && now - room.heckle.at < HECKLE_SHOWS ? room.heckle : null,
    ...(playing && room.duck && { duck: { ...room.duck } }),
    ...(playing && room.usedTraps?.length ? { usedTraps: room.usedTraps } : {}),
    ...(playing && (room.honestTurns ?? 0) > 0 ? { honestTurns: room.honestTurns } : {}),
    winner: room.winner,
    ...(room.ratedResult ? { ratedResult: room.ratedResult } : {}),
    ...(room.status === 'lobby' && room.botFillAt ? { botFillInMs: Math.max(0, room.botFillAt - now) } : {}),
  }
}

/** The lobby previews the first round. Corrections and reconnects never reroll a map. */
function arenaFor(room: Room) {
  const start = room.mapStart ?? parseInt(room.code, 36)
  return room.settings?.map ?? MAPS[(start + Math.max(0, room.round - 1)) % MAPS.length]
}

function newRoom(code: string, host: Player, settings: RoomSettings = { ...DEFAULT_SETTINGS }): Room {
  return {
    code,
    settings,
    seed: randomUUID(),
    status: 'lobby',
    host: host.id,
    players: [host],
    round: 0,
    answer: '',
    guesses: [],
    holder: null,
    direction: 1,
    reversed: false,
    fuseLit: 0,
    ended: null,
    heckle: null,
    winner: null,
  }
}

export class NicknameError extends Nope {}

function checkedName(typed: string) {
  const name = displayNickname(typed)
  // Filtering both forms catches substitutions stripped by cleanup and words exposed by truncation.
  if (blockedNickname(typed) || (typed !== name && blockedNickname(name))) {
    throw new NicknameError('Choose a different nickname. Keep it friendly.')
  }
  if (!name) throw new NicknameError('put a name in first')
  return name
}

function newPlayer(typed: string, others: Player[], outfit?: Outfit, auto = false, ratingId?: string | null, snap?: RankSnapshot): Player {
  const name = checkedName(typed)
  if (others.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new NicknameError('somebody already took that name')
  // Players who skip customization get a distinct available silhouette.
  const used = new Set(others.map((p, i) => p.outfit?.style ?? preset(i).style))
  let next = 0
  while (used.has(next)) next++
  const look = outfit && !(auto && used.has(outfit.style))
    ? outfit
    : {
      ...preset(next),
      ...(outfit?.reward ? { reward: outfit.reward } : {}),
      ...(outfit?.shopGear ? { shopGear: outfit.shopGear } : {}),
    }
  return {
    outfit: look,
    id: randomBytes(4).toString('hex'),
    token: randomBytes(16).toString('hex'),
    name,
    out: false,
    left: false,
    solves: 0,
    ...(ratingId ? { ratingId } : {}),
    ...(snap ? { rating: snap.rating, winStreak: snap.winStreak, ...(snap.rankFlex ? { rankFlex: snap.rankFlex } : {}) } : {}),
  }
}

const newCode = () => Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('')

const seatOf = (room: Room, player: Player): Seat => ({ code: room.code, id: player.id, token: player.token })

// Storage and news of changes. Redis on the live site, memory in development.

// Kept on globalThis, so editing this file in development doesn't close every open room.
const dev = ((globalThis as { hotHead?: { news: EventEmitter } }).hotHead ??= {
  news: new EventEmitter().setMaxListeners(0),
})

/** Broadcast what the holder is typing. Saved moves are published inside the Redis transaction. */
async function tell(code: string, message: string) {
  if (hasRedis) await redis(['PUBLISH', `party:${code}`, message])
  else dev.news.emit(code, message)
}

type Channel = { listeners: Set<(message: string) => void>; stop: AbortController; done: Promise<void>; failed: () => unknown }
const channels = new Map<string, Channel>()

/** Share one Redis subscription per room in this process instead of one per seat. */
async function listenRedis(code: string, heard: (message: string) => void, signal: AbortSignal) {
  if (signal.aborted) return
  let channel = channels.get(code)
  if (!channel) {
    const listeners = new Set<(message: string) => void>()
    const stop = new AbortController()
    let failure: unknown
    const done = subscribe(`party:${code}`, (message) => {
      for (const fn of listeners) fn(message)
    }, stop.signal).catch((error) => {
      if (!stop.signal.aborted) failure = error
    }).finally(() => {
      if (channels.get(code)?.stop === stop) channels.delete(code)
    })
    channel = { listeners, stop, done, failed: () => failure }
    channels.set(code, channel)
  }
  channel.listeners.add(heard)
  let onAbort: (() => void) | undefined
  const left = new Promise<void>((resolve) => {
    onAbort = () => resolve()
    signal.addEventListener('abort', onAbort, { once: true })
  })
  try {
    await Promise.race([channel.done, left])
    if (!signal.aborted && channel.failed()) throw channel.failed()
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort)
    channel.listeners.delete(heard)
    if (!channel.listeners.size) {
      channel.stop.abort()
      if (channels.get(code) === channel) channels.delete(code)
    }
  }
}

/** Calls `heard` with everything told to the room, until `signal` aborts. */
export async function listen(code: string, heard: (message: string) => void, signal: AbortSignal) {
  if (hasRedis) return listenRedis(code, heard, signal)
  dev.news.on(code, heard)
  await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))
  dev.news.off(code, heard)
}

export const isChange = (message: string) => message === CHANGED
