import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  activeChallenges,
  advanceGoals,
  dailyChallenges,
  evaluateChallenges,
  readGoalProgress,
  resetGoalProgress,
  shareDramaLine,
} from '../lib/challenges.ts'
import { applyMove as applySolo, dealDaily, Nope, toView, type Game } from '../lib/game.ts'
import { parseMove, parsePartyMove } from '../lib/guard.ts'
import { preset, readOutfit, unlockedOutfit } from '../lib/outfit.ts'
import { clearPlayerOutfitMemory, readPlayerOutfit, writePlayerOutfit } from '../lib/outfitStore.ts'
import { BLUFFS } from '../lib/tricks.ts'
import { applyMove as applyParty, toPartyView, type Room } from '../lib/party.ts'
import { DEFAULT_SETTINGS, ratedSettings } from '../lib/roomSettings.ts'
import {
  buyGear,
  buyPowerup,
  buyTrap,
  consumePowerup,
  creditRage,
  effectiveLoadout,
  effectiveTrap,
  EMPTY_SHOP,
  equipGear,
  equipTrap,
  PARTY_CLUE_COST,
  partyHeatReward,
  readShop,
  seedShopFromTally,
  removeTrapFromLoadout,
  SHOP_GEAR,
  spendHeat,
  toggleTrapLoadout,
  writeShop,
} from '../lib/shop.ts'

test("Conrad's Legit Shop wallet credits once per ID, buys 3D gear, traps, and power-ups, and enforces Ranked trap bans", () => {
  writeShop(EMPTY_SHOP, false)
  creditRage('daily:2026-06-01', 1100, false)
  // Duplicate ID must not double-credit.
  assert.equal(creditRage('daily:2026-06-01', 1100, false).rage, 1100)

  // Can't buy item costing more than balance.
  assert.equal(buyGear(9, false).ok, false)

  // Buy Devil horns (500) -> 600 Heat left, auto-equipped.
  const g = buyGear(1, false)
  assert.equal(g.ok, true)
  assert.equal(g.state.rage, 600)
  assert.deepEqual(g.state.gear, [1])
  assert.equal(g.state.equippedGear, 1)
  // Cannot equip unowned gear (2 = Boxing gloves).
  assert.equal(equipGear(2, false).equippedGear, 1)
  // Unequipping sets explicit null so it stays off when returning to Hot Head.
  assert.equal(equipGear(null, false).equippedGear, null)
  // Re-equipping owned gear restores it.
  assert.equal(equipGear(1, false).equippedGear, 1)

  // Buy Ink bomb (600) -> 0 Heat left, auto-equipped.
  const t = buyTrap('ink', false)
  assert.equal(t.ok, true)
  assert.equal(t.state.rage, 0)
  assert.equal(t.state.equippedTrap, 'ink')
  assert.equal(effectiveTrap('ink', true), 'ink')
  assert.equal(effectiveTrap('quake', true), 'quake')
  assert.equal(effectiveTrap('cipher', true), 'duck')
  assert.equal(effectiveTrap('blind', true), 'duck')
  assert.equal(effectiveTrap('steal', true), 'duck')
  assert.equal(effectiveTrap('scramble', true), 'duck')
  assert.equal(effectiveTrap('cipher', false), 'cipher')
  assert.equal(effectiveTrap('scramble', false), 'scramble')
  assert.equal(equipTrap('duck', false).equippedTrap, 'duck')

  // Buy and consume Daily power-ups.
  creditRage('party:match-1', 300, false)
  assert.equal(buyPowerup('truth', false).state.powerups.truth, 1)
  assert.equal(buyPowerup('shield', false).state.powerups.shield, 1)
  assert.equal(consumePowerup('truth', false), true)
  assert.equal(consumePowerup('truth', false), false)
})

test('shopGear validates cleanly on Outfit and survives reward stripping', () => {
  const base = preset(2)
  for (const item of SHOP_GEAR) {
    const equipped = { ...base, shopGear: item.id }
    assert.deepEqual(readOutfit(equipped), equipped)
    assert.deepEqual(unlockedOutfit({ ...equipped, reward: 6 }, 0), equipped)
  }
  assert.deepEqual(readOutfit({ ...base, shopGear: 0 }), base)
  assert.equal(readOutfit({ ...base, shopGear: 99 }), null)
  assert.equal(readOutfit({ ...base, shopGear: -1 }), null)
})

test('Daily Truth Lens exposes the newest hidden lie without spending a guess', () => {
  assert.deepEqual(parseMove(JSON.stringify({ type: 'truth' })), { type: 'truth' })
  // Pick a regular Monday with 1 lie on row 2.
  let game = { ...dealDaily('2026-06-01'), answer: 'wrath' }
  game = applySolo(game, { type: 'guess', word: 'anger' })
  // Row 0 is honest -> truth move rejected.
  assert.throws(() => applySolo(game, { type: 'truth' }), Nope)
  game = applySolo(game, { type: 'guess', word: 'brawl' })
  assert.equal(toView(game).rows[1].hiddenLies, 1)
  // Truth lens reveals the hidden lie immediately with still only 2 guesses used.
  game = applySolo(game, { type: 'truth' })
  const view = toView(game)
  assert.equal(view.rows.length, 2)
  assert.equal(view.rows[1].hiddenLies, 0)
  assert.equal(view.rows[1].lies.length, 1)
  // Using truth again on the same row fails cleanly.
  assert.throws(() => applySolo(game, { type: 'truth' }), Nope)
})

test('swappable Hot Head traps apply ink, cipher, and time steal, while Ranked bans casual-only traps', () => {
  const token = 'b'.repeat(32)
  const parsed = parsePartyMove(JSON.stringify({ type: 'heckle', code: 'BCDF', token, line: 2, trap: 'steal', target: 'aaaaaaaa', round: 1, row: 0 }))
  assert.ok(parsed && parsed.type === 'heckle' && parsed.trap === 'steal')
  assert.equal(parsePartyMove(JSON.stringify({ type: 'heckle', code: 'BCDF', token, line: 2, trap: 'fake', target: 'aaaaaaaa', round: 1, row: 0 })), null)

  const makeRoom = (rated: boolean): Room => ({
    code: 'BCDF', seed: 'trap-test', settings: rated ? ratedSettings(2) : DEFAULT_SETTINGS,
    status: 'playing', host: 'a', round: 1, answer: 'wrath', guesses: [],
    holder: 'a', direction: 1, reversed: false, fuseLit: 0, turnEndsAt: 20_000, ended: null, heckle: null, winner: null,
    players: [
      { id: 'a', token: 'a'.repeat(32), name: 'A', out: false, left: false, solves: 0, rating: 1000 },
      { id: 'b', token: 'b'.repeat(32), name: 'B', out: false, left: false, solves: 0, rating: 1000 },
    ],
  })

  // Casual Ink bomb forces ink trick on the holder.
  const inkRoom = makeRoom(false)
  applyParty(inkRoom, inkRoom.players[1], { type: 'heckle', code: 'BCDF', token, line: 2, trap: 'ink', target: 'a', round: 1, row: 0 }, 5_000)
  assert.equal(toPartyView(inkRoom, 5_000).trick, 'ink')

  // Casual Cipher hex forces wingdings on the holder.
  const cipherRoom = makeRoom(false)
  applyParty(cipherRoom, cipherRoom.players[1], { type: 'heckle', code: 'BCDF', token, line: 2, trap: 'cipher', target: 'a', round: 1, row: 0 }, 5_000)
  assert.equal(toPartyView(cipherRoom, 5_000).trick, 'wingdings')

  // Casual Time thief shaves 4 seconds off turnEndsAt (20_000 -> 16_000), floored at 5s remaining.
  const stealRoom = makeRoom(false)
  applyParty(stealRoom, stealRoom.players[1], { type: 'heckle', code: 'BCDF', token, line: 2, trap: 'steal', target: 'a', round: 1, row: 0 }, 5_000)
  assert.equal(stealRoom.turnEndsAt, 16_000)

  // Ranked blocks Cipher hex and Time thief, but allows Ink bomb.
  const rankedRoom = makeRoom(true)
  assert.throws(
    () => applyParty(rankedRoom, rankedRoom.players[1], { type: 'heckle', code: 'BCDF', token, line: 2, trap: 'cipher', target: 'a', round: 1, row: 0 }, 5_000),
    /banned in Ranked/,
  )
  assert.throws(
    () => applyParty(rankedRoom, rankedRoom.players[1], { type: 'heckle', code: 'BCDF', token, line: 2, trap: 'steal', target: 'a', round: 1, row: 0 }, 5_000),
    /banned in Ranked/,
  )
  applyParty(rankedRoom, rankedRoom.players[1], { type: 'heckle', code: 'BCDF', token, line: 2, trap: 'ink', target: 'a', round: 1, row: 0 }, 5_000)
  assert.equal(toPartyView(rankedRoom, 5_000).trick, 'ink')
})

test('Hot Head and Ranked Heat scales with the result and how well you played', () => {
  const base = { won: true, rated: false, players: 2, passes: 3, solves: 0, livesLeft: 1, heartCap: 1, rounds: 2, points: 150 }
  const casualWin = partyHeatReward(base)
  const casualLoss = partyHeatReward({ ...base, won: false, livesLeft: 0 })
  const busyWin = partyHeatReward({ ...base, passes: 8, solves: 2, rounds: 5, points: 900 })
  const crowdWin = partyHeatReward({ ...base, players: 6 })
  const rankedWin = partyHeatReward({ ...base, rated: true, ratingDelta: 18, winStreak: 3 })
  const rankedLossDelta = partyHeatReward({ ...base, rated: true, won: false, livesLeft: 0, ratingDelta: -15 })

  assert.ok(casualWin > casualLoss)
  assert.ok(busyWin > casualWin)
  assert.ok(crowdWin > casualWin)
  assert.ok(rankedWin > casualWin)
  assert.ok(rankedLossDelta >= 20)
  for (const amount of [casualWin, casualLoss, busyWin, crowdWin, rankedWin, rankedLossDelta]) {
    assert.equal(amount % 5, 0)
  }
})

test('power-ups cap at 3 owned and can be bought again once used', () => {
  writeShop({ ...EMPTY_SHOP, rage: 1000, powerups: { truth: 0, shield: 0, serum: 0 } }, false)
  assert.equal(buyPowerup('shield', false).ok, true)
  assert.equal(buyPowerup('shield', false).ok, true)
  assert.equal(buyPowerup('shield', false).ok, true)
  // 4th purchase refused at cap of 3!
  const capped = buyPowerup('shield', false)
  assert.equal(capped.ok, false)
  assert.equal(capped.state.powerups.shield, 3)
  assert.equal(capped.state.rage, 700)
  // After consuming one, player can buy back up to 3.
  assert.equal(consumePowerup('shield', false), true)
  const refill = buyPowerup('shield', false)
  assert.equal(refill.ok, true)
  assert.equal(refill.state.powerups.shield, 3)
})

test('Casual Hot Head Truth Lens exposes the newest hidden lie, while Ranked blocks power-ups', () => {
  const makeRoom = (rated: boolean): Room => ({
    code: 'BCDF', seed: 'truth-test', settings: rated ? ratedSettings(2) : DEFAULT_SETTINGS,
    status: 'playing', host: 'a', round: 1, answer: 'wrath', guesses: [],
    holder: 'a', direction: 1, reversed: false, fuseLit: 0, turnEndsAt: 75_000, ended: null, heckle: null, winner: null,
    players: [
      { id: 'a', token: 'a'.repeat(32), name: 'A', out: false, left: false, solves: 0, rating: 1000 },
      { id: 'b', token: 'b'.repeat(32), name: 'B', out: false, left: false, solves: 0, rating: 1000 },
    ],
  })
  const casual = makeRoom(false)
  applyParty(casual, casual.players[0], { type: 'guess', code: 'BCDF', token: casual.players[0].token, word: 'apple' }, 100)
  applyParty(casual, casual.players[1], { type: 'guess', code: 'BCDF', token: casual.players[1].token, word: 'crane' }, 200)
  const before = toPartyView(casual, 200)
  assert.equal(before.rows[1].hiddenLies, 1)
  applyParty(casual, casual.players[0], { type: 'truth', code: 'BCDF', token: casual.players[0].token }, 250)
  const after = toPartyView(casual, 250)
  assert.equal(after.rows[1].hiddenLies, 0)
  assert.equal(after.rows[1].lies.length, 1)

  const ranked = makeRoom(true)
  applyParty(ranked, ranked.players[0], { type: 'guess', code: 'BCDF', token: ranked.players[0].token, word: 'apple' }, 100)
  applyParty(ranked, ranked.players[1], { type: 'guess', code: 'BCDF', token: ranked.players[1].token, word: 'crane' }, 200)
  assert.throws(
    () => applyParty(ranked, ranked.players[0], { type: 'truth', code: 'BCDF', token: ranked.players[0].token }, 250),
    /Ranked/,
  )
})

test('Truth Serum removes lies in Solo (2 guesses) and Casual Hot Head (3 turns), and Solo forfeit ends the round', () => {
  let solo: Game = { id: '2026-12-10', day: '2026-12-10', daily: true, answer: 'wrath', guesses: [], hinted: false }
  solo = applySolo(solo, { type: 'guess', word: 'anger' })
  solo = applySolo(solo, { type: 'serum' })
  assert.equal(toView(solo).honestLeft, 2)
  solo = applySolo(solo, { type: 'guess', word: 'angst' })
  assert.equal(toView(solo).rows[1].hiddenLies, 0)
  assert.equal(toView(solo).honestLeft, 1)
  solo = applySolo(solo, { type: 'forfeit' })
  assert.equal(toView(solo).status, 'lost')

  const casual: Room = {
    code: 'BCDF', seed: 'serum-test', settings: DEFAULT_SETTINGS,
    status: 'playing', host: 'a', round: 1, answer: 'wrath', guesses: [],
    holder: 'a', direction: 1, reversed: false, fuseLit: 0, turnEndsAt: 75_000, ended: null, heckle: null, winner: null,
    players: [
      { id: 'a', token: 'a'.repeat(32), name: 'A', out: false, left: false, solves: 0, rating: 1000 },
      { id: 'b', token: 'b'.repeat(32), name: 'B', out: false, left: false, solves: 0, rating: 1000 },
    ],
  }
  applyParty(casual, casual.players[0], { type: 'guess', code: 'BCDF', token: casual.players[0].token, word: 'apple' }, 100)
  applyParty(casual, casual.players[1], { type: 'serum', code: 'BCDF', token: casual.players[1].token }, 150)
  assert.equal(toPartyView(casual, 150).honestTurns, 3)
  applyParty(casual, casual.players[1], { type: 'guess', code: 'BCDF', token: casual.players[1].token, word: 'crane' }, 200)
  const after = toPartyView(casual, 200)
  assert.equal(after.rows[1].hiddenLies, 0)
  assert.equal(after.honestTurns, 2)
})

test('Hot Head clues stay hidden during play until purchased with Heat, and stay disabled in Ranked', () => {
  const casual: Room = {
    code: 'BCDF', seed: 'clue-test', settings: DEFAULT_SETTINGS,
    status: 'playing', host: 'a', round: 1, answer: 'wrath', guesses: [],
    holder: 'a', direction: 1, reversed: false, fuseLit: 0, turnEndsAt: 75_000, ended: null, heckle: null, winner: null,
    players: [
      { id: 'a', token: 'a'.repeat(32), name: 'A', out: false, left: false, solves: 0, rating: 1000 },
      { id: 'b', token: 'b'.repeat(32), name: 'B', out: false, left: false, solves: 0, rating: 1000 },
    ],
  }
  // Even at high rage (near end of turn), no free clue is given during play.
  assert.equal(toPartyView(casual, 65_000).clue, null)

  writeShop({ ...EMPTY_SHOP, rage: 100 }, false)
  applyParty(casual, casual.players[0], { type: 'clue', code: 'BCDF', token: casual.players[0].token }, 65_000)
  assert.equal(spendHeat(PARTY_CLUE_COST, false), true)
  assert.equal(readShop(false).rage, 100 - PARTY_CLUE_COST)
  assert.ok(toPartyView(casual, 65_000).clue)
  assert.equal(spendHeat(PARTY_CLUE_COST, false), false)

  const ranked: Room = { ...casual, settings: ratedSettings(2), clueUnlocked: undefined }
  assert.throws(
    () => applyParty(ranked, ranked.players[0], { type: 'clue', code: 'BCDF', token: ranked.players[0].token }, 1000),
    /Ranked/,
  )
})

test('Hot Head 3-trap loadout caps at 3 slots, toggles cleanly, and filters Ranked-only traps', () => {
  writeShop({ ...EMPTY_SHOP, rage: 5000, traps: ['duck'], equippedTrap: 'duck', trapLoadout: ['duck'] }, false)
  // Buying 2 more traps fills slots 2 and 3 automatically.
  assert.equal(buyTrap('ink', false).ok, true)
  assert.equal(buyTrap('quake', false).ok, true)
  assert.deepEqual(readShop(false).trapLoadout, ['duck', 'ink', 'quake'])

  // Buying a 4th trap (cipher) keeps loadout at 3.
  assert.equal(buyTrap('cipher', false).ok, true)
  assert.equal(readShop(false).trapLoadout.length, 3)
  assert.ok(readShop(false).trapLoadout.includes('cipher'))

  // Toggle fails with 'full' if trying to add another owned trap while 3 slots are filled.
  const full = toggleTrapLoadout('quake', false)
  assert.equal(full.ok, false)
  assert.equal(full.reason, 'full')

  // Removing a trap frees a slot, then toggling adds the new trap.
  removeTrapFromLoadout('cipher', false)
  assert.equal(readShop(false).trapLoadout.length, 2)
  assert.equal(toggleTrapLoadout('quake', false).ok, true)
  assert.deepEqual(readShop(false).trapLoadout, ['duck', 'ink', 'quake'])

  // Unowned trap cannot be toggled in.
  const unowned = toggleTrapLoadout('scramble', false)
  assert.equal(unowned.ok, false)
  assert.equal(unowned.reason, 'unowned')

  // effectiveLoadout filters out casual-only traps in Ranked and falls back to ['duck'] if empty.
  assert.deepEqual(effectiveLoadout(['cipher', 'blind', 'steal'], true), ['duck'])
  assert.deepEqual(effectiveLoadout(['ink', 'cipher', 'quake'], true), ['ink', 'quake'])
  assert.deepEqual(effectiveLoadout(['ink', 'cipher', 'quake'], false), ['ink', 'cipher', 'quake'])
})

test('Locker outfit store preserves custom look in memory across routes even before localStorage opt-in, and tax bluff is removed', () => {
  clearPlayerOutfitMemory()
  assert.equal(readPlayerOutfit(false), null)
  const custom = { style: 6, shirt: 4, tone: 2, hair: 5, accent: 1 }
  writePlayerOutfit(custom, false)
  assert.deepEqual(readPlayerOutfit(false), custom)
  clearPlayerOutfitMemory()
  assert.equal(readPlayerOutfit(false), null)
  assert.equal((BLUFFS as readonly string[]).includes('tax'), false)
})

test('Daily Mini-Challenges pick 2 deterministic goals per day, evaluate wins/lies, and format Share drama lines', () => {
  const monday = dailyChallenges('2026-06-01')
  assert.equal(monday.length, 2)
  assert.notEqual(monday[0].id, monday[1].id)
  assert.deepEqual(monday, dailyChallenges('2026-06-01'))
  // No Lies Sunday never asks to catch a lie.
  assert.equal(dailyChallenges('2026-06-07').some(c => c.id === 'catch-lie'), false)

  let game = { ...dealDaily('2026-06-01'), answer: 'wrath' }
  game = applySolo(game, { type: 'guess', word: 'anger' })
  game = applySolo(game, { type: 'guess', word: 'brawl' })
  game = applySolo(game, { type: 'guess', word: 'wrath' })
  const view = toView(game)
  const lieAt = view.rows[1].lies[0]?.at
  const calls = lieAt !== undefined ? { 1: lieAt } : {}
  const evaluated = evaluateChallenges(view, calls, 0)
  assert.equal(evaluated.length, 2)
  const drama = shareDramaLine(view, calls, 2)
  assert.match(drama, /Norm fumed/)
  assert.match(drama, /1\/1 lie caught/)
  assert.match(drama, /2 rage quits/)

  // Completing a goal shuffles only the completed slot into a fresh goal, never duplicating the other slot.
  resetGoalProgress()
  const initial = readGoalProgress('2026-06-01', false)
  const [firstId, secondId] = initial.active
  const afterOne = advanceGoals('2026-06-01', [firstId], false)
  assert.notEqual(afterOne.active[0], firstId)
  assert.equal(afterOne.active[1], secondId)
  assert.notEqual(afterOne.active[0], afterOne.active[1])

  // Completing both goals replaces both with 2 fresh distinct goals.
  const afterBoth = advanceGoals('2026-06-01', afterOne.active, false)
  assert.ok(!afterBoth.active.includes(afterOne.active[0]))
  assert.ok(!afterBoth.active.includes(afterOne.active[1]))
  assert.notEqual(afterBoth.active[0], afterBoth.active[1])
  assert.equal(activeChallenges('2026-06-01', afterBoth).length, 2)
})

test('reopening results shows the goals actually played and cannot shuffle the next pair', () => {
  const day = '2026-06-01'
  resetGoalProgress()
  const game = { ...dealDaily(day), answer: 'wrath' }
  const view = toView(applySolo(game, { type: 'guess', word: 'wrath' }))
  const start = readGoalProgress(day, false)
  const receipt = advanceGoals(day, start.active, false, view.id)
  const restored = evaluateChallenges(view, {}, 0, receipt)
  assert.deepEqual(restored.map(item => item.id), start.active)
  assert.ok(restored.every(item => item.done))
  assert.equal(advanceGoals(day, receipt.active, false, view.id), receipt)
  assert.equal(receipt.doneCount, 2)
  assert.equal(readGoalProgress('2026-06-02', false).doneCount, 0)
})

test('Practice cannot reseed a wallet already credited for the first Daily', () => {
  writeShop(EMPTY_SHOP, false)
  creditRage('challenge:2026-06-01', 175, false)
  creditRage('solo:2026-06-01', 650, false)
  assert.equal(seedShopFromTally(650, false).rage, 825)
  assert.equal(creditRage('challenge:2026-06-01', 175, false).rage, 825)
  writeShop(EMPTY_SHOP, false)
  assert.equal(seedShopFromTally(650, false).rage, 650)
  assert.equal(seedShopFromTally(650, false).rage, 650)
})
