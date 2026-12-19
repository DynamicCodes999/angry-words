import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parsePartyMove } from '../lib/guard.ts'
import { act, applyMove, catchUp, lookAt, toPartyView, wakeAt, type Room } from '../lib/party.ts'
import { getRankProfile } from '../lib/ranking.ts'
import { DEFAULT_SETTINGS, MAPS, ratedSettings, type Arena } from '../lib/roomSettings.ts'
import { DUCK, type Seat } from '../lib/types.ts'

function game(map: Arena = 'rooftop'): Room {
  const players = ['a', 'b', 'c', 'd'].map(name => ({
    id: name.repeat(8), token: name.repeat(32), name, out: name === 'd', left: false, solves: 0,
  }))
  return {
    code: 'BCDF', players, seed: 'match-test', status: 'playing', host: players[0].id,
    holder: players[0].id, round: 1, settings: { ...DEFAULT_SETTINGS, map },
    guesses: [], answer: 'wrath', direction: 1, reversed: false,
    fuseLit: 0, turnEndsAt: 75_000, ended: null, winner: null, heckle: null,
  }
}

function action(room: Room, index = 1) {
  return {
    type: 'mapAction' as const, code: room.code, token: room.players[index].token,
    matchId: toPartyView(room, 0).matchId, target: room.holder!, round: room.round, row: room.guesses.length,
  }
}

function guess(room: Room, word: string, now: number) {
  const holder = room.players.find(p => p.id === room.holder)!
  applyMove(room, holder, { type: 'guess', code: room.code, token: holder.token, word }, now)
}

test('map actions need a valid match, turn and target and ignore client-supplied effects', () => {
  const room = game()
  const move = action(room)
  const parse = (data: object) => parsePartyMove(JSON.stringify(data))
  assert.deepEqual(parse({ ...move, revenge: true, arena: 'boardroom', trap: 'steal' }), move)
  for (const broken of [{ target: 0 }, { row: -1 }, { round: 0 }, { row: undefined }, { round: undefined },
    { target: undefined }, { matchId: undefined }, { matchId: 'not-a-match' }]) {
    assert.equal(parse({ ...move, ...broken }), null)
  }
  const [holder, waiting, left] = room.players
  left.left = true
  for (const stale of [{ target: waiting.id }, { round: 2 }, { row: 1 }, { matchId: '0'.repeat(16) }]) {
    applyMove(room, waiting, { ...move, ...stale }, 10)
  }
  applyMove(room, holder, move, 10)
  applyMove(room, left, move, 10)
  room.settings = ratedSettings(4)
  applyMove(room, waiting, move, 10)
  assert.equal(room.mapAction, undefined)
  assert.equal(room.usedTraps, undefined)
})

test('each map changes the holder’s typing challenge for one turn without stealing time or stacking traps', () => {
  const effects = { rooftop: 'flip', volcano: 'quake', boardroom: 'ink' }
  for (const map of MAPS) {
    const room = game(map)
    const [holder, sender, rival] = room.players
    const move = action(room)
    applyMove(room, sender, move, 10)
    const view = toPartyView(room, 10)
    assert.deepEqual(view.mapAction, { from: sender.id, target: holder.id, arena: map, revenge: false })
    assert.equal(view.turnMs, 74_990)
    assert.equal(view.trick, effects[map])
    assert.equal(view.mapCooldown, true)
    assert.equal(wakeAt(room, 10), 3010)
    assert.deepEqual(view.usedTraps, [sender.id])
    const other = { ...action(room, 2), type: 'heckle' as const, line: DUCK }
    applyMove(room, rival, { ...other, line: 0 }, 3009)
    assert.equal(room.heckle, null)
    applyMove(room, rival, other, 3010)
    applyMove(room, rival, action(room, 2), 3011)
    assert.equal(room.duck, undefined)
    assert.deepEqual(room.usedTraps, [sender.id])
    assert.equal(toPartyView(room, 3011).mapCooldown, undefined)
    applyMove(room, rival, { ...other, line: 1 }, 3012)
    assert.equal(toPartyView(room, 3012).heckle?.from, rival.id)
    guess(room, 'apple', 3500)
    assert.equal(room.mapAction, undefined)
    assert.equal(room.turnEndsAt, 78_500)
    guess(room, 'crane', 7000)
    applyMove(room, sender, action(room), 7010)
    assert.equal(room.mapAction, undefined)
    applyMove(room, holder, { ...action(room, 0), type: 'heckle', line: DUCK }, 7020)
    assert.equal(toPartyView(room, 7020).duck?.phase, 'armed')
    applyMove(room, room.players[3], action(room, 3), 10_020)
    assert.equal(room.mapAction, undefined)
  }
})

test('revenge survives the normal trap budget and can fire only once before a rematch', () => {
  const room = game()
  const out = room.players[3]
  room.usedTraps = [out.id]
  applyMove(room, out, action(room, 3), 0)
  assert.equal(room.mapAction?.revenge, true)
  assert.deepEqual(toPartyView(room, 0).usedRevenge, [out.id])
  guess(room, 'wrath', 100)
  catchUp(room, 6100)
  assert.equal(room.round, 2)
  assert.equal(room.usedTraps, undefined)
  applyMove(room, out, action(room, 3), 6200)
  assert.equal(room.mapAction, undefined)
  catchUp(room, 170_000)
  assert.equal(room.status, 'over')
  catchUp(room, 190_000)
  assert.equal(room.status, 'lobby')
  assert.equal(room.usedRevenge, undefined)
  assert.equal(out.out, false)
})

const watch = (seat: Seat, at: number) => lookAt(seat.code, at, { id: seat.id, proofs: new Set([seat.token]) })

test('new clients send match IDs on each gameplay move, while old drafts and guesses still parse', () => {
  const seat = { code: 'BCDF', token: 'a'.repeat(32), matchId: 'f'.repeat(16) }
  const turn = { ...seat, round: 1, row: 0 }
  const parse = (move: object) => parsePartyMove(JSON.stringify(move))
  for (const move of [{ type: 'start', ...seat }, { type: 'again', ...seat },
    { type: 'guess', ...turn, word: 'chair' }, { type: 'draft', ...turn, letters: 'cha' },
    { type: 'heckle', ...turn, line: 0, target: 'a'.repeat(8) }, { type: 'truth', ...turn },
    { type: 'serum', ...turn }, { type: 'clue', ...turn }]) {
    assert.deepEqual(parse(move), move)
    assert.equal(parse({ ...move, matchId: 'invalid' }), null)
    const legacy = { ...move, matchId: undefined }
    assert.deepEqual(parse(legacy), JSON.parse(JSON.stringify(legacy)))
    if ('row' in move) assert.equal(parse({ ...move, round: undefined, row: undefined }), null)
  }
})

test('a delayed guess, draft, purchase or trap cannot carry into the same turn of a rematch', async () => {
  const host = (await act({ type: 'create', name: 'Amy' }, 0)).seat!
  const guest = (await act({ type: 'join', code: host.code, name: 'Ben' }, 1)).seat!
  const first = (await act({ type: 'start', ...host }, 2)).view
  const over = 2 + first.turnMs!
  await watch(host, over)
  const lobby = (await watch(guest, over + 20_000))!.view
  const now = over + 20_001
  await assert.rejects(act({ type: 'start', ...host, matchId: first.matchId }, now), /match has ended/)
  const next = (await act({ type: 'start', ...host, matchId: lobby.matchId }, now)).view
  const holder = next.holder === host.id ? host : guest
  const spectator = next.holder === host.id ? guest : host
  const stale = { matchId: first.matchId, round: 1, row: 0 }
  const current = { ...stale, matchId: next.matchId }
  await assert.rejects(act({ type: 'guess', ...holder, ...stale, word: 'chair' }, now), /match has ended/)
  await assert.rejects(act({ type: 'draft', ...holder, ...stale, letters: 'cha' }, now), /match has ended/)
  for (const type of ['truth', 'serum', 'clue'] as const) {
    await assert.rejects(act({ type, ...holder, ...stale }, now), /match has ended/)
    await assert.rejects(act({ type, ...holder, ...current, row: 1 }, now), /turn has ended/)
  }
  const ignored = await act({ type: 'heckle', ...spectator, ...stale, target: holder.id, line: DUCK }, now)
  assert.equal(ignored.view.heckle, null)
  assert.equal(ignored.view.usedTraps, undefined)
  assert.equal(ignored.view.rows.length, 0)
  const clue = await act({ type: 'clue', ...holder, ...current }, now)
  assert.ok(clue.view.clue)
  await assert.rejects(act({ type: 'clue', ...spectator, ...current }, now), /already has this clue/)
  await act({ type: 'draft', ...holder, ...current, letters: 'cha' }, now)
  const passed = await act({ type: 'guess', ...holder, ...current, word: 'chair' }, now)
  assert.equal(passed.view.rows.length, 1)
  await watch(host, now + first.turnMs!)
  await assert.rejects(act({ type: 'again', ...host, matchId: first.matchId }, now + first.turnMs! + 1), /match has ended/)
})

test('concurrent guests return to the same public lobby with the same seats and a new match', async () => {
  const made = await act({ type: 'create', name: 'Kim' }, 0)
  const host = made.seat!
  const guest = (await act({ type: 'join', code: host.code, name: 'Rae' }, 1)).seat!
  const { view } = await act({ type: 'start', ...host }, 2)
  const end = 2 + view.turnMs!
  const results = await watch(guest, end)
  assert.equal(results?.view.returnInMs, 20_000)
  assert.equal(results?.view.matchId, view.matchId)
  assert.equal(results?.wakeAt, end + 20_000)
  assert.equal((await watch(host, end + 19_999))?.view.returnInMs, 1)
  const seen = await Promise.all([guest, host, guest, host].map(seat => watch(seat, end + 20_000)))
  const lobby = seen[0]!.view
  assert.ok(seen.every(s => s?.authorized && s.view.matchId === lobby.matchId))
  assert.notEqual(lobby.matchId, view.matchId)
  assert.equal(lobby.status, 'lobby')
  assert.equal(lobby.settings.public, true)
  assert.equal(lobby.returnInMs, undefined)
  assert.equal(lobby.finalWord, undefined)
  assert.equal(lobby.ended, null)
  assert.equal(lobby.winner, null)
  assert.deepEqual(lobby.players, view.players)
  assert.equal((await act({ type: 'start', ...host }, end + 20_100)).view.matchId, lobby.matchId)
  assert.equal((await watch(guest, end + 20_101))?.view.status, 'playing')
})

test('the results countdown survives host departure and never restarts a bot game by itself', () => {
  const room = game()
  room.players[1].bot = true
  room.players[2].out = true
  catchUp(room, 75_000)
  assert.equal(room.status, 'over')
  applyMove(room, room.players[0], { type: 'leave', code: room.code, token: room.players[0].token }, 78_000)
  assert.equal(room.host, room.players[2].id)
  room.botFillAt = 80_000
  catchUp(room, 95_000)
  assert.equal(room.players.length, 3)
  assert.ok(room.players.some(p => p.bot))
  assert.ok(room.players.every(p => !p.out && !p.left))
  assert.equal(room.botFillAt, undefined)
  assert.equal(catchUp(room, 160_000).status, 'lobby')
  assert.equal(wakeAt(room, 160_000), null)
})

test('a winner who leaves during the countdown keeps their win but gives up their seat', () => {
  const room = game()
  room.players[2].out = true
  catchUp(room, 75_000)
  const winner = room.players[1]
  applyMove(room, winner, { type: 'leave', code: room.code, token: winner.token }, 75_500)
  assert.equal(room.winner, winner.id)
  assert.equal(winner.out, false)
  assert.equal(winner.left, true)
  catchUp(room, 95_000)
  assert.ok(!room.players.some(p => p.id === winner.id))
})

test('Ranked resolves only once and retains both players in a private casual lobby', async () => {
  const id = 'guest:' + '1'.repeat(32)
  const host = (await act({ type: 'ratedQuickplay', name: 'Player A' }, 300_000, { id })).seat!
  const guest = (await act({ type: 'ratedQuickplay', name: 'Player B' }, 300_100, { id: 'guest:' + '2'.repeat(32) })).seat!
  assert.equal(host.code, guest.code)
  const started = await act({ type: 'start', ...host }, 301_000)
  for (const seat of [host, guest]) {
    const duplicate = await act({ type: 'start', ...seat, matchId: started.view.matchId }, 304_000)
    assert.equal(duplicate.view.turnMs, started.view.turnMs! - 3000)
    assert.equal(duplicate.activity, undefined)
  }
  const end = 301_000 + 90_000 + 12_000
  const results = await watch(guest, end)
  assert.equal(results?.view.ratedResult?.settled, true)
  const lobby = (await watch(host, end + 20_000))!.view
  assert.equal(lobby.status, 'lobby')
  assert.equal(lobby.players.length, 2)
  assert.equal(lobby.settings.public, false)
  assert.ok(!lobby.settings.rated)
  assert.equal(lobby.ratedResult, undefined)
  await assert.rejects(act({ type: 'settings', ...host, settings: ratedSettings(2) }, end + 20_001), /new Ranked match/)
  await act({ type: 'start', ...host }, end + 20_002)
  await watch(guest, end + 120_000)
  assert.equal((await getRankProfile(id)).games, 1)
})
