import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DICTIONARY } from '../lib/dictionary.ts'
import { applyMove, Nope, OffTheme, type Game } from '../lib/game.ts'
import { guessSuggestion } from '../lib/guessSuggestion.ts'
import { blockedNickname } from '../lib/nickname.ts'
import { ANGRY_WORDS } from '../lib/words.ts'

const start: Game = { id: 'test', daily: true, day: '2026-12-10', answer: 'wrath', guesses: [], hinted: false }

test('Daily suggests one-letter changes, or explains the theme for a distant match', () => {
  assert.equal(guessSuggestion('shave', []), 'SHAVE? Try SHOVE.')
  assert.equal(guessSuggestion('light', []), 'LIGHT? Try FIGHT.')
  assert.equal(guessSuggestion('train', []), 'Try a feeling, like IRATE.')
  assert.doesNotMatch(guessSuggestion('shave', ['shove']), /SHOVE/)
  assert.doesNotMatch(guessSuggestion('train', ['irate']), /IRATE/)
})

test('changing the answer cannot change a suggestion, even if it happens to match', () => {
  for (const answer of ['shove', 'wrath', 'irate']) {
    const game = { ...start, answer, guesses: ['brawl'], honestLeft: 1 }
    const before = structuredClone(game)
    assert.throws(() => applyMove(game, { type: 'guess', word: 'shave' }), error =>
      error instanceof OffTheme && error instanceof Nope && error.suggestion === 'SHAVE? Try SHOVE.')
    assert.deepEqual(game, before)
  }
})

test('Practice stays open and duplicates and unknown words keep their own errors', () => {
  const move = { type: 'guess', word: 'shave' } as const
  assert.deepEqual(applyMove({ ...start, daily: false }, move).guesses, ['shave'])
  for (const word of ['brawl', 'zzzzz']) {
    assert.throws(() => applyMove({ ...start, guesses: ['brawl'] }, { type: 'guess', word }),
      error => error instanceof Nope && !(error instanceof OffTheme))
  }
})

test('every off-theme word gets a clean, legal, unused suggestion, including on the last try', () => {
  for (const used of [[], ['irate', 'brawl', 'shove', 'shout', 'glare']]) {
    for (const word of DICTIONARY) {
      if (ANGRY_WORDS.has(word)) continue
      const line = guessSuggestion(word, used)
      const idea = line.match(/([A-Z]{5})\.$/)?.[1].toLowerCase()
      assert.ok(idea && ANGRY_WORDS.has(idea) && DICTIONARY.has(idea), line)
      assert.ok(!used.includes(idea) && !blockedNickname(idea), line)
      if (line.includes('?')) {
        assert.equal([...word].filter((letter, i) => letter !== idea[i]).length, 1, line)
        assert.equal(blockedNickname(word), false, line)
      }
    }
  }
})
