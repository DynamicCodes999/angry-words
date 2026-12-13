import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays } from '../lib/days.ts'
import { parsePartyMove } from '../lib/guard.ts'
import { ACCENTS, HAIR_COLORS, hairColorOf, preset, readOutfit, REWARDS, rewardProgress, STYLES, unlockedOutfit } from '../lib/outfit.ts'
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

test('custom hair colors, face accents, and new styles validate cleanly and stay preserved', () => {
  const custom = { style: STYLES.length - 1, shirt: 2, tone: 3, hair: HAIR_COLORS.length - 1, accent: ACCENTS.length - 1 }
  assert.deepEqual(readOutfit(custom), custom)
  assert.equal(hairColorOf(custom), HAIR_COLORS[HAIR_COLORS.length - 1][1])
  assert.equal(hairColorOf(preset(0)), STYLES[0].hair)
  // Stripping a locked reward keeps hair and accent choices intact.
  assert.deepEqual(unlockedOutfit({ ...custom, reward: 6 }, 0), custom)
  // Default accent (0) normalizes away to keep outfits compact.
  assert.deepEqual(readOutfit({ ...preset(1), accent: 0 }), preset(1))
  assert.equal(readOutfit({ ...custom, hair: HAIR_COLORS.length }), null)
  assert.equal(readOutfit({ ...custom, accent: ACCENTS.length }), null)
})
