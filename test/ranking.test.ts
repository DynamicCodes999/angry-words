import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { candidates } from '../lib/directory.ts'
import { parsePartyMove } from '../lib/guard.ts'
import { act, lookAt } from '../lib/party.ts'
import { clearLocalRanks, computeMultiplayerElo, getRankProfile, topRanked } from '../lib/ranking.ts'
import { STARTING_RATING, tierFor } from '../lib/rankTiers.ts'
import { DEFAULT_SETTINGS, ratedSettings, readRoomSettings } from '../lib/roomSettings.ts'

test('rated room settings enforce competitive rules while preserving casual settings', () => {
  const r2 = ratedSettings(2)
  assert.deepEqual(readRoomSettings(r2), r2)
  assert.deepEqual(readRoomSettings(ratedSettings(6)), ratedSettings(6))
  // Reject tampered rated rooms (private, wrong clock, wrong lives, wrong cap).
  assert.equal(readRoomSettings({ ...r2, public: false }), null)
  assert.equal(readRoomSettings({ ...r2, turnSeconds: 20 }), null)
  assert.equal(readRoomSettings({ ...r2, lives: 1 }), null)
  assert.equal(readRoomSettings({ ...r2, heartCap: 5 }), null)
  assert.equal(readRoomSettings({ ...r2, pointsPerHeart: 300 }), null)
  // Casual settings remain exact 6-key objects.
  assert.deepEqual(readRoomSettings({ ...DEFAULT_SETTINGS, rated: false }), DEFAULT_SETTINGS)
  // Guard accepts ratedQuickplay with the same validation as quickplay.
  const move = { type: 'ratedQuickplay', name: 'Alex', auto: true }
  assert.deepEqual(parsePartyMove(JSON.stringify(move)), move)
  assert.equal(parsePartyMove(JSON.stringify({ type: 'ratedQuickplay', name: 123 })), null)
})

test('multiplayer Elo awards fair deltas for 1v1 duels, upsets, 4-player tables and tier promotions', () => {
  // Equal 1v1 provisional duel (K=40 -> +20 / -20).
  const equal = computeMultiplayerElo([
    { id: 'a', name: 'A', rating: 1000, games: 0, wins: 0, peak: 1000, won: true, left: false, outOrder: Infinity, solves: 1, passes: 2 },
    { id: 'b', name: 'B', rating: 1000, games: 0, wins: 0, peak: 1000, won: false, left: false, outOrder: 1, solves: 0, passes: 2 },
  ])
  assert.equal(equal.a.delta, 20)
  assert.equal(equal.b.delta, -20)

  // Underdog beats higher-rated opponent and promotes from Mild (1085) to Steaming (1100+).
  const upset = computeMultiplayerElo([
    { id: 'u', name: 'Underdog', rating: 1085, games: 1, wins: 1, peak: 1085, won: true, left: false, outOrder: Infinity, solves: 1, passes: 3 },
    { id: 'f', name: 'Fav', rating: 1300, games: 20, wins: 15, peak: 1320, won: false, left: false, outOrder: 1, solves: 0, passes: 2 },
  ])
  assert.ok(upset.u.delta > 25)
  assert.equal(upset.u.promoted, 'steaming')
  assert.equal(tierFor(upset.u.after).id, 'steaming')

  // 4-player table orders by elimination order (winner > 2nd > 3rd > 4th).
  const ffa = computeMultiplayerElo([
    { id: 'p1', name: 'P1', rating: 1000, games: 10, wins: 5, peak: 1000, won: true, left: false, outOrder: Infinity, solves: 1, passes: 4 },
    { id: 'p2', name: 'P2', rating: 1000, games: 10, wins: 5, peak: 1000, won: false, left: false, outOrder: 3, solves: 0, passes: 3 },
    { id: 'p3', name: 'P3', rating: 1000, games: 10, wins: 5, peak: 1000, won: false, left: false, outOrder: 2, solves: 0, passes: 2 },
    { id: 'p4', name: 'P4', rating: 1000, games: 10, wins: 5, peak: 1000, won: false, left: false, outOrder: 1, solves: 0, passes: 1 },
  ])
  assert.ok(ffa.p1.delta > ffa.p2.delta && ffa.p2.delta > ffa.p3.delta && ffa.p3.delta > ffa.p4.delta)
})

test('ratedQuickplay pairs players, settles ratings atomically once on timeout, and populates Top Ranked', async () => {
  clearLocalRanks()
  const now = 500_000
  const idA = 'guest:' + 'a'.repeat(32)
  const idB = 'guest:' + 'b'.repeat(32)

  // First player opens a Rated 1v1 lobby automatically.
  const first = await act({ type: 'ratedQuickplay', name: 'Alex' }, now, { id: idA })
  assert.ok(first.seat)
  assert.equal(first.view.settings.rated, true)
  assert.equal(first.view.settings.seats, 2)
  assert.equal(first.view.settings.turnSeconds, 15)
  assert.equal(first.view.settings.lives, 2)
  assert.equal(first.view.players[0].rating, STARTING_RATING)
  assert.ok((await candidates(now)).some(c => c.code === first.seat!.code && c.settings.rated))

  // Second player matches straight into the same Rated 1v1 table.
  const second = await act({ type: 'ratedQuickplay', name: 'Sam' }, now + 500, { id: idB })
  assert.ok(second.seat)
  assert.equal(second.view.code, first.seat.code)
  assert.equal(second.view.players.length, 2)

  // Start the match and let turns alternate until one player loses both lives (3 timeouts).
  await act({ type: 'start', code: first.seat.code, token: first.seat.token }, now + 1000, { id: idA })
  const endAt = now + 1000 + 3 * 15_000 + 2 * 6_000 + 100
  const seen1 = await lookAt(first.seat.code, endAt)
  assert.ok(seen1)
  assert.equal(seen1.view.status, 'over')
  assert.equal(seen1.view.ratedResult?.settled, true)
  const winnerId = seen1.view.winner!
  const loserId = seen1.view.players.find(p => p.id !== winnerId)!.id
  assert.equal(seen1.view.ratedResult!.changes[winnerId].delta, 20)
  assert.equal(seen1.view.ratedResult!.changes[loserId].delta, -20)

  // Re-reading lookAt must NOT double-settle ratings.
  const seen2 = await lookAt(first.seat.code, endAt + 1000)
  assert.deepEqual(seen2?.view.ratedResult, seen1.view.ratedResult)

  const winnerRatingId = winnerId === first.seat.id ? idA : idB
  const loserRatingId = loserId === first.seat.id ? idA : idB
  const winProfile = await getRankProfile(winnerRatingId)
  const loseProfile = await getRankProfile(loserRatingId)
  assert.equal(winProfile.rating, 1020)
  assert.equal(winProfile.wins, 1)
  assert.equal(winProfile.games, 1)
  assert.equal(winProfile.rank, 1)
  assert.equal(loseProfile.rating, 980)
  assert.equal(loseProfile.wins, 0)
  assert.equal(loseProfile.games, 1)
  assert.equal(loseProfile.rank, 2)

  const board = await topRanked()
  assert.equal(board.length, 2)
  assert.equal(board[0].rating, 1020)
  assert.equal(board[1].rating, 980)

  // Rematch clears ratedResult and refreshes updated ratings into the lobby.
  const rematch = await act({ type: 'again', code: first.seat.code, token: first.seat.token }, endAt + 2000, { id: idA })
  assert.equal(rematch.view.ratedResult, undefined)
  assert.equal(rematch.view.players.find(p => p.id === winnerId)?.rating, 1020)
})

test('same rating identity in multiple seats cannot farm Elo', async () => {
  clearLocalRanks()
  const now = 900_000
  const sameId = 'guest:' + 'c'.repeat(32)
  const a = await act({ type: 'ratedQuickplay', name: 'One' }, now, { id: sameId })
  const b = await act({ type: 'join', code: a.seat!.code, name: 'Two' }, now + 100, { id: sameId })
  await act({ type: 'start', code: a.seat!.code, token: a.seat!.token }, now + 200, { id: sameId })
  const afterLeave = await act({ type: 'leave', code: b.seat!.code, token: b.seat!.token }, now + 300, { id: sameId })
  assert.equal(afterLeave.view.status, 'over')
  assert.equal(afterLeave.view.ratedResult?.settled, false)
  assert.match(afterLeave.view.ratedResult?.reason ?? '', /Same player/)
  assert.equal((await getRankProfile(sameId)).games, 0)
})
