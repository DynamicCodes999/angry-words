import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { partyLine } from '../lib/copy.ts'
import { candidates } from '../lib/directory.ts'
import { Nope } from '../lib/game.ts'
import { parsePartyMove } from '../lib/guard.ts'
import { act, applyMove, catchUp, lookAt, toPartyView, wakeAt, type Room } from '../lib/party.ts'
import { DEFAULT_SETTINGS, MAPS, OPTIONS, ratedSettings, readRoomSettings } from '../lib/roomSettings.ts'
import { STYLES } from '../lib/outfit.ts'

const rules = { public: false, seats: 3, turnSeconds: 8, lives: 2, heartCap: 4, pointsPerHeart: 300 }
const code = 'BBBC'
const token = 'a'.repeat(32)
const parse = (move: object) => parsePartyMove(JSON.stringify(move))
const edit = (settings: unknown) => ({ type: 'settings', code, token, settings })

test('settings require the full set of supported choices and valid host credentials', () => {
  for (const lives of OPTIONS.lives) {
    for (const heartCap of OPTIONS.heartCap) {
      const settings = { ...rules, public: true, lives, heartCap }
      assert.deepEqual(parse(edit(settings)), lives <= heartCap ? edit(settings) : null)
    }
  }
  const create = { type: 'create', name: 'Kim', outfit: { style: 3, tone: 3, shirt: 2 } }
  assert.deepEqual(parse(create), create)
  assert.deepEqual(readRoomSettings(DEFAULT_SETTINGS), DEFAULT_SETTINGS)
  for (const settings of [
    null, [], {}, undefined, { ...rules, seats: undefined }, { ...rules, extra: 1 },
    { ...rules, public: 'true' }, { ...rules, seats: 9 }, { ...rules, seats: '3' },
    { ...rules, lives: 0 }, { ...rules, heartCap: 6 }, { ...rules, turnSeconds: 5 },
    { ...rules, pointsPerHeart: 0 }, { ...rules, pointsPerHeart: 650 },
  ]) {
    assert.equal(parse(edit(settings)), null)
    if (settings !== undefined) assert.equal(parse({ ...create, settings }), null)
  }
  assert.equal(parse({ ...edit(rules), token: 'fake' }), null)
  assert.equal(parse({ ...edit(rules), code: '1' }), null)
  assert.equal(parse({ type: 'join', name: 'Kim', code, settings: rules }), null)
})

test('casual lobbies can pin a known map, while Ranked always rotates', () => {
  const ranked = ratedSettings()
  assert.deepEqual(parse(edit(ranked)), edit(ranked))
  for (const map of MAPS) {
    const settings = { ...rules, map }
    assert.deepEqual(parse(edit(settings)), edit(settings))
    assert.equal(parse(edit({ ...ranked, map })), null)
  }
  for (const map of ['auto', '', 'Volcano', 'unknown', null, 1, true, ['rooftop'], {}]) {
    assert.equal(parse(edit({ ...rules, map })), null)
  }
  const room = playing()
  room.status = 'lobby'
  room.settings = ranked
  assert.throws(() => applyMove(room, room.players[0], {
    type: 'settings', code, token, settings: { ...rules, map: 'boardroom' },
  }, 0), /Ranked/)
})

test('legacy create requests keep the outfit and only the lobby host can change the public defaults', async () => {
  const create = { type: 'create', name: 'Kim', outfit: { style: 3, tone: 3, shirt: 2 } }
  const settings = { ...rules, map: 'boardroom' as const }
  assert.equal(parse({ ...create, settings }), null, 'never publish a legacy private request')
  const move = parse({ ...create, settings: { ...settings, public: true } })
  assert.ok(move)
  assert.deepEqual(move, create)
  const { view, seat } = await act(move)
  assert.ok(seat && view)
  assert.deepEqual(view.settings, DEFAULT_SETTINGS)
  assert.deepEqual(view.players[0].outfit, create.outfit)
  assert.deepEqual((await candidates(Date.now())).map(room => room.code), [seat.code])

  const guest = (await act({ type: 'join', code: seat.code, name: 'Sam' })).seat!
  await assert.rejects(act({ type: 'settings', ...guest, settings }), /host/)
  assert.deepEqual((await candidates(Date.now())).map(room => room.code), [seat.code])
  const updated = await act({ type: 'settings', ...seat, settings })
  assert.deepEqual(updated.view.settings, settings)
  assert.equal(updated.view.arena, settings.map)
  assert.deepEqual(await candidates(Date.now()), [])
  assert.equal(updated.view.players.length, 2)
  const invited = await act({ type: 'join', code: seat.code, name: 'Lou' })
  assert.equal(invited.view.players.length, 3)
  assert.equal(invited.view.settings.public, false)
})

test('only the lobby host can pin or unpin a map and the choice survives rounds and rematches', async () => {
  const now = Date.now()
  const host = (await act({ type: 'create', name: 'Kim' }, now)).seat!
  const guest = (await act({ type: 'join', code: host.code, name: 'Sam' }, now)).seat!
  const settings = { ...rules, map: 'volcano' as const }
  await assert.rejects(act({ type: 'settings', ...guest, settings }, now), /host/)
  const lobby = await act({ type: 'settings', ...host, settings }, now)
  assert.equal(lobby.view.arena, settings.map)
  const started = await act({ type: 'start', ...host }, now)
  assert.equal(started.view.arena, settings.map)
  await assert.rejects(act({ type: 'settings', ...host, settings: rules }, now), /between games/)
  const second = await lookAt(host.code, now + rules.turnSeconds * 1000 + 6000)
  assert.equal(second?.view.round, 2)
  assert.equal(second.view.arena, settings.map)

  // Two lives each. Let three turns time out, with two intervening breaks.
  const over = now + 3 * rules.turnSeconds * 1000 + 2 * 6000
  const again = await act({ type: 'again', ...host }, over)
  assert.equal(again.view.status, 'lobby')
  assert.equal(again.view.arena, settings.map)
  assert.deepEqual(again.view.settings, settings)
  const auto = await act({ type: 'settings', ...host, settings: rules }, over)
  assert.equal(auto.view.settings.map, undefined)
  assert.notEqual(auto.view.arena, settings.map)
})

test('public joins require an opaque listing and use the same name and outfit validation as Quickplay', () => {
  for (const listing of [undefined, code, 'A'.repeat(32), 'a'.repeat(31), 'g'.repeat(32), 1]) {
    assert.equal(parse({ type: 'publicJoin', name: 'Kim', listing }), null)
  }
  for (const route of [{ type: 'quickplay' }, { type: 'publicJoin', listing: 'b'.repeat(32) }]) {
    const move = { ...route, name: 'Kim', outfit: { style: 3, tone: 1, shirt: 0 }, auto: true }
    assert.deepEqual(parse(move), move)
    assert.equal(parse({ ...move, name: 1 }), null)
    assert.equal(parse({ ...move, name: 'x'.repeat(41) }), null)
    assert.equal(parse({ ...move, auto: 1 }), null)
    assert.equal(parse({ ...move, outfit: { ...move.outfit, style: STYLES.length } }), null)
  }
})

test('only the lobby host can edit, and a smaller room cannot displace a seated player', async () => {
  const host = (await act({ type: 'create', name: 'Kim' })).seat!
  await act({ type: 'settings', ...host, settings: rules })
  const { code } = host
  const guest = (await act({ type: 'join', code, name: 'Sam' })).seat!
  const settings = { ...rules, seats: 2, lives: 3 }
  await assert.rejects(act({ type: 'settings', ...guest, settings }), /host/)
  await assert.rejects(act({ type: 'settings', code, token, settings }), Nope)
  await act({ type: 'join', code, name: 'Lou' })
  await assert.rejects(act({ type: 'settings', ...host, settings }), /seat/)
  const { view } = await act({ type: 'leave', ...host })
  assert.equal(view.host, guest.id)
  const updated = await act({ type: 'settings', ...guest, settings })
  assert.deepEqual(updated.view.settings, settings)
  assert.ok(updated.view.players.every(p => p.lives === 3 && !p.points))
  await assert.rejects(act({ type: 'join', code, name: 'Ali' }), /full/)
  const started = await act({ type: 'start', ...guest })
  assert.equal(started.view.turnMs, 8000)
  await assert.rejects(act({ type: 'settings', ...guest, settings: rules }), /between games/)
})

function playing(): Room {
  return {
    code, seed: 'sim', settings: rules, status: 'playing', host: 'a', round: 1, holder: 'a',
    answer: 'wrath', guesses: [], direction: 1, reversed: false, fuseLit: 0,
    ended: null, heckle: null, winner: null,
    players: ['a', 'b'].map(id => ({ id, token: id.repeat(32), name: id, out: false, left: false, solves: 0 })),
  }
}

function guess(room: Room, word: string, now: number) {
  const player = room.players.find(p => p.id === room.holder)!
  applyMove(room, player, { type: 'guess', code, token: player.token, word }, now)
}

test('pre-settings rooms stay private, get 75 seconds (1m 15s) and lose on the first timeout', () => {
  const room = playing()
  delete room.settings
  const view = toPartyView(room, 0)
  assert.deepEqual(view.settings, { ...DEFAULT_SETTINGS, public: false })
  assert.equal(view.settings.public, false)
  assert.equal(view.turnMs, 75_000)
  assert.ok(view.players.every(p => p.lives === 1 && !p.points))
  assert.equal(catchUp(room, 75_000).winner, 'b')
})

test('each pass resets the chosen clock and a timeout costs exactly one life, even across reconnects', () => {
  for (const seconds of OPTIONS.turnSeconds) {
    const room = playing()
    room.settings = { ...rules, turnSeconds: seconds }
    const ms = seconds * 1000
    guess(room, 'apple', ms - 1)
    const end = 2 * ms - 1
    assert.equal(wakeAt(room, end - 1), end)
    const view = toPartyView(catchUp(room, end), end)
    assert.equal(view.players[1].lives, 1)
    assert.equal(view.players[1].out, false)
    assert.match(partyLine(view, 'b').means ?? '', /1 life left/)
    assert.equal(view.nextRound?.first, 'a')
    assert.equal(toPartyView(catchUp(room, end + 6000), end + 6000).turnMs, ms)
    catchUp(room, end + 2 * (6000 + ms))
    assert.equal(room.winner, 'a')
    assert.equal(room.players[1].out, true)
    applyMove(room, room.players[0], { type: 'again', code, token }, end + 120_000)
    assert.deepEqual(room.settings, { ...rules, turnSeconds: seconds })
    assert.ok(toPartyView(room, end + 120_000).players.every(p => p.lives === 2 && !p.out && !p.points))
  }
})

test('valid passes, hot passes and solves earn 50, 100 and 250 with rollover only below the cap', () => {
  const room = playing()
  const [a, b] = room.players
  guess(room, 'apple', 1)
  assert.equal(a.points, 50)
  assert.throws(() => guess(room, 'apple', 2), Nope)
  assert.throws(() => guess(room, 'zxzxx', 3), Nope)
  assert.equal(toPartyView(room, 3).players[1].points, 0)
  guess(room, 'brawl', 4)
  assert.equal(b.points, 100)
  guess(room, 'crane', 5)
  guess(room, 'wrath', 6)
  assert.equal(b.lives, 3)
  assert.equal(b.points, 50)
  catchUp(room, 6006)
  room.answer = 'anger'
  assert.equal(a.points, 100)
  b.points = 250
  guess(room, 'apple', 6007)
  guess(room, 'brawl', 6008)
  assert.equal(b.lives, 4)
  assert.equal(b.points, 0)
  guess(room, 'grape', 6009)
  guess(room, 'mango', 6010)
  assert.equal(b.lives, 4)
  assert.equal(b.points, 0)
})
