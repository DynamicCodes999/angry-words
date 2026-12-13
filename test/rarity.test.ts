import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { DICTIONARY } from '../lib/dictionary.ts'
import { DICTIONARY_SHA256, FREQUENCY_BANDS } from '../lib/frequency.ts'
import { applyMove, markRow, toView, type Game } from '../lib/game.ts'
import { rarityOf } from '../lib/rarity.ts'

test('the frequency table matches the entire dictionary in its current order', () => {
  const hash = createHash('sha256').update([...DICTIONARY].join(' ')).digest('hex')
  assert.equal(hash, DICTIONARY_SHA256, 'Regenerate with node --conditions=react-server scripts/generate-frequency.ts')
  assert.equal(FREQUENCY_BANDS.length, DICTIONARY.size)
  for (const word of DICTIONARY) assert.ok(rarityOf(word), word)
  assert.equal(rarityOf('zzzzz'), undefined)
})

test('rarity follows subtitle counts, including spellings absent from the corpus', () => {
  // Counts out of 734,777,659 tokens. The bands start at 3, 0.5, 0.1 and 0.01 per million.
  assert.equal(rarityOf('apple'), 'Common') // 16,192
  assert.equal(rarityOf('wrath'), 'Common') // 3,364
  assert.equal(rarityOf('brawl'), 'Uncommon') // 1,329
  assert.equal(rarityOf('feint'), 'Rare') // 193
  assert.equal(rarityOf('acrid'), 'Epic') // 66
  assert.equal(rarityOf('brusk'), 'Legendary') // 3
  assert.equal(rarityOf('aboil'), 'Legendary') // unobserved
})

test('only submitted Daily rows get rarity, without changing tiles, lies or points', () => {
  let game: Game = { id: 'test', day: '2026-12-10', daily: true, answer: 'wrath', guesses: [], hinted: false }
  assert.deepEqual(toView(game).rows, [])
  for (const word of ['brawl', 'feint', 'wrath']) {
    game = applyMove(game, { type: 'guess', word })
    const daily = toView(game)
    const practice = toView({ ...game, daily: false })
    assert.deepEqual(daily.score, practice.score)
    assert.deepEqual(daily.rows, practice.rows.map(row => ({ ...row, rarity: rarityOf(row.word) })))
    assert.ok(practice.rows.every(row => !('rarity' in row)))
    assert.ok(!('rarity' in markRow(game, game.guesses.length - 1, 1, true)), 'Hot Head uses markRow directly')
  }
})
