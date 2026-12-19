import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bestVerifiedGuess } from '../lib/bestGuess.ts'
import { partyLine } from '../lib/copy.ts'
import { mark, markRow } from '../lib/game.ts'
import { preset } from '../lib/outfit.ts'
import type { PartyView, Row } from '../lib/types.ts'

function verified(word: string): Row {
  return { word, marks: mark(word, 'fires'), hiddenLies: 0, lies: [], angry: false }
}

test('wait for another guess even when the first row is honest, and reset with the round', () => {
  const first = verified('mould')
  assert.equal(bestVerifiedGuess([first]), undefined)
  assert.equal(bestVerifiedGuess([first, verified('fired')]), first)
  assert.equal(bestVerifiedGuess([]), undefined)
})

test('rank real greens first, then yellows, then the first guess to earn the score', () => {
  const yellows = verified('arise')
  const green = verified('flock')
  const tie = verified('flood')
  const both = verified('berry')
  const last = verified('fired')
  assert.equal(bestVerifiedGuess([verified('boost'), yellows, last]), yellows)
  assert.equal(bestVerifiedGuess([yellows, green, tie, last]), green)
  assert.equal(bestVerifiedGuess([green, both, last]), both)
})

test('a hidden row with fake greens cannot win even if there is another row after it', () => {
  const honest = verified('mould')
  const fake: Row = { ...verified('boost'), hiddenLies: 1, marks: ['hit', 'miss', 'miss', 'near', 'miss'] }
  assert.equal(bestVerifiedGuess([honest, fake, verified('flock')]), honest)
  assert.equal(bestVerifiedGuess([fake, verified('flock')]), undefined)
})

test('exposing a real Hot Head lie ranks the corrected tiles without altering history or leaking the answer', () => {
  const game = { id: 'hot-head', answer: 'fires', guesses: ['boost', 'eerie', 'fired'] }
  const first = markRow(game, 0, 0, false)
  const hidden = markRow(game, 1, 1, true)
  assert.equal(bestVerifiedGuess([first, hidden]), first)
  const exposed = { ...markRow(game, 1, 1, false), by: 'Sam' }
  assert.notDeepEqual(exposed.marks, hidden.marks)
  assert.deepEqual(exposed.marks, ['near', 'miss', 'hit', 'near', 'miss'])
  const history = [first, exposed, markRow(game, 2, 1, true)]
  const before = structuredClone(history)
  const best = bestVerifiedGuess(history)
  assert.equal(best, exposed)
  assert.ok(!JSON.stringify(best).includes(game.answer))
  assert.deepEqual(history, before)
})

test('partyLine names the latest pass word while bestVerifiedGuess ranks across the whole group', () => {
  const base = {
    code: 'ABCD',
    arena: 'rooftop',
    status: 'playing',
    host: 'a',
    matchId: '0123456789abcdef',
    settings: { seats: 4, public: false, turnSeconds: 20, lives: 3, heartCap: 3, pointsPerHeart: 300, rated: false },
    players: [
      { id: 'a', name: 'Ava', out: false, left: false, lives: 3, points: 0, passes: 1, solves: 0, outfit: preset(0) },
      { id: 'b', name: 'Ben', out: false, left: false, lives: 3, points: 0, passes: 0, solves: 0, outfit: preset(1) },
      { id: 'c', name: 'Cal', out: false, left: false, lives: 3, points: 0, passes: 0, solves: 0, outfit: preset(2) },
    ],
    round: 1,
    rows: [{ ...verified('anger'), angry: true, by: 'a' }],
    holder: 'b',
    turnMs: 15_000,
    rage: 2,
    faking: false,
    reversed: false,
    dropped: true,
    clue: null,
    ended: null,
    nextRound: null,
    heckle: null,
    winner: null,
  } satisfies PartyView

  const otherSees = partyLine(base, 'c')
  assert.ok(otherSees.says.includes('ANGER'))

  const authorSees = partyLine(base, 'a')
  assert.ok(authorSees.says.includes('ANGER'))
})
