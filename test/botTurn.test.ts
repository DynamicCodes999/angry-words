import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botTyping, botWord } from '../lib/botTurn.ts'
import { partyLine } from '../lib/copy.ts'
import { DICTIONARY } from '../lib/dictionary.ts'
import { mark } from '../lib/game.ts'
import { act, applyMove, catchUp, lookAt, toPartyView, type Room } from '../lib/party.ts'
import { DEFAULT_SETTINGS, OPTIONS, ratedSettings } from '../lib/roomSettings.ts'
import { BOT_CLOCK, DUCK } from '../lib/types.ts'
import { ANGRY_WORDS } from '../lib/words.ts'

function table(seed = 'room'): Room {
  const players = ['human', 'robot'].map(id => ({
    id, name: id, token: id, bot: id === 'robot', out: false, left: false, solves: 0,
  }))
  return {
    code: 'BCDF', host: 'human', holder: 'human', seed, round: 1, status: 'playing',
    answer: 'wrath', players, guesses: [], direction: 1, reversed: false,
    fuseLit: 0, ended: null, winner: null, heckle: null,
  }
}

function pass(room: Room, at: number, word = 'apple') {
  applyMove(room, room.players[0], { type: 'guess', code: room.code, token: 'human', word }, at)
  assert.equal(room.holder, 'robot')
  assert.ok(room.botInput)
  return room.botInput.word
}

test('a reconnect gets the current prefix, and the eventual submission matches the five typed letters', async () => {
  const { seat } = await act({ type: 'playBots', name: 'Jo' }, 100)
  assert.ok(seat)
  const now = 200
  const { view } = await act({ type: 'guess', ...seat, word: 'apple' }, now)
  assert.equal(view.turnMs, BOT_CLOCK)
  const watcher = { id: seat.id, proofs: new Set([seat.token]) }
  const first = await lookAt(seat.code, now, watcher)
  assert.ok(first?.typing)
  assert.equal((await lookAt(seat.code, now))?.typing, undefined)
  assert.equal(first.typing(now)?.draft, null)
  assert.equal(first.view.rows.length, 1)
  assert.ok(!/botInput|botActAt|typing|seed|answer/.test(JSON.stringify(first.view)))
  let at = now
  let letters = ''
  for (let step = 0; step < 8; step++) {
    const next: number | undefined = first.typing(at)?.nextAt
    if (!next) break
    assert.ok(next > at)
    at = next
    const resumed = await lookAt(seat.code, at, watcher)
    assert.ok(resumed?.typing)
    assert.deepEqual(resumed.typing(at), first.typing(at))
    const key = resumed.typing(at)?.draft
    assert.ok(key)
    assert.deepEqual(key, { by: view.holder, round: 1, row: 1, letters: key.letters })
    assert.equal(Math.abs(key.letters.length - letters.length), 1)
    letters = key.letters
    assert.equal(resumed.view.rows.length, 1)
  }
  assert.ok(DICTIONARY.has(letters))
  assert.equal((await lookAt(seat.code, at + 300, watcher))?.view.rows.length, 1)
  const played = await lookAt(seat.code, now + 6000, watcher)
  assert.equal(played?.view.rows[1].word, letters)
  assert.equal(played?.view.rows[1].by, view.holder)
  assert.equal(first.typing(now + 6000), null)
  await act({ type: 'leave', ...seat }, now + 6100)
})

test('pace varies across turns, with time to think, occasional corrections and one submission', () => {
  const durations = new Set<number>()
  let corrections = 0
  for (let i = 0; i < 96; i++) {
    const room = table('pace' + i)
    const start = 1100 + i
    const word = pass(room, start)
    const end = room.botActAt!
    durations.add(end - start)
    assert.ok(end - start >= 4100 && end - start <= 6000)
    const read = botTyping(room.botInput!, 'robot', 1, 1, end, start + BOT_CLOCK)
    assert.equal(read(start + 1000)?.draft, null)
    let prior = 0
    for (let at = start; at < end; at += 20) {
      const n = read(at)?.draft?.letters.length ?? 0
      if (prior > n) corrections++
      prior = n
    }
    assert.equal(read(end - 300)?.draft?.letters, word)
    assert.equal(read(end), null)
    assert.equal(catchUp(room, end - 1).guesses.length, 1)
    assert.equal(catchUp(room, end).guesses[1].word, word)
    assert.equal(catchUp(room, end).guesses.length, 2)
  }
  assert.ok(durations.size > 30)
  assert.ok(corrections > 0 && corrections < 60)
})

test('bots use confirmed letters without seeing through lies or rewriting a draft when the row gets exposed', () => {
  const plan = (answer: string) => {
    const room = table()
    room.answer = answer
    room.guesses = [{ word: 'apple', by: 'robot' }]
    const chosen = pass(room, 200, 'stone')
    assert.equal(toPartyView(room, 200).rows[1].hiddenLies, 1)
    applyMove(room, room.players[0], { type: 'truth', code: room.code, token: 'human' }, 1000)
    assert.equal(catchUp(room, room.botActAt!).guesses[2].word, chosen)
    return chosen
  }
  // APPLE has the same marks, but STONE has different true marks.
  assert.equal(plan('shout'), plan('rough'))
})

test('bots open with ordinary passes on each word, even in a final duel or an eight-seat room', () => {
  for (const seats of OPTIONS.seats) {
    for (let i = 0; i < 64; i++) {
      const rows: { word: string }[] = []
      for (let n = 0; n < Math.max(3, seats); n++) {
        const word = botWord('opening' + i, 1 + i % 5, rows, seats)
        assert.ok(word && DICTIONARY.has(word))
        assert.ok(!ANGRY_WORDS.has(word))
        assert.ok(!rows.some(r => r.word === word))
        rows.push({ word })
      }
    }
  }
})

test('bots forget old clues, still skip old words and leave room for occasional hot passes', () => {
  const rows = ['stone', 'chair', 'grape'].map(word => ({ word, marks: mark(word, 'wrath') }))
  const changed = [{ word: 'stone', marks: mark('stone', 'story') }, ...rows.slice(1)]
  let hot = 0
  for (let i = 0; i < 500; i++) {
    const seed = 'memory' + i
    const word = botWord(seed, 3, rows)
    assert.ok(word && DICTIONARY.has(word))
    assert.equal(word, botWord(seed, 3, changed))
    assert.ok(!rows.some(r => r.word === word))
    if (ANGRY_WORDS.has(word)) hot++
  }
  assert.ok(hot > 0 && hot < 250)
})

test('bots can stall after a few guesses, even before Norm gets hot', () => {
  let stalled = 0
  for (let i = 0; i < 200; i++) {
    const room = table('pressure' + i)
    room.guesses = [{ word: 'music', by: 'human' }, { word: 'chair', by: 'robot' }]
    pass(room, 5000)
    if (room.botActAt) continue
    stalled++
    assert.equal(catchUp(room, 5000 + BOT_CLOCK).winner, 'human')
  }
  assert.ok(stalled > 0 && stalled < 100)
})

test('confirmed greens help more often than a row whose colors are still hidden', () => {
  const confirmed = [{ word: 'stone', marks: mark('stone', 'story') }]
  const hidden = [{ word: 'stone' }]
  const seeds = Array.from({ length: 100 }, (_, i) => 'choices' + i)
  const words = seeds.map(seed => botWord(seed, 1, confirmed)!)
  const blind = seeds.map(seed => botWord(seed, 1, hidden)!)
  const keepsGreen = (w: string) => w[0] === 's' || w[1] === 't' || w[2] === 'o'
  assert.ok(words.every(w => DICTIONARY.has(w) && w !== 'stone'))
  assert.ok(new Set(words).size > 5)
  assert.ok(words.filter(keepsGreen).length > blind.filter(keepsGreen).length)
})

test('time thief catches slower bots and a successful pass gives the human their full clock', () => {
  for (const turnSeconds of OPTIONS.turnSeconds) {
    let passed = false, caught = false
    for (let i = 0; i < 64 && !(passed && caught); i++) {
      const room = table('steal' + i)
      room.settings = { ...DEFAULT_SETTINGS, turnSeconds }
      const word = pass(room, 0)
      const submit = room.botActAt!
      applyMove(room, room.players[0], {
        type: 'heckle', code: room.code, token: 'human', line: DUCK, trap: 'steal', target: 'robot', round: 1, row: 1,
      }, 1)
      const deadline = room.turnEndsAt!
      assert.equal(deadline, 5001)
      const end = Math.min(submit, deadline)
      assert.equal(catchUp(room, end - 1).holder, 'robot')
      catchUp(room, end)
      if (submit < deadline) {
        assert.equal(room.guesses[1].word, word)
        assert.equal(room.holder, 'human')
        assert.equal(toPartyView(room, end).turnMs, turnSeconds * 1000)
        passed = true
      } else {
        assert.equal(room.ended?.how, 'boom')
        assert.equal(room.winner, 'human')
        assert.equal(catchUp(room, submit).guesses.length, 1)
        caught = true
      }
      assert.equal(room.botInput, undefined)
      assert.equal(room.botActAt, undefined)
    }
    assert.ok(passed && caught)
  }
})

test('a duck bounce restarts the same bot at an empty row, and leaving cancels the pending turn', () => {
  for (let i = 0; i < 80; i++) {
    const room = table('duck' + i)
    if (ANGRY_WORDS.has(pass(room, 0))) continue
    const end = room.botActAt!
    applyMove(room, room.players[0], {
      type: 'heckle', code: room.code, token: 'human', line: DUCK, target: 'robot', round: 1, row: 1,
    }, 500)
    catchUp(room, end)
    assert.equal(room.holder, 'robot')
    assert.equal(room.guesses.length, 2)
    assert.equal(room.botInput?.start, end)
    assert.ok(room.botActAt! >= end + 4100)
    applyMove(room, room.players[0], { type: 'leave', code: room.code, token: 'human' }, end + 1200)
    assert.equal(room.status, 'over')
    assert.equal(room.botInput, undefined)
    assert.equal(room.botActAt, undefined)
    assert.equal(catchUp(room, end + 12_000).guesses.length, 2)
    return
  }
  assert.fail('expected an ordinary pass')
})

test('a panicking bot types a partial word and times out on the displayed clock', () => {
  const start = 65_000
  for (let i = 0; i < 80; i++) {
    const room = table('panic' + i)
    pass(room, start)
    if (room.botActAt) continue
    const boom = start + BOT_CLOCK
    const read = botTyping(room.botInput!, 'robot', 1, 1, undefined, boom)
    assert.equal(toPartyView(room, start).turnMs, BOT_CLOCK)
    assert.equal(read(boom - 100)?.draft?.letters.length, 4)
    applyMove(room, room.players[0], {
      type: 'heckle', code: room.code, token: 'human', line: DUCK, trap: 'steal', target: 'robot', round: 1, row: 1,
    }, boom - 100)
    assert.equal(room.turnEndsAt, boom, 'Time thief cannot extend a stalled turn')
    assert.equal(catchUp(room, boom - 1).ended, null)
    assert.equal(read(boom), null)
    assert.equal(catchUp(room, boom).ended?.how, 'boom')
    assert.equal(room.winner, 'human')
    assert.equal(room.guesses.length, 1)
    assert.equal(room.botInput, undefined)
    return
  }
  assert.fail('expected one hot round to time out')
})

test('Norm reacts to the last pass and keeps his line while the clock ticks', () => {
  const room = table()
  pass(room, 0)
  const view = toPartyView(room, 0)
  const line = partyLine(view, 'human')
  assert.match(line.means!, /You passed with APPLE/)
  assert.deepEqual(partyLine(toPartyView(room, 800), 'human'), line)
  const lines = Array.from({ length: 8 }, (_, round) => partyLine({ ...view, round }, 'human').says)
  assert.ok(new Set(lines).size > 1)
  const cipher = { ...view, trick: 'wingdings' as const, dropped: false }
  assert.match(partyLine(cipher, 'robot').means!, /QWERTY/)
  assert.match(partyLine({ ...cipher, dropped: true }, 'robot').means!, /ABC/)
})

test('a shield clears typing tricks but never hides a duck or carries a clock penalty into the next turn', () => {
  const room = table()
  pass(room, 0)
  const view = { ...toPartyView(room, 0), trick: 'tiny' as const }
  assert.match(partyLine(view, 'robot', true).means!, /blocked/)
  const duck = { from: 'human', target: 'robot', phase: 'armed' as const }
  assert.match(partyLine({ ...view, duck }, 'robot', true).means!, /twice/)
  const at = room.botActAt! - 100
  applyMove(room, room.players[0], {
    type: 'heckle', code: room.code, token: 'human', line: DUCK, trap: 'steal', target: 'robot', round: 1, row: 1,
  }, at)
  const hit = { ...toPartyView(room, at), trick: 'tiny' as const }
  assert.match(partyLine(hit, 'robot', true).says, /Time thief/)
  const next = toPartyView(catchUp(room, at + 100), at + 100)
  assert.doesNotMatch(partyLine(next, 'human').says, /Time thief/)
})

test('Casual rooms with a bot cannot switch to Ranked', () => {
  const room = table()
  room.status = 'lobby'
  room.holder = null
  assert.throws(() => applyMove(room, room.players[0], {
    type: 'settings', code: room.code, token: 'human', settings: ratedSettings(),
  }, 1), /Bots are disabled in Ranked/)
  assert.equal(room.settings, undefined)
})
