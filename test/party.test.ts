import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Nope } from '../lib/game.ts'
import { parsePartyMove } from '../lib/guard.ts'
import { STYLES } from '../lib/outfit.ts'
import { act, applyMove, catchUp, isChange, listen, lookAt, toPartyView, wakeAt, type Player, type Room } from '../lib/party.ts'
import { MAPS } from '../lib/roomSettings.ts'

const player = (id: string): Player => ({ id, token: id.repeat(32), name: id, out: false, left: false, solves: 0 })

function room(ids = ['a', 'b', 'c']): Room {
  const players = ids.map(player)
  return {
    code: 'BCDF',
    seed: 'test',
    status: 'playing',
    host: 'a',
    players,
    round: 1,
    answer: 'wrath',
    guesses: [],
    holder: 'a',
    direction: 1,
    reversed: false,
    fuseLit: 0,
    ended: null,
    heckle: null,
    winner: null,
  }
}

const guess = (r: Room, by: string, word: string, now = 1000) =>
  applyMove(r, r.players.find((p) => p.id === by)!, { type: 'guess', code: r.code, token: '', word }, now)

test('only whoever has Norm can pass him, and only with a real word', () => {
  const r = room()
  assert.throws(() => guess(r, 'b', 'crane'), Nope)
  assert.throws(() => guess(r, 'a', 'xqzvk'), Nope)
  guess(r, 'a', 'crane')
  assert.ok(r.holder === 'b' || r.holder === 'c')
  assert.throws(() => guess(r, r.holder!, 'crane'), Nope, 'a word only counts once a round')
})

// Simulate the live room through intermediate heat changes and fake-outs.
function deadline(r: Room) {
  const simulation = structuredClone(r)
  let at = r.fuseLit
  while (!simulation.ended) {
    const next = wakeAt(simulation, at)
    assert.ok(next && next > at)
    at = Math.ceil(next)
    catchUp(simulation, at)
  }
  return at
}

test('the word stays secret until the round ends', () => {
  const r = room()
  guess(r, 'a', 'crane')
  assert.ok(!JSON.stringify(toPartyView(r, 2000)).includes('wrath'))
  const at = deadline(r)
  assert.equal(toPartyView(catchUp(r, at), at).ended?.answer, 'wrath')
})

test('the newest row hides its lie until the round is over', () => {
  const r = room()
  guess(r, 'a', 'crane')
  guess(r, r.holder!, 'moldy')
  const playing = toPartyView(r, 2000)
  assert.equal(playing.rows[0].hiddenLies, 0, 'the first row is honest')
  assert.equal(playing.rows[1].hiddenLies, 1)
  const at = deadline(r)
  const after = toPartyView(catchUp(r, at), at)
  assert.equal(after.rows[1].hiddenLies, 0)
  assert.equal(after.rows[1].lies.length, 1)
})

test('the fuse knocks out whoever has Norm, then the next player gets him', () => {
  const r = room()
  const at = deadline(r)
  catchUp(r, at)
  assert.equal(r.players[0].out, true)
  assert.equal(r.ended?.how, 'boom')
  assert.equal(toPartyView(r, at).rage, 6)
  catchUp(r, at + 6000)
  assert.equal(r.round, 2)
  assert.equal(r.holder, 'b')
  assert.notEqual(r.answer, 'wrath')
})

test('a pass one millisecond before the boom protects each recipient, even through repeated hot passes', () => {
  for (let n = 0; n < 80; n++) {
    const r = room()
    r.seed = 'room-' + n
    let boom = deadline(r)
    assert.equal(boom, 75_000)
    for (const word of ['anger', 'irate', 'brawl', 'apple']) {
      const passed: number = boom - 1
      const previous = r.holder!
      guess(r, previous, word, passed)
      assert.notEqual(r.holder, previous)
      assert.equal(toPartyView(catchUp(r, boom), boom).turnMs, 74_999)
      assert.ok(r.players.every(p => !p.out))
      boom = deadline(r)
      assert.equal(boom, passed + 75_000)
      assert.equal(catchUp(r, boom - 1).ended, null)
      assert.throws(() => guess(r, r.holder!, word, boom - 1), Nope)
      assert.equal(wakeAt(r, boom - 1), boom)
    }
    const last = r.holder
    catchUp(r, boom)
    assert.equal(r.ended?.who, last)
    assert.equal(r.players.filter(p => p.out).length, 1)
    assert.equal(wakeAt(r, boom), boom + 6000)
    catchUp(r, boom + 6000)
    assert.equal(r.round, 2)
    assert.equal(toPartyView(r, boom + 6000).turnMs, 75_000)
    assert.notEqual(r.holder, last)
  }
})

test('early passes and last-second departures each grant the full default turn time (1m 15s)', () => {
  const r = room()
  const boom = deadline(r)
  guess(r, 'a', 'crane', 1000)
  assert.equal(deadline(r), boom + 1000)
  const holder = r.players.find(p => p.id === r.holder)!
  applyMove(r, holder, { type: 'leave', code: r.code, token: holder.token }, boom - 1)
  assert.notEqual(r.holder, holder.id)
  assert.equal(deadline(r), boom - 1 + 75_000)
  assert.equal(toPartyView(catchUp(r, boom + 74_998), boom + 74_998).turnMs, 1)
  guess(r, r.holder!, 'wrath', boom + 74_998)
  assert.equal(r.ended?.how, 'solved')
})

test('the last one left wins', () => {
  const r = catchUp(room(['a', 'b']), 75_000)
  assert.equal(r.status, 'over')
  assert.equal(r.winner, 'b')
})

test('guessing the word saves everyone for that round', () => {
  const r = room()
  guess(r, 'a', 'wrath')
  assert.equal(r.ended?.how, 'solved')
  assert.equal(r.players[0].solves, 1)
  catchUp(r, 1000 + 6000)
  assert.equal(r.round, 2)
  assert.ok(r.players.every((p) => !p.out))
})

test('rooms can be made, joined and started', async () => {
  const made = await act({ type: 'create', name: '  Big <b>Mad</b>  ' })
  assert.equal(made.view.players[0].name, 'Big bMadb')
  const code = made.seat!.code
  await assert.rejects(act({ type: 'join', code, name: 'big bmadb' }), Nope)
  const joined = await act({ type: 'join', code, name: 'Rae' })
  assert.equal(joined.view.players.length, 2)
  const started = await act({ type: 'start', code, token: made.seat!.token })
  assert.equal(started.view.status, 'playing')
  assert.ok(started.view.holder)
  assert.ok(!('token' in started.view.players[0]), 'tokens never leave the server')
})

test('the lobby previews round one for both players and rematches continue the map rotation', async () => {
  const now = Date.now()
  const made = await act({ type: 'create', name: 'Kim' }, now)
  const host = made.seat!
  const guest = await act({ type: 'join', code: host.code, name: 'Sam' }, now)
  assert.equal(guest.view.arena, made.view.arena)
  const first = await act({ type: 'start', ...host }, now)
  assert.equal(first.view.round, 1)
  assert.equal(first.view.arena, made.view.arena)
  const end = now + first.view.turnMs!
  const final = await lookAt(host.code, end)
  assert.equal(final?.view.status, 'over')
  assert.equal(final.view.arena, first.view.arena)

  const next = await act({ type: 'again', ...host }, end)
  const expected = MAPS[(MAPS.indexOf(first.view.arena) + 1) % MAPS.length]
  assert.equal(next.view.arena, expected)
  const rematch = await act({ type: 'start', ...host }, end)
  assert.equal(rematch.view.arena, expected)
  const reconnected = await lookAt(host.code, end + 1000, { id: guest.seat!.id, proofs: new Set([guest.seat!.token]) })
  assert.equal(reconnected?.authorized, true)
  assert.equal(reconnected.view.arena, expected)
})

test('older rooms rotate through every map once per cycle, only when the next round starts', () => {
  const r = room()
  const first = toPartyView(r, 0).arena
  const seen = new Set()
  for (let i = 0; i < MAPS.length; i++) {
    const now = r.fuseLit + 1000
    const current = toPartyView(r, now).arena
    seen.add(current)
    guess(r, r.holder!, r.answer, now)
    const pause = toPartyView(catchUp(r, now + 5999), now + 5999)
    assert.equal(pause.arena, current)
    catchUp(r, now + 6000)
    assert.equal(r.round, i + 2)
  }
  assert.deepEqual(seen, new Set(MAPS))
  assert.equal(toPartyView(r, r.fuseLit).arena, first)
})

test('party moves from the browser are checked', () => {
  assert.equal(parsePartyMove('{"type":"join","code":"bcdf","name":"x"}'), null)
  assert.equal(parsePartyMove('{"type":"guess","code":"BCDF","token":"nope","word":"crane"}'), null)
  assert.equal(parsePartyMove(`{"type":"heckle","code":"BCDF","token":"${'a'.repeat(32)}","line":99}`), null)
  assert.deepEqual(parsePartyMove('{"type":"create","name":"Rae"}'), { type: 'create', name: 'Rae' })
  const draft = (letters: string) => parsePartyMove(`{"type":"draft","code":"BCDF","token":"${'a'.repeat(32)}","letters":"${letters}"}`)
  assert.equal(draft('cra')?.type, 'draft')
  assert.equal(draft('')?.type, 'draft', 'deleting every letter is news too')
  assert.equal(draft('CRA'), null)
  assert.equal(draft('cranes'), null)
})

test('everyone watching hears each change, and each letter whoever has Norm types', async () => {
  const made = await act({ type: 'create', name: 'Jo' })
  const code = made.seat!.code
  const joined = await act({ type: 'join', code, name: 'Rae' })
  const heard: string[] = []
  const done = new AbortController()
  const listening = listen(code, (message) => heard.push(message), done.signal)

  const started = await act({ type: 'start', code, token: made.seat!.token })
  const [holder, other] = started.view.holder === made.seat!.id ? [made.seat!, joined.seat!] : [joined.seat!, made.seat!]
  const draftReply = await act({ type: 'draft', code, token: holder.token, letters: 'cr' })
  assert.equal('view' in draftReply, false, 'drafts skip rebuilding the full room snapshot')
  await assert.rejects(act({ type: 'draft', code, token: other.token, letters: 'cr' }), Nope, 'only the holder can show letters')
  done.abort()
  await listening

  assert.ok(isChange(heard[0]))
  assert.deepEqual(JSON.parse(heard[1]), { by: holder.id, letters: 'cr', round: 1, row: 0 })
  assert.equal(heard.length, 2)
})

test('the room knows when it next changes on its own', () => {
  const r = room()
  const first = wakeAt(r, 0)!
  assert.ok(first > 0 && first <= 60_000 / 6, 'the first rage step comes within a sixth of the longest fuse')
  assert.ok(wakeAt(r, first)! > first)
  r.ended = { how: 'boom', who: 'a', answer: 'wrath', at: 40_000 }
  assert.equal(wakeAt(r, 40_000), 46_000, 'the next round starts after the break')
  r.status = 'lobby'
  assert.equal(wakeAt(r, 40_000), null)
})

test('ordinary passes move strictly clockwise and back-to-back hot passes do not ping-pong two players', () => {
  const r = room(['a', 'b', 'c'])
  const order: string[] = [r.holder!]
  for (const word of ['crane', 'petal', 'cloud', 'music', 'piano', 'apple']) {
    guess(r, r.holder!, word)
    assert.equal(r.reversed, false)
    order.push(r.holder!)
  }
  assert.deepEqual(order, ['a', 'b', 'c', 'a', 'b', 'c', 'a'])

  // First hot pass from 'a' reverses to 'c'; an immediate hot pass from 'c' continues to 'b' instead of bouncing back to 'a'.
  guess(r, 'a', 'anger')
  assert.equal(r.holder, 'c')
  assert.equal(r.reversed, true)
  guess(r, 'c', 'angst')
  assert.equal(r.holder, 'b')
  assert.equal(r.reversed, false)
})

test('a hot pass reverses the order with three players, and scrambles the next keyboard even with two', () => {
  for (const ids of [['a', 'b'], ['a', 'b', 'c']]) {
    const r = room(ids)
    guess(r, 'a', 'anger')
    const view = toPartyView(r, 1000)
    assert.equal(view.holder, ids.at(-1))
    assert.equal(view.reversed, ids.length > 2)
    assert.equal(view.rows[0].angry, true)
    assert.equal(view.dropped, true)
    guess(r, r.holder!, 'wrath')
    assert.equal(toPartyView(r, 2000).dropped, false)
    assert.equal(r.ended?.how, 'solved')
  }
})

test('only waiting or eliminated players can throw, with one shared cooldown and no change to the holder or fuse', () => {
  const r = room(['a','b','c','d'])
  const toss = (p: Player, now: number) => applyMove(r, p, { type: 'heckle', token: '', code: r.code, line: 1 }, now)
  const [holder, waiting, out, left] = r.players
  out.out = left.out = left.left = true
  toss(holder, 10)
  toss(left, 20)
  assert.equal(r.heckle, null)
  toss(waiting, 30)
  toss(out, 31)
  assert.equal(toPartyView(r, 31).heckle?.from, waiting.id)
  assert.equal(wakeAt(r, 31), 3030)
  assert.equal(toPartyView(r, 3030).heckle, null)
  toss(out, 3030)
  assert.equal(toPartyView(r, 3031).heckle?.from, out.id)
  assert.equal(r.holder, holder.id)
  assert.equal(r.fuseLit, 0)
  guess(r, holder.id, 'wrath', 3032)
  assert.equal(toPartyView(r, 3033).heckle, null)
})

test('seven simultaneous throws and a pass produce one shared throw and one new turn', async () => {
  const host = (await act({ type: 'create', name: 'Jo' })).seat!
  const { code, token } = host
  const seats = [host]
  for (let i = 1; i < 8; i++) seats.push((await act({ type: 'join', code, name: 'Player ' + i })).seat!)
  const { view } = await act({ type: 'start', code, token })
  const holder = seats.find((p) => p.id === view.holder)!
  const others = seats.filter((p) => p !== holder)
  const done = new AbortController()
  const messages: string[] = []
  const listening = listen(code, (message) => messages.push(message), done.signal)
  try {
    const turns = await Promise.all([
      ...others.map((p, i) => act({ type: 'heckle', code, token: p.token, line: i % 3 })),
      act({ type: 'guess', code, token: holder.token, word: 'crane' }),
    ])
    assert.ok(turns[0].view.heckle)
    assert.ok(turns.every((turn) => turn.view.heckle?.from === turns[0].view.heckle?.from))
    const pass = turns.at(-1)!.view
    assert.notEqual(pass.holder, holder.id)
    assert.equal(pass.rows.length, 1)
    assert.equal(messages.filter(isChange).length, 2)
  } finally {
    done.abort()
    await listening
  }
})

test('validates character presets on create, join and lobby edits', () => {
  const outfit = { style: 7, shirt: 6, tone: 5 }
  const token = 'a'.repeat(32)
  for (const type of ['create', 'join', 'outfit']) {
    const move = { type, code: 'BCDF', name: 'Pat', token }
    const parsed = parsePartyMove(JSON.stringify({ ...move, outfit: { ...outfit, extra: 'ignore' } }))
    assert.ok(parsed && 'outfit' in parsed)
    assert.deepEqual(parsed.outfit, outfit)
    for (const wrong of [null, 1, {}, { style: STYLES.length }, { tone: -1 }, { shirt: 8 }, { style: 0.4 }, { tone: '1' }]) {
      const value = typeof wrong === 'object' && wrong && Object.keys(wrong).length ? { ...outfit, ...wrong } : wrong
      assert.equal(parsePartyMove(JSON.stringify({ ...move, outfit: value })), null)
    }
  }
  assert.equal(parsePartyMove(JSON.stringify({ type: 'outfit', code: 'BCDF', token })), null)
})

test('lobby edits change only your own look, stay through rematches and lock at the start', async () => {
  const host = (await act({ type: 'create', name: 'Luke' })).seat!
  const { code, token } = host
  const outfit = { style: 3, shirt: 1, tone: 2 }
  const guest = await act({ type: 'join', name: 'Mika', code, outfit })
  const changed = { style: 2, shirt: 7, tone: 4 }
  const edit = { type: 'outfit' as const, code, token, outfit: changed }
  const result = await act(edit)
  assert.deepEqual(result.view.players.map((p) => p.outfit), [changed, outfit])
  const start = await act({ type: 'start', code, token })
  assert.deepEqual(start.view.players.map((p) => p.outfit), [changed, outfit])
  await assert.rejects(act({ ...edit, outfit }), Nope)
  await act({ type: 'leave', code, token: guest.seat!.token })
  const again = await act({ type: 'again', code, token })
  assert.deepEqual(again.view.players[0].outfit, changed)
})

test('automatic characters stay distinct when an earlier seat leaves the lobby', async () => {
  const host = (await act({ type: 'create', name: 'Host' })).seat!
  const { code } = host
  const guest = (await act({ type: 'join', code, name: 'First' })).seat!
  const before = await act({ type: 'join', code, name: 'Second' })
  const left = await act({ type: 'leave', code, token: guest.token })
  assert.deepEqual(left.view.players[1].outfit, before.view.players[2].outfit)
  for (let i = 2; i < 8; i++) {
    const { view } = await act({ type: 'join', code, name: 'Guest' + i })
    assert.equal(new Set(view.players.map((p) => p.outfit.style)).size, view.players.length)
  }
})

test('the scoreboard counts accepted passes and solves across rounds, then resets on rematch', () => {
  const r = room()
  guess(r, 'a', 'anger')
  const view = toPartyView(r, 1000)
  assert.equal(view.players[0].passes, 1)
  assert.equal(view.nextRound, null)
  assert.ok(!('safeUntil' in view) && !('fuseLit' in view))
  assert.throws(() => guess(r, 'c', 'anger'), Nope)
  guess(r, 'c', 'wrath', 1500)
  const solved = toPartyView(r, 4400)
  assert.deepEqual(solved.nextRound, { first: 'b', inMs: 3100 })
  assert.deepEqual(solved.players.map(p => [p.passes, p.solves]), [[1, 0], [0, 0], [0, 1]])
  catchUp(r, 7500)
  assert.equal(r.holder, solved.nextRound?.first)
  assert.equal(toPartyView(r, 7500).players[0].passes, 1)
  const at = deadline(r)
  catchUp(r, at)
  assert.ok(toPartyView(r, at).nextRound?.first)
  catchUp(r, at + 85_000)
  assert.equal(r.status, 'over')
  assert.equal(toPartyView(r, at + 85_000).nextRound, null)
  applyMove(r, r.players[0], { type: 'again', code: r.code, token: r.players[0].token }, at + 86_000)
  assert.ok(toPartyView(r, at + 86_000).players.every(p => !p.passes && !p.solves))
})

test('new players cannot change the final standings before the host reopens the lobby', () => {
  const r = room(['a', 'b'])
  const end = deadline(r)
  catchUp(r, end)
  assert.equal(r.status, 'over')
  assert.throws(() => applyMove(r, player('c'), { type: 'join', code: r.code, name: 'c' }, end + 1000), Nope)
  assert.equal(r.players.length, 2)
})

test('only the final screen reveals the last word, even if a departure ends the match', () => {
  for (const leave of [false, true]) {
    const r = room(['a', 'b'])
    assert.ok(!('finalWord' in toPartyView(r, 0)))
    if (leave) applyMove(r, r.players[1], { type: 'leave', code: r.code, token: 'b' }, 1)
    else catchUp(r, 120_000)
    const end = toPartyView(r, 120_000)
    assert.equal(end.status, 'over')
    assert.equal(end.finalWord, 'wrath')
    assert.ok(end.clue)
    applyMove(r, r.players[0], { type: 'again', code: r.code, token: 'a' }, 120_001)
    const lobby = toPartyView(r, 120_001)
    assert.ok(!('finalWord' in lobby))
    assert.equal(lobby.clue, null)
    assert.equal(lobby.ended, null)
  }
})

test('a default preview yields to an occupied style, but a chosen outfit stays put', async () => {
  const outfit = { style: 4, shirt: 4, tone: 4 }
  const { code } = (await act({ type: 'create', name: 'Host', outfit })).view
  const auto = parsePartyMove(JSON.stringify({ type: 'join', code, name: 'Auto', outfit, auto: true }))!
  const { view } = await act(auto)
  assert.ok(view)
  assert.notEqual(view.players[1].outfit.style, 4)
  const chosen = await act({ type: 'join', code, name: 'Chosen', outfit })
  assert.deepEqual(chosen.view.players[2].outfit, outfit)
})
