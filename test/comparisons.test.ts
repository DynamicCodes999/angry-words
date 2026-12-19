import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resultLine, shareOf } from '../lib/comparisonText.ts'
import { applyMove, caughtBluff, dealDaily, toView } from '../lib/game.ts'
import { parseMove } from '../lib/guard.ts'
import { comparisonOn, countFinish, dailyResult, finishesOn } from '../lib/leaderboard.ts'
import type { Move } from '../lib/types.ts'

const friday = { ...dealDaily('2026-12-18'), answer: 'wrath', guesses: ['anger', 'brawl'] }
const solved = { ...friday, guesses: [...friday.guesses, 'wrath'] }
const pick = { row: 1, word: 'brawl', at: 0 }

test('only valid tile calls accompany guesses and other reveals', () => {
  for (const move of [{ type: 'guess', word: 'wrath' }, { type: 'truth' }, { type: 'serum' }]) {
    const valid = { ...move, call: pick }
    assert.deepEqual(parseMove(JSON.stringify(valid)), valid)
    for (const call of [null, 'yes', { ...pick, row: 6 }, { ...pick, row: -1 }, { ...pick, at: '0' },
      { ...pick, at: 5 }, { ...pick, at: 1.5 }, { ...pick, word: 'fake' }]) {
      assert.equal(parseMove(JSON.stringify({ ...move, call })), null)
    }
  }
  assert.deepEqual(parseMove(JSON.stringify({ type: 'hint', call: pick })), { type: 'hint' })
})

test('either Friday fake scores once and only when its original hidden row is revealed', () => {
  const before = toView(friday)
  const after = toView(solved)
  const fakes = after.rows[1].lies.map(lie => lie.at)
  assert.equal(fakes.length, 2)
  for (let at = 0; at < 5; at++) {
    const move: Move = { type: 'guess', word: 'wrath', call: { ...pick, at } }
    assert.equal(caughtBluff(before, after, move), fakes.includes(at))
    assert.equal(caughtBluff(after, after, move), false)
    assert.equal(caughtBluff(before, after, { ...move, call: { ...pick, at, row: 0 } }), false)
    assert.equal(caughtBluff(before, after, { ...move, call: { ...pick, at, word: 'anger' } }), false)
    assert.equal(caughtBluff({ ...before, daily: false }, after, move), false)
    assert.equal(caughtBluff(before, before, move), false)
  }
  for (const type of ['truth', 'serum'] as const) {
    const call = { ...pick, at: fakes[0] }
    const move = { type, call }
    const exposed = toView(applyMove(friday, move))
    assert.equal(caughtBluff(before, exposed, move), true)
    assert.equal(caughtBluff(exposed, after, { type: 'guess', word: 'wrath', call }), false)
  }
})

test('no perfect credit for partial calls or boards with no bluffs, no stats for practice or forfeits', () => {
  const result = (game: typeof friday & { caught?: number; forfeited?: boolean }) => dailyResult(game, toView(game))
  assert.equal(result(friday), undefined)
  assert.equal(result({ ...friday, forfeited: true }), undefined)
  assert.equal(result({ ...solved, daily: false }), undefined)
  assert.equal(result({ ...solved, day: '2026-12-20' })?.perfect, null)
  assert.equal(result({ ...solved, guesses: ['wrath'] })?.perfect, null)
  assert.equal(result({ ...solved, caught: 1 })?.perfect, true)
  assert.equal(result({ ...solved, guesses: ['anger', 'brawl', 'fumes', 'wrath'], caught: 1 })?.perfect, false)
})

test('word use is deduplicated per UTC day, excludes older games and respects both sample thresholds', async () => {
  const day = friday.day
  const result = dailyResult({ ...solved, caught: 1 }, toView(solved))
  assert.ok(result)
  await countFinish(day, 'old', 6)
  await Promise.all(Array.from({ length: 30 }, () => countFinish(day, 'mine', 2, result)))
  for (let i = 0; i < 8; i++) await countFinish(day, 'other' + i, 2, { words: ['vexed', 'brawl', 'wrath'], perfect: false })
  assert.equal(await comparisonOn(day, result), undefined)
  await countFinish(day, 'first-try', 0, { words: ['wrath'], perfect: null })
  assert.deepEqual(await comparisonOn(day, result), { games: 10, words: { anger: 1, brawl: 9, wrath: 10 } })
  await countFinish(day, 'extra', 6, { words: ['brawl', 'raged', 'vexed', 'spite', 'irate', 'fumes'], perfect: false })
  assert.deepEqual(await comparisonOn(day, result), {
    games: 11, words: { anger: 1, brawl: 10, wrath: 10 }, bluffs: { games: 10, perfect: 1, mine: true },
  })
  assert.equal(await comparisonOn(day, undefined), undefined)
  assert.equal(await comparisonOn('2026-12-19', result), undefined)
  assert.deepEqual(await finishesOn(day), [1, 0, 9, 0, 0, 0, 2])
})

test('Daily copy uses honest rounding, completed-game denominators and no small-sample percentages', () => {
  assert.equal(shareOf(3, 1000), '0.3%')
  assert.equal(shareOf(1, 10000), '<0.1%')
  assert.equal(shareOf(9999, 10000), '>99.9%')
  assert.equal(shareOf(0, 10), '0%')
  assert.equal(shareOf(10, 10), '100%')
  assert.doesNotMatch(resultLine([1, 1, 1, 2, 0, 1, 3], 6), /%/)
  assert.equal(resultLine([0, 2, 10, 12, 2, 1, 73], 1), 'Norm won 73% of 100 finished Daily games. 2% solved it in 2.')
  assert.equal(resultLine([0, 2, 10, 12, 2, 1, 73], 6), 'Norm won 73% of 100 finished Daily games.')
})
