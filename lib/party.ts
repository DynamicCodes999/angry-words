import 'server-only'
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import type { PartyActivity } from './activity.ts'
import { DICTIONARY } from './dictionary.ts'
import { markRow, Nope } from './game.ts'
import { blockedNickname, displayNickname } from './nickname.ts'
import { preset, type Outfit } from './outfit.ts'
import { hasRedis, redis, redisOrDev, subscribe } from './redis.ts'
import { roll } from './secret.ts'
import type { PartyMove, PartyView, Seat } from './types.ts'
import { ANGRY_WORDS, CLUES, deck } from './words.ts'

export const partyOn = redisOrDev

const MAX_PLAYERS = 8
const TURN_MS = 20_000
// Heat, hints and fake-outs build across the whole round, independent of the turn clock.
const HEAT_MIN = 35_000
const HEAT_MAX = 60_000
/** How long everyone gets to look at the word before the next round. */
const BREAK = 6_000
const FAKE_OUT = 2_500
const HECKLE_SHOWS = 3_000
export const ROOM_LASTS = 2 * 3_600
// No vowels, so a code can't spell anything.
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'

export type Player = { outfit?: Outfit; id: string; token: string; name: string; out: boolean; left: boolean; solves: number; passes?: number }

/** A room as the server keeps it. Anything random comes from `seed`, so every request works out the same fuse. */
export type Room = {
  code: string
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
  winner: string | null
}

/** What everyone in the room sees right now, and when that changes next on its own. Null if there is no such room. */
export async function lookAt(code: string, now = Date.now(), watcher?: { id: string; proofs: Set<string> }) {
  const saved = await load(code)
  if (!saved) return null
  const room = catchUp(JSON.parse(saved), now)
  // The stream is public to the room, but only a seated player contributes
  // to presence. Never send the fingerprint or cookie values in the view.
  const seat = watcher && room.status !== 'over' &&
    room.players.find(p => p.id === watcher.id && !p.left && watcher.proofs.has(p.token))
  const online = seat ? createHash('sha256').update(seat.token).digest('base64url') : undefined
  return { view: toPartyView(room, now), wakeAt: wakeAt(room, now), online }
}

/** Makes a move and saves it. A new player also gets back their seat. */
export async function act(move: PartyMove, now = Date.now()): Promise<{ view: PartyView; seat?: Seat; activity?: PartyActivity }> {
  if (move.type === 'create') {
    for (let tries = 0; tries < 5; tries++) {
      const player = newPlayer(move.name, [], move.outfit)
      const room = newRoom(newCode(), player)
      if (await save(room.code, null, JSON.stringify(room))) return { view: toPartyView(room, now), seat: seatOf(room, player) }
    }
    throw new Error('No free room code after 5 tries')
  }
  if (move.type === 'draft') return showDraft(move.code, move.token, move.letters, now)

  // Two moves at once would erase each other, so a move only saves if the room hasn't changed since it was read.
  for (let tries = 0; tries < 5; tries++) {
    const saved = await load(move.code)
    if (!saved) throw new Nope("that room's gone. start a new one")
    const room = catchUp(JSON.parse(saved), now)
    const player = move.type === 'join' ? newPlayer(move.name, room.players, move.outfit, move.auto) : room.players.find((p) => p.token === move.token)
    if (!player) throw new Nope("you're not in this room. join it again")
    const wasLobby = room.status === 'lobby'
    applyMove(room, player, move, now)
    // Losing a race to throw shouldn't broadcast a duplicate or compete with a pass.
    const after = JSON.stringify(room)
    if (after === saved) return { view: toPartyView(room, now) }
    if (await save(room.code, saved, after)) {
      await tell(room.code, CHANGED)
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

/** Whoever has Norm shows everyone what they're typing. Nothing is saved. */
async function showDraft(code: string, token: string, letters: string, now: number) {
  const saved = await load(code)
  if (!saved) throw new Nope("that room's gone. start a new one")
  const room = catchUp(JSON.parse(saved), now)
  const player = room.players.find((p) => p.token === token)
  if (!player || room.holder !== player.id) throw new Nope("it's someone else's turn.")
  await tell(code, JSON.stringify({ by: player.id, letters }))
  return { view: toPartyView(room, now) }
}

export function applyMove(room: Room, player: Player, move: Exclude<PartyMove, { type: 'draft' }>, now: number) {
  const isHost = room.host === player.id
  switch (move.type) {
    case 'join':
      if (room.status !== 'lobby') throw new Nope('wait for the host to open the next game')
      if (room.players.length >= MAX_PLAYERS) throw new Nope(`room's full. ${MAX_PLAYERS} max`)
      room.players.push(player)
      return
    case 'outfit':
      if (room.status !== 'lobby') throw new Nope('Change your player between games.')
      player.outfit = move.outfit
      return
    case 'start':
      if (!isHost || room.status !== 'lobby') return
      if (room.players.length < 2) throw new Nope('you need at least 2 people')
      room.status = 'playing'
      startRound(room, now, room.players[roll(room.seed, 'first') % room.players.length].id)
      return
    case 'again':
      if (!isHost || room.status !== 'over') return
      room.players = room.players.filter((p) => !p.left).map((p) => ({ ...p, out: false, solves: 0, passes: 0 }))
      // A new seed deals new words and new fuses, so the next game starts over at round 1.
      Object.assign(room, { status: 'lobby', seed: randomUUID(), round: 0, guesses: [], holder: null, ended: null, heckle: null, winner: null })
      return
    case 'leave':
      return leave(room, player, now)
    case 'heckle':
      if (player.left || room.status !== 'playing' || room.ended || player.id === room.holder) return
      // A simultaneous throw loses the race quietly. The first is broadcast to everyone.
      if (room.heckle && now - room.heckle.at < HECKLE_SHOWS) return
      room.heckle = { from: player.id, line: move.line, at: now }
      return
    case 'guess':
      return guess(room, player, move.word, now)
  }
}

function guess(room: Room, player: Player, word: string, now: number) {
  if (room.status !== 'playing' || room.ended) throw new Nope('hold up, next word is coming')
  if (room.holder !== player.id) throw new Nope("it's someone else's turn.")
  if (!DICTIONARY.has(word)) throw new Nope("that's not a word. try another.")
  if (room.guesses.some((g) => g.word === word)) throw new Nope('somebody already tried that one.')

  room.guesses.push({ word, by: player.id })
  if (word === room.answer) {
    player.solves++
    room.ended = { how: 'solved', who: player.id, answer: room.answer, at: now }
    room.holder = null
    return
  }
  // A hot pass sends Norm back the other way. Ordinary passes can still surprise you.
  player.passes = (player.passes ?? 0) + 1
  const reverse = ANGRY_WORDS.has(word) || roll(room.seed, room.round, room.guesses.length, 'turn') % 100 < 15
  room.reversed = alive(room).length > 2 && reverse
  if (room.reversed) room.direction = room.direction === 1 ? -1 : 1
  passToNext(room, player.id, now)
}

function passToNext(room: Room, from: string, now: number) {
  room.holder = nextAfter(room, from)
  if (!room.holder) return
  room.turnEndsAt = now + TURN_MS
}

function leave(room: Room, player: Player, now: number) {
  if (room.status === 'lobby') room.players = room.players.filter((p) => p !== player)
  else Object.assign(player, { out: true, left: true })

  const stillHere = room.players.filter((p) => !p.left)
  if (room.host === player.id && stillHere.length) room.host = stillHere[0].id
  if (room.holder === player.id) passToNext(room, player.id, now)
  if (room.status === 'playing' && alive(room).length < 2) finish(room)
}

/** Works out everything that happened since the room was saved: fuses that ran out and rounds that started. */
export function catchUp(room: Room, now: number): Room {
  while (room.status === 'playing') {
    if (room.ended) {
      const nextRound = room.ended.at + BREAK
      if (now < nextRound) break
      startRound(room, nextRound, nextAfter(room, room.ended.who))
      continue
    }
    const boom = boomAt(room)
    if (now < boom) break
    const holder = room.players.find((p) => p.id === room.holder)!
    holder.out = true
    room.ended = { how: 'boom', who: holder.id, answer: room.answer, at: boom }
    room.holder = null
    if (alive(room).length < 2) finish(room)
  }
  return room
}

function startRound(room: Room, at: number, holder: string | null) {
  room.round++
  // The room's own shuffle of the answers, so no word comes up twice in one room.
  const words = deck(room.seed)
  Object.assign(room, {
    answer: words[(room.round - 1) % words.length],
    guesses: [],
    holder,
    reversed: false,
    heckle: null,
    fuseLit: at,
    turnEndsAt: at + TURN_MS,
    ended: null,
  })
}

function finish(room: Room) {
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
  if (room.status === 'playing' && room.ended) times.push(room.ended.at + BREAK)
  if (room.status === 'playing' && !room.ended) {
    const fuse = heatSpan(room)
    // Heat stays at five during a late handoff, right up to the actual boom.
    for (let step = 1; step <= 5; step++) times.push(room.fuseLit + (fuse * step) / 6)
    times.push(boomAt(room))
    const fake = fakeOutAt(room)
    if (fake !== null) times.push(fake, fake + FAKE_OUT)
  }
  const later = times.filter((time) => time > now)
  return later.length ? Math.min(...later) : null
}

const heatSpan = (room: Room) => HEAT_MIN + (roll(room.seed, room.round, 'fuse') % (HEAT_MAX - HEAT_MIN))
const boomAt = (room: Room) => room.turnEndsAt ?? Math.max(room.fuseLit + TURN_MS, room.safeUntil ?? 0)

/** About half the rounds, Norm fakes blowing up somewhere in the middle. */
function fakeOutAt(room: Room) {
  if (roll(room.seed, room.round, 'fake') % 2) return null
  return room.fuseLit + heatSpan(room) * (0.3 + (roll(room.seed, room.round, 'fake at') % 30) / 100)
}

export function toPartyView(room: Room, now: number): PartyView {
  const playing = room.status === 'playing' && !room.ended
  const fuse = heatSpan(room)
  const burnt = playing ? Math.min(5, Math.floor((6 * (now - room.fuseLit)) / fuse)) : 0
  const fakeAt = playing ? fakeOutAt(room) : null
  const marking = { id: `${room.seed}:${room.round}`, answer: room.answer, guesses: room.guesses.map((g) => g.word) }
  const last = room.guesses.length - 1

  return {
    code: room.code,
    status: room.status,
    host: room.host,
    players: room.players.map(({ id, name, out, left, solves, passes = 0, outfit }, i) =>
      ({ id, name, out, left, solves, passes, outfit: outfit ?? preset(i) })),
    round: room.round,
    // Keep the angry flag for the hot-pass animation. Hot Head has no point awards.
    rows: room.guesses.map((g, row) => ({ ...markRow(marking, row, row ? 1 : 0, playing && row === last), by: g.by })),
    holder: room.holder,
    turnMs: playing ? Math.max(0, boomAt(room) - now) : null,
    rage: room.ended?.how === 'boom' ? 6 : room.status === 'lobby' ? 2 : burnt,
    faking: fakeAt !== null && now >= fakeAt && now < fakeAt + FAKE_OUT,
    reversed: playing && room.reversed,
    dropped: playing && last >= 0 && (ANGRY_WORDS.has(room.guesses[last].word) || roll(room.seed, room.round, last, 'drop') % 100 < 12),
    ...(room.status === 'over' ? { finalWord: room.answer } : {}),
    clue: room.status === 'over' || room.ended || burnt >= 3 ? CLUES[room.answer] : null,
    ended: room.ended && { how: room.ended.how, who: room.ended.who, answer: room.ended.answer },
    nextRound: room.status === 'playing' && room.ended ? {
      inMs: Math.max(0, room.ended.at + BREAK - now),
      first: nextAfter(room, room.ended.who),
    } : null,
    heckle: playing && room.heckle && now - room.heckle.at < HECKLE_SHOWS ? room.heckle : null,
    winner: room.winner,
  }
}

function newRoom(code: string, host: Player): Room {
  return {
    code,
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

function newPlayer(typed: string, others: Player[], outfit?: Outfit, auto = false): Player {
  const name = displayNickname(typed)
  // Filtering both forms catches substitutions stripped by cleanup and words exposed by truncation.
  if (blockedNickname(typed) || (typed !== name && blockedNickname(name))) {
    throw new NicknameError('Choose a different nickname. Keep it friendly.')
  }
  if (!name) throw new NicknameError('put a name in first')
  if (others.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new NicknameError('somebody already took that name')
  // Players who skip customization get a distinct available silhouette.
  const used = new Set(others.map((p, i) => p.outfit?.style ?? preset(i).style))
  let next = 0
  while (used.has(next)) next++
  const look = outfit && !(auto && used.has(outfit.style)) ? outfit : preset(next)
  return { outfit: look, id: randomBytes(4).toString('hex'), token: randomBytes(16).toString('hex'), name, out: false, left: false, solves: 0 }
}

const newCode = () => Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('')

const seatOf = (room: Room, player: Player): Seat => ({ code: room.code, id: player.id, token: player.token })

// Storage and news of changes. Redis on the live site, memory in development.

const CHANGED = 'changed'

// Kept on globalThis, so editing this file in development doesn't close every open room.
const dev = ((globalThis as { hotHead?: { rooms: Map<string, string>; news: EventEmitter } }).hotHead ??= {
  rooms: new Map(),
  news: new EventEmitter().setMaxListeners(0),
})
const memory = dev.rooms

/** Tells everyone watching the room: CHANGED, or what the holder is typing. */
async function tell(code: string, message: string) {
  if (hasRedis) await redis(['PUBLISH', `party:${code}`, message])
  else dev.news.emit(code, message)
}

/** Calls `heard` with everything told to the room, until `signal` aborts. */
export async function listen(code: string, heard: (message: string) => void, signal: AbortSignal) {
  if (hasRedis) return subscribe(`party:${code}`, heard, signal)
  dev.news.on(code, heard)
  await new Promise((resolve) => signal.addEventListener('abort', resolve))
  dev.news.off(code, heard)
}

export const isChange = (message: string) => message === CHANGED

async function load(code: string): Promise<string | null> {
  if (!hasRedis) return memory.get(code) ?? null
  const [saved] = await redis(['GET', `room:${code}`])
  return saved as string | null
}

/** Saves the room only if it still reads `before`. Null means the room must not exist yet. */
async function save(code: string, before: string | null, after: string) {
  if (!hasRedis) {
    if ((memory.get(code) ?? null) !== before) return false
    memory.set(code, after)
    return true
  }
  const key = `room:${code}`
  if (before === null) return (await redis(['SET', key, after, 'NX', 'EX', ROOM_LASTS]))[0] === 'OK'
  const [saved] = await redis(['EVAL', SWAP, 1, key, before, after, ROOM_LASTS])
  return saved === 1
}

const SWAP = `if redis.call('GET', KEYS[1]) == ARGV[1] then redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3]) return 1 end return 0`
