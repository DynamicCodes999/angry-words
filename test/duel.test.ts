import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { partyLine } from '../lib/copy.ts'
import { act, applyMove, catchUp, lookAt, toPartyView, wakeAt, type Room } from '../lib/party.ts'
import { isKnockout } from '../lib/pressure.ts'
import { DEFAULT_SETTINGS, ratedSettings, type RoomSettings } from '../lib/roomSettings.ts'

const casual = { ...DEFAULT_SETTINGS, lives: 2, heartCap: 2, pointsPerHeart: 300, turnSeconds: 8 }

function start(settings: RoomSettings, ids = ['a', 'b'], seed = 'duel'): Room {
  const players = ids.map(id => ({ id, token: id.repeat(32), name: id, out: false, left: false, solves: 0 }))
  const room: Room = {
    code: 'BCDF', settings, seed, players, host: 'a', status: 'lobby', round: 0, answer: '',
    guesses: [], holder: null, direction: 1, reversed: false, fuseLit: 0, ended: null, heckle: null, winner: null,
  }
  applyMove(room, players[0], {
    type: ids.length === 1 ? 'fillBots' : 'start', code: room.code, token: players[0].token,
  }, 0)
  return room
}

function guess(room: Room, word: string, now: number) {
  const player = room.players.find(p => p.id === room.holder)!
  applyMove(room, player, { type: 'guess', code: room.code, token: player.token, word }, now)
}

test('two casual warm-up solves keep both players safe, then a solve ends a one-heart duel', () => {
  const room = start({ ...casual, lives: 1 })
  for (let round = 1; round <= 2; round++) {
    assert.equal(isKnockout(room), false)
    const now = room.fuseLit + 1000
    guess(room, room.answer, now)
    assert.equal(toPartyView(room, now).ended?.lostHeart, undefined)
    assert.ok(room.players.every(p => p.lives === 1))
    catchUp(room, now + 6000)
  }
  const view = toPartyView(room, room.fuseLit)
  assert.equal(isKnockout(view), true)
  const waiting = view.players.find(p => p.id !== view.holder)!
  assert.match(partyLine(view, waiting.id).means!, /take a heart/)
  assert.ok(view.players.every(p => p.points === 0))
  const winner = room.holder
  const rival = room.players.find(p => p.id !== winner)!
  const end = room.fuseLit + 1000
  guess(room, room.answer, end)
  const result = toPartyView(room, end)
  assert.equal(result.ended?.lostHeart, rival.id)
  assert.equal(result.winner, winner)
  assert.equal(result.status, 'over')
  assert.equal(rival.outOrder, 1)
  assert.equal(rival.lives, 0)
  const reset = end + result.returnInMs!
  const lobby = toPartyView(catchUp(room, reset), reset)
  assert.equal(lobby.status, 'lobby')
  assert.equal(isKnockout(lobby), false)
  assert.ok(lobby.players.every(p => !p.out && p.lives === 1 && !p.points))
})

// Four angry passes each plus a solve used to restore even a Ranked heart.
const passes = ['anger', 'wrath', 'brawl', 'irate', 'spite', 'scowl', 'snarl', 'stomp', 'vexed']
for (const settings of [casual, { ...casual, lives: 5, heartCap: 5 }, ratedSettings()]) {
  for (const outcome of ['solved', 'boom']) {
    const mode = settings.rated ? 'Ranked' : 'casual'
    test(`${mode}, ${settings.lives} hearts, ${outcome} — hot passes cannot sustain a duel`, () => {
      const room = start(settings)
      const grace = settings.rated ? 0 : 2
      const limit = grace + 2 * settings.heartCap - 1
      for (let round = 1; round <= limit; round++) {
        let now = room.fuseLit
        assert.equal(isKnockout(room), round > grace)
        const before = room.players.map(p => p.lives!)
        for (const word of passes.filter(w => w !== room.answer).slice(0, 8)) {
          now += 1000
          guess(room, word, now)
        }
        const loser = room.players.find(p => outcome === 'boom' ? p.id === room.holder : p.id !== room.holder)!
        if (outcome === 'boom') {
          now = room.turnEndsAt!
          catchUp(room, now)
        } else {
          now += 1000
          guess(room, room.answer, now)
        }
        const view = toPartyView(room, now)
        assert.equal(view.ended?.how, outcome)
        if (round > grace) {
          before[room.players.indexOf(loser)]--
          assert.deepEqual(view.players.map(p => p.lives), before)
          assert.ok(view.players.every(p => p.points === 0))
          if (outcome === 'solved') assert.equal(view.ended?.lostHeart, loser.id)
        }
        if (view.status === 'over') break
        catchUp(room, now + view.nextRound!.inMs)
      }
      assert.equal(room.status, 'over')
      assert.equal(room.winner, room.players.find(p => !p.out)?.id)
      assert.equal(room.outCount, 1)
    })
  }
}

test('larger casual rooms still earn hearts until only two active players remain', () => {
  const room = start({ ...casual, lives: 1 }, ['a', 'b', 'c'])
  room.round = 6
  const solver = room.players.find(p => p.id === room.holder)!
  solver.points = 100
  guess(room, room.answer, 1000)
  assert.equal(solver.lives, 2)
  assert.ok(room.players.every(p => !p.out))
  catchUp(room, 7000)
  applyMove(room, solver, { type: 'leave', code: room.code, token: solver.token }, 7100)
  assert.equal(isKnockout(room), true)
  guess(room, room.answer, 8000)
  assert.equal(room.status, 'over')
  assert.equal(solver.outOrder, 1)
  assert.equal(room.outCount, 2)
})

test('two surviving bots finish even when the human spectator enabled cheap extra hearts', () => {
  for (let i = 1; i <= 10; i++) {
    const room = start({ ...casual, lives: 1, heartCap: 3 }, ['a'], 'test-case-' + i)
    let now = room.turnEndsAt!
    catchUp(room, now)
    assert.equal(room.players[0].out, true)
    for (let tick = 0; tick < 1000 && room.status === 'playing'; tick++) {
      const next = wakeAt(room, now)
      assert.ok(next && next > now)
      now = Math.ceil(next)
      catchUp(room, now)
      assert.ok(room.round <= 7, 'two warm-up rounds plus at most five heart losses')
    }
    assert.equal(room.status, 'over')
    assert.ok(room.players.find(p => p.id === room.winner)?.bot)
  }
})

test('a returning spectator sees the full results countdown after a bot won by solving', () => {
  const room = start({ ...casual, lives: 1 }, ['a'])
  catchUp(room, room.turnEndsAt! + 6000)
  assert.ok(room.players.find(p => p.id === room.holder)?.bot)
  room.round = 3
  room.botInput = { word: room.answer, start: room.fuseLit }
  room.botActAt = room.fuseLit + 3500
  const now = 30 * 60_000
  const result = toPartyView(catchUp(room, now), now)
  assert.equal(result.ended?.how, 'solved')
  assert.equal(result.status, 'over')
  assert.equal(result.returnInMs, 20_000)
  assert.equal(wakeAt(room, now), now + 20_000)
  assert.equal(catchUp(room, now + 20_000).status, 'lobby')
})

test('a reconnect catches up all 39 timeouts in an idle eight-player room', async () => {
  const host = (await act({ type: 'create', name: 'Lea' }, 0)).seat!
  const seats = [host]
  const settings = { ...casual, seats: 8, lives: 5, heartCap: 5 }
  await act({ type: 'settings', ...host, settings }, 0)
  for (const name of ['Amy', 'Ben', 'Cal', 'Dan', 'Eva', 'Flo', 'Gus']) {
    seats.push((await act({ type: 'join', code: host.code, name }, 0)).seat!)
  }
  await act({ type: 'start', ...host }, 0)
  let now = 30 * 60_000
  // A browser can send a queued move before its stream has resumed.
  for (const seat of seats) {
    await assert.rejects(act({ type: 'guess', ...seat, word: 'wrath' }, now), /turn has ended/)
    await assert.rejects(act({ type: 'draft', ...seat, letters: 'w' }, now), /turn has ended/)
  }
  let seen = (await lookAt(host.code, now))!
  for (let retry = 0; retry < 4 && seen.view.status === 'playing'; retry++) {
    assert.ok(seen.wakeAt && seen.wakeAt > now, 'a partial catch-up must schedule the rest')
    now = seen.wakeAt
    const previous = seen.view.round
    seen = (await lookAt(host.code, now))!
    assert.ok(seen.view.round > previous || seen.view.status === 'over')
  }
  assert.equal(seen.view.status, 'over')
  assert.equal(seen.view.round, 39)
  assert.equal(seen.view.players.filter(p => p.out).length, 7)
  assert.equal((await lookAt(host.code, now))?.view.winner, seen.view.winner)
})
