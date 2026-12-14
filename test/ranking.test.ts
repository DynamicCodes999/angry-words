import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { candidates } from '../lib/directory.ts'
import { parsePartyMove } from '../lib/guard.ts'
import { act, lookAt, toPartyView, type Room } from '../lib/party.ts'
import { clearLocalRanks, computeMultiplayerElo, getRankProfile, topRanked } from '../lib/ranking.ts'
import { flexFor, rankedTurnSeconds, STARTING_RATING, tierFor, trickTierFor } from '../lib/rankTiers.ts'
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
  assert.equal(first.view.settings.turnSeconds, 30)
  assert.equal(first.view.settings.lives, 2)
  assert.equal(first.view.settings.heartCap, 2)
  assert.equal(first.view.players[0].rating, STARTING_RATING)
  assert.ok((await candidates(now)).some(c => c.code === first.seat!.code && c.settings.rated))

  // Second player matches straight into the same Rated 1v1 table.
  const second = await act({ type: 'ratedQuickplay', name: 'Sam' }, now + 500, { id: idB })
  assert.ok(second.seat)
  assert.equal(second.view.code, first.seat.code)
  assert.equal(second.view.players.length, 2)

  // Start the match and let turns alternate until one player loses both lives (3 timeouts = Best of 3).
  await act({ type: 'start', code: first.seat.code, token: first.seat.token }, now + 1000, { id: idA })
  const endAt = now + 1000 + 3 * 30_000 + 2 * 6_000 + 100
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

  // Ranked rooms block rematch farming; players queue a fresh match instead.
  await assert.rejects(
    act({ type: 'again', code: first.seat.code, token: first.seat.token }, endAt + 2000, { id: idA }),
    /new Ranked match/,
  )
})

test('ratedQuickplay prefers the open Ranked lobby closest to your Elo', async () => {
  clearLocalRanks()
  const now = 700_000
  // Seed two open Ranked lobbies at different Elo ratings by settling a match first,
  // or by placing a higher-rated player and a lower-rated player in separate open lobbies.
  const highId = 'guest:' + '1'.repeat(32)
  const lowId = 'guest:' + '2'.repeat(32)
  const seekerId = 'guest:' + '3'.repeat(32)

  // Play one match between highId and lowId so highId is 1020 and lowId is 980.
  const seedA = await act({ type: 'ratedQuickplay', name: 'High' }, now, { id: highId })
  const seedB = await act({ type: 'ratedQuickplay', name: 'Low' }, now + 50, { id: lowId })
  await act({ type: 'start', code: seedA.seat!.code, token: seedA.seat!.token }, now + 100, { id: highId })
  // Low forfeits so High becomes 1020 and Low becomes 980.
  await act({ type: 'leave', code: seedB.seat!.code, token: seedB.seat!.token }, now + 200, { id: lowId })
  await act({ type: 'leave', code: seedA.seat!.code, token: seedA.seat!.token }, now + 250, { id: highId })

  // Play a second quick match for High vs seekerId? Even simpler: let seekerId win one match vs lowId so seeker is 1018 (closest to 1020!).
  const s1 = await act({ type: 'ratedQuickplay', name: 'Seeker' }, now + 300, { id: seekerId })
  const s2 = await act({ type: 'ratedQuickplay', name: 'Low' }, now + 350, { id: lowId })
  await act({ type: 'start', code: s1.seat!.code, token: s1.seat!.token }, now + 400, { id: seekerId })
  await act({ type: 'leave', code: s2.seat!.code, token: s2.seat!.token }, now + 450, { id: lowId })
  await act({ type: 'leave', code: s1.seat!.code, token: s1.seat!.token }, now + 500, { id: seekerId })

  // Now open two separate Ranked lobbies: Low (~962) first, High (1020) second.
  const lowLobby = await act({ type: 'ratedQuickplay', name: 'Low' }, now + 600, { id: lowId })
  const highLobby = await act({ type: 'create', name: 'Temp' }, now + 610, { id: highId })
  // Use a separate helper: create Low lobby, then High creates a casual? No, High can't join Low if we want 2 open lobbies,
  // so make Low lobby have same name as High? Even cleaner: test High lobby vs a 3rd player (fresh 1000) vs Low (~962)!
  await act({ type: 'leave', code: highLobby.seat!.code, token: highLobby.seat!.token }, now + 620, { id: highId })
  const midId = 'guest:' + '4'.repeat(32)
  // Low lobby is open with rating ~962. Put High in a second open lobby by having Mid join Low? No, keep Low open and open High with name clash avoided.
  // Actually, High calling ratedQuickplay with name 'Low' skips Low's lobby (name clash) and opens a second Ranked lobby at 1020!
  const highOpen = await act({ type: 'ratedQuickplay', name: 'Low' }, now + 650, { id: highId })
  assert.notEqual(highOpen.view.code, lowLobby.view.code)

  // Seeker (~1018) queues Rated Quickplay -> must match into High's 1020 lobby instead of Low's ~962 lobby!
  const matched = await act({ type: 'ratedQuickplay', name: 'Seeker' }, now + 700, { id: seekerId })
  assert.equal(matched.view.code, highOpen.view.code)
  assert.ok((await getRankProfile(midId)).rating === 1000)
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

test('ranked rooms reject settings edits and scale Norm tricks by Elo tier (plus casual tricks)', async () => {
  clearLocalRanks()
  const now = 950_000
  const a = await act({ type: 'ratedQuickplay', name: 'One' }, now, { id: 'guest:' + 'd'.repeat(32) })
  await assert.rejects(
    act({ type: 'settings', code: a.seat!.code, token: a.seat!.token, settings: DEFAULT_SETTINGS }, now + 50),
    /fixed rules/,
  )

  // Tier progression check.
  assert.equal(trickTierFor(850).chance, 0)
  assert.equal(trickTierFor(850).pool.length, 0)
  assert.ok(trickTierFor(1000).chance > 0 && !trickTierFor(1000).pool.includes('wingdings'))
  assert.ok(trickTierFor(1500).pool.includes('wingdings'))
  assert.ok(trickTierFor(1800).chance > trickTierFor(1200).chance)

  // Low-Elo Ranked room never gets extra Norm tricks; high-Elo Ranked room gets frequent tricks.
  const makeRoom = (rated: boolean, rating: number): Room => ({
    code: 'BCDF', seed: 'elo-tricks', settings: rated ? ratedSettings(2) : DEFAULT_SETTINGS,
    status: 'playing', host: 'a', round: 1, answer: 'wrath', guesses: [{ word: 'crane', by: 'a' }],
    holder: 'b', direction: 1, reversed: false, fuseLit: 0, turnEndsAt: 20_000, ended: null, heckle: null, winner: null,
    players: [
      { id: 'a', token: 'a'.repeat(32), name: 'A', out: false, left: false, solves: 0, rating },
      { id: 'b', token: 'b'.repeat(32), name: 'B', out: false, left: false, solves: 0, rating },
    ],
  })
  let lowHits = 0, highHits = 0, casualHits = 0
  for (let round = 1; round <= 40; round++) {
    const low = makeRoom(true, 850); low.round = round
    const high = makeRoom(true, 1800); high.round = round
    const casual = makeRoom(false, 1000); casual.round = round
    if (toPartyView(low, 1000).trick) lowHits++
    if (toPartyView(high, 1000).trick) highHits++
    if (toPartyView(casual, 1000).trick) casualHits++
  }
  assert.equal(lowHits, 0)
  assert.ok(highHits >= 20, `expected frequent high-Elo tricks, got ${highHits}/40`)
  assert.ok(casualHits >= 3, `expected casual Hot Head tricks, got ${casualHits}/40`)
})

test('high-Elo Ranked speeds up the turn clock from 30s, unlocks 3D flex tiers, tracks 3+ win streaks and pays streak bounties', () => {
  // Starting Elo gets 30s, stepping down at Heated (25s), Furious (20s), and Meltdown (15s).
  assert.equal(rankedTurnSeconds(1000), 30)
  assert.equal(rankedTurnSeconds(1249), 30)
  assert.equal(rankedTurnSeconds(1250), 25)
  assert.equal(rankedTurnSeconds(1449), 25)
  assert.equal(rankedTurnSeconds(1450), 20)
  assert.equal(rankedTurnSeconds(1699), 20)
  assert.equal(rankedTurnSeconds(1700), 15)

  // Ranked-exclusive 3D cosmetics unlock by peak rating.
  assert.equal(flexFor(1249, 5), undefined)
  assert.equal(flexFor(1250, 0), undefined)
  assert.equal(flexFor(1250, 1), 'heated')
  assert.equal(flexFor(1450, 1), 'furious')
  assert.equal(flexFor(1700, 1), 'meltdown')

  // Breaking a 3+ Ranked win streak awards +5 bounty Elo.
  const bountyMatch = computeMultiplayerElo([
    { id: 'champ', name: 'Champ', rating: 1200, games: 10, wins: 8, peak: 1200, streak: 4, won: false, left: false, outOrder: 1, solves: 0, passes: 2 },
    { id: 'slayer', name: 'Slayer', rating: 1200, games: 10, wins: 5, peak: 1200, streak: 0, won: true, left: false, outOrder: Infinity, solves: 1, passes: 3 },
  ])
  assert.equal(bountyMatch.slayer.bounty, 5)
  assert.equal(bountyMatch.slayer.delta, 17) // 12 base Elo + 5 bounty
  assert.equal(bountyMatch.champ.bounty, undefined)

  // toPartyView surfaces the faster clock, winStreak (3+), and rankFlex.
  const highRoom: Room = {
    code: 'BCDF', seed: 'fast-clock', settings: ratedSettings(2),
    status: 'playing', host: 'a', round: 1, answer: 'wrath', guesses: [],
    holder: 'a', direction: 1, reversed: false, fuseLit: 0, turnEndsAt: 10_000, ended: null, heckle: null, winner: null,
    players: [
      { id: 'a', token: 'a'.repeat(32), name: 'A', out: false, left: false, solves: 0, rating: 1750, winStreak: 4, rankFlex: 'meltdown' },
      { id: 'b', token: 'b'.repeat(32), name: 'B', out: false, left: false, solves: 0, rating: 1700, winStreak: 1, rankFlex: 'furious' },
    ],
  }
  const view = toPartyView(highRoom, 0)
  assert.equal(view.settings.turnSeconds, 15)
  assert.equal(view.players[0].winStreak, 4)
  assert.equal(view.players[0].rankFlex, 'meltdown')
  assert.equal(view.players[1].winStreak, undefined)
  assert.equal(view.players[1].rankFlex, 'furious')
})
