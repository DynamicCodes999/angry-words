import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { candidates } from '../lib/directory.ts'
import { act, lookAt, NicknameError } from '../lib/party.ts'
import { DEFAULT_SETTINGS } from '../lib/roomSettings.ts'
import type { Seat } from '../lib/types.ts'

async function openLobby(name: string, now: number, settings?: typeof DEFAULT_SETTINGS) {
  const { seat, view } = await act({ type: 'create', name }, now)
  assert.ok(seat)
  assert.deepEqual(view.settings, DEFAULT_SETTINGS)
  if (settings) await act({ type: 'settings', ...seat, settings }, now)
  return seat
}

function watch(seat: Seat, time: number) {
  return lookAt(seat.code, time, { id: seat.id, proofs: new Set([seat.token]) })
}

test('new rooms are listed immediately without bot fill and switching to private revokes public access', async () => {
  const now = 100_000
  const { seat, view } = await act({ type: 'create', name: 'Nora' }, now)
  assert.ok(seat)
  const { code, token } = seat
  assert.deepEqual(view.settings, DEFAULT_SETTINGS)
  assert.equal(view.settings.public, true)
  assert.equal(view.botFillInMs, undefined)
  const [listed] = await candidates(now)
  assert.equal(listed.code, code)
  assert.equal(listed.host, 'Nora')
  const { listing } = listed
  assert.match(listing, /^[0-9a-f]{32}$/)
  const original = await watch(seat, now)
  assert.ok(original?.pulse)
  await act({ type: 'settings', code, token, settings: { ...DEFAULT_SETTINGS, public: false } }, now)
  assert.equal(await original.pulse(now + 1), false)
  assert.deepEqual(await candidates(now + 1), [])
  await assert.rejects(act({ type: 'publicJoin', name: 'Sam', listing }, now + 1), /no longer open/)

  // Quickplay with no open rooms creates a public room with a 10s bot fill countdown; leaving closes it.
  const qp = await act({ type: 'quickplay', name: 'Sam' }, now + 1)
  assert.ok(qp.seat)
  assert.notEqual(qp.seat.code, code)
  assert.equal(qp.view.settings.public, true)
  assert.equal(qp.view.botFillInMs, 10_000)
  await act({ type: 'leave', ...qp.seat }, now + 1)
  assert.deepEqual(await candidates(now + 1), [])
  await act({ type: 'settings', code, token, settings: DEFAULT_SETTINGS }, now + 2)
  assert.notEqual((await candidates(now + 2))[0].listing, listing)
  await assert.rejects(act({ type: 'publicJoin', name: 'Sam', listing }, now + 3), /no longer open/)
  assert.equal((await lookAt(code, now + 3))?.view.players.length, 1)
})

test('Quickplay favors a fuller room, skips a name clash and keeps game and rematch listings separate', async () => {
  const now = 200_000
  const { code, token } = await openLobby('River', now)
  const [{ listing }] = await candidates(now)
  await act({ type: 'publicJoin', name: 'Jude', listing }, now)
  const other = await openLobby('Kim', now + 1)
  await assert.rejects(act({ type: 'quickplay', name: 'fuck' }, now + 2), NicknameError)
  await assert.rejects(act({ type: 'publicJoin', name: 'JUDE', listing }, now + 2), NicknameError)
  assert.equal((await act({ type: 'quickplay', name: 'Robin' }, now + 3)).view.code, code)
  assert.equal((await act({ type: 'quickplay', name: 'Jude' }, now + 3)).view.code, other.code)
  await act({ type: 'start', code, token }, now + 4)
  assert.deepEqual((await candidates(now + 5)).map(c => c.code), [other.code])
  await assert.rejects(act({ type: 'publicJoin', name: 'Sam', listing }, now + 5), /no longer open/)
  const rematch = await act({ type: 'again', code, token }, now + 170_000)
  assert.equal(rematch.view.status, 'lobby')
  const [reopened] = await candidates(now + 170_000)
  assert.equal(reopened.code, code)
  assert.notEqual(reopened.listing, listing)
})

test('a public listing expires without a verified host, even while a guest is watching', async () => {
  const now = 500_000
  const seat = await openLobby('Ash', now)
  const { code } = seat
  const guest = (await act({ type: 'quickplay', name: 'Sky' }, now + 5000)).seat!
  const fake = await watch({ ...seat, token: guest.token }, now)
  assert.equal(fake?.authorized, false)
  assert.equal(fake?.pulse, undefined)
  assert.equal((await watch(guest, now + 50_000))?.pulse, undefined)
  assert.equal((await candidates(now + 59_999)).length, 1)
  assert.deepEqual(await candidates(now + 60_000), [])
  const host = await watch(seat, now + 61_000)
  assert.ok(host?.pulse)
  assert.ok(await host.pulse(now + 61_000))
  assert.equal((await candidates(now + 62_000))[0].code, code)
  await act({ type: 'leave', code, token: seat.token }, now + 63_000)
  assert.equal((await candidates(now + 64_000))[0].host, 'Sky')
  assert.equal((await watch(seat, now + 64_000))?.authorized, false)
  await act({ type: 'leave', code, token: guest.token }, now + 65_000)
  assert.deepEqual(await candidates(now + 65_000), [])
  await assert.rejects(act({ type: 'join', name: 'Taylor', code }, now + 65_000), /closed/)
})

test('64 simultaneous joins cannot overbook a final seat, which reopens on leave', async () => {
  const now = 600_000
  const { code } = await openLobby('Max', now, { ...DEFAULT_SETTINGS, seats: 2 })
  const [{ listing }] = await candidates(now)
  const attempts = await Promise.allSettled(Array.from({ length: 64 }, (_, i) =>
    act(i % 2 ? { type: 'quickplay', name: 'P' + i } : { type: 'publicJoin', listing, name: 'P' + i }, now)))
  const fulfilled = attempts.filter(
    (a): a is Extract<(typeof attempts)[number], { status: 'fulfilled' }> => a.status === 'fulfilled',
  )
  const joinedTarget = fulfilled.filter(a => a.value.view.code === code)
  assert.equal(joinedTarget.length, 1)
  // Overflow Quickplay calls opened new lobbies; close them so only our target room remains in the directory.
  for (const a of fulfilled) {
    if (a.value.view.code !== code && a.value.seat) {
      await act({ type: 'leave', ...a.value.seat }, now)
    }
  }
  const guest = joinedTarget[0].value.seat!
  assert.equal((await lookAt(code, now))?.view.players.length, 2)
  assert.deepEqual(await candidates(now), [])
  await act({ type: 'leave', code, token: guest.token }, now + 1)
  assert.equal((await candidates(now + 2))[0].count, 1)
  assert.equal((await act({ type: 'quickplay', name: 'Theo' }, now + 3)).view.players.length, 2)
})

test('an eight-seat room accepts seven concurrent arrivals and rejects moves after leaving', async () => {
  const now = 800_000
  const host = await openLobby('Miles', now)
  const { code } = host
  const guests = await Promise.all(Array.from({ length: 7 }, (_, i) =>
    act({ type: 'quickplay', name: 'Seat' + i }, now)))
  assert.equal((await lookAt(code, now))?.view.players.length, 8)
  await act({ type: 'start', code, token: host.token }, now)
  const { token } = guests[0].seat!
  await act({ type: 'leave', code, token }, now)
  await assert.rejects(act({ type: 'start', code, token }, now), /not in this room/)
})

test('a direct click still joins the selected lobby after 40 newer rooms appear', async () => {
  const now = 1_000_000
  const first = await openLobby('Alex', now)
  const [{ listing }] = await candidates(now)
  for (let i = 1; i <= 40; i++) await openLobby('Host' + i, now + i)
  const page = await candidates(now + 41)
  assert.equal(page.length, 32)
  assert.ok(!page.some(c => c.listing === listing))
  const joined = await act({ type: 'publicJoin', listing, name: 'Lee' }, now + 42)
  assert.equal(joined.view.code, first.code)
})

test('Hot Head Play vs. Bots starts immediately, bots take turns automatically, and empty Quickplay auto-fills after 10s', async () => {
  const now = 2_000_000
  const solo = await act({ type: 'playBots', name: 'Hero' }, now)
  assert.ok(solo.seat)
  assert.equal(solo.view.status, 'playing')
  assert.equal(solo.view.settings.public, false)
  assert.equal(solo.view.players.length, 3)
  assert.equal(solo.view.players.filter(p => p.bot).length, 2)
  assert.equal(solo.view.holder, solo.seat.id)

  // The bot takes time to type before its first pass.
  const start = now + 500
  const passed = await act({ type: 'guess', ...solo.seat, word: 'apple' }, start)
  const botHolder = passed.view.players.find(p => p.id === passed.view.holder)
  assert.ok(botHolder?.bot)
  assert.equal((await watch(solo.seat, start + 4_099))?.view.rows.length, 1)
  const afterBot = await watch(solo.seat, start + 6_000)
  assert.ok(afterBot)
  assert.equal(afterBot.view.rows.length, 2)
  assert.equal(afterBot.view.rows[1].by, botHolder.id)
  await act({ type: 'leave', ...solo.seat }, start + 6_100)

  // Empty Quickplay creates a public room with a 10s bot fill timer, then auto-fills & starts at +10s.
  const qp = await act({ type: 'quickplay', name: 'SoloQ' }, now + 10_000)
  assert.ok(qp.seat)
  assert.equal(qp.view.status, 'lobby')
  assert.equal(qp.view.botFillInMs, 10_000)
  const filled = await lookAt(qp.seat.code, now + 20_001, { id: qp.seat.id, proofs: new Set([qp.seat.token]) })
  assert.ok(filled)
  assert.equal(filled.view.status, 'playing')
  assert.equal(filled.view.players.length, 3)
  assert.equal(filled.view.players.filter(p => p.bot).length, 2)
})
