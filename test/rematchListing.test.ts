import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { candidates } from '../lib/directory.ts'
import { act, lookAt } from '../lib/party.ts'
import { DEFAULT_SETTINGS } from '../lib/roomSettings.ts'
import type { Seat } from '../lib/types.ts'

const watch = (seat: Seat, now: number) =>
  lookAt(seat.code, now, { id: seat.id, proofs: new Set([seat.token]) })

async function shortMatch(now: number) {
  const host = (await act({ type: 'create', name: 'Rae' }, now)).seat!
  const { code } = host
  await act({ type: 'settings', ...host, settings: { ...DEFAULT_SETTINGS, turnSeconds: 8 } }, now)
  const visitor = (await act({ type: 'join', name: 'Jamie', code }, now)).seat!
  const listed = (at: number) => candidates(at).then(rows => rows.find(row => row.code === code))
  const original = await listed(now)
  assert.ok(original)
  const prior = await watch(host, now)
  assert.ok(prior?.pulse)
  await act({ type: 'start', ...host }, now)
  const end = now + 8000
  const results = await watch(visitor, end)
  assert.equal(results?.view.status, 'over')
  return { host, visitor, listed, original, oldPulse: prior.pulse, end, returns: end + results.view.returnInMs! }
}

test('an automatic return cannot reuse the previous lease, even during a short match', async () => {
  const { host, visitor, listed, original, oldPulse, returns } = await shortMatch(100_000)
  const lobby = await watch(visitor, returns)
  assert.equal(lobby?.view.status, 'lobby')
  assert.equal(lobby?.pulse, undefined)
  assert.equal(await oldPulse(returns), false)
  assert.equal(await listed(returns), undefined)
  await assert.rejects(act({ type: 'publicJoin', listing: original.listing, name: 'Pat' }, returns), /no longer open/)

  // A visitor making a lobby change should not renew the lease either.
  await act({ type: 'leave', ...visitor }, returns + 1)
  assert.equal(await listed(returns + 1), undefined)
  const connected = await watch(host, returns + 2)
  assert.ok(await connected?.pulse?.(returns + 2))
  const fresh = await listed(returns + 2)
  assert.ok(fresh)
  assert.notEqual(fresh.listing, original.listing)
  assert.equal((await act({ type: 'publicJoin', listing: fresh.listing, name: 'Pat' }, returns + 3)).view.code, host.code)
})

test('an unauthenticated refresh cannot put an abandoned lobby back in Quickplay', async () => {
  const { host, listed, returns } = await shortMatch(200_000)
  const late = returns + 100_000
  const result = await lookAt(host.code, late)
  assert.equal(result?.authorized, false)
  assert.equal(result?.pulse, undefined)
  assert.equal(await listed(late), undefined)
})

test('a manual return by the host opens a fresh listing immediately', async () => {
  const { host, listed, original, end } = await shortMatch(500_000)
  const back = await act({ type: 'again', ...host }, end + 5000)
  assert.equal(back.view.status, 'lobby')
  const fresh = await listed(end + 5000)
  assert.ok(fresh)
  assert.notEqual(fresh.listing, original.listing)
})
