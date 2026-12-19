import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchAwards } from '../lib/awards.ts'

const score = (id: string, passes: number, solves = 0, left = false) => ({ id, passes, solves, left })

test('match awards follow the score, honor ties and skip departed seats', () => {
  const scores = [score('winner', 3), score('a', 8), score('b', 8), score('solver', 4, 2), score('gone', 0, 0, true)]
  const titles = matchAwards(scores, 'winner')
  assert.equal(titles.get('winner'), 'Dodged the homework')
  assert.equal(titles.get('a'), 'Hot potato pro')
  assert.equal(titles.get('b'), titles.get('a'))
  assert.equal(titles.get('solver'), 'Won the spelling bee')
  assert.equal(titles.has('gone'), false)
  assert.deepEqual(matchAwards(scores.toReversed(), 'winner'), titles)
})

test('a quick knockout or clean solve does not invent a successful pass', () => {
  assert.equal(matchAwards([score('a', 0)], 'a').get('a'), 'Paid to watch')
  assert.equal(matchAwards([score('b', 0, 1)], 'b').get('b'), 'No small talk')
  assert.equal(matchAwards([score('c', 0)], null).get('c'), 'Still warming up')
})

test('an eliminated player can still earn an award from the bench', () => {
  const titles = matchAwards([score('out', 0), score('last', 0)], null, {
    usedRevenge: ['out'], ended: { how: 'boom', who: 'last', answer: 'wrath' },
  })
  assert.equal(titles.get('out'), 'Grudge of the match')
  assert.equal(titles.get('last'), 'Human fuse')
})
