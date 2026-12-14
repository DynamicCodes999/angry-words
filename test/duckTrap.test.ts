import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Nope } from '../lib/game.ts'
import { parsePartyMove } from '../lib/guard.ts'
import { act, applyMove, catchUp, isChange, listen, lookAt, toPartyView, type Room } from '../lib/party.ts'
import { DEFAULT_SETTINGS } from '../lib/roomSettings.ts'
import { DUCK } from '../lib/types.ts'

const code = 'BCDF'
const token = 'b'.repeat(32)
const target = 'aaaaaaaa'
const trap = { type: 'heckle' as const, line: DUCK, code, token, round: 1, row: 0, target }

function game(): Room {
  const players = ['a', 'b', 'c', 'd'].map(name => ({
    id: name.repeat(8), token: name.repeat(32), name, out: false, left: false, solves: 0,
  }))
  return {
    code, players, seed: 'duck', status: 'playing', host: target, holder: target, round: 1,
    settings: { ...DEFAULT_SETTINGS, turnSeconds: 8, heartCap: 3 },
    guesses: [], answer: 'wrath', direction: 1, reversed: false,
    fuseLit: 0, turnEndsAt: 8000, ended: null, winner: null, heckle: null,
  }
}

function guess(room: Room, word: string, now: number) {
  const player = room.players.find(p => p.id === room.holder)!
  applyMove(room, player, { type: 'guess', word, token: player.token, code }, now)
}

test('turn-bound throws, guesses and drafts require complete, valid turn metadata or none at all', () => {
  const parse = (move: object) => parsePartyMove(JSON.stringify(move))
  const draft = { type: 'draft', code, token, letters: 'ap', round: 1, row: 0 }
  for (const move of [draft, trap, { type: 'guess', code, token, word: 'apple', round: 1, row: 0 }]) {
    assert.deepEqual(parse(move), move)
    for (const round of [undefined, 0, -1, 1.2, '1', Number.MAX_SAFE_INTEGER + 1]) assert.equal(parse({ ...move, round }), null)
    for (const row of [undefined, null, -1, 0.2, '0', Number.MAX_SAFE_INTEGER + 1]) assert.equal(parse({ ...move, row }), null)
  }
  for (const id of [undefined, 'abc', 'abcdefgh', 'A'.repeat(8), 12345678]) assert.equal(parse({ ...trap, target: id }), null)
  assert.equal(parse({ ...trap, round: undefined, row: undefined }), null)
  const legacy = { type: 'heckle' as const, code, token, line: DUCK }
  assert.deepEqual(parse(legacy), legacy)
  const room = game()
  applyMove(room, room.players[1], legacy, 0)
  assert.equal(room.heckle?.line, DUCK)
  assert.equal(room.duck, undefined)
  guess(room, 'apple', 1)
  assert.notEqual(room.holder, target)
})

test('one duck per round persists past the visual cooldown and only a new valid ordinary pass bounces', () => {
  const room = game()
  const [holder, waiting, out, left] = room.players
  out.out = left.out = left.left = true
  applyMove(room, holder, trap, 0)
  applyMove(room, left, trap, 1)
  for (const stale of [{ target: waiting.id }, { round: 2 }, { row: 1 }]) {
    applyMove(room, waiting, { ...trap, ...stale }, 2)
  }
  assert.equal(room.heckle, null)
  applyMove(room, out, trap, 10)
  const armed = toPartyView(room, 3010)
  assert.equal(armed.heckle, null)
  assert.deepEqual(armed.duck, { from: out.id, target, phase: 'armed' })
  assert.equal(armed.turnMs, 4990)
  applyMove(room, waiting, trap, 3011)
  assert.equal(toPartyView(room, 3011).heckle, null)
  applyMove(room, waiting, { ...trap, line: 0 }, 3012)
  assert.equal(toPartyView(room, 3012).heckle?.line, 0)
  assert.throws(() => guess(room, 'zzzzz', 6000), Nope)
  assert.deepEqual(toPartyView(room, 6000).duck, armed.duck)
  assert.equal(room.turnEndsAt, 8000)
  guess(room, 'apple', 7999)
  const bounce = toPartyView(room, 7999)
  assert.deepEqual(bounce.duck, { from: out.id, target, phase: 'bounced' })
  assert.equal(bounce.holder, target)
  assert.equal(bounce.turnMs, 8000)
  assert.equal(bounce.reversed, false)
  assert.equal(bounce.dropped, false)
  assert.equal(bounce.rows[0].word, 'apple')
  assert.equal(holder.passes, 1)
  assert.equal(holder.points, 50)
  assert.equal(room.fuseLit, 0)
  assert.throws(() => guess(room, 'apple', 8000), Nope)
  assert.equal(room.turnEndsAt, 15999)
  guess(room, 'crane', 8010)
  assert.equal(room.holder, waiting.id)
  assert.equal(room.duck?.phase, 'spent')
  // Original thrower ('out') already spent their own trap this round, so they cannot drop a second trap.
  applyMove(room, out, { ...trap, target: waiting.id, row: 2 }, 8011)
  assert.equal(toPartyView(room, 8011).heckle, null)
  // Another player ('holder') still has their own personal trap ready on the next turn!
  applyMove(room, holder, { ...trap, target: waiting.id, row: 2 }, 8012)
  const secondTrap = toPartyView(room, 8012)
  assert.deepEqual(secondTrap.duck, { from: holder.id, target: waiting.id, phase: 'armed' })
  assert.deepEqual(secondTrap.usedTraps, [out.id, holder.id])
})

test('an angry pass beats the duck and still reverses and scrambles, a solve ends the round', () => {
  const room = game()
  applyMove(room, room.players[1], trap, 0)
  guess(room, 'anger', 1)
  const view = toPartyView(room, 1)
  assert.equal(view.duck?.phase, 'spent')
  assert.equal(view.holder, room.players.at(-1)!.id)
  assert.ok(view.dropped && view.reversed)
  assert.equal(room.players[0].points, 100)

  const solved = game()
  applyMove(solved, solved.players[1], trap, 0)
  guess(solved, solved.answer, 1)
  assert.equal(solved.ended?.how, 'solved')
  assert.equal(solved.players[0].points, 250)
  assert.equal(toPartyView(solved, 1).duck, undefined)
  catchUp(solved, 6001)
  assert.equal(solved.round, 2)
  assert.equal(solved.duck, undefined)
  applyMove(solved, solved.players[0], { ...trap, target: solved.holder!, round: 2 }, 6002)
  assert.equal(toPartyView(solved, 6002).duck?.phase, 'armed')
})

test('a trap does not transfer to the next player on leave or timeout', () => {
  const room = game()
  applyMove(room, room.players[1], trap, 1)
  applyMove(room, room.players[0], { type: 'leave', code, token: room.players[0].token }, 2)
  assert.equal(room.duck?.phase, 'spent')
  const next = room.holder
  guess(room, 'apple', 3)
  assert.notEqual(room.holder, next)

  const timed = game()
  applyMove(timed, timed.players[1], trap, 7999)
  catchUp(timed, 8000)
  assert.equal(timed.ended?.how, 'boom')
  assert.equal(toPartyView(timed, 8000).duck, undefined)
  catchUp(timed, 14000)
  assert.equal(timed.round, 2)
  assert.equal(timed.duck, undefined)
})

test('concurrent duck throws award one trap, and late letters cannot follow a bounced turn', async () => {
  const host = (await act({ type: 'create', name: 'Jo' }, 0)).seat!
  const code = host.code
  const seats = [host]
  for (let n = 1; n < 8; n++) seats.push((await act({ type: 'join', code, name: 'Guest ' + n }, 0)).seat!)
  const { view } = await act({ type: 'start', code, token: host.token }, 0)
  const holder = seats.find(s => s.id === view.holder)!
  const others = seats.filter(s => s !== holder)
  const done = new AbortController()
  const heard: string[] = []
  const listening = listen(code, message => heard.push(message), done.signal)
  try {
    const results = await Promise.all(others.map(s => act({ ...trap, token: s.token, code, target: holder.id }, 1)))
    assert.equal(heard.filter(isChange).length, 1)
    assert.ok(results.every(r => r.view.duck?.from === results[0].view.heckle?.from))
    const draft = { type: 'draft' as const, code, token: holder.token, letters: 'app', round: 1, row: 0 }
    await act(draft, 2)
    const { view: bounced } = await act({ type: 'guess', code, token: holder.token, word: 'apple' }, 3)
    assert.equal(bounced.holder, holder.id)
    assert.equal(bounced.duck?.phase, 'bounced')
    await assert.rejects(act(draft, 4), Nope)
    await assert.rejects(act({ ...draft, round: 2, row: 1 }, 4), Nope)
    await act({ ...draft, row: 1, letters: 'c' }, 5)
    assert.deepEqual(heard.filter(m => !isChange(m)).map(m => JSON.parse(m)), [
      { by: holder.id, letters: 'app', round: 1, row: 0 },
      { by: holder.id, letters: 'c', round: 1, row: 1 },
    ])
    assert.equal((await lookAt(code, 5))?.view.turnMs, 74_998)
  } finally {
    done.abort()
    await listening
  }
})

test('racing a pass with a duck can only trap the original holder or miss entirely', async () => {
  for (const passFirst of [false, true]) {
    const host = (await act({ type: 'create', name: 'Alex' }, 0)).seat!
    const { code, token } = host
    const seats = [host]
    for (const name of ['Sam', 'Tay']) seats.push((await act({ type: 'join', code, name }, 0)).seat!)
    const { view } = await act({ type: 'start', code, token }, 0)
    const holder = seats.find(s => s.id === view.holder)!
    const waiting = seats.find(s => s.id !== view.holder)!
    const pass = () => act({ type: 'guess', code, token: holder.token, word: 'apple' }, 100)
    const toss = () => act({ ...trap, code, token: waiting.token, target: holder.id }, 100)
    await Promise.all(passFirst ? [pass(), toss()] : [toss(), pass()])
    const after = (await lookAt(code, 101))!.view
    assert.equal(after.rows.length, 1)
    assert.equal(after.turnMs, 74_999)
    if (after.holder === holder.id) {
      assert.deepEqual(after.duck, { from: waiting.id, target: holder.id, phase: 'bounced' })
    } else {
      assert.equal(after.duck, undefined)
      assert.equal(after.heckle, null)
    }
  }
})

test('two submissions for one turn cannot consume the duck rebound, even on a legacy retry', async () => {
  for (const legacy of [false, true]) {
    const host = (await act({ type: 'create', name: 'Kai' }, 0)).seat!
    const { code, token } = host
    const guest = (await act({ type: 'join', name: 'Mia', code }, 0)).seat!
    const { view } = await act({ type: 'start', code, token }, 0)
    const [holder, waiting] = view.holder === host.id ? [host, guest] : [guest, host]
    await act({ ...trap, code, token: waiting.token, target: holder.id }, 10)
    const attempt = { type: 'guess' as const, code, token: holder.token, ...(legacy ? {} : { round: 1, row: 0 }) }
    const results = await Promise.allSettled(['apple', 'grape'].map(word => act({ ...attempt, word }, 100)))
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
    const after = (await lookAt(code, 101))!.view
    assert.equal(after.rows.length, 1)
    assert.equal(after.holder, holder.id)
    assert.equal(after.duck?.phase, 'bounced')
    await assert.rejects(act({ ...attempt, word: 'crane', round: 1, row: 0 }, 102), /turn has ended/)
    const next = await act({ ...attempt, word: 'crane', round: 1, row: 1 }, 103)
    assert.equal(next.view.holder, waiting.id)
    assert.equal(next.view.duck?.phase, 'spent')
  }
})
