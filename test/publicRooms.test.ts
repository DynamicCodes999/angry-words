import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { candidates } from '../lib/directory.ts'
import { act, lookAt, NicknameError } from '../lib/party.ts'
import { DEFAULT_SETTINGS } from '../lib/roomSettings.ts'
import type { Seat } from '../lib/types.ts'

const open = { ...DEFAULT_SETTINGS, public: true }
function watch(seat: Seat, time: number) {
  return lookAt(seat.code, time, { id: seat.id, proofs: new Set([seat.token]) })
}

test('private by default, never silently creates a Quickplay room and revokes stale public handles', async () => {
  const now = 100_000
  const { seat, view } = await act({ type: 'create', name: 'Nora' }, now)
  assert.ok(seat)
  const { code, token } = seat
  assert.deepEqual(view.settings, DEFAULT_SETTINGS)
  assert.deepEqual(await candidates(now), [])
  await assert.rejects(act({ type: 'quickplay', name: 'Sam' }, now), /No open rooms/)
  await act({ type: 'settings', code, token, settings: open }, now)
  const [{ listing }] = await candidates(now)
  assert.match(listing, /^[0-9a-f]{32}$/)
  const original = await watch(seat, now)
  assert.ok(original?.pulse)
  await act({ type: 'settings', code, token, settings: DEFAULT_SETTINGS }, now)
  assert.equal(await original.pulse(now + 1), false)
  assert.deepEqual(await candidates(now + 1), [])
  await act({ type: 'settings', code, token, settings: open }, now + 2)
  assert.notEqual((await candidates(now + 2))[0].listing, listing)
  await assert.rejects(act({ type: 'publicJoin', name: 'Sam', listing }, now + 3), /no longer open/)
  assert.equal((await lookAt(code, now + 3))?.view.players.length, 1)
})

test('Quickplay favors a fuller room, skips a name clash and keeps game and rematch listings separate', async () => {
  const now = 200_000
  const { seat } = await act({ type: 'create', name: 'River', settings: open }, now)
  assert.ok(seat)
  const { code, token } = seat
  const [{ listing }] = await candidates(now)
  await act({ type: 'publicJoin', name: 'Jude', listing }, now)
  const other = await act({ type: 'create', name: 'Kim', settings: open }, now + 1)
  await assert.rejects(act({ type: 'quickplay', name: 'fuck' }, now + 2), NicknameError)
  await assert.rejects(act({ type: 'publicJoin', name: 'JUDE', listing }, now + 2), NicknameError)
  assert.equal((await act({ type: 'quickplay', name: 'Robin' }, now + 3)).view.code, code)
  assert.equal((await act({ type: 'quickplay', name: 'Jude' }, now + 2)).view.code, other.view.code)
  await act({ type: 'start', code, token }, now + 4)
  assert.deepEqual((await candidates(now + 5)).map(c => c.code), [other.view.code])
  await assert.rejects(act({ type: 'publicJoin', name: 'Sam', listing }, now + 5), /no longer open/)
  const rematch = await act({ type: 'again', code, token }, now + 70_000)
  assert.equal(rematch.view.status, 'lobby')
  const [reopened] = await candidates(now + 70_000)
  assert.equal(reopened.code, code)
  assert.notEqual(reopened.listing, listing)
})

test('a public listing expires without a verified host, even while a guest is watching', async () => {
  const now = 400_000
  const { seat } = await act({ type: 'create', name: 'Ash', settings: open }, now)
  assert.ok(seat)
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
  const { view } = await act({ type: 'create', name: 'Max', settings: { ...open, seats: 2 } }, now)
  const { code } = view
  const [{ listing }] = await candidates(now)
  const attempts = await Promise.allSettled(Array.from({ length: 64 }, (_, i) =>
    act(i % 2 ? { type: 'quickplay', name: 'P' + i } : { type: 'publicJoin', listing, name: 'P' + i }, now)))
  const successful = attempts.filter(a => a.status === 'fulfilled')
  assert.equal(successful.length, 1)
  const guest = successful[0].value.seat!
  assert.equal((await lookAt(code, now))?.view.players.length, 2)
  assert.deepEqual(await candidates(now), [])
  await act({ type: 'leave', code, token: guest.token }, now + 1)
  assert.equal((await candidates(now + 2))[0].count, 1)
  assert.equal((await act({ type: 'quickplay', name: 'Theo' }, now + 3)).view.players.length, 2)
})

test('an eight-seat room accepts seven concurrent arrivals and rejects moves after leaving', async () => {
  const now = 800_000
  const host = (await act({ type: 'create', name: 'Miles', settings: open }, now)).seat!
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
  const first = await act({ type: 'create', name: 'Alex', settings: open }, now)
  const [{ listing }] = await candidates(now)
  for (let i = 1; i <= 40; i++) await act({ type: 'create', name: 'Host' + i, settings: open }, now + i)
  const page = await candidates(now + 41)
  assert.equal(page.length, 32)
  assert.ok(!page.some(c => c.listing === listing))
  const joined = await act({ type: 'publicJoin', listing, name: 'Lee' }, now + 42)
  assert.equal(joined.view.code, first.view.code)
})
