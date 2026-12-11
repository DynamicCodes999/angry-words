import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normSays } from '../lib/copy.ts'
import { DICTIONARY } from '../lib/dictionary.ts'
import { applyMove, dealDaily, mark, toView, type Game } from '../lib/game.ts'
import { parseMove } from '../lib/guard.ts'
import { countFinish, finishesOn } from '../lib/leaderboard.ts'
import { seal, unseal } from '../lib/secret.ts'
import { addGame, streakOn, type Tally } from '../lib/tally.ts'
import { beatsAfter, dealTricks } from '../lib/tricks.ts'
import { ANGRY_WORDS, CLUES } from '../lib/words.ts'

const game = (answer: string, guesses: string[] = []): Game => ({ id: 'test', day: '2026-12-10', daily: false, answer, guesses, hinted: false })
const tricked = (a: string[], b: string[]) => a.filter((m, i) => m !== b[i]).length

test('every angry word is a five-letter word players can type', () => {
  for (const word of ANGRY_WORDS) assert.ok(DICTIONARY.has(word), word)
})

test('no clue contains its own answer', () => {
  for (const [word, clue] of Object.entries(CLUES)) assert.ok(!clue.toLowerCase().split(/\W+/).includes(word), word)
})

test('repeated letters are only marked as often as they appear', () => {
  assert.deepEqual(mark('sleek', 'spite'), ['hit', 'miss', 'near', 'miss', 'miss'])
  assert.deepEqual(mark('geese', 'peeve'), ['miss', 'hit', 'hit', 'miss', 'hit'])
})

const guesses = ['crane', 'moldy', 'pious', 'thumb', 'jokes', 'fifty']
const after = (n: number) => toView(game('wrath', guesses.slice(0, n)))
const truthOf = (row: number) => mark(guesses[row], 'wrath')

test('the first row is honest, and every row after it has one lie', () => {
  const rows = [0, 1, 2, 3, 4].map((row) => after(row + 1).rows[row])
  assert.deepEqual(rows.map((row, i) => tricked(row.marks, truthOf(i))), [0, 1, 1, 1, 1])
  assert.deepEqual(rows.map((row) => row.hiddenLies), [0, 1, 1, 1, 1])
})

test('only the newest row lies, and the next guess exposes it', () => {
  for (const n of [2, 3, 4, 5]) {
    const lying = after(n).rows[n - 1]
    const exposed = after(n + 1).rows[n - 1]
    const at = lying.marks.findIndex((m, i) => m !== truthOf(n - 1)[i])
    assert.deepEqual(exposed.marks, truthOf(n - 1))
    assert.deepEqual(exposed.lies, [{ at, showed: lying.marks[at] }])
  }
})

test('Norm names the exact tile that lied', () => {
  for (const n of [3, 4, 5]) {
    const { at, showed } = after(n).rows[n - 2].lies[0]
    const color = { hit: 'green', near: 'yellow', miss: 'gray' }[showed]
    assert.match(normSays(after(n)).says, new RegExp(`${color} ${guesses[n - 2][at].toUpperCase()}`))
  }
})

test('every guess plays out and ends on what really happened', () => {
  for (const n of [1, 2, 3, 4, 5, 6]) {
    for (const bluff of [undefined, 'win', 'loss', 'wipe'] as const) {
      const beats = beatsAfter(after(n), bluff)
      assert.deepEqual(beats.at(-1)!.marks, after(n).rows[n - 1].marks)
      assert.ok(!beats.at(-1)!.wiped)
      for (const { says, means } of beats) assert.doesNotMatch(`${says} ${means ?? ''}`, /undefined|null/)
    }
  }
})

test('Norm explains every bluff once it is over', () => {
  for (const bluff of ['win', 'loss', 'wipe'] as const) {
    assert.match(beatsAfter(after(4), bluff).at(-1)!.means!, /^(You didn't|He hid)/)
  }
})

test('every game gets its own tricks, with no repeats', () => {
  for (let i = 0; i < 50; i++) {
    const { pranks, bluffs } = dealTricks()
    assert.equal(new Set(pranks).size, 5)
    assert.equal(new Set(bluffs).size, 3)
  }
})

test('lies do not contradict what the player already knows', () => {
  for (let i = 0; i < 200; i++) {
    const view = toView({ ...game('wrath', ['crane', 'audio']), id: `game ${i}` })
    // Row 1 truthfully showed that A is in the word, and that C, N and E are not.
    assert.notEqual(view.rows[1].marks[0], 'miss')
  }
})

test('the view gives nothing away while the game is on', () => {
  for (const n of [1, 2, 3, 4, 5]) {
    const view = after(n)
    assert.deepEqual(view.rows[n - 1].lies, [])
    assert.equal(view.answer, null)
    assert.equal(view.clue, null)
    assert.ok(!JSON.stringify(view).includes('wrath'))
  }
})

test('a win is never lied about', () => {
  const view = toView(game('wrath', ['crane', 'moldy', 'wrath']))
  assert.equal(view.status, 'won')
  assert.deepEqual(view.rows[2], { word: 'wrath', marks: Array(5).fill('hit'), hiddenLies: 0, lies: [], angry: true })
})

test('six wrong guesses lose, and then everything on the board is true', () => {
  const view = after(6)
  assert.equal(view.status, 'lost')
  assert.equal(view.answer, 'wrath')
  assert.deepEqual(view.rows.map((row) => row.marks), guesses.map((_, i) => truthOf(i)))
})

test('score adds up', () => {
  const total = (g: Game) => toView(g).score.reduce((sum, line) => sum + line.points, 0)
  assert.equal(total(game('wrath', ['crane'])), 0)
  assert.equal(total(game('wrath', ['anger', 'wrath'])), 500 + 100)
  assert.equal(total({ ...game('wrath', ['wrath']), hinted: true }), 600 + 50 - 50)
  assert.equal(total({ ...game('wrath', ['crane', 'moldy', 'pious', 'thumb', 'jokes', 'fifty']), hinted: true }), 0)
})

test('rules are enforced', () => {
  assert.throws(() => applyMove(game('wrath'), { type: 'guess', word: 'zzzzz' }), /not a word/)
  assert.throws(() => applyMove(game('wrath', ['crane']), { type: 'guess', word: 'crane' }), /already/)
  assert.throws(() => applyMove(game('wrath'), { type: 'new' }), /finish/)
  assert.throws(() => applyMove(game('wrath', ['wrath']), { type: 'hint' }), /over/)
})

test('the daily word is the same for everyone and changes each day', () => {
  assert.equal(dealDaily('2026-12-10').answer, dealDaily('2026-12-10').answer)
  const month = Array.from({ length: 30 }, (_, i) => dealDaily(`2027-01-${String(i + 1).padStart(2, '0')}`).answer)
  assert.equal(new Set(month).size, 30)
})

test('sealed games cannot be read or edited', () => {
  const token = seal(game('wrath'))
  assert.deepEqual(unseal(token), game('wrath'))
  assert.ok(!Buffer.from(token, 'base64url').toString('latin1').includes('wrath'))

  const bytes = Buffer.from(token, 'base64url')
  bytes[bytes.length - 1] ^= 1
  assert.equal(unseal(bytes.toString('base64url')), null)
  assert.equal(unseal(token.slice(0, 20)), null)
  assert.equal(unseal(''), null)
})

test('only real moves get through', () => {
  assert.deepEqual(parseMove('{"type":"guess","word":"wrath"}'), { type: 'guess', word: 'wrath' })
  for (const junk of ['', 'null', '[]', '{"type":"guess"}', '{"type":"guess","word":"<b>ab"}', '{"type":"guess","word":["wrath"]}', `"${'x'.repeat(200)}"`]) {
    assert.equal(parseMove(junk), null, junk)
  }
})

test('the streak counts daily words won on days in a row', () => {
  const finished = (day: string, status: 'won' | 'lost', daily = true) => ({ ...after(3), day, daily, status })
  let tally: Tally = { total: 0, played: 0, won: 0, streak: 0, best: 0, lastDay: '', lastWon: false }
  tally = addGame(tally, finished('2026-12-11', 'won'), 100)
  tally = addGame(tally, finished('2026-12-12', 'won'), 100)
  assert.equal(tally.streak, 2)

  // The same daily word twice, and a practice word, only add points.
  tally = addGame(tally, finished('2026-12-12', 'won'), 100)
  tally = addGame(tally, finished('2026-12-12', 'lost', false), 50)
  assert.deepEqual([tally.played, tally.streak, tally.total], [2, 2, 350])

  // Skipping a day ends it.
  assert.equal(streakOn(tally, '2026-12-13'), 2)
  assert.equal(streakOn(tally, '2026-12-14'), 0)
  tally = addGame(tally, finished('2026-12-14', 'won'), 0)
  assert.deepEqual([tally.streak, tally.best], [1, 2])

  tally = addGame(tally, finished('2026-12-15', 'lost'), 0)
  assert.deepEqual([tally.streak, tally.played, tally.won], [0, 4, 3])
})

const on = (day: string, n: number) => toView({ ...game('wrath', guesses.slice(0, n)), day })
const FRIDAY = '2026-12-11'
const SATURDAY = '2026-12-12'
const SUNDAY = '2026-12-13'

test('Petty Friday lies twice a row, No Lies Sunday never lies', () => {
  for (const n of [2, 3, 4, 5]) {
    assert.equal(tricked(on(FRIDAY, n).rows[n - 1].marks, truthOf(n - 1)), 2)
    assert.equal(on(FRIDAY, n + 1).rows[n - 1].lies.length, 2)
    assert.deepEqual(on(SUNDAY, n).rows[n - 1].marks, truthOf(n - 1))
  }
})

test('Norm names both lies on Friday and none on Sunday', () => {
  const friday = normSays(on(FRIDAY, 3))
  for (const { at, showed } of on(FRIDAY, 3).rows[1].lies) {
    const color = { hit: 'green', near: 'yellow', miss: 'gray' }[showed]
    assert.match(friday.says, new RegExp(`${color} ${guesses[1][at].toUpperCase()}`))
  }
  assert.match(friday.means!, /two wrong colors/)
  for (const n of [1, 2, 3, 4, 5]) assert.doesNotMatch(JSON.stringify(normSays(on(SUNDAY, n))), /fake|lied|cap/)
})

test('Friday pays a bonus for winning and Saturday doubles everything', () => {
  const total = (day: string) => toView({ ...game('wrath', ['anger', 'wrath']), day }).score.reduce((sum, line) => sum + line.points, 0)
  assert.equal(total('2026-12-10'), 600)
  assert.equal(total(FRIDAY), 600 + 200)
  assert.equal(total(SATURDAY), 1200)
})

test('the leaderboard counts each player once a day', async () => {
  const day = '2030-01-01'
  await countFinish(day, '1.1.1.1', 2)
  await countFinish(day, '1.1.1.1', 0)
  await countFinish(day, '2.2.2.2', 6)
  await countFinish('2030-01-02', '1.1.1.1', 0)
  assert.deepEqual(await finishesOn(day), [0, 0, 1, 0, 0, 0, 1])
})
