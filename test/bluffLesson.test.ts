import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bluffLesson } from '../lib/bluffLesson.ts'
import { mark } from '../lib/game.ts'
import { ANGRY_WORDS, ANSWERS } from '../lib/words.ts'

test('the guide examples keep the three greens and account for the extra T', () => {
  assert.deepEqual(mark('irate', 'wrath'), ['miss', 'hit', 'hit', 'hit', 'miss'])
  assert.deepEqual(mark('taunt', 'fight'), ['miss', 'miss', 'miss', 'miss', 'hit'])
})

test('each bluff lesson uses a real themed guess and changes exactly one tile', () => {
  const lies = bluffLesson.map(({ word, answer, shown, truth }) => {
    assert.ok(ANGRY_WORDS.has(word), word)
    assert.ok(ANSWERS.includes(answer), answer)
    assert.deepEqual(truth, mark(word, answer))
    assert.equal(shown.length, 5)
    const changed = truth.flatMap((color, at) => color === shown[at] ? [] : [at])
    assert.equal(changed.length, 1, word)
    const [at] = changed
    return [word, answer, at, shown[at], truth[at]]
  })
  assert.deepEqual(lies, [
    ['brawl', 'wrath', 3, 'miss', 'near'],
    ['angry', 'glare', 0, 'hit', 'near'],
    ['bully', 'surly', 2, 'near', 'miss'],
  ])
})
