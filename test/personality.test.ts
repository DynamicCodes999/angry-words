import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FIRST_DAY, addDays } from '../lib/days.ts'
import { eventOn } from '../lib/events.ts'
import { toView } from '../lib/game.ts'
import { boardReply, personalityOn, inCharacter, type Personality } from '../lib/personality.ts'
import { COLORS, FIRST_LETTER, TOO_SHORT, fakeHint, realHint, wonStreak } from '../lib/copy.ts'
import type { Mark } from '../lib/types.ts'

const days = Array.from({ length: 3660 }, (_, i) => addDays(FIRST_DAY, i))
const guesses = ['anger', 'brawl', 'fight', 'punch', 'shout', 'slaps']
const board = (day: string, n = 0) => toView({
  id: day, day, daily: true, answer: 'wrath', guesses: guesses.slice(0, n), hinted: false,
})
const findDay = (who: Personality) => days.find(day => personalityOn(day) === who)!

test('Norm changes with the UTC puzzle, once per six-day block without repeats at the seams', () => {
  const all = new Set(['passive', 'unhinged', 'nice', 'silent', 'confident', 'sleepy'])
  const schedule = days.map(personalityOn)
  for (let i = 0; i < days.length; i++) {
    assert.equal(schedule[i], personalityOn(days[i]))
    if (i) assert.notEqual(schedule[i], schedule[i - 1])
    if (i % 6 === 0) assert.deepEqual(new Set(schedule.slice(i, i + 6)), all)
  }
  assert.ok(new Set(schedule.map((_, i) => i % 6 ? '' : schedule.slice(i, i + 6).join())).size > 50)
})

test('Daily and Practice share a voice without changing tips, hint prices, pranks, or results', () => {
  for (const day of days.slice(0, 90)) {
    const view = board(day)
    const start = boardReply(view)
    assert.deepEqual(start, boardReply(structuredClone(view)))
    assert.match(start.means!, /IRATE.*BRAWL/)
    const event = eventOn(day)
    if (event) assert.ok(start.means?.includes(event.rule))
    const practice = boardReply({ ...view, daily: false, id: 'practice' })
    assert.match(practice.means!, /Any five-letter word/)
    assert.equal(inCharacter(view, 'short', TOO_SHORT).means, TOO_SHORT.means)
    assert.equal(inCharacter(view, 'hint', realHint(day)).means, realHint(day).means)
    assert.equal(inCharacter(view, 'aside', fakeHint(0)).means, fakeHint(0).means)
    for (const line of Object.values(FIRST_LETTER)) {
      assert.equal(inCharacter(view, 'prank', line).means, line.means)
    }
    assert.match(boardReply({ ...view, status: 'won' }, undefined, wonStreak(8)).means!, /8 days/)
    assert.match(boardReply({ ...view, status: 'lost' }).means!, /Rage quit/)
  }
})

test('personality never hides a bluff, the last guess or whether a trick was blocked', () => {
  for (const day of days.slice(0, 180)) {
    for (let n = 2; n <= 5; n++) {
      const view = board(day, n)
      const last = view.rows.at(-1)!
      const exposed = view.rows.at(-2)!
      const before = structuredClone(view)
      for (let at = 0; at < 5; at++) {
        const text = boardReply(view, at).means!
        if (last.hiddenLies) {
          assert.match(text, last.hiddenLies === 2 ? /Two fake colors/ : /One fake color/)
          if (n === 5) assert.match(text, /Last guess/)
          else if (n === 2) assert.match(text, /Tap a fake tile/)
        } else assert.doesNotMatch(text, /fake|Caught|Wrong tile/)
        const caught = exposed.lies.some(lie => lie.at === at)
        assert.equal(text.includes('Caught!'), caught)
        assert.equal(text.includes('blocked'), caught && n < 5)
        for (const lie of exposed.lies) {
          assert.ok(text.includes(`${exposed.word[lie.at].toUpperCase()} went from ${COLORS[lie.showed]} to ${COLORS[exposed.marks[lie.at]]}`))
        }
      }
      assert.deepEqual(view, before)
    }
  }
})

test('personality comes through in play, including betrayal, silence, shouting and the sleepy outburst', () => {
  const as = (who: Personality, n = 0) => board(findDay(who), n)
  assert.equal(boardReply(as('passive')).look, 'smug')
  assert.equal(boardReply(as('nice', 1)).look, 'happy')
  assert.equal(boardReply(as('nice', 2)).look, 'smug')
  assert.ok(boardReply(as('sleepy', 2)).outburst)
  assert.ok(!boardReply(as('sleepy', 3)).outburst)
  for (let n = 0; n <= 6; n++) {
    const shout = boardReply(as('unhinged', n))
    assert.equal(shout.says, shout.says.toUpperCase())
    const quiet = as('silent', n)
    assert.match(boardReply(quiet).says, /^[…?!]$/)
    assert.equal(inCharacter(quiet, 'idle', { says: 'hello' }).says, '…')
  }
})

test('overconfident Norm panics at three visible greens, even if a green is a lie', () => {
  const view = board(findDay('confident'), 2)
  const row = view.rows[1]
  row.hiddenLies = 1
  row.marks = ['hit', 'hit', 'miss', 'near', 'miss']
  assert.ok(!boardReply(view).panic)
  const visible: Mark[] = ['hit', 'hit', 'hit', 'near', 'miss']
  row.marks = visible
  assert.ok(boardReply(view).panic)
  assert.ok(inCharacter(view, 'ready', { says: 'ok' }).panic)
  assert.deepEqual(boardReply(view), boardReply({ ...view, clue: 'not used', answer: 'other' }))
  assert.ok(!boardReply({ ...view, status: 'won', answer: 'wrath' }).panic)
})
