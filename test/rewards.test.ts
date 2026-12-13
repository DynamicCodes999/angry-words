import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays } from '../lib/days.ts'
import { parsePartyMove } from '../lib/guard.ts'
import { preset, readOutfit, REWARDS, rewardProgress, unlockedOutfit } from '../lib/outfit.ts'
import { addGame, EMPTY_TALLY } from '../lib/tally.ts'
import type { View } from '../lib/types.ts'

test('old outfits and no gear keep the original shape', () => {
  for (let i = 0; i < 8; i++) {
    const base = preset(i)
    assert.ok(!('reward' in base))
    assert.deepEqual(readOutfit(base), base)
    assert.deepEqual(readOutfit({ ...base, reward: 0 }), base)
    assert.deepEqual(unlockedOutfit({ ...base, reward: 0 }, 60), base)
  }
})

test('each reward unlocks at the matching best Daily streak', () => {
  assert.deepEqual(REWARDS.map(item => item.days), [3, 5, 7, 14, 30, 60])
  const base = preset(3)
  for (const [index, item] of REWARDS.entries()) {
    assert.equal(item.id, index + 1)
    const equipped = { ...base, reward: item.id }
    for (const best of [0, item.days - 1, -1, 10.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      assert.deepEqual(unlockedOutfit(equipped, best), base)
    }
    assert.deepEqual(unlockedOutfit(equipped, item.days), equipped)
    assert.deepEqual(unlockedOutfit(equipped, 61), equipped)
    assert.equal(rewardProgress(item.days, item.days).milestone, item)
    assert.equal(rewardProgress(item.days, item.days).next, REWARDS[index + 1])
  }
})

test('practice, missed days and losses leave earned gear alone and cannot unlock more', () => {
  const win = (day: number): View => ({
    id: String(day), day: addDays('2026-12-29', day), daily: true, status: 'won',
    rows: [], score: [], clue: null, answer: 'wrath',
  })
  let stats = EMPTY_TALLY
  for (let day = 0; day < 5; day++) stats = addGame(stats, win(day), 100)
  stats = addGame(stats, win(4), 100)
  stats = addGame(stats, { ...win(5), daily: false }, 100)
  assert.equal(stats.streak, 5)
  stats = addGame(stats, win(6), 100)
  assert.deepEqual(rewardProgress(stats.best, stats.streak), { current: 1, milestone: undefined, next: REWARDS[2] })
  stats = addGame(stats, { ...win(7), status: 'lost' }, 0)
  assert.equal(stats.streak, 0)
  assert.equal(stats.best, 5)
  assert.equal(unlockedOutfit({ ...preset(2), reward: 2 }, stats.best).reward, 2)
  assert.equal(unlockedOutfit({ ...preset(2), reward: 3 }, stats.best).reward, undefined)
})

test('rooms accept only known gear IDs and never retain extra fields such as the streak', () => {
  const base = preset(1)
  for (const type of ['create', 'join', 'outfit']) {
    const move = { type, code: 'BCDF', token: 'a'.repeat(32), name: 'Pat' }
    const parse = (reward: unknown) => parsePartyMove(JSON.stringify({ ...move, outfit: { ...base, reward, best: 90 } }))
    for (const { id } of REWARDS) {
      const parsed = parse(id)
      assert.ok(parsed && 'outfit' in parsed)
      assert.deepEqual(parsed.outfit, { ...base, reward: id })
    }
    for (const invalid of [-1, 0.5, 7, true, '1', null, [], {}]) assert.equal(parse(invalid), null)
  }
})
