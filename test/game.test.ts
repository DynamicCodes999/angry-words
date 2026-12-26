import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { callRecord, judgeCall } from '../lib/calls.ts'
import { FIRST_DAY, addDays } from '../lib/days.ts'
import { wordBonus } from '../lib/events.ts'
import { fakeHint, lastGuess, normSays, rageQuit, realHint, totalOf } from '../lib/copy.ts'
import { DICTIONARY } from '../lib/dictionary.ts'
import { applyMove, dealDaily, mark, toView, type Game } from '../lib/game.ts'
import { parseMove } from '../lib/guard.ts'
import { countFinish, finishesOn } from '../lib/leaderboard.ts'
import { seal, unseal } from '../lib/secret.ts'
import { addGame, EMPTY_TALLY, streakOn, type Tally } from '../lib/tally.ts'
import { BLUFFS, PRANKS, REGULAR_PRANKS, beatsAfter, cipherGlyph, dealTricks } from '../lib/tricks.ts'
import { ANGRY_WORDS, ANSWERS, CLUES, EXTRA_ANGRY_WORDS } from '../lib/words.ts'

const game = (answer: string, guesses: string[] = []): Game => ({ id: 'test', day: '2026-12-10', daily: false, answer, guesses, hinted: false })
const tricked = (a: string[], b: string[]) => a.filter((m, i) => m !== b[i]).length

test('every angry word is a five-letter word players can type', () => {
  for (const word of ANGRY_WORDS) assert.ok(DICTIONARY.has(word), word)
})

test('Daily admits every themed answer and extra angry word, rejects other words without spending a guess, and practice stays open', () => {
  const start = { ...game('wrath'), daily: true }
  assert.ok(ANSWERS.length >= 1000)
  assert.ok(EXTRA_ANGRY_WORDS.length >= 900)
  assert.equal(ANGRY_WORDS.size, ANSWERS.length + EXTRA_ANGRY_WORDS.length)
  for (const word of ANSWERS) {
    assert.match(word, /^[a-z]{5}$/)
    assert.ok(CLUES[word]?.trim(), word)
  }
  for (const word of ['bitch', 'fucks', 'shits', 'sword', 'rifle', 'noose', 'skull', 'taser']) {
    assert.ok(ANGRY_WORDS.has(word), word)
    assert.ok(!CLUES[word], `${word} stays a guess rather than a daily answer`)
  }
  for (const word of ANGRY_WORDS) {
    assert.match(word, /^[a-z]{5}$/)
    const accepted = applyMove(start, { type: 'guess', word })
    assert.deepEqual(accepted.guesses, [word])
    assert.equal(toView(accepted).rows[0].angry, true)
  }
  for (const word of ['crane', 'apple', 'table', 'bread']) assert.equal(ANGRY_WORDS.has(word), false)
  for (const word of DICTIONARY) {
    if (ANGRY_WORDS.has(word)) continue
    assert.throws(() => applyMove(start, { type: 'guess', word }), /anger or conflict/)
    assert.deepEqual(applyMove(game('wrath'), { type: 'guess', word }).guesses, [word])
  }
  assert.equal(start.guesses.length, 0)
})

test('one complete daily cycle uses the whole answer pool before repeating', () => {
  const answers = new Set(ANSWERS)
  const cycle = Array.from({ length: ANSWERS.length }, (_, i) => dealDaily(addDays('2026-12-11', i)).answer)
  assert.deepEqual(new Set(cycle), answers)
  assert.equal(dealDaily(addDays('2026-12-11', cycle.length)).answer, cycle[0])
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
    for (const bluff of [undefined, ...BLUFFS]) {
      const beats = beatsAfter(after(n), bluff)
      assert.deepEqual(beats.at(-1)!.marks, after(n).rows[n - 1].marks)
      assert.equal(beats.at(-1)!.effect, undefined)
      for (const { says, means } of beats) assert.doesNotMatch(`${says} ${means ?? ''}`, /undefined|null/)
    }
  }
})

test('each bluff explains itself and leaves the real rows and score intact', () => {
  for (const bluff of BLUFFS) {
    const view = toView(game('wrath', ['anger', 'irate', 'brawl']))
    const saved = structuredClone(view)
    const beats = beatsAfter(view, bluff)
    assert.equal(beats.length, 2)
    assert.ok(beats[1].means)
    assert.equal(beats[1].effect, undefined)
    assert.deepEqual(beats[1].marks, saved.rows[2].marks)
    assert.deepEqual(view, saved)
  }
  const wipe = beatsAfter(toView(game('wrath', ['anger', 'irate', 'brawl'])), 'wipe')
  assert.equal(wipe[0].effect, 'wipe')
  assert.equal(wipe[0].rage, 0)
  assert.equal(wipe[0].stamp, '')
  assert.equal(wipe[1].stamp, 'SIKE!')
  const noise = beatsAfter(toView(game('wrath', ['anger', 'irate', 'brawl'])), 'noise')
  assert.equal(noise[0].effect, 'noise')
  assert.match(noise[0].says, /BRAWL/)
  assert.doesNotMatch(JSON.stringify(noise).toLowerCase(), /wrath/)
  assert.match(noise[1].means!, /no penalty/i)
})

test('the fake win shows five greens before SIKE! and never interrupts a real win', () => {
  const miss = after(3)
  const [win, reveal] = beatsAfter(miss, 'win')
  assert.equal(win.effect, 'win')
  assert.doesNotMatch(win.says, /…|\.{3}/)
  assert.deepEqual(win.marks, Array(5).fill('hit'))
  assert.equal(win.stamp, '')
  assert.equal(reveal.stamp, 'SIKE!')
  assert.deepEqual(reveal.marks, miss.rows[2].marks)

  const solved = toView(game('wrath', ['anger', 'irate', 'wrath']))
  assert.deepEqual(beatsAfter(solved, 'win'), beatsAfter(solved))
})

test('No Lies Sunday keeps the colors honest even during a fake win or a real win', () => {
  for (const word of ['brawl', 'wrath']) {
    const view = toView({ ...game('wrath', ['anger', 'irate', word]), day: '2026-12-13' })
    for (const bluff of BLUFFS) {
      for (const beat of beatsAfter(view, bluff)) assert.deepEqual(beat.marks, mark(word, 'wrath'))
    }
  }
})

test('Wild Wednesday keeps a per-player secret letter gray on every non-winning guess and reveals it only when the game ends', () => {
  const wednesday = '2026-12-09'
  const wildLetters = new Set(Array.from({ length: 40 }, () => dealDaily(wednesday).wild))
  assert.ok(wildLetters.size > 1, 'each player rolls their own wild letter')
  for (const letter of wildLetters) assert.match(letter!, /^[a-z]$/)

  // Force wild letter 'r' on answer 'wrath': 'r' is a hit in 'brawl' and a near in 'anger',
  // and must stay gray (miss) even while Norm places a lie on a non-wild tile.
  const base: Game = { ...game('wrath', ['brawl', 'anger']), day: wednesday, daily: true, wild: 'r' }
  const mid = toView(base)
  assert.equal(mid.status, 'playing')
  assert.equal('wild' in mid, false, 'wild letter never leaks mid-game')
  assert.equal(mid.rows[0].marks[1], 'miss', 'hit on wild letter stays gray')
  assert.equal(mid.rows[1].marks[4], 'miss', 'near on wild letter stays gray even on a lying row')
  assert.equal(mid.rows[1].hiddenLies, 1)

  const exposed = toView({ ...base, guesses: ['brawl', 'anger', 'irate'] })
  assert.equal(exposed.rows[1].marks[4], 'miss')
  assert.ok(exposed.rows[1].lies.every(({ at }) => base.guesses[1][at] !== 'r'), 'Norm never lies on the wild letter')

  const won = toView({ ...base, guesses: ['brawl', 'wrath'] })
  assert.equal(won.status, 'won')
  assert.deepEqual(won.rows[1].marks, ['hit', 'hit', 'hit', 'hit', 'hit'])
  assert.equal(won.wild, 'r')

  const lost = toView({ ...base, guesses: ['brawl', 'anger', 'irate', 'fumes', 'scowl', 'taunt'] })
  assert.equal(lost.status, 'lost')
  assert.equal(lost.wild, 'r')
})

function family(prank: string) {
  if (['flip', 'gravity', 'spinner', 'quake', 'seesaw'].includes(prank)) return 'board'
  if (['mirror', 'detour', 'keyboard', 'scramble', 'zipper'].includes(prank)) return 'layout'
  return 'typing'
}

function checkPranks({ pranks, bluffs }: ReturnType<typeof dealTricks>) {
  assert.deepEqual(Object.keys(pranks), ['2', '3', '4', '5', '6'])
  const hand = Object.values(pranks)
  assert.equal(new Set(hand).size, 5)
  assert.ok(!(hand.includes('yoink') && hand.includes('autocorrect')), 'only one trick can change a draft')
  assert.ok(hand.every(prank => prank && PRANKS.includes(prank)))
  const families = hand.map(prank => family(prank!))
  assert.ok(families.includes('board') && families.includes('layout'))
  assert.ok(families.filter(group => group === 'typing').length >= 2)
  assert.notEqual(pranks[5], 'detour')
  assert.ok(!['gravity', 'detour', 'timer', 'autocorrect'].includes(pranks[6]!))
  assert.ok(Object.keys(bluffs).every(n => +n >= 3 && +n <= 5))
  assert.equal(Object.keys(bluffs).length, 2)
  assert.equal(new Set(Object.values(bluffs)).size, 2)
  assert.ok(Object.values(bluffs).every(bluff => bluff && BLUFFS.includes(bluff)))
}

test('Daily varies each hand and rests every prank and bluff for at least two days, including block boundaries', () => {
  const on = (i: number) => dealTricks(toView(dealDaily(addDays(FIRST_DAY, i))))
  assert.equal(new Set(REGULAR_PRANKS).size, 20)
  assert.equal(new Set(BLUFFS).size, 8)
  let earlier = on(-2)
  let previous = on(-1)
  const regular = new Set<string>()
  const misses = new Set<string>()
  const turns = new Map(PRANKS.map(prank => [prank, new Set<number>()]))
  let wingdingsDays = 0
  for (let i = 0; i < 3660; i++) {
    const current = on(i)
    const { pranks, bluffs, index } = current
    assert.deepEqual(current, on(i))
    assert.deepEqual(current, dealTricks({ day: addDays(FIRST_DAY, i), daily: true, id: 'another player' }))
    assert.equal(index, i)
    checkPranks(current)
    assert.notEqual(family(pranks[2]!), family(previous.pranks[2]!))
    assert.notDeepEqual(Object.keys(bluffs), Object.keys(previous.bluffs))
    for (const [turn, prank] of Object.entries(pranks)) {
      assert.ok(prank && !Object.values(previous.pranks).includes(prank), `repeat on day ${i}: ${prank}`)
      assert.ok(!Object.values(earlier.pranks).includes(prank), `two-day repeat on day ${i}: ${prank}`)
      turns.get(prank)!.add(+turn)
      if (prank === 'wingdings') wingdingsDays++
      else regular.add(prank)
    }
    for (const bluff of Object.values(bluffs)) {
      assert.ok(bluff && !Object.values(previous.bluffs).includes(bluff))
      assert.ok(!Object.values(earlier.bluffs).includes(bluff), `two-day repeat on day ${i}: ${bluff}`)
      misses.add(bluff)
    }
    if (i % 5 === 4) {
      assert.deepEqual(regular, new Set(REGULAR_PRANKS))
      regular.clear()
    }
    if (i % 4 === 3) {
      assert.deepEqual(misses, new Set(BLUFFS))
      misses.clear()
    }
    if (i % 10 === 9) {
      assert.equal(wingdingsDays, 1)
      wingdingsDays = 0
    }
    assert.notEqual(fakeHint(index).says, fakeHint(previous.index).says)
    assert.notDeepEqual(lastGuess(index), lastGuess(previous.index))
    earlier = previous
    previous = current
  }
  for (const [prank, seen] of turns) {
    const legal = [2, 3, 4, 5, 6].filter(turn => {
      if (prank === 'wingdings') return turn > 2
      if (prank === 'detour') return turn <= 4
      if (['gravity', 'timer', 'autocorrect'].includes(prank)) return turn < 6
      return true
    })
    assert.deepEqual(seen, new Set(legal), `${prank} should vary across every safe turn`)
  }
  for (const style of [0, 1, 2]) {
    const glyphs = [...'abcdefghijklmnopqrstuvwxyz'].map(ch => cipherGlyph(ch, style))
    assert.equal(new Set(glyphs).size, 26, `style ${style} has 26 distinct glyphs`)
  }
})

test('winning reactions stay distinct across No Lies Sunday, including both neighbors', () => {
  let previous = ''
  for (let i = 0; i < 3660; i++) {
    const day = addDays(FIRST_DAY, i)
    const won = toView({ ...game('wrath', ['wrath']), daily: true, id: day, day })
    const [reaction] = beatsAfter(won)
    assert.notEqual(reaction.stamp, previous, day)
    if (new Date(day).getUTCDay() === 0) assert.deepEqual(reaction.marks, won.rows[0].marks)
    previous = reaction.stamp
  }
})

test('Rage Quit rotates refusals each day and keeps count-specific jokes in place', () => {
  assert.deepEqual(rageQuit(1), rageQuit(1, 0))
  for (let i = 0; i < 365; i++) {
    const replies = Array.from({ length: 5 }, (_, n) => rageQuit(n + 1, i).says)
    assert.equal(new Set(replies).size, 5)
    assert.notEqual(replies[0], rageQuit(1, i - 1).says)
    assert.match(rageQuit(6, i).says, /six/)
    assert.match(rageQuit(7, i).means!, /7 times/)
  }
})

test('Norm gives progress updates without ellipses before dropping back to 3%', () => {
  const updates = [0, 1, 2, 3].flatMap(i => lastGuess(i).stall)
  assert.deepEqual(updates.map(line => line.says.match(/\d+%/)?.[0]), ['64%', '98%', '99%', '3%'])
  for (const line of updates) assert.doesNotMatch(line.says, /…|\.{3}/)
})

test('the final guess and fake hints shuffle independently of the prank packs', () => {
  const hints = new Set<string>()
  const endings = new Set<ReturnType<typeof lastGuess>>()
  const endingsByBluff = new Map(BLUFFS.map(bluff => [bluff, new Set<ReturnType<typeof lastGuess>>()]))
  for (let i = 0; i < 120; i++) {
    const { bluffs } = dealTricks({ day: addDays(FIRST_DAY, i), daily: true, id: 'test' })
    for (const bluff of Object.values(bluffs)) endingsByBluff.get(bluff!)!.add(lastGuess(i))
    hints.add(fakeHint(i).says)
    endings.add(lastGuess(i))
    if (i % 4 === 3) {
      assert.equal(endings.size, 4)
      endings.clear()
    }
    if (i % 12 === 11) {
      assert.equal(hints.size, 12)
      hints.clear()
    }
  }
  for (const [bluff, options] of endingsByBluff) assert.equal(options.size, 4, bluff)
})

test('practice draws tricks by round ID and keeps them as guesses arrive', () => {
  const draws = new Set<string>()
  for (let i = 0; i < 50; i++) {
    const round = { ...game('wrath'), id: 'practice-' + i }
    const first = dealTricks(toView(round))
    checkPranks(first)
    const resumed = dealTricks(toView(applyMove(round, { type: 'guess', word: 'anger' })))
    assert.deepEqual(first, resumed)
    draws.add(JSON.stringify([first.pranks, first.bluffs]))
  }
  assert.ok(draws.size > 45)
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
  assert.deepEqual(view.rows[2], { word: 'wrath', marks: Array(5).fill('hit'), hiddenLies: 0, lies: [], angry: true, rarity: 'Common' })
})

test('six wrong guesses lose, and then everything on the board is true', () => {
  const view = after(6)
  assert.equal(view.status, 'lost')
  assert.equal(view.answer, 'wrath')
  assert.deepEqual(view.rows.map((row) => row.marks), guesses.map((_, i) => truthOf(i)))
})

test('tile bonuses and quoted hint costs match the actual score on every weekday', () => {
  for (let date = 7; date <= 13; date++) {
    const day = `2026-12-${String(date).padStart(2, '0')}`
    const bonus = wordBonus(day)
    const won = { ...game('wrath', ['anger', 'wrath']), day }
    assert.equal(bonus, date === 12 ? 100 : 50)
    assert.equal(totalOf(toView({ ...won, guesses: ['anger'] })), bonus)
    assert.equal(totalOf(toView(won)) - totalOf(toView({ ...won, hinted: true })), bonus)
    assert.match(realHint(day).means!, new RegExp(`${bonus} Heat`))
  }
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

test('reopening practice after changing privacy preferences credits the round only once', () => {
  const result = toView(game('wrath', ['wrath']))
  const saved = addGame(EMPTY_TALLY, result, 500)
  assert.equal(addGame(saved, result, 500).total, 500)
  assert.equal(addGame(saved, { ...result, id: 'next' }, 500).total, 1000)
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

test('bluff calls stay secret through hints and only count after the next valid guess', () => {
  const round = game('wrath', ['anger', 'brawl'])
  const pending = toView(round)
  const hinted = toView(applyMove(round, { type: 'hint' }))
  const finished = toView(applyMove(round, { type: 'guess', word: 'wrath' }))
  const at = finished.rows[1].lies[0].at
  assert.throws(() => applyMove(round, { type: 'guess', word: 'brawl' }), /already/)
  for (const view of [pending, hinted]) {
    for (let i = 0; i < 5; i++) assert.equal(judgeCall(view.rows[1], i), 'pending')
    assert.equal(callRecord(view.rows, { 1: at }), '')
  }
  assert.equal(callRecord(finished.rows, {}), '')
  assert.equal(callRecord(finished.rows, { 1: at }), 'Bluffs caught · 1/1')
  assert.equal(callRecord(finished.rows, { 1: (at + 1) % 5 }), 'Bluffs caught · 0/1')
})

test('both Friday lies count, honest rows are skipped and a repeated letter is judged by position', () => {
  const friday = on(FRIDAY, 3)
  for (const { at } of friday.rows[1].lies) {
    assert.equal(judgeCall(friday.rows[1], at), 'caught')
    assert.equal(normSays(friday, at).look, 'mad')
  }
  const wrong = friday.rows[1].marks.findIndex((_, i) => judgeCall(friday.rows[1], i) === 'missed')
  assert.equal(normSays(friday, wrong).look, 'laughing')
  assert.equal(callRecord(on(SUNDAY, 3).rows, { 0: 0, 1: 1, 2: 2 }), '')
  const repeated = { ...friday.rows[1], word: 'sassy', lies: [{ at: 2, showed: 'hit' as const }] }
  assert.equal(judgeCall(repeated, 2), 'caught')
  assert.equal(judgeCall(repeated, 0), 'missed')
})

test('Norm announces a blocked typing trick only for a catch with a prank still to come', () => {
  for (const day of [FRIDAY, SATURDAY]) {
    for (const n of [3, 4, 5, 6]) {
      const view = on(day, n)
      const exposed = view.rows[n - 2]
      for (let at = 0; at < 5; at++) {
        const line = normSays(view, at)
        const blocked = judgeCall(exposed, at) === 'caught' && n < 5
        assert.equal(line.says.includes('typing trick'), blocked)
      }
    }
  }
  const win = toView(game('wrath', ['anger', 'brawl', 'wrath']))
  assert.doesNotMatch(normSays(win, win.rows[1].lies[0].at).says, /typing trick/)
})

test('Norm points out the decisive letter only after a real four-green loss', () => {
  const almost = ['fight', 'brawl', 'anger', 'punch', 'shout']
  assert.equal(toView(game('sight', almost)).answer, null)
  const line = normSays(toView(game('sight', [...almost, 'feint'])))
  assert.match(line.says, /FIGHT/)
  assert.match(line.means!, /F for S/)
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

test('Daily and practice reveal only the answer and its clue after a win or loss', () => {
  const misses = ['feint', 'duped', 'anger', 'brawl', 'fight', 'punch']
  for (const daily of [true, false]) {
    for (const [outcome, attempts] of Object.entries({ won: ['feint', 'wrath'], lost: misses })) {
      const result = toView({ ...game('wrath', attempts), daily })
      assert.equal(result.status, outcome)
      assert.equal(result.answer, 'wrath')
      assert.equal(result.clue, CLUES.wrath)
      assert.equal('definitions' in result, false)
    }
  }
})

test('Norm can restart lying after Truth Serum expires without inventing a previous lie', () => {
  let round = applyMove(game('wrath'), { type: 'serum' })
  for (const word of ['fight', 'anger', 'brawl']) round = applyMove(round, { type: 'guess', word })
  const view = toView(round)
  assert.equal(view.rows[1].lies.length, 0)
  assert.equal(view.rows[2].hiddenLies, 1)
  assert.match(normSays(view).means!, /fake tile/)
})
