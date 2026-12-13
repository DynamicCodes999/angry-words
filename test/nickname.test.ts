import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Nope } from '../lib/game.ts'
import { parsePartyMove } from '../lib/guard.ts'
import { blockedNickname, displayNickname } from '../lib/nickname.ts'
import { act, listen, lookAt, NicknameError } from '../lib/party.ts'
import { roomMove } from '../lib/roomSeat.ts'

const filtered = 'Choose a different nickname. Keep it friendly.'
const nicknameError = (message: string) => (error: unknown) =>
  error instanceof NicknameError && error instanceof Nope && error.message === message

test('nickname checks catch common disguises without changing the display spelling', () => {
  for (const name of [
    'FuCk', 'FUuuuCK', 'ＸｘＦＵＣＫｘＸ', 'fúçk', 'fu\u200bck', 'f_u.c-k', 'fuсk', // Cyrillic с
    'sh!t', '5h17', 'sh*t', 'Big S H I T', 'd1ck42', 'xX@$$Xx', 'B!tch', 'b1tchBoy',
    'Asshole', 'bull$h1t', 'dickhead', 'n1gg3r', 'faggot', 'F**k', 'B***h',
  ]) assert.equal(blockedNickname(name), true, name)

  for (const name of [
    'Cassidy', 'ClassAct', 'Massimo', 'Assassin', 'Scunthorpe', 'Dickson', 'Hancock',
    'Babcock', 'Essex', 'Shi Ting', 'Ashita', 'Fuchsia', 'Hella', 'AS', 'FK', 'Niger',
    "O'Connor", 'Anya-Rae', 'José', 'Łukasz', 'Саша', 'अमित', '美玲', 'Player42',
  ]) {
    assert.equal(blockedNickname(name), false, name)
    assert.equal(displayNickname(name), name)
  }
})

test('both room entry paths reject the typed name and the final visible name before issuing a seat', async () => {
  const host = await act({ type: 'create', name: 'Rae' })
  const code = host.view.code
  const events: string[] = []
  const done = new AbortController()
  const listening = listen(code, event => events.push(event), done.signal)
  const jar = { get: () => undefined, set: () => assert.fail('No seat cookie should be issued') }
  try {
    // The first spelling would lose punctuation. Truncating the last one exposes a separate word.
    for (const name of ['@$$', 'sh!t', 'F_u_c_k', '12345678 Assay']) {
      for (const type of ['create', 'join']) {
        const move = parsePartyMove(JSON.stringify({ type, code, name }))
        assert.ok(move)
        await assert.rejects(roomMove(move, jar), nicknameError(filtered))
      }
    }
    assert.deepEqual((await lookAt(code))?.view, host.view)
    assert.deepEqual(events, [])
  } finally {
    done.abort()
    await listening
  }
})

test('empty and duplicate names are field errors and a corrected name can join', async () => {
  for (const name of ['', '  ._-  ', '\u200b', '🎲']) {
    await assert.rejects(act({ type: 'create', name }), nicknameError('put a name in first'))
  }
  const { view } = await act({ type: 'create', name: '  Ｃａｓｓｉｄｙ  ' })
  const { code } = view
  assert.equal(view.players[0].name, 'Cassidy')
  await assert.rejects(act({ type: 'join', code, name: 'CASSIDY' }), nicknameError('somebody already took that name'))
  const joined = await act({ type: 'join', code, name: '  Jose\u0301    Lee  ' })
  assert.deepEqual(joined.view.players.map(p => p.name), ['Cassidy', 'José Lee'])
})
