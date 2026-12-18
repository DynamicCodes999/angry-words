import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, FIRST_DAY } from '../lib/days.ts'
import { DICTIONARY } from '../lib/dictionary.ts'
import { applyMove, dealDaily } from '../lib/game.ts'
import { wordIdeas } from '../lib/wordIdeas.ts'
import { ANGRY_WORDS } from '../lib/words.ts'

test('each Daily idea is a distinct, accepted five-letter themed guess', () => {
  const seen = new Set<string>()
  const start = dealDaily(FIRST_DAY)
  for (let i = 0; i < 365; i++) {
    const groups = wordIdeas(addDays(FIRST_DAY, i), [])
    assert.equal(new Set(groups.map(group => group.theme)).size, 3)
    for (const group of groups) assert.equal(group.words.length, 2)
    const words = groups.flatMap(group => group.words)
    assert.equal(new Set(words).size, 6)
    for (const word of words) {
      if (seen.has(word)) continue
      seen.add(word)
      assert.match(word, /^[a-z]{5}$/)
      assert.ok(DICTIONARY.has(word), word)
      assert.ok(ANGRY_WORDS.has(word), word)
      assert.deepEqual(applyMove(start, { type: 'guess', word }).guesses, [word])
    }
  }
  assert.equal(seen.size, 45)
})

test('ideas are stable on reload and change completely each day, including before launch', () => {
  for (let i = -30; i < 365; i++) {
    const day = addDays(FIRST_DAY, i)
    const groups = wordIdeas(day, [])
    assert.deepEqual(groups, wordIdeas(day, []))
    const tomorrow = wordIdeas(addDays(day, 1), []).flatMap(group => group.words)
    assert.ok(groups.flatMap(group => group.words).every(word => !tomorrow.includes(word)))
  }
})

test('ideas stay available after five guesses, even if all five came from one theme', () => {
  for (let theme = 0; theme < 3; theme++) {
    const used: string[] = []
    for (let turn = 0; turn < 6; turn++) {
      const groups = wordIdeas(FIRST_DAY, used)
      const words = groups.flatMap(group => group.words)
      assert.equal(new Set(words).size, 6)
      assert.ok(words.every(word => !used.includes(word)))
      assert.deepEqual(groups, wordIdeas(FIRST_DAY, [...used].reverse()))
      used.push(groups[theme].words[0])
    }
  }
})
